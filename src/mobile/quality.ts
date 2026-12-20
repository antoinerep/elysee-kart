/**
 * Préréglages de qualité graphique, appliqués sur le renderer / la scène existants (sans éditer Game.ts).
 * - `high`   : réglages desktop d'origine (pixelRatio ≤ 2, ombres 2048).
 * - `mobile` : pixelRatio ≤ 1.5, ombres 1024, particules ÷2, distance de rendu bornée au brouillard.
 * - `low`    : pixelRatio 1, ombres coupées, particules ÷2 (repli automatique si FPS < AUTO_LOW_FPS).
 * Forçage : `?quality=high|mobile|low`.
 */
import * as THREE from 'three';
import {
  MOBILE_FAR_MARGIN,
  MOBILE_LOW_PIXEL_RATIO,
  MOBILE_MAX_FAR,
  MOBILE_MAX_PIXEL_RATIO,
  MOBILE_PARTICLE_SCALE,
  MOBILE_SHADOW_MAP,
} from './config';

export type QualityLevel = 'high' | 'mobile' | 'low';

export interface QualitySettings {
  maxPixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  particleScale: number;
  /** Distance max de la caméra (m) ; Infinity = inchangée. */
  maxFar: number;
}

export const QUALITY_PRESETS: Record<QualityLevel, QualitySettings> = {
  high: { maxPixelRatio: 2, shadows: true, shadowMapSize: 2048, particleScale: 1, maxFar: Infinity },
  mobile: { maxPixelRatio: MOBILE_MAX_PIXEL_RATIO, shadows: true, shadowMapSize: MOBILE_SHADOW_MAP, particleScale: MOBILE_PARTICLE_SCALE, maxFar: MOBILE_MAX_FAR },
  low: { maxPixelRatio: MOBILE_LOW_PIXEL_RATIO, shadows: false, shadowMapSize: MOBILE_SHADOW_MAP, particleScale: MOBILE_PARTICLE_SCALE, maxFar: MOBILE_MAX_FAR },
};

export function parseQuality(search: string): QualityLevel | null {
  const v = new URLSearchParams(search).get('quality');
  return v === 'high' || v === 'mobile' || v === 'low' ? v : null;
}

/** Cibles accessibles via `window.__game.game` (renderer, scène, caméra, particules). */
export interface QualityTargets {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera?: THREE.PerspectiveCamera;
  particles?: { densityScale: number };
}

/** Applique un préréglage. Idempotent ; les matériaux sont recompilés seulement si les ombres basculent. */
export function applyQuality(t: QualityTargets, level: QualityLevel, devicePixelRatio = window.devicePixelRatio || 1): QualitySettings {
  const q = QUALITY_PRESETS[level];
  const r = t.renderer;
  const pr = Math.min(devicePixelRatio, q.maxPixelRatio);
  if (r.getPixelRatio() !== pr) {
    r.setPixelRatio(pr);
    const size = r.getSize(new THREE.Vector2());
    r.setSize(size.x, size.y, false);
  }
  const shadowsChanged = r.shadowMap.enabled !== q.shadows;
  r.shadowMap.enabled = q.shadows;
  t.scene.traverse((o) => {
    if (o instanceof THREE.DirectionalLight && o.castShadow) {
      if (o.shadow.mapSize.x !== q.shadowMapSize) {
        o.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
        o.shadow.map?.dispose();
        o.shadow.map = null;
      }
    }
    if (shadowsChanged && o instanceof THREE.Mesh) {
      const m = o.material as THREE.Material | THREE.Material[];
      if (Array.isArray(m)) for (const x of m) x.needsUpdate = true;
      else m.needsUpdate = true;
    }
  });
  if (t.particles) t.particles.densityScale = q.particleScale;
  if (t.camera) updateFar(t.camera, t.scene, q.maxFar);
  return q;
}

/**
 * Borne la distance de rendu au brouillard du circuit courant (+ marge), à appeler à chaque frame
 * (le circuit change le brouillard). Ne recalcule la projection que si la valeur change.
 */
export function updateFar(camera: THREE.PerspectiveCamera, scene: THREE.Scene, maxFar: number): void {
  if (!Number.isFinite(maxFar)) return;
  const fog = scene.fog;
  const target = fog instanceof THREE.Fog ? Math.min(maxFar, fog.far + MOBILE_FAR_MARGIN) : maxFar;
  if (Math.abs(camera.far - target) > 0.5) {
    camera.far = target;
    camera.updateProjectionMatrix();
  }
}
