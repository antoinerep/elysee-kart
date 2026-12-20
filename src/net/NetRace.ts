/**
 * Pilotes de course en ligne (DESIGN §12.2.3), branchés dans `Game` à la place de `race.step` :
 *
 * - `HostRaceDriver` : simule TOUT comme en solo (`RaceManager.step`) ; les humains distants (ids 1..h-1)
 *   lisent l'input réseau consommé dans l'ordre des ticks (maintien NET_INPUT_HOLD si perte, puis neutre ;
 *   après déconnexion, un BotBrain « stagiaire » prend le volant). Snapshots à NET_SNAPSHOT_HZ sur `fast`,
 *   événements de jeu et résultats sur `rel`.
 * - `ClientRaceDriver` : la course locale est permutée pour que le joueur local soit l'id 0 (le reste du moteur
 *   suppose « joueur = racer 0 »). Le kart local est prédit (`Kart.step` + collisions) et réconcilié ; les autres
 *   karts sont interpolés (tampon NET_INTERP_DELAY) ; l'état de course (tours, rangs, objets…) vient des
 *   snapshots ; les événements de l'hôte sont réinjectés dans la file du RaceManager (HUD, sons, bulles).
 *
 * Ids sur le fil = ids GLOBAUX (ceux de l'hôte). Côté client : local ↔ global par `swapId(i, me)`.
 */
import * as THREE from 'three';
import type { BotBrain, GameEvent, KartInput } from '../core/types';
import type { RaceManager } from '../core/RaceManager';
import type { BotBrainFactory } from '../core/fallbacks';
import type { Kart } from '../physics/Kart';
import { resolveKartCollisions, resolveObstacleCollisions } from '../physics/collisions';
import {
  COUNTDOWN_LIGHTS,
  COUNTDOWN_STEP,
  NET_INPUT_HOLD,
  NET_INPUT_QUEUE_MAX,
  NET_INTERP_DELAY,
  NET_SNAPSHOT_HZ,
  NET_SNAPSHOT_HZ_LOW,
  NET_TICK_STEPS,
  FIXED_DT,
} from '../physics/tuning';
import { getHazards } from '../items/hazards';
import {
  F_AIR,
  F_BOT,
  F_DRIFT,
  F_DRIFT_LV_SHIFT,
  F_DRIFT_RIGHT,
  F_FINISHED,
  F_RESPAWN,
  F_SHIELD,
  F_SIG_ACTIVE,
  F_TRICK,
  HAZARD_KINDS,
  SNAP_ACK_OFFSET,
  copyKartInput,
  createDecodedInputs,
  createSnapshot,
  decodeInputs,
  decodeSnapshot,
  encodeInputs,
  encodeSnapshot,
  neutralInput,
  snapshotBytes,
  type KartSnap,
  type Snapshot,
} from './protocol';
import { HostTimeEstimator, PoseBuffer, type PoseSample } from './interp';
import { Reconciler, type Correction } from './reconcile';
import { HazardView } from './HazardView';

export const TICK_DT = FIXED_DT * NET_TICK_STEPS;
const TICK_HZ = Math.round(1 / TICK_DT);
const TRICK_KINDS = ['spin', 'frontflip', 'backflip', 'rollLeft', 'rollRight'] as const;

/** Échange local ↔ global : le joueur local (global `me`) devient l'id 0 et l'hôte (global 0) prend l'id `me`. */
export function swapId(i: number, me: number): number {
  return i === 0 ? me : i === me ? 0 : i;
}

/** Liaison réseau fournie par la session (le pilote ne possède pas le transport). */
export interface NetLink {
  sendFast(peer: string | null, buf: ArrayBuffer, len: number): void;
  sendJson(peer: string | null, msg: unknown): void;
  /** RTT courant (ms) vers l'hôte (client) ou max des clients (hôte). */
  rtt(): number;
  now(): number;
}

