/**
 * Lyon — monuments (primitives composées, silhouettes lisibles) :
 * statue équestre de Louis XIV (Bellecour), Opéra (demi-cylindre de verre noir), basilique de
 * Fourvière (4 tours octogonales crénelées + Vierge dorée), tour métallique de Fourvière,
 * tour Part-Dieu « le Crayon », musée des Confluences, péniches.
 */
import { buildCrotte, crotteY } from './crotte';
import * as THREE from 'three';
import { Kit, PAL, placeMatrix } from './kit';
import {
  BASILICA_POS,
  CONFLUENCE_POS,
  CRAYON_POS,
  METAL_TOWER_POS,
  OPERA_POS,
  RHONE,
  SAONE,
  STATUE_POS,
  WATER_Y,
  LOW_QUAI_WIDTH,
  CITY_Y,
} from './layout';
import type { HeightField } from './terrain';

/** Statue équestre de Louis XIV sur son socle blanc (≈ 13 m de haut). */
function statue(kit: Kit): void {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(STATUE_POS.x, CITY_Y, STATUE_POS.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2),
    new THREE.Vector3(1.45, 1.45, 1.45),
  );
  const S = PAL.stone;
  const B = PAL.bronze;
  kit.put(kit.box, 0, 0.3, 0, 6, 0.6, 10, 0xe0d8c8, 0, m);
  kit.put(kit.box, 0, 2.9, 0, 3.6, 4.6, 7.6, S, 0, m);
  kit.put(kit.box, 0, 5.4, 0, 4.2, 0.5, 8.2, S, 0, m);
  const y0 = 5.65;
  // cheval
  kit.put(kit.box, 0, y0 + 2.3, 0, 1.4, 1.5, 3.6, B, 0, m);
  kit.put(kit.box, 0, y0 + 3.4, 1.7, 0.8, 1.8, 0.9, B, 0, m, -0.55);
  kit.put(kit.box, 0, y0 + 4.2, 2.35, 0.6, 0.65, 1.3, B, 0, m, 0.35);
  for (const [x, z, rx] of [
    [-0.45, 1.3, -0.7],
    [0.45, 1.3, 0],
    [-0.45, -1.3, 0.15],
    [0.45, -1.3, -0.1],
  ] as const) {
    kit.put(kit.box, x, y0 + (rx < -0.3 ? 1.5 : 0.9), z + (rx < -0.3 ? 0.4 : 0), 0.32, 1.9, 0.32, B, 0, m, rx);
  }
  kit.put(kit.box, 0, y0 + 2.0, -1.95, 0.3, 1.5, 0.3, B, 0, m, 0.45);
  // cavalier (perruque, bâton de commandement)
  kit.put(kit.box, 0, y0 + 3.7, 0.1, 0.9, 1.4, 0.7, B, 0, m);
  for (const x of [-0.55, 0.55]) kit.put(kit.box, x, y0 + 2.7, 0.35, 0.28, 1.1, 0.5, B, 0, m);
  kit.put(kit.ico, 0, y0 + 4.75, 0.1, 0.42, 0.5, 0.42, B, 0, m);
  kit.put(kit.ico, 0, y0 + 4.55, -0.05, 0.55, 0.55, 0.5, B, 0, m);
  kit.beam(new THREE.Vector3(0.45, y0 + 4.1, 0.2), new THREE.Vector3(0.75, y0 + 4.9, 1.6), 0.18, 0.18, B, m);
  // grille basse
  for (const [x, z, w, d] of [
    [0, 6.2, 8.4, 0.15],
    [0, -6.2, 8.4, 0.15],
    [4.2, 0, 0.15, 12.4],
    [-4.2, 0, 0.15, 12.4],
  ] as const) {
    kit.put(kit.box, x, 0.55, z, w, 1.1, d, 0x2f3a33, 0, m);
  }
}

