/**
 * Visuel d'un kart en course : maillages construits par `render/characters` (kart personnalisé +
 * pilote caricatural « bobblehead » des 38 personnages), animés ici à partir de l'état physique
 * (roues, braquage, roulis/dérive, wobble, figures via `trickPivot`, dodelinement de la tête).
 *
 * Estompage (occlusion caméra, v0.2.2) : les matériaux sont PARTAGÉS entre tous les karts ; chaque modèle
 * pré-alloue donc ses propres clones transparents à la construction et les permute seulement quand
 * l'opacité change d'état (aucune allocation par frame, les autres karts ne sont pas affectés).
 *
 * Draw calls : en course, tout sauf le contour du joueur passe par `KartBatch` (4 pour tous les karts, étiquettes à part).
 * Hors lot, ou kart estompé : kart + corps + tête (3, + 3 ombres) + 4 roues ; contour (+3) pour le joueur seulement.
 */
import * as THREE from 'three';
import type { CharacterDef, TeamId } from '../core/types';
import { buildCharacterKart } from './characters';
import { characterGradient } from './characters/builder';
import type { FaceRig } from './characters/faces';
import { GlideCanopy } from './GlideCanopy';
import { buildTeamMarks } from './TeamMarks';
import { HeadLook, type HeadLookKart } from './HeadLook';
import type { TrickKind } from '../core/types';

const UP = new THREE.Vector3(0, 1, 0);
const _qYaw = new THREE.Quaternion();
const _qAlign = new THREE.Quaternion();

/** Gradient 3 tons partagé par tous les matériaux toon (alias du module personnages). */
export function toonGradient(): THREE.DataTexture {
  return characterGradient();
}

export function toon(color: number): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() });
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

// ── Dodelinement de la tête (purement visuel, pas de gameplay) ──
/** Raideur / amortissement du ressort de la tête. */
const HEAD_K = 120;
const HEAD_C = 9;
/** Tangage (rad) par m/s² d'accélération longitudinale (accélérer → tête en arrière). */
const HEAD_PITCH_PER_ACC = 0.012;
/** Roulis (rad) par m/s² d'accélération latérale (virage → tête vers l'extérieur). */
const HEAD_ROLL_PER_ACC = 0.01;
const HEAD_MAX = 0.35;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * État visuel lu par `update` (implémenté par `physics/Kart` ; aussi par la vue de replay `src/replay`).
 */
export interface KartVisualState extends HeadLookKart {
  readonly visualUp: THREE.Vector3;
  readonly suspension: number;
  readonly driftVisualYaw: number;
  readonly spinAngle: number;
  readonly wobbleTime: number;
  readonly slipTime: number;
  readonly trickProgress: number;
  readonly trickActive: boolean;
  readonly trickKind: TrickKind;
  readonly wheelSpin: number;
  /** Vol plané : parachute ouvert et tangage −1 (redressé) … +1 (piqué). */
  readonly gliding?: boolean;
  readonly glidePitch?: number;
}

export interface KartModelOptions {
  /** Contour « inverted hull » (joueur seulement : +3 draw calls). */
  outline?: boolean;
  /** Mode Coalitions : marques de camp (dessinées par `KartBatch`, +1 draw call pour tous les karts). */
  team?: TeamId;
}

