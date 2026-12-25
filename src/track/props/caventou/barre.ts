/**
 * Caventou, est du quartier : rue Berthelot après l'église, parking de la grande barre, passage sous l'immeuble (inventé),
 * local sombre et entrée de la rue d'Arsonval. Repère d'Arsonval : u vers le nord, lat vers l'est.
 */
import * as THREE from 'three';
import { climber } from './facades';
import type { Murals } from './fresque';
import { house, type HouseSpec } from './houses';
import { Face, PAL, UP } from './kit';
import { FACADE, TUNNEL, type P2 } from './layout';
import { block, railing } from './school';
import { STREET, type Town } from './town';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const A = STREET.arsonval;
const at3 = (p: P2, y: number): [number, number, number] => [p[0], y, p[1]];

/** Emprise de la barre : bouts sud et nord, façades ouest et est, hauteur d'un niveau et du toit. */
export const BARRE = { u0: -34, u1: 129, l0: TUNNEL.lat0, l1: TUNNEL.lat1, floor: 3.2, top: 16.6 } as const;
const WHITE = 0xf3f2ec;
const BLUISH = 0x7f9db8;
const ANTHRACITE = 0x3c4147;
const RED = 0xc23a32;
const BRICK = 0xa5432f;

/** Surfaces lumineuses (non éclairées par le soleil) : passage, feux. */
export interface Lights {
  poly(pts: readonly THREE.Vector3[], color: number, facing: THREE.Vector3): void;
}

export function buildBarre(t: Town, art: Murals, lights: Lights): void {
  berthelotFar(t);
  t.mass.keep(() => slab(t));
  passage(t, art, lights);
  parking(t);
  arsonvalStreet(t);
}

function berthelotFar(t: Town): void {
  const B = STREET.berthelotFar;
  const m = t.mass;
  const F = FACADE;
  // --- nord : pavillons de brique crème à un étage, tuiles, haies taillées
  const cream = (i: number): HouseSpec => ({
    w: 7.6, floors: 2, eaves: 5.5, depth: 8, brick: [0xdac9a2, 0xd2bd92, 0xe0d2b0][i % 3], sideBrick: 0xcdb98f, trim: [PAL.white, PAL.white], rise: 0, tiles: [PAL.tileRed, PAL.tileBrown][i % 2],
    roof: 'gable', bands: false, doorLeft: i % 2 === 0, door: [0x5b3b2a, 0xf0efe9, 0x2f5a4a][i % 3], shutters: [i % 3 === 0 ? 0.5 : 0, 0, i % 4 === 1 ? 1 : 0, 0], sideWindows: [true, true], frame: PAL.white,
  });
  for (let i = 0; i < 9; i++) {
    const u = 21 + i * 11.6;
    const f = B.face(m, u, u + 7.6, -F - 3);
    if (!t.fits(f, 0, 7.6, 8)) continue;
    house(f, cream(i));
    const g = B.face(m, u - 2, u + 9.6, -F);
    for (const [a, b] of [[0, 4.4], [6.2, 11.4]] as const) g.block(a, b, 0, 1.25, -0.8, 0, i % 2 ? 0x4f7a34 : 0x5a8438, 'rough', true);
    g.block(4.5, 4.75, 0, 1.4, -0.3, 0, PAL.white, 'none', true);
    g.block(5.85, 6.1, 0, 1.4, -0.3, 0, PAL.white, 'none', true);
  }
  // --- sud : grille grise et lierre au pied de l'église, massifs fleuris, immeuble de brique brune
  const g = B.face(m, 24, 58, F);
  railing(g, 34, 1.7, 0x8f979c);
  for (const [u, w, s] of [[4, 5, 1.2], [11, 4, 3.1], [19, 6, 5.4], [28, 5, 7.7]] as const) climber(g.at(0, 0.02), u, w, 1.7, s);
  for (const [u, l] of [[29, 16], [37, 18.5], [45, 16.5], [53, 18]] as const) t.trees.push({ x: B.at(u, l)[0], z: B.at(u, l)[1], yaw: u, s: 1 });
  t.flat([B.at(22, F), B.at(60, F), B.at(60, F + 16), B.at(22, F + 16)], -0.03, PAL.grass, t.mass);
  for (let k = 0; k < 6; k++) t.tuft(...B.at(27 + k * 5.4, F - 0.6), 0.8, 0.8, 10, [0xe06a9b, 0xf0b428, 0xf3f2ee, 0x6a8f42, 0x7a9a4e]);
  const b = B.face(m, 63, 101, F);
  b.block(0, 38, 0, 10.4, -11, 0, PAL.brownBrick, 'brick', true);
  b.block(-0.2, 38.2, 10.4, 10.8, -11.2, 0.35, PAL.cream, 'none', true);
  for (let k = 0; k < 10; k++)
    for (let l = 0; l < 3; l++) {
      const [u, y] = [0.8 + k * 3.75, 1 + l * 3.2];
      b.rect(u - 0.12, u + 2.72, y - 0.12, y + 1.72, 0.03, PAL.white);
      b.rect(u, u + 1.25, y, y + 1.6, 0.05, PAL.glass);
      b.rect(u + 1.35, u + 2.6, y, y + 1.6, 0.05, (k * 3 + l) % 4 ? PAL.glass : PAL.shutter);
    }
  t.signs.wall('berthelot', B.face(m, 24, 26, F).p(0.8, 2.4, 0.1), B.face(m, 24, 26, F).n, 1.2, 0.6);
  t.zebra(B, 24);
  t.zebra(B, 108);
  t.signs.ground('thirty', ...B.at(48, 0), B.d, 3, 1.7);
}

