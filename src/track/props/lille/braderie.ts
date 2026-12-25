/**
 * Lille, variante « Braderie » : tas de moules devant les brasseries, étals, chineurs, fanfare, géant d'osier,
 * fanions, et six petits tas de coquilles sur la chaussée (DESIGN §7.0.0 bis).
 *
 * Tout est posé derrière les murets, dans la bande laissée par les façades reculées de `BRADERIE_SETBACK` ; seuls les
 * tas de la chaussée et les fanions (à plus de 8 m) sont au-dessus de la piste. Le décor est coupé en tronçons de
 * `CHUNK` mètres (un maillage d'étals, un lot de coquilles, une foule), dessinés selon la distance : de près tout le
 * bric-à-brac, de loin l'essentiel, au-delà rien. La qualité basse raccourcit ces distances.
 */
import * as THREE from 'three';
import * as T from '../../../physics/tuning';
import type { GroundHit, TrackOrchestra } from '../../../core/types';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import { mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { Crowd } from '../common/crowd';
import { compactMesh } from '../common/compact';
import { pickTriangles } from '../common/groundDetail';
import { cullBeyond } from '../common/sectors';
import { createClock, FigureKit, randomLook, type FigureSpec, type ManifClock, type Pose } from '../paris/manifFigures';
import { addHeap, buildShells, RoadHeaps, type RoadHeapSpec, type ShellSpot } from './braderieMoules';
import { beerStand, blanket, COMMON_SIGNS, giantPot, stall, STALL_KINDS, STALL_SIGN, wickerGiant, type Duo, type StallKind } from './braderieStalls';
import { SignBatch, type SignId } from './braderieTexts';
import { inWater } from './citadelle';
import { friterie } from './details';
import { LILLE, PropKit } from './kit';
import type { LilleVille } from './ville';
import type { Steps } from '../../../core/steps';

/** Recul supplémentaire (m) des façades : la place des étals et des tas. */
export const BRADERIE_SETBACK = 4.4;

/** Tas sur la chaussée : à côté de la meilleure ligne, loin des tremplins, boîtes, turbos et pièces. */
export const BRADERIE_HEAPS: readonly RoadHeapSpec[] = [
  { s: 70, lat: 3 },
  { s: 302, lat: -1.5 },
  { s: 410, lat: 2 },
  { s: 952, lat: -1 },
  { s: 1150, lat: -3.5 },
  { s: 1432, lat: -1.5 },
];

const CHUNK = 48;
/** Portée (m) du décor, du bric-à-brac, des coquilles et des foules : haute, basse qualité. */
const VIEW = { core: [210, 105], detail: [60, 20], shells: [105, 45], crowd: 120 } as const;
/** Paliers de distance (m) des étals : un triangle n'est plus dessiné quand son plus long côté passe sous `TINY` radian (3 pixels en 720p). */
const REACH = [210, 150, 110, 80, 60, 45, 30, 20, 12] as const;
const TINY = 0.0058;
/** Part des coquilles gardée en qualité basse. */
const LOW_SHELLS = 0.38;
/** En qualité haute : toutes les coquilles jusqu'à `near` m, puis de moins en moins jusqu'à la portée (`far` : part restante). */
const THIN_SHELLS = { near: 4, far: 0.08 } as const;

export interface BraderieInfo {
  heaps: RoadHeaps;
  /** Tas de décor : centre, rayon, hauteur. */
  piles: Array<{ x: number; z: number; r: number; h: number }>;
  stalls: number;
  /** Longueur cumulée (m) des étals. */
  stallMeters: number;
  people: number;
  signs: number;
}

interface Chunk {
  duo: Duo;
  shells: ShellSpot[];
  crowd: Crowd;
}

type Item = StallKind | 'giant' | 'pile' | 'small' | 'blanket' | 'beer' | 'pot' | 'fries';
/** Largeur (m) le long de la rue. */
const WIDTH: Record<Exclude<Item, StallKind>, number> = { giant: 5.8, pile: 4, small: 2.4, blanket: 3, beer: 3.6, pot: 6, fries: 7 };
/** Ordre des éléments d'une rue ; `null` = l'étal suivant du tirage. */
const STREET: ReadonlyArray<Item | null> = [
  'giant', null, null, 'pile', null, 'blanket', 'giant', null, 'beer', null, 'giant', null, 'pot', null, 'pile', null, 'blanket', 'giant', null, null, 'small', 'giant', null, 'fries', null, 'pile', null, null,
];
const PARK: ReadonlyArray<Item | null> = ['blanket', null, 'pile', 'beer', null, 'giant', 'blanket', null, 'small', null, 'fries', 'pile'];

const HEAP_SIGNS: readonly SignId[] = ['concours', 'tas7', 'kilos', 'midi', 'record', 'sommet', 'jury'];

/**
 * Réunit l'essentiel et le bric-à-brac d'un tronçon, triangles rangés du plus loin visible au plus vite inutile.
 * `ends[k]` : nombre de sommets à dessiner jusqu'à `REACH[k]` m. Les dessous (plateaux, caisses, marchandise posée
 * dessus) sont retirés : la caméra est toujours plus haut.
 */
export function sortByReach(core: THREE.BufferGeometry, det: THREE.BufferGeometry, groundAt: (x: number, z: number) => number): { geo: THREE.BufferGeometry; ends: Uint32Array } {
  const geo = det.getAttribute('position') ? mergeTwo(core, det) : core;
  const nCore = det.getAttribute('position') ? geo.getAttribute('position').count - det.getAttribute('position').count : Infinity;
  const p = geo.getAttribute('position').array;
  const up = geo.getAttribute('normal').array;
  const lists: number[][] = REACH.map(() => []);
  const side = (a: number, b: number): number => Math.sqrt((p[a * 3] - p[b * 3]) ** 2 + (p[a * 3 + 1] - p[b * 3 + 1]) ** 2 + (p[a * 3 + 2] - p[b * 3 + 2]) ** 2);
  for (let i = 0; i * 3 < p.length; i += 3) {
    if (up[i * 3 + 1] < -0.99 && up[i * 3 + 4] < -0.99 && p[i * 3 + 1] < groundAt(p[i * 3], p[i * 3 + 2]) + 1.3) continue;
    const reach = Math.min(i < nCore ? Infinity : VIEW.detail[0], Math.max(side(i, i + 1), side(i + 1, i + 2), side(i, i + 2)) / TINY);
    let k = 0;
    while (k + 1 < REACH.length && REACH[k] > reach) k++;
    lists[k].push(i);
  }
  const order = lists.flat();
  for (const name of ['position', 'normal', 'color']) geo.setAttribute(name, pickTriangles(geo.getAttribute(name) as THREE.BufferAttribute, order));
  let n = 0;
  return { geo, ends: Uint32Array.from(lists, (l) => (n += l.length * 3)) };
}

/** Ne dessine que les triangles utiles à la distance de la caméra, selon la qualité ; ombres : les plus grands. */
export function drawByRange(mesh: THREE.Mesh, ends: Uint32Array): void {
  const range = mesh.geometry.drawRange;
  const c = mesh.geometry.boundingSphere!.center;
  const R = mesh.geometry.boundingSphere!.radius;
  mesh.onBeforeRender = (renderer, _s, camera) => {
    const q = renderer.shadowMap.enabled ? 0 : 1;
    const e = camera.matrixWorld.elements;
    const dx = e[12] - c.x * mesh.matrixWorld.elements[0];
    const dz = e[14] - c.z;
    const d = Math.sqrt(dx * dx + dz * dz) - R;
    let k = REACH.length - 1;
    const near = q ? d * (VIEW.detail[0] / VIEW.detail[1]) : d; // qualité basse : le détail s'arrête plus tôt
    while (k > 0 && near > REACH[k]) k--;
    range.count = d > VIEW.core[q] ? -1 : ends[k]; // −1 : aucun appel
  };
  const shade = ends[REACH.indexOf(110)];
  mesh.onBeforeShadow = () => void (range.count = shade);
}

function shellsByRange(mesh: THREE.InstancedMesh): void {
  const n = mesh.count;
  const c = mesh.boundingSphere!.center;
  const R = mesh.boundingSphere!.radius;
  const low = Math.ceil(n * LOW_SHELLS);
  mesh.onBeforeRender = (renderer, _s, camera) => {
    const q = renderer.shadowMap.enabled ? 0 : 1;
    const e = camera.matrixWorld.elements;
    const dx = e[12] - c.x * mesh.matrixWorld.elements[0];
    const dz = e[14] - c.z;
    const d = Math.sqrt(dx * dx + dz * dz) - R;
    // aucun palier : quelques coquilles de moins à chaque mètre, choisies au hasard dans tout le tronçon
    const f = Math.max(0, 1 - Math.max(0, d - THIN_SHELLS.near) / (VIEW.shells[0] - THIN_SHELLS.near));
    mesh.count = d > VIEW.shells[q] ? 0 : q ? low : Math.ceil(n * (THIN_SHELLS.far + (1 - THIN_SHELLS.far) * f * f));
  };
}

/** Chineurs (lot déjà mélangé) : tous de près, de moins en moins au loin ; qualité basse comme dans common/crowd.ts. */
function peopleByRange(mesh: THREE.InstancedMesh): void {
  const n = mesh.count;
  const few = Math.ceil(n * 0.4);
  const c = mesh.boundingSphere!.center;
  const R = mesh.boundingSphere!.radius - 12; // marge du va-et-vient
  mesh.onBeforeRender = (renderer, _s, camera) => {
    const e = camera.matrixWorld.elements;
    const dx = e[12] - c.x * mesh.matrixWorld.elements[0];
    const dz = e[14] - c.z;
    const f = 1 - (0.7 * (Math.sqrt(dx * dx + dz * dz) - R - 30)) / (VIEW.crowd - R - 30);
    mesh.count = renderer.shadowMap.enabled ? Math.ceil(n * Math.max(0.3, Math.min(1, f))) : few;
  };
}

/** Zone de sol des tas de la chaussée : seul effet de jeu de la variante. */
export function installRoadHeaps(track: BuiltTrack, heaps: RoadHeaps, grip: number = T.BRADERIE_HEAP_GRIP): void {
  const base = track.sampleGround.bind(track);
  track.setRoadHazards = (on) => heaps.setEnabled(on);
  track.sampleGround = (x: number, z: number): GroundHit | null => {
    const hit = base(x, z);
    if (hit && (hit.surface === 'road' || hit.surface === 'cobbles') && heaps.contains(x, z)) {
      hit.surface = 'offroad';
      hit.grip = grip;
      hit.speedMult = 1;
    }
    return hit;
  };
}

/** `parkStart`, `parkEnd` : le parc de la Citadelle ; `vauban0`, `vauban1` : le boulevard (abscisses en m). */
export function* addBraderie(track: BuiltTrack, ville: LilleVille, at: { court: number; bourse: number; cobblesEnd: number; parkStart: number; parkEnd: number; vauban0: number; vauban1: number }, moat: { sIn: number; sOut: number }, bigRamp: number): Steps<BraderieInfo> {
  const sp = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const rand = mulberry32(5962);
  const chunks: Chunk[] = Array.from({ length: Math.ceil(L / CHUNK) }, () => ({
    duo: { c: new PropKit(), d: new PropKit() },
    shells: [],
    crowd: new Crowd(rand, undefined, null, { share: 0.55, colors: [0xf3ead4, 0xd7263d, 0x2e62b5, 0xf0b429, 0x2f7d52, 0x8a5a36] }),
  }));
  const wrap = (s: number): number => ((s % L) + L) % L;
  const chunkAt = (s: number): Chunk => chunks[Math.min(chunks.length - 1, Math.floor(wrap(s) / CHUNK))];
  const signs = new SignBatch();
  const clock = createClock();
  const info: BraderieInfo = { heaps: new RoadHeaps(sp, BRADERIE_HEAPS, mulberry32(77)), piles: [], stalls: 0, stallMeters: 0, people: 0, signs: 0 };

  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const v = new THREE.Vector3();
  const trees = [...ville.spots.round, ...ville.spots.clipped].map(([q]) => q);
  const taken: Array<{ x: number; z: number; r: number }> = [];

  /** Le point est-il libre (hors piste, maisons, eau, arbres) ? */
  const clear = (x: number, z: number, margin: number): boolean =>
    Math.abs(sp.lateralOf(x, z)) > W + margin && !ville.blocked(x, z) && !inWater(x, z, 0.8);

  const person = (c: Chunk, f: THREE.Matrix4, x: number, z: number, yaw: number, mode: 'idle' | 'walk' | 'cheer', kid = false): void => {
    v.set(x, 0, z).applyMatrix4(f);
    const range = 1.6 + rand() * 1.4;
    if (!clear(v.x, v.z, 0.78)) return;
    const a = Math.atan2(f.elements[8], f.elements[10]) + yaw;
    if (mode === 'walk' && (!clear(v.x + Math.sin(a) * range, v.z + Math.cos(a) * range, 0.78) || !clear(v.x - Math.sin(a) * range, v.z - Math.cos(a) * range, 0.78))) mode = 'idle';
    c.crowd.add(v.x, ville.h(v.x, v.z), v.z, a, mode, { range, ...(kid ? { scale: 0.62 } : {}) });
    info.people++;
  };

  /** Panneau `id` centré en (x, y, z) du repère `f`, tourné vers les karts qui arrivent. */
  const sign = (c: Chunk, f: THREE.Matrix4, s: number, x: number, y: number, z: number, w: number, id: SignId, turn = 0.9): void => {
    sp.frameAt(wrap(s), p, t, r);
    const nx = -t.x * turn + f.elements[8] * (1 - turn * 0.45);
    const nz = -t.z * turn + f.elements[10] * (1 - turn * 0.45);
    v.set(x, y, z).applyMatrix4(f);
    const m = new THREE.Matrix4().makeRotationY(Math.atan2(nx, nz)).setPosition(v);
    c.duo.c.put(m, c.duo.c.box, 0, 0, -0.06, w + 0.14, w / 4 + 0.14, 0.09, 0x5e3b22);
    signs.add(m, w, id);
  };

  const pile = (c: Chunk, f: THREE.Matrix4, rad: number, h: number, shells: number): void => {
    const from = c.shells.length;
    addHeap(c.duo.c, f, rad, h, shells, c.shells, rand);
    // aucune coquille roulée jusque dans le muret
    c.shells.push(...c.shells.splice(from).filter(({ m }) => Math.abs(sp.lateralOf(m.elements[12], m.elements[14])) > W + 0.6));
    info.piles.push({ x: f.elements[12], z: f.elements[14], r: rad, h });
  };

  const kinds = Object.keys(STALL_KINDS) as StallKind[];
  let bag: StallKind[] = [];
  const nextKind = (): StallKind => {
    if (!bag.length) {
      bag = kinds.map((k) => ({ k, o: rand() })).sort((a, b) => a.o - b.o).map((x) => x.k);
    }
    return bag.pop()!;
  };
  let heapSign = 0;
  let common = 0;
  let count = 0;

  /** Pose `item` en `s`, latéral signé `lat` (centre). `thin` : trottoir étroit. */
  const put = (item: Item, s: number, lat: number, w: number, thin: boolean): void => {
    const c = chunkAt(s);
    const k = c.duo;
    const f = ville.frame(wrap(s), lat);
    const n = count++;
    if (item === 'giant' || item === 'pile' || item === 'small') {
      const big = item === 'giant';
      const rad = thin ? 0.8 : big ? 2.55 + rand() * 0.4 : item === 'pile' ? 1.55 + rand() * 0.3 : 0.95 + rand() * 0.2;
      const h = thin ? 1.7 : big ? 3.8 + rand() * 1.5 : item === 'pile' ? 2 + rand() * 0.6 : 1.25 + rand() * 0.35;
      pile(c, k.c.child(f, 0, 0, big && !thin ? -0.6 : 0), rad, h, thin ? 45 : big ? 280 : item === 'pile' ? 110 : 45);
      if (big && !thin) {
        const y = h + 0.75;
        k.c.put(f, k.c.box, 0, h / 2 + 0.6, -0.6, 0.1, h + 0.5, 0.1, 0x5e3b22);
        sign(c, f, s, 0, y, -0.5, 4.4, HEAP_SIGNS[heapSign++ % HEAP_SIGNS.length]);
        person(c, f, -2.5, 1.7, Math.PI - 0.6, 'cheer');
        person(c, f, 2.6, 1.6, Math.PI + 0.5, 'idle');
        person(c, f, 3, 0.9, Math.PI + 0.6, 'cheer', true);
      } else if (item === 'pile') person(c, f, 1.8, 1.4, Math.PI + 0.7, 'idle');
    } else if (item === 'beer') {
      beerStand(k, f, w - 0.4, rand);
      sign(c, f, s, 0, 2.55, 0.75, 2.6, 'buvette', 0.6);
      person(c, f, 0.2, -1.5, 0, 'idle');
      for (const x of [-1.1, 0.4, 1.3]) person(c, f, x, 1.65, Math.PI + (rand() - 0.5) * 1.4, rand() < 0.4 ? 'cheer' : 'idle');
    } else if (item === 'pot') {
      const m = giantPot(k, k.c.child(f, -1, 0, -0.1), 1.05, n % 2 ? 0x1f2636 : 0x2e62b5);
      pile(c, m, 1.2, 1.1, 90);
      sign(c, f, s, -1, 3.75, -0.2, 3.4, 'moules');
      k.c.put(f, k.c.box, -1, 3, -0.4, 0.1, 1.4, 0.1, 0x5e3b22);
    } else if (item === 'fries') {
      friterie(k.c, k.c.child(f, 0, 0, -0.55));
      sign(c, f, s, -1.4, 4.3, 0.4, 2.8, 'frites', 0.6);
      for (const x of [-1.2, -0.4, 0.5, 1.4]) person(c, f, x, 1.95, Math.PI + (rand() - 0.5) * 0.8, 'idle', x === 0.5);
    } else if (item === 'blanket') {
      blanket(k, f, w - 0.4, rand);
      person(c, f, (rand() - 0.5) * 1.5, -1.45, 0, 'idle');
      person(c, f, 0.4, 1.45, Math.PI + 0.3, 'idle', rand() < 0.5);
    } else {
      stall(k, f, item, w - 0.35, rand, thin);
      info.stalls++;
      info.stallMeters += w;
      if (n % 2 === 0) sign(c, f, s, 0, thin ? 2.55 : 3.6, thin ? -0.15 : 0.2, thin ? 2.2 : 2.9, n % 4 === 0 ? STALL_SIGN[item] : COMMON_SIGNS[common++ % COMMON_SIGNS.length], 0.75);
      if (n % 2 === 0) for (const x of [-1, 1]) k.d.put(f, k.d.box, x, thin ? 1.9 : 3, 0.1, 0.06, 1.3, 0.06, 0x5e3b22);
      if (!thin) person(c, f, (rand() - 0.5) * 2, -1.4, (rand() - 0.5) * 0.6, 'idle');
      person(c, f, -w / 2 + 0.6 + rand() * 0.7, 1.5, Math.PI + (rand() - 0.5) * 0.7, 'idle');
      if (rand() < 0.75) person(c, f, 0.6 + rand() * 0.9, 1.5, Math.PI + (rand() - 0.5) * 0.9, 'idle', rand() < 0.3);
      if (rand() < 0.45) person(c, f, (rand() - 0.5) * 2, 1.75, Math.PI / 2, 'walk', rand() < 0.2);
    }
  };

  /** Remplit un côté de rue entre `s0` et `s1`. */
  const row = (s0: number, s1: number, side: 1 | -1, order: ReadonlyArray<Item | null>, start: number, depth = 3, gap = 0.5, parkLike = false): void => {
    let i = start;
    let s = s0;
    while (s < s1) {
      const want = order[i % order.length];
      let done = false;
      for (const thin of [false, true]) {
        if (thin && want !== null && want !== 'pile' && want !== 'giant' && want !== 'small') continue;
        const item: Item = want ?? (bag.length ? bag[bag.length - 1] : nextKindPeek());
        const w = item in WIDTH ? (thin ? 2.4 : WIDTH[item as keyof typeof WIDTH]) : item === 'velos' ? 4.6 : 3.9 + ((i * 7) % 5) * 0.25;
        const half = thin ? 0.55 : item === 'giant' || item === 'fries' ? 2 : 1.25;
        const lat = side * (W + (thin ? 1.35 : depth));
        const sc = s + w / 2;
        sp.frameAt(wrap(sc), p, t, r);
        const cx = p.x + r.x * lat;
        const cz = p.z + r.z * lat;
        const rr = w / 2;
        let ok = !taken.some((q) => (q.x - cx) ** 2 + (q.z - cz) ** 2 < (q.r + rr + (parkLike ? 0 : -0.15)) ** 2);
        for (const a of [-0.5, 0, 0.5]) for (const b of [-1, 1]) {
          const x = cx + t.x * a * w + r.x * b * half;
          const z = cz + t.z * a * w + r.z * b * half;
          if (ok && !clear(x, z, 0.72)) ok = false;
        }
        if (ok && trees.some((q) => Math.hypot(q.x - cx, q.z - cz) < rr + 0.45 && Math.abs((q.x - cx) * t.x + (q.z - cz) * t.z) < rr + 0.35)) ok = false;
        if (!ok) continue;
        if (want === null) bag.pop();
        put(item, sc, lat, w, thin);
        taken.push({ x: cx, z: cz, r: rr });
        s += w + gap * (0.6 + rand() * 0.8);
        i++;
        done = true;
        break;
      }
      if (!done) s += 0.7;
    }
  };
  const nextKindPeek = (): StallKind => {
    const k = nextKind();
    bag.push(k);
    return k;
  };

  // --- La Grand-Place d'abord : tout se voit depuis la grille de départ
  {
    const c = chunkAt(4);
    const k = c.duo;
    // panneau de la fête et podium du concours, au bord gauche de la ligne droite
    const f = ville.frame(wrap(-5.5), -(W + 3.4));
    taken.push({ x: f.elements[12], z: f.elements[14], r: 5.2 });
    yield;
    for (const [x, rad, h] of [[-3.2, 2.1, 3.9], [0.4, 2.7, 5.6], [3.7, 1.8, 3]] as const) pile(c, k.c.child(f, x, 0, -0.2), rad, h, Math.round(rad * rad * 46));
    for (const x of [-4.6, 5]) k.c.put(f, k.c.box, x, 4, -1.5, 0.18, 8, 0.18, 0x5e3b22);
    sign(c, f, -5.5, 0.2, 7.5, -1.4, 9.4, 'braderie', 1);
    sign(c, f, -5.5, 3.8, 4, 0.6, 3.6, 'concours', 1);
    // géant d'osier et fanfare, un peu plus loin, face aux karts
    const g = ville.frame(53, -(W + 3));
    taken.push({ x: g.elements[12], z: g.elements[14], r: 8 });
    wickerGiant(k, k.c.child(g, 5.2, 0, -1.6, -0.9), 0xc92a3b);
    sign(c, g, 48, 5.2, 1.7, 0.6, 2.6, 'geant', 0.9);
    k.c.span(g, -7, 2.6, 0, 0.7, -2.3, 1.2, 0x2f6b45);
    k.c.span(g, -7.05, 2.65, 0.55, 0.72, -2.35, 1.25, LILLE.gold);
    sign(c, g, 55, -2.2, 3.7, -2, 5, 'fanfare', 0.7);
    for (const x of [-4.6, 0.2]) k.c.put(g, k.c.box, x, 2.4, -2.2, 0.1, 3.4, 0.1, 0x5e3b22);
    track.decor.add(fanfare(k, g, rand, clock));
    track.orchestra = bandAt('La Fanfare du Beffroi', g);
    // tas champions au milieu de la boucle, visibles pendant tout le virage
    for (const [x, z, rad, h, id, s] of [[78, -31, 2.9, 5, 'champion', 118], [80, -52, 2.7, 4.4, 'record', 150], [60, -62, 2.6, 4, 'sommet', 175]] as const) {
      const q = chunkAt(s);
      const m = q.duo.c.frame(x, ville.h(x, z), z);
      pile(q, m, rad, h, 230);
      q.duo.c.put(m, q.duo.c.box, 0, h * 0.55 + 0.6, 0, 0.1, h * 1.1, 0.1, 0x5e3b22);
      sign(q, m, s - 25, 0, h + 0.85, 0, 4.4, id, 1);
      taken.push({ x, z, r: rad + 0.4 });
    }
  }

  // --- En face, deux brasseries rivales : leurs tas encadrent la ligne
  for (const s of [-6, 13]) {
    put('giant', s, W + 3.1, WIDTH.giant, false);
    const q = ville.frame(wrap(s), W + 3.1);
    taken.push({ x: q.elements[12], z: q.elements[14], r: 3 });
  }
  yield;

  // au pied de l'immeuble Art déco et de la Grand'Garde : la bande devant les arcades est étroite
  for (const [i, item] of (['tableaux', 'pile', 'bibelots', 'lampes', 'giant', 'livres', 'vaisselle', 'pile', 'jouets'] as const).entries()) {
    const s = 30 + i * 4.3;
    put(item, s, W + 1.3, item === 'pile' || item === 'giant' ? 2.4 : 3.8, true);
    const q = ville.frame(s, W + 1.3);
    taken.push({ x: q.elements[12], z: q.elements[14], r: 2 });
  }

  // --- Les rues
  for (const side of [-1, 1] as const) {
    const o = side > 0 ? 0 : 10;
    yield;
    row(-26, 215, side, STREET, o);
    yield;
    // cour de la Vieille Bourse : bouquinistes et vieux disques sous les arcades (déjà réservée comme monument)
    for (let i = 0; i < 6; i++) put(i % 3 === 1 ? 'vinyles' : i === 5 ? 'bibelots' : 'livres', at.court - 10.5 + i * 4.2, side * (W + 1.35), 3.7, true);
    row(at.bourse, at.cobblesEnd + 24, side, STREET, o + 6);
    yield;
    // parc : pas devant les embouchures du raccourci des douves
    for (const [a, b] of side < 0 ? [[at.parkStart + 20, moat.sIn - 22], [moat.sIn + 45, moat.sOut - 45], [moat.sOut + 22, at.parkEnd]] : [[at.parkStart + 20, at.parkEnd]]) {
      row(a, b, side, PARK, o + 1, 3, 5, true);
      yield;
    }
    row(at.vauban0, at.vauban1, side, STREET, o + 3, 2.9);
    yield;
    row(at.vauban1 + 4, L * 0.84, side, STREET, o + 8);
    row(L * 0.84, L - 26, side, STREET, o + 14);
  }
  yield;

  // --- Fanions en travers des rues et guirlande le long des étals
  const flagKits = (s: number): PropKit => chunkAt(s).duo.c;
  for (const s of [-60, -34, 48, 84, 182, 208, 1048, 1084, 1120, 1300, 1325, 1420, 1450]) if (Math.abs(wrap(s) - bigRamp) > 12) ville.bunting(wrap(s), flagKits(s));

  // --- Maillages
  const grounds = new Map<number, number>();
  /** Hauteur du sol à 4 m près : bien assez pour reconnaître un dessous de table. */
  const groundAt = (x: number, z: number): number => {
    const key = Math.round(x / 4) * 4096 + Math.round(z / 4);
    let y = grounds.get(key);
    if (y === undefined) grounds.set(key, (y = ville.h(x, z)));
    return y;
  };
  for (const [i, c] of chunks.entries()) {
    yield;
    const core = c.duo.c.build();
    const det = c.duo.d.build();
    if (core.getAttribute('position')) {
      const { geo, ends } = sortByReach(core, det, groundAt);
      const mesh = new THREE.Mesh(geo, track.materials.structure);
      compactMesh(mesh);
      mesh.name = `lille:braderie:etals:${i}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.bankAware = true;
      drawByRange(mesh, ends);
      track.decor.add(mesh);
    }
    c.duo.c.dispose();
    c.duo.d.dispose();
    if (c.shells.length) {
      const m = buildShells(`lille:braderie:coquilles:${i}`, c.shells);
      m.userData.bankAware = true;
      shellsByRange(m);
      track.decor.add(m);
    }
    yield;
    if (c.crowd.count) {
      const { mesh, update } = c.crowd.build(`lille:braderie:chineurs:${i}`);
      mesh.userData.bankAware = true;
      peopleByRange(mesh);
      const q = mesh.boundingSphere!.center;
      track.decor.add(cullBeyond(mesh, q.x, q.z, VIEW.crowd));
      track.addUpdater((_dt, time) => update(time));
    }
  }
  const texts = signs.build();
  yield;
  texts.userData.bankAware = true;
  info.signs = signs.count;
  track.decor.add(texts, info.heaps.mesh);

  // --- Effet de jeu et coquilles qui volent
  installRoadHeaps(track, info.heaps);
  let calm = 1;
  let nextPref = 0;
  track.addUpdater((_dt, time) => {
    clock.uT.value = time;
    if (time >= nextPref || time < nextPref - 2) {
      calm = reducedMotionActive() ? 0.5 : 1;
      clock.uCalm.value = calm;
      nextPref = time + 1;
    }
  });
  track.updateCrowd = (raceTime, karts, n) => info.heaps.update(raceTime, karts, n, calm);
  return info;
}

/** Réunit deux géométries aux mêmes attributs, la première au début. */
export function mergeTwo(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const u = a.getAttribute(name).array as Float32Array;
    const w = b.getAttribute(name).array as Float32Array;
    const arr = new Float32Array(u.length + w.length);
    arr.set(u);
    arr.set(w, u.length);
    g.setAttribute(name, new THREE.BufferAttribute(arr, 3));
  }
  a.dispose();
  b.dispose();
  return g;
}

/** Formation qui joue le thème de la fête, sur l'estrade `g` (+z vers la route). */
export function bandAt(name: string, g: THREE.Matrix4): TrackOrchestra {
  const e = g.elements;
  return { name, position: new THREE.Vector3(-2.2, 1.7, 0).applyMatrix4(g), facing: new THREE.Vector3(e[8], 0, e[10]).normalize(), radius: 14, playsTheme: true };
}

/** Huit musiciens sur une estrade : cuivres, grosse caisse, chef. */
export function fanfare(k: Duo, g: THREE.Matrix4, rand: () => number, clock: ManifClock, name = 'lille:braderie:fanfare'): THREE.Object3D {
  const BRASS = 0xe0b040;
  const list: FigureSpec[] = [];
  const v = new THREE.Vector3();
  const base = Math.atan2(g.elements[8], g.elements[10]);
  const add = (x: number, z: number, y: number, yaw: number, pose: Pose): THREE.Matrix4 => {
    v.set(x, y, z).applyMatrix4(g);
    const cap = rand() < 0.5 ? 0x1f2c52 : 0xc92a3b;
    list.push({ pose, look: { ...randomLook(rand), cloth: 0xc92a3b, pants: 0x1f2c52, hair: cap, scale: 1.12 }, x: v.x, y: v.y, z: v.z, yaw: base + yaw, phase: rand() });
    return k.c.child(g, x, y, z, yaw);
  };
  for (let i = 0; i < 7; i++) {
    const x = -6.2 + i * 1.3;
    const back = i % 2;
    const m = add(x, back ? -1.3 : 0.2, 0.7, 0.25, i === 3 ? 'timpani' : 'wind');
    if (i === 3) {
      k.c.put(m, k.c.cyl12, 0, 1.15, 0.62, 0.62, 0.5, 0.62, 0xc92a3b, 0, Math.PI / 2);
      k.c.put(m, k.c.cyl12, 0, 1.15, 0.89, 0.58, 0.04, 0.58, 0xfdf6e0, 0, Math.PI / 2);
    } else if (back) {
      // soubassophone : le pavillon dépasse au-dessus de la tête
      k.c.put(m, k.c.cone8, 0.1, 2.35, 0.45, 0.55, 0.6, 0.55, BRASS, 0, -Math.PI / 2);
      k.c.put(m, k.c.cyl, 0.35, 1.75, 0.05, 0.09, 1.1, 0.09, BRASS);
    } else {
      k.c.put(m, k.c.box, 0, 1.68, 0.75, 0.08, 0.08, 0.7, BRASS);
      k.c.put(m, k.c.cone8, 0, 1.68, 1.15, 0.24, 0.36, 0.24, BRASS, 0, -Math.PI / 2);
    }
  }
  add(1.9, 0.2, 0.7, -1.3, 'conductor');
  const set = new FigureKit(clock).build(name, list, 'stick');
  set.mesh.userData.bankAware = true;
  return set.mesh;
}
