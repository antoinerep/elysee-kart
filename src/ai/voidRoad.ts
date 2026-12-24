/**
 * Route au-dessus du vide, vue par les bots — pour tout circuit qui déclare une largeur locale (`TrackData.halfWidthAt`).
 * Précalcul unique par circuit (cache WeakMap) : courbure et largeur mètre par mètre, portions bordées de vide, trous à
 * sauter et vitesse qu'ils demandent, rythme des obstacles mobiles (`stepObstacles`, fonction pure du temps de course),
 * endroits où doubler. Requêtes sans allocation. Circuit sans largeur locale : `null`, rien ne change.
 */
import { Vector3 } from 'three';
import type { TrackData } from '../core/types';
import * as P from '../physics/tuning';
import * as A from './aiTuning';

export interface VoidHole {
  readonly foot: number;
  readonly lip: number;
  readonly end: number;
  /** Durée du saut (s) et vitesse minimale (m/s) pour se poser juste après le trou. */
  readonly air: number;
  readonly need: number;
}

/** Obstacle qui va et vient en travers de la route : écart latéral tabulé sur une période. */
export interface VoidSwing {
  readonly s: number;
  readonly radius: number;
  readonly period: number;
  readonly table: Float32Array;
}

const _p = new Vector3();

export function wrapAngle(a: number): number {
  return a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
}

export class VoidRoad {
  readonly n: number;
  readonly length: number;
  readonly ds: number;
  private readonly x: Float64Array;
  private readonly z: Float64Array;
  /** Courbure de la ligne centrale (rad/m), + à gauche. */
  readonly curv: Float64Array;
  readonly half: Float64Array;
  /** 1 : vide au bord, ou devant à moins de AI_VOID_AHEAD m. */
  readonly active: Uint8Array;
  /** 1 : route assez large, droite et dégagée pour doubler. */
  readonly pass: Uint8Array;
  readonly holes: VoidHole[] = [];
  readonly swings: VoidSwing[] = [];
  /** Distance (m) jusqu'au prochain vide ; 0 dedans. */
  private readonly voidIn: Float64Array;

