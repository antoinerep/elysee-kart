/**
 * Test à planches numérotées pour l'aide au choix du mode daltonien (src/ui/ColorBlindPicker.ts).
 * Module pur (testable sous Node) : couleurs, planches, pastilles, police des chiffres, diagnostic ; seul
 * `drawCvdPlate` touche à un contexte canvas qu'on lui passe.
 *
 * Planches « pseudo-isochromatiques » ENTIÈREMENT générées ici (aucune planche publiée n'est copiée) :
 * un disque de pastilles de tailles aléatoires ; le chiffre est fait de pastilles d'une teinte, le fond d'une teinte
 * de confusion. Les deux teintes sont sur une droite de confusion du type visé : la direction de l'espace RVB
 * linéaire que la simulation de Machado et al. 2009 (sévérité 1.0, `CVD_MATRICES`) écrase, c.-à-d. le vecteur
 * singulier de plus petite valeur de la matrice. La moitié de l'écart de luminance (Y) de cette direction est
 * retirée par du gris, pour ÉGALISER la luminance : l'écart de clarté restant (≤ 3,5 L*) est partagé entre la vision
 * normale et la vision simulée, puis noyé dans une variation aléatoire de clarté de chaque pastille (± ~5 L*),
 * appliquée de la même façon au chiffre et au fond : le contraste ne trahit pas le chiffre.
 * Tout le hasard vient d'un générateur à graine (`mulberry32`) : même graine = mêmes planches, mêmes pastilles.
 */
import { CVD_MATRICES, type ColorBlindMode } from './a11yPrefs';

export type CvdType = Exclude<ColorBlindMode, 'off'>;
export type CvdPlateKind = 'control' | CvdType;

/** Générateur pseudo-aléatoire déterministe (mulberry32), valeurs dans [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ───────────────────────────── Couleurs ─────────────────────────────

type Vec3 = [number, number, number];

function toLin(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function toSrgb8(v: number): number {
  const c = Math.max(0, Math.min(1, v));
  return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055));
}

export function hexToLin(hex: string): Vec3 {
  const n = parseInt(hex.replace('#', ''), 16);
  return [toLin((n >> 16) & 255), toLin((n >> 8) & 255), toLin(n & 255)];
}

export function linToHex(v: Readonly<Vec3>): string {
  return `#${((toSrgb8(v[0]) << 16) | (toSrgb8(v[1]) << 8) | toSrgb8(v[2])).toString(16).padStart(6, '0')}`;
}

/** Luminance relative (Y) d'une couleur RVB linéaire. */
function lumY(v: Readonly<Vec3>): number {
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}

const axisCache = new Map<CvdType, Vec3>();

/**
 * Direction (unitaire, RVB linéaire) de la droite de confusion du type `mode` : vecteur singulier de plus petite valeur
 * de la matrice de Machado (itération de puissance sur cI − MᵀM). Pour la protanopie et la deutéranopie la matrice est
 * de rang 2 et la direction est exactement écrasée ; pour la tritanopie (matrice approchée) elle est la moins visible.
 * Signe normalisé : composante rouge positive.
 */
export function confusionAxis(mode: CvdType): Readonly<Vec3> {
  const cached = axisCache.get(mode);
  if (cached) return cached;
  const m = CVD_MATRICES[mode];
  const a: number[] = [];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) {
      let s = 0;
      for (let k = 0; k < 3; k++) s += m[k * 3 + i] * m[k * 3 + j];
      a.push((i === j ? 10 : 0) - s);
    }
  let v: Vec3 = [1, 0.3, 0.2];
  for (let it = 0; it < 500; it++) {
    const n: Vec3 = [a[0] * v[0] + a[1] * v[1] + a[2] * v[2], a[3] * v[0] + a[4] * v[1] + a[5] * v[2], a[6] * v[0] + a[7] * v[1] + a[8] * v[2]];
    const len = Math.hypot(n[0], n[1], n[2]);
    v = [n[0] / len, n[1] / len, n[2] / len];
  }
  if (v[0] < 0) v = [-v[0], -v[1], -v[2]];
  axisCache.set(mode, v);
  return v;
}

/** Part de l'écart de luminance de la droite de confusion retirée par du gris (0,5 = partagée normal / daltonien). */
const LUMA_SHARE = 0.5;

