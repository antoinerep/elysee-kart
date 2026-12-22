/**
 * Fusée « Remontada » : où rendre la main sans danger. Une table par circuit (un point tous les ≈ 2 m de ligne
 * centrale), calculée une fois à la création du système d'objets : devant le kart, la piste doit être presque droite,
 * avoir un vrai sol sur toute la largeur du couloir, sans tremplin ni zone de vol plané.
 */
import type { TrackData } from '../core/types';
import { Vector3 } from 'three';
import { ROCKET_LANE_FRAC, ROCKET_VOID_DROP } from '../physics/tuning';
import { getTrackSampler } from '../ai/trackSampler';
import { FUSEE_EXIT_BRAKING, FUSEE_EXIT_CLEAR, FUSEE_EXIT_CLEAR_RELAXED, FUSEE_EXIT_CURV, FUSEE_EXIT_CURV_RELAXED, FUSEE_EXIT_LANDING } from './itemTuning';

/** 0 = jamais, 1 = acceptable (virage doux, si l'attente dure), 2 = idéal. */
export type RocketExitGrade = 0 | 1 | 2;

const cache = new WeakMap<TrackData, Uint8Array>();
const _p = new Vector3();

function build(track: TrackData): Uint8Array {
  const smp = getTrackSampler(track);
  const n = smp.n;
  const near = Math.floor(FUSEE_EXIT_BRAKING / smp.ds);
  const far1 = Math.ceil(FUSEE_EXIT_CLEAR_RELAXED / smp.ds);
  const far2 = Math.ceil(FUSEE_EXIT_CLEAR / smp.ds);
  // Sol sûr et courbure de chaque point, puis pire cas sur la distance dégagée.
  const solid = new Uint8Array(n);
  const lane = track.roadHalfWidth * ROCKET_LANE_FRAC + 1;
  for (let i = 0; i < n; i++) {
    let q = 1;
    for (let l = -1; l <= 1 && q > 0; l++) {
      smp.pointAt(i * smp.ds, l * lane, _p);
      const y = _p.y;
      const g = track.sampleGround(_p.x, _p.z);
      if (!g || g.height < y - ROCKET_VOID_DROP || g.surface === 'ramp') q = 0;
    }
    solid[i] = q;
  }
  // Tremplins : du pied à la réception (zone de vol plané : jusqu'au poser).
  for (const r of track.ramps) {
    const s0 = track.project(r.position).t * smp.length;
    const len = (r.glide ? smp.wrap(r.glide.landingT * smp.length - s0) : 0) + FUSEE_EXIT_LANDING;
    for (let d = 0; d <= len; d += smp.ds) solid[Math.floor(smp.wrap(s0 + d) / smp.ds) % n] = 0;
  }
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let q = 2;
    for (let k = 0; k <= far2 && q > 0; k++) {
      const j = (i + k) % n;
      // Pendant le freinage la fusée tourne encore toute seule : seul le sol compte.
      const c = k < near ? 0 : Math.abs(smp.curv[j]);
      const ok = !solid[j] || c > FUSEE_EXIT_CURV_RELAXED ? 0 : c > FUSEE_EXIT_CURV ? 1 : 2;
      if (k <= far1) q = Math.min(q, ok);
      else if (ok < 2) q = Math.min(q, 1);
    }
    out[i] = q;
  }
  return out;
}

/** Prépare la table du circuit (hors boucle chaude). */
export function prepareRocketExits(track: TrackData): Uint8Array {
  let t = cache.get(track);
  if (!t) cache.set(track, (t = build(track)));
  return t;
}

/** Qualité d'une remise en main demandée à l'abscisse `s` (m) de la ligne centrale. */
export function rocketExitGrade(track: TrackData, s: number): RocketExitGrade {
  const smp = getTrackSampler(track);
  return prepareRocketExits(track)[Math.floor(smp.wrap(s) / smp.ds) % smp.n] as RocketExitGrade;
}

/** Y a-t-il un endroit de qualité ≥ `min` entre les abscisses `s + from` et `s + to` (m) ? */
export function rocketExitAhead(track: TrackData, s: number, from: number, to: number, min: RocketExitGrade): boolean {
  const smp = getTrackSampler(track);
  const table = prepareRocketExits(track);
  const i0 = Math.floor(smp.wrap(s + from) / smp.ds);
  const cells = Math.ceil((to - from) / smp.ds);
  for (let k = 0; k <= cells; k++) if (table[(i0 + k) % smp.n] >= min) return true;
  return false;
}
