/**
 * Caventou : maçonnerie. Tout le bâti fixe tient dans un seul maillage à couleurs de sommets ; un matériau dérivé du toon
 * y multiplie un des quatre motifs (brique, tuile, meulière, bitume et feuillage) rangés dans les canaux d'une texture
 * générée en mémoire ; les pavés en chevrons des trottoirs ont la leur. Aucun fichier, un appel de dessin.
 */
import * as THREE from 'three';
import { runSteps, type Steps } from '../../../core/steps';
import { createToonMaterial } from '../../TrackBuilder';

export type Skin = 'none' | 'brick' | 'tile' | 'rubble' | 'rough' | 'chevron';
const CHANNEL: Record<Exclude<Skin, 'none' | 'chevron'>, number> = { brick: 0, tile: 1, rubble: 2, rough: 3 };
/** Côté du motif (m). */
const TILE = 2.4;
const SIZE = 256;
const UP = new THREE.Vector3(0, 1, 0);

export const PAL = {
  bricks: [0x8c4b3d, 0x7a4135, 0x9c5746, 0x6c3e35, 0x95513f, 0x84483b, 0x8e3b31],
  painted: [0xcf8272, 0xd9a093, 0xddd2c0],
  orange: 0xb5674c,
  pink: 0xc08d80,
  cream: 0xeadfc9,
  stone: 0xcfc4ae,
  white: 0xf3f2ee,
  shutter: 0xd6d9d8,
  grey: 0x9a9da0,
  darkGrey: 0x5c6166,
  glass: 0x6f7f8c,
  curtain: 0xd8dde0,
  tileRed: 0xa8512f,
  tileBrown: 0x6b4238,
  slate: 0x4c525c,
  turquoise: 0x4fa8a0,
  glazedPale: 0xc4dcd6,
  brownBrick: 0x74503f,
  darkRed: 0x764539,
  zinc: 0x87938f,
  frameGrey: 0xaeb4b6,
  chevron: 0xa8705f,
  ivy: 0x4a7332,
  wood: 0xb3742f,
  blueWood: 0x3d5f97,
  gate: 0x6d7b84,
  black: 0x2a2c30,
  green: 0x6db885,
  blue: 0x3f86ab,
  terracotta: 0xc9775a,
  yellow: 0xf0b428,
  asphalt: 0x62656a,
  sidewalk: 0x77787a,
  redWalk: 0x92574e,
  kerb: 0xb9b2a5,
  paint: 0xe9e8e2,
  bikeGreen: 0x3f9d6d,
  grass: 0x7a9a4e,
  soil: 0x6f5a48,
} as const;

