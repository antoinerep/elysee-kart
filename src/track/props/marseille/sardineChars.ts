/**
 * Marseille, « La sardine a bouché le port » — la foule du quai : silhouettes inventées, coiffées d'une casquette ou d'un
 * chapeau de paille, qui montrent la sardine du doigt, tirent, poussent, ou exagèrent sa taille avec les bras.
 *
 * Une géométrie, un matériau, trois niveaux de détail. Gestes et chapeaux lancés sont calculés dans le vertex shader à
 * partir du temps de course. La figure regarde son +Z local, pieds à y = 0, taille 1 = 1,85 m.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';

export const POSE = { idle: 0, cheer: 1, big: 2, point: 3, pull: 4, push: 5, sit: 6, proud: 7, wave: 8, hold: 9 } as const;
export type Pose = keyof typeof POSE;

/** Rayon (m) d'un personnage, bras grands ouverts compris : sert aux marges de sécurité. */
export const BODY_RADIUS = 1;
/** Hauteur de la hanche (m) : une figure assise a les pieds à `siège − SEAT`. */
export const SEAT = 0.76;

export interface Person {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pose: Pose;
  phase: number;
  scale: number;
  cloth: number;
  pants: number;
  hair: number;
  skin: number;
  hat: number;
  /** Coiffure : 0 = tête nue, 0,72 = casquette, 1,25 = paille à large bord. */
  brim: number;
}

const CLOTH = [0xf7f4ec, 0x2f8fd0, 0xe2574c, 0xf2c94c, 0x3f9a6a, 0x24406e, 0xf28c5a, 0x8fc9e8, 0xf7f4ec] as const;
const PANTS = [0x2a4f8a, 0x4a5a78, 0xc9b48a, 0x39556e, 0x6b5640] as const;
const HAIR = [0x2b1d14, 0x5a3b22, 0xc79a54, 0x17150f, 0xd9d9d6, 0x7a5230] as const;
const SKIN = [0xf0c8a4, 0xd9a37a, 0xa86f4a, 0x7a4b32, 0xe8b58c] as const;
const STRAW = [0xf0d48a, 0xe8c56e, 0xf6e3ae] as const;
const CAPS = [0x24406e, 0x2f8fd0, 0xf7f4ec, 0xc8342c, 0x6b6a5e] as const;

const pick = (a: readonly number[], rand: () => number): number => a[Math.floor(rand() * a.length) % a.length];

export function figure(rand: () => number, x: number, y: number, z: number, yaw: number, pose: Pose, look: Partial<Person> = {}): Person {
  const k = rand();
  const straw = k > 0.45;
  return {
    x, y, z, yaw, pose,
    phase: rand(),
    scale: 0.93 + rand() * 0.13,
    cloth: pick(CLOTH, rand),
    pants: pick(PANTS, rand),
    hair: pick(HAIR, rand),
    skin: pick(SKIN, rand),
    hat: pick(straw ? STRAW : CAPS, rand),
    brim: k < 0.12 ? 0 : straw ? 1.25 : 0.72,
    ...look,
  };
}

const SKIN_C = 0;
const CLOTH_C = 1;
const PANTS_C = 2;
const HAIR_C = 3;
const HAT_C = 4;
const OWN = 5;
type Range = readonly [start: number, count: number];
type V3 = readonly [number, number, number];
type Row = readonly [y: number, rx: number, rz: number, dz: number];

