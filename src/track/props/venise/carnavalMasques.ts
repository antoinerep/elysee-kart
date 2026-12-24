/**
 * Venise, carnaval — la foule masquée et les masques géants. Costumes génériques de la commedia et du bal : cape et masque
 * blanc à tricorne, médecin à long bec, dame à plumes, soleil doré, arlequin à grelots. Aucune personne réelle.
 *
 * Un `InstancedMesh` par silhouette et par quartier ; tout le mouvement (salut, bonds, promenade, valse en couple) est
 * calculé dans le vertex shader. Trois niveaux de détail dans les mêmes tampons, choisis pour chaque caméra par
 * `lodByDistance`. Convention : la figure regarde +Z, les pieds sont à y = 0.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';
import type { PropKit } from './kit';

export const COSTUMES = ['bauta', 'medecin', 'dame', 'soleil', 'arlequin'] as const;
export type Costume = (typeof COSTUMES)[number];
/** `salut` : balancement et révérence ; `fete` : bonds ; `marche` : va-et-vient ; `valse` : couple qui tourne. */
export type Dance = 'salut' | 'fete' | 'marche' | 'valse';
const DANCE: Record<Dance, number> = { salut: 0, fete: 1, marche: 2, valse: 3 };

export interface Masque {
  costume: Costume;
  x: number;
  y: number;
  z: number;
  yaw: number;
  dance: Dance;
  /** Demi-course de la promenade, ou rayon du manège d'un couple (m). */
  range?: number;
  /** Valse : phase commune du couple et rôle (±1). */
  phase?: number;
  role?: 1 | -1;
}

/** Étoffe et parure par silhouette. */
const CLOTHS: Record<Costume, ReadonlyArray<readonly [number, number]>> = {
  bauta: [[0xa81f38, 0xe8b53a], [0x2c2a4a, 0xc8ccd8], [0x5b2a78, 0xe8b53a], [0x1f5f6e, 0xf2d27a]],
  medecin: [[0x26242e, 0xd8a63a], [0x3b2f4e, 0xd86a3a], [0x24413c, 0xe8c05a]],
  dame: [[0xd8447e, 0xffd35a], [0x2f8fb0, 0xffffff], [0x7a4ac0, 0xff9ac8], [0xe07a2e, 0x3fb8b0], [0x3f9a5a, 0xffe08a]],
  soleil: [[0xc8302c, 0xffc83a], [0x2d4fa8, 0xffd86a], [0x8a2a6a, 0xffc83a]],
  arlequin: [[0xe0402e, 0x2fa07a], [0xf2b52b, 0x7a3fa8], [0x2f7fd0, 0xf2c53d]],
};

const OWN = 0;
const CLOTH = 1;
const TRIM = 2;
const WHITE = 0xfffaf0;
const INK = 0x1b1b22;
const GOLD = 0xe8b53a;

type V3 = readonly [number, number, number];
type Ring = readonly [y: number, rx: number, rz: number, dz?: number];

/** Couleur propre, ou canal d'étoffe ; bras droit (1) ou gauche (−1) qui se lève. */
class Sculpt {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly col: number[] = [];
  readonly part: number[] = [];
  readonly ranges: Array<readonly [number, number]> = [];
  private readonly c = new THREE.Color(1, 1, 1);
  private channel = OWN;
  private arm = 0;
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();

  ink(hex: number, shade = 1): this {
    this.channel = OWN;
    this.c.setHex(hex).multiplyScalar(shade);
    return this;
  }

  dye(channel: number, shade = 1): this {
    this.channel = channel;
    this.c.setRGB(shade, shade, shade);
    return this;
  }

  limb(arm: number): this {
    this.arm = arm;
    return this;
  }

  poly(...p: V3[]): this {
    this.a.set(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]);
    this.b.set(p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]);
    this.a.cross(this.b).normalize();
    for (let i = 1; i + 1 < p.length; i++)
      for (const v of [p[0], p[i], p[i + 1]]) {
        this.pos.push(v[0], v[1], v[2]);
        this.nor.push(this.a.x, this.a.y, this.a.z);
        this.col.push(this.c.r, this.c.g, this.c.b);
        this.part.push(this.channel, this.arm);
      }
    return this;
  }

  /** Face visible des deux côtés. */
  leaf(...p: V3[]): this {
    return this.poly(...p).poly(...[...p].reverse());
  }

  rings(n: number, rows: readonly Ring[], top = false, a0 = Math.PI / n, cx = 0, alternate = false): this {
    const at = (k: number, r: Ring): V3 => {
      const a = a0 + (k * Math.PI * 2) / n;
      return [cx + Math.sin(a) * r[1], r[0], Math.cos(a) * r[2] + (r[3] ?? 0)];
    };
    for (let i = 0; i + 1 < rows.length; i++)
      for (let k = 0; k < n; k++) {
        if (alternate) this.dye((i + k) % 2 ? CLOTH : TRIM);
        this.poly(at(k, rows[i]), at(k + 1, rows[i]), at(k + 1, rows[i + 1]), at(k, rows[i + 1]));
      }
    const r = rows[rows.length - 1];
    if (top) this.poly(...Array.from({ length: n }, (_, k) => at(k, r)));
    return this;
  }

  /** Fin d'un niveau de détail. */
  close(): void {
    const from = this.ranges.length ? this.ranges[this.ranges.length - 1][0] + this.ranges[this.ranges.length - 1][1] : 0;
    this.ranges.push([from, this.pos.length / 3 - from]);
  }
}

