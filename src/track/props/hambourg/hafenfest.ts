/**
 * Hambourg, variante « Hafengeburtstag » : l'anniversaire du port, début mai (DESIGN §7.0.0 ter). Grands voiliers pavoisés,
 * ballet de remorqueurs, buvettes, manèges, chœur de marins, lampions, foule en casquette et ciré, feu d'artifice.
 *
 * Purement visuel : tracé, sol et obstacles sont ceux de Hambourg. Tout ce qui est fixe est versé dans le décor de la
 * ville (murs, néons, foules) ; restent à part les enseignes, les manèges, le chœur, les remorqueurs et leurs jets, le ciel
 * et le feu d'artifice, soit 7 draw calls au plus. Rien au-dessus de la chaussée à moins de `OVER_ROAD` mètres.
 */
import * as THREE from 'three';
import type { TrackEnvironment } from '../../../core/types';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import type { BuiltTrack } from '../../TrackBuilder';
import { beerTable } from '../berlin/street';
import type { CrowdLook } from '../common/crowd';
import { cullBeyond } from '../common/sectors';
import { PropKit, lowDome } from '../londres/kit';
import { ledge } from '../londres/street';
import { createClock, FigureKit, randomLook, type FigureSpec, type Pose } from '../paris/manifFigures';
import { buildBallett, type Ballett } from './hafenfestBallett';
import { dressLine, ewer, FLAGS, tallShip, tourBoat, type TallShip } from './hafenfestShips';
import { buildHafenSky, type HafenSky } from './hafenfestSky';
import { HafenSigns, type HafenSign } from './hafenfestTexts';
import { placeY } from './kit';
import type { CrowdZone, HambourgVille } from './ville';

/** Hauteur minimale (m) des guirlandes tendues au-dessus de la chaussée. */
export const OVER_ROAD = 9;

/** Fin d'après-midi : lumière dorée, constante pendant toute la course. */
export const HAFENFEST_ENVIRONMENT: TrackEnvironment = {
  skyColor: 0xe9cfa6,
  fogColor: 0xecd2ab,
  fogNear: 260,
  fogFar: 1150,
  light: { sunColor: 0xffdfae, sunIntensity: 2.55, hemiSky: 0xf4e4d0, hemiGround: 0x8f7a68, hemiIntensity: 1.6 },
};

const PI = Math.PI;
const WHITE = 0xf7f6f0;
const WOOD = 0x8a5a3b;
const YELLOW = 0xf8cf1c;
const NAVY = 0x1c3557;

/** Grands voiliers : position, cap, gabarit. */
export const TALL_SHIPS: ReadonlyArray<{ x: number; z: number; yaw: number } & TallShip> = [
  { x: 2, z: -58, yaw: PI / 2, len: 52, masts: 3, height: 34, hull: 0x24594a, band: WHITE, sails: false },
  { x: 226, z: -100, yaw: 0.34, len: 74, masts: 4, height: 47, hull: 0x23282e, band: WHITE, sails: false },
  { x: 306, z: -108, yaw: 0.62, len: 60, masts: 3, height: 42, hull: WHITE, band: 0x2467b0, sails: true },
  { x: 14, z: 433.6, yaw: PI / 2, len: 62, masts: 4, height: 50, hull: 0x24594a, band: WHITE, sails: false },
  { x: -78, z: 434, yaw: PI / 2, len: 56, masts: 3, height: 46, hull: 0x23282e, band: 0xd8232c, sails: false },
  { x: 150, z: 461, yaw: PI / 2 - 0.12, len: 72, masts: 4, height: 46, hull: 0x7a3a2a, band: WHITE, sails: false },
  { x: 74, z: 506, yaw: -PI / 2 + 0.2, len: 58, masts: 3, height: 40, hull: WHITE, band: 0xf6cf3a, sails: true },
  { x: 214, z: 520, yaw: -PI / 2 - 0.15, len: 60, masts: 3, height: 42, hull: 0x23384f, band: WHITE, sails: true },
  { x: -196, z: 480, yaw: -PI / 2 + 0.3, len: 62, masts: 3, height: 44, hull: WHITE, band: 0x2467b0, sails: true },
  { x: -262, z: 436, yaw: PI / 2, len: 66, masts: 4, height: 46, hull: 0x24594a, band: 0xf6cf3a, sails: false },
  { x: -352, z: 438, yaw: PI / 2, len: 60, masts: 3, height: 44, hull: 0x23282e, band: 0xd8232c, sails: false },
  { x: -486, z: 452, yaw: -PI / 2 - 0.5, len: 64, masts: 3, height: 44, hull: 0x7a3a2a, band: WHITE, sails: true },
  { x: -508, z: 184, yaw: PI / 2, len: 78, masts: 4, height: 48, hull: 0x24594a, band: WHITE, sails: false },
];
/** Vieux gréements : position, cap, coque, voile. */
const EWER: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [-14, -84, 1.2, 0x5a3b28, 0x9a4a2c], [18, -108, 2, 0x2f6f5a, 0xf0d9a8], [196, -60, 1.9, 0x23486f, 0x9a4a2c], [196, -156, 0.4, 0x5a3b28, 0xc8762e],
  [118, 492, -1.2, 0x5a3b28, 0x9a4a2c], [182, 484, 1.1, 0x23486f, 0xf0d9a8], [-150, 446, 1.4, 0x5a3b28, 0x9a4a2c], [-306, 466, -1.4, 0x2f6f5a, 0xc8762e], [-452, 170, 1.2, 0x23486f, 0x9a4a2c],
];
/** Bateaux de promenade, à l'écart de la ronde des Barkassen (`BOAT_PATHS`). */
const TOUR_BOATS: ReadonlyArray<readonly [number, number, number, number]> = [
  [268, -66, -1.1, 0x2467b0], [44, -134, 1.8, 0xc8232c], [94, 461.2, PI / 2, 0xc8232c], [-61, 468.6, -PI / 2, 0x2467b0], [-190, 440, 1.5, 0x2f7d4f], [-458, 197, PI / 2, 0xc8232c],
];

