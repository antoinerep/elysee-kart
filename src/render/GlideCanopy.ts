/**
 * Parachute doré au-dessus d'un kart : ouverture (gonflement avec léger dépassement), fermeture (repli vers
 * l'arrière), roulis et tangage. 1 draw call, masqué hors vol, sans ombre. Utilisé par KartModel et GhostModel.
 */
import * as THREE from 'three';
import type { CharacterDef } from '../core/types';
import * as T from '../physics/tuning';
import { canopyGeometry, canopyMaterial } from './characters/canopies';

export class GlideCanopy {
  readonly mesh: THREE.Mesh;
  /** 0 = replié, 1 = ouvert. */
  openness = 0;
  /** Roulis / tangage lissés (rad), aussi appliqués à la caisse par KartModel. */
  roll = 0;
  pitch = 0;
  private sway = 0;

  constructor(def: CharacterDef) {
    this.mesh = new THREE.Mesh(canopyGeometry(def), canopyMaterial());
    this.mesh.name = 'glide-canopy';
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.visible = false;
  }

  /** `steer` −1..1 (+ = droite), `pitch` −1..1 (+ = piqué). Hors vol et replié : retour immédiat. */
  update(open: boolean, steer: number, pitch: number, dt: number): void {
    if (!open && this.openness <= 0 && this.roll === 0) return;
    this.openness = open ? Math.min(1, this.openness + dt / T.GLIDE_VISUAL_OPEN_TIME) : Math.max(0, this.openness - dt / T.GLIDE_VISUAL_CLOSE_TIME);
    const k = 1 - Math.exp(-7 * dt);
    this.roll += ((open ? steer * T.GLIDE_VISUAL_ROLL : 0) - this.roll) * k;
    this.pitch += ((open ? pitch * T.GLIDE_VISUAL_PITCH : 0) - this.pitch) * k;
    const o = this.openness;
    const m = this.mesh;
    m.visible = o > 0;
    if (o <= 0) {
      this.roll = this.pitch = 0;
      return;
    }
    this.sway += dt;
    // Gonflement : dépasse un peu 1 avant de se stabiliser.
    const s = Math.max(0.02, open ? o * (1 + 0.55 * (1 - o) * o * 2) : o);
    m.scale.set(s, 0.35 + 0.65 * s, s);
    m.rotation.set(this.pitch * 0.6 - (open ? 0 : (1 - o) * 0.7), 0, this.roll * 1.25 + Math.sin(this.sway * 2.3) * 0.025);
  }
}
