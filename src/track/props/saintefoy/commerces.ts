/**
 * Sainte-Foy-lès-Lyon : la grande rue et le supermarché. Étals du primeur sous la bâche, immeuble crème en chantier et sa
 * grue, parking à îlots, grand magasin aux murs blancs (enseigne inventée), quai de livraison mauve, cabanon de la ruelle.
 */
import * as THREE from 'three';
import type { Steps } from '../../../core/steps';
import { Face, UP } from '../caventou/kit';
import { CARS } from './domaine';
import { real, type P2 } from './layout';
import { separateurs } from './carrefours';
import { corners, inside, toPath, type Bourg } from './bourg';
import { C, fenetre, toit } from './maisons';
import { lieu } from './facades';
import { marque, murLibre, pan } from './rues';
import { STREETS, type Box } from './plan';

/** Lettres en bâtons : traits (x0, y0, x1, y1) dans une case de 3 × 5. */
const GLYPHS: Record<string, readonly (readonly [number, number, number, number])[]> = {
  L: [[0, 0, 1, 5], [0, 0, 3, 1]],
  E: [[0, 0, 1, 5], [0, 0, 3, 1], [0, 2, 2.5, 3], [0, 4, 3, 5]],
  M: [[0, 0, 0.8, 5], [3.2, 0, 4, 5], [0.8, 3.4, 1.6, 5], [2.4, 3.4, 3.2, 5], [1.6, 2.4, 2.4, 4.2]],
  A: [[0, 0, 1, 5], [2.2, 0, 3.2, 5], [0, 4, 3.2, 5], [0, 1.8, 3.2, 2.7]],
  R: [[0, 0, 1, 5], [0, 4, 3, 5], [2, 2.4, 3, 5], [0, 2, 3, 2.8], [1.8, 0, 2.8, 2.2]],
  C: [[0, 0, 1, 5], [0, 0, 3, 1], [0, 4, 3, 5]],
  H: [[0, 0, 1, 5], [2.2, 0, 3.2, 5], [0, 2, 3.2, 3]],
  É: [[0, 0, 1, 5], [0, 0, 3, 1], [0, 2, 2.5, 3], [0, 4, 3, 5], [1.2, 5.5, 2.6, 6.4]],
};
function enseigne(f: Face, text: string, mid: number, y: number, k: number, color: number): void {
  // sens de lecture : vers la droite de qui regarde la façade
  const dir = f.t.x * f.n.z - f.t.z * f.n.x > 0 ? 1 : -1;
  const width = (ch: string): number => (ch === ' ' ? 2 : ch === 'M' ? 5 : 4.2) * k;
  let x = -[...text].reduce((w, ch) => w + width(ch), 0) / 2;
  for (const ch of text) {
    for (const [a, b, c, d] of GLYPHS[ch] ?? []) f.rect(mid + dir * (x + a * k), mid + dir * (x + c * k), y + b * k, y + d * k, 0.16, color);
    x += width(ch);
  }
}

const STORE: Box = [98.3, -160.3, 88.7, 30.9, -2.294];
export const PARKING: readonly P2[] = [real(-45, 262), real(-20, 296), real(80, 190), real(45, 158), real(5, 190)];

