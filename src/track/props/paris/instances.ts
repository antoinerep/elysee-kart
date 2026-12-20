/**
 * Paris — géométries unitaires des props répétés (rendus en InstancedMesh).
 * Toutes portent un attribut `color` (vertex colors) : indispensable avec le matériau partagé.
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';
import { PARIS, type ParisKit, whiteVertexColors } from './kit';

/** Hauteur (m) d'un immeuble haussmannien au-dessus du trottoir (hors toit). */
export const HAUSS_HEIGHT = 17;
/** Profondeur sous le trottoir (cache les talus et les différences de niveau). */
export const HAUSS_UNDER = 26;
export const HAUSS_WIDTH = 15;
export const HAUSS_DEPTH = 12;

/**
 * Immeuble haussmannien : pierre crème, rez-de-chaussée commercial, balcons filants (2e et 5e),
 * corniche, toit mansardé en zinc gris-bleu, lucarnes et cheminées. Façade vers +z, base à y = 0.
 */
export function haussmannGeometry(kit: ParisKit): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const I = new THREE.Matrix4();
  const w = HAUSS_WIDTH;
  const d = HAUSS_DEPTH;
  const H = HAUSS_HEIGHT;
  const fz = d / 2;
  kit.put(b, I, kit.box, 0, (H - HAUSS_UNDER) / 2, 0, w, H + HAUSS_UNDER, d, PARIS.stone);
  kit.put(b, I, kit.box, 0, 2, fz + 0.05, w, 4, 0.2, PARIS.stoneShade); // soubassement
  for (const x of [-4.5, 0, 4.5]) kit.put(b, I, kit.plane, x, 1.7, fz + 0.16, 3.2, 3, 1, PARIS.window); // vitrines
  // balcons filants
  kit.put(b, I, kit.box, 0, 7.1, fz + 0.45, w + 0.2, 0.25, 0.9, PARIS.stoneShade);
  kit.put(b, I, kit.box, 0, 7.75, fz + 0.88, w + 0.2, 0.9, 0.06, PARIS.iron);
  kit.put(b, I, kit.box, 0, 14.6, fz + 0.45, w + 0.2, 0.25, 0.9, PARIS.stoneShade);
  kit.put(b, I, kit.box, 0, 15.25, fz + 0.88, w + 0.2, 0.9, 0.06, PARIS.iron);
  // fenêtres (3 étages × 4)
  for (const y of [5.6, 9.3, 12.9]) {
    for (const x of [-5.4, -1.8, 1.8, 5.4]) kit.put(b, I, kit.plane, x, y, fz + 0.03, 1.4, 2.3, 1, PARIS.window);
  }
  kit.put(b, I, kit.box, 0, H - 0.3, 0, w + 0.4, 0.6, d + 0.4, PARIS.stoneShade); // corniche
  const roof = new THREE.Matrix4().makeTranslation(0, H, 0);
  kit.mansard(b, roof, w, d, 4, 2.2, PARIS.zinc);
  for (const x of [-4.5, 0, 4.5]) kit.put(b, I, kit.box, x, H + 1.8, fz - 1.4, 1.3, 1.8, 1.2, PARIS.zincDark); // lucarnes
  for (const x of [-6, 6]) kit.put(b, I, kit.box, x, H + 4.6, -1, 1, 2, 2.4, 0xc88a6a); // cheminées
  return whiteVertexColors(b.build());
}

/** Maison étroite de Montmartre (crépi teinté par instance, volets, toit zinc). Façade +z. */
export function montmartreHouseGeometry(kit: ParisKit): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const I = new THREE.Matrix4();
  const w = 8;
  const d = 9;
  const H = 11;
  kit.put(b, I, kit.box, 0, (H - 30) / 2, 0, w, H + 30, d, 0xffffff);
  kit.put(b, I, kit.plane, 0, 1.5, d / 2 + 0.03, 3, 3, 1, 0x553a2a); // porte/vitrine
  for (const y of [5, 8.4]) {
    for (const x of [-2, 2]) {
      kit.put(b, I, kit.plane, x, y, d / 2 + 0.03, 1.2, 1.8, 1, PARIS.window);
      kit.put(b, I, kit.plane, x - 1, y, d / 2 + 0.04, 0.5, 1.9, 1, 0x3f6f4f); // volets
      kit.put(b, I, kit.plane, x + 1, y, d / 2 + 0.04, 0.5, 1.9, 1, 0x3f6f4f);
    }
  }
  const roof = new THREE.Matrix4().makeTranslation(0, H, 0);
  kit.mansard(b, roof, w, d, 3, 1.6, PARIS.zinc);
  kit.put(b, I, kit.box, 2, H + 3.4, -1, 0.9, 1.6, 0.9, 0xc88a6a);
  return whiteVertexColors(b.build());
}

/** Arbre taillé en cube (Champs-Élysées) / platane (quais). Base à y = 0. */
export function treeGeometry(kit: ParisKit): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const I = new THREE.Matrix4();
  const trunk = new THREE.CylinderGeometry(0.22, 0.32, 3.4, 6);
  kit.put(b, I, trunk, 0, 1.7, 0, 1, 1, 1, PARIS.trunk);
  trunk.dispose();
  kit.put(b, I, kit.box, 0, 5.4, 0, 4.2, 4, 4.2, PARIS.foliage);
  kit.put(b, I, kit.box, 0, 7.6, 0, 3, 0.8, 3, PARIS.foliageDark);
  kit.put(b, I, kit.box, 0, 0.05, 0, 1.6, 0.1, 1.6, PARIS.iron); // grille d'arbre
  return whiteVertexColors(b.build());
}

/** Réverbère parisien (fonte noire, lanterne dorée). Base à y = 0. */
export function lampGeometry(kit: ParisKit): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const I = new THREE.Matrix4();
  kit.put(b, I, kit.box, 0, 0.4, 0, 0.5, 0.8, 0.5, PARIS.iron);
  kit.put(b, I, kit.box, 0, 2.8, 0, 0.18, 4.6, 0.18, PARIS.iron);
  kit.put(b, I, kit.box, 0, 5.2, 0, 0.6, 0.15, 0.6, PARIS.iron);
  kit.put(b, I, kit.cone4, 0, 5.75, 0, 0.42, 0.9, 0.42, 0xffe9a8, Math.PI / 4);
  kit.put(b, I, kit.cone4, 0, 6.35, 0, 0.5, 0.4, 0.5, PARIS.iron, Math.PI / 4);
  return whiteVertexColors(b.build());
}

/** Voiture générique sans marque (teinte par instance), avant vers +z. */
export function carGeometry(kit: ParisKit): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const I = new THREE.Matrix4();
  kit.put(b, I, kit.box, 0, 0.75, 0, 1.9, 0.8, 4.2, 0xffffff);
  kit.put(b, I, kit.box, 0, 1.45, -0.3, 1.7, 0.65, 2.2, 0xffffff);
  kit.put(b, I, kit.box, 0, 1.45, -0.3, 1.72, 0.45, 2.0, 0x30363f); // vitres
  kit.put(b, I, kit.box, 0, 0.7, 2.12, 1.5, 0.25, 0.05, 0xfff3c4); // phares
  kit.put(b, I, kit.box, 0, 0.7, -2.12, 1.5, 0.22, 0.05, 0xb3262e); // feux
  const wheel = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 8).rotateZ(Math.PI / 2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.put(b, I, wheel, sx * 0.9, 0.38, sz * 1.35, 1, 1, 1, 0x1a1a1a);
  wheel.dispose();
  return whiteVertexColors(b.build());
}