export class KartModel {
  readonly root: THREE.Group;
  private readonly body: THREE.Group;
  private readonly trickPivot: THREE.Group;
  private readonly frontPivots: THREE.Object3D[];
  private readonly wheelSpinners: THREE.Object3D[];
  private readonly head: THREE.Object3D;
  /** Regard du pilote (virages, rivaux, caméra) + expressions : `look.react('laugh' | 'ouch')`, `look.lookAtCamera()`. */
  readonly look: HeadLook;
  /** Points d'émission (repère local du kart). */
  readonly rearWheelL: THREE.Object3D;
  readonly rearWheelR: THREE.Object3D;
  readonly exhaustL: THREE.Object3D;
  readonly exhaustR: THREE.Object3D;
  readonly drawCalls: number;
  readonly triangles: number;
  private wobblePhase = 0;
  // État du ressort de la tête
  private headPitch = 0;
  private headPitchVel = 0;
  private headRoll = 0;
  private headRollVel = 0;
  private prevSpeed = 0;
  private prevYaw = 0;
  private hasPrev = false;
  // Estompage
  private readonly fadeMeshes: THREE.Mesh[] = [];
  private readonly fadeOriginals: THREE.Material[] = [];
  private readonly fadeClones: THREE.Material[] = [];
  private readonly fadeUnique: THREE.Material[] = [];
  private readonly outlines: THREE.Mesh[] = [];
  private faded = false;
  /** Opacité visuelle actuelle (1 = opaque). Lue par `window.__game` (tests). */
  opacity = 1;
  /** Niveau de détail (écran partagé) : 0 = complet, 1 = sans roues, 2 = sans roues ni visage. */
  private lod = 0;
  /** Parachute doré (vol plané) : +1 draw call en vol seulement. */
  readonly canopy: GlideCanopy;
  readonly faceMesh: THREE.Mesh;
  readonly face: FaceRig;
  /** Pièces dessinées par le lot commun (`KartBatch`). */
  readonly bodyParts: readonly THREE.Mesh[];
  readonly wheelParts: readonly THREE.Mesh[];
  /** Mode Coalitions : plaques et liseré de camp (vide sinon). */
  readonly markParts: readonly THREE.Mesh[] = [];
  private batched = false;

  constructor(def: CharacterDef, opts: KartModelOptions = {}) {
    const k = buildCharacterKart(def, { outline: opts.outline ?? false, castShadow: true });
    this.root = k.root;
    this.body = k.body;
    this.trickPivot = k.trickPivot;
    this.frontPivots = k.frontWheels;
    this.wheelSpinners = k.wheels;
    this.head = k.head;
    this.look = new HeadLook(k.headLook, k.face, { player: opts.outline ?? false });
    this.rearWheelL = k.anchors.rearWheelL;
    this.rearWheelR = k.anchors.rearWheelR;
    this.exhaustL = k.anchors.exhaustL;
    this.exhaustR = k.anchors.exhaustR;
    this.drawCalls = k.drawCalls + k.wheels.length;
    this.triangles = k.triangles;
    // Le visage est une décalcomanie collée à la tête : son ombre est celle de la tête (−1 draw call d'ombre par kart).
    this.face = k.face;
    this.faceMesh = this.root.getObjectByName('driver-face') as THREE.Mesh;
    this.faceMesh.castShadow = false;
    this.bodyParts = ['kart-body', 'driver-body', 'driver-head'].map((n) => this.root.getObjectByName(n) as THREE.Mesh);
    this.wheelParts = k.wheels as THREE.Mesh[];
    this.canopy = new GlideCanopy(def);
    this.root.add(this.canopy.mesh);
    this.prepareFade();
    if (opts.team) {
      const m = buildTeamMarks(this.bodyParts[0].geometry, opts.team);
      this.bodyParts[0].parent?.add(m.plates);
      this.root.add(m.ring);
      this.markParts = [m.plates, m.ring];
    }
    this.freezeStatic();
  }

  /** Pièces qui ne bougent pas dans leur parent : leur matrice locale est calculée une fois (12 des 26 nœuds d'un kart). */
  private freezeStatic(): void {
    const moving = new Set<THREE.Object3D>([this.root, this.body, this.trickPivot, this.head, this.look.pivot, this.canopy.mesh, ...this.frontPivots, ...this.wheelSpinners]);
    this.root.traverse((o) => {
      if (moving.has(o)) return;
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    });
  }

