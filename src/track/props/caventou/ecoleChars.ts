/**
 * Caventou, « Sortie d'école » — personnages inventés, simples et stylisés : écoliers à grosse tête et cartable énorme,
 * parents, grands-parents assis, agent de traversée ; canetons à cartable.
 *
 * Une seule géométrie et un seul matériau pour tout le monde, à trois niveaux de détail ; gestes calculés dans le vertex
 * shader à partir du temps de course. Ceux qui se déplacent (`Movers`) suivent une fonction pure de ce temps.
 * Convention : la figure regarde son +Z local, les pieds sont à y = 0, taille 1 = adulte de 1,75 m.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';
import { Mass, UP } from './kit';
import { plain } from './props';
import { panelAt, SLIDE, TOWER, ARCH } from './square';

export const POSE = { idle: 0, wave: 1, cheer: 2, sit: 3, climb: 4, run: 5, slide: 6, hold: 7, snack: 8, stop: 9, hop: 10 } as const;
export type Pose = keyof typeof POSE;

/** Rayon (m) d'un personnage, cartable et bras tendus compris : sert aux marges de sécurité. */
export const BODY_RADIUS = 0.7;

export interface Person {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pose: Pose;
  phase: number;
  scale: number;
  /** Grossissement de la tête (1 = adulte) et du cartable (0 = aucun). */
  head: number;
  bag: number;
  cloth: number;
  pants: number;
  hair: number;
  skin: number;
  bagColor: number;
}

const BRIGHT = [0xe8413c, 0xf59a23, 0xffd02b, 0x3fae5a, 0x2f7fd0, 0x9a56c4, 0xf06a9b, 0x2bb0ab] as const;
const SOBER = [0x3c5a7d, 0x8a4a3c, 0x5c7350, 0xc9a25a, 0x7b6a8c, 0xd8cfbd, 0x4a4f58, 0xa86a72] as const;
const PANTS = [0x2f4468, 0x4a4f58, 0x6b5640, 0x39556e, 0x7d7566] as const;
const HAIR = [0x2b1d14, 0x5a3b22, 0xc79a54, 0x17150f, 0x9c4b2c, 0x7a5230] as const;
const GREY = [0xd9d9d6, 0xbfc2c4, 0xece9e2] as const;
const SKIN = [0xf0c8a4, 0xd9a37a, 0xa86f4a, 0x7a4b32, 0xf6d7bb] as const;

const pick = (a: readonly number[], rand: () => number): number => a[Math.floor(rand() * a.length) % a.length];

type At = Pick<Person, 'x' | 'y' | 'z' | 'yaw' | 'pose'>;

export function child(rand: () => number, at: At, bag = true): Person {
  const scale = 0.6 + rand() * 0.12;
  return { ...at, phase: rand(), scale, head: 1.42, bag: bag ? 1.25 + rand() * 0.3 : 0, cloth: pick(BRIGHT, rand), pants: pick(PANTS, rand), hair: pick(HAIR, rand), skin: pick(SKIN, rand), bagColor: pick(BRIGHT, rand) };
}

export function adult(rand: () => number, at: At, old = false): Person {
  return { ...at, phase: rand(), scale: (old ? 0.92 : 0.97) + rand() * 0.1, head: 1.06, bag: 0, cloth: pick(SOBER, rand), pants: pick(PANTS, rand), hair: pick(old ? GREY : HAIR, rand), skin: pick(SKIN, rand), bagColor: 0 };
}

/** Hauteur des pieds d'une figure assise sur un siège à la hauteur `seat`. */
export const seated = (seat: number, scale: number): number => seat - 0.76 * scale;

// ---------------------------------------------------------------------------
// Silhouette
// ---------------------------------------------------------------------------

const SKIN_C = 0;
const CLOTH_C = 1;
const PANTS_C = 2;
const HAIR_C = 3;
const BAG_C = 4;
const OWN = 5;
type Range = readonly [number, number];
type V3 = readonly [number, number, number];

