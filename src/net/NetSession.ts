/**
 * Session en ligne (DESIGN §12.2.2 / §12.2.4) : salon (« Salon de l'Élysée »), arbitrage des pilotes uniques,
 * réglages de l'hôte, prêt, lancement synchronisé, routage des messages vers le pilote de course, ping,
 * horloge, délais d'expiration (client parti → stagiaire ; hôte parti → « Dissolution ! »).
 * Ne connaît le jeu que par `NetGameApi` (implémentée par core/Game).
 */
import type { Difficulty } from '../core/types';
import type { RaceManager, RaceOptions } from '../core/RaceManager';
import type { BotBrainFactory } from '../core/fallbacks';
import { CHARACTERS, getCharacter } from '../data/characters';
import {
  NET_MAX_HUMANS,
  NET_NAME_MAX,
  NET_PING_INTERVAL,
  NET_PROTOCOL_VERSION,
  NET_RETURN_DELAY,
  NET_START_DELAY,
  NET_TIMEOUT,
  RACE_RACERS,
} from '../physics/tuning';
import { MSG_INPUT, MSG_JSON, MSG_PING, MSG_PONG, MSG_SNAPSHOT, decodeJson, encodeJson, encodePing, encodePong, msgType } from './protocol';
import { ClockSync } from './clock';
import { ClientRaceDriver, HostRaceDriver, swapId, type NetLink, type NetRaceDriver, type NetSlot } from './NetRace';
import { EmoteLimiter, emoteText } from './emotes';
import { humanColor } from '../core/humans';
import { isAssisted } from '../ui/a11yPrefs';
import type { NetTransport } from './transport';
import { roomId } from './roomCode';
import type { LobbyDirectory } from './lobbyDirectory';
import { LOBBY_BUILD, type AnnounceValidation, type PublicRoom, type RoomAnnouncement } from './lobbyAnnounce';

/** Ce que la session utilise du jeu (implémenté par `Game`). */
export interface NetGameApi {
  readonly race: RaceManager;
  net: NetRaceDriver | null;
  startNetRace(opts: RaceOptions, trackId: string, makeDriver: (race: RaceManager) => NetRaceDriver): void;
  /** Quitte la course en ligne (retour aux menus, pilote réseau libéré). */
  toMenu(): void;
  notify(text: string): void;
  readonly createBotBrain?: BotBrainFactory;
  /** Émote : bulle au-dessus du kart local `racerId` + voix (optionnel). */
  showEmote?(racerId: number, text: string): void;
  /** Ligne d'info du tableau final (compte à rebours du retour au salon) ; '' = masquée. */
  setNetResultsNote?(text: string): void;
}

/** Infos d'une émote reçue. */
export interface EmoteInfo {
  /** Émise par le joueur local. */
  self: boolean;
  /** Pilote de l'émetteur. */
  charId: string;
  /** Id LOCAL du kart de l'émetteur dans la course en cours (-1 = pas en course). */
  racerId: number;
  /** Index de l'émote (0..3). */
  index: number;
}

export interface LobbyPlayer {
  id: string;
  name: string;
  char: string;
  /** Toujours vrai (bouton « Prêt » supprimé : un invité est prêt dès qu'il est dans le salon) — gardé pour le protocole. */
  ready: boolean;
  ping: number;
  host: boolean;
  /** Accessibilité : pilote avec une aide à la conduite (icône à côté du nom). Annoncé dans `hello`. */
  assist?: boolean;
}

export interface LobbySettings {
  trackId: string;
  laps: number;
  difficulty: Difficulty;
  bots: boolean;
}

export interface LobbyState {
  v: number;
  hostId: string;
  players: LobbyPlayer[];
  settings: LobbySettings;
  inRace: boolean;
}


interface PeerRuntime {
  lastHeard: number;
  rtt: number;
  bad: number;
}

type Json = { t?: unknown; [k: string]: unknown };

export function sanitizeName(raw: string): string {
  const s = raw.replace(/\s+/g, ' ').trim().slice(0, NET_NAME_MAX);
  return s.length >= 2 ? s : `Député·e n°${1 + Math.floor(Math.random() * 577)}`;
}

