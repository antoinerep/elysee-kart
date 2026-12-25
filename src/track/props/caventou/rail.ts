/**
 * Caventou, nord du quartier : voie ferrée désaffectée (rails noyés dans le platelage, aucun train), talus boisé et
 * serres d'un côté, chantier et sa grue de l'autre, puis la voie de service et la résidence. Les deux accès à la voie
 * sont inventés. Poses le long de la piste : `lat` positif à droite, donc du côté du talus.
 */
import * as THREE from 'three';
import type { Murals } from './fresque';
import { Face, PAL, UP } from './kit';
import { RAIL, tAt, type P2 } from './layout';
import { STREET, type Town } from './town';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const R = STREET.rail;
const A = STREET.abelard;
const at3 = (p: P2, y: number): [number, number, number] => [p[0], y, p[1]];
const IVORY = 0xe9e6dc;

/** Plages de la piste (t) : platelage de la voie, talus. */
export const DECK = { from: tAt([326, 36]), to: tAt([-74, -131]) } as const;

export function buildRail(t: Town, art: Murals): void {
  deck(t);
  embankment(t);
  glasshouses(t);
  site(t, art);
  signals(t);
  service(t);
  residence(t);
}

type Along = (i: number, lat: number, y: number) => THREE.Vector3;

function along(t: Town): Along {
  const s = t.spline;
  return (i, lat, y) => {
    const k = ((i % s.n) + s.n) % s.n;
    return V(s.px[k] - s.tz[k] * lat, y, s.pz[k] + s.tx[k] * lat);
  };
}

/** Platelage de bois au ras des rails : rien ne dépasse, donc aucune secousse. */
function deck(t: Town): void {
  const p = along(t);
  const s = t.spline;
  const step = Math.max(1, Math.round(1.6 / s.ds));
  const [i0, i1] = [Math.round(DECK.from * s.n), Math.round(DECK.to * s.n)];
  let k = 0;
  for (let i = i0; i < i1; i += step, k++) {
    const strip = (a: number, b: number, y: number, c: number, j = i + step): void => t.paint.poly([p(i, a, y), p(j, a, y), p(j, b, y), p(i, b, y)], c, UP, 'none');
    strip(-5.5, 5.5, 0.02, k % 2 ? 0x7d6852 : 0x8a745c);
    if (k % 6 === 0) strip(-5.5, 5.5, 0.026, 0x5f4f40, i + Math.max(1, step >> 3));
    for (const l of [-3.7, -2.2, 2.2, 3.7]) {
      strip(l - 0.16, l + 0.16, 0.032, 0x4a4038);
      strip(l - 0.06, l + 0.06, 0.038, 0xb9bec2);
    }
    // ballast et herbes folles au pied des bordures
    for (const d of [-1, 1]) t.mass.poly([p(i, d * 7.3, 0.02), p(i + step, d * 7.3, 0.02), p(i + step, d * 9.4, 0.02), p(i, d * 9.4, 0.02)], k % 2 ? 0x9a9182 : 0xa79d8c, UP, 'rough');
    if (k % 5 === 0) for (const d of [-1, 1]) {
      const q = p(i, d * (8.1 + (k % 3) * 0.4), 0);
      t.tuft(q.x, q.z, 0.5, 0.75, 5, [0x7a9a4e, 0x93a95a, 0xb9a65a, k % 4 ? 0x6a8f42 : 0xe0b23a]);
    }
  }
}

const top = (x: number, z: number): number => {
  const [u, l] = R.of(x, z);
  return u > 60 && u < 165 && l > 0 ? 1.1 : 2.7;
};