  constructor(track: TrackData, halfAt: (t: number) => number) {
    const L = track.length;
    const n = Math.max(16, Math.round(L));
    this.n = n;
    this.length = L;
    this.ds = L / n;
    this.x = new Float64Array(n);
    this.z = new Float64Array(n);
    this.curv = new Float64Array(n);
    this.half = new Float64Array(n);
    this.active = new Uint8Array(n);
    this.pass = new Uint8Array(n);
    this.voidIn = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      track.centerline.getPointAt(i / n, _p);
      this.x[i] = _p.x;
      this.z[i] = _p.z;
      this.half[i] = halfAt(i / n);
    }
    const head = (i: number): number => {
      const a = (i + n) % n;
      const b = (a + 1) % n;
      return Math.atan2(this.x[b] - this.x[a], this.z[b] - this.z[a]);
    };
    for (let i = 0; i < n; i++) this.curv[i] = wrapAngle(head(i + 2) - head(i - 3)) / (5 * this.ds);
    const open = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      for (const lat of [-this.half[i] - 1, 0, this.half[i] + 1]) {
        this.pointAt(i * this.ds, lat, _p);
        if (!track.sampleGround(_p.x, _p.z)) open[i] = 1;
      }
    }
    let d = Infinity;
    for (let k = 2 * n - 1; k >= 0; k--) {
      d = open[k % n] ? 0 : d + this.ds;
      this.voidIn[k % n] = d;
    }
    for (let i = 0; i < n; i++) this.active[i] = this.voidIn[i] < A.AI_VOID_AHEAD ? 1 : 0;
    this.findHoles(track);
    this.findSwings(track);
    for (let i = 0; i < n; i++) this.pass[i] = this.canPass(i) ? 1 : 0;
  }

  /** Tremplins ordinaires suivis d'un trou : lèvre, bout du trou, vitesse nécessaire. Les vols planés ont leur pilotage. */
  private findHoles(track: TrackData): void {
    const ground = (s: number): number | null => {
      this.pointAt(s, 0, _p);
      return track.sampleGround(_p.x, _p.z)?.height ?? null;
    };
    for (const r of track.ramps) {
      if (r.glide) continue;
      const foot = track.project(r.position).t * this.length;
      let lip = foot;
      while (ground(lip) !== null && lip < foot + 30) lip += 0.1;
      if (lip >= foot + 30) continue;
      let end = lip + 0.1;
      while (ground(end) === null && end < lip + 60) end += 0.1;
      const drop = Math.max(0, (ground(lip - 0.2) ?? 0) - (ground(end + 0.2) ?? 0));
      const air = (r.launchUp + Math.sqrt(r.launchUp * r.launchUp + 2 * P.GRAVITY * drop)) / P.GRAVITY;
      this.holes.push({ foot, lip, end, air, need: (end - lip) / air });
    }
    this.holes.sort((a, b) => a.foot - b.foot);
  }

  /** Rythme de chaque obstacle : on le regarde passer, on cherche la plus courte période, on garde un cycle. */
  private findSwings(track: TrackData): void {
    const obs = track.movingObstacles;
    const step = track.stepObstacles;
    if (!obs?.length || !step) return;
    const dt = A.AI_VOID_SWING_DT;
    const m = Math.round(A.AI_VOID_SWING_WATCH / dt);
    const seen = obs.map(() => new Float32Array(m));
    const at = obs.map(() => 0);
    for (let k = 0; k < m; k++) {
      step.call(track, k * dt);
      for (let i = 0; i < obs.length; i++) {
        const pr = track.project(obs[i].position);
        seen[i][k] = pr.lateral;
        at[i] += (pr.t * this.length) / m;
      }
    }
    for (let i = 0; i < obs.length; i++) {
      const w = seen[i];
      let period = 0;
      for (let q = Math.round(0.5 / dt); q <= m / 2 && !period; q++) {
        let worst = 0;
        for (let k = 0; k + q < m && worst < A.AI_VOID_SWING_MATCH; k++) worst = Math.max(worst, Math.abs(w[k + q] - w[k]));
        if (worst < A.AI_VOID_SWING_MATCH) period = q;
      }
      if (period) this.swings.push({ s: at[i], radius: obs[i].radius, period: period * dt, table: w.slice(0, period) });
    }
    this.swings.sort((a, b) => a.s - b.s);
  }

  private canPass(i: number): boolean {
    const n = this.n;
    for (let k = 0; k < A.AI_VOID_PASS_LOOK; k++) {
      const j = (i + k) % n;
      if (this.half[j] < A.AI_VOID_PASS_HALF || Math.abs(this.curv[j]) > A.AI_VOID_PASS_CURV) return false;
    }
    const s = i * this.ds;
    for (const h of this.holes) if (h.end > s && h.foot - s < A.AI_VOID_PASS_JUMP) return false;
    for (const w of this.swings) if (w.s > s - 3 && w.s - s < A.AI_VOID_PASS_JUMP) return false;
    return true;
  }

  index(s: number): number {
    const i = Math.floor(s / this.ds) % this.n;
    return i < 0 ? i + this.n : i;
  }

  halfAt(s: number): number {
    return this.half[this.index(s)];
  }

  /** Aucun vide à moins de `dist` m devant. */
  clearAhead(s: number, dist: number): boolean {
    return this.voidIn[this.index(s)] > dist;
  }

  /** Prochain trou dont la lèvre est devant, à moins de `view` m du pied. */
  nextHole(s: number, view: number): VoidHole | null {
    for (let i = 0; i < this.holes.length; i++) if (this.holes[i].lip > s && this.holes[i].foot - s < view) return this.holes[i];
    return null;
  }

  /** Écart latéral (m) de l'obstacle au temps de course `t`. */
  swingAt(w: VoidSwing, t: number): number {
    const u = t / w.period;
    const f = (u - Math.floor(u)) * w.table.length;
    const a = Math.floor(f) % w.table.length;
    const b = (a + 1) % w.table.length;
    return w.table[a] + (w.table[b] - w.table[a]) * (f - Math.floor(f));
  }

  pointAt(s: number, lateral: number, out: Vector3): Vector3 {
    const n = this.n;
    let u = (s / this.ds) % n;
    if (u < 0) u += n;
    const a = Math.floor(u) % n;
    const b = (a + 1) % n;
    const f = u - Math.floor(u);
    const dx = this.x[b] - this.x[a];
    const dz = this.z[b] - this.z[a];
    const l = Math.hypot(dx, dz) || 1;
    return out.set(this.x[a] + dx * f - (dz / l) * lateral, 0, this.z[a] + dz * f + (dx / l) * lateral);
  }
}

const cache = new WeakMap<TrackData, VoidRoad | null>();

/** Lecture (mise en cache) de la route au-dessus du vide ; `null` si le circuit n'a pas de largeur locale. */
export function getVoidRoad(track: TrackData): VoidRoad | null {
  let r = cache.get(track);
  if (r === undefined) {
    r = track.halfWidthAt ? new VoidRoad(track, (t) => track.halfWidthAt!(t)) : null;
    cache.set(track, r);
  }
  return r;
}
