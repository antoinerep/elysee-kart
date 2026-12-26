/**
 * Saint-Quentin : la traversée du parc, entre deux parties de rues. Grande allée de stabilisé entre deux rangs de platanes,
 * courts de tennis à gauche, jardin à la française à droite, kiosque à musique contourné au croisement des allées. L'herbe
 * des bas-côtés se roule, un peu plus lente que l'allée.
 */
import * as THREE from 'three';
import type { GroundHit, TrackProjection } from '../../../core/types';
import type { Steps } from '../../../core/steps';
import { KART_RADIUS } from '../../../physics/tuning';
import { mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { carveWalls } from '../../shortcutHints';
import { Face, Mass, PAL, UP } from '../caventou/kit';
import { plain } from '../caventou/props';
import { KIOSK, real, ROAD_HALF_WIDTH, tAt, WALL_HALF_WIDTH, type P2 } from './layout';
import { inside, toPath, type Ville } from './ville';

/** Contour réel du parc. */
export const PARC: readonly P2[] = [real(112, 197), real(505, -389), real(598, -349), real(604, -258), real(573, -117), real(557, -57), real(542, -38), real(259, 231)];
/** Début et fin de la partie élargie, de l'entrée du parc à la rue qui le borde. */
export const FROM = tAt(real(195, 201));
export const TO = tAt(real(272, -17));
/** Demi-largeur roulable, pelouse comprise. */
export const MEADOW = 12.5;
/** Vitesse et adhérence sur l'herbe, et sur le stabilisé. */
export const LAWN = { speed: 0.9, grip: 0.88 } as const;
export const GRAVEL = { speed: 1, grip: 0.94 } as const;
/** Sur combien de mètres l'allée s'élargit. */
const EASE = 10;

/** Demi-largeur roulable à l'abscisse `s` (m) d'un tour de longueur `len`. */
export function meadowAt(s: number, len: number): number {
  const k = Math.min(s - FROM * len, TO * len - s) / EASE;
  if (k <= 0) return WALL_HALF_WIDTH;
  return k >= 1 ? MEADOW : WALL_HALF_WIDTH + (MEADOW - WALL_HALF_WIDTH) * k * k * (3 - 2 * k);
}

/** Ouvre les bas-côtés : la pelouse se roule jusqu'à `meadowAt`, la butée recule d'autant. Avant l'installation du raccourci. */
export function openMeadow(track: BuiltTrack): void {
  const spline = track.spline;
  const len = spline.length;
  const sample = track.sampleGround.bind(track);
  const project = track.project.bind(track);
  const limit = WALL_HALF_WIDTH - KART_RADIUS;
  const lawn: GroundHit = { height: 0, normal: new THREE.Vector3(0, 1, 0), surface: 'dirt', grip: LAWN.grip, speedMult: LAWN.speed };
  const sand: GroundHit = { height: 0, normal: new THREE.Vector3(0, 1, 0), surface: 'dirt', grip: GRAVEL.grip, speedMult: GRAVEL.speed };
  const proj: TrackProjection = { t: 0, point: new THREE.Vector3(), tangent: new THREE.Vector3(0, 0, 1), lateral: 0 };
  track.sampleGround = (x, z) => {
    const hit = sample(x, z);
    const s = spline.lastS;
    const x0 = meadowAt(s, len);
    if (x0 <= WALL_HALF_WIDTH) return hit;
    const lat = Math.abs(spline.lastLateral);
    if (hit && (hit.surface === 'boost' || hit.surface === 'ramp')) return hit;
    if (lat <= ROAD_HALF_WIDTH) return sand;
    return lat <= x0 + 0.5 ? lawn : hit;
  };
  track.project = (p) => {
    const pr = project(p);
    const lat = pr.lateral;
    const a = Math.abs(lat);
    if (a <= limit) return pr;
    const x0 = meadowAt(pr.t * len, len);
    if (x0 <= WALL_HALF_WIDTH) return pr;
    // latéral annoncé : bloqué juste sous la butée jusqu'au bord de la pelouse, puis il reprend, mètre pour mètre
    const v = Math.min(a, limit - 0.02) + Math.max(0, a - (x0 - KART_RADIUS));
    const q = lat < 0 ? -v : v;
    proj.t = pr.t;
    proj.lateral = q;
    proj.tangent.copy(pr.tangent);
    proj.point.set(p.x + pr.tangent.z * q, pr.point.y, p.z - pr.tangent.x * q);
    return proj;
  };
}

/** Peint la chaussée en stabilisé et les bords en pelouse, dans le maillage du terrain. */
function repaint(track: BuiltTrack): void {
  const mesh = track.root.getObjectByName('terrain') as THREE.Mesh;
  const pos = mesh.geometry.getAttribute('position');
  const col = mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
  const { spline } = track;
  const [sand, edge, lawn] = [0xd2bd93, 0xbfa97f, 0x74a24a].map((c) => new THREE.Color(c));
  for (let i = 0; i + 2 < pos.count; i += 3) {
    // milieu de la bande, et non du triangle : les deux moitiés d'un même pavé ont la même teinte
    const lats = [0, 1, 2].map((k) => spline.lateralOf(pos.getX(i + k), pos.getZ(i + k)));
    const lat = Math.abs(Math.min(...lats) + Math.max(...lats)) / 2;
    // de même en long : le raccord avec l'asphalte est net, en travers de l'allée
    const along = [0, 1, 2].map((k) => (spline.lateralOf(pos.getX(i + k), pos.getZ(i + k)), spline.lastS));
    const t = (Math.min(...along) + Math.max(...along)) / 2 / spline.length;
    if (lat > WALL_HALF_WIDTH + 2 || t < FROM - 0.004 || t > TO + 0.004) continue;
    const c = lat < ROAD_HALF_WIDTH - 0.5 ? sand : lat < ROAD_HALF_WIDTH + 0.05 ? edge : lawn;
    for (let k = 0; k < 3; k++) col.setXYZ(i + k, c.r, c.g, c.b);
  }
}

/** Grand platane en feuilles : fût clair, houppier haut et étroit. ≈ 13 m. */
export function platane(): THREE.BufferGeometry {
  const m = new Mass();
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  m.tube(V(0, 0, 0), V(0.1, 5, 0), 0.4, 0x9a8a68, 6, 0.28);
  m.tube(V(0.1, 4.4, 0), V(1.3, 7, 0.5), 0.17, 0x857554, 4, 0.1);
  m.tube(V(0.1, 4.2, 0), V(-1.2, 7, -0.5), 0.17, 0x857554, 4, 0.1);
  for (const [x, y, z, r, h, c, d] of [[0, 9.6, 0, 2.8, 3.7, 0x7fa446, 0], [0.4, 9.2, 0.9, 2.4, 2.9, 0x75993f, 0], [1.4, 7.5, 0.7, 1.9, 1.9, 0x6b933c, 0], [-1.4, 7.7, -0.6, 1.9, 2, 0x93b04c, 0], [0.2, 12, -0.2, 1.6, 1.9, 0xa8b950, 0]] as const)
    m.add(new THREE.IcosahedronGeometry(1, d), new THREE.Matrix4().makeRotationY(x * 3).scale(V(r, h, r)).setPosition(x, y, z), c);
  return plain(m);
}

/** Lampadaire vert ancien à lanterne. */
export function lantern(): THREE.BufferGeometry {
  const m = new Mass();
  const V = (y: number): THREE.Vector3 => new THREE.Vector3(0, y, 0);
  const green = 0x1f5a41;
  m.tube(V(0), V(0.7), 0.17, green, 6, 0.12);
  m.tube(V(0.7), V(3.3), 0.07, green, 5, 0.05);
  m.add(new THREE.CylinderGeometry(0.24, 0.14, 0.5, 4), new THREE.Matrix4().setPosition(0, 3.55, 0), 0xf7eec6);
  m.add(new THREE.ConeGeometry(0.34, 0.3, 4), new THREE.Matrix4().setPosition(0, 3.95, 0), green);
  return plain(m);
}

const GREEN_IRON = 0x1f5a41;

/** Grille verte à barreaux, visible des deux côtés. */
function grille(t: Ville, a: P2, b: P2, h = 1.25): void {
  const f = Face.on(t.mass, a, b, [a[0] - (b[1] - a[1]), a[1] + (b[0] - a[0])]);
  const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const back = new Face(t.mass, f.p(0, 0, -0.03), f.t, f.n.clone().negate());
  for (const q of [f, back]) {
    q.rect(0, w, h - 0.14, h - 0.06, 0, GREEN_IRON);
    q.rect(0, w, 0.12, 0.2, 0, GREEN_IRON);
    for (let u = 0.1; u < w; u += 0.62) q.rect(u, u + 0.07, 0, h, 0.01, GREEN_IRON);
  }
  f.block(-0.05, 0.05, 0, h + 0.15, -0.08, 0.08, GREEN_IRON, 'none', true);
}

/** Kiosque à musique : octogone, garde-corps ouvragé, frise rouge ajourée, toit clair. */
function kiosque(t: Ville): void {
  const [cx, cz] = KIOSK.at;
  const m = t.mass;
  const R = 4.2;
  const p = (k: number, r: number, y: number): THREE.Vector3 => new THREE.Vector3(cx + r * Math.cos((k * Math.PI) / 4 + 0.39), y, cz + r * Math.sin((k * Math.PI) / 4 + 0.39));
  m.keep(() => {
    const [floor, eaves] = [0.95, 4.5];
    for (let k = 0; k < 8; k++) {
      const out = p(k + 0.5, 1, 0).sub(new THREE.Vector3(cx, 0, cz));
      const quad = (r0: number, y0: number, r1: number, y1: number, c: number, dir = out): void => m.poly([p(k, r0, y0), p(k + 1, r0, y0), p(k + 1, r1, y1), p(k, r1, y1)], c, dir, 'none');
      quad(R + 0.15, 0, R + 0.15, floor, 0xbfb5a4);
      m.poly([p(k, R + 0.25, floor), p(k + 1, R + 0.25, floor), new THREE.Vector3(cx, floor, cz)], 0xe2ddd2, UP);
      quad(R + 0.25, floor - 0.18, R + 0.25, floor, 0xe9e4d8);
      // poteau et consoles
      m.tube(p(k, R - 0.1, floor), p(k, R - 0.1, eaves), 0.09, 0x59636a, 6);
      m.tube(p(k, R - 0.1, floor), p(k, R - 0.1, floor + 1.1), 0.15, 0x4c555c, 6, 0.1);
      // garde-corps : lisses et ronds
      const a = p(k, R - 0.1, floor);
      const b = p(k + 1, R - 0.1, floor);
      if (k !== 5) {
        const f = Face.on(m, [a.x, a.z], [b.x, b.z], [cx + out.x * 20, cz + out.z * 20]);
        const w = a.distanceTo(b);
        for (const q of [f, new Face(m, f.p(0, 0, -0.03), f.t, f.n.clone().negate())]) {
          for (const y of [0.12, 0.82, 1]) q.rect(0, w, floor + y, floor + y + 0.05, 0, 0x3d464c);
          for (let u = 0.2; u < w; u += 0.34) q.rect(u, u + 0.035, floor + 0.12, floor + 1, 0.01, 0x3d464c);
        }
      }
      // frise : bandeau rouge, dentelle claire, pointes
      quad(R + 0.45, eaves - 0.1, R + 0.45, eaves + 0.5, 0xb5262b);
      quad(R + 0.47, eaves + 0.02, R + 0.47, eaves + 0.2, 0xf0d9b8);
      quad(R + 0.4, eaves - 0.1, R + 0.4, eaves + 0.5, 0x9b2227, out.clone().negate());
      const [e0, e1] = [p(k, R + 0.46, eaves - 0.1), p(k + 1, R + 0.46, eaves - 0.1)];
      for (let j = 0; j < 7; j++) {
        const [u, v] = [e0.clone().lerp(e1, j / 7), e0.clone().lerp(e1, (j + 1) / 7)];
        const tip = u.clone().lerp(v, 0.5).setY(eaves - 0.42);
        m.poly([u, v, tip], j % 2 ? 0xf0d9b8 : 0xb5262b, out);
        m.poly([u, v, tip], 0xb5262b, out.clone().negate());
      }
      // toit : deux pentes, dessous crème
      quad(R + 0.75, eaves + 0.45, 1.6, eaves + 1.75, k % 2 ? 0xdcdedb : 0xe9eae6, out.clone().setY(1));
      quad(1.6, eaves + 1.75, 0.12, eaves + 3, k % 2 ? 0xd2d5d2 : 0xdfe1dd, out.clone().setY(1));
      quad(R + 0.75, eaves + 0.43, 0.1, eaves + 0.9, 0xe9d7b4, new THREE.Vector3(0, -1, 0));
      quad(R + 0.76, eaves + 0.36, R + 0.76, eaves + 0.52, 0xb5262b);
    }
    m.add(new THREE.ConeGeometry(0.16, 0.9, 6), new THREE.Matrix4().setPosition(cx, eaves + 3.3, cz), 0xb5262b);
    // emmarchement côté allée
    const s = p(5.5, R + 0.55, 0);
    t.box(s.x, 0.24, s.z, 1.7, 0.48, 1.1, -(5.5 * Math.PI) / 4 - 0.39 + Math.PI / 2, 0xcfc7b8);
  });
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * 6.283;
    t.bush(cx + 5.3 * Math.cos(a), 0.2, cz + 5.3 * Math.sin(a), 0.55, 0.42, 0.55, [0xd5453f, 0xf2c53d, 0x5c8f3f][k % 3]);
  }
}

