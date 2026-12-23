/**
 * Rome — mobilier de rue et reliefs de façade : balcons fleuris, linge, pergolas, terrasses de trattoria, réverbères,
 * scooters en épi, petite église baroque, campanile de brique, barques. Tout est générique.
 * Repère local : base y = 0, façade / avant vers +z.
 */
import * as THREE from 'three';
import type { PropKit } from '../londres/kit';
import { ledge } from '../londres/street';

const TRAV = 0xf0e3c5;
const IRON = 0x2f3430;
const LINEN = [0xffffff, 0x8fc9e8, 0xf29aa8, 0xf5e27a, 0xd9603e, 0xa9cf78];

/** Dalle saillante, garde-corps de fer et cascade de fleurs ; `x` : axe, `y` : niveau du plancher. */
export function flowerBalcony(k: PropKit, m: THREE.Matrix4, x: number, y: number, w: number, bloom: number): void {
  ledge(k, m, x - w / 2, x + w / 2, y - 0.22, y, 0, 0.95, TRAV, true);
  ledge(k, m, x - w / 2, x + w / 2, y + 0.86, y + 0.96, 0.86, 0.94, IRON);
  for (const s of [-1, 1]) ledge(k, m, x + s * (w / 2 - 0.05) - 0.04, x + s * (w / 2 - 0.05) + 0.04, y, y + 0.9, 0.84, 0.94, IRON);
  ledge(k, m, x - w / 2 + 0.12, x + w / 2 - 0.12, y + 0.3, y + 0.62, 0.8, 1.1, 0x4f7d3a, true);
  ledge(k, m, x - w / 2 + 0.2, x + w / 2 - 0.2, y + 0.6, y + 0.82, 0.86, 1.14, bloom);
}

export function windowBox(k: PropKit, m: THREE.Matrix4, x: number, y: number, w: number, bloom: number): void {
  ledge(k, m, x - w / 2, x + w / 2, y - 0.05, y + 0.2, 0, 0.34, 0x4f7d3a, true);
  ledge(k, m, x - w / 2 + 0.05, x + w / 2 - 0.05, y + 0.2, y + 0.38, 0.05, 0.38, bloom);
}

/** Corde à linge devant une façade : pièces à deux faces. */
export function linen(k: PropKit, m: THREE.Matrix4, x0: number, x1: number, y: number, z: number, rand: () => number): void {
  ledge(k, m, x0, x1, y, y + 0.05, z - 0.02, z + 0.02, 0xe8e2d4);
  for (const x of [x0, x1]) ledge(k, m, x - 0.04, x + 0.04, y - 0.04, y + 0.08, 0, z, IRON, true);
  for (let x = x0 + 0.1; x < x1 - 0.6; ) {
    const w = 0.45 + rand() * 0.5;
    ledge(k, m, x, x + w, y - 0.7 - rand() * 0.6, y, z - 0.02, z + 0.02, LINEN[Math.floor(rand() * LINEN.length)]);
    x += w + 0.16;
  }
}

/** Altana : treille et bacs fleuris sur le toit, à `y`. */
export function pergola(k: PropKit, m: THREE.Matrix4, y: number, w: number, bloom: number): void {
  const x = w * 0.12;
  for (const dx of [-2.1, 2.1]) for (const z of [-2.2, -5]) k.box(x + dx, y - 0.1, z, 0.12, 2.3, 0.12, 0x6b4a32, 0, m);
  k.box(x, y + 2.15, -3.6, 5, 0.3, 3.6, 0x55833f, 0, m);
  k.box(x, y - 0.1, -1.7, 4.6, 0.5, 0.5, 0xa45a3a, 0, m);
  k.box(x, y + 0.4, -1.7, 4.4, 0.35, 0.45, bloom, 0, m);
}

