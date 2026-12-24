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
/** Demi-largeurs roulables sans barrière : S du bas, montée et sauts, passages étroits, bras 4 (le plus étroit), sommet. */
export const MARCHES_HALF = { foot: 5.5, climb: 4.5, turn: 5, hairpin: 5.5, thin: 3.5, narrow: 2.6, ess: 2.9, swing: 3.1, flag: 5.5, top: 7 } as const;
/** Plus petit écart entre deux portions (m) : les deux bras de l'épingle. */
export const ARM_GAP = 20;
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
/** Trous de 16,7 à 19,7 m : tous demandent environ 85 % de la vitesse du pilote le plus lent en 50cc. */
export const JUMPS: readonly JumpSpec[] = [
  { foot: [60, 98], lip: [60, 92], end: [60, 75.3], half: MARCHES_HALF.climb, height: 1.2, launchUp: 11 },
  { foot: [-8, 24], lip: [-14, 24], end: [-31.7, 24], half: MARCHES_HALF.thin, height: 1.3, launchUp: 12 },
  { foot: [20, 0], lip: [26, 0], end: [44.7, 0], half: MARCHES_HALF.thin, height: 1.4, launchUp: 13 },
  { foot: [14, -63], lip: [8, -63], end: [-11.7, -63], half: MARCHES_HALF.narrow, height: 1.5, launchUp: 13.5 },
];
/** Balanciers du palais : pied au centre de la route, période (s), avance (part de période). Balayage latéral `reach` m, boule de rayon `radius`. */
export const PENDULUMS: readonly { readonly at: Spot; readonly period: number; readonly phase: number }[] = [
  { at: [-50, -60], period: 2.8, phase: 0 },
  { at: [-73, -60], period: 2.8, phase: 0.66 },
  { at: [-96, -60], period: 2.8, phase: 0.32 },
];
export const PENDULUM = { reach: 5, radius: 1.5, length: 11.5, pivot: 13 } as const;
/** Planche au-dessus du vide : coupe l'épingle 1, du bras 2 au bras 3. */
export const PLANK = { x: -69, half: 1.5, from: 20, to: 0 } as const;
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
  /** Arc de centre (cx, cz), angles en degrés (x = cx + r cos, z = cz + r sin). */
  const arc = (cx: number, cz: number, a0: number, a1: number, r = 20): void => {
    const n = Math.round((Math.abs(a1 - a0) * Math.PI * r) / 180 / STEP);
    for (let i = 0; i < n; i++) {
      const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
      out.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]);
    }
  };
  /** De (x0, z0) à (x1, z1), écart latéral en cosinus : `waves` = 1 pour un aller-retour de 2 × `amp`, 0,5 pour un décalage. */
  const weave = (x0: number, z0: number, x1: number, z1: number, amp: number, waves: number): void => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.round(len / STEP);
    for (let i = 0; i < n; i++) {
      const f = i / n;
      const w = amp * (1 - Math.cos(2 * Math.PI * waves * f));
      out.push([x0 + (x1 - x0) * f - ((z1 - z0) / len) * w, z0 + (z1 - z0) * f + ((x1 - x0) / len) * w]);
    }
  };
  line(-60, 220, 40, 220);
  arc(40, 200, 90, 0);
  weave(60, 200, 60, 134, 6, 1); // S du bas : rayon 18
  line(60, 134, 60, 42);
  arc(42, 42, 0, -90, 18);
  line(42, 24, -27, 24);
  weave(-27, 24, -63, 24, 2, 0.5); // réception 2 en léger virage : z 24 → 20
  line(-63, 20, -110, 20);
  arc(-110, 10, 90, 270, 10); // l'épingle
  line(-110, 0, -58, 0);
  weave(-59, 0, -17, 0, -6, 1); // gauche-droite serré : rayon 8
  line(-18, 0, 66, 0);
  arc(66, -12, 90, 0, 12); // virage après la réception 3
  line(78, -12, 78, -15);
  weave(78, -15, 78, -51, 3.6, 1); // droite-gauche serré : rayon 10
  arc(66, -51, 0, -90, 12);
  line(66, -63, 52, -63);
  weave(52, -63, 24, -63, 0.7, 1); // le plus étroit ondule : rayon 28
  line(24, -63, -9, -63);
  weave(-9, -63, -39, -63, -1.5, 0.5); // réception 4 en léger virage : z −63 → −60
  line(-39, -60, -130, -60);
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
  /** Pied, lèvre et fin du trou des quatre sauts, puis du vol. */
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
    [near([60, 126]), 8],
    [near([60, 55]), 8],
    [near([20, 24]), 12],
    [near([-60, 20]), 12],
    [near([-60, 0]), 14.5],
    [near([4, 0]), 18],
    [near([65, 0]), 18],
    [near([66, -63]), 22],
    [near([24, -63]), 23],
    [near([-32, -62.3]), 23],
    [near([-52, -60]), 24],
    [near([-100, -60]), MARCHES_TOP_Y],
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
  const [g1, , g3, g4, fly] = gaps;
  const funnelFrom = sAt([60, 200]);
  const voidFrom = funnelFrom + 14;
  const H = MARCHES_HALF;
  const R = MARCHES_ROAD_HALF_WIDTH;
  // Largeurs : palier, puis raccord d'environ 10 m.
  const w: ReadonlyArray<readonly [number, number]> = [
    [0, R],
    [funnelFrom, R],
    [voidFrom, H.foot],
    [voidFrom + 30, H.foot],
    [voidFrom + 45, H.climb],
    [g1.end + 10, H.climb],
    [g1.end + 22, H.turn],
    [sAt([40, 24]), H.turn],
    [sAt([30, 24]), H.climb],
    [sAt([8, 24]), H.thin],
        [sAt([-58, 20]), H.thin],
    [sAt([-72, 20]), H.hairpin],
    [sAt([-66, 0]), H.hairpin],
    [sAt([-51, -5]), H.narrow],
    [sAt([-12, 0]), H.narrow],
    [sAt([0, 0]), H.thin],
    [g3.end, H.thin],
    [g3.end + 10, H.climb],
    [sAt([78, -16]), H.climb],
    [sAt([85.2, -28]), H.ess],
    [sAt([78, -46]), H.ess],
    [sAt([72, -61.4]), H.climb],
    [sAt([56, -63]), H.climb],
    [sAt([40, -63]), H.narrow],
    [g4.end, H.narrow],
    [g4.end + 6, H.thin],
    [sAt([-40, -60]), H.swing],
    [sAt([-99, -60]), H.swing],
    [sAt([-107, -60]), H.flag],
    [sAt([-120, -60]), H.flag],
    [sAt([-130, -60]), H.top],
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
    if (s < voidFrom) return W + ((H.foot - W) * (s - funnelFrom)) / (voidFrom - funnelFrom);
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
      turn([60, 42], [42, 24], -1),
      turn([-110, 20], [-110, 0], 1),
      turn([-58, 0], [-48.5, -6], -1),
      turn([-48.5, -6], [-27.5, -6], 1),
      turn([66, 0], [78, -12], -1),
      turn([78, -15], [81.6, -24], 1),
      turn([81.6, -24], [81.6, -42], -1),
      turn([78, -51], [66, -63], -1),
      turn([-130, -60], [-150, -40], -1),
      turn([-150, 200], [-130, 220], -1),
    ],
    half,
    ground,
  };
}
