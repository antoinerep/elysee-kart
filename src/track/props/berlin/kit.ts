/**
 * Berlin — palette et utilitaires de modélisation.
 * `PropKit` & co. : copie locale de la boîte à outils low-poly de Hambourg (découplée : Hambourg évolue
 * de son côté). Primitives supplémentaires : `ico` (icosaèdre, houppiers low-poly), `ring` (roues).
 */
import * as THREE from 'three';
import { GeometryBatch, createToonMaterial } from '../../TrackBuilder';

/** Palette (docs/research-berlin.md §4) + teintes d'appoint. */
export const BER = {
  asphalt: 0x6b6f76,
  cobble: 0x9a9a98,
  cobbleDark: 0x85857f,
  brick: 0x8c3b2a,
  brickDark: 0x6f2e22,
  green: 0x5e8c3f,
  greenDark: 0x4a7433,
  lawn: 0x79a352,
  verdigris: 0x6fa88f,
  metal: 0xc9d1d6,
  yellow: 0xf2c200,
  sky: 0xb8c4cf,
  sandstone: 0xd9ccb0,
  sandstoneShade: 0xbfae8e,
  stone: 0xd6d0c4,
  stoneShade: 0xb3ab9c,
  glass: 0x9fc4cf,
  glassDark: 0x4f6f7d,
  gold: 0xe0b12f,
  concrete: 0xbab6ae,
  concreteDark: 0x8f8b84,
  window: 0x3e4a57,
  red: 0xc8102e,
  white: 0xf2f0ea,
  black: 0x24262a,
  water: 0x4f7f7a,
  waterDeep: 0x466f6b,
  bikeLane: 0x9b4b3a,
  rail: 0x3b3d42,
  pavement: 0xa9a49a,
  trunk: 0x5a4330,
  sandbag: 0xc8b48a,
} as const;

/** Une géométrie instanciée sous un matériau à vertex colors doit porter `color` (sinon : noire). */
export function whiteVertexColors(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!geo.getAttribute('color')) {
    const n = geo.getAttribute('position').count;
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  }
  return geo;
}

/** Matériau toon à vertex colors (décor). */
export function berlinMaterial(params: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  return createToonMaterial({ vertexColors: true, ...params });
}

/** Distance (plan XZ) d'un point à une polyligne. */
export function distToPolyline(pts: ReadonlyArray<readonly [number, number]>, x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const ex = bx - ax;
    const ez = bz - az;
    const l2 = ex * ex + ez * ez || 1e-9;
    let f = ((x - ax) * ex + (z - az) * ez) / l2;
    f = f < 0 ? 0 : f > 1 ? 1 : f;
    const d = Math.hypot(ax + ex * f - x, az + ez * f - z);
    if (d < best) best = d;
  }
  return best;
}

const _m = new THREE.Matrix4();
const _local = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _dir = new THREE.Vector3();
const _Y = new THREE.Vector3(0, 1, 0);
const IDENTITY = new THREE.Matrix4();

/** Primitives unitaires partagées (libérées par `dispose`). */
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
  cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
  cone8: new THREE.ConeGeometry(1, 1, 8),
  cone4: new THREE.ConeGeometry(1, 1, 4),
  dome: new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2),
  plane: new THREE.PlaneGeometry(1, 1),
  circle: new THREE.CircleGeometry(1, 12),
  torus: new THREE.TorusGeometry(1, 0.08, 4, 16),
  ring: new THREE.TorusGeometry(1, 0.1, 3, 8),
  ico: new THREE.IcosahedronGeometry(1, 0),
  trunk: new THREE.CylinderGeometry(1, 1, 1, 5, 1, true),
  sphere: new THREE.SphereGeometry(1, 16, 10),
  cyl12: new THREE.CylinderGeometry(1, 1, 1, 12),
  cone12: new THREE.ConeGeometry(1, 1, 12),
};

export type PrimName = keyof typeof GEO;

