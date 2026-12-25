/**
 * Rome antique — personnages : tuniques, toges, légionnaires, sonneurs de trompette. Un `InstancedMesh` par lot, trois
 * niveaux de détail à la suite dans les mêmes tampons (`drawByDistance`), gestes calculés dans le vertex shader à partir
 * du temps de course. La figure regarde son +z, pieds à y = 0, 1,75 m.
 *
 * Gestes de foule : les deux bras en l'air, ou le pouce, poing contre la poitrine. Jamais un bras tendu.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';
import { drawByDistance, type ManifClock } from '../paris/manifFigures';

/** Gestes (valeur lue par le shader). */
export const ACT = { idle: 0, cheer: 1, ola: 2, walk: 3, talk: 4, thumb: 5, shield: 6, roof: 7, tuba: 8, read: 9 } as const;
export type Act = keyof typeof ACT;
export type Garb = 'tunique' | 'toge' | 'legion' | 'tuba';

export interface Roman {
  x: number;
  y: number;
  z: number;
  yaw: number;
  act: Act;
  /** 0 à 1 ; pour la ola, place autour du Colisée. */
  phase: number;
  cloth: number;
  trim: number;
  hair: number;
  skin: number;
  scale: number;
  /** Demi-course (m) de la marche. */
  range?: number;
}

const [SKIN, CLOTH, TRIM, HAIR, OWN] = [0, 1, 2, 3, 4];
const SHOULDER = 1.36;
const ARM = 0.62;
/** Point d'attache de la trompette, devant la bouche. */
const MOUTH = [0, 1.54, 0.2] as const;
/** Pièces articulées : pouce, bouclier, trompette. */
const [THUMB, SHIELD, TUBA] = [1, 2, 3];

type V3 = readonly [number, number, number];
type Ring = readonly [y: number, rx: number, rz: number, dz?: number];

