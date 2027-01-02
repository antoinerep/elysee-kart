/**
 * Sainte-Foy-lès-Lyon : le domaine. Très grand bâtiment en U à combles et sa chapelle ronde à coupole (relevés), dont la
 * course fait le tour : toutes les faces sont finies. Jardins à la française devant, parking rose à l'ouest, cour pavée
 * derrière. Inventé : le bassin et son jet. La chapelle se regarde en passant, rien ne se joue devant elle.
 */
import * as THREE from 'three';
import type { Steps } from '../../../core/steps';
import { Face, UP } from '../caventou/kit';
import { ANGLE as A, plan, real, type P2 } from './layout';
export { plan };
import { corners, toPath, type Bourg } from './bourg';
import { C, cheminee, toit } from './maisons';
import { STREETS, type Box } from './plan';

export const CHAPEL: P2 = [-274.9, 25.4];
/** Hauteur de la croix de la chapelle au-dessus du sol (m). */
export const CHAPEL_TOP = 31;
/** Bassin : centre et rayon. */
export const BASIN = { at: real(-327, -93), r: 7 } as const;
/** Jardins à la française : du bâtiment au muret qui longe le parking rose. */
export const GARDEN: readonly P2[] = [plan(-45, 9), plan(40, 9), plan(56, 109.4), plan(-54, 109.4)];
const [UX, UZ] = [Math.cos(A), Math.sin(A)];

const WALL = 0xd9b384;
const CLAIR = 0xe6cfa2;
const VOLET = 0xa9c0c4;
const STONE = 0xf3ead4;
const ROOF = 0x7d5040;
const BRIQUE = 0xb0543a;

/** Aile à quatre niveaux et comble, fenêtres en travées sur les quatre faces. */
function aile(t: Bourg, b: Box, y: number, H: number): void {
  const q = corners(b);
  const mid: P2 = [b[0], b[1]];
  t.claim(q);
  for (let i = 0; i < 4; i++) {
    const [p, r] = [q[i], q[(i + 1) % 4]];
    const w = Math.hypot(r[0] - p[0], r[1] - p[1]);
    const f = t.face(p, r, [p[0] + r[0] - mid[0], p[1] + r[1] - mid[1]], y);
    f.rect(0, w, 0, H, 0, CLAIR, 'rough');
    f.rect(0, w, 0, 4.2, 0.03, WALL, 'rough');
    f.rect(0, w, 0, 1, 0.05, 0xc9b48e, 'rough');
    f.rect(0, w, 4.15, 4.4, 0.08, STONE);
    f.rect(0, w, H - 0.5, H, 0.1, STONE);
    const n = Math.max(1, Math.floor(w / 3.7));
    for (let k = 0; k < n; k++) {
      const u = (w * (k + 0.5)) / n;
      for (const [y0, h] of [[1.35, 2.2], [4.9, 2], [8, 1.8], [10.9, 1.5]] as const) {
        f.rect(u - 0.72, u + 0.72, y0 - 0.15, y0 + h + 0.2, 0.06, STONE);
        f.rect(u - 0.5, u + 0.5, y0, y0 + h, 0.08, C.glass);
        // volets gris-bleu au rez-de-chaussée
        if (y0 < 2) for (const g of [-1.18, 0.68]) f.rect(u + g, u + g + 0.5, y0, y0 + h, 0.1, VOLET);
      }
    }
    for (const u of [0, w - 0.7]) f.rect(u, u + 0.7, 0, H, 0.07, STONE);
  }
  const f = t.face(q[0], q[1], [q[0][0] + q[1][0] - mid[0], q[0][1] + q[1][1] - mid[1]], y);
  toit(f, b[2], b[3], H, 'hip', ROOF, 0.6, 0.72);
}

