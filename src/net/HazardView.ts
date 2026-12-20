/**
 * Dangers en vol côté client (projectiles, pièges) rejoués depuis les snapshots de l'hôte :
 * un seul InstancedMesh (1 draw call), couleur par type. L'ItemSystem du client n'en crée jamais lui-même.
 */
import * as THREE from 'three';
import { NET_MAX_PROJECTILES } from '../physics/tuning';
import type { Snapshot } from './protocol';

/** Couleurs par code HAZARD_KINDS : other, tract, douane, express, guided, censure. */
const COLORS = [0xffffff, 0xffe066, 0xd7263d, 0xff4d4d, 0x3a86ff, 0x222222];
const SCALES = [0.5, 0.9, 1.2, 0.45, 0.5, 0.55];

const _m = new THREE.Matrix4();
const _c = new THREE.Color();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();

export class HazardView {
  readonly mesh: THREE.InstancedMesh;

  constructor() {
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const mat = new THREE.MeshToonMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, NET_MAX_PROJECTILES);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    for (let i = 0; i < NET_MAX_PROJECTILES; i++) this.mesh.setColorAt(i, _c.setHex(COLORS[0]));
  }

  update(s: Snapshot): void {
    const n = Math.min(s.hazardCount, NET_MAX_PROJECTILES);
    for (let i = 0; i < n; i++) {
      const h = s.hazards[i];
      const k = h.kind < COLORS.length ? h.kind : 0;
      const sc = SCALES[k];
      _s.set(sc, k === 1 ? sc * 0.25 : sc, sc);
      _p.set(h.x, h.y, h.z);
      _m.compose(_p, _q, _s);
      this.mesh.setMatrixAt(i, _m);
      this.mesh.setColorAt(i, _c.setHex(COLORS[k]));
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
