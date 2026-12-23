/**
 * Braderie de Lille — les étals. Chaque fonction remplit deux lots : `c` (l'essentiel, toujours dessiné) et `d` (le
 * bric-à-brac, dessiné de près). Repère : +z vers la chaussée, x le long de la rue, plateau à `TABLE` m (au-dessus du
 * muret, pour que la marchandise se voie depuis un kart).
 */
import * as THREE from 'three';
import { fryCone } from './details';
import type { PropKit } from './kit';
import type { SignId } from './braderieTexts';

export interface Duo {
  c: PropKit;
  d: PropKit;
}
type Rand = () => number;

const TABLE = 1.05;
const WOOD = 0x9a6a40;
const DARK = 0x5e3b22;
const IRON = 0x2b2f36;
const GOLD = 0xd4a93a;
const CREAM = 0xf3ead4;
const TONES = [0xd7263d, 0x2e62b5, 0x2f7d52, 0xf0b429, 0xe8743b, 0x7a4b9c, 0x2a9d9a, 0xf3ead4, 0xd65f86];
const pick = <V>(a: readonly V[], r: Rand): V => a[Math.floor(r() * a.length) % a.length];

/** Toile rayée à deux pans, plate ou inclinée, sur quatre mâts. */
function canopy(k: Duo, f: THREE.Matrix4, w: number, r: Rand): void {
  const tone = pick(TONES, r);
  const alt = tone === CREAM ? pick(TONES, r) : CREAM;
  const c = [new THREE.Color(tone), new THREE.Color(alt)];
  const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(f);
  const N = (y: number, z: number): THREE.Vector3 => new THREE.Vector3(0, y, z).transformDirection(f);
  const kind = r();
  const n = kind < 0.6 ? 4 : 2;
  const top = 3 + r() * 0.35;
  const [zr, yf, yb] = kind < 0.45 ? [-0.1, top - 0.6, top - 0.55] : [-1, top - 0.75, top - 0.1];
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 - 0.15 + (i * (w + 0.3)) / n;
    const x1 = x0 + (w + 0.3) / n;
    const col = c[i % 2];
    k.c.batch.quad(P(x0, top, zr), P(x1, top, zr), P(x1, yf, 1.15), P(x0, yf, 1.15), col, N(1, 0.5));
    if (kind < 0.45) k.c.batch.quad(P(x0, top, zr), P(x1, top, zr), P(x1, yb, -1.1), P(x0, yb, -1.1), col, N(1, -0.5));
    // lambrequin
    k.c.batch.quad(P(x0, yf, 1.15), P(x1, yf, 1.15), P(x1, yf - 0.28, 1.17), P(x0, yf - 0.28, 1.17), c[(i + 1) % 2], N(0, 1));
  }
  for (const s of [-1, 1]) {
    k.d.put(f, k.d.box, s * (w / 2), yf / 2, 1.05, 0.07, yf, 0.07, IRON);
    k.d.put(f, k.d.box, s * (w / 2), top / 2, -1, 0.07, top, 0.07, IRON);
  }
}

export function parasol(k: PropKit, f: THREE.Matrix4, x: number, z: number, radius: number, tone: number, h = 2.7): void {
  k.put(f, k.box, x, h / 2, z, 0.07, h, 0.07, CREAM);
  // toile à huit pans, deux couleurs
  const top = new THREE.Vector3(x, h + 0.35, z).applyMatrix4(f);
  const a = new THREE.Color(tone);
  const b = new THREE.Color(tone === CREAM ? 0xd7263d : CREAM);
  const rim = (i: number): THREE.Vector3 => new THREE.Vector3(x + Math.cos((i * Math.PI) / 4) * radius, h - 0.25, z + Math.sin((i * Math.PI) / 4) * radius).applyMatrix4(f);
  for (let i = 0; i < 8; i++) k.batch.tri(rim(i), rim(i + 1), top, i % 2 ? a : b, new THREE.Vector3(0, 1, 0));
}