type Ware = 'fisch' | 'brezel' | 'wurst' | 'bier' | 'suess' | 'muetzen';
const WARES: ReadonlyArray<Ware> = ['fisch', 'brezel', 'wurst', 'bier', 'suess', 'muetzen'];
const WARE_SIGNS: Readonly<Record<Ware, readonly HafenSign[]>> = {
  fisch: ['fisch', 'matjes', 'krabben'],
  brezel: ['brezel', 'franz'],
  wurst: ['wurst'],
  bier: ['bier', 'limo'],
  suess: ['suess', 'watte'],
  muetzen: ['muetzen', 'stiefel', 'garn'],
};
const STRIPE: Readonly<Record<Ware, number>> = { fisch: 0x2467b0, brezel: 0xf08a24, wurst: 0xd8232c, bier: 0x2f9a5a, suess: 0xe8588a, muetzen: NAVY };

export interface HafenfestInput {
  track: BuiltTrack;
  ville: HambourgVille;
  kit: PropKit;
  neon: PropKit;
  waterY: number;
  rand: () => number;
}

export interface Hafenfest {
  signs: HafenSigns;
  /** Buvettes et stands posés. */
  stalls: Array<{ x: number; z: number }>;
  rides: Array<{ x: number; z: number; r: number; h: number }>;
  stage: THREE.Matrix4;
  people: number;
  lines: number;
}