/** Opéra de Lyon : façade néoclassique beige + demi-cylindre de verre noir. Façade vers −x (la piste). */
function opera(kit: Kit): void {
  const m = placeMatrix(OPERA_POS.x, CITY_Y, OPERA_POS.z, -Math.PI / 2);
  const beige = 0xe6d7b8;
  kit.put(kit.box, 0, 7, 0, 34, 14, 24, beige, 0, m);
  kit.put(kit.box, 0, 14.3, 0, 35, 0.6, 25, 0xd4c39f, 0, m);
  for (let k = 0; k < 5; k++) {
    const x = -12 + k * 6;
    kit.put(kit.box, x, 2.8, 12.05, 3.6, 5.2, 0.2, 0x3a3027, 0, m);
    kit.put(kit.box, x, 9, 12.05, 2.4, 3.2, 0.2, PAL.window, 0, m);
  }
  for (let k = 0; k < 6; k++) kit.put(kit.box, -15 + k * 6, 7, 12.3, 1.1, 14, 0.6, 0xf2e8d2, 0, m);
  for (let k = 0; k < 8; k++) kit.put(kit.cyl6, -14 + k * 4, 15.6, 11.6, 0.45, 2, 0.45, 0xf2e8d2, 0, m);
  kit.put(kit.halfCyl, 0, 14.6, 0, 15.5, 23, 11, PAL.glassDark, 0, m, -Math.PI / 2);
  for (let k = -4; k <= 4; k++) {
    const x = k * 3.2;
    kit.put(kit.box, x, 14.6 + 11 * Math.sqrt(Math.max(0, 1 - (x / 15.5) ** 2)), 0, 0.3, 0.3, 23.4, 0x40464f, 0, m);
  }
}

/** Échelle de la basilique (v2 : × 1,3 pour qu'elle domine la ville vue des quais et de Bellecour). */
export const BASILICA_SCALE = 1.3;

/** Repère de la basilique (façade vers l'est, +z local), mis à l'échelle — partagé avec night.ts (projections). */
export function basilicaMatrix(hf: HeightField): THREE.Matrix4 {
  const y = hf.heightAt(BASILICA_POS.x, BASILICA_POS.z) - 0.5;
  return placeMatrix(BASILICA_POS.x, y, BASILICA_POS.z, Math.PI / 2).multiply(new THREE.Matrix4().makeScale(BASILICA_SCALE, BASILICA_SCALE, BASILICA_SCALE));
}

