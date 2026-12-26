/** Nuit au Lou-vroum — salles du premier demi-tour : hall, grand escalier, galerie dorée, salon rouge, longue galerie. */
import * as THREE from 'three';
import type { TrackSpline } from '../../TrackBuilder';
import { C, MU, Room, V, frame, isDay, lit, type Gap, type WallLook } from './kit';
import { FLOOR_Y, GALLERY, GOLD, HALL, HALL_Y, PLAZA, PYRAMID, SALON, STAIRS, VICTORY, WALL_HALF_WIDTH } from './layout';
import type { Hanging } from './paintings';
import { bust, column, toga, vase, victory } from './statues';

export interface Site {
  readonly spline: TrackSpline;
  /** Vrai si la dalle est cachée sous la chaussée. */
  readonly clear: (x: number, z: number) => boolean;
  /** Indice d'échantillon de la ligne centrale au plus près de (x, z). */
  readonly at: (x: number, z: number) => number;
  /** Ouvertures du raccourci : mur nord de la longue galerie, mur est de la salle bleue. */
  readonly secretGallery: Gap;
  readonly secretBlue: Gap;
}

/** Bas-côté qui suit la hauteur de la piste, du muret jusqu'à `outer` m de l'axe. */
export function verge(r: Room, site: Site, i0: number, i1: number, side: 1 | -1, outer: number, color: number, step = 5): void {
  const sp = site.spline;
  const c = C(color);
  const P = (i: number, d: number): THREE.Vector3 => V(sp.px[i] - sp.tz[i] * d * side, sp.py[i] - 0.03, sp.pz[i] + sp.tx[i] * d * side);
  const l = (p: THREE.Vector3): THREE.Color => lit(c, p.x, p.z, r.id);
  for (let i = i0; i < i1; i += step) {
    const j = Math.min(i1, i + step);
    const q = [P(i, WALL_HALF_WIDTH + 0.4), P(j, WALL_HALF_WIDTH + 0.4), P(j, outer), P(i, outer)] as const;
    r.shell.quad(q[0], q[1], q[2], q[3], q[0].clone().setY(q[0].y + 5), l(q[0]), l(q[1]), l(q[2]), l(q[3]));
  }
}

/** Lustre : anneau de bougies. */
export function chandelier(r: Room, x: number, y: number, z: number, s = 1, up = 4): void {
  r.solid.cyl(x, y, z, 0.06, up, MU.goldDark, undefined, 6);
  r.solid.prim('cyl8', x, y, z, 1.7 * s, 0.22, 1.7 * s, MU.gold);
  r.solid.prim('cone8', x, y - 0.7 * s, z, 1.1 * s, 1.2 * s, 1.1 * s, MU.gold, 0, undefined, Math.PI);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    r.glow.prim('cone4', x + 1.6 * s * Math.cos(a), y + 0.55 * s, z + 1.6 * s * Math.sin(a), 0.2 * s, 0.9 * s, 0.2 * s, MU.lampHot);
  }
}
export function bench(r: Room, x: number, y: number, z: number, ry = 0, color: number = MU.velvet): void {
  const m = frame(x, y, z, ry);
  r.solid.box(0, 0, 0, 3.6, 0.35, 1, MU.woodDark, 0, m);
  r.solid.box(0, 0.35, 0, 3.8, 0.35, 1.2, color, 0, m);
}

/** Bannière à pointe, frangée d'or, avec un petit kart brodé. */
export function banner(r: Room, x: number, y: number, z: number, ry: number, hex: number): void {
  const color = !isDay() ? hex : hex === MU.velvet ? 0xf0566a : 0x35b3a8;
  const m = frame(x, y, z, ry);
  r.solid.box(0, 0, 0.1, 6, 0.3, 0.3, MU.gold, 0, m);
  r.solid.box(0, -8, 0, 5.2, 8, 0.14, color, 0, m);
  r.solid.prim('cone4', 0, -8.9, 0, 3.6, 1.8, 0.09, color, Math.PI / 4, m, Math.PI);
  r.solid.box(0, -7.8, 0.06, 5.2, 0.3, 0.14, MU.goldPale, 0, m);
  r.solid.box(0, -4.6, 0.08, 2.6, 0.7, 0.14, MU.goldPale, 0, m);
  r.solid.box(-0.3, -3.9, 0.08, 1, 0.8, 0.14, MU.goldPale, 0, m);
  for (const s of [-1, 1]) r.solid.prim('cyl8', s * 0.9, -4.7, 0.12, 0.5, 0.14, 0.5, MU.goldPale, 0, m, Math.PI / 2);
}