/** Baraque en bois à auvent rayé, spécialité géante sur le toit. +z vers les clients. ≈ 3,8 × 2,4 m. */
function bude(k: PropKit, m: THREE.Matrix4, ware: Ware): void {
  const tone = STRIPE[ware];
  k.box(0, 0, 0, 3.8, 2.7, 2.2, 0xe9d3a8, 0, m);
  for (let i = 0; i < 4; i++) ledge(k, m, -1.9 + i * 1.0, -1.5 + i * 1.0, 0, 1, 1.1, 1.14, tone);
  k.face(0, 1.12, 1.12, 3.3, 1.35, 0x4a2f22, 0, m);
  ledge(k, m, -1.9, 1.9, 0.98, 1.12, 1.1, 1.65, WOOD, true);
  for (let i = 0; i < 6; i++) k.prim('box', -1.65 + i * 0.66, 2.68, 1.55, 0.66, 0.08, 1.15, i % 2 ? WHITE : tone, 0, m, 0.36);
  k.box(0, 2.7, 0, 4, 0.16, 2.4, tone, 0, m);
  // étal : ce qu'on y mange
  const bits: Readonly<Record<Ware, readonly number[]>> = { fisch: [0xd9a35b, 0x9fb4c2], brezel: [0xb8702a, 0xc98a3e], wurst: [0xb8592f, 0xd9a35b], bier: [0xe8a02c, 0xfffbee], suess: [0xffb0c4, 0x9fe0e8], muetzen: [0xffffff, NAVY] };
  for (let i = 0; i < 6; i++) k.box(-1.45 + i * 0.58, 1.12, 1.38, 0.36, 0.2 + (i % 2) * 0.1, 0.3, bits[ware][i % 2], 0, m);
  const y = 2.86;
  if (ware === 'fisch') {
    k.prim('cyl8', 0, y + 0.3, 0, 1.55, 0.45, 0.7, 0xb7793a, 0, m);
    k.prim('box', 0, y + 0.6, 0, 3.2, 0.12, 1.3, 0x7cbf4a, 0, m);
    k.prim('cone8', 0.15, y + 0.88, 0, 0.36, 3.6, 0.34, 0x9fb4c2, 0, m, 0, PI / 2);
    k.prim('cone4', -1.95, y + 0.88, 0, 0.4, 0.55, 0.12, 0x4d6678, 0, m, 0, -PI / 2);
    k.prim('dome', 0, y + 1.1, 0, 1.55, 0.6, 0.7, 0xd9a35b, 0, m);
  } else if (ware === 'brezel') {
    for (const x of [-0.55, 0.55]) k.prim('torus', x, y + 1.05, 0, 0.62, 0.72, 2.4, 0xb8702a, 0, m);
    k.prim('torus', 0, y + 0.72, 0, 0.55, 0.52, 2.4, 0xa8602a, 0, m);
    for (const [x, q] of [[-0.8, 0.4], [-0.3, 1.1], [0.35, 1.15], [0.85, 0.5]]) k.box(x, y + 0.35 + q, 0.2, 0.12, 0.12, 0.08, WHITE, 0, m);
    k.box(0, y, 0, 0.14, 0.5, 0.14, WOOD, 0, m);
  } else if (ware === 'wurst') {
    k.prim('cyl8', 0, y + 0.32, 0, 1.35, 0.5, 0.62, 0xd9a35b, 0, m);
    k.prim('cyl8', 0, y + 0.72, 0, 0.34, 3.7, 0.34, 0xb8592f, 0, m, 0, PI / 2 - 0.06);
    for (let i = 0; i < 6; i++) k.prim('box', -1.2 + i * 0.48, y + 1.06, 0, 0.42, 0.12, 0.2, 0xf2c200, i % 2 ? 0.6 : -0.6, m);
  } else if (ware === 'bier') {
    k.prim('cyl8', 0, y + 0.85, 0, 0.75, 1.7, 0.75, 0xe8a02c, 0, m);
    for (const [dx, dy, r] of [[0, 1.8, 0.85], [0.45, 2.05, 0.5], [-0.4, 2.1, 0.46]]) lowDome(k, dx, y + dy, 0, r, r * 0.6, 0xfffbee, m, true);
    k.prim('torus', 0.95, y + 0.85, 0, 0.5, 0.6, 2, 0xd98a20, 0, m);
  } else if (ware === 'suess') {
    k.prim('cone8', 0, y + 0.55, 0, 0.3, 1.3, 0.3, WHITE, 0, m, PI);
    for (const [dx, dy, r, c] of [[0, 1.6, 0.85, 0xffa8c8], [0.4, 2.1, 0.62, 0xffc4d8], [-0.35, 2.2, 0.55, 0xff98bc]]) lowDome(k, dx, y + dy, 0, r, r * 0.85, c, m, true);
  } else {
    // casquette de marin
    k.prim('cyl8', 0, y + 0.5, 0, 0.95, 0.7, 0.95, NAVY, 0, m);
    k.prim('cyl8', 0, y + 1.05, -0.06, 1.35, 0.5, 1.35, WHITE, 0, m);
    k.prim('box', 0, y + 0.28, 1, 1.3, 0.1, 0.7, 0x1a1d22, 0, m, 0.3);
    k.box(0, y + 0.45, 0.93, 0.36, 0.4, 0.1, 0xe2b33a, 0, m);
  }
}

