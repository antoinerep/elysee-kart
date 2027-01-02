/**
 * Sainte-Foy-lès-Lyon : terrain de sport traversé en diagonale (gazon, lignes, buts, mâts, pare-ballons, clôture vert pomme
 * ouverte pour la course), puis allée de l'école (école blanche basse, places de stationnement, bacs plantés, arceaux).
 * Relevé sur place ; ni nom, ni logo. Repère du domaine : `plan(u, v)`.
 */
import * as THREE from 'three';
import type { Steps } from '../../../core/steps';
import { Face, UP } from '../caventou/kit';
import type { Bourg } from './bourg';
import { plan, sAt, STADE, turn, WALL_HALF_WIDTH, type P2 } from './layout';
import { lieu } from './facades';
import { C, toit } from './maisons';
import { CARS } from './domaine';

const GAZON = 0x46a548;
const BLANC = 0xf4f5f0;
const POMME = 0x7cc142;
const SAPIN = 0x1f4a38;
const { u0, u1, v0, v1 } = STADE;
const UM = (u0 + u1) / 2;
const VM = (v0 + v1) / 2;

/** Trait peint, sur la piste comme sur le gazon voisin. */
function trait(t: Bourg, a: P2, b: P2, w = 0.16): void {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(1, Math.round(l / 1.6));
  const [nx, nz] = [(-(b[1] - a[1]) / l) * w * 0.5, ((b[0] - a[0]) / l) * w * 0.5];
  const at = (i: number): P2 => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n];
  let open: P2 | null = null;
  const flush = (e: P2): void => {
    if (open) t.drape([[open[0] - nx, open[1] - nz], [e[0] - nx, e[1] - nz], [e[0] + nx, e[1] + nz], [open[0] + nx, open[1] + nz]], 0.13, BLANC, t.soil, 'none');
    open = null;
  };
  for (let i = 0; i < n; i++) {
    const [p, q] = [at(i), at(i + 1)];
    if (Math.min(t.toTrack(...p), t.toTrack(...q)) > WALL_HALF_WIDTH + 0.4) {
      open ??= p;
      continue;
    }
    flush(p);
    const y = (c: P2): number => t.y(t.s(c)) + 0.03;
    const V = (c: P2, k: number): THREE.Vector3 => new THREE.Vector3(c[0] + nx * k, y(c), c[1] + nz * k);
    t.paint.poly([V(p, -1), V(q, -1), V(q, 1), V(p, 1)], BLANC, UP, 'rough');
  }
  flush(b);
}

/** Clôture à barreaux le long d'un segment, interrompue par la piste. */
function grille(t: Bourg, a: P2, b: P2, toward: P2, h: number, color: number, base: number, gap = 0.4): void {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.round(l / 2.5);
  for (let i = 0; i < n; i++) {
    const at = (k: number): P2 => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
    const [p, q] = [at(i), at(i + 1)];
    if (Math.min(t.toTrack(...p), t.toTrack(...q)) < WALL_HALF_WIDTH + 0.9) continue;
    const f = t.face(p, q, toward, Math.min(t.ground(...p), t.ground(...q)) - 0.05);
    const e = l / n;
    const back = new Face(t.mass, f.p(0, 0, -0.04), f.t, f.n.clone().negate());
    f.block(0, e, 0, base, -0.3, 0, 0xc9c1ae, 'rough');
    f.block(0, 0.09, base, h, -0.12, -0.02, color);
    for (const s of [f, back]) {
      for (const y of [base + 0.1, h - 0.12]) s.rect(0, e, y, y + 0.06, -0.06, color);
      for (let u = gap; u < e; u += gap) s.rect(u, u + 0.09, base + 0.1, h, -0.06, color);
    }
  }
}

