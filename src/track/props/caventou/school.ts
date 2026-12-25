/**
 * Caventou : l'école de plain-pied de la rue d'Arsonval, dans le repère de la rue (u vers le nord, lat vers l'est). La
 * piste traverse la cour et passe sous le préau ; le raccourci longe la clôture, dans la rue piétonne. Trois longs murs
 * peints (fresque.ts). Aucun enfant sur le circuit normal.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import type { Murals } from './fresque';
import { Face, PAL, UP } from './kit';
import { FACADE, LENGTH, PREAU, tAt, YARD_LAT, type P2 } from './layout';
import { STREET, type Town } from './town';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const A = STREET.arsonval;

const TURQUOISE = 0x23a79c;
const WHITE = 0xf1efe8;
const PINK = 0xe79ab8;
const MAUVE = 0xa98cc9;
const MOSS = 0x8a9a5b;
const PLUM = 0x6f4a4c;
const CURTAIN = 0x4f86b8;
const AQUA = 0x9fd6cf;

/** Alignement des façades de l'école sur la rue, et mur du fond de la cour. */
export const STREET_LAT = 2 + FACADE;
export const YARD_WALL = 37;
/** Trottoir de la manif : devant la pelouse, avant Berthelot. */
export const LAWN = { u0: 128, u1: 152, fence: 15 } as const;

/** Bloc dans le repère de la rue. */
export function block(t: Town, u0: number, u1: number, l0: number, l1: number, y0: number, y1: number, color: number, top: number = PAL.grey): void {
  t.prism([A.at(u0, l0), A.at(u1, l0), A.at(u1, l1), A.at(u0, l1)], y0, y1, color, 'none', top);
}

/** Façade à grandes baies : soubassement de brique violacée, vitrages à cadre blanc, rideaux, bandeau de toit. */
function bays(f: Face, w: number, o: { h: number; fascia: number; low?: number; sill?: number; curtain?: number; panels?: readonly number[]; door?: number }): void {
  const { h, low = 0.45, sill = 1 } = o;
  f.rect(0, w, 0, h, 0, WHITE);
  f.rect(0, w, 0, low, 0.03, PLUM, 'brick');
  const n = Math.max(1, Math.round(w / 3.2));
  const p = w / n;
  const top = h - 0.85;
  for (let k = 0; k < n; k++) {
    const u = k * p;
    const panel = o.panels?.[k % o.panels.length];
    if (panel) f.rect(u + 0.15, u + p - 0.15, low, sill, 0.03, panel);
    const door = k === o.door;
    f.rect(u + 0.15, u + p - 0.15, door ? 0.1 : sill, top, 0.04, PAL.white);
    for (const d of [0, 1]) f.rect(u + 0.25 + (d * (p - 0.4)) / 2, u + 0.15 + ((d + 1) * (p - 0.4)) / 2, door ? 0.3 : sill + 0.1, top - 0.1, 0.05, d === k % 2 ? (o.curtain ?? CURTAIN) : PAL.glass);
  }
  f.block(-0.2, w + 0.2, h - 0.7, h, 0, 0.55, o.fascia);
}

export function buildSchool(t: Town, track: BuiltTrack, art: Murals): void {
  grounds(t, track, art);
  westWing(t);
  preau(t);
  eastWing(t, art);
  northWing(t, art);
  nursery(t);
  garden(t);
}

