/**
 * Course d'anciennes — les lieux de la fête : paddock de l'Otto-Wels-Straße, chronométrage du planétarium, tableau d'affichage,
 * stand de saucisses, marché de pièces, estrade de jazz. Géométries fondues dans le quartier (`Place.k`).
 */
import * as THREE from 'three';
import type { Duo } from '../lille/braderieStalls';
import { PropKit } from '../lille/kit';
import { randomLook, type FigureSpec, type Pose } from '../paris/manifFigures';
import { TERRACE } from './layout';
import { ball, bubble, can, CHROME, cigar, CREAM, drum, LEATHER, ring, roadster, RUBBER, saloon, sidecar, STEEL, tyres } from './oldtimerCars';
import type { Dial } from './oldtimerFx';
import { ratioOf, type OldSign, type OldSigns } from './oldtimerSigns';

const WOOD = 0x8a5f38;
const DARK = 0x4f3621;
const RED = 0xa82f24;
const TEAL = 0x2c5f62;
const MUSTARD = 0xe0a52e;
const NAVY = 0x27375c;
const OVERALL = 0x3f5f8f;

export interface PersonOptions {
  cloth?: number;
  pants?: number;
  cap?: number;
  /** Foulard noué sur la tête à la place de la casquette. */
  scarf?: boolean;
  scale?: number;
  /** Drapeau tenu à deux mains (pose `sign`) : couleur unie ou damier. */
  flag?: number | 'checker';
}

/** Outils de pose d'un quartier. */
export interface Place {
  k: Duo;
  signs: OldSigns;
  rand: () => number;
  /** Faux si la place est trop près de la piste. */
  person(m: THREE.Matrix4, x: number, y: number, z: number, yaw: number, pose: Pose, o?: PersonOptions): boolean;
  roadside(s: number, lat: number, turn?: number, dy?: number): THREE.Matrix4;
  onPark(s: number, l: number, dir: readonly [number, number], y?: number): THREE.Matrix4;
  frame(x: number, y: number, z: number, yaw: number): THREE.Matrix4;
}

/** Panneau sur deux poteaux, centré à la hauteur `y`. */
function post(p: Place, m: THREE.Matrix4, id: OldSign, w: number, y: number): void {
  const { c } = p.k;
  const h = w / ratioOf(id);
  c.put(m, c.box, 0, y, 0, w + 0.16, h + 0.16, 0.1, WOOD);
  for (const x of [-w / 2 + 0.25, w / 2 - 0.25]) c.put(m, c.box, x, (y - h / 2) / 2, 0, 0.12, y - h / 2, 0.1, WOOD);
  p.signs.add(c.child(m, 0, y, 0.06), w, id);
  p.signs.add(c.child(m, 0, y, -0.06, Math.PI), w, id); // au verso aussi
}

/** Auvent rayé : pan incliné vers l'avant et quatre piquets. */
function awning(k: Duo, m: THREE.Matrix4, w: number, d: number, h: number, a: number, b: number): void {
  const n = Math.round(w / 0.62);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    const col = i % 2 ? b : a;
    k.c.put(m, k.c.box, x, h + 0.16, 0, w / n, 0.05, d + 0.3, col, 0, 0.16);
    k.c.put(m, k.c.box, x, h - 0.16, d / 2 + 0.14, w / n, 0.3, 0.04, col);
  }
  for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) for (const z of [-d / 2, d / 2]) k.c.put(m, k.c.box, x, h / 2, z, 0.08, h, 0.08, CREAM);
}