function magasin(t: Bourg): void {
  const q = corners(STORE);
  t.claim(q);
  const y = Math.min(...q.map(([x, z]) => t.ground(x, z))) - 0.2;
  const H = 6.4;
  const mid: P2 = [STORE[0], STORE[1]];
  const sides = q.map((p, i) => {
    const r = q[(i + 1) % 4];
    const f = t.face(p, r, [p[0] + r[0] - mid[0], p[1] + r[1] - mid[1]], y);
    return { f, w: Math.hypot(r[0] - p[0], r[1] - p[1]) };
  });
  t.mass.keep(() => {
    for (const { f, w } of sides) {
      const alley = f.n.x < -0.5 && f.n.z > 0.3; // vers la ruelle
      const park = f.n.x < 0 && f.n.z < -0.3; // vers le parking
      const dock = w < 40 && !park;
      const low = dock ? 0x8d7488 : 0xe9e9e6;
      f.rect(0, w, 0, 3.7, 0, low, 'rough');
      // bardage en surplomb, nervuré
      const clad = dock ? 0x775f74 : park ? 0x4f555c : 0xe3e5e3;
      f.block(0, w, 3.7, H, 0, 0.35, clad);
      if (alley || dock || park) for (let u = 0.3; u < w - 0.2; u += alley ? 0.95 : 0.8) f.rect(u, u + 0.28, 3.75, H, 0.37, new THREE.Color(clad).multiplyScalar(0.88).getHex());
      f.block(0, w, H, H + 0.25, -0.2, 0.42, 0x6f7a78);
      if (alley) {
        for (let u = 4; u < w; u += 9.5) {
          // descente bordeaux, bande de pavés de verre, double porte, hublot
          f.block(u, u + 0.18, 0, 3.7, 0, 0.16, 0x7a2230);
          f.rect(u + 3.9, u + 7.9, 2.95, 3.6, 0.03, 0xcfd2cd);
          for (let v = 0; v < 10; v++) for (const g of [0, 1]) f.rect(u + 3.96 + v * 0.395, u + 4.3 + v * 0.395, 3 + g * 0.3, 3.26 + g * 0.3, 0.045, (v + g) % 3 ? 0x8d958f : 0xa99a78);
          f.rect(u + 4.5, u + 6.5, 0.1, 2.35, 0.03, 0xb9bcb8);
          for (const g of [0, 1]) f.rect(u + 4.56 + g * 0.97, u + 5.47 + g * 0.97, 0.12, 2.3, 0.045, 0xeeeeea);
          f.shape(Array.from({ length: 8 }, (_, i) => [u + 5.3 + 0.16 * Math.cos(i * 0.785), 2.65 + 0.16 * Math.sin(i * 0.785)] as const), 0.05, 0x6a7074);
        }
        f.rect(0, w, 0, 0.35, 0.03, 0xb7b9b4);
      }
      if (park) {
        f.rect(3, w - 3, 0.15, 3.1, 0.06, 0x39464f);
        for (let u = 3.3; u < w - 4; u += 2.35) f.rect(u, u + 2.1, 0.3, 2.9, 0.08, 0x86a4b2);
        f.block(2, w - 2, 3.25, 3.55, 0, 2.6, 0xd9483f, 'none', true);
        for (const u of [2.4, w / 2, w - 2.6]) t.mass.tube(f.p(u, 0, 2.4), f.p(u, 3.3, 2.4), 0.09, 0x8f979e, 5);
        f.block(w / 2 - 9, w / 2 + 9, H - 2.2, H + 0.9, 0.3, 0.5, 0x2f7d4f, 'none', true);
        enseigne(f.at(0, 0.38), 'LE MARCHÉ', w / 2, H - 1.75, 0.4, 0xffffff);
      }
      if (dock) {
        // quai : portes sectionnelles, butoirs, garde-corps
        for (const u of [4, 11, 18]) {
          f.rect(u, u + 3.4, 1.1, 3.5, 0.05, 0xd5d2d6);
          for (let v = 1; v < 5; v++) f.rect(u, u + 3.4, 1.1 + v * 0.48, 1.13 + v * 0.48, 0.07, 0x9b93a0);
          for (const b of [0.2, 2.9]) f.block(u + b, u + b + 0.3, 0.6, 1.05, 0, 0.3, 0x23262b);
        }
        f.block(2.5, 23, 0, 1.05, 0, 1.6, 0xb5b0b3, 'rough', true);
        for (let u = 2.6; u < 23; u += 2) t.mass.tube(f.p(u, 1.05, 1.55), f.p(u, 1.95, 1.55), 0.04, 0x9aa1a8, 4);
        t.mass.tube(f.p(2.6, 1.95, 1.55), f.p(22.6, 1.95, 1.55), 0.04, 0x9aa1a8, 4);
      }
    }
    const roof = q.map(([x, z]) => new THREE.Vector3(x, y + H + 0.1, z));
    t.mass.poly(roof, 0x8b9190, UP, 'rough');
    for (let k = 0; k < 6; k++) t.box(STORE[0] + (k - 2.5) * 9, y + H + 0.6, STORE[1] + (k - 2.5) * 10.2, 2, 0.9, 1.5, 0.8, 0xc9ced0);
  });
}

