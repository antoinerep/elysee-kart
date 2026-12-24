/**
 * Pilotes de course en ligne (DESIGN §12.2.3), branchés dans `Game` à la place de `race.step` :
 *
 * - `HostRaceDriver` : simule TOUT comme en solo (`RaceManager.step`) ; les joueurs de l'hôte sont les ids 0 (et 1
 *   s'il joue à deux sur son poste) ; les humains distants lisent l'input réseau consommé dans l'ordre des ticks
 *   (maintien NET_INPUT_HOLD si perte, puis neutre ; après déconnexion, un BotBrain « stagiaire » prend le volant).
 *   Un pair peut posséder 2 karts (écran partagé en ligne) : ses paquets INPUT portent un slot par kart.
 *   Snapshots à NET_SNAPSHOT_HZ sur `fast` (ack par pair), événements de jeu et résultats sur `rel`.
 * - `ClientRaceDriver` : la course locale est permutée pour que les joueurs locaux soient les ids 0 (J1) et 1 (J2)
 *   (le reste du moteur suppose « joueurs locaux = ids 0..n-1 »). Chaque kart local est prédit (`Kart.step` +
 *   collisions) et réconcilié avec son propre `Reconciler` ; les autres karts sont interpolés (tampon
 *   adapté à la gigue) ; l'état de course (tours, rangs, objets…) vient des snapshots ; les événements de l'hôte
 *   sont réinjectés dans la file du RaceManager (HUD, sons, bulles).
 *
 * Ids sur le fil = ids GLOBAUX (ceux de l'hôte). Côté client : local ↔ global par `localPermutation(mine)`
 * (avec un seul kart local : `swapId(i, me)`).
 */
import { truced } from '../items/hazards';
import * as THREE from 'three';
import type { BotBrain, GameEvent, KartInput } from '../core/types';
import type { RaceManager } from '../core/RaceManager';
import type { BotBrainFactory } from '../core/fallbacks';
import { resolveKartCollisions, resolveObstacleCollisions } from '../physics/collisions';
import {
  COUNTDOWN_LIGHTS,
  COUNTDOWN_STEP,
  NET_BOOST_CUT_GRACE,
  NET_GLIDE_TIME_QUANT,
  NET_IDLE_LIMIT,
  NET_IDLE_PROGRESS,
  NET_IDLE_WARN,
  NET_INPUT_HOLD,
  NET_INPUT_QUEUE_MAX,
  NET_LOCAL_PLAYERS_MAX,
  NET_RESUME_MAX,
  NET_INPUT_SPARE,
  NET_INPUT_TRIM_S,
  NET_INTERP_MAX,
  NET_INTERP_MIN,
  NET_RELAY_SMOOTH_TIME,
  NET_RELAY_SNAP_DIST,
  NET_RTT_SATURATED,
  NET_SATURATED_IN,
  NET_SATURATED_OUT,
  NET_SMOOTH_TIME,
  NET_SMOOTH_TIME_JITTER,
  NET_SNAP_DIST,
  NET_SNAP_DIST_JITTER,
  NET_SNAPSHOT_HZ,
  NET_SNAPSHOT_HZ_LOW,
  NET_TICK_STEPS,
  RESULTS_DELAY,
  NET_RELAY_EXTRAPOLATE_MAX,
  NET_RELAY_INPUT_HOLD,
  NET_RELAY_INPUT_MARGIN,
  NET_RELAY_INPUT_QUEUE,
  NET_RELAY_INPUT_SLACK,
  FIXED_DT,
  NET_PAUSE_INPUT_QUEUE,
} from '../physics/tuning';
import { getHazards } from '../items/hazards';
import { ETOILE_TIME, FUSEE_TIME } from '../items/itemTuning';
import {
  F_AIR,
  F_BOT,
  F_GLIDE,
  F_GLIDE_FLIGHT,
  F_GLIDE_SPENT,
  F_DRIFT,
  F_DRIFT_LV_SHIFT,
  F_DRIFT_RIGHT,
  F_FINISHED,
  F_RESPAWN,
  F_ROCKET,
  F_SHIELD,
  F_SIG_ACTIVE,
  F_STAR,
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
import { AdaptiveClock, JitterClock, PoseBlend, type PoseSample } from './interp';
import { Reconciler, type Correction } from './reconcile';
import { HazardView } from './HazardView';
import { localPermutation } from './seats';
import { FreezeClock } from './pause';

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
  /** Hôte : RTT (ms) de ce pair ; ses derniers envois ont-ils été abandonnés faute de place ? */
  rttOf?(peer: string): number;
  clogged?(peer: string): boolean;
  /** Pair joint par le relais de secours : écart entre ses envois (ms) ; 0 = direct. `null` = l'hôte. */
  relayGap?(peer: string | null): number;
}

/** Contrat d'intégration avec `Game` (cf. Game.startNetRace). */
export interface NetRaceDriver {
  readonly role: 'host' | 'client';
  /** Remplace `race.step` pour un pas fixe. `localInput2` : J2 du poste (écran partagé en ligne), sinon null. */
  step(dt: number, localInput: KartInput, localInput2?: KartInput | null): void;
  /** Nombre de joueurs locaux (karts 0..n-1 de la course locale). */
  readonly localCount: number;
  /** Pause commune : `step` ne fait plus rien tant qu'elle dure. */
  readonly freeze: FreezeClock;
  /** Événement drainé de la course (hôte : relayé aux clients). */
  onRaceEvent(e: GameEvent): void;
  /** Une fois par frame (visuels réseau). */
  frame(dt: number): void;
  /** Humains encore en course (ni arrivés, ni remplacés par un bot), joueurs de ce poste compris. */
  waiting(): number;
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
  /** Retard d'interpolation courant (s). */
  interpDelay?: number;
  /** Gigue mesurée des instantanés (s). */
  jitter?: number;
  /** Invité : tick du dernier instantané reçu. */
  hostTick?: number;
}

