/**
 * Stadtpark : au bout du grand axe, la prairie, la terrasse de brique et ses deux escaliers entre haies, le lac.
 * Décor hors piste, distances très raccourcies. Le sol descend en pente douce vers la rive ; le plan d'eau remonte un peu
 * vers le fond (perspective de théâtre) : depuis un kart, à 3 m du sol, un lac à plat ne serait qu'un trait.
 * Repère de la tour : `s` vers le lac, `l` à gauche.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { mulberry32 } from '../../TrackBuilder';
import { Mass, UP, type Skin } from '../caventou/kit';
import { AL, AX, AXIS_END, park, toPark, type P2 } from './layout';
import { bumpy, V, type Site } from './site';

/** Emprise du terrain modelé, découpée dans le sol plat. */
const FIELD = { s0: AXIS_END + 13, s1: AXIS_END + 178, half: 135 } as const;
/** Clairière sans forêt, un peu plus étroite que l'emprise. */
const CLEARING = { s0: AXIS_END + 2, s1: AXIS_END + 170, half: 117 } as const;
/** Lac : centre, demi-axes ; niveau de l'eau à la rive proche et pente. */
const LAKE = { s: 304, l: -6, a: 49, b: 98, y: -3.1, tilt: 0.05 } as const;
const GROUND = -0.06;
/** Terrasse : haut des escaliers, pied, mur du quai, demi-longueur, hauteur du dallage. */
const QUAY = { top: 228, foot: 244, wall: 256.5, half: 30, y: -2 } as const;

const TURF = [0x93b04f, 0x8aa84a, 0x9ab656] as const;
const BRICK = 0x6f4a46;
const COPING = 0xb3a79c;
const HEDGE = 0x7f9a35;
const HEDGE_TOP = 0xa3b84a;

export const inClearing = (s: number, l: number): boolean => s > CLEARING.s0 && s < CLEARING.s1 && Math.abs(l) < CLEARING.half;

const waterY = (s: number): number => LAKE.y + LAKE.tilt * (s - (LAKE.s - LAKE.a));

/** Contour du lac : ovale presque droit devant la terrasse. */
function shore(a: number): P2 {
  const [c, n] = [Math.cos(a), Math.sin(a)];
  const r = (Math.abs(c) ** 2.8 + Math.abs(n) ** 2.8) ** (-1 / 2.8);
  const calm = c < -0.5 && Math.abs(n) < 0.6 ? 0 : 1;
  return [LAKE.s + LAKE.a * r * c, LAKE.l + LAKE.b * r * n * (1 + calm * 0.05 * Math.sin(a * 5))];
}

type Q = readonly [s: number, y: number, l: number];