function hash(a: number, b: number): number {
  const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

let tex: THREE.DataTexture | null = null;
/** Motifs (R brique, G tuile, B meulière, A bitume ou feuillage), neutres à 128. */
function skinTexture(): THREE.DataTexture {
  return tex ?? runSteps(skinSteps());
}

/** Peinture des motifs, par bandes : 0,1 s d'un bloc sur un téléphone lent, sinon au premier shader compilé. */
function* skinSteps(): Steps<THREE.DataTexture> {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const stones: [number, number, number][] = [];
  for (let j = 0; j < 9; j++) for (let i = 0; i < 7; i++) stones.push([((i + hash(i, j) * 0.8) / 7) * SIZE, ((j + hash(j + 9, i) * 0.8) / 9) * SIZE, hash(i * 3 + 1, j * 5)]);
  const wrap = (d: number): number => Math.min(Math.abs(d), SIZE - Math.abs(d));
  const put = (o: number, v: number): void => {
    data[o] = Math.max(0, Math.min(255, v));
  };
  for (let y = 0; y < SIZE; y++) {
    if (y % 24 === 23) yield;
    for (let x = 0; x < SIZE; x++) {
      const o = (y * SIZE + x) * 4;
      const n = hash(x, y) - 0.5;
      // brique : 10 par rang, 24 rangs (24 × 10 cm), joints clairs, quelques briques brûlées
      const r = Math.floor((y * 24) / SIZE);
      const xx = (x + (r % 2) * 12.8) % SIZE;
      const c = Math.floor((xx * 10) / SIZE);
      const joint = (y * 24) / SIZE - r < 0.16 || (xx * 10) / SIZE - c < 0.07;
      const tone = hash(c + 3, r * 7);
      put(o, joint ? 172 + n * 20 : 124 + (tone - 0.5) * 46 - (tone < 0.08 ? 34 : 0) + n * 14);
      // tuile : 10 par rang, 8 rangs, ombre sous chaque rang et entre les ondes
      const fy = ((y * 8) / SIZE) % 1;
      const fx = ((x * 10) / SIZE) % 1;
      put(o + 1, (fy < 0.14 ? 74 : 116 + 34 * Math.sin(Math.PI * fx)) + (hash(Math.floor((x * 10) / SIZE), Math.floor((y * 8) / SIZE) + 40) - 0.5) * 30);
      // meulière : pavage irrégulier
      let a = 1e9;
      let b = 1e9;
      let t = 0;
      for (const [sx, sy, st] of stones) {
        const d = Math.hypot(wrap(sx - x), wrap(sy - y) * 1.35);
        if (d < a) {
          b = a;
          a = d;
          t = st;
        } else if (d < b) b = d;
      }
      put(o + 2, b - a < 2.6 ? 82 : 92 + t * 84 + n * 26);
      const g = hash(x * 3 + 1, y * 7 + 2);
      put(o + 3, 128 + n * 46 + (g > 0.97 ? 44 : g < 0.03 ? -40 : 0));
    }
  }
  if (tex) return tex; // peinte entre-temps par une autre construction
  tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

let paving: THREE.DataTexture | null = null;
/** Pavés de brique 30 × 15 cm posés en chevrons, joints sombres (4 périodes de 60 cm par côté). */
function chevronTexture(): THREE.DataTexture {
  if (paving) return paving;
  const data = new Uint8Array(SIZE * SIZE * 4);
  const U = SIZE / 16;
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const [i, j] = [Math.floor(x / U), Math.floor(y / U)];
      const [fx, fy] = [x - i * U, y - j * U];
      // k = 0, 1 : moitiés gauche et droite d'un pavé couché ; k = 3, 2 : bas et haut d'un pavé debout
      const k = (((i - j) % 4) + 4) % 4;
      const lying = k < 2;
      const joint = lying ? fy < 2 || (k === 0 && fx < 2) : fx < 2 || (k === 3 && fy < 2);
      const tone = lying ? hash((i - k + 16) % 16, j) : hash(i + 31, (j - (k === 2 ? 1 : 0) + 16) % 16);
      const v = joint ? 82 : 126 + (tone - 0.5) * 44 + (hash(x + 5, y) - 0.5) * 16;
      data.fill(Math.round(v), (y * SIZE + x) * 4, (y * SIZE + x) * 4 + 4);
    }
  paving = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  paving.wrapS = paving.wrapT = THREE.RepeatWrapping;
  paving.magFilter = THREE.LinearFilter;
  paving.minFilter = THREE.LinearMipmapLinearFilter;
  paving.generateMipmaps = true;
  paving.anisotropy = 4;
  paving.needsUpdate = true;
  return paving;
}

/** Toon à couleurs de sommets, modulé par le motif du sommet (`aSkin`, 4 poids ; deux poids pleins = chevrons). */
export function createMasonryMaterial(): THREE.MeshToonMaterial {
  const mat = createToonMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSkin = { value: skinTexture() };
    sh.uniforms.uPaving = { value: chevronTexture() };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aSuv;\nattribute vec4 aSkin;\nvarying vec2 vSuv;\nvarying vec4 vSkin;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvSuv = aSuv * ${UV_RANGE.toFixed(1)};\nvSkin = aSkin;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uSkin;\nuniform sampler2D uPaving;\nvarying vec2 vSuv;\nvarying vec4 vSkin;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat skinSum = dot( vSkin, vec4( 1.0 ) );\ndiffuseColor.rgb *= 2.0 * mix( dot( texture2D( uSkin, vSuv ), vSkin ) + ( 1.0 - skinSum ) * 0.5, texture2D( uPaving, vSuv ).r, step( 1.5, skinSum ) );');
  };
  mat.customProgramCacheKey = () => 'ek-caventou-masonry';
  mat.name = 'caventouMasonry';
  return mat;
}

const _c = new THREE.Color();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const _n = new THREE.Vector3();

/** Accumulateur de triangles : position, normale, couleur, motif. */
/** Repères de motif sur deux octets : au plus ± `UV_RANGE` répétitions par face. */
const UV_RANGE = 64;

