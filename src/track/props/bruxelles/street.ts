/**
 * Bruxelles — mobilier et vie de rue : baraque à frites, gaufres, chocolatier, terrasses, tram, mâts, réverbères,
 * abribus, massifs. Tout est générique, sans marque ni opérateur. Repère local : base y = 0, avant vers +z.
 */
import * as THREE from 'three';
import type { PropKit } from '../londres/kit';
import { lowDome } from '../londres/kit';
import { awning, ledge } from '../londres/street';
import { BXP } from './kit';
import type { Skin } from './skin';

const IRON = 0x22302a;

/** Baraque à frites : cabanon rayé, comptoir, enseigne, cornet géant sur le toit, mange-debout. */
export function friterie(k: PropKit, skin: Skin, m: THREE.Matrix4, rand: () => number): void {
  k.box(0, 0, 0, 5, 2.9, 3.4, 0xf4efe2, 0, m);
  for (let i = 0; i < 5; i++) ledge(k, m, -2.25 + i, -1.75 + i, 0, 2.9, 1.7, 1.74, BXP.beRed);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box(s * 2.52, 0, -1.2 + i * 1.2, 0.05, 2.9, 0.5, BXP.beRed, 0, m);
  k.box(0, 1.1, 1.76, 3.7, 1.35, 0.06, 0x3a2b22, 0, m);
  for (const x of [-1.2, -0.3, 0.7]) k.box(x, 1.12, 1.82, 0.6, 0.34, 0.05, BXP.fries, 0, m);
  k.box(0, 0.95, 2.1, 4, 0.16, 0.8, 0xd9d2c0, 0, m);
  awning(k, m, -2.6, 2.6, BXP.beRed, 3.1);
  k.box(0, 2.9, 0, 5.4, 0.22, 3.8, 0x5a5048, 0, m);
  k.box(0, 3.15, 1.62, 4.2, 1.12, 0.12, 0x5a5048, 0, m);
  skin.panel(m, -2, 2, 3.2, 4.2, 1.7, 'frites');
  k.prim('cone8', 0, 4.9, -0.3, 1.4, 3.2, 1.4, BXP.beRed, 0, m, Math.PI);
  k.cyl(0, 6.4, -0.3, 1.42, 0.25, BXP.white, m);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + rand() * 0.3;
    const r = 0.3 + rand() * 0.9;
    k.prim('box', Math.cos(a) * r, 6.9 + rand() * 0.6, Math.sin(a) * r - 0.3, 0.28, 1.6 + rand() * 0.6, 0.28, BXP.fries, 0, m, (rand() - 0.5) * 0.5, (rand() - 0.5) * 0.5);
  }
  lowDome(k, 0.4, 7.4, 0.1, 0.55, 0.35, 0xfff5dc, m);
  for (const x of [-3.7, 3.8]) {
    ledge(k, m, x - 0.05, x + 0.05, 0, 1.05, 2.4, 2.5, 0x555a60);
    k.cyl(x, 1.05, 2.45, 0.45, 0.06, 0xe8e2d4, m, 6);
    k.prim('cone4', x, 1.28, 2.4, 0.13, 0.32, 0.13, BXP.beRed, 0, m, Math.PI);
    k.box(x, 1.4, 2.4, 0.16, 0.18, 0.16, BXP.fries, 0.4, m);
  }
}

/** Chariot de gaufres, parasol et gaufre géante au sucre. */
export function gaufres(k: PropKit, skin: Skin, m: THREE.Matrix4): void {
  k.box(0, 0.35, 0, 3, 1, 1.5, 0x6e8fb0, 0, m);
  skin.panel(m, -1.4, 1.4, 0.45, 1.2, 0.76, 'gaufres');
  for (const x of [-1.1, 1.1]) k.prim('cyl6', x, 0.35, 0.72, 0.35, 0.1, 0.35, BXP.black, 0, m, Math.PI / 2);
  for (let i = 0; i < 4; i++) k.box(-1.05 + i * 0.7, 1.35, 0.2, 0.5, 0.12, 0.6, BXP.waffle, 0, m);
  k.box(0, 1.35, -0.5, 0.08, 1.9, 0.08, 0x777777, 0, m);
  k.cone(0, 3.1, -0.2, 2, 0.8, 0xf2e6c8, m);
  const y = 3.8;
  k.box(0, y, 0, 2.4, 1.7, 0.35, BXP.waffle, 0, m);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) k.face(-0.9 + i * 0.6, y + 0.18 + j * 0.5, 0.19, 0.4, 0.34, 0xa8691f, 0, m);
  k.box(0, y + 1.6, 0, 2.3, 0.16, 0.34, 0xfbfbf6, 0, m);
  for (const x of [-0.7, 0.1, 0.8]) k.prim('cone4', x, y + 1.95, 0, 0.2, 0.36, 0.2, 0xd8283a, 0, m, Math.PI);
}

