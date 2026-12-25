/**
 * Caventou, ouest de la grande barre : le collège et ce qui l'entoure, vus de la piste et du raccourci. Repère de la rue
 * d'Arsonval (u vers le nord, lat < 0 vers l'ouest). Plan et volumes d'après le contour réel, aile est reculée et raccourcie
 * pour laisser passer l'allée du raccourci ; façades simplifiées, terrain de foot et maisons de fond sans détail.
 * Aplats au sol dans `t.paint` (décalage de profondeur) : pelouse, puis cours et allées, puis lignes.
 */
import * as THREE from 'three';
import { Face, PAL, UP } from './kit';
import { block, railing } from './school';
import { STREET, type Town } from './town';
import type { P2 } from './layout';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const A = STREET.arsonval;
const WHITE = 0xf1f1ed;
const ROOF = 0xe9ecec;
const TIN = 0xc9ced0;
const LOW = 0x7f868b;
const RED = 0xd2603f;
const YARD = 0x86888a;
const TARMAC = 0x6c6f73;
const TURF = 0x4f9a4b;
const GLASS = 0x46535e;
/** Hauteurs des trois couches d'aplats. */
const [LAWN_Y, PAD_Y, LINE_Y] = [-0.045, 0.005, 0.05];

export function buildCollege(t: Town): void {
  ground(t);
  t.mass.keep(() => {
    mainBar(t);
    lowWings(t);
    courtyard(t);
    homes(t);
  });
  pitch(t);
  greenery(t);
}

const area = (t: Town, u0: number, u1: number, l0: number, l1: number, y: number, c: number): void => t.flat([A.at(u0, l0), A.at(u1, l0), A.at(u1, l1), A.at(u0, l1)], y, c);

/** Pelouse sur tout le sud du quartier, jusque dans la brume ; cour, allée et chemins goudronnés. */
function ground(t: Town): void {
  const lawn = (q: ReadonlyArray<P2>): void => t.flat(q, LAWN_Y, PAL.grass);
  lawn([[-560, 72], [-158, 86], [-110, 101], [-110, 208], [-560, 208]]);
  lawn([[-560, 208], [2.5, 208], [2.5, 660], [-560, 660]]);
  lawn([[2.5, 193], [80, 193], A.at(146, -84), A.at(146, -53), A.at(-12, -53), [2.5, 579]]);
  lawn([A.at(-12, -53), A.at(-12, 480), [480, 660], [2.5, 660], [2.5, 579]]);
  lawn([A.at(-12, 29), A.at(126, 29), A.at(126, 480), A.at(-12, 480)]);
  area(t, 0, 37, -145, -86, PAD_Y, YARD);
  area(t, -12, 66, -66, -57, PAD_Y, TARMAC);
  area(t, 85, 92, -108, -76, PAD_Y, TARMAC);
  area(t, 60, 85, -108, -86, PAD_Y, TARMAC);
  area(t, -17, -13.5, -182, -57, PAD_Y, 0xa39c8c);
}

/** Façade d'un volume du collège : bandeaux de vitres sombres à montants blancs, un panneau de couleur de temps en temps. */
function bands(t: Town, a: P2, b: P2, toward: P2, floors: readonly number[], h: number, step: number): void {
  const f = Face.on(t.mass, a, b, toward);
  const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(1, Math.round((w - 1.4) / step));
  const p = (w - 1.4) / n;
  for (const y of floors) {
    f.rect(0.7, w - 0.7, y, y + h, 0.05, GLASS);
    for (let k = 1; k < n; k++) f.rect(0.7 + k * p - 0.1, 0.7 + k * p + 0.1, y, y + h, 0.08, WHITE);
    for (let k = 1; k < n; k += 3) f.rect(0.7 + k * p + 0.1, 0.7 + k * p + 0.9, y, y + h * 0.45, 0.08, [0xd9b23c, 0x4a86b8, 0xc85a48][(k + Math.round(y)) % 3]);
  }
}