export class Mass {
  readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly uv: number[] = [];
  private readonly skin: number[] = [];
  /** Plages de sommets visibles de loin, même en petits triangles (grue, barre). */
  private readonly kept: [from: number, to: number][] = [];

  /** Pose des formes à garder de loin. */
  keep(build: () => void): void {
    const from = this.pos.length / 3;
    build();
    this.kept.push([from, this.pos.length / 3]);
  }

  /** Polygone convexe plan, tourné vers `facing`. */
  poly(pts: readonly THREE.Vector3[], color: number, facing: THREE.Vector3, skin: Skin = 'none'): void {
    _n.set(0, 0, 0);
    for (let i = 1; i + 1 < pts.length; i++) _n.add(_e1.subVectors(pts[i], pts[0]).cross(_e2.subVectors(pts[i + 1], pts[0])));
    if (_n.lengthSq() < 1e-12) return;
    _n.normalize();
    const flip = _n.dot(facing) < 0;
    if (flip) _n.negate();
    _c.set(color);
    // repère du motif : horizontale de la face et « vers le haut » de la face ; plan XZ pour les sols
    const flat = Math.abs(_n.y) > 0.95;
    const hx = flat ? 1 : -_n.z / Math.hypot(_n.x, _n.z);
    const hz = flat ? 0 : _n.x / Math.hypot(_n.x, _n.z);
    const kv = flat ? 1 : 1 / Math.sqrt(Math.max(0.05, 1 - _n.y * _n.y));
    // la face commence dans la première répétition du motif : l'image est la même, les nombres restent petits
    let [u0, v0] = [Infinity, Infinity];
    for (const p of pts) {
      u0 = Math.min(u0, p.x * hx + p.z * hz);
      v0 = Math.min(v0, (flat ? p.z : p.y) * kv);
    }
    [u0, v0] = [Math.floor(u0 / TILE), Math.floor(v0 / TILE)];
    for (let i = 1; i + 1 < pts.length; i++)
      for (const p of flip ? [pts[0], pts[i + 1], pts[i]] : [pts[0], pts[i], pts[i + 1]]) {
        this.pos.push(p.x, p.y, p.z);
        this.nor.push(_n.x, _n.y, _n.z);
        this.col.push(_c.r, _c.g, _c.b);
        this.uv.push((p.x * hx + p.z * hz) / TILE - u0, ((flat ? p.z : p.y) * kv) / TILE - v0);
        for (let k = 0; k < 4; k++) this.skin.push(skin === 'chevron' ? (k < 2 ? 255 : 0) : skin !== 'none' && CHANNEL[skin] === k ? 255 : 0);
      }
  }

