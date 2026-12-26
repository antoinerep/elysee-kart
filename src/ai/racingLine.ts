/**
 * Ligne de course précalculée (une fois par circuit, cache WeakMap) partagée par les bots.
 *
 * - Décalage latéral `offset[i]` par échantillon du `TrackSampler` (pas ≈ 2 m), obtenu par minimisation
 *   itérative de la courbure (relaxation multi-échelle de la différence seconde, bornée à la chaussée
 *   rapide) : trajectoire extérieur → corde → extérieur.
 * - Bornes : chaussée moins `AI_RL_MARGIN` ; si une partie de la largeur est plus lente (gué, terre),
 *   on se limite au plus large intervalle de la surface la plus rapide.
 * - Courbure signée de la ligne (`curv`, + = droite) et angle de virage par échantillon (`turn`).
 * - Repères des pads de boost et des tremplins (`padLat`, `rampLat` : centre latéral, NaN sinon),
 *   détectés via `sampleGround` (aucun champ hors contrat).
 * Requêtes sans allocation.
 */
import { Vector3 } from 'three';
import type { TrackData } from '../core/types';
import * as A from './aiTuning';
import { getTrackSampler, type TrackSampler } from './trackSampler';

const _p = new Vector3();
const clampTo = (x: number, h: number): number => Math.min(h, Math.max(-h, x));

export class RacingLine {
  readonly smp: TrackSampler;
  readonly n: number;
  readonly ds: number;
  readonly length: number;
  /** Décalage latéral de la ligne (m, + = droite). */
  readonly offset: Float64Array;
  /** Bornes latérales utilisables (m). */
  readonly lo: Float64Array;
  readonly hi: Float64Array;
  /** Angle de virage de la ligne au point i (rad, + = droite). */
  readonly turn: Float64Array;
  /** Courbure signée de la ligne (rad/m). */
  readonly curv: Float64Array;
  /** Centre latéral d'un pad de boost / d'un tremplin à l'échantillon i (NaN : aucun). */
  readonly padLat: Float64Array;
  readonly rampLat: Float64Array;
  readonly rampHalf: Float64Array;

  constructor(track: TrackData) {
    const smp = getTrackSampler(track);
    this.smp = smp;
    const n = smp.n;
    this.n = n;
    this.ds = smp.ds;
    this.length = smp.length;
    this.offset = new Float64Array(n);
    this.lo = new Float64Array(n);
    this.hi = new Float64Array(n);
    this.turn = new Float64Array(n);
    this.curv = new Float64Array(n);
    this.padLat = new Float64Array(n).fill(NaN);
    this.rampLat = new Float64Array(n).fill(NaN);
    this.rampHalf = new Float64Array(n);
    this.scanSurfaces(track);
    this.optimize();
    this.computeCurvature();
  }