export function buildHall(site: Site): Room {
  const r = new Room('hall', HALL);
  const { x0, x1, z0, z1 } = HALL;
  const look: WallLook = { base: MU.woodDark, body: 0xc99b66, high: 0xf0d6a4, trim: MU.marble };
  r.slab(HALL, HALL_Y - 0.06, 4, isDay() ? [0xf6ead0, 0xe6d3ae] : [0xb09a72, 0x8a7654], { skip: (x, z) => site.clear(x, z) && z < -50 });
  const under = PLAZA.z0;
  const low = -0.6;
  const high = 8;
  // sous l'esplanade : plafond bas autour de la trémie ; sous le palais : plafond haut à caissons
  const ceil = (a: number, b: number, c: number, d: number, y: number): void => r.slab({ x0: a, x1: b, z0: c, z1: d }, y, 5, [0xefe0c0, 0xe0cfaa], { down: true });
  ceil(x0, PYRAMID.x0, under, z1, low);
  ceil(PYRAMID.x1, x1, under, z1, low);
  ceil(PYRAMID.x0, PYRAMID.x1, under, PYRAMID.z0, low);
  ceil(x0, x1, z0, under, high);
  r.wall('z', x0, under, z1, HALL_Y, low, look);
  r.wall('z', x1, under, z1, HALL_Y, low, look);
  r.wall('x', z1, x0, x1, HALL_Y, low, look);
  r.wall('z', x0, z0, under, HALL_Y, high, look);
  r.wall('x', z0, x0, x1, HALL_Y, high, look);
  r.wall('z', x1, z0, under, HALL_Y, high, look, [{ a: -116.5, b: -93.5, top: 4 }]);
  const c = C(0xf3e4c4);
  r.shell.quad(V(x0, low, under), V(x1, low, under), V(x1, high, under), V(x0, high, under), V(0, 0, z0), c);
  // escalier en colimaçon autour de son fût
  const [sx, sz, R] = [-24, -26, 7];
  r.solid.cyl(sx, HALL_Y, sz, 1.5, 8.4, MU.marble);
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2.6;
    r.solid.box(sx + (R / 2 + 1) * Math.cos(a), HALL_Y + 0.27 * i, sz + (R / 2 + 1) * Math.sin(a), R - 1, 0.35, 1.7, i % 2 ? MU.marble : MU.marbleShade, -a);
    r.solid.box(sx + (R + 0.9) * Math.cos(a), HALL_Y + 0.27 * i, sz + (R + 0.9) * Math.sin(a), 0.25, 1.5, 1.9, MU.gold, -a);
  }
  // comptoir d'accueil et files de poteaux
  r.solid.cyl(24, HALL_Y, -26, 5, 1.4, MU.wood);
  r.solid.cyl(24, HALL_Y + 1.4, -26, 5.4, 0.25, MU.marble);
  r.glow.prim('cyl8', 24, HALL_Y + 4.8, -26, 3, 0.4, 3, MU.lampHot);
  r.solid.cyl(24, HALL_Y + 1.6, -26, 0.4, 3.2, MU.gold);
  r.pool(24, HALL_Y + 0.05, -26, 12, MU.lamp, 0.35);
  for (const [x, z] of [[-38, -64], [-38, -84], [-38, -104], [-22, -118], [0, -119], [22, -119], [16, -64], [38, -64], [16, -86], [38, -84]] as const) column(r.solid, x, HALL_Y, z, 16, 1.2);
  for (const [x, z] of [[-20, -100], [-10, -112], [26, -76]] as const) {
    if (isDay() && x > 0) continue; // la fontaine de jus de fruits prend sa place
    vase(r.solid, frame(x, HALL_Y, z, 0, 1.5));
    r.pool(x, HALL_Y + 0.05, z, 5, MU.lamp, 0.4);
  }
  // grandes bannières de velours, au fond et sur les côtés
  for (let i = 0; i < 6; i++) if (!isDay() || i < 1 || i > 3) banner(r, -34 + i * 14.4, 6.6, z0 + 0.4, 0, i % 2 ? MU.navyLight : MU.velvet);
  for (const z of [-68, -84, -100]) banner(r, x0 + 0.4, 6.6, z, Math.PI / 2, z === -84 ? MU.velvet : MU.navyLight);
  for (const [x, z] of [[-26, -76], [-14, -100], [12, -114], [26, -70]] as const) r.glow.prim('cyl8', x, high - 0.2, z, 2.6, 0.2, 2.6, MU.lampHot);
  return r;
}

