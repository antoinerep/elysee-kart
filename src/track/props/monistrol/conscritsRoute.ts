/**
 * Fête des conscrits — les chars qui roulent dans la montée : ils sortent d'un hangar, passent une barrière de champ,
 * tiennent leur droite sur la chaussée, puis rentrent dans un second hangar. Position = fonction pure du temps de course
 * (`CONSCRITS_FLOAT_SPEED`), donc la même pour tous en ligne. Loin des tremplins, du vol, du raccourci et du départ.
 */
import * as THREE from 'three';
import type { SoftObstacle } from '../../../core/types';
import * as T from '../../../physics/tuning';
import { createToonMaterial, mulberry32 } from '../../TrackBuilder';
import type { Duo } from '../lille/braderieStalls';
import { PropKit } from '../lille/kit';
import { FigureKit, type ManifClock } from '../paris/manifFigures';
import { DECK, FLOAT_LENGTH, hayWagon, rollingGeometry, TRACTOR, tractor, TRACTORS, type Axle } from './conscritsChars';
import type { Age, Banner, FeteSignKit } from './conscritsTexts';
import { WALL_HALF_WIDTH } from './layout';
import type { DecorCtx } from './shared';

/** Abscisses (m) : fond et porte du premier hangar, file atteinte, file quittée, porte et fond du second. */
export const ROUTE = { back0: 1074, door0: 1095, join: 1137, leave: 1232, door1: 1269, back1: 1289 } as const;
/** Latéral (m) des hangars. */
const BARN_LAT = 17;
/** Au-delà (m), un char qui quitte la route n'arrête plus personne : jamais de kart pincé contre le mur. */
const SOLID_MAX_LAT = 8.7;
export const ROLLING: ReadonlyArray<{ age: Age; tone: number; tail: Banner }> = [
  { age: 20, tone: 0, tail: 'tracteur' },
  { age: 60, tone: 3, tail: 'doublez' },
];
/** Cylindres : distance au nez du tracteur (m), rayon. */
const NOSE_TO_AXLE = TRACTOR.nose + TRACTOR.hook + DECK.hitch;
const CIRCLES: ReadonlyArray<readonly [number, number]> = [
  [1.3, 1.15], [2.9, 1.3], [4.7, 1],
  ...[5.1, 3.5, 1.9, 0.3, -1.2].map((z) => [NOSE_TO_AXLE - z, T.CONSCRITS_FLOAT_RADIUS] as const),
];
const STEP = 0.5;
const FAR = 1e5;

const smooth = (a: number, b: number, x: number): number => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Latéral (m) du chemin à l'abscisse `s`. */
export function routeLateral(s: number): number {
  const on = smooth(ROUTE.door0, ROUTE.join, s) * (1 - smooth(ROUTE.leave, ROUTE.door1, s));
  return BARN_LAT + (T.CONSCRITS_FLOAT_LATERAL - BARN_LAT) * on;
}

export interface Barn {
  frame: THREE.Matrix4;
  length: number;
  /** Porte côté +z (départ) ou −z (arrivée). */
  out: boolean;
}

interface GateSpan {
  d0: number;
  d1: number;
  s0: number;
  s1: number;
  hinges: Array<{ pos: THREE.Vector3; yaw: number; open: number }>;
  leaf: number;
}

/** Chemin rééchantillonné tous les `STEP` mètres, hangars et barrières ; construit avant le relief pour réserver la place. */
export class FloatRoute {
  readonly n: number;
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly z: Float32Array;
  private readonly lat: Float32Array;
  readonly length: number;
  /** Nez du tracteur au début et à la fin d'un passage (m sur le chemin) : tout le char est alors dans un hangar. */
  readonly head0: number;
  readonly cycle: number;
  readonly barns: Barn[] = [];
  readonly gates: GateSpan[] = [];

