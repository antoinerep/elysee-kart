/**
 * Fusée « Remontada » : où rendre la main sans danger. Une table par circuit (un point tous les ≈ 2 m de ligne
 * centrale), calculée une fois à la création du système d'objets : devant le kart, la piste doit être presque droite,
 * avoir un vrai sol sur toute la largeur du couloir, sans tremplin ni zone de vol plané.
 */
import type { TrackData, TrackProjection } from '../core/types';
import { Vector3 } from 'three';
import { ROCKET_LANE_FRAC, ROCKET_SHORTCUT_DIST, ROCKET_VOID_DROP } from '../physics/tuning';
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
  if (!t) {
    cache.set(track, (t = build(track)));
    corridors.set(track, buildCorridors(track));
  }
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

/** Un raccourci rééchantillonné tous les 2 m : x, z, puis remise en main acceptable ou non en chaque point. */
interface Corridor { x: Float32Array; z: Float32Array; ok: Uint8Array }
const corridors = new WeakMap<TrackData, Corridor[]>();
const STEP = 2;

function buildCorridors(track: TrackData): Corridor[] {
  return (track.shortcuts ?? []).map(({ path }) => {
    const xs: number[] = [];
    const zs: number[] = [];
    let skip = 0;
    for (let i = 0; i + 1 < path.length; i++) {
      const [a, b] = [path[i], path[i + 1]];
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      let d = skip;
      for (; d < l; d += STEP) {
        xs.push(a.x + ((b.x - a.x) * d) / l);
        zs.push(a.z + ((b.z - a.z) * d) / l);
      }
      skip = d - l;
    }
    const n = xs.length;
    // Courbure sur une fenêtre de 8 m : la ligne conseillée est une ligne brisée.
    const W = 2;
    const bend = (i: number): number => {
      if (i < W || i + W >= n) return 0;
      const h0 = Math.atan2(xs[i] - xs[i - W], zs[i] - zs[i - W]);
      const h1 = Math.atan2(xs[i + W] - xs[i], zs[i + W] - zs[i]);
      return Math.abs(Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0))) / (W * STEP);
    };
    const near = Math.floor(FUSEE_EXIT_BRAKING / STEP);
    const far = Math.ceil(FUSEE_EXIT_CLEAR_RELAXED / STEP);
    const ok = new Uint8Array(n);
    // Trop près de la sortie : on attend d'être revenu sur la piste.
    for (let i = 0; i + far < n; i++) {
      let q = 1;
      for (let k = near; k <= far && q; k++) if (bend(i + k) > FUSEE_EXIT_CURV_RELAXED) q = 0;
      ok[i] = q;
    }
    return { x: Float32Array.from(xs), z: Float32Array.from(zs), ok };
  });
}

/** Le kart est-il dans le couloir d'un raccourci (repère local loin de la ligne centrale) ? */
export function inCorridor(track: TrackData, pr: TrackProjection): boolean {
  const smp = getTrackSampler(track);
  smp.pointAt(pr.t * smp.length, 0, _p);
  return (_p.x - pr.point.x) ** 2 + (_p.z - pr.point.z) ** 2 > ROCKET_SHORTCUT_DIST ** 2;
}

/** Dans un raccourci, la suite de son chemin (et non de la piste) est-elle assez droite pour rendre la main ? */
export function corridorExitOk(track: TrackData, x: number, z: number): boolean {
  let list = corridors.get(track);
  if (!list) corridors.set(track, (list = buildCorridors(track)));
  let best = Infinity;
  let ok = 0;
  for (const c of list)
    for (let i = 0; i < c.x.length; i++) {
      const d = (c.x[i] - x) ** 2 + (c.z[i] - z) ** 2;
      if (d < best) {
        best = d;
        ok = c.ok[i];
      }
    }
  return ok > 0;
}
