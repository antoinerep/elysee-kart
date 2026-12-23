/**
 * Lille — la Citadelle et son parc : enceinte de Vauban (cinq bastions de brique et de pierre, guérites, douves en
 * eau), porte Royale et son pont, casernes et chapelle, canal de la Deûle avec ses péniches, foire du Champ de Mars.
 *
 * Repères monde (X = est, −Z = nord). Le rempart est un panneau d'atlas (cf. town.ts), l'eau un maillage à part ; tout
 * le reste va dans le PropKit du circuit. Visuel seulement : rien ici ne touche aux murs ni au sol physique.
 */
import * as THREE from 'three';
import type { GeometryBatch } from '../../TrackBuilder';
import type { CityBlocks } from '../common/cityBlocks';
import { inPolygon, type XZ } from '../common/occupancy';
import { LILLE, PropKit } from './kit';
import { CASERNE_STYLE } from './town';

export const CITADEL = { x: -275, z: -118 } as const;
/** Demi-angle d'un bastion à la gorge, orientation : la courtine de la porte regarde la ville (sud-est). */
const STAR_TURN = 34;
const R_TIP = 47;
const R_NECK = 30;
const R_SHOULDER = 36;
/** Largeur des douves (m) et niveau de l'eau. */
const MOAT_W = 10;
export const WATER_Y = -1.15;
export const LAND_Y = -0.3;
/** Hauteur du rempart (m, monde). */
const RAMPART_H = 7.2;
/** Direction (rad) de la porte Royale vue du centre. */
export const GATE_ANGLE = ((STAR_TURN + 36) * Math.PI) / 180;

/** Couleurs de sol (associées à un motif de sol par `groundKind`, cf. ville.ts). */
export const SOL = {
  trottoir: 0xb5aa98,
  rue: 0x7c7770,
  berge: 0xc6baa2,
  pelouse: 0x6f9a4c,
  sousBois: 0x618b43,
  sable: 0xcfbd96,
} as const;

const at = (r: number, a: number): XZ => [CITADEL.x + r * Math.cos(a), CITADEL.z + r * Math.sin(a)];

/** Contour de l'enceinte, 5 points par bastion : gorge, épaule, pointe, épaule, gorge. */
export function citadelStar(): XZ[] {
  const out: XZ[] = [];
  const d = Math.PI / 180;
  for (let k = 0; k < 5; k++) {
    const a = (STAR_TURN + 72 * k) * d;
    out.push(at(R_NECK, a - 19 * d), at(R_SHOULDER, a - 17.9 * d), at(R_TIP, a), at(R_SHOULDER, a + 17.9 * d), at(R_NECK, a + 19 * d));
  }
  return out;
}

/** Décale un contour (sens des angles croissants) de `d` m vers l'extérieur, angles vifs conservés. */
export function offsetPoly(poly: ReadonlyArray<XZ>, d: number): XZ[] {
  const n = poly.length;
  const dir = (i: number): XZ => {
    const [ax, az] = poly[(i + n) % n];
    const [bx, bz] = poly[(i + 1) % n];
    const l = Math.hypot(bx - ax, bz - az);
    return [(bx - ax) / l, (bz - az) / l];
  };
  return poly.map(([x, z], i) => {
    const [ux, uz] = dir(i - 1);
    const [vx, vz] = dir(i);
    // normales extérieures (dz, −dx)
    const nx = uz + vz;
    const nz = -ux - vx;
    const k = d / Math.max(0.35, (nx * nx + nz * nz) / 2);
    return [x + nx * k, z + nz * k] as const;
  });
}

const STAR = citadelStar();
/** Bord extérieur des douves : l'angle rentrant de chaque courtine est coupé (contour simple). */
const MOAT = offsetPoly(STAR.filter((_, i) => i % 5 !== 0 && i % 5 !== 4), MOAT_W);
const MOAT_BANK = offsetPoly(STAR.filter((_, i) => i % 5 !== 0 && i % 5 !== 4), MOAT_W + 3);

/** Axe du canal de la Deûle, d'est en ouest puis vers le sud. */
export const CANAL: ReadonlyArray<XZ> = [
  [-30, -420], [-62, -330], [-104, -276], [-158, -256], [-225, -251], [-330, -249], [-392, -236], [-428, -200], [-440, -145],
  [-438, -88], [-428, -34], [-416, 40], [-418, 160], [-440, 330], [-470, 520],
];
export const CANAL_HALF = 10;

