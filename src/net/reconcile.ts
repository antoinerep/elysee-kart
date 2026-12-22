/**
 * Réconciliation du kart prédit par le client (DESIGN §12.2.3).
 *
 * Le client enregistre, à chaque tick, la pose prédite de son kart et la correction cumulée déjà appliquée C(t).
 * À la réception d'un snapshot acquittant le tick A, l'erreur e = pose_hôte(A) − pose_prédite(A). Les corrections
 * appliquées après A (C(now) − C(A)) visaient déjà cette erreur : la correction restante vaut
 * e − (C(now) − C(A)). Elle est ignorée sous NET_RECONCILE_MIN, lissée sur NET_SMOOTH_TIME, ou appliquée
 * d'un coup au-delà de NET_SNAP_DIST (culbute, collision manquée). Équivalent linéaire, sans effets de bord,
 * d'un « rembobinage + rejeu » : Kart.step a des compteurs (sons, particules) qu'un rejeu dupliquerait.
 */
import { NET_HISTORY_TICKS, NET_RECONCILE_MIN, NET_RELAY_SMOOTH_TIME, NET_RELAY_SNAP_DIST, NET_SMOOTH_TIME, NET_SNAP_DIST } from '../physics/tuning';

interface Entry {
  tick: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  cx: number;
  cy: number;
  cz: number;
  cyaw: number;
}

/** Écart de cap ignoré (rad) / replacé d'un coup (rad). */
const YAW_MIN = 0.06;
const YAW_SNAP = 0.8;
/** Une correction entamée s'arrête sous cet écart (m). */
const RECONCILE_DONE = 0.05;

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
}

export type ReconcileResult = 'none' | 'smooth' | 'snap' | 'unknown';

export class Reconciler {
  private readonly hist: Entry[] = [];
  /** Correction cumulée appliquée depuis le début. */
  private cx = 0;
  private cy = 0;
  private cz = 0;
  private cyaw = 0;
  /** Correction restant à appliquer (lissée). */
  readonly pending: Correction = { x: 0, y: 0, z: 0, yaw: 0 };
  /** Dernier écart mesuré (m) — debug. */
  lastError = 0;
  private correcting = false;
  /** Liaison relayée : corrections plus douces, saut seulement pour un grand écart. */
  relayed = false;
  corrections = 0;
  snaps = 0;

  constructor(private readonly size = NET_HISTORY_TICKS) {
    for (let i = 0; i < size; i++) this.hist.push({ tick: -1, x: 0, y: 0, z: 0, yaw: 0, cx: 0, cy: 0, cz: 0, cyaw: 0 });
  }

  reset(): void {
    for (const h of this.hist) h.tick = -1;
    this.cx = this.cy = this.cz = this.cyaw = 0;
    this.pending.x = this.pending.y = this.pending.z = this.pending.yaw = 0;
  }

  /** Pose prédite à la fin du tick `tick` (corrections déjà appliquées incluses). */
  record(tick: number, x: number, y: number, z: number, yaw: number): void {
    const e = this.hist[tick % this.size];
    e.tick = tick;
    e.x = x;
    e.y = y;
    e.z = z;
    e.yaw = yaw;
    e.cx = this.cx;
    e.cy = this.cy;
    e.cz = this.cz;
    e.cyaw = this.cyaw;
  }

  /**
   * Pose de l'hôte au tick acquitté `ack`. Si le résultat est `snap`, `out` contient le décalage à appliquer
   * immédiatement (déjà compté dans la correction cumulée).
   */
  onAuthoritative(ack: number, x: number, y: number, z: number, yaw: number, out: Correction): ReconcileResult {
    out.x = out.y = out.z = out.yaw = 0;
    const e = this.hist[ack % this.size];
    if (e.tick !== ack) return 'unknown';
    const ex = x - e.x - (this.cx - e.cx);
    const ey = y - e.y - (this.cy - e.cy);
    const ez = z - e.z - (this.cz - e.cz);
    const eyaw = wrap(yaw - e.yaw - (this.cyaw - e.cyaw));
    const d = Math.sqrt(ex * ex + ey * ey + ez * ez);
    this.lastError = d;
    if (d > (this.relayed ? NET_RELAY_SNAP_DIST : NET_SNAP_DIST) || Math.abs(eyaw) > YAW_SNAP) {
      out.x = ex;
      out.y = ey;
      out.z = ez;
      out.yaw = eyaw;
      this.cx += ex;
      this.cy += ey;
      this.cz += ez;
      this.cyaw += eyaw;
      this.pending.x = this.pending.y = this.pending.z = this.pending.yaw = 0;
      this.snaps++;
      return 'snap';
    }
    const p = this.pending;
    let res: ReconcileResult = 'none';
    // Hystérésis : une correction entamée (> NET_RECONCILE_MIN) va jusqu'au bout (< RECONCILE_DONE).
    if (d > NET_RECONCILE_MIN || (this.correcting && d > RECONCILE_DONE)) {
      this.correcting = true;
      p.x = ex;
      p.y = ey;
      p.z = ez;
      this.corrections++;
      res = 'smooth';
    } else {
      this.correcting = false;
      p.x = p.y = p.z = 0;
    }
    if (Math.abs(eyaw) > YAW_MIN) {
      p.yaw = eyaw;
      res = 'smooth';
    } else p.yaw = 0;
    return res;
  }

  /** Part de la correction lissée à appliquer pendant `dt` ; écrite dans `out` et comptée comme appliquée. */
  step(dt: number, out: Correction): void {
    const k = Math.min(1, dt / (this.relayed ? NET_RELAY_SMOOTH_TIME : NET_SMOOTH_TIME));
    const p = this.pending;
    out.x = p.x * k;
    out.y = p.y * k;
    out.z = p.z * k;
    out.yaw = p.yaw * k;
    p.x -= out.x;
    p.y -= out.y;
    p.z -= out.z;
    p.yaw -= out.yaw;
    if (Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.z) < 1e-3) p.x = p.y = p.z = 0;
    if (Math.abs(p.yaw) < 1e-4) p.yaw = 0;
    this.cx += out.x;
    this.cy += out.y;
    this.cz += out.z;
    this.cyaw += out.yaw;
  }
}
