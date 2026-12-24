/**
 * Caventou : façades relevées des rues Le Fort et Michel-Ange (docs/lieux-3.md §1.6 quater), posées sur la coque nue de
 * `house`. Chaque maison est décrite telle qu'on la voit de la rue, de gauche (u = 0) à droite. Aucun numéro, aucune
 * plaque, aucune marque.
 */
import * as THREE from 'three';
import { climber, DARK, dormer, garageDoor, shell, W2, type Pt } from './facades';
import { doorAt, PAL, UP, windowAt, type Face, type Opening } from './kit';
import type { Axis, Town } from './town';

export type Build = readonly [width: number, build: (t: Town, f: Face) => void];

/** Pose une suite de façades à partir de `u0` ; `dir` −1 : vers les u décroissants (côté est, vu de la rue). */
export function facades(t: Town, ax: Axis, lat: number, u0: number, dir: 1 | -1, list: readonly Build[]): number {
  let u = u0;
  for (const [w, build] of list) {
    build(t, ax.face(t.mass, u, u + dir * w, lat));
    u += dir * w;
  }
  return u;
}

const STONE = 0xd3c7b0;
const LEAD = 0x9aa0a8;

/** Anneau en arc surbaissé au-dessus d'une baie : `n` claveaux alternés, hauteur `h`. */
function arc(f: Face, u: number, y: number, w: number, rise: number, h: number, colors: readonly [number, number], n = 9, z = 0.055): void {
  const at = (i: number, g: number): Pt => [u - g * 0.6 + ((w + g * 1.2) * i) / n, y + g + rise * Math.sin((Math.PI * i) / n)];
  for (let i = 0; i < n; i++) f.shape([at(i, 0), at(i + 1, 0), at(i + 1, h), at(i, h)], z, colors[i % 2]);
}

/** Damier de briques claires, une case sur deux. */
function chequer(f: Face, u0: number, u1: number, y: number, rows: number, color: number, s = 0.22, h = 0.11): void {
  const n = Math.round((u1 - u0) / s);
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) if ((i + j) % 2 === 0) f.rect(u0 + i * s, u0 + (i + 1) * s, y + j * h, y + (j + 1) * h, 0.025, color);
}

/** Corniche sur corbeaux. */
function brackets(f: Face, u0: number, u1: number, y: number, color: number, n: number): void {
  for (let k = 0; k < n; k++) {
    const u = u0 + 0.1 + ((u1 - u0 - 0.36) * k) / (n - 1);
    f.shape([[u, y - 0.32], [u + 0.16, y - 0.32], [u + 0.16, y], [u, y]], 0.2, color);
  }
}

/** Lucarne de pierre à l'aplomb de la façade, qui coupe la corniche. */
function stoneDormer(f: Face, u: number, w: number, H: number, color: number, stripe: number | null, shutter: number): void {
  f.block(u, u + w, H - 0.35, H + 2.05, -1.2, 0.1, color);
  if (stripe !== null) for (let k = 0; k < 4; k++) for (const a of [u, u + w - 0.38]) f.rect(a, a + 0.38, H - 0.1 + k * 0.5, H + 0.12 + k * 0.5, 0.115, stripe, 'brick');
  f.block(u - 0.18, u + w + 0.18, H + 2.05, H + 2.22, -1.3, 0.3, color);
  f.shape([[u, H + 2.22], [u + w, H + 2.22], [u + w * 0.7, H + 2.6], [u + w * 0.3, H + 2.6]], 0.12, color);
  windowAt(f.at(0, 0.09), u + 0.42, H + 0.05, w - 0.84, 1.75, { shutter, sill: color });
}

/** Encadrement de pierre à harpes, crossettes et clé. */
function toothed(f: Face, u: number, y: number, w: number, h: number, rise: number, color: number): void {
  const n = Math.round(h / 0.42);
  for (let k = 0; k < n; k++) {
    const e = k % 2 ? 0.4 : 0.27;
    for (const [a, b] of [[u - e, u], [u + w, u + w + e]] as const) f.rect(a, b, y + (h * k) / n, y + (h * (k + 1)) / n, 0.04, color);
  }
  arc(f, u, y + h, w, rise, 0.34, [color, color], 5, 0.042);
  for (const a of [u - 0.42, u + w]) f.rect(a, a + 0.42, y + h - 0.12, y + h + 0.24, 0.043, color);
  f.rect(u + w / 2 - 0.13, u + w / 2 + 0.13, y + h + rise, y + h + rise + 0.52, 0.06, color);
}

/** Appui, linteau épais débordants et volet roulant (immeubles d'après-guerre). */
function slabWindow(f: Face, u: number, y: number, w: number, h: number, shutter: number, color: number, balcony = false): void {
  windowAt(f, u, y, w, h, { shutter, slats: shutter > 0.9, sill: null });
  f.block(u - 0.16, u + w + 0.16, y + h, y + h + 0.14, 0, 0.24, color);
  if (balcony) {
    f.block(u - 0.3, u + w + 0.3, y - 0.36, y, 0, 0.42, color);
    for (const a of [0, 0.5, 1]) f.block(u + a * (w - 0.24), u + a * (w - 0.24) + 0.24, y - 0.56, y - 0.36, 0, 0.3, color);
  } else f.block(u - 0.16, u + w + 0.16, y - 0.14, y, 0, 0.24, color);
}

/** Cadre crème continu autour d'une baie. */
function framed(f: Face, u: number, y: number, w: number, h: number, shutter: number, color: number, e = 0.24): void {
  f.block(u - e, u + w + e, y - e, y + h + e, 0, 0.09, color);
  windowAt(f.at(0, 0.085), u, y, w, h, { shutter, sill: null });
}

/** Ancre de façade en S. */
function anchor(f: Face, u: number, y: number): void {
  f.shape([[u - 0.05, y - 0.32], [u + 0.05, y - 0.32], [u + 0.05, y + 0.32], [u - 0.05, y + 0.32]], 0.06, DARK);
  f.rect(u - 0.2, u + 0.05, y + 0.3, y + 0.4, 0.06, DARK);
  f.rect(u - 0.2, u - 0.1, y + 0.16, y + 0.3, 0.06, DARK);
  f.rect(u - 0.05, u + 0.2, y - 0.4, y - 0.3, 0.06, DARK);
  f.rect(u + 0.1, u + 0.2, y - 0.3, y - 0.16, 0.06, DARK);
}

/** Bac gris à couvercle jaune, sur le trottoir. */
export function yellowBin(t: Town, f: Face, u: number, w = 0.55): void {
  const p = f.p(u, 0, w);
  t.bin(p.x, p.z, Math.atan2(f.n.x, f.n.z), 0xe3b52f);
}

// ------------------------------------------------------------------ Rue Le Fort

