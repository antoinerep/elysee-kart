/**
 * Paris — géométries unitaires des props répétés (rendus en InstancedMesh).
 * Toutes portent un attribut `color` (vertex colors) : indispensable avec le matériau partagé.
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';
import { PARIS, type ParisKit, whiteVertexColors } from './kit';
import { FACADE_DEPTH, FACADE_WIDTH } from './facade';

/** Emprise d'un module d'îlot haussmannien (cf. facade.ts). */
export const HAUSS_WIDTH = FACADE_WIDTH;
export const HAUSS_DEPTH = FACADE_DEPTH;

/** Réverbère parisien (fonte noire, lanterne dorée). Base à y = 0. */
export function lampGeometry(kit: ParisKit): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const I = new THREE.Matrix4();
  kit.put(b, I, kit.box, 0, 0.4, 0, 0.5, 0.8, 0.5, PARIS.iron);
  kit.put(b, I, kit.box, 0, 2.8, 0, 0.18, 4.6, 0.18, PARIS.iron);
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
