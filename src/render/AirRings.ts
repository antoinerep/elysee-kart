/**
 * Anneaux de boost aériens (`TrackData.airRings`) : un seul InstancedMesh (1 draw call, sans ombre), animé par
 * matrices pré-allouées. Un anneau pris par un joueur local pulse un court instant. Zéro allocation par frame.
 */
import * as THREE from 'three';
import type { AirRing } from '../core/types';
import { GLIDE_RINGS_MAX } from '../physics/tuning';
import { PartBuilder, GOLD } from './characters/builder';

const Z = new THREE.Vector3(0, 0, 1);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _spin = new THREE.Quaternion();
const _s = new THREE.Vector3();
const FLASH_TIME = 0.4;

export class AirRingRenderer {
  readonly mesh: THREE.InstancedMesh;
  private readonly rings: readonly AirRing[];
  private readonly base: THREE.Quaternion[] = [];
  private readonly flash: Float32Array;
  private lastTime = 0;

  constructor(rings: readonly AirRing[]) {
    this.rings = rings.slice(0, GLIDE_RINGS_MAX);
    this.flash = new Float32Array(this.rings.length);
    const b = new PartBuilder();
    b.torus(GOLD, 1, 0.07, 6, 24, 0, 0, 0);
    // Chevrons turquoise tournés vers le centre : même langage que les pads de boost.
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      b.cone(0x27e0ff, 0.1, 0.24, 4, Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0, 0, 0, a + Math.PI / 2);
    }
    this.mesh = new THREE.InstancedMesh(b.build(), new THREE.MeshBasicMaterial({ vertexColors: true }), this.rings.length);
    this.mesh.name = 'air-rings';
    for (const r of this.rings) this.base.push(new THREE.Quaternion().setFromUnitVectors(Z, r.forward.clone().normalize()));
    this.render(0);
    this.mesh.computeBoundingSphere();
  }

  /** Anneau le plus proche d'un point : pulse (passage réussi). */
  hit(p: THREE.Vector3): void {
    let best = -1;
    let bd = Infinity;
    for (let i = 0; i < this.rings.length; i++) {
      const d = this.rings[i].position.distanceToSquared(p);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best >= 0) this.flash[best] = FLASH_TIME;
  }

  render(time: number): void {
    const dt = Math.max(0, time - this.lastTime);
    this.lastTime = time;
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      const f = (this.flash[i] = Math.max(0, this.flash[i] - dt)) / FLASH_TIME;
      _spin.setFromAxisAngle(Z, time * 0.8 + i);
      _q.multiplyQuaternions(this.base[i], _spin);
      _s.setScalar(r.radius * (1 + 0.04 * Math.sin(time * 4 + i) + 0.35 * f));
      this.mesh.setMatrixAt(i, _m.compose(r.position, _q, _s));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
