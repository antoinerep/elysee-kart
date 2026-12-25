/**
 * Fusion (DESIGN §5.9, docs/objets-2.md §7.1) — l'attelage de deux karts, hors ligne : accroche, partage des commandes, fins.
 *
 * Seul le kart de devant roule vraiment. L'autre suit : d'abord le trajet que celui de devant vient de faire (jamais à travers un mur
 * ni une porte sautée), puis 2,2 m derrière lui. Il passe donc ses portes lui-même. L'objet (tirage, usage) est dans `src/items/fusion.ts`.
 */
import type { FusionApi, FusionPhase, KartInput, RacerState, TrackData } from './types';
import type { Kart } from '../physics/Kart';
import * as T from '../physics/tuning';

export interface FusionHost {
  readonly track: TrackData;
  readonly racers: readonly RacerState[];
  readonly karts: readonly Kart[];
  /** Ce kart est-il conduit par un joueur (ni bot, ni pilote automatique) ? */
  driven(id: number): boolean;
  /** Circuit à règle de chute : `rear` revient avec `front`. Absent ailleurs. */
  fallWith?(rear: number, front: number): void;
}

const N = T.FUSION_TRACE_POINTS;
const smooth = (k: number): number => k * k * (3 - 2 * k);

/** Derniers points par où un kart est passé. */
class Trace {
  private readonly p = new Float32Array(N * 3);
  private head = 0;
  count = 0;
  x = 0;
  y = 0;
  z = 0;

  /** Ajoute la place du kart, tous les `FUSION_TRACE_STEP` m ; un saut de place efface tout. */
  add(k: Kart): void {
    const { x, y, z } = k.position;
    if (k.respawnTime > 0) {
      this.count = 0;
      return;
    }
    if (this.count > 0) {
      const o = this.head * 3;
      const d = Math.hypot(x - this.p[o], z - this.p[o + 2]);
      if (d < T.FUSION_TRACE_STEP) return;
      if (d > T.FUSION_GAP * 2) this.count = 0;
    }
    this.head = (this.head + 1) % N;
    this.p[this.head * 3] = x;
    this.p[this.head * 3 + 1] = y;
    this.p[this.head * 3 + 2] = z;
    this.count = Math.min(N, this.count + 1);
  }

  /** Distance (m), le long du trajet et depuis le kart, du point le plus proche de `q`, cherché entre `lo` et `hi` ; −1 si aucun. */
  nearest(k: Kart, q: { x: number; z: number }, lo: number, hi: number, side: number): number {
    let best = side * side;
    let at = -1;
    let px = k.position.x;
    let pz = k.position.z;
    let arc = 0;
    for (let i = 0; i <= this.count && arc <= hi; i++) {
      if (i > 0) {
        const o = ((this.head - i + 1 + N) % N) * 3;
        arc += Math.hypot(this.p[o] - px, this.p[o + 2] - pz);
        px = this.p[o];
        pz = this.p[o + 2];
      }
      const d = (px - q.x) * (px - q.x) + (pz - q.z) * (pz - q.z);
      if (arc < lo || arc > hi || d >= best) continue;
      best = d;
      at = arc;
    }
    return at;
  }

  /** Point du trajet à `dist` m derrière le kart, écrit dans x, y, z (le plus ancien si le trajet est plus court). */
  behind(k: Kart, dist: number): void {
    this.x = k.position.x;
    this.y = k.position.y;
    this.z = k.position.z;
    let left = dist;
    for (let i = 0; i < this.count; i++) {
      const o = ((this.head - i + N) % N) * 3;
      const dx = this.p[o] - this.x;
      const dz = this.p[o + 2] - this.z;
      const d = Math.hypot(dx, dz);
      const u = d > left ? left / d : 1;
      this.x += dx * u;
      this.y += (this.p[o + 1] - this.y) * u;
      this.z += dz * u;
      left -= d;
      if (left <= 0) return;
    }
  }
}