/** `aPart` : canal de couleur ; bras (±1) ; jambe (±1) ; 1 = tête, 2 = chapeau. */
function silhouette(): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const part: number[] = [];
  const ranges: Range[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Color(1, 1, 1);
  let P: readonly number[] = [CLOTH_C, 0, 0, 0];
  const face = (...q: V3[]): void => {
    a.set(q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]);
    b.set(q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]);
    a.cross(b).normalize();
    for (const v of q.length > 3 ? [q[0], q[1], q[2], q[0], q[2], q[3]] : q) {
      pos.push(...v);
      nor.push(a.x, a.y, a.z);
      col.push(c.r, c.g, c.b);
      part.push(...P);
    }
  };
  const paint = (channel: number, arm = 0, leg = 0, group = 0, hex = 0xffffff): void => {
    c.setHex(hex);
    P = [channel, arm, leg, group];
  };
  /** Fuseau à `n` pans autour de x = `cx`. */
  const spin = (cx: number, n: number, rows: readonly Row[], top: boolean): void => {
    const at = (k: number, r: Row): V3 => {
      const w = Math.PI / n + (k * Math.PI * 2) / n;
      return [cx + Math.sin(w) * r[1], r[0], Math.cos(w) * r[2] + r[3]];
    };
    for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < n; k++) face(at(k, rows[i]), at(k + 1, rows[i]), at(k + 1, rows[i + 1]), at(k, rows[i + 1]));
    const last = rows[rows.length - 1];
    if (top) for (let k = 1; k + 1 < n; k++) face(at(0, last), at(k, last), at(k + 1, last));
  };
  const hat = (n: number): void => {
    paint(HAT_C, 0, 0, 2);
    spin(0, n, [[1.79, 0.36, 0.36, 0.03], [1.82, 0.2, 0.2, 0]], false);
    spin(0, n, [[1.82, 0.36, 0.36, 0.03], [1.79, 0.2, 0.2, 0]].map(([y, x, z, d]) => [y - 0.03, x, z, d] as const), false);
    spin(0, n, [[1.8, 0.205, 0.205, 0], [1.98, 0.16, 0.17, -0.01]], true);
  };
  const close = (): void => {
    const s = ranges.length ? ranges[ranges.length - 1][0] + ranges[ranges.length - 1][1] : 0;
    ranges.push([s, pos.length / 3 - s]);
  };

  // --- près
  for (const s of [-1, 1]) {
    paint(PANTS_C, 0, s);
    spin(s * 0.12, 4, [[0.08, 0.1, 0.11, 0], [0.44, 0.12, 0.13, 0], [0.84, 0.15, 0.16, 0]], true);
    paint(OWN, 0, s, 0, 0x5a4636);
    spin(s * 0.12, 4, [[0, 0.12, 0.2, 0.05], [0.12, 0.1, 0.14, 0.02]], true);
  }
  paint(CLOTH_C);
  spin(0, 6, [[0.76, 0.27, 0.2, 0], [1.15, 0.3, 0.22, 0.02], [1.46, 0.19, 0.14, 0]], true);
  paint(SKIN_C, 0, 0, 1);
  spin(0, 6, [[1.42, 0.1, 0.1, 0], [1.54, 0.185, 0.18, 0.01], [1.74, 0.185, 0.18, 0]], false);
  paint(SKIN_C, 0, 0, 1);
  face([-0.03, 1.58, 0.17], [0.03, 1.58, 0.17], [0, 1.6, 0.25]);
  face([0.03, 1.58, 0.17], [0, 1.67, 0.17], [0, 1.6, 0.25]);
  face([0, 1.67, 0.17], [-0.03, 1.58, 0.17], [0, 1.6, 0.25]);
  paint(OWN, 0, 0, 1, 0x1b1b1f);
  for (const s of [-1, 1]) face([s * 0.075 - 0.025, 1.62, 0.176], [s * 0.075 + 0.025, 1.62, 0.176], [s * 0.075 + 0.025, 1.7, 0.176], [s * 0.075 - 0.025, 1.7, 0.176]);
  paint(OWN, 0, 0, 1, 0x8a2f2f);
  face([-0.04, 1.49, 0.172], [0.04, 1.49, 0.172], [0.08, 1.55, 0.18], [-0.08, 1.55, 0.18]);
  paint(HAIR_C, 0, 0, 1);
  spin(0, 6, [[1.56, 0.205, 0.17, -0.06], [1.74, 0.21, 0.2, -0.02], [1.85, 0.12, 0.12, -0.02]], true);
  hat(7);
  for (const s of [-1, 1]) {
    paint(CLOTH_C, s);
    spin(s * 0.27, 4, [[1.08, 0.085, 0.085, 0], [1.41, 0.1, 0.1, 0]], true);
    paint(SKIN_C, s);
    spin(s * 0.27, 4, [[0.72, 0.075, 0.075, 0], [1.08, 0.065, 0.065, 0]], false);
  }
  close();

  // --- moyen
  for (const s of [-1, 1]) {
    paint(PANTS_C, 0, s);
    spin(s * 0.12, 3, [[0, 0.12, 0.15, 0.02], [0.44, 0.13, 0.14, 0], [0.84, 0.16, 0.17, 0]], false);
  }
  paint(CLOTH_C);
  spin(0, 4, [[0.76, 0.33, 0.23, 0], [1.2, 0.38, 0.24, 0], [1.46, 0.25, 0.17, 0]], true);
  paint(SKIN_C, 0, 0, 1);
  spin(0, 4, [[1.42, 0.16, 0.16, 0.01], [1.74, 0.24, 0.24, 0.01]], false);
  paint(HAIR_C, 0, 0, 1);
  spin(0, 4, [[1.6, 0.26, 0.22, -0.06], [1.84, 0.17, 0.17, -0.02]], true);
  hat(4);
  for (const s of [-1, 1]) {
    paint(CLOTH_C, s);
    spin(s * 0.27, 3, [[1.06, 0.1, 0.1, 0], [1.41, 0.12, 0.12, 0]], false);
    paint(SKIN_C, s);
    spin(s * 0.27, 3, [[0.72, 0.09, 0.09, 0], [1.06, 0.09, 0.09, 0]], false);
  }
  close();

  // --- loin : les bras restent, ce sont eux qui racontent la taille
  paint(PANTS_C);
  spin(0, 3, [[0, 0.22, 0.16, 0], [0.84, 0.28, 0.2, 0]], false);
  paint(CLOTH_C);
  spin(0, 4, [[0.8, 0.36, 0.22, 0], [1.46, 0.3, 0.18, 0]], false);
  paint(SKIN_C, 0, 0, 1);
  spin(0, 3, [[1.43, 0.2, 0.19, 0.02], [1.8, 0.25, 0.24, 0.02]], false);
  paint(HAT_C, 0, 0, 2);
  spin(0, 4, [[1.77, 0.38, 0.38, 0], [1.98, 0.14, 0.14, 0]], true);
  for (const s of [-1, 1]) {
    paint(SKIN_C, s);
    spin(s * 0.27, 3, [[0.72, 0.1, 0.1, 0], [1.41, 0.13, 0.13, 0]], false);
  }
  close();

  const g = new THREE.BufferGeometry();
  g.userData.ranges = ranges;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 4));
  return g;
}

