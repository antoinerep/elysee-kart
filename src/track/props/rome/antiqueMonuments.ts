/**
 * Rome antique — grands monuments neufs et peints, posés sur les emprises de ceux d'aujourd'hui : voiles du Colisée,
 * Capitole, forum, nymphée, mausolée, temple rond, grand cirque. Fusionnés dans le décor fixe du circuit.
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';
import { ANT, LOOKS, honorColumn, stoa, temple, triumph } from './antiqueKit';
import { COLOSSEUM_A, COLOSSEUM_B } from './heroes';
import { GEO, Kit, ROME, placeY, waterDisc } from './kit';
import type { ColumnInstance } from './monuments';

const at = (m: THREE.Matrix4, x: number, y: number, z: number, ry = 0): THREE.Matrix4 => new THREE.Matrix4().multiplyMatrices(m, placeY(x, y, z, ry));

/** Voiles : bord extérieur et intérieur (part des demi-axes, hauteur en m). */
const SAIL = { k0: 1.1, y0: 27.6, k1: 0.42, y1: 34.5, panels: 24 } as const;
/** Dessus du mur du Colisée, où le public se tient sous les voiles. */
export const COLOSSEUM_TOP = 24.25;
/** Balcons des arcades : planchers des deux rangs du haut, part des demi-axes. */
export const COLOSSEUM_BALCONIES = { floors: [7.7, 13.7], k: 1.018, bays: 48 } as const;

/** Voiles rayées, mâts dorés et balcons drapés du Colisée neuf ; `rich` : niveau de détail proche. */
export function colosseumDress(rich: boolean): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const kit = new Kit(b);
  const id = new THREE.Matrix4();
  const P = (a: number, k: number, y: number): THREE.Vector3 => new THREE.Vector3(Math.cos(a) * COLOSSEUM_A * k, y, Math.sin(a) * COLOSSEUM_B * k);
  const up = new THREE.Vector3(0, 1, 0);
  const down = new THREE.Vector3(0, -1, 0);
  const tones = [ANT.red, ANT.cream, ANT.gold, ANT.cream].map((h) => new THREE.Color(h));
  const shade = [0x9a3426, 0xd8c79c, 0xc49a30, 0xd8c79c].map((h) => new THREE.Color(h));
  for (let i = 0; i < SAIL.panels; i++) {
    const a = (i / SAIL.panels) * Math.PI * 2;
    const c = ((i + 1) / SAIL.panels) * Math.PI * 2;
    const mid = (a + c) / 2;
    const ym = (SAIL.y0 + SAIL.y1) / 2 - 0.9;
    const km = (SAIL.k0 + SAIL.k1) / 2;
    for (const [k0, y0, k1, y1] of [[SAIL.k0, SAIL.y0, km, ym], [km, ym, SAIL.k1, SAIL.y1]] as const) {
      b.quad(P(a, k0, y0), P(c, k0, y0), P(c, k1, y1), P(a, k1, y1), tones[i % 4], up);
      if (rich) b.quad(P(a, k0, y0), P(c, k0, y0), P(c, k1, y1), P(a, k1, y1), shade[i % 4], down);
    }
    // lambrequin en pointe au bord
    const out = new THREE.Vector3(Math.cos(mid), 0, Math.sin(mid));
    b.tri(P(a, SAIL.k0, SAIL.y0), P(c, SAIL.k0, SAIL.y0), P(mid, SAIL.k0 + 0.01, SAIL.y0 - 1.7), tones[(i + 1) % 4], out);
    b.quad(P(a, SAIL.k1, SAIL.y1), P(c, SAIL.k1, SAIL.y1), P(c, SAIL.k1, SAIL.y1 + 0.5), P(a, SAIL.k1, SAIL.y1 + 0.5), tones[2], out);
    if (!rich) continue;
    const foot = P(a, 1.03, 0);
    kit.put(id, GEO.cyl6, foot.x, 25, foot.z, 0.2, 10.5, 0.2, ANT.wood);
    kit.put(id, GEO.ico, foot.x, 30.6, foot.z, 0.5, 0.5, 0.5, ANT.gold);
  }
  if (rich) {
    // un drap de couleur pend à chaque balcon
    const n = COLOSSEUM_BALCONIES.bays;
    const cloth = [ANT.red, ANT.gold, ANT.blue, ANT.teal, ANT.plum];
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      const nx = Math.cos(a) / COLOSSEUM_A;
      const nz = Math.sin(a) / COLOSSEUM_B;
      const yaw = Math.atan2(nx, nz);
      COLOSSEUM_BALCONIES.floors.forEach((y, l) => {
        const p = P(a, COLOSSEUM_BALCONIES.k, 0);
        const m = placeY(p.x, y, p.z, yaw);
        kit.block(m, 0, -0.2, 0.05, 2.9, 0.22, 1.1, ANT.cream);
        kit.block(m, 0, 0, 0.56, 2.7, 0.75, 0.1, cloth[(i * 2 + l) % 5]);
        kit.block(m, 0, 0.75, 0.56, 2.9, 0.12, 0.18, ANT.gold);
      });
    }
  }
  return b.build();
}

