/**
 * Repas présidentiel, « Le dessert » — ce qui remplace les plats salés, l'argenterie de table et les verres, aux mêmes places et
 * dans les mêmes encombrements : biscuit roulé (tunnel), baguette viennoise, planche de macarons, crèmes brûlées, île flottante,
 * charlotte, pont en gaufrette, chocolatière, sucriers, choux, coupes glacées, tours de macarons, tartes. Aucune marque, aucun alcool.
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';
import { REP, type PropKit } from './kit';

/** Palette du dessert : nappe menthe pâle, pour que la chantilly blanche à bords roses se voie de loin. */
export const SWEET = {
  cloth: 0xc3e6d6,
  clothShade: 0xa9d3c1,
  clothFold: 0xb6ddcc,
  cream: 0xffffff,
  creamShade: 0xf3ecf2,
  pink: 0xf0609a,
  pinkPale: 0xf9b4cf,
  berry: 0xd42a45,
  berryDark: 0x9c1a36,
  leaf: 0x57a346,
  choco: 0x5b3020,
  chocoLight: 0x8a5234,
  biscuit: 0xe3ae62,
  biscuitDark: 0xc4853c,
  crust: 0xb86a24,
  caramel: 0xd98a32,
  custard: 0xf8e29a,
  custardFold: 0xf2d784,
  pistachio: 0xa9cf74,
  lemon: 0xf9dc4e,
  lilac: 0xb99ae0,
  sky: 0x8ecbe8,
} as const;
const MACARONS = [SWEET.pinkPale, SWEET.pistachio, SWEET.lemon, SWEET.lilac, SWEET.chocoLight, SWEET.sky] as const;

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const P = new THREE.Vector3();
const S = new THREE.Vector3();

/** Ajoute une géométrie (consommée) au lot : position, rotation YXZ, échelle, repère parent facultatif. */
export function put(b: GeometryBatch, g: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, parent?: THREE.Matrix4): void {
  M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz));
  if (parent) M.premultiply(parent);
  b.add(g, M, color);
  g.dispose();
}
export const ball = (r: number, w = 8, h = 5): THREE.SphereGeometry => new THREE.SphereGeometry(r, w, h);
export const half = (r: number, w = 10, h = 3): THREE.SphereGeometry => new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, 0, Math.PI / 2);
export const drum = (r0: number, r1: number, h: number, n = 12, open = false): THREE.CylinderGeometry => new THREE.CylinderGeometry(r0, r1, h, n, 1, open);
const lathe = (pts: Array<[number, number]>, seg = 10): THREE.LatheGeometry => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

/** Macaron couché à plat : base à `y`, épaisseur ≈ 0,8 r. */
export function macaron(b: GeometryBatch, x: number, y: number, z: number, r: number, color: number, tilt = 0, parent?: THREE.Matrix4): void {
  put(b, half(r, 9, 2), color, x, y + r * 0.42, z, tilt, 0, 0, 1, 0.5, 1, parent);
  put(b, drum(r * 0.94, r * 0.94, r * 0.16, 9, true), SWEET.cream, x, y + r * 0.35, z, tilt, 0, 0, 1, 1, 1, parent);
  put(b, drum(r, r * 0.86, r * 0.28, 9, true), color, x, y + r * 0.14, z, tilt, 0, 0, 1, 1, 1, parent);
}
/** Fraise : pointe en l'air ou couchée, collerette verte. */
export function strawberry(b: GeometryBatch, x: number, y: number, z: number, r: number, parent?: THREE.Matrix4): void {
  put(b, new THREE.ConeGeometry(r, r * 1.7, 6, 1, true), SWEET.berry, x, y + r * 0.95, z, 0, 0, 0, 1, 1, 1, parent);
  put(b, half(r, 6, 2), SWEET.berry, x, y + r * 0.12, z, Math.PI, 0, 0, 1, 0.35, 1, parent);
}
/** Noix de crème à trois étages, pointe torsadée. */
export function rosette(b: GeometryBatch, x: number, y: number, z: number, r: number, color: number = SWEET.cream, parent?: THREE.Matrix4): void {
  put(b, half(r, 7, 2), color, x, y, z, 0, 0, 0, 1, 0.7, 1, parent);
  put(b, new THREE.ConeGeometry(r * 0.72, r * 1.1, 6, 1, true), color, x, y + r * 0.95, z, 0.1, 0, 0, 1, 1, 1, parent);
}

