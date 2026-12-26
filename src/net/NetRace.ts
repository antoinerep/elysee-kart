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
import { suitcaseCode, suitcaseSure, truced } from '../items/hazards';
import * as THREE from 'three';
import type { BotBrain, GameEvent, KartInput } from '../core/types';
import type { RaceManager } from '../core/RaceManager';
import { isTeam, otherTeam } from '../core/teams';
import type { BotBrainFactory } from '../core/fallbacks';
import { resolveKartCollisions, resolveObstacleCollisions, type CollidableKart } from '../physics/collisions';
import { resolveStorm } from '../physics/storm';
import {
  COUNTDOWN_LIGHTS,
  COUNTDOWN_STEP,
  NET_BLEND_MAX,
  NET_BOOST_CUT_GRACE,
  NET_GLIDE_DIST,
  NET_HEIR_MARGIN,
  NET_HEIR_SPEED,
  NET_BUMP_MOVE_MAX,
  NET_DIVERGE_TIME,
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
  NET_SNAP_DIST,
  NET_SNAP_DIST_JITTER,
  NET_SNAPSHOT_HZ,
  NET_SNAPSHOT_HZ_LOW,
  NET_TICK_STEPS,
  RESULTS_DELAY,
  NET_RELAY_EXTRAPOLATE_MAX,
  NET_RELAY_INPUT_HOLD,
  NET_RELAY_INPUT_QUEUE,
  FIXED_DT,
  NET_CORRECT_TIME,
  NET_CORRECT_VEL_TIME,
  NET_INPUT_RESYNC,
  NET_LEAD_MAX,
  NET_LEAD_OUTLIERS,
  NET_LEAD_RATE,
  NET_LEAD_SLACK,
  NET_LEAD_TARGET,
  NET_LEAD_WINDOW,
  NET_STALL_AHEAD,
  NET_NEAR_AHEAD,
  NET_NEAR_FAR,
  NET_NEAR_FULL,
  NET_NEAR_TIME,
  NET_RELAY_LEAD_MAX,
  NET_RELAY_SILENT_COAST,
  NET_SILENT_COAST,
  NET_RELAY_QUEUE_EASE,
  KART_BUMP_MIN_SPEED,
  KART_COLLISION_RADIUS,
  START_BOOST_DURATION,
  START_BOOST_MULT,
  START_BOOST_WINDOW_MAX,
  START_BOOST_WINDOW_MIN,
  START_STALL_BEFORE,
  START_STALL_TIME,
  SLIPSTREAM_TRACK_RATIO,
  SLIPSTREAM_TRACK_SLACK,
  NET_PAUSE_INPUT_QUEUE,
} from '../physics/tuning';
import { judgeStart } from '../core/startBoost';
import { getHazards } from '../items/hazards';
import { COUP_EDGE_MARGIN, COUP_PROTECT_TIME, ETOILE_TIME, FUSEE_TIME, REMOTE_BARRIER_TAIL, SIG_DOUANE_LIFE } from '../items/itemTuning';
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
import { Reconciler, createCorrection, type Correction, type ReconcileResult } from './reconcile';
import { sprayKart, TOLL_WET } from '../coins/Toll';
import { DOUANE, HazardView } from './HazardView';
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
  /** Vitesse de simulation demandée (1 = temps réel) : l'invité ajuste son avance sur l'hôte. */
  readonly rate: number;
  /** Avant les pas d'une image : décor et obstacles mobiles, à l'heure de la course. */
  moveTrack(): void;
}

/**
 * Obstacles mobiles et ponts des villes (`TrackData.update`) : réglés sur le temps de course, commun aux postes. Sur l'horloge
 * de chaque page, l'hôte heurtait des voitures que l'invité voyait ailleurs, et un pont levé ici était baissé là.
 */
class TrackClock {
  private last = 0;
  sync(race: RaceManager): void {
    const t = Math.max(0, race.ctx.raceTime + COUNTDOWN_LIGHTS * COUNTDOWN_STEP);
    race.track.update?.(Math.min(1, Math.max(0, t - this.last)), t);
    this.last = t;
  }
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
  /** Hôte : ticks simulés sans l'entrée d'un invité (devinée), et recalages sur un invité qui a perdu du temps. */
  inputsMissing?: number;
  inputResyncs?: number;
  /** Hôte : entrées sautées pour rattraper une file trop longue. */
  inputsDropped?: number;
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
  s.suitcase = suitcaseCode(race.track, i);
  s.suitcaseSure = suitcaseSure(race.track, i);
  s.cageTime = k.cageTime;
  s.cageTotal = k.cageTotal;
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

/** Histogramme de la réserve d'entrées : de −LEAD_BASE à LEAD_BINS − LEAD_BASE − 1 ticks. */
const LEAD_BASE = 32;
const LEAD_BINS = 96;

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
  /** Aucune correspondance de ticks encore établie : la lecture attend quelques entrées d'avance. */
  filling: boolean;
  /** Appuis (figure, objet, pouvoir) arrivés après leur tick : joués au suivant. */
  late: KartInput;
  /** Durée pendant laquelle tout arrive trop tard (s), et tick le plus récent au dernier contrôle. */
  behind: number;
  seenTick: number;
  /** Réserve d'entrées, tick par tick, sur la seconde en cours : histogramme décalé de LEAD_BASE. */
  readonly lead: Uint16Array;
  leadTicks: number;
  leadSum: number;
  bot: BotBrain | null;
  /** Plus petite longueur de la file depuis `spareFor` s : ce qui reste toujours en attente n'est que de la latence. */
  spare: number;
  spareFor: number;
  /** Course reprise d'un hôte parti : la première file est lue en entier, chaque tick a déjà été joué chez l'invité. */
  keepAll: boolean;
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
  /** Dernier tick reçu par relais. */
  relayTick: number;
}

/** Retour d'un poste : il reconduit, un stagiaire garde son kart (`late`), il est déjà arrivé (`done`), ou rien à reprendre. */
export type ResumeResult = 'back' | 'late' | 'done' | 'none';
/** Page rechargée : son kart l'attend (`race`), un stagiaire le garde, sa course est finie, ou rien à reprendre. */
export type ClaimResult = 'race' | 'late' | 'done' | 'none';

/** Course d'un invité qui devient hôte : ses numéros restent les siens, ceux du fil restent ceux du départ. */
export interface HandOver {
  toLocal: readonly number[];
  toGlobal: readonly number[];
  localCount: number;
  /** Heure prévue du départ (déjà passée, sauf si l'hôte est parti avant les feux). */
  startAt: number;
  /** Par poste : dernier tick déjà joué chez lui, donc déjà compris dans la place de son kart. */
  ticks?: ReadonlyMap<string, number>;
}

export class HostRaceDriver implements NetRaceDriver {
  readonly role = 'host' as const;
  readonly rate = 1;
  private readonly trackClock = new TrackClock();
  moveTrack(): void {
    this.trackClock.sync(this.race);
  }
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
  /** Numéros communs (sur le fil) ↔ ceux de la course de ce poste : identiques, sauf chez un invité devenu hôte. */
  readonly toLocal: readonly number[];
  readonly toGlobal: readonly number[];