/** Immeuble crème à volets orange, derrière la palissade, et grue jaune. */
function chantier(t: Bourg): void {
  const s0 = t.sr(-84, 250.5) + 17;
  const w = 27;
  const [a, b] = [t.at(s0, 9.3), t.at(s0 + w, 9.3)];
  const y = Math.min(t.ground(...a), t.ground(...b)) - 0.2;
  const f = t.face(a, b, t.at(s0 + w / 2, 0), y);
  const d = 12.5;
  const H = 12.2;
  t.claim([f.p(0, 0), f.p(w, 0), f.p(w, 0, -d), f.p(0, 0, -d)].map((p) => [p.x, p.z] as const));
  t.mass.keep(() => {
    for (const [s, l] of [[f, w], [f.side(w, 1), d], [f.side(0, -1), d], [new Face(t.mass, f.p(w, 0, -d), f.t.clone().negate(), f.n.clone().negate()), w]] as const) {
      s.rect(0, l, 0, H, 0, 0xece4cf, 'rough');
      s.rect(0, l, 0, 2.9, 0.04, 0xbcb9b0, 'rough');
      for (let k = 1; k < 4; k++) s.rect(0, l, k * 3.05 - 0.1, k * 3.05 + 0.1, 0.06, 0xfaf0d6);
      const n = Math.floor(l / 4.3);
      for (let k = 0; k < 4; k++) for (let j = 0; j < n; j++) {
        const u = (l * (j + 0.5)) / n;
        if (k === 0) {
          // rez-de-chaussée : baies hautes à cadre clair, un passage
          s.rect(u - 0.95, u + 0.95, 0.15, 2.65, 0.05, 0xf3efe4);
          s.rect(u - 0.8, u + 0.8, 0.2, 2.5, 0.07, j === 2 ? 0x3f3a34 : C.glass);
        }
        else if ((j + k) % 3 === 0) {
          s.rect(u - 1.5, u + 1.5, k * 3.05 + 0.1, k * 3.05 + 2.6, 0.03, 0x6a5b47);
          s.block(u - 1.6, u + 1.6, k * 3.05, k * 3.05 + 1.05, 0, 0.16, 0xf7ead0);
        } else fenetre(s, u - 0.6, k * 3.05 + 0.5, 1.2, 1.9, 0xd9742f);
      }
    }
    toit(f, w, d, H, 'flat', 0xe7d8b8);
    // grue : fût et flèche en treillis, contrepoids, câble
    const [gx, gz] = t.at(s0 + 7, 28.5);
    const g = t.ground(gx, gz);
    const yellow = 0xf2b52b;
    const V = (x: number, h: number, z: number): THREE.Vector3 => new THREE.Vector3(gx + x, g + h, gz + z);
    for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]] as const) t.mass.tube(V(x, 0, z), V(x, 27, z), 0.1, yellow, 4);
    for (let h = 0; h < 27; h += 2.7) for (const [p, r] of [[V(-0.7, h, -0.7), V(0.7, h + 2.7, -0.7)], [V(0.7, h, 0.7), V(-0.7, h + 2.7, 0.7)], [V(-0.7, h, 0.7), V(-0.7, h + 2.7, -0.7)], [V(0.7, h, -0.7), V(0.7, h + 2.7, 0.7)]] as const) t.mass.tube(p, r, 0.06, yellow, 3);
    for (const z of [-0.5, 0.5]) t.mass.tube(V(-9, 27.4, z), V(24, 27.4, z), 0.09, yellow, 4);
    t.mass.tube(V(-9, 28.8, 0), V(22, 28.6, 0), 0.08, yellow, 4);
    for (let u = -8; u < 23; u += 1.9) for (const z of [-0.5, 0.5]) t.mass.tube(V(u, 27.4, z), V(u + 0.95, 28.7, 0), 0.05, yellow, 3);
    t.box(gx - 8, g + 26.4, gz, 2.4, 1.8, 1.4, 0, 0x8b8e92);
    t.box(gx + 1.2, g + 26.3, gz + 1, 1.2, 1.7, 1.2, 0, 0xf4f1e8);
    t.mass.tube(V(15, 27.3, 0), V(15, 15, 0), 0.04, 0x2a2b2e, 3);
    t.box(gx + 15, g + 14.4, gz, 1.8, 1, 1.2, 0.4, 0xb9744f);
  });
  // sol de chantier, matériaux
  const site = ([[-3, 22], [w + 6, 22], [w + 6, 36], [-3, 36]] as const).map(([u, l]) => t.at(s0 + u, l));
  t.drape(site, 0.07, 0xc2a878);
  for (const [u, l, c, h] of [[14, 27, 0xc79c5f, 1.5], [20, 30, 0xb5765a, 1.1], [24, 26, 0xd8d4c8, 1.3], [1, 26, 0x9a9da0, 0.9]] as const) {
    const [x, z] = t.at(s0 + u, l);
    if (toPath(x, z, t.lane) < 7) continue;
    if (h > 1.4) t.mass.add(new THREE.ConeGeometry(2, h, 8), new THREE.Matrix4().setPosition(x, t.ground(x, z) + h / 2, z), c);
    else t.box(x, t.ground(x, z) + h / 2, z, 2.2, h, 1.4, u, c);
  }
}

