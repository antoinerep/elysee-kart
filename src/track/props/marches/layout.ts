/**
 * Les Marches du pouvoir — tracé, relief, largeurs et vide (fiche : `docs/circuit-tres-dur.md` §3).
 * Repère : x vers l'est, z vers le sud, y vers le haut. Abscisses `s` en mètres depuis la ligne, sur la vraie spline.
 */
import * as THREE from 'three';
import { TrackSpline, type ControlPoint } from '../../TrackBuilder';

/** Demi-largeur de la route dans les zones sûres, et jusqu'aux murets. Ailleurs : `MarchesLayout.half`. */
export const MARCHES_ROAD_HALF_WIDTH = 8;
export const MARCHES_WALL_HALF_WIDTH = 11;
export const MARCHES_SAMPLES = 2000;
/** Demi-largeurs roulables sans barrière : montée et épingles, élan des sauts, bras 4 (le plus étroit), élan du saut 3, sommet. */
export const MARCHES_HALF = { climb: 6, run: 4.5, narrow: 3.5, run3: 5, top: 7 } as const;
/** Altitude du sommet (m). */
export const MARCHES_TOP_Y = 26;
/** Pente du toboggan. */
export const SLIDE_GRADE = 0.12;

/** Point au sol (x, z). */
export type Spot = readonly [number, number];

export interface JumpSpec {
  readonly foot: Spot;
  readonly lip: Spot;
  /** Fin du trou. */
  readonly end: Spot;
  readonly half: number;
  readonly height: number;
  readonly launchUp: number;
}
export const JUMP_LENGTH = 6;
export const JUMPS: readonly JumpSpec[] = [
  { foot: [-5, 20], lip: [-11, 20], end: [-19, 20], half: MARCHES_HALF.run, height: 1.2, launchUp: 11 },
  { foot: [-15, -20], lip: [-9, -20], end: [1, -20], half: MARCHES_HALF.run, height: 1.3, launchUp: 12 },
  { foot: [-45, -60], lip: [-51, -60], end: [-63, -60], half: MARCHES_HALF.run3, height: 1.4, launchUp: 13 },
];
/** Vol final : tremplin doré, vide, puis haut du toboggan. */
export const FLIGHT = { foot: [-150, -15] as Spot, lip: [-150, -8] as Spot, end: [-150, 40] as Spot, length: 7, height: 1.6, launchUp: 15 };

const STEP = 0.5;
/** Écart visé entre deux points de contrôle (m) : assez serré pour que les arcs restent des arcs. */
const SPACING = 1.5;
/** Demi-fenêtre (m) de l'adoucissement des changements de pente. */
const SOFTEN = 4.5;

/** Tracé en plan, pas à pas, depuis la ligne. */
function plan(): Spot[] {
  const out: [number, number][] = [];
  const line = (x0: number, z0: number, x1: number, z1: number): void => {
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / STEP);
    for (let i = 0; i < n; i++) out.push([x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n]);
  };
  /** Arc de rayon 20, angles en degrés (x = cx + 20 cos, z = cz + 20 sin). */
  const arc = (cx: number, cz: number, a0: number, a1: number): void => {
    const n = Math.round((Math.abs(a1 - a0) * Math.PI * 20) / 180 / STEP);
    for (let i = 0; i < n; i++) {
      const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
      out.push([cx + 20 * Math.cos(a), cz + 20 * Math.sin(a)]);
    }
  };
  line(-60, 220, 40, 220);
  arc(40, 200, 90, 0);
  for (let i = 0; i < 160 / STEP; i++) {
    const d = i * STEP;
    out.push([60 + 6 * (1 - Math.cos((2 * Math.PI * d) / 80)), 200 - d]);
  }
  arc(40, 40, 0, -90);
  line(40, 20, -60, 20);
  arc(-60, 0, 90, 270);
  line(-60, -20, 40, -20);
  arc(40, -40, 90, -90);
  line(40, -60, -130, -60);
  arc(-130, -40, 270, 180);
  line(-150, -40, -150, 200);
  arc(-130, 200, 180, 90);
  line(-130, 220, -60, 220);
  return out;
}

export interface MarchesLayout {
  readonly points: ControlPoint[];
  readonly length: number;
  /** Abscisse de la spline au point (x, z). */
  sAt(p: Spot): number;
  /** Pied, lèvre et fin du trou des trois sauts, puis du vol. */
  readonly gaps: readonly { readonly foot: number; readonly lip: number; readonly end: number }[];
  /** La route sans barrière va de `voidFrom` à la lèvre du vol ; les murets s'arrêtent à `funnelFrom`. */
  readonly funnelFrom: number;
  readonly voidFrom: number;
  /** Bas du toboggan. */
  readonly slideEnd: number;
  /** Virages : entrée, sortie, côté (−1 = gauche). */
  readonly turns: readonly { readonly from: number; readonly to: number; readonly side: 1 | -1 }[];
  /** Demi-largeur roulable à l'abscisse `s`. */
  half(s: number): number;
  /** Demi-largeur du sol, bas-côté compris ; −1 au-dessus d'un trou. */
  ground(s: number): number;
}

