/**
 * Berlin, nuit du 9 novembre 1989 — la foule en manteau, bonnet et écharpe. Un `InstancedMesh` par tronçon de rue, trois
 * niveaux de détail à la suite dans les mêmes tampons (`drawByDistance`), gestes calculés dans le vertex shader à partir du
 * temps de course. La figure regarde son +z, pieds à y = 0, 1,75 m ; tout le monde est inventé.
 *
 * Gestes : embrasser, hisser, danser, applaudir. Quand on lève les bras, ce sont toujours les deux.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';
import { drawByDistance, type ManifClock } from '../paris/manifFigures';

/** Gestes (valeur lue par le shader). */
export const ACT = { idle: 0, cheer: 1, dance: 2, walk: 3, hug: 4, sit: 5, reach: 6, climb: 7, hammer: 8, give: 9, play: 10, clap: 11, ring: 12, tap: 13 } as const;
export type Act = keyof typeof ACT;
/** Objets tenus dans la main droite (accordéon : contre la poitrine). */
export const ITEM = { none: 0, sparkler: 1, flowers: 2, cap: 3, cup: 4, hammer: 5, banana: 6, suitcase: 7, accordion: 8 } as const;
export type Item = keyof typeof ITEM;

export interface Berliner {
  x: number;
  y: number;
  z: number;
  yaw: number;
  act: Act;
  item: Item;
  /** 0 à 1. */
  phase: number;
  coat: number;
  scarf: number;
  /** Bonnet, ou cheveux si `bare`. */
  hat: number;
  bare: boolean;
  pants: number;
  skin: number;
  scale: number;
  /** Marche : demi-course (m). Ronde : rayon (m), la place étant alors le centre. */
  range: number;
  /** Scène à garder en qualité basse. */
  scene: boolean;
}

/** Hauteur (m) de l'assise d'une personne assise, à l'échelle 1. */
export const SEAT = 0.8;
/** Main droite d'une personne qui tient un objet devant elle (repère de la figure). */
export const HAND = { x: -0.27, y: 1.17, z: 0.43 } as const;
/** Ronde : un tour en (s). */
export const RING_TURN = 26;

const [SKIN, COAT, SCARF, HAT, PANTS, OWN] = [0, 1, 2, 3, 4, 5];
const SHOULDER = 1.36;
const ARM = 0.62;
/** Au-delà : pièce facultative (pompon), puis objets (`10 + ITEM`). */
const POMPON = 1;

type V3 = readonly [number, number, number];
type Ring = readonly [y: number, rx: number, rz: number, dz?: number];

function berlinerGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const part: number[] = [];
  const c = new THREE.Color(1, 1, 1);
  let P: readonly [number, number, number, number] = [COAT, 0, 0, 0];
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
  const rings = (cx: number, n: number, rows: readonly Ring[], top: boolean, cz = 0): void => {
    const at = (k: number, r: Ring): V3 => {
      const q = Math.PI / n + (k * Math.PI * 2) / n;
      return [cx + Math.sin(q) * r[1], r[0], cz + Math.cos(q) * r[2] + (r[3] ?? 0)];
    };
    for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < n; k++) quad(at(k, rows[i]), at(k + 1, rows[i]), at(k + 1, rows[i + 1]), at(k, rows[i + 1]));
    const r = rows[rows.length - 1];
    if (top) for (let k = 1; k + 1 < n; k++) quad(at(0, r), at(k, r), at(k + 1, r), null);
  };
  const tint = (channel: number, arm = 0, leg = 0, piece = 0): void => {
    P = [channel, arm, leg, piece];
    c.setRGB(1, 1, 1);
  };
  const own = (hex: number, piece = 0, arm = 0): void => {
    P = [OWN, arm, 0, piece];
    c.setHex(hex);
  };
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number): void => {
    const [X, Y, Z] = [sx / 2, sy / 2, sz / 2];
    const V = (i: number, j: number, k: number): V3 => [x + i * X, y + j * Y, z + k * Z];
    quad(V(-1, -1, 1), V(1, -1, 1), V(1, 1, 1), V(-1, 1, 1));
    quad(V(1, -1, -1), V(-1, -1, -1), V(-1, 1, -1), V(1, 1, -1));
    quad(V(1, -1, 1), V(1, -1, -1), V(1, 1, -1), V(1, 1, 1));
    quad(V(-1, -1, -1), V(-1, -1, 1), V(-1, 1, 1), V(-1, 1, -1));
    quad(V(-1, 1, 1), V(1, 1, 1), V(1, 1, -1), V(-1, 1, -1));
  };
  const ranges: Array<readonly [number, number]> = [];
  for (const level of [0, 1, 2]) {
    const start = pos.length / 3;
    const near = level === 0;
    const n = near ? 5 : 4;
    // jambes : pliables au genou (assis)
    for (const s of [-1, 1]) {
      tint(PANTS, 0, s);
      rings(s * 0.12, near ? 4 : 3, near ? [[0.06, 0.09, 0.1], [0.42, 0.1, 0.1], [0.8, 0.12, 0.12]] : level === 1 ? [[0, 0.1, 0.12], [0.42, 0.1, 0.1], [0.8, 0.12, 0.12]] : [[0, 0.1, 0.11], [0.8, 0.12, 0.12]], false);
      if (!near) continue;
      P = [OWN, 0, s, 0];
      c.setHex(0x3a2a22);
      rings(s * 0.12, 4, [[0, 0.12, 0.2, 0.05], [0.11, 0.1, 0.15, 0.03]], true);
    }
    // manteau
    tint(COAT);
    rings(0, n, level === 2 ? [[0.6, 0.3, 0.23], [1.46, 0.24, 0.17]] : level === 1 ? [[0.6, 0.3, 0.23], [1.22, 0.31, 0.21], [1.46, 0.2, 0.15]] : [[0.6, 0.3, 0.23], [0.96, 0.25, 0.19], [1.22, 0.31, 0.21], [1.46, 0.2, 0.15]], true);
    if (near) {
      own(0xf0dcae); // boutons
      for (const y of [0.86, 1.04, 1.2]) quad([-0.025, y, 0.215], [0.025, y, 0.215], [0.025, y + 0.05, 0.218], [-0.025, y + 0.05, 0.218]);
    }
    // écharpe
    if (level < 2) {
      tint(SCARF);
      rings(0, n, [[1.4, 0.21, 0.19], [1.52, 0.17, 0.17]], false);
      quad([0.03, 1.02, 0.24], [0.15, 1.02, 0.23], [0.15, 1.46, 0.2], [0.03, 1.46, 0.2]);
    }
    // tête
    tint(SKIN);
    rings(0, n, near ? [[1.45, 0.11, 0.11], [1.57, 0.19, 0.18, 0.01], [1.76, 0.18, 0.175]] : [[1.46, 0.15, 0.15], [1.74, 0.19, 0.18]], false);
    if (near) {
      own(0x1b1b1f);
      for (const s of [-1, 1]) quad([s * 0.075 - 0.027, 1.61, 0.178], [s * 0.075 + 0.027, 1.61, 0.178], [s * 0.075 + 0.027, 1.69, 0.178], [s * 0.075 - 0.027, 1.69, 0.178]);
    }
    if (near) {
      c.setHex(0xa33a30); // grand sourire
      quad([-0.035, 1.51, 0.174], [0.035, 1.51, 0.174], [0.08, 1.565, 0.18], [-0.08, 1.565, 0.18]);
    }
    tint(HAT);
    rings(0, n, near ? [[1.63, 0.2, 0.17, -0.045], [1.76, 0.215, 0.205, -0.01], [1.9, 0.12, 0.12, -0.01]] : [[1.68, 0.22, 0.2, -0.02], [1.9, 0.13, 0.13, -0.01]], true);
    if (near) {
      tint(SCARF, 0, 0, POMPON);
      rings(0, 4, [[1.88, 0.05, 0.05], [1.95, 0.09, 0.09], [2.02, 0.04, 0.04]], true);
    }
    // bras : le shader les fait tourner autour de l'épaule
    for (const s of [-1, 1]) {
      tint(COAT, s);
      if (level === 2) {
        const x = s * 0.27;
        quad([x - 0.09, SHOULDER, 0], [x, SHOULDER - ARM, 0], [x + 0.09, SHOULDER, 0], null);
        quad([x + 0.09, SHOULDER, 0], [x, SHOULDER - ARM, 0], [x - 0.09, SHOULDER, 0], null);
        continue;
      }
      const k = near ? 4 : 3;
      rings(s * 0.27, k, [[SHOULDER - ARM + 0.12, 0.08, 0.08], [SHOULDER + 0.06, 0.11, 0.11]], true);
      tint(SKIN, s);
      rings(s * 0.27, k, [[SHOULDER - ARM, 0.06, 0.06], [SHOULDER - ARM + 0.13, 0.07, 0.07]], false);
    }
    if (!near) {
      ranges.push([start, pos.length / 3 - start]);
      continue;
    }
    // objets, posés au bout du bras droit (l'origine est la main)
    const hand = (item: number, hex: number): void => own(hex, 10 + item, -1);
    hand(ITEM.sparkler, 0x8a8f98);
    box(0, 0.2, 0.02, 0.025, 0.4, 0.025);
    hand(ITEM.flowers, 0x4f8a3f);
    rings(0, 4, [[-0.12, 0.03, 0.03], [0.14, 0.13, 0.13]], false);
    for (const [i, [x, z]] of ([[-0.08, 0], [0.08, 0.05], [0, -0.07]] as const).entries()) {
      c.setHex([0xff5a6e, 0xffd23f, 0xffffff, 0xff9fc4][i]);
      rings(x, 4, [[0.1, 0.1, 0.1], [0.24, 0.03, 0.03]], false, z);
    }
    hand(ITEM.cap, 0x5f7a6a);
    rings(0, 5, [[-0.05, 0.16, 0.16], [0.04, 0.2, 0.2], [0.07, 0.14, 0.14]], true);
    c.setHex(0x2a3238);
    quad([-0.12, -0.05, 0.12], [0.12, -0.05, 0.12], [0.1, -0.07, 0.24], [-0.1, -0.07, 0.24]);
    hand(ITEM.cup, 0xe2574a);
    rings(0, 4, [[-0.06, 0.055, 0.055], [0.1, 0.07, 0.07]], true);
    hand(ITEM.hammer, 0x9a6a3a);
    box(0, 0, 0.12, 0.035, 0.035, 0.32);
    c.setHex(0x59616b);
    box(0, 0, 0.27, 0.07, 0.17, 0.08);
    hand(ITEM.banana, 0xffd93b);
    quad([-0.03, -0.12, 0.05], [0.03, -0.12, 0.05], [0.035, 0.02, 0.1], [-0.035, 0.02, 0.1]);
    quad([-0.035, 0.02, 0.1], [0.035, 0.02, 0.1], [0.02, 0.17, 0.04], [-0.02, 0.17, 0.04]);
    quad([0.03, -0.12, 0.04], [-0.03, -0.12, 0.04], [-0.035, 0.02, 0.06], [0.035, 0.02, 0.06]);
    quad([0.035, 0.02, 0.06], [-0.035, 0.02, 0.06], [-0.02, 0.17, 0.03], [0.02, 0.17, 0.03]);
    hand(ITEM.suitcase, 0x9a5a34);
    box(0, -0.24, 0, 0.18, 0.38, 0.56);
    c.setHex(0xf0dcae);
    box(0, -0.24, 0.13, 0.19, 0.39, 0.05);
    {
      own(0xc8302a, 10 + ITEM.accordion);
      box(-0.24, 1.12, 0.34, 0.12, 0.42, 0.24);
      box(0.24, 1.12, 0.34, 0.12, 0.42, 0.24);
      c.setHex(0xfbf3de);
      box(0, 1.12, 0.34, 0.36, 0.36, 0.2);
    }
    ranges.push([start, pos.length / 3 - start]);
  }
  const g = new THREE.BufferGeometry();
  g.userData.ranges = ranges;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor.map((v) => Math.round(v * 127))), 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(col.map((v) => Math.round(v * 255))), 3, true));
  g.setAttribute('aPart', new THREE.BufferAttribute(new Int8Array(part), 4));
  return g;
}

