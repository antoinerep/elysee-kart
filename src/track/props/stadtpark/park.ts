/** Stadtpark : revêtements, grand axe, bois de hêtres, Linnering et son pavillon, stade, pataugeoire. */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { createMasonryMaterial, UP, windowAt, type Skin } from '../caventou/kit';
import { AL, ALLEY, AXIS_END, BASIN, LAWN, park, POOL, STADIUM, SURFACE_LIMITS, toPark, WALL_HALF_WIDTH as W, type P2 } from './layout';
import { canopy, thicket, town } from './horizon';
import { inClearing } from './lake';
import { Axis, OHLS, ULMEN, V, type Site } from './site';

/** Couleurs d'automne des houppiers (teintes d'instance). */
const AUTUMN = [0xd6a23a, 0xc98a33, 0xb9672c, 0xa9532b, 0xa8963a, 0x7f8f3c, 0xc4a045] as const;
const GREENS = [0x4c6a30, 0x567336, 0x435f2c, 0x61752f, 0x6f7f38, 0x8a7a34] as const;
const LEAVES = [0xb5722f, 0xc98f3a, 0x9a5a2c, 0xa8853a] as const;

type Zone = 'street' | 'court' | 'cobbles' | 'wood' | 'axis';
const ROAD: Record<Zone, readonly [color: number, skin: Skin]> = { street: [0x676a6e, 'rough'], court: [0x9b9994, 'brick'], cobbles: [0x7b736b, 'brick'], wood: [0xa8936f, 'rough'], axis: [0xc2b49a, 'rough'] };
const SHOULDER: Record<Zone, readonly [number, Skin]> = { street: [0x8b867d, 'brick'], court: [0xb8b2a6, 'brick'], cobbles: [0x6c655e, 'brick'], wood: [0x8f7550, 'rough'], axis: [0xb3a486, 'rough'] };
const BEYOND: Record<Zone, readonly [number, Skin]> = { street: [0x8f8a82, 'rough'], court: [0x9d988e, 'brick'], cobbles: [0x77663f, 'rough'], wood: [0x7c6a3c, 'rough'], axis: [0x7f9048, 'rough'] };
/** Bord de la prairie, au demi-tour. */
const MEADOW = [0x93b04f, 'rough'] as const;
const CHANNEL: Partial<Record<Skin, number>> = { brick: 0, tile: 1, rubble: 2, rough: 3 };

export function zoneAt(t: Site): (s: number, x: number, z: number) => Zone {
  const [y, a, b, c] = [SURFACE_LIMITS.court, SURFACE_LIMITS.cobbles, SURFACE_LIMITS.park, SURFACE_LIMITS.street].map((p) => t.sAt(p));
  return (s, x, z) => (s >= y && s < a ? 'court' : s < a || s > c || toPark(x, z)[0] > AXIS_END - 5 ? 'street' : s < b ? 'cobbles' : toPark(x, z)[0] > -44 && z < 20 + (x - 300) * 0.4 ? 'axis' : 'wood');
}