/** Toit blanc à peine bombé, en débord, porté par les murs d'un bloc : quatre pans dans le sens de la largeur. */
function curvedRoof(t: Town, u0: number, u1: number, l0: number, l1: number, y: number, rise: number): void {
  const at = (k: number, l: number, dy = 0): THREE.Vector3 => {
    const [x, z] = A.at(u0 - 0.9 + ((u1 - u0 + 1.8) * k) / 4, l);
    return V(x, y + rise * Math.sin((Math.PI * (k + 0.8)) / 5.4) + dy, z);
  };
  for (let k = 0; k < 4; k++) t.mass.poly([at(k, l0 - 0.7), at(k + 1, l0 - 0.7), at(k + 1, l1 + 0.7), at(k, l1 + 0.7)], ROOF, UP);
  for (const [l, s] of [[l0 - 0.7, -1], [l1 + 0.7, 1]] as const) {
    const out = V(-A.d[1] * s, 0, A.d[0] * s);
    for (let k = 0; k < 4; k++) t.mass.poly([at(k, l, -0.9), at(k + 1, l, -0.9), at(k + 1, l), at(k, l)], WHITE, out);
  }
  for (const [k, s] of [[0, -1], [4, 1]] as const) t.mass.poly([at(k, l0 - 0.7, -0.45), at(k, l1 + 0.7, -0.45), at(k, l1 + 0.7), at(k, l0 - 0.7)], TIN, V(A.d[0] * s, 0, A.d[1] * s));
}

/** Barre blanche à deux étages, trois blocs décalés reliés par des escaliers vitrés ; gymnase blanc au bout. */
function mainBar(t: Town): void {
  for (const [u0, u1, l0, l1, h] of [[37, 58, -183, -156.5, 8.2], [42, 64, -151.6, -124, 8.9], [37, 60, -119, -86, 8.2]] as const) {
    block(t, u0, u1, l0, l1, 0, h + 0.3, WHITE, ROOF);
    curvedRoof(t, u0, u1, l0, l1, h, 1.1);
    for (const [u, to] of [[u0, -50], [u1, 200]] as const) bands(t, A.at(u, l0), A.at(u, l1), A.at(to, l0), [1.1, 5], 1.9, 3.2);
    for (const [l, to] of [[l0, -400], [l1, 100]] as const) bands(t, A.at(u0, l), A.at(u1, l), A.at(u0, to), [5], 1.9, 4.5);
  }
  for (const [l0, l1] of [[-156.5, -151.6], [-124, -119]] as const) block(t, 43, 56, l0, l1, 0, 7.2, 0x8fa3ae, TIN);
  // gymnase et son couloir
  block(t, 34.7, 47.6, -218, -189, 0, 7.6, WHITE, ROOF);
  curvedRoof(t, 34.7, 47.6, -218, -189, 7.4, 0.7);
  bands(t, A.at(34.7, -218), A.at(34.7, -189), A.at(-50, -200), [5.2], 1.3, 4.8);
  bands(t, A.at(47.6, -218), A.at(47.6, -189), A.at(200, -200), [5.2], 1.3, 4.8);
  block(t, 38, 46, -189, -183, 0, 3.8, TIN, LOW);
}

/** Aile basse grise à l'est, galerie couverte, blocs à toit rouge orangé et à toit sombre au sud. */
function lowWings(t: Town): void {
  block(t, 38, 84, -80, -66, 0, 4.3, 0xdcdad3, LOW);
  block(t, 38, 84, -86, -80, 0, 3.6, 0xc9cbc9, TIN);
  bands(t, A.at(38, -66), A.at(84, -66), A.at(50, 0), [1.2], 1.7, 3.8);
  bands(t, A.at(84, -86), A.at(84, -66), A.at(200, -70), [1.2], 1.7, 3.6);
  for (const u of [44, 53, 62, 71]) block(t, u, u + 2.4, -76, -73.6, 4.3, 5, TIN, ROOF);
  block(t, 60, 76, -112, -97, 0, 3.4, 0xb9bcbc, LOW);
  // galerie vers le sud
  roofOn(t, 9, 38, -86, -78, 3.7, TIN, 4);
  block(t, 25, 37, -78, -67, 0, 3.8, 0xe3ddd0, RED);
  block(t, -3, 10, -106, -90, 0, 3.7, 0xe8e4da, RED);
  block(t, -10.5, 25, -90, -67, 0, 4.4, WHITE, 0x565c62);
  bands(t, A.at(-10.5, -67), A.at(25, -67), A.at(0, 0), [1.2], 1.9, 3.5);
  bands(t, A.at(-10.5, -90), A.at(-10.5, -67), A.at(-60, -70), [1.2], 1.9, 3.5);
  bands(t, A.at(-3, -106), A.at(-3, -90), A.at(-60, -100), [0.9], 2.1, 3);
  bands(t, A.at(10, -106), A.at(10, -90), A.at(60, -100), [0.9], 2.1, 3);
  block(t, 0, 7, -101, -95, 3.7, 4.4, WHITE, ROOF);
}

