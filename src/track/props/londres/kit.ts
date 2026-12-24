/**
 * Londres — palette et utilitaires de modélisation.
 * Réutilise la boîte à outils low-poly commune (`PropKit` de Hambourg, utilitaires de Berlin).
 *
 * Palette (docs/research-cities-3.md §B3) : rouge vif (bus, cabines), noir (taxis, grilles), brique
 * brune/jaune (maisons géorgiennes), pierre dorée (Parlement), verre bleuté (City) ; ciel gris laiteux.
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';
import { PropKit as BaseKit, type PropKit as Kit } from '../hambourg/kit';

export { filterTriangles, recolorTriangles, triCountOf, placeY } from '../hambourg/kit';
export { distToPolyline, whiteVertexColors } from '../berlin/kit';

export const LON = {
  asphalt: 0x5d6168,
  asphaltWet: 0x52575e,
  cobble: 0x8d8a84,
  cobbleDark: 0x7a7771,
  red: 0xd0161c,
  redDark: 0x9e1015,
  black: 0x1c1d20,
  white: 0xf2f0ea,
  cream: 0xeee6d2,
  yellowLine: 0xf0c419,
  /** Brique de Londres : brune (stock) et jaune (London stock brick). */
  brick: 0x8f5a42,
  brickDark: 0x6e4232,
  brickYellow: 0xc2a477,
  brickYellowDark: 0xa48a62,
  slate: 0x4f565e,
  /** Pierre dorée du Parlement (calcaire d'Anston). */
  goldStone: 0xd8bd84,
  goldStoneShade: 0xb99d66,
  /** Pierre de Portland (St Paul, Whitehall). */
  portland: 0xe6e1d4,
  portlandShade: 0xc9c2b2,
  /** Pierre grise de Tower Bridge. */
  bridgeStone: 0xb9b2a4,
  bridgeStoneShade: 0x9a9384,
  bridgeBlue: 0x7fb3d8,
  bridgeBlueDark: 0x4f86b0,
  lead: 0x8b968f,
  leadDark: 0x6c7770,
  verdigris: 0x5f8c7c,
  spire: 0x55665f,
  gold: 0xe2b33a,
  glass: 0x9fbccc,
  glassDark: 0x5d7a8c,
  glassGreen: 0x6f9a8a,
  concrete: 0xb5b1a8,
  window: 0x2f3842,
  water: 0x60736f,
  waterDeep: 0x56685f,
  granite: 0x8e8b85,
  lawn: 0x6f9a4c,
  lawnDark: 0x5f8a41,
  trunk: 0x5d4a36,
  plane: 0x6b9548,
  pavement: 0xa8a49b,
  sky: 0xc5cad0,
} as const;

/** Primitives très basses (petits objets : têtes, globes, houppiers) — 24–36 triangles. */
const LOW = {
  dome: new THREE.SphereGeometry(1, 6, 2, 0, Math.PI * 2, 0, Math.PI / 2),
  ball: new THREE.SphereGeometry(1, 6, 3),
};
const _lm = new THREE.Matrix4();
const _lp = new THREE.Vector3();
const _ls = new THREE.Vector3();
const _lq = new THREE.Quaternion();

/** Demi-sphère basse (rayon r, hauteur h, base à y) ou sphère (`ball`), dans le repère `parent`. */
export function lowDome(k: Kit, x: number, y: number, z: number, r: number, h: number, color: number, parent?: THREE.Matrix4, ball = false): void {
  _lm.compose(_lp.set(x, y, z), _lq.identity(), _ls.set(r, h, r));
  if (parent) _lm.premultiply(parent);
  k.batch.add(ball ? LOW.ball : LOW.dome, _lm, color);
}

// ---------------------------------------------------------------------------
// Lot à écriture directe
// ---------------------------------------------------------------------------

const _nm = new THREE.Matrix3();
const _col = new THREE.Color();
/** Primitives dépliées (positions et normales), une fois par géométrie. */
const flat = new WeakMap<THREE.BufferGeometry, { p: ArrayLike<number>; n: ArrayLike<number> }>();

/**
 * `GeometryBatch` qui écrit directement dans trois tableaux au lieu de cloner puis fusionner une géométrie par
 * primitive : même résultat (à l'ordre près), construction ≈ 5 fois plus rapide pour les milliers de petites pièces
 * de Londres.
 */
export class DirectBatch extends GeometryBatch {
  private P = new Float32Array(1 << 18);
  private N = new Float32Array(1 << 18);
  private K = new Float32Array(1 << 18);
  private n = 0;

  private room(k: number): void {
    if (this.n + k <= this.P.length) return;
    const grow = (a: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> => {
      const b = new Float32Array(Math.max(a.length * 2, this.n + k));
      b.set(a);
      return b;
    };
    this.P = grow(this.P);
    this.N = grow(this.N);
    this.K = grow(this.K);
  }

  override get isEmpty(): boolean {
    return this.n === 0;
  }

  /** Sommets déjà écrits. */
  get vertices(): number {
    return this.n / 3;
  }

  override tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color, facing?: THREE.Vector3): void {
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const uz = b.z - a.z;
    const vx = c.x - a.x;
    const vy = c.y - a.y;
    const vz = c.z - a.z;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    let q = b;
    let r = c;
    if (facing && nx * facing.x + ny * facing.y + nz * facing.z < 0) {
      q = c;
      r = b;
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    this.room(9);
    const { P, N, K } = this;
    let i = this.n;
    for (let k = 0; k < 3; k++, i += 3) {
      const v = k === 0 ? a : k === 1 ? q : r;
      P[i] = v.x;
      P[i + 1] = v.y;
      P[i + 2] = v.z;
      N[i] = nx;
      N[i + 1] = ny;
      N[i + 2] = nz;
      K[i] = color.r;
      K[i + 1] = color.g;
      K[i + 2] = color.b;
    }
    this.n = i;
  }

  override add(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, color: THREE.Color | number): void {
    let f = flat.get(geo);
    if (!f) {
      const g = geo.index ? geo.toNonIndexed() : geo;
      if (!g.getAttribute('normal')) g.computeVertexNormals();
      flat.set(geo, (f = { p: g.getAttribute('position').array, n: g.getAttribute('normal').array }));
    }
    const { p, n } = f;
    const c = typeof color === 'number' ? _col.setHex(color) : color;
    const m = matrix.elements;
    const e = _nm.getNormalMatrix(matrix).elements;
    this.room(p.length);
    const { P, N, K } = this;
    const o = this.n;
    for (let i = 0; i < p.length; i += 3) {
      const [x, y, z] = [p[i], p[i + 1], p[i + 2]];
      P[o + i] = m[0] * x + m[4] * y + m[8] * z + m[12];
      P[o + i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      P[o + i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      const [u, v, w] = [n[i], n[i + 1], n[i + 2]];
      const a = e[0] * u + e[3] * v + e[6] * w;
      const b = e[1] * u + e[4] * v + e[7] * w;
      const d = e[2] * u + e[5] * v + e[8] * w;
      const l = Math.hypot(a, b, d) || 1;
      N[o + i] = a / l;
      N[o + i + 1] = b / l;
      N[o + i + 2] = d / l;
      K[o + i] = c.r;
      K[o + i + 1] = c.g;
      K[o + i + 2] = c.b;
    }
    this.n = o + p.length;
  }

  override build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    for (const [name, a] of [['position', this.P], ['normal', this.N], ['color', this.K]] as const) g.setAttribute(name, new THREE.BufferAttribute(a.slice(0, this.n), 3));
    return g;
  }
}

export class PropKit extends BaseKit {
  override readonly batch = new DirectBatch();
}