/** Paddock : renvoie les jambes du mécanicien, à part parce qu'elles bougent. `at(u)` : abscisse au point u du paddock. */
export function paddock(p: Place, at: (u: number) => number): { mesh: THREE.Mesh } {
  const { k, person } = p;
  const { c, d } = k;
  /** Repère du paddock, +z vers la route. */
  const spot = (u: number, lat: number, turn = 0): THREE.Matrix4 => p.roadside(at(u), -lat - 4.4, turn, 0.07);
  const crew = { cloth: OVERALL, pants: OVERALL, cap: 0x4a4f57 };

  // le nom du lieu, face aux karts qui arrivent
  post(p, spot(15.5, 11.4, -Math.PI / 2 - 0.35), 'lager', 4.6, 3);
  // monoplaces, nez vers la route
  cigar(k, spot(19.4, 11.4, 0.12), { body: 0xb3382c, stripe: CREAM, motif: 3 });
  cigar(k, spot(22.4, 11.5, 0.05), { body: 0x8fb7cf, stripe: NAVY, motif: 0 });
  cigar(k, spot(25.4, 11.4, -0.05), { body: 0xe8cf86, stripe: RED, motif: 4 });
  for (const [u, col, b] of [[20.4, RED, CREAM], [25.6, TEAL, CREAM]] as const) awning(k, spot(u, 14.9), 4.4, 2, 2.5, col, b);
  for (const [u, lat, y, pose] of [[20.9, 11.2, 0.6, 'idle'], [23.9, 11.4, -0.4, 'snack'], [18, 12.4, 0.4, 'idle']] as const) person(spot(u, lat), 0, 0, 0, y, pose, { cloth: 0xf3efe2, pants: 0xf3efe2, cap: LEATHER });

  // la berline sur crics, en travers : le mécanicien est dessous
  const lift = 0.3;
  const jack = spot(30.2, 11.5, Math.PI / 2);
  const up = c.child(jack, 0, lift, 0);
  saloon(k, up, { body: 0x9fcbb5, roof: CREAM });
  for (const x of [-0.62, 0.62]) for (const z of [-1.7, 1.75]) c.put(jack, c.cone4, x, 0.28, z, 0.2, 0.56, 0.2, RED);
  // lampe baladeuse, caisse à outils grande ouverte, bidon renversé dans sa flaque
  const tools = spot(32.9, 9.7);
  c.put(tools, c.box, 0, 0.2, 0, 0.8, 0.36, 0.42, RED);
  c.put(tools, c.box, 0, 0.5, -0.26, 0.8, 0.42, 0.05, RED, 0, -0.3);
  for (let i = 0; i < 4; i++) d.put(tools, d.box, -0.26 + i * 0.17, 0.44, 0, 0.05, 0.26, 0.05, CHROME, i, 0.3);
  const spill = spot(28.4, 9.6);
  c.put(spill, c.cyl12, 0.1, 0.012, 0.1, 0.62, 0.016, 0.42, 0x1a1a1d);
  c.put(spill, c.cyl, -0.3, 0.17, 0, 0.16, 0.44, 0.16, MUSTARD, 0.5, 0, Math.PI / 2);

  // berline ronde et cabriolet, capots ouverts
  bubble(k, spot(35.4, 11.5, 0.1), { body: 0xd9705a, roof: CREAM, hood: true });
  person(spot(36.5, 9.9), 0, 0, 0, 2.7, 'banner', crew);
  person(spot(34.2, 9.8), 0, 0, 0, 2.4, 'idle', { scarf: true });
  roadster(k, spot(43.4, 11.4, -0.1), { body: 0x3b5573, hood: true });
  person(spot(44.6, 9.9), 0, 0, 0, 3.4, 'fist', crew);
  // side-cars
  sidecar(k, spot(39.6, 10.6, 0.35), { body: 0x47584a, stripe: CREAM });
  sidecar(k, spot(39.9, 13, 0.2), { body: 0x7a2833, stripe: MUSTARD });
  // établi, fûts, bidons, pneus
  const bench = spot(30.2, 14.6);
  c.put(bench, c.box, 0, 0.84, 0, 3, 0.1, 0.8, WOOD);
  for (const x of [-1.35, 1.35]) c.put(bench, c.box, x, 0.42, 0, 0.12, 0.84, 0.7, DARK);
  c.put(bench, c.box, -0.7, 1.08, 0, 0.62, 0.4, 0.44, STEEL);
  for (const x of [-0.86, -0.54]) c.put(bench, c.cyl, x, 1.36, 0, 0.09, 0.2, 0.09, MUSTARD);
  ring(c, bench, 0.7, 0.96, 0, 0.3, 0.3, LEATHER, Math.PI / 2);
  can(k, bench, 0.1, 0, RED, 0.89);
  person(bench, 0.5, 0, -0.9, 0, 'idle', crew);
  const store = spot(46.6, 10.4);
  for (const [x, z, col] of [[0, 0, RED], [0.7, 0.1, TEAL], [0.34, -0.62, MUSTARD]] as const) drum(k, store, x, z, col);
  drum(k, store, 0.35, -0.2, NAVY, 0.3, 0.88, 0.88);
  for (const [x, z, col] of [[-0.9, 0.2, RED], [-1.2, -0.3, 0x47584a], [-0.7, -0.4, MUSTARD]] as const) can(k, store, x, z, col);
  for (const [u, lat, n] of [[17.2, 9.5, 4], [27.1, 9.5, 3], [33.9, 13.2, 5], [37.8, 9.4, 4], [41.6, 9.4, 3], [41.9, 14, 5], [47.6, 12.6, 4]] as const) tyres(k, spot(u, lat), 0, 0, n);
  tyres(k, spot(17.9, 10), 0, 0, 2);
  // curieux au fond
  for (const [u, lat] of [[28, 13.4], [32.6, 13.5], [37, 13.8], [45.6, 13.2], [23, 14.2]] as const) person(spot(u, lat), 0, 0, 0, (p.rand() - 0.5) * 1.2, p.rand() < 0.5 ? 'idle' : 'snack');

  // les jambes : salopette et gros souliers, sur une planche à roulettes
  const w = new PropKit();
  const I = new THREE.Matrix4();
  w.put(I, w.box, 0, 0.13, -0.3, 0.62, 0.05, 1.5, WOOD);
  for (const x of [-0.26, 0.26]) for (const z of [-0.9, 0.36]) w.put(I, w.cyl, x, 0.055, z, 0.055, 0.06, 0.055, RUBBER, 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) {
    w.put(I, w.box, s * 0.15, 0.28, -0.42, 0.22, 0.24, 0.9, OVERALL, s * 0.06);
    w.put(I, w.box, s * 0.2, 0.27, 0.36, 0.19, 0.2, 0.8, OVERALL, s * 0.1);
    w.put(I, w.box, s * 0.23, 0.24, 0.72, 0.21, 0.22, 0.1, CREAM, s * 0.1); // chaussettes
    w.put(I, w.box, s * 0.26, 0.36, 0.84, 0.2, 0.46, 0.16, DARK, s * 0.3);
    w.put(I, w.box, s * 0.27, 0.36, 0.93, 0.22, 0.48, 0.05, 0x1f1a17, s * 0.3);
  }
  const mesh = new THREE.Mesh(w.build());
  w.dispose();
  const at0 = spot(30.2, 10.05);
  mesh.position.setFromMatrixPosition(at0);
  mesh.rotation.y = Math.atan2(at0.elements[8], at0.elements[10]);
  return { mesh };
}