/** Basilique Notre-Dame de Fourvière : façade vers l'est (la ville). */
function basilica(kit: Kit, hf: HeightField): void {
  const m = basilicaMatrix(hf);
  const W = PAL.stone;
  const roof = 0x8d8f94;
  kit.put(kit.box, 0, 1, 0, 30, 2, 60, 0xd9d2c3, 0, m);
  kit.put(kit.box, 0, 9.5, 0, 20, 15, 44, W, 0, m);
  kit.gable(new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 17, 0)), 20.6, 4, 44, roof);
  // flancs de la nef : hautes baies en plein cintre (sous le plan des projections de la nuit)
  for (const g of [-1, 1])
    for (let k = 0; k < 5; k++) {
      const z = -13 + k * 6.6;
      kit.put(kit.box, g * 10.02, 9, z, 0.1, 9.4, 3, 0xe4dccb, 0, m);
      kit.put(kit.box, g * 10.05, 9, z, 0.12, 8, 1.8, PAL.window, 0, m);
      kit.put(kit.cyl8, g * 10.05, 13, z, 0.9, 0.12, 0.9, PAL.window, 0, m, 0, Math.PI / 2);
      kit.put(kit.box, g * 10.06, 9, z, 0.13, 8.6, 0.18, 0xf2eee4, 0, m);
    }
  // façade + fronton + portique
  kit.put(kit.box, 0, 12, 22, 22, 20, 3, W, 0, m);
  kit.gable(new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 22, 22)), 22.4, 5, 3.2, W);
  for (const x of [-6, -2, 2, 6]) kit.put(kit.cyl8, x, 6.5, 25, 0.8, 9, 0.8, 0xfaf7f0, 0, m);
  kit.put(kit.box, 0, 11.6, 25, 15, 1.4, 2.4, W, 0, m);
  kit.gable(new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 12.3, 25)), 15.4, 2.6, 2.6, W);
  kit.put(kit.box, 0, 16, 23.6, 4, 4, 0.2, PAL.window, 0, m);
  // 4 tours octogonales crénelées
  for (const [x, z] of [
    [-11, 21],
    [11, 21],
    [-11, -19],
    [11, -19],
  ] as const) {
    kit.put(kit.cyl8, x, 14, z, 3.3, 28, 3.3, W, 0, m);
    kit.put(kit.cyl8, x, 28.3, z, 3.8, 0.9, 3.8, 0xe6e0d2, 0, m);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      kit.put(kit.box, x + Math.cos(a) * 3.4, 29.3, z + Math.sin(a) * 3.4, 1.1, 1.2, 1.1, W, -a, m);
    }
    for (const h of [9, 18]) kit.put(kit.box, x, h, z + (z > 0 ? 3.2 : -3.2), 1, 3, 0.2, PAL.window, 0, m);
  }
  // abside
  kit.put(kit.halfCyl, 0, 9.5, -22, 9.5, 15, 9.5, W, Math.PI, m);
  // chapelle et Vierge dorée
  kit.put(kit.box, -18, 11, -6, 5, 22, 5, 0xe9e3d6, 0, m);
  kit.put(kit.cone8, -18, 23.2, -6, 3, 2.4, 3, roof, 0, m);
  kit.put(kit.cyl6, -18, 25.2, -6, 0.6, 1.6, 0.6, PAL.gold, 0, m);
  kit.put(kit.cone8, -18, 27.4, -6, 0.9, 3.2, 0.9, PAL.gold, 0, m);
  kit.put(kit.ico, -18, 29.3, -6, 0.5, 0.55, 0.5, PAL.gold, 0, m);
}

/** Tour métallique de Fourvière (« petite tour Eiffel » gris acier, antenne). */
function metalTower(kit: Kit, hf: HeightField): void {
  const y = hf.heightAt(METAL_TOWER_POS.x, METAL_TOWER_POS.z) - 0.3;
  const m = placeMatrix(METAL_TOWER_POS.x, y, METAL_TOWER_POS.z, 0.3);
  const C = PAL.steel;
  const V = (x: number, yy: number, z: number): THREE.Vector3 => new THREE.Vector3(x, yy, z);
  const base = 6;
  const mid = 2.8;
  const top = 1.1;
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    kit.beam(V(sx * base, 0, sz * base), V(sx * mid, 14, sz * mid), 0.7, 0.7, C, m);
    kit.beam(V(sx * mid, 14, sz * mid), V(sx * top, 34, sz * top), 0.5, 0.5, C, m);
  }
  // croisillons
  const ring = (r0: number, y0: number, r1: number, y1: number): void => {
    const pts: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    for (let k = 0; k < 4; k++) {
      const [ax, az] = pts[k];
      const [bx, bz] = pts[(k + 1) % 4];
      kit.beam(V(ax * r0, y0, az * r0), V(bx * r1, y1, bz * r1), 0.22, 0.22, C, m);
      kit.beam(V(bx * r0, y0, bz * r0), V(ax * r1, y1, az * r1), 0.22, 0.22, C, m);
    }
  };
  ring(base, 0.5, mid + 0.8, 10);
  ring(mid, 14.5, 1.8, 24);
  ring(1.8, 24, top, 33.5);
  kit.put(kit.box, 0, 14, 0, 2 * mid + 2.2, 0.6, 2 * mid + 2.2, PAL.steelDark, 0, m);
  kit.put(kit.box, 0, 26, 0, 4.4, 0.5, 4.4, PAL.steelDark, 0, m);
  kit.put(kit.box, 0, 34.3, 0, 2.8, 0.6, 2.8, PAL.steelDark, 0, m);
  kit.put(kit.cyl6, 0, 41, 0, 0.3, 13, 0.3, C, 0, m);
  kit.put(kit.cyl6, 0, 49, 0, 0.12, 3, 0.12, 0xd8473a, 0, m);
}

