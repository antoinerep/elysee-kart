/**
 * Replay — écriture d'un échantillon depuis un kart physique, et « kart de lecture » : objet léger exposant les
 * champs lus par `KartModel.update`, `HeadLook` et `Particles.emitFor`, rempli depuis un échantillon interpolé.
 * Zéro allocation (vecteurs / quaternions temporaires de module).
 */
import * as THREE from 'three';
import type { SurfaceType, TrickKind } from '../core/types';
import type { KartVisualState } from '../render/KartModel';
import type { ParticleKart } from '../fx/Particles';
import { TRICK_KINDS } from '../ghost/GhostData';
import { F, FL_AIR, FL_BOOST, FL_DRIFT_L, FL_DRIFT_R, FL_GLIDE, FL_OFFROAD, FL_SLIPSTREAM, FL_TRICK_MASK, FL_TRICK_SHIFT, STRIDE } from './ReplayBuffer';

/** État physique lu à l'enregistrement (implémenté par `physics/Kart`). */
export interface ReplaySource {
  readonly position: THREE.Vector3;
  readonly velocity: THREE.Vector3;
  readonly visualUp: THREE.Vector3;
  readonly yaw: number;
  readonly suspension: number;
  readonly driftVisualYaw: number;
  readonly spinAngle: number;
  readonly steer: number;
  readonly driftDir: number;
  readonly driftLevel: number;
  readonly trickProgress: number;
  readonly trickActive: boolean;
  readonly trickKind: TrickKind;
  readonly wobbleTime: number;
  readonly slipTime: number;
  readonly speed: number;
  readonly boostTime: number;
  readonly drifting: boolean;
  readonly airborne: boolean;
  readonly slipstreamActive: boolean;
  readonly onSurface: SurfaceType;
  readonly miniTurboCount: number;
  readonly lastMiniTurboLevel: number;
  readonly landingBoostCount: number;
  readonly boostPadCount: number;
  readonly hitCount: number;
  readonly bumpCount: number;
  readonly slipstreamBoostCount: number;
  readonly spinoutTime: number;
  readonly slowTime: number;
  readonly gliding?: boolean;
}

const UP = new THREE.Vector3(0, 1, 0);
const _qYaw = new THREE.Quaternion();
const _qAlign = new THREE.Quaternion();
const _q = new THREE.Quaternion();
/** Rayon de roue visuel pour la rotation des roues en replay (m). */
const WHEEL_RADIUS = 0.3;

/** Écrit l'échantillon du kart `k` dans `d[o .. o + STRIDE)`. */
export function writeSample(d: Float32Array, o: number, k: ReplaySource, shieldTime: number): void {
  d[o + F.PX] = k.position.x;
  d[o + F.PY] = k.position.y;
  d[o + F.PZ] = k.position.z;
  _qYaw.setFromAxisAngle(UP, k.yaw);
  _qAlign.setFromUnitVectors(UP, k.visualUp);
  _q.multiplyQuaternions(_qAlign, _qYaw);
  d[o + F.QX] = _q.x;
  d[o + F.QY] = _q.y;
  d[o + F.QZ] = _q.z;
  d[o + F.QW] = _q.w;
  d[o + F.YAW] = k.yaw;
  d[o + F.SUSP] = k.suspension;
  d[o + F.DRIFT_YAW] = k.driftVisualYaw;
  d[o + F.SPIN] = k.spinAngle;
  d[o + F.STEER] = k.steer;
  d[o + F.DRIFT_DIR] = k.driftDir;
  d[o + F.TRICK_P] = k.trickProgress;
  d[o + F.WOBBLE] = k.wobbleTime;
  d[o + F.SLIP] = k.slipTime;
  d[o + F.SPEED] = k.speed;
  d[o + F.VX] = k.velocity.x;
  d[o + F.VZ] = k.velocity.z;
  d[o + F.BOOST] = k.boostTime;
  d[o + F.SPINOUT] = k.spinoutTime;
  d[o + F.SLOW] = k.slowTime;
  d[o + F.SHIELD] = shieldTime;
  let fl = 0;
  if (k.drifting) fl |= k.driftDir < 0 ? FL_DRIFT_L : FL_DRIFT_R;
  if (k.boostTime > 0) fl |= FL_BOOST;
  if (k.trickActive) fl |= (TRICK_KINDS.indexOf(k.trickKind) + 1) << FL_TRICK_SHIFT;
  if (k.airborne) fl |= FL_AIR;
  if (k.slipstreamActive) fl |= FL_SLIPSTREAM;
  if (k.onSurface === 'offroad') fl |= FL_OFFROAD;
  if (k.gliding) fl |= FL_GLIDE;
  d[o + F.FLAGS] = fl;
  d[o + F.DRIFT_LVL] = k.driftLevel;
  d[o + F.MINI] = k.miniTurboCount;
  d[o + F.MINI_LVL] = k.lastMiniTurboLevel;
  d[o + F.LAND_BOOST] = k.landingBoostCount;
  d[o + F.PADS] = k.boostPadCount;
  d[o + F.HITS] = k.hitCount;
  d[o + F.BUMPS] = k.bumpCount;
  d[o + F.SLIP_BOOSTS] = k.slipstreamBoostCount;
}

