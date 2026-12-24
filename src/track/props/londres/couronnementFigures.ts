/**
 * Londres, couronnement — personnages et accessoires : roi de fantaisie, gardes à bonnet à poil, chevaux, chiens royaux,
 * carrosses, couronnes, gâteaux. Tout est inventé : aucun visage, chiffre ni blason existant.
 *
 * `RigKit` ajoute à chaque sommet son mouvement (pivot, axe, geste) ; un seul matériau l'anime dans le vertex shader à partir
 * du temps de course : même geste pour tous en ligne, aucun calcul par image côté processeur.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';
import { PropKit, lowDome, placeY } from './kit';

const PI = Math.PI;
export const GOLD = 0xf4bb35;
const GOLD_DARK = 0xc98a1e;
const RED = 0xc8202c;
const BLUE = 0x23408f;
const WHITE = 0xfaf6ea;
const BLACK = 0x17181c;
const SKIN = 0xf3c7a2;
const PINK = 0xf08a86;
const GINGER = 0xe07a24;

/** Gestes lus par le shader. */
export const MOVE = { still: 0, swing: 1, spin: 2, bob: 3, yawn: 4, drop: 5 } as const;

export interface Motion {
  kind: keyof typeof MOVE;
  /** Point fixe et axe, dans le repère du personnage. */
  at: readonly [number, number, number];
  axis: readonly [number, number, number];
  /** Amplitude (rad ou m), pulsation (rad/s ; cycles par seconde pour `yawn` et `drop`), phase. */
  amp: number;
  freq: number;
  phase?: number;
}

export class RigKit extends PropKit {
  private readonly moves: Array<{ from: number; to: number; at: THREE.Vector3; axis: THREE.Vector3; v: readonly number[] }> = [];

  /** Tout ce que `draw` ajoute suit le mouvement `o` (repère `m`). Un mouvement imbriqué l'emporte. */
  move(m: THREE.Matrix4, o: Motion, draw: () => void): void {
    const from = this.batch.vertices;
    draw();
    const slide = o.kind === 'bob' || o.kind === 'drop' ? new THREE.Vector3().setFromMatrixScale(m).x : 1;
    this.moves.push({
      from, to: this.batch.vertices, at: new THREE.Vector3(...o.at).applyMatrix4(m), axis: new THREE.Vector3(...o.axis).transformDirection(m),
      v: [MOVE[o.kind], o.amp * slide, o.freq, o.phase ?? 0],
    });
  }

  override build(): THREE.BufferGeometry {
    const g = super.build();
    const n = g.getAttribute('position').count;
    const pivot = new Float32Array(n * 3);
    const axis = new Float32Array(n * 3);
    const move = new Float32Array(n * 4);
    for (const { from, to, at, axis: a, v } of this.moves)
      for (let i = from; i < to; i++) {
        if (move[i * 4]) continue;
        at.toArray(pivot, i * 3);
        a.toArray(axis, i * 3);
        move.set(v, i * 4);
      }
    g.setAttribute('aPivot', new THREE.BufferAttribute(pivot, 3));
    g.setAttribute('aAxis', new THREE.BufferAttribute(axis, 3));
    g.setAttribute('aMove', new THREE.BufferAttribute(move, 4));
    return g;
  }
}

export interface RigClock {
  uT: { value: number };
  /** 1 en temps normal, moins en mouvements réduits. */
  uCalm: { value: number };
}