export function buildStairs(site: Site): Room {
  const r = new Room('escalier', STAIRS);
  const { x0, x1, z0, z1 } = STAIRS;
  const look: WallLook = { base: MU.marbleDark, body: 0xc9b89a, high: MU.sage, trim: MU.marble };
  const top = 18;
  r.slab({ x0: 104, x1, z0, z1 }, FLOOR_Y - 0.06, 4, [0xdccfb6, 0xc9bb9f], { skip: site.clear });
  r.wall('x', z0, x0, x1, HALL_Y, top, look, [], 8);
  r.wall('x', z1, x0, x1, HALL_Y, top, look, [{ a: 178.6, b: 201.4, top: 11 }], 8);
  r.wall('z', x0, z0, z1, HALL_Y, top + 9.5, look, [{ a: -116.5, b: -93.5, top: 4 }]);
  r.wall('z', x1, z0, z1, FLOOR_Y, top + 9.5, { ...look, body: 0x8c5a4a, high: 0xb0745c });
  r.vault('x', (z0 + z1) / 2, (z1 - z0) / 2, x0, x1, top, 9, 12, (k, i) => (k === 3 || k === 4 ? (isDay() || i % 2 ? null : MU.stone) : (k + i) % 2 ? (isDay() ? MU.white : MU.stone) : isDay() ? 0xcfe8dc : MU.sage), 0x48629e);
  // marches de part et d'autre de la piste
  const steps = 34;
  for (let i = 0; i < steps; i++) {
    const x = 44 + ((104 - 44) * (i + 0.5)) / steps;
    const y = site.spline.py[site.at(x, -105)];
    const tone = i % 2 ? 0xe6dac2 : 0xcbbda1;
    for (const [a, b] of [[z0, -115.6], [-94.4, z1]] as const) r.solid.box(x, y - 1.4, (a + b) / 2, 60 / steps + 0.05, 1.4, b - a, tone);
  }
  for (const x of [58, 82, 106, 130, 154]) for (const z of [-122, -76]) {
    const y = x < 104 ? site.spline.py[site.at(x, -105)] : FLOOR_Y;
    if (x > 60 || z < -100) toga(r.solid, frame(x, y, z, z < -100 ? 0 : Math.PI, 1.5), false);
    r.pool(x, y + 0.1, z, 4, MU.lamp, 0.4);
  }
  for (const x of [70, 94, 118, 142]) {
    banner(r, x, 15, z0 + 0.4, 0, MU.navyLight);
    banner(r, x, 15, z1 - 0.4, Math.PI, MU.navyLight);
  }
  // la statue ailée, sous son projecteur, dans l'axe du saut
  const [vx, vz] = VICTORY;
  r.solid.box(vx, FLOOR_Y, vz, 12, 1.6, 14, MU.stoneShade);
  victory(r.solid, frame(vx + 1, FLOOR_Y + 1.6, vz, -Math.PI / 2, 1.45));
  r.shaft(vx, FLOOR_Y + 1.7, vz, 7, 25, 1.4, 0xffe9b8, 0.12);
  r.pool(vx - 2, FLOOR_Y + 1.7, vz, 7, 0xffe9b8, 0.5);
  return r;
}

