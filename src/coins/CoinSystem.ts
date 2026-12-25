/**
 * Logique des pièces « 1 € RF » (sans rendu, testable en Node) :
 *  - pièces de circuit (placement auto `placeCoins`) : ramassées au passage, réapparition après COIN_RESPAWN_TIME ;
 *  - pool de pièces éjectées (perte) : vol balistique, posées au sol, ramassables après COIN_DROP_PICKUP_DELAY,
 *    disparaissent après COIN_DROP_LIFETIME ;
 *  - par kart : 0..COIN_MAX pièces, +COIN_SPEED_PER_COIN de vmax chacune (`Kart.coinSpeedMult`), mini-boost au ramassage ;
 *  - pertes : COIN_LOSS_HIT quand le kart est touché/culbuté/glisse (`Kart.hitCount`), COIN_LOSS_WALL sur un choc de mur
 *    fort (`Kart.wallHitCount` + `lastWallHitSpeed`).
 * Appelé par RaceManager après les objets. Zéro allocation par pas (tableaux typés pré-alloués).
 */
import { Vector3 } from 'three';
import type { RaceContext, TrackData } from '../core/types';
import type { Kart } from '../physics/Kart';
import * as T from '../physics/tuning';
import { placeCoins, type CoinLayout } from './placement';

/** États d'une pièce. */
export const COIN_NONE = 0;
export const COIN_IDLE = 1;
export const COIN_FLYING = 2;

/** Centre du kart au-dessus de sa position (m) pour le test de ramassage. */
const KART_CENTER_Y = 0.5;

export class CoinSystem {
  readonly track: TrackData;
  readonly layout: CoinLayout;
  /** Pièces de circuit : indices [0, fixedCount). Pièces éjectées : [fixedCount, capacity). */
  readonly fixedCount: number;
  readonly capacity: number;
  readonly px: Float32Array;
  readonly py: Float32Array;
  readonly pz: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly vz: Float32Array;
  /** COIN_NONE / COIN_IDLE / COIN_FLYING. */
  readonly state: Uint8Array;
  /** Pièce de circuit : temps avant réapparition. Pièce éjectée : délai avant ramassage. */
  readonly timer: Float32Array;
  /** Pièce éjectée : durée de vie restante. */
  readonly life: Float32Array;
  /** Pièces portées par kart. */
  readonly counts: number[] = [];
  /** Total des pièces ramassées par kart (stat de fin de course). */
  readonly collected: number[] = [];
  private readonly lastHits: number[] = [];
  private readonly lastWalls: number[] = [];
  private dropCursor = 0;
  private seed = 0x9e3779b9;

  constructor(track: TrackData, karts: readonly Kart[], layout: CoinLayout = cachedLayout(track)) {
    this.track = track;
    this.layout = layout;
    this.fixedCount = layout.positions.length;
    this.capacity = this.fixedCount + T.COIN_DROP_POOL;
    const n = this.capacity;
    this.px = new Float32Array(n);
    this.py = new Float32Array(n);
    this.pz = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.vz = new Float32Array(n);
    this.state = new Uint8Array(n);
    this.timer = new Float32Array(n);
    this.life = new Float32Array(n);
    for (let i = 0; i < this.fixedCount; i++) {
      const p = layout.positions[i];
      this.px[i] = p.x;
      this.py[i] = p.y;
      this.pz[i] = p.z;
      this.state[i] = COIN_IDLE;
    }
    for (let i = 0; i < karts.length; i++) {
      this.counts.push(0);
      this.collected.push(0);
      this.lastHits.push(karts[i].hitCount);
      this.lastWalls.push(karts[i].wallHitCount);
      karts[i].coinSpeedMult = 1;
    }
  }

  private rand(): number {
    // xorshift32 déterministe (dispersion des pièces éjectées)
    let x = this.seed;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.seed = x >>> 0;
    return this.seed / 4294967296;
  }

  /** Nombre de pièces actuellement visibles (circuit + éjectées). */
  get activeCount(): number {
    let n = 0;
    for (let i = 0; i < this.capacity; i++) if (this.state[i] !== COIN_NONE) n++;
    return n;
  }

  private setCount(id: number, n: number, kart: Kart): void {
    this.counts[id] = n;
    kart.coinSpeedMult = 1 + T.COIN_SPEED_PER_COIN * n;
  }

