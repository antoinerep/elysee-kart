/**
 * Écran « En ligne » (DESIGN §12.2.2) : accueil (pseudo, Créer / Rejoindre, panneau Réseau avec TURN optionnel)
 * puis « Salon de l'Élysée » (code + lien à copier, joueurs, pilotes uniques, réglages de l'hôte,
 * « Ouvrir la séance », émotes). Pas de bouton « Prêt » : un invité est prêt dès qu'il est dans le salon.
 * En course : roue d'émotes (bouton 💬, tactile) en plus des touches 1–4. Pilote aussi le cycle salon ↔ course via `NetSession` et `OnlineGameApi`.
 * Les champs de saisie arrêtent la propagation clavier (l'Input du jeu écoute `window`).
 */
import { ChoiceRow } from './choiceRow';
import { hasBadWord } from '../text/wordFilter';
import './net.css';
import type { CharacterDef, Difficulty, TeamChoice, TeamId } from '../core/types';
import type { MenuTrack } from '../ui/Menus';
import { DIFFICULTY_CHOICES } from '../ui/Menus';
import { hexColor } from '../ui/Hud';
import { CHARACTERS } from '../data/characters';
import { NET_NAME_MAX, NET_PING_BAD, NET_PING_WARN, RACE_RACERS, TEAM_SIZE } from '../physics/tuning';
import { screenBar } from '../ui/screenBar';
import { DriverPicker, driverSheetHtml, wideColumns } from '../ui/driverPicker';
import { betterHost } from './health';
import { NetSession, firstFreeCharacter, type RaceOver, type ResumedAs, type EmoteInfo, type LobbySettings, type LobbyState, type NetGameApi } from './NetSession';
import { attachCodePad } from './CodePad';
import { randomTrackId } from './randomTrack';
import { parseVariantTrackId, variantTrackId } from '../track/variants/ids';
import { createTransport, loadIceSettings, saveIceSettings } from './transport';
import { EMOTE_COUNT, emoteLabels } from './emotes';
import { buildTurnConfig } from './turn';
import { BOT_ICON, HUMAN_ICON, humanColor, teamHumanColor } from '../core/humans';
import { campOf, TEAM_CHOICES } from '../core/teams';
import { TEAM_SIDES, TEAM_LOBBY_TEXTS, TEAM_NAMES, TEAM_TEXTS, teamChip } from '../ui/teamTexts';
import { campCount, campFull, driverOpen, lobbyPlaces, parseMode, placeTeam, type NetMode, type TeamPlace } from './teamLobby';
import { clearMemo, type ResumeMemo } from './resumeMemo';
import { generateRoomCode, inviteLink, normalizeRoomCode, roomFromUrl } from './roomCode';
import { createDirectory, type LobbyDirectory } from './lobbyDirectory';
import { botsFor, defaultDuoName, seatCount } from './seats';
import { FinishUI } from './FinishUI';
import { PauseUI, type PauseHost } from './PauseUI';
import { GAME_VERSION } from '../feedback/launcher';
import { ReportBox } from './reports/ReportBox';
import { ReportSender, reportRelays } from './reports/sender';
import { browserFamily, buildReport, type NetReport, type ReportHead } from './reports/model';
import { startBackgroundTicker } from './backgroundTicker';
import { shouldUseMobile } from '../mobile/detect';
import type { MenuAction } from '../core/Input';
import { bindingsFor, keyLabel, onKeysChange, type KeyBindings } from '../core/keyBindings';
import { SPLIT_PREF_LABELS, SPLIT_PREF_ORDER, getSplitPref, setSplitPref, type SplitPref } from '../core/SplitScreen';
import { generateRoomName, type AnnounceValidation, type PublicRoom } from './lobbyAnnounce';
import { t as tr } from '../i18n';
import { playerTag, variantName } from '../i18n/names';
import { playerName, roomName, wireText } from '../i18n/wire';

/** Ce que l'écran en ligne utilise en plus de la session (menus du jeu). */
export interface OnlineGameApi extends NetGameApi, PauseHost {
  /** Du nouveau dans le salon : l'écran en veille se rallume. */
  stir(): void;
  /** Affiche un écran des menus solo (null = aucun). */
  showMenu(screen: 'title' | 'party' | null): void;
  /** Appelé par le jeu quand le joueur quitte une course en ligne (tableau final, pause → menu). */
  onNetLeave: (() => void) | null;
  /** Hôte : « Relancer une course » depuis le tableau final. */
  onNetRelaunch: (() => void) | null;
  /** « Regarder la course » du classement provisoire. */
  onNetWatch: (() => void) | null;
  /** Kart suivi par la caméra (null = classement). */
  watchRacer(id: number | null): void;
  /** Un pas de jeu quand l'onglet de l'hôte est masqué. */
  backgroundFrame(): void;
  setPaused(v: boolean): void;
  /** Pause ou reprise demandée sur ce poste (Échap, « Reprendre »). */
  onNetPause: ((want: boolean) => void) | null;
  /** Actions de menu (manette) quand le salon est ouvert. */
  menuDelegate?: ((a: MenuAction) => boolean) | null;
}

const LAG_KEYS = { device: 'net.lagDevice', host: 'net.lagHost', network: 'net.lagNetwork' } as const;

/** Montré avant la première course : les mêmes lignes, avec des valeurs d'exemple. */
const EXAMPLE_REPORT = {
  game: '0123456789abcdef',
  role: 'guest',
  mode: 'race',
  cc: '150cc',
  variant: 'normal',
  cause: 'ok',
  track: 'paris',
  humans: 2,
  bots: 6,
  seconds: 184,
  directPct: 100,
  turnPct: 0,
  relayPct: 0,
  badNetworkS: 1,
  badDeviceS: 0,
  badHostS: 0,
  latencyMs: 24,
  latencyMaxMs: 61,
  silenceMs: 96,
  stalls: 0,
  fps: 60,
  longestFrameMs: 34,
  jitterMs: 6,
  jitterMaxMs: 21,
  fixesPerMin: 2.5,
  jumps: 0,
} satisfies Omit<NetReport, 'v' | 'version' | 'device' | 'browser'>;

/** Textes du choix « 1 ou 2 joueurs sur ce poste » (regroupés pour la traduction). */
const DUO_TEXT = {
  title: tr('net.duoTitle'),
  one: tr('ui.onePlayer'),
  oneHelp: tr('net.oneHelp'),
  two: tr('net.duo'),
  twoHelp: tr('net.duoHelp'),
  chosen: tr('net.chosen'),
  name: tr('net.duoName'),
  screen: tr('net.screen'),
  pilot: tr('net.duoDriver'),
  keys1: tr('net.keys1'),
  keys2: tr('net.keys2'),
  drift: tr('net.kDrift'),
  item: tr('net.kItem'),
  signature: tr('net.kSig'),
  pads: tr('net.pads'),
} as const;

/** Textes du changement de pseudo dans le salon (regroupés pour la traduction). */
const RENAME_TEXT = {
  edit: [tr('net.rename'), tr('net.rename2')],
  field: [tr('net.yourName'), tr('net.duoName')],
  ok: tr('net.nameOk'),
  placeholder: tr('net.nameHint'),
} as const;

/** Contenu d'une ligne de la liste des joueurs. */
interface RowParts {
  /** Pastille « hôte », gardée en Coalitions sur un écran bas. */
  host: boolean;
  swatch: string;
  color: string;
  name: string;
  ready: string;
  pingCls: string;
  ping: string;
}

/**
 * Ligne d'un joueur de CE poste : gardée d'un rendu à l'autre (l'état du salon arrive chaque seconde), pour ne perdre
 * ni la saisie en cours, ni le focus.
 */
interface OwnRow {
  li: HTMLLIElement;
  swatch: HTMLElement;
  name: HTMLElement;
  ready: HTMLElement;
  ping: HTMLElement;
  input: HTMLInputElement;
  btn: HTMLButtonElement;
}

/** « ↑ ← ↓ → · drift X · objet Y · signature Z », touches réellement attribuées. */
function keysText(b: KeyBindings): string {
  const k = (c: readonly string[]): string => `<kbd>${esc(keyLabel(c[0]))}</kbd>`;
  return `${k(b.up)}${k(b.left)}${k(b.down)}${k(b.right)} · ${DUO_TEXT.drift} ${k(b.drift)} · ${DUO_TEXT.item} ${k(b.item)} · ${DUO_TEXT.signature} ${k(b.signature)}`;
}

/** Page rechargée : message du salon quand le kart n'est pas rendu. */
const RESUMED_TEXT: Record<Exclude<ResumedAs, 'race'>, string> = { late: tr('net.back.late'), done: tr('net.back.done'), lobby: tr('net.back.lobby') };
const LEAVE_CONFIRM = tr('net.leaveSure');
const NAME_KEY = 'elysee-kart.net.name';
const CHAR_KEY = 'elysee-kart.net.char';
/** J2 d'un poste à 2 joueurs : pseudo et pilote préférés. */
const NAME2_KEY = 'elysee-kart.net.name2';
const CHAR2_KEY = 'elysee-kart.net.char2';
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
  // Le relâchement (`keyup`) doit atteindre le jeu : sinon la touche qui a ouvert le panneau reste « enfoncée » et l'appui suivant est ignoré.
  e.addEventListener('keydown', (ev) => ev.stopPropagation());
}

