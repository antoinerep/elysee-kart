/**
 * Berlin — mobilier et vie de rue : stands à saucisses, bretzels et glaces, tables de Biergarten, ours peints, vélos,
 * lanternes à gaz, feux piétons, colonnes d'affichage, tramway jaune, péniches, transats. Tout est générique et inventé,
 * sans marque ni opérateur. Repère local : base y = 0, avant vers +z.
 */
import * as THREE from 'three';
import type { Skin } from '../bruxelles/skin';
import { PropKit, lowDome, type DirectBatch } from '../londres/kit';
import { awning, ledge } from '../londres/street';
import { BER, PropKit as MonumentKit } from './kit';

const PI = Math.PI;
const GREEN = 0x24523f;
const WOOD = 0xb0763e;
const DARK = 0x2a2f34;
const RED = 0xd22f27;
const CREAM = 0xfbf3de;

/** Kit de rue qui écrit dans le même lot que les monuments : un seul maillage de décor fixe. */
export class StreetKit extends PropKit {
  constructor(batch: DirectBatch) {
    super();
    (this as { batch: DirectBatch }).batch = batch;
  }
}

/** Kit des monuments de Berlin, à écriture directe (construction plus rapide). */
export class FastKit extends MonumentKit {
  constructor(batch: DirectBatch) {
    super();
    (this as unknown as { batch: DirectBatch }).batch = batch;
  }
}

/** Stand à saucisses : cabanon rayé, comptoir, store, saucisse géante sur sa fourchette, mange-debout. */
export function wurstStand(k: PropKit, skin: Skin, m: THREE.Matrix4): void {
  k.box(0, 0, 0, 4.8, 2.8, 3, CREAM, 0, m);
  for (let i = 0; i < 5; i++) ledge(k, m, -2.2 + i, -1.75 + i, 0, 2.8, 1.5, 1.54, RED);
  k.face(0, 1.1, 1.57, 3.6, 1.35, 0x3a2b22, 0, m);
  for (const x of [-1.1, -0.2, 0.8]) k.face(x, 1.12, 1.6, 0.6, 0.3, 0xb8592f, 0, m);
  ledge(k, m, -1.9, 1.9, 0.95, 1.1, 1.5, 2.2, 0xe2d6bc, true);
  awning(k, m, -2.5, 2.5, RED, 3);
  k.box(0, 2.8, 0, 5.2, 0.2, 3.4, 0x5a5048, 0, m);
  k.box(0, 3, 1.42, 4.2, 1.1, 0.12, 0x5a5048, 0, m);
  skin.panel(m, -2, 2, 3.05, 4.05, 1.5, 'wurst');
  k.prim('cyl8', 0, 5.2, -0.2, 0.62, 3.6, 0.62, 0xb8592f, 0, m, 0, PI / 2 - 0.12);
  lowDome(k, -1.8, 5, -0.2, 0.62, 0.62, 0xa54c26, m, true);
  lowDome(k, 1.8, 5.4, -0.2, 0.62, 0.62, 0xa54c26, m, true);
  for (let i = 0; i < 5; i++) k.prim('box', -1.3 + i * 0.65, 5.72 + i * 0.07, -0.2, 0.5, 0.16, 0.5, i % 2 ? 0xf2c200 : 0xc8321f, 0.5, m);
  k.box(0, 3, -0.2, 0.18, 2, 0.18, 0xd9dde0, 0, m);
  for (const x of [-3.4, 3.4]) {
    ledge(k, m, x - 0.05, x + 0.05, 0, 1.05, 2.2, 2.3, 0x555a60);
    k.cyl(x, 1.05, 2.25, 0.45, 0.06, 0xf0ead8, m, 6);
    k.box(x, 1.1, 2.25, 0.4, 0.08, 0.2, 0xb8592f, 0.5, m);
  }
}