export function buildLake(t: Site, track: BuiltTrack): { plain: Mass; extras: Mass } {
  const m = t.mass;
  const extras = new Mass();
  const rnd = mulberry32(1914);
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
  const w = ([s, y, l]: Q): THREE.Vector3 => {
    const [x, z] = park(s, l);
    return V(x, y, z);
  };
  const dir = (s: number, l: number, y = 0): THREE.Vector3 => V(AX[0] * s + AL[0] * l, y, AX[1] * s + AL[1] * l);
  const face = (to: Mass, pts: readonly Q[], color: number, n: THREE.Vector3, skin: Skin = 'none'): void => to.poly(pts.map(w), color, n, skin);
  /** Pavé aligné sur l'axe ; `drop` : son côté lac descend d'autant. */
  const block = (to: Mass, s0: number, s1: number, y0: number, y1: number, l0: number, l1: number, color: number, top = color, skin: Skin = 'none', drop = 0): void => {
    const [a, b] = [y0 - drop, y1 - drop];
    face(to, [[s1, a, l0], [s1, a, l1], [s1, b, l1], [s1, b, l0]], color, dir(1, 0), skin);
    face(to, [[s0, y0, l0], [s0, y0, l1], [s0, y1, l1], [s0, y1, l0]], color, dir(-1, 0), skin);
    for (const [l, e] of [[l0, -1], [l1, 1]] as const) face(to, [[s0, y0, l], [s1, a, l], [s1, b, l], [s0, y1, l]], color, dir(0, e), skin);
    face(to, [[s0, y1, l0], [s1, b, l0], [s1, b, l1], [s0, y1, l1]], top, UP);
  };

  // --- sol : anneaux entre la rive et le bord de l'emprise
  const N = 48;
  const RINGS = [1, 0.75, 0.5, 0.25, 0] as const;
  const tris: Q[][] = [];
  const rows = Array.from({ length: N }, (_, i) => {
    const [s, l] = shore((i * 2 * Math.PI) / N);
    const [ds, dl] = [s - LAKE.s, l - LAKE.l];
    // sortie du rayon par le bord du rectangle
    const reach = (d: number, lo: number, hi: number): number => (Math.abs(d) < 1e-6 ? Infinity : (d > 0 ? hi : lo) / d);
    const k = Math.min(reach(ds, FIELD.s0 - LAKE.s, FIELD.s1 - LAKE.s), reach(dl, -FIELD.half - LAKE.l, FIELD.half - LAKE.l));
    const terrace = ds < 0 && Math.abs(l) < QUAY.half + 6;
    const bank = waterY(s) + (terrace ? 0.15 : 0.6);
    const edge = 1 + 1.8 / Math.hypot(ds, dl);
    return [[s, waterY(s) - 0.05, l] as Q, ...RINGS.map((u): Q => {
      const f = u * edge + (1 - u) * k;
      return [LAKE.s + ds * f, GROUND + (bank - GROUND) * u ** 1.1, LAKE.l + dl * f];
    })];
  });
  const tri = (a: Q, b: Q, c: Q, color: number): void => {
    tris.push([a, b, c]);
    face(m, [a, b, c], color, UP, 'rough');
  };
  // les quatre coins de l'emprise, entre deux rayons
  const corners: Q[] = [[FIELD.s1, GROUND, FIELD.half], [FIELD.s0, GROUND, FIELD.half], [FIELD.s0, GROUND, -FIELD.half], [FIELD.s1, GROUND, -FIELD.half]];
  rows.forEach((a, i) => {
    const b = rows[(i + 1) % N];
    for (let k = 0; k + 1 < a.length; k++) {
      const color = k ? TURF[(k + (i >> 2)) % 3] : 0x7c7a4a;
      tri(a[k], a[k + 1], b[k + 1], color);
      tri(a[k], b[k + 1], b[k], color);
    }
    const [p, q] = [a[a.length - 1], b[b.length - 1]];
    if (Math.abs(p[0] - q[0]) > 0.01 && Math.abs(p[2] - q[2]) > 0.01) {
      const c = corners.find((o) => Math.min(Math.abs(o[0] - p[0]) + Math.abs(o[2] - q[2]), Math.abs(o[0] - q[0]) + Math.abs(o[2] - p[2])) < 0.02);
      if (c) tri(p, c, q, TURF[0]);
    }
  });
  /** Hauteur du sol modelé. */
  const groundY = (s: number, l: number): number => {
    for (const [a, b, c] of tris) {
      const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
      if (Math.abs(d) < 1e-6) continue;
      const u = ((s - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (l - a[2])) / d;
      const v = ((b[0] - a[0]) * (l - a[2]) - (s - a[0]) * (b[2] - a[2])) / d;
      if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) return a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v;
    }
    return GROUND;
  };

  // --- eau : bleue près de la rive, plus pâle au fond
  const [near, far, tint] = [new THREE.Color(0x3f7da6), new THREE.Color(0x8fb4c8), new THREE.Color()];
  const inner = (q: Q, f: number): Q => {
    const s = LAKE.s + (q[0] - LAKE.s) * f;
    return [s, waterY(s), LAKE.l + (q[2] - LAKE.l) * f];
  };
  rows.forEach((a, i) => {
    const b = rows[(i + 1) % N][0];
    for (const [f0, f1] of [[0, 0.4], [0.4, 0.75], [0.75, 1]] as const) {
      const pts = [inner(a[0], f0), inner(a[0], f1), inner(b, f1), inner(b, f0)];
      const mid = (pts[1][0] + pts[2][0] + pts[0][0] + pts[3][0]) / 4;
      face(m, f0 ? pts : pts.slice(0, 3), tint.lerpColors(near, far, THREE.MathUtils.clamp((mid - LAKE.s) / (2 * LAKE.a) + 0.5, 0, 1)).getHex(), UP);
    }
  });
  for (let k = 0; k < 46; k++) {
    const s = 264 + rnd() * 80;
    const l = LAKE.l + (rnd() - 0.5) * 130;
    const h = 1.5 + rnd() * 3;
    face(extras, [[s, waterY(s) + 0.04, l - h], [s + 0.35, waterY(s + 0.35) + 0.04, l - h], [s + 0.35, waterY(s + 0.35) + 0.04, l + h], [s, waterY(s) + 0.04, l + h]], k % 3 ? 0xa9c9d8 : 0x35688c, UP);
  }

  // --- allée claire en haut du talus
  const path = (s: number, l: number): Q => [s, groundY(s, l) + 0.07, l];
  for (let l = -88; l < 88; l += 8) face(m, [path(224, l), path(226.6, l), path(226.6, l + 8), path(224, l + 8)], 0xcdbd98, UP, 'rough');

  // --- terrasse : dallage, murs de brique à couronnement clair, deux passages vers l'eau
  const H = QUAY.half;
  const top = QUAY.y + 0.95;
  const low = waterY(QUAY.wall) - 0.6;
  block(m, QUAY.foot, QUAY.wall, low, QUAY.y, -H, H, BRICK, 0xa58a7c, 'brick');
  const wall = (s0: number, s1: number, l0: number, l1: number): void => {
    block(m, s0, s1, QUAY.y - 0.1, top, l0, l1, BRICK, BRICK, 'brick');
    block(m, s0 - 0.12, s1 + 0.12, top, top + 0.16, l0 - 0.1, l1 + 0.1, COPING);
  };
  for (const [l0, l1] of [[-H, -15], [-10.5, 10.5], [15, H]] as const) wall(QUAY.wall - 0.6, QUAY.wall, l0, l1);
  for (const e of [-1, 1]) {
    wall(QUAY.foot, QUAY.wall, e > 0 ? H - 0.6 : -H, e > 0 ? H : -H + 0.6);
    // marches vers l'eau
    for (let k = 0; k < 3; k++) block(m, QUAY.wall + k * 0.7, QUAY.wall + 0.7 + k * 0.7, low, QUAY.y - 0.3 * (k + 1), e * 12.75 - 2.2, e * 12.75 + 2.2, 0x8f7668, 0xc9b8a6);
    // mur de soutènement au pied du talus, de l'escalier au bout
    const [a, b] = e > 0 ? [24, H] : [-H, -24];
    block(m, QUAY.foot - 0.5, QUAY.foot, QUAY.y - 0.6, groundY(QUAY.foot - 1, e * 26) + 0.5, a, b, BRICK, COPING, 'brick');
  }

  // --- deux escaliers droits, entre deux hautes haies taillées
  for (const e of [-1, 1]) {
    const mid = e * 19;
    const n = 11;
    const len = (QUAY.foot - QUAY.top) / n;
    for (let k = 0; k < n; k++) {
      const s = QUAY.top + k * len;
      const y = Math.max(groundY(s, mid - 3), groundY(s, mid + 3)) + 0.12;
      face(m, [[s, y, mid - 3], [s + len * 0.72, y, mid - 3], [s + len * 0.72, y, mid + 3], [s, y, mid + 3]], 0xd0beab, UP);
      face(m, [[s + len * 0.72, y, mid - 3], [s + len, y - 0.1, mid - 3], [s + len, y - 0.1, mid + 3], [s + len * 0.72, y, mid + 3]], 0x5d4441, UP);
    }
    for (const side of [-1, 1]) {
      const l0 = mid + side * 4;
      const parts = 3;
      for (let k = 0; k < parts; k++) {
        const s0 = QUAY.top - 1.2 + ((QUAY.foot + 1 - QUAY.top) * k) / parts;
        const s1 = QUAY.top - 1.2 + ((QUAY.foot + 1 - QUAY.top) * (k + 1)) / parts;
        const [y0, y1] = [groundY(s0, l0), groundY(s1, l0)];
        block(m, s0, s1, y0 - 0.3, y0 + 1.35, l0 - 0.85, l0 + 0.85, HEDGE, HEDGE_TOP, 'rough', y0 - y1);
      }
    }
  }
  // haie basse entre les escaliers, bancs devant elle
  block(m, QUAY.foot - 1.5, QUAY.foot, QUAY.y - 0.3, QUAY.y + 0.8, -14, 14, HEDGE, HEDGE_TOP, 'rough');
  for (const l of [-10.5, -3.6, 3.6, 10.5]) {
    const [x, z] = park(QUAY.foot + 1.1, l);
    t.benches.push({ x, y: QUAY.y, z, yaw: Math.atan2(AX[0], AX[1]) });
  }

  willow(m, w([249, groundY(249, 43) - 0.1, 43]), rnd);

  // --- arbres : lisière de la clairière, ligne continue derrière le lac, hêtre pourpre
  const tree = (s: number, l: number, k: number, color: number): void => {
    const [x, z] = park(s, l);
    if (t.free(x, z, 13)) t.wood.push({ x, y: groundY(s, l) - 0.1, z, yaw: rnd() * 6.28, s: k * (0.92 + rnd() * 0.2), sy: k * (0.85 + rnd() * 0.25), color });
  };
  const green = (): number => pick([0x55753a, 0x64823f, 0x4b6b34, 0x6f8a42, 0x5d7d3c, 0x9a8b3a]);
  for (const e of [-1, 1]) {
    for (let l = 46; l < CLEARING.half; l += 8.6) tree(AXIS_END + 6 + rnd() * 5, e * l, 1.12, green());
    for (let s: number = CLEARING.s0 + 14; s < CLEARING.s1; s += 9.2) tree(s, e * (CLEARING.half - 4 + rnd() * 4), 1.12, green());
  }
  for (let l = -CLEARING.half + 6; l < CLEARING.half; l += 7.4) tree(CLEARING.s1 - 9 + rnd() * 6, l, 1.05, green());
  tree(239, -57, 1.25, 0x5e3540);
  tree(247, -70, 1.05, 0x6d8a40);
  tree(241, 68, 1.1, 0x7d9546);
  tree(233, 84, 1.05, 0xb98a35);

  // roseaux au bord de l'eau, hors de la terrasse
  for (let i = 0; i < N; i++) {
    const [s, , l] = rows[i][1];
    if (Math.abs(l) > H + 3 && s < LAKE.s + 10) t.bush(...V3(w([s, groundY(s, l) + 0.3, l])), 1.9, 0.75, 1.9, pick([0x7d8f3c, 0x92994a, 0x64803a]), 0);
  }

  boats(extras, block, face, dir);
  meadow(t, extras, block, face, groundY, rnd);
  return { plain: cutGround(track), extras };
}