export function polylineDistance(line: ReadonlyArray<XZ>, x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i];
    const dx = line[i + 1][0] - ax;
    const dz = line[i + 1][1] - az;
    const f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(ax + dx * f - x, az + dz * f - z));
  }
  return best;
}

/** Le point est-il dans l'eau (douves ou canal), à `margin` m près ? L'intérieur de l'enceinte compte aussi. */
export function inWater(x: number, z: number, margin = 0): boolean {
  if (polylineDistance(CANAL, x, z) < CANAL_HALF + margin) return true;
  if (Math.hypot(x - CITADEL.x, z - CITADEL.z) > R_TIP + MOAT_W + 12) return false;
  return inPolygon(margin > 1 ? MOAT_BANK : MOAT, x, z);
}

/** Bords d'un ruban de demi-largeur `half` : normales moyennées aux coudes. */
export function ribbonEdges(line: ReadonlyArray<XZ>, half: number): { left: XZ[]; right: XZ[] } {
  const left: XZ[] = [];
  const right: XZ[] = [];
  for (let i = 0; i < line.length; i++) {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = -(b[1] - a[1]) / l;
    const nz = (b[0] - a[0]) / l;
    left.push([line[i][0] - nx * half, line[i][1] - nz * half]);
    right.push([line[i][0] + nx * half, line[i][1] + nz * half]);
  }
  return { left, right };
}

/** Rééchantillonne une ligne brisée tous les ~`step` m (arrondie par une spline). */
export function smoothLine(line: ReadonlyArray<XZ>, step: number): XZ[] {
  const c = new THREE.CatmullRomCurve3(line.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  return c.getSpacedPoints(Math.max(1, Math.round(c.getLength() / step))).map((p) => [p.x, p.z] as const);
}

const UP = new THREE.Vector3(0, 1, 0);
const V = (p: XZ, y: number): THREE.Vector3 => new THREE.Vector3(p[0], y, p[1]);

/** Surface plane d'un polygone quelconque. */
function flat(b: GeometryBatch, poly: ReadonlyArray<XZ>, y: number, color: number): void {
  const c = new THREE.Color(color);
  const pts = poly.map(([x, z]) => new THREE.Vector2(x, z));
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(pts, [])) b.tri(V(poly[i], y), V(poly[j], y), V(poly[k], y), c, UP);
}

/** Anneau plan entre deux contours de même nombre de points. */
function ring(b: GeometryBatch, inner: ReadonlyArray<XZ>, outer: ReadonlyArray<XZ>, yi: number, yo: number, color: number): void {
  const c = new THREE.Color(color);
  for (let i = 0; i < inner.length; i++) {
    const j = (i + 1) % inner.length;
    b.quad(V(inner[i], yi), V(inner[j], yi), V(outer[j], yo), V(outer[i], yo), c, UP);
  }
}

export interface CitadelTargets {
  kit: PropKit;
  blocks: CityBlocks;
  ground: GeometryBatch;
  rand: () => number;
}