/** Capitole : grand temple sur un haut podium, deux temples plus petits et portiques. Façade en z = 0, emprise 104 × 41 m. */
export function capitol(kit: Kit, cols: ColumnInstance[], m: THREE.Matrix4): void {
  kit.block(m, 0, 0, -22, 104, 7, 34, 0xe9cf98);
  kit.block(m, 0, 6.4, -22, 105, 0.7, 35, ANT.cream);
  const front = new THREE.Color(0xd9b878);
  const face = at(m, 0, 0, -4.95);
  for (let k = -5; k <= 5; k++) if (Math.abs(k) > 1) kit.archDecal(face, k * 9, 0, 5, 3, front, 4);
  for (let i = 0; i < 9; i++) kit.block(m, 0, 0, (9 - i) * 0.55 - 5, 24, (7 * (i + 1)) / 9, (9 - i) * 1.1, i % 2 ? ANT.shade : ANT.cream);
  for (const s of [-1, 1]) {
    kit.block(m, s * 13.2, 0, -2.2, 2.2, 8, 5.6, ANT.marble);
    kit.horse(m, s * 13.2, 8, -2, 1.7, ANT.gold, 0, 0.3);
  }
  temple(kit, cols, at(m, 0, 7, -9), 40, 24, 25, { wall: 0xe07a4a, tympanum: ANT.blue, base: ANT.red, roof: 0xd9a53a }, 1.6, 8);
  for (let i = 0; i < 4; i++) kit.horse(m, -3 + i * 2, 36.6, -8.6, 1.5, ANT.gold, 0, 0.3);
  kit.statue(m, 0, 36.8, -11, 6, 0);
  temple(kit, cols, at(m, -37, 7, -9), 19, 18, 15, LOOKS[1], 1.2, 4);
  temple(kit, cols, at(m, 37, 7, -9), 19, 18, 15, LOOKS[2], 1.2, 4);
}

/** Forum neuf : repère de `buildForum` (x le long de la Via, façades en z ≈ 0 vers −z). Rend la place de la Curie. */
export function forum(kit: Kit, cols: ColumnInstance[], m: THREE.Matrix4): THREE.Matrix4 {
  const face = (x: number, z: number): THREE.Matrix4 => at(m, x, 0, z, Math.PI);
  temple(kit, cols, face(-52, 3), 20, 22, 17, LOOKS[0], 2.6, 6);
  triumph(kit, at(m, -22, 0, 5), 23, 9);
  temple(kit, cols, face(6, 4), 17, 20, 19, LOOKS[1], 3, 6);
  // Curie : brique peinte, trois fenêtres, perron où l'on vote
  const c = face(34, 4);
  kit.block(c, 0, 0, -10, 19, 17, 20, 0xd9744a);
  kit.block(c, 0, 0, -10, 19.4, 3.4, 20.4, ANT.red);
  kit.block(c, 0, 16.4, -10, 20.4, 0.9, 21.4, ANT.cream);
  kit.gable(at(c, 0, 17.3, -10), 20.6, 5, 21.6, ROME.terracotta);
  kit.gable(at(c, 0, 17.6, 0.35), 15, 3.6, 0.5, ANT.gold);
  const f = at(c, 0, 0, 0.24);
  for (const x of [-5.4, 0, 5.4]) kit.archDecal(f, x, 9.4, 2.6, 3.6, new THREE.Color(ANT.blue), 5);
  kit.archDecal(f, 0, 1.6, 4.6, 4, new THREE.Color(ANT.gold), 5);
  kit.archDecal(at(f, 0, 0, 0.04), 0, 1.6, 3.8, 3.8, new THREE.Color(ANT.dark), 5);
  for (let i = 0; i < 4; i++) kit.block(c, 0, 0, 0.2 + (4 - i) * 0.55, 17, 0.4 * (i + 1), (4 - i) * 1.1, i % 2 ? ANT.shade : ANT.cream);
  stoa(kit, cols, face(-22, 21), 34, 6, 9, LOOKS[2]);
  for (const x of [-37, -8, 21]) honorColumn(kit, at(m, x, 0, 9), 17, x < 0 ? ANT.blue : ANT.red);
  return c;
}