  constructor(ctx: DecorCtx) {
    const sp = ctx.spline;
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    const raw: Array<[number, number, number, number, number, number]> = []; // d, x, y, z, lat, s
    let d = 0;
    for (let s: number = ROUTE.back0; s <= ROUTE.back1; s += 0.25) {
      sp.frameAt(s, p, t, r);
      const lat = routeLateral(s);
      const x = p.x + r.x * lat;
      const z = p.z + r.z * lat;
      const road = sp.surfaceY(s, Math.min(lat, WALL_HALF_WIDTH));
      const y = road + (ctx.height(x, z) + 0.04 - road) * smooth(WALL_HALF_WIDTH - 0.5, WALL_HALF_WIDTH + 3, lat);
      const last = raw[raw.length - 1];
      if (last) d += Math.hypot(x - last[1], z - last[3]);
      raw.push([d, x, y, z, lat, s]);
    }
    this.length = d;
    this.n = Math.floor(d / STEP) + 1;
    this.x = new Float32Array(this.n);
    this.y = new Float32Array(this.n);
    this.z = new Float32Array(this.n);
    this.lat = new Float32Array(this.n);
    let j = 0;
    for (let i = 0; i < this.n; i++) {
      while (j + 2 < raw.length && raw[j + 1][0] < i * STEP) j++;
      const [a, b] = [raw[j], raw[j + 1]];
      const f = Math.min(1, Math.max(0, (i * STEP - a[0]) / (b[0] - a[0])));
      this.x[i] = a[1] + (b[1] - a[1]) * f;
      this.y[i] = a[2] + (b[2] - a[2]) * f;
      this.z[i] = a[3] + (b[3] - a[3]) * f;
      this.lat[i] = a[4] + (b[4] - a[4]) * f;
    }
    const dAt = (s: number): number => raw[Math.min(raw.length - 1, Math.max(0, Math.round((s - ROUTE.back0) / 0.25)))][0];
    this.head0 = dAt(ROUTE.door0) - 0.6;
    this.cycle = dAt(ROUTE.door1) + 0.6 + FLOAT_LENGTH - this.head0;

    for (const [a, b, out] of [[0, dAt(ROUTE.door0), true], [dAt(ROUTE.door1), this.length, false]] as const) {
      const A = this.at(a, new THREE.Vector3());
      const B = this.at(b, new THREE.Vector3());
      const y = Math.min(A.y, B.y);
      const frame = new THREE.Matrix4().makeRotationY(Math.atan2(B.x - A.x, B.z - A.z)).setPosition((A.x + B.x) / 2, y, (A.z + B.z) / 2);
      this.barns.push({ frame, length: A.distanceTo(B), out });
    }
    // barrières : là où le char passe le mur bas
    for (const [from, to] of [[ROUTE.door0, ROUTE.join], [ROUTE.leave, ROUTE.door1]] as const) {
      let s0: number = to;
      let s1: number = from;
      for (let s: number = from; s <= to; s += 0.5) {
        const lat = routeLateral(s);
        if (lat > WALL_HALF_WIDTH - 2.2 && lat < WALL_HALF_WIDTH + 2.6) {
          s0 = Math.min(s0, s);
          s1 = Math.max(s1, s);
        }
      }
      const hinge = (s: number): THREE.Vector3 => {
        sp.frameAt(s, p, t, r);
        return new THREE.Vector3(p.x + r.x * (WALL_HALF_WIDTH + 0.25), sp.surfaceY(s, WALL_HALF_WIDTH), p.z + r.z * (WALL_HALF_WIDTH + 0.25));
      };
      const a = hinge(s0);
      const b = hinge(s1);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      // chaque vantail pivote vers le champ et se range le long du mur (sens : le champ est à droite de la piste)
      this.gates.push({
        d0: dAt(s0), d1: dAt(s1), s0, s1, leaf: a.distanceTo(b) / 2,
        hinges: [{ pos: a, yaw, open: -3.05 }, { pos: b, yaw: yaw + Math.PI, open: 3.05 }],
      });
    }
    for (let i = 0; i < this.n; i += 8) if (this.lat[i] > WALL_HALF_WIDTH - 3) ctx.keepOut.push({ x: this.x[i], z: this.z[i], r: this.lat[i] > BARN_LAT - 0.5 ? 6 : 4.2 });
  }

  /** Point du chemin à `d` mètres (interpolé, bornes comprises). */
  at(d: number, out: THREE.Vector3): THREE.Vector3 {
    const u = Math.min(this.n - 1.001, Math.max(0, d / STEP));
    const i = Math.floor(u);
    const f = u - i;
    return out.set(this.x[i] + (this.x[i + 1] - this.x[i]) * f, this.y[i] + (this.y[i + 1] - this.y[i]) * f, this.z[i] + (this.z[i + 1] - this.z[i]) * f);
  }

