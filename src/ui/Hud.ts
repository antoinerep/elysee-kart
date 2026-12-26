/**
 * HUD DOM (M1 + M2) : vitesse, chrono, tour « 2/3 », position « 3e / 8 », jauge de drift, slot d'objet
 * avec roulette, jauge de signature, feux de départ, messages des GameEvent, mini-classement,
 * tableau final (Rejouer / Menu), pause (Reprendre / Recommencer / Menu), aide.
 * Les écritures DOM ne se font que si la valeur affichée change.
 */
import { TOLL_PAID, TOLL_WET } from '../coins/Toll';
import { replayAnimation, setText } from './dom';
import { MenuGroup } from './MenuGroup';
import { PAUSE_ENTRIES } from './menuTexts';
import { teamPoints, teamScoreAfter, turncoatBot } from '../core/teams';
import { TeamBand, TeamBoard, TeamNotices } from './TeamHud';
import { pts, TEAM_TEXTS, teamChip } from './teamTexts';
import { RelaisHud, relaisResults } from './RelaisHud';
import { RELAIS_TEXTS } from './relaisTexts';
import { ConjugaisonHud, conjResults } from '../conjugaison/ConjugaisonHud';
import { CONJ_TEXTS } from '../conjugaison/texts';
import type { CharacterDef, GameEvent, ItemKind, RacerState } from '../core/types';
import type { RaceManager } from '../core/RaceManager';
import type { PauseInfo } from '../net/pause';
import type { MenuAction } from '../core/Input';
import { formatTime, formatDelta } from '../core/LapTimer';
import * as T from '../physics/tuning';
import { signatureIconSvg } from './sigIcons';
import { getHazards, suitcaseCode, suitcaseSure, truced } from '../items/hazards';
import { SUITCASE_WARN } from '../items/suitcase';
import { CAGE_LABEL, ITEM_LABELS, ITEM_ORDER, REVOLUTION_CAGE_TIME, REVOLUTION_REFUSED, COUP_REFUSED, FUSION_REFUSED, TRAHISON_REFUSED, COUP_SHOW_TIME, VALISE_REFUSED, SIG_READY_HINT_TIME } from '../items/itemTuning';
import { FAMILY_COLORS, ITEM_FAMILY, itemIconSvg, suitcaseHeldSvg, suitcaseOddsSvg } from './itemIcons';
import { fmtS } from './powers';
import { PowerHud } from './PowerHud';
import { NewsTicker } from './NewsTicker';
import { CHARACTERS, lastNameOf } from '../data/characters';
import { BOT_ICON, HUMAN_ICON } from '../core/humans';
import { type PadButtons } from '../core/padLabels';
import { StartCoach, type CoachView } from './startCoach';
import { keyLabel, onKeysChange, soloControlsHtml, splitControlsHtml } from '../core/keyBindings';
import { splitItemSlot } from '../core/SplitScreen';
import { CoupVeil } from './CoupVeil';
import { DazzleVeil } from './DazzleVeil';
import { FallHud, fallText, flagText } from './FallHud';
import { BassHud } from './BassHud';
import { StormHud } from './StormHud';
import './split.css';
import './wrongWay.css';
import './hudLayout.css';
import './raceFocus.css';
import { MessageGate, MSG, TRIVIA_CALM, type MessageLevel } from './messagePriority';
import { getHudMessages, onHudMessagesChange, type HudMessages } from './hudPrefs';
import { driftLevelColor } from './a11yPrefs';
import { ordinal, t } from '../i18n';
import { eventLabel } from '../i18n/labels';
import { playerTag, sigName, sigShort } from '../i18n/names';
import { playerName } from '../i18n/wire';

/** Durée d'un message court (GO !, tour, mini-turbo…) — retour PO : bref, ≤ 1 s. */
export const POPUP_TIME = 0.95;
/** Durée de la pastille « NOUVEAU RECORD » sous le chrono (s). */
export const RECORD_BANNER_TIME = 2.2;

/** Mode mobile actif (classe posée par src/mobile) : libellés tactiles au lieu des touches clavier. */
export function isTouchUi(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('mk-mobile');
}
/** Texte clavier / tactile / manette : un seul est affiché selon `html.mk-mobile` et la classe `pad` de la vue (CSS). */
function kbTouch(kb: string, touch: string, pad = ''): string {
  return `<span class="kb-only">${kb}</span><span class="touch-only">${touch}</span><span class="pad-only">${pad}</span>`;
}

/** Période de rafraîchissement du compteur FPS (s). */
const FPS_REFRESH = 0.25;
/** Couleurs des niveaux de drift : palette du mode daltonien courant (src/ui/a11yPrefs.ts), chevrons en plus. */
const levelColor = (lvl: number): string => (lvl <= 0 ? '#e8e8e8' : driftLevelColor(lvl));
const LEVEL_CHEVRONS = ['', '›', '››', '›››'];
const TURBO_POPUPS = ['', t('hud.turbo1'), t('hud.turbo2'), t('hud.turbo3')];

/**
 * Affichage des objets : famille = couleur + pictogramme SVG (DESIGN §5.4, A8).
 * v0.7 (agent-ai-gameplay) : contenu fourni par `itemIcons.ts` / `items/itemTuning.ts` (12 objets).
 */
export const ITEM_INFO: Record<ItemKind, { name: string; icon: string; color: string }> = Object.fromEntries(
  ITEM_ORDER.map((k) => [k, { name: eventLabel(ITEM_LABELS[k]), icon: itemIconSvg(k, '1em'), color: FAMILY_COLORS[ITEM_FAMILY[k]] }]),
) as Record<ItemKind, { name: string; icon: string; color: string }>;
const ITEM_KINDS = ITEM_ORDER;

/** Aide clavier solo (touches réellement attribuées, libellés selon la disposition AZERTY / QWERTY). */
export function controlsHtml(): string {
  return soloControlsHtml();
}
/** Instantané au chargement (compatibilité) — préférer `controlsHtml()`, à jour après une réattribution. */
export const CONTROLS_HTML = controlsHtml();

/** Aide en écran partagé : commandes de J1 et J2 côte à côte. */
export function splitHelpHtml(): string {
  return `<div class="split-help"><div><b class="p1">${t('player.long', { n: 1 })}</b>${splitControlsHtml(0)}</div><div><b class="p2">${t('player.long', { n: 2 })}</b>${splitControlsHtml(1)}</div></div><p class="tip">${t('hud.splitTip')}</p>`;
}
export const SPLIT_CONTROLS_HTML = splitHelpHtml();

/** Pictogramme du sens inverse (flèche circulaire) et flèche du bon sens (SVG, couleur courante). */
const WRONG_WAY_ICON = '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path d="M12 4a8 8 0 1 0 8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M12 0.5 17.5 4 12 7.5z" fill="currentColor"/></svg>';
const WRONG_WAY_ARROW = '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path d="M12 2 21 13h-5.5v9h-7v-9H3z" fill="currentColor" stroke="#10132a" stroke-width="1.2" stroke-linejoin="round"/></svg>';

/** Options d'un HUD : joueur suivi et rôle (le HUD secondaire n'a que la couche de course). */
export interface HudOptions {
  /** Id du concurrent suivi (0 = J1, 1 = J2 en écran partagé). */
  playerId?: number;
  /** HUD d'un joueur supplémentaire : pas de pause / tableau final / aide / toast / sous-titres (portés par le HUD principal). */
  secondary?: boolean;
}

/** Pas du chrono affiché (s). */
const LAP_REFRESH = 0.05;
const HARD_TEXT = { ok: 'hud.hardOk', hole: 'hud.hardHole', trap: 'hud.hardTrap' } as const;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