const V3 = (v: THREE.Vector3): [number, number, number] => [v.x, v.y, v.z];

/** Grand saule pleureur : dômes vert-jaune et rideaux de rameaux jusqu'au sol. */
function willow(m: Mass, at: THREE.Vector3, rnd: () => number): void {
  m.tube(at, V(at.x + 0.4, at.y + 7, at.z), 0.9, 0x5f5140, 6, 0.6);
  const tones = [0xa8b04a, 0x98a441, 0xb7bb58, 0x8a9a3c] as const;
  for (const [dx, dz, r, h] of [[0, 0, 5.4, 10.6], [5.2, 1.8, 4.4, 8.2], [-4.8, 2.6, 4.6, 8.6], [1.4, -5, 4.5, 8], [-2.6, -4.2, 4, 7.4], [1, 5.6, 4.2, 7.8]] as const) {
    m.add(bumpy(1, dx + 3, 0.16), new THREE.Matrix4().makeScale(r, r * 0.62, r).setPosition(at.x + dx, at.y + h, at.z + dz), tones[Math.floor(rnd() * 3)]);
    const n = 15;
    for (let i = 0; i < n; i++) {
      const a = ((i + rnd() * 0.4) * 2 * Math.PI) / n;
      const p = (k: number, y: number, o: number): THREE.Vector3 => V(at.x + dx + r * k * Math.cos(a + o), at.y + y, at.z + dz + r * k * Math.sin(a + o));
      const foot = 0.5 + rnd() * 1.8;
      const out = V(Math.cos(a), 0.15, Math.sin(a));
      const c = tones[Math.floor(rnd() * 4)];
      m.poly([p(0.93, h + 0.4, -0.24), p(0.93, h + 0.4, 0.24), p(1.1, h * 0.5, 0.2), p(1.1, h * 0.5, -0.2)], c, out);
      m.poly([p(1.1, h * 0.5, -0.2), p(1.1, h * 0.5, 0.2), p(1.04, foot, 0)], c, out);
    }
  }
}