/** Talus à droite, du haut de la rue Spriet jusqu'à la voie de service ; friche plate à gauche. */
function embankment(t: Town): void {
  const p = along(t);
  const s = t.spline;
  const step = Math.max(1, Math.round(5 / s.ds));
  const [i0, i1] = [Math.round(tAt([335, 46]) * s.n), Math.round(tAt([-90, -100]) * s.n)];
  let k = 0;
  for (let i = i0; i < i1; i += step, k++) {
    const h = (j: number): number => top(...((q) => [q.x, q.z] as const)(p(j, 12, 0)));
    const [ha, hb] = [h(i), h(i + step)];
    const q = (l0: number, l1: number, a0: number, a1: number, b0: number, b1: number, c: number): void => t.mass.poly([p(i, l0, a0), p(i + step, l0, b0), p(i + step, l1, b1), p(i, l1, a1)], c, UP, 'rough');
    q(9.4, 15.5, 0, ha, 0, hb, k % 2 ? 0x6f8f45 : 0x67863f);
    q(15.5, 46, ha, ha, hb, hb, 0x7a9a4e);
    if (i > Math.round(DECK.from * s.n) && i < Math.round(DECK.to * s.n)) q(-9.4, -13.5, 0.01, 0.01, 0.01, 0.01, 0x7f9450);
    const low = ha < 2;
    for (const [l, big] of [[11.6, 0], [18.5, 1], [27, 1]] as const) {
      if (big && low && l > 20) continue;
      const c = p(i, l + 1.6 * Math.sin(k * 2.3 + l), 0);
      if (!t.free(c.x, c.z, 10, 6)) continue;
      const y = l < 15.5 ? (ha * (l - 9.4)) / 6.1 : ha;
      if (!big) {
        if (k % 2 === 0) t.bush(c.x, y + 0.4, c.z, 1.3, 0.9, 1.2, k % 4 ? 0x5a7f38 : 0x4d7033, 0);
      } else if ((k + (l > 20 ? 1 : 0)) % 2 === 0) t.trees.push({ x: c.x, z: c.z, y: y - 0.2, yaw: k * 1.7, s: 0.95 + 0.4 * Math.abs(Math.sin(k * 1.3 + l)) });
    }
  }
  t.flat([R.at(-128, -9.4), R.at(42, -9.4), R.at(42, -44), R.at(-128, -44)], -0.045, 0x7f9450, t.mass);
  t.flat([R.at(134, -9.4), R.at(232, -9.4), R.at(232, -40), R.at(134, -40)], -0.045, 0x7f9450, t.mass);
  // côté quartier : arbustes et clôture de jardin, hors chantier
  for (let u = -5; u < 232; u += 7) {
    if (u > 38 && u < 138) continue;
    const [x, z] = R.at(u, -12 - (u % 3));
    if (t.free(x, z, 10, 6)) t.bush(x, 0.8, z, 1.8, 1.3, 1.5, u % 2 ? 0x5a7f38 : 0x6d8f42, 0);
  }
  for (const [a, b] of [[4, 38], [138, 226]] as const) fence(t, R.at(a, -14.5), R.at(b, -14.5), R.at(a, 0), 1.9, 0x8a6f4e);
  for (let i = 0; i + 1 < 4; i++) {
    const [a, b] = [RAIL[i + 1], RAIL[i + 2]];
    const n: P2 = [-(b[1] - a[1]), b[0] - a[0]];
    const l = Math.hypot(...n);
    const off = (q: P2): P2 => [q[0] - (n[0] / l) * 14.5, q[1] - (n[1] / l) * 14.5];
    fence(t, off(a), off(b), a, 1.9, i % 2 ? 0x9a7f5c : 0x8a6f4e);
  }
  for (let k2 = 0; k2 < 12; k2++) {
    const [x, z] = R.at(146 + k2 * 11, -22 - (k2 % 3) * 4);
    if (t.free(x, z, 14, 8)) t.trees.push({ x, z, yaw: k2, s: 0.9 + 0.1 * (k2 % 4) });
  }
}

/** Palissade de planches. */
function fence(t: Town, a: P2, b: P2, to: P2, h: number, color: number): void {
  const f = Face.on(t.mass, a, b, to);
  const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.ceil(w / 2.2);
  for (let k = 0; k < n; k++) f.block((k * w) / n, ((k + 0.97) * w) / n, 0, h + 0.12 * Math.sin(k * 2.7), -0.08, 0, k % 3 ? color : 0x7a6145, 'none', true);
}

