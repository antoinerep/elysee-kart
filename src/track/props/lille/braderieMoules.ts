/**
 * Braderie de Lille — les moules : tas de coquilles des brasseries (monticule facetté + coquilles instanciées) et
 * petits tas de la chaussée, que les karts traversent et dont les coquilles volent puis se remettent en place.
 *
 * Le vol des coquilles est calculé dans le vertex shader à partir de l'instant du dernier passage (temps de course) :
 * rien n'est alloué ni recalculé par coquille à l'exécution. Le ralentissement, lui, est une zone de sol permanente
 * (`RoadHeaps.contains`), donc identique pour tous les joueurs et sans message réseau.
 */
import * as THREE from 'three';
import * as T from '../../../physics/tuning';
import { createToonMaterial, type TrackSpline } from '../../TrackBuilder';
import type { PropKit } from './kit';

/** Noir bleuté des coquilles, un peu de nacre. */
const SHELL = [0x1e2438, 0x2b3452, 0x171b2a, 0x3a4770, 0x232a42, 0x46558a, 0x6f82ba, 0xa9bbe4];
const MOUND = [0x1a1f31, 0x262e49, 0x141826, 0x333f63, 0x202740, 0x262e49, 0x46558a];

export interface ShellSpot {
  m: THREE.Matrix4;
  color: number;
  /** Rang d'affichage 0..1 : la qualité basse ne garde que les premiers. */
  k: number;
}

