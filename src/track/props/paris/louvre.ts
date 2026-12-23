/**
 * Paris — le Louvre : cour Napoléon à l'échelle réelle. Grande pyramide de verre (35 × 21,5 m) à réseau de losanges,
 * trois petites pyramides, bassins triangulaires et jets d'eau ; palais de pierre claire en U (arcades et terrasse à
 * statues, étage noble à pilastres, balustrade, toits d'ardoise) ponctué de pavillons à dôme carré, dont celui de
 * l'Horloge dans l'axe de la pyramide ; guichets au-dessus de la route, flanqués de deux pavillons.
 *
 * Coût : le palais est UN maillage à atlas peint, le verre UN maillage translucide ; socles, arêtes et eau rejoignent
 * les lots communs. Repère : axes du monde (x = est, z = sud), la route longe la cour au sud.
 */
import * as THREE from 'three';
import { mulberry32, type GeometryBatch } from '../../TrackBuilder';
import { CityBlocks } from '../common/cityBlocks';
import { parisAtlas } from './atlas';
import { type AtlasCell, type FacadeAtlas, type FacadeBrush } from '../common/facadeAtlas';
import type { CrowdMode } from '../common/crowd';
import type { XZ } from '../common/occupancy';
import { PARIS, UP, frameAt, parisMaterial, type ParisKit } from './kit';

/** Implantation (m, monde). Exportée pour les passants, l'occupation du sol et les tests. */
export const LOUVRE = {
  /** Grande pyramide : centre, côté, hauteur. */
  pyramid: { x: 84.7, z: 216, w: 35, h: 21.5 },
  /** Petites pyramides. */
  small: [
    { x: 114.5, z: 227.5 },
    { x: 55, z: 227.5 },
    { x: 127, z: 213 },
  ],
  smallW: 9,
  smallH: 5.6,
  /** Cour pavée : x0, z0, x1, z1. Reste hors des murs : `bankDrape` relève tout sommet posé sur la chaussée. */
  court: [40, 176, 160, 233.5],
  /** Passage des guichets (axe de la route) : centre et longueur le long de x. */
  guichets: { len: 30 },
} as const;

/** Visiteurs placés à la main : x, z, cap, attitude. */
export const LOUVRE_VISITORS: ReadonlyArray<readonly [number, number, number, CrowdMode]> = [
  [84.2, 236.6, Math.PI, 'idle'], [85.4, 237.7, Math.PI, 'idle'], [84, 238.9, 2.9, 'idle'], [86.2, 239.6, -2.6, 'idle'], [82.8, 240.2, 2.4, 'idle'],
  [105.6, 234.4, 0.5, 'cheer'], [106.7, 233.6, 0.4, 'idle'], [103.6, 236.2, 2.6, 'idle'],
  [121.6, 229.6, 0.3, 'idle'], [122.6, 230.3, -0.2, 'cheer'], [133.6, 226, 0.6, 'idle'], [134.8, 225.2, -0.8, 'idle'],
  [64.6, 235.2, 0.2, 'cheer'], [65.7, 235.6, -0.3, 'idle'], [63, 236, 1.4, 'idle'], [48.4, 231, 0.9, 'idle'],
];

const STONE = '#efe5cf';
const LIGHT = '#fbf5e6';
const SHADE = 'rgba(112,92,60,0.42)';
const SOFT = 'rgba(112,92,60,0.2)';
const GLASS = '#3a4753';
const WHITE = 0xffffff;
const C_STONE = 0xefe5cf;
const C_LIGHT = 0xfbf5e6;
const C_SHADE = 0xcdbf9f;
const C_SLATE = 0x66768a;
const C_LEAD = 0x465262;
const C_GOLD = 0xd9b545;

// ---------------------------------------------------------------------------
// Atlas du palais
// ---------------------------------------------------------------------------

/** Niveaux des ailes (m). */
const ARCADE = 7.6;
const CORNICE = 18.6;
/** Niveaux des pavillons. */
const PAV_H = 25;

function pilaster(p: FacadeBrush, cx: number, y0: number, y1: number, w = 0.7): void {
  p.rect(cx - w / 2 + 0.1, y0, cx + w / 2 + 0.22, y1, SHADE);
  p.rect(cx - w / 2, y0, cx + w / 2, y1, LIGHT);
  p.rect(cx + w * 0.12, y0, cx + w * 0.22, y1, SOFT);
  p.rect(cx - w / 2 - 0.14, y0, cx + w / 2 + 0.14, y0 + 0.4, LIGHT);
  p.rect(cx - w / 2 - 0.18, y1 - 0.6, cx + w / 2 + 0.18, y1, LIGHT);
  p.rect(cx - w / 2 - 0.1, y1 - 0.72, cx + w / 2 + 0.1, y1 - 0.6, SHADE);
}

function band(p: FacadeBrush, y0: number, y1: number): void {
  p.rect(0, y0 - 0.22, p.mw, y0, SHADE);
  p.rect(0, y0, p.mw, y1, LIGHT);
  p.rect(0, (y0 + y1) / 2, p.mw, (y0 + y1) / 2 + 0.07, SOFT);
}

/** Haute fenêtre de l'étage noble, à fronton triangulaire ou cintré. */
function nobleWindow(p: FacadeBrush, cx: number, y: number, w: number, h: number, round: boolean): void {
  p.rect(cx - w / 2 - 0.32, y - 0.35, cx + w / 2 + 0.44, y + h + 0.3, SHADE);
  p.window(cx, y, w, h, LIGHT, GLASS);
  p.rect(cx - w / 2 - 0.42, y + h + 0.16, cx + w / 2 + 0.42, y + h + 0.42, LIGHT);
  const g = p.g;
  g.fillStyle = LIGHT;
  g.beginPath();
  if (round) g.ellipse(p.X(cx), p.Y(y + h + 0.42), p.X(w / 2 + 0.42) - p.X(0), p.Y(0) - p.Y(0.85), 0, Math.PI, 0);
  else {
    g.moveTo(p.X(cx - w / 2 - 0.42), p.Y(y + h + 0.42));
    g.lineTo(p.X(cx), p.Y(y + h + 1.3));
    g.lineTo(p.X(cx + w / 2 + 0.42), p.Y(y + h + 0.42));
  }
  g.fill();
  p.rect(cx - 0.45, y + h + 0.48, cx + 0.45, y + h + 0.74, SOFT);
}