/** Enceinte, douves, porte Royale et bâtiments intérieurs. */
export function addCitadelle(o: CitadelTargets): void {
  const { kit, blocks, ground } = o;
  const n = STAR.length;
  // rempart : l'extérieur est vu avec l'arête parcourue dans le sens des angles décroissants
  for (let i = 0; i < n; i++) {
    const a = STAR[(i + 1) % n];
    const b = STAR[i];
    const len = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (len < 1) continue;
    blocks.panel(a, b, WATER_Y - 0.4, RAMPART_H, 'rempart', 0xffffff, 16);
  }
  // cordon de pierre en relief et couronnement gazonné
  const c1 = offsetPoly(STAR, 0.28);
  const stone = new THREE.Color(LILLE.stone);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const f = new THREE.Vector3(STAR[j][1] - STAR[i][1], 0, STAR[i][0] - STAR[j][0]);
    kit.batch.quad(V(c1[i], 5.05), V(c1[j], 5.05), V(c1[j], 5.5), V(c1[i], 5.5), stone, f);
    kit.batch.quad(V(c1[i], 5.5), V(c1[j], 5.5), V(STAR[j], 5.5), V(STAR[i], 5.5), stone, UP);
  }
  const lip = offsetPoly(STAR, -1.1);
  const crest = offsetPoly(STAR, -3.4);
  ring(kit.batch, lip, STAR, RAMPART_H + 0.02, RAMPART_H, LILLE.stoneWarm);
  ring(kit.batch, crest, lip, RAMPART_H + 1.1, RAMPART_H, 0x76a24e);
  flat(kit.batch, crest, RAMPART_H + 1.1, 0x6b9647);
  // douves, berge maçonnée et chemin de ronde
  const tris = THREE.ShapeUtils.triangulateShape(MOAT.map(([x, z]) => new THREE.Vector2(x, z)), []);
  for (const [i, j, k] of tris) blocks.floor(MOAT[i], MOAT[j], MOAT[k], WATER_Y, 0x5c95a6);
  const m = MOAT.length;
  for (let i = 0; i < m; i++) {
    const a = MOAT[i];
    const b = MOAT[(i + 1) % m];
    blocks.panel(a, b, WATER_Y - 0.3, LAND_Y + 0.3, 'quai', 0xffffff, 8);
  }
  ring(ground, MOAT, MOAT_BANK, LAND_Y + 0.3, LAND_Y + 0.26, SOL.berge);
  ring(ground, MOAT_BANK, offsetPoly(MOAT, 12), LAND_Y + 0.26, LAND_Y - 0.1, SOL.pelouse);

  // guérites de pierre aux pointes des bastions
  for (let k = 0; k < 5; k++) {
    const [x, z] = STAR[k * 5 + 2];
    const f = kit.frame(x, 0, z);
    kit.put(f, kit.cone8, 0, 5.1, 0, 1.05, 2, 1.05, LILLE.stoneWarm, 0, Math.PI);
    kit.put(f, kit.cyl, 0, 7.5, 0, 1.05, 2.8, 1.05, LILLE.stone);
    for (let q = 0; q < 4; q++) kit.put(f, kit.box, Math.sin(q * 1.57) * 1, 7.8, Math.cos(q * 1.57) * 1, 0.3, 0.9, 0.3, LILLE.window, q * 1.57);
    kit.put(f, kit.cone8, 0, 9.8, 0, 1.35, 1.9, 1.35, LILLE.slate);
    kit.put(f, kit.ico, 0, 10.9, 0, 0.22, 0.3, 0.22, LILLE.gold);
  }

  // casernes et arsenal au-dessus du rempart, chapelle
  const y = RAMPART_H - 0.5;
  const G = GATE_ANGLE;
  const local = (u: number, v: number): XZ => [CITADEL.x + Math.cos(G) * v - Math.sin(G) * u, CITADEL.z + Math.sin(G) * v + Math.cos(G) * u];
  const block = (u0: number, u1: number, v0: number, v1: number, h: number): void =>
    blocks.block([local(u0, v0), local(u1, v0), local(u1, v1), local(u0, v1)], y, h, CASERNE_STYLE, { under: 0 });
  block(-24, -15, -10, 12, 6.4);
  block(15, 24, -10, 12, 6.4);
  block(-13, 13, -22, -13, 7.6);
  {
    const [cx, cz] = local(0, -2);
    const f = kit.frame(cx, y, cz, Math.PI / 2 - G);
    kit.span(f, -4.5, 4.5, 0, 8, -9, 6, LILLE.brick);
    kit.gable(f, 0, 8, -1.5, 9.8, 5, 15.4, LILLE.slate);
    kit.span(f, -4.9, 4.9, 0, 8.6, 6, 6.6, LILLE.stone);
    kit.gable(f, 0, 8.6, 6.3, 9.8, 5, 0.6, LILLE.stone);
    kit.put(f, kit.circle, 0, 9.8, 6.64, 1.1, 1.1, 1, LILLE.window);
    kit.span(f, -1.5, 1.5, 11, 17, 2, 5, LILLE.stoneWarm);
    for (const s of [-1, 1]) kit.span(f, s * 1.52, s * 1.56, 13.4, 16, 2.9, 4.1, LILLE.window);
    kit.span(f, -0.6, 0.6, 13.4, 16, 5, 5.05, LILLE.window);
    kit.put(f, kit.cone4, 0, 20.5, 3.5, 2.1, 7, 2.1, LILLE.slate, Math.PI / 4);
    kit.put(f, kit.ico, 0, 24.2, 3.5, 0.3, 0.4, 0.3, LILLE.gold);
  }
  porteRoyale(kit);
}

