/**
 * Écran « En ligne » (DESIGN §12.2.2) : accueil (pseudo, Créer / Rejoindre, panneau Réseau avec TURN optionnel)
 * puis « Salon de l'Élysée » (code + lien à copier, joueurs, pilotes uniques, réglages de l'hôte,
 * « Ouvrir la séance », émotes). Pas de bouton « Prêt » : un invité est prêt dès qu'il est dans le salon.
 * En course : roue d'émotes (bouton 💬, tactile) en plus des touches 1–4. Pilote aussi le cycle salon ↔ course via `NetSession` et `OnlineGameApi`.
 * Les champs de saisie arrêtent la propagation clavier (l'Input du jeu écoute `window`).
 */
import './net.css';
import type { CharacterDef, Difficulty } from '../core/types';
import type { MenuTrack } from '../ui/Menus';
import { DIFFICULTY_CHOICES } from '../ui/Menus';
import { hexColor } from '../ui/Hud';
import { CHARACTERS } from '../data/characters';
import { NET_PING_BAD, NET_PING_WARN, RACE_RACERS } from '../physics/tuning';
import { NetSession, type EmoteInfo, type LobbySettings, type LobbyState, type NetGameApi } from './NetSession';
import { createTransport, loadIceSettings, saveIceSettings } from './transport';
import { EMOTE_COUNT, emoteLabels } from './emotes';
import { buildTurnConfig } from './turn';
import { BOT_ICON, HUMAN_ICON, humanColor } from '../core/humans';
import { generateRoomCode, inviteLink, normalizeRoomCode, roomFromUrl } from './roomCode';
import { createDirectory, type LobbyDirectory } from './lobbyDirectory';
import { generateRoomName, type AnnounceValidation, type PublicRoom } from './lobbyAnnounce';

/** Ce que l'écran en ligne utilise en plus de la session (menus du jeu). */
export interface OnlineGameApi extends NetGameApi {
  /** Affiche un écran des menus solo (null = aucun). */
  showMenu(screen: 'title' | null): void;
  /** Appelé par le jeu quand le joueur quitte une course en ligne (tableau final, pause → menu). */
  onNetLeave: (() => void) | null;
  /** Hôte : « Relancer une course » depuis le tableau final. */
  onNetRelaunch: (() => void) | null;
}

const NAME_KEY = 'elysee-kart.net.name';
const CHAR_KEY = 'elysee-kart.net.char';
const LAP_OPTIONS = [1, 2, 3];
const PUBLIC_KEY = 'elysee-kart.net.public';
/** Réglage « Émotes des autres » : '1' = afficher (défaut), '0' = masquer. */
export const EMOTES_KEY = 'elysee-kart.net.emotes';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement | null, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  parent?.appendChild(e);
  return e;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

function load(key: string, def: string): string {
  try {
    return localStorage.getItem(key) ?? def;
  } catch {
    return def;
  }
}
function save(key: string, v: string): void {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* ignore */
  }
}

function stopKeys(e: HTMLElement): void {
  for (const t of ['keydown', 'keyup'] as const) e.addEventListener(t, (ev) => ev.stopPropagation());
}

export class LobbyUI {
  readonly root: HTMLElement;
  session: NetSession | null = null;
  private readonly home: HTMLElement;
  private readonly room: HTMLElement;
  private readonly status: HTMLElement;
  private readonly nameInput: HTMLInputElement;
  private readonly codeInput: HTMLInputElement;
  private readonly roomCode: HTMLElement;
  private readonly roomLink: HTMLElement;
  private readonly playersList: HTMLElement;
  private readonly charsGrid: HTMLElement;
  private readonly settingsSet: HTMLFieldSetElement;
  private readonly trackSel: HTMLSelectElement;
  private readonly lapsSel: HTMLSelectElement;
  private readonly diffSel: HTMLSelectElement;
  private readonly botsChk: HTMLInputElement;
  private readonly emoteButtons: HTMLButtonElement[] = [];
  private readonly emoteFab: HTMLButtonElement;
  private readonly emoteWheel: HTMLElement;
  private readonly wheelButtons: HTMLButtonElement[] = [];
  private emoteLabelChar = '';
  private showOthers: boolean;
  private readonly launchBtn: HTMLButtonElement;
  private readonly soloBtn: HTMLButtonElement;
  private soloConfirmTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly raceWait: HTMLElement;
  private readonly topToast: HTMLElement;
  private topToastTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly roomStatus: HTMLElement;
  private readonly hudPing: HTMLElement;
  private readonly diagSummary: HTMLElement;
  private readonly diagLog: HTMLElement;
  private readonly homeDiag: HTMLElement;
  private diagTimer: ReturnType<typeof setInterval> | null = null;
  private readonly publicChk: HTMLInputElement;
  private readonly publicList: HTMLElement;
  private readonly publicStatus: HTMLElement;
  private directory: LobbyDirectory | null = null;
  private stopWatch: (() => void) | null = null;
  private publicRooms: PublicRoom[] = [];
  private readonly charButtons = new Map<string, HTMLButtonElement>();
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  /** Mode de transport (`?net=loopback` pour les tests). */
  private readonly netMode: string | null;