/** Kart « fantôme de replay » : rempli par `apply`, lu par le visuel (modèle, regard, particules). */
export class ReplayKartView implements KartVisualState, ParticleKart {
  readonly sample = new Float32Array(STRIDE);
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  readonly visualUp = new THREE.Vector3(0, 1, 0);
  readonly quaternion = new THREE.Quaternion();
  yaw = 0;
  suspension = 0;
  driftVisualYaw = 0;
  spinAngle = 0;
  wobbleTime = 0;
  slipTime = 0;
  trickProgress = 0;
  trickActive = false;
  trickKind: TrickKind = 'frontflip';
  wheelSpin = 0;
  steer = 0;
  speed = 0;
  drifting = false;
  driftDir = 0;
  driftLevel = 0;
  grounded = true;
  boostTime = 0;
  onSurface: SurfaceType = 'road';
  slipstreamActive = false;
  gliding = false;
  landingBoostCount = 0;
  miniTurboCount = 0;
  lastMiniTurboLevel = 0;
  boostPadCount = 0;
  hitCount = 0;
  bumpCount = 0;
  slipstreamBoostCount = 0;
  spinoutTime = 0;
  slowTime = 0;
  shieldTime = 0;

  /** Recopie `this.sample` (rempli par `ReplayBuffer.sample`) ; `dt` = temps de replay écoulé (roues). */
  apply(dt: number): void {
    const s = this.sample;
    this.position.set(s[F.PX], s[F.PY], s[F.PZ]);
    this.quaternion.set(s[F.QX], s[F.QY], s[F.QZ], s[F.QW]);
    // up visuel = q · (0, 1, 0) (le cap tourne autour de Y et ne change pas « up »)
    const qx = s[F.QX];
    const qy = s[F.QY];
    const qz = s[F.QZ];
    const qw = s[F.QW];
    this.visualUp.set(2 * (qx * qy - qw * qz), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz + qw * qx));
    this.yaw = s[F.YAW];
    this.suspension = s[F.SUSP];
    this.driftVisualYaw = s[F.DRIFT_YAW];
    this.spinAngle = s[F.SPIN];
    this.steer = s[F.STEER];
    this.driftDir = s[F.DRIFT_DIR];
    this.wobbleTime = s[F.WOBBLE];
    this.slipTime = s[F.SLIP];
    this.speed = s[F.SPEED];
    this.velocity.set(s[F.VX], 0, s[F.VZ]);
    this.boostTime = s[F.BOOST];
    this.spinoutTime = s[F.SPINOUT];
    this.slowTime = s[F.SLOW];
    this.shieldTime = s[F.SHIELD];
    const fl = s[F.FLAGS] | 0;
    this.drifting = (fl & (FL_DRIFT_L | FL_DRIFT_R)) !== 0;
    this.grounded = (fl & FL_AIR) === 0;
    const trick = (fl & FL_TRICK_MASK) >> FL_TRICK_SHIFT;
    this.trickActive = trick > 0;
    if (trick > 0) this.trickKind = TRICK_KINDS[trick - 1] ?? 'frontflip';
    this.trickProgress = s[F.TRICK_P];
    this.slipstreamActive = (fl & FL_SLIPSTREAM) !== 0;
    this.gliding = (fl & FL_GLIDE) !== 0;
    this.onSurface = (fl & FL_OFFROAD) !== 0 ? 'offroad' : 'road';
    this.driftLevel = s[F.DRIFT_LVL] | 0;
    this.miniTurboCount = s[F.MINI];
    this.lastMiniTurboLevel = s[F.MINI_LVL] | 0;
    this.landingBoostCount = s[F.LAND_BOOST];
    this.boostPadCount = s[F.PADS];
    this.hitCount = s[F.HITS];
    this.bumpCount = s[F.BUMPS];
    this.slipstreamBoostCount = s[F.SLIP_BOOSTS];
    this.wheelSpin = (this.wheelSpin + (this.speed / WHEEL_RADIUS) * dt) % (Math.PI * 2);
  }
}
