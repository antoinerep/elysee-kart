/**
 * Regard du pilote (purement visuel, aucun effet de jeu) : la tête tourne au cou pour qu'on voie les visages.
 *
 * Priorités (la plus haute gagne) :
 *  1. regard ciblé en cours (`lookAt` / `lookAtCamera`) : déclenché quand le kart se fait toucher
 *     (grimace + regard caméra), quand il double ou se fait doubler par le joueur (regard caméra ; rire
 *     s'il double), ou toutes les 4–9 s vers le rival le plus proche (≤ 15 m) pendant ~1 s ;
 *  2. sinon, dans les virages : vers l'intérieur, proportionnellement au braquage (plus fort en dérive).
 * Limité à ±110° en lacet et ±20° en tangage, lissé par un ressort amorti. Zéro allocation par frame.
 *
 * Pivot piloté : `CharacterKart.headLook` (enfant de `head`, au cou) — `head` reste libre pour le
 * dodelinement de KartModel. Les instances se connaissent via un registre statique (rivaux, joueur) ;
 * une instance détachée de la scène en sort d'elle-même. `HeadLook.setCamera(cam)` (optionnel) donne la
 * vraie caméra ; à défaut, elle est estimée derrière le kart du joueur.
 */
import * as THREE from 'three';
import { HEAD_CY } from './characters/head';
import type { FaceExpression } from './characters/faces';

const DEG = Math.PI / 180;

/** Constantes visuelles du regard (hors gameplay). */
export const HEAD_LOOK = {
  MAX_YAW: 110 * DEG,
  MAX_PITCH: 20 * DEG,
  /** Lacet vers l'intérieur à braquage plein (rad). */
  STEER_YAW: 0.5,
  /** Lacet vers l'intérieur en dérive (rad). */
  DRIFT_YAW: 0.8,
  /** Vitesse (m/s) à partir de laquelle le regard « virage » est complet. */
  TURN_FULL_SPEED: 8,
  RIVAL_INTERVAL_MIN: 4,
  RIVAL_INTERVAL_MAX: 9,
  RIVAL_RANGE: 15,
  RIVAL_LOOK: 1.0,
  CAMERA_LOOK: 1.2,
  /** Distance max (m) au joueur pour compter un dépassement. */
  OVERTAKE_RANGE: 12,
  REACT_TIME: 1.1,
  /** Ressort (raideur, amortissement). */
  STIFFNESS: 80,
  DAMPING: 14,
  /** Caméra estimée (sans `setCamera`) : recul et hauteur derrière le joueur. */
  CAMERA_BACK: 6,
  CAMERA_UP: 2.6,
  /** Hauteur des yeux d'un rival au-dessus de son origine (m). */
  RIVAL_EYE_Y: 1.4,
} as const;

/** Sous-ensemble de l'état physique lu (compatible avec physics/Kart). */
export interface HeadLookKart {
  readonly steer: number;
  readonly drifting: boolean;
  readonly driftDir: number;
  readonly speed: number;
  readonly hitCount: number;
  readonly yaw: number;
}

export interface ExpressionTarget {
  setExpression(e: FaceExpression): void;
}

export interface HeadLookOptions {
  /** Kart du joueur (référence des dépassements et de la caméra estimée). */
  player?: boolean;
  /** Générateur aléatoire [0, 1) (tests). */
  rng?: () => number;
}

export type HeadReaction = 'laugh' | 'ouch';

const MODE_NONE = 0;
const MODE_POINT = 1;
const MODE_CAMERA = 2;

const _v = new THREE.Vector3();
const _cam = new THREE.Vector3();

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function isAttached(o: THREE.Object3D): boolean {
  let p: THREE.Object3D | null = o;
  while (p.parent) p = p.parent;
  return (p as THREE.Scene).isScene === true;
}

export class HeadLook {
  /** Registre des regards actifs (rivaux / joueur). */
  static readonly instances: HeadLook[] = [];
  private static camera: THREE.Object3D | null = null;

  /** Caméra réelle de la course (optionnel ; sinon estimée derrière le joueur). */
  static setCamera(cam: THREE.Object3D | null): void {
    HeadLook.camera = cam;
  }

  readonly pivot: THREE.Object3D;
  readonly face: ExpressionTarget | null;
  readonly isPlayer: boolean;
  /** Position monde de l'origine du kart (mise à jour par `update`). */
  readonly worldPos = new THREE.Vector3();
  fwdX = 0;
  fwdZ = 1;
  /** Angles courants (rad) appliqués au pivot. */
  yaw = 0;
  pitch = 0;
  /** Cible courante (lecture/tests). */
  targetYaw = 0;
  targetPitch = 0;
  private yawVel = 0;
  private pitchVel = 0;
  private mode = MODE_NONE;
  private lookTime = 0;
  private readonly target = new THREE.Vector3();
  private rivalTimer: number;
  private reactTime = 0;
  private prevHits = -1;
  private overtakeSign = 0;
  private registered = false;
  private readonly rng: () => number;

