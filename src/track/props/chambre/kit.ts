/**
 * La Chambre — palette « chambre d'enfant, fin d'après-midi » et utilitaires de modélisation.
 * Réutilise la boîte à outils low-poly de Hambourg (`PropKit`, découpe / recoloration de triangles).
 */
import * as THREE from 'three';
import type { PropKit } from '../hambourg/kit';

export { PropKit, filterTriangles, recolorTriangles, triCountOf, placeY } from '../hambourg/kit';

export const CH = {
  // Pièce
  wallA: 0xaadcf5,
  wallB: 0x98cfef,
  frieze: 0xffe08a,
  skirting: 0xfbf6ea,
  ceiling: 0xe9f1f8,
  parquetA: 0xdda257,
  parquetB: 0xd0934a,
  parquetC: 0xe6b069,
  // Tapis-circuit
  rug: 0x4fae62,
  rugDark: 0x3f9653,
  rugCream: 0xfff0cf,
  rugCoral: 0xf0705a,
  rugRoad: 0x69758a,
  rugWater: 0x5cc0e8,
  // Bureau
  desk: 0xb87539,
  deskDark: 0x8f5627,
  deskLight: 0xc98648,
  mat: 0x1f7f88,
  matLight: 0x2b929b,
  ruler: 0xffd23c,
  rulerDark: 0xe0a91c,
  ink: 0x2a2f3c,
  steel: 0xb9c0ca,
  steelDark: 0x7f8896,
  lamp: 0xe8463c,
  lampDark: 0xb5302a,
  light: 0xffedaa,
  // Lit
  duvet: 0x4a8fe0,
  duvetLight: 0x6aa8ee,
  dot: 0xf7fbff,
  quiltRed: 0xe03c43,
  quiltPink: 0xf58d86,
  quiltWhite: 0xfff6ec,
  pillow: 0xffffff,
  pillowShade: 0xe4ecf7,
  mattress: 0xf6ecd8,
  frame: 0xfdf7ea,
  frameShade: 0xdccfb4,
  sheetA: 0xbfe0fb,
  sheetB: 0x93c6f2,
  // Sous le lit
  darkFloor: 0x342c4c,
  darkFloorB: 0x3d3458,
  darkRoof: 0x241e38,
  glow: 0x9dffb0,
  // Étagère
  shelf: 0x8e5530,
  shelfDark: 0x6d3f22,
  shelfLight: 0xa2673c,
  page: 0xfff8e8,
  // Jouets et divers
  red: 0xe5383b,
  blue: 0x2467d1,
  yellow: 0xffc928,
  green: 0x35b05a,
  orange: 0xff8a2a,
  purple: 0x8c55d6,
  pink: 0xf47fb0,
  white: 0xffffff,
  black: 0x20232c,
  fur: 0xb97a45,
  furLight: 0xe8c18f,
  gold: 0xf2b92f,
  goldDark: 0xc48c17,
  dust: 0xa9a4b8,
  dustGold: 0xffd65a,
} as const;

/** Couleurs franches des jouets, crayons, livres et cubes. */
export const TOYS: readonly number[] = [CH.red, CH.blue, CH.yellow, CH.green, CH.orange, CH.purple];

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
export const UP = V(0, 1, 0);

/** Ajoute une géométrie (consommée) au lot, transformée (position, rotation YXZ, échelle) dans `parent`. */
export function addGeo(kit: PropKit, geo: THREE.BufferGeometry, color: number, at: readonly [number, number, number], rot: readonly [number, number, number] = [0, 0, 0], scale: readonly [number, number, number] = [1, 1, 1], parent?: THREE.Matrix4): void {
  _e.set(rot[0], rot[1], rot[2], 'YXZ');
  _q.setFromEuler(_e);
  _m.compose(_p.set(at[0], at[1], at[2]), _q, _s.set(scale[0], scale[1], scale[2]));
  if (parent) _m.premultiply(parent);
  kit.batch.add(geo, _m, color);
  geo.dispose();
}

/** Dalle à coins arrondis (rayons : NO, NE, SE, SO), de `y0` à `y1`. */
export function roundedSlab(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, r: readonly [number, number, number, number]): THREE.BufferGeometry {
  // Forme dans le plan (x, −z) puis basculée : l'extrusion devient la hauteur.
  const s = new THREE.Shape();
  const [no, ne, se, so] = r;
  const H = Math.PI / 2;
  s.moveTo(x0 + no, -z0);
  s.lineTo(x1 - ne, -z0);
  if (ne > 0) s.absarc(x1 - ne, -z0 - ne, ne, H, 0, true);
  s.lineTo(x1, -z1 + se);
  if (se > 0) s.absarc(x1 - se, -z1 + se, se, 0, -H, true);
  s.lineTo(x0 + so, -z1);
  if (so > 0) s.absarc(x0 + so, -z1 + so, so, -H, -2 * H, true);
  s.lineTo(x0, -z0 - no);
  if (no > 0) s.absarc(x0 + no, -z0 - no, no, 2 * H, H, true);
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 6 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0, 0);
  return g;
}

/** Tricolore : bleu, blanc, rouge. */
export const TRICOLORE: readonly number[] = [0x1d4fbf, 0xf8f8f8, 0xe5383b];