/** Toit sur poteaux, vu de dessus et de dessous. */
function roofOn(t: Town, u0: number, u1: number, l0: number, l1: number, y: number, c: number, posts: number): void {
  const f = Face.on(t.mass, A.at(u0, l1), A.at(u1, l1), A.at(u0, 100));
  f.block(0, u1 - u0, y, y + 0.35, l0 - l1, 0, c, 'none', true);
  for (let k = 0; k < posts; k++) for (const w of [-0.5, l0 - l1 + 0.5]) f.bar(0.5 + (k * (u1 - u0 - 1)) / (posts - 1), y, 0xb5483a, 0, w);
}

/** Cour : préau rouge orangé, petit bâtiment rouge, bancs autour des arbres, grille côté terrain. */
function courtyard(t: Town): void {
  roofOn(t, -6, 33, -154, -145, 3.5, RED, 6);
  block(t, -6, 33, -154, -153.7, 0, 3.4, 0xd8d3c6, RED);
  block(t, -3, 12, -177, -168, 0, 3.6, 0xb8513a, RED);
  for (const [u, l] of [[14, -128], [20, -122], [13, -118]] as const) t.box(A.at(u, l)[0], 0.25, A.at(u, l)[1], 1.8, 0.5, 1.8, A.yaw, 0xb9b2a5);
}

/** Terrain de foot vert à lignes blanches, long côté parallèle à la cour ; deux buts, main courante. */
function pitch(t: Town): void {
  const [u0, u1, l0, l1] = [-103, -32, -166, -56];
  area(t, u0 - 3, u1 + 3, l0 - 4, l1 + 4, PAD_Y, TURF);
  for (let k = 0; k < 5; k++) area(t, u0, u1, l0 + k * 22, l0 + k * 22 + 11, PAD_Y + 0.02, 0x58a552);
  const line = (a: number, b: number, c: number, d: number): void => t.mark(A, a, b, c, d, PAL.paint, LINE_Y);
  const box = (a: number, b: number, c: number, d: number, w = 0.22): void => {
    line(a, b, c, c + w);
    line(a, b, d - w, d);
    line(a, a + w, c, d);
    line(b - w, b, c, d);
  };
  const mid = (u0 + u1) / 2;
  const half = (l0 + l1) / 2;
  box(u0, u1, l0, l1);
  line(u0, u1, half - 0.11, half + 0.11);
  for (const [d, w] of [[16.5, 40], [5.5, 18]] as const) {
    box(mid - w / 2, mid + w / 2, l0, l0 + d);
    box(mid - w / 2, mid + w / 2, l1 - d, l1);
  }
  const ring = (k: number, r: number): P2 => A.at(mid + r * Math.cos((k * Math.PI) / 12), half + r * Math.sin((k * Math.PI) / 12));
  for (let k = 0; k < 24; k++) t.flat([ring(k, 9), ring(k + 1, 9), ring(k + 1, 9.25), ring(k, 9.25)], LINE_Y, PAL.paint, t.paint, false);
  t.mass.keep(() => {
    for (const [l, s] of [[l0, -1], [l1, 1]] as const) {
      const f = Face.on(t.mass, A.at(mid - 3.7, l), A.at(mid + 3.7, l), A.at(mid, half));
      for (const u of [0, 7.28]) f.block(u, u + 0.12, 0, 2.44, -0.12, 0, WHITE, 'none', true);
      f.block(0, 7.4, 2.32, 2.44, -0.12, 0, WHITE, 'none', true);
      t.mass.poly([f.p(0, 2.4, -0.1), f.p(7.4, 2.4, -0.1), f.p(7.4, 0, -1.9), f.p(0, 0, -1.9)], 0xc9d6cf, V(-A.d[1] * -s, 0.5, A.d[0] * -s));
      t.mass.poly([f.p(0, 2.4, -0.13), f.p(7.4, 2.4, -0.13), f.p(7.4, 0, -1.93), f.p(0, 0, -1.93)], 0xb4c2ba, V(-A.d[1] * s, -0.5, A.d[0] * s));
    }
    // main courante blanche
    for (const [a, b] of [[A.at(u1 + 3, l0 - 4), A.at(u1 + 3, l1 + 4)], [A.at(u0 - 3, l1 + 4), A.at(u1 + 3, l1 + 4)]] as const) {
      const f = Face.on(t.mass, a, b, A.at(mid, half));
      f.block(0, Math.hypot(b[0] - a[0], b[1] - a[1]), 0.95, 1.05, -0.05, 0.05, WHITE, 'none', true);
      f.rect(0, Math.hypot(b[0] - a[0], b[1] - a[1]), 0, 0.95, 0, 0x9db39a);
    }
  });
}

