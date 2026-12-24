/**
 * Caventou : façades relevées une à une (docs/lieux-3.md §1.6 ter), posées sur la coque nue de `house` (`bare`). `f` va du
 * nord au sud des deux côtés de la rue Caventou. Aucun numéro, aucune plaque, aucune marque.
 */
import * as THREE from 'three';
import { house, type HouseSpec } from './houses';
import { doorAt, Face, type Mass, PAL, UP, windowAt, type Opening } from './kit';
import type { Axis, Town } from './town';

export const W2 = [PAL.white, PAL.white] as const;
export const DARK = 0x23272b;
const GREEN = [0x86b552, 0x9cc766] as const;
const STRIPES = [0x4f93ad, PAL.white] as const;

export type Pt = readonly [number, number];

/** Coque : murs, soubassement, descente, toit. */
export const shell = (f: Face, s: HouseSpec): void => house(f, { depth: 8.5, bands: false, ...s, bare: true });

/** Porte de garage à lames horizontales (`n` > 0) ou verticales (`n` < 0). */
export function garageDoor(f: Face, u0: number, u1: number, h: number, color: number, n: number, line: number = PAL.grey): void {
  f.rect(u0, u1, 0.05, h, 0.07, color); // devant le soubassement (5 cm)
  const k = Math.abs(n);
  for (let i = 1; i < k; i++) {
    if (n > 0) f.rect(u0, u1, (h * i) / k, (h * i) / k + 0.03, 0.085, line);
    else f.rect(u0 + ((u1 - u0) * i) / k, u0 + ((u1 - u0) * i) / k + 0.03, 0.05, h, 0.085, line);
  }
}

/** Fenêtre à linteau de céramique verte, sommiers et clé de pierre blanche. */
function greenWindow(f: Face, u: number, y: number, w: number, h: number, o: Opening = {}): void {
  windowAt(f, u, y, w, h, { rise: 0.2, trim: GREEN, sill: PAL.stone, ...o });
  greenStones(f, u, y + h, w);
}
function greenStones(f: Face, u: number, y: number, w: number): void {
  for (const a of [u - 0.36, u + w + 0.06]) f.rect(a, a + 0.3, y - 0.12, y + 0.3, 0.06, PAL.white);
  f.rect(u + w / 2 - 0.09, u + w / 2 + 0.09, y + 0.16, y + 0.62, 0.065, PAL.white);
}

/** Encadrement blanc à pans coupés, d'un seul tenant. */
export function cutFrame(f: Face, u: number, y: number, w: number, h: number): void {
  f.shape([[u - 0.34, y - 0.1], [u + w + 0.34, y - 0.1], [u + w + 0.34, y + h - 0.2], [u + w - 0.12, y + h + 0.36], [u + 0.12, y + h + 0.36], [u - 0.34, y + h - 0.2]], 0.02, PAL.white);
}

/** « Couronne » blanche dentelée au-dessus d'une baie. */
function crown(f: Face, u: number, y: number, w: number): void {
  const n = 7;
  const s = (w + 0.6) / n;
  for (let i = 0; i < n; i++) {
    const a = u - 0.3 + i * s;
    const up = 0.2 - Math.abs(i - 3) * 0.06;
    f.rect(a, a + s, y + 0.1 + up, y + 0.26 + up, 0.05, PAL.white);
    if (i % 2 === 0) f.shape([[a + s * 0.1, y + 0.1 + up], [a + s * 0.5, y - 0.1 + up], [a + s * 0.9, y + 0.1 + up]], 0.05, PAL.white);
  }
}

/** Lucarne blanche à fronton, dans le brisis d'un toit à la Mansart. */
export function dormer(f: Face, u: number, w: number, H: number, color: number = PAL.white): void {
  f.block(u, u + w, H + 0.3, H + 1.85, -0.9, 0, color);
  f.shape([[u - 0.16, H + 1.85], [u + w + 0.16, H + 1.85], [u + w / 2, H + 2.4]], 0.06, color);
  for (const [a, b] of [[u - 0.16, u + w / 2], [u + w + 0.16, u + w / 2]] as const)
    f.mass.poly([f.p(a, H + 1.85, 0.1), f.p(b, H + 2.42, 0.1), f.p(b, H + 2.42, -1.3), f.p(a, H + 1.85, -1.3)], PAL.tileRed, UP, 'tile');
  const pw = (w - 0.36) / 2;
  for (const a of [u + 0.12, u + 0.24 + pw]) f.rect(a, a + pw, H + 0.55, H + 1.7, 0.02, PAL.glass);
}

/** Feuillage contre un mur : boules écrasées, du pied vers le haut. */
function foliage(t: Town, f: Face, list: ReadonlyArray<readonly [u: number, y: number, r: number]>, out = 0.25): void {
  list.forEach(([u, y, r], i) => {
    const p = f.p(u, y, out);
    t.bush(p.x, p.y, p.z, r * 0.85, r, r * 0.85, [0x4f7a34, 0x5d8a3c, 0x456d30][i % 3]);
  });
}

