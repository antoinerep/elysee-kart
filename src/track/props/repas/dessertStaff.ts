/**
 * Repas présidentiel, « Le dessert » — le personnel, inventé de toutes pièces : chef pâtissier, serveurs en gants blancs, chariot des
 * desserts, souris en livrée. Géométries seulement (couleurs de sommet), en unités de pilote pour les humains (× `CONVIVE_SCALE`,
 * nappe à y = 0, pieds sur le parquet), en mètres pour les souris et le chariot. Regard vers +z.
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';
import { PartBuilder } from '../../../render/characters/builder';
import { REP } from './kit';
import { PARQUET_Y } from './layout';
import { CONVIVE_SCALE } from './convives';
import { SWEET, ball, drum, half, macaron, put, rosette, strawberry } from './dessertDishes';

/** Pieds, en unités de pilote. */
const FEET = PARQUET_Y / CONVIVE_SCALE;
export const NECK_Y = 0.56;
export const SHOULDER_Y = 0.42;
const INK = 0x2a2024;
const TAIL = 0x20222c;

function legs(b: PartBuilder, color: number): void {
  for (const s of [-1, 1]) {
    b.limb(color, 0.075, s * 0.1, 0.08, -0.04, s * 0.1, FEET + 0.05, -0.04, 7);
    b.sphere(INK, 0.09, s * 0.1, FEET + 0.05, 0.02, 0.9, 0.6, 1.5, 7, 4);
  }
}

interface Look {
  skin: number;
  hair: number;
  bun: boolean;
}

/** Tête simple : grands yeux, sourcils, bouche. `sad` : sourcils en accent circonflexe et larmes au bord des paupières. */
function face(b: PartBuilder, l: Look, sad: boolean, y: number): void {
  b.sphere(l.skin, 0.3, 0, y + 0.28, 0, 1, 1.08, 0.96, 11, 8);
  for (const s of [-1, 1]) {
    b.sphere(l.skin, 0.06, s * 0.3, y + 0.27, -0.01, 0.6, 1.1, 0.9, 5, 3);
    b.sphere(0xffffff, 0.075, s * 0.11, y + 0.33, 0.245, 1, 1.25, 0.5, 7, 5);
    b.sphere(INK, 0.036, s * 0.105, y + (sad ? 0.345 : 0.325), 0.28, 1, 1.25, 0.5, 6, 4);
    b.box(l.hair, 0.13, 0.026, 0.03, s * 0.115, y + 0.455, 0.255, 0, 0, sad ? -s * 0.5 : -s * 0.14);
    if (sad) {
      b.sphere(0x8fd4f5, 0.05, s * 0.15, y + 0.235, 0.262, 1, 1, 0.6, 8, 5);
      b.cone(0x8fd4f5, 0.044, 0.08, 8, s * 0.15, y + 0.285, 0.262);
    }
  }
  b.sphere(sad ? 0xe8745c : l.skin, 0.052, 0, y + 0.235, 0.3, 1.05, 0.95, 1, 7, 5);
  // bouche : arc vers le bas ou sourire poli
  b.add(new THREE.TorusGeometry(0.07, 0.013, 3, 6, Math.PI), 0x9a3b3b, 0, y + (sad ? 0.075 : 0.15), 0.262, sad ? 0.25 : 0.25, 0, sad ? 0 : Math.PI);
}

/** Buste, jambes et tablier du chef (sans tête ni bras). */
export function chefBody(): THREE.BufferGeometry {
  const b = new PartBuilder();
  legs(b, 0x59616e);
  b.add(new THREE.CapsuleGeometry(0.22, 0.2, 3, 12), 0xfbfaf6, 0, 0.2, -0.04, 0, 0, 0, 1.1, 1, 0.85);
  b.add(new THREE.CylinderGeometry(0.235, 0.27, 0.42, 12, 1, true, -1.2, 2.4), 0xffffff, 0, -0.1, -0.03); // tablier
  b.box(SWEET.pink, 0.46, 0.035, 0.4, 0, 0.1, -0.04);
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.sphere(REP.goldDark, 0.018, s * 0.06, 0.18 + i * 0.09, 0.158 - i * 0.008, 1, 1, 0.6, 5, 4);
  b.add(new THREE.TorusGeometry(0.1, 0.035, 5, 10), SWEET.berry, 0, 0.49, -0.03, Math.PI / 2);
  b.add(new THREE.ConeGeometry(0.06, 0.14, 4), SWEET.berry, 0, 0.42, 0.12, Math.PI, 0, 0, 1, 1, 0.5);
  b.cyl(0xf0c3a0, 0.07, 0.08, 0.12, 7, 0, NECK_Y - 0.02, -0.03);
  return b.build();
}

