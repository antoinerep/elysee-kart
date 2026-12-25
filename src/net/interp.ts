/**
 * Interpolation des karts distants (DESIGN §12.2.3) : tampon circulaire d'états horodatés (temps hôte, s),
 * échantillonné avec un retard adapté à la gigue (`AdaptiveClock`, ou `JitterClock` par relais). Au-delà du dernier
 * état : extrapolation (sur l'arc suivi) bornée à NET_EXTRAPOLATE_MAX, puis le kart se fige ; l'écart découvert à l'arrivée du
 * paquet en retard s'efface en douceur (`PoseBlend`). Aucune allocation après construction.
 */
import {
  LATERAL_GRIP_ROAD,
  NET_BLEND_MAX,
  NET_BLEND_TIME,
  NET_EXTRAPOLATE_MAX,
  NET_INTERP_DELAY,
  NET_INTERP_MAX,
  NET_INTERP_MIN,
  NET_JITTER_MARGIN,
  NET_JITTER_WINDOW,
  NET_KICK_TIME,
  NET_RELAY_INTERP_MAX,
  NET_RELAY_INTERP_MIN,
  NET_SNAPSHOT_HZ,
} from '../physics/tuning';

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
  sample(t: number, out: PoseSample, ahead = NET_EXTRAPOLATE_MAX): boolean {
    if (this.count === 0) return false;
    const first = this.at(0);
    if (t <= first.t || this.count === 1) {
      copy(out, first);
      if (t > first.t) extrapolate(out, first, t, ahead, 0);
      out.t = t;
      return true;
    }
    for (let i = this.count - 1; i > 0; i--) {
      const a = this.at(i - 1);
      const b = this.at(i);
      if (t >= a.t && t <= b.t) {
        const k = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
        if (jumped(a, b)) {
          // Il a changé de place d'un coup : jamais montré entre les deux.
          copy(out, k < 1 ? a : b);
          if (k < 1) extrapolate(out, a, t, ahead, 0);
          out.t = t;
          return true;
        }
        out.t = t;
        out.x = a.x + (b.x - a.x) * k;
        out.y = a.y + (b.y - a.y) * k;
        out.z = a.z + (b.z - a.z) * k;
        bend(out, a, b, k);
        out.yaw = lerpAngle(a.yaw, b.yaw, k);
        out.vx = a.vx + (b.vx - a.vx) * k;
        out.vy = a.vy + (b.vy - a.vy) * k;
        out.vz = a.vz + (b.vz - a.vz) * k;
        return true;
      }
    }
    const last = this.at(this.count - 1);
    copy(out, last);
    const prev = this.at(this.count - 2);
    extrapolate(out, last, t, ahead, lerpAngle(0, last.yaw - prev.yaw, 1) / (last.t - prev.t));
    out.t = t;
    return true;
  }
}

/** Entre deux états, plus de chemin qu'il ne pouvait en rouler (et plus de NET_BLEND_MAX m) : replacement ou Coup d'État. */
function jumped(a: PoseSample, b: PoseSample): boolean {
  const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  return d > NET_BLEND_MAX && d > NET_BLEND_MAX + 1.5 * Math.max(Math.hypot(a.vx, a.vz), Math.hypot(b.vx, b.vz)) * (b.t - a.t);
}

const _before: PoseSample = { t: 0, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0 };
const _after: PoseSample = { t: 0, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0 };

/** Élan gardé au plus lors d'un raccord (m/s). */
const BLEND_SPEED = 10;

/** Élan donné à un kart distant par un choc prédit au tick `tick`, que l'hôte n'a pas encore confirmé. */
interface Kick {
  tick: number;
  x: number;
  z: number;
  /** Vitesse gagnée : dans l'axe du kart, et de côté (freinée par l'adhérence). */
  fx: number;
  fz: number;
  lx: number;
  lz: number;
}
const KICKS = 32;

/** Tampon d'un kart distant, sans saut visible quand un paquet en retard corrige une extrapolation. */
export class PoseBlend {
  readonly buffer = new PoseBuffer(32);
  private ex = 0;
  private ey = 0;
  private ez = 0;
  private eyaw = 0;
  /** Vitesse de cet écart : le kart garde son élan, puis rejoint la nouvelle trajectoire (ressort à amortissement critique). */
  private evx = 0;
  private evz = 0;
  private shown = -Infinity;
  private ahead = NET_EXTRAPOLATE_MAX;
  private readonly kicks: Kick[] = [];
  private kickCount = 0;