/** Tour Part-Dieu « le Crayon » : cylindre brique-orangé à pointe pyramidale. */
function crayon(kit: Kit): void {
  const m = placeMatrix(CRAYON_POS.x, CITY_Y, CRAYON_POS.z, 0);
  kit.put(kit.box, 0, 4, 0, 40, 8, 34, 0xc9b7a0, 0, m);
  kit.put(kit.cyl12, 0, 60, 0, 13, 120, 13, 0xc2703d, 0, m);
  for (const y of [30, 60, 90]) kit.put(kit.cyl12, 0, y, 0, 13.2, 1.2, 13.2, 0x9a5530, 0, m);
  kit.put(kit.cone4, 0, 131, 0, 15, 22, 15, 0x7f4228, Math.PI / 4, m);
}

/** Musée des Confluences : nuage de verre et d'inox déstructuré sur pilotis. */
function confluence(kit: Kit): void {
  const m = placeMatrix(CONFLUENCE_POS.x, CITY_Y, CONFLUENCE_POS.z, 0.4);
  for (const [x, z] of [
    [-12, -6],
    [8, -8],
    [-4, 8],
    [14, 6],
  ] as const) {
    kit.put(kit.box, x, 4, z, 2, 8, 2, 0xb9c2c9, 0, m);
  }
  kit.put(kit.box, 0, 13, 0, 46, 10, 26, PAL.glass, 0.15, m, 0.08, -0.06);
  kit.put(kit.box, 8, 21, -2, 30, 9, 18, 0xc7ced4, -0.3, m, -0.1, 0.12);
  kit.put(kit.box, -16, 19, 4, 18, 12, 16, PAL.glass, 0.5, m, 0.2, 0.25);
}

/** Péniches amarrées (coque, cabine, toit). */
function barges(kit: Kit): void {
  const list: Array<[number, number, number, number]> = [
    [RHONE.x + RHONE.halfWidth - LOW_QUAI_WIDTH - 3.2, -60, 0x2d4a6b, 0],
    [RHONE.x + RHONE.halfWidth - LOW_QUAI_WIDTH - 3.2, -12, 0x7a2f2a, 0],
    [RHONE.x + RHONE.halfWidth - LOW_QUAI_WIDTH - 3.2, 36, 0x26544a, 0],
    [RHONE.x - RHONE.halfWidth + LOW_QUAI_WIDTH + 3.2, 10, 0x34374a, 0],
    [SAONE.x - SAONE.halfWidth + LOW_QUAI_WIDTH + 3, 160, 0x2d4a6b, 0],
    [SAONE.x - SAONE.halfWidth + LOW_QUAI_WIDTH + 3, 210, 0x6b3a2a, 0],
  ];
  for (const [x, z, hull, yaw] of list) {
    const m = placeMatrix(x, WATER_Y, z, yaw);
    kit.put(kit.box, 0, 0.4, 0, 5, 1.6, 22, hull, 0, m);
    kit.put(kit.box, 0, 2.1, -2, 4, 1.9, 11, PAL.cream, 0, m);
    kit.put(kit.box, 0, 3.15, -2, 4.4, 0.25, 11.6, 0xb5502e, 0, m);
    kit.put(kit.box, 0, 2.1, 3.55, 4.05, 0.8, 0.1, PAL.window, 0, m);
  }
}

export function buildMonuments(kit: Kit, hf: HeightField): void {
  statue(kit);
  opera(kit);
  basilica(kit, hf);
  metalTower(kit, hf);
  crayon(kit);
  confluence(kit);
  barges(kit);
  buildCrotte(kit, crotteY(hf));
}