/** Une valve de moule posée à plat (longueur 1 selon z, bombée vers +y) ; `both` : aussi l'intérieur nacré. */
function shellGeometry(both: boolean): THREE.BufferGeometry {
  const rim: ReadonlyArray<readonly [number, number]> = [[0, 0.5], [0.23, 0.18], [0.2, -0.26], [0, -0.5], [-0.2, -0.26], [-0.23, 0.18]];
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const n = new THREE.Vector3();
  const top = new THREE.Vector3(0, 0.17, 0.06);
  for (const s of both ? [1, -1] : [1])
    for (let i = 0; i < 6; i++) {
      const p = rim[i];
      const q = rim[(i + 1) % 6];
      a.set(p[0], 0, p[1]);
      b.set(q[0], 0, q[1]);
      const v = s > 0 ? [a, b, top] : [b, a, top];
      n.subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0])).normalize();
      for (const w of v) {
        pos.push(w.x, w.y, w.z);
        nor.push(n.x, n.y, n.z);
        // crête claire, bord sombre ; l'intérieur (couleur > 1) ressort en nacre malgré la teinte de l'instance
        const c = s < 0 ? 5.5 : w === top ? 1.9 : 0.75;
        col.push(c, c, c);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

let sharedShell: THREE.BufferGeometry | null = null;
let sharedMat: THREE.MeshToonMaterial | null = null;

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Tas de rayon `r` et hauteur `h` posé en `f` : monticule facetté dans `kit`, coquilles ajoutées à `out`.
 * `shells` : nombre de coquilles en qualité haute.
 */
export function addHeap(kit: PropKit, f: THREE.Matrix4, r: number, h: number, shells: number, out: ShellSpot[], rand: () => number): void {
  const N = r > 1.6 ? 13 : 8;
  const rings = r > 1.6 ? [1, 0.82, 0.62, 0.42, 0.2] : [1, 0.62, 0.25];
  const prof = (u: number): number => h * (1 - u) * (1 + 0.28 * u);
  const lobe = rand() * 6.28;
  const bump = (a: number): number => 1 + 0.09 * Math.sin(3 * a + lobe) + 0.05 * Math.sin(5 * a - lobe);
  const pts = rings.map((u, i) =>
    Array.from({ length: N }, (_, k) => {
      const a = ((k + (i % 2) * 0.5) / N) * Math.PI * 2;
      const q = u * r * bump(a) * (0.94 + rand() * 0.12);
      return new THREE.Vector3(Math.sin(a) * q, i === 0 ? -0.05 : prof(u) * (0.94 + rand() * 0.1), Math.cos(a) * q).applyMatrix4(f);
    }),
  );
  const tip = new THREE.Vector3(0, h, 0).applyMatrix4(f);
  const c = new THREE.Vector3().setFromMatrixPosition(f);
  const color = new THREE.Color();
  const out3 = new THREE.Vector3();
  const tri = (p: THREE.Vector3, q: THREE.Vector3, s: THREE.Vector3): void => {
    out3.copy(p).add(q).add(s).multiplyScalar(1 / 3).sub(c);
    out3.y = Math.hypot(out3.x, out3.z) + 0.2;
    kit.batch.tri(p, q, s, color.setHex(MOUND[Math.floor(rand() * MOUND.length)]), out3);
  };
  for (let i = 0; i + 1 < pts.length; i++)
    for (let k = 0; k < N; k++) {
      const [a, b] = [pts[i], pts[i + 1]];
      const j = (k + 1) % N;
      if (i % 2 === 0) {
        tri(a[k], a[j], b[k]);
        tri(a[j], b[j], b[k]);
      } else {
        tri(a[k], a[j], b[j]);
        tri(a[k], b[j], b[k]);
      }
    }
  for (let k = 0; k < N; k++) tri(pts[pts.length - 1][k], pts[pts.length - 1][(k + 1) % N], tip);

  const q = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const n = new THREE.Vector3();
  const p = new THREE.Vector3();
  for (let i = 0; i < shells; i++) {
    const u = Math.sqrt(rand());
    const a = rand() * Math.PI * 2;
    const spill = i % 9 === 0 ? 1 + rand() * 0.22 : 1; // quelques coquilles roulées au pied
    const d = u * r * bump(a) * spill;
    p.set(Math.sin(a) * d, Math.max(0.03, prof(Math.min(1, u * spill)) + 0.05), Math.cos(a) * d);
    const slope = h / r;
    n.set(Math.sin(a) * slope, 1, Math.cos(a) * slope).normalize();
    n.x += (rand() - 0.5) * 0.9;
    n.y += (rand() - 0.5) * 0.5;
    n.z += (rand() - 0.5) * 0.9;
    q.setFromUnitVectors(UP, n.normalize()).multiply(q2.setFromAxisAngle(UP, rand() * 6.28));
    const s = (r > 1.6 ? 0.5 : 0.4) * (0.75 + rand() * 0.55);
    const tone = Math.floor(rand() * SHELL.length);
    // la qualité basse garde surtout les coquilles claires : le tas reste lisible avec moins de monde
    out.push({ m: new THREE.Matrix4().compose(p, q, new THREE.Vector3(s * 1.15, s * 1.2, s)).premultiply(f), color: SHELL[tone], k: rand() * (tone >= 5 ? 0.55 : tone === 3 ? 0.8 : 1) });
  }
}

/** Coquilles d'un tronçon : un InstancedMesh, trié pour que la qualité basse n'en dessine que le début. */
export function buildShells(name: string, list: ShellSpot[]): THREE.InstancedMesh {
  sharedShell ??= shellGeometry(false);
  sharedMat ??= createToonMaterial({ vertexColors: true });
  list.sort((a, b) => a.k - b.k);
  const mesh = new THREE.InstancedMesh(sharedShell, sharedMat, list.length);
  mesh.name = name;
  const c = new THREE.Color();
  list.forEach((s, i) => {
    mesh.setMatrixAt(i, s.m);
    mesh.setColorAt(i, c.setHex(s.color));
  });
  mesh.computeBoundingSphere();
  return mesh;
}

// ---------------------------------------------------------------------------
// Tas de la chaussée
// ---------------------------------------------------------------------------

export interface RoadHeapSpec {
  /** Abscisse (m) et latéral (m, + à droite) du centre. */
  s: number;
  lat: number;
}

export const ROAD_HEAP_SHELLS = 84;

/** Réglage d'une famille de tas : coquilles de la Braderie, confettis du carnaval de Venise. */
export interface RoadHeapStyle {
  name: string;
  /** Pièces par tas, leur géométrie (longueur 1) et leurs teintes. */
  pieces: number;
  geometry: () => THREE.BufferGeometry;
  colors: readonly number[];
  size: number;
  /** Matière à deux faces. */
  double?: boolean;
  halfLength: number;
  halfWidth: number;
  reformDelay: number;
}

const SHELL_HEAPS: RoadHeapStyle = {
  name: 'lille:braderie:tas',
  pieces: ROAD_HEAP_SHELLS,
  geometry: () => shellGeometry(true),
  colors: SHELL,
  size: 0.44,
  halfLength: T.BRADERIE_HEAP_HALF_LENGTH,
  halfWidth: T.BRADERIE_HEAP_HALF_WIDTH,
  reformDelay: T.BRADERIE_HEAP_REFORM_DELAY,
};
const MAX_KARTS = 16;
/** Au-dessus (m) : le kart passe en l'air, rien ne bouge. */
const CLEAR_Y = 0.9;
const NEVER = -1000;

/** Horloge partagée du vol : âge du premier choc et du dernier passage (s) par tas, sens du passage. */
interface HitUniforms {
  uHit: { value: THREE.Vector4[] };
  uCalm: { value: number };
}

const HEAP_HEAD = (n: number): string => /* glsl */ `
uniform vec4 uHit[${n}];
uniform float uCalm;
attribute vec4 iFly; // vitesse verticale, avance, écart latéral, tours
attribute float iHeap;
`;

/** Rotation propre avant l'instance, puis trajectoire en coordonnées du circuit. */
const heapSpin = (delay: number): string => /* glsl */ `
#include <begin_vertex>
vec4 ekH = uHit[ int( iHeap + 0.5 ) ];
float ekVy = iFly.x * uCalm;
float ekDur = 2.0 * ekVy / 16.0;
float ekU = clamp( ekH.x / ekDur, 0.0, 1.0 );
float ekHeal = smoothstep( 0.0, 1.0, clamp( ( ekH.y - ${delay.toFixed(1)} - 0.6 * fract( iFly.w * 7.0 ) ) / 0.7, 0.0, 1.0 ) );
float ekKick = clamp( ekH.y / 0.45, 0.0, 1.0 );
{
  float a = iFly.w * 6.2831 * ( 1.0 - ( 1.0 - ekU ) * ( 1.0 - ekU ) ) + iFly.w * 9.0 * sin( ekKick * 3.1416 ) * step( 0.5, ekU );
  a *= 1.0 - ekHeal;
  float c = cos( a ), s = sin( a );
  transformed.yz = vec2( c * transformed.y - s * transformed.z, s * transformed.y + c * transformed.z );
}
`;

const HEAP_MOVE = /* glsl */ `
vec4 ekP = instanceMatrix * vec4( transformed, 1.0 );
{
  vec2 land = ekH.zw * abs( iFly.y ) + vec2( - ekH.w, ekH.z ) * iFly.z;
  vec3 d = vec3( land.x, 0.0, land.y ) * ekU;
  float t = ekU * ekDur;
  d.y = ekVy * t - 8.0 * t * t - iRest * ekU;
  // passage suivant : les coquilles déjà à terre sautillent
  d.y += step( 0.999, ekU ) * sin( ekKick * 3.1416 ) * 0.09 * iFly.x * uCalm;
  d *= 1.0 - ekHeal;
  // tout près de l'objectif, une coquille rétrécit : elle ne masque jamais la route
  vec3 o = instanceMatrix[ 3 ].xyz + d;
  float near = smoothstep( 2.5, 5.5, length( ( modelViewMatrix * vec4( o, 1.0 ) ).xyz ) );
  ekP.xyz = o + ( ekP.xyz - instanceMatrix[ 3 ].xyz ) * near;
}
vec4 mvPosition = modelViewMatrix * ekP;
gl_Position = projectionMatrix * mvPosition;
`;

export class RoadHeaps {
  readonly mesh: THREE.InstancedMesh;
  /** Faux : tas retirés de la chaussée (mode Conjugaison). */
  private enabled = true;
  /** Centre (monde), direction de la piste. */
  readonly centers: ReadonlyArray<{ x: number; y: number; z: number; tx: number; tz: number }>;
  /** Nombre de passages vus par tas (tests, son). */
  readonly passes: Int32Array;
  private readonly first: Float64Array;
  private readonly last: Float64Array;
  private readonly inside: Uint8Array;
  private readonly prev = new Float64Array(MAX_KARTS * 2);
  private prevTime = NEVER;
  private readonly uniforms: HitUniforms;

  constructor(spline: TrackSpline, readonly specs: readonly RoadHeapSpec[], rand: () => number, private readonly style: RoadHeapStyle = SHELL_HEAPS) {
    const n = specs.length;
    this.passes = new Int32Array(n);
    this.first = new Float64Array(n).fill(NEVER);
    this.last = new Float64Array(n).fill(NEVER);
    this.inside = new Uint8Array(n * MAX_KARTS);
    this.uniforms = { uHit: { value: specs.map(() => new THREE.Vector4(1000, 1000, 1, 0)) }, uCalm: { value: 1 } };
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    this.centers = specs.map(({ s, lat }) => {
      spline.frameAt(s, p, t, r);
      return { x: p.x + r.x * lat, y: spline.surfaceY(s, lat), z: p.z + r.z * lat, tx: t.x, tz: t.z };
    });

    const total = n * style.pieces;
    const g = style.geometry();
    const fly = new Float32Array(total * 4);
    const rest = new Float32Array(total);
    const heap = new Float32Array(total);
    const mesh = new THREE.InstancedMesh(g, this.material(n), total);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const c = new THREE.Color();
    const A = style.halfLength;
    const B = style.halfWidth;
    for (let k = 0; k < style.pieces; k++)
      for (let h = 0; h < n; h++) {
        const i = k * n + h; // les tas alternent : n'en dessiner que le début les éclaircit tous pareil
        const C = this.centers[h];
        const u = Math.sqrt((k + 0.5) / style.pieces); // le début (qualité basse) au sommet serait un pion : mélange
        const mix = ((k * 0.618034) % 1) ** 0.5;
        const w = k % 2 ? u : mix;
        const a = rand() * Math.PI * 2;
        const al = Math.cos(a) * w * A * 0.95;
        const lt = Math.sin(a) * w * B * 0.95;
        const y = 0.06 + 0.85 * (1 - w) * (0.55 + 0.45 * rand());
        const sc = style.size * (0.8 + rand() * 0.5);
        q.setFromEuler(e.set((rand() - 0.5) * 1.3, rand() * 6.28, (rand() - 0.5) * 1.3));
        const ground = spline.surfaceY(this.specs[h].s + al, this.specs[h].lat + lt);
        m.compose(p.set(C.x + C.tx * al - C.tz * lt, ground + y, C.z + C.tz * al + C.tx * lt), q, r.set(sc * 1.15, sc * 1.1, sc));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, c.setHex(style.colors[Math.floor(rand() * style.colors.length)]));
        fly.set([3.4 + rand() * 3.4, 1.5 + rand() * 8, lt * 0.9 + (rand() - 0.5) * 3.6, 0.6 + rand() * 1.6], i * 4);
        rest[i] = y - 0.06;
        heap[i] = h;
      }
    g.setAttribute('iFly', new THREE.InstancedBufferAttribute(fly, 4));
    g.setAttribute('iRest', new THREE.InstancedBufferAttribute(rest, 1));
    g.setAttribute('iHeap', new THREE.InstancedBufferAttribute(heap, 1));
    mesh.name = style.name;
    mesh.computeBoundingSphere();
    mesh.boundingSphere!.radius += 12;
    mesh.userData.bankAware = true;
    const few = Math.ceil(total * 0.45);
    mesh.onBeforeRender = (renderer) => {
      mesh.count = renderer.shadowMap.enabled ? total : few;
    };
    this.mesh = mesh;
  }

  private material(n: number): THREE.MeshToonMaterial {
    const mat = createToonMaterial({ vertexColors: true, ...(this.style.double ? { side: THREE.DoubleSide } : {}) });
    mat.name = 'coquilles';
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uHit = this.uniforms.uHit;
      sh.uniforms.uCalm = this.uniforms.uCalm;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${HEAP_HEAD(n)}attribute float iRest;`)
        .replace('#include <begin_vertex>', heapSpin(this.style.reformDelay))
        .replace('#include <project_vertex>', HEAP_MOVE);
    };
    mat.customProgramCacheKey = () => `ek-coquilles-${n}-${this.style.reformDelay}`;
    return mat;
  }

  /** Vrai si (x, z) est sur un tas. Fonction pure de la position. */
  contains(x: number, z: number): boolean {
    return this.at(x, z, 0) >= 0;
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.mesh.visible = on;
  }

  private at(x: number, z: number, margin: number): number {
    if (!this.enabled) return -1;
    const A = this.style.halfLength + margin;
    const B = this.style.halfWidth + margin;
    const cs = this.centers;
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      const dx = x - c.x;
      const dz = z - c.z;
      if (dx * dx + dz * dz > A * A) continue;
      const al = (dx * c.tx + dz * c.tz) / A;
      const lt = (dz * c.tx - dx * c.tz) / B;
      if (al * al + lt * lt <= 1) return i;
    }
    return -1;
  }

  /** Temps (s) depuis le premier passage de la volée en cours (Infinity : tas intact). */
  age(i: number, time: number): number {
    return this.first[i] === NEVER ? Infinity : time - this.first[i];
  }

  /** À chaque image affichée : coquilles soulevées par les karts. N'alloue rien. */
  update(time: number, karts: readonly THREE.Vector3[], count: number, calm: number): void {
    const n = this.centers.length;
    if (time < this.prevTime) {
      // nouvelle course ou ralenti rejoué : les tas repartent entiers
      this.first.fill(NEVER);
      this.last.fill(NEVER);
      this.inside.fill(0);
      this.passes.fill(0);
    }
    this.prevTime = time;
    this.uniforms.uCalm.value = calm;
    const K = Math.min(count, karts.length, MAX_KARTS);
    for (let k = 0; k < K; k++) {
      const p = karts[k];
      const hit = this.at(p.x, p.z, 0.45);
      const vx = p.x - this.prev[k * 2];
      const vz = p.z - this.prev[k * 2 + 1];
      this.prev[k * 2] = p.x;
      this.prev[k * 2 + 1] = p.z;
      for (let i = 0; i < n; i++) {
        const j = k * n + i;
        const on = i === hit && p.y - this.centers[i].y < CLEAR_Y;
        if (on && !this.inside[j]) {
          this.passes[i]++;
          if (time - this.last[i] > this.style.reformDelay + 1.3) {
            this.first[i] = time;
            const l = Math.hypot(vx, vz);
            const u = this.uniforms.uHit.value[i];
            // à l'arrêt ou téléporté : sens de la piste
            if (l > 0.02 && l < 6) u.set(0, 0, vx / l, vz / l);
            else u.set(0, 0, this.centers[i].tx, this.centers[i].tz);
          }
        }
        if (on) this.last[i] = time; // tant qu'un kart est dessus, le tas ne se reforme pas
        this.inside[j] = on ? 1 : 0;
      }
    }
    for (let i = 0; i < n; i++) {
      const u = this.uniforms.uHit.value[i];
      u.x = Math.min(1000, time - this.first[i]);
      u.y = Math.min(1000, time - this.last[i]);
    }
  }
}
