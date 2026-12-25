/**
 * Marseille, « La sardine a bouché le port » — la vedette : sardine de 70 m coincée entre les deux quais de la passe, son
 * œil qui suit le premier de la course, sa queue qui bat, son jet d'eau, et les petites sardines qui sautent.
 *
 * Tout est fonction pure du temps de course et de l'avancement du premier ; aucune allocation par image.
 * Repère du poisson : museau à l'origine, corps vers −Z, flanc est vers +X. Le museau posé sur le quai sert de pivot.
 */
import * as THREE from 'three';
import { createToonMaterial, GeometryBatch, mulberry32 } from '../../TrackBuilder';
import type { TrackSpline } from '../../TrackBuilder';
import { MRS } from './kit';
import { SEA_Y } from './layout';
import type { SardineClock } from './sardineChars';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Pivot (museau), longueur, cap une fois à moitié dégagée (rad, la queue part vers la mer). */
export const SARDINE = { x: -194, z: 5, length: 70, free: 0.42 } as const;
const LEN = SARDINE.length;

/** Le long du corps (u = 0 au museau) : hauteur de l'axe (monde), demi-hauteur, demi-largeur (m). */
const PROFILE: ReadonlyArray<readonly [u: number, y: number, h: number, w: number]> = [
  [0, 3.5, 0.7, 0.5],
  [0.02, 3.5, 1.7, 1.15],
  [0.06, 3.7, 2.9, 1.95],
  [0.12, 4.2, 4.3, 2.8],
  [0.2, 4.7, 5.9, 3.6],
  [0.3, 5, 7, 4.1],
  [0.42, 5, 7.2, 4.1],
  [0.55, 5.4, 6.3, 3.5],
  [0.68, 5.6, 4.7, 2.5],
  [0.79, 8, 3.1, 1.5],
  [0.87, 11.6, 2, 0.8],
  [0.92, 14.6, 1.6, 0.5],
];
const TAIL_U = 0.92;

const smooth = (f: number): number => f * f * (3 - 2 * f);

/** Axe, demi-hauteur et demi-largeur du corps à l'abscisse `u`. */
export function bodyAt(u: number): { y: number; h: number; w: number } {
  let i = 0;
  while (i + 2 < PROFILE.length && PROFILE[i + 1][0] < u) i++;
  const [a, b] = [PROFILE[i], PROFILE[i + 1]];
  const f = Math.max(0, Math.min(1, (u - a[0]) / (b[0] - a[0])));
  // Catmull-Rom monotone : pentes moyennes des voisins, pas de facette visible au changement de tronçon
  const [p, n] = [PROFILE[Math.max(0, i - 1)], PROFILE[Math.min(PROFILE.length - 1, i + 2)]];
  const at = (k: 1 | 2 | 3): number => {
    const d = b[0] - a[0];
    const m0 = i === 0 ? ((b[k] - a[k]) / d) * 1.4 : (b[k] - p[k]) / (b[0] - p[0]);
    const m1 = n === b ? (b[k] - a[k]) / d : (n[k] - a[k]) / (n[0] - a[0]);
    const [f2, f3] = [f * f, f * f * f];
    return (2 * f3 - 3 * f2 + 1) * a[k] + (f3 - 2 * f2 + f) * d * m0 + (3 * f2 - 2 * f3) * b[k] + (f3 - f2) * d * m1;
  };
  return { y: at(1), h: at(2), w: at(3) };
}

/** Point de la peau : `a` = angle depuis le dos (π/2 = flanc est), `lift` = décollement (m). */
function skin(u: number, a: number, lift = 0): THREE.Vector3 {
  const { y, h, w } = bodyAt(u);
  // flancs un peu plats, ventre caréné : une sardine, pas une saucisse
  const c = Math.cos(a);
  const s = Math.sin(a);
  const keel = c < 0 ? 1 - 0.22 * c * c : 1;
  return V(Math.sign(s) * Math.abs(s) ** 0.85 * w * keel + Math.sign(s) * lift * Math.abs(s), y + c * (h + lift), -u * LEN);
}

