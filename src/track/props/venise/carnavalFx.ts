/**
 * Venise, carnaval — confettis et serpentins en l'air : une fine pluie autour de chaque caméra, des volées soulevées par
 * les karts et le grand lâcher du dernier tour. Un seul `InstancedMesh` ; toute la chute est calculée dans le vertex
 * shader (aucune allocation par image). Près de l'objectif, les pièces rétrécissent : la route reste lisible.
 */
import * as THREE from 'three';
import { mulberry32 } from '../../TrackBuilder';

export const FESTA_COLORS = [0xff4f5e, 0xffc928, 0x35b0f0, 0x4fcf7a, 0xff86cf, 0xffffff, 0xa06bff, 0xff9436] as const;

/** Pluie : boîte (m) répétée autour de la caméra, pièces en temps normal et pendant le lâcher. */
export const RAIN = { side: 64, height: 15, calmPieces: 170, fullPieces: 1250 } as const;
/** Volées des karts : emplacements, pièces, durée (s), cadence par kart (s). */
export const PUFF = { slots: 24, pieces: 7, life: 1.5, every: 0.2 } as const;
/** Part dessinée en qualité basse ; en mouvements réduits. */
const LOW = 0.4;
const CALM = 0.35;
const MAX_KARTS = 16;

const HEAD = /* glsl */ `
#include <common>
attribute vec4 iA; // pluie : place dans la boîte (0..1) et graine ; volée : retard dans w
attribute vec4 iB; // vitesse de départ ; w : −1 pluie, k volée k
uniform float uT;
uniform float uRace;
uniform vec4 uPuff[${PUFF.slots}];
`;

const MOVE = /* glsl */ `
vec3 q; float sz = 1.0; float seed = iA.w * 40.0; float a = uT + seed; float len = 1.0;
if ( iB.w < -0.5 ) {
  vec3 box = vec3( ${RAIN.side.toFixed(1)}, ${RAIN.height.toFixed(1)}, ${RAIN.side.toFixed(1)} );
  vec3 cam = vec3( cameraPosition.x * modelMatrix[ 0 ][ 0 ], 0.0, cameraPosition.z );
  float slow = 0.75 + 0.5 * fract( iA.w * 7.3 );
  vec3 p = iA.xyz * box + vec3( uT * 0.5 + 0.7 * sin( a * 0.8 ), - uT * 1.35 * slow, uT * 0.3 + 0.7 * cos( a * 0.7 ) );
  q.xz = mod( p.xz - cam.xz + 0.5 * box.xz, box.xz ) - 0.5 * box.xz + cam.xz;
  q.y = mod( p.y, box.y );
  // naît et disparaît en fondu de taille : en haut, au sol, au bord de la boîte
  vec2 rim = abs( q.xz - cam.xz ) / ( 0.5 * box.xz );
  sz = smoothstep( 0.0, 0.5, q.y ) * smoothstep( box.y, box.y - 1.5, q.y ) * smoothstep( 1.0, 0.85, max( rim.x, rim.y ) );
  if ( fract( iA.w * 13.7 ) > 0.86 ) len = 5.0; // serpentin
} else {
  vec4 p = uPuff[ int( iB.w + 0.5 ) ];
  float t = uRace - p.w - iA.w;
  float s = max( t, 0.0 );
  float e = ( 1.0 - exp( - 1.8 * s ) ) / 1.8;
  q = p.xyz + vec3( iB.x * e, ( iB.y + 2.0 ) * e - 2.0 * s, iB.z * e );
  q.y = max( q.y, p.y - 0.06 );
  sz = step( 0.0, t ) * smoothstep( 0.0, 0.15, s ) * ( 1.0 - smoothstep( ${(PUFF.life - 0.4).toFixed(2)}, ${PUFF.life.toFixed(2)}, s ) );
  a = s * 1.6 + seed;
}
sz *= smoothstep( 3.0, 8.0, length( ( modelViewMatrix * vec4( q, 1.0 ) ).xyz ) );
float r1 = seed + a * 2.4, r2 = seed * 1.7 + a * 1.8;
vec3 f = position.x * len * vec3( cos( r1 ), sin( r1 ), 0.0 ) + position.y * vec3( - sin( r1 ) * sin( r2 ), cos( r1 ) * sin( r2 ), cos( r2 ) );
vec4 mvPosition = modelViewMatrix * vec4( q + f * sz, 1.0 );
gl_Position = projectionMatrix * mvPosition;
`;