  /** Géométrie Three posée telle quelle (normales gardées). */
  add(geo: THREE.BufferGeometry, m: THREE.Matrix4, color: number): void {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    _c.set(color);
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.col.push(_c.r, _c.g, _c.b);
      this.uv.push(0, 0);
      this.skin.push(0, 0, 0, 0);
    }
    g.dispose();
  }

  /** Géométrie à couleurs de sommets, répétée : un objet peu nombreux coûte moins ici qu'un appel de dessin. */
  addColored(g: THREE.BufferGeometry, m: THREE.Matrix4): void {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const c = g.getAttribute('color');
    for (let i = 0; i < p.count; i++) {
      _e1.fromBufferAttribute(p, i).applyMatrix4(m);
      _n.fromBufferAttribute(n, i).transformDirection(m);
      this.pos.push(_e1.x, _e1.y, _e1.z);
      this.nor.push(_n.x, _n.y, _n.z);
      this.col.push(c.getX(i), c.getY(i), c.getZ(i));
      this.uv.push(0, 0);
      this.skin.push(0, 0, 0, 0);
    }
  }

  /** Tube entre deux points (`k` pans). */
  tube(a: THREE.Vector3, b: THREE.Vector3, r: number, color: number, k = 6, r2 = r): void {
    const d = new THREE.Vector3().subVectors(b, a);
    const len = d.length();
    if (len < 1e-4) return;
    const g = new THREE.CylinderGeometry(r2, r, len, k, 1, true);
    const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
    m.setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    this.add(g, m, color);
  }

  get triangles(): number {
    return this.pos.length / 9;
  }

  /** Deux géométries : grands triangles, puis détails de moins de `area` m². */
  *buildBySize(area: number): Steps<[THREE.BufferGeometry, THREE.BufferGeometry]> {
    if (!tex) yield* skinSteps();
    yield;
    chevronTexture();
    yield;
    const parts = [new Mass(), new Mass()] as const;
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let v = 0; v * 3 < this.pos.length; v += 3) {
      if (v % 12288 === 12285) yield;
      const at = v * 3;
      a.fromArray(this.pos, at);
      b.fromArray(this.pos, at + 3).sub(a);
      c.fromArray(this.pos, at + 6).sub(a);
      const to = parts[b.cross(c).length() / 2 < area && !this.kept.some(([from, end]) => v >= from && v < end) ? 1 : 0];
      for (let i = at; i < at + 9; i++) {
        to.pos.push(this.pos[i]);
        to.nor.push(this.nor[i]);
        to.col.push(this.col[i]);
      }
      for (let i = v * 2; i < v * 2 + 6; i++) to.uv.push(this.uv[i]);
      for (let i = v * 4; i < v * 4 + 12; i++) to.skin.push(this.skin[i]);
    }
    const large = yield* parts[0].buildSteps();
    return [large, yield* parts[1].buildSteps()];
  }

  /** `keep`, par étapes. */
  *keepSteps(build: Steps<void>): Steps<void> {
    const from = this.pos.length / 3;
    yield* build;
    this.kept.push([from, this.pos.length / 3]);
  }

  build(): THREE.BufferGeometry {
    return runSteps(this.buildSteps());
  }

  *buildSteps(): Steps<THREE.BufferGeometry> {
    yield;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    yield;
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    yield;
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    yield;
    const uv = new Int16Array(this.uv.length);
    for (let i = 0; i < uv.length; i++) {
      if (i % 65536 === 65535) yield;
      uv[i] = Math.round(Math.max(-1, Math.min(1, this.uv[i] / UV_RANGE)) * 32767);
    }
    g.setAttribute('aSuv', new THREE.BufferAttribute(uv, 2, true));
    yield;
    g.setAttribute('aSkin', new THREE.BufferAttribute(new Uint8Array(this.skin), 4, true));
    yield;
    g.computeBoundingSphere();
    return g;
  }
}

/** Repère d'une façade : u le long du mur, y vers le haut, w vers la rue. */
export class Face {
  readonly n: THREE.Vector3;
  readonly t: THREE.Vector3;
  constructor(
    readonly mass: Mass,
    readonly o: THREE.Vector3,
    t: THREE.Vector3,
    n: THREE.Vector3,
  ) {
    this.t = t.clone().setY(0).normalize();
    this.n = n.clone().setY(0).normalize();
  }

  /** Façade posée sur le segment a → b, tournée du côté de `toward`. */
  static on(mass: Mass, a: readonly [number, number], b: readonly [number, number], toward: readonly [number, number], y = 0): Face {
    const t = new THREE.Vector3(b[0] - a[0], 0, b[1] - a[1]).normalize();
    const n = new THREE.Vector3(-t.z, 0, t.x);
    if ((toward[0] - a[0]) * n.x + (toward[1] - a[1]) * n.z < 0) n.negate();
    return new Face(mass, new THREE.Vector3(a[0], y, a[1]), t, n);
  }

  p(u: number, y: number, w = 0): THREE.Vector3 {
    return new THREE.Vector3(this.o.x + this.t.x * u + this.n.x * w, this.o.y + y, this.o.z + this.t.z * u + this.n.z * w);
  }

  /** Même façade décalée. */
  at(u: number, w = 0, y = 0): Face {
    return new Face(this.mass, this.p(u, y, w), this.t, this.n);
  }

  /** Façade perpendiculaire : au bout `u`, tournée vers le côté `dir` (± t). */
  side(u: number, dir: 1 | -1): Face {
    return new Face(this.mass, this.p(u, 0, 0), this.n.clone().negate(), this.t.clone().multiplyScalar(dir));
  }

  rect(u0: number, u1: number, y0: number, y1: number, w: number, color: number, skin: Skin = 'none'): void {
    this.mass.poly([this.p(u0, y0, w), this.p(u1, y0, w), this.p(u1, y1, w), this.p(u0, y1, w)], color, this.n, skin);
  }