/** Sols : bitume de la cour, caniveau clair, marelles et spirale blanches, sol souple vert, pelouses. */
function grounds(t: Town, track: BuiltTrack, art: Murals): void {
  const flat = (q: ReadonlyArray<readonly [number, number]>, y: number, c: number): void => t.flat(q.map(([u, l]) => A.at(u, l)), y, c, t.mass);
  flat([[-6, 6], [60, 6], [60, 37], [-6, 37]], -0.03, 0x85888b);
  flat([[58, 6], [97, 6], [97, 12], [84, 26], [58, 37]], -0.035, PAL.grass);
  flat([[57, 37], [81, 28], [82, 58], [57, 58]], -0.03, 0x5fae5f);
  flat([[97, 12], [154, 11.5], [154, 58], [92, 58], [92, 24]], -0.035, PAL.grass);
  // chaussée de la cour : gris clair d'un bout à l'autre
  const terrain = track.root.getObjectByName('terrain') as THREE.Mesh;
  const p = terrain.geometry.getAttribute('position');
  const col = terrain.geometry.getAttribute('color');
  const c = new THREE.Color(0x85888b);
  // par tranches de piste : la limite reste nette, en travers de la chaussée
  const s = track.spline;
  const [t0, t1] = [tAt(A.at(8, 7)), tAt(A.at(60, YARD_LAT))];
  for (let i = 0; i + 2 < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const [u, lat] = A.of(x, z);
    if (u < -20 || u > 75 || lat < 0 || lat > 42) continue;
    let best = Infinity;
    let at = 0;
    for (let k = Math.floor(t0 * s.n) - 60; k < t1 * s.n + 60; k++) {
      const d = (s.px[k] - x) ** 2 + (s.pz[k] - z) ** 2;
      if (d < best) [best, at] = [d, k / s.n];
    }
    if (best < 7.6 ** 2 && at > t0 && at < t1) for (let k = i; k < i + 3; k++) col.setXYZ(k, c.r, c.g, c.b);
  }
  // seuils pavés, à l'entrée et à la sortie de la cour
  const across = (k: number, lat: number): P2 => {
    const [dx, dz] = [s.px[k + 1] - s.px[k - 1], s.pz[k + 1] - s.pz[k - 1]];
    const len = Math.hypot(dx, dz);
    return [s.px[k] - (dz / len) * lat, s.pz[k] + (dx / len) * lat];
  };
  for (const at of [t0, t1]) {
    const k = Math.round(at * s.n);
    const w = Math.max(2, Math.round((0.9 / LENGTH) * s.n));
    t.flat([across(k - w, -6.9), across(k + w, -6.9), across(k + w, 6.9), across(k - w, 6.9)], 0.034, 0xb8b2a4, t.paint, false);
  }
  const line = (u0: number, u1: number, l0: number, l1: number, color: number): void => t.flat([A.at(u0, l0), A.at(u1, l0), A.at(u1, l1), A.at(u0, l1)], 0.035, color, t.paint, false);
  line(22, 60, YARD_LAT + 4.5, YARD_LAT + 4.8, 0xd9d6cc);
  for (const u of [21, 30, 39]) line(u, u + 0.12, 22.6, 33.4, 0xb9bcbe);
  art.ground('marelle', ...A.at(27, 25), A.d, 1.9, 5.6);
  art.ground('marelle', ...A.at(36.5, 30.6), A.d, 1.9, 5.6);
  art.ground('spirale', ...A.at(33.5, 25), A.d, 3.6, 3.6);
  art.ground('spirale', ...A.at(18, 27.4), A.d, 3.6, 3.6);
}

/** Classes entre la rue et la cour. */
function westWing(t: Town): void {
  const m = t.mass;
  const h = 3.9;
  block(t, 24, 43, 8, 18.6, 0, h, WHITE, 0x9b9c98);
  bays(Face.on(m, A.at(24, 8), A.at(43, 8), A.at(30, 0)), 19, { h, fascia: TURQUOISE, panels: [WHITE, MOSS, PAL.grey], low: 0.5, sill: 1.3 });
  bays(Face.on(m, A.at(24, 18.6), A.at(43, 18.6), A.at(30, 28)), 19, { h, fascia: TURQUOISE, sill: 0.9, door: 3 });
  const end = Face.on(m, A.at(24, 8), A.at(24, 18.6), A.at(0, 13));
  end.block(-0.2, 10.8, h - 0.7, h, 0, 0.5, TURQUOISE);
  end.rect(0, 10.6, 0, 0.45, 0.03, PLUM, 'brick');
  end.rect(3.5, 7, 1, 2.9, 0.04, PAL.white);
  end.rect(3.7, 6.8, 1.1, 2.8, 0.05, CURTAIN);
}