/** Tête du chef, pivot du cou à l'origine : toque bouffante, fines moustaches, larmes prêtes à tomber. */
export function chefHead(): THREE.BufferGeometry {
  const b = new PartBuilder();
  face(b, { skin: 0xf0c3a0, hair: 0x6b4226, bun: false }, true, 0);
  for (const s of [-1, 1]) {
    b.limb(0x6b4226, 0.022, s * 0.015, 0.18, 0.31, s * 0.15, 0.19, 0.28, 5);
    b.add(new THREE.TorusGeometry(0.035, 0.014, 4, 8, Math.PI * 1.4), 0x6b4226, s * 0.17, 0.215, 0.265, 0, 0, s > 0 ? -1.6 : 1.1);
    b.sphere(0x6b4226, 0.09, s * 0.26, 0.36, -0.06, 0.6, 1.1, 1.3, 7, 5);
  }
  b.sphere(0x6b4226, 0.26, 0, 0.33, -0.08, 1.05, 1, 0.92, 10, 7);
  b.cyl(0xffffff, 0.255, 0.265, 0.17, 14, 0, 0.6, -0.02);
  for (let i = 0; i < 7; i++) b.sphere(0xffffff, 0.14, Math.cos(i * 0.8976) * 0.19, 0.75, Math.sin(i * 0.8976) * 0.19 - 0.02, 1, 0.95, 1, 7, 5);
  b.sphere(0xf6f2ee, 0.2, 0, 0.8, -0.02, 1, 0.75, 1, 9, 5);
  return b.build();
}

/** Les deux bras tendus vers la pièce montée, pivot aux épaules (origine). */
export function chefArms(): THREE.BufferGeometry {
  const b = new PartBuilder();
  for (const s of [-1, 1]) {
    b.sphere(0xfbfaf6, 0.09, s * 0.26, 0, 0, 1, 1, 1, 7, 5);
    b.limb(0xfbfaf6, 0.065, s * 0.26, 0, 0, s * 0.33, 0.08, 0.26, 7);
    b.limb(0xfbfaf6, 0.06, s * 0.33, 0.08, 0.26, s * 0.27, 0.27, 0.45, 7);
    b.sphere(0xf0c3a0, 0.062, s * 0.265, 0.31, 0.48, 1, 1.15, 0.6, 7, 5);
    for (let i = 0; i < 4; i++) b.limb(0xf0c3a0, 0.017, s * 0.265 + (i - 1.5) * 0.03, 0.34, 0.48, s * 0.265 + (i - 1.5) * 0.052, 0.43, 0.49, 5);
  }
  return b.build();
}

function waiterParts(b: PartBuilder, l: Look): void {
  legs(b, TAIL);
  b.add(new THREE.CapsuleGeometry(0.2, 0.2, 2, 9), TAIL, 0, 0.2, -0.04, 0, 0, 0, 1.12, 1, 0.8);
  b.box(TAIL, 0.3, 0.42, 0.04, 0, -0.12, -0.17, 0.08); // queue-de-pie
  b.add(new THREE.ConeGeometry(0.12, 0.3, 3), 0xffffff, 0, 0.36, 0.112, Math.PI, 0, 0, 1, 1, 0.3);
  for (const s of [-1, 1]) b.cone(SWEET.berry, 0.035, 0.08, 4, s * 0.04, 0.475, 0.14, 0, 0, s * Math.PI / 2);
  for (let i = 0; i < 3; i++) b.sphere(REP.gold, 0.014, 0.07, 0.12 + i * 0.07, 0.138, 1, 1, 0.6, 5, 4);
  b.cyl(l.skin, 0.065, 0.075, 0.12, 7, 0, NECK_Y - 0.02, -0.03);
  face(b, l, false, NECK_Y);
  b.sphere(l.hair, 0.31, 0, NECK_Y + 0.33, -0.05, 1.02, 0.98, 0.95, 9, 6);
  if (l.bun) b.sphere(l.hair, 0.11, 0, NECK_Y + 0.62, -0.13, 1, 1, 1, 8, 5);
  else for (const s of [-1, 1]) b.limb(l.hair, 0.022, s * 0.01, NECK_Y + 0.185, 0.305, s * 0.1, NECK_Y + 0.17, 0.28, 5);
}

