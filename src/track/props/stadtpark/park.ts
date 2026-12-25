/** Stadtpark : revêtements, grand axe, bois de hêtres, feuilles mortes. */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { createMasonryMaterial, type Skin } from '../caventou/kit';
import { AL, ALLEY, AXIS_END, BASIN, inPark, LAWN, park, SURFACE_LIMITS, toPark, WALL_HALF_WIDTH as W, type P2 } from './layout';
import { canopy, town } from './horizon';
import { inBlock, onPath, onRoad, ROAD_LINES } from './fabric';
import { buildForest } from './forest';
import { OHLS, ULMEN, V, type Axis, type Site } from './site';
import type { Steps } from '../../../core/steps';

/** Couleurs d'automne des houppiers (teintes d'instance). */
const AUTUMN = [0xd6a23a, 0xc98a33, 0xb9672c, 0xa9532b, 0xa8963a, 0x7f8f3c, 0xc4a045] as const;
const GREENS = [0x4c6a30, 0x567336, 0x435f2c, 0x61752f, 0x6f7f38, 0x8a7a34] as const;
const LEAVES = [0xb5722f, 0xc98f3a, 0x9a5a2c, 0xa8853a] as const;

type Zone = 'street' | 'square' | 'cobbles' | 'axis';
const ROAD: Record<Zone, readonly [color: number, skin: Skin]> = { street: [0x676a6e, 'rough'], square: [0x827e78, 'brick'], cobbles: [0x77726c, 'brick'], axis: [0xc4b4a4, 'rough'] };
const SHOULDER: Record<Zone, readonly [number, Skin]> = { street: [0x8b867d, 'brick'], square: [0x9d968a, 'brick'], cobbles: [0x6c655e, 'brick'], axis: [0xb3a486, 'rough'] };
const BEYOND: Record<Zone, readonly [number, Skin]> = { street: [0x8f8a82, 'rough'], square: [0x9d988e, 'brick'], cobbles: [0x8f8a82, 'rough'], axis: [0x7f9048, 'rough'] };
/** Accotement des rues en forêt : terre et feuilles. */
const LITTER = [0x8a7045, 'rough'] as const;
const CHANNEL: Partial<Record<Skin, number>> = { brick: 0, tile: 1, rubble: 2, rough: 3 };

export function zoneAt(t: Site): (s: number) => Zone {
  const L = SURFACE_LIMITS;
  const [a, b, c, d, e, f] = [L.square, L.asphalt, L.cobbles, L.ohls, L.gravel, L.wels].map((p) => t.sAt(p));
  return (s) => (s >= a && s < b ? 'square' : s >= c && s < d ? 'cobbles' : s >= e && s < f ? 'axis' : 'street');
}

