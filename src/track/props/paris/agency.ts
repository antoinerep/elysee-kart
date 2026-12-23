/**
 * Paris — enseignes peintes dans l'atlas de la ville : affiche d'agence immobilière devant le palais (clin d'œil bon
 * enfant, DESIGN §7.6) et portails de la galerie (cf. passage.ts). Un seul maillage pour toutes.
 */
import * as THREE from 'three';
import type { AtlasCell } from '../common/facadeAtlas';
import { parisAtlas } from './atlas';

export const AGENCY_CELL: AtlasCell = {
  w: 288, h: 158, mw: 512, mh: 280,
  paint: (p) => {
    p.rect(0, 0, 512, 280, '#fbf8f0');
    p.rect(0, 202, 512, 280, '#c8323c');
    p.text('À LOUER', 256, 240, 54, 480, '#ffffff', 'bold', 'sans-serif');
    p.text('Bail de 5 ans à pourvoir.', 256, 152, 34, 480, '#1d2a4a', 'bold', 'sans-serif');
    p.text('Visites en avril-mai 2027.', 256, 98, 30, 480, '#1d2a4a', 'normal', 'sans-serif');
    p.rect(0, 0, 171, 30, '#1d4fbf');
    p.rect(171, 0, 341, 30, '#ffffff');
    p.rect(341, 0, 512, 30, '#e63946');
  },
};

export interface SignSpec {
  /** Cellule de l'atlas, taille (m) et repère du panneau (face vers +z). */
  cell: string;
  w: number;
  h: number;
  at: THREE.Matrix4;
}

/** Enseignes fusionnées. Sans DOM (tests Node) : simples panneaux clairs. */
export function buildSigns(list: readonly SignSpec[]): THREE.Mesh {
  const atlas = parisAtlas();
  const pos: number[] = [];
  const uv: number[] = [];
  const v = new THREE.Vector3();
  for (const s of list) {
    const [u0, v0, u1, v1] = atlas.uv(s.cell);
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      v.set((x - 0.5) * s.w, (y - 0.5) * s.h, 0).applyMatrix4(s.at);
      pos.push(v.x, v.y, v.z);
      uv.push(u0 + (u1 - u0) * x, v0 + (v1 - v0) * y);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial(atlas.texture ? { map: atlas.texture } : { color: 0xfbf8f0 }));
  mesh.name = 'enseignes';
  return mesh;
}