  constructor(pivot: THREE.Object3D, face: ExpressionTarget | null = null, opts: HeadLookOptions = {}) {
    this.pivot = pivot;
    this.face = face;
    this.isPlayer = opts.player ?? false;
    this.rng = opts.rng ?? Math.random;
    pivot.rotation.order = 'YXZ';
    this.rivalTimer = this.nextRivalDelay();
  }

  /** Regarde un point monde pendant `dur` secondes. */
  lookAt(target: THREE.Vector3, dur: number): void {
    this.target.copy(target);
    this.mode = MODE_POINT;
    this.lookTime = dur;
  }

  /** Regarde la caméra (visage visible) pendant `dur` secondes. */
  lookAtCamera(dur: number = HEAD_LOOK.CAMERA_LOOK): void {
    this.mode = MODE_CAMERA;
    this.lookTime = dur;
  }

  /** Expression du visage pendant `dur` secondes (rire / grimace), puis retour au neutre. */
  react(kind: HeadReaction, dur: number = HEAD_LOOK.REACT_TIME): void {
    this.face?.setExpression(kind);
    this.reactTime = dur;
  }

  get looking(): boolean {
    return this.lookTime > 0;
  }

  /** Relais : pilote en réserve. Hors du registre, et les coups reçus pendant ce temps par le kart ne le font pas grimacer. */
  park(): void {
    this.dispose();
    this.prevHits = -1;
    this.lookTime = 0;
  }

  /** Retire l'instance du registre. */
  dispose(): void {
    const list = HeadLook.instances;
    const i = list.indexOf(this);
    if (i >= 0) {
      list[i] = list[list.length - 1];
      list.pop();
    }
    this.registered = false;
  }

  /**
   * À appeler chaque frame de rendu après le placement du kart.
   * `root` = racine visuelle du kart (position monde).
   */
  update(dt: number, kart: HeadLookKart, root: THREE.Object3D): void {
    if (!this.registered) {
      HeadLook.instances.push(this);
      this.registered = true;
    }
    root.getWorldPosition(this.worldPos);
    this.fwdX = Math.sin(kart.yaw);
    this.fwdZ = Math.cos(kart.yaw);
    if (dt <= 0) return;

    // Touché : grimace + regard caméra
    if (this.prevHits >= 0 && kart.hitCount > this.prevHits) {
      this.react('ouch');
      this.lookAtCamera();
    }
    this.prevHits = kart.hitCount;

    if (!this.isPlayer) this.checkOvertake();

    // Coup d'œil périodique au rival le plus proche
    this.rivalTimer -= dt;
    if (this.rivalTimer <= 0) {
      this.rivalTimer = this.nextRivalDelay();
      if (this.lookTime <= 0) {
        const r = this.nearestRival(HEAD_LOOK.RIVAL_RANGE);
        if (r) {
          _v.copy(r.worldPos);
          _v.y += HEAD_LOOK.RIVAL_EYE_Y;
          this.lookAt(_v, HEAD_LOOK.RIVAL_LOOK);
        }
      }
    }

    if (this.reactTime > 0) {
      this.reactTime -= dt;
      if (this.reactTime <= 0) this.face?.setExpression('neutral');
    }

    // Cible
    let ty = 0;
    let tp = 0;
    if (this.lookTime > 0) {
      this.lookTime -= dt;
      if (this.mode === MODE_CAMERA) this.cameraPosition(_cam);
      else _cam.copy(this.target);
      const parent = this.pivot.parent;
      if (parent) {
        parent.updateWorldMatrix(true, false);
        parent.worldToLocal(_cam);
      }
      _cam.sub(this.pivot.position);
      ty = Math.atan2(_cam.x, _cam.z);
      tp = -Math.atan2(_cam.y - HEAD_CY, Math.hypot(_cam.x, _cam.z));
      if (this.lookTime <= 0) this.mode = MODE_NONE;
    } else {
      const sp = clamp(Math.abs(kart.speed) / HEAD_LOOK.TURN_FULL_SPEED, 0, 1);
      // steer > 0 = droite = lacet local négatif (le kart avance selon +Z, +X à sa gauche).
      if (kart.drifting && kart.driftDir !== 0) ty = -kart.driftDir * HEAD_LOOK.DRIFT_YAW * (0.75 + 0.25 * Math.abs(kart.steer)) * sp;
      else ty = -kart.steer * HEAD_LOOK.STEER_YAW * sp;
    }
    this.targetYaw = clamp(ty, -HEAD_LOOK.MAX_YAW, HEAD_LOOK.MAX_YAW);
    this.targetPitch = clamp(tp, -HEAD_LOOK.MAX_PITCH, HEAD_LOOK.MAX_PITCH);

    // Ressort amorti (sous-pas bornés pour la stabilité)
    let rest = Math.min(dt, 0.1);
    while (rest > 1e-6) {
      const h = Math.min(rest, 1 / 60);
      rest -= h;
      this.yawVel += (HEAD_LOOK.STIFFNESS * (this.targetYaw - this.yaw) - HEAD_LOOK.DAMPING * this.yawVel) * h;
      this.pitchVel += (HEAD_LOOK.STIFFNESS * (this.targetPitch - this.pitch) - HEAD_LOOK.DAMPING * this.pitchVel) * h;
      this.yaw += this.yawVel * h;
      this.pitch += this.pitchVel * h;
    }
    this.yaw = clamp(this.yaw, -HEAD_LOOK.MAX_YAW, HEAD_LOOK.MAX_YAW);
    this.pitch = clamp(this.pitch, -HEAD_LOOK.MAX_PITCH, HEAD_LOOK.MAX_PITCH);
    this.pivot.rotation.y = this.yaw;
    this.pivot.rotation.x = this.pitch;
  }