const BACK = 0x255f86;
const BACK_2 = 0x2f78a0;
const BAND = 0x69b4c8;
const SILVER = [0xd5e2ea, 0xc3d4df, 0xe3edf2] as const;
const BELLY = 0xf6f9f8;
const INK = 0x1d3c55;
const FIN = 0x8fb4c6;

/** Œil : place sur la peau, rayon, saillie. */
const EYE = { u: 0.098, a: 1.12, r: 1.75 } as const;

/** Balancement (m) appliqué au sommet : `aBend.x` en travers, `aBend.y` en hauteur. */
const bendX = (u: number): number => Math.max(0, (u - 0.3) / 0.7) ** 2;
const bendY = (u: number): number => Math.max(0, (u - 0.5) / 0.5) ** 2;

/** Quads d'écume par flanc. */
const FOAM = 20;

function bodyGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const c = new THREE.Color();
  const mid = new THREE.Vector3();
  const quad = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, s: THREE.Vector3, hex: number, out: THREE.Vector3): void => b.quad(p, q, r, s, c.setHex(hex), out);
  const both = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, hex: number): void => {
    b.tri(p, q, r, c.setHex(hex), V(1, 0.05, 0));
    b.tri(p, q, r, c.setHex(hex), V(-1, 0.05, 0));
  };
  // --- peau : dos bleu, bande turquoise, écailles d'argent, ventre blanc
  const NU = 34;
  const NA = 20;
  const us = Array.from({ length: NU + 1 }, (_, i) => TAIL_U * (i / NU) ** 1.12);
  for (let i = 0; i < NU; i++)
    for (let k = 0; k < NA; k++) {
      const [a0, a1] = [(k / NA) * 2 * Math.PI, ((k + 1) / NA) * 2 * Math.PI];
      const am = (a0 + a1) / 2;
      const side = am > Math.PI ? 2 * Math.PI - am : am;
      const [p, q, r, s] = [skin(us[i], a0), skin(us[i], a1), skin(us[i + 1], a1), skin(us[i + 1], a0)];
      const head = us[i] < 0.165;
      const hex = side < 0.9 ? ((i + k) % 2 ? BACK : BACK_2) : side < 1.2 ? BAND : side < 2.35 ? (head ? SILVER[2] : SILVER[(i * 2 + k) % 3]) : BELLY;
      const { y } = bodyAt((us[i] + us[i + 1]) / 2);
      mid.copy(p).add(r).multiplyScalar(0.5);
      quad(p, q, r, s, hex, V(mid.x, mid.y - y, i === 0 ? 0.5 : 0));
    }
  // bout du museau
  for (let k = 0; k < NA; k++) b.tri(V(0, 3.5, 0.35), skin(0, (k / NA) * 2 * Math.PI), skin(0, ((k + 1) / NA) * 2 * Math.PI), c.setHex(k > 5 && k < 14 ? BELLY : BACK), V(0, 0, 1));
  for (const sd of [1, -1]) {
    const A = (a: number): number => (sd > 0 ? a : 2 * Math.PI - a);
    const out = V(sd, 0, 0);
    /** Ruban collé à la peau, le long de points (u, angle). */
    const ribbon = (pts: ReadonlyArray<readonly [number, number]>, w: number, hex: number, lift = 0.07): void => {
      for (let i = 0; i + 1 < pts.length; i++) {
        const [p, q] = [skin(pts[i][0], A(pts[i][1]), lift), skin(pts[i + 1][0], A(pts[i + 1][1]), lift)];
        const d = q.clone().sub(p).normalize();
        const n = V(sd * 0.4, 0, 0).cross(d).normalize().multiplyScalar(w / 2);
        quad(p.clone().add(n), q.clone().add(n), q.clone().sub(n), p.clone().sub(n), hex, out);
      }
    };
    // grand sourire
    ribbon(Array.from({ length: 9 }, (_, i) => [0.004 + 0.0088 * i, 1.95 - 0.38 * (i / 8) ** 2] as const), 0.42, 0x7a2f3a, 0.12);
    ribbon([[0.07, 1.5], [0.081, 1.62], [0.082, 1.78]], 0.32, 0x7a2f3a, 0.12); // fossette
    // ouïe : arc et stries
    ribbon(Array.from({ length: 10 }, (_, i) => [0.168 + 0.022 * Math.sin((i / 9) * Math.PI), 0.75 + 0.2 * i] as const), 0.55, 0x7fa0b4, 0.1);
    for (let i = 0; i < 4; i++) ribbon([[0.135 + 0.004 * i, 1.7 + 0.16 * i], [0.168, 1.62 + 0.2 * i]], 0.2, 0x9fb9c8, 0.1);
    // joue rose de honte
    const cheek = Array.from({ length: 10 }, (_, k) => skin(0.128 + 0.018 * Math.cos((k * Math.PI) / 5), A(1.62 + 0.2 * Math.sin((k * Math.PI) / 5)), 0.09));
    for (let k = 1; k + 1 < 10; k++) b.tri(cheek[0], cheek[k], cheek[k + 1], c.setHex(0xf4a3a0), out);
    // points sombres du flanc
    for (let i = 0; i < 11; i++) {
      const u = 0.225 + i * 0.056;
      const rad = (0.62 - 0.03 * i) / LEN;
      const h = bodyAt(u).h;
      const dot = Array.from({ length: 7 }, (_, k) => skin(u + rad * Math.cos((k * 2 * Math.PI) / 7), A(1.28 + ((rad * LEN) / h) * Math.sin((k * 2 * Math.PI) / 7)), 0.09));
      for (let k = 1; k + 1 < 7; k++) b.tri(dot[0], dot[k], dot[k + 1], c.setHex(INK), out);
    }
    // écailles : petits arcs clairs
    for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) {
      const u = 0.24 + i * 0.047 + (j % 2) * 0.022;
      const a = 1.6 + j * 0.27;
      ribbon([[u, a - 0.1], [u + 0.012, a], [u, a + 0.1]], 0.16, j % 2 ? 0x9db7c6 : 0xffffff, 0.08);
    }
    // sourcil : un peu confuse, un peu fière
    ribbon([[EYE.u - 0.03, EYE.a - 0.52], [EYE.u, EYE.a - 0.66], [EYE.u + 0.032, EYE.a - 0.62]], 0.62, INK, 0.5);
    // nageoire pectorale
    const [p, q, r] = [skin(0.2, A(2.05), 0.05), skin(0.225, A(2.3), 0.05), skin(0.31, A(2.1), 2.2)];
    b.tri(p, q, r, c.setHex(FIN), out);
    b.tri(p, q, r, c.setHex(0x6f97ad), out.clone().negate());
  }
  // --- nageoires impaires
  const top = (u: number, up = 0): THREE.Vector3 => V(0, bodyAt(u).y + bodyAt(u).h * 0.96 + up, -u * LEN);
  const low = (u: number, dn = 0): THREE.Vector3 => V(0, bodyAt(u).y - bodyAt(u).h * 0.96 - dn, -u * LEN);
  both(top(0.4), top(0.44, 4), top(0.5), 0x6f97ad);
  both(top(0.44, 4), top(0.53, 1.3), top(0.5), FIN);
  both(low(0.72), low(0.78, 1.5), low(0.84), FIN);
  // --- queue fourchue, rayons sombres
  const base = bodyAt(TAIL_U);
  const Z = (u: number): number => -u * LEN;
  for (const s of [1, -1]) {
    const root = V(0, base.y + s * base.h, Z(TAIL_U));
    const tip = V(0, base.y + s * 10.5 + 1.6, Z(1.05));
    const fork = V(0, base.y + 0.2, Z(0.975));
    const edge = V(0, base.y + s * 6.4, Z(0.985));
    both(root, edge, fork, 0x6f97ad);
    both(edge, tip, fork, FIN);
    both(V(0, base.y, Z(TAIL_U)), root, fork, 0x5d87a0);
    for (const f of [0.35, 0.7]) {
      const e = edge.clone().lerp(tip, 0.55).lerp(fork, f);
      const g = root.clone().lerp(fork, f * 0.4);
      for (const x of [0.06, -0.06]) quad(V(x, g.y, g.z), V(x, g.y + 0.3, g.z), V(x, e.y + 0.3, e.z), V(x, e.y, e.z), INK, V(x, 0, 0));
    }
  }
  // --- collerette d'écume, au ras de l'eau (ne monte pas avec la queue)
  for (const sd of [1, -1])
    for (let i = 0; i < FOAM; i++) {
      const at = (j: number, off: number): THREE.Vector3 => {
        const u = 0.29 + 0.0195 * j;
        const { y, h, w } = bodyAt(u);
        const c0 = Math.max(-1, Math.min(1, (SEA_Y - y) / h));
        const wide = c0 <= -1 ? 0 : Math.sqrt(1 - c0 * c0) ** 0.85 * w;
        return V(sd * (wide + off + (off > 0 ? 0.55 * Math.sin(j * 2.4) : -0.5)), SEA_Y + 0.12, -u * LEN);
      };
      quad(at(i, 0), at(i + 1, 0), at(i + 1, 1.5), at(i, 1.5), i % 3 ? 0xffffff : 0xd6f0f6, V(0, 1, 0));
    }
  const g = b.build();
  const P = g.getAttribute('position');
  const nBody = P.count - FOAM * 12; // l'écume est ajoutée en dernier
  const bend = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    const u = -P.getZ(i) / LEN;
    bend[i * 2] = bendX(u);
    bend[i * 2 + 1] = i < nBody ? bendY(u) : 0;
  }
  g.setAttribute('aBend', new THREE.BufferAttribute(bend, 2));
  return g;
}

