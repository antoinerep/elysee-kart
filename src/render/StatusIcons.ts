/**
 * v0.2.3 — Icône d'état au-dessus des karts affectés (culbute, glissade, ralenti, bouclier, boost de pouvoir)
 * + halo coloré au sol autour du kart pendant l'effet. Couleur = famille d'objet (DESIGN §5).
 *
 * Coût : 2 draw calls quel que soit le nombre de karts, aucun sans icône : un maillage pour toutes les icônes (feuille
 * commune, rectangles posés face à la caméra de chaque vue par `sync`), un InstancedMesh pour tous les halos.
 * Aucune allocation par frame.
 */
import * as THREE from 'three';
import type { RacerState } from '../core/types';
import type { Kart } from '../physics/Kart';
import { GLIDE_VISUAL_TAG_LIFT, RACE_MAX_RACERS } from '../physics/tuning';
import { FAMILY_COLORS } from '../ui/powers';

export type KartStatus = 'none' | 'spinout' | 'slip' | 'slow' | 'shield' | 'boost';
const STATUSES: Exclude<KartStatus, 'none'>[] = ['spinout', 'slip', 'slow', 'shield', 'boost'];

export const STATUS_COLORS: Record<Exclude<KartStatus, 'none'>, string> = {
  spinout: FAMILY_COLORS.projectile,
  slip: FAMILY_COLORS.piege,
  slow: FAMILY_COLORS.special,
  shield: FAMILY_COLORS.defense,
  boost: FAMILY_COLORS.boost,
};

/** Hauteur de l'icône au-dessus du kart (m) : rivaux (au-dessus de l'étiquette), joueur, bulle BD active. */
const ICON_Y_RIVAL = 3.15;
const ICON_Y_PLAYER = 2.4;
const ICON_Y_BUBBLE = 4.45;
const ICON_SIZE = 0.95;
const HALO_INNER = 1.25;
const HALO_OUTER = 1.65;

/** État lisible d'un kart (priorité : culbute > glissade > ralenti > bouclier > boost de pouvoir). */
export function kartStatus(k: Kart, r: RacerState, powerBoost: boolean): KartStatus {
  if (k.spinoutTime > 0) return 'spinout';
  if (k.slipTime > 0 || k.gripTime > 0) return 'slip';
  if (k.slowTime > 0 && k.slowMult < 1) return 'slow';
  if (r.shieldTime > 0) return 'shield';
  if (powerBoost && k.boostTime > 0) return 'boost';
  return 'none';
}

/** Côté d'une case de la feuille d'icônes (px) ; le dessin laisse une marge, les cases voisines ne se mélangent pas au loin. */
const CELL = 128;

