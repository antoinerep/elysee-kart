/**
 * Kart fantôme : vrai modèle du pilote (`buildCharacterKart`), matériaux clonés UNE fois en transparent et
 * teintés bleu, sans ombre ni collision ; étiquette « Fantôme — 1:12.48 ». Mis à jour depuis une `GhostPose`
 * (aucune allocation par frame).
 */
import * as THREE from 'three';
import type { CharacterDef } from '../core/types';
import { buildCharacterKart, type FaceRig } from '../render/characters';
import { GlideCanopy } from '../render/GlideCanopy';
import { GHOST_OPACITY, GHOST_TINT, GHOST_TINT_COLOR } from '../physics/tuning';
import type { GhostPose } from './GhostPlayback';

const UP = new THREE.Vector3(0, 1, 0);
const _up = new THREE.Vector3();
const _qYaw = new THREE.Quaternion();
const _qAlign = new THREE.Quaternion();
const WHEEL_RADIUS = 0.32;

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export class GhostModel {
  readonly root: THREE.Group;
  private readonly body: THREE.Group;
  private readonly trickPivot: THREE.Group;
  private readonly wheels: THREE.Object3D[];
  private readonly materials: THREE.Material[] = [];
  private readonly tagTex: THREE.CanvasTexture | null = null;
  private readonly tagMat: THREE.SpriteMaterial | null = null;
  readonly tag: THREE.Sprite | null = null;
  private readonly canopy: GlideCanopy;
  private readonly face: FaceRig;
  private spin = 0;
  private readonly prev = new THREE.Vector3();
  private hasPrev = false;

  constructor(def: CharacterDef, label: string) {
    const k = buildCharacterKart(def, { outline: false, castShadow: false });
    this.root = k.root;
    this.face = k.face;
    this.root.name = `ghost-${def.id}`;
    this.body = k.body;
    this.trickPivot = k.trickPivot;
    this.wheels = k.wheels;
    this.canopy = new GlideCanopy(def);
    this.root.add(this.canopy.mesh);
    const tint = new THREE.Color(GHOST_TINT_COLOR);
    const byOrig = new Map<THREE.Material, THREE.Material>();
    this.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.renderOrder = 2;
      const swap = (orig: THREE.Material): THREE.Material => {
        let c = byOrig.get(orig);
        if (!c) {
          c = orig.clone();
          c.transparent = true;
          c.opacity = GHOST_OPACITY;
          c.depthWrite = false;
          const col = (c as THREE.Material & { color?: THREE.Color }).color;
          if (col && col.isColor) col.lerp(tint, GHOST_TINT);
          byOrig.set(orig, c);
          this.materials.push(c);
        }
        return c;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
    });
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 64;
      const g = canvas.getContext('2d');
      if (g) {
        g.fillStyle = 'rgba(30,70,140,0.72)';
        g.beginPath();
        g.roundRect(4, 8, 312, 48, 18);
        g.fill();
        g.fillStyle = '#dff0ff';
        g.font = 'italic 800 26px system-ui, -apple-system, sans-serif';
        g.textBaseline = 'middle';
        g.textAlign = 'center';
        g.fillText(label, 160, 33, 296);
      }
      this.tagTex = new THREE.CanvasTexture(canvas);
      this.tagTex.colorSpace = THREE.SRGBColorSpace;
      this.tagMat = new THREE.SpriteMaterial({ map: this.tagTex, transparent: true, depthWrite: false, opacity: 0.9 });
      this.tag = new THREE.Sprite(this.tagMat);
      this.tag.scale.set(3.2, 0.64, 1);
      this.tag.position.set(0, 2.45, 0);
      this.tag.renderOrder = 3;
      this.root.add(this.tag);
    }
  }

  set visible(v: boolean) {
    this.root.visible = v;
  }
  get visible(): boolean {
    return this.root.visible;
  }

  update(p: GhostPose, dt: number): void {
    const r = this.root;
    r.position.set(p.x, p.y, p.z);
    _qYaw.setFromAxisAngle(UP, p.yaw);
    _up.set(p.ux, p.uy, p.uz);
    _qAlign.setFromUnitVectors(UP, _up);
    r.quaternion.multiplyQuaternions(_qAlign, _qYaw);
    this.body.rotation.y = p.dvy;
    this.canopy.update(p.gliding, 0, 0, dt);
    this.body.rotation.z = p.driftDir * 0.06;
    const tp = this.trickPivot;
    tp.rotation.set(0, 0, 0);
    if (p.trick) {
      const ang = easeInOut(p.trickProgress) * Math.PI * 2;
      if (p.trick === 'spin') tp.rotation.y = ang;
      else if (p.trick === 'frontflip') tp.rotation.x = ang;
      else if (p.trick === 'backflip') tp.rotation.x = -ang;
      else if (p.trick === 'rollLeft') tp.rotation.z = -ang;
      else tp.rotation.z = ang;
    }
    if (dt > 0) {
      const d = this.hasPrev ? Math.hypot(p.x - this.prev.x, p.z - this.prev.z) : 0;
      this.spin = (this.spin + d / WHEEL_RADIUS) % (Math.PI * 2);
      for (let i = 0; i < this.wheels.length; i++) this.wheels[i].rotation.x = this.spin;
    }
    this.prev.set(p.x, p.y, p.z);
    this.hasPrev = true;
  }

  dispose(): void {
    this.face.dispose();
    for (const m of this.materials) m.dispose();
    this.tagTex?.dispose();
    this.tagMat?.dispose();
    this.root.removeFromParent();
  }
}
