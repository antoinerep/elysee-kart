/**
 * Replay instantané — tampon circulaire des REPLAY_SECONDS dernières secondes de tous les karts (REPLAY_HZ),
 * + anneau d'événements (coups, objets, signatures, boucliers) pour rejouer les effets visuels principaux.
 *
 * Tableaux typés pré-alloués, aucune allocation à l'écriture ni à la lecture (`sample` écrit dans un tableau fourni).
 * Format d'un échantillon (un kart, `STRIDE` flottants) : voir `F`. Les drapeaux reprennent la disposition du
 * fantôme (`src/ghost/GhostData.packFlags` : bits 0-1 drift, 2 boost, 3-5 figure, 6 en l'air) + bits propres au replay.
 */

import { RACE_MAX_RACERS } from '../physics/tuning';

export const REPLAY_HZ = 30;
export const REPLAY_SECONDS = 10;
export const REPLAY_MAX_KARTS = RACE_MAX_RACERS;

/** Index des champs d'un échantillon. */
export const F = {
  PX: 0,
  PY: 1,
  PZ: 2,
  /** Quaternion de la racine visuelle (alignement sur `visualUp` × cap). */
  QX: 3,
  QY: 4,
  QZ: 5,
  QW: 6,
  YAW: 7,
  DRIFT_YAW: 8,
  SPIN: 9,
  STEER: 10,
  DRIFT_DIR: 11,
  TRICK_P: 12,
  WOBBLE: 13,
  SLIP: 14,
  SPEED: 15,
  VX: 16,
  VZ: 17,
  BOOST: 18,
  /** Effets d'état (s restantes). */
  SPINOUT: 19,
  SLOW: 20,
  SHIELD: 21,
  // ── Champs discrets (non interpolés) à partir d'ici ──
  FLAGS: 22,
  DRIFT_LVL: 23,
  /** Compteurs (bursts de particules, expression « aïe » sur coup). */
  MINI: 24,
  MINI_LVL: 25,
  LAND_BOOST: 26,
  PADS: 27,
  HITS: 28,
  BUMPS: 29,
  SLIP_BOOSTS: 30,
} as const;
export const STRIDE = 31;

/** Champs non interpolés (valeur de l'échantillon le plus proche, côté passé). */
const DISCRETE_FROM = F.FLAGS;

/** Drapeaux (compatibles fantôme pour les bits 0-6). */
export const FL_DRIFT_L = 1;
export const FL_DRIFT_R = 2;
export const FL_BOOST = 4;
export const FL_TRICK_SHIFT = 3;
export const FL_TRICK_MASK = 7 << 3;
export const FL_AIR = 64;
export const FL_SLIPSTREAM = 128;
export const FL_OFFROAD = 256;
export const FL_GLIDE = 512;

/** Événements rejoués. */
export const EV_HIT = 1;
export const EV_ITEM = 2;
export const EV_SIGNATURE = 3;
export const EV_SHIELD = 4;
export const EV_FINISH = 5;
const EV_CAPACITY = 128;

/** Au-delà de ce saut entre deux échantillons (m), pas d'interpolation (respawn, téléport). */
const TELEPORT_DIST2 = 15 * 15;

export class ReplayBuffer {
  readonly hz: number;
  /** Nombre d'images conservées. */
  readonly capacity: number;
  readonly maxKarts: number;
  kartCount = 0;
  readonly data: Float32Array;
  readonly times: Float64Array;
  /** Prochaine image écrite (index physique). */
  head = 0;
  /** Images valides (≤ capacity). */
  count = 0;

  readonly evTime = new Float64Array(EV_CAPACITY);
  readonly evType = new Uint8Array(EV_CAPACITY);
  readonly evRacer = new Int8Array(EV_CAPACITY);
  readonly evTarget = new Int8Array(EV_CAPACITY);
  evHead = 0;
  evCount = 0;

  constructor(seconds = REPLAY_SECONDS, hz = REPLAY_HZ, maxKarts = REPLAY_MAX_KARTS) {
    this.hz = hz;
    this.capacity = Math.ceil(seconds * hz) + 1;
    this.maxKarts = maxKarts;
    this.data = new Float32Array(this.capacity * maxKarts * STRIDE);
    this.times = new Float64Array(this.capacity);
  }

  clear(kartCount = this.kartCount): void {
    this.kartCount = Math.min(kartCount, this.maxKarts);
    this.head = 0;
    this.count = 0;
    this.evHead = 0;
    this.evCount = 0;
  }

  /** Réserve l'image suivante (écrase la plus ancienne si plein) ; renvoie son index physique. */
  beginFrame(time: number): number {
    const slot = this.head;
    this.times[slot] = time;
    this.head = (slot + 1) % this.capacity;
    if (this.count < this.capacity) this.count++;
    return slot;
  }

  /** Décalage dans `data` de l'échantillon du kart `k` dans l'image physique `slot`. */
  offset(slot: number, k: number): number {
    return (slot * this.maxKarts + k) * STRIDE;
  }

  /** Index physique de la `i`-ème image logique (0 = la plus ancienne). */
  slotOf(i: number): number {
    return (this.head - this.count + i + this.capacity * 2) % this.capacity;
  }

  timeAt(i: number): number {
    return this.times[this.slotOf(i)];
  }