/** Triporteur à parasol : bretzels ou glaces (`cell` : enseigne). */
export function cart(k: PropKit, skin: Skin, m: THREE.Matrix4, cell: 'brezeln' | 'eis', tone: number): void {
  k.box(0, 0.4, 0, 2.6, 0.95, 1.3, tone, 0, m);
  skin.panel(m, -1.2, 1.2, 0.5, 1.1, 0.67, cell);
  for (const x of [-0.95, 0.95]) k.prim('cyl8', x, 0.4, 0.68, 0.4, 0.1, 0.4, DARK, 0, m, PI / 2);
  k.box(0, 1.35, -0.4, 0.07, 1.9, 0.07, 0xe8e8e8, 0, m);
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Matrix4().makeRotationY((i * PI) / 3).setPosition(0, 0, -0.2).premultiply(m);
    const [a, b, c] = [[-0.98, 3, 1.7], [0.98, 3, 1.7], [0, 3.8, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z).applyMatrix4(f));
    k.batch.tri(a, b, c, new THREE.Color(i % 2 ? 0xffffff : tone), new THREE.Vector3(0, 1, 0));
    k.batch.tri(a, b, c, new THREE.Color(i % 2 ? 0xe8e2d6 : tone), new THREE.Vector3(0, -1, 0));
  }
  if (cell === 'eis') {
    k.prim('cone8', 0, 4.4, -0.2, 0.42, 1.3, 0.42, 0xd99a4a, 0, m, PI);
    lowDome(k, 0, 5.1, -0.2, 0.55, 0.5, 0xffb0c4, m, true);
    lowDome(k, 0, 5.7, -0.2, 0.44, 0.4, 0xfff6dc, m, true);
  } else {
    for (const x of [-0.42, 0.42]) k.prim('torus', x, 4.6, -0.2, 0.46, 0.5, 1.5, 0xb8702a, 0, m);
    k.prim('box', 0, 4.25, -0.2, 1, 0.16, 0.16, 0xb8702a, 0, m, 0, 0.5);
    k.prim('box', 0, 4.25, -0.2, 1, 0.16, 0.16, 0xb8702a, 0, m, 0, -0.5);
  }
}

/** Table et bancs de brasserie, chopes ; parasol si `shade`. */
export function beerTable(k: PropKit, m: THREE.Matrix4, x: number, z: number, shade: number | null): void {
  ledge(k, m, x - 1.05, x + 1.05, 0.68, 0.76, z - 0.36, z + 0.36, 0xd99a4a);
  for (const s of [-0.8, 0.8]) ledge(k, m, x + s - 0.05, x + s + 0.05, 0, 0.68, z - 0.3, z + 0.3, GREEN);
  for (const s of [-1, 1]) {
    ledge(k, m, x - 1.05, x + 1.05, 0.4, 0.46, z + s * 0.72 - 0.14, z + s * 0.72 + 0.14, 0xd99a4a);
    ledge(k, m, x - 0.8, x + 0.8, 0, 0.4, z + s * 0.72 - 0.03, z + s * 0.72 + 0.03, GREEN);
  }
  for (const [u, w] of [[-0.5, 0.12], [0.45, -0.14]]) {
    ledge(k, m, x + u - 0.08, x + u + 0.08, 0.76, 0.98, z + w - 0.08, z + w + 0.08, 0xe8a02c);
    ledge(k, m, x + u - 0.09, x + u + 0.09, 0.98, 1.06, z + w - 0.09, z + w + 0.09, 0xfffbee);
  }
  if (shade === null) return;
  ledge(k, m, x - 0.04, x + 0.04, 0.76, 2.5, z - 0.04, z + 0.04, 0xf2ead6);
  k.prim('cone4', x, 2.7, z, 2.05, 0.7, 2.05, shade, PI / 4, m);
}

/** Ours peint debout, pattes levées : robe `coat`, motif `spot`, socle clair. ≈ 2,9 m. */
export function paintedBear(k: PropKit, m: THREE.Matrix4, coat: number, spot: number, muzzle = CREAM): void {
  ledge(k, m, -0.9, 0.9, 0, 0.45, -0.8, 0.8, 0xe6ddc8);
  for (const s of [-1, 1]) {
    k.prim('cone4', s * 0.4, 1, 0.05, 0.46, 1.5, 0.46, coat, PI / 4, m, PI);
    k.box(s * 0.42, 0.45, 0.28, 0.44, 0.26, 0.8, spot, 0, m);
    k.prim('box', s * 0.98, 2.65, 0.05, 0.34, 1.25, 0.36, coat, 0, m, 0, s * -0.5);
    lowDome(k, s * 1.28, 3.2, 0.05, 0.27, 0.24, spot, m, true);
    lowDome(k, s * 0.42, 3.72, 0, 0.22, 0.24, spot, m, true);
  }
  lowDome(k, 0, 1.75, 0, 0.78, 1, coat, m, true);
  lowDome(k, 0, 1.7, 0.24, 0.6, 0.75, spot, m, true);
  lowDome(k, 0, 3.2, 0.04, 0.62, 0.6, coat, m, true);
  lowDome(k, 0, 3.05, 0.46, 0.32, 0.25, muzzle, m, true);
  k.box(0, 3.1, 0.74, 0.18, 0.13, 0.12, DARK, 0, m);
  for (const s of [-1, 1]) k.box(s * 0.25, 3.36, 0.56, 0.11, 0.13, 0.08, DARK, 0, m);
}

