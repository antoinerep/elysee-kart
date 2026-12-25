/**
 * Caventou : l'école de plain-pied de la rue d'Arsonval, longue façade parallèle à la barre, dans le repère `ecole` de la
 * rue (u vers le nord, lat vers l'est, piste à lat = 2). Un seul bâtiment
 * continu : portes, médaillons, chenilles (`PARTS`, peints dans fresque.ts), jardin d'entrée au nord ; derrière, arbres. Aucun enfant sur le circuit normal.
 */
import * as THREE from 'three';
import type { MuralId, Murals } from './fresque';
import { Face, PAL } from './kit';
import type { P2 } from './layout';
import { STREET, type Axis, type Town } from './town';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const A = STREET.ecole;

const WHITE = 0xf3f2ee;
const CREAM = 0xe6e4db;
const PALE = 0xc3c6c7;
const PLUM = 0x5f3a49;
const GLASS = 0x2b333b;
const NIGHT = 0x16244f;
const COAL = 0x17181c;

/** Longue façade sur la rue : bouts et alignement ; jardin d'entrée derrière sa grille, au nord. */
export const SCHOOL = { u0: -6, u1: 126 } as const;
export const STREET_LAT = 15.1;
export const LAWN = { u0: 126, u1: 146.5, fence: 15 } as const;

/** Travées de la façade, de la rue Berthelot (u élevé) vers le sud : trois portes, un mur de médaillons, deux chenilles. */
export const PARTS = [
  { kind: 'porte', u1: 126, u0: 118 },
  { kind: 'ronds', u1: 118, u0: 86 },
  { kind: 'porte', u1: 86, u0: 79 },
  { kind: 'chenille', u1: 79, u0: 43 },
  { kind: 'porte', u1: 43, u0: 36 },
  { kind: 'chenille', u1: 36, u0: -6 },
] as const;
/** Hauteurs (m) : mur peint, bandeau de fenêtres, panneaux, toit. */
export const LEVELS = { paint: 2.75, win0: 2.88, win1: 3.62, roof: 4.75 } as const;

/** Bloc dans le repère de la rue. */
export function block(t: Town, u0: number, u1: number, l0: number, l1: number, y0: number, y1: number, color: number, top: number = PAL.grey, ax: Axis = STREET.arsonval): void {
  t.prism([ax.at(u0, l0), ax.at(u1, l0), ax.at(u1, l1), ax.at(u0, l1)], y0, y1, color, 'none', top);
}

export function buildSchool(t: Town, art: Murals): void {
  t.mass.keep(() => facade(t, art));
  garden(t);
}

const DEPTH = 14;

/** Un seul bâtiment de plain-pied, continu, à toit plat : murs peints et portes se suivent sous un même bandeau de fenêtres. */
function facade(t: Town, art: Murals): void {
  const { u0, u1 } = SCHOOL;
  const m = t.mass;
  const H = LEVELS.roof;
  block(t, u0, u1, STREET_LAT, STREET_LAT + DEPTH, 0, H - 0.1, CREAM, 0x9b9c98, A);
  for (const p of PARTS) {
    // u de gauche à droite pour qui regarde le mur, donc du nord au sud
    const f = Face.on(m, A.at(p.u1, STREET_LAT), A.at(p.u0, STREET_LAT), A.at(p.u0, 0));
    const w = p.u1 - p.u0;
    if (p.kind === 'porte') door(t, f, w, art);
    else {
      f.rect(0, w, 0, LEVELS.paint, 0.03, p.kind === 'ronds' ? COAL : NIGHT);
      band(f, 0, w);
      mural(f, w, p.kind, art);
      t.flat([A.at(p.u0 + 0.3, 12.8), A.at(p.u1 - 0.3, 12.8), A.at(p.u1 - 0.3, STREET_LAT), A.at(p.u0 + 0.3, STREET_LAT)], 0.02, PAL.grass, m);
    }
  }
  const all = Face.on(m, A.at(u1, STREET_LAT), A.at(u0, STREET_LAT), A.at(0, 0));
  all.block(-0.25, u1 - u0 + 0.25, H - 0.22, H, -DEPTH - 0.25, 0.3, 0x8b8f91, 'none', true);
  for (const [u, to] of [[u0, -30], [u1, 160]] as const) {
    const g = Face.on(m, A.at(u, STREET_LAT), A.at(u, STREET_LAT + DEPTH), A.at(to, STREET_LAT));
    g.rect(0, DEPTH, 0, LEVELS.paint, 0.03, u === u1 ? COAL : NIGHT);
    band(g, 0, DEPTH);
  }
}

