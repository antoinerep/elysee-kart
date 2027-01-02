/**
 * Physique arcade maison du kart (pas de moteur physique).
 * Ne dépend que de la logique + des maths de three : testable en Node (Vitest) sans WebGL.
 * Le visuel (KartModel) lit l'état exposé ici.
 */
import { Vector3 } from 'three';
import type { Difficulty, GlideCloseReason, GlidePosture, GroundHit, KartControl, KartInput, KartStats, StormThrow, SurfaceType, TeamId, TrackBass, TrackData, TrackStorm, TrickKind } from '../core/types';
import { glidePosture, glideSink, glideSpeedMult, glideTurnMult, stepGlidePitch, stepGlideSpeed, stepGlideVertical } from './glide';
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

/** Copie complète de l'état d'un kart (`Kart.getState`) : objet simple, clonable, sans référence au kart. */
export interface KartState {
  readonly scalars: Readonly<Record<string, number | boolean | string | null>>;
  readonly vectors: Readonly<Record<string, readonly [number, number, number]>>;
}

export type DriftState = 'none' | 'drifting';

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

/** Pas de fond sous le kart (m). */
const NO_FLOOR_Y = -1e9;

/** Lerp exponentiel indépendant du framerate. */
function damp(current: number, target: number, rate: number, dt: number): number {
  return target + (current - target) * Math.exp(-rate * dt);
}

export class Kart implements KartControl {
  readonly track: TrackData;
  stats: KartStats;
  readonly difficulty: Difficulty;

  // ── Paramètres dérivés (stats + difficulté) ──
  /** vmax de base (stats × difficulté), sans effets. */
  vmax = 0;
  accel = 0;
  turnLow = 0;
  turnHigh = 0;
  driftBase = 0;
  driftRange = 0;
  /** Masse de collision kart-kart. */
  mass = 0;
  /** Multiplicateur de durée des effets subis dû au poids ; `effectMult` y ajoute Tenir bon. */
  weightEffectMult = 0;
  /** Paramètres du pilote en piste, remis à la fin de La Mutation. */
  private ownParams: KartParams;
  /** Pouvoirs du lot 4 : temps restant (s) et réglage. */
  private mimicTime = 0;
  private resistTime = 0;
  private resistK = 1;
  private driftChargeTime = 0;
  private driftChargeK = 1;
  /** Pouvoirs du lot 6 : temps restant (s) et réglage. */
  private driftBanTime = 0;
  private capTime = 0;
  private capV = 0;
  private riseTime = 0;
  private riseK = 1;
  private draftTime = 0;
  private aloftTime = 0;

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
  /** Le ralentissement en cours est une Motion de Censure (`opts.full`). */
  slowFull = false;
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
  /** Vitesse (m/s) du dernier choc avec un kart ou un obstacle, et du dernier atterrissage (vibrations). */
  lastBumpSpeed = 0;
  lastLandingSpeed = 0;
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
  /** Sol glissant : part de la rotation que l'élan ne suit pas (`GroundHit.slide`). */
  surfaceSlide = 0;
  /** Conduit avec une aide (accessibilité) : posé par `RaceManager.shareAssists`, vent et glisse adoucis si le circuit le prévoit. */
  assisted = false;
  /** Tempête : crème ou farine sur l'écran, temps restant (s), et nombre de jets reçus. */
  creamTime = 0;
  flourTime = 0;
  splatCount = 0;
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

  // ── Vol plané « Parachute doré » (DESIGN §15) ──
  /** Vol issu d'un tremplin « vol » : du décollage à l'atterrissage (figure, parachute, chute). */
  glideFlight = false;
  /** Parachute ouvert. */
  gliding = false;
  /** Temps parachute ouvert (s) : vol en cours, ou dernier vol. */
  glideTime = 0;
  /** Posture demandée et tangage lissé (−1 redressé … +1 piqué). */
  glidePosture: GlidePosture = 0;
  glidePitch = 0;
  /** Distance (m, le long du tracé) jusqu'au début de l'atterrissage prévu ; négatif = au-delà, 0 hors vol. */
  glideToLanding = 0;
  /** Tremplin du vol en cours ou du dernier vol (index dans `track.ramps`, −1 = aucun). */
  glideRamp = -1;
  /** Compteurs : ouvertures, fermetures, atterrissages (dont alignés), anneaux, vols ratés (replacement). */
  glideOpenCount = 0;
  glideCloseCount = 0;
  glideLandCount = 0;
  glideAlignedCount = 0;
  airRingCount = 0;
  glideCrashCount = 0;
  lastGlideClose: GlideCloseReason = 'land';
  lastGlideAligned = false;
  /** Fermé pour de bon jusqu'à l'atterrissage. */
  private glideSpent = false;
  /** Drift relâché depuis l'ouverture : un nouvel appui fait piquer. */
  private glideArmed = false;
  private glideMax = 0;
  private glideStartT = 0;
  private glideStartDist = 0;
  private glideFloorY = 0;
  /** Anneaux déjà pris pendant ce vol (bits). */
  private ringMask = 0;
  /** Dernier tremplin trouvé par `rampLaunchUp`. */
  private lastRamp = -1;

  // ── Fusée « Remontada » et « Immunité étoilée » (règles : src/items) ──
  /** Temps écoulé en fusée (s), remise en main comprise ; 0 = pilotage normal. */
  rocketTime = 0;
  /** Remise en main : temps restant (s) ; 0 = pas commencée. */
  rocketExit = 0;
  /** Fusées terminées. */
  rocketEndCount = 0;
  /** Temps restant d'invincibilité étoilée (s). */
  starTime = 0;
  /** Fusée : dans un raccourci (la piste y fournit un repère local) ; hauteur de la ligne suivie. */
  private rocketInShortcut = false;
  private rocketLineY = 0;

  // ── Cage dorée (règles : src/items/suitcase.ts) ──
  /** Temps restant en cage (s), durée totale, protection de sortie restante (s) ; compteur de cages. */
  cageTime = 0;
  cageTotal = 0;
  cageGuard = 0;
  cageCount = 0;
  /** Échanges de place subis ou lancés (Coup d'État) : la caméra, les bots et les traînées se recalent quand il change. */
  swapCount = 0;
  /** Place et cap de sortie, choisis une fois le kart arrêté. */
  private cagePlaced = false;
  private cageX = 0;
  private cageZ = 0;
  private cageYaw = 0;
  /** Où le dernier pas l'a laissé : un recalage venu de l'hôte déplace aussi la place de sortie. */
  private cageAtX = 0;
  private cageAtZ = 0;

  // ── Chute (circuits à `TrackData.fall`, src/core/falls.ts) ──
  /** Kart hors course jusqu'à sa dépose : il tombe, ou attend sur place (`returnHeld`). `respawnTime` court déjà. */
  returning = false;
  returnHeld = false;
  /** Protection restante (s), retour compris : ni collision ni objet subi. */
  protectTime = 0;
  /** Temps restant (s) pendant lequel une chute est imputée à un autre (choc ou objet). */
  pushedTime = 0;
  /** Hauteur du bord au moment où la chute est devenue définitive. */
  fallEdgeY = 0;
  /** Chutes, et déposes après une chute ou un « Se replacer ». */
  fallCount = 0;
  returnCount = 0;
  /** Part de la poussée latérale des chocs entre karts (< 1 dans l'étroit). */
  bumpLateralMult = 1;
  /** Dans un raccourci fou (src/core/hardShortcuts.ts) : paramètre de la dépose imposée ; −1 ailleurs. */
  hardReturnT = -1;
  /** Enlisé : part de la vitesse maximale (1 = libre). */
  mire = 1;
  /** Fond du trou où le kart se pose pendant sa chute (m) ; valeur finie, pour survivre au JSON des instantanés. */
  fallFloorY = NO_FLOOR_Y;
  /** Élan du tremplin de raccourci fou sous les roues (m/s) ; 0 ailleurs. */
  private padLaunch = 0;
  private returnT = 0;
  private returnLateral = 0;
  /** Dernier point roulé au sol. */
  private safeT = 0;

  // ── Drift interne ──
  private hopActive = false;
  private driftHeld = false;
  private prevDriftBtn = false;
  private prevTrickBtn = false;
  private slopeVel = 0;

  // ── Visuel ──
  /** Normale lissée sur laquelle le châssis s'aligne. */
  readonly visualUp = new Vector3(0, 1, 0);
  /** Sol sous le kart au dernier pas (hauteur et normale), pour son ombre de contact ; NaN = vide ou inconnu. */
  groundBelow = NaN;
  readonly groundUp = new Vector3(0, 1, 0);
  /** Décalage de lacet visuel du dérapage (rad). */
  driftVisualYaw = 0;
  wheelSpin = 0;
  wobbleTime = 0;

