/** Nuit au Lou-vroum — salles du second demi-tour : salle bleu nuit, passage dérobé, fossé et donjon, cour des sculptures. */
import * as THREE from 'three';
import { C, MU, Room, V, frame, isDay, lit, type WallLook } from './kit';
import { BLUE, COURT, DITCH, FLOOR_Y, KEEP, MOAT, MOAT_Y, PORTRAIT, SECRET, TERRACES } from './layout';
import type { Hanging } from './paintings';
import { banner, bench, chandelier, verge, type Site } from './rooms';
import { bust, facing, horse, sphinx, toga, vase } from './statues';

export function buildBlue(site: Site, art: Hanging): Room {
  const r = new Room('bleue', BLUE);
  const { x0, x1, z0, z1 } = BLUE;
  const look: WallLook = { base: MU.woodDark, body: MU.navyLight, high: 0x274a9c, trim: MU.gold };
  const top = 32;
  r.slab(BLUE, FLOOR_Y - 0.06, 4, isDay() ? [0xf3dcb4, 0xe6cb9e] : [0xb48c5e, 0xa57e52], { skip: site.clear });
  r.slab(BLUE, top, 9, isDay() ? [0xbfe6fb, 0xffffff] : [0x3557ab, 0x2c4a97], { down: true });
  r.wall('x', z0, x0, x1, FLOOR_Y, top, look, [{ a: -191.4, b: -168.6, top: 10 }]);
  r.wall('x', z1, x0, x1, FLOOR_Y, top, look);
  r.wall('z', x0, z0, z1, FLOOR_Y, top, look);
  r.wall('z', x1, z0, z1, FLOOR_Y, top, look, [site.secretBlue, { a: 152.4, b: 176, top: 12 }]);
  // l'immense toile, au-dessus de la porte
  art.giant(r, -180, 21.2, z0 + 0.4, 0, 28, 17.5);
  // le minuscule portrait, seul sur son grand panneau, sous un projecteur
  const [px, pz] = PORTRAIT;
  r.solid.box(px, FLOOR_Y, pz, 11, 10.5, 1, isDay() ? 0xffffff : MU.navyDark);
  r.solid.box(px, FLOOR_Y + 10.5, pz, 11.6, 0.6, 1.4, MU.gold);
  r.solid.box(px, FLOOR_Y, pz + 0.8, 11.6, 0.4, 1.6, MU.gold);
  if (!isDay()) {
    // le jour, il parle : portrait et bulle dans `gala.ts`
    art.hang(r, 0, px, FLOOR_Y + 6.7, pz + 0.7, 0, 2.2, 2.2, 0.3);
    art.sign(r, 1, px, FLOOR_Y + 9.5, pz + 0.7, 0, 8);
    r.glow.prim('ring', px, FLOOR_Y + 6.7, pz + 0.62, 2.3, 2.3, 1, MU.lampHot);
  }
  r.shaft(px, FLOOR_Y + 4.4, pz + 1.4, 2.6, 22, 0.4, 0xfff0c0, 0.2);
  r.pool(px, FLOOR_Y + 0.06, pz + 5, 7, 0xfff0c0, 0.55);
  // cordon, puis la foule de statues qui se photographient avec lui
  for (let i = 0; i < 6; i++) {
    const x = px - 6 + i * 2.6;
    r.solid.cyl(x, FLOOR_Y, pz + 4.5, 0.14, 1.2, MU.gold, undefined, 6);
    if (i < 5) r.solid.beam(V(x, FLOOR_Y + 1.1, pz + 4.5), V(x + 2.6, FLOOR_Y + 1.1, pz + 4.5), 0.14, MU.velvet);
  }
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 5 - (row === 2 ? 1 : 0); i++) {
      const x = px - 5.4 + i * 3.4 + (row % 2) * 1.2;
      const z = pz + 8 + row * 4.6;
      toga(r.solid, frame(x, FLOOR_Y, z, facing([x, z], PORTRAIT), 0.9 + ((i * 7 + row * 3) % 4) * 0.08), (i + row) % 3 !== 2, r.glow, [MU.marble, 0xe8d3b0, 0xc9d3da][(i + row * 2) % 3]);
    }
  // sur l'autre rive, tous les bustes tournent la tête du même côté
  for (let i = 0; i < 7; i++) {
    const [x, z] = [x0 + 3.5, 30 + i * 12] as const;
    bust(r.solid, frame(x, FLOOR_Y, z, facing([x, z], PORTRAIT), 1.5));
  }
  let k = 1;
  for (let z = 26; z < 186; z += 18) art.hang(r, k++, x0 + 0.35, 13.5, z, Math.PI / 2, 9.4);
  for (let z = 20; z < 86; z += 18) art.hang(r, (k += 3), x1 - 0.35, 14, z, -Math.PI / 2, 9.4);
  for (const x of [-204, -186, -168]) art.hang(r, k++, x, 13.5, z1 - 0.4, Math.PI, 9.4);
  for (const [x, z] of [[-206, 118], [-206, 146], [-160, 182], [-156, 88]] as const) bench(r, x, FLOOR_Y, z, Math.PI / 2, MU.navy);
  for (const z of [150, 92, 30]) chandelier(r, -181, 20, z, 2.4, 12);
  for (let i = 0; i < 34 && !isDay(); i++) r.glow.prim('plane', x0 + 5 + ((i * 37) % 56), top - 0.1, z0 + 8 + ((i * 61) % 168), 0.9, 0.9, 1, i % 3 ? MU.goldPale : MU.white, i, undefined, Math.PI / 2);
  return r;
}

