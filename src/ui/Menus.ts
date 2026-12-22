/**
 * Écrans M2.8 : titre → sélection du personnage (grille des 16, stats en barres, signature, verrou)
 * → sélection du circuit (registre ; non livrés = « Bientôt », grisés) + difficulté (Détente 50cc / Campagne 100cc / Présidentielle 150cc / Élysée 200cc) + tours → course.
 * Navigation : clavier (flèches / Entrée / Échap), souris, manette (via Input.nextMenuAction).
 */
import type { CharacterDef, Difficulty, TrackVariantId } from '../core/types';
import type { MenuAction } from '../core/Input';
import { hexColor } from './Hud';
import './menus.css';
import { signatureIconSvg } from './sigIcons';
import { allPowers, FAMILY_COLORS, FAMILY_LABELS, powerIconHtml } from './powers';
import { adviceHtml, bindingsFor, keyLabel, onKeysChange, splitControlsHtml } from '../core/keyBindings';
import { formatTime } from '../core/LapTimer';
import { recordTrackKey, type RecordBook, type RecordEntry } from '../records/Records';
import { TT_LAPS } from '../physics/tuning';
import { getSplitPref, onSplitPrefChange, setSplitPref, SPLIT_PREF_LABELS, SPLIT_PREF_ORDER, nextSplitPref } from '../core/SplitScreen';
import { findCharacter } from '../data/characters';
import { portraitElement } from './Workshop';

/** Luminance relative approchée (0..1) d'une couleur 0xRRGGBB. */
function luma(c: number): number {
  return (0.2126 * ((c >> 16) & 255) + 0.7152 * ((c >> 8) & 255) + 0.0722 * (c & 255)) / 255;
}

/** Couleur du nom sur fond sombre : la plus claire des teintes de parti (body / accent). */
function nameColor(body: number, accent: number): number {
  return luma(accent) >= luma(body) ? accent : body;
}

export type MenuScreen = 'title' | 'character' | 'track' | 'powers' | 'records' | 'battle';

export interface MenuTrack {
  id: string;
  name: string;
  city: string;
  available: boolean;
  milestone: string;
  /** Variantes proposées (agent-track-artist) : Normal, Miroir, spéciale… Absent ou ≤ 1 → pas de sélecteur. */
  variants?: { id: TrackVariantId; label: string }[];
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
  /** v0.2.3 — Nombre de tours (1 / 3 / 5), persisté dans localStorage. */
  laps: number;
  /** Joueurs locaux : 1 = solo, 2 = écran partagé. */
  players: number;
  /** Écran partagé : pilote du joueur 2 (différent de `characterId`). */
  characterId2?: string;
  /** Contre-la-montre (src/ghost) : solo, sans bots ni objets ; `ghost` = fantôme affronté. */
  timeTrial?: boolean;
  ghost?: TimeTrialGhostChoice;
  /** Mode Bataille « Débat télévisé » (src/battle) : arène, ballons ; circuit et tours ignorés. */
  mode?: 'race' | 'battle';
}

/** Contre-la-montre — fantôme affronté. */
export type TimeTrialGhostChoice = 'lap' | 'race' | 'none';
const GHOST_CHOICES: readonly { id: TimeTrialGhostChoice; label: string }[] = [
  { id: 'lap', label: 'Fantôme du meilleur tour' },
  { id: 'race', label: 'Fantôme de la meilleure course' },
  { id: 'none', label: 'Aucun fantôme' },
];
/** Catégorie des records du contre-la-montre (cf. src/ghost/GhostDirector). */
const TT_CATEGORY = 'tt';

/**
 * Boutons du titre (index de navigation). Disposition compacte (retour PO « le menu ne tient pas à l'écran ») :
 *  - rangée 0 : gros bouton « Jouer » (1 joueur) ;
 *  - rangée 1 : modes (2 joueurs · En ligne · Grand Prix · Contre-la-montre · Bataille) ;
 *  - rangée 2 : secondaires, plus petits (Pouvoirs · Records · Commandes · Son · Graphismes · Cookies).
 * ←→ parcourt « Jouer » + modes (une seule boucle) ou la rangée secondaire ; ↑↓ change de rangée.
 */
const TITLE_SOLO = 0;
const TITLE_POWERS = 1;
const TITLE_DUO = 2;
const TITLE_ONLINE = 3;
const TITLE_RECORDS = 4;
const TITLE_GP = 5;
const TITLE_TT = 6;
const TITLE_BATTLE = 7;
const TITLE_KEYS = 8;
const TITLE_AUDIO = 9;
const TITLE_GFX = 10;
const TITLE_COOKIES = 11;
/** Bouton 🔊/🔇 : coupe tout le son en un clic (persisté), à côté de « Son » (panneau détaillé). */
const TITLE_MUTE = 12;
/** Panneau « Accessibilité » (aides à la conduite, mode daltonien…), à côté de « Graphismes ». */
const TITLE_A11Y = 13;
/** Tutoriel interactif (src/tutorial), rangée secondaire (après « Accessibilité »). */
const TITLE_TUTORIAL = 14;
/** Proposition « Première fois ? » (1re visite) : Oui / Plus tard — rangée au-dessus de « Jouer ». */
const TITLE_TUTO_YES = 15;
const TITLE_TUTO_LATER = 16;
const TITLE_PROMPT = [TITLE_TUTO_YES, TITLE_TUTO_LATER];
/** « 💬 Retour » : formulaire de retour des joueurs (src/feedback), rangée secondaire. */
const TITLE_FEEDBACK = 17;
/** « ℹ️ À propos » : crédits, second degré, contact, licences, mentions légales (ui/AboutPanel). */
const TITLE_ABOUT = 18;
/** « Atelier » (src/ui/Workshop.ts) : petit bouton en fin de rangée des modes (pas `.menu-btn`). */
const TITLE_WORKSHOP = 19;
/** Rangée « proposition du tutoriel » (index logique, affichée en premier). */
const ROW_PROMPT = 3;
const TITLE_MODES = [TITLE_DUO, TITLE_ONLINE, TITLE_GP, TITLE_TT, TITLE_BATTLE, TITLE_WORKSHOP];
/** Boucle ←→ de « Jouer » et des modes. */
const TITLE_ROW1 = [TITLE_SOLO, ...TITLE_MODES];
const TITLE_ROW2 = [TITLE_POWERS, TITLE_RECORDS, TITLE_KEYS, TITLE_AUDIO, TITLE_MUTE, TITLE_GFX, TITLE_A11Y, TITLE_TUTORIAL, TITLE_FEEDBACK, TITLE_ABOUT, TITLE_COOKIES];
const TITLE_LABELS: Record<number, string> = {
  [TITLE_SOLO]: 'Jouer <small>1 joueur</small>',
  [TITLE_DUO]: '2 joueurs',
  [TITLE_ONLINE]: 'En ligne',
  [TITLE_GP]: 'Grand Prix',
  [TITLE_TT]: 'Contre-la-montre',
  [TITLE_BATTLE]: 'Bataille',
  [TITLE_POWERS]: 'Pouvoirs',
  [TITLE_TUTORIAL]: 'Tutoriel',
  [TITLE_RECORDS]: 'Records',
  [TITLE_KEYS]: 'Commandes',
  [TITLE_AUDIO]: 'Son',
  [TITLE_GFX]: 'Graphismes',
  [TITLE_A11Y]: 'Accessibilité',
  [TITLE_COOKIES]: 'Cookies',
  [TITLE_MUTE]: muteIcon(false),
  // Icône + libellé (le libellé disparaît sur téléphone en paysage, cf. ui/about.css ; aria-label posé plus bas).
  [TITLE_FEEDBACK]: '<span aria-hidden="true">💬</span><span class="sec-label"> Retour</span>',
  [TITLE_ABOUT]: '<span aria-hidden="true">ℹ️</span><span class="sec-label"> À propos</span>',
  [TITLE_WORKSHOP]: '🔧 Atelier',
};
const TITLE_CLASSES: Record<number, string> = {
  [TITLE_SOLO]: 'play-btn solo-btn',
  [TITLE_DUO]: 'duo-btn',
  [TITLE_ONLINE]: 'online-btn',
  [TITLE_GP]: 'gp-btn',
  [TITLE_TT]: 'tt-btn',
  [TITLE_BATTLE]: 'battle-btn',
  [TITLE_POWERS]: 'title-sec powers-btn',
  [TITLE_TUTORIAL]: 'title-sec tuto-btn',
  [TITLE_RECORDS]: 'title-sec records-btn',
  [TITLE_KEYS]: 'title-sec keys-btn',
  [TITLE_AUDIO]: 'title-sec audio-btn',
  [TITLE_GFX]: 'title-sec gfx-btn',
  [TITLE_A11Y]: 'title-sec a11y-btn',
  [TITLE_MUTE]: 'title-sec mute-btn',
  [TITLE_FEEDBACK]: 'title-sec feedback-btn',
  [TITLE_ABOUT]: 'title-sec about-btn',
  // `ek-consent-link` : classe historique du lien « Paramètres des cookies » (src/analytics, tests e2e).
  [TITLE_COOKIES]: 'title-sec cookies-btn ek-consent-link hidden',
  [TITLE_WORKSHOP]: 'workshop-btn',
};
const TITLE_HINTS: Record<number, string> = {
  [TITLE_DUO]: 'Écran partagé sur un même clavier',
  [TITLE_TUTORIAL]: 'Apprends à piloter en 2 minutes',
  [TITLE_COOKIES]: 'Paramètres des cookies (mesure d’audience)',
  [TITLE_MUTE]: 'Couper / rétablir le son',
  [TITLE_FEEDBACK]: 'Signaler un bug, proposer une idée (publié publiquement, signé par ton pseudo)',
  [TITLE_WORKSHOP]: 'Crée ton pilote et ton kart',
};

