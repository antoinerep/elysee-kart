/**
 * Mesure unifiée du gain d'un raccourci signalé (docs/SHORTCUTS.md) : un kart 150cc sans drift ni objet
 * part 80 m avant l'entrée (départ arrêté, même condition des deux côtés) et s'arrête 70 m après la sortie.
 * Deux pilotes : `drivePath` (poursuite pure, plein gaz) et `pilot` (poursuite + freinage selon la
 * courbure, tracé lissé) ; on garde le meilleur temps de chaque côté. Référence = meilleure de 5 lignes
 * parallèles sur la piste principale (−6, −3, 0, +3, +6 m). Gain = référence − raccourci (s). Compte aussi les pads de boost touchés dans
 * le passage (`Kart.boostPadCount`) et rejoue les portes de checkpoint (logique du RaceManager).
 */
import * as THREE from 'three';
import type { Difficulty, ShortcutInfo, TrackData } from '../../../src/core/types';
import type { TrackSpline } from '../../../src/track/TrackBuilder';
import { CHECKPOINT_MAX_STEP_T } from '../../../src/physics/tuning';
import { centerPath, densify, drivePath, extendPath, replayGates, type DriveResult } from './shortcutDrive';
import { pilot, smooth } from './shortcutPilot';

export type SplineTrack = TrackData & { spline: TrackSpline };

/** Repère de piste minimal utilisé par la mesure (TrackSpline ou son miroir). */
export interface SplineLike {
  frameAt(s: number, p: THREE.Vector3, t: THREE.Vector3, r: THREE.Vector3): void;
  lateralOf(x: number, z: number): number;
}

/**
 * Spline d'un circuit, y compris la variante miroir (`mirrorOf`, symétrie X) : repère symétrisé,
 * droite recalculée (= (−tz, 0, tx)), latéral inversé.
 */
export function splineOf(track: TrackData): SplineLike {
  const direct = (track as Partial<SplineTrack>).spline;
  if (direct) return direct;
  const orig = (track as TrackData & { mirrorOf?: TrackData }).mirrorOf as Partial<SplineTrack> | undefined;
  const sp = orig?.spline;
  if (!sp) throw new Error(`${track.name} : pas de spline`);
  return {
    frameAt(s, p, t, r) {
      sp.frameAt(s, p, t, r);
      p.x = -p.x;
      t.x = -t.x;
      r.set(-t.z, 0, t.x);
    },
    lateralOf: (x, z) => -sp.lateralOf(-x, z),
  };
}

export interface ShortcutGain {
  name: string;
  /** Longueur de la piste principale contournée (m). */
  mainSpan: number;
  /** Longueur du tracé conseillé (m). */
  pathLength: number;
  cutTime: number;
  mainTime: number;
  gain: number;
  cut: DriveResult;
  gates: { passed: number; expected: number };
  /** Points du tracé conseillé (densifiés à 0,5 m) posés sur une surface 'boost'. */
  padSamples: number;
}

export function shortcutSpan(track: TrackData, sc: ShortcutInfo): { sIn: number; sOut: number } {
  const L = track.length;
  const sIn = sc.entryT * L;
  let sOut = sc.exitT * L;
  if (sOut < sIn) sOut += L;
  return { sIn, sOut };
}

/** Meilleur temps sur la piste principale entre s0 et s1 (5 lignes parallèles). */
export function bestMainTime(track: TrackData, s0: number, s1: number, difficulty?: Difficulty): number {
  const spline = splineOf(track);
  let best = Infinity;
  for (const lat of [-6, -3, 0, 3, 6]) {
    const line = centerPath(spline, s0, s1, (s) => lat * Math.min(1, (s - s0) / 20, (s1 - s) / 20));
    for (const r of [drivePath(track, line, { difficulty }), pilot(track, smooth(densify(line, 1), 3, 2), { latAcc: 20, difficulty })]) {
      if (r.reached && r.respawns === 0) best = Math.min(best, r.time);
    }
  }
  return best;
}

/**
 * Routes « approche → tracé conseillé → retour » essayées pour la mesure : (a) prolongement de l'axe du
 * passage (embouchures alignées sur la route), (b) glissement latéral vers l'embouchure sur 28 m
 * (embouchures perpendiculaires à la route).
 */
export function shortcutRoutes(track: TrackData, sc: ShortcutInfo, before = 80, after = 70): THREE.Vector3[][] {
  const spline = splineOf(track);
  const { sIn, sOut } = shortcutSpan(track, sc);
  const ext = extendPath(sc.path, 8, 3);
  const a = [
    ...centerPath(spline, sIn - before, sIn - 45),
    ...ext.before,
    ...sc.path,
    ...ext.after,
    ...centerPath(spline, sOut + 40, sOut + after),
  ];
  const lim = track.roadHalfWidth - 1;
  const clampLat = (v: number): number => Math.max(-lim, Math.min(lim, v));
  const latIn = clampLat(spline.lateralOf(sc.path[0].x, sc.path[0].z));
  const last = sc.path[sc.path.length - 1];
  const latOut = clampLat(spline.lateralOf(last.x, last.z));
  const ramp = (x: number): number => Math.max(0, Math.min(1, x));
  const b = [
    ...centerPath(spline, sIn - before, sIn - 8, (s) => latIn * ramp((s - (sIn - 40)) / 28)),
    ...sc.path,
    ...centerPath(spline, sOut + 8, sOut + after, (s) => latOut * ramp(1 - (s - (sOut + 12)) / 28)),
  ];
  return [a, b];
}

export function measureShortcut(track: TrackData, index = 0, difficulty?: Difficulty): ShortcutGain {
  const sc = track.shortcuts?.[index];
  if (!sc) throw new Error(`${track.name} : pas de raccourci ${index}`);
  const { sIn, sOut } = shortcutSpan(track, sc);
  let cut: DriveResult | null = null;
  for (const route of shortcutRoutes(track, sc)) {
    const p = pilot(track, smooth(densify(route, 1), 3, 2), { latAcc: 20, difficulty });
    for (const r of [drivePath(track, route, { difficulty }), { ...p, minSpeedInside: p.minSpeed }]) {
      if (!r.reached || r.respawns > 0 || r.wallHits > 0) continue;
      if (!cut || r.time < cut.time) cut = r;
    }
  }
  if (!cut) cut = drivePath(track, shortcutRoutes(track, sc)[0]);
  const mainTime = bestMainTime(track, sIn - 80, sOut + 70, difficulty);
  let pathLength = 0;
  for (let i = 1; i < sc.path.length; i++) pathLength += Math.hypot(sc.path[i].x - sc.path[i - 1].x, sc.path[i].z - sc.path[i - 1].z);
  let padSamples = 0;
  for (const p of densify(sc.path, 0.5)) if (track.sampleGround(p.x, p.z)?.surface === 'boost') padSamples++;
  return {
    name: sc.name,
    mainSpan: sOut - sIn,
    pathLength,
    cutTime: cut.time,
    mainTime,
    gain: mainTime - cut.time,
    cut,
    gates: replayGates(track.checkpoints ?? [], cut.ts, CHECKPOINT_MAX_STEP_T),
    padSamples,
  };
}
