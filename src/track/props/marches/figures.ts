/**
 * Les Marches du pouvoir — personnages inventés du palais : statues solennelles qui bâillent, huissiers en gants
 * blancs, pigeons, fauteuil vide. Repère local : pied en (0, 0, 0), regard vers +z.
 */
import type { Kit } from './kit';
import { PA } from './kit';

export type Pose = 'yawn' | 'stretch' | 'sleep' | 'watch' | 'usher' | 'usherYawn';
type P3 = readonly [number, number, number];

/** Personnage de 5 unités de haut. */
export function figure(k: Kit, pose: Pose): void {
  const usher = pose === 'usher' || pose === 'usherYawn';
  const body = usher ? PA.coat : PA.marble;
  const shade = usher ? 0x3c3f5a : PA.marbleShade;
  const skin = usher ? 0xe2a988 : PA.marble;
  const hand = usher ? PA.glove : PA.marble;
  if (usher) {
    for (const s of [-1, 1]) k.cyl(s * 0.38, 0, 0, 0.34, 2.1, PA.coat, 1.1, 6);
    k.cyl(0, 1.7, -0.1, 0.95, 0.9, body, 0.8);
  } else {
    // Drapé : cône et plis sombres.
    k.cyl(0, 0, 0, 1.15, 2.6, body, 0.62, 8);
    for (const a of [-0.6, 0, 0.6]) k.bar([Math.sin(a) * 1.12, 0.05, Math.cos(a) * 1.12], [Math.sin(a) * 0.72, 2.5, Math.cos(a) * 0.72], 0.09, shade, 1, 4);
  }
  k.cyl(0, 2.4, 0, 0.72, 1.35, body, 1.18, 8);
  k.ball(0, 3.7, 0, 0.95, 0.35, 0.62, body);
  if (usher) {
    // Plastron, nœud papillon, chaîne.
    k.puff(0, 3.1, 0.62, 0.55, 1.2, 0.3, PA.glove);
    for (const s of [-1, 1]) {
      k.box(s * 0.17, 3.66, 0.76, 0.28, 0.2, 0.12, PA.glove);
      k.bar([s * 0.72, 3.8, 0.45], [0, 2.7, 0.95], 0.08, PA.gold, 1, 4);
    }
    k.ball(0, 2.62, 0.95, 0.17, 0.17, 0.08, PA.gold);
  } else k.bar([-0.75, 3.75, 0.45], [0.7, 2.5, 0.75], 0.17, shade, 1, 5);

  const lean = pose === 'sleep' ? 0.45 : 0;
  const hx = lean * 0.7;
  const hy = 4.45 - lean * 0.2;
  k.ball(hx, hy, 0.05, 0.52, 0.62, 0.55, skin, true);
  // Cheveux ou perruque, nez, paupières closes.
  k.ball(hx * 1.1, hy + 0.2, -0.14, 0.56, 0.52, 0.52, usher ? 0x8d8a92 : shade, true);
  if (!usher) for (const s of [-1, 1]) for (const d of [0, 1]) k.ball(hx + s * 0.52, hy - 0.05 - d * 0.28, -0.05, 0.17, 0.16, 0.2, shade);
  k.box(hx, hy - 0.1, 0.58, 0.13, 0.26, 0.16, skin);
  for (const s of [-1, 1]) k.box(hx + s * 0.22, hy + 0.08, 0.56, 0.2, 0.05, 0.08, PA.mouth);
  const yawns = pose === 'yawn' || pose === 'stretch' || pose === 'usherYawn';
  k.ball(hx, hy - (yawns ? 0.34 : 0.3), 0.47, yawns ? 0.22 : 0.16, yawns ? 0.25 : 0.04, 0.12, PA.mouth, true);

  const arm = (s: number, elbow: P3, wrist: P3): void => {
    k.bar([s * 0.85, 3.7, 0], elbow, 0.24, body, 0.9);
    k.bar(elbow, wrist, 0.22, body, 0.8);
    k.ball(wrist[0], wrist[1], wrist[2], 0.25, 0.25, 0.25, hand);
  };
  const low = (s: number): void => arm(s, [s * 1.25, 2.8, 0.05], [s * 0.75, 2.25, 0.7]);
  if (pose === 'yawn' || pose === 'usherYawn') {
    arm(1, [1.45, 3.35, 0.65], [0.48, 4.0, 0.95]);
    low(-1);
  } else if (pose === 'stretch') for (const s of [-1, 1]) arm(s, [s * 1.65, 4.3, -0.1], [s * 1.35, 5.4, 0.05]);
  else if (pose === 'sleep') {
    arm(1, [1.2, 3.1, 0.75], [0.72, 3.95, 0.4]);
    arm(-1, [-1.0, 2.9, 0.5], [0.6, 3.0, 0.9]);
  } else if (pose === 'watch') {
    arm(1, [1.35, 3.0, 0.6], [0.35, 3.35, 1.05]);
    k.puff(0.42, 3.35, 1.26, 0.3, 0.3, 0.12, PA.gold);
    low(-1);
  } else {
    // « Après vous » : un bras ouvert, l'autre dans le dos.
    arm(-1, [-1.45, 3.2, 0.35], [-2.3, 3.55, 0.8]);
    arm(1, [1.2, 2.8, -0.2], [0.5, 2.5, -0.75]);
  }
}

