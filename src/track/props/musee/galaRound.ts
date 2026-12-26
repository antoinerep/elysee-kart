/** « Vernissage » — ce qui roule et marche sur la piste, aux mêmes places que la ronde de nuit : serveurs et chariot à desserts. */
import * as THREE from 'three';
import { MU, PropKit, V } from './kit';
import { ball } from './galaPeople';

const ID = new THREE.Matrix4();
/** Serveur au plateau levé bien haut, serviette au bras. */
export function waiter(): THREE.BufferGeometry {
  const k = new PropKit();
  for (const s of [-1, 1]) k.box(s * 0.2, 0, 0, 0.26, 0.95, 0.3, 0x23253a);
  k.prim('cyl8', 0, 1.32, 0, 0.46, 0.92, 0.38, 0xffffff);
  k.box(0, 0.55, 0.2, 0.7, 0.75, 0.3, 0xffffff);
  k.box(0, 1.62, 0.36, 0.44, 0.18, 0.1, 0xe2394c);
  for (let i = 0; i < 2; i++) k.box(0, 1.15 + i * 0.22, 0.38, 0.08, 0.08, 0.05, MU.gold);
  ball(k, ID, 0, 2.08, 0, 0.3, 0.34, 0.3, 0xe5b088);
  ball(k, ID, 0, 2.26, -0.06, 0.32, 0.22, 0.32, 0x2a1c18);
  k.box(0, 1.98, 0.29, 0.5, 0.08, 0.08, 0x2a1c18);
  for (const s of [-1, 1]) k.box(s * 0.12, 2.1, 0.29, 0.07, 0.09, 0.05, MU.black);
  k.beam(V(0.46, 1.62, 0), V(0.78, 2.3, 0.1), 0.18, 0xffffff);
  k.beam(V(-0.48, 1.6, 0), V(-0.55, 1.15, 0.45), 0.18, 0xffffff);
  k.box(-0.55, 0.75, 0.5, 0.4, 0.45, 0.08, 0xffd6dc);
  k.cyl(0.8, 2.36, 0.1, 0.95, 0.08, 0xe8eef4);
  const tones = [0xff8fb0, 0x8fd6a8, 0xffd45c, 0xa8704a, 0xfff2dc];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257;
    k.cyl(0.8 + 0.58 * Math.cos(a), 2.44, 0.1 + 0.58 * Math.sin(a), 0.24, 0.24, tones[i], undefined, 6);
    ball(k, ID, 0.8 + 0.58 * Math.cos(a), 2.74, 0.1 + 0.58 * Math.sin(a), 0.11, 0.11, 0.11, 0xd8283c);
  }
  return k.batch.build();
}

/** Chariot à desserts : deux étages et un gâteau démesuré. */
export function cakeCart(): THREE.BufferGeometry {
  const k = new PropKit();
  k.box(0, 0.45, 0, 1.7, 0.16, 3.2, MU.gold);
  k.box(0, 1.1, 0, 1.7, 0.14, 3.2, 0xffffff);
  for (const x of [-0.75, 0.75]) for (const z of [-1.45, 1.45]) {
    k.box(x, 0.2, z, 0.1, 1.05, 0.1, MU.gold);
    k.prim('cyl8', x, 0.26, z, 0.26, 0.16, 0.26, MU.black, 0, undefined, 0, Math.PI / 2);
  }
  for (const z of [-1, 0, 1]) k.cyl(0, 0.61, z, 0.42, 0.3, [0xff8fb0, 0xffd45c, 0x8fd6a8][z + 1]);
  k.cyl(0, 1.24, 0, 0.8, 0.7, 0xfff0f3);
  k.cyl(0, 1.94, 0, 0.58, 0.6, 0xff9db5);
  k.cyl(0, 2.54, 0, 0.36, 0.5, 0xfff0f3);
  ball(k, ID, 0, 3.24, 0, 0.26, 0.26, 0.26, 0xd8283c);
  for (let i = 0; i < 6; i++) ball(k, ID, 0.7 * Math.cos(i * 1.047), 1.98, 0.7 * Math.sin(i * 1.047), 0.13, 0.13, 0.13, 0xd8283c);
  k.beam(V(-0.75, 1.2, -1.6), V(-0.75, 1.7, -2), 0.1, MU.gold);
  k.beam(V(0.75, 1.2, -1.6), V(0.75, 1.7, -2), 0.1, MU.gold);
  k.beam(V(-0.75, 1.7, -2), V(0.75, 1.7, -2), 0.12, MU.gold);
  return k.batch.build();
}
