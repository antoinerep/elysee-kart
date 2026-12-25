/**
 * Caventou : petite manifestation bon enfant devant l'école, sur le trottoir, derrière des barrières. Adultes seulement.
 * Deux camps qui plaisantent : ceux qui gardent l'école d'ici, ceux qui attendent la neuve ; le jeu ne tranche pas.
 * Silhouettes communes à la manifestation de Paris (manifFigures.ts), figées en qualité basse (ombres coupées).
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { FigureKit, randomLook, type FigureSpec, type ManifClock, type Pose } from '../paris/manifFigures';
import type { MuralId, Murals } from './fresque';
import { Face, PAL } from './kit';
import { Axis, STREET, type Town } from './town';

/** Repère de la manif : celui de l'école, reculé de 6 m pour laisser voir la suite de la rue Berthelot. */
export const MANIF_AXIS = new Axis(STREET.ecole.at(-6), STREET.ecole.at(151));
const A = MANIF_AXIS;
/** Ligne des barrières et bande du trottoir occupée (repère `MANIF_AXIS`). */
export const MANIF = { u0: 129, u1: 152, fence: 9.9, l0: 10.6, l1: 13.6 } as const;

/** Figurants : place, geste, carton tenu. Ceux d'ici au nord, les partisans du neuf au sud. */
const PEOPLE: ReadonlyArray<readonly [u: number, lat: number, pose: Pose, card?: number]> = [
  [130.4, 11, 'sign', 4],
  [132, 12.3, 'cheer'],
  [133.5, 11.1, 'sign', 5],
  [139, 11.6, 'snack'],
  [141.6, 12.5, 'sign', 2],
  [142.9, 11, 'banner'],
  [145, 11, 'banner'],
  [147.1, 11, 'banner'],
  [149.2, 11, 'banner'],
  [144, 12.7, 'sign', 0],
  [146.2, 12.7, 'sign', 1],
  [148.6, 12.7, 'sign', 3],
  [150.6, 11.4, 'beat'],
  [151.4, 12.8, 'fist'],
];
export const MANIF_COUNT = PEOPLE.length;