/** Couloir dérobé : sol, murs de pierre et veilleuses le long du raccourci (il relie deux salles, hors de leurs murs). */
export function secretInto(r: Room, path: readonly THREE.Vector3[], site: Site): void {
  const w = SECRET.half + 0.7;
  const n = path.length;
  const L: THREE.Vector3[] = [];
  const R: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const t = path[Math.min(n - 1, i + 1)].clone().sub(path[Math.max(0, i - 1)]).setY(0).normalize();
    L.push(V(path[i].x + t.z * w, FLOOR_Y, path[i].z - t.x * w));
    R.push(V(path[i].x - t.z * w, FLOOR_Y, path[i].z + t.x * w));
  }
  const inside = (p: THREE.Vector3): boolean => p.z < 151 && p.x > -149;
  const up = (p: THREE.Vector3, h: number): THREE.Vector3 => V(p.x, FLOOR_Y + h, p.z);
  const tone = [C(0xc79a68), C(0xb98b58)];
  const wall = C(0x8a5a86);
  const wallTop = C(0xb87aa8);
  for (let i = 0; i + 1 < n; i++) {
    const mid = path[i].clone().lerp(path[i + 1], 0.5);
    if (inside(mid) || inside(L[i]) || inside(R[i + 1])) r.shell.quad(up(L[i], 0.02), up(L[i + 1], 0.02), up(R[i + 1], 0.02), up(R[i], 0.02), up(mid, 5), tone[i % 2]);
    for (const side of [L, R]) {
      if (!inside(side[i]) && !inside(side[i + 1])) continue;
      r.shell.quad(up(side[i], 0), up(side[i + 1], 0), up(side[i + 1], 6), up(side[i], 6), up(mid, 2), wall, wall, wallTop, wallTop);
      const m = side[i].clone().lerp(side[i + 1], 0.5).lerp(mid, 0.08);
      r.glow.prim('dome', m.x, FLOOR_Y + 3.4, m.z, 0.35, 0.5, 0.35, MU.lampHot);
    }
    if (inside(mid)) r.shell.quad(up(L[i], 6), up(L[i + 1], 6), up(R[i + 1], 6), up(R[i], 6), up(mid, 0), C(0x6d4a72));
  }
  // le tableau-porte, grand ouvert contre le mur de la galerie
  const x = site.secretGallery.b + 0.6;
  r.solid.box(x + 0.2, FLOOR_Y + 0.3, 151.6, 0.4, 6.6, 3, MU.gold);
}

const ROCK: WallLook = { base: 0x6e6250, body: 0xa89878, high: 0x7f7260, trim: 0x8d8068 };
function torch(r: Room, x: number, y: number, z: number): void {
  if (isDay()) {
    // le jour : un bouquet à la place de la flamme
    r.solid.cone(x, y - 1.1, z, 0.4, 1.3, MU.white, undefined, true);
    r.solid.prim('cone4', x, y + 0.6, z, 0.7, 1.1, 0.7, MU.green, 0, undefined, Math.PI);
    [0xff7f9a, 0xffd45c, 0xffffff].forEach((c, i) => r.solid.prim('box', x + 0.36 * Math.cos(i * 2.1), y + 1.2, z + 0.36 * Math.sin(i * 2.1), 0.5, 0.5, 0.5, c, i));
    return;
  }
  r.solid.cone(x, y - 1.1, z, 0.35, 1.2, MU.woodDark);
  r.solid.cyl(x, y, z, 0.4, 0.25, MU.black, undefined, 6);
  r.glow.prim('cone8', x, y + 0.95, z, 0.42, 1.5, 0.42, 0xff9a2e);
  r.glow.prim('cone4', x, y + 0.8, z, 0.24, 1, 0.24, 0xfff0a0);
}

