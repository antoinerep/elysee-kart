/**
 * Bruxelles, « Tapis de fleurs » — ce qui bouge : géants d'osier (inventés pour le jeu), abeilles, arrosoirs suspendus,
 * outils portés, fleur du jardinier et eau. Un maillage instancié par famille ; les mouvements sont calculés dans le
 * vertex shader à partir du temps de course.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';
import { PropKit } from '../londres/kit';
import { type Person, SardineFigures } from '../marseille/sardineChars';
import { BLOOM, BLOOMS, flowerBall, type FleursClock, LEAF, pompon } from './fleursMotif';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

/** Géométrie à plusieurs rôles : chaque morceau porte quatre valeurs lues par le shader. */
class Parts {
  readonly kit = new PropKit();
  private readonly marks: Array<{ a: number; b: number; v: readonly number[] }> = [];
  add(v: readonly number[], fn: (k: PropKit) => void): void {
    const a = this.kit.batch.vertices;
    fn(this.kit);
    this.marks.push({ a, b: this.kit.batch.vertices, v });
  }
  build(name: string, size: number): THREE.BufferGeometry {
    const g = this.kit.build();
    const out = new Float32Array(g.getAttribute('position').count * size);
    for (const { a, b, v } of this.marks) for (let i = a; i < b; i++) out.set(v, i * size);
    g.setAttribute(name, new THREE.BufferAttribute(out, size));
    return g;
  }
}

function toon(key: string, clock: Record<string, { value: unknown }>, head: string, normal: string, body: string, color = ''): THREE.MeshToonMaterial {
  const mat = createToonMaterial({ vertexColors: true, side: THREE.FrontSide });
  mat.name = key;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, clock);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uT;\nuniform float uCalm;\nuniform float uFree;\n${head}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${normal}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${body}`)
      .replace('#include <color_vertex>', `#include <color_vertex>\n${color}`);
  };
  mat.customProgramCacheKey = () => `ek-bruxelles-${key}`;
  return mat;
}

const TURN = /* glsl */ `
vec2 flTurn( vec2 p, float a ) { float c = cos( a ), s = sin( a ); return vec2( p.x * c + p.y * s, - p.x * s + p.y * c ); }
`;

// ---------------------------------------------------------------------------
// Géants d'osier
// ---------------------------------------------------------------------------

/** Rayon (m) balayé par un géant, bras et salut compris. */
export const GIANT_RADIUS = 2.6;
export interface Giant {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Coiffe : 1 tulipe, 2 tournesol, 3 pot de fleurs. */
  head: 1 | 2 | 3;
  tone: number;
  trim: number;
  scale: number;
}