/** Repeint le terrain (aucune géométrie de plus sous les roues) et abaisse les murs bas en bordures. */
export function ground(t: Site, track: BuiltTrack): void {
  const zone = zoneAt(t);
  const L = track.length;
  // la petite rue des ormes n'a pas de ligne médiane
  const [bare0, bare1] = [t.sAt(SURFACE_LIMITS.street) - 14, t.sAt(ULMEN.at(90))];
  const c = new THREE.Color();
  const terrain = track.root.getObjectByName('terrain') as THREE.Mesh;
  const g = terrain.geometry;
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const col = g.getAttribute('color') as THREE.BufferAttribute;
  const uv = new Float32Array(p.count * 2);
  const skin = new Uint8Array(p.count * 4);
  for (let i = 0; i + 5 < p.count; i += 6) {
    let x = 0;
    let z = 0;
    let far = false;
    for (let k = i; k < i + 6; k++) {
      x += p.getX(k) / 6;
      z += p.getZ(k) / 6;
      if (Math.abs(p.getX(k)) > 600 || Math.abs(p.getZ(k)) > 400) far = true;
      uv[k * 2] = p.getX(k) / 2.4;
      uv[k * 2 + 1] = p.getZ(k) / 2.4;
    }
    let paint: readonly [number, Skin] = [0x6c6b38, 'rough'];
    if (!far) {
      const q = track.spline.project(V(x, 0, z));
      const s = q.t * L;
      const lat = Math.abs(q.lateral);
      const at = zone(s, x, z);
      if (at === 'cobbles' || at === 'court') for (let k = i * 2; k < i * 2 + 12; k++) uv[k] *= k % 2 ? 0.62 : 1.15; // rangs de pavés, 21 × 16 cm
      // chaussée, bordures et bas-côtés au même niveau : pas de fente entre les bandes
      if (lat < W + 0.4) for (let k = i; k < i + 6; k++) p.setY(k, track.spline.project(V(p.getX(k), 0, p.getZ(k))).point.y);
      if (lat < 6) {
        paint = ROAD[at];
        if (s < 3.2 && lat < 5) continue; // damier de départ
        if (lat < 0.16 && at === 'street' && (s < bare0 || s > bare1) && Math.floor(s / 3) % 3 === 0) paint = [0xe8e6de, 'none'];
      } else paint = lat < W + 0.4 ? SHOULDER[at] : at === 'street' && toPark(x, z)[0] > AXIS_END - 5 ? MEADOW : BEYOND[at];
      // allées de terre : passages plus clairs ou plus sombres
      if (at === 'wood' || at === 'axis') c.setHex(paint[0]).multiplyScalar(0.96 + 0.07 * Math.sin(s * 0.21));
      else c.setHex(paint[0]);
    } else c.setHex(paint[0]);
    for (let k = i; k < i + 6; k++) {
      col.setXYZ(k, c.r, c.g, c.b);
      const ch = CHANNEL[paint[1]];
      if (ch !== undefined) skin[k * 4 + ch] = 255;
    }
  }
  g.setAttribute('aSuv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aSkin', new THREE.BufferAttribute(skin, 4, true));
  terrain.material = createMasonryMaterial();

  const walls = track.root.getObjectByName('structures') as THREE.Mesh;
  const w = walls.geometry.getAttribute('position') as THREE.BufferAttribute;
  const wc = walls.geometry.getAttribute('color') as THREE.BufferAttribute;
  for (let i = 0; i < w.count; i++) {
    const q = track.spline.project(V(w.getX(i), 0, w.getZ(i)));
    if (Math.abs(q.lateral) < W - 0.4) continue; // tremplin
    const base = q.point.y;
    const at = zone(q.t * L, w.getX(i), w.getZ(i));
    const [s, l] = toPark(w.getX(i), w.getZ(i));
    const stone = at === 'axis' && s > BASIN.from - 14 && s < BASIN.to + 2 && Math.abs(l) < ALLEY;
    if (w.getY(i) - base > 0.4) w.setY(i, base + (at === 'street' || at === 'court' ? 0.24 : at === 'cobbles' ? 0.3 : stone ? 0.42 : 0.36));
    c.setHex(at === 'street' || at === 'court' ? 0xb4b0a6 : at === 'cobbles' ? 0xa59d90 : stone ? 0xb9b6a8 : 0x55664a);
    wc.setXYZ(i, c.r, c.g, c.b);
  }
}

export function buildPark(t: Site): void {
  // herbe du quartier et de la pointe de l'axe, tapis de feuilles partout ailleurs
  t.flat([[-300, -340], [70, -340], [66, 60], [50, 330], [-300, 330]], -0.02, 0x7f8448);
  t.flat([park(AXIS_END - 8, -135), park(AXIS_END + 13, -135), park(AXIS_END + 13, 135), park(AXIS_END - 8, 135)], -0.03, 0x93b04f);
  grandAxis(t);
  linnering(t);
  stadium(t);
  pool(t);
  woods(t);
  edges(t);
  leaves(t);
  canopy(t);
  town(t);
}