/** Tout le décor fixe de la fête. À appeler une fois les bâtiments, le mobilier et les détails locaux réservés. */
export function buildHafenfest(inp: HafenfestInput): Hafenfest {
  const { track, ville, kit: k, neon, waterY: Y, rand } = inp;
  const sp = track.spline;
  const W = track.wallHalfWidth;
  const L = track.length;
  const G = ville.put(0, 0).elements[13];
  const out: Hafenfest = { signs: new HafenSigns(), stalls: [], rides: [], stage: new THREE.Matrix4(), people: 0, lines: 0 };
  const probe = new THREE.Vector3();
  const sAt = (x: number, z: number): number => sp.project(probe.set(x, 0, z)).t * L;

  // --- La flotte
  for (const s of TALL_SHIPS) tallShip(k, placeY(s.x, Y, s.z, s.yaw), s);
  for (const [x, z, yaw, hull, sail] of EWER) ewer(k, placeY(x, Y, z, yaw), hull, sail);
  for (const [x, z, yaw, tone] of TOUR_BOATS) tourBoat(k, placeY(x, Y, z, yaw), tone, rand);

  // --- Outils
  const sign = (m: THREE.Matrix4, w: number, id: HafenSign): void => {
    k.box(0, -w / 8 - 0.08, -0.1, w + 0.16, w / 4 + 0.16, 0.12, WOOD, 0, m);
    out.signs.add(m, w, id);
  };
  const at = (m: THREE.Matrix4, x: number, y: number, z: number, yaw = 0): THREE.Matrix4 => m.clone().multiply(placeY(x, y, z, yaw));
  const COSTUMES: ReadonlyArray<CrowdLook> = [
    { cloth: YELLOW, hair: YELLOW, pants: NAVY }, { cloth: NAVY, hair: 0xffffff, pants: 0xf1ede4 }, { cloth: 0xf1ede4, hair: 0xffffff, pants: NAVY }, { cloth: YELLOW, hair: 0x5a3b22, pants: 0x2f6db3 },
  ];
  let who = 0;
  const person = (zone: CrowdZone, x: number, z: number, yaw: number, mode: 'idle' | 'cheer' | 'walk' = 'idle', kid = false, range = 2): void => {
    const look: CrowdLook = who % 5 < 3 ? { ...COSTUMES[who % 4] } : {};
    who++;
    if (ville.person(zone, x, z, yaw, mode, { ...look, range, ...(kid ? { scale: 0.62 } : {}) })) out.people++;
  };
  /** Une famille : deux adultes, un ou deux enfants, tournés vers `yaw`. */
  const family = (zone: CrowdZone, x: number, z: number, yaw: number): void => {
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const p = (u: number, v: number, mode: 'idle' | 'cheer', kid: boolean): void => person(zone, x + c * u + s * v, z - s * u + c * v, yaw + (rand() - 0.5) * 0.5, mode, kid);
    p(-0.6, 0, 'idle', false);
    p(0.6, 0.05, rand() < 0.4 ? 'cheer' : 'idle', false);
    p(0, 0.35, 'cheer', true);
    if (rand() < 0.5) p(1.2, 0.3, 'idle', true);
  };

  let n = 0;
  const used = new Map<Ware, number>();
  /** Stand face à la piste, si la place est libre. */
  const stand = (zone: CrowdZone, x: number, z: number, yaw: number, ware: Ware = WARES[n % WARES.length]): boolean => {
    const m = ville.put(x, z, yaw);
    for (const u of [-2, 0, 2]) for (const v of [-1.2, 0.2, 1.8]) {
      probe.set(u, 0, v).applyMatrix4(m);
      if (!ville.clear(probe.x, probe.z, 1.2)) return false;
    }
    bude(k, m, ware);
    n++;
    const c = used.get(ware) ?? 0;
    used.set(ware, c + 1);
    for (const u of [-1.7, 1.7]) k.box(u, 2.8, 1.05, 0.1, 2.9, 0.1, WOOD, 0, m);
    // enseigne en façade, au-dessus de l'auvent, légèrement tournée vers les karts qui arrivent
    sign(at(m, 0, 3.25, 1.2), 3.7, WARE_SIGNS[ware][c % WARE_SIGNS[ware].length]);
    const corners = [[-2, -1.2], [2, -1.2], [2, 1.2], [-2, 1.2]].map(([u, v]) => {
      probe.set(u, 0, v).applyMatrix4(m);
      return [probe.x, probe.z] as const;
    });
    ville.reserve(corners);
    out.stalls.push({ x, z });
    for (const [u, v, q] of [[-1.1, 2, PI], [0.3, 2.1, PI + 0.4], [1.3, 1.9, PI - 0.3]] as const) {
      probe.set(u, 0, v).applyMatrix4(m);
      person(zone, probe.x, probe.z, yaw + q, 'idle', u > 1 && rand() < 0.6);
    }
    return true;
  };
  /** Lampions sur poteaux, le long d'un quai. */
  const lampions = (x0: number, x1: number, z: number, y: number): void => {
    const span = 11;
    const c = Math.max(1, Math.round((x1 - x0) / span));
    for (let i = 0; i <= c; i++) {
      const x = x0 + ((x1 - x0) * i) / c;
      k.box(x, G, z, 0.12, y - G, 0.12, WOOD);
      if (i === c) break;
      const w = (x1 - x0) / c;
      for (let j = 1; j < 6; j++) {
        const f = j / 6;
        const yy = y - Math.sin(f * PI) * 0.9;
        neon.prim('cyl6', x + w * f, yy - 0.3, z, 0.24, 0.46, 0.24, [0xffd36a, 0xff8a6a, 0xfff0b8, 0x8fd8ff, 0xffa8c8][(i + j) % 5]);
      }
      for (let j = 0; j < 6; j++) {
        const y0 = y - Math.sin((j / 6) * PI) * 0.9;
        const y1 = y - Math.sin(((j + 1) / 6) * PI) * 0.9;
        k.beam(new THREE.Vector3(x + (w * j) / 6, y0, z), new THREE.Vector3(x + (w * (j + 1)) / 6, y1, z), 0.05, 0x3a3f46);
      }
    }
  };
  /** Fanions et lampions en travers de la piste, au-dessus de `OVER_ROAD`. */
  const across = (s: number): void => {
    const lat = W + 1.4;
    const [ax, az] = ville.at(s, -lat);
    const [bx, bz] = ville.at(s, lat);
    if (ville.wet(ax, az) || ville.wet(bx, bz)) return;
    const top = OVER_ROAD + 2.7;
    for (const [x, z] of [[ax, az], [bx, bz]]) k.cyl(x, G, z, 0.16, top - G, WHITE, undefined, 6);
    dressLine(k, new THREE.Matrix4(), [ax, top - 0.1, az], [bx, top - 0.1, bz], 1, 0.9, out.lines * 2, true);
    for (let j = 1; j < 9; j++) {
      const f = j / 9;
      neon.prim('cyl6', ax + (bx - ax) * f, top - 0.62 - Math.sin(f * PI) * 0.9, az + (bz - az) * f, 0.24, 0.5, 0.24, [0xffd36a, 0xff8a6a, 0x8fd8ff][j % 3]);
    }
    out.lines++;
  };

  // --- Départ : quai ouvert sur le ballet, stands aux deux bouts, tables basses au milieu
  for (const [x, w] of [[-39, 'fisch'], [-23, 'brezel']] as const) stand('kai', -31.5, x, 0.35, w);
  for (const [x, w] of [[89, 'bier'], [95, 'fisch'], [101, 'suess']] as const) stand('kai', x, -20.5, -0.35, w);
  for (const x of [-12, -4, 4, 12, 20, 28, 36]) {
    const z = -30 - (Math.abs(x) % 3) * 2;
    beerTable(k, ville.put(x, z, x), 0, 0, null);
    ville.reserveDisk(x, z, 1.4);
    person('kai', x - 1.6, z + 0.6, 1.8);
    person('kai', x + 1.5, z - 0.8, -1.4, x % 8 ? 'idle' : 'cheer');
  }
  for (let x = -4; x < 116; x += x > 14 && x < 84 ? 13 : 6) family('kai', x + rand() * 2, -44.6, PI + (x < 40 ? 0.5 : -0.4));
  for (const x of [44, 58, 72]) family('kai', x, -24 - (x % 5), PI - 0.6);
  // le nom de la fête couronne le portique de départ
  {
    const [x, z] = ville.at(0, 0);
    sign(placeY(x - 0.7, OVER_ROAD + 1.9, z, -PI / 2), 14, 'fest');
    for (const dz of [-5.5, 5.5]) k.box(x, 8.4, z + dz, 0.3, 4, 0.3, WHITE);
  }
  sign(placeY(74, 1.7, -46.4, -0.5), 5, 'ballett');
  for (const dx of [-2, 2]) k.box(74 + dx * 0.88, G, -46.5 + dx * 0.48, 0.14, 1.8, 0.14, WOOD);
  sign(placeY(47, 1.2, -46.6, -0.3), 4.2, 'regen');
  lampions(80, 112, -16.6, 4.6);
  for (const x of [22, 66]) across(sAt(x, 0));

  // --- Rathausmarkt : la scène du chœur de marins
  {
    const m = ville.put(41, 24, PI + 0.42);
    out.stage.copy(m);
    k.box(0, 0, 0, 13, 1.1, 6, 0x9a6a42, 0, m);
    for (let i = 0; i < 8; i++) ledge(k, m, -6.5 + i * 1.625, -5.7 + i * 1.625, 0.1, 0.95, 3, 3.05, i % 2 ? WHITE : 0x2467b0);
    for (const x of [-6.2, 6.2]) for (const z of [-2.7, 2.7]) k.box(x, 1.1, z, 0.22, 4.9, 0.22, WHITE, 0, m);
    k.box(0, 1.1, -2.9, 12.4, 4.6, 0.12, 0x7fc4dc, 0, m);
    // toile de fond : soleil, vagues, voilier
    k.prim('circle', 3.4, 3.9, -2.8, 0.95, 0.95, 1, 0xf6cf3a, 0, m);
    for (let i = 0; i < 9; i++) k.prim('cone4', -5.6 + i * 1.4, 1.5, -2.7, 0.95, 1.1, 0.1, i % 2 ? 0x2f7fb0 : 0x2467a0, PI / 4, m);
    for (let i = 0; i < 10; i++) k.prim('box', -5.95 + i * 1.32, 6.15, 0, 1.32, 0.12, 6.6, i % 2 ? WHITE : 0xd8232c, 0, m, 0.1);
    dressLine(k, m, [-6.5, 6, 3.3], [6.5, 6, 3.3], 0.6, 0.25, 0, true);
    for (let i = 0; i < 9; i++) neon.prim('cyl6', -5.6 + i * 1.4, 5.5, 2.9, 0.2, 0.4, 0.2, [0xffd36a, 0xff8a6a, 0x8fd8ff][i % 3], 0, m);
    sign(at(m, 0, 7.15, 3), 7.6, 'chor');
    for (const x of [-7.6, 7.6]) {
      k.box(x, 0, 1.2, 1.4, 3, 1.2, 0x2a2e36, 0, m);
      for (const y of [0.9, 2.1]) k.prim('circle', x, y, 1.83, 0.45, 0.45, 1, 0x59606b, 0, m);
    }
    ville.reserve([[-8.5, -3.4], [8.5, -3.4], [8.5, 3.4], [-8.5, 3.4]].map(([u, v]) => {
      probe.set(u, 0, v).applyMatrix4(m);
      return [probe.x, probe.z] as const;
    }));
    for (let i = 0; i < 16; i++) {
      probe.set(-7 + (i % 8) * 2 + rand(), 0, 4.6 + Math.floor(i / 8) * 1.3).applyMatrix4(m);
      person('kai', probe.x, probe.z, 0.42 + (rand() - 0.5) * 0.5, rand() < 0.5 ? 'cheer' : 'idle', i % 5 === 0);
    }
  }
  stand('kai', 21, 20, PI - 0.4, 'wurst');
  stand('kai', 58.5, 19, PI + 0.4, 'muetzen');

  // --- Landungsbrücken : la « mile » des buvettes, lampions, banderoles
  {
    let placed = 0;
    for (let x = 96; x > -18 && placed < 13; x -= 1.5) {
      if (stand('markt', x, 340.6, PI + 0.22)) {
        placed++;
        x -= 6;
      }
    }
    for (let x = -12; x < 100; x += 8) family('markt', x + rand() * 3, 335.2 + rand() * 0.6, PI + rand() * 0.4);
    lampions(-14, 98, 334.6, 4.4);
    for (const x of [92, 58, 24, -10]) across(sAt(x, 320));
    sign(placeY(38, 8, 358.4, PI), 19, 'fest');
    sign(placeY(-13, 8.6, 358.4, PI), 9, 'feuerwerk');
    sign(placeY(86, 8.4, 358.4, PI), 9, 'glueckwunsch');
    sign(placeY(115, 3.2, 336.2, PI + 0.75), 5, 'riesenrad');
    for (const dx of [-2, 2]) k.box(115 + dx * 0.73, G, 336.4 - dx * 0.68, 0.16, 3.6, 0.16, WOOD);
    sign(placeY(150, 2.6, 421.6, PI), 8, 'segler');
    for (let x = 104; x < 168; x += 9) family('markt', x, 420.5, 0);
  }

  // --- Manèges volants (la partie tournante est animée à part)
  for (const [x, z, r, zone] of [[152, 356, 6.4, 'markt'], [-205, -46, 5.4, 'kiez'], [-23, -30.5, 5, 'kai']] as const) {
    const m = ville.put(x, z);
    const h = r * 1.25;
    k.cyl(0, 0, 0, r * 0.62, 0.5, 0x2467b0, m);
    k.cyl(0, 0.5, 0, r * 0.16, h, WHITE, m);
    for (let i = 0; i < 3; i++) k.cyl(0, 1 + i * h * 0.3, 0, r * 0.18, h * 0.14, i % 2 ? 0xf6cf3a : 0xd8232c, m);
    ville.reserveDisk(x, z, r + 1.8);
    out.rides.push({ x, z, r, h });
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      person(zone, x + Math.sin(a) * (r + 2.4), z + Math.cos(a) * (r + 2.4), a + PI, i % 2 ? 'cheer' : 'idle', i % 3 === 0);
    }
  }
  sign(placeY(143, 3.4, 347.2, PI + 0.9), 4.6, 'karussell');
  for (const [x, z, c, s] of [[143, 347.2, 0.62, -0.78], [-196.8, -31, 0.88, 0.48], [-215, -30, 0.92, 0.39]]) for (const d of [-1.9, 1.9]) k.box(x + d * c, G, z + d * s - 0.12, 0.14, 3.3, 0.14, WOOD);
  sign(placeY(-196.8, 3.2, -31, -0.5), 4.6, 'karussell');

  // --- Quai du port, ouvert sur la flotte : stands le long de la chicane, familles au bord de l'eau
  {
    const [s0, s1] = [sAt(-150, 322), sAt(-352, 320)];
    let k0 = 0;
    for (let s = s0; s < s1; s += 2) {
      const [x, z] = ville.at(s, -(W + 6));
      const f = ville.frame(s, -(W + 6));
      if (z > 410 || !stand('hafen', x, z, Math.atan2(f.elements[8], f.elements[10]) - 0.3)) continue;
      s += k0++ % 3 === 2 ? 26 : 9;
    }
    for (let x = -345; x < -130; x += 8) if (ville.clear(x, 421, 3)) family('hafen', x, 421, 0);
    for (let s = s0 + 5; s < s1; s += 13) {
      const [x, z] = ville.at(s, -(W + 1.7));
      const f = ville.frame(s, 0.01);
      family('hafen', x, z, Math.atan2(-f.elements[8], -f.elements[10]));
    }
    sign(placeY(-206, 4.2, 402, PI + 0.5), 11, 'segler');
    for (const dx of [-4, 4]) k.box(-206 + dx * 0.88, G, 402.2 - dx * 0.48, 0.2, 5, 0.2, WOOD);
  }

  // --- Reeperbahn et port : fanions, quelques stands, dictons
  for (const [x, z] of [[-344, -16], [-268, -6], [-232, -5], [-150, -18], [-108, -9]] as const) across(sAt(x, z) - 14);
  for (const [x, z] of [[-212, -31.5], [-198, -36]] as const) stand('kiez', x, z, 0.3);
  sign(placeY(-215, 3.4, -30, -0.4), 4.6, 'moin');
  sign(placeY(24, 1.3, -46.6, 0.35), 4.2, 'moewen');
  return out;
}