/** Serres : trois nefs vitrées à charpente claire, plantes derrière les vitres. */
function glasshouses(t: Town): void {
  const m = t.mass;
  for (const [u0, len, l0, w, h] of [[72, 32, 22, 11, 4.2], [108, 22, 23, 15, 6.4], [134, 26, 22, 11, 4.2]] as const) {
    const y = 1.1;
    const c = (u: number, l: number, yy: number): THREE.Vector3 => V(...at3(R.at(u, l), yy));
    const ridge = h + w * 0.32;
    const f = Face.on(m, R.at(u0, l0), R.at(u0 + len, l0), R.at(u0, 0));
    f.rect(0, len, 0, y + 0.8, 0, PAL.cream, 'brick');
    f.rect(0, len, y + 0.8, y + h, 0, 0xa9d3cf);
    for (let k = 0; k * 2 < len - 1; k++) {
      f.rect(k * 2 + 0.35, k * 2 + 1.7, y + 0.8, y + 1.6 + 1.7 * Math.abs(Math.sin(k * 1.9 + u0)), 0.02, k % 2 ? 0x4f8f4a : 0x6faa55);
      f.block(k * 2 - 0.07, k * 2 + 0.07, y + 0.8, y + h, 0, 0.1, IVORY);
    }
    f.block(0, len, y + h - 0.1, y + h + 0.15, 0, 0.2, IVORY);
    const mid = l0 + w / 2;
    m.poly([c(u0, l0, y + h), c(u0 + len, l0, y + h), c(u0 + len, mid, y + ridge), c(u0, mid, y + ridge)], 0xc3e2df, UP);
    m.poly([c(u0, l0 + w, y + h), c(u0 + len, l0 + w, y + h), c(u0 + len, mid, y + ridge), c(u0, mid, y + ridge)], 0xb4d8d5, UP);
    for (let k = 0; k <= len / 4; k++) m.tube(c(u0 + k * 4, l0, y + h + 0.06), c(u0 + k * 4, mid, y + ridge + 0.06), 0.07, IVORY, 4);
    m.tube(c(u0, mid, y + ridge), c(u0 + len, mid, y + ridge), 0.12, IVORY, 4);
    for (const u of [u0, u0 + len]) {
      const g = Face.on(m, R.at(u, l0), R.at(u, l0 + w), R.at(u === u0 ? u0 - 9 : u0 + len + 9, l0));
      g.shape([[0, 0], [w, 0], [w, y + h], [w / 2, y + ridge], [0, y + h]], 0, 0xa9d3cf);
      for (const x of [0, w / 4, w / 2, (3 * w) / 4, w]) g.block(x - 0.07, x + 0.07, 0, y + h + (w / 2 - Math.abs(x - w / 2)) * 0.64, 0, 0.08, IVORY);
    }
  }
  // planches de fleurs devant les vitrages
  for (let k = 0; k < 14; k++) t.tuft(...R.at(74 + k * 6.4, 18.5), 1.1, 0.8, 7, [0xe06a9b, 0xf0b428, 0x8a5fc0, 0x6a8f42, 0xf3f2ee], 1.05);
}

/** Petit chantier : palissade, dalle, poteaux, un étage de béton, tas de sable, cabanes, grue rouge et blanche. */
function site(t: Town, art: Murals): void {
  const m = t.mass;
  const f = Face.on(m, R.at(42, -14.5), R.at(134, -14.5), R.at(42, 0));
  for (let k = 0; k < 38; k++) f.block(k * 2.42, k * 2.42 + 2.38, 0, 2, -0.08, 0, k % 2 ? 0xe9e7df : 0x3f86ab, 'none', true);
  for (const u of [16, 62]) art.wall('chantier', f.p(u, 1.15, 0.06), f.n, 5.2, 1.3);
  t.flat([R.at(42, -15), R.at(134, -15), R.at(134, -48), R.at(42, -48)], -0.02, 0xa58d6c, m);
  const slab = (u0: number, u1: number, l0: number, l1: number, y0: number, y1: number, c: number): void => t.prism([R.at(u0, l0), R.at(u1, l0), R.at(u1, l1), R.at(u0, l1)], y0, y1, c, 'none', 0xc9c7c0);
  for (const [y, u1] of [[0, 128], [3.4, 128], [6.8, 112]] as const) {
    slab(92, u1, -36, -20, y, y + 0.35, 0xb9b7b0);
    if (y < 6) for (let u = 92.4; u < u1; u += 5.8) for (const l of [-20.4, -28, -35.6]) t.box(...at3(R.at(u, l), y + 1.85), 0.45, 3.1, 0.45, R.yaw, 0xaaa8a1);
  }
  for (let u = 92; u <= 112; u += 2.5) m.tube(V(...at3(R.at(u, -20.2), 7.1)), V(...at3(R.at(u, -20.2), 8.2)), 0.04, 0xd98a2b, 4);
  m.tube(V(...at3(R.at(92, -20.2), 8.1)), V(...at3(R.at(112, -20.2), 8.1)), 0.05, 0xd98a2b, 4);
  for (let k = 0; k < 7; k++) m.tube(V(...at3(R.at(114 + k * 2, -24), 7.1)), V(...at3(R.at(114 + k * 2, -24), 8.4)), 0.05, 0x9a5a3a, 4);
  // cabanes empilées et tas de sable
  for (const [u, y, c] of [[50, 0, 0xf3f2ee], [50, 2.6, 0x3f86ab], [57, 0, 0xf0b428]] as const) {
    slab(u, u + 6, -22, -19.4, y, y + 2.5, c);
    const g = Face.on(m, R.at(u, -19.4), R.at(u + 6, -19.4), R.at(u, 0));
    g.rect(0.6, 2.2, y + 1, y + 2, 0.04, PAL.glass);
    g.rect(3.6, 4.6, y + 0.1, y + 2.1, 0.04, PAL.darkGrey);
  }
  for (const [u, l, r] of [[68, -30, 4], [73, -33, 3]] as const) m.add(new THREE.ConeGeometry(r, r * 0.6, 9), new THREE.Matrix4().setPosition(...at3(R.at(u, l), r * 0.3)), 0xd9b679);
  m.keep(() => crane(t, R.at(80, -27)));
}

