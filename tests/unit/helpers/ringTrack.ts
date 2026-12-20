/** Piste circulaire plate (rayon R) pour les tests : t croissant = lacet croissant (virage à gauche). */
import { CatmullRomCurve3, Group, Vector3 } from 'three';
import type { GroundHit, TrackData, TrackProjection } from '../../../src/core/types';

export function ringTrack(R = 60, wallHalfWidth = 13, opts: { checkpoints?: number[] } = {}): TrackData {
  const L = 2 * Math.PI * R;
  const hit: GroundHit = { height: 0, normal: new Vector3(0, 1, 0), surface: 'road' };
  const proj: TrackProjection = { t: 0, point: new Vector3(), tangent: new Vector3(), lateral: 0 };
  const pts: Vector3[] = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    pts.push(new Vector3(R * Math.sin(a), 0, R * Math.cos(a)));
  }
  const curve = new CatmullRomCurve3(pts, true);
  const point = (t: number, out: Vector3): Vector3 => out.set(R * Math.sin(2 * Math.PI * t), 0, R * Math.cos(2 * Math.PI * t));
  return {
    name: 'ring-test',
    root: new Group(),
    centerline: curve,
    roadHalfWidth: wallHalfWidth - 2,
    wallHalfWidth,
    length: L,
    spawn: { position: point(-6 / L, new Vector3()), forward: new Vector3(1, 0, 0) },
    ramps: [],
    checkpoints: opts.checkpoints,
    sampleGround(x: number, z: number) {
      const r = Math.hypot(x, z);
      hit.surface = Math.abs(r - R) <= wallHalfWidth - 2 ? 'road' : 'offroad';
      return hit;
    },
    project(p: Vector3) {
      const a = Math.atan2(p.x, p.z);
      proj.t = (((a / (2 * Math.PI)) % 1) + 1) % 1;
      point(proj.t, proj.point);
      proj.tangent.set(Math.cos(a), 0, -Math.sin(a));
      proj.lateral = Math.hypot(p.x, p.z) - R;
      return proj;
    },
  };
}