/** Bandeau continu de fenêtres basses à cadre blanc ; au-dessus, panneaux gris clair et blanc cassé. */
function band(f: Face, a: number, b: number): void {
  const { paint, win0, win1, roof } = LEVELS;
  f.rect(a, b, paint, win1 + 0.12, 0.05, WHITE);
  const n = Math.max(1, Math.round((b - a) / 5));
  const p = (b - a) / n;
  for (let k = 0; k < n; k++) {
    const u = a + k * p;
    // une longue vitre, une courte
    f.rect(u + 0.14, u + p * 0.62, win0, win1, 0.065, GLASS);
    f.rect(u + p * 0.62 + 0.24, u + p - 0.1, win0, win1, 0.065, k % 3 ? GLASS : 0x4b5a66);
    f.rect(u + p * 0.66, u + p, win1 + 0.12, roof - 0.22, 0.03, PALE);
  }
}

/** Mur peint d'un seul tenant : deux longueurs de médaillons, ou la chenille (bulle et tête, anneaux répétés, queue). */
function mural(f: Face, w: number, kind: 'ronds' | 'chenille', art: Murals): void {
  const h = LEVELS.paint;
  const put = (id: MuralId, u: number, len: number): void => art.wall(id, f.p(u + len / 2, h / 2, 0.06), f.n, len, h);
  if (kind === 'ronds') {
    put('ronds', 0, w / 2);
    put('ronds2', w / 2, w / 2);
    return;
  }
  const [head, tail] = [8, 2.6];
  const n = Math.round((w - head - tail) / 5.6);
  const step = (w - head - tail) / n;
  put('tete', 0, head);
  for (let k = 0; k < n; k++) put('anneaux', head + k * step, step);
  put('queue', w - tail, tail);
}

/** Entrée : trois vantaux vitrés blancs à bas plein, impostes sombres, enseigne jaune pâle sans nom, pilier prune. */
function door(t: Town, f: Face, w: number, art: Murals): void {
  const { win0, win1, roof } = LEVELS;
  const c = w / 2 - 0.3;
  const half = 2.3;
  // panneaux de bois blanc à couvre-joints, bas prune
  f.rect(0, w, 0, 0.35, 0.06, PLUM);
  f.rect(0, w, 0.35, LEVELS.paint, 0.04, 0xdedcd2);
  for (let u = 0.3; u < w - 0.6; u += 0.42) if (Math.abs(u - c) > half + 0.1) f.rect(u, u + 0.05, 0.35, LEVELS.paint, 0.05, 0xbdbbb2);
  band(f, 0, w);
  f.rect(c - half - 0.12, c + half + 0.12, 0.02, win1 + 0.1, 0.08, WHITE);
  for (let k = 0; k < 3; k++) {
    const a = c - half + (k * 2 * half) / 3;
    const b = a + (2 * half) / 3;
    f.rect(a + 0.08, b - 0.08, win0, win1, 0.1, GLASS);
    f.rect(a + 0.1, b - 0.1, 0.95, 2.65, 0.1, 0x35424c);
    f.rect(a + 0.1, b - 0.1, 1.62, 1.72, 0.11, 0x8fc4b8);
    f.rect(a + 0.12, b - 0.12, 0.14, 0.82, 0.1, 0xe2e1da);
    f.rect(a + 0.3 + k * 0.12, a + 0.72 + k * 0.12, 1.85, 2.3, 0.12, [0xe9a3b8, 0x9ed8b4, 0xf28c4a][k]);
  }
  f.block(c - 1.95, c + 1.95, win1 + 0.12, roof + 0.05, 0, 0.36, 0xf3e9a0);
  art.wall('enseigne', f.p(c, (win1 + 0.12 + roof + 0.05) / 2, 0.39), f.n, 3.7, 0.92);
  f.block(w - 1.1, w - 0.45, 0, roof + 0.4, 0, 0.75, PLUM, 'none', true);
  // seuil goudronné entre les pelouses
  t.flat([f.p(0, 0, 0), f.p(w, 0, 0), f.p(w, 0, 2.3), f.p(0, 0, 2.3)].map((q) => [q.x, q.z] as const), 0.02, 0xb58a78, t.mass);
}

const at3 = (p: P2, y: number): [number, number, number] => [p[0], y, p[1]];

/** Grille noire à barreaux, lisse haute et lisse basse, dans le repère d'une façade. */
export function railing(f: Face, w: number, h = 1.7, color = 0x1f2226, front = false): void {
  const n = Math.round(w / 0.5);
  // `front` : adossée à une haie, une seule face
  for (const y of [0.15, h - 0.2]) front ? f.rect(0, w, y, y + 0.07, 0.03, color) : f.block(0, w, y, y + 0.07, -0.03, 0.03, color, 'none', true);
  for (let k = 0; k <= n; k++) front ? f.rect((k * w) / n - 0.02, (k * w) / n + 0.025, 0, h, 0, color) : f.bar((k * w) / n - 0.02, h, color);
}

/** Jardin d'entrée au nord (grille, bouleau, ifs) ; au sud et derrière l'école, pelouse, haie et arbres. */
function garden(t: Town): void {
  const m = t.mass;
  const flat = (q: ReadonlyArray<readonly [number, number]>, c: number): void => t.flat(q.map(([u, l]) => A.at(u, l)), -0.035, c, m);
  flat([[126, 15], [146.5, 15], [146.5, 46], [126, 46]], PAL.grass);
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