export class FestaConfetti {
  readonly mesh: THREE.InstancedMesh;
  readonly puffs: THREE.Vector4[] = Array.from({ length: PUFF.slots }, () => new THREE.Vector4(0, -1000, 0, -1e6));
  /** Grand lâcher : 0 à 1. */
  release = 0;
  calm = false;
  private readonly uT = { value: 0 };
  private readonly uRace = { value: 0 };
  private readonly next = new Float64Array(MAX_KARTS).fill(-1e9);
  private readonly prev = new Float64Array(MAX_KARTS * 2);
  private slot = 0;
  private last = -1e9;

  /** `ribbons` : mêle des serpentins à la pluie (sinon, que de petites pièces). */
  constructor(name = 'venise:carnaval:confettis', colors: readonly number[] = FESTA_COLORS, ribbons = true) {
    const nPuff = PUFF.slots * PUFF.pieces;
    const n = nPuff + RAIN.fullPieces;
    const a = new Float32Array(n * 4);
    const b = new Float32Array(n * 4);
    const rand = mulberry32(1797);
    const geo = new THREE.PlaneGeometry(0.19, 0.12);
    geo.deleteAttribute('normal');
    geo.deleteAttribute('uv');
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    mat.name = 'confettis-venise';
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uT: this.uT, uRace: this.uRace, uPuff: { value: this.puffs } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', HEAD).replace('#include <project_vertex>', ribbons ? MOVE : MOVE.replace('len = 5.0', 'len = 1.3'));
    };
    mat.customProgramCacheKey = () => (ribbons ? 'ek-confettis-venise' : 'ek-confettis-sans-serpentin');
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    const I = new THREE.Matrix4();
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      if (i < nPuff) {
        const w = rand() * 6.283;
        const v = 0.8 + rand() * 1.7;
        a.set([0, 0, 0, rand() * 0.12], i * 4);
        b.set([Math.cos(w) * v, 1.7 + rand() * 2, Math.sin(w) * v, i % PUFF.slots], i * 4);
      } else {
        a.set([rand(), rand(), rand(), rand()], i * 4);
        b[i * 4 + 3] = -1;
      }
      mesh.setMatrixAt(i, I);
      mesh.setColorAt(i, c.setHex(colors[Math.floor(rand() * colors.length)]));
    }
    geo.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4));
    geo.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4));
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.userData.bankAware = true;
    mesh.onBeforeRender = (renderer) => {
      const rain = RAIN.calmPieces + (RAIN.fullPieces - RAIN.calmPieces) * this.release;
      mesh.count = nPuff + Math.ceil(rain * (this.calm ? CALM : 1) * (renderer.shadowMap.enabled ? 1 : LOW));
    };
    this.mesh = mesh;
  }

  /** Chute : horloge du décor (tourne aussi avant le départ). */
  tick(time: number): void {
    this.uT.value = time;
  }

  /** Volées soulevées par les karts ; `floor(p)` : hauteur de la chaussée jonchée, NaN ailleurs. N'alloue rien. */
  kick(time: number, karts: readonly THREE.Vector3[], count: number, floor: (p: THREE.Vector3) => number): void {
    this.uRace.value = time;
    if (time < this.last - 0.5) {
      // nouvelle course
      for (const p of this.puffs) p.w = -1e6;
      this.next.fill(-1e9);
    }
    const dt = time - this.last;
    this.last = time;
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
      const y = floor(p);
      if (Number.isNaN(y) || p.y - y > 0.5) continue;
      this.next[i] = time + PUFF.every * (this.calm ? 2 : 1);
      this.puffs[this.slot].set(p.x - dx * 2, y + 0.12, p.z - dz * 2, time);
      this.slot = (this.slot + 1) % PUFF.slots;
    }
  }
}

/** Avancement du grand lâcher : dernier tour du meneur, monte en quelques secondes. */
export function releaseAt(leadLaps: number, laps: number): number {
  const u = Math.max(0, Math.min(1, (leadLaps - (laps - 1)) / 0.04));
  return laps > 0 ? u * u * (3 - 2 * u) : 0;
}
