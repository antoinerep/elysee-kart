/**
 * Lyon — kit de construction du décor : palette, primitives partagées, placement dans un GeometryBatch,
 * et retouche de triangles des maillages générés par TrackBuilder (assombrir le tunnel, ouvrir le mur
 * à l'entrée de la traboule).
 */
import * as THREE from 'three';
import { GeometryBatch, type TrackSpline } from '../../TrackBuilder';

/** Palette lyonnaise (DESIGN §7.2) + tons d'appoint. */
export const PAL = {
  ocre: 0xd9a066,
  rose: 0xe8a2a2,
  rhone: 0x3e8ebf,
  saone: 0x4a8fa8,
  stone: 0xf2eee4,
  tile: 0xb5502e,
  ochreDark: 0xc4834a,
  orange: 0xe39a5c,
  yellow: 0xe8c47a,
  cream: 0xeadcc0,
  beige: 0xd8c8a8,
  ground: 0xcbbda3,
  quai: 0xbcae96,
  quaiLow: 0xa99a82,
  sidewalk: 0xcdbb9e,
  asphalt: 0x585b63,
  bronze: 0x4f7f6a,
  gold: 0xe8b730,
  steel: 0x8a9099,
  steelDark: 0x5f6670,
  glassDark: 0x1e2228,
  glass: 0x8fb3c9,
  green: 0x6f9a4e,
  greenDark: 0x557d3c,
  greenLight: 0x8db35d,
  bellecour: 0xd98a68,
  bellecourPath: 0xe7b28f,
  tunnelWall: 0x4a443e,
  tunnelLow: 0x34302c,
  tunnelCeil: 0x2b2724,
  neonWall: 0x27213a,
  neonCeil: 0x1c1830,
  window: 0x3b4252,
  slate: 0x6b7280,
  cobbleA: 0x8f8274,
  cobbleB: 0xa39585,
  puddle: 0x6f8fa8,
  puddleLight: 0x9fbad0,
  sodium: 0xffa340,
  trunk: 0x7a5a3a,
} as const;

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();

/** Primitives unitaires (centrées) + placement dans un batch, avec repère parent optionnel. */
export class Kit {
  readonly box = new THREE.BoxGeometry(1, 1, 1);
  readonly cyl6 = new THREE.CylinderGeometry(1, 1, 1, 6);
  readonly cyl8 = new THREE.CylinderGeometry(1, 1, 1, 8);
  readonly cyl12 = new THREE.CylinderGeometry(1, 1, 1, 12);
  readonly cone4 = new THREE.ConeGeometry(1, 1, 4);
  readonly cone8 = new THREE.ConeGeometry(1, 1, 8);
  readonly ico = new THREE.IcosahedronGeometry(1, 0);
  /** Demi-cylindre (axe Y, demi-disque côté +Z). */
  readonly halfCyl = new THREE.CylinderGeometry(1, 1, 1, 10, 1, false, -Math.PI / 2, Math.PI);
  readonly plane = new THREE.PlaneGeometry(1, 1);

  constructor(readonly batch: GeometryBatch) {}

  /** Primitive centrée en (x,y,z), échelle (sx,sy,sz), rotations Euler (XYZ) ; repère parent optionnel. */
  put(
    geo: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    color: number,
    rotY = 0,
    parent?: THREE.Matrix4,
    rotX = 0,
    rotZ = 0,
  ): void {
    _e.set(rotX, rotY, rotZ);
    _q.setFromEuler(_e);
    _m2.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    if (parent) _m.multiplyMatrices(parent, _m2);
    else _m.copy(_m2);
    this.batch.add(geo, _m, color);
  }

  /** Poutre (boîte) d'une extrémité a à b, section w × h. */
  beam(a: THREE.Vector3, b: THREE.Vector3, w: number, h: number, color: number, parent?: THREE.Matrix4): void {
    const d = new THREE.Vector3().subVectors(b, a);
    const len = d.length();
    if (len < 1e-4) return;
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    _m2.compose(mid, q, _s.set(w, len, h));
    if (parent) _m.multiplyMatrices(parent, _m2);
    else _m.copy(_m2);
    this.batch.add(this.box, _m, color);
  }