const HEAD = /* glsl */ `
#include <common>
uniform float uT;
uniform float uCalm;
attribute vec3 aPivot;
attribute vec3 aAxis;
attribute vec4 aMove; // geste, amplitude, pulsation, phase
vec3 ekTurn( vec3 p, vec3 k, float a ) {
  float c = cos( a ), s = sin( a );
  return p * c + cross( k, p ) * s + k * dot( k, p ) * ( 1.0 - c );
}
`;
const BODY = /* glsl */ `
#include <begin_vertex>
if ( aMove.x > 0.5 ) {
  float ph = aMove.w;
  #ifdef USE_INSTANCING
    ph += float( gl_InstanceID ) * 1.7;
  #endif
  vec3 q = transformed - aPivot;
  if ( aMove.x < 1.5 ) q = ekTurn( q, aAxis, aMove.y * sin( uT * aMove.z + ph ) * uCalm );
  else if ( aMove.x < 2.5 ) q = ekTurn( q, aAxis, mod( uT * aMove.z, 6.2831853 ) );
  else if ( aMove.x < 3.5 ) q += aAxis * aMove.y * abs( sin( uT * aMove.z + ph ) ) * uCalm;
  else if ( aMove.x < 4.5 ) {
    // bâillement : la bouche s'ouvre lentement, reste ouverte, se referme
    float u = fract( uT * aMove.z + aMove.w );
    q *= 0.12 + aMove.y * smoothstep( 0.1, 0.3, u ) * ( 1.0 - smoothstep( 0.62, 0.75, u ) );
  } else {
    // bonnet perdu : il saute, pirouette, se pose sur le muret, puis revient d'un bond
    float u = fract( uT * aMove.z + aMove.w );
    float gone = smoothstep( 0.4, 0.52, u ) * ( 1.0 - smoothstep( 0.84, 0.94, u ) );
    float hop = 4.0 * gone * ( 1.0 - gone );
    q = ekTurn( q - vec3( 0.0, 0.4, 0.0 ), vec3( aAxis.z, 0.0, - aAxis.x ), 6.2831853 * gone ) + vec3( 0.0, 0.4, 0.0 );
    q += aAxis * aMove.y * 0.44 * gone;
    q.y += 0.9 * hop - aMove.y * gone;
  }
  transformed = aPivot + q;
}
`;

/** Matériau toon de ce qui bouge pendant la fête : un pour les maillages simples, un pour les exemplaires. */
export function rigMaterial(clock: RigClock, instances: boolean): THREE.MeshToonMaterial {
  const mat = createToonMaterial({ vertexColors: true });
  mat.name = 'couronnement';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = clock.uT;
    sh.uniforms.uCalm = clock.uCalm;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', HEAD).replace('#include <begin_vertex>', BODY);
  };
  mat.customProgramCacheKey = () => `ek-couronnement${instances ? '-i' : ''}`;
  return mat;
}

const child = (m: THREE.Matrix4, x: number, y: number, z: number, ry = 0, s = 1): THREE.Matrix4 =>
  m.clone().multiply(placeY(x, y, z, ry)).multiply(new THREE.Matrix4().makeScale(s, s, s));

/** Sphère facettée (deux demi-sphères), plus ronde que `lowDome`. */
function ball(k: PropKit, m: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number): void {
  k.prim('dome', x, y, z, rx, ry, rz, color, 0, m);
  k.prim('dome', x, y, z, rx, ry, rz, color, 0, m, PI);
}

/** Couronne inventée : bandeau d'hermine, huit pointes à boules, coussin rouge et petite théière au sommet. Rayon 1, hauteur ≈ 1,9. */
export function crown(k: PropKit, m: THREE.Matrix4): void {
  k.cyl(0, 0, 0, 1.05, 0.2, WHITE, m);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2 + PI / 8;
    k.box(Math.sin(a) * 0.98, 0.06, Math.cos(a) * 0.98, 0.09, 0.09, 0.09, BLACK, a, m);
  }
  k.cyl(0, 0.2, 0, 1, 0.42, GOLD, m);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    const [x, z] = [Math.sin(a), Math.cos(a)];
    k.prim('cone4', x * 0.86, 0.95, z * 0.86, 0.32, 0.72, 0.2, GOLD, a, m);
    lowDome(k, x * 0.86, 1.36, z * 0.86, 0.13, 0.13, i % 2 ? WHITE : RED, m, true);
    k.box(x * 0.95, 0.3, z * 0.95, 0.2, 0.2, 0.1, [0x2f9e58, RED, 0x2f6db3, 0xb94fc0][i % 4], a, m);
  }
  k.dome(0, 0.6, 0, 0.78, 0.7, 0xa81a3a, m);
  lowDome(k, 0, 1.42, 0, 0.26, 0.24, GOLD, m, true);
  k.box(0.32, 1.42, 0, 0.26, 0.08, 0.08, GOLD, 0, m);
  k.box(-0.3, 1.36, 0, 0.12, 0.2, 0.07, GOLD_DARK, 0, m);
  k.cone(0, 1.62, 0, 0.09, 0.2, GOLD, m, true);
}