  /** Bornes (surface la plus rapide) + repères de pads et tremplins. */
  private scanSurfaces(track: TrackData): void {
    const rhw = track.roadHalfWidth;
    const step = A.AI_RL_SCAN_STEP;
    const bins = Math.max(2, Math.round((2 * rhw) / step) + 1);
    const mult = new Float64Array(bins);
    const margin = Math.min(A.AI_RL_MARGIN, rhw * 0.5);
    const halfAt = track.halfWidthAt ? (i: number): number => track.halfWidthAt!(i / this.n) : null;
    for (let i = 0; i < this.n; i++) {
      const s = i * this.ds;
      let best = 0;
      let padSum = 0;
      let padCnt = 0;
      let rampMin = Infinity;
      let rampMax = -Infinity;
      for (let b = 0; b < bins; b++) {
        const lat = -rhw + (b * 2 * rhw) / (bins - 1);
        this.smp.pointAt(s, lat, _p);
        const g = track.sampleGround(_p.x, _p.z);
        let m = 0;
        if (g) {
          if (g.surface === 'offroad') m = 0.55;
          else if (g.surface === 'water') m = Math.min(g.speedMult ?? 0.75, 0.75);
          else m = g.speedMult ?? 1;
          if (g.surface === 'boost') {
            padSum += lat;
            padCnt++;
          } else if (g.surface === 'ramp') {
            if (lat < rampMin) rampMin = lat;
            if (lat > rampMax) rampMax = lat;
          }
        }
        mult[b] = m;
        if (m > best) best = m;
      }
      if (padCnt > 0) this.padLat[i] = padSum / padCnt;
      if (rampMax >= rampMin) {
        this.rampLat[i] = (rampMin + rampMax) / 2;
        this.rampHalf[i] = (rampMax - rampMin) / 2;
      }
      // Plus large intervalle contigu de la surface la plus rapide.
      let bestA = 0;
      let bestB = bins - 1;
      let bestLen = -1;
      let a = -1;
      for (let b = 0; b <= bins; b++) {
        const ok = b < bins && mult[b] >= best - 0.02;
        if (ok && a < 0) a = b;
        if (!ok && a >= 0) {
          if (b - 1 - a > bestLen) {
            bestLen = b - 1 - a;
            bestA = a;
            bestB = b - 1;
          }
          a = -1;
        }
      }
      let lo = -rhw + (bestA * 2 * rhw) / (bins - 1) + margin;
      let hi = -rhw + (bestB * 2 * rhw) / (bins - 1) - margin;
      if (hi - lo < A.AI_RL_MIN_WIDTH) {
        lo = -rhw + margin;
        hi = rhw - margin;
      }
      // Route à largeur locale : jamais plus loin que son bord, trous compris.
      if (halfAt) {
        const h = Math.max(0, halfAt(i) - margin);
        lo = clampTo(lo, h);
        hi = clampTo(hi, h);
      }
      // Tronçon inondé : la ligne passe sur les planches.
      const lane = track.flood ? track.flood.laneAt(i / this.n) : NaN;
      if (!Number.isNaN(lane)) {
        lo = lane - A.AI_FLOOD_SLACK;
        hi = lane + A.AI_FLOOD_SLACK;
      }
      this.lo[i] = lo;
      this.hi[i] = hi;
    }
  }

  /** Relaxation multi-échelle de la différence seconde (x_i ← (4(x_{i±h}) − x_{i±2h}) / 6), bornée. */
  private optimize(): void {
    const n = this.n;
    const { px, pz, tx, tz } = this.smp;
    const o = this.offset;
    for (let i = 0; i < n; i++) o[i] = Math.min(this.hi[i], Math.max(this.lo[i], 0));
    const xs = new Float64Array(n);
    const zs = new Float64Array(n);
    const upd = (i: number): void => {
      xs[i] = px[i] - tz[i] * o[i];
      zs[i] = pz[i] + tx[i] * o[i];
    };
    for (let i = 0; i < n; i++) upd(i);
    for (const h of A.AI_RL_STRIDES) {
      if (h * 4 >= n) continue;
      for (let it = 0; it < A.AI_RL_ITERATIONS; it++) {
        for (let i = 0; i < n; i++) {
          const a = (i - 2 * h + 2 * n) % n;
          const b = (i - h + n) % n;
          const c = (i + h) % n;
          const d = (i + 2 * h) % n;
          const gx = (4 * (xs[b] + xs[c]) - (xs[a] + xs[d])) / 6;
          const gz = (4 * (zs[b] + zs[c]) - (zs[a] + zs[d])) / 6;
          // Projection sur la normale (right = (−tz, tx)).
          let v = (gx - px[i]) * -tz[i] + (gz - pz[i]) * tx[i];
          v = o[i] + (v - o[i]) * A.AI_RL_RELAX;
          o[i] = v < this.lo[i] ? this.lo[i] : v > this.hi[i] ? this.hi[i] : v;
          upd(i);
        }
      }
    }
  }

