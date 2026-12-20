/**
 * Marseille — palette méditerranéenne et utilitaires de modélisation.
 * Réutilise la boîte à outils low-poly de Hambourg (`PropKit`, découpe/recoloration de triangles).
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';

export { PropKit, filterTriangles, recolorTriangles, triCountOf, placeY } from '../hambourg/kit';

/** Palette (docs/research-cities-3.md §B1) : blanc calcaire, bleu azur, ocre, vert olive, tuiles. */
export const MRS = {
  asphalt: 0x6e6a66,
  limestone: 0xece4d2,
  limestoneShade: 0xcfc4ad,
  rock: 0xe2dccb,
  rockShade: 0xbdb3a0,
  quay: 0xd8ccb2,
  quayEdge: 0xb9ab8e,
  pavement: 0xd9cbb0,
  ochre: 0xd99a4e,
  ochreLight: 0xe8b872,
  sand: 0xe9d6a6,
  terracotta: 0xc8643c,
  terracottaDark: 0xa64e2e,
  olive: 0x8f9a4c,
  oliveDark: 0x6f7a3a,
  garrigue: 0xa3a25e,
  pine: 0x4f6b32,
  pineDark: 0x3e5728,
  trunk: 0x6b5038,
  azure: 0x2f8fd0,
  sea: 0x1f7fb8,
  seaDeep: 0x175f96,
  lagoon: 0x2bb3c0,
  white: 0xf7f4ec,
  cream: 0xf0e2c4,
  green: 0x2f5d3a,
  shutterGreen: 0x3f7a52,
  shutterBlue: 0x3a77a8,
  gold: 0xe9b832,
  steel: 0xd7dde2,
  mirror: 0xe6eef3,
  black: 0x2a2a2e,
  concrete: 0x3c3f44,
  red: 0xc8342c,
  navy: 0x24406e,
  window: 0x3b4450,
  sardine: 0x8fb0c4,
  sardineBelly: 0xe4ecef,
  soap: 0x9fae6a,
  soapCream: 0xe8dcae,
  pastis: 0xf2d75a,
} as const;

/** Une géométrie instanciée sous un matériau à vertex colors doit porter `color` (sinon : noire). */
export function whiteVertexColors(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!geo.getAttribute('color')) {
    const n = geo.getAttribute('position').count;
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  }
  return geo;
}

/** Matériau toon à vertex colors (décor). */
export function marseilleMaterial(params: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  return createToonMaterial({ vertexColors: true, ...params });
}

/** smoothstep borné de e0 (→ 0) à e1 (→ 1), e0 > e1 accepté. */
export function step(e0: number, e1: number, x: number): number {
  const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return k * k * (3 - 2 * k);
}

/** Point (x, z) dans un rectangle {x0,x1,z0,z1} (avec marge). */
export function inBox(b: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number, m = 0): boolean {
  return x >= b.x0 - m && x <= b.x1 + m && z >= b.z0 - m && z <= b.z1 + m;
}
