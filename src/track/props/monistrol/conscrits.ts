/**
 * Monistrol, variante « Fête des conscrits » (DESIGN §7.0.0 quater) : chars à foin tirés par des tracteurs, un par
 * classe d'âge, conscrits qui dansent, tablées, buvettes, fanfare, guirlandes et confettis.
 *
 * Tracé, sol et éléments de jeu sont ceux de Monistrol ; deux chars roulent dans la montée (`conscritsRoute.ts`), seul
 * effet sur la course. Tout le décor fixe est derrière les murets, dans la bande laissée par les façades reculées de
 * `CONSCRITS_SETBACK` ; seules les guirlandes passent au-dessus de la route, à plus de `OVER_ROAD` m.
 *
 * Le décor est coupé en tronçons de `CHUNK` m (chars et tablées, danseurs, foule), simplifiés avec la distance pour
 * chaque caméra. Noms reconnus par le mode Fluide (`render/FluidDecor.ts`).
 */
import * as THREE from 'three';
import type { TrackEnvironment } from '../../../core/types';
import { CONSCRITS_FLOAT_SPEED } from '../../../physics/tuning';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import { mulberry32 } from '../../TrackBuilder';
import { compactMesh } from '../common/compact';
import { cullByRange, splitInstances } from '../common/sectors';
import { bandAt, drawByRange, fanfare, sortByReach } from '../lille/braderie';
import { beerStand, type Duo } from '../lille/braderieStalls';
import { carveWalls } from '../../shortcutHints';
import { friterie } from '../lille/details';
import { PropKit } from '../lille/kit';
import { createClock, FigureKit, randomLook, type FigureSpec, type Pose } from '../paris/manifFigures';
import { bale, hayWagon, MUZZLES, TRACTORS, tractor } from './conscritsChars';
import { Confetti, CONFETTI_COLORS, type Cannon } from './conscritsFx';
import { FloatRoute, ROLLING, RollingFloats, ROUTE } from './conscritsRoute';
import { AGES, CLASSES, FeteSignKit, LINE_RATIO, type Age, type FeteSign } from './conscritsTexts';
import { ROAD_HALF_WIDTH, WALL_HALF_WIDTH } from './layout';
import { worldAt, type DecorCtx } from './shared';
import { PLACE_PAVING_TOP, PLACE_S0, PLACE_S1 } from './town';
import type { Steps } from '../../../core/steps';

/** Recul supplémentaire (m) des façades : la place des chars. */
export const CONSCRITS_SETBACK = 5.2;
/** Hauteur minimale (m) des guirlandes et de l'enseigne au-dessus de la route. */
export const OVER_ROAD = 8.2;
/** Début d'après-midi de fête : le ciel de Monistrol, un peu plus chaud. */
export const CONSCRITS_ENVIRONMENT: TrackEnvironment = {
  skyColor: 0x9fd9f2, fogColor: 0xd8e6df, fogNear: 150, fogFar: 700,
  light: { sunColor: 0xfff0cf, sunIntensity: 2.75, hemiSky: 0xf2f4ee, hemiGround: 0x93866e, hemiIntensity: 1.55 },
};

const W = WALL_HALF_WIDTH;
const CHUNK = 64;
/** Portée (m) de la foule et des danseurs. */
const PEOPLE_VIEW = 110;
/** Bande de fête : la ville, puis les bords de la montée où roulent les chars. */
const TOWN_FROM = -150;
const TOWN_TO = 300;
const WOOD = 0x8a5f38;

export interface ConscritsInfo {
  rolling: RollingFloats;
  route: FloatRoute;
  confetti: Confetti;
  /** Chars garés : abscisse, côté, classe, centre. */
  floats: Array<{ s: number; side: 1 | -1; age: Age; x: number; z: number }>;
  signs: readonly FeteSign[];
  people: number;
  /** Guirlandes : abscisse, hauteur du point le plus bas au-dessus de la route. */
  garlands: Array<{ s: number; clear: number }>;
}

/** Réserve le chemin des chars roulants avant le relief, les vaches et les murets. */
export function prepareConscrits(ctx: DecorCtx): FloatRoute {
  return new FloatRoute(ctx);
}

interface Chunk {
  duo: Duo;
  crew: FigureSpec[];
  crowd: FigureSpec[];
}