export class LobbyUI {
  readonly root: HTMLElement;
  session: NetSession | null = null;
  private readonly home: HTMLElement;
  private readonly room: HTMLElement;
  /** Page rechargée : « Reprendre la partie ? », recherche de l'hôte, ou échec. */
  private readonly resumeBox: HTMLElement;
  private readonly resumeTitle: HTMLElement;
  private readonly resumeText: HTMLElement;
  private readonly resumeWho: HTMLElement;
  private readonly resumeYes: HTMLButtonElement;
  private readonly resumeNo: HTMLButtonElement;
  private resumeMemo: ResumeMemo | null = null;
  private readonly status: HTMLElement;
  private readonly nameInput: HTMLInputElement;
  private readonly codeInput: HTMLInputElement;
  private readonly roomCode: HTMLElement;
  private readonly roomLink: HTMLElement;
  private readonly playersList: HTMLElement;
  /** Mes lignes de la liste (J1, J2), avec leur crayon et leur champ de pseudo. */
  private readonly ownRows: readonly OwnRow[];
  /** Pseudo en cours de saisie : 0 = J1, 1 = J2, -1 = aucun. */
  private editing = -1;
  /** Choix du pilote de J1 et de J2 (même grille que l'écran « Choisis ton pilote »). */
  private readonly pickers: DriverPicker[] = [];
  private readonly settingsSet: HTMLFieldSetElement;
  private readonly trackSel: HTMLSelectElement;
  private readonly variantSel: ChoiceRow;
  private readonly lapsSel: ChoiceRow;
  private readonly diffSel: ChoiceRow;
  private readonly botsChk: HTMLInputElement;
  /** Places prises / places du salon. */
  private readonly seatCounter: HTMLElement;
  private readonly modeSel: ChoiceRow;
  private readonly grid: HTMLElement;
  /** Coalitions : choix du camp de J1 et de J2, avec le bouton de chaque choix. */
  private readonly teamRows: { root: HTMLElement; label: HTMLElement; buttons: Map<TeamChoice, HTMLButtonElement> }[] = [];
  /** Message de l'hôte (camp complet, pilote remplacé…), en tête du salon pendant quelques secondes. */
  private readonly notice: HTMLElement;
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly emoteButtons: HTMLButtonElement[] = [];
  private readonly emoteFab: HTMLButtonElement;
  private readonly emoteWheel: HTMLElement;
  private readonly wheelButtons: HTMLButtonElement[] = [];
  private emoteLabelChar = '';
  private showOthers: boolean;
  private readonly launchBtn: HTMLButtonElement;
  private readonly soloBtn: HTMLButtonElement;
  private readonly leaveBtn: HTMLButtonElement;
  private leaveConfirmTimer: ReturnType<typeof setTimeout> | null = null;
  private soloConfirmTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly raceWait: HTMLElement;
  private readonly topToast: HTMLElement;
  private topToastTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly roomStatus: HTMLElement;
  private readonly hostAdvice: HTMLElement;
  private readonly hudPing: HTMLElement;
  private readonly diagSummary: HTMLElement;
  private readonly diagLog: HTMLElement;
  /** Bilan réseau de la dernière course (replié). */
  private readonly reportBox: HTMLElement;
  private readonly reportSum: HTMLElement;
  private readonly reportText: HTMLElement;
  /** Bilan technique envoyé avec l'accord du joueur ; `reportAsk` null : pas d'envoi possible ici, rien n'est demandé. */
  private readonly sender: ReportSender;
  private readonly reportAsk: ReportBox | null;
  private readonly homeDiag: HTMLElement;
  private diagTimer: ReturnType<typeof setInterval> | null = null;
  private readonly publicChk: HTMLInputElement;
  private readonly publicList: HTMLElement;
  private readonly publicStatus: HTMLElement;
  private directory: LobbyDirectory | null = null;
  private stopWatch: (() => void) | null = null;
  private publicRooms: PublicRoom[] = [];
  /** « 👥 2 joueurs sur ce poste » : interrupteur, pseudo et pilote du J2, disposition de l'écran partagé. */
  private readonly duoRow: HTMLElement;
  private readonly oneCard: HTMLButtonElement;
  private readonly duoCard: HTMLButtonElement;
  private readonly duoKeys: HTMLElement;
  /** Emplacement des cartes dans le salon. */
  private readonly duoSlot: HTMLElement;
  /** Choix du poste (gardé de l'accueil au salon, puis réglé sur l'état de l'hôte). */
  private duoWanted = false;
  private readonly duoBox: HTMLElement;
  private readonly duoName: HTMLInputElement;
  private readonly duoLayout: HTMLSelectElement;
  /** Poste tactile : pas de 2 joueurs sur le même écran. */
  private readonly touch: boolean;
  private readonly finish: FinishUI;
  private readonly pauseUi: PauseUI;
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
    this.emoteFab.setAttribute('aria-label', tr('net.emotes'));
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
    screenBar(this.root, this.home, el('h2', '', this.home, tr('title.online')), () => this.close());
    el('p', 'net-sub', this.home, tr('net.intro'));
    // ── 1 ou 2 joueurs sur ce poste : en tête de l'accueil, puis du salon (même élément déplacé) ; masqué sur mobile ──
    this.touch = shouldUseMobile();
    this.duoRow = el('div', `net-duo${this.touch ? ' hidden' : ''}`, this.home);
    this.duoRow.dataset.testid = 'net-duo-row';
    const cards = el('div', 'net-seat-cards', this.duoRow);
    cards.setAttribute('role', 'radiogroup');
    cards.setAttribute('aria-label', DUO_TEXT.title);
    const card = (icon: string, title: string, help: string, two: boolean): HTMLButtonElement => {
      const c = el('button', 'net-seat-card', cards, `<span class="net-seat-icon">${icon}</span><span class="net-seat-text"><b>${title}</b><small>${help}</small></span><span class="net-seat-mark">✓ ${DUO_TEXT.chosen}</span>`);
      c.type = 'button';
      c.setAttribute('role', 'radio');
      c.addEventListener('click', () => this.chooseSeats(two));
      c.addEventListener('keydown', (e) => {
        if (!e.key.startsWith('Arrow')) return;
        e.preventDefault();
        const to = two ? this.oneCard : this.duoCard;
        to.focus();
        to.click();
      });
      return c;
    };
    this.oneCard = card('👤', DUO_TEXT.one, DUO_TEXT.oneHelp, false);
    this.oneCard.dataset.testid = 'net-solo';
    this.duoCard = card('👥', DUO_TEXT.two, DUO_TEXT.twoHelp, true);
    this.duoCard.dataset.testid = 'net-duo';
    this.duoBox = el('div', 'net-duo-box hidden', this.duoRow);
    this.duoBox.dataset.testid = 'net-duo-box';
    const fields = el('div', 'net-duo-fields', this.duoBox);
    const n2 = el('label', '', fields, DUO_TEXT.name);
    this.duoName = el('input', '', n2);
    this.duoName.type = 'text';
    this.duoName.maxLength = NET_NAME_MAX;
    this.duoName.placeholder = playerTag(1);
    this.duoName.dataset.testid = 'net-duo-name';
    this.duoName.value = load(NAME2_KEY, '');
    const l2 = el('label', '', fields, DUO_TEXT.screen);
    this.duoLayout = el('select', '', l2);
    this.duoLayout.dataset.testid = 'net-duo-layout';
    for (const p of SPLIT_PREF_ORDER) el('option', '', this.duoLayout, esc(SPLIT_PREF_LABELS[p])).setAttribute('value', p);
    this.duoLayout.value = getSplitPref();
    this.duoLayout.addEventListener('change', () => setSplitPref(this.duoLayout.value as SplitPref));
    const pilots = el('div', 'net-duo-pilots', this.duoBox);
    const duoHead = el('div', 'net-pilot-head', pilots);
    el('span', 'net-duo-label', duoHead, DUO_TEXT.pilot);
    this.teamRows[1] = this.makeTeamRow(duoHead, 1);
    this.makePicker(pilots, 1);
    this.duoKeys = el('p', 'net-duo-keys', this.duoBox);
    this.duoKeys.dataset.testid = 'net-duo-keys';
    onKeysChange(() => this.renderKeys());
    this.renderKeys();
    this.duoName.addEventListener('change', () => {
      if (hasBadWord(this.duoName.value)) {
        this.duoName.value = '';
        this.showTopToast(tr('net.nameBad'));
      }
      save(NAME2_KEY, this.duoName.value.trim());
      this.session?.setName(this.duoName.value, 1);
    });
    const nameRow = el('div', 'net-row net-name-row', this.home, `<label for="net-name">${tr('net.name')}</label>`);
    this.nameInput = el('input', '', nameRow);
    this.nameInput.type = 'text';
    this.nameInput.id = 'net-name';
    this.nameInput.maxLength = NET_NAME_MAX;
    this.nameInput.value = load(NAME_KEY, '');
    this.nameInput.placeholder = tr('net.nameHint');
    this.nameInput.dataset.testid = 'net-name';
    this.nameInput.addEventListener('change', () => save(NAME_KEY, hasBadWord(this.nameInput.value) ? '' : this.nameInput.value.trim()));
    const createRow = el('div', 'net-row', this.home);
    const createBtn = el('button', 'net-btn primary', createRow, tr('net.create'));
    createBtn.dataset.testid = 'net-create';
    createBtn.addEventListener('click', () => void this.create());
    const pubLabel = el('label', 'net-public-chk', createRow);
    this.publicChk = el('input', '', pubLabel);
    this.publicChk.type = 'checkbox';
    this.publicChk.checked = load(PUBLIC_KEY, '1') === '1';
    this.publicChk.dataset.testid = 'net-public';
    pubLabel.append(` ${tr('net.public')}`);
    this.publicChk.addEventListener('change', () => save(PUBLIC_KEY, this.publicChk.checked ? '1' : '0'));
    const joinRow = el('div', 'net-row', this.home);
    this.codeInput = el('input', 'net-code-input', joinRow);
    this.codeInput.type = 'text';
    this.codeInput.maxLength = 5;
    this.codeInput.placeholder = 'CODE';
    this.codeInput.autocapitalize = 'characters';
    this.codeInput.dataset.testid = 'net-code-input';
    const joinBtn = el('button', 'net-btn', joinRow, tr('net.join'));
    joinBtn.dataset.testid = 'net-join';
    joinBtn.addEventListener('click', () => void this.join(this.codeInput.value));
    this.codeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') void this.join(this.codeInput.value);
    });
    attachCodePad(this.root, this.codeInput, (code) => void this.join(code)); // mobile : pavé intégré, sans clavier système
    // Liste publique des salons (annonces Nostr, sans serveur)
    const pub = el('div', 'net-public', this.home);
    el('b', '', pub, tr('net.publicRooms'));
    this.publicStatus = el('span', 'net-public-status', pub);
    this.publicStatus.dataset.testid = 'net-public-status';
    this.publicList = el('ul', 'net-public-list', pub);
    this.publicList.dataset.testid = 'net-public-list';
    // Réseau (TURN optionnel)
    const ice = loadIceSettings();
    const adv = el('details', 'net-adv', this.home, `<summary>${tr('net.advanced')}</summary>`);
    el('p', 'net-tip', adv, tr('net.advancedText'));
    const turnRow = el('div', 'net-row', adv);
    const turnUrl = el('input', '', turnRow);
    turnUrl.type = 'text';
    turnUrl.placeholder = tr('net.turnUrl');
    turnUrl.value = ice.turnUrl;
    const turnUser = el('input', '', turnRow);
    turnUser.type = 'text';
    turnUser.placeholder = tr('net.turnUser');
    turnUser.value = ice.turnUser;
    const turnPass = el('input', '', turnRow);
    turnPass.type = 'password';
    turnPass.placeholder = tr('net.turnPass');
    turnPass.value = ice.turnCredential;
    const saveIce = (): void => saveIceSettings({ turnUrl: turnUrl.value, turnUser: turnUser.value, turnCredential: turnPass.value });
    for (const i of [turnUrl, turnUser, turnPass]) i.addEventListener('change', saveIce);
    this.status = el('p', 'net-status', this.home);
    this.status.dataset.testid = 'net-status';
    this.homeDiag = el('pre', 'net-diag-log hidden', this.home);
    this.homeDiag.dataset.testid = 'net-home-diag';

    // ── Reprise après un rechargement de la page ──
    this.resumeBox = el('div', 'net-box net-resume hidden', this.root);
    this.resumeBox.dataset.testid = 'net-resume';
    this.resumeBox.setAttribute('role', 'dialog');
    this.resumeTitle = el('h2', '', this.resumeBox);
    this.resumeTitle.id = 'net-resume-title';
    this.resumeBox.setAttribute('aria-labelledby', this.resumeTitle.id);
    this.resumeText = el('p', 'net-resume-text', this.resumeBox);
    this.resumeText.dataset.testid = 'net-resume-text';
    this.resumeText.setAttribute('role', 'status');
    this.resumeWho = el('p', 'net-resume-who', this.resumeBox);
    const choice = el('div', 'net-row', this.resumeBox);
    this.resumeYes = el('button', 'net-btn primary', choice, tr('net.back.yes'));
    this.resumeYes.dataset.testid = 'net-resume-yes';
    this.resumeYes.addEventListener('click', () => void this.resume());
    this.resumeNo = el('button', 'net-btn ghost', choice);
    this.resumeNo.dataset.testid = 'net-resume-no';
    this.resumeNo.addEventListener('click', () => this.declineResume());
    this.resumeBox.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.declineResume();
      else if (e.key.startsWith('Arrow') && !this.resumeYes.classList.contains('hidden')) (document.activeElement === this.resumeYes ? this.resumeNo : this.resumeYes).focus();
      else return;
      e.preventDefault();
    });

    // ── Salon ──
    this.room = el('div', 'net-box net-room hidden', this.root);
    this.leaveBtn = screenBar(this.root, this.room, el('h2', '', this.room, tr('net.lobby')), () => this.leaveClick());
    this.leaveBtn.dataset.testid = 'net-leave';
    this.notice = el('p', 'net-notice hidden', this.room);
    this.notice.dataset.testid = 'net-notice';
    this.notice.setAttribute('role', 'status');
    const codeRow = el('div', 'net-row net-code-row', this.room);
    this.roomCode = el('div', 'net-code', codeRow);
    this.roomCode.dataset.testid = 'net-room-code';
    const copy = el('button', 'net-btn', codeRow, tr('net.copyLink'));
    copy.addEventListener('click', () => void this.copyLink());
    this.roomLink = el('div', 'net-link', this.room);
    this.duoSlot = el('div', 'net-duo-slot', this.room);
    // Invité arrivé pendant une course : bandeau explicite.
    this.raceWait = el('p', 'net-race-wait hidden', this.room);
    this.raceWait.dataset.testid = 'net-race-wait';
    const askSlot = el('div', 'net-ask-slot hidden', this.room);
    const grid = (this.grid = el('div', 'net-grid2', this.room));
    const left = el('div', 'net-col', grid);
    const present = el('b', 'net-present', left, `${tr('net.present')} `);
    this.seatCounter = el('span', 'net-seats', present);
    this.seatCounter.dataset.testid = 'net-seats';
    this.playersList = el('ul', 'net-players', left);
    this.playersList.dataset.testid = 'net-players';
    this.ownRows = [this.makeOwnRow(0), this.makeOwnRow(1)];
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
    showLabel.append(` ${tr('net.showEmotes')}`);
    showChk.addEventListener('change', () => {
      this.showOthers = showChk.checked;
      save(EMOTES_KEY, this.showOthers ? '1' : '0');
      if (this.session) this.session.showOthersEmotes = this.showOthers;
    });
    el('p', 'net-tip', left, tr('net.emoteTip'));
    const right = el('div', 'net-col net-settings', grid);
    el('b', '', right, tr('net.settings'));
    this.settingsSet = el('fieldset', '', right);
    this.modeSel = new ChoiceRow(this.settingsSet, TEAM_LOBBY_TEXTS.mode, 'net-mode');
    this.modeSel.setOptions((['race', 'teams'] as const).map((m) => ({ value: m, text: TEAM_LOBBY_TEXTS[m] })));
    this.modeSel.addEventListener('change', () => {
      this.session?.setSettings({ mode: this.modeSel.value as NetMode });
      this.modeSel.value = this.session?.state.settings.mode ?? 'race'; // refusé (plus de 8 joueurs) : le bouton revient
    });
    this.lapsSel = new ChoiceRow(this.settingsSet, tr('net.laps'), 'net-laps');
    this.lapsSel.setOptions(LAP_OPTIONS.map((n) => ({ value: String(n), text: String(n) })));
    const lt = el('label', '', this.settingsSet, tr('net.track'));
    this.trackSel = el('select', '', lt);
    this.trackSel.dataset.testid = 'net-track';
    for (const t of tracks.filter((x) => x.available)) el('option', '', this.trackSel, esc(`${t.city} — ${t.name}`)).setAttribute('value', t.id);
    this.variantSel = new ChoiceRow(this.settingsSet, tr('ui.variant'), 'net-variant');
    // Avant `onSettings` : changer de ville repart du circuit normal.
    this.trackSel.addEventListener('change', () => this.fillVariants(this.trackSel.value, 'normal'));
    this.diffSel = new ChoiceRow(this.settingsSet, tr('net.botDiff'), 'net-difficulty');
    this.diffSel.setOptions(DIFFICULTY_CHOICES.map((d) => ({ value: d.id, text: d.title, tag: d.tag })));
    const lb = el('label', '', this.settingsSet, 'Bots');
    this.botsChk = el('input', '', lb);
    this.botsChk.type = 'checkbox';
    this.botsChk.checked = true;
    this.botsChk.dataset.testid = 'net-bots-chk';
    const onSettings = (): void =>
      this.session?.setSettings({
        trackId: variantTrackId(this.trackSel.value, this.variantSel.value),
        laps: Number(this.lapsSel.value),
        difficulty: this.diffSel.value as Difficulty,
        ...(this.botsChk.disabled ? {} : { bots: this.botsChk.checked }), // Coalitions : bots imposés, le choix de l'hôte est gardé
      });
    for (const s of [this.trackSel, this.variantSel, this.lapsSel, this.diffSel, this.botsChk]) s.addEventListener('change', onSettings);
    const pilot = el('div', 'net-pilot', this.room);
    const pilotHead = el('div', 'net-pilot-head', pilot);
    el('b', '', pilotHead, tr('net.yourDriver'));
    this.teamRows[0] = this.makeTeamRow(pilotHead, 0);
    this.makePicker(pilot, 0);
    const actions = el('div', 'net-row net-actions', this.room);
    this.launchBtn = el('button', 'net-btn primary', actions, tr('net.open'));
    this.launchBtn.dataset.testid = 'net-launch';
    this.launchBtn.addEventListener('click', () => {
      const s = this.session;
      // Hôte seul : ce bouton n'ouvre rien (« Attendre des joueurs… ») — le solo passe par le bouton secondaire.
      if (s && s.state.players.length > 1) s.launch();
    });
    // Hôte seul : lancer contre les bots, avec confirmation (2e clic dans les 4 s).
    this.soloBtn = el('button', 'net-btn ghost hidden', actions, tr('net.solo'));
    this.soloBtn.dataset.testid = 'net-launch-solo';
    this.soloBtn.addEventListener('click', () => this.soloClick());
    this.roomStatus = el('p', 'net-status', this.room);
    this.roomStatus.dataset.testid = 'net-room-status';
    this.hostAdvice = el('p', 'net-host-advice hidden', this.room);
    this.hostAdvice.dataset.testid = 'net-host-advice';
    el('p', 'net-tip', this.room, tr('net.hostTip'));
    // Diagnostic réseau (relais N/M, pair détecté, canal ouvert, ping) + journal.
    const diag = el('details', 'net-diag', this.room);
    diag.dataset.testid = 'net-diag';
    const sum = el('summary', '', diag);
    this.diagSummary = el('span', '', sum);
    this.diagSummary.dataset.testid = 'net-diag-summary';
    this.diagLog = el('pre', 'net-diag-log', diag);

    this.reportBox = el('details', 'net-diag hidden', this.room);
    this.reportBox.dataset.testid = 'net-report';
    this.reportSum = el('summary', '', this.reportBox);
    this.reportText = el('pre', 'net-diag-log', this.reportBox);
    const copyReport = el('button', 'net-btn', this.reportBox, tr('net.report.copy'));
    copyReport.dataset.testid = 'net-report-copy';
    copyReport.addEventListener('click', () => {
      const r = this.session?.report;
      if (!r) return;
      void navigator.clipboard.writeText(r.text()).then(
        () => (copyReport.textContent = tr('net.report.copied')),
        () => getSelection()?.selectAllChildren(this.reportText), // presse-papiers refusé : le texte est prêt à copier
      );
      setTimeout(() => (copyReport.textContent = tr('net.report.copy')), 2000);
    });

    const relays = reportRelays({ search: location.search, hostname: location.hostname, automated: navigator.webdriver === true, version: GAME_VERSION });
    this.sender = new ReportSender(relays, tracks.map((t) => t.id), () => !!game.race && !game.race.demo && game.race.phase !== 'finished');
    this.reportAsk = this.sender.possible ? new ReportBox(askSlot, el('div', '', this.room)) : null;
    this.reportAsk?.show({ v: 1, ...this.reportPost(), ...EXAMPLE_REPORT }, true);

    this.renderSeats();
    this.finish = new FinishUI(parent, () => game.race, (id) => game.watchRacer(id));
    this.finish.held = () => !!this.session?.pause;
    this.pauseUi = new PauseUI(parent, game, () => this.session?.pause ?? null);
    game.onNetPause = (want) => this.askPause(want);
    startBackgroundTicker(() => game.backgroundFrame());
    game.menuDelegate = (a) => this.finish.nav(a) || this.nav(a);
    // L'hôte fait tourner la course des autres : il ne la coupe jamais sans confirmation.
    const guarded = (then: () => void): void => {
      const s = this.session;
      if (!s?.isHost || s.othersRacing === 0) return then();
      this.finish.confirmEnd(s.othersRacing, () => {
        game.setPaused(false);
        s.endForAll();
      });
    };
    game.onNetLeave = () => guarded(() => this.backToRoom());
    game.onNetRelaunch = () => guarded(() => this.session?.isHost && this.session.relaunch());
    game.onNetWatch = () => {
      const s = this.session;
      if (s?.driver) this.finish.watch(s.driver.localCount);
    };
  }

  /** Ce que le bilan dit de ce poste. */
  private reportPost(): Pick<ReportHead, 'version' | 'device' | 'browser'> {
    return { version: GAME_VERSION, device: shouldUseMobile() ? 'phone' : 'computer', browser: browserFamily(navigator.userAgent) };
  }

  private raceOver(r: RaceOver): void {
    const report = this.reportAsk && buildReport({ ...this.reportPost(), ...r.head }, r.measures, new Set(this.tracks.map((t) => t.id)));
    if (!report) return;
    this.reportAsk?.show(report, false);
    this.sender.add(report);
  }

  /** Échap ou « Reprendre » en course : la session décide, le menu s'ouvre tout de suite. */
  private askPause(want: boolean): void {
    const s = this.session;
    if (!s) return this.game.setPaused(want);
    const p = s.pause;
    if (p?.goAt) return; // 3-2-1 : trop tard pour une pause
    if (want && !p) this.pauseUi.asking();
    if (!want && !p) this.game.netPauseMenu(null);
    s.askPause(want);
  }

  /** Choix « 1 joueur » / « 2 joueurs sur ce poste » (accueil ou salon). */
  private chooseSeats(two: boolean): void {
    if (this.touch || this.duoCard.disabled || two === this.duoWanted) return;
    this.duoWanted = two;
    this.renderSeats();
    this.session?.setDuo(two, this.duoName.value, load(CHAR2_KEY, ''));
  }

  /** Les cartes suivent l'écran affiché (accueil ou salon), toujours avant les actions. */
  private placeSeats(): void {
    if (this.session) this.duoSlot.appendChild(this.duoRow);
    else {
      this.home.insertBefore(this.duoRow, this.nameInput.parentElement);
      this.oneCard.disabled = this.duoCard.disabled = false;
      // Accueil : aucun mode choisi, donc aucun camp.
      this.pickers.forEach((p) => p.setTeams(false));
      this.teamRows.forEach((_, i) => this.renderTeamRow(i, null, []));
      this.notice.classList.add('hidden');
    }
    this.renderSeats();
  }

  private renderSeats(): void {
    for (const [c, on] of [[this.oneCard, !this.duoWanted], [this.duoCard, this.duoWanted]] as const) {
      c.classList.toggle('on', on);
      c.setAttribute('aria-checked', String(on));
      c.tabIndex = on ? 0 : -1;
    }
    this.duoBox.classList.toggle('hidden', !this.duoWanted);
    // Portraits et colonnes à la première apparition seulement : `render` passe ici à chaque message de l'hôte.
    if (this.duoWanted && this.open && !this.pickers[1].shown) this.pickers[1].open();
    if (this.session && this.open && !this.pickers[0].shown) this.pickers[0].open();
    if (this.session) return;
    // Accueil : pas encore d'hôte pour arbitrer, on montre les préférences du poste.
    const want = firstFreeCharacter(load(CHAR2_KEY, ''), new Set([load(CHAR_KEY, 'philippe')]));
    const first = load(CHAR_KEY, 'philippe');
    this.pickers[1].setMine(want);
    this.pickers[1].setTaken((c) => (c.id === first ? playerTag(0) : null));
    this.showMine(1, want);
  }

  private renderKeys(): void {
    this.duoKeys.innerHTML = `<span><b>${DUO_TEXT.keys1}</b> ${keysText(bindingsFor('p1'))}</span><span><b>${DUO_TEXT.keys2}</b> ${keysText(bindingsFor('p2'))}</span><span>${DUO_TEXT.pads}</span>`;
  }

  /** Manette (ou clavier sans élément actif) : déplace le focus vers le contrôle le plus proche dans la direction. */
  nav(a: MenuAction): boolean {
    if (!this.open) return false;
    this.root.classList.add('pad');
    if (a === 'back' && this.resumeOpen) {
      this.declineResume();
      return true;
    }
    const list = [...this.root.querySelectorAll<HTMLElement>('button, input, select, summary')].filter((e) => e.offsetParent !== null && !(e as HTMLButtonElement).disabled && !e.matches('fieldset:disabled *'));
    const cur = document.activeElement as HTMLElement | null;
    if (!cur || !list.includes(cur)) {
      if (a === 'back' && !this.session) {
        this.close(); // rien n'a encore le focus : « retour » doit agir dès le premier appui
        return true;
      }
      (list.find((e) => e.classList.contains('net-seat-card') && e.classList.contains('on')) ?? list.find((e) => !e.classList.contains('ek-back')) ?? list[0])?.focus();
      return true;
    }
    if (this.editing >= 0 && cur === this.ownRows[this.editing].input && (a === 'back' || a === 'confirm')) {
      this.endEdit(a === 'confirm', true);
      return true;
    }
    if (a === 'back') {
      if (!this.session) this.close();
      return true;
    }
    if (a === 'confirm') {
      if (cur instanceof HTMLSelectElement) this.stepSelect(cur, 1);
      else cur.click();
      return true;
    }
    if (cur instanceof HTMLSelectElement && (a === 'left' || a === 'right')) {
      this.stepSelect(cur, a === 'left' ? -1 : 1);
      return true;
    }
    const c = cur.getBoundingClientRect();
    let best: HTMLElement | null = null;
    let score = Infinity;
    for (const e of list) {
      if (e === cur) continue;
      const r = e.getBoundingClientRect();
      const dx = (r.left + r.right - c.left - c.right) / 2;
      const dy = (r.top + r.bottom - c.top - c.bottom) / 2;
      // Écart hors alignement : nul si les deux contrôles partagent une bande (même ligne / même colonne).
      const offX = Math.max(0, r.left - c.right, c.left - r.right);
      const offY = Math.max(0, r.top - c.bottom, c.top - r.bottom);
      const lateral = a === 'left' || a === 'right';
      const ahead = a === 'up' ? -dy : a === 'down' ? dy : a === 'left' ? -dx : dx;
      if (ahead < 6 || (lateral && offY > 0)) continue;
      const v = ahead + (lateral ? Math.abs(dy) : offX * 2 + Math.abs(dx) * 0.2);
      if (v < score) {
        score = v;
        best = e;
      }
    }
    best?.focus();
    best?.scrollIntoView({ block: 'nearest' });
    return true;
  }

  private stepSelect(s: HTMLSelectElement, d: number): void {
    s.selectedIndex = (s.selectedIndex + d + s.options.length) % s.options.length;
    s.dispatchEvent(new Event('change'));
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
    this.soloBtn.textContent = this.session?.me?.duo ? tr('net.soloDuo') : tr('net.solo');
    this.soloBtn.classList.remove('confirm');
  }

  private soloClick(): void {
    const s = this.session;
    if (!s || !s.isHost) return;
    if (!this.soloConfirmTimer) {
      this.soloBtn.textContent = tr('net.soloSure');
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

  /** Coalitions : « ‹ Gauche · Peu importe · Droite › » pour un pilote sans boussole, sinon le camp de son pilote. */
  private makeTeamRow(parent: HTMLElement, local: number): LobbyUI['teamRows'][number] {
    const root = el('div', 'net-team-row hidden', parent);
    root.dataset.testid = local === 1 ? 'net-team-row2' : 'net-team-row';
    root.setAttribute('role', 'group');
    root.setAttribute('aria-label', TEAM_LOBBY_TEXTS.camp[local]);
    const label = el('span', '', root);
    const buttons = new Map<TeamChoice, HTMLButtonElement>();
    for (const t of TEAM_CHOICES) {
      const b = el('button', `team-btn ${t}`, root);
      b.type = 'button';
      b.dataset.team = t;
      b.addEventListener('click', () => this.session?.chooseTeam(t, local));
      buttons.set(t, b);
    }
    return { root, label, buttons };
  }

  private renderTeamRow(local: number, place: TeamPlace | null | undefined, places: readonly TeamPlace[]): void {
    const r = this.teamRows[local];
    const c = place ? CHARACTERS.find((x) => x.id === place.char) : undefined;
    r.root.classList.toggle('hidden', !c);
    if (!c || !place) return;
    const camp = campOf(c);
    const free = camp === 'sans-boussole';
    r.label.innerHTML = free ? TEAM_LOBBY_TEXTS.camp[local] : TEAM_TEXTS.campOf(`${teamChip(camp)} ${TEAM_NAMES[camp]}`);
    const mine = placeTeam(place);
    for (const [t, b] of r.buttons) {
      b.classList.toggle('hidden', !free);
      const full = t !== 'auto' && campFull(places, t, place);
      const text = t === 'auto' ? TEAM_TEXTS.auto : full ? TEAM_LOBBY_TEXTS.full : TEAM_SIDES[t];
      if (b.textContent !== text) b.textContent = text;
      b.disabled = full || !!this.session?.state.inRace;
      b.title = full ? `${TEAM_NAMES[t as TeamId]} — ${TEAM_LOBBY_TEXTS.fullTitle}` : '';
      b.classList.toggle('selected', t === mine);
      b.setAttribute('aria-pressed', String(t === mine));
    }
  }

  private showNotice(text: string): void {
    this.notice.textContent = wireText(text);
    this.notice.classList.remove('hidden');
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => this.notice.classList.add('hidden'), 8000);
  }

  /** Grille + fiche d'une place de ce poste. Ici le choix est immédiat : la carte validée est aussitôt « à moi ». */
  private makePicker(parent: HTMLElement, local: number): void {
    const wrap = el('div', `net-chars${local === 1 ? ' net-chars2' : ''}`, parent);
    wrap.dataset.testid = local === 1 ? 'net-chars2' : 'net-chars';
    const picker = new DriverPicker(wrap, {
      tag: 'button',
      cardClass: local === 1 ? 'net-char2' : 'net-char',
      // Au doigt, en paysage : la grille occupe la moitié droite du salon (net.css).
      player: local === 1 ? 1 : 0,
      columns: (n, az) => (window.innerHeight <= 500 && document.documentElement.classList.contains('mk-mobile') ? (window.innerWidth < 760 ? 4 : 6) : window.innerWidth < 760 ? 7 : wideColumns(n, az ? 4 : window.innerWidth < 1000 ? 3 : 2)),
      onSelect: (i) => this.view(local, i),
      onPick: (i) => this.pickDriver(local, i),
    });
    const sheet = el('div', 'net-sheet', wrap);
    const detail = el('div', 'net-detail', sheet);
    const pick = el('button', 'net-btn primary net-pick', sheet, tr('menu.pick'));
    pick.type = 'button';
    pick.addEventListener('click', () => this.pickDriver(local, this.viewed[local]));
    this.pickers[local] = picker;
    this.sheets[local] = { detail, pick };
    wrap.addEventListener('mouseleave', () => {
      if (picker.shows(this.mineAt[local])) this.view(local, this.mineAt[local]); // sinon l'onglet consulté se refermerait
    });
    picker.setDrivers(CHARACTERS);
  }

  /** Fiche et bouton « Choisir » de chaque grille ; pilote montré et pilote retenu (indices). */
  private readonly sheets: { detail: HTMLElement; pick: HTMLButtonElement }[] = [];
  private readonly viewed: number[] = [-1, -1];
  private readonly mineAt: number[] = [-1, -1];

  /** Montre la fiche d'un pilote (survol, focus, 1er appui, « Au hasard »). */
  private view(local: number, i: number): void {
    const p = this.pickers[local];
    const c = p?.list[i];
    if (!c) return;
    p.select(i);
    const s = this.sheets[local];
    if (this.viewed[local] !== i) s.detail.innerHTML = driverSheetHtml(c);
    this.viewed[local] = i;
    s.pick.disabled = i === this.mineAt[local] || !p.available(i);
  }

  /** Le pilote retenu a changé (réponse de l'hôte, préférence) : la fiche le montre. */
  private showMine(local: number, id: string | undefined): void {
    const i = this.pickers[local].list.findIndex((c) => c.id === id);
    const changed = i !== this.mineAt[local];
    this.mineAt[local] = i;
    if (changed || this.viewed[local] < 0) this.view(local, i);
    else this.view(local, this.viewed[local]); // le pilote montré vient peut-être d'être pris
  }

  private pickDriver(local: number, i: number): void {
    const p = this.pickers[local];
    if (!p.available(i)) {
      p.shake(i);
      return;
    }
    const id = p.list[i].id;
    save(local === 1 ? CHAR2_KEY : CHAR_KEY, id);
    if (this.session) this.session.pick(id, local);
    else this.renderSeats();
  }

  /** Tests : autre liste de pilotes à l'écran (28 cartes). */
  setRoster(base: readonly CharacterDef[]): void {
    this.pickers.forEach((p) => p.setDrivers(base));
    if (this.session) this.render(this.session.state);
    else this.renderSeats();
  }

  get open(): boolean {
    return !this.root.classList.contains('hidden');
  }

  /** Ouvre l'écran en ligne (depuis le titre ou un lien d'invitation). */
  show(): void {
    this.game.showMenu(null);
    this.root.classList.remove('hidden');
    const s = this.session;
    this.resumeBox.classList.add('hidden');
    this.home.classList.toggle('hidden', !!s);
    this.room.classList.toggle('hidden', !s);
    this.placeSeats();
    if (s) this.reportAsk?.enter();
    else {
      // Pseudo arrivé par une sauvegarde importée après la création du salon.
      this.nameInput.value ||= load(NAME_KEY, '');
      this.duoName.value ||= load(NAME2_KEY, '');
      this.startWatch();
    }
  }

  hide(): void {
    this.endEdit(false);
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
    this.publicStatus.textContent = rooms.length > 0 ? ` · ${tr('net.roomCount', { n: rooms.length })}` : st ? ` · ${wireText(st)}` : '';
    if (rooms.length === 0) {
      const li = el('li', 'net-public-empty', this.publicList);
      li.textContent = tr('net.noRoom');
      return;
    }
    for (const r of rooms) {
      const li = el('li', 'net-public-room', this.publicList);
      li.dataset.code = r.code;
      const track = this.tracks.find((t) => t.id === r.track);
      const host = CHARACTERS.find((c) => c.id === r.host);
      const name = el('span', 'net-pname', li);
      name.textContent = roomName(r.name);
      const small = el('small', '', name);
      small.textContent = tr('net.roomInfo', { track: track ? `${track.city} — ${track.name}` : r.track, host: host?.name ?? r.host });
      const count = el('span', 'net-public-count', li);
      const full = r.players >= r.max;
      const racing = r.state === 'racing';
      li.classList.toggle('racing', racing);
      count.textContent = racing ? tr('net.roomRacing', { p: r.players, max: r.max }) : `${r.players}/${r.max}`;
      const b = el('button', 'net-btn', li);
      b.textContent = tr('net.join');
      b.dataset.testid = 'net-public-join';
      b.disabled = full;
      b.addEventListener('click', () => void this.join(r.code));
    }
  }

  /** Menu retrouvé en quittant l'écran en ligne : celui d'où l'on vient (titre après un lien d'invitation). */
  returnTo: 'title' | 'party' = 'title';

  /**
   * « ← Retour » du salon : quitte la séance et revient à « En ligne ». L'hôte laisse sa place à un autre : s'il n'est pas
   * seul, un second appui dans les 4 s confirme.
   */
  private leaveClick(): void {
    const s = this.session;
    if (s?.isHost && s.state.players.length > 1 && !this.leaveConfirmTimer) {
      this.showNotice(LEAVE_CONFIRM);
      this.leaveConfirmTimer = setTimeout(() => (this.leaveConfirmTimer = null), 4000);
      return;
    }
    if (this.leaveConfirmTimer) clearTimeout(this.leaveConfirmTimer);
    this.leaveConfirmTimer = null;
    this.leave();
    this.setStatus('');
  }

  /** Retour au menu. */
  close(): void {
    this.leave();
    this.hide();
    this.game.showMenu(this.returnTo);
    this.returnTo = 'title';
  }

  private setStatus(t: string, error = false): void {
    this.status.textContent = wireText(t);
    this.status.classList.toggle('net-error', error);
  }

  /** Variantes de la ville choisie (nuit, grève, braderie, miroir…) ; ligne masquée s'il n'y en a pas. */
  private fillVariants(city: string, current: string): void {
    const list = this.tracks.find((t) => t.id === city)?.variants ?? [];
    if (this.variantSel.root.dataset.city !== city) {
      this.variantSel.root.dataset.city = city;
      this.variantSel.setOptions(list.map((v) => ({ value: v.id, text: variantName(v.id, v.label) })));
    }
    this.variantSel.root.classList.toggle('hidden', list.length < 2);
    this.variantSel.value = list.some((v) => v.id === current) ? current : 'normal';
  }

  private settingsFromUi(): LobbySettings {
    return {
      trackId: this.trackSel.value || this.tracks.find((t) => t.available)?.id || 'test',
      laps: Number(this.lapsSel.value) || 3,
      difficulty: (this.diffSel.value || '150cc') as Difficulty,
      bots: this.botsChk.checked,
      mode: 'race',
    };
  }

  async create(): Promise<void> {
    if (this.session) return;
    this.trackSel.value = randomTrackId(this.tracks);
    this.fillVariants(this.trackSel.value, 'normal');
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
      this.setStatus(tr('net.badCode'), true);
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

  /* ───────────── Reprise après un rechargement de la page ───────────── */

  private get resumeOpen(): boolean {
    return !this.resumeBox.classList.contains('hidden');
  }

  /** Au chargement de la page : un salon quitté à l'instant est en mémoire. Rien ne se passe sans l'accord du joueur. */
  offerResume(m: ResumeMemo): void {
    if (this.session) return;
    this.resumeMemo = m;
    this.showResume('ask');
  }

  private showResume(step: 'ask' | 'search' | 'race' | 'failed', why = ''): void {
    const m = this.resumeMemo;
    this.game.stir(); // un échec peut arriver écran en veille
    this.game.showMenu(null);
    this.root.classList.remove('hidden');
    this.home.classList.add('hidden');
    this.room.classList.add('hidden');
    this.resumeBox.classList.remove('hidden');
    this.resumeTitle.textContent = tr(step === 'ask' ? 'net.back.title' : step === 'failed' ? 'net.back.failed' : 'net.back.wait');
    this.resumeText.textContent =
      step === 'failed' ? wireText(why) : step === 'race' ? tr('net.back.loading') : tr(step === 'search' ? 'net.searching' : m?.racing ? 'net.back.race' : 'net.back.room', { code: m?.code ?? '' });
    const driver = (id: string): string => CHARACTERS.find((c) => c.id === id)?.name ?? '';
    this.resumeWho.textContent = m && step === 'ask' ? [{ name: m.name, char: m.char }, ...(m.duo ? [m.duo] : [])].map((p) => `${playerName(p.name)} · ${driver(p.char)}`).join('  +  ') : '';
    this.resumeYes.classList.toggle('hidden', step !== 'ask');
    this.resumeNo.textContent = tr(step === 'ask' ? 'net.back.no' : step === 'failed' ? 'net.back.menu' : 'net.back.cancel');
    (step === 'ask' ? this.resumeYes : this.resumeNo).focus({ preventScroll: true });
  }

  private async resume(): Promise<void> {
    const m = this.resumeMemo;
    if (!m || this.session) return;
    this.showResume('search');
    await this.connect('client', m.code, m);
  }

  /** « Non merci », « Annuler » ou « Retour au menu » : la place est abandonnée. */
  private declineResume(): void {
    clearMemo();
    this.resumeMemo = null;
    this.resumeBox.classList.add('hidden');
    this.close();
  }

  private resumed(as: ResumedAs): void {
    this.resumeMemo = null;
    if (as === 'race') {
      this.showResume('race');
      return;
    }
    this.show();
    if (this.session) this.render(this.session.state);
    this.showNotice(RESUMED_TEXT[as]);
  }

  private async connect(role: 'host' | 'client', code: string, memo: ResumeMemo | null = null): Promise<void> {
    const name = memo ? memo.name : this.nameInput.value;
    if (hasBadWord(name)) {
      this.setStatus(tr('net.nameBad'), true);
      return;
    }
    if (!memo) save(NAME_KEY, name.trim());
    this.stopWatching();
    this.setStatus(role === 'host' ? tr('net.opening') : tr('net.searching', { code }));
    try {
      const transport = await createTransport(this.netMode, loadIceSettings(), role, buildTurnConfig());
      const s = new NetSession(role, code, transport, this.game, name, memo ? memo.char : load(CHAR_KEY, 'philippe'), this.settingsFromUi());
      this.session = s;
      this.homeDiag.classList.remove('hidden');
      this.startDiag();
      let seen = '';
      s.onState = (st) => {
        // Les pings changent sans arrêt ; seuls les joueurs, leurs choix et les réglages réveillent l'écran.
        const key = JSON.stringify([st.players.map((p) => [p.id, p.name, p.char, p.ready, p.team, p.duo?.name, p.duo?.char, p.duo?.team]), st.settings, st.inRace]);
        if (key !== seen) this.game.stir();
        seen = key;
        this.render(st);
      };
      s.onError = (m) => {
        this.setStatus(m, true);
        this.roomStatus.textContent = wireText(m);
      };
      s.onBackToLobby = () => this.backToRoom();
      s.onClosed = (reason) => this.onClosed(reason);
      s.showOthersEmotes = this.showOthers;
      s.onEmote = (n, t, info) => {
        this.game.stir();
        this.popEmote(n, t, info);
      };
      s.onEmoteLimited = (w) => this.showTopToast(tr('net.emoteWait', { s: w }));
      // La course démarre : le salon (plein écran, z-index au-dessus du HUD) doit disparaître, sinon il masque
      // la course et intercepte les clics du tableau final.
      s.onRaceOver = (r) => this.raceOver(r);
      s.onRaceStart = () => {
        this.sender.update();
        this.game.stir();
        this.finish.reset();
        this.pauseUi.reset();
        this.resetSolo();
        this.hide();
      };
      s.onIdle = (local, left) => this.finish.idle(s.driver && s.driver.localCount > 1 ? tr('net.fin.who', { tag: playerTag(local) }) : '', left);
      s.onPause = () => {
        if (s.pause?.goAt) this.finish.dismiss();
        this.pauseUi.sync();
      };
      s.onPauseRefused = (why) => this.pauseUi.refused(why);
      s.onGuestWaiting = (n) => this.showTopToast(tr('net.waiting', { name: playerName(n) }));
      s.onNotice = (t) => {
        this.game.stir();
        this.roomStatus.textContent = wireText(t);
        this.showNotice(t);
      };
      if (memo) {
        this.duoWanted = !!memo.duo;
        s.resumeFrom(memo);
        s.onResumed = (as) => this.resumed(as);
      } else if (this.duoWanted) s.setDuo(true, this.duoName.value, load(CHAR2_KEY, ''));
      await s.start();
      this.roomCode.textContent = code;
      this.roomCode.title = '';
      this.roomLink.textContent = inviteLink(location.href, code);
      this.resetSolo();
      if (this.session !== s) return; // annulé entre-temps
      this.pingTimer = setInterval(() => this.updatePing(), 500);
      if (memo) return; // l'écran de reprise reste jusqu'à la réponse de l'hôte
      this.show();
      this.render(s.state);
      if (role === 'client') this.roomStatus.textContent = tr('net.connecting');
    } catch (err) {
      this.session?.close();
      this.session = null;
      if (memo) {
        if (this.resumeOpen) this.showResume('failed', "Impossible de joindre l'hémicycle — réessayez.");
        return;
      }
      this.startWatch();
      this.setStatus(`Impossible de joindre l'hémicycle — réessayez. (${String(err)})`, true);
    }
  }

  private setRoomInfo(t: string): void {
    if (this.roomStatus.textContent !== t) this.roomStatus.textContent = t;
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
    this.updateReport(s);
    const d = s.transport.diag();
    const peers = s.debugInfo().peers as { fast: boolean }[];
    const fast = peers.some((p) => p.fast);
    const me = s.isHost ? '' : String(s.debugInfo().hostId ?? '');
    const relayState = d.relay?.state ?? '';
    if (!s.isHost && !me) {
      // Pas encore d'hôte : dire ce qui se passe, sans message d'erreur tant que le relais cherche.
      if (relayState === 'searching') this.setRoomInfo(tr('net.relaying'));
      else if (s.error) this.setRoomInfo(wireText(s.error));
    }
    const relayed = s.relayed;
    const parts = [
      tr('net.relays', { n: d.relaysOpen, total: d.relaysTotal, how: d.strategies.join(' + ') || '—' }),
      peers.length > 0 ? tr('net.peers', { n: peers.length }) : tr('net.noPeer'),
      relayed ? tr('net.relayedBy', { x: d.relay?.link ?? '' }) : '',
      fast ? tr('net.directOpen') : peers.length > 0 && !relayed ? tr('net.directWait') : '',
      s.ping > 0 ? `ping ${s.ping} ms` : '',
    ].filter(Boolean);
    const text = tr('net.network', { parts: parts.join(' · ') });
    const log = s.log.slice(-12).map(wireText).join('\n');
    const all = `${text}\n${log}`;
    if (all === this.homeDiag.textContent) return; // rien de neuf : pas de mise en page deux fois par seconde
    this.diagSummary.textContent = text;
    this.diagLog.textContent = log;
    this.homeDiag.textContent = all;
  }

  private updateReport(s: NetSession): void {
    const r = s.report;
    const show = !!r && !r.empty && !s.inRaceLocal;
    this.reportBox.classList.toggle('hidden', !show);
    if (!show) return;
    const lines = r.lines();
    const sum = tr('net.report.summary', { x: lines[0] });
    const text = lines.slice(1).join('\n');
    if (this.reportSum.textContent !== sum) this.reportSum.textContent = sum;
    if (this.reportText.textContent !== text) this.reportText.textContent = text;
  }

  private async copyLink(): Promise<void> {
    const link = this.roomLink.textContent ?? '';
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Élysée Kart', text: tr('net.shareText'), url: link });
      else await navigator.clipboard.writeText(link);
      this.roomStatus.textContent = tr('net.linkCopied');
    } catch {
      this.roomStatus.textContent = link;
    }
  }

  /* ───────────── Changer de pseudo dans le salon ───────────── */

  private makeOwnRow(local: number): OwnRow {
    const li = el('li', `net-player me${local === 1 ? ' net-player-duo' : ''}`, null);
    if (local === 1) li.dataset.testid = 'net-player-duo';
    const swatch = el('span', 'net-swatch', li);
    const name = el('span', 'net-pname', li);
    const input = el('input', 'net-rename-input', li);
    input.type = 'text';
    input.maxLength = NET_NAME_MAX;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.enterKeyHint = 'done';
    input.setAttribute('aria-label', RENAME_TEXT.field[local]);
    input.dataset.testid = local === 1 ? 'net-rename-input2' : 'net-rename-input';
    const ready = el('span', 'net-ready on', li);
    const ping = el('span', 'net-ping', li);
    const btn = el('button', 'net-rename', li, '✏️');
    btn.type = 'button';
    btn.title = RENAME_TEXT.edit[local];
    btn.setAttribute('aria-label', RENAME_TEXT.edit[local]);
    btn.dataset.testid = local === 1 ? 'net-rename2' : 'net-rename';
    // Le bouton ne prend pas le focus au champ : sinon la perte de focus validerait, puis le clic rouvrirait la saisie.
    btn.addEventListener('mousedown', (e) => {
      if (this.editing === local) e.preventDefault();
    });
    btn.addEventListener('click', () => {
      if (this.editing === local) this.endEdit(true, true);
      else this.startEdit(local);
    });
    input.addEventListener('keydown', (e) => {
      if (e.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return;
      e.preventDefault(); // sinon « Entrée » actionne aussi le crayon, qui reçoit le focus
      this.endEdit(e.key === 'Enter', true);
    });
    input.addEventListener('blur', () => {
      // Changement d'onglet : le champ reste l'élément actif, la saisie continue au retour.
      if (this.editing === local && document.activeElement !== input) this.endEdit(true);
    });
    return { li, swatch, name, ready, ping, input, btn };
  }

  private localName(local: number): string {
    const me = this.session?.me;
    return (local === 1 ? me?.duo?.name : me?.name) ?? '';
  }

  private startEdit(local: number): void {
    if (!this.session?.canRename) return;
    this.endEdit(true);
    const r = this.ownRows[local];
    const me = this.session.me;
    this.editing = local;
    r.input.value = this.localName(local);
    r.input.placeholder = local === 1 ? playerName(defaultDuoName(me?.name ?? '')) : RENAME_TEXT.placeholder;
    r.li.classList.add('editing');
    r.btn.textContent = '✓';
    r.btn.title = RENAME_TEXT.ok;
    r.btn.setAttribute('aria-label', RENAME_TEXT.ok);
    r.input.focus(); // dans le geste de l'utilisateur : ouvre le clavier du téléphone
    r.input.select();
  }

  /** Ferme la saisie du pseudo (validée ou non) ; `refocus` : rend le focus au crayon (clavier, manette). */
  private endEdit(commit: boolean, refocus = false): void {
    const local = this.editing;
    if (local < 0) return;
    this.editing = -1;
    const r = this.ownRows[local];
    r.li.classList.remove('editing');
    r.btn.textContent = '✏️';
    r.btn.title = RENAME_TEXT.edit[local];
    r.btn.setAttribute('aria-label', RENAME_TEXT.edit[local]);
    if (refocus) r.btn.focus();
    else r.input.blur();
    const v = r.input.value.trim();
    if (commit && hasBadWord(v)) {
      this.showTopToast(tr('net.nameBad'));
      return;
    }
    if (!commit || v === this.localName(local) || !this.session?.setName(v, local)) return;
    // Mémorisé comme à l'accueil (mêmes clés), et repris dans ses champs.
    save(local === 1 ? NAME2_KEY : NAME_KEY, v);
    if (local === 0) this.nameInput.value = v;
  }

  /** Lignes des joueurs : les miennes restent en place dans la page, les autres sont reconstruites autour. */
  private renderPlayers(s: NetSession, st: LobbyState): void {
    const list = this.playersList;
    const me = s.me;
    const keep = [!!me, !!me?.duo];
    if (this.editing >= 0 && (!keep[this.editing] || !s.canRename)) this.endEdit(false);
    for (const n of [...list.children]) if (!this.ownRows.some((r, i) => keep[i] && r.li === n)) n.remove();
    const teams = s.mode === 'teams';
    list.classList.toggle('teams', teams);
    let cursor = list.firstChild;
    const place = (li: HTMLElement): void => {
      if (li === cursor) cursor = li.nextSibling;
      else list.insertBefore(li, cursor);
    };
    const own = (local: number, r: RowParts): HTMLElement => {
      const o = this.ownRows[local];
      o.swatch.style.background = r.swatch;
      o.name.style.color = r.color;
      o.name.innerHTML = r.name;
      o.ready.textContent = r.ready;
      o.ready.classList.toggle('host', r.host);
      o.ping.className = `net-ping ${r.pingCls}`;
      o.ping.innerHTML = r.ping;
      o.btn.classList.toggle('off', !s.canRename);
      o.btn.disabled = !s.canRename;
      place(o.li);
      return o.li;
    };
    const other = (cls: string, r: RowParts): HTMLLIElement => {
      const li = el('li', `net-player${cls}`, null, `<span class="net-swatch" style="background:${r.swatch}"></span>
        <span class="net-pname" style="color:${r.color}">${r.name}</span>
        <span class="net-ready on${r.host ? ' host' : ''}">${r.ready}</span>
        <span class="net-ping ${r.pingCls}">${r.ping}</span>`);
      place(li);
      return li;
    };
    const badge = (on: boolean | undefined): string => (on ? ' <span class="assist-badge" title="' + tr('ui.assistedHint') + '" aria-label="' + tr('ui.assisted') + '">\u{1F6DF}</span>' : '');
    const charOf = (id: string): CharacterDef | undefined => CHARACTERS.find((x) => x.id === id);
    // Écran bas : « 👥 2 » seul, la fin de la phrase est masquée (net.css, `.net-long`).
    const twoHere = tr('net.twoHere').replace(/^(👥 2 )(.*)$/u, '$1<span class="net-long">$2</span>');
    let seat = 0;
    const color = (mine: boolean, local: number): string => (teams ? teamHumanColor(mine ? local : -1, 2) : humanColor(seat));
    // Course : une ligne à la suite de l'autre. Coalitions : lignes posées ensuite, camp par camp.
    const rows: { place: TeamPlace; put: () => HTMLElement }[] = [];
    for (const p of st.players) {
      const mine = p === me;
      const c = charOf(p.char);
      const row: RowParts = {
        swatch: c ? hexColor(c.colors.body) : '#888',
        color: color(mine, 0),
        name: `${p.host ? '👑 ' : ''}<span class="net-human">${HUMAN_ICON}</span> ${esc(playerName(p.name))}${badge(p.assist)}<small>${esc(c?.name ?? p.char)}${p.host ? ` <span class="net-long">· ${tr('net.president')}</span>` : ''}${p.duo ? ` · ${twoHere}` : ''}</small>`,
        host: p.host,
        ready: p.host ? tr('net.host') : tr('net.player'),
        pingCls: p.host ? '' : p.ping < NET_PING_WARN ? 'good' : p.ping < NET_PING_BAD ? 'warn' : 'bad',
        ping: p.host ? '' : `${p.relay ? `<span class="net-relay" title="${tr('net.relayed')}">${tr('net.relayedTag')}</span> ` : ''}${p.ping} ms`,
      };
      seat++;
      rows.push({
        place: p,
        put: () => {
          if (mine) return own(0, row);
          const li = other('', row);
          if (s.isHost && !p.host) {
            const k = el('button', 'net-kick', li, '✕');
            k.title = tr('net.kick');
            k.addEventListener('click', () => s.kick(p.id));
          } else el('span', '', li);
          return li;
        },
      });
      if (p.duo) {
        // J2 du même poste : même ping, une place de plus.
        const c2 = charOf(p.duo.char);
        const row2: RowParts = {
          swatch: c2 ? hexColor(c2.colors.body) : '#888',
          color: color(mine, 1),
          name: `${teams ? '' : '↳ '}<span class="net-human">${HUMAN_ICON}</span> ${esc(playerName(p.duo.name))}${badge(p.duo.assist)}<small>${esc(c2?.name ?? p.duo.char)} · ${tr('net.p2of', { name: esc(playerName(p.name)) })}</small>`,
          host: false,
          ready: playerTag(1),
          pingCls: '',
          ping: '',
        };
        seat++;
        rows.push({
          place: p.duo,
          put: () => {
            if (mine) return own(1, row2);
            const li = other(' net-player-duo', row2);
            li.dataset.testid = 'net-player-duo';
            el('span', '', li);
            return li;
          },
        });
      }
    }
    if (!teams) {
      for (const r of rows) r.put().style.gridArea = '';
      return;
    }
    // Deux colonnes (la gauche à gauche), puis « Peu importe » sur toute la largeur.
    const at = (li: HTMLElement, row: number, col: string): void => void (li.style.gridArea = `${row} / ${col}`);
    const head = (cls: string, html: string, row: number, col: string): void => {
      const li = el('li', `net-camp ${cls}`, null, html);
      li.dataset.testid = `net-camp-${cls}`;
      place(li);
      at(li, row, col);
    };
    const places = rows.map((r) => r.place);
    let last = 1;
    for (const [t, col] of [['gauche', '1'], ['droite', '2']] as const) {
      const n = campCount(places, t);
      head(t, `${teamChip(t)} <b>${TEAM_NAMES[t]}</b> <span>${n >= TEAM_SIZE ? TEAM_LOBBY_TEXTS.full : `${n} / ${TEAM_SIZE}`}</span>`, 1, col);
      let row = 2;
      for (const r of rows) if (placeTeam(r.place) === t) at(r.put(), row++, col);
      last = Math.max(last, row);
    }
    const free = rows.filter((r) => placeTeam(r.place) === 'auto');
    if (free.length === 0) return;
    head('auto', `<b>${TEAM_TEXTS.auto}</b> <span>${TEAM_LOBBY_TEXTS.autoHelp}</span>`, last++, '1 / auto / span 2');
    free.forEach((r, i) => at(r.put(), last + (i >> 1), String(1 + (i % 2))));
  }

  private render(st: LobbyState): void {
    this.renderAdvice(st);
    const s = this.session;
    if (!s) return;
    const meId = s.selfId;
    this.renderPlayers(s, st);
    const seats = seatCount(st.players);
    // Bots (complètent la grille) : distincts des joueurs.
    const teams = parseMode(st.settings.mode) === 'teams';
    const nBots = botsFor(seats, st.settings.bots || teams);
    this.seatCounter.textContent = `${seats}/${s.maxSeats}`;
    // Plus d'une grille ordinaire : liste sur deux colonnes, toute la largeur du salon (net.css, `.many`).
    const many = seats > RACE_RACERS;
    this.grid.classList.toggle('many', many);
    this.playersList.classList.toggle('many', many);
    if (many) this.playersList.style.setProperty('--rows', String(Math.ceil(seats / 2)));
    if (nBots > 0) {
      const li = el('li', 'net-player net-bots', this.playersList);
      li.dataset.testid = 'net-bots';
      li.textContent = `${BOT_ICON} ${tr('net.botsPlus', { n: nBots })}`;
    }
    this.refreshEmoteLabels();
    // Pilotes
    const meP = st.players.find((p) => p.id === meId);
    const mine = meP?.char;
    const mine2 = meP?.duo?.char;
    /** Qui a pris le pilote `id` (pseudo), hors place locale `local` de ce poste. */
    const ownerOf = (id: string, local: number): string | null => {
      for (const p of st.players) {
        if (p.char === id && !(p.id === meId && local === 0)) return p.name;
        if (p.duo && p.duo.char === id && !(p.id === meId && local === 1)) return p.duo.name;
      }
      return null;
    };
    this.pickers[0].setMine(mine);
    // Coalitions : camps sur les cartes, pilotes d'un camp complet grisés, choix du camp de chaque place.
    const places = lobbyPlaces(st.players);
    this.room.classList.toggle('teams', teams);
    this.grid.classList.toggle('teams', teams);
    const takenIn = (local: number, place: TeamPlace | null | undefined): void =>
      this.pickers[local].setTaken(
        (c) => ownerOf(c.id, local) ?? (teams && !driverOpen(places, c.id, place ?? undefined) ? TEAM_LOBBY_TEXTS.full : null),
        (t) => (t === TEAM_LOBBY_TEXTS.full ? TEAM_LOBBY_TEXTS.fullTitle : tr('net.takenBy', { name: playerName(t) })),
      );
    this.pickers.forEach((p) => p.setTeams(teams));
    this.renderTeamRow(0, teams ? meP : null, places);
    this.renderTeamRow(1, teams ? meP?.duo : null, places);
    takenIn(0, meP);
    this.showMine(0, mine);
    // 1 ou 2 joueurs sur ce poste : cartes synchronisées sur l'état de l'hôte (refus si salon plein).
    if (meP) this.duoWanted = !!meP.duo;
    this.oneCard.disabled = this.duoCard.disabled = st.inRace;
    this.renderSeats();
    if (meP?.duo && document.activeElement !== this.duoName) {
      // Pseudo par défaut : montré en filigrane, pour qu'il continue de suivre celui de J1.
      const def = defaultDuoName(meP.name);
      this.duoName.placeholder = playerName(def);
      this.duoName.value = meP.duo.name === def ? '' : meP.duo.name;
    }
    if (meP?.duo) {
      this.pickers[1].setMine(mine2);
      takenIn(1, meP.duo);
      this.showMine(1, mine2);
    }
    // Réglages
    this.settingsSet.disabled = !s.isHost;
    const place = parseVariantTrackId(st.settings.trackId);
    this.trackSel.value = place.trackId;
    this.fillVariants(place.trackId, place.variant);
    this.lapsSel.value = String(st.settings.laps);
    this.diffSel.value = st.settings.difficulty;
    this.botsChk.checked = st.settings.bots || teams;
    this.botsChk.disabled = teams;
    this.botsChk.parentElement!.title = teams ? tr('net.teamBots') : '';
    this.modeSel.value = teams ? 'teams' : 'race';
    this.launchBtn.classList.toggle('hidden', !s.isHost);
    const others = st.players.length - 1;
    const alone = others === 0;
    // Hôte seul : bouton principal neutre et inactif ; le solo passe par le bouton secondaire (avec confirmation).
    this.launchBtn.textContent = alone ? tr('net.waitPlayers') : tr('net.openN', { n: seats });
    this.launchBtn.classList.toggle('primary', !alone);
    this.launchBtn.classList.toggle('waiting', alone);
    this.launchBtn.disabled = alone || !s.canLaunch();
    this.soloBtn.classList.toggle('hidden', !s.isHost || !alone || st.inRace);
    if (!alone || !this.soloConfirmTimer) this.resetSolo();
    // Invité arrivé pendant la course (ou revenu du tableau final avant l'hôte).
    const guestWaiting = !s.isHost && st.inRace && !s.inRaceLocal;
    this.raceWait.classList.toggle('hidden', !guestWaiting);
    const back = s.returnIn > 0 ? ` ${tr('net.returnIn', { s: s.returnIn })}` : '';
    this.raceWait.textContent = s.racedThisRound
      ? tr('net.raceDone', { back })
      : tr('net.already');
    this.roomStatus.textContent = st.inRace
      ? s.isHost
        ? tr('net.inSession')
        : ''
      : s.waitingCity
        ? tr('load.waitCity')
        : s.isHost
          ? alone
            ? tr('net.invite')
            : tr('net.everyone')
          : s.me
            ? tr('net.waitHost')
            : wireText(s.error) || tr('net.connecting');
  }

  /** Hôte peu puissant : qui devrait créer le salon ? Simple conseil, personne n'est déplacé. */
  private renderAdvice(st: LobbyState): void {
    const who = st.players.length > 1 ? betterHost(st.players) : null;
    this.hostAdvice.classList.toggle('hidden', who === null);
    if (who !== null) this.hostAdvice.textContent = who ? tr('net.betterHost', { name: playerName(who) }) : tr('net.phoneHost');
  }

  private updatePing(): void {
    const s = this.session;
    if (s && !s.inRaceLocal && s.racedThisRound && s.returnIn > 0 && !this.raceWait.classList.contains('hidden')) this.render(s.state);
    const racing = !!s && s.inRaceLocal;
    this.emoteFab.classList.toggle('hidden', !racing);
    if (racing && s.driver) this.finish.update(s.driver.waiting());
    if (!racing) this.emoteWheel.classList.add('hidden');
    if (!s || !s.inRaceLocal) {
      this.hudPing.classList.add('hidden');
      return;
    }
    this.hudPing.classList.remove('hidden');
    const p = s.ping;
    this.hudPing.className = `net-hud-ping ${s.isHost ? '' : p < NET_PING_WARN ? 'net-ping good' : p < NET_PING_BAD ? 'net-ping warn' : 'net-ping bad'}`;
    this.hudPing.textContent = s.isHost ? tr('net.hudHost', { n: s.seats }) : s.hostSilent ? tr('net.hudSilent') : s.relayed ? tr('net.hudRelayed', { n: p }) : tr('net.ping', { n: p });
    // Seulement en cas de gêne : d'où vient le lag (le joueur sait quoi changer, et nous quoi corriger).
    const lag = s.lag.cause;
    if (!lag || s.hostSilent) return;
    this.hudPing.className = 'net-hud-ping net-ping bad';
    this.hudPing.textContent = `⚠ ${tr(LAG_KEYS[lag])}${lag === 'network' ? ` · ${p} ms` : ''}`;
  }

  /** Sous-titre de l'émote (en haut, quelques secondes) ; la bulle au-dessus du kart est gérée par le jeu. */
  private popEmote(name: string, text: string, info: EmoteInfo): void {
    const d = el('div', `net-emote-pop${info.self ? ' self' : ''}`, document.body);
    d.dataset.testid = 'net-emote-pop';
    d.textContent = tr('net.said', { name: playerName(name), text });
    setTimeout(() => d.remove(), 2300);
  }

  /** Après une course (ou sur ordre de l'hôte) : retour au salon. */
  private backToRoom(): void {
    const s = this.session;
    if (!s) return;
    this.finish.reset();
    this.pauseUi.reset();
    if (s.inRaceLocal) s.leaveRace();
    if (this.game.net) this.game.toMenu();
    this.topToast.classList.add('hidden');
    this.resetSolo();
    this.show();
    this.render(s.state);
  }

  leave(): void {
    this.reportAsk?.leave();
    this.endEdit(false);
    this.finish.reset();
    this.pauseUi.reset();
    this.stopDiag();
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
    this.hudPing.classList.add('hidden');
    const s = this.session;
    this.session = null;
    s?.close();
    this.home.classList.remove('hidden');
    this.room.classList.add('hidden');
    this.placeSeats();
    if (this.open) this.startWatch();
  }

  private onClosed(reason: string): void {
    this.reportAsk?.leave();
    this.endEdit(false);
    this.finish.reset();
    this.pauseUi.reset();
    this.stopDiag();
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
    this.hudPing.classList.add('hidden');
    this.session = null;
    if (!reason) return;
    this.game.notify(reason);
    if (this.resumeOpen) {
      this.placeSeats();
      this.showResume('failed', reason);
      return;
    }
    this.root.classList.remove('hidden');
    this.home.classList.remove('hidden');
    this.room.classList.add('hidden');
    this.placeSeats();
    this.game.showMenu(null);
    this.setStatus(reason, true);
    this.startWatch();
  }

  /** Debug (`window.__game.net`). */
  debug(): Record<string, unknown> {
    const publicRooms = this.publicRooms.map((r) => ({ code: r.code, name: r.name, players: r.players, state: r.state }));
    const reports = { pending: this.sender.pending, last: this.sender.last };
    return this.session ? { ...this.session.debugInfo(), publicRooms, reports } : { role: 'off', open: this.open, publicRooms, reports };
  }
}