/** Grue à tour : mât et flèche en treillis, tronçons rouges et blancs. */
function crane(t: Town, [x, z]: P2): void {
  const m = t.mass;
  const H = 34;
  const truss = (a: THREE.Vector3, b: THREE.Vector3, w: number, n: number): void => {
    const d = b.clone().sub(a);
    const side = Math.abs(d.y) > 1 ? V(1, 0, 0) : V(-d.z, 0, d.x).normalize();
    const other = Math.abs(d.y) > 1 ? V(0, 0, 1) : V(0, 1, 0);
    for (let k = 0; k < n; k++) {
      const c = k % 2 ? IVORY : 0xd1392f;
      const p = a.clone().addScaledVector(d, k / n);
      const q = a.clone().addScaledVector(d, (k + 1) / n);
      const at = (o: THREE.Vector3, i: number, j: number): THREE.Vector3 => o.clone().addScaledVector(side, i * w).addScaledVector(other, j * w);
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) m.tube(at(p, i, j), at(q, i, j), 0.11, c, 4);
      for (const s of [-1, 1]) {
        m.tube(at(p, -1, s), at(q, 1, s), 0.06, c, 3);
        m.tube(at(p, s, -1), at(q, s, 1), 0.06, c, 3);
      }
    }
  };
  t.box(x, 0.5, z, 4.4, 1, 4.4, 0, 0xb9b7b0);
  truss(V(x, 1, z), V(x, H, z), 0.8, 11);
  const dir = V(R.d[0], 0, R.d[1]);
  const o = V(x, H, z);
  truss(o.clone().addScaledVector(dir, -10), o.clone().addScaledVector(dir, 30), 0.55, 13);
  m.tube(o, V(x, H + 6, z), 0.25, 0xd1392f, 4);
  for (const k of [-9, 14, 26]) m.tube(V(x, H + 6, z), o.clone().addScaledVector(dir, k).setY(H + 0.5), 0.06, PAL.darkGrey, 3);
  const cw = o.clone().addScaledVector(dir, -8.5);
  t.box(cw.x, H - 1.4, cw.z, 2.2, 2.4, 2.2, R.yaw, 0x8f938f);
  t.box(x + 1.3, H - 1.2, z + 0.6, 1.5, 2, 1.8, R.yaw, 0xf0b428);
  const hook = o.clone().addScaledVector(dir, 18);
  m.tube(hook, V(hook.x, 13, hook.z), 0.05, PAL.black, 3);
  t.box(hook.x, 12.4, hook.z, 3.4, 0.5, 1.2, R.yaw, 0xc9a26a);
}