/** Œil rond : globe blanc, iris doré, pupille et reflet peints autour de +Z. */
function eyeGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 20, 18).rotateX(Math.PI / 2).toNonIndexed(); // pôle vers +Z
  const P = g.getAttribute('position');
  const col = new Float32Array(P.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < P.count; i += 3) {
    const z = (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3 / 0.99;
    const a = Math.acos(Math.max(-1, Math.min(1, z)));
    c.setHex(a < 0.52 ? 0x15181d : a < 0.7 ? 0xe9b13a : a < 0.88 ? 0xf6d478 : a < 1.05 ? 0x2a4b62 : 0xffffff);
    for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  const b = new GeometryBatch();
  b.add(new THREE.IcosahedronGeometry(0.17, 1), new THREE.Matrix4().makeTranslation(-0.22, 0.3, 0.9), 0xffffff);
  const spark = b.build();
  const out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color'] as const) {
    const [p, q] = [g.getAttribute(k).array, spark.getAttribute(k).array];
    const a = new Float32Array(p.length + q.length);
    a.set(p);
    a.set(q, p.length);
    out.setAttribute(k, new THREE.BufferAttribute(a, 3));
  }
  return out;
}

const _d = new THREE.Vector3();
const _n = new THREE.Vector3();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const FWD = new THREE.Vector3(0, 0, 1);
/** Débattement de l'œil autour de l'axe de l'orbite (rad). */
const GAZE = 0.75;
/** Un clignement toutes les 5,3 s. */
const BLINK = 5.3;