/** Vélo de ville : roues à six pans, cadre teinté, panier. */
export function bike(k: PropKit, m: THREE.Matrix4, tone: number): void {
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
  const nx = new THREE.Vector3(1, 0, 0).transformDirection(m);
  const nb = nx.clone().negate();
  const strip = (a: readonly number[], b: readonly number[], w: number, c: number): void => {
    const l = Math.hypot(b[1] - a[1], b[0] - a[0]);
    const [oy, oz] = [((b[1] - a[1]) / l) * w, (-(b[0] - a[0]) / l) * w];
    for (const [n, x] of [[nx, 0.02], [nb, -0.02]] as const) k.quad(V(x, a[0] - oy, a[1] - oz), V(x, b[0] - oy, b[1] - oz), V(x, b[0] + oy, b[1] + oz), V(x, a[0] + oy, a[1] + oz), c, n);
  };
  for (const z of [-0.52, 0.52]) for (let i = 0; i < 6; i++) {
    const [a, b] = [(i * PI) / 3, ((i + 1) * PI) / 3];
    strip([0.36 + Math.sin(a) * 0.34, z + Math.cos(a) * 0.34], [0.36 + Math.sin(b) * 0.34, z + Math.cos(b) * 0.34], 0.035, DARK);
  }
  strip([0.36, -0.52], [0.8, -0.12], 0.035, tone);
  strip([0.36, -0.52], [0.36, 0], 0.035, tone);
  strip([0.36, 0], [0.86, 0.4], 0.04, tone);
  strip([0.36, 0], [0.86, -0.16], 0.035, tone);
  strip([0.36, 0.52], [1, 0.36], 0.035, tone);
  ledge(k, m, -0.08, 0.08, 0.88, 0.94, -0.3, -0.04, DARK);
  ledge(k, m, -0.26, 0.26, 1, 1.04, 0.32, 0.37, DARK);
  ledge(k, m, -0.17, 0.17, 0.74, 0.98, 0.42, 0.7, 0xb98a4e);
}

/** Lanterne à gaz berlinoise : mât vert, lanterne chaude à quatre pans. */
export function gasLamp(k: PropKit, m: THREE.Matrix4): void {
  k.prim('cone4', 0, 2.1, 0, 0.22, 4.2, 0.22, GREEN, 0, m);
  ledge(k, m, -0.28, 0.28, 4, 4.08, -0.28, 0.28, GREEN, true);
  k.prim('cone4', 0, 4.45, 0, 0.38, 0.75, 0.38, 0xffe9a8, PI / 4, m, PI);
  k.prim('cone4', 0, 5, 0, 0.46, 0.4, 0.46, GREEN, PI / 4, m);
}

/** Feu piéton stylisé : bonhomme à chapeau rouge (bras écartés) et vert (en marche). */
export function ampel(k: PropKit, m: THREE.Matrix4): void {
  ledge(k, m, -0.07, 0.07, 0, 2.2, -0.07, 0.07, 0x4a4f55);
  ledge(k, m, -0.24, 0.24, 2.1, 3.3, -0.05, 0.28, 0x2b2d31, true);
  for (const [y, c, walk] of [[3, 0xf04438, false], [2.45, 0x35e06a, true]] as const) {
    k.face(0, y - 0.25, 0.29, 0.4, 0.5, 0x111214, 0, m);
    k.face(0, y - 0.13, 0.3, 0.1, 0.18, c, 0, m);
    k.face(0, y + 0.05, 0.3, 0.22, 0.03, c, 0, m);
    k.face(0, y + 0.03, 0.3, 0.09, 0.12, c, 0, m);
    if (walk) for (const s of [-1, 1]) k.prim('plane', s * 0.05, y - 0.18, 0.3, 0.04, 0.16, 1, c, 0, m, 0, -s * 0.45);
    else {
      k.face(0, y - 0.02, 0.3, 0.28, 0.035, c, 0, m);
      k.face(0, y - 0.24, 0.3, 0.1, 0.12, c, 0, m);
    }
  }
}

