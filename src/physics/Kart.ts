/**
 * Physique arcade maison du kart (pas de moteur physique).
 * Ne dépend que de la logique + des maths de three : testable en Node (Vitest) sans WebGL.
 * Le visuel (KartModel) lit l'état exposé ici.
 */
import { Vector3 } from 'three';
import type { Difficulty, KartControl, KartInput, KartStats, SurfaceType, TrackData, TrickKind } from '../core/types';
import * as T from './tuning';

const _fwd = new Vector3();
const _right = new Vector3();
const _tmp = new Vector3();
const UP = new Vector3(0, 1, 0);
/** Input effectif après altérations (culbute, glissade, calage) — réutilisé. */
const _inp: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false };

export const DEFAULT_STATS: Readonly<KartStats> = { speed: 3, acceleration: 3, handling: 3, weight: 3 };

export interface KartOptions {
  stats?: KartStats;
  difficulty?: Difficulty;
}

export interface KartParams {
  vmax: number;
  accel: number;
  turnLow: number;
  turnHigh: number;
  driftBase: number;
  driftRange: number;
  mass: number;
  effectMult: number;
}

/** Paramètres dérivés des stats (DESIGN §4.1) et de la difficulté (§6). Pur, testable. */
export function deriveKartParams(stats: KartStats, difficulty: Difficulty = '150cc'): KartParams {
  // repli ×1 si un niveau (ex. 'elysee') n'a pas encore sa ligne dans tuning.ts
  const d = (T.DIFFICULTY_SPEED_MULT as Readonly<Record<string, number>>)[difficulty] ?? 1;
  const h = 1 + (stats.handling - 3) * T.STAT_HANDLING_STEP;
  return {
    vmax: (T.MAX_SPEED + (stats.speed - 3) * T.STAT_SPEED_STEP) * d,
    accel: T.ENGINE_ACCEL * (1 + (stats.acceleration - 3) * T.STAT_ACCEL_STEP) * d,
    turnLow: T.TURN_RATE_LOW * h,
    turnHigh: T.TURN_RATE_HIGH * h,
    driftBase: T.DRIFT_TURN_BASE * h,
    driftRange: T.DRIFT_TURN_RANGE * h,
    mass: 1 + (stats.weight - 3) * T.STAT_WEIGHT_STEP,
    effectMult: 1 - (stats.weight - 3) * T.STAT_WEIGHT_EFFECT_STEP,
  };
}

export type DriftState = 'none' | 'drifting';

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

/** Lerp exponentiel indépendant du framerate. */
function damp(current: number, target: number, rate: number, dt: number): number {
  return target + (current - target) * Math.exp(-rate * dt);
}

export class Kart implements KartControl {
  readonly track: TrackData;
  readonly stats: KartStats;
  readonly difficulty: Difficulty;

  // ── Paramètres dérivés (stats + difficulté) ──
  /** vmax de base (stats × difficulté), sans effets. */
  readonly vmax: number;
  readonly accel: number;
  readonly turnLow: number;
  readonly turnHigh: number;
  readonly driftBase: number;
  readonly driftRange: number;
  /** Masse de collision kart-kart. */
  readonly mass: number;
  /** Multiplicateur de durée des effets subis (poids). */
  readonly effectMult: number;

  // ── KartControl : effets ──
  /** Multiplicateur de vmax externe (rubber-banding des bots), défaut 1. */
  externalSpeedMult = 1;
  /** Pièces (src/coins) : multiplicateur de vmax = 1 + COIN_SPEED_PER_COIN × pièces portées, défaut 1. Distinct du rubber-band. */
  coinSpeedMult = 1;
  // ── Aspiration (A11, physics/slipstream.ts — écrit par updateSlipstream après chaque pas) ──
  /** Jauge d'aspiration 0..1 (pleine ⇒ mini-boost). */
  slipstreamCharge = 0;
  /** Dans l'aspiration d'un rival ce pas-ci : vmax ×SLIPSTREAM_VMAX_MULT + traînées d'air. */
  slipstreamActive = false;
  /** Temps restant (s) avant de pouvoir recharger la jauge après un mini-boost. */
  slipstreamCooldown = 0;
  /** Compteur de mini-boosts d'aspiration déclenchés. */
  slipstreamBoostCount = 0;
  /** vmax effective du dernier pas (stats, difficulté, rubber-band, offroad, ralentissements, boost). */
  currentMaxSpeed = 0;
  spinoutTime = 0;
  spinoutDuration = 0;
  slipTime = 0;
  slowTime = 0;
  slowMult = 1;
  gripTime = 0;
  gripMult = 1;
  /** Calage (départ raté) : pas d'accélération. */
  stallTime = 0;
  private slipPhase = 0;
  private lastGroundY = 0;
  private stuckTime = 0;
  /** Compteurs : effets d'objets subis, bousculades, respawns. */
  hitCount = 0;
  bumpCount = 0;
  respawnCount = 0;