/** Lisière le long des rues : on ne voit pas à travers. */
function edges(t: Site): void {
  const s = (x: number, z: number): number => t.sAt([x, z]);
  thicket(t, s(45, -68), s(152, -100), 1, 12.6);
  thicket(t, s(88, -120), s(150, -112), -1, 12.6);
  thicket(t, s(150, -98), s(131, -47), 1, 12.4);
  thicket(t, s(140, -40), s(200, -35), -1, 13.4);
  thicket(t, s(150, 85), s(40, 104), -1, 12.8);
  thicket(t, s(150, 85), s(48, 100), 1, 12.8);
  // très grands hêtres au ras de la rue, feuilles rousses poussées en talus contre les bordures, barres basses de bois
  const spans = [[s(60, -90), s(128, -115), 1], [s(88, -120), s(140, -113), -1], [s(149, -106), s(133, -52), 1], [s(150, 85), s(60, 96), -1], [s(140, 82), s(70, 93), 1]] as const;
  for (const [s0, s1, side] of spans) {
    for (let a = s0 + 4; a < s1; a += 15.5) {
      const p = t.on(a, side * (12.2 + t.rand()));
      if (t.free(p.x, p.z, 11.4, 7.5)) t.trees.push({ x: p.x, z: p.z, s: 1.3 + t.rand() * 0.16, sy: 1.42, yaw: a, color: t.pick(AUTUMN) });
    }
    for (let a = s0; a < s1; a += 1.5) {
      const p = t.on(a, side * (8.6 + t.rand() * 1.5));
      if (t.free(p.x, p.z, 8.5, 6)) t.disc(p.x, p.z, 0.8 + t.rand() * 0.8, 0.6 + t.rand() * 0.6, 0.05 + (Math.round(a) % 7) * 0.004, t.pick(LEAVES), 'rough', 6);
    }
    for (let a = s0; a + 3.4 < s1; a += 4.6) {
      const [p, q] = [t.on(a, side * 10.6), t.on(a + 3.2, side * 10.6)];
      if (!t.free(p.x, p.z, 9.6, 7) || !t.free(q.x, q.z, 9.6, 7)) continue;
      t.mass.tube(p.clone().setY(0.42), q.clone().setY(0.42), 0.09, 0x7a5f42, 4);
      for (const o of [p, q]) t.mass.tube(o.clone().setY(0), o.clone().setY(0.5), 0.08, 0x5f4a34, 4);
    }
  }
}

