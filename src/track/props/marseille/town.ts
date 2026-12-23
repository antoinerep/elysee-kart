/**
 * Marseille — « la ville de fond » : façades peintes par le code (maisons du Panier à volets, fresques inventées,
 * immeubles du quai à balcons filants, loges de pierre du quai du Port, villas, cabanons), pignons, tuiles, remparts,
 * enseignes inventées, styles de rangées et silhouettes de l'horizon (massifs calcaires). Outils : props/common/.
 */
import { mulberry32 } from '../../TrackBuilder';
import { createFacadeAtlas, type AtlasCell, type FacadeAtlas, type FacadeBrush } from '../common/facadeAtlas';
import type { SkylineLayer } from '../common/skyline';

const STONE = '#f4ead2';
const SHADE = 'rgba(110,84,56,0.42)';
const GLASS = '#33414c';
const IRON = '#2c3034';
const VERT = '#3f7a52';
const BLEU = '#3a77a8';
const LAVANDE = '#7f94c4';
const BRUN = '#7a4f34';
const GRIS = '#8fa3a6';
const BLOOMS = ['#d8343a', '#e0489a', '#f08a3a', '#f6e27a'];
const LINEN = ['#ffffff', '#8fc9e8', '#f29aa8', '#f5e27a', '#d9603e', '#a9cf78'];

function disc(p: FacadeBrush, cx: number, cy: number, r: number, color: string, ry = r, rot = 0): void {
  const g = p.g;
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(p.X(cx), p.Y(cy), Math.abs(p.X(r) - p.X(0)), Math.abs(p.Y(ry) - p.Y(0)), rot, 0, Math.PI * 2);
  g.fill();
}

function poly(p: FacadeBrush, pts: ReadonlyArray<readonly [number, number]>, color: string): void {
  const g = p.g;
  g.fillStyle = color;
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(p.X(x), p.Y(y)) : g.moveTo(p.X(x), p.Y(y))));
  g.fill();
}

/** Trait courbe épais (tentacules, vagues), en mètres. */
function stroke(p: FacadeBrush, pts: ReadonlyArray<readonly [number, number]>, w: number, color: string): void {
  const g = p.g;
  g.strokeStyle = color;
  g.lineWidth = Math.abs(p.X(w) - p.X(0));
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(p.X(x), p.Y(y)) : g.moveTo(p.X(x), p.Y(y))));
  g.stroke();
}

/** Enduit au soleil : reprises claires, coulures, soubassement usé. */
function plaster(p: FacadeBrush, wall: string, seed: number): void {
  const { mw, mh } = p;
  p.rect(0, 0, mw, mh, wall);
  const rand = mulberry32(seed);
  for (let k = 0; k < 24; k++) {
    const x = rand() * mw;
    const y = rand() * mh;
    p.rect(x, y, x + 0.4 + rand() * 1.8, y + 0.25 + rand() * 1.1, k % 2 ? 'rgba(255,248,226,0.13)' : 'rgba(110,62,30,0.07)');
  }
  for (let k = 0; k < 9; k++) {
    const x = rand() * mw;
    p.rect(x, mh - 0.8 - rand() * 2.4, x + 0.1 + rand() * 0.16, mh - 0.6, 'rgba(92,58,32,0.13)');
  }
  p.rect(0, 0, mw, 0.8, 'rgba(92,64,40,0.2)');
}

/** Fenêtre à volets à lames, ouverts, entrebâillés ou clos. */
function shutters(p: FacadeBrush, cx: number, y: number, w: number, h: number, color: string, o: { closed?: boolean; bloom?: string; frame?: string } = {}): void {
  const f = o.frame ?? STONE;
  p.rect(cx - w / 2 - 0.14, y - 0.1, cx + w / 2 + 0.14, y + h + 0.16, f);
  p.rect(cx - w / 2, y, cx + w / 2, y + h, GLASS);
  p.rect(cx - w / 2, y + h * 0.5, cx + w / 2, y + h, 'rgba(158,190,208,0.42)');
  p.rect(cx - 0.035, y, cx + 0.035, y + h, '#efe8d6');
  const leaf = (x0: number, x1: number): void => {
    p.rect(x0, y - 0.05, x1, y + h + 0.05, color);
    for (let q = 0.1; q < h; q += 0.21) p.rect(x0 + 0.06, y + q, x1 - 0.06, y + q + 0.08, 'rgba(0,0,0,0.24)');
    p.rect(x0, y - 0.05, x0 + 0.045, y + h + 0.05, 'rgba(255,255,255,0.22)');
  };
  if (o.closed) {
    leaf(cx - w / 2, cx - 0.02);
    leaf(cx + 0.02, cx + w / 2);
  } else {
    leaf(cx - w * 1.04, cx - w / 2 - 0.03);
    leaf(cx + w / 2 + 0.03, cx + w * 1.04);
  }
  p.rect(cx - w / 2 - 0.22, y - 0.22, cx + w / 2 + 0.22, y - 0.08, f);
  if (o.bloom) {
    p.rect(cx - w / 2 - 0.08, y - 0.08, cx + w / 2 + 0.08, y + 0.22, '#4f7d3a');
    for (let q = 0; q < w; q += 0.2) p.rect(cx - w / 2 + q, y + 0.09, cx - w / 2 + q + 0.12, y + 0.34, o.bloom);
  }
}