  // ── État physique ──
  readonly position = new Vector3();
  readonly prevPosition = new Vector3();
  /** Vitesse horizontale (y ignoré). */
  readonly velocity = new Vector3();
  verticalVel = 0;
  /** Cap (rad). Le kart avance selon (sin yaw, 0, cos yaw). */
  yaw = 0;
  prevYaw = 0;
  grounded = true;
  onSurface: SurfaceType = 'road';
  /** Modulateurs de la surface courante (GroundHit.grip / speedMult, défaut 1). */
  surfaceGrip = 1;
  surfaceSpeedMult = 1;

  // ── Lisibles (HUD / tests) ──
  /** Vitesse longitudinale signée (m/s). */
  speed = 0;
  speedKmh = 0;
  steer = 0;
  drift: DriftState = 'none';
  driftDir = 0;
  driftCharge = 0;
  driftLevel = 0;
  airTime = 0;
  /** Figures terminées pendant le saut en cours (ou le dernier saut). */
  trickCount = 0;
  /** Score cumulé de figures réussies. */
  trickScore = 0;
  boostTime = 0;
  boostMult = 1;
  /** Le boost en cours ignore le hors-piste (49.3 Turbo). Remis à false à la fin du boost. */
  boostIgnoreOffroad = false;
  lastLandingBoost = 0;
  /** Paramètre [0,1) sur la spline et décalage latéral (mis à jour chaque pas). */
  trackT = 0;
  lateral = 0;
  /** Sens de la course au point le plus proche (tangente horizontale unitaire, mise à jour à chaque pas). */
  readonly trackTangent = new Vector3(0, 0, 1);

  // ── Figure en cours ──
  trickActive = false;
  trickKind: TrickKind = 'frontflip';
  trickTime = 0;
  private tricksStarted = 0;
  private queuedTrick: TrickKind | null = null;
  private trickEligible = false;
  /** Temps écoulé depuis la fin de la dernière figure (s) — atterrissage parfait. */
  private sinceTrickEnd = 1e9;
  /** Dernier atterrissage avec figures : parfait ? */
  lastLandingPerfect = false;
  /** Respawn en cours (« drone de presse ») : temps restant (s). */
  respawnTime = 0;
  /** Le saut en cours vient d'un tremplin. */
  launchedFromRamp = false;

  // ── Drift interne ──
  private hopActive = false;
  private driftHeld = false;
  private prevDriftBtn = false;
  private prevTrickBtn = false;
  private slopeVel = 0;

  // ── Visuel ──
  /** Normale lissée sur laquelle le châssis s'aligne. */
  readonly visualUp = new Vector3(0, 1, 0);
  suspension = 0;
  private suspensionVel = 0;
  /** Décalage de lacet visuel du dérapage (rad). */
  driftVisualYaw = 0;
  wheelSpin = 0;
  wobbleTime = 0;

  // ── Compteurs d'évènements (consommateurs : comparer à la dernière valeur lue) ──
  wallHitCount = 0;
  /** Vitesse normale (m/s) du dernier choc de mur compté dans `wallHitCount` (pièces : perte sur choc fort). */
  lastWallHitSpeed = 0;
  landingCount = 0;
  landingBoostCount = 0;
  miniTurboCount = 0;
  lastMiniTurboLevel = 0;
  boostPadCount = 0;
  trickFailCount = 0;
  trickStartCount = 0;
  /** Figures réussies au dernier atterrissage avec boost. */
  lastLandingTricks = 0;

  constructor(track: TrackData, opts: KartOptions = {}) {
    this.track = track;
    this.stats = opts.stats ?? { ...DEFAULT_STATS };
    this.difficulty = opts.difficulty ?? '150cc';
    const p = deriveKartParams(this.stats, this.difficulty);
    this.vmax = p.vmax;
    this.accel = p.accel;
    this.turnLow = p.turnLow;
    this.turnHigh = p.turnHigh;
    this.driftBase = p.driftBase;
    this.driftRange = p.driftRange;
    this.mass = p.mass;
    this.effectMult = p.effectMult;
    this.currentMaxSpeed = p.vmax;
    this.reset(track.spawn.position, Math.atan2(track.spawn.forward.x, track.spawn.forward.z));
  }