type Block = (to: Mass, s0: number, s1: number, y0: number, y1: number, l0: number, l1: number, color: number, top?: number, skin?: Skin, drop?: number) => void;
type FaceOf = (to: Mass, pts: readonly Q[], color: number, n: THREE.Vector3, skin?: Skin) => void;

/** Bateau-promenade blanc, barques et canoës, ligne de pontons, plateforme de bain, quais du fond. */
function boats(to: Mass, block: Block, face: FaceOf, dir: (s: number, l: number, y?: number) => THREE.Vector3): void {
  /** Coque pointue des deux bouts (ou d'un seul), le long de `l`. */
  const hull = (s: number, l: number, half: number, wide: number, y0: number, y1: number, color: number, deck: number, bow = 0.35): void => {
    const y = waterY(s);
    const plan = (k: number, h: number): Q[] => [[s, y + h, l - half * k], [s - wide * k, y + h, l - half * (1 - bow) * k], [s - wide * k, y + h, l + half * (1 - bow) * k], [s, y + h, l + half * k], [s + wide * k, y + h, l + half * (1 - bow) * k], [s + wide * k, y + h, l - half * (1 - bow) * k]];
    const [a, b] = [plan(0.88, y0), plan(1, y1)];
    a.forEach((p, i) => {
      const j = (i + 1) % 6;
      face(to, [p, a[j], b[j], b[i]], color, dir((p[0] + a[j][0]) / 2 - s, ((p[2] + a[j][2]) / 2 - l) * 0.3));
    });
    face(to, b, deck, UP);
  };
  // bateau-promenade : coque blanche à liseré rouge, longues vitres, toit clair
  {
    const [s, l] = [287, -17];
    const y = waterY(s);
    hull(s, l, 15.6, 2.7, -0.1, 0.35, 0xa8372f, 0xa8372f, 0.22);
    hull(s, l, 16, 2.8, 0.35, 1.5, 0xf4f4f0, 0xd9d6cc, 0.22);
    block(to, s - 2.2, s + 2.2, y + 1.5, y + 3.5, l - 12, l + 7.5, 0x46586a);
    for (let u = -12; u <= 7.5; u += 1.95) for (const e of [-1, 1]) face(to, [[s + e * 2.24, y + 1.5, l + u - 0.12], [s + e * 2.24, y + 1.5, l + u + 0.12], [s + e * 2.24, y + 3.5, l + u + 0.12], [s + e * 2.24, y + 3.5, l + u - 0.12]], 0xf4f4f0, dir(e, 0));
    block(to, s - 2.5, s + 2.5, y + 3.5, y + 3.8, l - 12.4, l + 7.9, 0xf4f4f0);
    block(to, s - 2.52, s + 2.52, y + 3.8, y + 3.92, l - 12, l + 7.5, 0xb8433a, 0xe9e7e0);
    block(to, s - 0.06, s + 0.06, y + 1.5, y + 4.6, l + 12, l + 12.15, 0xe9e7e0);
  }
  // barques et canoës : deux silhouettes à bord
  for (const [s, l, half, color] of [[271, 6, 2.4, 0xe0a92c], [276, 24, 2.6, 0x4a3328], [283, 11, 2.3, 0xd9672e], [268, -27, 2.7, 0x3f8f96], [300, 17, 2.4, 0xe0a92c], [303, -47, 2.6, 0xc63c34], [279, -54, 2.4, 0xf0eee6]] as const) {
    hull(s, l, half, 0.75, -0.1, 0.55, color, 0x8a6a48, 0.5);
    const y = waterY(s);
    for (const [o, cloth] of [[-0.9, 0x3d5f97], [0.8, 0xe8e4da]] as const) {
      block(to, s - 0.26, s + 0.26, y + 0.5, y + 1.25, l + o - 0.26, l + o + 0.26, cloth);
      block(to, s - 0.16, s + 0.16, y + 1.25, y + 1.6, l + o - 0.16, l + o + 0.16, 0xd9a882, 0x5a4030);
    }
  }
  // canoës amarrés au quai
  for (const [l, color] of [[-24, 0xc63c34], [-18.5, 0x7fb2c4], [3, 0x8a5a34], [19, 0xe0a92c], [25, 0xc63c34]] as const) hull(QUAY.wall + 2.1 + (Math.abs(l) % 2) * 0.3, l, 2.6, 0.55, 0, 0.5, color, 0x7a5c40, 0.5);
  // ligne de pontons sombres à poteaux clairs
  {
    const s = 316;
    const y = waterY(s);
    block(to, s, s + 1.4, y - 0.1, y + 1, -82, 72, 0x3b3633, 0x6f665d);
    for (let l = -80; l < 72; l += 5) face(to, [[s - 0.05, y, l], [s - 0.05, y, l + 1.1], [s - 0.05, y + 0.72, l + 1.1], [s - 0.05, y + 0.72, l]], 0xb7aa94, dir(-1, 0));
  }
  // plateforme de bain bleue et son toboggan
  {
    const [s, l] = [303, 40];
    const y = waterY(s);
    block(to, s - 3, s + 3, y - 0.1, y + 0.7, l - 4.5, l + 4.5, 0x2a6fc0, 0x4d92dc);
    block(to, s - 0.7, s + 0.7, y + 0.7, y + 4.2, l + 1.2, l + 1.6, 0x4d92dc);
    face(to, [[s - 0.7, y + 4.2, l + 1.2], [s + 0.7, y + 4.2, l + 1.2], [s + 0.7, y + 0.8, l - 4.4], [s - 0.7, y + 0.8, l - 4.4]], 0x6fb0ee, V(0, 1, 0));
    face(to, [[s - 0.75, y + 4.4, l + 1.2], [s - 0.75, y + 3.6, l + 1.2], [s - 0.75, y + 0.5, l - 4.4], [s - 0.75, y + 1.1, l - 4.4]], 0x2a6fc0, dir(-1, 0));
  }
  // rive du fond : quais de brique de part et d'autre d'une ouverture
  for (const [l0, l1] of [[-52, -18], [14, 46]] as const) {
    const y = waterY(351);
    block(to, 351, 354.5, y - 0.4, y + 2.1, l0, l1, 0x7b534c, COPING, 'brick');
    block(to, 354, 358, y + 2.1, y + 4.6, l0 + 5, l1 - 5, 0xe4ddcf, 0x7b4a40);
  }
}