/** Galerie du rez-de-chaussée : 10 m × 7,6 m, deux arcades entre colonnes. */
function arcade(p: FacadeBrush): void {
  p.rect(0, 0, 10, ARCADE, STONE);
  for (let y = 0.8; y < 5.4; y += 0.7) p.rect(0, y, 10, y + 0.06, SOFT);
  for (let i = 0; i < 2; i++) {
    const cx = 2.5 + i * 5;
    p.arch(cx - 1.75, 0, cx + 1.75, 5.75, LIGHT);
    p.arch(cx - 1.45, 0, cx + 1.45, 5.4, '#6d6656');
    p.arch(cx - 1.2, 0, cx + 1.45, 5.2, '#444a50');
    p.rect(cx - 0.8, 0.9, cx + 1.05, 3.6, '#36424d'); // baie au fond de la galerie
    p.rect(cx + 0.08, 0.9, cx + 0.17, 3.6, '#a59b82');
    p.rect(cx - 0.3, 5.3, cx + 0.3, 6.1, LIGHT); // clé
  }
  for (const x of [0, 5, 10]) pilaster(p, x, 0, 6.2, 0.9);
  band(p, 6.2, 7);
  p.rect(0, 7, 10, ARCADE, '#e0d4b8');
  p.rect(0, 7.35, 10, ARCADE, LIGHT);
}

/** Étage noble et attique : 10 m × 11 m, deux travées. */
function noble(p: FacadeBrush): void {
  p.rect(0, 0, 10, 11, STONE);
  p.rect(0, 0, 10, 0.5, LIGHT);
  for (let i = 0; i < 2; i++) {
    const cx = 2.5 + i * 5;
    nobleWindow(p, cx, 1.1, 1.75, 3.9, i === 1);
    p.window(cx, 8, 1.5, 1.6, LIGHT, GLASS);
    for (const s of [-1, 1]) p.rect(cx + s * 1.5 - 0.22, 7.9, cx + s * 1.5 + 0.22, 9.7, SOFT);
  }
  for (const x of [0, 5, 10]) {
    pilaster(p, x, 0.5, 6.6, 0.75);
    pilaster(p, x, 7.5, 10.2, 0.6);
  }
  band(p, 6.7, 7.4);
  band(p, 10.2, 11);
}

/** Balustrade : 10 m × 1,2 m. */
function balustrade(p: FacadeBrush): void {
  p.rect(0, 0, p.mw, p.mh, '#8f8468');
  for (let x = 0.1; x < p.mw; x += 0.5) p.rect(x, 0.15, x + 0.27, 1, LIGHT);
  p.rect(0, 0, p.mw, 0.22, LIGHT);
  p.rect(0, 0.95, p.mw, p.mh, LIGHT);
  for (const x of [0, 5, 10]) p.rect(x - 0.4, 0, x + 0.4, p.mh, LIGHT);
}

/** Façade de pavillon : 18 m × 25 m, trois travées sur trois niveaux, grande baie centrale. */
function pavilion(p: FacadeBrush): void {
  p.rect(0, 0, 18, PAV_H, STONE);
  for (let y = 0.8; y < 6; y += 0.7) p.rect(0, y, 18, y + 0.06, SOFT);
  // rez-de-chaussée : portail et deux arcades
  for (const [cx, w, h] of [[3.6, 1.3, 5.1], [9, 1.9, 6.1], [14.4, 1.3, 5.1]] as const) {
    p.arch(cx - w - 0.35, 0, cx + w + 0.35, h + 0.35, LIGHT);
    p.arch(cx - w, 0, cx + w, h, '#444a50');
    p.arch(cx - w + 0.35, 0, cx + w - 0.2, h - 0.4, '#343e48');
  }
  // étage noble
  nobleWindow(p, 3.6, 9, 1.9, 4, false);
  nobleWindow(p, 14.4, 9, 1.9, 4, false);
  p.arch(6.9, 8.4, 11.1, 14.6, LIGHT);
  p.arch(7.4, 8.4, 10.6, 14.1, GLASS);
  p.arch(7.4, 11.4, 10.6, 14.1, 'rgba(150,175,195,0.3)');
  for (const x of [8.4, 9.5]) p.rect(x, 8.4, x + 0.12, 13.8, LIGHT);
  p.rect(7.4, 11.3, 10.6, 11.45, LIGHT);
  // second étage : fenêtres et médaillons
  for (const cx of [3.6, 9, 14.4]) nobleWindow(p, cx, 17.6, cx === 9 ? 2.4 : 1.8, 3.3, cx === 9);
  for (const x of [0.5, 1.45, 5.75, 6.55, 11.45, 12.25, 16.55, 17.5]) {
    pilaster(p, x, 0, 6.7, 0.62);
    pilaster(p, x, 8.3, 15.3, 0.6);
    pilaster(p, x, 17.1, 23.3, 0.56);
  }
  band(p, 6.8, ARCADE + 0.6);
  band(p, 15.4, 17);
  band(p, 23.4, PAV_H);
  for (let x = 0.4; x < 18; x += 0.9) p.rect(x, 24.1, x + 0.45, 24.5, SOFT);
}

/** Fronton sculpté (triangle inscrit dans la cellule) : figures en relief autour d'un médaillon. */
function pediment(p: FacadeBrush): void {
  const { mw, mh } = p;
  p.rect(0, 0, mw, mh, LIGHT);
  const g = p.g;
  g.fillStyle = '#cbbd9c';
  g.beginPath();
  g.moveTo(p.X(mw * 0.1), p.Y(mh * 0.1));
  g.lineTo(p.X(mw * 0.5), p.Y(mh * 0.84));
  g.lineTo(p.X(mw * 0.9), p.Y(mh * 0.1));
  g.fill();
  const blob = (x: number, y: number, rx: number, ry: number, c: string): void => {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(p.X(x), p.Y(y), rx * (p.X(1) - p.X(0)), ry * (p.Y(0) - p.Y(1)), 0, 0, Math.PI * 2);
    g.fill();
  };
  for (const s of [-1, 1])
    for (let k = 0; k < 4; k++) {
      const x = mw / 2 + s * (1.5 + k * 1.15);
      const h = mh * (0.42 - k * 0.085);
      blob(x + 0.12, mh * 0.1 + h / 2, 0.5, h / 2, 'rgba(96,78,48,0.6)');
      blob(x, mh * 0.1 + h / 2, 0.45, h / 2, LIGHT);
      blob(x, mh * 0.12 + h, 0.24, 0.26, LIGHT);
    }
  blob(mw / 2 + 0.1, mh * 0.38, 1, 1.05, 'rgba(96,78,48,0.6)');
  blob(mw / 2, mh * 0.38, 0.9, 0.95, LIGHT);
  blob(mw / 2, mh * 0.38, 0.55, 0.6, '#d9b545');
}

