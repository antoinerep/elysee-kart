/**
 * Suspend la passe d'ombres en pleine course. Couper `shadowMap.enabled` recompilerait tous les matériaux (une saccade,
 * sur un appareil qui saccade déjà) : on garde les matériaux, on vide une fois la carte d'ombres, puis on ne la rend plus.
 */
import * as THREE from 'three';

const _color = new THREE.Color();

export class ShadowPause {
  private on = false;
  private emptied: THREE.WebGLRenderTarget | null = null;

  set(on: boolean): void {
    this.on = on;
    if (!on) this.emptied = null;
  }

  /** Avant chaque rendu. Renvoie vrai si la passe d'ombres doit être rendue. */
  apply(renderer: THREE.WebGLRenderer, sun: THREE.DirectionalLight): boolean {
    const map = sun.shadow.map as THREE.WebGLRenderTarget | null;
    // Carte absente (première image, taille changée) : une passe normale la crée d'abord.
    const run = !this.on || map === null || !renderer.shadowMap.enabled;
    renderer.shadowMap.autoUpdate = run;
    if (run || map === this.emptied) return run;
    const target = renderer.getRenderTarget();
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(_color);
    renderer.setRenderTarget(map);
    renderer.setClearColor(0xffffff, 1);
    renderer.clear(true, true, false);
    renderer.setClearColor(_color, alpha);
    renderer.setRenderTarget(target);
    this.emptied = map;
    return false;
  }
}