/** Plante grimpante : tiges, puis touffes de feuilles plates et irrégulières, plus larges vers le haut. */
export function climber(f: Face, u: number, w: number, h: number, seed: number): void {
  const rnd = (k: number): number => {
    const v = Math.sin(seed * 12.99 + k * 78.23) * 43758.55;
    return v - Math.floor(v);
  };
  for (const d of [-0.12, 0.1]) f.shape([[u + d, 0], [u + d + 0.07, 0], [u + d * w * 1.6 + 0.05, h * 0.8], [u + d * w * 1.6, h * 0.8]], 0.03, 0x5a4632);
  const n = Math.round(h * (1.6 + w));
  for (let i = 0; i < n; i++) {
    const g = (i + 0.6) / n;
    const [cu, cy] = [u + (rnd(i) - 0.5) * w * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, g * 0.8 + 0.12))), h * (0.04 + 0.94 * g)];
    const R = 0.24 + rnd(i + 50) * 0.2 * Math.min(1, w);
    const pts = Array.from({ length: 6 }, (_, k): Pt => [cu + R * (0.75 + 0.5 * rnd(i * 7 + k)) * Math.cos((k * Math.PI) / 3 + i), Math.max(0.02, cy + R * (0.75 + 0.5 * rnd(i * 5 + k + 9)) * Math.sin((k * Math.PI) / 3 + i))]);
    f.shape(pts, 0.05 + (i % 4) * 0.035, [0x4a7332, 0x5d8a3c, 0x3d6229][i % 3], 'rough');
  }
}

// ------------------------------------------------------------------ Côté pair (ouest)

/** Garage crème, puis garage bas de brique orangée : quatre petites fenêtres sous un bandeau de béton en arc surbaissé. */
function lowGarages(t: Town, f: Face): void {
  const cream = 0xddd3c2;
  f.block(0, 5.2, 0, 3.3, -7, 0, cream, 'none', true);
  f.block(-0.03, 5.2, 3.3, 3.42, -7, 0.06, 0xb9b2a5);
  garageDoor(f, 1.1, 4.3, 2.15, PAL.white, 5);
  const g = f.at(5.2);
  const conc = 0xbdb6a6;
  g.block(0, 5, 0, 4.1, -7, 0, 0xb4603f, 'brick', true);
  g.block(-0.03, 5.03, 4.1, 4.28, -7, 0.1, 0x6d5a50);
  g.rect(0.1, 4.9, 3.62, 3.72, 0.05, conc);
  // bandeau : linteau en arc, meneaux, vitres sombres
  g.rect(0.1, 4.9, 2.9, 3.62, 0.06, conc);
  g.shape([[0.1, 2.5], [0.9, 2.5], [1.7, 2.75], [1.7, 2.95], [0.1, 2.95]], 0.07, conc);
  g.shape([[1.7, 2.75], [2.5, 2.83], [3.3, 2.75], [3.3, 2.95], [1.7, 2.95]], 0.07, conc);
  g.shape([[3.3, 2.75], [4.1, 2.5], [4.9, 2.5], [4.9, 2.95], [3.3, 2.95]], 0.07, conc);
  for (const [u, w] of [[0.55, 0.72], [1.5, 0.72], [2.4, 0.72], [3.75, 0.95]] as const) g.rect(u, u + w, 3, 3.5, 0.09, 0x39434a);
  g.rect(0.82, 4.05, 0.05, 2.5, 0.03, 0x3f6a5c);
  garageDoor(g, 0.95, 3.9, 2.45, PAL.white, -9, 0xc9cac8);
  foliage(t, g, [[4.5, 0.6, 0.75], [4.75, 1.5, 0.6]], 0.45);
}

/** Haute maison brun-rouge, cintres blancs, petite porte ronde, garage à lamelles sous un store vert, glycine. */
function tallHouse(t: Town, f: Face): void {
  const H = 10.6;
  shell(f, { w: 6.5, floors: 3, eaves: H, depth: 13, brick: 0x74453c, tiles: PAL.slate, trim: W2 });
  garageDoor(f, 0.95, 3.95, 2.55, PAL.white, 8);
  for (const u of [1.35, 2.05, 2.75, 3.3]) f.rect(u, u + 0.3, 2.2, 2.32, 0.1, PAL.grey);
  f.block(0.8, 4.1, 2.62, 2.82, 0, 0.42, 0x1f4a3b); // coffre du store
  f.rect(0.75, 4.15, 2.92, 3.02, 0.03, PAL.white);
  for (const y of [4.15, 7.45]) {
    windowAt(f, 1.3, y, 2.3, 2, { rise: 0.32, trim: W2, shutter: 1, slats: true, sill: PAL.stone });
    for (const u of [1.02, 3.66]) f.rect(u, u + 0.22, y + 1.75, y + 2.1, 0.05, PAL.white);
  }
  for (const y of [5.6, 8.7]) {
    windowAt(f, 4.95, y, 0.72, 1.15, { trim: W2, sill: PAL.stone });
  }
  // porte ronde à claveaux
  const [c, r, y0] = [5.3, 0.46, 1.95];
  const arc = (k: number, q: number): [number, number] => [c + q * Math.cos((Math.PI * k) / 8), y0 + q * Math.sin((Math.PI * k) / 8)];
  f.shape([[c - r, 0.18], [c + r, 0.18], ...Array.from({ length: 9 }, (_, k) => arc(k, r))], 0.04, 0x3a3430);
  for (let k = 0; k < 8; k++) f.shape([arc(k, r), arc(k + 1, r), arc(k + 1, r + 0.3), arc(k, r + 0.3)], 0.06, k % 2 ? 0xdcd8ce : PAL.white);
  f.rect(c - r + 0.06, c + r - 0.06, 0.18, 1.8, 0.05, 0x8d8f8c);
  f.block(c - r - 0.1, c + r + 0.1, 0, 0.18, 0, 0.3, PAL.stone);
  foliage(t, f, [[4.35, 0.7, 0.65], [4.4, 1.6, 0.5], [0.35, 0.8, 0.7], [0.4, 1.8, 0.55]]);
}

