/**
 * Session en ligne (DESIGN §12.2.2 / §12.2.4) : salon (« Salon de l'Élysée »), arbitrage des pilotes uniques,
 * réglages de l'hôte, prêt, lancement synchronisé, routage des messages vers le pilote de course, ping,
 * horloge, délais d'expiration (client parti → stagiaire ; hôte parti → un invité prend sa suite, voir `heir.ts`).
 * Ne connaît le jeu que par `NetGameApi` (implémentée par core/Game).
 */
import { hasBadWord } from '../text/wordFilter';
import type { Difficulty, TeamChoice } from '../core/types';
import type { RaceManager, RaceOptions } from '../core/RaceManager';
import type { BotBrainFactory } from '../core/fallbacks';
import { CHARACTERS, drawable, getCharacter } from '../data/characters';
import {
  FIXED_DT,
  NET_TICK_STEPS,
  NET_HEIR_ASK,
  NET_HEIR_COLLECT,
  NET_HEIR_LEAD,
  NET_HEIR_RESUME,
  NET_HEIR_WAIT,
  NET_HOST_CONFIRM,
  NET_HOST_GRACE,
  NET_HOST_HEARD,
  NET_LOCAL_PLAYERS_MAX,
  NET_NAME_MAX,
  NET_PAUSE_COUNTDOWN,
  NET_PAUSE_MAX,
  NET_PING_INTERVAL,
  NET_PROTOCOL_VERSION,
  NET_RELAY_PING_INTERVAL,
  NET_RELAY_STATE_INTERVAL,
  NET_RESUME_MAX,
  NET_RESUME_STAMP,
  NET_RESUME_WAIT,
  NET_RETURN_DELAY,
  NET_RIVAL_TIME,
  NET_SEAT_KEY_KEEP,
  NET_CITY_WAIT,
  NET_START_DELAY,
  NET_STALL_MIN,
  NET_TIMEOUT,
} from '../physics/tuning';
import { MSG_INPUT, MSG_JSON, MSG_PING, MSG_PONG, MSG_SNAPSHOT, decodeJson, encodeJson, encodePing, encodePong, msgType } from './protocol';
import { ClockSync } from './clock';
import { heirOrder, parseHeirKarts, yields } from './heir';
import { ClientRaceDriver, HostRaceDriver, type NetLink, type NetRaceDriver, type NetSlot } from './NetRace';
import { botsFor, canAddDuo, defaultDuoName, expandSeats, localPermutation as localPermutationFor, roomLimit, seatCount, seatsOf, takenChars, type SeatDuo } from './seats';
import { chooseTeam, driverOpen, enterTeams, fitPlace, lobbyPlaces, parseLineup, parseMode, parseTeam, type NetMode, type TeamPlace } from './teamLobby';
import { PAUSE_TEXT, PauseRules, type PauseRefusal, type PauseView, type ResumeReason } from './pause';
import { EmoteLimiter, emoteSpoken, emoteText } from './emotes';
import { humanColor, teamHumanColor } from '../core/humans';
import { teamScore } from '../core/teams';
import { provisionalLine, TEAM_LOBBY_TEXTS } from '../ui/teamTexts';
import { isAssisted } from '../ui/a11yPrefs';
import type { NetTransport, PeerPath } from './transport';
import { RaceReport, type Measures } from './report';
import { isGameId, newGameId, type ReportHead } from './reports/model';
import { LagMonitor, devicePower, parsePower, type DevicePower } from './health';
import { shouldUseMobile } from '../mobile/detect';
import { roomId } from './roomCode';
import { clearMemo, isSeatKey, newSeatKey, saveMemo, type ResumeMemo } from './resumeMemo';
import { parseVariantTrackId } from '../track/variants/ids';
import type { LobbyDirectory } from './lobbyDirectory';
import { LOBBY_BUILD, type AnnounceValidation, type PublicRoom, type RoomAnnouncement } from './lobbyAnnounce';

/** Ce que la session utilise du jeu (implémenté par `Game`). */
export interface NetGameApi {
  readonly race: RaceManager;
  net: NetRaceDriver | null;
  /** `localPlayers` : 1, ou 2 si ce poste joue à deux (écran partagé ; karts locaux 0 et 1). `records` faux : rien n'est enregistré. */
  startNetRace(opts: RaceOptions, trackId: string, makeDriver: (race: RaceManager) => NetRaceDriver, localPlayers?: number, records?: boolean): void;
  /** Le code de la ville est-il là ? (absents : toujours) `show` : attente et échec affichés. */
  cityReady?(trackId: string): boolean;
  loadCity?(trackId: string, show?: boolean): Promise<boolean>;
  /** Circuit probable : à construire d'avance quand rien ne bouge (null : aucun). */
  planTrack?(trackId: string | null): void;
  /** Construit le circuit derrière l'écran de chargement avant `startNetRace` ; null : prêt, partir tout de suite. */
  prepareTrack?(trackId: string): Promise<boolean> | null;
  /** Quitte la course en ligne (retour aux menus, pilote réseau libéré). */
  toMenu(): void;
  /** Ce poste devient l'hôte de la course en cours. */
  replaceNet?(driver: NetRaceDriver): void;
  notify(text: string): void;
  readonly createBotBrain?: BotBrainFactory;
  /** Émote : bulle au-dessus du kart local `racerId` + voix (optionnel). */
  showEmote?(racerId: number, text: string, spoken: string): void;
  /** Ligne d'info du tableau final (compte à rebours du retour au salon) ; '' = masquée. */
  setNetResultsNote?(text: string): void;
  /** Des joueurs roulent-ils encore ? (boutons du classement provisoire) */
  setNetRacing?(racing: boolean): void;
  /** Appelé à chaque image de course : durée et intervalle visé (ms). */
  onNetFrame?: ((ms: number, budgetMs: number) => void) | null;
  /** Cadence de la dernière course sur ce poste (0 = aucune) et limite choisie. */
  readonly raceFps?: number;
  readonly fpsCap?: number;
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
  /** Second joueur sur ce poste (« 👥 2 joueurs sur ce poste ») : le poste compte pour 2 places. */
  duo?: SeatDuo | null;
  /** Coalitions : choix de camp du J1 du poste (celui du J2 est dans `duo`). Sans effet si son pilote a un camp. */
  team?: TeamChoice;
  /** Puissance du poste (`src/net/health.ts`) : sert à conseiller un autre hôte. Absent = version plus ancienne. */
  power?: DevicePower;
  /** Joint par le relais de secours (posé par l'hôte, affichage). */
  relay?: boolean;
}

export interface LobbySettings {
  trackId: string;
  laps: number;
  difficulty: Difficulty;
  /** Ignoré en Coalitions, où les bots complètent toujours chaque camp. */
  bots: boolean;
  /** Absent = course normale. */
  mode?: NetMode;
}

export interface LobbyState {
  v: number;
  hostId: string;
  players: LobbyPlayer[];
  settings: LobbySettings;
  inRace: boolean;
  /** Places du salon (`roomLimit`), décidées par l'hôte. */
  max: number;
  /** Combien de fois l'hôte a changé (absent = 0). */
  e?: number;
  /** En course : poste et joueur de chaque kart humain (numéros communs) ; '' = joueur revenu au salon. */
  slots?: string[];
}

/** Invité sans hôte : la recherche du successeur. */
interface Election {
  at: number;
  /** L'hôte a dit au revoir : inutile de douter. */
  said: boolean;
  /** Successeur attendu, et depuis quand (ou sa dernière nouvelle). */
  heir: string;
  heirAt: number;
  askedAt: number;
  /** Successeurs restés muets. */
  skipped: Set<string>;
  /** Successeur à qui ce poste a donné son accord. */
  agreed: string;
  /** Accords reçus, si c'est ce poste : dernier tick joué et karts (`HEIR_KART`). */
  ok: Map<string, { tick: number; karts: number[][] }>;
}


interface PeerRuntime {
  lastHeard: number;
  rtt: number;
  bad: number;
  lastPing: number;
  /** Hôte : dernière fois que ce poste s'est adressé à nous comme à son hôte. */
  asked: number;
  /** Dernières latences brutes (ms) : médiane et p95 du diagnostic. */
  samples: number[];
}

/** Textes d'absence et de retour, regroupés pour la traduction. */
const TEXT = {
  hostSilent: 'L’hôte ne répond plus, on l’attend…',
  hostBack: 'L’hôte est de retour',
  dissolved: 'Dissolution ! Le Président de séance a quitté la partie.',
  guestBack: (name: string): string => `${name} est de retour et reprend le volant`,
  youAreBack: 'Vous revoilà : à vous le volant !',
  tooLate: 'Trop tard pour reprendre le volant : un stagiaire finit votre course',
  heirWait: 'L’hôte est parti : la partie continue dans un instant…',
  heirMe: 'Vous êtes maintenant l’hôte de la partie',
  heirOther: (name: string): string => `${name} est maintenant l’hôte de la partie`,
  cutOff: 'Liaison perdue avec la partie. Revenez avec le même code.',
  movedOn: 'La partie a continué avec un nouvel hôte. Rejoignez-la avec le même code.',
  roomGone: 'Salon introuvable : la partie est terminée ou l’hôte est parti.',
} as const;

/** Refus liés au nombre de places (textes traduits par `src/i18n/wire.ts`). */
export const ROOM_TEXT = {
  full: (max: number): string => `Salon complet (${max} députés maximum).`,
  teamsFull: (max: number): string => `Salon complet : ${max} joueurs maximum en mode Coalitions.`,
  teamsTooMany: (max: number, n: number): string => `Mode Coalitions impossible : ${max} joueurs maximum, vous êtes ${n}.`,
  seatLost: 'Votre place n’est plus reconnue par l’hôte.',
  seatMoved: 'Votre place a été reprise depuis une autre page.',
} as const;

/** Page rechargée, ce que le joueur retrouve : son kart, ou le salon (trop tard, course finie, pas de course à reprendre). */
export type ResumedAs = 'race' | 'late' | 'done' | 'lobby';

/** Hôte : place d'un invité, retrouvée par sa clé même si la page (donc l'identifiant réseau) a changé. */
interface SeatRecord {
  id: string;
  p: LobbyPlayer;
  leftAt: number;
}

/** Course finie sur ce poste : de quoi composer son bilan. */
export interface RaceOver {
  head: Pick<ReportHead, 'game' | 'role' | 'mode' | 'cc' | 'track' | 'variant'>;
  measures: Measures & { humans: number; bots: number };
}

type Json = { t?: unknown; [k: string]: unknown };

export function sanitizeName(raw: string): string {
  const s = raw.replace(/\s+/g, ' ').trim().slice(0, NET_NAME_MAX);
  return s.length >= 2 && !hasBadWord(s) ? s : `Député·e n°${1 + Math.floor(Math.random() * 577)}`;
}

/**
 * Pose un pseudo reçu (place `local` : 0 = J1, 1 = J2) avec les règles habituelles. Le J2 encore au pseudo par
 * défaut « <pseudo> (J2) » suit le J1. Renvoie faux si la demande est invalide (rien n'est modifié).
 */
export function renamePlayer(p: Pick<LobbyPlayer, 'name' | 'duo'>, raw: unknown, local: unknown = 0): boolean {
  if (typeof raw !== 'string') return false;
  if (local === 1) {
    if (!p.duo) return false;
    p.duo.name = sanitizeDuoName(raw, p.name);
    return true;
  }
  if (local !== 0) return false;
  const follows = !!p.duo && p.duo.name === defaultDuoName(p.name);
  p.name = sanitizeName(raw);
  if (p.duo && follows) p.duo.name = defaultDuoName(p.name);
  return true;
}

/**
 * Message affiché quand deux versions du protocole se rencontrent dans un salon. `theirs` = version de l'autre pair.
 * Toujours « rechargez la page » pour celui qui est en retard.
 */
export function versionMismatchText(theirs: number, ours = NET_PROTOCOL_VERSION): string {
  return theirs > ours
    ? 'Mettez à jour : ce salon utilise une version plus récente d’Élysée Kart. Rechargez la page.'
    : 'Ce salon utilise une ancienne version d’Élysée Kart : l’hôte doit mettre à jour (recharger la page).';
}

/** Premier pilote débloqué libre en partant de `want`. */
export function firstFreeCharacter(want: string, taken: Set<string>): string {
  const ok = CHARACTERS.find((c) => c.id === want && c.unlocked && !taken.has(c.id));
  if (ok) return ok.id;
  return CHARACTERS.find((c) => drawable(c) && !taken.has(c.id))?.id ?? want;
}

export class NetSession {
  /** Un invité peut devenir hôte (`promote`). */
  role: 'host' | 'client';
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
  /** Joueur `local` de ce poste immobile : secondes avant qu'un bot prenne le volant ; 0 = reparti ; -1 = remplacé. */
  onIdle: (local: number, left: number) => void = () => {};
  /** La pause commune commence, change ou se termine (`pause`). */
  onPause: () => void = () => {};
  /** Demande de pause refusée par l'hôte. */
  onPauseRefused: (why: PauseRefusal) => void = () => {};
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
  /** Tous les joueurs sont arrivés, ceux de ce poste compris. Une fois par course, jamais après un abandon. */
  onRaceOver: (r: RaceOver) => void = () => {};
  /** Invité : a pris part à la course en cours chez l'hôte (faux = arrivé pendant la course, il attend la suivante). */
  racedThisRound = false;

