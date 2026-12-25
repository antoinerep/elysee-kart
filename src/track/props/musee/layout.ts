/**
 * Nuit au Lou-vroum — tracé (ligne centrale) et repères monde (docs/lieux-3.md § 2, DESIGN § « Nuit au musée »).
 *
 * Repère : x = est, z = sud, y = hauteur. Esplanade à y = 0, hall à −8, étage des peintures à +2, fossé à −5.
 * Sens de la course depuis t = 0 (esplanade, cap nord) : on entre dans la pyramide et l'on descend dans le hall, grand
 * escalier (cap est), galerie dorée (cap sud), salon rouge, très longue galerie (cap ouest), salle bleu nuit (cap nord),
 * fossé et donjon (demi-tour relevé), cour des sculptures (cap sud, terrasses), passage voûté, retour sur l'esplanade.
 * Les étages se suivent sans jamais se superposer : une seule hauteur de sol par point (`sampleGround`, minimap).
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

/** Hauteurs des sols roulants. */
export const HALL_Y = -8;
export const FLOOR_Y = 2;
export const MOAT_Y = -5;
export const TERRACES: readonly number[] = [2.5, 1.25, 0];

/** Emprise des salles (murs intérieurs). */
export const PLAZA: Rect = { x0: -86, x1: 86, z0: -58, z1: 146 };
export const PYRAMID: Rect = { x0: -35, x1: 35, z0: -50, z1: 20 };
export const PYRAMID_H = 40;
export const HALL: Rect = { x0: -42, x1: 44, z0: -124, z1: 20 };
export const STAIRS: Rect = { x0: 44, x1: 216, z0: -126, z1: -72 };
export const GOLD: Rect = { x0: 178.6, x1: 201.4, z0: -72, z1: 62 };
export const SALON: Rect = { x0: 140, x1: 212, z0: 62, z1: 192 };
export const GALLERY: Rect = { x0: -150, x1: 140, z0: 150, z1: 180 };
export const BLUE: Rect = { x0: -214, x1: -148, z0: 8, z1: 192 };
export const DITCH: Rect = { x0: -194, x1: -166, z0: -46, z1: 8 };
export const MOAT: Rect = { x0: -206, x1: -96, z0: -126, z1: -46 };
export const COURT: Rect = { x0: -146, x1: -94, z0: -46, z1: 92 };
export const PASSAGE: Rect = { x0: -133, x1: -86, z0: 92, z1: 138 };

/** Donjon : centre du demi-tour relevé, rayon à la base. */
export const KEEP = { c: [-150, -70] as XZ, r: 13 } as const;
/** Statue ailée, face au grand tremplin. */
export const VICTORY: XZ = [206.5, -105];
/** Panneau du petit portrait : au bord intérieur de la chicane, face aux karts qui arrivent. */
export const PORTRAIT: XZ = [-160, 48];

/** Tremplins : pied (monde), longueur, hauteur, élan vertical. */
export const RAMPS = [
  { at: [109, -105] as XZ, length: 6, height: 1.3, launchUp: 15 }, // haut du grand escalier : figures
  { at: [-120, -12] as XZ, length: 5, height: 0.7, launchUp: 7 }, // première terrasse
  { at: [-120, 28] as XZ, length: 5, height: 0.7, launchUp: 7 }, // seconde terrasse
] as const;
/** Bout des marches entre terrasses : la hauteur tombe d'un coup après le tremplin. */
const TERRACE_DROP: ReadonlyArray<readonly [number, number]> = [
  [-6.6, -4],
  [33.4, 36],
];

export const PADS: ReadonlyArray<{ at: XZ; lateral: number }> = [
  { at: [70, -105], lateral: 0 }, // élan de l'escalier
  { at: [180, 118], lateral: 2.5 }, // sortie du salon rouge
  { at: [70, 165], lateral: -3 }, // longue galerie
  { at: [-60, 165], lateral: 3 },
  { at: [-120, 66], lateral: 0 }, // après les terrasses
];
export const ITEM_ROWS: ReadonlyArray<{ at: XZ; count: number }> = [
  { at: [0, -62], count: 4 },
  { at: [190, 34], count: 4 },
  { at: [5, 165], count: 5 },
  { at: [-180, 2], count: 4 },
  { at: [-120, 52], count: 4 },
];
/** Portes de passage. Aucune entre l'entrée et la sortie du raccourci. */
export const CHECKPOINTS: readonly XZ[] = [
  [0, -30], [30, -105], [100, -105], [190, -60], [190, 40], [150, 165], [40, 165], [-80, 165], [-184, 60], [-180, -30], [-150, -100], [-120, -40], [-120, 45], [-60, 125],
];

