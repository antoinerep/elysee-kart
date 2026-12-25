/**
 * Bruxelles, « Tapis de fleurs » — le tapis et la matière « fleurs ».
 *
 * Le motif (grande marguerite rayonnante, abeille jardinière, bordure à pois) est dessiné pour le jeu : il ne reprend
 * aucun tapis réel. Un quart seulement est peint, les trois autres sont ses reflets : 512 × 512 px pour 60 × 84 m. Les
 * corolles sont ajoutées par le fragment shader, et s'effacent au loin : aucune géométrie par fleur.
 */
import * as THREE from 'three';
import { createToonMaterial, type BuiltTrack } from '../../TrackBuilder';
import { PropKit } from '../londres/kit';

/** Emprise (m) : bandes de part et d'autre de la chaussée, inclinées vers les karts pour se lire depuis la route. */
export const CARPET = {
  z0: -50,
  z1: 34,
  /** Bord côté piste, bord côté façades. */
  x0: 14.2,
  x1: 30,
  y0: 0.95,
  y1: 4.25,
} as const;
const CZ = (CARPET.z0 + CARPET.z1) / 2;
const HALF = (CARPET.z1 - CARPET.z0) / 2;
/** Opacité du motif sur la chaussée : les pavés, les karts et les objets restent lisibles. */
export const ROAD_ALPHA = 0.7;
/** Damier de départ laissé nu (m). */
const START = [-4, 0.4] as const;

/** Hauteur du tapis à la distance |x| de l'axe. */
export const carpetY = (x: number): number => CARPET.y0 + ((Math.abs(x) - CARPET.x0) / (CARPET.x1 - CARPET.x0)) * (CARPET.y1 - CARPET.y0);

export const BLOOM = { pink: 0xff6fae, fuchsia: 0xe0338f, red: 0xe8382f, orange: 0xff8a1f, yellow: 0xffcb2e, white: 0xfff6ea, violet: 0x7d4cc4, sky: 0x6fb8f2 } as const;
export const BLOOMS = Object.values(BLOOM);
export const LEAF = 0x4f9a3c;

// ---------------------------------------------------------------------------
// Matière « fleurs »
// ---------------------------------------------------------------------------

const VHEAD = /* glsl */ `
#include <common>
attribute vec3 aFleur; // place dans la trame de corolles, force
attribute vec2 aFlotte; // montgolfières : phase, amplitude (m) ; absent = 0
uniform float uT;
uniform float uCalm;
varying vec3 vFleur;
`;
const VBODY = /* glsl */ `
#include <begin_vertex>
vFleur = aFleur;
{
  float w = uT * 0.45 + aFlotte.x * 6.2831;
  transformed += aFlotte.y * uCalm * vec3( 0.8 * sin( w * 0.7 ), sin( w ), 0.8 * cos( w * 0.6 ) );
}
`;
const FHEAD = /* glsl */ `
#include <common>
varying vec3 vFleur;
`;
const FBODY = /* glsl */ `
#include <color_fragment>
{
  vec2 px = fwidth( vFleur.xy );
  float near = vFleur.z * ( 1.0 - smoothstep( 0.22, 0.6, max( px.x, px.y ) ) );
  vec2 id = floor( vFleur.xy );
  vec2 rnd = fract( sin( vec2( dot( id, vec2( 127.1, 311.7 ) ), dot( id, vec2( 269.5, 183.3 ) ) ) ) * 43758.5453 );
  vec2 q = fract( vFleur.xy ) - 0.5 + ( rnd - 0.5 ) * 0.24;
  float r = length( q );
  float rim = 0.38 + 0.07 * cos( 6.0 * atan( q.y, q.x ) + rnd.x * 6.2831 );
  float corolla = smoothstep( rim, rim - 0.1, r );
  vec3 tuft = diffuseColor.rgb * mix( 0.5, 1.02 + 0.2 * rnd.y, corolla );
  tuft = mix( tuft, vec3( 1.0, 0.78, 0.22 ), smoothstep( 0.13, 0.09, r ) * 0.75 );
  diffuseColor.rgb = mix( diffuseColor.rgb * 0.92, tuft, near );
}
`;

