/**
 * Course d'anciennes — véhicules inventés, silhouettes des années 1950 : petite berline ronde, grande berline, break à
 * flancs de bois, cabriolet, monoplace « cigare », side-car. Ni marque, ni logo, ni plaque ; un motif simple (disque,
 * triangle, losange) tient lieu de numéro de course.
 *
 * Repère : roues au sol, +z vers l'avant, mètres. `c` : volumes ; `d` : petites pièces, vues de près seulement.
 */
import * as THREE from 'three';
import type { Duo } from '../lille/braderieStalls';

export const CREAM = 0xf6ead0;
export const CHROME = 0xd9dde0;
export const RUBBER = 0x202125;
export const LEATHER = 0x8a4b2c;
export const STEEL = 0x767c82;
const GLASS = 0x33424d;

/** Section : avancée, demi-largeur, bas, haut. */
type Row = readonly [z: number, hw: number, y0: number, y1: number];

/** Carrosserie arrondie : sections en ellipse adoucie (`e` < 1 : plus carrée), normales lissées, bouts fermés. */
function loft(rows: readonly Row[], n = 8, e = 0.75): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const pw = (v: number): number => Math.sign(v) * Math.abs(v) ** e;
  for (const [z, hw, y0, y1] of rows)
    for (let k = 0; k < n; k++) {
      const a = ((k + 0.5) * 2 * Math.PI) / n;
      pos.push(hw * pw(Math.cos(a)), (y0 + y1) / 2 + ((y1 - y0) / 2) * pw(Math.sin(a)), z);
    }
  for (let i = 0; i + 1 < rows.length; i++)
    for (let k = 0; k < n; k++) {
      const [a, b] = [i * n + k, i * n + ((k + 1) % n)];
      idx.push(a, b, b + n, a, b + n, a + n);
    }
  for (const [i, back] of [[0, true], [rows.length - 1, false]] as const) {
    const [z, , y0, y1] = rows[i];
    const c = pos.length / 3;
    pos.push(0, (y0 + y1) / 2, z);
    for (let k = 0; k < n; k++) {
      const [a, b] = [i * n + k, i * n + ((k + 1) % n)];
      if (back) idx.push(c, b, a);
      else idx.push(c, a, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const BALL = new THREE.SphereGeometry(1, 7, 5);
const RING = new THREE.TorusGeometry(1, 0.13, 4, 10);
const I = new THREE.Matrix4();

/** Volume en sections, dans le repère `m`. */
function body(k: Duo, m: THREE.Matrix4, rows: readonly Row[], color: number, n = 8, e = 0.75): void {
  const g = loft(rows, n, e);
  k.c.batch.add(g, m, color);
  g.dispose();
}
export const ball = (kit: Duo['c'], m: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number): void => kit.put(m, BALL, x, y, z, rx, ry, rz, color);
/** Anneau (volant, pneu couché) : `flat` = couché à plat. */
export const ring = (kit: Duo['c'], m: THREE.Matrix4, x: number, y: number, z: number, r: number, thick: number, color: number, rotX = 0, rotY = 0): void => kit.put(m, RING, x, y, z, r, r, thick, color, rotY, rotX);

/** Roue pleine à flanc blanc et enjoliveur. */
function wheel(k: Duo, m: THREE.Matrix4, x: number, z: number, r: number, w = 0.16, white = true): void {
  const s = Math.sign(x) || 1;
  k.c.put(m, k.c.cyl, x, r, z, r, w, r, RUBBER, 0, 0, Math.PI / 2);
  if (white) k.d.put(m, k.d.cyl, x + s * (w / 2), r, z, r * 0.74, 0.02, r * 0.74, 0xeee9da, 0, 0, Math.PI / 2);
  k.d.put(m, k.d.cyl, x + s * (w / 2 + 0.015), r, z, r * 0.46, 0.03, r * 0.46, CHROME, 0, 0, Math.PI / 2);
}

/** Phares ronds, pare-chocs, feux. */
function trim(k: Duo, m: THREE.Matrix4, x: number, y: number, front: number, back: number, half: number): void {
  for (const s of [-1, 1]) {
    k.d.put(m, k.d.cyl, s * x, y, front, 0.13, 0.12, 0.13, CHROME, 0, Math.PI / 2);
    k.d.put(m, k.d.cyl, s * x, y, front + 0.065, 0.1, 0.02, 0.1, 0xfff4c4, 0, Math.PI / 2);
    ball(k.d, m, s * x, y - 0.04, back, 0.07, 0.1, 0.05, 0xc2352a);
  }
  for (const z of [front + 0.16, back - 0.1]) k.c.put(m, k.c.box, 0, 0.4, z, half * 2, 0.1, 0.07, CHROME);
}

/** Capot ouvert sur un moteur. */
function openHood(k: Duo, m: THREE.Matrix4, y: number, z: number, w: number, l: number, color: number): void {
  k.c.put(m, k.c.box, 0, y, z, w, 0.08, l, 0x26282c);
  k.c.put(m, k.c.box, 0, y + 0.1, z, w * 0.5, 0.2, l * 0.55, STEEL);
  for (const x of [-0.1, 0.1]) k.d.put(m, k.d.cyl, x, y + 0.24, z, 0.07, 0.12, 0.07, 0xc8a048);
  k.c.put(m, k.c.box, 0, y + 0.44, z - l * 0.45, w * 0.95, l * 0.95, 0.05, color, 0, -0.28);
}

export interface CarLook {
  body: number;
  roof?: number;
  hood?: boolean;
}

/** Petite berline toute ronde. */
export function bubble(k: Duo, m: THREE.Matrix4, o: CarLook): void {
  body(k, m, [[-1.52, 0.3, 0.45, 0.72], [-1.34, 0.6, 0.32, 0.94], [-0.6, 0.72, 0.28, 1.02], [0.5, 0.72, 0.28, 1], [1.2, 0.6, 0.3, 0.9], [1.5, 0.34, 0.4, 0.72]], o.body);
  body(k, m, [[-1.16, 0.32, 0.86, 0.98], [-0.76, 0.56, 0.86, 1.36], [0, 0.61, 0.86, 1.46], [0.42, 0.56, 0.86, 1.34], [0.82, 0.42, 0.86, 0.96]], GLASS);
  body(k, m, [[-0.98, 0.36, 1.12, 1.26], [-0.62, 0.55, 1.26, 1.46], [0, 0.6, 1.3, 1.54], [0.36, 0.5, 1.28, 1.42]], o.roof ?? o.body);
  for (const s of [-1, 1]) {
    for (const z of [-0.98, 0.98]) ball(k.c, m, s * 0.6, 0.46, z, 0.19, 0.32, 0.46, o.body);
    k.c.put(m, k.c.box, s * 0.59, 1.14, -0.12, 0.05, 0.5, 0.09, o.roof ?? o.body);
  }
  for (const x of [-0.68, 0.68]) for (const z of [-0.98, 0.98]) wheel(k, m, x, z, 0.3);
  k.d.put(m, k.d.box, 0, 0.62, 1.47, 0.36, 0.05, 0.14, CHROME);
  trim(k, m, 0.46, 0.7, 1.36, -1.42, 0.62);
  if (o.hood) openHood(k, m, 0.94, 1, 0.85, 0.75, o.body);
}

/** Grande berline à deux tons, calandre large, bas de caisse chromé. */
export function saloon(k: Duo, m: THREE.Matrix4, o: CarLook): void {
  body(k, m, [[-2.12, 0.55, 0.4, 0.8], [-1.9, 0.76, 0.3, 0.98], [-0.9, 0.84, 0.28, 1.04], [0.7, 0.84, 0.28, 1.04], [1.75, 0.76, 0.3, 0.98], [2.08, 0.56, 0.38, 0.82]], o.body, 8, 0.6);
  body(k, m, [[-1.45, 0.5, 0.9, 1.02], [-1, 0.66, 0.9, 1.44], [-0.1, 0.7, 0.9, 1.5], [0.42, 0.66, 0.9, 1.42], [0.86, 0.56, 0.9, 1]], GLASS);
  body(k, m, [[-1.22, 0.5, 1.2, 1.34], [-0.86, 0.66, 1.34, 1.54], [-0.1, 0.7, 1.38, 1.6], [0.34, 0.6, 1.36, 1.5]], o.roof ?? CREAM);
  for (const s of [-1, 1]) {
    for (const z of [-1.3, 1.36]) ball(k.c, m, s * 0.72, 0.5, z, 0.19, 0.38, 0.62, o.body);
    k.c.put(m, k.c.box, s * 0.68, 1.16, -0.3, 0.05, 0.52, 0.1, o.roof ?? CREAM);
    k.d.put(m, k.d.box, s * 0.88, 0.72, 0, 0.03, 0.05, 2.6, CHROME);
  }
  for (const x of [-0.8, 0.8]) for (const z of [-1.3, 1.36]) wheel(k, m, x, z, 0.34);
  for (const y of [0.52, 0.64, 0.76]) k.d.put(m, k.d.box, 0, y, 2.04, 0.8, 0.045, 0.1, CHROME);
  trim(k, m, 0.6, 0.78, 1.98, -2.02, 0.8);
  if (o.hood) openHood(k, m, 1.02, 1.42, 1.1, 1, o.body);
}

/** Break de campagne à caisse de bois, valises sur le toit. */
export function estate(k: Duo, m: THREE.Matrix4, o: CarLook): void {
  body(k, m, [[-1.95, 0.7, 0.34, 0.9], [-1, 0.78, 0.28, 0.98], [0.6, 0.78, 0.28, 1], [1.6, 0.66, 0.3, 0.94], [1.95, 0.44, 0.4, 0.78]], o.body, 8, 0.6);
  k.c.put(m, k.c.box, 0, 1.16, -0.85, 1.44, 0.62, 2, 0xc99a5c);
  body(k, m, [[0.05, 0.68, 0.9, 1.46], [0.4, 0.64, 0.9, 1.42], [0.86, 0.54, 0.9, 1]], GLASS);
  k.c.put(m, k.c.box, 0, 1.5, -0.7, 1.46, 0.1, 2.3, o.roof ?? CREAM);
  for (const s of [-1, 1]) {
    for (const z of [-1.4, -0.5]) k.c.put(m, k.c.box, s * 0.73, 1.22, z, 0.03, 0.34, 0.7, GLASS);
    for (const z of [-1.82, -0.95, -0.04]) k.d.put(m, k.d.box, s * 0.74, 1.14, z, 0.05, 0.66, 0.08, 0x8b5a2f);
    k.d.put(m, k.d.box, s * 0.74, 0.92, -0.9, 0.05, 0.08, 1.9, 0x8b5a2f);
    for (const z of [-1.22, 1.24]) ball(k.c, m, s * 0.68, 0.46, z, 0.18, 0.36, 0.54, o.body);
  }
  for (const x of [-0.74, 0.74]) for (const z of [-1.22, 1.24]) wheel(k, m, x, z, 0.33);
  k.c.put(m, k.c.box, -0.24, 1.68, -0.6, 0.7, 0.26, 0.9, LEATHER);
  k.c.put(m, k.c.box, 0.38, 1.64, -0.95, 0.44, 0.2, 0.62, 0x3f6a5c);
  trim(k, m, 0.5, 0.74, 1.8, -1.92, 0.74);
}

/** Vieux cabriolet fatigué : ailes rapiécées, malle arrière, habitacle ouvert. Le plancher des sièges est à y = 0,62. */
export function roadster(k: Duo, m: THREE.Matrix4, o: CarLook): void {
  body(k, m, [[-1.75, 0.42, 0.42, 0.8], [-1.5, 0.64, 0.34, 0.94], [-0.5, 0.7, 0.3, 0.92], [0.5, 0.68, 0.3, 0.96], [1.3, 0.5, 0.32, 0.94], [1.66, 0.36, 0.4, 0.84]], o.body);
  k.c.put(m, k.c.box, 0, 0.93, -0.35, 1.06, 0.06, 1.1, 0x3a2519);
  k.c.put(m, k.c.box, 0, 1.08, -0.86, 1.1, 0.42, 0.16, LEATHER);
  k.c.put(m, k.c.box, 0, 1.16, 0.34, 1.1, 0.34, 0.04, 0xa9c4cf, 0, -0.3);
  k.d.put(m, k.d.box, 0, 1.34, 0.29, 1.16, 0.05, 0.05, CHROME);
  for (const s of [-1, 1]) {
    ball(k.c, m, s * 0.66, 0.5, 1.12, 0.17, 0.34, 0.6, s > 0 ? o.roof ?? o.body : o.body); // une aile d'une autre couleur
    ball(k.c, m, s * 0.66, 0.5, -1.12, 0.17, 0.36, 0.56, o.body);
    k.c.put(m, k.c.box, s * 0.72, 0.36, 0, 0.2, 0.06, 1.3, 0x33302c);
  }
  for (const x of [-0.7, 0.7]) for (const z of [-1.12, 1.12]) wheel(k, m, x, z, 0.35, 0.14);
  k.c.put(m, k.c.cyl12, 0, 0.8, -1.8, 0.34, 0.14, 0.34, RUBBER, 0, Math.PI / 2 - 0.12);
  k.d.put(m, k.d.box, 0, 0.66, 1.66, 0.5, 0.5, 0.05, CHROME);
  trim(k, m, 0.42, 0.86, 1.5, -1.62, 0.6);
  if (o.hood) openHood(k, m, 0.96, 0.98, 0.8, 0.95, o.body);
}

/** Motif peint sur un disque crème : 0 disque, 3 triangle, 4 losange. */
export type Motif = 0 | 3 | 4;
function roundel(k: Duo, m: THREE.Matrix4, x: number, y: number, z: number, r: number, motif: Motif, color: number, rotX: number, rotY: number): void {
  const f = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rotX, rotY, 0, 'YXZ')).setPosition(x, y, z).premultiply(m);
  const disc = new THREE.CircleGeometry(r, 12);
  k.c.batch.add(disc, f, CREAM);
  const g = new THREE.CircleGeometry(r * (motif ? 0.72 : 0.5), motif || 10, Math.PI / 2);
  k.c.batch.add(g, f.multiply(I.clone().setPosition(0, 0, 0.012)), color);
  disc.dispose();
  g.dispose();
}

/** Monoplace « cigare » : roues découvertes, long échappement, petit pare-brise. */
export function cigar(k: Duo, m: THREE.Matrix4, o: { body: number; stripe: number; motif: Motif; pilot?: boolean }): void {
  body(k, m, [[-1.85, 0.08, 0.5, 0.64], [-1.5, 0.26, 0.38, 0.8], [-0.8, 0.4, 0.28, 0.98], [0.2, 0.42, 0.26, 0.92], [1.1, 0.36, 0.28, 0.8], [1.7, 0.25, 0.34, 0.7], [1.86, 0.17, 0.4, 0.64]], o.body, 10, 1);
  k.c.put(m, k.c.cyl, 0, 0.52, 1.85, 0.16, 0.04, 0.12, 0x2a2c30, 0, Math.PI / 2);
  k.c.put(m, k.c.box, 0, 0.93, 0.62, 0.16, 0.02, 1.7, o.stripe, 0, 0.085);
  ball(k.c, m, 0, 0.93, -0.34, 0.27, 0.08, 0.36, 0x2b1a12);
  ball(k.c, m, 0, 0.98, -0.92, 0.2, 0.22, 0.42, o.body);
  k.c.put(m, k.c.box, 0, 1.06, 0.08, 0.5, 0.2, 0.03, 0xb5d0da, 0, -0.5);
  ring(k.d, m, 0, 1.02, -0.06, 0.16, 0.2, LEATHER, -0.9);
  for (const z of [-1.02, 1.12]) k.c.put(m, k.c.cyl, 0, 0.38, z, 0.045, 1.42, 0.045, STEEL, 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) {
    wheel(k, m, s * 0.74, -1.02, 0.38, 0.2, false);
    wheel(k, m, s * 0.7, 1.12, 0.33, 0.16, false);
    roundel(k, m, s * 0.425, 0.64, 0.3, 0.23, o.motif, o.stripe, 0, (s * Math.PI) / 2);
  }
  roundel(k, m, 0, 0.83, 1.32, 0.17, o.motif, o.stripe, -Math.PI / 2 + 0.2, 0);
  k.c.put(m, k.c.cyl, 0.44, 0.5, -0.75, 0.055, 1.9, 0.055, CHROME, 0, Math.PI / 2);
}

/** Moto et son panier. */
export function sidecar(k: Duo, m: THREE.Matrix4, o: { body: number; stripe: number }): void {
  for (const z of [-0.68, 0.7]) wheel(k, m, 0.001, z, 0.33, 0.11, false);
  ball(k.c, m, 0, 0.86, 0.14, 0.17, 0.18, 0.36, o.body);
  k.c.put(m, k.c.box, 0, 0.84, -0.36, 0.26, 0.1, 0.5, LEATHER);
  k.c.put(m, k.c.box, 0, 0.46, 0, 0.24, 0.36, 0.42, STEEL);
  ball(k.c, m, 0, 0.6, -0.68, 0.1, 0.22, 0.42, o.body);
  ball(k.c, m, 0, 0.58, 0.72, 0.1, 0.2, 0.4, o.body);
  k.c.put(m, k.c.cyl, 0, 0.72, 0.6, 0.04, 0.72, 0.04, CHROME, 0, -0.35);
  k.c.put(m, k.c.cyl, 0, 1.06, 0.45, 0.03, 0.74, 0.03, 0x2a2c30, 0, 0, Math.PI / 2);
  k.d.put(m, k.d.cyl, 0, 0.94, 0.66, 0.12, 0.14, 0.12, 0xfff4c4, 0, Math.PI / 2);
  k.c.put(m, k.c.cyl, 0.16, 0.34, -0.4, 0.05, 1, 0.05, CHROME, 0, Math.PI / 2);
  body(k, new THREE.Matrix4().makeTranslation(-0.78, 0, 0).premultiply(m), [[-0.82, 0.2, 0.4, 0.8], [-0.4, 0.31, 0.32, 0.9], [0.2, 0.3, 0.32, 0.78], [0.72, 0.18, 0.36, 0.66], [0.96, 0.05, 0.46, 0.56]], o.body, 8, 1);
  ball(k.c, m, -0.78, 0.87, -0.3, 0.22, 0.07, 0.26, 0x2b1a12);
  k.c.put(m, k.c.box, -0.78, 0.98, 0.02, 0.38, 0.18, 0.03, 0xb5d0da, 0, -0.5);
  k.c.put(m, k.c.box, -0.4, 0.4, -0.1, 0.8, 0.05, 0.05, STEEL);
  k.d.put(m, k.d.box, -0.78, 0.76, 0.46, 0.14, 0.05, 0.6, o.stripe, 0, 0.12);
  wheel(k, m, -1.2, -0.12, 0.28, 0.11, false);
}

/** Les trois modèles garés dans les rues. */
export const STREET_MODELS = [bubble, saloon, estate] as const;
export const STREET_COLORS: ReadonlyArray<readonly [number, number]> = [
  [0x9fcbb5, CREAM], [0x7a2833, 0xcbb089], [0xe8cf86, 0xf6ead0], [0x3b5573, 0xd9e0e2], [0xd9705a, CREAM], [0x8fb7cf, 0xf3f0e6], [0x47584a, 0xcfc7a4], [0x2b3140, 0x9aa3ab],
];

/** Pile de pneus. */
export function tyres(k: Duo, m: THREE.Matrix4, x: number, z: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const [dx, dz] = [Math.sin(i * 2.3) * 0.04, Math.cos(i * 1.7) * 0.04];
    k.c.put(m, k.c.cyl, x + dx, 0.11 + i * 0.22, z + dz, 0.36, 0.2, 0.36, i % 2 ? RUBBER : 0x2c2e33);
  }
  k.c.put(m, k.c.cyl, x, n * 0.22 + 0.005, z, 0.19, 0.012, 0.19, 0x0f1012);
}

/** Bidon d'huile, fût. */
export function drum(k: Duo, m: THREE.Matrix4, x: number, z: number, color: number, r = 0.3, h = 0.88, y = 0): void {
  k.c.put(m, k.c.cyl, x, y + h / 2, z, r, h, r, color);
  for (const f of [0.33, 0.66]) k.d.put(m, k.d.cyl, x, y + h * f, z, r * 1.05, 0.04, r * 1.05, CREAM);
}
/** Jerrican. */
export function can(k: Duo, m: THREE.Matrix4, x: number, z: number, color: number, y = 0): void {
  k.c.put(m, k.c.box, x, y + 0.24, z, 0.2, 0.46, 0.36, color, x * 3);
  k.d.put(m, k.d.box, x, y + 0.5, z, 0.05, 0.06, 0.22, color, x * 3);
}