/** Porte Royale : corps de pierre à colonnes jumelées, arc profond, fronton et soleil dorés, pont sur les douves. */
function porteRoyale(kit: PropKit): void {
  const r = R_NECK * Math.cos((17 * Math.PI) / 180);
  const [gx, gz] = at(r, GATE_ANGLE);
  const f = kit.frame(gx, 0, gz, Math.PI / 2 - GATE_ANGLE);
  const stone = LILLE.stone;
  kit.span(f, -8, 8, WATER_Y, 9.6, -3, 1.4, stone);
  kit.span(f, -8.4, 8.4, WATER_Y, 1, -3, 1.8, LILLE.stoneWarm);
  for (const s of [-1, 1]) {
    kit.span(f, s * 6.4, s * 7.6, 1.4, 8, 1.4, 1.46, LILLE.brick);
    for (const x of [3.6, 5.5]) {
      kit.put(f, kit.cyl, s * x, 4.8, 2.1, 0.46, 7.6, 0.46, stone);
      kit.put(f, kit.box, s * x, 0.9, 2.1, 1.2, 0.8, 1.2, LILLE.stoneWarm);
      kit.put(f, kit.box, s * x, 8.7, 2.1, 1.15, 0.4, 1.15, LILLE.stoneWarm);
    }
  }
  // arc : encadrement, passage sombre, vantaux ouverts
  kit.span(f, -2.7, 2.7, 0, 4.4, 1.4, 1.6, LILLE.stoneWarm);
  kit.put(f, kit.vault, 0, 4.4, 1.5, 2.7, 2.7, 0.2, LILLE.stoneWarm);
  kit.span(f, -2.1, 2.1, 0, 4.4, 1.6, 1.68, 0x1c1f25);
  kit.put(f, kit.vault, 0, 4.4, 1.64, 2.1, 2.1, 0.08, 0x1c1f25);
  for (const s of [-1, 1]) kit.span(f, s * 2.1, s * 2.25, 0, 4.4, 1.6, 3.4, 0x7a2f24);
  // entablement, attique, fronton, soleil royal
  kit.span(f, -8.6, 8.6, 9, 10, -3.2, 2.9, stone);
  kit.span(f, -8.9, 8.9, 10, 10.4, -3.4, 3.2, LILLE.stoneWarm);
  kit.span(f, -6.4, 6.4, 10.4, 13, -2.4, 2, stone);
  kit.span(f, -5.2, 5.2, 10.9, 12.5, 2, 2.06, LILLE.brick);
  kit.gable(f, 0, 13, -0.1, 13.8, 3.2, 4.8, stone);
  for (let k = 0; k < 8; k++) kit.put(f, kit.box, 0, 14.2, 2.42, 0.28, 2.3, 0.14, LILLE.gold, 0, 0, (k * Math.PI) / 8);
  kit.put(f, kit.ico, 0, 14.2, 2.45, 0.7, 0.7, 0.3, LILLE.gold);
  for (const s of [-1, 1]) {
    kit.put(f, kit.ico, s * 7.6, 11.3, 0.6, 0.85, 1.1, 0.85, LILLE.gold);
    kit.put(f, kit.box, s * 3.4, 11.7, 2.12, 1.3, 1.1, 0.12, LILLE.gold);
  }
  // drapeau
  kit.put(f, kit.cyl, 0, 19.2, -0.4, 0.09, 6.4, 0.09, LILLE.iron);
  for (const [k, c] of [[0, 0x24408e], [1, 0xf7f3ea], [2, 0xd7263d]] as const) kit.span(f, 0.1 + k * 1.1, 1.2 + k * 1.1, 20.2, 22.3, -0.43, -0.37, c);
  // pont : tablier, parapets, arches sombres au ras de l'eau
  const L = MOAT_W + 9;
  kit.span(f, -3, 3, -0.5, 0.1, 1.4, L, 0xb9ac94);
  for (const s of [-1, 1]) {
    kit.span(f, s * 2.7, s * 3.2, WATER_Y - 0.2, 0.85, 1.4, L, LILLE.stoneWarm);
    for (const z of [5, 10, 15]) kit.put(f, kit.vault, s * 3.22, WATER_Y, z, 1.5, 0.75, 0.05, 0x2c3a40, Math.PI / 2);
    kit.put(f, kit.box, s * 2.95, 1.1, L, 0.9, 2.2, 0.9, stone);
    kit.put(f, kit.ico, s * 2.95, 2.6, L, 0.45, 0.5, 0.45, LILLE.gold);
  }
}