  /** En ligne, l'hôte est parti : compte du kart `id` d'après le dernier état reçu. */
  restore(id: number, n: number, kart: Kart): void {
    this.setCount(id, n, kart);
  }

  /** Retire jusqu'à `n` pièces au kart `id` et les éjecte autour de lui. Renvoie le nombre perdu. */
  loseCoins(id: number, n: number, kart: Kart, ctx?: RaceContext): number {
    const lost = Math.min(n, this.counts[id]);
    if (lost <= 0) return 0;
    this.setCount(id, this.counts[id] - lost, kart);
    const base = this.rand() * Math.PI * 2;
    for (let j = 0; j < lost; j++) {
      const i = this.fixedCount + this.dropCursor;
      this.dropCursor = (this.dropCursor + 1) % T.COIN_DROP_POOL;
      const a = base + (j / lost) * Math.PI * 2 + (this.rand() - 0.5) * 0.6;
      const s = T.COIN_DROP_SPEED_H * (0.7 + 0.3 * this.rand());
      this.px[i] = kart.position.x;
      this.py[i] = kart.position.y + T.COIN_HEIGHT;
      this.pz[i] = kart.position.z;
      this.vx[i] = Math.sin(a) * s + kart.velocity.x * 0.3;
      this.vy[i] = T.COIN_DROP_SPEED_UP * (0.8 + 0.4 * this.rand());
      this.vz[i] = Math.cos(a) * s + kart.velocity.z * 0.3;
      this.state[i] = COIN_FLYING;
      this.timer[i] = T.COIN_DROP_PICKUP_DELAY;
      this.life[i] = T.COIN_DROP_LIFETIME;
    }
    ctx?.emit({ type: 'coinLoss', racerId: id, count: lost });
    return lost;
  }

  /** Donne jusqu'à `n` pièces du kart `from` au kart `to`, sans les éjecter (Droits de douane). Au-delà de COIN_MAX, elles sont perdues. Renvoie le nombre payé. */
  transfer(from: number, to: number, n: number, karts: readonly Kart[], ctx?: RaceContext): number {
    const paid = Math.min(n, this.counts[from] ?? 0);
    if (paid <= 0 || from === to || !karts[to]) return 0;
    this.setCount(from, this.counts[from] - paid, karts[from]);
    this.setCount(to, Math.min(T.COIN_MAX, this.counts[to] + paid), karts[to]);
    ctx?.emit({ type: 'coinLoss', racerId: from, count: paid });
    ctx?.emit({ type: 'coin', racerId: to, count: this.counts[to] });
    return paid;
  }

  /** Péage : retire `n` pièces au kart `id`, sans les éjecter ; faux s'il ne les a pas. */
  pay(id: number, n: number, kart: Kart): boolean {
    if (this.counts[id] < n) return false;
    this.setCount(id, this.counts[id] - n, kart);
    return true;
  }

  /** Ajoute une pièce ramassée au kart `id` (+ mini-boost). */
  private collect(id: number, kart: Kart, ctx?: RaceContext): void {
    this.collected[id]++;
    if (this.counts[id] < T.COIN_MAX) this.setCount(id, this.counts[id] + 1, kart);
    kart.applyBoost(T.COIN_PICKUP_BOOST_TIME, T.COIN_PICKUP_BOOST_MULT);
    ctx?.emit({ type: 'coin', racerId: id, count: this.counts[id] });
  }