/** Étals du primeur : bâche sombre, cageots en pente, tas de fruits. */
function etals(t: Bourg): void {
  const s0 = lieu(911.5);
  const fruit = [0xe8742c, 0xd9382f, 0xf2c53d, 0x7fae3f, 0xc9d24a, 0x8b3f6b];
  let k = 0;
  for (let s = s0; s < lieu(939.5) - 3; s += 3.1) {
    const [a, b] = [t.at(s, -7.5), t.at(s + 2.9, -7.5)];
    const mid: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (STREETS.some((m) => toPath(mid[0], mid[1], m.pts) < m.half + 2.4)) continue;
    const back = t.at(s + 1.5, -9.2);
    if (t.built.some((o) => inside(mid[0], mid[1], o.poly))) continue;
    const f = t.face(a, b, t.at(s + 1.5, 0), Math.min(t.y(s), t.y(s + 2.9)));
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    f.block(0, l, 0, 0.55, -1.1, -0.05, 0x7a5a3c, 'none', true);
    for (let j = 0; j < 3; j++) {
      const [u0, u1] = [(l * j) / 3 + 0.05, (l * (j + 1)) / 3 - 0.05];
      const c = fruit[(k + j * 2) % 6];
      f.mass.poly([f.p(u0, 0.62, -0.05), f.p(u1, 0.62, -0.05), f.p(u1, 1.05, -1.1), f.p(u0, 1.05, -1.1)], 0xb98a5a, UP);
      for (let i = 0; i < 3; i++) f.mass.add(new THREE.OctahedronGeometry(0.24, 0), new THREE.Matrix4().makeRotationY(i).setPosition(f.p(u0 + 0.2 + i * 0.25, 0.82 + (i % 2) * 0.2, -0.3 - (i % 2) * 0.45)), c);
    }
    // bâche sur deux mâts
    f.mass.poly([f.p(-0.1, 2.35, 0.1), f.p(l + 0.1, 2.35, 0.1), f.p(l + 0.1, 3, -1.9), f.p(-0.1, 3, -1.9)], s > lieu(927) ? (k % 2 ? 0xa9c6d2 : 0xe6ecec) : 0x454b52, UP);
    f.mass.poly([f.p(-0.1, 2.34, 0.1), f.p(l + 0.1, 2.34, 0.1), f.p(l + 0.1, 2.99, -1.9), f.p(-0.1, 2.99, -1.9)], 0x33383e, new THREE.Vector3(0, -1, 0));
    f.rect(-0.1, l + 0.1, 2.08, 2.36, 0.1, s > lieu(927) ? 0x8fb2c0 : 0x383e45);
    f.mass.tube(f.p(0, 0, 0), f.p(0, 2.35, 0), 0.05, 0x8f979e, 4);
    if (k % 3 === 2 && !t.built.some((o) => inside(back[0], back[1], o.poly))) t.people.push({ x: back[0], z: back[1], yaw: t.yaw(s) + 1.57 });
    k++;
  }
}

