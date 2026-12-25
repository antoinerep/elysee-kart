/**
 * Berlin, nuit du 9 novembre 1989 — le Mur couvert de dessins, tous inventés (aucune fresque réelle reproduite), les pancartes
 * de bienvenue, et le constructeur de pans : murs à brèches le long de la piste. Tout est peint dans l'atlas de la ville.
 */
import * as THREE from 'three';
import { mulberry32 } from '../../TrackBuilder';
import type { Skin, V3 } from '../bruxelles/skin';
import type { AtlasCell, FacadeBrush } from '../common/facadeAtlas';
import type { XZ } from '../common/occupancy';
import type { PropKit } from '../londres/kit';
import { Mural } from './town';

/** Mur : hauteur et épaisseur (m) ; un dessin couvre `mural` m. On tient debout dessus. */
export const WALL = { h: 3.2, t: 1.5, mural: 12 } as const;

const K = 35;
const INK = '#23202c';

/** Rend la cellule un peu lumineuse (part lue par `glowOwn`). */
function lit(p: FacadeBrush, share: number): void {
  p.g.globalCompositeOperation = 'destination-out';
  p.rect(0, 0, p.mw, p.mh, `rgba(0,0,0,${share})`);
  p.g.globalCompositeOperation = 'source-over';
}

type Paint = (c: Mural, p: FacadeBrush, rand: () => number) => void;

/** Dessin de 12 × 3,2 m sur béton : fond en aplat, joints des éléments, coulures. */
const mural = (bg: string, seed: number, paint: Paint): AtlasCell => ({
  w: WALL.mural * K,
  h: Math.round(WALL.h * K),
  mw: WALL.mural,
  mh: WALL.h,
  paint: (p) => {
    const rand = mulberry32(seed);
    p.rect(0, 0, p.mw, p.mh, bg);
    for (let k = 0; k < 20; k++) {
      const x = rand() * 11.6;
      p.rect(x, rand() * 1.4, x + 0.25 + rand() * 0.5, 0.6 + rand() * 2.4, k % 2 ? 'rgba(255,255,255,0.1)' : 'rgba(30,20,50,0.08)');
    }
    paint(new Mural(p, K), p, rand);
    for (let x = 0; x < 12; x += 1.2) p.rect(x - 0.025, 0, x + 0.025, p.mh, 'rgba(30,26,40,0.32)');
    p.rect(0, 0, p.mw, 0.16, 'rgba(40,34,40,0.5)');
    p.rect(0, 3.02, p.mw, p.mh, '#d9d2c2');
    lit(p, 0.42);
  },
});

function heart(c: Mural, x: number, y: number, s: number, fill: string, line = 0): void {
  if (line) for (const d of [-1, 1]) c.oval(x + d * 0.42 * s, y + 0.3 * s, 0.5 * s + line, 0.48 * s + line, INK);
  if (line) c.poly([x - 0.92 * s - line, y + 0.2 * s, x + 0.92 * s + line, y + 0.2 * s, x, y - 0.95 * s - line * 1.6], INK);
  for (const d of [-1, 1]) c.oval(x + d * 0.42 * s, y + 0.3 * s, 0.5 * s, 0.48 * s, fill);
  c.poly([x - 0.9 * s, y + 0.18 * s, x + 0.9 * s, y + 0.18 * s, x, y - 0.95 * s], fill);
}

/** Deux mains serrées, une manche de chaque couleur. */
function clasped(c: Mural, x: number, y: number, s: number, left: string, right: string): void {
  c.line([x - 3.4 * s, y - 0.5 * s, x - 2 * s, y - 0.2 * s, x - 0.7 * s, y], 0.95 * s, INK);
  c.line([x + 3.4 * s, y - 0.5 * s, x + 2 * s, y - 0.2 * s, x + 0.7 * s, y], 0.95 * s, INK);
  c.line([x - 3.4 * s, y - 0.5 * s, x - 2 * s, y - 0.2 * s, x - 0.9 * s, y], 0.76 * s, left);
  c.line([x + 3.4 * s, y - 0.5 * s, x + 2 * s, y - 0.2 * s, x + 0.9 * s, y], 0.76 * s, right);
  c.oval(x - 0.35 * s, y, 0.85 * s, 0.52 * s, '#f0c49a', 0.08 * s);
  c.oval(x + 0.42 * s, y + 0.04 * s, 0.78 * s, 0.46 * s, '#b87a52', 0.08 * s);
  for (let i = 0; i < 4; i++) c.line([x - 0.15 * s, y + (0.3 - i * 0.2) * s, x + 0.2 * s, y + (0.32 - i * 0.2) * s, x + 0.5 * s, y + (0.26 - i * 0.2) * s], 0.17 * s, '#f0c49a');
}