function romanGeometry(garb: Garb): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const part: number[] = [];
  const c = new THREE.Color(1, 1, 1);
  let P: readonly [number, number, number, number] = [CLOTH, 0, 0, 0];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const quad = (p0: V3, p1: V3, p2: V3, p3: V3 | null): void => {
    a.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    b.set(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]);
    a.cross(b).normalize();
    for (const v of p3 ? [p0, p1, p2, p0, p2, p3] : [p0, p1, p2]) {
      pos.push(...v);
      nor.push(a.x, a.y, a.z);
      col.push(c.r, c.g, c.b);
      part.push(...P);
    }
  };
  const rings = (cx: number, n: number, rows: readonly Ring[], top: boolean): void => {
    const at = (k: number, r: Ring): V3 => {
      const q = Math.PI / n + (k * Math.PI * 2) / n;
      return [cx + Math.sin(q) * r[1], r[0], Math.cos(q) * r[2] + (r[3] ?? 0)];
    };
    for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < n; k++) quad(at(k, rows[i]), at(k + 1, rows[i]), at(k + 1, rows[i + 1]), at(k, rows[i + 1]));
    const r = rows[rows.length - 1];
    if (top) for (let k = 1; k + 1 < n; k++) quad(at(0, r), at(k, r), at(k + 1, r), null);
  };
  const own = (hex: number): void => {
    P = [OWN, 0, 0, 0];
    c.setHex(hex);
  };
  const tint = (channel: number, arm = 0, leg = 0): void => {
    P = [channel, arm, leg, 0];
    c.setRGB(1, 1, 1);
  };
  const plate = (x0: number, x1: number, y0: number, y1: number, z: number, back = false): void => {
    if (back) quad([x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z]);
    else quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]);
  };
  const ranges: Array<readonly [number, number]> = [];
  for (const level of [0, 1, 2]) {
    const start = pos.length / 3;
    const near = level === 0;
    const n = near ? 6 : 4;
    const long = garb === 'toge';
    // jambes nues et sandales
    if (!long || near) for (const s of [-1, 1]) {
      tint(SKIN, 0, s);
      rings(s * 0.11, near ? 4 : 3, [[0.05, 0.08, 0.09], [0.55, 0.11, 0.11]], false);
      if (!near) continue;
      P = [OWN, 0, s, 0];
      c.setHex(0x7a4a28);
      rings(s * 0.11, 4, [[0, 0.11, 0.2, 0.05], [0.09, 0.1, 0.17, 0.04]], true);
    }
    // tunique ou toge
    tint(CLOTH);
    rings(0, n, long ? [[0.08, 0.3, 0.25], [0.85, 0.27, 0.21], [1.2, 0.32, 0.22], [1.46, 0.2, 0.15]] : [[0.46, 0.31, 0.24], [0.95, 0.23, 0.17], [1.22, 0.29, 0.19], [1.46, 0.2, 0.14]], true);
    if (long && level < 2) {
      // drapé en travers, devant et derrière
      tint(TRIM);
      for (const z of [0.235, -0.235]) {
        const q: V3[] = [[-0.3, 0.55, z * 0.95], [-0.28, 0.85, z * 0.95], [0.22, 1.47, z * 0.72], [0.3, 1.2, z * 0.9]];
        if (z > 0) quad(q[0], q[3], q[2], q[1]);
        else quad(q[1], q[2], q[3], q[0]);
      }
      if (near) quad([0.12, 0.2, 0.27], [0.32, 0.2, 0.2], [0.32, 1.2, 0.2], [0.14, 1.2, 0.25]);
    } else if (garb === 'legion') {
      // cuirasse à lames, cape
      own(0xc7ced8);
      rings(0, n, [[0.84, 0.25, 0.2], [1.22, 0.32, 0.22], [1.47, 0.23, 0.17]], true);
      if (near) {
        c.setHex(0x8c95a3);
        for (const y of [0.98, 1.12, 1.26]) rings(0, 6, [[y, 0.29 + (y - 0.98) * 0.13, 0.225], [y + 0.035, 0.29 + (y - 0.98) * 0.13, 0.225]], false);
      }
    } else if (near) {
      own(0x6d4527);
      rings(0, 6, [[0.9, 0.25, 0.19], [0.98, 0.25, 0.19]], false);
      tint(TRIM);
      for (const s of [-1, 1]) plate(s * 0.13 - 0.04, s * 0.13 + 0.04, 0.99, 1.42, 0.185);
    }
    // tête
    tint(SKIN);
    rings(0, n, [[1.43, 0.11, 0.11], [1.56, 0.19, 0.18, 0.01], [1.75, 0.18, 0.175]], false);
    if (level < 2) {
      own(0x1b1b1f);
      for (const s of [-1, 1]) plate(s * 0.075 - 0.028, s * 0.075 + 0.028, 1.6, 1.69, 0.176);
    }
    if (near) {
      c.setHex(0xa33a30);
      quad([-0.03, 1.5, 0.172], [0.03, 1.5, 0.172], [0.075, 1.55, 0.178], [-0.075, 1.55, 0.178]);
    }
    if (garb === 'legion') {
      // casque trop grand, qui tombe sur les sourcils, et brosse
      own(0xe0b23a);
      rings(0, n, [[1.68, 0.27, 0.27, -0.01], [1.82, 0.23, 0.23, -0.01], [1.94, 0.12, 0.12, -0.01]], true);
      if (near) for (const s of [-1, 1]) quad([s * 0.17, 1.5, 0.12 - s * 0.02], [s * 0.17, 1.5, 0.12 + s * 0.02], [s * 0.21, 1.7, 0.12 + s * 0.06], [s * 0.21, 1.7, 0.12 - s * 0.06]);
      tint(TRIM);
      const crest: V3[] = [[0, 1.9, 0.24], [0, 2.14, 0.2], [0, 2.2, -0.06], [0, 2.02, -0.3], [0, 1.72, -0.28]];
      for (const x of [-0.045, 0.045]) for (let i = 1; i + 1 < crest.length; i++) {
        const q = [crest[0], crest[i], crest[i + 1]].map((v): V3 => [x, v[1], v[2]]);
        if (x < 0) quad(q[0], q[1], q[2], null);
        else quad(q[0], q[2], q[1], null);
      }
      // bouclier : posé devant, ou porté au-dessus de la tête (tortue)
      P = [OWN, 0, 0, SHIELD];
      const X = near ? [-0.42, -0.16, 0.16, 0.42] : [-0.42, 0.42];
      const Z = near ? [0.36, 0.48, 0.48, 0.36] : [0.44, 0.44];
      for (let i = 0; i + 1 < X.length; i++) {
        c.setHex(0xc43c2c);
        quad([X[i], 0.3, Z[i]], [X[i + 1], 0.3, Z[i + 1]], [X[i + 1], 1.28, Z[i + 1]], [X[i], 1.28, Z[i]]);
        c.setHex(0x8a5a34);
        quad([X[i + 1], 0.3, Z[i + 1] - 0.03], [X[i], 0.3, Z[i] - 0.03], [X[i], 1.28, Z[i] - 0.03], [X[i + 1], 1.28, Z[i + 1] - 0.03]);
        if (!near) continue;
        c.setHex(0xf0b62e);
        for (const [y0, y1] of [[0.3, 0.37], [1.21, 1.28]]) quad([X[i], y0, Z[i] + 0.012], [X[i + 1], y0, Z[i + 1] + 0.012], [X[i + 1], y1, Z[i + 1] + 0.012], [X[i], y1, Z[i] + 0.012]);
      }
      if (near) {
        // soleil souriant
        c.setHex(0xf0b62e);
        for (let k = 0; k < 8; k++) {
          const [u, v] = [(k * Math.PI) / 4, ((k + 1) * Math.PI) / 4];
          const m = (u + v) / 2;
          quad([0, 0.79, 0.5], [Math.cos(u) * 0.13, 0.79 + Math.sin(u) * 0.13, 0.5], [Math.cos(v) * 0.13, 0.79 + Math.sin(v) * 0.13, 0.5], null);
          quad([Math.cos(u) * 0.13, 0.79 + Math.sin(u) * 0.13, 0.5], [Math.cos(m) * 0.23, 0.79 + Math.sin(m) * 0.23, 0.495], [Math.cos(v) * 0.13, 0.79 + Math.sin(v) * 0.13, 0.5], null);
        }
        c.setHex(0x5a2a20);
        for (const s of [-1, 1]) plate(s * 0.045 - 0.014, s * 0.045 + 0.014, 0.8, 0.85, 0.506);
        quad([-0.02, 0.73, 0.506], [0.02, 0.73, 0.506], [0.06, 0.765, 0.506], [-0.06, 0.765, 0.506]);
      }
    } else {
      tint(HAIR);
      rings(0, n, [[1.61, 0.2, 0.17, -0.05], [1.75, 0.215, 0.2, -0.015], [1.86, 0.13, 0.13, -0.02]], true);
      if (long && level < 2) {
        own(0x6fae3f); // couronne de laurier
        rings(0, n, [[1.71, 0.235, 0.225, -0.01], [1.78, 0.235, 0.225, -0.01]], false);
      }
    }
    // bras : le shader les fait tourner autour de l'épaule
    for (const s of [-1, 1]) {
      tint(garb === 'legion' ? CLOTH : level === 2 ? SKIN : CLOTH, s);
      if (level === 2) {
        const x = s * 0.27;
        quad([x - 0.09, SHOULDER, 0], [x, SHOULDER - ARM, 0], [x + 0.09, SHOULDER, 0], null);
        quad([x + 0.09, SHOULDER, 0], [x, SHOULDER - ARM, 0], [x - 0.09, SHOULDER, 0], null);
        continue;
      }
      const k = near ? 4 : 3;
      rings(s * 0.27, k, [[SHOULDER - 0.26, 0.1, 0.1], [SHOULDER + 0.06, 0.11, 0.11]], true);
      tint(SKIN, s);
      rings(s * 0.27, k, [[SHOULDER - ARM, 0.075, 0.075], [SHOULDER - 0.26, 0.07, 0.07]], false);
      // pouce géant, posé au bout du bras droit
      if (s > 0 || garb === 'legion' || garb === 'tuba') continue;
      P = [SKIN, s, 0, THUMB];
      rings(0, 4, [[-0.11, 0.11, 0.11], [0.09, 0.12, 0.12]], true);
      rings(0, 4, [[0.05, 0.06, 0.06], [0.33, 0.05, 0.05]], true);
    }
    if (garb === 'tuba') {
      P = [OWN, 0, 0, TUBA];
      c.setHex(0xe8b83a);
      const m = near ? 6 : 4;
      const tube = [[0, 0.025], [1.15, 0.045], [1.5, 0.2]] as const;
      const at = (k: number, [z, r]: readonly [number, number]): V3 => [Math.sin((k * Math.PI * 2) / m) * r, MOUTH[1] + Math.cos((k * Math.PI * 2) / m) * r, MOUTH[2] + z];
      for (let i = 0; i + 1 < tube.length; i++) for (let k = 0; k < m; k++) {
        quad(at(k + 1, tube[i]), at(k, tube[i]), at(k, tube[i + 1]), at(k + 1, tube[i + 1]));
        if (i) quad(at(k, tube[i]), at(k + 1, tube[i]), at(k + 1, tube[i + 1]), at(k, tube[i + 1]));
      }
      if (near) {
        c.setHex(0xc43c2c); // petite flamme de tissu
        for (const f of [1, -1]) {
          const q: V3[] = [[0.02 * f, MOUTH[1] - 0.03, 0.62], [0.02 * f, MOUTH[1] - 0.03, 1.12], [0.02 * f, MOUTH[1] - 0.42, 0.87]];
          if (f > 0) quad(q[0], q[1], q[2], null);
          else quad(q[1], q[0], q[2], null);
        }
      }
    }
    ranges.push([start, pos.length / 3 - start]);
  }
  const g = new THREE.BufferGeometry();
  g.userData.ranges = ranges;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(col.map((v) => Math.round(v * 255))), 3, true));
  g.setAttribute('aPart', new THREE.BufferAttribute(new Int8Array(part), 4));
  return g;
}

