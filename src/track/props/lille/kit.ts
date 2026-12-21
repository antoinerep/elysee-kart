/**
 * Lille — boîte à outils de modélisation low-poly (primitives partagées + GeometryBatch).
 * Tout ce qui est ajouté via un `PropKit` finit fusionné en UNE géométrie (1 draw call).
 *
 * NB (à factoriser) : `put` / `gable` dupliquent les helpers locaux de testTrack.ts ; un
 * module commun `src/track/props/kit.ts` servirait aux 6 villes.
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';

/** Palette Lille (DESIGN.md §7.5) + teintes d'appoint. */
export const LILLE = {
  /** Brique rouge-orangé des Flandres (v2 : plus chaude). */
  brick: 0xb04a31,
  brickDark: 0x8e3a26,
  stone: 0xefe9dc,
  stoneWarm: 0xe3d6bd,
  gold: 0xd4a93a,
  slate: 0x4a4f57,
  moat: 0x5e8c4a,
  park: 0x6f9a4c,
  window: 0x2c3542,
  water: 0x5b8fb0,
  iron: 0x2b2f36,
  pave: 0x9b958a,
  paveDark: 0x847d72,
} as const;

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

export class PropKit {
  readonly batch = new GeometryBatch();
  readonly box = new THREE.BoxGeometry(1, 1, 1);
  /** Cylindre 8 côtés, rayon 1, hauteur 1, centré. */
  readonly cyl = new THREE.CylinderGeometry(1, 1, 1, 8);
  /** Cylindre 12 côtés (bassins, tours rondes). */
  readonly cyl12 = new THREE.CylinderGeometry(1, 1, 1, 12);
  /** Cône 4 pans (flèches, toits en pavillon), rayon 1 hauteur 1, centré. */
  readonly cone4 = new THREE.ConeGeometry(1, 1, 4);
  /** Cône 8 pans. */
  readonly cone8 = new THREE.ConeGeometry(1, 1, 8);
  readonly ico = new THREE.IcosahedronGeometry(1, 0);
  readonly plane = new THREE.PlaneGeometry(1, 1);
  readonly circle = new THREE.CircleGeometry(1, 12);
  /** Demi-cylindre (voûte) : axe Z, demi-disque au-dessus de y = 0. */
  readonly vault = new THREE.CylinderGeometry(1, 1, 1, 10, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2);

  /** Repère monde : position + rotation autour de Y. */
  frame(x: number, y: number, z: number, rotY = 0): THREE.Matrix4 {
    return new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(UP, rotY),
      new THREE.Vector3(1, 1, 1),
    );
  }

  /** Sous-repère local (translation + rotY) d'un repère parent. */
  child(parent: THREE.Matrix4, x: number, y: number, z: number, rotY = 0): THREE.Matrix4 {
    return new THREE.Matrix4().multiplyMatrices(parent, this.frame(x, y, z, rotY));
  }

  /** Primitive placée dans `parent` (position locale, échelle, rotations Y puis X/Z optionnelles). */
  put(
    parent: THREE.Matrix4,
    geo: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    color: number,
    rotY = 0,
    rotX = 0,
    rotZ = 0,
  ): void {
    _e.set(rotX, rotY, rotZ, 'YXZ');
    _q.setFromEuler(_e);
    _m2.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    _m.multiplyMatrices(parent, _m2);
    this.batch.add(geo, _m, color);
  }

  /** Boîte définie par ses bornes locales (pratique pour les façades). */
  span(parent: THREE.Matrix4, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number): void {
    this.put(parent, this.box, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), color);
  }

  /** Toit à deux pans (prisme) de base y, faîtage selon l'axe Z local. */
  gable(parent: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, d: number, color: number, rotY = 0): void {
    const m = this.child(parent, x, y, z, rotY);
    const c = new THREE.Color(color);
    const P = (px: number, py: number, pz: number): THREE.Vector3 => new THREE.Vector3(px, py, pz).applyMatrix4(m);
    const D = (px: number, py: number, pz: number): THREE.Vector3 => new THREE.Vector3(px, py, pz).transformDirection(m);
    const hw = w / 2;
    const hd = d / 2;
    this.batch.tri(P(-hw, 0, hd), P(hw, 0, hd), P(0, h, hd), c, D(0, 0, 1));
    this.batch.tri(P(-hw, 0, -hd), P(hw, 0, -hd), P(0, h, -hd), c, D(0, 0, -1));
    this.batch.quad(P(-hw, 0, -hd), P(-hw, 0, hd), P(0, h, hd), P(0, h, -hd), c, D(-h, hw, 0));
    this.batch.quad(P(hw, 0, -hd), P(hw, 0, hd), P(0, h, hd), P(0, h, -hd), c, D(h, hw, 0));
  }

  /** Pignon flamand à redents (gradins) sur une façade de largeur w, face vers +Z local. */
  steppedGable(parent: THREE.Matrix4, x: number, y: number, z: number, w: number, stepH: number, steps: number, depth: number, color: number): void {
    for (let k = 0; k < steps; k++) {
      const ww = w * (1 - k / steps);
      this.put(parent, this.box, x, y + stepH * (k + 0.5), z, ww, stepH, depth, color);
    }
  }

  build(): THREE.BufferGeometry {
    return this.batch.build();
  }

  dispose(): void {
    for (const g of [this.box, this.cyl, this.cyl12, this.cone4, this.cone8, this.ico, this.plane, this.circle, this.vault]) g.dispose();
  }
}