  constructor(
    private readonly race: RaceManager,
    slots: NetSlot[],
    private readonly link: NetLink,
    private readonly startAtLocal: number,
    private readonly makeBrain: BotBrainFactory | undefined,
    /** Course reprise en route (`ClientRaceDriver.handOver`) : `slots` suit alors les numéros de CE poste. */
    over: HandOver | null = null,
  ) {
    this.freeze = new FreezeClock(() => link.now());
    this.toLocal = over?.toLocal ?? race.racers.map((_, i) => i);
    this.toGlobal = over?.toGlobal ?? this.toLocal;
    this.origin = trackOrigin(race);
    this.snap = createSnapshot(race.racers.length);
    let local = 1;
    for (let h = 1; h < race.humanIds.length; h++) {
      const s = slots[h];
      this.others.push(null);
      if (!s?.peerId) {
        // Joueur local de l'hôte (J2) : ids contigus après 0.
        if (h === local && local < (over?.localCount ?? NET_LOCAL_PLAYERS_MAX)) local++;
        continue;
      }
      const pool: KartInput[] = [];
      for (let i = 0; i < NET_INPUT_QUEUE_MAX * 4; i++) pool.push(neutralInput());
      const rh: RemoteHuman = { id: h, peerId: s.peerId, queue: [], queueTicks: [], pool, lastQueuedTick: -1, ack: 0, current: neutralInput(), hold: 0, filling: true, keepAll: false, late: neutralInput(), behind: 0, seenTick: -1, lead: new Uint16Array(LEAD_BINS), leadTicks: 0, leadSum: 0, spare: Infinity, spareFor: 0, bot: null, idle: false };
      this.remotes.push(rh);
      let peer = this.peers.find((p) => p.peerId === s.peerId);
      if (!peer) this.peers.push((peer = { peerId: s.peerId, left: false, leftAt: 0, quit: false, karts: [], strain: 0, slow: false, relayTick: -Infinity }));
      peer.karts.push(rh);
      rh.keepAll = over !== null;
      rh.lastQueuedTick = over?.ticks?.get(s.peerId) ?? -1;
    }
    this.localCount = local;
    if (!over) return;
    // Un bot conduisait déjà ce kart (joueur parti ou inactif) : il continue.
    for (const rh of this.remotes) if (!race.isRacing(rh.id) && !race.racers[rh.id].finished) this.giveToBot(rh, true);
    for (let h = 0; h < local; h++) if (!race.isRacing(h) && !race.racers[h].finished) race.setAutopilot(h, true);
    let done = race.playerFinishTime < 0;
    for (let h = 0; h < local; h++) if (race.isRacing(h)) done = false;
    if (done) {
      // Le tableau provisoire était déjà ouvert ici : il le reste.
      this.localDoneTime = RESULTS_DELAY;
      race.provisional = true;
    }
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
    // Revenu du relais au direct, il a encore une longue avance : il la rend peu à peu.
    if (this.relayGap(peerId) > 0) peer.relayTick = this.tick;
    const queueMax = this.freeze.frozen ? NET_PAUSE_INPUT_QUEUE : this.tick - peer.relayTick < NET_RELAY_QUEUE_EASE * TICK_HZ ? NET_RELAY_INPUT_QUEUE : NET_INPUT_QUEUE_MAX;
    for (let s = 0; s < d.slots; s++) {
      let rh: RemoteHuman | null = null;
      for (const k of peer.karts) if (this.toGlobal[k.id] === d.kartIds[s]) rh = k;
      if (!rh) return false;
      if (rh.bot) continue;
      const row = d.inputs[s];
      for (let i = d.count - 1; i >= 0; i--) {
        const t = d.tick - i;
        if (t <= rh.lastQueuedTick) continue;
        if (!rh.filling && t <= rh.ack) {
          // Tick déjà simulé avec une entrée devinée : seuls les appuis comptent encore.
          keepPresses(rh.late, row[i]);
          rh.lastQueuedTick = t;
          continue;
        }
        const inp = rh.pool.pop() ?? neutralInput();
        copyKartInput(inp, row[i]);
        rh.queue.push(inp);
        rh.queueTicks.push(t);
        rh.lastQueuedTick = t;
      }
      // File trop longue (cet hôte a perdu du temps) → on saute les plus anciens, sans perdre un appui.
      while (rh.queue.length > queueMax) this.skipOldest(rh);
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
      rh.lastQueuedTick = rh.seenTick = -1;
      rh.ack = 0;
      rh.filling = true;
    }
    return 'race';
  }

