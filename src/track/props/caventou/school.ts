/**
 * Caventou : l'école de plain-pied de la rue d'Arsonval, longue façade parallèle à la barre, dans le repère `ecole` de la
 * rue (u vers le nord, lat vers l'est, piste à lat = 2). Trois murs peints (fresque.ts), jardin d'entrée au nord ;
 * derrière, pelouse et arbres seulement. Aucun enfant sur le circuit normal.
 */
import * as THREE from 'three';
import type { Murals } from './fresque';
import { Face, PAL } from './kit';
import type { P2 } from './layout';
import { STREET, type Axis, type Town } from './town';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const A = STREET.ecole;

const TURQUOISE = 0x23a79c;
const WHITE = 0xf1efe8;
const MOSS = 0x8a9a5b;
const PLUM = 0x6f4a4c;
const CURTAIN = 0x4f86b8;

/** Longue façade sur la rue : bouts et alignement ; jardin d'entrée derrière sa grille, au nord. */
export const SCHOOL = { u0: -6, u1: 126 } as const;
export const STREET_LAT = 15.1;
export const LAWN = { u0: 126, u1: 146.5, fence: 15 } as const;

/** Bloc dans le repère de la rue. */
export function block(t: Town, u0: number, u1: number, l0: number, l1: number, y0: number, y1: number, color: number, top: number = PAL.grey, ax: Axis = STREET.arsonval): void {
  t.prism([ax.at(u0, l0), ax.at(u1, l0), ax.at(u1, l1), ax.at(u0, l1)], y0, y1, color, 'none', top);
}

/** Façade à grandes baies : soubassement de brique violacée, vitrages à cadre blanc, rideaux, bandeau de toit. */
function bays(f: Face, w: number, o: { h: number; fascia: number; low?: number; sill?: number; curtain?: number; panels?: readonly number[]; door?: number }): void {
  const { h, low = 0.45, sill = 1 } = o;
  f.rect(0, w, 0, h, 0, WHITE);
  f.rect(0, w, 0, low, 0.03, PLUM, 'brick');
  const n = Math.max(1, Math.round(w / 3.2));
  const p = w / n;
  const top = h - 0.85;
  for (let k = 0; k < n; k++) {
    const u = k * p;
    const panel = o.panels?.[k % o.panels.length];
    if (panel) f.rect(u + 0.15, u + p - 0.15, low, sill, 0.03, panel);
    const door = k === o.door;
    f.rect(u + 0.15, u + p - 0.15, door ? 0.1 : sill, top, 0.04, PAL.white);
    for (const d of [0, 1]) f.rect(u + 0.25 + (d * (p - 0.4)) / 2, u + 0.15 + ((d + 1) * (p - 0.4)) / 2, door ? 0.3 : sill + 0.1, top - 0.1, 0.05, d === k % 2 ? (o.curtain ?? CURTAIN) : PAL.glass);
  }
  f.block(-0.2, w + 0.2, h - 0.7, h, 0, 0.55, o.fascia);
}

export function buildSchool(t: Town, art: Murals): void {
  t.mass.keep(() => facade(t, art));
  blades(t);
  garden(t);
}

const DEPTH = 14;
const H = 5.4;
/** Murs peints : milieu et largeur, dans l'ordre de la course. */
export const PAINTED = [['oiseaux', 9.5, 21.6], ['chenille', 60, 21.6], ['ronds', 112, 21.6]] as const;