/** Bras gauche plié, serviette blanche sur l'avant-bras. */
function towelArm(b: PartBuilder): void {
  b.limb(TAIL, 0.062, -0.25, 0.4, -0.04, -0.31, 0.14, 0.05, 6);
  b.limb(TAIL, 0.055, -0.31, 0.14, 0.05, -0.1, 0.17, 0.24, 6);
  b.sphere(0xffffff, 0.062, -0.07, 0.175, 0.26, 1.1, 0.9, 1, 7, 5);
  b.box(0xffffff, 0.15, 0.2, 0.03, -0.2, 0.09, 0.17, 0, 0.7);
}

/** Serveur : gants blancs, plateau d'argent levé à hauteur d'épaule, garni d'un dessert. */
export function waiter(l: Look, dish: 0 | 1): THREE.BufferGeometry {
  const b = new PartBuilder();
  waiterParts(b, l);
  towelArm(b);
  b.limb(TAIL, 0.062, 0.25, 0.4, -0.04, 0.38, 0.25, 0.08, 6);
  b.limb(TAIL, 0.055, 0.38, 0.25, 0.08, 0.42, 0.5, 0.16, 6);
  b.sphere(0xffffff, 0.064, 0.42, 0.54, 0.17, 1.1, 0.8, 1.1, 7, 5);
  b.cyl(REP.silver, 0.25, 0.23, 0.025, 10, 0.44, 0.6, 0.18);
  if (dish) {
    b.cyl(SWEET.crust, 0.17, 0.15, 0.06, 9, 0.44, 0.645, 0.18);
    for (let i = 0; i < 6; i++) b.cone(SWEET.berry, 0.045, 0.08, 6, 0.44 + Math.cos(i * 1.047) * 0.11, 0.71, 0.18 + Math.sin(i * 1.047) * 0.11);
    b.cone(SWEET.cream, 0.06, 0.12, 7, 0.44, 0.73, 0.18);
  } else {
    b.cyl(SWEET.pinkPale, 0.12, 0.14, 0.14, 9, 0.44, 0.685, 0.18);
    b.cyl(SWEET.cream, 0.125, 0.125, 0.03, 9, 0.44, 0.76, 0.18);
    b.sphere(SWEET.berry, 0.045, 0.44, 0.81, 0.18);
  }
  return b.build();
}
export const LOOKS: readonly Look[] = [{ skin: 0xe9b48c, hair: 0x3a2a22, bun: false }, { skin: 0x8f5a3c, hair: 0x1f1716, bun: true }, { skin: 0xf3cda9, hair: 0xb5562c, bun: true }];

/** Chariot à deux plateaux couvert de desserts, poussé par une serveuse (mètres ; avance vers +z). */
export function cart(): THREE.BufferGeometry {
  const p = new PartBuilder();
  waiterParts(p, LOOKS[2]);
  for (const s of [-1, 1]) {
    p.limb(TAIL, 0.062, s * 0.25, 0.4, -0.04, s * 0.3, 0.14, 0.16, 6);
    p.limb(TAIL, 0.055, s * 0.3, 0.14, 0.16, s * 0.24, 0.13, 0.4, 6);
    p.sphere(0xffffff, 0.062, s * 0.235, 0.13, 0.44, 1, 1, 1, 7, 5);
  }
  const g = p.build();
  g.applyMatrix4(new THREE.Matrix4().makeScale(CONVIVE_SCALE, CONVIVE_SCALE, CONVIVE_SCALE).setPosition(0, 0, -34));
  const b = new GeometryBatch();
  const TOP = 0;
  for (const y of [-26, TOP]) {
    put(b, new THREE.BoxGeometry(26, 1.4, 42), REP.porcelain, 0, y, 6);
    put(b, new THREE.BoxGeometry(27, 0.8, 43), REP.gold, 0, y - 0.6, 6);
  }
  for (const x of [-12, 12]) {
    put(b, drum(0.6, 0.6, 9, 6), REP.gold, x * 0.65, 2.5, -17, 0.9);
    for (const z of [-13, 25]) {
      put(b, drum(0.7, 0.7, 41, 6), REP.gold, x, -20, z);
      put(b, drum(3.4, 3.4, 1.4, 12), INK, x, PARQUET_Y + 3.4, z, 0, 0, Math.PI / 2);
    }
  }
  put(b, drum(0.7, 0.7, 18, 6), REP.gold, 0, 5, -19.5, 0, 0, Math.PI / 2);
  // plateau du haut : gâteau rose, charlotte, pyramide de choux, gelée ; plateau du bas : tartes
  put(b, drum(7, 7, 7, 14), SWEET.pinkPale, 0, 4.2, 18);
  put(b, drum(7.3, 7.3, 1.6, 14), SWEET.cream, 0, 7.6, 18);
  for (let i = 0; i < 6; i++) strawberry(b, Math.cos(i * 1.047) * 5, 8.2, 18 + Math.sin(i * 1.047) * 5, 1.3);
  for (let y = 0, n = 0; y < 4; y++) for (let i = 0; i < [6, 4, 3, 1][y]; i++, n++) put(b, ball(2.1, 7, 4), n % 3 ? SWEET.biscuit : SWEET.choco, -4 + Math.cos(i * 6.283 / [6, 4, 3, 1][y] + y) * (3 - y) * 1.35, 2.6 + y * 3, 3 + Math.sin(i * 6.283 / [6, 4, 3, 1][y] + y) * (3 - y) * 1.35);
  for (let i = 0; i < 4; i++) macaron(b, 7.4, 0.7 + i * 2.3, 2, 2.8, [SWEET.pistachio, SWEET.lilac, SWEET.lemon, SWEET.pinkPale][i]);
  put(b, half(5, 12, 5), 0x63c26e, 5, 0.7, -8, 0, 0, 0, 1, 1.3, 1);
  rosette(b, 5, 6.8, -8, 1.4);
  put(b, drum(5, 4.4, 2, 14), SWEET.crust, -6, 1.7, -8);
  put(b, drum(4.5, 4.5, 0.4, 14), SWEET.lemon, -6, 2.8, -8);
  for (const z of [-6, 8, 20]) put(b, drum(8, 7, 3, 14), z === 8 ? SWEET.choco : SWEET.crust, 0, -23.6, z);
  const all = new PartBuilder();
  all.addRaw(g);
  all.addRaw(b.build());
  return all.build();
}