  /** Un poste disparu est revenu : il reprend ses karts là où le stagiaire les a menés (NET_RESUME_MAX s au plus). */
  peerBack(peerId: string): ResumeResult {
    const peer = this.peerOf(peerId);
    if (!peer || peer.quit) return 'none';
    const inTime = this.inTime(peer);
    peer.left = false; // au pire, il regarde la fin de la course
    // Camps actuels : une Veste Retournée a pu servir pendant la coupure.
    if (this.race.teams) this.link.sendJson(peerId, { t: 'camps', list: this.toLocal.map((l) => this.race.racers[l].team) });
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
      rh.hold = rh.behind = 0;
      rh.filling = true;
      copyKartInput(rh.current, NEUTRAL);
      copyKartInput(rh.late, NEUTRAL);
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
      list: this.race.racers.map((r) => ({ id: this.toGlobal[r.id], time: r.finishTime, est: this.race.isEstimated(r.id), rank: r.rank, ...(r.team ? { team: r.team } : {}) })),
    });
  }

  /** Un bot finit la course de ce kart, que plus personne n'attend. Faux s'il est déjà arrivé ou déjà remplacé. */
  private replace(rh: RemoteHuman): boolean {
    if (rh.bot || this.race.racers[rh.id].finished) return false;
    this.giveToBot(rh);
    return true;
  }

  /** `idle` : le joueur est toujours là, mais son kart ne lui revient plus. */
  private giveToBot(rh: RemoteHuman, idle = false): void {
    rh.idle ||= idle;
    rh.bot = this.makeBrain?.({ difficulty: this.race.difficulty, lineOffset: 0, seed: 7 + rh.id * 31, skill: 0.7 }) ?? {
      update: (_dt, racer) => {
        racer.input.throttle = 1;
      },
    };
    this.others[rh.id - 1] = null;
    this.race.withdraw(rh.id);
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

  private skipOldest(rh: RemoteHuman): void {
    this.dropOldest(rh);
    if (this.race.phase === 'racing') this.debug.inputsDropped = (this.debug.inputsDropped ?? 0) + 1;
  }

  private dropOldest(rh: RemoteHuman): void {
    const old = rh.queue.shift();
    rh.ack = Math.max(rh.ack, rh.queueTicks.shift() ?? 0);
    if (!old) return;
    keepPresses(rh.late, old);
    rh.pool.push(old);
  }

  /**
   * Entrée de l'invité pour ce tick. Chaque tick de l'hôte correspond à UN tick de l'invité : une entrée en retard est
   * devinée (la dernière connue) et son tick compte comme simulé. Sinon le kart avancerait d'un tick de plus que chez
   * l'invité à chaque retard, puis d'un de moins à chaque rattrapage : autant de corrections visibles.
   */
  private nextInput(rh: RemoteHuman, gap: number): KartInput | undefined {
    if (rh.filling) {
      const want = NET_LEAD_TARGET + (gap > 0 ? Math.ceil(gap / 1000 / TICK_DT) : 0);
      if (rh.queue.length <= want) return undefined;
      if (!rh.keepAll) while (rh.queue.length > want + 1) this.dropOldest(rh);
      rh.keepAll = false;
      rh.ack = rh.queueTicks[0] - 1;
      rh.filling = false;
      this.restartLead(rh);
    }
    rh.ack++;
    let next: KartInput | undefined;
    if (rh.queueTicks[0] === rh.ack) {
      next = rh.queue.shift();
      rh.queueTicks.shift();
    } else if (this.race.phase === 'racing') this.debug.inputsMissing = (this.debug.inputsMissing ?? 0) + 1;
    this.watchLead(rh, gap);
    return next;
  }

  private restartLead(rh: RemoteHuman): void {
    rh.lead.fill(0);
    rh.leadTicks = rh.leadSum = 0;
    rh.behind = 0;
    rh.spare = Infinity;
    rh.spareFor = 0;
  }

  /** Réserve d'entrées de l'invité : mesurée ici, réglée chez lui (il simule à peine plus vite ou plus lentement). */
  private watchLead(rh: RemoteHuman, gap: number): void {
    const left = rh.lastQueuedTick - rh.ack;
    // Il envoie toujours, mais toujours trop tard : il a perdu du temps, le régler prendrait trop longtemps.
    rh.behind = left > 0 ? 0 : rh.behind + TICK_DT;
    const heard = rh.lastQueuedTick !== rh.seenTick;
    rh.seenTick = rh.lastQueuedTick;
    if (heard && rh.behind > Math.max(NET_INPUT_RESYNC, (2 * gap) / 1000)) {
      rh.filling = true;
      rh.behind = 0;
      this.debug.inputResyncs = (this.debug.inputResyncs ?? 0) + 1;
      return;
    }
    // Plus rien ne lui parvient : une coupure ne dit rien de l'avance à prendre (l'invité accélérerait pour rien).
    if (!heard && rh.behind > Math.max(NET_INPUT_RESYNC, (2 * gap) / 1000)) return;
    rh.lead[Math.min(LEAD_BINS - 1, Math.max(0, left + LEAD_BASE))]++;
    rh.leadSum += left;
    rh.spare = Math.min(rh.spare, left);
    if (++rh.leadTicks < NET_LEAD_WINDOW * TICK_HZ) return;
    let n = 0;
    let low = 0;
    while (low < LEAD_BINS - 1 && (n += rh.lead[low]) <= rh.leadTicks * NET_LEAD_OUTLIERS) low++;
    let shift = NET_LEAD_TARGET - (low - LEAD_BASE);
    // Des blocages plus longs que la réserve permise : mieux vaut deviner quelques entrées que retarder toutes les autres.
    shift = Math.min(shift, Math.max(0, Math.round((gap > 0 ? NET_RELAY_LEAD_MAX : NET_LEAD_MAX) - rh.leadSum / rh.leadTicks)));
    rh.lead.fill(0);
    rh.leadTicks = rh.leadSum = 0;
    if (this.race.phase === 'countdown') {
      // Karts à l'arrêt : la correspondance se règle sans rien déplacer.
      rh.ack -= shift;
      while (rh.queueTicks.length > 0 && rh.queueTicks[0] <= rh.ack) this.dropOldest(rh);
      return;
    }
    if (Math.abs(shift) > NET_LEAD_SLACK && rh === this.leaderOf(rh.peerId)) this.link.sendJson(rh.peerId, { t: 'lead', n: shift });
    this.trim(rh);
  }

  /** Un seul réglage par poste : ses karts partagent les mêmes paquets. */
  private leaderOf(peerId: string): RemoteHuman | null {
    for (const rh of this.remotes) if (rh.peerId === peerId && !rh.bot) return rh;
    return null;
  }

  /** Invité qui ne se règle pas (page plus ancienne) : une réserve durablement inutile est rendue tick par tick. */
  private trim(rh: RemoteHuman): void {
    rh.spareFor += NET_LEAD_WINDOW;
    if (rh.spareFor < NET_INPUT_TRIM_S) return;
    const extra = rh.spare > NET_INPUT_SPARE && rh.queue.length > 1;
    rh.spare = Infinity;
    rh.spareFor = 0;
    if (extra) this.skipOldest(rh);
  }

  private consumeTick(): void {
    for (const rh of this.remotes) {
      if (rh.bot) continue;
      const gap = this.relayGap(rh.peerId);
      const next = this.nextInput(rh, gap);
      if (next) {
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
      if (rh.late.trick || rh.late.useItem || rh.late.useSignature) {
        keepPresses(rh.current, rh.late);
        copyKartInput(rh.late, NEUTRAL);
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
    for (let g = 0; g < s.kartCount; g++) setKartSnap(s.karts[g], race, this.toLocal[g], this.isBot(this.toLocal[g]));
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
    out.owner = (this.toGlobal[owner] ?? owner) & 255;
    out.x = h.x;
    out.y = y;
    out.z = h.z;
  }

  /** Coup d'État : la progression de ce joueur vient de changer sans qu'il roule ; son absence se mesure à partir d'ici. */
  private restartIdle(id: number | undefined): void {
    const it = id === undefined ? undefined : this.idle[id];
    if (!it) return;
    it.best = this.race.racers[id!].progress;
    it.time = 0;
  }

  onRaceEvent(e: GameEvent): void {
    if (e.type === 'coup' && e.count === 1) {
      this.restartIdle(e.racerId);
      this.restartIdle(e.targetId);
    }
    if (e.type === 'countdown') return; // les clients jouent leurs propres feux (horloge synchronisée)
    const r = this.race.racers[e.racerId];
    // `finish` : temps d'arrivée exact (l'événement est drainé en fin de frame, quelques pas plus tard).
    const time = e.type === 'finish' && r ? r.finishTime : this.race.raceTime;
    this.link.sendJson(null, { t: 'ev', e: this.wire(e), time });
  }

  /** Événement avec les numéros communs. */
  private wire(e: GameEvent): GameEvent {
    const g = this.toGlobal;
    if (g === this.toLocal) return e;
    const out = { ...e, racerId: g[e.racerId] ?? e.racerId };
    if (e.targetId !== undefined) out.targetId = g[e.targetId] ?? e.targetId;
    if (Array.isArray(e.fx)) out.fx = e.fx.map((s) => (s && typeof s.t === 'number' ? { ...s, t: g[s.t] ?? s.t } : s));
    return out;
  }

  frame(): void {
    /* rien : l'hôte rend la course telle quelle */
  }

  dispose(): void {
    /* rien à libérer */
  }
}

const NEUTRAL: KartInput = neutralInput();

/**
 * Deux karts déjà l'un dans l'autre quand les chocs reprennent (fin d'un blocage du réseau, kart qui approche de son temps
 * présent) : ils se séparent en quelques pas, pas d'un bond.
 */
function limitMove(p: THREE.Vector3, x: number, z: number): void {
  const d = Math.hypot(p.x - x, p.z - z);
  if (d <= NET_BUMP_MOVE_MAX) return;
  p.x = x + ((p.x - x) * NET_BUMP_MOVE_MAX) / d;
  p.z = z + ((p.z - z) * NET_BUMP_MOVE_MAX) / d;
}

/** Reporte sur `out` les appuis de `src`, sans toucher au reste. */
function keepPresses(out: KartInput, src: KartInput): void {
  out.trick ||= src.trick;
  out.trickDir ??= src.trickDir;
  out.useItem ||= src.useItem;
  out.useSignature ||= src.useSignature;
}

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

const _corr: Correction = createCorrection();
const _pose: PoseSample = { t: 0, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0 };
const _pair: CollidableKart[] = [];
const _at = new THREE.Vector3();
const _far = new THREE.Vector3();
/** Durée (s) après un replacement ou un vol plané pendant laquelle un gros écart est encore corrigé d'un coup. */
const GLIDE_AFTER_RESET = 1;
/** Rythme auquel les autres karts changent de retard quand le chemin change (s par s). */
const PATH_SLEW = 0.2;
/** Rythme auquel varie l'avance des karts proches (s par s) : un peu plus que l'horloge d'affichage, qu'elle compense. */
const LEAD_SLEW = 0.3;
/** Part de temps présent à partir de laquelle un kart proche peut être heurté. */
const NEAR_ENOUGH = 0.9;
const _clientNoUse: KartInput[] = [neutralInput(), neutralInput()];
const HISTORY = 64;
/** Durée au plus déduite d'un effet subi (s) : un instantané très en retard ne l'efface pas. */
const LATE_MAX = 0.5;

export class ClientRaceDriver implements NetRaceDriver {
  readonly role = 'client' as const;
  /** Avance (ticks) encore à prendre (> 0) ou à rendre (< 0) sur l'hôte. */
  private leadShift = 0;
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
  private clock = new AdaptiveClock();
  /** Hôte joint par relais : horloge et retard d'interpolation adaptés à la gigue. */
  private jitter = new JitterClock();
  private relayed = false;
  /** Écart entre les deux horloges, et ce qu'il en reste à effacer après un changement de chemin (s). */
  private gapNow = 0;
  private shift = 0;
  /** Un réconciliateur, un historique d'inputs et un verrou d'effets PAR kart local. */
  readonly reconcilers: Reconciler[] = [];
  private readonly history: KartInput[][] = [];
  private readonly latch: EffectLatch[] = [];
  private readonly power: PowerSync[] = [];
  private readonly pendingTrick: boolean[] = [];
  private readonly predicted: boolean[] = [];
  private readonly throttleDown: boolean[] = [];
  private readonly shock: number[] = [];
  /** Par kart local : dernier tick où il était replacé sur la piste ou en vol plané, ici ou chez l'hôte. */
  private readonly reset: number[] = [];
  private readonly pressT: number[] = [];
  /** Un Coup d'État est annoncé : un très gros écart avec l'hôte est l'échange, pas un choc. */
  private coup = false;
  /** Temps de course calé sur les ticks acquittés : ici, un tick se joue au même temps de course que chez l'hôte. */
  private aligned = false;
  /** Temps hôte (s) auquel sera joué notre pas courant ; part de ce temps donnée à chaque kart selon sa distance. */
  private present = 0;
  /** Avance donnée aux karts proches sur l'horloge d'affichage (s) ; varie sans à-coup. */
  private lead = 0;
  private readonly near: number[] = [];
  private readonly inputBuf = new ArrayBuffer(64);
  private readonly origin: THREE.Vector3;
  private readonly inject: (e: GameEvent) => void;
  private readonly hazards: HazardView;
  /** Par numéro commun : temps de course jusqu'auquel la barrière de ce kart est dessinée par les objets, pas par son repère. */
  private readonly barrierUntil: number[] = [];
  /** Cette barrière est déjà passée dans un instantané : absente du suivant, elle a été balayée. */
  private readonly barrierSeen: boolean[] = [];
  private steps = 0;
  /** Pas auquel le dernier instantané est arrivé (-1 = aucun). */
  private heardAt = -1;
  /** Par kart local : pas depuis lequel l'écart avec l'hôte reste trop grand ou inconnu (-1 = tout va bien). */
  private readonly apart: number[] = [];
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
  /** Par numéro de ce poste : début du tour en cours et meilleur tour, d'après les événements de l'hôte. */
  private readonly laps: { start: number; best: number }[] = [];
  /** Heure du dernier instantané (ms). */
  private heardTime = 0;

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
      this.near.push(0);
      this.laps.push({ start: 0, best: Infinity });
      this.latest.push(this.snap.karts[i]);
    }
    for (let s = 0; s < this.localCount; s++) {
      const h: KartInput[] = [];
      for (let i = 0; i < HISTORY; i++) h.push(neutralInput());
      this.history.push(h);
      const rec = new Reconciler();
      rec.canGlide = () => this.canGlide(s);
      this.reconcilers.push(rec);
      this.reset.push(-Infinity);
      this.apart.push(-1);
      this.latch.push({ spinout: 0, slip: 0, boost: 0, slow: 0, cutUntil: -1 });
      this.power.push({ press: false, rocketAt: -1, starAt: -1, rocketEnd: -1, hostRocket: false, hostStar: false });
      this.pendingTrick.push(false);
      this.predicted.push(true);
      this.throttleDown.push(false);
      this.shock.push(0);
      this.pressT.push(-Infinity);
    }
    // Les événements locaux (ItemSystem/pièces du client) sont muets : seuls ceux de l'hôte comptent.
    this.inject = race.ctx.emit;
    race.ctx.emit = () => {};
    race.ctx.raceTime = -COUNTDOWN_LIGHTS * COUNTDOWN_STEP;
    race.ctx.phase = 'countdown';
    this.hazards = new HazardView();
    race.ctx.scene.add(this.hazards.mesh);
  }

  private readonly trackClock = new TrackClock();
  moveTrack(): void {
    this.trackClock.sync(this.race);
  }

  get rate(): number {
    return this.leadShift > 0 ? 1 + NET_LEAD_RATE : this.leadShift < 0 ? 1 - NET_LEAD_RATE : 1;
  }

  /** Plus aucun instantané depuis trop longtemps : liaison coupée ou page de l'hôte figée. */
  get silent(): boolean {
    return this.heardAt >= 0 && this.race.ctx.phase === 'racing' && (this.steps - this.heardAt) * FIXED_DT > (this.relayed ? NET_RELAY_SILENT_COAST : NET_SILENT_COAST);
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
    const rate = this.rate;
    // Temps réel écoulé pendant ce pas : les horloges d'affichage n'ont pas à suivre le réglage de l'avance.
    const real = dt / rate;
    if (rate !== 1) {
      const left = this.leadShift - (dt - real) / TICK_DT;
      this.leadShift = left * this.leadShift > 0 ? left : 0;
    }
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
    if (ctx.phase === 'countdown') this.watchThrottle(ctx.raceTime);
    if (ctx.phase === 'countdown') {
      const shown = Math.ceil(-ctx.raceTime);
      if (shown !== this.lastCountdownShown && shown >= 0) {
        this.lastCountdownShown = shown;
        this.inject({ type: 'countdown', racerId: 0, label: shown > 0 ? String(shown) : 'GO !' });
      }
      if (ctx.raceTime >= 0) this.go();
    }
    const racing = ctx.phase !== 'countdown';
    // Sans nouvelles, chacun roulerait de son côté : l'hôte, privé des commandes, laisse ce kart sans gaz ; ici aussi.
    const drive = racing && !this.silent;

    // Avant la prédiction, comme chez l'hôte : le vent d'un pas (`TrackData.storm`) est lu par le kart pendant ce pas.
    race.track.stepObstacles?.(ctx.raceTime);
    if (race.track.storm || race.track.bass) race.shareAssists();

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
      k.step(dt, drive ? tickInput : NEUTRAL);
      this.reconcilers[s].step(dt, _corr);
      k.position.x += _corr.x;
      k.position.y += _corr.y;
      k.position.z += _corr.z;
      k.yaw += _corr.yaw;
      k.velocity.x += _corr.vx;
      k.velocity.z += _corr.vz;
    }

    // Autres karts : interpolation au temps hôte moins un retard adapté à la gigue.
    const direct = this.clock.advance(real);
    const smooth = this.jitter.advance(real);
    // Le chemin a changé (relais ↔ direct) : les autres karts rejoignent leur nouveau retard sans bondir.
    this.shift -= Math.max(-real * PATH_SLEW, Math.min(real * PATH_SLEW, this.shift));
    const ht = (this.relayed ? smooth : direct) + this.shift;
    this.gapNow = smooth - direct;
    // Près de nous, ils sont montrés au tick que nous jouons (prolongés d'à peine plus que la latence) : l'hôte juge les
    // chocs à cet instant-là. Avec le retard habituel, un kart au contact paraîtrait des mètres derrière.
    this.present += dt;
    // (Par relais, il faudrait deviner trop loin : ils gardent leur retard.)
    // La borne chute d'un coup quand l'horloge oublie un blocage : sans rampe, tous les karts proches reculeraient de plusieurs mètres.
    const want = Math.max(0, Math.min(this.present - ht, (this.relayed ? this.jitter.delay : this.clock.delay) + NET_NEAR_AHEAD));
    const lead = (this.lead += Math.max(-real * LEAD_SLEW, Math.min(real * LEAD_SLEW, want - this.lead)));
    for (let i = 0; i < race.karts.length; i++) if (!(i < L && this.predicted[i])) this.applyPuppet(i, ht, lead * this.nearness(i, real), real);

    this.bumpKarts();
    resolveObstacleCollisions(race.karts, race.track.movingObstacles);
    if (racing && race.track.storm) resolveStorm(race.track, race.karts, this.stormGuard);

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
        this.reconcilers[s].record(this.tick, k.position.x, k.position.y, k.position.z, k.yaw, k.velocity.x, k.velocity.z);
      }
  }

  /** Choc avec un autre kart, décidé par l'hôte : il se lit dans l'écart de vitesse. Son et vibration comme un choc prédit. */
  private feelBump(l: number, dv: number): void {
    const k = this.race.karts[l];
    const was = this.shock[l];
    this.shock[l] = dv;
    if (dv < KART_BUMP_MIN_SPEED * 2 || was > dv / 2) return;
    for (let i = 0; i < this.race.karts.length; i++) {
      if (i === l || this.race.karts[i].position.distanceToSquared(k.position) > (KART_COLLISION_RADIUS * 3) ** 2) continue;
      k.bumpCount++;
      k.lastBumpSpeed = dv;
      return;
    }
  }

  /** Départ turbo : même règle que l'hôte, sur les mêmes ticks (sinon le kart partirait, puis serait tiré en avant ou en arrière). */
  private watchThrottle(t: number): void {
    for (let s = 0; s < this.localCount; s++) {
      const down = this.history[s][this.tick % HISTORY].throttle > 0.05;
      if (down && !this.throttleDown[s]) this.pressT[s] = t;
      this.throttleDown[s] = down;
    }
  }

  /** Tempête : seuls les karts prédits ici sont jugés ; l'hôte juge les autres. Un bouclier en cours arrête le jet, l'hôte le retire. */
  private readonly stormGuard = (i: number): boolean => i >= this.localCount || !this.predicted[i] || this.race.racers[i].shieldTime > 0;

  private go(): void {
    this.race.ctx.phase = 'racing';
    if (!this.aligned) return;
    for (let s = 0; s < this.localCount; s++) {
      this.race.startOutcomes[s] = judgeStart(this.throttleDown[s], this.pressT[s]); // message du HUD
      if (!this.throttleDown[s] || !this.predicted[s]) continue;
      if (this.pressT[s] >= START_BOOST_WINDOW_MIN && this.pressT[s] <= START_BOOST_WINDOW_MAX) this.race.karts[s].applyBoost(START_BOOST_DURATION, START_BOOST_MULT);
      else if (this.pressT[s] < START_STALL_BEFORE) this.race.karts[s].applyStall(START_STALL_TIME);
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
    if (!front || !this.predicted[s] || k.disabled || k.cageTime > 0 || truced(this.race.track, s)) return;
    const item = this.race.racers[s].item;
    if (item === 'fusee' && k.rocketTime <= 0 && k.startRocket()) w.rocketAt = this.tick;
    else if (item === 'etoile' && k.starTime <= 0) {
      k.startStar(ETOILE_TIME);
      w.starAt = this.tick;
    } else if (item === 'valise') this.race.items.predictSuitcase?.(s);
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

  /**
   * Chocs prédits, seulement contre un kart montré à l'instant présent : heurter un kart affiché en retard inventerait des
   * chocs que l'hôte n'a pas vus. Le kart d'en face est poussé lui aussi, en attendant que l'hôte le confirme.
   */
  private bumpKarts(): void {
    const karts = this.race.karts;
    // Pendant un blocage du réseau, la place des autres est devinée depuis trop longtemps.
    const blind = this.relayed || this.present - this.snap.tick * TICK_DT > NET_NEAR_AHEAD;
    for (let i = 0; i < karts.length; i++) {
      if (i < this.localCount && this.predicted[i]) continue;
      if (this.aligned && (blind || this.near[i] < NEAR_ENOUGH)) continue;
      const p = karts[i].position;
      const v = karts[i].velocity;
      const { x, z } = p;
      const vx = v.x;
      const vz = v.z;
      _pair[1] = karts[i];
      for (let s = 0; s < this.localCount; s++) {
        if (!this.predicted[s]) continue;
        _pair[0] = karts[s];
        const q = karts[s].position;
        const qx = q.x;
        const qz = q.z;
        if (resolveKartCollisions(_pair) > 0) limitMove(q, qx, qz);
      }
      limitMove(p, x, z);
      if (p.x !== x || p.z !== z) this.buffers[this.toGlobal[i]].kick(this.tick, p.x - x, p.z - z, v.x - vx, v.z - vz, karts[i].yaw);
    }
    if (this.localCount > 1 && this.predicted[0] && this.predicted[1]) {
      _pair[0] = karts[0];
      _pair[1] = karts[1];
      resolveKartCollisions(_pair);
    }
  }

  /** 0 = loin des karts de ce poste, 1 = au contact ; varie sans à-coup. */
  private nearness(i: number, dt: number): number {
    let d2 = Infinity;
    const p = this.race.karts[i].position;
    for (let s = 0; s < this.localCount; s++) if (this.predicted[s]) d2 = Math.min(d2, p.distanceToSquared(this.race.karts[s].position));
    const want = this.aligned && !this.relayed ? Math.min(1, Math.max(0, (NET_NEAR_FAR - Math.sqrt(d2)) / (NET_NEAR_FAR - NET_NEAR_FULL))) : 0;
    const step = dt / NET_NEAR_TIME;
    return (this.near[i] += Math.max(-step, Math.min(step, want - this.near[i])));
  }

  private applyPuppet(local: number, t: number, lead: number, dt: number): void {
    const g = this.toGlobal[local];
    const buf = this.buffers[g];
    const k = this.race.karts[local];
    if (!buf.sample(t + lead, dt, _pose, (this.relayed ? NET_RELAY_EXTRAPOLATE_MAX : NET_STALL_AHEAD) + lead)) return;
    k.prevPosition.copy(k.position);
    k.prevYaw = k.yaw;
    k.position.set(_pose.x, _pose.y, _pose.z);
    k.yaw = _pose.yaw;
    if (k.prevPosition.distanceToSquared(k.position) > NET_BLEND_MAX * NET_BLEND_MAX) {
      // Changé de place d'un coup : l'image ne le montre pas en chemin.
      k.prevPosition.copy(k.position);
      k.prevYaw = k.yaw;
      k.swapCount++;
    }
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
      const l = this.toLocal[g];
      if (l >= this.localCount || !this.predicted[l]) race.items.syncSuitcase?.(l, s.suitcase, s.suitcaseSure, s.cageTime, s.cageTotal, -1);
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

  /** Barrières « Douane ! » : posées par l'événement, retirées dès que l'instantané ne les annonce plus. */
  private syncBarriers(s: Snapshot): void {
    for (let g = 0; g < this.barrierUntil.length; g++) {
      if (!(s.raceTime < this.barrierUntil[g])) continue;
      let up = false;
      for (let i = 0; i < s.hazardCount && !up; i++) up = s.hazards[i].kind === DOUANE && s.hazards[i].owner === g;
      if (!up && this.barrierSeen[g]) this.race.items.dropBarrier?.(this.toLocal[g]);
      this.barrierSeen[g] = up;
    }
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
    this.heardAt = this.steps;
    this.heardTime = this.link.now();
    copySnapshot(s, tmp);
    this.haveSnapshot = true;
    this.debug.snapshotsReceived++;
    const t = s.tick * TICK_DT;
    this.clock.onSnapshot(t);
    this.jitter.onSnapshot(t);
    const relayed = (this.link.relayGap?.(null) ?? 0) > 0;
    if (relayed !== this.relayed && this.haveSnapshot) this.shift += relayed ? -this.gapNow : this.gapNow;
    this.relayed = relayed;
    // Plus la gigue est forte, plus un écart est rattrapé en douceur au lieu d'un saut.
    const rough = Math.min(1, Math.max(0, (this.clock.delay - NET_INTERP_MIN) / (NET_INTERP_MAX - NET_INTERP_MIN)) * 2);
    for (const r of this.reconcilers) {
      r.smoothTime = this.relayed ? NET_RELAY_SMOOTH_TIME : NET_CORRECT_TIME;
      r.velTime = this.relayed ? NET_RELAY_SMOOTH_TIME : NET_CORRECT_VEL_TIME;
      r.snapDist = this.relayed ? NET_RELAY_SNAP_DIST : NET_SNAP_DIST + (NET_SNAP_DIST_JITTER - NET_SNAP_DIST) * rough;
    }
    this.debug.jitter = this.clock.jitter;
    this.debug.hostTick = s.tick;
    this.debug.interpDelay = this.relayed ? this.jitter.delay : this.clock.delay;
    for (let g = 0; g < s.kartCount && g < this.buffers.length; g++) {
      const k = s.karts[g];
      this.buffers[g].confirm(s.ack);
      this.buffers[g].push(t, k.x, k.y, k.z, k.yaw, k.vx, k.vy, k.vz);
    }
    this.syncBarriers(s);
    // Temps de course : celui auquel l'hôte jouera notre tick courant. Obstacles mobiles et feux sont alors les mêmes que
    // chez lui, tick pour tick, sans dépendre de la latence mesurée (demi-RTT tant qu'aucune entrée n'est acquittée).
    const ctx = this.race.ctx;
    this.aligned = s.ack > 0;
    this.present = t + (this.steps - s.ack * NET_TICK_STEPS) * FIXED_DT;
    const target = s.raceTime + (this.aligned ? (this.steps - s.ack * NET_TICK_STEPS) * FIXED_DT : this.link.rtt() / 2000);
    const err = target - ctx.raceTime;
    if (Math.abs(err) > 0.5) ctx.raceTime = target;
    else ctx.raceTime += err * 0.1;
    if (s.phase >= 1 && ctx.phase === 'countdown') this.go();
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

  /**
   * Gros écart : un choc que ce poste ne pouvait pas prévoir se rattrape en glissant. Pas un replacement ni un vol plané, ni un
   * écart entre deux portions de piste voisines (épingle) : la glissade traverserait un mur.
   */
  private canGlide(l: number): boolean {
    if (this.tick - this.reset[l] < GLIDE_AFTER_RESET / TICK_DT) return false;
    const s = this.snap.karts[this.mine[l]];
    const k = this.race.karts[l];
    const track = this.race.track;
    const u = track.project(_at.set(s.x, s.y, s.z)).t - track.project(k.position).t;
    const d = Math.hypot(k.position.x - s.x, k.position.z - s.z);
    return Math.abs(u - Math.round(u)) * track.length <= d * SLIPSTREAM_TRACK_RATIO + SLIPSTREAM_TRACK_SLACK;
  }

  /** Garde-fou : cet écart, trop grand ou impossible à mesurer, dure-t-il depuis NET_DIVERGE_TIME ? */
  private diverges(l: number, res: ReconcileResult): boolean {
    const far = this.predicted[l] && res !== 'snap' && (res === 'unknown' || this.reconcilers[l].lastError > this.reconcilers[l].snapDist);
    if (!far) this.apart[l] = -1;
    else if (this.apart[l] < 0) this.apart[l] = this.steps;
    else if ((this.steps - this.apart[l]) * FIXED_DT > NET_DIVERGE_TIME) {
      this.apart[l] = -1;
      return true;
    }
    return false;
  }

  /** Réconcilie le kart local `l` (ack par pair, commun aux karts du poste). Renvoie l'écart mesuré (m). */
  private reconcileLocal(l: number): number {
    const s = this.snap.karts[this.mine[l]];
    if (!s) return 0;
    const k = this.race.karts[l];
    const rec = this.reconcilers[l];
    if (k.respawnTime > 0 || k.glideFlight || (s.flags & (F_RESPAWN | F_GLIDE_FLIGHT)) !== 0) this.reset[l] = this.tick;
    let res = rec.onAuthoritative(this.snap.ack, s.x, s.y, s.z, s.yaw, _corr, s.vx, s.vz);
    if (this.diverges(l, res)) {
      if (res === 'unknown') rec.adopt(s.x - k.position.x, s.y - k.position.y, s.z - k.position.z, s.yaw - k.yaw, s.vx - k.velocity.x, s.vz - k.velocity.z, _corr);
      else rec.takeAll(_corr);
      res = 'snap';
    }
    if (res === 'snap') {
      if (this.coup && rec.lastError > NET_GLIDE_DIST) k.swapCount++; // l'instantané a devancé le message : la caméra se recale déjà
      k.position.x += _corr.x;
      k.position.y += _corr.y;
      k.position.z += _corr.z;
      k.prevPosition.copy(k.position);
      k.yaw += _corr.yaw;
      k.prevYaw = k.yaw;
      k.velocity.x += _corr.vx;
      k.velocity.z += _corr.vz;
      k.verticalVel = s.vy;
      // Vol plané : même phase que l'hôte (le temps de vol suit la position recalée).
      const flight = (s.flags & F_GLIDE_FLIGHT) !== 0;
      if (flight || k.glideFlight) {
        k.syncGlide(flight, (s.flags & F_GLIDE) !== 0, (s.flags & F_GLIDE_SPENT) !== 0, s.glideTime, s.glidePitch, s.glideRamp);
        k.grounded = (s.flags & F_AIR) === 0;
      }
    }
    else if (res !== 'unknown') this.feelBump(l, rec.lastVelError);
    if (this.predicted[l]) {
      this.syncPower(l, s.flags);
      this.race.items.syncSuitcase?.(l, s.suitcase, s.suitcaseSure, s.cageTime, s.cageTotal, Math.max(0, (this.tick - this.snap.ack) * TICK_DT));
    }
    // Effets subis (objets de l'hôte) : adoptés sur front montant de la minuterie de l'hôte.
    // Leur durée est celle du tick acquitté : ce qui s'est écoulé depuis est déduit, pour finir au même tick que chez l'hôte.
    const L = this.latch[l];
    const late = Math.min(LATE_MAX, Math.max(0, (this.tick - this.snap.ack) * TICK_DT));
    if (s.spinout > L.spinout + 0.05 && k.spinoutTime < s.spinout - late - 0.1) k.applySpinout((s.spinout - late) / Math.max(0.01, k.effectMult), 1);
    if (s.slip > L.slip + 0.05 && k.slipTime < s.slip - late - 0.1) k.applySlip((s.slip - late) / Math.max(0.01, k.effectMult), 1);
    if (s.slow > L.slow + 0.05 && k.slowTime < s.slow - late - 0.1) k.applySlow((s.slow - late) / Math.max(0.01, k.effectMult), s.slowMult);
    // Juste après une coupure, un instantané parti avant elle annonce encore l'ancien boost.
    const cut = this.tick < L.cutUntil;
    if (!cut && s.boost > L.boost + 0.05 && k.boostTime < s.boost - late - 0.1) k.applyBoost(s.boost - late, s.boostMult);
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
  onJson(msg: { t?: unknown; n?: unknown; e?: unknown; time?: unknown; list?: unknown }): void {
    const n = this.toLocal.length;
    if (msg.t === 'lead') {
      if (typeof msg.n === 'number' && Number.isFinite(msg.n)) this.leadShift = Math.max(-LEAD_BASE, Math.min(LEAD_BASE, msg.n));
    } else if (msg.t === 'ev' && msg.e && typeof msg.e === 'object') {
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
      if (e.type === 'lap' && typeof msg.time === 'number') {
        const l = this.laps[e.racerId];
        l.best = Math.min(l.best, msg.time - l.start);
        l.start = msg.time;
      }
      if (e.type === 'boost' && !local) e.label = undefined;
      const age = typeof msg.time === 'number' ? this.race.ctx.raceTime - msg.time : 0;
      if (e.type === 'signature') {
        // Visuels du pouvoir : entités du pouvoir (flaques, livre, avion…) : rejouées ici, au même endroit et au même âge que chez l'hôte.
        if (Array.isArray(e.fx)) for (const s of e.fx) if (s && typeof s.t === 'number') s.t = this.toLocal[s.t] ?? -1;
        if (e.power === 'sig:lepen' && Array.isArray(e.fx)) {
          const g = this.toGlobal[e.racerId];
          this.barrierUntil[g] = this.race.ctx.raceTime - age + SIG_DOUANE_LIFE + REMOTE_BARRIER_TAIL;
          this.barrierSeen[g] = false;
        }
        this.race.items.applyRemote?.(e, age);
      }
      // Contact décidé par l'hôte : un objet à usage unique (fauteuil) disparaît ici aussi.
      if (e.type === 'hit' && e.effect?.kind === 'boostCut' && e.targetId !== undefined && e.targetId < this.localCount) {
        this.latch[e.targetId].cutUntil = this.tick + Math.ceil(NET_BOOST_CUT_GRACE / TICK_DT);
      }
      if (e.type === 'hit' || e.type === 'shieldBlock') this.race.items.applyRemote?.(e, age);
      // Révolution : la fête du lanceur (les cages, elles, sont dans l'instantané).
      if (e.type === 'itemUse' && e.power === 'revolution') this.race.items.applyRemote?.(e, typeof msg.time === 'number' ? this.race.ctx.raceTime - msg.time : 0);
      // Veste Retournée : décidée par l'hôte ; le nouveau camp est donné, pas à deviner.
      if (e.type === 'itemUse' && e.power === 'trahison') {
        if (!isTeam(e.team) || e.targetId === undefined || !this.race.racers[e.targetId]) return;
        this.race.setTeam(e.racerId, e.team);
        this.race.setTeam(e.targetId, otherTeam(e.team));
      }
      if (e.power === 'coupEtat' && (e.type === 'itemUse' || e.type === 'coup')) this.onCoup(e, typeof msg.time === 'number' ? msg.time : this.race.ctx.raceTime);
      if (e.type === 'toll' && e.count === TOLL_WET && local && this.predicted[e.racerId]) {
        // Arrosé au péage : freiné ici sans attendre l'instantané (qui porte la durée, déjà adoptée ou à venir).
        sprayKart(this.race.karts[e.racerId], typeof msg.time === 'number' ? Math.max(0, this.race.ctx.raceTime - msg.time) : 0);
      }
      this.inject(e);
    } else if (msg.t === 'camps' && Array.isArray(msg.list)) {
      // Camps absolus, par numéro commun : reçus deux fois, ils ne changent rien.
      for (let g = 0; g < n; g++) {
        const t: unknown = msg.list[g];
        if (isTeam(t)) this.race.setTeam(this.toLocal[g], t);
      }
    } else if (msg.t === 'results' && Array.isArray(msg.list)) {
      const list = msg.list as { id: number; time: number; est?: boolean; rank?: number; team?: unknown }[];
      // Le score des Coalitions se lit sur les rangs : ceux des résultats font foi, tout de suite.
      this.finalRanks = new Set(list.filter((x) => x.id >= 0 && x.id < n && x.rank !== undefined && x.rank >= 1 && x.rank <= n).map((x) => x.rank)).size === n;
      for (const it of list) {
        if (!(it.id >= 0 && it.id < n)) continue;
        const r = this.race.racers[this.toLocal[it.id]];
        if (!r) continue;
        if (isTeam(it.team)) this.race.setTeam(r.id, it.team);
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

  /** Coup d'État : les étapes viennent de l'hôte ; à l'échange, un kart de ce poste prend tout de suite sa nouvelle place, sans rattrapage. */
  private onCoup(e: GameEvent, time: number): void {
    const race = this.race;
    race.items.applyRemote?.(e, race.ctx.raceTime - time);
    this.coup = e.count !== 0 && e.count !== 1;
    if (e.count !== 1 || !Array.isArray(e.fx)) return;
    for (const s of e.fx) {
      if (!s || typeof s.t !== 'number') continue;
      const l = (s.t = this.toLocal[s.t] ?? -1);
      if (!(l >= 0 && l < this.localCount) || !this.predicted[l] || ![s.x, s.y, s.z, s.w, s.a].every(Number.isFinite)) continue;
      // Notre pas courant sera joué chez l'hôte `late` s après l'échange : le kart a déjà roulé d'autant.
      const late = Math.min(LATE_MAX, Math.max(0, race.ctx.raceTime - s.a));
      race.karts[l].swapTo(_at.set(s.x, s.y, s.z), s.w, COUP_EDGE_MARGIN, COUP_PROTECT_TIME - late, s.w * late);
      this.reconcilers[l].reset();
      this.reset[l] = this.tick;
    }
  }

  /* ───────────── Départ de l'hôte ───────────── */

  /** Karts de ce poste, tels qu'ils sont ici : le nouvel hôte les reprend à cette place (format `HEIR_KART`). */
  heirKarts(): number[][] {
    const out: number[][] = [];
    for (let l = 0; l < this.localCount; l++) {
      const k = this.race.karts[l];
      if (!this.predicted[l] || this.race.racers[l].finished) continue;
      out.push([this.mine[l], k.position.x, k.position.y, k.position.z, k.yaw, k.velocity.x, k.verticalVel, k.velocity.z, k.rocketTime, k.starTime].map((v) => Math.round(v * 1000) / 1000));
    }
    return out;
  }

  /** Un autre invité est devenu l'hôte : ses instantanés et son horloge repartent de zéro, la course d'ici continue où elle en est. */
  rehost(): void {
    this.lastSnapTick = -1;
    this.leadShift = 0;
    this.shift = this.gapNow = 0;
    this.clock = new AdaptiveClock();
    this.jitter = new JitterClock();
    for (let i = 0; i < this.buffers.length; i++) this.buffers[i] = new PoseBlend();
    for (let l = 0; l < this.localCount; l++) {
      this.reconcilers[l].reset();
      this.apart[l] = -1;
      this.power[l].rocketAt = this.power[l].starAt = -1;
    }
    this.aligned = false;
    this.heardAt = this.heardAt < 0 ? -1 : this.steps;
  }

  /**
   * Ce poste devient l'hôte : la course locale quitte le mode invité et repart du dernier état reçu. Les karts de ce poste restent où ils
   * sont ; `told` : ceux des autres invités, là où ils les voient, retenus si cette place est plausible ; les bots reprennent
   * à la plus avancée des places connues. Rien ne recule. `gone(g)` : plus personne ne conduit ce kart (numéro commun).
   */
  handOver(told: readonly number[][], gone: (g: number) => boolean): HandOver {
    const race = this.race;
    const from: number[] = [];
    const traps: { kind: string; owner: number; x: number; z: number }[] = [];
    if (this.haveSnapshot) {
      this.applyRacerState();
      const reach = NET_HEIR_MARGIN + NET_HEIR_SPEED * Math.max(0, (this.link.now() - this.heardTime) / 1000);
      for (let l = 0; l < race.karts.length; l++) {
        const s = this.latest[this.toGlobal[l]];
        from[l] = race.track.project(_at.set(s.x, s.y, s.z)).t;
        if (l < this.localCount && this.predicted[l]) continue;
        this.wake(l, s, told.find((k) => k[0] === this.toGlobal[l] && !race.racers[l].finished), reach);
      }
      for (let i = 0; i < this.snap.hazardCount; i++) {
        const h = this.snap.hazards[i];
        traps.push({ kind: HAZARD_KINDS[h.kind] ?? '', owner: this.toLocal[h.owner] ?? h.owner, x: h.x, z: h.z });
      }
    }
    this.dispose();
    race.ctx.emit = this.inject;
    race.items.takeOver?.(traps);
    race.takeOver(from, this.laps, (l) => gone(this.toGlobal[l]) || (this.latest[this.toGlobal[l]].flags & F_BOT) !== 0);
    return { toLocal: this.toLocal, toGlobal: this.toGlobal, localCount: this.localCount, startAt: this.startAtLocal };
  }

  /** Kart jusqu'ici recopié de l'hôte : il redevient un vrai kart simulé, avec ses effets en cours. */
  private wake(l: number, s: KartSnap, told: readonly number[] | undefined, reach: number): void {
    const k = this.race.karts[l];
    const track = this.race.track;
    const base = track.project(_at.set(s.x, s.y, s.z)).t;
    let { x, y, z, yaw, vx, vy, vz } = s;
    // Montré ici plus loin que dans l'instantané (prolongé pendant le silence) : il repart de là.
    const p = k.position;
    if ((p.x - s.x) * s.vx + (p.z - s.z) * s.vz > 0 && this.along(p.x, p.y, p.z, base, reach)) ({ x, y, z } = p);
    if (told && this.along(told[1], told[2], told[3], base, reach) && Math.hypot(told[5], told[7]) <= 2 * NET_HEIR_SPEED) [, x, y, z, yaw, vx, vy, vz] = told;
    const air = (s.flags & F_AIR) !== 0;
    const trickKind = k.trickKind;
    k.reset(_at.set(x, y, z), yaw);
    if (air) {
      k.position.y = k.prevPosition.y = Math.max(y, k.position.y);
      k.grounded = false;
      k.verticalVel = vy;
    }
    k.trickKind = trickKind;
    k.velocity.set(vx, 0, vz);
    k.speed = vx * Math.sin(yaw) + vz * Math.cos(yaw);
    k.speedKmh = k.speed * 3.6;
    k.trackT = track.project(k.position).t;
    k.syncGlide((s.flags & F_GLIDE_FLIGHT) !== 0, (s.flags & F_GLIDE) !== 0, (s.flags & F_GLIDE_SPENT) !== 0, s.glideTime, s.glidePitch, s.glideRamp);
    if (s.cageTime > 0) k.syncCage(s.cageTime, s.cageTotal, 0);
    k.spinoutTime = k.spinoutDuration = s.spinout;
    k.slipTime = s.slip;
    k.slowTime = s.slow;
    if (s.slow > 0) k.slowMult = s.slowMult;
    if (s.boost > 0) k.applyBoost(s.boost, s.boostMult);
    if ((s.flags & F_ROCKET) !== 0) k.startRocket(told ? Math.min(FUSEE_TIME, Math.max(0.2, told[8])) : FUSEE_TIME / 2);
    if ((s.flags & F_STAR) !== 0) k.starTime = told ? Math.min(ETOILE_TIME, Math.max(0, told[9])) : ETOILE_TIME / 2;
  }

  /** Cette place est-elle à portée de l'instantané, plus loin ou presque au même endroit, sur la même portion de piste ? */
  private along(x: number, y: number, z: number, base: number, reach: number): boolean {
    const track = this.race.track;
    let u = track.project(_far.set(x, y, z)).t - base;
    u -= Math.round(u);
    return u * track.length > -NET_HEIR_MARGIN && Math.abs(u) * track.length <= reach;
  }

  onRaceEvent(): void {
    /* les événements affichés sont ceux de l'hôte, déjà réinjectés */
  }

  frame(): void {
    this.hazards.update(this.snap, this.barrierUntil, this.race.ctx.raceTime);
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