/** Table de trattoria à nappe rouge et blanche, deux chaises ; parasol si `shade`. */
export function table(k: PropKit, m: THREE.Matrix4, x: number, z: number, shade: number | null, cloth = 0xc8402e): void {
  ledge(k, m, x - 0.5, x + 0.5, 0.5, 0.76, z - 0.5, z + 0.5, 0xf6f3ea);
  for (const [a, b] of [[-0.25, -0.25], [0.25, 0.25], [-0.25, 0.25], [0.25, -0.25]] as const) if (a === b) ledge(k, m, x + a - 0.25, x + a + 0.25, 0.7, 0.775, z + b - 0.25, z + b + 0.25, cloth);
  ledge(k, m, x - 0.05, x + 0.05, 0, 0.5, z - 0.05, z + 0.05, IRON);
  for (const s of [-1, 1]) {
    ledge(k, m, x + s * 0.85 - 0.2, x + s * 0.85 + 0.2, 0, 0.45, z - 0.2, z + 0.2, 0x7a5236);
    ledge(k, m, x + s * 1.05 - 0.04, x + s * 1.05 + 0.04, 0.45, 0.95, z - 0.2, z + 0.2, 0x7a5236);
  }
  if (shade === null) return;
  ledge(k, m, x - 0.04, x + 0.04, 0.76, 2.5, z - 0.04, z + 0.04, 0x7a5236);
  k.prim('cone4', x, 2.65, z, 1.9, 0.65, 1.9, shade, Math.PI / 4, m);
}

/** Réverbère romain : fût de fonte, double lanterne dorée. */
export function lamp(k: PropKit, m: THREE.Matrix4): void {
  k.prim('cone4', 0, 2.1, 0, 0.24, 4.2, 0.24, 0x2f3a34, 0, m);
  ledge(k, m, -0.75, 0.75, 3.75, 3.85, -0.05, 0.05, 0x2f3a34, true);
  for (const x of [-0.75, 0.75]) {
    ledge(k, m, x - 0.17, x + 0.17, 3.85, 4.35, -0.17, 0.17, 0xffe3a0, true);
    k.prim('cone4', x, 4.48, 0, 0.32, 0.28, 0.32, 0x2f3a34, Math.PI / 4, m);
  }
}

/** Lauriers-roses en pot. */
export function planter(k: PropKit, m: THREE.Matrix4, x: number, z: number, bloom: number): void {
  ledge(k, m, x - 0.35, x + 0.35, 0, 0.55, z - 0.35, z + 0.35, 0xb5623e);
  k.prim('cone8', x, 1.25, z, 0.6, 1.5, 0.6, 0x4f7d3a, 0, m);
  for (const [a, y, b] of [[0.3, 1, 0.2], [-0.25, 1.2, 0.25], [0.05, 1.5, 0.22]] as const) ledge(k, m, x + a - 0.12, x + a + 0.12, y, y + 0.24, z + b - 0.05, z + b + 0.15, bloom);
}

/** Église baroque : façade à deux ordres, fronton, volutes, nef, tambour et coupole. Façade en z = 0. Emprise 20 × 30 m. */
export function church(k: PropKit, m: THREE.Matrix4, s: number, wall: number, lead: number): void {
  const b = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number, under = false): void => ledge(k, m, x0 * s, x1 * s, y0 * s, y1 * s, z0 * s, z1 * s, c, under);
  b(-10, 10, 0, 12, -1.2, 0, TRAV);
  b(-10.4, 10.4, 11.4, 12.4, -1.4, 0.5, 0xfff4dc, true);
  b(-6, 6, 12.4, 20, -1.2, 0, TRAV);
  b(-6.4, 6.4, 19.4, 20.2, -1.4, 0.5, 0xfff4dc, true);
  k.gable(m, 0, 20.2 * s, -0.5 * s, 12.8 * s, 3 * s, 1.8 * s, TRAV);
  for (const x of [-9, -5.4, -2.6, 2.6, 5.4, 9]) b(x - 0.45, x + 0.45, 0, 11.4, 0, 0.45, 0xfff4dc);
  for (const x of [-5.2, -2.4, 2.4, 5.2]) b(x - 0.4, x + 0.4, 12.4, 19.4, 0, 0.4, 0xfff4dc);
  b(-1.5, 1.5, 0, 5.4, 0, 0.12, 0x5b3a22);
  for (const x of [-7.2, 7.2]) b(x - 0.9, x + 0.9, 0, 3.6, 0, 0.1, 0x5b3a22);
  b(-1.4, 1.4, 13.6, 17.6, 0, 0.12, 0x4a4a48);
  for (const g of [-1, 1]) k.prim('cyl6', g * 7.8 * s, 13.6 * s, -0.6 * s, 1.7 * s, 1 * s, 1.7 * s, TRAV, 0, m, Math.PI / 2);
  b(-7, 7, 0, 15, -27, -1.2, wall);
  k.gable(m, 0, 15 * s, -14 * s, 14.4 * s, 3 * s, 25.8 * s, 0xb5562f);
  k.cyl(0, 14 * s, -20 * s, 6.4 * s, 9 * s, wall, m);
  k.cyl(0, 22.4 * s, -20 * s, 6.9 * s, 0.8 * s, 0xfff4dc, m);
  k.dome(0, 23 * s, -20 * s, 6.5 * s, 7.4 * s, lead, m);
  k.cyl(0, 30 * s, -20 * s, 1.2 * s, 2.8 * s, 0xfff4dc, m, 6);
  k.cone(0, 32.8 * s, -20 * s, 1.3 * s, 1.7 * s, lead, m);
}

