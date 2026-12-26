/** Nuit au Lou-vroum — dehors : esplanade, façades, pyramide au bonnet de nuit, ciel, et le passage voûté du retour. */
import * as THREE from 'three';
import { mulberry32 } from '../../../core/rng';
import { MU, Room, V, frame, C, isDay, type Mats, type WallLook } from './kit';
import { PASSAGE, PLAZA, PYRAMID, PYRAMID_H } from './layout';
import { bust, horse, column } from './statues';

const FACADE_H = 20;
const STONE: WallLook = { base: MU.stoneDark, body: MU.stone, high: MU.stoneShade, trim: MU.marble };

/** Façade de palais, vue de l'esplanade : deux rangs de fenêtres (une sur deux allumée), pilastres, comble d'ardoise. */
function facade(r: Room, axis: 'x' | 'z', at: number, from: number, to: number, inward: 1 | -1, gap?: { a: number; b: number; top: number }): void {
  const rng = mulberry32(Math.round(at * 7 + from));
  r.wall(axis, at, from, to, 0, FACADE_H, STONE, gap ? [gap] : [], 8);
  const P = (u: number, y: number, d: number): THREE.Vector3 => (axis === 'x' ? V(u, y, at + d * inward) : V(at + d * inward, y, u));
  const n = P(0, 0, 1).sub(P(0, 0, 0));
  const along = axis === 'x' ? V(1, 0, 0) : V(0, 0, 1);
  const count = Math.round((to - from) / 8);
  const box = (u: number, y: number, d: number, su: number, sy: number, sd: number, c: number): void => {
    const p = P(u, y, d);
    r.solid.box(p.x, p.y, p.z, axis === 'x' ? su : sd, sy, axis === 'x' ? sd : su, c);
  };
  for (let i = 0; i < count; i++) {
    const u = from + ((i + 0.5) * (to - from)) / count;
    const edge = u - 4;
    if (!gap || edge < gap.a - 1.5 || edge > gap.b + 1.5) box(edge, 0, 0.3, 1, FACADE_H, 0.6, MU.marble);
    for (const [y, h] of [[1.6, 6], [11, 5.4]] as const) {
      if (gap && y < gap.top && u > gap.a - 3 && u < gap.b + 3) continue;
      box(u, y - 0.4, 0.15, 4, h + 1, 0.35, MU.marbleShade);
      r.pane(P(u, y + h / 2, 0.36), n, along, 3, h, rng() < 0.55 ? (rng() < 0.4 ? MU.lamp : MU.window) : MU.nightLight);
      for (const k of [-0.25, 0.25]) box(u + k * 3, y, 0.4, 0.14, h, 0.1, MU.marbleShade);
    }
    // lucarne
    const p = P(u, FACADE_H + 1.4, -1);
    r.solid.box(p.x, p.y, p.z, axis === 'x' ? 2.6 : 2.4, 3, axis === 'x' ? 2.4 : 2.6, MU.stoneShade);
    r.pane(P(u, FACADE_H + 2.9, 0.24), n, along, 1.5, 2, i % 3 ? MU.nightLight : MU.window);
  }
  box((from + to) / 2, 9.2, 0.3, to - from, 0.7, 0.9, MU.marbleShade);
  box((from + to) / 2, FACADE_H - 0.2, 0.5, to - from, 1, 1.5, MU.marble);
  const s0 = C(MU.slate);
  const s1 = C(MU.slateDark);
  for (let i = 0; i < count; i++) {
    const a = from + (i * (to - from)) / count;
    const b = from + ((i + 1) * (to - from)) / count;
    r.shell.quad(P(a, FACADE_H + 0.8, 0), P(b, FACADE_H + 0.8, 0), P(b, FACADE_H + 7, -4), P(a, FACADE_H + 7, -4), P(a, 30, 40), s1, s1, s0, s0);
  }
  box((from + to) / 2, FACADE_H + 6.8, -4, to - from, 0.5, 0.8, MU.goldDark);
}

