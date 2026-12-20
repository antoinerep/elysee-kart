/**
 * Échantillonnage précalculé de la ligne centrale (pas ≈ 2 m) partagé par l'IA et les objets.
 * Construit une fois par circuit (cache WeakMap), puis requêtes sans allocation.
 * Abscisse curviligne `s` en mètres, bouclée sur [0, length). Courbure signée : + = virage à droite.
 */
import type { Vector3 } from 'three';
import type { TrackData } from '../core/types';

const SAMPLE_STEP = 2;

export class TrackSampler {
  readonly length: number;
  readonly n: number;
  readonly ds: number;
  readonly px: Float64Array;
  readonly py: Float64Array;
  readonly pz: Float64Array;
  readonly tx: Float64Array;
  readonly tz: Float64Array;
  /** Courbure signée (rad/m), + = à droite. */
  readonly curv: Float64Array;

  constructor(track: TrackData) {
    this.length = track.length;
    const n = Math.max(16, Math.round(track.length / SAMPLE_STEP));
    this.n = n;
    this.ds = track.length / n;
    this.px = new Float64Array(n);
    this.py = new Float64Array(n);
    this.pz = new Float64Array(n);
    this.tx = new Float64Array(n);
    this.tz = new Float64Array(n);
    this.curv = new Float64Array(n);
    const pts = track.centerline.getSpacedPoints(n);
    for (let i = 0; i < n; i++) {
      this.px[i] = pts[i].x;
      this.py[i] = pts[i].y;
      this.pz[i] = pts[i].z;
    }
    for (let i = 0; i < n; i++) {
      const a = (i - 1 + n) % n;
      const b = (i + 1) % n;
      let x = this.px[b] - this.px[a];
      let z = this.pz[b] - this.pz[a];
      const l = Math.hypot(x, z) || 1;
      x /= l;
      z /= l;
      this.tx[i] = x;
      this.tz[i] = z;
    }
    const raw = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i - 1 + n) % n;
      const b = (i + 1) % n;
      // Cap = atan2(x, z) (convention du kart) ; virage à droite ⇒ cap décroissant.
      let d = Math.atan2(this.tx[b], this.tz[b]) - Math.atan2(this.tx[a], this.tz[a]);
      if (d > Math.PI) d -= Math.PI * 2;
      else if (d < -Math.PI) d += Math.PI * 2;
      raw[i] = -d / (2 * this.ds);
    }
    // Léger lissage (moyenne glissante sur 5 échantillons).
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = -2; k <= 2; k++) s += raw[(i + k + n) % n];
      this.curv[i] = s / 5;
    }
  }

  wrap(s: number): number {
    const L = this.length;
    return ((s % L) + L) % L;
  }

  /** Point de la ligne centrale à l'abscisse s, décalé de `lateral` m vers la droite. */
  pointAt(s: number, lateral: number, out: Vector3): Vector3 {
    const u = this.wrap(s) / this.ds;
    const i = Math.floor(u) % this.n;
    const j = (i + 1) % this.n;
    const f = u - Math.floor(u);
    let tx = this.tx[i] + (this.tx[j] - this.tx[i]) * f;
    let tz = this.tz[i] + (this.tz[j] - this.tz[i]) * f;
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    // right = (-tz, 0, tx)
    out.set(
      this.px[i] + (this.px[j] - this.px[i]) * f - tz * lateral,
      this.py[i] + (this.py[j] - this.py[i]) * f,
      this.pz[i] + (this.pz[j] - this.pz[i]) * f + tx * lateral,
    );
    return out;
  }

  /** Tangente horizontale unitaire à s. */
  tangentAt(s: number, out: Vector3): Vector3 {
    const u = this.wrap(s) / this.ds;
    const i = Math.floor(u) % this.n;
    const j = (i + 1) % this.n;
    const f = u - Math.floor(u);
    out.set(this.tx[i] + (this.tx[j] - this.tx[i]) * f, 0, this.tz[i] + (this.tz[j] - this.tz[i]) * f);
    const l = Math.hypot(out.x, out.z) || 1;
    out.x /= l;
    out.z /= l;
    return out;
  }

  /** Cap cumulé signé (rad, + = droite) entre s0 et s0 + dist. */
  headingChange(s0: number, dist: number): number {
    const n = this.n;
    const i0 = Math.floor(this.wrap(s0) / this.ds);
    const cnt = Math.max(1, Math.round(dist / this.ds));
    let sum = 0;
    for (let k = 0; k < cnt; k++) sum += this.curv[(i0 + k) % n];
    return sum * this.ds;
  }

  /** Courbure absolue maximale (rad/m) entre s0 et s0 + dist. */
  maxAbsCurvature(s0: number, dist: number): number {
    const n = this.n;
    const i0 = Math.floor(this.wrap(s0) / this.ds);
    const cnt = Math.max(1, Math.round(dist / this.ds));
    let m = 0;
    for (let k = 0; k < cnt; k++) {
      const c = Math.abs(this.curv[(i0 + k) % n]);
      if (c > m) m = c;
    }
    return m;
  }
}

const cache = new WeakMap<TrackData, TrackSampler>();

/** Échantillonneur (mis en cache) du circuit. */
export function getTrackSampler(track: TrackData): TrackSampler {
  let s = cache.get(track);
  if (!s) {
    s = new TrackSampler(track);
    cache.set(track, s);
  }
  return s;
}