  private nextRivalDelay(): number {
    return HEAD_LOOK.RIVAL_INTERVAL_MIN + (HEAD_LOOK.RIVAL_INTERVAL_MAX - HEAD_LOOK.RIVAL_INTERVAL_MIN) * this.rng();
  }

  /** Rival attaché à la scène le plus proche (≤ range), en purgeant les instances détachées. */
  private nearestRival(range: number): HeadLook | null {
    const list = HeadLook.instances;
    let best: HeadLook | null = null;
    let bestD = range * range;
    for (let i = list.length - 1; i >= 0; i--) {
      const o = list[i];
      if (o === this) continue;
      if (!isAttached(o.pivot)) {
        o.dispose();
        continue;
      }
      const d = o.worldPos.distanceToSquared(this.worldPos);
      if (d <= bestD) {
        bestD = d;
        best = o;
      }
    }
    return best;
  }

  private static player(): HeadLook | null {
    const list = HeadLook.instances;
    for (let i = 0; i < list.length; i++) if (list[i].isPlayer && isAttached(list[i].pivot)) return list[i];
    return null;
  }

  /** Dépassement avec le joueur : signe de la position le long de l'axe du joueur qui s'inverse à portée. */
  private checkOvertake(): void {
    const p = HeadLook.player();
    if (!p) {
      this.overtakeSign = 0;
      return;
    }
    const dx = this.worldPos.x - p.worldPos.x;
    const dz = this.worldPos.z - p.worldPos.z;
    const dist2 = dx * dx + dz * dz;
    const r = HEAD_LOOK.OVERTAKE_RANGE;
    if (dist2 > r * r) {
      this.overtakeSign = 0;
      return;
    }
    const sign = dx * p.fwdX + dz * p.fwdZ >= 0 ? 1 : -1;
    if (this.overtakeSign !== 0 && sign !== this.overtakeSign) {
      this.lookAtCamera();
      if (sign > 0) {
        // Ce kart vient de doubler le joueur : il savoure.
        this.react('laugh');
      } else {
        // Le joueur vient de le doubler : le joueur jette un œil au doublé.
        _v.copy(this.worldPos);
        _v.y += HEAD_LOOK.RIVAL_EYE_Y;
        p.lookAt(_v, HEAD_LOOK.RIVAL_LOOK);
      }
    }
    this.overtakeSign = sign;
  }

  /** Position monde de la caméra (réelle si fournie, sinon estimée derrière le joueur ou ce kart). */
  private cameraPosition(out: THREE.Vector3): THREE.Vector3 {
    const cam = HeadLook.camera;
    if (cam) return cam.getWorldPosition(out);
    const ref = HeadLook.player() ?? this;
    return out.set(
      ref.worldPos.x - ref.fwdX * HEAD_LOOK.CAMERA_BACK,
      ref.worldPos.y + HEAD_LOOK.CAMERA_UP,
      ref.worldPos.z - ref.fwdZ * HEAD_LOOK.CAMERA_BACK,
    );
  }
}