/** Haies, arbres serrés au nord du collège, bosquets de la cour et lisière au fond du terrain. */
function greenery(t: Town): void {
  const m = t.mass;
  const hedge = (a: P2, b: P2, h: number): void => {
    const f = Face.on(m, a, b, A.at(0, 0));
    f.block(0, Math.hypot(b[0] - a[0], b[1] - a[1]), 0, h, -1.3, 0, 0x4f7a34, 'rough', true);
  };
  hedge(A.at(-13, -57), A.at(-13, -182), 1.4);
  hedge(A.at(-24, -57), A.at(-24, -172), 1.1);
  hedge(A.at(-12, -186), A.at(66, -186), 1.6);
  railing(Face.on(m, A.at(66, -66.5), A.at(85, -65.5), A.at(70, 0)), 19, 1.5, 0xb9bdc0);
  const tree = (u: number, l: number, s: number): void => {
    const [x, z] = A.at(u, l);
    if (t.free(x, z, 6.2 + 2.3 * s, 4.7 + 2.3 * s)) t.trees.push({ x, z, yaw: u + l, s });
  };
  for (const [u, l, s] of [
    [93, -92, 1.5], [96, -106, 1.7], [84, -119, 1.6], [97, -121, 1.9], [76, -128, 1.7], [89, -134, 1.9], [73, -143, 1.6], [84, -149, 1.8], [70, -160, 1.7], [82, -168, 1.9], [66, -176, 1.6],
    [14, -127, 1], [20, -121, 1.1], [2, -119, 1.6], [-4, -127, 1.3], [-6, -160, 1.5], [18, -166, 1.3], [-8, -186, 1.9], [4, -196, 1.7],
    [-19, -62, 1.7], [-20, -84, 1.4], [-20, -140, 1.5], [-19, -165, 1.8],
    // devant le collège, de part et d'autre du raccourci ; derrière les petites maisons
    [88, -74, 1.3], [95, -80, 1.4], [116, -96, 1.5], [118, -108, 1.7], [99, -128, 1.8], [108, -130, 1.9], [92, -158, 1.9], [102, -146, 1.8], [104, -165, 2], [78, -183, 1.8], [96, -178, 1.9],
  ] as const) tree(u, l, s);
  // masses de feuillage sans tronc : lisière lointaine, buissons de la cour
  m.keep(() => {
    const puff = (u: number, l: number, r: number, h: number, c: number): void => t.bush(A.at(u, l)[0], h * 0.55, A.at(u, l)[1], r, h, r, c, 0);
    for (let k = 0; k < 13; k++) puff(-116 - 4 * (k % 3), -186 + k * 13.5, 6.5 + (k % 2), 5 + ((k * 7) % 4), k % 3 ? 0x4a7034 : 0x5a8040);
    for (let k = 0; k < 9; k++) puff(-92 + k * 17, -192 - 5 * (k % 2), 6, 5 + ((k * 5) % 3), k % 2 ? 0x537a3a : 0x456a32);
    for (let k = 0; k < 7; k++) puff(104 - k * 6, -146 - k * 9 + 5 * (k % 2), 6.5, 6 + (k % 3), k % 2 ? 0x456a32 : 0x537a3a);
    for (let k = 0; k < 6; k++) puff(-8, -112 - k * 7, 2.2, 1.3, k % 2 ? 0x5d8a38 : 0x7c9a3c);
  });
}