interface Court {
  readonly c: readonly P2[];
  readonly clay: boolean;
}
const court = (clay: boolean, ...pts: (readonly [number, number])[]): Court => ({ clay, c: pts.map(([e, n]) => real(e, n)) });
/** Courts de tennis, à leur vraie place. */
const COURTS: readonly Court[] = [
  court(true, [273, 164], [253, 194], [237, 183], [257, 153]),
  court(false, [273, 200], [254, 228], [240, 218], [258, 190]),
  court(true, [253, 194], [232, 223], [216, 213], [237, 183]),
  court(true, [293, 134], [273, 164], [257, 153], [277, 123]),
  court(true, [316, 100], [305, 117], [293, 134], [277, 123], [300, 89]),
  court(false, [293, 171], [273, 200], [258, 190], [278, 161]),
  court(true, [349, 123], [338, 140], [305, 117], [316, 100]),
];

function tennis(t: Ville): void {
  for (const { c, clay } of COURTS) {
    t.flat(c, 0.0, clay ? 0xd9713c : 0x4f8f5b);
    const [a, b, d] = [c[0], c.length > 4 ? c[2] : c[1], c[c.length - 1]];
    // lignes : repère du court (long, large)
    const [lx, lz] = [b[0] - a[0], b[1] - a[1]];
    const [wx, wz] = [d[0] - a[0], d[1] - a[1]];
    const p = (u: number, v: number): P2 => [a[0] + lx * u + wx * v, a[1] + lz * u + wz * v];
    const ll = Math.hypot(lx, lz);
    const ww = Math.hypot(wx, wz);
    if (!clay) t.flat([p(0.14, 0.17), p(0.86, 0.17), p(0.86, 0.83), p(0.14, 0.83)], 0.02, 0xb45b45);
    const bar = (u0: number, v0: number, u1: number, v1: number): void => {
      const [eu, ev] = [0.07 / ll, 0.07 / ww];
      t.flat([p(u0 - eu, v0 - ev), p(u1 + eu, v0 - ev), p(u1 + eu, v1 + ev), p(u0 - eu, v1 + ev)], 0.04, 0xf7f3ea);
    };
    for (const v of [0.17, 0.26, 0.74, 0.83]) bar(0.14, v, 0.86, v);
    for (const u of [0.14, 0.32, 0.68, 0.86]) bar(u, u === 0.14 || u === 0.86 ? 0.17 : 0.26, u, u === 0.14 || u === 0.86 ? 0.83 : 0.74);
    bar(0.32, 0.5, 0.68, 0.5);
    const [n0, n1] = [p(0.5, 0.14), p(0.5, 0.86)];
    const f = Face.on(t.mass, n0, n1, a);
    const w = Math.hypot(n1[0] - n0[0], n1[1] - n0[1]);
    for (const q of [f, new Face(t.mass, f.p(0, 0, -0.03), f.t, f.n.clone().negate())]) {
      q.rect(0, w, 0, 0.8, 0, 0x4a5550);
      q.rect(0, w, 0.76, 0.88, 0.01, PAL.white);
    }
  }
  // grillage vert à grandes mailles, autour de l'ensemble
  const ring = [[216, 213], [240, 230], [254, 228], [273, 200], [293, 171], [306, 150], [338, 140], [349, 123], [316, 100], [300, 89]].map(([e, n]) => real(e, n));
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const f = Face.on(t.mass, a, b, real(200, 100));
    for (const q of [f, new Face(t.mass, f.p(0, 0, -0.03), f.t, f.n.clone().negate())]) {
      for (const y of [0.05, 1, 1.95, 2.9]) q.rect(0, w, y, y + 0.05, 0, 0x2f7a55);
      for (let u = 0; u < w; u += 2.2) q.rect(u, u + 0.05, 0, 2.95, 0.01, 0x2f7a55);
    }
  });
}

