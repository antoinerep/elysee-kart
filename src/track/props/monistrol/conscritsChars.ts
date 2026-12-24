/**
 * Fête des conscrits — modèles : tracteur, plateau à foin décoré, équipage. Aucune marque.
 *
 * Repère du tracteur : essieu arrière au sol, +z vers l'avant. Repère du plateau : essieu au sol, +z vers le tracteur ;
 * plancher de `DECK.z0` à `DECK.z1`, attelage en `DECK.hitch`.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Duo } from '../lille/braderieStalls';
import { PropKit } from '../lille/kit';
import { randomLook, type FigureSpec, type Pose } from '../paris/manifFigures';
import { CLASSES, AGE_RATIO, LINE_RATIO, type Age, type Banner, type FeteSigns } from './conscritsTexts';

export const DECK = { y: 1.1, z0: -2.3, z1: 5.7, half: 1.25, hitch: 7.4 } as const;
/** Du bout du plateau au nez du tracteur (m). */
export const TRACTOR = { nose: 2.9, hook: 1.1, wheelbase: 2.05 } as const;
export const FLOAT_LENGTH = TRACTOR.nose + TRACTOR.hook + DECK.hitch - DECK.z0;
export const PANEL_W = 4;
/** Sommet du panneau d'âge (m au-dessus du sol). */
export const PANEL_TOP = 3.4 + PANEL_W / AGE_RATIO + 0.1;

/** Carrosserie, jantes. */
export const TRACTORS: ReadonlyArray<readonly [number, number]> = [
  [0xc8342a, 0xf3ead4], [0x2f7d3e, 0xf3ead4], [0x2f62b5, 0xf3ead4], [0xe87f1c, 0x4a4f57], [0x5fb0c9, 0xc8342a], [0xe0b21e, 0xc8342a],
];
const TYRE = 0x25262a;
const STRAW = 0xe2bf5c;
const STRAW_DARK = 0xc99f3e;
const WOOD = 0x9a6a3c;
const FLOWERS = [0xffffff, 0xff7fa8, 0xffd23f, 0xff6a3d, 0x9ad36a, 0x7fc8ff] as const;

/** Roues d'un essieu, à part pour qu'elles tournent : hauteur et avancée du moyeu, rayon. */
export interface Axle {
  kit: PropKit;
  z: number;
  r: number;
}

function wheel(k: PropKit, detail: PropKit, m: THREE.Matrix4, x: number, z: number, r: number, w: number, rim: number): void {
  k.put(m, k.cyl12, x, r, z, r, w, r, TYRE, 0, 0, Math.PI / 2);
  const out = x + Math.sign(x) * (w / 2 + 0.02);
  k.put(m, k.cyl, out, r, z, r * 0.6, 0.04, r * 0.6, rim, 0, 0, Math.PI / 2);
  for (const a of [0, Math.PI / 2]) detail.put(m, detail.box, out + Math.sign(x) * 0.03, r, z, 0.03, r * 1.1, r * 0.16, TYRE, 0, a);
}