/** `aPart` : canal de couleur ; bras (±1) ; jambe (±1) ; 1 = tête, 2 = cartable. */
function silhouette(): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const part: number[] = [];
  const c = new THREE.Color(1, 1, 1);
  let P: readonly [number, number, number, number] = [CLOTH_C, 0, 0, 0];
  const a3 = new THREE.Vector3();
  const b3 = new THREE.Vector3();
  const quad = (p0: V3, p1: V3, p2: V3, p3: V3 | null): void => {
    a3.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    b3.set(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]);
    a3.cross(b3).normalize();
    for (const v of p3 ? [p0, p1, p2, p0, p2, p3] : [p0, p1, p2]) {
      pos.push(...v);
      nor.push(a3.x, a3.y, a3.z);
      col.push(c.r, c.g, c.b);
      part.push(...P);
    }
  };
  const rings = (cx: number, n: number, rows: ReadonlyArray<readonly [y: number, rx: number, rz: number, dz: number]>, top: boolean): void => {
    const at = (k: number, r: readonly [number, number, number, number]): V3 => {
      const a = Math.PI / n + (k * Math.PI * 2) / n;
      return [cx + Math.sin(a) * r[1], r[0], Math.cos(a) * r[2] + r[3]];
    };
    for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < n; k++) quad(at(k, rows[i]), at(k + 1, rows[i]), at(k + 1, rows[i + 1]), at(k, rows[i + 1]));
    if (top) for (let k = 1; k + 1 < n; k++) quad(at(0, rows[rows.length - 1]), at(k, rows[rows.length - 1]), at(k + 1, rows[rows.length - 1]), null);
  };
  const own = (hex: number, group = 0, leg = 0): void => {
    c.setHex(hex);
    P = [OWN, 0, leg, group];
  };
  const tint = (channel: number, arm = 0, leg = 0, group = 0): void => {
    c.setRGB(1, 1, 1);
    P = [channel, arm, leg, group];
  };
  const ranges: Range[] = [];
  const close = (): void => {
    const s = ranges.length ? ranges[ranges.length - 1][0] + ranges[ranges.length - 1][1] : 0;
    ranges.push([s, pos.length / 3 - s]);
  };

  // --- près : genoux articulés, visage, cartable à rabat
  for (const s of [-1, 1]) {
    tint(PANTS_C, 0, s);
    rings(s * 0.12, 4, [[0.08, 0.1, 0.11, 0], [0.44, 0.12, 0.13, 0], [0.84, 0.15, 0.16, 0]], true);
    own(0xf4f0e6, 0, s);
    rings(s * 0.12, 4, [[0, 0.13, 0.21, 0.05], [0.13, 0.11, 0.15, 0.02]], true);
  }
  tint(CLOTH_C);
  rings(0, 6, [[0.76, 0.26, 0.19, 0], [1.18, 0.29, 0.2, 0], [1.46, 0.19, 0.14, 0]], true);
  tint(SKIN_C, 0, 0, 1);
  rings(0, 6, [[1.42, 0.1, 0.1, 0], [1.54, 0.185, 0.18, 0.01], [1.74, 0.185, 0.18, 0]], false);
  own(0x1b1b1f, 1);
  for (const s of [-1, 1]) quad([s * 0.075 - 0.025, 1.6, 0.176], [s * 0.075 + 0.025, 1.6, 0.176], [s * 0.075 + 0.025, 1.68, 0.176], [s * 0.075 - 0.025, 1.68, 0.176]);
  own(0x9a3535, 1);
  quad([-0.03, 1.5, 0.17], [0.03, 1.5, 0.17], [0.075, 1.55, 0.18], [-0.075, 1.55, 0.18]);
  tint(HAIR_C, 0, 0, 1);
  rings(0, 6, [[1.58, 0.21, 0.17, -0.06], [1.75, 0.22, 0.2, -0.015], [1.87, 0.13, 0.13, -0.02]], true);
  for (const s of [-1, 1]) {
    tint(CLOTH_C, s);
    rings(s * 0.27, 4, [[0.86, 0.075, 0.075, 0], [1.41, 0.1, 0.1, 0]], true);
    tint(SKIN_C, s);
    rings(s * 0.27, 4, [[0.74, 0.07, 0.07, 0], [0.86, 0.08, 0.08, 0]], false);
  }
  const bag = (detail: boolean): void => {
    tint(BAG_C, 0, 0, 2);
    rings(0, 4, [[0.82, 0.36, 0.2, -0.34], [1.36, 0.36, 0.2, -0.34], [1.44, 0.3, 0.13, -0.32]], true);
    if (!detail) return;
    // poche et bandes claires, tournées vers l'arrière
    own(0xfff3c4, 2);
    for (const [x0, x1, y0, y1] of [[-0.19, -0.13, 0.86, 1.34], [0.13, 0.19, 0.86, 1.34], [-0.1, 0.1, 0.9, 1.06]] as const) quad([x1, y0, -0.487], [x0, y0, -0.487], [x0, y1, -0.487], [x1, y1, -0.487]);
  };
  bag(true);
  close();

  // --- moyen
  for (const s of [-1, 1]) {
    tint(PANTS_C, 0, s);
    rings(s * 0.12, 3, [[0, 0.12, 0.15, 0.02], [0.44, 0.13, 0.14, 0], [0.84, 0.16, 0.17, 0]], false);
  }
  tint(CLOTH_C);
  rings(0, 4, [[0.76, 0.33, 0.23, 0], [1.2, 0.38, 0.24, 0], [1.46, 0.25, 0.17, 0]], true);
  tint(SKIN_C, 0, 0, 1);
  rings(0, 4, [[1.42, 0.16, 0.16, 0.01], [1.74, 0.24, 0.24, 0.01]], false);
  tint(HAIR_C, 0, 0, 1);
  rings(0, 4, [[1.6, 0.27, 0.23, -0.06], [1.87, 0.18, 0.18, -0.02]], true);
  for (const s of [-1, 1]) {
    tint(CLOTH_C, s);
    rings(s * 0.27, 3, [[0.74, 0.085, 0.085, 0], [1.41, 0.12, 0.12, 0]], false);
  }
  bag(false);
  close();

  // --- loin
  tint(PANTS_C);
  rings(0, 3, [[0, 0.22, 0.16, 0], [0.84, 0.28, 0.2, 0]], false);
  tint(CLOTH_C);
  rings(0, 4, [[0.8, 0.36, 0.22, 0], [1.46, 0.3, 0.18, 0]], false);
  tint(SKIN_C, 0, 0, 1);
  rings(0, 3, [[1.43, 0.2, 0.19, 0.02], [1.74, 0.25, 0.24, 0.02]], false);
  tint(HAIR_C, 0, 0, 1);
  rings(0, 3, [[1.6, 0.27, 0.24, -0.06], [1.87, 0.2, 0.18, -0.02]], true);
  tint(BAG_C, 0, 0, 2);
  rings(0, 4, [[0.82, 0.36, 0.2, -0.34], [1.42, 0.34, 0.18, -0.34]], true);
  close();

  const g = new THREE.BufferGeometry();
  g.userData.ranges = ranges;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 4));
  return g;
}