export function buildDitch(site: Site): Room {
  const r = new Room('fosse', DITCH);
  const { x0, x1, z0, z1 } = DITCH;
  const i0 = site.at(-180, z1);
  const i1 = site.at(-180, z0);
  for (const s of [1, -1] as const) verge(r, site, i0, i1, s, 14, isDay() ? 0xe2d2ae : 0x8a7a62);
  r.wall('x', z0, x0, x1, 9.5, 17.5, ROCK);
  r.wall('z', x0, z0, z1, MOAT_Y - 1, 13, ROCK);
  r.wall('z', x1, z0, z1, MOAT_Y - 1, 13, ROCK);
  r.vault('z', -180, 14, z0, z1, 13, 4, 6, (k, i) => ((k + i) % 2 ? (isDay() ? 0xfaefd4 : 0x9c8c70) : isDay() ? 0xeedcb4 : 0x8a7b62));
  for (let i = 0; i < 5; i++) {
    const z = z0 + 6 + i * 11;
    for (const s of [-1, 1]) {
      const y = site.spline.py[site.at(-180, z)];
      r.solid.box(-180 + s * 13.6, y - 1, z, 1.4, 15, 1.8, 0xb5a585);
      if (i < 4) torch(r, -180 + s * 12.9, y + 4.5, z + 5.5);
    }
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * Math.PI;
      const a1 = ((k + 1) / 8) * Math.PI;
      r.solid.beam(V(-180 - 13.6 * Math.cos(a0), 13 + 3.6 * Math.sin(a0), z), V(-180 - 13.6 * Math.cos(a1), 13 + 3.6 * Math.sin(a1), z), 1, 0xb5a585);
    }
  }
  return r;
}

