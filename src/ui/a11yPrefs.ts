/**
 * Préférences d'accessibilité (panneau « Accessibilité », src/ui/AccessibilitySettings.ts), persistées dans
 * localStorage `elysee-kart.a11y.v1`. Module pur (testable sous Node, aucun accès DOM au chargement).
 *
 * - Aides à la conduite PAR JOUEUR local (J1 / J2) : aide à la direction Off / Légère / Forte, drift automatique.
 *   (Le gaz automatique vit dans la config des touches, `keyBindings.ts`, mais il est réglé dans ce panneau.)
 * - Mode daltonien Off / Deutéranopie / Protanopie / Tritanopie : palettes sûres pour les niveaux de mini-turbo,
 *   les familles d'objets et les joueurs J1/J2 de la minimap — toujours doublées d'un indice non coloré
 *   (chevrons, formes de contour, numéros des feux).
 * - Contraste élevé du HUD.
 * - Vibrations (manette et téléphone) : Oui par défaut.
 * - Mouvements réduits : Auto (suit `prefers-reduced-motion`) / Oui / Non.
 */
import { t } from '../i18n';


export type SteerAssistLevel = 'off' | 'light' | 'strong';
export type ColorBlindMode = 'off' | 'deuteranopia' | 'protanopia' | 'tritanopia';
export type ReducedMotionPref = 'auto' | 'on' | 'off';

export interface PlayerAssistPrefs {
  steer: SteerAssistLevel;
  autoDrift: boolean;
}

export interface A11yPrefs {
  /** Aides par joueur local (index 0 = J1, 1 = J2). */
  players: [PlayerAssistPrefs, PlayerAssistPrefs];
  colorBlind: ColorBlindMode;
  highContrast: boolean;
  reducedMotion: ReducedMotionPref;
  /** Vibrations de la manette et du téléphone (réduites par `reducedMotion`). */
  vibration: boolean;
}

export const A11Y_STORAGE_KEY = 'elysee-kart.a11y.v1';

export const STEER_ASSIST_ORDER: readonly SteerAssistLevel[] = ['off', 'light', 'strong'];
/* Libellés lus à l'usage : ce module se charge avant la langue (main.ts), une valeur figée resterait en français. */
export const STEER_ASSIST_LABELS: Record<SteerAssistLevel, string> = { get off() { return t('ui.no'); }, get light() { return t('a11y.steer.light'); }, get strong() { return t('a11y.steer.strong'); } };
export const COLOR_BLIND_ORDER: readonly ColorBlindMode[] = ['off', 'deuteranopia', 'protanopia', 'tritanopia'];
export const COLOR_BLIND_LABELS: Record<ColorBlindMode, string> = {
  get off() { return t('ui.no'); },
  get deuteranopia() { return t('a11y.deuteranopia'); },
  get protanopia() { return t('a11y.protanopia'); },
  get tritanopia() { return t('a11y.tritanopia'); },
};
export const REDUCED_MOTION_ORDER: readonly ReducedMotionPref[] = ['auto', 'on', 'off'];
export const REDUCED_MOTION_LABELS: Record<ReducedMotionPref, string> = { get auto() { return t('a11y.motion.auto'); }, get on() { return t('ui.yes'); }, get off() { return t('ui.no'); } };

export function defaultA11yPrefs(): A11yPrefs {
  return {
    players: [
      { steer: 'off', autoDrift: false },
      { steer: 'off', autoDrift: false },
    ],
    colorBlind: 'off',
    highContrast: false,
    reducedMotion: 'auto',
    vibration: true,
  };
}

function pick<T extends string>(v: unknown, list: readonly T[], def: T): T {
  return typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : def;
}

/** Analyse tolérante (JSON corrompu / champs inconnus → valeurs par défaut). */
export function parseA11yPrefs(raw: string | null): A11yPrefs {
  const d = defaultA11yPrefs();
  if (!raw) return d;
  let o: unknown;
  try {
    o = JSON.parse(raw);
  } catch {
    return d;
  }
  if (!o || typeof o !== 'object') return d;
  const r = o as Record<string, unknown>;
  const pl = Array.isArray(r.players) ? r.players : [];
  for (let i = 0; i < 2; i++) {
    const p = pl[i] as Record<string, unknown> | undefined;
    if (!p || typeof p !== 'object') continue;
    d.players[i] = { steer: pick(p.steer, STEER_ASSIST_ORDER, 'off'), autoDrift: p.autoDrift === true };
  }
  d.colorBlind = pick(r.colorBlind, COLOR_BLIND_ORDER, 'off');
  d.highContrast = r.highContrast === true;
  d.vibration = r.vibration !== false;
  d.reducedMotion = pick(r.reducedMotion, REDUCED_MOTION_ORDER, 'auto');
  return d;
}

function load(): A11yPrefs {
  try {
    return parseA11yPrefs(globalThis.localStorage?.getItem(A11Y_STORAGE_KEY) ?? null);
  } catch {
    return defaultA11yPrefs();
  }
}