export interface NetSlot {
  /** Id de pair du poste propriétaire (null = joueur local de l'hôte : ids 0 et 1). */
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
  if (k.rocketTime > 0) f |= F_ROCKET;
  if (k.starTime > 0) f |= F_STAR;
  if (k.glideFlight) f |= F_GLIDE_FLIGHT | (k.gliding ? F_GLIDE : 0) | (k.glideClosed ? F_GLIDE_SPENT : 0);
  s.flags = f;
  s.truce = truced(race.track, i);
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
  s.glideTime = k.glideTime;
  s.glidePitch = k.glidePitch;
  s.glideRamp = k.glideFlight ? k.glideRamp : -1;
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
  /** Pair relayé : la lecture attend que le tampon d'entrées soit garni. */
  filling: boolean;
  bot: BotBrain | null;
  /** Plus petite longueur de la file depuis `spareFor` s : ce qui reste toujours en attente n'est que de la latence. */
  spare: number;
  spareFor: number;
  /** Remplacé pour inactivité : le stagiaire garde le volant même si le joueur revient. */
  idle: boolean;
}

/** Un poste distant et ses karts (1, ou 2 en écran partagé). */
interface RemotePeer {
  peerId: string;
  /** Parti ou revenu au salon : plus d'instantanés pour lui. */
  left: boolean;
  leftAt: number;
  /** Départ voulu (retour au salon, exclusion) : pas de reprise. */
  quit: boolean;
  karts: RemoteHuman[];
  /** Liaison saturée depuis (s, > 0) ou rétablie depuis (s, < 0) ; cadence basse en cours. */
  strain: number;
  slow: boolean;
}

/** Retour d'un poste : il reconduit, un stagiaire garde son kart (`late`), il est déjà arrivé (`done`), ou rien à reprendre. */
export type ResumeResult = 'back' | 'late' | 'done' | 'none';
/** Page rechargée : son kart l'attend (`race`), un stagiaire le garde, sa course est finie, ou rien à reprendre. */
export type ClaimResult = 'race' | 'late' | 'done' | 'none';

export class HostRaceDriver implements NetRaceDriver {
  readonly role = 'host' as const;
  readonly debug: NetRaceDebug = { tick: 0, snapshotsSent: 0, snapshotsReceived: 0, lastSnapshotBytes: 0, reconcileError: 0, corrections: 0, snaps: 0, started: false };
  /** Joueurs de l'hôte (ids 0..localCount-1). */
  readonly localCount: number;
  readonly freeze: FreezeClock;
  private readonly remotes: RemoteHuman[] = [];
  private readonly peers: RemotePeer[] = [];
  private readonly others: (KartInput | null)[] = [];
  private readonly snap: Snapshot;
  private readonly buf = new ArrayBuffer(2048);
  private readonly origin: THREE.Vector3;
  private readonly decoded = createDecodedInputs();
  private steps = 0;
  private tick = 0;
  private resultsSent = false;
  private localDoneTime = 0;
  /** Par humain : meilleure progression, durée sans progrès, secondes restantes après l'avertissement (-1 = aucun). */
  private readonly idle: { best: number; time: number; left: number }[] = [];
  /** Joueur `id` immobile : `left` s avant qu'un bot prenne le volant ; 0 = il est reparti ; -1 = c'est fait. */
  onIdle: (id: number, left: number) => void = () => {};

  constructor(
    private readonly race: RaceManager,
    slots: NetSlot[],
    private readonly link: NetLink,
    private readonly startAtLocal: number,
    private readonly makeBrain: BotBrainFactory | undefined,
  ) {
    this.freeze = new FreezeClock(() => link.now());
    this.origin = trackOrigin(race);
    this.snap = createSnapshot(race.racers.length);
    let local = 1;
    for (let h = 1; h < race.humanIds.length; h++) {
      const s = slots[h];
      this.others.push(null);
      if (!s?.peerId) {
        // Joueur local de l'hôte (J2) : ids contigus après 0.
        if (h === local && local < NET_LOCAL_PLAYERS_MAX) local++;
        continue;
      }
      const pool: KartInput[] = [];
      for (let i = 0; i < NET_INPUT_QUEUE_MAX * 4; i++) pool.push(neutralInput());
      const rh: RemoteHuman = { id: h, peerId: s.peerId, queue: [], queueTicks: [], pool, lastQueuedTick: -1, ack: 0, current: neutralInput(), hold: 0, filling: true, spare: Infinity, spareFor: 0, bot: null, idle: false };
      this.remotes.push(rh);
      let peer = this.peers.find((p) => p.peerId === s.peerId);
      if (!peer) this.peers.push((peer = { peerId: s.peerId, left: false, leftAt: 0, quit: false, karts: [], strain: 0, slow: false }));
      peer.karts.push(rh);
    }
    this.localCount = local;
  }

  private peerOf(peerId: string): RemotePeer | null {
    for (const p of this.peers) if (p.peerId === peerId) return p;
    return null;
  }

  /**
   * Paquet INPUT d'un client (1 slot par kart du poste). Mal formé, ou kart qui n'appartient pas à ce pair (triche) →
   * false (la session compte les abus).
   */
  onInput(peerId: string, data: ArrayBuffer): boolean {
    const peer = this.peerOf(peerId);
    if (!peer) return true;
    const d = this.decoded;
    if (!decodeInputs(data, d)) return false;
    // En pause, rien n'est lu : les entrées déjà en route attendent la reprise.
    const queueMax = this.freeze.frozen ? NET_PAUSE_INPUT_QUEUE : this.relayGap(peerId) > 0 ? NET_RELAY_INPUT_QUEUE : NET_INPUT_QUEUE_MAX;
    for (let s = 0; s < d.slots; s++) {
      let rh: RemoteHuman | null = null;
      for (const k of peer.karts) if (k.id === d.kartIds[s]) rh = k;
      if (!rh) return false;
      if (rh.bot) continue;
      const row = d.inputs[s];
      for (let i = d.count - 1; i >= 0; i--) {
        const t = d.tick - i;
        if (t <= rh.lastQueuedTick) continue;
        const inp = rh.pool.pop() ?? neutralInput();
        copyKartInput(inp, row[i]);
        rh.queue.push(inp);
        rh.queueTicks.push(t);
        rh.lastQueuedTick = t;
      }
      // Rattrapage : file trop longue (rafale après un trou) → on jette les plus anciens.
      while (rh.queue.length > queueMax) {
        const old = rh.queue.shift();
        rh.queueTicks.shift();
        if (old) rh.pool.push(old);
      }
    }
    return true;
  }