/**
 * Couleur à la position `t` sur la droite de confusion de `mode` passant par `base` (RVB linéaire, luminance égalisée).
 * `t = 0` → `base`.
 */
export function confusionPoint(base: Readonly<Vec3>, mode: CvdType, t: number): Vec3 {
  const d = confusionAxis(mode);
  const y = lumY(d) * LUMA_SHARE;
  return [base[0] + t * (d[0] - y), base[1] + t * (d[1] - y), base[2] + t * (d[2] - y)];
}

/** Paire `[fond, chiffre]` (hex) sur la droite de confusion de `mode`. */
export function confusionPair(baseHex: string, mode: CvdType, t: number): [string, string] {
  const b = hexToLin(baseHex);
  return [linToHex(b), linToHex(confusionPoint(b, mode, t))];
}

/**
 * Réglages des planches : couleur de fond (base) et position `t` du chiffre sur la droite de confusion.
 * Trouvés par recherche (fond de clarté L* 40–85, couleurs dans la gamme avec marge pour la variation de clarté) en
 * maximisant l'écart vu en vision normale (CIEDE2000) et par les deux autres types, sous la contrainte ΔE < 3,5 pour
 * le type visé (< 5 pour la tritanopie, dont la matrice de Machado n'écrase aucune direction exactement).
 * Vérifié dans tests/unit/cvd-help.test.ts.
 */
interface PlateDesign {
  kind: CvdPlateKind;
  base: string;
  /** Position du chiffre sur la droite de confusion (sans objet pour la planche de contrôle). */
  t: number;
  /** Planche de contrôle : couleur du chiffre (contraste de clarté franc, lisible par tous). */
  figure?: string;
}

export const CVD_CONTROL_DESIGN: PlateDesign = { kind: 'control', base: '#a9b4c2', t: 0, figure: '#c4531a' };

/** 2 planches par type, dans l'ordre de passage (types alternés). */
export const CVD_PLATE_DESIGNS: readonly PlateDesign[] = [
  { kind: 'deuteranopia', base: '#3f8b56', t: 0.65 },
  { kind: 'protanopia', base: '#499187', t: 0.63 },
  { kind: 'tritanopia', base: '#b8b2c3', t: -0.23 },
  { kind: 'protanopia', base: '#d49871', t: -0.67 },
  { kind: 'deuteranopia', base: '#368c9c', t: 0.65 },
  { kind: 'tritanopia', base: '#675b6a', t: -0.09 },
];

/** Paire `[fond, chiffre]` (hex) d'une planche. */
export function plateColors(d: PlateDesign): [string, string] {
  if (d.kind === 'control') return [d.base, d.figure ?? '#000000'];
  return confusionPair(d.base, d.kind, d.t);
}

// ───────────────────────────── Planches et réponses ─────────────────────────────

export const CVD_NOTHING = 'rien';

export interface CvdPlate {
  kind: CvdPlateKind;
  /** Numéro dessiné (1 à 2 chiffres). */
  number: string;
  /** Les 3 numéros proposés (le bon + 2 leurres), mélangés. « Je ne vois rien » est ajouté par l'interface. */
  choices: string[];
  /** Fond, chiffre (hex). */
  bg: string;
  fg: string;
  /** Réglage d'origine (droite de confusion) : base du fond et position du chiffre. */
  base: string;
  t: number;
  /** Graine des pastilles de cette planche. */
  seed: number;
}

function pickInt(rnd: () => number, lo: number, hi: number): number {
  return lo + Math.floor(rnd() * (hi - lo + 1));
}

