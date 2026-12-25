/**
 * Le Grand Stade — tracé (ligne centrale) et repères monde (docs/lieux-3.md § 3, DESIGN § « Le Grand Stade »).
 *
 * Repère : x = est, z = sud, y = hauteur. Pelouse et parvis à y = 0, boîte à spectacles à −8, coursive haute à +14.
 * Sens de la course depuis t = 0 (parvis, cap nord) : tunnel des vestiaires, débouché sur la pelouse, cage de but, rampe
 * sous la demi-pelouse mobile, demi-tour dans la boîte, montée dans la tribune est, coursive nord sous le toit, grand
 * saut au-dessus de la pelouse, slalom ouest, tunnel des supporters, parvis et friterie.
 * Aucune branche ne passe au-dessus d'une autre : une seule hauteur de sol par point (`sampleGround`, minimap, bots).
 * Ce qui bouge (toit, demi-pelouse) ne touche jamais la chaussée : la route est fixe.
 */
export type P3 = readonly [number, number, number];
export type XZ = readonly [number, number];
export interface Rect {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

export const ROAD_HALF_WIDTH = 7.5;
export const WALL_HALF_WIDTH = 10;

export const PIT_Y = -8;
export const RING_Y = 14;
/** Creux du tunnel des vestiaires : la pelouse n'apparaît qu'en haut de la remontée. */
export const TUNNEL_Y = -3.5;

/** Bord intérieur des tribunes (rectangle arrondi) ; les tribunes se mesurent en distance `d` vers l'extérieur. */
export const BOWL: Rect = { x0: -70, x1: 70, z0: -119, z1: 117 };
export const BOWL_R = 12;
/** Pied et sommet de la tribune basse, mur des loges, tribune haute, façade. */
export const TIER = { d0: 0.5, y0: 1.6, d1: 20, y1: 11.2, d2: 42, y2: 20, d3: 58, y3: 34, facade: 62, top: 45 } as const;
/** Demi-pelouse mobile. */
export const LID: Rect = { x0: -28, x1: 66, z0: -115, z1: 0 };
export const LID_THICK = 1;
export const PITCH: Rect = { x0: -64, x1: 66, z0: -115, z1: 113 };

/** Axes des tunnels sous la tribune sud. */
export const TUNNEL_X = 40;
export const EXIT_X = -48;
/** Cage de but au bord du virage, tournée vers le sud (face aux karts qui arrivent). */
export const GOAL: XZ = [27, 43];

/** Tremplins : pied (monde), longueur, hauteur, élan vertical. */
export const RAMPS = [
  { at: [-48, -108] as XZ, length: 6, height: 1.3, launchUp: 15 }, // grand saut au-dessus de la pelouse : figures
  { at: [-52, 30] as XZ, length: 5, height: 0.8, launchUp: 8 }, // rond central
  { at: [22, 372] as XZ, length: 5, height: 0.8, launchUp: 9 }, // parvis, par-dessus la file d'attente
] as const;
/** Fin du sol de la coursive, puis pente d'atterrissage. */
export const JUMP = { lip: -101, land: -52 } as const;

export const PADS: ReadonlyArray<{ at: XZ; lateral: number }> = [
  { at: [40, 158], lateral: 0 }, // tunnel des vestiaires
  { at: [101, -52], lateral: 0 }, // montée dans les tribunes
  { at: [38, -150], lateral: 3 }, // coursive haute
  { at: [2, -150], lateral: -3 },
  { at: [-48, 124], lateral: 0 }, // tunnel des supporters
  { at: [90, 330], lateral: 0 }, // village des supporters
];
export const ITEM_ROWS: ReadonlyArray<{ at: XZ; count: number }> = [
  { at: [40, 108], count: 4 },
  { at: [22, -82], count: 4 },
  { at: [70, -148.5], count: 4 },
  { at: [-50, 8], count: 5 },
  { at: [-31, 226], count: 4 },
  { at: [-14, 372], count: 4 },
];
/** Portes de passage. Aucune entre l'entrée et la sortie du raccourci. */
export const CHECKPOINTS: readonly XZ[] = [
  [40, 140], [17.5, 65.5], [-5, 10], [-5, -50], [49, -48], [101, -60], [45, -150], [-48, -118], [-46, -20], [-42, 80], [-48, 176], [-34, 250], [54, 292],
];

/** Raccourci « Par la friterie » : du parvis ouest au bas du parvis, à travers le stand (points de Bézier). */
export const SECRET = {
  from: [-53.2, 295] as XZ,
  c1: [-59, 315] as XZ,
  c2: [-44, 352] as XZ,
  to: [-6, 364.5] as XZ,
  half: 3.6,
} as const;

/** Distance d'un point à l'axe du raccourci. */
export function secretDistance(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i <= 60; i++) {
    const [u, v] = [i / 60, 1 - i / 60];
    const [a, b, c, d] = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
    const px = a * SECRET.from[0] + b * SECRET.c1[0] + c * SECRET.c2[0] + d * SECRET.to[0];
    const pz = a * SECRET.from[1] + b * SECRET.c1[1] + c * SECRET.c2[1] + d * SECRET.to[1];
    best = Math.min(best, Math.hypot(px - x, pz - z));
  }
  return best;
}