/** Basilique à trois arcades peintes, à la place des grandes voûtes en ruine. Emprise 36 × 14 m, ouverte vers +z. */
export function basilica(kit: Kit, m: THREE.Matrix4): void {
  kit.block(m, 0, 0, -7.5, 36, 13, 13, 0xe9b84a);
  kit.block(m, 0, 0, -7.5, 36.3, 2.6, 13.3, ANT.red);
  kit.block(m, 0, 12.6, -7.5, 37, 0.9, 14, ANT.cream);
  kit.block(m, 0, 13.5, -8.5, 24, 6, 9, 0xe07a4a);
  kit.gable(new THREE.Matrix4().multiplyMatrices(at(m, 0, 19.5, -8.5), new THREE.Matrix4().makeRotationY(Math.PI / 2)), 10.6, 3, 25.4, ROME.terracotta);
  const f = at(m, 0, 0, -0.95);
  for (const x of [-12, 0, 12]) {
    kit.archDecal(f, x, 0, 9, 6, new THREE.Color(ANT.cream), 7);
    kit.archDecal(at(f, 0, 0, 0.04), x, 0, 7.8, 6, new THREE.Color(ANT.arch), 7);
    kit.archDecal(at(f, 0, 0, 0.08), x, 0, 5.6, 5, new THREE.Color(0xe0a04a), 6);
    kit.statue(m, x, 0, -0.2, 4.6, 0);
  }
  for (const x of [-17.2, -6, 6, 17.2]) kit.column(m, x, 0, -0.3, 0.75, 12.4, ANT.cream);
  for (const x of [-8, -4, 0, 4, 8]) kit.archDecal(at(m, 0, 0, -3.95), x, 15, 1.8, 1.8, new THREE.Color(ANT.blue), 4);
}

/** Nymphée : façade d'eau à deux rangs de niches, statues peintes, bassin en demi-lune. Façade vers +z, mêmes emprises que la fontaine. */
export function nymphaeum(kit: Kit, water: GeometryBatch, m: THREE.Matrix4): void {
  kit.block(m, 0, 0, -6, 52, 9, 11, 0xe07a4a);
  kit.block(m, 0, 0, -6, 52.2, 2, 11.2, ANT.red);
  kit.block(m, 0, 9, -6, 53, 0.8, 12, ANT.cream);
  kit.block(m, 0, 9.8, -7, 34, 8, 8, 0x5aa79c);
  kit.block(m, 0, 17.8, -7, 35, 0.8, 9, ANT.cream);
  kit.pediment(m, 18.6, -2.9, 14, 3.6, 8, ANT.gold);
  for (const [y, z, h, w, xs] of [[1, -0.46, 4, 3.6, [-21, -14, -7, 0, 7, 14, 21]], [10.4, -2.95, 3.6, 3.2, [-12, -6, 0, 6, 12]]] as const) {
    const f = at(m, 0, 0, z);
    for (const [i, x] of xs.entries()) {
      kit.archDecal(f, x, y, w + 0.7, h, new THREE.Color(ANT.cream), 5);
      kit.archDecal(at(f, 0, 0, 0.04), x, y, w, h, new THREE.Color(i % 2 ? ANT.blue : 0x3f86a8), 5);
      kit.statue(m, x, y, z + 0.6, h + 0.6, 0);
      if (i) kit.column(m, (x + xs[i - 1]) / 2, y - 0.6, z + 0.9, 0.42, h + 3.4, ANT.cream);
    }
  }
  for (const x of [-7, 0, 7]) kit.put(m, GEO.box, x, 1.1, 1.2, 2.2, 1.6, 0.15, 0x9fe3e6);
  const R = 12;
  const segs = 10;
  for (let k = 0; k < segs; k++) {
    const a = ((k + 0.5) / segs) * Math.PI;
    kit.put(m, GEO.box, Math.cos(a) * R, 0.45, 1 + Math.sin(a) * R, 0.8, 0.95, 2 * R * Math.sin(Math.PI / (2 * segs)) + 0.25, k % 2 ? ANT.gold : ANT.marble, -a);
  }
  const V = (x: number, z: number): THREE.Vector3 => new THREE.Vector3(x, 0.55, z).applyMatrix4(m);
  for (let k = 0; k < segs; k++) {
    const [a, b] = [(k / segs) * Math.PI, ((k + 1) / segs) * Math.PI];
    water.tri(V(0, 1), V(Math.cos(a) * 11.7, 1 + Math.sin(a) * 11.7), V(Math.cos(b) * 11.7, 1 + Math.sin(b) * 11.7), new THREE.Color(ROME.turquoise), new THREE.Vector3(0, 1, 0));
  }
}