/** Voisine nord de la maison en meulière : brique rouge rayée de blanc, liserés bleus. */
export const LE_FORT_STRIPED: Build = [5.6, (_t, f) => {
  shell(f, { w: 5.6, eaves: 7.7, brick: 0x96453a, tiles: PAL.tileBrown, trim: W2, plinth: STONE });
  for (const y of [1.35, 1.8, 2.25, 4.55, 5, 5.45, 5.9]) f.rect(0, 5.6, y, y + 0.1, 0.018, PAL.cream);
  f.rect(0, 5.6, 3.6, 3.85, 0.03, STONE);
  f.rect(0, 5.6, 3.88, 3.96, 0.03, 0x3d5f97);
  const o: Opening = { rise: 0.26, trim: [PAL.cream, 0x7f2f28], frame: 0x8a4f28, sill: STONE };
  doorAt(f, 0.5, 1, 2.5, 0x8a4f28, o);
  windowAt(f, 2.5, 1.1, 2.2, 1.6, { ...o, panes: 3 });
  windowAt(f, 0.55, 4.5, 0.95, 1.7, o);
  windowAt(f, 2.6, 4.5, 2, 1.7, o);
}];

/** Du nord au sud, à la suite de la meulière. */
export const LE_FORT_EAST: readonly Build[] = [
  [5.3, (_t, f) => {
    // brique rouge et blanche, bandeau blanc qui s'enroule en deux grands arcs, damiers, lucarne de pierre
    const H = 7.5;
    const cream = 0xe6dfd0;
    shell(f, { w: 5.3, eaves: H, brick: 0x964c40, tiles: PAL.slate, trim: W2, dormer: false });
    f.block(0, 5.3, 0, 1, 0, 0.05, 0xe4dfd4, 'rubble');
    f.rect(0, 5.3, 0.98, 1.08, 0.06, cream);
    f.rect(0, 5.3, 2.35, 2.75, 0.03, cream);
    const ring = (c: number, r: number, y: number): void => {
      const q = (k: number, s: number): Pt => [c + s * Math.cos((Math.PI * k) / 8), y + s * Math.sin((Math.PI * k) / 8)];
      f.shape(Array.from({ length: 9 }, (_, k) => q(k, r + 0.42)), 0.032, cream);
      f.shape(Array.from({ length: 9 }, (_, k) => q(k, r)), 0.04, PAL.white);
      f.shape(Array.from({ length: 9 }, (_, k) => q(k, r - 0.1)), 0.045, PAL.glass);
    };
    ring(2.05, 0.92, 2.35);
    ring(4.55, 0.48, 2.45);
    f.rect(1.13, 2.97, 1.05, 2.37, 0.04, PAL.white);
    for (const [a, b] of [[1.21, 1.6], [1.68, 2.42], [2.5, 2.89]] as const) f.rect(a, b, 1.15, 2.3, 0.05, PAL.glass);
    for (const u of [1.6, 2.42]) f.rect(u, u + 0.08, 2.3, 3.05, 0.05, PAL.white);
    f.block(0.95, 3.15, 0.92, 1.06, 0, 0.18, PAL.white);
    doorAt(f, 4.07, 0.96, 2.35, PAL.white);
    f.rect(4.25, 4.85, 0.95, 2, 0.08, 0x5d6a72);
    for (let k = 0; k < 4; k++) f.rect(4.3 + k * 0.15, 4.33 + k * 0.15, 0.95, 2, 0.09, DARK);
    f.rect(3.2, 3.55, 0.12, 0.36, 0.07, PAL.black);
    chequer(f, 1.3, 3.06, 3.75, 3, cream);
    chequer(f, 4.1, 4.98, 3.75, 3, cream);
    for (const [u, w] of [[1.15, 1.85], [4.1, 0.9]] as const) {
      windowAt(f, u, 4.45, w, 1.65, { rise: 0.16, shutter: w > 1 ? 1 : 0.85, slats: true, sill: PAL.white });
      arc(f, u, 6.1, w, 0.16, 0.36, [0x823c32, 0x964c40], 7);
      for (const a of [u - 0.34, u + w + 0.04]) f.rect(a, a + 0.3, 5.95, 6.25, 0.06, cream);
      f.rect(u + w / 2 - 0.12, u + w / 2 + 0.12, 6.18, 6.72, 0.065, cream);
    }
    chequer(f, 1.2, 3.18, 6.85, 2, cream);
    chequer(f, 3.95, 5.05, 6.85, 2, cream);
    brackets(f, 0, 1.1, H, 0xcfc5b2, 3);
    brackets(f, 3.1, 5.2, H, 0xcfc5b2, 4);
    stoneDormer(f, 1.05, 2.05, H, 0xe0d9cb, null, 0);
  }],
  [5.5, (_t, f) => {
    // façade de pierre crème, panneaux de brique en harpes de part et d'autre des baies
    const H = 7.4;
    const cream = 0xcfc3ab;
    const brick = 0xa14a38;
    shell(f, { w: 5.5, eaves: H, brick: cream, skin: 'none', sideBrick: 0x8c4b3d, tiles: PAL.tileBrown, dormer: false, plinth: 0xbfb39b });
    const teeth = (c: number, y0: number, y1: number, w: number): void => {
      const n = Math.round((y1 - y0) / 0.3);
      for (let k = 0; k < n; k++) {
        const e = w / 2 - (k % 2 ? 0.14 : 0);
        f.rect(c - e, c + e, y0 + ((y1 - y0) * k) / n, y0 + ((y1 - y0) * (k + 1)) / n, 0.02, brick, 'brick');
      }
    };
    for (const c of [0.55, 3.75]) {
      teeth(c, 1.15, 3.1, 0.8);
      teeth(c, 4.55, 6.3, 0.8);
    }
    f.block(0, 5.5, 0.92, 1.05, 0, 0.1, 0xddd3bd);
    f.block(0, 5.5, 3.7, 3.95, 0, 0.14, 0xddd3bd);
    f.rect(0, 5.5, 6.75, 6.9, 0.04, 0xb8ab92);
    const o: Opening = { rise: 0.18, trim: [0xddd3bd, 0xc4b89f], sill: 0xddd3bd };
    windowAt(f, 1.25, 1.15, 1.95, 1.7, { ...o, rise: 0.3, shutter: 0.8, slats: true });
    f.rect(2.1, 2.35, 3.15, 3.75, 0.075, 0xddd3bd);
    windowAt(f, 1.3, 4.6, 1.8, 1.45, { ...o, panes: 3, shutter: 0.25 });
    f.block(1.15, 3.25, 4.28, 4.5, 0, 0.3, 0xddd3bd);
    doorAt(f, 4.4, 0.85, 2.55, PAL.white, { ...o, rise: 0.3 });
    windowAt(f, 4.4, 4.6, 0.85, 1.45, { ...o, shutter: 0.25 });
    brackets(f, 0, 1.1, H, 0x8f939b, 2);
    brackets(f, 3.3, 5.4, H, 0x8f939b, 3);
    stoneDormer(f, 1.1, 2.15, H, 0xd8ccb5, brick, 0.9);
    f.block(4.1, 4.95, H + 0.35, H + 1.6, -0.9, -0.1, PAL.white);
    f.rect(4.25, 4.8, H + 0.6, H + 1.45, -0.08, PAL.glass);
  }],
  [6, (_t, f) => {
    // brique brune, large baie basse sous un arc de céramique vert pâle, frise en damier, soubassement blanc
    const H = 7.9;
    const pale = [0x9fc7b4, 0xc5ddcf] as const;
    shell(f, { w: 6, eaves: H, brick: 0x875140, tiles: PAL.tileBrown, plinth: 0xddd9d0 });
    f.block(0, 6, 0.95, 1.08, 0, 0.08, 0xeceae4);
    windowAt(f, 0.95, 1.2, 2.5, 1.5, { rise: 0.5, frame: 0x8d8148, shutter: 1, sill: 0xddd9d0 });
    for (let k = 0; k < 7; k++) f.rect(1, 3.4, 1.35 + k * 0.23, 1.38 + k * 0.23, 0.075, 0x857a45);
    f.rect(1, 3.4, 1.24, 2.75, 0.07, 0x9c9054);
    arc(f, 0.95, 2.7, 2.5, 0.5, 0.36, pale, 11);
    arc(f, 0.75, 3.06, 2.9, 0.5, 0.2, W2, 7, 0.05);
    for (const a of [0.42, 3.5]) f.rect(a, a + 0.48, 2.62, 3.05, 0.06, PAL.white);
    doorAt(f, 4.55, 0.95, 2.5, 0x4b3327, { rise: 0.2, trim: [PAL.white, pale[0]] });
    windowAt(f, 1.1, 4.5, 2.15, 1.75, { shutter: 1, slats: true, sill: 0xddd9d0 });
    f.rect(2.14, 2.2, 4.55, 6.2, 0.08, PAL.grey);
    arc(f, 1.1, 6.25, 2.15, 0.22, 0.22, pale, 9);
    arc(f, 0.95, 6.47, 2.45, 0.22, 0.18, W2, 5, 0.05);
    for (const a of [0.74, 3.27]) f.rect(a, a + 0.34, 6.05, 6.55, 0.05, PAL.white);
    windowAt(f, 4.55, 4.5, 0.95, 1.75, { rise: 0.14, trim: [PAL.white, pale[0]], sill: 0xddd9d0 });
    chequer(f, 0.06, 5.9, 7.15, 4, 0xe0d9cb, 0.24, 0.12);
    brackets(f, 0, 5.9, H, 0xcfc5b2, 6);
  }],
];