  /** Un client est parti : un « stagiaire » (bot) prend le volant de chacun de ses karts. Renvoie le nombre de karts repris. `quit` : départ voulu. */
  peerLeft(peerId: string, quit = false): number {
    const peer = this.peerOf(peerId);
    if (!peer) return -1;
    if (!peer.left) peer.leftAt = this.freeze.raceNow();
    peer.left = true;
    peer.quit ||= quit;
    let n = 0;
    for (const rh of peer.karts) if (this.replace(rh)) n++;
    return n > 0 ? n : -1;
  }

  private inTime(peer: RemotePeer): boolean {
    return this.freeze.raceNow() - peer.leftAt <= NET_RESUME_MAX * 1000;
  }

  /** Ce poste disparu peut-il encore revenir dans la course ? (sa place dans le salon lui est réservée) */
  canReturn(peerId: string): boolean {
    const peer = this.peerOf(peerId);
    return !!peer && peer.left && !peer.quit && this.inTime(peer);
  }

  /**
   * Page rechargée : le poste `from` revient sous l'identifiant `to`. Les stagiaires gardent le volant jusqu'à `peerBack`,
   * le temps qu'il charge la course ; le délai de reprise repart.
   */
  claim(from: string, to: string): ClaimResult {
    const peer = this.peerOf(from);
    if (!peer || peer.quit) return 'none';
    const open = this.race.phase !== 'finished' && this.race.playerFinishTime < 0;
    let racing = false;
    let mine = false;
    for (const rh of peer.karts) {
      if (this.race.racers[rh.id].finished) continue;
      racing = true;
      if (!rh.idle) mine = true;
    }
    if (!open || !racing) return 'done';
    if (!mine || !this.inTime(peer)) return 'late';
    peer.peerId = to;
    peer.left = false;
    peer.leftAt = this.freeze.raceNow();
    for (const rh of peer.karts) {
      rh.peerId = to;
      // La nouvelle page recommence ses ticks à 1.
      rh.lastQueuedTick = -1;
      rh.ack = 0;
    }
    return 'race';
  }

  /** Un poste disparu est revenu : il reprend ses karts là où le stagiaire les a menés (NET_RESUME_MAX s au plus). */
  peerBack(peerId: string): ResumeResult {
    const peer = this.peerOf(peerId);
    if (!peer || peer.quit) return 'none';
    const inTime = this.inTime(peer);
    peer.left = false; // au pire, il regarde la fin de la course
    if (this.resultsSent) this.sendResults(peerId);
    let res: ResumeResult = 'done';
    for (const rh of peer.karts) {
      if (!rh.bot || this.race.racers[rh.id].finished) continue;
      if (!inTime || rh.idle || !this.race.rejoin(rh.id)) {
        if (res === 'done') res = 'late';
        continue;
      }
      rh.bot = null;
      for (const old of rh.queue) rh.pool.push(old);
      rh.queue.length = rh.queueTicks.length = 0;
      rh.hold = 0;
      rh.filling = true;
      copyKartInput(rh.current, NEUTRAL);
      const it = this.idle[rh.id];
      if (it) {
        it.best = this.race.racers[rh.id].progress;
        it.time = 0;
        it.left = -1;
      }
      res = 'back';
    }
    return res;
  }

  private sendResults(peerId: string | null): void {
    this.link.sendJson(peerId, {
      t: 'results',
      list: this.race.racers.map((r) => ({ id: r.id, time: r.finishTime, est: this.race.isEstimated(r.id), rank: r.rank })),
    });
  }

  /** Un bot finit la course de ce kart, que plus personne n'attend. Faux s'il est déjà arrivé ou déjà remplacé. */
  private replace(rh: RemoteHuman): boolean {
    if (rh.bot || this.race.racers[rh.id].finished) return false;
    rh.bot = this.makeBrain?.({ difficulty: this.race.difficulty, lineOffset: 0, seed: 7 + rh.id * 31, skill: 0.7 }) ?? {
      update: (_dt, racer) => {
        racer.input.throttle = 1;
      },
    };
    this.others[rh.id - 1] = null;
    this.race.withdraw(rh.id);
    return true;
  }

  waiting(): number {
    let n = 0;
    for (let h = 0; h < this.race.humanIds.length; h++) if (this.race.isRacing(h)) n++;
    return n;
  }

  /** Hôte : arrête la course pour tout le monde (temps estimés pour ceux qui roulent encore). */
  endForAll(): void {
    this.race.provisional = false;
    if (this.race.phase !== 'finished') this.race.finalize();
  }

