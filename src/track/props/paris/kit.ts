/**
 * Paris — boîte à outils low-poly : palette, primitives partagées, placement dans un repère local,
 * contours « inverted hull » et utilitaires d'InstancedMesh.
 *
 * NB (à factoriser, cf. Lille/Hambourg) : `put`, `gable`, `whiteVertexColors` et le contour sont
 * dupliqués d'une ville à l'autre ; un module commun `src/track/props/kit.ts` servirait aux 6 villes.
 */
import * as THREE from 'three';
import { GeometryBatch, createToonMaterial } from '../../TrackBuilder';

/** Palette Paris (DESIGN.md §7.6) + teintes d'appoint. */
export const PARIS = {
  stone: 0xe6dcc6,
  stoneLight: 0xf0e9d8,
  stoneShade: 0xcfc3a8,
  zinc: 0x7f8c95,
  zincDark: 0x5f6b74,
  eiffel: 0x6b4f3a,
  eiffelDark: 0x4e3a2a,
  eiffelLight: 0x8a6a4c,
  gold: 0xd4af37,
  seine: 0x5e7f86,
  bouquiniste: 0x2f5d3a,
  sacreCoeur: 0xf5f2ea,
  glass: 0xa9c6d3,
  glassEdge: 0x3d4a55,
  iron: 0x2a2d33,
  window: 0x3b4655,
  pave: 0x9d968a,
  paveDark: 0x837c71,
  pinkGranite: 0xc98f7e,
  foliage: 0x4f8a3c,
  foliageDark: 0x3f7232,
  lawn: 0x7fa65a,
  trunk: 0x6a4a32,
  red: 0xc8323c,
  blue: 0x1d4fbf,
  white: 0xf8f8f8,
  bronzeGreen: 0x5f8f7a,
  water: 0x6fa7b3,
} as const;

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _e = new THREE.Euler();
export const UP = new THREE.Vector3(0, 1, 0);

/** Primitives unitaires partagées (créées une fois par construction de circuit). */
export class ParisKit {
  readonly box = new THREE.BoxGeometry(1, 1, 1);
  /** Cylindre 8 côtés, rayon 1, hauteur 1, centré. */
  readonly cyl = new THREE.CylinderGeometry(1, 1, 1, 8);
  readonly cyl12 = new THREE.CylinderGeometry(1, 1, 1, 12);
  /** Tronc de cône 4 pans (obélisque, piliers). */
  readonly cone4 = new THREE.ConeGeometry(1, 1, 4);
  readonly cone8 = new THREE.ConeGeometry(1, 1, 8);
  /** Demi-sphère étirée (dômes). */
  readonly dome = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  readonly plane = new THREE.PlaneGeometry(1, 1);
  /** Demi-cylindre (voûte) : axe Z, demi-disque au-dessus de y = 0. */
  readonly vault = new THREE.CylinderGeometry(1, 1, 1, 10, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2);

  /** Ajoute une primitive dans le repère `parent` (position locale, échelle, rotation Y). */
  put(
    batch: GeometryBatch,
    parent: THREE.Matrix4,
    geo: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    color: number,
    rotY = 0,
    rotX = 0,
    rotZ = 0,
  ): void {
    _e.set(rotX, rotY, rotZ);
    _q.setFromEuler(_e);
    _m2.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    _m.multiplyMatrices(parent, _m2);
    batch.add(geo, _m, color);
  }

  /** Poutre (boîte) entre deux points locaux a → b, section w × w. */
  beam(batch: GeometryBatch, parent: THREE.Matrix4, a: THREE.Vector3, b: THREE.Vector3, w: number, color: number): void {
    const len = a.distanceTo(b);
    if (len < 1e-4) return;
    const dir = _p.subVectors(b, a).normalize();
    _q.setFromUnitVectors(UP, dir);
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    _m2.compose(mid, _q, _s.set(w, len, w));
    _m.multiplyMatrices(parent, _m2);
    batch.add(this.box, _m, color);
  }

