/**
 * Repas présidentiel — palette « dîner d'État » et utilitaires de modélisation.
 * Réutilise la boîte à outils low-poly de Hambourg (`PropKit`, découpe/recoloration de triangles).
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';

export { PropKit, filterSteps, recolorTriangles, triCountOf, placeY } from '../hambourg/kit';

/** Palette limitée : nappe, porcelaine, or, argenterie, verre, vin, velours, parquet, boiseries. */
export const REP = {
  // Nappe et linge
  cloth: 0xf7f4ec,
  clothShade: 0xe9e3d4,
  clothFold: 0xefeadc,
  embroidery: 0xd9b45a, // bord brodé or
  embroideryDark: 0xb38a35,
  crumbs: 0xe2cf9f,
  underCloth: 0x7a2b38, // sous-nappe bordeaux (hors-piste)
  underClothDark: 0x64222e,
  underClothTop: 0x96404c, // dessus de table au-delà des bords : la route est le chemin de table clair
  napkinRed: 0xb3262e,
  // Porcelaine, or, argent
  porcelain: 0xfdfcf8,
  porcelainShade: 0xe8ebef,
  gold: 0xe3b23c,
  goldDark: 0xb98a24,
  silver: 0xc9ced6,
  silverDark: 0x9aa1ac,
  steel: 0xb7bcc4,
  // Verres et liquides
  glass: 0xcfe6ee,
  glassDark: 0xa9c9d6,
  wine: 0x7a1424,
  wineLight: 0x9e2236,
  champagne: 0xf1d98a,
  water: 0xd8eef5,
  sauce: 0x8a5a2b,
  bottle: 0x2f5a3a,
  bottleDark: 0x22422b,
  label: 0xf2ead6,
  // Mets
  bread: 0xd9a04f,
  breadDark: 0xb47a33,
  crust: 0xc98b3f,
  cheeseYellow: 0xf2d16b,
  cheeseWhite: 0xf4efe0,
  cheeseBlue: 0xdfe3d8,
  choux: 0xe3b36a,
  caramel: 0xc77d2a,
  grape: 0x6b3d78,
  candle: 0xfff6dc,
  flame: 0xffc94d,
  // Salle
  parquetA: 0x8a5a33,
  parquetB: 0x744a29,
  wallCream: 0xf2e3c2,
  wallGold: 0xd6aa4c,
  moulding: 0xf8ecd0,
  curtain: 0xa3192b,
  curtainDark: 0x7d1220,
  window: 0x3b4f78,
  chairRed: 0xb02434,
  chairGold: 0xc99a35,
  pennants: [0x2f6fb5, 0xe2b23a, 0x3c9a5a, 0xc8432f, 0x7b4fa8, 0xf2f2f2],
  // Divers
  black: 0x1e1e22,
  white: 0xffffff,
} as const;

/** Matériau toon à vertex colors (décor). */
export function repasMaterial(params: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  return createToonMaterial({ vertexColors: true, ...params });
}

/** Attribut couleur blanc (géométries instanciées teintées par `setColorAt`). */
export function whiteColors(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = geo.getAttribute('position').count;
  const arr = new Float32Array(n * 3).fill(1);
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