/** Promeneurs, couvertures de pique-nique et corbeilles couleur rouille. */
function meadow(t: Site, to: Mass, block: Block, face: FaceOf, groundY: (s: number, l: number) => number, rnd: () => number): void {
  for (const [s, l, a] of [[221, 9, 0.4], [222.2, 10, 3.6], [229, -28, 2], [228, 29, 5], [231, -8, 1.2], [231.6, -6.6, 4.1], [233, 1, 0.2], [225, -46, 3], [229, 52, 1], [250.5, -6, 0.3], [251, 7.4, 1.9], [221, -22, 5.2]] as const) {
    const [x, z] = park(s, l);
    t.person(x, z, a, s > QUAY.foot ? QUAY.y : groundY(s, l));
  }
  for (const [s, l] of [[222, 26], [230, -9], [236, -7], [238, 5], [226, -34], [234.8, 32], [223, 40], [236.5, -36], [228.5, 2]] as const) {
    const y = groundY(s, l) + 0.09;
    const c = [0xc8483c, 0x4f86b8, 0xe8dfc8, 0xe3b23c][Math.floor(rnd() * 4)];
    face(to, [[s - 1, groundY(s - 1, l) + 0.09, l - 1.3], [s + 1, groundY(s + 1, l) + 0.09, l - 1.3], [s + 1, groundY(s + 1, l) + 0.09, l + 1.3], [s - 1, groundY(s - 1, l) + 0.09, l + 1.3]], c, UP);
    for (const o of [-0.7, 0.6]) {
      const cloth = [0xf0ede4, 0x37506f, 0xb8443a, 0x6f8f3c][Math.floor(rnd() * 4)];
      block(to, s - 0.25, s + 0.25, y, y + 0.72, l + o - 0.28, l + o + 0.28, cloth);
      block(to, s - 0.16, s + 0.16, y + 0.72, y + 1.06, l + o - 0.16, l + o + 0.16, 0xd9a882, 0x54392a);
      block(to, s - 0.95, s - 0.2, y, y + 0.22, l + o - 0.2, l + o + 0.2, 0x3a3f47);
    }
  }
  for (const [s, l] of [[229, -5], [221, 34], [222, -33], [233, 36], [236, 8]] as const) {
    const y = groundY(s, l);
    const ring = (r: number, h: number): Q[] => [[s - r, y + h, l - r], [s + r, y + h, l - r], [s + r, y + h, l + r], [s - r, y + h, l + r]];
    const [a, b] = [ring(0.4, 0), ring(0.65, 1.1)];
    for (let i = 0; i < 4; i++) face(to, [a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]], 0xa8452c, V(...out(i)));
    face(to, b, 0x5a2a1e, UP);
  }
}
/** Normale des quatre côtés d'une corbeille (−l, +s, +l, −s). */
const out = (i: number): [number, number, number] => {
  const [s, l] = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const)[i];
  return [AX[0] * s + AL[0] * l, 0, AX[1] * s + AL[1] * l];
};