  /** Attente des derniers : classement provisoire sur ce poste, et garde-fou contre un joueur immobile. */
  private watchFinish(dt: number): void {
    const race = this.race;
    if (race.phase !== 'racing' || race.playerFinishTime >= 0) {
      race.provisional = false;
      return;
    }
    let localDone = true;
    let arrived = false;
    for (let h = 0; h < race.humanIds.length; h++) {
      if (h < this.localCount && race.isRacing(h)) localDone = false;
      if (race.racers[h].finished) arrived = true;
    }
    this.localDoneTime = localDone ? this.localDoneTime + dt : 0;
    race.provisional = this.localDoneTime >= RESULTS_DELAY;
    for (let h = 0; h < race.humanIds.length; h++) {
      if (!race.isRacing(h)) continue;
      const p = race.racers[h].progress;
      const it = (this.idle[h] ??= { best: p, time: 0, left: -1 });
      // Accélérateur exigé : les karts arrivés roulent encore et poussent celui d'un joueur absent.
      if (p > it.best + NET_IDLE_PROGRESS && race.racers[h].input.throttle > 0) {
        it.best = p;
        it.time = 0;
        if (it.left >= 0) this.onIdle(h, 0);
        it.left = -1;
        continue;
      }
      it.time += dt;
      if (!arrived) continue; // personne n'attend
      if (it.left < 0) {
        if (it.time < NET_IDLE_WARN) continue;
        it.left = NET_IDLE_LIMIT - NET_IDLE_WARN;
        this.onIdle(h, it.left);
      } else if ((it.left -= dt) <= 0) {
        const rh = this.remotes.find((r) => r.id === h);
        if (rh) {
          rh.idle = true;
          this.replace(rh);
        } else {
          race.setAutopilot(h, true);
          race.withdraw(h);
        }
        this.onIdle(h, -1);
      }
    }
  }

  isBot(id: number): boolean {
    for (const r of this.remotes) if (r.id === id && r.bot !== null) return true;
    // Joueur de l'hôte retiré pour inactivité.
    return id < this.localCount && !this.race.racers[id].finished && !this.race.isRacing(id);
  }

  private relayGap(peerId: string): number {
    return this.link.relayGap?.(peerId) ?? 0;
  }

  /**
   * Prochaine entrée d'un pair. Relayé : ses entrées arrivent par paquets ; un petit tampon les étale à 60 Hz, et un
   * excès durable est résorbé en sautant un tick de temps en temps (sans perdre un appui).
   */
  private nextInput(rh: RemoteHuman, gap: number): KartInput | undefined {
    if (gap === 0) return this.nextDirect(rh);
    const want = Math.ceil(gap / 1000 / TICK_DT) + NET_RELAY_INPUT_MARGIN;
    if (rh.queue.length === 0) rh.filling = true;
    else if (rh.queue.length >= want) rh.filling = false;
    if (rh.filling) return undefined;
    const next = rh.queue.shift();
    return next && rh.queue.length > want + NET_RELAY_INPUT_SLACK && this.tick % 4 === 0 ? this.mergeNext(rh, next) : next;
  }

  /** Direct : après un à-coup, la file garde des ticks d'avance pour toujours ; s'ils ne servent pas, on en fusionne un. */
  private nextDirect(rh: RemoteHuman): KartInput | undefined {
    const next = rh.queue.shift();
    rh.spare = Math.min(rh.spare, rh.queue.length);
    rh.spareFor += TICK_DT;
    if (rh.spareFor < NET_INPUT_TRIM_S) return next;
    const trim = next !== undefined && rh.spare > NET_INPUT_SPARE;
    rh.spare = Infinity;
    rh.spareFor = 0;
    return trim ? this.mergeNext(rh, next) : next;
  }

  /** Saute le tick `next` au profit du suivant, sans perdre un appui. */
  private mergeNext(rh: RemoteHuman, next: KartInput): KartInput | undefined {
    const after = rh.queue[0];
    after.trick ||= next.trick;
    after.trickDir ??= next.trickDir;
    after.useItem ||= next.useItem;
    after.useSignature ||= next.useSignature;
    rh.queueTicks.shift();
    rh.pool.push(next);
    return rh.queue.shift();
  }