/** Filet pare-ballons : poteaux vert sapin et mailles espacées. */
function pareBallons(t: Bourg, a: P2, b: P2, h: number): void {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.round(l / 6);
  const at = (k: number): P2 => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
  for (let i = 0; i <= n; i++) {
    const p = at(i);
    if (t.toTrack(...p) < WALL_HALF_WIDTH + 1) continue;
    const y = t.ground(...p);
    t.mass.tube(new THREE.Vector3(p[0], y - 0.2, p[1]), new THREE.Vector3(p[0], y + h, p[1]), 0.08, SAPIN, 4);
    if (i === n || t.toTrack(...at(i + 1)) < WALL_HALF_WIDTH + 1) continue;
    const f = t.face(p, at(i + 1), plan(UM, VM), y);
    const back = new Face(t.mass, f.p(0, 0, -0.02), f.t, f.n.clone().negate());
    for (const s of [f, back]) {
      for (let q = 1; q <= h; q += 1.2) s.rect(0, l / n, q - 0.015, q + 0.015, 0, 0x2f6a50);
      for (let u = 1.5; u < l / n; u += 1.5) s.rect(u - 0.015, u + 0.015, 0.1, h, 0, 0x2f6a50);
    }
  }
}

/** But blanc et son filet ; `k` : côté du terrain vers lequel il s'ouvre (+1 : v croissants). */
function but(t: Bourg, v: number, k: 1 | -1): void {
  const [W, H, D] = [3.66, 2.44, 1.9];
  const V = (u: number, h: number, d: number): THREE.Vector3 => {
    const [x, z] = plan(UM + u, v - k * d);
    return new THREE.Vector3(x, t.ground(x, z) + h, z);
  };
  t.mass.keep(() => {
    for (const u of [-W, W]) {
      t.mass.tube(V(u, -0.1, 0), V(u, H, 0), 0.09, 0xffffff, 6);
      t.mass.tube(V(u, H, 0), V(u, 0, D), 0.045, 0xe3e6e4, 4);
      t.mass.tube(V(u, 0.05, 0), V(u, 0.05, D), 0.045, 0xe3e6e4, 4);
    }
    t.mass.tube(V(-W, H, 0), V(W, H, 0), 0.09, 0xffffff, 6);
    t.mass.tube(V(-W, 0.05, D), V(W, 0.05, D), 0.045, 0xe3e6e4, 4);
  });
  for (let u = -W + 0.5; u < W; u += 0.52) t.mass.tube(V(u, H, 0), V(u, 0, D), 0.014, 0xd5dbda, 3);
  for (const q of [0.25, 0.5, 0.75]) t.mass.tube(V(-W, H * (1 - q), D * q), V(W, H * (1 - q), D * q), 0.014, 0xd5dbda, 3);
}

/** Mât d'éclairage gris à rampe de projecteurs. */
function mat(t: Bourg, u: number, v: number): void {
  const [x, z] = plan(u, v);
  const y = t.ground(x, z);
  t.claim([[x - 0.5, z - 0.5], [x + 0.5, z - 0.5], [x + 0.5, z + 0.5], [x - 0.5, z + 0.5]]);
  t.mass.keep(() => {
    t.mass.tube(new THREE.Vector3(x, y - 0.3, z), new THREE.Vector3(x, y + 17, z), 0.24, 0xa9b0b5, 7, 0.13);
    const f = t.face(plan(u, v - 1.6), plan(u, v + 1.6), plan(UM, v), y);
    f.block(0, 3.2, 16.4, 16.6, -0.1, 0.1, 0x8b9298);
    for (const q of [0.1, 0.95, 1.8, 2.65]) {
      f.block(q, q + 0.5, 16.6, 17.2, -0.1, 0.2, 0x6f777d, 'none', true);
      f.rect(q + 0.05, q + 0.45, 16.65, 17.15, 0.21, 0xfff6d8);
    }
  });
}