/** Campanile roman de brique à baies géminées, hauteur `h`, côté 5 m. */
export function campanile(k: PropKit, m: THREE.Matrix4, h: number): void {
  k.box(0, 0, 0, 5, h, 5, 0xb06a4a, 0, m);
  const n = Math.floor((h - 9) / 4.2);
  for (let i = 0; i <= n; i++) {
    const y = h - 0.4 - i * 4.2;
    k.box(0, y, 0, 5.5, 0.35, 5.5, TRAV, 0, m);
    if (i === n) break;
    for (let q = 0; q < 4; q++) {
      const f = new THREE.Matrix4().makeRotationY((q * Math.PI) / 2).premultiply(m);
      for (const x of [-1, 1]) k.face(x, y - 3.1, 2.53, 1.2, 2.2, 0x3d2c22, 0, f);
    }
  }
  k.prim('cone4', 0, h + 1.7, 0, 3.7, 3.4, 3.7, 0x9c4a2e, Math.PI / 4, m);
}

/** Barque de promenade à taud rayé, amarrée. Axe +z, 9 m. */
export function barge(k: PropKit, m: THREE.Matrix4, hull: number, tone: number): void {
  k.box(0, -0.3, 0, 2.6, 0.95, 7.4, hull, 0, m);
  k.prim('cone4', 0, 0.17, 4.6, 1.3, 2, 0.95, hull, 0, m, Math.PI / 2);
  k.box(0, 0.62, 0, 2.75, 0.12, 7.5, 0xf3ead3, 0, m);
  for (const x of [-1.05, 1.05]) for (const z of [-2.6, 2]) k.box(x, 0.7, z, 0.08, 1.5, 0.08, 0xf3ead3, 0, m);
  for (let i = 0; i < 5; i++) k.box(0, 2.15, -2.5 + i, 2.5, 0.1, 1, i % 2 ? 0xfbf6e8 : tone, 0, m);
}

/** Pan de mur antique en brique : arase irrégulière, chaînage de travertin, arc de décharge. Longueur `w` selon x. */
export function ruinWall(k: PropKit, m: THREE.Matrix4, w: number, h: number, rand: () => number): void {
  const n = Math.max(2, Math.round(w / 1.7));
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + (w * i) / n;
    const hh = h * (0.45 + rand() * 0.55);
    ledge(k, m, x0, x0 + w / n, 0, hh, -0.5, 0.5, i % 3 ? 0xb4694a : 0xa45a3a);
    k.face(x0 + w / n / 2, 0, -0.5, w / n, hh, 0xa45a3a, Math.PI, m);
    if (i % 2 === 0) ledge(k, m, x0 + 0.1, x0 + w / n, hh * 0.45, hh * 0.45 + 0.24, 0.5, 0.56, 0xe3d5b8);
  }
}