/** Roi de fantaisie, tout rond : moustache rousse, joues roses, tasse de thé, couronne qui lui tombe sur l'œil. Hauteur ≈ 4 (couronne comprise). */
export function king(k: RigKit, m: THREE.Matrix4, legs = true): void {
  if (legs) for (const s of [-1, 1]) {
    k.box(s * 0.4, 0, 0, 0.32, 0.5, 0.34, WHITE, 0, m);
    k.box(s * 0.42, 0, 0.14, 0.4, 0.2, 0.7, BLACK, 0, m);
    k.box(s * 0.42, 0.14, 0.42, 0.24, 0.12, 0.08, GOLD, 0, m);
  }
  ball(k, m, 0, 1.4, 0, 1.12, 1.1, 1.05, RED);
  k.cyl(0, 1.22, 0, 1.15, 0.2, GOLD, m);
  k.box(0, 1.18, 1.08, 0.36, 0.3, 0.12, GOLD_DARK, 0, m);
  k.box(0, 0.45, 0.72, 0.3, 0.8, 0.5, WHITE, 0, m); // bord d'hermine
  k.box(0, 1.44, 0.86, 0.3, 0.8, 0.3, WHITE, 0, m);
  for (const y of [0.62, 1.0, 1.6, 1.95]) k.box(y % 0.4 > 0.2 ? 0.07 : -0.07, y, 1, 0.08, 0.12, 0.08, BLACK, 0, m);
  k.cyl(0, 2.26, 0, 0.82, 0.3, WHITE, m);
  for (let i = 0; i < 8; i++) k.box(Math.sin(i * 0.785) * 0.76, 2.34, Math.cos(i * 0.785) * 0.76, 0.1, 0.12, 0.1, BLACK, i * 0.785, m);
  // tête
  ball(k, m, 0, 2.95, 0.05, 0.68, 0.62, 0.62, SKIN);
  for (const s of [-1, 1]) {
    lowDome(k, s * 0.4, 2.78, 0.46, 0.2, 0.17, PINK, m, true);
    k.box(s * 0.23, 3.02, 0.6, 0.11, 0.2, 0.08, BLACK, 0, m);
    lowDome(k, s * 0.66, 2.86, 0, 0.2, 0.36, GINGER, m, true); // favoris
    k.prim('cone4', s * 0.32, 2.7, 0.68, 0.15, 0.62, 0.15, GINGER, 0, m, 0, s * -1.85);
  }
  lowDome(k, 0, 2.9, 0.72, 0.17, 0.16, PINK, m, true);
  k.box(0, 2.45, 0.56, 0.42, 0.16, 0.12, 0x7a1f28, 0, m);
  k.box(0, 2.54, 0.6, 0.34, 0.07, 0.1, WHITE, 0, m);
  // couronne trop grande, de travers
  const tilt = child(m, 0.1, 3.16, 0, 0.2).multiply(new THREE.Matrix4().makeRotationZ(-0.24));
  crown(k, tilt);
  // bras droit qui salue, bras gauche et sa tasse
  k.move(m, { kind: 'swing', at: [-0.9, 2.05, 0], axis: [0, 0, 1], amp: 0.42, freq: 4.4 }, () => {
    k.prim('cyl6', -1.32, 2.5, 0.1, 0.24, 1.15, 0.24, RED, 0, m, 0, 0.75);
    k.prim('cyl6', -1.7, 2.92, 0.1, 0.27, 0.16, 0.27, WHITE, 0, m, 0, 0.75);
    lowDome(k, -1.86, 3.12, 0.1, 0.24, 0.26, WHITE, m, true);
  });
  k.prim('cyl6', 1.15, 1.75, 0.4, 0.24, 0.9, 0.24, RED, 0.3, m, 0.9, 0.3);
  lowDome(k, 1.3, 1.62, 0.86, 0.22, 0.2, WHITE, m, true);
  k.cyl(1.3, 1.84, 0.98, 0.36, 0.06, WHITE, m, 6);
  k.cyl(1.3, 1.9, 0.98, 0.23, 0.26, 0x5fa8d8, m, 6);
}

