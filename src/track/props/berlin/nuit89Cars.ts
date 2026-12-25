/**
 * Berlin, nuit du 9 novembre 1989 — la file des petites voitures carrées, toutes inventées : bondées, phares allumés,
 * valises et tapis roulé sur le toit, bouquets sur le capot, bras qui saluent aux fenêtres. Deux files avancent au pas
 * entre deux passages illuminés ; à part, une voiturette pétarade et sautille. Repère : avant vers +z, roues à y = 0.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';
import { drawByDistance, type ManifClock } from '../paris/manifFigures';

/** Encombrement d'une voiture (m), pas de la file (m), allure moyenne (m/s). */
export const CAR = { l: 3.3, w: 1.56, h: 1.46, step: 4.7, speed: 0.85 } as const;
/** Voiturette qui pétarade : période (s) et hauteur (m) des sauts. */
export const POP = { period: 3.4, hop: 0.24 } as const;

const PAINT = [0x9fc4d8, 0xf0e2b8, 0x8fb88a, 0xe0a25a, 0xf4f0e2, 0xc8584a, 0xb9a6d0, 0x6fa8a0] as const;
const BAGS = [0x9a5a34, 0xc8382e, 0x3f7fa8, 0xd9a441, 0x5f8a4f] as const;

export interface Lane {
  /** Départ et arrivée, au sol. */
  a: THREE.Vector3;
  b: THREE.Vector3;
}

export interface Parked {
  m: THREE.Matrix4;
  /** Pétarade et sautille. */
  pops: boolean;
}

const [OWN, BODY, BAG, GLOW] = [0, 1, 2, 3];

function carGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const part: number[] = [];
  const c = new THREE.Color();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  let P: readonly [number, number] = [OWN, 0];
  const set = (channel: number, hex = 0xffffff, wave = 0): void => {
    P = [channel, wave];
    c.setHex(hex);
  };
  type V3 = readonly [number, number, number];
  const quad = (p0: V3, p1: V3, p2: V3, p3: V3): void => {
    a.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    b.set(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]);
    a.cross(b).normalize();
    for (const v of [p0, p1, p2, p0, p2, p3]) {
      pos.push(...v);
      nor.push(a.x, a.y, a.z);
      col.push(c.r, c.g, c.b);
      part.push(...P);
    }
  };
  /** Bloc : base (demi-largeur, z0, z1) à y0, sommet à y1 ; sans dessous. */
  const block = (y0: number, y1: number, w0: number, z0: number, z1: number, w1 = w0, z2 = z0, z3 = z1, x = 0): void => {
    const B: V3[] = [[x - w0, y0, z1], [x + w0, y0, z1], [x + w0, y0, z0], [x - w0, y0, z0]];
    const T: V3[] = [[x - w1, y1, z3], [x + w1, y1, z3], [x + w1, y1, z2], [x - w1, y1, z2]];
    for (let i = 0; i < 4; i++) quad(B[i], B[(i + 1) % 4], T[(i + 1) % 4], T[i]);
    quad(T[0], T[1], T[2], T[3]);
  };
  const ranges: Array<readonly [number, number]> = [];
  for (const level of [0, 1, 2]) {
    const start = pos.length / 3;
    const near = level === 0;
    // roues
    set(OWN, 0x23252b);
    if (level < 2) for (const x of [-0.66, 0.66]) for (const z of [-1.02, 1.02]) {
      const s = Math.sign(x);
      const n = near ? 7 : 5;
      const at = (k: number, r: number): V3 => [x + s * 0.09, 0.3 + Math.cos((k / n) * Math.PI * 2) * r, z - s * Math.sin((k / n) * Math.PI * 2) * r];
      for (let k = 0; k < n; k++) quad(at(k, 0.3), at(k + 1, 0.3), [x + s * 0.09, 0.3, z], [x + s * 0.09, 0.3, z]);
      if (!near) continue;
      set(OWN, 0xd8dce0);
      for (let k = 0; k < 5; k++) quad([x + s * 0.1, 0.3 + Math.cos((k / 5) * 6.2832) * 0.14, z - s * Math.sin((k / 5) * 6.2832) * 0.14], [x + s * 0.1, 0.3 + Math.cos(((k + 1) / 5) * 6.2832) * 0.14, z - s * Math.sin(((k + 1) / 5) * 6.2832) * 0.14], [x + s * 0.1, 0.3, z], [x + s * 0.1, 0.3, z]);
      set(OWN, 0x23252b);
    }
    // caisse, pare-chocs
    set(BODY);
    block(0.26, 0.82, 0.74, -1.6, 1.6, 0.72, -1.54, 1.52);
    if (level < 2) {
      set(OWN, 0xcfd4d8);
      block(0.26, 0.38, 0.76, 1.58, 1.65);
      block(0.26, 0.38, 0.76, -1.65, -1.58);
    }
    // habitacle : lumière chaude, passagers serrés, montants
    set(GLOW, 0xc98a4a);
    block(0.8, 1.26, 0.67, -1.0, 0.72, 0.6, -0.86, 0.44);
    set(BODY);
    block(1.26, 1.36, 0.66, -0.94, 0.52, 0.6, -0.84, 0.4);
    if (level < 2) {
      for (const s of [-1, 1]) for (const z of [-0.92, -0.14, 0.58]) block(0.8, 1.28, 0.04, z - 0.05, z + 0.05, 0.04, z - 0.05 - (z > 0.4 ? 0.16 : 0), z + 0.05 - (z > 0.4 ? 0.16 : 0), s * 0.66);
      // têtes aux fenêtres
      for (const [i, [x, z]] of ([[-0.68, 0.18], [0.68, 0.24], [-0.7, -0.5], [0.7, -0.56], [0.24, 0.56], [-0.28, 0.58]] as const).entries()) {
        set(OWN, [0xf0c8a4, 0xd9a37a, 0xf6d7bb, 0xc98f66][i % 4]);
        block(0.86, 1.1, 0.12, z - 0.12, z + 0.12, 0.12, z - 0.12, z + 0.12, x);
        set(OWN, [0xc8382e, 0x5a3b22, 0xf2c53d, 0x3f7fa8, 0x2b1d14, 0xf4f0e2][i]);
        block(1.08, 1.2, 0.13, z - 0.13, z + 0.13, 0.08, z - 0.08, z + 0.08, x);
      }
      // mouchoirs qui saluent
      for (const [s, z] of [[-1, 0.42], [1, -0.32], [-1, -0.74]] as const) {
        set(OWN, 0xe8c8a0, s);
        quad([s * 0.7, 0.96, z - 0.05], [s * 0.7, 0.96, z + 0.05], [s * 1.0, 1.42, z + 0.04], [s * 1.0, 1.42, z - 0.04]);
        quad([s * 0.7, 0.96, z + 0.05], [s * 0.7, 0.96, z - 0.05], [s * 1.0, 1.42, z - 0.04], [s * 1.0, 1.42, z + 0.04]);
        set(GLOW, [0xfff2d8, 0xffa0b4, 0xffe27a][s > 0 ? 1 : z > 0 ? 0 : 2], s);
        for (const g of [1, -1]) quad([s * 1.0, 1.4, z - 0.12 * g], [s * 1.0, 1.4, z + 0.12 * g], [s * 1.16, 1.66, z + 0.14 * g], [s * 1.12, 1.64, z - 0.14 * g]);
      }
    }
    // toit : valises, tapis roulé
    set(BAG);
    block(1.38, 1.68, 0.42, -0.8, -0.24);
    set(OWN, 0xf0dcae);
    block(1.38, 1.62, 0.34, -0.18, 0.3);
    if (level < 2) {
      set(OWN, 0xc8584a);
      block(1.68, 1.86, 0.52, -0.62, -0.42);
      set(OWN, 0x5a3a24);
      for (const x of [-0.24, 0.24]) block(1.38, 1.7, 0.03, -0.82, -0.22, 0.03, -0.82, -0.22, x);
    }
    // phares, feux, bouquet sur le capot
    set(GLOW, 0xfff0c0);
    for (const x of [-0.5, 0.5]) quad([x - 0.14, 0.5, 1.6], [x + 0.14, 0.5, 1.6], [x + 0.14, 0.74, 1.57], [x - 0.14, 0.74, 1.57]);
    set(GLOW, 0xe23a2c);
    for (const x of [-0.6, 0.6]) quad([x + 0.1, 0.52, -1.61], [x - 0.1, 0.52, -1.61], [x - 0.1, 0.7, -1.6], [x + 0.1, 0.7, -1.6]);
    if (near) {
      set(OWN, 0x4f8a3f);
      block(0.82, 0.88, 0.16, 0.92, 1.28, 0.12, 0.96, 1.24, 0.12);
      for (const [i, [x, z]] of ([[0.02, 1.0], [0.2, 1.04], [0.08, 1.2], [0.22, 1.2]] as const).entries()) {
        set(OWN, [0xff5a6e, 0xffd23f, 0xffffff, 0xff9fc4][i]);
        block(0.87, 0.95, 0.06, z - 0.06, z + 0.06, 0.03, z - 0.03, z + 0.03, x);
      }
      set(OWN, 0x3a3e45);
      quad([-0.3, 0.44, 1.61], [0.3, 0.44, 1.61], [0.3, 0.7, 1.58], [-0.3, 0.7, 1.58]);
    }
    ranges.push([start, pos.length / 3 - start]);
  }
  const g = new THREE.BufferGeometry();
  g.userData.ranges = ranges;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor.map((v) => Math.round(v * 127))), 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(col.map((v) => Math.round(v * 255))), 3, true));
  g.setAttribute('aCar', new THREE.BufferAttribute(new Int8Array(part), 2));
  return g;
}

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _r = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

/** Chemin parcouru (m) par la voiture `i` d'une file : elle avance, s'arrête presque, repart, un peu après la précédente. */
export function crawl(time: number, i: number): number {
  const w = 1.05;
  const t = time - i * 0.3;
  return CAR.speed * (t + (0.92 * Math.sin(w * t)) / w);
}