/** Du sud au nord. */
export const LE_FORT_WEST: readonly Build[] = [
  [5.6, (_t, f) => {
    // brique brune, porte sous un arc crème en anse de panier, ancres de fer en S
    shell(f, { w: 5.6, eaves: 7, brick: 0x915543, tiles: 0x7a3f2d, plinth: 0xe3dfd6 });
    doorAt(f, 0.6, 1, 2.55, 0xe9e6de, { rise: 0.22 });
    arc(f, 0.6, 2.55, 1, 0.22, 0.34, [STONE, 0xe3dac6], 5);
    for (const a of [0.12, 1.6]) f.rect(a, a + 0.48, 2.42, 2.78, 0.06, STONE);
    f.rect(0.85, 1.35, 1.2, 2.05, 0.085, DARK);
    windowAt(f, 3, 1.05, 1.35, 1.75, { rise: 0.3, shutter: 0.55, sill: PAL.white });
    arc(f, 3, 2.8, 1.35, 0.3, 0.3, [0x7d3d30, 0x8d4a3a], 7);
    for (const u of [2.2, 4.95]) anchor(f, u, 3.45);
    f.rect(0, 5.6, 4.2, 4.34, 0.03, PAL.white);
    for (const u of [0.7, 3.05]) windowAt(f, u, 4.5, 1.2, 1.55, { shutter: 0.35, sill: PAL.white });
    f.rect(0, 5.6, 6.3, 6.4, 0.02, PAL.cream);
  }],
  [5.3, (_t, f) => {
    // brique bordeaux, linteaux gris clair, corniche blanche sur corbeaux
    const H = 7;
    shell(f, { w: 5.3, eaves: H, brick: 0x74332f, tiles: 0x7a3a2a, plinth: 0xe6e2da, doorLeft: false });
    const lintel = (u: number, y: number, w: number): void => {
      arc(f, u, y, w, 0.1, 0.36, [0xc3c5c8, 0xc3c5c8], 3);
      for (const a of [u - 0.3, u + w]) f.rect(a, a + 0.3, y - 0.18, y + 0.34, 0.05, 0xc3c5c8);
    };
    windowAt(f, 1.2, 1.05, 1.6, 1.8, { rise: 0.1, shutter: 0.92, slats: true, sill: 0xe6e2da });
    lintel(1.2, 2.85, 1.6);
    doorAt(f, 3.95, 0.9, 2.65, 0x8c9498, { rise: 0.1 });
    lintel(3.95, 2.65, 0.9);
    f.rect(1.35, 1.95, 0.3, 0.62, 0.07, PAL.darkGrey);
    for (const [u, w, sh] of [[1.25, 1.5, 0.86], [3.95, 0.9, 1]] as const) {
      windowAt(f, u, 4.35, w, 1.75, { rise: 0.12, shutter: sh, slats: true, sill: PAL.white });
      f.rect(u - 0.05, u + w + 0.05, 6.1, 6.2, 0.045, 0xb9a9a0);
      for (const a of [-0.16, 0.04]) {
        f.rect(u + w / 2 + a, u + w / 2 + a + 0.09, 6.35, 6.75, 0.03, PAL.white);
        f.rect(u + w / 2 + a, u + w / 2 + a + 0.09, 4, 4.2, 0.03, PAL.white);
      }
    }
    brackets(f, 0, 5.2, H, 0xcfc8ba, 8);
  }],
  [5.2, (_t, f) => {
    // haute maison à linteaux gris, baie murée à droite, bandeaux clairs
    const H = 10.4;
    shell(f, { w: 5.2, floors: 3, eaves: H, brick: 0x8d4437, sideBrick: 0x7f4438, tiles: PAL.tileBrown, trim: W2, plinth: 0xb9b3a8 });
    f.rect(0, 5.2, 2.3, 2.52, 0.02, LEAD);
    f.rect(0, 5.2, 6.12, 6.3, 0.02, STONE);
    f.rect(0, 5.2, 9.15, 9.33, 0.02, STONE);
    windowAt(f, 1.2, 0.55, 1.85, 2.25, { rise: 0.2, shutter: 0.95, slats: true, sill: LEAD });
    arc(f, 1.2, 2.8, 1.85, 0.2, 0.4, [LEAD, LEAD], 5);
    doorAt(f, 4.05, 0.9, 2.75, 0x4a5058, { rise: 0.1 });
    arc(f, 4.05, 2.75, 0.9, 0.1, 0.42, [LEAD, LEAD], 3);
    for (const a of [3.75, 4.95]) f.rect(a, a + 0.25, 2.55, 3.1, 0.05, LEAD);
    for (const [y, sh] of [[4.45, 0.84], [7.65, 0]] as const) {
      windowAt(f, 1.25, y, 1.75, 1.75, { rise: 0.2, panes: sh ? 2 : 3, frame: sh ? PAL.white : 0x7d8086, shutter: sh, slats: true, sill: STONE });
      arc(f, 1.25, y + 1.75, 1.75, 0.2, 0.3, [STONE, 0x7d3a2f], 13);
      // baie murée : brique plus sombre, appui et arc conservés
      f.rect(4.05, 4.95, y, y + 1.75, 0.012, 0x74382e, 'brick');
      arc(f, 4.05, y + 1.75, 0.9, 0.08, 0.3, [STONE, 0x7d3a2f], 9);
      f.block(3.95, 5.05, y - 0.12, y, 0, 0.14, STONE);
    }
  }],
  [5.6, (_t, f) => {
    // arcs rayés rouge et blanc, lits de briques claires, corniche ouvragée, lucarne de pierre
    const H = 7.4;
    const red = [0x8e2f33, PAL.white] as const;
    shell(f, { w: 5.6, eaves: H, brick: 0x99503f, tiles: 0x7a3a2a, dormer: false, plinth: 0xa9a08a });
    for (const y of [1.35, 1.6, 1.85, 2.1, 3.6, 4.6, 5.3, 6]) f.rect(0, 5.6, y, y + 0.075, 0.015, 0xe0d5c0);
    windowAt(f, 1.35, 1.1, 1.95, 1.6, { rise: 0.32, sill: STONE });
    f.rect(1.42, 3.23, 2.45, 2.85, 0.065, PAL.shutter);
    arc(f, 1.35, 2.72, 1.95, 0.32, 0.36, red, 15);
    for (const a of [0.92, 3.36]) f.rect(a, a + 0.38, 2.45, 2.95, 0.06, STONE);
    f.block(2.18, 2.48, 3.1, 4.2, 0, 0.12, STONE);
    f.block(2.9, 3.35, 1.1, 1.26, 0.05, 0.25, 0x9a6b45);
    f.shape([[2.92, 1.26], [3.3, 1.26], [3.4, 1.62], [3.1, 1.75], [2.86, 1.55]], 0.2, 0xb59a52);
    doorAt(f, 4.4, 0.9, 2.55, 0x1f2124, { rise: 0.3 });
    arc(f, 4.4, 2.55, 0.9, 0.3, 0.34, red, 9);
    f.block(4.72, 4.96, 3, 3.65, 0, 0.1, STONE);
    // étage : linteau de pierre droit, console sous l'appui, petite baie murée
    windowAt(f, 1.4, 4.45, 1.8, 1.7, { shutter: 0.8, slats: true, sill: STONE });
    f.block(1.1, 3.5, 6.15, 6.5, 0, 0.12, PAL.white);
    f.rect(4.45, 5.05, 4.6, 6.1, 0.018, 0x86402f, 'brick');
    f.block(4.3, 5.2, 6.1, 6.32, 0, 0.12, STONE);
    f.rect(4.6, 4.9, 6.32, 6.6, 0.05, STONE);
    f.block(4.35, 5.15, 4.44, 4.56, 0, 0.12, STONE);
    arc(f, 1.45, 6.66, 1.7, 0.16, 0.2, [PAL.white, 0xb8c6d8], 11);
    for (const [a, b] of [[0, 1.05], [3.5, 5.5]] as const) {
      f.block(a, b, H - 0.3, H + 0.18, 0, 0.45, 0xb7a988);
      brackets(f, a, b, H - 0.3, 0xcbbd9b, b - a > 1.5 ? 5 : 3);
    }
    stoneDormer(f, 1.15, 2.3, H, 0xcbbfa8, 0x8e4a3b, 0.82);
  }],
  [5.6, (_t, f) => {
    // arcs rayés vert sombre et crème, grande baie à petits carreaux à l'étage
    const H = 7.5;
    const green = [0x2f5f48, 0xece4d0] as const;
    shell(f, { w: 5.6, eaves: H, brick: 0x9b4a3b, tiles: PAL.tileBrown, plinth: 0xe3dfd6 });
    for (const y of [1.6, 1.95, 2.3, 4.6, 5.05, 5.5]) f.rect(0, 5.6, y, y + 0.08, 0.015, 0xdccfb9);
    windowAt(f, 1.3, 1.15, 2.15, 1.7, { rise: 0.24, shutter: 1, slats: true, sill: PAL.white });
    arc(f, 1.3, 2.85, 2.15, 0.24, 0.34, green, 15);
    windowAt(f, 1.35, 4.45, 2, 1.55, { rise: 0.34, panes: 4, sill: PAL.white });
    for (const y of [5, 5.55]) f.rect(1.4, 3.3, y, y + 0.06, 0.065, PAL.white);
    arc(f, 1.35, 6, 2, 0.34, 0.34, green, 15);
    for (const [y, r] of [[3.05, 0.24], [6.3, 0.3]] as const) {
      f.block(2.2, 2.5, y + r - 0.12, y + r + 0.42, 0, 0.1, 0xe0d6c0);
      for (const a of [0.85, 3.52]) f.rect(a, a + 0.36, y - 0.36, y, 0.06, 0xe0d6c0);
    }
    doorAt(f, 4.4, 0.95, 2.5, 0x5b3b2a, { rise: 0.24 });
    arc(f, 4.4, 2.5, 0.95, 0.24, 0.32, green, 9);
    windowAt(f, 4.4, 4.45, 0.9, 1.6, { rise: 0.2, sill: PAL.white });
    arc(f, 4.4, 6.05, 0.9, 0.2, 0.3, green, 9);
    f.rect(0, 5.6, 6.95, 7.05, 0.03, 0xe0d6c0);
    brackets(f, 0, 5.5, H, 0xb9785f, 9);
  }],
];