/** Préau : toit plat à bandeau turquoise au-dessus de la piste, poteaux hors des bordures, mur du fond sombre. */
function preau(t: Town): void {
  const { u0, u1, height: y } = PREAU;
  const m = t.mass;
  const [l0, l1] = [7.8, 47];
  m.poly([A.at(u0, l0), A.at(u1, l0), A.at(u1, l1), A.at(u0, l1)].map(([x, z]) => V(x, y, z)), 0x59636b, V(0, -1, 0));
  block(t, u0, u1, l0, l1, y, y + 0.9, TURQUOISE, 0x8f938f);
  for (const lat of [8.3, 13.8, 19.4, 36.7, 41.6, 46.6]) for (const u of [u0 + 0.6, u1 - 0.6]) t.box(...at3(A.at(u, lat), y / 2), 0.28, y, 0.28, A.yaw, TURQUOISE);
  // poutres claires et rampes lumineuses, pour lire le dessous
  for (const u of [u0 + 2.5, (u0 + u1) / 2, u1 - 2.5]) block(t, u - 0.12, u + 0.12, l0, l1, y - 0.22, y, 0xe9e7df);
  const back = Face.on(m, A.at(u0, l1), A.at(u1, l1), A.at(u0, 0));
  back.block(0, u1 - u0, 0, y, -0.25, 0, 0x47525a, 'none', true);
  back.block(1, u1 - u0 - 1, 0.45, 0.6, 0, 0.5, 0xb3742f);
  const front = Face.on(m, A.at(u0, l0 + 0.6), A.at(u1, l0 + 0.6), A.at(u0, 0));
  front.block(0, u1 - u0, 0, 1.1, -0.2, 0, PLUM, 'brick', true);
}

const at3 = (p: P2, y: number): [number, number, number] => [p[0], y, p[1]];

/** Fond de cour, dans l'axe du passage : frise d'oiseaux sur fond beige, puis chenille sur fond bleu nuit, sous le bandeau de fenêtres. */
function eastWing(t: Town, art: Murals): void {
  const h = 5;
  const [u0, u1] = [-7, 43.4];
  block(t, u0, u1, YARD_WALL, YARD_WALL + 11, 0, h, WHITE, 0x9b9c98);
  const f = Face.on(t.mass, A.at(u0, YARD_WALL), A.at(u1, YARD_WALL), A.at(0, 0));
  painted(f, u1 - u0, h, TURQUOISE);
  art.wall('oiseaux', f.p(-3.4 - u0 + 10, 1.75, 0.09), f.n, 20.4, 3);
  art.wall('chenille', f.p(20 - u0 + 10.6, 1.75, 0.09), f.n, 21, 3);
}

/** Mur bas à peindre, fenêtres en bande au-dessus, panneaux blancs, gris et vert mousse, bandeau de toit. */
function painted(f: Face, w: number, h: number, fascia: number): void {
  f.rect(0, w, 0, 0.25, 0.04, PLUM, 'brick');
  const n = Math.round(w / 2.6);
  for (let k = 0; k < n; k++) {
    const u = (k * w) / n;
    const p = w / n;
    if (k % 4 === 3) f.rect(u, u + p, 3.35, h - 0.7, 0.03, [MOSS, PAL.grey, PAL.white][(k >> 2) % 3]);
    else {
      f.rect(u + 0.06, u + p - 0.06, 3.35, h - 0.72, 0.03, PAL.white);
      f.rect(u + 0.16, u + p - 0.16, 3.45, h - 0.82, 0.045, k % 3 ? PAL.glass : CURTAIN);
    }
  }
  f.block(-0.2, w + 0.2, h - 0.65, h, 0, 0.55, fascia);
}