/** Colonne d'affichage : affiches unies aux couleurs vives, chapeau vert. */
export function litfass(k: PropKit, m: THREE.Matrix4, seed: number): void {
  const posters = [0xf7f3e6, 0x3fa8c8, 0xf4a261, 0xe8588a, 0xf2c200, 0x5fa341, 0x6a4c93, 0xd22f27];
  k.cyl(0, 0, 0, 0.8, 0.3, GREEN, m);
  k.cyl(0, 0.3, 0, 0.7, 2.9, 0xf4ead0, m);
  for (let i = 0; i < 8; i++) {
    const f = new THREE.Matrix4().makeRotationY(((i + 0.5) * PI) / 4).premultiply(m);
    k.face(0, 0.45, 0.66, 0.5, 1.25, posters[(i * 3 + seed) % 8], 0, f);
    k.face(0, 1.85, 0.66, 0.5, 1.2, posters[(i * 5 + seed + 2) % 8], 0, f);
    k.face(0, 2.2 - (i % 2) * 1.3, 0.67, 0.26, 0.4, posters[(i + seed + 5) % 8], 0, f);
  }
  k.cyl(0, 3.2, 0, 0.88, 0.2, GREEN, m);
  lowDome(k, 0, 3.4, 0, 0.8, 0.6, GREEN, m);
}

/** Tramway articulé jaune vif, bandeau blanc, longueur 22 m selon z. */
export function tram(k: PropKit, m?: THREE.Matrix4): void {
  const o = m ?? new THREE.Matrix4();
  for (const [z, l] of [[-7.4, 7], [0, 6.6], [7.4, 7]] as const) {
    k.box(0, 0.35, z, 2.4, 1.2, l, BER.yellow, 0, o);
    k.box(0, 1.5, z, 2.4, 1.25, l, 0x2f3f4b, 0, o);
    k.box(0, 2.7, z, 2.44, 0.5, l + 0.04, 0xffe27a, 0, o);
    k.box(0, 0.35, z, 2.43, 0.3, l + 0.02, 0x3a3e45, 0, o);
    for (const s of [-1, 1]) for (let q = -l / 2 + 0.5; q <= l / 2 - 0.4; q += 1.95) k.box(s * 1.2, 1.5, z + q, 0.05, 1.25, 0.2, BER.yellow, 0, o);
    k.box(0, 3.2, z, 1.6, 0.22, l * 0.55, 0xd3d8da, 0, o);
  }
  for (const z of [-3.6, 3.6]) k.box(0, 0.5, z, 2.1, 2.5, 0.9, DARK, 0, o);
  for (const s of [-1, 1]) {
    k.box(0, 1.5, s * 10.93, 2.1, 1.2, 0.06, 0x466070, 0, o);
    for (const x of [-0.85, 0.85]) k.box(x, 0.75, s * 10.93, 0.32, 0.24, 0.06, 0xfff8d8, 0, o);
  }
  k.prim('box', 0, 3.75, 0.5, 0.08, 0.08, 1.6, DARK, 0, o, 0.7);
  k.prim('box', 0, 4.35, 0.55, 0.08, 0.08, 1.6, DARK, 0, o, -0.5);
  k.box(0, 4.7, -0.1, 1.5, 0.07, 0.14, DARK, 0, o);
}

/** Abribus : verre, toit jaune, banc, panneau d'arrêt. */
export function shelter(k: PropKit, skin: Skin, m: THREE.Matrix4): void {
  k.box(0, 0.1, -0.7, 4.2, 2.3, 0.06, 0xb4d6e2, 0, m);
  k.box(0, 2.45, -0.1, 4.5, 0.14, 1.6, BER.yellow, 0, m);
  for (const x of [-2.1, 2.1]) k.box(x, 0, 0.5, 0.09, 2.45, 0.09, DARK, 0, m);
  ledge(k, m, -1.6, 1.6, 0.42, 0.52, -0.6, -0.2, WOOD);
  skin.panel(m, -1.3, 1.3, 2.62, 3.27, 0.3, 'halt');
}