export const KEEP_TOP = 7;
export function buildMoat(site: Site): Room {
  const r = new Room('donjon', MOAT);
  const { x0, x1, z0, z1 } = MOAT;
  const top = 16;
  r.slab(MOAT, MOAT_Y - 0.06, 4, isDay() ? [0xeadbb8, 0xddcba2] : [0x8f8068, 0x80725c], { skip: site.clear });
  r.wall('z', x0, z0, z1, MOAT_Y, top, ROCK);
  r.wall('z', x1, z0, z1, MOAT_Y, top, ROCK);
  r.wall('x', z0, x0, x1, MOAT_Y, top, ROCK);
  r.wall('x', z1, x0, x1, MOAT_Y, top, ROCK, [{ a: -191.6, b: -168.4, top: 9 }, { a: -131.5, b: -108.5, top: 13.6 }]);
  r.slab(MOAT, top, 10, isDay() ? [0xfff6e0, 0xf3e3bf] : [0x74674f, 0x685c48], { down: true });
  for (let x = x0 + 8; x < x1; x += 14) r.solid.box(x, top - 1, (z0 + z1) / 2, 1.4, 1.2, z1 - z0, MU.woodDark);
  // donjon : assises de pierre en damier, fruit à la base, créneaux
  const [kx, kz] = KEEP.c;
  const tones = [0xd2c09a, 0xbfae8a, 0xb0a07e].map(C);
  const N = 28;
  const rows = 8;
  const rad = (j: number): number => KEEP.r + (j < 2 ? (2 - j) * 0.9 : 0);
  const P = (i: number, j: number): THREE.Vector3 => {
    const a = (i / N) * Math.PI * 2;
    return V(kx + rad(j) * Math.cos(a), MOAT_Y - 0.1 + ((KEEP_TOP - MOAT_Y) * j) / rows, kz + rad(j) * Math.sin(a));
  };
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < N; i++) {
      const c = tones[(i * 2 + j * 3 + ((i * j) % 2)) % 3];
      const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)] as const;
      const out = q[0].clone().sub(V(kx, q[0].y, kz)).multiplyScalar(3).add(V(kx, q[0].y, kz));
      const l = lit(c, kx + (q[0].x - kx) * 1.5, kz + (q[0].z - kz) * 1.5, 'donjon', 1.15);
      r.shell.quad(q[0], q[1], q[2], q[3], out, l);
    }
  r.solid.cyl(kx, KEEP_TOP - 0.3, kz, KEEP.r + 0.7, 0.8, 0xb5a585);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    r.solid.box(kx + KEEP.r * Math.cos(a), KEEP_TOP + 0.4, kz + KEEP.r * Math.sin(a), 1.4, 2, 2.6, 0xc4b390, -a);
    if (i % 2 === 0) {
      torch(r, kx + (KEEP.r + 0.9) * Math.cos(a), 1.6, kz + (KEEP.r + 0.9) * Math.sin(a));
      r.solid.box(kx + (KEEP.r + 0.02) * Math.cos(a + 0.2), 3, kz + (KEEP.r + 0.02) * Math.sin(a + 0.2), 0.2, 2.4, 0.5, MU.black, -a - 0.2);
    }
  }
  for (let k = 0; k < 7; k++) {
    const a = Math.PI + (k * Math.PI) / 6;
    r.pool(kx + 42 * Math.cos(a), MOAT_Y + 0.05, kz + 42 * Math.sin(a), 6, 0xffa04f, 0.45);
    torch(r, kx + 43 * Math.cos(a), MOAT_Y + 4, kz + 43 * Math.sin(a));
    r.solid.cyl(kx + 43 * Math.cos(a), MOAT_Y, kz + 43 * Math.sin(a), 0.25, 3, MU.woodDark, undefined, 6);
  }
  for (let i = 0; i < 6; i++) banner(r, x0 + 14 + i * 16.4, 10, z0 + 0.4, 0, i % 2 ? MU.velvet : MU.navyLight);
  for (const z of [-112, -92, -72]) {
    banner(r, x0 + 0.4, 10, z, Math.PI / 2, z === -92 ? MU.velvet : MU.navyLight);
    banner(r, x1 - 0.4, 10, z, -Math.PI / 2, z === -92 ? MU.velvet : MU.navyLight);
  }
  for (const [x, z, a] of [[-150, -48, Math.PI], [-162, -49, 2.8], [-138, -49, -2.8]] as const) sphinx(r.solid, frame(x, MOAT_Y, z, a, 1.3));
  // panneaux de virage dorés sur le mur extérieur
  for (let k = 0; k < 9; k++) {
    const a = Math.PI + ((k + 0.5) * Math.PI) / 9;
    const m = frame(kx + 41 * Math.cos(a), MOAT_Y, kz + 41 * Math.sin(a), Math.atan2(-Math.cos(a), -Math.sin(a)));
    r.solid.box(0, 1.2, 0, 4.4, 2.4, 0.3, MU.black, 0, m);
    r.glow.prim('box', 0.35, 2.7, 0.2, 1.9, 0.45, 0.1, 0xffc23d, 0, m, 0, 0.7);
    r.glow.prim('box', 0.35, 2, 0.2, 1.9, 0.45, 0.1, 0xffc23d, 0, m, 0, -0.7);
  }
  return r;
}