/** Ardoises : rangs horizontaux décalés. */
function slate(p: FacadeBrush, dormers: boolean): void {
  const rand = mulberry32(17);
  p.rect(0, 0, p.mw, p.mh, '#ffffff');
  let r = 0;
  for (let y = 0; y < p.mh; y += 0.5, r++)
    for (let x = -(r % 2) * 0.35; x < p.mw; x += 0.7) {
      const v = 205 + Math.floor(rand() * 50);
      p.rect(x, y, x + 0.66, y + 0.44, `rgb(${v - 6},${v - 2},${v})`);
    }
  p.rect(0, 0, p.mw, 0.3, 'rgba(20,28,40,0.35)');
  if (!dormers) return;
  for (let i = 0; i < 2; i++) {
    const cx = 2.5 + i * 5;
    // lucarne de pierre à fronton cintré
    p.rect(cx - 1.05, 0.2, cx + 1.3, 3.9, 'rgba(20,28,40,0.35)');
    p.arch(cx - 1.15, 0.2, cx + 1.15, 4.5, '#f7eed9');
    p.arch(cx - 0.65, 0.7, cx + 0.65, 3.6, '#36424d');
    p.rect(cx - 0.05, 0.7, cx + 0.05, 3.5, '#f7eed9');
    p.rect(cx - 1.35, 3.1, cx + 1.35, 3.35, '#fffaf0');
  }
}

/** Cadran du pavillon de l'Horloge (10 h 10). */
function clock(p: FacadeBrush): void {
  const g = p.g;
  p.rect(0, 0, 4, 4, LIGHT);
  const disc = (r: number, c: string): void => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(p.X(2), p.Y(2), r * (p.X(1) - p.X(0)), 0, Math.PI * 2);
    g.fill();
  };
  disc(1.9, '#b8923a');
  disc(1.66, '#24406e');
  disc(1.2, '#fdf9ee');
  const ray = (a: number, r0: number, r1: number, w: number, c: string): void => {
    g.strokeStyle = c;
    g.lineWidth = w * (p.X(1) - p.X(0));
    g.beginPath();
    g.moveTo(p.X(2 + Math.sin(a) * r0), p.Y(2 + Math.cos(a) * r0));
    g.lineTo(p.X(2 + Math.sin(a) * r1), p.Y(2 + Math.cos(a) * r1));
    g.stroke();
  };
  for (let k = 0; k < 12; k++) ray((k * Math.PI) / 6, 1.28, 1.58, k % 3 ? 0.1 : 0.2, '#f1d98a');
  ray(Math.PI / 3, -0.2, 1.35, 0.15, '#1c2230');
  ray(-Math.PI / 3 + 0.09, -0.2, 0.9, 0.2, '#1c2230');
}

/** Lucarne monumentale des dômes : œil-de-bœuf dans un cadre à volutes. */
function oculus(p: FacadeBrush): void {
  p.rect(0, 0, 4, 5, LIGHT);
  p.rect(0.3, 0.2, 0.75, 4, SOFT);
  p.rect(3.25, 0.2, 3.7, 4, SOFT);
  const g = p.g;
  for (const [r, c] of [[1.25, '#b9a980'], [1.1, LIGHT], [0.82, GLASS]] as const) {
    g.fillStyle = c;
    g.beginPath();
    g.arc(p.X(2), p.Y(2.5), r * (p.X(1) - p.X(0)), 0, Math.PI * 2);
    g.fill();
  }
  p.rect(1.95, 1.7, 2.05, 3.3, LIGHT);
  p.rect(1.2, 2.45, 2.8, 2.55, LIGHT);
  p.rect(0, 4.1, 4, 4.3, SHADE);
}

export const LOUVRE_CELLS: Record<string, AtlasCell> = {
  pavilion: { w: 432, h: 600, mw: 18, mh: PAV_H, paint: pavilion },
  noble: { w: 280, h: 308, mw: 10, mh: 11, paint: noble },
  arcade: { w: 280, h: 213, mw: 10, mh: ARCADE, paint: arcade },
  roof: { w: 280, h: 168, mw: 10, mh: 6, paint: (p) => slate(p, true) },
  slate: { w: 256, h: 192, mw: 12, mh: 9, paint: (p) => slate(p, false) },
  pediment: { w: 256, h: 96, mw: 12, mh: 4.5, paint: pediment },
  balustrade: { w: 280, h: 34, mw: 10, mh: 1.2, paint: balustrade },
  clock: { w: 144, h: 144, mw: 4, mh: 4, paint: clock },
  oculus: { w: 112, h: 140, mw: 4, mh: 5, paint: oculus },
};

// ---------------------------------------------------------------------------
// Palais
// ---------------------------------------------------------------------------

type P3 = [number, number, number];

/** Repère d'une façade : origine au sol, `n` = normale sortante ; l croît vers la droite, vu de face. */
class Front {
  readonly rx: number;
  readonly rz: number;
  constructor(readonly x: number, readonly y: number, readonly z: number, readonly nx: number, readonly nz: number) {
    this.rx = nz;
    this.rz = -nx;
  }
  at(l: number, y: number, d: number): P3 {
    return [this.x + this.rx * l + this.nx * d, this.y + y, this.z + this.rz * l + this.nz * d];
  }
  xz(l: number, d: number): XZ {
    return [this.x + this.rx * l + this.nx * d, this.z + this.rz * l + this.nz * d];
  }
}