// ------------------------------------------------------------------ Rue Michel-Ange

/** Côté est, du nord (rue Abélard) au sud. */
export const MICHEL_NORTH_EAST: readonly Build[] = [
  [7.6, (_t, f) => {
    // longue maison basse de brique brune, corniche blanche, porte de garage vert sombre, vigne
    shell(f, { w: 7.6, eaves: 6.5, brick: 0x7f4638, sideBrick: 0x7f4638, trim: W2, roof: 'parapet', plinth: 0x74463a });
    for (const [u, sh] of [[0.8, 1], [3.1, 1], [5.6, 0.5]] as const) {
      windowAt(f, u, 4.05, 1.5, 1.45, { shutter: sh, slats: sh === 1, sill: STONE });
      f.block(u - 0.14, u + 1.64, 5.5, 5.62, 0, 0.12, 0x6b5a50);
    }
    for (const u of [0.7, 2.95]) {
      windowAt(f, u, 1, 1.45, 1.5, { sill: STONE });
      f.rect(u - 0.14, u + 1.6, 2.5, 2.62, 0.05, 0x5f3329);
    }
    const g = 0x16382c;
    f.rect(5.2, 7.35, 0.05, 2.7, 0.06, g);
    for (let k = 1; k < 4; k++) f.rect(5.2 + k * 0.54, 5.23 + k * 0.54, 0.05, 2.7, 0.07, 0x0d241c);
    for (let k = 0; k < 4; k++) {
      f.rect(5.29 + k * 0.54, 5.67 + k * 0.54, 2.05, 2.5, 0.075, 0x52665f);
      f.rect(5.29 + k * 0.54, 5.67 + k * 0.54, 0.4, 1.6, 0.075, 0x1f4a3b);
    }
    f.block(5.05, 7.5, 2.7, 2.84, 0, 0.12, 0x5f3329);
    climber(f, 2.55, 0.9, 3.4, 3.3);
    climber(f, 4.75, 0.7, 3.6, 8.1);
  }],
  [6.4, (_t, f) => {
    // brique rouge orangé, porte blanche cintrée à gauche, arcs de brique
    const H = 7;
    shell(f, { w: 6.4, eaves: H, brick: 0x985540, tiles: 0x4f3a33, trim: W2, doorLeft: true, dormer: false });
    f.block(2.9, 4.6, H + 0.25, H + 1.95, -0.9, 0, PAL.white);
    f.rect(3.1, 4.4, H + 0.4, H + 1.75, 0.02, PAL.shutter);
    f.block(2.75, 4.75, H + 1.95, H + 2.1, -1.1, 0.16, PAL.white);
    const soldier = [0x7c432f, 0x985540] as const;
    doorAt(f, 0.6, 0.95, 2.6, 0xf0efe9, { rise: 0.2 });
    arc(f, 0.6, 2.6, 0.95, 0.2, 0.32, soldier, 9);
    windowAt(f, 2.9, 1, 1.9, 1.7, { rise: 0.18, sill: PAL.white });
    arc(f, 2.9, 2.7, 1.9, 0.18, 0.32, soldier, 13);
    windowAt(f, 0.65, 4.2, 0.9, 1.8, { rise: 0.12, shutter: 1, slats: true, sill: PAL.white });
    windowAt(f, 3, 4.2, 1.75, 1.8, { rise: 0.16, shutter: 1, slats: true, sill: PAL.white });
    arc(f, 3, 6, 1.75, 0.16, 0.28, soldier, 13);
    f.block(5.1, 5.7, 0.3, 0.9, 0.05, 0.16, PAL.white);
  }],
  [5.6, (t, f) => {
    // façade blanche, encadrements rosés à harpes, porte à barreaux verticaux
    const H = 7.2;
    const pink = 0xd9cdc3;
    shell(f, { w: 5.6, eaves: H, brick: 0xe9e7e1, skin: 'none', sideBrick: 0x8c4b3d, tiles: 0x4f3a33, plinth: 0xe0ddd6, dormer: false });
    dormer(f, 2.9, 1.2, H);
    toothed(f, 2.95, 1.15, 1.75, 1.6, 0.14, pink);
    windowAt(f, 2.95, 1.15, 1.75, 1.6, { rise: 0.14, shutter: 0.75, slats: true, sill: pink });
    toothed(f, 0.6, 0.2, 0.9, 2.3, 0.2, pink);
    doorAt(f, 0.6, 0.9, 2.5, PAL.white, { rise: 0.2 });
    for (let k = 0; k < 4; k++) f.rect(0.76 + k * 0.17, 0.84 + k * 0.17, 0.75, 1.85, 0.08, DARK);
    f.rect(0, 5.6, 0.95, 1.05, 0.06, pink);
    f.rect(0, 5.6, 3.5, 3.6, 0.03, pink);
    toothed(f, 3, 4.55, 1.65, 1.65, 0, pink);
    windowAt(f, 3, 4.55, 1.65, 1.65, { shutter: 0.86, slats: true, sill: null });
    f.block(2.7, 4.95, 4.35, 4.55, 0, 0.24, pink);
    for (const a of [2.75, 4.7]) f.block(a, a + 0.2, 4.05, 4.35, 0, 0.18, pink);
    f.rect(3.2, 4.45, 3.75, 4.25, 0.03, 0xe2d8cf);
    f.rect(3.9, 4.4, 0.25, 0.65, 0.07, PAL.darkGrey);
    yellowBin(t, f, 1.9);
  }],
  [6.8, (_t, f) => {
    // brique claire, larges baies à crossettes de pierre et clé, corniche blanche, grande lucarne à trois vantaux
    const H = 7.7;
    shell(f, { w: 6.8, eaves: H, brick: 0xa97b5e, sideBrick: 0x9c6248, tiles: 0x4f3a33, trim: W2, dormer: false, plinth: STONE });
    f.block(1.5, 4.7, H + 0.25, H + 2, -0.9, 0, PAL.white);
    f.block(1.35, 4.85, H + 2, H + 2.15, -1.1, 0.16, PAL.white);
    for (let k = 0; k < 3; k++) f.rect(1.65 + k * 1, 2.5 + k * 1, H + 0.45, H + 1.8, 0.02, PAL.glass);
    for (const [u, y, w, h, r] of [[1.1, 1.15, 2.4, 1.7, 0.24], [1.15, 4.45, 2.2, 1.6, 0.24], [5.25, 4.6, 0.95, 1.45, 0.14]] as const) {
      toothed(f, u, y, w, h, r, STONE);
      windowAt(f, u, y, w, h, { rise: r, sill: STONE, glass: y < 2 ? PAL.curtain : PAL.glass, shutter: y > 2 && w > 2 ? 0.3 : 0 });
    }
    toothed(f, 5.2, 0.2, 1, 2.35, 0.2, STONE);
    doorAt(f, 5.2, 1, 2.55, PAL.white, { rise: 0.2 });
    f.rect(5.4, 6, 0.5, 1.95, 0.08, 0x5d6a72);
    for (let k = 0; k < 4; k++) f.rect(5.44 + k * 0.16, 5.47 + k * 0.16, 0.5, 1.95, 0.09, DARK);
  }],
  [5.6, (_t, f) => {
    // brique violacée, pierre bleue
    const blue = [0x7f8896, 0x9097a3] as const;
    shell(f, { w: 5.6, eaves: 7.3, brick: 0x8a4e48, tiles: 0x5c4038, plinth: 0x7f8896 });
    const w = (u: number, y: number, ww: number, h: number, sh: number): void => {
      windowAt(f, u, y, ww, h, { rise: 0.2, shutter: sh, slats: true, sill: blue[0] });
      arc(f, u, y + h, ww, 0.2, 0.3, blue, 7);
    };
    w(0.8, 4.4, 1.7, 1.75, 1);
    w(4, 4.4, 0.95, 1.75, 1);
    w(2.6, 1.1, 2.1, 1.65, 0.4);
    doorAt(f, 0.7, 1, 2.6, 0x23262b, { rise: 0.2 });
    arc(f, 0.7, 2.6, 1, 0.2, 0.34, blue, 5);
    for (const y of [2.1, 3.6]) f.rect(0, 5.6, y, y + 0.14, 0.018, blue[0]);
  }],
];