/** Horloge des personnages : temps de course (s), 1 = gestes normaux, moins = mouvements réduits. */
export interface EcoleClock {
  uT: { value: number };
  uCalm: { value: number };
}

const HEAD = /* glsl */ `
#include <common>
uniform float uT;
uniform float uCalm;
attribute vec4 aPart;
attribute vec4 iCloth;
attribute vec4 iPants;
attribute vec4 iHair;
attribute vec4 iSkin;
attribute vec4 iBag;
attribute vec4 iAnim; // geste, phase, tête, cartable
vec2 ekTurn( vec2 yz, float a ) {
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
  if ( aPart.w > 1.5 ) transformed = vec3( 0.0, 1.2, - 0.1 ) + ( transformed - vec3( 0.0, 1.2, - 0.14 ) ) * iAnim.w;
  else if ( aPart.w > 0.5 ) {
    transformed = vec3( 0.0, 1.42, 0.0 ) + ( transformed - vec3( 0.0, 1.42, 0.0 ) ) * iAnim.z;
    float look = 0.35 * sin( t * 0.7 ) * uCalm; // chacun regarde autour de soi
    transformed.xz = vec2( transformed.x * cos( look ) + transformed.z * sin( look ), - transformed.x * sin( look ) + transformed.z * cos( look ) );
  }
  float side = aPart.y;
  float leg = aPart.z;
  float beat = sin( t * 9.0 );
  if ( leg != 0.0 ) {
    vec2 q = vec2( transformed.y - 0.84, transformed.z );
    if ( pose == 3.0 ) {
      // assis : cuisse à l'horizontale, tibia vertical
      if ( transformed.y > 0.43 ) q = ekTurn( q, 1.5 );
      else { vec2 k = ekTurn( vec2( - 0.4, 0.0 ), 1.5 ); q = k + vec2( transformed.y - 0.44, transformed.z ); }
    }
    else if ( pose == 6.0 ) q = ekTurn( q, 1.35 );
    else if ( pose == 5.0 ) q = ekTurn( q, leg * 0.75 * beat );
    else if ( pose == 4.0 ) { q = ekTurn( q, 0.25 + 0.25 * leg * sin( t * 5.0 ) ); q.x += max( 0.0, leg * sin( t * 5.0 ) ) * 0.2; }
    else if ( pose == 10.0 && leg > 0.0 ) q = ekTurn( q, - 0.9 );
    transformed.y = q.x + 0.84;
    transformed.z = q.y;
  }
  if ( side != 0.0 ) {
    bool isR = side < 0.0; // la figure regarde +Z : sa droite est −X
    float pitch = 0.12, inward = 0.0;
    if ( pose == 1.0 ) { if ( isR ) { pitch = 2.75; inward = 0.45 * sin( t * 6.0 ) * uCalm; } }
    else if ( pose == 2.0 ) pitch = 2.6 + 0.35 * sin( t * 5.0 + side ) * uCalm;
    else if ( pose == 3.0 ) { pitch = 0.75 + 0.08 * sin( t * 0.9 ); inward = 0.3; }
    else if ( pose == 4.0 ) pitch = 2.35 + 0.4 * side * sin( t * 5.0 );
    else if ( pose == 5.0 ) pitch = - side * 0.8 * beat;
    else if ( pose == 6.0 ) pitch = 2.7;
    else if ( pose == 7.0 ) { pitch = isR ? 1.9 : 1.55; inward = 0.4; }
    else if ( pose == 8.0 ) { pitch = isR ? 1.85 + 0.3 * sin( t * 1.6 ) * uCalm : 0.9; inward = 0.35; }
    else if ( pose == 9.0 ) { pitch = isR ? 1.9 : 2.0 + 0.12 * sin( t * 3.0 ) * uCalm; inward = isR ? 0.0 : 0.62; }
    else if ( pose == 10.0 ) pitch = 1.5;
    vec3 sh = vec3( side * 0.27, 1.36, 0.0 );
    vec3 p = transformed - sh;
    p.yz = ekTurn( p.yz, pitch );
    float a = - side * inward, c = cos( a ), s = sin( a );
    transformed = sh + vec3( p.x * c + p.z * s, p.y, - p.x * s + p.z * c );
    if ( pose == 10.0 ) transformed.x += side * 0.12;
  }
  if ( pose < 3.0 || pose > 7.0 ) transformed.x += sin( t * 2.0 ) * 0.025 * transformed.y * uCalm;
  if ( pose == 2.0 ) transformed.y += abs( sin( t * 4.5 ) ) * 0.14 * uCalm;
}
`;