/** Immeuble de cinq niveaux : bandes blanches et fenêtres bleutées, panneaux rouges épars, pignon anthracite, tour de brique. */
function slab(t: Town): void {
  const { u0, u1, l0, l1, floor, top } = BARRE;
  const m = t.mass;
  const [a, b] = [TUNNEL.u - TUNNEL.half, TUNNEL.u + TUNNEL.half];
  const H = TUNNEL.height;
  block(t, u0, a, l0, l1, 0, top, WHITE, 0x8d908c);
  block(t, b, u1, l0, l1, 0, top, WHITE, 0x8d908c);
  for (const [lat, to] of [[l0, l0 - 10], [l1, l1 + 10]] as const) {
    const f = Face.on(m, A.at(u0, lat), A.at(u1, lat), A.at(u0, to));
    f.rect(a - u0, b - u0, H, top, 0, WHITE);
    const west = lat === l0;
    // rez-de-chaussée gris, portes, soupiraux
    for (const [p, q] of [[0, a - u0], [b - u0, u1 - u0]] as const) {
      f.rect(p, q, 0, 0.9, 0.03, 0x8b8f92);
      for (let u = p + 5; u < q - 3; u += 15.2) {
        f.block(u - 0.4, u + 2.2, 2.65, 2.9, 0, 1.1, ANTHRACITE);
        f.rect(u, u + 1.8, 0.05, 2.6, 0.04, 0x2f3a44);
        f.rect(u + 0.95, u + 1.65, 0.3, 2.4, 0.05, BLUISH);
      }
    }
    const pitch = 3.8;
    const n = Math.floor((u1 - u0 - 0.6) / pitch);
    for (let l = 0; l < 5; l++) {
      const y = l * floor + 1.15;
      for (let k = 0; k < n; k++) {
        const u = 0.6 + k * pitch;
        const inHole = l * floor < H && u + pitch > a - u0 - 0.6 && u < b - u0 + 0.6;
        const door = l === 0 && [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].some((d) => [0, b - u0].some((p) => Math.abs(p + 5.9 + d * 15.2 - u - pitch / 2) < 2.9));
        if (inHole || door) continue;
        f.rect(u, u + pitch - 0.35, y, y + 1.5, 0.03, BLUISH);
        f.rect(u + pitch / 2 - 0.25, u + pitch / 2 - 0.12, y, y + 1.5, 0.045, WHITE);
        const h = (k * 37 + l * 53 + (west ? 0 : 11)) % 19;
        if (h < 2) f.rect(u, u + pitch / 2 - 0.25, y - 0.95, y + 1.5, 0.05, RED);
        else if (h < 7) f.rect(u, u + pitch / 2 - 0.25, y + 0.5, y + 1.5, 0.05, h < 5 ? PAL.shutter : 0xdfe7ee);
      }
      if (l * floor > H) f.block(0, u1 - u0, l * floor + 0.02, l * floor + 0.16, 0, 0.12, 0xd7d6cf);
    }
    f.block(-0.2, u1 - u0 + 0.2, top, top + 0.5, -0.4, 0.2, ANTHRACITE, 'none', true);
  }
  // pignons anthracite
  for (const [u, to] of [[u1, u1 + 10], [u0, u0 - 10]] as const) {
    const g = Face.on(m, A.at(u, l0), A.at(u, l1), A.at(to, l0));
    g.rect(0, l1 - l0, 0, top, 0.04, ANTHRACITE);
    for (let y = 2.7; y < top; y += 2.7) g.rect(0, l1 - l0, y, y + 0.05, 0.05, 0x555b62);
  }
  // haute tour de brique rouge, côté parking, près du pignon nord
  block(t, 119, 125, l0 - 5, l0 + 1, 0, 0.01, BRICK);
  t.prism([A.at(119, l0 - 5), A.at(125, l0 - 5), A.at(125, l0 + 1), A.at(119, l0 + 1)], 0, 23, BRICK, 'brick', ANTHRACITE);
  const s = Face.on(m, A.at(119, l0 - 5), A.at(125, l0 - 5), A.at(122, l0 - 20));
  for (let y = 2; y < 21; y += 1.6) s.rect(2.6, 3.4, y, y + 1.1, 0.03, 0x2f3a44);
  // volumes gris à balcons rouges, en saillie côté école et côté parking
  for (const [u, lat, dir] of [[34, l1, 1], [78, l1, 1], [108, l1, 1], [52, l0, -1], [92, l0, -1]] as const) {
    const f = Face.on(m, A.at(u, lat), A.at(u + 11, lat), A.at(u, lat + dir * 10));
    f.block(0, 11, 5.6, 19.4, -4, 0.9, 0x9aa0a5, 'none', true);
    for (let l = 0; l < 4; l++) {
      const y = 6.4 + l * 3.2;
      for (const k of [0.8, 6]) {
        f.rect(k, k + 4.2, y + 0.1, y + 2.3, 0.93, 0x5f7488);
        f.block(k - 0.2, k + 4.4, y - 0.2, y, 0.9, 2, 0xd7d6cf);
        f.block(k - 0.2, k + 4.4, y, y + 0.95, 1.9, 2, RED, 'none', true);
      }
    }
  }
}