/** Bâtiment nord, le long de la rue : ronds à animaux sur fond noir ; bouquet de lames métalliques sur le toit. */
function northWing(t: Town, art: Murals): void {
  const h = 5;
  const [u0, u1] = [99, 125];
  block(t, u0, u1, STREET_LAT, STREET_LAT + 11.4, 0, h, WHITE, 0x9b9c98);
  const f = Face.on(t.mass, A.at(u0, STREET_LAT), A.at(u1, STREET_LAT), A.at(100, 0));
  painted(f, u1 - u0, h, 0xe9e7df);
  art.wall('ronds', f.p(13, 1.75, 0.09), f.n, 23, 3);
  const s = Face.on(t.mass, A.at(u0, STREET_LAT), A.at(u0, STREET_LAT + 11.4), A.at(60, STREET_LAT));
  painted(s, 11.4, h, 0xe9e7df);
  s.rect(0, 11.4, 0.25, 3.3, 0.02, MOSS);
  const n = Face.on(t.mass, A.at(u1, STREET_LAT), A.at(u1, STREET_LAT + 11.4), A.at(200, STREET_LAT));
  bays(n, 11.4, { h, fascia: 0xe9e7df, panels: [MOSS, PAL.grey], sill: 1.3, door: 1 });
  const c = A.at(104.5, STREET_LAT + 4.6);
  for (let k = 0; k < 9; k++) {
    const a = k * 0.698;
    const base = V(c[0] + 0.35 * Math.cos(a), h, c[1] + 0.35 * Math.sin(a));
    const tip = V(c[0] + (1.3 + (k % 3) * 0.5) * Math.cos(a), h + 4.6 + (k % 4) * 0.8, c[1] + (1.3 + (k % 3) * 0.5) * Math.sin(a));
    const w = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.28);
    const pts = [base.clone().sub(w), base.clone().add(w), tip.clone().add(w.clone().multiplyScalar(0.6)), tip.clone().sub(w.clone().multiplyScalar(0.2))];
    const out = V(Math.cos(a), 0.2, Math.sin(a));
    t.mass.poly(pts, k % 2 ? 0xc3cbd1 : 0xaab4bc, out);
    t.mass.poly(pts, 0x8f9aa3, out.clone().negate());
  }
}

/** Maternelle : blanche, bandeau rose et mauve, petite cour à sol souple, toboggan-baleine, bancs, tricycles. */
function nursery(t: Town): void {
  const m = t.mass;
  const h = 4.3;
  const [u0, l0, l1] = [83, 27, 57];
  block(t, u0, 92, l0, l1, 0, h, WHITE, 0x9b9c98);
  const f = Face.on(m, A.at(u0, l0), A.at(u0, l1), A.at(0, 40));
  bays(f, l1 - l0, { h, fascia: WHITE, curtain: AQUA, sill: 0.8, door: 4 });
  const w = Face.on(m, A.at(u0, l0), A.at(92, l0), A.at(88, 0));
  bays(w, 9, { h, fascia: WHITE, curtain: AQUA, sill: 0.8, panels: [PINK, MAUVE, PINK] });
  for (const [s, len] of [[f, l1 - l0], [w, 9]] as const) for (let k = 0; k * 1.5 < len - 0.2; k++) s.rect(k * 1.5, k * 1.5 + 1.42, h - 0.64, h - 0.06, 0.57, [PINK, MAUVE, WHITE][k % 3]);
  // aile en retour, au fond
  block(t, 60, u0, 52, 58, 0, h, WHITE, 0x9b9c98);
  const b = Face.on(m, A.at(60, 52), A.at(u0, 52), A.at(70, 40));
  bays(b, u0 - 60, { h, fascia: MAUVE, curtain: AQUA, sill: 0.8, panels: [MAUVE, WHITE, PINK] });

  // toboggan-baleine : on entre par la queue, on sort par la bouche
  const place = (g: THREE.BufferGeometry, u: number, y: number, lat: number, sx: number, sy: number, sz: number, c: number): void => {
    const [x, z] = A.at(u, lat);
    m.add(g, new THREE.Matrix4().makeRotationY(A.yaw).scale(V(sx, sy, sz)).setPosition(x, y, z), c);
  };
  place(new THREE.SphereGeometry(1, 12, 8), 71, 1.15, 45, 1.6, 1.5, 3, 0x3f7fd0);
  place(new THREE.SphereGeometry(1, 10, 6), 70.2, 0.7, 45, 1.45, 0.95, 2.6, 0xe9f3fa);
  for (const s of [-1, 1]) {
    place(new THREE.SphereGeometry(1, 8, 6), 69.1, 1.7, 45 + s * 1.05, 0.24, 0.28, 0.24, 0xffffff);
    place(new THREE.SphereGeometry(1, 6, 5), 68.92, 1.7, 45 + s * 1.12, 0.13, 0.16, 0.13, 0x17181c);
    t.mass.poly([v(75.4, 2.3, 45), v(77.2, 3.3, 45 + s * 1.7), v(76.2, 2.4, 45 + s * 0.4)], 0x2f6db3, UP);
    t.mass.poly([v(70.6, 0.9, 45 + s * 1.5), v(71.8, 0.9, 45 + s * 1.5), v(72.2, 0.35, 45 + s * 2.6)], 0x2f6db3, UP);
  }
  m.tube(v(73.4, 1.3, 45), v(76, 2.6, 45), 0.8, 0x3f7fd0, 8, 0.3);
  // langue-toboggan et échelle
  t.mass.poly([v(68.3, 0.75, 44.4), v(68.3, 0.75, 45.6), v(65.9, 0.12, 45.6), v(65.9, 0.12, 44.4)], 0xe23b36, UP);
  for (const s of [44.35, 45.65]) m.tube(v(68.3, 0.95, s), v(65.9, 0.3, s), 0.09, 0xffcf2b, 5);
  for (let k = 0; k < 6; k++) m.tube(v(73.2, 0.3 + k * 0.4, 46.75 - k * 0.12), v(74.2, 0.3 + k * 0.4, 46.75 - k * 0.12), 0.05, 0xffcf2b, 4);
  // jet d'eau en tige
  m.tube(v(71.5, 2.5, 45), v(71.5, 3.3, 45), 0.06, 0xbfe3f2, 4);
  for (const s of [-1, 1]) m.tube(v(71.5, 3.3, 45), v(71.5, 3.6, 45 + s * 0.6), 0.05, 0xbfe3f2, 4);

  for (const [u, l] of [[63.5, 41], [63.5, 48.5], [78.5, 40.5]] as const) {
    t.box(...at3(A.at(u, l), 0.42), 0.55, 0.1, 2.2, A.yaw + Math.PI / 2, 0xb3742f);
    t.box(...at3(A.at(u, l), 0.2), 0.4, 0.4, 1.8, A.yaw + Math.PI / 2, PAL.darkGrey);
  }
  for (const [u, l, c, a] of [[67, 39.6, 0xe23b36, 0.4], [69.2, 40.4, 0xffcf2b, 1.6], [77, 48, 0x2f7fd0, 2.6]] as const) tricycle(t, u, l, c, a);
  // grillage vert le long de la piste
  mesh(t, [57.6, 37.4], [81.6, 28.6]);
}

