/**
 * Réconciliation du kart prédit par le client (DESIGN §12.2.3).
 *
 * Le client enregistre, à chaque tick, l'état prédit de son kart (pose, vitesse) et les corrections déjà appliquées. À la
 * réception d'un instantané acquittant le tick A, il compare l'état de l'hôte en A à son état prédit en A :
 *  - vitesse : l'écart est ajouté au kart. Sans cela, un choc vu par l'hôte seul recréerait un écart de position à
 *    chaque instantané ;
 *  - position : l'écart en A, plus le chemin que l'écart de vitesse a produit depuis A ;
 *  - on retranche ce que les corrections appliquées depuis A ont déjà rattrapé.
 * Le reste s'efface en continu (NET_CORRECT_TIME), sans zone morte ni palier : une petite erreur se voit moins qu'une
 * rafale de corrections. La vitesse de correction monte progressivement et reste bornée (NET_CORRECT_ACCEL, NET_CORRECT_SPEED).
 * Au-delà de `snapDist`, un choc que ce poste ne pouvait pas prévoir s'efface de la même façon si `canGlide` l'admet (jusqu'à
 * NET_GLIDE_DIST) ; sinon (replacement, chute, page figée) le kart est replacé d'un coup.
 * Équivalent au premier ordre d'un « rembobinage + rejeu » : `Kart.step` a des compteurs (sons, particules) qu'un rejeu
 * dupliquerait.
 */
import { NET_CORRECT_ACCEL, NET_CORRECT_SPEED, NET_CORRECT_TIME, NET_CORRECT_VEL_TIME, NET_GLIDE_DIST, NET_HISTORY_TICKS, NET_RECONCILE_MIN, NET_RECONCILE_VEL_MIN, NET_SNAP_DIST } from '../physics/tuning';

interface Entry {
  tick: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  cx: number;
  cy: number;
  cz: number;
  cyaw: number;
  /** Vitesse ajoutée depuis le début, chemin qu'elle a produit, et temps simulé. */
  cvx: number;
  cvz: number;
  dx: number;
  dz: number;
  time: number;
}

/** Écart de cap compté comme une correction (rad) / replacé d'un coup (rad). */
const YAW_MIN = 0.06;
const YAW_SNAP = 0.8;
/** Décalage (ticks) toléré entre un choc prédit et le même chez l'hôte ; écart de vitesse (m/s) à partir duquel on le cherche. */
const SAME_EVENT = 4;
const SAME_EVENT_MIN = 1.5;