/** Façade d'un seul tenant : murs peints et classes à grandes baies en alternance, ressauts et bandeaux de couleur. */
function facade(t: Town, art: Murals): void {
  const { u0, u1 } = SCHOOL;
  const m = t.mass;
  block(t, u0, u1, STREET_LAT, STREET_LAT + DEPTH, 0, H, WHITE, 0x9b9c98, A);
  const face = (a: number, b: number): Face => Face.on(m, A.at(a, STREET_LAT), A.at(b, STREET_LAT), A.at((a + b) / 2, 0));
  const parts = [
    [-6, 23, TURQUOISE, true], [23, 47, 0xe9e7df, false], [47, 73, TURQUOISE, true], [73, 99, 0xe9e7df, false], [99, 126, TURQUOISE, true],
  ] as const;
  for (const [i, [a, b, c, wall]] of parts.entries()) {
    const f = face(a, b).at(0, 0.02);
    if (wall) painted(f, b - a, H, c);
    else bays(f, b - a, { h: H, fascia: c, panels: i === 1 ? [WHITE, MOSS, PAL.grey] : [PAL.grey, TURQUOISE, WHITE], low: 0.5, sill: 1.3, door: i === 1 ? 4 : 3 });
    // pilier de brique entre deux travées
    if (i) face(a - 0.3, a + 0.3).block(0, 0.6, 0, H + 0.3, 0, 0.6, PLUM, 'brick');
  }
  for (const [id, u, w] of PAINTED) {
    const f = face(u - w / 2, u + w / 2);
    art.wall(id, f.p(w / 2, 1.98, 0.1), f.n, w, 3.4);
  }
  // pignons
  for (const [u, to] of [[u0, -30], [u1, 160]] as const) {
    const g = Face.on(m, A.at(u, STREET_LAT), A.at(u, STREET_LAT + DEPTH), A.at(to, STREET_LAT));
    bays(g, DEPTH, { h: H, fascia: u === u1 ? TURQUOISE : 0xe9e7df, panels: [MOSS, PAL.grey], sill: 1.3, door: u === u1 ? 1 : undefined });
  }
  // massifs bas au pied des classes, jamais devant les murs peints
  for (const [a, b] of [[25, 45], [75, 97]] as const) {
    const f = face(a, b);
    f.block(0, b - a, 0, 0.35, 0.3, 1.5, 0x8f8a82, 'none', true);
    for (let k = 0; k * 2.2 < b - a - 1.2; k++) f.block(k * 2.2 + 0.2, k * 2.2 + 2, 0.3, 0.75 + 0.15 * Math.sin(k * 2.1), 0.5, 1.3, k % 2 ? 0x5d8a38 : 0x4f7a34, 'rough', true);
  }
}

/** Mur bas à peindre, fenêtres en bande au-dessus, panneaux blancs, gris et vert mousse, bandeau de toit. */
function painted(f: Face, w: number, h: number, fascia: number, sill = 3.8): void {
  f.rect(0, w, 0, 0.25, 0.04, PLUM, 'brick');
  const n = Math.round(w / 2.6);
  for (let k = 0; k < n; k++) {
    const u = (k * w) / n;
    const p = w / n;
    if (k % 4 === 3) f.rect(u, u + p, sill, h - 0.7, 0.03, [MOSS, PAL.grey, PAL.white][(k >> 2) % 3]);
    else {
      f.rect(u + 0.06, u + p - 0.06, sill, h - 0.72, 0.03, PAL.white);
      f.rect(u + 0.16, u + p - 0.16, sill + 0.1, h - 0.82, 0.045, k % 3 ? PAL.glass : CURTAIN);
    }
  }
  f.block(-0.2, w + 0.2, h - 0.65, h, 0, 0.55, fascia);
}

/** Bouquet de lames métalliques sur le toit. */
function blades(t: Town): void {
  const h = H;
  const c = A.at(96, STREET_LAT + 4.6);
  for (let k = 0; k < 9; k++) {
    const a = k * 0.698;
    const base = V(c[0] + 0.35 * Math.cos(a), h, c[1] + 0.35 * Math.sin(a));
    const tip = V(c[0] + (1.3 + (k % 3) * 0.5) * Math.cos(a), h + 4.6 + (k % 4) * 0.8, c[1] + (1.3 + (k % 3) * 0.5) * Math.sin(a));
    const w = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.28);
    const pts = [base.clone().sub(w), base.clone().add(w), tip.clone().add(w.clone().multiplyScalar(0.6)), tip.clone().sub(w.clone().multiplyScalar(0.2))];
    const out = V(Math.cos(a), 0.2, Math.sin(a));
    t.mass.poly(pts, k % 2 ? 0xc3cbd1 : 0xaab4bc, out);
    t.mass.poly(pts, 0x8f9aa3, out.clone().negate());
  }
}

const at3 = (p: P2, y: number): [number, number, number] => [p[0], y, p[1]];