function drawIcon(s: Exclude<KartStatus, 'none'>, g: CanvasRenderingContext2D): void {
  const col = STATUS_COLORS[s];
  g.fillStyle = col;
  g.strokeStyle = '#10132a';
  g.lineWidth = 8;
  g.beginPath();
  g.arc(64, 64, 54, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.strokeStyle = '#ffffff';
  g.fillStyle = '#ffffff';
  g.lineWidth = 11;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  if (s === 'spinout') {
    // flèche circulaire (culbute)
    g.arc(64, 64, 28, -Math.PI * 0.2, Math.PI * 1.45);
    g.stroke();
    g.beginPath();
    g.moveTo(90, 38);
    g.lineTo(96, 62);
    g.lineTo(72, 58);
    g.closePath();
    g.fill();
  } else if (s === 'slip') {
    // vagues (glissade)
    for (let row = 0; row < 2; row++) {
      const y = 52 + row * 24;
      g.moveTo(30, y);
      g.bezierCurveTo(44, y - 14, 52, y + 14, 64, y);
      g.bezierCurveTo(76, y - 14, 84, y + 14, 98, y);
    }
    g.stroke();
  } else if (s === 'slow') {
    // double chevron vers le bas (ralenti)
    g.moveTo(38, 36);
    g.lineTo(64, 60);
    g.lineTo(90, 36);
    g.moveTo(38, 66);
    g.lineTo(64, 90);
    g.lineTo(90, 66);
    g.stroke();
  } else if (s === 'shield') {
    g.moveTo(64, 26);
    g.lineTo(94, 38);
    g.lineTo(94, 62);
    g.quadraticCurveTo(92, 90, 64, 104);
    g.quadraticCurveTo(36, 90, 34, 62);
    g.lineTo(34, 38);
    g.closePath();
    g.stroke();
  } else {
    // double chevron vers le haut (boost)
    g.moveTo(38, 62);
    g.lineTo(64, 38);
    g.lineTo(90, 62);
    g.moveTo(38, 92);
    g.lineTo(64, 68);
    g.lineTo(90, 92);
    g.stroke();
  }
}

/** Les cinq icônes côte à côte, dans l'ordre de `STATUSES`. */
function iconSheet(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = CELL * STATUSES.length;
  c.height = CELL;
  const g = c.getContext('2d');
  if (g) {
    STATUSES.forEach((s, i) => {
      g.setTransform(1, 0, 0, 1, i * CELL, 0);
      drawIcon(s, g);
    });
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);

export class StatusIcons {
  readonly root = new THREE.Group();
  /** Toutes les icônes : quatre sommets par kart affecté, de la plus lointaine à la plus proche. */
  readonly icons: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly pos: THREE.BufferAttribute;
  private readonly uv: THREE.BufferAttribute;
  /** Icônes montrées : centre, case de la feuille, taille ; puis ordre de dessin et profondeur pour la vue en cours. */
  private readonly at: Float32Array;
  private readonly cell: Uint8Array;
  private size = ICON_SIZE;
  private shown = 0;
  private readonly order: Uint8Array;
  private readonly depth: Float32Array;
  private readonly halos: THREE.InstancedMesh;
  private readonly colors: THREE.Color[] = [];
  /** État courant par kart (lu par les tests via `__game.kartStatus`). */
  readonly status: KartStatus[] = [];
  private readonly capacity: number;

  constructor(capacity = RACE_MAX_RACERS) {
    this.capacity = capacity;
    for (const s of STATUSES) this.colors.push(new THREE.Color(STATUS_COLORS[s]));
    for (let i = 0; i < capacity; i++) this.status.push('none');
    this.at = new Float32Array(capacity * 3);
    this.cell = new Uint8Array(capacity);
    this.order = new Uint8Array(capacity);
    this.depth = new Float32Array(capacity);
    this.pos = new THREE.BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(THREE.DynamicDrawUsage);
    this.uv = new THREE.BufferAttribute(new Float32Array(capacity * 8), 2).setUsage(THREE.DynamicDrawUsage);
    const index = new Uint16Array(capacity * 6);
    for (let i = 0; i < capacity; i++) index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.pos);
    g.setAttribute('uv', this.uv);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    this.icons = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: iconSheet(), transparent: true, depthWrite: false, depthTest: false }));
    this.icons.name = 'status-icons';
    this.icons.renderOrder = 5;
    this.icons.frustumCulled = false;
    this.icons.visible = false;
    this.root.add(this.icons);
    const ring = new THREE.RingGeometry(HALO_INNER, HALO_OUTER, 32, 1);
    ring.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.halos = new THREE.InstancedMesh(ring, mat, capacity);
    this.halos.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.halos.frustumCulled = false;
    this.halos.renderOrder = 2;
    for (let i = 0; i < capacity; i++) {
      this.halos.setMatrixAt(i, _zero);
      this.halos.setColorAt(i, _c.setRGB(1, 1, 1));
    }
    this.halos.count = 0;
    this.root.add(this.halos);
  }

  /**
   * Met à jour icônes et halos. `positions` = positions interpolées, `bubbleActive(i)` décale l'icône
   * au-dessus d'une bulle BD, `powerBoost[i]` = boost issu d'un pouvoir (pas d'un pad/mini-turbo).
   */
  update(
    karts: readonly Kart[],
    racers: readonly RacerState[],
    positions: readonly THREE.Vector3[],
    powerBoost: readonly boolean[],
    bubbleActive: (i: number) => boolean,
    time: number,
    enabled: boolean,
  ): void {
    let n = 0;
    const pulse = 1 + Math.sin(time * 10) * 0.08;
    for (let i = 0; i < this.capacity; i++) {
      const k = karts[i];
      const r = racers[i];
      const st: KartStatus = enabled && k && r ? kartStatus(k, r, powerBoost[i] ?? false) : 'none';
      this.status[i] = st;
      if (st === 'none') continue;
      const pos = positions[i];
      const kind = STATUSES.indexOf(st);
      const y = r.isPlayer ? ICON_Y_PLAYER : bubbleActive(i) ? ICON_Y_BUBBLE : ICON_Y_RIVAL;
      this.at[n * 3] = pos.x;
      this.at[n * 3 + 1] = pos.y + y + (k.gliding ? GLIDE_VISUAL_TAG_LIFT : 0);
      this.at[n * 3 + 2] = pos.z;
      this.cell[n] = kind;
      // halo au sol
      _p.set(pos.x, pos.y + 0.12, pos.z);
      _s.setScalar(pulse);
      _m.compose(_p, _q, _s);
      this.halos.setMatrixAt(n, _m);
      this.halos.setColorAt(n, this.colors[kind]);
      n++;
    }
    this.halos.count = n;
    this.shown = n;
    this.size = ICON_SIZE * pulse;
    this.icons.visible = n > 0;
    if (n > 0) {
      this.halos.instanceMatrix.needsUpdate = true;
      if (this.halos.instanceColor) this.halos.instanceColor.needsUpdate = true;
    }
  }

  /** Avant le rendu d'une vue : pose les icônes face à `camera`, les plus proches par-dessus. */
  sync(camera: THREE.Camera): void {
    const n = this.shown;
    if (n === 0) return;
    const { at, order, depth } = this;
    const v = camera.matrixWorldInverse.elements;
    for (let i = 0; i < n; i++) {
      const z = v[2] * at[i * 3] + v[6] * at[i * 3 + 1] + v[10] * at[i * 3 + 2];
      let k = i;
      for (; k > 0 && depth[k - 1] > z; k--) {
        depth[k] = depth[k - 1];
        order[k] = order[k - 1];
      }
      depth[k] = z;
      order[k] = i;
    }
    const c = camera.matrixWorld.elements;
    const h = this.size / 2;
    const p = this.pos.array as Float32Array;
    const uv = this.uv.array as Float32Array;
    for (let k = 0; k < n; k++) {
      const i = order[k];
      for (let e = 0; e < 4; e++) {
        // Coins : bas gauche, bas droite, haut droite, haut gauche.
        const x = e === 1 || e === 2 ? 1 : 0;
        const y = e >= 2 ? 1 : 0;
        const o = (k * 4 + e) * 3;
        for (let a = 0; a < 3; a++) p[o + a] = at[i * 3 + a] + (x * 2 - 1) * h * c[a] + (y * 2 - 1) * h * c[4 + a];
        uv[(k * 4 + e) * 2] = (this.cell[i] + x) / STATUSES.length;
        uv[(k * 4 + e) * 2 + 1] = y;
      }
    }
    this.pos.needsUpdate = true;
    this.uv.needsUpdate = true;
    this.icons.geometry.setDrawRange(0, n * 6);
  }

  dispose(): void {
    this.icons.material.map?.dispose();
    this.icons.material.dispose();
    this.icons.geometry.dispose();
    this.halos.geometry.dispose();
    (this.halos.material as THREE.Material).dispose();
    this.root.removeFromParent();
  }
}