/** Contrat d'intégration avec `Game` (cf. Game.startNetRace). */
export interface NetRaceDriver {
  readonly role: 'host' | 'client';
  /** Remplace `race.step` pour un pas fixe. */
  step(dt: number, localInput: KartInput): void;
  /** Événement drainé de la course (hôte : relayé aux clients). */
  onRaceEvent(e: GameEvent): void;
  /** Une fois par frame (visuels réseau). */
  frame(dt: number): void;
  dispose(): void;
  readonly debug: NetRaceDebug;
}

export interface NetRaceDebug {
  tick: number;
  snapshotsSent: number;
  snapshotsReceived: number;
  lastSnapshotBytes: number;
  reconcileError: number;
  corrections: number;
  snaps: number;
  started: boolean;
}

export interface NetSlot {
  /** Id de pair (null = bot). */
  peerId: string | null;
  name: string;
}

function setKartSnap(s: KartSnap, race: RaceManager, i: number, bot: boolean): void {
  const r = race.racers[i];
  const k = race.karts[i];
  s.x = k.position.x;
  s.y = k.position.y;
  s.z = k.position.z;
  s.yaw = k.yaw;
  s.vx = k.velocity.x;
  s.vy = k.verticalVel;
  s.vz = k.velocity.z;
  let f = 0;
  if (k.drifting) f |= F_DRIFT | ((Math.min(3, k.driftLevel) & 3) << F_DRIFT_LV_SHIFT) | (k.driftDir > 0 ? F_DRIFT_RIGHT : 0);
  if (k.airborne) f |= F_AIR;
  if (k.trickActive) f |= F_TRICK;
  if (r.finished) f |= F_FINISHED;
  if (k.respawnTime > 0) f |= F_RESPAWN;
  if (r.shieldTime > 0) f |= F_SHIELD;
  if (r.signatureActiveTime > 0) f |= F_SIG_ACTIVE;
  if (bot) f |= F_BOT;
  s.flags = f;
  s.lap = r.lap;
  s.nextCheckpoint = r.nextCheckpoint;
  s.rank = r.rank;
  s.item = r.item;
  s.roulette = r.rouletteTime > 0;
  s.sigCharge = r.signatureCharge;
  s.progress = Math.max(0, r.progress);
  s.coins = r.coins ?? 0;
  s.spinout = k.spinoutTime;
  s.slip = k.slipTime;
  s.boost = k.boostTime;
  s.boostMult = k.boostMult;
  s.slow = k.slowTime;
  s.slowMult = k.slowMult;
  s.trickKind = Math.max(0, TRICK_KINDS.indexOf(k.trickKind));
}

/** Origine de quantification : centre de la boîte englobante de la ligne centrale (identique des deux côtés). */
export function trackOrigin(race: RaceManager): THREE.Vector3 {
  const box = new THREE.Box3();
  const pts = race.track.centerline.getSpacedPoints(64);
  for (const p of pts) box.expandByPoint(p);
  return box.getCenter(new THREE.Vector3());
}

/* ═════════════════════════════════════ Hôte ═════════════════════════════════════ */

interface RemoteHuman {
  id: number;
  peerId: string;
  queue: KartInput[];
  queueTicks: number[];
  pool: KartInput[];
  lastQueuedTick: number;
  ack: number;
  current: KartInput;
  hold: number;
  bot: BotBrain | null;
}

export class HostRaceDriver implements NetRaceDriver {
  readonly role = 'host' as const;
  readonly debug: NetRaceDebug = { tick: 0, snapshotsSent: 0, snapshotsReceived: 0, lastSnapshotBytes: 0, reconcileError: 0, corrections: 0, snaps: 0, started: false };
  private readonly remotes: RemoteHuman[] = [];
  private readonly others: (KartInput | null)[] = [];
  private readonly snap: Snapshot;
  private readonly buf = new ArrayBuffer(2048);
  private readonly origin: THREE.Vector3;
  private readonly decoded = createDecodedInputs();
  private steps = 0;
  private tick = 0;
  private resultsSent = false;
  private lowRateTime = 0;