  get oldestTime(): number {
    return this.count > 0 ? this.timeAt(0) : 0;
  }

  get newestTime(): number {
    return this.count > 0 ? this.timeAt(this.count - 1) : 0;
  }

  /** Index logique de la dernière image de temps ≤ t (0 si t précède tout). */
  private lowerIndex(t: number): number {
    let lo = 0;
    let hi = this.count - 1;
    if (hi < 0 || t <= this.timeAt(0)) return 0;
    if (t >= this.timeAt(hi)) return hi;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.timeAt(mid) <= t) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  /**
   * État interpolé du kart `k` à l'instant `t` (borné à la fenêtre enregistrée) écrit dans `out` (≥ STRIDE).
   * Positions et scalaires : linéaire ; cap : par le plus court chemin ; quaternion : nlerp de même hémisphère ;
   * drapeaux / compteurs : image passée. Renvoie false si le tampon est vide.
   */
  sample(t: number, k: number, out: Float32Array | number[]): boolean {
    if (this.count === 0 || k >= this.kartCount) return false;
    const i0 = this.lowerIndex(t);
    const i1 = Math.min(i0 + 1, this.count - 1);
    const s0 = this.slotOf(i0);
    const s1 = this.slotOf(i1);
    const t0 = this.times[s0];
    const t1 = this.times[s1];
    let a = t1 > t0 ? (t - t0) / (t1 - t0) : 0;
    a = a < 0 ? 0 : a > 1 ? 1 : a;
    const d = this.data;
    const o0 = this.offset(s0, k);
    const o1 = this.offset(s1, k);
    const dx = d[o1 + F.PX] - d[o0 + F.PX];
    const dy = d[o1 + F.PY] - d[o0 + F.PY];
    const dz = d[o1 + F.PZ] - d[o0 + F.PZ];
    if (dx * dx + dy * dy + dz * dz > TELEPORT_DIST2) a = a < 0.5 ? 0 : 1;
    for (let f = 0; f < DISCRETE_FROM; f++) out[f] = d[o0 + f] + (d[o1 + f] - d[o0 + f]) * a;
    const src = a < 1 ? o0 : o1;
    for (let f = DISCRETE_FROM; f < STRIDE; f++) out[f] = d[src + f];
    // Cap : plus court chemin
    let dyaw = d[o1 + F.YAW] - d[o0 + F.YAW];
    if (dyaw > Math.PI) dyaw -= Math.PI * 2;
    else if (dyaw < -Math.PI) dyaw += Math.PI * 2;
    out[F.YAW] = d[o0 + F.YAW] + dyaw * a;
    // Quaternion : nlerp (même hémisphère)
    let qx1 = d[o1 + F.QX];
    let qy1 = d[o1 + F.QY];
    let qz1 = d[o1 + F.QZ];
    let qw1 = d[o1 + F.QW];
    const qx0 = d[o0 + F.QX];
    const qy0 = d[o0 + F.QY];
    const qz0 = d[o0 + F.QZ];
    const qw0 = d[o0 + F.QW];
    if (qx0 * qx1 + qy0 * qy1 + qz0 * qz1 + qw0 * qw1 < 0) {
      qx1 = -qx1;
      qy1 = -qy1;
      qz1 = -qz1;
      qw1 = -qw1;
    }
    const qx = qx0 + (qx1 - qx0) * a;
    const qy = qy0 + (qy1 - qy0) * a;
    const qz = qz0 + (qz1 - qz0) * a;
    const qw = qw0 + (qw1 - qw0) * a;
    const n = Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw) || 1;
    out[F.QX] = qx / n;
    out[F.QY] = qy / n;
    out[F.QZ] = qz / n;
    out[F.QW] = qw / n;
    // Figure : progression interpolée seulement si la même figure est active aux deux images
    const f0 = d[o0 + F.FLAGS];
    const f1 = d[o1 + F.FLAGS];
    if ((f0 & FL_TRICK_MASK) === 0 || (f0 & FL_TRICK_MASK) !== (f1 & FL_TRICK_MASK) || d[o1 + F.TRICK_P] < d[o0 + F.TRICK_P]) out[F.TRICK_P] = d[src + F.TRICK_P];
    return true;
  }

  /** Note un événement (temps de simulation du replay). */
  pushEvent(time: number, type: number, racer: number, target: number): void {
    const i = this.evHead;
    this.evTime[i] = time;
    this.evType[i] = type;
    this.evRacer[i] = racer;
    this.evTarget[i] = target;
    this.evHead = (i + 1) % EV_CAPACITY;
    if (this.evCount < EV_CAPACITY) this.evCount++;
  }

  /** Index physique du `i`-ème événement logique (0 = le plus ancien). */
  eventSlot(i: number): number {
    return (this.evHead - this.evCount + i + EV_CAPACITY * 2) % EV_CAPACITY;
  }

  /** Dernier événement de type `type` (et cible `target` si ≥ 0) : son temps, ou NaN. */
  lastEventTime(type: number, target = -1): number {
    for (let i = this.evCount - 1; i >= 0; i--) {
      const s = this.eventSlot(i);
      if (this.evType[s] === type && (target < 0 || this.evTarget[s] === target)) return this.evTime[s];
    }
    return NaN;
  }
}