/** Mausolée rond d'un empereur : tambour de marbre, statues, tertre planté de cyprès, char doré. Même rayon que le château. */
export function mausoleum(kit: Kit, m: THREE.Matrix4, R: number): void {
  kit.put(m, GEO.cyl24, 0, 9, 0, R, 18, R, ANT.marble);
  kit.put(m, GEO.cyl24, 0, 2.2, 0, R + 0.2, 4.4, R + 0.2, ANT.red);
  kit.put(m, GEO.cyl24, 0, 14.8, 0, R + 0.2, 1.8, R + 0.2, ANT.blue);
  kit.put(m, GEO.cyl24, 0, 18.3, 0, R + 0.4, 0.8, R + 0.4, ANT.gold);
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    kit.put(m, GEO.box, c * R, 9.2, s * R, 0.5, 10, 0.9, ANT.cream, -a);
    if (k % 2 === 0) kit.statue(m, c * (R - 0.9), 18.7, s * (R - 0.9), 3.4, 0, false, Math.PI / 2 - a);
    else {
      kit.put(m, GEO.cone8, c * (R - 3.6), 22.6, s * (R - 3.6), 1, 5.6, 1, 0x2f5a30);
    }
  }
  kit.put(m, GEO.cone8, 0, 21.2, 0, R - 1.6, 5.2, R - 1.6, 0x86a84c);
  kit.put(m, GEO.cyl16, 0, 25.6, 0, 5, 6, 5, ANT.cream);
  kit.put(m, GEO.cyl16, 0, 28.9, 0, 5.4, 0.7, 5.4, ANT.gold);
  for (let i = 0; i < 4; i++) kit.horse(m, -2.7 + i * 1.8, 29.2, 1.4, 1.5, ANT.gold, 0, 0.3);
  kit.block(m, 0, 29.2, -1.4, 4, 2.2, 2.2, ANT.gold);
  kit.statue(m, 0, 31, -1.6, 5, 0);
}

/** Temple à coupole dorée (façade en z = 0, vers +z), au bout de l'axe de la place. */
export function domeTemple(kit: Kit, cols: ColumnInstance[], m: THREE.Matrix4): void {
  kit.block(m, 0, 0, -36, 70, 2, 74, ANT.marble);
  kit.put(m, GEO.cyl24, 0, 13, -40, 28, 24, 28, 0xe07a4a);
  kit.put(m, GEO.cyl24, 0, 4.5, -40, 28.3, 5, 28.3, ANT.red);
  kit.put(m, GEO.cyl24, 0, 25.4, -40, 28.8, 1.6, 28.8, ANT.cream);
  kit.put(m, GEO.cyl24, 0, 27.4, -40, 25, 3, 25, ANT.blue);
  kit.put(m, GEO.dome, 0, 28.4, -40, 24.5, 17, 24.5, 0xe2ab38);
  kit.put(m, GEO.cyl16, 0, 45.3, -40, 4, 0.8, 4, ANT.cream);
  temple(kit, cols, at(m, 0, 0, 0), 42, 22, 27, { wall: 0xe9b84a, tympanum: ANT.red, base: ANT.blue }, 2.4, 8);
}

/** Petit temple rond à colonnes, sur trois marches ; fontaine ronde devant. */
export function roundTemple(kit: Kit, cols: ColumnInstance[], water: GeometryBatch, m: THREE.Matrix4): void {
  for (let i = 0; i < 3; i++) kit.put(m, GEO.cyl16, 0, 0.2 + i * 0.35, 0, 7.3 - i * 0.5, 0.4, 7.3 - i * 0.5, i % 2 ? ANT.shade : ANT.cream);
  kit.put(m, GEO.cyl16, 0, 4, 0, 3.6, 6, 3.6, 0x5aa79c);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    cols.push({ matrix: new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * 5.4, 1.1, Math.sin(a) * 5.4), new THREE.Quaternion(), new THREE.Vector3(0.42, 6.2, 0.42))), color: ANT.cream });
    kit.put(m, GEO.cyl8, Math.cos(a) * 5.4, 2.1, Math.sin(a) * 5.4, 0.46, 1.6, 0.46, ANT.red);
  }
  kit.put(m, GEO.cyl16, 0, 7.7, 0, 6.2, 0.8, 6.2, ANT.gold);
  kit.put(m, GEO.cone8, 0, 9.5, 0, 6.6, 2.9, 6.6, ROME.terracotta);
  kit.put(m, GEO.ico, 0, 11.2, 0, 0.6, 0.8, 0.6, ANT.gold);
  kit.basin(m, 0, -11, 2.4, ANT.gold, 10);
  waterDisc(water, m, 0, 0.55, -11, 2.2, ROME.turquoise, 10);
}