export function buildCourt(site: Site): Room {
  const r = new Room('cour', COURT);
  const { x0, x1, z0, z1 } = COURT;
  const look: WallLook = { base: MU.stoneDark, body: 0xe2d6bd, high: 0xc9d2de, trim: MU.marble };
  const top = 17;
  const edges = [-34, -5, 35, z1];
  for (const s of [1, -1] as const) verge(r, site, site.at(-120, z0), site.at(-120, -34), s, 25.8, 0xb8bcc8);
  TERRACES.forEach((y, i) => {
    // la piste (murets compris) couvre le milieu : une dalle y dépasserait au bord de chaque terrasse
    for (const [a, b] of [[x0, -130.3], [-109.7, x1]] as const) r.slab({ x0: a, x1: b, z0: edges[i], z1: edges[i + 1] }, y - 0.06, 4, isDay() ? [0xfaf6ec, 0xe9e3d4] : [0xc4c8d2, 0xb2b7c4]);
    if (i === 2) return;
    for (const [a, b] of [[x0, -130.5], [-109.5, x1]] as const) {
      const z = edges[i + 1];
      const c = C(MU.marble);
      r.shell.quad(V(a, y - 1.4, z), V(b, y - 1.4, z), V(b, y - 0.05, z), V(a, y - 0.05, z), V(a, y, z + 9), c);
      // balustrade
      r.solid.box((a + b) / 2, y + 0.9, z - 0.4, b - a, 0.25, 0.5, MU.marble);
      for (let x = a + 0.7; x < b; x += 1.7) r.solid.box(x, y, z - 0.4, 0.4, 0.95, 0.4, MU.marbleShade);
    }
  });
  r.wall('x', z0, x0, x1, MOAT_Y, top + 11.5, look, [{ a: -131.5, b: -108.5, top: 13.6 }]);
  r.wall('x', z1, x0, x1, 0, top + 11.5, look, [{ a: -131.4, b: -108.6, top: 9 }]);
  r.wall('z', x0, z0, z1, MOAT_Y, top, look);
  r.wall('z', x1, z0, z1, MOAT_Y, top, look);
  const bays = 12;
  r.vault('z', -120, 26, z0, z1, top, 11, bays, (k) => (k === 0 || k === 7 ? 0xb9c6d8 : null), 0x35539c);
  const B = (z1 - z0) / bays;
  for (let i = 0; i <= bays; i++)
    for (let k = 0; k < 8; k++) {
      const p = (kk: number): THREE.Vector3 => V(-120 - 25.7 * Math.cos((kk / 8) * Math.PI), top + 10.7 * Math.sin((kk / 8) * Math.PI), z0 + i * B);
      r.solid.beam(p(k), p(k + 1), 0.5, 0xdfe8f2);
    }
  for (let k = 1; k < 8; k++) r.solid.beam(V(-120 - 25.6 * Math.cos((k / 8) * Math.PI), top + 10.6 * Math.sin((k / 8) * Math.PI), z0), V(-120 - 25.6 * Math.cos((k / 8) * Math.PI), top + 10.6 * Math.sin((k / 8) * Math.PI), z1), 0.35, 0xdfe8f2);
  // arcades : grandes baies allumées
  for (let i = 0; i < bays; i++) {
    const z = z0 + (i + 0.5) * B;
    for (const s of [-1, 1]) {
      const x = s < 0 ? x0 : x1;
      r.solid.box(x - s * 0.3, 0, z - B / 2, 0.8, top, 1.3, MU.marble);
      r.pane(V(x - s * 0.3, 10.6, z), V(-s, 0, 0), V(0, 0, 1), 5, 7.4, i % 3 === 1 ? MU.nightLight : 0xffe0a0);
      r.solid.box(x - s * 0.25, 6.4, z, 0.5, 0.5, 6.4, MU.marbleShade);
    }
  }
  const S = (fn: (m: THREE.Matrix4) => void, x: number, y: number, z: number, ry: number, s: number): void => {
    fn(frame(x, y, z, ry, s));
    r.pool(x, y + 0.05, z, 4.6 * s, 0xe9f0ff, 0.4);
  };
  const [a, b, c] = TERRACES;
  S((m) => horse(r.solid, m), -137.5, a, -20, 0.5, 1.15);
  S((m) => horse(r.solid, m), -102.5, a, -20, -0.5, 1.15);
  S((m) => toga(r.solid, m, false), -136, b, 8, 1.2, 1.7);
  if (!isDay()) S((m) => horse(r.solid, m), -137.5, c, 62, 2.6, 1.15); // le jour : la sculpture en fromage
  S((m) => vase(r.solid, m), -104, b, 6, 0, 1.8);
  S((m) => toga(r.solid, m, false), -103, b, 24, -1.2, 1.7);
  S((m) => vase(r.solid, m), -137, b, 26, 0, 1.8);
  S((m) => sphinx(r.solid, m), -103, c, 48, -0.4, 1.3);
  S((m) => toga(r.solid, m, false), -103, c, 72, -1.4, 1.7);
  S((m) => bust(r.solid, m), -137, c, 44, 1.2, 1.7);
  for (const [x, y, z] of [[-142, a, -32], [-98, a, -8], [-142, b, 16], [-98, b, 32], [-142, c, 80], [-98, c, 84], [-98, c, 60]] as const) {
    r.solid.box(x, y, z, 2.4, 1.6, 2.4, MU.white);
    r.solid.dome(x, y + 3.2, z, 1.9, 2, MU.green);
    r.solid.cyl(x, y + 1.4, z, 0.25, 2, MU.wood, undefined, 6);
  }
  return r;
}