  constructor() {
    for (let i = 0; i < KICKS; i++) this.kicks.push({ tick: 0, x: 0, z: 0, fx: 0, fz: 0, lx: 0, lz: 0 });
  }

  /**
   * Choc prédit avec un kart de ce poste, au tick `tick` : le kart d'en face recule tout de suite, comme chez l'hôte. Laissé
   * sur sa trajectoire, il serait un mur : heurté de nouveau à chaque pas, il freinerait le joueur jusqu'à l'arrêt.
   */
  kick(tick: number, dx: number, dz: number, dvx: number, dvz: number, yaw: number): void {
    let k = this.kickCount > 0 ? this.kicks[this.kickCount - 1] : null;
    if (!k || k.tick !== tick) {
      if (this.kickCount === KICKS) this.release(1);
      k = this.kicks[this.kickCount++];
      k.tick = tick;
      k.x = k.z = k.fx = k.fz = k.lx = k.lz = 0;
    }
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    const f = dvx * s + dvz * c;
    k.x += dx;
    k.z += dz;
    k.fx += f * s;
    k.fz += f * c;
    k.lx += dvx - f * s;
    k.lz += dvz - f * c;
  }

  /** Les états de l'hôte contiennent désormais les chocs jusqu'au tick `ack` : à appeler avant `push`, qui compare les deux. */
  confirm(ack: number): void {
    let n = 0;
    while (n < this.kickCount && this.kicks[n].tick <= ack) n++;
    if (n > 0) this.release(n);
  }

  /** Les `n` plus anciens chocs prédits deviennent un écart à effacer (nul si l'hôte a vu la même chose). */
  private release(n: number): void {
    for (let i = 0; i < n; i++) {
      const k = this.kicks[i];
      this.ex += k.x;
      this.ez += k.z;
      this.evx += k.fx + k.lx;
      this.evz += k.fz + k.lz;
    }
    for (let i = n; i < this.kickCount; i++) {
      const k = this.kicks[i - n];
      this.kicks[i - n] = this.kicks[i];
      this.kicks[i] = k;
    }
    this.kickCount -= n;
  }

  push(t: number, x: number, y: number, z: number, yaw: number, vx: number, vy: number, vz: number): void {
    const last = this.buffer.latest();
    const guessed = last !== null && this.shown > last.t && this.buffer.sample(this.shown, _before, this.ahead);
    if (!this.buffer.push(t, x, y, z, yaw, vx, vy, vz) || !guessed) return;
    this.buffer.sample(this.shown, _after, this.ahead);
    this.ex += _before.x - _after.x;
    this.ey += _before.y - _after.y;
    this.ez += _before.z - _after.z;
    this.eyaw = lerpAngle(0, this.eyaw + _before.yaw - _after.yaw, 1);
    const still = this.shown > last.t + this.ahead; // figé faute de paquets : aucun élan à garder
    this.evx += (still ? 0 : _before.vx) - _after.vx;
    this.evz += (still ? 0 : _before.vz) - _after.vz;
    const v = Math.hypot(this.evx, this.evz);
    if (v > BLEND_SPEED) {
      this.evx *= BLEND_SPEED / v;
      this.evz *= BLEND_SPEED / v;
    }
    // Vrai déplacement brusque (replacement sur la piste) : pas de glissade à travers le décor.
    if (Math.hypot(this.ex, this.ey, this.ez) > NET_BLEND_MAX) this.ex = this.ey = this.ez = this.eyaw = this.evx = this.evz = 0;
  }