/** Praline géante posée sur le toit du chocolatier. */
export function praline(k: PropKit, m: THREE.Matrix4, s: number): void {
  k.cyl(0, 0, 0, 1.7 * s, 0.7 * s, 0x4a2816, m);
  k.dome(0, 0.7 * s, 0, 1.6 * s, 1.3 * s, 0x6b3b22, m);
  for (const a of [-0.5, 0.1, 0.7]) k.box(a * s, 1.62 * s, 0, 0.16 * s, 0.35 * s, 1.9 * s, 0xf3e2c4, 0.5, m);
}

/** Table d'estaminet, deux chaises, bière ambrée ; parasol si `shade`. */
export function cafe(k: PropKit, m: THREE.Matrix4, x: number, z: number, shade: number | null, drink = 0xd98a22): void {
  ledge(k, m, x - 0.42, x + 0.42, 0.7, 0.76, z - 0.42, z + 0.42, 0x7a4a2c);
  ledge(k, m, x - 0.04, x + 0.04, 0, 0.7, z - 0.04, z + 0.04, IRON);
  ledge(k, m, x + 0.1, x + 0.24, 0.75, 1.02, z + 0.02, z + 0.16, drink);
  for (const s of [-1, 1]) {
    ledge(k, m, x + s * 0.82 - 0.2, x + s * 0.82 + 0.2, 0.4, 0.46, z - 0.2, z + 0.2, 0x9a5a30);
    k.face(x + s * 1.02, 0, z, 0.4, 0.95, 0x9a5a30, (-s * Math.PI) / 2, m);
    k.face(x + s * 1.02, 0, z, 0.4, 0.95, 0x9a5a30, (s * Math.PI) / 2, m);
  }
  if (shade === null) return;
  ledge(k, m, x - 0.04, x + 0.04, 0.75, 2.5, z - 0.04, z + 0.04, 0x7a5236);
  k.prim('cone4', x, 2.66, z, 1.9, 0.62, 1.9, shade, Math.PI / 4, m);
}

/** Réverbère bruxellois : fût de fonte, lanterne chaude couronnée. */
export function lamp(k: PropKit, m: THREE.Matrix4): void {
  k.prim('cone4', 0, 2.1, 0, 0.22, 4.2, 0.22, IRON, 0, m);
  ledge(k, m, -0.26, 0.26, 3.86, 3.94, -0.26, 0.26, IRON, true);
  k.prim('cone4', 0, 4.28, 0, 0.36, 0.7, 0.36, BXP.windowWarm, Math.PI / 4, m, Math.PI);
  k.prim('cone4', 0, 4.86, 0, 0.44, 0.46, 0.44, IRON, Math.PI / 4, m);
  ledge(k, m, -0.05, 0.05, 5.05, 5.35, -0.05, 0.05, BXP.gold);
}

/** Mât et drapeau ondulant (`drapeauUE` ou `drapeauBE`), tendu vers +x. */
export function mast(k: PropKit, skin: Skin, m: THREE.Matrix4, h: number, cell: string): void {
  k.prim('cone4', 0, h / 2, 0, 0.12, h, 0.12, 0xe8e8e8, 0, m);
  ledge(k, m, -0.1, 0.1, h - 0.1, h + 0.12, -0.1, 0.1, BXP.gold);
  skin.cloth(m, 0.08, 2.9, h - 2.1, h - 0.2, 0, cell);
}

/** Hampe oblique en façade et drapeau pendu, à la hauteur `y`. */
export function facadeFlag(k: PropKit, skin: Skin, m: THREE.Matrix4, x: number, y: number, cell: string): void {
  const f = new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(x, 0, 0).premultiply(m);
  k.prim('cone4', 0.85, y + 0.75, 0, 0.09, 2.3, 0.09, 0xf0ead8, 0, f, 0, -0.85);
  skin.cloth(f, 0.25, 2, y - 0.6, y + 0.75, 0, cell, 0.1);
}