function chapelle(t: Bourg, y: number): void {
  const m = t.mass;
  const [x, z] = CHAPEL;
  const V = (a: number, r: number, h: number): THREE.Vector3 => new THREE.Vector3(x + Math.cos(a) * r, y + h, z + Math.sin(a) * r);
  const N = 20;
  /** Couronne de révolution entre deux cercles. */
  const ring = (r0: number, h0: number, r1: number, h1: number, c: number, skin: 'none' | 'tile' | 'rough' = 'none'): void => {
    for (let k = 0; k < N; k++) {
      const [a, b] = [(k / N) * 6.2832, ((k + 1) / N) * 6.2832];
      m.poly([V(a, r0, h0), V(b, r0, h0), V(b, r1, h1), V(a, r1, h1)], c, new THREE.Vector3(Math.cos((a + b) / 2), Math.abs(r1 - r0) > 0.01 && h1 >= h0 ? 0.6 : 0, Math.sin((a + b) / 2)), skin);
    }
  };
  // absides rondes accolées, demi-cônes de tuiles
  for (let k = 0; k < 6; k++) {
    const a0 = (k / 6) * 6.2832 + 0.26;
    const [cx, cz] = [x + Math.cos(a0) * 12.2, z + Math.sin(a0) * 12.2];
    const W = (a: number, r: number, h: number): THREE.Vector3 => new THREE.Vector3(cx + Math.cos(a) * r, y + h, cz + Math.sin(a) * r);
    for (let i = 0; i < 8; i++) {
      const [a, b] = [a0 - 1.75 + (i * 3.5) / 8, a0 - 1.75 + ((i + 1) * 3.5) / 8];
      const out = new THREE.Vector3(Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2));
      m.poly([W(a, 3.4, 0), W(b, 3.4, 0), W(b, 3.4, 7), W(a, 3.4, 7)], WALL, out, 'rough');
      m.poly([W(a, 3.6, 6.7), W(b, 3.6, 6.7), W(b, 3.6, 7.1), W(a, 3.6, 7.1)], STONE, out);
      m.poly([W(a, 3.7, 7.1), W(b, 3.7, 7.1), W(a0, 0, 9.2)], C.tile3, out.clone().add(UP), 'tile');
      if (i % 2) m.poly([W(a + 0.1, 3.45, 2.6), W(b - 0.1, 3.45, 2.6), W(b - 0.1, 3.45, 5.4), W(a + 0.1, 3.45, 5.4)], 0x54707e, out);
    }
  }
  ring(12.6, 0, 12.6, 10.5, WALL, 'rough');
  ring(12.9, 10.1, 12.9, 10.8, STONE);
  ring(13.1, 10.8, 9.8, 13.4, C.tile2, 'tile'); // bas-côté circulaire
  ring(9.8, 13, 9.8, 17.6, WALL, 'rough'); // tambour
  ring(10.2, 17.3, 10.2, 18, STONE);
  for (let k = 0; k < N; k++) {
    const a = ((k + 0.5) / N) * 6.2832;
    const n = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const s = new THREE.Vector3(-n.z, 0, n.x);
    for (const [r, h0, h1, w, c] of [[9.78, 13.9, 16.6, 0.72, STONE], [9.84, 14.1, 16.4, 0.5, 0x54707e], [12.5, 3, 8.4, 0.95, STONE], [12.56, 3.3, 8.1, 0.68, 0x54707e]] as const) {
      const p = (e: number, h: number): THREE.Vector3 => new THREE.Vector3(x, y + h, z).addScaledVector(n, r).addScaledVector(s, e);
      m.poly([p(-w, h0), p(w, h0), p(w, h1), p(w * 0.6, h1 + 0.5), p(-w * 0.6, h1 + 0.5), p(-w, h1)], c, n);
    }
  }
  // coupole rouge brique, côtes claires, lanternon et croix
  let [r0, h0] = [10.3, 18];
  for (let k = 1; k <= 6; k++) {
    const a = (k / 6) * 1.38;
    const [r1, h1] = [10.3 * Math.cos(a), 18 + 8.2 * Math.sin(a)];
    ring(r0, h0, r1, h1, k % 2 ? BRIQUE : 0xa54b33, 'tile');
    [r0, h0] = [r1, h1];
  }
  ring(1.7, 25.6, 1.7, 28.2, STONE);
  ring(2, 28.2, 0.1, 29.6, 0x7fa39a);
  m.tube(V(0, 0, 29.4), V(0, 0, CHAPEL_TOP), 0.09, 0xd9b45a, 4);
  m.tube(new THREE.Vector3(x - UX * 0.5, y + 30.4, z - UZ * 0.5), new THREE.Vector3(x + UX * 0.5, y + 30.4, z + UZ * 0.5), 0.09, 0xd9b45a, 4);
  t.claim(Array.from({ length: 12 }, (_, k) => [x + 13 * Math.cos(k * 0.5236), z + 13 * Math.sin(k * 0.5236)] as const));
}