  constructor(
    private readonly race: RaceManager,
    slots: NetSlot[],
    private readonly link: NetLink,
    private readonly startAtLocal: number,
    private readonly makeBrain: BotBrainFactory | undefined,
  ) {
    this.origin = trackOrigin(race);
    this.snap = createSnapshot(race.racers.length);
    for (let h = 1; h < race.humanIds.length; h++) {
      const s = slots[h];
      this.others.push(null);
      if (!s?.peerId) continue;
      const pool: KartInput[] = [];
      for (let i = 0; i < NET_INPUT_QUEUE_MAX * 4; i++) pool.push(neutralInput());
      this.remotes.push({ id: h, peerId: s.peerId, queue: [], queueTicks: [], pool, lastQueuedTick: -1, ack: 0, current: neutralInput(), hold: 0, bot: null });
    }
  }

  /** Paquet INPUT d'un client. Mal formé → false (la session compte les abus). */
  onInput(peerId: string, data: ArrayBuffer): boolean {
    const rh = this.remotes.find((r) => r.peerId === peerId);
    if (!rh || rh.bot) return true;
    const d = this.decoded;
    if (!decodeInputs(data, d)) return false;
    for (let i = d.count - 1; i >= 0; i--) {
      const t = d.tick - i;
      if (t <= rh.lastQueuedTick) continue;
      const inp = rh.pool.pop() ?? neutralInput();
      copyKartInput(inp, d.inputs[i]);
      rh.queue.push(inp);
      rh.queueTicks.push(t);
      rh.lastQueuedTick = t;
    }
    // Rattrapage : file trop longue (rafale après un trou) → on jette les plus anciens.
    while (rh.queue.length > NET_INPUT_QUEUE_MAX) {
      const old = rh.queue.shift();
      rh.queueTicks.shift();
      if (old) rh.pool.push(old);
    }
    return true;
  }

  /** Un client est parti : un « stagiaire » (bot) prend le volant. */
  peerLeft(peerId: string): number {
    const rh = this.remotes.find((r) => r.peerId === peerId);
    if (!rh || rh.bot) return -1;
    rh.bot = this.makeBrain
      ? this.makeBrain({ difficulty: this.race.difficulty, lineOffset: 0, seed: 7 + rh.id * 31, skill: 0.7 })
      : null;
    if (!rh.bot)
      rh.bot = {
        update: (_dt, racer) => {
          racer.input.throttle = 1;
        },
      };
    this.others[rh.id - 1] = null;
    return rh.id;
  }

  isBot(id: number): boolean {
    return this.remotes.some((r) => r.id === id && r.bot !== null);
  }

  private consumeTick(): void {
    for (const rh of this.remotes) {
      if (rh.bot) continue;
      const next = rh.queue.shift();
      if (next) {
        rh.ack = rh.queueTicks.shift() ?? rh.ack;
        copyKartInput(rh.current, next);
        rh.pool.push(next);
        rh.hold = 0;
      } else {
        rh.hold += TICK_DT;
        // figure / objet : fronts — ne pas les répéter
        rh.current.trick = false;
        rh.current.useItem = false;
        rh.current.useSignature = false;
        if (rh.hold > NET_INPUT_HOLD) copyKartInput(rh.current, NEUTRAL);
      }
      this.others[rh.id - 1] = rh.current;
    }
  }

  step(dt: number, localInput: KartInput): void {
    if (this.link.now() < this.startAtLocal) return;
    this.debug.started = true;
    if (this.steps % NET_TICK_STEPS === 0) {
      this.tick++;
      this.debug.tick = this.tick;
      this.consumeTick();
    }
    this.steps++;
    for (const rh of this.remotes) if (rh.bot) rh.bot.update(dt, this.race.racers[rh.id], this.race.ctx);
    this.race.step(dt, localInput, this.others);
    if (this.steps % NET_TICK_STEPS === 0) this.afterTick(dt);
  }

