/**
 * Londres, variante « Couronnement » : une ville entière fête un roi de fantaisie, tout rond, à couronne trop grande.
 * Aucun personnage, blason ou chiffre réel. Tracé, sol et obstacles inchangés ; seules les trois théières géantes
 * (`couronnementTea.ts`) mouillent un bout de chaussée, à heure fixe du temps de course.
 *
 * Trois temps : `reserveCoronation` garde les terrains, `dressCoronation` verse le décor fixe dans les lots de la ville,
 * `installCoronation` ajoute ce qui bouge. Rien au-dessus de la chaussée à moins de `OVER_ROAD` mètres.
 */
import * as THREE from 'three';
import type { TrackEnvironment } from '../../../core/types';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import { mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { boatRoute, type BoatPose, type BoatRoute, type Waypoint } from '../common/boatRoute';
import type { CrowdUmbrellas } from '../common/crowd';
import { cullBeyond, splitIntoSectors } from '../common/sectors';
import { buildHambourgSky } from '../hambourg/sky';
import { FestaConfetti, releaseAt } from '../venise/carnavalFx';
import {
  COACH_SPEED, GOLD, RigKit, balconyGuest, balloons, cake, crown, dog, dogCoach, guard, horse, king, kingCoach, rigMaterial, type RigClock,
} from './couronnementFigures';
import { installTea, TEAPOTS, TEA_LATERAL, type TeaTime } from './couronnementTea';
import { CoronationSigns, type CoronationSign } from './couronnementTexts';
import { LON, PropKit, lowDome, placeY, type DirectBatch } from './kit';
import { LONDON } from './layout';
import { ledge } from './street';
import { LAND_Y, type CrowdZone, type LondonVille } from './ville';

const PI = Math.PI;
/** Hauteur libre (m) sous guirlandes, drapeaux et arches. */
export const OVER_ROAD = 8.4;

/** Grand beau temps « par décret royal ». */
export const CORONATION_ENVIRONMENT: TrackEnvironment = {
  skyColor: 0x8cc6ee,
  fogColor: 0xcfe4f1,
  fogNear: 240,
  fogFar: 1000,
  light: { sunColor: 0xfff0d2, sunIntensity: 2.45, hemiSky: 0xe2effa, hemiGround: 0x9a8674, hemiIntensity: 1.6 },
};
export const CORONATION_COLORS = [0xc8202c, 0xffffff, 0x2f5ec8, 0xffc928, 0xff86b8, 0x5fc8e8] as const;
export const CORONATION_HATS: CrowdUmbrellas = { share: 0.72, colors: [0xc8202c, 0xf8f4e8, 0x2f5ec8, 0xf4bb35, 0xf08ab8, 0x7a4fb0, 0x3fa878, 0xf0803a] };

/** Promenade du carrosse, sur le quai de la South Bank : aller près de la route (z nord-ouest → est), retour près du fleuve. */
export const COACH_WAY: ReadonlyArray<Waypoint> = [[100, -171, 5.4], [378, -171, 5.4], [378, -182, 5.4], [100, -182, 5.4]];
/** Demi-largeur (m) réservée au passage des attelages. */
export const COACH_HALF = 1.75;
/** Avance (s) du carrosse : il longe la route quand le peloton arrive au premier tour. */
const COACH_LEAD = 22;
const TEAMS = { horses: 4, gap: 2.9, first: 5.9 } as const;
const DOGS = 9;

/** Palais du balcon, au bout de Whitehall, tourné vers la ligne de départ. */
const PALACE = { x: -136, z: 14, w: 34, d: 12, h: 13 } as const;
/** Arches : point du tracé et panneau. */
const ARCHES: ReadonlyArray<readonly [number, CoronationSign]> = [[24, 'day'], [604, 'hurrah'], [1118, 'size'], [1493, 'jam'], [1722, 'sun']];
/** Panneaux de trottoir : point du tracé, côté, texte. */
const BOARDS: ReadonlyArray<readonly [number, 1 | -1, CoronationSign]> = [
  [44, 1, 'guards'], [112, 1, 'wave'], [36, -1, 'tea'], [476, -1, 'dogs'], [694, -1, 'tea'], [775, -1, 'dogs'], [1046, 1, 'queue'], [1168, 1, 'cake'], [1258, 1, 'hats'], [1420, 1, 'cake'], [1509, -1, 'tea'], [1652, 1, 'wave'],
];
/** Tables de thé : ville, x, z, côté. */
const TABLES: ReadonlyArray<readonly [CrowdZone, number, number, 1 | -1]> = [
  ...[34, 23, 0, -10, -20, -44, -54].map((x) => ['centre', x, -340, 1] as const),
  ...[20, -3, -14, -36, -46, -56].map((x) => ['centre', x, -340, -1] as const),
  ...[252, 240].map((x) => ['nord', x, -341, 1] as const),
];
/** Longueur d'une table (m). */
const TABLE = 7;

export interface CoronationDress {
  fixed: PropKit;
  palace: PropKit;
  signs: CoronationSigns;
  /** Hauteur libre mesurée sous chaque traversée. */
  overhead: Array<{ s: number; clear: number; kind: 'guirlande' | 'arche' }>;
  guards: THREE.Matrix4[];
  bunches: THREE.Matrix4[];
  tables: number;
  tea: TeaTime;
}

export interface CoronationInfo extends CoronationDress {
  confetti: FestaConfetti;
  routes: { horse: BoatRoute; coach: BoatRoute; period: number };
  coach: THREE.Mesh;
  dogCoach: THREE.Mesh;
  horses: THREE.InstancedMesh;
  dogs: THREE.InstancedMesh;
  clouds: THREE.Mesh;
  tick(time: number): void;
}

const under = (m: THREE.Matrix4, x: number, y: number, z: number, ry = 0, s = 1): THREE.Matrix4 =>
  m.clone().multiply(placeY(x, y, z, ry)).multiply(new THREE.Matrix4().makeScale(s, s, s));

/** Terrains interdits aux immeubles, arbres et passants. À appeler avant les rangées. */
export function reserveCoronation(ville: LondonVille): void {
  const box = (x0: number, z0: number, x1: number, z1: number): void => ville.reserve([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
  box(PALACE.x - PALACE.w / 2 - 1, PALACE.z - 5, PALACE.x + PALACE.w / 2 + 1, PALACE.z + PALACE.d + 1);
  const [a, b] = [COACH_WAY[0][1], COACH_WAY[2][1]];
  const [x0, x1] = [COACH_WAY[0][0], COACH_WAY[1][0]];
  box(x0, a - COACH_HALF, x1, a + COACH_HALF);
  box(x0, b - COACH_HALF, x1, b + COACH_HALF);
  box(x0 - COACH_HALF, b - COACH_HALF, x0 + 5, a + COACH_HALF);
  box(x1 - 5, b - COACH_HALF, x1 + COACH_HALF, a + COACH_HALF);
  for (const { s } of TEAPOTS) ville.block(...ville.at(s, Math.sign(TEA_LATERAL) * (ville.wallHalf + 2.2)), 2.4);
}

/** Petite théière ventrue des tables. */
function pot(k: PropKit, m: THREE.Matrix4, x: number, y: number, z: number, s: number, color: number): void {
  lowDome(k, x, y + 0.42 * s, z, 0.5 * s, 0.42 * s, color, m, true);
  k.box(x, y + 0.76 * s, z, 0.4 * s, 0.1 * s, 0.4 * s, GOLD, 0, m);
  k.box(x, y + 0.86 * s, z, 0.14 * s, 0.14 * s, 0.14 * s, 0xc8202c, 0, m);
  k.prim('box', x + 0.6 * s, y + 0.55 * s, z, 0.5 * s, 0.13 * s, 0.13 * s, color, 0, m, 0, 0.7);
  k.box(x - 0.6 * s, y + 0.22 * s, z, 0.1 * s, 0.45 * s, 0.1 * s, color, 0, m);
  k.box(x - 0.5 * s, y + 0.6 * s, z, 0.24 * s, 0.09 * s, 0.1 * s, color, 0, m);
}

/** Gâteau de table : trois étages et une cerise. */
function smallCake(k: PropKit, m: THREE.Matrix4, x: number, y: number, z: number, i: number): void {
  const tones = [0xf8b8c8, 0xfff4e2, 0xbfe0ee, 0xffe08a];
  for (let t = 0; t < 3; t++) k.cyl(x, y + t * 0.32, z, 0.62 - t * 0.18, 0.32, tones[(i + t) % 4], m, 6);
  lowDome(k, x, y + 1.06, z, 0.13, 0.13, 0xc8202c, m, true);
}

/** Longue table de rue : nappe rayée, théière géante, gâteaux, tasses, triangles de sandwich. Longueur selon x, +z vers la route. */
function teaTable(k: PropKit, m: THREE.Matrix4, i: number): void {
  const tone = [0xc8202c, 0x2f5ec8, 0xf08ab8, 0x3fa878][i % 4];
  ledge(k, m, -TABLE / 2, TABLE / 2, 0.86, 0.94, -0.58, 0.58, 0xfffaf0);
  const n = 7;
  for (let q = 0; q < n; q++) ledge(k, m, -TABLE / 2 + (q * TABLE) / n, -TABLE / 2 + ((q + 1) * TABLE) / n, 0.12, 0.86, -0.54, 0.54, q % 2 ? 0xfffaf0 : tone);
  pot(k, m, 0, 0.94, 0, 1.9, i % 2 ? 0xfaf8f0 : 0x7fc0e0);
  smallCake(k, m, -2.4, 0.94, 0, i);
  smallCake(k, m, 2.5, 0.94, 0, i + 1);
  for (const x of [-3.2, -1.5, 1.6, 3.3]) {
    ledge(k, m, x - 0.1, x + 0.1, 0.94, 1.11, 0.26, 0.46, 0xffffff);
    k.prim('cone4', x, 1.04, -0.3, 0.22, 0.24, 0.22, 0xf2dca0, 0.4, m);
  }
}

/** Décor fixe. Après le mobilier, avant les passants. */
export function dressCoronation(track: BuiltTrack, walls: PropKit, ground: DirectBatch, ville: LondonVille): CoronationDress {
  const sp = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const R = track.roadHalfWidth;
  const rand = mulberry32(1066);
  // décor propre à la fête, dessiné par quartiers proches
  const k = new PropKit();
  const wrap = (s: number): number => ((s % L) + L) % L;
  const sAt = (x: number, z: number): number => sp.project(_v.set(x, 0, z)).t * L;
  const near = (s: number, c: number, d: number): boolean => Math.abs(sp.wrapDelta(s - c)) < d;
  const [p, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const at = (s: number): void => void sp.frameAt(wrap(s), p, t, r);
  /** Point le plus haut de la chaussée en travers de `s` (dévers compris). */
  const high = (s: number): number => Math.max(sp.surfaceY(wrap(s), -R), sp.surfaceY(wrap(s), 0), sp.surfaceY(wrap(s), R));
  const signs = new CoronationSigns();
  const overhead: CoronationDress['overhead'] = [];
  const guards: THREE.Matrix4[] = [];
  const bunches: THREE.Matrix4[] = [];
  const UP = new THREE.Vector3(0, 1, 0);
  const pole = (x: number, z: number, h: number, i: number, rad = 0.16): void => {
    const m = placeY(x, LAND_Y, z, 0.4);
    for (let q = 0; q < 4; q++) ledge(k, m, -rad, rad, (q * h) / 4, ((q + 1) * h) / 4, -rad, rad, q % 2 ? LON.white : [0xc8202c, 0x23408f][i % 2]);
    k.prim('cone4', 0, h + rad * 2, 0, rad * 2, rad * 4, rad * 2, GOLD, 0, m);
  };

  // --- Arches à grande couronne, une bannière, deux bouquets de ballons
  for (const [i, [s, id]] of ARCHES.entries()) {
    at(s);
    const y0 = high(s);
    const m = placeY(p.x, y0, p.z, Math.atan2(-t.x, -t.z)); // +z vers les karts qui arrivent
    const X = W + 0.85;
    for (const g of [-1, 1]) {
      _v.set(g * X, 0, 0).applyMatrix4(m);
      pole(_v.x, _v.z, 12.4 + y0, i, 0.3);
      ville.block(_v.x, _v.z, 0.8);
      crown(k, under(m, g * X, 12.6, 0, 0, 0.62));
      bunches.push(under(m, g * (X + 1.3), LAND_Y - y0, 0.4, rand() * 6, 1.15));
      // tentures
      const F = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
      for (const z of [0.1, -0.1]) {
        const n = new THREE.Vector3(0, 0, z).transformDirection(m);
        k.batch.tri(F(g * (X - 0.2), 12.2, z), F(g * 7.2, 12.2, z), F(g * (X - 0.2), 6.6, z), new THREE.Color(i % 2 ? 0x23408f : 0xc8202c), n);
        k.batch.tri(F(g * (X - 0.2), 12.2, z * 1.3), F(g * 10.4, 12.2, z * 1.3), F(g * (X - 0.2), 8.4, z * 1.3), new THREE.Color(GOLD), n);
      }
    }
    k.box(0, 12.2, 0, 2 * X, 0.3, 0.3, GOLD, 0, m);
    signs.add(under(m, 0, 10.45, 0.12), 13.6, 3.4, id, true);
    crown(k, under(m, 0, 12.6, 0, 0, i ? 1.9 : 2.7));
    overhead.push({ s, clear: 8.75, kind: 'arche' });
    // tapis de confettis
    for (let q = 0; q < 150; q++) {
      const [ds, lat] = [(rand() - 0.5) * 34, (rand() - 0.5) * 2 * (W - 0.6)];
      at(s + ds);
      const y = sp.surfaceY(wrap(s + ds), lat) + 0.03;
      const a = rand() * 6.3;
      const [dx, dz] = [Math.cos(a) * 0.13, Math.sin(a) * 0.13];
      const [x, z] = [p.x + r.x * lat, p.z + r.z * lat];
      ground.quad(new THREE.Vector3(x - dx, y, z - dz), new THREE.Vector3(x - dz, y, z + dx), new THREE.Vector3(x + dx, y, z + dz), new THREE.Vector3(x + dz, y, z - dx), new THREE.Color(CORONATION_COLORS[q % 6]), UP);
    }
  }

  // --- Guirlandes : fanions, et une sur deux porte trois grands drapeaux
  const bridges: ReadonlyArray<readonly [number, number]> = [[sAt(-72, 0), sAt(-4, 0)], [sAt(440, -192), sAt(440, -272)]];
  const cols = [0xc8202c, 0xf8f5ec, 0x23408f, GOLD].map((c) => new THREE.Color(c));
  let g = 0;
  for (let s = 6; s < L - 8; s += 23) {
    if (ARCHES.some(([q]) => near(s, q, 9)) || TEAPOTS.some((q) => near(s, q.s, 5)) || bridges.some(([a, b]) => s > a - 4 && s < b + 4)) continue;
    const y = high(s) + 11.4;
    const ends = ([-1, 1] as const).map((side) => {
      const house = [4.8, 5.4, 6].some((d) => ville.isSolid(...ville.at(s, side * (W + d))));
      const [x, z] = ville.at(s, side * (W + (house ? 4.4 : 0.9)));
      if (!house) {
        pole(x, z, y + 0.3, g);
        ville.block(x, z, 0.7);
      }
      return new THREE.Vector3(x, y, z);
    });
    const len = ends[0].distanceTo(ends[1]);
    const dir = ends[1].clone().sub(ends[0]).normalize();
    const point = (f: number): THREE.Vector3 => ends[0].clone().lerp(ends[1], f).setY(y - Math.sin(f * PI) * 1.1);
    const n = new THREE.Vector3(-dir.z, 0, dir.x);
    const flags = g % 2 === 0;
    const N = 22;
    for (let q = 0; q < N; q++) {
      const f = (q + 0.5) / N;
      if (flags && [0.29, 0.5, 0.71].some((c) => Math.abs(f - c) * len < 1.7)) continue;
      const c = point(f);
      for (const sg of [1, -1])
        k.batch.tri(c.clone().addScaledVector(dir, -0.52), c.clone().addScaledVector(dir, 0.52), c.clone().setY(c.y - 1.05), cols[q % 4], n.clone().multiplyScalar(sg));
    }
    if (flags)
      for (const f of [0.29, 0.5, 0.71]) {
        const c = point(f);
        signs.add(placeY(c.x, c.y - 0.75, c.z, Math.atan2(n.x, n.z)), 3, 1.5, 'jack', true);
      }
    overhead.push({ s, clear: 11.4 - 1.1 - (flags ? 1.5 : 1.05), kind: 'guirlande' });
    g++;
  }
  // drapeaux le long du pont de Westminster
  for (let s = bridges[0][0] + 6; s < bridges[0][1]; s += 11)
    for (const side of [-1, 1] as const) {
      const [x, z] = ville.at(s, side * (W + 1.8));
      k.cyl(x, 0.9, z, 0.09, 6, LON.white, undefined, 6);
      at(s);
      signs.add(placeY(x + r.x * side * 1.2, 5.9, z + r.z * side * 1.2, Math.atan2(t.x, t.z)), 2.4, 1.2, 'jack', true);
    }

  // --- Panneaux de trottoir
  for (const [s, side, id] of BOARDS) {
    const [x, z] = ville.at(s, side * (W + 2.75));
    at(s);
    const m = placeY(x, LAND_Y, z, Math.atan2(-t.x - r.x * side * 0.45, -t.z - r.z * side * 0.45));
    for (const u of [-1.5, 1.5]) k.box(u, 0, -0.08, 0.13, 3.3, 0.13, LON.white, 0, m);
    k.box(0, 2.1, -0.06, 4, 1.02, 0.1, GOLD, 0, m);
    signs.add(under(m, 0, 2.61, 0.02), 3.8, 0.95, id);
    k.cyl(0, 3.12, -0.05, 0.26, 0.2, GOLD, m, 6);
    ville.block(x, z, 1.9);
  }

  // --- Tables de thé, convives derrière
  let tables = 0;
  const table = (zone: CrowdZone, s: number, side: 1 | -1): void => {
    if (BOARDS.some(([q, sd]) => sd === side && near(s, q, 6)) || TEAPOTS.some((q) => side < 0 && near(s, q.s, 6.6)) || ARCHES.some(([q]) => near(s, q, 5))) return;
    const lat = side * (W + 1.95);
    if ([-3, 0, 3].some((d) => ville.isSolid(...ville.at(s + d, lat)))) return;
    teaTable(k, ville.frame(s, lat), tables++);
    if (tables % 3 === 0) bunches.push(ville.frame(s + TABLE / 2 + 0.5, lat, rand()));
    for (let i = 0; i < 5; i++) {
      const [x, z] = ville.at(s - 2.8 + i * 1.4, side * (W + 3.15));
      const to = ville.at(s - 2.8 + i * 1.4, 0);
      ville.person(zone, x, z, Math.atan2(to[0] - x, to[1] - z), i % 2 ? 'cheer' : 'idle');
    }
    ville.block(...ville.at(s, lat), 1);
  };
  for (const [zone, x, z, side] of TABLES) table(zone, sAt(x, z), side);
  for (let s = sAt(226, -342); s < sAt(66, -342); s += 14) table('nord', s, 1);

  // --- Haie de gardes : de part et d'autre du départ, au pied du palais, sur le quai
  const hedge = (s0: number, s1: number, side: 1 | -1, step: number): void => {
    for (let s = s0; s < s1; s += step) {
      const [x, z] = ville.at(s, side * (W + 1.05));
      if (ville.isSolid(x, z) || BOARDS.some(([q, sd]) => sd === side && near(s, q, 3)) || STARS.some(([q, sd]) => sd === side && near(s, q, 1.4))) continue;
      guards.push(ville.frame(s, side * (W + 1.05)).multiply(new THREE.Matrix4().makeScale(1.3, 1.3, 1.3)));
      ville.block(x, z, 0.3);
    }
  };
  for (const side of [-1, 1] as const) {
    hedge(L - 40, L + 62, side, 3.6);
    hedge(sAt(334, -150), sAt(372, -150), side, 4.2);
  }

  // --- Palais du balcon : visible de tout Whitehall
  const palace = new PropKit();
  {
    const k = palace;
    const { w, d, h } = PALACE;
    const m = placeY(PALACE.x, LAND_Y, PALACE.z, PI);
    const STONE = 0xf3e8cf;
    k.box(0, 0, -d / 2, w, h, d, STONE, 0, m);
    k.box(0, 0, 0.1, w + 0.6, 1, 0.6, 0xd8cbb0, 0, m);
    k.box(0, h - 0.6, -d / 2, w + 1, 0.7, d + 1, 0xfffaf0, 0, m);
    k.box(0, h, -d / 2, w - 2, 1.4, d - 2, 0x7f97a3, 0, m);
    for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 3.7;
      const mid = Math.abs(i - 4) < 2;
      k.box(x, 1.3, 0.02, 1.7, 3.2, 0.12, LON.window, 0, m);
      k.box(x, 6.5, 0.02, 1.8, 4, 0.12, mid ? 0x5a1a24 : LON.window, 0, m);
      k.box(x, 10.6, 0.1, 2.2, 0.3, 0.3, GOLD, 0, m);
      if (i < 8) k.cyl(x + 1.85, 5.2, 0.25, 0.32, h - 5.8, 0xfffaf0, m, 8);
    }
    // fronton : blason inventé
    const F = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
    const face = new THREE.Vector3(0, 0, 1).transformDirection(m);
    k.batch.tri(F(-9, h, 0.7), F(9, h, 0.7), F(0, h + 4.6, 0.7), new THREE.Color(0xfffaf0), face);
    k.batch.tri(F(-9, h, 0.68), F(9, h, 0.68), F(0, h + 4.6, 0.68), new THREE.Color(0xd8cbb0), face.clone().negate());
    signs.add(under(m, 0, h + 1.5, 0.78), 2.5, 2.5, 'arms');
    // balcon et tapisserie
    k.box(0, 5.3, 1.5, 17, 0.45, 3, 0xfffaf0, 0, m);
    for (const x of [-7, -2.4, 2.4, 7]) k.prim('cone4', x, 4.4, 1.1, 0.8, 1.8, 1.4, 0xe2d4b6, 0, m, PI);
    k.box(0, 6.6, 2.85, 17, 0.2, 0.3, 0xfffaf0, 0, m);
    k.box(0, 4.7, 2.9, 16.4, 1.95, 0.12, 0xc8202c, 0, m);
    k.box(0, 4.55, 2.92, 16.6, 0.22, 0.16, GOLD, 0, m);
    signs.add(under(m, 0, 5.75, 3), 1.7, 1.7, 'arms');
    for (const x of [-5, 5]) signs.add(under(m, x, 5.75, 3), 5.4, 1.35, 'hurrah');
    for (const x of [-14.5, 14.5]) {
      signs.add(under(m, x, 8.4, 0.6), 4.8, 2.4, 'jack');
      k.cyl(x, h + 1, -2, 0.12, 6, LON.white, m, 6);
      signs.add(under(m, x + 1.7, h + 6, -2), 3.2, 1.6, 'jack', true);
    }
    for (const x of [-12, -8.6, 8.6, 12]) guard(k, under(m, x, 0, 1.6, 0, 1.5));
  }

  // --- Gâteau géant du square géorgien
  {
    const [x, z] = LONDON.square;
    cake(k, placeY(x, LAND_Y, z, 0.2).multiply(new THREE.Matrix4().makeScale(3.8, 6.4, 3.8)), 5);
    ville.path([[x - 28, z - 2], [x - 4, z], [x + 4, z], [x + 28, z - 2]], 1.2);
  }

  // --- Ballons le long du parcours
  for (let s = 70; s < L; s += 58) {
    if (bridges.some(([a, b]) => s > a - 4 && s < b + 4)) continue;
    const side = Math.floor(s / 58) % 2 ? 1 : -1;
    const [x, z] = ville.at(s, side * (W + 1.5));
    if (!ville.isSolid(x, z)) bunches.push(ville.frame(s, side * (W + 1.5), rand() * 6));
  }

  const tea = installTea(track, walls, ground);
  return { fixed: k, palace, signs, overhead, guards, bunches, tables, tea };
}

const _v = new THREE.Vector3();
/** Gardes comiques : point du tracé, côté, numéro. */
const STARS: ReadonlyArray<readonly [number, 1 | -1, 'yawn' | 'hat']> = [[14.5, 1, 'yawn'], [11.5, -1, 'hat'], [59, -1, 'yawn'], [51, 1, 'hat'], [788, -1, 'yawn'], [782, 1, 'hat'], [1545, -1, 'hat'], [1628, 1, 'yawn']];

/** Ce qui bouge, puis branchement sur le temps de course. */
export function installCoronation(track: BuiltTrack, ville: LondonVille, dress: CoronationDress): CoronationInfo {
  const W = track.wallHalfWidth;
  const L = track.length;
  const sp = track.spline;
  const clock: RigClock = { uT: { value: 0 }, uCalm: { value: 1 } };
  // un matériau par sorte de maillage : le jeu clonerait un matériau mixte (`splitSharedMaterials`) et perdrait les gestes
  const rig = rigMaterial(clock, false);
  const rigs = rigMaterial(clock, true);
  const add = <M extends THREE.Mesh>(m: M, name: string, shadow = true): M => {
    m.name = `londres:couronnement:${name}`;
    m.castShadow = shadow;
    m.userData.bankAware = true;
    track.decor.add(m);
    return m;
  };
  const instanced = (g: THREE.BufferGeometry, mat: THREE.Material, list: ReadonlyArray<THREE.Matrix4>, name: string, shadow = true): THREE.InstancedMesh => {
    const m = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((q, i) => m.setMatrixAt(i, q));
    m.computeBoundingSphere();
    return add(m, name, shadow);
  };
  const I = new THREE.Matrix4();
  /** Exemplaires groupés par quartier de `cell` m, dessinés à moins de `reach` m du quartier. */
  const byQuarter = (g: THREE.BufferGeometry, mat: THREE.Material, list: ReadonlyArray<THREE.Matrix4>, name: string, cell: number, reach: number, shadow = true): void => {
    const groups = new Map<string, THREE.Matrix4[]>();
    for (const q of list) {
      const key = `${Math.floor(q.elements[12] / cell)},${Math.floor(q.elements[14] / cell)}`;
      const l = groups.get(key);
      if (l) l.push(q);
      else groups.set(key, [q]);
    }
    let i = 0;
    for (const l of groups.values()) {
      const m = instanced(g, mat, l, `${name}:${i++}`, shadow);
      const c = m.boundingSphere!;
      track.decor.add(cullBeyond(m, c.center.x, c.center.z, reach + c.radius * 0.6));
    }
  };

  // --- Décor fixe, par quartiers
  {
    const all = add(new THREE.Mesh(dress.fixed.build(), track.materials.structure), 'fete');
    all.receiveShadow = true;
    for (const m of splitIntoSectors(all, 130)) {
      m.name = 'londres:couronnement:fete';
      m.userData.bankAware = true;
      m.geometry.computeBoundingSphere();
      const c = m.geometry.boundingSphere!;
      track.decor.add(cullBeyond(m, c.center.x, c.center.z, 120 + c.radius * 0.6));
    }
    add(new THREE.Mesh(dress.palace.build(), track.materials.structure), 'palais');
  }

  // --- Gardes, invités du balcon, vedettes
  {
    const k = new PropKit();
    guard(k, I);
    byQuarter(k.build(), track.materials.structure, dress.guards, 'gardes', 160, 130);
  }
  {
    const k = new RigKit();
    for (const [s, side, role] of STARS) guard(k, ville.frame(s, side * (W + 1.05)).multiply(new THREE.Matrix4().makeScale(1.3, 1.3, 1.3)), role);
    add(new THREE.Mesh(k.build(), rig), 'vedettes');
    const b = new RigKit();
    const m = placeY(PALACE.x, LAND_Y, PALACE.z, PI);
    for (let i = 0; i < 7; i++) balconyGuest(b, under(m, (i - 3) * 2.25, 5.75, 1.7 + (i % 2) * 0.35, 0, 1.7), i);
    add(new THREE.Mesh(b.build(), rig), 'balcon');
  }
  // --- Rois gonflables, amarrés au-dessus du palais et de Piccadilly
  {
    const k = new RigKit();
    k.move(I, { kind: 'swing', at: [0, 0, 0], axis: [0, 0, 1], amp: 0.055, freq: 0.8 }, () => king(k, I));
    const at = (x: number, y: number, z: number, yaw: number, s: number): THREE.Matrix4 => placeY(x, y, z, yaw).multiply(new THREE.Matrix4().makeScale(s, s, s));
    const [ex, ez] = LONDON.eros;
    instanced(k.build(), rigs, [at(PALACE.x, PALACE.h + 5.2, PALACE.z + 6, PI, 3.3), at(ex, 13, ez, PI / 2 + 0.4, 2.3)], 'roi-geant');
  }
  {
    const k = new RigKit();
    balloons(k);
    byQuarter(k.build(), rigs, dress.bunches, 'ballons', 170, 90, false);
  }

  // --- Attelages : chaque cheval, puis le carrosse, suit la même promenade, décalé dans le temps
  const speed = { speed: COACH_SPEED, turn: 1 };
  const routes = { horse: boatRoute(COACH_WAY, { ...speed, half: 1.1 }), coach: boatRoute(COACH_WAY, { ...speed, half: 1.7 }), period: 0 };
  routes.period = routes.horse.period;
  const solo = (draw: (k: RigKit, m: THREE.Matrix4) => void): THREE.BufferGeometry => {
    const k = new RigKit();
    draw(k, I);
    return k.build();
  };
  const coach = add(new THREE.Mesh(solo(kingCoach), rig), 'carrosse');
  const second = add(new THREE.Mesh(solo(dogCoach), rig), 'carrosse-chiens');
  const empty = (n: number): THREE.Matrix4[] => Array.from({ length: n }, () => new THREE.Matrix4());
  const horses = instanced(solo(horse), rigs, empty(TEAMS.horses * 2), 'chevaux');
  const dogs = instanced(solo((k, m) => dog(k, m, true)), rigs, empty(DOGS), 'chiens');
  for (const m of [horses, dogs]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3((COACH_WAY[0][0] + COACH_WAY[1][0]) / 2, 0, (COACH_WAY[0][1] + COACH_WAY[2][1]) / 2), 155);
  }
  const pose: BoatPose = { x: 0, z: 0, yaw: 0 };
  const m = new THREE.Matrix4();
  const parade = (time: number): void => {
    for (let c = 0; c < 2; c++) {
      const now = time + COACH_LEAD + (c * routes.period) / 2;
      const body = c ? second : coach;
      routes.coach.place(now, pose);
      body.position.set(pose.x, LAND_Y, pose.z);
      body.rotation.y = pose.yaw;
      for (let i = 0; i < TEAMS.horses; i++) {
        // par paires, de part et d'autre de l'axe
        routes.horse.place(now + (TEAMS.first + (i >> 1) * TEAMS.gap) / COACH_SPEED, pose);
        const side = (i & 1 ? 1 : -1) * 0.62;
        m.makeRotationY(pose.yaw).setPosition(pose.x + Math.cos(pose.yaw) * side, LAND_Y, pose.z - Math.sin(pose.yaw) * side);
        horses.setMatrixAt(c * TEAMS.horses + i, m);
      }
    }
    for (let i = 0; i < DOGS; i++) {
      routes.horse.place(time + COACH_LEAD - (5.2 + i * 1.15) / COACH_SPEED, pose);
      const side = ((i % 3) - 1) * 0.75 + 0.25 * Math.sin(time * 1.6 + i * 2.1);
      m.makeRotationY(pose.yaw + 0.12 * Math.cos(time * 1.6 + i * 2.1));
      m.setPosition(pose.x + Math.cos(pose.yaw) * side, LAND_Y, pose.z - Math.sin(pose.yaw) * side);
      dogs.setMatrixAt(i, m);
    }
    horses.instanceMatrix.needsUpdate = dogs.instanceMatrix.needsUpdate = true;
  };
  parade(0);
  const train = new THREE.Group();
  train.name = 'londres:couronnement:attelages';
  train.add(coach, second, horses, dogs);
  track.decor.add(cullBeyond(train, 239, -176, 270));

  // --- Ciel, enseignes, confettis
  const sky = buildHambourgSky(mulberry32(12), 155, -170);
  sky.clouds.name = 'londres:couronnement:clouds';
  track.decor.add(sky.clouds);
  track.decor.add(dress.signs.build());
  const confetti = new FestaConfetti('londres:couronnement:confettis', CORONATION_COLORS);
  track.decor.add(confetti.mesh);
  const floor = (p: THREE.Vector3): number => {
    const pr = sp.project(p);
    const s = pr.t * L;
    if (Math.abs(pr.lateral) > W) return NaN;
    for (let i = 0; i < ARCHES.length; i++) if (Math.abs(sp.wrapDelta(s - ARCHES[i][0])) < 18) return sp.surfaceY(s, pr.lateral);
    return NaN;
  };
  track.updateCrowd = (time, karts, n) => confetti.kick(time, karts, n, floor);
  track.updateShow = (time, leadLaps, laps) => {
    const calm = reducedMotionActive();
    parade(time);
    dress.tea.show(time, calm);
    confetti.release = releaseAt(leadLaps, laps);
  };
  return {
    ...dress, confetti, routes, coach, dogCoach: second, horses, dogs, clouds: sky.clouds,
    tick(time) {
      const calm = reducedMotionActive();
      clock.uT.value = time;
      clock.uCalm.value = calm ? 0.25 : 1;
      confetti.calm = calm;
      confetti.tick(time);
      sky.update(time);
    },
  };
}
