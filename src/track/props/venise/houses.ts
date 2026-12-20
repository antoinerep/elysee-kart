/**
 * Venise — maisons instanciées du « petit centre » et palais du Grand Canal.
 *
 * Deux gabarits, chacun en deux InstancedMesh partageant les mêmes matrices : le corps (teinté par
 * instance : ocre, rose, brique, crème…) et les détails non teintés (fenêtres gothiques vénitiennes à
 * encadrement blanc, volets verts, balcons, corniche, toit de tuiles, cheminées en entonnoir).
 * Repère local : façade principale vers +z, largeur selon x, base du corps dans l'eau (y = −1,2).
 */
import * as THREE from 'three';
import { PropKit, VEN } from './kit';

export interface HouseGeos {
  body: THREE.BufferGeometry;
  detail: THREE.BufferGeometry;
  w: number;
  h: number;
  d: number;
}

const BASE_Y = -1.2;

/** Fenêtre simple (vitre sombre) + volets verts optionnels : 2 à 6 triangles. */
function plain(k: PropKit, m: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, shutters: boolean): void {
  k.prim('plane', x, y + h / 2, z + 0.01, w, h, 1, VEN.window, 0, m);
  if (shutters) for (const sx of [-1, 1]) k.prim('plane', x + sx * (w / 2 + 0.26), y + h / 2, z + 0.01, 0.46, h, 1, VEN.shutter, 0, m);
}

/** Fenêtre gothique allégée : vitre + pointe (losange) = 4 triangles. */
function gothicLite(k: PropKit, m: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number): void {
  k.prim('plane', x, y + h / 2, z + 0.012, w, h, 1, VEN.window, 0, m);
  const s = w / Math.SQRT2;
  k.prim('plane', x, y + h, z + 0.011, s, s, 1, VEN.window, 0, m, 0, Math.PI / 4);
}

/** Bandeau blanc (encadrement commun d'une polifora) : 2 triangles. */
function band(k: PropKit, m: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number): void {
  k.prim('plane', x, y, z, w, h, 1, VEN.istria, 0, m);
}

/** Cheminée vénitienne : fût + entonnoir renversé (20 triangles). */
function chimney(k: PropKit, x: number, y: number, z: number): void {
  k.box(x, y, z, 0.45, 1.8, 0.45, 0xd9c7b0);
  k.prim('cone8', x, y + 2.3, z, 0.75, 1.1, 0.75, VEN.brick, 0, undefined, Math.PI);
}

/** Casa : façade étroite (6,5 m), 3 étages, trifora au piano nobile (≈ 110 triangles de détails). */
export function casaGeos(): HouseGeos {
  const w = 6.5;
  const h = 12;
  const d = 9;
  const body = new PropKit();
  body.box(0, BASE_Y, 0, w, h - BASE_Y, d, 0xffffff);
  const k = new PropKit();
  const m = new THREE.Matrix4();
  const fz = d / 2 + 0.03;
  // soubassement de pierre d'Istrie, porte, petite fenêtre
  band(k, m, 0, 0.1, fz, w, 1.0);
  gothicLite(k, m, -1.4, 0.4, fz, 1.4, 2.2);
  plain(k, m, 1.6, 1.4, fz, 1.0, 1.4, false);
  // 1er et 3e : 2 fenêtres à volets ; 2e (piano nobile) : trifora gothique encadrée + balcon
  for (const y of [4.3, 9.8]) for (const x of [-1.5, 1.5]) plain(k, m, x, y, fz, 0.9, y > 9 ? 1.2 : 1.5, true);
  band(k, m, 0, 7.9, fz, 3.3, 2.5);
  for (const x of [-0.95, 0, 0.95]) gothicLite(k, m, x, 7.1, fz, 0.7, 1.5);
  k.box(0, 6.75, fz + 0.25, 3.4, 0.5, 0.5, VEN.istria, 0, m);
  // corniche, toit de tuiles à 4 pans, cheminée
  k.box(0, h - 0.05, 0, w + 0.3, 0.35, d + 0.3, VEN.istria);
  k.prim('cone4', 0, h + 0.3 + 0.85, 0, w * 0.76, 1.7, d * 0.76, VEN.roofTile, Math.PI / 4);
  chimney(k, w / 2 - 1.1, h + 0.6, -d / 2 + 1.6);
  return { body: body.build(), detail: k.build(), w, h, d };
}

/** Palazzo : façade large (13 m), polifora centrale, porte d'eau, angles de pierre (≈ 190 triangles). */
export function palazzoGeos(): HouseGeos {
  const w = 13;
  const h = 15;
  const d = 12;
  const body = new PropKit();
  body.box(0, BASE_Y, 0, w, h - BASE_Y, d, 0xffffff);
  const k = new PropKit();
  const m = new THREE.Matrix4();
  const fz = d / 2 + 0.03;
  band(k, m, 0, -0.2, fz, w, 1.6);
  gothicLite(k, m, 0, -0.4, fz, 2.6, 3.0); // porte d'eau
  for (const sx of [-1, 1]) plain(k, m, sx * 4, 1.6, fz, 1.0, 1.6, false);
  for (const y of [5.0, 9.2]) {
    band(k, m, 0, y + 1.2, fz, 5.3, 3.2);
    for (let i = -2; i <= 2; i++) gothicLite(k, m, i * 0.95, y, fz, 0.72, 2.0);
    k.box(0, y - 0.3, fz + 0.3, 5.2, 0.45, 0.6, VEN.istria, 0, m);
    for (const sx of [-1, 1]) for (const x of [3.6, 5.2]) gothicLite(k, m, sx * x, y, fz, 0.8, 1.9);
  }
  for (let i = -2; i <= 2; i++) plain(k, m, i * 2.2, 12.6, fz, 0.7, 1.0, false);
  for (const sx of [-1, 1]) k.box(sx * (w / 2 - 0.2), 0, d / 2 - 0.2, 0.5, h, 0.5, VEN.istria);
  k.box(0, h - 0.05, 0, w + 0.4, 0.45, d + 0.4, VEN.istria);
  k.prim('cone4', 0, h + 0.35 + 1.0, 0, w * 0.75, 2.0, d * 0.75, VEN.roofTile, Math.PI / 4);
  chimney(k, -w / 2 + 1.4, h + 0.7, -d / 2 + 1.8);
  chimney(k, w / 2 - 1.6, h + 0.7, d / 2 - 2.4);
  return { body: body.build(), detail: k.build(), w, h, d };
}

/** Teintes de façades (multiplient le blanc du corps). */
export const FACADE_TINTS: readonly number[] = [VEN.ochre, VEN.rose, VEN.brick, VEN.rust, VEN.cream, VEN.salmon, 0xf3c9a0, 0xd9786a, 0xe8c27a];