  /** Bloc saillant : face, dessus, dessous et côtés (`w0` = 0 : posé contre le mur). */
  block(u0: number, u1: number, y0: number, y1: number, w0: number, w1: number, color: number, skin: Skin = 'none', back = false): void {
    const m = this.mass;
    this.rect(u0, u1, y0, y1, w1, color, skin);
    // petites saillies (appuis, bandeaux, gouttières) : ni le dessus loin au-dessus des yeux, ni le dessous près du sol
    const thin = w0 === 0 && w1 <= 0.4 && !back;
    if (!thin || this.o.y + y1 < 4) m.poly([this.p(u0, y1, w0), this.p(u1, y1, w0), this.p(u1, y1, w1), this.p(u0, y1, w1)], color, UP);
    if (this.o.y + y0 > (thin ? 1.6 : 0.6)) m.poly([this.p(u0, y0, w0), this.p(u1, y0, w0), this.p(u1, y0, w1), this.p(u0, y0, w1)], color, DOWN);
    const back1 = this.t.clone().negate();
    m.poly([this.p(u0, y0, w0), this.p(u0, y0, w1), this.p(u0, y1, w1), this.p(u0, y1, w0)], color, back1, skin);
    m.poly([this.p(u1, y0, w0), this.p(u1, y0, w1), this.p(u1, y1, w1), this.p(u1, y1, w0)], color, this.t, skin);
    if (back) m.poly([this.p(u0, y0, w0), this.p(u1, y0, w0), this.p(u1, y1, w0), this.p(u0, y1, w0)], color, this.n.clone().negate(), skin);
  }

  /** Barreau plat, vu des deux côtés. */
  bar(u: number, h: number, color: number, y0 = 0, w = 0.045): void {
    const pts = [this.p(u, y0), this.p(u + w, y0), this.p(u + w, h), this.p(u, h)];
    this.mass.poly(pts, color, this.n);
    this.mass.poly(pts, color, this.n.clone().negate());
  }

  /** Polygone de façade, points (u, y). */
  shape(pts: readonly (readonly [number, number])[], w: number, color: number, skin: Skin = 'none'): void {
    this.mass.poly(pts.map(([u, y]) => this.p(u, y, w)), color, this.n, skin);
  }
}

const DOWN = new THREE.Vector3(0, -1, 0);
export { UP, DOWN };

export interface Opening {
  /** Flèche de l'arc du linteau (m) ; 0 = linteau droit. */
  rise?: number;
  /** Couleurs alternées des claveaux. */
  trim?: readonly [number, number];
  frame?: number;
  glass?: number;
  /** Part fermée par le volet roulant (0 à 1). */
  shutter?: number;
  /** Nombre de vantaux. */
  panes?: number;
  sill?: number | null;
  /** Lames visibles sur le volet roulant. */
  slats?: boolean;
  /** Montants latéraux clairs (encadrement complet). */
  jambs?: boolean;
}

/** Contour d'une ouverture en arc surbaissé, de bas en haut, sens direct ; `g` = débord. */
function outline(u: number, y: number, w: number, h: number, rise: number, g: number): [number, number][] {
  const out: [number, number][] = [[u - g, y], [u + w + g, y]];
  const k = rise > 0 ? 6 : 1;
  for (let i = 0; i <= k; i++) {
    const f = i / k;
    out.push([u + w + g - (w + 2 * g) * f, y + h + g + rise * Math.sin(Math.PI * f)]);
  }
  return out;
}