// ───────────────────────────── Grandes pièces fixes (fusionnées dans le lot du décor) ─────────────────────────────

/** Biscuit roulé en tunnel : même cylindre que la bouteille couchée. */
export function biscuitTunnel(k: PropKit, B: { x: number; z0: number; z1: number; r: number }, insideOut: (g: THREE.BufferGeometry) => THREE.BufferGeometry): void {
  const b = k.batch;
  const len = B.z1 - B.z0;
  const zc = (B.z0 + B.z1) / 2;
  const yc = B.r - 2.6;
  put(b, drum(B.r, B.r, len, 20, true), SWEET.biscuit, B.x, yc, zc, Math.PI / 2);
  put(b, insideOut(drum(B.r, B.r, len, 20, true)), SWEET.custard, B.x, yc, zc, Math.PI / 2);
  for (let i = 0; i < 6; i++) put(b, drum(B.r + 0.12, B.r + 0.12, 1.5, 20, true), i % 2 ? SWEET.biscuitDark : SWEET.choco, B.x, yc, B.z0 + 4 + i * 5.6, Math.PI / 2);
  // bouts trempés dans le chocolat, bourrelet de crème
  for (const [z, s] of [[B.z0, 1], [B.z1 + 4, -1]] as const) {
    put(b, drum(B.r + 0.2, B.r + 0.2, 3.6, 20, true), SWEET.choco, B.x, yc, z + s * 1.8, Math.PI / 2);
    put(b, new THREE.TorusGeometry(B.r, 0.8, 5, 22), SWEET.cream, B.x, yc, z);
  }
  put(b, drum(2.2, 2.2, 5, 10), SWEET.biscuit, B.x + 18, 2.2, B.z1 + 8, Math.PI / 2, 0.6);
  put(b, drum(2.3, 2.3, 1.6, 10), SWEET.choco, B.x + 18, 2.2, B.z1 + 8, Math.PI / 2, 0.6);
}

/** Pépites de chocolat sur la baguette viennoise du raccourci (la voûte garde sa forme). */
export function chocolateChips(k: PropKit, x: number, r: number, za: number, zb: number): void {
  const n = Math.round((zb - za) / 3.4);
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (0.22 + 0.56 * ((i * 0.618) % 1));
    put(k.batch, new THREE.OctahedronGeometry(0.75, 0), SWEET.choco, x + Math.cos(a) * r, Math.sin(a) * r, za + ((i + 0.5) / n) * (zb - za), 0, i, a);
  }
}