export function* addConscrits(ctx: DecorCtx, route: FloatRoute): Steps<ConscritsInfo> {
  const { spline: sp, L, track } = ctx;
  const rand = mulberry32(43120);
  const clock = createClock();
  yield;
  const signKit = new FeteSignKit();
  yield;
  const signs = signKit.batch();
  const wrap = (s: number): number => ((s % L) + L) % L;
  const chunks = new Map<number, Chunk>();
  const chunkAt = (s: number): Chunk => {
    const k = Math.floor(wrap(s) / CHUNK);
    let c = chunks.get(k);
    if (!c) chunks.set(k, (c = { duo: { c: new PropKit(), d: new PropKit() }, crew: [], crowd: [] }));
    return c;
  };
  const cannons: Cannon[] = [];
  const garlands: ConscritsInfo['garlands'] = [];
  const floats: ConscritsInfo['floats'] = [];
  const busy: Array<readonly [side: number, from: number, to: number]> = [];

  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const v = new THREE.Vector3();

  /** Sol sous un point : dallage de la place ou relief. */
  const ground = (x: number, z: number): number => {
    const h = ctx.height(x, z);
    const pr = sp.project(v.set(x, 0, z));
    const s = pr.t > 0.5 ? pr.t * L - L : pr.t * L;
    if (pr.lateral < W + 0.5 || pr.lateral > W + 17.4 || s < PLACE_S0 || s > PLACE_S1) return h;
    return Math.max(h, sp.baseY(wrap(s < 0 ? PLACE_S0 / 2 : PLACE_S1 / 2)) + PLACE_PAVING_TOP + 0.02);
  };
  /** Repère au bord de la piste, posé au sol, +z vers la route. */
  const roadside = (s: number, lat: number): THREE.Matrix4 => {
    const q = worldAt(ctx, wrap(s), lat, new THREE.Vector3());
    sp.frameAt(wrap(s), p, t, r);
    const z = r.clone().multiplyScalar(lat >= 0 ? -1 : 1);
    const x = new THREE.Vector3(0, 1, 0).cross(z);
    return new THREE.Matrix4().makeBasis(x, new THREE.Vector3(0, 1, 0), z).setPosition(q.x, ground(q.x, q.z), q.z);
  };
  const yawOf = (m: THREE.Matrix4): number => Math.atan2(m.elements[8], m.elements[10]);
  /** Hauteur dont la chaussée relevée dépasse le bas-côté. */
  const raised = (s: number, lat: number): number => sp.bankOffset(sp.bankTanAt(wrap(s)), lat);

  // --- Les gens
  let people = 0;
  const villager = (c: Chunk, m: THREE.Matrix4, x: number, y: number, z: number, yaw: number, pose: Pose, scale = 1): void => {
    v.set(x, y, z).applyMatrix4(m);
    const [vx, vy, vz] = [v.x, v.y, v.z];
    if (Math.abs(sp.lateralOf(vx, vz)) < W + 0.85) return;
    const look = randomLook(rand);
    c.crowd.push({ pose, look: { ...look, scale: look.scale * scale }, x: vx, y: y === 0 ? ground(vx, vz) : vy, z: vz, yaw: yawOf(m) + yaw, phase: rand() });
    people++;
  };
  /** Petit groupe derrière le muret, tourné vers la route. */
  const group = (s: number, side: number, n: number, depth = 2): void => {
    const c = chunkAt(s);
    const m = roadside(s, side * (W + 1.15));
    for (let i = 0; i < n; i++) {
      const row = i % depth;
      villager(c, m, (i - n / 2) * (0.85 / depth) * 1.35 + rand() * 0.3, 0, -row * 0.95 - rand() * 0.2, (rand() - 0.5) * 0.9, rand() < 0.45 ? 'cheer' : rand() < 0.4 ? 'fist' : 'idle', rand() < 0.2 ? 0.66 : 1);
    }
  };

  // --- Les chars garés
  const free = (side: number, from: number, to: number): boolean => !busy.some(([q, a, b]) => q === side && from < b && to > a);
  const clear = (x: number, z: number, lo: number, hi: number): boolean => {
    const l = Math.abs(sp.lateralOf(x, z));
    return l > W + lo && l < W + hi;
  };
  const placeFloat = (s: number, side: 1 | -1, age: Age, tone: number): boolean => {
    const lat = side * (W + 2.75);
    if (!free(side, s - 7.4, s + 7.4) || raised(s, side * W) > 0.45) return false;
    const c = worldAt(ctx, wrap(s), lat, new THREE.Vector3());
    sp.frameAt(wrap(s), p, t, r);
    const fwd = t.clone();
    const at = (d: number): THREE.Vector3 => {
      const q = c.clone().addScaledVector(fwd, d);
      return q.setY(ground(q.x, q.z));
    };
    for (const d of [-6.8, 0, 6.8]) for (const w of [-1.25, 1.25]) {
      const q = c.clone().addScaledVector(fwd, d).addScaledVector(r, w);
      if (!clear(q.x, q.z, 0.7, 6.4)) return false;
    }
    const frame = (back: number, front: number): THREE.Matrix4 => {
      const a = at(back);
      const z = at(front).sub(a).normalize();
      const x = new THREE.Vector3(0, 1, 0).cross(z).normalize();
      return new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z).setPosition(a);
    };
    const q = chunkAt(s);
    // plateau à l'arrière (on lit l'âge en arrivant), tracteur devant ; le char entier est centré sur `s`
    const wagon = frame(-4.55, 2.85);
    const roadSide = side > 0 ? 1 : -1; // +x local est à gauche de la marche
    const crew = hayWagon(q.duo, signs, wagon, { age, roadSide, turn: 0.42 }, rand);
    tractor(q.duo, frame(3.95, 6), TRACTORS[tone % TRACTORS.length], age);
    const yaw = Math.atan2(fwd.x, fwd.z);
    for (const f of crew) {
      v.set(f.x, f.y, f.z).applyMatrix4(wagon);
      q.crew.push({ ...f, x: v.x, y: v.y, z: v.z, yaw: f.yaw + yaw });
      people++;
    }
    for (const [x, y, z] of MUZZLES) {
      v.set(x, y, z).applyMatrix4(wagon);
      const k = x * roadSide > 0 ? 1.6 : -0.6; // surtout vers la route
      cannons.push({ x: v.x, y: v.y, z: v.z, vx: -r.x * side * k, vz: -r.z * side * k, car: -1 });
    }
    busy.push([side, s - 7.4, s + 7.4]);
    floats.push({ s: wrap(s), side, age, x: c.x, z: c.z });
    return true;
  };

  // près du départ d'abord : on les voit tous depuis la grille ; puis la descente, l'arrivée du château
  let tone = 0;
  for (const [s, side, age] of [[14, 1, 20], [12, -1, 30], [31, -1, 40], [50, -1, 90], [58, 1, 50], [-19, -1, 60], [-22, 1, 70]] as const) placeFloat(s, side, age, tone++);
  yield;
  const rest: Age[] = [80, 30, 60, 20, 90, 40, 70, 50];
  let next = 0;
  for (const [from, to] of [[74, TOWN_TO - 8], [TOWN_FROM + 20, -34]] as const)
    for (let s = from, k = 0; s < to; s += 6) {
      const side = k % 2 ? -1 : 1;
      if (!placeFloat(s, side, rest[next % rest.length], tone) && !placeFloat(s, -side as 1 | -1, rest[next % rest.length], tone)) continue;
      next++;
      tone++;
      k++;
      s += 20;
    }
  yield;

  // --- La fanfare du village, à droite du départ
  {
    const m = roadside(33, W + 3.4);
    const q = chunkAt(33);
    m.multiply(new THREE.Matrix4().makeTranslation(2.2, 0, 0));
    q.duo.c.span(m, -7.2, 2.8, 0, 0.7, -2.3, 1.2, WOOD);
    q.duo.c.span(m, -7.25, 2.85, 0.5, 0.74, -2.35, 1.27, CLASSES[40]);
    const band = fanfare(q.duo, m, rand, clock, 'monistrol:conscrits:fanfare');
    track.decor.add(band);
    track.orchestra = bandAt('Les Cuivres enrhumés', m);
    const f = q.duo.c.child(m, -2.2, 3.7, -2.2);
    q.duo.c.put(f, q.duo.c.box, 0, 0, -0.06, 7.2, 0.98, 0.1, WOOD);
    signs.add(f, 7, 'fanfare');
    for (const x of [-3.3, 3.3]) q.duo.c.put(f, q.duo.c.box, x, -1.6, -0.1, 0.12, 3.6, 0.12, WOOD);
    busy.push([1, 24.5, 41.5]);
  }

  // --- Tablées, buvettes, groupes : on remplit la bande
  const table = (s: number, lat: number, w: number): void => {
    const q = chunkAt(s);
    const m = roadside(s, lat);
    const { c, d } = q.duo;
    const cloth = CLASSES[AGES[Math.floor(rand() * AGES.length)]];
    c.put(m, c.box, 0, 0.78, 0, w, 0.06, 0.95, 0xfffaf0);
    for (const z of [-0.48, 0.48]) c.put(m, c.box, 0, 0.6, z, w, 0.34, 0.02, 0xfffaf0);
    c.put(m, c.box, 0, 0.815, 0, w, 0.02, 0.3, cloth);
    for (const z of [-0.95, 0.95]) c.put(m, c.box, 0, 0.45, z, w, 0.06, 0.3, WOOD);
    for (let i = 0; i < w / 0.8; i++) {
      const x = -w / 2 + 0.4 + i * 0.8;
      for (const z of [-0.3, 0.3]) d.put(m, d.cyl, x, 0.83, z, 0.15, 0.03, 0.15, i % 3 ? 0xf3efe4 : 0xd9b250);
      if (i % 2) d.put(m, d.cyl, x + 0.3, 0.98, 0, 0.05, 0.32, 0.05, [0x2f6b45, 0xb8352b, 0xf2b52b][i % 3]);
      else d.put(m, d.box, x + 0.3, 0.88, 0.05, 0.42, 0.1, 0.12, 0xc98a3e, 0.4);
      // les convives : assis, la nappe et le banc cachent leurs jambes
      if (rand() < 0.85) villager(q, m, x, -0.36, -0.86, 0, rand() < 0.3 ? 'cheer' : rand() < 0.5 ? 'snack' : 'idle');
      if (rand() < 0.6) villager(q, m, x + 0.1, -0.36, 0.86, Math.PI, rand() < 0.5 ? 'snack' : 'idle');
    }
  };
  const board = (q: Chunk, m: THREE.Matrix4, y: number, z: number, w: number, id: FeteSign): void => {
    const f = q.duo.c.child(m, 0, y, z);
    q.duo.c.put(f, q.duo.c.box, 0, 0, -0.05, w + 0.14, w / LINE_RATIO + 0.14, 0.08, WOOD);
    signs.add(f, w, id);
    for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) q.duo.c.put(m, q.duo.c.box, x, y / 2, z - 0.1, 0.09, y, 0.09, WOOD);
  };
  const buvette = (s: number, side: number, id: FeteSign): void => {
    const q = chunkAt(s);
    const m = roadside(s, side * (W + 3.6));
    beerStand(q.duo, m, 4, rand);
    board(q, m, 3.1, 0.8, 4.6, id);
    villager(q, m, 0.3, 0, -1.4, 0, 'idle');
    for (const x of [-1.6, -0.6, 0.5, 1.5]) villager(q, m, x, 0, 1.45, Math.PI + (rand() - 0.5), rand() < 0.5 ? 'cheer' : 'snack');
  };
  const straw = (s: number, side: number): void => {
    const q = chunkAt(s);
    const m = roadside(s, side * (W + 2.7));
    for (const [x, y, z] of [[-1.1, 0, 0], [0, 0, 0.1], [1.1, 0, 0], [-0.55, 0.48, 0], [0.55, 0.48, 0.05], [0, 0.96, 0]] as const) bale(q.duo, m, x, y, z, (rand() - 0.5) * 0.2);
    villager(q, m, 0, 1.44, 0, 0, 'cheer', 0.7);
    villager(q, m, -1.2, 0.5, 0.05, 0.2, 'fist', 0.7);
    for (const x of [-2.1, 2.1]) villager(q, m, x, 0, 0.6, (rand() - 0.5) * 0.6, 'cheer');
  };
  yield;
  type Item = 'table' | 'group' | 'buvette' | 'straw' | 'fries';
  const WIDTH: Record<Item, number> = { table: 7.4, group: 5, buvette: 5.2, straw: 5, fries: 7.6 };
  const ORDER: readonly Item[] = ['group', 'table', 'group', 'buvette', 'group', 'straw', 'table', 'group', 'fries', 'group'];
  const boards: readonly FeteSign[] = ['buvette', 'saucisse', 'bal', 'voisins', 'tablee'];
  let count = 0;
  for (const side of [1, -1] as const) {
    let k = side > 0 ? 0 : 4;
    for (let s = TOWN_FROM; s < TOWN_TO; ) {
      let item = ORDER[k % ORDER.length];
      const fits = (it: Item): boolean => {
        const w = WIDTH[it];
        if (!free(side, s, s + w)) return false;
        if (it === 'group') return true;
        if (raised(s + w / 2, side * W) > 0.6) return false;
        const lo = it === 'table' ? 1 : 0.8;
        for (const u of [0, 0.5, 1]) for (const d of [2, 4.6]) {
          const q = worldAt(ctx, wrap(s + w * u), side * (W + d), new THREE.Vector3());
          if (!clear(q.x, q.z, lo, 6.2)) return false;
        }
        return true;
      };
      if (!fits(item)) item = 'group';
      if (!fits(item) || Math.abs(s + 2.5) < 4) {
        s += 1;
        continue;
      }
      const mid = s + WIDTH[item] / 2;
      if (item === 'table') table(mid, side * (W + 3), 7);
      else if (item === 'buvette') buvette(mid, side, boards[count++ % boards.length]);
      else if (item === 'straw') straw(mid, side);
      else if (item === 'fries') {
        const q = chunkAt(mid);
        const m = roadside(mid, side * (W + 3.4));
        friterie(q.duo.c, m);
        for (const x of [-1.2, 0.3, 1.5]) villager(q, m, x, 0, 2, Math.PI + rand() - 0.5, 'snack');
      } else group(mid, side, 6, 2);
      s += WIDTH[item] + 0.4;
      k++;
    }
  }
  yield;
  // seconds rangs sur la place, derrière les chars et la fanfare
  for (const [s, d] of [[14, 7.6], [24, 7.6], [37, 7.8], [28, 11.4]] as const) table(s, W + d, 7);
  for (const s of [6, 21, 43]) group(s, 1, 5, 2);

  // --- La montée : spectateurs, bottes, hangars
  for (let s: number = ROUTE.join - 26; s < ROUTE.leave + 30; s += 11)
    for (const side of [-1, 1] as const) {
      if (side > 0 && route.gates.some((g) => s > g.s0 - 5 && s < g.s1 + 5)) continue;
      if (raised(s, side * W) > 0.6) continue;
      if (Math.floor(s / 11) % 3 === 0) straw(s, side);
      else group(s, side, 5, 1);
    }
  route.barns.forEach((b, i) => {
    const q = chunkAt(i === 0 ? ROUTE.door0 - 8 : ROUTE.door1 + 8);
    const { c } = q.duo;
    const m = b.frame;
    const h = 6.3;
    const hw = 2.9;
    const door = b.out ? b.length / 2 : -b.length / 2;
    for (const x of [-hw, hw]) c.put(m, c.box, x, h / 2 - 1, 0, 0.2, h + 2, b.length, 0xa9794a);
    for (const x of [-hw, hw]) for (let z = -b.length / 2 + 1.5; z < b.length / 2; z += 3) c.put(m, c.box, x * 1.03, h / 2, z, 0.2, h, 0.2, WOOD);
    c.put(m, c.box, 0, h / 2 - 1, -door, hw * 2, h + 2, 0.2, 0xa9794a);
    c.put(m, c.box, 0, 0.02, 0, hw * 2, 0.04, b.length, 0xc9a45a);
    // dedans, il fait sombre : le char y disparaît
    c.put(m, c.box, 0, h - 0.03, 0, hw * 2, 0.06, b.length - 0.3, 0x3b2a1c);
    for (const x of [-hw + 0.14, hw - 0.14]) c.put(m, c.box, x, h / 2, 0, 0.06, h, b.length - 0.3, 0x5d432b);
    c.put(m, c.box, 0, h / 2, -door + Math.sign(door) * 0.14, hw * 2 - 0.3, h, 0.06, 0x4a3422);
    // linteau : le sommet du panneau d'âge passe dessous
    c.put(m, c.box, 0, h - 0.15, door, hw * 2 + 0.2, 0.3, 0.3, WOOD);
    c.gable(m, 0, h, 0, hw * 2 + 1.2, 1.7, b.length + 1.2, 0xb4522f);
    const f = c.child(m, 0, h + 0.55, door + Math.sign(door) * 0.72, door > 0 ? 0 : Math.PI);
    c.put(f, c.box, 0, 0, -0.05, 3.7, 0.6, 0.08, WOOD);
    signs.add(f, 3.6, 'hangar');
  });
  // chemin de paille entre les hangars et la route
  {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const u = new THREE.Vector3();
    const c = new THREE.Color(0xc2a468);
    for (let d = 0; d + 2 < route.length; d += 2) {
      if (route.lateralAt(d) < W - 0.5 || route.lateralAt(d + 2) < W - 0.5) continue;
      route.at(d, a);
      route.at(d + 2, b);
      u.set(b.z - a.z, 0, a.x - b.x).setLength(1.7);
      const q = chunkAt(sp.project(a).t * L).duo.c;
      const P = (o: THREE.Vector3, k: number): THREE.Vector3 => {
        const e = o.clone().addScaledVector(u, k);
        const pr = sp.project(e); // sur le bord de piste, le ruban suit le dévers
        return e.setY((pr.lateral < W ? sp.surfaceY(pr.t * L, pr.lateral) : o.y) + 0.03);
      };
      q.batch.quad(P(a, -1), P(a, 1), P(b, 1), P(b, -1), c, new THREE.Vector3(0, 1, 0));
    }
  }

  // --- Enseigne du portique et guirlandes entre les maisons
  {
    const q = chunkAt(1);
    sp.frameAt(0, p, t, r);
    const m = new THREE.Matrix4().makeRotationY(Math.atan2(-t.x, -t.z)).setPosition(p.x - t.x * 0.1, p.y + OVER_ROAD + 1.1, p.z - t.z * 0.1);
    q.duo.c.put(m, q.duo.c.box, 0, 0, -0.1, 14.3, 14 / LINE_RATIO + 0.3, 0.16, 0xffc928);
    signs.add(m, 14, 'fete');
    for (const x of [-6, 6]) q.duo.c.put(m, q.duo.c.box, x, -1.1, -0.12, 0.2, 0.4, 0.2, WOOD);
  }
  const strings = new PropKit();
  const palette = AGES.map((a) => new THREE.Color(CLASSES[a]));
  const garland = (s: number): void => {
    const top0 = Math.max(sp.surfaceY(wrap(s), -ROAD_HALF_WIDTH), sp.surfaceY(wrap(s), ROAD_HALF_WIDTH)) + OVER_ROAD + 1.95;
    const ends = [-1, 1].map((q) => worldAt(ctx, wrap(s), q * (W + CONSCRITS_SETBACK + 1), new THREE.Vector3()));
    for (const e of ends) {
      const y = ground(e.x, e.z);
      strings.put(new THREE.Matrix4(), strings.box, e.x, (y + top0) / 2, e.z, 0.16, top0 - y, 0.16, 0xf3ead4);
      e.y = top0 - 0.1;
    }
    const [a, b] = ends;
    const N = 24;
    const dir = b.clone().sub(a).setY(0).normalize();
    const front = new THREE.Vector3(-dir.z, 0, dir.x);
    const at = (f: number): THREE.Vector3 => a.clone().lerp(b, f).setY(top0 - 0.1 - Math.sin(f * Math.PI) * 0.95);
    let low = Infinity;
    for (let i = 0; i < N; i++) {
      const [u, w] = [at(i / N), at((i + 1) / N)];
      const m = u.clone().add(w).multiplyScalar(0.5).setY(Math.min(u.y, w.y) - 0.62);
      const cord = w.clone().setY(w.y + 0.05);
      for (const n of [front, front.clone().negate()]) {
        strings.batch.tri(u, w, m, palette[(i + garlands.length * 3) % palette.length], n);
        strings.batch.tri(u, w, cord, new THREE.Color(0xfffaf0), n);
      }
      low = Math.min(low, m.y);
    }
    garlands.push({ s: wrap(s), clear: low - (top0 - OVER_ROAD - 1.95) });
  };
  for (const s of [-128, -106, -84, -62, -40, -14, 22, 44, 70, 94, 120, 146, 190, 218, 246, 274]) garland(s);

  // --- Tapis de confettis, plus épais le long des bordures
  const carpet = new PropKit();
  const UP = new THREE.Vector3(0, 1, 0);
  const tones = CONFETTI_COLORS.map((h) => new THREE.Color(h));
  const flake = (s: number, lat: number): void => {
    sp.frameAt(wrap(s), p, t, r);
    const size = 0.1 + rand() * 0.09;
    const a = rand() * Math.PI;
    const pts = [0, 1, 2].map((k) => {
      const w = a + (k * Math.PI * 2) / 3;
      const [u, q] = [Math.cos(w) * size, Math.sin(w) * size];
      const [ls, ll] = [s + u, lat + q];
      return new THREE.Vector3(p.x + t.x * u + r.x * ll, sp.surfaceY(wrap(ls), ll) + 0.045, p.z + t.z * u + r.z * ll);
    });
    carpet.batch.tri(pts[0], pts[1], pts[2], tones[Math.floor(rand() * tones.length)], UP);
  };
  const onRamp = (s: number): boolean => track.resolvedRamps.some((q) => Math.abs(wrap(s - q.s0 + L / 2) - L / 2) < q.length + 3);
  const litter = (s0: number, s1: number, per: number): void => {
    for (let i = 0; i < (s1 - s0) * per; i++) {
      const s = s0 + rand() * (s1 - s0);
      if (onRamp(s)) continue;
      const edge = rand() < 0.62;
      const side = rand() < 0.5 ? -1 : 1;
      flake(s, edge ? side * (W - 0.4 - rand() * rand() * 5) : (rand() - 0.5) * 2 * ROAD_HALF_WIDTH);
    }
  };
  litter(TOWN_FROM, TOWN_TO, 11);
  yield;
  litter(ROUTE.join - 20, ROUTE.leave + 20, 7);

  // --- Maillages
  const add = (mesh: THREE.Mesh, name: string): THREE.Mesh => {
    mesh.name = name;
    mesh.userData.bankAware = true;
    track.decor.add(mesh);
    return mesh;
  };
  const figures = new FigureKit(clock, true);
  for (const [i, c] of chunks) {
    yield;
    const core = c.duo.c.build();
    yield;
    if (core.getAttribute('position')) {
      const { geo, ends } = sortByReach(core, c.duo.d.build(), (x, z) => ctx.height(x, z));
      const mesh = add(new THREE.Mesh(geo, track.materials.structure), `monistrol:conscrits:chars:${i}`);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      compactMesh(mesh);
      drawByRange(mesh, ends);
    }
    c.duo.c.dispose();
    c.duo.d.dispose();
    yield;
    if (c.crew.length) add(figures.build(`monistrol:conscrits:danseurs:${i}`, c.crew, 'conscrit', Math.ceil(c.crew.length * 0.6), false, undefined, PEOPLE_VIEW).mesh, `monistrol:conscrits:danseurs:${i}`);
    if (c.crowd.length) {
      const list = c.crowd.map((f, k) => ({ f, k: (k * 0.618034) % 1 })).sort((a, b) => a.k - b.k).map(({ f }) => f); // mélangée : l'éclaircir se fait partout pareil
      const mesh = figures.build(`monistrol:conscrits:foule:${i}`, list, 'none', Math.ceil(list.length * 0.4), false, undefined, PEOPLE_VIEW).mesh;
      thin(mesh);
      add(mesh, mesh.name);
    }
  }
  const flags = add(new THREE.Mesh(strings.build(), track.materials.structure), 'monistrol:conscrits:guirlandes');
  cullByRange(flags, 40);
  compactMesh(flags);
  const rug = add(new THREE.Mesh(carpet.build(), track.materials.structure), 'monistrol:conscrits:confettis:tapis');
  rug.receiveShadow = true;
  cullByRange(rug, 24);
  compactMesh(rug);
  strings.dispose();
  carpet.dispose();
  track.decor.add(signs.build('monistrol:conscrits:panneaux'));
  yield;

  // --- Les chars qui roulent
  const rolling = new RollingFloats(route, signKit, clock);
  track.decor.add(rolling.group);
  (track.movingObstacles ??= []).push(...rolling.obstacles);
  ROLLING.forEach((_, car) => {
    for (const [x, y, z] of MUZZLES) cannons.push({ x, y, z, vx: 0, vz: 0, car });
  });
  const confetti = new Confetti(cannons, rolling.cars.map((c) => c.wagon.matrixWorld));
  track.decor.add(confetti.mesh);
  yield;
  rolling.step(0);

  track.stepObstacles = (time) => rolling.step(time);
  track.setRoadHazards = (on) => rolling.setEnabled(on);
  let calmAt = -1;
  const speeds = new Float64Array(4);
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  track.addUpdater((_dt, time) => {
    if (time >= calmAt || time < calmAt - 2) {
      confetti.calm = reducedMotionActive();
      clock.uCalm.value = confetti.calm ? 0.35 : 1;
      calmAt = time + 1;
    }
  });
  track.updateShow = (time) => {
    clock.uT.value = time;
    rolling.show(time);
    for (let i = 0; i < ROLLING.length; i++) {
      const head = route.head(i, time);
      route.at(head - 6, from);
      route.at(head - 5, to);
      speeds[i * 2] = (to.x - from.x) * CONSCRITS_FLOAT_SPEED;
      speeds[i * 2 + 1] = (to.z - from.z) * CONSCRITS_FLOAT_SPEED;
    }
    confetti.show(time, rolling.enabled, speeds[0], speeds[1], speeds[2], speeds[3]);
  };
  /** Hauteur de la chaussée si le point est sur un tapis de confettis, sinon NaN. */
  const rugY = (q: THREE.Vector3): number => {
    const pr = sp.project(q);
    if (Math.abs(pr.lateral) > W) return NaN;
    const s = pr.t * L;
    const on = s < TOWN_TO || s > L + TOWN_FROM || (s > ROUTE.join - 20 && s < ROUTE.leave + 20);
    return on ? sp.surfaceY(s, pr.lateral) : NaN;
  };
  track.updateCrowd = (time, karts, n) => confetti.kick(time, karts, n, rugY);

  yield* lighten(ctx, route);
  return { rolling, route, confetti, floats, signs: signs.placed, people, garlands };
}

