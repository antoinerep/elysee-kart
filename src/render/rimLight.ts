/**
 * Liseré clair des karts et des pilotes : un peu de la lumière du ciel sur les bords de la silhouette, surtout ceux
 * tournés vers le haut. Sur les formes rondes seulement (tête, coiffure, coque) : une face plate vue de biais blanchirait en
 * entier. Il éclaircit la teinte de la pièce plus qu'il ne la blanchit : les couleurs restent celles du camp. Quelques opérations dans le shader toon, sans passe ni maillage. Une seule couleur pour tous les
 * matériaux ; noire, le liseré est coupé (qualité Basse) sans recompiler.
 */
import * as THREE from 'three';

/** Force du liseré selon la lumière du ciel (1 = plein jour) : la nuit, il en garde assez pour détacher un kart sombre. */
export const RIM_MIN = 0.9;
export const RIM_DAY = 2.2;
/** Finesse : plus grand = plus étroit. */
const RIM_POWER = 3;

const uRim = { value: new THREE.Color(0, 0, 0) };

/** Teinte du ciel (lumière hémisphérique) et sa force, 1 en plein jour ; null = pas de liseré. */
export function setRim(sky: THREE.Color | null, day = 1): void {
  if (sky) uRim.value.copy(sky).multiplyScalar((RIM_MIN + RIM_DAY * day) / Math.max(1e-3, sky.r, sky.g, sky.b));
  else uRim.value.setRGB(0, 0, 0);
}

export function rimColor(): Readonly<THREE.Color> {
  return uRim.value;
}

/** Une sous-classe, et non un `onBeforeCompile` posé après coup : `clone()` (lot, kart estompé) le perdrait. */
export class RimToonMaterial extends THREE.MeshToonMaterial {
  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    shader.uniforms.uRim = uRim;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;').replace(
      '#include <opaque_fragment>',
      `float rimEdge = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
	float rimCurve = smoothstep( 0.0015, 0.008, fwidth( rimEdge ) );
	outgoingLight += uRim * ( 0.22 + 0.78 * diffuseColor.rgb ) * ( rimCurve * pow( rimEdge, ${RIM_POWER.toFixed(1)} ) * ( 0.6 + 0.4 * normal.y ) );
	#include <opaque_fragment>`,
    );
  }

  override customProgramCacheKey(): string {
    return 'kart-rim';
  }
}