/** Planche du détour : macarons, tarte, opéra, framboises, à la place des fromages (planche bw × bl). */
export function sweetBoard(k: PropKit, x: number, z: number, bw: number, bl: number): void {
  const b = k.batch;
  put(b, new THREE.BoxGeometry(bw, 1, bl), 0x9a6a3a, x, 0.5, z);
  [[-1.7, 0], [1.7, 0], [0, 3.2]].forEach(([dx, dz], i) => macaron(b, x + dx, 1, z - 14 + dz, 1.9, MACARONS[i]));
  macaron(b, x, 2.6, z - 13, 1.9, MACARONS[4]);
  // part de tarte aux fraises
  put(b, drum(3.4, 3.2, 1.5, 3), SWEET.crust, x, 1.75, z - 1, 0, 0.4);
  put(b, drum(3.1, 3.1, 0.5, 3), SWEET.custard, x, 2.7, z - 1, 0, 0.4);
  for (const [dx, dz] of [[0, 0], [1.2, 0.7], [-1.1, 0.8], [0.1, -1.4]]) strawberry(b, x + dx, 2.9, z - 1 + dz, 0.75);
  // opéra
  for (let i = 0; i < 5; i++) put(b, new THREE.BoxGeometry(5, 0.75, 5), i % 2 ? SWEET.custard : SWEET.choco, x, 1.4 + i * 0.75, z + 8);
  put(b, half(0.8, 8, 3), REP.gold, x, 4.75, z + 8);
  for (let i = 0; i < 7; i++) put(b, ball(0.95, 6, 4), SWEET.berry, x + (i % 3) * 1.5 - 1.5, 1.7 + Math.floor(i / 3) * 0.9, z + 15 + (i % 2));
}

/** Île flottante : meringue nappée de caramel (à la place de la cloche d'argent, même rayon). */
export function floatingIsland(k: PropKit, x: number, z: number, r: number): void {
  const b = k.batch;
  put(b, drum(r + 0.9, r + 0.9, 0.25, 20), SWEET.custard, x, 0.2, z);
  for (const [dx, dz, s] of [[0, 0, 0.72], [0.45, 0.25, 0.5], [-0.42, 0.3, 0.52], [0.05, -0.48, 0.5]]) put(b, half(r * s, 12, 5), SWEET.cream, x + dx * r, 0.2, z + dz * r, 0, dx * 9, 0, 1, 0.95, 1);
  put(b, half(r * 0.6, 12, 3), SWEET.caramel, x, r * 0.42, z, 0, 0, 0, 1, 0.56, 1);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    put(b, ball(0.8, 6, 4), SWEET.caramel, x + Math.cos(a) * r * 0.62, r * (0.42 - (i % 3) * 0.07), z + Math.sin(a) * r * 0.62, 0, 0, 0, 0.8, 1.9, 0.8);
  }
  for (let i = 0; i < 5; i++) put(b, new THREE.OctahedronGeometry(0.8, 0), SWEET.biscuitDark, x + Math.cos(i * 1.4) * 2.6, r * 0.75, z + Math.sin(i * 1.4) * 2.6, i, i, 0, 1, 0.5, 1.6); // amandes
}

/** Charlotte aux fraises : biscuits debout, ruban, fruits (à la place de l'ancienne pièce montée, même rayon). */
export function charlotte(k: PropKit, x: number, z: number, r: number): void {
  const b = k.batch;
  const h = 13;
  const n = 22;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    put(b, new THREE.CapsuleGeometry(r * 0.15, h - 2, 2, 6), i % 2 ? SWEET.biscuit : 0xf0c680, x + Math.cos(a) * r * 0.86, h / 2, z + Math.sin(a) * r * 0.86);
  }
  put(b, drum(r * 1.03, r * 1.03, 1.6, 22, true), SWEET.pink, x, h * 0.42, z);
  for (const s of [-1, 1]) put(b, new THREE.ConeGeometry(1.3, 3.2, 4), SWEET.pink, x + s * 1.7, h * 0.42, z - r * 1.06, 0, 0, s * Math.PI / 2, 1, 1, 0.5);
  put(b, drum(r * 0.8, r * 0.8, 1, 16), SWEET.cream, x, h - 0.6, z);
  for (let i = 0; i < 10; i++) {
    const [a, q] = [(i / 7) * Math.PI * 2, i < 7 ? r * 0.55 : r * 0.17];
    strawberry(b, x + Math.cos(a) * q, h - 0.1, z + Math.sin(a) * q, 1.5);
  }
  rosette(b, x, h + 2, z, 1.6);
}