/** Côté ouest, du sud au nord, jusqu'à la rue Abélard. */
export const MICHEL_NORTH_WEST: readonly Build[] = [
  [5.7, (_t, f) => {
    // brique beige rosé, rez-de-chaussée crème, deux portes encadrées de vigne
    const H = 7.4;
    const cream = 0xd9d0b6;
    shell(f, { w: 5.7, eaves: H, brick: 0x9e6f58, tiles: PAL.tileBrown, trim: W2, plinth: cream });
    f.rect(0, 5.7, 0.9, 3.05, 0.03, cream);
    f.block(0, 5.7, 3.05, 3.2, 0, 0.12, cream);
    f.rect(0.7, 2.3, 0.05, 2.5, 0.06, 0xefebdf);
    f.rect(1.47, 1.53, 0.05, 2.5, 0.07, 0xc9c1a8);
    for (const u of [0.85, 1.65]) f.rect(u, u + 0.5, 1.75, 2.25, 0.07, 0x6f7c80);
    doorAt(f, 3.9, 0.95, 2.5, 0x5a6a60);
    for (const [u, w] of [[0.95, 1.55], [3.9, 1]] as const) {
      f.block(u - 0.28, u + w + 0.28, 5.75, 6.1, 0, 0.1, STONE);
      for (const a of [u - 0.28, u + w + 0.04]) f.rect(a, a + 0.24, 5.4, 5.75, 0.05, STONE);
      windowAt(f, u, 3.95, w, 1.8, { panes: w > 1.2 ? 3 : 2, sill: STONE });
    }
    // vigne en portique
    climber(f, 2.95, 1, 3.3, 2.2);
    climber(f, 5.2, 0.9, 3.4, 9.4);
    for (let k = 0; k < 7; k++) {
      const c: Pt = [2.6 + k * 0.45, 2.95 + 0.14 * Math.sin(k * 2.1)];
      f.shape(Array.from({ length: 6 }, (_, i): Pt => [c[0] + 0.36 * Math.cos(i * 1.047 + k), c[1] + (0.24 + 0.06 * (i % 2)) * Math.sin(i * 1.047 + k)]), 0.13 + (k % 2) * 0.03, [0x5d8a3c, 0x4a7332, 0x6b9a45][k % 3], 'rough');
    }
  }],
  [5, (t, f) => {
    // brique et larges bandes crème, trois niveaux, corniche sur corbeaux
    const H = 9.5;
    const cream = 0xe0c98f;
    shell(f, { w: 5, floors: 3, eaves: H, brick: 0x9a4a3a, trim: W2, roof: 'parapet', plinth: 0xd8d0bc });
    f.rect(0, 5, 3.05, 4.25, 0.02, cream);
    f.rect(0, 5, 6.25, 7.15, 0.02, cream);
    windowAt(f, 1.05, 1.05, 1.75, 1.7, { shutter: 1, slats: true, sill: STONE });
    doorAt(f, 3.8, 0.95, 2.55, PAL.white);
    for (const y of [4.45, 7.35])
      for (const [u, w] of [[1.3, 1.45], [3.85, 0.85]] as const) {
        windowAt(f, u, y, w, 1.45, { sill: STONE });
        f.rect(u - 0.12, u + w + 0.12, y + 1.45, y + 1.75, 0.03, 0x7f3a2d);
      }
    brackets(f, 0, 5, H, 0xe6dfcf, 9);
    f.rect(1.6, 2, 0.2, 0.5, 0.07, PAL.darkGrey);
    yellowBin(t, f, 3.3);
  }],
  [9.2, (_t, f) => {
    // immeuble de brique orange : trois travées, appuis et linteaux épais, garage à lamelles, entrée en retrait
    const H = 9.3;
    const cream = 0xe0d6b8;
    shell(f, { w: 9.2, floors: 3, eaves: H, brick: 0x9d513b, trim: W2, roof: 'parapet', plinth: 0xd9d8d3 });
    f.block(0, 9.2, H - 0.05, H + 0.35, 0, 0.35, PAL.white);
    f.block(0, 9.2, 3.2, 3.36, 0, 0.26, cream);
    for (const u of [3.2, 6.3]) f.block(u, u + 0.35, 0, H, 0, 0.1, 0x924a36, 'brick');
    for (const y of [3.95, 6.75]) {
      slabWindow(f, 0.85, y, 1.85, 1.65, y < 5 ? 0.8 : 1, cream);
      slabWindow(f, 3.85, y, 2.25, 1.65, y < 5 ? 0.72 : 1, cream, true);
      slabWindow(f, 7, y, 1.85, 1.65, 1, cream);
    }
    garageDoor(f, 0.65, 2.9, 2.4, 0xe3e2da, 9);
    f.block(0.5, 3.05, 2.45, 2.58, 0, 0.16, cream);
    // entrée : embrasure sombre, brique de chant, porte blanche à vitre haute
    f.rect(4, 5.95, 0.05, 2.75, 0.045, 0x6d3322, 'brick');
    f.rect(4.42, 5.52, 0.2, 2.5, 0.05, PAL.white);
    f.rect(4.68, 5.26, 0.75, 2.25, 0.06, 0x2f3a3f);
    f.block(4.1, 5.85, 0, 0.2, 0, 0.32, PAL.stone);
    slabWindow(f, 6.95, 1.15, 2, 1.45, 1, cream);
    f.rect(7, 8.9, 0.1, 1, 0.06, 0x7f7a70);
  }],
  [5.4, (_t, f) => {
    // brique brune, porte bordeaux en retrait à gauche, appuis débordants, bande de jardinières
    const H = 8.9;
    shell(f, { w: 5.4, floors: 3, eaves: H, brick: 0x83533f, sideBrick: 0x83533f, trim: W2, roof: 'parapet', plinth: 0x9c948a });
    f.rect(0.55, 1.95, 0.05, 2.85, 0.055, 0x4b2c24);
    doorAt(f, 0.75, 1, 2.6, 0x6a1826);
    f.block(0.45, 2.05, 2.85, 3, 0, 0.16, STONE);
    slabWindow(f, 2.9, 1.2, 2, 1.55, 0.4, STONE);
    for (const y of [4, 6.7]) {
      slabWindow(f, 0.7, y, 1, 1.6, 0, STONE);
      slabWindow(f, 2.9, y, 2, 1.45, 0.55, STONE);
    }
    f.block(3, 4.8, 3.95, 4.1, 0.05, 0.35, 0x7a4a33);
    for (let k = 0; k < 4; k++) f.block(3.05 + k * 0.45, 3.35 + k * 0.45, 4.1, 4.3, 0.1, 0.32, k % 2 ? 0x6f9a45 : 0x5a8a3c);
    f.block(2.2, 2.65, 1.2, 1.65, 0, 0.14, 0xd9d8d3);
    // côté sur la rue Abélard
    const S = f.side(5.4, 1);
    for (const y of [1.2, 4, 6.7]) for (const u of [1.4, 5]) windowAt(S, u, y, 1.4, 1.5, { shutter: y > 2 ? 0.4 : 1 });
  }],
];