function shuffle<T>(arr: T[], rnd: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Numéro : 1 chiffre (2–9) ou 2 chiffres différents (12–98), jamais déjà utilisé dans la série. */
function pickNumber(rnd: () => number, used: Set<string>, twoDigits: boolean): string {
  for (;;) {
    let s: string;
    if (twoDigits) {
      const a = pickInt(rnd, 1, 9);
      let b = pickInt(rnd, 0, 9);
      if (b === a) b = (b + 3) % 10;
      s = `${a}${b}`;
    } else s = String(pickInt(rnd, 2, 9));
    if (!used.has(s)) {
      used.add(s);
      return s;
    }
  }
}

/** 2 leurres plausibles : chiffres inversés, un chiffre voisin, ou un autre chiffre seul. */
function pickDecoys(n: string, rnd: () => number): string[] {
  const out = new Set<string>();
  const cands: string[] = [];
  if (n.length === 2) {
    const a = +n[0];
    const b = +n[1];
    if (b !== 0) cands.push(`${b}${a}`);
    cands.push(`${a}${(b + 1 + pickInt(rnd, 0, 7)) % 10}`, `${((a + pickInt(rnd, 0, 7)) % 9) + 1}${b}`);
    cands.push(String(pickInt(rnd, 12, 98)));
  } else {
    for (let i = 0; i < 4; i++) cands.push(String(pickInt(rnd, 2, 9)));
  }
  shuffle(cands, rnd);
  for (const c of cands) if (c !== n && !out.has(c) && !(c.length === 2 && c[0] === '0')) out.add(c);
  while (out.size < 2) {
    const c = n.length === 2 ? String(pickInt(rnd, 12, 98)) : String(pickInt(rnd, 2, 9));
    if (c !== n) out.add(c);
  }
  return [...out].slice(0, 2);
}

/** Série complète : planche de contrôle puis 2 planches par type. Déterministe pour une graine donnée. */
export function buildCvdPlates(seed: number): CvdPlate[] {
  const rnd = mulberry32(seed);
  const used = new Set<string>();
  return [CVD_CONTROL_DESIGN, ...CVD_PLATE_DESIGNS].map((d, i) => {
    const number = pickNumber(rnd, used, i === 0 || rnd() < 0.7);
    const choices = shuffle([number, ...pickDecoys(number, rnd)], rnd);
    const [bg, fg] = plateColors(d);
    return { kind: d.kind, number, choices, bg, fg, base: d.base, t: d.t, seed: (Math.floor(rnd() * 0x7fffffff) ^ (seed * 31 + i)) >>> 0 };
  });
}

// ───────────────────────────── Diagnostic ─────────────────────────────

/** Noms simples des modes, comme proposés à la fin du test. */
export const CVD_MODE_NAMES: Record<ColorBlindMode, string> = {
  off: 'Normal',
  protanopia: 'Rouge faible',
  deuteranopia: 'Vert faible',
  tritanopia: 'Bleu faible',
};

export interface CvdDiagnosis {
  mode: ColorBlindMode;
  /** false = résultat à confirmer (une seule erreur, ou planche de contrôle ratée). */
  sure: boolean;
  controlOk: boolean;
  misses: Record<CvdType, number>;
  /** Une phrase simple. */
  text: string;
}

/** Départage à égalité : du plus au moins fréquent. */
const TYPE_PRIORITY: readonly CvdType[] = ['deuteranopia', 'protanopia', 'tritanopia'];

/**
 * Diagnostic à partir des réponses (`answers[i]` = numéro choisi ou `CVD_NOTHING`, même ordre que `plates`).
 * - Planche de contrôle ratée → Normal, à refaire (écran, reflets, distraction).
 * - Sinon, le type qui a le plus de planches ratées (égalité : vert > rouge > bleu) ; aucune → Normal.
 * - Une seule planche ratée en tout → mode proposé, mais « à confirmer ».
 */
export function diagnoseCvd(plates: readonly CvdPlate[], answers: readonly string[]): CvdDiagnosis {
  const misses: Record<CvdType, number> = { protanopia: 0, deuteranopia: 0, tritanopia: 0 };
  let controlOk = true;
  plates.forEach((p, i) => {
    const ok = answers[i] === p.number;
    if (p.kind === 'control') controlOk = controlOk && ok;
    else if (!ok) misses[p.kind]++;
  });
  if (!controlOk) {
    return {
      mode: 'off',
      sure: false,
      controlOk,
      misses,
      text: 'Le premier numéro, que tout le monde voit, n’a pas été trouvé : refais le test avec un écran bien lumineux.',
    };
  }
  const total = misses.protanopia + misses.deuteranopia + misses.tritanopia;
  if (total === 0) {
    return { mode: 'off', sure: true, controlOk, misses, text: 'Tu as lu tous les numéros : le mode Normal te convient.' };
  }
  const max = Math.max(misses.protanopia, misses.deuteranopia, misses.tritanopia);
  const mode = TYPE_PRIORITY.find((t) => misses[t] === max) ?? 'deuteranopia';
  const name = CVD_MODE_NAMES[mode];
  if (total === 1) {
    return { mode, sure: false, controlOk, misses, text: `Un seul numéro t’a échappé : essaie le mode «\u00a0${name}\u00a0», ou refais le test pour confirmer.` };
  }
  return { mode, sure: true, controlOk, misses, text: `Certains numéros t’ont échappé : le mode «\u00a0${name}\u00a0» devrait t’aider.` };
}

// ───────────────────────────── Police des chiffres (traits) ─────────────────────────────

/** Boîte d'un chiffre : x ∈ [0, 1], y ∈ [0, 1.6] (vers le bas). */
const GLYPH_W = 1;
const GLYPH_H = 1.6;
/** Demi-épaisseur du trait, en unités de la boîte. */
const STROKE = 0.15;

function ellipse(cx: number, cy: number, rx: number, ry: number, n = 20): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pts;
}