export interface FleursClock {
  uT: { value: number };
  uCalm: { value: number };
  uFree: { value: number };
}

export function flowerMaterial(clock: FleursClock, params: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  const mat = createToonMaterial({ vertexColors: true, ...params });
  mat.name = 'fleurs';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, clock);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VHEAD).replace('#include <begin_vertex>', VBODY);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', FHEAD).replace('#include <color_fragment>', FBODY);
  };
  mat.customProgramCacheKey = () => 'ek-bruxelles-fleurs';
  return mat;
}

/** Massifs fleuris : primitives ordinaires, plus la trame de corolles projetée sur l'axe dominant de chaque face. */
export class Bloom {
  readonly kit = new PropKit();
  private readonly marks: Array<{ a: number; b: number; size: number; phase: number; amp: number }> = [];

  /** Tout ce que `fn` ajoute se couvre de corolles de `size` m (0 : uni) ; `amp` : balancement (m). */
  add(size: number, fn: (k: PropKit) => void, phase = 0, amp = 0): void {
    const a = this.kit.batch.vertices;
    fn(this.kit);
    this.marks.push({ a, b: this.kit.batch.vertices, size, phase, amp });
  }

  build(): THREE.BufferGeometry {
    const g = this.kit.build();
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const f = new Float32Array(p.count * 3);
    const moving = this.marks.some((m) => m.amp > 0);
    const w = moving ? new Float32Array(p.count * 2) : null;
    for (const { a, b, size, phase, amp } of this.marks)
      for (let i = a; i < b; i += 3) {
        const [nx, ny, nz] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
        for (let j = i; j < i + 3; j++) {
          const [x, y, z] = [p.getX(j), p.getY(j), p.getZ(j)];
          if (size > 0) f.set([(nx > ny && nx > nz ? z : x) / size, (ny >= nx && ny >= nz ? z : y) / size, 1], j * 3);
          w?.set([phase, amp], j * 2);
        }
      }
    g.setAttribute('aFleur', new THREE.BufferAttribute(f, 3));
    if (w) g.setAttribute('aFlotte', new THREE.BufferAttribute(w, 2));
    return g;
  }
}

/** Boule de fleurs à godrons en spirale ; `shape(v)` : rayon relatif à la latitude v (0 en bas, 1 en haut). */
export function flowerBall(k: PropKit, x: number, y: number, z: number, r: number, colors: readonly number[], n = 16, m = 9, shape: (v: number) => number = () => 1, twist = 1): void {
  const c = colors.map((h) => new THREE.Color(h));
  const at = (i: number, j: number): THREE.Vector3 => {
    const v = j / m;
    const w = (i / n) * Math.PI * 2;
    const q = Math.sin(v * Math.PI) * shape(v);
    return new THREE.Vector3(x + Math.sin(w) * q * r, y - Math.cos(v * Math.PI) * r, z + Math.cos(w) * q * r);
  };
  const o = new THREE.Vector3(x, y, z);
  const out = new THREE.Vector3();
  for (let j = 0; j < m; j++)
    for (let i = 0; i < n; i++) {
      const p = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] as const;
      const hue = c[(((Math.floor((i + j * twist) / 2) % c.length) + c.length) % c.length)];
      out.addVectors(p[0], p[2]).multiplyScalar(0.5).sub(o);
      if (j > 0) k.batch.tri(p[0], p[1], p[2], hue, out);
      if (j < m - 1) k.batch.tri(p[0], p[2], p[3], hue, out);
    }
}

const OCTA = new THREE.OctahedronGeometry(1, 0);
const _m = new THREE.Matrix4();
/** Pompon de fleurs (8 triangles). */
export function pompon(k: PropKit, x: number, y: number, z: number, r: number, color: number, parent?: THREE.Matrix4): void {
  _m.makeScale(r, r, r).setPosition(x, y, z);
  if (parent) _m.premultiply(parent);
  k.batch.add(OCTA, _m, color);
}