export function buildManif(t: Town, track: BuiltTrack, art: Murals, clock: ManifClock): void {
  const m = t.mass;
  const face = Math.atan2(A.d[1], -A.d[0]);
  const specs: FigureSpec[] = PEOPLE.map(([u, lat, pose, card], i) => {
    const [x, z] = A.at(u, lat);
    const yaw = face + (pose === 'banner' ? 0 : 0.35 * Math.sin(i * 2.4));
    const phase = (i * 0.37) % 1;
    const look = { ...randomLook(t.rand), scale: 0.96 + 0.08 * Math.abs(Math.sin(i * 1.7)) };
    if (card !== undefined) art.held(`carte${card}` as MuralId, x, z, yaw, 1.45, 2.62 + 0.12 * (i % 3), 1.5, 0.95, phase);
    return { pose, look, x, y: 0.02, z, yaw, phase };
  });
  const { mesh } = new FigureKit(clock).build('caventou:manif', specs);
  track.decor.add(mesh);

  // banderole tenue par quatre personnes, tournée vers la rue
  const f = Face.on(m, A.at(142.4, 10.42), A.at(149.7, 10.42), A.at(146, 0));
  art.wall('banderole', f.p(3.65, 1.02, 0.03), f.n, 7.4, 0.81);
  f.block(-0.05, 7.35, 0.6, 1.44, -0.02, 0.01, 0xd9cfb8, 'none', true);

  // barrières métalliques, d'un bout à l'autre
  const b = Face.on(m, A.at(MANIF.u0, MANIF.fence), A.at(MANIF.u1, MANIF.fence), A.at(140, 0));
  for (let k = 0; k < 10; k++) {
    const u = k * 2.3;
    for (const y of [0.18, 0.98]) b.block(u + 0.05, u + 2.25, y, y + 0.05, -0.03, 0.03, 0xaeb4b8, 'none', true);
    for (let j = 0; j <= 8; j++) b.bar(u + 0.05 + j * 0.27, 1, 0xaeb4b8, 0.2, 0.035);
    for (const e of [0.3, 1.95]) b.block(u + e, u + e + 0.07, 0, 0.2, -0.28, 0.28, 0x8f979c, 'none', true);
  }

  // table : thermos, gobelets, feuille à signer ; casserole posée
  const [tx, tz] = A.at(137, 11.4);
  t.box(tx, 0.76, tz, 0.8, 0.05, 2, A.yaw, PAL.white);
  for (const s of [-0.85, 0.85]) t.box(...on(137 + s, 11.4, 0.37), 0.6, 0.74, 0.06, A.yaw, PAL.grey);
  const n = new THREE.Vector3(Math.sin(face), 0, Math.cos(face));
  const c = new THREE.Vector3(...on(137, 10.96, 0.44));
  art.wall('signatures', c, n, 1.7, 0.6);
  for (const [du, col] of [[0.6, 0xc8313a], [0.85, 0x2f6db3]] as const) m.tube(new THREE.Vector3(...on(137 + du, 11.5, 0.78)), new THREE.Vector3(...on(137 + du, 11.5, 1.14)), 0.075, col, 7);
  for (let k = 0; k < 4; k++) m.tube(new THREE.Vector3(...on(136.9 + k * 0.17, 11.25, 0.78)), new THREE.Vector3(...on(136.9 + k * 0.17, 11.25, 0.88)), 0.035, 0xf1ede4, 5, 0.045);
  t.box(...on(136.4, 11.35, 0.8), 0.3, 0.02, 0.42, A.yaw, 0xfdf8ea);
  // casseroles des deux batteurs
  const pot = (u: number, lat: number, y: number): void => {
    m.tube(new THREE.Vector3(...on(u, lat, y)), new THREE.Vector3(...on(u, lat, y + 0.2)), 0.17, 0xb9bec2, 9);
    m.tube(new THREE.Vector3(...on(u, lat, y + 0.14)), new THREE.Vector3(...on(u + 0.42, lat, y + 0.16)), 0.025, 0x23262b, 4);
  };
  pot(150.5, 10.86, 0.98);
  pot(151.7, 12.1, 0.05);
  dog(t, 140.3, 11.1);
}

const on = (u: number, lat: number, y: number): [number, number, number] => {
  const [x, z] = A.at(u, lat);
  return [x, y, z];
};

/** Chien assis, foulard rouge. */
function dog(t: Town, u: number, lat: number): void {
  const m = t.mass;
  const P = (du: number, y: number, dl: number): THREE.Vector3 => new THREE.Vector3(...on(u + du, lat + dl, y));
  const C = 0xb98a56;
  m.tube(P(0, 0.12, 0.25), P(0, 0.52, -0.05), 0.17, C, 7, 0.13);
  for (const s of [-0.09, 0.09]) m.tube(P(s, 0, -0.12), P(s, 0.4, -0.06), 0.045, 0xf1e4cc, 5);
  m.tube(P(0, 0.5, -0.05), P(0, 0.58, -0.07), 0.15, 0xc8313a, 7);
  m.add(new THREE.IcosahedronGeometry(0.16, 1), new THREE.Matrix4().setPosition(...on(u, lat - 0.1, 0.72)), C);
  m.tube(P(0, 0.69, -0.2), P(0, 0.67, -0.36), 0.075, 0xf1e4cc, 6, 0.055);
  t.box(...on(u, lat - 0.47, 0.69), 0.05, 0.05, 0.05, A.yaw, 0x17181a);
  for (const s of [-0.12, 0.12]) t.box(...on(u + s, lat - 0.06, 0.78), 0.1, 0.2, 0.05, A.yaw, 0x7a5532);
  m.tube(P(0, 0.12, 0.35), P(0.1, 0.4, 0.55), 0.04, C, 4);
}