  private computeCurvature(): void {
    const n = this.n;
    const { px, pz, tx, tz } = this.smp;
    const o = this.offset;
    const xs = new Float64Array(n);
    const zs = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      xs[i] = px[i] - tz[i] * o[i];
      zs[i] = pz[i] + tx[i] * o[i];
    }
    const raw = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i - 1 + n) % n;
      const b = (i + 1) % n;
      const h1 = Math.atan2(xs[i] - xs[a], zs[i] - zs[a]);
      const h2 = Math.atan2(xs[b] - xs[i], zs[b] - zs[i]);
      let d = h2 - h1;
      if (d > Math.PI) d -= Math.PI * 2;
      else if (d < -Math.PI) d += Math.PI * 2;
      raw[i] = -d;
      const l = 0.5 * (Math.hypot(xs[i] - xs[a], zs[i] - zs[a]) + Math.hypot(xs[b] - xs[i], zs[b] - zs[i]));
      this.curv[i] = -d / Math.max(0.2, l);
    }
    // Lissage léger (3 échantillons) de l'angle de virage.
    for (let i = 0; i < n; i++) this.turn[i] = (raw[(i - 1 + n) % n] + raw[i] + raw[(i + 1) % n]) / 3;
    const c = Float64Array.from(this.curv);
    for (let i = 0; i < n; i++) this.curv[i] = (c[(i - 1 + n) % n] + c[i] + c[(i + 1) % n]) / 3;
  }

  index(s: number): number {
    return Math.floor(this.smp.wrap(s) / this.ds) % this.n;
  }

  /** Décalage de la ligne à l'abscisse s (interpolé). */
  offsetAt(s: number): number {
    const u = this.smp.wrap(s) / this.ds;
    const i = Math.floor(u) % this.n;
    const j = (i + 1) % this.n;
    const f = u - Math.floor(u);
    return this.offset[i] + (this.offset[j] - this.offset[i]) * f;
  }

  /** Cap cumulé signé (rad, + = droite) de la ligne entre s0 et s0 + dist. */
  headingChange(s0: number, dist: number): number {
    const i0 = this.index(s0);
    const cnt = Math.max(1, Math.round(dist / this.ds));
    let sum = 0;
    for (let k = 0; k < cnt; k++) sum += this.turn[(i0 + k) % this.n];
    return sum;
  }

  /** Courbure absolue maximale de la ligne entre s0 et s0 + dist. */
  maxAbsCurvature(s0: number, dist: number): number {
    const i0 = this.index(s0);
    const cnt = Math.max(1, Math.round(dist / this.ds));
    let m = 0;
    for (let k = 0; k < cnt; k++) {
      const c = Math.abs(this.curv[(i0 + k) % this.n]);
      if (c > m) m = c;
    }
    return m;
  }

  /**
   * Vitesse admissible (m/s) au point courant pour un lacet max `yawRate` et une décélération `decel` :
   * min sur l'horizon de √(v_k² + 2·decel·d) où v_k = yawRate / |courbure| (anticipation du freinage).
   */
  allowedSpeed(s0: number, horizon: number, yawRate: number, decel: number): number {
    const i0 = this.index(s0);
    const cnt = Math.max(1, Math.round(horizon / this.ds));
    let vmin = Infinity;
    for (let k = 0; k < cnt; k++) {
      const c = Math.abs(this.curv[(i0 + k) % this.n]);
      if (c < 1e-4) continue;
      const vk = yawRate / c;
      const v = Math.sqrt(vk * vk + 2 * decel * k * this.ds);
      if (v < vmin) vmin = v;
    }
    return vmin;
  }
}

const cache = new WeakMap<TrackData, RacingLine>();

/** Ligne de course (mise en cache) du circuit. */
export function getRacingLine(track: TrackData): RacingLine {
  let l = cache.get(track);
  if (!l) {
    l = new RacingLine(track);
    cache.set(track, l);
  }
  return l;
}
