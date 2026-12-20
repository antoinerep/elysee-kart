/**
 * Ballons « points de sondage » accrochés aux karts (mode Bataille) : sphères aux couleurs du parti,
 * ficelles, étiquettes « % » face caméra, éclatement animé. Tout en InstancedMesh :
 * 1 draw call pour les ballons, 1 pour les ficelles, 1 par chiffre (3) pour les étiquettes.
 * Aucune allocation dans `update`.
 */
import * as THREE from 'three';
import type { CharacterDef } from '../core/types';
import { createToonMaterial } from '../track/TrackBuilder';
import { BATTLE_BALLOONS } from './battleTuning';

/** Chiffres affichés sur les ballons (un par rang de ballon). */
export const BALLOON_LABELS = ['18 %', '24 %', '31 %'];
/** Position locale (kart) de chaque ballon : x (droite), y, z (arrière < 0). */
// Bas et écartés aux coins arrière : ne masquent pas la vue de la caméra qui suit le kart.
const OFFSETS: readonly [number, number, number][] = [
  [-1.0, 1.65, -0.85],
  [1.0, 1.75, -0.85],
  [0, 1.45, -1.55],
];
const POP_TIME = 0.3;
const R = 0.34;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _qs = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _base = new THREE.Vector3();
const _a = new THREE.Vector3();
const _c = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();