/** Pyramide de verre stylisée : treillis en losanges, voiles de lumière, et un bonnet de nuit au sommet. */
function pyramid(r: Room): void {
  const { x0, x1, z0, z1 } = PYRAMID;
  const cz = (z0 + z1) / 2;
  const top = V(0, PYRAMID_H, cz);
  const base = [V(x0, 0, z1), V(x1, 0, z1), V(x1, 0, z0), V(x0, 0, z0)];
  const N = 7;
  const portal = (p: THREE.Vector3): boolean => Math.abs(p.x) < 11.4 && p.y < 8.6 && p.z > 8;
  for (let f = 0; f < 4; f++) {
    const a = base[f];
    const b = base[(f + 1) % 4];
    const P = (i: number, j: number): THREE.Vector3 => a.clone().multiplyScalar((N - i - j) / N).addScaledVector(b, i / N).addScaledVector(top, j / N);
    r.solid.beam(a, top, 0.7, MU.marble);
    const strut = (p: THREE.Vector3, q: THREE.Vector3, w: number): void => {
      if (!(portal(p) && portal(q)) && !portal(p.clone().lerp(q, 0.5))) r.solid.beam(p, q, w, MU.cool);
    };
    for (let j = 0; j < N; j++)
      for (let i = 0; i + j < N; i++) {
        strut(P(i, j), P(i + 1, j), j ? 0.22 : 0.6);
        strut(P(i, j), P(i, j + 1), 0.28);
        strut(P(i + 1, j), P(i, j + 1), 0.28);
        const warm = C(j < 2 ? 0x6a4a1c : j < 4 ? 0x3e3a34 : 0x1c2c4c).multiplyScalar(0.5 + ((i * 3 + j * 5) % 4) * 0.12);
        const q = [P(i, j), P(i + 1, j), P(i, j + 1)] as const;
        if (!isDay() && !portal(q[0]) && !portal(q[1])) r.halo.tri(q[0], q[1], q[2], warm, warm, warm.clone().multiplyScalar(0.6));
      }
  }
  // portail : jambages et linteau lumineux
  for (const s of [-1, 1]) {
    r.solid.box(s * 10.9, -1, 16, 0.9, 9, 12.4, MU.marble);
    r.pane(V(s * 10.9, 4, 22.3), V(0, 0, 1), V(1, 0, 0), 0.5, 7, MU.lampHot);
  }
  r.solid.box(0, 8, 16, 22.7, 0.8, 12.4, MU.marble);
  r.pane(V(0, 8.4, 22.3), V(0, 0, 1), V(1, 0, 0), 21, 0.45, MU.lampHot);
  if (isDay()) return; // le jour : un nœud de satin à la place du bonnet (`gala.ts`)
  // bonnet de nuit : rayé, qui retombe, pompon
  const h = PYRAMID_H;
  r.solid.prim('cyl8', 0, h - 3.4, cz, 4.6, 1.4, 4.6, MU.white);
  r.solid.prim('cone8', 0.3, h + 0.4, cz, 4.1, 7, 4.1, MU.navyLight);
  r.solid.beam(V(0.2, h + 2.4, cz), V(4.4, h + 3.6, cz + 0.6), 1.9, MU.white, true);
  r.solid.beam(V(4.2, h + 3.7, cz + 0.6), V(7.2, h - 0.6, cz + 1.2), 1.3, MU.navyLight, true);
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4;
    const u = (i % 4) / 4;
    r.glow.prim('cone4', 0.3 + (3.7 - u * 3) * Math.cos(a), h - 1.6 + u * 5, cz + (3.7 - u * 3) * Math.sin(a), 0.5, 0.9, 0.5, MU.goldPale);
  }
  r.solid.dome(7.4, h - 1.6, cz + 1.2, 1.5, 1.5, MU.white);
  r.solid.prim('dome', 7.4, h - 1.6, cz + 1.2, 1.5, 1.5, 1.5, MU.white, 0, undefined, Math.PI);
}