function door(p: FacadeBrush, cx: number, w: number, h: number, wood: string): void {
  p.rect(cx - w / 2 - 0.2, 0, cx + w / 2 + 0.2, h + 0.22, STONE);
  p.rect(cx - w / 2, 0, cx + w / 2, h, wood);
  p.rect(cx - w / 2, h - 0.5, cx + w / 2, h, GLASS);
  p.rect(cx - 0.03, 0, cx + 0.03, h - 0.5, 'rgba(0,0,0,0.45)');
  for (const s of [-1, 1]) p.rect(cx + s * w * 0.25 - w * 0.16, 0.3, cx + s * w * 0.25 + w * 0.16, h - 0.8, 'rgba(255,226,180,0.18)');
}

/** Boutique : vitrine éclairée, étals, bandeau d'enseigne. */
function shop(p: FacadeBrush, x0: number, x1: number, color: string, name: string, seed: number, h = 3): void {
  p.rect(x0, 0, x1, h, color);
  p.rect(x0 + 0.1, h - 0.82, x1 - 0.1, h - 0.08, 'rgba(0,0,0,0.24)');
  p.text(name, (x0 + x1) / 2, h - 0.44, 0.62, x1 - x0 - 0.35, '#fff3cf', 'bold', 'sans-serif');
  p.rect(x0, h, x1, h + 0.14, STONE);
  const rand = mulberry32(seed);
  const xd = x1 - 1.15;
  p.rect(x0 + 0.2, 0.55, xd - 0.12, h - 0.95, '#ffe0a4');
  p.rect(x0 + 0.2, 0.55, xd - 0.12, 1.0, '#8a6040');
  for (let x = x0 + 0.3; x < xd - 0.4; x += 0.34) p.rect(x, 1, x + 0.26, 1.2 + rand() * 0.45, ['#9fae6a', '#f2c94c', '#e8dcae', '#4f97b8', '#d9502e'][Math.floor(rand() * 5)]);
  p.rect(xd, 0.05, x1 - 0.18, h - 0.95, '#4a5560');
  p.rect(xd + 0.1, 0.7, x1 - 0.28, h - 1.05, 'rgba(255,224,160,0.6)');
}

function washing(p: FacadeBrush, x0: number, x1: number, y: number, seed: number): void {
  const rand = mulberry32(seed);
  p.rect(x0, y, x1, y + 0.035, '#efe9dc');
  for (let x = x0 + 0.1; x < x1 - 0.4; ) {
    const w = 0.36 + rand() * 0.42;
    p.rect(x, y - 0.5 - rand() * 0.6, x + w, y, LINEN[Math.floor(rand() * LINEN.length)]);
    x += w + 0.12;
  }
}

/** Cigale de faïence accrochée au mur. */
function cicada(p: FacadeBrush, cx: number, cy: number, s: number, body: string): void {
  for (const d of [-1, 1]) {
    disc(p, cx + d * 0.3 * s, cy - 0.2 * s, 0.26 * s, '#fdf6df', 0.72 * s, -d * 0.35);
    stroke(p, [[cx + d * 0.3 * s, cy + 0.3 * s], [cx + d * 0.4 * s, cy - 0.75 * s]], 0.05 * s, body);
  }
  disc(p, cx, cy, 0.27 * s, body, 0.6 * s);
  disc(p, cx, cy + 0.55 * s, 0.32 * s, body, 0.22 * s);
  for (const d of [-1, 1]) disc(p, cx + d * 0.27 * s, cy + 0.64 * s, 0.1 * s, '#e2b33a');
}

interface Maison {
  wall: string;
  shutter: string;
  seed: number;
  shop?: readonly [string, string];
  bloom?: string;
  linen?: boolean;
  cicadas?: boolean;
  frame?: string;
}

/** Maison du Panier : 7,5 × 11,5 m, deux travées, trois étages sous une génoise. */
function maison(p: FacadeBrush, o: Maison): void {
  plaster(p, o.wall, o.seed);
  const rand = mulberry32(o.seed * 31);
  if (o.shop) shop(p, 0.35, 7.15, o.shop[0], o.shop[1], o.seed);
  else {
    door(p, 1.9, 1.25, 2.5, ['#7a4f34', '#3a6f8f', '#8a3a2a', '#4f7a52'][o.seed % 4]);
    shutters(p, 5.3, 0.95, 1, 1.5, o.shutter, { closed: o.seed % 3 === 0, frame: o.frame });
  }
  for (const [f, y] of [3.7, 6.35, 9].entries())
    for (const [i, cx] of [1.95, 5.5].entries()) {
      const h = f === 2 ? 1.2 : 1.7;
      shutters(p, cx, y, 0.98, h, o.shutter, { closed: rand() < 0.27, bloom: o.bloom && (i + f) % 2 === 0 ? o.bloom : undefined, frame: o.frame });
    }
  if (o.linen) washing(p, 0.8, 6.7, 6.1, o.seed);
  if (o.cicadas) for (const [x, y, c] of [[3.72, 8.75, '#2f8fd0'], [3.72, 5.9, '#d99a2e'], [3.72, 3.9, '#5f9a4a']] as const) cicada(p, x, y, 0.72, c);
  genoise(p, 7.5, 11.5);
  p.rect(0, 0, 0.05, 11, 'rgba(92,58,32,0.35)');
}

