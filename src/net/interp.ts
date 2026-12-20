/**
 * Interpolation des karts distants (DESIGN §12.2.3) : tampon circulaire d'états horodatés (temps hôte, s),
 * échantillonné à `now − NET_INTERP_DELAY`. Au-delà du dernier état : extrapolation linéaire bornée à
 * NET_EXTRAPOLATE_MAX, puis le kart se fige. Aucune allocation après construction.
 */
import { NET_EXTRAPOLATE_MAX } from '../physics/tuning';

export interface PoseSample {
  t: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vy: number;
  vz: number;
}

function lerpAngle(a: number, b: number, k: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

export class PoseBuffer {
  private readonly ring: PoseSample[] = [];
  private head = 0;
  private count = 0;

  constructor(readonly capacity = 32) {
    for (let i = 0; i < capacity; i++) this.ring.push({ t: 0, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0 });
  }

  get size(): number {
    return this.count;
  }

  clear(): void {
    this.count = 0;
  }

  /** Dernier état reçu (ou null). */
  latest(): PoseSample | null {
    return this.count ? this.ring[(this.head - 1 + this.capacity) % this.capacity] : null;
  }

  /** Ajoute un état ; ignoré s'il n'est pas plus récent que le dernier (paquets désordonnés). */
  push(t: number, x: number, y: number, z: number, yaw: number, vx: number, vy: number, vz: number): boolean {
    const last = this.latest();
    if (last && t <= last.t) return false;
    const s = this.ring[this.head];
    s.t = t;
    s.x = x;
    s.y = y;
    s.z = z;
    s.yaw = yaw;
    s.vx = vx;
    s.vy = vy;
    s.vz = vz;
    this.head = (this.head + 1) % this.capacity;
    if (this.count < this.capacity) this.count++;
    return true;
  }

  private at(i: number): PoseSample {
    // i = 0 : plus ancien
    return this.ring[(this.head - this.count + i + this.capacity * 2) % this.capacity];
  }

  /** Échantillonne au temps `t` dans `out`. Renvoie false si le tampon est vide. */
  sample(t: number, out: PoseSample): boolean {
    if (this.count === 0) return false;
    const first = this.at(0);
    if (t <= first.t || this.count === 1) {
      copy(out, first);
      if (t > first.t) extrapolate(out, first, t);
      out.t = t;
      return true;
    }
    for (let i = this.count - 1; i > 0; i--) {
      const a = this.at(i - 1);
      const b = this.at(i);
      if (t >= a.t && t <= b.t) {
        const k = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
        out.t = t;
        out.x = a.x + (b.x - a.x) * k;
        out.y = a.y + (b.y - a.y) * k;
        out.z = a.z + (b.z - a.z) * k;
        out.yaw = lerpAngle(a.yaw, b.yaw, k);
        out.vx = a.vx + (b.vx - a.vx) * k;
        out.vy = a.vy + (b.vy - a.vy) * k;
        out.vz = a.vz + (b.vz - a.vz) * k;
        return true;
      }
    }
    const last = this.at(this.count - 1);
    copy(out, last);
    extrapolate(out, last, t);
    out.t = t;
    return true;
  }
}

function copy(out: PoseSample, s: PoseSample): void {
  out.x = s.x;
  out.y = s.y;
  out.z = s.z;
  out.yaw = s.yaw;
  out.vx = s.vx;
  out.vy = s.vy;
  out.vz = s.vz;
}

function extrapolate(out: PoseSample, s: PoseSample, t: number): void {
  const dt = Math.min(NET_EXTRAPOLATE_MAX, Math.max(0, t - s.t));
  out.x = s.x + s.vx * dt;
  out.y = s.y + s.vy * dt;
  out.z = s.z + s.vz * dt;
}

/**
 * Estimation lissée du temps hôte côté client : avance avec le temps local, recalée en douceur sur
 * `dernier snapshot + temps écoulé depuis sa réception` (saut franc si l'écart dépasse `snap` s).
 */
export class HostTimeEstimator {
  value = 0;
  private initialized = false;
  private lastSnapT = 0;
  private sinceSnap = 0;

  constructor(private readonly gain = 0.08, private readonly snap = 0.25) {}

  onSnapshot(hostTime: number): void {
    if (!this.initialized || hostTime > this.lastSnapT) {
      this.lastSnapT = hostTime;
      this.sinceSnap = 0;
    }
    if (!this.initialized) {
      this.initialized = true;
      this.value = hostTime;
    }
  }

  advance(dt: number): number {
    if (!this.initialized) return this.value;
    this.value += dt;
    this.sinceSnap += dt;
    const target = this.lastSnapT + this.sinceSnap;
    const err = target - this.value;
    if (Math.abs(err) > this.snap) this.value = target;
    else this.value += err * this.gain;
    return this.value;
  }

  get ready(): boolean {
    return this.initialized;
  }
}