function grandAxis(t: Site): void {
  const m = t.mass;
  const flat = (s0: number, s1: number, l0: number, l1: number, y: number, c: number): void => t.flat([park(s0, l0), park(s1, l0), park(s1, l1), park(s0, l1)], y, c, m);
  // pelouse tondue : bandes alternées, plaques d'herbe usée
  for (let s: number = LAWN.from, k = 0; s < LAWN.to; s += 8.2, k++) flat(s, s + 8.2, -10.8, 10.8, 0.03, k % 2 ? 0x86a04c : 0x7d9747);
  for (let k = 0; k < 16; k++) {
    const [x, z] = park(LAWN.from + 6 + t.rand() * (LAWN.to - LAWN.from - 12), (t.rand() - 0.5) * 15);
    t.disc(x, z, 1.2 + t.rand() * 1.5, 0.8 + t.rand(), 0.05, 0xa6a35c, 'rough', 8);
  }
  // parterre au bout de l'axe : bordure blanche, fleurs rouges, orange et jaunes
  const [f0, f1] = [LAWN.to + 4, AXIS_END - 13.5];
  t.prism([park(f0, -9), park(f1, -9), park(f1, 9), park(f0, 9)], -0.1, 0.3, 0xb9b6a8, 'none', 0x5f5138, 'rough');
  for (let s = f0 + 1.1, row = 0; s < f1 - 0.6; s += 1.75, row++)
    for (let l = -8; l <= 8; l += 1.65) {
      const [x, z] = park(s, l);
      const colors: readonly number[] = [[0xd2342f, 0xe2574a, 0x5f8038], [0xef8a2c, 0xf2a545, 0x5f8038], [0xf2c531, 0xf6d95a, 0x6f8f3c]][(row + Math.floor((l + 8) / 3.3)) % 3];
      t.bush(x, 0.5, z, 0.62, 0.36, 0.62, colors[(row + Math.round(l * 3)) & 1], 0);
      t.tuft(x, z, 0.8, 0.5, 3, [colors[2], colors[0]], 0.4);
    }
  const border = (a: P2, b: P2, h: number): void => {
    const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.05);
    for (let k = 0; k <= n; k++) t.bush(a[0] + ((b[0] - a[0]) * k) / n, h, a[1] + ((b[1] - a[1]) * k) / n, 0.55, 0.26, 0.55, k % 3 ? 0xf1f3ee : 0xc9d3c0, 0);
  };
  const box = (s0: number, s1: number, l: number, h = 0.38): void => {
    border(park(s0, -l), park(s0, l), h);
    border(park(s1, -l), park(s1, l), h);
  };
  box(f0 + 0.5, f1 - 0.5, 8.6);
  // la rue qui coupe l'axe : second massif, passages piétons, panneaux bleus sans inscription
  // (bas : on voit la prairie et le lac par-dessus)
  const [g0, g1] = [AXIS_END + 12, AXIS_END + 15.2];
  t.prism([park(g0, -9), park(g1, -9), park(g1, 9), park(g0, 9)], -0.1, 0.14, 0xb9b6a8, 'none', 0x5f5138, 'rough');
  for (let l = -8; l <= 8; l += 1.05) for (const s of [g0 + 1.1, g0 + 2.1]) {
    const [x, z] = park(s, l);
    t.bush(x, 0.28, z, 0.5, 0.28, 0.5, [0xd2342f, 0xf2c531, 0xef8a2c, 0x6f8f3c, 0xe2574a][Math.abs(Math.round(l * 2.3 + s * 3.1)) % 5], 0);
  }
  box(g0 + 0.4, g1 - 0.4, 8.6, 0.22);
  for (const e of [-1, 1]) {
    for (let k = 0; k < 8; k++) flat(AXIS_END - 9, AXIS_END - 5.8, e * ALLEY - 5.2 + k * 1.35, e * ALLEY - 4.5 + k * 1.35, 0.045, 0xe8e6de);
    const [x, z] = park(AXIS_END - 7.5, e * (ALLEY + 9.6));
    if (!t.free(x, z, 9)) continue;
    m.tube(V(x, 0, z), V(x, 3, z), 0.06, 0x8b9094, 5);
    t.box(x, 2.7, z, 0.06, 0.8, 0.8, Math.atan2(AL[0], AL[1]), 0x2a63b8);
    t.box(x, 2.7, z, 0.08, 0.34, 0.34, Math.atan2(AL[0], AL[1]), 0xf1f1ec);
  }
  // rhododendrons devant les murs d'arbres, bancs, jonquilles
  for (const e of [-1, 1])
    for (let s = BASIN.from + 4; s < AXIS_END + 6; s += 5.1) {
      const [x, z] = park(s + t.rand() * 1.5, e * (ALLEY + 12.4 + t.rand() * 1.6));
      if (t.free(x, z, 10.6)) t.shrubs.push({ x, z, yaw: t.rand() * 6, s: 1.05 + t.rand() * 0.45, color: t.pick([0x3f6135, 0x4a6d3a, 0x557541]) });
    }
  const yaw = Math.atan2(AL[0], AL[1]);
  for (const e of [-1, 1])
    for (let s = BASIN.from + 6; s < AXIS_END - 12; s += 21) {
      const [x, z] = park(s, e * (ALLEY + 9.1));
      if (!t.free(x, z, 8.7)) continue;
      t.benches.push({ x, z, yaw: e > 0 ? yaw + Math.PI : yaw });
      for (const d of [2.6, 4]) t.tuft(...park(s + d, e * (ALLEY + 9.6)), 0.7, 0.55, 9, [0xf4cf2e, 0xf7de63, 0x6f9440]);
    }
  // lampadaires boules, entre les bancs
  for (const e of [-1, 1])
    for (let s = BASIN.from + 1; s < AXIS_END - 6; s += 21) {
      const [x, z] = park(s, e * (ALLEY + 9));
      if (!t.free(x, z, 8.7)) continue;
      m.tube(V(x, 0, z), V(x, 3.5, z), 0.09, 0x2e3a36, 5, 0.06);
      m.add(new THREE.CylinderGeometry(0.2, 0.12, 0.16, 6, 1, true), new THREE.Matrix4().setPosition(x, 3.55, z), 0x2e3a36);
      m.add(new THREE.SphereGeometry(0.36, 7, 4), new THREE.Matrix4().setPosition(x, 3.92, z), 0xfff6dc);
    }
  // promeneurs loin des allées
  for (const [s, l, a] of [[104, 4, 0.5], [105.4, 3.4, 3.4], [140, -5, 2], [156, 3, 4], [157.2, 4.2, 5.6]] as const) t.person(...park(s, l), a);
}