const TINT = /* glsl */ `
#include <color_vertex>
if ( aPart.x < 4.5 ) vColor.rgb = aPart.x < 0.5 ? iSkin.rgb : aPart.x < 1.5 ? iCloth.rgb : aPart.x < 2.5 ? iPants.rgb : aPart.x < 3.5 ? iHair.rgb : iBag.rgb;
`;

/** Distances (m) au bord d'un lot où l'on simplifie la silhouette, et portée : haute qualité, basse qualité. */
const LOD = { high: [24, 60, 130], low: [10, 32, 75] } as const;
/** Part de la foule dessinée en qualité basse. */
export const LOW_CROWD = 0.4;

export class EcoleFigures {
  private readonly base = silhouette();
  private readonly mat: THREE.MeshToonMaterial;

  constructor(readonly clock: EcoleClock) {
    const mat = createToonMaterial({ vertexColors: true });
    mat.name = 'ecole';
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = clock.uT;
      sh.uniforms.uCalm = clock.uCalm;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', HEAD).replace('#include <color_vertex>', TINT).replace('#include <begin_vertex>', BODY);
    };
    mat.customProgramCacheKey = () => 'ek-caventou-ecole';
    this.mat = mat;
  }

  /** Un lot. `few` : nombre dessiné en qualité basse (les premiers de la liste) ; `dynamic` : positions et gestes récrits à chaque image. */
  build(name: string, list: readonly Person[], few = Math.ceil(list.length * LOW_CROWD), dynamic = false): THREE.InstancedMesh {
    const g = new THREE.BufferGeometry();
    for (const k of Object.keys(this.base.attributes)) g.setAttribute(k, this.base.getAttribute(k));
    const ranges = this.base.userData.ranges as readonly Range[];
    g.setDrawRange(0, ranges[0][1]);
    const n = list.length;
    const c = new THREE.Color();
    const tint = (key: 'cloth' | 'pants' | 'hair' | 'skin' | 'bagColor'): THREE.InstancedBufferAttribute => {
      const a = new Uint8Array(n * 4);
      list.forEach((p, i) => {
        c.setHex(p[key]);
        a.set([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), 255], i * 4);
      });
      return new THREE.InstancedBufferAttribute(a, 4, true);
    };
    for (const [k, key] of [['iCloth', 'cloth'], ['iPants', 'pants'], ['iHair', 'hair'], ['iSkin', 'skin'], ['iBag', 'bagColor']] as const) g.setAttribute(k, tint(key));
    const anim = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    list.forEach((p, i) => anim.setXYZW(i, POSE[p.pose], p.phase, p.head, p.bag));
    g.setAttribute('iAnim', anim);
    const mesh = new THREE.InstancedMesh(g, this.mat, n);
    mesh.name = name;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    list.forEach((p, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(UP, p.yaw), new THREE.Vector3(p.scale, p.scale, p.scale))));
    if (dynamic) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      anim.setUsage(THREE.DynamicDrawUsage);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    mesh.computeBoundingSphere();
    const ball = mesh.boundingSphere!;
    ball.radius += dynamic ? 8 : 1.5;
    mesh.onBeforeRender = (renderer, _s, camera) => {
      const high = renderer.shadowMap.enabled;
      const e = camera.matrixWorld.elements;
      const d = Math.hypot(e[12] - ball.center.x * mesh.matrixWorld.elements[0], e[14] - ball.center.z) - ball.radius;
      const steps = high ? LOD.high : LOD.low;
      mesh.count = d > steps[2] ? 0 : high ? n : few;
      const r = ranges[d < steps[0] ? 0 : d < steps[1] ? 1 : 2];
      g.setDrawRange(r[0], r[1]);
    };
    mesh.onBeforeShadow = () => {
      mesh.count = n;
      g.setDrawRange(ranges[1][0], ranges[1][1]);
    };
    return mesh;
  }
}