function giantGeometry(): THREE.BufferGeometry {
  const P = new Parts();
  const straw = [0xe0b46a, 0xc08a42].map((c) => new THREE.Color(c));
  const plain = [new THREE.Color(0xffffff), new THREE.Color(0xe6e6e6)];
  /** Vannerie : damier de deux tons ; rangées [y, rayon]. */
  const weave = (k: PropKit, rows: ReadonlyArray<readonly [number, number]>, tones: readonly THREE.Color[], n = 12): void => {
    const at = (i: number, [y, r]: readonly [number, number]): THREE.Vector3 => V(Math.sin((i / n) * 6.2832) * r, y, Math.cos((i / n) * 6.2832) * r * 0.92);
    for (let j = 0; j + 1 < rows.length; j++)
      for (let i = 0; i < n; i++) {
        const [a, b, c, d] = [at(i, rows[j]), at(i + 1, rows[j]), at(i + 1, rows[j + 1]), at(i, rows[j + 1])];
        k.batch.quad(a, b, c, d, tones[(i + j) % 2], a.clone().add(b).setY(0.3));
      }
  };
  P.add([0, 0, 0, 0], (k) => {
    weave(k, [[0.35, 1.5], [0.85, 1.48], [1.35, 1.38]], straw);
    weave(k, [[4.35, 0.62], [4.7, 0.3], [4.8, 0.28]], straw);
    for (const s of [-1, 1]) k.box(s * 0.45, 0, 0.1, 0.4, 0.4, 0.75, 0x6a4a2c);
    // visage : grands yeux, pommettes, sourire
    k.prim('dome', 0, 5.4, 0, 0.72, 0.76, 0.7, 0xf0cf94);
    k.prim('dome', 0, 5.4, 0, 0.72, 0.66, 0.7, 0xf0cf94, 0, undefined, Math.PI);
    for (const s of [-1, 1]) {
      k.prim('circle', s * 0.27, 5.55, 0.7, 0.17, 0.2, 1, 0xffffff);
      k.prim('circle', s * 0.25, 5.54, 0.72, 0.09, 0.12, 1, 0x2b1d14);
      k.prim('circle', s * 0.45, 5.27, 0.66, 0.13, 0.1, 1, 0xff8f8f, s * 0.4);
    }
    k.prim('cone4', 0, 5.4, 0.76, 0.1, 0.24, 0.12, 0xd99a5a, 0, undefined, 0.4);
    for (let i = -2; i <= 2; i++) k.prim('box', i * 0.11, 5.12 + i * i * 0.022, 0.69 - i * i * 0.012, 0.13, 0.07, 0.05, 0x9a2f2f, 0, undefined, 0, i * 0.3);
  });
  P.add([1, 0, 0, 0], (k) => {
    weave(k, [[1.35, 1.38], [2, 1.2], [2.6, 0.96], [3.05, 0.78]], plain);
    weave(k, [[3.05, 0.78], [3.7, 0.9], [4.35, 0.62]], plain);
  });
  P.add([2, 0, 0, 0], (k) => {
    k.prim('torus', 0, 3.05, 0, 0.84, 0.8, 2, 0xffffff, 0, undefined, Math.PI / 2);
    for (let i = 0; i < 10; i++) pompon(k, Math.sin(i * 0.628) * 1.42, 1.35, Math.cos(i * 0.628) * 1.32, 0.24, 0xffffff);
    for (let i = 0; i < 3; i++) pompon(k, 0, 3.45 + i * 0.32, 0.86 - i * 0.05, 0.1, 0xffffff);
  });
  for (const s of [-1, 1]) {
    P.add([1, s, 0, 0], (k) => k.beam(V(s * 0.78, 4.2, 0), V(s * 1.15, 3.1, 0.1), 0.24, 0xffffff, true));
    P.add([0, s, 0, 0], (k) => {
      k.beam(V(s * 1.15, 3.1, 0.1), V(s * 1.25, 2.5, 0.25), 0.18, 0xe0b46a, true);
      pompon(k, s * 1.26, 2.35, 0.28, 0.27, 0xf0cf94);
    });
  }
  // coiffes
  P.add([2, 0, 1, 0], (k) => {
    for (let i = 0; i < 6; i++) k.prim('cone4', Math.sin(i * 1.047) * 0.5, 6.35, Math.cos(i * 1.047) * 0.5, 0.36, 1.35, 0.3, i % 2 ? 0xffffff : 0xe4e4e4, i * 1.047, undefined, 0.16);
  });
  P.add([0, 0, 2, 0], (k) => {
    for (let i = 0; i < 14; i++) k.prim('cone4', Math.sin(i * 0.4488) * 1.02, 5.44 + Math.cos(i * 0.4488) * 1.04, 0.1, 0.2, 0.75, 0.1, i % 2 ? 0xffcb2e : 0xff9a24, 0, undefined, 0, -i * 0.4488);
    k.prim('cyl8', 0, 5.44, -0.05, 0.86, 0.16, 0.86, 0x7a4a24, 0, undefined, Math.PI / 2);
  });
  P.add([0, 0, 3, 0], (k) => {
    k.prim('cone8', 0, 6.35, 0, 0.8, 1.7, 0.8, 0xc8643c, 0, undefined, Math.PI);
    k.cyl(0, 6.5, 0, 0.72, 0.26, 0xdf7a4c);
    for (let i = 0; i < 7; i++) pompon(k, i ? Math.sin(i * 1.047) * 0.48 : 0, i ? 6.95 : 7.35, i ? Math.cos(i * 1.047) * 0.48 : 0, 0.34, BLOOMS[i % 6]);
  });
  return P.build('aPart', 4);
}