/** Premier pilote débloqué libre en partant de `want`. */
export function firstFreeCharacter(want: string, taken: Set<string>): string {
  const ok = CHARACTERS.find((c) => c.id === want && c.unlocked && !taken.has(c.id));
  if (ok) return ok.id;
  return CHARACTERS.find((c) => c.unlocked && !taken.has(c.id))?.id ?? want;
}

export class NetSession {
  readonly role: 'host' | 'client';
  readonly code: string;
  readonly transport: NetTransport;
  readonly clock = new ClockSync();
  state: LobbyState;
  /** Journal de diagnostic horodaté (relais, pairs, canaux, ping) — affiché dans le salon. */
  readonly log: string[] = [];
  /** Appelé à chaque nouvelle ligne du journal. */
  onLog: (line: string) => void = () => {};
  private readonly t0 = performance.now();
  private peerSeenLogged = false;
  /** Liste publique (hôte d'un salon public) : annuaire + nom généré + dernier état annoncé. */
  private directory: LobbyDirectory | null = null;
  roomName = '';
  private announced = '';
  /** Dernière erreur lisible. */
  error = '';
  driver: NetRaceDriver | null = null;
  inRaceLocal = false;

  onState: (s: LobbyState) => void = () => {};
  onError: (msg: string) => void = () => {};
  /** Retour au salon (fin de course, hôte revenu…). */
  onBackToLobby: () => void = () => {};
  /** Session terminée (hôte parti, exclu, quitté). */
  onClosed: (reason: string) => void = () => {};
  onEmote: (name: string, text: string, info: EmoteInfo) => void = () => {};
  /** Émote refusée par l'anti-spam local (secondes à attendre). */
  onEmoteLimited: (waitS: number) => void = () => {};
  /** Hôte en course : un invité vient d'arriver et attend la prochaine course dans le salon. */
  onGuestWaiting: (name: string) => void = () => {};
  /** Course lancée localement (hôte ou invité) : l'écran du salon doit s'effacer. */
  onRaceStart: () => void = () => {};
  /** Invité : a pris part à la course en cours chez l'hôte (faux = arrivé pendant la course, il attend la suivante). */
  racedThisRound = false;

