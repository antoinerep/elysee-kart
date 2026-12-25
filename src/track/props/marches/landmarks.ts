/**
 * Les Marches du pouvoir — repères de chaque étage de la montée, pour savoir où on en est, et leurs gags.
 *  - départ : portique, esplanades à buis, urne géante au premier virage ;
 *  - I (S du bas) : ascenseur en panne, bureau de vote perché ;
 *  - II : huissiers en gants blancs ; à l'épingle, le buste colossal qui bâille ;
 *  - III : statues solennelles et assoupies, échelle graduée « 12 %, 30 %, 51 % » ;
 *  - IV : allée de candélabres jusqu'au palais, lustres pendus aux nuages, fauteuil réservé ;
 *  - descente : « Sortie par ici ».
 * Tout est immobile, à 4 m au moins du bord, sur ses propres colonnes, et hors de l'intérieur des virages (caméra).
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { armchair, figure, pigeon, yawningBust, type Pose } from './figures';
import { Kit, PA } from './kit';
import { PALACE } from './palace';
import type { MarchesLayout, Spot } from './layout';
import type { Boards, MarchesText } from './texts';

/** Pose, x, y du pied, z, cap, échelle. */
type Actor = readonly [pose: Pose, x: number, y: number, z: number, yaw: number, s: number];

export interface Landmarks {
  /** Maillages instanciés : personnages, lustres, montgolfières. */
  meshes: THREE.InstancedMesh[];
}