function bird(c: Mural, x: number, y: number, s: number, tone: string, flip: 1 | -1): void {
  c.oval(x, y, 0.7 * s, 0.42 * s, tone, 0.06);
  c.oval(x + 0.62 * s * flip, y + 0.34 * s, 0.3 * s, 0.28 * s, tone, 0.06);
  c.poly([x - 0.1 * s * flip, y, x - 0.5 * s * flip, y + 1.1 * s, x + 0.35 * s * flip, y + 0.1 * s], '#fff6e0', 0.05);
  c.poly([x + 0.88 * s * flip, y + 0.4 * s, x + 1.2 * s * flip, y + 0.3 * s, x + 0.86 * s * flip, y + 0.2 * s], '#f2a02c');
  c.oval(x + 0.68 * s * flip, y + 0.42 * s, 0.05, 0.06, INK);
}

function face(c: Mural, x: number, y: number, r: number, skin: string, hair: string, wink: boolean): void {
  c.oval(x, y + r * 0.3, r * 1.12, r * 1.02, hair, 0.05);
  c.oval(x, y - r * 0.05, r * 0.92, r * 0.92, skin, 0.05);
  for (const s of [-1, 1]) {
    if (wink && s > 0) c.line([x + r * 0.2, y + r * 0.15, x + r * 0.38, y + r * 0.32, x + r * 0.56, y + r * 0.15], 0.08);
    else c.oval(x + s * r * 0.36, y + r * 0.18, 0.09, 0.12, INK);
    c.oval(x + s * r * 0.55, y - r * 0.2, 0.15, 0.1, 'rgba(240,90,90,0.5)');
  }
  c.line([x - r * 0.42, y - r * 0.25, x, y - r * 0.75, x + r * 0.42, y - r * 0.25], 0.1, '#a8302c');
}

