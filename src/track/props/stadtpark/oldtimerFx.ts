/**
 * Course d'anciennes — pièces mobiles, toutes fonctions pures du temps de course et de l'avancement du meneur (pause
 * comprise, même image pour tous en ligne) : aiguilles des horloges, chiffres qui basculent, drapeaux. Aucune allocation
 * par image : quelques uniformes.
 */
import * as THREE from 'three';
import { DIGIT_STEP, digitUv } from './oldtimerSigns';

/** Dernier tour du meneur : 0 avant, 1 après quelques secondes. */
export function finaleAt(leadLaps: number, laps: number): number {
  if (laps <= 0) return 0;
  const u = Math.max(0, Math.min(1, (leadLaps - (laps - 1)) / 0.06));
  return u * u * (3 - 2 * u);
}

/** Durée (s) d'une bascule de chiffre ; part de tour pour les chiffres du tour. */
export const FLIP = { time: 0.4, lap: 0.012 } as const;
/** Chiffres du tableau : tour en cours, nombre de tours, minutes, dizaines et unités de secondes. */
export const SLOTS = 5;

/** Écrit dans `out` (ancien chiffre, nouveau, avancement 0..1 de la bascule), pour chaque plaque. */
export function boardAt(out: readonly THREE.Vector3[], raceTime: number, leadLaps: number, laps: number): void {
  const n = Math.max(1, laps);
  const lap = Math.min(n - 1, Math.max(0, Math.floor(leadLaps)));
  out[0].set(Math.min(9, Math.max(1, lap)), Math.min(9, lap + 1), lap === 0 ? 1 : Math.min(1, (leadLaps - lap) / FLIP.lap));
  out[1].set(Math.min(9, n), Math.min(9, n), 1);
  const t = Math.max(0, raceTime);
  const s = Math.floor(t);
  const f = Math.min(1, (t - s) / FLIP.time);
  const p = Math.max(0, s - 1);
  flip(out[2], Math.floor(p / 60) % 10, Math.floor(s / 60) % 10, f);
  flip(out[3], Math.floor((p % 60) / 10), Math.floor((s % 60) / 10), f);
  flip(out[4], p % 10, s % 10, f);
}
function flip(v: THREE.Vector3, was: number, now: number, f: number): void {
  v.set(was, now, was === now ? 1 : f);
}

const Y = new THREE.Vector3(0, 1, 0);

/** Plaques à chiffres : moitiés fixes et volet qui bascule autour de la charnière. `frames[i]` : centre, +z vers le lecteur. */
export class FlipBoard {
  readonly mesh: THREE.Mesh;
  readonly digits: THREE.Vector3[] = Array.from({ length: SLOTS }, () => new THREE.Vector3(0, 0, 1));