/** Voie pavée au bord du parc : voitures garées sous les arbres, pavillon à toit de tuiles et parasol. */
function linnering(t: Site): void {
  const road = new Axis([150, -112], [131, -47]);
  const m = t.mass;
  // aire de pavés le long de la voie, côté bois
  const at = (u: number, lat: number): P2 => road.at(u, lat);
  t.flat([at(16, -8), at(60, -8), at(60, -14.6), at(16, -14.6)], 0.03, 0x6d665f, m, 'brick');
  if (!t.vintage) t.flat([at(16, -8.9), at(47, -8.9), at(47, -8.75), at(16, -8.75)], 0.05, 0xd8d5cc, t.paint, 'none');
  for (let u = 17.4; u < 47 && !t.vintage; u += 3) t.flat([at(u, -8.9), at(u + 0.14, -8.9), at(u + 1.5, -14), at(u + 1.36, -14)], 0.05, 0xd8d5cc, t.paint, 'none');
  for (let u = 19, k = 0; u < 46 && !t.vintage; u += 3, k++) {
    if (k === 5) continue;
    const [x, z] = at(u, -11.6);
    if (t.free(x, z, 10.4)) t.cars.push({ x, z, yaw: road.yaw + Math.PI / 2 - 0.27 + (k % 3) * 0.03, color: [0x3d4147, 0x8b9096, 0xb0302c, 0xe5e6e2, 0x7f858b, 0x2b3440, 0xb9bdc0, 0x51303a, 0x9aa0a5][k % 9] });
  }
  // pavillon, dans le virage vers l'allée du bois
  const f = new Axis(at(37, -19), at(49, -19)).face(m, 0, 12, 0);
  const wall = 0x9b6f58;
  const [w, d, H] = [12, 9, 3.1];
  for (const [g, len] of [[f, w], [f.side(0, -1), d], [f.side(w, 1), d], [f.at(0, -d), w]] as const) {
    g.rect(0, len, 0, H, 0, wall, 'brick');
    g.rect(0, len, 0, 0.7, 0.03, 0x7d7a72);
  }
  for (const u of [0.7, 3.1, 7.6, 9.8]) windowAt(f, u, 1, 1.6, 1.5, { panes: 2, frame: 0xf1efe8, sill: null });
  f.rect(5.2, 6.8, 0.1, 2.5, 0.05, 0x3f5a44);
  for (const u of [1.2, 4.6]) windowAt(f.side(w, 1), u, 1, 2.2, 1.5, { panes: 3, frame: 0xf1efe8, sill: null });
  const e = [f.p(-1, H, 1), f.p(w + 1, H, 1), f.p(w + 1, H, -d - 1), f.p(-1, H, -d - 1)];
  const top = [f.p(5, H + 3.4, -d / 2), f.p(7, H + 3.4, -d / 2)];
  const roof = 0x9c6444;
  m.poly([e[0], e[1], top[1], top[0]], roof, f.n.clone().add(UP), 'tile');
  m.poly([e[2], e[3], top[0], top[1]], roof, f.n.clone().negate().add(UP), 'tile');
  m.poly([e[1], e[2], top[1]], roof, f.t.clone().add(UP), 'tile');
  m.poly([e[3], e[0], top[0]], roof, f.t.clone().negate().add(UP), 'tile');
  f.block(-1, w + 1, H - 0.18, H, 0, 1, 0xe9e5da);
  // remise basse à toit plat, parasol fermé et parasol ouvert, tables
  const shed = f.at(-9);
  shed.block(0, 5.5, 0, 2.5, -4, 0, 0x5b4a3c, 'none', true);
  shed.block(-0.3, 5.8, 2.5, 2.7, -4.3, 0.4, 0xe9e5da);
  const q1 = f.p(-1.8, 0, 1.4);
  m.tube(q1, V(q1.x, 3.6, q1.z), 0.05, 0x8d8f8c, 5);
  m.tube(V(q1.x, 1.6, q1.z), V(q1.x, 3.5, q1.z), 0.3, 0xe8e2d2, 6, 0.06);
  const q2 = f.p(2.4, 0, 3.4);
  if (t.free(q2.x, q2.z, 10)) {
    m.tube(q2, V(q2.x, 2.5, q2.z), 0.05, 0x8d8f8c, 5);
    m.add(new THREE.ConeGeometry(1.9, 0.7, 8), new THREE.Matrix4().setPosition(q2.x, 2.7, q2.z), 0xe8e2d2);
    t.disc(q2.x, q2.z, 0.6, 0.6, 0.8, 0xb79a6c, 'none', 8);
  }
  // grands hêtres autour du pavillon et derrière les voitures
  for (const [u, lat, k] of [[17, -17.5, 1], [26, -18.5, 1.08], [33, -21, 0.95], [38, -34, 1.1], [51, -30, 1.05], [28, -29, 1], [20, -26, 1.1], [12, 12.5, 1], [24, 13, 1.05], [35, 12.8, 0.95], [46, 14, 1]] as const) {
    const [x, z] = at(u, lat);
    if (t.free(x, z, 12)) t.trees.push({ x, z, s: k, yaw: u, color: t.pick(AUTUMN) });
  }
  t.person(q2.x + 1.4, q2.z + 0.8, 2.4);
  t.person(q2.x - 1.2, q2.z - 0.8, 0.6);
}