/** Côté est, milieu de la rue, du nord au sud. */
export const MICHEL_SOUTH_EAST: readonly Build[] = [
  [5.8, (_t, f) => {
    // trois niveaux de brique rouge, lits blancs, linteaux blancs à crossettes ; pignon d'enduit beige au-dessus des voisines
    const H = 9.6;
    shell(f, { w: 5.8, floors: 3, eaves: H, brick: 0x93402f, sideBrick: 0x8a4437, tiles: PAL.tileBrown, trim: W2, peak: 13 });
    f.side(5.8, 1).shape([[0, 5.8], [8.5, 5.8], [8.5, H], [4.25, 12.9], [0.85, 11.7], [0, H]], 0.03, 0xcabfa9);
    for (const y of [1.6, 2.1, 4.7, 5.2, 5.7, 7.5, 8, 8.5]) f.rect(0, 5.8, y, y + 0.09, 0.015, PAL.white);
    // travée étroite d'escalier, vitrée sur deux niveaux
    f.rect(0.7, 1.5, 4.2, 8.4, 0.03, PAL.white);
    for (const [a, b] of [[4.3, 5.6], [5.7, 7], [7.1, 8.3]] as const) f.rect(0.8, 1.4, a, b, 0.045, PAL.glass);
    doorAt(f, 0.6, 1, 2.55, PAL.white, { trim: W2 });
    for (const [y, h] of [[1.1, 1.65], [4.25, 1.65], [7.1, 1.55]] as const) {
      windowAt(f, 2.8, y, 1.8, h, { sill: PAL.white });
      f.block(2.5, 4.9, y + h, y + h + 0.32, 0, 0.12, PAL.white);
      for (const a of [2.5, 4.62]) f.rect(a, a + 0.28, y + h - 0.3, y + h, 0.05, PAL.white);
    }
  }],
  [5, (_t, f) => {
    // maison basse orangée, jardinières de béton fleuries, garage beige sous une vigne
    const H = 6.4;
    shell(f, { w: 5, eaves: H, brick: 0x9c513c, trim: W2, roof: 'parapet', plinth: 0xcac3b4 });
    for (const [u, w, c] of [[0.8, 0.8, 0xd06a4a], [2.5, 1.75, 0xe7d9c8]] as const) {
      windowAt(f, u, 4, w, 1.4, { shutter: 1, slats: true, sill: null });
      f.block(u - 0.2, u + w + 0.2, 5.4, 5.53, 0, 0.28, PAL.white);
      f.block(u - 0.3, u + w + 0.3, 3.62, 3.92, 0, 0.42, 0xdcd8cd);
      const n = Math.round(w / 0.3);
      for (let k = 0; k < n; k++) f.shape([[u + k * 0.3 - 0.06, 3.92], [u + k * 0.3 + 0.34, 3.92], [u + k * 0.3 + 0.24, 4.2 + (k % 3) * 0.1], [u + k * 0.3, 4.16 + (k % 2) * 0.12]], 0.33 + (k % 2) * 0.04, k % 3 === 1 ? c : k % 2 ? 0x6f9a45 : 0x7d8f4a);
    }
    f.block(0, 5, 2.85, 3.02, 0, 0.14, 0xdcd8cd);
    doorAt(f, 0.7, 0.95, 2.4, 0x6b4a35);
    garageDoor(f, 2.3, 4.5, 2.5, 0xd8cdb2, 10, 0xb9ae94);
    climber(f, 4.2, 1.5, 3.3, 5.7);
    for (let k = 0; k < 6; k++) f.shape(Array.from({ length: 5 }, (_, i): Pt => [2 + k * 0.42 + 0.26 * Math.cos(i * 1.257 + k), 2.9 + 0.2 * Math.sin(i * 1.257 + k)]), 0.16, k % 2 ? 0x4a7332 : 0x5d8a3c, 'rough');
  }],
  [9, (_t, f) => {
    // longue maison basse de brique orange, larges cadres crème, porte de bois à chevrons
    const H = 6.6;
    const cream = 0xe6dcc6;
    shell(f, { w: 9, eaves: H, brick: 0xa3543b, trim: W2, roof: 'parapet', plinth: 0xddd2bb });
    f.block(0, 9, H - 0.02, H + 0.28, 0, 0.38, PAL.white);
    brackets(f, 0, 9, H, 0xe9e6de, 9);
    framed(f, 1.4, 4, 1.5, 1.55, 1, cream, 0.17);
    framed(f, 4.6, 4.45, 0.9, 1.15, 1, cream, 0.17);
    framed(f, 6.5, 4, 1.8, 1.6, 1, cream, 0.2);
    framed(f, 1.2, 1.15, 1.85, 1.45, 0.55, cream, 0.26);
    // porte et grande baie dans un même cadre
    f.block(4.05, 8.85, 0, 3.02, 0, 0.09, cream);
    f.rect(4.35, 5.85, 0.15, 2.8, 0.1, 0xcfc4ac);
    f.rect(4.62, 5.58, 0.18, 2.5, 0.11, 0x9a5524);
    for (let k = 0; k < 5; k++) {
      const y = 0.3 + k * 0.42;
      for (const [a, b] of [[4.68, 5.1], [5.52, 5.1]] as const) f.shape([[a, y + 0.4], [b, y], [b, y + 0.07], [a, y + 0.47]], 0.12, 0x6a3616);
    }
    f.shape([[4.78, 2.05], [5.42, 2.05], [5.1, 1.72]], 0.125, 0x4a555a);
    f.shape([[5.12, 1.2], [5.45, 0.9], [5.45, 1.5]], 0.125, 0x4a555a);
    f.block(4.45, 5.75, 0, 0.18, 0.09, 0.32, PAL.stone);
    windowAt(f.at(0, 0.09), 6.3, 1.15, 2.25, 1.45, { shutter: 0.5, sill: PAL.white });
    f.rect(8.05, 8.6, 0.25, 0.85, 0.11, 0xb9bdc0);
    for (const u of [1.5, 2.5]) for (let k = 0; k < 3; k++) f.rect(u, u + 0.45, 0.25 + k * 0.13, 0.32 + k * 0.13, 0.06, 0x8a8272);
    f.rect(4.95, 5.2, 3.5, 3.62, 0.02, DARK);
  }],
  [6.5, (_t, f) => {
    // brique rouge, corniche blanche sur corbeaux, garage à quatre vantaux blancs, porte vitrée
    const H = 6.9;
    shell(f, { w: 6.5, eaves: H, brick: 0x934839, tiles: 0x8a4a35, trim: W2, dormer: false, plinth: 0x9c948a });
    f.block(0.9, 3.5, H + 0.3, H + 1.9, -0.9, 0, 0xc9c6bf);
    f.block(0.75, 3.65, H + 1.9, H + 2.05, -1.1, 0.16, PAL.white);
    for (let k = 0; k < 3; k++) f.rect(1.05 + k * 0.8, 1.75 + k * 0.8, H + 0.5, H + 1.7, 0.02, PAL.glass);
    brackets(f, 0, 6.4, H, PAL.white, 9);
    for (const [u, w] of [[0.95, 2.3], [4.75, 1.3]] as const) {
      f.rect(u - 0.1, u + w + 0.1, 5.75, 6.05, 0.025, 0x7f3324);
      windowAt(f, u, 3.95, w, 1.8, { shutter: 1, slats: true, sill: null });
      f.block(u - 0.18, u + w + 0.18, 3.75, 3.92, 0, 0.26, 0x8a857a);
    }
    f.rect(0.5, 3.8, 2.6, 2.9, 0.025, 0x7f3324);
    f.rect(0.7, 3.6, 0.05, 2.6, 0.07, 0xeceae3);
    for (let k = 1; k < 4; k++) f.rect(0.7 + k * 0.725, 0.73 + k * 0.725, 0.05, 2.6, 0.085, 0x9a9890);
    for (let k = 0; k < 4; k++) f.rect(0.82 + k * 0.725, 1.32 + k * 0.725, 1.6, 2.4, 0.08, 0xdad8d0);
    f.rect(4.75, 5.85, 0.15, 2.55, 0.06, PAL.white);
    for (let k = 0; k < 5; k++) f.rect(4.9, 5.7, 0.35 + k * 0.42, 0.66 + k * 0.42, 0.07, DARK);
    f.rect(4.6, 6, 2.55, 2.85, 0.025, 0x7f3324);
    for (const u of [3.75, 6]) f.rect(u, u + 0.45, 0.05, 1.5, 0.06, 0x8d8a80, 'rough');
  }],
];