/** Voisine rouge de la haute maison, bas de façade sous la glycine. */
function redNeighbour(t: Town, f: Face): void {
  shell(f, { w: 6.4, eaves: 8, brick: 0xab4034, tiles: PAL.tileRed, trim: W2, plinth: 0xcfcac0 });
  windowAt(f, 0.9, 1.1, 2, 1.7, { rise: 0.25, trim: W2, shutter: 1, slats: true });
  doorAt(f, 4.9, 1, 2.5, PAL.white, { rise: 0.25, trim: W2 });
  windowAt(f, 0.9, 4.9, 2, 1.8, { rise: 0.25, trim: W2, shutter: 1, slats: true });
  windowAt(f, 4.4, 4.9, 1.2, 1.8, { rise: 0.25, trim: W2 });
  f.rect(0, 6.4, 3.75, 3.95, 0.03, PAL.white);
  foliage(t, f, [[-0.2, 0.7, 0.75], [0.7, 1.1, 0.85], [1.7, 0.8, 0.8], [2.7, 1.3, 0.85], [3.7, 0.8, 0.75], [0.2, 1.9, 0.75], [1.3, 2.2, 0.8], [2.3, 2.4, 0.75], [3.3, 2.1, 0.7], [1.8, 3, 0.5]], 0.05);
  climber(f, 0.4, 3.2, 3.9, 2.3);
  climber(f, 3, 3, 4.1, 6.4);
}

const EVEN: ReadonlyArray<readonly [number, (t: Town, f: Face) => void]> = [
  [6.4, redNeighbour],
  [5.6, (_t, f) => {
    // raccord non relevé : maison courante
    house(f, { w: 5.6, eaves: 7.2, brick: 0x8c4b3d, trim: [PAL.cream, PAL.stone], rise: 0.2, tiles: PAL.tileRed, bands: true, doorLeft: true, shutters: [1, 0, 0.45], door: 0x5b3b2a });
  }],
  [5.6, (_t, f) => {
    // brique orangée, toit de tuiles, linteaux pâles
    house(f, { w: 5.6, eaves: 6.9, brick: 0xa9573f, trim: [PAL.cream, 0xa9573f], rise: 0.16, tiles: 0xb85a30, bands: true, doorLeft: false, shutters: [0, 0, 0], door: PAL.white });
  }],
  [5.4, (_t, f) => {
    // brique brune, store ocre à l'étage, porte de garage cintrée, plante grimpante
    shell(f, { w: 5.4, eaves: 7, brick: 0x84503f, tiles: 0xa8512f });
    windowAt(f, 0.6, 0.12, 2.3, 2.3, { rise: 0.3, trim: [PAL.stone, 0x84503f], shutter: 1, slats: true, sill: null });
    doorAt(f, 3.9, 0.95, 2.45, 0x5b3b2a, { rise: 0.2, trim: [PAL.stone, 0x84503f] });
    windowAt(f, 2.6, 4.5, 1.6, 1.7, { rise: 0.22, trim: [PAL.stone, 0x84503f], shutter: 0, glass: 0xc58a35 });
    f.rect(0, 5.4, 3.7, 3.82, 0.03, PAL.stone);
    climber(f, 3.35, 1.1, 4.6, 5.1);
  }],
  [5.4, (_t, f) => {
    // « couronnes » dentelées
    shell(f, { w: 5.4, eaves: 7.2, brick: 0x96453b, tiles: 0xc0602f, plinth: 0x5d6468 });
    windowAt(f, 0.8, 1.15, 1.9, 1.65, { shutter: 0.72, sill: PAL.white });
    crown(f, 0.8, 2.85, 1.9);
    doorAt(f, 3.9, 0.95, 2.5, PAL.white);
    crown(f, 3.9, 2.55, 0.95);
    windowAt(f, 0.85, 4.75, 1.8, 1.6, { shutter: 1, slats: true, sill: PAL.white });
    crown(f, 0.85, 6.38, 1.8);
    crown(f, 3.9, 6.2, 0.9);
    f.rect(3.95, 4.75, 4.9, 6.15, 0.02, 0x86392f, 'brick');
  }],
  [6, (_t, f) => {
    // encadrements blancs à pans coupés
    shell(f, { w: 6, eaves: 7.2, brick: 0x9c4038, tiles: 0x4a4340, plinth: 0xc9c3b6 });
    cutFrame(f, 2.7, 1.1, 2.3, 1.75);
    windowAt(f, 2.7, 1.1, 2.3, 1.75, { shutter: 1, slats: true, sill: PAL.stone });
    cutFrame(f, 0.6, 0.6, 1, 2.05);
    doorAt(f, 0.6, 1, 2.5, 0x9a9da0);
    f.rect(0, 6, 1.95, 2.12, 0.015, PAL.white);
    f.rect(0, 6, 3.72, 3.84, 0.03, PAL.stone);
    windowAt(f, 2.9, 4.65, 2, 1.75, { shutter: 1, slats: true, sill: PAL.stone, trim: W2, jambs: true });
    windowAt(f, 0.7, 4.65, 0.9, 1.75, { shutter: 1, slats: true, sill: PAL.stone, trim: W2, jambs: true });
    f.rect(0, 6, 6.35, 6.55, 0.015, PAL.white);
  }],
  [6.4, (t, f) => {
    // trois niveaux nus, volets blancs, porte blanche, buisson
    shell(f, { w: 6.4, floors: 3, eaves: 9.8, brick: 0x8e4238, roof: 'parapet', plinth: 0xbdb7aa });
    windowAt(f, 2.9, 1.2, 2.5, 1.8, { shutter: 0.6, trim: W2, sill: PAL.stone, panes: 3 });
    doorAt(f, 0.8, 1.05, 2.5, PAL.white);
    for (const y of [4.3, 7.3]) {
      windowAt(f, 3, y, 2.2, 1.7, { shutter: 1, slats: true, trim: W2, sill: PAL.stone });
      windowAt(f, 0.95, y - 0.3, 0.85, 1.7, { trim: W2, sill: PAL.stone });
    }
    foliage(t, f, [[2.35, 0.65, 0.7], [2.5, 1.4, 0.5]], 0.5);
  }],
  [6.2, (t, f) => {
    // façade moderne à cadres noirs
    shell(f, { w: 6.2, floors: 3, eaves: 9.4, brick: 0x8f5043, roof: 'parapet' });
    const black = (u: number, y: number, w: number, h: number, sh: number): void => {
      f.block(u - 0.16, u + w + 0.16, y - 0.16, y + h + 0.16, 0, 0.1, DARK);
      f.rect(u, u + w, y, y + h, 0.11, sh ? PAL.white : PAL.glass);
      if (sh && sh < 1) f.rect(u, u + w, y, y + h * (1 - sh), 0.12, PAL.glass);
      f.rect(u + w / 2 - 0.05, u + w / 2 + 0.05, y, y + h * (1 - sh * 0.99), 0.13, DARK);
    };
    black(0.7, 1.1, 2.8, 1.6, 0.8);
    black(0.7, 4.2, 2.8, 1.6, 0.6);
    black(0.7, 7.2, 2.8, 1.5, 0.5);
    black(4.4, 4.2, 1.1, 1.6, 0);
    black(4.4, 7.2, 1.1, 1.5, 0);
    f.block(4.1, 5.7, 0.05, 2.75, 0, 0.12, DARK);
    f.rect(4.35, 5.3, 0.15, 2.5, 0.13, PAL.white);
    for (const [u, lid] of [[1.2, 0xe3b52f], [1.95, 0x3b3f45]] as const) t.bin(f.p(u, 0, 0.55).x, f.p(u, 0, 0.55).z, Math.atan2(f.n.x, f.n.z), lid);
  }],
];