/** Passage sous la barre : portique jaune et bleu, parois claires, deux lignes de lumière au plafond, flèches au sol. */
function passage(t: Town, art: Murals, lights: Lights): void {
  const { u, half, height: H, lat0, lat1 } = TUNNEL;
  const m = t.mass;
  const [a, b] = [u - half, u + half];
  const p = (x: number, y: number, lat: number): THREE.Vector3 => V(...at3(A.at(x, lat), y));
  m.poly([p(a, H, lat0), p(b, H, lat0), p(b, H, lat1), p(a, H, lat1)], 0xcfd4d8, V(0, -1, 0));
  for (const [x, to] of [[a, b], [b, a]] as const) {
    const f = Face.on(m, A.at(x, lat0), A.at(x, lat1), A.at(to, lat0));
    const w = lat1 - lat0;
    f.rect(0, w, 0, H, 0.02, 0xe9e6da);
    f.rect(0, w, 0.9, 1.5, 0.04, 0x2f7fb8);
    f.rect(0, w, 1.55, 1.75, 0.04, 0xffcf3a);
    for (let k = 0; k < 4; k++) {
      const q = f.at(0.7 + k * 3.05, 0.05);
      lights.poly([q.p(0, 3.6), q.p(2, 3.6), q.p(2, 4), q.p(0, 4)], 0xfff4cf, f.n);
    }
  }
  for (const x of [u - 3.4, u + 3.4]) for (let l = lat0 + 0.6; l < lat1 - 1; l += 2.9) lights.poly([p(x - 0.35, H - 0.05, l), p(x + 0.35, H - 0.05, l), p(x + 0.35, H - 0.05, l + 2.1), p(x - 0.35, H - 0.05, l + 2.1)], 0xfff8e0, V(0, -1, 0));
  // portiques aux deux bouts
  for (const [lat, dir] of [[lat0, -1], [lat1, 1]] as const) {
    const f = Face.on(m, A.at(a - 1.2, lat), A.at(b + 1.2, lat), A.at(u, lat + dir * 10));
    const w = b - a + 2.4;
    for (let k = 0; k < 11; k++) for (const e of [0, w - 1.2]) f.block(e, e + 1.2, (k * (H + 0.8)) / 11, ((k + 1) * (H + 0.8)) / 11, 0, 0.35, k % 2 ? 0x2f6db3 : 0xffcf3a);
    f.block(1.2, w - 1.2, H - 0.05, H + 0.8, 0, 0.35, 0x2f6db3);
    if (dir < 0) art.wall('passage', f.p(w / 2, H + 1.75, 0.42), f.n, 9, 1.7);
    f.block(w / 2 - 4.7, w / 2 + 4.7, H + 0.8, H + 2.7, 0, 0.35, 0x23262b);
    const q = f.at(0, 0.4);
    for (let k = 0; k < 9; k++) lights.poly([q.p(2 + k * 1.75, H + 0.2), q.p(2.8 + k * 1.75, H + 0.2), q.p(2.8 + k * 1.75, H + 0.55), q.p(2 + k * 1.75, H + 0.55)], 0xffe9a0, f.n);
  }
  // flèches au sol, à l'approche
  const dir: P2 = [-A.d[1], A.d[0]];
  t.signs.ground('arrow', ...A.at(u, -26), dir, 2, 5);
  t.signs.ground('arrow', ...A.at(u, -1.5), dir, 2, 5);
}