/** Grande horloge sur la façade, bureau des chronométreurs et estrade de l'astronome sur le parvis. */
export function timing(p: Place): Dial[] {
  const { k, person, signs } = p;
  const { c, d } = k;
  const dials: Dial[] = [];
  // cadre de bois hissé devant la niche, retenu par deux cordes
  const big = p.onPark(12.75, 0, [1, 0], TERRACE + 14.4);
  const R = 4.1;
  c.put(big, c.box, 0, 0, -0.2, R * 2 + 0.9, R * 2 + 0.9, 0.3, RED);
  c.put(big, c.box, 0, 0, -0.1, R * 2 + 0.3, R * 2 + 0.3, 0.2, CREAM);
  signs.add(c.child(big, 0, 0, 0.02), R * 2, 'dial');
  dials.push({ frame: c.child(big, 0, 0, 0.02), r: R });
  for (const x of [-3.4, 3.4]) {
    c.put(big, c.box, x, 6.4, -0.2, 0.12, 4, 0.12, WOOD);
    for (let i = 0; i < 3; i++) d.put(big, d.ico, x * 1.25, 4.8 - i * 0.5, 0, 0.3, 0.3, 0.3, [MUSTARD, TEAL, CREAM][i]);
  }
  c.gable(big, 0, R + 0.45, -0.2, R * 2 + 1.5, 1.2, 0.7, TEAL);

  // chronométreurs : table, cloche du dernier tour, chronomètre géant sur pied
  const desk = p.onPark(9.6, 27, [-0.35, 1], TERRACE);
  c.put(desk, c.box, 0, 0.8, 0.2, 2.9, 0.08, 0.8, CREAM);
  c.put(desk, c.box, 0, 0.42, 0.6, 2.9, 0.76, 0.05, NAVY);
  post(p, c.child(desk, 0, 0, -0.9), 'zeitnahme', 3.4, 3);
  c.put(desk, c.cone8, -1.1, 1.06, 0.2, 0.2, 0.34, 0.2, MUSTARD);
  for (const x of [-0.4, 0.5]) {
    d.put(desk, d.box, x, 0.86, 0.25, 0.4, 0.03, 0.3, 0xffffff, x);
    person(desk, x, 0, -0.35, 0, x > 0 ? 'idle' : 'fist', { cloth: NAVY, cap: 0x4a4f57 });
  }
  const watch = p.onPark(0.2, 27.2, [-0.55, 1], TERRACE);
  c.put(watch, c.cyl, 0, 0.7, -0.12, 0.07, 1.4, 0.07, WOOD);
  for (const x of [-1, 1]) c.put(watch, c.box, x * 0.35, 0.65, -0.3, 0.08, 1.4, 0.08, WOOD, 0, -0.25, x * 0.3);
  c.put(watch, c.cyl12, 0, 2.3, -0.09, 1.16, 0.16, 1.16, MUSTARD, 0, Math.PI / 2);
  c.put(watch, c.cyl, 0, 3.56, -0.09, 0.16, 0.3, 0.16, MUSTARD);
  ring(c, watch, 0, 3.86, -0.09, 0.24, 0.3, MUSTARD);
  signs.disc(c.child(watch, 0, 2.3, 0), 1.04);
  signs.add(c.child(watch, 0, 2.3, 0.012), 1.5, 'dial');
  dials.push({ frame: c.child(watch, 0, 2.3, 0.02), r: 0.75 });

  // estrade de l'astronome, étoiles peintes ; la lunette, mobile, est un maillage à part
  const stage = p.onPark(4, 26.6, [0, 1], TERRACE);
  c.put(stage, c.cyl12, 0, 0.3, 0, 1.75, 0.6, 1.75, NAVY);
  c.put(stage, c.cyl12, 0, 0.62, 0, 1.82, 0.06, 1.82, WOOD);
  for (let i = -2; i <= 2; i++) c.put(stage, c.ico, Math.sin(i * 0.5) * 1.76, 0.32, Math.cos(i * 0.5) * 1.76, 0.15, 0.15, 0.05, 0xf7dc6a, i * 0.5);
  c.put(stage, c.box, 0, 0.95, 0.6, 0.16, 0.7, 0.16, WOOD);
  for (const x of [-0.4, 0.4]) c.put(stage, c.box, x, 0.88, 0.6, 0.1, 0.8, 0.1, WOOD, 0, 0, x);
  person(stage, 0.12, 0.65, -0.85, 0, 'banner', { cloth: 0x2d3f86, pants: 0x2d3f86, cap: 0xf4f2ea, scale: 1.12 });
  // barbe blanche et chapeau pointu étoilé : on le reconnaît de la route
  c.put(stage, c.cone4, 0.12, 2.02, -0.6, 0.2, 0.62, 0.1, 0xf7f5ee, Math.PI / 4, Math.PI);
  c.put(stage, c.cyl, 0.12, 2.76, -0.86, 0.42, 0.05, 0.42, 0x2d3f86);
  c.put(stage, c.cone8, 0.12, 3.22, -0.86, 0.27, 0.95, 0.27, 0x2d3f86);
  for (const [x, y] of [[0.05, 3], [0.2, 3.25]] as const) c.put(stage, c.ico, x, y, -0.66 - (y - 3) * 0.3, 0.07, 0.07, 0.04, 0xf7dc6a);
  return dials;
}