/** Grille noire à barreaux, lisse haute et lisse basse, dans le repère d'une façade. */
export function railing(f: Face, w: number, h = 1.7, color = 0x1f2226): void {
  for (const y of [0.15, h - 0.2]) f.block(0, w, y, y + 0.07, -0.03, 0.03, color, 'none', true);
  const n = Math.round(w / 0.5);
  for (let k = 0; k <= n; k++) f.bar((k * w) / n - 0.02, h, color);
}

/** Jardin d'entrée au nord (grille, bouleau, ifs) ; au sud et derrière l'école, pelouse, haie et arbres. */
function garden(t: Town): void {
  const m = t.mass;
  const flat = (q: ReadonlyArray<readonly [number, number]>, c: number): void => t.flat(q.map(([u, l]) => A.at(u, l)), -0.035, c, m);
  flat([[126, 15], [146.5, 15], [146.5, 46], [126, 46]], PAL.grass);
  flat([[-44, 29], [126, 29], [126, 62], [-44, 62]], PAL.grass);
  flat([[-44, -11.5], [-13, -11.5], [-13, 29], [-44, 29]], PAL.grass);
  flat([[-13, 9.5], [-6, 9.5], [-6, 29], [-13, 29]], PAL.grass);
  // grille devant le jardin, portail
  const f = Face.on(m, A.at(LAWN.u0, LAWN.fence), A.at(LAWN.u1, LAWN.fence), A.at(130, 0));
  railing(f, 9);
  railing(f.at(12.6), LAWN.u1 - LAWN.u0 - 12.6);
  for (const u of [9, 12.4]) f.block(u, u + 0.25, 0, 2.3, -0.15, 0.1, 0x1f2226, 'none', true);
  railing(Face.on(m, A.at(LAWN.u1, LAWN.fence), A.at(LAWN.u1, 44), A.at(170, 20)), 29);
  for (let k = 0; k < 3; k++) t.bush(...at3(A.at(139.6 + k * 2.4, 16.8), 0.6), 1.3, 0.8, 0.9, 0x537f34);
  // au sud : haie et arbres
  const h = Face.on(m, A.at(-14, -11.5), A.at(-14, 30), A.at(20, 10));
  h.block(0, 41.5, 0, 1.9, -1.4, 0, 0x4f7a34, 'rough', true);
  for (const [u, l] of [[-19, -6], [-22, 5], [-18, 14], [-23, 24], [-10, 22]] as const) t.trees.push({ x: A.at(u, l)[0], z: A.at(u, l)[1], yaw: u + l, s: 1.15 });
  // derrière : un rideau d'arbres, dont on voit les cimes au-dessus du toit
  for (let k = 0; k < 10; k++) {
    const [x, z] = A.at(0 + k * 15, 36 + 5 * Math.sin(k * 2.3));
    t.trees.push({ x, z, yaw: k * 1.3, s: 1.35 + 0.25 * Math.sin(k * 1.9) });
  }
  weepingBirch(t, 130, 23);
  yew(t, 135, 21);
  yew(t, 144, 22);
  for (const [u, l] of [[-9, 14.4], [-10.4, 12.6], [-8, 12]] as const) t.tuft(...A.at(u, l), 0.9, 1, 14, [0xe06a9b, 0xf0b428, 0x6a8f42, 0x7a9a4e]);
}

/** Bouleau pleureur : fût blanc taché, rideaux de feuillage. */
function weepingBirch(t: Town, u: number, lat: number): void {
  const [x, z] = A.at(u, lat);
  for (let k = 0; k < 5; k++) t.mass.tube(V(x, k * 1.2, z), V(x, (k + 1) * 1.2, z), 0.2 - k * 0.02, k % 2 ? 0xd8d6cf : 0xf0eee8, 6, 0.18 - k * 0.02);
  t.bush(x, 6.4, z, 2.3, 1.4, 2.3, 0x9db84f);
  for (let k = 0; k < 9; k++) {
    const a = k * 0.698;
    const r = 1.9 + (k % 3) * 0.25;
    t.bush(x + r * Math.cos(a), 4.7 - (k % 2) * 0.6, z + r * Math.sin(a), 0.6, 1.9, 0.6, k % 2 ? 0x8fae48 : 0xa9c25c, 0);
  }
}

/** If taillé en colonne. */
function yew(t: Town, u: number, lat: number): void {
  const [x, z] = A.at(u, lat);
  t.bush(x, 2.6, z, 1.05, 2.8, 1.05, 0x2f4f33);
}
