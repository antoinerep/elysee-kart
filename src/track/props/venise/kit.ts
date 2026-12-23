/**
 * Venise — palette lagunaire et utilitaires de modélisation.
 * Réutilise la boîte à outils low-poly de Londres (`PropKit` à écriture directe, découpe/recoloration de triangles).
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';

export { DirectBatch, PropKit, filterTriangles, recolorTriangles, triCountOf, placeY } from '../londres/kit';

/**
 * Palette (docs/research-cities-3.md §B4) : terre cuite, rose, blanc d'Istrie, vert-bleu de lagune,
 * lumière dorée de fin de journée.
 */
export const VEN = {
  // Sols
  masegni: 0x8e8a85, // dalles de trachyte gris (chaussée)
  masegniDark: 0x7d7974,
  istria: 0xf1ece0, // blanc d'Istrie (bordures, ponts, colonnes)
  istriaShade: 0xd8d0bf,
  quay: 0xb7ab98, // fondamenta
  quayWall: 0x8f8373, // murs de quai (talus)
  piazza: 0xbfb29c, // dessin à filets de la place
  slab: 0xd9cfbc, // grandes dalles d'Istrie (molo, abords des ponts)
  chevrons: 0xc08a70, // briques en chevrons (calli, campi)
  // Façades
  ochre: 0xe0a85a,
  rose: 0xe59a8c,
  brick: 0xb5513a,
  rust: 0xc9683f,
  cream: 0xf0dcb8,
  salmon: 0xf2b38f,
  terracotta: 0xc0603a,
  roofTile: 0xb4553a,
  shutter: 0x3f7a55,
  window: 0x3a3238,
  // Monuments
  dogePink: 0xf0b8b0,
  gold: 0xe3b23c,
  lead: 0x8c969a, // coupoles en plomb
  copper: 0x6fa88f, // flèche vert-de-gris
  campanileBrick: 0xa8442f,
  bronze: 0x7a5a32,
  // Eau
  water: 0x3f9e9a,
  waterLight: 0x7fd0c6,
  waterDeep: 0x2e7f80,
  // Divers
  gondola: 0x1c1b22,
  wood: 0x7a5434,
  woodLight: 0xa8774a,
  white: 0xfbf8f2,
  black: 0x1e1e22,
  red: 0xc8102e,
  blue: 0x2457a6,
  green: 0x3d8a4f,
  pigeon: 0x8d93a0,
  laundry: [0xf7f3ea, 0xe8463c, 0x3b7bd1, 0xf2c94c, 0x8fd18a, 0xf29bc1],
} as const;

/** Matériau toon à vertex colors (décor). */
export function veniseMaterial(params: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  return createToonMaterial({ vertexColors: true, ...params });
}