/** Lunette de laiton, pointée vers la piste ; pivot à l'origine, +z vers l'objectif. */
export function telescope(): THREE.Mesh {
  const k = new PropKit();
  const m = new THREE.Matrix4().makeRotationX(0.1);
  k.put(m, k.cyl, 0, 0.12, 0.55, 0.19, 1.7, 0.19, 0xc9973a, 0, Math.PI / 2);
  k.put(m, k.cyl, 0, 0.12, 1.45, 0.26, 0.24, 0.26, DARK, 0, Math.PI / 2);
  k.put(m, k.cyl, 0, 0.12, 1.575, 0.21, 0.02, 0.21, 0xbfe3ee, 0, Math.PI / 2);
  k.put(m, k.cyl, 0, 0.12, -0.5, 0.13, 0.7, 0.13, DARK, 0, Math.PI / 2);
  k.put(m, k.cyl, 0, 0.12, -0.9, 0.09, 0.2, 0.09, 0xc9973a, 0, Math.PI / 2);
  for (const z of [0, 0.9]) k.put(m, k.cyl, 0, 0.12, z, 0.21, 0.07, 0.21, 0x8a6424, 0, Math.PI / 2);
  k.put(m, k.box, 0, -0.08, 0.1, 0.1, 0.3, 0.1, DARK);
  const mesh = new THREE.Mesh(k.build());
  k.dispose();
  return mesh;
}