  constructor(name: string, frames: readonly THREE.Matrix4[], w: number, h: number, map: THREE.Texture | null) {
    const pos: number[] = [];
    const uv: number[] = [];
    const hinge: number[] = [];
    const axis: number[] = [];
    const part: number[] = [];
    const o = new THREE.Vector3();
    const x = new THREE.Vector3();
    frames.forEach((m, slot) => {
      o.setFromMatrixPosition(m);
      x.setFromMatrixColumn(m, 0).normalize();
      // 0 : haut fixe (nouveau), 1 : bas fixe (ancien puis nouveau), 2 : volet, ancien haut, 3 : volet, nouveau bas
      for (let k = 0; k < 4; k++) {
        const up = k === 0 || k === 2;
        for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
          const [u, v] = digitUv(a, (up ? 0.5 : 0) + b / 2);
          const [lx, ly] = [(a - 0.5) * w, (up ? 0 : -h / 2) + (b * h) / 2];
          pos.push(o.x + x.x * lx, o.y + ly, o.z + x.z * lx);
          uv.push(u, v);
          hinge.push(o.x, o.y, o.z);
          axis.push(x.x, x.z);
          part.push(lx, ly, k, slot);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aHinge', new THREE.Float32BufferAttribute(hinge, 3));
    g.setAttribute('aAxis', new THREE.Float32BufferAttribute(axis, 2));
    g.setAttribute('aFlap', new THREE.Float32BufferAttribute(part, 4));
    const mat = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide });
    mat.name = 'chiffres';
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uDigit = { value: this.digits };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\nuniform vec3 uDigit[${SLOTS}];\nattribute vec3 aHinge;\nattribute vec2 aAxis;\nattribute vec4 aFlap;`)
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
          vec3 dg = uDigit[ int( aFlap.w + 0.5 ) ];
          bool fresh = aFlap.z < 0.5 || aFlap.z > 2.5 || ( aFlap.z < 1.5 && dg.z >= 1.0 );
          #ifdef USE_MAP
            vMapUv.x += ( fresh ? dg.y : dg.x ) * ${DIGIT_STEP.toFixed(6)};
          #endif`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          if ( aFlap.z > 1.5 ) {
            vec3 nrm = vec3( - aAxis.y, 0.0, aAxis.x );
            bool first = aFlap.z < 2.5;
            float open = first ? dg.z : 1.0 - dg.z;
            float a = min( open * 2.0, 1.0 ) * 1.5707963;
            bool shown = dg.z < 1.0 && ( first ? dg.z < 0.5 : dg.z >= 0.5 );
            vec3 q = aHinge + vec3( aAxis.x, 0.0, aAxis.y ) * aFlap.x + vec3( 0.0, aFlap.y * cos( a ), 0.0 ) + nrm * ( 0.02 + abs( aFlap.y ) * sin( a ) );
            transformed = shown ? q : aHinge;
          }`,
        );
    };
    mat.customProgramCacheKey = () => 'ek-oldtimer-chiffres';
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.name = name;
  }
}

export interface Dial {
  /** Centre du cadran, +z vers le lecteur. */
  frame: THREE.Matrix4;
  r: number;
}

/** Aiguilles : la grande fait un tour par minute, la petite avance d'une graduation de cinq par minute. */
export function buildHands(name: string, dials: readonly Dial[], uT: { value: number }): THREE.Mesh {
  const pos: number[] = [];
  const col: number[] = [];
  const mid: number[] = [];
  const hand: number[] = [];
  const o = new THREE.Vector3();
  const x = new THREE.Vector3();
  const n = new THREE.Vector3();
  const c = new THREE.Color();
  for (const { frame, r } of dials) {
    x.setFromMatrixColumn(frame, 0).normalize();
    n.crossVectors(x, Y);
    const tri = (pts: ReadonlyArray<readonly [number, number]>, speed: number, lift: number, color: number): void => {
      o.setFromMatrixPosition(frame).addScaledVector(n, lift);
      c.setHex(color);
      for (const [a, b] of pts) {
        pos.push(o.x + x.x * a, o.y + b, o.z + x.z * a);
        col.push(c.r, c.g, c.b);
        mid.push(o.x, o.y, o.z, speed);
        hand.push(a, b, x.x, x.z);
      }
    };
    const blade = (w: number, tail: number, len: number, speed: number, lift: number, color: number): void => tri([[-w, -tail], [w, -tail], [w * 0.5, len], [-w, -tail], [w * 0.5, len], [-w * 0.5, len]], speed, lift, color);
    blade(r * 0.07, r * 0.12, r * 0.52, 1 / 720, r * 0.012 + 0.015, 0x1f1d1c);
    blade(r * 0.035, r * 0.24, r * 0.86, 1 / 60, r * 0.024 + 0.03, 0xb52f24);
    for (let k = 0; k < 10; k++) {
      const [a, b] = [(k * Math.PI) / 5, ((k + 1) * Math.PI) / 5];
      tri([[0, 0], [Math.cos(a) * r * 0.09, Math.sin(a) * r * 0.09], [Math.cos(b) * r * 0.09, Math.sin(b) * r * 0.09]], 0, r * 0.03 + 0.04, 0x1f1d1c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aMid', new THREE.Float32BufferAttribute(mid, 4));
  g.setAttribute('aHand', new THREE.Float32BufferAttribute(hand, 4));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.name = 'aiguilles';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;\nattribute vec4 aMid;\nattribute vec4 aHand;').replace(
      '#include <begin_vertex>',
      // la trotteuse saute de seconde en seconde ; circuit en miroir : les aiguilles tournent quand même à l'endroit
      `#include <begin_vertex>
      float tk = floor( uT ) + smoothstep( 0.0, 0.18, fract( uT ) ) - 1.0;
      float a = fract( max( tk, 0.0 ) * aMid.w ) * 6.2831853;
      vec2 h = vec2( aHand.x * cos( a ) + aHand.y * sin( a ), - aHand.x * sin( a ) + aHand.y * cos( a ) );
      h.x *= sign( modelMatrix[ 0 ][ 0 ] );
      transformed = aMid.xyz + vec3( aHand.z * h.x, h.y, aHand.w * h.x );`,
    );
  };
  mat.customProgramCacheKey = () => 'ek-oldtimer-aiguilles';
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = name;
  return mesh;
}

export interface FlagSpec {
  /** Pied de la hampe. */
  x: number;
  y: number;
  z: number;
  yaw: number;
  color: number;
  checker: boolean;
  s: number;
  phase: number;
}

/** Hampe et étoffe (m), pied de la hampe à l'origine. */
export const FLAG = { pole: 1.35, w: 0.95, h: 0.62 } as const;

/** Drapeaux tenus à la main : balancement doux, puis grands gestes au dernier tour. */
export function buildFlags(name: string, list: readonly FlagSpec[], uT: { value: number }, uFin: { value: number }, uCalm: { value: number }): THREE.InstancedMesh {
  const pos: number[] = [];
  const cloth: number[] = [];
  const N = 6;
  const quad = (a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[]): void => {
    for (const p of [a, b, c, a, c, d]) {
      pos.push(p[0], p[1], 0);
      cloth.push(p[2], p[3]);
    }
  };
  quad([-0.02, 0, -1, 0], [0.02, 0, -1, 0], [0.02, FLAG.pole, -1, 0], [-0.02, FLAG.pole, -1, 0]);
  for (let i = 0; i < N; i++) {
    const [u, v] = [i / N, (i + 1) / N];
    const [y0, y1] = [FLAG.pole - FLAG.h, FLAG.pole];
    quad([u * FLAG.w, y0, u, 0], [v * FLAG.w, y0, v, 0], [v * FLAG.w, y1, v, 1], [u * FLAG.w, y1, u, 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aCloth', new THREE.Float32BufferAttribute(cloth, 2));
  g.setAttribute('iFlag', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((f) => [f.phase, f.checker ? 1 : 0])), 2));
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  mat.name = 'drapeaux';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uT, uFin, uCalm });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;\nuniform float uFin;\nuniform float uCalm;\nattribute vec2 aCloth;\nattribute vec2 iFlag;\nvarying vec3 vCloth;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vCloth = vec3( aCloth, iFlag.y );
      float ft = uT + iFlag.x * 6.2831;
      if ( aCloth.x > 0.0 ) {
        transformed.z += aCloth.x * 0.16 * sin( aCloth.x * 6.0 - ft * 6.0 ) * uCalm;
        transformed.y -= aCloth.x * aCloth.x * 0.14;
      }
      float sw = ( 0.22 * sin( ft * 2.2 ) + uFin * 0.62 * sin( ft * 4.4 ) ) * uCalm;
      transformed.xy = vec2( transformed.x * cos( sw ) - transformed.y * sin( sw ), transformed.x * sin( sw ) + transformed.y * cos( sw ) );`,
    );
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCloth;').replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      if ( vCloth.x < 0.0 ) diffuseColor.rgb = vec3( 0.42, 0.25, 0.13 );
      else if ( vCloth.z > 0.5 ) {
        float ck = mod( floor( vCloth.x * 5.99 ) + floor( vCloth.y * 3.99 ), 2.0 );
        diffuseColor.rgb = mix( vec3( 0.02 ), vec3( 0.93, 0.9, 0.82 ), ck );
      }`,
    );
  };
  mat.customProgramCacheKey = () => 'ek-oldtimer-drapeaux';
  const mesh = new THREE.InstancedMesh(g, mat, list.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  list.forEach((f, i) => {
    m.compose(new THREE.Vector3(f.x, f.y, f.z), q.setFromAxisAngle(Y, f.yaw), new THREE.Vector3(f.s, f.s, f.s));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.setHex(f.color));
  });
  mesh.name = name;
  mesh.computeBoundingSphere();
  if (mesh.boundingSphere) mesh.boundingSphere.radius += 2;
  return mesh;
}