/** Long hangar bas : murs de pisé, tôle ondulée gris-mauve. */
function hangar(t: Bourg): void {
  const b: Box = [-340.2, 148.8, 8.2, 29.7, A];
  const q = corners(b);
  t.claim(q);
  const y = Math.min(...q.map(([x, z]) => t.ground(x, z))) - 0.2;
  const f = t.face(q[1], q[2], [q[1][0] + UX * 5, q[1][1] + UZ * 5], y);
  const [w, d] = [29.7, 8.2];
  for (const [s, l] of [[f, w], [f.side(w, 1), d], [f.side(0, -1), d], [new Face(t.mass, f.p(0, 0, -d), f.t, f.n.clone().negate()), w]] as const) {
    s.rect(0, l, 0, 3.1, 0, 0xc4ab92, 'rough');
    s.rect(0, l, 0, 0.5, 0.03, 0xa59078, 'rubble');
  }
  // deux pans à grandes ondes : bandes alternées
  const n = 27;
  for (const [v0, v1, dir] of [[0.6, -d / 2, 1], [-d - 0.6, -d / 2, -1]] as const)
    for (let k = 0; k < n; k++) {
      const [a, c] = [-0.5 + ((w + 1) * k) / n, -0.5 + ((w + 1) * (k + 1)) / n];
      t.mass.poly([f.p(a, 2.95, v0), f.p(c, 2.95, v0), f.p(c, 4.6, v1), f.p(a, 4.6, v1)], k % 2 ? 0x8f8593 : 0x776e7c, f.n.clone().multiplyScalar(dir).add(UP));
    }
  for (const s of [f.side(w, 1), f.side(0, -1)]) s.shape([[0, 3.1], [d, 3.1], [d / 2, 4.55]], 0, 0xb59c84, 'rough');
}