const v = (u: number, y: number, lat: number): THREE.Vector3 => {
  const [x, z] = A.at(u, lat);
  return V(x, y, z);
};

function tricycle(t: Town, u: number, lat: number, color: number, yaw: number): void {
  const [x, z] = A.at(u, lat);
  const q = (a: number, y: number, l: number): THREE.Vector3 => V(x + a * Math.cos(yaw) + l * Math.sin(yaw), y, z - a * Math.sin(yaw) + l * Math.cos(yaw));
  for (const [a, l, r] of [[0, 0.45, 0.2], [-0.25, -0.3, 0.14], [0.25, -0.3, 0.14]] as const) {
    const p = q(a, r, l);
    t.mass.add(new THREE.CylinderGeometry(r, r, 0.07, 8).rotateZ(Math.PI / 2), new THREE.Matrix4().makeRotationY(yaw).setPosition(p.x, p.y, p.z), 0x23262b);
  }
  t.mass.tube(q(0, 0.35, -0.3), q(0, 0.3, 0.4), 0.05, color, 4);
  t.mass.tube(q(0, 0.25, 0.45), q(0, 0.68, 0.36), 0.04, color, 4);
  t.mass.tube(q(-0.2, 0.68, 0.36), q(0.2, 0.68, 0.36), 0.035, color, 4);
}

/** Grillage vert, deux faces, poteaux et lisses. */
export function mesh(t: Town, a: readonly [number, number], b: readonly [number, number], h = 1.5, color = 0x3f7a4a): void {
  const [p, q] = [A.at(...a), A.at(...b)];
  const f = Face.on(t.mass, p, q, A.at(0, 0));
  const w = Math.hypot(q[0] - p[0], q[1] - p[1]);
  for (const y of [0.1, h / 2, h - 0.06]) f.block(0, w, y, y + 0.06, -0.03, 0.03, color, 'none', true);
  const n = Math.round(w / 0.5);
  for (let k = 0; k <= n; k++) f.bar((k * w) / n - 0.02, k % 5 ? h : h + 0.15, color);
}

