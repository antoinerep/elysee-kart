/**
 * Stadtpark : planétarium (ancien château d'eau), son parvis, ses fontaines et le bassin.
 * Repère : `s` le long du grand axe (la façade regarde vers +s), `l` à gauche, y au-dessus du parvis.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';
import { UP, type Skin } from '../caventou/kit';
import { AL, AX, BASIN, park, STEPS, TERRACE, TOWER, type P2 } from './layout';
import { V, type Site } from './site';

/** Brique brun-violet sombre. */
const BRICK = 0x68433f;
const DARK_BRICK = 0x4a302f;
const PIER = 0x755049;
const STONE = 0x9d9a90;
const PALE = 0xc6c4b8;
const HOLE = 0x2c2523;
const GOLD = '#f0cf62';

/** Corps de la tour : demi-largeur et demi-profondeur, côtés presque droits. */
const TOP = 41;
const half = (y: number): number => 15.2 - (0.8 * y) / TOP;
const deep = (y: number): number => 13.4 - (0.5 * y) / TOP;
/** Demi-largeur du pan central de la façade, en retrait entre deux pylônes ; plan de ce pan. */
const PANEL = 8.2;
const panel = (y: number): number => deep(y) - 0.9;

type Q = readonly [s: number, y: number, l: number];

export function buildPlanetarium(t: Site): THREE.Mesh | null {
  const m = t.mass;
  const w = ([s, y, l]: Q): THREE.Vector3 => {
    const [x, z] = park(s, l);
    return V(x, TERRACE + y, z);
  };
  const dir = (s: number, l: number, y = 0): THREE.Vector3 => V(AX[0] * s + AL[0] * l, y, AX[1] * s + AL[1] * l);
  const quad = (pts: readonly Q[], color: number, n: THREE.Vector3, skin: Skin = 'none'): void => m.poly(pts.map(w), color, n, skin);
  /** Pavé aligné sur l'axe. */
  const block = (s0: number, s1: number, y0: number, y1: number, l0: number, l1: number, color: number, skin: Skin = 'none', top = color): void => {
    quad([[s1, y0, l0], [s1, y0, l1], [s1, y1, l1], [s1, y1, l0]], color, dir(1, 0), skin);
    quad([[s0, y0, l0], [s0, y0, l1], [s0, y1, l1], [s0, y1, l0]], color, dir(-1, 0), skin);
    quad([[s0, y0, l0], [s1, y0, l0], [s1, y1, l0], [s0, y1, l0]], color, dir(0, -1), skin);
    quad([[s0, y0, l1], [s1, y0, l1], [s1, y1, l1], [s0, y1, l1]], color, dir(0, 1), skin);
    quad([[s0, y1, l0], [s1, y1, l0], [s1, y1, l1], [s0, y1, l1]], top, UP);
    if (y0 > 3) quad([[s0, y0, l0], [s1, y0, l0], [s1, y0, l1], [s0, y0, l1]], color, V(0, -1, 0));
  };
  const BASE = 3.6;
  const F = dir(1, 0);

  // --- socle de pierre
  block(-14, 14, -0.4, BASE, -15.6, 15.6, STONE, 'rubble', PALE);

  // --- faces latérales et arrière, percées de fentes et de petites baies
  for (const e of [-1, 1] as const) {
    quad([[-deep(BASE), BASE, e * half(BASE)], [deep(BASE), BASE, e * half(BASE)], [deep(TOP), TOP, e * half(TOP)], [-deep(TOP), TOP, e * half(TOP)]], BRICK, dir(0, e), 'brick');
    for (const s of [-7.5, -3.8, 0, 3.8, 7.5]) {
      quad([[s - 0.55, 12, e * (half(12) + 0.06)], [s + 0.55, 12, e * (half(12) + 0.06)], [s + 0.55, 30, e * (half(30) + 0.06)], [s - 0.55, 30, e * (half(30) + 0.06)]], DARK_BRICK, dir(0, e), 'brick');
      for (const y of [14, 20, 26, 34]) quad([[s - 0.4, y, e * (half(y) + 0.12)], [s + 0.4, y, e * (half(y) + 0.12)], [s + 0.4, y + 2, e * (half(y + 2) + 0.12)], [s - 0.4, y + 2, e * (half(y + 2) + 0.12)]], HOLE, dir(0, e));
    }
  }
  quad([[-deep(BASE), BASE, -half(BASE)], [-deep(BASE), BASE, half(BASE)], [-deep(TOP), TOP, half(TOP)], [-deep(TOP), TOP, -half(TOP)]], BRICK, dir(-1, 0), 'brick');
  // dos de la tour : cinq hautes baies entre pilastres
  for (const l of [-8, -4, 0, 4, 8]) {
    const at = (y: number, o: number): number => -deep(y) - o;
    quad([[at(9, 0.08), 9, l - 0.8], [at(9, 0.08), 9, l + 0.8], [at(24, 0.08), 24, l + 0.8], [at(24, 0.08), 24, l - 0.8]], HOLE, dir(-1, 0));
    for (const e of [-1, 1]) quad([[at(8, 0.1), 8, l + e * 1.1 - 0.14], [at(8, 0.1), 8, l + e * 1.1 + 0.14], [at(25, 0.1), 25, l + e * 1.1 + 0.14], [at(25, 0.1), 25, l + e * 1.1 - 0.14]], PALE, dir(-1, 0));
    quad([[at(30, 0.08), 30, l - 0.4], [at(30, 0.08), 30, l + 0.4], [at(33, 0.08), 33, l + 0.4], [at(33, 0.08), 33, l - 0.4]], HOLE, dir(-1, 0));
  }

  // cloison cachée : sans elle, l'ombre portée dessine la niche au dos de la tour
  for (const e of [-1, 1]) quad([[-deep(TOP) + 0.7, BASE, -half(TOP) + 0.3], [-deep(TOP) + 0.7, BASE, half(TOP) - 0.3], [-deep(TOP) + 0.7, TOP - 0.1, half(TOP) - 0.3], [-deep(TOP) + 0.7, TOP - 0.1, -half(TOP) + 0.3]], DARK_BRICK, dir(e, 0));

  // --- façade : deux pylônes, et entre eux un pan en retrait percé d'une niche peu profonde
  const f = (y: number, l: number, o = 0): Q => [panel(y) + o, y, l];
  const front = (y: number, l: number, o = 0): Q => [deep(y) + o, y, l];
  for (const e of [-1, 1] as const) {
    quad([front(BASE, e * PANEL), front(BASE, e * half(BASE)), front(TOP, e * half(TOP)), front(TOP, e * PANEL)], BRICK, F, 'brick');
    quad([front(BASE, e * PANEL), f(BASE, e * PANEL, -1.6), f(TOP, e * PANEL, -1.6), front(TOP, e * PANEL)], e > 0 ? 0x5a3937 : 0x422b2a, dir(0, -e), 'brick');
    // rainure en haut des pylônes, bandeau clair au sommet
    quad([front(35.2, e * 11.5 - 0.16, 0.06), front(35.2, e * 11.5 + 0.16, 0.06), front(40.4, e * 11.5 + 0.16, 0.06), front(40.4, e * 11.5 - 0.16, 0.06)], HOLE, F);
    block(deep(TOP) - 0.6, deep(TOP) + 0.25, TOP - 0.1, TOP + 0.45, e > 0 ? PANEL : -half(TOP) - 0.2, e > 0 ? half(TOP) + 0.2 : -PANEL, PALE);
    block(-deep(TOP) - 0.2, deep(TOP) - 0.6, TOP - 0.1, TOP + 0.45, e > 0 ? half(TOP) - 0.6 : -half(TOP) - 0.2, e > 0 ? half(TOP) + 0.2 : -half(TOP) + 0.6, PALE);
  }
  block(-deep(TOP) - 0.2, -deep(TOP) + 0.6, TOP - 0.1, TOP + 0.45, -half(TOP), half(TOP), PALE);
  quad([f(TOP - 0.7, -PANEL, 0.1), f(TOP - 0.7, PANEL, 0.1), f(TOP - 0.2, PANEL, 0.1), f(TOP - 0.2, -PANEL, 0.1)], PALE, F);
  // arc plein cintre
  const R = 6.3;
  const Y = 27.2;
  const N = 14;
  const back = 1.5;
  const arc = (i: number): readonly [number, number] => [R * Math.cos((Math.PI * i) / N), Y + R * Math.sin((Math.PI * i) / N)];
  for (const e of [-1, 1] as const) quad([f(BASE, e * 6.6), f(BASE, e * PANEL), f(TOP, e * PANEL), f(TOP, e * 6.6)], BRICK, F, 'brick');
  for (const e of [-1, 1] as const) quad([f(26, e * R), f(26, e * 6.6), f(TOP, e * 6.6), f(TOP, e * R)], BRICK, F, 'brick');
  for (let i = 0; i < N; i++) {
    const [l0, y0] = arc(i);
    const [l1, y1] = arc(i + 1);
    quad([f(y0, l0), f(y1, l1), f(TOP, l1), f(TOP, l0)], BRICK, F, 'brick');
    const k = 1.075;
    quad([f(y0, l0, 0.08), f(y1, l1, 0.08), f(Y + (y1 - Y) * k, l1 * k, 0.08), f(Y + (y0 - Y) * k, l0 * k, 0.08)], i % 2 ? 0x82584f : 0x775049, F);
    m.poly([w(f(y0, l0)), w(f(y1, l1)), w(f(y1, l1, -back)), w(f(y0, l0, -back))], i * 2 < N ? 0x4f3331 : 0x3a2625, dir(0, -(l0 + l1)).add(V(0, Y - (y0 + y1) / 2, 0)));
  }
  for (const e of [-1, 1] as const) quad([f(26, e * R), f(Y, e * R), f(Y, e * R, -back), f(26, e * R, -back)], 0x4a302e, dir(0, -e));
  quad([f(26, -R, -back), f(26, R, -back), f(Y, R, -back), f(Y, -R, -back)], 0x5f3f3c, F, 'brick');
  m.poly(Array.from({ length: N + 1 }, (_, i) => w(f(arc(i)[1], arc(i)[0], -back))), 0x5f3f3c, F, 'brick');
  // blason simplifié : château à trois tours, en relief de terre cuite
  {
    const at = (l0: number, l1: number, y0: number, y1: number, o: number, c: number): void => quad([f(y0, l0, o - back), f(y0, l1, o - back), f(y1, l1, o - back), f(y1, l0, o - back)], c, F);
    at(-1.6, 1.6, 28.2, 32.2, 0.1, 0x3d2624);
    at(-1.4, 1.4, 28.4, 32, 0.16, 0x7a483f);
    at(-1.1, 1.1, 28.9, 30, 0.24, 0xa06f60);
    for (const [l, h] of [[-0.8, 31], [0, 31.6], [0.8, 31]] as const) at(l - 0.27, l + 0.27, 29.9, h, 0.24, 0xa06f60);
    at(-0.26, 0.26, 28.9, 29.6, 0.3, 0x3d2624);
  }
  // cinq hautes baies cintrées entre des piliers fins montant du socle ; bandeau clair et reliefs en bas
  const deepBack = 1.9;
  quad([f(BASE, -6.6, -deepBack), f(BASE, 6.6, -deepBack), f(24, 6.6, -deepBack), f(24, -6.6, -deepBack)], 0x553734, F, 'brick');
  for (const e of [-1, 1]) quad([f(BASE, e * 6.6), f(24, e * 6.6), f(24, e * 6.6, -deepBack), f(BASE, e * 6.6, -deepBack)], e > 0 ? 0x5a3937 : 0x422b2a, dir(0, -e));
  for (let k = -2; k <= 2; k++) {
    const l = k * 2.64;
    const o = 0.1 - deepBack;
    quad([f(11.6, l - 0.82, o), f(11.6, l + 0.82, o), f(20.2, l + 0.82, o), ...[1, 2, 3, 4].map((i) => f(20.2 + 0.82 * Math.sin((i * Math.PI) / 5), l + 0.82 * Math.cos((i * Math.PI) / 5), o)), f(20.2, l - 0.82, o)], 0x1f1b1e, F);
    quad([f(10.6, l - 0.9, o), f(10.6, l + 0.9, o), f(11.4, l + 0.9, o), f(11.4, l - 0.9, o)], PALE, F);
    quad([f(4.4, l - 0.72, o), f(4.4, l + 0.72, o), f(9.6, l + 0.72, o), f(9.6, l - 0.72, o)], 0x3a2826, F);
    quad([f(5.6, l - 0.42, o + 0.06), f(5.6, l + 0.42, o + 0.06), f(6.5, l + 0.42, o + 0.06), f(6.5, l - 0.42, o + 0.06)], 0xa9a396, F);
  }
  // (en retrait du pan : la fête accroche une horloge devant eux)
  for (const l of [-3.96, -1.32, 1.32, 3.96]) {
    const p = (y: number, o: number, q: number): Q => [panel(BASE) + o, y, l + q];
    quad([p(BASE, -0.15, -0.42), p(BASE, -0.15, 0.42), p(23, -0.15, 0.42), p(23, -0.15, -0.42)], PIER, F, 'brick');
    for (const e of [-1, 1] as const) quad([p(BASE, -deepBack, e * 0.42), p(BASE, -0.15, e * 0.42), p(23, -0.15, e * 0.42), p(23, -deepBack, e * 0.42)], e > 0 ? 0x5d3f3a : 0x4a3230, dir(0, e));
  }
  // bandeau bombé qui porte l'inscription
  const B = 10;
  const bow = (i: number): readonly [number, number] => {
    const l = -PANEL + (2 * PANEL * i) / B;
    return [panel(24) + 0.2 + 1 * Math.cos((l / PANEL) * (Math.PI / 2)), l];
  };
  for (let i = 0; i < B; i++) {
    const [s0, l0] = bow(i);
    const [s1, l1] = bow(i + 1);
    const n = dir(1, (l0 + l1) / 12);
    quad([[s0, 22.7, l0], [s1, 22.7, l1], [s1, 26, l1], [s0, 26, l0]], 0x5c3b38, n);
    quad([[s0 + 0.12, 26, l0], [s1 + 0.12, 26, l1], [s1 + 0.12, 26.5, l1], [s0 + 0.12, 26.5, l0]], PALE, n);
    quad([[s0 + 0.12, 26.5, l0], [s1 + 0.12, 26.5, l1], [10, 26.5, l1], [10, 26.5, l0]], PALE, UP);
    quad([[s0, 22.7, l0], [s1, 22.7, l1], [10, 22.7, l1], [10, 22.7, l0]], DARK_BRICK, V(0, -1, 0));
  }
  quad([[-deep(TOP), TOP, -half(TOP)], [deep(TOP), TOP, -half(TOP)], [deep(TOP), TOP, half(TOP)], [-deep(TOP), TOP, half(TOP)]], 0x6b655d, UP);

  // --- large couronne en gradins : deux rangs de baies, deux bandeaux clairs, toit très aplati
  const K = 28;
  const ring = (r0: number, y0: number, r1: number, y1: number, color: number, skin: Skin = 'none', lift = 0): void => {
    for (let i = 0; i < K; i++) {
      const a = (i * 2 * Math.PI) / K;
      const b = ((i + 1) * 2 * Math.PI) / K;
      const n = dir(Math.cos((a + b) / 2), Math.sin((a + b) / 2), lift);
      quad([[r0 * Math.cos(a), y0, r0 * Math.sin(a)], [r0 * Math.cos(b), y0, r0 * Math.sin(b)], [r1 * Math.cos(b), y1, r1 * Math.sin(b)], [r1 * Math.cos(a), y1, r1 * Math.sin(a)]], color, n, skin);
    }
  };
  ring(11.9, TOP, 11.9, 42.1, DARK_BRICK, 'brick');
  ring(11.9, 42.1, 11.6, 42.1, PALE, 'none', 9);
  ring(11.6, 42.1, 11.6, 46.6, BRICK, 'brick');
  ring(11.9, 46.6, 11.9, 47.2, PALE);
  ring(11.9, 47.2, 11.3, 47.2, PALE, 'none', 9);
  ring(11.3, 47.2, 11.3, 49.6, BRICK, 'brick');
  ring(12, 49.6, 12, 50.4, 0xd4d1c5);
  ring(12, 49.6, 11.3, 49.6, 0x4a3a36, 'none', -9);
  ring(12, 50.4, 11.3, 50.6, 0xd4d1c5, 'none', 9);
  for (let i = 0; i < K; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / K;
    const [c, n] = [Math.cos(a), Math.sin(a)];
    const at = (o: number, r: number, y: number): Q => [r * c - n * o, y, r * n + c * o];
    quad([at(-0.42, 11.64, 43), at(0.42, 11.64, 43), at(0.42, 11.64, 45.9), at(-0.42, 11.64, 45.9)], 0x241f22, dir(c, n));
    quad([at(-0.3, 11.34, 48), at(0.3, 11.34, 48), at(0.3, 11.34, 48.8), at(-0.3, 11.34, 48.8)], 0x241f22, dir(c, n));
  }
  const dome: [number, number][] = [[11.3, 50.6], [9.6, 52.2], [6.4, 53.6], [3, 54.4], [0.01, 54.6]];
  for (let i = 0; i + 1 < dome.length; i++) ring(dome[i][0], dome[i][1], dome[i + 1][0], dome[i + 1][1], i % 2 ? 0x77837a : 0x707c73, 'none', 1 + i);
  // petite rambarde et mât au sommet
  for (let i = 0; i < 8; i++) {
    const [a, b] = [i, i + 1].map((k) => (k * Math.PI) / 4);
    const p = (g: number, y: number): THREE.Vector3 => w([1.7 * Math.cos(g), y, 1.7 * Math.sin(g)]);
    m.tube(p(a, 55.3), p(b, 55.3), 0.06, 0x4a4f4c, 3);
    m.tube(p(a, 54.4), p(a, 55.3), 0.06, 0x4a4f4c, 3);
  }
  m.tube(w([0, 54.5, 0]), w([0, 57, 0]), 0.09, 0x4a4f4c, 4);

  // --- ailes basses et larges : pavillon à niche cintrée contre la tour, porche à colonnes au bout, corniche claire
  for (const e of [-1, 1] as const) {
    const span = (a: number, b: number): [number, number] => (e > 0 ? [a, b] : [-b, -a]);
    const [p0, p1] = span(PANEL, 15.8);
    const [l0, l1] = span(15.8, 20.5);
    block(-6, 15.4, -0.4, BASE, ...span(PANEL, 20.9), STONE, 'rubble', PALE);
    block(-5.6, 12.6, BASE, 11, l0, l1, BRICK, 'brick', 0x7b766c);
    block(deep(BASE) - 0.4, 14.6, BASE, 11, p0, p1, BRICK, 'brick');
    block(-6, 15.4, 11, 11.9, ...span(PANEL - 0.3, 21), PALE);
    // porche : fond sombre, deux piliers et un muret
    quad([[12.66, BASE, l0], [12.66, BASE, l1], [12.66, 11, l1], [12.66, 11, l0]], 0x2a2022, F);
    for (const l of [16.4, 19.9]) block(13.6, 14.6, BASE, 11, ...span(l - 0.55, l + 0.55), PIER, 'brick');
    block(14, 14.5, BASE, BASE + 1.1, ...span(16.9, 19.4), DARK_BRICK, 'none', PALE);
    const arch = (p: (o: number, y: number, k: number) => Q, n: THREE.Vector3, r: number): void => {
      const pts = (g: number, k: number): Q[] => [p(-g, BASE + 0.6, k), p(g, BASE + 0.6, k), ...Array.from({ length: 7 }, (_, i) => p(g * Math.cos((i * Math.PI) / 6), 7.4 + g * Math.sin((i * Math.PI) / 6), k))];
      quad(pts(r + 0.35, 0.06), 0x82584f, n);
      quad(pts(r, 0.1), DARK_BRICK, n, 'brick');
    };
    arch((o, y, k) => [14.6 + k, y, e * 12 + o], F, 1.6);
    for (const s of [-2.6, 2.9, 8.4]) arch((o, y, k) => [s + o, y, e * (20.5 + k)], dir(0, e), 1.6);
  }

  terrace(t, block, quad, dir);
  basin(t);
  return inscription();
}