/** Côté ouest, du sud au nord, jusqu'au grand immeuble crème. */
export const MICHEL_SOUTH_WEST: readonly Build[] = [
  [5, (_t, f) => {
    // brique brun clair, baies cintrées, plante au pied
    const o: Opening = { rise: 0.28, trim: [PAL.cream, 0x8a5a48], sill: STONE };
    shell(f, { w: 5, eaves: 7.2, brick: 0x8f604c, tiles: PAL.tileRed, plinth: STONE });
    doorAt(f, 0.5, 0.95, 2.5, 0x5b3b2a, o);
    windowAt(f, 2.5, 1.1, 1.8, 1.65, o);
    windowAt(f, 0.5, 4.4, 0.9, 1.7, o);
    windowAt(f, 2.6, 4.4, 1.6, 1.7, o);
    f.rect(0, 5, 3.55, 3.7, 0.03, STONE);
    climber(f, 1.95, 1.3, 2.4, 1.7);
  }],
  [5.2, (_t, f) => {
    // brique rouge, glycine entre la baie et la porte
    const soldier = [0x7a3529, 0x9a463a] as const;
    shell(f, { w: 5.2, eaves: 7.3, brick: 0x95463a, tiles: PAL.tileRed, plinth: 0xb9b0a2 });
    windowAt(f, 0.7, 1.05, 1.8, 1.7, { rise: 0.3, shutter: 1, slats: true, frame: 0xd8d2bf, sill: STONE });
    arc(f, 0.7, 2.75, 1.8, 0.3, 0.34, soldier, 11);
    doorAt(f, 3.9, 0.9, 2.5, PAL.white, { rise: 0.2 });
    arc(f, 3.9, 2.5, 0.9, 0.2, 0.3, soldier, 7);
    windowAt(f, 1, 4.35, 1.7, 1.75, { sill: STONE, trim: [STONE, STONE] });
    windowAt(f, 3.95, 4.35, 0.85, 1.75, { sill: STONE, trim: [STONE, STONE] });
    climber(f, 3.1, 1.3, 4.5, 4.9);
    climber(f, 3.4, 1.8, 4.2, 7.2);
  }],
  [5.6, (t, f) => {
    // étroite façade crème, trois hautes baies sombres au second, porte vert sombre
    const H = 10;
    const cream = 0xd8cdb8;
    const wood = 0x3b4f4a;
    shell(f, { w: 5.6, floors: 3, eaves: H, brick: cream, skin: 'none', sideBrick: 0x8c4b3d, tiles: PAL.slate, dormer: false, plinth: 0x555b63 });
    f.block(0, 5.6, 3.35, 3.5, 0, 0.12, 0xe3d9c5);
    f.rect(0.55, 3.15, 0.95, 2.95, 0.03, 0xe6ddca);
    f.rect(0.72, 2.98, 1.05, 2.8, 0.04, wood);
    for (let k = 0; k < 4; k++) {
      f.rect(0.8 + k * 0.54, 1.28 + k * 0.54, 2.2, 2.72, 0.05, 0x7f8f8c);
      f.rect(0.8 + k * 0.54, 1.28 + k * 0.54, 1.13, 2.12, 0.05, 0x8f8468);
    }
    f.block(0.5, 3.2, 0.92, 1.05, 0, 0.16, 0x555b63);
    f.rect(3.85, 5.1, 0.1, 2.95, 0.03, 0xe6ddca);
    doorAt(f, 4, 0.95, 2.8, 0x17352f);
    f.rect(4.2, 4.75, 1.45, 2, 0.08, 0xa8854a);
    const tall = (u: number, y: number, w: number, h: number): void => {
      f.rect(u - 0.1, u + w + 0.1, y, y + h + 0.12, 0.025, 0xe6ddca);
      f.rect(u, u + w, y, y + h, 0.035, wood);
      for (const [a, b] of [[u + 0.08, u + w / 2 - 0.03], [u + w / 2 + 0.03, u + w - 0.08]] as const) f.rect(a, b, y + 0.1, y + h - 0.1, 0.045, 0x6f7f88);
      f.block(u - 0.1, u + w + 0.1, y - 0.12, y, 0, 0.16, 0xe3d9c5);
      for (const v of [0.08, 0.42]) f.rect(u - 0.04, u + w + 0.04, y + v, y + v + 0.05, 0.13, DARK);
      for (let k = 0; k < 6; k++) f.rect(u + (k * (w - 0.04)) / 5, u + 0.04 + (k * (w - 0.04)) / 5, y + 0.08, y + 0.42, 0.12, DARK);
    };
    for (const u of [1.35, 3.1]) tall(u, 4.1, 1.1, 2.2);
    for (const u of [1.25, 2.45, 3.65]) tall(u, 7.4, 0.8, 1.9);
    f.block(0, 5.6, 6.75, 6.95, 0, 0.1, 0xe3d9c5);
    // corniche haute au milieu, basse sur les bords
    f.block(0.9, 4.75, H, H + 0.5, -0.6, 0.45, 0xe3d9c5);
    for (const a of [0, 4.95]) f.block(a, a + 0.65, 9, 9.3, 0, 0.4, 0xe3d9c5);
    for (const u of [1, 2.7]) f.rect(u, u + 0.6, 0.35, 0.7, 0.07, 0x2b2e33);
    yellowBin(t, f, 3.4);
  }],
];