/** Signaux éteints, barrières de passage levées aux deux accès, heurtoir fleuri, guirlandes de fanions au-dessus de la voie. */
function signals(t: Town): void {
  const m = t.mass;
  const p = along(t);
  const s = t.spline;
  const idx = (q: P2): number => Math.round(tAt(q) * s.n);
  for (const [q, side] of [[[318, 32], -1], [[210, -17], 1], [[70, -73], 1], [[-50, -121], -1]] as const) {
    const c = p(idx(q), side * 8.3, 0);
    m.tube(c, c.clone().setY(4.4), 0.09, PAL.grey, 5);
    const yaw = Math.atan2(-s.tx[idx(q)], -s.tz[idx(q)]);
    t.box(c.x, 4.6, c.z, 0.75, 1.5, 0.3, yaw, 0x23262b);
    for (const [y, col] of [[5, 0x6b2f2c], [4.55, 0x6b5a2c], [4.1, 0x2f5a3c]] as const) t.box(c.x + Math.sin(yaw) * 0.16, y, c.z + Math.cos(yaw) * 0.16, 0.28, 0.28, 0.06, yaw, col);
  }
  for (const q of [RAIL[0], RAIL[RAIL.length - 1]]) {
    const i = idx([q[0] + (q === RAIL[0] ? -22 : 22), q[1] + (q === RAIL[0] ? -10 : 8)]);
    for (const d of [-1, 1]) {
      const c = p(i, d * 8.2, 0);
      t.box(c.x, 0.55, c.z, 0.5, 1.1, 0.5, 0, PAL.grey);
      const tip = p(i, d * 9.6, 6.4);
      for (let k = 0; k < 6; k++) m.tube(c.clone().setY(1).lerp(tip, k / 6), c.clone().setY(1).lerp(tip, (k + 1) / 6), 0.09, k % 2 ? IVORY : 0xd1392f, 4);
    }
  }
  // fanions : bien au-dessus des karts
  const COL = [0xd1392f, 0xf0b428, 0x3f86ab, 0x3f9d6d, 0xe79ab8];
  for (const q of [[250, 0.5], [178, -30], [128, -50], [20, -93]] as const) {
    const i = idx(q);
    const [a, b] = [p(i, -8.4, 0), p(i, 8.4, 0)];
    for (const c of [a, b]) m.tube(c, c.clone().setY(7.6), 0.09, IVORY, 5);
    const at = (k: number): THREE.Vector3 => a.clone().lerp(b, k).setY(7.5 - 1.3 * 4 * k * (1 - k));
    for (let k = 0; k < 14; k++) {
      const [u, v] = [at(k / 14), at((k + 1) / 14)];
      m.tube(u, v, 0.02, PAL.darkGrey, 3);
      const mid = u.clone().lerp(v, 0.5).add(V(0, -0.75, 0));
      const n = V(s.tx[i], 0, s.tz[i]);
      for (const d of [-1, 1]) m.poly([u.clone().lerp(v, 0.15), u.clone().lerp(v, 0.85), mid], COL[k % 5], n.clone().multiplyScalar(d));
    }
  }
}

/** Voie de service, à l'ouest de la résidence : grillage, friche d'herbes hautes, buissons. */
function service(t: Town): void {
  const m = t.mass;
  const w = Face.on(m, [-100.5, -106], [-100.5, -34], [-90, -60]);
  for (const y of [0.1, 0.95, 1.8]) w.block(0, 72, y, y + 0.06, -0.03, 0.03, 0x8f979c, 'none', true);
  for (let k = 0; k <= 48; k++) w.bar(k * 1.5 - 0.025, k % 2 ? 1.85 : 2, 0x8f979c);
  t.flat([[-99, -108], [-99, -34], [-140, -34], [-140, -108]], -0.02, 0x8fa054, m);
  for (let k = 0; k < 26; k++) t.tuft(-103 - (k % 4) * 3.4, -103 + k * 2.6, 1.6, 1.3, 9, [0xa9a55a, 0x8a9a4e, 0xc0ae66, 0x6f8a40]);
  for (let k = 0; k < 7; k++) t.bush(-118 - (k % 3) * 5, 1.1, -100 + k * 10, 2.6, 1.8, 2.2, k % 2 ? 0x5a7f38 : 0x6d8f42, 0);
  for (let k = 0; k < 5; k++) t.trees.push({ x: -126 - (k % 2) * 6, z: -98 + k * 14, yaw: k, s: 1.2 });
}