  private afterTick(dt: number): void {
    // Repli à 20 Hz si le lien sature (RTT > seuil pendant 2 s).
    this.lowRateTime = this.link.rtt() > 250 ? this.lowRateTime + dt * NET_TICK_STEPS : 0;
    const hz = this.lowRateTime > 2 ? NET_SNAPSHOT_HZ_LOW : NET_SNAPSHOT_HZ;
    const every = Math.max(1, Math.round(TICK_HZ / hz));
    if (this.tick % every === 0) this.sendSnapshot();
    if (!this.resultsSent && this.race.phase === 'finished') {
      this.resultsSent = true;
      this.link.sendJson(null, {
        t: 'results',
        list: this.race.racers.map((r) => ({ id: r.id, time: r.finishTime, est: this.race.isEstimated(r.id) })),
      });
    }
  }

  private sendSnapshot(): void {
    const s = this.snap;
    const race = this.race;
    s.tick = this.tick;
    s.raceTime = race.raceTime;
    s.phase = race.phase === 'countdown' ? 0 : race.phase === 'racing' ? 1 : 2;
    s.kartCount = race.racers.length;
    for (let i = 0; i < s.kartCount; i++) setKartSnap(s.karts[i], race, i, this.isBot(i));
    s.hazardCount = 0;
    const hz = getHazards(race.track);
    if (hz) {
      for (const t of hz.traps) {
        if (!t.active || s.hazardCount >= s.hazards.length) continue;
        this.pushHazard(s, t, t.ownerId);
      }
      for (const p of hz.projectiles) {
        if (!p.active || s.hazardCount >= s.hazards.length) continue;
        this.pushHazard(s, p, p.ownerId);
      }
    }
    const o = this.origin;
    const len = encodeSnapshot(this.buf, s, o.x, o.y, o.z);
    const dv = new DataView(this.buf);
    for (const rh of this.remotes) {
      if (rh.bot) continue;
      dv.setUint32(SNAP_ACK_OFFSET, rh.ack >>> 0);
      this.link.sendFast(rh.peerId, this.buf, len);
      this.debug.snapshotsSent++;
    }
    this.debug.lastSnapshotBytes = len;
  }

  private pushHazard(s: Snapshot, h: { x: number; z: number }, owner: number): void {
    const out = s.hazards[s.hazardCount++];
    const kind = 'kind' in h ? String(h.kind) : 'other';
    const y = 'y' in h && typeof h.y === 'number' ? h.y : (this.race.track.sampleGround(h.x, h.z)?.height ?? 0) + 0.5;
    out.kind = Math.max(0, HAZARD_KINDS.indexOf(kind));
    out.owner = owner & 255;
    out.x = h.x;
    out.y = y;
    out.z = h.z;
  }

  onRaceEvent(e: GameEvent): void {
    if (e.type === 'countdown') return; // les clients jouent leurs propres feux (horloge synchronisée)
    const r = this.race.racers[e.racerId];
    // `finish` : temps d'arrivée exact (l'événement est drainé en fin de frame, quelques pas plus tard).
    const time = e.type === 'finish' && r ? r.finishTime : this.race.raceTime;
    this.link.sendJson(null, { t: 'ev', e, time });
  }

  frame(): void {
    /* rien : l'hôte rend la course telle quelle */
  }

  dispose(): void {
    /* rien à libérer */
  }
}

const NEUTRAL: KartInput = neutralInput();

/* ═════════════════════════════════════ Client ═════════════════════════════════════ */

interface EffectLatch {
  spinout: number;
  slip: number;
  boost: number;
  slow: number;
}