export function buildGold(site: Site): Room {
  const r = new Room('doree', GOLD);
  const { x0, x1, z0, z1 } = GOLD;
  const look: WallLook = { base: MU.goldDark, body: 0xd89a30, high: MU.goldPale, trim: MU.gold };
  const top = 10;
  for (const s of [1, -1] as const) verge(r, site, site.at(190, z0), site.at(190, z1), s, 11.4, isDay() ? 0xe0b06a : 0x9a5c2c);
  r.wall('z', x0, z0, z1, FLOOR_Y, top, look);
  r.wall('z', x1, z0, z1, FLOOR_Y, top, look);
  r.vault('z', 190, 11.4, z0, z1, top, 5.5, 14, (k, i) => ([MU.gold, 0x2f7f8f, MU.goldPale, MU.velvet, MU.velvet, MU.goldPale, 0x2f7f8f, MU.gold][k] === MU.velvet && i % 2 ? 0x2f56b4 : [MU.gold, 0x2f7f8f, MU.goldPale, MU.velvet, MU.velvet, MU.goldPale, 0x2f7f8f, MU.gold][k]));
  for (let i = 0; i < 14; i++) {
    const z = z0 + ((i + 0.5) * (z1 - z0)) / 14;
    for (const s of [-1, 1]) {
      const x = s < 0 ? x0 : x1;
      const n = V(-s, 0, 0);
      // pilastres dorés, miroirs et portraits ovales
      r.solid.box(x - s * 0.2, FLOOR_Y, z - 4.78, 0.5, 8, 1, MU.goldPale);
      r.solid.box(x - s * 0.15, FLOOR_Y + 1.5, z, 0.3, 5.6, 5, MU.goldPale);
      if (i % 2) r.pane(V(x - s * 0.34, FLOOR_Y + 4.3, z), n, V(0, 0, 1), 4, 4.8, s < 0 ? 0x5a7fd0 : 0xffd98a);
      else {
        r.solid.prim('cyl8', x - s * 0.3, FLOOR_Y + 4.3, z, 1.7, 0.3, 2.1, MU.velvet, 0, undefined, 0, Math.PI / 2);
        r.solid.prim('dome', x - s * 0.4, FLOOR_Y + 4.6, z, 0.5, 0.9, 0.7, MU.marble, 0, undefined);
        r.solid.box(x - s * 0.4, FLOOR_Y + 3.4, z, 0.5, 1.1, 1.3, MU.marble);
      }
    }
    // arcs doubleaux
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * Math.PI;
      const a1 = ((k + 1) / 8) * Math.PI;
      r.solid.beam(V(190 - 11.2 * Math.cos(a0), top + 5.3 * Math.sin(a0), z - 4.78), V(190 - 11.2 * Math.cos(a1), top + 5.3 * Math.sin(a1), z - 4.78), 0.6, MU.gold);
    }
  }
  for (const z of [-60, -36, -12, 12, 36, 58]) chandelier(r, 190, 10.6, z, 1.1, 5);
  return r;
}

export function buildSalon(site: Site, art: Hanging): Room {
  const r = new Room('salon', SALON);
  const { x0, x1, z0, z1 } = SALON;
  const look: WallLook = { base: MU.woodDark, body: MU.red, high: MU.velvet, trim: MU.gold };
  const top = 17;
  r.slab(SALON, FLOOR_Y - 0.06, 4, isDay() ? [0xecc994, 0xdfb67c] : [0xb67c42, 0xa66e38], { skip: site.clear });
  r.wall('x', z0, x0, x1, FLOOR_Y, top, look, [{ a: 178.2, b: 201.4, top: 11 }]);
  r.wall('x', z1, x0, x1, FLOOR_Y, top, look);
  r.wall('z', x1, z0, z1, FLOOR_Y, top, look);
  r.wall('z', x0, z0, z1, FLOOR_Y, top, look, [{ a: 151.4, b: 177.4, top: 12 }]);
  r.slab(SALON, top, 9, [0xf2dfb2, MU.gold, 0xe8cf98], { down: true, skip: (x, z) => x > 158 && x < 194 && z > 76 && z < 178 });
  r.glow.prim('plane', 176, top + 0.6, 127, 40, 106, 1, isDay() ? 0xb9e6ff : 0x3d5aa8, 0, undefined, Math.PI / 2);
  for (let i = 0; i < 9; i++) r.solid.box(176, top - 0.1, 76 + i * 12.75, 38, 0.6, 0.6, MU.gold);
  for (const x of [158, 176, 194]) r.solid.box(x, top - 0.1, 127, 0.8, 0.7, 104, MU.gold);
  let k = 3;
  for (let z = 74; z < 190; z += 13) art.hang(r, k++, x1 - 0.35, 9, z, -Math.PI / 2, 8.4);
  for (let z = 74; z < 148; z += 13) art.hang(r, k++, x0 + 0.35, 9, z, Math.PI / 2, 8.4);
  for (let x = 148; x < 210; x += 12.5) art.hang(r, k++, x, 9, z1 - 0.35, Math.PI, 8.4);
  for (const [x, z, ry] of [[156, 84, 0.6], [158, 112, 0.4], [204, 110, 0], [205, 140, 0], [200, 168, 0.8]] as const) bench(r, x, FLOOR_Y, z, ry + Math.PI / 2);
  for (const [x, z] of [[150, 98], [206, 126], [206, 92], [186, 184], [160, 184], [148, 72]] as const) bust(r.solid, frame(x, FLOOR_Y, z, Math.atan2(180 - x, 125 - z), 1.4));
  for (const z of [90, 130, 165]) chandelier(r, 172, 13.5, z, 1.7, 4);
  art.sign(r, 0, 189.8, 12.8, z0 + 0.5, 0, 12);
  return r;
}