/** État du poisson à un instant : cap, battement et levée de queue (m au bout), effort du coup de queue (0 à 1). */
export interface FishState {
  yaw: number;
  swing: number;
  lift: number;
  burst: number;
}

/** Fonction pure du temps de course et du dégagement `free` (0 à 1). N'alloue rien. */
export function fishAt(time: number, free: number, calm: number, o: FishState): FishState {
  const f = smooth(free);
  o.burst = 4 * free * (1 - free);
  o.yaw = SARDINE.free * f + (0.006 + 0.02 * f) * calm * Math.sin(time * 1.5);
  // elle se débat par à-coups : trois battements vifs, puis elle souffle
  const effort = 0.35 + 0.65 * Math.max(0, Math.sin(time * 0.7)) ** 2;
  o.swing = calm * ((3.2 + 2.6 * f) * effort * Math.sin(time * 3.1) + 7 * o.burst * Math.sin(time * 9));
  o.lift = calm * (1.6 * effort * (0.5 + 0.5 * Math.sin(time * 3.1 + 1.2)) + 2 * f) + 5 * o.burst;
  return o;
}

export class GiantSardine {
  readonly group = new THREE.Group();
  readonly body: THREE.Mesh;
  readonly eyes: THREE.InstancedMesh;
  readonly state: FishState = { yaw: 0, swing: 0, lift: 0, burst: 0 };
  private readonly uBend = { value: new THREE.Vector2() };
  private readonly orbit: ReadonlyArray<{ at: THREE.Vector3; out: THREE.Vector3 }>;