/** Tréteaux et plateau, ou table nappée. */
function table(k: Duo, f: THREE.Matrix4, w: number, r: Rand): void {
  if (r() < 0.55) {
    const cloth = pick([CREAM, 0xe9d8b4, 0xb9d0dd, 0xc94b4b, 0x6f9a7a, 0xe0b04a], r);
    k.c.span(f, -w / 2, w / 2, 0.12, TABLE, -0.6, 0.6, cloth);
  } else {
    k.c.span(f, -w / 2, w / 2, TABLE - 0.07, TABLE, -0.62, 0.62, WOOD);
    for (const x of [-w / 2 + 0.45, w / 2 - 0.45]) for (const s of [-1, 1]) k.d.put(f, k.d.box, x, TABLE / 2, s * 0.28, 0.07, TABLE + 0.06, 0.07, DARK, 0, s * 0.35);
  }
}

type Goods = (k: Duo, f: THREE.Matrix4, w: number, r: Rand) => void;

const vaisselle: Goods = ({ c, d }, f, w, r) => {
  const tones = [0xfdfaf0, 0x9fc4e0, 0xe7c8a0, 0x3d6fb0, 0xf2efe4];
  for (let x = -w / 2 + 0.35; x < w / 2 - 0.2; x += 0.55) {
    const n = 0.12 + r() * 0.4;
    (r() < 0.5 ? c : d).put(f, c.cyl, x, TABLE + n / 2, 0.1 + r() * 0.3, 0.24, n, 0.24, pick(tones, r));
    if (r() < 0.6) {
      d.put(f, d.ico, x + 0.1, TABLE + 0.2, -0.3, 0.2, 0.22, 0.2, pick(tones, r));
      d.put(f, d.box, x + 0.32, TABLE + 0.24, -0.3, 0.16, 0.06, 0.06, GOLD);
    }
  }
  // assiettes debout sur un dressoir
  c.span(f, -w / 2 + 0.2, w / 2 - 0.2, TABLE, TABLE + 1.05, -0.62, -0.54, DARK);
  for (let i = 0; i < 5; i++) d.put(f, d.cyl, -w / 2 + 0.6 + (i * (w - 1.2)) / 4, TABLE + 0.72, -0.5, 0.25, 0.04, 0.25, tones[(i * 2) % 5], 0, Math.PI / 2);
};

const lampes: Goods = ({ c, d }, f, w, r) => {
  const shades = [0xf2c14e, 0xe98a5b, 0x7fb69a, 0xf6e7c1, 0xc94b4b, 0x7f9fd1];
  for (let i = 0; i < 6; i++) {
    const x = -w / 2 + 0.4 + (i * (w - 0.8)) / 5;
    const h = 0.4 + r() * 0.6;
    const z = i % 2 ? -0.3 : 0.25;
    d.put(f, d.box, x, TABLE + h / 2, z, 0.08, h, 0.08, i % 3 ? GOLD : 0x8d949c);
    c.put(f, c.cone8, x, TABLE + h + 0.12, z, 0.3, 0.38, 0.3, shades[(i + Math.floor(r() * 3)) % 6]);
  }
  // lampadaire et lustre suspendu
  c.put(f, c.box, w / 2 + 0.25, 1, 0.5, 0.07, 2, 0.07, GOLD);
  c.put(f, c.cone8, w / 2 + 0.25, 2.1, 0.5, 0.42, 0.5, 0.42, pick(shades, r));
  d.put(f, d.cyl, 0, 2.35, 0.2, 0.45, 0.06, 0.45, GOLD);
  for (let i = 0; i < 5; i++) d.put(f, d.box, Math.cos(i * 1.257) * 0.42, 2.47, 0.2 + Math.sin(i * 1.257) * 0.42, 0.06, 0.2, 0.06, 0xfff3c0);
};