/** Arc de cercle (degrés, x = cx + r·cos, z = cz + r·sin), extrémités comprises. */
function arc(cx: number, cz: number, r: number, a0: number, a1: number, n: number, y: (u: number) => number): P3[] {
  const out: P3[] = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push([cx + r * Math.cos(a), y(i / n), cz + r * Math.sin(a)]);
  }
  return out;
}
/** Pente régulière, adoucie aux deux bouts. */
function ease(u: number, e = 0.16): number {
  const k = 1 / (1 - e);
  return u < e ? (k * u * u) / (2 * e) : u > 1 - e ? 1 - (k * (1 - u) * (1 - u)) / (2 * e) : k * (u - e / 2);
}
function slope(a: XZ, b: XZ, y0: number, y1: number, n: number): P3[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    return [a[0] + (b[0] - a[0]) * u, y0 + (y1 - y0) * ease(u), a[1] + (b[1] - a[1]) * u] as const;
  });
}
const at = (y: number) => (): number => y;

/** Montée dans les tribunes : une seule pente, de la sortie de la boîte à la coursive (m parcourus). */
const CLIMB = { arc1: (Math.PI / 2) * 26, line: 67, arc2: (Math.PI / 2) * 43 };
const CLIMB_LEN = CLIMB.arc1 + CLIMB.line + CLIMB.arc2 * 0.75;
const climb = (s: number): number => PIT_Y + (RING_Y - PIT_Y) * ease(Math.min(1, s / CLIMB_LEN), 0.12);

export const STADE_POINTS: readonly P3[] = [
  // 1. Parvis, tunnel des vestiaires
  [40, 0, 222],
  [40, 0, 204],
  [40, 0, 186],
  ...slope([40, 176], [40, 154], 0, TUNNEL_Y, 5),
  ...slope([40, 142], [40, 116], TUNNEL_Y, 0, 6),
  [40, 0, 104],
  // 2. Pelouse : à gauche, puis à droite autour de la cage
  ...arc(17.5, 88, 22.5, 0, -90, 5, at(0)),
  ...arc(17.5, 43, 22.5, 90, 180, 5, at(0)).slice(1),
  // 3. Descente dans la boîte à spectacles, demi-tour à droite
  ...slope([-5, 39], [-5, -14], 0, PIT_Y, 11),
  [-5, PIT_Y, -34],
  ...arc(22, -62, 27, 180, 360, 9, at(PIT_Y)),
  // 4. À gauche sous la tribune est, puis montée jusqu'à la coursive
  ...arc(75, -40, 26, 180, 90, 5, at(PIT_Y)),
  ...arc(75, -40, 26, 90, 0, 5, (u) => climb(u * CLIMB.arc1)).slice(1),
  ...Array.from({ length: 5 }, (_, i): P3 => [101, climb(CLIMB.arc1 + (CLIMB.line * (i + 1)) / 6), -40 - (CLIMB.line * (i + 1)) / 6]),
  ...arc(58, -107, 43, 0, -90, 8, (u) => climb(CLIMB.arc1 + CLIMB.line + u * CLIMB.arc2)),
  // 5. Coursive haute
  [40, RING_Y, -150],
  [10, RING_Y, -150],
  ...arc(-18, -120, 30, -90, -180, 5, at(RING_Y)),
  [-48, RING_Y, -110],
  // 6. Grand saut et pente d'atterrissage
  [-48, RING_Y, JUMP.lip - 1],
  [-48, RING_Y - 0.6, JUMP.lip + 1],
  [-48, RING_Y * 0.76, -92],
  [-48, RING_Y * 0.5, -80],
  [-48, RING_Y * 0.24, -67],
  [-48, 0.5, JUMP.land - 4],
  [-48, 0, JUMP.land + 4],
  // 7. Slalom à l'ouest de la pelouse, tunnel des supporters
  [-45, 0, -28],
  [-49, 0, 2],
  [-52, 0, 22],
  [-51, 0, 42],
  [-43, 0, 66],
  [-42, 0, 84],
  [-47, 0, 102],
  [-48, 0, 116],
  [-48, 0, 128],
  [-48, 0, 144],
  [-48, 0, 166],
  // 8. Parvis : grande chicane, friterie, village des supporters
  [-48, 0, 184],
  [-42, 0, 202],
  [-31, 0, 222],
  [-30, 0, 240],
  [-40, 0, 262],
  [-52, 0, 282],
  [-63, 0, 298],
  [-72, 0, 314],
  [-74, 0, 328],
  ...arc(-44, 342, 30, 180, 90, 5, at(0)),
  [-16, 0, 372],
  [12, 0, 372],
  [36, 0, 372],
  ...arc(60, 342, 30, 90, 0, 5, at(0)),
  ...arc(62, 320, 28, 0, -90, 5, at(0)),
  ...arc(62, 270, 22, 90, 180, 4, at(0)),
  [40, 0, 246],
];

