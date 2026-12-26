/**
 * Monistrol, « La burle » — ce qui se joue : rafales du nord, neige tassée, plaques de verglas et congères. Les rafales sont une
 * fonction pure du temps de course, le sol une fonction pure de la position : même course pour tous, sans message réseau.
 * Le vent ne souffle que sur les parties ouvertes (sous-bois du haut, prés de la remontée) : ni dans les gorges, ni entre les
 * maisons, ni à l'approche d'un tremplin. Le dessin est dans `burle.ts`, `burleSnow.ts` et `burleDecor.ts`.
 */
import * as THREE from 'three';
import type { GroundHit, TrackStorm } from '../../../core/types';
import * as T from '../../../physics/tuning';
import type { BuiltTrack, TrackSpline } from '../../TrackBuilder';
import { drawGusts, exposureTable, smooth, stepGusts, type GustRules, type Wind } from '../common/gusts';
import type { RoadHeapSpec } from '../lille/braderieMoules';

export const BURLE_GUSTS: GustRules = {
  warn: T.BURLE_GUST_WARN,
  rise: T.BURLE_GUST_RISE,
  hold: T.BURLE_GUST_HOLD,
  fall: T.BURLE_GUST_FALL,
  cycle: T.BURLE_GUST_CYCLE,
  count: T.BURLE_GUSTS,
  min: T.BURLE_GUST_MIN,
  speed: T.BURLE_WIND_SPEED,
  calmStart: T.BURLE_CALM_START,
};

/** Tronçons ouverts au vent et à la neige tassée [début, fin, part] (m). Le premier tremplin est à s ≈ 520, la réception du vol à 953. */
export const BURLE_OPEN: ReadonlyArray<readonly [number, number, number]> = [
  [318, 494, 0.85],
  [984, 1290, 1],
];

/** Plaques de verglas : en ligne presque droite, d'un seul côté, loin des tremplins et des pads. */
export const BURLE_ICE: readonly RoadHeapSpec[] = [
  { s: 352, lat: -3.9 },
  { s: 1034, lat: 4 },
  { s: 1226, lat: -4.1 },
];

/** Congères de la chaussée, au bord des trajectoires. */
export const BURLE_DRIFTS: readonly RoadHeapSpec[] = [
  { s: 78, lat: 5.9 },
  { s: 228, lat: -5.9 },
  { s: 306, lat: 5.9 },
  { s: 412, lat: 5.8 },
  { s: 468, lat: -5.9 },
  { s: 1000, lat: -5.9 },
  { s: 1108, lat: 5.7 },
  { s: 1182, lat: -5.8 },
  { s: 1272, lat: 5.8 },
  { s: 1398, lat: -5.9 },
];

/** Direction générale du vent (rad, 0 = +Z, le sud du circuit). */
export const BURLE_HEADING = -0.15;

interface Ice {
  readonly x: number;
  readonly z: number;
  readonly dx: number;
  readonly dz: number;
}

export interface BurleWind extends Omit<TrackStorm, keyof Wind>, Wind {
  readonly gentle: number;
  step(raceTime: number): void;
  /** Neige tassée au sol (0..1) à l'abscisse relative `t`. */
  snow(t: number): number;
  /** Position sur une plaque de verglas ? */
  onIce(x: number, z: number): boolean;
}

export function buildBurleWind(spline: TrackSpline): BurleWind {
  const L = spline.length;
  const gusts = drawGusts(43120, BURLE_GUSTS, (rnd) => BURLE_HEADING + (rnd() - 0.5) * 0.7);
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const ice: Ice[] = BURLE_ICE.map(({ s, lat }) => {
    spline.frameAt(s, p, t, r);
    return { x: p.x + r.x * lat, z: p.z + r.z * lat, dx: t.x, dz: t.z };
  });
  const A = T.BURLE_ICE_HALF_LENGTH;
  const B = T.BURLE_ICE_HALF_WIDTH;
  const wind: BurleWind = {
    windX: 0,
    windZ: 0,
    dirX: Math.sin(BURLE_HEADING),
    dirZ: Math.cos(BURLE_HEADING),
    force: 0,
    warn: 0,
    gentle: T.BURLE_GENTLE,
    marks: [],
    exposure: exposureTable(L, BURLE_OPEN, T.BURLE_SHELTER_BLEND),
    snow: exposureTable(L, BURLE_OPEN.map(([a, b]) => [a, b, 1] as const), T.BURLE_SHELTER_BLEND),
    step(raceTime) {
      stepGusts(wind, gusts, BURLE_GUSTS, raceTime);
    },
    onIce(x, z) {
      for (let i = 0; i < ice.length; i++) {
        const q = ice[i];
        const ox = x - q.x;
        const oz = z - q.z;
        if (ox * ox + oz * oz > A * A) continue;
        const u = (ox * q.dx + oz * q.dz) / A;
        const v = (ox * -q.dz + oz * q.dx) / B;
        if (u * u + v * v <= 1) return true;
      }
      return false;
    },
  };
  return wind;
}

/** Branche le vent et le sol d'hiver. À appeler avant `installRoadHeaps`, qui garde la main sur les congères. */
export function installBurleWind(track: BuiltTrack, wind: BurleWind): void {
  const spline = track.spline;
  const probe = new THREE.Vector3();
  const base = track.sampleGround.bind(track);
  track.sampleGround = (x: number, z: number): GroundHit | null => {
    const h = base(x, z);
    if (!h) return null;
    h.slide = 0;
    // Tremplins, pads, bas-côtés et eau gardent leurs réglages.
    if (h.surface !== 'road' && h.surface !== 'cobbles') return h;
    const k = smooth(wind.snow(spline.project(probe.set(x, 0, z)).t));
    if (k <= 0) return h;
    const ice = wind.onIce(x, z);
    h.grip = (h.grip ?? 1) * (ice ? T.BURLE_ICE_GRIP : 1 - (1 - T.BURLE_SNOW_GRIP) * k);
    h.slide = ice ? T.BURLE_ICE_SLIDE : T.BURLE_SNOW_SLIDE * k;
    h.speedMult = (h.speedMult ?? 1) * (1 - (1 - T.BURLE_SNOW_SPEED) * k);
    return h;
  };
  const before = track.stepObstacles?.bind(track);
  track.stepObstacles = (raceTime) => {
    before?.(raceTime);
    wind.step(raceTime);
  };
  track.storm = wind;
}