/** Basilique aux trois grandes voûtes de brique, ouvertes vers +z : largeur 36 m, profondeur 14 m. */
export function vaults(k: PropKit, m: THREE.Matrix4): void {
  const brick = new THREE.Color(0xb4694a);
  const brick2 = new THREE.Color(0xa45a3a);
  const deep = new THREE.Color(0x8a5238);
  const coffer = new THREE.Color(0xc98c68);
  const H = 17;
  const D = 13;
  const R = 5;
  const spring = 8;
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
  const N = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).transformDirection(m);
  const q = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, col: THREE.Color, n: THREE.Vector3): void => k.quad(a, b, c, d, col, n);
  const seg = 8;
  for (let i = 0; i < 3; i++) {
    const cx = (i - 1) * 12;
    const top = H - (i === 2 ? 2.4 : i * 0.7);
    for (const s of [-1, 1]) q(V(cx + s * R, 0, 0), V(cx + s * 6, 0, 0), V(cx + s * 6, top, 0), V(cx + s * R, top, 0), brick, N(0, 0, 1));
    for (const s of [-1, 1]) q(V(cx + s * R, 0, 0), V(cx + s * R, 0, -D), V(cx + s * R, spring, -D), V(cx + s * R, spring, 0), brick2, N(-s, 0, 0));
    for (let j = 0; j < seg; j++) {
      const a = (Math.PI * j) / seg;
      const b = (Math.PI * (j + 1)) / seg;
      const xa = cx + Math.cos(a) * R;
      const xb = cx + Math.cos(b) * R;
      const ya = spring + Math.sin(a) * R;
      const yb = spring + Math.sin(b) * R;
      q(V(xa, ya, 0), V(xb, yb, 0), V(xb, top, 0), V(xa, top, 0), brick, N(0, 0, 1));
      for (let z = 0; z < 4; z++) q(V(xa, ya, (-D * z) / 4), V(xb, yb, (-D * z) / 4), V(xb, yb, (-D * (z + 1)) / 4), V(xa, ya, (-D * (z + 1)) / 4), (j + z) % 2 ? coffer : deep, N(-Math.cos((a + b) / 2), -Math.sin((a + b) / 2), 0));
    }
    q(V(cx - R, 0, -D), V(cx + R, 0, -D), V(cx + R, spring + R, -D), V(cx - R, spring + R, -D), deep, N(0, 0, 1));
    for (const [y, h] of [[3, 2.6], [8.2, 2.6]] as const) for (const x of [-2.6, 0, 2.6]) k.face(cx + x, y, -D + 0.05, 1.5, h, 0x5a3626, 0, m);
    q(V(cx - 6, top, 0), V(cx + 6, top, 0), V(cx + 6, top, -D - 1), V(cx - 6, top, -D - 1), coffer, N(0, 1, 0));
    q(V(cx - 6, 0, -D - 1), V(cx + 6, 0, -D - 1), V(cx + 6, top, -D - 1), V(cx - 6, top, -D - 1), brick2, N(0, 0, -1));
    k.box(cx - 3, top, -4, 3, 1.1, 4, 0xa45a3a, 0.1, m);
    k.box(cx + 2.5, top, -8, 4, 0.6, 5, 0x7f9a4a, 0, m);
  }
  for (const s of [-1, 1]) {
    const top = s > 0 ? H - 2.4 : H;
    q(V(s * 18, 0, 0), V(s * 18, 0, -D - 1), V(s * 18, top, -D - 1), V(s * 18, top, 0), brick2, N(s, 0, 0));
    const f = new THREE.Matrix4().makeRotationY((s * Math.PI) / 2).setPosition(s * 18, 0, -7).premultiply(m);
    for (const y of [2.2, 8]) for (const x of [-3.6, 0, 3.6]) k.face(x, y, 0.05, 1.7, 3.4, 0x5a3626, 0, f);
    k.face(0, 6.4, 0.06, 13, 0.4, 0xe3d5b8, 0, f);
  }
}
