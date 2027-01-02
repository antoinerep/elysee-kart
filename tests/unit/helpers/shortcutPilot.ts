/**
 * Pilote d'essai des raccourcis (essai, Lille, Paris, Monistrol) : poursuite pure + gestion de la
 * vitesse selon la courbure à venir (freine avant les virages serrés, plein gaz sinon). Sert à
 * comparer « tracé principal » et « raccourci » avec le même pilote, et à vérifier qu'un tour
 * passant par le raccourci reste valide (portes de checkpoint franchies dans l'ordre, cf. RaceManager).
 */
import * as THREE from 'three';
import { Kart } from '../../../src/physics/Kart';
import { CHECKPOINT_MAX_STEP_T, FIXED_DT } from '../../../src/physics/tuning';
import type { Difficulty, TrackData } from '../../../src/core/types';

export interface PilotResult {
  time: number;
  reached: boolean;
  wallHits: number;
  respawns: number;
  surfaces: Set<string>;
  minSpeed: number;
  /** Plus grand saut de trackT entre deux pas. */
  maxTJump: number;
  /** Suite des trackT (un par pas). */
  ts: number[];
}

/** Densifie une polyligne (pas ≤ step), y ignoré. */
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

/** Ligne centrale (décalée de lateral(s)) entre s0 et s1 (s1 peut dépasser L : bouclage). */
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

/** Lissage (moyenne glissante) d'une polyligne densifiée, extrémités fixes. */
export function smooth(pts: THREE.Vector3[], radius = 3, passes = 2): THREE.Vector3[] {
  let cur = pts.map((p) => p.clone());
  for (let k = 0; k < passes; k++) {
    const next = cur.map((p) => p.clone());
    for (let i = radius; i < cur.length - radius; i++) {
      next[i].set(0, 0, 0);
      for (let j = -radius; j <= radius; j++) next[i].add(cur[i + j]);
      next[i].multiplyScalar(1 / (2 * radius + 1));
    }
    cur = next;
  }
  return cur;
}

/**
 * Roule le long de `path` jusqu'à moins de 3 m du dernier point. Vitesse cible selon la courbure
 * (accélération latérale `latAcc`), poursuite pure à distance `4 + 0.25 v`.
 */
export function pilot(
  track: TrackData,
  path: THREE.Vector3[],
  opts: { startSpeed?: number; maxTime?: number; latAcc?: number; difficulty?: Difficulty; onStep?: (k: Kart, time: number) => void } = {},
): PilotResult {
  const pts = densify(path, 1);
  const n = pts.length;
  // Cap de chaque point (pour la courbure)
  const head = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 2)];
    const b = pts[Math.min(n - 1, i + 2)];
    head[i] = Math.atan2(b.x - a.x, b.z - a.z);
  }
  const k = new Kart(track, { difficulty: opts.difficulty ?? '150cc' });
  const d0 = pts[Math.min(n - 1, 3)].clone().sub(pts[0]);
  const g0 = track.sampleGround(pts[0].x, pts[0].z);
  k.reset(pts[0].clone().setY(g0 ? g0.height : 0), Math.atan2(d0.x, d0.z));
  if (opts.startSpeed) k.velocity.copy(d0.normalize().multiplyScalar(opts.startSpeed));
  const latAcc = opts.latAcc ?? 16;
  let idx = 0;
  let time = 0;
  let reached = false;
  let minSpeed = Infinity;
  let maxTJump = 0;
  let prevT = track.project(k.position).t;
  const ts: number[] = [];
  const surfaces = new Set<string>();
  const last = pts[n - 1];
  const maxTime = opts.maxTime ?? 40;
  while (time < maxTime) {
    let best = idx;
    let bestD = Infinity;
    for (let i = idx; i < Math.min(n, idx + 40); i++) {
      const d = (pts[i].x - k.position.x) ** 2 + (pts[i].z - k.position.z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    idx = best;
    const v = Math.max(0, k.speed);
    const la = Math.round(4 + 0.25 * v);
    const target = pts[Math.min(n - 1, idx + la)];
    const fx = Math.sin(k.yaw);
    const fz = Math.cos(k.yaw);
    const dx = target.x - k.position.x;
    const dz = target.z - k.position.z;
    const err = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz);
    // Vitesse admissible : rayon minimal sur la distance de freinage à venir
    let vAllowed = Infinity;
    const horizon = Math.min(n - 3, idx + Math.round(6 + v * 1.2));
    for (let i = idx + 2; i < horizon; i += 2) {
      let dh = head[Math.min(n - 1, i + 4)] - head[i];
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const curv = Math.abs(dh) / 4;
      if (curv < 1e-4) continue;
      const vr = Math.sqrt(latAcc / curv);
      // freinage possible (~14 m/s²) sur la distance restante
      const dist = i - idx;
      vAllowed = Math.min(vAllowed, Math.sqrt(vr * vr + 2 * 14 * dist));
    }
    const brake = v > vAllowed + 0.5 ? 1 : 0;
    const throttle = brake ? 0 : v > vAllowed - 0.5 ? 0.3 : 1;
    k.step(FIXED_DT, { steer: Math.max(-1, Math.min(1, 3 * err)), throttle, brake, drift: false, trick: false, useItem: false });
    time += FIXED_DT;
    opts.onStep?.(k, time);
    const g = track.sampleGround(k.position.x, k.position.z);
    if (g) surfaces.add(g.surface);
    if (idx > 5 && idx < n - 5) minSpeed = Math.min(minSpeed, k.speed);
    let d = k.trackT - prevT;
    if (d < -0.5) d += 1;
    if (d > 0.5) d -= 1;
    maxTJump = Math.max(maxTJump, Math.abs(d));
    prevT = k.trackT;
    ts.push(k.trackT);
    if ((last.x - k.position.x) ** 2 + (last.z - k.position.z) ** 2 < 9 && idx > n - 10) {
      reached = true;
      break;
    }
    if (k.respawnCount > 0) break;
  }
  return { time, reached, wallHits: k.wallHitCount, respawns: k.respawnCount, surfaces, minSpeed, maxTJump, ts };
}

/**
 * Rejoue la logique de portes du RaceManager sur une suite de trackT ; renvoie le nombre de portes
 * franchies dans l'ordre depuis la porte `first` (attendue en premier).
 */
export function gatesPassed(gates: number[], ts: number[], first: number): number {
  let next = first;
  let passed = 0;
  for (let i = 1; i < ts.length; i++) {
    const prev = ts[i - 1];
    let d = ts[i] - prev;
    if (d < -0.5) d += 1;
    if (d <= 0 || d > CHECKPOINT_MAX_STEP_T) continue;
    for (let guard = 0; guard < gates.length; guard++) {
      let rel = gates[next] - prev;
      if (rel < 0) rel += 1;
      if (rel > d) break;
      passed++;
      next = (next + 1) % gates.length;
    }
  }
  return passed;
}