  // ── Vagues de basses (`TrackData.bass`) ──
  /** Tremblement d'une vague mal prise (s restantes) : visuel, le volant n'est pas touché. */
  bassShake = 0;
  bassGoodCount = 0;
  bassBadCount = 0;
  /** Prochaine vague possible, saut demandé il y a peu, sursis d'une vague pas encore bien prise (s). */
  private bassCooldown = 0;
  private bassReady = 0;
  private bassLate = 0;
  /** Porté par une vague : boost à l'atterrissage. */
  private bassHop = false;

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
    this.ownParams = p;
    this.setStats(this.stats, p);
    this.currentMaxSpeed = p.vmax;
    this.reset(track.spawn.position, Math.atan2(track.spawn.forward.x, track.spawn.forward.z));
  }

  /**
   * Change les qualités en pleine course (Relais). `p` = `deriveKartParams(stats, difficulty)`, calculé d'avance.
   * Rien d'autre ne bouge : la vitesse rejoint la nouvelle vmax par la physique normale.
   */
  setStats(stats: KartStats, p: KartParams): void {
    this.stats = stats;
    this.ownParams = p;
    this.mimicTime = 0;
    this.useParams(p);
  }

  private useParams(p: KartParams): void {
    this.vmax = p.vmax;
    this.accel = p.accel;
    this.turnLow = p.turnLow;
    this.turnHigh = p.turnHigh;
    this.driftBase = p.driftBase;
    this.driftRange = p.driftRange;
    this.mass = p.mass;
    this.weightEffectMult = p.effectMult;
  }

  /** Multiplicateur de durée des effets subis (poids, et Tenir bon tant qu'il dure). */
  get effectMult(): number {
    return this.weightEffectMult * this.resistMult;
  }
  get resistMult(): number {
    return this.resistTime > 0 ? this.resistK : 1;
  }
  resistHits(duration: number, mult: number): void {
    if (this.towedBy) return this.towedBy.resistHits(duration, mult);
    this.resistTime = duration;
    this.resistK = mult;
  }
  boostDriftCharge(duration: number, mult: number): void {
    if (this.towedBy) return this.towedBy.boostDriftCharge(duration, mult);
    this.driftChargeTime = duration;
    this.driftChargeK = mult;
  }
  mimicStats(stats: KartStats, duration: number): void {
    this.mimicTime = duration;
    this.useParams(deriveKartParams(stats, this.difficulty));
  }
  restoreStats(): void {
    if (this.mimicTime <= 0) return;
    this.mimicTime = 0;
    this.useParams(this.ownParams);
  }
  forbidDrift(duration: number): void {
    if (this.towedBy) return this.towedBy.forbidDrift(duration);
    if (this.driftBanTime <= 0) this.endDrift();
    this.driftBanTime = duration;
  }
  get driftBanned(): boolean {
    return this.driftBanTime > 0;
  }
  capSpeed(duration: number, v: number): void {
    if (this.towedBy) return this.towedBy.capSpeed(duration, v);
    this.capTime = duration;
    this.capV = v;
  }
  raiseSpeed(duration: number, mult: number): void {
    if (this.towedBy) return this.towedBy.raiseSpeed(duration, mult);
    this.riseTime = duration;
    this.riseK = mult;
  }
  widenDraft(duration: number): void {
    if (this.towedBy) return this.towedBy.widenDraft(duration);
    this.draftTime = duration;
  }
  get draftWide(): boolean {
    return this.draftTime > 0;
  }
  flyOver(duration: number): void {
    this.aloftTime = duration;
  }
  get aloft(): boolean {
    return this.aloftTime > 0;
  }
  /** Minuteries des pouvoirs des lots 4 et 6 : elles courent aussi en fusée et pendant un replacement. */
  private tickPowers(dt: number): void {
    if (this.creamTime > 0) this.creamTime = Math.max(0, this.creamTime - dt);
    if (this.flourTime > 0) this.flourTime = Math.max(0, this.flourTime - dt);
    if (this.resistTime > 0) this.resistTime = Math.max(0, this.resistTime - dt);
    if (this.driftChargeTime > 0) this.driftChargeTime = Math.max(0, this.driftChargeTime - dt);
    if (this.driftBanTime > 0) this.driftBanTime = Math.max(0, this.driftBanTime - dt);
    if (this.capTime > 0) this.capTime = Math.max(0, this.capTime - dt);
    if (this.riseTime > 0) this.riseTime = Math.max(0, this.riseTime - dt);
    if (this.draftTime > 0) this.draftTime = Math.max(0, this.draftTime - dt);
    if (this.aloftTime > 0) this.aloftTime = Math.max(0, this.aloftTime - dt);
    if (this.mimicTime > 0) {
      if (this.mimicTime <= dt) this.restoreStats();
      else this.mimicTime -= dt;
    }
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
  /** Mode Coalitions : camp du kart (posé par le RaceManager), lu par les chocs. */
  team?: TeamId;
  /** Fusion : ce kart est tiré par `towedBy` (effets et replacement passent à lui) ; `towing` : il en tire un autre. */
  towedBy: Kart | null = null;
  towing = false;
  /** Fusion : un coup vient de toucher l'attelage (lu et effacé par `core/fusion.ts`). */
  hitchHit = false;
  /** Fusion finie depuis peu : aucun choc avec ce kart. */
  mate: Kart | null = null;
  /** Fusion : hauteur au-dessus de la référence, résorbée peu à peu ; vrai si la référence est le sol. */
  private towLift = 0;
  private towGround = true;
  get towed(): boolean {
    return this.towedBy !== null;
  }
  get hooked(): boolean {
    return this.towing || this.towedBy !== null;
  }
  /** Fusée ou étoile : aucun choc, aucun ralentissement. */
  get untouchable(): boolean {
    return this.rocketTime > 0 || this.starTime > 0 || this.cageSafe;
  }
  /** En cage, ou tout juste sorti : ni choc (karts et obstacles), ni effet subi. */
  get cageSafe(): boolean {
    return this.cageTime > 0 || this.cageGuard > 0;
  }
  get cageReady(): boolean {
    return !this.hooked && this.grounded && !this.disabled && this.respawnTime <= 0 && this.rocketTime <= 0 && this.starTime <= 0 && !this.glideFlight && this.onSurface !== 'ramp';
  }
  /** Chute définitive en cours. */
  get falling(): boolean {
    return this.returning && !this.returnHeld;
  }
  get rocketExiting(): boolean {
    return this.rocketExit > 0;
  }
  get maxSpeed(): number {
    return this.currentMaxSpeed;
  }
  /** Temps restant avant la fermeture forcée du parachute (s), 0 si fermé. */
  get glideTimeLeft(): number {
    return this.gliding ? Math.max(0, this.glideMax - this.glideTime) : 0;
  }
  /** Angle visuel de culbute (rad), 0 hors culbute. */
  get spinAngle(): number {
    if (this.spinoutTime <= 0 || this.spinoutDuration <= 0) return 0;
    const k = 1 - this.spinoutTime / this.spinoutDuration;
    return (1 - (1 - k) * (1 - k)) * Math.PI * 2 * T.SPINOUT_VISUAL_TURNS;
  }

  // ───────────────────────── KartControl ─────────────────────────
  applyBoost(duration: number, mult: number, opts?: { ignoreOffroad?: boolean }): void {
    if (this.towedBy) return this.towedBy.applyBoost(duration, mult, opts);
    if (this.cageTime > 0) return;
    this.setBoost(duration, mult);
    if (opts?.ignoreOffroad) this.boostIgnoreOffroad = true;
  }
  cancelBoost(): void {
    if (this.towedBy) return this.towedBy.cancelBoost();
    if (this.untouchable || this.protectTime > 0) return;
    this.boostTime = 0;
    this.boostMult = 1;
    this.boostIgnoreOffroad = false;
  }
  applySpinout(duration: number, speedMult: number): void {
    if (this.towedBy) return this.towedBy.applySpinout(duration, speedMult);
    if (this.untouchable || this.protectTime > 0) return;
    this.hitchHit = this.towing;
    this.glideHit();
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
    if (this.towedBy) return this.towedBy.applySlip(duration, speedMult);
    if (this.untouchable || this.protectTime > 0) return;
    this.hitchHit = this.towing;
    this.glideHit();
    const d = Math.min(T.SPINOUT_MAX_DURATION, duration * this.effectMult);
    this.slipTime = Math.max(this.slipTime, d);
    this.velocity.multiplyScalar(speedMult);
    this.speed *= speedMult;
    this.endDrift();
    this.hitCount++;
  }
  applySlow(duration: number, vmaxMult: number, opts?: { full?: boolean }): void {
    if (this.towedBy) return this.towedBy.applySlow(duration, vmaxMult, opts);
    if (this.untouchable || this.protectTime > 0) return;
    const d = duration * (opts?.full ? this.weightEffectMult : this.effectMult);
    this.slowMult = this.slowTime > 0 ? Math.min(this.slowMult, vmaxMult) : vmaxMult;
    this.slowFull = !!opts?.full || (this.slowTime > 0 && this.slowFull);
    this.slowTime = Math.max(this.slowTime, d);
  }
  applyGripMult(duration: number, mult: number): void {
    if (this.towedBy) return this.towedBy.applyGripMult(duration, mult);
    if (this.cageSafe || this.protectTime > 0) return;
    this.gripMult = this.gripTime > 0 ? Math.min(this.gripMult, mult) : mult;
    this.gripTime = Math.max(this.gripTime, duration * this.resistMult);
  }
  /** Tempête : touché par un jet. Petit ralentissement seulement, ni tête-à-queue ni poussée. Faux : insensible en ce moment. */
  splat(kind: StormThrow): boolean {
    if (this.untouchable || this.protectTime > 0 || this.respawnTime > 0 || this.returning || this.creamTime > 0 || this.flourTime > 0) return false;
    this.applySlow(T.STORM_HIT_SLOW_TIME, T.STORM_HIT_SLOW_MULT);
    if (kind === 'cream') this.creamTime = T.STORM_SCREEN_TIME;
    else this.flourTime = T.STORM_SCREEN_TIME;
    this.splatCount++;
    return true;
  }
  resumeSpeed(v: number): boolean {
    if (this.towedBy) return this.towedBy.resumeSpeed(v);
    if (this.respawnTime > 0 || this.rocketTime > 0 || this.starTime > 0 || this.cageTime > 0) return false;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const add = v - (this.velocity.x * fx + this.velocity.z * fz);
    if (add > 0) {
      this.velocity.x += fx * add;
      this.velocity.z += fz * add;
      this.speed = v;
    }
    return true;
  }
  push(impulse: Vector3): void {
    if (this.towedBy) return this.towedBy.push(impulse);
    if (this.cageSafe || this.protectTime > 0) return;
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
    this.driftVisualYaw = 0;
    this.wobbleTime = 0;
    this.bassShake = this.bassCooldown = this.bassReady = this.bassLate = 0;
    this.bassHop = false;
    this.respawnTime = 0;
    this.sinceTrickEnd = 1e9;
    this.lateral = 0;
    this.visualUp.set(0, 1, 0);
    this.spinoutTime = this.spinoutDuration = this.slipTime = 0;
    this.slowTime = this.gripTime = this.stallTime = 0;
    this.slowMult = this.gripMult = 1;
    this.slowFull = false;
    this.surfaceGrip = g?.grip ?? 1;
    this.surfaceSlide = g?.slide ?? 0;
    this.surfaceSpeedMult = g?.speedMult ?? 1;
    this.stuckTime = 0;
    this.lastGroundY = this.position.y;
    this.slipstreamCharge = this.slipstreamCooldown = 0;
    this.slipstreamActive = false;
    this.endGlide('respawn');
    this.glideTime = 0;
    this.rocketTime = this.rocketExit = this.starTime = 0;
    this.cageTime = this.cageTotal = this.cageGuard = 0;
    this.restoreStats();
    this.resistTime = this.driftChargeTime = 0;
    this.driftBanTime = this.capTime = this.riseTime = this.draftTime = this.aloftTime = 0;
    this.returning = this.returnHeld = false;
    this.protectTime = this.pushedTime = 0;
    this.creamTime = this.flourTime = 0;
    this.bumpLateralMult = 1;
    this.mire = 1;
    this.fallFloorY = NO_FLOOR_Y;
  }

  /**
   * Respawn (« drone de presse ») : le kart est reposé sur la ligne centrale la plus proche, face au
   * sens de course, en RESPAWN_TIME s, puis relâché à RESPAWN_SPEED_FRAC × vmax.
   * Pendant un vol plané : reposé avant le tremplin, jamais plus loin (aucun gain de temps possible).
   */
  resetToTrack(): void {
    if (this.towedBy) return this.towedBy.resetToTrack();
    if (this.cageTime > 0) return; // en cage : la touche « replacer » n'abrège pas l'attente
    if (this.returning) return;
    if (this.hardReturnT >= 0) {
      // Jamais reposé dans le couloir : ce serait offrir la coupe.
      this.beginReturn(true);
      this.setReturn(T.HARD_TRAP_RETURN, this.hardReturnT, 0);
      return;
    }
    if (this.track.fall && (this.glideFlight || !this.track.sampleGround(this.position.x, this.position.z))) {
      this.beginReturn(false);
      return;
    }
    const ramp = this.glideFlight ? this.track.ramps[this.glideRamp] : undefined;
    if (ramp) {
      this.glideCrashCount++;
      this.position.copy(ramp.position).addScaledVector(ramp.forward, -T.GLIDE_RESPAWN_BACK);
    }
    const p = this.track.project(this.position);
    _tmp.copy(p.home ?? p.point);
    this.trackT = p.t;
    this.trackTangent.copy(p.tangent);
    this.reset(_tmp, Math.atan2(p.tangent.x, p.tangent.z));
    this.respawnTime = T.RESPAWN_TIME;
    this.respawnCount++;
  }

  // ───────────────────────── Chute ─────────────────────────

  /**
   * Le kart quitte la course jusqu'à sa dépose. `held` : « Se replacer » sur la route, il attend sur place ; sinon il
   * tombe, et rien ne le ramène sur la route. Par défaut, retour au dernier point roulé ; la course choisit avec `setReturn`.
   */
  beginReturn(held: boolean): void {
    if (this.returning) return;
    if (this.glideFlight) {
      this.glideCrashCount++;
      this.endGlide('respawn');
    }
    this.returning = true;
    this.returnHeld = held;
    this.fallEdgeY = this.track.project(this.position).point.y;
    if (!held) this.fallCount++;
    else this.velocity.set(0, 0, 0);
    this.rocketTime = this.rocketExit = this.starTime = 0;
    this.clearAilments();
    this.endDrift();
    this.boostTime = 0;
    this.boostMult = 1;
    this.boostIgnoreOffroad = false;
    this.trickActive = this.trickEligible = this.hopActive = false;
    this.trickCount = 0;
    this.queuedTrick = null;
    this.grounded = held;
    this.verticalVel = Math.min(0, this.verticalVel);
    this.speed = this.speedKmh = 0;
    this.setReturn(T.FALL_FLAG_TIME, this.safeT, 0);
  }

  /** Dépose choisie par la course : `time` s jusqu'au retour des commandes, au paramètre `t`, à `lateral` m du centre. */
  setReturn(time: number, t: number, lateral: number): void {
    this.respawnTime = time;
    this.protectTime = time + T.FALL_PROTECT_TIME;
    this.returnT = t;
    this.returnLateral = lateral;
  }

  /** Attente ou chute libre, sans sol ni mur, puis dépose face à la piste. Le point suivi sur le tracé ne bouge pas. */
  private returnStep(dt: number): void {
    this.respawnTime -= dt;
    if (!this.returnHeld) {
      this.verticalVel -= T.GRAVITY * dt;
      this.position.addScaledVector(this.velocity, dt);
      this.position.y += this.verticalVel * dt;
      this.airTime += dt;
      if (this.position.y < this.fallFloorY) {
        this.position.y = this.fallFloorY;
        this.verticalVel = 0;
        this.velocity.set(0, 0, 0);
      }
    }
    if (this.respawnTime > T.RESPAWN_TIME) return;
    const left = Math.max(0, this.respawnTime);
    const guard = this.protectTime;
    const held = this.returnHeld;
    this.track.centerline.getPointAt(clamp(this.returnT, 0, 1), _tmp);
    const p = this.track.project(_tmp);
    _tmp.copy(p.point);
    _tmp.x -= p.tangent.z * this.returnLateral;
    _tmp.z += p.tangent.x * this.returnLateral;
    this.trackT = this.safeT = p.t;
    this.trackTangent.copy(p.tangent);
    this.reset(_tmp, Math.atan2(p.tangent.x, p.tangent.z));
    this.lateral = this.returnLateral;
    this.returnHeld = held;
    this.respawnTime = left;
    this.protectTime = guard;
    this.respawnCount++;
    this.returnCount++;
  }

  /** En l'air : le kart est-il perdu, trop bas sous le bord ou trop loin de la route au-dessus du vide ? */
  private fellOff(ground: number | null): boolean {
    const p = this.track.project(this.position);
    let edge = p.point.y;
    if (this.glideFlight) edge = Math.min(edge, this.glideFloorY + T.GLIDE_FALL_DEPTH);
    if (ground !== null) edge = Math.min(edge, ground);
    else if (!this.glideFlight && Math.abs(p.lateral) > this.track.wallHalfWidth) return true;
    return this.position.y < edge - T.FALL_COMMIT_DEPTH;
  }

  // ───────────────────────── Fusée et étoile ─────────────────────────

  startStar(duration: number): void {
    if (this.hooked) return;
    this.starTime = Math.max(this.starTime, duration);
    this.clearAilments();
  }

  /** Pris dans la matière d'un piège : turbo et drift perdus, vitesse plafonnée jusqu'à `mire = 1`. */
  startMire(mult: number): void {
    this.mire = mult;
    this.endDrift();
    this.boostTime = 0;
    this.boostMult = 1;
    this.boostIgnoreOffroad = false;
  }

  private clearAilments(): void {
    this.spinoutTime = this.slipTime = this.slowTime = this.gripTime = this.stallTime = this.wobbleTime = 0;
    this.slowMult = this.gripMult = 1;
    this.slowFull = false;
  }

  startRocket(elapsed = 0): boolean {
    if (this.hooked || this.respawnTime > 0 || this.glideFlight || this.cageTime > 0 || this.hardReturnT >= 0) return false;
    if (this.rocketTime > 0) return true;
    this.rocketTime = Math.max(1e-6, elapsed);
    this.rocketExit = 0;
    this.clearAilments();
    this.endDrift();
    this.boostTime = 0;
    this.boostMult = 1;
    this.boostIgnoreOffroad = false;
    this.trickActive = false;
    this.freeGround();
    this.rocketLocate();
    return true;
  }

  endRocket(): void {
    if (this.rocketTime > 0 && this.rocketExit <= 0) {
      const mean = (this.speed + this.vmax * T.ROCKET_EXIT_SPEED_MULT) / 2;
      this.rocketExit = Math.min(T.ROCKET_EXIT_TIME, T.ROCKET_EXIT_DIST / Math.max(1, mean));
    }
  }

  /** Réseau : kart distant (interpolé) en fusée ou non. */
  syncRocket(on: boolean): void {
    this.rocketTime = on ? 1e-6 : 0;
    this.rocketExit = 0;
  }

  /** Rend la main tout de suite, là où il est (fin normale, ou départ prédit que l'hôte n'a pas confirmé). */
  stopRocket(): void {
    if (this.rocketTime <= 0) return;
    this.rocketTime = this.rocketExit = 0;
    this.rocketEndCount++;
    this.freeGround();
  }

  /** Roues au sol, sans saut ni drift en attente. */
  private freeGround(): void {
    this.grounded = true;
    this.hopActive = this.driftHeld = false;
    this.verticalVel = this.slopeVel = this.airTime = 0;
    this.trickEligible = this.launchedFromRamp = false;
    this.tricksStarted = this.trickCount = 0;
    this.queuedTrick = null;
    this.stuckTime = 0;
  }

  /** Projection sur la piste ; repère si le kart est dans un raccourci (repère local loin de la ligne centrale). */
  private rocketLocate(): void {
    const p = this.track.project(this.position);
    this.trackT = p.t;
    this.trackTangent.copy(p.tangent);
    this.lateral = p.lateral;
    this.rocketLineY = p.point.y;
    this.track.centerline.getPointAt(clamp(p.t, 0, 1), _tmp);
    const dx = _tmp.x - p.point.x;
    const dz = _tmp.z - p.point.z;
    this.rocketInShortcut = dx * dx + dz * dz > T.ROCKET_SHORTCUT_DIST * T.ROCKET_SHORTCUT_DIST;
  }

  /**
   * Un pas de fusée : le kart suit la tangente de la piste (ou du raccourci où il se trouve) en revenant vers le
   * couloir central, au-dessus du sol ou, au-dessus du vide, à la hauteur de la ligne centrale. Les portes de
   * checkpoint sont franchies comme en roulant.
   */
  private rocketStep(dt: number): void {
    this.rocketTime += dt;
    if (this.rocketTime >= T.ROCKET_TIME_LIMIT) this.endRocket();
    const exiting = this.rocketExit > 0;
    const v0 = Math.hypot(this.velocity.x, this.velocity.z);
    let v: number;
    if (exiting) {
      // Freinage régulier jusqu'à la vitesse rendue.
      const out = this.vmax * T.ROCKET_EXIT_SPEED_MULT;
      v = v0 + (out - v0) * Math.min(1, dt / this.rocketExit);
    } else v = Math.min(this.vmax * T.ROCKET_SPEED_MULT, v0 + T.ROCKET_ACCEL * dt);
    this.currentMaxSpeed = v;

    // Direction : tangente + rappel latéral.
    const tan = this.trackTangent;
    const limit = this.track.wallHalfWidth - T.KART_RADIUS;
    const lane = this.rocketInShortcut ? limit - T.KART_RADIUS * 0.5 : this.track.roadHalfWidth * T.ROCKET_LANE_FRAC;
    const back = clamp(((clamp(this.lateral, -lane, lane) - this.lateral) * T.ROCKET_LANE_RATE) / Math.max(v, 5), -T.ROCKET_LANE_SLOPE, T.ROCKET_LANE_SLOPE);
    _tmp.set(tan.x - tan.z * back, 0, tan.z + tan.x * back).normalize().multiplyScalar(v);
    const k = 1 - Math.exp(-T.ROCKET_STEER_RATE * dt);
    this.velocity.lerp(_tmp, k);
    this.velocity.y = 0;
    const l = Math.hypot(this.velocity.x, this.velocity.z);
    if (l > 1e-3) this.velocity.multiplyScalar(v / l);
    this.position.addScaledVector(this.velocity, dt);

    this.rocketLocate();
    // Bords : la fusée glisse le long, sans perdre de vitesse.
    if (Math.abs(this.lateral) > limit) {
      const lat = clamp(this.lateral, -limit, limit);
      this.position.x += -tan.z * (lat - this.lateral);
      this.position.z += tan.x * (lat - this.lateral);
      this.lateral = lat;
    }

    // Cap : celui du déplacement.
    let dy = Math.atan2(this.velocity.x, this.velocity.z) - this.yaw;
    dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2;
    this.yaw += dy * k;
    if (this.yaw > Math.PI) {
      this.yaw -= Math.PI * 2;
      this.prevYaw -= Math.PI * 2;
    } else if (this.yaw < -Math.PI) {
      this.yaw += Math.PI * 2;
      this.prevYaw += Math.PI * 2;
    }

    // Hauteur.
    const g = this.track.sampleGround(this.position.x, this.position.z);
    const solid = g !== null && g.height > this.rocketLineY - T.ROCKET_VOID_DROP;
    this.noteGround(solid ? g : null);
    if (exiting) this.rocketExit = Math.max(1e-6, this.rocketExit - dt);
    const hover = T.ROCKET_HOVER * (exiting ? this.rocketExit / T.ROCKET_EXIT_TIME : 1);
    this.position.y = damp(this.position.y, (g && solid ? g.height : this.rocketLineY) + hover, exiting ? T.ROCKET_LAND_RATE : T.ROCKET_CLIMB_RATE, dt);
    if (g && this.position.y < g.height) this.position.y = g.height;

    this.speed = this.velocity.x * Math.sin(this.yaw) + this.velocity.z * Math.cos(this.yaw);
    this.speedKmh = Math.abs(this.speed) * 3.6 * T.SPEED_DISPLAY_FACTOR;
    this.steer = damp(this.steer, 0, T.STEER_RESPONSE, dt);
    this.driftVisualYaw = damp(this.driftVisualYaw, 0, 9, dt);
    this.wheelSpin = (this.wheelSpin + (this.speed / T.WHEEL_RADIUS) * dt) % (Math.PI * 2);
    this.onSurface = 'road';
    if (g && solid) _tmp.copy(g.normal);
    else _tmp.copy(UP);
    this.visualUp.lerp(_tmp, 1 - Math.exp(-T.VISUAL_ALIGN_RATE * dt)).normalize();
    this.lastGroundY = this.position.y;
    if (this.starTime > 0) this.starTime = Math.max(0, this.starTime - dt);

    // Roues posées : la main est rendue (jamais sans sol dessous).
    if (g && solid && exiting && this.rocketExit <= 1e-6 && this.position.y - g.height < 0.35) {
      this.position.y = g.height;
      this.onSurface = g.surface;
      this.surfaceGrip = g.grip ?? 1;
      this.surfaceSlide = g.slide ?? 0;
      this.surfaceSpeedMult = g.speedMult ?? 1;
      this.stopRocket();
    }
  }

  // ───────────────────────── Cage dorée ─────────────────────────

  startCage(duration: number, elapsed = 0): boolean {
    if (this.hooked || this.respawnTime > 0 || this.glideFlight || this.rocketTime > 0) return false;
    if (this.cageTime > 0) return true;
    this.cageTotal = duration;
    this.cageTime = Math.max(1e-6, duration - elapsed);
    this.cageGuard = 0;
    this.cagePlaced = false;
    this.cageCount++;
    this.clearAilments();
    this.endDrift();
    this.boostTime = 0;
    this.boostMult = 1;
    this.boostIgnoreOffroad = false;
    this.trickActive = false;
    this.freeGround();
    return true;
  }

  stopCage(): void {
    this.cageTime = this.cageTotal = 0;
  }

  syncCage(remaining: number, total: number, guard: number): void {
    if (remaining > 0 && this.cageTime <= 0) this.cageCount++;
    this.cageTime = remaining;
    this.cageTotal = total;
    this.cageGuard = guard;
  }

  /** Place de sortie : même endroit, ramené sur la chaussée (ou près du tracé du raccourci), jamais au-dessus du vide. */
  private placeCage(): void {
    this.rocketLocate();
    const p = this.track.project(this.position);
    const px = p.point.x;
    const pz = p.point.z;
    const { x: tx, z: tz } = this.trackTangent;
    const lim = this.rocketInShortcut ? T.CAGE_SHORTCUT_LATERAL : this.track.roadHalfWidth - T.CAGE_EDGE_MARGIN;
    const lat = clamp(this.lateral, -lim, lim);
    this.cageX = px - tz * lat;
    this.cageZ = pz + tx * lat;
    const g = this.track.sampleGround(this.cageX, this.cageZ);
    if (!g || Math.abs(g.height - this.rocketLineY) > T.ROCKET_VOID_DROP) {
      this.cageX = px;
      this.cageZ = pz;
    }
    // Relu sur place : à l'embouchure d'un raccourci, le repère peut changer. Douteux → le milieu de la route, au même avancement.
    let q = this.track.project(_tmp.set(this.cageX, this.position.y, this.cageZ));
    if (Math.abs(q.lateral) > this.track.roadHalfWidth - T.CAGE_EDGE_MARGIN * 0.5) {
      this.track.centerline.getPointAt(clamp(this.trackT, 0, 1), _tmp);
      this.cageX = _tmp.x;
      this.cageZ = _tmp.z;
      q = this.track.project(_tmp);
    }
    this.cageYaw = Math.atan2(q.tangent.x, q.tangent.z);
    this.cageAtX = this.position.x;
    this.cageAtZ = this.position.z;
    this.cagePlaced = true;
  }

  cageSpot(out: Vector3): boolean {
    if (this.cageTime <= 0 || !this.cagePlaced) return false;
    out.set(this.cageX, 0, this.cageZ);
    return true;
  }

  shiftCage(d: number, preview?: Vector3): boolean {
    if (!this.cagePlaced) return false;
    const x = this.cageX - Math.cos(this.cageYaw) * d;
    const z = this.cageZ + Math.sin(this.cageYaw) * d;
    const lim = this.rocketInShortcut ? T.CAGE_SHORTCUT_LATERAL : this.track.roadHalfWidth - T.CAGE_EDGE_MARGIN;
    const g = this.track.sampleGround(x, z);
    if (!g || Math.abs(g.height - this.position.y) > T.ROCKET_VOID_DROP) return false;
    if (Math.abs(this.track.project(_tmp.set(x, this.position.y, z)).lateral) > lim + 0.05) return false;
    if (preview) preview.set(x, 0, z);
    else {
      this.cageX = x;
      this.cageZ = z;
    }
    return true;
  }

  /**
   * Un pas en cage : arrêt en CAGE_STOP_TIME s, puis le kart glisse vers sa place de sortie, tourné vers la suite de la piste.
   * La hauteur est seulement affichée (`items/suitcase.ts`) : la position de course reste au sol, on passe dessous.
   */
  private cageStep(dt: number, input: KartInput): void {
    const before = this.cageTotal - this.cageTime;
    this.cageTime = Math.max(0, this.cageTime - dt);
    if (this.cageTime < 1e-9) this.cageTime = 0;
    if (!this.cagePlaced && before < T.CAGE_STOP_TIME) {
      this.velocity.multiplyScalar(Math.max(0, 1 - dt / (T.CAGE_STOP_TIME - before)));
      _tmp.copy(this.position).addScaledVector(this.velocity, dt);
      const lat = Math.abs(this.track.project(_tmp).lateral);
      if (this.track.sampleGround(_tmp.x, _tmp.z) && lat <= this.track.wallHalfWidth - T.KART_RADIUS) this.position.copy(_tmp);
      else this.velocity.set(0, 0, 0);
    } else {
      if (!this.cagePlaced) this.placeCage();
      this.cageX += this.position.x - this.cageAtX;
      this.cageZ += this.position.z - this.cageAtZ;
      this.velocity.set(0, 0, 0);
      const k = this.cageTime > 0 ? 1 - Math.exp(-T.CAGE_PLACE_RATE * dt) : 1;
      this.position.x += (this.cageX - this.position.x) * k;
      this.position.z += (this.cageZ - this.position.z) * k;
      this.cageAtX = this.position.x;
      this.cageAtZ = this.position.z;
      let dy = this.cageYaw - this.yaw;
      dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2;
      this.yaw += dy * k;
    }
    const p = this.track.project(this.position);
    this.trackT = p.t;
    this.trackTangent.copy(p.tangent);
    this.lateral = p.lateral;
    const g = this.track.sampleGround(this.position.x, this.position.z);
    if (g) {
      this.position.y = g.height;
      this.onSurface = g.surface;
      this.surfaceGrip = g.grip ?? 1;
      this.surfaceSlide = g.slide ?? 0;
      this.surfaceSpeedMult = g.speedMult ?? 1;
      this.visualUp.lerp(g.normal, 1 - Math.exp(-T.VISUAL_ALIGN_RATE * dt)).normalize();
    }
    this.lastGroundY = this.position.y;
    this.currentMaxSpeed = this.vmax;
    this.steer = damp(this.steer, clamp(input.steer, -1, 1), T.STEER_RESPONSE, dt);
    this.driftVisualYaw = damp(this.driftVisualYaw, 0, 9, dt);
    this.speed = this.velocity.x * Math.sin(this.yaw) + this.velocity.z * Math.cos(this.yaw);
    if (this.cageTime === 0) {
      const v = this.vmax * T.CAGE_EXIT_SPEED_FRAC;
      this.velocity.set(Math.sin(this.yaw) * v, 0, Math.cos(this.yaw) * v);
      this.speed = v;
      this.cageTotal = 0;
      this.cageGuard = T.CAGE_PROTECT_TIME;
      this.freeGround();
    }
    this.speedKmh = Math.abs(this.speed) * 3.6 * T.SPEED_DISPLAY_FACTOR;
    this.wheelSpin = (this.wheelSpin + (this.speed / T.WHEEL_RADIUS) * dt) % (Math.PI * 2);
  }

  // ───────────────────────── Coup d'État ─────────────────────────

  /** Au sol, sur la route principale (ni raccourci, ni tremplin), ni fusée, ni cage, ni replacement : la place peut s'échanger. */
  get swapReady(): boolean {
    if (this.hooked || !this.grounded || this.respawnTime > 0 || this.returning || this.rocketTime > 0 || this.cageTime > 0 || this.glideFlight || this.onSurface === 'ramp') return false;
    if (Math.abs(this.lateral) > this.track.wallHalfWidth) return false;
    this.track.centerline.getPointAt(clamp(this.trackT, 0, 1), _tmp);
    const p = this.track.project(this.position);
    const dx = _tmp.x - p.point.x;
    const dz = _tmp.z - p.point.z;
    return dx * dx + dz * dz <= T.ROCKET_SHORTCUT_DIST * T.ROCKET_SHORTCUT_DIST;
  }

  swapTo(at: Vector3, speed: number, margin: number, guard: number, ahead = 0): void {
    this.position.copy(at);
    this.rocketLocate();
    const lim = Math.max(0, this.track.roadHalfWidth - margin);
    const lat = clamp(this.lateral, -lim, lim);
    let p = this.track.project(this.position);
    if (ahead > 0) p = this.track.project(this.track.centerline.getPointAt((this.trackT + ahead / this.track.length) % 1, _tmp));
    const { x, y, z } = p.point;
    const tx = p.tangent.x;
    const tz = p.tangent.z;
    let px = x - tz * lat;
    let pz = z + tx * lat;
    let g = this.track.sampleGround(px, pz);
    if (!g || Math.abs(g.height - y) > T.ROCKET_VOID_DROP) {
      // Pas de vrai sol à cet endroit de la chaussée : le milieu de la route.
      px = x;
      pz = z;
      g = this.track.sampleGround(px, pz);
    }
    this.position.set(px, g ? g.height : y, pz);
    if (g) {
      this.onSurface = g.surface;
      this.surfaceGrip = g.grip ?? 1;
      this.surfaceSlide = g.slide ?? 0;
      this.surfaceSpeedMult = g.speedMult ?? 1;
      this.visualUp.copy(g.normal);
    }
    this.rocketLocate();
    this.prevPosition.copy(this.position);
    this.yaw = this.prevYaw = Math.atan2(this.trackTangent.x, this.trackTangent.z);
    this.velocity.set(Math.sin(this.yaw) * speed, 0, Math.cos(this.yaw) * speed);
    this.speed = speed;
    this.speedKmh = speed * 3.6 * T.SPEED_DISPLAY_FACTOR;
    this.clearAilments();
    this.endDrift();
    this.boostTime = 0;
    this.boostMult = 1;
    this.boostIgnoreOffroad = false;
    this.trickActive = false;
    this.slipstreamCharge = 0;
    this.slipstreamActive = false;
    this.driftVisualYaw = 0;
    this.freeGround();
    this.lastGroundY = this.position.y;
    this.safeT = this.trackT;
    this.cageGuard = Math.max(this.cageGuard, guard);
    this.swapCount++;
  }

  // ───────────────────────── Fusion ─────────────────────────

  /** S'accroche à `front` : son boost en cours sert aux deux. */
  hookTo(front: Kart): void {
    if (this.boostTime > 0) front.applyBoost(this.boostTime, this.boostMult);
    this.clearAilments();
    this.endDrift();
    this.trickActive = false;
    this.freeGround();
    this.towLift = 0;
    this.towGround = true;
    this.slipstreamCharge = 0;
    this.slipstreamActive = false;
    this.mate = front.mate = null;
    this.towedBy = front;
    front.towing = true;
    front.hitchHit = false;
  }

  /** Sol utilisable en (x, z), au niveau de `y` : sa hauteur, sinon null. */
  private levelGround(x: number, z: number, y: number): number | null {
    const g = this.track.sampleGround(x, z);
    return g && Math.abs(g.height - y) <= T.FUSION_LEVEL ? g.height : null;
  }

  /** Vrai sol sous ce kart, au niveau de `front` ? */
  groundedWith(front: Kart): boolean {
    return this.levelGround(this.position.x, this.position.z, front.position.y) !== null;
  }

  /** Place du kart tiré : mêmes murs que `step`, sol suivi, jamais dessous. `y` : hauteur du trajet du kart de devant à cet endroit. */
  towTo(x: number, y: number, z: number, yaw: number, dt: number): void {
    const f = this.towedBy;
    if (!f) return;
    this.position.x = x;
    this.position.z = z;
    let g = this.track.sampleGround(x, z);
    const p = this.track.project(this.position);
    const lat = (x - p.point.x) * -p.tangent.z + (z - p.point.z) * p.tangent.x;
    const limit = ((f.glideFlight && this.track.ramps[f.glideRamp]?.glide?.halfWidth) || this.track.wallHalfWidth) - T.KART_RADIUS;
    this.trackT = p.t;
    this.trackTangent.copy(p.tangent);
    this.lateral = lat;
    if (Math.abs(lat) > limit && (this.track.fall === undefined || g || f.glideFlight)) {
      this.lateral = limit * Math.sign(lat);
      this.position.x += -this.trackTangent.z * (this.lateral - lat);
      this.position.z += this.trackTangent.x * (this.lateral - lat);
      g = this.track.sampleGround(this.position.x, this.position.z);
    }
    const floor = g && g.height <= y + T.FUSION_LEVEL ? g.height : null;
    const on = f.grounded && floor !== null && floor >= y - T.FUSION_LEVEL;
    const base = on && floor !== null ? floor : y;
    if (on !== this.towGround) {
      this.towGround = on;
      this.towLift = this.position.y - base;
    } else this.towLift *= Math.exp(-T.FUSION_HEIGHT_RATE * dt);
    this.position.y = floor === null ? base + this.towLift : Math.max(floor, base + this.towLift);
    this.grounded = on && this.towLift < T.GROUND_SNAP;
    if (this.grounded && g) {
      this.onSurface = g.surface;
      this.surfaceGrip = g.grip ?? 1;
      this.surfaceSlide = g.slide ?? 0;
      this.surfaceSpeedMult = g.speedMult ?? 1;
      this.safeT = this.trackT;
      this.lastGroundY = this.position.y;
    }
    this.visualUp.lerp(this.grounded && g ? g.normal : UP, 1 - Math.exp(-T.VISUAL_ALIGN_RATE * dt)).normalize();
    const dy = yaw - this.yaw;
    this.yaw += Math.atan2(Math.sin(dy), Math.cos(dy));
    if (Math.abs(this.yaw) > Math.PI) {
      const turn = Math.PI * 2 * Math.sign(this.yaw);
      this.yaw -= turn;
      this.prevYaw -= turn;
    }
    this.speed = f.speed;
    this.speedKmh = f.speedKmh;
    this.currentMaxSpeed = f.currentMaxSpeed;
    this.verticalVel = f.verticalVel;
    this.airTime = f.airTime;
    this.velocity.set(Math.sin(this.yaw) * f.speed, 0, Math.cos(this.yaw) * f.speed);
    // Boost, drift, figures et parachute : l'un les fait, les deux les montrent.
    this.boostTime = f.boostTime;
    this.boostMult = f.boostMult;
    this.drift = f.drift;
    this.driftDir = f.driftDir;
    this.driftCharge = f.driftCharge;
    this.driftLevel = f.driftLevel;
    this.driftVisualYaw = f.driftVisualYaw;
    this.steer = f.steer;
    this.wheelSpin = f.wheelSpin;
    this.trickActive = f.trickActive;
    this.trickKind = f.trickKind;
    this.trickTime = f.trickTime;
    this.glideFlight = f.glideFlight;
    this.gliding = f.gliding;
    this.glideTime = f.glideTime;
    this.glideMax = f.glideMax;
    this.glidePitch = f.glidePitch;
    this.glideRamp = f.glideRamp;
  }

  /** Décroché : il roule seul, à la même vitesse, sans choc avec l'autre pendant un moment. */
  unhook(): void {
    const f = this.towedBy;
    if (!f) return;
    this.towedBy = null;
    f.towing = f.hitchHit = false;
    this.mate = f;
    f.mate = this;
    this.glideFlight = this.gliding = false;
    this.glideTime = this.glidePitch = 0;
    this.glideRamp = -1;
    this.trickActive = false;
    this.endDrift();
    this.boostTime = 0;
    this.boostMult = 1;
    this.boostIgnoreOffroad = false;
    if (!f.grounded) {
      this.grounded = this.hopActive = false;
      return;
    }
    if (!this.groundedWith(f)) this.position.copy(f.position); // au-dessus d'un trou : là où l'autre a du sol
    const y = this.levelGround(this.position.x, this.position.z, f.position.y);
    if (y !== null) this.position.y = y;
    this.freeGround();
  }

  /** Attelage replacé : posé sur la ligne centrale au paramètre `t`, relâché dans `time` s. */
  replaceAt(t: number, time: number): void {
    const p = this.track.project(this.track.centerline.getPointAt(clamp(t, 0, 1), _tmp));
    _tmp.copy(p.point);
    this.trackT = p.t;
    this.trackTangent.copy(p.tangent);
    this.reset(_tmp, Math.atan2(p.tangent.x, p.tangent.z));
    this.respawnTime = time;
    this.respawnCount++;
  }

  /** Retient le sol trouvé par la physique : l'affichage ne doit pas interroger la piste (repères de recherche, éclaboussures). */
  private noteGround(g: GroundHit | null): void {
    this.groundBelow = g ? g.height : NaN;
    if (g) this.groundUp.copy(g.normal);
  }

  private respawnStep(dt: number): void {
    const g = this.track.sampleGround(this.position.x, this.position.z);
    this.noteGround(g);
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
    if (fromRamp) this.startGlideFlight();
  }

  // ───────────────────────── Vol plané ─────────────────────────

  /** Au décollage d'un tremplin : arme le vol si le tremplin est marqué « vol » et pris dans le bon sens. */
  private startGlideFlight(): void {
    const ramp = this.track.ramps[this.lastRamp];
    if (!ramp?.glide) return;
    const v = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.velocity.x * ramp.forward.x + this.velocity.z * ramp.forward.z >= v * T.GLIDE_RAMP_MIN_DOT && this.armGlide())
      this.velocity.multiplyScalar(this.glideCoinMult() / this.coinSpeedMult);
  }

  /** Bonus de vitesse des pièces en vol. Retiré aussi de l'élan au décollage : les réceptions sont réglées sans pièces. */
  private glideCoinMult(): number {
    return 1 + (this.coinSpeedMult - 1) * T.GLIDE_COIN_SPEED_SHARE;
  }

  /** Initialise un vol depuis le tremplin `lastRamp`. */
  private armGlide(): boolean {
    const ramp = this.track.ramps[this.lastRamp];
    const glide = ramp?.glide;
    if (!ramp || !glide) return false;
    this.glideFlight = true;
    this.glideSpent = false;
    this.glideTime = 0;
    this.glidePitch = 0;
    this.glidePosture = 0;
    this.glideRamp = this.lastRamp;
    this.glideMax = Math.min(T.GLIDE_MAX_TIME, glide.maxTime ?? T.GLIDE_MAX_TIME);
    this.glideStartT = this.trackT;
    const d = glide.landingT - this.trackT;
    // Distance signée (|d| ≤ un demi-tour) : un kart distant peut être armé après le début de l'atterrissage.
    this.glideStartDist = this.glideToLanding = (d - Math.round(d)) * this.track.length;
    this.track.centerline.getPointAt(clamp(glide.landingT, 0, 1), _tmp);
    this.glideFloorY = Math.min(ramp.position.y, _tmp.y) - T.GLIDE_FALL_DEPTH;
    this.ringMask = 0;
    return true;
  }

  /** Le tremplin le plus proche est-il un tremplin « vol » ? */
  private onGlideRamp(): boolean {
    this.rampLaunchUp();
    return !!this.track.ramps[this.lastRamp]?.glide;
  }

  private openGlide(driftHeld: boolean): void {
    this.gliding = true;
    this.glideArmed = !driftHeld;
    this.endDrift();
    this.driftHeld = false;
    this.trickEligible = false;
    this.queuedTrick = null;
    this.glideOpenCount++;
  }

  private closeGlide(reason: GlideCloseReason): void {
    this.glideSpent = true;
    this.glidePosture = 0;
    if (!this.gliding) return;
    this.gliding = false;
    this.lastGlideClose = reason;
    this.glideCloseCount++;
  }

  /** Parachute refermé avant le sol (choc, durée max, dépassement). */
  get glideClosed(): boolean {
    return this.glideFlight && this.glideSpent;
  }

  /** Réseau : adopte l'état de vol de l'hôte (kart distant, ou kart prédit recalé). Compteurs mis à jour sur les fronts. */
  syncGlide(flight: boolean, open: boolean, spent: boolean, time: number, pitch: number, ramp: number): void {
    if (!flight) {
      if (this.glideFlight) {
        if (this.grounded && this.respawnTime <= 0) this.glideLandCount++;
        this.endGlide('sync');
      }
      return;
    }
    if (!this.glideFlight || this.glideRamp !== ramp) {
      this.lastRamp = ramp;
      if (!this.armGlide()) return;
    }
    if (open && !this.gliding) this.openGlide(true);
    else if (!open && this.gliding) this.closeGlide('sync');
    this.glideSpent = spent;
    this.glideTime = time;
    this.glidePitch = pitch;
  }

  /** Fin du vol (sol ou replacement). */
  private endGlide(reason: GlideCloseReason): void {
    if (!this.glideFlight) return;
    this.closeGlide(reason);
    this.glideFlight = false;
    this.glideToLanding = 0;
    this.glidePitch = 0;
  }

  /** Perte de contrôle en vol : le parachute se ferme (ou ne s'ouvrira pas) et la figure est perdue. */
  private glideHit(): void {
    if (!this.glideFlight) return;
    this.closeGlide('hit');
    this.trickCount = 0;
  }

  /** Parachute ouvert : posture, vitesse, lacet. La trajectoire suit le nez avec un léger retard. */
  private glideMove(dt: number, input: KartInput, base: number): void {
    if (!input.drift) this.glideArmed = true;
    this.glidePosture = glidePosture(input.drift, input.brake, this.glideArmed);
    this.glidePitch = stepGlidePitch(this.glidePitch, this.glidePosture, dt);
    this.yaw -= this.steer * T.GLIDE_TURN_RATE * glideTurnMult(this.glidePitch) * dt;
    _fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    _right.set(-_fwd.z, 0, _fwd.x);
    const mult = glideSpeedMult(this.glidePitch);
    const target = base * (this.boostTime > 0 ? Math.max(mult, Math.min(this.boostMult, T.GLIDE_BOOST_MULT_MAX)) : mult);
    this.currentMaxSpeed = target;
    const lat = this.velocity.dot(_right) * Math.exp(-T.GLIDE_LATERAL_GRIP * dt);
    const v = stepGlideSpeed(this.velocity.dot(_fwd), target, dt);
    this.velocity.copy(_fwd).multiplyScalar(v).addScaledVector(_right, lat);
  }

  /** Anneaux traversés entre `prevPosition` et `position` (une fois par vol et par anneau). */
  private checkAirRings(): void {
    const rings = this.track.airRings;
    if (!rings) return;
    const a = this.prevPosition;
    const b = this.position;
    for (let i = 0; i < rings.length && i < T.GLIDE_RINGS_MAX; i++) {
      if (this.ringMask & (1 << i)) continue;
      const { position: c, forward: f, radius } = rings[i];
      const ya = a.y + T.GLIDE_RING_KART_Y - c.y;
      const yb = b.y + T.GLIDE_RING_KART_Y - c.y;
      const d0 = (a.x - c.x) * f.x + ya * f.y + (a.z - c.z) * f.z;
      const d1 = (b.x - c.x) * f.x + yb * f.y + (b.z - c.z) * f.z;
      if (d0 >= 0 || d1 < 0) continue;
      const k = d0 / (d0 - d1);
      const x = a.x + (b.x - a.x) * k - c.x;
      const y = ya + (yb - ya) * k;
      const z = a.z + (b.z - a.z) * k - c.z;
      const r = radius + T.GLIDE_RING_MARGIN;
      if (x * x + y * y + z * z > r * r) continue;
      this.ringMask |= 1 << i;
      this.airRingCount++;
      this.setBoost(T.GLIDE_RING_BOOST_DURATION, T.GLIDE_RING_BOOST_MULT);
    }
  }

  /**
   * Après la projection sur la piste : distance à l'atterrissage, dépassement, changement de portion.
   * Renvoie true si le vol est raté (replacement à faire).
   */
  private glideProgress(prevT: number): boolean {
    const L = this.track.length;
    let step = this.trackT - prevT;
    step -= Math.round(step);
    let d = this.trackT - this.glideStartT;
    d -= Math.round(d);
    this.glideToLanding = this.glideStartDist - d * L;
    const past = -this.glideToLanding;
    if (Math.abs(step) * L > T.GLIDE_MAX_STEP_DIST && (past > T.GLIDE_OVERSHOOT_MAX || past < -this.glideStartDist - T.GLIDE_MAX_STEP_DIST)) return true;
    if (past > T.GLIDE_OVERSHOOT_MAX) this.closeGlide('overshoot');
    return false;
  }

  /** Atterrissage d'un vol : boost si le nez suit la vitesse et la piste. Le meilleur boost l'emporte (setBoost). */
  private landGlide(): void {
    const closed = this.glideSpent && !this.gliding ? this.lastGlideClose : 'land';
    const flew = this.glideTime >= T.GLIDE_LAND_MIN_TIME && (closed === 'land' || closed === 'timeout');
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const v = Math.hypot(this.velocity.x, this.velocity.z);
    const tan = this.trackTangent;
    this.lastGlideAligned =
      flew &&
      this.spinoutTime <= 0 &&
      this.slipTime <= 0 &&
      this.velocity.x * fx + this.velocity.z * fz >= v * Math.cos(T.GLIDE_LAND_ALIGN_VELOCITY) &&
      tan.x * fx + tan.z * fz >= Math.cos(T.GLIDE_LAND_ALIGN_TRACK) * Math.hypot(tan.x, tan.z);
    this.glideLandCount++;
    if (this.lastGlideAligned) {
      this.glideAlignedCount++;
      this.setBoost(T.GLIDE_LAND_BOOST_DURATION, T.GLIDE_LAND_BOOST_MULT);
    }
    this.endGlide('land');
  }

  /** Instantané complet (tests, outils). Alloue : hors boucle chaude. */
  getState(): KartState {
    const scalars: Record<string, number | boolean | string | null> = {};
    const vectors: Record<string, readonly [number, number, number]> = {};
    for (const [k, v] of Object.entries(this)) {
      if (v instanceof Vector3) vectors[k] = [v.x, v.y, v.z];
      else if (v === null || typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') scalars[k] = v;
    }
    return { scalars, vectors };
  }

  /** Restaure un instantané pris sur un kart de mêmes stats et du même circuit. */
  setState(s: KartState): void {
    const self = this as unknown as Record<string, unknown>;
    for (const k in s.vectors) (self[k] as Vector3).set(...s.vectors[k]);
    for (const k in s.scalars) self[k] = s.scalars[k];
  }

  private rampLaunchUp(): number {
    if (this.padLaunch > 0) {
      this.lastRamp = -1;
      return this.padLaunch / T.DIFFICULTY_SPEED_MULT[this.difficulty];
    }
    let best = T.RAMP_DEFAULT_LAUNCH_UP;
    let bestD = T.RAMP_SEARCH_RADIUS * T.RAMP_SEARCH_RADIUS;
    const ramps = this.track.ramps;
    this.lastRamp = -1;
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      const dx = r.position.x - this.position.x;
      const dz = r.position.z - this.position.z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = r.launchUp;
        this.lastRamp = i;
      }
    }
    return best;
  }

  private land(groundY: number): void {
    const impact = -this.verticalVel;
    this.grounded = true;
    this.position.y = groundY;
    this.hopActive = false;
    if (this.bassHop) {
      this.bassHop = false;
      this.setBoost(T.BASS_BOOST_DURATION, T.BASS_BOOST_MULT);
    }
    if (this.airTime > 0.4) {
      this.landingCount++;
      this.lastLandingSpeed = impact;
    }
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
    if (this.glideFlight) this.landGlide();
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
    this.groundBelow = NaN;
    const input = this.effectiveInput(rawInput);
    this.prevPosition.copy(this.position);
    this.prevYaw = this.yaw;
    this.tickPowers(dt);
    if (this.protectTime > 0) this.protectTime = Math.max(0, this.protectTime - dt);
    if (this.pushedTime > 0) this.pushedTime = Math.max(0, this.pushedTime - dt);
    if (this.returning) {
      this.prevDriftBtn = input.drift;
      this.prevTrickBtn = input.trick;
      this.returnStep(dt);
      return;
    }
    if (this.respawnTime > 0) {
      this.prevDriftBtn = input.drift;
      this.prevTrickBtn = input.trick;
      this.respawnStep(dt);
      return;
    }
    if (this.cageGuard > 0) this.cageGuard = Math.max(0, this.cageGuard - dt);
    if (this.towedBy) return; // placé par `towTo`, une fois l'autre kart avancé
    if (this.rocketTime > 0) {
      this.prevDriftBtn = input.drift;
      this.prevTrickBtn = input.trick;
      this.rocketStep(dt);
      return;
    }
    if (this.cageTime > 0) {
      this.prevDriftBtn = input.drift;
      this.prevTrickBtn = input.trick;
      this.cageStep(dt, input);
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
    const star = this.starTime > 0;
    const offroad = this.onSurface === 'offroad' && !star && !(this.boostIgnoreOffroad && this.boostTime > 0);

    // ── Drift : hop, démarrage, charge, relâchement ──
    if (this.grounded) {
      if (driftPressed && this.drift === 'none' && !this.hopActive && !(this.onSurface === 'ramp' && this.onGlideRamp())) {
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
        if (lvl > 0 && (this.grounded || this.bassHop)) {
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
        this.driftCharge += T.DRIFT_CHARGE_RATE * (1 + steerK) * surf * (this.driftChargeTime > 0 ? this.driftChargeK : 1) * dt;
        this.driftLevel =
          this.driftCharge >= T.DRIFT_LEVEL3 ? 3 : this.driftCharge >= T.DRIFT_LEVEL2 ? 2 : this.driftCharge >= T.DRIFT_LEVEL1 ? 1 : 0;
      }
    }

    if (this.track.bass) fwdSpeed *= this.bassStep(this.track.bass, dt, driftPressed || trickPressed, star);

    // ── Figures ──
    const maxTricks = this.glideFlight ? T.GLIDE_TRICK_MAX : T.TRICK_MAX_CHAIN;
    if (!this.grounded && trickPressed && this.trickEligible && this.tricksStarted < maxTricks) {
      const kind = this.resolveTrickKind(input);
      if (!this.trickActive) this.startTrick(kind);
      else if (this.queuedTrick === null && this.tricksStarted < maxTricks && this.trickTime >= T.TRICK_DURATION * T.TRICK_CHAIN_WINDOW) this.queuedTrick = kind;
    }
    this.sinceTrickEnd += dt;
    if (this.trickActive) {
      this.trickTime += dt;
      if (this.trickTime >= T.TRICK_DURATION) {
        this.trickActive = false;
        this.trickCount++;
        this.sinceTrickEnd = 0;
        if (this.queuedTrick !== null && this.tricksStarted < maxTricks) {
          const q = this.queuedTrick;
          this.queuedTrick = null;
          this.startTrick(q);
        }
      }
    }

    // ── Vol plané : ouverture automatique, une fois la figure terminée ──
    if (this.glideFlight && !this.glideSpent && !this.gliding && !this.trickActive && this.airTime >= T.GLIDE_OPEN_DELAY - 1e-9)
      this.openGlide(input.drift);

    // ── Longitudinal ──
    const boosting = this.boostTime > 0;
    const base =
      this.vmax *
      this.externalSpeedMult *
      (this.glideFlight ? this.glideCoinMult() : this.coinSpeedMult) *
      (star ? Math.max(1, this.surfaceSpeedMult) : this.surfaceSpeed()) *
      (star && !this.glideFlight ? T.STAR_SPEED_MULT : 1) *
      (this.slowTime > 0 ? this.slowMult : 1) *
      (this.riseTime > 0 && !this.glideFlight ? this.riseK : 1) *
      (this.towing && !this.glideFlight ? T.FUSION_SPEED_MULT : 1) *
      (this.slipstreamActive ? T.SLIPSTREAM_VMAX_MULT : 1);
    let target = boosting
      ? base * this.boostMult * (offroad ? T.OFFROAD_BOOST_MULT : 1)
      : base * (offroad ? T.OFFROAD_SPEED_MULT : 1);
    if (this.capTime > 0 && !star && !this.glideFlight) target = Math.min(target, this.capV);
    if (this.mire < 1) target = Math.min(target, this.vmax * this.mire);
    this.currentMaxSpeed = target;
    // Part de l'élan que la rotation n'emporte pas : tout avec un pouvoir de glisse, une part sur sol mouillé, rien sinon.
    const gentle = this.gentle();
    const slide = this.gripTime > 0 ? 1 : star ? 0 : gentle * this.surfaceSlide * (this.drift === 'drifting' ? T.STORM_SLIDE_DRIFT : 1);
    if (this.grounded) {
      const throttle = clamp(input.throttle, 0, 1);
      const brake = clamp(input.brake, 0, 1);
      if (this.spinoutTime > 0) {
        const s = Math.sign(fwdSpeed);
        fwdSpeed = s * Math.max(0, Math.abs(fwdSpeed) - T.SPINOUT_DECEL * dt);
      } else if (boosting && fwdSpeed < target) {
        fwdSpeed = Math.min(target, fwdSpeed + T.BOOST_ACCEL * dt);
      } else if (fwdSpeed > target) {
        const decel = this.mire < 1 ? T.HARD_TRAP_DECEL : T.OVERSPEED_DECEL + (offroad ? T.OFFROAD_EXTRA_DECEL : 0);
        fwdSpeed = Math.max(target, fwdSpeed - decel * dt);
      } else if (brake > 0.05 && fwdSpeed > 0.3) {
        fwdSpeed = Math.max(0, fwdSpeed - T.BRAKE_DECEL * brake * dt);
      } else if (brake > 0.05 && throttle < 0.05) {
        fwdSpeed = Math.max(-T.REVERSE_MAX_SPEED, fwdSpeed - T.REVERSE_ACCEL * brake * dt);
      } else if (throttle > 0.05 && fwdSpeed > -0.5) {
        const u = clamp(fwdSpeed / target, 0, 1);
        fwdSpeed = Math.min(target, fwdSpeed + this.accel * (star ? T.STAR_ACCEL_MULT : 1) * throttle * (1 - u * u) * dt);
      } else if (throttle > 0.05) {
        // en marche arrière : on freine d'abord
        fwdSpeed = Math.min(0, fwdSpeed + T.BRAKE_DECEL * throttle * dt);
      } else {
        const s = Math.sign(fwdSpeed);
        fwdSpeed = s * Math.max(0, Math.abs(fwdSpeed) - T.COAST_DECEL * dt);
      }
      let grip = this.drift === 'drifting' ? T.LATERAL_GRIP_DRIFT : offroad ? T.LATERAL_GRIP_OFFROAD : T.LATERAL_GRIP_ROAD;
      const hold = gentle < 1 && this.surfaceGrip < 1 ? 1 - (1 - this.surfaceGrip) * gentle : this.surfaceGrip;
      grip *= star ? Math.max(1, hold) : hold;
      if (this.gripTime > 0) grip *= this.gripMult;
      if (this.slipTime > 0) grip *= T.SLIP_GRIP_MULT;
      const lat0 = latSpeed;
      latSpeed *= Math.exp(-grip * dt);
      // Adhérence réduite : la glissade dévie le kart sans le freiner (l'élan latéral perdu repart vers l'avant).
      if (slide > 0) fwdSpeed = (fwdSpeed < 0 ? -1 : 1) * Math.sqrt(fwdSpeed * fwdSpeed + lat0 * lat0 - latSpeed * latSpeed);
    }

    // ── Lacet ──
    const speedFactor = clamp(absSpeed / T.TURN_FULL_SPEED, 0, 1) * (this.wobbleTime > this.bassShake + 1e-6 ? T.TRICK_FAIL_STEER_MULT : 1);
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
    if (this.gliding) this.glideMove(dt, input, base);
    else this.yaw += yawRate * dt;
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
    if (this.gliding) {
      // déjà fait par glideMove
    } else if (this.grounded) {
      if (slide > 0) {
        // Adhérence réduite : le kart garde son élan au lieu de l'emporter dans sa rotation, il glisse vers l'extérieur.
        const c = Math.cos(yawRate * dt * slide);
        const s = Math.sin(yawRate * dt * slide);
        const f = fwdSpeed;
        fwdSpeed = f * c - latSpeed * s;
        latSpeed = latSpeed * c + f * s;
      }
      this.velocity.copy(_fwd).multiplyScalar(fwdSpeed).addScaledVector(_right, latSpeed);
    } else {
      // En l'air : on garde la quantité de mouvement, la rotation ne fait que tourner le visuel/cap.
      _tmp.copy(_fwd).multiplyScalar(fwdSpeed).addScaledVector(_right, latSpeed);
      this.velocity.lerp(_tmp, 0.5);
    }
    this.velocity.y = 0;

    // ── Intégration horizontale ──
    this.position.addScaledVector(this.velocity, dt);
    if (this.track.storm && this.grounded && !star && this.protectTime <= 0) this.windDrift(this.track.storm, absSpeed, dt);

    // ── Vertical / sol ──
    const g = this.track.sampleGround(this.position.x, this.position.z);
    this.noteGround(g);
    if (this.grounded) {
      const wasRamp = this.onSurface === 'ramp';
      if (!g) {
        // Lèvre d'un tremplin posée au bord d'un trou : le saut part comme sur une route.
        if (this.track.fall && wasRamp && fwdSpeed > 3) {
          this.takeOff(Math.max(this.slopeVel, this.rampLaunchUp()), true);
          this.position.y += this.verticalVel * dt;
        } else this.takeOff(0, false);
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
          this.surfaceSlide = g.slide ?? 0;
          this.surfaceSpeedMult = g.speedMult ?? 1;
          this.padLaunch = g.launchUp ?? 0;
        }
      }
    } else {
      if (this.gliding) {
        this.verticalVel = stepGlideVertical(this.verticalVel, glideSink(this.glidePitch, this.vmax), dt);
        this.glideTime += dt;
        if (this.glideTime >= this.glideMax - 1e-9) this.closeGlide('timeout');
      } else this.verticalVel -= T.GRAVITY * dt;
      this.position.y += this.verticalVel * dt;
      this.airTime += dt;
      if (this.track.fall && this.fellOff(g ? g.height : null)) {
        this.beginReturn(false);
        return;
      }
      if (this.glideFlight) {
        this.checkAirRings();
        // Face d'un palier, atterrissage hors des murs, chute dans le vide : vol raté.
        const wall = this.track.wallHalfWidth - T.KART_RADIUS + T.GLIDE_LAND_WALL_MARGIN;
        const failed = g
          ? this.position.y < g.height && (this.position.y < g.height - T.GLIDE_STEP_UP_MAX || Math.abs(this.lateral) > wall)
          : this.position.y < this.glideFloorY;
        if (failed) {
          this.resetToTrack();
          return;
        }
      }
      if (!this.trickEligible && !this.hopActive && !this.glideFlight && this.airTime >= T.TRICK_MIN_AIRTIME) this.trickEligible = true;
      const snapped = this.hopActive && !!g && g.surface === 'ramp' && this.position.y <= g.height + T.GLIDE_RAMP_SNAP && this.onGlideRamp();
      if (g && (snapped || (this.position.y <= g.height && this.verticalVel <= 0))) {
        this.onSurface = g.surface;
        this.surfaceGrip = g.grip ?? 1;
        this.surfaceSlide = g.slide ?? 0;
        this.surfaceSpeedMult = g.speedMult ?? 1;
        this.land(g.height);
        if (g.surface === 'boost') {
          this.setBoost(T.BOOST_PAD_DURATION, T.BOOST_PAD_MULT);
          this.boostPadCount++;
        }
      } else if (this.position.y < -60 || (!g && !this.glideFlight && this.position.y < this.lastGroundY - T.OOB_FALL_DEPTH)) {
        // Hors-limites (DESIGN §6) : chute hors du monde → drone de presse.
        this.resetToTrack();
        return;
      }
    }

    // ── Murs ──
    const proj = this.track.project(this.position);
    const prevT = this.trackT;
    this.trackT = proj.t;
    this.trackTangent.copy(proj.tangent);
    if (this.glideFlight && this.glideProgress(prevT)) {
      this.resetToTrack();
      return;
    }
    _right.set(-proj.tangent.z, 0, proj.tangent.x);
    _tmp.subVectors(this.position, proj.point);
    _tmp.y = 0;
    const lat = _tmp.dot(_right);
    this.lateral = lat;
    const limit = ((this.glideFlight && this.track.ramps[this.glideRamp]?.glide?.halfWidth) || this.track.wallHalfWidth) - T.KART_RADIUS;
    const wallContact = Math.abs(lat) >= limit - T.OOB_WALL_TOUCH;
    // Au-dessus du vide, aucun mur invisible : le kart tombe.
    const openEdge = this.track.fall !== undefined && !g && !this.glideFlight;
    if (this.track.halfWidthAt) this.bumpLateralMult = this.track.halfWidthAt(this.trackT) <= T.NARROW_HALF_WIDTH + 1e-6 ? T.NARROW_BUMP_MULT : 1;
    if (Math.abs(lat) > limit && !openEdge) {
      const side = lat > 0 ? 1 : -1;
      this.lateral = limit * side;
      this.position.addScaledVector(_right, (limit - Math.abs(lat)) * side);
      const vn = this.velocity.dot(_right) * side;
      if (this.glideFlight && vn > T.GLIDE_WALL_CRASH_SPEED) {
        this.resetToTrack();
        return;
      }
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
    if (this.grounded) {
      this.lastGroundY = this.position.y;
      this.safeT = this.trackT;
    }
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
      if (this.slowTime === 0) {
        this.slowMult = 1;
        this.slowFull = false;
      }
    }
    if (this.gripTime > 0) {
      this.gripTime = Math.max(0, this.gripTime - dt);
      if (this.gripTime === 0) this.gripMult = 1;
    }
    if (this.stallTime > 0) this.stallTime = Math.max(0, this.stallTime - dt);
    if (star) this.starTime = Math.max(0, this.starTime - dt);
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
    const dvTarget =
      this.drift === 'drifting'
        ? -this.driftDir * (T.DRIFT_VISUAL_ANGLE + T.DRIFT_VISUAL_ANGLE_RANGE * clamp(this.steer * this.driftDir, -1, 1))
        : 0;
    this.driftVisualYaw = damp(this.driftVisualYaw, dvTarget, 9, dt);
    this.wheelSpin = (this.wheelSpin + (this.speed / T.WHEEL_RADIUS) * dt) % (Math.PI * 2);
  }

  /**
   * Vague de basses : fonction de la position du kart et du front (`stepObstacles`), donc identique chez l'hôte et chez
   * l'invité qui prédit. Bien prise (dérapage en cours, ou saut demandé à temps) : petit bond, boost à l'atterrissage.
   * Mal prise : le kart tremble. Un kart lancé par un tremplin passe au-dessus. Rend le facteur à appliquer à la vitesse.
   */
  private bassStep(bass: TrackBass, dt: number, pressed: boolean, star: boolean): number {
    const gentle = this.assisted || this.difficulty === '50cc';
    if (this.bassShake > 0) this.bassShake = Math.max(0, this.bassShake - dt);
    if (this.bassCooldown > 0) this.bassCooldown = Math.max(0, this.bassCooldown - dt);
    this.bassReady = pressed ? (gentle ? T.BASS_EARLY_GENTLE : T.BASS_EARLY) : Math.max(0, this.bassReady - dt);
    const low = this.grounded || this.hopActive;
    if (this.bassLate > 0) {
      this.bassLate = Math.max(0, this.bassLate - dt);
      if (pressed && low) this.bassLift();
      else if (this.bassLate === 0 && low) {
        this.bassShake = T.BASS_SHAKE_TIME;
        this.wobbleTime = Math.max(this.wobbleTime, T.BASS_SHAKE_TIME);
        this.bassBadCount++;
        if (!gentle) return T.BASS_SHAKE_SPEED_MULT;
      }
      return 1;
    }
    if (this.bassCooldown > 0 || !low || star || this.untouchable || this.protectTime > 0) return 1;
    for (let i = 0; i < bass.waves.length; i++) {
      const w = bass.waves[i];
      if (w.front < 0 || this.trackT < w.from || this.trackT > w.to) continue;
      const d = Math.hypot(this.position.x - w.x, this.position.z - w.z);
      if (Math.abs(d - w.front) > T.BASS_HALF_BAND) continue;
      this.bassCooldown = T.BASS_COOLDOWN;
      if (this.drift === 'drifting' || this.bassReady > 0) this.bassLift();
      else this.bassLate = gentle ? T.BASS_LATE_GENTLE : T.BASS_LATE;
      break;
    }
    return 1;
  }

  private bassLift(): void {
    this.bassLate = this.bassReady = 0;
    this.bassGoodCount++;
    this.bassHop = this.hopActive = true; // `hopActive` : un petit bond n'ouvre pas les figures
    this.grounded = false;
    this.verticalVel = T.BASS_HOP;
    this.airTime = 0;
  }

  /** Part gardée du vent et de la glisse : entière, sauf en 50cc ou avec une aide si le circuit l'adoucit (`TrackStorm.gentle`). */
  private gentle(): number {
    const g = this.track.storm?.gentle;
    return g !== undefined && (this.assisted || this.difficulty === '50cc') ? g : 1;
  }

  /** Vitesse sur la surface courante ; l'eau d'un tronçon inondé freine moins en 50cc ou avec une aide (`TrackFlood.gentle`). */
  private surfaceSpeed(): number {
    const m = this.surfaceSpeedMult;
    const f = this.track.flood;
    if (!f || m >= 1 || this.onSurface !== 'water' || !(this.assisted || this.difficulty === '50cc')) return m;
    return Number.isNaN(f.laneAt(this.trackT)) ? m : 1 - (1 - m) * f.gentle;
  }

  /** Tempête : la rafale fait dériver le kart en travers de la route, sans toucher à son élan ni à son cap. */
  private windDrift(storm: TrackStorm, speed: number, dt: number): void {
    if (storm.force <= 0) return;
    const rx = -this.trackTangent.z;
    const rz = this.trackTangent.x;
    const d = (storm.windX * rx + storm.windZ * rz) * storm.exposure(this.trackT) * Math.min(1, speed / T.STORM_WIND_FULL_SPEED) * this.gentle() * dt;
    this.position.x += rx * d;
    this.position.z += rz * d;
  }

  /**
   * En ligne, kart conduit ailleurs : seuls position, cap, vitesse et drapeaux arrivent. On en déduit ici ce que `step`
   * calcule pour l'image (volant, angle de drift, roues, pente, figure). Aucun effet sur la course.
   */
  stepRemoteVisual(dt: number): void {
    this.groundBelow = NaN;
    let dy = this.yaw - this.prevYaw;
    if (dy > Math.PI) dy -= Math.PI * 2;
    else if (dy < -Math.PI) dy += Math.PI * 2;
    const drifting = this.drift === 'drifting';
    const turning = !drifting && Math.abs(this.speed) > 1;
    const want = turning ? clamp((-dy / dt / T.TURN_RATE_HIGH) * Math.sign(this.speed), -1, 1) : 0;
    this.steer = damp(this.steer, want, T.STEER_RESPONSE, dt);
    this.driftVisualYaw = damp(this.driftVisualYaw, drifting ? -this.driftDir * T.DRIFT_VISUAL_ANGLE : 0, 9, dt);
    this.wheelSpin = (this.wheelSpin + (this.speed / T.WHEEL_RADIUS) * dt) % (Math.PI * 2);
    this.trickTime = this.trickActive ? this.trickTime + dt : 0;
    // Pente lue sur le trajet : interroger la piste ici aurait des effets (repères de recherche, éclaboussures).
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const run = (this.position.x - this.prevPosition.x) * fx + (this.position.z - this.prevPosition.z) * fz;
    const slope = !this.grounded ? 0 : Math.abs(run) > 2 * dt ? clamp((this.position.y - this.prevPosition.y) / run, -0.5, 0.5) : null;
    if (slope !== null) this.visualUp.lerp(_tmp.set(-slope * fx, 1, -slope * fz).normalize(), 1 - Math.exp(-T.VISUAL_ALIGN_RATE * dt)).normalize();
  }

  /** Applique les altérations (culbute, glissade, calage) à l'input sans modifier celui de l'appelant. */
  private effectiveInput(raw: KartInput): KartInput {
    // En vol plané, le bouton de drift fait piquer : Fou rire n'y touche pas.
    const noDrift = this.driftBanTime > 0 && !this.glideFlight && raw.drift;
    if (this.spinoutTime <= 0 && this.slipTime <= 0 && this.stallTime <= 0 && !noDrift) return raw;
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
    if (noDrift) o.drift = false;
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