const vinyles: Goods = ({ c, d }, f, w, r) => {
  const n = Math.floor((w - 0.4) / 0.95);
  for (let b = 0; b < n; b++) {
    const x = -w / 2 + 0.65 + b * 0.95;
    c.span(f, x - 0.4, x + 0.4, TABLE, TABLE + 0.32, -0.2, 0.5, WOOD);
    for (let i = 0; i < 5; i++) d.put(f, d.box, x, TABLE + 0.42, 0.38 - i * 0.13, 0.66, 0.5, 0.035, pick(TONES, r), 0, -0.3);
  }
  // disques accrochés et pavillon de gramophone
  for (let i = 0; i < 4; i++) {
    const x = -w / 2 + 0.7 + i * 0.75;
    c.put(f, c.cyl, x, TABLE + 1.15 + (i % 2) * 0.25, -0.55, 0.33, 0.03, 0.33, 0x15151a, 0, Math.PI / 2);
    d.put(f, d.cyl, x, TABLE + 1.15 + (i % 2) * 0.25, -0.52, 0.12, 0.03, 0.12, pick(TONES, r), 0, Math.PI / 2);
  }
  c.put(f, c.box, w / 2 - 0.4, TABLE + 0.15, -0.35, 0.5, 0.3, 0.5, DARK);
  c.put(f, c.cone8, w / 2 - 0.4, TABLE + 0.75, -0.1, 0.42, 0.75, 0.42, GOLD, 0, -Math.PI / 2 - 0.5);
};

const tableaux: Goods = ({ c, d }, f, w, r) => {
  // cimaise pleine de cadres dorés
  c.span(f, -w / 2, w / 2, 0.5, 2.5, -0.62, -0.55, 0x7d3b3b);
  let x = -w / 2 + 0.1;
  while (x < w / 2 - 0.6) {
    const fw = 0.6 + r() * 0.65;
    if (x + fw > w / 2) break;
    const two = r() < 0.5;
    for (const [y, h] of two ? [[1.25, 0.62], [2.02, 0.62]] : [[1.65, 1.2]]) {
      const cx = x + fw / 2;
      c.put(f, c.box, cx, y, -0.5, fw, h, 0.08, r() < 0.7 ? GOLD : DARK);
      const sky = pick([0x8fc1e0, 0xf3d9a4, 0x2f4a6b, 0xe8a07a, 0xd8e3cf], r);
      d.put(f, d.box, cx, y, -0.45, fw - 0.16, h - 0.16, 0.05, sky);
      d.put(f, d.box, cx, y - h * 0.2, -0.43, fw - 0.16, h * 0.34, 0.05, pick([0x4d7a45, 0x2e62b5, 0x8a5a36, 0xc94b4b], r));
      if (r() < 0.6) d.put(f, d.ico, cx + (r() - 0.5) * 0.3, y + h * 0.12, -0.4, 0.1, 0.13, 0.05, pick(TONES, r));
    }
    x += fw + 0.08;
  }
  // chevalet devant
  const ex = (r() - 0.5) * w * 0.5;
  for (const s of [-1, 1]) d.put(f, d.box, ex + s * 0.25, 0.85, 0.7, 0.06, 1.7, 0.06, WOOD, 0, -0.12, s * 0.12);
  c.put(f, c.box, ex, 1.45, 0.8, 0.95, 0.75, 0.06, GOLD, 0, -0.12);
  c.put(f, c.box, ex, 1.45, 0.84, 0.78, 0.58, 0.05, pick([0x8fc1e0, 0xe8a07a, 0xf0b429], r), 0, -0.12);
};

const fripes: Goods = ({ c, d }, f, w, r) => {
  for (const z of [0.35, -0.55]) {
    const y = z > 0 ? 1.75 : 2.25;
    c.put(f, c.box, 0, y, z, w, 0.05, 0.05, 0x9aa0a8);
    for (const s of [-1, 1]) d.put(f, d.box, (s * w) / 2, y / 2, z, 0.06, y, 0.06, 0x9aa0a8);
    let i = 0;
    for (let x = -w / 2 + 0.22; x < w / 2 - 0.1; x += 0.3 + r() * 0.12, i++) {
      const l = 0.6 + r() * 0.55;
      (i % 2 ? d : c).put(f, c.box, x, y - l / 2 - 0.05, z, 0.17, l, 0.5, pick(TONES, r), 0.25);
    }
  }
  for (let i = 0; i < 3; i++) d.put(f, d.cyl, -w / 2 + 0.6 + i * 0.7, 2.42, -0.4, 0.24, 0.12, 0.24, pick(TONES, r));
};