/** Pont : gaufrette quadrillée posée sur deux tasses de chocolat (mêmes tasses et même tablier que le pont-couteau). */
export function waferBridge(k: PropKit, cx: number, z: number, off: number): void {
  const b = k.batch;
  const w = 2 * off + 10;
  put(b, new THREE.BoxGeometry(w, 0.5, 3.4), SWEET.biscuit, cx - 3, 6.8, z);
  for (let i = 0; i < 16; i++) put(b, new THREE.BoxGeometry(0.4, 0.62, 3.5), SWEET.biscuitDark, cx - 3 - w / 2 + ((i + 0.5) / 16) * w, 6.8, z);
  put(b, new THREE.BoxGeometry(14, 1.6, 2.6), SWEET.choco, cx + off + 9, 7.3, z);
}

/** Chocolatière renversée et sa coulée, qui s'arrête avant le mur de piste (`reach` m vers +x). */
export function chocolatePot(k: PropKit, x: number, z: number, reach: number): void {
  const b = k.batch;
  put(b, half(4.5, 12, 5), REP.porcelain, x, 2.3, z, 0, 0.2, -1.35, 1.6, 1, 1);
  put(b, new THREE.TorusGeometry(4.4, 0.4, 4, 14), REP.gold, x, 2.3, z, 0, 0.2 + Math.PI / 2, 0);
  put(b, new THREE.TorusGeometry(2, 0.5, 4, 8, Math.PI), REP.porcelain, x - 2.5, 4, z - 4, 0, 0, Math.PI / 2);
  for (let i = 0; i < 3; i++) put(b, new THREE.CircleGeometry(2.6 - i * 0.4, 10), SWEET.choco, x + 5 + (i / 2) * (reach - 7), -0.04 + i * 0.01, z + Math.sin(i * 2) * 1.2, -Math.PI / 2);
}

/** Sucrier à pieds, morceaux de sucre et pince (à la place d'une carafe : r 4,6 m, h 16 m). */
export function sugarBowl(k: PropKit, x: number, z: number): void {
  const b = k.batch;
  put(b, lathe([[0.01, 0], [2.6, 0], [2.2, 1], [4.4, 4], [4.6, 7], [4.1, 9.4], [4.4, 10]], 14), REP.porcelain, x, 0, z);
  put(b, new THREE.TorusGeometry(4.55, 0.18, 3, 16), REP.gold, x, 6.6, z, Math.PI / 2);
  for (const s of [-1, 1]) put(b, new THREE.TorusGeometry(1.4, 0.35, 4, 8), REP.gold, x + s * 4.4, 6.6, z, 0, 0, 0, 0.6, 1, 1);
  for (let i = 0; i < 9; i++) put(b, new THREE.BoxGeometry(2, 2, 2), i % 3 === 2 ? 0xc99a62 : SWEET.cream, x + Math.cos(i * 2.2) * (i < 6 ? 2.3 : 1), i < 6 ? 10.4 : 12.4, z + Math.sin(i * 2.2) * (i < 6 ? 2.3 : 1), 0.3 * (i % 3), i, 0.2);
  put(b, new THREE.BoxGeometry(2, 2, 2), SWEET.cream, x, 14.4, z, 0.4, 0.5, 0.3);
}

/** Corbeille de choux nappés de chocolat (à la place du pain : r 8 m). */
export function puffBasket(k: PropKit, x: number, z: number): void {
  const b = k.batch;
  put(b, drum(8, 6, 4, 14, true), REP.porcelain, x, 2, z);
  put(b, new THREE.TorusGeometry(8, 0.45, 4, 14), REP.gold, x, 4, z, Math.PI / 2);
  put(b, drum(7.6, 7.6, 0.4, 14), SWEET.cream, x, 3.4, z);
  for (let i = 0; i < 10; i++) {
    const [a, q, y] = i < 6 ? [(i / 6) * 6.283, 4.6, 4.6] : i < 9 ? [(i / 3) * 6.283, 2.2, 7.6] : [0, 0, 10.4];
    const [px, pz] = [x + Math.cos(a) * q, z + Math.sin(a) * q];
    put(b, ball(2.3, 9, 5), SWEET.biscuit, px, y, pz, 0, 0, 0, 1, 0.85, 1);
    put(b, half(2.36, 9, 2), i % 3 === 1 ? SWEET.pinkPale : SWEET.choco, px, y + 0.5, pz, 0, 0, 0, 1, 0.7, 1);
    rosette(b, px, y + 1.9, pz, 0.6);
  }
}