// =====================================================================================
// Parties animées
// =====================================================================================

/** Couronne tournante d'un manège volant, rayon 1 : toit rayé, chaînes, nacelles et passagers penchés vers l'extérieur. */
function rideGeometry(): THREE.BufferGeometry {
  const k = new PropKit();
  const N = 12;
  const V = (a: number, r: number, y: number): THREE.Vector3 => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  const tones = [0xd8232c, WHITE];
  for (let i = 0; i < N; i++) {
    const [a, b] = [(i / N) * PI * 2, ((i + 1) / N) * PI * 2];
    const c = new THREE.Color(tones[i % 2]);
    k.batch.tri(V(a, 0.78, 1.18), V(b, 0.78, 1.18), V(0, 0, 1.52), c, new THREE.Vector3(0, 1, 0));
    k.quad(V(a, 0.78, 1.04), V(b, 0.78, 1.04), V(b, 0.78, 1.18), V(a, 0.78, 1.18), FLAGS[i % 6], V(a, 1, 0));
    k.quad(V(a, 0.78, 1.18), V(b, 0.78, 1.18), V(b, 0.1, 1.1), V(a, 0.1, 1.1), 0xf6dc9a, new THREE.Vector3(0, -1, 0));
    const top = V(a, 0.72, 1.08);
    const seat = V(a, 1.05, 0.46);
    k.beam(top, seat, 0.012, 0x3a3f46);
    const m = placeY(seat.x, seat.y, seat.z, -a);
    k.box(0, -0.06, 0, 0.09, 0.03, 0.09, FLAGS[(i + 2) % 6], 0, m);
    k.box(0, -0.03, 0, 0.07, 0.11, 0.09, i % 3 ? YELLOW : 0x2467b0, 0, m);
    k.box(0, 0.08, 0, 0.055, 0.055, 0.055, [0xf0c8a4, 0xa86f4a, 0xd9a37a][i % 3], 0, m);
    k.box(0.05, -0.12, 0, 0.09, 0.035, 0.07, NAVY, 0, m);
  }
  return k.build();
}