function bike(k: Duo, f: THREE.Matrix4, x: number, z: number, tone: number, lean: number): void {
  const m = k.c.child(f, x, 0.12, z, lean);
  for (const s of [-0.55, 0.55]) {
    k.c.put(m, k.c.cyl, s, 0.4, 0, 0.4, 0.05, 0.4, 0x24242a, 0, Math.PI / 2);
    k.d.put(m, k.d.cyl, s, 0.4, 0.01, 0.31, 0.06, 0.31, 0xd9dde0, 0, Math.PI / 2);
  }
  k.c.put(m, k.c.box, 0, 0.82, 0, 0.8, 0.06, 0.06, tone, 0, 0, 0.1);
  k.c.put(m, k.c.box, 0.05, 0.6, 0, 0.75, 0.06, 0.06, tone, 0, 0, 0.75);
  k.d.put(m, k.d.box, -0.3, 0.7, 0, 0.06, 0.7, 0.06, tone, 0, 0, 0.3);
  k.d.put(m, k.d.box, 0.45, 0.78, 0, 0.06, 0.75, 0.06, tone, 0, 0, 0.25);
  k.d.put(m, k.d.box, -0.36, 1.05, 0, 0.3, 0.07, 0.16, DARK);
  k.d.put(m, k.d.box, 0.36, 1.15, 0, 0.06, 0.06, 0.55, 0xc0c4c8);
}

const velos: Goods = (k, f, w, r) => {
  const n = Math.floor(w / 1.4);
  for (let i = 0; i < n; i++) {
    // sur une estrade, pour dépasser du muret
    k.c.span(f, -w / 2 + i * 1.5, -w / 2 + i * 1.5 + 1.45, 0, 0.45, -0.7, 0.8, WOOD);
    bike(k, k.c.child(f, 0, 0.4, 0), -w / 2 + 0.72 + i * 1.5, 0.35, pick(TONES, r), 0.25 - r() * 0.5);
    bike(k, k.c.child(f, 0, 0.4, 0), -w / 2 + 0.72 + i * 1.5, -0.4, pick(TONES, r), 0.25 - r() * 0.5);
  }
};

const meubles: Goods = ({ c, d }, f, w, r) => {
  // armoire, commode à miroir, chaises empilées, fauteuil
  const ax = -w / 2 + 0.65;
  c.span(f, ax - 0.6, ax + 0.6, 0.1, 2.35, -0.65, 0, 0x7a4a28);
  c.span(f, ax - 0.7, ax + 0.7, 2.35, 2.5, -0.72, 0.08, DARK);
  for (const s of [-1, 1]) {
    d.span(f, ax + s * 0.3 - 0.24, ax + s * 0.3 + 0.24, 0.3, 2.15, 0, 0.04, 0x9a6236);
    d.put(f, d.ico, ax + s * 0.08, 1.2, 0.06, 0.05, 0.05, 0.05, GOLD);
  }
  const cx = ax + 1.5;
  c.span(f, cx - 0.6, cx + 0.6, 0.1, 1.15, -0.45, 0.2, 0xb87943);
  for (let i = 0; i < 3; i++) d.span(f, cx - 0.52, cx + 0.52, 0.2 + i * 0.31, 0.46 + i * 0.31, 0.2, 0.24, 0x9a5f30);
  c.put(f, c.cyl, cx, 1.75, -0.3, 0.45, 0.06, 0.58, GOLD, 0, Math.PI / 2);
  c.put(f, c.cyl, cx, 1.75, -0.26, 0.37, 0.06, 0.5, 0xcfe4ee, 0, Math.PI / 2);
  const hx = cx + 1.25;
  if (hx < w / 2 + 0.4) {
    const tone = pick([0xc94b4b, 0x2f7d52, 0x3d5fa0, 0xd9a441], r);
    for (let i = 0; i < 3; i++) {
      const y = 0.45 + i * 0.62;
      const m = c.child(f, hx, y, -0.1, i * 0.4);
      c.put(m, c.box, 0, 0, 0, 0.55, 0.08, 0.5, i % 2 ? tone : WOOD);
      c.put(m, c.box, 0, 0.32, -0.24, 0.5, 0.55, 0.06, i % 2 ? tone : WOOD);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) d.put(m, d.box, sx * 0.23, -0.24, sz * 0.2, 0.05, 0.45, 0.05, DARK);
    }
  }
};

