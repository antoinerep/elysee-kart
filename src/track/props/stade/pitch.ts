/**
 * Le Grand Stade — le terrain : pelouse découpée autour de la rampe et de la demi-pelouse mobile, boîte à spectacles,
 * colline d'atterrissage en écharpes, cage de but, panneaux lumineux.
 */
import * as THREE from 'three';
import type { Steps } from '../../../core/steps';
import { flank, type Site } from './bowl';
import { C, CLUBS, frame, Part, person, ST, V } from './kit';
import { BOWL, GOAL, JUMP, LID, PIT_Y, PITCH, type Rect } from './layout';
import type { SignId, Signs } from './signs';

/** Tranchée de la rampe, dans la moitié sud. */
const TRENCH: Rect = { x0: -15.6, x1: 5.6, z0: 0, z1: 39 };
const MOW = 9.4;
const inside = (r: Rect, x: number, z: number): boolean => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;

/** Marquage au sol : segments [x0, z0, x1, z1]. Le terrain est deux fois trop grand, exprès. */
const HALF_Z = 0;
const LINES: ReadonlyArray<readonly [number, number, number, number]> = [
  [-60, -112, -60, 109], [62, -112, 62, 109], [-60, 109, 62, 109], [-60, HALF_Z, LID.x0, HALF_Z], [6.4, HALF_Z + 0.6, 62, HALF_Z + 0.6],
  [-22, 109, -22, 82], [24, 109, 24, 82], [-22, 82, 24, 82],
];

