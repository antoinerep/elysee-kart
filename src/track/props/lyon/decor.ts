/**
 * Lyon — composition du décor vivant, quartier par quartier : fronts bâtis de la Presqu'île, bouchons et traboules du
 * Vieux-Lyon, pentes habitées de Fourvière et leur funiculaire, immeubles de canuts au-dessus du tunnel, quais,
 * marché, guinguette, grande roue, passants. Rien n'est posé sur la piste ; tout est fusionné par matériau.
 */
import * as THREE from 'three';
import { mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { StreetKit, barge, bike, deckchair, tub } from '../berlin/street';
import { addPigeons } from '../common/crowd';
import type { XZ } from '../common/occupancy';
import { cullBeyond } from '../common/sectors';
import { treeRound } from '../common/trees';
import { ferrisWheel } from '../hambourg/street';
import { hardFootprint } from '../../hardShortcut';
import { ROUE } from './fete';
import { placeY } from '../hambourg/kit';
import { DirectBatch, PropKit, lowDome } from '../londres/kit';
import { awning, bench, flowerBed, ledge, narrowboat, stall } from '../londres/street';
import { table } from '../rome/street';
import { BOUCHON_SPOT } from './details';
import { BELLECOUR, LYON_HARD, LOW_QUAI_Y, PUDDLES, RHONE, SAONE, TRABOULE, TUNNEL, WATER_Y } from './layout';
import type { BridgeSpan } from './structures';
import type { Traboule } from './surfaces';
import type { HeightField } from './terrain';
import { CANUTS, COLLINE, GAUCHE, PRESQU, VIEUX, type TownStyle } from './town';
import { LyonVille, rect, type CrowdZone, type TreeKind, type TreeSpot } from './ville';
import type { Steps } from '../../../core/steps';

const PI = Math.PI;
const CLOTHS = [0xc8202f, 0xc8202f, 0x2f5fa0, 0xc8202f];
const BLOOMS = [0xd8343a, 0xe0489a, 0xf2c53d, 0xffffff];

export interface LyonDecor {
  ville: LyonVille;
  /** À verser dans le maillage des murs (couleurs de sommets, matériau `structure`). */
  statics: THREE.BufferGeometry;
  treeCount: number;
  lampCount: number;
  /** Centres des lanternes (halos de la nuit). */
  lampSpots: THREE.Vector3[];
}

/** Exemplaires d'un arbre fondus en une géométrie, légèrement teintés. */
function plant(geo: THREE.BufferGeometry, list: ReadonlyArray<TreeSpot>, out: DirectBatch): void {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = geo.getAttribute('position');
  const col = geo.getAttribute('color');
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const c = new THREE.Color();
  for (const [k, it] of list.entries()) {
    m.compose(new THREE.Vector3(it.x, it.y, it.z), q.setFromAxisAngle(up, it.yaw), new THREE.Vector3(it.s, it.s * (0.9 + ((k * 7) % 5) * 0.06), it.s));
    const g = 0.86 + ((k * 5) % 7) * 0.024;
    for (let i = 0; i + 2 < pos.count; i += 3) {
      for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(pos, i + j).applyMatrix4(m);
      out.tri(v[0], v[1], v[2], c.fromBufferAttribute(col, i).multiplyScalar(g));
    }
  }
}

function cypress(): THREE.BufferGeometry {
  const k = new PropKit();
  k.prim('cone4', 0, 0.5, 0, 0.2, 1, 0.2, 0x6a4a32);
  k.prim('cone8', 0, 4, 0, 1, 6.8, 1, 0x4f7a3c);
  return k.build();
}

export function* buildLyonDecor(track: BuiltTrack, hf: HeightField, trab: Traboule, bridges: ReadonlyArray<BridgeSpan>, glow: DirectBatch): Steps<LyonDecor> {
  const rand = mulberry32(1793);
  const batch = new DirectBatch();
  const k = new StreetKit(batch);
  const neon = new StreetKit(glow);
  yield;
  const ville = new LyonVille(track, hf, trab, k, rand);
  yield;
  const spline = track.spline;
  const W = track.wallHalfWidth;
  const L = track.length;
  const at = (s: number, lat: number): XZ => ville.at(s, lat);

  // =================================================================== Presqu'île
  // rue de départ, rive est : de l'Opéra à la rue commerçante
  ville.rowZ(-5, 46, 56, -1, PRESQU, { dress: true });
  ville.roadRow(1626, 1676, 1, 3, PRESQU);
  // nord de Bellecour : fond de place face au sud, puis front le long de la piste
  ville.rowZ(-43, -15, 24, 1, PRESQU, { dress: true });
  ville.rowX(-16, 13, -16, 1, PRESQU, { dress: true });
  // quai Saint-Antoine, entre la place et la Saône
  ville.roadRow(1498, 1585, 1, 1.6, { ...PRESQU, depth: 9.4, h: [12.5, 15.5] });
  // sud de la place et rue commerçante : un seul rang d'immeubles à double façade
  ville.roadRow(1585, 1626, 1, 2.2, { ...PRESQU, depth: 12.4 });
  ville.rowX(-52, 130, 90, 1, { ...PRESQU, depth: 11.5 }, { dress: true });
  ville.rowX(-52, 132, 120.5, -1, PRESQU, { dress: true });
  // quais
  ville.rowZ(-390, -185, 131, 1, PRESQU);
  ville.rowZ(-112, 88, 131, 1, PRESQU);
  ville.rowZ(122, 330, 131, 1, PRESQU);
  ville.rowZ(-330, -46, -50, -1, PRESQU);
  ville.rowZ(122, 330, -50, -1, PRESQU);

  // =================================================================== Vieux-Lyon
  const b = BOUCHON_SPOT;
  const terrasse = b.latOffset;
  ville.roadRow(846, b.s - b.halfAlong + 0.6, -1, terrasse, VIEUX);
  ville.roadRow(b.s + b.halfAlong - 0.6, 984, -1, terrasse, VIEUX);
  ville.roadRow(845, 866, 1, 3.4, VIEUX);
  ville.roadRow(958, 996, 1, 2.6, { ...VIEUX, depth: 8 });
  // dos de la traboule : une vraie rangée de maisons, plus un mur isolé
  {
    const Q = (u: number, v: number): XZ => [trab.a.x + trab.dir.x * u + trab.right.x * v, trab.a.z + trab.dir.z * u + trab.right.z * v];
    const v0 = trab.halfWidth + 1.1;
    const [A, B] = [Q(8, v0 + 8.5), Q(trab.len - 8, v0 + 8.5)];
    ville.lineRow(A, B, -1, { ...VIEUX, depth: 8.4 }, { dress: true });
    // côté piste : le mur de la traboule porte lui aussi des façades Renaissance
    const vo = -(trab.halfWidth + 0.72);
    const cells = ['saintGalerie', 'saintSafran', 'saintRose', 'saintOrange', 'saintSoie'];
    let u0 = 0;
    let u1 = trab.len;
    const inside = (u: number): boolean => spline.lateralOf(...Q(u, vo)) > W + 0.7;
    while (u0 < trab.len && !inside(u0)) u0 += 0.5;
    while (u1 > u0 && !inside(u1)) u1 -= 0.5;
    const n = Math.round((u1 - u0) / 7);
    for (let i = 0; i < n; i++) {
      const [a, e] = [u0 + ((u1 - u0) * i) / n, u0 + ((u1 - u0) * (i + 1)) / n];
      const [p, q] = [Q(e, vo), Q(a, vo)];
      const [yp, yq] = [trab.floorY(e) - 0.1, trab.floorY(a) - 0.1];
      ville.skin.quad([p[0], yp, p[1]], [q[0], yq, q[1]], [q[0], yq + 10.3, q[1]], [p[0], yp + 10.3, p[1]], cells[i % cells.length], 0xffffff, [0, 0, 1, 0.8]);
    }
  }
  ville.rowZ(50, 90, -88, 1, VIEUX, { dress: true });
  yield;
  ville.rowZ(120, 330, -88, 1, VIEUX);
  ville.rowZ(-330, -46, -88, 1, VIEUX);
  ville.rowZ(-14, 17, -110, -1, { ...VIEUX, depth: 8 }, { dress: true });
  ville.rowZ(-10, 17, -127, 1, { ...VIEUX, depth: 8 });
  ville.rowZ(-6, 40, -150, 1, { ...VIEUX, depth: 7.5, h: [10, 12] });

  // =================================================================== Fourvière habitée
  const funi = { x: -140, z0: -9, z1: -71 };
  ville.occ.markPolygon(rect(funi.x - 3, funi.z1 - 5, funi.x + 3, funi.z0 + 8));
  ville.solid.markPolygon(rect(funi.x - 3, funi.z1 - 5, funi.x + 3, funi.z0 + 8));
  // escaliers et soutènements, côté amont des lacets
  const climbs: ReadonlyArray<readonly [number, number, 1 | -1, number, ReadonlyArray<number>]> = [
    [998, 1050, 1, 2.6, [1026]],
    [1092, 1138, -1, 3, [1116]],
    [1168, 1224, 1, 2.6, [1198]],
    [1266, 1284, -1, 2.8, []],
    [1300, 1352, -1, 2.8, [1326]],
  ];
  for (const [s0, s1, side, h, gaps] of climbs) {
    ville.retaining(s0, s1, side, h, gaps);
    for (const g of gaps) ville.stairs(g, side, side > 0 ? 7.5 : g > 1300 ? 9 : 8);
  }
  const villas: TownStyle = { ...COLLINE, garden: 0.16 };
  const bas: TownStyle = { ...VIEUX, h: [8.5, 11], depth: 8.5 };
  ville.roadRow(1000, 1052, -1, 2.4, bas);
  ville.roadRow(1054, 1090, -1, 4.6, villas);
  ville.roadRow(1132, 1184, 1, 3, villas);
  ville.roadRow(1224, 1262, -1, 4, villas);
  ville.roadRow(1356, 1452, 1, 3, villas, { maxTop: 21 });
  ville.roadRow(1370, 1440, -1, 3.2, { ...bas, h: [7.5, 9] }, { maxTop: 17 });
  // rangées étagées : sous le sommet, autour du funiculaire, au nord et à l'ouest de la basilique
  ville.rowZ(-78, -8, funi.x - 4.5, 1, villas, {}, 0.6);
  ville.rowZ(-78, -4, funi.x + 5, -1, { ...villas, depth: 7.5 }, {}, 0.6);
  for (const [i, x] of [-262, -280, -299, -318].entries()) ville.rowZ(-210 + i * 8, 40, x, 1, { ...COLLINE, garden: 0.24 }, {}, 3);
  for (const [i, z] of [-176, -194, -212, -231, -250].entries()) ville.rowX(-300 + i * 6, -100, z, 1, { ...COLLINE, garden: 0.22 }, {}, 3);
  for (const x of [-107, -124, -142]) ville.rowZ(-172, -112, x, 1, COLLINE, {}, 2);
  for (const z of [36, 55, 74]) ville.rowX(-330, -196, z, -1, bas, {}, 2);

  // =================================================================== Croix-Rousse
  ville.landmark(40, -63, 0, 19, 10, 19, 'fresque');
  yield;
  for (const [i, z] of [-63, -82, -101, -121, -141, -161, -181, -201].entries()) {
    ville.rowX(-24, 30, z, 1, CANUTS, { dress: i < 2 }, 0);
    ville.rowX(i ? 30 : 50, 126, z, 1, CANUTS, { dress: i < 2 }, 0);
  }

  // =================================================================== Rive gauche du Rhône
  ville.roadRow(262, 336, -1, 3, GAUCHE);
  ville.roadRow(336, 520, -1, 3.4, GAUCHE);
  ville.roadRow(520, 574, -1, 3, GAUCHE);
  ville.rowZ(-390, -182, 184, -1, GAUCHE);
  ville.rowZ(126, 330, 184, -1, GAUCHE);
  yield* ville.fill(205);

  // =================================================================== Terrasses des bouchons
  const zoneOf = (x: number, z: number): CrowdZone => (x > 150 ? 'rhone' : x > -56 ? 'bellecour' : z < -2 || x < -178 ? 'colline' : 'saint');
  const diners = (m: THREE.Matrix4, x: number, z: number): void => {
    const e = new THREE.Vector3();
    for (const g of [-1, 1]) {
      if (rand() < 0.2) continue;
      e.set(x + g * 0.85, 0.1, z).applyMatrix4(m);
      ville.person(zoneOf(e.x, e.z), e.x, e.z, Math.atan2(m.elements[0] * -g, m.elements[2] * -g), 'idle', { scale: 0.86 }, e.y);
    }
  };
  for (const h of ville.maisons) {
    if (!h.front || h.x > -90 || h.z < 20) continue;
    const m = placeY(h.x + Math.sin(h.yaw) * (h.d / 2), h.y + 0.08, h.z + Math.cos(h.yaw) * (h.d / 2), h.yaw);
    if (ville.sAt(h.x, h.z) > 984 || ville.sAt(h.x, h.z) < 840) continue;
    if (h.cell.startsWith('bouchon') || h.cell === 'saintBrique') {
      for (const x of [-2.1, 1.9]) {
        table(k, m, x, 2.1, x < 0 ? [0xc8202f, 0x2f6b45, 0xf2c53d][Math.floor(rand() * 3)] : null, CLOTHS[Math.floor(rand() * 4)]);
        diners(m, x, 2.1);
      }
      k.box(0, 0, 1.3, 0.8, 1.15, 0.12, 0x26282c, 0, m);
      k.face(0, 0.3, 1.38, 0.55, 0.7, 0xe8e2d0, 0, m);
      // lanterne au-dessus de la porte
      ledge(k, m, -0.04, 0.04, 3.9, 3.96, 0, 0.9, 0x2c3034);
      neon.box(0, 3.4, 0.85, 0.34, 0.46, 0.34, 0xffd27a, 0, m);
    } else {
      tub(k, m, -w2(h.w), 0.8, BLOOMS[Math.floor(rand() * 4)]);
      if (rand() < 0.5) bike(k, new THREE.Matrix4().makeRotationY(PI / 2).setPosition(1.2, 0, 0.8).premultiply(m), BLOOMS[Math.floor(rand() * 3)]);
    }
  }
  function w2(w: number): number {
    return w / 2 - 0.9;
  }
  // enseigne du bouchon de bois rouge (details.ts)
  ville.sign(ville.frame(b.s, -(W + b.latOffset)), 0, 2.85, 0.3, 5.4, 0.62, 'ensPot');
  ville.walkers('saint', ville.kerb(850, b.s - 7, -(W + 2)), 16, 0.8);
  ville.walkers('saint', ville.kerb(b.s + 7, 978, -(W + 2)), 20, 0.8);
  ville.walkers('saint', [[-96, 22], [-90, 34], [-97, 46]], 12, 2.6);

  // =================================================================== Bellecour
  const B = BELLECOUR;
  for (const q of hardFootprint(LYON_HARD.points, LYON_HARD.halfWidth + 1.5)) ville.solid.markPolygon(q);
  ferrisWheel(k, placeY(ROUE.x, 0, ROUE.z, ROUE.yaw), neon, ROUE.r);
  ville.solid.markPolygon(rect(1, -12, 19, 1));
  // marché : deux rangs d'étals rayés, face à la piste sud et face à la statue
  for (let i = 0; i < 6; i++) {
    const x = B.x0 + 5 + i * 5.6;
    const m = ville.spot(x, 45, 0);
    stall(k, m, [0xc8443c, 0x2f7f5a, 0xe0a12e, 0x3f7fa8, 0xc0567a, 0x7a5a9c][i], rand);
    ville.solid.markPolygon(rect(x - 2.2, 43.8, x + 2.2, 46));
    ville.person('bellecour', x - 0.4, 43.4, 0, 'idle', { cloth: 0xf4f0e6 });
    for (let q = 0; q < 2; q++) ville.person('bellecour', x - 1 + q * 1.8 + rand() * 0.4, 47 + rand() * 0.6, PI + (rand() - 0.5), 'idle');
  }
  ville.sign(ville.spot(12, 46.4, 0), 0, 3.1, 0, 7, 1.1, 'ensMarche');
  k.box(12, 0, 46.3, 0.12, 3.2, 0.12, 0x4f3a2a);
  // théâtre de marionnettes : public d'enfants (castelet dans details.ts)
  {
    const gx = B.x1 - 3.1;
    const m = placeY(gx, 0, 33, PI / 2);
    ville.sign(m, 0, 4.05, 0.72, 5, 0.86, 'ensGuignol');
    for (let i = 0; i < 9; i++) ville.person('bellecour', gx - 1.6 - Math.floor(i / 5) * 1.1, 30.4 + (i % 5) * 1.25, PI / 2, i % 2 ? 'cheer' : 'idle', { scale: 0.68 });
    for (const [z, tone] of [[30.6, 0x2f5fa0], [35.4, 0x7a3f2a]] as const) {
      // deux marionnettes géantes de bois : bicorne noir, nœud rouge ; bonnet et nez fleuri
      const q = placeY(gx + 0.6, 0, z, PI / 2);
      k.prim('cone8', 0, 1.1, 0, 0.75, 2.2, 0.75, tone, 0, q);
      lowDome(k, 0, 2.45, 0, 0.5, 0.52, 0xf0c49a, q, true);
      k.box(0, 2.1, 0.42, 0.5, 0.2, 0.16, 0xd8202f, 0, q);
      k.box(0, 2.45, 0.5, 0.14, 0.14, 0.16, 0xe08a6a, 0, q);
      for (const g of [-0.17, 0.17]) k.box(g, 2.6, 0.46, 0.09, 0.12, 0.06, 0x1c1d22, 0, q);
      k.prim('cone4', 0, 3, 0, tone === 0x2f5fa0 ? 0.85 : 0.5, 0.5, 0.42, 0x23242a, 0, q);
    }
  }
  for (const [x, z] of [[-9, 11], [-9, 22], [15, 27], [17, 3], [-4, 33], [8, 36]] as const) {
    bench(k, ville.spot(x, z, x < 0 ? PI / 2 : -PI / 2));
    ville.person('bellecour', x + 1.4, z + 0.8, -PI / 2, 'idle');
  }
  for (const [x, z] of [[-11, 28], [17, 38], [-10, 16.5]] as const) flowerBed(k, ville.spot(x, z, 0.2), 4.6, 1.5, BLOOMS);
  for (let i = 0; i < 9; i++) bike(k, ville.spot(23.4, 22.6 + i * 0.75, PI / 2 + 0.15), [0xd8343a, 0xd8343a, 0xb8c0c8][i % 3]);
  addPigeons(batch, rand, 12, 0, 30, 9, 3);
  ville.walkers('bellecour', [[-12, 8], [-8, 30], [6, 40], [20, 28], [19, 4], [10, -8]], 44, 3.5);
  ville.fans('bellecour', 1640, 1704, -1, 16);
  ville.fans('bellecour', 1530, 1580, -1, 14);
  ville.fans('bellecour', 1592, 1630, -1, 12);
  for (const [s0, s1, lat] of [[2, 30, W + 1.7], [1640, 1700, W + 1.6], [640, 770, W + 1.4], [625, 775, -(W + 1.4)]] as const) ville.walkers('bellecour', ville.kerb(s0, s1, lat), Math.round((s1 - s0) / 9), 0.5);
  for (let z = -8; z < 44; z += 9) ville.tree('plane', B.x0 + 2, z, 0.8, 2);
  for (let x = -8; x < 24; x += 8) ville.tree('plane', x, 40.4, 0.78, 2);

  // =================================================================== Berges du Rhône
  const xe = RHONE.x + RHONE.halfWidth;
  for (let s = 292; s < 512; s += 10) for (const lat of [W + 5, W + 13, W + 20]) {
    const [x, z] = at(s + (lat > W + 15 ? 5 : 0), lat);
    if (x > xe + 2 && Math.abs(z + 36) > 5) ville.tree('plane', x, z, 0.92 + rand() * 0.25);
  }
  // guinguette : comptoir de bois, tables, guirlandes
  {
    const m = ville.spot(186, -78, PI / 2);
    k.box(0, 0, 0, 9, 3, 3.4, 0x2f6f8f, 0, m);
    k.face(0, 1.1, 1.72, 7.6, 1.4, 0x3a2b22, 0, m);
    ledge(k, m, -4.2, 4.2, 0.95, 1.12, 1.7, 2.3, 0xe2c49a, true);
    awning(k, m, -4.6, 4.6, 0x2f7fb0, 3.1);
    k.box(0, 3, 0, 9.6, 0.2, 4, 0xe8dcc0, 0, m);
    ville.sign(m, 0, 3.2, 1.9, 7.6, 1.25, 'ensGuinguette');
    ville.solid.markPolygon(rect(183.5, -83, 188.5, -73));
    for (let i = 0; i < 8; i++) {
      const [x, z] = [-5 + (i % 4) * 3.4, 4.6 + Math.floor(i / 4) * 3];
      table(k, m, x, z, i % 2 ? [0xf2c53d, 0xd8543a, 0x3f8fb0][i % 3] : null, [0xc8202f, 0x2f6f9f][i % 2]);
      diners(m, x, z);
    }
    for (const x of [-6.5, 6.5]) k.box(x, 0, 8.8, 0.14, 4.2, 0.14, 0x6f4630, 0, m);
    for (let i = 0; i <= 16; i++) {
      const u = i / 16;
      neon.box(-6.5 + 13 * u, 3.95 - Math.sin(u * PI) * 0.7, 8.8, 0.2, 0.24, 0.2, [0xffd86a, 0xff8a5a, 0x7ad8ff, 0xff9ad0][i % 4], 0, m);
    }
  }
  for (let i = 0; i < 7; i++) deckchair(k, ville.spot(180.5 + (i % 2) * 2.2, -8 + i * 3.1, -PI / 2), [0xd8543a, 0x2f7fb0, 0xf2c53d][i % 3]);
  for (let i = 0; i < 6; i++) bike(k, ville.spot(198.5, 34 + i * 0.8, PI / 2), BLOOMS[i % 3]);
  for (const z of [-104, -50, -22, 18, 52]) bench(k, ville.spot(197.8, z, -PI / 2));
  for (const z of [-116, -62, 6, 62]) flowerBed(k, ville.spot(192, z, PI / 2), 5, 1.6, BLOOMS);
  ville.walkers('rhone', [[194, -124], [194, -60], [193, 0], [194, 70]], 44, 6);
  ville.fans('rhone', 380, 440, 1, 18);
  ville.walkers('rhone', ville.kerb(300, 505, -(W + 1.9)), 26, 0.6);
  // péniches habitées et passerelle suspendue
  for (const [x, z, a, c, len] of [[xe - 8.4, -98, 0x7a2f2a, 0xe8c24a, 20], [xe - 8.4, 72, 0x26544a, 0xd8643a, 22], [RHONE.x - 9.6, -70, 0x2d4a6b, 0xf2e3c0, 21], [SAONE.x + 6, 66, 0x34374a, 0xc8443c, 18], [SAONE.x + 6, 4, 0x7a2f2a, 0xf2e3c0, 18], [SAONE.x - 5.8, -58, 0x26544a, 0xe8c24a, 18]] as const) barge(k, placeY(x, WATER_Y, z, 0), a, c, len, false);
  for (const [z, a, c] of [[84, 0x2f5fa0, 0xd8543a], [-6, 0x3f7a52, 0xf2c53d]] as const) narrowboat(k, placeY(SAONE.x - 6.2, WATER_Y, z, 0), a, c, 13);
  footbridge(k, RHONE.x - RHONE.halfWidth - 1, xe + 1, -36);
  // bas-ports : promeneurs au bord de l'eau
  for (let i = 0; i < 26; i++) {
    const river = i % 2 ? RHONE : SAONE;
    const side = i % 4 < 2 ? -1 : 1;
    const z = -110 + i * 8 + rand() * 4;
    const x = river.x + side * (river.halfWidth - 2.4);
    if (ville.dist(x, z) < W + 3) continue;
    ville.person(zoneOf(x, z), x, z, rand() < 0.5 ? 0 : PI, 'walk', { range: 3 }, LOW_QUAI_Y + 0.03);
  }
  for (const x of [SAONE.x - SAONE.halfWidth - 1.7, SAONE.x + SAONE.halfWidth + 1.7, RHONE.x - RHONE.halfWidth - 1.8])
    for (let z = -150; z <= 170; z += 11) if (Math.abs(z - 40) > 6 && Math.abs(z + 36) > 5 && !(x > -60 && x < 0 && z > -20 && z < 60)) ville.solid.at(x, z) || ville.tree('plane', x, z, 0.72 + rand() * 0.16, 3.5);

  // =================================================================== Fourvière : belvédère, jardins, funiculaire
  ville.fans('colline', 1276, 1352, 1, 24);
  ville.fans('colline', 1058, 1088, -1, 9);
  ville.fans('colline', 1136, 1182, 1, 12);
  ville.walkers('colline', [[-196, -114], [-184, -122], [-178, -150], [-150, -118]], 18, 2.5);
  for (let i = 0; i < 4; i++) bench(k, ville.spot(-172 + i * 5.4, -116.5, 0));
  gardens(ville, k, rand);
  ville.grove(-250, -205, -160, -110, 34, 3);
  ville.grove(-335, -230, -262, 30, 56, 2);
  ville.grove(-170, -90, -112, 6, 26, 2, 3);
  ville.grove(-236, -84, -186, -4, 26, 1, 1.9);
  yield;
  ville.grove(-300, -265, -110, -170, 40, 2);
  ville.grove(-20, -210, 130, -56, 30, 3);
  ville.grove(-250, 24, -186, 64, 14);
  yield;
  funicular(track, ville, k, hf, funi);

  // =================================================================== Réverbères
  const lampSpots: THREE.Vector3[] = [];
  const lampAt = (s: number, lat: number, onWall: boolean): void => {
    const [x, z] = at(s, lat);
    lamp(k, neon, x, spline.baseY(((s % L) + L) % L) + (onWall ? 0.9 : -0.05), z, lampSpots);
  };
  for (const br of bridges)
    for (let s = br.s0; s <= br.s1 + 0.1; s += (br.s1 - br.s0) / 3) for (const g of [-1, 1]) lampAt(s, g * (W + 0.25), true);
  for (let s = 290; s <= 505; s += 18) if (PUDDLES.every((p) => Math.abs(s - p.s) > 2)) lampAt(s, W + 2, false);
  for (let s = 8; s <= 40; s += 16) for (const g of [-1, 1]) lampAt(s, g * (W + 2), false);
  for (let s = 615; s <= 790; s += 22) lampAt(s, (Math.round(s / 22) % 2 === 0 ? 1 : -1) * (W + 1.2), false);
  for (let s = 1500; s <= 1700; s += 24) lampAt(s, W + 1, false);
  for (let s = TRABOULE.sB + 8; s < 1000; s += 20) lampAt(s, -(W + 1), false);
  for (let s = 852; s < TRABOULE.sB; s += 26) lampAt(s, -(W + 1), false);
  for (let s = 1010; s < 1440; s += 32) if (s < TUNNEL.s0 || Math.abs(s - 1292) > 14) lampAt(s, (s > 1090 && s < 1190) || s > 1270 ? W + 0.9 : -(W + 0.9), false);

  // =================================================================== Assemblage
  const town = ville.buildTown();
  track.decor.add(town);
  const kinds: Record<TreeKind, THREE.BufferGeometry> = {
    plane: treeRound({ light: 0x9cbf5c, mid: 0x7fa548, dark: 0x64893a, trunk: 0x9a8a6c }),
    round: treeRound({ light: 0x7fae54, mid: 0x648f42, dark: 0x4f7836 }),
    cypress: cypress(),
  };
  let treeCount = 0;
  for (const kind of Object.keys(kinds) as TreeKind[]) {
    plant(kinds[kind], ville.trees[kind], batch);
    kinds[kind].dispose();
    treeCount += ville.trees[kind].length;
  }
  yield;
  for (const [zone, x, z, far] of [['bellecour', 15, 45, 200], ['saint', -130, 70, 170], ['rhone', 198, -30, 230], ['colline', -190, -60, 210]] as const) {
    const c = ville.crowds[zone].build(`passants:${zone}`);
    track.decor.add(cullBeyond(c.mesh, x, z, far));
    track.addUpdater((_dt, time) => c.update(time));
  }
  return { ville, statics: k.build(), treeCount, lampCount: lampSpots.length, lampSpots };
}

/** Réverbère de fonte : le verre va dans le lot des lumières. */
function lamp(k: PropKit, neon: PropKit, x: number, y: number, z: number, spots: THREE.Vector3[]): void {
  k.prim('cone4', x, y + 1.9, z, 0.17, 3.8, 0.17, 0x2f3438);
  k.prim('cone4', x, y + 4.36, z, 0.42, 0.34, 0.42, 0x2f3438, PI / 4);
  k.box(x, y + 3.58, z, 0.3, 0.1, 0.3, 0x2f3438);
  neon.box(x, y + 3.7, z, 0.42, 0.5, 0.42, 0xffe3a6);
  spots.push(new THREE.Vector3(x, y + 3.95, z));
}

/** Passerelle suspendue sur le Rhône : deux portiques clairs, câbles, tablier fin. */
function footbridge(k: PropKit, x0: number, x1: number, z: number): void {
  const y = 2.1;
  const mid = (x0 + x1) / 2;
  k.box(mid, y - 0.4, z, x1 - x0, 0.4, 3, 0xe8dcc0);
  const T = [x0 + 9, x1 - 9] as const;
  for (const x of T) for (const g of [-1.6, 1.6]) k.box(x, WATER_Y - 0.4, z + g, 0.8, y + 9.4, 0.6, 0xc8502e);
  for (const x of T) for (const h of [y + 3.4, y + 6.2]) k.box(x, h, z, 0.6, 0.5, 3.6, 0xc8502e);
  for (const g of [-1.6, 1.6]) {
    ledge(k, placeY(mid, y, z + g, 0), -(x1 - x0) / 2, (x1 - x0) / 2, 0.9, 1, -0.05, 0.05, 0xc8502e, true);
    const P = (x: number, h: number): THREE.Vector3 => new THREE.Vector3(x, h, z + g);
    for (const [i, x] of T.entries()) k.beam(P(i ? x1 : x0, y), P(x, y + 6.6), 0.14, 0x8a3a24);
    let prev = P(T[0], y + 6.6);
    for (let i = 1; i <= 8; i++) {
      const u = i / 8;
      const q = P(T[0] + (T[1] - T[0]) * u, y + 1 + 5.6 * (2 * u - 1) ** 2);
      k.beam(prev, q, 0.14, 0x8a3a24);
      if (i < 8) k.beam(q, P(q.x, y), 0.06, 0x8a3a24);
      prev = q;
    }
  }
}

/** Jardins en terrasses entre les lacets : carrés potagers, treilles, cabanes, jardiniers. */
function gardens(ville: LyonVille, k: PropKit, rand: () => number): void {
  const W = 13;
  const beds: ReadonlyArray<readonly [number, number, 1 | -1]> = [[1003, 1048, 1], [1170, 1222, 1], [1096, 1140, 1], [1276, 1340, 1], [1306, 1350, -1], [1096, 1136, -1]];
  for (const [s0, s1, side] of beds)
    for (let s = s0; s < s1; s += 6.5) {
      const [x, z] = ville.at(s, side * (W + 4.4 + rand() * 0.8));
      if (ville.solid.at(x, z) || ville.dist(x, z) < W + 2.6) continue;
      const m = ville.frame(s, side * ville.dist(x, z));
      m.setPosition(x, ville.y(x, z) + 0.25, z);
      const kind = Math.floor(rand() * 4);
      if (kind === 0) {
        // vigne sur échalas
        for (const q of [-0.9, 0.5]) {
          ledge(k, m, -2.2, 2.2, 0.5, 1.4, q - 0.16, q + 0.16, 0x6f9a3c);
          for (const u of [-2, 0, 2]) ledge(k, m, u - 0.05, u + 0.05, -0.8, 1.6, q - 0.05, q + 0.05, 0x7a5236);
        }
      } else if (kind === 1) {
        ledge(k, m, -2.1, 2.1, -0.8, 0.22, -1.1, 1.1, 0x7a5236);
        for (let i = 0; i < 4; i++) for (const q of [-0.5, 0.5]) lowDome(k, -1.5 + i, 0.2, q, 0.36, 0.34, [0x7fae4a, 0xc8503a, 0x9ac05a, 0x8a5a9c][(i + (q > 0 ? 1 : 0)) % 4], m);
      } else if (kind === 2) {
        k.box(0, -0.8, 0, 2.6, 3, 2.2, [0xb5623e, 0x6f8f98, 0xd8a860][Math.floor(rand() * 3)], 0, m);
        k.gable(m, 0, 2.2, 0, 2.6, 0.9, 3, 0xb5502e, PI / 2);
        k.face(0, -0.1, 1.12, 0.8, 1.7, 0x5a3a28, 0, m);
        ville.reserveDisk(x, z, 1.7);
      } else flowerBed(k, m, 4.2, 1.6, BLOOMS);
      if (rand() < 0.4) {
        const e = new THREE.Vector3(2.7, 0, 0).applyMatrix4(m);
        ville.person('colline', e.x, e.z, rand() * 6, 'idle', { hair: 0xe8cf8a });
      }
    }
}

/** Funiculaire de Fourvière : voie en pente sur viaduc, deux gares, une voiture rouge et crème qui va et vient. */
function funicular(track: BuiltTrack, ville: LyonVille, k: PropKit, hf: HeightField, f: { x: number; z0: number; z1: number }): void {
  const n = 18;
  const pts: THREE.Vector3[] = [];
  // profil régulier, jamais sous le terrain
  let [a, b] = [hf.heightAt(f.x, f.z0) + 0.7, hf.heightAt(f.x, f.z1) + 0.7];
  let lift = 0;
  for (let i = 0; i <= n; i++) lift = Math.max(lift, hf.heightAt(f.x, f.z0 + ((f.z1 - f.z0) * i) / n) + 0.5 - (a + ((b - a) * i) / n));
  a += lift;
  b += lift;
  for (let i = 0; i <= n; i++) pts.push(new THREE.Vector3(f.x, a + ((b - a) * i) / n, f.z0 + ((f.z1 - f.z0) * i) / n));
  for (let i = 0; i < n; i++) {
    const [p, q] = [pts[i], pts[i + 1]];
    for (const g of [-1.6, 1.6]) {
      const P = (v: THREE.Vector3, y: number): THREE.Vector3 => new THREE.Vector3(v.x + g, y, v.z);
      k.quad(P(p, p.y - 6), P(q, q.y - 6), P(q, q.y), P(p, p.y), i % 2 ? 0xd3b888 : 0xc8ab78, new THREE.Vector3(g, 0, 0));
    }
    k.quad(new THREE.Vector3(p.x - 1.6, p.y, p.z), new THREE.Vector3(p.x + 1.6, p.y, p.z), new THREE.Vector3(q.x + 1.6, q.y, q.z), new THREE.Vector3(q.x - 1.6, q.y, q.z), i % 2 ? 0x8f8478 : 0x9a8f82, new THREE.Vector3(0, 1, 0));
    k.box(p.x, p.y, p.z, 2.3, 0.1, 0.35, 0x5a4636);
  }
  for (const g of [-0.7, 0.7]) k.beam(pts[0].clone().add(new THREE.Vector3(g, 0.14, 0)), pts[n].clone().add(new THREE.Vector3(g, 0.14, 0)), 0.12, 0xb8bec4);
  for (const [p, dz, yaw] of [[pts[0], 4.6, 0], [pts[n], -3.4, PI]] as const) {
    const m = placeY(p.x, p.y - 0.3, p.z + dz, yaw);
    k.box(0, -5, 0, 7.4, 9.2, 5, 0xf0dcb0, 0, m);
    k.gable(m, 0, 4.2, 0, 5.6, 1.8, 8, 0xb5502e, PI / 2);
    for (const x of [-2.5, 2.5]) k.face(x, 0.8, 2.53, 1.3, 2, 0x3a4650, 0, m);
    k.face(0, 0.2, 2.53, 1.8, 2.8, 0x7a2f2a, 0, m);
    ville.sign(m, 0, 3.15, 2.56, 5.6, 0.95, 'ensFuni');
    // guichet côté voie : arche sombre
    k.face(0, 0.2, -2.53, 3.2, 3.4, 0x2f2a26, PI, m);
  }
  const ck = new PropKit();
  ck.box(0, 0.25, 0, 2.3, 1.2, 6, 0xb8202a);
  ck.box(0, 1.45, 0, 2.3, 1, 6, 0x33414c);
  ck.box(0, 2.45, 0, 2.5, 0.3, 6.3, 0xf6e8c8);
  for (const g of [-1.16, 1.16]) for (let i = 0; i < 5; i++) ck.box(g, 1.45, -2.7 + i * 1.35, 0.04, 1, 0.24, 0xf6e8c8);
  for (const g of [-1, 1]) ck.box(0, 0.7, g * 3.02, 0.5, 0.3, 0.06, 0xffe08a);
  const car = new THREE.Mesh(ck.build(), track.materials.structure);
  car.name = 'lyon:funiculaire';
  const slope = Math.atan2(b - a, Math.abs(f.z1 - f.z0));
  car.rotation.x = slope;
  const [p0, p1] = [pts[1], pts[n - 1]];
  car.position.copy(p0);
  track.addUpdater((_dt, time) => {
    // montée 12 s, arrêt 3 s, descente 12 s, arrêt 3 s
    const c = time % 30;
    const u = c < 12 ? c / 12 : c < 15 ? 1 : c < 27 ? 1 - (c - 15) / 12 : 0;
    const e = u * u * (3 - 2 * u);
    car.position.set(p0.x, p0.y + (p1.y - p0.y) * e + 0.2, p0.z + (p1.z - p0.z) * e);
  });
  track.decor.add(cullBeyond(car, f.x, (f.z0 + f.z1) / 2, 170));
}