type Block = (s0: number, s1: number, y0: number, y1: number, l0: number, l1: number, color: number, skin?: Skin, top?: number) => void;

/** Parvis de pierre, fontaines en gradins vers le bassin, escalier clair du côté sud. */
function terrace(t: Site, block: Block, quad: (pts: readonly Q[], color: number, n: THREE.Vector3, skin?: Skin) => void, dir: (s: number, l: number) => THREE.Vector3): void {
  const T = TERRACE;
  // sol du parvis, bordé d'un mur de soutènement
  const edge: P2[] = [[-30, -25], [-30, 25], [-22, 29], [11, 29], [17, 25], [22, 19], [22, -14], [12, -26], [-10, -29], [-22, -29]].map(([s, l]) => park(s, l));
  t.prism(edge, -0.1, T - 0.02, STONE, 'rubble', 0xb3aa98, 'rough');
  // gradins : trois vasques de plus en plus basses
  for (const [s0, s1, y, w] of [[15, 24, -0.2, 9.5], [24, 30, -0.9, 8.2], [30, 36, -1.6, 7]] as const) {
    block(s0, s1, -T, y, -w, w, STONE, 'rubble', PALE);
    block(s0 + 0.5, s1 - 0.6, y - 0.1, y + 0.03, -w + 0.7, w - 0.7, 0x4b5a58);
    for (let l = -w + 1.4; l < w - 1; l += 1.5) quad([[s1 + 0.05, y, l], [s1 + 0.05, y, l + 0.4], [s1 + 0.05, y - 0.7, l + 0.4], [s1 + 0.05, y - 0.7, l]], 0xb9cdd0, dir(1, 0));
  }
  // larges gradins de pierre au pied de la façade
  for (const [s1, y, w] of [[15, 2.4, 8], [15.9, 1.3, 9.2]] as const) block(13.4, s1, -0.2, y, -w, w, STONE, 'rubble', PALE);
  // dés de pierre au bord du bassin
  for (const l of [-8.6, 8.6]) for (const s of [26, 34]) block(s, s + 1.4, -T, -T + 1.3, l - 0.7, l + 0.7, PALE);
  // rangée de buis au pied des ailes
  for (const e of [-1, 1]) for (let s = -4; s < 14; s += 2.3) {
    const [x, z] = park(s, e * 22.6);
    if (t.free(x, z, 9.5)) t.bush(x, T + 0.6, z, 1.2, 1, 1.2, 0x5d7a3a, 0);
  }
  // escalier clair, au bord sud du parvis
  const n = 8;
  for (let k = 0; k < n; k++) block(14.4 + k * 0.75, 15.2 + k * 0.75, -T, -((k + 1) * T) / (n + 1), -21.5, -15.5, 0xd2c5a4);
  for (const l of [-22.3, -15.1]) block(13.5, 20.6, -T, 0.5, l - 0.35, l + 0.35, STONE, 'rubble', PALE);
}