export function buildGiants(clock: FleursClock, list: readonly Giant[]): THREE.InstancedMesh {
  const g = giantGeometry();
  const tone = new Float32Array(list.length * 3);
  const trim = new Float32Array(list.length * 3);
  const look = new Float32Array(list.length * 2);
  const c = new THREE.Color();
  list.forEach((q, i) => {
    c.setHex(q.tone).toArray(tone, i * 3);
    c.setHex(q.trim).toArray(trim, i * 3);
    look.set([(i * 0.37) % 1, q.head], i * 2);
  });
  g.setAttribute('iTone', new THREE.InstancedBufferAttribute(tone, 3));
  g.setAttribute('iTrim', new THREE.InstancedBufferAttribute(trim, 3));
  g.setAttribute('iLook', new THREE.InstancedBufferAttribute(look, 2));
  const mat = toon('geants', { ...clock }, `
attribute vec4 aPart; // teinte, bras, coiffe
attribute vec3 iTone;
attribute vec3 iTrim;
attribute vec2 iLook;
${TURN}
float flYaw() { return 0.6 * uCalm * sin( uT * 1.1 + iLook.x * 6.2831 ); }
`, 'objectNormal.xz = flTurn( objectNormal.xz, flYaw() );', `
{
  float t = uT * 2.2 + iLook.x * 6.2831;
  if ( aPart.z > 0.5 && abs( aPart.z - iLook.y ) > 0.5 ) transformed = vec3( 0.0, 3.0, 0.0 );
  if ( aPart.y != 0.0 ) {
    // bras : balancés, puis levé pour saluer au dernier tour
    vec2 q = vec2( ( transformed.x - aPart.y * 0.78 ) * aPart.y, transformed.y - 4.2 );
    float up = 0.45 + 0.4 * sin( t + aPart.y ) * uCalm;
    if ( aPart.y > 0.0 ) up = mix( up, 2.35 + 0.35 * sin( uT * 5.0 + iLook.x * 6.0 ) * uCalm, uFree );
    q = vec2( q.x * cos( up ) - q.y * sin( up ), q.x * sin( up ) + q.y * cos( up ) );
    transformed.x = aPart.y * ( 0.78 + q.x );
    transformed.y = 4.2 + q.y;
  }
  float roll = 0.07 * sin( t ) * uCalm;
  transformed.xy = flTurn( transformed.xy, roll );
  // révérence du dernier tour
  float bow = uFree * ( 0.16 + 0.14 * sin( uT * 1.7 + iLook.x * 6.2831 ) * uCalm );
  vec2 b = flTurn( vec2( transformed.z, transformed.y - 0.8 ), bow );
  transformed.z = b.x; transformed.y = b.y + 0.8;
  transformed.xz = flTurn( transformed.xz, flYaw() );
  transformed.y += abs( sin( t ) ) * 0.28 * uCalm;
}
`, 'if ( aPart.x > 0.5 ) vColor.rgb *= aPart.x < 1.5 ? iTone : iTrim;');
  const mesh = new THREE.InstancedMesh(g, mat, list.length);
  mesh.name = 'bruxelles:fleurs:geants';
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  list.forEach((o, i) => mesh.setMatrixAt(i, m.compose(V(o.x, o.y, o.z), q.setFromAxisAngle(UP, o.yaw), V(o.scale, o.scale, o.scale))));
  mesh.computeBoundingSphere();
  mesh.boundingSphere!.radius += 1.5;
  return mesh;
}

// ---------------------------------------------------------------------------
// Abeilles géantes
// ---------------------------------------------------------------------------

/** Centre de la ronde, rayon (m), vitesse (rad/s). */
export interface Bee {
  x: number;
  y: number;
  z: number;
  r: number;
  speed: number;
}
/** Demi-longueur d'une abeille (m). */
export const BEE_BODY = 1.6;

export function buildBees(clock: FleursClock, list: readonly Bee[]): THREE.InstancedMesh {
  const P = new Parts();
  P.add([0], (k) => {
    const n = 8;
    const rows = [[-1.35, 0.05], [-1, 0.55], [-0.55, 0.82], [-0.05, 0.9], [0.45, 0.78], [0.8, 0.5]] as const;
    const at = (i: number, [z, r]: readonly [number, number]): THREE.Vector3 => V(Math.sin((i / n) * 6.2832) * r, Math.cos((i / n) * 6.2832) * r, z);
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) k.batch.quad(at(i, rows[j]), at(i + 1, rows[j]), at(i + 1, rows[j + 1]), at(i, rows[j + 1]), new THREE.Color(j % 2 ? 0xffcb2e : 0x2b2230), at(i, rows[j]).add(at(i + 1, rows[j + 1])).setZ(0));
    k.prim('dome', 0, 0.05, 0.75, 0.62, 0.62, 0.6, 0xffcb2e, 0, undefined, Math.PI / 2);
    for (const s of [-1, 1]) {
      k.prim('dome', s * 0.32, 0.2, 1.12, 0.22, 0.16, 0.26, 0x2b2230, s * 0.5, undefined, Math.PI / 2);
      k.beam(V(s * 0.18, 0.55, 1), V(s * 0.4, 1.05, 1.25), 0.06, 0x2b2230);
      pompon(k, s * 0.4, 1.08, 1.27, 0.12, 0x2b2230);
      // paniers à pollen
      pompon(k, s * 0.5, -0.8, 0.1, 0.24, 0xff9a24);
    }
  });
  for (const s of [-1, 1])
    P.add([s], (k) => {
      const c = new THREE.Color(0xe8f6ff);
      for (const [x0, z0, z1, x1] of [[0.35, -0.15, 0.6, 1.9], [0.35, -0.75, -0.15, 1.45]] as const)
        for (const f of [1, -1]) k.batch.quad(V(s * x0, 0.72, (z0 + z1) / 2 - 0.1), V(s * x1 * 0.75, 0.78, z0), V(s * x1, 0.8, (z0 + z1) / 2), V(s * x1 * 0.75, 0.78, z1), c, V(0, f, 0));
    });
  const g = P.build('aWing', 1);
  g.setAttribute('iRound', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((b, i) => [b.r, b.speed, i * 1.7, 0])), 4));
  const mat = toon('abeilles', { ...clock }, `
attribute float aWing;
attribute vec4 iRound;
${TURN}
float flAngle() { return uT * iRound.y * mix( 0.4, 1.0, uCalm ) + iRound.z; }
`, 'objectNormal.xz = flTurn( objectNormal.xz, flAngle() + 1.5708 );', `
{
  if ( aWing != 0.0 ) transformed.y += abs( transformed.x ) * 0.75 * sin( uT * 34.0 + iRound.z ) * uCalm;
  float a = flAngle();
  transformed.xz = flTurn( transformed.xz, a + 1.5708 );
  transformed += vec3( sin( a ) * iRound.x, 0.6 * sin( a * 3.0 ) * uCalm, cos( a ) * iRound.x );
}
`);
  const mesh = new THREE.InstancedMesh(g, mat, list.length);
  mesh.name = 'bruxelles:fleurs:abeilles';
  const m = new THREE.Matrix4();
  list.forEach((b, i) => mesh.setMatrixAt(i, m.makeTranslation(b.x, b.y, b.z)));
  mesh.computeBoundingSphere();
  mesh.boundingSphere!.radius += 8;
  return mesh;
}