// ---------------------------------------------------------------------------
// Ceux qui se déplacent : fonctions pures du temps de course
// ---------------------------------------------------------------------------

export interface Step {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pose: number;
}

const mod = (a: number, n: number): number => ((a % n) + n) % n;
const mix = (a: number, b: number, f: number): number => a + (b - a) * Math.max(0, Math.min(1, f));

const KID = 0.66;
/** Petite échelle ajoutée au sud de la tour, à côté du toboggan. */
export const LADDER = { x: TOWER.x - 0.72, foot: TOWER.z + 2.45, top: TOWER.z + 1.35 } as const;

/** Retour en courant du bas du toboggan au pied de l'échelle. */
const BACK: ReadonlyArray<readonly [number, number]> = [[TOWER.x + TOWER.slideX, TOWER.z + 7.1], [TOWER.x - 1.3, TOWER.z + 6.2], [TOWER.x - 1.5, TOWER.z + 4], [LADDER.x, LADDER.foot + 0.75]];
const BACK_LEN = BACK.slice(1).map(([x, z], i) => Math.hypot(x - BACK[i][0], z - BACK[i][1]));
const BACK_TOTAL = BACK_LEN.reduce((a, b) => a + b);

/** Toboggan en boucle : échelle, plateforme, glissade, retour en courant. Douze secondes, un départ toutes les trois. */
export const SLIDE_CYCLE = 12;
function slide(i: number, time: number, o: Step): void {
  const u = mod(time + i * 3, SLIDE_CYCLE);
  const sx = TOWER.x + TOWER.slideX;
  const z0 = TOWER.z + TOWER.half;
  if (u < 2.4) {
    const f = u / 2.4;
    o.x = LADDER.x;
    o.y = f * TOWER.floor;
    o.z = mix(LADDER.foot, LADDER.top, f);
    o.yaw = Math.PI;
    o.pose = POSE.climb;
  } else if (u < 3.8) {
    // sur la plateforme : un pas en avant, un pas de côté, demi-tour vers la glissière
    const f = (u - 2.4) / 1.4;
    o.x = mix(LADDER.x, sx, f * 2 - 0.6);
    o.y = TOWER.floor;
    o.z = f < 0.5 ? mix(LADDER.top, TOWER.z + 0.6, f * 2) : mix(TOWER.z + 0.6, z0 - 0.15, f * 2 - 1);
    o.yaw = Math.PI * (1 - Math.max(0, Math.min(1, f * 1.6 - 0.4)));
    o.pose = POSE.run;
  } else if (u < 6.1) {
    // assis, puis la glissade qui accélère
    const f = Math.max(0, (u - 4.3) / 1.8);
    const d = 5 * f * f * (1.6 - 0.6 * f);
    let k = 0;
    while (k + 2 < SLIDE.length && SLIDE[k + 1][0] < d) k++;
    const h = mix(SLIDE[k][1], SLIDE[k + 1][1], (d - SLIDE[k][0]) / (SLIDE[k + 1][0] - SLIDE[k][0]));
    o.x = sx;
    o.y = mix(TOWER.floor, seated(h + 0.06, KID), (u - 3.8) / 0.4);
    o.z = z0 - 0.15 + d;
    o.yaw = 0;
    o.pose = u < 3.95 ? POSE.idle : POSE.slide;
  } else if (u < 6.8) {
    const f = (u - 6.1) / 0.3;
    o.x = sx;
    o.y = mix(seated(0.44, KID), 0, f);
    o.z = mix(z0 + 4.85, BACK[0][1], f);
    o.yaw = 0;
    o.pose = f < 0.5 ? POSE.slide : POSE.cheer;
  } else if (u < 10.2) {
    let d = ((u - 6.8) / 3.4) * BACK_TOTAL;
    let k = 0;
    while (k < BACK_LEN.length - 1 && d > BACK_LEN[k]) d -= BACK_LEN[k++];
    const a = BACK[k];
    const b = BACK[k + 1];
    o.x = mix(a[0], b[0], d / BACK_LEN[k]);
    o.y = 0;
    o.z = mix(a[1], b[1], d / BACK_LEN[k]);
    o.yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
    o.pose = POSE.run;
  } else {
    o.x = LADDER.x;
    o.y = 0;
    o.z = mix(LADDER.foot + 0.75, LADDER.foot, (u - 11.5) / 0.5);
    o.yaw = Math.PI;
    o.pose = POSE.idle;
  }
}