/** Petites maisons blanches décalées au nord-est ; plus loin, maisons basses et salle verte, simples volumes. */
function homes(t: Town): void {
  for (let k = 0; k < 5; k++) {
    const [u, l] = [101 + (k % 2) * 2.4, -121 + k * 6];
    block(t, u, u + 9.5, l, l + 6, 0, 5.6, k % 2 ? 0xe9e6de : WHITE, 0xa3a7a9);
    for (const [v, to] of [[u, 0], [u + 9.5, 200]] as const) {
      const f = Face.on(t.mass, A.at(v, l), A.at(v, l + 6), A.at(to, l));
      for (const [a, b, y, h] of [[0.7, 1.8, 0.1, 2.2], [2.8, 5.2, 0.9, 1.4], [0.9, 2.1, 3.4, 1.3], [3.3, 4.8, 3.4, 1.3]] as const) f.rect(a, b, y, y + h, 0.04, y < 0.5 ? 0x4c6a7c : GLASS);
    }
  }
  {
    const f = Face.on(t.mass, A.at(101, -91), A.at(112.9, -91), A.at(101, 0));
    for (const y of [0.9, 3.4]) for (const u of [1.5, 5, 8.6]) f.rect(u, u + 2, y, y + 1.4, 0.04, GLASS);
  }
  // salle au toit vert d'eau, à l'ouest du terrain
  block(t, -108, -72, -222, -198, 0, 8, 0xd6d8d4, 0x7cc3b4);
  // maisons de fond : dans le maillage des aplats, un seul pour tout le circuit, sans ombre portée
  const far = t.paint;
  const gable = (u: number, l: number, w: number, d: number, c: number, roof: number): void => {
    const q = (a: number, b: number, y: number): THREE.Vector3 => V(A.at(u + a, l + b)[0], y, A.at(u + a, l + b)[1]);
    for (const s of [0, 1]) far.poly([q(s * d, 0, 4.6), q(s * d, w, 4.6), q(d / 2, w, 7.6), q(d / 2, 0, 7.6)], roof, V(A.d[0] * (s ? 1 : -1), 1, A.d[1] * (s ? 1 : -1)));
    for (const s of [0, 1]) far.poly([q(0, s * w, 0), q(d, s * w, 0), q(d, s * w, 4.6), q(d / 2, s * w, 7.6), q(0, s * w, 4.6)], c, V(-A.d[1] * (s ? 1 : -1), 0, A.d[0] * (s ? 1 : -1)));
    far.poly([q(d, 0, 0), q(d, w, 0), q(d, w, 4.6), q(d, 0, 4.6)], c, V(A.d[0], 0, A.d[1]));
    const f = Face.on(far, A.at(u + d, l), A.at(u + d, l + w), A.at(200, l));
    for (const x of [0.15, 0.6]) f.rect(w * x, w * (x + 0.22), 1, 3.4, 0.04, GLASS);
  };
  for (let k = 0; k < 14; k++) gable(-142 - (k % 3) * 3, -190 + k * 17, 11, 9, k % 3 ? 0xa8624c : 0xe4dccb, k % 2 ? 0x8d4a35 : 0x5a5f66);
  for (let k = 0; k < 4; k++) gable(-50 + k * 22, -252 - (k % 2) * 4, 12, 13, k % 2 ? WHITE : 0xdad8d1, 0x74797d);
  // au sud de la barre et de l'école
  for (let k = 0; k < 9; k++) gable(-70 - (k % 2) * 5, -24 + k * 19, 12, 9, k % 3 ? 0xb06a52 : 0xe0d6c2, k % 2 ? 0x5a5f66 : 0x8d4a35);
}