  private readonly peers = new Map<string, PeerRuntime>();
  private hostPeer = '';
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastPing = 0;
  private readonly pingBuf = new ArrayBuffer(32);
  private closed = false;
  private bytesWindow: { t: number; out: number; inb: number } = { t: 0, out: 0, inb: 0 };
  /** Débit mesuré (octets/s). */
  readonly rate = { out: 0, in: 0 };
  private wantedChar: string;
  private myName: string;
  /** Anti-spam : émotes locales, et (hôte) par joueur. */
  private readonly myEmotes = new EmoteLimiter();
  private readonly peerEmotes = new Map<string, EmoteLimiter>();
  /** Hôte : ids réseau des humains de la course en cours, dans l'ordre des karts (global). */
  private raceSlots: string[] = [];
  /** Invité : mon id global dans la course en cours. */
  private myGlobal = 0;
  /** Réglage « Émotes des autres : afficher / masquer » (les siennes restent visibles). */
  showOthersEmotes = true;
  /** Fin de course : instant local (ms) du retour automatique au salon (0 = aucun). */
  returnAt = 0;
  private readonly emoteKeys = (e: KeyboardEvent): void => {
    if (!this.inRaceLocal || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const i = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
    if (i >= 0) this.emote(i);
  };

  constructor(
    role: 'host' | 'client',
    code: string,
    transport: NetTransport,
    private readonly game: NetGameApi,
    name: string,
    charId: string,
    settings: LobbySettings,
  ) {
    this.role = role;
    this.code = code;
    this.transport = transport;
    this.myName = sanitizeName(name);
    this.wantedChar = charId;
    this.state = { v: NET_PROTOCOL_VERSION, hostId: '', players: [], settings: { ...settings }, inRace: false };
  }

  /** Id réseau local (peut changer côté invité quand la stratégie de secours l'emporte). */
  get selfId(): string {
    return this.transport.selfId;
  }

  addLog(line: string): void {
    const s = `${((performance.now() - this.t0) / 1000).toFixed(1)} s · ${line}`;
    this.log.push(s);
    if (this.log.length > 40) this.log.shift();
    this.onLog(s);
  }

  get isHost(): boolean {
    return this.role === 'host';
  }

  async start(): Promise<void> {
    const t = this.transport;
    t.onPeerJoin = (id) => this.peerJoined(id);
    t.onPeerLeave = (id) => this.peerLeft(id, 'parti');
    t.onMessage = (id, data) => this.receive(id, data);
    t.onError = (m) => {
      this.error = m;
      this.addLog(`Erreur : ${m}`);
      this.onError(m);
    };
    t.onLog = (l) => this.addLog(l);
    this.addLog(`${this.isHost ? 'Création' : 'Recherche'} du salon ${this.code} (${t.kind})`);
    await t.join(roomId(this.code));
    if (this.isHost) {
      this.state.hostId = this.selfId;
      this.state.players.push({ id: this.selfId, name: this.myName, char: firstFreeCharacter(this.wantedChar, new Set()), ready: true, ping: 0, host: true, assist: isAssisted(0) });
      this.onState(this.state);
    } else {
      this.sendHello(null);
    }
    this.timer = setInterval(() => this.tick(), 250);
    window.addEventListener('keydown', this.emoteKeys);
  }

  private now(): number {
    return performance.now();
  }

  private sendJson(peer: string | null, msg: unknown): void {
    if (this.closed) return;
    this.transport.send(peer, 'rel', encodeJson(msg));
  }

  private sendHello(peer: string | null): void {
    this.sendJson(peer, { t: 'hello', v: NET_PROTOCOL_VERSION, name: this.myName, char: this.wantedChar, assist: isAssisted(0) });
  }

  /* ───────────────────────── Pairs ───────────────────────── */

  private peerJoined(id: string): void {
    this.peers.set(id, { lastHeard: this.now(), rtt: 0, bad: 0 });
    if (!this.isHost) this.sendHello(id); // au cas où l'hôte n'aurait pas reçu le premier
  }

  private peerLeft(id: string, why: string): void {
    this.peers.delete(id);
    if (this.isHost) {
      const p = this.state.players.find((x) => x.id === id);
      if (!p) return;
      this.state.players = this.state.players.filter((x) => x.id !== id);
      if (this.driver instanceof HostRaceDriver && this.inRaceLocal) {
        const kid = this.driver.peerLeft(id);
        if (kid >= 0) this.game.notify(`${p.name} a quitté l'hémicycle, un stagiaire prend le volant`);
        else this.game.notify(`${p.name} a quitté le salon (${why})`);
      } else this.game.notify(`${p.name} a quitté le salon (${why})`);
      this.broadcastState();
    } else if (id === this.hostPeer) {
      this.close('Dissolution ! Le Président de séance a quitté la partie.');
    }
  }

  /* ───────────────────────── Réception ───────────────────────── */

  private receive(id: string, data: ArrayBuffer): void {
    if (!this.peerSeenLogged) {
      this.peerSeenLogged = true;
      this.addLog(`Premier message reçu (${data.byteLength} o)`);
    }
    const p = this.peers.get(id);
    if (p) p.lastHeard = this.now();
    else this.peers.set(id, { lastHeard: this.now(), rtt: 0, bad: 0 });
    const type = msgType(data);
    if (type === MSG_PING) {
      if (data.byteLength < 9) return;
      const t0 = new DataView(data).getFloat64(1);
      const len = encodePong(this.pingBuf, t0, this.now());
      this.transport.send(id, 'fast', this.pingBuf, len);
      return;
    }
    if (type === MSG_PONG) {
      if (data.byteLength < 17) return;
      const dv = new DataView(data);
      const t0 = dv.getFloat64(1);
      const tr = dv.getFloat64(9);
      const rtt = Math.max(0, this.now() - t0);
      const pr = this.peers.get(id);
      if (pr) {
        if (pr.rtt === 0) this.addLog(`Premier ping : ${Math.round(rtt)} ms`);
        pr.rtt = pr.rtt === 0 ? rtt : pr.rtt * 0.7 + rtt * 0.3;
      }
      if (!this.isHost && id === this.hostPeer) this.clock.onPong(t0, tr, this.now());
      if (this.isHost) {
        const pl = this.state.players.find((x) => x.id === id);
        if (pl && pr) pl.ping = Math.round(pr.rtt);
      }
      return;
    }
    if (type === MSG_INPUT) {
      if (this.isHost && this.driver instanceof HostRaceDriver && !this.driver.onInput(id, data)) this.malformed(id);
      return;
    }
    if (type === MSG_SNAPSHOT) {
      if (!this.isHost && id === this.hostPeer && this.driver instanceof ClientRaceDriver) this.driver.onSnapshot(data);
      return;
    }
    if (type === MSG_JSON) {
      const msg = decodeJson(data);
      if (!msg || typeof msg !== 'object') return this.malformed(id);
      if (this.isHost) this.hostJson(id, msg as Json);
      else this.clientJson(id, msg as Json);
      return;
    }
    this.malformed(id);
  }

  private malformed(id: string): void {
    const p = this.peers.get(id);
    if (!p) return;
    p.bad++;
    if (this.isHost && p.bad > 3 * 10) this.kick(id);
  }

  /* ───────────────────────── Hôte ───────────────────────── */

  private hostJson(id: string, m: Json): void {
    const players = this.state.players;
    const me = players.find((x) => x.id === id);
    switch (m.t) {
      case 'hello': {
        if (m.v !== NET_PROTOCOL_VERSION) {
          this.sendJson(id, { t: 'refused', reason: 'Version du jeu différente : rechargez la page.' });
          return;
        }
        if (me) {
          this.broadcastState();
          return;
        }
        if (players.length >= NET_MAX_HUMANS) {
          this.sendJson(id, { t: 'refused', reason: 'Salon complet (8 députés maximum).' });
          return;
        }
        const taken = new Set(players.map((x) => x.char));
        const name = sanitizeName(String(m.name ?? ''));
        this.addLog(`Invité accepté : ${name}${this.state.inRace ? ' (course en cours : attend la suivante)' : ''}`);
        // Prêt par défaut : l'hôte peut lancer dès qu'un invité est là (il peut repasser « Pas prêt »).
        players.push({ id, name, char: firstFreeCharacter(String(m.char ?? ''), taken), ready: true, ping: 0, host: false, assist: m.assist === true });
        this.broadcastState();
        if (this.state.inRace) this.onGuestWaiting(name);
        return;
      }
      case 'pick': {
        if (!me || this.state.inRace) return;
        const want = String(m.char ?? '');
        const def = CHARACTERS.find((c) => c.id === want);
        if (def && def.unlocked && !players.some((x) => x.char === want && x.id !== id)) me.char = want;
        this.broadcastState();
        return;
      }
      case 'ready':
        // Ancien client : « Prêt » n'existe plus, tout invité présent est prêt.
        return;
      case 'emote': {
        if (!me || typeof m.i !== 'number') return;
        let lim = this.peerEmotes.get(id);
        if (!lim) this.peerEmotes.set(id, (lim = new EmoteLimiter()));
        if (lim.allow(this.now() / 1000)) this.relayEmote(me, m.i);
        return;
      }
      case 'leave':
        this.peerLeft(id, 'parti');
        return;
      default:
        if (this.driver instanceof HostRaceDriver) return; // rien d'autre attendu en course
    }
  }

  broadcastState(): void {
    if (!this.isHost) return;
    this.sendJson(null, { t: 'lobby', s: this.state });
    this.onState(this.state);
    if (this.directory) {
      const key = `${this.state.players.length}|${this.state.inRace}|${this.state.settings.trackId}`;
      if (key !== this.announced) {
        this.announced = key;
        this.directory.refresh();
      }
    }
  }

  /* ───────────────────────── Liste publique ───────────────────────── */

  /** Annonce de ce salon (liste blanche de champs, nom généré). */
  publicInfo(): RoomAnnouncement {
    const host = this.state.players.find((p) => p.host);
    return {
      v: 1,
      code: this.code,
      name: this.roomName,
      host: host?.char ?? '',
      track: this.state.settings.trackId,
      players: Math.max(1, this.state.players.length),
      max: NET_MAX_HUMANS,
      state: this.state.inRace ? 'racing' : 'lobby',
      build: LOBBY_BUILD,
    };
  }

  /** Hôte : publie le salon dans la liste publique (heartbeat jusqu'à `close`). */
  announce(directory: LobbyDirectory, name: string): void {
    if (!this.isHost || this.closed) return;
    this.directory = directory;
    this.roomName = name;
    this.announced = `${this.state.players.length}|${this.state.inRace}|${this.state.settings.trackId}`;
    this.addLog(`Salon public « ${name} »`);
    directory.announce(() => this.publicInfo());
  }

  /** Suit la liste publique des salons (sans session). Renvoie la fonction d'arrêt. */
  static listRooms(directory: LobbyDirectory, ok: AnnounceValidation, onList: (rooms: PublicRoom[]) => void): () => void {
    return directory.watch(ok, onList);
  }

  /** Réglages de l'hôte. */
  setSettings(p: Partial<LobbySettings>): void {
    if (!this.isHost) return;
    Object.assign(this.state.settings, p);
    this.broadcastState();
  }

  kick(id: string): void {
    if (!this.isHost || id === this.selfId) return;
    this.sendJson(id, { t: 'kick' });
    this.peerLeft(id, 'exclu');
  }

  canLaunch(): boolean {
    return this.isHost && !this.state.inRace;
  }

  /** « Ouvrir la séance » : construit la course, l'envoie à tous et démarre les feux dans NET_START_DELAY s. */
  launch(): boolean {
    if (!this.canLaunch()) return false;
    const s = this.state.settings;
    const humans = this.state.players.slice(0, Math.min(RACE_RACERS, this.state.players.length));
    const bots = s.bots ? RACE_RACERS - humans.length : 0;
    const seed = Math.floor(Math.random() * 1e9);
    const startAt = this.now() + NET_START_DELAY * 1000;
    const slots: NetSlot[] = humans.map((p, i) => ({ peerId: i === 0 ? null : p.id, name: p.name }));
    this.raceSlots = humans.map((p) => p.id);
    this.returnAt = 0;
    this.game.setNetResultsNote?.('');
    const opts: RaceOptions = {
      playerCharacterId: humans[0].char,
      coPlayerCharacterIds: humans.slice(1).map((p) => p.char),
      humanLabels: humans.length > 1 ? humans.map((p, i) => ({ name: p.name, color: humanColor(i) })) : undefined,
      difficulty: s.difficulty,
      laps: s.laps,
      bots,
      seed,
      skipCountdown: false,
    };
    const link = this.link();
    this.game.startNetRace(opts, s.trackId, (race) => {
      const d = new HostRaceDriver(race, slots, link, startAt, this.game.createBotBrain);
      this.driver = d;
      return d;
    });
    this.inRaceLocal = true;
    this.onRaceStart();
    const race = this.game.race;
    const poses = race.karts.map((k) => [round3(k.position.x), round3(k.position.y), round3(k.position.z), round3(k.yaw)]);
    const chars = humans.map((p) => p.char);
    const names = humans.map((p) => p.name);
    // Accessibilité : icône « aide à la conduite » des humains distants (l'hôte = id 0, posé par Game.beginRecords).
    const assists = humans.map((p, i) => (i === 0 ? isAssisted(0) : p.assist === true));
    const flags = race?.assisted as boolean[] | undefined;
    if (flags) for (let i = 1; i < assists.length; i++) flags[i] = assists[i];
    humans.forEach((p, i) => {
      if (i === 0) return;
      this.sendJson(p.id, { t: 'start', you: i, chars, names, assists, bots, seed, trackId: s.trackId, laps: s.laps, difficulty: s.difficulty, poses, startAt });
    });
    this.state.inRace = true;
    this.broadcastState();
    return true;
  }

  /** Fin de course côté hôte : retour au salon pour tout le monde. */
  hostBackToLobby(): void {
    if (!this.isHost) return;
    this.state.inRace = false;
    this.inRaceLocal = false;
    this.driver = null;
    this.returnAt = 0;
    this.raceSlots = [];
    this.game.setNetResultsNote?.('');
    this.sendJson(null, { t: 'toLobby' });
    this.broadcastState();
  }

  /**
   * Hôte, tableau final : « Relancer une course » avec les mêmes joueurs (et les invités en attente), mêmes réglages.
   * Les invités encore sur le tableau final ou déjà revenus au salon reçoivent directement le nouveau départ.
   */
  relaunch(): boolean {
    if (!this.isHost) return false;
    this.state.inRace = false;
    this.inRaceLocal = false;
    this.driver = null;
    this.returnAt = 0;
    this.addLog('Nouvelle course (relance par l’hôte)');
    return this.launch();
  }

  /** Hôte : diffuse une émote validée (texte recalculé chez chacun à partir du pilote). */
  private relayEmote(p: LobbyPlayer, i: number): void {
    if (!emoteText(p.char, i)) return;
    const slot = this.state.inRace ? this.raceSlots.indexOf(p.id) : -1;
    this.sendJson(null, { t: 'emote', name: p.name, char: p.char, i, slot });
    this.deliverEmote(p.name, p.char, i, slot, p.id === this.selfId);
  }

  private deliverEmote(name: string, char: string, i: number, slot: number, self: boolean): void {
    const text = emoteText(char, i);
    if (!text || (!self && !this.showOthersEmotes)) return;
    // Id local du kart : hôte = global ; invité = échange 0 ↔ moi.
    const racerId = slot < 0 || !this.inRaceLocal ? -1 : this.isHost ? slot : swapId(slot, this.myGlobal);
    if (racerId >= 0) this.game.showEmote?.(racerId, text);
    this.onEmote(name, text, { self, charId: char, racerId, index: i });
  }

  /** Lance l'émote `i` (0..3) — refusée par l'anti-spam (1 / NET_EMOTE_GAP s, NET_EMOTE_MAX / NET_EMOTE_WINDOW s). */
  emote(i: number): boolean {
    const me = this.me;
    if (!me || !emoteText(me.char, i)) return false;
    const now = this.now() / 1000;
    if (!this.myEmotes.allow(now)) {
      this.onEmoteLimited(Math.ceil(this.myEmotes.wait(now)));
      return false;
    }
    if (this.isHost) this.relayEmote(me, i);
    else this.sendJson(this.hostPeer || null, { t: 'emote', i });
    return true;
  }

  /** Secondes restantes avant le retour automatique au salon (0 = aucun compte à rebours). */
  get returnIn(): number {
    return this.returnAt > 0 ? Math.max(0, Math.ceil((this.returnAt - this.now()) / 1000)) : 0;
  }

  /* ───────────────────────── Client ───────────────────────── */

  private clientJson(id: string, m: Json): void {
    if (m.t === 'lobby') {
      const s = m.s as LobbyState | undefined;
      if (!s || !Array.isArray(s.players)) return;
      if (this.hostPeer && id !== this.hostPeer) return;
      if (!s.players.some((p) => p.id === this.selfId) && this.hostPeer) {
        // pas (encore) dans la liste : on se représente
        this.sendHello(id);
      }
      if (!this.hostPeer) this.addLog(`Hôte joint : état du salon reçu (${s.players.length} joueur·s)`);
      this.hostPeer = id;
      const wasInRace = this.state.inRace;
      this.state = s;
      if (!s.inRace) this.racedThisRound = false;
      if (wasInRace && !s.inRace) {
        // l'hôte a rouvert le salon : tout le monde y revient
        if (this.inRaceLocal) this.leaveRace();
        this.onBackToLobby();
      }
      this.onState(this.state);
      return;
    }
    if (id !== this.hostPeer && this.hostPeer) return;
    switch (m.t) {
      case 'refused':
        this.close(String(m.reason ?? 'Refusé par l’hôte.'));
        return;
      case 'kick':
        this.close('Vous avez été exclu du salon.');
        return;
      case 'start':
        this.clientStart(m);
        return;
      case 'emote': {
        if (typeof m.i !== 'number' || typeof m.char !== 'string') return;
        const slot = typeof m.slot === 'number' && Number.isInteger(m.slot) ? m.slot : -1;
        this.deliverEmote(String(m.name ?? '').slice(0, 24), m.char, m.i, slot, slot >= 0 ? slot === this.myGlobal : String(m.name ?? '') === this.me?.name);
        return;
      }
      case 'end': {
        // Dernier humain arrivé : retour automatique au salon dans `ms` (horloge de l'hôte, moins la demi-latence).
        const ms = Number(m.ms);
        if (Number.isFinite(ms) && ms >= 0 && ms <= 60_000) this.returnAt = this.now() + ms - this.hostRtt() / 2;
        return;
      }
      case 'toLobby':
        return;
      case 'ev':
      case 'results':
        if (this.driver instanceof ClientRaceDriver) this.driver.onJson(m);
        return;
      default:
    }
  }

  private clientStart(m: Json): void {
    const you = Number(m.you);
    const chars = (m.chars as string[] | undefined) ?? [];
    if (!(you > 0 && you < chars.length)) return;
    for (const c of chars) getCharacter(c); // valide
    const local = chars.slice();
    local[0] = chars[you];
    local[you] = chars[0];
    const opts: RaceOptions = {
      playerCharacterId: local[0],
      coPlayerCharacterIds: local.slice(1),
      difficulty: m.difficulty as Difficulty,
      laps: Number(m.laps) || 3,
      bots: Number(m.bots) || 0,
      seed: Number(m.seed) || 1,
      skipCountdown: false,
    };
    this.myGlobal = you;
    this.returnAt = 0;
    this.game.setNetResultsNote?.('');
    const names = (m.names as unknown[] | undefined) ?? [];
    if (chars.length > 1) {
      const labels = chars.map((_, i) => ({ name: String(names[i] ?? `J${i + 1}`).slice(0, 24), color: humanColor(i) }));
      opts.humanLabels = chars.map((_, i) => labels[swapId(i, you)]);
    }
    const startLocal = this.clock.samples > 0 ? this.clock.toLocal(Number(m.startAt)) : this.now() + NET_START_DELAY * 1000 - this.hostRtt() / 2;
    const link = this.link();
    this.game.startNetRace(opts, String(m.trackId), (race) => {
      const d = new ClientRaceDriver(race, you, link, startLocal);
      const poses = m.poses as number[][] | undefined;
      if (Array.isArray(poses)) d.applyPoses(poses);
      this.driver = d;
      return d;
    });
    const assists = (m.assists as unknown[] | undefined) ?? [];
    const flags = this.game.race?.assisted as boolean[] | undefined;
    if (flags) for (let i = 1; i < chars.length; i++) flags[i] = assists[swapId(i, you)] === true;
    this.inRaceLocal = true;
    this.racedThisRound = true;
    this.onRaceStart();
  }

  private hostRtt(): number {
    return this.peers.get(this.hostPeer)?.rtt ?? 0;
  }

  /** Choix du pilote (client : demande à l'hôte ; hôte : direct). */
  pick(charId: string): void {
    this.wantedChar = charId;
    if (this.isHost) {
      const me = this.state.players.find((p) => p.id === this.selfId);
      if (me && !this.state.players.some((p) => p.char === charId && p.id !== this.selfId)) me.char = charId;
      this.broadcastState();
    } else this.sendJson(this.hostPeer || null, { t: 'pick', char: charId });
  }

  get me(): LobbyPlayer | undefined {
    return this.state.players.find((p) => p.id === this.selfId);
  }

  /** Le joueur local quitte la course (tableau final / menu pause) et revient au salon. */
  leaveRace(): void {
    this.inRaceLocal = false;
    this.driver = null;
    this.game.setNetResultsNote?.('');
    if (this.isHost) this.hostBackToLobby();
  }

  /* ───────────────────────── Horloge, ping, délais ───────────────────────── */

  private link(): NetLink {
    return {
      sendFast: (peer, buf, len) => this.transport.send(peer ?? (this.isHost ? null : this.hostPeer || null), 'fast', buf, len),
      sendJson: (peer, msg) => this.sendJson(peer, msg),
      rtt: () => (this.isHost ? this.maxRtt() : this.hostRtt()),
      now: () => this.now(),
    };
  }

  private maxRtt(): number {
    let m = 0;
    for (const p of this.state.players) if (!p.host) m = Math.max(m, this.peers.get(p.id)?.rtt ?? 0);
    return m;
  }

  /** Ping (ms) affiché : vers l'hôte (client) ou pire client (hôte). */
  get ping(): number {
    return Math.round(this.isHost ? this.maxRtt() : this.hostRtt());
  }

  private tick(): void {
    if (this.closed) return;
    const now = this.now();
    if (now - this.lastPing >= NET_PING_INTERVAL * 1000) {
      this.lastPing = now;
      const len = encodePing(this.pingBuf, now);
      if (this.isHost) for (const p of this.state.players) if (!p.host) this.transport.send(p.id, 'fast', this.pingBuf, len);
      if (!this.isHost && this.hostPeer) this.transport.send(this.hostPeer, 'fast', this.pingBuf, len);
      if (!this.isHost && !this.hostPeer) this.sendHello(null);
      if (this.isHost && !this.state.inRace) this.broadcastState();
    }
    // Fin de course : l'hôte lance le compte à rebours quand le dernier humain est arrivé, puis ramène tout le monde au salon.
    if (this.isHost && this.inRaceLocal && this.state.inRace) {
      if (this.returnAt === 0 && this.game.race.playerFinishTime >= 0) {
        this.returnAt = now + NET_RETURN_DELAY * 1000;
        this.sendJson(null, { t: 'end', ms: NET_RETURN_DELAY * 1000 });
        this.addLog(`Dernier humain arrivé : retour au salon dans ${NET_RETURN_DELAY} s`);
      } else if (this.returnAt > 0 && now >= this.returnAt) {
        this.hostBackToLobby();
        this.onBackToLobby();
      }
    }
    if (this.inRaceLocal && this.returnAt > 0) this.game.setNetResultsNote?.(`Retour au salon dans ${this.returnIn} s`);
    // Délais d'expiration
    if (this.isHost) {
      for (const p of this.state.players.slice()) {
        if (p.host) continue;
        const pr = this.peers.get(p.id);
        if (!pr || now - pr.lastHeard > NET_TIMEOUT * 1000) this.peerLeft(p.id, 'délai dépassé');
      }
    } else if (this.hostPeer) {
      const pr = this.peers.get(this.hostPeer);
      if (!pr || now - pr.lastHeard > NET_TIMEOUT * 1000) this.close('Dissolution ! Le Président de séance a quitté la partie.');
    }
    // Débit
    const st = this.transport.stats;
    const w = this.bytesWindow;
    if (now - w.t >= 1000) {
      const dt = (now - w.t) / 1000;
      if (w.t > 0) {
        this.rate.out = Math.round((st.bytesOut - w.out) / dt);
        this.rate.in = Math.round((st.bytesIn - w.inb) / dt);
      }
      w.t = now;
      w.out = st.bytesOut;
      w.inb = st.bytesIn;
    }
  }

  close(reason = ''): void {
    if (this.closed) return;
    if (!this.isHost && this.hostPeer && reason === '') this.sendJson(this.hostPeer, { t: 'leave' });
    this.closed = true;
    this.directory?.unannounce();
    this.directory = null;
    if (this.timer) clearInterval(this.timer);
    window.removeEventListener('keydown', this.emoteKeys);
    this.transport.close();
    const wasRacing = this.inRaceLocal;
    this.inRaceLocal = false;
    this.driver = null;
    if (wasRacing && this.game.net) this.game.toMenu();
    this.onClosed(reason);
  }

  get isClosed(): boolean {
    return this.closed;
  }

  /** Infos de debug (`window.__game.net`). */
  debugInfo(): Record<string, unknown> {
    const peers = [...this.peers.entries()].map(([id, p]) => ({ id, rtt: Math.round(p.rtt), fast: this.transport.fastOpen(id) }));
    return {
      role: this.role,
      code: this.code,
      roomName: this.roomName,
      transport: this.transport.kind,
      signal: this.transport.diag(),
      log: this.log.slice(),
      selfId: this.selfId,
      hostId: this.isHost ? this.selfId : this.hostPeer,
      players: this.state.players.map((p) => ({ name: p.name, char: p.char, ready: p.ready, ping: p.ping, host: p.host })),
      returnIn: this.returnIn,
      lobbyInRace: this.state.inRace,
      racedThisRound: this.racedThisRound,
      peers,
      ping: this.ping,
      clockOffset: Math.round(this.clock.offset),
      bytesOutPerSec: this.rate.out,
      bytesInPerSec: this.rate.in,
      inRace: this.inRaceLocal,
      race: this.driver ? { ...this.driver.debug } : null,
      closed: this.closed,
    };
  }
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}