  get airborne(): boolean {
    return !this.grounded;
  }
  get drifting(): boolean {
    return this.drift === 'drifting';
  }
  get boosting(): boolean {
    return this.boostTime > 0;
  }
  get disabled(): boolean {
    return this.spinoutTime > 0 || this.slipTime > 0;
  }
  get maxSpeed(): number {
    return this.currentMaxSpeed;
  }
  /** Angle visuel de culbute (rad), 0 hors culbute. */
  get spinAngle(): number {
    if (this.spinoutTime <= 0 || this.spinoutDuration <= 0) return 0;
    const k = 1 - this.spinoutTime / this.spinoutDuration;
    return (1 - (1 - k) * (1 - k)) * Math.PI * 2 * T.SPINOUT_VISUAL_TURNS;
  }

  // ───────────────────────── KartControl ─────────────────────────
  applyBoost(duration: number, mult: number, opts?: { ignoreOffroad?: boolean }): void {
    this.setBoost(duration, mult);
    if (opts?.ignoreOffroad) this.boostIgnoreOffroad = true;
  }
  applySpinout(duration: number, speedMult: number): void {
    const d = Math.min(T.SPINOUT_MAX_DURATION, duration * this.effectMult);
    this.spinoutTime = Math.max(this.spinoutTime, d);
    this.spinoutDuration = this.spinoutTime;
    this.velocity.multiplyScalar(speedMult);
    this.speed *= speedMult;
    this.boostTime = 0;
    this.boostMult = 1;
    this.boostIgnoreOffroad = false;
    this.endDrift();
    this.hitCount++;
  }
  applySlip(duration: number, speedMult: number): void {
    const d = Math.min(T.SPINOUT_MAX_DURATION, duration * this.effectMult);
    this.slipTime = Math.max(this.slipTime, d);
    this.velocity.multiplyScalar(speedMult);
    this.speed *= speedMult;
    this.endDrift();
    this.hitCount++;
  }
  applySlow(duration: number, vmaxMult: number): void {
    const d = duration * this.effectMult;
    this.slowMult = this.slowTime > 0 ? Math.min(this.slowMult, vmaxMult) : vmaxMult;
    this.slowTime = Math.max(this.slowTime, d);
  }
  applyGripMult(duration: number, mult: number): void {
    this.gripMult = this.gripTime > 0 ? Math.min(this.gripMult, mult) : mult;
    this.gripTime = Math.max(this.gripTime, duration);
  }
  push(impulse: Vector3): void {
    this.velocity.x += impulse.x;
    this.velocity.z += impulse.z;
  }
  /** Calage au départ (A1) : aucune accélération pendant `duration`. */
  applyStall(duration: number): void {
    this.stallTime = Math.max(this.stallTime, duration);
  }

  reset(pos: Vector3, yaw: number): void {
    this.position.copy(pos);
    const g = this.track.sampleGround(pos.x, pos.z);
    if (g) this.position.y = g.height;
    this.prevPosition.copy(this.position);
    this.velocity.set(0, 0, 0);
    this.verticalVel = 0;
    this.yaw = this.prevYaw = yaw;
    this.grounded = true;
    this.onSurface = g ? g.surface : 'road';
    this.speed = this.speedKmh = this.steer = 0;
    this.drift = 'none';
    this.driftDir = this.driftCharge = this.driftLevel = 0;
    this.airTime = 0;
    this.trickActive = false;
    this.tricksStarted = 0;
    this.trickCount = 0;
    this.queuedTrick = null;
    this.trickEligible = this.launchedFromRamp = false;
    this.hopActive = this.driftHeld = false;
    this.boostTime = 0;
    this.boostMult = 1;
    this.boostIgnoreOffroad = false;
    this.slopeVel = 0;
    this.suspension = this.suspensionVel = 0;
    this.driftVisualYaw = 0;
    this.wobbleTime = 0;
    this.respawnTime = 0;
    this.sinceTrickEnd = 1e9;
    this.lateral = 0;
    this.visualUp.set(0, 1, 0);
    this.spinoutTime = this.spinoutDuration = this.slipTime = 0;
    this.slowTime = this.gripTime = this.stallTime = 0;
    this.slowMult = this.gripMult = 1;
    this.surfaceGrip = g?.grip ?? 1;
    this.surfaceSpeedMult = g?.speedMult ?? 1;
    this.stuckTime = 0;
    this.lastGroundY = this.position.y;
    this.slipstreamCharge = this.slipstreamCooldown = 0;
    this.slipstreamActive = false;
  }