/** Palais à arcades et jardins suspendus, sur sa colline. */
export function palace(kit: Kit, cols: ColumnInstance[], m: THREE.Matrix4): void {
  kit.put(m, GEO.cyl16, 0, 1.2, 0, 24, 3, 18, ROME.grass);
  kit.block(m, 0, 2, -1, 34, 8, 17, 0xe9b84a);
  kit.block(m, 0, 2, -1, 34.3, 1.8, 17.3, ANT.red);
  kit.block(m, 0, 10, -1, 35, 0.8, 18, ANT.cream);
  for (const [w, d, ry] of [[34, 17, 0], [34, 17, Math.PI], [17, 34, Math.PI / 2], [17, 34, -Math.PI / 2]] as const) {
    const f = new THREE.Matrix4().multiplyMatrices(at(m, 0, 2, -1, ry), new THREE.Matrix4().makeTranslation(0, 0, d / 2 + 0.2));
    const n = Math.round(w / 5);
    for (let k = 0; k < n; k++) kit.archDecal(f, (k - (n - 1) / 2) * 4.9, 1.9, 3, 3.2, new THREE.Color(ANT.arch), 5);
  }
  for (const x of [-14, -9, 9, 14]) kit.put(m, GEO.cone8, x, 12.6, 5, 0.9, 3.8, 0.9, 0x2f5a30);
  temple(kit, cols, at(m, 0, 10.8, 5), 18, 13, 10, LOOKS[4], 0.8, 6);
}

/** Tracé du cirque, dans le repère posé contre le mur de piste (z vers l'extérieur). */
export const CIRCUS = { half: 56, mid: 9.2, r: 5, tiers: 17.6 } as const;

/** Cirque : clôture basse, arête centrale à obélisque et bornes dorées, gradins peints. Longueur `len` selon x. */
export function circus(kit: Kit, obelisk: (m: THREE.Matrix4) => void, m: THREE.Matrix4, len: number): void {
  const { half, mid } = CIRCUS;
  for (let x = -len / 2 + 2; x <= len / 2 - 2; x += 4) {
    kit.block(m, x, 0, 0.7, 0.18, 1, 0.18, ANT.wood);
    if (x + 4 <= len / 2 - 2) for (const y of [0.42, 0.82]) kit.block(m, x + 2, y, 0.7, 4, 0.12, 0.08, ANT.red);
  }
  kit.block(m, 0, 0, mid, half * 2 - 6, 1, 2, ANT.marble);
  kit.block(m, 0, 1, mid, half * 2 - 6, 0.2, 2.3, ANT.red);
  obelisk(at(m, 0, 1.2, mid));
  for (const x of [-38, -20, 20, 38]) kit.statue(m, x, 1.2, mid, 3.6, 0, false, Math.PI);
  // sept boules dorées pour compter les tours, bornes de virage
  for (let i = 0; i < 7; i++) kit.put(m, GEO.ico, 7 + i * 1.3, 3.5, mid, 0.5, 0.62, 0.5, ANT.gold);
  kit.block(m, 10.9, 1.2, mid, 9.4, 1.7, 0.5, ANT.blue);
  for (const s of [-1, 1]) for (const z of [-0.8, 0, 0.8]) kit.put(m, GEO.cone8, s * (half - 2.2), 1.9, mid + z, 0.42, 3.8, 0.42, ANT.gold);
  for (let k = 0; k < 3; k++) {
    kit.block(m, 0, 0, CIRCUS.tiers + 1.2 + k * 2.4, len, 1.3 + k * 1.25, 2.4, [0xe9cf98, 0xf1ddb0, 0xe9cf98][k]);
    kit.block(m, 0, 1.3 + k * 1.25, CIRCUS.tiers + 0.35 + k * 2.4, len, 0.16, 0.7, [ANT.red, ANT.blue, ANT.gold][k]);
  }
  kit.block(m, 0, 0, CIRCUS.tiers + 7.5, len, 7.6, 0.6, 0xe07a4a);
  kit.block(m, 0, 7.6, CIRCUS.tiers + 7.4, len, 0.4, 1, ANT.cream);
}