/** Tableau d'affichage manuel, entre le bassin et la pelouse, face à la dernière ligne droite du parc. */
export function scoreboard(p: Place): { frames: THREE.Matrix4[]; w: number; h: number } {
  const { k, person, signs } = p;
  const { c, d } = k;
  const m = p.onPark(88, 0, [1, -0.12]);
  const GREEN = 0x24463b;
  const [w, h] = [1.16, 1.74];
  c.put(m, c.box, 0, 4.75, -0.2, 9.2, 4.9, 0.24, CREAM);
  c.put(m, c.box, 0, 4.75, -0.12, 8.8, 4.5, 0.2, GREEN);
  for (const x of [-4.1, 0, 4.1]) c.put(m, c.box, x, 2.4, -0.42, 0.24, 4.8, 0.24, WOOD);
  c.gable(m, 0, 7.2, -0.2, 10, 1.1, 1, RED);
  for (let i = 0; i < 12; i++) d.put(m, d.cone4, -4.4 + i * 0.8, 7.04, 0.16, 0.24, 0.42, 0.03, [MUSTARD, CREAM, TEAL][i % 3], 0, Math.PI);
  const [y1, y2] = [5.8, 3.7];
  signs.add(c.child(m, -2.55, y1, 0.0), 3.3, 'runde');
  signs.add(c.child(m, -2.55, y2, 0.0), 2.65, 'zeit');
  c.put(m, c.box, 1.75, y1, 0, 0.12, 1.5, 0.05, CREAM, 0, 0, -0.35);
  for (const y of [-0.32, 0.32]) c.put(m, c.box, 0.9, y2 + y, 0, 0.2, 0.2, 0.05, CREAM);
  const frames = [[0.75, y1], [2.75, y1], [0.05, y2], [1.75, y2], [3.05, y2]].map(([x, y]) => {
    c.put(m, c.box, x, y, -0.02, w + 0.14, h + 0.14, 0.06, 0x101112);
    return c.child(m, x, y, 0.03);
  });
  // l'afficheur sur son échelle, le chef de piste en bas
  for (const x of [4.75, 5.35]) c.put(m, c.box, x, 2.2, 0.25, 0.08, 4.5, 0.08, WOOD, 0, -0.08);
  for (let i = 0; i < 8; i++) d.put(m, d.box, 5.05, 0.5 + i * 0.5, 0.4 - i * 0.04, 0.6, 0.06, 0.08, WOOD);
  person(m, 5.05, 2.55, 0.5, Math.PI + 0.5, 'fist', { cloth: 0xf3efe2, pants: 0x3a3f47, cap: RED });
  person(m, -5.3, 0, 0.6, 0.4, 'sign', { cloth: 0xf3efe2, pants: 0xf3efe2, cap: 0xf3efe2, flag: 'checker' });
  return { frames, w, h };
}

