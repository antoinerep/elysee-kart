/**
 * Les Marches du pouvoir, « Tempête au sommet » — ce qui se joue : rafales, flaques et jets. Tout est fonction pure du temps
 * de course (`step`) : même tempête pour tous, sans message réseau, identique après un rejeu. Le dessin est dans `tempete.ts`.
 *
 * Règles : une rafale est annoncée STORM_GUST_WARN s avant de pousser ; elle ne souffle ni près d'un saut, ni à l'épingle, ni sur la planche, ni sous les balanciers. Aucun jet ni flaque à moins de JUMP_CLEAR m d'un tremplin à trou.
 */
import * as THREE from 'three';
import type { StormMark, StormThrow, TrackStorm } from '../../../core/types';
import * as T from '../../../physics/tuning';
import { mulberry32, type TrackSpline } from '../../TrackBuilder';
import { PENDULUMS, PLANK, type MarchesLayout, type Spot } from './layout';

/** Distance minimale (m) entre un jet ou une flaque et le pied du tremplin suivant : le temps de reprendre l'élan. */
export const JUMP_CLEAR = 45;

export interface Gust {
  /** Début de l'annonce, dans le cycle (s). */
  readonly at: number;
  readonly x: number;
  readonly z: number;
  readonly power: number;
}

/** Loge au bord de la route : point visé (abscisse), côté de la loge (+1 = à droite), ce qu'on y lance. */
export interface Post {
  readonly s: number;
  readonly side: 1 | -1;
  readonly kind: StormThrow;
  /** Avance dans la période (s). */
  readonly phase: number;
}

export interface Puddle {
  readonly x: number;
  readonly z: number;
  readonly dx: number;
  readonly dz: number;
  readonly s: number;
}

export interface Storm extends TrackStorm {
  readonly gusts: readonly Gust[];
  readonly posts: readonly Post[];
  readonly puddles: readonly Puddle[];
  /** Avancement du geste de la loge `i` : 0 au repos, 0..1 élan, 1..2 vol, > 2 retombée. */
  readonly swing: Float32Array;
  /** Temps écoulé depuis l'impact (s), −1 sans impact récent (dessin). */
  readonly since: Float32Array;
  step(raceTime: number): void;
}

const LEAD = T.STORM_THROW_WINDUP + T.STORM_THROW_FLIGHT;

/** Rafales d'un cycle : espacées à peu près régulièrement, en diagonale (toujours de travers sur ces lignes droites). */
function drawGusts(): Gust[] {
  const rnd = mulberry32(1905);
  const slot = T.STORM_GUST_CYCLE / T.STORM_GUSTS;
  const whole = T.STORM_GUST_WARN + T.STORM_GUST_RISE + T.STORM_GUST_HOLD + T.STORM_GUST_FALL;
  const out: Gust[] = [];
  let last = -1;
  for (let i = 0; i < T.STORM_GUSTS; i++) {
    let q = Math.floor(rnd() * 4);
    if (q === last) q = (q + 1 + Math.floor(rnd() * 3)) % 4;
    last = q;
    const a = Math.PI / 4 + (q * Math.PI) / 2 + (rnd() - 0.5) * 0.35;
    out.push({ at: i * slot + rnd() * (slot - whole - 0.4), x: Math.sin(a), z: Math.cos(a), power: T.STORM_GUST_MIN + (1 - T.STORM_GUST_MIN) * rnd() });
  }
  return out;
}

const smooth = (f: number): number => (f <= 0 ? 0 : f >= 1 ? 1 : f * f * (3 - 2 * f));

/** Tirage 0..1 pour le jet `n` de la loge `i`. */
function dice(i: number, n: number): number {
  let a = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(n + 7, 0x85ebca6b);
  a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d);
  a = Math.imul(a ^ (a >>> 12), 0x297a2d39);
  return ((a ^ (a >>> 15)) >>> 0) / 4294967296;
}