export function buildGallery(site: Site, art: Hanging): Room {
  const r = new Room('galerie', GALLERY);
  const { x0, x1, z0, z1 } = GALLERY;
  const look: WallLook = { base: MU.woodDark, body: 0xb5493f, high: 0xd06a55, trim: MU.goldPale };
  const top = 13;
  r.slab(GALLERY, FLOOR_Y - 0.06, 3.3, isDay() ? [0xf0d3a2, 0xe4c28c] : [0xc28b4f, 0xb27c42], { skip: site.clear });
  r.wall('x', z0, x0, x1, FLOOR_Y, top, look, [site.secretGallery]);
  r.wall('x', z1, x0, x1, FLOOR_Y, top, look);
  r.wall('z', x1, z0, z1, FLOOR_Y, top + 8.5, look, [{ a: 151.4, b: 177.4, top: 12 }]);
  r.wall('z', x0, z0, z1, FLOOR_Y, top + 8.5, look, [{ a: 152.4, b: 176, top: 12 }]);
  const bays = 20;
  r.vault('x', 165, 15, x0, x1, top, 8, bays, (k, i) => (k === 3 || k === 4 || (isDay() && (k === 2 || k === 5) && i % 2) ? null : (i + k) % 2 ? (isDay() ? 0xffffff : 0xf1e4c8) : isDay() ? 0xf7ead0 : 0xe2d0ab), 0x5877c4);
  const L = (x1 - x0) / bays;
  for (let i = 0; i <= bays; i++) {
    const x = x0 + i * L;
    if (x > site.secretGallery.a - 1.5 && x < site.secretGallery.b + 1.5) continue;
    for (const s of [-1, 1]) {
      const z = 165 + s * 14.5;
      r.solid.box(x, FLOOR_Y, z, 1.2, 11, 0.9, MU.marble);
      r.solid.box(x, FLOOR_Y + 10.2, z, 1.6, 0.8, 1.2, MU.gold);
    }
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * Math.PI;
      const a1 = ((k + 1) / 8) * Math.PI;
      r.solid.beam(V(x, top + 7.8 * Math.sin(a0), 165 - 14.8 * Math.cos(a0)), V(x, top + 7.8 * Math.sin(a1), 165 - 14.8 * Math.cos(a1)), 0.55, MU.goldPale);
    }
  }
  for (let i = 0; i < bays; i++) {
    const x = x0 + (i + 0.5) * L;
    if (i > 1) art.hang(r, i * 2 + 1, x, 7.6, z1 - 0.35, Math.PI, i % 2 ? 7.4 : 6, i % 2 ? 7.4 : 6);
    if (x < site.secretGallery.a - 5 || x > site.secretGallery.b + 5) if (i !== THIEF_BAY) art.hang(r, i * 2 + 6, x, 7.6, z0 + 0.35, 0, i % 2 ? 6 : 7.4, i % 2 ? 6 : 7.4);
    if (i % 3 === 0) bench(r, x, FLOOR_Y, 178, 0);
    if (i % 3 === 1 && i > 3) bust(r.solid, frame(x + 6, FLOOR_Y, 152, 0, 1.3));
  }
  // cadre vide : le cambrioleur s'y accoude (le jour : la toile blanche de l'artiste vexé)
  const x = thiefFrameX();
  r.solid.box(x, 3.4, z0 + 0.3, 8.6, 0.8, 1, MU.gold);
  r.solid.box(x, 11.2, z0 + 0.3, 8.6, 0.8, 1, MU.gold);
  for (const s of [-1, 1]) r.solid.box(x + s * 3.95, 3.4, z0 + 0.3, 0.8, 8.4, 1, MU.gold);
  r.pane(V(x, 7.7, z0 + 0.15), V(0, 0, 1), V(1, 0, 0), 7.2, 7.2, isDay() ? 0xffffff : 0x24407c);
  r.pool(x, FLOOR_Y + 0.05, z0 + 2.4, 3, MU.lamp, 0.5);
  for (const lx of [-130, -72, -14, 44, 102]) chandelier(r, lx, 14, 165, 1.4, 6.5);
  art.sign(r, 2, x1 - 1.2, 13.6, 165, -Math.PI / 2, 12);
  return r;
}
const THIEF_BAY = 8;
export const thiefFrameX = (): number => GALLERY.x0 + (THIEF_BAY + 0.5) * ((GALLERY.x1 - GALLERY.x0) / 20);