/** Péniche habitée ou de fret, longueur `len` selon z, flottaison y = 0. */
export function barge(k: PropKit, m: THREE.Matrix4, hull: number, cabin: number, len: number, cargo: boolean): void {
  k.box(0, -0.4, 0, 4.4, 1.6, len, hull, 0, m);
  k.box(0, 0.75, 0, 4.46, 0.22, len + 0.04, CREAM, 0, m);
  k.prim('cone4', 0, 0.4, len / 2 + 1.3, 3.1, 2.8, 1.12, hull, PI / 4, m, PI / 2);
  const zc = -len * 0.3;
  k.box(0, 1.2, zc, 3.6, 2.1, len * 0.3, cabin, 0, m);
  k.box(0, 3.3, zc, 4, 0.16, len * 0.33, CREAM, 0, m);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.face(s * 1.83, 1.9, zc + (i - 1) * len * 0.09, 1.1, 0.8, 0x34434f, (s * PI) / 2, m);
  for (const s of [-1, 1]) k.face(0, 1.9, zc + s * (len * 0.15 + 0.03), 2.4, 0.9, 0x34434f, s > 0 ? 0 : PI, m);
  if (cargo) {
    const heap = [0xe0b85a, 0xc8a04a, 0x6a6f76];
    for (let i = 0; i < 3; i++) k.prim('cone4', 0, 1.7, len * (0.02 + i * 0.15), 2.5, 1.7, 2.4, heap[i % 2], PI / 4, m);
  } else {
    // terrasse sur le pont : bacs fleuris, table, linge aux fanions
    for (const [i, z] of [0.02, 0.16, 0.3, 0.42].entries()) for (const s of [-1, 1]) {
      ledge(k, m, s * 1.7 - 0.35, s * 1.7 + 0.35, 1.2, 1.6, len * z - 0.7, len * z + 0.7, WOOD);
      lowDome(k, s * 1.7, 1.55, len * z, 0.6, 0.5, [0x5f9a3f, 0xe8486a, 0xf2c200, 0x5f9a3f][(i + (s > 0 ? 1 : 0)) % 4], m);
    }
    k.prim('cone4', 0, 3.5, len * 0.2, 2.1, 0.7, 2.1, 0xf08a3a, PI / 4, m);
    k.box(0, 1.2, len * 0.2, 0.08, 2.1, 0.08, CREAM, 0, m);
  }
}

/** Vieille rame de tramway à deux caisses arrondies, crème et vert, fenêtres allumées ; même gabarit que le tramway d'aujourd'hui. */
export function oldTram(k: PropKit, m?: THREE.Matrix4): void {
  const o = m ?? new THREE.Matrix4();
  for (const z of [-5.6, 5.6]) {
    k.box(0, 0.35, z, 2.4, 1.15, 10.4, 0x3f7a5a, 0, o);
    k.box(0, 1.5, z, 2.42, 0.1, 10.42, 0xf2c200, 0, o);
    k.box(0, 1.6, z, 2.36, 1.05, 10.3, 0xffdc94, 0, o);
    k.box(0, 2.65, z, 2.4, 0.4, 10.4, CREAM, 0, o);
    k.box(0, 3.05, z, 1.9, 0.26, 9.6, 0xd9d2bc, 0, o);
    for (const s of [-1, 1]) for (let q = -5; q <= 5.01; q += 1.25) k.box(s * 1.18, 1.6, z + q, 0.07, 1.05, 0.22, CREAM, 0, o);
    for (const s of [-1, 1]) {
      k.box(0, 1.6, z + s * 5.17, 1.9, 0.95, 0.06, 0xffe6b0, 0, o);
      k.prim('cyl8', 0, 1, z + s * 5.2, 0.2, 0.1, 0.2, 0xfff4cc, 0, o, PI / 2);
    }
  }
  k.box(0, 0.6, 0, 0.3, 0.2, 1.2, DARK, 0, o);
  k.prim('box', 0, 3.8, 5.6, 0.08, 0.08, 1.7, DARK, 0, o, 0.75);
  k.box(0, 4.75, 5, 1.5, 0.07, 0.14, DARK, 0, o);
}

/** Transat rayé. */
export function deckchair(k: PropKit, m: THREE.Matrix4, tone: number): void {
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.24;
    k.prim('box', x, 0.55, -0.1, 0.24, 0.05, 1.5, i % 2 ? CREAM : tone, 0, m, 0.6);
  }
  for (const s of [-0.38, 0.38]) k.prim('box', s, 0.42, 0, 0.06, 0.06, 1.3, WOOD, 0, m, -0.5);
}

/** Bac de fleurs. */
export function tub(k: PropKit, m: THREE.Matrix4, x: number, z: number, tone: number): void {
  ledge(k, m, x - 0.5, x + 0.5, 0, 0.55, z - 0.5, z + 0.5, 0xd9c8a4);
  lowDome(k, x, 0.5, z, 0.6, 0.45, 0x5f9a3f, m);
  lowDome(k, x, 0.72, z, 0.46, 0.42, tone, m);
}

/** Mât et drapeau ondulant, tendu vers +x. */
export function mast(k: PropKit, skin: Skin, m: THREE.Matrix4, h: number, cell: string): void {
  k.prim('cone4', 0, h / 2, 0, 0.12, h, 0.12, 0xf0f0f0, 0, m);
  skin.cloth(m, 0.08, 3, h - 2.2, h - 0.2, 0, cell);
}