/** Tram articulé de fantaisie, crème et bleu roi, longueur 22 m selon z. */
export function tram(k: PropKit, m?: THREE.Matrix4): void {
  const o = m ?? new THREE.Matrix4();
  const cream = 0xf6ead0;
  const blue = 0x2c5aa0;
  for (const [z, l] of [[-7.4, 7], [0, 6.6], [7.4, 7]] as const) {
    k.box(0, 0.35, z, 2.4, 1.15, l, blue, 0, o);
    k.box(0, 1.5, z, 2.4, 1.25, l, 0x2c3b46, 0, o);
    k.box(0, 2.75, z, 2.44, 0.45, l + 0.04, cream, 0, o);
    k.box(0, 1.42, z, 2.46, 0.12, l + 0.02, BXP.beYellow, 0, o);
    for (const s of [-1, 1]) for (let q = -l / 2 + 0.5; q <= l / 2 - 0.4; q += 1.95) k.box(s * 1.2, 1.5, z + q, 0.05, 1.25, 0.18, cream, 0, o);
    k.box(0, 3.2, z, 1.6, 0.22, l * 0.55, 0xb9c0c4, 0, o);
  }
  for (const z of [-3.6, 3.6]) k.box(0, 0.5, z, 2.1, 2.5, 0.9, 0x2a2f34, 0, o);
  for (const s of [-1, 1]) {
    k.box(0, 1.55, s * 10.93, 2, 1.15, 0.06, 0x3f5866, 0, o);
    k.box(0, 2.8, s * 10.95, 1.5, 0.32, 0.06, 0xffc54a, 0, o);
    for (const x of [-0.85, 0.85]) k.box(x, 0.72, s * 10.93, 0.3, 0.22, 0.06, 0xfff4c0, 0, o);
  }
  // pantographe
  k.prim('box', 0, 3.75, 0.5, 0.08, 0.08, 1.6, 0x3a4046, 0, o, 0.7);
  k.prim('box', 0, 4.35, 0.55, 0.08, 0.08, 1.6, 0x3a4046, 0, o, -0.5);
  k.box(0, 4.7, -0.1, 1.5, 0.07, 0.14, 0x3a4046, 0, o);
}

/** Abribus de verre, banc et panneau d'arrêt. */
export function shelter(k: PropKit, skin: Skin, m: THREE.Matrix4): void {
  k.box(0, 0.1, -0.7, 4.2, 2.3, 0.06, 0xa9c8d4, 0, m);
  k.box(0, 2.45, -0.1, 4.5, 0.12, 1.6, 0x2c5aa0, 0, m);
  for (const x of [-2.1, 2.1]) k.box(x, 0, 0.5, 0.09, 2.45, 0.09, IRON, 0, m);
  k.box(0, 0.42, -0.42, 3.2, 0.1, 0.42, 0x9a5a30, 0, m);
  skin.panel(m, -1.1, 1.1, 2.6, 3.15, 0.3, 'arret');
}

/** Bac de fleurs carré. */
export function tub(k: PropKit, m: THREE.Matrix4, x: number, z: number, tone: number): void {
  ledge(k, m, x - 0.45, x + 0.45, 0, 0.5, z - 0.45, z + 0.45, 0x8b9298);
  lowDome(k, x, 0.5, z, 0.52, 0.42, 0x4f7f3a, m);
  lowDome(k, x, 0.68, z, 0.4, 0.4, tone, m);
}

/** Aubette à journaux verte à coupole. */
export function kiosk(k: PropKit, m: THREE.Matrix4): void {
  k.cyl(0, 0, 0, 1.4, 2.5, 0x2f5a47, m, 6);
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Matrix4().makeRotationY(((i - 1) * Math.PI) / 3).premultiply(m);
    k.face(0, 0.9, 1.24, 1.1, 1.2, 0xffe0a0, 0, f);
    for (let j = 0; j < 3; j++) k.face(-0.35 + j * 0.35, 0.95, 1.26, 0.27, 0.42, [0xd8343a, 0x2f6db3, 0xf3f0e6][(i + j) % 3], 0, f);
  }
  k.cyl(0, 2.5, 0, 1.75, 0.2, BXP.gold, m, 6);
  k.dome(0, 2.7, 0, 1.4, 0.9, 0x2f5a47, m);
}
