/**
 * Lille — décor de masse en InstancedMesh (1 draw call par famille) :
 *  - maisons flamandes étroites à pignon à redents (corps teinté par instance + toit d'ardoise
 *    + menuiseries blanches / bandeaux de pierre) → 3 draw calls ;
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

/** Couleurs de façades (brique, badigeons pastel du Vieux-Lille, pierre). */
const FACADE_COLORS = [LILLE.brick, LILLE.brick, LILLE.brickDark, 0xe3b950, 0xe7b9a8, LILLE.stone, 0xa9c4d4, 0xc98a5a, 0xb9c79a];

export interface HouseZone {
  /** Abscisses curvilignes normalisées [t0, t1] (t1 < t0 ⇒ passe par la ligne). */
  t0: number;
  t1: number;
  /** Côtés : -1 gauche, +1 droite. */
  sides: number[];
  /** Hauteur min/max des façades (m). */
  hMin: number;
  hMax: number;
  /** Espace entre maisons (m). */
  gap: number;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

/** Géométries unitaires d'une maison (largeur 1, hauteur 1 + pignon, profondeur 1 ; façade vers +Z). */
function houseGeometries(): { body: THREE.BufferGeometry; roof: THREE.BufferGeometry; trim: THREE.BufferGeometry } {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const id = new THREE.Matrix4();
  const body = new GeometryBatch();
  body.add(box, id.compose(_p.set(0, 0.47, 0), _q.identity(), _s.set(1, 1.06, 1)), 0xffffff);
  // Pignon à redents (4 gradins) sur la façade avant et arrière.
  for (const zf of [0.47, -0.47]) {
    for (let k = 0; k < 4; k++) {
      const w = 1 - k * 0.24;
      body.add(box, id.compose(_p.set(0, 1 + 0.05 + k * 0.1, zf), _q.identity(), _s.set(w, 0.1, 0.06)), 0xffffff);
    }
  }
  const roof = new GeometryBatch();
  {
    const c = new THREE.Color(LILLE.slate);
    const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
    const h = 0.38;
    const hd = 0.45;
    roof.quad(P(-0.5, 1, -hd), P(-0.5, 1, hd), P(0, 1 + h, hd), P(0, 1 + h, -hd), c, P(-h, 0.5, 0));
    roof.quad(P(0.5, 1, -hd), P(0.5, 1, hd), P(0, 1 + h, hd), P(0, 1 + h, -hd), c, P(h, 0.5, 0));
  }
  // Menuiseries et bandeaux : simples plans (2 triangles) plaqués sur la façade avant.
  const trim = new GeometryBatch();
  const plane = new THREE.PlaneGeometry(1, 1);
  const white = LILLE.stone;
  const flat = (x: number, y: number, z: number, w: number, hh: number, color: number): void => {
    trim.add(plane, id.compose(_p.set(x, y, z), _q.identity(), _s.set(w, hh, 1)), color);
  };
  for (const y of [0.36, 0.66]) flat(0, y, 0.503, 1.0, 0.035, white);
  for (const y of [0.5, 0.8]) {
    for (const x of [-0.24, 0.24]) {
      flat(x, y, 0.503, 0.3, 0.17, white);
      flat(x, y, 0.507, 0.22, 0.13, LILLE.window);
    }
  }
  flat(-0.2, 0.13, 0.503, 0.26, 0.24, white);
  flat(-0.2, 0.12, 0.507, 0.2, 0.21, 0x5a3524);
  flat(0.22, 0.16, 0.503, 0.34, 0.2, LILLE.window);
  plane.dispose();
  box.dispose();
  return { body: body.build(), roof: roof.build(), trim: trim.build() };
}

/**
 * Maisons flamandes le long de la piste (façade tournée vers la route), à `W + 1` m du centre.
 * Rejette les emplacements trop proches d'une autre portion de piste ou dans une exclusion.
 */
export function addFlemishHouses(
  decor: THREE.Group,
  material: THREE.Material,
  spline: TrackSpline,
  zones: readonly HouseZone[],
  exclusions: readonly Exclusion[],
  seed: number,
): number {
  const rand = mulberry32(seed);
  const W = spline.wallHalfWidth;
  const L = spline.length;
  const mats: THREE.Matrix4[] = [];
  const cols: number[] = [];
  const pnt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  const xAxis = new THREE.Vector3();
  const zAxis = new THREE.Vector3();
  const placed: THREE.Vector3[] = [];
  const depth = 9;
  for (const zone of zones) {
    const s0 = zone.t0 * L;
    const s1 = (zone.t1 < zone.t0 ? zone.t1 + 1 : zone.t1) * L;
    for (const side of zone.sides) {
      let s = s0;
      while (s < s1) {
        const w = 5 + rand() * 2.6;
        const h = zone.hMin + rand() * (zone.hMax - zone.hMin);
        const sc = s + w / 2;
        s += w + zone.gap;
        spline.frameAt(sc, pnt, tan, right);
        const lat = side * (W + 1.2 + depth / 2);
        const x = pnt.x + right.x * lat;
        const z = pnt.z + right.z * lat;
        if (excluded(exclusions, x, z, depth / 2)) continue;
        // emprise : coins + centre loin de toutes les portions de piste
        zAxis.copy(right).multiplyScalar(-side);
        xAxis.crossVectors(UP, zAxis);
        let ok = true;
        for (const [ax, az] of [
          [0, 0],
          [-0.5, 0.5],
          [0.5, 0.5],
          [-0.5, -0.5],
          [0.5, -0.5],
        ]) {
          const qx = x + xAxis.x * ax * w + zAxis.x * az * depth;
          const qz = z + xAxis.z * ax * w + zAxis.z * az * depth;
          if (Math.abs(spline.lateralOf(qx, qz)) < W + 0.7) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        let overlap = false;
        for (let i = Math.max(0, placed.length - 40); i < placed.length; i++) {
          const o = placed[i];
          if ((o.x - x) ** 2 + (o.z - z) ** 2 < (w * 0.8) ** 2) {
            overlap = true;
            break;
          }
        }
        if (overlap) continue;
        const y = spline.terrainHeight(x, z) - 0.4;
        placed.push(new THREE.Vector3(x, y, z));
        const m = new THREE.Matrix4().makeBasis(xAxis.clone().multiplyScalar(w), new THREE.Vector3(0, h, 0), zAxis.clone().multiplyScalar(depth));
        m.setPosition(x, y, z);
        mats.push(m);
        cols.push(FACADE_COLORS[Math.floor(rand() * FACADE_COLORS.length)]);
      }
    }
  }
  const geos = houseGeometries();
  const meshes: THREE.InstancedMesh[] = [];
  for (const [name, geo] of [
    ['housesBody', geos.body],
    ['housesRoof', geos.roof],
    ['housesTrim', geos.trim],
  ] as const) {
    const im = new THREE.InstancedMesh(geo, material, Math.max(1, mats.length));
    im.name = name;
    im.castShadow = true;
    im.receiveShadow = true;
    for (let i = 0; i < mats.length; i++) im.setMatrixAt(i, mats[i]);
    im.count = mats.length;
    meshes.push(im);
  }
  const body = meshes[0];
  for (let i = 0; i < mats.length; i++) body.setColorAt(i, _c.setHex(cols[i]));
  for (const im of meshes) {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    decor.add(im);
  }
  return mats.length;
}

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