/** Roulotte à saucisses : l'enseigne est une saucisse géante dans son petit pain. */
export function wurst(p: Place): void {
  const { k, person } = p;
  const { c, d } = k;
  const m = p.onPark(100, 5, [0, 1]);
  c.put(m, c.box, 0, 1.2, -0.3, 3.6, 1.6, 1.8, RED);
  c.put(m, c.box, 0, 1.72, 0.62, 2.9, 0.86, 0.06, 0x3a2519);
  c.put(m, c.box, 0, 1.28, 0.86, 3.2, 0.08, 0.6, CREAM);
  c.put(m, c.vault, 0, 2.3, -0.3, 1.9, 0.55, 2, CREAM);
  c.put(m, c.box, 0, 2.28, -0.3, 3.9, 0.12, 2.1, CREAM);
  for (const x of [-1.1, 1.1]) c.put(m, c.cyl, x, 0.36, 0.5, 0.36, 0.14, 0.36, RUBBER, 0, Math.PI / 2);
  for (let i = 0; i < 6; i++) c.put(m, c.box, -1.35 + i * 0.54, 2.32, 1.1, 0.54, 0.05, 0.95, i % 2 ? CREAM : RED, 0, 0.3);
  p.signs.add(c.child(m, 0, 2.86, 0.86), 2.9, 'wurst'); // au-dessus des clients
  c.put(m, c.box, 0, 2.86, 0.78, 3.06, 0.98, 0.12, WOOD);
  // la saucisse
  const s = c.child(m, 0, 3.72, -0.2, 0.18);
  for (const z of [-0.36, 0.36]) ball(c, s, 0, -0.05, z, 1.6, 0.42, 0.4, 0xdca055);
  ball(c, s, 0, 0.2, 0, 2.1, 0.36, 0.36, 0x9c3f22);
  for (let i = 0; i < 9; i++) c.put(s, c.box, -1.3 + i * 0.33, 0.56 - Math.abs(i - 4) * 0.012, 0, 0.4, 0.07, 0.1, 0xf4c430, i % 2 ? 0.7 : -0.7);
  // gril, pots de moutarde
  for (let i = 0; i < 7; i++) d.put(m, d.cyl, -1 + i * 0.22, 1.37, 0.85, 0.045, 0.42, 0.045, 0x9c3f22, 0, Math.PI / 2);
  for (const x of [0.9, 1.15]) d.put(m, d.cyl, x, 1.45, 0.9, 0.07, 0.24, 0.07, x < 1 ? 0xf4c430 : RED);
  person(m, -0.2, 0.5, 0.2, 0, 'fist', { cloth: 0xffffff, cap: 0xffffff });
  for (const x of [-1.2, -0.2, 0.8]) person(m, x, 0, 2.1 + p.rand() * 0.4, Math.PI + p.rand() - 0.5, 'snack');
  // mange-debout
  for (const x of [-3.2, 3.2]) {
    c.put(m, c.cyl, x, 0.55, 0.9, 0.06, 1.1, 0.06, WOOD);
    c.put(m, c.cyl12, x, 1.12, 0.9, 0.5, 0.06, 0.5, CREAM);
    person(m, x - 0.8, 0, 0.8, Math.PI / 2, 'snack');
    person(m, x + 0.8, 0, 0.9, -Math.PI / 2, 'snack');
  }
}

/** Klaxon à poire. */
function horn(k: Duo, m: THREE.Matrix4, x: number, y: number, z: number, s: number): void {
  k.c.put(m, k.c.cone8, x, y, z + 0.26 * s, 0.2 * s, 0.4 * s, 0.2 * s, 0xd9a93c, 0, -Math.PI / 2);
  k.c.put(m, k.c.cyl, x, y, z, 0.04 * s, 0.4 * s, 0.04 * s, 0xd9a93c, 0, Math.PI / 2);
  ball(k.c, m, x, y, z - 0.3 * s, 0.13 * s, 0.13 * s, 0.17 * s, 0x26262a);
}
/** Phare chromé. */
function lamp(k: Duo, m: THREE.Matrix4, x: number, y: number, z: number, s: number): void {
  ball(k.c, m, x, y, z, 0.24 * s, 0.24 * s, 0.26 * s, CHROME);
  k.c.put(m, k.c.cyl, x, y, z + 0.13 * s, 0.24 * s, 0.05 * s, 0.24 * s, 0xf0c04a, 0, Math.PI / 2);
  k.c.put(m, k.c.cyl, x, y, z + 0.165 * s, 0.19 * s, 0.03 * s, 0.19 * s, 0xfff4c4, 0, Math.PI / 2);
}