/** Horloge partagée du décor : temps de course (s), 1 = gestes normaux (moins = mouvements réduits), dégagement (0 à 1). */
export interface SardineClock {
  uT: { value: number };
  uCalm: { value: number };
  uFree: { value: number };
}

/** Hauteur (m) des chapeaux lancés au dernier tour. */
export const HAT_TOSS = 3.4;

const HEAD = /* glsl */ `
#include <common>
uniform float uT;
uniform float uCalm;
uniform float uFree;
attribute vec4 aPart;
attribute vec4 iCloth;
attribute vec4 iPants;
attribute vec4 iHair;
attribute vec4 iSkin;
attribute vec4 iHat;
attribute vec4 iAnim; // geste, phase, bord du chapeau
vec2 skTurn( vec2 yz, float a ) {
  // vers l'avant : ce qui pend (y < 0) passe en +z
  float c = cos( a ), s = sin( a );
  return vec2( yz.x * c + yz.y * s, - yz.x * s + yz.y * c );
}
`;

const BODY = /* glsl */ `
#include <begin_vertex>
{
  float pose = floor( iAnim.x + 0.5 );
  float t = uT + iAnim.y * 6.2831;
  // dernier tour : tout le monde saute de joie, sauf ceux qui tiennent quelque chose ou sont assis
  float joy = pose == 6.0 || pose == 7.0 || pose == 4.0 ? 0.0 : uFree;
  if ( joy > 0.5 ) pose = 1.0;
  if ( aPart.w > 1.5 ) {
    if ( iAnim.z < 0.01 ) transformed = vec3( 0.0, 1.6, 0.0 );
    else {
      float rim = smoothstep( 0.22, 0.3, length( transformed.xz ) );
      transformed.xz *= mix( 1.0, iAnim.z, rim );
      // casquette : bord ramené en visière
      if ( iAnim.z < 1.0 && transformed.z < 0.0 ) transformed.xz *= mix( 1.0, 0.75, rim );
      float u = fract( t * 0.32 );
      float fly = joy * 4.0 * u * ( 1.0 - u ) * uCalm;
      float spin = joy * u * 12.566 * uCalm;
      vec2 h = vec2( transformed.y - 1.86, transformed.z );
      h = skTurn( h, spin );
      transformed.y = 1.86 + h.x + fly * ${HAT_TOSS.toFixed(1)};
      transformed.z = h.y;
    }
  } else if ( aPart.w > 0.5 ) {
    float look = 0.35 * sin( t * 0.7 ) * uCalm;
    transformed.xz = vec2( transformed.x * cos( look ) + transformed.z * sin( look ), - transformed.x * sin( look ) + transformed.z * cos( look ) );
  }
  float leg = aPart.z;
  if ( leg != 0.0 ) {
    vec2 q = vec2( transformed.y - 0.84, transformed.z );
    if ( pose == 6.0 ) {
      if ( transformed.y > 0.43 ) q = skTurn( q, 1.5 );
      else { vec2 k = skTurn( vec2( - 0.4, 0.0 ), 1.5 ); q = k + vec2( transformed.y - 0.44, transformed.z ); }
    }
    else if ( pose == 4.0 || pose == 5.0 ) q = skTurn( q, leg * 0.38 + ( pose == 4.0 ? 0.3 : - 0.25 ) );
    transformed.y = q.x + 0.84;
    transformed.z = q.y;
  }
  float side = aPart.y;
  float heave = sin( uT * 2.1 ); // tous ensemble : ho, hisse
  if ( side != 0.0 ) {
    bool isR = side < 0.0; // la figure regarde +Z : sa droite est −X
    float pitch = 0.12, inward = 0.0;
    if ( pose == 1.0 ) pitch = 2.65 + 0.3 * sin( t * 5.0 + side ) * uCalm;
    else if ( pose == 2.0 ) {
      // « grande comme ça » : en trois fois, toujours plus large
      float u = fract( t * 0.23 );
      float to = u < 0.25 ? 0.25 : u < 0.5 ? 0.55 : 1.0;
      float from = u < 0.25 ? 0.25 : u < 0.5 ? 0.25 : 0.55;
      float grow = u > 0.92 ? mix( 1.0, 0.25, ( u - 0.92 ) / 0.08 ) : mix( from, to, smoothstep( 0.0, 0.07, u < 0.25 ? u : u < 0.5 ? u - 0.25 : u - 0.5 ) );
      pitch = 1.62;
      inward = - 1.45 * mix( 0.85, grow, uCalm );
    }
    else if ( pose == 3.0 ) { if ( isR ) { pitch = 1.72 + 0.08 * sin( t * 3.0 ) * uCalm; inward = - 0.12; } }
    else if ( pose == 4.0 ) { pitch = 1.25; inward = isR ? 0.3 : 0.55; }
    else if ( pose == 5.0 ) { pitch = 1.5; inward = 0.12; }
    else if ( pose == 6.0 ) { pitch = isR ? 1.35 + 0.4 * max( 0.0, sin( t * 1.1 ) ) * uCalm : 0.85; inward = 0.3; }
    else if ( pose == 7.0 ) { pitch = isR ? 1.35 : 2.5 + 0.12 * sin( t * 2.0 ) * uCalm; inward = isR ? - 0.25 : - 0.35; }
    else if ( pose == 8.0 ) { if ( isR ) { pitch = 2.75; inward = 0.45 * sin( t * 6.0 ) * uCalm; } }
    else if ( pose == 9.0 ) { pitch = 1.35; inward = 0.25; }
    vec3 sh = vec3( side * 0.27, 1.36, 0.0 );
    vec3 p = transformed - sh;
    p.yz = skTurn( p.yz, pitch );
    float a = - side * inward, c = cos( a ), s = sin( a );
    transformed = sh + vec3( p.x * c + p.z * s, p.y, - p.x * s + p.z * c );
  }
  if ( pose == 4.0 ) transformed.yz = skTurn( transformed.yz, 0.36 + 0.1 * heave * uCalm );
  else if ( pose == 5.0 ) transformed.yz = skTurn( transformed.yz, - 0.34 - 0.07 * heave * uCalm );
  else if ( pose == 7.0 ) transformed.yz = skTurn( transformed.yz, 0.09 );
  else if ( pose != 6.0 ) transformed.x += sin( t * 2.0 ) * 0.025 * transformed.y * uCalm;
  if ( pose == 1.0 ) transformed.y += abs( sin( t * 4.5 ) ) * 0.16 * uCalm;
}
`;