/** Souris debout, en livrée rouge à boutons dorés, bras en l'air (mètres, h ≈ 5,2). */
export function mouse(): THREE.BufferGeometry {
  const b = new PartBuilder();
  const FUR = 0x9a93a0;
  for (const s of [-1, 1]) {
    b.limb(FUR, 0.22, s * 0.45, 1, 0, s * 0.45, 0.2, 0.1, 6);
    b.sphere(0xf2b3b8, 0.34, s * 0.45, 0.16, 0.35, 0.8, 0.5, 1.5, 7, 4);
    b.limb(SWEET.berry, 0.2, s * 0.7, 2.5, 0.05, s * 0.75, 4.2, 0.1, 6);
    b.sphere(0xffffff, 0.3, s * 0.75, 4.35, 0.1, 1, 0.8, 1, 5, 4);
    b.add(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 9), FUR, s * 0.72, 4.35, -0.5, Math.PI / 2);
    b.add(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 8), 0xf2b3b8, s * 0.72, 4.35, -0.48, Math.PI / 2);
    b.sphere(INK, 0.15, s * 0.32, 3.75, 0.72, 1, 1.3, 0.7, 7, 5);
    b.limb(0xffffff, 0.03, s * 0.2, 3.35, 1.3, s * 0.95, 3.45, 1.2, 4);
  }
  b.add(new THREE.CapsuleGeometry(0.72, 0.8, 2, 8), SWEET.berry, 0, 1.85, 0);
  b.box(REP.gold, 1.5, 0.16, 1.5, 0, 1.25, 0);
  for (let i = 0; i < 3; i++) b.sphere(REP.gold, 0.12, 0, 1.6 + i * 0.35, 0.72, 1, 1, 0.6, 5, 4);
  b.sphere(FUR, 0.82, 0, 3.55, 0.05, 1, 0.95, 1, 9, 6);
  b.cone(FUR, 0.5, 1.1, 8, 0, 3.35, 0.95, Math.PI / 2);
  b.sphere(0xf07a90, 0.17, 0, 3.35, 1.5, 1, 1, 1, 6, 4);
  b.cyl(SWEET.berry, 0.42, 0.42, 0.42, 8, 0, 4.5, 0);
  b.cyl(REP.gold, 0.45, 0.45, 0.12, 8, 0, 4.35, 0);
  b.limb(0xf2b3b8, 0.09, 0, 0.8, -0.6, 0, 0.4, -1.6, 5);
  b.limb(0xf2b3b8, 0.07, 0, 0.4, -1.6, 0, 1.2, -2.6, 5);
  return b.build();
}