function* parking(t: Bourg): Steps<void> {
  const [A, B, D, E, G] = PARKING;
  t.drape([A, B, G], 0.06, 0x77787b);
  t.drape([B, D, E, G], 0.06, 0x77787b);
  yield;
  // places peintes le long de la voie, et seconde rangée
  const s0 = t.sr(-37, 280) + 22;
  const s1 = t.sr(50, 155) - 6;
  const ok = (x: number, z: number): boolean => inside(x, z, PARKING) && toPath(x, z, t.lane) > 6.6 && !t.built.some((o) => inside(x, z, o.poly));
  const row = (lat: number, side: 1 | -1, fill: number): void => {
    for (let s = s0; s < s1; s += 2.9) {
      const [c, n, f] = [t.at(s + 1.45, side * (lat + 2.5)), t.at(s, side * lat), t.at(s, side * (lat + 5))];
      if (![c, n, f].every(([x, z]) => ok(x, z) && t.toTrack(x, z) > lat - 0.4)) continue;
      const g = [t.at(s + 0.18, side * (lat + 5)), t.at(s + 0.18, side * lat)];
      t.drape([n, f, g[0], g[1]], 0.1, 0xf0efe9);
      const close = Math.hypot(...([0, 1] as const).map((i) => t.at(s + 2.9, side * (lat + 2.5))[i] - t.at(s, side * (lat + 2.5))[i])) < 2.2;
      if (close || t.cars.some((q) => Math.hypot(q.x - c[0], q.z - c[1]) < 2.7)) continue;
      if (t.rand() < fill) t.cars.push({ x: c[0], z: c[1], yaw: t.yaw(s) + side * Math.PI * 0.5, color: CARS[Math.floor(t.rand() * CARS.length)] });
    }
  };
  for (const side of [-1, 1] as const) {
    row(8.2, side, 0.6);
    row(20, side, 0.5);
    row(25.4, side, 0.4);
  }
  yield;
  // îlots d'herbe, arbres taillés ; chariots rangés
  for (const [e, n, r] of [[-2, 219, 4.2], [-9, 228, 3.4], [36, 212, 4.4], [44, 200, 3.6], [22, 234, 3.4], [-12, 268, 3.2]] as const) {
    const [x, z] = real(e, n);
    if (t.toTrack(x, z) < WALL + r || toPath(x, z, t.lane) < 5.6 + r || !inside(x, z, PARKING)) continue;
    for (let i = t.cars.length - 1; i >= 0; i--) if (Math.hypot(t.cars[i].x - x, t.cars[i].z - z) < r + 2.2) t.cars.splice(i, 1);
    const oval = (k: number): P2[] => Array.from({ length: 12 }, (_, i) => [x + k * r * Math.cos(i * 0.5236), z + k * r * 0.72 * Math.sin(i * 0.5236)] as const);
    t.drape(oval(1.12), 0.12, 0xdedbd0);
    t.drape(oval(1), 0.16, 0x86a851);
    t.bare.push({ x, z, s: 0.62, y: t.ground(x, z), yaw: e });
  }
  // limites : long muret à l'est, haie et mur gris au sud
  murLibre(t, [real(-16, 297), real(82, 191)], 'gris', real(20, 220));
  murLibre(t, [real(45, 158), real(5, 190), real(-12, 210)], 'haie', real(20, 225));
  const shelter = real(52, 197);
  if (t.free(shelter[0], shelter[1], 2)) {
    const y = t.ground(...shelter);
    t.box(shelter[0], y + 2.3, shelter[1], 7, 0.16, 2.6, 0.75, 0x22345a);
    for (const u of [-3.3, -1.1, 1.1, 3.3]) t.box(shelter[0] + u * 0.73, y + 1.15, shelter[1] - u * 0.68, 0.12, 2.3, 2.4, 0.75, 0x2b4273);
    for (const h of [0.5, 1.05]) t.box(shelter[0], y + h, shelter[1], 6.6, 0.07, 2.3, 0.75, 0x9fb0c4);
    // places bleues, silhouette blanche simplifiée
    for (const k of [0, 1]) {
      const [x, z] = [shelter[0] - 3.4 - k * 3, shelter[1] - 6.4 + k * 2.8];
      const P = (a: number, b: number): P2 => [x + a * 0.73 + b * 0.68, z - a * 0.68 + b * 0.73];
      t.drape([P(-1.7, -2.6), P(1.7, -2.6), P(1.7, 2.6), P(-1.7, 2.6)], 0.1, 0xf0efe9);
      t.drape([P(-1.55, -2.45), P(1.55, -2.45), P(1.55, 2.45), P(-1.55, 2.45)], 0.12, 0x3f86c4);
      t.drape([P(-0.12, -1), P(0.12, -1), P(0.12, 1), P(-0.12, 1)], 0.14, 0xf0efe9);
      t.drape([P(-0.6, 0.1), P(0.6, 0.1), P(0.6, 0.34), P(-0.6, 0.34)], 0.14, 0xf0efe9);
    }
  }
}
const WALL = 7.2;