/** Lampadaire gris à crosse de la rue droite. */
function crosse(t: Bourg, s: number, c: 1 | -1): void {
  const p = t.atY(s, c * 7, 0);
  const q = t.atY(s, c * 4.9, 0);
  t.mass.tube(p.clone().setY(p.y - 0.2), p.clone().setY(p.y + 7), 0.11, 0x7f878d, 5, 0.07);
  t.mass.tube(p.clone().setY(p.y + 7), q.clone().setY(p.y + 7.5), 0.055, 0x7f878d, 4);
  t.box(q.x, p.y + 7.46, q.z, 0.3, 0.13, 0.75, t.yaw(s) + Math.PI / 2, 0x5d656b);
}

/** Volume bas à grands panneaux blancs ; `f` : façade vue, `l` × `d`, hauteur `h`. */
function panneaux(t: Bourg, f: Face, l: number, d: number, h: number, fen: readonly (readonly [u0: number, u1: number, y0: number, y1: number, color: number])[]): void {
  const faces = [[f, l], [f.side(l, 1), d], [f.side(0, -1), d], [new Face(t.mass, f.p(l, 0, -d), f.t.clone().negate(), f.n.clone().negate()), l]] as const;
  t.mass.keep(() => {
    for (const [g, w] of faces) {
      g.rect(0, w, -1, h, 0, 0xf1f2f1, 'none');
      for (let u = 3.1; u < w - 0.5; u += 3.1) g.rect(u, u + 0.05, 0, h, 0.02, 0xb9bdbf);
      for (let y = 1.5; y < h - 0.4; y += 1.5) g.rect(0, w, y, y + 0.045, 0.02, 0xb9bdbf);
      g.rect(-0.05, w + 0.05, h - 0.12, h + 0.14, 0.06, 0xd9dcdc);
    }
    t.mass.poly([f.p(0, h, 0), f.p(l, h, 0), f.p(l, h, -d), f.p(0, h, -d)], 0xc9cdce, UP);
  });
  for (const [a, b, p, q, c] of fen) {
    f.rect(a, b, p, q, 0.04, c);
    if (c === C.glass) for (let u = a; u <= b + 0.01; u += Math.max(1, (b - a) / Math.round((b - a) / 1.4))) f.rect(u - 0.04, u + 0.04, p, q, 0.06, 0xe9ebea);
  }
  t.claim([f.p(0, 0, 0), f.p(l, 0, 0), f.p(l, 0, -d), f.p(0, 0, -d)].map((p) => [p.x, p.z] as const));
}