/** `concert` : reçoit la pelouse sans cage, sans bancs d'équipe et sans ballons, colline en touches de piano. */
export function* pitchSteps(site: Site, signs: Signs, concert?: (p: Part) => void): Steps<Part[]> {
  const p = new Part('pelouse');
  const xs = [BOWL.x0 - 1, PITCH.x0, -46, LID.x0, TRENCH.x0, TRENCH.x1, 24, 44, PITCH.x1, BOWL.x1 + 1];
  const zs = [...new Set([BOWL.z0 - 2, PITCH.z0, 0, TRENCH.z1, PITCH.z1, BOWL.z1 + 1, ...Array.from({ length: 24 }, (_, i) => PITCH.z0 + (i + 1) * MOW).filter((z) => z < PITCH.z1 - 2 && Math.abs(z) > 2 && Math.abs(z - TRENCH.z1) > 2)])].sort((a, b) => a - b);
  for (let i = 0; i + 1 < xs.length; i++)
    for (let j = 0; j + 1 < zs.length; j++) {
      const [x, z] = [(xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2];
      if (inside(LID, x, z) || inside(TRENCH, x, z)) continue;
      const grass = inside(PITCH, x, z);
      p.flat(xs[i], xs[i + 1], zs[j], zs[j + 1], -0.07, grass ? (Math.floor((z - PITCH.z0) / MOW) % 2 ? ST.grass : ST.grassDark) : 0x8f95b5);
    }
  for (const [x0, z0, x1, z1] of LINES) p.flat(Math.min(x0, x1) - 0.25, Math.max(x0, x1) + 0.25, Math.min(z0, z1) - 0.25, Math.max(z0, z1) + 0.25, -0.03, ST.line);
  for (let i = 0; i < 40; i++) {
    // rond central, interrompu par la tranchée et la demi-pelouse
    const q = (k: number, r: number): THREE.Vector3 => V(1 + r * Math.cos((k / 40) * Math.PI * 2), -0.03, r * Math.sin((k / 40) * Math.PI * 2));
    const m = q(i + 0.5, 24);
    if (m.z < 0.6 || inside({ ...TRENCH, z1: 60 }, m.x, m.z)) continue;
    p.shell.quad(q(i, 23.7), q(i + 1, 23.7), q(i + 1, 24.3), q(i, 24.3), V(m.x, 1, m.z), C(ST.line));
  }
  if (!concert) goal(p, GOAL[0], 0, GOAL[1], 0, 1);
  yield;
  trench(p, site);
  hill(p, site, concert !== undefined);
  yield;
  ledBoards(p, signs, site);
  if (concert) concert(p);
  else bench(p);
  yield;
  const pit = box(site, signs);
  yield;
  return [p, pit];
}

/** Cage de but : ouverture vers +Z local, 15 m sur 6, filet en croisillons. */
export function goal(p: Part, x: number, y: number, z: number, ry: number, s: number): void {
  const m = frame(x, y, z, ry, s);
  const at = (a: number, b: number, c: number): THREE.Vector3 => V(a, b, c).applyMatrix4(m);
  const [w, h, d] = [7.5, 6, 5];
  for (const k of [-1, 1]) {
    p.solid.beam(at(k * w, 0, 0), at(k * w, h, 0), 0.55 * s, ST.white, true);
    p.solid.beam(at(k * w, h, 0), at(k * w, h, -1.6), 0.3 * s, ST.white, true);
    p.solid.beam(at(k * w, h, -1.6), at(k * w, 0, -d), 0.3 * s, ST.white, true);
    for (let i = 1; i < 4; i++) p.solid.beam(at(k * w, h * (1 - i / 4), 0), at(k * w, h * (1 - i / 4), -1.6 - ((d - 1.6) * i) / 4), 0.09 * s, ST.steel);
  }
  p.solid.beam(at(-w, h, 0), at(w, h, 0), 0.55 * s, ST.white, true);
  p.solid.beam(at(-w, 0.1, -d), at(w, 0.1, -d), 0.25 * s, ST.white, true);
  for (let i = 0; i <= 12; i++) {
    const u = -w + (2 * w * i) / 12;
    p.solid.beam(at(u, h, -1.6), at(u, 0, -d), 0.09 * s, ST.steel);
    p.solid.beam(at(u, h, 0), at(u, h, -1.6), 0.09 * s, ST.steel);
  }
  for (let i = 1; i < 5; i++) p.solid.beam(at(-w, h * (1 - i / 5), -1.6 - ((d - 1.6) * i) / 5), at(w, h * (1 - i / 5), -1.6 - ((d - 1.6) * i) / 5), 0.09 * s, ST.steel);
}

/** Parois de la rampe qui plonge sous la pelouse, bordées de lumière. */
function trench(p: Part, site: Site): void {
  const n = 13;
  for (let i = 0; i < n; i++) {
    const [za, zb] = [(TRENCH.z1 * i) / n, (TRENCH.z1 * (i + 1)) / n];
    const [ya, yb] = [site.road(-5, za).y - 0.4, site.road(-5, zb).y - 0.4];
    for (const [x, to] of [[TRENCH.x0, -5], [TRENCH.x1, -5]] as const) {
      p.wall(x, za, x, zb, Math.min(ya, -0.1), -0.05, [to, (za + zb) / 2], i % 2 ? ST.violet : ST.orange, i % 2 ? ST.violet : ST.orange, Math.min(yb, -0.1), -0.05);
      p.flat(Math.min(x, x + Math.sign(x + 5) * 0.8), Math.max(x, x + Math.sign(x + 5) * 0.8), za, zb, 0.02, i % 2 ? ST.yellow : ST.black);
    }
  }
}

/** Colline d'atterrissage : flancs rayés comme deux écharpes, franges au pied. */
function hill(p: Part, site: Site, keys: boolean): void {
  const sp = site.spline;
  const probe = new THREE.Vector3();
  const s0 = sp.project(probe.set(-40, 0, -141)).t * sp.length;
  const s1 = sp.project(probe.set(-48, 0, JUMP.land + 2)).t * sp.length;
  const stripes = (i: number): readonly [number, number] => {
    const c = keys ? (i % 7 === 1 || i % 7 === 3 || i % 7 === 6 ? ST.black : ST.white) : CLUBS[Math.floor(i / 8) % 2][i % 2];
    return [c, c];
  };
  for (const lat of [-10.6, 10.6]) flank(p, site, s0, s1, lat, (_x, _z, y) => [-0.2, Math.max(-0.2, y + 0.05)], stripes, true, 2);
  for (const s of [-1, 1])
    for (let i = 0; i < 9; i++) p.solid.box(-48 + s * 11.6, -0.02, -100 + i * 5.5, 1.8, 0.35, 1.5, CLUBS[(i >> 2) % 2][i % 2]);
}

const ADS: readonly SignId[] = ['chaussettes', 'matelas', 'lacets', 'sifflets', 'bancs', 'plier', 'echarpes', 'toit', 'pantoufles', 'moustaches'];
/** Panneaux lumineux au bord du terrain, sauf devant les tunnels et la colline. */
function ledBoards(p: Part, signs: Signs, site: Site): void {
  let k = 0;
  const put = (x: number, z: number, ry: number): void => {
    if (Math.abs(site.road(x, z).lat) < 16.5) return;
    signs.add(ADS[k++ % ADS.length], x + Math.sin(ry) * 0.3, 1.7, z + Math.cos(ry) * 0.3, ry, 12.6);
    p.solid.box(x, 0, z, 13, 3.5, 0.5, ST.black, ry);
  };
  for (let z = -104; z < 110; z += 14) {
    put(BOWL.x0 + 1.6, z, Math.PI / 2);
    if (z > 2) put(BOWL.x1 - 1.6, z, -Math.PI / 2);
  }
  for (let x = -56; x < 62; x += 14) {
    put(x, BOWL.z0 + 1.6, 0);
    put(x, BOWL.z1 - 1.6, Math.PI);
  }
  // au bord de la piste, face aux karts
  signs.add('montante', -5, 2.9, 1.3, 0, 15);
  signs.add('boite', -5, 2.9, 0.6, Math.PI, 15);
  p.solid.box(-5, 1, 0.95, 22.4, 3.9, 0.5, ST.black);
  for (const x of [-16, 6]) p.solid.box(x, -0.1, 0.95, 0.7, 5.6, 0.7, ST.yellow);
}

/** Bancs de touche à bascule (l'un des deux a basculé) et ballons rangés. */
function bench(p: Part): void {
  for (const [z, tilt, club] of [[26, 0, 0], [58, 0.34, 1]] as const) {
    const m = new THREE.Matrix4().compose(V(60, tilt ? 1.6 : 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, -Math.PI / 2, 0, 'YXZ')), V(1.5, 1.5, 1.5));
    p.solid.box(0, 0.6, 0, 9, 0.35, 1.4, ST.wood, 0, m);
    p.solid.box(0, 0, 0, 0.7, 0.7, 1.2, ST.steelDark, 0, m);
    p.solid.box(0, 0.9, -0.8, 9, 2.6, 0.2, CLUBS[club][0], 0, m);
    p.solid.box(0, 3.4, -0.1, 9, 0.2, 1.8, CLUBS[club][1], 0, m);
    for (let i = 0; i < 4; i++) person(p.solid, m.clone().multiply(frame(-3.2 + i * 2.1, 0.4, 0.2, 0, 0.8)), { shirt: CLUBS[club][0], shirt2: CLUBS[club][1], pants: ST.white, skin: [0xf0c49a, 0x8a5a3a, 0xd9a37a][i % 3] });
  }
  for (let i = 0; i < 9; i++) ballAt(p, 52 + (i % 3) * 2.2, 0.9 + (i > 5 ? 1.4 : 0), 88 + (i % 2) * 2.2, 0.95);
}
function ballAt(p: Part, x: number, y: number, z: number, r: number): void {
  p.solid.prim('dome', x, y, z, r, r, r, ST.white);
  p.solid.prim('dome', x, y, z, r, r, r, ST.pink, 0, undefined, Math.PI);
}

