/**
 * Venise — « la ville peinte » : crépis usés rouges, ocre et roses sur brique, fenêtres en accolade, polifore, balcons de
 * pierre d'Istrie, volets, portes d'eau, boutiques inventées, pignons, tuiles, enseignes, bannières de carnaval ; et les
 * silhouettes de la lagune à l'horizon. Enseignes et motifs : tous inventés. Outils : src/track/props/common/.
 */
import { mulberry32 } from '../../TrackBuilder';
import type { BlockStyle } from '../common/cityBlocks';
import { createFacadeAtlas, type AtlasCell, type FacadeAtlas, type FacadeBrush } from '../common/facadeAtlas';
import type { SkylineLayer } from '../common/skyline';

const ISTRIA = '#f6f0e2';
const SHADE = 'rgba(74,40,30,0.32)';
const GLASS = '#39424c';
const GLINT = 'rgba(158,206,214,0.42)';
const WARM = '#ffd38a';
const IRON = '#2a2b30';

/** Part de fenêtres allumées : multipliée le temps de peindre l'atlas du carnaval. */
let lamps = 1;

const cell = (mw: number, mh: number, k: number, paint: (p: FacadeBrush) => void): AtlasCell => ({ w: Math.round(mw * k), h: Math.round(mh * k), mw, mh, paint });

/** Crépi usé : taches, coulures, plaques tombées sur la brique, pied noirci par la marée. */
function plaster(p: FacadeBrush, base: string, seed: number, bare = 5): void {
  const { mw, mh } = p;
  const rand = mulberry32(seed);
  p.rect(0, 0, mw, mh, base);
  for (let k = 0; k < 30; k++) {
    const x = rand() * mw;
    const y = rand() * mh;
    p.rect(x, y, x + 0.5 + rand() * 2.4, y + 0.3 + rand() * 1.6, k % 2 ? 'rgba(255,244,220,0.13)' : 'rgba(110,40,24,0.08)');
  }
  for (let k = 0; k < 9; k++) {
    const x = rand() * mw;
    const y = mh * (0.3 + rand() * 0.6);
    p.rect(x, y - 1 - rand() * 2.4, x + 0.12 + rand() * 0.16, y, 'rgba(80,36,26,0.13)');
  }
  for (let k = 0; k < bare; k++) {
    const x = rand() * (mw - 1);
    const y = k < bare - 1 ? 0.5 + rand() * 2.2 : rand() * mh * 0.8;
    const w = 0.7 + rand() * 1.5;
    for (let r = 0; r < 3 + rand() * 4; r++) {
      const a = x + (rand() - 0.5) * 0.4;
      p.rect(a, y + r * 0.24, a + w * (0.7 + rand() * 0.4), y + r * 0.24 + 0.2, r % 2 ? '#b8654a' : '#a9573f');
    }
  }
  p.rect(0, 0, mw, 0.95, 'rgba(228,220,200,0.75)');
  p.rect(0, 0, mw, 0.4, 'rgba(70,92,70,0.5)');
  p.rect(0, 0.95, mw, 1.05, SHADE);
}