  private consumeTick(): void {
    for (const rh of this.remotes) {
      if (rh.bot) continue;
      const gap = this.relayGap(rh.peerId);
      const next = this.nextInput(rh, gap);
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
        if (rh.hold > (gap > 0 ? NET_RELAY_INPUT_HOLD : NET_INPUT_HOLD)) copyKartInput(rh.current, NEUTRAL);
      }
      this.others[rh.id - 1] = rh.current;
    }
  }

  step(dt: number, localInput: KartInput, localInput2: KartInput | null = null): void {
    if (this.link.now() < this.startAtLocal || this.freeze.frozen) return;
    this.debug.started = true;
    // J2 de l'hôte (id 1) : input local, comme en écran partagé hors ligne.
    if (this.localCount > 1) this.others[0] = localInput2;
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
    let due = false;
    for (const p of this.peers) {
      if (p.left) continue;
      this.watchPeer(p, dt * NET_TICK_STEPS);
      if (this.isDue(p)) due = true;
    }
    if (due) this.sendSnapshot();
    this.watchFinish(dt * NET_TICK_STEPS);
    if (!this.resultsSent && this.race.phase === 'finished') {
      this.resultsSent = true;
      this.sendResults(null);
    }
  }

  /** Liaison saturée (latence, envois en attente) : cadence basse pour ce poste seulement, les autres gardent la leur. */
  private watchPeer(p: RemotePeer, dt: number): void {
    const bad = (this.link.rttOf?.(p.peerId) ?? this.link.rtt()) > NET_RTT_SATURATED || (this.link.clogged?.(p.peerId) ?? false);
    p.strain = bad ? Math.max(0, p.strain) + dt : Math.min(0, p.strain) - dt;
    if (p.strain > NET_SATURATED_IN) p.slow = true;
    else if (p.strain < -NET_SATURATED_OUT) p.slow = false;
  }

  private isDue(p: RemotePeer): boolean {
    return this.tick % Math.max(1, Math.round(TICK_HZ / (p.slow ? NET_SNAPSHOT_HZ_LOW : NET_SNAPSHOT_HZ))) === 0;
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
    // Ack PAR PAIR : les karts d'un poste arrivent dans les mêmes paquets INPUT (même tick) → même ack.
    for (const peer of this.peers) {
      if (peer.left || !this.isDue(peer)) continue;
      // Kart confié à un bot (joueur inactif) : son ack n'avance plus, on prend celui de l'autre kart du poste.
      const rh = peer.karts.find((k) => !k.bot) ?? peer.karts[0];
      dv.setUint32(SNAP_ACK_OFFSET, rh.ack >>> 0);
      this.link.sendFast(peer.peerId, this.buf, len);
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
  /** Boost coupé (Sobriété) : tick jusqu'auquel un boost annoncé par l'hôte est ignoré. */
  cutUntil: number;
}

/** Fusée / étoile d'un kart local : départ prédit à l'appui, confirmé (ou annulé) par l'hôte. */
interface PowerSync {
  /** Appui « objet » du pas précédent. */
  press: boolean;
  /** Tick du départ prédit, en attente de confirmation (−1 = aucun). */
  rocketAt: number;
  starAt: number;
  /** Fusée finie chez nous : dernier tick où elle volait (−1 = elle vole ou n'a jamais volé). */
  rocketEnd: number;
  /** Dernier état reçu de l'hôte. */
  hostRocket: boolean;
  hostStar: boolean;
}
/** Ticks laissés à l'hôte après l'accusé de réception avant d'annuler un départ prédit ou de relancer une fusée. */
const POWER_CONFIRM_TICKS = 6;

const _corr: Correction = { x: 0, y: 0, z: 0, yaw: 0 };
const _pose: PoseSample = { t: 0, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0 };
const _clientNoUse: KartInput[] = [neutralInput(), neutralInput()];
const HISTORY = 64;

export class ClientRaceDriver implements NetRaceDriver {
  readonly role = 'client' as const;
  readonly debug: NetRaceDebug = { tick: 0, snapshotsSent: 0, snapshotsReceived: 0, lastSnapshotBytes: 0, reconcileError: 0, corrections: 0, snaps: 0, started: false };
  /** Dernier snapshot décodé (global). */
  readonly snap: Snapshot;
  /** Ids GLOBAUX des karts de ce poste (J1, puis J2 éventuel) = ids locaux 0..localCount-1. */
  readonly mine: readonly number[];
  readonly localCount: number;
  readonly freeze: FreezeClock;
  /** Permutation global → local et local → global. */
  readonly toLocal: readonly number[];
  readonly toGlobal: readonly number[];
  private readonly buffers: PoseBlend[] = [];
  private readonly latest: KartSnap[] = [];
  /** Hôte joint en direct : horloge en retard de la gigue mesurée. */
  private readonly clock = new AdaptiveClock();
  /** Hôte joint par relais : horloge et retard d'interpolation adaptés à la gigue. */
  private readonly jitter = new JitterClock();
  private relayed = false;
  /** Un réconciliateur, un historique d'inputs et un verrou d'effets PAR kart local. */
  readonly reconcilers: Reconciler[] = [];
  private readonly history: KartInput[][] = [];
  private readonly latch: EffectLatch[] = [];
  private readonly power: PowerSync[] = [];
  private readonly pendingTrick: boolean[] = [];
  private readonly predicted: boolean[] = [];
  private readonly inputBuf = new ArrayBuffer(64);
  private readonly origin: THREE.Vector3;
  private readonly inject: (e: GameEvent) => void;
  private readonly hazards: HazardView;
  private steps = 0;
  private tick = 0;
  private lastSnapTick = -1;
  private lastCountdownShown = 99;
  private haveSnapshot = false;
  /** Input du slot `s` au tick `tick − i` (sans allocation par tick). */
  private readonly histAt = (s: number, i: number): KartInput | null => (i < this.tick ? this.history[s][(this.tick - i) % HISTORY] : null);
  /** L'hôte a signalé la fin (résultats définitifs reçus). */
  resultsReceived = false;
  /** Rangs définitifs reçus avec les résultats : un instantané parti avant eux ne les change plus. */
  private finalRanks = false;

  constructor(
    private readonly race: RaceManager,
    /** Id(s) global(aux) du (des) joueur(s) local(aux) : un nombre (1 joueur) ou [J1, J2]. */
    mine: number | readonly number[],
    private readonly link: NetLink,
    private readonly startAtLocal: number,
  ) {
    this.freeze = new FreezeClock(() => link.now());
    const ids = typeof mine === 'number' ? [mine] : mine.slice(0, NET_LOCAL_PLAYERS_MAX);
    this.mine = ids;
    this.localCount = Math.max(1, ids.length);
    const perm = localPermutation(ids, race.racers.length);
    this.toLocal = perm.toLocal;
    this.toGlobal = perm.toGlobal;
    this.origin = trackOrigin(race);
    this.snap = createSnapshot(race.racers.length);
    for (let i = 0; i < race.racers.length; i++) {
      this.buffers.push(new PoseBlend());
      this.latest.push(this.snap.karts[i]);
    }
    for (let s = 0; s < this.localCount; s++) {
      const h: KartInput[] = [];
      for (let i = 0; i < HISTORY; i++) h.push(neutralInput());
      this.history.push(h);
      this.reconcilers.push(new Reconciler());
      this.latch.push({ spinout: 0, slip: 0, boost: 0, slow: 0, cutUntil: -1 });
      this.power.push({ press: false, rocketAt: -1, starAt: -1, rocketEnd: -1, hostRocket: false, hostStar: false });
      this.pendingTrick.push(false);
      this.predicted.push(true);
    }
    // Les événements locaux (ItemSystem/pièces du client) sont muets : seuls ceux de l'hôte comptent.
    this.inject = race.ctx.emit;
    race.ctx.emit = () => {};
    race.ctx.raceTime = -COUNTDOWN_LIGHTS * COUNTDOWN_STEP;
    race.ctx.phase = 'countdown';
    this.hazards = new HazardView();
    race.ctx.scene.add(this.hazards.mesh);
  }

  /** Id global du joueur local J1 (compatibilité). */
  get me(): number {
    return this.mine[0];
  }

  /**
   * Course prise en route (page rechargée) : `time` = temps de course de l'hôte, `finishes` = temps des arrivés (0 = roule).
   * Un stagiaire conduit mes karts jusqu'à ce que l'hôte me les rende : interpolés d'ici là.
   */
  joinAt(time: number, finishes: readonly number[]): void {
    const race = this.race;
    race.ctx.raceTime = time;
    if (time >= 0) race.ctx.phase = 'racing';
    for (const g of this.mine) this.latest[g].flags |= F_BOT;
    for (let g = 0; g < finishes.length && g < race.racers.length; g++) {
      if (!(finishes[g] > 0)) continue;
      const r = race.racers[this.toLocal[g]];
      r.finished = true;
      r.finishTime = finishes[g];
    }
  }

  /** Pose initiale (globale) envoyée par l'hôte. */
  applyPoses(poses: number[][]): void {
    const v = new THREE.Vector3();
    for (let g = 0; g < poses.length && g < this.race.karts.length; g++) {
      const p = poses[g];
      v.set(p[0], p[1], p[2]);
      this.race.karts[this.toLocal[g]].reset(v, p[3]);
    }
  }

  step(dt: number, localInput: KartInput, localInput2: KartInput | null = null): void {
    const race = this.race;
    const ctx = race.ctx;
    if (this.link.now() < this.startAtLocal || this.freeze.frozen) return;
    this.debug.started = true;
    const L = this.localCount;
    const tickStart = this.steps % NET_TICK_STEPS === 0;
    this.steps++;
    // La figure est un front consommé par Game après un pas : reportée au tick suivant si elle tombe en milieu de tick.
    if (!tickStart) {
      if (localInput.trick) this.pendingTrick[0] = true;
      if (L > 1 && localInput2?.trick) this.pendingTrick[1] = true;
    } else {
      this.tick++;
      this.debug.tick = this.tick;
      for (let s = 0; s < L; s++) {
        const h = this.history[s][this.tick % HISTORY];
        copyKartInput(h, s === 0 ? localInput : (localInput2 ?? NEUTRAL));
        if (this.pendingTrick[s]) h.trick = true;
        this.pendingTrick[s] = false;
      }
      const len = encodeInputs(this.inputBuf, this.tick, this.mine, L, this.histAt);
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

    // Prédiction des karts locaux (sauf arrivés : l'autopilote de l'hôte les conduit → interpolés comme les autres).
    for (let s = 0; s < L; s++) {
      const r = race.racers[s];
      // Les 2 pas d'un tick utilisent l'input envoyé pour ce tick (comme l'hôte) : prédiction cohérente.
      const tickInput = this.history[s][this.tick % HISTORY];
      copyKartInput(r.input, tickInput);
      // Arrivé, ou remplacé par un bot (inactivité) : c'est l'hôte qui conduit.
      const pred = !r.finished && (this.latest[this.mine[s]].flags & F_BOT) === 0;
      this.predicted[s] = pred;
      if (!pred) continue;
      const k = race.karts[s];
      k.step(dt, racing ? tickInput : NEUTRAL);
      this.reconcilers[s].step(dt, _corr);
      k.position.x += _corr.x;
      k.position.y += _corr.y;
      k.position.z += _corr.z;
      k.yaw += _corr.yaw;
    }

    // Autres karts : interpolation au temps hôte moins un retard adapté à la gigue.
    const direct = this.clock.advance(dt);
    const smooth = this.jitter.advance(dt);
    const ht = this.relayed ? smooth : direct;
    for (let i = 0; i < race.karts.length; i++) if (!(i < L && this.predicted[i])) this.applyPuppet(i, ht, dt);

    race.track.stepObstacles?.(ctx.raceTime);
    resolveKartCollisions(race.karts);
    resolveObstacleCollisions(race.karts, race.track.movingObstacles);

    // Boîtes / pièces : visuels locaux (les vrais effets viennent de l'hôte). Aucun usage d'objet local.
    for (let s = 0; s < L; s++) {
      const inp = race.racers[s].input;
      copyKartInput(_clientNoUse[s], inp);
      inp.useItem = false;
      inp.useSignature = false;
    }
    race.items.update(dt, ctx);
    if (racing) race.coins.update(dt, race.karts, ctx);
    for (let s = 0; s < L; s++) {
      copyKartInput(race.racers[s].input, _clientNoUse[s]);
      this.predictPower(s, this.history[s][this.tick % HISTORY].useItem && ctx.phase === 'racing');
    }
    this.applyRacerState();
    // Sens inverse : calculé localement pour les karts prédits (alerte par vue).
    if (ctx.phase === 'racing') for (let s = 0; s < L; s++) race.stepWrongWay(s, dt);

    if (this.steps % NET_TICK_STEPS === 0)
      for (let s = 0; s < L; s++) {
        if (!this.predicted[s]) continue;
        const k = race.karts[s];
        this.reconcilers[s].record(this.tick, k.position.x, k.position.y, k.position.z, k.yaw);
      }
  }

  /** Appui sur « objet » avec une fusée ou une étoile en main : elle part tout de suite ici aussi (même tick que chez l'hôte). */
  private predictPower(s: number, press: boolean): void {
    const w = this.power[s];
    const k = this.race.karts[s];
    if (k.rocketTime > 0) w.rocketEnd = -1;
    else if (w.rocketEnd < 0) w.rocketEnd = this.tick;
    const front = press && !w.press;
    w.press = press;
    if (!front || !this.predicted[s] || k.disabled || truced(this.race.track, s)) return;
    const item = this.race.racers[s].item;
    if (item === 'fusee' && k.rocketTime <= 0 && k.startRocket()) w.rocketAt = this.tick;
    else if (item === 'etoile' && k.starTime <= 0) {
      k.startStar(ETOILE_TIME);
      w.starAt = this.tick;
    }
  }

  /** Fusée et étoile d'un kart local : l'hôte décide ; son état (daté de l'accusé `ack`) confirme, lance ou arrête. */
  private syncPower(l: number, flags: number): void {
    const w = this.power[l];
    const k = this.race.karts[l];
    const ack = this.snap.ack;
    const late = Math.max(0, (this.tick - ack) * TICK_DT);
    if ((flags & F_ROCKET) !== 0) {
      w.rocketAt = -1;
      if (k.rocketTime <= 0) {
        // Départ non prédit (fusée armée en vol) ; ou finie trop tôt ici : elle reprend jusqu'au prochain endroit sûr.
        if (!w.hostRocket) k.startRocket(late);
        else if (ack > w.rocketEnd + POWER_CONFIRM_TICKS) k.startRocket(FUSEE_TIME);
      }
    } else if (k.rocketTime > 0 && (w.rocketAt < 0 || ack > w.rocketAt + POWER_CONFIRM_TICKS)) {
      w.rocketAt = -1;
      k.stopRocket();
    }
    w.hostRocket = (flags & F_ROCKET) !== 0;
    if ((flags & F_STAR) !== 0) {
      w.starAt = -1;
      if (k.starTime <= 0 && !w.hostStar) k.startStar(Math.max(0.2, ETOILE_TIME - late));
    } else if (k.starTime > 0 && (w.starAt < 0 || ack > w.starAt + POWER_CONFIRM_TICKS)) {
      w.starAt = -1;
      k.starTime = 0;
    }
    w.hostStar = (flags & F_STAR) !== 0;
  }

  private applyPuppet(local: number, t: number, dt: number): void {
    const g = this.toGlobal[local];
    const buf = this.buffers[g];
    const k = this.race.karts[local];
    if (!buf.sample(t, dt, _pose, this.relayed ? NET_RELAY_EXTRAPOLATE_MAX : undefined)) return;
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
    k.syncGlide((f & F_GLIDE_FLIGHT) !== 0, (f & F_GLIDE) !== 0, (f & F_GLIDE_SPENT) !== 0, s.glideTime, s.glidePitch, s.glideRamp);
    k.syncRocket((f & F_ROCKET) !== 0);
    k.starTime = (f & F_STAR) !== 0 ? 2 : 0;
    k.boostTime = s.boost;
    k.boostMult = s.boostMult;
    if (s.spinout > 0 && k.spinoutTime <= 0) k.spinoutDuration = s.spinout;
    k.spinoutTime = s.spinout;
    k.slipTime = s.slip;
    k.slowTime = s.slow;
    k.slowMult = s.slowMult;
    k.stepRemoteVisual(dt);
  }

  /** Tous les joueurs locaux sont arrivés ? */
  private localsFinished(): boolean {
    for (let s = 0; s < this.localCount; s++) if (!this.race.racers[s].finished) return false;
    return true;
  }

  waiting(): number {
    let n = 0;
    for (let l = 0; l < this.race.humanIds.length; l++) if (!this.race.racers[l].finished && (this.latest[this.toGlobal[l]].flags & F_BOT) === 0) n++;
    return n;
  }

  /** Arrivée du dernier joueur local : le tableau final peut s'ouvrir (il attend J1 ET J2, comme hors ligne). */
  private updateLocalFinish(): void {
    const race = this.race;
    if (race.playerFinishTime >= 0 || !this.localsFinished()) return;
    let t = 0;
    for (let s = 0; s < this.localCount; s++) t = Math.max(t, race.racers[s].finishTime);
    race.playerFinishTime = t > 0 ? t : race.raceTime;
  }

  /** État de course (tours, rangs, objets, pièces…) recopié depuis le dernier snapshot. */
  private applyRacerState(): void {
    if (!this.haveSnapshot) return;
    const race = this.race;
    for (let g = 0; g < this.snap.kartCount && g < race.racers.length; g++) {
      const s = this.latest[g];
      const r = race.racers[this.toLocal[g]];
      r.lap = s.lap;
      r.nextCheckpoint = s.nextCheckpoint;
      if (!this.finalRanks) r.rank = s.rank;
      r.item = s.roulette ? null : s.item;
      r.rouletteTime = s.roulette ? Math.max(r.rouletteTime, 0.5) : 0;
      r.signatureCharge = s.sigCharge;
      r.progress = s.progress;
      r.coins = s.coins;
      r.shieldTime = (s.flags & F_SHIELD) !== 0 ? Math.max(r.shieldTime, 0.2) : 0;
      r.signatureActiveTime = (s.flags & F_SIG_ACTIVE) !== 0 ? Math.max(r.signatureActiveTime, 0.2) : 0;
      race.items.syncTruce?.(this.toLocal[g], s.truce);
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
    this.updateLocalFinish();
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
    this.clock.onSnapshot(t);
    this.jitter.onSnapshot(t);
    this.relayed = (this.link.relayGap?.(null) ?? 0) > 0;
    // Plus la gigue est forte, plus les corrections du kart du joueur sont étalées.
    const rough = Math.min(1, Math.max(0, (this.clock.delay - NET_INTERP_MIN) / (NET_INTERP_MAX - NET_INTERP_MIN)) * 2);
    for (const r of this.reconcilers) {
      r.smoothTime = this.relayed ? NET_RELAY_SMOOTH_TIME : NET_SMOOTH_TIME + (NET_SMOOTH_TIME_JITTER - NET_SMOOTH_TIME) * rough;
      r.snapDist = this.relayed ? NET_RELAY_SNAP_DIST : NET_SNAP_DIST + (NET_SNAP_DIST_JITTER - NET_SNAP_DIST) * rough;
    }
    this.debug.jitter = this.clock.jitter;
    this.debug.hostTick = s.tick;
    this.debug.interpDelay = this.relayed ? this.jitter.delay : this.clock.delay;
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
    let errMax = 0;
    for (let l = 0; l < this.localCount; l++) errMax = Math.max(errMax, this.reconcileLocal(l));
    this.debug.reconcileError = errMax;
    let c = 0;
    let n = 0;
    for (const r of this.reconcilers) {
      c += r.corrections;
      n += r.snaps;
    }
    this.debug.corrections = c;
    this.debug.snaps = n;
  }

  /** Réconcilie le kart local `l` (ack par pair, commun aux karts du poste). Renvoie l'écart mesuré (m). */
  private reconcileLocal(l: number): number {
    const s = this.snap.karts[this.mine[l]];
    if (!s) return 0;
    const k = this.race.karts[l];
    const rec = this.reconcilers[l];
    const res = rec.onAuthoritative(this.snap.ack, s.x, s.y, s.z, s.yaw, _corr);
    if (res === 'snap') {
      k.position.x += _corr.x;
      k.position.y += _corr.y;
      k.position.z += _corr.z;
      k.prevPosition.copy(k.position);
      k.yaw += _corr.yaw;
      k.prevYaw = k.yaw;
      k.velocity.set(s.vx, 0, s.vz);
      k.verticalVel = s.vy;
      // Vol plané : même phase que l'hôte (le temps de vol suit la position recalée).
      const flight = (s.flags & F_GLIDE_FLIGHT) !== 0;
      if (flight || k.glideFlight) {
        k.syncGlide(flight, (s.flags & F_GLIDE) !== 0, (s.flags & F_GLIDE_SPENT) !== 0, s.glideTime, s.glidePitch, s.glideRamp);
        k.grounded = (s.flags & F_AIR) === 0;
      }
    }
    if (this.predicted[l]) this.syncPower(l, s.flags);
    // Effets subis (objets de l'hôte) : adoptés sur front montant de la minuterie de l'hôte.
    const L = this.latch[l];
    if (s.spinout > L.spinout + 0.05 && k.spinoutTime < s.spinout - 0.1) k.applySpinout(s.spinout / Math.max(0.01, k.effectMult), 1);
    if (s.slip > L.slip + 0.05 && k.slipTime < s.slip - 0.1) k.applySlip(s.slip / Math.max(0.01, k.effectMult), 1);
    if (s.slow > L.slow + 0.05 && k.slowTime < s.slow - 0.1) k.applySlow(s.slow / Math.max(0.01, k.effectMult), s.slowMult);
    // Juste après une coupure, un instantané parti avant elle annonce encore l'ancien boost.
    const cut = this.tick < L.cutUntil;
    if (!cut && s.boost > L.boost + 0.05 && k.boostTime < s.boost - 0.1) k.applyBoost(s.boost, s.boostMult);
    // Vol plané : l'hôte a refermé ce parachute sans choc reçu ici (paquet perdu, durée max) → on le referme aussi.
    if (res !== 'snap' && k.gliding && (s.flags & F_GLIDE_SPENT) !== 0 && s.glideRamp === k.glideRamp && s.glideTime < k.glideTime - NET_GLIDE_TIME_QUANT) {
      k.syncGlide(true, false, true, k.glideTime, 0, k.glideRamp);
    }
    L.spinout = s.spinout;
    L.slip = s.slip;
    L.slow = s.slow;
    L.boost = cut ? Math.min(L.boost, s.boost) : s.boost;
    return res === 'unknown' ? 0 : rec.lastError;
  }

  /** Message JSON de course reçu de l'hôte. */
  onJson(msg: { t?: unknown; e?: unknown; time?: unknown; list?: unknown }): void {
    const n = this.toLocal.length;
    if (msg.t === 'ev' && msg.e && typeof msg.e === 'object') {
      const e = { ...(msg.e as GameEvent) };
      if (typeof e.racerId !== 'number' || !(e.racerId >= 0 && e.racerId < n)) return;
      e.racerId = this.toLocal[e.racerId];
      if (typeof e.targetId === 'number' && e.targetId >= 0 && e.targetId < n) e.targetId = this.toLocal[e.targetId];
      const r = this.race.racers[e.racerId];
      if (!r) return;
      const local = e.racerId < this.localCount;
      if (e.type === 'finish') {
        if (typeof msg.time === 'number') r.finishTime = msg.time;
        r.finished = true;
        e.label = local ? 'ARRIVÉE !' : undefined;
        this.updateLocalFinish();
      }
      if (e.type === 'boost' && !local) e.label = undefined;
      if (e.fx && e.type === 'signature') {
        // Entités du pouvoir (flaques, livre, avion…) : rejouées ici, au même endroit et au même âge que chez l'hôte.
        if (Array.isArray(e.fx)) for (const s of e.fx) if (s && typeof s.t === 'number') s.t = this.toLocal[s.t] ?? -1;
        this.race.items.applyRemote?.(e, typeof msg.time === 'number' ? this.race.ctx.raceTime - msg.time : 0);
      }
      // Contact décidé par l'hôte : un objet à usage unique (fauteuil) disparaît ici aussi.
      if (e.type === 'hit' && e.effect?.kind === 'boostCut' && e.targetId !== undefined && e.targetId < this.localCount) {
        this.latch[e.targetId].cutUntil = this.tick + Math.ceil(NET_BOOST_CUT_GRACE / TICK_DT);
      }
      if (e.type === 'hit' || e.type === 'shieldBlock') this.race.items.applyRemote?.(e, 0);
      this.inject(e);
    } else if (msg.t === 'results' && Array.isArray(msg.list)) {
      const list = msg.list as { id: number; time: number; est?: boolean; rank?: number }[];
      // Le score des Coalitions se lit sur les rangs : ceux des résultats font foi, tout de suite.
      this.finalRanks = new Set(list.filter((x) => x.id >= 0 && x.id < n && x.rank !== undefined && x.rank >= 1 && x.rank <= n).map((x) => x.rank)).size === n;
      for (const it of list) {
        if (!(it.id >= 0 && it.id < n)) continue;
        const r = this.race.racers[this.toLocal[it.id]];
        if (!r) continue;
        r.finished = true;
        r.finishTime = it.time;
        if (it.est) this.race.markEstimated(r.id);
        if (this.finalRanks && it.rank !== undefined) {
          r.rank = it.rank;
          this.race.order[it.rank - 1] = r.id;
        }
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

