/**
 * Lille — décor de masse en InstancedMesh (1 draw call par famille) :
 *  (les maisons flamandes sont désormais fusionnées dans houses.ts)
 *  - arbres (parc de la Citadelle, boulevards) ;
 *  - réverbères.
 */
import * as THREE from 'three';
import { GeometryBatch, mulberry32, type TrackSpline } from '../../TrackBuilder';
import { LILLE } from './kit';

/** Zone interdite au décor de masse (monuments, places). */
export type Exclusion = { kind: 'rect'; x0: number; x1: number; z0: number; z1: number } | { kind: 'circle'; x: number; z: number; r: number };

export function excluded(list: readonly Exclusion[], x: number, z: number, margin = 0): boolean {
  for (const e of list) {
    if (e.kind === 'rect') {
      if (x > e.x0 - margin && x < e.x1 + margin && z > e.z0 - margin && z < e.z1 + margin) return true;
    } else if ((x - e.x) ** 2 + (z - e.z) ** 2 < (e.r + margin) ** 2) return true;
  }
  return false;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

/** Arbres (cf. common/trees.ts) aux positions et échelles données. */
export function addTrees(
  decor: THREE.Group,
  material: THREE.Material,
  geometry: THREE.BufferGeometry,
  spots: ReadonlyArray<readonly [THREE.Vector3, number]>,
  seed: number,
  name: string,
): void {
  const rand = mulberry32(seed);
  const trees = new THREE.InstancedMesh(geometry, material, Math.max(1, spots.length));
  trees.name = name;
  trees.castShadow = true;
  for (let i = 0; i < spots.length; i++) {
    const sc = spots[i][1];
    _q.setFromAxisAngle(UP, rand() * Math.PI * 2);
    _m.compose(spots[i][0], _q, _s.set(sc, sc * (0.9 + rand() * 0.25), sc));
    trees.setMatrixAt(i, _m);
    const k = 0.86 + rand() * 0.2;
    trees.setColorAt(i, _c.setRGB(k * (0.94 + rand() * 0.16), k, k * 0.94));
  }
  trees.count = spots.length;
  trees.instanceMatrix.needsUpdate = true;
  trees.computeBoundingSphere();
  decor.add(trees);
}

/** Réverbères (mât + lanterne) le long de la piste, côtés alternés, à `W + 0.9` m. */
export function addLamps(
  decor: THREE.Group,
  material: THREE.Material,
  spline: TrackSpline,
  ranges: ReadonlyArray<readonly [number, number]>,
  spacing: number,
  exclusions: readonly Exclusion[],
): void {
  const lb = new GeometryBatch();
  const id = new THREE.Matrix4();
  const pole = new THREE.CylinderGeometry(0.09, 0.14, 4.6, 6);
  const lantern = new THREE.CylinderGeometry(0.32, 0.2, 0.7, 6);
  const cap = new THREE.ConeGeometry(0.4, 0.4, 6);
  lb.add(pole, id.makeTranslation(0, 2.3, 0), LILLE.iron);
  lb.add(lantern, id.makeTranslation(0, 4.85, 0), 0xf6dc8a);
  lb.add(cap, id.makeTranslation(0, 5.4, 0), LILLE.iron);
  pole.dispose();
  lantern.dispose();
  cap.dispose();
  const L = spline.length;
  const W = spline.wallHalfWidth;
  const spots: THREE.Vector3[] = [];
  const pnt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  let k = 0;
  for (const [t0, t1] of ranges) {
    const s1 = (t1 < t0 ? t1 + 1 : t1) * L;
    for (let s = t0 * L; s < s1; s += spacing) {
      spline.frameAt(s, pnt, tan, right);
      const side = k++ % 2 === 0 ? -1 : 1;
      const x = pnt.x + right.x * side * (W + 0.9);
      const z = pnt.z + right.z * side * (W + 0.9);
      if (excluded(exclusions, x, z, 0.5)) continue;
      if (Math.abs(spline.lateralOf(x, z)) < W + 0.6) continue;
      spots.push(new THREE.Vector3(x, spline.terrainHeight(x, z), z));
    }
  }
  const lamps = new THREE.InstancedMesh(lb.build(), material, Math.max(1, spots.length));
  lamps.name = 'lamps';
  lamps.castShadow = false;
  for (let i = 0; i < spots.length; i++) {
    _m.makeTranslation(spots[i].x, spots[i].y, spots[i].z);
    lamps.setMatrixAt(i, _m);
  }
  lamps.count = spots.length;
  lamps.instanceMatrix.needsUpdate = true;
  lamps.computeBoundingSphere();
  decor.add(lamps);
}