const livres: Goods = ({ c, d }, f, w, r) => {
  for (const [y, z] of [[TABLE, 0.2], [TABLE + 0.6, -0.4]]) {
    if (y > TABLE) c.span(f, -w / 2 + 0.1, w / 2 - 0.1, TABLE, y, -0.62, -0.18, DARK);
    for (let x = -w / 2 + 0.2; x < w / 2 - 0.3; ) {
      const n = 0.3 + r() * 0.35;
      const h = 0.3 + r() * 0.16;
      if (r() < 0.75) (r() < 0.5 ? c : d).span(f, x, x + n - 0.03, y, y + h, z - 0.15, z + 0.12, pick([0x8c2f39, 0x2f4a7a, 0x2f6b45, 0xc99a3c, 0xefe4c8, 0x6b4a7a], r));
      else for (let i = 0; i < 3; i++) d.put(f, d.box, x + n / 2, y + 0.05 + i * 0.09, z, n * 0.9, 0.08, 0.3, pick(TONES, r), r() * 0.5);
      x += n;
    }
  }
};

const bibelots: Goods = ({ c, d }, f, w, r) => {
  for (let x = -w / 2 + 0.3; x < w / 2 - 0.2; x += 0.46) {
    const u = r();
    const z = (r() - 0.5) * 0.6;
    const tone = pick(TONES, r);
    if (u < 0.3) {
      c.put(f, c.cyl, x, TABLE + 0.22, z, 0.15, 0.44, 0.15, tone);
      d.put(f, d.cyl, x, TABLE + 0.5, z, 0.08, 0.16, 0.08, tone);
    } else if (u < 0.5) {
      // globe terrestre
      d.put(f, d.cyl, x, TABLE + 0.06, z, 0.14, 0.12, 0.14, DARK);
      c.put(f, c.ico, x, TABLE + 0.36, z, 0.25, 0.25, 0.25, 0x3f86b8);
    } else if (u < 0.7) {
      // pendule
      c.put(f, c.box, x, TABLE + 0.3, z, 0.34, 0.6, 0.22, DARK);
      d.put(f, d.cyl, x, TABLE + 0.42, z + 0.12, 0.13, 0.03, 0.13, 0xfdf6e0, 0, Math.PI / 2);
    } else if (u < 0.85) {
      // trophée
      c.put(f, c.cone8, x, TABLE + 0.42, z, 0.18, 0.4, 0.18, GOLD, 0, Math.PI);
      d.put(f, d.box, x, TABLE + 0.12, z, 0.18, 0.24, 0.18, 0x24242a);
    } else {
      // chat de porcelaine
      c.put(f, c.ico, x, TABLE + 0.2, z, 0.18, 0.24, 0.18, 0xfbf6ee);
      d.put(f, d.ico, x, TABLE + 0.47, z + 0.04, 0.13, 0.13, 0.13, 0xfbf6ee);
      for (const s of [-1, 1]) d.put(f, d.cone4, x + s * 0.07, TABLE + 0.6, z + 0.04, 0.05, 0.1, 0.05, 0xf08a5b);
    }
  }
};