  update(dt: number, karts: readonly Kart[], ctx?: RaceContext): void {
    const fixed = this.fixedCount;
    // ── Pertes : touché / culbute / glissade, choc de mur fort ──
    for (let k = 0; k < karts.length; k++) {
      const kart = karts[k];
      if (kart.hitCount !== this.lastHits[k]) {
        this.lastHits[k] = kart.hitCount;
        this.loseCoins(k, T.COIN_LOSS_HIT, kart, ctx);
      }
      if (kart.wallHitCount !== this.lastWalls[k]) {
        this.lastWalls[k] = kart.wallHitCount;
        if (kart.lastWallHitSpeed >= T.COIN_WALL_LOSS_MIN_SPEED) this.loseCoins(k, T.COIN_LOSS_WALL, kart, ctx);
      }
    }

    // ── Pièces de circuit : réapparition ──
    for (let i = 0; i < fixed; i++) {
      if (this.state[i] === COIN_NONE) {
        this.timer[i] -= dt;
        if (this.timer[i] <= 0) this.state[i] = COIN_IDLE;
      }
    }
    // ── Pièces éjectées : vol, atterrissage, durée de vie ──
    const tr = this.track;
    for (let i = fixed; i < this.capacity; i++) {
      const st = this.state[i];
      if (st === COIN_NONE) continue;
      this.timer[i] -= dt;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.state[i] = COIN_NONE;
        continue;
      }
      if (st !== COIN_FLYING) continue;
      this.vy[i] -= T.GRAVITY * dt;
      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;
      const g = tr.sampleGround(this.px[i], this.pz[i]);
      if (g && this.vy[i] <= 0 && this.py[i] <= g.height + T.COIN_HEIGHT) {
        this.py[i] = g.height + T.COIN_HEIGHT;
        this.vx[i] = this.vy[i] = this.vz[i] = 0;
        this.state[i] = COIN_IDLE;
        this.keepInside(i);
      } else if (!g && this.py[i] < -60) this.state[i] = COIN_NONE;
    }

    // ── Ramassage ──
    const r2 = T.COIN_PICKUP_RADIUS * T.COIN_PICKUP_RADIUS;
    for (let k = 0; k < karts.length; k++) {
      const kart = karts[k];
      if (kart.respawnTime > 0 || kart.cageTime > 0) continue;
      const kx = kart.position.x;
      const ky = kart.position.y + KART_CENTER_Y;
      const kz = kart.position.z;
      for (let i = 0; i < this.capacity; i++) {
        if (this.state[i] !== COIN_IDLE) continue;
        if (i >= fixed && this.timer[i] > 0) continue;
        const dx = this.px[i] - kx;
        const dz = this.pz[i] - kz;
        if (dx * dx + dz * dz > r2 || Math.abs(this.py[i] - ky) > T.COIN_PICKUP_HEIGHT) continue;
        this.state[i] = COIN_NONE;
        if (i < fixed) this.timer[i] = T.COIN_RESPAWN_TIME;
        this.collect(k, kart, ctx);
      }
    }
    if (ctx) for (let k = 0; k < ctx.racers.length && k < this.counts.length; k++) ctx.racers[k].coins = this.counts[k];
  }

  /** Ramène une pièce posée hors des murs à l'intérieur de la piste. */
  private keepInside(i: number): void {
    const tr = this.track;
    _p.set(this.px[i], this.py[i], this.pz[i]);
    const pr = tr.project(_p);
    const lim = tr.wallHalfWidth - 1;
    if (Math.abs(pr.lateral) <= lim) return;
    const over = Math.abs(pr.lateral) - lim;
    const side = pr.lateral > 0 ? 1 : -1;
    // droite = (−tz, tx)
    this.px[i] -= -pr.tangent.z * over * side;
    this.pz[i] -= pr.tangent.x * over * side;
    const g = tr.sampleGround(this.px[i], this.pz[i]);
    if (g) this.py[i] = g.height + T.COIN_HEIGHT;
  }

  /** État de debug (`window.__game.coins`). Alloue : réservé au debug/tests. */
  debug(): { counts: number[]; collected: number[]; fixed: number; active: number; positions: number[][]; groups: { kind: string; t: number; count: number }[] } {
    const positions: number[][] = [];
    for (let i = 0; i < this.capacity; i++) if (this.state[i] !== COIN_NONE) positions.push([this.px[i], this.py[i], this.pz[i]]);
    return {
      counts: this.counts.slice(),
      collected: this.collected.slice(),
      fixed: this.fixedCount,
      active: positions.length,
      positions,
      groups: this.layout.groups.map((g) => ({ kind: g.kind, t: g.t, count: g.count })),
    };
  }
}

const _p = new Vector3();
const layoutCache = new WeakMap<TrackData, CoinLayout>();
/** Placement mis en cache par circuit (les courses successives d'un même circuit le réutilisent). */
export function cachedLayout(track: TrackData): CoinLayout {
  let l = layoutCache.get(track);
  if (!l) {
    l = placeCoins(track);
    layoutCache.set(track, l);
  }
  return l;
}