/** Point monde sur l'axe de la porte, à `d` m du centre de la Citadelle. */
export const gateAxis = (d: number): XZ => at(d, GATE_ANGLE);

/** Péniche (l ≈ 26 m), avant vers +z, flottaison à y = 0. `tone` : liseré ; `kind` : habitation ou fret. */
export function addBarge(kit: PropKit, f: THREE.Matrix4, tone: number, kind: 'logis' | 'fret'): void {
  const hull = 0x23282f;
  kit.span(f, -2.4, 2.4, -0.3, 1, -12, 9.5, hull);
  kit.put(f, kit.cone4, 0, 0.35, 9.5, 3.4, 1.3, 4.2, hull, Math.PI / 4);
  kit.span(f, -2.5, 2.5, 0.9, 1.15, -12.1, 9.5, tone);
  kit.span(f, -2.2, 2.2, 1.1, 1.25, -11.8, 9.6, 0x8a6a45);
  // timonerie, cheminée, mât
  kit.span(f, -1.6, 1.6, 1.2, 3.5, -10.6, -7.4, 0xf4eee0);
  kit.span(f, -1.63, 1.63, 2.3, 3.1, -10.3, -7.7, LILLE.window);
  kit.span(f, -1.9, 1.9, 3.5, 3.7, -10.9, -7.1, tone);
  kit.put(f, kit.cyl, 1.1, 4.2, -9.8, 0.16, 1.2, 0.16, LILLE.iron);
  kit.put(f, kit.box, 0, 2.6, 8.4, 0.12, 3, 0.12, LILLE.iron);
  if (kind === 'logis') {
    kit.span(f, -1.9, 1.9, 1.2, 2.6, -6, 6, tone);
    kit.span(f, -2.05, 2.05, 2.6, 2.75, -6.2, 6.2, 0xf4eee0);
    for (const s of [-1, 1]) for (let z = -4.8; z < 6; z += 2.4) kit.span(f, s * 1.9, s * 1.94, 1.6, 2.3, z - 0.5, z + 0.5, 0xffe2a0);
    // jardinières et linge qui sèche
    for (let z = -4; z < 6; z += 3) {
      kit.span(f, -0.6, 0.6, 2.75, 3, z - 0.3, z + 0.3, 0x8a4f3d);
      kit.put(f, kit.ico, 0, 3.2, z, 0.6, 0.35, 0.4, z > 0 ? 0xd8453f : 0x5f8f3c);
    }
  } else {
    for (let k = 0; k < 4; k++) kit.put(f, kit.cone8, 0, 1.6, -4.6 + k * 3.4, 2, 1.4, 1.9, [0xc9b06a, 0xa8895a, 0xc9b06a, 0x8d8f94][k]);
  }
}

/** Canard ou cygne posé sur l'eau (18 à 24 triangles). */
export function addDuck(kit: PropKit, x: number, y: number, z: number, yaw: number, swan: boolean): void {
  const f = kit.frame(x, y, z, yaw);
  const s = swan ? 1.7 : 1;
  const body = swan ? 0xfaf8f2 : 0x7a5a3c;
  kit.put(f, kit.cone4, 0, 0.12 * s, 0, 0.26 * s, 0.85 * s, 0.2 * s, body, 0, -Math.PI / 2 + 0.25);
  if (swan) kit.span(f, -0.07, 0.07, 0.2, 1, 0.42, 0.56, body);
  kit.put(f, kit.cone4, 0, swan ? 1.05 : 0.4, swan ? 0.62 : 0.3, 0.12 * s, 0.4 * s, 0.12 * s, swan ? 0xe58a2c : 0x1f6b45, 0, Math.PI / 2);
}

/** Grande roue du Champ de Mars : pylônes dans le décor ; la roue (repère à l'axe, plan XY) est à part. */
export function addWheelStand(kit: PropKit, f: THREE.Matrix4, axleY: number): void {
  for (const z of [-1.7, 1.7]) {
    for (const s of [-1, 1]) {
      const l = Math.hypot(axleY, 5.5);
      kit.put(f, kit.box, s * 2.75, axleY / 2, z, 0.38, l, 0.38, 0xf4eee0, 0, 0, s * Math.atan2(5.5, axleY));
    }
  }
  kit.span(f, -7, 7, 0, 0.7, -3.4, 3.4, 0xc0392b);
  kit.span(f, -7.1, 7.1, 0.7, 0.85, -3.5, 3.5, LILLE.gold);
}