const EYES = (s: Sculpt, y: number, z: number, w = 0.05, h = 0.045): void => {
  s.ink(INK);
  for (const x of [-0.075, 0.075]) s.poly([x - w, y - h, z], [x + w, y - h, z], [x + w * 0.8, y + h, z], [x - w * 0.8, y + h, z]);
};
/** Manche à revers, main gantée ; `lift` : bras animé. */
const SLEEVES = (s: Sculpt, channel: number, wide = 0.1): void => {
  for (const g of [-1, 1]) {
    s.limb(g).dye(channel, 0.86).rings(4, [[0.82, wide, wide, 0.06], [1.38, 0.07, 0.08]], false, Math.PI / 4, g * 0.29);
    s.ink(WHITE).rings(3, [[0.72, 0.05, 0.05, 0.06], [0.82, 0.06, 0.06, 0.06]], false, 0, g * 0.29);
  }
  s.limb(0);
};

/** Près : tout le costume ; moyen : robe, tête, coiffe ; loin : la silhouette en une vingtaine de triangles. */
function sculpt(kind: Costume, lod: 0 | 1 | 2, s: Sculpt): void {
  const n = lod === 0 ? 7 : lod === 1 ? 5 : 4;
  const near = lod === 0;
  if (kind === 'bauta') {
    s.dye(CLOTH).rings(n, [[0, 0.5, 0.44], [1.36, 0.23, 0.18]]);
    if (near) SLEEVES(s, CLOTH);
    if (lod < 2) s.dye(CLOTH, 0.62).rings(n, [[0.92, 0.42, 0.33, -0.03], [1.46, 0.15, 0.13]]); // tabarro
    if (near) s.dye(TRIM).rings(n, [[0.86, 0.43, 0.34, -0.03], [0.93, 0.42, 0.33, -0.03]]);
    // masque blanc au menton en étrave, capuchon noir
    s.ink(INK).rings(4, [[1.4, 0.2, 0.17, -0.03], [1.8, 0.19, 0.18, -0.03]], false, Math.PI / 4);
    s.ink(WHITE);
    s.poly([-0.15, 1.6, 0.14], [0.15, 1.6, 0.14], [0.13, 1.8, 0.15], [-0.13, 1.8, 0.15]);
    s.poly([-0.17, 1.4, 0.3], [0.17, 1.4, 0.3], [0.15, 1.6, 0.14], [-0.15, 1.6, 0.14]);
    if (lod < 2) for (const g of [-1, 1]) s.leaf([g * 0.17, 1.4, 0.3], [g * 0.15, 1.6, 0.14], [g * 0.15, 1.42, 0.1]);
    if (near) EYES(s, 1.69, 0.165);
    // tricorne : trois pointes relevées, galon
    s.ink(INK).rings(3, [[1.78, 0.26, 0.25], [1.98, 0.5, 0.48]], false, Math.PI);
    s.dye(TRIM).rings(3, [[1.98, 0.5, 0.48], [1.99, 0.42, 0.4]], false, Math.PI);
    s.ink(0x34323e).rings(near ? 5 : 3, [[1.86, 0.22, 0.21], [2.03, 0.15, 0.14]], true);
  } else if (kind === 'medecin') {
    s.dye(CLOTH).rings(n, [[0, 0.4, 0.36], [0.95, 0.24, 0.2], [1.42, 0.25, 0.19]]);
    if (near) SLEEVES(s, CLOTH, 0.08);
    if (lod < 2) s.dye(TRIM).rings(n, [[0.9, 0.26, 0.22], [1, 0.26, 0.22]]);
    s.dye(CLOTH, 0.7).rings(4, [[1.4, 0.2, 0.17], [1.82, 0.17, 0.16]], false, Math.PI / 4);
    // long bec recourbé, besicles rondes
    s.ink(0xf6ecd2);
    /** Tronçon de bec : deux joues en arête, dessous plat. */
    const beak = (za: number, ya: number, wa: number, zb: number, yb: number, wb: number): void => {
      s.poly([0, ya + wa, za], [0, yb + wb, zb], [wb, yb - wb, zb], [wa, ya - wa, za]);
      s.poly([-wa, ya - wa, za], [-wb, yb - wb, zb], [0, yb + wb, zb], [0, ya + wa, za]);
      s.poly([wa, ya - wa, za], [wb, yb - wb, zb], [-wb, yb - wb, zb], [-wa, ya - wa, za]);
    };
    if (lod < 2) {
      beak(0.12, 1.65, 0.15, 0.5, 1.58, 0.09);
      beak(0.5, 1.58, 0.09, 0.86, 1.4, 0.015);
    } else beak(0.12, 1.65, 0.16, 0.84, 1.42, 0.03);
    if (near) for (const g of [-1, 1]) {
      s.ink(GOLD).poly([g * 0.09 - 0.075, 1.66, 0.19], [g * 0.09 + 0.075, 1.66, 0.19], [g * 0.09 + 0.075, 1.8, 0.17], [g * 0.09 - 0.075, 1.8, 0.17]);
      s.ink(0x3a1f1a).poly([g * 0.09 - 0.045, 1.69, 0.2], [g * 0.09 + 0.045, 1.69, 0.2], [g * 0.09 + 0.045, 1.77, 0.18], [g * 0.09 - 0.045, 1.77, 0.18]);
    }
    // grand chapeau plat
    s.ink(0x201f28).rings(near ? 8 : 5, [[1.84, 0.52, 0.52], [1.87, 0.5, 0.5]], true);
    s.rings(near ? 6 : 4, [[1.87, 0.22, 0.22], [2.12, 0.18, 0.18]], true);
    if (lod < 2) s.dye(TRIM).rings(near ? 6 : 4, [[1.87, 0.235, 0.235], [1.94, 0.23, 0.23]]);
  } else if (kind === 'dame') {
    // robe à paniers, taille fine, éventail de plumes
    s.dye(CLOTH).rings(n, [[0, 0.8, 0.66], [0.6, 0.66, 0.52], [1.02, 0.17, 0.14]]);
    if (lod < 2) s.dye(TRIM).rings(n, [[0.02, 0.82, 0.68], [0.16, 0.79, 0.65]]);
    if (near) s.dye(TRIM, 0.95).poly([-0.2, 0.17, 0.66], [0.2, 0.17, 0.66], [0.07, 1.0, 0.17], [-0.07, 1.0, 0.17]);
    s.dye(CLOTH, 0.85).rings(4, [[1.0, 0.17, 0.14], [1.4, 0.24, 0.17]], true, Math.PI / 4);
    if (near) SLEEVES(s, CLOTH, 0.13);
    s.ink(0xf0c8a4).rings(4, [[1.4, 0.12, 0.12], [1.82, 0.18, 0.17]], false, Math.PI / 4);
    s.ink(GOLD).poly([-0.2, 1.62, 0.16], [0.2, 1.62, 0.16], [0.24, 1.8, 0.17], [-0.24, 1.8, 0.17]); // loup
    if (near) {
      EYES(s, 1.7, 0.18);
      s.ink(0xc8302c).poly([-0.05, 1.5, 0.15], [0.05, 1.5, 0.15], [0.03, 1.54, 0.155], [-0.03, 1.54, 0.155]);
    }
    s.ink(WHITE, 0.95).rings(4, [[1.72, 0.22, 0.2, -0.05], [1.98, 0.15, 0.14, -0.05]], true, Math.PI / 4); // perruque
    const k = near ? 5 : lod === 1 ? 3 : 1;
    for (let i = 0; i < k; i++) {
      const a = k === 1 ? 0 : ((i / (k - 1)) * 2 - 1) * 0.75;
      const w = k === 5 ? 0.12 : k === 3 ? 0.2 : 0.42;
      const [sx, sy] = [Math.sin(a), Math.cos(a)];
      const P = (u: number, v: number): V3 => [sx * u + sy * v, 1.86 + sy * u - sx * v, -0.09 - u * 0.12];
      s.dye(i % 2 ? CLOTH : TRIM, 1.05).leaf(P(0, -0.03), P(0, 0.03), P(0.55, w), P(0.84, 0), P(0.55, -w));
    }
  } else if (kind === 'soleil') {
    s.dye(CLOTH).rings(n, [[0, 0.62, 0.5], [1.38, 0.25, 0.18]]);
    if (lod < 2) {
      s.dye(TRIM).rings(n, [[0.3, 0.56, 0.46], [0.42, 0.535, 0.435]]);
      s.rings(n, [[1.2, 0.42, 0.34], [1.46, 0.14, 0.12]]);
    }
    if (near) SLEEVES(s, CLOTH, 0.15);
    // rayons derrière un visage doré
    const N = near ? 10 : lod === 1 ? 6 : 4;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const h = Math.PI / N;
      const P = (r: number, q: number): V3 => [Math.sin(q) * r, 1.7 + Math.cos(q) * r, -0.06];
      s.dye(i % 2 && lod < 2 ? CLOTH : TRIM, 1.05).leaf(P(0.12, a - h), P(0.33, a - h), P(0.68, a), P(0.33, a + h), P(0.12, a + h));
    }
    s.ink(0xffe2a0).rings(near ? 6 : 4, lod === 2 ? [[1.44, 0.14, 0.14], [1.92, 0.18, 0.16]] : [[1.44, 0.12, 0.12], [1.62, 0.2, 0.18], [1.8, 0.19, 0.17], [1.94, 0.1, 0.1]], true);
    if (near) {
      EYES(s, 1.72, 0.185);
      s.ink(0xc8302c).poly([-0.06, 1.56, 0.17], [0.06, 1.56, 0.17], [0.04, 1.6, 0.185], [-0.04, 1.6, 0.185]);
    }
  } else {
    // losanges, bonnet à trois cornes et grelots
    if (lod < 2) for (const g of [-1, 1]) s.dye(g > 0 ? CLOTH : TRIM).rings(4, [[0, 0.1, 0.13, 0.02], [0.84, 0.14, 0.15]], false, Math.PI / 4, g * 0.12);
    else s.dye(CLOTH).rings(3, [[0, 0.2, 0.15], [0.84, 0.25, 0.18]]);
    s.rings(near ? 6 : 4, [[0.78, 0.25, 0.19], [1.1, 0.27, 0.19], [1.44, 0.2, 0.15]], true, Math.PI / 6, 0, true);
    if (near) SLEEVES(s, TRIM, 0.08);
    if (lod < 2) s.ink(WHITE).rings(near ? 7 : 5, [[1.38, 0.33, 0.3], [1.46, 0.14, 0.13]]);
    s.ink(WHITE).rings(4, [[1.42, 0.13, 0.13], [1.78, 0.18, 0.17]], false, Math.PI / 4);
    if (near) {
      EYES(s, 1.68, 0.15);
      s.ink(0xc8302c).poly([-0.07, 1.5, 0.12], [0.07, 1.5, 0.12], [0.1, 1.56, 0.13], [-0.1, 1.56, 0.13]);
    }
    for (const g of lod < 2 ? [-1, 0, 1] : [-1, 1]) {
      const X = g * 0.46;
      const Y = g ? 2.02 : 2.3;
      s.dye(g < 0 ? CLOTH : g ? TRIM : CLOTH, g ? 1 : 0.8).leaf([X * 0.1 - 0.17 * (g ? 1 : 0.9), 1.74, 0.05], [X * 0.1 + 0.17 * (g ? 1 : 0.9), 1.74, 0.05], [X * 0.62 + 0.08, Y - 0.02, 0.02], [X, Y, 0]);
      s.poly([X * 0.1 + 0.17, 1.74, -0.12], [X * 0.1 - 0.17, 1.74, -0.12], [X, Y, 0]);
      if (near) s.ink(GOLD).rings(4, [[Y - 0.14, 0.02, 0.02], [Y - 0.07, 0.07, 0.07], [Y, 0.02, 0.02]], false, 0, X * 1.04);
    }
    s.dye(CLOTH).rings(4, [[1.72, 0.2, 0.19], [1.84, 0.19, 0.18]], true, Math.PI / 4);
  }
}

