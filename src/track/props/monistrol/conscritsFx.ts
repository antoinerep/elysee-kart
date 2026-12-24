/**
 * Fête des conscrits — confettis : gerbes lentes des canons et petites volées soulevées par les karts. UN InstancedMesh,
 * tout le mouvement dans le vertex shader à partir du temps de course : aucune écriture de tampon, aucune allocation.
 * Un confetti rétrécit tout près de l'objectif : il ne masque jamais la route.
 */
import * as THREE from 'three';
import { mulberry32 } from '../../TrackBuilder';

export const CONFETTI_COLORS = [0xff4f5e, 0xffc928, 0x3fb8f0, 0x5fce5a, 0xff8ad0, 0xffffff, 0xa77bff, 0xff9a3d] as const;

/** Période d'un canon et durée d'une gerbe (s), confettis par canon. */
export const CANNON = { period: 9, life: 7, flakes: 34 } as const;
/** Volées des karts : emplacements, confettis par volée, durée (s), cadence par kart (s). */
export const PUFF = { slots: 24, flakes: 6, life: 1.6, every: 0.22 } as const;
/** Part dessinée en qualité basse ; en mouvements réduits. */
const LOW = 0.4;
const CALM = 0.35;
/** Au-delà (m) du canon le plus proche, rien n'est dessiné. */
const VIEW = [150, 80] as const;
const MAX_KARTS = 16;

export interface Cannon {
  /** Position monde, ou repère du plateau si `car` ≥ 0. */
  x: number;
  y: number;
  z: number;
  /** Poussée horizontale (m/s). */
  vx: number;
  vz: number;
  car: number;
}

const HEAD = /* glsl */ `
attribute vec4 iA; // origine et phase ; volée : retard dans w
attribute vec4 iB; // vitesse de départ et genre (−1 canon fixe, 0/1 char, 2+k volée k)
uniform float uT;
uniform mat4 uCar[2];
uniform vec4 uCarV;
uniform float uOn;
uniform vec4 uPuff[${PUFF.slots}];
`;

const MOVE = /* glsl */ `
vec3 o; float age; float life; float sz = 1.0;
if ( iB.w > 1.5 ) {
  vec4 p = uPuff[ int( iB.w - 1.5 ) ];
  o = p.xyz; age = uT - p.w - iA.w; life = ${PUFF.life.toFixed(1)};
} else {
  float t = uT + iA.w * ${CANNON.period.toFixed(1)};
  age = mod( t, ${CANNON.period.toFixed(1)} ) - fract( iA.w * 91.7 + iB.x * 3.1 ) * 0.5; life = ${CANNON.life.toFixed(1)};
  if ( iB.w < -0.5 ) o = iA.xyz;
  else {
    int c = int( iB.w + 0.5 );
    o = ( uCar[ c ] * vec4( iA.xyz, 1.0 ) ).xyz;
    vec2 v = c == 0 ? uCarV.xy : uCarV.zw;
    o.xz -= v * max( age, 0.0 ); // la gerbe reste là où elle est partie
    sz = uOn;
  }
}
float a = max( age, 0.0 );
// frottement de l'air : montée vive, puis chute lente en tournoyant
float k = 1.7, fall = iB.w > 1.5 ? 1.9 : 1.15;
float e = ( 1.0 - exp( - k * a ) ) / k;
vec3 q = o + vec3( iB.x * e, ( iB.y + fall ) * e - fall * a, iB.z * e );
float seed = iA.w * 17.0 + iB.x * 5.0 + iB.z * 9.0;
q.xz += 0.25 * vec2( sin( a * 1.7 + seed ), cos( a * 1.4 + seed ) ) * min( a, 1.5 );
q.y = max( q.y, o.y - ( iB.w > 1.5 ? 0.06 : 2.35 ) );
sz *= step( 0.0, age ) * smoothstep( 0.0, 0.25, a ) * ( 1.0 - smoothstep( life - 0.7, life, a ) );
sz *= smoothstep( 2.5, 6.0, length( ( modelViewMatrix * vec4( q, 1.0 ) ).xyz ) );
float r1 = seed + a * 2.6, r2 = seed * 1.7 + a * 1.9;
vec3 f = vec3( position.x * cos( r1 ), position.x * sin( r1 ), 0.0 ) + position.y * vec3( - sin( r1 ) * sin( r2 ), cos( r1 ) * sin( r2 ), cos( r2 ) );
vec4 mvPosition = modelViewMatrix * vec4( q + f * sz, 1.0 );
gl_Position = projectionMatrix * mvPosition;
`;

export class Confetti {
  readonly mesh: THREE.InstancedMesh;
  readonly puffs: THREE.Vector4[] = Array.from({ length: PUFF.slots }, () => new THREE.Vector4(0, -1000, 0, -1e6));
  private readonly uT = { value: 0 };
  private readonly uOn = { value: 1 };
  private readonly uCar: { value: THREE.Matrix4[] };
  private readonly uCarV = { value: new THREE.Vector4() };
  private readonly next = new Float64Array(MAX_KARTS);
  private readonly prev = new Float64Array(MAX_KARTS * 2);
  private slot = 0;
  private lastTime = -1e9;
  calm = false;