const CARS = [0xe9e9e6, 0xb9bdc0, 0x4a4f55, 0x2b2e33, 0x8a1f2a, 0x2f4f7a, 0xcfcfca, 0x6d8aa3, 0xc0a04a];

function parking(t: Town): void {
  const m = t.mass;
  // places en épi droit, deux rangées entre la voie et la barre
  for (const [lat, yaw] of [[-32.4, 0], [-26.2, Math.PI]] as const)
    for (let k = 0; k < 34; k++) {
      const u = 29 + k * 2.6;
      t.mark(A, u - 1.3, u - 1.2, lat - 2.3, lat + 2.3);
      if (t.rand() < 0.6 || (lat > -30 && Math.abs(u - 57.5) < 6.5) || (lat > -30 && Math.abs(u - 97.5) < 6.5)) continue;
      const [x, z] = A.at(u, lat);
      if (!t.free(x, z, 9.6, 8)) continue;
      t.cars.push({ x, z, yaw: A.yaw + Math.PI / 2 + yaw, color: CARS[Math.floor(t.rand() * CARS.length)] });
    }
  // côté ouest : grille noire et haie, arbres, long bâtiment bas
  const f = Face.on(m, A.at(-14, -53), A.at(142, -53), A.at(0, 0));
  railing(f, 156);
  for (let u = 0; u < 154; u += 7.8) f.block(u + 0.3, u + 7.4, 0, 1.3 + 0.12 * Math.sin(u), -1.5, -0.35, (u / 7.8) % 2 < 1 ? 0x4f7a34 : 0x466e30, 'rough', true);
  t.flat([A.at(-40, -53), A.at(146, -53), A.at(146, -84), A.at(-40, -84)], -0.035, PAL.grass, t.mass);
  for (let k = 0; k < 9; k++) t.trees.push({ x: A.at(4 + k * 16, -58.5)[0], z: A.at(4 + k * 16, -58.5)[1], yaw: k, s: 1.05 + 0.2 * (k % 3) });
  const g = Face.on(m, A.at(20, -66), A.at(128, -66), A.at(20, 0));
  g.block(0, 108, 0, 7.2, -13, 0, 0xd9d5ca, 'none', true);
  g.block(-0.2, 108.2, 7.2, 7.7, -13.2, 0.4, 0x6f7a84, 'none', true);
  for (const y of [1, 4.3]) for (let k = 0; k < 26; k++) g.rect(1 + k * 4.1, 4.2 + k * 4.1, y, y + 1.9, 0.04, k % 5 ? PAL.glass : 0xb8623f);
  // bout sud : haie et arbres derrière le virage
  for (const [u, l] of [[-16, -40], [-18, -30], [-12, -51], [-20, -47], [-24, -38], [-26, -52], [-22, -58], [-15, -23]] as const) t.trees.push({ x: A.at(u, l)[0], z: A.at(u, l)[1], yaw: u, s: 1.15 });
  const s = Face.on(m, A.at(-6.5, -52), A.at(-6.5, -23), A.at(20, -40));
  s.block(0, 29, 0, 1.5, -1.2, 0, 0x4f7a34, 'rough', true);
  // chevrons du virage, face à l'arrivée
  const c = Face.on(m, A.at(-5.2, -47), A.at(-5.2, -39), A.at(20, -43));
  for (let k = 0; k < 4; k++) {
    c.block(k * 2.2, k * 2.2 + 1.9, 0.5, 2, -0.1, 0, 0x1d2a5a, 'none', true);
    // vers la gauche du conducteur, donc vers l'est
    const e = c.t.x * -A.d[1] + c.t.z * A.d[0] > 0 ? 1 : -1;
    const o = k * 2.2 + 0.95;
    for (const up of [0, 1]) c.shape([[o - 0.45 * e, up ? 1.85 : 0.65], [o - 0.05 * e, up ? 1.85 : 0.65], [o + 0.45 * e, 1.25], [o + 0.05 * e, 1.25]], 0.02, PAL.white);
  }
  // lampadaires
  for (const u of [30, 62, 94, 126]) t.lamps.push({ x: A.at(u, -51.6)[0], z: A.at(u, -51.6)[1], yaw: Math.atan2(-A.d[1], A.d[0]) });
}