/** Grille noire à barreaux, lisse haute et lisse basse, dans le repère d'une façade. */
export function railing(f: Face, w: number, h = 1.7, color = 0x1f2226): void {
  for (const y of [0.15, h - 0.2]) f.block(0, w, y, y + 0.07, -0.03, 0.03, color, 'none', true);
  const n = Math.round(w / 0.5);
  for (let k = 0; k <= n; k++) f.bar((k * w) / n - 0.02, h, color);
}

/** Pelouse, bouleau, if en colonne, massifs, grille d'entrée. */
function garden(t: Town): void {
  const m = t.mass;
  // clôture de la rue piétonne, entre l'aile ouest et la sortie de la cour
  railing(Face.on(m, A.at(57, 8), A.at(70.4, 8), A.at(60, 0)), 13.4);
  for (let k = 0; k < 4; k++) t.bush(...at3(A.at(58.5 + k * 3, 9.6), 0.55), 1.5, 0.75, 0.9, k % 2 ? 0x4f7a34 : 0x5d8a38);
  // grille devant la pelouse, portail dans l'axe de la barre
  const f = Face.on(m, A.at(LAWN.u0 - 1, LAWN.fence), A.at(LAWN.u1 + 1, LAWN.fence), A.at(130, 0));
  railing(f, 9);
  railing(f.at(12.6), 13.4);
  for (const u of [9, 12.4]) f.block(u, u + 0.25, 0, 2.3, -0.15, 0.1, 0x1f2226, 'none', true);
  for (let k = 0; k < 5; k++) t.bush(...at3(A.at(141 + k * 2.6, 17), 0.6), 1.4, 0.8, 0.9, 0x537f34);
  // fond sud de la cour : haie, clôture et arbres
  const h = Face.on(m, A.at(-14, -9), A.at(-14, 48), A.at(20, 20));
  h.block(0, 57, 0, 1.9, -1.4, 0, 0x4f7a34, 'rough', true);
  t.flat([A.at(-14, -9), A.at(-14, 60), A.at(-44, 60), A.at(-44, -9)], -0.03, PAL.grass, m);
  t.flat([A.at(-14, 48), A.at(-14, 60), A.at(57, 60), A.at(57, 48)], -0.03, PAL.grass, m);
  for (const [u, l] of [[-19, -4], [-22, 7], [-18, 16], [-23, 26], [-19, 36], [-22, 47], [2, 55], [16, 54], [30, 56], [46, 55]] as const) t.trees.push({ x: A.at(u, l)[0], z: A.at(u, l)[1], yaw: u + l, s: 1.1 + 0.25 * Math.abs(Math.sin(l)) });
  weepingBirch(t, 64, 14.6);
  weepingBirch(t, 131, 27);
  yew(t, 17.6, 12.4);
  yew(t, 137, 24);
  yew(t, 147, 25);
  for (const [u, l] of [[18.5, 9.4], [20.6, 11], [20.8, 14.8], [19.4, 16.4]] as const) t.tuft(...A.at(u, l), 0.9, 1, 14, [0xe06a9b, 0xf0b428, 0x6a8f42, 0x7a9a4e]);
}

/** Bouleau pleureur : fût blanc taché, rideaux de feuillage. */
function weepingBirch(t: Town, u: number, lat: number): void {
  const [x, z] = A.at(u, lat);
  for (let k = 0; k < 5; k++) t.mass.tube(V(x, k * 1.2, z), V(x, (k + 1) * 1.2, z), 0.2 - k * 0.02, k % 2 ? 0xd8d6cf : 0xf0eee8, 6, 0.18 - k * 0.02);
  t.bush(x, 6.4, z, 2.3, 1.4, 2.3, 0x9db84f);
  for (let k = 0; k < 9; k++) {
    const a = k * 0.698;
    const r = 1.9 + (k % 3) * 0.25;
    t.bush(x + r * Math.cos(a), 4.7 - (k % 2) * 0.6, z + r * Math.sin(a), 0.6, 1.9, 0.6, k % 2 ? 0x8fae48 : 0xa9c25c, 0);
  }
}

/** If taillé en colonne. */
function yew(t: Town, u: number, lat: number): void {
  const [x, z] = A.at(u, lat);
  t.bush(x, 2.6, z, 1.05, 2.8, 1.05, 0x2f4f33);
}