// ---------------------------------------------------------------------------
// Marcheurs et outils portés
// ---------------------------------------------------------------------------

export type Tool = 'bouquet' | 'cuivre' | 'tambour' | 'brouette';
/** Personnage du tapis : va-et-vient de ± `range` m le long de son regard, et ce qu'il porte. */
export interface Walker extends Person {
  range: number;
  speed: number;
  tool?: Tool;
}

const WALK = /* glsl */ `
{
  float u = fract( uT * iWalk.y / max( 0.01, 4.0 * iWalk.x ) + iWalk.z );
  float on = step( 0.01, iWalk.x );
#ifdef FL_LEGS
  if ( aPart.z != 0.0 ) transformed.z += on * aPart.z * 0.34 * sin( uT * 7.0 + iWalk.z * 40.0 ) * max( 0.0, 0.84 - transformed.y );
#endif
  transformed.y += on * 0.05 * abs( sin( uT * 7.0 + iWalk.z * 40.0 ) ) * uCalm;
  transformed.xz = flTurn( transformed.xz, on * flHeading() );
  transformed.z += on * iWalk.x * ( u < 0.5 ? 4.0 * u - 1.0 : 3.0 - 4.0 * u );
}
`;
const WALK_HEAD = /* glsl */ `
attribute vec4 iWalk; // demi-trajet (m), vitesse (m/s), phase
${TURN}
float flHeading() {
  float u = fract( uT * iWalk.y / max( 0.01, 4.0 * iWalk.x ) + iWalk.z );
  return 3.14159 * ( smoothstep( 0.47, 0.5, u ) + smoothstep( 0.97, 1.0, u ) ) * step( 0.01, iWalk.x );
}
`;
const walkAttribute = (list: readonly Walker[]): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((p) => [p.range, p.speed, p.phase, 0])), 4);

/** Foule du circuit : les silhouettes de Marseille, plus la marche. */
export class FleursFigures extends SardineFigures {
  constructor(clock: FleursClock) {
    super(clock);
  }

  lot(name: string, list: readonly Walker[], first = 0, finest = 0): THREE.InstancedMesh {
    const mesh = this.build(name, list, first, finest);
    if (!list.some((p) => p.range > 0)) return mesh;
    mesh.geometry.setAttribute('iWalk', walkAttribute(list));
    mesh.material = this.walking(mesh.material as THREE.MeshToonMaterial);
    mesh.castShadow = false; // l'ombre resterait au point de départ
    mesh.boundingSphere!.radius += Math.max(...list.map((p) => p.range));
    return mesh;
  }