  /**
   * Respawn (« drone de presse ») : le kart est reposé sur la ligne centrale la plus proche, face au
   * sens de course, en RESPAWN_TIME s, puis relâché à RESPAWN_SPEED_FRAC × vmax.
   */
  resetToTrack(): void {
    const p = this.track.project(this.position);
    _tmp.copy(p.point);
    this.trackTangent.copy(p.tangent);
    this.reset(_tmp, Math.atan2(p.tangent.x, p.tangent.z));
    this.respawnTime = T.RESPAWN_TIME;
    this.respawnCount++;
  }

  private respawnStep(dt: number): void {
    const g = this.track.sampleGround(this.position.x, this.position.z);
    const groundY = g ? g.height : this.position.y;
    this.respawnTime = Math.max(0, this.respawnTime - dt);
    const k = this.respawnTime / T.RESPAWN_TIME;
    this.position.y = groundY + T.RESPAWN_DROP_HEIGHT * k * k;
    if (this.respawnTime === 0) {
      this.position.y = groundY;
      const v = this.vmax * T.RESPAWN_SPEED_FRAC;
      this.velocity.set(Math.sin(this.yaw) * v, 0, Math.cos(this.yaw) * v);
      this.speed = v;
      this.speedKmh = v * 3.6 * T.SPEED_DISPLAY_FACTOR;
    }
  }

  setBoost(duration: number, mult: number): void {
    this.boostMult = this.boostTime > 0 ? Math.max(this.boostMult, mult) : mult;
    this.boostTime = Math.max(this.boostTime, duration);
  }

  private startTrick(kind: TrickKind): void {
    this.trickActive = true;
    this.trickKind = kind;
    this.trickTime = 0;
    this.tricksStarted++;
    this.trickStartCount++;
    // Une figure annule le drift (sans boost).
    this.drift = 'none';
    this.driftCharge = 0;
    this.driftLevel = 0;
  }

  private resolveTrickKind(input: KartInput): TrickKind {
    if (input.trickDir) return input.trickDir;
    if (input.steer < -0.4) return 'rollLeft';
    if (input.steer > 0.4) return 'rollRight';
    return 'frontflip';
  }

  private takeOff(vertical: number, fromRamp: boolean): void {
    this.grounded = false;
    this.verticalVel = vertical;
    this.airTime = 0;
    this.launchedFromRamp = fromRamp;
    this.trickEligible = fromRamp;
    this.tricksStarted = 0;
    this.trickCount = 0;
    this.queuedTrick = null;
  }