/** Génoise : deux rangs de tuiles rondes sous l'avant-toit. */
function genoise(p: FacadeBrush, mw: number, mh: number): void {
  p.rect(0, mh - 0.72, mw, mh - 0.5, 'rgba(84,46,24,0.32)');
  p.rect(0, mh - 0.5, mw, mh, '#e8c9a0');
  for (let r = 0; r < 2; r++) for (let x = (r % 2) * 0.13; x < mw; x += 0.27) p.arch(x, mh - 0.48 + r * 0.24, x + 0.2, mh - 0.3 + r * 0.24, '#b4603a');
}

/** Fresque : poulpe jongleur de boules sur fond de mer. */
function muralOctopus(p: FacadeBrush): void {
  plaster(p, '#2c8fb4', 41);
  for (let k = 0; k < 5; k++) p.rect(0, k * 1.1, 7.5, k * 1.1 + 1.1, `rgba(16,70,120,${0.34 - k * 0.07})`);
  disc(p, 5.9, 9.3, 1, '#ffd45a');
  for (let a = 0; a < 10; a++) stroke(p, [[5.9 + 1.25 * Math.cos(a * 0.628), 9.3 + 1.25 * Math.sin(a * 0.628)], [5.9 + 1.6 * Math.cos(a * 0.628), 9.3 + 1.6 * Math.sin(a * 0.628)]], 0.13, '#ffd45a');
  const c = '#e8603c';
  for (let i = 0; i < 6; i++) {
    const s = i < 3 ? -1 : 1;
    const k = i % 3;
    const pts: Array<[number, number]> = [];
    for (let q = 0; q <= 10; q++) {
      const u = q / 10;
      pts.push([3.6 + s * (0.5 + u * (1 + k * 0.85)), 4.6 - u * (2.6 - k * 1.5) + Math.sin(u * 6 + k) * 0.32]);
    }
    stroke(p, pts, 0.5 - k * 0.05, c);
    const [ex, ey] = pts[10];
    disc(p, ex, ey + 0.62, 0.4, '#c9d3da');
    disc(p, ex - 0.12, ey + 0.74, 0.12, '#ffffff');
  }
  disc(p, 3.6, 6, 1.45, c, 1.75);
  disc(p, 3.6, 5, 1.2, c, 0.8);
  for (const s of [-1, 1]) {
    disc(p, 3.6 + s * 0.52, 5.75, 0.4, '#fff8e6', 0.48);
    disc(p, 3.6 + s * 0.45, 5.7, 0.19, '#22303a', 0.24);
  }
  stroke(p, [[3.1, 4.95], [3.6, 4.75], [4.1, 4.95]], 0.12, '#8a2a1c');
  p.rect(2.7, 7.35, 4.5, 7.62, '#22303a'); // béret
  disc(p, 3.6, 7.62, 1.05, '#22303a', 0.36);
  door(p, 6.4, 1.1, 2.3, '#f2c94c');
  genoise(p, 7.5, 11.5);
}

/** Fresque : soleil à lunettes au-dessus des calanques. */
function muralSun(p: FacadeBrush): void {
  plaster(p, '#f3b04a', 43);
  for (let a = 0; a < 14; a++) {
    const q = (a / 14) * Math.PI * 2;
    poly(p, [[3.75 + 2.1 * Math.cos(q - 0.13), 7.3 + 2.1 * Math.sin(q - 0.13)], [3.75 + 3.3 * Math.cos(q), 7.3 + 3.3 * Math.sin(q)], [3.75 + 2.1 * Math.cos(q + 0.13), 7.3 + 2.1 * Math.sin(q + 0.13)]], '#f7e08a');
  }
  disc(p, 3.75, 7.3, 1.95, '#ffe46a');
  for (const s of [-1, 1]) disc(p, 3.75 + s * 0.75, 7.55, 0.62, '#22303a', 0.46);
  p.rect(3.3, 7.6, 4.2, 7.75, '#22303a');
  for (const s of [-1, 1]) p.rect(3.75 + s * 0.75 - 0.3, 7.7, 3.75 + s * 0.75 - 0.05, 7.82, '#9fd0e6');
  stroke(p, [[2.9, 6.6], [3.3, 6.25], [3.75, 6.12], [4.2, 6.25], [4.6, 6.6]], 0.15, '#c8502a');
  poly(p, [[0, 0], [0, 4.4], [1.1, 5], [1.9, 3.7], [2.6, 4.1], [3.3, 2.5], [3.3, 0]], '#f6f0e0');
  poly(p, [[7.5, 0], [7.5, 5], [6.6, 4.4], [6, 4.9], [5.3, 3.2], [4.5, 2.5], [4.5, 0]], '#e6dcc4');
  for (const [x, y] of [[0.5, 3.8], [1.4, 3.6], [6.3, 3.7], [7, 4]] as const) disc(p, x, y, 0.4, '#5f8a42', 0.28);
  p.rect(0, 0, 7.5, 2.4, '#2fa6b8');
  for (let y = 0.3; y < 2.4; y += 0.5) stroke(p, Array.from({ length: 16 }, (_, i) => [i * 0.5, y + 0.12 * Math.sin(i * 1.6 + y * 5)] as const), 0.09, '#bfeef0');
  poly(p, [[3, 0.9], [5.4, 0.9], [5, 0.4], [3.4, 0.4]], '#d8402e');
  poly(p, [[4.1, 1], [4.1, 2.7], [5.2, 1.1]], '#ffffff');
  genoise(p, 7.5, 11.5);
}

