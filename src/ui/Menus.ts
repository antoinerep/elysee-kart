/**
 * Titre (Jouer · À plusieurs · Atelier · Options) → sous-menus (`play`, `party`, `options`) → sélection du personnage (grille des 16, stats en barres, signature, verrou)
 * → sélection du circuit (registre ; non livrés = « Bientôt », grisés) + difficulté (Détente 50cc / Campagne 100cc / Présidentielle 150cc / Élysée 200cc) + tours → course.
 * Navigation : clavier (flèches / Entrée / Échap), souris, manette (via Input.nextMenuAction).
 */
import { variantTrackId } from '../track/variants/ids';
import type { CharacterDef, Difficulty, FallMode, TeamChoice, TrackVariantId } from '../core/types';
import { FALL_MODES, loadFallMode, saveFallMode } from '../core/fallMode';
import { RELAIS_LAP_CHOICES, RELAIS_LAPS_DEFAULT } from '../physics/tuning';
import { RELAIS_TEXTS } from './relaisTexts';
import { campOf, duoAllied, resolveChoice, TEAM_CHOICES } from '../core/teams';
import { TEAM_NAMES, TEAM_SIDES, TEAM_TEXTS, teamChip } from './teamTexts';
import type { MenuAction } from '../core/Input';
import './menus.css';
import './lowScreens.css';
import './seasons.css';
import { levelBadge, TrackDeck } from './trackDeck';
import type { TrackLevel } from '../track/cityMeta';
import { allPowers, FAMILY_COLORS, FAMILY_LABELS, powerIconHtml } from './powers';
import { adviceHtml, bindingsFor, keyLabel, onKeysChange, splitControlsHtml } from '../core/keyBindings';
import { formatTime } from '../core/LapTimer';
import { drawSurprise, type SurpriseDraw } from './surprise';
import { seasonOn, type Season } from './seasons';
import { recordTrackKey, type RecordBook, type RecordEntry } from '../records/Records';
import { TT_LAPS } from '../physics/tuning';
import { chooseLayout, getSplitPref, onSplitPrefChange, setSplitPref, SPLIT_PREF_LABELS, SPLIT_PREF_ORDER, nextSplitPref } from '../core/SplitScreen';
import { familyName, findCharacter } from '../data/characters';
import { DriverPicker, driverSheetHtml, wideColumns } from './driverPicker';
import { DuoScreen } from './duoScreen';
import { isTouchUi } from './Hud';
import type { DuoWho } from './duoPick';
import type { PadButtons } from '../core/padLabels';
import { loadLastDrivers, saveLastDriver } from './lastDrivers';
import { MenuGroup } from './MenuGroup';
import { loadLastRace, saveLastRace } from './lastRace';
import { beginnerAidsOn, onBeginnerAidsChange, setBeginnerAids } from './beginnerAids';
import { browserFirstRun, DIFFICULTY_STORAGE_KEY, FIRST_RUN_DIFFICULTY, FIRST_RUN_TRACK } from './firstRun';
import { hubCard } from './hubCard';
import { StatsScreen } from './StatsScreen';
import type { StatsBook } from '../stats/Stats';
import { CONJ_DIFFICULTY, CONJ_TRACKS_TOO_SHORT, conjGroup } from '../conjugaison/gates';
import { loadConj, updateConj } from '../conjugaison/store';
import { CONJ_LEVEL_LABEL, CONJ_TEXTS, recordText } from '../conjugaison/texts';
import { CONJ_LEVELS, type ConjLevel } from '../conjugaison/verbs';
import { fitTrackIndex } from './trackFit';
import { screenBar } from './screenBar';
import {
  GAME_SUBTITLE,
  GAME_TITLE,
  GAME_VERSION_LABEL,
  HUB_KEYS_HINT,
  keyboardTips,
  MUTE_TEXTS,
  OPTIONS_ENTRIES,
  OPTIONS_TITLE,
  PARTY_ENTRIES,
  PARTY_TITLE,
  PLAY_ENTRIES,
  PLAY_TITLE,
  REPLAY_LABEL,
  REPLAY_TEXTS,
  TITLE_ENTRIES,
  TITLE_FOOTER,
  TOUCH_TIPS,
  TUTORIAL_PROMPT,
  type EntryText,
} from './menuTexts';
import { LANGS, LANG_NAMES, fmtDate, getLang, switchLang, t } from '../i18n';
import { cityName, playerTag, variantName } from '../i18n/names';

export type MenuScreen = 'title' | HubId | 'character' | 'track' | 'powers' | 'records' | 'stats' | 'battle';
/** Sous-menus du titre. */
export type HubId = 'play' | 'party' | 'options' | 'lang';
const HUB_IDS: readonly HubId[] = ['play', 'party', 'options', 'lang'];
const isHub = (s: MenuScreen | null): s is HubId => HUB_IDS.includes(s as HubId);

export interface MenuTrack {
  id: string;
  name: string;
  city: string;
  available: boolean;
  milestone: string;
  /** Variantes proposées (agent-track-artist) : Normal, Miroir, spéciale… Absent ou ≤ 1 → pas de sélecteur. */
  variants?: { id: TrackVariantId; label: string }[];
  /** Règle de chute : le réglage « En cas de chute » est proposé. */
  fall?: boolean;
  /** Difficulté du circuit, sur sa carte. */
  level?: TrackLevel;
  /** Ni Relais ni Conjugaison (`TrackMeta.raceOnly`) : circuit grisé dans ces modes. */
  raceOnly?: boolean;
}

/** Variantes (agent-track-artist) — variante mémorisée par circuit (localStorage, JSON { circuit: variante }). */
export const VARIANTS_STORAGE_KEY = 'elysee-kart.variants';