  private walk: THREE.MeshToonMaterial | null = null;
  private walking(base: THREE.MeshToonMaterial): THREE.MeshToonMaterial {
    if (this.walk) return this.walk;
    const mat = createToonMaterial({ vertexColors: true });
    mat.name = 'fleurs-marcheurs';
    mat.onBeforeCompile = (sh, r) => {
      base.onBeforeCompile(sh, r);
      sh.vertexShader = `#define FL_LEGS\n${sh.vertexShader}`
        .replace('attribute vec4 aPart;', `attribute vec4 aPart;\n${WALK_HEAD}`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal.xz = flTurn( objectNormal.xz, flHeading() );')
        .replace('#include <project_vertex>', `${WALK}\n#include <project_vertex>`);
    };
    mat.customProgramCacheKey = () => 'ek-bruxelles-fleurs-marcheurs';
    return (this.walk = mat);
  }
}

const TOOLS: Record<Tool, (k: PropKit) => void> = {
  bouquet(k) {
    k.prim('cone8', 0, 1.18, 0.62, 0.34, 0.75, 0.34, 0xfff6ea, 0, undefined, Math.PI);
    for (let i = 0; i < 8; i++) pompon(k, i ? Math.sin(i * 0.9) * 0.3 : 0, i ? 1.66 : 1.95, 0.62 + (i ? Math.cos(i * 0.9) * 0.3 : 0), 0.24, i === 4 ? LEAF : BLOOMS[i % 6]);
  },
  cuivre(k) {
    // cuivre de fantaisie : son pavillon, porté sur le côté, est une fleur
    k.beam(V(0, 1.52, 0.24), V(0.3, 1.2, 0.62), 0.09, 0xffd24a, true);
    k.prim('torus', 0.2, 1.18, 0.6, 0.26, 0.26, 1.4, 0xf2b52b, Math.PI / 2);
    k.beam(V(0.3, 1.2, 0.62), V(0.62, 1.95, 0.62), 0.12, 0xffd24a, true);
    k.prim('cone8', 0.7, 2.1, 0.66, 0.36, 0.5, 0.36, 0xffcb2e, 0, undefined, Math.PI + 0.5);
    for (let i = 0; i < 6; i++) pompon(k, 0.7 + Math.sin(i * 1.047) * 0.36, 2.3 + Math.cos(i * 1.047) * 0.16, 0.76 + Math.cos(i * 1.047) * 0.3, 0.12, i % 2 ? BLOOM.pink : BLOOM.white);
  },
  tambour(k) {
    k.prim('cyl8', 0, 1.05, 0.72, 0.6, 0.55, 0.6, BLOOM.fuchsia, 0, undefined, Math.PI / 2);
    for (const z of [0.44, 1]) k.prim('cyl8', 0, 1.05, z, 0.64, 0.08, 0.64, BLOOM.yellow, 0, undefined, Math.PI / 2);
    k.prim('circle', 0, 1.05, 1.05, 0.56, 0.56, 1, 0xfff6ea);
    for (let i = 0; i < 5; i++) k.prim('circle', Math.sin(i * 1.257) * 0.24, 1.05 + Math.cos(i * 1.257) * 0.24, 1.06, 0.15, 0.15, 1, BLOOM.pink);
    k.prim('circle', 0, 1.05, 1.07, 0.13, 0.13, 1, BLOOM.yellow);
  },
  brouette(k) {
    for (const s of [-1, 1]) k.beam(V(s * 0.3, 1.02, 0.72), V(s * 0.3, 0.5, 1.9), 0.07, 0x8a5a30);
    k.prim('box', 0, 0.68, 1.62, 0.95, 0.36, 1.15, 0x3f9a6a, 0, undefined, 0.12);
    k.prim('cyl8', 0, 0.28, 2.3, 0.28, 0.12, 0.28, 0x2b2b30, 0, undefined, 0, Math.PI / 2);
    for (let i = 0; i < 13; i++) pompon(k, -0.34 + (i % 4) * 0.23, 0.95 + (i % 3) * 0.13 + (i > 8 ? 0.22 : 0), 1.2 + ((i * 0.31) % 0.95), 0.23, i % 5 === 4 ? LEAF : BLOOMS[i % 7]);
  },
};
/** Encombrement (m) devant le porteur, bras et outil compris. */
export const TOOL_REACH: Readonly<Record<Tool, number>> = { bouquet: 1.1, cuivre: 1.6, tambour: 1.2, brouette: 2.6 };

/** Un maillage par outil, posé dans les mains de ses porteurs. */
export function buildTools(clock: FleursClock, walkers: readonly Walker[]): THREE.InstancedMesh[] {
  const mat = toon('outils', { ...clock }, WALK_HEAD, 'objectNormal.xz = flTurn( objectNormal.xz, flHeading() );', WALK);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  return (Object.keys(TOOLS) as Tool[]).flatMap((tool) => {
    const list = walkers.filter((p) => p.tool === tool);
    if (!list.length) return [];
    const k = new PropKit();
    TOOLS[tool](k);
    const g = k.build();
    g.setAttribute('iWalk', walkAttribute(list));
    const mesh = new THREE.InstancedMesh(g, mat, list.length);
    mesh.name = `bruxelles:fleurs:outils:${tool}`;
    list.forEach((p, i) => mesh.setMatrixAt(i, m.compose(V(p.x, p.y, p.z), q.setFromAxisAngle(UP, p.yaw), V(p.scale, p.scale, p.scale))));
    mesh.computeBoundingSphere();
    mesh.boundingSphere!.radius += Math.max(...list.map((p) => p.range));
    return [mesh];
  });
}

// ---------------------------------------------------------------------------
// Arrosoirs suspendus
// ---------------------------------------------------------------------------

/** Durée (s) d'un cycle d'arrosage ; inclinaison en pleine verse (rad). */
export const POUR = { cycle: 9, tilt: 0.62 } as const;
/** Débit (0 à 1) d'un arrosoir au temps t ; même formule dans le shader de l'eau. */
export function pouring(t: number, offset: number): number {
  const u = (((t / POUR.cycle + offset) % 1) + 1) % 1;
  return THREE.MathUtils.smoothstep(u, 0.15, 0.3) - THREE.MathUtils.smoothstep(u, 0.65, 0.8);
}
/** Bout du bec (repère de l'anse, bec vers +Z). */
const ROSE = V(0, -1.5, 3.3);
/** Bec quand l'arrosoir verse, relatif au point d'accroche, cap `yaw`. */
export function roseAt(yaw: number, scale: number): THREE.Vector3 {
  return ROSE.clone().multiplyScalar(scale).applyAxisAngle(V(1, 0, 0), POUR.tilt).applyAxisAngle(UP, yaw);
}

/** Arrosoir géant ; origine à l'anse. */
export function wateringCan(k: PropKit, body: number, m?: THREE.Matrix4): void {
  const at = (x: number, y: number, z: number): THREE.Vector3 => (m ? V(x, y, z).applyMatrix4(m) : V(x, y, z));
  k.cyl(0, -3.1, 0, 1.25, 2, body, m);
  for (const y of [-3.1, -1.25]) k.cyl(0, y, 0, 1.33, 0.2, 0xffffff, m);
  k.prim('dome', 0, -1.1, -0.3, 1, 0.4, 0.9, body, 0, m);
  let p = at(0, -1.1, -1);
  for (let i = 1; i <= 6; i++) {
    const w = (i / 6) * Math.PI;
    const q = at(0, -1.1 + Math.sin(w) * 1.1, -Math.cos(w));
    k.beam(p, q, 0.2, 0xffffff, true);
    p = q;
  }
  k.beam(at(0, -2.6, 1.1), at(0, -1.62, 3), 0.3, body, true);
  k.prim('cone8', 0, -1.5, 3.2, 0.62, 0.6, 0.62, 0xffffff, 0, m, -Math.PI / 2 - 0.5);
  // une marguerite peinte de chaque côté
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) k.prim('circle', s * 1.28, -2.1 + Math.cos(i * 1.047) * 0.42, Math.sin(i * 1.047) * 0.42, 0.24, 0.24, 1, 0xfff6ea, (s * Math.PI) / 2, m);
    k.prim('circle', s * 1.3, -2.1, 0, 0.24, 0.24, 1, BLOOM.yellow, (s * Math.PI) / 2, m);
  }
}