/** Côté pair, du garage crème (u = 33,3) au hangar (u = 97). */
export function evenSide(t: Town, C: Axis, lat: number): void {
  lowGarages(t, C.face(t.mass, 33.3, 43.5, lat));
  tallHouse(t, C.face(t.mass, 43.5, 50, lat));
  let u = 50;
  for (const [w, build] of EVEN) {
    build(t, C.face(t.mass, u, u + w, lat));
    u += w;
  }
}

// ------------------------------------------------------------------ Côté impair (est)

/** Brique rose à linteaux verts : `vine` = plante grimpante autour de la porte de droite. */
function greenHouse(t: Town, f: Face, w: number, vine: boolean): void {
  const H = 6.9;
  shell(f, { w, eaves: H, brick: vine ? 0xa8654f : 0xa25c48, tiles: 0xa04a30, plinth: vine ? 0x8f9090 : 0xb3ab9c, dormer: false });
  dormer(f, w / 2 - 0.75, 1.5, H);
  const [win, door] = vine ? [1.3, w - 1.25] : [2.7, 0.45];
  f.rect(0, w, 2.62, 2.74, 0.02, PAL.cream);
  for (const y of [3.75, 5.95]) f.rect(0, w, y, y + 0.1, 0.02, PAL.cream);
  if (vine) greenWindow(f, win, 1.1, 1.9, 1.65);
  else {
    greenWindow(f, win, 1.1, 2, 1.65);
    f.rect(win + 0.06, win + 1.94, 1.75, 2.78, 0.075, 0x8a4a2e); // volet brun
  }
  greenWindow(f, win + 0.05, 4.45, 1.8, 1.6);
  doorAt(f, door, 0.95, 2.45, PAL.white, { rise: 0.16, trim: GREEN });
  greenStones(f, door, 2.63, 0.95);
  if (!vine) return;
  // losange de briques claires à l'étage
  for (const [a, b, y0, y1] of [[4.42, 4.5, 4.3, 5.7], [4.9, 4.98, 4.3, 5.7], [4.25, 5.15, 4.62, 4.7], [4.25, 5.15, 5.3, 5.38], [4.6, 4.8, 4.9, 5.1]] as const) f.rect(a, b, y0, y1, 0.03, PAL.cream);
  const u = door - 0.45;
  foliage(t, f, [[u, 0.5, 0.6], [u - 0.05, 1.2, 0.55], [u, 1.95, 0.5], [u - 0.05, 2.7, 0.5], [u - 0.25, 3.35, 0.5], [u - 0.8, 3.65, 0.42], [u - 1.4, 3.75, 0.36]], 0.12);
}