const TINT = /* glsl */ `
#include <color_vertex>
if ( aPart.x < 4.5 ) vColor.rgb = aPart.x < 0.5 ? iSkin.rgb : aPart.x < 1.5 ? iCloth.rgb : aPart.x < 2.5 ? iPants.rgb : aPart.x < 3.5 ? iHair.rgb : iHat.rgb;
`;

/** Distances (m) au bord d'un lot où l'on simplifie la silhouette, et portée : haute qualité, basse qualité. */
const LOD = { high: [8, 40, 210], low: [4, 25, 110] } as const;
/** Part de la foule dessinée en qualité basse. */
export const LOW_CROWD = 0.4;
const UP = new THREE.Vector3(0, 1, 0);

export class SardineFigures {
  private readonly base = silhouette();
  private readonly mat: THREE.MeshToonMaterial;

  constructor(clock: SardineClock) {
    const mat = createToonMaterial({ vertexColors: true });
    mat.name = 'sardine-foule';
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, clock);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', HEAD).replace('#include <color_vertex>', TINT).replace('#include <begin_vertex>', BODY);
    };
    mat.customProgramCacheKey = () => 'ek-marseille-sardine-foule';
    this.mat = mat;
  }

  /** Un lot ; les `first` premiers restent toujours dessinés (équipe de la corde, pêcheur fier). `finest` : détail le plus fin permis (1 = moyen, pour un lot toujours loin des karts). */
  build(name: string, list: readonly Person[], first = 0, finest = 0): THREE.InstancedMesh {
    const g = new THREE.BufferGeometry();
    for (const k of Object.keys(this.base.attributes)) g.setAttribute(k, this.base.getAttribute(k));
    const ranges = this.base.userData.ranges as readonly Range[];
    g.setDrawRange(0, ranges[0][1]);
    const n = list.length;
    const few = Math.max(first, Math.ceil(n * LOW_CROWD));
    const c = new THREE.Color();
    for (const [k, key] of [['iCloth', 'cloth'], ['iPants', 'pants'], ['iHair', 'hair'], ['iSkin', 'skin'], ['iHat', 'hat']] as const) {
      const a = new Uint8Array(n * 4);
      list.forEach((p, i) => {
        c.setHex(p[key]);
        a.set([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), 255], i * 4);
      });
      g.setAttribute(k, new THREE.InstancedBufferAttribute(a, 4, true));
    }
    const anim = new Float32Array(n * 4);
    list.forEach((p, i) => anim.set([POSE[p.pose], p.phase, p.brim, 0], i * 4));
    g.setAttribute('iAnim', new THREE.InstancedBufferAttribute(anim, 4));
    const mesh = new THREE.InstancedMesh(g, this.mat, n);
    mesh.name = name;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    list.forEach((p, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(UP, p.yaw), new THREE.Vector3(p.scale, p.scale, p.scale))));
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    mesh.computeBoundingSphere();
    const ball = mesh.boundingSphere!;
    ball.radius += HAT_TOSS + 1;
    mesh.onBeforeRender = (renderer, _s, camera) => {
      const high = renderer.shadowMap.enabled;
      const e = camera.matrixWorld.elements;
      const d = Math.hypot(e[12] - ball.center.x * mesh.matrixWorld.elements[0], e[14] - ball.center.z) - ball.radius;
      const steps = high ? LOD.high : LOD.low;
      mesh.count = d > steps[2] ? 0 : high ? n : few;
      const r = ranges[Math.max(finest, d < steps[0] ? 0 : d < steps[1] ? 1 : 2)];
      g.setDrawRange(r[0], r[1]);
    };
    mesh.onBeforeShadow = () => {
      mesh.count = n;
      g.setDrawRange(ranges[2][0], ranges[2][1]);
    };
    return mesh;
  }
}