  private rampLaunchUp(): number {
    let best = T.RAMP_DEFAULT_LAUNCH_UP;
    let bestD = T.RAMP_SEARCH_RADIUS * T.RAMP_SEARCH_RADIUS;
    const ramps = this.track.ramps;
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      const dx = r.position.x - this.position.x;
      const dz = r.position.z - this.position.z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = r.launchUp;
      }
    }
    return best;
  }

  private land(groundY: number): void {
    const impact = -this.verticalVel;
    this.grounded = true;
    this.position.y = groundY;
    this.hopActive = false;
    this.suspensionVel -= Math.min(impact, 20) * 0.06;
    if (this.airTime > 0.4) this.landingCount++;
    if (this.trickActive) {
      // Atterrissage pendant une figure : raté.
      this.trickActive = false;
      this.speed *= T.TRICK_FAIL_SPEED_MULT;
      this.velocity.multiplyScalar(T.TRICK_FAIL_SPEED_MULT);
      this.wobbleTime = T.TRICK_FAIL_WOBBLE;
      this.trickFailCount++;
      this.trickCount = 0;
    } else if (this.trickCount > 0) {
      this.lastLandingPerfect = this.sinceTrickEnd <= T.TRICK_PERFECT_WINDOW;
      const dur =
        T.LANDING_BOOST_BASE +
        T.LANDING_BOOST_PER_EXTRA * (this.trickCount - 1) +
        (this.lastLandingPerfect ? T.TRICK_PERFECT_BONUS : 0);
      this.setBoost(dur, T.LANDING_BOOST_MULT);
      this.lastLandingBoost = dur;
      this.lastLandingTricks = this.trickCount;
      this.trickScore += this.trickCount;
      this.landingBoostCount++;
    }
    this.verticalVel = 0;
    this.slopeVel = 0;
    this.airTime = 0;
    this.trickEligible = false;
    this.launchedFromRamp = false;
    this.tricksStarted = 0;
    this.trickCount = 0;
    this.queuedTrick = null;
    this.sinceTrickEnd = 1e9;
  }

  step(dt: number, rawInput: KartInput): void {
    const input = this.effectiveInput(rawInput);
    this.prevPosition.copy(this.position);
    this.prevYaw = this.yaw;
    if (this.respawnTime > 0) {
      this.prevDriftBtn = input.drift;
      this.prevTrickBtn = input.trick;
      this.respawnStep(dt);
      return;
    }

    const driftPressed = input.drift && !this.prevDriftBtn;
    const trickPressed = input.trick && !this.prevTrickBtn;
    this.prevDriftBtn = input.drift;
    this.prevTrickBtn = input.trick;
    if (!input.drift) this.driftHeld = false;

    this.steer = damp(this.steer, clamp(input.steer, -1, 1), T.STEER_RESPONSE, dt);

    _fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    _right.set(-_fwd.z, 0, _fwd.x);
    let fwdSpeed = this.velocity.dot(_fwd);
    let latSpeed = this.velocity.dot(_right);
    const absSpeed = Math.abs(fwdSpeed);
    const offroad = this.onSurface === 'offroad' && !(this.boostIgnoreOffroad && this.boostTime > 0);

    // ── Drift : hop, démarrage, charge, relâchement ──
    if (this.grounded) {
      if (driftPressed && this.drift === 'none' && !this.hopActive) {
        this.hopActive = true;
        this.driftHeld = true;
        this.grounded = false;
        this.verticalVel = T.HOP_VELOCITY;
        this.airTime = 0;
        this.trickEligible = false;
        this.launchedFromRamp = false;
        this.tricksStarted = 0;
        this.trickCount = 0;
      } else if (
        this.drift === 'none' &&
        this.driftHeld &&
        input.drift &&
        Math.abs(input.steer) > T.DRIFT_STEER_THRESHOLD &&
        fwdSpeed > this.vmax * T.DRIFT_MIN_SPEED_FRAC
      ) {
        this.drift = 'drifting';
        this.driftDir = input.steer > 0 ? 1 : -1;
        this.driftCharge = 0;
        this.driftLevel = 0;
      }
    }
    if (this.drift === 'drifting') {
      if (!input.drift) {
        const lvl = this.driftLevel;
        if (lvl > 0 && this.grounded) {
          this.setBoost(T.MINITURBO_DURATION[lvl], T.MINITURBO_MULT[lvl]);
          this.miniTurboCount++;
          this.lastMiniTurboLevel = lvl;
        }
        this.endDrift();
      } else if (fwdSpeed < this.vmax * T.DRIFT_CANCEL_SPEED_FRAC) {
        this.endDrift();
      } else if (this.grounded) {
        const inward = clamp(this.steer * this.driftDir, -1, 1);
        const surf = offroad ? T.DRIFT_CHARGE_OFFROAD_MULT : 1;
        const steerK = inward >= 0 ? T.DRIFT_CHARGE_STEER_BONUS * inward : T.DRIFT_CHARGE_OUTWARD_MALUS * inward;
        this.driftCharge += T.DRIFT_CHARGE_RATE * (1 + steerK) * surf * dt;
        this.driftLevel =
          this.driftCharge >= T.DRIFT_LEVEL3 ? 3 : this.driftCharge >= T.DRIFT_LEVEL2 ? 2 : this.driftCharge >= T.DRIFT_LEVEL1 ? 1 : 0;
      }
    }

    // ── Figures ──
    if (!this.grounded && trickPressed && this.trickEligible && this.tricksStarted < T.TRICK_MAX_CHAIN) {
      const kind = this.resolveTrickKind(input);
      if (!this.trickActive) this.startTrick(kind);
      else if (this.queuedTrick === null && this.trickTime >= T.TRICK_DURATION * T.TRICK_CHAIN_WINDOW) this.queuedTrick = kind;
    }
    this.sinceTrickEnd += dt;
    if (this.trickActive) {
      this.trickTime += dt;
      if (this.trickTime >= T.TRICK_DURATION) {
        this.trickActive = false;
        this.trickCount++;
        this.sinceTrickEnd = 0;
        if (this.queuedTrick !== null && this.tricksStarted < T.TRICK_MAX_CHAIN) {
          const q = this.queuedTrick;
          this.queuedTrick = null;
          this.startTrick(q);
        }
      }
    }

    // ── Longitudinal ──
    const boosting = this.boostTime > 0;
    const base =
      this.vmax *
      this.externalSpeedMult *
      this.coinSpeedMult *
      this.surfaceSpeedMult *
      (this.slowTime > 0 ? this.slowMult : 1) *
      (this.slipstreamActive ? T.SLIPSTREAM_VMAX_MULT : 1);
    const target = boosting
      ? base * this.boostMult * (offroad ? T.OFFROAD_BOOST_MULT : 1)
      : base * (offroad ? T.OFFROAD_SPEED_MULT : 1);
    this.currentMaxSpeed = target;
    if (this.grounded) {
      const throttle = clamp(input.throttle, 0, 1);
      const brake = clamp(input.brake, 0, 1);
      if (this.spinoutTime > 0) {
        const s = Math.sign(fwdSpeed);
        fwdSpeed = s * Math.max(0, Math.abs(fwdSpeed) - T.SPINOUT_DECEL * dt);
      } else if (boosting && fwdSpeed < target) {
        fwdSpeed = Math.min(target, fwdSpeed + T.BOOST_ACCEL * dt);
      } else if (fwdSpeed > target) {
        const decel = T.OVERSPEED_DECEL + (offroad ? T.OFFROAD_EXTRA_DECEL : 0);
        fwdSpeed = Math.max(target, fwdSpeed - decel * dt);
      } else if (brake > 0.05 && fwdSpeed > 0.3) {
        fwdSpeed = Math.max(0, fwdSpeed - T.BRAKE_DECEL * brake * dt);
      } else if (brake > 0.05 && throttle < 0.05) {
        fwdSpeed = Math.max(-T.REVERSE_MAX_SPEED, fwdSpeed - T.REVERSE_ACCEL * brake * dt);
      } else if (throttle > 0.05 && fwdSpeed > -0.5) {
        const u = clamp(fwdSpeed / target, 0, 1);
        fwdSpeed = Math.min(target, fwdSpeed + this.accel * throttle * (1 - u * u) * dt);
      } else if (throttle > 0.05) {
        // en marche arrière : on freine d'abord
        fwdSpeed = Math.min(0, fwdSpeed + T.BRAKE_DECEL * throttle * dt);
      } else {
        const s = Math.sign(fwdSpeed);
        fwdSpeed = s * Math.max(0, Math.abs(fwdSpeed) - T.COAST_DECEL * dt);
      }
      let grip = this.drift === 'drifting' ? T.LATERAL_GRIP_DRIFT : offroad ? T.LATERAL_GRIP_OFFROAD : T.LATERAL_GRIP_ROAD;
      grip *= this.surfaceGrip;
      if (this.gripTime > 0) grip *= this.gripMult;
      if (this.slipTime > 0) grip *= T.SLIP_GRIP_MULT;
      latSpeed *= Math.exp(-grip * dt);
    }

    // ── Lacet ──
    const speedFactor = clamp(absSpeed / T.TURN_FULL_SPEED, 0, 1) * (this.wobbleTime > 0 ? T.TRICK_FAIL_STEER_MULT : 1);
    let yawRate: number;
    if (this.drift === 'drifting') {
      const inward = clamp(this.steer * this.driftDir, -1, 1);
      yawRate = -this.driftDir * (this.driftBase + this.driftRange * inward) * speedFactor;
    } else {
      const u = clamp(absSpeed / this.vmax, 0, 1);
      const rate = this.turnLow + (this.turnHigh - this.turnLow) * u;
      yawRate = -this.steer * rate * speedFactor * (fwdSpeed < -0.1 ? -1 : 1);
    }
    if (this.slipTime > 0 && this.grounded) {
      this.slipPhase += dt * 9;
      yawRate += Math.sin(this.slipPhase) * T.SLIP_WOBBLE_RATE * speedFactor;
    }
    if (!this.grounded) yawRate *= 0.5;
    const dYaw = yawRate * dt;
    this.yaw += dYaw;
    if (this.yaw > Math.PI) {
      this.yaw -= Math.PI * 2;
      this.prevYaw -= Math.PI * 2;
    } else if (this.yaw < -Math.PI) {
      this.yaw += Math.PI * 2;
      this.prevYaw += Math.PI * 2;
    }

    // Recompose la vitesse dans le repère après rotation (le kart « emporte » sa vitesse : arcade).
    _fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    _right.set(-_fwd.z, 0, _fwd.x);
    if (this.grounded) {
      this.velocity.copy(_fwd).multiplyScalar(fwdSpeed).addScaledVector(_right, latSpeed);
    } else {
      // En l'air : on garde la quantité de mouvement, la rotation ne fait que tourner le visuel/cap.
      _tmp.copy(_fwd).multiplyScalar(fwdSpeed).addScaledVector(_right, latSpeed);
      this.velocity.lerp(_tmp, 0.5);
    }
    this.velocity.y = 0;

    // ── Intégration horizontale ──
    this.position.addScaledVector(this.velocity, dt);

    // ── Vertical / sol ──
    const g = this.track.sampleGround(this.position.x, this.position.z);
    if (this.grounded) {
      const wasRamp = this.onSurface === 'ramp';
      if (!g) {
        this.takeOff(0, false);
      } else {
        const dh = g.height - this.position.y;
        const dropped = dh < -T.GROUND_SNAP;
        if (wasRamp && (g.surface !== 'ramp' || dropped) && fwdSpeed > 3) {
          this.takeOff(Math.max(this.slopeVel, this.rampLaunchUp()), true);
          this.position.y += this.verticalVel * dt;
        } else if (dropped) {
          this.takeOff(Math.max(0, this.slopeVel), false);
        } else {
          this.slopeVel = clamp(dh / dt, -30, 30);
          this.position.y = g.height;
          if (g.surface === 'boost' && this.onSurface !== 'boost') {
            this.setBoost(T.BOOST_PAD_DURATION, T.BOOST_PAD_MULT);
            this.boostPadCount++;
          }
          this.onSurface = g.surface;
          this.surfaceGrip = g.grip ?? 1;
          this.surfaceSpeedMult = g.speedMult ?? 1;
        }
      }
    } else {
      this.verticalVel -= T.GRAVITY * dt;
      this.position.y += this.verticalVel * dt;
      this.airTime += dt;
      if (!this.trickEligible && !this.hopActive && this.airTime >= T.TRICK_MIN_AIRTIME) this.trickEligible = true;
      if (g && this.position.y <= g.height && this.verticalVel <= 0) {
        this.onSurface = g.surface;
        this.surfaceGrip = g.grip ?? 1;
        this.surfaceSpeedMult = g.speedMult ?? 1;
        this.land(g.height);
        if (g.surface === 'boost') {
          this.setBoost(T.BOOST_PAD_DURATION, T.BOOST_PAD_MULT);
          this.boostPadCount++;
        }
      } else if (this.position.y < -60 || (!g && this.position.y < this.lastGroundY - T.OOB_FALL_DEPTH)) {
        // Hors-limites (DESIGN §6) : chute hors du monde → drone de presse.
        this.resetToTrack();
        return;
      }
    }

    // ── Murs ──
    const proj = this.track.project(this.position);
    this.trackT = proj.t;
    this.trackTangent.copy(proj.tangent);
    _right.set(-proj.tangent.z, 0, proj.tangent.x);
    _tmp.subVectors(this.position, proj.point);
    _tmp.y = 0;
    const lat = _tmp.dot(_right);
    this.lateral = lat;
    const limit = this.track.wallHalfWidth - T.KART_RADIUS;
    const wallContact = Math.abs(lat) >= limit - T.OOB_WALL_TOUCH;
    if (Math.abs(lat) > limit) {
      const side = lat > 0 ? 1 : -1;
      this.lateral = limit * side;
      this.position.addScaledVector(_right, (limit - Math.abs(lat)) * side);
      const vn = this.velocity.dot(_right) * side;
      // Le nez « glisse » le long du mur au lieu de rester planté dedans (arcade).
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);
      const into = (fx * _right.x + fz * _right.z) * side;
      if (into > 0.05) {
        const d = (fz * _right.x - fx * _right.z) * side;
        this.yaw -= Math.sign(d || 1) * T.WALL_DEFLECT_RATE * into * dt;
      }
      if (vn > 0) {
        this.velocity.addScaledVector(_right, -vn * side);
        if (vn > T.WALL_HIT_MIN_NORMAL_SPEED) {
          this.velocity.multiplyScalar(T.WALL_SPEED_KEEP);
          this.lastWallHitSpeed = vn;
          this.wallHitCount++;
          if (this.drift === 'drifting') this.endDrift();
        }
      }
    }

    // ── Bloqué contre un mur pendant OOB_STUCK_TIME → respawn automatique (DESIGN §6) ──
    if (this.grounded) this.lastGroundY = this.position.y;
    if (wallContact && this.grounded && this.velocity.length() < T.OOB_STUCK_SPEED) {
      this.stuckTime += dt;
      if (this.stuckTime >= T.OOB_STUCK_TIME) {
        this.resetToTrack();
        return;
      }
    } else this.stuckTime = 0;

    // ── Timers ──
    if (this.spinoutTime > 0) this.spinoutTime = Math.max(0, this.spinoutTime - dt);
    if (this.slipTime > 0) this.slipTime = Math.max(0, this.slipTime - dt);
    if (this.slowTime > 0) {
      this.slowTime = Math.max(0, this.slowTime - dt);
      if (this.slowTime === 0) this.slowMult = 1;
    }
    if (this.gripTime > 0) {
      this.gripTime = Math.max(0, this.gripTime - dt);
      if (this.gripTime === 0) this.gripMult = 1;
    }
    if (this.stallTime > 0) this.stallTime = Math.max(0, this.stallTime - dt);
    if (this.boostTime > 0) {
      this.boostTime = Math.max(0, this.boostTime - dt);
      if (this.boostTime === 0) {
        this.boostMult = 1;
        this.boostIgnoreOffroad = false;
      }
    }
    if (this.wobbleTime > 0) this.wobbleTime = Math.max(0, this.wobbleTime - dt);

    // ── Lisibles ──
    _fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.speed = this.velocity.dot(_fwd);
    this.speedKmh = Math.abs(this.speed) * 3.6 * T.SPEED_DISPLAY_FACTOR;

    // ── Visuel ──
    if (this.grounded && g) _tmp.copy(g.normal);
    else _tmp.copy(UP);
    const a = 1 - Math.exp(-T.VISUAL_ALIGN_RATE * dt);
    this.visualUp.lerp(_tmp, a).normalize();
    const acc = -T.SUSPENSION_STIFFNESS * this.suspension - T.SUSPENSION_DAMPING * this.suspensionVel;
    this.suspensionVel += acc * dt;
    this.suspension = clamp(this.suspension + this.suspensionVel * dt, -0.25, 0.25);
    const dvTarget =
      this.drift === 'drifting'
        ? -this.driftDir * (T.DRIFT_VISUAL_ANGLE + T.DRIFT_VISUAL_ANGLE_RANGE * clamp(this.steer * this.driftDir, -1, 1))
        : 0;
    this.driftVisualYaw = damp(this.driftVisualYaw, dvTarget, 9, dt);
    this.wheelSpin = (this.wheelSpin + (this.speed / T.WHEEL_RADIUS) * dt) % (Math.PI * 2);
  }

  /** Applique les altérations (culbute, glissade, calage) à l'input sans modifier celui de l'appelant. */
  private effectiveInput(raw: KartInput): KartInput {
    if (this.spinoutTime <= 0 && this.slipTime <= 0 && this.stallTime <= 0) return raw;
    const o = _inp;
    o.steer = raw.steer;
    o.throttle = raw.throttle;
    o.brake = raw.brake;
    o.drift = raw.drift;
    o.trick = raw.trick;
    o.useItem = raw.useItem;
    o.trickDir = raw.trickDir;
    if (this.spinoutTime > 0) {
      o.steer = 0;
      o.throttle = 0;
      o.brake = 0;
      o.drift = false;
    } else if (this.slipTime > 0) {
      o.steer *= T.SLIP_STEER_MULT;
      o.drift = false;
    }
    if (this.stallTime > 0) o.throttle = 0;
    return o;
  }

  private endDrift(): void {
    this.drift = 'none';
    this.driftDir = 0;
    this.driftCharge = 0;
    this.driftLevel = 0;
  }

  /** Progression 0..1 de la figure en cours. */
  get trickProgress(): number {
    return this.trickActive ? clamp(this.trickTime / T.TRICK_DURATION, 0, 1) : 0;
  }
}