/** Garde à bonnet à poil. `role` : au garde-à-vous, qui bâille, ou qui perd son bonnet (demandent un `RigKit`). +z devant. */
export function guard(k: PropKit, m: THREE.Matrix4, role: 'stand' | 'yawn' | 'hat' = 'stand'): void {
  for (const s of [-1, 1]) {
    k.box(s * 0.14, 0, 0, 0.21, 0.95, 0.26, 0x1b1d2a, 0, m);
    k.box(s * 0.14, 0, 0.06, 0.23, 0.13, 0.38, BLACK, 0, m);
  }
  k.prim('cyl6', 0, 1.33, 0, 0.37, 0.86, 0.27, RED, 0, m);
  k.prim('cyl6', 0, 1.06, 0, 0.39, 0.12, 0.29, WHITE, 0, m);
  k.box(0, 1.03, 0.27, 0.16, 0.18, 0.04, GOLD, 0, m);
  k.box(0, 1.24, 0.24, 0.07, 0.48, 0.04, GOLD, 0, m);
  lowDome(k, 0, 1.96, 0.01, 0.23, 0.24, SKIN, m, true);
  for (const s of [-1, 1]) {
    k.box(s * 0.33, 1.66, 0, 0.24, 0.08, 0.24, GOLD, 0, m); // épaulettes
    if (role === 'yawn') k.box(s * 0.09, 2.0, 0.21, 0.09, 0.025, 0.04, BLACK, 0, m);
    else k.box(s * 0.09, 1.95, 0.21, 0.05, 0.09, 0.04, BLACK, 0, m);
  }
  const arm = (s: number): void => {
    k.box(s * 0.43, 1.0, 0, 0.17, 0.68, 0.2, RED, 0, m);
    k.box(s * 0.43, 0.88, 0, 0.16, 0.16, 0.18, WHITE, 0, m);
  };
  const hat = (): void => {
    k.prim('cyl6', 0, 2.36, -0.02, 0.33, 0.62, 0.33, 0x1d1b22, 0, m);
    lowDome(k, 0, 2.66, -0.02, 0.33, 0.26, 0x1d1b22, m);
    k.box(0.33, 2.3, -0.02, 0.07, 0.36, 0.13, WHITE, 0, m); // plumet
  };
  arm(1);
  if (role === 'stand' || !(k instanceof RigKit)) {
    arm(-1);
    hat();
    k.box(0, 1.78, 0.22, 0.3, 0.05, 0.03, GOLD_DARK, 0, m);
    return;
  }
  if (role === 'yawn') {
    hat();
    k.move(m, { kind: 'yawn', at: [0, 1.84, 0.23], axis: [0, 1, 0], amp: 1.25, freq: 0.2 }, () => {
      ball(k, m, 0, 1.84, 0.23, 0.13, 0.17, 0.05, 0x5a1420);
      k.box(0, 1.72, 0.26, 0.13, 0.05, 0.03, PINK, 0, m);
    });
    // la main vient poliment devant la bouche
    k.move(m, { kind: 'swing', at: [-0.43, 1.6, 0], axis: [1, 0, 0], amp: 0.5, freq: 1.2566 }, () => {
      k.prim('cyl6', -0.42, 1.55, 0.26, 0.09, 0.5, 0.09, RED, 0, m, 1.2);
      lowDome(k, -0.38, 1.66, 0.55, 0.12, 0.13, WHITE, m, true);
    });
    return;
  }
  k.prim('dome', 0, 2.06, -0.02, 0.25, 0.16, 0.24, GINGER, 0, m); // cheveux en pétard
  for (const x of [-0.12, 0, 0.12]) k.prim('cone4', x, 2.28, 0, 0.06, 0.24, 0.06, GINGER, 0, m, 0, -x * 3);
  k.move(m, { kind: 'drop', at: [0, 2.05, 0], axis: [0, 0, 1], amp: 1.22, freq: 0.16 }, hat);
  k.move(m, { kind: 'swing', at: [-0.43, 1.6, 0], axis: [0, 0, 1], amp: 0.35, freq: 5 }, () => {
    k.box(-0.62, 1.66, 0, 0.17, 0.6, 0.2, RED, 0, m);
    k.box(-0.62, 2.22, 0, 0.16, 0.18, 0.18, WHITE, 0, m);
  });
}