export function* buildStade(t: Bourg): Steps<void> {
  // ---- gazon, d'un seul vert vif jusqu'aux clôtures
  t.drape([plan(u0 - 4, v0 - 3.5), plan(u1 + 3, v0 - 3.5), plan(u1 + 3, v1 + 3), plan(u0 - 4, v1 + 3)], 0.07, GAZON);
  const P = (u: number, v: number): P2 => plan(u, v);
  const [a0, a1, b0, b1] = [u0 + 2, u1 - 2, v0 + 2.5, v1 - 2.5];
  for (const [p, q] of [[P(a0, b0), P(a1, b0)], [P(a0, b1), P(a1, b1)], [P(a0, b0), P(a0, b1)], [P(a1, b0), P(a1, b1)], [P(a0, VM), P(a1, VM)]] as const) trait(t, p, q);
  for (const [v, k] of [[b0, 1], [b1, -1]] as const)
    for (const [w, d] of [[20.15, 16.5], [9.16, 5.5]] as const) {
      trait(t, P(UM - w, v), P(UM - w, v + k * d));
      trait(t, P(UM + w, v), P(UM + w, v + k * d));
      trait(t, P(UM - w, v + k * d), P(UM + w, v + k * d));
    }
  for (let i = 0; i < 20; i++) {
    const c = (j: number): P2 => P(UM + 9.15 * Math.cos(j * 0.31416), VM + 9.15 * Math.sin(j * 0.31416));
    trait(t, c(i), c(i + 1));
  }
  yield;
  but(t, b1, -1);
  but(t, b0, 1);
  for (const [u, v] of [[u0 - 2.5, VM - 32], [u0 - 2.5, VM + 32], [u1 + 0.5, v0 - 1], [u1 + 1.6, VM + 32]] as const) mat(t, u, v);
  pareBallons(t, P(u0 - 3, v0 - 3), P(u1 + 1, v0 - 3), 6);
  pareBallons(t, P(u0 - 3, v1 + 3), P(u1 + 1, v1 + 3), 6);
  yield;
  // clôture vert pomme sur muret bas côté allée, grille blanche au fond, mur gris côté domaine
  grille(t, P(u1 + 3.4, v1 + 3), P(u1 + 3.4, v0 - 4), P(u1 + 40, VM), 1.95, POMME, 0.5);
  grille(t, P(u1 + 3.4, v0 - 4), P(u0 - 4, v0 - 4), P(UM, v0 - 40), 1.95, POMME, 0.5, 0.8);
  grille(t, P(u0 - 4.5, v0 - 4), P(u0 - 4.5, v1 + 3), P(UM, VM), 1.3, 0xdfe3e2, 0.3, 0.8);
  // vantaux du portail ouverts : un pilier vert de part et d'autre du passage
  const sort = t.s(P(u1 + 3.4, -195));
  for (const [s, c] of [[sort + 3.5, 1], [sort - 3.5, -1]] as const) {
    const g = t.face(t.at(s, c * 7.3), t.at(s + 2.6, c * 7.3), t.at(s, 0), t.y(s));
    t.mass.keep(() => {
      for (const u of [0, 2.5]) g.block(u, u + 0.14, 0, 2.5, -0.1, 0.06, POMME);
      for (let u = 0.25; u < 2.5; u += 0.2) g.rect(u, u + 0.06, 0.15, 2.3, 0, POMME);
      for (const y of [0.2, 1.2, 2.2]) g.rect(0, 2.6, y, y + 0.09, 0.01, POMME);
    });
  }
  // mur de pierre du domaine, ouvert là où la course saute ; joues de la brèche
  const mur: readonly P2[] = [P(u0 - 6, v1 + 4.6), P(u1 + 4, v1 + 4.6)];
  const long = Math.hypot(mur[1][0] - mur[0][0], mur[1][1] - mur[0][1]);
  for (let u = 0; u < long - 0.1; u += 2.5) {
    const at = (q: number): P2 => [mur[0][0] + ((mur[1][0] - mur[0][0]) * q) / long, mur[0][1] + ((mur[1][1] - mur[0][1]) * q) / long];
    const [p, q] = [at(u), at(Math.min(long, u + 2.5))];
    if (Math.min(t.toTrack(...p), t.toTrack(...q)) < WALL_HALF_WIDTH + 0.6) continue;
    const f = t.face(p, q, plan(UM, 0), Math.min(t.ground(...p), t.ground(...q)) - 0.1);
    f.block(0, 2.53, 0, 1.25, -0.4, 0, (u / 2.5) % 2 ? 0xa9a79f : 0xb3b0a6, 'rough', true);
    f.block(0, 2.53, 1.25, 1.36, -0.46, 0.06, 0xc6c3b8, 'none', true);
  }
  // bancs blancs et rangée d'arbres, sur le long côté nord
  for (const v of [VM - 14, VM - 7, VM + 7, VM + 14]) {
    const [x, z] = P(u0 - 1.4, v);
    const y = t.ground(x, z);
    t.box(x, y + 0.45, z, 0.5, 0.1, 3.4, -Math.atan2(1, 0) + 0.61, 0xf4f4f0);
    for (const q of [-1.3, 1.3]) {
      const [a, b] = P(u0 - 1.4, v + q);
      t.box(a, y + 0.2, b, 0.3, 0.42, 0.12, 0.61, 0xc9cdcd);
    }
  }
  for (let v = v0; v < v1 - 2; v += 9) {
    const [x, z] = P(u0 - 8.5, v);
    if (t.free(x, z, 1)) t.trees.push({ x, z, s: 1.05 + ((v * 7) % 5) * 0.05, sy: 1.35, yaw: v, color: 0xc4dca0 });
  }
  yield;
  yield* ecole(t);
}