const jouets: Goods = ({ c, d }, f, w, r) => {
  for (let x = -w / 2 + 0.4; x < w / 2 - 0.3; x += 0.72) {
    const tone = pick(TONES, r);
    if (r() < 0.5) {
      // ours en peluche
      const fur = pick([0xb97a45, 0xd9a86a, 0x7a4a2c, 0xe9d8c0], r);
      c.put(f, c.ico, x, TABLE + 0.28, 0, 0.24, 0.3, 0.2, fur);
      c.put(f, c.ico, x, TABLE + 0.68, 0.03, 0.21, 0.2, 0.19, fur);
      for (const s of [-1, 1]) {
        d.put(f, d.ico, x + s * 0.16, TABLE + 0.85, 0, 0.08, 0.08, 0.06, fur);
        d.put(f, d.ico, x + s * 0.26, TABLE + 0.3, 0.12, 0.09, 0.16, 0.09, fur);
        d.put(f, d.ico, x + s * 0.14, TABLE + 0.1, 0.2, 0.1, 0.09, 0.15, fur);
      }
    } else {
      // petit train
      c.put(f, c.box, x, TABLE + 0.22, 0.1, 0.55, 0.26, 0.28, tone);
      c.put(f, c.box, x - 0.18, TABLE + 0.45, 0.1, 0.2, 0.25, 0.28, 0xf0b429);
      d.put(f, d.cyl, x + 0.18, TABLE + 0.44, 0.1, 0.06, 0.2, 0.06, 0x24242a);
      for (const s of [-1, 1]) d.put(f, d.cyl, x + s * 0.17, TABLE + 0.09, 0.25, 0.09, 0.05, 0.09, 0x24242a, 0, Math.PI / 2);
    }
  }
  // cheval à bascule
  const hx = w / 2 - 0.5;
  c.put(f, c.box, hx, 1.75, -0.45, 0.8, 0.35, 0.3, 0xf3ead4);
  c.put(f, c.box, hx + 0.42, 2.05, -0.45, 0.24, 0.55, 0.22, 0xf3ead4, 0, 0, -0.4);
  d.put(f, d.box, hx, 1.3, -0.45, 0.9, 0.5, 0.06, 0xd7263d);
  d.put(f, d.box, hx - 0.05, 1.97, -0.45, 0.3, 0.1, 0.34, 0xd7263d);
};

export const STALL_KINDS = { vaisselle, lampes, vinyles, tableaux, fripes, velos, meubles, livres, bibelots, jouets } as const;
export type StallKind = keyof typeof STALL_KINDS;
export const STALL_SIGN: Record<StallKind, SignId> = {
  vaisselle: 'vaisselle', lampes: 'lampes', vinyles: 'vinyles', tableaux: 'tableaux', fripes: 'fripes', velos: 'velos', meubles: 'meubles', livres: 'livres', bibelots: 'bibelots', jouets: 'jouets',
};
export const COMMON_SIGNS: readonly SignId[] = ['euro', 'antiquites', 'grenier', 'ferme', 'marchander', 'surprise', 'perdus', 'lundi'];
const NO_TABLE: ReadonlySet<StallKind> = new Set(['fripes', 'velos', 'meubles', 'tableaux']);

/** Un étal complet de largeur `w`. `thin` : trottoir étroit, ni toile ni parasol. */
export function stall(k: Duo, f: THREE.Matrix4, kind: StallKind, w: number, r: Rand, thin = false): void {
  if (!NO_TABLE.has(kind)) table(k, f, w, r);
  STALL_KINDS[kind](k, f, w, r);
  if (thin) return;
  const u = r();
  if (u < 0.62) canopy(k, f, w, r);
  else if (u < 0.82) parasol(k.c, f, (r() - 0.5) * w * 0.5, -0.8, 1.6, pick(TONES, r), 3);
  // cartons et cagettes au pied
  if (r() < 0.6) k.d.put(f, k.d.box, -w / 2 - 0.35, 0.3, 0.3, 0.55, 0.6, 0.5, 0xc49a63, r());
}