/** Libellé du bouton muet (icône seule, lisible par les lecteurs d'écran via aria-label). */
export function muteIcon(muted: boolean): string {
  return muted ? '🔇' : '🔊';
}
/** Astuces du titre (une ligne, tournante) — clavier / tactile. */
/** Astuces clavier : touches affichées selon la disposition réelle (« , » pour le son en AZERTY). */
function titleTipsKb(): string[] {
  return [
    'Drift : braque vers l’intérieur → étincelles bleues, orange puis violettes. Relâche pour le mini-turbo !',
    'Départ turbo : accélère juste avant le feu vert… mais pas trop tôt.',
    `<kbd>${keyLabel('KeyM')}</kbd> son · <kbd>${keyLabel('KeyG')}</kbd> graphismes · <kbd>${keyLabel('KeyH')}</kbd> aide des touches en course`,
    'Touches (et 2 joueurs sur un clavier) : menu « Commandes », avec un testeur de touches.',
    'Jauge de signature pleine : chaque pilote a son coup spécial, voir « Pouvoirs ».',
  ];
}
const TITLE_TIPS_TOUCH: readonly string[] = [
  'Drift : maintiens « Drift » en braquant → étincelles bleues, orange puis violettes. Relâche pour le mini-turbo !',
  'Départ turbo : accélère juste avant le feu vert… mais pas trop tôt.',
  'Jauge de signature pleine : chaque pilote a son coup spécial, voir « Pouvoirs ».',
];
/** Période de rotation des astuces du titre (ms, hors boucle de jeu). */
const TITLE_TIP_MS = 6000;

