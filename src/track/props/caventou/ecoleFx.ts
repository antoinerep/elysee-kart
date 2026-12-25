/**
 * Caventou, « Sortie d'école » — ce qui vole : avion en papier géant au-dessus de la rue d'Arsonval, cerfs-volants du
 * square, avions en papier et confettis de cahier du dernier tour. Tout dépend du temps de course, sans allocation.
 */
import * as THREE from 'three';
import { createToonMaterial, mulberry32 } from '../../TrackBuilder';
import { FestaConfetti } from '../venise/carnavalFx';
import { Mass, UP } from './kit';
import { plain } from './props';
import { STREET } from './town';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const PAPER = 0xfdfbf2;
const SHADE = 0xe3e2da;
const RULE = 0x8fb8e6;
const MARGIN = 0xe8788a;

/** Papier des confettis : blanc, réglures bleues, marge rouge, buvard, gommettes. */
const CONFETTI = [0xffffff, 0xffffff, 0x5aa9f0, 0xf0596f, 0xffcf2b, 0x8fc7ff, 0x4fc46a, 0xf28c1e] as const;

// ------------------------------------------------------------------ avion géant

/** Boucle au-dessus de la rue : abscisses (m) sur Arsonval, écart à l'axe, vitesse (m/s), altitude et ondulation (m). */
export const GIANT = { u0: 98, u1: 146, r: 4, speed: 7, y: 12.2, wave: 1.3, length: 7.4, half: 2.7 } as const;
const GIANT_TURN = Math.PI * GIANT.r;
const GIANT_LAP = 2 * (GIANT.u1 - GIANT.u0) + 2 * GIANT_TURN;

function dart(length: number, half: number, ruled: boolean): THREE.BufferGeometry {
  const m = new Mass();
  const h = length / 2;
  const down = V(0, -1, 0);
  const keel = -0.16 * length;
  for (const s of [-1, 1]) {
    const nose = V(0, 0, h);
    const tail = V(s * 0.05 * length, 0.02 * length, -h);
    const tip = V(s * half, 0.05 * length, -h * 0.92);
    m.poly([nose, tail, tip], PAPER, UP);
    m.poly([nose, tail, tip], SHADE, down);
    // pli : deux joues qui se rejoignent dessous
    m.poly([nose, tail, V(0, keel, -h * 0.86)], SHADE, V(s, 0, 0));
    m.poly([nose, tail, V(0, keel, -h * 0.86)], PAPER, V(-s, 0, 0));
    if (!ruled) continue;
    // réglures parallèles au bord de fuite, marge rouge le long du pli
    const on = (f: number, g: number, dy: number): THREE.Vector3 => nose.clone().lerp(tail, f).lerp(nose.clone().lerp(tip, f), g).add(V(0, dy, 0));
    for (const [dy, dir] of [[0.02, UP], [-0.02, down]] as const) {
      for (let k = 2; k < 11; k++) m.poly([on(k / 11, 0.12, dy), on(k / 11, 1, dy), on(k / 11 + 0.012, 1, dy), on(k / 11 + 0.012, 0.12, dy)], RULE, dir);
      m.poly([on(0.12, 0.1, dy * 1.4), on(1, 0.1, dy * 1.4), on(1, 0.125, dy * 1.4), on(0.12, 0.125, dy * 1.4)], MARGIN, dir);
    }
  }
  return plain(m);
}

export interface Flight {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  bank: number;
}

/** Position de l'avion géant. N'alloue rien. */
export function giantAt(time: number, o: Flight): Flight {
  const { u0, u1, r } = GIANT;
  const len = u1 - u0;
  const d = (((time * GIANT.speed) % GIANT_LAP) + GIANT_LAP) % GIANT_LAP;
  let u: number;
  let lat: number;
  let a: number;
  if (d < len) {
    u = u0 + d;
    lat = -r;
    a = 0;
  } else if (d < len + GIANT_TURN) {
    a = (d - len) / r;
    u = u1 + Math.sin(a) * r;
    lat = -Math.cos(a) * r;
  } else if (d < 2 * len + GIANT_TURN) {
    a = Math.PI;
    u = u1 - (d - len - GIANT_TURN);
    lat = r;
  } else {
    a = Math.PI + (d - 2 * len - GIANT_TURN) / r;
    u = u0 + Math.sin(a) * r;
    lat = -Math.cos(a) * r;
  }
  const s = STREET.arsonval;
  o.x = s.a[0] + s.d[0] * u - s.d[1] * lat;
  o.z = s.a[1] + s.d[1] * u + s.d[0] * lat;
  const w = (4 * Math.PI) / GIANT_LAP;
  o.y = GIANT.y + GIANT.wave * Math.sin(d * w);
  o.pitch = -Math.atan(GIANT.wave * w * Math.cos(d * w));
  o.yaw = s.yaw - a;
  o.bank = 0.06 * Math.sin(time * 1.3) + (d < len || (d > len + GIANT_TURN && d < 2 * len + GIANT_TURN) ? 0 : 0.55 * Math.abs(Math.sin(a)));
  return o;
}

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _m = new THREE.Matrix4();
const ONE = new THREE.Vector3(1, 1, 1);