const TROT = 6.4;

/** Cheval blanc d'apparat : couverture rouge, harnais doré, plumet. Avant +z, garrot à 1,75 m. */
export function horse(k: RigKit, m: THREE.Matrix4): void {
  const COAT = 0xf4f0e6;
  ball(k, m, 0, 1.42, -0.05, 0.42, 0.44, 1.02, COAT);
  k.prim('box', 0, 1.95, 0.98, 0.32, 1, 0.42, COAT, 0, m, 0.5);
  k.prim('box', 0, 2.42, 0.98, 0.1, 0.75, 0.2, 0xe2c27a, 0, m, 0.5); // crinière
  k.prim('box', 0, 2.34, 1.42, 0.29, 0.34, 0.74, COAT, 0, m, 0.45);
  k.prim('box', 0, 2.2, 1.74, 0.25, 0.24, 0.2, 0xd9c8b8, 0, m, 0.45);
  for (const s of [-1, 1]) {
    k.prim('cone4', s * 0.1, 2.68, 1.18, 0.07, 0.24, 0.06, COAT, 0, m);
    k.box(s * 0.15, 2.42, 1.4, 0.03, 0.09, 0.09, BLACK, 0, m);
  }
  k.cone(0, 2.66, 1.16, 0.16, 0.65, RED, m, true);
  lowDome(k, 0, 3.3, 1.16, 0.15, 0.2, WHITE, m, true);
  k.prim('cyl8', 0, 1.42, -0.1, 0.46, 0.75, 0.48, RED, 0, m, PI / 2);
  for (const z of [-0.5, 0.3]) k.prim('cyl8', 0, 1.42, z, 0.47, 0.09, 0.49, GOLD, 0, m, PI / 2);
  k.prim('cyl8', 0, 1.62, 0.76, 0.37, 0.12, 0.5, GOLD, 0, m, 1.1);
  k.move(m, { kind: 'swing', at: [0, 1.65, -1], axis: [0, 0, 1], amp: 0.25, freq: 2.4 }, () => k.prim('box', 0, 1.25, -1.14, 0.16, 0.95, 0.16, 0xe2c27a, 0, m, 0.2));
  for (const [x, z, ph] of [[-0.22, 0.68, 0], [0.22, 0.68, PI], [-0.22, -0.72, PI], [0.22, -0.72, 0]] as const)
    k.move(m, { kind: 'swing', at: [x, 1.2, z], axis: [1, 0, 0], amp: 0.5, freq: TROT, phase: ph }, () => {
      k.box(x, 0.18, z, 0.17, 1.1, 0.2, COAT, 0, m);
      k.box(x, 0, z, 0.2, 0.19, 0.24, 0x3a2f2a, 0, m);
    });
}