function lamp(r: Room, x: number, y: number, z: number, k = 0.5): void {
  r.solid.cyl(x, y, z, 0.5, 0.6, MU.black, undefined, 6);
  r.solid.cyl(x, y, z, 0.13, 5.2, MU.black, undefined, 6);
  r.glow.prim('dome', x, y + 5.3, z, 0.55, 0.8, 0.55, MU.lampHot);
  r.glow.prim('dome', x, y + 5.3, z, 0.55, 0.4, 0.55, MU.lamp, 0, undefined, Math.PI);
  r.pool(x, y + 0.07, z, 6, MU.lamp, k);
}

export function buildPlaza(clear: (x: number, z: number) => boolean): Room {
  const r = new Room('esplanade', PLAZA);
  const { x0, x1, z0, z1 } = PLAZA;
  const tones = isDay() ? [0xf0e8d6, 0xe0d5bd] : [0x8f93a6, 0x7f8499];
  const slab = (a: number, b: number, c: number, d: number, step = 4): void => r.slab({ x0: a, x1: b, z0: c, z1: d }, -0.06, step, tones, { skip: clear });
  slab(x0, PYRAMID.x0, z0, 26);
  slab(PYRAMID.x1, x1, z0, 26);
  slab(PYRAMID.x0, PYRAMID.x1, z0, PYRAMID.z0);
  slab(PYRAMID.x0, -10.4, 20, 26, 3);
  slab(10.4, PYRAMID.x1, 20, 26, 3);
  slab(x0, x1, 26, z1);
  // margelle de la trémie
  for (const s of [-1, 1]) r.solid.box(s * 35, -0.6, -15, 0.9, 1.2, 70, MU.marble);
  r.solid.box(0, -0.6, -50, 70, 1.2, 0.9, MU.marble);
  facade(r, 'x', z0, x0, x1, 1);
  facade(r, 'x', z1, x0, x1, -1);
  facade(r, 'z', x0, z0, z1, 1, { a: 113.5, b: 136.5, top: 9 });
  facade(r, 'z', x1, z0, z1, -1);
  // pavillons d'angle et pavillon central
  for (const [x, z, w] of [[x0, z0, 14], [x1, z0, 14], [x0, z1 - 4, 14], [x1, z1 - 4, 14]] as const) {
    r.solid.box(x, 0, z, w, 25, w, MU.stoneShade);
    r.solid.box(x, 25, z, w + 1.4, 1, w + 1.4, MU.marble);
    r.solid.prim('cone4', x, 32, z, w * 0.74, 12, w * 0.74, MU.slate, Math.PI / 4);
  }
  pyramid(r);
  for (const z of [36, 72, 108]) for (const x of [-17, 17]) lamp(r, x, 0, z);
  for (const x of [-64, -40]) lamp(r, x, 0, 108);
  // bassins, petites pyramides, topiaires
  for (const s of [-1, 1]) {
    r.solid.box(s * 58, -0.05, -12, 26, 0.6, 44, MU.marbleShade);
    r.glow.prim('plane', s * 58, 0.58, -12, 24, 42, 1, isDay() ? 0x6fd0ee : 0x2a4f9c, 0, undefined, -Math.PI / 2);
    for (const z of [-26, -12, 2]) {
      r.glow.prim('cone8', s * 58, 2.4, z, 0.5, 3.8, 0.5, MU.cool);
      r.pool(s * 58, 0.62, z, 5, MU.cool, 0.4);
    }
  }
  for (const [x, z] of [[-52, 42], [52, 42], [52, 104]] as const) {
    r.glow.prim('cone4', x, 3, z, 5.6, 6, 5.6, isDay() ? 0xcfeefb : 0xe0b45a, Math.PI / 4);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      r.solid.beam(V(x + 5.7 * Math.cos(a), 0, z + 5.7 * Math.sin(a)), V(x, 6.2, z), 0.35, MU.marble);
    }
    r.pool(x, 0.05, z, 10, MU.lamp, 0.35);
  }
  for (const [x, z] of [[24, 54], [24, 90], [-44, 84], [-60, 70], [36, 124], [66, 124], [70, 70], [-70, 50], [38, 76]] as const) {
    r.solid.box(x, 0, z, 2.2, 1.6, 2.2, MU.stoneShade);
    r.solid.cone(x, 1.6, z, 1.6, 4.6, MU.green);
  }
  horse(r.solid, frame(-26, 0, 78, 2.2, 1.1));
  return r;
}