function labelTexture(text: string): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d');
  if (!g) return null;
  g.font = '900 40px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 8;
  g.strokeStyle = 'rgba(0,0,0,0.85)';
  g.strokeText(text, 64, 34);
  g.fillStyle = '#ffffff';
  g.fillText(text, 64, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Balloons {
  readonly root = new THREE.Group();
  private readonly spheres: THREE.InstancedMesh;
  private readonly strings: THREE.InstancedMesh;
  private readonly labels: THREE.InstancedMesh[] = [];
  private readonly n: number;
  /** Ballons affichés par kart (pour détecter les éclatements). */
  private readonly shown: number[];
  /** Éclatement en cours : temps restant par (kart, ballon). */
  private readonly pop: Float32Array;
  private readonly colors: number[][];
  private readonly labelCount = new Int32Array(BATTLE_BALLOONS);

  constructor(chars: readonly CharacterDef[]) {
    this.n = chars.length;
    const cap = this.n * BATTLE_BALLOONS;
    const sg = new THREE.SphereGeometry(R, 12, 9);
    sg.scale(1, 1.18, 1);
    this.spheres = new THREE.InstancedMesh(sg, createToonMaterial({ color: 0xffffff }), cap);
    this.spheres.name = 'battle-balloons';
    this.spheres.frustumCulled = false;
    const st = new THREE.CylinderGeometry(0.015, 0.015, 1, 4);
    st.translate(0, 0.5, 0);
    this.strings = new THREE.InstancedMesh(st, new THREE.MeshBasicMaterial({ color: 0x222222 }), cap);
    this.strings.name = 'battle-strings';
    this.strings.frustumCulled = false;
    this.root.add(this.spheres, this.strings);
    for (let b = 0; b < BATTLE_BALLOONS; b++) {
      const tex = labelTexture(BALLOON_LABELS[b] ?? '%');
      if (!tex) continue;
      const lm = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(0.76, 0.38),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }),
        this.n,
      );
      lm.name = `battle-labels-${b}`;
      lm.frustumCulled = false;
      lm.renderOrder = 2;
      this.labels.push(lm);
      this.root.add(lm);
    }
    this.shown = chars.map(() => BATTLE_BALLOONS);
    this.pop = new Float32Array(cap);
    this.colors = chars.map((c) => [c.colors.body, c.colors.accent, c.colors.body]);
    for (let i = 0; i < this.n; i++) {
      for (let b = 0; b < BATTLE_BALLOONS; b++) this.spheres.setColorAt(i * BATTLE_BALLOONS + b, _c.setHex(this.colors[i][b] ?? 0xffffff));
    }
    if (this.spheres.instanceColor) this.spheres.instanceColor.needsUpdate = true;
  }

  /**
   * Place les ballons. `balloons[i]` = ballons restants du kart i ; `pos`/`yaws` = visuels interpolés ;
   * `camera` = orientation des étiquettes. Renvoie le nombre d'éclatements détectés (son / particules).
   */
  update(dt: number, time: number, balloons: readonly number[], pos: readonly THREE.Vector3[], yaws: readonly number[], camera: THREE.Camera, onPop?: (i: number, at: THREE.Vector3) => void): void {
    let ns = 0;
    const nl = this.labelCount;
    nl.fill(0);
    for (let i = 0; i < this.n; i++) {
      const have = balloons[i] ?? 0;
      if (have < this.shown[i]) {
        for (let b = have; b < this.shown[i]; b++) this.pop[i * BATTLE_BALLOONS + b] = POP_TIME;
      }
      this.shown[i] = have;
      const p = pos[i];
      if (!p) continue;
      const yaw = yaws[i] ?? 0;
      const sy = Math.sin(yaw);
      const cy = Math.cos(yaw);
      for (let b = 0; b < BATTLE_BALLOONS; b++) {
        const idx = i * BATTLE_BALLOONS + b;
        const popping = this.pop[idx] > 0;
        if (b >= have && !popping) continue;
        const o = OFFSETS[b];
        const bob = Math.sin(time * 2.4 + i * 1.7 + b * 2.1) * 0.08;
        // local (x droite, z avant) → monde : avant = (sin, cos), droite = (-cos, sin)
        _p.set(p.x + -cy * o[0] + sy * o[2], p.y + o[1] + bob, p.z + sy * o[0] + cy * o[2]);
        _base.set(p.x + sy * -0.6, p.y + 0.9, p.z + cy * -0.6);
        let scale = 1;
        if (popping) {
          this.pop[idx] = Math.max(0, this.pop[idx] - dt);
          const u = 1 - this.pop[idx] / POP_TIME;
          scale = 1 + u * 0.9;
          if (this.pop[idx] === 0) {
            onPop?.(i, _p);
            continue;
          }
        }
        _q.identity();
        _s.setScalar(scale);
        _m.compose(_p, _q, _s);
        this.spheres.setColorAt(ns, _c.setHex(this.colors[i][b] ?? 0xffffff));
        this.spheres.setMatrixAt(ns, _m);
        ns++;
        // ficelle : du kart au bas du ballon
        _a.copy(_p);
        _a.y -= R * 1.1;
        _dir.subVectors(_a, _base);
        const len = _dir.length() || 1;
        _dir.multiplyScalar(1 / len);
        _qs.setFromUnitVectors(_up, _dir);
        _s.set(1, len, 1);
        _m.compose(_base, _qs, _s);
        this.strings.setMatrixAt(ns - 1, _m);
        // étiquette « % » face caméra, devant le ballon
        const lm = this.labels[b];
        if (lm && !popping) {
          _a.copy(_p);
          camera.getWorldPosition(_dir);
          _dir.sub(_p).normalize().multiplyScalar(R * 1.05);
          _a.add(_dir);
          _m.compose(_a, camera.quaternion, _s.setScalar(1));
          lm.setMatrixAt(nl[b]++, _m);
        }
      }
    }
    this.spheres.count = ns;
    this.strings.count = ns;
    this.spheres.instanceMatrix.needsUpdate = true;
    if (this.spheres.instanceColor) this.spheres.instanceColor.needsUpdate = true;
    this.strings.instanceMatrix.needsUpdate = true;
    for (let b = 0; b < this.labels.length; b++) {
      this.labels[b].count = nl[b];
      this.labels[b].instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    const meshes = [this.spheres, this.strings, ...this.labels];
    for (const m of meshes) {
      m.geometry.dispose();
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
  }
}