/** Repeint le terrain (aucune géométrie de plus sous les roues) et abaisse les murs bas en bordures. */
export function* ground(t: Site, track: BuiltTrack): Steps<void> {
  const zone = zoneAt(t);
  const L = track.length;
  // sans ligne médiane : Jahnring (deux voies tiretées à part), petites rues du sud
  const bare = [[t.sAt([404.4, 60]), t.sAt([452, 246])], [t.sAt([111, -139]), t.sAt([400, -229.5])], [t.sAt(SURFACE_LIMITS.gras), t.sAt(ULMEN.at(90))]] as const;
  const [wood0, wood1] = [t.sAt([412, -215]), t.sAt([471, 320])];
  const c = new THREE.Color();
  const terrain = track.root.getObjectByName('terrain') as THREE.Mesh;
  const g = terrain.geometry;
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const col = g.getAttribute('color') as THREE.BufferAttribute;
  const uv = new Float32Array(p.count * 2);
  const skin = new Uint8Array(p.count * 4);
  for (let i = 0; i + 5 < p.count; i += 6) {
    if (i % 9216 === 9210) yield;
    let x = 0;
    let z = 0;
    let far = false;
    for (let k = i; k < i + 6; k++) {
      x += p.getX(k) / 6;
      z += p.getZ(k) / 6;
      if (Math.abs(p.getX(k)) > 700 || Math.abs(p.getZ(k)) > 480) far = true;
      uv[k * 2] = p.getX(k) / 2.4;
      uv[k * 2 + 1] = p.getZ(k) / 2.4;
    }
    let paint: readonly [number, Skin] = [0x6c6b38, 'rough'];
    if (!far) {
      const q = track.spline.project(V(x, 0, z));
      const s = q.t * L;
      const lat = Math.abs(q.lateral);
      const at = zone(s);
      if (at === 'cobbles' || at === 'square') for (let k = i * 2; k < i * 2 + 12; k++) uv[k] *= k % 2 ? 0.34 : 0.58; // rangs de pavés grossis (42 × 29 cm), lisibles en course
      // chaussée, bordures et bas-côtés au même niveau : pas de fente entre les bandes
      if (lat < W + 0.4) for (let k = i; k < i + 6; k++) p.setY(k, track.spline.project(V(p.getX(k), 0, p.getZ(k))).point.y);
      if (lat < 6) {
        paint = ROAD[at];
        if (s < 3.2 && lat < 5) continue; // damier de départ
        if (lat < 0.16 && at === 'street' && !bare.some(([u, v]) => s > u && s < v) && Math.floor(s / 3) % 3 === 0) paint = [0xe8e6de, 'none'];
      } else paint = lat < W + 0.4 ? SHOULDER[at] : at === 'street' && s > wood0 && s < wood1 ? LITTER : BEYOND[at];
      // allées de terre : passages plus clairs ou plus sombres
      if (at === 'axis') c.setHex(paint[0]).multiplyScalar(0.96 + 0.07 * Math.sin(s * 0.21));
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
    if (i % 12288 === 12287) yield;
    const q = track.spline.project(V(w.getX(i), 0, w.getZ(i)));
    if (Math.abs(q.lateral) < W - 0.4) continue; // tremplin
    const base = q.point.y;
    const at = zone(q.t * L);
    const [s, l] = toPark(w.getX(i), w.getZ(i));
    const stone = at === 'axis' && s > BASIN.from - 14 && s < BASIN.to + 2 && Math.abs(l) < ALLEY;
    if (w.getY(i) - base > 0.4) w.setY(i, base + (at === 'street' || at === 'square' ? 0.24 : at === 'cobbles' ? 0.3 : stone ? 0.42 : 0.36));
    c.setHex(at === 'street' || at === 'square' ? 0xb4b0a6 : at === 'cobbles' ? 0xa59d90 : stone ? 0xb9b6a8 : 0x55664a);
    wc.setXYZ(i, c.r, c.g, c.b);
  }
}

export function* buildPark(t: Site): Steps<void> {
  // herbe des quartiers, tapis de feuilles dans le parc, prairie au bout de l'axe
  t.flat([[-330, -380], [56, -380], [56, 30], [110, 200], [110, 430], [-330, 430]], -0.02, 0x7f8448);
  t.flat([[56, -380], [620, -380], [620, -262], [56, -210]], -0.02, 0x7f8448);
  t.flat([[110, 262], [340, 240], [470, 350], [620, 350], [620, 430], [110, 430]], -0.02, 0x7f8448);
  t.flat([park(AXIS_END - 8, -40), park(AXIS_END + 40, -40), park(AXIS_END + 40, 24), park(AXIS_END - 8, 24)], -0.03, 0x93b04f);
  grandAxis(t);
  buildForest(t);
  yield;
  woods(t);
  yield;
  gardens(t);
  yield;
  leaves(t);
  yield;
  canopy(t);
  yield;
  town(t);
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
  // la rue qui coupe l'axe, fermée entre les deux allées par deux barrières ; passages piétons, panneaux bleus sans inscription
  flat(AXIS_END - 5, AXIS_END + 7, -ALLEY + 6, ALLEY - 6, 0.025, 0x676a6e);
  for (const e of [-1, 1]) for (let k = 0; k < 11; k++) {
    const [x, z] = park(AXIS_END - 4.6 + k * 1.1, e * (ALLEY - 9.4));
    for (const y of [0.55, 0.98]) t.box(x, y, z, 1.1, 0.26, 0.08, Math.atan2(AL[0], AL[1]), (k + (y > 0.6 ? 1 : 0)) % 2 ? 0xf4f3ee : 0xc8352e);
    if (k % 3 === 1) t.box(x, 0.55, z, 0.1, 1.1, 0.12, Math.atan2(AL[0], AL[1]), 0x8b9094);
  }
  // second massif, bas, de l'autre côté de la rue
  const [g0, g1] = [AXIS_END + 9.5, AXIS_END + 12.7];
  t.prism([park(g0, -9), park(g1, -9), park(g1, 9), park(g0, 9)], -0.1, 0.14, 0xb9b6a8, 'none', 0x5f5138, 'rough');
  for (let l = -8; l <= 8; l += 1.05) for (const s of [g0 + 1.1, g0 + 2.1]) {
    const [x, z] = park(s, l);
    t.bush(x, 0.28, z, 0.5, 0.28, 0.5, [0xd2342f, 0xf2c531, 0xef8a2c, 0x6f8f3c, 0xe2574a][Math.abs(Math.round(l * 2.3 + s * 3.1)) % 5], 0);
  }
  box(g0 + 0.4, g1 - 0.4, 8.6, 0.22);
  for (const e of [-1, 1]) {
    for (let k = 0; k < 8; k++) flat(AXIS_END - 13, AXIS_END - 9.8, e * ALLEY - 5.2 + k * 1.35, e * ALLEY - 4.5 + k * 1.35, 0.045, 0xe8e6de);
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

/** Le point est-il réservé à autre chose qu'aux arbres ? */
function kept(t: Site, x: number, z: number): boolean {
  if (!inPark(x, z)) return true;
  const [s, l] = toPark(x, z);
  if (s > -40 && s < 34 && Math.abs(l) < 40) return true;
  if (s > 20 && s < AXIS_END + 2 && Math.abs(l) < ALLEY + 14) return true;
  if (s >= AXIS_END && s < AXIS_END + 30 && Math.abs(l) < 15) return true;
  // rives relevées : seconde chaussée du Jahnring et ses bouleaux, esplanade du carrefour, promenade du Südring
  const q = t.spline.project(V(x, 0, z));
  if (z < -170 && x < 420 && q.lateral > 0 && q.lateral < 29) return true;
  if (z > 235 && x > 330 && q.lateral > 0 && q.lateral < 23) return true;
  const lat = (a: Axis): number => -(x - a.a[0]) * a.d[1] + (z - a.a[1]) * a.d[0];
  return (z > -98 && z <= 10 && lat(OHLS) < 29) || onRoad(x, z, 2) || onPath(x, z, 1.4);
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
        if (d > 12.5 && t.toLane(x, z) > 6.6 && !onPath(x, z, 1.2)) put(x, z, d + (l > ALLEY + 20 ? 9 : 0), t.rand() < Math.max(0.12, 1.1 - (s - 40) / 95) ? AUTUMN : GREENS, 1.24); // roux et doré près de la tour
      }
  const step = 8.4;
  for (let gx = 58; gx < 556; gx += step)
    for (let gz = -232; gz < 340; gz += step) {
      const x = gx + (t.rand() - 0.5) * 5;
      const z = gz + (t.rand() - 0.5) * 5;
      const roll = t.rand();
      const d = t.toTrack(x, z);
      if (d < 11.4 || d > 44 || kept(t, x, z) || t.toLane(x, z) < 6.6) continue;
      const [s, l] = toPark(x, z);
      if (s > 30 && s < AXIS_END && Math.abs(l) < ALLEY + 30) continue; // déjà planté
      if (roll > (d < 17 ? 0.8 : d < 30 ? 0.74 : d < 46 ? 0.5 : 0.26)) continue;
      put(x, z, d, AUTUMN);
    }
  // sous-bois : buissons roux et verts au bord des allées
  const [u0, u1] = [t.sAt([412, -212]), t.sAt([474, 312])];
  for (let i = 0; i < 190; i++) {
    const s = u0 + t.rand() * (u1 - u0);
    const p = t.on(s, (t.rand() < 0.5 ? -1 : 1) * (11 + t.rand() * 7));
    if (kept(t, p.x, p.z) || !t.free(p.x, p.z, 10.4, 7)) continue;
    t.shrubs.push({ x: p.x, z: p.z, yaw: t.rand() * 6, s: 0.6 + t.rand() * 0.5, color: t.pick([0x6d7a38, 0x8a7a35, 0x9a6a30, 0x5a6d35]) });
  }
}

/** Arbres de ville : alignements des rues hors course, jardins et cœurs d'îlot. */
function gardens(t: Site): void {
  const put = (x: number, z: number, s: number): void => {
    const tree = { x, z, yaw: t.rand() * 6.28, s, sy: s * (0.85 + t.rand() * 0.25), color: t.pick(GREENS) };
    if (!inBlock(x, z, 1.5, true)) t.wood.push(tree); // tiré avant le test : la suite du parc reste la même
  };
  for (const { half, line } of ROAD_LINES)
    for (let i = 0; i + 1 < line.length; i++) {
      const [[ax, az], [bx, bz]] = [line[i], line[i + 1]];
      const len = Math.hypot(bx - ax, bz - az);
      for (let u = 9; u < len - 6; u += 19) for (const e of [-1, 1]) {
        const [x, z] = [ax + ((bx - ax) * u - (bz - az) * e * (half + 1.6)) / len, az + ((bz - az) * u + (bx - ax) * e * (half + 1.6)) / len];
        if (t.toTrack(x, z) > 24 && !onRoad(x, z, 0.8) && !inBlock(x, z, 1)) put(x, z, 0.62);
      }
    }
  for (let i = 0; i < 1500; i++) {
    const [x, z] = [-260 + t.rand() * 800, -250 + t.rand() * 640];
    const d = t.toTrack(x, z);
    if (d < 27 || d > 130 || inPark(x, z) || onRoad(x, z, 2) || inBlock(x, z, 2.5)) continue;
    put(x, z, 0.6 + t.rand() * 0.35);
  }
}

/** Feuilles mortes : plaques rousses en bordure des allées et des rues. */
function leaves(t: Site): void {
  const L = t.spline.length;
  for (let i = 0; i < 1500; i++) {
    const s = t.rand() * L;
    const e = t.rand() < 0.5 ? -1 : 1;
    const lat = e * (7.2 - 3.6 * t.rand() ** 2);
    const c = t.on(s, lat);
    const [ps, l] = toPark(c.x, c.z);
    if (ps > 15 && ps < 40 && l < 0) continue; // marches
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