export function* buildDomaine(t: Bourg): Steps<void> {
  const m = t.mass;
  const y = Math.min(...[-47, 0, 47].map((u) => t.ground(...plan(u, 8)))) - 0.3;
  m.keep(() => {
    aile(t, [...plan(0, 0), 94, 13.8, A], y, 13.2);
    for (const u of [-47, 47]) aile(t, [...plan(u, 0.5), 13.4, 71, A], y, 13.8);
    // avant-corps central : fronton, horloge muette, perron
    const f = t.face(plan(-6, 8.2), plan(6, 8.2), plan(0, 30), y);
    f.block(0, 12, 0, 14.2, -2, 0, WALL, 'rough');
    f.shape([[-0.4, 14.2], [12.4, 14.2], [6, 17.8]], 0.2, STONE);
    f.mass.poly([f.p(-0.4, 14.2, 0.2), f.p(6, 17.8, 0.2), f.p(6, 17.8, -7), f.p(-0.4, 14.2, -7)], ROOF, UP, 'tile');
    f.mass.poly([f.p(12.4, 14.2, 0.2), f.p(6, 17.8, 0.2), f.p(6, 17.8, -7), f.p(12.4, 14.2, -7)], ROOF, UP, 'tile');
    // passage voûté au rez-de-chaussée, grande baie cintrée au-dessus
    const arc = (u: number, r: number, y0: number, spring: number, v: number, c: number, k = 0.8): void =>
      f.shape([[u - r, y0], [u + r, y0], ...Array.from({ length: 9 }, (_, i) => [u + r * Math.cos((i * Math.PI) / 8), spring + r * k * Math.sin((i * Math.PI) / 8)] as const)], v, c);
    arc(6, 3.1, 0, 2.5, 0.05, STONE);
    arc(6, 2.6, 0, 2.5, 0.08, 0x3a332e);
    arc(6, 1.7, 0, 1.9, 0.1, 0xb9a88c); // le jour, de l'autre côté
    arc(6, 2.6, 5.7, 8.6, 0.05, STONE, 1);
    arc(6, 2.1, 6, 8.5, 0.08, C.glass, 1);
    for (const u of [4.6, 5.96, 7.3]) f.rect(u, u + 0.09, 6, 9.9, 0.1, STONE);
    for (const y0 of [7.2, 8.5]) f.rect(3.95, 8.05, y0, y0 + 0.09, 0.1, STONE);
    for (const u of [1.4, 10.6]) {
      f.rect(u - 0.5, u + 0.5, 1.2, 3.5, 0.06, C.glass);
      for (const g of [-1, 0.5]) f.rect(u + g, u + g + 0.5, 1.2, 3.5, 0.08, VOLET);
    }
    for (const u of [-36, -22, 22, 36]) cheminee(t.face(plan(u, 2), plan(u + 2, 2), plan(u, 30), y), 1, 2, 16.6, 19.8, BRIQUE);
    for (const u of [-47, 47]) for (const v of [-20, 20]) cheminee(t.face(plan(u - 1, v), plan(u + 1, v), plan(u, v + 30), y), 1, 2, 17, 20.4, BRIQUE);
    // lucarnes du comble, sur les deux longs pans
    for (const [v, far] of [[5.6, 60], [-5.6, -60]] as const) for (let u = -37; u <= 37; u += 7.4) {
      if (v > 0 && Math.abs(u) < 7) continue;
      const g = t.face(plan(u - 0.8, v), plan(u + 0.8, v), plan(u, far), y);
      const w = 1.6;
      g.block(0, w, 13.4, 15.2, -1.6, 0, STONE, 'none', true);
      g.rect(0.3, w - 0.3, 13.7, 15, 0.04, C.glass);
      for (const [p, q] of [[-0.2, w / 2], [w + 0.2, w / 2]] as const) g.mass.poly([g.p(p, 15.1, 0.2), g.p(q, 15.9, 0.2), g.p(q, 15.9, -2.6), g.p(p, 15.1, -2.6)], ROOF, UP, 'tile');
    }
    // clocheton vert-de-gris au milieu du faîte
    const [cx, cz] = plan(0, 0);
    t.box(cx, y + 18.4, cz, 2.2, 2.6, 2.2, -A, 0xe9dcc0);
    m.add(new THREE.CylinderGeometry(0.9, 1, 1.8, 8), new THREE.Matrix4().setPosition(cx, y + 20.6, cz), 0x8fb5a4);
    m.add(new THREE.ConeGeometry(1.25, 2.6, 8), new THREE.Matrix4().setPosition(cx, y + 22.8, cz), 0x6fa08e);
    chapelle(t, y);
    hangar(t);
  });
  yield;

  // ---- cour derrière la chapelle : pavé gris, voitures, petit abri carré
  t.drape([plan(-54, -72), plan(8, -72), plan(8, -36), plan(-54, -36)], 0.07, 0x96979a);
  t.drape([plan(-40, -36), plan(40, -36), plan(40, -7), plan(-40, -7)], 0.07, 0xa3a29e);
  for (const [v, a, b] of [[-11, -38, 38], [-62, -44, -14]] as const) for (let u = a, k = 0; u < b; u += 3.2, k++) {
    const [x, z] = plan(u, v);
    if (Math.hypot(x - CHAPEL[0], z - CHAPEL[1]) < 19 || t.toTrack(x, z) < 10.5 || !t.free(x, z, 1)) continue;
    t.drape([plan(u - 1.55, v - 2.6), plan(u - 1.43, v - 2.6), plan(u - 1.43, v + 2.6), plan(u - 1.55, v + 2.6)], 0.1, 0xe9e7df);
    if ((k * 7) % 5 < 3) t.cars.push({ x, z, yaw: -A, color: CARS[(k * 3) % CARS.length] });
  }
  m.keep(() => {
    const g = t.face(plan(22, -40), plan(27, -40), plan(24, -80), t.ground(...plan(24, -43)));
    for (const [q, l] of [[g, 5], [g.side(5, 1), 5], [g.side(0, -1), 5]] as const) q.rect(0, l, 0, 2.6, 0, 0xe9dfc8, 'rough');
    g.rect(1.6, 3.4, 0.05, 2.2, 0.04, 0x6a5a48);
    toit(g, 5, 5, 2.6, 'hip', C.tile, 0.5, 0.5);
    t.claim([plan(22, -40), plan(27, -40), plan(27, -45), plan(22, -45)]);
  });

  // ---- jardins : allées de gravier clair, pelouses bordées de buis, massifs, ifs taillés
  t.drape(GARDEN, 0.05, 0xe2d3ac);
  t.drape([plan(-40, 7), plan(40, 7), plan(40, 30), plan(-40, 30)], 0.07, 0xe8dab6);
  const box = 0x4d7a38;
  const inG = (u: number, v: number): boolean => {
    const [x, z] = plan(u, v);
    let on = false;
    for (let i = 0, j = 3; i < 4; j = i++) {
      const [a, b] = [GARDEN[i], GARDEN[j]];
      if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) on = !on;
    }
    return on;
  };
  const parterre = (u: number, v: number, w: number, d: number, k: number): boolean => {
    const c = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => [u + (a * w) / 2, v + (b * d) / 2] as const);
    const probe = [...c, [u, v] as const, ...c.map(([a, b], i) => [(a + c[(i + 1) % 4][0]) / 2, (b + c[(i + 1) % 4][1]) / 2] as const)];
    for (const [a, b] of probe) {
      const [x, z] = plan(a, b);
      if (!inG(a, b) || t.toTrack(x, z) < 8.6 || Math.hypot(x - BASIN.at[0], z - BASIN.at[1]) < BASIN.r + 3.4) return false;
    }
    // hors de l'axe central : simples pelouses, comme sur la vue aérienne
    const lawn = w > 7 && Math.abs(u) > 20;
    const q = lawn ? 1.13 : 1;
    t.drape(c.map(([a, b]) => plan(u + (a - u) * q, v + (b - v) * q)), 0.1, k % 2 && !lawn ? 0x7fae4c : 0x74a345);
    if (lawn) return true;
    const [x, z] = plan(u, v);
    const g = t.ground(x, z);
    if (w < 7) {
      t.bush(x, g + 0.5, z, 0.9, 0.8, 0.9, box, 0);
      return true;
    }
    // bordure de buis, sur les quatre côtés
    for (const [a, b, lw, ld] of [[0, -d / 2, w, 0.55], [0, d / 2, w, 0.55], [-w / 2, 0, 0.55, d], [w / 2, 0, 0.55, d]] as const) {
      const [px, pz] = plan(u + a, v + b);
      t.box(px, t.ground(px, pz) + 0.22, pz, lw, 0.56, ld, -A, box);
    }
    for (const [a, b] of c) {
      const [px, pz] = plan(a, b);
      m.add(new THREE.ConeGeometry(0.62, 2, 5, 1, true), new THREE.Matrix4().setPosition(px, t.ground(px, pz) + 1.05, pz), 0x3f6b33);
    }
    const flowers = [0xd9483f, 0xf2c53d, 0xe88bb0, 0xf4f1e6, 0x8b6bc0][k % 5];
    if (w > 7 && d > 7) {
      t.drape([plan(u - w * 0.28, v), plan(u, v - d * 0.28), plan(u + w * 0.28, v), plan(u, v + d * 0.28)], 0.13, flowers);
      t.bush(x, g + 0.5, z, 0.8, 0.9, 0.8, C.leaf2, 0);
    }
    return true;
  };
  let k = 0;
  for (let v = 13; v < 112; v += 14.5) for (let u = -46; u <= 46; u += 15.2) {
    if (Math.abs(u) > 38 && v < 42 || v > 100) continue;
    if (!parterre(u, v, 11.6, 11, k)) for (const [du, dv] of [[-3, -3], [3, -3], [3, 3], [-3, 3]] as const) parterre(u + du, v + dv, 5.2, 5, k);
    k++;
  }
  yield;

  // ---- bassin : margelle, eau, vasque centrale (le jet est animé par `dangers.ts`)
  const [bx, bz] = BASIN.at;
  const by = t.ground(bx, bz);
  const ring = (r: number): P2[] => Array.from({ length: 20 }, (_, i) => [bx + r * Math.cos((i * Math.PI) / 10), bz + r * Math.sin((i * Math.PI) / 10)] as const);
  m.keep(() => {
    const V = (p: P2, h: number): THREE.Vector3 => new THREE.Vector3(p[0], by + h, p[1]);
    const [a, b] = [ring(BASIN.r), ring(BASIN.r - 0.7)];
    for (let i = 0; i < 20; i++) {
      const j = (i + 1) % 20;
      const out = new THREE.Vector3(a[i][0] + a[j][0] - 2 * bx, 0, a[i][1] + a[j][1] - 2 * bz);
      m.poly([V(a[i], -0.5), V(a[j], -0.5), V(a[j], 0.6), V(a[i], 0.6)], 0xd8cdb6, out, 'rough');
      m.poly([V(a[i], 0.6), V(a[j], 0.6), V(b[j], 0.6), V(b[i], 0.6)], 0xefe6d2, UP);
      m.poly([V(b[i], 0.6), V(b[j], 0.6), V(b[j], 0.3), V(b[i], 0.3)], 0xc2b79f, out.negate());
    }
    m.poly(b.map((p) => V(p, 0.34)), 0x5fb4cf, UP);
    m.add(new THREE.CylinderGeometry(0.35, 0.6, 1.5, 8), new THREE.Matrix4().setPosition(bx, by + 0.9, bz), 0xe3d8c0);
    m.add(new THREE.CylinderGeometry(1.5, 0.5, 0.5, 10), new THREE.Matrix4().setPosition(bx, by + 1.8, bz), 0xefe6d2);
  });
  // bancs et ifs autour du bassin
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.283 + 0.4;
    const [x, z] = [bx + 9.3 * Math.cos(a), bz + 9.3 * Math.sin(a)];
    if (t.toTrack(x, z) < 9) continue;
    if (i % 2) m.add(new THREE.ConeGeometry(0.8, 2.6, 7), new THREE.Matrix4().setPosition(x, t.ground(x, z) + 1.3, z), 0x3f6b33);
    else {
      t.box(x, t.ground(x, z) + 0.45, z, 0.5, 0.1, 1.9, -a, 0xe9e0cb);
      t.box(x, t.ground(x, z) + 0.2, z, 0.4, 0.4, 1.2, -a, 0xcfc4aa);
    }
  }

  // ---- lisière nord, entre le bois et le terrain : houppiers serrés, comme sur la vue aérienne
  for (let i = 0, n = 0; i < 90 && n < 46; i++) {
    const [a, b] = [Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1, Math.abs(Math.sin(i * 78.233) * 12543.1) % 1];
    const [x, z] = plan(-82 - a * 72, 20 - b * 190);
    const r = 3 + ((i * 7) % 5) * 0.45;
    if (t.toTrack(x, z) < 15 || !t.free(x, z, r * 0.6) || t.horsBois(x, z) < r + 0.3) continue;
    t.bush(x, t.ground(x, z) + r * 1.05, z, r, r * 1.25, r, [0x3f6a35, 0x4f7c3c, 0x5b8a3c, 0x38603a][i % 4], 0);
    n++;
  }
  yield;

  // ---- parking rose en boucle : places, îlots d'herbe plantés d'arbustes
  t.drape([plan(64, 108), plan(-50, 108), plan(-42, 152), plan(20, 168), plan(62, 150)], 0.045, 0xc99a8c);
  for (const [u, v, r] of [[44, 143, 5], [18, 149, 6], [-10, 146, 5.5], [-32, 139, 4]] as const) {
    const g = plan(u, v);
    const ring = (k: number): P2[] => Array.from({ length: 10 }, (_, i) => plan(u + r * 1.7 * k * Math.cos(i * 0.6283), v + r * 0.62 * k * Math.sin(i * 0.6283)));
    t.drape(ring(1), 0.1, 0xd8d2c6);
    t.drape(ring(0.93), 0.14, 0x7fa64a);
    for (let i = -2; i <= 2; i++) {
      const [x, z] = plan(u + i * r * 0.55, v);
      t.bush(x, t.ground(x, z) + 0.7, z, 1.1, 0.9, 1, i % 2 ? 0x55783a : 0x8a5a3a);
    }
    t.bare.push({ x: g[0], z: g[1], yaw: u, s: 0.55 });
  }
  for (const [v, a] of [[129, 48], [137, 44], [155, 30]] as const) for (let u = -a + (v > 150 ? 12 : 0), k = 0; u < a; u += 3, k++) {
    const [x, z] = plan(u, v);
    if (t.toTrack(x, z) < 10 || STREETS.some((s) => toPath(x, z, s.pts) < s.half + 2)) continue;
    t.drape([plan(u - 1.5, v - 2.5), plan(u - 1.38, v - 2.5), plan(u - 1.38, v + 2.5), plan(u - 1.5, v + 2.5)], 0.1, 0xf0e6de);
    if ((k * 7 + v) % 11 < 5) t.cars.push({ x, z, yaw: -A, color: CARS[(k * 3 + v) % CARS.length] });
  }
  // deux grands cèdres bleus et rangs d'arbres en boule
  for (const [u, v] of [[-30, 74], [37, 66]] as const) {
    const [x, z] = plan(u, v);
    t.cedars.push({ x, z, s: 1.55, yaw: u, color: 0xcfe2e6 });
  }
  for (let u = -50; u <= 54; u += 8) {
    const [x, z] = plan(u, 106);
    if (t.toTrack(x, z) < 9.5) continue;
    m.tube(new THREE.Vector3(x, t.ground(x, z) - 0.2, z), new THREE.Vector3(x, t.ground(x, z) + 2, z), 0.16, 0x6a5648, 5);
    t.bush(x, t.ground(x, z) + 3.1, z, 1.5, 1.4, 1.5, 0x5b8a3c, 0);
  }
  // marronniers en double rang devant le bâtiment, le long de l'allée
  for (const v of [26, 34]) for (let u = -34; u <= 34; u += 8.5) {
    const [x, z] = plan(u, v);
    if (Math.abs(u) < 10 || t.toTrack(x, z) < 11 || Math.hypot(x - BASIN.at[0], z - BASIN.at[1]) < 14 || !t.free(x, z, 2.4) || STREETS.some((s) => toPath(x, z, s.pts) < s.half + 1.6)) continue;
    t.trees.push({ x, z, s: 1.35, sy: 1.5, yaw: u, color: 0xc4dca8 });
  }
}

export const CARS = [0xe8e8e6, 0x8f979e, 0x2f343a, 0x9e2b2b, 0x2f4f7d, 0xc9c2b2, 0x5d6b58, 0xd8d9da, 0x3f4650, 0xb5742f];
