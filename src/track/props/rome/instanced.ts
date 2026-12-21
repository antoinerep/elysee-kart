/**
 * Rome — props répétés en InstancedMesh (1 draw call chacun) : pins parasols, cyprès, platanes,
 * colonnes antiques (v2 : les immeubles sont générés à leur taille et fusionnés, cf. palazzi.ts).
 * Géométries unitaires à vertex colors ; la couleur d'instance (setColorAt) les teinte.
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';
import { GEO, ROME } from './kit';

export interface Placement {
  x: number;
  y: number;
  z: number;
  rotY: number;
  sx: number;
  sy: number;
  sz: number;
  color?: number;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _c = new THREE.Color();

/** Crée un InstancedMesh rempli à partir de placements (ou de matrices toutes faites). */
export function makeInstanced(
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  items: ReadonlyArray<Placement | { matrix: THREE.Matrix4; color?: number }>,
  castShadow: boolean,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, items.length));
  mesh.name = name;
  items.forEach((it, i) => {
    if ('matrix' in it) {
      mesh.setMatrixAt(i, it.matrix);
    } else {
      _q.setFromAxisAngle(_up, it.rotY);
      _m.compose(_p.set(it.x, it.y, it.z), _q, _s.set(it.sx, it.sy, it.sz));
      mesh.setMatrixAt(i, _m);
    }
    mesh.setColorAt(i, _c.setHex(it.color ?? 0xffffff));
  });
  mesh.count = items.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = false;
  mesh.computeBoundingSphere();
  return mesh;
}

const id = (x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, rz = 0): THREE.Matrix4 =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(sx, sy, sz));

/** Primitives ouvertes (sans couvercles invisibles) : pins et colonnes à faible coût en triangles. */
const OPEN = {
  trunk: new THREE.CylinderGeometry(0.8, 1, 1, 5, 1, true),
  branch: new THREE.CylinderGeometry(0.7, 1, 1, 4, 1, true),
  /** Cône ouvert pointe en bas (dessous de la cime), base à y = +0,5. */
  under: new THREE.ConeGeometry(1, 1, 8, 1, true).rotateX(Math.PI),
  under6: new THREE.ConeGeometry(1, 1, 6, 1, true).rotateX(Math.PI),
  /** Calotte basse 8 × 2 (dessus de la cime), base à y = 0. */
  cap: new THREE.SphereGeometry(1, 8, 2, 0, Math.PI * 2, 0, Math.PI / 2),
  cap6: new THREE.ConeGeometry(1, 1, 6, 1, true),
  shaft: new THREE.CylinderGeometry(1, 1, 1, 6, 1, true),
};

/**
 * Pin parasol (Pinus pinea, ≈ 12 m) : long fût nu légèrement penché, une branche maîtresse, cime en
 * « ombrelle » plate (dessous sombre, dessus clair) + une seconde ombrelle décalée. ≈ 60 triangles.
 */
export function pineGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  b.add(OPEN.trunk, id(0.4, 4.4, 0, 0.34, 8.8, 0.34, 0, -0.09), ROME.trunk);
  b.add(OPEN.branch, id(-0.7, 7.2, 0.3, 0.16, 3, 0.16, 0.3, 0.6), ROME.trunk);
  b.add(OPEN.under, id(0.8, 8.95, 0, 4.6, 0.9, 4.2), 0x335c33);
  b.add(OPEN.cap, id(0.8, 9.4, 0, 4.6, 1.5, 4.2), ROME.pineLight);
  b.add(OPEN.under6, id(-1.9, 8.35, 1.3, 2.4, 0.7, 2.1), 0x335c33);
  b.add(OPEN.cap6, id(-1.9, 8.95, 1.3, 2.4, 0.9, 2.1), ROME.pine);
  return b.build();
}

/** Cyprès (≈ 10 m). */
export function cypressGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  b.add(GEO.cyl6, id(0, 0.6, 0, 0.25, 1.2, 0.25), ROME.trunk);
  b.add(GEO.cone8, id(0, 5.4, 0, 1.15, 9.2, 1.15), 0x2f5530);
  return b.build();
}

/** Platane des quais (≈ 11 m). */
export function planeTreeGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  b.add(GEO.cyl6, id(0, 2.8, 0, 0.35, 5.6, 0.35), 0x9c9a7e);
  b.add(GEO.ico, id(0, 7.6, 0, 3.4, 3, 3.4), 0x6f9a45);
  b.add(GEO.ico, id(1.4, 8.8, 0.6, 2.2, 2, 2.2), 0x86ad52);
  return b.build();
}

/** Colonne antique unitaire (rayon 1, hauteur 1) : base, fût (ouvert), chapiteau. */
export function columnGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  b.add(GEO.box, id(0, 0.025, 0, 2.5, 0.05, 2.5), 0xe6dccb);
  b.add(OPEN.shaft, id(0, 0.5, 0, 1, 0.9, 1), 0xffffff);
  b.add(GEO.box, id(0, 0.97, 0, 2.7, 0.06, 2.7), 0xf2ebdd);
  return b.build();
}
