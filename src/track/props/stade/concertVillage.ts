/** Soir de concert — le parvis : casque et disque géants, stand de bouchons d'oreilles, file aux toilettes, camion des roadies. */
import * as THREE from 'three';
import type { Site } from './bowl';
import { frame, person, ST, V, type Part } from './kit';
import type { Signs } from './signs';

/** Emplacements (x, z) et cap des deux stands : loin de la chaussée, face à elle. */
export const CONCERT_STANDS: ReadonlyArray<readonly [number, number]> = [[-13, 236], [79, 382]];

const SKINS = [0xf0c49a, 0x8a5a3a, 0xd9a37a, 0xf6d7bb, 0x7a4b32];
const WEAR = [ST.violet, ST.orange, 0x18a3b8, ST.pink, ST.fry, ST.mint, ST.red];

export function concertVillage(p: Part, signs: Signs, site: Site): void {
  headphones(p, frame(62, 0, 334, -2.1, 1));
  record(p, 8, 286);
  const sp = site.spline;
  const [q, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const facing = (x: number, z: number): number => {
    sp.frameAt(sp.project(q.set(x, 0, z)).t * sp.length, q, t, r);
    return Math.atan2(q.x - x, q.z - z);
  };
  const [ear, wc] = CONCERT_STANDS;
  earplugs(p, signs, frame(ear[0], -0.1, ear[1], facing(...ear)), facing(...ear));
  toilets(p, signs, frame(wc[0], -0.1, wc[1], facing(...wc)), facing(...wc));
}

/** Casque audio géant : arceau et deux coussinets. */
function headphones(p: Part, m: THREE.Matrix4): void {
  const at = (a: number): THREE.Vector3 => V(Math.cos(a) * 8.4, 6 + Math.sin(a) * 10.5, 0).applyMatrix4(m);
  for (let i = 0; i < 12; i++) p.solid.beam(at((i / 12) * Math.PI), at(((i + 1) / 12) * Math.PI), i > 2 && i < 9 ? 2 : 1.3, i > 2 && i < 9 ? ST.violet : ST.steel, true);
  for (const s of [-1, 1]) {
    p.solid.prim('cyl8', s * 8, 5, 0, 4.6, 2.2, 4.6, ST.violet, 0, m, 0, Math.PI / 2);
    p.solid.prim('cyl8', s * 6.4, 5, 0, 4.2, 1.6, 4.2, ST.black, 0, m, 0, Math.PI / 2);
    p.solid.prim('cyl8', s * 9.3, 5, 0, 2.7, 0.5, 2.7, 0xff5fb5, 0, m, 0, Math.PI / 2);
  }
}
/** Disque géant sur son socle, à la place de la moustache ; face au nord comme elle. */
function record(p: Part, x: number, z: number): void {
  p.solid.cyl(x, -0.1, z, 3, 1, ST.violetDark);
  p.solid.cyl(x, -0.1, z, 0.6, 5, ST.steel);
  for (const [r, d, c] of [[7.4, 0.5, ST.black], [6.2, 0.6, 0x34384f], [5, 0.7, ST.black], [2.8, 0.9, 0xff5fb5], [0.6, 1.1, ST.white]] as const) p.solid.prim('cyl8', x, 10.5, z, r, d, r, c, 0, undefined, Math.PI / 2);
}

/** « Bouchons d'oreilles » : deux bouchons géants, un vendeur qui fait répéter, trois clients la main à l'oreille. */
function earplugs(p: Part, signs: Signs, m: THREE.Matrix4, ry: number): void {
  p.solid.box(0, 0, 0, 10, 1.6, 2.8, ST.orange, 0, m);
  p.solid.box(0, 1.6, 0, 10.5, 0.22, 3.2, ST.white, 0, m);
  p.solid.box(0, 0, -2.6, 11, 5, 0.3, ST.violetDark, 0, m);
  for (const s of [-5.2, 5.2]) p.solid.box(s, 0, 1.4, 0.3, 5, 0.3, ST.white, 0, m);
  for (let i = 0; i < 9; i++) p.solid.prim('box', -4.8 + i * 1.2, 5.1, -0.4, 1.2, 0.25, 5, i % 2 ? ST.white : ST.orange, 0, m, 0.16);
  const c = V(0, 7.2, 1.7).applyMatrix4(m);
  p.solid.box(0, 5.6, 1.4, 11.6, 3.2, 0.3, ST.black, 0, m);
  signs.add('chaussettes', c.x, c.y, c.z, ry, 11);
  for (let i = 0; i < 6; i++) plug(p, m.clone().multiply(frame(-3.6 + i * 1.45, 1.8, 0.3)), 0.34, [ST.fry, ST.pink, ST.mint][i % 3]);
  for (const s of [-1, 1]) plug(p, m.clone().multiply(frame(s * 8.6, 0, 0.6)), 1.7, s > 0 ? ST.fry : 0xff5fb5);
  person(p.solid, m.clone().multiply(frame(0, 0.2, -1.2, 0, 1.6)), { shirt: ST.white, pants: ST.black, hat: ST.orange, skin: SKINS[1] });
  for (let i = 0; i < 3; i++) {
    const f = m.clone().multiply(frame(-3 + i * 2.7, 0, 3.4 + (i % 2) * 0.7, Math.PI + (i - 1) * 0.3, 1.5));
    person(p.solid, f, { shirt: WEAR[i * 2], pants: 0x3c4a86, skin: SKINS[i + 1] });
    p.solid.beam(V(0.5, 1.6, 0).applyMatrix4(f), V(0.95, 1.8, 0.2).applyMatrix4(f), 0.36, WEAR[i * 2]);
    p.solid.beam(V(0.95, 1.8, 0.2).applyMatrix4(f), V(0.42, 2.1, 0.1).applyMatrix4(f), 0.34, SKINS[i + 1]);
  }
  const o = V(0, 0.12, 4).applyMatrix4(m);
  p.pool(o.x, 0, o.z, 9, 0xffc070, 0.35);
}
function plug(p: Part, m: THREE.Matrix4, s: number, color: number): void {
  p.solid.prim('cyl8', 0, 0.5 * s, 0, 0.7 * s, s, 0.7 * s, color, 0, m);
  p.solid.prim('cyl8', 0, 1.6 * s, 0, 1.05 * s, 1.3 * s, 1.05 * s, color, 0, m);
  p.solid.prim('dome', 0, 2.25 * s, 0, 1.05 * s, 1.2 * s, 1.05 * s, color, 0, m);
}

/** Quatre cabines et leur file : on patiente en trépignant, partition à la main. */
function toilets(p: Part, signs: Signs, m: THREE.Matrix4, ry: number): void {
  for (let i = 0; i < 4; i++) {
    const x = -4.8 + i * 3.2;
    p.solid.box(x, 0, -1, 2.9, 5, 2.8, [0x18a3b8, 0x4fd8ff][i % 2], 0, m);
    p.solid.box(x, 5, -1, 3.1, 0.4, 3, ST.white, 0, m);
    p.solid.box(x, 0.3, 0.45, 2.1, 4.1, 0.12, i === 2 ? ST.mint : ST.white, 0, m);
    p.solid.box(x + 0.7, 2.2, 0.55, 0.25, 0.4, 0.12, ST.black, 0, m);
    p.glow.box(x, 4.5, 0.5, 1.4, 0.35, 0.12, i === 2 ? ST.mint : ST.red, 0, m);
  }
  const c = V(0, 7, 0.75).applyMatrix4(m);
  p.solid.box(0, 5.4, 0.4, 12.6, 3.3, 0.3, ST.black, 0, m);
  signs.add('matelas', c.x, c.y, c.z, ry, 12);
  for (let i = 0; i < 9; i++) {
    const row = i < 5;
    const f = m.clone().multiply(frame(row ? 1.6 + i * 1.7 : 8.4 - (i - 5) * 1.7, 0, row ? 2.6 : 4.6, (row ? -Math.PI / 2 : Math.PI / 2) + 0.4, 1.45));
    person(p.solid, f, { shirt: WEAR[i % 7], pants: [0x3c4a86, ST.black, 0x5b6cc0][i % 3], skin: SKINS[i % 5], hat: i % 4 === 1 ? WEAR[(i + 3) % 7] : undefined });
  }
  const o = V(2, 0, 4).applyMatrix4(m);
  p.pool(o.x, 0, o.z, 9, 0xbfe6ff, 0.35);
}