/** Foule : tout le monde de près, de moins en moins au loin (en plus des silhouettes simplifiées). */
function thin(mesh: THREE.InstancedMesh): void {
  const base = mesh.onBeforeRender;
  const all = mesh.count;
  const [near, mid, far] = mesh.geometry.userData.ranges as ReadonlyArray<readonly [number, number]>;
  mesh.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
    base.call(mesh, renderer, scene, camera, geometry, material, group);
    if (mesh.count === 0) return;
    const c = mesh.boundingSphere!;
    const e = camera.matrixWorld.elements;
    const d = Math.hypot(e[12] - c.center.x * mesh.matrixWorld.elements[0], e[14] - c.center.z) - c.radius;
    mesh.count = Math.ceil(mesh.count * Math.max(0.35, Math.min(1, 1 - (d - 25) / 130)));
    if (d > 2 && mesh.geometry.drawRange.start === near[0]) mesh.geometry.setDrawRange(mid[0], mid[1]);
  };
  // ombres : la silhouette la plus simple suffit
  mesh.onBeforeShadow = () => {
    mesh.count = all;
    mesh.geometry.setDrawRange(far[0], far[1]);
  };
}

/** Le reste du circuit, dans cette variante seulement : ce qui est hors champ n'est plus dessiné, géométries compactées. */
function* lighten(ctx: DecorCtx, route: FloatRoute): Steps<void> {
  const { track } = ctx;
  // le mur bas s'ouvre devant les barrières de champ (visuel : le bord de piste ne bouge pas)
  const gaps = route.gates.flatMap((g) => [0.25, 0.5, 0.75].map((f) => g.hinges[0].pos.clone().lerp(g.hinges[1].pos, f)));
  carveWalls(track, gaps, route.gates[0].leaf / 2 + 0.3, (q) => ctx.spline.project(q));
  for (const name of ['props', 'relief', 'structures', 'terrain', 'chaussée pavés-bitume', 'trottoirs-accotements', 'monistrol:details:props', 'rocks']) {
    const mesh = track.root.getObjectByName(name) as THREE.InstancedMesh | undefined;
    if (!mesh?.isMesh || mesh.isInstancedMesh) continue;
    const twins = cullByRange(mesh, 40, name === 'structures').slice(1);
    if (mesh.geometry.getAttribute('color')?.itemSize === 3) compactMesh(mesh, ...twins);
    yield;
  }
  // arbres : ceux qui sont derrière la caméra ou hors de la zone d'ombre ne comptent plus
  for (const name of ['pines']) {
    const mesh = track.root.getObjectByName(name) as THREE.InstancedMesh | undefined;
    if (mesh?.isInstancedMesh) splitInstances(mesh, 900);
  }
}
