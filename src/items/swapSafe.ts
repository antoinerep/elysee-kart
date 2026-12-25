/**
 * Coup d'État : où poser un kart sans danger. Une table par circuit, calculée une fois : sur les COUP_CLEAR m qui suivent, un vrai
 * sol sur toute la chaussée et aucune zone de vol plané. Un joueur surpris, mains lâchées, ne tombe donc pas.
 */
import { Vector3 } from 'three';
import { getTrackSampler } from '../ai/trackSampler';
import type { TrackData } from '../core/types';
import { ROCKET_VOID_DROP } from '../physics/tuning';
import { COUP_CLEAR, COUP_EDGE_MARGIN, COUP_OBSTACLE_AHEAD, COUP_OBSTACLE_BACK, COUP_OBSTACLE_SIDE } from './itemTuning';

const cache = new WeakMap<TrackData, Uint8Array>();

function build(track: TrackData): Uint8Array {
  const smp = getTrackSampler(track);
  const { n, ds } = smp;
  const p = new Vector3();
  const lane = Math.max(0, track.roadHalfWidth - COUP_EDGE_MARGIN);
  const solid = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let ok = 1;
    for (let l = -1; l <= 1; l++) {
      smp.pointAt(i * ds, l * lane, p);
      const y = p.y;
      const g = track.sampleGround(p.x, p.z);
      if (!g || g.height < y - ROCKET_VOID_DROP) ok = 0;
    }
    solid[i] = ok;
  }
  for (const r of track.ramps) {
    if (!r.glide) continue;
    const s0 = track.project(r.position).t * smp.length;
    const len = smp.wrap(r.glide.landingT * smp.length - s0);
    for (let d = 0; d <= len; d += ds) solid[Math.floor(smp.wrap(s0 + d) / ds) % n] = 0;
  }
  const out = new Uint8Array(n);
  const far = Math.ceil(COUP_CLEAR / ds);
  let clear = 0;
  // Deux tours à rebours : la fin de la boucle connaît le début.
  for (let k = 2 * n - 1; k >= 0; k--) {
    clear = solid[k % n] ? clear + 1 : 0;
    out[k % n] = clear > far ? 1 : 0;
  }
  return out;
}

/** Prépare la table du circuit (hors boucle chaude). */
export function prepareSwapSafe(track: TrackData): Uint8Array {
  let t = cache.get(track);
  if (!t) cache.set(track, (t = build(track)));
  return t;
}

/** Peut-on poser un kart au paramètre `t` de la ligne centrale ? */
export function swapSafe(track: TrackData, t: number): boolean {
  const smp = getTrackSampler(track);
  return prepareSwapSafe(track)[Math.floor(smp.wrap(t * smp.length) / smp.ds) % smp.n] === 1;
}

/** Aucun obstacle solide (pilier de la Porte de Brandebourg, char…) juste devant ni contre ce point, dans le sens de la piste. */
export function swapClear(track: TrackData, at: Vector3): boolean {
  const list = track.movingObstacles;
  if (!list || list.length === 0) return true;
  const { tangent } = track.project(at);
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    const dx = o.position.x - at.x;
    const dz = o.position.z - at.z;
    const along = dx * tangent.x + dz * tangent.z;
    if (along < -COUP_OBSTACLE_BACK - o.radius || along > COUP_OBSTACLE_AHEAD + o.radius) continue;
    if (Math.abs(dx * tangent.z - dz * tangent.x) < COUP_OBSTACLE_SIDE + o.radius) return false;
  }
  return true;
}
