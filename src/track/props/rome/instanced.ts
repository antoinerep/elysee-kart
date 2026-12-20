/**
 * Rome — props répétés en InstancedMesh (1 draw call chacun) : pins parasols, cyprès, platanes,
 * immeubles ocre/terracotta (corps + toits de tuiles), colonnes antiques.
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

/** Pin parasol (≈ 12 m) : tronc incliné + cime plate en deux étages. */
export function pineGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  b.add(GEO.cyl6, id(0.4, 4.2, 0, 0.32, 8.6, 0.32, 0, -0.09), ROME.trunk);
  b.add(GEO.cyl6, id(-0.6, 6.8, 0.3, 0.16, 3, 0.16, 0.3, 0.6), ROME.trunk);
  b.add(GEO.cyl8, id(0.8, 9.1, 0, 4.6, 1.3, 4.2), ROME.pine);
  b.add(GEO.dome, id(0.8, 9.7, 0, 4.2, 1.6, 3.8), ROME.pineLight);
  b.add(GEO.cyl8, id(-1.6, 8.3, 1.2, 2.2, 0.9, 2), ROME.pine);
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

/**
 * Immeuble romain unitaire (1 × 1 × 1, base à y = 0) : murs blancs (teintés par l'instance),
 * corniche, fenêtres à volets sur les 4 faces. Le toit est un InstancedMesh séparé.
 */
export function buildingGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  b.add(GEO.box, id(0, 0.5, 0, 1, 1, 1), 0xffffff);
  b.add(GEO.box, id(0, 0.985, 0, 1.04, 0.03, 1.04), 0xf4ead6);
  b.add(GEO.box, id(0, 0.03, 0, 1.01, 0.06, 1.01), 0xb8ab90);
  const win = new THREE.Color(ROME.shutter).multiplyScalar(0.75);
  const dark = new THREE.Color(ROME.window);
  const faces: Array<[THREE.Vector3, THREE.Vector3]> = [
    [new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)],
    [new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)],
    [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1)],
    [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1)],
  ];
  const v = (n: THREE.Vector3, t: THREE.Vector3, u: number, y: number): THREE.Vector3 =>
    new THREE.Vector3(n.x * 0.502 + t.x * u, y, n.z * 0.502 + t.z * u);
  for (const [n, t] of faces) {
    for (const u of [-0.3, 0, 0.3]) {
      for (const y of [0.22, 0.48, 0.74]) {
        const hw = 0.07;
        const hh = 0.08;
        b.quad(v(n, t, u - hw, y - hh), v(n, t, u + hw, y - hh), v(n, t, u + hw, y + hh), v(n, t, u - hw, y + hh), y < 0.3 ? dark : win, n);
      }
    }
  }
  return b.build();
}

/** Toit en croupe unitaire (pyramide tronquée), base 1 × 1 à y = 0, hauteur 1. */
export function hipRoofGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const c = new THREE.Color(0xffffff);
  const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  const e = 0.53;
  const r = 0.12;
  const t = 0.3;
  b.quad(P(-e, 0, e), P(e, 0, e), P(t, 1, r), P(-t, 1, r), c, P(0, 1, 1));
  b.quad(P(e, 0, -e), P(-e, 0, -e), P(-t, 1, -r), P(t, 1, -r), c, P(0, 1, -1));
  b.quad(P(-t, 1, -r), P(t, 1, -r), P(t, 1, r), P(-t, 1, r), c, P(0, 1, 0));
  b.quad(P(e, 0, e), P(e, 0, -e), P(t, 1, -r), P(t, 1, r), c, P(1, 0.5, 0));
  b.quad(P(-e, 0, -e), P(-e, 0, e), P(-t, 1, r), P(-t, 1, -r), c, P(-1, 0.5, 0));
  return b.build();
}

/** Colonne antique unitaire (rayon 1, hauteur 1) : base, fût, chapiteau. */
export function columnGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  b.add(GEO.box, id(0, 0.025, 0, 2.5, 0.05, 2.5), 0xe6dccb);
  b.add(GEO.cyl8, id(0, 0.5, 0, 1, 0.9, 1), 0xffffff);
  b.add(GEO.box, id(0, 0.97, 0, 2.7, 0.06, 2.7), 0xf2ebdd);
  return b.build();
}