/** Jardin à la française : rond central, quatre pelouses, buis en cône, haies basses, stèle sobre au nord-ouest. */
function jardin(t: Ville): void {
  const [cx, cz] = real(213, 107);
  const sand = 0xdccba4;
  // repère du jardin : `a` le long de l'allée (vers le kiosque), `b` vers la rue
  const A: P2 = [0.535, 0.845];
  const B: P2 = [-0.845, 0.535];
  const p = (a: number, b: number): P2 => [cx + A[0] * a + B[0] * b, cz + A[1] * a + B[1] * b];
  const patch = (a0: number, a1: number, b0: number, b1: number, y: number, c: number): void => t.flat([p(a0, b0), p(a1, b0), p(a1, b1), p(a0, b1)], y, c);
  patch(-36, 38, -8.5, 13, 0.0, sand);
  for (const [a0, a1] of [[-34, -11.5], [11.5, 36]] as const) for (const [b0, b1] of [[-7.4, 1.4], [3.4, 11.8]] as const) {
    patch(a0, a1, b0, b1, 0.03, 0x79ad4c);
    // haie basse autour de chaque carré, buis taillés aux angles
    for (const b of [b0 + 0.3, b1 - 0.3]) t.prism([p(a0, b - 0.25), p(a1, b - 0.25), p(a1, b + 0.25), p(a0, b + 0.25)], 0, 0.5, 0x3f6b35, 'none', 0x4d7f40);
    for (const a of [a0 + 1.4, a1 - 1.4]) for (const b of [b0 + 1.6, b1 - 1.6]) {
      const [x, z] = p(a, b);
      t.mass.add(new THREE.ConeGeometry(0.85, 1.9, 8), new THREE.Matrix4().setPosition(x, 0.95, z), 0x35603a);
    }
    const [x, z] = p((a0 + a1) / 2, (b0 + b1) / 2);
    t.bush(x, 0.35, z, 3.2, 0.55, 1.5, [0x6b3a55, 0xc9543f, 0x8a4a78, 0xe0a23a][(a0 > 0 ? 1 : 0) + (b0 > 0 ? 2 : 0)]);
  }
  t.disc(cx, cz, 9.6, 0.03, sand);
  t.disc(cx, cz, 5.6, 0.06, 0x79ad4c);
  t.disc(cx, cz, 2.6, 0.09, 0xb8433c);
  for (let k = 0; k < 8; k++) {
    const q = (k * Math.PI) / 4 + 0.2;
    t.mass.add(new THREE.ConeGeometry(0.7, 1.6, 7), new THREE.Matrix4().setPosition(cx + 4.7 * Math.cos(q), 0.8, cz + 4.7 * Math.sin(q)), 0x35603a);
  }
  t.bush(cx, 0.5, cz, 1.4, 0.9, 1.4, 0xf0c94a, 1);
  // monument : piédestal de pierre et stèle, sans texte
  const [mx, mz] = real(196, 106);
  const yaw = Math.atan2(-B[0], -B[1]);
  t.box(mx, 0.2, mz, 3.4, 0.4, 2.6, yaw, 0xcfc8b8);
  t.box(mx, 1, mz, 2.2, 1.3, 1.5, yaw, 0xdad3c2);
  t.box(mx, 2.9, mz, 1.3, 2.6, 0.9, yaw, 0xe5dfd0);
  t.box(mx, 4.3, mz, 1.6, 0.25, 1.15, yaw, 0xcfc8b8);
}