// ---------------------------------------------------------------------------
// La fleur du jardinier
// ---------------------------------------------------------------------------

/** Temps (s) depuis le passage : arrachée, replantée, éclose ; elle ne peut être décoiffée de nouveau qu'ensuite. */
export const GAG = { pull: 1.2, plant: 1.9, bloom: 3 } as const;

export function buildGagFlower(clock: FleursClock, tau: { value: number }): THREE.Mesh {
  const P = new Parts();
  const H = V(0, 2.15, 0.12);
  P.add([0, 0, 0, 0, 0, 0], (k) => {
    k.beam(V(0, 0, 0), H, 0.12, LEAF, true);
    for (const s of [-1, 1]) k.prim('cone4', s * 0.38, 0.75, 0, 0.17, 0.85, 0.08, 0x5fb04a, 0, undefined, 0, s * -1);
    k.prim('cyl8', H.x, H.y, H.z, 0.4, 0.24, 0.4, BLOOM.yellow, 0, undefined, Math.PI / 2);
    for (const s of [-1, 1]) k.prim('circle', s * 0.14, H.y + 0.08, H.z + 0.13, 0.055, 0.08, 1, 0x2b1d14);
    k.prim('box', 0, H.y - 0.14, H.z + 0.12, 0.2, 0.05, 0.03, 0x9a2f2f);
  });
  for (let i = 0; i < 12; i++) {
    const w = (i / 12) * Math.PI * 2;
    const [sx, cx] = [Math.sin(w), Math.cos(w)];
    // les pétales s'envolent vers le haut et du côté des façades (+X monde, posé par l'instance)
    P.add([H.x + sx * 0.7, H.y + cx * 0.7, H.z, sx * 1.4, 2.4 + cx * 1.1, -0.9 - (i % 3) * 0.5], (k) => k.prim('dome', H.x + sx * 0.7, H.y + cx * 0.7, H.z, 0.2, 0.42, 0.07, i % 2 ? BLOOM.pink : BLOOM.fuchsia, 0, undefined, 0, -w));
    P.add([H.x + sx * 0.7, H.y + cx * 0.7, H.z, sx * 1.4, 2.4 + cx * 1.1, -0.9 - (i % 3) * 0.5], (k) => k.prim('dome', H.x + sx * 0.7, H.y + cx * 0.7, H.z, 0.2, 0.42, 0.07, i % 2 ? BLOOM.pink : BLOOM.fuchsia, 0, undefined, 0, Math.PI - w));
  }
  const g = P.build('aPetale', 6);
  const src = g.getAttribute('aPetale') as THREE.BufferAttribute;
  const [hub, fly] = [new Float32Array(src.count * 3), new Float32Array(src.count * 3)];
  for (let i = 0; i < src.count; i++) for (let j = 0; j < 3; j++) [hub[i * 3 + j], fly[i * 3 + j]] = [src.array[i * 6 + j], src.array[i * 6 + 3 + j]];
  g.deleteAttribute('aPetale');
  g.setAttribute('aHub', new THREE.BufferAttribute(hub, 3));
  g.setAttribute('aFly', new THREE.BufferAttribute(fly, 3));
  const mat = toon('gag', { ...clock, uTau: tau }, 'attribute vec3 aHub;\nattribute vec3 aFly;\nuniform float uTau;', '', `
{
  bool petal = dot( aFly, aFly ) > 0.0;
  float grow = uTau < ${GAG.pull.toFixed(1)} ? 1.0 : uTau < ${GAG.plant.toFixed(1)} ? 1.0 - smoothstep( ${GAG.pull.toFixed(1)}, ${(GAG.pull + 0.3).toFixed(1)}, uTau ) : smoothstep( ${GAG.plant.toFixed(1)}, ${(GAG.bloom - 0.5).toFixed(1)}, uTau );
  float sway = 0.05 * sin( uT * 2.0 ) * uCalm + 0.35 * exp( - 2.0 * uTau ) * sin( uTau * 16.0 ) * uCalm;
  if ( petal && uTau < ${GAG.plant.toFixed(1)} ) {
    float e = ( 1.0 - exp( - 1.7 * uTau ) ) / 1.7;
    transformed = aHub + ( transformed - aHub ) * ( 1.0 - smoothstep( 0.8, 1.5, uTau ) ) + aFly * 1.7 * e - vec3( 0.0, 1.6 * uTau * uTau, 0.0 );
  } else {
    if ( petal ) transformed = mix( vec3( 0.0, 2.15, 0.12 ), transformed, smoothstep( ${(GAG.bloom - 0.7).toFixed(1)}, ${GAG.bloom.toFixed(1)}, uTau ) );
    transformed *= grow;
    transformed.x += sway * transformed.y * 0.5;
  }
}
`);
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'bruxelles:fleurs:gag';
  mesh.geometry.computeBoundingSphere();
  mesh.geometry.boundingSphere!.radius += 4;
  return mesh;
}