// ───────────────────────────── Modèles répétés (instanciés) ─────────────────────────────

/** Coupe glacée (h ≈ 11 m, r 2,55 m : celui du verre à vin) : trois boules, coulis, gaufrette, cerise. */
export function sundaeGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, new THREE.ConeGeometry(2.1, 0.5, 10, 1, true), REP.glass, 0, 0.25, 0);
  put(b, drum(0.3, 0.45, 3.4, 5, true), REP.glass, 0, 1.9, 0);
  put(b, lathe([[0.01, 3.5], [1.2, 3.8], [2, 5.4], [2.5, 7]], 9), SWEET.pinkPale, 0, 0, 0);
  put(b, new THREE.TorusGeometry(2.4, 0.12, 3, 9), REP.glass, 0, 7, 0, Math.PI / 2);
  for (const [a, c] of [[0, SWEET.cream], [2.1, SWEET.berry], [4.2, SWEET.pistachio]] as const) put(b, ball(1.3, 7, 4), c, Math.sin(a) * 1.05, 7.4, Math.cos(a) * 1.05);
  put(b, half(1.35, 7, 2), SWEET.choco, 0, 8.4, 0, 0, 0, 0, 1, 0.7, 1);
  rosette(b, 0, 9, 0, 0.8);
  put(b, ball(0.5, 5, 3), SWEET.berryDark, 0, 10.7, 0);
  put(b, drum(0.22, 0.22, 4, 4), SWEET.biscuit, -1, 9.5, -0.6, -0.2, 0, 0.32);
  return b.build();
}

/** Tour de macarons (h ≈ 12,3 m, r 1,8 m : la flûte faisait 13 m et 1,8 m), un peu de travers. */
export function macaronTowerGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, drum(1.7, 1.8, 0.25, 9), REP.gold, 0, 0.125, 0);
  for (let i = 0; i < 7; i++) macaron(b, 0.12 * Math.sin(i * 2.1), 0.25 + i * 1.62, 0.12 * Math.cos(i * 1.7), 1.6, MACARONS[(i * 5) % 6]);
  put(b, ball(0.55, 7, 4), SWEET.berry, 0, 12.2, 0);
  return b.build();
}

/** Assiette de même rayon (8 m), garnie d'une tarte aux fruits. */
export function tartGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, lathe([[0.01, 0.05], [5.2, 0.05], [6.2, 0.35], [8, 0.62], [8.1, 0.5], [7.4, 0]], 18), REP.porcelain, 0, 0, 0);
  put(b, new THREE.TorusGeometry(7.3, 0.08, 3, 16), REP.gold, 0, 0.54, 0, Math.PI / 2);
  put(b, drum(5.4, 4.7, 1.7, 16, true), SWEET.crust, 0, 0.95, 0);
  put(b, drum(4.9, 4.9, 0.2, 18), SWEET.custard, 0, 1.85, 0);
  for (let i = 0; i < 10; i++) strawberry(b, Math.cos(i * 0.6283) * 3.9, 1.9, Math.sin(i * 0.6283) * 3.9, 0.95);
  for (let i = 0; i < 7; i++) put(b, ball(0.8, 5, 3), i % 2 ? 0x4a5fb0 : SWEET.pistachio, Math.cos(i * 0.8976) * 2.2, 2.4, Math.sin(i * 0.8976) * 2.2);
  rosette(b, 0, 1.9, 0, 1.2);
  return b.build();
}