/** Longue fresque des murs de soutènement : banc de sardines, barques, vagues. 24 × 6 m. */
function muralLong(p: FacadeBrush): void {
  p.rect(0, 0, 24, 6, '#1f87ac');
  p.rect(0, 0, 24, 2, '#176a92');
  p.rect(0, 5, 24, 6, '#f6d98a');
  stroke(p, Array.from({ length: 50 }, (_, i) => [i * 0.5, 5 + 0.22 * Math.sin(i * 0.9)] as const), 0.34, '#e8fbf6');
  const rand = mulberry32(77);
  for (let k = 0; k < 30; k++) {
    const x = 1 + (k % 10) * 2.35 + (Math.floor(k / 10) % 2) * 1.1;
    const y = 0.9 + Math.floor(k / 10) * 1.35 + (rand() - 0.5) * 0.5;
    const c = ['#c9dbe4', '#f2c94c', '#e8704a', '#dfeaee'][Math.floor(rand() * 4)];
    disc(p, x, y, 0.8, c, 0.3);
    poly(p, [[x - 0.7, y], [x - 1.2, y + 0.34], [x - 1.2, y - 0.34]], c);
    disc(p, x + 0.5, y + 0.07, 0.09, '#1b2a34');
    stroke(p, [[x - 0.45, y - 0.02], [x + 0.25, y - 0.02]], 0.06, '#2f5f86');
  }
  p.rect(0, 0, 24, 0.12, SHADE);
}

interface Quai {
  wall: string;
  shutter: string;
  seed: number;
  shop?: readonly [string, string];
  /** Stores de toile à moitié baissés. */
  blinds?: string;
}

/** Immeuble du quai : 10 × 17 m, trois travées, cinq niveaux, balcons filants. */
function quai(p: FacadeBrush, o: Quai): void {
  plaster(p, o.wall, o.seed);
  const rand = mulberry32(o.seed * 13);
  for (let y = 0.6; y < 3.7; y += 0.6) p.rect(0, y, 10, y + 0.06, 'rgba(110,84,56,0.3)');
  if (o.shop) {
    shop(p, 0.35, 7.3, o.shop[0], o.shop[1], o.seed, 3.3);
    door(p, 8.65, 1.35, 2.7, BRUN);
  } else {
    for (const cx of [1.8, 8.2]) {
      p.arch(cx - 1, 0, cx + 1, 3.1, STONE);
      p.arch(cx - 0.8, 0, cx + 0.8, 2.9, '#5a6670');
    }
    door(p, 5, 1.6, 3, BRUN);
  }
  p.rect(0, 3.75, 10, 4, STONE);
  const rows = [[4.55, 2.2], [7.55, 2.05], [10.4, 1.9], [13.1, 1.5]] as const;
  for (const [f, [y, h]] of rows.entries())
    for (const cx of [1.8, 5, 8.2]) {
      shutters(p, cx, y, 1, h, o.shutter, { closed: rand() < 0.2 });
      if (o.blinds && rand() < 0.5) {
        p.rect(cx - 0.62, y + h * 0.42, cx + 0.62, y + h + 0.1, o.blinds);
        for (let q = -0.5; q < 0.6; q += 0.4) p.rect(cx + q, y + h * 0.42, cx + q + 0.18, y + h + 0.1, 'rgba(255,255,255,0.55)');
      }
      if (f === 1 || f === 2) for (let q = -0.55; q < 0.6; q += 0.16) p.rect(cx + q, y - 0.05, cx + q + 0.05, y + 0.6, IRON);
    }
  for (const y of [4.35, 12.95]) {
    p.rect(0.3, y - 0.24, 9.7, y - 0.02, STONE);
    p.rect(0.3, y - 0.38, 9.7, y - 0.24, SHADE);
    for (let q = 0.35; q < 9.7; q += 0.19) p.rect(q, y, q + 0.06, y + 0.85, IRON);
    p.rect(0.3, y + 0.8, 9.7, y + 0.9, IRON);
  }
  p.rect(0, 15.6, 10, 15.85, SHADE);
  for (let x = 0.1; x < 10; x += 0.5) p.rect(x, 15.7, x + 0.24, 16.05, STONE);
  p.rect(0, 16.05, 10, 17, STONE);
}

/** Immeuble de pierre dorée du quai du Port : arcades, loggias profondes, 12 × 17 m. */
function loggias(p: FacadeBrush): void {
  p.rect(0, 0, 12, 17, '#e6c98f');
  for (let y = 0.7, r = 0; y < 17; y += 0.7, r++) {
    p.rect(0, y, 12, y + 0.05, 'rgba(120,86,44,0.26)');
    for (let x = (r % 2) * 0.7; x < 12; x += 1.4) p.rect(x, y - 0.65, x + 0.05, y, 'rgba(120,86,44,0.2)');
  }
  for (let i = 0; i < 3; i++) {
    p.rect(0.5 + i * 4, 0, 3.5 + i * 4, 3.4, '#4b4238');
    p.rect(0.8 + i * 4, 0.5, 3.2 + i * 4, 2.5, '#ffdc9a');
  }
  const rand = mulberry32(19);
  for (let f = 0; f < 4; f++) {
    const y = 4.5 + f * 3;
    for (let i = 0; i < 4; i++) {
      const x = 0.45 + i * 2.95;
      p.rect(x, y, x + 2.3, y + 2.3, '#6b5a44');
      p.rect(x + 0.25, y, x + 1.6, y + 2, GLASS);
      if (rand() < 0.45) p.rect(x, y + 1.3, x + 2.3, y + 2.3, ['#e08a3a', '#3f8fb0', '#f3ead2', '#c8503a'][Math.floor(rand() * 4)]);
      p.rect(x - 0.08, y - 0.1, x + 2.38, y + 0.75, '#f0dcae');
      if (rand() < 0.4) p.rect(x + 0.3, y + 0.7, x + 1.9, y + 1, '#5b8a44');
    }
  }
  p.rect(0, 16.3, 12, 17, '#f0dcae');
}