const _corr: Correction = { x: 0, y: 0, z: 0, yaw: 0 };
const _pose: PoseSample = { t: 0, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0 };
const _clientNoUse: KartInput = neutralInput();

export class ClientRaceDriver implements NetRaceDriver {
  readonly role = 'client' as const;
  readonly debug: NetRaceDebug = { tick: 0, snapshotsSent: 0, snapshotsReceived: 0, lastSnapshotBytes: 0, reconcileError: 0, corrections: 0, snaps: 0, started: false };
  /** Dernier snapshot décodé (global). */
  readonly snap: Snapshot;
  private readonly buffers: PoseBuffer[] = [];
  private readonly latest: KartSnap[] = [];
  private readonly hostTime = new HostTimeEstimator();
  private readonly reconciler = new Reconciler();
  private readonly history: KartInput[] = [];
  private readonly inputBuf = new ArrayBuffer(64);
  private readonly origin: THREE.Vector3;
  private readonly inject: (e: GameEvent) => void;
  private readonly latch: EffectLatch = { spinout: 0, slip: 0, boost: 0, slow: 0 };
  private readonly hazards: HazardView;
  private steps = 0;
  private tick = 0;
  private lastSnapTick = -1;
  private lastCountdownShown = 99;
  private haveSnapshot = false;
  private pendingTrick = false;
  /** Input du tick `tick − i` (sans allocation par tick). */
  private readonly histAt = (i: number): KartInput | null => (i < this.tick ? this.history[(this.tick - i) % this.history.length] : null);
  /** L'hôte a signalé la fin (résultats définitifs reçus). */
  resultsReceived = false;

  constructor(
    private readonly race: RaceManager,
    /** Id global du joueur local. */
    readonly me: number,
    private readonly link: NetLink,
    private readonly startAtLocal: number,
  ) {
    this.origin = trackOrigin(race);
    this.snap = createSnapshot(race.racers.length);
    for (let i = 0; i < race.racers.length; i++) {
      this.buffers.push(new PoseBuffer(32));
      this.latest.push(this.snap.karts[i]);
    }
    for (let i = 0; i < 64; i++) this.history.push(neutralInput());
    // Les événements locaux (ItemSystem/pièces du client) sont muets : seuls ceux de l'hôte comptent.
    this.inject = race.ctx.emit;
    race.ctx.emit = () => {};
    race.ctx.raceTime = -COUNTDOWN_LIGHTS * COUNTDOWN_STEP;
    race.ctx.phase = 'countdown';
    this.hazards = new HazardView();
    race.ctx.scene.add(this.hazards.mesh);
  }

  /** Pose initiale (globale) envoyée par l'hôte. */
  applyPoses(poses: number[][]): void {
    const v = new THREE.Vector3();
    for (let g = 0; g < poses.length && g < this.race.karts.length; g++) {
      const p = poses[g];
      v.set(p[0], p[1], p[2]);
      this.race.karts[swapId(g, this.me)].reset(v, p[3]);
    }
  }

  private get localKart(): Kart {
    return this.race.karts[0];
  }