  constructor(private readonly spline: TrackSpline) {
    const mat = createToonMaterial({ vertexColors: true, emissive: new THREE.Color(0x24323a), emissiveIntensity: 0.6 });
    mat.name = 'sardine';
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uBend = this.uBend;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uBend;\nattribute vec2 aBend;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xy += uBend * aBend;');
    };
    mat.customProgramCacheKey = () => 'ek-marseille-sardine';
    this.body = new THREE.Mesh(bodyGeometry(), mat);
    this.body.name = 'marseille:sardine:corps';
    this.body.geometry.computeBoundingSphere();
    this.body.geometry.boundingSphere!.radius += 12;
    this.orbit = [1, -1].map((sd) => {
      const a = sd > 0 ? EYE.a : 2 * Math.PI - EYE.a;
      const at = skin(EYE.u, a, -0.35);
      return { at, out: V(sd, 0.22, 0.3).normalize() };
    });
    this.eyes = new THREE.InstancedMesh(eyeGeometry(), createToonMaterial({ vertexColors: true, emissive: new THREE.Color(0x3a3a38) }), 2);
    this.eyes.name = 'marseille:sardine:yeux';
    this.eyes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.eyes.boundingSphere = new THREE.Sphere(V(0, bodyAt(EYE.u).y, -EYE.u * LEN), 7);
    this.group.name = 'marseille:sardine';
    this.group.position.set(SARDINE.x, 0, SARDINE.z);
    this.group.add(this.body, this.eyes);
    this.body.castShadow = this.eyes.castShadow = false; // trop loin des karts pour la zone d'ombre
  }

  show(time: number, leadLaps: number, free: number, calm: number): void {
    const s = fishAt(time, free, calm, this.state);
    this.group.rotation.y = s.yaw;
    this.uBend.value.set(s.swing, s.lift);
    // le premier de la course, sur la ligne centrale
    const { n, px, py, pz } = this.spline;
    const at = (((leadLaps % 1) + 1) % 1) * n;
    const i = Math.min(n - 1, Math.floor(at));
    const j = (i + 1) % n;
    const f = at - i;
    const x = px[i] + (px[j] - px[i]) * f - SARDINE.x;
    const y = py[i] + (py[j] - py[i]) * f + 1;
    const z = pz[i] + (pz[j] - pz[i]) * f - SARDINE.z;
    const [c, si] = [Math.cos(s.yaw), Math.sin(s.yaw)];
    const u = ((time % BLINK) + BLINK) % BLINK;
    const open = u < 0.16 ? 0.12 : 1;
    for (let k = 0; k < 2; k++) {
      const { at: o, out } = this.orbit[k];
      _d.set(x * c - z * si - o.x, y - o.y, x * si + z * c - o.z).normalize();
      const dot = _d.dot(out);
      if (dot < Math.cos(GAZE)) {
        // hors champ : l'œil va au bout de sa course, du bon côté
        _n.copy(_d).addScaledVector(out, -dot);
        if (_n.lengthSq() < 1e-6) _n.set(0, 0, 1);
        _d.copy(out).multiplyScalar(Math.cos(GAZE)).addScaledVector(_n.normalize(), Math.sin(GAZE));
      }
      _q.setFromUnitVectors(FWD, _d);
      _m.compose(_p.set(0, 0, 0), _q, _s.set(1, 1, 1));
      _m.premultiply(SQUASH.makeScale(EYE.r, EYE.r * open, EYE.r)).setPosition(o);
      this.eyes.setMatrixAt(k, _m);
    }
    this.eyes.instanceMatrix.needsUpdate = true;
  }
}
const SQUASH = new THREE.Matrix4();

