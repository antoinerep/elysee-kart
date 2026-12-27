import { FROM, TO } from './parc';
/**
 * Saint-Quentin : la rue. Trottoirs, bouches des rues voisines derrière leurs barrières, rond-point, parvis et parking,
 * stationnement, lampadaires, poteaux de bois, chantier et clins d'œil.
 */
import * as THREE from 'three';
import type { Steps } from '../../../core/steps';
import { mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { carveWalls } from '../../shortcutHints';
import { Face, PAL } from '../caventou/kit';
import { FINAL, ISLAND, real, ROUNDABOUTS, turn, type P2 } from './layout';
import { yellowKerb } from './maison';
import { JARDIN, PARVIS } from './quartiers';
import { PARC } from './parc';
import { BACK_STREETS, CROSS_STREETS, type SideStreet } from './rues';
import { inside, PLAZA, toPath, wallRuns, type Ville } from './ville';

const V = (p: P2, y = 0): THREE.Vector3 => new THREE.Vector3(p[0], y, p[1]);
const CARS = [0xe8e8e6, 0x8f979e, 0x2f343a, 0x9e2b2b, 0x2f4f7d, 0xc9c2b2, 0x5d6b58, 0xd8d9da, 0xb5742f];

/** Barrière basse à claire-voie, rouge et blanche, vue des deux côtés. */
function barrier(t: Ville, line: readonly P2[]): void {
  t.mass.keep(() => {
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i], line[i + 1]];
      const f = Face.on(t.mass, a, b, [a[0] + b[1] - a[1], a[1] - b[0] + a[0]]);
      const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (const q of [f, new Face(t.mass, f.p(0, 0, -0.03), f.t, f.n.clone().negate())]) {
        q.rect(0, w, 0.74, 0.92, 0, i % 2 ? 0xd1392f : 0xf3f2ee);
        q.rect(0, w, 0.4, 0.52, 0, i % 2 ? 0xf3f2ee : 0xd1392f);
        q.rect(-0.05, 0.05, 0, 0.98, 0.02, PAL.grey);
      }
    }
  });
}

/** Bande de `w0` à `w1` le long d'une ligne brisée. */
function band(t: Ville, pts: readonly P2[], w0: number, w1: number, y: number, color: number): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n: P2 = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    const p = (q: P2, w: number): P2 => [q[0] + n[0] * w, q[1] + n[1] * w];
    t.flat([p(a, w0), p(b, w0), p(b, w1), p(a, w1)], y, color);
  }
}

const inPark = (st: SideStreet): boolean => st.pts.every(([x, z]) => inside(x, z, PARC));

/** Arbre taillé du boulevard : tronc nu, houppe étroite et dressée, trois masses irrégulières. */
function charme(t: Ville, x: number, z: number, k: number): void {
  t.mass.tube(V([x, z]), V([x, z], 2.7), 0.17, 0x7a6650, 6, 0.13);
  const h = 1 + (k % 4) * 0.06;
  for (const [dx, y, dz, r, up, c] of [[0, 3.4, 0, 1.25, 1.5, 0x5f7a3a], [0.4, 4.7, -0.3, 1, 1.4, 0x6d8a42], [-0.35, 4.5, 0.4, 0.95, 1.7, 0x567035]] as const)
    t.mass.add(new THREE.IcosahedronGeometry(1, 1), new THREE.Matrix4().makeRotationY(k * 1.7 + y).scale(new THREE.Vector3(r, up * h, r)).setPosition(x + dx, y * h, z + dz), c);
}