  private readonly peers = new Map<string, PeerRuntime>();
  private hostPeer = '';
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastTick = 0;
  private lastPing = 0;
  private lastRelayState = 0;
  private readonly pingBuf = new ArrayBuffer(32);
  private closed = false;
  private bytesWindow: { t: number; out: number; inb: number } = { t: 0, out: 0, inb: 0 };
  /** Débit mesuré (octets/s). */
  readonly rate = { out: 0, in: 0 };
  private wantedChar: string;
  private wantedTeam: TeamChoice = 'auto';
  private myName: string;
  /** Anti-spam : émotes locales, et (hôte) par joueur. */
  private readonly myEmotes = new EmoteLimiter();
  private readonly peerEmotes = new Map<string, EmoteLimiter>();
  /** Hôte : ids réseau des humains de la course en cours, dans l'ordre des karts (global). */
  private raceSlots: string[] = [];
  /** Course en cours (graine) : un invité revenu prouve ainsi qu'il est encore dans celle-ci. */
  private raceSeed = 0;
  /** Hôte : joueurs disparus pendant la course (pilote et J2 à leur rendre). */
  private readonly gone = new Map<string, { p: LobbyPlayer; at: number; reserved: boolean }>();
  /** Hôte : clé secrète → place. Jamais dans l'état du salon ni dans le journal. */
  private readonly seatKeys = new Map<string, SeatRecord>();
  /** Hôte : postes rechargés qui chargent la course ; leur kart leur est rendu à leur `here`. */
  private readonly returning = new Set<string>();
  /** Invité : clé de sa place, reprise en cours, `here` à envoyer dès que la course tourne. */
  private resumeKey = '';
  private resuming: ResumeMemo | null = null;
  private resumeUntil = 0;
  private hereDue = false;
  private lastStamp = 0;
  /** Invité, page rechargée : l'hôte a répondu. */
  onResumed: (as: ResumedAs) => void = () => {};
  /** Hôte : règles de la pause commune ; les deux : pause en cours vue d'ici. */
  private readonly pauseRules = new PauseRules();
  private pauseView: PauseView | null = null;
  /** Invité : depuis quand l'hôte, toujours connecté, ne répond plus (ms ; 0 = il répond). */
  private hostSilentAt = 0;
  /* Départ de l'hôte */
  private election: Election | null = null;
  /** Postes partis en le disant. */
  private readonly byes = new Set<string>();
  /** Invité : un successeur nous demande si l'hôte est perdu. */
  private doubt: { id: string; at: number } | null = null;
  /** Invité : reprise de la course annoncée par le nouvel hôte (son heure, ms ; 0 = aucune). */
  private resumeAt = 0;
  /** Hôte : postes qui ont été ses invités, et ceux qui peuvent se croire hôtes à sa place. */
  private readonly met = new Set<string>();
  private readonly rivals = new Set<string>();
  private rivalSince = 0;
  private rivalSeen = 0;
  /** Ids globaux de mes karts dans la course en cours (J1, J2 éventuel). */
  private myGlobals: number[] = [];
  /** Numéro commun → kart de ce poste (vide = identiques : hôte depuis le départ). */
  private toLocal: readonly number[] = [];
  /** Souhait local : jouer à deux sur ce poste (pseudo et pilote du J2). */
  private wantDuo: SeatDuo | null = null;
  /** Réglage « Émotes des autres : afficher / masquer » (les siennes restent visibles). */
  showOthersEmotes = true;
  /** Fin de course : instant local (ms) du retour automatique au salon (0 = aucun). */
  returnAt = 0;
  private readonly emoteKeys = (e: KeyboardEvent): void => {
    if (!this.inRaceLocal || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const i = EMOTE_KEYS_P1.indexOf(e.code);
    if (i >= 0) this.emote(i, 0);
    else if (this.me?.duo) {
      const j = EMOTE_KEYS_P2.indexOf(e.code);
      if (j >= 0) this.emote(j, 1);
    }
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
    this.state = { v: NET_PROTOCOL_VERSION, hostId: '', players: [], settings: { ...settings }, inRace: false, max: this.roomMax(settings.mode) };
  }

  /** Avant `start` : cette page rechargée reprend sa place au lieu d'entrer comme un nouveau. */
  resumeFrom(m: ResumeMemo): void {
    this.resuming = m;
    this.resumeUntil = this.now() + NET_RESUME_WAIT * 1000;
    if (m.duo) this.wantDuo = { ...m.duo, assist: isAssisted(1), team: 'auto' };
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
    t.onPath = (id) => this.pathChanged(id);
    this.addLog(`${this.isHost ? 'Création' : 'Recherche'} du salon ${this.code} (${t.kind})`);
    await t.join(roomId(this.code));
    if (this.isHost) {
      this.state.hostId = this.selfId;
      this.state.players.push({ id: this.selfId, name: this.myName, char: firstFreeCharacter(this.wantedChar, new Set()), ready: true, ping: 0, host: true, assist: isAssisted(0), team: this.wantedTeam, power: this.power });
      if (this.wantDuo) this.applyDuo(this.state.players[0], this.wantDuo);
      this.prepareCity();
      this.onState(this.state);
    } else {
      this.sendHello(null);
    }
    this.timer = setInterval(() => this.tick(), 250);
    this.game.onNetFrame = (ms, budget) => {
      this.lag.frame(ms, budget);
      this.report?.frame(ms);
    };
    window.addEventListener('keydown', this.emoteKeys);
  }

  /** Hôte sur téléphone ou tablette : salon plus petit. Lu une fois, la limite ne change pas sous les joueurs. */
  private readonly phoneHost = shouldUseMobile();

  /** Puissance de ce poste, revue après chaque course. */
  private get power(): DevicePower {
    return devicePower(shouldUseMobile(), typeof navigator === 'undefined' ? undefined : navigator.hardwareConcurrency, this.game.raceFps, this.game.fpsCap);
  }

  /** Origine du lag en course ('' = aucun) ; mesurée une fois par seconde. */
  readonly lag = new LagMonitor();
  /** Mesures de la dernière course en ligne de ce poste (null = aucune). */
  report: RaceReport | null = null;
  /** Course en cours, pour son bilan ; null dès qu'il est rendu ou perdu. */
  private raceInfo: { game: string; trackId: string; mode: NetMode; cc: Difficulty } | null = null;

  /** Course finie, ou quittée après l'arrivée. */
  private raceOver(): void {
    const info = this.raceInfo;
    const d = this.driver;
    const r = this.report;
    this.raceInfo = null;
    if (!info || !d || !r || r.empty || !r.linked) return;
    const race = this.game.race;
    for (let i = 0; i < d.localCount; i++) if (!race.racers[i]?.finished) return;
    const { trackId, variant } = parseVariantTrackId(info.trackId);
    const humans = race.humanIds.length;
    this.onRaceOver({
      head: { game: info.game, role: this.role === 'host' ? 'host' : 'guest', mode: info.mode, cc: info.cc, track: trackId, variant },
      measures: { ...r.measures(), humans, bots: race.racers.length - humans },
    });
  }

  private lagAt = 0;
  private lagTick = -1;
  private hostSaysSlow = false;

  private watchLag(now: number): void {
    const dt = (now - this.lagAt) / 1000;
    if (dt < 1) return;
    this.lagAt = now;
    const d = this.driver;
    if (!d || !this.inRaceLocal || d.freeze.frozen || !d.debug.started || dt > NET_STALL_MIN + 1) {
      this.report?.idle();
      this.lag.reset();
      this.lagTick = -1;
      return;
    }
    const tick = d.debug.hostTick ?? -1;
    const t = this.transport;
    const sample = {
      rtt: this.isHost ? this.maxRtt(true) : this.hostRtt(),
      jitter: d.debug.jitter ?? 0,
      hostRate: this.isHost || this.lagTick < 0 ? -1 : ((tick - this.lagTick) * FIXED_DT * NET_TICK_STEPS) / dt,
      hostSaysSlow: this.hostSaysSlow,
      relayed: !this.isHost && this.relayed,
      clogged: this.isHost ? this.state.players.some((p) => !p.host && t.clogged?.(p.id)) : (t.clogged?.(this.hostPeer) ?? false),
    };
    const changed = this.lag.second(sample);
    if (this.game.race.phase !== 'racing') this.report?.idle(); // feux, arrivée
    else this.report?.second({ dt, rtt: sample.rtt, jitter: sample.jitter, path: this.worstPath, cause: this.lag.last }, d.debug);
    this.lagTick = tick;
    if (!changed) return;
    this.addLog(`Lag : ${this.lag.cause || 'terminé'}`);
    if (this.isHost) this.sendJson(null, { t: 'hostLag', on: this.lag.cause === 'device' });
  }

  private now(): number {
    return performance.now();
  }

  private sendJson(peer: string | null, msg: unknown): void {
    if (this.closed) return;
    this.transport.send(peer, 'rel', encodeJson(msg));
  }

  private sendHello(peer: string | null): void {
    const r = this.resuming;
    if (r) {
      // La clé ne part que vers l'hôte connu, jamais à la cantonade.
      for (const to of r.hosts) if (peer ? to === peer : this.peers.has(to)) this.sendJson(to, { t: 'hello', v: NET_PROTOCOL_VERSION, seat: r.key, assist: isAssisted(0), power: this.power });
      return;
    }
    this.sendJson(peer, { t: 'hello', v: NET_PROTOCOL_VERSION, name: this.myName, char: this.wantedChar, assist: isAssisted(0), team: this.wantedTeam, duo: this.wantDuo, power: this.power, race: this.inRaceLocal ? this.raceSeed : undefined });
  }

  /* ───────────────────────── Pairs ───────────────────────── */

  /** Le pair a changé de chemin (direct ↔ relais) : on oublie l'ancienne erreur et on lui redonne l'état du salon. */
  private pathChanged(id: string): void {
    this.error = '';
    const p = this.peers.get(id);
    if (p) p.lastHeard = this.now();
    if (this.isHost && this.state.players.some((x) => x.id === id)) this.broadcastState();
    else this.onState(this.state);
    // L'hôte nous a peut-être retirés pendant la coupure : on se représente (sans effet sinon).
    if (!this.isHost && this.inRaceLocal && id === this.hostPeer) this.sendHello(id);
  }

  /** Chemin suivi vers l'hôte, ou le moins bon des chemins vers les invités. */
  private get worstPath(): PeerPath {
    const path = (id: string): PeerPath => this.transport.path?.(id) ?? 'direct';
    if (!this.isHost) return path(this.hostPeer);
    let worst: PeerPath = 'direct';
    for (const p of this.state.players) {
      if (p.host) continue;
      const x = path(p.id);
      if (x === 'relay' || (x === 'turn' && worst === 'direct')) worst = x;
    }
    return worst;
  }

  /** Ce poste passe-t-il par le relais (invité), ou l'un de ses invités (hôte) ? */
  get relayed(): boolean {
    const t = this.transport;
    if (!this.isHost) return t.path?.(this.hostPeer) === 'relay';
    return this.state.players.some((p) => !p.host && t.path?.(p.id) === 'relay');
  }

  private peerJoined(id: string): void {
    this.peers.set(id, { lastHeard: this.now(), rtt: 0, bad: 0, lastPing: 0, asked: 0, samples: [] });
    this.byes.delete(id);
    if (this.hostPeer && id !== this.hostPeer) return; // un autre invité, ou un hôte remplacé
    if (!this.isHost) this.sendHello(id); // au cas où l'hôte n'aurait pas reçu le premier
  }

  /** `quit` : départ voulu ou exclusion, sans retour possible dans la course. */
  private peerLeft(id: string, why: string, quit = false): void {
    const heard = this.peers.get(id)?.lastHeard;
    this.peers.delete(id);
    if (this.isHost) {
      const p = this.state.players.find((x) => x.id === id);
      if (!p) return;
      this.addLog(`${p.name} retiré : ${why}${heard === undefined ? '' : ` (silence ${((this.now() - heard) / 1000).toFixed(1)} s)`}`);
      this.state.players = this.state.players.filter((x) => x.id !== id);
      this.returning.delete(id);
      for (const [key, r] of this.seatKeys) {
        if (r.id !== id) continue;
        if (quit) this.seatKeys.delete(key);
        else r.leftAt = this.now();
      }
      if (this.driver instanceof HostRaceDriver && this.inRaceLocal) {
        const kid = this.driver.peerLeft(id, quit);
        if (!quit) this.gone.set(id, { p, at: this.now(), reserved: this.driver.canReturn(id) });
        if (kid >= 0) this.game.notify(`${p.name} a quitté l'hémicycle, un stagiaire prend le volant`);
        else this.game.notify(`${p.name} a quitté le salon (${why})`);
        this.pauseLeft(id);
      } else this.game.notify(`${p.name} a quitté le salon (${why})`);
      this.broadcastState();
    } else if (id === this.hostPeer) this.hostLost(this.byes.has(id));
    else if (this.election) this.runElection(this.now());
  }

  /* ───────────────────────── Réception ───────────────────────── */

  private receive(id: string, data: ArrayBuffer): void {
    if (!this.peerSeenLogged) {
      this.peerSeenLogged = true;
      this.addLog(`Premier message reçu (${data.byteLength} o)`);
    }
    const p = this.peers.get(id);
    if (p) p.lastHeard = this.now();
    else this.peers.set(id, { lastHeard: this.now(), rtt: 0, bad: 0, lastPing: 0, asked: 0, samples: [] });
    const type = msgType(data);
    if (this.election && id === this.hostPeer && !this.election.said) this.hostFound();
    if (this.isHost && (type === MSG_PING || type === MSG_INPUT)) this.peers.get(id)!.asked = this.now();
    if (type === MSG_PING) {
      if (data.byteLength < 9) return;
      const t0 = new DataView(data).getFloat64(1);
      const len = encodePong(this.pingBuf, t0, this.now());
      this.transport.send(id, 'fast', this.pingBuf, len);
      // Retiré pendant une absence, il l'ignore encore : cet état du salon l'amène à se représenter.
      if (this.isHost && this.state.inRace && !this.state.players.some((x) => x.id === id)) this.sendJson(id, { t: 'lobby', s: this.state });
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
        pr.samples.push(Math.round(rtt));
        if (pr.samples.length > 64) pr.samples.shift();
        pr.rtt = pr.rtt === 0 ? rtt : pr.rtt * 0.7 + rtt * 0.3;
      }
      if (!this.isHost && id === this.hostPeer) {
        this.clock.onPong(t0, tr, this.now());
        this.planResume();
      }
      if (this.isHost) {
        const pl = this.state.players.find((x) => x.id === id);
        if (pl && pr) pl.ping = Math.round(pr.rtt);
      }
      return;
    }
    if (type === MSG_INPUT) {
      if (this.isHost && this.driver instanceof HostRaceDriver) {
        this.report?.packet(id, this.now());
        if (!this.driver.onInput(id, data)) this.malformed(id);
      }
      return;
    }
    if (type === MSG_SNAPSHOT) {
      if (!this.isHost && id === this.hostPeer && this.driver instanceof ClientRaceDriver) {
        this.report?.packet(id, this.now());
        this.driver.onSnapshot(data);
      }
      return;
    }
    if (type === MSG_JSON) {
      const msg = decodeJson(data);
      if (!msg || typeof msg !== 'object') return this.malformed(id);
      if ((msg as Json).t === 'bye') {
        this.byes.add(id);
        if (!this.isHost && id === this.hostPeer) this.hostLost(true);
        return;
      }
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
          const theirs = typeof m.v === 'number' ? m.v : 0;
          this.addLog(`Pair refusé : version ${theirs} ≠ ${NET_PROTOCOL_VERSION}`);
          this.sendJson(id, { t: 'refused', reason: versionMismatchText(NET_PROTOCOL_VERSION, theirs) });
          return;
        }
        if (me) {
          this.broadcastState();
          this.giveSeat(me);
          this.sendPause(id); // il s'est peut-être mis (ou remis) à jour pendant une coupure
          return;
        }
        if (m.seat !== undefined) {
          this.resumeSeat(id, m);
          return;
        }
        if (this.roomFull(id)) return;
        // Encore dans la course en cours : c'est un retour, pas une arrivée.
        const racing = this.state.inRace && typeof m.race === 'number';
        const gone = racing && m.race === this.raceSeed ? this.gone.get(id)?.p : undefined;
        this.gone.delete(id);
        const taken = takenChars(players);
        const name = sanitizeName(String(m.name ?? ''));
        this.addLog(`Invité ${gone ? 'revenu' : 'accepté'} : ${name}${this.state.inRace && !gone ? ' (course en cours : attend la suivante)' : ''}`);
        // Prêt par défaut : l'hôte peut lancer dès qu'un invité est là (il peut repasser « Pas prêt »).
        const pl: LobbyPlayer = { id, name, char: firstFreeCharacter(gone?.char ?? String(m.char ?? ''), taken), ready: true, ping: 0, host: false, assist: m.assist === true, team: gone ? gone.team : parseTeam(m.team), power: parsePower(m.power) };
        this.admit(pl, gone ? (gone.duo ?? null) : parseDuo(m.duo), taken);
        this.giveSeat(pl);
        if (gone && this.guestBack(pl)) return;
        // Il roule encore dans une course qui n'est plus la nôtre : retour au salon.
        if (racing) this.sendJson(id, { t: 'toLobby', late: true });
        if (this.state.inRace) this.onGuestWaiting(pl.duo ? `${name} (+ J2)` : name);
        return;
      }
      case 'pick': {
        if (!me || this.state.inRace) return;
        this.pickFor(me, String(m.char ?? ''), m.s === 1 ? 1 : 0);
        this.broadcastState();
        return;
      }
      case 'team': {
        if (!me || this.state.inRace) return;
        this.teamFor(me, parseTeam(m.team), m.s === 1 ? 1 : 0);
        this.broadcastState();
        return;
      }
      case 'duo': {
        if (!me || this.state.inRace) return;
        const duo = m.on === true ? parseDuo(m.duo) : null;
        if (duo && !canAddDuo(players, id, this.maxSeats - this.reserved(id))) this.sendJson(id, { t: 'notice', text: 'Salon complet : pas de place pour un 2e joueur sur votre poste.' });
        else this.applyDuo(me, duo);
        this.broadcastState();
        return;
      }
      case 'name': {
        // Un invité ne renomme que son propre poste (`id` vient du transport), et seulement au salon.
        if (!me || this.state.inRace) return;
        if (renamePlayer(me, m.name, m.s ?? 0)) this.broadcastState();
        else this.malformed(id);
        return;
      }
      case 'ready':
        // `v` : la ville du salon est chargée sur ce poste. Un poste qui ne dit rien (version d'avant) est réputé prêt.
        if (!me || typeof m.v !== 'boolean') return;
        this.cityLoaded.set(id, m.v);
        this.launchIfReady();
        return;
      case 'emote': {
        if (!me || typeof m.i !== 'number') return;
        let lim = this.peerEmotes.get(id);
        if (!lim) this.peerEmotes.set(id, (lim = new EmoteLimiter()));
        if (lim.allow(this.now() / 1000)) this.relayEmote(me, m.i, m.s === 1 ? 1 : 0);
        return;
      }
      case 'here':
        // Page rechargée : la course tourne chez lui, le stagiaire rend le volant.
        if (me && this.returning.delete(id)) this.guestBack(me);
        return;
      case 'quitRace': {
        // Retour anticipé au salon : le joueur reste dans la session, sa course ne retient personne.
        if (me && this.driver instanceof HostRaceDriver && this.driver.peerLeft(id, true) > 0) this.game.notify(`${me.name} est revenu au salon, un stagiaire prend le volant`);
        this.pauseLeft(id);
        if (this.state.inRace) {
          this.raceSlots = this.raceSlots.map((k) => (k.startsWith(`${id}#`) ? '' : k));
          this.broadcastState();
        }
        return;
      }
      case 'pause': {
        if (!me || !this.inRaceLocal) return;
        if (m.on === true) this.hostPause(id);
        else if (this.pauseRules.resume(id, false, this.now())) this.hostResume();
        return;
      }
      case 'leave':
        this.peerLeft(id, 'parti', true);
        return;
      case 'heir':
        // Il me croit parti (ou un autre) : je suis là. L'état du salon le fait revenir s'il n'y est plus.
        if (m.e === this.epoch) this.sendJson(id, { t: 'hostHere' });
        this.sendJson(id, { t: 'lobby', s: this.state });
        return;
      case 'rival':
        this.meetRival(id, m);
        return;
      default:
        if (this.driver instanceof HostRaceDriver) return; // rien d'autre attendu en course
    }
  }

  /**
   * Hôte : places gardées aux joueurs coupés en pleine course, le temps de la reprise (hors poste `except`). Une place
   * réservée compte comme occupée pour tout nouvel arrivant.
   */
  private reserved(except = ''): number {
    const d = this.driver instanceof HostRaceDriver && this.inRaceLocal ? this.driver : null;
    let n = 0;
    for (const [id, g] of this.gone) {
      if (id === except || !g.reserved) continue;
      if (d ? d.canReturn(id) : this.now() - g.at <= NET_RESUME_MAX * 1000) n += seatsOf(g.p);
    }
    return n;
  }

  /** Hôte : refuse `id` s'il ne reste aucune place, celles des absents comprises (sauf la sienne, sous `was`). */
  private roomFull(id: string, was = id): boolean {
    if (seatCount(this.state.players) + this.reserved(was) < this.maxSeats) return false;
    this.sendJson(id, { t: 'refused', reason: (this.mode === 'teams' ? ROOM_TEXT.teamsFull : ROOM_TEXT.full)(this.maxSeats) });
    return true;
  }

  /** Hôte : installe un poste (pilote déjà libre) et son J2 s'il reste une place, puis diffuse le salon. */
  private admit(pl: LobbyPlayer, duo: SeatDuo | null, taken: ReadonlySet<string>): void {
    const players = this.state.players;
    this.fit(pl, pl.id, 0, taken);
    this.met.add(pl.id);
    this.rivals.delete(pl.id);
    this.byes.delete(pl.id);
    players.push(pl);
    if (duo) {
      if (canAddDuo(players, pl.id, this.maxSeats - this.reserved(pl.id))) this.applyDuo(pl, duo);
      else this.sendJson(pl.id, { t: 'notice', text: 'Salon presque complet : pas de place pour un 2e joueur sur votre poste.' });
    }
    this.broadcastState();
  }

  /** Hôte : remet sa clé à un poste, à lui seul. */
  private giveSeat(p: LobbyPlayer): void {
    const now = this.now();
    let mine = '';
    for (const [key, r] of this.seatKeys) {
      if (r.id === p.id) mine = key;
      else if (r.leftAt > 0 && now - r.leftAt > NET_SEAT_KEY_KEEP * 1000) this.seatKeys.delete(key);
    }
    this.seatKeys.set((mine ||= newSeatKey()), { id: p.id, p, leftAt: 0 });
    this.sendJson(p.id, { t: 'seat', key: mine });
  }

  /** Hôte : page rechargée. La clé désigne l'ancienne place, que la nouvelle page remplace (aucun doublon). */
  private resumeSeat(id: string, m: Json): void {
    const rec = isSeatKey(m.seat) ? this.seatKeys.get(m.seat) : undefined;
    if (!rec) {
      this.addLog('Reprise refusée : clé inconnue');
      this.sendJson(id, { t: 'refused', reason: ROOM_TEXT.seatLost });
      return;
    }
    const was = rec.id;
    const d = this.driver instanceof HostRaceDriver && this.inRaceLocal ? this.driver : null;
    const live = this.state.players.find((x) => x.id === was);
    if (live) {
      // L'ancienne page n'était pas encore déclarée partie (ou tourne toujours dans un onglet dupliqué).
      this.state.players = this.state.players.filter((x) => x !== live);
      d?.peerLeft(was);
      this.pauseLeft(was);
      this.sendJson(was, { t: 'refused', reason: ROOM_TEXT.seatMoved });
      this.peers.delete(was);
      this.returning.delete(was);
      rec.p = live;
      rec.leftAt = this.now();
    }
    if (this.roomFull(id, was)) return;
    this.gone.delete(was);
    const old = rec.p;
    const res = d?.claim(was, id) ?? 'none';
    if (res === 'race') {
      this.raceSlots = this.raceSlots.map((k) => (k.startsWith(`${was}#`) ? id + k.slice(was.length) : k));
      this.returning.add(id);
    }
    this.pauseRules.rename(was, id);
    this.cityLoaded.delete(was);
    const lim = this.peerEmotes.get(was);
    if (lim) this.peerEmotes.set(id, lim);
    this.peerEmotes.delete(was);
    const taken = takenChars(this.state.players);
    const pl: LobbyPlayer = { ...old, id, char: firstFreeCharacter(old.char, taken), ping: 0, relay: undefined, duo: null, assist: m.assist === true, power: parsePower(m.power) };
    rec.id = id;
    rec.p = pl;
    rec.leftAt = 0;
    this.addLog(`Invité revenu : ${pl.name}`);
    this.admit(pl, old.duo ?? null, taken);
    this.sendJson(id, { t: 'seat', key: m.seat, as: res === 'none' ? 'lobby' : res });
    if (res === 'race') this.sendRaceTo(id);
    else if (this.state.inRace) this.onGuestWaiting(pl.duo ? `${pl.name} (+ J2)` : pl.name);
  }

  /** Hôte : la course en cours, telle qu'elle est, pour un poste rechargé. */
  private sendRaceTo(id: string): void {
    const race = this.game.race;
    const mine: number[] = [];
    this.raceSlots.forEach((k, i) => {
      if (k.startsWith(`${id}#`)) mine.push(i);
    });
    this.sendJson(id, {
      ...this.raceStart,
      // Camps du moment : une Veste Retournée a pu les changer depuis le départ.
      ...(race.teams ? { teams: this.common(race.racers).map((r) => r.team) } : {}),
      you: mine[0],
      mine,
      poses: poses(this.common(race.karts)),
      now: { time: race.raceTime, wait: Math.max(0, Number(this.raceStart?.startAt) - this.now()), fin: this.common(race.racers).map((r) => (r.finished ? r.finishTime : 0)) },
    });
  }
  /** Hôte : départ de la course en cours, sans ce qui est propre à chaque poste. */
  private raceStart: Json | null = null;

  /** Hôte : un invité disparu est revenu dans la course en cours. Faux s'il n'a rien à y reprendre. */
  private guestBack(p: LobbyPlayer): boolean {
    if (!(this.driver instanceof HostRaceDriver)) return false;
    const res = this.driver.peerBack(p.id);
    if (res === 'none') return false;
    if (res === 'back') this.game.notify(TEXT.guestBack(p.name));
    if (res !== 'done') this.sendJson(p.id, { t: 'notice', text: res === 'back' ? TEXT.youAreBack : TEXT.tooLate });
    this.sendPause(p.id);
    if (this.returnAt > 0) this.sendJson(p.id, { t: 'end', ms: Math.max(0, this.returnAt - this.now()) });
    return true;
  }

  /**
   * Rappel périodique de l'état du salon. Un invité relayé ne le reçoit que s'il a changé (hors pings) ou après
   * NET_RELAY_STATE_INTERVAL s : rien ne circule inutilement sur les services publics.
   */
  private remindState(): void {
    const t = this.transport;
    const relayed = this.state.players.filter((p) => !p.host && t.path?.(p.id) === 'relay');
    if (relayed.length === 0) return this.broadcastState();
    const now = this.now();
    if (now - this.lastRelayState >= NET_RELAY_STATE_INTERVAL * 1000) {
      this.lastRelayState = now;
      return this.broadcastState();
    }
    for (const p of this.state.players) if (!p.host && !relayed.includes(p)) this.sendJson(p.id, { t: 'lobby', s: this.state });
    this.onState(this.state);
  }

  broadcastState(): void {
    if (!this.isHost) return;
    for (const p of this.state.players) if (!p.host) p.relay = this.transport.path?.(p.id) === 'relay' || undefined;
    this.state.slots = this.state.inRace ? this.raceSlots : undefined;
    this.sendJson(null, { t: 'lobby', s: this.state });
    this.onState(this.state);
    if (this.directory) {
      const key = this.announceKey;
      if (key !== this.announced) {
        this.announced = key;
        this.directory.refresh();
      }
    }
  }

  /* ───────────────────────── Liste publique ───────────────────────── */

  /** Ce qui, en changeant, demande une nouvelle annonce. */
  private get announceKey(): string {
    return `${this.seats + this.reserved()}/${this.maxSeats}|${this.state.inRace}|${this.state.settings.trackId}`;
  }

  /** Annonce de ce salon (liste blanche de champs, nom généré). */
  publicInfo(): RoomAnnouncement {
    const host = this.state.players.find((p) => p.host);
    return {
      v: 1,
      code: this.code,
      name: this.roomName,
      host: host?.char ?? '',
      track: parseVariantTrackId(this.state.settings.trackId).trackId, // annonce publique : la ville seule
      // Places occupées (un poste à 2 joueurs compte pour 2).
      players: Math.max(1, Math.min(this.maxSeats, this.seats + this.reserved())),
      max: this.maxSeats,
      state: this.state.inRace ? 'racing' : 'lobby',
      build: LOBBY_BUILD,
    };
  }

  /** Hôte : publie le salon dans la liste publique (heartbeat jusqu'à `close`). */
  announce(directory: LobbyDirectory, name: string): void {
    if (!this.isHost || this.closed) return;
    this.directory = directory;
    this.roomName = name;
    this.announced = this.announceKey;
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
    const before = this.mode;
    const city = this.city;
    if (p.mode === 'teams' && this.teamsBlocked()) p = { ...p, mode: before };
    Object.assign(this.state.settings, p);
    this.state.max = Math.max(this.roomMax(this.mode), this.seats); // un téléphone devenu hôte garde les joueurs présents
    this.launchWait = 0; // réglages changés pendant l'attente : l'hôte relance
    // Nouvelle ville : chaque poste qui sait le dire annoncera quand il l'a.
    if (this.city !== city) for (const id of this.cityLoaded.keys()) this.cityLoaded.set(id, false);
    this.prepareCity();
    if (this.mode === 'teams' && before !== 'teams') {
      const told = new Set<string>();
      for (const x of enterTeams(this.state.players)) {
        // Un seul message par poste, le remplacement de pilote d'abord.
        if (told.has(`${x.peerId}/driver`) || (told.has(x.peerId) && x.what === 'auto')) continue;
        told.add(x.peerId).add(`${x.peerId}/${x.what}`);
        this.tellSeat(x.peerId, x.what === 'driver' ? TEAM_LOBBY_TEXTS.swapped : TEAM_LOBBY_TEXTS.toAuto);
      }
    }
    this.broadcastState();
  }

  /** Mode du salon ; une valeur inconnue est une course normale. */
  get mode(): NetMode {
    return parseMode(this.state.settings.mode);
  }

  /** Places du salon (un poste à 2 joueurs en prend 2). */
  get maxSeats(): number {
    return this.state.max;
  }

  private roomMax(mode: NetMode | undefined): number {
    return roomLimit(mode === 'teams', this.phoneHost);
  }

  /** Hôte : trop de joueurs pour les Coalitions ? Il en est prévenu. */
  private teamsBlocked(): boolean {
    const max = this.roomMax('teams');
    if (this.seats <= max) return false;
    this.tell(ROOM_TEXT.teamsTooMany(max, this.seats));
    return true;
  }

  /** Hôte : message à un poste du salon (le sien compris). */
  private tellSeat(peerId: string, text: string): void {
    if (peerId === this.selfId) this.tell(text);
    else this.sendJson(peerId, { t: 'notice', text });
  }

  /** Hôte, Coalitions : une place arrive ou change ; si son camp est complet, elle est corrigée et son poste prévenu. */
  private fit(p: TeamPlace, peerId: string, local: number, taken: ReadonlySet<string>): void {
    if (this.mode !== 'teams') return;
    const places = lobbyPlaces(this.state.players);
    const old = this.state.players.find((x) => x.id === peerId);
    const seat = local === 1 ? old?.duo : old;
    const what = fitPlace(p, places.filter((x) => x !== p && x !== seat), taken);
    if (what !== 'ok') this.tellSeat(peerId, what === 'driver' ? TEAM_LOBBY_TEXTS.swapped : TEAM_LOBBY_TEXTS.toAuto);
  }

  /** Hôte : arbitre une demande de camp (premier arrivé, premier servi). */
  private teamFor(p: LobbyPlayer, t: TeamChoice, local: number): void {
    const place = local === 1 ? p.duo : p;
    if (!place || this.mode !== 'teams') return;
    if (chooseTeam(lobbyPlaces(this.state.players), place, t) === 'full') this.tellSeat(p.id, TEAM_LOBBY_TEXTS.full);
  }

  /** Coalitions : choix de camp du joueur local `local` (0 = J1, 1 = J2). L'hôte décide. */
  chooseTeam(t: TeamChoice, local = 0): void {
    if (local === 1) {
      if (this.wantDuo) this.wantDuo.team = t;
    } else this.wantedTeam = t;
    if (this.isHost) {
      const me = this.me;
      if (!me || this.state.inRace) return;
      this.teamFor(me, t, local);
      this.broadcastState();
    } else this.sendJson(this.hostPeer || null, { t: 'team', team: t, s: local });
  }

  kick(id: string): void {
    if (!this.isHost || id === this.selfId) return;
    this.sendJson(id, { t: 'kick' });
    this.peerLeft(id, 'exclu', true);
  }

  canLaunch(): boolean {
    return this.isHost && !this.state.inRace && this.launchWait === 0;
  }

  /* ───────────────────────── Villes chargées à la demande ───────────────────────── */

  /** Hôte : postes qui ont dit s'ils ont chargé la ville du salon (message `ready`). */
  private readonly cityLoaded = new Map<string, boolean>();
  /** Hôte : départ demandé, en attente de la ville ; instant (ms) où l'on part sans les retardataires (0 = aucun). */
  private launchWait = 0;
  /** Invité : dernière annonce faite à l'hôte (« ville|chargée ») et départ reçu avant la fin du téléchargement. */
  private citySaid = '';
  private lateStart: Json | null = null;

  private get city(): string {
    return parseVariantTrackId(this.state.settings.trackId).trackId;
  }

  /** L'hôte a lancé, et attend que tout le monde ait la ville. */
  get waitingCity(): boolean {
    return this.launchWait > 0;
  }

  /** Précharge la ville du salon ; un invité annonce à l'hôte s'il l'a. */
  private prepareCity(): void {
    const id = this.state.settings.trackId;
    const city = this.city;
    const ready = this.game.cityReady?.(id) ?? true;
    if (!this.isHost && this.me) {
      const said = `${city}|${ready}`;
      if (said !== this.citySaid) {
        this.citySaid = said;
        this.sendJson(this.hostPeer || null, { t: 'ready', v: ready });
      }
    }
    this.game.planTrack?.(id);
    if (ready || this.cityLoading === city) return;
    this.cityLoading = city;
    void this.game.loadCity?.(id).then((ok) => {
      if (this.cityLoading === city) this.cityLoading = '';
      if (!ok || this.closed || this.city !== city) return;
      if (this.isHost) this.launchIfReady();
      else this.prepareCity();
    });
  }
  private cityLoading = '';

  private citiesReady(): boolean {
    if (!(this.game.cityReady?.(this.state.settings.trackId) ?? true)) return false;
    return this.state.players.every((p) => p.host || this.cityLoaded.get(p.id) !== false);
  }

  /** Départ demandé : part dès que chaque poste a la ville, ou après NET_CITY_WAIT s si l'hôte au moins l'a. */
  private launchIfReady(): void {
    if (this.launchWait === 0 || this.state.inRace || this.building) return;
    const late = this.now() >= this.launchWait;
    if (!this.citiesReady() && !(late && (this.game.cityReady?.(this.state.settings.trackId) ?? true))) return;
    if (late) this.addLog('Départ sans attendre la ville de tous les postes');
    this.launchWait = 0;
    this.begin();
  }

  /** Vrai : la course attend une ville (elle partira toute seule). */
  private waitForCity(): boolean {
    if (this.citiesReady()) return false;
    this.launchWait = this.now() + NET_CITY_WAIT * 1000;
    this.addLog('Départ en attente : ville en cours de téléchargement');
    const id = this.state.settings.trackId;
    if (this.game.cityReady && !this.game.cityReady(id))
      void this.game.loadCity?.(id, true).then((ok) => {
        if (this.closed) return;
        if (ok) this.launchIfReady();
        else this.launchWait = 0; // ville injoignable ici : message affiché, le salon reste ouvert
        this.onState(this.state);
      });
    this.onState(this.state);
    return true;
  }

  /** « Ouvrir la séance » : construit la course, l'envoie à tous et démarre les feux dans NET_START_DELAY s. */
  launch(): boolean {
    if (!this.canLaunch() || (this.mode === 'teams' && this.teamsBlocked())) return false;
    if (!this.waitForCity()) this.begin();
    return true;
  }

  /** Hôte : son circuit se construit derrière l'écran de chargement. */
  private building = false;

  /** Construit d'abord le circuit de l'hôte : l'heure du départ, fixée par `startRace`, ne compte pas ce temps. */
  private begin(): void {
    const wait = this.game.prepareTrack?.(this.state.settings.trackId);
    if (!wait) return this.startRace();
    this.building = true;
    this.launchWait = this.now() + NET_CITY_WAIT * 1000;
    const done = (ok: boolean): void => {
      const go = ok && this.launchWait > 0 && !this.closed; // 0 : réglages changés entre-temps
      this.building = false;
      this.launchWait = 0;
      if (go) this.startRace();
      else if (!this.closed) this.onState(this.state);
    };
    wait.then(done, () => done(false));
  }

  private startRace(): void {
    const s = this.state.settings;
    // Places dans l'ordre des ids globaux : hôte (J1, J2), puis chaque invité (J1, J2).
    const seats = expandSeats(this.state.players, this.maxSeats);
    const teams = this.mode === 'teams';
    const bots = botsFor(seats.length, s.bots || teams);
    const seed = Math.floor(Math.random() * 1e9);
    const startAt = this.now() + NET_START_DELAY * 1000;
    const self = this.selfId;
    const slots: NetSlot[] = seats.map((p) => ({ peerId: p.peerId === self ? null : p.peerId, name: p.name }));
    const localCount = seats.filter((p) => p.peerId === self).length;
    this.raceSlots = seats.map((p) => seatKey(p.peerId, p.local));
    this.raceSeed = seed;
    this.toLocal = [];
    this.myGlobals = Array.from({ length: localCount }, (_, i) => i);
    this.gone.clear();
    this.returning.clear();
    this.pauseRules.reset();
    this.endPause();
    this.returnAt = 0;
    this.game.setNetResultsNote?.('');
    const color = (i: number): string => (teams ? teamHumanColor(i, localCount) : humanColor(i));
    const opts: RaceOptions = {
      playerCharacterId: seats[0].char,
      coPlayerCharacterIds: seats.slice(1).map((p) => p.char),
      humanLabels: seats.length > 1 ? seats.map((p, i) => ({ name: p.name, color: color(i) })) : undefined,
      difficulty: s.difficulty,
      laps: s.laps,
      bots,
      seed,
      skipCountdown: false,
      teams: teams ? seats.map((p) => p.team) : undefined,
    };
    const link = this.link();
    const game = newGameId();
    this.raceInfo = { game, trackId: s.trackId, mode: this.mode, cc: s.difficulty };
    this.game.startNetRace(
      opts,
      s.trackId,
      (race) => {
        const d = new HostRaceDriver(race, slots, link, startAt, this.game.createBotBrain);
        d.onIdle = (id, left) => this.idle(id, left);
        this.driver = d;
        this.report = new RaceReport(true);
        return d;
      },
      localCount,
    );
    this.inRaceLocal = true;
    this.onRaceStart();
    const race = this.game.race;
    const chars = seats.map((p) => p.char);
    const names = seats.map((p) => p.name);
    // Accessibilité : icône « aide à la conduite » des humains distants (joueurs de l'hôte : posés par Game.beginRecords).
    const assists = seats.map((p, i) => (i < localCount ? isAssisted(i) : p.assist));
    const flags = race?.assisted as boolean[] | undefined;
    if (flags) for (let i = localCount; i < assists.length; i++) flags[i] = assists[i];
    // Camps et bots composés ici : un invité ne refait pas le tirage (ses pilotes débloqués peuvent différer).
    const lineup = teams ? { mode: 'teams', teams: race.racers.map((r) => r.team), botChars: race.racers.slice(seats.length).map((r) => r.character.id) } : { mode: 'race' };
    this.raceStart = { t: 'start', chars, names, assists, bots, seed, trackId: s.trackId, laps: s.laps, difficulty: s.difficulty, startAt, game, ...lineup };
    const grid = poses(race.karts);
    for (const p of this.state.players) {
      if (p.id === self) continue;
      const mine: number[] = [];
      seats.forEach((st, i) => {
        if (st.peerId === p.id) mine.push(i);
      });
      if (mine.length === 0) continue; // au-delà de la grille (ne devrait pas arriver : places plafonnées)
      this.sendJson(p.id, { ...this.raceStart, you: mine[0], mine, poses: grid });
    }
    this.state.inRace = true;
    this.broadcastState();
  }

  /** Hôte : prévient le joueur du kart `id` (immobile, reparti ou remplacé). */
  private idle(id: number, left: number): void {
    const [peer, local] = (this.raceSlots[this.toLocal.length > 0 ? this.toLocal.indexOf(id) : id] ?? '').split('#');
    if (peer === this.selfId) this.onIdle(Number(local), left);
    else if (peer) this.sendJson(peer, { t: 'idle', s: Number(local), left: Math.round(left) });
    if (left < 0) this.game.notify(`${this.game.race.racers[id]?.displayName ?? 'Un joueur'} est inactif, un stagiaire prend le volant`);
  }

  /** Humains encore en course, hors joueurs de ce poste (hôte : ce que « Revenir au salon » couperait). */
  get othersRacing(): number {
    const d = this.driver;
    if (!d || !this.inRaceLocal) return 0;
    let mine = 0;
    for (let i = 0; i < d.localCount; i++) if (this.game.race.isRacing(i)) mine++;
    return Math.max(0, d.waiting() - mine);
  }

  /** Hôte, après confirmation : termine la course de tout le monde ; le retour au salon suit normalement. */
  endForAll(): void {
    if (!this.isHost || !(this.driver instanceof HostRaceDriver)) return;
    this.driver.endForAll();
    if (!this.pause) return;
    // Plus rien à reprendre : la pause est levée aussitôt, sans 3-2-1.
    this.pauseRules.clear();
    this.driver.freeze.release(this.now());
    this.sendPause(null);
    this.endPause();
  }

  /* ───────────────────────── Pause commune ───────────────────────── */

  /** Pause en cours (3-2-1 compris) ; null = la course roule. */
  get pause(): PauseView | null {
    const p = this.pauseView;
    if (p && p.goAt > 0 && this.now() >= p.goAt) this.endPause();
    return this.pauseView;
  }

  /** Ce poste demande la pause (`want`) ou la reprise ; l'hôte décide. */
  askPause(want: boolean): void {
    if (!this.inRaceLocal || !this.driver) return;
    if (!this.isHost) this.sendJson(this.hostPeer || null, { t: 'pause', on: want });
    else if (want) this.hostPause(this.selfId);
    else if (this.pauseRules.resume(this.selfId, true, this.now())) this.hostResume();
  }

  private hostPause(peer: string): void {
    const d = this.driver;
    if (!(d instanceof HostRaceDriver)) return;
    const race = this.game.race;
    const kart = this.raceSlots.findIndex((k, i) => k.startsWith(`${peer}#`) && race.isRacing(this.localId(i)));
    const now = this.now();
    const no = this.pauseRules.request(peer, kart, race.phase, now);
    if (no === 'busy') {
      if (peer !== this.selfId) this.sendPause(peer);
    } else if (no) {
      if (peer === this.selfId) this.onPauseRefused(no);
      else this.sendJson(peer, { t: 'pauseNo', why: no });
    } else {
      d.freeze.freeze(now);
      this.addLog(`Pause demandée par ${this.racerName(this.localId(kart))}`);
      this.pauseChanged();
    }
  }

  private hostResume(): void {
    this.driver?.freeze.release(this.pauseRules.goAt);
    this.pauseChanged();
  }

  /** Hôte : le poste `peer` ne roule plus. */
  private pauseLeft(peer: string): void {
    if (this.pauseRules.left(peer, this.now())) this.hostResume();
  }

  /** Hôte : diffuse l'état de la pause et l'applique ici. */
  private pauseChanged(): void {
    const r = this.pauseRules;
    this.sendPause(null);
    this.pauseView = { n: r.n, name: this.racerName(this.localId(r.by)), mine: r.peer === this.selfId, canResume: true, deadline: r.since + NET_PAUSE_MAX * 1000, goAt: r.goAt, reason: r.reason };
    this.onPause();
  }

  /** Hôte : état de la pause. `ms` : depuis combien de temps ; `go` : durée totale, connue quand le 3-2-1 commence. */
  private sendPause(peer: string | null): void {
    const r = this.pauseRules;
    if (!this.isHost || !this.inRaceLocal) return;
    this.sendJson(peer, r.peer ? { t: 'pause', n: r.n, by: r.by, ms: Math.round(this.now() - r.since), go: r.goAt > 0 ? r.goAt - r.since : undefined, why: r.reason ?? undefined } : { t: 'pause', n: 0 });
  }

  /** Invité : état de la pause reçu de l'hôte. */
  private clientPause(m: Json): void {
    const d = this.driver;
    if (!(d instanceof ClientRaceDriver) || !this.inRaceLocal) return;
    if (typeof m.n !== 'number' || m.n <= 0) {
      if (this.pauseView) d.freeze.release(this.now());
      this.endPause();
      return;
    }
    const max = (NET_PAUSE_MAX + 60) * 1000;
    const ms = Number(m.ms);
    const by = Number(m.by);
    if (!(ms >= 0 && ms <= max) || !Number.isInteger(by)) return;
    // Même durée figée que chez l'hôte, comptée depuis notre propre arrêt.
    if (this.pauseView?.n !== m.n) d.freeze.freeze(this.now() - ms);
    const from = d.freeze.from;
    if (from < 0) return; // déjà reparti
    const go = Number(m.go);
    const goAt = go > 0 && go <= max ? from + go : 0;
    if (goAt > 0) d.freeze.release(goAt);
    const mine = this.myGlobals.includes(by);
    const reason: ResumeReason | null = m.why === 'left' || m.why === 'time' ? m.why : null;
    this.pauseView = { n: m.n, name: this.racerName(this.toLocal[by] ?? -1), mine, canResume: mine, deadline: from + NET_PAUSE_MAX * 1000, goAt, reason };
    this.onPause();
  }

  private endPause(): void {
    if (!this.pauseView) return;
    this.pauseView = null;
    this.onPause();
  }

  /** Kart de ce poste portant le numéro commun `g`. */
  private localId(g: number): number {
    return this.toLocal[g] ?? g;
  }

  /** Liste de ce poste (karts, concurrents) dans l'ordre des numéros communs. */
  private common<T>(list: readonly T[]): T[] {
    return list.map((_, g) => list[this.localId(g)]);
  }

  private racerName(id: number): string {
    const r = this.game.race.racers[id];
    return r ? (r.displayName ?? r.character.name) : PAUSE_TEXT.someone;
  }

  /** Fin de course côté hôte : retour au salon pour tout le monde. */
  hostBackToLobby(): void {
    if (!this.isHost) return;
    this.raceOver();
    this.state.inRace = false;
    this.inRaceLocal = false;
    this.driver = null;
    this.returnAt = 0;
    this.raceSlots = [];
    this.pauseRules.clear();
    this.endPause();
    this.game.setNetResultsNote?.('');
    this.sendJson(null, { t: 'toLobby' });
    const me = this.me;
    if (me) me.power = this.power; // la course a montré ce que ce poste sait tenir
    this.broadcastState();
  }

  /**
   * Hôte, tableau final : « Relancer une course » avec les mêmes joueurs (et les invités en attente), mêmes réglages.
   * Les invités encore sur le tableau final ou déjà revenus au salon reçoivent directement le nouveau départ.
   */
  relaunch(): boolean {
    if (!this.isHost) return false;
    this.raceOver();
    this.state.inRace = false;
    this.inRaceLocal = false;
    this.driver = null;
    this.returnAt = 0;
    this.addLog('Nouvelle course (relance par l’hôte)');
    return this.launch();
  }

  /** Hôte : diffuse une émote validée (texte recalculé chez chacun à partir du pilote). `local` : J1 (0) ou J2 (1) du poste. */
  private relayEmote(p: LobbyPlayer, i: number, local = 0): void {
    const duo = local === 1 ? p.duo : null;
    if (local === 1 && !duo) return;
    const char = duo ? duo.char : p.char;
    const name = duo ? duo.name : p.name;
    if (!emoteText(char, i)) return;
    const slot = this.state.inRace ? this.raceSlots.indexOf(seatKey(p.id, local)) : -1;
    this.sendJson(null, { t: 'emote', name, char, i, slot });
    this.deliverEmote(name, char, i, slot, p.id === this.selfId);
  }

  private deliverEmote(name: string, char: string, i: number, slot: number, self: boolean): void {
    const text = emoteText(char, i);
    if (!text || (!self && !this.showOthersEmotes)) return;
    // Id local du kart : hôte = global ; invité = permutation de la course (mes karts = 0, 1).
    const racerId = slot < 0 || !this.inRaceLocal ? -1 : this.isHost ? this.localId(slot) : (this.toLocal[slot] ?? -1);
    if (racerId >= 0) this.game.showEmote?.(racerId, text, emoteSpoken(char, i));
    this.onEmote(name, text, { self, charId: char, racerId, index: i });
  }

  /**
   * Lance l'émote `i` (0..3) du joueur local `local` (0 = J1 : touches 1–4 ; 1 = J2 : touches 7–0) — refusée par
   * l'anti-spam du poste (1 / NET_EMOTE_GAP s, NET_EMOTE_MAX / NET_EMOTE_WINDOW s).
   */
  emote(i: number, local = 0): boolean {
    const me = this.me;
    if (!me) return false;
    const char = local === 1 ? me.duo?.char : me.char;
    if (!char || !emoteText(char, i)) return false;
    const now = this.now() / 1000;
    if (!this.myEmotes.allow(now)) {
      this.onEmoteLimited(Math.ceil(this.myEmotes.wait(now)));
      return false;
    }
    if (this.isHost) this.relayEmote(me, i, local);
    else this.sendJson(this.hostPeer || null, { t: 'emote', i, s: local });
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
      if (!s || !Array.isArray(s.players) || !s.settings) return;
      const next = this.isNewHost(id, s);
      if (this.hostPeer && id !== this.hostPeer && !next) return;
      if (this.resuming && !this.resuming.hosts.includes(id)) return;
      if (s.v !== NET_PROTOCOL_VERSION) {
        this.close(versionMismatchText(typeof s.v === 'number' ? s.v : 0));
        return;
      }
      if (next) this.follow(id, s);
      if (!s.players.some((p) => p.id === this.selfId) && this.hostPeer) {
        // pas (encore) dans la liste : on se représente
        this.sendHello(id);
      }
      if (!this.hostPeer) this.addLog(`Hôte joint : état du salon reçu (${s.players.length} joueur·s)`);
      if (this.hostPeer !== id) this.transport.setHost?.(id);
      this.hostPeer = id;
      this.error = '';
      const wasInRace = this.state.inRace;
      this.state = s;
      s.settings.mode = parseMode(s.settings.mode);
      s.e = Number.isInteger(s.e) ? s.e : 0;
      s.slots = Array.isArray(s.slots) ? s.slots.map(String) : undefined;
      if (!Number.isInteger(s.max)) s.max = roomLimit(s.settings.mode === 'teams', false);
      for (const p of s.players) {
        p.team = parseTeam(p.team);
        if (p.duo) p.duo.team = parseTeam(p.duo.team);
      }
      if (!s.inRace) {
        this.racedThisRound = false;
        this.lateStart = null;
      }
      this.prepareCity();
      if (wasInRace && !s.inRace) {
        // l'hôte a rouvert le salon : tout le monde y revient
        if (this.inRaceLocal) this.leaveRace();
        this.onBackToLobby();
      }
      this.onState(this.state);
      return;
    }
    if (id !== this.hostPeer && this.hostPeer) {
      this.guestJson(id, m);
      return;
    }
    switch (m.t) {
      case 'over':
        this.close(TEXT.movedOn);
        return;
      case 'go':
        // Nouvel hôte : la course repart chez tous au même instant.
        if (typeof m.at === 'number' && Number.isFinite(m.at) && this.driver?.freeze.frozen) {
          this.resumeAt = m.at;
          this.driver.freeze.release(this.now() + Math.min(10_000, Math.max(0, Number(m.ms) || 0)));
          this.planResume();
        }
        return;
      case 'refused':
        this.close(String(m.reason ?? 'Refusé par l’hôte.'));
        return;
      case 'kick':
        this.close('Vous avez été exclu du salon.');
        return;
      case 'seat':
        this.seated(id, m);
        return;
      case 'notice':
        if (typeof m.text === 'string') this.game.notify(m.text.slice(0, 120));
        this.onNotice(String(m.text ?? '').slice(0, 120));
        return;
      case 'start':
        this.clientStart(m);
        return;
      case 'emote': {
        if (typeof m.i !== 'number' || typeof m.char !== 'string') return;
        const slot = typeof m.slot === 'number' && Number.isInteger(m.slot) ? m.slot : -1;
        const nm = String(m.name ?? '').slice(0, 24);
        this.deliverEmote(nm, m.char, m.i, slot, slot >= 0 ? this.myGlobals.includes(slot) : nm === this.me?.name || nm === this.me?.duo?.name);
        return;
      }
      case 'end': {
        // Dernier humain arrivé : retour automatique au salon dans `ms` (horloge de l'hôte, moins la demi-latence).
        const ms = Number(m.ms);
        if (Number.isFinite(ms) && ms >= 0 && ms <= 60_000) this.returnAt = this.now() + ms - this.hostRtt() / 2;
        return;
      }
      case 'toLobby':
        // `late` : revenu après la fin de sa course ; sinon l'état du salon qui suit fait foi.
        if (m.late === true && this.inRaceLocal) {
          this.raceOver();
          this.inRaceLocal = this.racedThisRound = false;
          this.driver = null;
          this.endPause();
          this.game.setNetResultsNote?.('');
          this.onBackToLobby();
          this.onState(this.state);
        }
        return;
      case 'pause':
        this.clientPause(m);
        return;
      case 'pauseNo':
        if (m.why === 'lights' || m.why === 'done' || m.why === 'limit') this.onPauseRefused(m.why);
        return;
      case 'idle':
        if (typeof m.left === 'number') this.onIdle(m.s === 1 ? 1 : 0, m.left);
        return;
      case 'hostLag':
        this.hostSaysSlow = m.on === true;
        return;
      case 'ev':
      case 'lead':
      case 'results':
      case 'camps':
        if (this.driver instanceof ClientRaceDriver) this.driver.onJson(m);
        return;
      default:
    }
  }

  /** Départ reçu avant la fin du téléchargement de la ville : on rejoint la course dès qu'elle est là. */
  private async startLate(m: Json): Promise<void> {
    this.lateStart = m;
    const ok = await this.game.loadCity?.(String(m.trackId), true);
    if (this.closed || this.lateStart !== m) return;
    this.lateStart = null;
    if (ok) this.clientStart(m);
    else {
      this.sendJson(this.hostPeer || null, { t: 'quitRace' }); // un bot prend le volant, on attend la course suivante
      if (m.now) this.onResumed('late');
    }
  }

  /** Invité : sa clé reçue ; après un rechargement, ce qu'il retrouve. */
  private seated(id: string, m: Json): void {
    if (id !== this.hostPeer || !isSeatKey(m.key)) return;
    this.resumeKey = m.key;
    this.lastStamp = 0;
    this.stamp(this.now());
    if (!this.resuming) return;
    this.resuming = null;
    this.onResumed(m.as === 'race' || m.as === 'late' || m.as === 'done' ? m.as : 'lobby');
  }

  /** Invité : signe de vie de cette page, pour la retrouver si elle se recharge. */
  private stamp(now: number): void {
    const me = this.me;
    if (!this.resumeKey || !me || (this.lastStamp > 0 && now - this.lastStamp < NET_RESUME_STAMP * 1000)) return;
    this.lastStamp = now;
    const hosts = this.state.hostId && this.state.hostId !== this.hostPeer ? [this.hostPeer, this.state.hostId] : [this.hostPeer];
    saveMemo({ code: this.code, key: this.resumeKey, hosts, at: Date.now(), name: me.name, char: me.char, duo: me.duo ? { name: me.duo.name, char: me.duo.char } : null, racing: this.inRaceLocal });
  }

  /** `built` : le circuit vient d'être préparé. Reprise en pleine course (`now`) : sans détour, chaque instant compte. */
  private clientStart(m: Json, built = false): void {
    const id = String(m.trackId);
    if (this.game.cityReady && !this.game.cityReady(id)) {
      void this.startLate(m);
      return;
    }
    const wait = built || m.now || this.clock.samples === 0 ? null : this.game.prepareTrack?.(id);
    if (wait) {
      this.lateStart = m;
      const go = (): void => {
        if (this.closed || this.lateStart !== m) return;
        this.clientStart(m, true); // construction ratée : `startNetRace` réessaie
      };
      wait.then(go, go);
      return;
    }
    this.lateStart = null;
    const chars = (m.chars as string[] | undefined) ?? [];
    const n = chars.length;
    const rawMine = Array.isArray(m.mine) ? (m.mine as unknown[]) : [m.you];
    const mine: number[] = [];
    for (const v of rawMine) {
      const g = Number(v);
      if (Number.isInteger(g) && g > 0 && g < n && !mine.includes(g) && mine.length < NET_LOCAL_PLAYERS_MAX) mine.push(g);
    }
    if (mine.length === 0) return;
    for (const c of chars) getCharacter(c); // valide
    const local = mine.length;
    // Course locale permutée : mes karts = ids 0 (J1) et 1 (J2).
    // Coalitions : la course compte toujours RACE_RACERS karts ; la permutation ne déplace que des humains.
    const lineup = parseLineup(m, n);
    const now = parseNow(m.now);
    const drvPerm = localPermutationFor(mine, lineup ? lineup.teams.length : n);
    const localChars = drvPerm.toGlobal.slice(0, n).map((g) => chars[g]);
    const opts: RaceOptions = {
      playerCharacterId: localChars[0],
      coPlayerCharacterIds: localChars.slice(1),
      difficulty: m.difficulty as Difficulty,
      laps: Number(m.laps) || 3,
      bots: Number(m.bots) || 0,
      seed: Number(m.seed) || 1,
      skipCountdown: now !== null && now.time >= 0,
      ...(lineup ? { fixedTeams: drvPerm.toGlobal.map((g) => lineup.teams[g]), opponentIds: lineup.bots } : {}),
    };
    this.raceSeed = Number(m.seed);
    // De quoi rendre cette course à un joueur rechargé, si ce poste devient l'hôte.
    const { you: _you, mine: _mine, poses: _poses, now: _now, ...common } = m;
    this.raceStart = common;
    this.resumeAt = 0;
    this.hostSaysSlow = false;
    // Hôte d'une version plus ancienne : pas d'identifiant, donc pas de bilan.
    this.raceInfo = isGameId(m.game) ? { game: m.game, trackId: String(m.trackId), mode: lineup ? 'teams' : 'race', cc: opts.difficulty as Difficulty } : null;
    this.myGlobals = mine;
    this.toLocal = drvPerm.toLocal;
    this.endPause();
    this.returnAt = 0;
    this.game.setNetResultsNote?.('');
    const names = (m.names as unknown[] | undefined) ?? [];
    if (n > 1) {
      // Couleurs : globales (identiques chez tous) ; sur un poste à 2, J1 jaune et J2 cyan comme en écran partagé
      // (les joueurs qui portaient ces couleurs prennent celles de mes places).
      opts.humanLabels = drvPerm.toGlobal.slice(0, n).map((g, l) => ({ name: String(names[g] ?? `J${g + 1}`).slice(0, 24), color: lineup ? teamHumanColor(l, local) : humanColor(local > 1 ? l : g) }));
    }
    const startLocal = now ? this.now() + now.wait : this.clock.samples > 0 ? this.clock.toLocal(Number(m.startAt)) : this.now() + NET_START_DELAY * 1000 - this.hostRtt() / 2;
    const link = this.link();
    this.game.startNetRace(
      opts,
      String(m.trackId),
      (race) => {
        const d = new ClientRaceDriver(race, mine, link, startLocal);
        const poses = m.poses as number[][] | undefined;
        if (Array.isArray(poses)) d.applyPoses(poses);
        if (now) d.joinAt(now.time, now.fin);
        this.driver = d;
        this.report = new RaceReport(false);
        return d;
      },
      local,
      !now, // course en partie conduite par un stagiaire : pas de record
    );
    this.hereDue = now !== null;
    const assists = (m.assists as unknown[] | undefined) ?? [];
    const flags = this.game.race?.assisted as boolean[] | undefined;
    if (flags) for (let l = local; l < n; l++) flags[l] = assists[drvPerm.toGlobal[l]] === true;
    this.inRaceLocal = true;
    this.racedThisRound = true;
    this.lastStamp = 0; // il roule : noté sans attendre
    this.onRaceStart();
  }

  private hostRtt(): number {
    return this.peers.get(this.hostPeer)?.rtt ?? 0;
  }

  /** Choix du pilote du joueur local `local` (0 = J1, 1 = J2) — client : demande à l'hôte ; hôte : direct. */
  pick(charId: string, local = 0): void {
    if (local === 1) {
      if (this.wantDuo) this.wantDuo.char = charId;
    } else this.wantedChar = charId;
    if (this.isHost) {
      const me = this.me;
      if (me) this.pickFor(me, charId, local);
      this.broadcastState();
    } else this.sendJson(this.hostPeer || null, { t: 'pick', char: charId, s: local });
  }

  /** Hôte : attribue `charId` à la place (`p`, `local`) s'il est libre et débloqué (pilotes uniques, J2 compris). */
  private pickFor(p: LobbyPlayer, charId: string, local: number): void {
    const def = CHARACTERS.find((c) => c.id === charId);
    const place = local === 1 ? p.duo : p;
    if (!place || !def || !def.unlocked) return;
    const taken = takenChars(this.state.players, p.id, local);
    if (taken.has(charId) || (this.mode === 'teams' && !driverOpen(lobbyPlaces(this.state.players), charId, place))) return;
    place.char = charId;
    this.fit(place, p.id, local, taken); // un ancien choix de camp peut être complet depuis
  }

  /** Hôte : pose (ou retire) le J2 d'un poste, pilote libre le plus proche du souhait. */
  private applyDuo(p: LobbyPlayer, duo: SeatDuo | null): void {
    if (!duo) {
      p.duo = null;
      return;
    }
    const taken = takenChars(this.state.players, p.id, 1);
    taken.add(p.char);
    const name = sanitizeDuoName(duo.name, p.name);
    const place: SeatDuo = { name, char: firstFreeCharacter(duo.char, taken), assist: duo.assist === true, team: parseTeam(duo.team) };
    this.fit(place, p.id, 1, taken);
    p.duo = place;
  }

  /**
   * « 👥 2 joueurs sur ce poste » : ajoute (ou retire) un second joueur local avec son pseudo (défaut « <pseudo> (J2) »)
   * et son pilote. Le poste compte alors pour 2 places ; refusé par l'hôte si le salon est plein.
   */
  setDuo(on: boolean, name = '', charId = ''): void {
    if (!on) this.wantDuo = null;
    else {
      const taken = takenChars(this.state.players, this.selfId, 1);
      taken.add(this.me?.char ?? this.wantedChar);
      const want = charId || this.wantDuo?.char || '';
      this.wantDuo = { name: sanitizeDuoName(name || this.wantDuo?.name || '', this.myName), char: firstFreeCharacter(want, taken), assist: isAssisted(1), team: this.wantDuo?.team ?? 'auto' };
    }
    if (this.isHost) {
      const me = this.me;
      if (!me || this.state.inRace) return;
      if (this.wantDuo && !canAddDuo(this.state.players, me.id, this.maxSeats - this.reserved())) {
        this.wantDuo = null;
        this.game.notify('Salon complet : pas de place pour un 2e joueur.');
        this.onNotice('Salon complet : pas de place pour un 2e joueur.');
      } else this.applyDuo(me, this.wantDuo);
      this.broadcastState();
    } else this.sendJson(this.hostPeer || null, { t: 'duo', on: !!this.wantDuo, duo: this.wantDuo });
  }

  /** Peut-on changer de pseudo ? (au salon seulement, jamais pendant une course) */
  get canRename(): boolean {
    return !!this.me && !this.state.inRace && !this.inRaceLocal;
  }

  /**
   * Change le pseudo du joueur local `local` (0 = J1, 1 = J2 ; vide pour J2 = pseudo par défaut). Affiché tout de
   * suite ici ; côté invité, l'hôte valide et rediffuse l'état du salon (qui fait foi).
   */
  setName(name: string, local = 0): boolean {
    const me = this.me;
    if (!me || !this.canRename) return false;
    // Nettoyé une seule fois : un pseudo trop court devient un « Député·e n°… » tiré au sort, le même pour tous.
    const clean = local === 1 ? sanitizeDuoName(name, me.name) : sanitizeName(name);
    if (!renamePlayer(me, clean, local)) return false;
    this.myName = me.name;
    if (this.wantDuo && me.duo) this.wantDuo.name = me.duo.name;
    if (this.isHost) this.broadcastState();
    else {
      this.sendJson(this.hostPeer || null, { t: 'name', name: clean, s: local });
      this.onState(this.state);
    }
    return true;
  }

  /** Avertissement de l'hôte (ex. pas de place pour un J2). */
  onNotice: (text: string) => void = () => {};

  /** Places occupées dans le salon (un poste à 2 joueurs compte pour 2). */
  get seats(): number {
    return seatCount(this.state.players);
  }

  get me(): LobbyPlayer | undefined {
    return this.state.players.find((p) => p.id === this.selfId);
  }

  /** Le joueur local quitte la course (tableau final / menu pause) et revient au salon. */
  leaveRace(): void {
    this.raceOver();
    if (!this.isHost && this.inRaceLocal && this.state.inRace) this.sendJson(this.hostPeer || null, { t: 'quitRace' });
    this.inRaceLocal = false;
    this.driver = null;
    this.endPause();
    this.game.setNetResultsNote?.('');
    if (this.isHost) this.hostBackToLobby();
  }

  /* ───────────────────────── Horloge, ping, délais ───────────────────────── */

  private link(): NetLink {
    return {
      sendFast: (peer, buf, len) => this.transport.send(peer ?? (this.isHost ? null : this.hostPeer || null), 'fast', buf, len),
      sendJson: (peer, msg) => this.sendJson(peer, msg),
      rtt: () => (this.isHost ? this.maxRtt(true) : this.hostRtt()),
      rttOf: (peer) => (this.transport.path?.(peer) === 'relay' ? 0 : (this.peers.get(peer)?.rtt ?? 0)),
      clogged: (peer) => this.transport.clogged?.(peer) ?? false,
      relayGap: (peer) => this.transport.relayGap?.(peer ?? this.hostPeer) ?? 0,
      now: () => this.now(),
    };
  }

  /** `directOnly` : la latence d'un pair relayé ne doit pas ralentir les envois aux autres. */
  private maxRtt(directOnly = false): number {
    let m = 0;
    for (const p of this.state.players) if (!p.host && !(directOnly && p.relay)) m = Math.max(m, this.peers.get(p.id)?.rtt ?? 0);
    return m;
  }

  /** Ping (ms) affiché : vers l'hôte (client) ou pire client (hôte). */
  get ping(): number {
    return Math.round(this.isHost ? this.maxRtt() : this.hostRtt());
  }

  private timeoutMs(id: string): number {
    return (this.transport.timeout?.(id) ?? NET_TIMEOUT) * 1000;
  }

  /**
   * Page figée (chargement, capture, veille) : les paquets reçus entre-temps attendent encore d'être lus.
   * Ce temps n'est pas un silence de l'autre poste, on le retire du délai d'expiration.
   */
  private forgiveStall(now: number): void {
    const gap = this.lastTick > 0 ? now - this.lastTick : 0;
    this.lastTick = now;
    if (gap < NET_STALL_MIN * 1000) return;
    if (this.hostSilentAt > 0) this.hostSilentAt += gap;
    for (const p of this.peers.values()) p.lastHeard = Math.min(now, p.lastHeard + gap);
  }

  /** L'invité attend encore l'hôte, muet mais toujours connecté (ou, en course, sans nouvelles depuis NET_SILENT_COAST). */
  get hostSilent(): boolean {
    return this.hostSilentAt > 0 || (this.driver instanceof ClientRaceDriver && this.driver.silent);
  }

  /**
   * Invité : silence de l'hôte. Liaison perdue → partie finie à l'expiration du délai. Liaison intacte → sa page est
   * figée (chargement, machine chargée) : se fermer nous exclurait de la course à son réveil, on l'attend NET_HOST_GRACE s.
   */
  private watchHost(now: number, silence: number): void {
    if (silence <= this.timeoutMs(this.hostPeer)) {
      if (this.hostSilentAt > 0) this.tell(TEXT.hostBack);
      this.hostSilentAt = 0;
    } else if (this.transport.alive?.(this.hostPeer) !== true || (this.hostSilentAt > 0 && now - this.hostSilentAt > NET_HOST_GRACE * 1000)) {
      this.hostLost(false);
    } else if (this.hostSilentAt === 0) {
      this.hostSilentAt = now;
      this.addLog(`Hôte muet depuis ${(silence / 1000).toFixed(1)} s, liaison ouverte : attente`);
      this.tell(TEXT.hostSilent);
    }
  }

  /* ───────────────────────── Départ de l'hôte ───────────────────────── */

  /** Combien de fois l'hôte de ce salon a changé. */
  private get epoch(): number {
    return this.state.e ?? 0;
  }

  /** Invité : plus d'hôte. La course se fige, et le premier de la liste commune prend la suite. `said` : il l'a annoncé. */
  private hostLost(said: boolean): void {
    if (this.closed || this.isHost) return;
    if (this.election) {
      this.election.said ||= said;
      this.runElection(this.now());
      return;
    }
    const me = this.me;
    const others = this.state.players.filter((p) => !p.host && p !== me).length;
    if (!me || this.resuming || (me.relay && others > 0)) return this.close(TEXT.dissolved);
    const now = this.now();
    this.addLog('Hôte parti : recherche d’un successeur');
    this.hostSilentAt = 0;
    this.doubt = null;
    this.resumeAt = 0;
    if (this.inRaceLocal && this.driver && this.driver.freeze.from < 0) this.driver.freeze.freeze(now);
    this.driver?.freeze.release(Infinity);
    this.election = { at: now, said, heir: '', heirAt: now, askedAt: -Infinity, skipped: new Set(), agreed: '', ok: new Map() };
    this.tell(TEXT.heirWait);
    this.runElection(now);
  }

  /** L'hôte reparle avant qu'un autre ait pris sa place : rien ne change. */
  private hostFound(): void {
    this.election = null;
    this.addLog('Hôte retrouvé');
    this.driver?.freeze.release(this.pauseView ? this.pauseView.goAt || Infinity : this.now()); // une pause commune court toujours
    this.tell(TEXT.hostBack);
  }

  /** Successeurs, dans l'ordre commun. Un relayé, seul avec l'hôte, continue seul. */
  private heirs(): string[] {
    const list = heirOrder(this.state.players, new Set((this.state.slots ?? []).map((k) => k.split('#')[0]).filter(Boolean)));
    return list.length === 0 && this.state.players.every((p) => p.host || p.id === this.selfId) ? [this.selfId] : list;
  }

  private runElection(now: number): void {
    const el = this.election;
    if (!el || this.closed) return;
    if (now - el.at > NET_HEIR_WAIT * 5000) return this.close(TEXT.dissolved);
    const reach = (id: string): boolean => id === this.selfId || (this.peers.has(id) && !this.byes.has(id));
    const next = (): string => this.heirs().find((id) => reach(id) && !el.skipped.has(id)) ?? '';
    let heir = next();
    if (heir === el.heir && heir !== this.selfId && now - el.heirAt > NET_HEIR_WAIT * 1000) {
      el.skipped.add(heir);
      heir = next();
    }
    if (!heir) return this.close(TEXT.dissolved);
    if (heir !== el.heir) {
      el.heir = heir;
      el.heirAt = now;
    }
    if (heir !== this.selfId) return;
    // Ce poste est le suivant : les autres doivent avoir perdu l'hôte eux aussi.
    if (now - el.askedAt >= NET_HEIR_ASK * 1000) {
      el.askedAt = now;
      this.sendJson(null, { t: 'heir', e: this.epoch });
    }
    const others = this.state.players.filter((p) => !p.host && p.id !== this.selfId && !this.byes.has(p.id));
    const mute = others.filter((p) => !el.ok.has(p.id));
    if (mute.some((p) => this.peers.has(p.id)) && now - el.heirAt < NET_HEIR_COLLECT * 1000) return;
    // Hôte disparu sans un mot et d'autres avec lui : c'est peut-être ce poste qui est coupé. Il faut la majorité du salon.
    const cut = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (!el.said && (cut || (mute.length > 0 && (el.ok.size + 1) * 2 <= others.length + 2))) return this.close(TEXT.cutOff);
    this.promote(now, el);
  }

  /** Invité, message d'un autre invité : il cherche un successeur, ou répond à notre demande. */
  private guestJson(id: string, m: Json): void {
    const el = this.election;
    if (m.e !== undefined && m.e !== this.epoch) return;
    const p = this.state.players.find((x) => x.id === id);
    if (!p || p.host) return;
    if (m.t === 'heir') {
      if (!el) this.doubt ??= { id, at: this.now() };
      else {
        this.runElection(this.now());
        if (this.election !== el || el.heir !== id) return;
        el.heirAt = this.now();
        el.agreed = id;
        const d = this.driver instanceof ClientRaceDriver && this.inRaceLocal ? this.driver : null;
        this.sendJson(id, { t: 'heirOk', e: this.epoch, tick: d?.debug.tick ?? 0, karts: d?.heirKarts() ?? [] });
      }
    } else if (m.t === 'heirOk' && el) {
      el.ok.set(id, { tick: Number.isInteger(m.tick) ? Number(m.tick) : -1, karts: parseHeirKarts(m.karts) });
      this.runElection(this.now());
    } else if (m.t === 'hostHere' && el && !el.said && el.heir === this.selfId) this.close(TEXT.cutOff);
  }

  /** Invité : un autre dit avoir perdu l'hôte. L'hôte parle encore ici → on le lui dit ; il se tait ici aussi → on le croit. */
  private settleDoubt(now: number): void {
    const q = this.doubt;
    if (!q) return;
    const heard = this.peers.get(this.hostPeer)?.lastHeard ?? 0;
    if (heard > q.at + NET_HOST_HEARD * 1000) {
      this.doubt = null;
      this.sendJson(q.id, { t: 'hostHere', e: this.epoch });
    } else if (now - Math.max(heard, q.at - NET_HOST_CONFIRM * 500) > NET_HOST_CONFIRM * 1000 && !this.relayed) this.hostLost(false);
  }

  /** Cet état du salon vient-il de l'hôte suivant ? Seulement si le nôtre est perdu, et de la part d'un successeur légitime. */
  private isNewHost(id: string, s: LobbyState): boolean {
    const el = this.election;
    return !!el && id !== this.hostPeer && s.v === NET_PROTOCOL_VERSION && s.e === this.epoch + 1 && s.hostId === id && (el.agreed === id || el.skipped.has(id));
  }

  /** Invité : `id` est désormais l'hôte. */
  private follow(id: string, s: LobbyState): void {
    this.election = null;
    this.hostPeer = id;
    this.transport.setHost?.(id);
    this.addLog('Nouvel hôte');
    this.clock.reset();
    this.hostSilentAt = 0;
    this.lastRelayState = 0;
    this.hostSaysSlow = false;
    this.citySaid = '';
    this.resumeKey = '';
    this.raceInfo = null; // course interrompue : pas de bilan
    const now = this.now();
    const pr = this.peers.get(id);
    if (pr) {
      pr.lastHeard = now;
      pr.rtt = 0;
    }
    this.endPause();
    if (this.driver instanceof ClientRaceDriver) this.driver.rehost();
    this.lastPing = 0;
    // Trois mesures de latence tout de suite : la reprise en dépend.
    for (let i = 0; i < 3; i++) this.transport.send(id, 'fast', this.pingBuf, encodePing(this.pingBuf, now));
    this.tell(TEXT.heirOther(s.players.find((p) => p.id === id)?.name ?? PAUSE_TEXT.someone));
  }

  /** Invité : reprend un peu avant l'hôte, pour que ses entrées l'attendent. */
  private planResume(): void {
    if (this.resumeAt === 0 || this.clock.samples === 0 || !this.driver) return;
    if (this.driver.freeze.frozen) this.driver.freeze.release(this.clock.toLocal(this.resumeAt) - this.hostRtt() / 2 - NET_HEIR_LEAD * 1000);
    else this.resumeAt = 0;
  }

  /** Ce poste devient l'hôte, avec l'accord de ceux qui l'ont donné. Les autres sont tenus pour absents. */
  private promote(now: number, el: Election): void {
    const old = this.hostPeer;
    const me = this.me as LobbyPlayer;
    const before = this.state;
    const missing = before.players.filter((p) => !p.host && p !== me && !el.ok.has(p.id));
    this.addLog(`Ce poste devient l’hôte (${el.ok.size} accord·s, ${missing.length} absent·s)`);
    this.election = null;
    this.doubt = null;
    this.role = 'host';
    this.hostPeer = '';
    this.resumeKey = '';
    this.citySaid = '';
    this.raceInfo = null;
    clearMemo();
    this.clock.reset();
    this.transport.becomeHost?.();
    for (const p of before.players) if (p !== me) this.met.add(p.id);
    this.rivals.clear();
    for (const id of [old, ...missing.map((p) => p.id)]) if (!this.byes.has(id)) this.rivals.add(id);
    me.host = me.ready = true;
    me.ping = 0;
    me.relay = undefined;
    this.state = { ...before, e: this.epoch + 1, hostId: this.selfId, players: [me, ...before.players.filter((p) => el.ok.has(p.id))] };
    this.state.max = Math.max(this.roomMax(this.mode), this.seats);
    this.raceSlots = before.slots ?? [];
    this.pauseRules.reset();
    const paused = this.pauseView !== null;
    this.endPause();
    this.gone.clear();
    let goAt = 0;
    if (before.inRace) {
      if (this.driver instanceof ClientRaceDriver && this.inRaceLocal && this.raceSlots.length > 0) goAt = this.takeRace(this.driver, now, el, missing, paused);
      else {
        // Aucun de ceux qui restent ne roulait : la course est finie, le salon reste ouvert.
        this.state.inRace = this.inRaceLocal = this.racedThisRound = false;
        this.driver = null;
        this.lateStart = null;
        this.returnAt = 0;
        this.raceSlots = [];
        this.game.setNetResultsNote?.('');
        this.onBackToLobby();
      }
    }
    this.broadcastState();
    for (const p of this.state.players) if (!p.host) this.giveSeat(p);
    if (goAt > 0) this.sendJson(null, { t: 'go', at: goAt, ms: goAt - this.now() });
    if (this.returnAt > 0) this.sendJson(null, { t: 'end', ms: Math.max(0, this.returnAt - now) });
    this.tell(TEXT.heirMe);
    this.prepareCity();
  }

  /** Reprend la course en cours. Renvoie l'heure (ms) à laquelle elle repart. */
  private takeRace(d: ClientRaceDriver, now: number, el: Election, missing: readonly LobbyPlayer[], paused: boolean): number {
    const race = this.game.race;
    const owner = (g: number): string => (this.raceSlots[g] ?? '').split('#')[0];
    const here = (id: string): boolean => id === this.selfId || el.ok.has(id);
    const told: number[][] = [];
    const ticks = new Map<string, number>();
    for (const [id, a] of el.ok) {
      ticks.set(id, a.tick);
      for (const k of a.karts) if (owner(k[0]) === id) told.push(k); // chacun ne parle que de ses karts
    }
    const over = d.handOver(told, (g) => !here(owner(g)));
    const slots: NetSlot[] = race.humanIds.map((l) => {
      const id = owner(over.toGlobal[l]);
      return { peerId: id === this.selfId ? null : id || `-${l}`, name: '' };
    });
    const h = new HostRaceDriver(race, slots, this.link(), over.startAt, this.game.createBotBrain, { ...over, ticks });
    h.onIdle = (id, left) => this.idle(id, left);
    h.freeze.freeze(now);
    const goAt = now + (paused ? NET_PAUSE_COUNTDOWN : NET_HEIR_RESUME) * 1000;
    h.freeze.release(goAt);
    for (const s of slots) if (s.peerId && !here(s.peerId)) h.peerLeft(s.peerId, !missing.some((p) => p.id === s.peerId));
    for (const p of missing) this.gone.set(p.id, { p, at: now, reserved: h.canReturn(p.id) });
    if (this.raceStart) this.raceStart.startAt = over.startAt;
    this.driver = h;
    this.game.replaceNet?.(h);
    return goAt;
  }

  /** Hôte : invités qui lui parlent en ce moment. */
  private liveGuests(now: number): number {
    return this.state.players.filter((p) => !p.host && now - (this.peers.get(p.id)?.asked ?? -Infinity) < NET_HOST_CONFIRM * 1000).length;
  }

  private sayRival(id: string, ask: boolean): void {
    this.sendJson(id, { t: 'rival', e: this.epoch, n: this.liveGuests(this.now()), ask });
  }

  /**
   * Hôte : un autre poste se dit hôte du même salon (coupure en deux groupes, ou page de l'ancien hôte réveillée).
   * Jamais cru sur parole : un hôte entouré ne cède qu'à celui qu'il a remplacé ou qu'il avait déclaré absent.
   */
  private meetRival(id: string, m: Json): void {
    const now = this.now();
    const e = Number(m.e);
    const n = Number(m.n);
    if (!this.met.has(id) || !Number.isInteger(e) || e < 0 || !(n >= 0)) return;
    if (now - (this.peers.get(id)?.asked || -Infinity) < NET_HOST_CONFIRM * 1000) return; // c'est notre invité
    if (m.ask === true) this.sayRival(id, false);
    const guests = this.liveGuests(now);
    if (guests > 0 && !this.rivals.has(id)) return;
    if (!yields({ e: this.epoch, guests, id: this.selfId }, { e, guests: n, id })) {
      this.rivalSince = 0;
      return;
    }
    if (this.rivalSince === 0 || now - this.rivalSeen > 2500) this.rivalSince = now;
    this.rivalSeen = now;
    if (now - this.rivalSince < NET_RIVAL_TIME * 1000) return;
    this.addLog('Un autre hôte tient déjà la partie : ce poste s’efface');
    this.sendJson(null, { t: 'over' });
    this.close(TEXT.movedOn);
  }

  /** Hôte qui a pris la suite : il se signale à ceux qui peuvent encore se croire hôtes. */
  private rivalAt = 0;
  private watchRivals(now: number): void {
    if (this.rivals.size === 0 || now - this.rivalAt < 1000) return;
    this.rivalAt = now;
    for (const id of this.rivals) if (this.peers.has(id)) this.sayRival(id, true);
  }

  private tell(text: string): void {
    this.game.notify(text);
    this.onNotice(text);
  }

  private tick(): void {
    if (this.closed) return;
    const now = this.now();
    this.forgiveStall(now);
    if (this.resuming && now > this.resumeUntil) {
      this.close(TEXT.roomGone);
      return;
    }
    if (this.election) this.runElection(now);
    if (this.closed) return;
    if (this.isHost) this.watchRivals(now);
    else {
      this.stamp(now);
      this.settleDoubt(now);
      if (this.closed) return;
    }
    if (this.hereDue && this.driver?.debug.started) {
      this.hereDue = false;
      this.sendJson(this.hostPeer || null, { t: 'here' });
    }
    this.watchLag(now);
    if (now - this.lastPing >= NET_PING_INTERVAL * 1000) {
      this.lastPing = now;
      const len = encodePing(this.pingBuf, now);
      const ping = (id: string): void => {
        const pr = this.peers.get(id);
        if (pr && this.transport.path?.(id) === 'relay' && now - pr.lastPing < NET_RELAY_PING_INTERVAL * 1000 - 300) return;
        if (pr) pr.lastPing = now;
        this.transport.send(id, 'fast', this.pingBuf, len);
      };
      if (this.isHost) for (const p of this.state.players) if (!p.host) ping(p.id);
      if (!this.isHost && this.hostPeer) ping(this.hostPeer);
      if (!this.isHost && !this.hostPeer) this.sendHello(null);
      if (this.isHost && !this.state.inRace) this.remindState();
    }
    if (this.isHost) this.launchIfReady();
    if (this.isHost && this.inRaceLocal && this.pauseRules.tick(now)) this.hostResume();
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
    if (this.inRaceLocal && this.driver) {
      const n = this.driver.waiting();
      if (n === 0 && this.raceInfo) this.raceOver();
      this.game.setNetRacing?.(n > 0);
      const p = this.pause;
      if (p) this.game.setNetResultsNote?.(p.goAt > 0 ? PAUSE_TEXT.resuming : p.mine ? PAUSE_TEXT.mine : PAUSE_TEXT.by(p.name));
      else if (this.returnAt > 0) this.game.setNetResultsNote?.(`Retour au salon dans ${this.returnIn} s`);
      else this.game.setNetResultsNote?.(n > 0 ? `Classement provisoire — en attente de ${n} joueur${n > 1 ? 's' : ''}…` : '');
    }
    // Délais d'expiration
    if (this.isHost) {
      for (const p of this.state.players.slice()) {
        if (p.host) continue;
        const pr = this.peers.get(p.id);
        if (!pr || now - pr.lastHeard > this.timeoutMs(p.id)) this.peerLeft(p.id, 'délai dépassé');
      }
    } else if (this.hostPeer && !this.election) {
      const pr = this.peers.get(this.hostPeer);
      if (!pr) this.hostLost(this.byes.has(this.hostPeer));
      else this.watchHost(now, now - pr.lastHeard);
      if (this.closed) return;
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
    if (reason === '' && this.state.players.length > 0) this.sendJson(null, { t: 'bye' });
    this.closed = true;
    this.game.planTrack?.(null);
    if (!this.isHost && (this.resumeKey || this.resuming)) clearMemo();
    this.directory?.unannounce();
    this.directory = null;
    if (this.timer) clearInterval(this.timer);
    this.game.onNetFrame = null;
    window.removeEventListener('keydown', this.emoteKeys);
    this.transport.close();
    this.raceOver();
    const wasRacing = this.inRaceLocal;
    this.inRaceLocal = false;
    this.driver = null;
    this.endPause();
    // Coalitions : la course s'arrête sans résultat officiel, donc sans vainqueur.
    const race = wasRacing && (reason === TEXT.dissolved || reason === TEXT.cutOff) ? this.game.race : null;
    if (race?.teams && race.phase !== 'finished') reason += ` ${provisionalLine(teamScore(race.racers, 'gauche'), teamScore(race.racers, 'droite'))}`;
    if (wasRacing && this.game.net) this.game.toMenu();
    this.onClosed(reason);
  }

  get isClosed(): boolean {
    return this.closed;
  }

  /** Infos de debug (`window.__game.net`). */
  debugInfo(): Record<string, unknown> {
    const peers = [...this.peers.entries()].map(([id, p]) => ({ id, rtt: Math.round(p.rtt), fast: this.transport.fastOpen(id), path: this.transport.path?.(id) ?? 'direct', p50: percentile(p.samples, 0.5), p95: percentile(p.samples, 0.95) }));
    return {
      role: this.role,
      code: this.code,
      roomName: this.roomName,
      transport: this.transport.kind,
      signal: this.transport.diag(),
      log: this.log.slice(),
      selfId: this.selfId,
      hostId: this.isHost ? this.selfId : this.hostPeer,
      hostEpoch: this.epoch,
      electing: this.election !== null,
      players: this.state.players.map((p) => ({ name: p.name, char: p.char, ready: p.ready, ping: p.ping, host: p.host, team: p.team ?? 'auto', duo: p.duo ? { name: p.duo.name, char: p.duo.char, team: p.duo.team ?? 'auto' } : null })),
      mode: this.mode,
      seats: this.seats,
      maxSeats: this.maxSeats,
      localPlayers: this.driver ? this.driver.localCount : this.me?.duo ? 2 : 1,
      myGlobals: this.isHost && !this.driver ? [] : this.myGlobals.slice(),
      returnIn: this.returnIn,
      lobbyInRace: this.state.inRace,
      racedThisRound: this.racedThisRound,
      pause: this.pause ? { ...this.pause } : null,
      frozen: this.driver?.freeze.frozen ?? false,
      peers,
      ping: this.ping,
      lag: this.lag.cause,
      clockOffset: Math.round(this.clock.offset),
      bytesOutPerSec: this.rate.out,
      bytesInPerSec: this.rate.in,
      inRace: this.inRaceLocal,
      race: this.driver ? { ...this.driver.debug } : null,
      closed: this.closed,
    };
  }
}