/** Garages bas de l'angle de Berthelot, de gauche (nord) à droite : porte, puis baie basse, volets à lamelles, linteau blanc continu. */
export function lefortSheds(f: Face, w: number): void {
  const brick = 0x874635;
  const H = 3.5;
  f.block(0, w, 0, H, -6, 0, brick, 'brick', true);
  f.block(-0.02, w + 0.02, H, H + 0.14, -6, 0.1, 0x4a4340);
  f.block(0, w, 0, 0.75, 0, 0.05, 0xb99a80);
  f.block(0, w, 2.4, 2.66, 0, 0.12, PAL.white);
  garageDoor(f, 0.3, w - 3.9, 2.4, PAL.white, 10, 0xc9cac8);
  windowAt(f, w - 3, 0.9, 2.6, 1.5, { shutter: 1, slats: true, sill: PAL.white });
}

/** Vieux pavés de grès au bord de la chaussée (aplat, sans relief). */
export function oldSetts(t: Town, ax: Axis, u0: number, u1: number, lat: number, w: number): void {
  const q = [ax.at(u0, lat), ax.at(u1, lat), ax.at(u1, lat + w), ax.at(u0, lat + w)].map(([x, z]) => new THREE.Vector3(x, 0.035, z));
  t.paint.poly(q, 0xa39b8c, UP, 'rubble');
}

/** Tons de brique relevés rue Le Fort, pour les maisons non vues : ni rose ni brique peinte. */
export const LE_FORT_BRICKS = [0x8f5540, 0x74332f, 0x8d4437, 0x99503f, 0x9b4a3b, 0x9f4335] as const;