/** Allée de l'école et pan d'école sur la rue droite. */
function* ecole(t: Bourg): Steps<void> {
  const P = (u: number, v: number): P2 => plan(u, v);
  const coin = sAt(turn('ecole'));
  // parvis clair, places de stationnement entre les bacs plantés
  t.drape([P(64, -224), P(77, -224), P(74.5, -281), P(64, -281)], 0.06, 0xb9b0a2);
  const long = coin - sAt(turn('touche'));
  const ALLEE = (k: number, lat: number): P2 => t.at(coin - long + k, -lat);
  for (let k = 22, i = 0; k < 62; k += 3.1, i++) {
    const [x, z] = ALLEE(k, 10);
    const bac = i % 4 === 3;
    const a = ALLEE(k - 1.5, 7.5);
    const b = ALLEE(k + 1.5, 7.5);
    const c = ALLEE(k + 1.5, 12.4);
    const d = ALLEE(k - 1.5, 12.4);
    if (!bac) {
      t.drape([a, b, c, d], 0.09, 0x7d7b78);
      t.drape([a, ALLEE(k - 1.38, 7.5), ALLEE(k - 1.38, 12.4), d], 0.12, BLANC);
      if (i % 3 !== 1) t.cars.push({ x, z, yaw: t.yaw(coin - 20) + Math.PI / 2, color: CARS[(i * 3) % CARS.length] });
      continue;
    }
    // bac de lierre, arbre nu entre ses tuteurs, graminées dorées
    t.drape([a, b, c, d], 0.16, 0x4f6f34);
    const y = t.ground(x, z);
    t.bare.push({ x, z, s: 0.6, yaw: k });
    for (const q of [-0.5, 0.5]) t.box(x + q, y + 1.1, z, 0.09, 2.2, 0.09, 0, 0xa98a5c);
    t.bush(...((p: P2): [number, number, number] => [p[0], y + 0.5, p[1]])(ALLEE(k, 8.5)), 1, 0.7, 1, 0x3f5f2c);
    for (let j = 0; j < 4; j++) {
      const [gx, gz] = ALLEE(k - 1 + j * 0.65, 11.7);
      t.mass.add(new THREE.ConeGeometry(0.42, 1.4, 6), new THREE.Matrix4().makeRotationX(Math.PI).setPosition(gx, y + 0.75, gz), j % 2 ? 0xd3ae62 : 0xc29a50);
    }
  }
  // arceaux à vélos gris
  for (let i = 0; i < 6; i++) {
    const p = (q: number): THREE.Vector3 => {
      const [x, z] = ALLEE(66 + i * 1.1, 9 + q);
      return new THREE.Vector3(x, t.ground(x, z) + 0.05, z);
    };
    const [a, b] = [p(0), p(1.1)];
    const up = new THREE.Vector3(0, 0.9, 0);
    for (const [q, r] of [[a, a.clone().add(up)], [b, b.clone().add(up)], [a.clone().add(up), b.clone().add(up)]] as const) t.mass.tube(q, r, 0.04, 0x565e64, 4);
  }
  // clôture blanche ajourée au fond du parvis
  grille(t, ALLEE(18, 13.2), ALLEE(64, 13.2), ALLEE(40, 0), 1.7, 0xf1f2ee, 0.65, 0.26);
  yield;

  // ---- école : long corps bas sur l'allée, pan haut sur la rue, toit orange derrière
  const bois = 0xb98a5a;
  const A = t.face(ALLEE(60, 17.5), ALLEE(24, 17.5), ALLEE(40, 0), t.ground(...ALLEE(40, 17.5)) + 0.05);
  const l = Math.hypot(ALLEE(60, 17.5)[0] - ALLEE(24, 17.5)[0], ALLEE(60, 17.5)[1] - ALLEE(24, 17.5)[1]);
  panneaux(t, A, l, 9, 4.1, [[2, 10, 0.9, 2.6, C.glass], [10.4, 12.6, 0.1, 2.7, bois], [14, 23, 1, 2.6, C.glass], [23.4, 25, 0.1, 2.7, bois], [27, l - 2, 1.2, 2.5, C.glass]]);
  const H = t.face(t.at(lieu(618), -12.5), t.at(lieu(640), -12.5), t.at(lieu(628), 0), t.y(lieu(628)));
  panneaux(t, H, 24.2, 9, 6.4, [[3, 10, 4.3, 5.2, C.glass], [2, 6.5, 0.9, 2.3, 0xdcd8c6], [8, 12, 0.9, 2.3, 0xdcd8c6], [14, 18, 0.9, 2.4, bois], [14.3, 17.7, 1.1, 2.2, C.glass], [15, 22, 4.3, 5.2, C.glass]]);
  const B = t.face(t.at(lieu(642.5), -10.4), t.at(lieu(657.5), -10.4), t.at(lieu(650), 0), t.y(lieu(650)));
  panneaux(t, B, 16.5, 11, 4.7, [[8.2, 9.6, 0.9, 3.4, 0xd9d5c2], [11.6, 13, 0.9, 3.4, 0xd9d5c2]]);
  for (const u of [8.2, 11.6]) for (let y = 1; y < 3.3; y += 0.25) B.rect(u, u + 1.4, y, y + 0.03, 0.05, 0xb4b09e);
  // préau à toit orange derrière
  const O = t.face(ALLEE(58, 31), ALLEE(28, 31), ALLEE(40, 0), t.ground(...ALLEE(42, 31)));
  const w = Math.hypot(ALLEE(58, 31)[0] - ALLEE(28, 31)[0], ALLEE(58, 31)[1] - ALLEE(28, 31)[1]);
  t.mass.keep(() => {
    for (const [g, q] of [[O, w], [O.side(w, 1), 9], [O.side(0, -1), 9]] as const) g.rect(0, q, -0.5, 6.2, 0, 0xeceae2, 'rough');
    for (let u = 2; u < w - 2; u += 3.6) O.rect(u, u + 1.9, 4, 5.5, 0.05, C.glass);
    toit(O, w, 9, 6.2, 'gable', C.tile2, 0.8, 0.3);
  });
  t.claim([O.p(0, 0, 0), O.p(w, 0, 0), O.p(w, 0, -9), O.p(0, 0, -9)].map((p) => [p.x, p.z] as const));
  yield;

  // ---- parvis entre l'école et l'atelier : totem gris muet, potelets
  {
    const s = lieu(668.5);
    const f = t.face(t.at(s, -8.3), t.at(s + 1.5, -8.3), t.at(s - 20, 0), t.y(s));
    t.mass.keep(() => {
      f.block(0, 1.5, 0, 4.6, -0.5, 0, 0xa7adb2, 'none', true);
      f.block(-0.35, 1.85, 4.6, 6, -0.7, 0.2, 0xc3c8cb, 'none', true);
      for (const y of [1.5, 3]) f.rect(0, 1.5, y, y + 0.06, 0.02, 0x7f868c);
      t.mass.tube(f.p(0.75, 6, -0.25), f.p(0.75, 7.1, -0.25), 0.06, 0x7f868c, 4);
    });
  }
  t.drape([t.at(lieu(661), -7), t.at(lieu(672), -7), t.at(lieu(672), -26), t.at(lieu(661), -26)], 0.06, 0xa39c92);
  // cour arrière : bitume clair, voitures, appentis blanc, arbres nus
  t.drape([t.at(lieu(661), -26), t.at(lieu(689), -26), t.at(lieu(689), -50), t.at(lieu(661), -50)], 0.06, 0x9a958d);
  t.drape([t.at(lieu(672), -15), t.at(lieu(689), -15), t.at(lieu(689), -26), t.at(lieu(672), -26)], 0.06, 0x9a958d);
  for (let i = 0; i < 7; i++) {
    const [x, z] = t.at(lieu(664 + i * 3.1), -37);
    if (i !== 3) t.cars.push({ x, z, yaw: t.yaw(lieu(670)) + Math.PI / 2, color: CARS[(i * 7) % CARS.length] });
  }
  panneaux(t, t.face(t.at(lieu(664), -45), t.at(lieu(686), -45), t.at(lieu(670), 0), t.ground(...t.at(lieu(675), -45))), 24.2, 7, 3.6, [[2, 5, 0.1, 2.6, 0xb9c2c6], [7, 13, 1.2, 2.5, C.glass], [15, 21, 1.2, 2.5, C.glass]]);
  for (const [m, lat] of [[674, 21], [686, 19], [690, 30], [657, 30]] as const) {
    const [x, z] = t.at(lieu(m), -lat);
    if (t.free(x, z, 1)) t.bare.push({ x, z, s: 0.95, yaw: m });
  }
  // au bout de l'axe : immeuble crème à quatre niveaux, bandeau bleu muet
  {
    const s = sAt(turn('carrefour')) - 24;
    const [o, e] = [t.at(s, 0), t.at(s + 1, 0)];
    const [dx, dz] = [e[0] - o[0], e[1] - o[1]];
    const at = (d: number, l: number): P2 => [o[0] + dx * d - dz * l, o[1] + dz * d + dx * l];
    const f = t.face(at(64, -9), at(64, 9), o, t.ground(...at(64, 0)));
    t.mass.keep(() => {
      for (const [g, q] of [[f, 18], [f.side(18, 1), 10], [f.side(0, -1), 10]] as const) {
        g.rect(0, q, -1, 12.6, 0, 0xf0dfb4, 'rough');
        for (const y of [3.3, 6.4, 9.5]) for (let u = 1.2; u < q - 1.2; u += 2.9) {
          g.rect(u, u + 1.5, y + 0.7, y + 2.2, 0.04, C.glass);
          g.rect(u - 0.1, u + 1.6, y + 0.5, y + 0.7, 0.08, 0xf9f3e0);
        }
        g.block(-0.1, q + 0.1, 12.6, 13, -0.2, 0.25, 0xd9b98a, 'none', true);
      }
      t.mass.poly([f.p(0, 12.9, 0), f.p(18, 12.9, 0), f.p(18, 12.9, -10), f.p(0, 12.9, -10)], 0xc9b894, UP);
      f.rect(0.4, 17.6, 0.2, 2.5, 0.05, 0x5b6b75);
      f.block(0.2, 17.8, 2.5, 3.3, 0, 0.35, 0x2f62b5);
    });
    const poly = [f.p(0, 0, 0), f.p(18, 0, 0), f.p(18, 0, -10), f.p(0, 0, -10)].map((p) => [p.x, p.z] as const);
    t.claim(poly);
    t.releve.push(poly);
  }
  // cour de l'atelier : voitures derrière la grille
  t.drape([t.at(lieu(673), -7.5), t.at(lieu(717), -7.5), t.at(lieu(717), -14.4), t.at(lieu(673), -14.4)], 0.06, 0x8b8a88);
  for (const [m, lat, c] of [[676, 11, 0xe8e8e6], [682, 11.4, 0x2f343a], [694, 10.4, 0x3f4650], [700, 10.4, 0xd8d9da], [709, 10.4, 0xc9c2b2]] as const) {
    const [x, z] = t.at(lieu(m), -lat);
    t.cars.push({ x, z, yaw: t.yaw(lieu(m)) + (m < 690 ? Math.PI / 2 : 0), color: c });
  }
  for (const [m, c] of [[624, -1], [652, 1], [682, 1], [708, 1], [734, 1], [757.5, -1], [776, 1]] as const) crosse(t, lieu(m), c);
  yield;
}