/** Statue de bronze sur piédestal, à l'angle du parc et du boulevard. */
function statue(t: Ville): void {
  const [x, z] = t.at(t.s(real(121, 205)), 11.2);
  const V = (a: number, y: number, b: number): THREE.Vector3 => new THREE.Vector3(x + a, y, z + b);
  const bronze = 0x4f6f62;
  t.mass.keep(() => {
    t.box(x, 0.2, z, 3, 0.4, 3, 0.2, 0xc9c1b0);
    t.box(x, 1.6, z, 1.7, 2.5, 1.7, 0.2, 0xdcd5c4);
    t.box(x, 2.95, z, 2.1, 0.25, 2.1, 0.2, 0xc9c1b0);
    t.mass.tube(V(0, 3.05, 0), V(0, 4.3, 0), 0.5, bronze, 7, 0.3);
    t.mass.tube(V(0, 4.3, 0), V(0, 5.1, 0), 0.32, bronze, 7, 0.24);
    t.bush(x, 5.42, z, 0.22, 0.27, 0.22, bronze);
    t.mass.tube(V(0.1, 4.9, 0.25), V(0.55, 4.6, 0.5), 0.09, bronze, 4);
    t.mass.tube(V(0.55, 3.2, 0.5), V(0.55, 7, 0.5), 0.05, bronze, 4);
    t.mass.poly([V(0.55, 6.9, 0.5), V(0.55, 6.1, 0.5), V(-0.8, 6.5, 0.6)], bronze, new THREE.Vector3(0, 0, 1));
    t.mass.poly([V(0.55, 6.9, 0.5), V(0.55, 6.1, 0.5), V(-0.8, 6.5, 0.6)], bronze, new THREE.Vector3(0, 0, -1));
  });
}