/** Villa de la Corniche : 11 × 7,5 m. */
function villa(p: FacadeBrush, wall: string, shutter: string, arches: boolean, seed: number): void {
  plaster(p, wall, seed);
  if (arches) {
    for (let i = 0; i < 3; i++) {
      p.arch(0.6 + i * 3.4, 0, 3.4 + i * 3.4, 3.1, STONE);
      p.arch(0.85 + i * 3.4, 0, 3.15 + i * 3.4, 2.85, '#5c5348');
      p.rect(1.2 + i * 3.4, 0.1, 2.8 + i * 3.4, 1.9, GLASS);
    }
  } else {
    door(p, 5.5, 1.5, 2.5, BLEU);
    shutters(p, 2.2, 0.85, 1.25, 1.6, shutter, { bloom: BLOOMS[1] });
    shutters(p, 8.8, 0.85, 1.25, 1.6, shutter);
  }
  p.rect(0, 3.4, 11, 3.6, STONE);
  for (const x of [2.2, 5.5, 8.8]) shutters(p, x, 4.35, 1.15, 1.75, shutter, { closed: (seed + x) % 3 < 1 });
  for (let q = 3.9; q < 7.2; q += 0.18) p.rect(q, 3.6, q + 0.06, 4.4, '#f7f4ec');
  p.rect(3.8, 4.35, 7.2, 4.45, '#f7f4ec');
  // bougainvillée
  const rand = mulberry32(seed + 5);
  for (let k = 0; k < 90; k++) {
    const y = rand() * 6.4;
    const x = 11 - rand() * (1.5 - y * 0.12) - 0.3;
    p.rect(x, y, x + 0.4, y + 0.32, ['#4f7d3a', '#d8489a', '#c23a86', '#5f8f46'][k % 4]);
  }
  genoise(p, 11, 7.5);
}

function cabanon(p: FacadeBrush): void {
  plaster(p, '#ffffff', 61);
  door(p, 1.6, 1.1, 2.1, BLEU);
  shutters(p, 4.2, 0.9, 0.9, 1.1, BLEU, { bloom: BLOOMS[0] });
  shutters(p, 2.2, 2.9, 0.8, 0.9, BLEU);
  shutters(p, 4.3, 2.9, 0.8, 0.9, BLEU, { closed: true });
  p.rect(0, 0, 6, 0.4, 'rgba(40,110,150,0.4)');
  p.rect(0, 4.25, 6, 4.5, '#e8c9a0');
}

/** Pignon : enduit usé et fenêtres, ou vieille réclame de savon. */
function gable(p: FacadeBrush, wall: string, ad: boolean, seed: number): void {
  plaster(p, wall, seed);
  const spots = ad ? [[1.2, 9.2], [1.2, 1.6]] : [[2, 1.4], [6.2, 4.2], [2.2, 4.2], [6.2, 7.2], [2.2, 7.2]];
  for (const [i, [x, y]] of spots.entries()) shutters(p, x, y, 0.8, 1.3, i % 2 ? VERT : BLEU, { closed: i % 3 === 1 });
  if (ad) {
    p.rect(2.2, 3.1, 8.2, 9.4, '#dfe6c0');
    p.rect(2.35, 3.25, 8.05, 9.25, '#5f7a3c');
    p.text('SAVON', 5.2, 8.2, 1.3, 5, '#f8efc8', 'bold', 'sans-serif');
    p.text('L’OLIVETTE', 5.2, 6.9, 1, 5.2, '#f6d96a', 'bold', 'sans-serif');
    p.rect(3.9, 4, 6.5, 5.7, '#c9d488');
    p.rect(3.9, 5.4, 6.5, 5.7, '#e2ebac');
    p.text('72 bulles', 5.2, 4.75, 0.6, 2.3, '#4f6a30', 'italic');
    const rand = mulberry32(seed);
    for (let k = 0; k < 60; k++) {
      const x = 2.2 + rand() * 5.6;
      const y = 3.1 + rand() * 6;
      p.rect(x, y, x + 0.4, y + 0.1, 'rgba(236,206,160,0.5)');
    }
  } else washing(p, 2.7, 6.6, 6.9, seed);
}

/** Tuiles canal, tons mêlés. */
function tiles(p: FacadeBrush): void {
  p.rect(0, 0, 6, 3, '#f8e8dc');
  for (let x = 0; x < 6; x += 0.3) {
    p.rect(x, 0, x + 0.11, 3, 'rgba(96,34,14,0.34)');
    p.rect(x + 0.17, 0, x + 0.24, 3, 'rgba(255,255,255,0.38)');
  }
  const rand = mulberry32(5);
  for (let k = 0; k < 60; k++) {
    const x = Math.floor(rand() * 20) * 0.3;
    const y = Math.floor(rand() * 7) * 0.42;
    p.rect(x, y, x + 0.3, y + 0.42, ['rgba(96,34,14,0.2)', 'rgba(255,226,176,0.42)', 'rgba(210,120,70,0.28)'][k % 3]);
  }
  for (let y = 0; y < 3; y += 0.42) p.rect(0, y, 6, y + 0.06, 'rgba(96,34,14,0.22)');
}