/** Ruelle : cabanon de bois, rambarde rouge, herbes folles derrière le mur gris. */
function ruelle(t: Bourg): void {
  const s = t.sr(50, 155);
  const [x, z] = t.at(s + 42, 9.9);
  const y = t.ground(x, z);
  if (!t.built.some((o) => inside(x, z, o.poly))) {
    const f = t.face(t.at(s + 40, 8.6), t.at(s + 44.2, 8.6), t.at(s + 42, 0), y - 0.1);
    for (const [q, l] of [[f, 4.2], [f.side(4.2, 1), 3], [f.side(0, -1), 3]] as const) {
      q.rect(0, l, 0, 2.5, 0, 0x9a6b42);
      for (let v = 0.3; v < 2.5; v += 0.3) q.rect(0, l, v, v + 0.04, 0.02, 0x74502f);
    }
    toit(f, 4.2, 3, 2.5, 'hip', 0x5f6b52, 0.3);
  }
  for (const [a, b] of [[2, 9], [60, 68]] as const) {
    const V = (k: number, h: number): THREE.Vector3 => t.atY(s + k, 6.95, h);
    for (const h of [0.55, 1]) t.mass.tube(V(a, h), V(b, h), 0.045, 0xb5372f, 4);
    for (let k = a; k <= b; k += 2.3) t.mass.tube(V(k, 0), V(k, 1), 0.045, 0xb5372f, 4);
  }
  marque(t, s + 6, s + 9, -0.25, 0.25, 0xf0efe9);
}

export function* buildCommerces(t: Bourg): Steps<void> {
  magasin(t);
  chantier(t);
  yield;
  t.mass.keep(() => etals(t));
  yield* parking(t);
  ruelle(t);
  // raccourci : sol de gravats tassés, palissade d'un côté, mur gris de l'autre
  const lane = t.lane;
  t.band(lane, -4.9, 4.9, 0.07, 0xb5a27c);
  t.band(lane, -2.2, -1.5, 0.1, 0x9a8862);
  t.band(lane, 1.5, 2.2, 0.1, 0x9a8862);
  for (const side of [-1, 1]) {
    let k = 0;
    for (let i = 2; i + 1 < lane.length; i++) {
      const [a, b] = [lane[i], lane[i + 1]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n: P2 = [(-(b[1] - a[1]) / l) * side * 4.75, ((b[0] - a[0]) / l) * side * 4.75];
      const [p, q]: P2[] = [[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]]];
      if (Math.min(t.toTrack(...p), t.toTrack(...q)) < 7.3) continue;
      const f = t.face(p, q, a, Math.min(t.laneY(i), t.laneY(i + 1)) - 0.1);
      const open = inside(p[0], p[1], PARKING);
      // la vraie rue quitte le passage ici : séparateurs, elle continue derrière
      const mid: P2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      if (side > 0 && STREETS.some((m) => m.ouvre === 'rue' && toPath(mid[0], mid[1], m.pts) < m.half + 2)) {
        separateurs(t, p, q, a, Math.min(t.laneY(i), t.laneY(i + 1)), k++);
        continue;
      }
      pan(f, Math.hypot(q[0] - p[0], q[1] - p[1]), open ? 'butee' : side < 0 ? 'palissade' : 'gris', k++, 2);
    }
  }

}