/** Tracé d'une baie en accolade (pointe effilée) : base y, naissance de l'arc aux deux tiers. */
function ogee(p: FacadeBrush, cx: number, y: number, w: number, h: number, fill: string): void {
  const { g } = p;
  const r = w / 2;
  const s = y + h - w * 0.95;
  g.beginPath();
  g.moveTo(p.X(cx - r), p.Y(y));
  g.lineTo(p.X(cx - r), p.Y(s));
  g.bezierCurveTo(p.X(cx - r), p.Y(s + w * 0.55), p.X(cx - r * 0.25), p.Y(s + w * 0.5), p.X(cx), p.Y(y + h));
  g.bezierCurveTo(p.X(cx + r * 0.25), p.Y(s + w * 0.5), p.X(cx + r), p.Y(s + w * 0.55), p.X(cx + r), p.Y(s));
  g.lineTo(p.X(cx + r), p.Y(y));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

function ogive(p: FacadeBrush, cx: number, y: number, w: number, h: number, lit = false): void {
  ogee(p, cx, y - 0.1, w + 0.42, h + 0.42, ISTRIA);
  ogee(p, cx, y, w, h, lit ? WARM : GLASS);
  p.rect(cx - w / 2, y + h * 0.25, cx + w / 2, y + h * 0.58, lit ? 'rgba(255,248,220,0.4)' : GLINT);
  p.rect(cx - 0.04, y, cx + 0.04, y + h * 0.8, ISTRIA);
  p.rect(cx - w / 2 - 0.26, y - 0.2, cx + w / 2 + 0.26, y - 0.02, ISTRIA);
}

function shutters(p: FacadeBrush, cx: number, y: number, w: number, h: number, tone: string, lit = false, shut = false): void {
  p.rect(cx - w / 2 - 0.13, y - 0.12, cx + w / 2 + 0.13, y + h + 0.14, ISTRIA);
  p.rect(cx - w / 2, y, cx + w / 2, y + h, lit ? WARM : GLASS);
  if (!shut) {
    p.rect(cx - w / 2, y + h * 0.45, cx + w / 2, y + h, lit ? 'rgba(255,248,220,0.35)' : GLINT);
    p.rect(cx - 0.04, y, cx + 0.04, y + h, ISTRIA);
    p.rect(cx - w / 2, y + h * 0.6, cx + w / 2, y + h * 0.6 + 0.07, ISTRIA);
  }
  for (const s of [-1, 1]) {
    const c = shut ? cx + (s * w) / 4 : cx + s * (w / 2 + 0.38);
    const r = shut ? w / 4 : 0.32;
    p.rect(c - r, y - 0.05, c + r, y + h + 0.05, tone);
    for (let k = 0.12; k < h; k += 0.24) p.rect(c - r + 0.06, y + k, c + r - 0.06, y + k + 0.08, 'rgba(0,0,0,0.2)');
    p.rect(c - r, y - 0.05, c - r + 0.06, y + h + 0.05, 'rgba(255,255,255,0.2)');
  }
  p.rect(cx - w / 2 - 0.22, y - 0.24, cx + w / 2 + 0.22, y - 0.1, ISTRIA);
}

/** Bac fleuri sous une fenêtre. */
function blooms(p: FacadeBrush, cx: number, y: number, w: number, tone: string): void {
  p.rect(cx - w / 2, y - 0.34, cx + w / 2, y - 0.06, '#a4553a');
  p.rect(cx - w / 2 - 0.05, y - 0.12, cx + w / 2 + 0.05, y + 0.14, '#4f7f42');
  for (let x = cx - w / 2; x < cx + w / 2 - 0.1; x += 0.27) p.rect(x, y - 0.02, x + 0.17, y + 0.22, tone);
}

/** Balcon peint : dalle, colonnettes, main courante. */
function balustrade(p: FacadeBrush, a: number, b: number, y: number): void {
  p.rect(a, y - 0.22, b, y, ISTRIA);
  p.rect(a, y - 0.4, b, y - 0.22, SHADE);
  p.rect(a, y, b, y + 0.75, 'rgba(60,36,34,0.55)');
  for (let x = a + 0.05; x < b - 0.08; x += 0.29) p.rect(x, y, x + 0.15, y + 0.72, ISTRIA);
  p.rect(a - 0.06, y + 0.72, b + 0.06, y + 0.9, ISTRIA);
}

/** Porte d'eau : arc brisé, grille, marches vertes de mousse. */
function watergate(p: FacadeBrush, cx: number, w: number, h: number, tone: string): void {
  ogee(p, cx, 0, w + 0.7, h + 0.55, ISTRIA);
  ogee(p, cx, 0.12, w, h, tone);
  p.rect(cx - w / 2, 0, cx + w / 2, 0.34, '#7d8c6c');
  p.rect(cx - w / 2, 0.34, cx + w / 2, 0.6, '#a9ab94');
  for (let x = cx - w / 2 + 0.2; x < cx + w / 2; x += 0.34) p.rect(x, 0.6, x + 0.08, h * 0.68, 'rgba(236,222,190,0.55)');
  p.rect(cx - w / 2, h * 0.4, cx + w / 2, h * 0.4 + 0.08, 'rgba(236,222,190,0.55)');
}

type Shop = readonly [string, string, 'masques' | 'verre' | 'pain' | 'livres' | 'glaces' | 'vin'];
const GOODS: Record<Shop[2], ReadonlyArray<string>> = {
  masques: ['#ffffff', '#e3b23c', '#c0392b', '#ffffff', '#2f6fa8', '#7a4a9a'],
  verre: ['#29b6f6', '#ff5a8a', '#ffd740', '#69d8a8', '#b060e0', '#ff7a4a'],
  pain: ['#d99a4e', '#e8b86a', '#c8803a', '#f2d9a0'],
  livres: ['#a8443c', '#2f6f8c', '#e8c05a', '#4f7f52', '#6a4a7a'],
  glaces: ['#f7c6d9', '#9fdc9a', '#fff1c9', '#d98a5a', '#b0d8f0'],
  vin: ['#6a1f34', '#8a2a44', '#c89a4a', '#3f5f42'],
};

function shop(p: FacadeBrush, a: number, b: number, h: number, [color, name, kind]: Shop, seed: number): void {
  const rand = mulberry32(seed + 900);
  p.rect(a, 0, b, h, color);
  p.rect(a, h - 0.02, b, h + 0.18, ISTRIA);
  p.rect(a + 0.1, h - 0.95, b - 0.1, h - 0.1, 'rgba(0,0,0,0.28)');
  p.text(name, (a + b) / 2, h - 0.52, 0.7, b - a - 0.4, '#fff3cf', 'bold', 'Georgia, serif');
  const d = b - 1.35;
  p.rect(a + 0.2, 0.55, d - 0.16, h - 1.08, WARM);
  p.rect(a + 0.2, 0.55, d - 0.16, 1.02, '#7a5236');
  p.rect(a + 0.2, 1.72, d - 0.16, 1.79, '#a87c50');
  const { g } = p;
  for (const y of [1.02, 1.79])
    for (let x = a + 0.36; x < d - 0.5; x += 0.52) {
      g.fillStyle = GOODS[kind][Math.floor(rand() * GOODS[kind].length)];
      if (kind === 'masques') {
        g.beginPath();
        g.ellipse(p.X(x + 0.2), p.Y(y + 0.3), 0.2 * (p.X(1) - p.X(0)), 0.27 * (p.X(1) - p.X(0)), 0, 0, Math.PI * 2);
        g.fill();
        p.rect(x + 0.06, y + 0.32, x + 0.16, y + 0.4, IRON);
        p.rect(x + 0.24, y + 0.32, x + 0.34, y + 0.4, IRON);
      } else p.rect(x, y, x + 0.3 + rand() * 0.12, y + 0.28 + rand() * 0.3, g.fillStyle as string);
    }
  p.rect(d, 0.08, b - 0.2, h - 1.08, '#4a3a34');
  p.rect(d + 0.12, 0.75, b - 0.32, h - 1.2, 'rgba(255,220,150,0.62)');
}

export const CASA = { w: 7.5, h: 13 } as const;

interface Casa {
  wall: string;
  tone: string;
  seed: number;
  /** Rez-de-chaussée : boutique, porte d'eau, ou porte et fenêtres. */
  base: Shop | 'eau' | 'porte';
  /** Étage noble : trois baies en accolade, deux avec balcon, ou volets. */
  noble: 'trifora' | 'bifora' | 'volets';
  bloom: string;
}

function casa(p: FacadeBrush, o: Casa): void {
  const { mw, mh } = p;
  const rand = mulberry32(o.seed * 17);
  plaster(p, o.wall, o.seed);
  if (o.base === 'eau') {
    watergate(p, 2.5, 2, 3, '#33292c');
    for (const y of [1.5]) shutters(p, 5.6, y, 0.95, 1.4, IRON);
  } else if (o.base === 'porte') {
    ogee(p, 2, 0, 1.75, 3.1, ISTRIA);
    ogee(p, 2, 0.1, 1.3, 2.75, o.tone);
    p.rect(1.96, 0.1, 2.04, 2.2, 'rgba(0,0,0,0.35)');
    for (const x of [4.35, 6.2]) shutters(p, x, 1.35, 0.8, 1.4, o.tone, rand() < 0.3);
  } else shop(p, 0.25, 7.25, 3.4, o.base, o.seed);
  p.rect(0, 3.72, mw, 3.9, ISTRIA);
  const row = (y: number, h: number): void => {
    for (const x of [1.35, 3.75, 6.15]) {
      const r = rand();
      shutters(p, x, y, 0.82, h, o.tone, r < 0.12 * lamps, r > 0.84);
      if (rand() < 0.3) blooms(p, x, y, 1.1, o.bloom);
    }
  };
  if (o.noble === 'volets') row(4.75, 1.65);
  else {
    const xs = o.noble === 'trifora' ? [2.55, 3.75, 4.95] : [2.9, 4.6];
    p.rect(xs[0] - 0.85, 4.35, xs[xs.length - 1] + 0.85, 7.25, 'rgba(250,242,224,0.55)');
    for (const x of xs) ogive(p, x, 4.75, 0.82, 2.1, rand() < 0.2 * lamps);
    if (o.noble === 'trifora') balustrade(p, 1.75, 5.75, 4.55);
    else balustrade(p, 2.1, 5.4, 4.55);
    if (o.noble === 'trifora') for (const x of [0.85, 6.65]) ogive(p, x, 4.85, 0.6, 1.7);
    else for (const x of [0.95, 6.55]) shutters(p, x, 4.95, 0.62, 1.5, o.tone);
  }
  p.rect(0, 7.45, mw, 7.55, 'rgba(250,242,224,0.6)');
  row(8.2, 1.45);
  for (const x of [1.35, 3.75, 6.15]) shutters(p, x, 10.85, 0.72, 0.9, o.tone, false, rand() > 0.7);
  p.rect(0, 12.35, mw, 12.5, SHADE);
  p.rect(0, 12.5, mw, mh, ISTRIA);
  for (let x = 0.08; x < mw; x += 0.44) p.rect(x, 12.52, x + 0.2, 12.76, SHADE);
  p.rect(0, 0, 0.07, mh, 'rgba(60,30,22,0.35)');
  p.rect(mw - 0.05, 0, mw, mh, 'rgba(255,244,220,0.25)');
}

export const PALAZZO = { w: 13, h: 16.5 } as const;

interface Palazzo {
  wall: string;
  seed: number;
  /** Style : gothique fleuri, Renaissance à arcs ronds et médaillons. */
  round?: boolean;
  disc: string;
  tone: string;
}

function palazzo(p: FacadeBrush, o: Palazzo): void {
  const { mw, mh } = p;
  const rand = mulberry32(o.seed * 31);
  plaster(p, o.wall, o.seed, 3);
  p.rect(0, 0.95, mw, 4.6, 'rgba(248,240,222,0.32)');
  for (let y = 1.6; y < 4.6; y += 0.7) p.rect(0, y, mw, y + 0.05, SHADE);
  watergate(p, 6.5, 2.6, 4, '#2f272b');
  for (const x of [1.5, 3.6, 9.4, 11.5]) {
    shutters(p, x, 1.7, 0.85, 1.5, IRON);
    for (let q = -0.3; q < 0.4; q += 0.2) p.rect(x + q, 1.7, x + q + 0.05, 3.2, '#c9bfa8');
  }
  const bay = (x: number, y: number, w: number, h: number): void => {
    const lit = rand() < 0.2 * lamps;
    if (!o.round) return ogive(p, x, y, w, h, lit);
    p.arch(x - w / 2 - 0.2, y - 0.1, x + w / 2 + 0.2, y + h + 0.24, ISTRIA);
    p.arch(x - w / 2, y, x + w / 2, y + h, lit ? WARM : GLASS);
    p.rect(x - w / 2, y + h * 0.25, x + w / 2, y + h * 0.6, lit ? 'rgba(255,248,220,0.4)' : GLINT);
    p.rect(x - 0.05, y, x + 0.05, y + h - 0.2, ISTRIA);
  };
  for (const y of [5.4, 10]) {
    p.rect(3.3, y - 0.5, 9.7, y + 3.55, '#f0e8d6');
    p.rect(3.3, y - 0.5, 3.42, y + 3.55, SHADE);
    for (let i = 0; i < 5; i++) bay(4.1 + i * 1.2, y, 0.86, 2.35);
    // quadrilobes au-dessus des colonnettes
    const { g } = p;
    for (let i = 0; i < 4; i++) {
      g.fillStyle = o.round ? o.disc : GLASS;
      g.beginPath();
      g.arc(p.X(4.7 + i * 1.2), p.Y(y + 2.75), 0.24 * (p.X(1) - p.X(0)), 0, Math.PI * 2);
      g.fill();
    }
    p.rect(3.3, y + 3.3, 9.7, y + 3.55, ISTRIA);
    balustrade(p, 3.2, 9.8, y - 0.3);
    for (const x of [1.45, 11.55]) {
      bay(x, y + 0.1, 0.95, 2.2);
      balustrade(p, x - 0.8, x + 0.8, y - 0.2);
    }
    for (const x of [2.65, 10.35]) {
      const g2 = p.g;
      g2.fillStyle = o.disc;
      g2.beginPath();
      g2.arc(p.X(x), p.Y(y + 2.5), 0.3 * (p.X(1) - p.X(0)), 0, Math.PI * 2);
      g2.fill();
    }
    p.rect(0, y + 3.95, mw, y + 4.1, ISTRIA);
  }
  for (const x of [1.45, 4.1, 6.5, 8.9, 11.55]) shutters(p, x, 14.5, 0.7, 0.8, o.tone);
  for (const x of [0, mw - 0.45]) for (let y = 0.95; y < 15.8; y += 0.62) p.rect(x, y, x + (Math.round(y / 0.62) % 2 ? 0.45 : 0.32) + (x ? 0.13 : 0), y + 0.54, ISTRIA);
  p.rect(0, 15.7, mw, 15.85, SHADE);
  p.rect(0, 15.85, mw, mh, ISTRIA);
  for (let x = 0.1; x < mw; x += 0.5) p.rect(x, 15.9, x + 0.24, 16.2, SHADE);
}

function gable(p: FacadeBrush, base: string, seed: number): void {
  const rand = mulberry32(seed);
  plaster(p, base, seed, 9);
  for (const y of [4.6, 8.4]) for (const x of [2.4, 6.4]) if (rand() < 0.75) shutters(p, x, y, 0.8, 1.4, '#4f7a62', false, rand() < 0.4);
  p.rect(4.2, 0, 4.9, 13, 'rgba(120,60,42,0.35)');
}

function tiles(p: FacadeBrush): void {
  const { mw, mh } = p;
  const rand = mulberry32(77);
  p.rect(0, 0, mw, mh, '#f2ded0');
  for (let y = 0; y < mh; y += 0.42)
    for (let x = 0; x < mw; x += 0.34) {
      const k = rand();
      p.rect(x, y, x + 0.34, y + 0.42, k < 0.2 ? '#dcb8a4' : k > 0.82 ? '#ffffff' : '#efd2c0');
      p.rect(x + 0.25, y, x + 0.34, y + 0.42, 'rgba(90,30,16,0.35)');
      p.rect(x, y, x + 0.34, y + 0.06, 'rgba(90,30,16,0.3)');
    }
}

const sign = (text: string, bg: string, fg: string): AtlasCell =>
  cell(6, 1, 32, (p) => {
    p.rect(0, 0, 6, 1, fg);
    p.rect(0.06, 0.06, 5.94, 0.94, bg);
    p.text(text, 3, 0.48, 0.68, 5.5, fg, 'bold', 'Georgia, serif');
  });

/** Bannière de carnaval : losanges d'Arlequin et masque blanc. */
function banner(p: FacadeBrush, colors: ReadonlyArray<string>): void {
  const { mw, mh, g } = p;
  p.rect(0, 0, mw, mh, colors[0]);
  for (let j = -1; j < 10; j++)
    for (let i = 0; i < 4; i++) {
      const x = i * 0.5 + (j % 2 ? 0.25 : 0);
      const y = j * 0.4;
      g.fillStyle = colors[1 + ((i + (j >> 1) + 8) % (colors.length - 1))];
      g.beginPath();
      g.moveTo(p.X(x), p.Y(y));
      g.lineTo(p.X(x + 0.25), p.Y(y + 0.4));
      g.lineTo(p.X(x), p.Y(y + 0.8));
      g.lineTo(p.X(x - 0.25), p.Y(y + 0.4));
      g.fill();
    }
  const k = p.X(1) - p.X(0);
  g.fillStyle = '#fffaf0';
  g.beginPath();
  g.ellipse(p.X(mw / 2), p.Y(2.3), 0.5 * k, 0.66 * k, 0, 0, Math.PI * 2);
  g.fill();
  for (const s of [-1, 1]) {
    g.fillStyle = IRON;
    g.beginPath();
    g.ellipse(p.X(mw / 2 + s * 0.2), p.Y(2.42), 0.13 * k, 0.08 * k, s * -0.3, 0, Math.PI * 2);
    g.fill();
  }
  p.rect(mw / 2 - 0.12, 1.9, mw / 2 + 0.12, 1.98, '#c8302c');
  p.rect(0, 0, mw, 0.12, '#e3b23c');
  p.rect(0, mh - 0.12, mw, mh, '#e3b23c');
}

const C = (o: Casa): AtlasCell => cell(CASA.w, CASA.h, 21, (p) => casa(p, o));
const P = (o: Palazzo): AtlasCell => cell(PALAZZO.w, PALAZZO.h, 18, (p) => palazzo(p, o));

const CELLS: Record<string, AtlasCell> = {
  casaMasques: C({ wall: '#c4553c', tone: '#3f6f58', seed: 1, base: ['#5a2440', 'MASCHERE DEL GATTO', 'masques'], noble: 'trifora', bloom: '#ffffff' }),
  casaVerre: C({ wall: '#e2a653', tone: '#3f7a5c', seed: 2, base: ['#1f5f78', 'VETRI SOFFIATI', 'verre'], noble: 'bifora', bloom: '#d8343a' }),
  casaBacaro: C({ wall: '#e4a08c', tone: '#5a4436', seed: 3, base: ['#6f2a26', 'BACARO DEL REMO', 'vin'], noble: 'volets', bloom: '#e0489a' }),
  casaPane: C({ wall: '#f0d4a4', tone: '#4f7f62', seed: 4, base: ['#8a5a2c', 'PANE E LAGUNA', 'pain'], noble: 'bifora', bloom: '#d8343a' }),
  casaLibri: C({ wall: '#cf7048', tone: '#2f5f5a', seed: 5, base: ['#2f5a46', 'LIBRI SALATI', 'livres'], noble: 'volets', bloom: '#f2c53d' }),
  casaGelato: C({ wall: '#eeb088', tone: '#4a7a70', seed: 6, base: ['#c0567a', 'GELATI A GONDOLA', 'glaces'], noble: 'trifora', bloom: '#ffffff' }),
  casaRouge: C({ wall: '#b84a38', tone: '#35614c', seed: 11, base: 'porte', noble: 'bifora', bloom: '#ffffff' }),
  casaOcre: C({ wall: '#dda04a', tone: '#47745a', seed: 12, base: 'porte', noble: 'trifora', bloom: '#d8343a' }),
  casaRose: C({ wall: '#e0968c', tone: '#5b7f6c', seed: 13, base: 'porte', noble: 'volets', bloom: '#ffffff' }),
  casaEauRose: C({ wall: '#dd8f80', tone: '#3f6f58', seed: 14, base: 'eau', noble: 'trifora', bloom: '#f2c53d' }),
  casaEauOcre: C({ wall: '#e6b060', tone: '#4a6f52', seed: 15, base: 'eau', noble: 'bifora', bloom: '#d8343a' }),
  casaEauBrique: C({ wall: '#b9583f', tone: '#e8dcc0', seed: 16, base: 'eau', noble: 'trifora', bloom: '#e0489a' }),
  casaEauCreme: C({ wall: '#ecd2ac', tone: '#7a4a34', seed: 17, base: 'eau', noble: 'volets', bloom: '#d8343a' }),
  palazzoRose: P({ wall: '#dc8c7c', seed: 21, disc: '#5f8f80', tone: '#3f6f58' }),
  palazzoBrique: P({ wall: '#b5523c', seed: 22, disc: '#e8dcc4', tone: '#e8dcc0' }),
  palazzoMarbre: P({ wall: '#ead9bc', seed: 23, round: true, disc: '#a8584a', tone: '#5a7f74' }),
  palazzoOcre: P({ wall: '#dfa04e', seed: 24, disc: '#8a3f34', tone: '#4a6f58' }),
  pignon: cell(8.5, 13, 16, (p) => gable(p, '#d98a62', 31)),
  tuiles: cell(6, 3, 26, tiles),
  ensMercato: sign('MERCATO DEL PESCE', '#1f5f78', '#fff1cc'),
  ensFrutta: sign('FRUTTA E VERDURA', '#3f6f3a', '#fff1cc'),
  ensFornace: sign('FORNACE DEL SOFFIO', '#7a2a1e', '#ffd98a'),
  ensGondole: sign('GONDOLE  GONDOLE', '#1c1b22', '#ffd98a'),
  ensFermata: sign('FERMATA LAGUNA', '#f2c53d', '#1c1b22'),
  ensCaffe: sign('CAFFÈ DEI PICCIONI', '#2f5a46', '#fff1cc'),
  arlequin1: cell(1.5, 4, 32, (p) => banner(p, ['#c8302c', '#2f6fa8', '#e3b23c', '#2f8f6a', '#c8302c'])),
  arlequin2: cell(1.5, 4, 32, (p) => banner(p, ['#5a2a6a', '#e3b23c', '#8a3f8f', '#2f8f9a', '#5a2a6a'])),
};

/** Enseignes de fête, seulement dans l'atlas du carnaval. */
const FESTA: Record<string, AtlasCell> = {
  ensCarnevale: sign('GRAN CARNEVALE', '#5a2a6a', '#ffd98a'),
  ensBallo: sign('BALLO IN MASCHERA', '#8a1f3a', '#ffd98a'),
  ensMaschere: sign('MASCHERE ALLEGRE', '#1f5f78', '#fff1cc'),
  ensFrittelle: sign('FRITTELLE CALDE', '#c8641e', '#fff6dc'),
};

/** `festa` : soir de carnaval, fenêtres allumées et enseignes de fête. */
export const veniseAtlas = (festa = false): FacadeAtlas => {
  if (!festa) return createFacadeAtlas(CELLS, 1536);
  lamps = 4;
  try {
    return createFacadeAtlas({ ...CELLS, ...FESTA }, 1536);
  } finally {
    lamps = 1;
  }
};

/** Teinte moyenne d'une façade (dos, pignons, reflets). */
export const WALLS: Readonly<Record<string, number>> = {
  casaMasques: 0xc4553c, casaVerre: 0xe2a653, casaBacaro: 0xe4a08c, casaPane: 0xf0d4a4, casaLibri: 0xcf7048, casaGelato: 0xeeb088,
  casaRouge: 0xb84a38, casaOcre: 0xdda04a, casaRose: 0xe0968c, casaEauRose: 0xdd8f80, casaEauOcre: 0xe6b060, casaEauBrique: 0xb9583f, casaEauCreme: 0xecd2ac,
  palazzoRose: 0xdc8c7c, palazzoBrique: 0xb5523c, palazzoMarbre: 0xead9bc, palazzoOcre: 0xdfa04e,
};

export interface TownStyle {
  facades: ReadonlyArray<string>;
  /** Largeur visée d'une maison, hauteurs, toit, profondeur (m). */
  bay: number;
  h: readonly [number, number];
  roof: number;
  depth: number;
}

export const STREET: TownStyle = { facades: ['casaMasques', 'casaVerre', 'casaBacaro', 'casaPane', 'casaLibri', 'casaGelato', 'casaRouge', 'casaOcre', 'casaRose'], bay: 7.6, h: [11.6, 14.6], roof: 1.8, depth: 9 };
export const QUIET: TownStyle = { facades: ['casaRouge', 'casaOcre', 'casaRose', 'casaBacaro', 'casaLibri', 'casaPane'], bay: 7.4, h: [11, 14.5], roof: 1.8, depth: 8.5 };
export const RIO: TownStyle = { facades: ['casaEauRose', 'casaEauOcre', 'casaEauBrique', 'casaEauCreme', 'casaEauRose', 'casaEauOcre', 'palazzoRose', 'casaEauBrique', 'casaEauCreme', 'palazzoOcre'], bay: 7.8, h: [11.5, 14.8], roof: 1.8, depth: 9 };
export const GRANDE: TownStyle = { facades: ['palazzoRose', 'palazzoMarbre', 'palazzoBrique', 'casaEauOcre', 'palazzoOcre', 'casaEauRose'], bay: 12.5, h: [15, 18], roof: 2, depth: 11 };

export const TILES = [0xc4654a, 0xb85a40, 0xd0745a, 0xbe5f48] as const;
export const TINTS = [0xffffff, 0xfff4e8, 0xffeae0, 0xf4ebe0, 0xfffaf0] as const;

export const BLOCK: BlockStyle = { facades: QUIET.facades, bay: 7.6, roof: 'mansard', roofCell: 'tuiles', roofColors: TILES, roofHeight: 1.7, tints: TINTS, chimneys: 2, chimneyColor: 0xd9a688 };

// ---------------------------------------------------------------------------
// Horizon : îles habitées de la lagune, campaniles, coupoles, pins ; terre ferme et collines pâles au loin
// ---------------------------------------------------------------------------

function island(g: CanvasRenderingContext2D, x0: number, w: number, h: number, rand: () => number): void {
  const walls = ['#dcae98', '#e4c0a0', '#d49a88', '#ead0b4', '#cf9480'];
  const roofs = ['#c88a76', '#bf7f6c', '#d09682'];
  const env = (x: number): number => Math.min(1, (x - x0) / 40, (x0 + w - x) / 40);
  // jardins et pins
  for (let k = 0; k < w / 26; k++) {
    const x = x0 + 14 + rand() * (w - 28);
    g.fillStyle = k % 2 ? '#93a98c' : '#86a084';
    g.beginPath();
    g.ellipse(x, h - 12 - rand() * 10, 9 + rand() * 9, 7 + rand() * 6, 0, 0, Math.PI * 2);
    g.fill();
  }
  for (let x = x0; x < x0 + w; ) {
    const bw = 9 + rand() * 17;
    const y = h - 9 - (8 + rand() * 20) * Math.max(0.25, env(x));
    g.fillStyle = walls[Math.floor(rand() * walls.length)];
    g.fillRect(x, y, bw + 1, h - y);
    g.fillStyle = roofs[Math.floor(rand() * roofs.length)];
    g.beginPath();
    g.moveTo(x - 1, y + 1);
    g.lineTo(x + 3, y - 4);
    g.lineTo(x + bw - 3, y - 4);
    g.lineTo(x + bw + 1, y + 1);
    g.fill();
    g.fillStyle = '#a98684';
    for (let yy = y + 4; yy < h - 7; yy += 7) for (let xx = x + 3; xx < x + bw - 2; xx += 5) g.fillRect(xx, yy, 2, 4);
    x += bw;
  }
  // quai clair et reflet
  g.fillStyle = '#f0e2d0';
  g.fillRect(x0 - 4, h - 7, w + 8, 3);
  g.fillStyle = '#b9b7aa';
  g.fillRect(x0 - 2, h - 4, w + 4, 4);
}

function tower(g: CanvasRenderingContext2D, x: number, h: number, top: number, wide: number, spire: boolean): void {
  g.fillStyle = '#c98a78';
  g.fillRect(x - wide / 2, h - top, wide, top - 6);
  g.fillStyle = '#f0dfce';
  g.fillRect(x - wide / 2 - 1, h - top - 7, wide + 2, 8);
  g.fillStyle = '#86707a';
  g.fillRect(x - wide / 4, h - top - 6, wide / 2, 6);
  g.fillStyle = spire ? '#93b5a6' : '#c08672';
  g.beginPath();
  g.moveTo(x - wide / 2 - 1, h - top - 7);
  g.lineTo(x, h - top - (spire ? 28 : 14));
  g.lineTo(x + wide / 2 + 1, h - top - 7);
  g.fill();
}

function cupola(g: CanvasRenderingContext2D, x: number, h: number, y: number, r: number): void {
  g.fillStyle = '#ead8c6';
  g.fillRect(x - r, h - y, r * 2, y - 6);
  g.fillStyle = '#b7bfc0';
  g.beginPath();
  g.ellipse(x, h - y, r, r * 1.15, 0, Math.PI, 0);
  g.fill();
  g.fillStyle = '#ead8c6';
  g.fillRect(x - 2, h - y - r * 1.15 - 6, 4, 7);
}

export const VENISE_SKYLINE: ReadonlyArray<SkylineLayer> = [
  {
    // terre ferme et collines, à peine plus denses que la brume
    radius: 900, y0: -2, y1: 66, repeat: 2,
    paint: (g, w, h) => {
      for (let x = 0; x < w; x += 2) {
        const a = (x / w) * Math.PI * 2;
        const y = 30 + 14 * Math.sin(a * 2 + 1) + 8 * Math.sin(a * 5) + 4 * Math.sin(a * 11 + 2);
        g.fillStyle = '#dcc3c0';
        g.fillRect(x, h - y, 2, y);
        g.fillStyle = '#d3b9b4';
        g.fillRect(x, h - y * 0.45, 2, y);
      }
    },
  },
  {
    radius: 560, y0: -1.5, y1: 50, repeat: 2,
    paint: (g, w, h, rand) => {
      for (const [x, n] of [[30, 470], [560, 330], [960, 520], [1540, 440]] as const) {
        island(g, x, n, h, rand);
        tower(g, x + n * 0.3, h, 66 + rand() * 16, 10, true);
        tower(g, x + n * 0.72, h, 46 + rand() * 12, 8, false);
        cupola(g, x + n * 0.52, h, 40, 13 + rand() * 5);
      }
      // bricole et voiles entre les îles
      g.fillStyle = '#b79a86';
      for (let x = 510; x < w; x += 60 + rand() * 90) g.fillRect(x, h - 12, 2, 12);
    },
  },
];