/** Chaque chiffre = une ou plusieurs lignes brisées (dessin original, pas une police existante). */
const GLYPHS: Record<string, [number, number][][]> = {
  '0': [ellipse(0.5, 0.8, 0.4, 0.74)],
  '1': [[[0.22, 0.38], [0.58, 0.06], [0.58, 1.54]]],
  '2': [[[0.1, 0.38], [0.24, 0.12], [0.5, 0.05], [0.78, 0.14], [0.88, 0.4], [0.78, 0.68], [0.1, 1.52], [0.94, 1.52]]],
  '3': [
    [[0.12, 0.16], [0.5, 0.05], [0.82, 0.2], [0.84, 0.5], [0.45, 0.76]],
    [[0.45, 0.76], [0.86, 0.96], [0.88, 1.32], [0.52, 1.54], [0.1, 1.42]],
  ],
  '4': [[[0.72, 1.55], [0.72, 0.05], [0.06, 1.08], [0.96, 1.08]]],
  '5': [[[0.88, 0.06], [0.2, 0.06], [0.14, 0.7], [0.5, 0.6], [0.86, 0.8], [0.9, 1.2], [0.6, 1.52], [0.12, 1.44]]],
  '6': [[[0.84, 0.14], [0.52, 0.05], [0.18, 0.3], [0.1, 0.9], [0.14, 1.32], [0.5, 1.54], [0.86, 1.34], [0.88, 1.0], [0.5, 0.78], [0.12, 0.98]]],
  '7': [[[0.06, 0.06], [0.94, 0.06], [0.4, 1.55]]],
  '8': [ellipse(0.5, 0.42, 0.33, 0.36), ellipse(0.5, 1.13, 0.4, 0.4)],
  '9': [[[0.16, 1.46], [0.48, 1.55], [0.82, 1.3], [0.9, 0.7], [0.86, 0.26], [0.5, 0.05], [0.14, 0.24], [0.12, 0.62], [0.5, 0.82], [0.88, 0.62]]],
};

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** Hauteur du numéro, en rayons du disque. */
const NUMBER_H = 1.05;
const DIGIT_GAP = 0.2;

/**
 * Le point (x, y), en coordonnées du disque (centre 0, rayon 1, y vers le bas), est-il sur le tracé du numéro `n` ?
 */
export function inNumber(n: string, x: number, y: number): boolean {
  const s = NUMBER_H / GLYPH_H;
  const totalW = n.length * GLYPH_W + (n.length - 1) * DIGIT_GAP;
  const gx0 = -(totalW * s) / 2;
  const gy0 = -NUMBER_H / 2;
  for (let i = 0; i < n.length; i++) {
    const lines = GLYPHS[n[i]];
    if (!lines) continue;
    const ox = gx0 + i * (GLYPH_W + DIGIT_GAP) * s;
    const lx = (x - ox) / s;
    const ly = (y - gy0) / s;
    if (lx < -STROKE || lx > GLYPH_W + STROKE || ly < -STROKE || ly > GLYPH_H + STROKE) continue;
    for (const pts of lines) {
      for (let k = 1; k < pts.length; k++) {
        if (segDist(lx, ly, pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1]) <= STROKE) return true;
      }
    }
  }
  return false;
}