/** Long bassin d'eau sombre à margelle de pierre, jonquilles, marches de la piste. */
function basin(t: Site): void {
  const m = t.mass;
  const { from, to, half: h } = BASIN;
  const quadAt = (s0: number, s1: number, l0: number, l1: number, y: number, c: number, skin: Skin = 'none'): void => t.flat([park(s0, l0), park(s1, l0), park(s1, l1), park(s0, l1)], y, c, m, skin);
  // bout opposé à la tour : grande courbe
  const bend = to - 13;
  const edge = (o: number): P2[] => {
    const n = 14;
    return [[from - o, -h - o] as const, ...Array.from({ length: n + 1 }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / n;
      return [bend + (to - bend + o) * Math.cos(a), (h + o) * Math.sin(a)] as const;
    }), [from - o, h + o] as const];
  };
  const [water, brim] = [edge(0), edge(0.8)];
  quadAt(bend, to + 0.8, -h - 0.7, h + 0.7, 0.05, 0xc3b193, 'rough');
  t.flat(water.map(([s, l]) => park(s, l)), 0.14, 0x56655f, m, 'none');
  // rides claires
  for (let k = 0; k < 40; k++) {
    const s = from + 2 + t.rand() * (bend - from - 2);
    const l = (t.rand() - 0.5) * 2 * (h - 1.6);
    quadAt(s, s + 0.12, l - 0.9, l + 0.9, 0.18, 0x7d8f8a);
  }
  water.forEach((a, i) => {
    const b = water[(i + 1) % water.length];
    const [c, d] = [brim[(i + 1) % water.length], brim[i]];
    t.prism([a, b, c, d].map(([s, l]) => park(s, l)), -0.1, 0.42, PALE, 'rough');
  });
  quadAt(21, 32, -13.5, 18, 0.03, 0x7f9048, 'rough');
  quadAt(32, from - 5, -11, 11.4, 0.03, 0x7f9048, 'rough');
  quadAt(from - 5, from - 0.8, -10.6, 10.6, 0.05, 0xb3aa98, 'rough');
  quadAt(to + 0.8, to + 6, -10.6, 10.6, 0.05, 0xc3b193, 'rough');
  // marches : nez clairs, contremarches sombres
  const s0 = t.sAt(park(STEPS.from, -34));
  const s1 = t.sAt(park(STEPS.to, -27));
  const n = 9;
  for (let k = 0; k <= n; k++) {
    const s = s0 + ((s1 - s0) * k) / n;
    t.strip(s, s + 0.75, -5.9, 5.9, 0.035, 0xd9cdb0, 'rough', t.paint, 1);
    t.strip(s + 0.75, s + 1.02, -5.9, 5.9, 0.036, 0x857a66, 'none', t.paint, 1);
  }
}