export function buildPassage(clear: (x: number, z: number) => boolean): Room {
  const r = new Room('passage', PASSAGE);
  const { x0, x1, z0, z1 } = PASSAGE;
  r.slab(PASSAGE, -0.06, 4, [0xb9ac94, 0xa99c84], { skip: clear });
  r.slab(PASSAGE, 11, 5.8, isDay() ? [0xfff4dc, 0xf6c9cf, 0xfff4dc] : [0x8d7a9a, 0xb99a5a, 0x76658a], { down: true });
  r.wall('z', x0, z0, z1, 0, 11, STONE);
  r.wall('x', z1, x0, x1, 0, 11, STONE);
  r.wall('x', z0, x0, x1, 0, 11, STONE, [{ a: -131.4, b: -108.6, top: 9 }]);
  r.wall('z', x1, z0, z1, 0, 11, STONE, [{ a: 113.5, b: 136.5, top: 9 }]);
  for (const [x, z] of [[-96, 98], [-90, 104], [-104, 96], [-131, 122], [-124, 134]] as const) column(r.solid, x, 0, z, 11, 0.8, MU.marble, MU.goldPale);
  bust(r.solid, frame(-128, 0, 132, 2.3));
  for (const [x, z] of [[-112, 118], [-100, 130], [-120, 104]] as const) {
    r.solid.cyl(x, 8, z, 0.07, 3, MU.black, undefined, 6);
    r.glow.prim('dome', x, 7.6, z, 0.8, 0.7, 0.8, MU.lamp);
    r.glow.prim('dome', x, 7.6, z, 0.8, 0.7, 0.8, MU.lampHot, 0, undefined, Math.PI);
  }
  return r;
}

export const MOON = { x: -215, y: 112, z: -420, r: 34 } as const;
/** Lune, étoiles et deux nuages, hors brume. */
export function buildSky(mats: Mats): THREE.Mesh {
  const r = new Room('esplanade', PLAZA);
  const rng = mulberry32(41);
  const eye = V(0, 0, 40);
  for (let i = 0; i < 170; i++) {
    const a = rng() * Math.PI * 2;
    const e = 0.1 + rng() * 1.2;
    const p = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(440).add(eye);
    const n = eye.clone().sub(p).normalize();
    const size = 1 + rng() * 1.9;
    r.pane(p, n, V(-n.z, 0, n.x).normalize(), size, size, i % 5 ? MU.white : MU.lamp);
  }
  const m = V(MOON.x, MOON.y, MOON.z);
  const n = eye.clone().sub(m).normalize();
  const look = new THREE.Matrix4().makeBasis(V(n.z, 0, -n.x).normalize(), new THREE.Vector3().crossVectors(n, V(n.z, 0, -n.x).normalize()), n);
  const disk = (x: number, y: number, z: number, rad: number, c: number): void => r.glow.prim('circle', x, y, z, rad, rad, 1, c, 0, look.clone().setPosition(m));
  disk(0, 0, 0, MOON.r, 0xfff0c4);
  disk(-11, 9, 1, 6, 0xf2dca0);
  disk(12, -6, 1, 8, 0xf2dca0);
  disk(4, 15, 1, 4, 0xf2dca0);
  const mesh = new THREE.Mesh(r.glow.batch.build(), mats.glow.clone());
  (mesh.material as THREE.MeshBasicMaterial).fog = false;
  mesh.name = 'musee:ciel';
  return mesh;
}