interface PavilionOptions {
  w: number;
  d: number;
  /** Hauteur du dôme. */
  dome?: number;
  clock?: boolean;
  /** Fronton et colonnes aussi sur la façade arrière, sur le flanc droit. */
  both?: boolean;
  right?: boolean;
}

class Palace {
  constructor(
    readonly b: CityBlocks,
    private readonly atlas: FacadeAtlas,
  ) {}

  /** Boîte vue de l'extérieur : avant, flancs, dessus ; dessous en option (corniches vues d'en bas). */
  box(f: Front, l0: number, l1: number, y0: number, y1: number, d0: number, d1: number, color: number, o: { ends?: boolean; under?: boolean; top?: boolean; back?: boolean } = {}): void {
    const b = this.b;
    const q = (a: P3, c: P3, d: P3, e: P3, col = color): void => b.quad([a, c, d, e], 'white', col);
    q(f.at(l0, y0, d1), f.at(l1, y0, d1), f.at(l1, y1, d1), f.at(l0, y1, d1));
    if (o.back) q(f.at(l1, y0, d0), f.at(l0, y0, d0), f.at(l0, y1, d0), f.at(l1, y1, d0));
    if (o.top !== false) q(f.at(l0, y1, d1), f.at(l1, y1, d1), f.at(l1, y1, d0), f.at(l0, y1, d0));
    if (o.under) q(f.at(l0, y0, d0), f.at(l1, y0, d0), f.at(l1, y0, d1), f.at(l0, y0, d1), C_SHADE);
    if (o.ends !== false) {
      q(f.at(l1, y0, d1), f.at(l1, y0, d0), f.at(l1, y1, d0), f.at(l1, y1, d1));
      q(f.at(l0, y0, d0), f.at(l0, y0, d1), f.at(l0, y1, d1), f.at(l0, y1, d0));
    }
  }

  /** Rangée de panneaux d'atlas sur un plan de façade. */
  row(f: Front, l0: number, l1: number, y0: number, y1: number, d: number, cell: string, bay: number, color = WHITE, d1 = d): void {
    const n = Math.max(1, Math.round((l1 - l0) / bay));
    for (let k = 0; k < n; k++) {
      const a = l0 + ((l1 - l0) * k) / n;
      const c = l0 + ((l1 - l0) * (k + 1)) / n;
      this.b.quad([f.at(a, y0, d), f.at(c, y0, d), f.at(c, y1, d1), f.at(a, y1, d1)], cell, color);
    }
  }