const ODD: ReadonlyArray<readonly [number, (t: Town, f: Face) => void]> = [
  [4.8, (_t, f) => {
    // brique rayée de blanc, large garage gris
    shell(f, { w: 4.8, eaves: 6.8, brick: 0x99604c, tiles: PAL.tileBrown });
    for (let k = 0; k < 7; k++) f.rect(0, 4.8, 0.7 + k * 0.42, 0.86 + k * 0.42, 0.02, PAL.cream);
    f.rect(0.5, 4.2, 0.05, 2.95, 0.03, PAL.cream);
    garageDoor(f, 0.7, 4, 2.55, 0xcfd0cd, 6);
    windowAt(f, 1.3, 4.5, 2.1, 1.6, { trim: [PAL.cream, PAL.cream], shutter: 0.4 });
  }],
  [5.6, (t, f) => greenHouse(t, f, 5.6, false)],
  [5.4, (t, f) => greenHouse(t, f, 5.4, true)],
  [8, (t, f) => {
    // brun-violet, trois niveaux : deux portes au centre, baies arrondies, garde-corps
    const H = 9.7;
    shell(f, { w: 8, floors: 3, eaves: H, brick: 0x6b4442, tiles: 0x7a4034, plinth: 0xa39c91 });
    const o: Opening = { rise: 0.3, trim: [PAL.cream, PAL.stone], sill: PAL.stone };
    windowAt(f, 0.7, 1.1, 2, 1.65, o);
    windowAt(f, 5.5, 1.1, 1.8, 1.65, { ...o, shutter: 0.55 });
    for (const u of [3.05, 4.35]) doorAt(f, u, 0.85, 2.75, 0x2f3038, { trim: [PAL.stone, PAL.stone] });
    for (const y of [4.1, 7]) {
      for (const [u, w, fr] of [[0.8, 1.7, 0x5b2f2c], [5.6, 1.5, PAL.white]] as const) {
        windowAt(f, u, y, w, 1.7, { trim: [PAL.stone, PAL.stone], frame: fr, sill: PAL.stone });
        for (let k = 0; k < 2; k++) if (u < 1) f.rect(u, u + w, y + 0.15 + k * 0.3, y + 0.2 + k * 0.3, 0.12, DARK);
      }
    }
    windowAt(f, 3.2, 4.5, 0.65, 1.2, { rise: 0.3, trim: [PAL.cream, PAL.stone], sill: PAL.stone });
    windowAt(f, 4.55, 4.5, 0.65, 1.2, { rise: 0.3, trim: [PAL.cream, PAL.stone], sill: PAL.stone, frame: 0x6b4442, glass: 0x7d5250 });
    for (const y of [3.45, 6.45]) f.rect(0, 8, y, y + 0.1, 0.02, 0x8a5a52);
    foliage(t, f, [[5.35, 1.4, 0.45], [5.6, 0.7, 0.4]], 0.4);
  }],
  [5, (_t, f) => {
    // façade peinte saumon
    shell(f, { w: 5, eaves: 6.7, brick: 0xd4806a, skin: 'none', sideBrick: 0x8c4b3d, tiles: 0xa8512f, plinth: 0xb9705c });
    doorAt(f, 0.6, 0.95, 2.4, 0x3b3f45, { rise: 0.18, trim: [0xdd9580, 0xdd9580] });
    windowAt(f, 2.4, 1, 1.7, 1.55, { shutter: 0.5, trim: [0xdd9580, 0xdd9580], sill: PAL.white });
    for (const u of [0.7, 2.7]) windowAt(f, u, 4.3, 1.1, 1.6, { rise: 0.12, trim: [0xdd9580, 0xdd9580], sill: PAL.stone });
    f.rect(0, 5, 3.55, 3.68, 0.03, 0xc06f5b);
  }],
  [5.2, (_t, f) => {
    house(f, { w: 5.2, eaves: 6.9, brick: 0x7f4a40, trim: [PAL.cream, PAL.stone], rise: 0.18, tiles: PAL.tileRed, bands: true, doorLeft: true, shutters: [0, 0.45, 0], door: 0x2b3550 });
  }],
  [6, (_t, f) => {
    // damier sous le toit, tirets bleus, linteaux rayés
    const H = 7.5;
    shell(f, { w: 6, eaves: H, brick: 0x8a4840, tiles: PAL.tileBrown, plinth: 0xd9d6cd });
    f.rect(0, 6, H - 0.7, H - 0.08, 0.02, 0x7a3c35);
    for (let i = 0; i < 20; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 && i % 7 !== 6) f.rect(i * 0.3, i * 0.3 + 0.3, H - 0.66 + j * 0.29, H - 0.37 + j * 0.29, 0.035, PAL.white);
    for (const y of [2.05, 3.75, 5.3]) for (let u = 0.1; u < 5.8; u += 0.6) f.rect(u, u + 0.34, y, y + 0.09, 0.022, 0x9cc8c8);
    const o: Opening = { rise: 0.24, trim: STRIPES, sill: PAL.white };
    windowAt(f, 3.2, 1.15, 2.1, 1.75, { ...o, panes: 3 });
    windowAt(f, 3.4, 4.35, 1.7, 1.6, { ...o, shutter: 0.75 });
    windowAt(f, 0.65, 4.35, 0.95, 1.6, { ...o, shutter: 0.75 });
    f.rect(0.45, 1.8, 2.62, 2.92, 0.05, PAL.white);
    doorAt(f, 0.6, 1, 2.35, 0xf0efe9);
    climber(f, 2.4, 1.6, 2.9, 7.7);
  }],
  [5.4, (_t, f) => {
    // immeuble étroit de brique orange vif, rez-de-chaussée blanc, garage noir
    const H = 9.6;
    shell(f, { w: 5.4, floors: 3, eaves: H, brick: 0xc65a30, sideBrick: 0x8c4b3d, roof: 'parapet' });
    f.block(0, 5.4, 0, 3.05, 0, 0.07, 0xe9e5dc);
    f.block(-0.02, 5.42, 3.05, 3.2, 0, 0.16, 0xbdb7aa);
    f.rect(0.45, 3.35, 0.05, 2.7, 0.08, DARK);
    for (let k = 1; k < 5; k++) f.rect(0.45, 3.35, k * 0.54, k * 0.54 + 0.03, 0.09, 0x3d444a);
    f.rect(4.05, 5, 0.12, 2.7, 0.08, 0x30363b);
    f.rect(4.2, 4.25, 0.9, 2, 0.1, 0xb9bdc0);
    f.block(3.5, 3.85, 1.3, 1.6, 0.07, 0.17, DARK);
    for (const y of [4.45, 7.05]) {
      windowAt(f, 1.35, y, 2.5, 1.55, { shutter: 0.85, sill: null });
      for (const v of [y - 0.16, y + 1.6]) f.block(1, 4.2, v, v + 0.13, 0, 0.16, 0xe9e1cf);
    }
  }],
  [4, (_t, f) => {
    // garage à fronton décroché, portes de bois blanc à six carreaux
    f.block(0, 4, 0, 3.3, -6, 0, 0x86493f, 'brick', true);
    f.block(0.6, 3.4, 3.3, 3.62, -0.3, 0, 0x86493f, 'brick', true);
    for (const [a, b, y] of [[-0.03, 0.6, 3.3], [3.4, 4.03, 3.3], [0.55, 3.45, 3.62]] as const) f.block(a, b, y, y + 0.1, -0.35, 0.08, 0x5d3a34);
    f.rect(0.4, 3.6, 2.6, 2.85, 0.05, PAL.white);
    garageDoor(f, 0.6, 3.4, 2.58, 0xeeebe2, -7, 0xc7c2b6);
    for (let k = 0; k < 6; k++) f.rect(0.7 + k * 0.45, 1.05 + k * 0.45, 1.98, 2.42, 0.1, 0x46525a);
  }],
  [4.6, (_t, f) => {
    // mur à haie sur soubassement gris, et la maison basse en retrait
    const g = 0x7f8488;
    f.block(0, 4.6, 0, 1, -0.3, 0, 0x9a9ea0, 'none', true);
    for (let k = 0; k <= 3; k++) f.block(k * 1.42, k * 1.42 + 0.3, 1, 1.75, -0.3, 0.02, g, 'none', true);
    f.block(-0.03, 4.63, 0.95, 1.05, -0.34, 0.06, g);
    f.block(0.05, 4.55, 1.05, 2.35, -0.95, -0.12, 0x4f7834, 'rough', true);
    for (let k = 0; k < 3; k++) f.shape([[k * 1.42 + 0.34, 1.05], [k * 1.42 + 1.38, 1.05], [k * 1.42 + 1.2, 2.1], [k * 1.42 + 0.5, 1.95]], -0.1, 0x5f8a3e, 'rough');
    const h = f.at(0, -4);
    h.block(0, 4.6, 0, 3.9, -4.5, 0, 0x7d4a40, 'brick', true);
    windowAt(h, 1.6, 2.2, 1.6, 1.2, { shutter: 1, slats: true });
    f.mass.poly([h.p(-0.1, 3.8, 0.35), h.p(4.6, 3.8, 0.35), h.p(4.6, 5.9, -2.3), h.p(-0.1, 5.9, -2.3)], PAL.tileBrown, h.n.clone().add(UP), 'tile');
    f.mass.poly([h.p(-0.1, 3.8, -4.7), h.p(4.6, 3.8, -4.7), h.p(4.6, 5.9, -2.3), h.p(-0.1, 5.9, -2.3)], PAL.tileBrown, UP, 'tile');
    h.side(0, -1).shape([[0, 3.8], [4.5, 3.8], [2.3, 5.85]], 0, 0x7d4a40, 'brick');
  }],
];