export class GiantPlane {
  readonly mesh: THREE.Mesh;
  private readonly at: Flight = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bank: 0 };

  constructor() {
    this.mesh = new THREE.Mesh(dart(GIANT.length, GIANT.half, true), createToonMaterial({ vertexColors: true, emissive: 0x5c5c58 }));
    this.mesh.name = 'caventou:ecole:avion-geant';
    this.mesh.castShadow = true;
    this.show(0);
  }

  show(time: number): void {
    const f = giantAt(time, this.at);
    this.mesh.position.set(f.x, f.y, f.z);
    this.mesh.quaternion.setFromEuler(_e.set(f.pitch, f.yaw, f.bank, 'YXZ'));
  }
}

// ------------------------------------------------------------------ cerfs-volants

export interface KiteSpot {
  /** Main de l'enfant. */
  x: number;
  y: number;
  z: number;
  color: number;
}
/** Cap du vent (rad), longueur du fil (m). */
const WIND = 2.5;
const STRING = 10.5;

function kite(): THREE.BufferGeometry {
  const m = new Mass();
  const top = V(0, STRING * 0.9, STRING * 0.42);
  let from = V(0, 0, 0);
  for (let k = 1; k <= 4; k++) {
    // fil légèrement creusé par le vent
    const f = k / 4;
    const to = top.clone().multiplyScalar(f).add(V(0, -0.7 * Math.sin(Math.PI * f), 0));
    m.tube(from, to, 0.018, 0x5a5f66, 3);
    from = to;
  }
  const at = (x: number, y: number): THREE.Vector3 => V(top.x + x, top.y + y * 0.8, top.z + y * 0.6);
  const front = V(0, 0.6, -0.8);
  const back = front.clone().negate();
  for (const n of [front, back]) {
    m.poly([at(0, 1.15), at(0.85, 0.2), at(0, 0.2)], 0xffffff, n);
    m.poly([at(0, 1.15), at(-0.85, 0.2), at(0, 0.2)], 0xdedede, n);
    m.poly([at(0, -1.4), at(0.85, 0.2), at(0, 0.2)], 0xdedede, n);
    m.poly([at(0, -1.4), at(-0.85, 0.2), at(0, 0.2)], 0xffffff, n);
    for (let k = 0; k < 4; k++) {
      const [x, y] = [0.25 * Math.sin(k * 1.9), -1.75 - k * 0.55];
      m.poly([at(x, y), at(x + 0.26, y + 0.14), at(x + 0.26, y - 0.14)], 0xffffff, n);
      m.poly([at(x, y), at(x - 0.26, y + 0.14), at(x - 0.26, y - 0.14)], 0xffffff, n);
    }
  }
  return plain(m);
}

export class Kites {
  readonly mesh: THREE.InstancedMesh;
  calm = 1;

  constructor(private readonly spots: readonly KiteSpot[]) {
    const mesh = new THREE.InstancedMesh(kite(), createToonMaterial({ vertexColors: true }), spots.length);
    mesh.name = 'caventou:ecole:cerfs-volants';
    const c = new THREE.Color();
    spots.forEach((k, i) => mesh.setColorAt(i, c.setHex(k.color)));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh = mesh;
    this.show(0);
    mesh.computeBoundingSphere();
    mesh.boundingSphere!.radius += 3;
  }