/** Dix dessins inventés : cœurs, mains, oiseaux, visages, échelle, ballons, jardin, poissons, accordéon, empreintes. */
const MURALS: Readonly<Record<string, AtlasCell>> = {
  mauer0: mural('#ffcf4a', 1, (c) => {
    for (const [i, x] of [1.5, 4.4, 7.4, 10.4].entries()) heart(c, x, 1.65 + (i % 2) * 0.2, 1.05, ['#e8364f', '#ff7a3a', '#c8307a', '#e8364f'][i], 0.09);
    for (const [i, x] of [3, 5.9, 8.9].entries()) heart(c, x, 2.35 - (i % 2) * 1.4, 0.36, '#ffffff');
  }),
  mauer1: mural('#3f9fd8', 2, (c, p) => {
    for (const [i, t] of ['#e8364f', '#ff9a3a', '#ffe05a', '#4fc070', '#7a5fd0'].entries()) c.line([0, 0.1 + i * 0.26, 6, 3.7 + i * 0.26, 12, 0.1 + i * 0.26], 0.28, t);
    p.rect(0, 0, 12, 0.5, '#2f7a5a');
    clasped(c, 6, 1.35, 1, '#e8364f', '#ffcf4a');
  }),
  mauer2: mural('#ff8fb0', 3, (c) => {
    c.oval(10.4, 2.2, 0.75, 0.75, '#ffe27a');
    for (const [x, y] of [[1.4, 2.4], [6.2, 2.6]]) for (const d of [-0.5, 0, 0.5]) c.oval(x + d, y, 0.5, 0.3, '#ffffff');
    bird(c, 2.4, 1.2, 1.05, '#ffffff', 1);
    bird(c, 5.4, 1.6, 0.85, '#8fd0f0', 1);
    bird(c, 8.2, 1.1, 1.05, '#ffffff', 1);
    c.line([3.6, 1.3, 4.1, 0.7, 4.6, 1.5], 0.09, '#e8364f');
    c.line([6.3, 1.7, 6.8, 0.8, 7.2, 1.2], 0.09, '#e8364f');
  }),
  mauer3: mural('#38a08a', 4, (c) => {
    for (const [i, [s, h]] of ([['#f0c49a', '#e8b03a'], ['#b87a52', '#2b1d14'], ['#f6d7bb', '#c8502e'], ['#8a5638', '#3a2a5a'], ['#f0c49a', '#e8e2d6']] as const).entries()) face(c, 1.35 + i * 2.32, 1.45 + (i % 2) * 0.18, 0.98, s, h, i === 2);
  }),
  mauer4: mural('#2f2f6e', 5, (c, _p, rand) => {
    for (let k = 0; k < 34; k++) c.oval(rand() * 12, 0.6 + rand() * 2.4, 0.045, 0.045, '#fff6d0');
    c.oval(9.4, 1.85, 1.05, 1.05, '#ffe27a');
    c.oval(9.9, 2.1, 0.88, 0.88, '#2f2f6e');
    for (const d of [0, 0.75]) c.line([2 + d, 0.1, 5, 1.6 - d * 0.6, 8.6 + d * 0.4, 2.2 - d * 0.5], 0.13, '#ff9a3a');
    for (let i = 0; i < 8; i++) c.line([2.5 + i * 0.82, 0.32 + i * 0.25, 2.7 + i * 0.82, 0.2 + i * 0.23, 2.95 + i * 0.8, 0.05 + i * 0.24], 0.11, '#ff9a3a');
    for (const [x, y, t] of [[4.4, 1.35, '#e8364f'], [6.7, 2, '#4fc0a0']] as const) {
      c.line([x, y - 0.4, x, y, x, y + 0.45], 0.4, t);
      c.oval(x, y + 0.75, 0.22, 0.24, '#f0c49a');
    }
  }),
  mauer5: mural('#8fd4f0', 6, (c) => {
    for (const [i, [x, y, r]] of ([[1.6, 1.9, 0.95], [4.6, 1.7, 0.75], [7.5, 2, 0.95], [10.4, 1.75, 0.8]] as const).entries()) {
      const [a, b] = [['#e8364f', '#ffe27a'], ['#ff9a3a', '#ffffff'], ['#7a5fd0', '#ffb0cc'], ['#2f9a6a', '#ffe27a']][i];
      c.oval(x, y, r, r, a, 0.07);
      c.oval(x, y, r * 0.55, r * 0.97, b);
      c.oval(x, y, r * 0.2, r * 0.95, a);
      for (const s of [-1, 1]) c.line([x + s * r * 0.55, y - r * 0.8, x + s * 0.3, y - r, x + s * 0.24, y - r - 0.32], 0.05);
      c.poly([x - 0.28, y - r - 0.3, x + 0.28, y - r - 0.3, x + 0.22, y - r - 0.62, x - 0.22, y - r - 0.62], '#a86a3a', 0.05);
    }
  }),
  mauer6: mural('#f4e8cc', 7, (c, _p, rand) => {
    for (let i = 0; i < 9; i++) {
      const x = 0.8 + i * 1.3;
      const h = 1.3 + rand() * 1.05;
      c.line([x, 0.1, x + 0.25, h * 0.5, x, h], 0.13, '#3f8a4a');
      c.oval(x + 0.3, h * 0.45, 0.32, 0.14, '#5fae5a', 0, -0.5);
      const t = ['#e8364f', '#7a5fd0', '#ff9a3a', '#e85fa0', '#3f9fd8'][i % 5];
      for (let k = 0; k < 6; k++) c.oval(x + Math.cos(k * 1.047) * 0.34, h + 0.1 + Math.sin(k * 1.047) * 0.34, 0.22, 0.22, t);
      c.oval(x, h + 0.1, 0.2, 0.2, '#ffe27a');
    }
  }),
  mauer7: mural('#1f8a9a', 8, (c) => {
    for (const y of [0.55, 2.7]) for (let x = -0.4; x < 12; x += 1.5) c.line([x, y, x + 0.4, y + 0.4, x + 0.8, y], 0.12, '#8fe0e0');
    for (const [i, [x, y, s]] of ([[1.8, 1.7, 1], [4.7, 1.4, 0.75], [7.2, 1.8, 0.9], [10, 1.45, 1]] as const).entries()) {
      const t = ['#ff9a3a', '#ffe27a', '#ff6f8f', '#c8f06a'][i];
      c.poly([x - 0.7 * s, y, x - 1.35 * s, y + 0.5 * s, x - 1.35 * s, y - 0.5 * s], t, 0.06);
      c.oval(x, y, 0.95 * s, 0.6 * s, t, 0.06);
      c.oval(x + 0.52 * s, y + 0.14 * s, 0.14, 0.14, '#ffffff');
      c.oval(x + 0.56 * s, y + 0.14 * s, 0.07, 0.08, INK);
      c.line([x + 0.4 * s, y - 0.2 * s, x + 0.65 * s, y - 0.36 * s, x + 0.84 * s, y - 0.16 * s], 0.07);
    }
  }),
  mauer8: mural('#7a4fb0', 9, (c, p) => {
    for (let i = 0; i < 9; i++) p.rect(3 + i * 0.68, 0.75, 3.6 + i * 0.68, 2.35, i % 2 ? '#ffe27a' : '#e8364f');
    for (const x of [1.6, 9.12]) p.rect(x, 0.6, x + 1.4, 2.5, '#fff6e0');
    for (let i = 0; i < 6; i++) p.rect(9.3, 0.75 + i * 0.28, 10.3, 0.9 + i * 0.28, i % 2 ? '#23202c' : '#ff9a3a');
    for (let i = 0; i < 6; i++) c.oval(2 + (i % 2) * 0.6, 0.9 + Math.floor(i / 2) * 0.6, 0.16, 0.16, '#3f9fd8');
    for (const [x, y] of [[0.7, 2.2], [11.3, 1.6], [0.8, 0.9], [11.2, 2.7]]) {
      c.oval(x, y, 0.2, 0.15, '#ffffff');
      c.line([x + 0.17, y, x + 0.2, y + 0.3, x + 0.17, y + 0.6], 0.07, '#ffffff');
    }
  }),
  mauer9: mural('#fff3dc', 10, (c, _p, rand) => {
    for (let i = 0; i < 13; i++) {
      const [x, y] = [0.7 + i * 0.88, 1 + (i % 3) * 0.62];
      const t = ['#e8364f', '#3f9fd8', '#ffb52e', '#4fae5a', '#c84fa0', '#ff7a3a'][i % 6];
      const a = (rand() - 0.5) * 0.7;
      c.oval(x, y, 0.3, 0.34, t);
      for (let k = 0; k < 4; k++) {
        const q = a + 1.05 + k * 0.35;
        c.line([x, y, x + Math.cos(q) * 0.4, y + Math.sin(q) * 0.4, x + Math.cos(q) * 0.72, y + Math.sin(q) * 0.72], 0.16, t);
      }
      c.line([x, y, x - 0.3, y, x - 0.5, y + 0.16], 0.17, t);
    }
  }),
};
export const MURAL_NAMES: readonly string[] = Object.keys(MURALS);

