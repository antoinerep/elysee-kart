/**
 * Zone couverte par la carte d'ombres : centrée un peu DEVANT le kart (la caméra ne voit presque rien derrière lui), ce
 * qui permet une zone plus petite à netteté égale. Le centre avance par texels entiers : les bords d'ombre ne
 * scintillent plus quand le kart roule.
 */
import * as THREE from 'three';

/** Direction de la lumière : position du soleil par rapport au point visé (m). */
export const LIGHT_OFFSET = new THREE.Vector3(28, 46, 18);
/** Demi-côté (m) et taille (px) de la carte d'ombres en vue unique : 3,6 cm par texel. */
export const SHADOW_HALF = 28;
export const SHADOW_MAP = 1536;
/** Avance de la zone dans l'axe de la caméra (m). */
export const SHADOW_AHEAD = 10;

const _m = new THREE.Matrix4().lookAt(LIGHT_OFFSET, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
const _right = new THREE.Vector3().setFromMatrixColumn(_m, 0);
const _up = new THREE.Vector3().setFromMatrixColumn(_m, 1);

/** Place le soleil au-dessus de `at`, avancé de `ahead` m selon `forward` (null = sur place). */
export function focusShadow(sun: THREE.DirectionalLight, at: THREE.Vector3, forward: THREE.Vector3 | null, ahead = SHADOW_AHEAD): void {
  const c = sun.target.position.copy(at);
  if (forward) {
    const l = Math.hypot(forward.x, forward.z);
    if (l > 1e-3) {
      c.x += (forward.x / l) * ahead;
      c.z += (forward.z / l) * ahead;
    }
  }
  const cam = sun.shadow.camera;
  const texel = (cam.right - cam.left) / sun.shadow.mapSize.x;
  const r = c.dot(_right);
  const u = c.dot(_up);
  c.addScaledVector(_right, Math.round(r / texel) * texel - r).addScaledVector(_up, Math.round(u / texel) * texel - u);
  sun.position.copy(c).add(LIGHT_OFFSET);
}
