/**
 * Pilote d'essai des raccourcis fous : un humain seul dans une vraie course (portes, ratés, retours), départ arrêté
 * `BEFORE` m avant l'entrée, chrono arrêté `AFTER` m après la sortie. Suit une polyligne (poursuite pure, freinage selon
 * la courbure) ; après un raté, il reprend la route normale.
 */
import * as THREE from 'three';
import { RaceManager, type RaceOptions } from '../../../src/core/RaceManager';
import type { GameEvent, HardShortcut, KartInput, TrackData } from '../../../src/core/types';
import { FIXED_DT } from '../../../src/physics/tuning';
import { splineOf } from './shortcutGain';
import { centerPath } from './shortcutPilot';

export const BEFORE = 80;
export const AFTER = 70;

export interface HardRun {
  time: number;
  reached: boolean;
  events: string[];
  wins: number;
  fails: number;
  respawns: number;
  /** Paramètre t juste après la dépose (−1 sans raté) et portes gagnées pendant l'essai raté. */
  dropT: number;
  gateBefore: number;
  gateAfter: number;
  /** Écart max à la ligne dans la zone d'échec (m), vitesse au bord du vide ou au milieu (m/s). */
  off: number;
  speed: number;
}

export interface HardPlan {
  /** Décalage (m) de toute la ligne dans le couloir. */
  shift?: number;
  latIn?: number;
  latOut?: number;
  /** Recul (m) du virage d'entrée, avance du virage de sortie. */
  blendIn?: number;
  blendOut?: number;
  latAcc?: number;
  /** Drift : début (m avant l'entrée du couloir), sens (+1 droite), niveau relâché. */
  drift?: { at: number; dir: number; level: number };
  character?: string;
  /** Route normale seulement. */
  main?: boolean;
}