/** Petit chien royal à pattes courtes et grandes oreilles, mini-couronne. `run` : pattes en mouvement. Avant +z. */
export function dog(k: RigKit, m: THREE.Matrix4, run: boolean): void {
  const FUR = 0xe0913c;
  k.box(0, 0.24, -0.05, 0.36, 0.36, 0.9, FUR, 0, m);
  k.box(0, 0.22, 0.32, 0.38, 0.34, 0.24, WHITE, 0, m);
  k.box(0, 0.25, -0.46, 0.38, 0.34, 0.18, 0xfbeed6, 0, m);
  k.box(0, 0.52, 0.42, 0.36, 0.34, 0.32, FUR, 0, m);
  k.box(0, 0.52, 0.64, 0.2, 0.18, 0.2, WHITE, 0, m);
  k.box(0, 0.63, 0.74, 0.09, 0.08, 0.06, BLACK, 0, m);
  k.box(0.02, 0.44, 0.72, 0.09, 0.12, 0.03, PINK, 0, m);
  for (const s of [-1, 1]) {
    k.box(s * 0.1, 0.7, 0.585, 0.06, 0.08, 0.02, BLACK, 0, m);
    k.prim('cone4', s * 0.13, 1, 0.4, 0.1, 0.34, 0.06, FUR, 0, m);
  }
  k.cyl(0, 0.86, 0.42, 0.12, 0.09, GOLD, m, 6);
  for (const x of [-0.08, 0, 0.08]) k.prim('cone4', x, 1, 0.47, 0.04, 0.12, 0.04, GOLD, 0, m);
  k.box(0, 0.44, 0.28, 0.4, 0.09, 0.1, RED, 0, m);
  k.move(m, { kind: 'swing', at: [0, 0.5, -0.5], axis: [0, 1, 0], amp: 0.8, freq: 11 }, () => k.box(0, 0.48, -0.62, 0.1, 0.1, 0.26, WHITE, 0, m));
  for (const [x, z, ph] of [[-0.12, 0.3, 0], [0.12, 0.3, PI], [-0.12, -0.4, PI], [0.12, -0.4, 0]] as const) {
    const leg = (): void => k.box(x, 0, z, 0.11, 0.28, 0.13, WHITE, 0, m);
    if (run) k.move(m, { kind: 'swing', at: [x, 0.26, z], axis: [1, 0, 0], amp: 0.75, freq: 15, phase: ph }, leg);
    else leg();
  }
}

/** Vitesse des attelages (m/s) : elle règle aussi la rotation des roues. */
export const COACH_SPEED = 3.4;

function wheel(k: RigKit, m: THREE.Matrix4, x: number, z: number, r: number): void {
  k.move(m, { kind: 'spin', at: [x, r, z], axis: [1, 0, 0], amp: 0, freq: COACH_SPEED / r }, () => {
    k.prim('torus', x, r, z, r * 0.93, r * 0.93, 1.6, RED, PI / 2, m);
    for (let i = 0; i < 4; i++) k.prim('box', x, r, z, 0.08, r * 1.8, 0.09, GOLD, 0, m, (i * PI) / 4);
    k.prim('cyl6', x, r, z, r * 0.2, 0.2, r * 0.2, GOLD_DARK, 0, m, 0, PI / 2);
  });
}

/** Caisse dorée commune aux deux carrosses. */
function coachBody(k: RigKit, m: THREE.Matrix4, tone: number): void {
  for (const s of [-1, 1]) {
    wheel(k, m, s * 1.22, -1.5, 0.95);
    wheel(k, m, s * 1.12, 1.75, 0.72);
    k.prim('cone4', s * 0.95, 2.2, -2.35, 0.3, 1.2, 0.3, GOLD, 0, m, -0.7); // volutes
  }
  k.box(0, 0.86, 0.1, 0.5, 0.16, 4.6, GOLD_DARK, 0, m);
  for (const z of [-1.5, 1.75]) k.box(0, 0.8, z, 2.3, 0.14, 0.16, GOLD_DARK, 0, m);
  k.prim('dome', 0, 2, -0.55, 1.28, 0.95, 1.75, tone, 0, m, PI);
  k.prim('cyl8', 0, 2.05, -0.55, 1.34, 0.2, 1.8, GOLD, 0, m);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * PI * 2;
    k.prim('cone4', Math.sin(a) * 1.3, 1.72, -0.55 + Math.cos(a) * 1.72, 0.2, 0.46, 0.2, GOLD, a, m, PI);
  }
  for (const s of [-1, 1]) for (const z of [-1.5, 0.5]) {
    k.box(s * 1.1, 2.1, z, 0.12, 0.8, 0.12, GOLD, 0, m);
    lowDome(k, s * 1.1, 3, z, 0.18, 0.18, WHITE, m, true);
  }
  // siège du cocher et timon
  k.box(0, 1.5, 1.75, 1.3, 0.55, 0.8, RED, 0, m);
  k.box(0, 1.05, 2.3, 1.2, 0.12, 0.7, GOLD, 0, m);
  k.beam(new THREE.Vector3(0, 0.95, 2.3).applyMatrix4(m), new THREE.Vector3(0, 1.05, 4.6).applyMatrix4(m), 0.13, GOLD_DARK);
}