function wrap(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export interface Correction {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
}

export function createCorrection(): Correction {
  return { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0 };
}

/** `none` : écart négligeable (il s'efface quand même en douceur). */
export type ReconcileResult = 'none' | 'smooth' | 'snap' | 'unknown';

export class Reconciler {
  private readonly hist: Entry[] = [];
  /** Corrections cumulées depuis le début. */
  private cx = 0;
  private cy = 0;
  private cz = 0;
  private cyaw = 0;
  private cvx = 0;
  private cvz = 0;
  private dx = 0;
  private dz = 0;
  private time = 0;
  private yaw = 0;
  /** Correction restant à appliquer (lissée). */
  readonly pending: Correction = createCorrection();
  /** Dernier écart mesuré (m) — debug. */
  lastError = 0;
  /** Dernier écart de vitesse à rattraper (m/s) : un choc vu par l'hôte seul le fait bondir. */
  lastVelError = 0;
  private correcting = false;
  smoothTime = NET_CORRECT_TIME;
  velTime = NET_CORRECT_VEL_TIME;
  /** Écart au-delà duquel le kart est replacé d'un coup (m) : plus large sur une liaison à gigue ou relayée. */
  snapDist = NET_SNAP_DIST;
  /** Un écart plus grand peut-il être rattrapé en glissant ? (même portion de piste, aucun replacement en cours) */
  canGlide: (() => boolean) | null = null;
  /** Vitesse actuelle de la correction de position (m/s). */
  private ux = 0;
  private uz = 0;
  /** Corrections entamées (écart passé au-dessus de NET_RECONCILE_MIN) et replacements. */
  corrections = 0;
  snaps = 0;

  constructor(private readonly size = NET_HISTORY_TICKS) {
    for (let i = 0; i < size; i++) this.hist.push({ tick: -1, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, cx: 0, cy: 0, cz: 0, cyaw: 0, cvx: 0, cvz: 0, dx: 0, dz: 0, time: 0 });
  }

  reset(): void {
    for (const h of this.hist) h.tick = -1;
    this.cx = this.cy = this.cz = this.cyaw = this.cvx = this.cvz = this.dx = this.dz = this.time = 0;
    this.correcting = false;
    this.settle();
  }

  private settle(): void {
    const p = this.pending;
    p.x = p.y = p.z = p.yaw = p.vx = p.vz = 0;
    this.ux = this.uz = 0;
  }

  /** État prédit à la fin du tick `tick` (corrections déjà appliquées incluses). */
  record(tick: number, x: number, y: number, z: number, yaw: number, vx = 0, vz = 0): void {
    const e = this.hist[tick % this.size];
    e.tick = tick;
    e.x = x;
    e.y = y;
    e.z = z;
    e.yaw = this.yaw = yaw;
    e.vx = vx;
    e.vz = vz;
    e.cx = this.cx;
    e.cy = this.cy;
    e.cz = this.cz;
    e.cyaw = this.cyaw;
    e.cvx = this.cvx;
    e.cvz = this.cvz;
    e.dx = this.dx;
    e.dz = this.dz;
    e.time = this.time;
  }

  /**
   * État de l'hôte au tick acquitté `ack`. Si le résultat est `snap`, `out` contient le décalage à appliquer
   * immédiatement (déjà compté dans la correction cumulée). Sans vitesse, seule la pose est corrigée.
   */
  onAuthoritative(ack: number, x: number, y: number, z: number, yaw: number, out: Correction, vx?: number, vz?: number): ReconcileResult {
    out.x = out.y = out.z = out.yaw = out.vx = out.vz = 0;
    const e = this.hist[ack % this.size];
    if (e.tick !== ack) return 'unknown';
    let ex = x - e.x - (this.cx - e.cx);
    const ey = y - e.y - (this.cy - e.cy);
    let ez = z - e.z - (this.cz - e.cz);
    const eyaw = wrap(yaw - e.yaw - (this.cyaw - e.cyaw));
    let evx = 0;
    let evz = 0;
    if (vx !== undefined && vz !== undefined) {
      // La vitesse d'un kart tourne avec lui : l'écart mesuré en A a tourné d'autant depuis (à mi-chemin, pour son trajet).
      const m = this.nearest(ack, vx, vz, e);
      const lag = this.time - m.time;
      const turn = wrap(this.yaw - m.yaw);
      const wx = vx - m.vx;
      const wz = vz - m.vz;
      const ch = Math.cos(turn / 2);
      const sh = Math.sin(turn / 2);
      ex += (wx * ch + wz * sh) * lag - (this.dx - m.dx - m.cvx * lag);
      ez += (wz * ch - wx * sh) * lag - (this.dz - m.dz - m.cvz * lag);
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      evx = wx * c + wz * s - (this.cvx - m.cvx);
      evz = wz * c - wx * s - (this.cvz - m.cvz);
    }
    const d = Math.sqrt(ex * ex + ey * ey + ez * ez);
    this.lastError = d;
    this.lastVelError = Math.hypot(evx, evz);
    if ((d > this.snapDist && !(d <= NET_GLIDE_DIST && Math.abs(ey) <= NET_SNAP_DIST && this.canGlide?.())) || Math.abs(eyaw) > YAW_SNAP) {
      out.x = ex;
      out.y = ey;
      out.z = ez;
      out.yaw = eyaw;
      out.vx = evx;
      out.vz = evz;
      this.count(out);
      this.settle();
      this.correcting = false;
      this.snaps++;
      return 'snap';
    }
    const p = this.pending;
    p.x = ex;
    p.y = ey;
    p.z = ez;
    p.yaw = eyaw;
    const steer = this.lastVelError > NET_RECONCILE_VEL_MIN;
    p.vx = steer ? evx : 0;
    p.vz = steer ? evz : 0;
    const big = d > NET_RECONCILE_MIN;
    if (big && !this.correcting) this.corrections++;
    this.correcting = big || (this.correcting && d > NET_RECONCILE_MIN / 2);
    return big || Math.abs(eyaw) > YAW_MIN ? 'smooth' : 'none';
  }

  /**
   * État prédit dont la vitesse ressemble le plus à celle de l'hôte, à SAME_EVENT ticks près : un même choc (obstacle, mur,
   * plaque de boost) pris un tick plus tôt ou plus tard ne doit pas être corrigé une seconde fois.
   */
  private nearest(ack: number, vx: number, vz: number, at: Entry): Entry {
    let best = at;
    let d = Math.hypot(vx - at.vx, vz - at.vz);
    if (d <= SAME_EVENT_MIN) return at;
    for (let t = Math.max(0, ack - SAME_EVENT); t <= ack + SAME_EVENT; t++) {
      const h = this.hist[t % this.size];
      if (h.tick !== t) continue;
      const k = Math.hypot(vx - h.vx, vz - h.vz);
      if (k < d) {
        d = k;
        best = h;
      }
    }
    return best;
  }

  private count(c: Correction): void {
    this.cx += c.x;
    this.cy += c.y;
    this.cz += c.z;
    this.cyaw += c.yaw;
    this.cvx += c.vx;
    this.cvz += c.vz;
  }

  /** Toute la correction en attente, d'un coup (écart qui ne se referme pas). */
  takeAll(out: Correction): void {
    Object.assign(out, this.pending);
    this.count(out);
    this.settle();
    this.correcting = false;
    this.snaps++;
  }

  /** Plus aucun état commun avec l'hôte : son état est adopté (décalages depuis l'état actuel) et l'historique repart de là. */
  adopt(x: number, y: number, z: number, yaw: number, vx: number, vz: number, out: Correction): void {
    this.reset();
    out.x = x;
    out.y = y;
    out.z = z;
    out.yaw = wrap(yaw);
    out.vx = vx;
    out.vz = vz;
    this.snaps++;
  }

  /** Part de la correction lissée à appliquer pendant `dt` ; écrite dans `out` et comptée comme appliquée. */
  step(dt: number, out: Correction): void {
    const k = Math.min(1, dt / this.smoothTime);
    const p = this.pending;
    this.time += dt;
    this.dx += this.cvx * dt;
    this.dz += this.cvz * dt;
    // Vitesse voulue : tout effacer en smoothTime. On y arrive sans secousse, et sans jamais traverser la route d'un trait.
    const want = Math.hypot(p.x, p.z) / this.smoothTime;
    const cap = want > NET_CORRECT_SPEED ? NET_CORRECT_SPEED / want : 1;
    const ax = (p.x / this.smoothTime) * cap - this.ux;
    const az = (p.z / this.smoothTime) * cap - this.uz;
    const a = Math.hypot(ax, az);
    const ease = a > NET_CORRECT_ACCEL * dt ? (NET_CORRECT_ACCEL * dt) / a : 1;
    this.ux += ax * ease;
    this.uz += az * ease;
    out.x = this.ux * dt;
    out.y = p.y * k;
    out.z = this.uz * dt;
    out.yaw = p.yaw * k;
    const kv = Math.min(1, dt / this.velTime);
    out.vx = p.vx * kv;
    out.vz = p.vz * kv;
    p.x -= out.x;
    p.y -= out.y;
    p.z -= out.z;
    p.yaw -= out.yaw;
    p.vx -= out.vx;
    p.vz -= out.vz;
    this.count(out);
  }
}
