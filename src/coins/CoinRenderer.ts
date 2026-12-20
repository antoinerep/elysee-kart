/**
 * Rendu des pièces « 1 € RF » : un seul InstancedMesh (1 draw call, pas d'ombre portée) pour les pièces de
 * circuit + le pool de pièces éjectées. Disque low-poly doré (MeshToonMaterial), attribut couleur blanc
 * (tranche légèrement plus sombre) ; face « RF » + Marianne stylisée dessinée sur un canvas procédural
 * (navigateur uniquement). Rotation + flottement par matrices pré-allouées : zéro allocation par frame.
 */
import * as THREE from 'three';
import { COIN_NONE, type CoinSystem } from './CoinSystem';

const RADIUS = 0.55;
const THICK = 0.12;
const SPIN_RATE = 3.2;
const BOB_AMP = 0.12;
const BOB_RATE = 2.6;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

let faceTexture: THREE.Texture | null | undefined;

/** Face de la pièce : or, anneau, « RF », profil stylisé coiffé d'un bonnet phrygien (dessin maison). */
function coinFace(): THREE.Texture | null {
  if (faceTexture !== undefined) return faceTexture;
  faceTexture = null;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (!g) return null;
  const grad = g.createRadialGradient(52, 48, 8, 64, 64, 64);
  grad.addColorStop(0, '#fff3b0');
  grad.addColorStop(0.6, '#ffd23f');
  grad.addColorStop(1, '#c98a10');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#a86d06';
  g.lineWidth = 6;
  g.beginPath();
  g.arc(64, 64, 56, 0, Math.PI * 2);
  g.stroke();
  // Profil stylisé (bonnet phrygien) à gauche
  g.fillStyle = '#b97a0a';
  g.beginPath();
  g.moveTo(30, 92);
  g.quadraticCurveTo(26, 60, 40, 44);
  g.quadraticCurveTo(52, 30, 66, 40);
  g.quadraticCurveTo(58, 46, 60, 54);
  g.lineTo(56, 62);
  g.lineTo(60, 66);
  g.quadraticCurveTo(54, 80, 50, 92);
  g.closePath();
  g.fill();
  // « RF »
  g.fillStyle = '#8a5600';
  g.font = 'bold 40px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('RF', 86, 72);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  faceTexture = t;
  return t;
}

export class CoinRenderer {
  readonly mesh: THREE.InstancedMesh;
  private readonly sys: CoinSystem;

  constructor(sys: CoinSystem) {
    this.sys = sys;
    const geo = new THREE.CylinderGeometry(RADIUS, RADIUS, THICK, 14, 1);
    geo.rotateX(Math.PI / 2); // faces vers ±Z, rotation autour de Y
    const n = geo.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    const normal = geo.getAttribute('normal');
    for (let i = 0; i < n; i++) {
      // tranche (normale ⟂ Z) un peu plus sombre que les faces
      const rim = Math.abs(normal.getZ(i)) < 0.5 ? 0.78 : 1;
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = rim;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const map = coinFace();
    const mat = new THREE.MeshToonMaterial({
      color: map ? 0xffffff : 0xffc62a,
      map,
      vertexColors: true,
      emissive: 0x7a5200,
      emissiveIntensity: 0.35,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, sys.capacity);
    this.mesh.name = 'coins';
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.render(0);
  }

  /** Met à jour les matrices (appelé une fois par frame). */
  render(time: number): void {
    const s = this.sys;
    const mesh = this.mesh;
    for (let i = 0; i < s.capacity; i++) {
      const st = s.state[i];
      if (st === COIN_NONE) {
        mesh.setMatrixAt(i, _zero);
        continue;
      }
      const ph = i * 0.7;
      _q.setFromAxisAngle(UP, time * SPIN_RATE + ph);
      // pièce éjectée pas encore ramassable : légèrement réduite et clignotante
      const sc = i >= s.fixedCount && s.timer[i] > 0 ? 0.7 + 0.15 * Math.sin(time * 30) : 1;
      _scale.set(sc, sc, sc);
      _pos.set(s.px[i], s.py[i] + Math.sin(time * BOB_RATE + ph) * BOB_AMP, s.pz[i]);
      _m.compose(_pos, _q, _scale);
      mesh.setMatrixAt(i, _m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