/** Couverture au sol (sur une palette, pour se voir par-dessus le muret) et trésors étalés. */
export function blanket(k: Duo, f: THREE.Matrix4, w: number, r: Rand): void {
  const tone = pick(TONES, r);
  const m = k.c.child(f, 0, 0, 0);
  k.c.span(m, -w / 2, w / 2, 0, 0.75, -0.9, 0.7, WOOD);
  const P = (x: number, z: number, y = 0.78): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
  const up = new THREE.Vector3(0, 1, 0);
  const a = new THREE.Color(tone);
  const b = new THREE.Color(pick(TONES, r));
  k.c.batch.quad(P(-w / 2 - 0.1, -1), P(w / 2 + 0.1, -1), P(w / 2 + 0.1, 0.8), P(-w / 2 - 0.1, 0.8), a, up);
  k.c.batch.quad(P(-w / 2 + 0.2, -0.75, 0.79), P(w / 2 - 0.2, -0.75, 0.79), P(w / 2 - 0.2, 0.55, 0.79), P(-w / 2 + 0.2, 0.55, 0.79), b, up);
  k.c.batch.quad(P(-w / 2 - 0.1, 0.8), P(w / 2 + 0.1, 0.8), P(w / 2 + 0.1, 0.84, 0.45), P(-w / 2 - 0.1, 0.84, 0.45), a, new THREE.Vector3(0, 0, 1).transformDirection(m));
  for (let i = 0; i < 8; i++) {
    const x = -w / 2 + 0.35 + ((i % 4) * (w - 0.7)) / 3;
    const z = i < 4 ? -0.4 : 0.3;
    const t = pick(TONES, r);
    const g = i % 3 === 0 ? k.c : k.d;
    const u = r();
    if (u < 0.35) g.put(m, g.box, x, 0.98, z, 0.35, 0.4, 0.28, t, r() * 2);
    else if (u < 0.6) g.put(m, g.cyl, x, 1.02, z, 0.13, 0.48, 0.13, t);
    else if (u < 0.8) g.put(m, g.ico, x, 0.98, z, 0.22, 0.22, 0.22, t);
    else g.put(m, g.cone8, x, 1.05, z, 0.2, 0.5, 0.2, t);
  }
}

/** Buvette : tonneaux, comptoir, gobelets de bière sans marque empilés en pyramide, parasol. */
export function beerStand(k: Duo, f: THREE.Matrix4, w: number, r: Rand): void {
  k.c.span(f, -w / 2, w / 2, 0.1, TABLE + 0.1, -0.1, 0.6, 0x2f6b45);
  k.c.span(f, -w / 2 - 0.08, w / 2 + 0.08, TABLE + 0.1, TABLE + 0.2, -0.2, 0.7, WOOD);
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 4 - row; i++) {
      const x = -w / 2 + 0.55 + (i + row / 2) * 0.3;
      const y = TABLE + 0.2 + row * 0.34;
      const g = row === 0 || i === 0 ? k.c : k.d;
      g.put(f, g.cyl, x, y + 0.13, 0.3, 0.12, 0.26, 0.12, 0xf2b52b);
      g.put(f, g.cyl, x, y + 0.29, 0.3, 0.125, 0.07, 0.125, 0xfffaf0);
    }
  for (let i = 0; i < 3; i++) {
    const x = w / 2 - 0.3 - i * 0.42;
    k.d.put(f, k.d.cyl, x, TABLE + 0.35, 0.35, 0.12, 0.3, 0.12, 0xf2b52b);
    k.d.put(f, k.d.cyl, x, TABLE + 0.53, 0.35, 0.13, 0.08, 0.13, 0xfffaf0);
  }
  for (const [x, y] of [[w / 2 - 0.5, 0.75], [w / 2 - 0.5, 1.75], [-0.1, 0.75]]) {
    k.c.put(f, k.c.cyl, x, y, -0.8, 0.45, 1, 0.45, 0xa86f3c);
    for (const s of [-0.28, 0.28]) k.d.put(f, k.d.cyl, x, y + s, -0.8, 0.47, 0.08, 0.47, IRON);
  }
  parasol(k.c, f, -w / 4, -0.4, 1.9, pick([0xd7263d, 0xf0b429, 0x2e62b5], r), 3.1);
}