export interface HafenfestInfo {
  fest: Hafenfest;
  ballett: Ballett;
  sky: HafenSky;
  choir: number;
}

/** Ajoute les parties animées et branche `updateShow`. `clouds`, `skyline` : teintés avec le soir. */
export function installHafenfest(track: BuiltTrack, fest: Hafenfest, waterY: number, clouds: THREE.Mesh, skyline: THREE.Mesh | null, neon: THREE.MeshBasicMaterial): HafenfestInfo {
  const material = track.materials.structure;
  track.variant = 'hafenfest';
  track.name = `${track.name} (Hafengeburtstag)`;
  track.environment = HAFENFEST_ENVIRONMENT;

  const texts = fest.signs.build();
  texts.userData.bankAware = true;
  track.decor.add(texts);

  // --- Manèges
  const rides = new THREE.InstancedMesh(rideGeometry(), material, fest.rides.length);
  rides.name = 'hafenfest:karussells';
  const o = new THREE.Object3D();
  const setRides = (t: number, calm: number): void => {
    for (let i = 0; i < fest.rides.length; i++) {
      const q = fest.rides[i];
      o.position.set(q.x, 0.1, q.z);
      o.rotation.set(0, t * 0.75 * calm * (i % 2 ? -1 : 1), 0);
      o.scale.set(q.r, q.h, q.r);
      o.updateMatrix();
      rides.setMatrixAt(i, o.matrix);
    }
    rides.instanceMatrix.needsUpdate = true;
  };
  setRides(0, 1);
  rides.computeBoundingSphere();
  track.decor.add(rides);

  // --- Chœur de marins
  const clock = createClock();
  const props = new PropKit();
  const list = choir(fest.stage, props);
  const singers = new FigureKit(clock).build('hafenfest:shantychor', list, 'stick').mesh;
  const gear = new THREE.Mesh(props.build(), material);
  gear.name = 'hafenfest:instrumente';
  const e = fest.stage.elements;
  const band = new THREE.Group();
  band.name = 'hafenfest:buehne';
  band.add(singers, gear);
  track.decor.add(cullBeyond(band, e[12], e[14], 150));
  // il chante le thème de la fête (`audio/score/hafenfest.ts`), plus présent devant la scène
  track.orchestra = { name: 'Die heiseren Heringe', position: new THREE.Vector3(e[12], e[13] + 2.2, e[14]), facing: new THREE.Vector3(e[8], 0, e[10]).normalize(), radius: 14, playsTheme: true };

  // --- Ballet, ciel, feu d'artifice
  const ballett = buildBallett(material, waterY);
  const tints = [{ color: (clouds.material as THREE.MeshBasicMaterial).color, day: 0xffe2bd, night: 0x8f7fa8 }];
  if (skyline) tints.push({ color: (skyline.material as THREE.MeshBasicMaterial).color, day: 0xffe0b8, night: 0xb09ab8 });
  const sky = buildHafenSky(HAFENFEST_ENVIRONMENT.fogColor, tints);
  track.root.add(ballett.tugs, ballett.jets, sky.dome, sky.fire);

  let calm = false;
  let nextPref = -Infinity;
  track.updateShow = (raceTime, leadLaps, laps) => {
    if (raceTime >= nextPref || raceTime < nextPref - 2) {
      calm = reducedMotionActive();
      clock.uCalm.value = calm ? 0.4 : 1;
      nextPref = raceTime + 1;
    }
    clock.uT.value = raceTime;
    ballett.update(raceTime, calm ? 0.35 : 1);
    setRides(raceTime, calm ? 0.4 : 1);
    sky.update(raceTime, leadLaps, laps, calm);
    // lampions et néons : lente respiration au lieu du grésillement d'origine
    neon.color.setScalar(calm ? 0.95 : 0.95 + 0.05 * Math.sin(raceTime * 1.2));
  };
  return { fest, ballett, sky, choir: list.length };
}