export class PropKit {
  readonly batch = new GeometryBatch();
  private triCount = 0;

  get triangles(): number {
    return this.triCount;
  }

  /** Primitive unitaire placée : position locale, échelle, rotation (ry, rx, rz) dans `parent`. */
  prim(
    name: PrimName,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    color: number,
    ry = 0,
    parent: THREE.Matrix4 = IDENTITY,
    rx = 0,
    rz = 0,
  ): void {
    _e.set(rx, ry, rz, 'YXZ');
    _q.setFromEuler(_e);
    _local.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    _m.multiplyMatrices(parent, _local);
    const g = GEO[name];
    this.batch.add(g, _m, color);
    this.triCount += g.index ? g.index.count / 3 : g.getAttribute('position').count / 3;
  }

  /** Boîte centrée en (x, y + sy/2, z) : la base est posée à `y`. */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, ry = 0, parent?: THREE.Matrix4): void {
    this.prim('box', x, y + sy / 2, z, sx, sy, sz, color, ry, parent);
  }

  /** Cylindre de rayon r, base à `y`. */
  cyl(x: number, y: number, z: number, r: number, h: number, color: number, parent?: THREE.Matrix4, sides: 6 | 8 = 8): void {
    this.prim(sides === 8 ? 'cyl8' : 'cyl6', x, y + h / 2, z, r, h, r, color, 0, parent);
  }

  /** Cône de rayon r, base à `y`. */
  cone(x: number, y: number, z: number, r: number, h: number, color: number, parent?: THREE.Matrix4, four = false, ry = 0): void {
    this.prim(four ? 'cone4' : 'cone8', x, y + h / 2, z, r, h, r, color, ry, parent);
  }

  /** Demi-sphère (dôme) de rayon r et hauteur h, base à `y`. */
  dome(x: number, y: number, z: number, r: number, h: number, color: number, parent?: THREE.Matrix4): void {
    this.prim('dome', x, y, z, r, h, r, color, 0, parent);
  }

  /** Prisme de toit (section triangulaire en XY, extrudé selon z local), base à y. */
  gable(parent: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, d: number, color: number, ry = 0): void {
    _e.set(0, ry, 0);
    _q.setFromEuler(_e);
    _local.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1));
    const m = new THREE.Matrix4().multiplyMatrices(parent, _local);
    const c = new THREE.Color(color);
    const P = (a: number, b: number, cz: number): THREE.Vector3 => new THREE.Vector3(a, b, cz).applyMatrix4(m);
    const D = (a: number, b: number, cz: number): THREE.Vector3 => new THREE.Vector3(a, b, cz).transformDirection(m);
    const hw = w / 2;
    const hd = d / 2;
    this.batch.tri(P(-hw, 0, hd), P(hw, 0, hd), P(0, h, hd), c, D(0, 0, 1));
    this.batch.tri(P(-hw, 0, -hd), P(hw, 0, -hd), P(0, h, -hd), c, D(0, 0, -1));
    this.batch.quad(P(-hw, 0, -hd), P(-hw, 0, hd), P(0, h, hd), P(0, h, -hd), c, D(-h, hw, 0));
    this.batch.quad(P(hw, 0, -hd), P(hw, 0, hd), P(0, h, hd), P(0, h, -hd), c, D(h, hw, 0));
    this.triCount += 6;
  }

  /** Poutre (boîte de section `thick`) entre deux points du monde. */
  beam(a: THREE.Vector3, b: THREE.Vector3, thick: number, color: number, round = false): void {
    _dir.subVectors(b, a);
    const len = _dir.length();
    if (len < 1e-4) return;
    _dir.multiplyScalar(1 / len);
    _q.setFromUnitVectors(_Y, _dir);
    _p.addVectors(a, b).multiplyScalar(0.5);
    _m.compose(_p, _q, _s.set(thick, len, thick));
    const g = round ? GEO.cyl6 : GEO.box;
    this.batch.add(g, _m, color);
    this.triCount += g.index ? g.index.count / 3 : g.getAttribute('position').count / 3;
  }

  /** Quad brut (monde) orienté vers `facing`. */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: number | THREE.Color, facing: THREE.Vector3): void {
    this.batch.quad(a, b, c, d, typeof color === 'number' ? new THREE.Color(color) : color, facing);
    this.triCount += 2;
  }

  /** Géométrie arbitraire (monde) colorée uniformément. */
  addGeometry(g: THREE.BufferGeometry, matrix: THREE.Matrix4, color: number): void {
    this.batch.add(g, matrix, color);
    this.triCount += g.index ? g.index.count / 3 : g.getAttribute('position').count / 3;
  }

  build(): THREE.BufferGeometry {
    return this.batch.build();
  }
}