export function buildMarchesLayout(): MarchesLayout {
  const xy = plan();
  const n = xy.length;
  const cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    const b = xy[(i + 1) % n];
    cum[i + 1] = cum[i] + Math.hypot(b[0] - xy[i][0], b[1] - xy[i][1]);
  }
  const total = cum[n];
  const near = ([x, z]: Spot): number => {
    let best = 0;
    let d = Infinity;
    for (let i = 0; i < n; i++) {
      const e = (xy[i][0] - x) ** 2 + (xy[i][1] - z) ** 2;
      if (e < d) {
        d = e;
        best = i;
      }
    }
    return cum[best];
  };
  // Relief : paliers de niveau du pied de chaque tremplin à sa réception.
  const knots: ReadonlyArray<readonly [number, number]> = [
    [0, 0],
    [near([60, 200]), 0],
    [near([60, 40]), 10],
    [near([40, 20]), 11.5],
    [near([2, 20]), 14.5],
    [near([-60, 20]), 14.5],
    [near([-60, -20]), 17],
    [near([-21, -20]), 20],
    [near([40, -20]), 20],
    [near([40, -60]), 22.5],
    [near([-30, -60]), MARCHES_TOP_Y],
    [near([-150, 0]), MARCHES_TOP_Y],
    [near([-150, 32]), SLIDE_GRADE * 168],
    [near([-150, 200]), 0],
    [total, 0],
  ];
  const raw = (s: number): number => {
    const u = ((s % total) + total) % total;
    for (let i = 1; i < knots.length; i++)
      if (u <= knots[i][0]) {
        const [s0, y0] = knots[i - 1];
        const [s1, y1] = knots[i];
        return y0 + ((y1 - y0) * (u - s0)) / (s1 - s0);
      }
    return 0;
  };
  const soft = (s: number): number => {
    let y = 0;
    for (let k = -9; k <= 9; k++) y += raw(s + (k * SOFTEN) / 9);
    return y / 19;
  };
  const m = Math.round(total / SPACING);
  const points: ControlPoint[] = [];
  let i = 0;
  for (let k = 0; k < m; k++) {
    const s = (k * total) / m;
    while (cum[i + 1] <= s) i++;
    const f = (s - cum[i]) / (cum[i + 1] - cum[i]);
    const a = xy[i];
    const b = xy[(i + 1) % n];
    points.push([a[0] + (b[0] - a[0]) * f, soft(s), a[1] + (b[1] - a[1]) * f]);
  }

  const spline = new TrackSpline(points, MARCHES_ROAD_HALF_WIDTH, MARCHES_WALL_HALF_WIDTH, MARCHES_SAMPLES, 1, 0);
  const L = spline.length;
  const v = new THREE.Vector3();
  const sAt = ([x, z]: Spot): number => spline.project(v.set(x, 0, z)).t * L;
  const gaps = [...JUMPS, FLIGHT].map((j) => ({ foot: sAt(j.foot), lip: sAt(j.lip), end: sAt(j.end) }));
  const [g1, g2, g3, fly] = gaps;
  const funnelFrom = sAt([60, 200]);
  const voidFrom = funnelFrom + 14;
  const H = MARCHES_HALF;
  const R = MARCHES_ROAD_HALF_WIDTH;
  const turn1 = sAt([40, 20]);
  const hair2 = sAt([40, -60]);
  const narrowEnd = sAt([-30, -60]);
  const hair1 = sAt([-60, -20]);
  // Largeurs : palier, puis raccord d'au moins 10 m.
  const w: ReadonlyArray<readonly [number, number]> = [
    [0, R],
    [funnelFrom, R],
    [voidFrom, H.climb],
    [turn1, H.climb],
    [turn1 + 12, H.run],
    [g1.lip, H.run],
    [g1.lip + 10, H.climb],
    [hair1, H.climb],
    [hair1 + 12, H.run],
    [g2.lip, H.run],
    [g2.end, H.climb],
    [hair2, H.climb],
    [hair2 + 12, H.narrow],
    [narrowEnd - 2, H.narrow],
    [narrowEnd + 8, H.run3],
    [g3.lip, H.run3],
    [g3.end, H.top],
    [fly.lip, H.top],
    [fly.end, R],
    [L, R],
  ];
  const half = (s: number): number => {
    for (let k = 1; k < w.length; k++)
      if (s <= w[k][0]) {
        const a = w[k - 1];
        const b = w[k];
        return a[1] + ((b[1] - a[1]) * (s - a[0])) / (b[0] - a[0]);
      }
    return R;
  };
  const W = MARCHES_WALL_HALF_WIDTH;
  const ground = (s: number): number => {
    if (s <= funnelFrom || s >= fly.end) return W;
    if (s < voidFrom) return W + ((H.climb - W) * (s - funnelFrom)) / (voidFrom - funnelFrom);
    for (let k = 0; k < gaps.length; k++) if (s > gaps[k].lip && s < gaps[k].end) return -1;
    return half(s);
  };
  const turn = (from: Spot, to: Spot, side: 1 | -1): { from: number; to: number; side: 1 | -1 } => ({ from: sAt(from), to: sAt(to), side });
  return {
    points,
    length: L,
    sAt,
    gaps,
    funnelFrom,
    voidFrom,
    slideEnd: sAt([-150, 200]),
    turns: [
      turn([40, 220], [60, 200], -1),
      turn([60, 40], [40, 20], -1),
      turn([-60, 20], [-60, -20], 1),
      turn([40, -20], [40, -60], -1),
      turn([-130, -60], [-150, -40], -1),
      turn([-150, 200], [-130, 220], -1),
    ],
    half,
    ground,
  };
}