  /** Statue de pierre sur son dé : robe évasée, épaules, tête (≈ 2,6 m). */
  statue(f: Front, l: number, y: number, d: number, s = 1): void {
    const b = this.b;
    this.box(f, l - 0.45 * s, l + 0.45 * s, y, y + 0.5 * s, d - 0.45 * s, d + 0.45 * s, C_LIGHT, { top: false });
    const ring = (yy: number, r: number): P3[] => [f.at(l - r, yy, d + r), f.at(l + r, yy, d + r), f.at(l + r, yy, d - r), f.at(l - r, yy, d - r)];
    const lv = [ring(y + 0.5 * s, 0.38 * s), ring(y + 2 * s, 0.4 * s), ring(y + 2.25 * s, 0.17 * s)];
    for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) if (i !== 2) b.quad([lv[k][i], lv[k][(i + 1) % 4], lv[k + 1][(i + 1) % 4], lv[k + 1][i]], 'white', C_STONE);
    this.box(f, l - 0.2 * s, l + 0.2 * s, y + 2.2 * s, y + 2.7 * s, d - 0.2 * s, d + 0.2 * s, C_LIGHT);
  }

  /**
   * Aile : façade de l0 à l1, mur à d = 0, galerie d'arcades en avant (3 m) sous une terrasse à statues, étage noble,
   * attique, balustrade à statues, toit d'ardoise à lucarnes. `depth` : épaisseur du corps.
   */
  wing(f: Front, l0: number, l1: number, depth: number, statues = true): void {
    const G = 3;
    this.row(f, l0, l1, 0, ARCADE, G, 'arcade', 10);
    this.b.quad([f.at(l0, ARCADE, G), f.at(l1, ARCADE, G), f.at(l1, ARCADE, 0), f.at(l0, ARCADE, 0)], 'white', C_SHADE);
    for (const [l, s] of [[l0, -1], [l1, 1]] as const) {
      const [a, c] = s > 0 ? [G, 0] : [0, G];
      this.b.quad([f.at(l, 0, a), f.at(l, 0, c), f.at(l, ARCADE, c), f.at(l, ARCADE, a)], 'white', C_STONE);
    }
    this.box(f, l0, l1, ARCADE - 0.45, ARCADE, G, G + 0.35, C_LIGHT, { ends: false, under: true });
    this.row(f, l0, l1, ARCADE, CORNICE, 0, 'noble', 10);
    this.box(f, l0, l1, CORNICE - 0.5, CORNICE, 0, 0.8, C_LIGHT, { ends: false, under: true });
    this.row(f, l0, l1, CORNICE, CORNICE + 1.2, 0.4, 'balustrade', 10);
    const n = Math.max(1, Math.round((l1 - l0) / 10)) * 2;
    if (statues)
      for (let k = 0; k <= n; k++) {
        const l = l0 + ((l1 - l0) * k) / n;
        if (k > 0 && k < n) this.statue(f, l, ARCADE, G - 0.6, 1.15);
        if (k % 2) this.statue(f, l, CORNICE + 0.6, 0.35, 1.05);
      }
    // toit : pan de lucarnes sur la cour, pan arrière, terrasson
    const e = CORNICE + 0.4;
    this.row(f, l0, l1, e, e + 6, -0.3, 'roof', 10, C_SLATE, -3.4);
    this.b.quad([f.at(l0, e + 6, -3.4), f.at(l1, e + 6, -3.4), f.at(l1, e + 7, -depth / 2), f.at(l0, e + 7, -depth / 2)], 'white', C_LEAD);
    this.b.quad([f.at(l1, e, -depth), f.at(l0, e, -depth), f.at(l0, e + 7, -depth / 2), f.at(l1, e + 7, -depth / 2)], 'slate', C_SLATE);
    // arrière
    const back = new Front(...f.at(0, 0, -depth), -f.nx, -f.nz);
    this.row(back, -l1, -l0, 0, ARCADE, 0, 'arcade', 10);
    this.row(back, -l1, -l0, ARCADE, CORNICE + 0.4, 0, 'noble', 10);
    for (const u of [0.28, 0.72]) {
      const l = l0 + (l1 - l0) * u;
      this.box(f, l - 1.6, l + 1.6, e + 4, e + 9.4, -depth / 2 - 0.6, -depth / 2 + 0.6, 0xdccdb0, { back: true });
      this.box(f, l - 1.3, l + 1.3, e + 9.4, e + 10, -depth / 2 - 0.35, -depth / 2 + 0.35, 0xb0745a, { back: true });
    }
  }

  /** Dôme carré à la française : pans d'ardoise galbés, crête dorée. Base w × d centrée en (0, y, dc). */
  dome(f: Front, w: number, d: number, dc: number, y: number, h: number): void {
    // profil galbé : retrait (fraction de h) et hauteur
    const prof = [[0, 0], [0.035, 0.26], [0.11, 0.52], [0.24, 0.76], [0.42, 0.93], [0.52, 1]] as const;
    const ring = (k: number): P3[] => {
      const i = prof[k][0] * Math.min(h, Math.min(w, d) * 0.78);
      const a = w / 2 - i;
      const c = d / 2 - i;
      const yy = y + prof[k][1] * h;
      return [f.at(-a, yy, dc + c), f.at(a, yy, dc + c), f.at(a, yy, dc - c), f.at(-a, yy, dc - c)];
    };
    for (let k = 0; k + 1 < prof.length; k++) {
      const p = ring(k);
      const q = ring(k + 1);
      const sub = [0.02, Math.min(0.98, prof[k][1]), 0.98, Math.min(0.98, prof[k + 1][1])] as const;
      for (let i = 0; i < 4; i++) this.b.quad([p[i], p[(i + 1) % 4], q[(i + 1) % 4], q[i]], 'slate', k < 4 ? C_SLATE : C_LEAD, sub);
    }
    const i = 0.52 * Math.min(h, Math.min(w, d) * 0.78);
    const a = w / 2 - i + 0.25;
    const c = d / 2 - i + 0.25;
    this.box(f, -a, a, y + h - 0.1, y + h + 0.7, dc - c, dc + c, C_LEAD, { back: true });
    this.box(f, -a, a, y + h + 0.7, y + h + 0.95, dc - c, dc + c, C_GOLD, { back: true });
  }

  /** Pavillon : façade avant à d = 0, corps vers l'arrière. */
  pavilion(f: Front, o: PavilionOptions): void {
    const { w, d } = o;
    const b = this.b;
    const hw = w / 2;
    const H = PAV_H;
    const back = new Front(...f.at(0, 0, -d), -f.nx, -f.nz);
    const right = new Front(...f.at(hw, 0, -d / 2), f.rx, f.rz);
    const left = new Front(...f.at(-hw, 0, -d / 2), -f.rx, -f.rz);
    for (const [s, half] of [[f, hw], [back, hw], [right, d / 2], [left, d / 2]] as const) {
      this.row(s, -half, half, 0, H, 0, 'pavilion', 18);
      this.box(s, -half - 0.7, half + 0.7, H - 0.5, H + 0.3, 0, 0.7, C_LIGHT, { under: true, ends: false });
    }
    const face = (s: Front, hw: number): void => {
      for (const y of [ARCADE - 0.2, 16.4]) this.box(s, -hw - 0.3, hw + 0.3, y, y + 0.6, 0, 0.95, C_LIGHT, { under: true });
      // colonnes jumelées en relief, d'un entablement à l'autre
      for (const side of [-1, 1])
        for (const u of [0.36, 0.93])
          for (const [y0, y1] of [[0, ARCADE - 0.2], [ARCADE + 0.4, 16.4], [17, H - 0.5]] as const) {
            const c = side * u * hw;
            this.box(s, c - 0.42, c + 0.42, y0, y1, 0, 0.75, C_LIGHT, { top: false });
          }
      // fronton sculpté sur toute l'avancée centrale
      const pw = hw * 0.74;
      const ph = 4.6;
      const [u0, v0, u1, v1] = this.atlas.uv('pediment');
      const p0 = s.at(-pw, H + 0.3, 0.9);
      const p1 = s.at(pw, H + 0.3, 0.9);
      const top = s.at(0, H + 0.3 + ph, 0.9);
      b.tri(p0, p1, top, WHITE, [u0, v0, u1, v0, (u0 + u1) / 2, v1]);
      const topB = s.at(0, H + 0.3 + ph, -2.4);
      b.quad([p1, s.at(pw, H + 0.3, -2.4), topB, top], 'white', C_SHADE);
      b.quad([s.at(-pw, H + 0.3, -2.4), p0, top, topB], 'white', C_SHADE);
      for (const side of [-1, 1]) this.statue(s, side * (hw - 0.9), H + 0.3, 0, 1.35);
    };
    face(f, hw);
    if (o.both) face(back, hw);
    if (o.right) face(right, d / 2);
    const dh = o.dome ?? 13;
    this.dome(f, w - 0.6, d - 0.6, -d / 2, H + 0.3, dh);
    // lucarnes monumentales
    for (const s of [f, ...(o.both ? [back] : []), ...(o.right ? [right] : [])]) {
      const y = H + 4.2;
      b.quad([s.at(-2.1, y, -0.9), s.at(2.1, y, -0.9), s.at(2.1, y + 5.2, -0.9), s.at(-2.1, y + 5.2, -0.9)], 'oculus', WHITE);
      this.box(s, -2.5, 2.5, y + 5.2, y + 5.7, -4, -0.6, C_LIGHT, { under: true });
      for (const side of [-1, 1] as const) {
        const [a, c] = side > 0 ? [-0.9, -4.5] : [-4.5, -0.9];
        b.quad([s.at(side * 2.1, y, a), s.at(side * 2.1, y, c), s.at(side * 2.1, y + 5.2, c), s.at(side * 2.1, y + 5.2, a)], 'white', C_STONE);
      }
    }
    // souches de cheminées aux flancs du dôme
    for (const side of [-1, 1]) {
      const c = side * (hw - 1.1);
      this.box(f, c - 0.8, c + 0.8, H, H + dh * 0.7, -d / 2 - 1.7, -d / 2 + 1.7, 0xe4d7bb, { back: true });
      this.box(f, c - 1, c + 1, H + dh * 0.7, H + dh * 0.7 + 0.5, -d / 2 - 1.9, -d / 2 + 1.9, C_LIGHT, { back: true });
    }
    if (o.clock) {
      // cadran encadré, sous le fronton, puis lanternon au sommet
      b.quad([f.at(-2.6, 17.5, 1.1), f.at(2.6, 17.5, 1.1), f.at(2.6, 22.7, 1.1), f.at(-2.6, 22.7, 1.1)], 'clock', WHITE);
      for (const side of [-1, 1]) this.box(f, side * 3 - 0.4, side * 3 + 0.4, 17, 23.2, 0, 1.4, C_LIGHT);
      this.box(f, -3.4, 3.4, 22.7, 23.3, 0, 1.5, C_LIGHT, { under: true });
      const y = H + 0.3 + dh + 0.9;
      const c = new Front(...f.at(0, 0, -d / 2), f.nx, f.nz);
      for (const s of [c, new Front(c.x, c.y, c.z, -f.nx, -f.nz), new Front(c.x, c.y, c.z, f.rx, f.rz), new Front(c.x, c.y, c.z, -f.rx, -f.rz)]) {
        b.quad([s.at(-1.7, y, 1.7), s.at(1.7, y, 1.7), s.at(1.7, y + 4, 1.7), s.at(-1.7, y + 4, 1.7)], 'oculus', WHITE);
        b.quad([s.at(-2.1, y + 4, 2.1), s.at(2.1, y + 4, 2.1), s.at(1.3, y + 6, 1.3), s.at(-1.3, y + 6, 1.3)], 'slate', C_SLATE, [0, 0, 0.4, 0.3]);
        b.tri(s.at(-1.3, y + 6, 1.3), s.at(1.3, y + 6, 1.3), s.at(0, y + 8.6, 0), C_GOLD);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Verre des pyramides
// ---------------------------------------------------------------------------

/** Rangs de losanges d'une face de la grande pyramide. */
const ROWS = 18;
const SMALL_ROWS = 6;

/** Face de verre : reflets du ciel, losanges aux teintes légèrement différentes, meneaux clairs. Sans DOM : null. */
function glassTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const S = 512; // une seule face, répétée : 15 px par mètre
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  if (!g) return null;
  const rand = mulberry32(1989);
  const sky = g.createLinearGradient(0, 0, 0, S);
  sky.addColorStop(0, 'rgba(244,251,255,0.74)');
  sky.addColorStop(0.55, 'rgba(200,231,246,0.62)');
  sky.addColorStop(1, 'rgba(158,206,228,0.64)');
  g.fillStyle = sky;
  g.fillRect(0, 0, S, S);
  // point (rang r depuis la base, position i le long du rang) dans le triangle (0,0) (1,0) (½,1)
  const X = (i: number, r: number): number => ((i + r / 2) / ROWS) * S;
  const Y = (r: number): number => S - (r / ROWS) * S;
  // panneaux : chaque losange renvoie un peu plus ou un peu moins de ciel
  for (let r = -1; r < ROWS; r++)
    for (let i = 0; i <= ROWS - r; i++) {
      const v = rand();
      g.fillStyle = v > 0.86 ? 'rgba(255,255,255,0.4)' : v > 0.5 ? `rgba(255,255,255,${(v - 0.5) * 0.36})` : `rgba(60,122,160,${(0.5 - v) * 0.36})`;
      g.beginPath();
      g.moveTo(X(i, r), Y(r));
      g.lineTo(X(i, r + 1), Y(r + 1));
      g.lineTo(X(i - 1, r + 2), Y(r + 2));
      g.lineTo(X(i - 1, r + 1), Y(r + 1));
      g.fill();
    }
  // reflet léger en biais
  g.save();
  g.globalCompositeOperation = 'lighter';
  const sheen = g.createLinearGradient(S * 0.2, S * 0.75, S * 0.62, S);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.3)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sheen;
  g.fillRect(0, 0, S, S);
  g.restore();
  // meneaux : deux familles de parallèles aux arêtes, puis la base des triangles du pied
  const line = (w: number, c: string): void => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    for (let i = 0; i <= ROWS; i++) {
      g.moveTo(X(i, 0), Y(0));
      g.lineTo(X(i, ROWS - i), Y(ROWS - i));
      g.moveTo(X(i, 0), Y(0));
      g.lineTo(X(0, i), Y(i));
    }
    g.stroke();
  };
  line(3, 'rgba(84,112,130,0.85)');
  line(1.3, 'rgba(240,247,250,1)');
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

class Glass {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];

  add(x: number, y: number, z: number, w: number, h: number, rows: number): void {
    const a = w / 2;
    const k = rows / ROWS;
    const l = Math.hypot(a, h);
    for (const [nx, nz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const rx = nz;
      const rz = -nx;
      this.pos.push(x + nx * a - rx * a, y, z + nz * a - rz * a, x + nx * a + rx * a, y, z + nz * a + rz * a, x, y + h, z);
      this.uv.push(0.5 - k / 2, 1 - k, 0.5 + k / 2, 1 - k, 0.5, 1);
      for (let i = 0; i < 3; i++) this.nor.push((nx * h) / l, a / l, (nz * h) / l);
    }
  }

  build(): THREE.Mesh {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(this.pos.length).fill(1), 3));
    const map = glassTexture();
    const mat = parisMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    if (map) {
      // éclat propre du verre : la face à l'ombre reste claire
      mat.emissive.setHex(0xffffff);
      mat.emissiveMap = map;
      mat.emissiveIntensity = 0.22;
    } else mat.color.setHex(PARIS.glass);
    const m = new THREE.Mesh(geo, mat);
    m.name = 'louvreGlass';
    m.renderOrder = 1;
    return m;
  }
}