/** Pancarte de carton ou banderole de drap, lettres peintes à la main. */
const banner = (bg: string, w: number, h: number, paint: Paint): AtlasCell => ({
  w: Math.round(w * 32), h: Math.round(h * 32), mw: w, mh: h,
  paint: (p) => {
    p.rect(0, 0, w, h, bg);
    paint(new Mural(p, 32), p, mulberry32(3));
    lit(p, 0.5);
  },
});
const word = (text: string, bg: string, tones: readonly string[], w: number): AtlasCell =>
  banner(bg, w, 1.5, (c, p) => {
    const step = (w - 0.7) / text.length;
    for (const [i, ch] of [...text].entries()) p.text(ch, 0.35 + step * (i + 0.5), 0.74 + (i % 2 ? 0.05 : -0.04), 1.2, step * 1.12, tones[i % tones.length], 'bold', 'Verdana, sans-serif');
    heart(c, 0.24, 1.25, 0.14, '#e8364f');
    heart(c, w - 0.24, 0.26, 0.14, '#e8364f');
  });

/** Cellules propres à cette nuit, à la place des façades et fresques d'aujourd'hui. */
export const NIGHT_CELLS: Readonly<Record<string, AtlasCell>> = {
  ...MURALS,
  willkommen: word('WILLKOMMEN', '#fff6e2', ['#c8283a', '#2f6fae', '#2f8a5a', '#d8782a'], 8),
  hallo: word('HALLO !', '#ffe27a', ['#c8283a', '#7a3f9a', '#2f6fae'], 4.6),
  herzen: banner('#ffffff', 6, 1.5, (c) => {
    for (let i = 0; i < 5; i++) heart(c, 0.8 + i * 1.1, 0.78, 0.5, ['#e8364f', '#ff9a3a', '#e85fa0', '#3f9fd8', '#4fae5a'][i]);
  }),
  haende: banner('#8fd4f0', 6, 1.5, (c) => {
    clasped(c, 3, 0.8, 0.8, '#e8364f', '#2f8a5a');
    for (const x of [0.6, 5.4]) heart(c, x, 1.1, 0.24, '#ffffff');
  }),
  suppe: word('SUPPE & TEE', '#b8382e', ['#fff3cf'], 6),
  // mâts : fanions de couleurs, sans aucun emblème
  flaggeD: banner('#ffb52e', 3, 2, (c, p) => {
    p.rect(0, 0, 3, 0.6, '#e8364f');
    p.rect(0, 1.4, 3, 2, '#3f9fd8');
    heart(c, 1.5, 1.02, 0.42, '#ffffff');
  }),
  flaggeB: banner('#4fae5a', 3, 2, (c) => {
    c.poly([0, 0, 3, 0, 0, 2], '#e85fa0');
    heart(c, 1.5, 1.02, 0.42, '#ffe27a');
  }),
  // rideau de lumière des passages et des pans ouverts
  lueur: {
    w: 48, h: 96, mw: 3, mh: 3.2,
    paint: (p) => {
      const n = 16; // bandes de 6 pixels, sans recouvrement
      p.g.clearRect(p.X(0), p.Y(3.2), 48, 96);
      for (let i = 0; i < n; i++) {
        const f = i / n;
        p.rect(0, (i * 3.2) / n, 3, ((i + 1) * 3.2) / n, `rgba(255,${Math.round(226 - f * 34)},${Math.round(160 - f * 70)},0.12)`);
      }
    },
  },
};

