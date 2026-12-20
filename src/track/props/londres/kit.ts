/**
 * Londres — palette et utilitaires de modélisation.
 * Réutilise la boîte à outils low-poly commune (`PropKit` de Hambourg, utilitaires de Berlin).
 *
 * Palette (docs/research-cities-3.md §B3) : rouge vif (bus, cabines), noir (taxis, grilles), brique
 * brune/jaune (maisons géorgiennes), pierre dorée (Parlement), verre bleuté (City) ; ciel gris laiteux.
 */
import * as THREE from 'three';
import type { PropKit as Kit } from '../hambourg/kit';

export { PropKit, filterTriangles, recolorTriangles, triCountOf, placeY } from '../hambourg/kit';
export { distToPolyline, whiteVertexColors } from '../berlin/kit';

export const LON = {
  asphalt: 0x5d6168,
  asphaltWet: 0x52575e,
  cobble: 0x8d8a84,
  cobbleDark: 0x7a7771,
  red: 0xd0161c,
  redDark: 0x9e1015,
  black: 0x1c1d20,
  white: 0xf2f0ea,
  cream: 0xeee6d2,
  yellowLine: 0xf0c419,
  /** Brique de Londres : brune (stock) et jaune (London stock brick). */
  brick: 0x8f5a42,
  brickDark: 0x6e4232,
  brickYellow: 0xc2a477,
  brickYellowDark: 0xa48a62,
  slate: 0x4f565e,
  /** Pierre dorée du Parlement (calcaire d'Anston). */
  goldStone: 0xd8bd84,
  goldStoneShade: 0xb99d66,
  /** Pierre de Portland (St Paul, Whitehall). */
  portland: 0xe6e1d4,
  portlandShade: 0xc9c2b2,
  /** Pierre grise de Tower Bridge. */
  bridgeStone: 0xb9b2a4,
  bridgeStoneShade: 0x9a9384,
  bridgeBlue: 0x7fb3d8,
  bridgeBlueDark: 0x4f86b0,
  lead: 0x8b968f,
  leadDark: 0x6c7770,
  verdigris: 0x5f8c7c,
  spire: 0x55665f,
  gold: 0xe2b33a,
  glass: 0x9fbccc,
  glassDark: 0x5d7a8c,
  glassGreen: 0x6f9a8a,
  concrete: 0xb5b1a8,
  window: 0x2f3842,
  water: 0x60736f,
  waterDeep: 0x56685f,
  granite: 0x8e8b85,
  lawn: 0x6f9a4c,
  lawnDark: 0x5f8a41,
  trunk: 0x5d4a36,
  plane: 0x6b9548,
  pavement: 0xa8a49b,
  sky: 0xc5cad0,
} as const;

/** Primitives très basses (petits objets : têtes, globes, houppiers) — 24–36 triangles. */
const LOW = {
  dome: new THREE.SphereGeometry(1, 6, 2, 0, Math.PI * 2, 0, Math.PI / 2),
  ball: new THREE.SphereGeometry(1, 6, 3),
};
const _lm = new THREE.Matrix4();
const _lp = new THREE.Vector3();
const _ls = new THREE.Vector3();
const _lq = new THREE.Quaternion();

/** Demi-sphère basse (rayon r, hauteur h, base à y) ou sphère (`ball`), dans le repère `parent`. */
export function lowDome(k: Kit, x: number, y: number, z: number, r: number, h: number, color: number, parent?: THREE.Matrix4, ball = false): void {
  _lm.compose(_lp.set(x, y, z), _lq.identity(), _ls.set(r, h, r));
  if (parent) _lm.premultiply(parent);
  k.batch.add(ball ? LOW.ball : LOW.dome, _lm, color);
}