  lateralAt(d: number): number {
    const i = Math.min(this.n - 1, Math.max(0, Math.round(d / STEP)));
    return this.lat[i];
  }

  /** Nez du char `i` (m sur le chemin) au temps de course `time`. */
  head(i: number, time: number): number {
    const C = this.cycle;
    const u = time * T.CONSCRITS_FLOAT_SPEED + (C * i) / ROLLING.length + C * 0.3;
    return this.head0 + (((u % C) + C) % C);
  }
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

/** Pose un objet entre deux points du chemin : essieu en `a`, avant vers `b`. */
function pose(route: FloatRoute, o: THREE.Object3D, back: number, front: number): void {
  route.at(back, _a);
  route.at(front, _b);
  o.position.copy(_a);
  o.up.copy(UP);
  o.lookAt(_b); // un Object3D regarde selon +z
  o.updateMatrix();
}

export class RollingFloats {
  readonly group = new THREE.Group();
  /** Tracteur et plateau de chaque char (l'équipage est enfant du plateau). */
  readonly cars: Array<{ tractor: THREE.Mesh; wagon: THREE.Mesh }> = [];
  readonly obstacles: Array<{ position: THREE.Vector3; radius: number; soft: SoftObstacle }> = [];
  readonly leaves: THREE.InstancedMesh;
  private readonly spin = { value: 0 };
  enabled = true;