/** Carrosse du roi : dossier en coquille, page qui soutient la couronne avec une fourche. Avant +z, ≈ 5 m sans l'attelage. */
export function kingCoach(k: RigKit, m: THREE.Matrix4): void {
  coachBody(k, m, 0xf0a92a);
  for (let i = -3; i <= 3; i++) k.prim('cone4', Math.sin(i * 0.33) * 1.1, 2.7 + Math.cos(i * 0.33) * 0.55, -1.6, 0.34, 2.1, 0.16, i % 2 ? GOLD : 0xffd96a, 0, m, PI, i * 0.33);
  king(k, child(m, 0, 1.3, -0.4, 0, 0.88), false);
  guard(k, child(m, 0, 1.15, 1.72, 0, 0.95));
  guard(k, child(m, 0, 1.35, -2.75, 0, 0.95));
  k.box(0, 1.2, -2.75, 1.1, 0.15, 0.6, GOLD_DARK, 0, m);
  k.beam(new THREE.Vector3(0.5, 2.3, -2.6).applyMatrix4(m), new THREE.Vector3(0.6, 4.5, -1.15).applyMatrix4(m), 0.09, 0x8a5a34);
}

/** Second carrosse : cinq chiens royaux, dont le cocher. */
export function dogCoach(k: RigKit, m: THREE.Matrix4): void {
  coachBody(k, m, 0x3f63bd);
  dog(k, child(m, 0, 2.05, 1.72, 0, 1.5), false);
  for (const [i, [x, z, y]] of ([[-0.6, 0.15, 2], [0.55, 0.3, 2], [-0.5, -1.1, 2.2], [0.6, -1, 2.2]] as const).entries())
    k.move(m, { kind: 'bob', at: [x, y, z], axis: [0, 1, 0], amp: 0.28, freq: 3 + i * 0.4, phase: i }, () => dog(k, child(m, x, y, z, (i % 2 ? 1 : -1) * 0.7, 1.55), false));
  crown(k, child(m, 0, 3.35, -2.2, 0, 0.55));
  k.box(0, 2.1, -2.2, 0.14, 1.3, 0.14, GOLD, 0, m);
}