/** Guirlande de pompons de a à b, creusée de `sag` m ; renvoie son point le plus bas. */
export function garland(b: Bloom, from: THREE.Vector3, to: THREE.Vector3, sag: number, r = 0.42): number {
  const n = Math.max(4, Math.round(from.distanceTo(to) / (r * 1.7)));
  let low = Infinity;
  b.add(0.3, (k) => {
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const y = from.y + (to.y - from.y) * f - sag * 4 * f * (1 - f);
      low = Math.min(low, y - r);
      pompon(k, from.x + (to.x - from.x) * f, y, from.z + (to.z - from.z) * f, i % 3 ? r : r * 1.35, i % 2 ? LEAF : BLOOMS[(i >> 1) % 6]);
    }
  });
  return low;
}

// ---------------------------------------------------------------------------
// Le tapis
// ---------------------------------------------------------------------------

/** Un quart du motif, en mètres depuis le centre : X vers les façades (0 à 30), Z le long de la place (0 à 42). */
function paintQuarter(g: CanvasRenderingContext2D, size: number): void {
  const X1 = CARPET.x1;
  g.setTransform(size / X1, 0, 0, size / HALF, 0, 0);
  const oval = (x: number, z: number, rx: number, rz: number, color: string, turn = 0): void => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, z, rx, rz, turn, 0, Math.PI * 2);
    g.fill();
  };
  const disc = (x: number, z: number, r: number, color: string): void => oval(x, z, r, r, color);
  g.fillStyle = '#fff3dc';
  g.fillRect(0, 0, X1, HALF);
  // semis de brins et de pâquerettes
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 12; j++) {
      const x = 1.8 + i * 3.4 + (j % 2) * 1.7;
      const z = 1.8 + j * 3.5;
      disc(x, z, 0.75, '#8ccf6a');
      disc(x, z, 0.42, (i + j) % 2 ? '#ff8ab8' : '#ffd24a');
    }
  // grande marguerite : seize pétales, cernés de vert
  const tone = ['#e8382f', '#ff9a24', '#e0338f', '#ffcb2e'];
  for (const [grow, dark] of [[0.55, true], [0, false]] as const)
    for (let i = -1; i <= 5; i++) {
      const a = (i * Math.PI) / 8;
      const L = i % 2 ? 24.4 : 26.6;
      g.save();
      g.rotate(a);
      oval(L / 2 + 3.6, 0, L / 2 - 3.6 + grow, 2.55 + grow, dark ? '#3f8f3a' : tone[(i + 4) % 4]);
      if (!dark) {
        oval(L / 2 + 4.4, 0, L / 2 - 6.2, 1.25, i % 2 ? '#fff6ea' : '#ffe27a');
        for (let q = 0; q < 3; q++) disc(12.5 + q * 3.4, 0, 0.5, '#7d4cc4');
      }
      g.restore();
    }
  for (const [r, c] of [[9.4, '#3f8f3a'], [8.8, '#7d4cc4'], [7, '#fff6ea'], [5.9, '#e0338f'], [3.9, '#ffcb2e'], [1.7, '#e8382f']] as const) disc(0, 0, r, c);
  for (let i = 0; i <= 6; i++) disc(Math.cos((i * Math.PI) / 12) * 7.9, Math.sin((i * Math.PI) / 12) * 7.9, 0.55, '#ffcb2e');
  // rosace de la chaussée, au bout du tapis
  for (let i = 0; i < 10; i++) disc(Math.cos((i * Math.PI) / 5) * 4, 33 + Math.sin((i * Math.PI) / 5) * 4, 1.7, i % 2 ? '#ff6fae' : '#7d4cc4');
  disc(0, 33, 3.6, '#ffcb2e');
  disc(0, 33, 1.7, '#ff7a1f');
  // l'abeille jardinière, dans son médaillon
  disc(20.4, 32, 8.1, '#3f8f3a');
  disc(20.4, 32, 7.5, '#6fb8f2');
  oval(18.6, 28, 2.1, 3.7, '#ffffff', 0.5);
  oval(22.4, 28, 2.1, 3.7, '#ffffff', -0.5);
  oval(20.4, 33.2, 5.3, 3.5, '#2b2230');
  oval(20.4, 33.2, 4.9, 3.1, '#ffcb2e');
  g.save();
  g.beginPath();
  g.ellipse(20.4, 33.2, 4.9, 3.1, 0, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = '#2b2230';
  for (const x of [19.4, 21.8, 24.1]) g.fillRect(x, 29, 1.15, 9);
  g.restore();
  disc(17.2, 32.6, 0.62, '#2b2230');
  disc(16.7, 34.2, 0.5, '#ff6fae');
  // bordure à pois
  const edge = (at: number, w: number, color: string): void => {
    g.fillStyle = color;
    g.fillRect(X1 - at - w, 0, w, HALF - at);
    g.fillRect(0, HALF - at - w, X1 - at, w);
  };
  edge(0, 0.5, '#3f8f3a');
  edge(0.5, 2, '#e0338f');
  edge(2.5, 0.5, '#fff6ea');
  for (let z = 1; z < HALF - 1.4; z += 2) disc(X1 - 1.5, z, 0.62, '#ffcb2e');
  for (let x = 1; x < X1 - 2; x += 2) disc(x, HALF - 1.5, 0.62, '#ffcb2e');
}

function carpetTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 512;
  const g = cv.getContext('2d');
  if (!g) return null;
  paintQuarter(g, 512);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Tapis : deux bandes inclinées, et le même motif à plat sur la chaussée (bordures et damier de départ dégagés). */
export function buildCarpet(track: BuiltTrack, clock: FleursClock): THREE.Mesh {
  const { spline } = track;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const fl: number[] = [];
  const v = new THREE.Vector3();
  const vertex = (x: number, z: number, y: number, tilt: number, alpha: number): void => {
    pos.push(x, y, z);
    v.set(tilt, 1, 0).normalize();
    nor.push(v.x, v.y, v.z);
    uv.push(Math.abs(x) / CARPET.x1, 1 - Math.abs(z - CZ) / HALF);
    col.push(1, 1, 1, alpha);
    fl.push(x / 0.46, z / 0.46, 1);
  };
  /** Dalle x0..x1 × z0..z1, vue de dessus. */
  const slab = (x0: number, x1: number, z0: number, z1: number, y: (x: number, z: number) => number, tilt: number, alpha: number): void => {
    for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]] as const) vertex(x, z, y(x, z), tilt, alpha);
  };
  const road = (dy: number) => (x: number, z: number): number => {
    const s = spline.project(v.set(x, 0, z)).t * spline.length;
    return spline.surfaceY(s, spline.lateralOf(x, z)) + dy;
  };
  const rise = -(CARPET.y1 - CARPET.y0) / (CARPET.x1 - CARPET.x0);
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-CARPET.x1, -CARPET.x0] : [CARPET.x0, CARPET.x1];
    for (const [z0, z1] of [[CARPET.z0, CZ], [CZ, CARPET.z1]]) slab(a, b, z0, z1, carpetY, rise * s, 1);
  }
  const cuts = new Set<number>([CARPET.z0, CZ, START[0], START[1], CARPET.z1]);
  for (let z = CARPET.z0 + 3; z < CARPET.z1 - 1; z += 3) cuts.add(z);
  const zs = [...cuts].sort((a, b) => a - b);
  for (let i = 0; i + 1 < zs.length; i++) {
    const [z0, z1] = [zs[i], zs[i + 1]];
    for (const s of [-1, 1]) {
      const [a, b] = s < 0 ? [-12.9, -9.05] : [9.05, 12.9];
      slab(a, b, z0, z1, road(0.02), 0, 1);
      if (z0 >= START[0] && z1 <= START[1]) continue;
      const [c, d] = s < 0 ? [-7.75, 0] : [0, 7.75];
      slab(c, d, z0, z1, road(0.034), 0, ROAD_ALPHA);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, a, k] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 4], ['aFleur', fl, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, k));
  const mat = flowerMaterial(clock, { map: carpetTexture(), transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'bruxelles:fleurs:tapis';
  mesh.receiveShadow = true;
  mesh.renderOrder = 6; // après la chaussée (5)
  mesh.userData.bankAware = true;
  return mesh;
}