/** Ombre plus marquée que sur les petites statues : il se lit de loin. */
const HAIR = 0x93a3c6;
/** Buste colossal qui bâille : 9 m de large, 15 m de haut. */
export function yawningBust(k: Kit): void {
  k.cyl(0, 0, 0, 3.6, 1.1, PA.stone, 0.92, 8);
  k.cyl(0, 1.1, 0, 2.1, 1.4, PA.stoneShade, 1, 8);
  k.ball(0, 4.1, -0.2, 4.1, 2.2, 2.3, PA.marble, true);
  k.bar([-3, 5, 1.0], [1.9, 2.4, 1.9], 0.55, PA.gold, 1, 6);
  k.cyl(0, 5.2, -0.1, 1.25, 1.8, HAIR, 0.95, 8);
  k.ball(0, 9.1, 0, 2.6, 3.1, 2.6, PA.marble, true);
  k.ball(0, 10.2, -0.7, 2.75, 2.5, 2.3, HAIR, true);
  for (const s of [-1, 1]) {
    for (const d of [0, 1, 2]) k.ball(s * 2.65, 9.7 - d * 1.15, -0.3, 0.75, 0.68, 0.95, HAIR);
    // Paupières lourdes et sourcils levés.
    k.puff(s * 1.02, 9.75, 2.25, 0.62, 0.42, 0.42, HAIR);
    k.box(s * 1.02, 9.42, 2.62, 1.1, 0.13, 0.16, PA.mouth);
    k.bar([s * 0.5, 10.9, 2.15], [s * 1.7, 10.65, 1.9], 0.18, HAIR, 1, 5);
  }
  k.ball(0, 9.0, 2.6, 0.42, 0.85, 0.55, PA.marble);
  // La bouche, grande ouverte ; la main arrive trop tard.
  k.puff(0, 7.35, 2.2, 1.05, 1.15, 0.5, PA.mouth);
  k.puff(0, 6.85, 2.45, 0.6, 0.42, 0.3, 0xd98a93);
  k.bar([3.6, 4.2, 0.6], [3.5, 5.6, 2.6], 0.85, PA.marble, 0.85);
  k.ball(2.55, 6.7, 3.0, 0.95, 0.7, 0.55, PA.marble);
  for (const d of [0, 1, 2]) k.bar([2.1, 6.35 + d * 0.42, 3.15], [1.15, 6.55 + d * 0.48, 3.2], 0.21, PA.marble, 0.9, 5);
  // Couronne de lauriers dorée, un peu de travers.
  for (let i = 0; i < 11; i++) {
    const a = ((i - 5) / 5) * 1.75;
    k.ball(Math.sin(a) * 2.62, 11.55 + 0.35 * Math.sin(a), Math.cos(a) * 2.2 - 0.3, 0.55, 0.36, 0.3, i % 2 ? PA.gold : PA.goldDark);
  }
}

/** Pigeon d'une unité de long, posé. */
export function pigeon(k: Kit, x: number, y: number, z: number, yaw = 0, s = 1): void {
  const [c, n] = [Math.cos(yaw), Math.sin(yaw)];
  const at = (a: number, b: number): readonly [number, number] => [x + (a * c + b * n) * s, z + (b * c - a * n) * s];
  const [bx, bz] = at(0, 0);
  const [hx, hz] = at(0, 0.36);
  const [tx, tz] = at(0, -0.5);
  const [qx, qz] = at(0, 0.58);
  k.ball(bx, y + 0.32 * s, bz, 0.27 * s, 0.27 * s, 0.4 * s, PA.pigeon);
  k.ball(hx, y + 0.68 * s, hz, 0.16 * s, 0.18 * s, 0.17 * s, PA.pigeonDark);
  k.box(tx, y + 0.24 * s, tz, 0.24 * s, 0.1 * s, 0.4 * s, PA.pigeonDark, yaw);
  k.box(qx, y + 0.62 * s, qz, 0.08 * s, 0.07 * s, 0.16 * s, PA.gold, yaw);
}

/** Fauteuil d'apparat vide : 10 de large, 15 de haut. */
export function armchair(k: Kit): void {
  for (const x of [-3.9, 3.9]) for (const z of [-3, 3]) k.cyl(x, 0, z, 0.45, 2, PA.goldDark, 1.5, 6);
  k.box(0, 2, 0, 9.6, 1.6, 7.6, PA.gold);
  k.box(0, 3.6, 0.3, 7.4, 1.5, 6.6, PA.velvet);
  // Dossier arrondi, capitonné.
  k.box(0, 3.6, -3.4, 9, 7, 1.3, PA.gold);
  k.puff(0, 10.6, -3.4, 4.5, 3.4, 0.65, PA.gold);
  k.box(0, 4.9, -2.65, 7.2, 5.6, 0.5, PA.velvet);
  k.puff(0, 10.5, -2.7, 3.6, 2.6, 0.45, PA.velvet);
  for (const [x, y] of [[-1.7, 7], [1.7, 7], [0, 8.6], [-1.7, 10.2], [1.7, 10.2]]) k.ball(x, y, -2.25, 0.28, 0.28, 0.2, PA.gold);
  for (const s of [-1, 1]) {
    k.box(s * 4.3, 5.1, 0.2, 1.3, 1.7, 6.4, PA.gold);
    k.box(s * 4.3, 6.8, 0.2, 1.6, 0.55, 6.8, PA.velvet);
    k.ball(s * 4.3, 6.6, 3.6, 0.95, 0.95, 0.6, PA.gold);
  }
  k.ball(0, 14.5, -3.4, 1, 1, 0.8, PA.gold);
}
