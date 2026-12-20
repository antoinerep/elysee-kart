/**
 * Berlin — palette et utilitaires de modélisation.
 * Réutilise la boîte à outils low-poly de Hambourg (`PropKit`, découpe/recoloration de triangles).
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';

export { PropKit, filterTriangles, recolorTriangles, triCountOf, placeY } from '../hambourg/kit';

/** Palette (docs/research-berlin.md §4) + teintes d'appoint. */
export const BER = {
  asphalt: 0x6b6f76,
  cobble: 0x9a9a98,
  cobbleDark: 0x85857f,
  brick: 0x8c3b2a,
  brickDark: 0x6f2e22,
  green: 0x5e8c3f,
  greenDark: 0x4a7433,
  lawn: 0x79a352,
  verdigris: 0x6fa88f,
  metal: 0xc9d1d6,
  yellow: 0xf2c200,
  sky: 0xb8c4cf,
  sandstone: 0xd9ccb0,
  sandstoneShade: 0xbfae8e,
  stone: 0xd6d0c4,
  stoneShade: 0xb3ab9c,
  glass: 0x9fc4cf,
  glassDark: 0x4f6f7d,
  gold: 0xe0b12f,
  concrete: 0xbab6ae,
  concreteDark: 0x8f8b84,
  window: 0x3e4a57,
  red: 0xc8102e,
  white: 0xf2f0ea,
  black: 0x24262a,
  water: 0x4f7f7a,
  waterDeep: 0x466f6b,
  bikeLane: 0x9b4b3a,
  rail: 0x3b3d42,
  pavement: 0xa9a49a,
  trunk: 0x5a4330,
  sandbag: 0xc8b48a,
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
export function berlinMaterial(params: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  return createToonMaterial({ vertexColors: true, ...params });
}

/** Distance (plan XZ) d'un point à une polyligne. */
export function distToPolyline(pts: ReadonlyArray<readonly [number, number]>, x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const ex = bx - ax;
    const ez = bz - az;
    const l2 = ex * ex + ez * ez || 1e-9;
    let f = ((x - ax) * ex + (z - az) * ez) / l2;
    f = f < 0 ? 0 : f > 1 ? 1 : f;
    const d = Math.hypot(ax + ex * f - x, az + ez * f - z);
    if (d < best) best = d;
  }
  return best;
}