/** Matrice de placement monde : position + rotation autour de Y. */
export function placeY(x: number, y: number, z: number, ry: number, out = new THREE.Matrix4()): THREE.Matrix4 {
  _e.set(0, ry, 0);
  _q.setFromEuler(_e);
  return out.compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(1, 1, 1));
}

/** Rotation Y qui aligne le +Z local sur la direction horizontale (dx, dz). */
export function yawOf(dx: number, dz: number): number {
  return Math.atan2(dx, dz);
}

/**
 * Supprime d'une géométrie non indexée les triangles dont le centroïde ne passe pas `keep`.
 * Attributs conservés : tous (position, normal, color…). Utilisé pour découper le talus
 * sous les ponts et les murs aux ouvertures.
 */
export function filterTriangles(
  geo: THREE.BufferGeometry,
  keep: (cx: number, cy: number, cz: number, area: number) => boolean,
): number {
  if (geo.index) throw new Error('filterTriangles : géométrie indexée non supportée');
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const triCount = pos.count / 3;
  const keepIdx: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let t = 0; t < triCount; t++) {
    a.fromBufferAttribute(pos, t * 3);
    b.fromBufferAttribute(pos, t * 3 + 1);
    c.fromBufferAttribute(pos, t * 3 + 2);
    const area = 0.5 * b.clone().sub(a).cross(c.clone().sub(a)).length();
    if (keep((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3, area)) keepIdx.push(t);
  }
  const removed = triCount - keepIdx.length;
  if (removed === 0) return 0;
  for (const name of Object.keys(geo.attributes)) {
    const attr = geo.getAttribute(name) as THREE.BufferAttribute;
    const size = attr.itemSize;
    const src = attr.array as Float32Array;
    const dst = new Float32Array(keepIdx.length * 3 * size);
    let o = 0;
    for (const t of keepIdx) {
      const start = t * 3 * size;
      for (let k = 0; k < 3 * size; k++) dst[o++] = src[start + k];
    }
    geo.setAttribute(name, new THREE.BufferAttribute(dst, size));
  }
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return removed;
}

/** Recolore les triangles dont le centroïde passe `pick` (vertex colors). Renvoie le nombre modifié. */
export function recolorTriangles(
  geo: THREE.BufferGeometry,
  pick: (cx: number, cy: number, cz: number, r: number, g: number, b: number) => THREE.Color | null,
): number {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const col = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!col) return 0;
  let n = 0;
  for (let t = 0; t < pos.count / 3; t++) {
    const i = t * 3;
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const c = pick(cx, cy, cz, col.getX(i), col.getY(i), col.getZ(i));
    if (!c) continue;
    for (let k = 0; k < 3; k++) col.setXYZ(i + k, c.r, c.g, c.b);
    n++;
  }
  col.needsUpdate = true;
  return n;
}

/** Nombre de triangles d'une géométrie (indexée ou non). */
export function triCountOf(geo: THREE.BufferGeometry): number {
  return geo.index ? geo.index.count / 3 : geo.getAttribute('position').count / 3;
}