/** Distance (m) au bord intérieur des tribunes : 0 sur le bord, positive vers l'extérieur (rectangle arrondi). */
export function bowlDistance(x: number, z: number): number {
  const hx = (BOWL.x1 - BOWL.x0) / 2 - BOWL_R;
  const hz = (BOWL.z1 - BOWL.z0) / 2 - BOWL_R;
  const qx = Math.abs(x - (BOWL.x0 + BOWL.x1) / 2) - hx;
  const qz = Math.abs(z - (BOWL.z0 + BOWL.z1) / 2) - hz;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - BOWL_R;
}

export interface RingPoint {
  readonly x: number;
  readonly z: number;
  /** Normale vers l'extérieur. */
  readonly nx: number;
  readonly nz: number;
  /** Abscisse le long du bord intérieur (m), et sa valeur ramenée à [0, 1). */
  readonly s: number;
  readonly u: number;
}
/** Points du contour à la distance `d`, espacés d'au plus `step`, dans le sens est → nord → ouest → sud. */
export function ringPoints(d: number, step: number): RingPoint[] {
  const r = BOWL_R + d;
  const [cx0, cx1, cz0, cz1] = [BOWL.x0 + BOWL_R, BOWL.x1 - BOWL_R, BOWL.z0 + BOWL_R, BOWL.z1 - BOWL_R];
  const inner = (Math.PI / 2) * BOWL_R;
  const total = 2 * (cx1 - cx0 + cz1 - cz0) + 4 * inner;
  const out: RingPoint[] = [];
  let s = 0;
  const line = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number): void => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / step));
    for (let i = 0; i < n; i++) out.push({ x: ax + ((bx - ax) * i) / n + nx * r, z: az + ((bz - az) * i) / n + nz * r, nx, nz, s: s + (len * i) / n, u: (s + (len * i) / n) / total });
    s += len;
  };
  const corner = (cx: number, cz: number, a0: number): void => {
    const n = Math.max(3, Math.round(((Math.PI / 2) * r) / step));
    for (let i = 0; i < n; i++) {
      const a = a0 - ((Math.PI / 2) * i) / n;
      out.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, nx: Math.cos(a), nz: Math.sin(a), s: s + (inner * i) / n, u: (s + (inner * i) / n) / total });
    }
    s += inner;
  };
  line(cx1, cz1, cx1, cz0, 1, 0);
  corner(cx1, cz0, 0);
  line(cx1, cz0, cx0, cz0, 0, -1);
  corner(cx0, cz0, -Math.PI / 2);
  line(cx0, cz0, cx0, cz1, -1, 0);
  corner(cx0, cz1, Math.PI);
  line(cx0, cz1, cx1, cz1, 0, 1);
  corner(cx1, cz1, Math.PI / 2);
  return out;
}

/** Zones d'habillage et d'éclairage. */
export type Zone = 'parvis' | 'tunnel' | 'pelouse' | 'boite' | 'tribune' | 'echarpe';
export function zoneAt(x: number, z: number): Zone {
  if (x >= LID.x0 && x <= LID.x1 && z >= LID.z0 && z <= LID.z1) return 'boite';
  const d = bowlDistance(x, z);
  if (d < -0.5) return x < LID.x0 && z < JUMP.land + 6 ? 'echarpe' : 'pelouse';
  if (d > TIER.facade + 1) return 'parvis';
  if (z > 60 && (Math.abs(x - TUNNEL_X) < 15 || Math.abs(x - EXIT_X) < 15)) return 'tunnel';
  if (x > 60 && z > -34 && z < 0 && d < TIER.d1) return 'boite';
  return z < JUMP.lip && x < -36 && d < 2 ? 'echarpe' : 'tribune';
}

/** Déroulé du spectacle (s de course) : le toit s'ouvre d'abord, la demi-pelouse monte ensuite. */
export const SHOW = { roof: [20, 48], lawn: [25, 57], party: 57 } as const;
/** Course des deux moitiés du toit, montée du milieu de la demi-pelouse, inclinaison (bord sud plus haut). */
export const ROOF_SLIDE = 70;
export const LAWN_LIFT = 12.5;
export const LAWN_TILT = 0.055;
function smooth(a: number, b: number, t: number): number {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
}
/** Ouverture du toit et levée de la pelouse, 0 à 1 : fonctions du seul temps de course. */
export const roofOpen = (time: number): number => smooth(SHOW.roof[0], SHOW.roof[1], time);
export const lawnUp = (time: number): number => smooth(SHOW.lawn[0], SHOW.lawn[1], time);