export function hexColor(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

/** `review` = replay des 10 dernières s, `photo` = mode photo (src/replay). */
export type PauseChoice = 'resume' | 'restart' | 'settings' | 'menu' | 'review' | 'photo';
export type PausePlace = 'main' | 'more';
/** `replay` = rejouer la course ; `review` = revoir l'arrivée (replay, src/replay). */
/** `driver` : « Changer de pilote » (Coalitions). */
export type ResultsChoice = 'replay' | 'menu' | 'review' | 'driver' | 'next';

interface HudCache {
  speed: string;
  lap: string;
  best: string;
  lapN: number;
  pos: string;
  fps: string;
  drift: number;
  driftW: string;
  trick: number;
  boost: boolean | null;
  item: string;
  sigW: string;
  sigReady: boolean | null;
  lights: number;
  rankKey: string;
}

function freshCache(): HudCache {
  return {
    speed: '#',
    lap: '#',
    best: '#',
    lapN: -1,
    pos: '#',
    fps: '#',
    drift: -99,
    driftW: '#',
    trick: -2,
    boost: null,
    item: '#',
    sigW: '#',
    sigReady: null,
    lights: -99,
    rankKey: '#',
  };
}

/** Titre du tableau final (course sans équipes). */
const RESULTS_TITLE = t('hud.standings');

/** Le joueur a déjà piqué ou plané une fois : plus d'indication en vol. */
export const GLIDE_HINT_KEY = 'elysee-kart.glideHint';
function glideHintSeen(): boolean {
  try {
    return localStorage.getItem(GLIDE_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

const COACH_TEXT = { tip: 'hud.startTip', early: 'hud.startEarly', late: 'hud.startLate', boost: 'ev.start', stall: 'ev.stall' } as const;
const CHEERS = ['hud.cheer1', 'hud.cheer2', 'hud.cheer3', 'hud.cheer4', 'hud.cheer5', 'hud.cheer6'] as const;
const CHEER_MIN_RACERS = 4;
/** Les phrases tournent d'une course à l'autre (une sur deux porte une astuce). */
let cheerTurn = 0;

export class Hud {
  private readonly raceLayer: HTMLElement;
  private readonly speedNum: HTMLElement;
  private readonly lapTime: HTMLElement;
  private readonly bestTime: HTMLElement;
  private readonly lapNum: HTMLElement;
  private readonly posNum: HTMLElement;
  private readonly posTotal: HTMLElement;
  private readonly driftWrap: HTMLElement;
  private readonly driftFill: HTMLElement;
  private readonly driftLabel: HTMLElement;
  private readonly trickLive: HTMLElement;
  /** Indication du premier vol plané (« Drift : piquer · Frein : planer »), bas de l'écran. */
  private readonly glideHint: HTMLElement;
  private glideHintTime = 0;
  private glideHintDone = false;
  private keyDrift = keyLabel('ShiftLeft');
  private keyBrake = 'S';
  private readonly popupEl: HTMLElement;
  private readonly fpsEl: HTMLElement;
  private readonly help: HTMLElement;
  private readonly pause: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly boostEl: HTMLElement;
  /** Pièces « 1 € RF » : compteur « 🪙 × n/10 » sous la vitesse (clignote à la perte). */
  private readonly coinEl: HTMLElement;
  private coinShown = -1;
  /** Dernier temps écrit (−1 = à réécrire) et pilote affiché par ligne du mini-classement. */
  private lapShown = -1;
  private readonly rankShown: number[] = [];
  private readonly itemSlot: HTMLElement;
  private readonly itemIcon: HTMLElement;
  private readonly itemName: HTMLElement;
  private readonly sigWrap: HTMLElement;
  private readonly truceBadge: HTMLElement;
  /** Pari de la Grosse Valise en main (3 pastilles) ; compte à rebours de la cage. */
  private readonly oddsEl: HTMLElement;
  private readonly cageEl: HTMLElement;
  private cageShown = 0;
  private truceShown = false;
  private readonly sigFill: HTMLElement;
  private readonly sigName: HTMLElement;
  private readonly sigIcon: HTMLElement;
  private readonly sigHint: HTMLElement;
  private sigHintTime = 0;
  private sigHintText = '';
  private sigHintKey = '';
  /** Boutons de la manette en main du joueur (null : clavier ou écran), donnés par le Game via `setPad`. */
  private pad: PadButtons | null = null;
  private keyItem = 'X';
  private readonly lights: HTMLElement;
  private readonly coachEl: HTMLElement;
  private readonly coach = new StartCoach();
  private coachShown: CoachView = null;
  /** Faux : aucune pédale de gaz (téléphone en accélération automatique), l'aide au départ se tait. */
  canPressGas = true;
  private readonly lightEls: HTMLElement[] = [];
  /** v0.2.3 — bandeaux d'action/conséquence, fiche « Pouvoir », journal, sous-titres. */
  readonly powers: PowerHud;
  /** Selfie-flash subi : voile blanc de cette vue. */
  private readonly veil: DazzleVeil;
  private readonly coupVeil: CoupVeil;
  private readonly fall: FallHud;
  /** Tempête : rafales, crème et farine. */
  private readonly storm: StormHud;
  private readonly bass: BassHud;
  /** Objets que la roulette fait défiler (ceux du circuit). */
  private rollKinds: readonly ItemKind[] = ITEM_KINDS;
  /** Veste Retournée : score annoncé sous la case (gauche × 100 + droite), −1 = aucun. */
  private itemAfter = -1;
  private readonly ranking: HTMLElement;
  private readonly rankRows: HTMLElement[] = [];
  private readonly results: HTMLElement;
  /** Mode Coalitions : bandeau de score, tableau final sur deux colonnes, bouton « Changer de pilote ». */
  private readonly teamBand: TeamBand | null;
  private readonly teamNotices: TeamNotices;
  private readonly teamBoard: TeamBoard;
  private readonly root: HTMLElement;
  /** Message court du centre : un seul à la fois, le plus important (`messagePriority.ts`). */
  private readonly gate = new MessageGate();
  private readonly resultsBox: HTMLElement;
  private readonly resultsTitle: HTMLElement;
  private readonly teamTable: HTMLElement;
  private readonly driverButton: HTMLButtonElement;
  private readonly nextButton: HTMLButtonElement;
  private nextOn = false;
  private teams = false;
  /** Mode Relais : jauge, rôles, tableau final (HUD principal). */
  readonly relais: RelaisHud | null;
  /** Fusion entre les deux joueurs de l'écran : qui dirige, qui drifte. */
  private readonly rolesEl: HTMLElement;
  private rolesFront = -1;
  /** Conjugaison : bandeau de la question, score, bilan. */
  private readonly conj: ConjugaisonHud | null;
  private conjOn = false;
  private readonly conjTable: HTMLElement;
  /** Record du mode battu par la course affichée (posé par le Game à l'arrivée). */
  conjRecord = false;
  private relaisOn = false;
  private readonly relaisTable: HTMLElement;
  /** Pilote dont le pouvoir est affiché : en relais, il change en course. */
  private sigOwner = '';
  /** Joueurs de ce poste (karts 0..locals-1). */
  private locals = 1;
  private readonly resultsBody: HTMLElement;
  private readonly resultsButtons: HTMLButtonElement[] = [];
  /** Records : record du tour sous le chrono, écart du dernier tour, bandeau, résumé du tableau final. */
  private readonly recordTime: HTMLElement;
  private readonly lapDeltaEl: HTMLElement;
  private lapDeltaTimer = 0;
  private readonly recordBannerEl: HTMLElement;
  private readonly resultsRecords: HTMLElement;
  /** Grand Prix : rappel du rang au général (src/grandprix). */
  private readonly gpInfoEl: HTMLElement;
  /** Dernier texte du bandeau / de l'écart (tests e2e). */
  lastRecordBanner = '';
  lastLapDelta = '';

  private cache: HudCache = freshCache();
  private last = { mini: 0, landing: 0, pad: 0, fail: 0 };
  private toastTimer = 0;
  private fpsTimer = 0;
  private rouletteTick = 0;
  private rouletteIdx = 0;
  private resultsSel = 0;
  private readonly resultsNote: HTMLElement;
  private resultsRacing = false;
  /** Emplacement libre sous le classement (proposition « Un avis ? » de src/feedback). */
  readonly resultsExtra: HTMLElement;
  /** Appelé à chaque affichage du tableau final. */
  onResultsShown: (() => void) | null = null;
  /** Tableau final en ligne : 'host' (Relancer / Revenir au salon), 'client' (Revenir au salon), 'off' (solo). */
  private resultsOnline: 'off' | 'host' | 'client' = 'off';
  private resultsShown = false;
  private readonly resultsCheer: HTMLElement;
  private resultsTimer = 0;

  onPauseChoice: ((c: PauseChoice) => void) | null = null;
  onResultsChoice: ((c: ResultsChoice) => void) | null = null;
  /** Id du concurrent suivi par ce HUD. */
  readonly pid: number;
  private readonly help2: HTMLElement;
  /** Bandeau « ÉLYSÉE INFO 24/24 » (HUD principal seulement ; debug : `__game.game.hud.news`). */
  readonly news: NewsTicker | null;

  constructor(root: HTMLElement, opts: HudOptions = {}) {
    this.pid = opts.playerId ?? 0;
    const secondary = opts.secondary ?? false;
    // HUD secondaire : les éléments communs sont construits hors document (jamais affichés).
    const shared = secondary ? document.createElement('div') : root;
    if (!secondary) root.classList.add('hud');
    const layer = el('div', `hud-race hidden${secondary ? ' hud-secondary' : ''}`, root);
    layer.dataset.player = String(this.pid + 1);
    this.raceLayer = layer;
    this.news = secondary ? null : new NewsTicker(layer, root);
    if (this.news) this.news.onToggle = (on) => this.toast(on ? t('hud.newsOn') : t('hud.newsOff'));

    const tl = el('div', 'hud-panel hud-timer', layer);
    this.lapNum = el('div', 'hud-lapnum', tl, t('ev.lap', { n: 1, total: 3 }));
    this.lapTime = el('div', 'hud-laptime', tl, '00:00.000');
    const bestRow = el('div', 'hud-best', tl, `${t('hud.best')} `);
    this.bestTime = el('span', '', bestRow, '--:--.---');
    const recRow = el('div', 'hud-record', tl, `${t('hud.record')} `);
    Object.assign(recRow.style, { font: '700 13px/1.3 system-ui, sans-serif', color: '#ffd23f', opacity: '0.9' });
    this.recordTime = el('span', '', recRow, '--:--.---');
    // Grand Prix : rappel du rang au général (texte statique, posé au départ de chaque course).
    this.gpInfoEl = el('div', 'hud-gp hidden', tl);
    Object.assign(this.gpInfoEl.style, { font: '800 13px/1.3 system-ui, sans-serif', color: '#7fd4ff', whiteSpace: 'nowrap' });
    this.lapDeltaEl = el('div', 'hud-lap-delta hidden', tl);
    Object.assign(this.lapDeltaEl.style, { font: '800 18px/1.3 system-ui, sans-serif', textShadow: '0 1px 3px rgba(0,0,0,.7)', whiteSpace: 'nowrap' });
    // « NOUVEAU RECORD » : pastille dorée sous le chrono (plus de grand bandeau au centre de l'écran).
    this.recordBannerEl = el('div', 'hud-record-banner', tl);

    const pos = el('div', 'hud-pos', layer);
    this.posNum = el('span', 'hud-pos-num', pos, ordinal(8));
    this.posTotal = el('span', 'hud-pos-total', pos, ' / 8');

    const sp = el('div', 'hud-speed', layer);
    this.speedNum = el('span', 'hud-speed-num', sp, '0');
    el('span', 'hud-speed-unit', sp, 'km/h');
    this.boostEl = el('div', 'hud-boost', sp, 'BOOST');
    this.coinEl = el('div', 'hud-coins', sp, `🪙 × 0/${T.COIN_MAX}`);
    Object.assign(this.coinEl.style, {
      font: '800 20px/1.2 system-ui, sans-serif',
      color: '#ffd23f',
      textShadow: '0 2px 0 #7a5200, 0 0 6px rgba(0,0,0,.6)',
      marginTop: '2px',
      whiteSpace: 'nowrap',
    });

    this.driftWrap = el('div', 'hud-drift', layer);
    el('div', 'hud-drift-ticks', this.driftWrap, '<i></i><i></i><i></i>');
    this.driftFill = el('div', 'hud-drift-fill', this.driftWrap);
    this.driftLabel = el('div', 'hud-drift-label', this.driftWrap, 'DRIFT');

    // Objet + signature (en haut au centre)
    const items = el('div', 'hud-items', layer);
    this.itemSlot = el('div', 'hud-item-slot', items);
    this.itemIcon = el('div', 'hud-item-icon', this.itemSlot);
    this.oddsEl = el('div', 'hud-odds hidden', items);
    this.itemName = el('div', 'hud-item-name', items, '');
    this.cageEl = el('div', 'hud-cage hidden', layer);
    this.truceBadge = el('div', 'hud-truce hidden', items, `${signatureIconSvg('peaceWave', 34)}<b>${t('hud.truce')}</b>`);
    this.sigWrap = el('div', 'hud-sig', items);
    const sigHead = el('div', 'hud-sig-head', this.sigWrap);
    this.sigIcon = el('span', 'hud-sig-icon', sigHead);
    this.sigName = el('span', 'hud-sig-name', sigHead, '');
    const bar = el('div', 'hud-sig-bar', this.sigWrap);
    this.sigFill = el('div', 'hud-sig-fill', bar);
    this.sigKeyEl = el('div', 'hud-sig-key', this.sigWrap, kbTouch('<kbd>C</kbd> / Y', t('hud.sigButton'), ''));
    this.sigHint = el('div', 'hud-sig-hint hidden', this.sigWrap);

    // Feux de départ
    this.lights = el('div', 'hud-lights hidden', layer);
    for (let i = 0; i < 3; i++) this.lightEls.push(el('i', '', this.lights));
    this.coachEl = el('div', 'hud-start-coach hidden', layer);
    this.coachEl.dataset.testid = 'start-coach';

    this.veil = new DazzleVeil(layer);
    this.coupVeil = new CoupVeil(layer);
    this.fall = new FallHud(layer, tl);
    this.storm = new StormHud(layer, (text) => this.popup(text, '#fff3dc', POPUP_TIME, false, MSG.important));
    this.bass = new BassHud(layer, (text) => this.popup(text, '#ff9ad0', 0.9, false, MSG.trivia));
    this.powers = new PowerHud(layer, shared, CHARACTERS, this.pid);
    this.ranking = el('div', 'hud-ranking', layer);
    this.root = root;
    // Un seul bandeau de score, même à deux sur un écran : celui du HUD principal.
    this.teamBand = secondary ? null : new TeamBand(layer);
    this.teamNotices = new TeamNotices(layer, (text, time) => this.popup(text, '#ffffff', time));
    this.relais = secondary ? null : new RelaisHud(layer, items, this.itemSlot);
    this.conj = secondary ? null : new ConjugaisonHud(layer, pos);
    this.rolesEl = el('div', 'rl-roles fusion hidden', layer);
    this.rolesEl.dataset.testid = 'fusion-roles';
    this.trickLive = el('div', 'hud-trick-live', layer);
    this.glideHint = el('div', 'hud-glide-hint hidden', layer);
    this.popupEl = el('div', 'hud-popup', layer);
    // Sens inverse : en haut (bande hors zone de vision protégée), par-dessus la grappe objet / signature.
    this.wwEl = el('div', 'hud-wrongway hidden', layer);
    this.wwEl.setAttribute('role', 'alert');
    const wwRow = el('div', 'ww-row', this.wwEl);
    el('span', 'ww-icon', wwRow, WRONG_WAY_ICON);
    el('span', 'ww-text', wwRow, t('hud.wrongWay'));
    const wwRow2 = el('div', 'ww-row2', this.wwEl);
    this.wwArrow = el('span', 'ww-arrow', wwRow2, WRONG_WAY_ARROW);
    el('span', 'ww-turn', wwRow2, t('hud.turnBack'));
    this.wwTip = el('span', 'ww-tip hidden', wwRow2, kbTouch(t('hud.resetHint', { key: 'R' }), t('hud.resetTouch'), ''));
    this.fpsEl = el('div', 'hud-fps', shared, '-- FPS');
    this.toastEl = el('div', 'hud-toast', shared);

    this.help = el('div', 'hud-help hidden', shared);
    this.help2 = el('div', 'hud-help hud-help-split hidden', shared);
    this.renderHelp();
    // Réattribution (écran Commandes) ou disposition détectée : l'aide montre toujours les vraies touches.
    if (!secondary) onKeysChange(() => this.renderHelp());
    if (!secondary) el('div', 'hud-help-hint', layer, kbTouch(t('hud.helpHint'), ''));

    this.pause = el(
      'div',
      'overlay pause hidden',
      shared,
      `<div class="title-box"><h1>${t('hud.pause')}</h1><p>${kbTouch(t('pause.kb'), t('pause.touch'))}</p></div>`,
    );
    const pbox = this.pause.firstElementChild as HTMLElement;
    this.pauseNote = el('div', 'pause-note hidden', pbox);
    this.pauseNote.dataset.testid = 'pause-note';
    this.pauseNoteText = el('b', '', this.pauseNote);
    this.pauseNoteText.setAttribute('role', 'status'); // sans le décompte, qui serait relu chaque seconde
    this.pauseNoteHint = el('span', '', this.pauseNote);
    this.pauseGroup = new MenuGroup(this.pause);
    this.pauseMain = el('div', 'pause-main', pbox);
    this.pauseMore = el('div', 'pause-more', pbox);
    const choice = (c: PauseChoice, place: PausePlace, label: string = PAUSE_ENTRIES[c]): void =>
      this.addPauseOption(`pause-${c}`, () => label, () => this.onPauseChoice?.(c), () => this.pauseAvailable?.(c) ?? true, place);
    for (const c of ['resume', 'restart', 'settings', 'menu'] as const) choice(c, 'main');
    choice('review', 'more');
    choice('photo', 'more', `${PAUSE_ENTRIES.photo}${kbTouch(' (F)', '')}`);

    this.results = el('div', 'overlay results hidden', shared);
    const rb = (this.resultsBox = el('div', 'title-box results-box', this.results));
    this.resultsTitle = el('h1', '', rb, RESULTS_TITLE);
    this.teamTable = el('div', 'team-results hidden', rb);
    this.teamTable.dataset.testid = 'team-results';
    this.teamBoard = new TeamBoard(this.results, this.resultsTitle, this.teamTable);
    this.relaisTable = el('div', 'relais-results hidden', rb);
    this.relaisTable.dataset.testid = 'relais-results';
    this.conjTable = el('div', 'conj-results hidden', rb);
    this.conjTable.dataset.testid = 'conj-results';
    const table = el('table', 'results-table', rb);
    this.resultsBody = el('tbody', '', table);
    this.resultsRecords = el('div', 'results-records', rb);
    Object.assign(this.resultsRecords.style, { margin: '10px 0 4px', font: '600 15px/1.5 system-ui, sans-serif', textAlign: 'center' });
    // En ligne : compte à rebours du retour automatique au salon.
    this.resultsNote = el('div', 'results-note hidden', rb);
    this.resultsNote.dataset.testid = 'results-note';
    Object.assign(this.resultsNote.style, { margin: '6px 0 2px', font: '700 15px/1.4 system-ui, sans-serif', textAlign: 'center', color: '#ffd23f' });
    this.resultsCheer = el('div', 'results-cheer hidden', rb);
    this.resultsCheer.dataset.testid = 'results-cheer';
    this.resultsExtra = el('div', 'results-extra', rb);
    const rbtn = el('div', 'menu-buttons', rb);
    const resDefs: [string, ResultsChoice][] = [
      [t('hud.playAgain'), 'replay'],
      [`${t('hud.review')}${kbTouch(' (V)', '')}`, 'review'],
      [TEAM_TEXTS.driver, 'driver'],
      [t('hud.nextTrack'), 'next'],
      [t('ui.menu'), 'menu'],
    ];
    resDefs.forEach(([label, c], i) => {
      const b = el('button', 'menu-btn', rbtn, label);
      b.addEventListener('click', () => this.onResultsChoice?.(c));
      // Vrai mouvement seulement : un pointeur immobile sous le tableau qui s'ouvre ne choisit rien.
      b.addEventListener('mousemove', (e) => {
        if (e.movementX !== 0 || e.movementY !== 0) this.selectResults(i);
      });
      this.resultsButtons.push(b);
    });
    this.driverButton = this.resultsButtons[2];
    this.driverButton.classList.add('hidden');
    this.nextButton = this.resultsButtons[3];
    this.nextButton.dataset.testid = 'results-next';
    this.setNextTrack(false);
    this.selectResults(0);
    this.rootEl = root;
    this.applyMessages(getHudMessages());
    onHudMessagesChange((m) => this.applyMessages(m));
  }

  private rootEl: HTMLElement;
  private readonly pauseGroup: MenuGroup;
  private readonly pauseNote: HTMLElement;
  private readonly pauseNoteText: HTMLElement;
  private readonly pauseNoteHint: HTMLElement;
  private readonly pauseMain: HTMLElement;
  private readonly pauseMore: HTMLElement;
  private readonly pauseOptionDefs: { btn: HTMLButtonElement; visible: () => boolean }[] = [];
  /** Entrée de la pause utile dans la course en cours ? (Game : pas de replay à deux, pas de « Recommencer » en ligne…) */
  pauseAvailable: ((c: PauseChoice) => boolean) | null = null;
  /** Densité des messages courante (Graphismes) ; posée en classe `msg-<mode>` sur la racine du HUD. */
  messages: HudMessages = 'compact';

  private applyMessages(m: HudMessages): void {
    this.messages = m;
    const r = this.rootEl;
    r.classList.toggle('msg-full', m === 'full');
    r.classList.toggle('msg-compact', m === 'compact');
    r.classList.toggle('msg-min', m === 'minimum');
    this.powers.mode = m;
  }

  /**
   * Ajoute une entrée à la pause : `main` = grande (4 au plus hors tutoriel), `more` = petite. Un réglage n'a rien à
   * faire ici : il va dans « Réglages » (`SettingsHub`). `visible` : entrée propre à un mode.
   */
  addPauseOption(cls: string, label: () => string, action: () => void, visible: () => boolean = () => true, place: PausePlace = 'more'): void {
    const b = el('button', `menu-btn pause-opt ${cls} hidden`, place === 'main' ? this.pauseMain : this.pauseMore);
    b.type = 'button';
    b.innerHTML = label();
    this.pauseGroup.add(cls, b, action);
    this.pauseOptionDefs.push({ btn: b, visible });
  }

  private refreshPauseOptions(): void {
    for (const o of this.pauseOptionDefs) o.btn.classList.toggle('hidden', !o.visible());
  }

  /** Aide H : touches et boutons de la manette, à jour. */
  renderHelp(): void {
    this.help.innerHTML = `<h3>${t('hud.controls')}</h3>${controlsHtml()}`;
    this.help2.innerHTML = `<h3>${t('hud.controls2')}</h3>${splitHelpHtml()}`;
  }

  // ── Sens inverse ──
  private readonly wwEl: HTMLElement;
  private readonly wwArrow: HTMLElement;
  private readonly wwTip: HTMLElement;
  private wwShown = false;
  private wwTipShown = false;
  private wwAngle = 9999;
  /** Touche « se replacer » affichée dans l'astuce du sens inverse. */
  private keyReset = 'R';

  private readonly sigKeyEl: HTMLElement;
  /** Touche clavier de signature affichée (solo « C » ; écran partagé : celle du joueur). */
  private keySig = 'C';

  /** Premier vol plané : rappelle comment piquer et planer, jusqu'à ce que le joueur l'ait fait une fois. */
  private updateGlideHint(dt: number, kart: RaceManager['karts'][number]): void {
    if (kart.gliding && kart.glidePosture !== 0 && !this.glideHintDone) {
      this.glideHintDone = true;
      try {
        localStorage.setItem(GLIDE_HINT_KEY, '1');
      } catch {
        /* stockage indisponible */
      }
    }
    if (kart.glideFlight && !this.glideHintDone && this.glideHintTime <= 0) {
      this.glideHintTime = T.GLIDE_HINT_TIME;
      const [d, b] = this.pad ? [t('hud.glideDive', { k: this.pad.r1 }), t('hud.glideBrake', { k: this.pad.l2 })] : isTouchUi() ? [t('touch.drift'), t('touch.brake')] : [this.keyDrift, this.keyBrake];
      this.glideHint.innerHTML = t('hud.glideHint', { d, b });
      this.glideHint.classList.remove('hidden');
    } else if (this.glideHintTime > 0) {
      this.glideHintTime -= dt;
      if (this.glideHintTime <= 0) {
        if (kart.glideFlight) this.glideHintTime = 0.05;
        else this.glideHint.classList.add('hidden');
      }
    }
  }

  /** Touches clavier affichées pour l'objet / la signature (écran partagé : propres à chaque joueur). */
  setKeyLabels(item: string, sig: string, reset?: string, drift?: string, brake?: string): void {
    if (drift) this.keyDrift = drift;
    if (brake) this.keyBrake = brake;
    this.keySig = sig;
    this.keyItem = item;
    if (reset !== undefined) this.keyReset = reset;
    this.showKeys();
  }

  /** Manette prise en main (ou lâchée : null) : ses boutons remplacent les touches et les boutons tactiles. */
  setPad(p: PadButtons | null): void {
    if (p === this.pad) return;
    this.pad = p;
    this.raceLayer.classList.toggle('pad', p !== null);
    this.showKeys();
  }

  private showKeys(): void {
    const p = this.pad;
    this.wwTip.innerHTML = kbTouch(t('hud.resetHint', { key: this.keyReset }), t('hud.resetTouch'), p ? t('hud.resetHint', { key: p.select }) : '');
    this.sigHintKey = '';
    this.sigKeyEl.innerHTML = kbTouch(`<kbd>${this.keySig}</kbd> / Y`, t('hud.sigButton'), p ? `<kbd>${p.top}</kbd>` : '');
    this.powers.keyLabels = p ? { item: p.left, sig: p.top } : { item: t('hud.padItem', { key: this.keyItem }), sig: `${this.keySig} / Y` };
    this.powers.pad = p !== null;
    this.setTtBoosts(this.ttBoosts);
  }

  /** Couche DOM de course de ce HUD (écran partagé : ordre d'empilement). */
  get layer(): HTMLElement {
    return this.raceLayer;
  }

  /** Affiche/masque la couche de course (masquée dans les menus). */
  showRace(v: boolean): void {
    this.raceLayer.classList.toggle('hidden', !v);
    if (!v) this.teamBand?.show(false);
  }

  // ── Contre-la-montre (src/ghost) : boosts restants, fantôme affronté, écart intermédiaire ──
  private ttBox: HTMLElement | null = null;
  private ttBoostsEl: HTMLElement | null = null;
  private ttGhostEl: HTMLElement | null = null;
  private ttSplitEl: HTMLElement | null = null;
  /** Dernier écart intermédiaire affiché (tests e2e). */
  lastSplitText = '';

  /** Mode contre-la-montre (null = course normale) : masque position / classement / objet / signature. */
  setTimeTrial(info: { boosts: number; ghost: string } | null): void {
    this.raceLayer.classList.toggle('tt-mode', info !== null);
    if (!info) {
      this.ttBox?.classList.add('hidden');
      return;
    }
    if (!this.ttBox) {
      if (!document.getElementById('hud-tt-style')) {
        const st = document.createElement('style');
        st.id = 'hud-tt-style';
        st.textContent =
          '.hud-race.tt-mode .hud-pos,.hud-race.tt-mode .hud-ranking,.hud-race.tt-mode .hud-sig,.hud-race.tt-mode .hud-item-slot,.hud-race.tt-mode .hud-item-name{display:none!important}' +
          '.hud-tt{position:absolute;top:14px;left:50%;transform:translateX(-50%);text-align:center;pointer-events:none;font:800 16px/1.35 system-ui,sans-serif;color:#fff;text-shadow:0 2px 3px rgba(0,0,0,.7)}' +
          '.hud-tt-boosts{font-size:20px;color:#7fffd4}.hud-tt-ghost{color:#9fd0ff;font-size:14px}.hud-tt-split{font-size:30px;font-weight:900;opacity:0}';
        document.head.appendChild(st);
      }
      this.ttBox = el('div', 'hud-tt', this.raceLayer);
      this.ttBoostsEl = el('div', 'hud-tt-boosts', this.ttBox);
      this.ttGhostEl = el('div', 'hud-tt-ghost', this.ttBox);
      this.ttSplitEl = el('div', 'hud-tt-split', this.ttBox);
    }
    this.ttBox.classList.remove('hidden');
    if (this.ttGhostEl) this.ttGhostEl.textContent = info.ghost || t('hud.noGhost');
    this.lastSplitText = '';
    this.setTtBoosts(info.boosts);
  }

  private ttBoosts = 0;
  /** Boosts « Petit Turbo de campagne » restants. */
  setTtBoosts(n: number): void {
    this.ttBoosts = n;
    if (this.ttBoostsEl) this.ttBoostsEl.innerHTML = `${t('hud.ttBoost')} ${'▲'.repeat(Math.max(0, n))}${'△'.repeat(Math.max(0, T.TT_BOOSTS - n))} <small class="kb-only">(<kbd>X</kbd>)</small>${this.pad ? `<small class="pad-only">(<kbd>${this.pad.left}</kbd>)</small>` : ''}`;
  }

  /** Écart au fantôme à une porte : vert si en avance (négatif), rouge sinon. */
  showSplit(delta: number): void {
    const e = this.ttSplitEl;
    if (!e) return;
    this.lastSplitText = formatDelta(delta);
    e.textContent = this.lastSplitText;
    e.style.color = delta < 0 ? '#3fe07a' : '#ff5a5a';
    e.getAnimations?.().forEach((a) => a.cancel());
    e.animate?.([{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: T.GHOST_SPLIT_SHOW_TIME * 1000, fill: 'forwards' });
  }

  /**
   * Écran partagé : place la couche de course sur une moitié de l'écran (`inset` CSS, ex. « 0 0 50% 0 »),
   * ou plein écran (`null`). `split` active la mise en page compacte.
   */
  setViewport(inset: string | null, layout: 'none' | 'horizontal' | 'vertical' = 'none', view?: { w: number; h: number }): void {
    const l = this.raceLayer;
    l.style.inset = inset ?? '';
    // Écran partagé : case objet / roulette / signature proportionnelles à la vue (≥ SPLIT_ITEM_SLOT_MIN px).
    if (layout !== 'none' && view) l.style.setProperty('--split-slot', `${splitItemSlot(view.w, view.h)}px`);
    else l.style.removeProperty('--split-slot');
    l.classList.toggle('split', layout !== 'none');
    l.classList.toggle('split-h', layout === 'horizontal');
    l.classList.toggle('split-v', layout === 'vertical');
    // Le bandeau de score unique passe au-dessus des deux vues ; seul, il reste dans la sienne.
    if (this.teamBand) {
      if (layout === 'none') l.insertBefore(this.teamBand.root, this.trickLive);
      else this.root.insertBefore(this.teamBand.root, this.fpsEl);
    }
  }

  /** Record du tour affiché sous le chrono (null = aucun record). */
  setLapRecord(t: number | null): void {
    this.recordTime.textContent = t === null ? '--:--.---' : formatTime(t);
  }

  /**
   * Fin de tour : temps du tour + écart au record (vert « −0.42 » / rouge « +1.10 ») pendant quelques secondes ;
   * nouveau record → bandeau doré « NOUVEAU RECORD DU TOUR ! ».
   */
  showLapResult(lapTime: number, delta: number | null, newRecord: boolean): void {
    const e = this.lapDeltaEl;
    const d = delta === null ? '' : formatDelta(delta);
    this.lastLapDelta = d;
    e.innerHTML = `${formatTime(lapTime)}${d ? ` <span style="color:${delta !== null && delta < 0 ? '#3fe07a' : '#ff5a5a'}">${d}</span>` : ''}`;
    e.style.color = '#ffffff';
    e.classList.remove('hidden');
    this.lapDeltaTimer = 4;
    if (newRecord) this.recordBanner(t('hud.newLapRecord'));
  }

  /** Bandeau doré (records). */
  recordBanner(text: string): void {
    const b = this.recordBannerEl;
    this.lastRecordBanner = text;
    b.textContent = text;
    b.getAnimations?.().forEach((a) => a.cancel());
    b.animate?.(
      [
        { transform: 'scale(0.7)', opacity: 0 },
        { transform: 'scale(1.06)', opacity: 1, offset: 0.1 },
        { transform: 'scale(1)', opacity: 1, offset: 0.85 },
        { transform: 'scale(1)', opacity: 0 },
      ],
      { duration: RECORD_BANNER_TIME * 1000, easing: 'ease-out', fill: 'forwards' },
    );
  }

  /** Résumé des records du tableau final (HTML construit par le Game ; '' = masqué). */
  setResultsRecords(html: string): void {
    this.resultsRecords.innerHTML = html;
    this.resultsRecords.classList.toggle('hidden', html === '');
  }

  /** Grand Prix : rappel du rang au général (HTML court) ; null = masqué (course simple). */
  setGpInfo(html: string | null): void {
    this.gpInfoEl.innerHTML = html ?? '';
    this.gpInfoEl.classList.toggle('hidden', html === null);
    this.ranking.style.marginTop = html === null ? '' : '20px'; // le rappel GP allonge le bloc chrono
  }

  private get replayLabel(): string {
    return this.relaisOn ? RELAIS_TEXTS.replay : this.teams ? TEAM_TEXTS.replay : t('hud.playAgain');
  }

  /** Libellés des 2 boutons du tableau final (Grand Prix : « Résultats du scrutin » / « Quitter »). */
  setResultsLabels(first: string = this.replayLabel, second = t('ui.menu')): void {
    this.resultsButtons[0].textContent = first;
    // « second » = bouton Menu (dernier) — un bouton intermédiaire (« Revoir l'arrivée ») peut s'intercaler.
    this.resultsButtons[this.resultsButtons.length - 1].textContent = second;
  }

  /**
   * Boutons du tableau final en ligne : hôte = « Relancer une course » + « Revenir au salon » ; invité = « Revenir au salon ».
   * `racing` : des joueurs roulent encore → « Regarder la course », et chez l'hôte « Terminer pour tout le monde » remplace les deux autres.
   * 'off' rétablit les boutons solo (Rejouer / Revoir l'arrivée / Menu).
   */
  setResultsOnline(mode: 'off' | 'host' | 'client', racing = false): void {
    if (mode === this.resultsOnline && racing === this.resultsRacing) return;
    const b = this.resultsButtons;
    if (mode === 'off') {
      b[0].textContent = this.replayLabel;
      if (b.length > 2) b[1].textContent = t('hud.reviewFinish');
      b[b.length - 1].textContent = t('ui.menu');
      for (const x of b) x.classList.toggle('hidden', (x === this.driverButton && !this.teams && !this.relaisOn && !this.conjOn) || (x === b[1] && (this.relaisOn || this.conjOn)) || (x === this.nextButton && !this.nextOn));
    } else {
      const last = b[b.length - 1];
      b[0].textContent = racing ? t('hud.endAll') : t('hud.newRace');
      b[0].classList.toggle('hidden', mode !== 'host');
      b[0].dataset.testid = racing ? 'results-end-all' : 'results-relaunch';
      b[1].textContent = t('hud.watch');
      b[1].dataset.testid = 'results-watch';
      b[1].classList.toggle('hidden', !racing);
      this.driverButton.classList.add('hidden');
      this.nextButton.classList.add('hidden');
      last.classList.toggle('hidden', racing && mode === 'host');
      b[b.length - 1].textContent = t('hud.toLobby');
      b[b.length - 1].dataset.testid = 'results-lobby';
    }
    if (mode !== this.resultsOnline) this.setResultsNote('');
    this.resultsOnline = mode;
    this.resultsRacing = racing;
    // Sélection par défaut : jamais « Terminer pour tout le monde ».
    this.selectResults(racing ? 1 : this.firstVisibleResult());
  }

  /** Bouton « Circuit suivant » : course simple hors ligne seulement (le Game le pose après `bind`, qui le retire). */
  setNextTrack(on: boolean): void {
    this.nextOn = on;
    this.nextButton.classList.toggle('hidden', !on);
    this.resultsBox.classList.toggle('has-next', on);
  }

  /** Ligne sous le classement (en ligne : « Retour au salon dans 8 s ») ; '' = masquée. */
  setResultsNote(text: string): void {
    if (this.resultsNote.textContent !== text) this.resultsNote.textContent = text;
    this.resultsNote.classList.toggle('hidden', text === '');
  }

  private firstVisibleResult(): number {
    const i = this.resultsButtons.findIndex((x) => !x.classList.contains('hidden'));
    return i < 0 ? 0 : i;
  }

  /**
   * Associe une nouvelle course : réinitialise caches, classement et tableau final. `locals` : joueurs de ce poste
   * (karts 0..n-1) ; en ligne, les autres humains sont ailleurs. `crewed` : relais, deux joueurs sur le kart 0.
   */
  bind(race: RaceManager, locals = race.humanIds.length, crewed = false): void {
    this.locals = locals;
    this.setNextTrack(false);
    this.veil.clear();
    this.storm.clear();
    this.bass.clear();
    this.glideHintTime = 0;
    this.glideHint.classList.add('hidden');
    this.glideHintDone = glideHintSeen();
    this.lapDeltaTimer = 0;
    this.lapDeltaEl.classList.add('hidden');
    this.lastRecordBanner = '';
    this.lastLapDelta = '';
    this.setResultsRecords('');
    this.coach.reset();
    this.showCoach(null);
    this.resultsCheer.classList.add('hidden');
    this.coinShown = -1;
    const k = race.karts[this.pid] ?? race.playerKart;
    this.last = { mini: k.miniTurboCount, landing: k.landingBoostCount, pad: k.boostPadCount, fail: k.trickFailCount };
    this.cache = freshCache();
    this.ranking.innerHTML = '';
    this.rankShown.length = 0;
    this.lapShown = -1;
    this.rankRows.length = 0;
    for (let i = 0; i < race.racers.length; i++) this.rankRows.push(el('div', 'hud-rank-row', this.ranking));
    this.ranking.classList.toggle('many', race.racers.length > T.RACE_RACERS);
    this.resultsBox.classList.toggle('many', race.racers.length > T.RACE_RACERS);
    this.powers.reset();
    this.posTotal.textContent = ` / ${race.racers.length}`;
    if (this.teams !== race.teams) {
      this.teams = race.teams;
      this.raceLayer.classList.toggle('teams', race.teams);
      this.resultsBox.classList.toggle('teams', race.teams);
      this.teamTable.classList.toggle('hidden', !race.teams);
      this.driverButton.classList.toggle('hidden', !race.teams || this.resultsOnline !== 'off');
      if (!race.teams) this.resultsTitle.textContent = RESULTS_TITLE;
      if (this.resultsOnline === 'off') this.resultsButtons[0].textContent = race.teams ? TEAM_TEXTS.replay : t('hud.playAgain');
    }
    if (this.relaisOn !== race.relais) {
      this.relaisOn = race.relais;
      this.resultsBox.classList.toggle('relais', race.relais);
      this.relaisTable.classList.toggle('hidden', !race.relais);
      this.resultsButtons[1].classList.toggle('hidden', race.relais || this.resultsOnline !== 'off');
      this.driverButton.classList.toggle('hidden', !(race.teams || race.relais) || this.resultsOnline !== 'off');
      this.driverButton.textContent = race.relais ? RELAIS_TEXTS.driver : TEAM_TEXTS.driver;
      if (!race.relais && !race.teams) this.resultsTitle.textContent = RESULTS_TITLE;
      if (this.resultsOnline === 'off') this.resultsButtons[0].textContent = this.replayLabel;
    }
    this.bindConj(race);
    this.raceLayer.classList.toggle('no-sig', race.track.signatures === false);
    // La Veste Retournée ne défile qu'en Coalitions, la Fusion que là où elle existe.
    this.rollKinds = (race.track.allowedItems ?? ITEM_KINDS).filter((k) => (k !== 'trahison' || race.teams) && (k !== 'fusion' || race.fusion));
    this.powers.duo = this.locals > 1;
    this.relais?.bind(race, crewed);
    this.teamBand?.bind(race.teams ? this.localRacers(race) : []);
    this.teamNotices.bind(race, this.pid);
    this.gate.reset();
    this.splitHelp = race.humanIds.length > 1 || crewed;
    this.showSignature((race.racers[this.pid] ?? race.player).character);
    this.sigHintTime = 0;
    this.sigHint.classList.add('hidden');
    this.hideResults();
  }

  /** Mode Conjugaison : ses boutons de fin, son bilan, et le silence de tout ce qui distrairait de la question. */
  private bindConj(race: RaceManager): void {
    const on = race.conjugaison !== null;
    this.conjRecord = false;
    if (on !== this.conjOn) {
      this.conjOn = on;
      this.raceLayer.classList.toggle('conj-mode', on);
      this.root.classList.toggle('conj-on', on);
      if (this.news) this.news.muted = on;
      this.resultsBox.classList.toggle('conj', on);
      this.conjTable.classList.toggle('hidden', !on);
      const offline = this.resultsOnline === 'off';
      this.resultsButtons[1].classList.toggle('hidden', on || race.relais || !offline);
      this.driverButton.classList.toggle('hidden', !(on || race.teams || race.relais) || !offline);
      if (on) this.driverButton.textContent = CONJ_TEXTS.driver;
      else {
        this.driverButton.textContent = race.relais ? RELAIS_TEXTS.driver : TEAM_TEXTS.driver;
        if (!race.relais && !race.teams) this.resultsTitle.textContent = RESULTS_TITLE;
      }
      if (offline) this.resultsButtons[0].textContent = this.replayLabel;
    }
    this.conj?.bind(race);
  }

  /** Nom et pictogramme du pouvoir (au départ, puis à chaque relais). */
  private showSignature(c: CharacterDef): void {
    const sig = c.signature;
    this.sigOwner = c.id;
    this.sigName.textContent = sigName(c);
    this.sigIcon.innerHTML = signatureIconSvg(sig.icon, 26);
    this.sigHintText = sigShort(c);
    this.sigHintKey = '';
  }

  /** Tutoriel : pas de tableau final (l'écran de fin du tutoriel le remplace). */
  suppressResults = false;

  get resultsOpen(): boolean {
    return this.resultsShown;
  }

  showPause(v: boolean): void {
    this.pause.classList.toggle('hidden', !v);
    if (v) {
      this.refreshPauseOptions();
      this.pauseGroup.select(this.pauseLocked ? 'pause-settings' : 'pause-resume');
    } else this.setPauseInfo(null);
  }

  private pauseLocked = false;
  /** Pause en ligne : qui l'a demandée, et si ce poste peut reprendre (null = pause hors ligne). */
  setPauseInfo(info: PauseInfo | null): void {
    const b = this.pauseOptionDefs[0].btn;
    const put = (e: HTMLElement, t: string): void => {
      if (e.textContent !== t) e.textContent = t;
    };
    put(this.pauseNoteText, info?.text ?? '');
    put(this.pauseNoteHint, info?.hint ?? '');
    put(b, info?.resume ?? PAUSE_ENTRIES.resume);
    this.pause.classList.toggle('online', info !== null);
    this.pauseNote.classList.toggle('hidden', info === null);
    const locked = info?.locked === true;
    if (locked === this.pauseLocked) return;
    this.pauseLocked = locked;
    b.classList.toggle('locked', locked);
    b.setAttribute('aria-disabled', String(locked));
    this.pauseGroup.select(locked ? 'pause-settings' : 'pause-resume');
  }
  /** Note en tête du menu de pause (manette débranchée) ; effacée à la reprise. */
  setPauseNote(text: string, hint: string): void {
    this.pauseNoteText.textContent = text;
    this.pauseNoteHint.textContent = hint;
    this.pauseNote.classList.remove('hidden');
  }

  toggleHelp(): void {
    const open = this.help.classList.contains('hidden') && this.help2.classList.contains('hidden');
    this.help.classList.toggle('hidden', !open || this.splitHelp);
    this.help2.classList.toggle('hidden', !open || !this.splitHelp);
  }
  /** Course à plusieurs humains : l'aide H montre les commandes J1/J2. */
  private splitHelp = false;

  private selectResults(i: number): void {
    this.resultsSel = i;
    this.resultsButtons.forEach((b, j) => b.classList.toggle('selected', j === i));
  }

  /** Navigation clavier / manette dans le menu pause. */
  pauseNav(a: MenuAction): void {
    this.pauseGroup.nav(a);
  }
  /** Navigation dans le tableau final. */
  resultsNav(a: MenuAction): void {
    const n = this.resultsButtons.length;
    // Bilan de Conjugaison : haut et bas font défiler les fautes, gauche et droite choisissent le bouton.
    if (this.conjOn && (a === 'up' || a === 'down')) {
      this.conjTable.querySelector('.cj-review')?.scrollBy({ top: a === 'up' ? -70 : 70 });
      return;
    }
    if (a === 'up' || a === 'left' || a === 'down' || a === 'right') {
      const d = a === 'up' || a === 'left' ? n - 1 : 1;
      let i = this.resultsSel;
      for (let k = 0; k < n; k++) {
        i = (i + d) % n;
        if (!this.resultsButtons[i].classList.contains('hidden')) break;
      }
      this.selectResults(i);
    } else if (a === 'confirm') this.resultsButtons[this.resultsSel].click();
  }

  /** L'autre joueur du même écran (partagé). */
  private sharedScreen(id: number): boolean {
    return id < 2 && id !== this.pid && this.raceLayer.classList.contains('split');
  }

  /** Alerte affichée ailleurs qu'au message court (cage, sens inverse, coup reçu) : les messages moins importants se taisent. */
  private get alert(): MessageLevel {
    return this.cageShown !== 0 || this.wwShown ? MSG.vital : this.powers.danger ? MSG.important : MSG.trivia;
  }

  /**
   * Message court au centre, abandonné si un plus important est affiché. `always` : montré même en Conjugaison, où les
   * autres messages concurrenceraient la question.
   */
  popup(text: string, color = '#ffd23f', time = POPUP_TIME, always = false, level: MessageLevel = MSG.normal): void {
    if (this.conjOn && !always) return;
    const compact = this.messages !== 'full';
    if (!this.gate.offer(level, time, compact ? this.alert : MSG.trivia, compact ? TRIVIA_CALM : 0)) return;
    if (compact && level >= MSG.important) this.powers.dropQuip();
    const p = this.popupEl;
    p.textContent = text;
    p.style.setProperty('--n', String(text.length)); // phrase longue : corps réduit (hudLayout.css)
    p.style.color = color;
    replayAnimation(
      p,
      [
        { transform: 'translate(-50%, 0) scale(0.6)', opacity: 0 },
        { transform: 'translate(-50%, 0) scale(1.08)', opacity: 0.9, offset: 0.15 },
        { transform: 'translate(-50%, 0) scale(1)', opacity: 0.85, offset: 0.7 },
        { transform: 'translate(-50%, -10px) scale(1)', opacity: 0 },
      ],
      { duration: time * 1000, easing: 'ease-out', fill: 'forwards' },
    );
  }

  /** Message court dans le journal (bas droite, 3 lignes). */
  feedMessage(text: string, color = '#ffffff'): void {
    this.powers.journalLine(text, color);
  }

  /** v0.2.3 — Sous-titre de voix (bas centre), branché sur `voice.onSubtitle` quand src/audio/Voice.ts existe. */
  /** `quip` : simple pique d'un pilote ; en messages compacts, elle s'efface devant une alerte ou un message important. */
  showSubtitle(speaker: string, text: string, dur = 2.5, quip = false): void {
    if (quip && this.messages !== 'full' && Math.max(this.alert, this.gate.current) >= MSG.important) return;
    this.powers.showSubtitle(speaker, text, dur, quip);
  }

  /** Durée du message court ; appelé aussi dans les menus, où le reste du HUD dort. */
  updateToast(dt: number): void {
    if (this.toastTimer <= 0) return;
    this.toastTimer -= dt;
    if (this.toastTimer <= 0) this.toastEl.classList.remove('show');
  }

  toast(text: string): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    this.toastTimer = 3;
  }

  /** Réagit à un évènement de course (messages pour le joueur, fil pour les rivaux). `hit` : racerId = attaquant, targetId = victime. */
  onEvent(e: GameEvent, race: RaceManager): void {
    const r = race.racers[e.racerId];
    switch (e.type) {
      case 'countdown':
        if (e.label === 'GO !') this.popup(race.laps === 1 ? t('hud.goSingle') : t('ev.go'), '#3fd16b', POPUP_TIME, true, MSG.vital);
        break;
      case 'hit':
        if (e.targetId === this.pid && e.effect?.kind === 'dazzle') this.veil.start(e.effect.duration);
        else if (e.targetId === this.pid && e.effect?.kind === 'boostCut') this.popup(t('hud.boostCut'), '#19d24b', POPUP_TIME, false, MSG.vital);
        else if (e.targetId === this.pid) this.popup(t('hud.hit'), '#ff5a5a', POPUP_TIME, false, MSG.vital);
        break;
      case 'shieldBlock':
        // racerId = kart protégé, targetId = source du coup
        if (e.racerId === this.pid && e.label !== CAGE_LABEL) this.popup(t('hud.shield'), '#3fa9ff', POPUP_TIME, false, MSG.important);
        break;
      case 'signature': {
        const label = e.label ? eventLabel(e.label) : r ? sigName(r.character) : t('hud.signature');
        if (e.racerId === this.pid) this.popup(r?.character.id === 'macron' ? t('hud.emt') : label, '#c04bff');
        break;
      }
      case 'boost':
        if (e.racerId === this.pid && e.label) {
          const refused = e.label.startsWith('Calé') || e.label === VALISE_REFUSED || e.label === TRAHISON_REFUSED || e.label === FUSION_REFUSED || e.label === REVOLUTION_REFUSED || e.label === COUP_REFUSED;
          this.popup(eventLabel(e.label), refused ? '#ff5a5a' : e.power === 'valise' ? '#ffd23f' : '#7fffd4', e.power === 'valise' ? 1.6 : POPUP_TIME, false, refused ? MSG.important : MSG.normal);
        }
        else if (e.power === 'valise' && e.label && this.sharedScreen(e.racerId)) this.popup(`${t(e.racerId ? 'player.short2' : 'player.short1')} : ${eventLabel(e.label)}`, '#ffd23f', POPUP_TIME, false, MSG.trivia);
        break;
      case 'cage':
        if (e.racerId !== this.pid && e.count === 1 && this.sharedScreen(e.racerId)) this.popup(`${t(e.racerId ? 'player.short2' : 'player.short1')} : ${t('ev.cage')}`, '#ffd23f', POPUP_TIME, false, MSG.trivia);
        break;
      case 'coup':
        // Coup d'État : place échangée (1), ou abandonné, objet gardé (0).
        if (e.count === 1 && e.racerId === this.pid) this.popup(t('ev.coupTop'), '#ffd23f', COUP_SHOW_TIME, false, MSG.vital);
        else if (e.count === 1 && e.targetId === this.pid) this.popup(t('ev.coupLost'), '#ff8a5a', COUP_SHOW_TIME, false, MSG.vital);
        else if (e.count === 0 && e.racerId === this.pid && e.label) this.popup(eventLabel(e.label), '#ff5a5a', POPUP_TIME, false, MSG.important);
        break;
      case 'lap':
        if (e.racerId === this.pid) this.popup(e.label ? eventLabel(e.label) : t('ev.lap', { n: r?.lap ?? 1, total: race.laps }), '#ffffff', POPUP_TIME, false, r && r.lap >= race.laps ? MSG.vital : MSG.important);
        break;
      case 'toll':
        if (e.racerId === this.pid && e.count === TOLL_PAID) this.popup(t('ev.tollPaid'), '#ffd23f');
        else if (e.racerId === this.pid && e.count === TOLL_WET) this.popup(t('ev.tollWet'), '#8fdcff');
        break;
      case 'fall':
        if (e.racerId === this.pid && e.fall) this.popup(fallText(e.fall), '#ffffff', T.FALL_FLAG_TIME, false, MSG.important);
        break;
      case 'hard':
        if (e.racerId === this.pid && e.hard) this.popup(t(HARD_TEXT[e.hard]), e.hard === 'ok' ? '#ffd23f' : '#ff8a5a', T.HARD_POPUP_TIME, false, MSG.important);
        break;
      case 'flag':
        if (e.racerId === this.pid) {
          // Premier drapeau de la course : on dit à quoi il sert ; ensuite, message court.
          const why = e.count === 1 && (r?.lap ?? 1) === 1 ? flagText(race.falls) : null;
          this.popup(why ?? t('hud.flagReached'), '#ffd23f', why ? T.FALL_FLAG_HELP_TIME : POPUP_TIME, false, why ? MSG.important : MSG.normal);
        }
        break;
      case 'relais':
        if (e.relais) this.relais?.onStep(e.relais, race);
        break;
      case 'finish':
        if (e.racerId === this.pid) this.popup(t('hud.finish', { rank: ordinal(race.racers[this.pid].rank) }), '#ffd23f', POPUP_TIME, true, MSG.vital);
        break;
    }
    this.powers.onEvent(e, race);
    this.news?.onEvent(e);
  }

  private updateFusion(race: RaceManager): void {
    const f = race.fusion;
    const on = !!f && this.locals > 1 && f.phase !== 'idle' && f.front < this.locals && f.rear < this.locals;
    const front = on ? f.front : -1;
    if (front === this.rolesFront) return;
    this.rolesFront = front;
    this.rolesEl.classList.toggle('hidden', !on);
    if (!on) return;
    const tag = (i: number): string => `<b class="p${i + 1}">${playerTag(i)}</b>`;
    this.rolesEl.innerHTML = t('hud.fusionRoles', { a: tag(f.front), b: tag(f.rear) });
  }

  update(dt: number, race: RaceManager, fps: number): void {
    this.conj?.update(race);
    this.powers.update(dt, race);
    this.veil.update(dt);
    this.news?.update(dt, race);
    const c = this.cache;
    const pid = race.racers[this.pid] ? this.pid : 0;
    const kart = race.karts[pid];
    const player = race.racers[pid];
    this.fall.update(race, pid);
    this.storm.update(dt, race, pid);
    this.bass.update(race, pid);
    this.updateFusion(race);

    const speed = Math.round(kart.speedKmh).toString();
    if (speed !== c.speed) setText(this.speedNum, (c.speed = speed));
    const boost = kart.boostTime > 0;
    if (boost !== c.boost) this.boostEl.classList.toggle('on', (c.boost = boost));
    const coins = player.coins ?? 0;
    if (coins !== this.coinShown) {
      const lost = this.coinShown >= 0 && coins < this.coinShown;
      this.coinShown = coins;
      setText(this.coinEl, `🪙 × ${coins}/${T.COIN_MAX}`);
      this.coinEl.classList.toggle('max', coins >= T.COIN_MAX);
      replayAnimation(
        this.coinEl,
        lost
          ? [{ color: '#ff5a5a', opacity: 1 }, { opacity: 0.2 }, { opacity: 1 }, { opacity: 0.2 }, { color: '#ffd23f', opacity: 1 }]
          : [{ transform: 'scale(1.3)' }, { transform: 'scale(1)' }],
        { duration: lost ? 700 : 220, easing: 'ease-out' },
      );
    }

    // Chrono en marche : 20 écritures par seconde suffisent à l'œil ; arrêt, départ et nouveau tour sont immédiats.
    const running = race.phase !== 'countdown' && !player.finished;
    const lapTime = race.phase === 'countdown' ? 0 : player.finished ? race.lastLapOf(pid) : race.currentLapTime(pid);
    if (!running || lapTime === null || !(lapTime >= this.lapShown && lapTime < this.lapShown + LAP_REFRESH)) {
      this.lapShown = running && lapTime !== null ? lapTime : -1;
      const lt = formatTime(lapTime);
      if (lt !== c.lap) setText(this.lapTime, (c.lap = lt));
    }
    const bt = formatTime(race.bestLapOf(pid));
    if (bt !== c.best) setText(this.bestTime, (c.best = bt));
    const ln = Math.min(player.lap, race.laps) * 100 + race.laps;
    if (ln !== c.lapN) {
      c.lapN = ln;
      setText(this.lapNum, t('ev.lap', { n: Math.min(player.lap, race.laps), total: race.laps }));
    }
    const pos = ordinal(player.rank);
    if (pos !== c.pos) {
      setText(this.posNum, (c.pos = pos));
      if (this.teams) setText(this.posTotal, ` · ${pts(teamPoints(player.rank))}`);
    }

    // Compteur FPS rafraîchi à 4 Hz (sinon une écriture DOM par frame pour une valeur illisible).
    this.fpsTimer -= dt;
    if (this.fpsTimer <= 0) {
      this.fpsTimer = FPS_REFRESH;
      const f = `${Math.round(fps)} FPS`;
      if (f !== c.fps) setText(this.fpsEl, (c.fps = f));
    }

    // Jauge de drift
    const lvl = kart.drifting ? kart.driftLevel : -1;
    if (lvl !== c.drift) {
      c.drift = lvl;
      this.driftWrap.classList.toggle('active', lvl >= 0);
      const col = levelColor(lvl);
      this.driftFill.style.background = col;
      this.driftWrap.style.setProperty('--glow', col);
      this.driftLabel.textContent = lvl > 0 ? `${LEVEL_CHEVRONS[lvl]} DRIFT ${LEVEL_CHEVRONS[lvl]}` : 'DRIFT';
    }
    const w = kart.drifting ? `${Math.min(100, (kart.driftCharge / T.DRIFT_LEVEL3) * 100).toFixed(0)}%` : '0%';
    if (w !== c.driftW) this.driftFill.style.width = c.driftW = w;

    // Figures en l'air
    // -1 = parachute, sinon numéro de la figure en cours (0 = rien).
    const tr = kart.gliding && kart.glideTime < T.GLIDE_TITLE_TIME ? -1 : kart.airborne ? kart.trickCount + (kart.trickActive ? 1 : 0) : 0;
    if (tr !== c.trick) {
      c.trick = tr;
      setText(this.trickLive, tr < 0 ? t('hud.glide') : tr > 0 ? t('hud.trick', { n: tr }) : '');
    }

    this.updateGlideHint(dt, kart);

    // Slot d'objet + roulette
    let itemKey = '';
    let kind: ItemKind | null = player.item;
    if (!kind && player.rouletteTime > 0) {
      this.rouletteTick -= dt;
      if (this.rouletteTick <= 0) {
        this.rouletteTick = 0.07;
        this.rouletteIdx = (this.rouletteIdx + 1) % this.rollKinds.length;
      }
      kind = this.rollKinds[this.rouletteIdx % this.rollKinds.length];
      itemKey = `r:${kind}`;
    } else if (kind) itemKey = kind === 'valise' && suitcaseSure(race.track, race.racers.indexOf(player)) ? 'i:valise:sure' : `i:${kind}`;
    // Veste Retournée en main : le score qu'on aurait, avant d'appuyer (recalculé seulement quand il change).
    let after = -1;
    if (player.item === 'trahison') {
      const me = race.racers.indexOf(player);
      const bot = turncoatBot(race.racers, me);
      if (bot >= 0) after = teamScoreAfter(race.racers, me, bot, 'gauche') * 100 + teamScoreAfter(race.racers, me, bot, 'droite');
    }
    if (itemKey !== c.item) {
      c.item = itemKey;
      const rolling = itemKey.startsWith('r:');
      if (kind) {
        const info = ITEM_INFO[kind];
        this.itemIcon.innerHTML = info.icon;
        this.itemIcon.style.color = info.color;
        this.itemName.textContent = rolling ? '…' : info.name;
      } else {
        this.itemIcon.textContent = '';
        this.itemName.textContent = '';
      }
      // Valise en main : le pari s'affiche en grand, avant l'appui.
      const bet = !rolling && kind === 'valise';
      this.oddsEl.classList.toggle('hidden', !bet);
      this.itemSlot.classList.toggle('bet', bet);
      if (bet) {
        const sure = itemKey.endsWith(':sure');
        this.itemIcon.innerHTML = suitcaseHeldSvg();
        this.oddsEl.innerHTML = suitcaseOddsSvg(sure);
        this.itemName.textContent = t(sure ? 'hud.oddsSure' : 'hud.odds');
      }
      this.itemSlot.classList.toggle('rolling', rolling);
      this.itemSlot.classList.toggle('full', itemKey.startsWith('i:'));
      this.itemAfter = -1;
      this.itemName.classList.remove('after');
    }
    if (after !== this.itemAfter) {
      this.itemAfter = after;
      this.itemName.classList.toggle('after', after >= 0);
      this.itemName.textContent = after >= 0 ? t('hud.turncoat', { g: Math.floor(after / 100), d: after % 100 }) : kind ? ITEM_INFO[kind].name : '';
    }

    // Cage dorée : compte à rebours ; objet et pouvoir gardés, grisés
    // Révolution annoncée (−1) : pourquoi moi, et combien de temps ; objet encore utilisable (bouclier…)
    // Coup d'État annoncé (< −1 : secondes, rôle et adversaire) : les deux concernés savent quand, et contre qui.
    const me = race.racers.indexOf(player);
    const coup = getHazards(race.track)?.coup;
    const coupOn = coup !== undefined && coup.phase !== 'idle' && (coup.by === me || coup.target === me);
    this.coupVeil.set(coup ? coup.veil(me) : 0);
    const cage = kart.cageTime <= 0 && coupOn ? -2 - Math.ceil(coup.left) - (coup.by === me ? 10 : 0) - 100 * (coup.target + 1) : kart.cageTime > 0 ? Math.ceil(kart.cageTime) : suitcaseCode(race.track, race.racers.indexOf(player)) === SUITCASE_WARN ? -1 : 0;
    if (cage !== this.cageShown) {
      this.raceLayer.classList.toggle('caged', cage > 0);
      this.cageEl.classList.toggle('hidden', cage === 0);
      this.cageEl.classList.toggle('warn', cage < 0);
      if (cage < -1 && coup) {
        const o = race.racers[coup.by === me ? coup.target : coup.by];
        const who = escHtml(o.displayName ?? o.character.name);
        const n = Math.ceil(coup.left);
        this.cageEl.innerHTML = `<span>${n > 0 ? t('hud.coupIn', { n }) : t('hud.coupSoon')}</span><small>${t(coup.by === me ? 'hud.coupYou' : 'hud.coupBy', { who })}</small>`;
      } else if (cage < 0) this.cageEl.innerHTML = `<span>${t('hud.revWarn', { s: fmtS(REVOLUTION_CAGE_TIME) })}</span><small>${t('hud.revWhy')}</small>`;
      if (cage > 0) this.cageEl.innerHTML = t('hud.caged', { n: '#' }).replace('#', `<b>${cage}</b>`);
      this.cageShown = cage;
    }

    // Vague de paix : objet et pouvoir retenus, pas perdus
    const truce = truced(race.track, race.racers.indexOf(player));
    if (truce !== this.truceShown) {
      this.truceShown = truce;
      this.raceLayer.classList.toggle('truced', truce);
      this.truceBadge.classList.toggle('hidden', !truce);
    }

    // Jauge de signature
    if (player.character.id !== this.sigOwner) this.showSignature(player.character);
    const sw = `${(Math.min(1, player.signatureCharge) * 100).toFixed(0)}%`;
    if (sw !== c.sigW) this.sigFill.style.width = c.sigW = sw;
    const ready = player.signatureCharge >= 1;
    if (ready !== c.sigReady) {
      // jauge devenue pleine : « C : <ligne courte> » pendant SIG_READY_HINT_TIME, puis pictogramme + touche seuls
      if (ready) this.sigHintTime = SIG_READY_HINT_TIME;
      if (!ready) this.sigHintTime = 0;
      this.sigWrap.classList.toggle('ready', (c.sigReady = ready));
    }
    if (this.sigHintTime > 0) {
      this.sigHintTime = Math.max(0, this.sigHintTime - dt);
      const key = this.pad ? this.pad.top : isTouchUi() ? t('touch.signature') : this.keySig;
      if (key !== this.sigHintKey) {
        this.sigHintKey = key;
        this.sigHint.textContent = t('hud.sigHint', { key, text: this.sigHintText });
      }
    }
    const showHint = this.sigHintTime > 0;
    if (showHint === this.sigHint.classList.contains('hidden')) this.sigHint.classList.toggle('hidden', !showHint);

    // Feux : 3 rouges qui s'allument une seconde chacun, puis vert
    let lights = -1;
    if (race.phase === 'countdown') lights = Math.max(0, Math.min(3, T.COUNTDOWN_LIGHTS - Math.ceil(-race.raceTime) + 1));
    else if (race.raceTime < 1 && !race.skippedCountdown) lights = 4;
    if (lights !== c.lights) {
      c.lights = lights;
      this.lights.classList.toggle('hidden', lights < 0);
      this.lights.classList.toggle('go', lights === 4);
      for (let i = 0; i < 3; i++) this.lightEls[i].classList.toggle('on', lights === 4 || i < lights);
    }

    this.showCoach(race.demo ? null : this.coach.update(dt, race.phase === 'countdown', race.startOutcomes[pid], this.canPressGas));

    this.gate.update(dt);
    if (this.teams) {
      this.teamBand?.update(dt, race.racers, lights < 0 && !this.resultsShown);
      this.teamNotices.update(race, player, this.gate.free && (this.messages === 'full' || this.alert <= MSG.normal));
    }

    // Mini-classement
    const o = race.order;
    let key = '';
    for (let i = 0; i < o.length; i++) key += rankId(race.racers[o[i]]) + ',';
    if (key !== c.rankKey) {
      c.rankKey = key;
      for (let i = 0; i < o.length; i++) {
        const r = race.racers[o[i]];
        const row = this.rankRows[i];
        if (this.rankShown[i] === rankId(r)) continue;
        this.rankShown[i] = rankId(r);
        row.innerHTML = `<b>${i + 1}</b>${r.team ? teamChip(r.team) : `<i style="background:${hexColor(r.character.colors.body)}"></i>`}${lastNameOf(r.character.name)}${humanTag(race, r.id)}`;
        const mine = this.teams ? this.isMe(race, r) : r.id < this.locals;
        row.classList.toggle('me', mine);
        row.classList.toggle('human', !mine && this.isMe(race, r));
        row.classList.toggle('bot', !r.isPlayer && race.humanIds.length > 1);
      }
    }

    // Sens inverse : pictogramme + « SENS INVERSE ! » clignotant, flèche du bon sens, astuce après WRONG_WAY_TIP_TIME s.
    const ww = race.phase === 'racing' && !player.finished && race.isWrongWay(pid);
    if (ww !== this.wwShown) {
      this.wwShown = ww;
      this.wwEl.classList.toggle('hidden', !ww);
      this.raceLayer.classList.toggle('ww-on', ww);
      if (!ww) this.wwAngle = 9999;
    }
    if (ww) {
      // Angle (écran, sens horaire depuis le haut) du sens de la course vu du kart.
      const tg = kart.trackTangent;
      const fx = Math.sin(kart.yaw);
      const fz = Math.cos(kart.yaw);
      const ahead = tg.x * fx + tg.z * fz;
      const side = tg.x * -fz + tg.z * fx; // composante sur la droite du kart
      const deg = Math.round((Math.atan2(side, ahead) * 180) / Math.PI / 5) * 5;
      if (deg !== this.wwAngle) {
        this.wwAngle = deg;
        this.wwArrow.style.transform = `rotate(${deg}deg)`;
      }
      const tip = race.wrongWayTime(pid) >= T.WRONG_WAY_TIP_TIME;
      if (tip !== this.wwTipShown) {
        this.wwTipShown = tip;
        this.wwTip.classList.toggle('hidden', !tip);
      }
    } else if (this.wwTipShown) {
      this.wwTipShown = false;
      this.wwTip.classList.add('hidden');
    }

    // Popups évènementiels du kart du joueur
    const l = this.last;
    if (kart.miniTurboCount !== l.mini) {
      l.mini = kart.miniTurboCount;
      this.popup(TURBO_POPUPS[kart.lastMiniTurboLevel], levelColor(kart.lastMiniTurboLevel), POPUP_TIME, false, MSG.trivia);
    }
    if (kart.landingBoostCount !== l.landing) {
      l.landing = kart.landingBoostCount;
      this.popup(
        kart.lastLandingPerfect ? t('hud.perfect', { n: kart.lastLandingTricks }) : t('hud.trickDone', { n: kart.lastLandingTricks }),
        '#ffd23f',
      );
    }
    if (kart.boostPadCount !== l.pad) {
      l.pad = kart.boostPadCount;
      this.popup(t('hud.boost'), '#7fffd4', POPUP_TIME, false, MSG.trivia);
    }
    if (kart.trickFailCount !== l.fail) {
      l.fail = kart.trickFailCount;
      this.popup(t('hud.missed'), '#ff5a5a');
    }

    // Tableau final
    if (race.resultsVisible && !race.demo && !this.suppressResults) {
      if (!this.resultsShown) {
        this.resultsShown = true;
        this.results.classList.remove('hidden');
        this.selectResults(this.resultsRacing ? 1 : this.firstVisibleResult());
        this.resultsTimer = 0;
        this.showCheer(race);
        this.onResultsShown?.();
      }
      this.resultsTimer -= dt;
      if (this.resultsTimer <= 0) {
        this.resultsTimer = 0.25;
        this.renderResults(race);
      }
    }

    if (this.lapDeltaTimer > 0) {
      this.lapDeltaTimer -= dt;
      if (this.lapDeltaTimer <= 0) this.lapDeltaEl.classList.add('hidden');
    }
    this.updateToast(dt);
  }

  private showCoach(view: CoachView): void {
    if (view === this.coachShown) return;
    this.coachShown = view;
    this.coachEl.classList.toggle('hidden', view === null);
    if (view === null) return;
    this.coachEl.textContent = t(COACH_TEXT[view]);
    this.coachEl.dataset.kind = view;
  }

  /** Mot aux deux derniers d'une course normale (ni contre-la-montre (kart seul), ni équipes, relais, Conjugaison, bataille). */
  private showCheer(race: RaceManager): void {
    const normal = !race.conjugaison && !this.teams && !this.relaisOn && !race.rules;
    const n = race.order.length;
    const last = normal && n >= CHEER_MIN_RACERS ? this.localRacers(race).filter((r) => race.order.indexOf(r.id) >= n - 2) : [];
    this.resultsCheer.classList.toggle('hidden', last.length === 0);
    if (last.length === 0) return;
    // À deux sur le même écran : on dit à qui l'on parle quand un seul des deux est concerné.
    const who = this.localRacers(race).length > 1 && last.length === 1 ? `${t(last[0].id ? 'player.short2' : 'player.short1')} : ` : '';
    this.resultsCheer.textContent = who + t(CHEERS[cheerTurn++ % CHEERS.length]);
  }

  private conjHtml = '';
  private resultsHtml = '';

  private renderResults(race: RaceManager): void {
    if (this.teams) {
      this.teamBoard.render(race, this.localRacers(race));
      return;
    }
    if (this.relaisOn) {
      const t = relaisResults(race);
      if (this.resultsTitle.textContent !== t.title) this.resultsTitle.textContent = t.title;
      if (this.relaisTable.innerHTML !== t.html) this.relaisTable.innerHTML = t.html;
      return;
    }
    if (race.conjugaison) {
      const t = conjResults(race, race.conjugaison, this.conjRecord);
      if (this.resultsTitle.textContent !== t.title) this.resultsTitle.textContent = t.title;
      if (this.conjHtml !== t.html) this.conjTable.innerHTML = this.conjHtml = t.html;
      return;
    }
    let html = '';
    const o = race.order;
    for (let i = 0; i < o.length; i++) {
      const r = race.racers[o[i]];
      const time = r.finished ? `${race.isEstimated(r.id) ? '~' : ''}${formatTime(r.finishTime)}` : t('hud.racing');
      html += `<tr class="${this.isMe(race, r) ? `me me-p${r.id + 1}` : !r.isPlayer && race.humanIds.length > 1 ? 'bot' : ''}"><td>${ordinal(i + 1)}</td><td><i style="background:${hexColor(
        r.character.colors.body,
      )}"></i>${r.character.name}${humanTag(race, r.id)}</td><td>${time}</td><td class="res-coins">🪙 ${r.coins ?? 0}</td></tr>`;
    }
    if (html !== this.resultsHtml) this.resultsBody.innerHTML = this.resultsHtml = html;
  }

  /** Ligne surlignée. Au-delà de 8 karts presque tous sont humains : seuls les joueurs de ce poste le sont, sinon on ne se retrouve plus. */
  private isMe(race: RaceManager, r: RacerState): boolean {
    return this.teams || race.racers.length > T.RACE_RACERS ? r.id < this.locals : r.isPlayer;
  }

  /** Joueurs de ce poste : les autres humains d'une course en ligne n'en sont pas. */
  private localRacers(race: RaceManager): RacerState[] {
    return race.racers.slice(0, Math.min(this.locals, race.humanIds.length));
  }

  hideResults(): void {
    this.resultsShown = false;
    this.teamBoard.reset();
    this.results.classList.add('hidden');
  }
}

/** Clé d'une ligne du mini-classement : le kart, et en relais le pilote en piste, en Coalitions le camp. */
function rankId(r: RacerState): number {
  return r.id * 2 + (r.relais ? r.relais.active : r.team === 'droite' ? 1 : 0);
}

/**
 * Distinction humains / bots quand il y a plusieurs humains (écran partagé, en ligne) :
 * humain = « 👤 pseudo » (ou J1/J2) à sa couleur ; bot = petite icône 🤖 discrète.
 */
function humanTag(race: RaceManager, id: number): string {
  const n = race.humanIds?.length ?? 1;
  const assist = race.assisted?.[id] ? ASSIST_BADGE : '';
  if (n <= 1) return assist;
  const r = race.racers[id];
  if (id < n) {
    const name = playerName(r?.displayName ?? '') || playerTag(id);
    const color = r?.displayColor ? ` style="color:${escHtml(r.displayColor)}"` : '';
    return ` <span class="ptag p${id + 1}"${color} title="${t('hud.human')}">${HUMAN_ICON} ${escHtml(name)}</span>${assist}`;
  }
  return ` <span class="bottag" title="${t('hud.bot')}">${BOT_ICON}</span>`;
}

/** Accessibilité : petite icône « aide à la conduite » à côté du nom (classements, tableau final). */
const ASSIST_BADGE = ` <span class="assist-badge" title="${t('hud.assist')}" aria-label="${t('hud.assisted')}">\u{1F6DF}</span>`;

function escHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}