/** Moellons de calcaire : quais, murs de soutènement, remparts. */
function masonry(p: FacadeBrush, base: string, a: string, b: string, green: boolean): void {
  p.rect(0, 0, 8, 4, base);
  const rand = mulberry32(8);
  for (let y = 0, r = 0; y < 4; y += 0.5, r++)
    for (let x = -0.5 * (r % 2); x < 8; ) {
      const w = 0.7 + rand() * 0.7;
      p.rect(x + 0.03, y + 0.03, x + w - 0.03, y + 0.47, rand() < 0.5 ? a : b);
      x += w;
    }
  if (green) p.rect(0, 0, 8, 0.7, 'rgba(60,104,84,0.45)');
}

/** Travée de cathédrale : assises blanches et vertes, baie en plein cintre. `rose` : rosace au-dessus du portail. */
function nave(p: FacadeBrush, mw: number, mh: number, band: number, rose: boolean): void {
  p.rect(0, 0, mw, mh, '#f3ecdc');
  for (let y = 0; y < mh; y += band * 2) p.rect(0, y, mw, y + band, '#6f8f7c');
  for (let y = 0; y < mh; y += band) p.rect(0, y, mw, y + 0.05, 'rgba(60,70,60,0.25)');
  const c = mw / 2;
  const w = mw * 0.42;
  p.arch(c - w / 2 - 0.45, mh * 0.16, c + w / 2 + 0.45, mh * 0.72 + 0.45, '#fbf6ea');
  p.arch(c - w / 2, mh * 0.16, c + w / 2, mh * 0.72, '#3a4552');
  p.rect(c - 0.12, mh * 0.16, c + 0.12, mh * 0.7, '#fbf6ea');
  if (rose) {
    disc(p, c, mh * 0.62, w * 0.36, '#fbf6ea');
    disc(p, c, mh * 0.62, w * 0.28, '#4f7fa8');
    for (let a = 0; a < 6; a++) disc(p, c + Math.cos(a * 1.047) * w * 0.17, mh * 0.62 + Math.sin(a * 1.047) * w * 0.17, w * 0.06, '#e8b54a');
  }
  p.rect(0, mh - 0.9, mw, mh, '#fbf6ea');
  for (let x = 0.15; x < mw; x += 0.7) p.arch(x, mh - 1.3, x + 0.5, mh - 0.75, '#5f7f6c');
}

function banner(p: FacadeBrush): void {
  p.rect(0, 0, 22, 2.75, '#f7f4ec');
  p.rect(0, 0, 22, 0.3, '#2f8fd0');
  p.rect(0, 2.45, 22, 2.75, '#2f8fd0');
  p.text('LA BONNE MÈRE TE REGARDE', 11, 1.36, 1.5, 21, '#1d4f7c', 'bold', 'sans-serif');
}

const sign = (text: string, bg: string, fg: string): AtlasCell => ({
  w: 256, h: 44, mw: 7, mh: 1.2,
  paint: (p) => {
    p.rect(0, 0, 7, 1.2, fg);
    p.rect(0.08, 0.08, 6.92, 1.12, bg);
    p.text(text, 3.5, 0.6, 0.72, 6.5, fg, 'bold', 'sans-serif');
  },
});

/** Couleur de mur de chaque façade : pignons, murs mitoyens, dos. */
export const WALLS: Readonly<Record<string, number>> = {
  ocreSavon: 0xe9b25e, roseLinge: 0xeda594, bleuCigale: 0x9fc3d8, jauneFleur: 0xf5d47c, terreNavette: 0xd9764c, cremeBleu: 0xf6e6c2,
  saumonPanisse: 0xf0ae7e, lavande: 0xc6b3d6, blancVert: 0xf7efde, poulpe: 0x2c8fb4, soleil: 0xf3b04a,
  quaiPointus: 0xf2e2bf, quaiAioli: 0xeacfa0, quaiBoule: 0xf4e8cd, quaiStores: 0xecd2ae, quaiGlaces: 0xf0dcc0, loggias: 0xe6c98f,
  villaBleue: 0xf8f1e2, villaRose: 0xf0b9a2, villaOcre: 0xf2cf8e, cabanon: 0xffffff,
};
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
const panier = (cell: string, o: Omit<Maison, 'wall'>): AtlasCell => ({ w: 180, h: 276, mw: 7.5, mh: 11.5, paint: (p) => maison(p, { wall: hex(WALLS[cell]), ...o }) });
const immeuble = (cell: string, o: Omit<Quai, 'wall'>): AtlasCell => ({ w: 190, h: 323, mw: 10, mh: 17, paint: (p) => quai(p, { wall: hex(WALLS[cell]), ...o }) });