/** Entre la barre et Berthelot : local bas brun sombre, pelouse, potelets ; bancs le long de la rue piétonne. */
function arsonvalStreet(t: Town): void {
  const m = t.mass;
  block(t, 136, 145, -24, -13, 0, 3.4, 0x4a3b36, 0x3a3331);
  const f = Face.on(m, A.at(136, -13), A.at(145, -13), A.at(140, 0));
  f.block(-0.2, 9.2, 3.2, 3.6, 0, 0.3, 0x2f2a2a);
  f.rect(1, 3.6, 0.05, 2.5, 0.04, 0x2a2424);
  f.rect(5, 8, 1.4, 2.4, 0.04, 0x8d9aa3);
  t.flat([A.at(129, -36), A.at(150, -36), A.at(150, -9.4), A.at(129, -9.4)], -0.035, PAL.grass, t.mass);
  for (const [u, l] of [[132, -30], [141, -31], [133, -14]] as const) t.trees.push({ x: A.at(u, l)[0], z: A.at(u, l)[1], yaw: u, s: 1 });
  for (let u = 26; u < 92; u += 15) {
    const [x, z] = A.at(u, -6.6);
    t.box(x, 0.45, z, 0.6, 0.1, 2, A.yaw, PAL.wood);
    t.box(x, 0.21, z, 0.45, 0.42, 1.6, A.yaw, PAL.darkGrey);
  }
  // rue piétonne : pavage clair en chevrons
  for (let u = 20; u < 96; u += 4) m.poly([A.at(u, -3.5), A.at(u + 4, -3.5), A.at(u + 4, 5.5), A.at(u, 5.5)].map(([x, z]) => V(x, 0.004, z)), 0xb58a78, UP, 'chevron');
  m.poly([A.at(-2, -9), A.at(20, -9), A.at(20, 6), A.at(-2, 6)].map(([x, z]) => V(x, -0.02, z)), 0xa9a49a, UP, 'rough');
}