  show(time: number): void {
    for (let i = 0; i < this.spots.length; i++) {
      const k = this.spots[i];
      const t = time + i * 2.7;
      _e.set(0.1 * this.calm * Math.sin(t * 0.8), WIND + 0.28 * this.calm * Math.sin(t * 0.55), 0.08 * this.calm * Math.sin(t * 1.1), 'YXZ');
      this.mesh.setMatrixAt(i, _m.compose(_p.set(k.x, k.y, k.z), _q.setFromEuler(_e), ONE));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ dernier tour

/** Lâcher du dernier tour : avions en papier dans une boîte (m) répétée autour de la caméra, au-dessus des karts. */
export const PLANES = { count: 90, side: 90, low: 4.6, high: 12.5 } as const;
const LOW = 0.45;
const CALM = 0.5;

const PLANE_HEAD = /* glsl */ `
#include <common>
attribute vec4 iA; // place dans la boîte (0..1), cap
uniform float uT;
uniform float uRelease;
`;
const PLANE_MOVE = /* glsl */ `
float seed = iA.y * 31.0 + iA.w;
float v = 4.0 + 3.0 * fract( iA.y * 9.7 );
float a = iA.w + 0.35 * sin( uT * 0.35 + seed );
vec2 dir = vec2( sin( iA.w ), cos( iA.w ) );
vec3 cam = cameraPosition;
vec2 w = iA.xz * ${PLANES.side.toFixed(1)} + dir * v * uT;
w = mod( w - cam.xz + ${(PLANES.side / 2).toFixed(1)}, ${PLANES.side.toFixed(1)} ) - ${(PLANES.side / 2).toFixed(1)};
vec2 rim = abs( w ) / ${(PLANES.side / 2).toFixed(1)};
vec3 q = vec3( cam.x + w.x, mix( ${PLANES.low.toFixed(1)}, ${PLANES.high.toFixed(1)}, iA.y ) + 0.7 * sin( uT * 0.9 + seed ), cam.z + w.y );
float sz = uRelease * smoothstep( 1.0, 0.86, max( rim.x, rim.y ) ) * smoothstep( 4.0, 10.0, length( q - cam ) );
float bank = 0.35 * sin( uT * 0.8 + seed ), dip = - 0.18 * cos( uT * 0.9 + seed );
vec3 f = position * sz;
f = vec3( f.x * cos( bank ) - f.y * sin( bank ), f.x * sin( bank ) + f.y * cos( bank ), f.z );
f = vec3( f.x, f.y * cos( dip ) - f.z * sin( dip ), f.y * sin( dip ) + f.z * cos( dip ) );
f = vec3( f.x * cos( a ) + f.z * sin( a ), f.y, - f.x * sin( a ) + f.z * cos( a ) );
vec4 mvPosition = viewMatrix * vec4( q + f, 1.0 );
gl_Position = projectionMatrix * mvPosition;
`;

export class PaperPlanes {
  readonly mesh: THREE.InstancedMesh;
  /** Lâcher : 0 à 1. */
  release = 0;
  calm = false;
  private readonly uT = { value: 0 };
  private readonly uRelease = { value: 0 };

  constructor() {
    const n = PLANES.count;
    const geo = dart(2, 0.78, false);
    geo.deleteAttribute('normal');
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
    mat.name = 'avions-papier';
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uT: this.uT, uRelease: this.uRelease });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', PLANE_HEAD).replace('#include <project_vertex>', PLANE_MOVE);
    };
    mat.customProgramCacheKey = () => 'ek-avions-papier';
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    const rand = mulberry32(1630);
    const a = new Float32Array(n * 4);
    const c = new THREE.Color();
    const I = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      a.set([rand(), rand(), rand(), rand() * 6.283], i * 4);
      mesh.setMatrixAt(i, I);
      mesh.setColorAt(i, c.setHex([0xffffff, 0xffe066, 0xffffff, 0x8fc7ff, 0xff9db5][i % 5]));
    }
    geo.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4));
    mesh.name = 'caventou:ecole:avions';
    mesh.frustumCulled = false;
    mesh.onBeforeRender = (renderer) => {
      mesh.count = this.release > 0 ? Math.ceil(n * (this.calm ? CALM : 1) * (renderer.shadowMap.enabled ? 1 : LOW)) : 0;
    };
    this.mesh = mesh;
  }

  show(time: number, release: number): void {
    this.release = release;
    this.uT.value = time;
    this.uRelease.value = release;
  }
}

/** Confettis de cahier : ceux de Venise, en papier, et seulement pendant le lâcher. */
export function paperConfetti(): FestaConfetti {
  const fx = new FestaConfetti('caventou:ecole:confettis', CONFETTI);
  const draw = fx.mesh.onBeforeRender;
  fx.mesh.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
    draw.call(fx.mesh, renderer, scene, camera, geometry, material, group);
    if (fx.release <= 0) fx.mesh.count = 0;
  };
  return fx;
}