const CELLS: Record<string, AtlasCell> = {
  ocreSavon: panier('ocreSavon', { shutter: VERT, seed: 1, shop: ['#5f7a3c', 'SAVON DU COUSIN'], bloom: BLOOMS[0] }),
  roseLinge: panier('roseLinge', { shutter: '#5f8f8a', seed: 2, linen: true, bloom: BLOOMS[3] }),
  bleuCigale: panier('bleuCigale', { shutter: '#f4efe2', seed: 3, cicadas: true }),
  jauneFleur: panier('jauneFleur', { shutter: BLEU, seed: 4, bloom: BLOOMS[1] }),
  terreNavette: panier('terreNavette', { shutter: '#3f6b5a', seed: 5, shop: ['#2f6f94', 'LA NAVETTE FOLLE'], bloom: BLOOMS[3] }),
  cremeBleu: panier('cremeBleu', { shutter: BLEU, seed: 6, linen: true, bloom: BLOOMS[0] }),
  saumonPanisse: panier('saumonPanisse', { shutter: VERT, seed: 7, shop: ['#b8402e', 'CHEZ TATA PANISSE'] }),
  lavande: panier('lavande', { shutter: LAVANDE, seed: 8, cicadas: true, bloom: BLOOMS[2] }),
  blancVert: panier('blancVert', { shutter: VERT, seed: 10, bloom: BLOOMS[1] }),
  poulpe: { w: 180, h: 276, mw: 7.5, mh: 11.5, paint: muralOctopus },
  soleil: { w: 180, h: 276, mw: 7.5, mh: 11.5, paint: muralSun },
  quaiPointus: immeuble('quaiPointus', { shutter: GRIS, seed: 21, shop: ['#1f5f86', 'BAR DES POINTUS'] }),
  quaiAioli: immeuble('quaiAioli', { shutter: VERT, seed: 22, shop: ['#8a3324', 'LE GRAND AÏOLI'], blinds: '#e08a3a' }),
  quaiBoule: immeuble('quaiBoule', { shutter: BLEU, seed: 23, shop: ['#3f6b45', 'À LA BOULE QUI ROULE'] }),
  quaiStores: immeuble('quaiStores', { shutter: '#c9b08a', seed: 24, blinds: '#d8743a' }),
  quaiGlaces: immeuble('quaiGlaces', { shutter: '#7f9fae', seed: 25, shop: ['#c8508a', 'GLACES DU MISTRAL'], blinds: '#3f8fb0' }),
  loggias: { w: 228, h: 323, mw: 12, mh: 17, paint: loggias },
  villaBleue: { w: 220, h: 150, mw: 11, mh: 7.5, paint: (p) => villa(p, hex(WALLS.villaBleue), BLEU, false, 31) },
  villaRose: { w: 220, h: 150, mw: 11, mh: 7.5, paint: (p) => villa(p, hex(WALLS.villaRose), VERT, true, 32) },
  villaOcre: { w: 220, h: 150, mw: 11, mh: 7.5, paint: (p) => villa(p, hex(WALLS.villaOcre), '#f4efe2', false, 33) },
  cabanon: { w: 132, h: 99, mw: 6, mh: 4.5, paint: cabanon },
  pignon: { w: 180, h: 240, mw: 9, mh: 12, paint: (p) => gable(p, '#efd0a2', false, 51) },
  pignonPub: { w: 180, h: 240, mw: 9, mh: 12, paint: (p) => gable(p, '#ecc094', true, 52) },
  tuiles: { w: 168, h: 84, mw: 6, mh: 3, paint: tiles },
  calcaire: { w: 192, h: 96, mw: 8, mh: 4, paint: (p) => masonry(p, '#bdb096', '#e6dcc4', '#d8ccb0', false) },
  quai: { w: 192, h: 96, mw: 8, mh: 4, paint: (p) => masonry(p, '#a89a7e', '#d6c8a8', '#c8b994', true) },
  rempart: { w: 192, h: 96, mw: 8, mh: 4, paint: (p) => masonry(p, '#b98a56', '#e2b47a', '#d6a466', false) },
  fresqueLongue: { w: 576, h: 144, mw: 24, mh: 6, paint: muralLong },
  nef: { w: 120, h: 276, mw: 7, mh: 16, paint: (p) => nave(p, 7, 16, 0.8, false) },
  parvis: { w: 150, h: 276, mw: 9, mh: 17, paint: (p) => nave(p, 9, 17, 0.85, true) },
  banderole: { w: 640, h: 80, mw: 22, mh: 2.75, paint: banner },
  ensSavon: sign('SAVONNERIE BONNE BULLE', '#5f7a3c', '#f8efc8'),
  ensNavette: sign('FOUR À NAVETTES', '#2f6f94', '#fff3cf'),
  ensPoisson: sign('POISSON DU MATIN', '#1f5f86', '#ffffff'),
  ensPetanque: sign('BOULODROME DES FANNYS', '#b8402e', '#fff3cf'),
  ensAuffes: sign('CHEZ LE POINTU BAVARD', '#f7f4ec', '#1d4f7c'),
};

export const marseilleAtlas = (): FacadeAtlas => createFacadeAtlas(CELLS, 1536);

/** Style d'une rangée de maisons mitoyennes. */
export interface TownStyle {
  facades: ReadonlyArray<string>;
  /** Largeur visée d'une maison (m). */
  bay: number;
  h: readonly [number, number];
  /** Hauteur du toit à deux pans (m). */
  roof: number;
  depth: number;
  /** Part des emplacements laissés en jardin (0..1). */
  garden: number;
}