  constructor(readonly route: FloatRoute, signKit: FeteSignKit, clock: ManifClock) {
    this.group.name = 'monistrol:conscrits:roulants';
    const mat = createToonMaterial({ vertexColors: true });
    mat.name = 'chars';
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uSpin = this.spin;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSpin;\nuniform float uSpin;').replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
if ( aSpin.z > 0.0 ) {
  float w = uSpin / aSpin.z, cw = cos( w ), sw = sin( w );
  vec2 q = transformed.yz - aSpin.yx;
  transformed.yz = aSpin.yx + vec2( q.x * cw - q.y * sw, q.x * sw + q.y * cw );
}`,
      );
    };
    mat.customProgramCacheKey = () => 'ek-chars';
    const I = new THREE.Matrix4();
    ROLLING.forEach(({ age, tone, tail }, i) => {
      const rand = mulberry32(900 + i);
      const duo = (): Duo => ({ c: new PropKit(), d: new PropKit() });
      const make = (name: string, k: Duo, axles: Axle[]): THREE.Mesh => {
        const mesh = new THREE.Mesh(rollingGeometry(k, axles), mat);
        mesh.name = `monistrol:conscrits:roulant:${name}:${i}`;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.bankAware = true;
        k.c.dispose();
        k.d.dispose();
        return mesh;
      };
      const tk = duo();
      const ta: Axle[] = [];
      tractor(tk, I, TRACTORS[tone], age, ta);
      const wk = duo();
      const wa: Axle[] = [];
      const signs = signKit.batch();
      const crew = hayWagon(wk, signs, I, { age, roadSide: 1, turn: 0.12, tail, axles: wa }, rand);
      const wagon = make('plateau', wk, wa);
      const dancers = new FigureKit(clock, true).build(`monistrol:conscrits:roulant:danseurs:${i}`, crew, 'conscrit').mesh;
      crewByDistance(dancers);
      dancers.userData.bankAware = true;
      wagon.add(signs.build(`monistrol:conscrits:roulant:panneaux:${i}`), dancers);
      const car = { tractor: make('tracteur', tk, ta), wagon };
      this.cars.push(car);
      this.group.add(car.tractor, car.wagon);
      for (const [, radius] of CIRCLES) this.obstacles.push({ position: new THREE.Vector3(FAR, 0, FAR), radius, soft: { vx: 0, vz: 0, sx: 0, sz: 0 } });
    });

    // vantaux des barrières de champ
    const lk = new PropKit();
    const leaf = route.gates[0].leaf;
    for (const y of [0.25, 0.6, 0.95]) lk.put(I, lk.box, 0, y, leaf / 2, 0.09, 0.16, leaf, 0xb98a55);
    for (const z of [0.12, leaf / 2, leaf - 0.12]) lk.put(I, lk.box, 0, 0.6, z, 0.12, 1.15, 0.14, 0x8a5f38);
    lk.put(I, lk.box, 0, 0.6, leaf / 2, 0.07, 0.12, leaf * 1.02, 0x8a5f38, 0, 0.13);
    lk.put(I, lk.box, 0, 0.7, 0, 0.26, 1.5, 0.26, 0x8a5f38);
    const leafMat = createToonMaterial({ vertexColors: true });
    this.leaves = new THREE.InstancedMesh(lk.build(), leafMat, route.gates.length * 2);
    lk.dispose();
    this.leaves.name = 'monistrol:conscrits:roulant:barrieres';
    this.leaves.castShadow = true;
    this.leaves.userData.bankAware = true;
    this.group.add(this.leaves);
    this.show(0);
    this.leaves.computeBoundingSphere();
    this.leaves.boundingSphere!.radius += 7;
  }

  /** Cylindres de collision au temps de course (chaque pas fixe). */
  step(time: number): void {
    const { route } = this;
    const v = T.CONSCRITS_FLOAT_SPEED;
    for (let i = 0; i < ROLLING.length; i++) {
      const head = route.head(i, time);
      for (let k = 0; k < CIRCLES.length; k++) {
        const o = this.obstacles[i * CIRCLES.length + k];
        const d = head - CIRCLES[k][0];
        if (!this.enabled || route.lateralAt(d) > SOLID_MAX_LAT) {
          o.position.set(FAR, 0, FAR);
          continue;
        }
        route.at(d - 0.5, _a);
        route.at(d + 0.5, _b);
        const l = Math.hypot(_b.x - _a.x, _b.z - _a.z) || 1;
        const tx = (_b.x - _a.x) / l;
        const tz = (_b.z - _a.z) / l;
        o.position.addVectors(_a, _b).multiplyScalar(0.5);
        o.soft.vx = tx * v;
        o.soft.vz = tz * v;
        o.soft.sx = tz; // gauche de la marche
        o.soft.sz = -tx;
      }
    }
  }

  /** Visuel au temps de course (chaque image). */
  show(time: number): void {
    const { route } = this;
    this.spin.value = (time * T.CONSCRITS_FLOAT_SPEED) % 1e4;
    for (let i = 0; i < this.cars.length; i++) {
      const head = route.head(i, time);
      const axle = head - TRACTOR.nose;
      const hook = axle - TRACTOR.hook;
      pose(route, this.cars[i].tractor, axle, axle + TRACTOR.wheelbase);
      pose(route, this.cars[i].wagon, hook - DECK.hitch, hook);
    }
    let n = 0;
    for (let g = 0; g < route.gates.length; g++) {
      const span = route.gates[g];
      let open = 0;
      if (this.enabled)
        for (let i = 0; i < this.cars.length; i++) {
          const head = route.head(i, time);
          open = Math.max(open, 1 - smooth(1.5, 9, Math.max(span.d0 - head, head - FLOAT_LENGTH - span.d1)));
        }
      for (let h = 0; h < span.hinges.length; h++) {
        const { pos, yaw, open: a } = span.hinges[h];
        _m.compose(pos, _q.setFromAxisAngle(UP, yaw + a * open), _s);
        this.leaves.setMatrixAt(n++, _m);
      }
    }
    this.leaves.instanceMatrix.needsUpdate = true;
  }

  /** Conjugaison : les chars restent au hangar, collisions comprises. */
  setEnabled(on: boolean): void {
    this.enabled = on;
    for (const c of this.cars) c.tractor.visible = c.wagon.visible = on;
    this.step(0);
    this.show(0);
  }
}

const _m = new THREE.Matrix4();

/** Équipage d'un char qui roule : même choix de silhouette que les lots fixes, d'après la position courante du char. */
function crewByDistance(mesh: THREE.InstancedMesh): void {
  const g = mesh.geometry;
  const ranges = g.userData.ranges as ReadonlyArray<readonly [number, number]>;
  const n = mesh.count;
  const pick = (k: number): void => {
    g.drawRange.start = ranges[k][0];
    g.drawRange.count = ranges[k][1];
  };
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    const e = camera.matrixWorld.elements;
    const w = mesh.matrixWorld.elements;
    const d = Math.hypot(e[12] - w[12], e[14] - w[14]);
    const high = renderer.shadowMap.enabled;
    mesh.count = d > 220 ? 0 : n;
    pick(d < (high ? 26 : 14) ? 0 : d < (high ? 75 : 45) ? 1 : 2);
  };
  mesh.onBeforeShadow = () => {
    mesh.count = n;
    pick(1);
  };
}