/** La boîte à spectacles : piste de danse, scène au centre du demi-tour, public debout sur des gradins au fond. */
function box(site: Site, signs: Signs): Part {
  const p = new Part('boite', 'boite');
  const { x0, x1, z0, z1 } = LID;
  const y = PIT_Y - 0.12;
  const tiles = [0x7a3fd0, 0x2f7fd6, 0xd64a9c, 0x4a3aa8];
  const nx = 12;
  const nz = 14;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) p.flat(x0 + ((x1 - x0) * i) / nx, x0 + ((x1 - x0) * (i + 1)) / nx, z0 + ((z1 - z0) * j) / nz, z0 + ((z1 - z0) * (j + 1)) / nz, y, tiles[(i * 2 + j * 3) % 4]);
  // parois : bandeaux du club et colonnes de lumière
  const mid: readonly [number, number] = [20, -50];
  for (let i = 0; i < 12; i++) {
    const [za, zb] = [z0 + ((z1 - z0) * i) / 12, z0 + ((z1 - z0) * (i + 1)) / 12];
    p.wall(x0, za, x0, zb, y, 0, mid, i % 2 ? ST.violet : 0x6a3fc0, i % 2 ? ST.pink : ST.violet);
    p.glow.box(x0 + 0.4, y + 0.6, za, 0.5, 6, 0.7, [ST.mint, ST.pink, ST.cool][i % 3]);
    if (zb < -27) p.glow.box(x1 - 0.4, y + 0.6, za, 0.5, 6, 0.7, [ST.fry, ST.pink, ST.mint][i % 3]);
  }
  p.wall(x0, z0, x1, z0, y, 0, mid, ST.violetDark, ST.violet);
  p.wall(x0, z1, TRENCH.x0, z1, y, -0.05, mid, ST.tealDark, ST.teal);
  p.wall(TRENCH.x1, z1, x1, z1, y, -0.05, mid, ST.tealDark, ST.teal);
  for (let x = 12; x < x1; x += 9) p.glow.box(x, y + 0.6, z1 - 0.4, 0.7, 6, 0.5, [ST.cool, ST.pink, ST.fry][Math.round(x / 9) % 3]);
  // gradins du public (les gens : `fans.ts`)
  for (let k = 0; k < 4; k++) p.solid.box(20, y, -100.6 - k * 3.6 - 1.8, 84, 0.7 + k * 0.9, 3.6, k % 2 ? ST.tealDark : ST.violetDark);
  // scène ronde, sono géante
  p.solid.cyl(22, y, -55, 12.5, 1.6, ST.black);
  p.solid.cyl(22, y + 1.6, -55, 11.8, 0.25, ST.pink);
  for (const [x, z, ry] of [[14, -59, Math.PI], [30, -59, Math.PI], [13, -49, 0.5], [31, -49, -0.5]] as const) {
    const m = frame(x, y + 1.8, z, ry, 1);
    p.solid.box(0, 0, 0, 3.4, 4, 2.2, ST.black, 0, m);
    for (const [h, r] of [[1.2, 1.1], [3, 0.7]] as const) {
      p.solid.prim('cyl8', 0, h, 1.12, r, 0.2, r, ST.steel, 0, m, Math.PI / 2);
      p.solid.prim('cyl8', 0, h, 1.26, r * 0.55, 0.2, r * 0.55, ST.pink, 0, m, Math.PI / 2);
    }
  }
  signs.add('boite', 22, -3, -0.7, Math.PI, 18);
  signs.add('boite', -27.2, -3.4, -46, Math.PI / 2, 18);
  for (const [x, z, c] of [[-5, -8, ST.pink], [-5, -32, 0x4fd8ff], [0, -73, ST.fry], [22, -89, ST.pink], [45, -75, 0x4fd8ff], [49, -44, ST.mint], [64, -18, ST.fry]] as const) p.pool(x, site.road(x, z).y + 0.09, z, 9, c, 0.3);
  return p;
}