/** Fenêtre plate en façade : claveaux, dormant, vitres, volet roulant, appui. */
export function windowAt(f: Face, u: number, y: number, w: number, h: number, o: Opening = {}): void {
  const rise = o.rise ?? 0;
  const [ta, tb] = o.trim ?? [PAL.cream, PAL.cream];
  const frame = o.frame ?? PAL.white;
  const panes = o.panes ?? (w > 1.2 ? 2 : 1);
  if (o.trim) {
    if (rise > 0) {
      const k = 6;
      const at = (i: number, g: number): [number, number] => [u - g + (w + 2 * g) * (i / k), y + h + (g > 0 ? 0.32 : 0) + rise * Math.sin((Math.PI * i) / k)];
      for (let i = 0; i < k; i++) f.shape([at(i, 0), at(i + 1, 0), at(i + 1, 0.2), at(i, 0.2)], 0.05, i % 2 ? tb : ta);
    } else f.rect(u - 0.2, u + w + 0.2, y + h, y + h + 0.26, 0.05, ta);
  }
  if (o.jambs) for (const a of [u - 0.2, u + w]) f.rect(a, a + 0.2, y, y + h, 0.045, ta);
  f.shape(outline(u, y, w, h, rise, 0), 0.03, frame);
  const top = 0.08;
  const sh = o.shutter ?? 0;
  const yb = y + 0.08;
  const yt = y + h - top + (rise > 0 ? rise * 0.25 : 0);
  const cut = yb + (yt - yb) * (1 - sh);
  const pw = (w - 0.08 * (panes + 1)) / panes;
  if (sh < 0.98)
    for (let i = 0; i < panes; i++) {
      const a = u + 0.08 + i * (pw + 0.08);
      f.rect(a, a + pw, yb, cut, 0.05, o.glass ?? PAL.glass);
      if (sh === 0 && h > 1.3) f.rect(a, a + pw, y + h * 0.74, y + h * 0.74 + 0.07, 0.06, frame);
    }
  if (sh > 0) {
    f.rect(u + 0.04, u + w - 0.04, cut, yt, 0.065, PAL.shutter);
    if (o.slats) for (let k = 1; k < 6; k++) f.rect(u + 0.04, u + w - 0.04, cut + ((yt - cut) * k) / 6, cut + ((yt - cut) * k) / 6 + 0.025, 0.07, PAL.grey);
  }
  if (o.sill !== null) {
    // appui : devant et dessus seulement
    const c = o.sill ?? PAL.cream;
    f.rect(u - 0.12, u + w + 0.12, y - 0.12, y, 0.16, c);
    f.mass.poly([f.p(u - 0.12, y, 0), f.p(u + w + 0.12, y, 0), f.p(u + w + 0.12, y, 0.16), f.p(u - 0.12, y, 0.16)], c, UP);
  }
}

/** Porte étroite avec imposte ; `oval` : hublot. */
export function doorAt(f: Face, u: number, w: number, h: number, color: number, o: Opening & { oval?: boolean } = {}): void {
  const rise = o.rise ?? 0;
  windowAt(f, u, 0.18, w, h, { ...o, panes: 1, sill: null, shutter: 0, glass: PAL.slate });
  f.rect(u + 0.07, u + w - 0.07, 0.18, h * 0.78, 0.06, color);
  f.rect(u + w * 0.24, u + w * 0.76, 0.45, h * 0.32, 0.07, new THREE.Color(color).multiplyScalar(0.8).getHex());
  if (o.oval) {
    const pts: [number, number][] = [];
    for (let i = 0; i < 8; i++) pts.push([u + w / 2 + 0.26 * w * Math.cos((i * Math.PI) / 4), h * 0.6 + 0.2 * Math.sin((i * Math.PI) / 4)]);
    f.shape(pts, 0.075, PAL.slate);
  } else f.rect(u + w * 0.24, u + w * 0.76, h * 0.42, h * 0.7, 0.07, new THREE.Color(color).multiplyScalar(0.8).getHex());
  f.block(u - 0.1, u + w + 0.1, 0, 0.18, 0, 0.3, PAL.stone);
  void rise;
}

/** Touffe de lierre sur un mur, de `y0` à `y1`, évasée vers le haut. */
export function ivyAt(f: Face, u: number, w: number, y1: number, seed: number, w0 = 0.02): void {
  const k = 5;
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let i = 0; i <= k; i++) {
    const g = i / k;
    const half = (w / 2) * (0.72 + 0.4 * Math.sin(g * 2.6 + seed) * 0.6 + 0.25 * g);
    left.push([u - half * (0.85 + 0.3 * hash(seed, i)), y1 * g]);
    right.push([u + half * (0.85 + 0.3 * hash(i, seed + 4)), y1 * g]);
  }
  for (let i = 0; i < k; i++) {
    const mid = (left[i][0] + right[i][0]) / 2;
    const mid2 = (left[i + 1][0] + right[i + 1][0]) / 2;
    const c = i % 2 ? PAL.ivy : 0x3d6229;
    const bulge = w0 + 0.22;
    // deux pans, l'arête au milieu en relief
    f.mass.poly([f.p(left[i][0], left[i][1], w0), f.p(mid, left[i][1], bulge), f.p(mid2, left[i + 1][1], bulge), f.p(left[i + 1][0], left[i + 1][1], w0)], c, f.n, 'rough');
    f.mass.poly([f.p(mid, left[i][1], bulge), f.p(right[i][0], right[i][1], w0), f.p(right[i + 1][0], right[i + 1][1], w0), f.p(mid2, left[i + 1][1], bulge)], i % 2 ? 0x55803a : PAL.ivy, f.n, 'rough');
  }
}