/** Barrière basse noire à croisillon. */
function croisee(t: Ville, x: number, z: number, yaw: number): void {
  const f = new Face(t.mass, new THREE.Vector3(x - Math.cos(yaw) * 0.85, 0, z + Math.sin(yaw) * 0.85), new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)));
  const black = 0x1b1c1f;
  for (const q of [f, new Face(t.mass, f.p(1.7, 0, -0.04), f.t.clone().negate(), f.n.clone().negate())]) {
    q.rect(0, 1.7, 0.92, 1, 0, black);
    q.rect(0, 1.7, 0.2, 0.26, 0, black);
    for (const u of [0, 0.81, 1.63]) q.rect(u, u + 0.07, 0, 1, 0.01, black);
    for (const u of [0.04, 0.85]) {
      q.shape([[u, 0.26], [u + 0.07, 0.24], [u + 0.8, 0.9], [u + 0.73, 0.92]], 0.012, black);
      q.shape([[u + 0.73, 0.24], [u + 0.8, 0.26], [u + 0.07, 0.92], [u, 0.9]], 0.014, black);
    }
  }
}

export function* buildParc(t: Ville, track: BuiltTrack): Steps<void> {
  const len = t.spline.length;
  const rnd = mulberry32(1908);
  repaint(track);
  yield;
  // toute la pelouse, un peu sous la piste
  t.flat([PARC[0], real(420, -260), real(560, -120), PARC[5], PARC[6], PARC[7]], -0.035, 0x74a24a);
  t.flat([PARC[0], PARC[1], PARC[2], PARC[3], PARC[4], real(560, -120), real(420, -260)], -0.035, 0x6f9c47);
  // autres allées réelles
  const path = (w: number, ...pts: (readonly [number, number])[]): void => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [real(...pts[i]), real(...pts[i + 1])];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [nx, nz] = [(-(b[1] - a[1]) / l) * w, ((b[0] - a[0]) / l) * w];
      const [ex, ez] = [((b[0] - a[0]) / l) * w * 0.4, ((b[1] - a[1]) / l) * w * 0.4];
      t.flat([[a[0] - nx - ex, a[1] - nz - ez], [b[0] - nx + ex, b[1] - nz + ez], [b[0] + nx + ex, b[1] + nz + ez], [a[0] + nx - ex, a[1] + nz - ez]], -0.012, 0xd2bd93);
    }
  };
  path(2, [116, 200], [225, 32], [261, -21], [338, -135], [411, -241]);
  path(3, [315, 15], [391, -99], [460, -203]);
  path(1.6, [328, 23], [383, 59], [423, 86]);
  path(1.4, [225, 32], [267, 27], [289, 24]);
  path(1.4, [334, 104], [320, 54], [316, 42]);
  const [kx, kz] = KIOSK.at;
  t.disc(kx, kz, 13.4, -0.012, 0xd2bd93);
  t.disc(kx, kz, 8.6, 0.005, 0x79ad4c);
  kiosque(t);
  yield;
  tennis(t);
  jardin(t);
  statue(t);
  yield;

  // ---- bords de la prairie : haie basse et grille verte ; le mur bas de la rue s'arrête à l'entrée
  const s0 = FROM * len;
  const s1 = TO * len;
  const gone: THREE.Vector3[] = [];
  for (const side of [-1, 1] as const) {
    let prev: P2 | null = null;
    for (let s = s0 + 1; s <= s1; s += 2) {
      const [wx, wz] = t.at(s, side * (WALL_HALF_WIDTH + 0.25));
      if (meadowAt(s, len) > WALL_HALF_WIDTH + 0.4) gone.push(new THREE.Vector3(wx, 0, wz));
      const p = t.at(s, side * (meadowAt(s, len) + 0.45));
      const near = Math.hypot(p[0] - kx, p[1] - kz) < 9;
      if (prev && !near && meadowAt(s, len) > WALL_HALF_WIDTH + 0.4) {
        if (side > 0) grille(t, prev, p);
        else {
          const l = Math.hypot(p[0] - prev[0], p[1] - prev[1]);
          const f = Face.on(t.mass, prev, p, t.at(s, 0));
          f.block(0, l + 0.05, 0, 0.75, -0.7, 0, 0x40703a, 'rough', true);
        }
      }
      prev = near ? null : p;
    }
  }
  // le latéral annoncé est plafonné dans la prairie : la découpe a besoin du vrai
  const pr: TrackProjection = { t: 0, point: new THREE.Vector3(), tangent: new THREE.Vector3(0, 0, 1), lateral: 0 };
  carveWalls(track, gone, 1.6, (p) => {
    pr.lateral = track.spline.lateralOf(p.x, p.z);
    return pr;
  });
  yield;

  // ---- platanes : un rang de chaque côté de l'allée, un second derrière à gauche
  const free = (x: number, z: number): boolean => inside(x, z, PARC) && t.toTrack(x, z) > MEADOW + 1.6 && Math.hypot(x - kx, z - kz) > 15 && !COURTS.some((c) => inside(x, z, c.c));
  for (const [side, out, step, shift] of [[-1, 2.3, 8.5, 0], [1, 2.3, 8.5, 4], [-1, 7.5, 9.5, 5]] as const)
    for (let s = s0 + 5 + shift; s < s1 - 3; s += step) {
      const [x, z] = t.at(s, side * (MEADOW + out));
      if (free(x, z)) t.planes.push({ x, z, yaw: rnd() * 6.28, s: 0.92 + rnd() * 0.22, color: rnd() < 0.25 ? 0xfff0c8 : 0xffffff });
    }
  // le grand couvert au sud-est du kiosque
  const paths: readonly (readonly P2[])[] = [[real(315, 15), real(391, -99), real(460, -203)], [real(261, -21), real(411, -241)], [real(328, 23), real(423, 86)]];
  for (let k = 0; k < 420 && t.planes.length < 80; k++) {
    const p = real(265 + rnd() * 190, 70 - rnd() * 260);
    if (!free(p[0], p[1]) || t.toTrack(p[0], p[1]) < 17 || paths.some((q) => toPath(p[0], p[1], q) < 4.5) || t.planes.some((o) => Math.hypot(o.x - p[0], o.z - p[1]) < 7)) continue;
    if (Math.hypot(p[0] - real(352, 62)[0], p[1] - real(352, 62)[1]) < 14) continue;
    t.planes.push({ x: p[0], z: p[1], yaw: rnd() * 6.28, s: 0.85 + rnd() * 0.3, color: rnd() < 0.3 ? 0xffe9b8 : 0xffffff });
  }
  for (const side of [-1, 1] as const)
    for (let s = s0 + 14 + (side > 0 ? 9 : 0); s < s1 - 6; s += 18) {
      const [x, z] = t.at(s, side * (MEADOW + 1.2));
      if (Math.hypot(x - kx, z - kz) > 9) t.lanterns.push({ x, z });
      // bancs verts tournés vers l'allée
      const [bx, bz] = t.at(s + 6, side * (MEADOW + 1.3));
      if (Math.hypot(bx - kx, bz - kz) < 9) continue;
      const yaw = t.yaw(s + 6) + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      const back = t.at(s + 6, side * (MEADOW + 1.62));
      t.box(bx, 0.46, bz, 1.8, 0.09, 0.5, yaw, 0x2b6a4c);
      t.box(back[0], 0.8, back[1], 1.8, 0.5, 0.08, yaw, 0x2b6a4c);
      t.box(bx, 0.22, bz, 1.4, 0.42, 0.1, yaw, 0x26333a);
    }
  yield;

  // ---- entrée : barrières croisées écartées, passage piéton, mur blanc bas, cèdre
  const in0 = t.s(real(181, 224));
  for (const side of [-1, 1] as const) for (let k = 0; k < 3; k++) {
    const [x, z] = t.at(s0 + 6 - k * 0.6, side * (8.6 + k * 2.1));
    croisee(t, x, z, t.yaw(s0 + 4));
  }
  for (let k = -4; k <= 4; k++) {
    const [a, b] = [in0 - 23, in0 - 19];
    t.flat([t.at(a, k * 1.2 - 0.3), t.at(b, k * 1.2 - 0.3), t.at(b, k * 1.2 + 0.3), t.at(a, k * 1.2 + 0.3)], 0.045, 0xf0efe9);
  }
  const wall = [real(168, 214), real(150, 209.5), real(132, 204.5)];
  for (let i = 0; i + 1 < wall.length; i++) {
    const f = Face.on(t.mass, wall[i], wall[i + 1], real(150, 240));
    const w = Math.hypot(wall[i + 1][0] - wall[i][0], wall[i + 1][1] - wall[i][1]);
    const g = f.at(0, -2.6);
    g.block(0, w + 0.1, 0, 2.3, -0.3, 0, 0xe6e4dc, 'rough', true);
    g.block(0, w + 0.1, 2.3, 2.42, -0.36, 0.06, 0xc9c5ba, 'none', true);
    if (i === 0) g.rect(w * 0.6, w * 0.6 + 1.1, 0, 2, 0.05, 0x2f6b52);
  }
  for (const [e, n, s] of [[166, 199, 1.5], [146, 197, 1.05], [140, 188, 1.2]] as const) {
    const [x, z] = real(e, n);
    t.pines.push({ x, z, s, yaw: e });
  }

  // ---- aire de jeux, au loin derrière le kiosque
  const [gx, gz] = real(352, 62);
  t.disc(gx, gz, 8, 0.0, 0xd9b27a);
  t.box(gx, 1.2, gz, 1.6, 2.4, 1.6, 0.5, 0xd6493c);
  t.box(gx, 2.9, gz, 2, 0.2, 2, 0.5, 0x3a78b8);
  t.mass.tube(new THREE.Vector3(gx + 0.9, 1.7, gz + 0.4), new THREE.Vector3(gx + 4, 0.2, gz + 2), 0.35, 0xf2c53d, 6);
  for (const s of [-1, 1]) for (const q of [-0.8, 0.8]) t.mass.tube(new THREE.Vector3(gx - 4 + q, 0, gz + s * 1.9), new THREE.Vector3(gx - 4, 2.6, gz + s * 1.9), 0.07, 0x3a78b8, 4);
  t.mass.tube(new THREE.Vector3(gx - 4, 2.6, gz - 1.9), new THREE.Vector3(gx - 4, 2.6, gz + 1.9), 0.07, 0x3a78b8, 4);
  for (const s of [-0.8, 0.8]) t.box(gx - 4, 0.6, gz + s, 0.3, 0.06, 0.6, 0, 0xd6493c);
  // terrains de sport au fond
  t.flat([[415, 2], [446, -47], [427, -60], [396, -11]].map(([e, n]) => real(e, n)), 0.0, 0x4d9a5a);
  t.flat([[442, -34], [418, 4], [444, 21], [468, -16]].map(([e, n]) => real(e, n)), 0.0, 0xb4664c);
}