/** Côté impair, du grand pignon (u = 40) à la maison d'angle (u = 94). */
export function oddSide(t: Town, C: Axis, lat: number): void {
  let u = 40;
  for (const [w, build] of ODD) {
    build(t, C.face(t.mass, u, u + w, lat));
    u += w;
  }
}

// ------------------------------------------------------------------ Fonds de rue

/** Au bout de la rue Le Fort : maison gris-bleu à portes de bois, puis immeuble blanc à balcons noirs et attique sombre. */
export function blueGreyEnd(f: Face): number {
  const H = 7.8;
  shell(f, { w: 5.8, eaves: H, brick: 0x98a3b5, skin: 'none', sideBrick: 0x8c4b3d, tiles: 0xb5532e, plinth: 0x7f8a9b, dormer: false });
  dormer(f, 0.8, 1.3, H);
  dormer(f, 3.6, 1.3, H);
  const o: Opening = { rise: 0.14, trim: [0xc9d0da, 0xc9d0da], sill: PAL.white };
  for (const u of [0.7, 3.5]) windowAt(f, u, 4.6, 1.5, 1.7, o);
  windowAt(f, 0.7, 1.1, 1.5, 1.65, o);
  for (const u of [2.75, 4.05]) doorAt(f, u, u > 3 ? 1.4 : 0.9, 2.6, 0xa8672f, { rise: 0.14, trim: o.trim });
  f.rect(0, 5.8, 3.75, 3.9, 0.03, 0xc9d0da);
  const g = f.at(5.8);
  const w = 12;
  g.block(0, w, 0, 2.9, -8, 0, 0x8a6f5e, 'brick', true);
  g.block(0, w, 2.9, 8.6, -8, 0, 0xe9e9e6, 'none', true);
  g.block(0.2, w - 0.2, 8.6, 10.9, -8, -0.7, 0x4a4f57, 'none', true);
  for (const u of [0.8, 3.6, 7.4, 9.8]) g.rect(u, u + 1.1, 9, 10.3, -0.67, PAL.glass);
  for (const y of [3.2, 6]) {
    g.block(1, 5.2, y - 0.12, y, 0, 0.9, 0x3a3f46);
    g.rect(1.2, 5, y, y + 2, 0.03, 0x5b666f);
    for (let k = 0; k <= 10; k++) g.rect(1 + k * 0.41, 1.06 + k * 0.41, y, y + 0.95, 0.88, 0x2a2c30);
    g.block(1, 5.2, y + 0.95, y + 1.02, 0.84, 0.9, 0x2a2c30);
    for (const u of [6.6, 9.4]) windowAt(g, u, y + 0.35, 1.7, 1.5, { frame: 0x3a3f46, sill: null });
  }
  g.rect(0.6, 3, 0.05, 2.4, 0.03, 0x3a3f46);
  g.rect(5, 10.8, 0.9, 2.2, 0.03, 0x59636b);
  return 5.8 + w;
}