  step(dt: number, localInput: KartInput): void {
    const race = this.race;
    const ctx = race.ctx;
    if (this.link.now() < this.startAtLocal) return;
    this.debug.started = true;
    const tickStart = this.steps % NET_TICK_STEPS === 0;
    this.steps++;
    // La figure est un front consommé par Game après un pas : reportée au tick suivant si elle tombe en milieu de tick.
    if (!tickStart && localInput.trick) this.pendingTrick = true;
    if (tickStart) {
      this.tick++;
      this.debug.tick = this.tick;
      const h = this.history[this.tick % this.history.length];
      copyKartInput(h, localInput);
      if (this.pendingTrick) h.trick = true;
      this.pendingTrick = false;
      const len = encodeInputs(this.inputBuf, this.tick, this.histAt);
      this.link.sendFast(null, this.inputBuf, len);
    }

    // Temps / phase / feux (horloge locale synchronisée sur l'hôte).
    ctx.raceTime += dt;
    if (ctx.phase === 'countdown') {
      const shown = Math.ceil(-ctx.raceTime);
      if (shown !== this.lastCountdownShown && shown >= 0) {
        this.lastCountdownShown = shown;
        this.inject({ type: 'countdown', racerId: 0, label: shown > 0 ? String(shown) : 'GO !' });
      }
      if (ctx.raceTime >= 0) ctx.phase = 'racing';
    }
    const racing = ctx.phase !== 'countdown';
    const me = race.racers[0];
    // Les 2 pas d'un tick utilisent l'input envoyé pour ce tick (comme l'hôte) : prédiction cohérente.
    const tickInput = this.history[this.tick % this.history.length];
    copyKartInput(me.input, tickInput);

    // Prédiction du kart local (sauf arrivé : l'autopilote de l'hôte le conduit → interpolé comme les autres).
    const k = this.localKart;
    const predicted = !me.finished;
    if (predicted) {
      k.step(dt, racing ? tickInput : NEUTRAL);
      this.reconciler.step(dt, _corr);
      k.position.x += _corr.x;
      k.position.y += _corr.y;
      k.position.z += _corr.z;
      k.yaw += _corr.yaw;
    }

    // Autres karts : interpolation au temps hôte − NET_INTERP_DELAY.
    const ht = this.hostTime.advance(dt) - NET_INTERP_DELAY;
    for (let i = predicted ? 1 : 0; i < race.karts.length; i++) this.applyPuppet(i, ht);

    resolveKartCollisions(race.karts);
    resolveObstacleCollisions(race.karts, race.track.movingObstacles);

    // Boîtes / pièces : visuels locaux (les vrais effets viennent de l'hôte). Aucun usage d'objet local.
    copyKartInput(_clientNoUse, me.input);
    me.input.useItem = false;
    me.input.useSignature = false;
    race.items.update(dt, ctx);
    if (racing) race.coins.update(dt, race.karts, ctx);
    copyKartInput(me.input, _clientNoUse);
    this.applyRacerState();

    if (predicted && this.steps % NET_TICK_STEPS === 0) this.reconciler.record(this.tick, k.position.x, k.position.y, k.position.z, k.yaw);
  }

  private applyPuppet(local: number, t: number): void {
    const g = swapId(local, this.me);
    const buf = this.buffers[g];
    const k = this.race.karts[local];
    if (!buf.sample(t, _pose)) return;
    k.prevPosition.copy(k.position);
    k.prevYaw = k.yaw;
    k.position.set(_pose.x, _pose.y, _pose.z);
    k.yaw = _pose.yaw;
    k.velocity.set(_pose.vx, 0, _pose.vz);
    k.verticalVel = _pose.vy;
    k.speed = _pose.vx * Math.sin(_pose.yaw) + _pose.vz * Math.cos(_pose.yaw);
    k.speedKmh = k.speed * 3.6;
    k.trackT = this.race.track.project(k.position).t;
    const s = this.latest[g];
    const f = s.flags;
    k.grounded = (f & F_AIR) === 0;
    k.drift = (f & F_DRIFT) !== 0 ? 'drifting' : 'none';
    k.driftLevel = (f >> F_DRIFT_LV_SHIFT) & 3;
    k.driftDir = (f & F_DRIFT_RIGHT) !== 0 ? 1 : -1;
    k.trickActive = (f & F_TRICK) !== 0;
    k.trickKind = TRICK_KINDS[s.trickKind] ?? 'frontflip';
    k.boostTime = s.boost;
    k.boostMult = s.boostMult;
    if (s.spinout > 0 && k.spinoutTime <= 0) k.spinoutDuration = s.spinout;
    k.spinoutTime = s.spinout;
    k.slipTime = s.slip;
    k.slowTime = s.slow;
    k.slowMult = s.slowMult;
  }