function loadVariants(): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(VARIANTS_STORAGE_KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export interface MenuSelection {
  characterId: string;
  trackId: string;
  /** Variante du circuit (agent-track-artist), `'normal'` par défaut. */
  variant?: TrackVariantId;
  difficulty: Difficulty;
  /** v0.2.3 — Nombre de tours (1 / 3 / 5 ; relais : 2 / 4), persisté dans localStorage. */
  laps: number;
  /** Joueurs locaux : 1 = solo, 2 = écran partagé. */
  players: number;
  /** Écran partagé : pilote du joueur 2 (différent de `characterId`). */
  characterId2?: string;
  /** Contre-la-montre (src/ghost) : solo, sans bots ni objets ; `ghost` = fantôme affronté. */
  timeTrial?: boolean;
  ghost?: TimeTrialGhostChoice;
  /** Mode Bataille « Débat télévisé » (src/battle) : arène, ballons ; circuit et tours ignorés. */
  mode?: 'race' | 'battle' | 'teams' | 'relais' | 'conjugaison'; // relais : `characterId2` = second pilote, même à un joueur
  /** Circuit à règle de chute : retour au départ ou au dernier drapeau. */
  fall?: FallMode;
  /** Conjugaison : niveau des questions. */
  level?: ConjLevel;
  /** Coalitions : camp choisi (`'auto'` = « Peu importe ») ; sans effet pour un pilote à camp imposé. */
  team?: TeamChoice;
  /** Coalitions à deux sur un écran : camp de J2. */
  team2?: TeamChoice;
}

/** Contre-la-montre — fantôme affronté. */
export type TimeTrialGhostChoice = 'lap' | 'race' | 'none';
const GHOST_CHOICES: readonly { id: TimeTrialGhostChoice; label: string }[] = [
  { id: 'lap', label: t('ghost.lap') },
  { id: 'race', label: t('ghost.race') },
  { id: 'none', label: t('ghost.none') },
];
/** Catégorie des records du contre-la-montre (cf. src/ghost/GhostDirector). */
const TT_CATEGORY = 'tt';

/** Libellé du bouton muet (icône seule, lisible par les lecteurs d'écran via aria-label). */
export function muteIcon(muted: boolean): string {
  return muted ? '🔇' : '🔊';
}
/** Période de rotation des astuces du choix de mode (ms, hors boucle de jeu). */
const TITLE_TIP_MS = 6000;

/** v0.2.3 — Choix « Tours » de l'écran circuit (défaut 3 = RACE_LAPS). */
export const LAP_CHOICES: readonly number[] = [1, 3, 5];
export const LAPS_STORAGE_KEY = 'elysee-kart.laps';
export const RELAIS_LAPS_STORAGE_KEY = 'elysee-kart.relais-laps';

function loadRelaisLaps(): number {
  try {
    const v = Number(localStorage.getItem(RELAIS_LAPS_STORAGE_KEY));
    return RELAIS_LAP_CHOICES.includes(v) ? v : RELAIS_LAPS_DEFAULT;
  } catch {
    return RELAIS_LAPS_DEFAULT;
  }
}

function loadLaps(): number {
  try {
    const v = Number(localStorage.getItem(LAPS_STORAGE_KEY));
    return LAP_CHOICES.includes(v) ? v : 3;
  } catch {
    return 3;
  }
}

/**
 * v0.2.3 — Niveaux du menu. `'elysee'` (200cc) est ajouté au type `Difficulty` par agent-ai-gameplay en
 * parallèle : cast local tant que le contrat n'est pas fusionné.
 */
export const DIFFICULTY_CHOICES: readonly { id: Difficulty; title: string; tag: string; hint: string }[] = [
  { id: '50cc', title: t('diff.50cc'), tag: t('diff.tag', { n: 50 }), hint: t('diff.50cc.hint') },
  { id: '100cc', title: t('diff.100cc'), tag: t('diff.tag', { n: 100 }), hint: t('diff.100cc.hint') },
  { id: '150cc', title: t('diff.150cc'), tag: t('diff.tag', { n: 150 }), hint: t('diff.150cc.hint') },
  { id: 'elysee' as Difficulty, title: t('diff.elysee'), tag: t('diff.tag', { n: 200 }), hint: t('diff.elysee.hint') },
];
const DIFFICULTIES: Difficulty[] = DIFFICULTY_CHOICES.map((d) => d.id);
export { DIFFICULTY_STORAGE_KEY };
const DEFAULT_DIFFICULTY = 2; // « Présidentielle » : retour PO « bots trop faibles » en 100cc

function loadDifficulty(): number {
  try {
    const i = DIFFICULTIES.indexOf(localStorage.getItem(DIFFICULTY_STORAGE_KEY) as Difficulty);
    return i >= 0 ? i : DEFAULT_DIFFICULTY;
  } catch {
    return DEFAULT_DIFFICULTY;
  }
}

/** Sélection au toucher (pas de survol sur mobile) : `pointerdown` sélectionne, `click` valide. */
function onPress(e: HTMLElement, fn: () => void): void {
  e.addEventListener('pointerdown', fn);
}
/** Au doigt : bouton de validation de l'écran pilote. */
const PICK_LABEL = t('menu.pick');
const TAP_AGAIN = t('menu.tapAgain');
/** Téléphone en paysage : grille de 5 colonnes à gauche, fiche fixe à droite (même seuil que `driverPicker.css`). */
const PHONE_QUERY = '(max-height: 500px)';
const PHONE_COLS = 5;
/** Aperçu 3D : construit quand la sélection se pose (ms), pas à chaque carte survolée. */
const PREVIEW_DELAY_MS = 120;
/** Variantes (agent-track-artist) — index de la ligne « Variante » de l'écran circuit (hors 0..3 existants). */
const VARIANT_ROW = 4;
/** Conjugaison : lignes « Niveau » (juste après le circuit) et « Lire la question » (avant le bouton). */
const LEVEL_ROW = 5;
const READ_ROW = 6;
/** Règle de chute : ligne « En cas de chute », entre les tours et le bouton. */
const FALL_ROW = 7;
/** Trois petits pics : la difficulté se lit aussi sans la couleur ni le texte. */
/** Paquet cadeau marqué d'un point d'interrogation (carte « Surprise »). */
const GIFT =
  '<svg class="surprise-icon" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 9C10 9 7 7 8 4s6-2 8 5c2-7 7-8 8-5s-2 5-8 5Z" fill="none" stroke="#ffd23f" stroke-width="2.6"/><rect x="4" y="14" width="24" height="16" rx="2" fill="#ef4135"/><rect x="2" y="9" width="28" height="6" rx="2" fill="#ffd23f"/><path d="M12.8 20.2c0-4 6.6-3.8 6.4 0 0 2.2-3.2 2.1-3.2 4.3" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><circle cx="16" cy="27.4" r="1.5" fill="#fff"/></svg>';
/** Étoile dans un disque (fête de saison) : se lit par sa forme, à 16 px comme à 22. */
const STAR =
  '<svg class="season-star" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#c4161c" stroke="#fff" stroke-width="2"/><path d="m12 4.6 2.2 4.7 5.1.6-3.8 3.5 1 5.1-4.5-2.6-4.5 2.6 1-5.1-3.8-3.5 5.1-.6Z" fill="#fff"/></svg>';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

export class Menus {
  screen: MenuScreen | null = 'title';
  private readonly title: HTMLElement;
  private readonly charScreen: HTMLElement;
  private readonly trackScreen: HTMLElement;
  private readonly picker: DriverPicker;
  private readonly charDetail: HTMLElement;
  private readonly trackCards: HTMLElement[] = [];
  private readonly deck: TrackDeck;
  private readonly diffButtons: HTMLElement[] = [];
  private readonly goButton: HTMLButtonElement;
  private readonly lapButtons: HTMLElement[] = [];
  private lapSel: number;
  private readonly powersScreen: HTMLElement;
  /** Records (localStorage, src/records) — renseigné par le Game. */
  private records: RecordBook | null = null;
  private readonly recordsScreen: HTMLElement;
  private readonly statsScreen: StatsScreen;
  private readonly recTrackRow: HTMLElement;
  private readonly recDiffRow: HTMLElement;
  private readonly recBody: HTMLElement;
  private readonly recClear: HTMLButtonElement;
  private readonly recConfirmBox: HTMLElement;
  private readonly recYes: HTMLButtonElement;
  private readonly recNo: HTMLButtonElement;
  private readonly recTrackIds: string[];
  private recTrack = 0;
  private recDiff = 0;
  /** Ligne active de l'écran Records : 0 = circuit, 1 = difficulté, 2 = « Effacer les records ». */
  private recRow = 0;
  /** Confirmation de l'effacement : 0 = Oui, 1 = Annuler. */
  private recBtn = 0;
  private recConfirm = false;
  /** Boutons du titre et de chaque sous-menu. */
  private readonly titleGroup: MenuGroup;
  private readonly hubs: Record<HubId, MenuGroup>;
  private readonly muteButton: HTMLButtonElement;
  private readonly cookiesButton: HTMLButtonElement;
  private readonly replayRow: HTMLElement;
  private readonly replayInfo: HTMLElement;
  /** Dernière course rejouable (null = aucune, ou pilote / circuit disparu). */
  private lastRace: MenuSelection | null = null;
  /** Le Game propose le tutoriel (1re visite). */
  private tutorialWanted = false;
  /** Pilotes en vedette au titre : rendus une seule fois, à la première apparition. */
  readonly starsCanvas: HTMLCanvasElement;
  private charSel: number;
  /** Joueurs locaux choisis au titre. */
  private players = 1;
  /** Choix l'un après l'autre (Relais, téléphone) : 0 = J1 choisit, 1 = J2 choisit. */
  private charStep = 0;
  /** À deux sur un écran : les deux choisissent en même temps (`duoScreen.ts`), sauf en Relais et sur téléphone. */
  private readonly duo: DuoScreen;
  /** Pilote validé par J1 (écran partagé), -1 = aucun. */
  private p1Char = -1;
  private readonly charTitle: HTMLElement;
  private readonly charKeys: HTMLElement;
  /** Circuit choisi ; `tracks.length` = carte « Surprise », la dernière. */
  private trackSel: number;
  /** Dernier tirage de la carte « Surprise » (session seulement). */
  private lastSurprise: SurpriseDraw | null = null;
  /** Date de l'appareil, lue à l'ouverture du titre et de l'écran circuit (remplaçable dans les tests). */
  now: () => Date = () => new Date();
  /** Fête de saison mise en avant (`ui/seasons.ts`), null hors période. */
  private season: Season | null = null;
  private readonly seasonButton: HTMLButtonElement;
  /** Écran pilote ouvert par la pastille du titre : « retour » y ramène. */
  private fromTitle = false;
  private diffSel = loadDifficulty();
  /** Nouveau joueur (`ui/firstRun`) : décidé au chargement, jusqu'à la fin de sa première course. */
  private firstRun = browserFirstRun();
  /** Nouveau joueur : ce qu'il a réglé lui-même n'est plus présélectionné. */
  private diffChosen = false;
  private trackChosen = false;
  /** Ligne active de l'écran circuit : 0 = circuits, 1 = difficulté, 2 = tours, 3 = bouton Lancer. */
  private trackRow = 0;
  /** Variantes (agent-track-artist) : ligne « Variante » (trackRow = VARIANT_ROW, entre circuits et difficulté). */
  private variantRow: HTMLElement | null = null;
  private variantChoice: Record<string, string> = loadVariants();
  /** Contre-la-montre choisi (écran circuit : ligne 1 = choix du fantôme, pas de difficulté ni de tours). */
  private ttMode = false;
  /** Bataille choisie : l'écran pilote lance directement la manche (pas d'écran circuit). */
  private battleMode = false;
  /** Coalitions choisi (DESIGN §17) : camp affiché, sélecteur pour un pilote sans boussole. */
  private teamMode = false;
  /** Relais (docs/mode-relais.md) : deux pilotes à choisir, même seul ; ses tours sont mémorisés à part. */
  private relaisMode = false;
  private relaisLapSel = Math.max(0, RELAIS_LAP_CHOICES.indexOf(loadRelaisLaps()));
  private readonly relaisLapButtons: HTMLElement[] = [];
  /** Conjugaison (docs/mode-conjugaison.md §10) : niveau, vitesse, tours et lecture sont mémorisés à part (`conjugaison/store`). */
  private conjMode = false;
  private levelSel = 0;
  private readOn = false;
  private levelRow: HTMLElement | null = null;
  private readonly levelButtons: HTMLElement[] = [];
  private readonly readButton: HTMLElement;
  private readonly conjNote: HTMLElement;
  /** Une voix française est-elle installée ? (Game) Sinon la lecture n'est pas proposée. */
  canRead: (() => boolean) | null = null;
  private get twoPicks(): boolean {
    return this.players > 1 || this.relaisMode;
  }
  private teamSel: TeamChoice = 'auto';
  /** À deux : camp validé par J1 (`teamSel` est alors celui de J2). */
  private teamSel1: TeamChoice = 'auto';
  /** Le sélecteur de camp a la main (pilote sans boussole validé). */
  private teamStep = false;
  /** Camp déjà touché à la souris ou au doigt : valider le pilote suffit. */
  private teamChosen = false;
  private readonly teamRow: HTMLElement;
  private readonly teamLabel: HTMLElement;
  /** À deux, J2 : « vous voilà alliés » ou « débat en direct ». */
  private readonly teamDuo: HTMLElement;
  private readonly teamButtons: HTMLButtonElement[] = [];
  private readonly battleScreen: HTMLElement;
  private readonly battlePlayerButtons: HTMLElement[] = [];
  private readonly battleDiffButtons: HTMLElement[] = [];
  private readonly battleGo: HTMLButtonElement;
  private battlePlayers = 1;
  /** Ligne active de l'écran Bataille : 0 = joueurs, 1 = difficulté, 2 = bouton. */
  private battleRow = 0;
  private ghostSel = 0;
  private ghostRow: HTMLElement | null = null;
  private fallRow: HTMLElement | null = null;
  private readonly ghostButtons: HTMLElement[] = [];

  /** `announce` : circuit et mode tirés par la carte « Surprise », à afficher au départ. */
  onStart: ((sel: MenuSelection, announce?: string) => void) | null = null;
  /** Circuit sélectionné sur l'écran des circuits (préchargement). */
  onTrackChange: ((trackId: string) => void) | null = null;
  /** En ligne (src/net) — « À plusieurs » → « En ligne ». */
  onOnline: (() => void) | null = null;
  /** Écran « Commandes » (réattribution des touches) — Options. */
  onControls: (() => void) | null = null;
  /** Panneaux « Son » (touche M) et « Graphismes » (touche G) — Options. */
  onAudio: (() => void) | null = null;
  onGraphics: (() => void) | null = null;
  /** Panneau « Commandes tactiles » (téléphone, tablette) — Options. */
  onTouch: (() => void) | null = null;
  /** Panneau « Accessibilité » (aides à la conduite, mode daltonien…). */
  onAccessibility: (() => void) | null = null;
  /** « Sauvegarde » (src/ui/BackupPanel.ts). */
  onBackup: (() => void) | null = null;
  /** Tutoriel interactif (bouton « Tutoriel » ou « Oui » de la proposition de 1re visite). */
  onTutorial: (() => void) | null = null;
  /** « Plus tard » de la proposition de 1re visite (mémorisé par le Game). */
  onTutorialLater: (() => void) | null = null;
  private readonly tutoPrompt: HTMLElement;
  /** Bouton 🔊/🔇 du titre (le Game bascule le son ; état affiché via `setMuted`). */
  onMute: (() => void) | null = null;
  /** « Donner son avis » (src/feedback). */
  onFeedback: (() => void) | null = null;
  /** « ℹ️ À propos » (bas du titre + ligne « Œuvre satirique »). */
  onAbout: (() => void) | null = null;
  /** « Cookies » — voir `setCookiesAction`. */
  private onCookies: (() => void) | null = null;
  /** Grand Prix (src/grandprix) — « Jouer » → « Grand Prix ». */
  onGrandPrix: (() => void) | null = null;
  /**
   * Grand Prix — l'écran pilote est utilisé par le GP : valider (après J2 en écran partagé) appelle `onPick`
   * au lieu d'ouvrir l'écran circuit ; « retour » depuis J1 appelle `onBack`. null = flux normal.
   */
  gpPick: { onPick: (sel: MenuSelection) => void; onBack: () => void } | null = null;
  onScreenChange: ((s: MenuScreen | null) => void) | null = null;
  /** Pilote surligné (aperçu 3D). */
  onCharacterChange: ((def: CharacterDef) => void) | null = null;
  /** À deux : pilotes des deux curseurs (aperçu 3D). */
  onPairChange: ((a: CharacterDef, b: CharacterDef) => void) | null = null;
  /** Boutons de la manette que le joueur a en main (Game), null : clavier. */
  padLabels: ((player: number) => PadButtons | null) | null = null;
  /** Canvas de l'aperçu 3D tournant du pilote sélectionné (rendu par le Game). */
  readonly previewCanvas: HTMLCanvasElement;

  /** Pilotes sélectionnables : les 16 du roster puis les pilotes perso (Atelier, `setCustomCharacters`). */
  private characters: CharacterDef[];
  private baseCount = 0;
  /** Derniers pilotes validés (J1, J2) : l'écran rouvre dessus. */
  private lastDrivers: (string | undefined)[] = loadLastDrivers();
  private previewTimer = 0;
  /** Atelier — ouvrir (null = nouveau pilote, sinon id du pilote perso à modifier). */
  onWorkshop: ((editId: string | null) => void) | null = null;

  constructor(
    root: HTMLElement,
    characters: CharacterDef[],
    private readonly tracks: MenuTrack[],
    defaultCharacterId = 'philippe',
  ) {
    this.characters = [...characters];
    this.baseCount = characters.length;
    this.charSel = Math.max(0, characters.findIndex((c) => c.id === defaultCharacterId));
    this.trackSel = Math.max(0, tracks.findIndex((t) => t.available));
    this.lapSel = Math.max(0, LAP_CHOICES.indexOf(loadLaps()));

    // ── Titre ──
    this.title = el(
      'div',
      'overlay title',
      root,
      `<div class="title-box">
        <div class="title-head">
          <h1>${GAME_TITLE} <span>— ${GAME_VERSION_LABEL}</span></h1>
          <p class="subtitle">${GAME_SUBTITLE}</p>
        </div>
        <canvas class="title-stars" aria-hidden="true"></canvas>
        <div class="title-buttons">
          <div class="title-main"></div>
          <div class="title-tuto hidden"><span>${TUTORIAL_PROMPT.text}</span><div class="title-tuto-btns"></div></div>
          <div class="title-replay hidden"></div>
          <div class="title-entries"></div>
        </div>
        <div class="title-foot"><button type="button" class="satire-link" data-testid="title-satire">${TITLE_FOOTER.satire}</button></div>
      </div>`,
    );
    this.starsCanvas = this.title.querySelector('.title-stars') as HTMLCanvasElement;
    const at = (cls: string): HTMLElement => this.title.querySelector(`.${cls}`) as HTMLElement;
    this.titleGroup = new MenuGroup(this.title);
    const button = (group: MenuGroup, id: string, parent: HTMLElement, cls: string, text: EntryText, run: () => void, html = text.label): HTMLButtonElement => {
      const b = el('button', cls, parent, html);
      b.type = 'button';
      if (text.hint) b.title = text.hint;
      group.add(id, b, run);
      return b;
    };
    const tg = this.titleGroup;
    button(tg, 'play', at('title-main'), 'menu-btn play-btn', TITLE_ENTRIES.play, () => this.openHub('play'));
    // Même emplacement sous « Jouer » : tutoriel à la 1re visite, « Rejouer » ensuite.
    this.tutoPrompt = at('title-tuto');
    button(tg, 'tuto-yes', at('title-tuto-btns'), 'tuto-prompt-btn tuto-yes', { label: TUTORIAL_PROMPT.yes }, () => this.startTutorial());
    button(tg, 'tuto-later', at('title-tuto-btns'), 'tuto-prompt-btn tuto-later', { label: TUTORIAL_PROMPT.later }, () => {
      this.setTutorialPrompt(false);
      this.titleGroup.restore();
      this.onTutorialLater?.();
    });
    this.replayRow = at('title-replay');
    const replay = button(tg, 'replay', this.replayRow, 'replay-btn', { label: REPLAY_LABEL }, () => this.replay(), `<b>↻ ${REPLAY_LABEL}</b><span class="replay-info"></span>`);
    replay.dataset.testid = 'title-replay';
    this.replayInfo = replay.querySelector('.replay-info') as HTMLElement;
    button(tg, 'party', at('title-entries'), 'menu-btn party-btn', TITLE_ENTRIES.party, () => (isTouchUi() ? this.onOnline?.() : this.openHub('party'))); // au doigt, un seul choix : en ligne
    button(tg, 'workshop', at('title-entries'), 'menu-btn workshop-btn', TITLE_ENTRIES.workshop, () => this.onWorkshop?.(null));
    button(tg, 'options', at('title-entries'), 'menu-btn options-btn', TITLE_ENTRIES.options, () => this.openHub('options'));
    this.seasonButton = button(tg, 'season', at('title-buttons'), 'season-btn hidden', { label: '' }, () => this.openSeason(), `${STAR}<span></span>`);
    this.seasonButton.dataset.testid = 'title-season';
    button(tg, 'about', at('title-foot'), 'title-link about-btn', TITLE_FOOTER.about, () => this.onAbout?.());
    button(tg, 'feedback', at('title-foot'), 'title-link feedback-btn', TITLE_FOOTER.feedback, () => this.onFeedback?.());
    button(tg, 'lang', at('title-foot'), 'title-link lang-link', TITLE_FOOTER.lang, () => this.openLang('title'), `<span aria-hidden="true">🌐</span> <span class="lang-word">${TITLE_FOOTER.lang.label}</span><span class="lang-code">${getLang().toUpperCase()}</span>`);
    at('satire-link').addEventListener('click', () => this.onAbout?.());
    this.muteButton = button(tg, 'mute', this.title, 'mute-btn', { label: muteIcon(false), hint: MUTE_TEXTS.hint }, () => this.onMute?.());

    // ── Sous-menus ──
    const hub = (id: HubId, title: string): { group: MenuGroup; cards: HTMLElement; box: HTMLElement } => {
      const screen = el('div', `overlay menu hub hub-${id} hidden`, root);
      const box = el('div', 'menu-box hub-box', screen);
      const group = new MenuGroup(screen);
      this.bar(screen, box, el('h2', '', box, title));
      return { group, cards: el('div', 'hub-cards', box), box };
    };
    const card = (h: { group: MenuGroup; cards: HTMLElement }, id: string, cls: string, text: EntryText, run: () => void): HTMLButtonElement =>
      hubCard(h.group, h.cards, id, cls, text, run);

    const play = hub('play', PLAY_TITLE);
    card(play, 'race', 'solo-btn', PLAY_ENTRIES.race, () => this.pickDriver(1));
    card(play, 'gp', 'gp-btn', PLAY_ENTRIES.gp, () => {
      this.battleMode = this.ttMode = this.teamMode = this.relaisMode = false;
      this.setConjMode(false);
      this.onGrandPrix?.();
    });
    card(play, 'timeTrial', 'tt-btn', PLAY_ENTRIES.timeTrial, () => this.pickDriver(1, 'timeTrial'));
    card(play, 'battle', 'battle-btn', PLAY_ENTRIES.battle, () => {
      this.battleMode = this.ttMode = this.teamMode = this.relaisMode = false;
      this.setConjMode(false);
      this.gpPick = null;
      this.show('battle');
    });
    card(play, 'teams', 'teams-btn', PLAY_ENTRIES.teams, () => this.pickDriver(1, 'teams'));
    card(play, 'relais', 'relais-btn', PLAY_ENTRIES.relais, () => this.pickDriver(1, 'relais'));
    card(play, 'conjugaison', 'conj-btn', PLAY_ENTRIES.conjugaison, () => this.pickDriver(1, 'conjugaison'));
    card(play, 'tutorial', 'tutorial-btn', PLAY_ENTRIES.tutorial, () => this.startTutorial());
    // Une seule ligne d'astuce, tournante (le tableau des commandes vit dans « Commandes » et l'aide H).
    this.playTip = el('p', 'tip hub-tip', play.box);

    const party = hub('party', PARTY_TITLE);
    card(party, 'duo', 'duo-btn', PARTY_ENTRIES.duo, () => this.pickDriver(2));
    card(party, 'teams', 'teams-duo-btn', PARTY_ENTRIES.teams, () => this.pickDriver(2, 'teams'));
    card(party, 'relais', 'relais-duo-btn', PARTY_ENTRIES.relais, () => this.pickDriver(2, 'relais'));
    card(party, 'online', 'online-btn', PARTY_ENTRIES.online, () => this.onOnline?.());

    const options = hub('options', OPTIONS_TITLE);
    card(options, 'keys', 'keys-btn', OPTIONS_ENTRIES.keys, () => this.onControls?.());
    card(options, 'audio', 'audio-btn', OPTIONS_ENTRIES.audio, () => this.onAudio?.());
    card(options, 'graphics', 'gfx-btn', OPTIONS_ENTRIES.graphics, () => this.onGraphics?.());
    card(options, 'touch', 'touch-btn', OPTIONS_ENTRIES.touch, () => this.onTouch?.());
    card(options, 'a11y', 'a11y-btn', OPTIONS_ENTRIES.a11y, () => this.onAccessibility?.());
    card(options, 'powers', 'powers-btn', OPTIONS_ENTRIES.powers, () => this.show('powers'));
    card(options, 'records', 'records-btn', OPTIONS_ENTRIES.records, () => this.show('records'));
    card(options, 'stats', 'stats-btn', OPTIONS_ENTRIES.stats, () => this.show('stats'));
    card(options, 'backup', 'backup-btn', OPTIONS_ENTRIES.backup, () => this.onBackup?.());
    // `ek-consent-link` : classe historique du lien « Paramètres des cookies » (src/analytics, tests e2e).
    this.cookiesButton = card(options, 'cookies', 'cookies-btn ek-consent-link hidden', OPTIONS_ENTRIES.cookies, () => this.onCookies?.());
    card(options, 'lang', 'lang-card', OPTIONS_ENTRIES.lang, () => this.openLang('options'));

    // Trois langues, chacune sous son propre nom : lisible même arrivé dans la mauvaise.
    const langs = hub('lang', t('lang.any'));
    for (const l of LANGS) {
      const c = card(langs, l, 'lang-choice', { label: LANG_NAMES[l] }, () => (l === getLang() ? this.nav('back') : switchLang(l)));
      c.lang = l;
      c.setAttribute('aria-pressed', String(l === getLang()));
    }
    for (const h of [play, party, options, langs]) el('p', 'menu-hint', h.box, HUB_KEYS_HINT);
    this.hubs = { play: play.group, party: party.group, options: options.group, lang: langs.group };

    // 1re astuce après l'initialisation du mode mobile (classe .mk-mobile posée juste après le Game).
    window.setTimeout(() => {
      this.rotateTip();
      if (isTouchUi()) this.refreshTitleSlot(); // « Rejouer » à deux : jamais au doigt
    }, 0);
    window.setInterval(() => {
      if (this.screen === 'play') this.rotateTip();
    }, TITLE_TIP_MS);
    // Aide clavier de l'écran pilote (2 joueurs) : toujours les touches réellement attribuées.
    onKeysChange(() => {
      if (this.charKeys) this.refreshCharStep();
    });

    // ── Bataille « Débat télévisé » : joueurs + difficulté, puis choix des pilotes ──
    this.battleScreen = el('div', 'overlay menu battle-setup hidden', root);
    const bbox = el(
      'div',
      'menu-box battle-box',
      this.battleScreen,
      `<h2>${t('bsetup.title')}</h2><p class="menu-hint">${t('bsetup.text')}</p>`,
    );
    this.bar(this.battleScreen, bbox, bbox.querySelector('h2'));
    const prow = el('div', 'diff-row battle-players', bbox, `<span>${t('ui.players')}</span>`);
    [1, 2].forEach((n, i) => {
      const b = el('div', 'diff-btn battle-players-btn', prow, n === 1 ? t('ui.onePlayer') : t('bsetup.duo'));
      b.addEventListener('click', () => {
        this.battleRow = 0;
        this.battlePlayers = n;
        this.renderBattle();
      });
      this.battlePlayerButtons[i] = b;
    });
    const brow = el('div', 'diff-row battle-diffs', bbox, `<span>${t('ui.difficulty')}</span>`);
    DIFFICULTY_CHOICES.forEach((d, i) => {
      const b = el('div', 'diff-btn battle-diff-btn', brow, `${d.title} <small>${d.tag}</small>`);
      b.addEventListener('click', () => {
        this.battleRow = 1;
        this.selectDiff(i, true);
        this.renderBattle();
      });
      this.battleDiffButtons.push(b);
    });
    this.battleGo = el('button', 'menu-btn battle-go', bbox, t('bsetup.go'));
    this.battleGo.addEventListener('click', () => this.battleNav('confirm', true));
    el('p', 'menu-hint', bbox, t('hint.rows'));

    // ── Pouvoirs (6 objets + 16 signatures) ──
    this.powersScreen = el('div', 'overlay menu powers hidden', root);
    const pbox = el('div', 'menu-box powers-box', this.powersScreen, `<h2>${t('title.powers')}</h2><p class="menu-hint powers-keys"></p>`);
    const powersKeys = (): void => {
      const b = bindingsFor('solo');
      const k = pbox.querySelector('.powers-keys');
      if (k) k.innerHTML = t('powers.keys', { item: keyLabel(b.item[0] ?? 'KeyX'), sig: keyLabel(b.signature[0] ?? 'KeyC') });
    };
    powersKeys();
    onKeysChange(powersKeys);
    const plist = el('div', 'power-list', pbox);
    for (const p of allPowers(characters)) {
      const owner = p.ownerId ? characters.find((c) => c.id === p.ownerId) : undefined;
      const tag = owner ? owner.name : FAMILY_LABELS[p.family];
      el(
        'div',
        `power-entry ${p.kind}`,
        plist,
        `<div class="pe-icon" style="--fam:${FAMILY_COLORS[p.family]}">${powerIconHtml(p, 36)}</div><div class="pe-body"><div class="pe-head"><b>${p.name}</b> <small style="color:${FAMILY_COLORS[p.family]}">${tag}</small></div><div class="pe-effect">${p.effect}</div><div class="pe-quote">${p.tirade}</div></div>`,
      );
    }
    this.bar(this.powersScreen, pbox, pbox.querySelector('h2'));
    el('p', 'menu-hint', pbox, t('hint.scroll'));

    // ── Records ──
    this.recordsScreen = el('div', 'overlay menu records hidden', root);
    const rbox = el('div', 'menu-box records-box', this.recordsScreen, `<h2>${t('title.records')}</h2>`);
    this.bar(this.recordsScreen, rbox, rbox.querySelector('h2'));
    this.recTrackRow = el('div', 'diff-row rec-tracks', rbox, `<span>${t('ui.track')}</span>`);
    this.recDiffRow = el('div', 'diff-row rec-diffs', rbox, `<span>${t('ui.difficulty')}</span>`);
    this.recTrackIds = tracks.filter((t) => t.available).map((t) => t.id);
    this.recTrackIds.forEach((id, i) => {
      const tr = tracks.find((x) => x.id === id);
      const b = el('div', 'diff-btn rec-track-btn', this.recTrackRow, tr?.city ?? id);
      b.addEventListener('click', () => {
        this.recRow = 0;
        this.recTrack = i;
        this.renderRecords();
      });
    });
    DIFFICULTY_CHOICES.forEach((d, i) => {
      const b = el('div', 'diff-btn rec-diff-btn', this.recDiffRow, `${d.title} <small>${d.tag}</small>`);
      b.addEventListener('click', () => {
        this.recRow = 1;
        this.recDiff = i;
        this.renderRecords();
      });
    });
    const ttTab = el('div', 'diff-btn rec-diff-btn rec-tt-btn', this.recDiffRow, `${t('title.tt')} <small>${t('diff.tag', { n: 150 })}</small>`);
    ttTab.addEventListener('click', () => {
      this.recRow = 1;
      this.recDiff = DIFFICULTIES.length;
      this.renderRecords();
    });
    this.recBody = el('div', 'records-body', rbox);
    const rbtns = el('div', 'menu-buttons rec-buttons', rbox);
    this.recClear = el('button', 'menu-btn rec-clear', rbtns, t('rec.clear'));
    this.recClear.addEventListener('click', () => {
      this.recRow = 2;
      this.recBtn = 1; // « Annuler » par défaut
      this.recConfirm = true;
      this.renderRecords();
    });
    this.recConfirmBox = el('div', 'rec-confirm hidden', rbox, `<p>${t('rec.confirm')}</p>`);
    const cb = el('div', 'menu-buttons', this.recConfirmBox);
    this.recYes = el('button', 'menu-btn rec-yes', cb, t('rec.yes'));
    this.recNo = el('button', 'menu-btn rec-no', cb, t('ui.cancel'));
    this.recYes.addEventListener('click', () => this.clearRecords());
    this.recNo.addEventListener('click', () => {
      this.recConfirm = false;
      this.renderRecords();
    });
    el('p', 'menu-hint', rbox, t('hint.rows'));

    this.statsScreen = new StatsScreen(root, tracks, () => this.nav('back'));

    // ── Personnage ──
    this.charScreen = el('div', 'overlay menu hidden', root);
    const cbox = el('div', 'menu-box char-box', this.charScreen);
    this.charBox = cbox;
    this.charTitle = el('h2', '', cbox, t('menu.pickDriver'));
    this.bar(this.charScreen, cbox, this.charTitle);
    const grids = el('div', 'char-pickers', cbox);
    const columns = (n: number, az: boolean): number => (window.matchMedia(PHONE_QUERY).matches ? PHONE_COLS : wideColumns(n, az ? 4 : 2));
    const cards = { tag: 'div', cardClass: 'char-card', gridClass: 'char-grid', plus: true, columns } as const;
    this.picker = new DriverPicker(grids, {
      ...cards,
      player: 0,
      onSelect: (i) => {
        if (this.duo.active) this.duo.point(0, i);
        else if (!this.teamStep) this.selectChar(i); // choix du camp : la souris survole les cartes sans changer de pilote
      },
      onTab: (i) => (this.duo.active ? this.duo.browse(0, i) : this.selectChar(i)),
      onPick: (i) => (this.duo.active ? this.duo.click(0, i) : this.confirmChar()),
      below: { focus: (on) => this.aids.classList.toggle('cursor', on), act: () => this.toggleAids() },
    });
    // À deux sur un écran : la liste du J2, montrée à droite par `DuoScreen`.
    const second = new DriverPicker(document.createElement('div'), {
      ...cards,
      player: 1,
      onSelect: (i) => this.duo.point(1, i),
      onTab: (i) => this.duo.browse(1, i),
      onPick: (i) => this.duo.click(1, i),
    });
    this.picker.root.addEventListener('pointerdown', () => this.setTeamStep(false), true);
    const bottom = el('div', 'char-bottom', cbox);
    this.previewCanvas = el('canvas', 'char-preview', bottom);
    this.charDetail = el('div', 'char-detail', bottom);
    this.teamRow = el('div', 'team-row', bottom);
    this.teamRow.dataset.testid = 'team-row';
    this.teamLabel = el('span', '', this.teamRow);
    for (const team of TEAM_CHOICES) {
      const b = el('button', `team-btn ${team}`, this.teamRow, team === 'auto' ? TEAM_TEXTS.auto : TEAM_SIDES[team]);
      b.type = 'button';
      b.tabIndex = -1; // flèches et Entrée passent par `nav`
      b.dataset.team = team;
      b.addEventListener('click', () => {
        const go = this.teamStep;
        this.selectTeam(team);
        this.teamChosen = true;
        b.blur();
        if (go) this.confirmChar();
      });
      this.teamButtons.push(b);
    }
    this.teamDuo = el('em', 'team-duo hidden', this.teamRow);
    this.teamDuo.dataset.testid = 'team-duo';
    // Aides débutant du joueur qui choisit : mêmes réglages que le panneau « Accessibilité ».
    this.aids = el('button', 'aid-switch', bottom, `<b><i class="aid-who"></i><span>${t('aids.label')}</span><i class="aid-knob" aria-hidden="true"></i></b><small class="aid-what">${t('aids.what')}</small><small class="aid-note">${t('aids.note')}</small>`);
    this.aids.type = 'button';
    this.aids.tabIndex = -1; // flèches et Entrée passent par `nav`
    this.aids.dataset.testid = 'beginner-aids';
    this.aids.setAttribute('role', 'switch');
    this.aids.addEventListener('click', () => {
      this.aids.blur();
      this.toggleAids();
    });
    onBeginnerAidsChange(() => this.refreshAids());
    // Au doigt : le 1er appui sur un pilote le montre, ce bouton (ou un 2e appui) le valide.
    const pick = el('div', 'char-pick', bottom, `<span class="char-pick-help">${TAP_AGAIN}</span>`);
    this.pickButton = el('button', 'menu-btn pick-btn', pick, PICK_LABEL);
    this.pickButton.addEventListener('click', () => this.confirmChar());
    this.charKeys = el('div', 'char-keys hidden', cbox);
    this.duo = new DuoScreen(bottom, cbox, [this.picker, second], {
      characters: () => this.characters,
      teams: () => this.teamMode,
      firstRun: () => this.firstRun,
      pad: (i) => this.padLabels?.(i) ?? null,
      chosen: (i, id) => this.rememberDriver(i, id),
      done: () => {
        if (this.screen === 'character') this.driversDone();
      },
      leave: () => this.leaveDrivers(),
      workshop: (id) => this.onWorkshop?.(id),
      preview: (a, b) => this.onPairChange?.(a, b),
    });
    // 2 joueurs : partage de l'écran (haut/bas, gauche/droite, auto) — persisté, aussi réglable en pause.
    this.splitRow = el('div', 'diff-row split-row hidden', cbox, `<span>${t('menu.split')}</span>`);
    SPLIT_PREF_ORDER.forEach((p) => {
      const b = el('div', `diff-btn split-btn split-${p}`, this.splitRow, SPLIT_PREF_LABELS[p]);
      b.dataset.pref = p;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        setSplitPref(p);
      });
    });
    onSplitPrefChange(() => {
      this.refreshSplitRow();
      this.refreshDuoTitle();
    });
    window.addEventListener('resize', () => {
      if (this.screen === 'character' && this.duo.active !== this.together) {
        this.setPlayers(this.players); // fenêtre devenue trop basse, ou l'inverse
        this.duo.open(this.teamMode);
      }
      this.refreshDuoTitle();
    }); // partage « auto » : dépend de la fenêtre
    this.refreshSplitRow();
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyV' && !e.repeat && !e.metaKey && !e.ctrlKey && this.screen === 'character' && this.players > 1) setSplitPref(nextSplitPref()); // ⌘V = coller
    });
    el('p', 'menu-hint', cbox, t('hint.grid'));

    // ── Circuit + difficulté ──
    this.trackScreen = el('div', 'overlay menu hidden', root);
    const tbox = el('div', 'menu-box', this.trackScreen, `<h2>${t('menu.pickTrack')}</h2>`);
    this.bar(this.trackScreen, tbox, tbox.querySelector('h2'));
    const tlist = el('div', 'track-list', tbox);
    // Trois rangées de cartes à gauche du panneau du circuit choisi (deux sur téléphone, lowScreens.css).
    tlist.style.setProperty('--track-cols', String(Math.max(4, Math.ceil((tracks.length + 1) / 3))));
    // Choisir une ville ne lance jamais la course (variante, difficulté et tours restent à régler) : seul le bouton
    // du bas, ou Entrée, lance. Le survol ne choisit pas : descendre vers les réglages croiserait d'autres villes.
    const addCard = (card: HTMLElement, i: number): void => {
      const pick = (): void => {
        this.trackRow = 0;
        this.trackChosen = true;
        this.selectTrack(i);
        this.refreshTrackRows();
      };
      card.addEventListener('click', pick);
      // Liste qui défile : seul le clic choisit, un glissement du doigt ne change rien.
      onPress(card, () => {
        if (!this.deck.scrolls) pick();
      });
      this.trackCards.push(card);
    };
    tracks.forEach((tr, i) => {
      const card = el('div', `track-card${tr.available ? '' : ' soon'}`, tlist);
      card.innerHTML = `<div class="track-city">${tr.city}</div><div class="track-name">${tr.name}</div>${levelBadge(tr.level)}${
        tr.available ? '<div class="track-rec"></div>' : `<div class="track-soon">${t('menu.soon', { m: tr.milestone })}</div>`
      }`;
      addCard(card, i);
    });
    addCard(el('div', 'track-card surprise-card', tlist, `${GIFT}<div class="track-city">${t('menu.surprise')}</div>`), tracks.length);
    this.deck = new TrackDeck(tlist, this.trackCards, tracks);
    const notes = `<span class="tempete">${t('menu.tempeteNote')}</span><span class="burle">${t('menu.burleNote')}</span><span class="concert">${t('menu.concertNote')}</span><span class="acqua">${t('menu.acquaNote')}</span>`;
    if (tbox.parentElement) el('div', 'storm-note top', tbox.parentElement, notes);
    this.variantRow = el('div', 'diff-row variant-row', tbox, `<span>${t('ui.variant')}</span><div class="storm-note">${notes}</div><div class="surprise-note">${t('menu.surpriseNote')}</div>`);
    this.levelRow = el('div', 'diff-row conj-row hidden', tbox, `<span>${CONJ_TEXTS.level}</span>`);
    this.levelRow.dataset.testid = 'conj-levels';
    CONJ_LEVELS.forEach((l, i) => {
      const b = el('div', 'diff-btn level-btn', this.levelRow as HTMLElement, CONJ_LEVEL_LABEL[l]);
      b.dataset.level = l;
      const pick = (): void => {
        this.trackRow = LEVEL_ROW;
        if (i !== this.levelSel) this.selectLevel(i);
        this.refreshTrackRows();
      };
      b.addEventListener('click', pick);
      onPress(b, pick);
      this.levelButtons.push(b);
    });
    this.readButton = el('div', 'diff-btn conj-read hidden', this.levelRow, CONJ_TEXTS.read);
    this.readButton.setAttribute('role', 'checkbox');
    this.readButton.addEventListener('click', () => {
      this.trackRow = READ_ROW;
      this.selectRead(!this.readOn);
      this.refreshTrackRows();
    });
    const drow = el('div', 'diff-row diff-levels', tbox, `<span>${t('ui.difficulty')}</span>`);
    DIFFICULTY_CHOICES.forEach((d, i) => {
      const b = el(
        'div',
        `diff-card diff-${d.id}`,
        drow,
        `<div class="dc-title">${d.title}</div><div class="dc-tag">${d.tag}</div><div class="dc-hint">${d.hint}</div>`,
      );
      const pick = (): void => {
        this.trackRow = 1;
        this.selectDiff(i, true);
        this.refreshTrackRows();
      };
      b.addEventListener('click', pick);
      onPress(b, pick);
      this.diffButtons.push(b);
    });
    const lrow = el('div', 'diff-row laps-row', tbox, `<span>${t('ui.laps')}</span>`);
    LAP_CHOICES.forEach((n, i) => {
      const b = el('div', 'diff-btn lap-btn', lrow, t('ui.lapCount', { n }));
      const pick = (): void => {
        this.trackRow = 2;
        this.selectLaps(i);
        this.refreshTrackRows();
      };
      b.addEventListener('click', pick);
      onPress(b, pick);
      this.lapButtons.push(b);
    });
    const rrow = el('div', 'diff-row relais-laps-row hidden', tbox, `<span>${t('ui.laps')}</span>`);
    RELAIS_LAP_CHOICES.forEach((n, i) => {
      const b = el('div', 'diff-btn relais-lap-btn', rrow, RELAIS_TEXTS.laps(n));
      const pick = (): void => {
        this.trackRow = 2;
        this.selectRelaisLaps(i);
        this.refreshTrackRows();
      };
      b.addEventListener('click', pick);
      onPress(b, pick);
      this.relaisLapButtons.push(b);
    });
    this.selectRelaisLaps(this.relaisLapSel);
    this.fallRow = el('div', 'diff-row fall-row hidden', tbox, `<span>${t('menu.fall')}</span>`);
    this.fallRow.dataset.testid = 'fall-row';
    for (const m of FALL_MODES) {
      const b = el('div', 'diff-btn fall-btn', this.fallRow, m === 'strict' ? t('menu.fallStart') : t('menu.fallFlag'));
      b.dataset.fall = m;
      const pick = (): void => {
        this.trackRow = FALL_ROW;
        this.selectFall(m);
        this.refreshTrackRows();
      };
      b.addEventListener('click', pick);
      onPress(b, pick);
    }
    this.ghostRow = el('div', 'diff-row ghost-row hidden', tbox, `<span>${t('ui.ghost')}</span>`);
    GHOST_CHOICES.forEach((g, i) => {
      const b = el('div', 'diff-btn ghost-btn', this.ghostRow as HTMLElement, g.label);
      const pick = (): void => {
        this.trackRow = 1;
        this.selectGhost(i);
        this.refreshTrackRows();
      };
      b.addEventListener('click', pick);
      onPress(b, pick);
      this.ghostButtons.push(b);
    });
    this.selectGhost(0);
    this.conjNote = el('p', 'conj-note hidden', tbox);
    this.conjNote.setAttribute('role', 'status');
    this.goButton = el('button', 'menu-btn go-btn', tbox, t('menu.go'));
    this.goButton.addEventListener('click', () => this.launch());
    this.goButton.addEventListener('mouseenter', () => {
      this.trackRow = 3;
      this.refreshTrackRows();
    });
    el('p', 'menu-hint', tbox, t('hint.track'));

    this.picker.setDrivers(characters);
    this.duo.setDrivers(characters);
    this.selectLastDriver(0);
    this.selectTrack(this.trackSel);
    this.selectDiff(this.diffSel);
    this.selectLaps(this.lapSel);
    this.titleGroup.select('play');
    this.refreshTitleSlot();
    this.refreshSeason();
  }

  get selection(): MenuSelection {
    const a = this.duo.active ? this.duo.characterOf(0) : undefined;
    const b = this.duo.active ? this.duo.characterOf(1) : undefined;
    const [team, team2] = this.duo.pick.camp;
    return {
      ...this.oneByOne,
      ...(a ? { characterId: a.id } : {}),
      ...(b && b !== a ? { characterId2: b.id } : {}),
      ...(this.duo.active && this.teamMode ? { team, team2 } : {}),
    };
  }

  private get oneByOne(): MenuSelection {
    return {
      characterId: this.characters[Math.min(this.charSel, this.characters.length - 1)].id,
      trackId: this.tracks[this.trackSel]?.id ?? 'test',
      variant: this.variantOf(this.tracks[this.trackSel]),
      difficulty: DIFFICULTIES[this.diffSel],
      laps: this.relaisMode ? RELAIS_LAP_CHOICES[this.relaisLapSel] : (LAP_CHOICES[this.lapSel] ?? 3),
      players: this.players,
      ...(this.hasFall() ? { fall: loadFallMode(DIFFICULTIES[this.diffSel]) } : {}),
      ...(this.ttMode ? { timeTrial: true, ghost: GHOST_CHOICES[this.ghostSel]?.id ?? 'lap' } : {}),
      ...(this.battleMode ? { mode: 'battle' as const } : {}),
      ...(this.teamMode ? { mode: 'teams' as const, ...(this.players > 1 && this.p1Char >= 0 ? { team: this.teamSel1, team2: this.teamSel } : { team: this.teamSel }) } : {}),
      ...(this.relaisMode ? { mode: 'relais' as const } : {}),
      ...(this.conjMode ? { mode: 'conjugaison' as const, level: this.level } : {}),
      characterId2: this.twoPicks && this.p1Char >= 0 ? this.characters[Math.min(this.charSel, this.characters.length - 1)].id : undefined,
      ...(this.twoPicks && this.p1Char >= 0 ? { characterId: this.characters[this.p1Char].id } : {}),
    };
  }

  /** Circuit que « lancer » ferait courir, variante comprise ; null hors choix ferme (« Surprise », circuit indisponible). */
  get trackChoice(): string | null {
    const tr = this.tracks[this.trackSel];
    return tr?.available && !this.unfit(tr.id) ? variantTrackId(tr.id, this.variantOf(tr)) : null;
  }

  /** Joueurs locaux sélectionnés au titre (1 ou 2). */
  get playerCount(): number {
    return this.players;
  }

  /** Passe en mode 1 ou 2 joueurs (titre, tests). Réinitialise le choix des pilotes. */
  setPlayers(n: number): void {
    this.players = n >= 2 && !isTouchUi() ? 2 : 1; // un seul jeu de commandes au doigt
    this.charStep = 0;
    this.p1Char = -1;
    this.duo.enable(false);
    this.selectLastDriver(0);
    if (this.together) {
      const first = this.charSel < this.characters.length ? this.charSel : 0;
      this.duo.enable(true, first);
      const last = this.characters.findIndex((c, i) => c.id === this.lastDrivers[1] && c.unlocked && i !== first);
      this.duo.pick.restart(first, last >= 0 ? last : Math.max(0, this.picker.nextFree(first)));
    }
    this.refreshCharStep();
  }

  /** Les deux joueurs choisissent en même temps. */
  private get together(): boolean {
    return this.players > 1 && !this.relaisMode && !window.matchMedia(PHONE_QUERY).matches;
  }

  /** Écran ouvert et choix simultané : chaque joueur y navigue avec ses propres touches (Game → `Input.setDuoMenu`). */
  get duoPicking(): boolean {
    return this.screen === 'character' && this.duo.active;
  }

  /** Touches, manette ou partage changés. */
  refreshDuo(): void {
    this.duo.refresh();
  }

  /** Montre le dernier pilote validé par ce joueur s'il est jouable (J2 : et libre). */
  private selectLastDriver(player: number): boolean {
    const i = this.characters.findIndex((c) => c.id === this.lastDrivers[player]);
    const ok = i >= 0 && this.characters[i].unlocked && !(player === 1 && i === this.p1Char);
    if (ok) this.selectChar(i);
    else if (player === 0) this.selectChar(this.charSel);
    return ok;
  }

  private rememberDriver(player: number, id = this.characters[this.charSel].id): void {
    this.lastDrivers[player] = id;
    saveLastDriver(player, id);
    this.charBox.classList.remove('first-pick');
  }

  private readonly aids: HTMLButtonElement;

  /** Joueur qui choisit son pilote (0 = J1, 1 = J2) ; le second pilote d'un relais en solo reste au J1. */
  private get aidsPlayer(): number {
    return this.players > 1 ? this.charStep : 0;
  }

  private toggleAids(): void {
    setBeginnerAids(this.aidsPlayer, !beginnerAidsOn(this.aidsPlayer));
  }

  private refreshAids(): void {
    const p = this.aidsPlayer;
    const on = beginnerAidsOn(p);
    this.aids.classList.toggle('on', on);
    this.aids.classList.toggle('new', this.firstRun && !on);
    this.aids.setAttribute('aria-checked', String(on));
    const who = this.aids.querySelector('.aid-who') as HTMLElement;
    who.textContent = this.players > 1 ? playerTag(p) : '';
    who.className = `aid-who p${p + 1}`;
  }

  private readonly charBox: HTMLElement;
  private readonly splitRow: HTMLElement;

  private refreshSplitRow(): void {
    const cur = getSplitPref();
    this.splitRow.querySelectorAll<HTMLElement>('.split-btn').forEach((b) => b.classList.toggle('selected', b.dataset.pref === cur));
  }

  /** « Joueur 1 à gauche : … » avec un petit écran coupé en deux, selon le partage qu'aura vraiment la course. */
  private duoTitle(key: 'menu.pickDriverDuo' | 'menu.pickCampDuo'): string {
    const vertical = chooseLayout(2, window.innerWidth, window.innerHeight, getSplitPref()) === 'vertical';
    const first = this.charStep === 0;
    const side = vertical ? (first ? 'left' : 'right') : first ? 'top' : 'bottom';
    return t(key, {
      n: this.charStep + 1,
      side: t(`menu.side.${side}`),
      icon: `<i class="side-icon ${side}" aria-hidden="true"></i>`,
    });
  }

  private refreshDuoTitle(): void {
    if (this.duo.active) return this.duo.refresh();
    if (this.screen !== 'character' || this.players < 2 || this.relaisMode) return;
    this.charTitle.innerHTML = this.duoTitle(this.teamStep ? 'menu.pickCampDuo' : 'menu.pickDriverDuo');
  }

  /** Titre / marquage « J1 » de l'écran pilote selon l'étape. */
  private refreshCharStep(): void {
    const duo = this.players > 1 && !this.duo.active;
    this.charBox.classList.toggle('duo-pick', this.duo.active);
    if (this.duo.active) {
      this.charBox.classList.remove('duo', 'on-plus');
      this.charTitle.textContent = t('duo.title');
      this.splitRow.classList.remove('hidden');
      this.duo.refresh();
      return;
    }
    this.charTitle.innerHTML = !duo
      ? t('menu.pickDriver')
      : this.duoTitle('menu.pickDriverDuo');
    if (this.relaisMode) this.charTitle.textContent = (duo ? RELAIS_TEXTS.pickDuo : RELAIS_TEXTS.pickSolo)[this.charStep];
    if (this.conjMode) this.charTitle.textContent = CONJ_TEXTS.pick;
    this.charKeys.classList.toggle('hidden', !duo);
    this.splitRow.classList.toggle('hidden', !duo || this.relaisMode); // relais : un seul kart, en plein écran
    if (duo) this.charKeys.innerHTML = `<b class="menu-player p${this.charStep + 1}">${t('menu.playerControls', { n: this.charStep + 1 })}</b>${splitControlsHtml(this.charStep === 0 ? 0 : 1)}`;
    this.charBox.classList.toggle('duo', duo);
    this.refreshAids();
    this.charBox.classList.toggle('first-pick', !this.lastDrivers[0]);
    const p1 = this.twoPicks && this.charStep === 1 ? this.characters[this.p1Char] : undefined;
    this.picker.setTaken((c) => (c === p1 ? (duo ? playerTag(0) : RELAIS_TEXTS.taken) : null));
  }

  show(s: MenuScreen | null): void {
    if (s === 'track') {
      this.applyFirstRun();
      // La présélection du nouveau joueur ignore le mode : jamais d'ouverture sur un circuit grisé.
      if (this.conjMode || this.relaisMode) this.leaveShortTrack();
    }
    const from = this.screen;
    this.screen = s;
    if (s !== 'character') this.duo.close();
    if (s !== 'character' && s !== 'track') this.fromTitle = false;
    if (s === 'title' || s === 'track') this.refreshSeason();
    this.title.classList.toggle('hidden', s !== 'title');
    for (const id of HUB_IDS) this.hubs[id].root.classList.toggle('hidden', s !== id);
    this.charScreen.classList.toggle('hidden', s !== 'character');
    this.trackScreen.classList.toggle('hidden', s !== 'track');
    this.powersScreen.classList.toggle('hidden', s !== 'powers');
    this.recordsScreen.classList.toggle('hidden', s !== 'records');
    this.statsScreen.root.classList.toggle('hidden', s !== 'stats');
    this.battleScreen.classList.toggle('hidden', s !== 'battle');
    this.setTeamStep(false);
    if (s === 'character') {
      this.teamChosen = false;
      this.picker.setTeams(this.teamMode);
      this.charBox.classList.toggle('teams', this.teamMode);
      if (this.duo.active) this.duo.reopen(from === 'track');
      this.picker.open();
      this.duo.open(this.teamMode);
    }
    if (s === 'battle') {
      this.battleRow = 0;
      this.renderBattle();
    }
    if (s === 'title') {
      this.refreshTitleSlot();
      this.titleGroup.restore();
    } else if (isHub(s)) this.hubs[s].restore();
    if (s === 'track') {
      this.deck.load();
      this.applyTimeTrialLayout();
      this.trackRow = 0;
      this.refreshTrackRows();
      this.refreshTrackRecords();
      this.deck.reveal();
    }
    if (s === 'records') {
      this.records?.load(); // relit le stockage (autre onglet, effacement…)
      const cur = this.recTrackIds.indexOf(this.tracks[this.trackSel]?.id ?? '');
      this.recTrack = cur >= 0 ? cur : 0;
      this.recDiff = this.diffSel;
      this.recRow = 0;
      this.recBtn = 0;
      this.recConfirm = false;
      this.renderRecords();
    }
    if (s === 'stats') this.statsScreen.open();
    if (s === 'track') this.onTrackChange?.(this.tracks[this.trackSel]?.id ?? '');
    this.onScreenChange?.(s);
  }

  /** Présélection du nouveau joueur, course simple à un seul seulement (ni relais, ni conjugaison, ni à deux). */
  private applyFirstRun(): void {
    if (!this.firstRun) return;
    const soft = this.players === 1 && !this.relaisMode && !this.conjMode;
    if (!this.diffChosen && !this.conjMode) this.selectDiff(soft ? DIFFICULTIES.indexOf(FIRST_RUN_DIFFICULTY) : DEFAULT_DIFFICULTY);
    if (this.trackChosen) return;
    const lyon = soft ? this.tracks.findIndex((x) => x.id === FIRST_RUN_TRACK && x.available) : -1;
    this.selectTrack(lyon >= 0 ? lyon : Math.max(0, this.tracks.findIndex((x) => x.available)));
  }

  /** Première course terminée : retour aux règles habituelles (la difficulté choisie par le joueur reste). */
  endFirstRun(): void {
    if (!this.firstRun) return;
    if (!this.diffChosen && !this.conjMode) this.selectDiff(DEFAULT_DIFFICULTY);
    this.firstRun = false;
    this.refreshAids();
  }

  /** `who` : joueur à l'origine de l'action (choix des pilotes à deux), -1 = n'importe lequel. */
  nav(a: MenuAction, who: DuoWho = -1): void {
    switch (this.screen) {
      case 'title':
        this.titleGroup.nav(a);
        break;
      case 'play':
      case 'party':
      case 'options':
        if (!this.hubs[this.screen].nav(a)) this.show('title');
        break;
      case 'lang':
        if (!this.hubs.lang.nav(a)) this.show(this.langFrom);
        break;
      case 'records':
        this.recordsNav(a);
        break;
      case 'stats':
        if (!this.statsScreen.nav(a)) this.show('options');
        break;
      case 'battle':
        this.battleNav(a);
        break;
      case 'powers': {
        const list = this.powersScreen.querySelector('.power-list');
        if (a === 'up' || a === 'down') list?.scrollBy({ top: a === 'up' ? -120 : 120 });
        else if (a === 'back' || a === 'confirm') this.show('options');
        break;
      }
      case 'character': {
        if (this.duo.active) {
          this.duo.nav(a, who);
          break;
        }
        if (this.teamStep) {
          const i = TEAM_CHOICES.indexOf(this.teamSel);
          if (a === 'left' || a === 'right') this.selectTeam(TEAM_CHOICES[Math.max(0, Math.min(TEAM_CHOICES.length - 1, i + (a === 'left' ? -1 : 1)))]);
          else if (a === 'confirm') this.confirmChar();
          else this.setTeamStep(false);
          break;
        }
        if (this.picker.nav(a)) break;
        if (a === 'confirm') this.confirmChar();
        else if (a === 'back') {
          if (this.twoPicks && this.charStep === 1) {
            // J2 → retour au choix de J1 (sélection replacée sur son pilote)
            const p1 = this.p1Char;
            this.charStep = 0;
            this.p1Char = -1;
            this.teamSel = this.teamSel1;
            this.teamChosen = false;
            this.refreshCharStep();
            if (p1 >= 0) this.selectChar(p1);
          } else this.leaveDrivers();
        }
        break;
      }
      case 'track': {
        if (a === 'back') {
          this.show('character');
          this.refreshCharStep();
        }
        else if (this.navConj(a)) {
          /* lignes de la Conjugaison */
        }
        else if (this.navVariant(a)) {
          /* ligne « Variante » (agent-track-artist) */
        }
        else if (this.navFall(a)) {
          /* ligne « En cas de chute » */
        }
        else if (this.ttMode && (a === 'up' || a === 'down')) this.trackRow = a === 'up' ? (this.trackRow === 3 ? 1 : 0) : this.trackRow === 0 ? 1 : 3;
        else if (this.ttMode && this.trackRow === 1 && (a === 'left' || a === 'right'))
          this.selectGhost((this.ghostSel + (a === 'left' ? GHOST_CHOICES.length - 1 : 1)) % GHOST_CHOICES.length);
        else if (a === 'up') this.trackRow = Math.max(0, this.trackRow - 1);
        else if (a === 'down') this.trackRow = Math.min(3, this.trackRow + 1);
        else if (a === 'left' || a === 'right') {
          const d = a === 'left' ? -1 : 1;
          if (this.trackRow === 0) {
            const n = this.trackCards.length;
            this.trackChosen = true;
            this.selectTrack((this.trackSel + d + n) % n);
          } else if (this.trackRow === 1) this.selectDiff(Math.max(0, Math.min(DIFFICULTIES.length - 1, this.diffSel + d)), true);
          else if (this.trackRow === 2 && this.relaisMode) this.selectRelaisLaps(Math.max(0, Math.min(RELAIS_LAP_CHOICES.length - 1, this.relaisLapSel + d)));
          else if (this.trackRow === 2) this.selectLaps(Math.max(0, Math.min(LAP_CHOICES.length - 1, this.lapSel + d)));
        } else if (a === 'confirm') this.launch();
        this.refreshTrackRows();
        break;
      }
    }
  }

  /** Valide la carte montrée : pilote (J1 puis J2, puis la suite du mode choisi) ou « + Mon pilote » (Atelier). */
  private confirmChar(): void {
    const i = this.charSel;
    if (i >= this.characters.length) {
      this.onWorkshop?.(null);
      return;
    }
    if (!this.picker.available(i)) {
      this.picker.shake(i);
      return;
    }
    if (this.teamMode && !this.teamStep && !this.teamChosen && campOf(this.characters[i]) === 'sans-boussole') {
      this.setTeamStep(true);
      return;
    }
    this.rememberDriver(this.twoPicks ? this.charStep : 0);
    if (this.twoPicks && this.charStep === 0) {
      this.p1Char = i;
      this.charStep = 1;
      this.setTeamStep(false);
      this.teamSel1 = this.teamSel;
      this.teamSel = 'auto';
      this.teamChosen = false;
      this.refreshCharStep();
      // J2 : son dernier pilote, sinon le suivant disponible du même onglet.
      if (this.selectLastDriver(1)) return;
      const next = this.picker.nextFree(i);
      if (next >= 0) this.selectChar(next);
    } else this.driversDone();
  }

  /** Pilotes choisis : la suite du mode. */
  private driversDone(): void {
    if (this.gpPick) this.gpPick.onPick(this.selection);
    else if (this.battleMode) this.start(this.selection);
    else this.show('track');
  }

  /** Retour depuis le choix des pilotes. */
  private leaveDrivers(): void {
    if (this.gpPick) this.gpPick.onBack();
    else if (this.battleMode) {
      this.battleMode = false;
      this.show('battle');
    } else this.show(this.fromTitle ? 'title' : this.players > 1 ? 'party' : 'play');
  }

  /** Relit la date : pastille du titre, étoile de la carte et du bouton du mode. */
  private refreshSeason(): void {
    const s = seasonOn(this.now());
    const i = s ? this.tracks.findIndex((x) => x.id === s.trackId && x.available && x.variants?.some((v) => v.id === s.variant)) : -1;
    this.season = i >= 0 ? s : null;
    this.seasonButton.classList.toggle('hidden', !this.season);
    if (this.season) (this.seasonButton.lastElementChild as HTMLElement).textContent = this.seasonText;
    this.trackCards.forEach((c, j) => this.markSeason(c, j === i));
    this.refreshVariants();
  }

  private get seasonText(): string {
    return this.season ? t('season.now', { name: t(this.season.label) }) : '';
  }

  /** Étoile de saison, doublée d'un texte (lecteurs d'écran, info-bulle). */
  private markSeason(e: HTMLElement, on: boolean): void {
    e.querySelector('.season-badge')?.remove();
    e.classList.toggle('in-season', on);
    e.title = on ? this.seasonText : '';
    if (!on) return;
    const b = el('span', 'season-badge', e, STAR);
    b.setAttribute('role', 'img');
    b.setAttribute('aria-label', this.seasonText);
  }

  /** Pastille du titre : course simple, ville et mode choisis ; il reste le pilote, les réglages et le départ. */
  private openSeason(): void {
    const s = this.season;
    if (!s) return;
    this.pickDriver(1);
    this.fromTitle = true;
    this.selectTrack(this.tracks.findIndex((x) => x.id === s.trackId));
    this.selectVariant(s.variant);
  }

  private get surprise(): boolean {
    return this.trackSel === this.tracks.length;
  }

  /** Carte « Surprise » : tire puis lance. La course, les records et « Rejouer » ne connaissent que le vrai circuit. */
  private launchSurprise(): boolean {
    const d = drawSurprise(this.tracks, this.lastSurprise, (id) => !this.unfit(id));
    const tr = d && this.tracks.find((x) => x.id === d.trackId);
    if (!d || !tr) return false;
    this.lastSurprise = d;
    const mode = tr.variants?.find((v) => v.id === d.variant)?.label ?? '';
    const fall = this.hasFall(tr) ? { fall: loadFallMode(DIFFICULTIES[this.diffSel]) } : {};
    this.start({ ...this.selection, ...d, ...fall }, t('menu.surpriseDrawn', { city: tr.city, mode }));
    return true;
  }

  private launch(): void {
    if (this.surprise && this.launchSurprise()) return;
    const t = this.tracks[this.trackSel];
    if (!t || !t.available || this.unfit(t.id)) {
      this.trackCards[this.trackSel]?.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], 200);
      return;
    }
    this.start(this.selection);
  }

  private start(sel: MenuSelection, announce?: string): void {
    saveLastRace(sel);
    this.onStart?.(sel, announce);
  }

  /** « ← Retour » : même effet qu'Échap. */
  private bar(screen: HTMLElement, box: HTMLElement, title: HTMLElement | null): void {
    screenBar(screen, box, title, () => this.nav('back'), 'menu-back');
  }

  /** Panneau fermé : le focus revient sur l'entrée sélectionnée du titre ou du sous-menu affiché. */
  refocus(): void {
    if (this.screen === 'title') this.titleGroup.restore();
    else if (isHub(this.screen)) this.hubs[this.screen].restore();
  }

  private langFrom: 'title' | 'options' = 'title';
  /** Choix de la langue ; « Retour » ramène d'où l'on vient. */
  private openLang(from: 'title' | 'options'): void {
    this.langFrom = from;
    this.show('lang');
    this.hubs.lang.select(getLang());
  }

  /** Sous-menu ouvert depuis le titre : première entrée sélectionnée (au retour d'un écran, la sélection est gardée). */
  private openHub(id: HubId): void {
    this.hubs[id].select('');
    this.show(id);
  }

  private startTutorial(): void {
    this.setConjMode(false);
    this.battleMode = this.ttMode = this.teamMode = this.relaisMode = false; // la fin du tutoriel mène au choix du pilote d'une course simple
    this.gpPick = null;
    this.setPlayers(1);
    this.setTutorialPrompt(false);
    this.onTutorial?.();
  }

  // ───────── Conjugaison : niveau, lecture, circuits trop courts ─────────

  private get level(): ConjLevel {
    return CONJ_LEVELS[this.levelSel];
  }

  /** Entre dans le mode ou en sort : vitesse et tours viennent de ses propres réglages, puis de ceux de la course simple. */
  private setConjMode(on: boolean): void {
    if (on === this.conjMode) return;
    this.conjMode = on;
    const s = loadConj();
    if (on) {
      this.levelSel = CONJ_LEVELS.indexOf(s.level);
      this.readOn = s.read;
    }
    this.selectDiff(on ? DIFFICULTIES.indexOf(s.difficulty) : loadDifficulty());
    this.selectLaps(Math.max(0, LAP_CHOICES.indexOf(on ? s.laps : loadLaps())));
    this.selectTrack(this.trackSel);
  }

  /** Rouvre l'écran du circuit et du niveau (« Changer de niveau », à la fin d'une course). */
  openConjugaison(level: ConjLevel): void {
    this.battleMode = this.ttMode = this.teamMode = this.relaisMode = false;
    this.gpPick = null;
    this.setConjMode(true);
    this.setPlayers(1);
    if (level !== this.level) this.selectLevel(CONJ_LEVELS.indexOf(level));
    this.show('track');
    this.trackRow = LEVEL_ROW;
    this.refreshTrackRows();
  }

  /** Changer de niveau remet la vitesse conseillée ; elle reste modifiable. */
  private selectLevel(i: number): void {
    this.levelSel = i;
    updateConj({ level: this.level });
    this.selectDiff(DIFFICULTIES.indexOf(CONJ_DIFFICULTY[this.level]));
    this.leaveShortTrack();
  }

  private selectRead(on: boolean): void {
    this.readOn = on;
    updateConj({ read: on });
    this.refreshConj();
  }

  private tooShort(id: string): boolean {
    return this.conjMode && CONJ_TRACKS_TOO_SHORT[conjGroup(this.level)].includes(id);
  }

  /** Circuit réservé à la course simple (`TrackMeta.raceOnly`), alors qu'on prépare un Relais ou une Conjugaison. */
  private reserved(id: string): boolean {
    return (this.conjMode || this.relaisMode) && !!this.tracks.find((x) => x.id === id)?.raceOnly;
  }

  /** Circuit grisé dans le mode choisi. */
  private unfit(id: string): boolean {
    return this.tooShort(id) || this.reserved(id);
  }

  /** Circuit trop court pour le niveau, ou réservé à la course simple : on montre le premier qui convient. */
  private leaveShortTrack(): void {
    this.selectTrack(fitTrackIndex(this.tracks, this.trackSel, (id) => this.unfit(id)));
  }

  /** Lignes de l'écran dans l'ordre affiché ; gauche et droite des autres lignes passent par la navigation commune. */
  private navConj(a: MenuAction): boolean {
    if (!this.conjMode) return false;
    if (a === 'up' || a === 'down') {
      const rows = [0, ...(this.hasVariants() ? [VARIANT_ROW] : []), LEVEL_ROW, ...(this.canRead?.() ? [READ_ROW] : []), 1, 2, 3];
      const i = rows.indexOf(this.trackRow) + (a === 'up' ? -1 : 1);
      this.trackRow = rows[Math.max(0, Math.min(rows.length - 1, i))];
      return true;
    }
    const side = a === 'left' || a === 'right';
    if (this.trackRow === LEVEL_ROW && side) {
      const i = Math.max(0, Math.min(CONJ_LEVELS.length - 1, this.levelSel + (a === 'left' ? -1 : 1)));
      if (i !== this.levelSel) this.selectLevel(i);
      return true;
    }
    if (this.trackRow === READ_ROW && (side || a === 'confirm')) {
      this.selectRead(!this.readOn);
      return true;
    }
    return false;
  }

  /** Niveau choisi, circuits grisés et ligne d'aide : circuit trop court, sinon vitesse élevée, sinon record du niveau. */
  refreshConj(): void {
    if (!this.trackCards.length || !this.conjNote) return;
    const on = this.conjMode;
    this.levelButtons.forEach((b, i) => b.classList.toggle('selected', i === this.levelSel));
    this.readButton.setAttribute('aria-checked', String(this.readOn));
    this.readButton.classList.toggle('selected', this.readOn);
    this.readButton.classList.toggle('hidden', !this.canRead?.());
    this.conjNote.classList.toggle('hidden', !on);
    this.tracks.forEach((tr, i) => this.trackCards[i].classList.toggle('short', this.unfit(tr.id)));
    const tr = this.tracks[this.trackSel];
    this.goButton.disabled = !this.surprise && (!tr?.available || this.unfit(tr.id));
    if (!on) return;
    const record = loadConj().records[this.level];
    const faster = this.diffSel > DIFFICULTIES.indexOf(CONJ_DIFFICULTY[this.level]);
    this.conjNote.textContent = tr && this.reserved(tr.id) ? t('menu.raceOnly') : tr && this.tooShort(tr.id) ? CONJ_TEXTS.shortNote : faster ? CONJ_TEXTS.faster : record ? recordText(record) : '';
  }

  /** Course, contre-la-montre, Coalitions, Relais ou Conjugaison → choix du pilote. */
  private pickDriver(players: number, mode: 'race' | 'timeTrial' | 'teams' | 'relais' | 'conjugaison' = 'race'): void {
    this.battleMode = false;
    this.gpPick = null;
    this.ttMode = mode === 'timeTrial';
    this.teamMode = mode === 'teams';
    this.relaisMode = mode === 'relais';
    this.setConjMode(mode === 'conjugaison');
    if (this.conjMode || this.relaisMode) this.leaveShortTrack();
    this.teamSel = this.teamSel1 = 'auto';
    this.duo.setCamps('auto', 'auto');
    this.setPlayers(players);
    this.show('character');
  }

  /** Coalitions à deux et Relais, « Changer de pilote » : on reprend au choix de J1, camps gardés. */
  restartDrivers(): void {
    this.teamSel = this.teamSel1;
    this.setPlayers(this.relaisMode ? this.players : 2);
    this.show('character');
  }

  // ───────── Coalitions : choix du camp ─────────

  /** Phrase « alliés » ou « adversaires » à deux ; '' tant que J2 n'a pas la main. */
  private duoLine(): string {
    if (this.duo.active) return this.duo.alliance();
    if (!this.teamMode || this.players < 2 || this.p1Char < 0) return '';
    const c2 = this.characters[this.charSel];
    if (!c2) return '';
    return duoAllied(resolveChoice(this.characters[this.p1Char], this.teamSel1), resolveChoice(c2, this.teamSel)) ? TEAM_TEXTS.duoSame : TEAM_TEXTS.duoOpposed;
  }

  private selectTeam(t: TeamChoice): void {
    this.teamSel = t;
    for (const b of this.teamButtons) {
      b.classList.toggle('selected', b.dataset.team === t);
      b.setAttribute('aria-pressed', String(b.dataset.team === t));
    }
    const line = this.duoLine();
    this.teamDuo.textContent = line;
    this.teamDuo.classList.toggle('hidden', line === '');
  }

  private setTeamStep(on: boolean): void {
    if (on === this.teamStep) return;
    this.teamStep = on;
    this.teamRow.classList.toggle('active', on);
    if (on && this.players > 1) this.charTitle.innerHTML = this.duoTitle('menu.pickCampDuo');
    else if (on) this.charTitle.textContent = TEAM_TEXTS.campTitle;
    else this.refreshCharStep();
  }

  /** Ligne du camp sous la fiche : imposé, ou sélecteur pour un pilote sans boussole. */
  private refreshTeamRow(c: CharacterDef): void {
    const camp = campOf(c);
    const free = camp === 'sans-boussole';
    this.teamRow.classList.toggle('free', free);
    this.teamLabel.innerHTML = free ? TEAM_TEXTS.freeCamp : TEAM_TEXTS.campOf(`${teamChip(camp)} ${TEAM_NAMES[camp]}`);
    for (const b of this.teamButtons) b.classList.toggle('hidden', !free);
    this.selectTeam(this.teamSel);
  }

  // ───────── « Rejouer » ─────────

  /** Dernière course si elle est encore jouable telle quelle. */
  private readLastRace(): MenuSelection | null {
    const l = loadLastRace();
    if (l && l.players > 1 && isTouchUi()) return null;
    if (!l || !DIFFICULTIES.includes(l.difficulty) || !(l.mode === 'relais' ? RELAIS_LAP_CHOICES : LAP_CHOICES).includes(l.laps)) return null;
    const ok = (id: string | undefined): boolean => this.characters.some((c) => c.id === id && c.unlocked);
    if (!ok(l.characterId) || ((l.players > 1 || l.mode === 'relais') && !ok(l.characterId2))) return null;
    if (l.mode !== 'battle' && !this.tracks.some((t) => t.id === l.trackId && t.available)) return null;
    if ((l.mode === 'relais' || l.mode === 'conjugaison') && this.tracks.some((t) => t.id === l.trackId && t.raceOnly)) return null;
    if (l.mode === 'conjugaison' && (!l.level || CONJ_TRACKS_TOO_SHORT[conjGroup(l.level)].includes(l.trackId))) return null;
    return l;
  }

  private lastRaceSummary(l: MenuSelection): string {
    const name = (id: string | undefined): string => this.characters.find((c) => c.id === id)?.name ?? '';
    // À deux : sans les prénoms, pour que le résumé tienne sur un petit écran.
    const short = (id: string | undefined): string => {
      const c = this.characters.find((x) => x.id === id);
      return c ? familyName(c) : '';
    };
    const parts = [l.players > 1 || l.mode === 'relais' ? t('menu.pairNames', { a: short(l.characterId), b: short(l.characterId2) }) : name(l.characterId)];
    if (l.mode === 'battle') parts.push(REPLAY_TEXTS.battle);
    else {
      const tr = this.tracks.find((x) => x.id === l.trackId);
      const v = l.variant && l.variant !== 'normal' ? tr?.variants?.find((x) => x.id === l.variant)?.label : undefined;
      parts.push(`${tr ? cityName(tr.id, tr.city) : ''}${v && l.variant ? ` (${variantName(l.variant, v)})` : ''}`);
    }
    if (l.mode === 'teams') parts.push(REPLAY_TEXTS.teams);
    if (l.mode === 'relais') parts.push((l.players > 1 ? PARTY_ENTRIES : PLAY_ENTRIES).relais.label);
    if (l.mode === 'conjugaison' && l.level) parts.push(`${PLAY_ENTRIES.conjugaison.label} ${CONJ_LEVEL_LABEL[l.level]}`);
    parts.push(l.timeTrial ? REPLAY_TEXTS.timeTrial : (DIFFICULTY_CHOICES.find((d) => d.id === l.difficulty)?.title ?? ''));
    return parts.join(' · ');
  }

  /** Pilote de la dernière course (vedette du titre). */
  get lastPilot(): CharacterDef | undefined {
    return this.characters.find((c) => c.id === this.lastRace?.characterId);
  }

  /** Relance la dernière course ; les menus reprennent ses réglages (retour depuis la course). */
  private replay(): void {
    const l = this.lastRace;
    if (!l) return;
    this.gpPick = null;
    this.battleMode = l.mode === 'battle';
    this.ttMode = !!l.timeTrial;
    this.teamMode = l.mode === 'teams';
    this.relaisMode = l.mode === 'relais';
    this.setConjMode(l.mode === 'conjugaison');
    if (l.level) this.selectLevel(CONJ_LEVELS.indexOf(l.level));
    this.teamSel = this.teamSel1 = l.team ?? 'auto';
    this.setPlayers(l.players);
    this.battlePlayers = l.players;
    const first = this.characters.findIndex((c) => c.id === l.characterId);
    if (this.duo.active) {
      this.duo.setCamps(l.team ?? 'auto', l.team2 ?? 'auto');
      this.duo.pick.restart(first, this.characters.findIndex((c) => c.id === l.characterId2));
      this.duo.refresh();
    } else this.selectChar(first);
    if (l.mode !== 'battle') {
      this.selectTrack(this.tracks.findIndex((t) => t.id === l.trackId));
      this.selectVariant(l.variant ?? 'normal');
      if (this.relaisMode) this.selectRelaisLaps(RELAIS_LAP_CHOICES.indexOf(l.laps));
      else this.selectLaps(LAP_CHOICES.indexOf(l.laps));
    }
    this.selectDiff(DIFFICULTIES.indexOf(l.difficulty));
    this.diffChosen = this.trackChosen = true; // les réglages rejoués restent au retour
    this.selectGhost(Math.max(0, GHOST_CHOICES.findIndex((g) => g.id === l.ghost)));
    this.start(l);
  }

  /** Sous « Jouer » : tutoriel (jamais joué) ou « Rejouer », jamais les deux. */
  private refreshTitleSlot(): void {
    this.lastRace = this.readLastRace();
    this.replayRow.classList.toggle('hidden', !this.lastRace);
    if (this.lastRace) this.replayInfo.textContent = this.lastRaceSummary(this.lastRace);
    this.tutoPrompt.classList.toggle('hidden', !this.tutorialWanted || !!this.lastRace);
  }

  private readonly pickButton: HTMLButtonElement;

  private selectChar(i: number): void {
    this.charSel = i;
    this.pickButton.disabled = i < this.characters.length && !this.picker.available(i);
    this.picker.select(i);
    window.clearTimeout(this.previewTimer);
    this.charBox.classList.toggle('on-plus', i >= this.characters.length);
    if (i >= this.characters.length) {
      this.charDetail.innerHTML = `<div class="cd-head"><b style="color:#ffd23f">+ ${t('menu.myDriver')}</b> <small>${t('title.workshop')}</small></div>
        <div class="cd-body"><div class="cd-plus">${t('menu.myDriverText')}</div></div>`;
      return;
    }
    const c = this.characters[i];
    this.charDetail.innerHTML = driverSheetHtml(c);
    this.refreshTeamRow(c);
    if (c.custom) {
      const edit = el('button', 'diff-btn perso-edit', this.charDetail.querySelector('.cd-head') as HTMLElement, `🔧 ${t('menu.edit')}`);
      edit.dataset.testid = 'perso-edit';
      edit.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onWorkshop?.(c.id);
      });
    }
    if (this.screen === 'character') this.previewTimer = window.setTimeout(() => this.onCharacterChange?.(c), PREVIEW_DELAY_MS);
    else this.onCharacterChange?.(c);
  }

  private selectTrack(i: number): void {
    this.trackSel = i;
    this.trackCards.forEach((c, j) => c.classList.toggle('selected', j === i));
    this.deck.show(i);
    this.refreshConj();
    this.refreshVariants();
    this.refreshFall();
    if (this.screen === 'track') this.onTrackChange?.(this.tracks[i]?.id ?? '');
  }

  /** Variantes (agent-track-artist) — variante retenue pour un circuit (mémorisée, sinon Normal). */
  variantOf(t: MenuTrack | undefined): TrackVariantId {
    if (!t?.variants || t.variants.length === 0) return 'normal';
    const v = this.variantChoice[t.id];
    return t.variants.find((x) => x.id === v)?.id ?? 'normal';
  }

  /** Choisit la variante du circuit sélectionné (mémorisée dans localStorage). */
  selectVariant(id: TrackVariantId): void {
    const t = this.tracks[this.trackSel];
    if (!t?.variants?.some((v) => v.id === id)) return;
    this.variantChoice[t.id] = id;
    try {
      localStorage.setItem(VARIANTS_STORAGE_KEY, JSON.stringify(this.variantChoice));
    } catch {
      /* stockage indisponible */
    }
    this.refreshVariants();
    this.refreshTrackRecords();
  }

  private hasVariants(): boolean {
    const t = this.tracks[this.trackSel];
    return !!t?.available && (t.variants?.length ?? 0) > 1;
  }

  /** Boutons de la ligne « Variante » pour le circuit sélectionné. */
  private refreshVariants(): void {
    const row = this.variantRow;
    if (!row) return;
    const t = this.tracks[this.trackSel];
    row.querySelectorAll('.variant-btn').forEach((b) => b.remove());
    row.classList.toggle('surprise', this.surprise);
    row.classList.remove('storm', 'burle', 'concert', 'acqua');
    row.style.display = this.hasVariants() || this.surprise ? '' : 'none';
    if (!this.hasVariants() || !t?.variants) {
      if (this.trackRow === VARIANT_ROW) this.trackRow = 0;
      return;
    }
    const cur = this.variantOf(t);
    row.classList.toggle('storm', cur === 'tempete' || cur === 'burle' || cur === 'concert' || cur === 'acqua');
    row.classList.toggle('burle', cur === 'burle');
    row.classList.toggle('concert', cur === 'concert');
    row.classList.toggle('acqua', cur === 'acqua');
    for (const v of t.variants) {
      const b = el('div', `diff-btn variant-btn${v.id === cur ? ' selected' : ''}`, row, v.label);
      b.dataset.variant = v.id;
      if (this.season?.trackId === t.id && this.season.variant === v.id) this.markSeason(b, true);
      const pick = (): void => {
        this.trackRow = VARIANT_ROW;
        this.selectVariant(v.id);
        this.refreshTrackRows();
      };
      b.addEventListener('click', pick);
      onPress(b, pick);
    }
  }

  /** Navigation de la ligne « Variante » (insérée entre les circuits et la ligne suivante). true = action consommée. */
  private navVariant(a: MenuAction): boolean {
    if (!this.hasVariants()) return false;
    if (this.trackRow === 0 && a === 'down') {
      this.trackRow = VARIANT_ROW;
      return true;
    }
    if (this.trackRow === 1 && a === 'up') {
      this.trackRow = VARIANT_ROW;
      return true;
    }
    if (this.trackRow !== VARIANT_ROW) return false;
    if (a === 'up') this.trackRow = 0;
    else if (a === 'down') this.trackRow = 1;
    else if (a === 'left' || a === 'right') {
      const t = this.tracks[this.trackSel];
      const list = t?.variants ?? [];
      const i = Math.max(0, list.findIndex((v) => v.id === this.variantOf(t)));
      const n = list.length;
      const next = list[(i + (a === 'left' ? n - 1 : 1)) % n];
      if (next) this.selectVariant(next.id);
    } else if (a === 'confirm') this.launch();
    else return false;
    return true;
  }

  /** Le réglage de chute se choisit ici : circuit concerné, hors contre-la-montre (toujours strict) et Conjugaison. */
  private hasFall(t: MenuTrack | undefined = this.tracks[this.trackSel]): boolean {
    return !!t?.available && t.fall === true && !this.ttMode && !this.conjMode;
  }

  private selectFall(m: FallMode): void {
    saveFallMode(DIFFICULTIES[this.diffSel], m);
    this.refreshFall();
  }

  /** Choix de la cylindrée montrée : défaut doux en 50cc, strict ailleurs. */
  private refreshFall(): void {
    const row = this.fallRow;
    if (!row) return;
    const on = this.hasFall();
    row.classList.toggle('hidden', !on);
    if (!on && this.trackRow === FALL_ROW) this.trackRow = 2;
    const cur = loadFallMode(DIFFICULTIES[this.diffSel]);
    row.querySelectorAll<HTMLElement>('.fall-btn').forEach((b) => b.classList.toggle('selected', b.dataset.fall === cur));
  }

  /** Ligne « En cas de chute », entre les tours et le bouton. true = action consommée. */
  private navFall(a: MenuAction): boolean {
    if (!this.hasFall()) return false;
    if ((this.trackRow === 2 && a === 'down') || (this.trackRow === 3 && a === 'up')) this.trackRow = FALL_ROW;
    else if (this.trackRow !== FALL_ROW) return false;
    else if (a === 'up') this.trackRow = 2;
    else if (a === 'down') this.trackRow = 3;
    else if (a === 'left' || a === 'right') this.selectFall(a === 'left' ? 'strict' : 'soft');
    else return false;
    return true;
  }

  /** `byPlayer` : choix fait à l'écran. Un nouveau joueur n'a rien d'écrit sans cela. */
  private selectDiff(i: number, byPlayer = false): void {
    if (byPlayer) this.diffChosen = true;
    this.diffSel = i;
    this.refreshFall();
    this.diffButtons.forEach((b, j) => b.classList.toggle('selected', j === i));
    this.refreshTrackRecords();
    if (this.conjMode) {
      updateConj({ difficulty: DIFFICULTIES[i] });
      this.refreshConj();
      return;
    }
    if (this.firstRun && !byPlayer) return;
    try {
      localStorage.setItem(DIFFICULTY_STORAGE_KEY, DIFFICULTIES[i]);
    } catch {
      /* stockage indisponible */
    }
  }

  private selectLaps(i: number): void {
    this.lapSel = i;
    this.lapButtons.forEach((b, j) => b.classList.toggle('selected', j === i));
    this.refreshTrackRecords();
    if (this.conjMode) {
      updateConj({ laps: LAP_CHOICES[i] });
      return;
    }
    try {
      localStorage.setItem(LAPS_STORAGE_KEY, String(LAP_CHOICES[i]));
    } catch {
      /* stockage indisponible */
    }
  }

  /** Relais : 2 ou 4 tours, mémorisés sans toucher au choix de la course simple. */
  private selectRelaisLaps(i: number): void {
    this.relaisLapSel = i;
    this.relaisLapButtons.forEach((b, j) => b.classList.toggle('selected', j === i));
    try {
      localStorage.setItem(RELAIS_LAPS_STORAGE_KEY, String(RELAIS_LAP_CHOICES[i]));
    } catch {
      /* stockage indisponible */
    }
  }

  private tipIndex = -1;
  private readonly playTip: HTMLElement;

  /** Astuce suivante du choix de mode (une ligne). */
  private rotateTip(): void {
    const touch = document.documentElement.classList.contains('mk-mobile');
    const tips = touch ? TOUCH_TIPS : keyboardTips();
    this.tipIndex = (this.tipIndex + 1) % tips.length;
    // Clavier non reconnu (QWERTZ, Dvorak…) : le conseil remplace l'astuce.
    const advice = touch ? '' : adviceHtml();
    this.playTip.innerHTML = advice ? advice.replace(/^<p class="kb-advice">|<\/p>$/g, '') : tips[this.tipIndex];
  }

  /** Proposition « Première fois ? » du titre (non bloquante ; « Jouer » reste sélectionné). */
  setTutorialPrompt(show: boolean): void {
    this.tutorialWanted = show;
    this.refreshTitleSlot();
  }

  /** Une course part sans réponse à la proposition : ne plus la faire. true = elle était en attente. */
  dismissTutorialPrompt(): boolean {
    if (!this.tutorialWanted) return false;
    this.setTutorialPrompt(false);
    return true;
  }

  /** Affiche l'état du son sur le bouton 🔊/🔇 du titre. */
  setMuted(muted: boolean): void {
    const b = this.muteButton;
    b.textContent = muteIcon(muted);
    b.setAttribute('aria-label', muted ? MUTE_TEXTS.off : MUTE_TEXTS.on);
    b.setAttribute('aria-pressed', String(muted));
    b.classList.toggle('muted', muted);
  }

  /**
   * Bouton « Cookies » des Options : `fn` rouvre le bandeau de consentement (src/analytics).
   * null = masqué (mesure d'audience désactivée).
   */
  setCookiesAction(fn: (() => void) | null): void {
    this.onCookies = fn;
    this.cookiesButton.classList.toggle('hidden', !fn);
  }

  /** Branche le carnet de records (Game) et rafraîchit les cartes de circuit. */
  setRecords(book: RecordBook | null): void {
    this.records = book;
    this.refreshTrackRecords();
    if (this.screen === 'records') this.renderRecords();
  }

  /** Branche « Mon palmarès » (Game). */
  setStats(book: StatsBook): void {
    this.statsScreen.book = book;
  }

  /** Record du tour + record total (difficulté et nombre de tours choisis) sous chaque carte de circuit. */
  refreshTrackRecords(): void {
    const book = this.records;
    if (!book || !this.trackCards) return;
    const diff: string = this.ttMode ? TT_CATEGORY : DIFFICULTIES[this.diffSel];
    const laps = this.ttMode ? TT_LAPS : (LAP_CHOICES[this.lapSel] ?? 3);
    this.tracks.forEach((tr, i) => {
      const box = this.trackCards[i]?.querySelector('.track-rec');
      if (!box) return;
      if (this.teamMode || this.relaisMode || this.conjMode) {
        // Coalitions, Relais : aucun record. Conjugaison : un record par niveau, pas par circuit.
        box.textContent = this.reserved(tr.id) ? t('menu.raceOnly') : this.tooShort(tr.id) ? CONJ_TEXTS.short : '';
        return;
      }
      const key = recordTrackKey(tr.id, this.variantOf(tr)); // records séparés par variante (agent-track-artist)
      const lap = book.bestLap(key, diff);
      const tot = book.bestTotal(key, diff, laps);
      box.innerHTML =
        lap || tot
          ? `<div>${t('menu.recLap', { time: lap ? formatTime(lap.time) : '—' })}</div><div>${t('menu.recTotal', { n: laps, time: tot ? formatTime(tot.time) : '—' })}</div>`
          : '';
    });
    this.deck.show(this.trackSel);
  }

  private charName(id: string): string {
    const c = findCharacter(id);
    // Pilote perso : marqué « perso » (supprimé depuis : « Pilote perso »).
    if (id.startsWith('perso-')) return `${c?.name ?? t('menu.customDriver')}<small class="rec-perso">${t('menu.custom')}</small>`;
    return c?.name ?? id;
  }

  /** Tests : remplace le roster affiché (écran à 45 pilotes) ; les pilotes perso sont gardés. */
  setRoster(base: readonly CharacterDef[]): void {
    const customs = this.characters.slice(this.baseCount);
    this.baseCount = base.length;
    this.characters = [...base, ...customs];
    this.setCustomCharacters(customs);
  }

  /**
   * Atelier — remplace les pilotes perso sélectionnables (cartes sur leur propre rangée de la grille).
   * `selectId` : pilote à pré-sélectionner (retour de l'Atelier).
   */
  setCustomCharacters(defs: readonly CharacterDef[], selectId: string | null = null): void {
    const prevId = this.characters[this.charSel]?.id;
    const pair = ([0, 1] as const).map((p) => (this.duo.active ? this.duo.characterOf(p)?.id : undefined));
    const p1Id = this.p1Char >= 0 ? this.characters[this.p1Char]?.id : undefined;
    this.characters = [...this.characters.slice(0, this.baseCount), ...defs];
    this.picker.setDrivers(this.characters.slice(0, this.baseCount), defs);
    this.duo.setDrivers(this.characters.slice(0, this.baseCount), defs);
    if (this.duo.active) {
      this.duo.relist(pair, selectId);
      this.refreshTitleSlot();
      return;
    }
    // 1er appel (démarrage) : le dernier pilote validé peut être un pilote perso, inconnu jusqu'ici.
    if (!selectId && this.screen !== 'character') selectId = this.lastDrivers[0] ?? null;
    if (p1Id) this.p1Char = Math.max(-1, this.characters.findIndex((c) => c.id === p1Id));
    const want = selectId ?? prevId;
    const j = want ? this.characters.findIndex((c) => c.id === want) : -1;
    this.selectChar(j >= 0 ? j : Math.min(this.charSel, this.characters.length - 1));
    this.refreshCharStep();
    this.refreshTitleSlot(); // la dernière course peut utiliser un pilote perso
  }

  private recordTable(title: string, list: RecordEntry[]): string {
    let rows = '';
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const date = fmtDate(new Date(e.date));
      rows += `<tr><td>${i + 1}.</td><td><b>${formatTime(e.time)}</b></td><td>${this.charName(e.characterId)}${e.assisted ? ` <small class="rec-assisted" title="${t('ui.assistedHint')}">${t('ui.assisted')}</small>` : ''}</td><td style="opacity:.65">${date}</td></tr>`;
    }
    if (!rows) rows = `<tr><td colspan="4" style="opacity:.6">${t('rec.noTime')}</td></tr>`;
    return `<div class="rec-cat" style="background:rgba(255,255,255,.07);border-radius:10px;padding:6px 10px"><div style="font-weight:800;color:#ffd23f">${title}</div><table class="rec-table" style="width:100%;font-size:14px">${rows}</table></div>`;
  }

  /** Écran Records : onglets circuit / difficulté, top 5 du tour et des temps totaux (1 / 3 / 5 tours). */
  private renderRecords(): void {
    const trackId = this.recTrackIds[this.recTrack] ?? '';
    const diff: string = this.recDiff < DIFFICULTIES.length ? DIFFICULTIES[this.recDiff] : TT_CATEGORY;
    this.recTrackRow.querySelectorAll('.rec-track-btn').forEach((b, j) => b.classList.toggle('selected', j === this.recTrack));
    this.recDiffRow.querySelectorAll('.rec-diff-btn').forEach((b, j) => b.classList.toggle('selected', j === this.recDiff));
    this.recTrackRow.classList.toggle('row-active', this.recRow === 0 && !this.recConfirm);
    this.recDiffRow.classList.toggle('row-active', this.recRow === 1 && !this.recConfirm);
    const book = this.records;
    let html = '';
    if (book) {
      html += this.recordTable(t('rec.bestLap'), book.top(trackId, diff, 'lap'));
      const counts = new Set<number>([...LAP_CHOICES, ...book.totalLapCounts(trackId, diff)]);
      for (const n of [...counts].sort((a, b) => a - b)) html += this.recordTable(t('rec.race', { n }), book.top(trackId, diff, 'total', n));
    }
    this.recBody.innerHTML = html;
    this.recConfirmBox.classList.toggle('hidden', !this.recConfirm);
    const onBtns = this.recRow === 2 && !this.recConfirm;
    this.recClear.classList.toggle('selected', onBtns);
    this.recYes.classList.toggle('selected', this.recConfirm && this.recBtn === 0);
    this.recNo.classList.toggle('selected', this.recConfirm && this.recBtn === 1);
    this.recClear.disabled = !book || book.empty;
  }

  private clearRecords(): void {
    this.records?.clear();
    this.recConfirm = false;
    this.recBtn = 0;
    this.renderRecords();
    this.refreshTrackRecords();
  }

  private recordsNav(a: MenuAction): void {
    if (this.recConfirm) {
      if (a === 'left' || a === 'right' || a === 'up' || a === 'down') this.recBtn = 1 - this.recBtn;
      else if (a === 'back') this.recConfirm = false;
      else if (a === 'confirm') {
        if (this.recBtn === 0) this.clearRecords();
        else this.recConfirm = false;
      }
      this.renderRecords();
      return;
    }
    if (a === 'back') {
      this.show('options');
      return;
    }
    if (a === 'up') this.recRow = Math.max(0, this.recRow - 1);
    else if (a === 'down') this.recRow = Math.min(2, this.recRow + 1);
    else if (a === 'left' || a === 'right') {
      const d = a === 'left' ? -1 : 1;
      if (this.recRow === 0) {
        const n = Math.max(1, this.recTrackIds.length);
        this.recTrack = (this.recTrack + d + n) % n;
      } else if (this.recRow === 1) this.recDiff = Math.max(0, Math.min(DIFFICULTIES.length, this.recDiff + d));
    } else if (a === 'confirm') {
      if (this.recRow === 2) {
        if (!this.recClear.disabled) {
          this.recConfirm = true;
          this.recBtn = 1; // « Annuler » par défaut
        }
      } else this.recRow = 2;
    }
    this.renderRecords();
  }

  /** Écran Bataille : joueurs (1/2), difficulté, « Choisir les pilotes ». `direct` = clic sur le bouton. */
  private battleNav(a: MenuAction, direct = false): void {
    if (a === 'back') {
      this.show('play');
      return;
    }
    if (a === 'up') this.battleRow = Math.max(0, this.battleRow - 1);
    else if (a === 'down') this.battleRow = Math.min(2, this.battleRow + 1);
    else if (a === 'left' || a === 'right') {
      const d = a === 'left' ? -1 : 1;
      if (this.battleRow === 0) this.battlePlayers = this.battlePlayers === 1 && !isTouchUi() ? 2 : 1;
      else if (this.battleRow === 1) this.selectDiff(Math.max(0, Math.min(DIFFICULTIES.length - 1, this.diffSel + d)), true);
    } else if (a === 'confirm') {
      if (this.battleRow < 2 && !direct) this.battleRow = 2;
      else {
        this.setPlayers(this.battlePlayers);
        this.battleMode = true;
        this.show('character');
        return;
      }
    }
    this.renderBattle();
  }

  private renderBattle(): void {
    this.battlePlayerButtons.forEach((b, i) => b.classList.toggle('selected', i + 1 === this.battlePlayers));
    this.battleDiffButtons.forEach((b, i) => b.classList.toggle('selected', i === this.diffSel));
    this.battleScreen.querySelector('.battle-players')?.classList.toggle('row-active', this.battleRow === 0);
    this.battleScreen.querySelector('.battle-diffs')?.classList.toggle('row-active', this.battleRow === 1);
    this.battleGo.classList.toggle('selected', this.battleRow === 2);
  }

  /** Bataille choisie au titre ? */
  get battleModeActive(): boolean {
    return this.battleMode;
  }

  /** Contre-la-montre choisi au titre ? */
  get timeTrialMode(): boolean {
    return this.ttMode;
  }

  /** Passe l'écran circuit en mode contre-la-montre (tests, lien de fantôme) ou en course normale. */
  setTimeTrialMode(v: boolean): void {
    this.ttMode = v;
    if (v) this.setConjMode(false);
    if (v) this.setPlayers(1);
    this.applyTimeTrialLayout();
  }

  private selectGhost(i: number): void {
    this.ghostSel = i;
    this.ghostButtons.forEach((b, j) => b.classList.toggle('selected', j === i));
  }

  /** Écran circuit : rangées difficulté / tours (course) ou fantôme (contre-la-montre). */
  private applyTimeTrialLayout(): void {
    const tt = this.ttMode;
    this.trackScreen.querySelector('.diff-levels')?.classList.toggle('hidden', tt);
    this.trackScreen.querySelector('.laps-row')?.classList.toggle('hidden', tt || this.relaisMode);
    this.trackScreen.querySelector('.relais-laps-row')?.classList.toggle('hidden', !this.relaisMode);
    this.ghostRow?.classList.toggle('hidden', !tt);
    this.refreshFall();
    const h = this.trackScreen.querySelector('h2');
    if (h) h.textContent = tt ? t('menu.pickTrackTt') : this.teamMode ? (this.players > 1 ? TEAM_TEXTS.duoTrack : TEAM_TEXTS.trackTitle) : t('menu.pickTrack');
    if (h && this.relaisMode) h.textContent = this.players > 1 ? RELAIS_TEXTS.trackDuo : RELAIS_TEXTS.track;
    if (h && this.conjMode) h.textContent = CONJ_TEXTS.track;
    this.levelRow?.classList.toggle('hidden', !this.conjMode);
    this.goButton.parentElement?.classList.toggle('conj-menu', this.conjMode);
    const speed = this.trackScreen.querySelector('.diff-levels > span');
    if (speed) speed.textContent = this.conjMode ? CONJ_TEXTS.speed : t('ui.difficulty');
    this.refreshConj();
    const duo = this.duoLine();
    if (h && duo) el('small', 'team-duo-line', h, duo);
    this.goButton.textContent = tt ? t('menu.goTt') : t('menu.go');
    this.refreshTrackRecords();
  }

  private refreshTrackRows(): void {
    this.trackScreen.querySelector('.track-list')?.classList.toggle('row-active', this.trackRow === 0);
    this.ghostRow?.classList.toggle('row-active', this.ttMode && this.trackRow === 1);
    this.trackScreen.querySelector('.diff-levels')?.classList.toggle('row-active', this.trackRow === 1);
    this.trackScreen.querySelector('.laps-row')?.classList.toggle('row-active', this.trackRow === 2);
    this.trackScreen.querySelector('.relais-laps-row')?.classList.toggle('row-active', this.trackRow === 2);
    this.goButton.classList.toggle('selected', this.trackRow === 3);
    this.variantRow?.classList.toggle('row-active', this.trackRow === VARIANT_ROW);
    this.levelRow?.classList.toggle('row-active', this.trackRow === LEVEL_ROW);
    this.readButton.classList.toggle('row-active', this.trackRow === READ_ROW);
    this.fallRow?.classList.toggle('row-active', this.trackRow === FALL_ROW);
  }
}