/** Angle est de la rue Le Fort et d'Abélard : garages bas de brique, deux portes blanches ; `g` va d'Abélard vers le sud. */
export function cornerGarages(g: Face, w: number, d: number): void {
  const H = 3.5;
  g.block(0, w, 0, H, -d, 0, 0x8d4b3d, 'brick', true);
  g.block(-0.05, w + 0.05, H, H + 0.2, -d - 0.05, 0.1, 0x6b4038);
  for (const [a, b, h] of [[1, 2.9, 2.25], [3.8, w - 0.5, 2.5]] as const) {
    garageDoor(g, a, b, h, 0xecebe6, b - a > 2 ? 7 : -5);
    g.block(a - 0.2, b + 0.2, h, h + 0.24, 0, 0.1, 0xb9b6ad);
  }
  g.rect(0, w, 0, 0.2, 0.03, PAL.grey);
}

/** Clôture de plaques de béton gris entre poteaux, lierre par-dessus. */
export function concreteFence(f: Face, w: number, ivy: readonly number[]): void {
  f.block(0, w, 0, 2.1, -0.12, 0, 0xaaa69b, 'none', true);
  for (const y of [0.52, 1.04, 1.56]) f.rect(0, w, y, y + 0.03, 0.01, 0x8d897f);
  for (let u = 0; u <= w; u += 2) f.block(u, u + 0.16, 0, 2.3, -0.16, 0.06, 0xa39e92, 'none', true);
  for (const u of ivy) {
    // retombée depuis la crête
    f.shape([[u - 1.1, 2.18], [u - 0.7, 1.55], [u - 0.2, 1.75], [u + 0.3, 1.2], [u + 0.7, 1.65], [u + 1.2, 2.18]].reverse() as unknown as Pt[], 0.09, 0x6b8f3a, 'rough');
    f.block(u - 1.1, u + 1.2, 2.08, 2.34, -0.25, 0.16, PAL.ivy, 'rough', true);
  }
}

// ------------------------------------------------------------------ Van