function percentile(v: readonly number[], q: number): number {
  if (v.length === 0) return 0;
  const s = v.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * q))];
}

/** Poses de tous les karts (ids globaux). */
function poses(karts: RaceManager['karts']): number[][] {
  return karts.map((k) => [round3(k.position.x), round3(k.position.y), round3(k.position.z), round3(k.yaw)]);
}

/** `start.now` : course prise en route après un rechargement ; null = départ normal. */
function parseNow(v: unknown): { time: number; wait: number; fin: number[] } | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const time = Number(o.time);
  const wait = Number(o.wait);
  if (!Number.isFinite(time)) return null;
  return { time, wait: wait > 0 && wait <= 60_000 ? wait : 0, fin: Array.isArray(o.fin) ? o.fin.map(Number) : [] };
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

/** Clé d'une place de course (poste + joueur local). */
function seatKey(peerId: string, local: number): string {
  return `${peerId}#${local}`;
}

/** Touches d'émote : J1 = 1–4, J2 (poste à 2) = 7–0. */
const EMOTE_KEYS_P1 = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
const EMOTE_KEYS_P2 = ['Digit7', 'Digit8', 'Digit9', 'Digit0'];

/** Pseudo du J2 : saisi (2 à NET_NAME_MAX caractères) ou « <pseudo> (J2) ». */
export function sanitizeDuoName(raw: string, mainName: string): string {
  const s = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, NET_NAME_MAX);
  return s.length >= 2 && !hasBadWord(s) ? s : defaultDuoName(mainName);
}

/** Valide un J2 reçu (`hello.duo`, `duo.duo`). */
function parseDuo(v: unknown): SeatDuo | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  return { name: typeof o.name === 'string' ? o.name : '', char: typeof o.char === 'string' ? o.char : '', assist: o.assist === true, team: parseTeam(o.team) };
}