/** Stade : piste rouge et pelouse, aperçues entre les arbres. */
function stadium(t: Site): void {
  const { x, z, rx, rz } = STADIUM;
  t.disc(x, z, rx + 2, rz + 2, 0.0, 0x8b9a4c, 'rough', 28);
  t.disc(x, z, rx, rz, 0.03, 0xb4503c, 'rough', 28);
  for (const k of [0.92, 0.84]) {
    t.disc(x, z, rx * k + 0.12, rz * k + 0.07, 0.05 + (1 - k) * 0.2, 0xe4c9bd, 'none', 28);
    t.disc(x, z, rx * k - 0.08, rz * k - 0.1, 0.055 + (1 - k) * 0.2, 0xb4503c, 'rough', 28);
  }
  t.disc(x, z, rx * 0.74, rz * 0.8, 0.12, 0x6f9a45, 'rough', 28);
  for (const e of [-1, 1]) {
    for (const o of [-2.4, 2.4]) t.box(x + o, 1.2, z + e * rz * 0.66, 0.12, 2.4, 0.12, 0, 0xf3f1ea);
    t.box(x, 2.4, z + e * rz * 0.66, 4.9, 0.12, 0.12, 0, 0xf3f1ea);
  }
  // main courante
  for (let i = 0; i < 40; i++) {
    const a = (i * Math.PI) / 20;
    const b = ((i + 1) * Math.PI) / 20;
    const P = (g: number, y: number): THREE.Vector3 => V(x + (rx + 1.6) * Math.cos(g), y, z + (rz + 1.6) * Math.sin(g));
    t.mass.tube(P(a, 1), P(b, 1), 0.05, 0xd9d8d2, 3);
    if (i % 2) t.mass.tube(P(a, 0), P(a, 1), 0.05, 0xd9d8d2, 3);
  }
}

/** Pataugeoire ronde et sa plage de sable, au sud du bois. */
function pool(t: Site): void {
  const { x, z, rx, rz } = POOL;
  t.disc(x, z, rx, rz, 0.0, 0xd8c088, 'rough', 24);
  t.disc(x + 8, z + 1, 14, 8, 0.05, 0xb9b6a8, 'none', 20);
  t.disc(x + 8, z + 1, 13, 7.2, 0.08, 0x5f8286, 'none', 20);
  for (const [dx, h] of [[-12, 2.6], [-14.5, 1.8], [-17, 2.6]] as const) t.mass.tube(V(x + dx, 0, z - 2), V(x + dx, h, z - 2), 0.1, 0x33302c, 5);
  t.mass.tube(V(x - 12, 2.2, z - 2), V(x - 17, 2.2, z - 2), 0.05, 0x8d8f8c, 4);
  for (const [dx, dz, a] of [[-8, -6, 0.4], [-20, 2, 1.2], [16, -9, 5]] as const) t.person(x + dx, z + dz, a);
}

/** Le point est-il réservé à autre chose qu'aux arbres ? */
function kept(x: number, z: number): boolean {
  const [s, l] = toPark(x, z);
  if (s > -36 && s < 34 && Math.abs(l) < 34) return true;
  if (s > 20 && s < AXIS_END + 2 && Math.abs(l) < ALLEY + 14) return true;
  if ((s >= AXIS_END && s < AXIS_END + 4 && Math.abs(l) < 34) || inClearing(s, l)) return true;
  if (((x - STADIUM.x) / (STADIUM.rx + 5)) ** 2 + ((z - STADIUM.z) / (STADIUM.rz + 5)) ** 2 < 1) return true;
  if (((x - POOL.x) / (POOL.rx + 3)) ** 2 + ((z - POOL.z) / (POOL.rz + 3)) ** 2 < 1) return true;
  // pavillon et voitures du Linnering ; quartier bâti
  if (x > 142 && x < 172 && z > -106 && z < -54) return true;
  // rive ouest de la rue, au nord de l'entrée du parc
  if (z < -60 && (x - 45) * 0.834 + (z + 68) * 0.551 < 12) return true;
  const lat = (a: Axis): number => -(x - a.a[0]) * a.d[1] + (z - a.a[1]) * a.d[0];
  return x < 58 || (z > -98 && z <= 10 && lat(OHLS) < 29) || (z > 10 && z < 112 && lat(ULMEN) < 42);
}