/** « PLANETARIUM » en lettres dorées : un seul quadrilatère (le miroir retourne la texture d'un bloc). */
function inscription(): THREE.Mesh | null {
  const g = new THREE.PlaneGeometry(12.6, 3.35);
  g.rotateY(Math.atan2(AX[0], AX[1]));
  const c = 13.55;
  g.translate(TOWER[0] + AX[0] * c, TERRACE + 24.5, TOWER[1] + AX[1] * c);
  const mat = createToonMaterial({ transparent: true, alphaTest: 0.35, emissive: 0x6b5320, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 272;
    const x = cv.getContext('2d');
    if (x) {
      x.fillStyle = GOLD;
      x.font = 'bold 168px sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      const word = 'PLANETARIUM';
      // lettres réparties sur la courbe du bandeau : un peu plus hautes au milieu, vues d'en bas
      for (let i = 0; i < word.length; i++) {
        const k = (i - (word.length - 1) / 2) / ((word.length - 1) / 2);
        x.save();
        x.translate(512 + 440 * Math.sin(k * 0.9) / Math.sin(0.9), 132 + 10 * k * k);
        x.rotate(k * 0.04);
        x.scale(0.62, 1);
        x.fillText(word[i], 0, 0);
        x.restore();
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    mat.map = tex;
    mat.emissiveMap = tex;
  }
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'stadtpark:inscription';
  return mesh;
}
