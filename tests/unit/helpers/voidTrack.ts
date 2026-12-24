/**
 * Anneau perché sans barrière, pour la règle de chute : rayon 200 m (tour d'environ 1 257 m), route à 20 m de haut, vide au-delà
 * de `halfWidthAt`. Bas-côté et murs autour de la ligne seulement, tronçon étroit, un tremplin et un trou à sauter.
 */
import { CatmullRomCurve3, Group, Vector3 } from 'three';
import type { GroundHit, KartInput, TrackData, TrackProjection } from '../../../src/core/types';
import type { Kart } from '../../../src/physics/Kart';

export const VT_R = 200;
export const VT_L = 2 * Math.PI * VT_R;
export const VT_Y = 20;
export const VT_FOOT = 500;
export const VT_LIP = 506;
export const VT_GAP = 8;
export const VT_RAMP_H = 1.2;
export const VT_LAUNCH = 11;
/** Drapeaux (m après la ligne) : avant le trou, puis après. */
export const VT_FLAGS = [330, 700];

const safe = (s: number): boolean => s > VT_L - 100 || s < 130;
const width = (s: number): number => (safe(s) ? 8 : s >= 440 && s <= 560 ? 4.5 : 6);

export function voidTrack(over: Partial<TrackData> = {}): TrackData {
  const at = (t: number, lat: number, out: Vector3): Vector3 => {
    const a = 2 * Math.PI * t;
    return out.set((VT_R + lat) * Math.sin(a), VT_Y, (VT_R + lat) * Math.cos(a));
  };
  const pts = Array.from({ length: 128 }, (_, i) => at(i / 128, 0, new Vector3()));
  const hit: GroundHit = { height: VT_Y, normal: new Vector3(0, 1, 0), surface: 'road' };
  const proj: TrackProjection = { t: 0, point: new Vector3(), tangent: new Vector3(), lateral: 0 };
  const tOf = (x: number, z: number): number => (Math.atan2(x, z) / (2 * Math.PI) + 1) % 1;
  const foot = VT_FOOT / VT_L;
  return {
    name: 'void-test',
    root: new Group(),
    centerline: new CatmullRomCurve3(pts, true),
    roadHalfWidth: 8,
    wallHalfWidth: 13,
    length: VT_L,
    spawn: { position: at(1 - 6 / VT_L, 0, new Vector3()), forward: new Vector3(1, 0, 0) },
    ramps: [{ position: at(foot, 0, new Vector3()), forward: new Vector3(Math.cos(2 * Math.PI * foot), 0, -Math.sin(2 * Math.PI * foot)), launchUp: VT_LAUNCH }],
    halfWidthAt: (t) => width(t * VT_L),
    fall: { flags: VT_FLAGS.map((s) => ({ t: s / VT_L })) },
    sampleGround(x, z) {
      const s = tOf(x, z) * VT_L;
      const lat = Math.abs(Math.hypot(x, z) - VT_R);
      const road = lat <= width(s);
      if (!road && !safe(s)) return null;
      if (s > VT_LIP && s < VT_LIP + VT_GAP) return null;
      const ramp = s >= VT_FOOT && s <= VT_LIP;
      hit.height = VT_Y + (ramp ? (VT_RAMP_H * (s - VT_FOOT)) / (VT_LIP - VT_FOOT) : 0);
      hit.surface = ramp ? 'ramp' : road ? 'road' : 'offroad';
      return hit;
    },
    project(p) {
      proj.t = tOf(p.x, p.z);
      at(proj.t, 0, proj.point);
      const a = 2 * Math.PI * proj.t;
      proj.tangent.set(Math.cos(a), 0, -Math.sin(a));
      proj.lateral = Math.hypot(p.x, p.z) - VT_R;
      return proj;
    },
    ...over,
  };
}

/** Pose le kart à `s` m de la ligne, à `lat` m du centre, dans le sens de la course, à `v` m/s. */
export function putAt(k: Kart, s: number, lat = 0, v = 0): void {
  const a = (2 * Math.PI * s) / VT_L;
  k.reset(new Vector3((VT_R + lat) * Math.sin(a), VT_Y, (VT_R + lat) * Math.cos(a)), Math.atan2(Math.cos(a), -Math.sin(a)));
  k.trackT = (((s / VT_L) % 1) + 1) % 1;
  k.trackTangent.set(Math.cos(a), 0, -Math.sin(a));
  k.velocity.copy(k.trackTangent).multiplyScalar(v);
  k.speed = v;
}

/** Conduite au centre de la route. `out` réutilisé. */
export function follow(k: Kart, out: KartInput, throttle = 1): KartInput {
  let dy = Math.atan2(k.trackTangent.x, k.trackTangent.z) - k.yaw;
  dy -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI;
  out.steer = Math.max(-1, Math.min(1, -3 * dy - 0.12 * k.lateral));
  out.throttle = throttle;
  return out;
}

/** Arc parcouru depuis la ligne (m). */
export const arc = (k: Kart): number => k.trackT * VT_L;