/** v0.2.3 — Choix « Tours » de l'écran circuit (défaut 3 = RACE_LAPS). */
export const LAP_CHOICES: readonly number[] = [1, 3, 5];
export const LAPS_STORAGE_KEY = 'elysee-kart.laps';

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
  { id: '50cc', title: 'Détente', tag: '50cc', hint: 'Pour découvrir : bots tranquilles' },
  { id: '100cc', title: 'Campagne', tag: '100cc', hint: 'Les bots driftent et se battent' },
  { id: '150cc', title: 'Présidentielle', tag: '150cc', hint: 'Rapide, bots affûtés' },
  { id: 'elysee' as Difficulty, title: 'Élysée', tag: '200cc', hint: 'Les bots ne pardonnent rien' },
];
const DIFFICULTIES: Difficulty[] = DIFFICULTY_CHOICES.map((d) => d.id);
export const DIFFICULTY_STORAGE_KEY = 'elysee-kart.difficulty';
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
/** Au doigt : bouton de validation de l'écran pilote (texte regroupé pour la traduction). */
const PICK_LABEL = 'Choisir';
const GRID_COLS = 8;
/** Variantes (agent-track-artist) — index de la ligne « Variante » de l'écran circuit (hors 0..3 existants). */
const VARIANT_ROW = 4;
const STAT_LABELS: [keyof CharacterDef['stats'], string][] = [
  ['speed', 'Vitesse'],
  ['acceleration', 'Accélération'],
  ['handling', 'Maniabilité'],
  ['weight', 'Poids'],
];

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
  private readonly charCards: HTMLElement[] = [];
  private readonly charDetail: HTMLElement;
  private readonly trackCards: HTMLElement[] = [];
  private readonly diffButtons: HTMLElement[] = [];
  private readonly goButton: HTMLButtonElement;
  private readonly lapButtons: HTMLElement[] = [];
  private lapSel: number;
  private readonly powersScreen: HTMLElement;
  /** Records (localStorage, src/records) — renseigné par le Game. */
  private records: RecordBook | null = null;
  private readonly recordsScreen: HTMLElement;
  private readonly recTrackRow: HTMLElement;
  private readonly recDiffRow: HTMLElement;
  private readonly recBody: HTMLElement;
  private readonly recBack: HTMLButtonElement;
  private readonly recClear: HTMLButtonElement;
  private readonly recConfirmBox: HTMLElement;
  private readonly recYes: HTMLButtonElement;
  private readonly recNo: HTMLButtonElement;
  private readonly recTrackIds: string[];
  private recTrack = 0;
  private recDiff = 0;
  /** Ligne active de l'écran Records : 0 = circuit, 1 = difficulté, 2 = boutons. */
  private recRow = 0;
  /** Bouton actif (ligne 2) : 0 = Retour, 1 = Effacer ; en confirmation : 0 = Oui, 1 = Annuler. */
  private recBtn = 0;
  private recConfirm = false;
  private readonly titleButtons: HTMLButtonElement[] = [];
  private titleSel = 0;
  private charSel: number;
  /** Joueurs locaux choisis au titre. */
  private players = 1;
  /** Écran pilote en 2 joueurs : 0 = J1 choisit, 1 = J2 choisit. */
  private charStep = 0;
  /** Pilote validé par J1 (écran partagé), -1 = aucun. */
  private p1Char = -1;
  private readonly charTitle: HTMLElement;
  private readonly charKeys: HTMLElement;
  private trackSel: number;
  private diffSel = loadDifficulty();
  /** Ligne active de l'écran circuit : 0 = circuits, 1 = difficulté, 2 = tours, 3 = bouton Lancer. */
  private trackRow = 0;
  /** Variantes (agent-track-artist) : ligne « Variante » (trackRow = VARIANT_ROW, entre circuits et difficulté). */
  private variantRow: HTMLElement | null = null;
  private variantChoice: Record<string, string> = loadVariants();
  /** Contre-la-montre choisi au titre (écran circuit : ligne 1 = choix du fantôme, pas de difficulté ni de tours). */
  private ttMode = false;
  /** Bataille choisie au titre : l'écran pilote lance directement la manche (pas d'écran circuit). */
  private battleMode = false;
  private readonly battleScreen: HTMLElement;
  private readonly battlePlayerButtons: HTMLElement[] = [];
  private readonly battleDiffButtons: HTMLElement[] = [];
  private readonly battleGo: HTMLButtonElement;
  private battlePlayers = 1;
  /** Ligne active de l'écran Bataille : 0 = joueurs, 1 = difficulté, 2 = bouton. */
  private battleRow = 0;
  private ghostSel = 0;
  private ghostRow: HTMLElement | null = null;
  private readonly ghostButtons: HTMLElement[] = [];

  onStart: ((sel: MenuSelection) => void) | null = null;
  /** En ligne (src/net) — bouton « En ligne » du titre. */
  onOnline: (() => void) | null = null;
  /** Écran « Commandes » (réattribution des touches) — bouton du titre. */
  onControls: (() => void) | null = null;
  /** Panneaux « Son » (touche M) et « Graphismes » (touche G) — boutons secondaires du titre. */
  onAudio: (() => void) | null = null;
  onGraphics: (() => void) | null = null;
  /** Panneau « Accessibilité » (aides à la conduite, mode daltonien…). */
  onAccessibility: (() => void) | null = null;
  /** Tutoriel interactif (bouton « Tutoriel » ou « Oui » de la proposition de 1re visite). */
  onTutorial: (() => void) | null = null;
  /** « Plus tard » de la proposition de 1re visite (mémorisé par le Game). */
  onTutorialLater: (() => void) | null = null;
  private readonly tutoPrompt: HTMLElement;
  /** Bouton 🔊/🔇 du titre (le Game bascule le son ; état affiché via `setMuted`). */
  onMute: (() => void) | null = null;
  /** « 💬 Retour » (src/feedback). */
  onFeedback: (() => void) | null = null;
  /** « ℹ️ À propos » (bouton secondaire + ligne « Œuvre satirique » du titre). */
  onAbout: (() => void) | null = null;
  /** « Cookies » — voir `setCookiesAction`. */
  private onCookies: (() => void) | null = null;
  /** Grand Prix (src/grandprix) — bouton « Grand Prix » du titre. */
  onGrandPrix: (() => void) | null = null;
  /**
   * Grand Prix — l'écran pilote est utilisé par le GP : valider (après J2 en écran partagé) appelle `onPick`
   * au lieu d'ouvrir l'écran circuit ; « retour » depuis J1 appelle `onBack`. null = flux normal.
   */
  gpPick: { onPick: (sel: MenuSelection) => void; onBack: () => void } | null = null;
  onScreenChange: ((s: MenuScreen | null) => void) | null = null;
  /** Pilote surligné (aperçu 3D). */
  onCharacterChange: ((def: CharacterDef) => void) | null = null;
  /** Canvas de l'aperçu 3D tournant du pilote sélectionné (rendu par le Game). */
  readonly previewCanvas: HTMLCanvasElement;

  /** Pilotes sélectionnables : les 16 du roster puis les pilotes perso (Atelier, `setCustomCharacters`). */
  private characters: CharacterDef[];
  /** Atelier : cartes des pilotes perso et carte « + Mon pilote » (après la grille du roster, hors `.char-card`). */
  private readonly persoCards: HTMLElement[] = [];
  private plusCard: HTMLElement | null = null;
  private baseCount = 0;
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
          <h1>Élysée Kart <span>— v0.4</span></h1>
          <p class="subtitle">Course, Bots &amp; Objets</p>
        </div>
        <div class="menu-buttons title-buttons">
          <div class="title-row title-tuto hidden"><span>Première fois ? Apprends à piloter en 2 minutes</span></div>
          <div class="title-row title-main"></div>
          <div class="title-row title-modes"></div>
          <div class="title-row title-secondary"></div>
        </div>
        <p class="tip title-tip"></p>
        <p class="title-satire"><button type="button" class="satire-link" data-testid="title-satire">Œuvre satirique — personnages caricaturés, rien de sérieux.</button></p>
      </div>`,
    );
    this.title.addEventListener('click', () => {
      this.selectTitle(0);
      this.nav('confirm');
    });
    const satire = this.title.querySelector('.satire-link') as HTMLElement;
    satire.addEventListener('click', (ev) => {
      ev.stopPropagation(); // le clic sur le fond du titre lance « Jouer »
      this.onAbout?.();
    });
    const rows: [HTMLElement, number[]][] = [
      [this.title.querySelector('.title-main') as HTMLElement, [TITLE_SOLO]],
      [this.title.querySelector('.title-modes') as HTMLElement, TITLE_MODES],
      [this.title.querySelector('.title-secondary') as HTMLElement, TITLE_ROW2],
    ];
    const made: HTMLButtonElement[] = [];
    for (const [row, ids] of rows) for (const i of ids) {
      const b = el('button', i === TITLE_WORKSHOP ? TITLE_CLASSES[i] : `menu-btn ${TITLE_CLASSES[i]}`, row, TITLE_LABELS[i]);
      b.type = 'button';
      if (TITLE_HINTS[i]) b.title = TITLE_HINTS[i];
      if (i === TITLE_FEEDBACK) b.setAttribute('aria-label', 'Retour');
      if (i === TITLE_ABOUT) b.setAttribute('aria-label', 'À propos');
      made[i] = b;
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.selectTitle(i);
        this.nav('confirm');
      });
      b.addEventListener('mouseenter', () => this.selectTitle(i));
      onPress(b, () => this.selectTitle(i));
    }
    // Proposition du tutoriel (1re visite) : boutons hors `.menu-btn` (« Jouer » reste le 1er bouton du titre).
    this.tutoPrompt = this.title.querySelector('.title-tuto') as HTMLElement;
    for (const [i, label, cls] of [
      [TITLE_TUTO_YES, 'Oui', 'tuto-yes'],
      [TITLE_TUTO_LATER, 'Plus tard', 'tuto-later'],
    ] as const) {
      const b = el('button', `tuto-prompt-btn ${cls}`, this.tutoPrompt, label);
      b.type = 'button';
      made[i] = b;
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.selectTitle(i);
        this.nav('confirm');
      });
      b.addEventListener('mouseenter', () => this.selectTitle(i));
      onPress(b, () => this.selectTitle(i));
    }
    this.titleButtons.push(...made);
    // Une seule ligne d'astuce, tournante (le tableau des commandes vit dans « Commandes » et l'aide H).
    this.titleTip = this.title.querySelector('.title-tip') as HTMLElement;
    // 1re astuce après l'initialisation du mode mobile (classe .mk-mobile posée juste après le Game).
    window.setTimeout(() => this.rotateTip(), 0);
    window.setInterval(() => {
      if (this.screen === 'title') this.rotateTip();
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
      '<h2>Bataille — Le Grand Débat</h2><p class="menu-hint">Plateau TV, 8 pilotes, 3 ballons « points de sondage » chacun. Touché = un ballon en moins. Dernier debout ou plus de ballons après 3 minutes !</p>',
    );
    const prow = el('div', 'diff-row battle-players', bbox, '<span>Joueurs</span>');
    [1, 2].forEach((n, i) => {
      const b = el('div', 'diff-btn battle-players-btn', prow, n === 1 ? '1 joueur' : '2 joueurs (écran partagé)');
      b.addEventListener('click', () => {
        this.battleRow = 0;
        this.battlePlayers = n;
        this.renderBattle();
      });
      this.battlePlayerButtons[i] = b;
    });
    const brow = el('div', 'diff-row battle-diffs', bbox, '<span>Difficulté</span>');
    DIFFICULTY_CHOICES.forEach((d, i) => {
      const b = el('div', 'diff-btn battle-diff-btn', brow, `${d.title} <small>${d.tag}</small>`);
      b.addEventListener('click', () => {
        this.battleRow = 1;
        this.selectDiff(i);
        this.renderBattle();
      });
      this.battleDiffButtons.push(b);
    });
    this.battleGo = el('button', 'menu-btn battle-go', bbox, 'Choisir les pilotes');
    this.battleGo.addEventListener('click', () => this.battleNav('confirm', true));
    el('p', 'menu-hint', bbox, '<kbd>↑</kbd><kbd>↓</kbd> ligne · <kbd>←</kbd><kbd>→</kbd> choisir · <kbd>Entrée</kbd> valider · <kbd>Échap</kbd> retour');

    // ── Pouvoirs (6 objets + 16 signatures) ──
    this.powersScreen = el('div', 'overlay menu powers hidden', root);
    const pbox = el('div', 'menu-box powers-box', this.powersScreen, '<h2>Pouvoirs</h2><p class="menu-hint powers-keys"></p>');
    const powersKeys = (): void => {
      const b = bindingsFor('solo');
      const k = pbox.querySelector('.powers-keys');
      if (k) k.innerHTML = `Objets communs (boîtes « ? », touche <kbd>${keyLabel(b.item[0] ?? 'KeyX')}</kbd>) puis signatures (jauge pleine, touche <kbd>${keyLabel(b.signature[0] ?? 'KeyC')}</kbd>).`;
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
    const back = el('button', 'menu-btn selected', pbox, 'Retour');
    back.addEventListener('click', () => this.show('title'));
    el('p', 'menu-hint', pbox, '<kbd>↑</kbd><kbd>↓</kbd> défiler · <kbd>Échap</kbd> / <kbd>Entrée</kbd> retour');

    // ── Records ──
    this.recordsScreen = el('div', 'overlay menu records hidden', root);
    const rbox = el('div', 'menu-box records-box', this.recordsScreen, '<h2>Records</h2>');
    this.recTrackRow = el('div', 'diff-row rec-tracks', rbox, '<span>Circuit</span>');
    this.recDiffRow = el('div', 'diff-row rec-diffs', rbox, '<span>Difficulté</span>');
    this.recTrackIds = tracks.filter((t) => t.available).map((t) => t.id);
    this.recTrackIds.forEach((id, i) => {
      const t = tracks.find((x) => x.id === id);
      const b = el('div', 'diff-btn rec-track-btn', this.recTrackRow, t ? t.city : id);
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
    const ttTab = el('div', 'diff-btn rec-diff-btn rec-tt-btn', this.recDiffRow, 'Contre-la-montre <small>150cc</small>');
    ttTab.addEventListener('click', () => {
      this.recRow = 1;
      this.recDiff = DIFFICULTIES.length;
      this.renderRecords();
    });
    this.recBody = el('div', 'records-body', rbox);
    Object.assign(this.recBody.style, {
      display: 'grid',
      gridTemplateColumns: 'repeat(2, 1fr)',
      gap: '10px',
      overflowY: 'auto',
      minHeight: '0',
      textAlign: 'left',
      padding: '4px',
    });
    const rbtns = el('div', 'menu-buttons rec-buttons', rbox);
    this.recBack = el('button', 'menu-btn', rbtns, 'Retour');
    this.recClear = el('button', 'menu-btn rec-clear', rbtns, 'Effacer les records');
    this.recBack.addEventListener('click', () => this.show('title'));
    this.recClear.addEventListener('click', () => {
      this.recRow = 2;
      this.recBtn = 1;
      this.recConfirm = true;
      this.renderRecords();
    });
    this.recConfirmBox = el('div', 'rec-confirm hidden', rbox, '<p><b>Effacer TOUS les records ?</b> Cette action est définitive.</p>');
    const cb = el('div', 'menu-buttons', this.recConfirmBox);
    this.recYes = el('button', 'menu-btn rec-yes', cb, 'Oui, effacer');
    this.recNo = el('button', 'menu-btn rec-no', cb, 'Annuler');
    this.recYes.addEventListener('click', () => this.clearRecords());
    this.recNo.addEventListener('click', () => {
      this.recConfirm = false;
      this.renderRecords();
    });
    el('p', 'menu-hint', rbox, '<kbd>↑</kbd><kbd>↓</kbd> ligne · <kbd>←</kbd><kbd>→</kbd> choisir · <kbd>Entrée</kbd> valider · <kbd>Échap</kbd> retour');

    // ── Personnage ──
    this.charScreen = el('div', 'overlay menu hidden', root);
    const cbox = el('div', 'menu-box', this.charScreen);
    // Bouton « Retour » visible (au doigt, Échap n'existe pas).
    const cback = el('button', 'menu-btn menu-back', cbox, '← Retour');
    cback.addEventListener('click', (e) => {
      e.stopPropagation();
      this.nav('back');
    });
    this.charTitle = el('h2', '', cbox, 'Choisis ton pilote');
    // Au doigt : le 1er appui sur un pilote le montre, ce bouton (ou un 2e appui) le valide. Hors de la boîte : ne défile pas.
    this.pickButton = el('button', 'menu-btn pick-btn', this.charScreen, PICK_LABEL);
    this.pickButton.addEventListener('click', () => {
      this.tapped = '';
      this.nav('confirm');
    });
    window.addEventListener('pointerdown', (e) => (this.lastPointer = e.pointerType), true);
    const grid = el('div', 'char-grid', cbox);
    characters.forEach((c, i) => {
      const card = el('div', `char-card${c.unlocked ? '' : ' locked'}`, grid);
      card.innerHTML = `<div class="char-swatch" style="background:linear-gradient(135deg, ${hexColor(c.colors.body)} 60%, ${hexColor(
        c.colors.accent,
      )} 60%)">${c.unlocked ? '' : '<span class="lock">VERROUILLÉ</span>'}</div><div class="char-name">${c.name}</div><div class="char-cat">${c.category}</div>`;
      card.addEventListener('mouseenter', () => this.selectChar(i));
      onPress(card, () => this.selectChar(i));
      card.addEventListener('click', () => {
        this.selectChar(i);
        if (this.tapConfirms(`char${i}`)) this.nav('confirm');
      });
      this.charCards.push(card);
    });
    // Atelier : « + Mon pilote » (les cartes des pilotes perso s'insèrent avant, cf. setCustomCharacters).
    this.plusCard = el('div', 'perso-card perso-new', grid, '<div class="perso-face">+</div><div class="char-name">Mon pilote</div>');
    this.plusCard.dataset.testid = 'perso-new';
    this.plusCard.addEventListener('mouseenter', () => this.selectChar(this.characters.length));
    onPress(this.plusCard, () => this.selectChar(this.characters.length));
    this.plusCard.addEventListener('click', () => {
      this.selectChar(this.characters.length);
      this.nav('confirm');
    });
    const bottom = el('div', 'char-bottom', cbox);
    this.previewCanvas = el('canvas', 'char-preview', bottom);
    this.charDetail = el('div', 'char-detail', bottom);
    this.charKeys = el('div', 'char-keys hidden', cbox);
    // 2 joueurs : partage de l'écran (haut/bas, gauche/droite, auto) — persisté, aussi réglable en pause.
    this.splitRow = el('div', 'diff-row split-row hidden', cbox, '<span>Partage <small class="kb-only">(<kbd>V</kbd>)</small></span>');
    SPLIT_PREF_ORDER.forEach((p) => {
      const b = el('div', `diff-btn split-btn split-${p}`, this.splitRow, SPLIT_PREF_LABELS[p]);
      b.dataset.pref = p;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        setSplitPref(p);
      });
    });
    onSplitPrefChange(() => this.refreshSplitRow());
    this.refreshSplitRow();
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyV' && !e.repeat && !e.metaKey && !e.ctrlKey && this.screen === 'character' && this.players > 1) setSplitPref(nextSplitPref()); // ⌘V = coller
    });
    el('p', 'menu-hint', cbox, '<kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> choisir · <kbd>Entrée</kbd> valider · <kbd>Échap</kbd> retour');

    // ── Circuit + difficulté ──
    this.trackScreen = el('div', 'overlay menu hidden', root);
    const tbox = el('div', 'menu-box', this.trackScreen, '<h2>Choisis ton circuit</h2>');
    const tback = el('button', 'menu-btn menu-back', tbox, '← Retour');
    tback.addEventListener('click', (e) => {
      e.stopPropagation();
      this.nav('back');
    });
    const tlist = el('div', 'track-list', tbox);
    // Grille sur 2 rangées (3 au-delà de 12 circuits) : l'écran tient sans défilement même avec les villes à venir.
    tlist.style.setProperty('--track-cols', String(Math.max(4, Math.min(6, Math.ceil(tracks.length / 2)))));
    tracks.forEach((t, i) => {
      const card = el('div', `track-card${t.available ? '' : ' soon'}`, tlist);
      card.innerHTML = `<div class="track-city">${t.city}</div><div class="track-name">${t.name}</div>${
        t.available ? '<div class="track-rec"></div>' : `<div class="track-soon">Bientôt (${t.milestone})</div>`
      }`;
      const hover = (): void => {
        this.trackRow = 0;
        this.selectTrack(i);
        this.refreshTrackRows();
      };
      card.addEventListener('mouseenter', hover);
      onPress(card, hover);
      card.addEventListener('click', () => {
        this.selectTrack(i);
        if (this.tapConfirms(`track${i}`) && t.available) this.launch();
      });
      this.trackCards.push(card);
    });
    this.variantRow = el('div', 'diff-row variant-row', tbox, '<span>Variante</span>');
    const drow = el('div', 'diff-row diff-levels', tbox, '<span>Difficulté</span>');
    DIFFICULTY_CHOICES.forEach((d, i) => {
      const b = el(
        'div',
        `diff-card diff-${d.id}`,
        drow,
        `<div class="dc-title">${d.title}</div><div class="dc-tag">${d.tag}</div><div class="dc-hint">${d.hint}</div>`,
      );
      const pick = (): void => {
        this.trackRow = 1;
        this.selectDiff(i);
        this.refreshTrackRows();
      };
      b.addEventListener('click', pick);
      onPress(b, pick);
      this.diffButtons.push(b);
    });
    const lrow = el('div', 'diff-row laps-row', tbox, '<span>Tours</span>');
    LAP_CHOICES.forEach((n, i) => {
      const b = el('div', 'diff-btn lap-btn', lrow, n === 1 ? '1 tour' : `${n} tours`);
      const pick = (): void => {
        this.trackRow = 2;
        this.selectLaps(i);
        this.refreshTrackRows();
      };
      b.addEventListener('click', pick);
      onPress(b, pick);
      this.lapButtons.push(b);
    });
    this.ghostRow = el('div', 'diff-row ghost-row hidden', tbox, '<span>Fantôme</span>');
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
    this.goButton = el('button', 'menu-btn go-btn', tbox, 'Lancer la course');
    this.goButton.addEventListener('click', () => this.launch());
    this.goButton.addEventListener('mouseenter', () => {
      this.trackRow = 3;
      this.refreshTrackRows();
    });
    el('p', 'menu-hint', tbox, '<kbd>←</kbd><kbd>→</kbd> choisir · <kbd>↑</kbd><kbd>↓</kbd> ligne · <kbd>Entrée</kbd> lancer · <kbd>Échap</kbd> retour');

    this.selectChar(this.charSel);
    this.selectTrack(this.trackSel);
    this.selectDiff(this.diffSel);
    this.selectLaps(this.lapSel);
    this.selectTitle(0);
  }

  get selection(): MenuSelection {
    return {
      characterId: this.characters[Math.min(this.charSel, this.characters.length - 1)].id,
      trackId: this.tracks[this.trackSel]?.id ?? 'test',
      variant: this.variantOf(this.tracks[this.trackSel]),
      difficulty: DIFFICULTIES[this.diffSel],
      laps: LAP_CHOICES[this.lapSel] ?? 3,
      players: this.players,
      ...(this.ttMode ? { timeTrial: true, ghost: GHOST_CHOICES[this.ghostSel]?.id ?? 'lap' } : {}),
      ...(this.battleMode ? { mode: 'battle' as const } : {}),
      characterId2: this.players > 1 && this.p1Char >= 0 ? this.characters[Math.min(this.charSel, this.characters.length - 1)].id : undefined,
      ...(this.players > 1 && this.p1Char >= 0 ? { characterId: this.characters[this.p1Char].id } : {}),
    };
  }

  /** Joueurs locaux sélectionnés au titre (1 ou 2). */
  get playerCount(): number {
    return this.players;
  }

  /** Passe en mode 1 ou 2 joueurs (titre, tests). Réinitialise le choix des pilotes. */
  setPlayers(n: number): void {
    this.players = n >= 2 ? 2 : 1;
    this.charStep = 0;
    this.p1Char = -1;
    this.refreshCharStep();
  }

  private readonly splitRow: HTMLElement;

  private refreshSplitRow(): void {
    const cur = getSplitPref();
    this.splitRow.querySelectorAll<HTMLElement>('.split-btn').forEach((b) => b.classList.toggle('selected', b.dataset.pref === cur));
  }

  /** Titre / marquage « J1 » de l'écran pilote selon l'étape. */
  private refreshCharStep(): void {
    const duo = this.players > 1;
    this.charTitle.innerHTML = !duo
      ? 'Choisis ton pilote'
      : `<span class="menu-player p${this.charStep + 1}">Joueur ${this.charStep + 1}</span> : choisis ton pilote`;
    this.charKeys.classList.toggle('hidden', !duo);
    this.splitRow.classList.toggle('hidden', !duo);
    if (duo) this.charKeys.innerHTML = `<b class="menu-player p${this.charStep + 1}">Commandes du joueur ${this.charStep + 1}</b>${splitControlsHtml(this.charStep === 0 ? 0 : 1)}`;
    this.allCharCards().forEach((c, j) => {
      const taken = duo && this.charStep === 1 && j === this.p1Char;
      c.classList.toggle('taken', taken);
      let badge = c.querySelector('.pick-badge');
      if (taken && !badge) {
        badge = el('span', 'pick-badge', c, 'J1');
      } else if (!taken && badge) badge.remove();
    });
  }

  show(s: MenuScreen | null): void {
    this.screen = s;
    this.tapped = '';
    this.title.classList.toggle('hidden', s !== 'title');
    this.charScreen.classList.toggle('hidden', s !== 'character');
    this.trackScreen.classList.toggle('hidden', s !== 'track');
    this.powersScreen.classList.toggle('hidden', s !== 'powers');
    this.recordsScreen.classList.toggle('hidden', s !== 'records');
    this.battleScreen.classList.toggle('hidden', s !== 'battle');
    if (s === 'battle') {
      this.battleRow = 0;
      this.renderBattle();
    }
    if (s === 'title') this.selectTitle(0);
    if (s === 'track') {
      this.applyTimeTrialLayout();
      this.trackRow = 0;
      this.refreshTrackRows();
      this.refreshTrackRecords();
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
    this.onScreenChange?.(s);
  }

  nav(a: MenuAction): void {
    switch (this.screen) {
      case 'title':
        // Disposition : [1 joueur] [2 joueurs] / [Pouvoirs] [En ligne]
        if (a === 'left' || a === 'right') {
          const row = TITLE_ROW2.includes(this.titleSel) ? this.titleRow(2) : TITLE_PROMPT.includes(this.titleSel) ? TITLE_PROMPT : TITLE_ROW1;
          const j = Math.max(0, row.indexOf(this.titleSel));
          this.selectTitle(row[(j + (a === 'left' ? row.length - 1 : 1)) % row.length]);
        } else if (a === 'down' || a === 'up') {
          // Rangées visuelles : Jouer → modes → secondaires (bouclage), colonne conservée au mieux.
          // (+ proposition du tutoriel au-dessus de « Jouer » quand elle est affichée)
          const order = this.tutoPromptVisible ? [ROW_PROMPT, 0, 1, 2] : [0, 1, 2];
          const cur = this.titleSel === TITLE_SOLO ? 0 : TITLE_MODES.includes(this.titleSel) ? 1 : TITLE_PROMPT.includes(this.titleSel) ? ROW_PROMPT : 2;
          const pos = Math.max(0, order.indexOf(cur));
          const next = order[(pos + (a === 'down' ? 1 : order.length - 1)) % order.length];
          const from = this.titleRow(cur);
          const to = this.titleRow(next);
          const k = Math.max(0, from.indexOf(this.titleSel));
          const col = from.length > 1 ? k / (from.length - 1) : 0;
          this.selectTitle(to[Math.round(col * (to.length - 1))] ?? TITLE_SOLO);
        } else if (a === 'confirm') {
          this.battleMode = false;
          if (this.titleSel === TITLE_TUTORIAL || this.titleSel === TITLE_TUTO_YES) {
            this.setTutorialPrompt(false);
            this.onTutorial?.();
          } else if (this.titleSel === TITLE_TUTO_LATER) {
            this.setTutorialPrompt(false);
            this.onTutorialLater?.();
          } else if (this.titleSel === TITLE_AUDIO) this.onAudio?.();
          else if (this.titleSel === TITLE_MUTE) this.onMute?.();
          else if (this.titleSel === TITLE_GFX) this.onGraphics?.();
          else if (this.titleSel === TITLE_A11Y) this.onAccessibility?.();
          else if (this.titleSel === TITLE_COOKIES) this.onCookies?.();
          else if (this.titleSel === TITLE_FEEDBACK) this.onFeedback?.();
          else if (this.titleSel === TITLE_ABOUT) this.onAbout?.();
          else if (this.titleSel === TITLE_WORKSHOP) this.onWorkshop?.(null);
          else if (this.titleSel === TITLE_BATTLE) {
            this.ttMode = false;
            this.gpPick = null;
            this.show('battle');
          } else if (this.titleSel === TITLE_KEYS) this.onControls?.();
          else if (this.titleSel === TITLE_POWERS) this.show('powers');
          else if (this.titleSel === TITLE_RECORDS) this.show('records');
          else if (this.titleSel === TITLE_ONLINE) {
            if (this.onOnline) this.onOnline();
          } else if (this.titleSel === TITLE_GP) {
            this.ttMode = false;
            if (this.onGrandPrix) this.onGrandPrix();
          } else if (this.titleSel === TITLE_TT) {
            this.gpPick = null;
            this.ttMode = true;
            this.setPlayers(1);
            this.show('character');
          } else {
            this.ttMode = false;
            this.gpPick = null;
            this.setPlayers(this.titleSel === TITLE_DUO ? 2 : 1);
            this.show('character');
          }
        }
        break;
      case 'records':
        this.recordsNav(a);
        break;
      case 'battle':
        this.battleNav(a);
        break;
      case 'powers': {
        const list = this.powersScreen.querySelector('.power-list');
        if (a === 'up' || a === 'down') list?.scrollBy({ top: a === 'up' ? -120 : 120 });
        else if (a === 'back' || a === 'confirm') this.show('title');
        break;
      }
      case 'character': {
        const n = this.characters.length + 1; // + carte « + Mon pilote »
        if (a === 'left') this.selectChar((this.charSel + n - 1) % n);
        else if (a === 'right') this.selectChar((this.charSel + 1) % n);
        else if (a === 'up') this.selectChar((this.charSel + n - GRID_COLS) % n);
        else if (a === 'down') this.selectChar((this.charSel + GRID_COLS) % n);
        else if (a === 'back') {
          if (this.players > 1 && this.charStep === 1) {
            // J2 → retour au choix de J1 (sélection replacée sur son pilote)
            const p1 = this.p1Char;
            this.charStep = 0;
            this.p1Char = -1;
            this.refreshCharStep();
            if (p1 >= 0) this.selectChar(p1);
          } else if (this.gpPick) this.gpPick.onBack();
          else if (this.battleMode) {
            this.battleMode = false;
            this.show('battle');
          } else this.show('title');
        } else if (a === 'confirm' && this.charSel >= this.characters.length) {
          this.onWorkshop?.(null); // « + Mon pilote » → Atelier
        } else if (a === 'confirm') {
          const ok = this.characters[this.charSel].unlocked && !(this.players > 1 && this.charStep === 1 && this.charSel === this.p1Char);
          if (!ok) this.allCharCards()[this.charSel].animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], 200);
          else if (this.players > 1 && this.charStep === 0) {
            this.p1Char = this.charSel;
            this.charStep = 1;
            this.refreshCharStep();
            // J2 démarre sur le pilote suivant disponible
            const n = this.characters.length;
            for (let d = 1; d < n; d++) {
              const j = (this.p1Char + d) % n;
              if (this.characters[j].unlocked) {
                this.selectChar(j);
                break;
              }
            }
          } else if (this.gpPick) this.gpPick.onPick(this.selection);
          else if (this.battleMode) this.onStart?.(this.selection);
          else this.show('track');
        }
        break;
      }
      case 'track': {
        if (a === 'back') {
          this.show('character');
          this.refreshCharStep();
        }
        else if (this.navVariant(a)) {
          /* ligne « Variante » (agent-track-artist) */
        }
        else if (this.ttMode && (a === 'up' || a === 'down')) this.trackRow = a === 'up' ? (this.trackRow === 3 ? 1 : 0) : this.trackRow === 0 ? 1 : 3;
        else if (this.ttMode && this.trackRow === 1 && (a === 'left' || a === 'right'))
          this.selectGhost((this.ghostSel + (a === 'left' ? GHOST_CHOICES.length - 1 : 1)) % GHOST_CHOICES.length);
        else if (a === 'up') this.trackRow = Math.max(0, this.trackRow - 1);
        else if (a === 'down') this.trackRow = Math.min(3, this.trackRow + 1);
        else if (a === 'left' || a === 'right') {
          const d = a === 'left' ? -1 : 1;
          if (this.trackRow === 0) {
            const n = this.tracks.length;
            this.selectTrack((this.trackSel + d + n) % n);
          } else if (this.trackRow === 1) this.selectDiff(Math.max(0, Math.min(DIFFICULTIES.length - 1, this.diffSel + d)));
          else if (this.trackRow === 2) this.selectLaps(Math.max(0, Math.min(LAP_CHOICES.length - 1, this.lapSel + d)));
        } else if (a === 'confirm') this.launch();
        this.refreshTrackRows();
        break;
      }
    }
  }

  private launch(): void {
    const t = this.tracks[this.trackSel];
    if (!t || !t.available) {
      this.trackCards[this.trackSel]?.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], 200);
      return;
    }
    this.onStart?.(this.selection);
  }

  private readonly pickButton: HTMLButtonElement;
  /** Type du dernier pointeur : au doigt il n'y a pas de survol, le 1er appui sert à consulter. */
  private lastPointer = '';
  private tapped = '';

  /** Ce clic valide-t-il la carte `key` ? Souris : toujours. Doigt : seulement au 2e appui sur la même carte. */
  private tapConfirms(key: string): boolean {
    if (this.lastPointer !== 'touch' || this.tapped === key) {
      this.tapped = '';
      return true;
    }
    this.tapped = key;
    return false;
  }

  private selectChar(i: number): void {
    this.charSel = i;
    this.pickButton.disabled = i < this.characters.length && (!this.characters[i].unlocked || (this.players > 1 && this.charStep === 1 && i === this.p1Char));
    this.allCharCards().forEach((c, j) => c.classList.toggle('selected', j === i));
    if (i >= this.characters.length) {
      this.charDetail.innerHTML = `<div class="cd-head"><b style="color:#ffd23f">+ Mon pilote</b> <small>Atelier</small></div>
        <div class="cd-body"><div>Crée ton propre personnage (visage, coiffure, tenue, accessoire) et ton kart (châssis, couleurs, roues, aileron, capot, fanion), répartis tes points de stats et choisis ton pouvoir. Jusqu’à 4 pilotes perso.</div></div>`;
      return;
    }
    const c = this.characters[i];
    let bars = '';
    for (const [k, label] of STAT_LABELS) {
      const v = c.stats[k];
      bars += `<div class="stat"><span>${label}</span><div class="stat-bar">${'<i class="on"></i>'.repeat(v)}${'<i></i>'.repeat(5 - v)}</div></div>`;
    }
    this.charDetail.innerHTML = `
      <div class="cd-head"><b style="color:${hexColor(nameColor(c.colors.body, c.colors.accent))}">${c.name}</b> <small>${c.status} · ${c.category}</small></div>
      <div class="cd-body">
        <div class="cd-stats">${bars}</div>
        <div class="cd-sig"><div class="cd-sig-name">${c.signature.name} <small>· recharge ${c.signature.cooldown} s</small></div>
        <div class="cd-sig-short">${signatureIconSvg(c.signature.icon, 32)}<span>${c.signature.short ?? c.signature.name}</span></div><div>${c.signature.description}</div>
        ${c.catchphrase ? `<div class="cd-quote">« ${c.catchphrase} »</div>` : ''}
        ${c.unlocked ? '' : '<div class="cd-lock">Verrouillé : à débloquer plus tard.</div>'}</div>
      </div>`;
    if (c.custom) {
      const edit = el('button', 'diff-btn perso-edit', this.charDetail.querySelector('.cd-head') as HTMLElement, '🔧 Modifier');
      edit.dataset.testid = 'perso-edit';
      edit.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onWorkshop?.(c.id);
      });
    }
    this.onCharacterChange?.(c);
  }

  private selectTrack(i: number): void {
    this.trackSel = i;
    this.trackCards.forEach((c, j) => c.classList.toggle('selected', j === i));
    this.goButton.disabled = !this.tracks[i]?.available;
    this.refreshVariants();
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
    row.style.display = this.hasVariants() ? '' : 'none';
    if (!this.hasVariants() || !t?.variants) {
      if (this.trackRow === VARIANT_ROW) this.trackRow = 0;
      return;
    }
    const cur = this.variantOf(t);
    for (const v of t.variants) {
      const b = el('div', `diff-btn variant-btn${v.id === cur ? ' selected' : ''}`, row, v.label);
      b.dataset.variant = v.id;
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

  private selectDiff(i: number): void {
    this.diffSel = i;
    this.diffButtons.forEach((b, j) => b.classList.toggle('selected', j === i));
    this.refreshTrackRecords();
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
    try {
      localStorage.setItem(LAPS_STORAGE_KEY, String(LAP_CHOICES[i]));
    } catch {
      /* stockage indisponible */
    }
  }

  private selectTitle(i: number): void {
    this.titleSel = i;
    this.titleButtons.forEach((b, j) => b.classList.toggle('selected', j === i));
  }

  /** Boutons visibles d'une rangée du titre (0 = Jouer, 1 = modes, 2 = secondaires). */
  private titleRow(r: number): number[] {
    const ids = r === 0 ? [TITLE_SOLO] : r === 1 ? TITLE_MODES : r === ROW_PROMPT ? TITLE_PROMPT : TITLE_ROW2;
    return ids.filter((i) => !this.titleButtons[i]?.classList.contains('hidden'));
  }

  private tipIndex = -1;
  private readonly titleTip: HTMLElement;

  /** Astuce suivante du titre (une ligne). */
  private rotateTip(): void {
    const touch = document.documentElement.classList.contains('mk-mobile');
    const tips = touch ? TITLE_TIPS_TOUCH : titleTipsKb();
    this.tipIndex = (this.tipIndex + 1) % tips.length;
    // Clavier non reconnu (QWERTZ, Dvorak…) : le conseil remplace l'astuce.
    const advice = touch ? '' : adviceHtml();
    this.titleTip.innerHTML = advice ? advice.replace(/^<p class="kb-advice">|<\/p>$/g, '') : tips[this.tipIndex];
  }

  /** Proposition « Première fois ? » du titre (non bloquante ; « Jouer » reste sélectionné). */
  setTutorialPrompt(show: boolean): void {
    this.tutoPrompt.classList.toggle('hidden', !show);
    if (!show && TITLE_PROMPT.includes(this.titleSel)) this.selectTitle(TITLE_SOLO);
  }

  get tutoPromptVisible(): boolean {
    return !this.tutoPrompt.classList.contains('hidden');
  }

  /** Affiche l'état du son sur le bouton 🔊/🔇 du titre. */
  setMuted(muted: boolean): void {
    const b = this.titleButtons[TITLE_MUTE];
    if (!b) return;
    b.textContent = muteIcon(muted);
    b.setAttribute('aria-label', muted ? 'Son coupé — rétablir le son' : 'Couper le son');
    b.setAttribute('aria-pressed', String(muted));
    b.classList.toggle('muted', muted);
  }

  /**
   * Bouton « Cookies » du titre (rangée secondaire) : `fn` rouvre le bandeau de consentement (src/analytics).
   * null = masqué (mesure d'audience désactivée).
   */
  setCookiesAction(fn: (() => void) | null): void {
    this.onCookies = fn;
    this.titleButtons[TITLE_COOKIES]?.classList.toggle('hidden', !fn);
    if (!fn && this.titleSel === TITLE_COOKIES) this.selectTitle(TITLE_POWERS);
  }

  /** Branche le carnet de records (Game) et rafraîchit les cartes de circuit. */
  setRecords(book: RecordBook | null): void {
    this.records = book;
    this.refreshTrackRecords();
    if (this.screen === 'records') this.renderRecords();
  }

  /** Record du tour + record total (difficulté et nombre de tours choisis) sous chaque carte de circuit. */
  refreshTrackRecords(): void {
    const book = this.records;
    if (!book || !this.trackCards) return;
    const diff: string = this.ttMode ? TT_CATEGORY : DIFFICULTIES[this.diffSel];
    const laps = this.ttMode ? TT_LAPS : (LAP_CHOICES[this.lapSel] ?? 3);
    this.tracks.forEach((t, i) => {
      const box = this.trackCards[i]?.querySelector('.track-rec');
      if (!box) return;
      const key = recordTrackKey(t.id, this.variantOf(t)); // records séparés par variante (agent-track-artist)
      const lap = book.bestLap(key, diff);
      const tot = book.bestTotal(key, diff, laps);
      box.innerHTML =
        lap || tot
          ? `<div>Tour : <b>${lap ? formatTime(lap.time) : '—'}</b></div><div>Total ${laps} t. : <b>${tot ? formatTime(tot.time) : '—'}</b></div>`
          : '<div style="opacity:.6">Aucun record</div>';
    });
  }

  private charName(id: string): string {
    const c = findCharacter(id);
    // Pilote perso : marqué « perso » (supprimé depuis : « Pilote perso »).
    if (id.startsWith('perso-')) return `${c?.name ?? 'Pilote perso'}<small class="rec-perso">perso</small>`;
    return c?.name ?? id;
  }

  /** Cartes de l'écran pilote dans l'ordre de `characters` (roster, pilotes perso) puis « + Mon pilote ». */
  private allCharCards(): HTMLElement[] {
    const out = [...this.charCards, ...this.persoCards];
    if (this.plusCard) out.push(this.plusCard);
    return out;
  }

  /**
   * Atelier — remplace les pilotes perso sélectionnables (cartes avec portrait, étiquette « perso »), avant la carte
   * « + Mon pilote ». `selectId` : pilote à pré-sélectionner (retour de l'Atelier).
   */
  setCustomCharacters(defs: readonly CharacterDef[], selectId: string | null = null): void {
    const prevId = this.characters[this.charSel]?.id;
    const p1Id = this.p1Char >= 0 ? this.characters[this.p1Char]?.id : undefined;
    for (const c of this.persoCards) c.remove();
    this.persoCards.length = 0;
    this.characters = [...this.characters.slice(0, this.baseCount), ...defs];
    const grid = this.plusCard?.parentElement;
    defs.forEach((d, k) => {
      const i = this.baseCount + k;
      const card = document.createElement('div');
      card.className = 'perso-card';
      card.dataset.testid = 'perso-card';
      card.dataset.id = d.id;
      card.innerHTML = `<div class="perso-face" style="background:linear-gradient(135deg, ${hexColor(d.colors.body)} 60%, ${hexColor(d.colors.accent)} 60%)"></div><div class="char-name"></div><div class="char-cat perso-tag">perso</div>`;
      (card.querySelector('.char-name') as HTMLElement).textContent = d.name;
      const face = portraitElement(d.id, 40);
      if (face) (card.querySelector('.perso-face') as HTMLElement).appendChild(face);
      card.addEventListener('mouseenter', () => this.selectChar(i));
      onPress(card, () => this.selectChar(i));
      card.addEventListener('click', () => {
        this.selectChar(i);
        if (this.tapConfirms(`char${i}`)) this.nav('confirm');
      });
      grid?.insertBefore(card, this.plusCard);
      this.persoCards.push(card);
    });
    if (p1Id) this.p1Char = Math.max(-1, this.characters.findIndex((c) => c.id === p1Id));
    const want = selectId ?? prevId;
    const j = want ? this.characters.findIndex((c) => c.id === want) : -1;
    this.selectChar(j >= 0 ? j : Math.min(this.charSel, this.characters.length - 1));
    this.refreshCharStep();
  }

  private recordTable(title: string, list: RecordEntry[]): string {
    let rows = '';
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const date = new Date(e.date).toLocaleDateString('fr-FR');
      rows += `<tr><td>${i + 1}.</td><td><b>${formatTime(e.time)}</b></td><td>${this.charName(e.characterId)}${e.assisted ? ' <small class="rec-assisted" title="Aide à la conduite active">assisté</small>' : ''}</td><td style="opacity:.65">${date}</td></tr>`;
    }
    if (!rows) rows = '<tr><td colspan="4" style="opacity:.6">Aucun temps</td></tr>';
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
      html += this.recordTable('Meilleur tour', book.top(trackId, diff, 'lap'));
      const counts = new Set<number>([...LAP_CHOICES, ...book.totalLapCounts(trackId, diff)]);
      for (const n of [...counts].sort((a, b) => a - b)) html += this.recordTable(`Course — ${n === 1 ? '1 tour' : `${n} tours`}`, book.top(trackId, diff, 'total', n));
    }
    this.recBody.innerHTML = html;
    this.recConfirmBox.classList.toggle('hidden', !this.recConfirm);
    const onBtns = this.recRow === 2 && !this.recConfirm;
    this.recBack.classList.toggle('selected', onBtns && this.recBtn === 0);
    this.recClear.classList.toggle('selected', onBtns && this.recBtn === 1);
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
      this.show('title');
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
      else this.recBtn = 1 - this.recBtn;
    } else if (a === 'confirm') {
      if (this.recRow === 2) {
        if (this.recBtn === 0) {
          this.show('title');
          return;
        }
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
      this.show('title');
      return;
    }
    if (a === 'up') this.battleRow = Math.max(0, this.battleRow - 1);
    else if (a === 'down') this.battleRow = Math.min(2, this.battleRow + 1);
    else if (a === 'left' || a === 'right') {
      const d = a === 'left' ? -1 : 1;
      if (this.battleRow === 0) this.battlePlayers = this.battlePlayers === 1 ? 2 : 1;
      else if (this.battleRow === 1) this.selectDiff(Math.max(0, Math.min(DIFFICULTIES.length - 1, this.diffSel + d)));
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
    this.trackScreen.querySelector('.laps-row')?.classList.toggle('hidden', tt);
    this.ghostRow?.classList.toggle('hidden', !tt);
    const h = this.trackScreen.querySelector('h2');
    if (h) h.textContent = tt ? 'Contre-la-montre : choisis ton circuit' : 'Choisis ton circuit';
    this.goButton.textContent = tt ? 'Lancer le contre-la-montre' : 'Lancer la course';
    this.refreshTrackRecords();
  }

  private refreshTrackRows(): void {
    this.trackScreen.querySelector('.track-list')?.classList.toggle('row-active', this.trackRow === 0);
    this.ghostRow?.classList.toggle('row-active', this.ttMode && this.trackRow === 1);
    this.trackScreen.querySelector('.diff-levels')?.classList.toggle('row-active', this.trackRow === 1);
    this.trackScreen.querySelector('.laps-row')?.classList.toggle('row-active', this.trackRow === 2);
    this.goButton.classList.toggle('selected', this.trackRow === 3);
    this.variantRow?.classList.toggle('row-active', this.trackRow === VARIANT_ROW);
  }
}