  /** État de course (tours, rangs, objets, pièces…) recopié depuis le dernier snapshot. */
  private applyRacerState(): void {
    if (!this.haveSnapshot) return;
    const race = this.race;
    for (let g = 0; g < this.snap.kartCount && g < race.racers.length; g++) {
      const s = this.latest[g];
      const r = race.racers[swapId(g, this.me)];
      r.lap = s.lap;
      r.nextCheckpoint = s.nextCheckpoint;
      r.rank = s.rank;
      r.item = s.roulette ? null : s.item;
      r.rouletteTime = s.roulette ? Math.max(r.rouletteTime, 0.5) : 0;
      r.signatureCharge = s.sigCharge;
      r.progress = s.progress;
      r.coins = s.coins;
      r.shieldTime = (s.flags & F_SHIELD) !== 0 ? Math.max(r.shieldTime, 0.2) : 0;
      r.signatureActiveTime = (s.flags & F_SIG_ACTIVE) !== 0 ? Math.max(r.signatureActiveTime, 0.2) : 0;
      if ((s.flags & F_FINISHED) !== 0 && !r.finished) {
        r.finished = true;
        if (r.finishTime <= 0) r.finishTime = race.raceTime;
      }
    }
    // Ordre de classement d'après les rangs.
    const o = race.order;
    for (let i = 0; i < race.racers.length; i++) {
      const rank = race.racers[i].rank;
      if (rank >= 1 && rank <= o.length) o[rank - 1] = i;
    }
    if (this.snap.phase === 2 && race.ctx.phase !== 'finished') race.ctx.phase = 'finished';
    const me = race.racers[0];
    if (me.finished && race.playerFinishTime < 0) race.playerFinishTime = me.finishTime > 0 ? me.finishTime : race.raceTime;
  }

  /** Snapshot reçu (canal `fast`, éventuellement désordonné). */
  onSnapshot(data: ArrayBuffer): void {
    const o = this.origin;
    const s = this.snap;
    // Décodage dans un tampon temporaire pour ignorer les paquets en retard sans écraser le plus récent.
    if (!decodeSnapshot(data, _tmpSnap(s.karts.length), o.x, o.y, o.z)) return;
    const tmp = _tmpSnap(s.karts.length);
    if (tmp.tick <= this.lastSnapTick) return;
    this.lastSnapTick = tmp.tick;
    copySnapshot(s, tmp);
    this.haveSnapshot = true;
    this.debug.snapshotsReceived++;
    const t = s.tick * TICK_DT;
    this.hostTime.onSnapshot(t);
    for (let g = 0; g < s.kartCount && g < this.buffers.length; g++) {
      const k = s.karts[g];
      this.buffers[g].push(t, k.x, k.y, k.z, k.yaw, k.vx, k.vy, k.vz);
    }
    // Temps de course : recalage doux sur l'hôte (+ demi-RTT).
    const ctx = this.race.ctx;
    const target = s.raceTime + this.link.rtt() / 2000;
    const err = target - ctx.raceTime;
    if (Math.abs(err) > 0.5) ctx.raceTime = target;
    else ctx.raceTime += err * 0.1;
    if (s.phase >= 1 && ctx.phase === 'countdown') ctx.phase = 'racing';
    this.reconcileLocal();
  }