  constructor(
    parent: HTMLElement,
    private readonly game: OnlineGameApi,
    private readonly tracks: MenuTrack[],
  ) {
    this.netMode = new URLSearchParams(location.search).get('net');
    this.root = el('div', 'net-lobby hidden', parent);
    this.root.dataset.testid = 'net-lobby';
    stopKeys(this.root);
    this.hudPing = el('div', 'net-hud-ping hidden', parent);
    this.hudPing.dataset.testid = 'net-ping';
    // Toast discret en HAUT de l'écran (hors zone centrale de jeu) : « X attend dans le salon ».
    this.topToast = el('div', 'net-top-toast hidden', parent);
    this.topToast.dataset.testid = 'net-top-toast';
    // Émotes en course : petit bouton 💬 (haut droite, sous le ping) qui ouvre une roue de 4 choix (tactile ou souris).
    this.showOthers = load(EMOTES_KEY, '1') !== '0';
    this.emoteFab = el('button', 'net-emote-fab hidden', parent, '💬');
    this.emoteFab.dataset.testid = 'net-emote-fab';
    this.emoteFab.setAttribute('aria-label', 'Émotes');
    this.emoteWheel = el('div', 'net-emote-wheel hidden', parent);
    this.emoteWheel.dataset.testid = 'net-emote-wheel';
    for (let i = 0; i < EMOTE_COUNT; i++) {
      const b = el('button', `net-emote-choice c${i}`, this.emoteWheel);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.session?.emote(i);
        this.emoteWheel.classList.add('hidden');
      });
      this.wheelButtons.push(b);
    }
    this.emoteFab.addEventListener('click', (e) => {
      e.stopPropagation();
      this.refreshEmoteLabels();
      this.emoteWheel.classList.toggle('hidden');
    });
    for (const t of [this.emoteFab, this.emoteWheel]) {
      // Le toucher ne doit pas atteindre les commandes tactiles / la caméra.
      t.addEventListener('pointerdown', (e) => e.stopPropagation());
      t.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    }

    // ── Accueil ──
    this.home = el('div', 'net-box net-home', this.root);
    el('h2', '', this.home, 'En ligne');
    el('p', 'net-sub', this.home, "Jouez entre amis, sans serveur : le navigateur du Président·e de séance fait tourner la course.");
    const nameRow = el('div', 'net-row', this.home, '<label for="net-name">Pseudo</label>');
    this.nameInput = el('input', '', nameRow);
    this.nameInput.type = 'text';
    this.nameInput.id = 'net-name';
    this.nameInput.maxLength = 12;
    this.nameInput.value = load(NAME_KEY, '');
    this.nameInput.placeholder = 'Député·e';
    this.nameInput.dataset.testid = 'net-name';
    const createRow = el('div', 'net-row', this.home);
    const createBtn = el('button', 'net-btn primary', createRow, 'Créer un salon');
    createBtn.dataset.testid = 'net-create';
    createBtn.addEventListener('click', () => void this.create());
    const pubLabel = el('label', 'net-public-chk', createRow);
    this.publicChk = el('input', '', pubLabel);
    this.publicChk.type = 'checkbox';
    this.publicChk.checked = load(PUBLIC_KEY, '1') === '1';
    this.publicChk.dataset.testid = 'net-public';
    pubLabel.append(' Salon public (visible dans la liste)');
    this.publicChk.addEventListener('change', () => save(PUBLIC_KEY, this.publicChk.checked ? '1' : '0'));
    const joinRow = el('div', 'net-row', this.home);
    this.codeInput = el('input', 'net-code-input', joinRow);
    this.codeInput.type = 'text';
    this.codeInput.maxLength = 5;
    this.codeInput.placeholder = 'CODE';
    this.codeInput.autocapitalize = 'characters';
    this.codeInput.dataset.testid = 'net-code-input';
    const joinBtn = el('button', 'net-btn', joinRow, 'Rejoindre');
    joinBtn.dataset.testid = 'net-join';
    joinBtn.addEventListener('click', () => void this.join(this.codeInput.value));
    this.codeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') void this.join(this.codeInput.value);
    });
    // Liste publique des salons (annonces Nostr, sans serveur)
    const pub = el('div', 'net-public', this.home);
    el('b', '', pub, 'Salons publics');
    this.publicStatus = el('span', 'net-public-status', pub);
    this.publicStatus.dataset.testid = 'net-public-status';
    this.publicList = el('ul', 'net-public-list', pub);
    this.publicList.dataset.testid = 'net-public-list';
    // Réseau (TURN optionnel)
    const ice = loadIceSettings();
    const adv = el('details', 'net-adv', this.home, '<summary>Réseau (avancé)</summary>');
    el('p', 'net-tip', adv, 'STUN publics (Google, Cloudflare) par défaut. Sur un réseau d’entreprise ou en 4G, la connexion directe peut échouer : renseignez un serveur TURN (ex. Metered Open Relay avec votre clé).');
    const turnRow = el('div', 'net-row', adv);
    const turnUrl = el('input', '', turnRow);
    turnUrl.type = 'text';
    turnUrl.placeholder = 'turn:serveur:3478';
    turnUrl.value = ice.turnUrl;
    const turnUser = el('input', '', turnRow);
    turnUser.type = 'text';
    turnUser.placeholder = 'identifiant';
    turnUser.value = ice.turnUser;
    const turnPass = el('input', '', turnRow);
    turnPass.type = 'password';
    turnPass.placeholder = 'mot de passe';
    turnPass.value = ice.turnCredential;
    const saveIce = (): void => saveIceSettings({ turnUrl: turnUrl.value, turnUser: turnUser.value, turnCredential: turnPass.value });
    for (const i of [turnUrl, turnUser, turnPass]) i.addEventListener('change', saveIce);
    this.status = el('p', 'net-status', this.home);
    this.status.dataset.testid = 'net-status';
    this.homeDiag = el('pre', 'net-diag-log hidden', this.home);
    this.homeDiag.dataset.testid = 'net-home-diag';
    const backRow = el('div', 'net-row', this.home);
    const back = el('button', 'net-btn ghost', backRow, 'Retour');
    back.addEventListener('click', () => this.close());

    // ── Salon ──
    this.room = el('div', 'net-box net-room hidden', this.root);
    el('h2', '', this.room, "Salon de l'Élysée");
    const codeRow = el('div', 'net-row', this.room);
    this.roomCode = el('div', 'net-code', codeRow);
    this.roomCode.dataset.testid = 'net-room-code';
    const copy = el('button', 'net-btn', codeRow, 'Copier le lien');
    copy.addEventListener('click', () => void this.copyLink());
    this.roomLink = el('div', 'net-link', this.room);
    // Invité arrivé pendant une course : bandeau explicite.
    this.raceWait = el('p', 'net-race-wait hidden', this.room);
    this.raceWait.dataset.testid = 'net-race-wait';
    const grid = el('div', 'net-grid2', this.room);
    const left = el('div', 'net-col', grid);
    el('b', '', left, 'Députés présents');
    this.playersList = el('ul', 'net-players', left);
    this.playersList.dataset.testid = 'net-players';
    const emotes = el('div', 'net-emotes', left);
    emotes.dataset.testid = 'net-emotes';
    for (let i = 0; i < EMOTE_COUNT; i++) {
      const b = el('button', 'net-btn', emotes);
      b.addEventListener('click', () => this.session?.emote(i));
      this.emoteButtons.push(b);
    }
    const showLabel = el('label', 'net-public-chk net-emotes-chk', left);
    const showChk = el('input', '', showLabel);
    showChk.type = 'checkbox';
    showChk.checked = this.showOthers;
    showChk.dataset.testid = 'net-show-emotes';
    showLabel.append(' Émotes des autres : afficher');
    showChk.addEventListener('change', () => {
      this.showOthers = showChk.checked;
      save(EMOTES_KEY, this.showOthers ? '1' : '0');
      if (this.session) this.session.showOthersEmotes = this.showOthers;
    });
    el('p', 'net-tip', left, 'En course : touches <kbd>1</kbd>–<kbd>4</kbd> ou bouton 💬 pour les émotes. Pas de pause en ligne : « le pays ne s’arrête pas ».');
    const right = el('div', 'net-col net-settings', grid);
    el('b', '', right, 'Réglages de la séance');
    this.settingsSet = el('fieldset', '', right);
    const lt = el('label', '', this.settingsSet, 'Circuit');
    this.trackSel = el('select', '', lt);
    this.trackSel.dataset.testid = 'net-track';
    for (const t of tracks.filter((x) => x.available)) el('option', '', this.trackSel, esc(`${t.city} — ${t.name}`)).setAttribute('value', t.id);
    const ll = el('label', '', this.settingsSet, 'Tours');
    this.lapsSel = el('select', '', ll);
    this.lapsSel.dataset.testid = 'net-laps';
    for (const n of LAP_OPTIONS) el('option', '', this.lapsSel, String(n)).setAttribute('value', String(n));
    const ld = el('label', '', this.settingsSet, 'Difficulté des bots');
    this.diffSel = el('select', '', ld);
    for (const d of DIFFICULTY_CHOICES) el('option', '', this.diffSel, esc(`${d.title} (${d.tag})`)).setAttribute('value', d.id);
    const lb = el('label', '', this.settingsSet, 'Bots');
    this.botsChk = el('input', '', lb);
    this.botsChk.type = 'checkbox';
    this.botsChk.checked = true;
    const onSettings = (): void =>
      this.session?.setSettings({
        trackId: this.trackSel.value,
        laps: Number(this.lapsSel.value),
        difficulty: this.diffSel.value as Difficulty,
        bots: this.botsChk.checked,
      });
    for (const s of [this.trackSel, this.lapsSel, this.diffSel, this.botsChk]) s.addEventListener('change', onSettings);
    el('b', '', right, 'Votre pilote');
    this.charsGrid = el('div', 'net-chars', right);
    this.charsGrid.dataset.testid = 'net-chars';
    for (const c of CHARACTERS) this.charButtons.set(c.id, this.makeCharButton(c));
    const actions = el('div', 'net-row', this.room);
    this.launchBtn = el('button', 'net-btn primary', actions, 'Ouvrir la séance');
    this.launchBtn.dataset.testid = 'net-launch';
    this.launchBtn.addEventListener('click', () => {
      const s = this.session;
      // Hôte seul : ce bouton n'ouvre rien (« Attendre des joueurs… ») — le solo passe par le bouton secondaire.
      if (s && s.state.players.length > 1) s.launch();
    });
    // Hôte seul : lancer contre les bots, avec confirmation (2e clic dans les 4 s).
    this.soloBtn = el('button', 'net-btn ghost hidden', actions, 'Lancer seul·e contre les bots');
    this.soloBtn.dataset.testid = 'net-launch-solo';
    this.soloBtn.addEventListener('click', () => this.soloClick());
    const leave = el('button', 'net-btn danger', actions, 'Quitter le salon');
    leave.dataset.testid = 'net-leave';
    // Quitter le salon : session fermée proprement, retour au menu principal.
    leave.addEventListener('click', () => this.close());
    this.roomStatus = el('p', 'net-status', this.room);
    this.roomStatus.dataset.testid = 'net-room-status';
    el('p', 'net-tip', this.room, 'Hôte : gardez cet onglet au premier plan, et hébergez depuis le Wi-Fi ou la fibre plutôt qu’en 4G.');
    // Diagnostic réseau (relais N/M, pair détecté, canal ouvert, ping) + journal.
    const diag = el('details', 'net-diag', this.room);
    diag.dataset.testid = 'net-diag';
    const sum = el('summary', '', diag);
    this.diagSummary = el('span', '', sum);
    this.diagSummary.dataset.testid = 'net-diag-summary';
    this.diagLog = el('pre', 'net-diag-log', diag);

    game.onNetLeave = () => this.backToRoom();
    game.onNetRelaunch = () => {
      if (this.session?.isHost) this.session.relaunch();
    };
  }

  /** Libellés des émotes (lobby + roue) selon mon pilote. */
  private refreshEmoteLabels(): void {
    const char = this.session?.me?.char ?? load(CHAR_KEY, 'philippe');
    if (char === this.emoteLabelChar) return;
    this.emoteLabelChar = char;
    const labels = emoteLabels(char);
    labels.forEach((t, i) => {
      this.emoteButtons[i].textContent = `${i + 1}. ${t}`;
      this.wheelButtons[i].textContent = `${i + 1}. ${t}`;
    });
  }

  private resetSolo(): void {
    if (this.soloConfirmTimer) clearTimeout(this.soloConfirmTimer);
    this.soloConfirmTimer = null;
    this.soloBtn.textContent = 'Lancer seul·e contre les bots';
    this.soloBtn.classList.remove('confirm');
  }

  private soloClick(): void {
    const s = this.session;
    if (!s || !s.isHost) return;
    if (!this.soloConfirmTimer) {
      this.soloBtn.textContent = 'Confirmer : lancer sans attendre personne ?';
      this.soloBtn.classList.add('confirm');
      this.soloConfirmTimer = setTimeout(() => this.resetSolo(), 4000);
      return;
    }
    this.resetSolo();
    s.launch();
  }

  /** Toast en haut de l'écran (course en cours côté hôte). */
  private showTopToast(text: string): void {
    this.topToast.textContent = text;
    this.topToast.classList.remove('hidden');
    if (this.topToastTimer) clearTimeout(this.topToastTimer);
    this.topToastTimer = setTimeout(() => this.topToast.classList.add('hidden'), 4000);
  }

  private makeCharButton(c: CharacterDef): HTMLButtonElement {
    const b = el('button', `net-char${c.unlocked ? '' : ' locked'}`, this.charsGrid, esc(c.name));
    b.style.background = `linear-gradient(135deg, ${hexColor(c.colors.body)} 60%, ${hexColor(c.colors.accent)} 60%)`;
    b.dataset.char = c.id;
    b.addEventListener('click', () => {
      if (!c.unlocked || b.classList.contains('taken')) return;
      save(CHAR_KEY, c.id);
      this.session?.pick(c.id);
    });
    return b;
  }

  get open(): boolean {
    return !this.root.classList.contains('hidden');
  }

  /** Ouvre l'écran en ligne (depuis le titre ou un lien d'invitation). */
  show(): void {
    this.game.showMenu(null);
    this.root.classList.remove('hidden');
    const s = this.session;
    this.home.classList.toggle('hidden', !!s);
    this.room.classList.toggle('hidden', !s);
    if (!s) this.startWatch();
  }

  hide(): void {
    this.root.classList.add('hidden');
    this.stopWatching();
  }

  /* ───────────── Liste publique ───────────── */

  private dir(): LobbyDirectory {
    this.directory ??= createDirectory(this.netMode, (l) => this.session?.addLog(l));
    return this.directory;
  }

  private validation(): AnnounceValidation {
    return { characters: new Set(CHARACTERS.map((c) => c.id)), tracks: new Set(this.tracks.filter((t) => t.available).map((t) => t.id)) };
  }

  private startWatch(): void {
    if (this.stopWatch || this.session) return;
    this.renderPublic([]);
    this.stopWatch = NetSession.listRooms(this.dir(), this.validation(), (rooms) => this.renderPublic(rooms));
  }

  private stopWatching(): void {
    this.stopWatch?.();
    this.stopWatch = null;
  }

  private renderPublic(rooms: PublicRoom[]): void {
    this.publicRooms = rooms;
    this.publicList.replaceChildren();
    const st = this.directory?.status() ?? '';
    this.publicStatus.textContent = rooms.length > 0 ? ` · ${rooms.length} salon(s)` : st ? ` · ${st}` : '';
    if (rooms.length === 0) {
      const li = el('li', 'net-public-empty', this.publicList);
      li.textContent = 'Aucun salon public pour l’instant : créez le vôtre !';
      return;
    }
    for (const r of rooms) {
      const li = el('li', 'net-public-room', this.publicList);
      li.dataset.code = r.code;
      const track = this.tracks.find((t) => t.id === r.track);
      const host = CHARACTERS.find((c) => c.id === r.host);
      const name = el('span', 'net-pname', li);
      name.textContent = r.name;
      const small = el('small', '', name);
      small.textContent = `${track ? `${track.city} — ${track.name}` : r.track} · hôte : ${host?.name ?? r.host}`;
      const count = el('span', 'net-public-count', li);
      const full = r.players >= r.max;
      const racing = r.state === 'racing';
      li.classList.toggle('racing', racing);
      count.textContent = racing ? `${r.players}/${r.max} · en course — rejoignable à la prochaine` : `${r.players}/${r.max}`;
      const b = el('button', 'net-btn', li);
      b.textContent = 'Rejoindre';
      b.dataset.testid = 'net-public-join';
      b.disabled = full;
      b.addEventListener('click', () => void this.join(r.code));
    }
  }

  /** Retour au titre (accueil uniquement). */
  close(): void {
    this.leave();
    this.hide();
    this.game.showMenu('title');
  }

  private setStatus(t: string, error = false): void {
    this.status.textContent = t;
    this.status.classList.toggle('net-error', error);
  }

  private settingsFromUi(): LobbySettings {
    return {
      trackId: this.trackSel.value || this.tracks.find((t) => t.available)?.id || 'test',
      laps: Number(this.lapsSel.value) || 3,
      difficulty: (this.diffSel.value || '150cc') as Difficulty,
      bots: this.botsChk.checked,
    };
  }

  async create(): Promise<void> {
    if (this.session) return;
    this.lapsSel.value = '3';
    this.diffSel.value = '150cc';
    await this.connect('host', generateRoomCode());
    const s = this.session as NetSession | null;
    if (s && s.isHost && this.publicChk.checked) s.announce(this.dir(), generateRoomName());
  }

  async join(raw: string): Promise<void> {
    if (this.session) return;
    const code = normalizeRoomCode(raw);
    if (!code) {
      this.setStatus('Code invalide : 5 lettres (sans I ni O).', true);
      return;
    }
    await this.connect('client', code);
  }

  /** Lien d'invitation ouvert : `?room=XXXXX` ou `#/salon/XXXXX`. */
  async joinFromUrl(): Promise<boolean> {
    const code = roomFromUrl(location.href);
    if (!code) return false;
    this.show();
    this.codeInput.value = code;
    await this.join(code);
    return true;
  }

  private async connect(role: 'host' | 'client', code: string): Promise<void> {
    const name = this.nameInput.value;
    save(NAME_KEY, name.trim());
    this.stopWatching();
    this.setStatus(role === 'host' ? 'Ouverture du salon…' : `Recherche du salon ${code}…`);
    try {
      const transport = await createTransport(this.netMode, loadIceSettings(), role, buildTurnConfig());
      const s = new NetSession(role, code, transport, this.game, name, load(CHAR_KEY, 'philippe'), this.settingsFromUi());
      this.session = s;
      this.homeDiag.classList.remove('hidden');
      this.startDiag();
      s.onState = (st) => this.render(st);
      s.onError = (m) => {
        this.setStatus(m, true);
        this.roomStatus.textContent = m;
      };
      s.onBackToLobby = () => this.backToRoom();
      s.onClosed = (reason) => this.onClosed(reason);
      s.showOthersEmotes = this.showOthers;
      s.onEmote = (n, t, info) => this.popEmote(n, t, info);
      s.onEmoteLimited = (w) => this.showTopToast(`Doucement sur les émotes : encore ${w} s`);
      // La course démarre : le salon (plein écran, z-index au-dessus du HUD) doit disparaître, sinon il masque
      // la course et intercepte les clics du tableau final.
      s.onRaceStart = () => {
        this.resetSolo();
        this.hide();
      };
      s.onGuestWaiting = (n) => this.showTopToast(`${n} attend dans le salon`);
      await s.start();
      this.roomCode.textContent = code;
      this.roomCode.title = '';
      this.roomLink.textContent = inviteLink(location.href, code);
      this.resetSolo();
      this.show();
      this.render(s.state);
      if (role === 'client') this.roomStatus.textContent = 'Connexion à l’hôte…';
      this.pingTimer = setInterval(() => this.updatePing(), 500);
    } catch (err) {
      this.session?.close();
      this.session = null;
      this.startWatch();
      this.setStatus(`Impossible de joindre l'hémicycle — réessayez. (${String(err)})`, true);
    }
  }

  private startDiag(): void {
    if (this.diagTimer) clearInterval(this.diagTimer);
    this.diagTimer = setInterval(() => this.updateDiag(), 500);
    this.updateDiag();
  }

  private stopDiag(): void {
    if (this.diagTimer) clearInterval(this.diagTimer);
    this.diagTimer = null;
    this.homeDiag.classList.add('hidden');
  }

  /** Résumé lisible : relais, pair, canal rapide, ping. */
  private updateDiag(): void {
    const s = this.session;
    if (!s) return;
    const d = s.transport.diag();
    const peers = s.debugInfo().peers as { fast: boolean }[];
    const fast = peers.some((p) => p.fast);
    const parts = [
      `Relais ${d.relaysOpen}/${d.relaysTotal} (${d.strategies.join(' + ') || '—'})`,
      peers.length > 0 ? `${peers.length} pair(s)` : 'aucun pair',
      fast ? 'canal direct ouvert' : peers.length > 0 ? 'canal direct en cours' : '',
      s.ping > 0 ? `ping ${s.ping} ms` : '',
    ].filter(Boolean);
    const text = `Réseau : ${parts.join(' · ')}`;
    this.diagSummary.textContent = text;
    const log = s.log.slice(-12).join('\n');
    this.diagLog.textContent = log;
    this.homeDiag.textContent = `${text}\n${log}`;
  }

  private async copyLink(): Promise<void> {
    const link = this.roomLink.textContent ?? '';
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Élysée Kart', text: 'Rejoins ma séance !', url: link });
      else await navigator.clipboard.writeText(link);
      this.roomStatus.textContent = 'Lien copié !';
    } catch {
      this.roomStatus.textContent = link;
    }
  }

  private render(st: LobbyState): void {
    const s = this.session;
    if (!s) return;
    const meId = s.selfId;
    // Joueurs
    this.playersList.innerHTML = '';
    st.players.forEach((p, idx) => {
      const c = CHARACTERS.find((x) => x.id === p.char);
      const li = el('li', `net-player${p.id === meId ? ' me' : ''}`, this.playersList);
      const pingCls = p.host ? '' : p.ping < NET_PING_WARN ? 'good' : p.ping < NET_PING_BAD ? 'warn' : 'bad';
      li.innerHTML = `<span class="net-swatch" style="background:${c ? hexColor(c.colors.body) : '#888'}"></span>
        <span class="net-pname" style="color:${humanColor(idx)}">${p.host ? '👑 ' : ''}${HUMAN_ICON} ${esc(p.name)}${p.assist ? ' <span class="assist-badge" title="Aide à la conduite active" aria-label="assisté">\u{1F6DF}</span>' : ''}<small>${esc(c?.name ?? p.char)}${p.host ? ' · Président·e de séance' : ''}</small></span>
        <span class="net-ready on">${p.host ? 'hôte' : 'joueur'}</span>
        <span class="net-ping ${pingCls}">${p.host ? '' : `${p.ping} ms`}</span>`;
      if (s.isHost && !p.host) {
        const k = el('button', 'net-kick', li, '✕');
        k.title = 'Exclure';
        k.addEventListener('click', () => s.kick(p.id));
      } else el('span', '', li);
    });
    // Bots (complètent la grille) : distincts des joueurs.
    const nBots = st.settings.bots ? Math.max(0, RACE_RACERS - st.players.length) : 0;
    if (nBots > 0) {
      const li = el('li', 'net-player net-bots', this.playersList);
      li.dataset.testid = 'net-bots';
      li.textContent = `${BOT_ICON} + ${nBots} bot${nBots > 1 ? 's' : ''} (pilotes de l’ordinateur)`;
    }
    this.refreshEmoteLabels();
    // Pilotes
    const mine = st.players.find((p) => p.id === meId)?.char;
    for (const [id, b] of this.charButtons) {
      const owner = st.players.find((p) => p.char === id);
      b.classList.toggle('mine', id === mine);
      b.classList.toggle('taken', !!owner && owner.id !== meId);
      b.title = owner && owner.id !== meId ? `Pris par ${owner.name}` : '';
    }
    // Réglages
    this.settingsSet.disabled = !s.isHost;
    this.trackSel.value = st.settings.trackId;
    this.lapsSel.value = String(st.settings.laps);
    this.diffSel.value = st.settings.difficulty;
    this.botsChk.checked = st.settings.bots;
    this.launchBtn.classList.toggle('hidden', !s.isHost);
    const others = st.players.length - 1;
    const alone = others === 0;
    // Hôte seul : bouton principal neutre et inactif ; le solo passe par le bouton secondaire (avec confirmation).
    this.launchBtn.textContent = alone ? 'Attendre des joueurs…' : `Ouvrir la séance (${st.players.length} joueurs)`;
    this.launchBtn.classList.toggle('primary', !alone);
    this.launchBtn.classList.toggle('waiting', alone);
    this.launchBtn.disabled = alone || !s.canLaunch();
    this.soloBtn.classList.toggle('hidden', !s.isHost || !alone || st.inRace);
    if (!alone) this.resetSolo();
    // Invité arrivé pendant la course (ou revenu du tableau final avant l'hôte).
    const guestWaiting = !s.isHost && st.inRace && !s.inRaceLocal;
    this.raceWait.classList.toggle('hidden', !guestWaiting);
    const back = s.returnIn > 0 ? ` (retour au salon dans ${s.returnIn} s)` : '';
    this.raceWait.textContent = s.racedThisRound
      ? `Course terminée : en attente des autres joueurs${back}…`
      : 'La séance a déjà commencé chez l’hôte — vous jouerez la prochaine course.';
    this.roomStatus.textContent = st.inRace
      ? s.isHost
        ? 'Séance en cours…'
        : ''
      : s.isHost
        ? alone
          ? 'Partagez le code ou le lien pour inviter des joueurs.'
          : 'Tout le monde est là ? Ouvrez la séance !'
        : s.me
          ? 'En attente du Président·e de séance…'
          : 'Connexion à l’hôte…';
  }

  private updatePing(): void {
    const s = this.session;
    if (s && !s.inRaceLocal && s.racedThisRound && s.returnIn > 0 && !this.raceWait.classList.contains('hidden')) this.render(s.state);
    const racing = !!s && s.inRaceLocal;
    this.emoteFab.classList.toggle('hidden', !racing);
    if (!racing) this.emoteWheel.classList.add('hidden');
    if (!s || !s.inRaceLocal) {
      this.hudPing.classList.add('hidden');
      return;
    }
    this.hudPing.classList.remove('hidden');
    const p = s.ping;
    this.hudPing.className = `net-hud-ping ${s.isHost ? '' : p < NET_PING_WARN ? 'net-ping good' : p < NET_PING_BAD ? 'net-ping warn' : 'net-ping bad'}`;
    this.hudPing.textContent = s.isHost ? `Hôte · ${s.state.players.length} député(s)` : `Ping ${p} ms`;
  }

  /** Sous-titre de l'émote (en haut, quelques secondes) ; la bulle au-dessus du kart est gérée par le jeu. */
  private popEmote(name: string, text: string, info: EmoteInfo): void {
    const d = el('div', `net-emote-pop${info.self ? ' self' : ''}`, document.body);
    d.dataset.testid = 'net-emote-pop';
    d.textContent = `${name} : « ${text} »`;
    setTimeout(() => d.remove(), 2300);
  }

  /** Après une course (ou sur ordre de l'hôte) : retour au salon. */
  private backToRoom(): void {
    const s = this.session;
    if (!s) return;
    if (s.inRaceLocal) s.leaveRace();
    if (this.game.net) this.game.toMenu();
    this.topToast.classList.add('hidden');
    this.resetSolo();
    this.show();
    this.render(s.state);
  }

  leave(): void {
    this.stopDiag();
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
    this.hudPing.classList.add('hidden');
    const s = this.session;
    this.session = null;
    s?.close();
    this.home.classList.remove('hidden');
    this.room.classList.add('hidden');
    if (this.open) this.startWatch();
  }

  private onClosed(reason: string): void {
    this.stopDiag();
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
    this.hudPing.classList.add('hidden');
    this.session = null;
    if (!reason) return;
    this.game.notify(reason);
    this.root.classList.remove('hidden');
    this.home.classList.remove('hidden');
    this.room.classList.add('hidden');
    this.game.showMenu(null);
    this.setStatus(reason, true);
    this.startWatch();
  }

  /** Debug (`window.__game.net`). */
  debug(): Record<string, unknown> {
    const publicRooms = this.publicRooms.map((r) => ({ code: r.code, name: r.name, players: r.players, state: r.state }));
    return this.session ? { ...this.session.debugInfo(), publicRooms } : { role: 'off', open: this.open, publicRooms };
  }
}
