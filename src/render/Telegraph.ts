/**
 * v0.2.3 — Télégraphe des pouvoirs à zone (joueur seulement) : aperçu discret au sol de la portée quand
 * la jauge de signature est pleine (cône de l'Ippon 6 m, zone de la Douane derrière…) ou quand le joueur
 * tient un objet à zone (Coalition Boost : cercle de 15 m). 1 mesh, 1 draw call quand visible.
 * Les géométries sont construites au `bind` (hors boucle chaude) ; `update` n'alloue rien.
 */
import * as THREE from 'three';
import type { TelegraphShape } from '../ui/powers';

const SEG = 28;

/** Géométrie plate (XZ, +Z = avant du kart) d'une forme de télégraphe. */
export function telegraphGeometry(s: TelegraphShape): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const push = (x: number, z: number): number => {
    pos.push(x, 0, z);
    return pos.length / 3 - 1;
  };
  if (s.type === 'sector') {
    const o = push(0, 0);
    const h = (s.halfAngleDeg * Math.PI) / 180;
    let prev = -1;
    for (let i = 0; i <= SEG; i++) {
      const a = -h + (2 * h * i) / SEG;
      const v = push(Math.sin(a) * s.radius, Math.cos(a) * s.radius);
      if (prev >= 0) idx.push(o, prev, v);
      prev = v;
    }
  } else if (s.type === 'rect') {
    const w = s.width / 2;
    const a = push(-w, s.z0);
    const b = push(w, s.z0);
    const c = push(w, s.z1);
    const d = push(-w, s.z1);
    idx.push(a, b, c, a, c, d);
  } else if (s.type === 'disc') {
    const o = push(0, s.z);
    let prev = -1;
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      const v = push(Math.sin(a) * s.radius, s.z + Math.cos(a) * s.radius);
      if (prev >= 0) idx.push(o, prev, v);
      prev = v;
    }
  } else {
    const r0 = Math.max(0.1, s.radius - Math.max(0.35, s.radius * 0.06));
    for (let i = 0; i <= SEG * 2; i++) {
      const a = (i / (SEG * 2)) * Math.PI * 2;
      push(Math.sin(a) * r0, Math.cos(a) * r0);
      push(Math.sin(a) * s.radius, Math.cos(a) * s.radius);
      if (i > 0) {
        const b = i * 2;
        idx.push(b - 2, b - 1, b + 1, b - 2, b + 1, b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

const EMPTY = new THREE.BufferGeometry();

export class Telegraph {
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.MeshBasicMaterial;
  private sigGeo: THREE.BufferGeometry | null = null;
  private itemGeo: THREE.BufferGeometry | null = null;
  private spareGeo: THREE.BufferGeometry | null = null;
  private sigColor = new THREE.Color();
  private spareColor = new THREE.Color();
  private itemColor = new THREE.Color();
  /** Forme affichée : 'sig' | 'item' | '' (lu par les tests). */
  showing: '' | 'sig' | 'item' = '';

  constructor() {
    this.mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.Mesh(EMPTY, this.mat);
    this.mesh.visible = false;
    this.mesh.renderOrder = 1;
    this.mesh.frustumCulled = false;
  }

  get hasSignatureShape(): boolean {
    return this.sigGeo !== null;
  }

  /** Associe les formes du joueur (signature, objet à zone courant). */
  setSignature(shape: TelegraphShape | undefined, color: string): void {
    this.sigGeo?.dispose();
    this.sigGeo = shape ? telegraphGeometry(shape) : null;
    this.sigColor.set(color);
  }
  /** Relais : forme du second pilote, prête d'avance ; `swapSignature` échange les deux. */
  setSpare(shape: TelegraphShape | undefined, color: string): void {
    this.spareGeo?.dispose();
    this.spareGeo = shape ? telegraphGeometry(shape) : null;
    this.spareColor.set(color);
  }
  swapSignature(): void {
    const g = this.sigGeo;
    this.sigGeo = this.spareGeo;
    this.spareGeo = g;
    const c = this.sigColor;
    this.sigColor = this.spareColor;
    this.spareColor = c;
  }
  setItem(shape: TelegraphShape | undefined, color: string): void {
    this.itemGeo?.dispose();
    this.itemGeo = shape ? telegraphGeometry(shape) : null;
    this.itemColor.set(color);
  }

  /** Positionne l'aperçu sous le kart. `which` = forme à montrer. */
  update(which: '' | 'sig' | 'item', pos: THREE.Vector3, yaw: number, time: number): void {
    const geo = which === 'sig' ? this.sigGeo : which === 'item' ? this.itemGeo : null;
    this.showing = geo ? which : '';
    if (!geo) {
      this.mesh.visible = false;
      return;
    }
    if (this.mesh.geometry !== geo) this.mesh.geometry = geo;
    this.mat.color.copy(which === 'sig' ? this.sigColor : this.itemColor);
    this.mat.opacity = 0.16 + 0.08 * (0.5 + 0.5 * Math.sin(time * 5));
    this.mesh.position.set(pos.x, pos.y + 0.18, pos.z);
    this.mesh.rotation.set(0, yaw, 0);
    this.mesh.visible = true;
  }

  dispose(): void {
    this.sigGeo?.dispose();
    this.spareGeo?.dispose();
    this.itemGeo?.dispose();
    this.mat.dispose();
    this.mesh.removeFromParent();
  }
}