const CONCRETE = 0xb4aca0;
const COPING = 0xe2d9c6;

/** Dresse les pans du Mur dans la peau de la ville (dessins) et le mobilier (gravats). */
export class PartyWall {
  /** Longueur totale (m). */
  length = 0;
  private index = 0;

  constructor(private readonly skin: Skin, private readonly kit: PropKit, private readonly ground: number) {}

  /**
   * Pan continu. `front` : pied de la face peinte, de gauche à droite pour qui la regarde ; `back` : pied de l'autre face,
   * mêmes indices. `rough` : bouts cassés [gauche, droite].
   */
  run(front: readonly XZ[], back: readonly XZ[], rough: readonly [boolean, boolean] = [true, true], twoFaces = false): void {
    const y0 = this.ground;
    const y1 = y0 + WALL.h;
    const P = (q: XZ, y: number): V3 => [q[0], y, q[1]];
    let u = 0;
    let cell = MURAL_NAMES[(this.index++ * 3) % MURAL_NAMES.length];
    for (let i = 0; i + 1 < front.length; i++) {
      const [a, b] = [front[i], front[i + 1]];
      const [c, d] = [back[i], back[i + 1]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.length += l;
      const du = Math.min(1 - u, l / WALL.mural);
      this.skin.quad(P(a, y0), P(b, y0), P(b, y1), P(a, y1), cell, 0xffffff, [u, 0, u + du, 1]);
      if (twoFaces) this.skin.quad(P(d, y0), P(c, y0), P(c, y1), P(d, y1), cell, 0xffffff, [1 - u - du, 0, 1 - u, 1]);
      else this.skin.flat([P(d, y0), P(c, y0), P(c, y1), P(d, y1)], CONCRETE, [c[0] - a[0], 0, c[1] - a[1]]);
      this.skin.flat([P(a, y1), P(b, y1), P(d, y1), P(c, y1)], COPING, [0, 1, 0]);
      u += du;
      if (u > 0.98) {
        u = 0;
        cell = MURAL_NAMES[(this.index++ * 3) % MURAL_NAMES.length];
      }
    }
    const n = front.length - 1;
    for (const [end, inner, other, on] of [[front[0], front[1], back[0], rough[0]], [front[n], front[n - 1], back[n], rough[1]]] as const) {
      const l = Math.hypot(end[0] - inner[0], end[1] - inner[1]);
      const [tx, tz] = [(end[0] - inner[0]) / l, (end[1] - inner[1]) / l];
      this.skin.flat([P(end, y0), P(other, y0), P(other, y1), P(end, y1)], 0xc8c0b2, [tx, 0, tz]);
      if (on) this.breach(end, other, tx, tz);
    }
  }

  /** Bord de brèche : dents de béton et morceaux tombés, tous du côté du mur. */
  private breach(f: XZ, b: XZ, tx: number, tz: number): void {
    const y0 = this.ground;
    for (const [q, o] of [[f, 0.02], [b, -0.02]] as const) {
      const at = (d: number, y: number): V3 => [q[0] + tx * d, y0 + y, q[1] + tz * d];
      const out: V3 = [(f[0] - b[0]) * (o > 0 ? 1 : -1), 0, (f[1] - b[1]) * (o > 0 ? 1 : -1)];
      this.skin.flat([at(0, 0), at(0.75, 0), at(0, 1.5)], 0xc8c0b2, out);
      this.skin.flat([at(0, 1.4), at(0.4, 1.9), at(0, 2.5)], 0xc8c0b2, out);
    }
    const [mx, mz] = [f[0] * 0.45 + b[0] * 0.55, f[1] * 0.45 + b[1] * 0.55];
    const yaw = Math.atan2(tx, tz);
    for (const [d, s, r, tone] of [[0.7, 0.5, 0.4, 0xc8c0b2], [1.05, 0.34, 1.1, 0xe8a03a], [0.45, 0.3, 2, 0x3f9fd8]] as const) this.kit.box(mx + tx * d, y0, mz + tz * d, s * 1.3, s * 0.7, s, tone, yaw + r);
  }
}

/** Pan mobile à lui seul : géométrie dans son repère (x de gauche à droite, z vers le spectateur, centre en bas). */
export function slidingPan(skin: Skin, w: number, cell: string): void {
  const m = new THREE.Matrix4();
  const h = WALL.h;
  skin.panel(m, -w / 2, w / 2, 0, h, 0.2, cell, [0, 0, w / WALL.mural, 1]);
  skin.flat([[w / 2, 0, -0.2], [-w / 2, 0, -0.2], [-w / 2, h, -0.2], [w / 2, h, -0.2]], CONCRETE, [0, 0, -1]);
  skin.flat([[-w / 2, h, 0.2], [w / 2, h, 0.2], [w / 2, h, -0.2], [-w / 2, h, -0.2]], COPING, [0, 1, 0]);
  for (const s of [-1, 1]) skin.flat([[(s * w) / 2, 0, 0.2], [(s * w) / 2, 0, -0.2], [(s * w) / 2, h, -0.2], [(s * w) / 2, h, 0.2]], 0xc8c0b2, [s, 0, 0]);
}