const HEAD = /* glsl */ `
#include <common>
uniform float uT;
uniform float uCalm;
uniform float uFin;
attribute vec4 aPart; // couleur, bras, jambe, pièce facultative
attribute vec3 iCoat;
attribute vec3 iScarf;
attribute vec3 iHat;
attribute vec3 iPants;
attribute vec3 iSkin;
attribute vec4 iAct; // geste, phase, demi-course ou rayon, objet (négatif : tête nue)
vec3 ekPitch( vec3 p, float a ) { float c = cos( a ), s = sin( a ); return vec3( p.x, p.y * c + p.z * s, - p.y * s + p.z * c ); }
vec3 ekTurn( vec3 p, float a ) { float c = cos( a ), s = sin( a ); return vec3( p.x * c + p.z * s, p.y, - p.x * s + p.z * c ); }
vec3 ekRoll( vec3 p, float a ) { float c = cos( a ), s = sin( a ); return vec3( p.x * c - p.y * s, p.x * s + p.y * c, p.z ); }
`;
const NORMAL = /* glsl */ `
#include <beginnormal_vertex>
bool ekWalks = iAct.x > 2.5 && iAct.x < 3.5;
float ekWay = fract( iAct.y + uT * 1.2 / max( iAct.z * 4.0, 0.1 ) ) * 4.0; // aller (0 à 2) puis retour
float ekBack = ekWalks && ekWay > 2.0 ? - 1.0 : 1.0;
float ekSpin = iAct.x > 11.5 && iAct.x < 12.5 ? uT * 6.2831853 / ${RING_TURN.toFixed(1)} : iAct.x > 1.5 && iAct.x < 2.5 ? 0.6 * sin( uT * 1.7 + iAct.y * 43.0 ) * uCalm : 0.0;
objectNormal.xz *= ekBack;
objectNormal = ekTurn( objectNormal, ekSpin );
`;
const MOVE = /* glsl */ `
#include <begin_vertex>
{
  float act = floor( iAct.x + 0.5 );
  float t = uT + iAct.y * 43.0;
  float item = floor( abs( iAct.w ) + 0.5 );
  float side = aPart.y;
  bool right = side < 0.0;
  float pitch = 0.1, inward = 0.0, len = 1.0, spread = 0.0, hop = 0.0, lean = 0.0;
  bool sits = act == 5.0 || act == 10.0;
  // la foule choisie lève les bras au dernier tour
  float glee = uFin * step( fract( iAct.y * 7.3 ), 0.65 );
  if ( act == 0.0 ) { pitch = mix( 0.1, 2.6 + 0.25 * sin( t * 5.0 ) * uCalm, item > 0.5 ? 0.0 : glee ); hop = glee * 0.09 * abs( sin( t * 5.0 ) ); }
  else if ( act == 1.0 ) { pitch = 2.6 + 0.3 * sin( t * 5.0 ) * uCalm; hop = 0.12 * abs( sin( t * 5.0 ) ); }
  else if ( act == 2.0 ) { pitch = 2.3 + 0.4 * sin( t * 3.4 + side * 0.5 ) * uCalm; inward = - 0.3; hop = 0.12 * abs( sin( t * 3.4 ) ); }
  else if ( act == 3.0 ) pitch = 0.1 + side * 0.45 * sin( t * 7.5 );
  else if ( act == 4.0 ) { pitch = 1.42 + 0.06 * sin( t * 2.6 ) * uCalm; inward = 0.62; len = 0.95; lean = 0.09; }
  else if ( act == 5.0 ) { float up = step( 0.62, fract( iAct.y * 3.7 ) ); pitch = mix( 0.35, 2.45 + 0.3 * sin( t * 4.0 ) * uCalm, max( up, glee ) ); }
  else if ( act == 6.0 ) { lean = 0.95 + 0.1 * sin( t * 1.5 ) * uCalm; pitch = 0.75 + 0.18 * sin( t * 1.5 ) * uCalm; inward = 0.25; len = 1.12; }
  else if ( act == 7.0 ) { pitch = 2.85 + 0.12 * sin( t * 1.5 ) * uCalm; inward = 0.1; len = 1.08; lean = 0.12; hop = 0.16 * max( 0.0, sin( t * 1.5 ) ); }
  else if ( act == 8.0 ) { pitch = right ? 1.35 + 0.42 * sin( t * 4.0 ) : 1.1; len = 0.9; lean = 0.1; }
  else if ( act == 9.0 ) { pitch = right ? 1.35 + 0.08 * sin( t * 2.0 ) * uCalm : 0.5; len = 0.9; lean = 0.12; }
  else if ( act == 10.0 ) { pitch = 0.95; len = 0.62; inward = 0.1 - 0.16 * sin( t * 2.2 ); }
  else if ( act == 11.0 ) { pitch = 1.35; len = 0.8; inward = 0.32 + 0.2 * sin( t * 7.0 ) * uCalm; }
  else if ( act == 12.0 ) { spread = 1.15; hop = 0.12 * abs( sin( t * 3.0 ) ); }
  else { pitch = right ? 0.95 + 0.2 * sin( t * 5.0 ) * uCalm : 0.3; lean = 0.16; }
  // objet tenu devant soi
  if ( right && item > 0.5 && item < 6.5 && ( act == 0.0 || act == 1.0 || act == 5.0 ) ) { pitch = 1.15 + 0.07 * sin( t * 1.8 ) * uCalm; len = 0.75; inward = 0.0; }

  float piece = aPart.w;
  if ( piece > 0.5 && piece < 1.5 && iAct.w < 0.0 ) transformed = vec3( 0.0, 1.8, 0.0 );
  if ( piece > 9.5 && abs( piece - 10.0 - item ) > 0.5 ) transformed = vec3( 0.0, 1.2, 0.0 );
  else if ( piece > 17.5 ) { // accordéon : le soufflet respire
    transformed.x *= 1.0 + 0.35 * sin( t * 2.2 );
  } else if ( piece > 9.5 ) {
    vec3 q = transformed;
    if ( item > 4.5 && item < 5.5 ) q = ekPitch( q, pitch - 1.35 );
    transformed = vec3( - 0.27, 1.36, 0.0 ) + ekTurn( ekPitch( vec3( 0.0, - 0.62 * len, 0.0 ), pitch ), inward ) + q;
  } else if ( side != 0.0 ) {
    vec3 sh = vec3( side * 0.27, 1.36, 0.0 );
    vec3 q = transformed - sh;
    q.y *= len;
    transformed = sh + ekTurn( ekRoll( ekPitch( q, pitch ), side * spread ), - side * inward );
  }
  if ( sits && aPart.z != 0.0 ) { // cuisses à l'horizontale, mollets qui balancent
    float d = 0.8 - transformed.y;
    float swing = act == 10.0 ? 0.0 : 0.12 * sin( t * 2.1 + aPart.z * 1.3 ) * uCalm;
    float shin = max( 0.0, d - 0.38 );
    transformed.y = 0.8 - shin + ( transformed.z ) * step( d, 0.38 );
    transformed.z = transformed.z * step( 0.38, d ) + min( d, 0.38 ) + shin * swing;
  }
  if ( act == 6.0 ) { // à genoux au bord du Mur
    transformed.y = max( 0.0, transformed.y - 0.36 );
    if ( aPart.z != 0.0 ) transformed.y *= 0.6;
  }
  if ( lean != 0.0 && transformed.y > 0.5 ) {
    vec3 hip = vec3( 0.0, act == 6.0 ? 0.44 : 0.8, 0.0 );
    vec3 q = transformed - hip;
    if ( q.y > 0.0 || aPart.z == 0.0 ) transformed = hip + ekPitch( q, - lean );
  }
  if ( ekWalks ) {
    transformed.z += aPart.z * 0.2 * sin( t * 7.5 );
    transformed.y += abs( sin( t * 7.5 ) ) * 0.03;
    transformed.xz *= ekBack;
    transformed.z += ( ekWay < 2.0 ? ekWay - 1.0 : 3.0 - ekWay ) * iAct.z;
  } else if ( ! sits ) {
    if ( act == 2.0 || act == 12.0 ) transformed.y += max( 0.0, aPart.z * sin( t * 3.4 ) ) * 0.12;
    transformed.x += sin( t * 1.6 ) * 0.02 * transformed.y * uCalm;
    transformed.y += hop * uCalm;
  } else transformed.x += sin( t * 1.6 ) * 0.03 * max( 0.0, transformed.y - 0.8 ) * uCalm;
  if ( act == 12.0 ) transformed.z -= iAct.z;
  transformed = ekTurn( transformed, ekSpin );
}
`;