/** Invité du balcon : robe ou redingote, chapeau extravagant, bras qui salue. */
export function balconyGuest(k: RigKit, m: THREE.Matrix4, i: number): void {
  const tone = [0x6fc0b8, 0xf2a0b8, 0x7a5ac0, 0xf2cc4a, 0x4f9e5a, 0xe8804a, 0x3f6fb8][i % 7];
  k.prim('cone8', 0, 0.85, 0, 0.5, 1.7, 0.42, tone, 0, m);
  k.prim('cyl8', 0, 1.3, 0, 0.3, 0.6, 0.22, tone, 0, m);
  lowDome(k, 0, 1.86, 0, 0.23, 0.25, [SKIN, 0xa86f4a, 0xd9a37a, 0x7a4b32][i % 4], m, true);
  for (const s of [-1, 1]) k.box(s * 0.08, 1.88, 0.2, 0.05, 0.08, 0.04, BLACK, 0, m);
  k.box(0, 1.74, 0.2, 0.14, 0.05, 0.04, 0x8c2f2f, 0, m);
  k.move(m, { kind: 'swing', at: [-0.28, 1.5, 0], axis: [0, 0, 1], amp: 0.45, freq: 3.6 + (i % 3) * 0.5, phase: i * 1.3 }, () => {
    k.prim('box', -0.5, 1.82, 0, 0.13, 0.75, 0.13, tone, 0, m, 0, 0.6);
    lowDome(k, -0.74, 2.16, 0, 0.13, 0.14, WHITE, m, true);
  });
  k.prim('box', 0.32, 1.2, 0.05, 0.13, 0.65, 0.13, tone, 0, m, 0, 0.2);
  const hat = [RED, 0xffffff, 0xf2a0d0, 0x2f6db3][i % 4];
  if (i % 3 === 0) {
    k.cyl(0, 2.05, 0, 0.62, 0.06, hat, m);
    k.cyl(0, 2.1, 0, 0.28, 0.25, hat, m);
    lowDome(k, 0.28, 2.24, 0.2, 0.22, 0.22, 0xffd21f, m, true);
    k.prim('cone4', -0.3, 2.55, 0, 0.1, 0.9, 0.06, WHITE, 0, m, 0, 0.4);
  } else if (i % 3 === 1) {
    for (let q = 0; q < 3; q++) k.cyl(0, 2.04 + q * 0.22, 0, 0.4 - q * 0.11, 0.22, q % 2 ? WHITE : hat, m);
    lowDome(k, 0, 2.72, 0, 0.1, 0.1, RED, m, true);
  } else {
    k.cyl(0, 2.05, 0, 0.42, 0.05, BLACK, m);
    k.cyl(0, 2.1, 0, 0.26, 0.85, hat, m);
    k.cyl(0, 2.14, 0, 0.275, 0.12, GOLD, m);
  }
}

/** Gâteau à étages. Rayon du bas 1, hauteur ≈ 2,3 (couronne comprise). */
export function cake(k: PropKit, m: THREE.Matrix4, tiers = 3, seed = 0): void {
  const ICING = [0xfff4e2, 0xf8b8c8, 0xbfe0ee, 0xffe08a, 0xd8c4ee];
  k.cyl(0, 0, 0, 1.12, 0.05, GOLD, m);
  let y = 0.05;
  for (let t = 0; t < tiers; t++) {
    const r = 1 - (t * 0.72) / tiers;
    const h = 1.55 / tiers;
    k.cyl(0, y, 0, r, h, ICING[(t + seed) % 5], m);
    k.cyl(0, y + h * 0.82, 0, r * 1.04, h * 0.2, 0xffffff, m);
    for (let i = 0; i < 8; i++) {
      const a = ((i + (t % 2) * 0.5) / 8) * PI * 2;
      const [x, z] = [Math.sin(a) * r * 0.97, Math.cos(a) * r * 0.97];
      k.prim('cone4', x, y + h * 0.68, z, 0.1, h * 0.4, 0.07, 0xffffff, a, m, PI);
      if (i % 2 === 0) lowDome(k, x * 0.9, y + h + 0.03, z * 0.9, 0.075, 0.075, RED, m, true);
    }
    y += h;
  }
  crown(k, child(m, 0, y, 0, 0, 0.24));
}

/** Bouquet de ballons au bout de leurs ficelles, balancé par la brise. Base au sol, ≈ 5 m. */
export function balloons(k: RigKit): void {
  const m = new THREE.Matrix4();
  k.move(m, { kind: 'swing', at: [0, 0, 0], axis: [0, 0, 1], amp: 0.07, freq: 1.3 }, () => {
    for (const [i, [x, y, z]] of ([[0, 4.6, 0], [-0.6, 4.1, 0.2], [0.6, 4, -0.1], [0.05, 3.7, 0.5], [0.1, 3.8, -0.5]] as const).entries()) {
      lowDome(k, x, y, z, 0.4, 0.5, [RED, WHITE, BLUE, GOLD, 0xf08ac0][i], m, true);
      k.beam(new THREE.Vector3(0, 0.9, 0), new THREE.Vector3(x, y - 0.5, z), 0.025, WHITE);
    }
  });
}