export class FusionHitch implements FusionApi {
  phase: FusionPhase = 'idle';
  front = -1;
  rear = -1;
  /** Fusions faites et fins, par cause (tests, équilibrage). */
  readonly ends = { time: 0, hit: 0, reset: 0, finish: 0 };
  busy: ((index: number) => boolean) | null = null;
  private time = 0;
  /** Accroche : distance de départ sur le trajet, et écart avec lui. */
  private dist = 0;
  private offX = 0;
  private offY = 0;
  private offZ = 0;
  private hit = false;
  private hold = 0;
  private lastYaw = 0;
  private apart = 0;
  private pairA = -1;
  private pairB = -1;
  private readonly traces: Trace[] = [];
  private readonly mix: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false };

  constructor(private readonly host: FusionHost) {
    for (let i = 0; i < host.karts.length; i++) this.traces.push(new Trace());
  }

  get left(): number {
    return this.phase === 'tow' ? Math.max(0, T.FUSION_TIME - this.time) : this.phase === 'hook' ? T.FUSION_TIME : 0;
  }

  /** Libre de s'accrocher : au sol, maîtrisé, en course, sans fusée, étoile, cage ni échange en cours. */
  private free(i: number): boolean {
    const r = this.host.racers[i];
    const k = this.host.karts[i];
    return !r.finished && k.cageReady && k.cageTime <= 0 && k.protectTime <= 0 && !k.aloft && !k.returning && !this.busy?.(i);
  }

  target(index: number): number {
    if (this.phase !== 'idle') return -1;
    const { racers, karts } = this.host;
    const me = racers[index];
    if (!me || !this.free(index)) return -1;
    for (let i = 0; i < racers.length; i++) {
      const o = racers[i];
      if (o.rank !== me.rank - 1) continue;
      const gap = o.progress - me.progress;
      if (gap > T.FUSION_RANGE || !this.free(i)) return -1;
      return this.along(karts[i], karts[index], this.traces[i], gap) >= 0 ? i : -1;
    }
    return -1;
  }

  /** Distance (m) du kart `k` sur le trajet de `f` ; −1 si `f` n'est pas passé par là (raccourci, replacement). */
  private along(f: Kart, k: Kart, trace: Trace, gap: number): number {
    if (Math.abs(f.position.y - k.position.y) > T.FUSION_RANGE / 2) return -1;
    return trace.nearest(f, k.position, Math.max(0, gap - T.FUSION_TRACE_SLACK), gap + T.FUSION_TRACE_SLACK, this.host.track.roadHalfWidth * 2);
  }

  hook(index: number, target: number): boolean {
    if (target < 0 || this.target(index) !== target) return false;
    const { racers, karts } = this.host;
    const f = karts[target];
    const k = karts[index];
    const trace = this.traces[target];
    this.dist = this.along(f, k, trace, racers[target].progress - racers[index].progress);
    trace.behind(f, this.dist);
    this.offX = k.position.x - trace.x;
    this.offY = k.position.y - trace.y;
    this.offZ = k.position.z - trace.z;
    this.dropMates();
    this.front = target;
    this.rear = index;
    this.phase = 'hook';
    this.time = 0;
    this.hold = 0;
    this.hit = false;
    this.lastYaw = f.yaw;
    racers[target].fused = racers[index].id;
    racers[index].fused = racers[target].id;
    k.hookTo(f);
    return true;
  }

  /** Commandes du kart `i` : celles de l'attelage pour le kart de devant, les siennes sinon. */
  inputOf(i: number): KartInput {
    const { racers, driven } = this.host;
    const own = racers[i].input;
    if (this.phase !== 'tow' || i !== this.front || !driven(this.rear)) return own;
    const other = racers[this.rear].input;
    if (!driven(i)) return other; // un bot devant : le joueur a toutes les commandes
    const m = this.mix;
    m.steer = own.steer;
    m.throttle = own.throttle;
    m.brake = own.brake;
    m.drift = other.drift;
    m.trick = other.trick;
    m.trickDir = other.trickDir;
    return m;
  }

  /** Après le rattrapage des bots : aucun ne ralentit ni n'accélère l'attelage d'un joueur. */
  steadySpeed(): void {
    if (this.phase === 'idle') return;
    const { karts, driven } = this.host;
    if (driven(this.front) || driven(this.rear)) karts[this.front].externalSpeedMult = 1;
  }

  /** Après la physique et les chocs : le kart de derrière prend sa place, ou l'attelage se sépare. */
  step(dt: number): void {
    const { karts, racers } = this.host;
    this.stepMates(dt);
    for (let i = 0; i < karts.length; i++) if (i !== this.rear) this.traces[i].add(karts[i]);
    if (this.phase === 'idle') return;
    const f = karts[this.front];
    const k = karts[this.rear];
    if (racers[this.front].finished || racers[this.rear].finished) return this.split('finish');
    if (f.respawnTime > 0) return this.replace(f, k);
    if (f.hitchHit) {
      f.hitchHit = false;
      this.hit = true;
    }
    this.time += dt;
    if (this.phase === 'hook') this.pull(f, k, dt);
    else this.trail(f, k, dt);
    this.traces[this.rear].add(k);
    const turn = Math.abs(Math.atan2(Math.sin(f.yaw - this.lastYaw), Math.cos(f.yaw - this.lastYaw))) / dt;
    this.lastYaw = f.yaw;
    if (this.hit) {
      if (f.grounded) this.split('hit');
      return;
    }
    if (this.phase === 'hook') {
      if (this.time < T.FUSION_HOOK_TIME) return;
      this.phase = 'tow';
      this.time = 0;
      return;
    }
    if (this.time < T.FUSION_TIME) return;
    this.hold += dt;
    const calm = turn <= T.FUSION_END_MAX_TURN && f.drift !== 'drifting' && f.onSurface !== 'ramp' && k.onSurface !== 'ramp' && k.groundedWith(f);
    if (f.grounded && !f.glideFlight && (calm || this.hold >= T.FUSION_END_WAIT)) this.split('time');
  }

  /** Accroche : il remonte le trajet de l'autre ; son écart avec lui disparaît en chemin. */
  private pull(f: Kart, k: Kart, dt: number): void {
    const u = smooth(Math.min(1, this.time / T.FUSION_HOOK_TIME));
    const trace = this.traces[this.front];
    trace.behind(f, T.FUSION_GAP + (this.dist - T.FUSION_GAP) * (1 - u));
    const x = trace.x + this.offX * (1 - u);
    const y = trace.y + this.offY * (1 - u);
    const z = trace.z + this.offZ * (1 - u);
    const dx = f.position.x - x;
    const dz = f.position.z - z;
    const near = dx * dx + dz * dz < 1;
    // Son cap rejoint celui du trajet, puis celui de l'attelage.
    const want = near ? f.yaw : Math.atan2(dx, dz);
    const dy = Math.atan2(Math.sin(want - k.yaw), Math.cos(want - k.yaw));
    k.towTo(x, y, z, k.yaw + dy * Math.min(1, dt * T.FUSION_HEIGHT_RATE), dt);
  }

  /** Attelage : toujours à 2,2 m, comme une remorque, sans jamais se mettre en travers. */
  private trail(f: Kart, k: Kart, dt: number): void {
    const dx = f.position.x - k.position.x;
    const dz = f.position.z - k.position.z;
    let a = dx * dx + dz * dz < 0.01 ? 0 : Math.atan2(dx, dz) - f.yaw;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    const yaw = f.yaw + Math.max(-T.FUSION_MAX_ANGLE, Math.min(T.FUSION_MAX_ANGLE, a));
    k.towTo(f.position.x - Math.sin(yaw) * T.FUSION_GAP, f.position.y, f.position.z - Math.cos(yaw) * T.FUSION_GAP, yaw, dt);
  }

  /** Le kart de devant est replacé : l'autre aussi, juste derrière. */
  private replace(f: Kart, k: Kart): void {
    const { front, rear } = this;
    const L = this.host.track.length;
    const past = k.trackT < 0.5;
    k.unhook();
    if (f.returning && this.host.fallWith) this.host.fallWith(rear, front);
    else {
      const time = f.respawnTime;
      let t = f.trackT - T.FUSION_FALL_GAP / L;
      // Ligne d'arrivée déjà passée par celui de derrière : il ne la repasse pas à l'envers, c'est l'autre qu'on avance.
      if (t < 0 && past) {
        t = 0.5 / L;
        f.replaceAt(t + T.FUSION_FALL_GAP / L, time);
      }
      k.replaceAt(t < 0 ? t + 1 : t, time);
      if (!this.host.track.sampleGround(k.position.x, k.position.z)) k.replaceAt(f.trackT, time);
    }
    this.end('reset');
  }

  private split(why: 'time' | 'hit' | 'finish'): void {
    const f = this.host.karts[this.front];
    const k = this.host.karts[this.rear];
    const v = f.speed;
    k.unhook();
    k.velocity.set(Math.sin(k.yaw) * v, 0, Math.cos(k.yaw) * v);
    if (why === 'hit') k.cageGuard = T.FUSION_HIT_GUARD;
    if (why === 'time') {
      f.applyBoost(T.FUSION_END_BOOST_TIME, T.FUSION_END_BOOST_MULT);
      k.applyBoost(T.FUSION_END_BOOST_TIME, T.FUSION_END_BOOST_MULT);
    }
    this.end(why);
  }

  private end(why: keyof FusionHitch['ends']): void {
    const { racers } = this.host;
    this.ends[why]++;
    racers[this.front].fused = racers[this.rear].fused = undefined;
    this.pairA = this.front;
    this.pairB = this.rear;
    this.apart = 0;
    this.front = this.rear = -1;
    this.phase = 'idle';
  }

  /** Tableau final : plus d'attelage. */
  finish(): void {
    if (this.phase !== 'idle') this.split('finish');
  }

  /** Pas de choc entre les deux tout de suite après la séparation, ni tant qu'ils se touchent (FUSION_NO_BUMP_MAX s au plus). */
  private stepMates(dt: number): void {
    if (this.pairA < 0) return;
    const a = this.host.karts[this.pairA];
    const b = this.host.karts[this.pairB];
    if (a.respawnTime > 0 || b.respawnTime > 0) return;
    this.apart += dt;
    const touch = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) < T.KART_COLLISION_RADIUS * 2;
    if (this.apart >= (touch ? T.FUSION_NO_BUMP_MAX : T.FUSION_NO_BUMP_TIME)) this.dropMates();
  }

  private dropMates(): void {
    if (this.pairA < 0) return;
    this.host.karts[this.pairA].mate = this.host.karts[this.pairB].mate = null;
    this.pairA = this.pairB = -1;
  }
}