  /** Prisme de toit (pignons selon ±z), base à y = 0, dans le repère `m`. */
  gable(m: THREE.Matrix4, w: number, h: number, d: number, color: number): void {
    const c = new THREE.Color(color);
    const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
    const D = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).transformDirection(m);
    const hw = w / 2;
    const hd = d / 2;
    this.batch.tri(P(-hw, 0, hd), P(hw, 0, hd), P(0, h, hd), c, D(0, 0, 1));
    this.batch.tri(P(-hw, 0, -hd), P(hw, 0, -hd), P(0, h, -hd), c, D(0, 0, -1));
    this.batch.quad(P(-hw, 0, -hd), P(-hw, 0, hd), P(0, h, hd), P(0, h, -hd), c, D(-h, hw, 0));
    this.batch.quad(P(hw, 0, -hd), P(hw, 0, hd), P(0, h, hd), P(0, h, -hd), c, D(h, hw, 0));
  }

  dispose(): void {
    for (const g of [this.box, this.cyl6, this.cyl8, this.cyl12, this.cone4, this.cone8, this.ico, this.halfCyl, this.plane]) {
      g.dispose();
    }
  }
}

/** Matrice de placement : position + rotation autour de Y (le +Z local regarde la direction `yaw`). */
export function placeMatrix(x: number, y: number, z: number, yaw: number, out = new THREE.Matrix4()): THREE.Matrix4 {
  return out.makeRotationY(yaw).setPosition(x, y, z);
}

/** Repère de piste à l'abscisse s : x = droite, y = haut, z = tangente ; décalage latéral optionnel. */
export function trackFrame(spline: TrackSpline, s: number, lat = 0, dy = 0, out = new THREE.Matrix4()): THREE.Matrix4 {
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  spline.frameAt(s, p, t, r);
  p.addScaledVector(r, lat);
  p.y += dy;
  return out.makeBasis(r, new THREE.Vector3(0, 1, 0), t).setPosition(p);
}

/** Point de piste (s, lat) au niveau de la route. */
export function trackPoint(spline: TrackSpline, s: number, lat: number, dy = 0): THREE.Vector3 {
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  spline.frameAt(s, p, t, r);
  p.addScaledVector(r, lat);
  p.y += dy;
  return p;
}

/**
 * Parcourt les triangles d'une géométrie non indexée (sortie de GeometryBatch) ; `fn` reçoit le
 * centroïde et renvoie 'keep', 'remove' (triangle dégénéré) ou un facteur de couleur (nombre).
 * Retourne le nombre de triangles modifiés.
 */
export function editTriangles(
  geo: THREE.BufferGeometry,
  fn: (cx: number, cy: number, cz: number) => 'keep' | 'remove' | number,
): number {
  if (geo.index) return 0;
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const col = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
  const pa = pos.array as Float32Array;
  const ca = col ? (col.array as Float32Array) : null;
  let n = 0;
  for (let i = 0; i + 8 < pa.length; i += 9) {
    const cx = (pa[i] + pa[i + 3] + pa[i + 6]) / 3;
    const cy = (pa[i + 1] + pa[i + 4] + pa[i + 7]) / 3;
    const cz = (pa[i + 2] + pa[i + 5] + pa[i + 8]) / 3;
    const r = fn(cx, cy, cz);
    if (r === 'keep') continue;
    n++;
    if (r === 'remove') {
      for (let k = 3; k < 9; k++) pa[i + k] = pa[i + (k % 3)];
    } else if (ca) {
      for (let k = 0; k < 9; k++) ca[i + k] *= r;
    }
  }
  if (n > 0) {
    pos.needsUpdate = true;
    if (col) col.needsUpdate = true;
  }
  return n;
}

/** Nombre de triangles d'un maillage (instances comprises). */
export function triangleCount(obj: THREE.Object3D): number {
  let tris = 0;
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.name.endsWith(':suite')) return; // seconde plage d'une géométrie déjà comptée (cullByRange)
    const g = mesh.geometry;
    const n = g.index ? g.index.count / 3 : (g.getAttribute('position')?.count ?? 0) / 3;
    const inst = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1;
    tris += n * inst;
  });
  return Math.round(tris);
}