  sample(t: number, dt: number, out: PoseSample, ahead = NET_EXTRAPOLATE_MAX): boolean {
    if (!this.buffer.sample(t, out, ahead)) return false;
    this.shown = t;
    this.ahead = ahead;
    const k = Math.max(0, 1 - dt / NET_BLEND_TIME);
    const w = 2 / NET_BLEND_TIME;
    const fade = Math.exp(-w * dt);
    const ax = (this.evx + w * this.ex) * dt;
    const az = (this.evz + w * this.ez) * dt;
    this.ex = (this.ex + ax) * fade;
    this.ez = (this.ez + az) * fade;
    this.evx = (this.evx - w * ax) * fade;
    this.evz = (this.evz - w * az) * fade;
    this.ey *= k;
    this.eyaw *= k;
    out.x += this.ex;
    out.y += this.ey;
    out.z += this.ez;
    out.yaw += this.eyaw;
    if (this.kickCount > 0) {
      const kf = Math.exp(-dt / NET_KICK_TIME);
      const kl = Math.exp(-dt * LATERAL_GRIP_ROAD);
      for (let i = 0; i < this.kickCount; i++) {
        const q = this.kicks[i];
        q.x += (q.fx + q.lx) * dt;
        q.z += (q.fz + q.lz) * dt;
        q.fx *= kf;
        q.fz *= kf;
        q.lx *= kl;
        q.lz *= kl;
        out.x += q.x;
        out.z += q.z;
        out.vx += q.fx + q.lx;
        out.vz += q.fz + q.lz;
      }
    }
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

/** Accélération (m/s²) au-delà de laquelle le trajet entre deux états reste droit : ce n'est plus un virage mais un choc ou un replacement. */
const BEND_MAX = 100;

/** Courbe (Hermite) au lieu de la corde : la vitesse ne change plus par paliers à chaque instantané, surtout à 11 par seconde (relais). */
function bend(out: PoseSample, a: PoseSample, b: PoseSample, k: number): void {
  const dt = b.t - a.t;
  const ax = a.vx * dt - (b.x - a.x);
  const az = a.vz * dt - (b.z - a.z);
  const bx = b.x - a.x - b.vx * dt;
  const bz = b.z - a.z - b.vz * dt;
  if (Math.max(Math.abs(ax), Math.abs(az), Math.abs(bx), Math.abs(bz)) > (BEND_MAX * dt * dt) / 2) return;
  const u = k * (1 - k);
  out.x += u * (ax * (1 - k) + bx * k);
  out.z += u * (az * (1 - k) + bz * k);
}

/** Lacet prolongé au plus (rad/s) : au-delà, c'est une culbute ou un replacement, pas un virage. */
const TURN_MAX = 3;

/** Prolonge le kart sur l'arc de cercle qu'il suivait (`turn` : lacet, rad/s) : tout droit, il sortirait de chaque virage. */
function extrapolate(out: PoseSample, s: PoseSample, t: number, ahead: number, turn: number): void {
  const dt = Math.min(ahead, Math.max(0, t - s.t));
  const w = Math.abs(turn) < TURN_MAX ? turn : 0;
  const half = (w * dt) / 2;
  const c = Math.cos(half);
  const n = Math.sin(half);
  out.x = s.x + (s.vx * c + s.vz * n) * dt;
  out.y = s.y + s.vy * dt;
  out.z = s.z + (s.vz * c - s.vx * n) * dt;
  out.yaw = s.yaw + w * dt;
}

/** Vitesse d'ajustement de l'horloge directe : 10 %, jusqu'à 25 % quand l'écart dépasse CLOCK_FAR s ; saut au-delà de CLOCK_JUMP s. */
const CLOCK_SLEW = 0.1;
const CLOCK_SLEW_FAR = 0.25;
const CLOCK_FAR = 0.12;
const CLOCK_JUMP = 0.5;

/**
 * Horloge d'affichage d'une liaison directe : en retard sur l'hôte d'un intervalle d'instantanés plus la gigue mesurée
 * sur NET_JITTER_WINDOW s, donc courte sur un bon Wi-Fi et plus longue sur un mauvais. La fenêtre glissante oublie
 * vite un incident (hôte figé une seconde) ; le paquet le plus en retard de chaque seconde est laissé à l'extrapolation.
 */
export class AdaptiveClock {
  /** Retard visé (s). */
  delay = NET_INTERP_DELAY;
  /** Gigue mesurée (s). */
  jitter = 0;
  private local = 0;
  private value = 0;
  private lastT = 0;
  private interval = 1 / NET_SNAPSHOT_HZ;
  private ready = false;
  private age = 0;
  private slot = 0;
  /** Par seconde : avance maximale, puis les deux plus petites (les deux paquets les plus en retard). */
  private readonly best = new Float64Array(NET_JITTER_WINDOW).fill(-Infinity);
  private readonly worst = new Float64Array(NET_JITTER_WINDOW).fill(Infinity);
  private readonly second = new Float64Array(NET_JITTER_WINDOW).fill(Infinity);

  onSnapshot(hostTime: number): void {
    const off = hostTime - this.local;
    if (!this.ready || hostTime < this.lastT) {
      this.ready = true;
      this.best.fill(-Infinity);
      this.worst.fill(Infinity);
      this.second.fill(Infinity);
      this.value = hostTime - this.delay;
    } else this.interval += (Math.min(0.25, hostTime - this.lastT) - this.interval) * 0.05;
    this.lastT = hostTime;
    const s = this.slot;
    if (off > this.best[s]) this.best[s] = off;
    if (off < this.worst[s]) {
      this.second[s] = this.worst[s];
      this.worst[s] = off;
    } else if (off < this.second[s]) this.second[s] = off;
  }

  advance(dt: number): number {
    if (!this.ready) return this.value;
    this.local += dt;
    this.age += dt;
    let offset = -Infinity;
    let low = Infinity;
    for (let i = 0; i < NET_JITTER_WINDOW; i++) {
      if (this.best[i] > offset) offset = this.best[i];
      if (this.second[i] < low) low = this.second[i];
    }
    if (offset > -Infinity) {
      this.jitter = low < Infinity ? offset - low : 0;
      this.delay = Math.min(NET_INTERP_MAX, Math.max(NET_INTERP_MIN, this.interval + this.jitter + NET_JITTER_MARGIN));
      const err = this.local + offset - this.delay - (this.value + dt);
      const slew = dt * (Math.abs(err) > CLOCK_FAR ? CLOCK_SLEW_FAR : CLOCK_SLEW);
      this.value += dt + (Math.abs(err) > CLOCK_JUMP ? err : Math.max(-slew, Math.min(slew, err)));
    } else this.value += dt; // plus rien reçu depuis toute la fenêtre
    if (this.age >= 1) {
      this.age = 0;
      this.slot = (this.slot + 1) % NET_JITTER_WINDOW;
      this.best[this.slot] = -Infinity;
      this.worst[this.slot] = this.second[this.slot] = Infinity;
    }
    return this.value;
  }
}

/** Marge (s) ajoutée au retard mesuré ; vitesse max d'ajustement de l'horloge ; oubli (1/s) des retards passés. */
const JITTER_MARGIN = 0.02;
const JITTER_SLEW = 0.1;
const JITTER_FORGET = 0.05;
/** Écart (s) au-delà duquel l'horloge saute (premier instantané, longue coupure). */
const JITTER_JUMP = 0.6;

/**
 * Horloge d'affichage d'une liaison à gigue (relais) : calée sur les instantanés arrivés le plus vite, en retard
 * d'un intervalle plus le retard maximal récent. Elle accélère ou ralentit de 10 % au plus : pas d'à-coups.
 */
export class JitterClock {
  /** Retard courant sur l'hôte (s). */
  delay = NET_RELAY_INTERP_MIN;
  private local = 0;
  private offset = 0;
  private late = 0;
  private interval = 0.1;
  private lastT = 0;
  private value = 0;
  private ready = false;

  onSnapshot(hostTime: number): void {
    const off = hostTime - this.local;
    if (!this.ready || hostTime < this.lastT) {
      this.ready = true;
      this.offset = off;
      this.late = 0;
      this.value = hostTime - this.delay;
    } else {
      this.interval += (Math.min(0.5, hostTime - this.lastT) - this.interval) * 0.1;
      this.offset = Math.max(this.offset, off);
      this.late = Math.max(this.late, this.offset - off);
    }
    this.lastT = hostTime;
  }

  advance(dt: number): number {
    if (!this.ready) return this.value;
    this.local += dt;
    // Oubli lent : la référence suit une latence qui augmente, le retard maximal redescend.
    this.offset -= dt * 0.002;
    this.late *= 1 - Math.min(1, dt * JITTER_FORGET);
    this.delay = Math.min(NET_RELAY_INTERP_MAX, Math.max(NET_RELAY_INTERP_MIN, this.interval + this.late + JITTER_MARGIN));
    const err = this.local + this.offset - this.delay - (this.value + dt);
    this.value += dt + (Math.abs(err) > JITTER_JUMP ? err : Math.max(-dt * JITTER_SLEW, Math.min(dt * JITTER_SLEW, err)));
    return this.value;
  }
}
