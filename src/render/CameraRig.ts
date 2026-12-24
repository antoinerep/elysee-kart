/**
 * Caméra chase à ressort critique : regarde devant le kart, décalage latéral et roll en drift,
 * FOV dynamique selon la vitesse/boost, shake (murs, atterrissages), recul en l'air.
 * v0.2.2 : remontée/recul lissés quand un rival est collé derrière (`setTailgate`), distance minimale au
 * kart joueur (la caméra ne rentre jamais dedans). L'estompage des karts occultants est fait par le Game.
 */
import * as THREE from 'three';
import type { Kart } from '../physics/Kart';
import { boostLevel } from '../fx/SpeedLines';
import * as T from '../physics/tuning';

const _desired = new THREE.Vector3();
const _look = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _held = new THREE.Vector3();

function damp(current: number, target: number, rate: number, dt: number): number {
  return target + (current - target) * Math.exp(-rate * dt);
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Ressort critique (forme fermée, stable quel que soit dt) appliqué à un Vector3. */
function springVec(x: THREE.Vector3, v: THREE.Vector3, target: THREE.Vector3, omega: number, dt: number): void {
  const e = Math.exp(-omega * dt);
  for (let i = 0; i < 3; i++) {
    const xi = x.getComponent(i);
    const vi = v.getComponent(i);
    const change = xi - target.getComponent(i);
    const temp = (vi + omega * change) * dt;
    v.setComponent(i, (vi - omega * temp) * e);
    x.setComponent(i, target.getComponent(i) + (change + temp) * e);
  }
}

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  private readonly pos = new THREE.Vector3();
  private readonly vel = new THREE.Vector3();
  private readonly lookPos = new THREE.Vector3();
  private readonly lookVel = new THREE.Vector3();
  private camYaw = 0;
  private airBlend = 0;
  /** 0..1 : recul du vol plané (lu par les tests). */
  glideBlend = 0;
  private driftBlend = 0;
  /** 0..1 : ouverture du champ et recul du turbo, lissés (lu par les tests). */
  boostBlend = 0;
  /** 0..1 : force des lignes de vitesse de cette vue ; 0 dès que le turbo est fini. */
  lines = 0;
  /** Champ (°) sans la part du turbo, avant adaptation à la forme de la vue. */
  private fov = T.CAMERA_FOV_MIN;
  private roll = 0;
  private trauma = 0;
  private time = 0;
  private lastWallHits = 0;
  private lastLandings = 0;
  private lastFails = 0;
  private lastHits = 0;
  private lastBumps = 0;
  private lastReturns = 0;
  private initialized = false;
  private tailgate = false;
  /** 0..1 : mélange lissé de la remontée « kart collé derrière » (lu par les tests). */
  tailgateBlend = 0;
  /**
   * Écran partagé haut/bas : ratio de référence (ex. 16/9). Si le viewport est plus large, le FOV vertical est
   * réduit pour garder le champ HORIZONTAL du solo (kart à la même taille, image recadrée en hauteur). 0 = off.
   */
  fovRefAspect = 0;
  /**
   * Écran partagé gauche/droite : ratio de référence minimal. Si le viewport est plus étroit, le FOV vertical est
   * élargi (plafonné à `SPLIT_V_FOV_MAX`) pour garder un champ HORIZONTAL proche de ce ratio. 0 = off.
   */
  fovMinAspect = 0;
  /** Point visé (monde) : sert au test d'occlusion. */
  get lookTarget(): THREE.Vector3 {
    return this.lookPos;
  }

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(T.CAMERA_FOV_MIN, aspect, 0.1, 1500);
  }

  /** Multiplicateur des tremblements (mouvements réduits : ASSIST_REDUCED_SHAKE_MULT ; posé par le panneau Accessibilité). */
  static shakeScale = 1;
  /** Mouvements réduits : ni lignes, ni recul, ni ouverture rapide du champ (posé par le panneau Accessibilité). */
  static calm = false;

  addShake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount * CameraRig.shakeScale);
  }

  /** Un rival est-il collé derrière le joueur (calculé par le Game avant `update`) ? */
  setTailgate(v: boolean): void {
    this.tailgate = v;
  }

  /** Recale la caméra immédiatement derrière le kart (reset). */
  snap(): void {
    this.initialized = false;
  }

  /** Change de kart suivi (nouvelle course) : resynchronise les compteurs d'évènements et recale. */
  attach(kart: Kart): void {
    this.lastWallHits = kart.wallHitCount;
    this.lastLandings = kart.landingCount;
    this.lastFails = kart.trickFailCount;
    this.lastHits = kart.hitCount;
    this.lastBumps = kart.bumpCount;
    this.lastReturns = kart.returnCount;
    this.trauma = 0;
    this.tailgate = false;
    this.tailgateBlend = 0;
    this.boostBlend = this.lines = 0;
    this.initialized = false;
  }

  update(dt: number, kart: Kart, kartPos: THREE.Vector3, kartYaw: number): void {
    this.time += dt;
    if (kart.wallHitCount !== this.lastWallHits) {
      this.lastWallHits = kart.wallHitCount;
      this.addShake(T.SHAKE_WALL);
    }
    if (kart.landingCount !== this.lastLandings) {
      this.lastLandings = kart.landingCount;
      this.addShake(T.SHAKE_LANDING);
    }
    if (kart.hitCount !== this.lastHits) {
      this.lastHits = kart.hitCount;
      this.addShake(T.SHAKE_WALL);
    }
    if (kart.bumpCount !== this.lastBumps) {
      this.lastBumps = kart.bumpCount;
      this.addShake(T.SHAKE_BUMP);
    }
    if (kart.trickFailCount !== this.lastFails) {
      this.lastFails = kart.trickFailCount;
      this.addShake(T.SHAKE_LANDING);
    }

    // Chute : la caméra suit au plus FALL_VEIL_DEPTH m de descente ; à la dépose (sous le voile), elle repart derrière le kart.
    if (kart.falling && kartPos.y < kart.fallEdgeY - T.FALL_VEIL_DEPTH) {
      kartPos = _held.copy(kartPos);
      kartPos.y = kart.fallEdgeY - T.FALL_VEIL_DEPTH;
    }
    if (kart.returnCount !== this.lastReturns) {
      this.lastReturns = kart.returnCount;
      this.initialized = false;
    }

    if (!this.initialized) this.camYaw = kartYaw;
    else this.camYaw = wrapAngle(this.camYaw + wrapAngle(kartYaw - this.camYaw) * (1 - Math.exp(-7 * dt)));

    this.airBlend = damp(this.airBlend, kart.airborne && kart.airTime > 0.25 ? 1 : 0, 3.5, dt);
    this.glideBlend = damp(this.glideBlend, kart.gliding ? 1 : 0, T.CAMERA_GLIDE_BLEND_RATE, dt);
    const gl = this.glideBlend;
    this.driftBlend = damp(this.driftBlend, kart.drifting ? kart.driftDir : 0, 4, dt);

    const force = CameraRig.calm ? 0 : boostLevel(kart.boostTime, kart.boostMult);
    this.boostBlend = damp(this.boostBlend, force, force > this.boostBlend ? T.CAMERA_BOOST_ATTACK : T.CAMERA_BOOST_RELEASE, dt);
    const shown = force * Math.min(1, kart.boostTime / T.SPEEDLINES_FADE_TIME);
    this.lines = shown > this.lines ? damp(this.lines, shown, T.SPEEDLINES_ATTACK, dt) : shown;

    _fwd.set(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    _right.set(-_fwd.z, 0, _fwd.x);
    this.tailgateBlend = damp(this.tailgateBlend, this.tailgate ? 1 : 0, T.CAMERA_OCCLUSION_BLEND_RATE, dt);
    const tg = this.tailgateBlend;
    const dist = T.CAMERA_DISTANCE + T.CAMERA_AIR_EXTRA_DISTANCE * this.airBlend + T.CAMERA_OCCLUSION_EXTRA_DISTANCE * tg + T.CAMERA_GLIDE_EXTRA_DISTANCE * gl + T.CAMERA_BOOST_EXTRA_DISTANCE * this.boostBlend;
    const height = T.CAMERA_HEIGHT + T.CAMERA_AIR_EXTRA_HEIGHT * this.airBlend + T.CAMERA_OCCLUSION_EXTRA_HEIGHT * tg + T.CAMERA_GLIDE_EXTRA_HEIGHT * gl;
    _desired
      .copy(kartPos)
      .addScaledVector(_fwd, -dist)
      .addScaledVector(_right, -this.driftBlend * T.CAMERA_DRIFT_OFFSET);
    _desired.y += height;
    _look.copy(kartPos).addScaledVector(_fwd, T.CAMERA_LOOK_AHEAD + (T.CAMERA_GLIDE_LOOK_AHEAD - T.CAMERA_LOOK_AHEAD) * gl);
    _look.y += 1.0 - T.CAMERA_GLIDE_LOOK_DOWN * gl;

    if (!this.initialized || this.pos.distanceToSquared(_desired) > 40 * 40) {
      this.pos.copy(_desired);
      this.lookPos.copy(_look);
      this.vel.set(0, 0, 0);
      this.lookVel.set(0, 0, 0);
      this.initialized = true;
    } else {
      springVec(this.pos, this.vel, _desired, T.CAMERA_SPRING_OMEGA, dt);
      springVec(this.lookPos, this.lookVel, _look, T.CAMERA_SPRING_OMEGA * 1.6, dt);
      // ne jamais passer sous le kart
      if (this.pos.y < kartPos.y + 0.8) this.pos.y = kartPos.y + 0.8;
      // ne jamais rentrer dans le kart joueur : distance horizontale minimale
      const hx = this.pos.x - kartPos.x;
      const hz = this.pos.z - kartPos.z;
      const h2 = hx * hx + hz * hz;
      const minD = T.CAMERA_OCCLUSION_MIN_PLAYER_DIST;
      if (h2 < minD * minD) {
        if (h2 > 1e-6) {
          const k = minD / Math.sqrt(h2);
          this.pos.x = kartPos.x + hx * k;
          this.pos.z = kartPos.z + hz * k;
        } else {
          this.pos.x = kartPos.x - _fwd.x * minD;
          this.pos.z = kartPos.z - _fwd.z * minD;
        }
      }
    }

    const cam = this.camera;
    cam.position.copy(this.pos);
    this.trauma = Math.max(0, this.trauma - T.SHAKE_DECAY * dt);
    const s = this.trauma * this.trauma * T.SHAKE_MAX_OFFSET;
    if (s > 0) {
      const t = this.time;
      cam.position.x += s * Math.sin(t * 47.3);
      cam.position.y += s * Math.sin(t * 59.1 + 1.3);
      cam.position.z += s * Math.sin(t * 53.7 + 2.1);
    }
    cam.lookAt(this.lookPos);
    this.roll = damp(this.roll, -this.driftBlend * T.CAMERA_DRIFT_ROLL, 5, dt);
    cam.rotateZ(this.roll);

    const speedFrac = Math.abs(kart.speed) / kart.vmax;
    const k = Math.min(1, Math.max(0, (speedFrac - 0.3) / 0.95));
    const fovBase = Math.min(
      T.CAMERA_FOV_CAP,
      T.CAMERA_FOV_MIN + (T.CAMERA_FOV_MAX - T.CAMERA_FOV_MIN) * k + (CameraRig.calm && kart.boostTime > 0 ? T.CAMERA_FOV_BOOST : 0) +
        (kart.slipstreamActive ? T.CAMERA_FOV_SLIPSTREAM : 0) +
        T.CAMERA_GLIDE_FOV * gl,
    );
    this.fov = damp(this.fov, fovBase, 4, dt);
    const fovTarget = Math.min(T.CAMERA_FOV_CAP, this.fov + T.CAMERA_FOV_BOOST * this.boostBlend);
    let fovGoal = fovTarget;
    if (this.fovRefAspect > 0 && cam.aspect > this.fovRefAspect) {
      fovGoal = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(fovTarget) / 2) * (this.fovRefAspect / cam.aspect)));
    } else if (this.fovMinAspect > 0 && cam.aspect < this.fovMinAspect) {
      fovGoal = Math.min(
        T.SPLIT_V_FOV_MAX,
        2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(fovTarget) / 2) * (this.fovMinAspect / cam.aspect))),
      );
    }
    if (Math.abs(fovGoal - cam.fov) > 0.01) {
      cam.fov = fovGoal;
      cam.updateProjectionMatrix();
    }
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
