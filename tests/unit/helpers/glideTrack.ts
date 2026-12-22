/** Circuits synthétiques du vol plané : ligne droite le long de +Z avec un tremplin, un vide éventuel et un palier d'arrivée. */
import { CatmullRomCurve3, Group, Vector3 } from 'three';
import type { GroundHit, KartInput, RampInfo, TrackData, TrackProjection } from '../../../src/core/types';

export const GT_LENGTH = 2000;
export const GT_RAMP_Z = 150;
export const GT_RAMP_LEN = 6;
export const GT_RAMP_H = 1.8;
export const GT_LIP_Z = GT_RAMP_Z + GT_RAMP_LEN;

export interface GlideTrackOptions {
  launchUp?: number;
  /** Présent = tremplin « vol » (landingZ en m). */
  glide?: { landingZ: number; maxTime?: number };
  /** Vide (sol absent) entre ces deux z. */
  gap?: [number, number];
  /** Hauteur du sol au-delà de `stepZ`. */
  step?: { z: number; height: number };
  wallHalfWidth?: number;
  /** Bas-côté au-delà de ce |x| (défaut : route partout). */
  roadHalfWidth?: number;
}

export function glideTrack(o: GlideTrackOptions = {}): TrackData {
  const W = o.wallHalfWidth ?? 14;
  const R = o.roadHalfWidth ?? W;
  const hit: GroundHit = { height: 0, normal: new Vector3(0, 1, 0), surface: 'road' };
  const proj: TrackProjection = { t: 0, point: new Vector3(), tangent: new Vector3(0, 0, 1), lateral: 0 };
  const ramp: RampInfo = { position: new Vector3(0, 0, GT_RAMP_Z), forward: new Vector3(0, 0, 1), launchUp: o.launchUp ?? 16 };
  if (o.glide) (ramp as { glide?: { landingT: number; maxTime?: number } }).glide = { landingT: o.glide.landingZ / GT_LENGTH, maxTime: o.glide.maxTime };
  return {
    name: 'glide-test',
    root: new Group(),
    centerline: new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(0, 0, GT_LENGTH / 2), new Vector3(0, 0, GT_LENGTH)]),
    roadHalfWidth: R,
    wallHalfWidth: W,
    length: GT_LENGTH,
    spawn: { position: new Vector3(0, 0, 0), forward: new Vector3(0, 0, 1) },
    ramps: [ramp],
    sampleGround(x: number, z: number) {
      if (o.gap && z > o.gap[0] && z < o.gap[1]) return null;
      const onRamp = z >= GT_RAMP_Z && z <= GT_LIP_Z;
      hit.height = onRamp ? (GT_RAMP_H * (z - GT_RAMP_Z)) / GT_RAMP_LEN : o.step && z >= o.step.z ? o.step.height : 0;
      hit.surface = onRamp ? 'ramp' : Math.abs(x) <= R ? 'road' : 'offroad';
      return hit;
    },
    project(p: Vector3) {
      proj.point.set(0, 0, p.z);
      proj.lateral = -p.x;
      proj.t = (((p.z % GT_LENGTH) + GT_LENGTH) % GT_LENGTH) / GT_LENGTH;
      return proj;
    },
  };
}

export function gi(p: Partial<KartInput> = {}): KartInput {
  return { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false, ...p };
}