/** Grand carré de sol plat : remplacé par quatre pans autour de l'emprise. */
function cutGround(track: BuiltTrack): Mass {
  const p = (track.root.getObjectByName('terrain') as THREE.Mesh).geometry.getAttribute('position') as THREE.BufferAttribute;
  const from = p.count - 6;
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (let i = from; i < p.count; i++) box.expandByPoint(v.fromBufferAttribute(p, i));
  const { min, max } = box;
  for (let i = from; i < p.count; i++) p.setXYZ(i, 0, min.y, 0);
  const outer = [V(min.x, min.y, min.z), V(max.x, min.y, min.z), V(max.x, min.y, max.z), V(min.x, min.y, max.z)];
  const { s0, s1, half } = FIELD;
  const hole = ([[s0, half], [s1, half], [s1, -half], [s0, -half]] as const).map(([s, l]) => park(s, l)).map(([x, z]) => V(x, min.y, z));
  const m = new Mass();
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    m.poly([outer[i], outer[j], hole[j]], 0x6c6b38, UP, 'rough');
    m.poly([outer[i], hole[j], hole[i]], 0x6c6b38, UP, 'rough');
  }
  return m;
}

/** Le point (monde) est-il dans la clairière ? */
export const clearing = (x: number, z: number): boolean => inClearing(...toPark(x, z));