export interface NightClock extends ManifClock {
  uFin: { value: number };
}

/** Fabrique de lots : un matériau et une géométrie pour toute la foule. */
export class BerlinerKit {
  private readonly base = berlinerGeometry();
  private readonly mat: THREE.MeshToonMaterial;

  constructor(clock: NightClock) {
    const mat = createToonMaterial({ vertexColors: true });
    mat.name = 'berlinois';
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uT: clock.uT, uCalm: clock.uCalm, uFin: clock.uFin });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', HEAD)
        .replace('#include <color_vertex>', '#include <color_vertex>\nif ( aPart.x < 4.5 ) vColor.rgb = aPart.x < 0.5 ? iSkin : aPart.x < 1.5 ? iCoat : aPart.x < 2.5 ? iScarf : aPart.x < 3.5 ? iHat : iPants;')
        .replace('#include <beginnormal_vertex>', NORMAL)
        .replace('#include <begin_vertex>', MOVE);
      // lampes et projecteurs partout : chacun garde ses couleurs dans la nuit
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vec3( 0.42, 0.33, 0.24 );');
    };
    mat.customProgramCacheKey = () => 'ek-berlinois';
    this.mat = mat;
  }

  /** Un lot ; `low` : part de la foule gardée en qualité basse (les scènes y restent) ; `half` : demi-longueur du lot (m). */
  build(name: string, people: readonly Berliner[], low = 0.4, view = 150, half = 0): THREE.InstancedMesh {
    const g = new THREE.BufferGeometry();
    for (const k of Object.keys(this.base.attributes)) g.setAttribute(k, this.base.getAttribute(k));
    g.userData.ranges = this.base.userData.ranges;
    const near = (g.userData.ranges as ReadonlyArray<readonly [number, number]>)[0];
    g.setDrawRange(near[0], near[1]);
    // scènes d'abord, puis la foule mélangée : n'en dessiner que le début l'éclaircit partout pareil
    const list = people.map((p, i) => ({ p, k: p.scene ? -1 : (i * 0.618034) % 1 })).sort((a, b) => a.k - b.k).map(({ p }) => p);
    const n = list.length;
    const mesh = new THREE.InstancedMesh(g, this.mat, n);
    mesh.name = name;
    const buf = { iCoat: new Uint8Array(n * 3), iScarf: new Uint8Array(n * 3), iHat: new Uint8Array(n * 3), iPants: new Uint8Array(n * 3), iSkin: new Uint8Array(n * 3) };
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
      put(buf.iCoat, i, p.coat);
      put(buf.iScarf, i, p.scarf);
      put(buf.iHat, i, p.hat);
      put(buf.iPants, i, p.pants);
      put(buf.iSkin, i, p.skin);
      act.set([ACT[p.act], p.phase, p.range, p.bare ? -Math.max(0.1, ITEM[p.item]) : ITEM[p.item]], i * 4);
    });
    for (const [k, a] of Object.entries(buf)) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, 3, true));
    g.setAttribute('iAct', new THREE.InstancedBufferAttribute(act, 4));
    mesh.computeBoundingSphere();
    if (mesh.boundingSphere) mesh.boundingSphere.radius += 6;
    const scenes = list.filter((p) => p.scene).length;
    drawByDistance(mesh, scenes + Math.ceil((n - scenes) * low), half, view);
    return mesh;
  }
}