/** Bois : murs d'arbres du grand axe, puis semis serré au bord des allées, plus lâche au fond. */
function woods(t: Site): void {
  const put = (x: number, z: number, d: number, colors: readonly number[], big = 1): void => {
    const o = { x, z, yaw: t.rand() * 6.28, s: (0.86 + t.rand() * 0.3) * big, sy: (0.85 + t.rand() * 0.32) * big, color: t.pick(colors) };
    if (d < 17) t.trees.push(o);
    else t.wood.push(o);
  };
  for (const e of [-1, 1])
    for (const [l, step, first] of [[ALLEY + 16, 8.4, 34], [ALLEY + 23.5, 7.6, 38]] as const)
      for (let s: number = first; s < AXIS_END; s += step) {
        const [x, z] = park(s + (t.rand() - 0.5) * 2, e * (l + (t.rand() - 0.5) * 2));
        const d = t.toTrack(x, z);
        if (d > 12.5) put(x, z, d + (l > ALLEY + 20 ? 9 : 0), t.rand() < Math.max(0.12, 1.1 - (s - 40) / 95) ? AUTUMN : GREENS, 1.24); // roux et doré près de la tour
      }
  const step = 8.4;
  for (let gx = 58; gx < 540; gx += step)
    for (let gz = -190; gz < 175; gz += step) {
      const x = gx + (t.rand() - 0.5) * 5;
      const z = gz + (t.rand() - 0.5) * 5;
      const roll = t.rand();
      if (kept(x, z)) continue;
      const d = t.toTrack(x, z);
      if (d < 11.4 || d > 44 || t.toLane(x, z) < 6.6) continue;
      const [s, l] = toPark(x, z);
      if (s > 30 && Math.abs(l) < ALLEY + 38) continue; // déjà planté
      if (roll > (d < 17 ? 0.8 : d < 30 ? 0.74 : d < 46 ? 0.5 : 0.26)) continue;
      put(x, z, d, AUTUMN);
    }
  // sous-bois : buissons roux et verts au bord des allées
  for (let i = 0; i < 85; i++) {
    const s = t.sAt(SURFACE_LIMITS.park) + t.rand() * (t.sAt(SURFACE_LIMITS.street) - t.sAt(SURFACE_LIMITS.park));
    const p = t.on(s, (t.rand() < 0.5 ? -1 : 1) * (11 + t.rand() * 7));
    if (kept(p.x, p.z) || !t.free(p.x, p.z, 10.4, 7)) continue;
    t.shrubs.push({ x: p.x, z: p.z, yaw: t.rand() * 6, s: 0.6 + t.rand() * 0.5, color: t.pick([0x6d7a38, 0x8a7a35, 0x9a6a30, 0x5a6d35]) });
  }
}

/** Feuilles mortes : plaques rousses en bordure des allées et des rues. */
function leaves(t: Site): void {
  const L = t.spline.length;
  for (let i = 0; i < 1100; i++) {
    const s = t.rand() * L;
    const e = t.rand() < 0.5 ? -1 : 1;
    const lat = e * (7.2 - 3.6 * t.rand() ** 2);
    const c = t.on(s, lat);
    const [ps, l] = toPark(c.x, c.z);
    if (ps > 15 && ps < 40 && l > 0) continue; // marches
    const n = 4;
    const r = 0.1 + t.rand() * 0.17;
    const k0 = t.rand() * 6;
    const pts: P2[] = Array.from({ length: n }, (_, k) => {
      const a = k0 + (k * 2 * Math.PI) / n;
      const q = r * (0.6 + t.rand() * 0.6);
      return [c.x + Math.cos(a) * q * 1.5, c.z + Math.sin(a) * q] as const;
    });
    if (c.y > 0.02 && c.y < 2.18) continue; // pentes
    t.flat(pts, c.y + 0.045, t.pick(LEAVES), t.paint);
  }
}
