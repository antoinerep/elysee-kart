/**
 * Lille — décor de masse en InstancedMesh (1 draw call par famille) :
 *  (les maisons flamandes sont désormais fusionnées dans houses.ts)
 *  - arbres (parc de la Citadelle, boulevards) ;
 *  - réverbères ;
 *  - silhouettes de fond (îlots de brique, tours de verre d'Euralille).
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
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

/** Arbres feuillus low-poly (tronc + 2 houppiers icosaèdres) aux positions données. */
export function addTrees(decor: THREE.Group, material: THREE.Material, spots: readonly THREE.Vector3[], seed: number): void {
  const rand = mulberry32(seed);
  const tb = new GeometryBatch();
  const id = new THREE.Matrix4();
  const trunk = new THREE.CylinderGeometry(0.22, 0.32, 2.4, 6);
  const crown = new THREE.IcosahedronGeometry(1, 0);
  tb.add(trunk, id.makeTranslation(0, 1.2, 0), 0x6b4a2e);
  tb.add(crown, id.compose(_p.set(0, 3.4, 0), _q.identity(), _s.set(1.9, 1.6, 1.9)), 0x4f7f3a);
  tb.add(crown, id.compose(_p.set(0.4, 4.5, 0.2), _q.identity(), _s.set(1.2, 1.1, 1.2)), 0x6f9a4c);
  trunk.dispose();
  crown.dispose();
  const trees = new THREE.InstancedMesh(tb.build(), material, Math.max(1, spots.length));
  trees.name = 'trees';
  trees.castShadow = true;
  for (let i = 0; i < spots.length; i++) {
    const sc = 0.85 + rand() * 0.6;
    _q.setFromAxisAngle(UP, rand() * Math.PI * 2);
    _m.compose(spots[i], _q, _s.set(sc, sc * (0.85 + rand() * 0.35), sc));
    trees.setMatrixAt(i, _m);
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

/** Silhouettes de fond : anneau d'îlots de brique/pierre + tours de verre d'Euralille (à l'est). */
export function addSkyline(decor: THREE.Group, material: THREE.Material, cx: number, cz: number, groundY: number, seed: number): void {
  const rand = mulberry32(seed);
  const bg = new GeometryBatch();
  const box = new THREE.BoxGeometry(1, 1, 1);
  bg.add(box, new THREE.Matrix4().makeTranslation(0, 0.5, 0), 0xffffff);
  box.dispose();
  const ring = 56;
  const towers = 7;
  const n = ring + towers;
  const blds = new THREE.InstancedMesh(bg.build(), material, n);
  blds.name = 'skyline';
  blds.castShadow = false;
  blds.receiveShadow = false;
  const colors = [LILLE.brick, LILLE.brickDark, LILLE.stone, 0xd9c7a6, LILLE.slate, 0xc98a5a];
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * Math.PI * 2 + rand() * 0.05;
    const r = 470 + rand() * 120;
    _q.setFromAxisAngle(UP, -a);
    _m.compose(_p.set(cx + Math.cos(a) * r, groundY, cz + Math.sin(a) * r), _q, _s.set(26 + rand() * 30, 12 + rand() * 26, 18 + rand() * 20));
    blds.setMatrixAt(i, _m);
    blds.setColorAt(i, _c.setHex(colors[i % colors.length]));
  }
  for (let i = 0; i < towers; i++) {
    const a = -0.5 + (i / (towers - 1)) * 1.0; // secteur Est
    const r = 380 + rand() * 90;
    _q.setFromAxisAngle(UP, rand() * Math.PI);
    _m.compose(_p.set(cx + Math.cos(a) * r, groundY, cz + Math.sin(a) * r), _q, _s.set(18 + rand() * 10, 55 + rand() * 45, 18 + rand() * 10));
    blds.setMatrixAt(ring + i, _m);
    blds.setColorAt(ring + i, _c.setHex(i % 2 === 0 ? 0x9cb8c9 : 0xb7cbd6));
  }
  blds.instanceMatrix.needsUpdate = true;
  if (blds.instanceColor) blds.instanceColor.needsUpdate = true;
  blds.computeBoundingSphere();
  decor.add(blds);
}