/** Marelle dessinée au sol, du sud de la tour vers le bac rond ; `row` : pas d'une case (m). */
export const HOPSCOTCH = { x: -25.6, z: 143.6, row: 0.72, rows: 8 } as const;
export const HOP_CYCLE = 12;
function hopscotch(i: number, time: number, o: Step): void {
  const u = mod(time + i * (HOP_CYCLE / 2), HOP_CYCLE);
  const { x, z, row, rows } = HOPSCOTCH;
  const near = z - row / 2; // un saut = une case
  const far = near + (rows + 1) * row;
  o.y = 0;
  if (u < 5) {
    const h = u / (5 / (rows + 1));
    const k = Math.floor(h);
    const f = Math.min(1, (h - k) / 0.75);
    o.x = x;
    o.z = near + ((k + f) / (rows + 1)) * (far - near);
    o.y = 0.3 * 4 * f * (1 - f);
    o.yaw = 0;
    o.pose = POSE.hop;
  } else if (u < 5.8) {
    o.x = x;
    o.z = far;
    o.yaw = mix(0, Math.PI / 2, (u - 5.4) / 0.4);
    o.pose = POSE.cheer;
  } else if (u < 9.4) {
    // retour par le côté
    const f = (u - 5.8) / 3.6;
    const side = 1.25 * Math.min(1, f * 5, (1 - f) * 5);
    o.x = x + side;
    o.z = mix(far, near, f);
    o.yaw = f < 0.2 ? Math.PI * 0.75 : f > 0.8 ? -Math.PI * 0.75 : Math.PI;
    o.pose = POSE.run;
  } else {
    o.x = x;
    o.z = near;
    o.yaw = 0;
    o.pose = POSE.idle;
  }
}

