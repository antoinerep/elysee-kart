/**
 * Stadtpark, variante « Course d'anciennes » (DESIGN §7.0.0 octies) : rassemblement de véhicules d'autrefois, ambiance
 * années 1950. Rues bordées de bottes de paille et de fanions, paddock sur la chaussée fermée de l'Otto-Wels-Straße, chronométrage au planétarium,
 * marché de pièces et jazz sur la pelouse, une famille qui pousse sa voiture sans avancer.
 *
 * Décor seulement : tracé, sol, boîtes et raccourci sont ceux du circuit normal. Tout est posé derrière les bordures, à
 * plus de `CLEAR` m de la limite des karts, sentier du parc compris ; seuls l'arche et les fanions passent au-dessus de
 * la route, à plus de `OVER_ROAD` m. Mouvements : fonctions pures du temps de course (`updateShow`), pause comprise.
 *
 * Le décor est coupé en dix quartiers, simplifiés avec la distance pour chaque caméra. Noms reconnus par le mode Fluide
 * (`render/FluidDecor.ts`).
 */
import * as THREE from 'three';
import type { TrackEnvironment } from '../../../core/types';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import { mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { compactMesh } from '../common/compact';
import { Occupancy } from '../common/occupancy';
import { cullBeyond, cullByRange, splitInstances } from '../common/sectors';
import { instances, type Spot } from '../caventou/props';
import { drawByRange, sortByReach } from '../lille/braderie';
import type { Duo } from '../lille/braderieStalls';
import { PropKit } from '../lille/kit';
import { buildSmoke, type SmokeSource } from '../paris/manifFx';
import { createClock, FigureKit, randomLook, type FigureSpec, type Pose } from '../paris/manifFigures';
import { ALLEY, LANE_HALF, park, TERRACE, toPark, WALL_HALF_WIDTH as W } from './layout';
import { CREAM, LEATHER, roadster, STREET_COLORS, STREET_MODELS } from './oldtimerCars';
import { boardAt, buildFlags, buildHands, finaleAt, FlipBoard, type Dial, type FlagSpec } from './oldtimerFx';
import { OldSigns } from './oldtimerSigns';
import { jazzStage, market, paddock, scoreboard, telescope, timing, wurst, type Place } from './oldtimerStands';
import { SOUTH, ULMEN, type Site } from './site';
import type { Steps } from '../../../core/steps';

/** Hauteur minimale (m) de l'arche et des fanions au-dessus de la route. */
export const OVER_ROAD = 8.3;
/** Distance minimale (m) entre la limite des karts et la foule, puis les objets. */
export const CLEAR = { people: 0.95, props: 0.25 } as const;
/** Lumière d'un dimanche d'octobre ensoleillé. */
export const OLDTIMER_LIGHT: TrackEnvironment['light'] = { sunColor: 0xffefcf, sunIntensity: 2.4, hemiSky: 0xe4eaea, hemiGround: 0x776d54, hemiIntensity: 1.6 };

const N = 'stadtpark:oldtimer:';
const STRAW = 0xe2bf5c;
const STRAW_DARK = 0xb98f3a;
const WOOD = 0x8a5f38;
const FLAGS = [0xc8392c, 0xf0b429, 0x2f8f8a, 0xf6ead0, 0x2b3f63] as const;
const CLOTHS = [0x8a6b4a, 0x5c6b52, 0x3f4f6b, 0x7a3b33, 0xb08d57, 0x6a6f76, 0xc9b48a, 0x2f5a5c] as const;
const CAPS = [0x6b5540, 0x8a7a5c, 0x4a4f57, 0x7a3b33, 0x3c4a3c, 0xa89468] as const;
const SCARVES = [0xc8392c, 0x2f8f8a, 0xf0b429, 0xd98fa0, 0x4f7fb8] as const;
/** Portée (m) de la foule. */
const PEOPLE_VIEW = 120;
/** Portée (m) des bottes de paille. */
const STRAW_VIEW = 130;

export const ZONES = ['start', 'place', 'himmel', 'ring', 'foret', 'tour', 'pelouse', 'sud', 'ulmen'] as const;
export type Zone = (typeof ZONES)[number];
/** Portée d'affichage (m, depuis le bord) des zones de ville : au-delà, immeubles et arbres les cachent. */
const HIDDEN: Partial<Record<Zone, number>> = { start: 45, place: 40, himmel: 50, ring: 50, foret: 70, pelouse: 90, tour: 90, sud: 45, ulmen: 45 };

/** La famille : abscisse, écart à droite, avancée (m) et durée (s) d'un effort. */
export const FAMILY = { s: 104, lat: -13, push: 0.55, cycle: 7 } as const;
/** Avancée de la vieille voiture : on pousse, elle recule. */
export function pushAt(time: number): number {
  const u = (((time / FAMILY.cycle) % 1) + 1) % 1;
  const f = u < 0.64 ? u / 0.64 : 1 - (u - 0.64) / 0.36;
  return FAMILY.push * f * f * (3 - 2 * f);
}

export interface OldtimerInfo {
  people: number;
  bales: number;
  /** Voitures garées dans les rues. */
  parked: number;
  /** Bas des fanions et de l'arche au-dessus de la route : abscisse, hauteur. */
  over: Array<{ s: number; clear: number }>;
  signs: readonly string[];
  board: FlipBoard;
  family: THREE.Group;
  smoke: THREE.InstancedMesh;
  smokeSources: readonly SmokeSource[];
  finale: { value: number };
}

export function* addOldtimer(track: BuiltTrack, site: Site): Steps<OldtimerInfo> {
  const L = track.length;
  const rand = mulberry32(1952);
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rand() * a.length)];
  const wrap = (s: number): number => ((s % L) + L) % L;
  const clock = createClock();
  const uFin = { value: 0 };
  const signs = new OldSigns();
  const duos = Object.fromEntries(ZONES.map((z) => [z, { c: new PropKit(), d: new PropKit() }])) as Record<Zone, Duo>;
  const caps = Object.fromEntries(ZONES.map((z) => [z, []])) as unknown as Record<Zone, FigureSpec[]>;
  const scarves = Object.fromEntries(ZONES.map((z) => [z, []])) as unknown as Record<Zone, FigureSpec[]>;
  const flags: FlagSpec[] = [];
  const dials: Dial[] = [];
  const over: OldtimerInfo['over'] = [];
  const v = new THREE.Vector3();

  // --- Place libre : ce que le circuit a déjà posé entre 0,35 et 1,9 m du sol
  const occ = new Occupancy(-330, -260, 570, 380, 0.4);
  {
    for (const { pos: p } of [site.mass]) for (let i = 0; i < p.length; i += 9) {
      if (i % 9216 === 9207) yield;
      const lo = Math.min(p[i + 1], p[i + 4], p[i + 7]);
      const hi = Math.max(p[i + 1], p[i + 4], p[i + 7]);
      const base = lo >= TERRACE - 0.3 ? TERRACE : 0;
      if (hi < base + 0.35 || lo > base + 1.9) continue;
      const n = Math.min(60, Math.ceil(Math.max(Math.hypot(p[i] - p[i + 3], p[i + 2] - p[i + 5]), Math.hypot(p[i] - p[i + 6], p[i + 2] - p[i + 8]), Math.hypot(p[i + 3] - p[i + 6], p[i + 5] - p[i + 8])) / 0.4));
      for (let a = 0; a <= n; a++)
        for (let b = 0; a + b <= n; b++) {
          const [x, y] = [a / Math.max(1, n), b / Math.max(1, n)];
          occ.markDisk(p[i] + (p[i + 3] - p[i]) * x + (p[i + 6] - p[i]) * y, p[i + 2] + (p[i + 5] - p[i + 2]) * x + (p[i + 8] - p[i + 2]) * y, 0.35);
        }
    }
    for (const t of [...site.trees, ...site.wood]) occ.markDisk(t.x, t.z, 0.9);
    for (const t of site.shrubs) occ.markDisk(t.x, t.z, 2.3 * (t.s ?? 1));
    for (const b of site.blobs) if (b.y - b.ry < 1.9) occ.markDisk(b.x, b.z, Math.max(b.rx, b.rz));
    for (const c of site.cars) for (const o of [-1.7, -0.6, 0.6, 1.7]) occ.markDisk(c.x + Math.sin(c.yaw ?? 0) * o, c.z + Math.cos(c.yaw ?? 0) * o, 1.05);
  }
  const frame = (x: number, y: number, z: number, yaw: number): THREE.Matrix4 => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
  /** Repère au bord de la piste, +z vers la route, tourné de `turn`. */
  const roadside = (s: number, lat: number, turn = 0, dy = 0): THREE.Matrix4 => {
    const p = site.on(wrap(s), lat, dy);
    return frame(p.x, p.y, p.z, site.yawAt(wrap(s)) + (lat > 0 ? Math.PI / 2 : -Math.PI / 2) + turn);
  };
  /** Repère du parc : `dir` = [vers +s, vers +l] que regarde +z. */
  const onPark = (s: number, l: number, dir: readonly [number, number], y = 0): THREE.Matrix4 => {
    const [x, z] = park(s, l);
    const [x1, z1] = park(s + dir[0], l + dir[1]);
    return frame(x, y, z, Math.atan2(x1 - x, z1 - z));
  };
  const zoneOf = (x: number, z: number): Zone => {
    const [s, l] = toPark(x, z);
    if (s > -60 && s < 200 && Math.abs(l) < 60 && z < 40) return s > 62 ? 'pelouse' : 'tour';
    if (x > 330) return z < 0 ? (x > 402 ? 'foret' : 'ring') : 'sud';
    if (z < -56 && x > 30) return 'ring';
    if (z > 215) return x > 62 ? 'sud' : 'ulmen';
    if (x < -95) return z > 60 ? 'place' : 'himmel';
    return z < 0 ? 'himmel' : x < 4 ? 'start' : 'ulmen';
  };

  // --- Les gens
  let people = 0;
  const yawOf = (m: THREE.Matrix4): number => Math.atan2(m.elements[8], m.elements[10]);
  const person: Place['person'] = (m, x, y, z, yaw, pose, o = {}) => {
    v.set(x, y, z).applyMatrix4(m);
    if (!site.free(v.x, v.z, W + CLEAR.people, LANE_HALF + 1)) return false;
    const look = randomLook(rand);
    const zone = zoneOf(v.x, v.z);
    // en ville, tout le monde a une casquette : deux maillages de moins
    const scarf = (zone === 'start' || zone === 'tour' || zone === 'pelouse' || zone === 'foret') && (o.scarf ?? (o.cap === undefined && rand() < 0.28));
    const spec: FigureSpec = {
      pose, x: v.x, y: v.y, z: v.z, yaw: yawOf(m) + yaw, phase: rand(),
      look: { ...look, cloth: o.cloth ?? pick(CLOTHS), pants: o.pants ?? pick([0x3a3f47, 0x5c4a38, 0x6f6a5c, 0x2c3440]), hair: scarf ? pick(SCARVES) : o.cap ?? pick(CAPS), scale: look.scale * (o.scale ?? 1) },
    };
    (scarf ? scarves : caps)[zone].push(spec);
    occ.markDisk(v.x, v.z, 0.35);
    people++;
    if (o.flag) {
      const [sx, cx] = [Math.sin(spec.yaw), Math.cos(spec.yaw)];
      const k = spec.look.scale;
      flags.push({ x: v.x + sx * 0.55 * k, y: v.y + 1.52 * k, z: v.z + cx * 0.55 * k, yaw: spec.yaw, color: o.flag === 'checker' ? 0xffffff : o.flag, checker: o.flag === 'checker', s: o.flag === 'checker' ? 1.15 : 1, phase: spec.phase });
    }
    return true;
  };
  /** Rang de spectateurs derrière la paille, tourné vers la route : on garde les places libres. */
  const spectators = (s0: number, s1: number, side: 1 | -1, depth = 2, gap = 1.75, y = 0.09): void => {
    for (let row = 0; row < depth; row++)
      for (let s = s0 + row * 0.5; s < s1; s += gap * (0.8 + rand() * 0.7)) {
        if (rand() < 0.16) continue;
        const lat = side * (W + 1.85 + row * 0.95 + rand() * 0.3);
        const p = site.on(wrap(s), lat);
        if (occ.at(p.x, p.z) || !site.free(p.x, p.z, W + 1.2)) continue;
        const flag = row === 0 && rand() < 0.34;
        person(roadside(s, lat, 0, y), 0, 0, 0, (rand() - 0.5) * 0.8, flag ? 'sign' : rand() < 0.36 ? 'cheer' : rand() < 0.3 ? 'fist' : 'idle', { scale: rand() < 0.18 ? 0.68 : 1, ...(flag ? { flag: pick(FLAGS) } : {}) });
      }
  };

  // --- Bottes de paille : un rang au bord, des tas aux endroits larges
  const bales: Spot[] = [];
  const bale = (s: number, lat: number, y: number, yaw = 0): void => {
    const p = site.on(wrap(s), lat, y);
    if (site.free(p.x, p.z, W + 0.55, LANE_HALF + 0.75)) bales.push({ x: p.x, y: p.y, z: p.z, yaw: site.yawAt(wrap(s)) + Math.PI / 2 + yaw + (rand() - 0.5) * 0.12, color: pick([0xffffff, 0xf3e6c8, 0xe6d6b0]) });
  };
  const wall = (s0: number, s1: number, side: 1 | -1, y = 0.09): void => {
    const n = Math.floor((s1 - s0) / 1.06);
    for (let i = 0; i < n; i++) {
      const s = s0 + ((i + 0.5) * (s1 - s0)) / n;
      if (i % 13 === 12) continue; // passage
      bale(s, side * (W + 0.68), y);
      if (i % 13 > 3 && i % 13 < 9) bale(s + 0.5, side * (W + 0.7), y + 0.5);
    }
  };
  /** Pyramide : trois, deux, une. */
  const pile = (s: number, lat: number, y = 0.09): void => {
    for (const [a, h] of [[-1.06, 0], [0, 0], [1.06, 0], [-0.53, 0.5], [0.53, 0.5], [0, 1]] as const) bale(s + a, lat, y + h);
  };
  const Ls = L;
  // repères : place, Himmelstraße, forêt, tour (entrée, dos, marches), bouts de l'Ulmenstraße
  const at = (x: number, z: number): number => site.sAt([x, z]);
  const [sq0, sq1, hi0, hi1] = [site.sAt(SOUTH.at(118)), at(-160, 113), at(-196, -28), at(-60, -43)];
  const [w0, back, foot] = [at(415, -214), site.sAt(park(-39, 0)), site.sAt(park(30, -29))];
  for (const [a, b, side] of [[Ls - 122, Ls - 62, -1], [Ls - 122, Ls - 82, 1], [Ls - 34, Ls - 3, -1], [Ls - 34, Ls - 3, 1], [4, 58, -1], [4, 48, 1], [w0 + 10, w0 + 64, -1], [w0 + 12, w0 + 62, 1], [sq0, sq1, -1], [sq0 + 6, sq1 - 14, 1]] as const) {
    wall(a, b, side);
    spectators(a + 1, b - 1, side);
  }
  for (const e of [-1, 1] as const) spectators(hi0, hi1, e, 1, 2.6, 0.06);
  spectators(back - 34, back + 34, 1, 2, 1.5, 0);
  spectators(foot - 4, foot + 26, 1, 1, 1.7, 0);
  wall(back - 36, back + 36, 1, 0);
  wall(foot - 6, foot + 24, 1, 0);

  for (const [s, lat, y] of [[back - 46, 9.4, 0], [back + 46, 9.4, 0], [foot + 34, 9.4, 0], [sq1 + 12, -9.3, 0.09], [sq1 + 26, -9.3, 0.09], [hi0 - 8, -9.4, 0.06], [w0 + 74, 9.3, 0.09], [L - 74, 9.3, 0.09], [L - 125, -9.3, 0.09]] as const) pile(s, lat, y);

  // --- Commissaires, perchés sur une botte, drapeau à damier
  const marshal = (s: number, lat: number, y = 0.09): void => {
    bale(s, lat, y);
    person(roadside(s, lat, lat > 0 ? 0.5 : -0.5, y + 0.5), 0, 0, 0, 0, 'sign', { cloth: 0xf3efe2, pants: 0xf3efe2, cap: 0xf3efe2, flag: 'checker' });
  };
  for (const [s, lat, y] of [[7.5, -9.6, 0.09], [7.5, 9.6, 0.09], [52, 9.4, 0.09], [sq0 - 6, -9.6, 0.09], [hi0 - 4, 9.6, 0.06], [hi1 + 4, -9.6, 0.06], [w0 + 6, 9.6, 0.09], [back - 40, 9.5, 0], [foot + 29, 9.6, 0], [L - 128, 9.6, 0.09], [L - 56, -9.6, 0.09]] as const) marshal(s, lat, y);

  // --- Arche de départ, peinte à la main
  {
    const k = duos.start;
    const p = site.on(1.2, 0);
    const m = frame(p.x, p.y, p.z, site.yawAt(1.2) + Math.PI);
    for (const x of [-8.75, 8.75]) {
      for (let i = 0; i < 8; i++) k.c.put(m, k.c.box, x, 0.7 + i * 1.4, 0, 0.46, 1.4, 0.46, i % 2 ? 0xa82f24 : CREAM);
      for (const z of [-1, 1]) k.c.put(m, k.c.box, x, 1.3, z * 0.75, 0.16, 2.9, 0.16, WOOD, 0, z * -0.5);
      k.c.put(m, k.c.cyl, x, 11.7, 0, 0.07, 1.1, 0.07, WOOD);
      k.c.put(m, k.c.ico, x, 12.3, 0, 0.26, 0.26, 0.26, 0xf0b429);
    }
    const h = 17 / (1024 / 150);
    const y = OVER_ROAD + 0.2 + h / 2;
    k.c.put(m, k.c.box, 0, y, 0, 17.9, h + 0.24, 0.24, WOOD);
    signs.add(k.c.child(m, 0, y, 0.14), 17, 'start');
    signs.add(k.c.child(m, 0, y, -0.14, Math.PI), 17, 'fahrt');
    over.push({ s: 1.2, clear: y - h / 2 - 0.12 });
  }

  // --- Fanions d'un trottoir à l'autre
  const strings = new PropKit();
  const tones = FLAGS.map((h) => new THREE.Color(h));
  const bunting = (s: number): void => {
    const top = OVER_ROAD + 1.75;
    const [a, b] = [-1, 1].map((e) => site.on(wrap(s), e * (W + 1.75)));
    for (const e of [a, b]) {
      strings.put(new THREE.Matrix4(), strings.box, e.x, e.y + top / 2, e.z, 0.13, top, 0.13, CREAM);
      strings.put(new THREE.Matrix4(), strings.box, e.x, e.y + top + 0.08, e.z, 0.26, 0.2, 0.26, 0xc8392c);
    }
    const dir = b.clone().sub(a).setY(0).normalize();
    const front = new THREE.Vector3(-dir.z, 0, dir.x);
    const at = (f: number): THREE.Vector3 => a.clone().lerp(b, f).setY(a.y + top - 0.05 - Math.sin(f * Math.PI) * 0.85);
    const n = 16;
    let low = Infinity;
    for (let i = 0; i < n; i++) {
      const [u, w] = [at(i / n), at((i + 1) / n)];
      const tip = u.clone().add(w).multiplyScalar(0.5).setY(Math.min(u.y, w.y) - 0.72);
      for (const q of [front, front.clone().negate()]) {
        strings.batch.tri(u, w, tip, tones[(i + over.length * 2) % tones.length], q);
        strings.batch.tri(u, w, w.clone().setY(w.y + 0.05), tones[3], q);
      }
      low = Math.min(low, tip.y - a.y);
    }
    over.push({ s: wrap(s), clear: low });
  };
  for (const s of [-113, -95, -77, -34, -16, 17, 33, 49, sq0 + 10, sq0 + 34, sq0 + 58, hi0 + 10, hi0 + 32, hi0 + 54, hi0 + 76, w0 + 16, w0 + 34, w0 + 52, back - 28, back, back + 28, foot + 8]) bunting(s);
  yield;

  // --- Voitures d'autrefois garées dans les rues, à la place des voitures d'aujourd'hui
  let parked = 0;
  site.cars.forEach((c, i) => {
    // moins de voitures qu'en semaine, surtout loin de la fête
    const zone = zoneOf(c.x, c.z);
    if (zone === 'foret' && site.sAt([c.x, c.z]) < w0 + 76) return;
    if (zone !== 'start' && zone !== 'place' && i % (zone === 'himmel' ? 9 : 7)) return;
    parked++;
    const [body, roof] = STREET_COLORS[(i * 3 + 1) % STREET_COLORS.length];
    const m = frame(c.x, c.y ?? 0, c.z, c.yaw ?? 0).scale(new THREE.Vector3(0.97, 0.97, 0.97));
    STREET_MODELS[(i * 2 + (i >> 2)) % 3](duos[zone], m, { body, roof });
  });
  yield;

  // --- Paddock, chronométrage, pelouse
  const place = (k: Duo): Place => ({ k, signs, rand, person, roadside, onPark, frame });
  const legs = paddock(place(duos.foret), (u) => w0 + 10 + u);
  dials.push(...timing(place(duos.tour)));
  const digits = scoreboard(place(duos.pelouse));
  wurst(place(duos.pelouse));
  market(place(duos.pelouse));
  const band = jazzStage(place(duos.pelouse));
  const scope = telescope();
  {
    const [x, z] = park(4, 27.2);
    scope.position.set(x, TERRACE + 1.25, z);
  }
  // public du parvis (en haut du mur), de la pelouse et du demi-tour
  for (let l = -20; l < 23; l += 1.1 + rand() * 0.5) if (Math.abs(l - 1) > 2) person(onPark(-28.6 + rand() * 0.8, l, [-1, 0], TERRACE), 0, 0, 0, (rand() - 0.5) * 0.7, rand() < 0.4 ? 'cheer' : 'idle');
  for (let s = -21; s < -2; s += 1.1 + rand() * 0.5) person(onPark(s, 27.9 + rand() * 0.6, [0, 1], TERRACE), 0, 0, 0, (rand() - 0.5) * 0.7, rand() < 0.4 ? 'cheer' : 'idle');
  yield;
  for (const e of [-1, 1] as const)
    for (let s = 91; s < 170; s += 1.4 + rand() * 2.2) {
      const [x, z] = park(s, e * (ALLEY - W - 1.45));
      if (occ.at(x, z)) continue;
      const flag = rand() < 0.3;
      person(onPark(s, e * (ALLEY - W - 1.45), [0, e]), 0, 0, 0, (rand() - 0.5) * 0.8, flag ? 'sign' : rand() < 0.4 ? 'cheer' : 'idle', flag ? { flag: pick(FLAGS) } : {});
    }

  // --- La famille : la voiture bouge, le voyage n'avance pas
  const family = new THREE.Group();
  family.name = `${N}famille`;
  const figures = new FigureKit(clock, true);
  const start = site.on(FAMILY.s, FAMILY.lat, 0.12);
  const heading = site.yawAt(FAMILY.s);
  {
    const k: Duo = { c: new PropKit(), d: new PropKit() };
    const m = new THREE.Matrix4();
    roadster(k, m, { body: 0x5f9a94, roof: 0xb5653a });
    // bagages, parapluie, cage à oiseau : tout le salon est du voyage
    k.c.put(m, k.c.box, 0, 1.06, -1.42, 1, 0.34, 0.5, LEATHER);
    k.c.put(m, k.c.box, 0.12, 1.36, -1.42, 0.72, 0.28, 0.44, 0x3f6a5c);
    k.c.put(m, k.c.cyl, -0.28, 1.68, -1.42, 0.17, 0.36, 0.17, 0xf0b429);
    k.c.put(m, k.c.cone8, -0.28, 1.94, -1.42, 0.18, 0.18, 0.18, 0xf0b429);
    for (const y of [1.08, 1.36]) k.d.put(m, k.d.box, 0.1, y, -1.42, 0.06, 0.36, 0.53, 0x2a1a10);
    // fumée de capot figée : trois boules
    for (const [x, y, z, r] of [[0.1, 1.2, 1.3, 0.16], [-0.06, 1.46, 1.22, 0.22], [0.12, 1.78, 1.1, 0.28]] as const) k.c.put(m, k.c.ico, x, y, z, r, r, r, 0xe4e2da);
    const car = k.c.build();
    const trim = k.d.build();
    const { geo } = sortByReach(car, trim, () => -10);
    const mesh = new THREE.Mesh(geo, track.materials.structure);
    mesh.name = `${N}famille:voiture`;
    mesh.castShadow = true;
    compactMesh(mesh);
    family.add(mesh);
    k.c.dispose();
    k.d.dispose();
    const crew: FigureSpec[] = [];
    const add = (x: number, y: number, z: number, yaw: number, pose: Pose, cloth: number, cap: number, scale: number, walk = 0): void =>
      void crew.push({ pose, walk, x, y, z, yaw, phase: rand(), look: { cloth, pants: pick([0x3a3f47, 0x5c4a38]), hair: cap, skin: pick([0xf0c8a4, 0xd9a37a]), scale } });
    add(-0.42, 0, -2.62, 0.05, 'banner', 0xb8443a, 0x6b5540, 1.06, 0.7);
    add(0.32, 0, -2.6, -0.05, 'banner', 0xe0a52e, 0x7a3b33, 0.98, 0.7);
    add(-0.02, 0, -3.5, 0, 'banner', 0x4f7fb8, 0x8a7a5c, 0.66, 0.9);
    add(1.32, 0, -0.95, -0.25, 'banner', 0x7a6a9a, 0xa89468, 0.72, 0.9);
    add(0.02, 0.1, -0.55, 0, 'cheer', 0xd98fa0, 0xf6ead0, 0.92); // la grand-mère au volant salue
    const set = figures.build(`${N}famille:pousseurs`, crew, 'oldtimer', crew.length, false, 6, PEOPLE_VIEW).mesh;
    // ceux qui poussent se penchent
    const lean = new THREE.Matrix4();
    const q = new THREE.Matrix4();
    crew.forEach((f, i) => {
      if (f.pose !== 'banner') return;
      set.getMatrixAt(i, q);
      set.setMatrixAt(i, q.multiply(lean.makeRotationX(0.3)));
    });
    family.add(set);
  }
  family.position.copy(start);
  family.rotation.y = heading;

  // --- Fumigènes du dernier tour, derrière les bordures
  const smokeSources: SmokeSource[] = [];
  const cans: ReadonlyArray<readonly [s: number, side: 1 | -1, y: number]> = [[-70, -1, 0], [-18, -1, 0], [-14, 1, 0], [34, 1, 0], [12, -1, 0], [12, 1, 0], [52, -1, 0], [sq0 + 12, -1, 0], [sq0 + 50, -1, 0], [w0 + 30, 1, 0], [w0 + 60, -1, 0], [back - 20, 1, 0], [back + 20, 1, 0], [foot + 14, 1, 0], [site.sAt(park(130, -ALLEY)), 1, 0], [at(403, 100), 1, 0], [at(270, 239), 1, 0], [site.sAt(ULMEN.at(20)), -1, 0]];
  cans.forEach(([s, side], i) => {
    const p = site.on(wrap(s), side * (W + 3.3));
    if (!site.free(p.x, p.z, W + 2.8)) return;
    const q = site.on(wrap(s), side * (W + 4.3));
    const k = duos[zoneOf(p.x, p.z)];
    k.c.put(frame(p.x, p.y, p.z, 0), k.c.cyl, 0, 0.32, 0, 0.13, 0.6, 0.13, FLAGS[i % 3]);
    smokeSources.push({ x: p.x, y: p.y + 0.6, z: p.z, ox: q.x - p.x, oz: q.z - p.z, color: [0xe8604c, 0xf5c25a, 0x5fb8b0, 0xf6ead0][i % 4] });
  });

  // --- Maillages
  const add = <T extends THREE.Object3D>(o: T): T => {
    o.userData.bankAware = true;
    track.decor.add(o);
    return o;
  };
  // quartiers cachés par les immeubles vus des rues voisines : rien n'est dessiné au-delà de HIDDEN m du bord de la zone
  const ball = new THREE.Sphere();
  const near = (o: THREE.Mesh, zone: Zone): void => {
    const reach = HIDDEN[zone];
    if (reach === undefined) return;
    if (o instanceof THREE.InstancedMesh) {
      o.computeBoundingSphere();
      ball.copy(o.boundingSphere ?? ball.makeEmpty());
    } else {
      o.geometry.computeBoundingSphere();
      ball.copy(o.geometry.boundingSphere!);
    }
    add(cullBeyond(o, ball.center.x, ball.center.z, ball.radius + reach)).name = `${N}quartier:${zone}`;
  };
  for (const zone of ZONES) {
    yield;
    const { c, d } = duos[zone];
    const core = c.build();
    yield;
    if (core.getAttribute('position')) {
      const { geo, ends } = sortByReach(core, d.build(), (x, z) => (zoneOf(x, z) === 'tour' && toPark(x, z)[0] < 20 ? TERRACE : 0));
      const mesh = new THREE.Mesh(geo, track.materials.structure);
      mesh.name = `${N}stands:${zone}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      compactMesh(mesh);
      drawByRange(mesh, ends);
      add(mesh);
      near(mesh, zone);
    }
    c.dispose();
    d.dispose();
    yield;
    for (const [list, name, gear] of [[caps[zone], 'foule', 'oldtimer'], [scarves[zone], 'foulards', 'none']] as const) {
      if (!list.length) continue;
      const mixed = list.map((f, k) => ({ f, k: (k * 0.618034) % 1 })).sort((a, b) => a.k - b.k).map(({ f }) => f); // l'éclaircir se fait partout pareil
      const mesh = figures.build(`${N}${name}:${zone}`, mixed, gear, Math.ceil(mixed.length * 0.4), false, undefined, PEOPLE_VIEW).mesh;
      thin(mesh);
      add(mesh);
      near(mesh, zone);
    }
  }
  const straw = instances('paille', baleGeometry(), bales);
  straw.name = `${N}paille`;
  add(straw);
  for (const part of splitInstances(straw, 520)) {
    part.userData.bankAware = true;
    within(part, STRAW_VIEW);
  }
  const lines = new THREE.Mesh(strings.build(), track.materials.structure);
  lines.name = `${N}fanions`;
  add(lines);
  cullByRange(lines, 40);
  compactMesh(lines);
  strings.dispose();
  add(signs.build(`${N}panneaux`));
  const board = new FlipBoard(`${N}chiffres`, digits.frames, digits.w, digits.h, signs.map);
  add(board.mesh);
  add(buildHands(`${N}aiguilles`, dials, clock.uT));
  add(buildFlags(`${N}drapeaux`, flags, clock.uT, uFin, clock.uCalm));
  add(figures.build(`${N}jazz`, band, 'stick', band.length, false, undefined, PEOPLE_VIEW).mesh);
  for (const [o, name] of [[scope, 'lunette'], [legs.mesh, 'jambes']] as const) {
    o.name = `${N}${name}`;
    o.material = track.materials.structure;
    o.castShadow = true;
    compactMesh(o);
    add(o);
  }
  add(family);
  const smoke = buildSmoke(smokeSources, clock);
  smoke.name = `${N}fumigenes`;
  smoke.visible = false;
  const puffs = smoke.onBeforeRender;
  smoke.onBeforeRender = (...a) => {
    puffs.apply(smoke, a);
    smoke.count = Math.ceil(smoke.count * uFin.value);
  };
  add(smoke);

  // --- Horloge de course
  const scopeYaw = yawOf(onPark(4, 27, [0, 1]));
  const legsAt = legs.mesh.position.clone();
  const slide = new THREE.Vector3(0, 0, 1).applyMatrix4(new THREE.Matrix4().makeRotationY(legs.mesh.rotation.y));
  let calmAt = -1;
  track.addUpdater((_dt, time) => {
    if (time < calmAt && time > calmAt - 2) return;
    clock.uCalm.value = reducedMotionActive() ? 0.35 : 1;
    calmAt = time + 1;
  });
  track.updateShow = (time, leadLaps, laps) => {
    clock.uT.value = time;
    uFin.value = finaleAt(leadLaps, laps);
    smoke.visible = uFin.value > 0;
    boardAt(board.digits, time, leadLaps, laps);
    const d = pushAt(time);
    family.position.set(start.x + Math.sin(heading) * d, start.y, start.z + Math.cos(heading) * d);
    scope.rotation.y = scopeYaw + 0.55 * Math.sin(time * 0.35);
    legs.mesh.position.copy(legsAt).addScaledVector(slide, 0.07 * Math.sin(time * 1.1));
  };
  track.updateShow(0, 0, 3);
  return { people: people + 5 + band.length, bales: bales.length, parked, over, signs: signs.placed, board, family, smoke, smokeSources, finale: uFin };
}

/** Botte de paille de 1,04 × 0,5 × 0,5 m, deux liens sombres ; le dessous manque (jamais vu). */
function baleGeometry(): THREE.BufferGeometry {
  const b = new PropKit();
  const c = new THREE.Color(STRAW);
  const dark = new THREE.Color(STRAW_DARK);
  const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  const xs = [-0.52, -0.3, -0.24, 0.24, 0.3, 0.52];
  for (let i = 0; i < 5; i++) {
    const [x0, x1] = [xs[i], xs[i + 1]];
    const col = i % 2 ? dark : c;
    b.batch.quad(P(x0, 0.5, -0.25), P(x1, 0.5, -0.25), P(x1, 0.5, 0.25), P(x0, 0.5, 0.25), col, P(0, 1, 0));
    for (const z of [-0.25, 0.25]) b.batch.quad(P(x0, 0, z), P(x1, 0, z), P(x1, 0.5, z), P(x0, 0.5, z), col, P(0, 0, z));
  }
  for (const x of [-0.52, 0.52]) b.batch.quad(P(x, 0, -0.25), P(x, 0, 0.25), P(x, 0.5, 0.25), P(x, 0.5, -0.25), dark, P(x, 0, 0));
  const g = b.build();
  b.dispose();
  return g;
}

/** Lot d'instances fixes : rien au-delà de `view` m du bord. */
function within(mesh: THREE.InstancedMesh, view: number): void {
  const n = mesh.count;
  const { center, radius } = mesh.boundingSphere!;
  mesh.onBeforeRender = (_r, _s, camera) => {
    const e = camera.matrixWorld.elements;
    mesh.count = Math.hypot(e[12] - center.x * mesh.matrixWorld.elements[0], e[14] - center.z) > view + radius ? 0 : n;
  };
  mesh.onBeforeShadow = () => void (mesh.count = n);
}

/** Foule : tout le monde de près, de moins en moins au loin ; ombres : la silhouette la plus simple. */
function thin(mesh: THREE.InstancedMesh): void {
  const base = mesh.onBeforeRender;
  const all = mesh.count;
  const [near, mid, far] = mesh.geometry.userData.ranges as ReadonlyArray<readonly [number, number]>;
  mesh.onBeforeRender = (...a) => {
    base.apply(mesh, a);
    if (mesh.count === 0) return;
    const c = mesh.boundingSphere!;
    const e = a[2].matrixWorld.elements;
    const d = Math.hypot(e[12] - c.center.x * mesh.matrixWorld.elements[0], e[14] - c.center.z) - c.radius;
    mesh.count = Math.ceil(mesh.count * Math.max(0.35, Math.min(1, 1 - (d - 25) / 130)));
    if (d > 2 && mesh.geometry.drawRange.start === near[0]) mesh.geometry.setDrawRange(mid[0], mid[1]);
  };
  mesh.onBeforeShadow = () => {
    mesh.count = all;
    mesh.geometry.setDrawRange(far[0], far[1]);
  };
}