// ------------------------------------------------------------------ eau : jet, gerbes, remous, fumée du remorqueur

/** Jet d'eau : place sur le dos, vitesse (m/s, il monte à environ 34 m), période et durée d'un souffle (s). */
export const JET = { u: 0.17, speed: 26, period: 6.5, on: 3.6 } as const;
export const GRAVITY = 14;
/** Gerbe du dernier tour : durée de vol (s), vitesses vers le haut, vers le large et le long du corps (m/s, valeurs maximales). */
export const SPLASH = { life: 2.6, up: 18, out: 6.2, along: 2.5 } as const;
const KIND = { jet: 0, splash: 1, wash: 2, smoke: 3 } as const;
const COUNT = { jet: 230, splash: 210, wash: 22, smoke: 12 } as const;
const LOW = 0.45;

const FX_HEAD = /* glsl */ `
#include <common>
attribute vec4 iA; // origine (repère du poisson ou du remorqueur), sorte
attribute vec4 iB; // vitesse, graine
uniform float uT;
uniform float uCalm;
uniform float uFree;
uniform float uBurst;
uniform vec3 uFish; // pivot x, z, cap
uniform vec3 uTug;
`;
const FX_MOVE = /* glsl */ `
float kind = floor( iA.w + 0.5 ), seed = iB.w;
vec3 q = iA.xyz, v = iB.xyz;
float sz = 0.0;
if ( kind < 1.5 ) {
  float life = kind < 0.5 ? ${((2 * JET.speed) / GRAVITY).toFixed(2)} : ${SPLASH.life.toFixed(1)};
  float at = uT - seed * life;
  float cyc = floor( at / life );
  float a = at - cyc * life;
  float born = cyc * life + seed * life;
  float on;
  if ( kind < 0.5 ) on = step( mod( born, ${JET.period.toFixed(1)} ), ${JET.on.toFixed(1)} ) * mix( 0.55, 1.0, uCalm );
  else on = max( uBurst, uFree * 0.62 * step( mod( born, 4.5 ), 2.0 ) ) * uCalm;
  q += v * a;
  q.y -= ${(GRAVITY / 2).toFixed(1)} * a * a;
  sz = on * ( kind < 0.5 ? 0.26 + 0.3 * a / life : 1.15 ) * ( 0.7 + 0.6 * fract( seed * 17.0 ) ) * step( ${(SEA_Y - 0.4).toFixed(1)}, q.y );
  float c = cos( uFish.z ), s = sin( uFish.z );
  q.xz = vec2( q.x * c + q.z * s, - q.x * s + q.z * c ) + uFish.xy;
} else {
  float life = kind < 2.5 ? 1.1 : 2.6;
  float a = fract( uT / life + seed );
  q += v * a * life;
  sz = kind < 2.5 ? 0.42 * ( 1.0 - a ) * mix( 0.5, 1.0, uCalm ) : ( 0.3 + 0.6 * a ) * smoothstep( 1.0, 0.7, a );
  q += uTug;
}
vec4 mvPosition = viewMatrix * vec4( q + position * sz, 1.0 );
gl_Position = projectionMatrix * mvPosition;
`;