/** Saut de la voiturette (m) : deux bonds rapprochés, puis elle reprend son souffle. */
export function popAt(time: number): number {
  const c = ((time % POP.period) + POP.period) % POP.period;
  const hop = (u: number): number => (u > 0 && u < 0.42 ? Math.sin((u / 0.42) * Math.PI) : 0);
  return POP.hop * (hop(c - 0.3) + 0.7 * hop(c - 0.8));
}

let shared: THREE.BufferGeometry | null = null;
/** Mêmes tampons pour toutes les files, plage dessinée propre à chacune. */
function carShape(): THREE.BufferGeometry {
  shared ??= carGeometry();
  const g = new THREE.BufferGeometry();
  for (const k of Object.keys(shared.attributes)) g.setAttribute(k, shared.getAttribute(k));
  g.userData.ranges = shared.userData.ranges;
  return g;
}

export class CarQueue {
  readonly mesh: THREE.InstancedMesh;
  /** Voitures par file, puis voitures garées. */
  readonly perLane: readonly number[];
  private readonly dirs: ReadonlyArray<{ yaw: THREE.Quaternion; len: number }>;

  constructor(name: string, readonly lanes: readonly Lane[], readonly parked: readonly Parked[], clock: ManifClock) {
    this.perLane = lanes.map((l) => Math.floor(l.a.distanceTo(l.b) / CAR.step));
    this.dirs = lanes.map((l) => ({ yaw: new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(l.b.x - l.a.x, l.b.z - l.a.z)), len: l.a.distanceTo(l.b) }));
    const n = this.perLane.reduce((a, b) => a + b, 0) + parked.length;
    const mat = createToonMaterial({ vertexColors: true });
    mat.name = 'voitures-carrees';
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = clock.uT;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uT;\nattribute vec2 aCar;\nattribute vec3 iBody;\nattribute vec4 iBag;\nvarying float vGlow;')
        .replace('#include <color_vertex>', '#include <color_vertex>\nif ( aCar.x > 0.5 && aCar.x < 1.5 ) vColor.rgb = iBody; else if ( aCar.x > 1.5 && aCar.x < 2.5 ) vColor.rgb = iBag.rgb;\nvGlow = aCar.x > 2.5 ? 0.85 : 0.22;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nif ( aCar.y != 0.0 ) { float h = transformed.y - 0.96; transformed.z += h * 0.6 * sin( uT * 3.6 + iBag.w * 40.0 + position.z * 9.0 ); }\ntransformed.y += 0.012 * sin( uT * 17.0 + iBag.w * 40.0 ) * step( 0.5, transformed.y );');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGlow;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vGlow;');
    };
    mat.customProgramCacheKey = () => 'ek-voitures-carrees';
    const mesh = new THREE.InstancedMesh(carShape(), mat, n);
    mesh.name = name;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const body = new Uint8Array(n * 3);
    const bag = new Uint8Array(n * 4);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      c.setHex(PAINT[(i * 3) % PAINT.length]);
      body.set([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)], i * 3);
      c.setHex(BAGS[(i * 2) % BAGS.length]);
      bag.set([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), Math.round(((i * 0.618) % 1) * 255)], i * 4);
    }
    mesh.geometry.setAttribute('iBody', new THREE.InstancedBufferAttribute(body, 3, true));
    mesh.geometry.setAttribute('iBag', new THREE.InstancedBufferAttribute(bag, 4, true));
    this.mesh = mesh;
    this.update(0);
    mesh.computeBoundingSphere();
    if (mesh.boundingSphere) mesh.boundingSphere.radius += CAR.step;
    drawByDistance(mesh, n, mesh.boundingSphere?.radius ?? 0, 130);
  }

  /** Fonction pure du temps de course ; n'alloue rien. */
  update(time: number): void {
    let k = 0;
    for (let l = 0; l < this.lanes.length; l++) {
      const { a, b } = this.lanes[l];
      const { yaw, len } = this.dirs[l];
      const n = this.perLane[l];
      const loop = n * CAR.step;
      for (let i = 0; i < n; i++) {
        const d = (((i * CAR.step + crawl(time, n - i)) % loop) + loop) % loop;
        const f = d / loop;
        // aux deux bouts, la voiture est derrière le rideau de lumière : elle y grandit ou s'y efface
        const s = Math.max(0.001, Math.min(1, Math.min(d, loop - d) / 0.9));
        _p.lerpVectors(a, b, (f * loop + (len - loop) / 2) / len);
        this.mesh.setMatrixAt(k++, _m.compose(_p, yaw, _s.setScalar(s)));
      }
    }
    for (let i = 0; i < this.parked.length; i++) {
      const { m, pops } = this.parked[i];
      const h = pops ? popAt(time) : 0;
      _r.compose(_p.set(0, h, 0), _q.setFromAxisAngle(_s.set(1, 0, 0), -h * 0.35), _s.setScalar(1));
      this.mesh.setMatrixAt(k++, _m.multiplyMatrices(m, _r));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
