/**
 * Banc d'essai des raccourcis (Lyon, Hambourg, Rome) : un kart à pleine charge suit une polyligne
 * (poursuite pure) ; on mesure le temps jusqu'à une porte d'arrivée et on compte murs / respawns.
 */
import * as THREE from 'three';
import { Kart } from '../../../src/physics/Kart';
import { FIXED_DT } from '../../../src/physics/tuning';
import type { Difficulty, TrackData } from '../../../src/core/types';

export interface DriveResult {
  time: number;
  reached: boolean;
  wallHits: number;
  respawns: number;
  /** Paramètres t successifs (pour vérifier la continuité). */
  maxTJump: number;
  surfaces: Set<string>;
  minSpeedInside: number;
  /** trackT à chaque pas (pour rejouer la logique des portes du RaceManager). */
  ts: number[];
}

/** Densifie une polyligne (pas ≤ step). */
export function densify(pts: THREE.Vector3[], step = 1): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const n = Math.max(1, Math.ceil(a.distanceTo(b) / step));
    for (let k = 0; k < n; k++) out.push(a.clone().lerp(b, k / n));
  }
  out.push(pts[pts.length - 1].clone());
  return out;
}

/** Points de la ligne centrale décalée (lateral fonction de s) entre s0 et s1. */
export function centerPath(
  spline: { frameAt(s: number, p: THREE.Vector3, t: THREE.Vector3, r: THREE.Vector3): void },
  s0: number,
  s1: number,
  lateral: (s: number) => number = () => 0,
  step = 2,
): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  for (let s = s0; s <= s1 + 1e-6; s += step) {
    spline.frameAt(s, p, t, r);
    out.push(p.clone().addScaledVector(r, lateral(s)).setY(0));
  }
  return out;
}

/**
 * Fait rouler un kart le long de `path` (poursuite pure, plein gaz, sans drift) jusqu'à ce qu'il
 * passe à moins de 3 m du dernier point. `boost` : durée/mult d'un boost appliqué au départ.
 */
export function drivePath(
  track: TrackData,
  path: THREE.Vector3[],
  opts: { boost?: { duration: number; mult: number }; startSpeed?: number; maxTime?: number; lookahead?: number; difficulty?: Difficulty } = {},
): DriveResult {
  const pts = densify(path, 1);
  const k = new Kart(track, { difficulty: opts.difficulty ?? '150cc' });
  const dir = pts[1].clone().sub(pts[0]);
  k.reset(pts[0].clone().setY(track.sampleGround(pts[0].x, pts[0].z)?.height ?? 0), Math.atan2(dir.x, dir.z));
  if (opts.startSpeed) k.velocity.copy(dir.normalize().multiplyScalar(opts.startSpeed));
  if (opts.boost) k.applyBoost(opts.boost.duration, opts.boost.mult);
  const la = opts.lookahead ?? 6;
  let idx = 0;
  let time = 0;
  let reached = false;
  let prevT = track.project(k.position).t;
  let maxTJump = 0;
  const surfaces = new Set<string>();
  let minSpeedInside = Infinity;
  const last = pts[pts.length - 1];
  const maxTime = opts.maxTime ?? 30;
  const ts: number[] = [prevT];
  while (time < maxTime) {
    // avance l'index sur le point le plus proche (fenêtre glissante)
    let best = idx;
    let bestD = Infinity;
    for (let i = idx; i < Math.min(pts.length, idx + 40); i++) {
      const d = (pts[i].x - k.position.x) ** 2 + (pts[i].z - k.position.z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    idx = best;
    const target = pts[Math.min(pts.length - 1, idx + la)];
    const fx = Math.sin(k.yaw);
    const fz = Math.cos(k.yaw);
    const dx = target.x - k.position.x;
    const dz = target.z - k.position.z;
    const rx = -fz;
    const rz = fx;
    const err = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz);
    const steer = Math.max(-1, Math.min(1, 3 * err));
    k.step(FIXED_DT, { steer, throttle: 1, brake: 0, drift: false, trick: false, useItem: false });
    time += FIXED_DT;
    const g = track.sampleGround(k.position.x, k.position.z);
    if (g) surfaces.add(g.surface);
    if (idx > 20 && idx < pts.length - 20) minSpeedInside = Math.min(minSpeedInside, k.speed);
    let d = k.trackT - prevT;
    if (d < -0.5) d += 1;
    if (d > 0.5) d -= 1;
    maxTJump = Math.max(maxTJump, Math.abs(d));
    prevT = k.trackT;
    ts.push(k.trackT);
    if ((last.x - k.position.x) ** 2 + (last.z - k.position.z) ** 2 < 9 && idx > pts.length - 10) {
      reached = true;
      break;
    }
    if (k.respawnCount > 0) break;
  }
  return { time, reached, wallHits: k.wallHitCount, respawns: k.respawnCount, maxTJump, surfaces, minSpeedInside, ts };
}

/**
 * Rejoue la logique des portes de `RaceManager.updateCheckpoints` sur une suite de t : renvoie le nombre
 * de portes franchies dans l'ordre et le nombre de portes attendues entre le premier et le dernier t.
 */
export function replayGates(gates: number[], ts: number[], maxStepT: number): { passed: number; expected: number } {
  const wrap = (d: number): number => (d < -0.5 ? d + 1 : d > 0.5 ? d - 1 : d);
  const n = gates.length;
  const t0 = ts[0];
  let next = gates.findIndex((g) => g > t0);
  if (next < 0) next = 0;
  let passed = 0;
  for (let i = 1; i < ts.length; i++) {
    const prev = ts[i - 1];
    const d = wrap(ts[i] - prev);
    if (d <= 0 || d > maxStepT) continue;
    for (let guard = 0; guard < n; guard++) {
      let rel = gates[next] - prev;
      if (rel < 0) rel += 1;
      if (rel > d) break;
      passed++;
      next = (next + 1) % n;
    }
  }
  let span = wrap(ts[ts.length - 1] - t0);
  if (span < 0) span += 1;
  let expected = 0;
  for (const g of gates) {
    let rel = g - t0;
    if (rel <= 0) rel += 1;
    if (rel <= span) expected++;
  }
  return { passed, expected };
}

/** Prolonge une polyligne : `count` points en amont du premier (pas `step`) et en aval du dernier. */
export function extendPath(path: THREE.Vector3[], step: number, count: number): { before: THREE.Vector3[]; after: THREE.Vector3[] } {
  const d0 = path[1].clone().sub(path[0]).setY(0).normalize();
  const n = path.length;
  const d1 = path[n - 1].clone().sub(path[n - 2]).setY(0).normalize();
  const before: THREE.Vector3[] = [];
  const after: THREE.Vector3[] = [];
  for (let k = count; k >= 1; k--) before.push(path[0].clone().addScaledVector(d0, -step * k).setY(0));
  for (let k = 1; k <= count; k++) after.push(path[n - 1].clone().addScaledVector(d1, step * k).setY(0));
  return { before, after };
}