export function wheelGeometry(kit: PropKit, R: number): void {
  const f = kit.frame(0, 0, 0);
  const n = 14;
  const tones = [0xd7263d, 0xf0c419, 0x2e62b5, 0xf7f3ea];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const b = ((k + 0.5) / n) * Math.PI * 2;
    const chord = 2 * R * Math.sin(Math.PI / n);
    for (const z of [-0.9, 0.9]) {
      kit.put(f, kit.box, Math.cos(b) * R * 0.99, Math.sin(b) * R * 0.99, z, 0.26, chord, 0.2, 0xf7f3ea, 0, 0, b);
      if (k % 2 === 0) kit.put(f, kit.box, (Math.cos(a) * R) / 2, (Math.sin(a) * R) / 2, z, R, 0.14, 0.14, 0xd9dde2, 0, 0, a);
    }
    kit.put(f, kit.ico, Math.cos(a) * R, Math.sin(a) * R, 0, 1.15, 1.15, 1.15, tones[k % 4]);
  }
  kit.put(f, kit.cyl, 0, 0, 0, 1, 2.6, 1, LILLE.gold, 0, Math.PI / 2);
}

/** Baraque de foire rayée ou manège : toit conique bicolore sur poteaux. */
export function addTent(kit: PropKit, f: THREE.Matrix4, r: number, a: number, b: number): void {
  const n = 10;
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  const P = (rr: number, y: number, k: number): THREE.Vector3 => new THREE.Vector3(Math.cos((k / n) * 6.2832) * rr, y, Math.sin((k / n) * 6.2832) * rr).applyMatrix4(f);
  for (let k = 0; k < n; k++) {
    const m = new THREE.Vector3(Math.cos(((k + 0.5) / n) * 6.2832), 0.6, Math.sin(((k + 0.5) / n) * 6.2832)).transformDirection(f);
    kit.batch.tri(P(r, 3.2, k), P(r, 3.2, k + 1), P(0, 3.2 + r * 0.75, 0), k % 2 ? ca : cb, m);
    kit.batch.quad(P(r, 2.6, k), P(r, 2.6, k + 1), P(r, 3.2, k + 1), P(r, 3.2, k), k % 2 ? cb : ca, m.setY(0));
    if (k % 2) kit.put(f, kit.box, Math.cos((k / n) * 6.2832) * r * 0.93, 1.4, Math.sin((k / n) * 6.2832) * r * 0.93, 0.14, 2.8, 0.14, LILLE.gold);
  }
  kit.put(f, kit.cyl, 0, 1.3, 0, r * 0.35, 2.6, r * 0.35, a);
  kit.put(f, kit.cyl12, 0, 0.2, 0, r * 0.95, 0.4, r * 0.95, 0xd9c7a6);
  kit.put(f, kit.ico, 0, 3.5 + r * 0.75, 0, 0.3, 0.4, 0.3, LILLE.gold);
}

/** Église de brique : nef, clocher carré, flèche d'ardoise. Façade vers +z. */
export function addChurch(kit: PropKit, f: THREE.Matrix4, h: number, brick: number): void {
  kit.span(f, -6, 6, -1, h * 0.42, -22, 4, brick);
  kit.gable(f, 0, h * 0.42, -9, 13, 7, 26.6, LILLE.slate);
  kit.span(f, -3.4, 3.4, -1, h * 0.72, 3, 9.8, brick);
  for (const y of [h * 0.3, h * 0.5, h * 0.72]) kit.span(f, -3.7, 3.7, y - 0.3, y + 0.3, 2.7, 10.1, LILLE.stone);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    kit.put(f, kit.box, Math.sin(a) * 3.42, h * 0.61, 6.4 + Math.cos(a) * 3.42, 1.5, h * 0.13, 0.1, LILLE.window, a);
    kit.put(f, kit.cone4, k < 2 ? 3 : -3, h * 0.72 + 1.8, k % 2 ? 3.4 : 9.4, 0.7, 3.4, 0.7, LILLE.stone, Math.PI / 4);
  }
  kit.put(f, kit.cone8, 0, h * 0.86, 6.4, 3.5, h * 0.28, 3.5, LILLE.slate);
  kit.put(f, kit.ico, 0, h, 6.4, 0.3, 0.6, 0.3, LILLE.gold);
}