/** Toutes les gouttes et bouffées : un maillage, calculé par la carte graphique. */
export class SardineWater {
  readonly mesh: THREE.InstancedMesh;
  readonly uFish = { value: new THREE.Vector3() };
  readonly uTug = { value: new THREE.Vector3() };
  private readonly uBurst = { value: 0 };

  constructor(clock: SardineClock) {
    const rand = mulberry32(1780);
    const drops: Array<{ a: number[]; b: number[]; c: number }> = [];
    const jet = bodyAt(JET.u);
    for (let i = 0; i < COUNT.jet; i++) {
      const w = rand() * 6.283;
      const r = 1.9 * Math.sqrt(rand());
      drops.push({ a: [0, jet.y + jet.h, -JET.u * LEN, KIND.jet], b: [Math.cos(w) * r, JET.speed * (0.86 + 0.14 * rand()), Math.sin(w) * r, rand()], c: i % 3 ? 0xffffff : 0xb8e6f5 });
    }
    for (let i = 0; i < COUNT.splash; i++) {
      // gerbe de l'arrière du corps : là où la queue frappe l'eau, entre les deux quais
      const u = 0.4 + 0.32 * rand();
      const sd = rand() < 0.6 ? 1 : -1;
      const out = 2 + rand() * (SPLASH.out - 2);
      drops.push({ a: [sd * bodyAt(u).w, SEA_Y, -u * LEN, KIND.splash], b: [sd * out, SPLASH.up * (0.5 + 0.5 * rand()), (rand() - 0.5) * 2 * SPLASH.along, rand()], c: i % 4 ? 0xffffff : 0xa6dcf0 });
    }
    for (let i = 0; i < COUNT.wash; i++) drops.push({ a: [3.6, SEA_Y + 0.15, (rand() - 0.5) * 1.6, KIND.wash], b: [3 + rand() * 4, 0.6 * rand(), (rand() - 0.5) * 3, rand()], c: 0xffffff });
    for (let i = 0; i < COUNT.smoke; i++) drops.push({ a: [0.9, 4.2, 0, KIND.smoke], b: [0.7 + rand() * 0.8, 1.3 + 0.6 * rand(), (rand() - 0.5) * 0.9, i / COUNT.smoke], c: i % 2 ? 0x8d8f94 : 0xb6b8bc });
    // sortes mélangées : en qualité basse, chacune garde sa part
    const mixed = drops.map((d, i) => ({ d, k: (i * 0.618034) % 1 })).sort((p, q) => p.k - q.k).map(({ d }) => d);
    const n = mixed.length;
    const geo = new THREE.OctahedronGeometry(1, 0);
    geo.deleteAttribute('uv');
    geo.deleteAttribute('normal');
    const mat = new THREE.MeshBasicMaterial();
    mat.name = 'sardine-eau';
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, clock, { uFish: this.uFish, uTug: this.uTug, uBurst: this.uBurst });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', FX_HEAD).replace('#include <project_vertex>', FX_MOVE);
    };
    mat.customProgramCacheKey = () => 'ek-marseille-sardine-eau';
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    const I = new THREE.Matrix4();
    const c = new THREE.Color();
    mixed.forEach((d, i) => {
      mesh.setMatrixAt(i, I);
      mesh.setColorAt(i, c.setHex(d.c));
    });
    geo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(mixed.flatMap((d) => d.a)), 4));
    geo.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(mixed.flatMap((d) => d.b)), 4));
    mesh.name = 'marseille:sardine:eau';
    mesh.boundingSphere = new THREE.Sphere(V(SARDINE.x, 14, SARDINE.z - 32), 62);
    mesh.onBeforeRender = (renderer) => {
      mesh.count = renderer.shadowMap.enabled ? n : Math.ceil(n * LOW);
    };
    this.mesh = mesh;
  }

  show(s: FishState): void {
    this.uFish.value.set(SARDINE.x, SARDINE.z, s.yaw);
    this.uBurst.value = s.burst;
  }
}