/** Chat perché autour du bac rond : le dernier de la ronde est le chat. */
export const TAG = { x: -28.6, z: 156, r: 3.3, speed: 2.3 } as const;
const TAG_GAP = [0, 0.5, 1.05, 2.3] as const;
function tag(i: number, time: number, o: Step): void {
  const a = (time * TAG.speed) / TAG.r - TAG_GAP[i] + 0.12 * Math.sin(time * 0.9 + i * 2);
  const r = TAG.r + 0.25 * Math.sin(time * 0.7 + i * 1.7);
  o.x = TAG.x + r * Math.cos(a);
  o.y = 0;
  o.z = TAG.z + r * Math.sin(a);
  o.yaw = Math.atan2(-Math.sin(a), Math.cos(a));
  o.pose = POSE.run;
}

/** Panneau à prises de l'arche, côté jeux : montée, pause en haut, descente. */
export const CLIMB_CYCLE = 16;
const CLIMB_PATH = Array.from({ length: 9 }, (_, k) => panelAt(0.32 + 0.05 * k, 0.38));
function climb(i: number, time: number, o: Step): void {
  const u = mod(time + i * 6.5, CLIMB_CYCLE) / CLIMB_CYCLE;
  const f = u < 0.45 ? u / 0.45 : u < 0.55 ? 1 : u < 0.9 ? 1 - (u - 0.55) / 0.35 : 0;
  const h = f * (CLIMB_PATH.length - 1);
  const k = Math.min(CLIMB_PATH.length - 2, Math.floor(h));
  o.x = mix(CLIMB_PATH[k][0], CLIMB_PATH[k + 1][0], h - k);
  o.y = mix(CLIMB_PATH[k][1], CLIMB_PATH[k + 1][1], h - k) - 0.45;
  o.z = ARCH.z + (i ? 0.45 : -0.45);
  o.yaw = -Math.PI / 2;
  o.pose = f > 0.99 ? POSE.wave : POSE.climb;
}

const TRACKS: ReadonlyArray<readonly [(i: number, t: number, o: Step) => void, number]> = [
  [slide, 0], [slide, 1], [slide, 2], [slide, 3],
  [hopscotch, 0], [hopscotch, 1],
  [tag, 0], [tag, 1], [tag, 2], [tag, 3],
  [climb, 0], [climb, 1],
];
/** Nombre d'enfants qui se déplacent ; périodes à parcourir pour voir toute leur course. */
export const MOVERS = TRACKS.length;

/** Place de l'enfant `i` au temps de course `time`. N'alloue rien. */
export function moverAt(i: number, time: number, o: Step): Step {
  TRACKS[i][0](TRACKS[i][1], time, o);
  return o;
}

const UNIT = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();

export class Movers {
  readonly mesh: THREE.InstancedMesh;
  private readonly step: Step = { x: 0, y: 0, z: 0, yaw: 0, pose: 0 };
  private readonly anim: THREE.InstancedBufferAttribute;

  constructor(figures: EcoleFigures, rand: () => number) {
    const list = TRACKS.map((_, i): Person => {
      const s = moverAt(i, 0, this.step);
      return { ...child(rand, { x: s.x, y: s.y, z: s.z, yaw: s.yaw, pose: 'idle' }, false), scale: KID };
    });
    this.mesh = figures.build('caventou:ecole:jeux', list, list.length, true);
    this.anim = this.mesh.geometry.getAttribute('iAnim') as THREE.InstancedBufferAttribute;
  }