export function* buildMobilier(t: Ville, track: BuiltTrack): Steps<void> {
  const rnd = mulberry32(422);
  const len = t.spline.length;

  // ---- rues voisines : chaussée, trottoirs, voitures garées
  for (const [k, st] of [...CROSS_STREETS, ...BACK_STREETS].entries()) {
    if (inPark(st)) continue;
    band(t, st.pts, -3.6, 3.6, -0.03, 0x595c61);
    if (k >= CROSS_STREETS.length) continue;
    for (const s of [-1, 1]) band(t, st.pts, s < 0 ? -6.2 : 3.6, s < 0 ? -3.6 : 6.2, -0.02, 0xa29d92);
    for (let i = 0; i + 1 < st.pts.length; i++) {
      const [a, b] = [st.pts[i], st.pts[i + 1]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const d: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      for (let u = 4 + rnd() * 6; u < l - 3; u += 5.6 + rnd() * 9) {
        const s = rnd() < 0.5 ? -1 : 1;
        const [x, z] = [a[0] + d[0] * u - d[1] * s * 3.2, a[1] + d[1] * u + d[0] * s * 3.2];
        const r = t.toTrack(x, z);
        if (r > 11 && r < 62 && toPath(x, z, t.lane) > 7) t.cars.push({ x, z, yaw: Math.atan2(d[0] * s, d[1] * s), color: CARS[Math.floor(rnd() * CARS.length)] });
      }
    }
  }
  yield;
  // bouches : tout ce qui, sur la limite de la piste, tombe dans l'axe d'une rue voisine
  const roads = CROSS_STREETS.filter((s) => !inPark(s));
  const [kx, kz] = ROUNDABOUTS.crommelin.at;
  const runs = wallRuns(t, (x, z) => {
    if (inside(x, z, PARC) && t.toTrack(x, z) > 0 && roads.every((s) => toPath(x, z, s.pts) > 5.6)) return false;
    if (toPath(x, z, t.lane) < 7) return false;
    const c = Math.hypot(x - kx, z - kz);
    if (c > ISLAND + 2 && c < 21) return true;
    return roads.some((s) => toPath(x, z, s.pts) < 5.6);
  });
  const front = (x: number, z: number): boolean => {
    const [dx, dz] = [x - turn('mulot')[0], z - turn('mulot')[1]];
    return dx * FINAL[0] + dz * FINAL[1] > -5 && Math.abs(-dx * FINAL[1] + dz * FINAL[0]) < 11 && dx * FINAL[0] + dz * FINAL[1] < 6;
  };
  const kerb = wallRuns(t, front);
  for (const r of [...runs, ...kerb]) {
    carveWalls(track, r.map((p) => V(p)), 1.15);
    yield;
  }
  for (const r of runs) {
    // la maison jaune reste dégagée : pas de barrière devant elle
    let part: P2[] = [];
    for (const p of [...r, null]) {
      if (p && !front(p[0], p[1])) part.push(p);
      else {
        if (part.length > 1) barrier(t, part.filter((_, i) => i % 2 === 0 || i === part.length - 1));
        part = [];
      }
    }
  }
  for (const r of kerb) yellowKerb(t, r);
  yield;

  // ---- trottoirs le long de la piste
  const bare = (p: P2): boolean => inside(p[0], p[1], PARC) || toPath(p[0], p[1], t.lane) < 6 || roads.some((s) => toPath(p[0], p[1], s.pts) < 3.6) || Math.hypot(p[0] - kx, p[1] - kz) < 21;
  for (const side of [-1, 1]) for (let s = 0; s < len; s += 3) {
    const q = [t.at(s, side * 7.4), t.at(s + 3, side * 7.4), t.at(s + 3, side * 13.2), t.at(s, side * 13.2)];
    if (q.some(bare)) continue;
    if (t.toTrack(...q[2]) < 11 || t.toTrack(...q[3]) < 11) continue;
    t.flat(q, -0.025, 0x9c978d);
  }
  yield;

  // ---- rond-point : anneau complet, îlot planté, totem de flèches contradictoires
  t.disc(kx, kz, PLAZA, -0.03, 0x9c978d);
  t.disc(kx, kz, 21, -0.015, 0x62656a);
  t.disc(kx, kz, ISLAND, 0.02, 0x6f9d49);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * 6.283;
    t.bush(kx + 5.6 * Math.cos(a), 0.3, kz + 5.6 * Math.sin(a), 0.7, 0.55, 0.7, [0xd9483f, 0xf2c53d, 0xe88bb0, 0x4f7f3c][k % 4]);
  }
  t.mass.keep(() => {
    t.mass.tube(V([kx, kz]), V([kx, kz], 6.6), 0.13, 0x596069, 7);
    const col = [0x2466b0, 0xf4f1e6, 0x2f8a55, 0xf2b22e, 0x2466b0, 0xf4f1e6, 0xd1392f];
    col.forEach((c, k) => {
      const yaw = k * 2.3 + 0.4;
      const f = new Face(t.mass, new THREE.Vector3(kx, 2.5 + k * 0.58, kz), new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)));
      for (const q of [f, new Face(t.mass, f.p(0, 0, -0.06), f.t, f.n.clone().negate())]) {
        q.shape([[-0.6, 0], [1.5, 0], [1.95, 0.23], [1.5, 0.46], [-0.6, 0.46]], 0.15, c);
        const ink = c === 0xf4f1e6 || c === 0xf2b22e ? 0x23262b : 0xf8f8f4;
        q.shape([[-0.3, 0.18], [1, 0.18], [1, 0.08], [1.4, 0.23], [1, 0.38], [1, 0.28], [-0.3, 0.28]], 0.16, ink);
      }
    });
  });
  yield;

  // ---- parvis, parking et jardins au sud de la basilique
  t.flat([PARVIS[7], PARVIS[0], PARVIS[1], PARVIS[2]], -0.02, 0xc2b9a5);
  t.flat([PARVIS[2], PARVIS[3], PARVIS[4], PARVIS[5], PARVIS[6], PARVIS[7]], -0.02, 0x6b6e72);
  for (let i = 0; i < JARDIN.length - 2; i++) t.flat([JARDIN[0], JARDIN[i + 1], JARDIN[i + 2]], -0.02, 0x74a24a);
  // stationnement du parking, de part et d'autre de l'allée du raccourci
  const lane = t.lane;
  let u = 0;
  for (let i = 0; i + 1 < lane.length; i++) {
    const [a, b] = [lane[i], lane[i + 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const d: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    u += l;
    if (u < 2.9) continue;
    u = 0;
    for (const s of [-1, 1]) {
      const [x, z] = [a[0] - d[1] * s * 8.2, a[1] + d[0] * s * 8.2];
      const all: P2[] = [-2.6, 0, 2.6].map((k) => [x - d[1] * k, z + d[0] * k] as const);
      if (all.some(([p, q]) => t.toTrack(p, q) < 10 || toPath(p, q, lane) < 5.4 || t.built.some((o) => inside(p, q, o.poly))) || !inside(x, z, PARVIS)) continue;
      const e: P2 = [x - (d[1] * s * 2.6 + d[0] * 1.4), z + (d[0] * s * 2.6 - d[1] * 1.4)];
      const g: P2 = [x + (d[1] * s * 2.6 - d[0] * 1.4), z - (d[0] * s * 2.6 + d[1] * 1.4)];
      t.flat([e, g, [g[0] + d[0] * 0.12, g[1] + d[1] * 0.12], [e[0] + d[0] * 0.12, e[1] + d[1] * 0.12]], 0.0, 0xf0efe9);
      if (rnd() < 0.72) t.cars.push({ x, z, yaw: Math.atan2(d[1] * s, -d[0] * s), color: CARS[Math.floor(rnd() * CARS.length)] });
    }
  }
  // le reste du parking, le parvis et le jardin : places marquées, pins et banquettes, arbres
  const clear = (x: number, z: number, r: number, zone: readonly P2[]): boolean =>
    [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([i, j]) => inside(x + i, z + j, zone) && !t.built.some((o) => inside(x + i, z + j, o.poly))) &&
    t.toTrack(x, z) > 9 + r && toPath(x, z, lane) > 5 + r && !roads.some((q) => toPath(x, z, q.pts) < 4.5 + r);
  const forecourt = [PARVIS[7], PARVIS[0], PARVIS[1], PARVIS[2]];
  const park = [PARVIS[2], PARVIS[3], PARVIS[4], PARVIS[5], PARVIS[6], PARVIS[7]];
  const grid = (zone: readonly P2[], du: number, dv: number, r: number, put: (x: number, z: number, k: number, yaw: number) => void): void => {
    const [o, e] = [PARVIS[7], PARVIS[6]];
    const l = Math.hypot(e[0] - o[0], e[1] - o[1]);
    const d: P2 = [(e[0] - o[0]) / l, (e[1] - o[1]) / l];
    let k = 0;
    for (let i = -90; i < 200; i += du) for (let j = -200; j < 200; j += dv) {
      const [x, z] = [o[0] + d[0] * i - d[1] * j, o[1] + d[1] * i + d[0] * j];
      if (clear(x, z, r, zone)) put(x, z, k++, Math.atan2(-d[1], d[0]));
    }
  };
  grid(park, 2.9, 12.5, 2.6, (x, z, k, yaw) => {
    if (t.cars.some((c) => Math.hypot(c.x - x, c.z - z) < 5)) return;
    if (k % 9 === 8) t.trees.push({ x, z, s: 0.8, yaw: k });
    else if (rnd() < 0.62) t.cars.push({ x, z, yaw, color: CARS[Math.floor(rnd() * CARS.length)] });
  });
  grid(forecourt, 9, 9, 2, (x, z, k, yaw) => {
    if (k % 3 === 0) t.trees.push({ x, z, s: 0.7, yaw: k });
    else {
      t.box(x, 0.3, z, 4.2, 0.6, 1.1, yaw, 0x4c7a3f);
      if (k % 3 === 1) t.box(x, 0.24, z + 1.6, 2.2, 0.48, 0.5, yaw, 0xd9d2c2);
    }
  });
  grid(JARDIN, 14, 12, 2.5, (x, z, k) => {
    if (k % 3 === 1) t.bush(x, 0.5, z, 1.7, 1, 1.4, 0x5f8a3e);
    else t.trees.push({ x: x + rnd() * 3 - 1.5, z: z + rnd() * 3 - 1.5, s: 0.9 + rnd() * 0.35, yaw: k });
  });
  // sous la fente entre chaussée et bas-côté, une bande de la teinte de la route : l'herbe n'y dessine plus de filet vert
  for (const [a, b, color] of [[t.s(turn('jacobinsBas')) - 6, t.s(turn('frereuse')) + 10, 0x62656a], [FROM * len - 14, TO * len + 8, 0xbfa97f]] as const)
    for (let s = a; s < b; s += 5) for (const k of [-1, 1]) t.flat([t.at(s, k * 4.4), t.at(s + 5, k * 4.4), t.at(s + 5, k * 6.1), t.at(s, k * 6.1)], -0.008, color);
  yield;

  // ---- boulevard : axe en pointillés
  for (let s = t.s(ROUNDABOUTS.crommelin.at) + 30; s < t.s(turn('parc')) - 24; s += 6) t.flat([t.at(s, -0.09), t.at(s + 2.6, -0.09), t.at(s + 2.6, 0.09), t.at(s, 0.09)], 0.045, 0xe9e9e4);
  // ---- boulevard : deux files de voitures garées, arbres taillés ; ailleurs, stationnement réel
  const row = (a: number, b: number, side: 1 | -1, lat: number, step: number, tree: boolean): void => {
    let k = 0;
    for (let s = a; s < b; s += step, k++) {
      const p = t.at(s, side * lat);
      if (t.toTrack(...p) < 8.4 || roads.some((r) => toPath(p[0], p[1], r.pts) < 6.5) || t.built.some((o) => inside(p[0], p[1], o.poly))) continue;
      if (tree && k % 3 === 2) charme(t, p[0], p[1], k);
      else if (rnd() < 0.8) t.cars.push({ x: p[0], z: p[1], yaw: t.yaw(s) + (side < 0 ? Math.PI : 0), color: CARS[Math.floor(rnd() * CARS.length)] });
    }
  };
  const b0 = t.s(ROUNDABOUTS.crommelin.at) + 26;
  const b1 = t.s(turn('parc')) - 22;
  row(b0, b1, -1, 8.9, 5.2, true);
  row(b0, t.s(real(110, 209)), 1, 8.9, 5.2, true);
  yield;

  // ---- lampadaires, poteaux de bois et fils de la rue du départ
  const dep = t.s(turn('depart')) + 24;
  const end = (t.s(turn('mulot')) + len - 34) % len;
  for (let s = 12; s < len; s += 34) {
    const side = Math.floor(s / 34) % 2 ? 1 : -1;
    const p = t.at(s, side * 8.05);
    if (bare(p) || (s > dep - 40 && s < end + 20) || Math.hypot(p[0] - turn('mulot')[0], p[1] - turn('mulot')[1]) < 32 || t.toTrack(...p) < 7.9) continue;
    t.lamps.push({ x: p[0], z: p[1], yaw: t.yaw(s) + (side > 0 ? -Math.PI / 2 : Math.PI / 2) });
  }
  let prev: P2 | null = null;
  for (let s = dep; s < end - 4; s += 23) {
    const p = t.at(s, -8.1);
    t.mass.tube(V(p), V(p, 7.6), 0.13, 0x7d6a52, 6, 0.09);
    if (prev) for (const y of [7.3, 6.8]) t.mass.tube(V(prev, y), V(p, y), 0.02, 0x2a2b2e, 3);
    prev = p;
  }

  // ---- chantier de la rue Albert Thomas : une personne travaille, quatre regardent
  const cs = t.s(turn('richelieu')) + (t.s(turn('florimond')) - t.s(turn('richelieu'))) * 0.42;
  const w = t.yaw(cs);
  const c0 = t.at(cs, -11.4);
  t.flat([t.at(cs - 7, -9), t.at(cs + 7, -9), t.at(cs + 7, -14.6), t.at(cs - 7, -14.6)], 0.0, 0xa98a5e);
  t.flat([t.at(cs - 1.4, -10.6), t.at(cs + 1.4, -10.6), t.at(cs + 1.4, -12.2), t.at(cs - 1.4, -12.2)], 0.02, 0x3c2f24);
  t.mass.add(new THREE.ConeGeometry(1.5, 1.4, 8), new THREE.Matrix4().setPosition(...t.atY(cs + 4.6, -12.6, 0.7)), 0xc79c5f);
  for (let k = -3; k <= 3; k++) {
    const p = t.at(cs + k * 2.2, -8.7);
    t.box(p[0], 0.55, p[1], 0.12, 0.3, 1.9, w, k % 2 ? 0xd1392f : 0xf3f2ee);
    t.box(p[0], 0.25, p[1], 0.3, 0.5, 0.1, w, 0x55585c);
  }
  t.people.push({ x: c0[0], z: c0[1], yaw: w + 1.57 });
  for (let k = 0; k < 4; k++) {
    const p = t.at(cs - 3.4 + k * 0.95, -12.9 - (k % 2) * 0.5);
    t.people.push({ x: p[0], z: p[1], yaw: Math.atan2(c0[0] - p[0], c0[1] - p[1]) });
  }
  t.workers = t.people.length;

  // ---- déménagement : une très petite voiture, une très grosse galerie
  const ms = b0 + (b1 - b0) * 0.42;
  const mp = t.at(ms, 11.2);
  const my = t.yaw(ms);
  const near = (o: { x: number; z: number }): boolean => Math.hypot(o.x - mp[0], o.z - mp[1]) < 4.6;
  for (const list of [t.cars, t.trees]) for (let i = list.length - 1; i >= 0; i--) if (near(list[i])) list.splice(i, 1);
  t.cars.push({ x: mp[0], z: mp[1], yaw: my, s: 0.9, color: 0xf2c53d });
  const load = (y: number, ww: number, h: number, l: number, tilt: number, c: number, dx = 0): void => t.box(mp[0] + dx, 1.35 + y + h / 2, mp[1], ww, h, l, my + tilt, c);
  load(0, 1.7, 0.45, 2.6, 0.05, 0x8a5a3a);
  load(0.45, 2.1, 0.35, 2.9, -0.1, 0xe9e4d6);
  load(0.8, 1.3, 0.95, 1.2, 0.3, 0xb04a4a, 0.2);
  load(1.75, 1.8, 0.2, 1.8, -0.35, 0xc79a5a);
  load(1.95, 0.5, 1.1, 0.5, 0.6, 0x4f7f9c);
  load(3.05, 0.9, 0.5, 0.9, 0.2, 0xf0b040);
  t.bush(mp[0], 5.15, mp[1], 0.5, 0.65, 0.5, 0x4f8a3f);

  // ---- quelques passants
  for (const [n, f, lat] of [['pompidou', 14, 8.2], ['jacobins', 30, -8.1], ['gouvernement', 26, -8.2], ['raspail', 40, 8.2], ['raspail', 42, 8.3], ['serurier', 34, -8.2], ['parc', 60, 14.2], ['parc', 61.4, 14.2], ['boulevard', -30, -11], ['chevalier', 24, -8.2]] as const) {
    const s = t.s(turn(n)) + f;
    const [x, z] = t.at(s, lat);
    if (!t.built.some((o) => inside(x, z, o.poly))) t.people.push({ x, z, yaw: t.yaw(s) + (lat > 0 ? -1.57 : 1.57) });
  }
}