  /**
   * Collecte les maillages et crée un clone transparent par matériau distinct (construction uniquement). Les clones
   * écrivent la profondeur : le kart estompé garde ses formes au lieu de montrer toutes ses pièces empilées.
   */
  private prepareFade(): void {
    const byOrig = new Map<THREE.Material, THREE.Material>();
    this.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      const orig = mesh.material as THREE.Material;
      let clone = byOrig.get(orig);
      if (!clone) {
        clone = orig.clone();
        clone.transparent = true;
        byOrig.set(orig, clone);
        this.fadeUnique.push(clone);
      }
      if (mesh.name.endsWith('-outline')) this.outlines.push(mesh);
      this.fadeMeshes.push(mesh);
      this.fadeOriginals.push(orig);
      this.fadeClones.push(clone);
    });
  }

  /**
   * Niveau de détail (écran partagé, par passe de rendu) : 0 = complet, 1 = roues masquées (−4 draw calls),
   * 2 = roues + visage masqués (−5). Aucun effet si le niveau ne change pas.
   */
  setLod(level: number): void {
    if (level === this.lod) return;
    this.lod = level;
    // Dans le lot, les roues ne coûtent rien de plus : seules celles d'un kart estompé suivent le niveau.
    for (let i = 0; i < this.wheelSpinners.length; i++) this.wheelSpinners[i].visible = level < 1;
    this.faceMesh.visible = level < 2;
  }

  /** Opacité du kart (0..1). ≥ 0.999 → matériaux partagés opaques d'origine. */
  setOpacity(o: number): void {
    this.opacity = o;
    const fade = o < 0.999;
    if (fade) for (let i = 0; i < this.fadeUnique.length; i++) this.fadeUnique[i].opacity = o;
    if (fade === this.faded) return;
    this.faded = fade;
    const src = fade ? this.fadeClones : this.fadeOriginals;
    for (let i = 0; i < this.fadeMeshes.length; i++) {
      this.fadeMeshes[i].material = src[i];
      // Après les autres transparents : leur profondeur effacerait un bouclier ou des étincelles vus au travers.
      this.fadeMeshes[i].renderOrder = fade ? 1 : 0;
    }
    // Le contour est une copie noire pleine : vue à travers la caisse, elle l'assombrirait entièrement.
    for (let i = 0; i < this.outlines.length; i++) this.outlines[i].visible = !fade;
    if (this.batched) this.applyLayers();
  }

  /** Confie le dessin des pièces au lot ; un kart estompé les dessine lui-même. */
  setBatched(on: boolean): void {
    this.batched = on;
    this.applyLayers();
  }

  private applyLayers(): void {
    const mask = this.batched && !this.faded ? 0 : 1;
    for (let i = 0; i < this.bodyParts.length; i++) this.bodyParts[i].layers.mask = mask;
    for (let i = 0; i < this.wheelParts.length; i++) this.wheelParts[i].layers.mask = mask;
    this.faceMesh.layers.mask = mask;
    // Kart estompé : ses plaques s'effacent (couche qu'aucune caméra ne voit), le liseré reste au sol.
    if (this.markParts.length > 0) this.markParts[0].layers.mask = this.faded ? 2 : 0;
  }

  /** Synchronise le visuel avec l'état (position/yaw interpolés fournis par le Game). */
  update(kart: KartVisualState, pos: THREE.Vector3, yaw: number, dt: number): void {
    this.root.position.copy(pos);
    _qYaw.setFromAxisAngle(UP, yaw);
    _qAlign.setFromUnitVectors(UP, kart.visualUp);
    this.root.quaternion.multiplyQuaternions(_qAlign, _qYaw);

    this.body.position.y = kart.suspension;
    this.body.rotation.y = kart.driftVisualYaw + kart.spinAngle;
    if (kart.wobbleTime > 0) {
      this.wobblePhase += dt * 28;
      this.body.rotation.z = Math.sin(this.wobblePhase) * 0.18 * (kart.wobbleTime / 0.6);
    } else if (kart.slipTime > 0) {
      this.wobblePhase += dt * 18;
      this.body.rotation.z = Math.sin(this.wobblePhase) * 0.12;
      this.body.rotation.y += Math.sin(this.wobblePhase * 0.5) * 0.35;
    } else {
      this.body.rotation.z = kart.drifting ? kart.driftDir * 0.06 : 0;
    }
    const cp = this.canopy;
    cp.update(kart.gliding ?? false, kart.steer, kart.glidePitch ?? 0, dt);
    this.body.rotation.z += cp.roll;
    this.body.rotation.x = cp.pitch;

    const p = kart.trickProgress;
    const ang = kart.trickActive ? easeInOut(p) * Math.PI * 2 : 0;
    const tp = this.trickPivot;
    tp.rotation.set(0, 0, 0);
    if (kart.trickActive) {
      switch (kart.trickKind) {
        case 'spin':
          tp.rotation.y = ang;
          break;
        case 'frontflip':
          tp.rotation.x = ang;
          break;
        case 'backflip':
          tp.rotation.x = -ang;
          break;
        case 'rollLeft':
          tp.rotation.z = -ang;
          break;
        case 'rollRight':
          tp.rotation.z = ang;
          break;
      }
    }

    for (let i = 0; i < this.wheelSpinners.length; i++) this.wheelSpinners[i].rotation.x = kart.wheelSpin;
    const steerAngle = kart.drifting ? kart.driftDir * 0.3 - kart.steer * 0.15 : -kart.steer * 0.45;
    for (let i = 0; i < this.frontPivots.length; i++) this.frontPivots[i].rotation.y = steerAngle;

    this.updateHead(kart, yaw, dt);
    this.look.update(dt, kart, this.root);
  }

  /** Tête « bobblehead » : ressort amorti excité par les accélérations longitudinale et latérale. */
  private updateHead(kart: KartVisualState, yaw: number, dt: number): void {
    if (dt <= 0) return;
    if (!this.hasPrev) {
      this.prevSpeed = kart.speed;
      this.prevYaw = yaw;
      this.hasPrev = true;
      return;
    }
    const h = Math.min(dt, 1 / 30);
    const accLong = (kart.speed - this.prevSpeed) / dt;
    let dy = yaw - this.prevYaw;
    if (dy > Math.PI) dy -= Math.PI * 2;
    else if (dy < -Math.PI) dy += Math.PI * 2;
    const accLat = kart.speed * (dy / dt);
    this.prevSpeed = kart.speed;
    this.prevYaw = yaw;

    const targetPitch = clamp(-accLong * HEAD_PITCH_PER_ACC, -HEAD_MAX, HEAD_MAX);
    const targetRoll = clamp(accLat * HEAD_ROLL_PER_ACC, -HEAD_MAX, HEAD_MAX);
    this.headPitchVel += (HEAD_K * (targetPitch - this.headPitch) - HEAD_C * this.headPitchVel) * h;
    this.headPitch += this.headPitchVel * h;
    this.headRollVel += (HEAD_K * (targetRoll - this.headRoll) - HEAD_C * this.headRollVel) * h;
    this.headRoll += this.headRollVel * h;
    this.head.rotation.x = clamp(this.headPitch, -HEAD_MAX, HEAD_MAX);
    this.head.rotation.z = clamp(this.headRoll, -HEAD_MAX, HEAD_MAX);
  }

  /** Relais : prend la place du modèle `from` sur le même kart ; `from` est rangé, masqué et prêt à resservir. */
  takeOver(from: KartModel): void {
    this.canopy.openness = from.canopy.openness;
    this.canopy.roll = from.canopy.roll;
    this.canopy.pitch = from.canopy.pitch;
    this.canopy.mesh.visible = from.canopy.mesh.visible;
    this.hasPrev = false;
    this.root.visible = true;
    this.setOpacity(from.opacity);
    from.setOpacity(1);
    from.root.visible = false;
    from.look.park();
  }

  /** Les géométries sont partagées (cache par personnage). Le registre des regards, lui, garderait tout le kart en vie. */
  dispose(): void {
    this.setOpacity(1);
    this.look.dispose();
    this.face.dispose();
    for (const m of this.fadeUnique) m.dispose();
    this.root.removeFromParent();
  }
}