export function buildLandmarks(k: Kit, boards: Boards, track: BuiltTrack, lay: MarchesLayout, floor: number): Landmarks {
  const spline = track.spline;
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const actors: Actor[] = [];
  /** Repère au bord de la route, tourné vers le pilote ; rend l'altitude de la route. */
  const beside = (s: number, lat: number, dy = 0): number => {
    spline.frameAt(s, p, t, r);
    k.place(p.x + r.x * lat, p.y + dy, p.z + r.z * lat, Math.atan2(-t.x, -t.z));
    return p.y;
  };
  /** Colonne montée des nuages : sommet à la hauteur 0 du repère. */
  const column = (y: number, rad: number, color: number = PA.stone): void => {
    k.cyl(0, floor - y, 0, rad, y - floor - 1.1, color, 0.86, 8);
    k.cyl(0, -1.6, 0, rad * 0.86, 1, PA.stoneShade, 1.5, 8);
    k.box(0, -0.6, 0, rad * 2.7, 0.6, rad * 2.7, PA.stone);
  };
  const actor = (pose: Pose, x: number, y: number, z: number, yaw: number, s: number, rad = 1.25 * s): void => {
    k.place(x, y, z, yaw);
    column(y, rad);
    actors.push([pose, x, y, z, yaw, s]);
  };
  const board = (x: number, y: number, z: number, w: number, id: MarchesText): void => {
    const h = boards.add(k.at, x, y, z + 0.32, w, id);
    k.box(x, y - h / 2 - 0.25, z, w + 0.5, h + 0.5, 0.35, PA.goldDark);
  };

  // ------------------------------------------------------------------ Départ
  beside(0, 0);
  for (const s of [-1, 1]) {
    k.box(s * 13.4, -1.5, 0, 2.6, 1.9, 2.6, PA.stoneShade);
    k.cyl(s * 13.4, 0.4, 0, 0.9, 8.2, PA.stone, 0.88, 10);
    k.box(s * 13.4, 8.6, 0, 2.6, 0.9, 2.6, PA.gold);
    k.box(s * 13.4, floor, 0, 3.4, -1.5 - floor, 3.4, PA.stoneShade);
    k.cyl(s * 13.4, 12.6, 0, 0.7, 1.1, PA.stoneShade, 1.5, 8);
    k.ball(s * 13.4, 14.5, 0, 1.2, 1.2, 1.2, PA.hedge);
  }
  k.box(0, 9.5, 0, 30, 3.1, 1.8, PA.stone);
  k.gable(0, 12.6, 0, 20, 2.9, 1.8, PA.stone);
  board(0, 11.05, 0.95, 21, 'title');
  // Un fauteuil au fronton : le but est annoncé dès le départ.
  const arch = k.at.clone();
  k.at.multiply(new THREE.Matrix4().makeScale(0.26, 0.26, 0.26).setPosition(0, 15.2, 0));
  armchair(k);
  k.at.copy(arch);
  // Esplanades posées sur le vide, sans prise pour les karts : elles restent derrière les murets.
  for (const [z, d, x0, x1] of [[202, 11, -112, 14], [238.6, 12, -112, 30]] as const) {
    const cx = (x0 + x1) / 2;
    k.place(cx, 0, z);
    k.box(0, -2.4, 0, x1 - x0, 2.1, d, PA.stone);
    k.box(0, floor, 0, x1 - x0 - 4, -2.4 - floor, d - 3, PA.stoneShade);
    const n = 11;
    for (let i = 0; i < n; i++) {
      const x = -((x1 - x0) / 2) + ((x1 - x0) * (i + 0.5)) / n;
      for (const s of [-1, 1]) k.pane(x, -11, (s * (d - 3)) / 2 + s * 0.12, 7, 8, PA.stoneDark, true);
      k.box(x, -0.3, 0, 2, 1.1, 2, PA.stoneShade);
      if (i % 2) {
        k.cyl(x, 0.8, 0, 1.15, 3.4, PA.hedge, 0.08, 7);
      } else for (const [y, q] of [[1.6, 1.1], [3, 0.8], [4, 0.5]] as const) k.ball(x, y, 0, q, q, q, PA.hedge);
    }
  }
  // Urne géante, face à la ligne droite.
  k.place(84, 0, 231, -Math.PI / 2 - 0.12);
  k.cyl(0, floor, 0, 7, -1.4 - floor, PA.stoneShade, 0.75, 10);
  k.box(0, -1.4, 0, 13, 1.4, 13, PA.stone);
  k.box(0, 0, 0, 9.6, 8.6, 9.6, 0xa9d3e6);
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(a * 4.8, 0, b * 4.8, 0.7, 9, 0.7, PA.roof);
  for (const y of [0, 8.4]) k.box(0, y, 0, 10.6, 0.8, 10.6, PA.roof);
  k.box(0, 9.2, 0, 6.4, 0.12, 1.2, PA.mouth);
  k.put(new THREE.BoxGeometry(1, 1, 1), 0, 11.4, 0, 5, 5.4, 0.35, PA.paper, 0, 0, 0.12);
  // Bulletins en tas, vus à travers la paroi.
  for (let i = 0; i < 9; i++) k.box(-3 + (i % 3) * 3, 1 + Math.floor(i / 3) * 1.1, 4.86, 2.5, 0.8, 0.12, i % 2 ? PA.paper : PA.stoneShade);
  pigeon(k, 3.6, 9.2, 1.5, 0.7, 2);

  // ------------------------------------------------------------------ Étages : plaque ronde à chiffre romain, à la sortie de chaque virage
  const floors: ReadonlyArray<readonly [Spot, 1 | -1, MarchesText]> = [
    [[66, 176], 1, 'I'],
    [[28, 24], 1, 'II'],
    [[-84, 0], -1, 'III'],
    [[48, -63], 1, 'IV'],
  ];
  for (const [spot, side, id] of floors) {
    const s = lay.sAt(spot);
    const y = beside(s, side * (lay.half(s) + 7), 0.6);
    column(y + 0.6, 0.9);
    k.put(new THREE.CylinderGeometry(1, 1, 1, 20), 0, 1.8, 0, 1.9, 0.45, 1.9, PA.gold, Math.PI / 2);
    // Dos en pierre : vu de l'autre bras, un disque doré ferait penser à un balancier.
    k.put(new THREE.CylinderGeometry(1, 1, 1, 20), 0, 1.8, -0.12, 1.95, 0.4, 1.95, PA.stoneShade, Math.PI / 2);
    k.put(new THREE.CylinderGeometry(1, 1, 1, 20), 0, 1.8, 0.12, 1.65, 0.45, 1.65, PA.paper, Math.PI / 2);
    boards.add(k.at, 0, 1.8, 0.45, 2.2, id);
  }

  // ------------------------------------------------------------------ I : ascenseur en panne, bureau de vote perché
  k.place(29, 0, 86, 0.45);
  for (const a of [-3, 3]) for (const b of [-3, 3]) k.box(a, floor, b, 0.55, 40 - floor, 0.55, PA.roof);
  for (let y = -8; y < 40; y += 6) {
    for (const b of [-3, 3]) {
      k.box(0, y, b, 6, 0.4, 0.4, PA.roof);
      k.box(b, y, 0, 0.4, 0.4, 6, PA.roof);
    }
    if (y > 14 || y < 4) k.bar([-3, y, 3], [3, y + 6, 3], 0.14, PA.roofDark, 1, 4);
  }
  k.box(0, 40, 0, 7.4, 1.2, 7.4, PA.gold);
  k.roof(0, 41.2, 0, 7.4, 3.6, 7.4, 0.15, PA.roof);
  k.bar([0, 40, 0], [0, 13, 0], 0.12, PA.mouth, 1, 4);
  // Cabine coincée de travers entre deux étages.
  k.put(new THREE.BoxGeometry(1, 1, 1), 0, 9.5, 0, 4.9, 6, 4.9, PA.velvet, 0, 0, 0.13);
  k.put(new THREE.BoxGeometry(1, 1, 1), 0.05, 9.3, 2.5, 3.5, 4.6, 0.1, PA.glow, 0, 0, 0.13);
  k.put(new THREE.BoxGeometry(1, 1, 1), 0.05, 9.3, 2.6, 0.25, 4.6, 0.1, PA.goldDark, 0, 0, 0.13);
  board(0, 17.4, 3.4, 10, 'lift');
  pigeon(k, 2.4, 19.2, 3.4, 0.4, 1.8);

  k.place(94, 12, 134, -0.75);
  column(12, 2.2);
  k.box(0, 0, 0, 13, 0.8, 9, PA.stoneShade);
  k.box(0, 0.8, -1.4, 11, 5.6, 5, PA.stone);
  k.roof(0, 6.4, -1, 13, 3.6, 7.6, 0.2, PA.roof);
  // Trois isoloirs, rideaux tirés ; sous l'un d'eux, des chaussures.
  for (const [i, c] of [[-1, 0x7d6bb0], [0, PA.velvet], [1, 0x7d6bb0]] as const) {
    k.box(i * 3.4, 1.7, 1.2, 2.9, 3.6, 0.25, c);
    for (const d of [-0.9, 0, 0.9]) k.box(i * 3.4 + d, 1.7, 1.36, 0.25, 3.6, 0.12, 0xd9cfe8);
  }
  for (const d of [-0.35, 0.35]) k.box(d, 0.8, 1.5, 0.45, 0.35, 0.9, PA.coat);
  board(0, 8.6, 3.2, 10.5, 'vote');
  // Échelle de corde, beaucoup trop courte.
  for (const x of [4.6, 6]) k.bar([x, 0, 4.4], [x, -11, 4.4], 0.1, PA.wood, 1, 4);
  for (let i = 0; i < 7; i++) k.box(5.3, -10.6 + i * 1.6, 4.4, 1.5, 0.18, 0.18, PA.wood);

  // ------------------------------------------------------------------ II : huissiers, puis le buste de l'épingle
  ([['usher', 14, 35.5], ['usher', -10, 35], ['usherYawn', -34, 34], ['usher', -54, 32.5]] as const).forEach(([pose, x, z]) => {
    actor(pose, x, spline.baseY(lay.sAt([x, 22])) + 0.7, z, 2.35, 0.85);
  });
  // Derrière les flèches du virage, hors du couloir du vol (x < −139).
  k.place(-133.5, 7, 17, Math.PI / 2, 1.7);
  k.cyl(0, (floor - 7) / 1.7, 0, 3, (7 - floor) / 1.7, PA.stoneShade, 0.95, 8);
  yawningBust(k);
  pigeon(k, 0.6, 12.5, -0.4, 0.5, 1.7);
  k.place(-122, 14, 38, 2.2);
  column(14, 1.1);
  board(0, 2.4, 0, 8.5, 'quiet');
  k.box(0, 0, 0, 0.6, 1.4, 0.4, PA.goldDark);

  // ------------------------------------------------------------------ III : statues, et l'échelle graduée au bout
  (['stretch', 'yawn', 'sleep', 'watch', 'yawn', 'stretch'] as const).forEach((pose, i) => {
    const x = -92 + i * 26;
    actor(pose, x, spline.baseY(lay.sAt([x, 0])) + 0.8, i === 1 || i === 2 ? -23 : -18.5, -0.75, 1.5, 1.7);
  });
  k.place(108, 0, -14, -Math.PI / 2);
  for (const s of [-1, 1]) k.bar([s * 3.2, floor, 4], [s * 2.6, 47, -5], 0.5, PA.wood, 1, 6);
  for (let i = 0; i < 21; i++) {
    const f = i / 21;
    k.bar([-3.1 + f * 0.5, floor + 3 + f * 58, 3.55 - f * 8.6], [3.1 - f * 0.5, floor + 3 + f * 58, 3.55 - f * 8.6], 0.28, PA.gold, 1, 5);
  }
  for (const [y, z, id] of [[19, 0.2, 'low'], [28, -1.2, 'mid'], [39, -2.8, 'high']] as const) board(0, y, z + 0.9, 6.4, id);
  pigeon(k, 2.6, 47, -5, 0.9, 2);

  // ------------------------------------------------------------------ IV : allée de candélabres, de plus en plus haute
  for (let i = 0; i < 9; i++) {
    const x = 34 - i * 19;
    const s = lay.sAt([x, -62]);
    if (lay.gaps.some((g) => s > g.foot - 6 && s < g.end + 4)) continue;
    const tall = 3.4 + i * 0.75;
    for (const sg of [-1, 1]) {
      if (sg < 0 && x < -100) continue; // intérieur du dernier virage : rien
      const y = beside(s, sg * (lay.half(s) + 5 + (i > 3 ? 4.6 : 0)));
      column(y, 0.85);
      k.cyl(0, 0, 0, 0.34, tall, PA.marble, 0.8, 6);
      k.box(0, tall, 0, 2.6, 0.24, 0.3, PA.gold);
      for (const d of [-1.2, 0, 1.2]) {
        k.cyl(d, tall + 0.2, 0, 0.17, d ? 0.7 : 1.2, PA.paper, 1, 5);
        k.cyl(d, tall + (d ? 0.9 : 1.4), 0, 0.26, 0.85, PA.glow, 0.1, 5);
      }
    }
  }
  // Marches du palais : fauteuil réservé, deux huissiers dont un n'en peut plus.
  k.place(PALACE.x, PALACE.y, PALACE.z, Math.PI / 2);
  const hall = k.at.clone();
  k.at.multiply(new THREE.Matrix4().makeScale(0.34, 0.34, 0.34).setPosition(0, 5.55, 3.4));
  armchair(k);
  k.at.copy(hall);
  board(0, 6.9, 7.1, 3.6, 'reserved');
  for (const [pose, d] of [['usher', -4.6], ['usherYawn', 4.6]] as const) actors.push([pose, PALACE.x + 6, PALACE.y + 5.55, PALACE.z + d, Math.PI / 2, 0.95]);
  // Entre la route et l'escalier, il manque une marche : c'est écrit.
  k.place(-163.5, 26, -80, Math.PI / 2 - 0.35);
  column(26, 1.2);
  k.box(0, 0, 0, 0.7, 5.6, 0.5, PA.goldDark);
  board(0, 7, 0, 11, 'step');
  pigeon(k, -3.5, 8.95, 0, 0.6, 1.8);

  // ------------------------------------------------------------------ Descente
  k.place(-171, 21, 62, Math.PI);
  column(21, 1.3);
  k.box(0, 0, 0, 0.8, 1.6, 0.5, PA.goldDark);
  board(0, 3.2, 0, 11, 'exit');
  actor('stretch', -170, 11, 112, 2.75, 1.7, 1.9);
  actor('watch', -129, 5, 150, -2.6, 1.7, 1.9);
  // Au bas de la descente, on vous rend au vestiaire : deux huissiers indiquent le dernier virage.
  actor('usherYawn', -169, 0.5, 212, 2.2, 1.25);
  actor('usher', -150, 0.5, 237, 2.75, 1.25);

  // ------------------------------------------------------------------ Instances
  const mat = track.materials.structure;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const instanced = (name: string, geo: THREE.BufferGeometry, list: ReadonlyArray<readonly [number, number, number, number, number]>): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([x, y, z, yaw, s], i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, yaw), new THREE.Vector3(s, s, s))));
    mesh.name = name;
    mesh.computeBoundingSphere();
    return mesh;
  };
  const meshes: THREE.InstancedMesh[] = [];
  for (const pose of new Set(actors.map((a) => a[0]))) {
    const f = new Kit();
    figure(f, pose);
    meshes.push(instanced(`marches:${pose.startsWith('usher') ? 'huissiers' : 'statues'}-${pose}`, f.batch.build(), actors.filter((a) => a[0] === pose).map(([, ...a]) => a)));
  }

  // Lustre pendu à son propre nuage. Immobile : ce qui se balance, ici, c'est un danger.
  const l = new Kit();
  for (const [x, y, z, a] of [[0, 12.6, 0, 3.6], [-3.6, 12.2, 0.6, 2.4], [3.4, 12.3, -0.5, 2.6], [0.6, 12.1, 2.2, 2.3]] as const) l.ball(x, y, z, a, a * 0.55, a * 0.8, 0xf3f8fd);
  l.bar([0, 12, 0], [0, 4.6, 0], 0.12, PA.goldDark, 1, 4);
  l.ball(0, 4.4, 0, 0.6, 0.8, 0.6, PA.gold);
  for (const [y, a, n] of [[1.6, 3.3, 8], [3.6, 1.9, 5]] as const) {
    for (let i = 0; i < n; i++) {
      const [c, d] = [Math.cos((i * 2 * Math.PI) / n) * a, Math.sin((i * 2 * Math.PI) / n) * a];
      const [e, f] = [Math.cos(((i + 1) * 2 * Math.PI) / n) * a, Math.sin(((i + 1) * 2 * Math.PI) / n) * a];
      l.bar([c, y, d], [e, y, f], 0.16, PA.gold, 1, 4);
      l.bar([0, y + 1.6, 0], [c, y, d], 0.09, PA.goldDark, 1, 4);
      l.cyl(c, y, d, 0.16, 0.7, PA.paper, 1, 4);
      l.cyl(c, y + 0.7, d, 0.24, 0.75, PA.glow, 0.1, 4);
    }
  }
  l.cyl(0, -0.6, 0, 0.05, 2.2, 0xd6e9f5, 14, 6);
  l.ball(0, -0.9, 0, 0.3, 0.45, 0.3, PA.gold);
  meshes.push(
    instanced('marches:lustres-details', l.batch.build(), [
      [40, 34, -39, 0, 1.1], [-8, 36, -42, 0.5, 1.2], [-56, 37, -39, 1, 1.35], [-88, 40, -36, 0.2, 1.4],
      [-40, 26, 74, 0.7, 1.6], [-92, 34, 92, 0.3, 1.7], [-64, 22, 140, 1.1, 1.5], [-20, 40, 118, 0.9, 1.5], [-205, 38, 60, 0.4, 1.8], [-106, 24, 176, 0.6, 1.5],
    ]),
  );

  // Montgolfières au loin, une chaise pour nacelle.
  const b = new Kit();
  b.ball(0, 9, 0, 5, 5.6, 5, 0xf2a38c, true);
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5;
    for (const [e, f] of [[-1.2, -0.4], [-0.4, 0.4], [0.4, 1.2]]) b.bar([5.1 * Math.cos(e) * Math.sin(a), 9 + 5.7 * Math.sin(e), 5.1 * Math.cos(e) * Math.cos(a)], [5.1 * Math.cos(f) * Math.sin(a), 9 + 5.7 * Math.sin(f), 5.1 * Math.cos(f) * Math.cos(a)], 0.4, PA.paper, 1, 4);
  }
  for (const x of [-0.9, 0.9]) for (const z of [-0.8, 0.8]) b.bar([x, 1.5, z], [x * 1.8, 4.6, z * 1.8], 0.07, PA.wood, 1, 3);
  b.box(0, 0, 0, 2, 0.9, 1.8, PA.velvet);
  b.box(0, 0.9, -0.75, 2, 1.7, 0.35, PA.gold);
  meshes.push(instanced('marches:ballons', b.batch.build(), [[-236, 62, 150, 2.2, 1.7], [170, 46, 60, -1.2, 1.6], [150, 70, -130, -0.8, 1.9], [-70, 66, -190, 0, 2]]));
  return { meshes };
}
