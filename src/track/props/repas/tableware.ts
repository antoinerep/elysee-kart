/**
 * Repas présidentiel — vaisselle et argenterie répétées (InstancedMesh, vertex colors cuites dans la
 * géométrie) : verres à vin, flûtes, assiettes, couteaux, fourchettes, cuillères. Échelle : 1 cm ≈ 0,6 m.
 * Repère de chaque modèle : base au sol (y = 0), +Z = « vers l'avant » (manche → lame pour les couverts).
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';
import { REP } from './kit';

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const P = new THREE.Vector3();
const S = new THREE.Vector3();

function put(b: GeometryBatch, geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0): void {
  E.set(rx, ry, rz);
  Q.setFromEuler(E);
  M.compose(P.set(x, y, z), Q, S.set(sx, sy, sz));
  b.add(geo, M, color);
  geo.dispose();
}

const lathe = (pts: Array<[number, number]>, seg = 10): THREE.LatheGeometry =>
  new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

/** Verre à vin (h ≈ 11,5 m) : pied, jambe, calice dont le bas est rempli de vin rouge. */
export function wineGlassGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, new THREE.CylinderGeometry(2.0, 2.1, 0.25, 12), REP.glass, 0, 0.125, 0);
  put(b, new THREE.CylinderGeometry(0.28, 0.4, 4.6, 6), REP.glass, 0, 2.5, 0);
  put(b, lathe([[0.01, 4.7], [1.3, 4.85], [2.2, 5.8], [2.5, 6.9]]), REP.wine, 0, 0, 0);
  put(b, lathe([[2.5, 6.9], [2.55, 8.3], [2.3, 9.6], [2.15, 10.4], [2.05, 10.4]]), REP.glass, 0, 0, 0);
  // surface du vin (visible d'en haut)
  put(b, new THREE.CircleGeometry(2.48, 10), REP.wineLight, 0, 6.88, 0, 1, 1, 1, -Math.PI / 2);
  return b.build();
}

/** Flûte à champagne (h ≈ 13 m). */
export function fluteGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, new THREE.CylinderGeometry(1.7, 1.8, 0.22, 12), REP.glass, 0, 0.11, 0);
  put(b, new THREE.CylinderGeometry(0.22, 0.32, 5, 6), REP.glass, 0, 2.6, 0);
  put(b, lathe([[0.01, 5.1], [0.9, 5.6], [1.25, 7.2], [1.35, 9.8]], 8), REP.champagne, 0, 0, 0);
  put(b, lathe([[1.35, 9.8], [1.45, 12.2], [1.5, 13], [1.4, 13]], 8), REP.glass, 0, 0, 0);
  put(b, new THREE.CircleGeometry(1.34, 8), 0xfff2c0, 0, 9.78, 0, 1, 1, 1, -Math.PI / 2);
  return b.build();
}

/** Assiette plate (r ≈ 8 m) à filet d'or. */
export function plateGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, lathe([[0.01, 0.05], [5.2, 0.05], [6.2, 0.35], [8.0, 0.62], [8.1, 0.5], [7.4, 0.0]], 18), REP.porcelain, 0, 0, 0);
  put(b, new THREE.TorusGeometry(7.3, 0.08, 3, 24), REP.gold, 0, 0.54, 0, 1, 1, 1, Math.PI / 2);
  put(b, new THREE.TorusGeometry(5.3, 0.06, 3, 24), REP.gold, 0, 0.1, 0, 1, 1, 1, Math.PI / 2);
  return b.build();
}

/** Couteau couché (longueur ≈ 15 m selon z, lame vers +z). */
export function knifeGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, new THREE.BoxGeometry(1.2, 0.7, 6), REP.silverDark, 0, 0.35, -4.5);
  put(b, new THREE.BoxGeometry(0.4, 0.5, 0.8), REP.silver, 0, 0.3, -1.2);
  put(b, new THREE.BoxGeometry(1.3, 0.18, 8.2), REP.steel, 0, 0.12, 3.2);
  put(b, new THREE.CylinderGeometry(0.65, 0.65, 0.18, 8, 1, false, 0, Math.PI), REP.steel, 0, 0.12, 7.3, 1, 1, 1, 0, -Math.PI / 2, 0);
  return b.build();
}

/** Fourchette couchée (≈ 15 m), dents vers +z. */
export function forkGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, new THREE.BoxGeometry(1.0, 0.45, 7.5), REP.silver, 0, 0.25, -3.8);
  put(b, new THREE.BoxGeometry(0.6, 0.35, 2), REP.silver, 0, 0.2, 0.7);
  put(b, new THREE.BoxGeometry(2.4, 0.3, 1.6), REP.silver, 0, 0.18, 2.3);
  for (let i = 0; i < 4; i++) put(b, new THREE.BoxGeometry(0.34, 0.28, 4.2), REP.silver, -0.95 + i * 0.63, 0.16, 5.1);
  return b.build();
}

/** Cuillère couchée (≈ 14 m), cuilleron vers +z. */
export function spoonGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, new THREE.BoxGeometry(1.0, 0.45, 7.5), REP.silver, 0, 0.25, -3.5);
  put(b, new THREE.BoxGeometry(0.55, 0.35, 2), REP.silver, 0, 0.2, 0.9);
  put(b, new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), REP.silver, 0, 0.6, 4.2, 1.7, -0.55, 2.4);
  return b.build();
}

export interface Placement {
  x: number;
  y: number;
  z: number;
  /** Cap (rad) : +Z local tourné de `ry`. */
  ry: number;
  s?: number;
  /** Rotation X (couverts dressés : −π/2 = debout, dents en l'air). */
  rx?: number;
}

/** InstancedMesh à vertex colors (géométrie colorée) ; aucune instance → null. */
export function instanced(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, list: Placement[], castShadow = true): THREE.InstancedMesh | null {
  if (list.length === 0) {
    geo.dispose();
    return null;
  }
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  mesh.name = name;
  list.forEach((p, i) => {
    E.set(p.rx ?? 0, p.ry, 0, 'YXZ');
    Q.setFromEuler(E);
    const s = p.s ?? 1;
    M.compose(P.set(p.x, p.y, p.z), Q, S.set(s, s, s));
    mesh.setMatrixAt(i, M);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  mesh.userData.bankAware = true;
  mesh.computeBoundingSphere();
  return mesh;
}