export function routeOf(track: TrackData, h: HardShortcut, p: HardPlan): THREE.Vector3[] {
  const s = splineOf(track);
  const i0 = h.entryT * track.length;
  const i1 = h.exitT * track.length;
  const li = p.latIn ?? 0;
  const lo = p.latOut ?? 0;
  const line = h.path.map((q, i) => {
    const a = h.path[Math.max(0, i - 1)];
    const b = h.path[Math.min(h.path.length - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    const k = p.shift ?? 0;
    return new THREE.Vector3(q.x - ((b.z - a.z) / l) * k, 0, q.z + ((b.x - a.x) / l) * k);
  });
  const pts = p.main
    ? centerPath(s, i0 - BEFORE, i1 + AFTER, (x) => li * Math.max(0, Math.min(1, (x - i0 + BEFORE) / 20, (i1 + AFTER - x) / 20)), 2)
    : [
        ...centerPath(s, i0 - BEFORE, i0 - (p.blendIn ?? 15), (x) => li * Math.min(1, (x - i0 + BEFORE) / 30), 6),
        ...line,
        ...centerPath(s, i1 + (p.blendOut ?? 30), i1 + AFTER, () => lo, 6),
      ];
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  return c.getSpacedPoints(Math.round(c.getLength()));
}

export function hardRun(track: TrackData, h: HardShortcut, p: HardPlan, opts: Partial<RaceOptions> = {}): HardRun {
  const race = new RaceManager(new THREE.Scene(), track, { playerCharacterId: p.character ?? 'macron', difficulty: '150cc', bots: 0, laps: 3, skipCountdown: true, ...opts });
  const k = race.karts[0];
  const r = race.racers[0];
  const s = splineOf(track);
  const normal = routeOf(track, h, { main: true });
  let pts = routeOf(track, h, p);
  k.reset(pts[0].clone().setY(track.sampleGround(pts[0].x, pts[0].z)?.height ?? 0), Math.atan2(pts[3].x - pts[0].x, pts[3].z - pts[0].z));
  race.step(FIXED_DT, idle());
  const gate = (race as unknown as { gates: number[] }).gates.findIndex((g) => g > k.trackT);
  r.nextCheckpoint = gate < 0 ? 0 : gate;
  const out: HardRun = { time: 0, reached: false, events: [], wins: 0, fails: 0, respawns: 0, dropT: -1, gateBefore: r.nextCheckpoint, gateAfter: -1, off: 0, speed: 0 };
  const take = (e: GameEvent): void => {
    if (e.type === 'hard' && e.hard) out.events.push(e.hard);
  };
  const input = idle();
  const spot = { u: 0, v: 0 };
  const end = new THREE.Vector3();
  s.frameAt((h.exitT * track.length + AFTER) % track.length, end, new THREE.Vector3(), new THREE.Vector3());
  let idx = 0;
  let drifting = false;
  let drifted = false;
  let back = false;
  let head = headings(pts);
  while (out.time < 60) {
    let bestD = Infinity;
    const from = idx;
    for (let i = from; i < Math.min(pts.length, from + 40); i++) {
      const d = (pts[i].x - k.position.x) ** 2 + (pts[i].z - k.position.z) ** 2;
      if (d < bestD) {
        bestD = d;
        idx = i;
      }
    }
    const v = Math.max(0, k.speed);
    const target = pts[Math.min(pts.length - 1, idx + Math.round(4 + 0.25 * v))];
    const fx = Math.sin(k.yaw);
    const fz = Math.cos(k.yaw);
    const dx = target.x - k.position.x;
    const dz = target.z - k.position.z;
    let steer = Math.max(-1, Math.min(1, 3 * Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz)));
    let allowed = Infinity;
    for (let i = idx + 2; i < Math.min(pts.length - 3, idx + Math.round(6 + v * 1.2)); i += 2) {
      const curv = Math.abs(Math.atan2(Math.sin(head[Math.min(pts.length - 1, i + 4)] - head[i]), Math.cos(head[Math.min(pts.length - 1, i + 4)] - head[i]))) / 4;
      if (curv > 1e-4) allowed = Math.min(allowed, Math.sqrt((p.latAcc ?? 24) / curv + 28 * (i - idx)));
    }
    if (p.drift && !back) {
      if (!drifted && !drifting && (h.entryT - k.trackT) * track.length < p.drift.at && k.trackT < h.entryT) drifting = true;
      if (drifting && k.driftLevel >= p.drift.level) {
        drifting = false;
        drifted = true;
      }
      if (drifting) {
        if (k.drift !== 'drifting') steer = p.drift.dir;
        allowed = Infinity;
      }
    }
    input.drift = drifting;
    input.steer = steer;
    input.brake = v > allowed + 0.5 ? 1 : 0;
    input.throttle = input.brake ? 0 : v > allowed - 0.5 ? 0.3 : 1;
    race.step(FIXED_DT, input);
    out.time += FIXED_DT;
    if ((race.hard?.tries[0] ?? 0) === 0) out.gateBefore = r.nextCheckpoint;
    race.drainEvents(take);
    if (h.locate(k.position.x, k.position.z, spot) && spot.u > h.failFrom && spot.u < h.failTo) out.off = Math.max(out.off, Math.abs(spot.v));
    if (spot.u < h.failFrom + 1) out.speed = v;
    if (k.returnCount > 0 && !back && !k.returning) {
      back = true;
      out.dropT = k.trackT;
      out.gateAfter = r.nextCheckpoint;
      pts = normal;
      head = headings(pts);
      idx = Math.max(0, Math.round((h.returnT - h.entryT) * track.length + BEFORE) - 15);
    }
    if ((end.x - k.position.x) ** 2 + (end.z - k.position.z) ** 2 < 100 && r.nextCheckpoint !== -1) {
      let d = k.trackT - (h.exitT + AFTER / track.length);
      d -= Math.round(d);
      if (d > -0.002) {
        out.reached = true;
        break;
      }
    }
  }
  out.wins = race.hard?.wins[0] ?? 0;
  out.fails = race.hard?.fails[0] ?? 0;
  out.respawns = k.respawnCount;
  race.dispose();
  return out;
}

function headings(pts: THREE.Vector3[]): Float64Array {
  return Float64Array.from(pts, (_, i) => {
    const a = pts[Math.max(0, i - 2)];
    const b = pts[Math.min(pts.length - 1, i + 2)];
    return Math.atan2(b.x - a.x, b.z - a.z);
  });
}

function idle(): KartInput {
  return { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false };
}

/** Meilleur temps sur la route normale, sans drift : cinq lignes parallèles. */
export function mainTime(track: TrackData, h: HardShortcut, opts: Partial<RaceOptions> = {}, character?: string): number {
  let best = Infinity;
  for (const latIn of [-6, -3, 0, 3, 6])
    for (const latAcc of [20, 30]) {
      const r = hardRun(track, h, { main: true, latIn, latAcc, character }, opts);
      if (r.reached && r.respawns === 0) best = Math.min(best, r.time);
    }
  return best;
}