// ───────────────────────────── Pastilles ─────────────────────────────

export interface PlateDot {
  x: number;
  y: number;
  r: number;
  /** Pastille du numéro (sinon fond). */
  figure: boolean;
  color: string;
}

/** Tailles des pastilles (rayon du disque = 1), des plus grosses aux plus petites, et nombre d'essais par taille. */
const DOT_TIERS: readonly [number, number, number][] = [
  // [rayon min, rayon max, essais]
  [0.042, 0.052, 500],
  [0.032, 0.042, 1400],
  [0.024, 0.032, 2600],
  [0.017, 0.024, 3800],
  [0.012, 0.017, 4200],
];
const DOT_GAP = 0.007;
/** Variation de clarté de chaque pastille (facteur sur le RVB linéaire, ± ~5 L*). */
const LIGHT_JITTER = 0.22;
/** Variation de teinte le long de la droite de confusion (fraction de `t`). */
const HUE_JITTER = 0.08;

/**
 * Pastilles d'une planche (déterministe : graine de la planche). Le chiffre et le fond reçoivent la même variation
 * aléatoire de clarté ; la teinte varie un peu, mais toujours le long de la droite de confusion.
 */
export function plateDots(p: CvdPlate): PlateDot[] {
  const rnd = mulberry32(p.seed);
  const dots: PlateDot[] = [];
  const cell = 0.11;
  const cols = Math.ceil(2 / cell) + 1;
  const grid: number[][] = Array.from({ length: cols * cols }, () => []);
  const ci = (v: number): number => Math.max(0, Math.min(cols - 1, Math.floor((v + 1) / cell)));
  const bg = hexToLin(p.bg);
  const fg = hexToLin(p.fg);
  const base = hexToLin(p.base);
  for (const [r0, r1, tries] of DOT_TIERS) {
    for (let k = 0; k < tries; k++) {
      const r = r0 + rnd() * (r1 - r0);
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * (1 - r);
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d;
      const jl = 1 + (rnd() * 2 - 1) * LIGHT_JITTER;
      const jh = (rnd() * 2 - 1) * HUE_JITTER;
      let free = true;
      const cx0 = ci(x - r - 0.06);
      const cx1 = ci(x + r + 0.06);
      const cy0 = ci(y - r - 0.06);
      const cy1 = ci(y + r + 0.06);
      for (let gx = cx0; gx <= cx1 && free; gx++)
        for (let gy = cy0; gy <= cy1 && free; gy++)
          for (const idx of grid[gy * cols + gx]) {
            const o = dots[idx];
            if (Math.hypot(o.x - x, o.y - y) < o.r + r + DOT_GAP) {
              free = false;
              break;
            }
          }
      if (!free) continue;
      const figure = inNumber(p.number, x, y);
      let c: Vec3;
      if (p.kind !== 'control') c = confusionPoint(base, p.kind, figure ? p.t * (1 + jh) : p.t * jh);
      else c = figure ? [fg[0], fg[1], fg[2]] : [bg[0], bg[1], bg[2]];
      const color = linToHex([c[0] * jl, c[1] * jl, c[2] * jl]);
      grid[ci(y) * cols + ci(x)].push(dots.length);
      dots.push({ x, y, r, figure, color });
    }
  }
  return dots;
}

/** Couleur du « papier » visible entre les pastilles (neutre : identique pour le chiffre et le fond). */
export const PLATE_PAPER = '#efe8d8';

/** Dessine la planche dans un carré `size` × `size` (repère logique ; l'appelant gère l'échelle). */
export function drawCvdPlate(ctx: CanvasRenderingContext2D, p: CvdPlate, size: number): void {
  const h = size / 2;
  const R = h * 0.97;
  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  ctx.arc(h, h, R * 1.02, 0, Math.PI * 2);
  ctx.fillStyle = PLATE_PAPER;
  ctx.fill();
  for (const d of plateDots(p)) {
    ctx.beginPath();
    ctx.arc(h + d.x * R, h + d.y * R, d.r * R, 0, Math.PI * 2);
    ctx.fillStyle = d.color;
    ctx.fill();
  }
}
