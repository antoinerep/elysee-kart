/**
 * Lyon — « Circuit des Deux Fleuves » : tracé (spline centrale) et géographie (fleuves, collines).
 *
 * Repère : x = est, z = sud (le nord est vers −z), y = haut. Échelle compressée (~1/3).
 * Sens de la course (t croissant) :
 *   Bellecour (départ, cap nord, x = 30) → Opéra → tunnel de la Croix-Rousse (tout droit nord,
 *   courbe à droite, tube néon cap est) → pont Churchill sur le Rhône → berges du Rhône (rive gauche,
 *   cap sud, flaques, petit tremplin) → pont de la Guillotière (cap ouest) → traversée de la
 *   Presqu'île → pont sur la Saône → Vieux-Lyon (pavés, traboule) → lacets de Fourvière (3 épingles
 *   R 18 m) → sommet (basilique + tour métallique) → grand tremplin de descente → pont sur la Saône
 *   (cap est) → tour de la place Bellecour (côtés ouest et sud, statue de Louis XIV au centre).
 */

export type P3 = [number, number, number];

/** Arc de cercle (cx, cz, r), angles en degrés, avec rampe de hauteur y0 → y1. */
export function arcY(cx: number, cz: number, r: number, a0: number, a1: number, n: number, y0: number, y1 = y0): P3[] {
  const out: P3[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const a = ((a0 + (a1 - a0) * k) * Math.PI) / 180;
    out.push([cx + r * Math.cos(a), y0 + (y1 - y0) * k, cz + r * Math.sin(a)]);
  }
  return out;
}

/** Hauteur des tabliers de pont (m). */
export const BRIDGE_DECK_Y = 1.5;
/** Rayon des épingles de Fourvière (DESIGN §7.2 : R ≥ 16 m pour les lacets). */
export const HAIRPIN_R = 18;

/** Lacets : abscisses x des épingles ouest / est et z de la première branche. */
export const LACET_W = -223;
export const LACET_E = -190;
export const LACET_Z = 12;
const LW = LACET_W;
const LE = LACET_E;
const LZ = LACET_Z;
const H = HAIRPIN_R;