  /** Prisme de toit (section triangulaire dans XY, extrudé selon z), base à y = 0. */
  gable(batch: GeometryBatch, m: THREE.Matrix4, w: number, h: number, d: number, color: number): void {
    const c = new THREE.Color(color);
    const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
    const D = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).transformDirection(m);
    const hw = w / 2;
    const hd = d / 2;
    batch.tri(P(-hw, 0, hd), P(hw, 0, hd), P(0, h, hd), c, D(0, 0, 1));
    batch.tri(P(-hw, 0, -hd), P(hw, 0, -hd), P(0, h, -hd), c, D(0, 0, -1));
    batch.quad(P(-hw, 0, -hd), P(-hw, 0, hd), P(0, h, hd), P(0, h, -hd), c, D(-h, hw, 0));
    batch.quad(P(hw, 0, -hd), P(hw, 0, hd), P(0, h, hd), P(0, h, -hd), c, D(h, hw, 0));
  }

  /** Toit mansardé (tronc de pyramide) : base w × d à y = 0, sommet (w − 2i) × (d − 2i) à y = h. */
  mansard(batch: GeometryBatch, m: THREE.Matrix4, w: number, d: number, h: number, inset: number, color: number): void {
    const c = new THREE.Color(color);
    const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
    const D = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).transformDirection(m);
    const a = w / 2;
    const b = d / 2;
    const ai = a - inset;
    const bi = b - inset;
    batch.quad(P(-a, 0, b), P(a, 0, b), P(ai, h, bi), P(-ai, h, bi), c, D(0, inset, h));
    batch.quad(P(-a, 0, -b), P(a, 0, -b), P(ai, h, -bi), P(-ai, h, -bi), c, D(0, inset, -h));
    batch.quad(P(a, 0, -b), P(a, 0, b), P(ai, h, bi), P(ai, h, -bi), c, D(h, inset, 0));
    batch.quad(P(-a, 0, -b), P(-a, 0, b), P(-ai, h, bi), P(-ai, h, -bi), c, D(-h, inset, 0));
    batch.quad(P(-ai, h, -bi), P(ai, h, -bi), P(ai, h, bi), P(-ai, h, bi), c, D(0, 1, 0));
  }

  /** Pyramide à base carrée (côté w, hauteur h), base à y = 0. Faces colorées `face`. */
  pyramid(batch: GeometryBatch, m: THREE.Matrix4, w: number, h: number, face: number): void {
    const c = new THREE.Color(face);
    const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
    const D = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).transformDirection(m);
    const a = w / 2;
    const top = P(0, h, 0);
    batch.tri(P(-a, 0, a), P(a, 0, a), top, c, D(0, a, h));
    batch.tri(P(a, 0, -a), P(-a, 0, -a), top, c, D(0, a, -h));
    batch.tri(P(a, 0, a), P(a, 0, -a), top, c, D(h, a, 0));
    batch.tri(P(-a, 0, -a), P(-a, 0, a), top, c, D(-h, a, 0));
  }

  dispose(): void {
    for (const g of [this.box, this.cyl, this.cyl12, this.cone4, this.cone8, this.dome, this.plane, this.vault]) g.dispose();
  }
}

/** Repère monde : position + rotation autour de Y. */
export function frameAt(x: number, y: number, z: number, rotY = 0): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(UP, rotY),
    new THREE.Vector3(1, 1, 1),
  );
}

/**
 * Attribut `color` blanc : indispensable pour une géométrie d'InstancedMesh rendue avec un matériau
 * à vertex colors (sinon elle s'affiche en noir). Copie locale (cf. hambourg/kit.ts).
 */
export function whiteVertexColors(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!geo.getAttribute('color')) {
    const n = geo.getAttribute('position').count;
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  }
  return geo;
}

let outlineMat: THREE.MeshBasicMaterial | null = null;

/** Contour « inverted hull » (DESIGN §8) : coque gonflée le long des normales, faces arrière noires. */
export function createOutline(geo: THREE.BufferGeometry, thickness = 0.12): THREE.Mesh {
  const g = geo.clone();
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) + nor.getX(i) * thickness,
      pos.getY(i) + nor.getY(i) * thickness,
      pos.getZ(i) + nor.getZ(i) * thickness,
    );
  }
  pos.needsUpdate = true;
  g.deleteAttribute('color');
  if (!outlineMat) outlineMat = new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.BackSide });
  const m = new THREE.Mesh(g, outlineMat);
  m.name = 'outline';
  return m;
}

/** Matériau toon à vertex colors (décor propre à Paris). */
export function parisMaterial(params: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  return createToonMaterial({ vertexColors: true, ...params });
}

/** Nombre de triangles d'une géométrie. */
export function triCount(geo: THREE.BufferGeometry): number {
  return (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3;
}