let current: A11yPrefs = load();
const listeners = new Set<(p: A11yPrefs) => void>();

export function getA11yPrefs(): Readonly<A11yPrefs> {
  return current;
}

/** Remplace les préférences (copie), persiste et notifie. */
export function setA11yPrefs(p: A11yPrefs): void {
  current = parseA11yPrefs(JSON.stringify(p));
  try {
    globalThis.localStorage?.setItem(A11Y_STORAGE_KEY, JSON.stringify(current));
  } catch {
    /* stockage indisponible */
  }
  listeners.forEach((fn) => fn(current));
}

/** Modifie une copie des préférences courantes puis l'enregistre. */
export function updateA11yPrefs(fn: (p: A11yPrefs) => void): void {
  const c = parseA11yPrefs(JSON.stringify(current));
  fn(c);
  setA11yPrefs(c);
}

export function onA11yChange(fn: (p: A11yPrefs) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Recharge depuis le stockage (tests). */
export function reloadA11yPrefs(): A11yPrefs {
  current = load();
  listeners.forEach((fn) => fn(current));
  return current;
}

/** Le joueur `i` a-t-il une aide à la conduite active (direction ou drift auto) ? (marquage « assisté ») */
export function isAssisted(i: number, p: Readonly<A11yPrefs> = current): boolean {
  const pl = p.players[i];
  return !!pl && (pl.steer !== 'off' || pl.autoDrift);
}

/** Mouvements réduits effectifs : option explicite, sinon `prefers-reduced-motion` du système. */
export function reducedMotionActive(p: Readonly<A11yPrefs> = current): boolean {
  if (p.reducedMotion === 'on') return true;
  if (p.reducedMotion === 'off') return false;
  try {
    return typeof globalThis.matchMedia === 'function' && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

// ───────────────────────────── Palettes ─────────────────────────────

/** Couleurs des niveaux de drift [0 = sans niveau, 1, 2, 3] (défaut bleu / orange / violet). */
export const DRIFT_PALETTES: Record<ColorBlindMode, readonly number[]> = {
  off: [0xfff2c0, 0x3fa9ff, 0xff9a1f, 0xc04bff],
  // Rouge-vert : bleu → ambre → blanc chauffé (axe bleu/jaune + luminance, ΔE simulé ≥ 75).
  deuteranopia: [0xe8e8e8, 0x2a6fff, 0xffb000, 0xffffff],
  protanopia: [0xe8e8e8, 0x2a6fff, 0xffb000, 0xffffff],
  // Bleu-jaune : rouge → turquoise clair → magenta pâle (axe rouge-vert préservé).
  tritanopia: [0xe8e8e8, 0xd7191c, 0x2fd4c4, 0xffb3e0],
};

export type FamilyKey = 'piege' | 'projectile' | 'boost' | 'defense' | 'special';
export const FAMILY_KEYS: readonly FamilyKey[] = ['piege', 'projectile', 'boost', 'defense', 'special'];

/** Couleurs des familles d'objets (défaut : `itemIcons.FAMILY_COLORS`). */
export const FAMILY_PALETTES: Record<ColorBlindMode, Readonly<Record<FamilyKey, string>>> = {
  off: { piege: '#b05cff', projectile: '#ff4b4b', boost: '#ffb000', defense: '#3fa9ff', special: '#ff2f7a' },
  deuteranopia: { piege: '#b8b8b8', projectile: '#9a5200', boost: '#ffe14d', defense: '#1e50ff', special: '#383838' },
  protanopia: { piege: '#b8b8b8', projectile: '#9a5200', boost: '#ffe14d', defense: '#1e50ff', special: '#383838' },
  tritanopia: { piege: '#303030', projectile: '#d7191c', boost: '#b0b0b0', defense: '#40e0d0', special: '#ff8fd0' },
};

/** Forme de contour par famille (indice non coloré) : dessinée derrière le pictogramme. */
export const FAMILY_SHAPES: Readonly<Record<FamilyKey, 'circle' | 'triangle' | 'diamond' | 'square' | 'hexagon'>> = {
  projectile: 'circle',
  piege: 'triangle',
  boost: 'diamond',
  defense: 'square',
  special: 'hexagon',
};

/** Couleurs J1 / J2 (minimap, étiquettes) : jaune / cyan par défaut, + forme (J1 rond, J2 carré). */
export const PLAYER_PALETTES: Record<ColorBlindMode, readonly [string, string]> = {
  off: ['#ffd23f', '#3fd1ff'],
  // Jaune / cyan restent très distincts pour les trois daltonismes (ΔE simulé > 69) : on garde, + forme.
  deuteranopia: ['#ffd23f', '#3fd1ff'],
  protanopia: ['#ffd23f', '#3fd1ff'],
  tritanopia: ['#ffd23f', '#3fd1ff'],
};

/** Chevrons du niveau de drift (indice non coloré). */
export const DRIFT_CHEVRONS: readonly string[] = ['', '›', '››', '›››'];

export function hexNum(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

/** Couleur CSS du niveau de drift `lvl` selon le mode courant. */
export function driftLevelColor(lvl: number, p: Readonly<A11yPrefs> = current): string {
  const pal = DRIFT_PALETTES[p.colorBlind];
  return hexNum(pal[Math.max(0, Math.min(3, lvl | 0))]);
}

// ───────────────────── Simulation de daltonisme (tests / vérification des palettes) ─────────────────────

/**
 * Matrices de Machado, Oliveira & Fernandes (2009), « A Physiologically-based Model for Simulation of Color Vision
 * Deficiency », IEEE TVCG 15(6):1291-1298 — sévérité 1.0 (dichromatie), à appliquer en RVB linéaire.
 * Source des coefficients : https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html
 */
export const CVD_MATRICES: Record<Exclude<ColorBlindMode, 'off'>, readonly number[]> = {
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};

function toLin(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function parseColor(c: number | string): [number, number, number] {
  const n = typeof c === 'number' ? c : parseInt(c.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Couleur perçue (RVB linéaire 0..1) par un observateur `mode`. */
export function simulateCvd(c: number | string, mode: ColorBlindMode): [number, number, number] {
  const [r, g, b] = parseColor(c).map(toLin) as [number, number, number];
  if (mode === 'off') return [r, g, b];
  const m = CVD_MATRICES[mode];
  const cl = (v: number): number => Math.max(0, Math.min(1, v));
  return [cl(m[0] * r + m[1] * g + m[2] * b), cl(m[3] * r + m[4] * g + m[5] * b), cl(m[6] * r + m[7] * g + m[8] * b)];
}

/** Lab (D65) d'une couleur RVB linéaire. */
function linToLab([r, g, b]: [number, number, number]): [number, number, number] {
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** Écart perçu (ΔE CIE76) entre deux couleurs pour un observateur `mode`. */
export function cvdDistance(a: number | string, b: number | string, mode: ColorBlindMode): number {
  const la = linToLab(simulateCvd(a, mode));
  const lb = linToLab(simulateCvd(b, mode));
  return Math.hypot(la[0] - lb[0], la[1] - lb[1], la[2] - lb[2]);
}

/** Plus petit écart perçu entre deux couleurs d'une liste. */
export function minPairDistance(colors: readonly (number | string)[], mode: ColorBlindMode): number {
  let m = Infinity;
  for (let i = 0; i < colors.length; i++) for (let j = i + 1; j < colors.length; j++) m = Math.min(m, cvdDistance(colors[i], colors[j], mode));
  return m;
}

// ───────────── Simulation sur une image (aide au choix du mode, src/ui/ColorBlindPicker.ts) ─────────────

let srgbToLinLut: Float32Array | null = null;
let linToSrgbLut: Uint8ClampedArray | null = null;
const LIN_STEPS = 4096;

function luts(): [Float32Array, Uint8ClampedArray] {
  if (!srgbToLinLut || !linToSrgbLut) {
    srgbToLinLut = new Float32Array(256);
    for (let i = 0; i < 256; i++) srgbToLinLut[i] = toLin(i);
    linToSrgbLut = new Uint8ClampedArray(LIN_STEPS + 1);
    for (let i = 0; i <= LIN_STEPS; i++) {
      const v = i / LIN_STEPS;
      linToSrgbLut[i] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
    }
  }
  return [srgbToLinLut, linToSrgbLut];
}

/**
 * Transforme sur place des pixels RVBA 8 bits (sRGB, ex. `ImageData.data`) en ce que verrait un observateur `mode`.
 * Alpha conservé. `off` = inchangé.
 */
export function simulateCvdPixels(data: Uint8ClampedArray, mode: ColorBlindMode): void {
  if (mode === 'off') return;
  const m = CVD_MATRICES[mode];
  const [toL, toS] = luts();
  const clampIdx = (v: number): number => (v <= 0 ? 0 : v >= 1 ? LIN_STEPS : Math.round(v * LIN_STEPS));
  for (let i = 0; i < data.length; i += 4) {
    const r = toL[data[i]];
    const g = toL[data[i + 1]];
    const b = toL[data[i + 2]];
    data[i] = toS[clampIdx(m[0] * r + m[1] * g + m[2] * b)];
    data[i + 1] = toS[clampIdx(m[3] * r + m[4] * g + m[5] * b)];
    data[i + 2] = toS[clampIdx(m[6] * r + m[7] * g + m[8] * b)];
  }
}

/** Couleur CSS `#rrggbb` telle que perçue par un observateur `mode` (sRGB). */
export function simulateCvdHex(c: number | string, mode: ColorBlindMode): string {
  const [r, g, b] = parseColor(c);
  const px = new Uint8ClampedArray([r, g, b, 255]);
  simulateCvdPixels(px, mode);
  return `#${((px[0] << 16) | (px[1] << 8) | px[2]).toString(16).padStart(6, '0')}`;
}
