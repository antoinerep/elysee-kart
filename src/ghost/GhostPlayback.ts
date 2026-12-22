/**
 * Lecture d'un fantôme : pose interpolée entre deux échantillons à un temps-fantôme donné.
 * `sampleAt` écrit dans une pose fournie par l'appelant (aucune allocation).
 */
import { TRICK_KINDS, type GhostData } from './GhostData';
import type { TrickKind } from '../core/types';

export interface GhostPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  ux: number;
  uy: number;
  uz: number;
  dvy: number;
  /** −1 / 0 / +1. */
  driftDir: number;
  boosting: boolean;
  airborne: boolean;
  /** Parachute ouvert (vol plané). */
  gliding: boolean;
  trick: TrickKind | null;
  /** 0..1 */
  trickProgress: number;
  /** Le temps demandé précède le 1er échantillon. */
  before: boolean;
  /** Le temps demandé dépasse le dernier échantillon (fantôme arrivé). */
  ended: boolean;
}

export function createPose(): GhostPose {
  return { x: 0, y: 0, z: 0, yaw: 0, ux: 0, uy: 1, uz: 0, dvy: 0, driftDir: 0, boosting: false, airborne: false, gliding: false, trick: null, trickProgress: 0, before: false, ended: false };
}

function wrap(a: number): number {
  if (a > Math.PI) return a - Math.PI * 2;
  if (a < -Math.PI) return a + Math.PI * 2;
  return a;
}

export class GhostPlayback {
  constructor(readonly data: GhostData) {}

  /** Temps-fantôme du dernier échantillon. */
  get endTime(): number {
    return this.data.t0 + (this.data.count - 1) / this.data.rate;
  }

  /** Pose à l'instant `t` (temps-fantôme, s) ; bornée au 1er / dernier échantillon. */
  sampleAt(t: number, out: GhostPose): GhostPose {
    const g = this.data;
    const n = g.count;
    let u = (t - g.t0) * g.rate;
    out.before = u < 0;
    out.ended = u > n - 1;
    if (u < 0) u = 0;
    else if (u > n - 1) u = n - 1;
    const i = Math.min(n - 2, Math.floor(u));
    const j = i + 1;
    const f = u - i;
    out.x = g.x[i] + (g.x[j] - g.x[i]) * f;
    out.y = g.y[i] + (g.y[j] - g.y[i]) * f;
    out.z = g.z[i] + (g.z[j] - g.z[i]) * f;
    out.yaw = wrap(g.yaw[i] + wrap(g.yaw[j] - g.yaw[i]) * f);
    const ux = g.ux[i] + (g.ux[j] - g.ux[i]) * f;
    const uz = g.uz[i] + (g.uz[j] - g.uz[i]) * f;
    out.ux = ux;
    out.uz = uz;
    out.uy = Math.sqrt(Math.max(0, 1 - ux * ux - uz * uz));
    out.dvy = g.dvy[i] + (g.dvy[j] - g.dvy[i]) * f;
    const k = f < 0.5 ? i : j;
    const fl = g.flags[k];
    const d = fl & 3;
    out.driftDir = d === 1 ? -1 : d === 2 ? 1 : 0;
    out.boosting = (fl & 4) !== 0;
    out.airborne = (fl & 64) !== 0;
    out.gliding = (fl & 128) !== 0;
    const tk = (fl >> 3) & 7;
    out.trick = tk >= 1 && tk <= TRICK_KINDS.length ? TRICK_KINDS[tk - 1] : null;
    // progression lissée entre les deux échantillons quand la même figure continue
    const ti = g.trick[i];
    const tj = g.trick[j];
    out.trickProgress = out.trick ? (tj >= ti ? ti + (tj - ti) * f : g.trick[k]) / 100 : 0;
    return out;
  }

  /** Temps-fantôme au passage `index` (cf. `GhostData.splits`), null si absent. */
  split(index: number): number | null {
    const s = this.data.splits;
    return index >= 0 && index < s.length ? s[index] : null;
  }
}