export const LYON_POINTS: ReadonlyArray<P3> = [
  // 1. Bellecour → Opéra (cap nord). t = 0 : ligne de départ.
  [40, 0, 0],
  [40, 0, -22],
  // 2. Tunnel de la Croix-Rousse : tout droit nord, courbe à droite, tube néon cap est.
  [40, 0, -50],
  [40, 0, -80],
  [40, 0, -103],
  ...arcY(80, -110, 40, 180, 270, 4, 0).slice(1),
  [100, 0, -150],
  [120, 0, -150],
  [134, 0, -150],
  // 3. Pont Winston-Churchill sur le Rhône (cap est)
  [148, 1.1, -150],
  [160, BRIDGE_DECK_Y, -150],
  [172, 1.1, -150],
  ...arcY(190, -125, 25, 270, 360, 4, 0.3, 0),
  // 4. Berges du Rhône (rive gauche, cap sud)
  [215, 0, -90],
  [215, 0, -40],
  [215, 0, 10],
  [215, 0, 50],
  ...arcY(190, 80, 25, 0, 90, 4, 0, 0.3),
  // 5. Pont de la Guillotière (cap ouest) puis traversée de la Presqu'île
  [172, 1.1, 105],
  [160, BRIDGE_DECK_Y, 105],
  [148, 1.1, 105],
  [128, 0, 105],
  [90, 0, 105],
  [45, 0, 105],
  [0, 0, 105],
  [-25, 0.3, 105],
  // 6. Pont sur la Saône (cap ouest)
  [-44, 1.1, 105],
  [-58, BRIDGE_DECK_Y, 105],
  [-72, 1.1, 105],
  [-90, 0.2, 105],
  // 7. Vieux-Lyon : courbe à droite vers le nord (pavés, traboule à l'intérieur)
  [-111, 0, 104],
  [-133, 0, 98],
  [-151, 0, 84],
  [-161, 0, 63],
  [-165, 0, 38],
  // 8. Lacets de Fourvière (3 épingles R 18 m, branches espacées de 36 m)
  ...arcY(LE + 5, LZ + 20, 20, 0, -90, 4, 0, 1),
  [LE - 8, 1.8, LZ],
  [LW + 6, 3.4, LZ],
  ...arcY(LW, LZ - H, H, 90, 270, 6, 4, 7.4),
  [LW + 8, 8.2, LZ - 2 * H],
  [LE - 8, 9.8, LZ - 2 * H],
  ...arcY(LE, LZ - 3 * H, H, 90, -90, 6, 10.6, 14),
  [LE - 8, 14.8, LZ - 4 * H],
  [LW + 8, 16.4, LZ - 4 * H],
  ...arcY(LW, LZ - 5 * H, H, 90, 270, 6, 17.2, 18.5),
  // 9. Sommet de Fourvière puis descente (grand tremplin)
  [LW + 14, 18.6, LZ - 6 * H],
  [LW + 30, 18.4, LZ - 6 * H],
  [-172, 17.2, LZ - 6 * H],
  [-152, 15.4, LZ - 6 * H],
  ...arcY(-135, LZ - 6 * H + 28, 28, 270, 360, 4, 14.4, 9.6).slice(1),
  [-107, 8.4, -58],
  ...arcY(-85, -48, 22, 180, 90, 4, 7.4, 2.9).slice(1),
  // 10. Pont sur la Saône (cap est) puis Bellecour (côtés ouest et sud)
  [-76, 1.9, -26],
  [-66, BRIDGE_DECK_Y, -26],
  [-56, 1.1, -26],
  ...arcY(-52, -4, 22, 270, 360, 4, 0.4, 0).slice(1),
  [-30, 0, 18],
  ...arcY(-8, 40, 22, 180, 90, 4, 0),
  [5, 0, 62],
  ...arcY(18, 40, 22, 90, 0, 4, 0),
  [40, 0, 22],
];

// ---------------------------------------------------------------------------
// Géographie
// ---------------------------------------------------------------------------

export const ROAD_HALF_WIDTH = 9;
export const WALL_HALF_WIDTH = 13;
/** Talus étroit : la ville (sol plat, collines) est modelée par le décor, pas par le talus du builder. */
export const EMBANKMENT_WIDTH = 1.5;
/** Sol « infini » du builder, caché sous la ville et sous l'eau. */
export const BUILDER_GROUND_Y = -8;
/** Sol de la ville (pavés clairs). */
export const CITY_Y = -0.06;
/** Niveau de l'eau (Rhône, Saône) et des bas-ports. */
export const WATER_Y = -2.2;
export const LOW_QUAI_Y = -1.3;
export const LOW_QUAI_WIDTH = 5;
/** Demi-étendue du monde (m). */
export const WORLD_HALF = 800;

export interface River {
  name: string;
  /** Abscisse du lit (fleuves rectilignes nord-sud). */
  x: number;
  halfWidth: number;
  color: number;
}

export const SAONE: River = { name: 'Saône', x: -70, halfWidth: 14, color: 0x4a8fa8 };
export const RHONE: River = { name: 'Rhône', x: 158, halfWidth: 18, color: 0x3e8ebf };
export const RIVERS: readonly River[] = [SAONE, RHONE];

/** Place Bellecour (esplanade rose entourée par la piste sur 3 côtés), statue au centre. */
export const BELLECOUR = { x0: -16, x1: 26, z0: -12, z1: 48 } as const;
export const STATUE_POS = { x: 0, z: 24 } as const;