  /** `cars` : matrices monde des plateaux roulants. */
  constructor(cannons: readonly Cannon[], cars: THREE.Matrix4[]) {
    this.uCar = { value: cars };
    const nPuff = PUFF.slots * PUFF.flakes;
    const n = nPuff + cannons.length * CANNON.flakes;
    const a = new Float32Array(n * 4);
    const b = new Float32Array(n * 4);
    const rand = mulberry32(2030);
    const geo = new THREE.PlaneGeometry(0.17, 0.12);
    geo.deleteAttribute('normal');
    geo.deleteAttribute('uv');
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    mat.name = 'confettis';
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uT: this.uT, uOn: this.uOn, uCar: this.uCar, uCarV: this.uCarV, uPuff: { value: this.puffs } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <project_vertex>', MOVE);
    };
    mat.customProgramCacheKey = () => 'ek-confettis';
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    const c = new THREE.Color();
    const I = new THREE.Matrix4();
    let i = 0;
    const put = (A: readonly number[], B: readonly number[]): void => {
      a.set(A, i * 4);
      b.set(B, i * 4);
      mesh.setMatrixAt(i, I);
      mesh.setColorAt(i, c.setHex(CONFETTI_COLORS[Math.floor(rand() * CONFETTI_COLORS.length)]));
      i++;
    };
    // les volées d'abord, puis les canons entrelacés : n'en dessiner que le début les éclaircit tous pareil
    for (let f = 0; f < PUFF.flakes; f++)
      for (let k = 0; k < PUFF.slots; k++) {
        const w = rand() * 6.283;
        put([0, 0, 0, rand() * 0.12], [Math.cos(w) * (0.8 + rand() * 1.6), 1.6 + rand() * 1.8, Math.sin(w) * (0.8 + rand() * 1.6), 2 + k]);
      }
    for (let f = 0; f < CANNON.flakes; f++)
      cannons.forEach((k, q) => {
        const w = rand() * 6.283;
        const r = 1.2 + rand() * 3;
        put([k.x, k.y, k.z, (q * 0.381966) % 1], [k.vx + Math.cos(w) * r, 7 + rand() * 5, k.vz + Math.sin(w) * r, k.car]);
      });
    geo.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4));
    geo.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4));
    mesh.name = 'monistrol:conscrits:confettis';
    mesh.frustumCulled = false;
    mesh.userData.bankAware = true;
    const spots = new Float32Array(cannons.filter((k) => k.car < 0).flatMap((k) => [k.x, k.z]));
    mesh.onBeforeRender = (renderer, _s, camera) => {
      const low = !renderer.shadowMap.enabled;
      const e = camera.matrixWorld.elements;
      const x = e[12] * mesh.matrixWorld.elements[0]; // miroir : x symétrisé
      const far = low ? VIEW[1] : VIEW[0];
      let near = false;
      for (let s = 0; s < spots.length && !near; s += 2) near = (spots[s] - x) ** 2 + (spots[s + 1] - e[14]) ** 2 < far * far;
      for (let s = 0; s < cars.length && !near && this.uOn.value > 0; s++) near = (cars[s].elements[12] - x) ** 2 + (cars[s].elements[14] - e[14]) ** 2 < far * far;
      mesh.count = near ? Math.ceil(n * (this.calm ? CALM : 1) * (low ? LOW : 1)) : 0;
    };
    this.mesh = mesh;
  }

  /** Chaque image : temps de course, vitesse des chars. */
  show(time: number, on: boolean, v0x: number, v0z: number, v1x: number, v1z: number): void {
    this.uT.value = time;
    this.uOn.value = on ? 1 : 0;
    this.uCarV.value.set(v0x, v0z, v1x, v1z);
  }

  /** Volées soulevées par les karts qui roulent sur le tapis (`carpet`). */
  kick(time: number, karts: readonly THREE.Vector3[], count: number, carpet: (p: THREE.Vector3) => number): void {
    if (time < this.lastTime - 0.5) {
      // nouvelle course
      for (const p of this.puffs) p.w = -1e6;
      this.next.fill(-1e9);
    }
    const dt = time - this.lastTime;
    this.lastTime = time;
    const n = Math.min(count, karts.length, MAX_KARTS);
    for (let i = 0; i < n; i++) {
      const p = karts[i];
      const dx = p.x - this.prev[i * 2];
      const dz = p.z - this.prev[i * 2 + 1];
      this.prev[i * 2] = p.x;
      this.prev[i * 2 + 1] = p.z;
      if (dt <= 0 || time < this.next[i] || (this.calm && i > 0)) continue;
      const moved = dx * dx + dz * dz;
      if (moved < (6 * dt) ** 2 || moved > 25) continue;
      const y = carpet(p);
      if (Number.isNaN(y) || p.y - y > 0.5) continue;
      this.next[i] = time + PUFF.every * (this.calm ? 2 : 1);
      this.puffs[this.slot].set(p.x - dx * 2, y + 0.12, p.z - dz * 2, time);
      this.slot = (this.slot + 1) % PUFF.slots;
    }
  }
}