  /** Chaque image. N'alloue rien. */
  show(time: number): void {
    UNIT.setScalar(KID);
    for (let i = 0; i < MOVERS; i++) {
      const s = moverAt(i, time, this.step);
      this.mesh.setMatrixAt(i, _m.compose(_p.set(s.x, s.y, s.z), _q.setFromAxisAngle(UP, s.yaw), UNIT));
      this.anim.setX(i, s.pose);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.anim.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------
// Canetons
// ---------------------------------------------------------------------------

/** Caneton jaune, cartable compris ; regarde +z. */
function duckling(): THREE.BufferGeometry {
  const m = new Mass();
  const at = (x: number, y: number, z: number, sx: number, sy = sx, sz = sx): THREE.Matrix4 => new THREE.Matrix4().makeScale(sx, sy, sz).setPosition(x, y, z);
  const ball = new THREE.IcosahedronGeometry(1, 1);
  const cube = new THREE.BoxGeometry(1, 1, 1);
  m.add(ball, at(0, 0.24, 0, 0.17, 0.16, 0.22), 0xffd32e);
  m.add(ball, at(0, 0.5, 0.12, 0.145), 0xffdc4a);
  m.add(new THREE.ConeGeometry(0.075, 0.15, 4), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0.48, 0.3), 0xf2862a);
  m.add(new THREE.ConeGeometry(0.09, 0.18, 4), new THREE.Matrix4().makeRotationX(-2.2).setPosition(0, 0.32, -0.24), 0xffd32e);
  for (const s of [-1, 1]) {
    m.add(cube, at(s * 0.065, 0.55, 0.245, 0.035, 0.05, 0.03), 0x1b1b1f);
    m.add(cube, at(s * 0.08, 0.03, 0.05, 0.1, 0.06, 0.18), 0xf2862a);
  }
  m.add(cube, at(0, 0.34, -0.2, 0.26, 0.24, 0.13), 0xffffff); // cartable : teinte d'instance
  return plain(m);
}

export interface DuckWalk {
  /** Milieu du parcours, direction du trottoir (unitaire), demi-longueur et demi-écart des deux files (m). */
  x: number;
  z: number;
  dx: number;
  dz: number;
  half: number;
  gap: number;
}
const DUCK_SPEED = 0.55;
/** Entre deux rangs, entre les deux canetons d'un rang (m). */
const DUCK_ROW = 0.75;
const DUCK_PAIR = 0.19;
export const DUCKS = 12;

/** Caneton `i` sur sa boucle de trottoir : aller, demi-tour, retour. N'alloue rien. */
export function duckAt(w: DuckWalk, i: number, time: number, o: Step): Step {
  const turn = Math.PI * w.gap;
  const lap = 4 * w.half + 2 * turn;
  const d = mod(time * DUCK_SPEED - Math.floor(i / 2) * DUCK_ROW, lap);
  const r = w.gap + (i % 2 ? DUCK_PAIR : -DUCK_PAIR);
  let u: number;
  let v: number;
  let a: number; // cap, 0 = le long de `d`
  if (d < 2 * w.half) {
    u = d - w.half;
    v = r;
    a = 0;
  } else if (d < 2 * w.half + turn) {
    a = (d - 2 * w.half) / w.gap;
    u = w.half + Math.sin(a) * r;
    v = Math.cos(a) * r;
  } else if (d < 4 * w.half + turn) {
    u = w.half - (d - 2 * w.half - turn);
    v = -r;
    a = Math.PI;
  } else {
    a = Math.PI + (d - 4 * w.half - turn) / w.gap;
    u = -w.half + Math.sin(a) * r;
    v = Math.cos(a) * r;
  }
  // travers : vers la gauche de `d`
  o.x = w.x + w.dx * u + w.dz * v;
  o.z = w.z + w.dz * u - w.dx * v;
  o.y = 0.12 + 0.03 * Math.abs(Math.sin(time * 9 + i * 1.3));
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  o.yaw = Math.atan2(w.dx * ca - w.dz * sa, w.dz * ca + w.dx * sa);
  o.pose = Math.sin(time * 9 + i * 1.3) * 0.13; // dandinement (roulis)
  return o;
}

const _e = new THREE.Euler();

export class Ducklings {
  readonly mesh: THREE.InstancedMesh;
  calm = 1;
  private readonly step: Step = { x: 0, y: 0, z: 0, yaw: 0, pose: 0 };

  constructor(readonly walk: DuckWalk) {
    const mesh = new THREE.InstancedMesh(duckling(), createToonMaterial({ vertexColors: true }), DUCKS);
    mesh.name = 'caventou:ecole:canetons';
    const c = new THREE.Color();
    for (let i = 0; i < DUCKS; i++) mesh.setColorAt(i, c.setHex([0xffffff, 0xfff2f2, 0xf2f6ff][i % 3]));
    mesh.castShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh = mesh;
    this.show(0);
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(walk.x, 0.3, walk.z), walk.half + walk.gap + 1);
  }

  show(time: number): void {
    UNIT.setScalar(1.25);
    for (let i = 0; i < DUCKS; i++) {
      const s = duckAt(this.walk, i, time, this.step);
      this.mesh.setMatrixAt(i, _m.compose(_p.set(s.x, s.y, s.z), _q.setFromEuler(_e.set(0, s.yaw, s.pose * this.calm, 'YXZ')), UNIT));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