export function buildStorm(spline: TrackSpline, lay: MarchesLayout): Storm {
  const L = lay.length;
  const [j1, j2, j3, j4, fly] = lay.gaps;
  const at = (x: number, z: number): number => lay.sAt([x, z]);
  const before = T.STORM_SHELTER_BEFORE;
  const after = T.STORM_SHELTER_AFTER;

  // ── Prise au vent : tronçons exposés [début, fin, part], raccordés sur STORM_SHELTER_BLEND m à l'intérieur.
  const open: ReadonlyArray<readonly [number, number, number]> = [
    [20, lay.voidFrom, 1], // ligne droite du départ, large et sans vide
    [lay.voidFrom, j1.foot - before, 0.9], // S du bas
    [j1.end + after, j2.foot - 40, 0.75], // virage : moins fort, et calme pour tout l'élan du saut 2
    [j2.end + after, at(-46, 20), 0.8], // s'arrête avant la planche
    [j3.end + after, at(78, -16), 0.8],
    [at(78, -16), at(78, -48), 0.45], // droite-gauche étroit
    [at(78, -48), j4.foot - JUMP_CLEAR - 4, 0.8],
    [lay.sAt(PENDULUMS[2].at) + 10, fly.foot - before, 1], // sommet
    [lay.sAt([-150, 98]), lay.slideEnd, 1], // toboggan, entre deux murets : pour apprendre
  ];
  const N = Math.round(L);
  const wind = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const s = (i * L) / N;
    for (const [a, b, k] of open) wind[i] = Math.max(wind[i], k * smooth(Math.min(s - a, b - s) / T.STORM_SHELTER_BLEND));
  }

  // ── Loges : [point visé, côté]. Du côté extérieur du virage, pour ne pas boucher la vue.
  const spots: ReadonlyArray<readonly [Spot, 1 | -1]> = [
    [[10, 220], 1], [[66, 150], 1], [[60, 56], 1], [[54, 29], -1], [[-98, 20], -1], [[-84, 0], 1], [[78, -13], 1], [[71, -61], 1],
    [[-108, -60], -1], [[-133, -60], -1], [[-150, 110], 1], [[-150, 170], -1],
  ];
  const posts: Post[] = spots.map(([p, side], i) => ({ s: lay.sAt(p), side, kind: i % 2 ? 'flour' : 'cream', phase: (i * 1.7) % T.STORM_THROW_PERIOD }));
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const frames = posts.map((q) => {
    spline.frameAt(q.s, p, t, r);
    return { p: p.clone(), r: r.clone() };
  });
  const marks: StormMark[] = posts.map((q, i) => ({ kind: q.kind, position: frames[i].p.clone(), t: q.s / L, lateral: 0, radius: T.STORM_THROW_RADIUS, liveIn: Infinity, goneIn: 0 }));

  // ── Flaques : dans les parties larges, un peu de côté, jamais sur la trajectoire d'un saut.
  const wet: ReadonlyArray<readonly [Spot, number]> = [
    [[-20, 220], -4], [[24, 220], 3.5], [[54, 182], -2], [[70, 159], 1.8], [[60, 47], 2.2], [[-90, 20], 2.2], [[-108, 0], -2.2], [[70, -61.5], -1.6],
    [[-116, -60], 2.4], [[-150, 128], -3], [[-150, 178], 3.2], [[-100, 220], 3],
  ];
  const puddles: Puddle[] = wet.map(([q, lat]) => {
    const s = lay.sAt(q);
    spline.frameAt(s, p, t, r);
    return { x: p.x + r.x * lat, z: p.z + r.z * lat, dx: t.x, dz: t.z, s };
  });

  const gusts = drawGusts();
  const swing = new Float32Array(posts.length);
  const since = new Float32Array(posts.length).fill(-1);
  const P = T.STORM_THROW_PERIOD;

  const storm = {
    windX: 0,
    windZ: 0,
    dirX: 0,
    dirZ: 1,
    force: 0,
    warn: 0,
    gusts,
    posts,
    puddles,
    marks,
    swing,
    since,
    exposure(u: number): number {
      const f = (u - Math.floor(u)) * N;
      const a = Math.floor(f) % N;
      const b = (a + 1) % N;
      return wind[a] + (wind[b] - wind[a]) * (f - Math.floor(f));
    },
    step(raceTime: number): void {
      storm.force = storm.warn = storm.windX = storm.windZ = 0;
      const u = raceTime < 0 ? -1 : raceTime % T.STORM_GUST_CYCLE;
      for (let i = 0; i < gusts.length; i++) {
        const g = gusts[i];
        const a = u - g.at;
        const blow = a - T.STORM_GUST_WARN;
        const over = blow - T.STORM_GUST_RISE - T.STORM_GUST_HOLD;
        if (u < 0 || a < 0 || raceTime - a < T.STORM_CALM_START || over >= T.STORM_GUST_FALL) continue;
        storm.dirX = g.x;
        storm.dirZ = g.z;
        storm.warn = Math.min(1, a / T.STORM_GUST_WARN);
        storm.force = blow <= 0 ? 0 : g.power * (over > 0 ? 1 - smooth(over / T.STORM_GUST_FALL) : smooth(blow / T.STORM_GUST_RISE));
        storm.windX = g.x * storm.force * T.STORM_WIND_SPEED;
        storm.windZ = g.z * storm.force * T.STORM_WIND_SPEED;
        break;
      }
      for (let i = 0; i < posts.length; i++) {
        const m = marks[i];
        const c = raceTime + posts[i].phase;
        const n = Math.floor(c / P);
        const v = c - n * P;
        // D'un côté ou de l'autre : il reste toujours la place de passer.
        const f = frames[i];
        const side = lay.half(posts[i].s) - m.radius - 0.5;
        m.lateral = (dice(i, n) < 0.5 ? -1 : 1) * side * (0.55 + 0.45 * dice(i + 50, n));
        m.position.copy(f.p).addScaledVector(f.r, m.lateral);
        // Pas de jet dont l'annonce aurait commencé avant le départ.
        if (raceTime - v < 0) {
          m.liveIn = Infinity;
          m.goneIn = 0;
          swing[i] = 0;
          since[i] = -1;
          continue;
        }
        m.liveIn = LEAD - v;
        m.goneIn = LEAD + T.STORM_THROW_LIVE - v;
        swing[i] = v < T.STORM_THROW_WINDUP ? v / T.STORM_THROW_WINDUP : v < LEAD ? 1 + (v - T.STORM_THROW_WINDUP) / T.STORM_THROW_FLIGHT : v < LEAD + 0.6 ? 2 + (v - LEAD) : 0;
        since[i] = v >= LEAD ? v - LEAD : -1;
      }
    },
  } satisfies { -readonly [K in keyof Storm]: Storm[K] };
  storm.step(0);
  return storm;
}

/** Position dans une flaque ? */
export function inPuddle(puddles: readonly Puddle[], x: number, z: number): boolean {
  const a = T.STORM_PUDDLE_HALF_LENGTH;
  for (let i = 0; i < puddles.length; i++) {
    const q = puddles[i];
    const ox = x - q.x;
    const oz = z - q.z;
    if (ox * ox + oz * oz > a * a) continue;
    const u = (ox * q.dx + oz * q.dz) / a;
    const v = (ox * -q.dz + oz * q.dx) / T.STORM_PUDDLE_HALF_WIDTH;
    if (u * u + v * v <= 1) return true;
  }
  return false;
}

/** La planche garde l'adhérence du sec : 3 m de large au-dessus du vide suffisent. */
export function onPlank(x: number, z: number): boolean {
  return Math.abs(x - PLANK.x) < PLANK.half + 1 && z < PLANK.from && z > PLANK.to;
}