/** Tracteur et son conducteur. `axles` : reçoit les roues (char roulant). */
export function tractor(k: Duo, m: THREE.Matrix4, tone: readonly [number, number], age: Age, axles?: Axle[]): void {
  const { c, d } = k;
  const [body, rim] = tone;
  const rear = axles ? new PropKit() : c;
  const front = axles ? new PropKit() : c;
  for (const s of [-1, 1]) {
    wheel(rear, axles ? rear : d, m, s * 0.92, 0, 0.88, 0.5, rim);
    wheel(front, axles ? front : d, m, s * 0.78, TRACTOR.wheelbase, 0.52, 0.32, rim);
    // garde-boue
    c.put(m, c.box, s * 0.86, 1.83, 0, 0.56, 0.09, 1.15, body);
    c.put(m, c.box, s * 0.86, 1.6, -0.72, 0.56, 0.5, 0.09, body, 0, 0.4);
    // phare, feu
    d.put(m, d.box, s * 0.32, 1.22, 2.86, 0.2, 0.16, 0.05, 0xfff3bf);
    d.put(m, d.box, s * 0.86, 1.6, -0.79, 0.24, 0.12, 0.05, 0xff4a30);
  }
  axles?.push({ kit: rear, z: 0, r: 0.88 }, { kit: front, z: TRACTOR.wheelbase, r: 0.52 });
  c.put(m, c.box, 0, 0.85, 0.9, 0.62, 0.42, 3.1, 0x4a4f57);
  c.put(m, c.box, 0, 1.3, 1.85, 0.82, 0.62, 1.95, body); // capot
  c.put(m, c.box, 0, 1.2, 2.84, 0.7, 0.56, 0.04, 0x2b2f36);
  for (const y of [1.05, 1.2, 1.35]) d.put(m, d.box, 0, y, 2.87, 0.6, 0.05, 0.02, rim);
  c.put(m, c.cyl, 0.26, 1.98, 1.5, 0.05, 0.9, 0.05, 0x3a3d42); // échappement
  c.put(m, c.box, 0, 1.12, 0.05, 1.1, 0.5, 1.2, body);
  // cabine : quatre montants et un toit, le conducteur se voit
  for (const x of [-0.58, 0.58]) for (const z of [-0.5, 0.78]) c.put(m, c.box, x, 2.15, z, 0.07, 1.5, 0.07, 0x2b2f36);
  c.put(m, c.box, 0, 2.95, 0.12, 1.4, 0.12, 1.6, body);
  // conducteur au canotier
  c.put(m, c.box, 0, 1.72, 0, 0.5, 0.62, 0.34, CLASSES[age]);
  c.put(m, c.box, 0, 2.2, 0.02, 0.27, 0.32, 0.27, 0xf0c8a4);
  c.put(m, c.cyl, 0, 2.39, 0.02, 0.32, 0.05, 0.32, 0xf7ecca);
  c.put(m, c.cyl, 0, 2.48, 0.02, 0.19, 0.16, 0.19, 0xf7ecca);
  d.put(m, d.cyl, 0, 1.82, 0.55, 0.2, 0.04, 0.2, 0x2b2f36, 0, 1.1); // volant
  // gerbe sur le capot
  for (const [x, h] of [[-0.2, FLOWERS[1]], [0.05, FLOWERS[0]], [0.26, FLOWERS[2]]] as const) d.put(m, d.ico, x, 1.72, 2.5, 0.15, 0.15, 0.15, h);
}

/** Botte carrée. */
export function bale(k: Duo, m: THREE.Matrix4, x: number, y: number, z: number, yaw = 0, tone: number = STRAW): void {
  const f = k.c.child(m, x, y, z, yaw);
  k.c.put(f, k.c.box, 0, 0.24, 0, 1, 0.48, 0.5, tone);
  for (const s of [-0.28, 0.28]) k.d.put(f, k.d.box, s, 0.245, 0, 0.05, 0.5, 0.52, STRAW_DARK);
}

/** Fauteuil : le doyen s'y enfonce jusqu'au plaid. */
function armchair(k: Duo, m: THREE.Matrix4, x: number, z: number, yaw: number, tone: number): THREE.Matrix4 {
  const f = k.c.child(m, x, DECK.y, z, yaw);
  k.c.put(f, k.c.box, 0, 0.27, 0, 0.94, 0.5, 0.8, tone);
  k.c.put(f, k.c.box, 0, 0.75, -0.36, 0.94, 1, 0.2, tone);
  for (const s of [-1, 1]) k.c.put(f, k.c.box, s * 0.44, 0.5, 0.05, 0.18, 0.5, 0.8, tone);
  k.c.put(f, k.c.box, 0, 0.48, 0.24, 0.66, 0.2, 0.5, 0xf3ead4); // plaid
  k.d.put(f, k.d.box, 0, 0.485, 0.24, 0.14, 0.21, 0.51, 0xc8342a);
  k.d.put(f, k.d.box, 0, 0.485, 0.24, 0.67, 0.21, 0.12, 0xc8342a);
  return f;
}

export interface FloatOptions {
  age: Age;
  /** Côté route : +1 = +x local (à gauche du char), −1. */
  roadSide: 1 | -1;
  /** Rotation du panneau d'âge vers la route (rad). */
  turn: number;
  /** Banderole à l'arrière (char roulant). */
  tail?: Banner;
  axles?: Axle[];
}