  private reconcileLocal(): void {
    const s = this.snap.karts[this.me];
    if (!s) return;
    const k = this.localKart;
    const res = this.reconciler.onAuthoritative(this.snap.ack, s.x, s.y, s.z, s.yaw, _corr);
    this.debug.reconcileError = this.reconciler.lastError;
    this.debug.corrections = this.reconciler.corrections;
    this.debug.snaps = this.reconciler.snaps;
    if (res === 'snap') {
      k.position.x += _corr.x;
      k.position.y += _corr.y;
      k.position.z += _corr.z;
      k.prevPosition.copy(k.position);
      k.yaw += _corr.yaw;
      k.prevYaw = k.yaw;
      k.velocity.set(s.vx, 0, s.vz);
      k.verticalVel = s.vy;
    }
    // Effets subis (objets de l'hôte) : adoptés sur front montant de la minuterie de l'hôte.
    const L = this.latch;
    if (s.spinout > L.spinout + 0.05 && k.spinoutTime < s.spinout - 0.1) k.applySpinout(s.spinout / Math.max(0.01, k.effectMult), 1);
    if (s.slip > L.slip + 0.05 && k.slipTime < s.slip - 0.1) k.applySlip(s.slip / Math.max(0.01, k.effectMult), 1);
    if (s.slow > L.slow + 0.05 && k.slowTime < s.slow - 0.1) k.applySlow(s.slow / Math.max(0.01, k.effectMult), s.slowMult);
    if (s.boost > L.boost + 0.05 && k.boostTime < s.boost - 0.1) k.applyBoost(s.boost, s.boostMult);
    L.spinout = s.spinout;
    L.slip = s.slip;
    L.slow = s.slow;
    L.boost = s.boost;
  }

  /** Message JSON de course reçu de l'hôte. */
  onJson(msg: { t?: unknown; e?: unknown; time?: unknown; list?: unknown }): void {
    if (msg.t === 'ev' && msg.e && typeof msg.e === 'object') {
      const e = { ...(msg.e as GameEvent) };
      if (typeof e.racerId !== 'number') return;
      e.racerId = swapId(e.racerId, this.me);
      if (typeof e.targetId === 'number') e.targetId = swapId(e.targetId, this.me);
      const r = this.race.racers[e.racerId];
      if (!r) return;
      if (e.type === 'finish') {
        if (typeof msg.time === 'number') r.finishTime = msg.time;
        r.finished = true;
        if (e.racerId === 0) {
          e.label = 'ARRIVÉE !';
          this.race.playerFinishTime = r.finishTime;
        } else e.label = undefined;
      }
      if (e.type === 'boost' && e.racerId !== 0) e.label = undefined;
      this.inject(e);
    } else if (msg.t === 'results' && Array.isArray(msg.list)) {
      for (const it of msg.list as { id: number; time: number }[]) {
        const r = this.race.racers[swapId(it.id, this.me)];
        if (!r) continue;
        r.finished = true;
        r.finishTime = it.time;
      }
      this.race.ctx.phase = 'finished';
      if (this.race.playerFinishTime < 0) this.race.playerFinishTime = this.race.raceTime;
      this.resultsReceived = true;
    }
  }

  onRaceEvent(): void {
    /* les événements affichés sont ceux de l'hôte, déjà réinjectés */
  }

  frame(): void {
    this.hazards.update(this.snap);
  }

  dispose(): void {
    this.race.ctx.scene.remove(this.hazards.mesh);
    this.hazards.dispose();
  }
}

let _tmp: Snapshot | null = null;
function _tmpSnap(n: number): Snapshot {
  if (!_tmp || _tmp.karts.length < n) _tmp = createSnapshot(n);
  return _tmp;
}

function copySnapshot(dst: Snapshot, src: Snapshot): void {
  dst.tick = src.tick;
  dst.ack = src.ack;
  dst.raceTime = src.raceTime;
  dst.phase = src.phase;
  dst.kartCount = src.kartCount;
  for (let i = 0; i < src.kartCount; i++) Object.assign(dst.karts[i], src.karts[i]);
  dst.hazardCount = src.hazardCount;
  for (let i = 0; i < src.hazardCount; i++) Object.assign(dst.hazards[i], src.hazards[i]);
}

/** Taille d'un snapshot complet pour `n` karts et `h` dangers (budget). */
export function snapshotSize(n: number, h: number): number {
  return snapshotBytes(n, h);
}