/** Raccourci fou « Le chantier du métro » : à travers la place, au-dessus de la fouille (DESIGN §7.0.2). */
export const LYON_HARD = {
  name: 'Le chantier du métro',
  kind: 'hole',
  points: [[-22, -7], [4.5, 7.5], [31, 22]],
  halfWidth: 5,
  fail: [14, 42],
} as const;
export const OPERA_POS = { x: 74, z: -26 } as const;
export const BASILICA_POS = { x: -214, z: -142 } as const;
export const METAL_TOWER_POS = { x: -166, z: -136 } as const;
export const CRAYON_POS = { x: 430, z: -40 } as const;
export const CONFLUENCE_POS = { x: 40, z: 330 } as const;

// ---------------------------------------------------------------------------
// Gameplay (abscisses curvilignes s en mètres depuis la ligne de départ)
// ---------------------------------------------------------------------------

/** Tunnel de la Croix-Rousse : éclairage orange puis tube néon (après la courbe). */
export const TUNNEL = { s0: 48, sNeon: 172, s1: 226 } as const;
/** Pavés du Vieux-Lyon. */
export const COBBLES = { s0: 845, s1: 1000 } as const;
/**
 * Lacets de Fourvière (exception de séparation : branches parallèles espacées de 2·R = 36 m ≥ 2·(W+4)).
 * Inclut le début de la descente, qui longe la 3e branche et la 2e épingle.
 */
export const LACETS = { s0: 985, s1: 1345 } as const;
/**
 * Traboule (raccourci) : bouches à droite de la piste (côté intérieur de la courbe).
 * v0.3 : dalles « lisses » à chevrons (surface 'boost', comme un pad) après le pilier, sur
 * [padU, padU + padLen] × longueur : sans elles la corde ne gagne que ≈ 0,3 s ; avec, ≈ 0,9 s.
 * Retour PO (turbos dans les passages secrets peu rentables, docs/SHORTCUTS.md) : 2e rangée de dalles
 * à l'entrée, en sortie du virage d'engagement ([entryPadU, entryPadU + padLen] × longueur).
 */
export const TRABOULE = { sA: 868, sB: 956, mouthLat: 10, halfWidth: 4, padU: 0.74, entryPadU: 0.15, padLen: 6 } as const;

/** Flaques des berges : centre (s, lat), demi-axes (le long, en travers). */
export const PUDDLES: ReadonlyArray<{ s: number; lat: number; a: number; b: number }> = [
  { s: 322, lat: 4, a: 7, b: 3.2 },
  { s: 346, lat: -3.5, a: 6, b: 3 },
  { s: 452, lat: 2.5, a: 8, b: 3.4 },
  { s: 478, lat: -4, a: 5.5, b: 2.6 },
];
export const PUDDLE_GRIP = 0.7;
export const PUDDLE_SPEED = 0.95;
export const COBBLE_GRIP = 0.8;
export const COBBLE_SPEED = 0.95;

/** Tremplins : petit sur la rampe du quai (berges), grand à la descente de Fourvière. */
export const RAMPS_S = [
  { s: 410, launchUp: 11, height: 1.4 },
  { s: 1292, launchUp: 16, height: 1.8 },
] as const;
/** Pads : 2 dans le tube néon, 1 en sortie de la dernière épingle (élan pour le grand tremplin). */
export const PADS_S = [
  { s: 180, lat: -3 },
  { s: 204, lat: 3 },
  { s: 1275, lat: 0 },
] as const;
/** Rangées de boîtes : ligne droite de départ, berges, traversée de la Presqu'île. */
export const ITEM_ROWS_S = [
  { s: 28, count: 4 },
  { s: 375, count: 5 },
  { s: 700, count: 4 },
] as const;
/** Portes de checkpoint (s, m) : une par séquence, une à chaque épingle. */
export const CHECKPOINTS_S = [0, 110, 226, 340, 497, 620, 760, 850, 985, 1060, 1150, 1240, 1330, 1450, 1560, 1640] as const;