// ---------------------------------------------------------------------------
// Eau
// ---------------------------------------------------------------------------

export interface Spray {
  from: THREE.Vector3;
  /** Vitesse moyenne et dispersion (m/s), durée de vol (s). */
  vel: THREE.Vector3;
  spread: number;
  life: number;
  drops: number;
  size: number;
  colors: readonly number[];
  /** 0 : coule toujours ; 1 : suit un arrosoir ; 2 : dernier tour. */
  mode: 0 | 1 | 2;
  offset?: number;
}
export const GRAVITY = 9.8;
/** Part des gouttes dessinée en qualité basse. */
export const LOW_WATER = 0.45;

export class FleursWater {
  readonly mesh: THREE.InstancedMesh;
  constructor(clock: FleursClock, sprays: readonly Spray[], rand: () => number) {
    type Drop = { from: number[]; vel: number[]; mode: number[]; color: number };
    // les jets du dernier tour en dernier ; chaque groupe est mélangé, pour être éclairci sans trou
    const drops = [false, true].map((late) =>
      sprays
        .filter((s) => (s.mode === 2) === late)
        .flatMap((s) =>
          Array.from({ length: s.drops }, (_, i): Drop => {
            const w = rand() * 6.2832;
            const d = Math.sqrt(rand()) * s.spread;
            return {
              from: [...s.from.toArray(), (i + rand() * 0.5) / s.drops],
              vel: [s.vel.x + Math.sin(w) * d, s.vel.y * (0.92 + rand() * 0.12), s.vel.z + Math.cos(w) * d, s.life],
              mode: [s.mode, s.offset ?? 0, s.size * (0.75 + rand() * 0.5)],
              color: s.colors[i % s.colors.length],
            };
          }),
        )
        .map((drop) => ({ drop, k: rand() }))
        .sort((a, b) => a.k - b.k)
        .map(({ drop }) => drop),
    );
    const all = drops.flat();
    const g = new THREE.OctahedronGeometry(1, 0);
    g.deleteAttribute('uv');
    g.setAttribute('iFrom', new THREE.InstancedBufferAttribute(new Float32Array(all.flatMap((d) => d.from)), 4));
    g.setAttribute('iVel', new THREE.InstancedBufferAttribute(new Float32Array(all.flatMap((d) => d.vel)), 4));
    g.setAttribute('iMode', new THREE.InstancedBufferAttribute(new Float32Array(all.flatMap((d) => d.mode)), 3));
    const mat = new THREE.MeshBasicMaterial();
    mat.name = 'fleurs-eau';
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, clock);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\nattribute vec4 iFrom;\nattribute vec4 iVel;\nattribute vec3 iMode;\nuniform float uT;\nuniform float uCalm;\nuniform float uFree;`)
        .replace('#include <begin_vertex>', `
float s = iVel.w * fract( uT / iVel.w + iFrom.w );
float on = 1.0;
if ( iMode.x > 1.5 ) on = uFree * mix( 0.6, 1.0, uCalm );
else if ( iMode.x > 0.5 ) { float u = fract( ( uT - s ) / ${POUR.cycle.toFixed(1)} + iMode.y ); on = smoothstep( 0.24, 0.32, u ) * ( 1.0 - smoothstep( 0.64, 0.7, u ) ); }
on *= smoothstep( 0.0, 0.1, s / iVel.w ) * ( 1.0 - smoothstep( 0.85, 1.0, s / iVel.w ) );
vec3 transformed = iFrom.xyz + iVel.xyz * s - vec3( 0.0, ${(GRAVITY / 2).toFixed(2)} * s * s, 0.0 ) + position * vec3( 1.0, 1.7, 1.0 ) * iMode.z * on;
`);
    };
    mat.customProgramCacheKey = () => 'ek-bruxelles-fleurs-eau';
    const mesh = new THREE.InstancedMesh(g, mat, all.length);
    mesh.name = 'bruxelles:fleurs:eau';
    const I = new THREE.Matrix4();
    const c = new THREE.Color();
    all.forEach((d, i) => {
      mesh.setMatrixAt(i, I);
      mesh.setColorAt(i, c.setHex(d.color));
    });
    mesh.frustumCulled = false;
    const early = drops[0].length;
    mesh.onBeforeRender = (renderer) => {
      const high = renderer.shadowMap.enabled;
      mesh.count = clock.uFree.value > 0 ? (high ? all.length : Math.ceil(all.length * LOW_WATER)) : Math.ceil(early * (high ? 1 : LOW_WATER));
    };
    this.mesh = mesh;
  }
}

/** Montgolfière tapissée de fleurs, nacelle comprise ; centre du ballon en (x, y, z). */
export function balloon(k: PropKit, x: number, y: number, z: number, r: number, colors: readonly number[]): void {
  flowerBall(k, x, y, z, r, colors, 16, 9, (v) => (v < 0.5 ? 0.62 + 0.76 * v : 1), 0);
}
export function basket(k: PropKit, x: number, y: number, z: number, r: number): void {
  const b = y - r * 1.55;
  k.box(x, b - 0.9, z, 1.5, 1.1, 1.5, 0xc08a42);
  k.box(x, b + 0.15, z, 1.7, 0.2, 1.7, 0x7a4a24);
  for (const s of [-1, 1]) for (const t of [-1, 1]) k.beam(V(x + s * 0.7, b + 0.2, z + t * 0.7), V(x + s * r * 0.34, y - r * 0.86, z + t * r * 0.34), 0.07, 0x7a4a24);
  for (const s of [-1, 1]) {
    k.prim('dome', x + s * 0.35, b + 0.75, z, 0.24, 0.3, 0.24, s > 0 ? 0xd9a37a : 0xf0c8a4);
    k.box(x + s * 0.35, b + 0.2, z, 0.42, 0.55, 0.36, s > 0 ? BLOOM.violet : BLOOM.orange);
  }
}