const HEAD = /* glsl */ `
#include <common>
uniform float uT;
uniform float uCalm;
uniform float uFin;
attribute vec4 aPart; // couleur, bras, jambe, pièce articulée
attribute vec3 iCloth;
attribute vec3 iTrim;
attribute vec3 iHair;
attribute vec3 iSkin;
attribute vec4 iAct; // geste, phase, demi-course, allure
vec3 ekPitch( vec3 p, float a ) { float c = cos( a ), s = sin( a ); return vec3( p.x, p.y * c + p.z * s, - p.y * s + p.z * c ); }
vec3 ekTurn( vec3 p, float a ) { float c = cos( a ), s = sin( a ); return vec3( p.x * c + p.z * s, p.y, - p.x * s + p.z * c ); }
`;
const NORMAL = /* glsl */ `
#include <beginnormal_vertex>
float ekWay = fract( iAct.y + uT * iAct.w / max( iAct.z * 4.0, 0.1 ) ) * 4.0; // aller (0 à 2) puis retour
float ekBack = iAct.x > 2.5 && iAct.x < 3.5 && ekWay > 2.0 ? - 1.0 : 1.0;
objectNormal.xz *= ekBack;
`;
const MOVE = /* glsl */ `
#include <begin_vertex>
{
  float act = floor( iAct.x + 0.5 );
  float t = uT + iAct.y * 43.0;
  float hop = 0.0, pitch = 0.1, inward = 0.0, len = 1.0;
  float side = aPart.y;
  bool right = side < 0.0;
  float glee = uFin * step( fract( iAct.y * 7.3 ), 0.6 );
  if ( act < 0.5 ) { pitch = mix( 0.1, 2.6 + 0.3 * sin( t * 6.0 ) * uCalm, glee ); hop = glee * 0.1 * abs( sin( t * 6.0 ) ); }
  else if ( act < 1.5 ) { pitch = 2.55 + 0.35 * sin( t * 5.0 ) * uCalm; hop = 0.12 * abs( sin( t * 5.0 ) ); }
  else if ( act < 2.5 ) {
    // ola : une vague fait le tour du Colisée en 9 s, deux crêtes
    float w = smoothstep( 0.45, 1.0, cos( 6.2831853 * ( iAct.y * 2.0 - uT / 9.0 ) ) );
    pitch = mix( 0.15, 2.85, w );
    hop = 0.32 * w;
  }
  else if ( act < 3.5 ) pitch = 0.1 + side * 0.45 * sin( t * 7.5 );
  else if ( act < 4.5 ) { len = 0.72; pitch = 0.65 + 0.4 * sin( t * ( right ? 2.3 : 1.7 ) + side ) * uCalm; inward = - 0.25 + 0.3 * sin( t * 1.9 + side ) * uCalm; }
  else if ( act < 5.5 ) { if ( right ) { len = 0.62; pitch = 1.3; inward = - 0.55; } }
  else if ( act < 6.5 ) { len = 0.7; pitch = 0.8; inward = 0.25; }
  else if ( act < 7.5 ) { pitch = 2.95; }
  else if ( act < 8.5 ) { len = 0.75; pitch = mix( 0.75, 2.2, uFin ); inward = 0.35; }
  else { len = 0.8; pitch = 1.25; inward = 0.1; }
  float piece = aPart.w;
  if ( piece > 0.5 && piece < 1.5 && ! ( act > 4.5 && act < 5.5 ) ) transformed = vec3( 0.0, 1.2, 0.0 );
  else if ( piece > 0.5 && piece < 1.5 ) {
    // pouce : en haut, en bas, on change d'avis
    float flip = 3.1415927 * smoothstep( - 0.12, 0.12, sin( t * 0.9 ) );
    float c = cos( flip ), s = sin( flip );
    vec3 q = 1.6 * vec3( transformed.x * c - transformed.y * s, transformed.x * s + transformed.y * c, transformed.z );
    transformed = vec3( side * 0.27, 1.36, 0.0 ) + ekTurn( ekPitch( vec3( 0.0, - 0.4, 0.0 ), pitch ), - side * inward ) + q;
  } else if ( side != 0.0 ) {
    vec3 sh = vec3( side * 0.27, 1.36, 0.0 );
    vec3 q = transformed - sh;
    q.y *= len;
    transformed = sh + ekTurn( ekPitch( q, pitch ), - side * inward );
  } else if ( piece > 1.5 && piece < 2.5 && act > 6.5 && act < 7.5 ) {
    // bouclier en toit : jamais tout à fait droit
    vec3 q = transformed - vec3( 0.0, 0.79, 0.44 );
    transformed = vec3( 0.0, 2.12, 0.06 ) + ekPitch( q, - 1.5707963 + 0.12 * sin( t * 3.1 ) * uCalm );
  } else if ( piece > 2.5 ) {
    vec3 mouth = vec3( ${MOUTH.join(', ')} );
    transformed = mouth + ekPitch( transformed - mouth, mix( - 0.75, 0.62 + 0.06 * sin( t * 4.0 ) * uCalm, uFin ) );
  }
  if ( act > 2.5 && act < 3.5 ) {
    transformed.z += aPart.z * 0.2 * sin( t * 7.5 );
    transformed.y += abs( sin( t * 7.5 ) ) * 0.03;
    transformed.xz *= ekBack;
    transformed.z += ( ekWay < 2.0 ? ekWay - 1.0 : 3.0 - ekWay ) * iAct.z;
  } else {
    if ( act > 6.5 && act < 7.5 || act > 8.5 ) { // la tortue piétine, le messager court
      transformed.z += aPart.z * ( act > 8.5 ? 0.26 : 0.13 ) * sin( t * 8.0 );
      transformed.y += max( 0.0, aPart.z * cos( t * 8.0 ) ) * 0.1;
    }
    transformed.x += sin( t * 1.6 ) * 0.025 * transformed.y * uCalm;
    transformed.y += hop * uCalm;
  }
}
`;