/** Bouches des canons à confettis, dans le repère du plateau. */
export const MUZZLES: ReadonlyArray<readonly [number, number, number]> = [[-1, DECK.y + 1.35, 5.2], [1, DECK.y + 1.35, 5.2]];

/** Plateau à foin décoré. Renvoie l'équipage, dans le repère du plateau. */
export function hayWagon(k: Duo, signs: FeteSigns, m: THREE.Matrix4, o: FloatOptions, rand: () => number): FigureSpec[] {
  const { c, d } = k;
  const tone = CLASSES[o.age];
  const { y, z0, z1, half } = DECK;
  const mid = (z0 + z1) / 2;
  const len = z1 - z0;
  // châssis, roues, timon
  c.put(m, c.box, 0, y - 0.09, mid, half * 2, 0.18, len, WOOD);
  c.put(m, c.box, 0, y - 0.32, mid, 0.9, 0.24, len - 0.6, 0x4a4f57);
  const wk = o.axles ? [new PropKit(), new PropKit()] : [c, c];
  [0, 4.4].forEach((z, i) => {
    for (const s of [-1, 1]) wheel(wk[i], o.axles ? wk[i] : d, m, s * 0.98, z, 0.42, 0.28, 0xf3ead4);
    o.axles?.push({ kit: wk[i], z, r: 0.42 });
  });
  c.put(m, c.box, 0, 0.72, (z1 + DECK.hitch) / 2 + 0.1, 0.14, 0.14, DECK.hitch - z1 + 0.5, 0x4a4f57);
  // jupes de papier : bande de couleur, banderole côté route (des deux côtés si le char roule)
  for (const s of [-1, 1] as const) {
    c.put(m, c.box, s * (half + 0.02), y - 0.32, mid, 0.05, 0.5, len, 0xfff8e6);
    c.put(m, c.box, s * (half + 0.03), y - 0.02, mid, 0.06, 0.12, len, tone);
    if (s === o.roadSide || o.axles) {
      const w = len - 0.2;
      const f = c.child(m, s * (half + 0.12), y + 0.02, mid, (s * Math.PI) / 2);
      c.put(f, c.box, 0, 0, -0.04, w, w / LINE_RATIO, 0.06, tone);
      signs.add(f, w, `s${o.age}`);
    }
  }
  c.put(m, c.box, 0, y - 0.3, z0 - 0.02, half * 2, 0.5, 0.05, tone);
  if (o.tail) {
    // sous le panneau, à hauteur de pare-brise des karts qui suivent
    const f = c.child(m, 0, y + 0.05, z0 - 0.12, Math.PI);
    c.put(f, c.box, 0, 0, -0.04, 3.1, 0.46, 0.06, WOOD);
    signs.add(f, 3.04, o.tail);
  }
  // ridelle avant et arceau fleuri
  for (const x of [-1.1, 0, 1.1]) c.put(m, c.box, x, y + 0.75, z1 - 0.08, 0.1, 1.5, 0.1, WOOD);
  for (const h of [0.4, 0.8, 1.2]) c.put(m, c.box, 0, y + h, z1 - 0.08, half * 2, 0.12, 0.06, WOOD);
  // panneau d'âge, tout en haut, à l'arrière : on le lit en arrivant
  const ph = PANEL_W / AGE_RATIO;
  const pf = c.child(m, 0, 3.4 + ph / 2, z0 + 0.45, Math.PI - o.turn * o.roadSide);
  for (const x of [-1.05, 1.05]) c.put(pf, c.box, x, (y - 3.4 - ph) / 2, -0.07, 0.1, 3.4 - y, 0.1, WOOD);
  c.put(pf, c.box, 0, 0, -0.07, PANEL_W + 0.2, ph + 0.2, 0.1, 0xfff8e6);
  signs.add(pf, PANEL_W, o.age);
  signs.add(c.child(pf, 0, 0, -0.14, Math.PI), PANEL_W, o.age);
  // fleurs en papier : cadre du panneau, bords du plateau
  let n = 0;
  const flower = (kit: PropKit, f: THREE.Matrix4, x: number, fy: number, z: number, r: number): void => kit.put(f, kit.ico, x, fy, z, r, r, r, n++ % 3 === 1 ? tone : FLOWERS[n % FLOWERS.length], n);
  for (let i = 0; i <= 8; i++) {
    const x = (i / 8 - 0.5) * (PANEL_W + 0.2);
    flower(c, pf, x, ph / 2 + 0.12, 0, 0.17);
    if (i % 2 === 0) flower(d, pf, x, -ph / 2 - 0.12, 0, 0.14);
  }
  for (const s of [-1, 1]) for (let i = 0; i <= 11; i++) flower(s === o.roadSide ? c : d, m, s * (half + 0.12), y + 0.5 + Math.sin((i / 11) * Math.PI * 4) * 0.08, z0 + (len * i) / 11, 0.13);
  // bottes de paille en bordure
  for (const z of [-0.7, 1, 2.7]) bale(k, m, -o.roadSide * 0.85, y, z + 0.4, Math.PI / 2, n++ % 2 ? STRAW : 0xd9b250);
  bale(k, m, -0.55, y, z1 - 0.5);
  bale(k, m, 0.55, y, z1 - 0.5);
  bale(k, m, 0, y + 0.48, z1 - 0.5);
  // canons à confettis
  for (const [x, , z] of MUZZLES) {
    c.put(m, c.cyl, x, y + 0.95, z - 0.1, 0.15, 0.95, 0.15, tone, 0, 0.15, -x * 0.25);
    c.put(m, c.cyl, x * 1.1, y + 1.38, z - 0.03, 0.2, 0.12, 0.2, 0xffc928, 0, 0.15, -x * 0.25);
  }

  const crew: FigureSpec[] = [];
  const old = o.age >= 60;
  const add = (x: number, fy: number, z: number, yaw: number, pose: Pose, scale = 1): void => {
    const look = randomLook(rand);
    crew.push({
      pose,
      look: { ...look, cloth: tone, pants: rand() < 0.5 ? 0x26304a : 0xf1ede4, hair: old ? 0xe8e6e0 : look.hair, scale },
      x, y: fy, z, yaw, phase: rand(),
    });
  };
  // face à la route et aux karts qui arrivent
  const out = (o.roadSide * Math.PI) / 2;
  if (o.age === 90) {
    [-1.3, 0, 1.3, 2.6].forEach((z, i) => {
      const yaw = out + o.roadSide * 0.45;
      const f = armchair(k, m, 0.25 * o.roadSide, z, yaw, [0x8c3b4a, 0x3f6b5a, 0x7a5a3c, 0x4a5a8a][i]);
      const v = new THREE.Vector3(0, -0.38, -0.04).applyMatrix4(new THREE.Matrix4().copy(m).invert().multiply(f));
      add(v.x, v.y, v.z, yaw, i % 2 ? 'cheer' : 'fist', 0.98);
    });
    add(0.3 * o.roadSide, y, 3.8, out, 'cheer');
  } else {
    [-1.35, -0.6, 0.2, 1.15, 2.1, 3.05, 4].forEach((z, i) => {
      const x = (i % 2 ? 0.7 : 0.05) * o.roadSide + (rand() - 0.5) * 0.2;
      add(x, y, z, i === 0 ? Math.PI : out + (rand() - 0.2) * 0.9 * o.roadSide, i % 3 === 1 ? 'fist' : 'cheer', 0.96 + rand() * 0.1);
    });
  }
  return crew;
}

/** Maillage d'un véhicule roulant : `aSpin` (avancée, hauteur du moyeu, rayon ; rayon nul : fixe). */
export function rollingGeometry(k: Duo, axles: readonly Axle[]): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const push = (g: THREE.BufferGeometry, z: number, r: number): void => {
    const n = g.getAttribute('position')?.count;
    if (!n) return;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([z, r, r], i * 3);
    g.setAttribute('aSpin', new THREE.BufferAttribute(a, 3));
    parts.push(g);
  };
  push(k.c.build(), 0, 0);
  push(k.d.build(), 0, 0);
  for (const a of axles) {
    push(a.kit.build(), a.z, a.r);
    a.kit.dispose();
  }
  const g = mergeGeometries(parts, false);
  if (!g) throw new Error('conscrits : fusion impossible');
  for (const p of parts) p.dispose();
  return g;
}