/** Socle, arêtes et sol intérieur d'une pyramide (lots communs). */
function pyramidFrame(kit: ParisKit, b: GeometryBatch, x: number, y: number, z: number, w: number, h: number, edge: number): void {
  const m = frameAt(x, y, z);
  const a = w / 2;
  const top = new THREE.Vector3(0, h, 0);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    kit.beam(b, m, new THREE.Vector3(sx * a, 0, sz * a), top, edge, 0xc9d6dd);
  }
  for (const s of [-1, 1]) {
    kit.put(b, m, kit.box, 0, 0.12, s * (a + 0.2), w + 1, 0.5, 0.5, 0x8d9096);
    kit.put(b, m, kit.box, s * (a + 0.2), 0.12, 0, 0.5, 0.5, w, 0x8d9096);
  }
}

// ---------------------------------------------------------------------------
// Assemblage
// ---------------------------------------------------------------------------

export interface LouvreContext {
  kit: ParisKit;
  props: GeometryBatch;
  ground: GeometryBatch;
  water: GeometryBatch;
  /** Niveau de la cour. */
  y: number;
  /** Axe des guichets sur la route (monde) et demi-ouverture. */
  gate: { x: number; z: number; halfSpan: number };
}

export interface LouvreResult {
  palace: THREE.Mesh;
  glass: THREE.Mesh;
  /** Emprises bâties (occupation du sol). */
  footprints: XZ[][];
  /** Le point est-il pris par une pyramide ou un bassin ? */
  blocked(x: number, z: number): boolean;
}