/** Raccourci « Derrière le tableau » : du flanc nord de la longue galerie à la salle bleu nuit (points de Bézier). */
export const SECRET = {
  from: [-108, 157.5] as XZ,
  c1: [-136, 149] as XZ,
  c2: [-162, 128] as XZ,
  to: [-172.3, 100] as XZ,
  half: 3.6,
} as const;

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
function ease(u: number): number {
  const e = 0.16;
  const k = 1 / (1 - e);
  return u < e ? (k * u * u) / (2 * e) : u > 1 - e ? 1 - (k * (1 - u) * (1 - u)) / (2 * e) : k * (u - e / 2);
}
function slope(a: XZ, b: XZ, y0: number, y1: number, n: number): P3[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    return [a[0] + (b[0] - a[0]) * u, y0 + (y1 - y0) * ease(u), a[1] + (b[1] - a[1]) * u] as const;
  });
}
/** Chicane de la salle bleue : est, puis ouest, tangente à l'axe aux deux bouts. */
function chicane(): P3[] {
  const out: P3[] = [];
  const n = 14;
  for (let i = 1; i < n; i++) {
    const u = i / n;
    out.push([-180 + 10.5 * Math.sin(2 * Math.PI * u) * Math.sin(Math.PI * u), FLOOR_Y, 120 - 110 * u]);
  }
  return out;
}
const at = (y: number) => (): number => y;

export const MUSEE_POINTS: readonly P3[] = [
  // 1. Esplanade, porte de la pyramide, descente
  [0, 0, 40],
  ...slope([0, 26], [0, -46], 0, HALL_Y, 12),
  [0, HALL_Y, -60],
  // 2. Hall, virage à droite (R 30)
  ...arc(30, -75, 30, 180, 270, 5, at(HALL_Y)),
  // 3. Grand escalier, saut face à la statue
  ...slope([38, -105], [105, -105], HALL_Y, FLOOR_Y, 11),
  [115, FLOOR_Y, -105],
  [130, FLOOR_Y, -105],
  [147, FLOOR_Y, -105],
  ...arc(162, -77, 28, 270, 360, 5, at(FLOOR_Y)),
  // 4. Galerie dorée
  [190, FLOOR_Y, -60],
  [190, FLOOR_Y, -20],
  [190, FLOOR_Y, 20],
  [190, FLOOR_Y, 52],
  // 5. Salon rouge : léger déport, puis virage à droite (R 30)
  [189, FLOOR_Y, 66],
  [185, FLOOR_Y, 84],
  [181, FLOOR_Y, 102],
  [180, FLOOR_Y, 117],
  ...arc(150, 135, 30, 0, 90, 5, at(FLOOR_Y)),
  // 6. Très longue galerie
  [120, FLOOR_Y, 165],
  [60, FLOOR_Y, 165],
  [0, FLOOR_Y, 165],
  [-60, FLOOR_Y, 165],
  [-120, FLOOR_Y, 165],
  ...arc(-150, 135, 30, 90, 180, 5, at(FLOOR_Y)),
  // 7. Salle bleu nuit
  ...chicane(),
  [-180, FLOOR_Y, 10],
  // 8. Fossé, demi-tour relevé autour du donjon
  ...slope([-180, 2], [-180, -60], FLOOR_Y, MOAT_Y, 10),
  ...arc(-150, -70, 30, 180, 360, 10, (u) => MOAT_Y + 2.2 * Math.max(0, (u - 0.7) / 0.3) ** 1.5),
  // 9. Cour des sculptures
  ...slope([-120, -64], [-120, -30], MOAT_Y + 2.9, TERRACES[0], 6),
  [-120, TERRACES[0], -20],
  ...TERRACE_DROP.flatMap(([a, b], i): P3[] => [
    [-120, TERRACES[i], a - 5],
    [-120, TERRACES[i], a],
    [-120, TERRACES[i + 1], b],
    [-120, TERRACES[i + 1], b + 5],
    [-120, TERRACES[i + 1], b + 14],
  ]),
  [-120, 0, 66],
  [-120, 0, 82],
  // 10. Passage voûté, retour sur l'esplanade (deux virages à gauche, R 30)
  ...arc(-90, 95, 30, 180, 90, 5, at(0)),
  [-60, 0, 125],
  ...arc(-30, 95, 30, 90, 0, 5, at(0)),
  [0, 0, 80],
  [0, 0, 60],
];

/** Faisceaux d'alarme de la galerie dorée (z), et léger frein quand un faisceau bas touche un kart. */
export const BEAMS: readonly number[] = [-44, -20, 8];
export const BEAM_SPEED_MULT = 0.94;
