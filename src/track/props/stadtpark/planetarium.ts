/**
 * Stadtpark : planétarium (ancien château d'eau), son parvis, ses fontaines et le bassin.
 * Repère : `s` le long du grand axe (la façade regarde vers +s), `l` à gauche, y au-dessus du parvis.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';
import { UP, type Skin } from '../caventou/kit';
import { AL, AX, BASIN, park, STEPS, TERRACE, TOWER, type P2 } from './layout';
import { V, type Site } from './site';

const BRICK = 0x784438;
const DARK_BRICK = 0x5a332b;
const PIER = 0x8d5545;
const STONE = 0x9d9a90;
const PALE = 0xc6c4b8;
const HOLE = 0x2c2523;
const GOLD = '#f0cf62';

/** Corps de la tour : demi-largeur et demi-profondeur, légèrement effilées. */
const TOP = 41;
const half = (y: number): number => 13.2 - (2.1 * y) / TOP;
const deep = (y: number): number => 12.4 - (1.9 * y) / TOP;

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
  block(-13.6, 13.6, -0.4, BASE, -14.2, 14.2, STONE, 'rubble', PALE);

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

  // --- façade : grande niche cintrée
  const R = 6.5;
  const Y = 25.6; // naissance de l'arc
  const f = (y: number, l: number, o = 0): Q => [deep(y) + o, y, l];
  for (const e of [-1, 1] as const) quad([f(BASE, e * R), f(BASE, e * half(BASE)), f(TOP, e * half(TOP)), f(TOP, e * R)], BRICK, F, 'brick');
  const N = 12;
  const arc = (i: number): readonly [number, number] => [R * Math.cos((Math.PI * i) / N), Y + R * Math.sin((Math.PI * i) / N)];
  const back = 4.2;
  for (let i = 0; i < N; i++) {
    const [l0, y0] = arc(i);
    const [l1, y1] = arc(i + 1);
    quad([f(y0, l0), f(y1, l1), f(TOP, l1), f(TOP, l0)], BRICK, F, 'brick');
    // rouleau de l'arc, puis voussure
    const k = 1.09;
    quad([f(y0, l0, 0.08), f(y1, l1, 0.08), f(Y + (y1 - Y) * k, l1 * k, 0.08), f(Y + (y0 - Y) * k, l0 * k, 0.08)], i % 2 ? 0x98604e : 0x8a5243, F);
    const c = i * 2 < N ? 0x6a3d32 : 0x4c2c25;
    m.poly([w(f(y0, l0)), w(f(y1, l1)), w(f(y1, l1, -back)), w(f(y0, l0, -back))], c, dir(0, -(l0 + l1)).add(V(0, Y - (y0 + y1) / 2, 0)));
  }
  for (const e of [-1, 1] as const) quad([f(BASE, e * R), f(Y, e * R), f(Y, e * R, -back), f(BASE, e * R, -back)], e > 0 ? 0x6a3d32 : 0x4c2c25, dir(0, -e), 'brick');
  quad([f(BASE, -R, -back), f(BASE, R, -back), f(Y, R, -back), f(Y, -R, -back)], 0x3d2822, F, 'brick');
  m.poly(Array.from({ length: N + 1 }, (_, i) => w(f(arc(i)[1], arc(i)[0], -back))), 0x3d2822, F);
  // cinq hauts piliers, baies sombres entre eux, bandeau clair à mi-hauteur
  for (const l of [-4.6, -2.3, 0, 2.3, 4.6]) {
    for (const [o0, o1] of [[-3.4, 0.5]] as const) {
      const p = (y: number, o: number, q: number): Q => [deep(BASE) - 1 + o, y, l + q];
      quad([p(BASE, o1, -0.55), p(BASE, o1, 0.55), p(22.8, o1, 0.55), p(22.8, o1, -0.55)], PIER, F, 'brick');
      for (const e of [-1, 1] as const) quad([p(BASE, o0, e * 0.55), p(BASE, o1, e * 0.55), p(22.8, o1, e * 0.55), p(22.8, o0, e * 0.55)], e > 0 ? 0x74443a : 0x643a31, dir(0, e), 'brick');
      block(deep(BASE) - 0.9, deep(BASE) - 0.2, BASE, BASE + 0.9, l - 0.75, l + 0.75, PALE);
    }
  }
  for (let k = 0; k < 6; k++) {
    const l = -5.55 + k * 2.22;
    quad([f(BASE + 1.5, l - 0.45, -back + 0.1), f(BASE + 1.5, l + 0.45, -back + 0.1), f(20, l + 0.45, -back + 0.1), f(20, l - 0.45, -back + 0.1)], 0x59646b, F);
    quad([f(10.4, l - 0.6, -back + 0.2), f(10.4, l + 0.6, -back + 0.2), f(11.1, l + 0.6, -back + 0.2), f(11.1, l - 0.6, -back + 0.2)], PALE, F);
  }
  // tribune bombée qui porte l'inscription
  const B = 10;
  const bow = (i: number): readonly [number, number] => {
    const l = -R + (2 * R * i) / B;
    return [deep(24) - 0.5 + 1.7 * Math.cos((l / R) * (Math.PI / 2)), l];
  };
  for (let i = 0; i < B; i++) {
    const [s0, l0] = bow(i);
    const [s1, l1] = bow(i + 1);
    const n = dir(1, (l0 + l1) / 12);
    quad([[s0, 22.7, l0], [s1, 22.7, l1], [s1, 26, l1], [s0, 26, l0]], 0x7a4639, n);
    quad([[s0 + 0.12, 26, l0], [s1 + 0.12, 26, l1], [s1 + 0.12, 26.4, l1], [s0 + 0.12, 26.4, l0]], PALE, n);
    quad([[s0 + 0.12, 26.4, l0], [s1 + 0.12, 26.4, l1], [7, 26.4, l1], [7, 26.4, l0]], PALE, UP);
    quad([[s0, 22.7, l0], [s1, 22.7, l1], [7, 22.7, l1], [7, 22.7, l0]], DARK_BRICK, V(0, -1, 0));
  }
  for (const l of [-3.6, -1.2, 1.2, 3.6]) {
    const y1 = 29 + (Math.abs(l) < 2 ? 0.7 : 0);
    quad([f(26.6, l - 0.6, -back + 0.12), f(26.6, l + 0.6, -back + 0.12), f(y1, l + 0.6, -back + 0.12), f(y1, l - 0.6, -back + 0.12)], 0x75838a, F);
  }
  // fentes de part et d'autre de la niche, acrotères des angles
  for (const e of [-1, 1]) {
    for (const y of [8, 15, 22, 29, 35]) quad([f(y, e * 9.6 - 0.3, 0.08), f(y, e * 9.6 + 0.3, 0.08), f(y + 1.8, e * 9.6 + 0.3, 0.08), f(y + 1.8, e * 9.6 - 0.3, 0.08)], HOLE, F);
    for (const g of [-1, 1]) block(g > 0 ? 7 : -deep(TOP), g > 0 ? deep(TOP) : -7, TOP - 0.1, TOP + 1.5, e > 0 ? 7.6 : -half(TOP), e > 0 ? half(TOP) : -7.6, BRICK, 'brick', PALE);
  }
  quad([[-deep(TOP), TOP, -half(TOP)], [deep(TOP), TOP, -half(TOP)], [deep(TOP), TOP, half(TOP)], [-deep(TOP), TOP, half(TOP)]], 0x6b655d, UP);

  // --- couronne ronde à fenêtres, coupole basse
  const K = 24;
  const ring = (r0: number, y0: number, r1: number, y1: number, color: number, skin: Skin = 'none', lift = 0): void => {
    for (let i = 0; i < K; i++) {
      const a = (i * 2 * Math.PI) / K;
      const b = ((i + 1) * 2 * Math.PI) / K;
      const n = dir(Math.cos((a + b) / 2), Math.sin((a + b) / 2), lift);
      quad([[r0 * Math.cos(a), y0, r0 * Math.sin(a)], [r0 * Math.cos(b), y0, r0 * Math.sin(b)], [r1 * Math.cos(b), y1, r1 * Math.sin(b)], [r1 * Math.cos(a), y1, r1 * Math.sin(a)]], color, n, skin);
    }
  };
  ring(10.1, TOP, 10.1, 48.6, BRICK, 'brick');
  ring(10.35, 41.6, 10.35, 42.2, PALE);
  ring(10.7, 47.4, 10.7, 48.6, 0x99604f);
  ring(10.7, 48.6, 9.9, 49, PALE, 'none', 3);
  for (let i = 0; i < K; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / K;
    const [c, n] = [Math.cos(a), Math.sin(a)];
    const at = (o: number, r: number, y: number): Q => [r * c - n * o, y, r * n + c * o];
    quad([at(-0.72, 10.3, 43), at(0.72, 10.3, 43), at(0.72, 10.3, 47), at(-0.72, 10.3, 47)], PALE, dir(c, n));
    quad([at(-0.52, 10.4, 43.2), at(0.52, 10.4, 43.2), at(0.52, 10.4, 46.8), at(-0.52, 10.4, 46.8)], 0x3b4a50, dir(c, n));
  }
  const dome: [number, number][] = [[9.9, 49], [8.7, 51], [6.4, 52.9], [3.4, 54.1], [0.01, 54.5]];
  for (let i = 0; i + 1 < dome.length; i++) ring(dome[i][0], dome[i][1], dome[i + 1][0], dome[i + 1][1], i % 2 ? 0x74857d : 0x6c7c75, 'none', 1 + i);

  // --- ailes basses à arcades
  for (const e of [-1, 1] as const) {
    const [l0, l1] = e > 0 ? [12, 20.5] : [-20.5, -12];
    block(-6, 15.5, -0.4, BASE, l0 - 0.4, l1 + 0.4, STONE, 'rubble', PALE);
    block(-5.6, 15, BASE, 11, l0, l1, BRICK, 'brick', 0x7b766c);
    block(-6, 15.4, 11, 11.7, l0 - 0.4, l1 + 0.4, PALE);
    const arch = (p: (o: number, y: number, k: number) => Q, n: THREE.Vector3, r: number): void => {
      const pts = (g: number, k: number): Q[] => [p(-g, BASE + 0.6, k), p(g, BASE + 0.6, k), ...Array.from({ length: 7 }, (_, i) => p(g * Math.cos((i * Math.PI) / 6), 7.4 + g * Math.sin((i * Math.PI) / 6), k))];
      quad(pts(r + 0.35, 0.06), 0x9b6351, n);
      quad(pts(r, 0.1), DARK_BRICK, n, 'brick');
    };
    arch((o, y, k) => [15 + k, y, (l0 + l1) / 2 + o], F, 1.9);
    for (const s of [-1.5, 4.7, 10.9]) arch((o, y, k) => [s + o, y, e * (20.5 + k)], dir(0, e), 1.6);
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
  const edge: P2[] = [[-31, -26], [-31, 27], [-22, 30], [12, 30], [19, 26], [22, 20], [22, -14], [12, -26], [-10, -32], [-24, -32]].map(([s, l]) => park(s, l));
  t.prism(edge, -0.1, T - 0.02, STONE, 'rubble', 0xb3aa98, 'rough');
  // gradins : trois vasques de plus en plus basses
  for (const [s0, s1, y, w] of [[15, 24, -0.2, 9.5], [24, 30, -0.9, 8.2], [30, 36, -1.6, 7]] as const) {
    block(s0, s1, -T, y, -w, w, STONE, 'rubble', PALE);
    block(s0 + 0.5, s1 - 0.6, y - 0.1, y + 0.03, -w + 0.7, w - 0.7, 0x4b5a58);
    for (let l = -w + 1.4; l < w - 1; l += 1.5) quad([[s1 + 0.05, y, l], [s1 + 0.05, y, l + 0.4], [s1 + 0.05, y - 0.7, l + 0.4], [s1 + 0.05, y - 0.7, l]], 0xb9cdd0, dir(1, 0));
  }
  block(14, 15.2, -0.2, 2, -7, 7, STONE, 'rubble', PALE);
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
  quadAt(from, to, -h, h, 0.14, 0x515c4c);
  // rides claires
  for (let k = 0; k < 40; k++) {
    const s = from + 2 + t.rand() * (to - from - 6);
    const l = (t.rand() - 0.5) * 2 * (h - 1.6);
    quadAt(s, s + 0.12, l - 0.9, l + 0.9, 0.18, 0x6c7d77);
  }
  const rim = (s0: number, s1: number, l0: number, l1: number): void => t.prism([park(s0, l0), park(s1, l0), park(s1, l1), park(s0, l1)], -0.1, 0.42, PALE, 'rough');
  rim(from - 0.9, to + 0.9, h, h + 0.7);
  rim(from - 0.9, to + 0.9, -h - 0.7, -h);
  rim(from - 0.9, from, -h, h);
  rim(to, to + 0.9, -h, h);
  quadAt(21, 32, -13.5, 18, 0.03, 0x7f9048, 'rough');
  quadAt(32, from - 5, -11, 11.4, 0.03, 0x7f9048, 'rough');
  quadAt(from - 5, from - 0.8, -10.6, 10.6, 0.05, 0xb3aa98, 'rough');
  quadAt(to + 0.8, to + 6, -10.6, 10.6, 0.05, 0xc3b193, 'rough');
  // marches : nez clairs, contremarches sombres
  const s0 = t.sAt(park(STEPS.from, 34));
  const s1 = t.sAt(park(STEPS.to, 27));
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
      // lettres réparties sur la courbe de la tribune : un peu plus basses au milieu, vues d'en bas
      for (let i = 0; i < word.length; i++) {
        const k = (i - (word.length - 1) / 2) / ((word.length - 1) / 2);
        x.save();
        x.translate(512 + 440 * Math.sin(k * 0.9) / Math.sin(0.9), 150 - 30 * k * k);
        x.rotate(-k * 0.1);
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