/** Grand van gris garé : boîte longue et haute, capot court, trois vitres latérales, porte coulissante, barres de toit. */
export function greyVan(m: Mass, x: number, z: number, yaw: number): void {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const P = (a: number, y: number, l: number): THREE.Vector3 => new THREE.Vector3(x + a * cos + l * sin, y, z - a * sin + l * cos);
  const D = (a: number, y: number, l: number): THREE.Vector3 => new THREE.Vector3(a * cos + l * sin, y, -a * sin + l * cos);
  const box = (w: number, h: number, l: number, a: number, y: number, c: number, color: number): void => {
    const g = new THREE.BoxGeometry(w, h, l);
    const p = P(a, y, c);
    m.add(g, new THREE.Matrix4().makeRotationY(yaw).setPosition(p.x, p.y, p.z), color);
  };
  const [body, shade, glass, trim] = [0xa4a7ac, 0x7d8186, 0x252c33, 0x3a3e43];
  /** Demi-largeur : flancs droits jusqu'à la ceinture, puis rentrants. */
  const half = (y: number): number => (y <= 1.2 ? 0.95 : 0.95 - (y - 1.2) * 0.15);
  const side = (pts: readonly Pt[], c: number, e = 0): void => {
    for (const s of [-1, 1]) m.poly(pts.map(([l, y]) => P(s * (half(y) + e), y, l)), c, D(s, 0, 0));
  };
  const across = (a: Pt, b: Pt, c: number, n: THREE.Vector3, inset = 0): void => {
    const [ha, hb] = [half(a[1]) - inset, half(b[1]) - inset];
    m.poly([P(-ha, a[1], a[0]), P(ha, a[1], a[0]), P(hb, b[1], b[0]), P(-hb, b[1], b[0])], c, n);
  };
  side([[-2.46, 0.34], [2.46, 0.34], [2.48, 0.78], [2.36, 1.02], [1.74, 1.2], [-2.44, 1.2]], body);
  side([[-2.44, 1.2], [1.74, 1.2], [0.98, 1.92], [-2.24, 1.94], [-2.38, 1.7]], body);
  const F = D(0, 0.4, 1);
  const B = D(0, 0.1, -1);
  across([2.46, 0.34], [2.48, 0.78], body, F);
  across([2.48, 0.78], [2.36, 1.02], body, F);
  across([2.36, 1.02], [1.74, 1.2], body, D(0, 1, 0.3));
  across([1.74, 1.2], [0.98, 1.92], body, F);
  across([1.7, 1.26], [1.04, 1.885], glass, F, 0.08);
  across([0.98, 1.92], [-2.24, 1.94], body, UP);
  across([-2.24, 1.94], [-2.38, 1.7], body, B);
  across([-2.38, 1.7], [-2.44, 1.2], body, B);
  across([-2.44, 1.2], [-2.46, 0.34], body, B);
  // pare-brise et lunette décollés de la tôle
  {
    const q = (a: Pt, b: Pt, o: number): void => {
      const [ha, hb] = [half(a[1]) - 0.1, half(b[1]) - 0.1];
      m.poly([P(-ha, a[1], a[0] + o), P(ha, a[1], a[0] + o), P(hb, b[1], b[0] + o), P(-hb, b[1], b[0] + o)], glass, o > 0 ? F : B);
    };
    q([1.7, 1.25], [1.06, 1.86], 0.025);
    q([-2.43, 1.24], [-2.385, 1.68], -0.02);
  }
  // trois vitres latérales, montants gris entre elles
  side([[0.36, 1.25], [1.52, 1.25], [0.98, 1.76], [0.36, 1.76]], glass, 0.012);
  side([[-0.96, 1.25], [0.24, 1.25], [0.24, 1.76], [-0.96, 1.76]], glass, 0.012);
  side([[-2.26, 1.25], [-1.08, 1.25], [-1.08, 1.76], [-2.2, 1.76]], glass, 0.012);
  // porte coulissante : joints et rail ; poignées ; bas de caisse
  for (const l of [0.3, -1.02]) side([[l - 0.015, 0.45], [l + 0.015, 0.45], [l + 0.015, 1.22], [l - 0.015, 1.22]], shade, 0.008);
  side([[1.36, 0.8], [1.39, 0.8], [1.39, 1.2], [1.36, 1.2]], shade, 0.008);
  side([[-2.3, 1.08], [-1.02, 1.08], [-1.02, 1.12], [-2.3, 1.12]], trim, 0.01);
  for (const l of [0.42, 0.02]) side([[l, 0.98], [l + 0.18, 0.98], [l + 0.18, 1.03], [l, 1.03]], shade, 0.02);
  side([[-2.44, 0.34], [2.44, 0.34], [2.44, 0.46], [-2.44, 0.46]], trim, 0.012);
  for (const s of [-1, 1]) {
    for (const l of [1.52, -1.5]) {
      const g = new THREE.CylinderGeometry(0.34, 0.34, 0.2, 12);
      const r = new THREE.Matrix4().makeRotationY(yaw).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2));
      const p = P(s * 0.88, 0.34, l);
      m.add(g, r.clone().setPosition(p.x, p.y, p.z), 0x17181b);
      const h = P(s * 0.985, 0.34, l);
      m.poly(Array.from({ length: 8 }, (_, k) => new THREE.Vector3(h.x + 0.2 * Math.cos((k * Math.PI) / 4) * sin, h.y + 0.2 * Math.sin((k * Math.PI) / 4), h.z + 0.2 * Math.cos((k * Math.PI) / 4) * cos)), 0xb9bdc0, D(s, 0, 0));
      // passage de roue
      m.poly(Array.from({ length: 7 }, (_, k) => P(s * 0.957, 0.34 + 0.43 * Math.sin((k * Math.PI) / 6), l + 0.43 * Math.cos((k * Math.PI) / 6))), trim, D(s, 0, 0));
    }
    m.poly([P(s * 0.5, 0.79, 2.495), P(s * 0.93, 0.79, 2.495), P(s * 0.93, 0.98, 2.4), P(s * 0.5, 0.98, 2.4)], 0xf4f3e6, F);
    m.poly([P(s * 0.957, 0.8, 2.47), P(s * 0.957, 0.8, 2.2), P(s * 0.957, 0.98, 2.28), P(s * 0.957, 0.98, 2.38)], 0xf4f3e6, D(s, 0, 0));
    box(0.14, 0.62, 0.06, s * 0.84, 1.18, -2.43, 0xb3262a);
    box(0.2, 0.2, 0.12, s * 1.03, 1.3, 1.32, trim);
    m.tube(P(s * 0.74, 2, 0.8), P(s * 0.74, 2, -2.05), 0.028, 0xd5d8da, 5);
    for (const l of [0.7, -0.65, -1.95]) box(0.05, 0.1, 0.12, s * 0.74, 1.96, l, 0xc3c6c9);
  }
  box(1.8, 0.2, 0.08, 0, 0.44, 2.46, trim);
  box(1.8, 0.2, 0.08, 0, 0.44, -2.47, trim);
  box(1, 0.1, 0.04, 0, 0.74, 2.48, trim);
  box(0.03, 0.72, 0.03, 0, 0.84, -2.465, shade); // battants arrière
}