/** Résidence : plots gris clair de quatre niveaux, volumes brun cuivré à panneaux dorés, portail blanc, grille noire. */
function residence(t: Town): void {
  const m = t.mass;
  t.flat([[-80, -104], [-80, -27], [22, -5], [22, -74]], -0.03, PAL.grass, m);
  const box = (u: number, l: number, w: number, d: number, h: number, c: number, copper: boolean): void => {
    const poly = [A.at(u, l), A.at(u + w, l), A.at(u + w, l + d), A.at(u, l + d)];
    if (poly.some(([x, z]) => !t.free(x, z, 9.6, 6))) return;
    t.prism(poly, 0, h, c, 'none', 0x9b9c98);
    const mid = A.at(u + w / 2, l + d / 2);
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % 4];
      const f = Face.on(m, a, b, [a[0] + b[0] - mid[0], a[1] + b[1] - mid[1]]);
      const W = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.round(W / 3.1);
      for (let y = 0.8; y + 2 < h; y += 3)
        for (let k = 0; k < n; k++) {
          const x = (k * W) / n + 0.55;
          if (copper && (k + Math.round(y)) % 2) {
            f.rect(x - 0.2, x + 1.9, y - 0.5, y + 1.9, 0.04, 0xc9a04a);
            for (let j = 0; j < 4; j++) f.rect(x + 0.05 + j * 0.48, x + 0.2 + j * 0.48, y - 0.4, y + 1.8, 0.05, 0x8a6a30);
          } else {
            f.rect(x, x + 1.6, y, y + 1.6, 0.04, PAL.glass);
            if (!copper && k % 3 === 1 && y > 3) {
              f.block(x - 0.3, x + 1.9, y - 0.55, y - 0.4, 0, 1.1, 0xd7d6cf);
              f.block(x - 0.3, x + 1.9, y - 0.4, y + 0.5, 1.02, 1.1, 0x8f979c, 'none', true);
            }
          }
        }
      f.block(0, W, h - 0.05, h + 0.35, -0.2, 0.1, copper ? 0x5a4030 : 0xb9bcbe, 'none', true);
    });
  };
  const COPPER = 0x7a5238;
  for (const [u, l, w, d, h, c] of [[-66, -30, 13, 13, 12.4, 0], [-49, -32, 11, 12, 9.4, 1], [-34, -30, 13, 13, 12.4, 0], [-17, -32, 11, 12, 9.4, 1], [-2, -30, 11, 12, 12.4, 0], [-60, -54, 12, 13, 12.4, 0], [-42, -56, 12, 12, 9.4, 1], [-24, -54, 13, 13, 12.4, 0], [-5, -55, 12, 12, 9.4, 1]] as const)
    box(u, l, w, d, h, c ? COPPER : 0xd3d5d4, c === 1);
  // grille noire sur Abélard, portail blanc
  const f = A.face(m, -72, 6, -10.6);
  for (const [a, b] of [[0, 30], [36, 78]] as const) {
    for (const y of [0.15, 1.35]) f.block(a, b, y, y + 0.07, -0.03, 0.03, PAL.black, 'none', true);
    for (let x = a; x <= b; x += 0.5) {
      const q = f.p(x, 0);
      if (t.free(q.x, q.z, 9, 5)) f.bar(x - 0.02, 1.6, PAL.black);
    }
  }
  for (const x of [30.2, 35.4]) f.block(x, x + 0.4, 0, 2.1, -0.25, 0.1, PAL.white, 'none', true);
  for (let x = 30.8; x < 35.3; x += 0.4) f.block(x, x + 0.2, 0.15, 1.7, -0.05, 0, PAL.white, 'none', true);
  for (let k = 0; k < 9; k++) {
    const q = A.at(-68 + k * 8.4, -13.6);
    if (k !== 4 && t.free(q[0], q[1], 10, 6)) t.bush(q[0], 0.6, q[1], 1.9, 0.85, 1, k % 2 ? 0x4f7a34 : 0x5d8a38, 0);
  }
  for (const [x, z] of [[-76, -88], [-60, -96], [-34, -92], [-10, -84], [8, -72], [-77, -50]] as const) if (t.free(x, z, 11, 6)) t.trees.push({ x, z, yaw: x, s: 1.1 });
}