export interface RomanClock extends ManifClock {
  uFin: { value: number };
}

/** Fabrique de lots : un matériau, une géométrie par costume. */
export class RomanKit {
  private readonly geos = new Map<Garb, THREE.BufferGeometry>();
  private readonly mat: THREE.MeshToonMaterial;

  constructor(clock: RomanClock) {
    const mat = createToonMaterial({ vertexColors: true });
    mat.name = 'romains';
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uT: clock.uT, uCalm: clock.uCalm, uFin: clock.uFin });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', HEAD)
        .replace('#include <color_vertex>', '#include <color_vertex>\nif ( aPart.x < 3.5 ) vColor.rgb = aPart.x < 0.5 ? iSkin : aPart.x < 1.5 ? iCloth : aPart.x < 2.5 ? iTrim : iHair;')
        .replace('#include <beginnormal_vertex>', NORMAL)
        .replace('#include <begin_vertex>', MOVE);
    };
    mat.customProgramCacheKey = () => 'ek-romains';
    this.mat = mat;
  }

  /** Un lot ; `low` : part gardée en qualité basse ; `half` : demi-longueur (m) d'où se mesure la distance. */
  build(name: string, people: readonly Roman[], garb: Garb, low = 0.4, view = 150, half?: number): THREE.InstancedMesh {
    let base = this.geos.get(garb);
    if (!base) this.geos.set(garb, (base = romanGeometry(garb)));
    const g = new THREE.BufferGeometry();
    for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.getAttribute(k));
    g.userData.ranges = base.userData.ranges;
    const near = (base.userData.ranges as ReadonlyArray<readonly [number, number]>)[0];
    g.setDrawRange(near[0], near[1]);
    // foule mélangée : n'en dessiner que le début l'éclaircit partout pareil
    const list = low < 1 ? people.map((p, i) => ({ p, k: (i * 0.618034) % 1 })).sort((a, b) => a.k - b.k).map(({ p }) => p) : people;
    const n = list.length;
    const mesh = new THREE.InstancedMesh(g, this.mat, n);
    mesh.name = name;
    const buf = { iCloth: new Uint8Array(n * 3), iTrim: new Uint8Array(n * 3), iHair: new Uint8Array(n * 3), iSkin: new Uint8Array(n * 3) };
    const act = new Float32Array(n * 4);
    const c = new THREE.Color();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const put = (a: Uint8Array, i: number, hex: number): void => {
      c.setHex(hex);
      a.set([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)], i * 3);
    };
    list.forEach((p, i) => {
      m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(up, p.yaw), new THREE.Vector3(p.scale, p.scale, p.scale));
      mesh.setMatrixAt(i, m);
      put(buf.iCloth, i, p.cloth);
      put(buf.iTrim, i, p.trim);
      put(buf.iHair, i, p.hair);
      put(buf.iSkin, i, p.skin);
      act.set([ACT[p.act], p.phase, p.range ?? 0, p.act === 'walk' ? 1.2 : 0], i * 4);
    });
    for (const [k, a] of Object.entries(buf)) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, 3, true));
    g.setAttribute('iAct', new THREE.InstancedBufferAttribute(act, 4));
    mesh.computeBoundingSphere();
    const r = mesh.boundingSphere?.radius ?? 0;
    if (mesh.boundingSphere) mesh.boundingSphere.radius += 6;
    mesh.castShadow = false;
    drawByDistance(mesh, Math.ceil(n * low), half ?? r, view);
    return mesh;
  }
}
