/**
 * v0.2.3 — Icône d'état au-dessus des karts affectés (culbute, glissade, ralenti, bouclier, boost de pouvoir)
 * + halo coloré au sol autour du kart pendant l'effet. Couleur = famille d'objet (DESIGN §5).
 *
 * Coût : 1 sprite pré-alloué par kart (5 matériaux partagés, textures canvas dessinées une fois ; invisible
 * = 0 draw call) + 1 InstancedMesh d'anneaux pour TOUS les halos (1 draw call). Aucune allocation par frame.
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

function drawIcon(s: Exclude<KartStatus, 'none'>): THREE.CanvasTexture {
  const N = 128;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  if (g) {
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
  private readonly materials = new Map<KartStatus, THREE.SpriteMaterial>();
  private readonly sprites: THREE.Sprite[] = [];
  private readonly halos: THREE.InstancedMesh;
  private readonly colors: THREE.Color[] = [];
  /** État courant par kart (lu par les tests via `__game.kartStatus`). */
  readonly status: KartStatus[] = [];
  private readonly capacity: number;

  constructor(capacity = RACE_MAX_RACERS) {
    this.capacity = capacity;
    for (const s of STATUSES) {
      this.materials.set(s, new THREE.SpriteMaterial({ map: drawIcon(s), transparent: true, depthWrite: false, depthTest: false }));
      this.colors.push(new THREE.Color(STATUS_COLORS[s]));
    }
    const first = this.materials.get('spinout') as THREE.SpriteMaterial;
    for (let i = 0; i < capacity; i++) {
      const sp = new THREE.Sprite(first);
      sp.scale.set(ICON_SIZE, ICON_SIZE, 1);
      sp.renderOrder = 5;
      sp.visible = false;
      sp.frustumCulled = false;
      this.root.add(sp);
      this.sprites.push(sp);
      this.status.push('none');
    }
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
      const sp = this.sprites[i];
      const k = karts[i];
      const r = racers[i];
      const st: KartStatus = enabled && k && r ? kartStatus(k, r, powerBoost[i] ?? false) : 'none';
      this.status[i] = st;
      if (st === 'none') {
        sp.visible = false;
        continue;
      }
      const pos = positions[i];
      sp.visible = true;
      const mat = this.materials.get(st) as THREE.SpriteMaterial;
      if (sp.material !== mat) sp.material = mat;
      const y = r.isPlayer ? ICON_Y_PLAYER : bubbleActive(i) ? ICON_Y_BUBBLE : ICON_Y_RIVAL;
      sp.position.set(pos.x, pos.y + y + (k.gliding ? GLIDE_VISUAL_TAG_LIFT : 0), pos.z);
      sp.scale.set(ICON_SIZE * pulse, ICON_SIZE * pulse, 1);
      // halo au sol
      _p.set(pos.x, pos.y + 0.12, pos.z);
      _s.setScalar(pulse);
      _m.compose(_p, _q, _s);
      this.halos.setMatrixAt(n, _m);
      this.halos.setColorAt(n, this.colors[STATUSES.indexOf(st)]);
      n++;
    }
    this.halos.count = n;
    if (n > 0) {
      this.halos.instanceMatrix.needsUpdate = true;
      if (this.halos.instanceColor) this.halos.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const m of this.materials.values()) {
      m.map?.dispose();
      m.dispose();
    }
    this.halos.geometry.dispose();
    (this.halos.material as THREE.Material).dispose();
    this.root.removeFromParent();
  }
}