/** Cocotte de moules géante (≈ 3,4 m) et cornet de frites à sa taille. Renvoie le repère du tas qui en dépasse. */
export function giantPot(k: Duo, f: THREE.Matrix4, size: number, enamel: number): THREE.Matrix4 {
  const { c, d } = k;
  c.put(f, c.cyl12, 0, 0.15, 0, 1.25 * size, 0.3, 1.25 * size, WOOD);
  c.put(f, c.cyl12, 0, (0.3 + 0.75) * size, 0, 1.3 * size, 1.5 * size, 1.3 * size, enamel);
  c.put(f, c.cyl12, 0, 1.78 * size, 0, 1.4 * size, 0.14 * size, 1.4 * size, 0xd9dde0);
  for (const s of [-1, 1]) {
    c.put(f, c.box, s * 1.62 * size, 1.4 * size, 0, 0.16 * size, 0.14 * size, 0.8 * size, 0xd9dde0);
    for (const z of [-0.36, 0.36]) d.put(f, d.box, s * 1.46 * size, 1.4 * size, z * size, 0.36 * size, 0.14 * size, 0.1 * size, 0xd9dde0);
  }
  fryCone(c, f, 2.1 * size, 0, 0.35, 1.7 * size);
  return c.child(f, 0, 1.75 * size, 0);
}

/** Géant du Nord en osier : jupe tressée à cerceaux, chapeau, moustache. Personnage générique. Hauteur ≈ 7,5 m. */
export function wickerGiant(k: Duo, f: THREE.Matrix4, sash: number): void {
  const { c, d } = k;
  const A = 0xc9985a;
  const B = 0xa87640;
  for (let i = 0; i < 8; i++) {
    const y = 0.3 + i * 0.48;
    const r = 1.75 - i * 0.12;
    c.put(f, c.cyl12, 0, y, 0, r, 0.42, r, i % 2 ? A : B);
    d.put(f, d.cyl12, 0, y + 0.24, 0, r + 0.05, 0.07, r + 0.05, 0x7d5228);
  }
  c.put(f, c.cyl, 0, 4.7, 0, 0.95, 1.5, 0.7, A);
  c.put(f, c.box, 0, 4.7, 0.05, 0.3, 1.9, 1.45, sash, 0, 0, 0.6);
  for (const s of [-1, 1]) {
    c.put(f, c.cyl, s * 1.15, 4.6, 0.25, 0.26, 1.7, 0.26, B, 0, -0.35, s * 0.3);
    c.put(f, c.ico, s * 1.4, 3.75, 0.55, 0.3, 0.3, 0.3, A);
  }
  c.put(f, c.ico, 0, 6.15, 0, 0.75, 0.85, 0.72, 0xe0b67c);
  for (const s of [-1, 1]) {
    c.put(f, c.ico, s * 0.27, 6.3, 0.62, 0.1, 0.13, 0.08, 0x2a1a10);
    c.put(f, c.box, s * 0.22, 5.92, 0.68, 0.42, 0.14, 0.12, 0x5e3b22, 0, 0, s * -0.3);
    d.put(f, d.ico, s * 0.45, 6.02, 0.52, 0.14, 0.12, 0.1, 0xd9785a);
  }
  c.put(f, c.ico, 0, 6.1, 0.74, 0.12, 0.16, 0.14, 0xc98a5a);
  c.put(f, c.cyl12, 0, 6.8, 0, 1.05, 0.1, 1.05, 0x3a2a1c);
  c.put(f, c.cyl, 0, 7.2, 0, 0.62, 0.75, 0.62, 0x3a2a1c);
  c.put(f, c.cyl, 0, 6.95, 0, 0.65, 0.16, 0.65, sash);
  // bouquet de moules et de frites à la main
  fryCone(c, f, 1.45, 3.75, 0.7, 0.7);
}