/** Ruelles du Panier : tous les enduits, boutiques et fresques. */
export const PANIER_ST: TownStyle = {
  facades: ['ocreSavon', 'roseLinge', 'bleuCigale', 'jauneFleur', 'poulpe', 'terreNavette', 'cremeBleu', 'saumonPanisse', 'lavande', 'blancVert', 'soleil', 'roseLinge', 'jauneFleur'],
  bay: 7.5, h: [9.6, 12.6], roof: 1.9, depth: 9.5, garden: 0,
};
/** Fonds de quartier : sans boutiques, vus par-dessus les toits. */
export const TOITS: TownStyle = { facades: ['roseLinge', 'jauneFleur', 'cremeBleu', 'blancVert', 'lavande', 'bleuCigale', 'cremeBleu'], bay: 8.5, h: [7.4, 10.8], roof: 1.9, depth: 9, garden: 0.05 };
/** Colline habitée : maisons basses entre pins et jardins. */
export const COLLINE: TownStyle = { facades: ['roseLinge', 'jauneFleur', 'cremeBleu', 'blancVert', 'villaBleue', 'villaRose', 'villaOcre'], bay: 9.5, h: [6.4, 8.8], roof: 1.8, depth: 9, garden: 0.14 };
/** Quais : immeubles hauts à balcons filants. */
export const QUAIS: TownStyle = { facades: ['quaiPointus', 'quaiStores', 'quaiAioli', 'quaiBoule', 'quaiStores', 'quaiGlaces'], bay: 10, h: [15.8, 18.6], roof: 2, depth: 11, garden: 0 };
/** Quai du Port : pierre dorée et loggias. */
export const PORT_ST: TownStyle = { facades: ['loggias', 'loggias', 'quaiPointus', 'loggias', 'quaiBoule', 'loggias'], bay: 12, h: [15.6, 17.4], roof: 1.8, depth: 11, garden: 0 };
/** Villas de la Corniche. */
export const VILLAS: TownStyle = { facades: ['villaBleue', 'villaRose', 'villaOcre'], bay: 11, h: [6.6, 7.8], roof: 2, depth: 9.5, garden: 0.34 };
/** Arrière-ville plate, à l'est. */
export const VILLE: TownStyle = { facades: ['quaiStores', 'quaiPointus', 'quaiBoule', 'quaiGlaces', 'loggias'], bay: 11, h: [14.5, 20.5], roof: 2, depth: 12, garden: 0 };

export const TILES = [0xc9683e, 0xbb5a32, 0xd4794c, 0xb8603c, 0xdb8a5a] as const;
export const TINTS = [0xffffff, 0xfff6e8, 0xfff0de, 0xf8eede, 0xfffaf0] as const;

// ---------------------------------------------------------------------------
// Horizon : massifs calcaires au nord, à l'est et au sud ; ouvert à l'ouest sur la mer (u de 0,3 à 0,7)
// ---------------------------------------------------------------------------

/** Part du tour (0..1) côté terre, avec descente progressive vers la mer aux deux bouts. */
function landward(u: number): number {
  const d = Math.min(1, Math.max(0, (Math.abs(u - 0.5) - 0.17) / 0.09));
  return d * d * (3 - 2 * d);
}

function massif(g: CanvasRenderingContext2D, w: number, h: number, base: number, amp: number, seed: number, light: string, dark: string, foot: string): void {
  const rand = mulberry32(seed);
  // crêtes brisées : bruit additionné, raccordé d'un bord à l'autre
  const ph = Array.from({ length: 7 }, () => rand() * 6.28);
  const f = (x: number): number => {
    const a = (x / w) * Math.PI * 2;
    let v = 0;
    for (const [i, k] of [3, 5, 9, 17, 31, 53, 97].entries()) v += (Math.abs(Math.sin(a * k * 0.5 * 2 + ph[i])) - 0.5) / (1 + i * 0.75);
    return (base + amp * v) * landward(x / w);
  };
  for (let x = 0; x < w; x += 2) {
    const y = f(x);
    if (y <= 1) continue;
    // face au soleil claire, face opposée ombrée
    g.fillStyle = f(x + 3) > f(x - 3) ? light : dark;
    g.fillRect(x, h - y, 2, y);
    g.fillStyle = foot;
    const b = y * (0.3 + 0.16 * Math.sin(x * 0.07 + seed) + 0.08 * Math.sin(x * 0.31));
    g.fillRect(x, h - b, 2, b);
  }
}

export const MARSEILLE_SKYLINE: ReadonlyArray<SkylineLayer> = [
  { radius: 1150, y0: -8, y1: 170, repeat: 1, paint: (g, w, h) => massif(g, w, h, 58, 34, 11, '#d3dde2', '#b9c9d4', '#b3c4c4') },
  { radius: 980, y0: -8, y1: 118, repeat: 1, paint: (g, w, h) => massif(g, w, h, 46, 34, 5, '#e6e3d6', '#c6c9c4', '#a5b596') },
  {
    radius: 620,
    y0: -8,
    y1: 46,
    repeat: 3,
    paint: (g, w, h, rand) => {
      for (let x = 0; x < w; ) {
        const bw = Math.min(w - x, 22 + rand() * 40);
        const y = h - 60 - rand() * 26;
        g.fillStyle = ['#c9764c', '#bd6a44', '#d28a60'][Math.floor(rand() * 3)];
        g.beginPath();
        g.moveTo(x - 1, y + 1);
        g.lineTo(x + 5, y - 7);
        g.lineTo(x + bw - 5, y - 7);
        g.lineTo(x + bw + 1, y + 1);
        g.fill();
        g.fillStyle = ['#f0dcb6', '#ecc9a0', '#f4e6cc', '#e8bf9c'][Math.floor(rand() * 4)];
        g.fillRect(x, y, bw + 1, h);
        g.fillStyle = '#8d8272';
        for (let yy = y + 6; yy < h; yy += 11) for (let xx = x + 5; xx < x + bw - 5; xx += 9) g.fillRect(xx, yy, 3.4, 5.4);
        x += bw;
      }
    },
  },
];