/** Marché de pièces : volants, phares, klaxons, enjoliveurs ; deux rangées, une par allée. */
export function market(p: Place): void {
  const { k, person } = p;
  const { c, d } = k;
  const tones = [[RED, CREAM], [TEAL, CREAM], [MUSTARD, 0xfaf3e0], [NAVY, CREAM]] as const;
  const stall = (s: number, l: number, i: number): void => {
    const m = p.onPark(s, l, [0, Math.sign(l)]);
    const w = 5;
    const [a, b] = tones[i % 4];
    awning(k, m, w, 2.2, 2.75, a, b);
    c.put(m, c.box, 0, 0.88, 0.55, w - 0.3, 0.08, 1, WOOD);
    c.put(m, c.box, 0, 0.45, 1.02, w - 0.3, 0.82, 0.04, b);
    c.put(m, c.box, 0, 0.45, 1.05, w - 0.3, 0.16, 0.03, a);
    // fond : barre où pendent volants et enjoliveurs
    c.put(m, c.box, 0, 2.3, -0.95, w, 0.07, 0.07, WOOD);
    const kind = i % 4;
    for (let j = 0; j < 5; j++) {
      const x = -1.9 + j * 0.95;
      if (kind === 0 || (kind === 3 && j % 2)) {
        ring(c, m, x, 1.85, -0.88, 0.36, 0.32, [LEATHER, 0x26262a, 0xe9dfc4][j % 3]);
        c.put(m, c.box, x, 1.85, -0.88, 0.66, 0.06, 0.04, CHROME, 0, 0, j);
        c.put(m, c.cyl, x, 1.85, -0.86, 0.09, 0.05, 0.09, CHROME, 0, Math.PI / 2);
      } else {
        c.put(m, c.cyl12, x, 1.85, -0.88, 0.32, 0.05, 0.32, CHROME, 0, Math.PI / 2);
        c.put(m, c.cyl, x, 1.85, -0.84, 0.13, 0.04, 0.13, [RED, MUSTARD, TEAL][j % 3], 0, Math.PI / 2);
      }
      if (kind === 0) ring(c, m, x, 1.16, 0.55, 0.3, 0.3, [0x26262a, LEATHER][j % 2], -0.7, (j - 2) * 0.12);
      else if (kind === 1) lamp(k, m, x, 1.18, 0.55, 1.1);
      else if (kind === 2) horn(k, m, x, 1.15, 0.5, 1.15);
      else if (j % 2) lamp(k, m, x, 1.18, 0.55, 1);
      else horn(k, m, x, 1.15, 0.5, 1);
    }
    // sous l'étal et à côté : caisses, pneus, un gros klaxon d'exposition
    c.put(m, c.box, -2.9, 0.25, 0.3, 0.6, 0.5, 0.6, WOOD);
    for (let j = 0; j < 3; j++) d.put(m, d.cyl, -3.05 + j * 0.15, 0.6, 0.3, 0.05, 0.36, 0.05, CHROME, 0, 0, 0.3 - j * 0.3);
    if (i % 2) tyres(k, m, 3.05, 0.2, 4);
    person(m, 0.4 - (i % 3) * 0.6, 0, -0.45, 0, i % 2 ? 'fist' : 'idle', { cloth: a });
    for (const x of [-1.5, -0.2, 1.3]) if (p.rand() < 0.8) person(m, x + p.rand() * 0.5, 0, 1.75 + p.rand() * 0.3, Math.PI + (p.rand() - 0.5), 'idle');
  };
  [114, 122.5, 131, 139.5].forEach((s, i) => stall(s, 5.4, i));
  [133, 141.5, 150, 158.5].forEach((s, i) => stall(s, -5.4, i + 1));
  // les enseignes regardent les deux allées
  post(p, p.onPark(166.5, -5, [1, -0.35]), 'markt', 5.6, 3.6);
  post(p, p.onPark(107.4, 5.6, [-1, 0.35]), 'markt', 5.6, 3.6);
  // voitures à vendre, capot ouvert
  bubble(k, p.onPark(149, 5.6, [0.3, 1]), { body: 0xe8cf86, roof: CREAM, hood: true });
  roadster(k, p.onPark(154.5, 5.4, [-0.2, 1]), { body: 0xb3382c });
  sidecar(k, p.onPark(159.5, 6.2, [0.5, 1]), { body: 0x5f9a94, stripe: CREAM });
  for (const [s, l] of [[151.6, 6.6], [152, 4.8], [157, 6.4], [161.6, 5.6]] as const) person(p.onPark(s, l, [-0.4, -1]), 0, 0, 0, p.rand() - 0.5, 'idle');
}

