/**
 * Boîte à outils de modélisation low-poly pour le circuit de Hambourg.
 *
 * `PropKit` enveloppe un `GeometryBatch` (1 draw call pour tout ce qui partage le matériau
 * « structure ») et fournit des primitives posées dans un repère parent : boîte, cylindre,
 * cône, dôme, pignon, poutre entre deux points, plan de façade.
 *
 * À FACTORISER (candidat pour TrackBuilder) : `PropKit`, `filterTriangles`, `recolorTriangles`
 * et `Rect` sont génériques et seraient utiles aux autres villes.
 */
import * as THREE from 'three';
import type { Steps } from '../../../core/steps';
import { GeometryBatch } from '../../TrackBuilder';

/** Rectangle aligné sur les axes, dans le plan XZ. */
export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export function inRect(r: Rect, x: number, z: number, margin = 0): boolean {
  return x >= r.x0 - margin && x <= r.x1 + margin && z >= r.z0 - margin && z <= r.z1 + margin;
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
  /** Anneau plat (néon en applique) : 32 triangles contre 128 pour le tore. */
  ring: new THREE.RingGeometry(0.84, 1, 16, 1),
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

  /**
   * Panneau plat w × h (2 triangles) orienté vers le +Z local tourné de `ry`, bas posé à `y`.
   * Pour les fenêtres, vitrines et bandeaux plaqués sur une façade (une seule face visible).
   */
  face(x: number, y: number, z: number, w: number, h: number, color: number, ry = 0, parent?: THREE.Matrix4): void {
    this.prim('plane', x, y + h / 2, z, w, h, 1, color, ry, parent);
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
export function* filterSteps(
  geo: THREE.BufferGeometry,
  keep: (cx: number, cy: number, cz: number, area: number) => boolean,
): Steps<number> {
  if (geo.index) throw new Error('filterSteps : géométrie indexée non supportée');
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const triCount = pos.count / 3;
  const keepIdx: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let t = 0; t < triCount; t++) {
    if (t % 8192 === 8191) yield;
    a.fromBufferAttribute(pos, t * 3);
    b.fromBufferAttribute(pos, t * 3 + 1);
    c.fromBufferAttribute(pos, t * 3 + 2);
    const area = 0.5 * b.clone().sub(a).cross(c.clone().sub(a)).length();
    if (keep((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3, area)) keepIdx.push(t);
  }
  const removed = triCount - keepIdx.length;
  if (removed === 0) return 0;
  yield;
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