// ------------------------------------------------------------------ petites sardines qui sautent

export const HOPPERS = 44;
const HOP_HEAD = /* glsl */ `
#include <common>
attribute vec4 iA; // point de saut (x, z), cap, graine
uniform float uT;
uniform float uCalm;
uniform float uFree;
`;
const HOP_MOVE = /* glsl */ `
#include <begin_vertex>
{
  float life = 1.5, gap = mix( 5.5, 2.4, uFree );
  float a = mod( uT + iA.w * 37.0, gap ) / life;
  // une sur six saute dès le départ, toutes au dernier tour
  float on = a < 1.0 && ( fract( iA.w * 61.0 ) < 0.17 || uFree > fract( iA.w * 23.0 ) * 0.9 + 0.05 ) ? 1.0 : 0.0;
  float high = mix( 2.6, 5.2, fract( iA.w * 7.3 ) );
  float tilt = atan( high * 4.0 * ( 1.0 - 2.0 * a ), 5.0 );
  vec3 p = transformed * 1.5 * on;
  p.x += 0.25 * p.z * sin( uT * 22.0 + iA.w * 30.0 ) * uCalm;
  p.yz = vec2( p.y * cos( tilt ) + p.z * sin( tilt ), - p.y * sin( tilt ) + p.z * cos( tilt ) );
  p.z += ( a - 0.5 ) * 5.0;
  p.y += high * 4.0 * a * ( 1.0 - a );
  float c = cos( iA.z ), s = sin( iA.z );
  transformed = vec3( iA.x + p.x * c + p.z * s, ${SEA_Y.toFixed(1)} + p.y - ( 1.0 - on ) * 4.0, iA.y - p.x * s + p.z * c );
}
`;

/** Petite sardine (20 triangles) ; tête vers +Z. */
export function smallSardine(b: GeometryBatch, m = new THREE.Matrix4()): void {
  const ball = new THREE.OctahedronGeometry(1, 0);
  const at = new THREE.Matrix4();
  b.add(ball, at.makeScale(0.16, 0.23, 0.64).premultiply(m), 0xdbe7ee);
  b.add(ball, at.makeScale(0.14, 0.15, 0.58).setPosition(0, 0.11, -0.02).premultiply(m), MRS.azure);
  const c = new THREE.Color(0x6f97ad);
  const P = (x: number, y: number, z: number): THREE.Vector3 => V(x, y, z).applyMatrix4(m);
  for (const s of [1, -1]) for (const x of [1, -1]) b.tri(P(0, 0, -0.55), P(0, s * 0.28, -0.92), P(0, 0, -0.76), c, V(x, 0, 0).transformDirection(m));
}

export function hoppers(clock: SardineClock, spots: ReadonlyArray<readonly [number, number]>): THREE.InstancedMesh {
  const rand = mulberry32(44);
  const b = new GeometryBatch();
  smallSardine(b);
  const geo = b.build();
  const mat = createToonMaterial({ vertexColors: true, emissive: new THREE.Color(0x30383c) });
  mat.name = 'sardine-petites';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, clock);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', HOP_HEAD).replace('#include <begin_vertex>', HOP_MOVE);
  };
  mat.customProgramCacheKey = () => 'ek-marseille-sardine-petites';
  const n = Math.min(HOPPERS, spots.length);
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const a = new Float32Array(n * 4);
  const I = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    a.set([spots[i][0], spots[i][1], rand() * 6.283, rand()], i * 4);
    mesh.setMatrixAt(i, I);
  }
  geo.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4));
  mesh.name = 'marseille:sardine:poissons';
  mesh.boundingSphere = new THREE.Sphere(V(SARDINE.x + 10, 2, SARDINE.z - 30), 75);
  mesh.onBeforeRender = (renderer) => {
    mesh.count = renderer.shadowMap.enabled ? n : Math.ceil(n * LOW);
  };
  return mesh;
}