/** Estrade de jazz : trompette, saxophone, trombone, contrebasse, batterie. Renvoie les musiciens. */
export function jazzStage(p: Place): FigureSpec[] {
  const { k, person, signs } = p;
  const { c, d } = k;
  const m = p.onPark(117.5, -4.4, [0.75, -1]);
  const H = 0.62;
  c.put(m, c.box, 0, H / 2, 0, 7.6, H, 3.4, WOOD);
  c.put(m, c.box, 0, H / 2, 1.72, 7.6, H - 0.06, 0.05, NAVY);
  for (let i = 0; i < 9; i++) d.put(m, d.ico, -3.6 + i * 0.9, H - 0.1, 1.77, 0.1, 0.1, 0.05, 0xf7dc6a);
  // fond étoilé et enseigne
  c.put(m, c.box, 0, 2.15, -1.62, 7.6, 3.1, 0.12, 0x31457a);
  for (const [x, y, r] of [[-3.1, 2.9, 0.17], [-2.2, 1.9, 0.11], [2.4, 2.8, 0.15], [3.2, 1.8, 0.12], [-1.2, 3.2, 0.1], [1.3, 3.1, 0.12]] as const) c.put(m, c.ico, x, y, -1.54, r, r, 0.05, 0xf7dc6a);
  const sign = c.child(m, 0, 4.25, -1.5);
  c.put(sign, c.box, 0, 0, -0.08, 3.9, 1.24, 0.12, MUSTARD);
  signs.add(sign, 3.7, 'jazz');
  for (const x of [-3.7, 3.7]) c.put(m, c.box, x, 1.9, -1.6, 0.14, 3.8, 0.14, CREAM);
  const BRASS = 0xe0b040;
  const list: FigureSpec[] = [];
  const v = new THREE.Vector3();
  const yaw0 = Math.atan2(m.elements[8], m.elements[10]);
  const play = (x: number, z: number, yaw: number, pose: Pose, cloth: number): THREE.Matrix4 => {
    v.set(x, H, z).applyMatrix4(m);
    list.push({ pose, look: { ...randomLook(p.rand), cloth, pants: 0x23262b, hair: 0x2b1d14, scale: 1.12 }, x: v.x, y: v.y, z: v.z, yaw: yaw0 + yaw, phase: p.rand() });
    return c.child(m, x, H, z, yaw);
  };
  // trompette
  const tr = play(-2.7, 0.5, 0.2, 'wind', 0xf6ead0);
  c.put(tr, c.box, 0, 1.76, 0.72, 0.07, 0.07, 0.66, BRASS);
  c.put(tr, c.cone8, 0, 1.76, 1.16, 0.2, 0.32, 0.2, BRASS, 0, -Math.PI / 2);
  // saxophone : tube penché, pavillon relevé
  const sax = play(-1.35, 0.75, 0.1, 'wind', RED);
  c.put(sax, c.cyl, 0, 1.34, 0.5, 0.06, 0.86, 0.06, BRASS, 0, -0.4);
  c.put(sax, c.cyl, 0, 0.96, 0.72, 0.09, 0.16, 0.09, BRASS, 0, Math.PI / 2);
  c.put(sax, c.cone8, 0, 1.16, 0.88, 0.2, 0.5, 0.2, BRASS, 0, Math.PI - 0.3);
  // trombone : la coulisse dépasse de l'estrade
  const tb = play(0.1, 0.6, 0, 'wind', TEAL);
  for (const x of [-0.06, 0.06]) c.put(tb, c.box, x, 1.74, 0.95, 0.045, 0.045, 1.5, BRASS);
  c.put(tb, c.cone8, 0.16, 1.86, 0.95, 0.24, 0.36, 0.24, BRASS, 0, -Math.PI / 2);
  // contrebasse
  const cb = play(1.5, 0.3, -0.15, 'cello', 0xf0b429);
  ball(c, cb, 0.05, 0.62, 0.5, 0.4, 0.42, 0.17, 0x8a4b22);
  ball(c, cb, 0.05, 1.12, 0.48, 0.3, 0.34, 0.15, 0x8a4b22);
  c.put(cb, c.box, 0.05, 1.7, 0.5, 0.08, 1.2, 0.07, DARK);
  ball(c, cb, 0.05, 2.34, 0.5, 0.1, 0.12, 0.1, DARK);
  // batterie
  const dr = play(2.85, -0.5, -0.2, 'timpani', 0xf6ead0);
  c.put(dr, c.cyl12, 0, 0.5, 0.95, 0.5, 0.4, 0.5, RED, 0, Math.PI / 2);
  c.put(dr, c.cyl12, 0, 0.5, 1.17, 0.46, 0.03, 0.46, CREAM, 0, Math.PI / 2);
  for (const x of [-0.5, 0.5]) {
    c.put(dr, c.cyl12, x, 0.86, 0.6, 0.27, 0.24, 0.27, TEAL);
    c.put(dr, c.cyl12, x * 1.7, 1.3, 0.85, 0.34, 0.03, 0.34, 0xe9c65a, 0, 0.2);
    d.put(dr, d.cyl, x * 1.7, 0.65, 0.85, 0.025, 1.3, 0.025, CHROME);
  }
  // danseurs devant l'estrade, chaises renversées par l'enthousiasme
  for (const [x, z, yaw] of [[-2.2, 2.9, 0.4], [-1.4, 3.1, -2.6], [0.9, 3, 1.2], [1.7, 3.2, -1.9], [3.1, 2.7, 3]] as const) person(m, x, 0, z, yaw, 'cheer');
  return list;
}