const geometries = new Map<Costume, THREE.BufferGeometry>();
export function costumeGeometry(kind: Costume): THREE.BufferGeometry {
  const s = new Sculpt();
  for (const lod of [0, 1, 2] as const) {
    sculpt(kind, lod, s);
    s.close();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(s.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(s.col, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(s.part, 2));
  g.userData.ranges = s.ranges;
  return g;
}

const HEAD = /* glsl */ `
#include <common>
uniform float uT;
uniform float uCalm;
attribute vec2 aPart;
attribute vec3 iCloth;
attribute vec3 iTrim;
attribute vec4 iAnim; // danse, phase (tours), portée, rôle
vec2 ekTurn( vec2 p, float a ) { float c = cos( a ), s = sin( a ); return vec2( c * p.x + s * p.y, - s * p.x + c * p.y ); }
`;
/** Cap de la figure : demi-tours de la promenade, tour de valse. */
const TURN = /* glsl */ `
#include <beginnormal_vertex>
float ekPh = iAnim.y * 6.2831;
float ekW = iAnim.y * 4.0 + uT * 1.15 / max( iAnim.z, 0.1 );
float ekC = fract( ekW * 0.25 ) * 4.0;
float ekA = 0.0;
if ( iAnim.x > 2.5 ) ekA = uT * 1.5 * uCalm + ekPh + ( iAnim.w < 0.0 ? 3.14159 : 0.0 );
else if ( iAnim.x > 1.5 ) ekA = 3.14159 * ( smoothstep( 1.8, 2.0, ekC ) - smoothstep( 3.8, 4.0, ekC ) );
objectNormal.xz = ekTurn( objectNormal.xz, ekA );
`;
const MOVE = /* glsl */ `
#include <begin_vertex>
{
  float t = uT + iAnim.y * 9.0;
  float lift = iAnim.x > 2.5 ? 1.35 : iAnim.x > 1.5 ? 0.15 + 0.3 * aPart.y * sin( t * 4.0 ) : iAnim.x > 0.5 ? 2.3 + 0.4 * sin( t * 5.0 ) * uCalm : 0.35 + ( aPart.y > 0.0 ? 1.1 * smoothstep( 0.3, 1.0, sin( t * 0.8 ) ) : 0.0 );
  if ( aPart.y != 0.0 ) {
    vec2 q = vec2( transformed.y - 1.36, transformed.z );
    float c = cos( lift ), s = sin( lift );
    transformed.y = 1.36 + q.x * c + q.y * s;
    transformed.z = - q.x * s + q.y * c;
  }
  // l'étoffe suit avec un léger retard
  float hem = max( 0.0, 1.0 - transformed.y );
  transformed.x += sin( t * 2.1 ) * ( 0.03 * transformed.y + 0.05 * hem ) * uCalm;
  if ( iAnim.x < 0.5 ) { // révérence
    float bow = 0.45 * smoothstep( 0.55, 1.0, sin( t * 0.63 ) ) * uCalm;
    float up = max( 0.0, transformed.y - 0.95 );
    transformed.z += up * sin( bow );
    transformed.y -= up * ( 1.0 - cos( bow ) );
  } else if ( iAnim.x < 1.5 ) transformed.y += abs( sin( t * 4.2 ) ) * 0.2 * uCalm;
  else if ( iAnim.x < 2.5 ) transformed.y += abs( sin( t * 5.0 ) ) * 0.04;
  if ( iAnim.x > 2.5 ) {
    transformed.z -= 0.62;
    transformed.y += abs( sin( uT * 2.2 + ekPh ) ) * 0.05 * uCalm;
  }
  transformed.xz = ekTurn( transformed.xz, ekA );
  if ( iAnim.x > 2.5 ) transformed.xz += iAnim.z * vec2( cos( uT * 0.45 * uCalm + ekPh ), sin( uT * 0.45 * uCalm + ekPh ) );
  else if ( iAnim.x > 1.5 ) transformed.z += ( ekC < 2.0 ? ekC - 1.0 : 3.0 - ekC ) * iAnim.z;
}
`;

export interface MasqueClock {
  uT: { value: number };
  uCalm: { value: number };
}

/** Portée (m) de la foule masquée et part gardée en qualité basse. */
export const MASQUE_VIEW = 125;
export const MASQUE_LOW = 0.4;

/** Distance (m) au bord du lot : costume complet, puis silhouette moyenne ; haute et basse qualité. */
const LOD = { high: [-6, 24], low: [-20, 8] } as const;

/** Pour chaque caméra : rien au loin, silhouette selon la distance, moins de monde en qualité basse. */
function lodByDistance(mesh: THREE.InstancedMesh, few: number): void {
  const n = mesh.count;
  const g = mesh.geometry;
  const ranges = g.userData.ranges as ReadonlyArray<readonly [number, number]>;
  const { center, radius } = mesh.boundingSphere as THREE.Sphere;
  const use = (i: number): void => g.setDrawRange(ranges[i][0], ranges[i][1]);
  use(0);
  mesh.onBeforeRender = (renderer, _s, camera) => {
    const high = renderer.shadowMap.enabled;
    const e = camera.matrixWorld.elements;
    const dx = e[12] - center.x * mesh.matrixWorld.elements[0]; // miroir : x symétrisé
    const dz = e[14] - center.z;
    const d = Math.sqrt(dx * dx + dz * dz) - radius;
    const [edge, mid] = high ? LOD.high : LOD.low;
    const near = Math.min(edge, 22 - radius); // grand lot : costume complet à moins de 22 m de son centre
    mesh.count = d > MASQUE_VIEW ? 0 : high ? n : few;
    use(d < near ? 0 : d < mid ? 1 : 2);
  };
  mesh.onBeforeShadow = () => {
    mesh.count = n;
    use(2);
  };
}

/** Fabrique des lots : un matériau et une géométrie par silhouette, partagés entre les quartiers. */
export class MasqueKit {
  private readonly mat: THREE.MeshToonMaterial;
  constructor(readonly clock: MasqueClock, private readonly rand: () => number) {
    const mat = createToonMaterial({ vertexColors: true });
    mat.name = 'masques';
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = clock.uT;
      sh.uniforms.uCalm = clock.uCalm;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', HEAD)
        .replace('#include <color_vertex>', '#include <color_vertex>\nif ( aPart.x > 0.5 ) vColor.rgb = color * ( aPart.x < 1.5 ? iCloth : iTrim );')
        .replace('#include <beginnormal_vertex>', TURN)
        .replace('#include <begin_vertex>', MOVE);
    };
    mat.customProgramCacheKey = () => 'ek-masques';
    this.mat = mat;
  }

  /** Lots d'un quartier, un par silhouette présente. */
  build(name: string, list: readonly Masque[], shadows = false): THREE.InstancedMesh[] {
    const out: THREE.InstancedMesh[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Color();
    for (const kind of COSTUMES) {
      // les couples d'abord et entiers, puis une foule mélangée : n'en dessiner que le début l'éclaircit partout pareil
      const own = list.filter((f) => f.costume === kind).map((f, i) => ({ f, k: (i * 0.618034) % 1 })).sort((a, b) => a.k - b.k).map(({ f }) => f);
      const n = own.length;
      if (!n) continue;
      let base = geometries.get(kind);
      if (!base) geometries.set(kind, (base = costumeGeometry(kind)));
      const g = new THREE.BufferGeometry();
      for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.getAttribute(k));
      g.userData.ranges = base.userData.ranges;
      const cloth = new Float32Array(n * 3);
      const trim = new Float32Array(n * 3);
      const anim = new Float32Array(n * 4);
      const mesh = new THREE.InstancedMesh(g, this.mat, n);
      own.forEach((f, i) => {
        const s = 1.02 + this.rand() * 0.16;
        m.compose(new THREE.Vector3(f.x, f.y, f.z), q.setFromAxisAngle(up, f.dance === 'valse' ? 0 : f.yaw), new THREE.Vector3(s, s, s));
        mesh.setMatrixAt(i, m);
        const [a, b] = CLOTHS[kind][Math.floor(this.rand() * CLOTHS[kind].length)];
        c.setHex(a).toArray(cloth, i * 3);
        c.setHex(b).toArray(trim, i * 3);
        anim.set([DANCE[f.dance], f.phase ?? this.rand(), f.range ?? 1.5, f.role ?? 1], i * 4);
      });
      g.setAttribute('iCloth', new THREE.InstancedBufferAttribute(cloth, 3));
      g.setAttribute('iTrim', new THREE.InstancedBufferAttribute(trim, 3));
      g.setAttribute('iAnim', new THREE.InstancedBufferAttribute(anim, 4));
      mesh.name = `${name}:${kind}`;
      mesh.castShadow = shadows;
      mesh.userData.bankAware = true;
      mesh.computeBoundingSphere();
      mesh.boundingSphere!.radius += 3;
      lodByDistance(mesh, Math.ceil(n * MASQUE_LOW));
      out.push(mesh);
    }
    return out;
  }
}

// ---------------------------------------------------------------------------
// Masques géants
// ---------------------------------------------------------------------------

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _n = new THREE.Vector3();

/**
 * Masque géant dans le repère `m` : centre à l'origine, face +z, hauteur du visage ≈ 2 `s`. Relief franc et peu de
 * triangles (50 à 90). `tone`, `trim` : étoffe et parure.
 */
export function giantMask(k: PropKit, m: THREE.Matrix4, kind: Costume, s: number, tone: number, trim: number, back = false): void {
  const col = new THREE.Color();
  /** Triangle ou quadrilatère, tourné vers `to`. */
  const face = (hex: number, to: V3, ...p: V3[]): void => {
    col.setHex(hex);
    _n.set(...to).transformDirection(m);
    for (let i = 1; i + 1 < p.length; i++) k.batch.tri(_a.set(p[0][0] * s, p[0][1] * s, p[0][2] * s).applyMatrix4(m), _b.set(p[i][0] * s, p[i][1] * s, p[i][2] * s).applyMatrix4(m), _c.set(p[i + 1][0] * s, p[i + 1][1] * s, p[i + 1][2] * s).applyMatrix4(m), col, _n);
  };
  /** Visage bombé : colonnes symétriques [y, demi-largeur, avancée du milieu]. */
  const visage = (hex: number, rows: ReadonlyArray<readonly [number, number, number]>): void => {
    for (let i = 0; i + 1 < rows.length; i++) {
      const [y0, w0, z0] = rows[i];
      const [y1, w1, z1] = rows[i + 1];
      for (const g of [-1, 1]) {
        face(hex, [g * 0.25, 0, 1], [0, y0, z0], [g * w0 * 0.55, y0, z0 * 0.86], [g * w1 * 0.55, y1, z1 * 0.86], [0, y1, z1]);
        face(hex, [g, 0, 0.5], [g * w0 * 0.55, y0, z0 * 0.86], [g * w0, y0, 0], [g * w1, y1, 0], [g * w1 * 0.55, y1, z1 * 0.86]);
      }
    }
  };
  const eye = (g: number, y: number, z: number, hex: number, w: number, h: number): void => face(hex, [0, 0, 1], [g * 0.34 - w, y, z], [g * 0.34, y - h, z], [g * 0.34 + w, y + h * 0.35, z], [g * 0.34, y + h, z]);
  const rays = (n: number, r0: number, r1: number, z: number, colors: readonly number[], from = 0, to = Math.PI * 2, y = 0): void => {
    const d = (to - from) / n;
    for (let i = 0; i < n; i++) {
      const a = from + d * (i + 0.5);
      const P = (r: number, q: number): V3 => [Math.sin(q) * r, y + Math.cos(q) * r, z];
      for (const f of back ? [1, -1] : [1]) face(colors[i % colors.length], [0, 0, f], P(r0, a - d / 2), P((r0 + r1) / 2, a - d * 0.55), P(r1, a), P((r0 + r1) / 2, a + d * 0.55), P(r0, a + d / 2));
    }
  };
  if (back) face(0x7a5236, [0, 0, -1], [-0.7, -0.75, 0], [0.7, -0.75, 0], [0.72, 0.8, 0], [-0.72, 0.8, 0]);
  if (kind === 'bauta') {
    visage(WHITE, [[-1.05, 0.5, 0.95], [-0.1, 0.62, 0.42], [0.25, 0.7, 0.5], [0.85, 0.55, 0.3]]);
    face(WHITE, [0, -1, 0], [-0.5, -1.05, 0], [-0.27, -1.05, 0.82], [0.27, -1.05, 0.82], [0.5, -1.05, 0]);
    face(0xe6dcc6, [0, 0.3, 1], [-0.12, -0.12, 0.45], [0.12, -0.12, 0.45], [0.07, 0.38, 0.56]);
    for (const g of [-1, 1]) eye(g, 0.32, 0.52, INK, 0.2, 0.11);
    // tricorne galonné et plumet
    for (const g of [-1, 1]) {
      face(0x2a2834, [g * 0.2, 0, 1], [0, 0.68, 0.62], [g * 1.2, 0.95, 0.1], [g * 1.15, 1.25, 0.05], [0, 1.12, 0.66]);
      face(trim, [g * 0.2, 0.2, 1], [0, 1.1, 0.68], [g * 1.17, 1.22, 0.08], [g * 1.15, 1.34, 0.06], [0, 1.22, 0.68]);
      if (back) face(0x2a2834, [0, 0, -1], [0, 0.68, 0], [g * 1.2, 0.95, 0], [g * 1.15, 1.34, 0], [0, 1.22, 0]);
    }
    rays(3, 0, 1.15, 0.02, [tone, trim, tone], -0.25, 0.95, 1.1);
  } else if (kind === 'medecin') {
    visage(0xf6ecd2, [[-0.85, 0.35, 0.3], [-0.1, 0.62, 0.55], [0.45, 0.66, 0.5], [0.85, 0.5, 0.3]]);
    const P: ReadonlyArray<readonly [number, number, number]> = [[-0.05, 0.36, 0.5], [-0.25, 0.22, 1.25], [-0.75, 0.03, 1.95]];
    for (let i = 0; i < 2; i++) {
      const [y0, w0, z0] = P[i];
      const [y1, w1, z1] = P[i + 1];
      for (const g of [-1, 1]) face(i ? 0xe2cfa4 : 0xefe0bc, [g, 0.5, 0.2], [0, y0 + w0, z0], [0, y1 + w1, z1], [g * w1, y1 - w1, z1], [g * w0, y0 - w0, z0]);
      face(0xc8b48a, [0, -1, 0.3], [-w0, y0 - w0, z0], [w0, y0 - w0, z0], [w1, y1 - w1, z1], [-w1, y1 - w1, z1]);
    }
    for (const g of [-1, 1]) for (const [r, z, hex] of [[0.27, 0.56, trim], [0.18, 0.59, 0x2a1a1a]] as const) face(hex, [g * 0.2, 0.2, 1], ...Array.from({ length: 6 }, (_, i): V3 => [g * 0.4 + Math.sin((i * Math.PI) / 3) * r, 0.42 + Math.cos((i * Math.PI) / 3) * r, z]));
    face(0x2a2834, [0, 1, 0.8], [-1.25, 0.85, 0], [1.25, 0.85, 0], [0.7, 0.72, 0.85], [-0.7, 0.72, 0.85]);
    face(0x201e28, [0, -1, 0.6], [-1.25, 0.84, 0], [-0.7, 0.71, 0.85], [0.7, 0.71, 0.85], [1.25, 0.84, 0]);
    face(0x2a2834, [0, 0.2, 1], [-0.62, 0.8, 0.35], [0.62, 0.8, 0.35], [0.5, 1.45, 0.2], [-0.5, 1.45, 0.2]);
    face(tone, [0, 0.2, 1], [-0.63, 0.84, 0.37], [0.63, 0.84, 0.37], [0.6, 1.02, 0.34], [-0.6, 1.02, 0.34]);
    if (back) face(0x2a2834, [0, 0, -1], [-1.25, 0.8, 0], [1.25, 0.8, 0], [0.5, 1.45, 0], [-0.5, 1.45, 0]);
  } else if (kind === 'dame') {
    rays(9, 0.4, 1.75, -0.02, [tone, trim, 0xffffff], -1.45, 1.45, 0.1);
    visage(WHITE, [[-0.95, 0.25, 0.3], [-0.45, 0.55, 0.42], [0.1, 0.68, 0.5], [0.8, 0.55, 0.3]]);
    for (const g of [-1, 1]) {
      face(trim, [g * 0.3, 0, 1], [0, 0.02, 0.6], [g * 0.5, -0.08, 0.5], [g * 0.95, 0.62, 0.1], [g * 0.5, 0.55, 0.48], [0, 0.42, 0.58]);
      eye(g, 0.24, 0.6, INK, 0.21, 0.12);
      face(0xf29bb4, [g * 0.3, 0, 1], [g * 0.34, -0.42, 0.42], [g * 0.5, -0.3, 0.36], [g * 0.34, -0.18, 0.46]);
    }
    face(0xd0263a, [0, 0, 1], [-0.2, -0.55, 0.46], [0, -0.7, 0.47], [0.2, -0.55, 0.46], [0, -0.46, 0.5]);
    face(tone, [0, 0, 1], [-0.13, 0.62, 0.52], [0, 0.44, 0.6], [0.13, 0.62, 0.52], [0, 0.84, 0.44]);
  } else if (kind === 'soleil') {
    rays(14, 0.6, 1.6, 0, [trim, tone]);
    visage(0xffdf94, [[-0.85, 0.3, 0.32], [-0.35, 0.72, 0.5], [0.3, 0.74, 0.5], [0.85, 0.4, 0.3]]);
    for (const g of [-1, 1]) {
      eye(g, 0.18, 0.55, INK, 0.2, 0.12);
      face(0xf09a4a, [g * 0.3, 0, 1], [g * 0.3, -0.35, 0.5], [g * 0.52, -0.22, 0.42], [g * 0.36, -0.08, 0.52]);
    }
    face(0xc8302c, [0, 0, 1], [-0.28, -0.38, 0.53], [0, -0.56, 0.53], [0.28, -0.38, 0.53], [0, -0.44, 0.56]);
    face(0xf2c56a, [0, 0.3, 1], [-0.1, -0.2, 0.55], [0.1, -0.2, 0.55], [0, 0.3, 0.64]);
  } else {
    for (const g of [-1, 0, 1]) {
      const hex = g < 0 ? tone : g ? trim : 0xfff0c8;
      const [X, Y] = g ? [g * 1.35, 0.75] : [0, 1.95];
      face(hex, [0, 0.2, 1], [g * 0.35 - 0.32, 0.6, 0.35], [g * 0.35 + 0.32, 0.6, 0.35], [g * 0.95 + (g ? 0.12 : 0.18), g ? 1.4 : 1.3, 0.2], [g * 0.8 - (g ? 0.12 : 0.18), g ? 1.32 : 1.3, 0.2]);
      face(hex, [0, 0.2, 1], [g * 0.8 - (g ? 0.12 : 0.18), g ? 1.32 : 1.3, 0.2], [g * 0.95 + (g ? 0.12 : 0.18), g ? 1.4 : 1.3, 0.2], [X, Y, 0.1]);
      if (back) face(hex, [0, 0, -1], [g * 0.35 - 0.32, 0.6, 0], [g * 0.35 + 0.32, 0.6, 0], [g * 0.95 + 0.15, 1.36, 0], [X, Y, 0], [g * 0.8 - 0.15, 1.32, 0]);
      face(0xffc83a, [0, 0, 1], [X - 0.17, Y, 0.16], [X, Y - 0.17, 0.16], [X + 0.17, Y, 0.16], [X, Y + 0.17, 0.16]);
    }
    visage(WHITE, [[-0.95, 0.25, 0.35], [-0.4, 0.6, 0.45], [0.2, 0.68, 0.5], [0.8, 0.55, 0.36]]);
    for (const g of [-1, 1]) {
      face(g > 0 ? trim : tone, [0, 0, 1], [g * 0.34, -0.25, 0.5], [g * 0.52, 0.2, 0.46], [g * 0.34, 0.66, 0.46], [g * 0.16, 0.2, 0.54]);
      eye(g, 0.2, 0.57, INK, 0.13, 0.13);
    }
    face(0xd0263a, [0, 0, 1], [-0.36, -0.36, 0.46], [0, -0.64, 0.5], [0.36, -0.36, 0.46], [0, -0.48, 0.53]);
  }
}