/** Bassins triangulaires : [côté (nx, nz), profondeur au centre]. Le côté route est plus étroit. */
const BASINS = [[1, 0, 12.5], [-1, 0, 12.5], [0, -1, 12.5], [0, 1, 4.6]] as const;

export function buildLouvre(c: LouvreContext): LouvreResult {
  const { kit, props, ground, water, y } = c;
  const L = LOUVRE;
  const atlas = parisAtlas();
  const blocks = new CityBlocks(atlas, mulberry32(1793));
  const palace = new Palace(blocks, atlas);
  const footprints: XZ[][] = [];
  const foot = (x0: number, z0: number, x1: number, z1: number): void => {
    footprints.push([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
  };

  // --- Cour : dalle pavée claire
  const [cx0, cz0, cx1, cz1] = L.court;
  const v = (x: number, yy: number, z: number): THREE.Vector3 => new THREE.Vector3(x, yy, z);
  ground.quad(v(cx0, y - 0.04, cz0), v(cx1, y - 0.04, cz0), v(cx1, y - 0.04, cz1), v(cx0, y - 0.04, cz1), new THREE.Color(PARIS.paveCour), UP);

  // --- Palais : aile nord (façade au sud), ailes est et ouest en retour
  const P = L.pyramid;
  const north = new Front(P.x, y, 179, 0, 1);
  palace.wing(north, -40, -11.5, 11);
  palace.wing(north, 11.5, 62, 11);
  palace.pavilion(new Front(P.x, y, 184.5, 0, 1), { w: 23, d: 17, dome: 15, clock: true });
  palace.pavilion(new Front(36, y, 185, 0, 1), { w: 18, d: 17 });
  palace.pavilion(new Front(156, y, 185, 0, 1), { w: 18, d: 17 });
  foot(24, 166, 168, 187);
  const west = new Front(39, y, 185, 1, 0);
  palace.wing(west, -(c.gate.z - c.gate.halfSpan - 13 - 185), 0, 13);
  foot(24, 185, 43, c.gate.z - c.gate.halfSpan);
  const east = new Front(153, y, 185, -1, 0);
  palace.wing(east, 0, 25, 11);
  palace.pavilion(new Front(149, y, 217, -1, 0), { w: 15, d: 16, right: true });
  foot(147, 185, 167, 226);

  gatehouse(kit, props, palace, c, foot);

  // --- Pyramides
  const glass = new Glass();
  glass.add(P.x, y, P.z, P.w, P.h, ROWS);
  pyramidFrame(kit, props, P.x, y, P.z, P.w, P.h, 0.24);
  for (const s of L.small) {
    glass.add(s.x, y, s.z, L.smallW, L.smallH, SMALL_ROWS);
    pyramidFrame(kit, props, s.x, y, s.z, L.smallW, L.smallH, 0.14);
  }
  // entrée, côté route : cadre d'acier et portes sombres
  {
    const m = frameAt(P.x, y, P.z + P.w / 2);
    kit.put(props, m, kit.box, 0, 1.6, -0.6, 4.6, 3.2, 1.6, 0x4a5a66);
    kit.put(props, m, kit.box, 0, 3.3, -0.4, 5.4, 0.3, 2.4, 0xc9d6dd);
    for (const s of [-1, 1]) kit.put(props, m, kit.box, s * 2.5, 1.6, 0.1, 0.3, 3.3, 1.3, 0xc9d6dd);
  }

  // --- Bassins : deux triangles par côté, séparés par une allée
  const a = P.w / 2 + 1.2;
  const I = new THREE.Matrix4();
  const wc = new THREE.Color(PARIS.water);
  const granite = new THREE.Color(0xa9abac);
  for (const [nx, nz, depth] of BASINS) {
    for (const s of [-1, 1]) {
      const at = (u: number, d: number, yy: number): THREE.Vector3 => v(P.x + nx * (a + d) + nz * s * u, y + yy, P.z + nz * (a + d) - nx * s * u);
      const u0 = nz > 0 ? 3.6 : 1.8;
      const tri = [at(u0, 0.4, 0), at(16.6, 0.4, 0), at(u0, depth, 0)];
      water.tri(tri[0].clone().setY(y + 0.34), tri[1].clone().setY(y + 0.34), tri[2].clone().setY(y + 0.34), wc, UP);
      // margelle de granit : face extérieure et dessus
      const mid = tri[0].clone().add(tri[1]).add(tri[2]).multiplyScalar(1 / 3);
      for (let i = 0; i < 3; i++) {
        const p = tri[i];
        const q = tri[(i + 1) % 3];
        const up = (t: THREE.Vector3, k: number): THREE.Vector3 => t.clone().addScaledVector(mid.clone().sub(t), k).setY(y + 0.5);
        const out = p.clone().add(q).multiplyScalar(0.5).sub(mid);
        props.quad(p.clone().setY(y - 0.1), q.clone().setY(y - 0.1), up(q, 0), up(p, 0), granite, out);
        props.quad(up(p, 0), up(q, 0), up(q, 0.13), up(p, 0.13), granite, UP);
      }
      const jets = depth > 6 ? [[0.22, 0.3], [0.5, 0.18], [0.2, 0.62]] : [[0.18, 0.4], [0.5, 0.25]];
      for (const [fu, fd] of jets) {
        const j = at(u0 + (16.6 - u0) * fu, 0.4 + (depth - 0.4) * fd, 0.3);
        const h = depth > 6 ? 3 : 2.4;
        kit.put(water, I, kit.cone4, j.x, j.y + h / 2, j.z, 0.3, h, 0.3, 0xf2fbff);
        kit.put(water, I, kit.cone4, j.x, j.y + 0.3, j.z, 0.7, 0.6, 0.7, 0xe2f3f8);
      }
    }
  }

  const blocked = (x: number, z: number): boolean => {
    const dx = Math.abs(x - P.x);
    const dz = z - P.z;
    if (dx < a + 0.6 && Math.abs(dz) < a + 0.6) return true;
    for (const s of L.small) if (Math.max(Math.abs(x - s.x), Math.abs(z - s.z)) < L.smallW / 2 + 0.9) return true;
    for (const [nx, nz, depth] of BASINS) {
      const d = nx ? nx * (x - P.x) - a : nz * dz - a;
      const u = nx ? Math.abs(dz) : dx;
      if (d > -1 && u < 17.4 && d < depth * (1 - u / 17.4) + 1.2) return true;
    }
    return false;
  };

  const palaceMesh = blocks.build('louvre');
  palaceMesh.receiveShadow = false;
  return { palace: palaceMesh, glass: glass.build(), footprints, blocked };
}

/**
 * Guichets : corps à arcades au-dessus de la route, grand arc surbaissé, deux pavillons à dôme de part et d'autre.
 * La route passe selon x ; rien sous 9,2 m entre les piles (mêmes gabarits que l'ancien passage).
 */
function gatehouse(kit: ParisKit, props: GeometryBatch, palace: Palace, c: LouvreContext, foot: (x0: number, z0: number, x1: number, z1: number) => void): void {
  const { gate, y } = c;
  const hs = gate.halfSpan;
  const len = LOUVRE.guichets.len;
  const m = frameAt(gate.x, y, gate.z);
  const I = 9.4;
  // piles et plafond du passage
  for (const s of [-1, 1]) {
    kit.put(props, m, kit.box, 0, 4.7, s * (hs + 0.6), len, 9.4, 1.2, PARIS.stone);
    for (let k = 0; k < 4; k++) {
      const x = -len / 2 + (len * (k + 0.5)) / 4;
      kit.put(props, m, kit.box, x, 2.6, s * (hs + 0.02), 3.6, 5.2, 0.12, 0x4b4f55);
      kit.put(props, m, kit.vault, x, 5.2, s * (hs + 0.02), 1.8, 1.8, 0.12, 0x4b4f55);
    }
  }
  kit.put(props, m, kit.box, 0, I - 0.1, 0, len, 0.4, 2 * hs + 0.4, PARIS.stoneShade);
  for (let k = 0; k < 4; k++) kit.put(props, m, kit.box, -len / 2 + (len * (k + 0.5)) / 4, I - 0.4, 0, 0.7, 0.4, 2 * hs, PARIS.stoneLight); // arcs doubleaux
  const b = palace.b;
  for (const s of [1, -1]) {
    const f = new Front(gate.x + (s * len) / 2, y, gate.z, s, 0);
    // arc surbaissé : écoinçons de pierre (naissance 5,6 m, clé 8,9 m)
    const n = 12;
    const arcY = (l: number): number => 5.6 + 3.3 * Math.sqrt(Math.max(0, 1 - (l / hs) ** 2));
    for (let k = 0; k < n; k++) {
      const a = -hs + (2 * hs * k) / n;
      const z = a + (2 * hs) / n;
      b.quad([f.at(a, arcY(a), 0), f.at(z, arcY(z), 0), f.at(z, I, 0), f.at(a, I, 0)], 'white', C_STONE);
      // archivolte en saillie
      b.quad([f.at(a, arcY(a), 0.3), f.at(z, arcY(z), 0.3), f.at(z, arcY(z) + 0.55, 0.3), f.at(a, arcY(a) + 0.55, 0.3)], 'white', C_LIGHT);
      b.quad([f.at(a, arcY(a), -1), f.at(z, arcY(z), -1), f.at(z, arcY(z), 0.3), f.at(a, arcY(a), 0.3)], 'white', C_SHADE);
    }
    palace.box(f, -0.8, 0.8, 7.9, I + 0.1, 0, 0.7, C_LIGHT, { under: true });
    const he = hs + 0.9; // raccord avec les pavillons
    palace.box(f, -he, he, I - 0.1, I + 0.5, 0, 0.7, C_LIGHT, { ends: false, under: true });
    palace.row(f, -he, he, I + 0.4, 20.4, 0, 'noble', 10);
    palace.box(f, -he, he, 19.9, 20.4, 0, 0.8, C_LIGHT, { ends: false, under: true });
    palace.row(f, -he, he, 20.4, 21.6, 0.4, 'balustrade', 10);
    for (let k = 0; k < 4; k++) palace.statue(f, -hs + 2 * hs * ((k + 0.5) / 4), 20.9, 0.35, 1.1);
    palace.row(f, -he, he, 20.8, 26.8, -0.3, 'roof', 10, C_SLATE, -3.4);
    b.quad([f.at(-he, 26.8, -3.4), f.at(he, 26.8, -3.4), f.at(he, 28, -len / 2), f.at(-he, 28, -len / 2)], 'white', C_LEAD);
  }
  for (const s of [-1, 1]) {
    const cz = gate.z + s * (hs + 7.3);
    palace.pavilion(new Front(gate.x + len / 2 + 1, y, cz, 1, 0), { w: 13, d: len + 2, dome: 12, both: true });
  }
  foot(gate.x - len / 2 - 3, gate.z - hs - 14, gate.x + len / 2 + 3, gate.z + hs + 14);
}