/** « Die heiseren Heringe » : huit chanteurs, accordéon, tambour, chef. Marinières, casquettes blanches, cirés jaunes. */
function choir(stage: THREE.Matrix4, k: PropKit): FigureSpec[] {
  let seed = 7;
  const rand = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const list: FigureSpec[] = [];
  const v = new THREE.Vector3();
  const base = Math.atan2(stage.elements[8], stage.elements[10]);
  const add = (x: number, z: number, yaw: number, pose: Pose, cloth: number, y = 1.1): THREE.Matrix4 => {
    v.set(x, y, z).applyMatrix4(stage);
    const scale = 1.15 + rand() * 0.1;
    list.push({ pose, look: { ...randomLook(rand), cloth, pants: NAVY, hair: cloth === YELLOW ? YELLOW : 0xffffff, scale }, x: v.x, y: v.y, z: v.z, yaw: base + yaw, phase: rand() });
    const m = stage.clone().multiply(placeY(x, y, z, yaw));
    if (cloth !== YELLOW) for (let i = 0; i < 3; i++) k.box(0, (0.95 + i * 0.17) * scale, 0, 0.6 * scale, 0.06, 0.41 * scale, 0x2467b0, 0, m); // rayures
    return m;
  };
  for (let i = 0; i < 8; i++) {
    const back = i % 2;
    if (back) k.box(-4.6 + i * 1.15, 1.1, -1.5, 1.1, 0.5, 1, 0x7a5232, 0, stage);
    add(-4.6 + i * 1.15, back ? -1.5 : -0.3, (3.5 - i) * 0.06, i % 3 === 1 ? 'fist' : i % 3 === 2 ? 'cheer' : 'banner', i % 4 === 2 ? YELLOW : 0xf7f3e6, back ? 1.6 : 1.1);
  }
  const acc = add(-3.6, 1.5, 0.2, 'timpani', 0xf7f3e6);
  for (let i = 0; i < 5; i++) k.box(-0.36 + i * 0.18, 1.12, 0.42, 0.16, 0.62 - (i % 2) * 0.08, 0.34, i === 0 || i === 4 ? 0xc8232c : i % 2 ? 0x22282e : WHITE, 0, acc);
  const drum = add(4.4, 1.2, -0.25, 'timpani', 0xf7f3e6);
  k.prim('cyl8', 0, 0.95, 0.75, 0.5, 0.75, 0.5, 0xd8232c, 0, drum);
  k.prim('cyl8', 0, 1.34, 0.75, 0.52, 0.06, 0.52, 0xfff6e0, 0, drum);
  add(0.3, 2, PI - 0.3, 'conductor', NAVY);
  return list;
}
