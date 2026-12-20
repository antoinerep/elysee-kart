/**
 * Monistrol-sur-Loire — « Sentiers du Bilhard » : tracé, zones de surface et éléments de gameplay.
 *
 * Corrections PO (prioritaires) : PAS de pont sur la Loire, PAS d'épingles du Velay.
 * Sens de la course depuis t = 0 (ligne de départ, place de la Victoire, cap +X) :
 *  - t 0.94 → 0.05 : place de la Victoire (dalles, église Saint-Marcellin) — surface 'road'
 *  - t 0.05 → 0.205 : ruelles pavées en pente du centre ancien (12 → 4,5 m, ≤ 9 %), dos-d'âne (11) — 'cobbles'
 *  - t 0.205 → 0.305 : sortie vers la campagne vellave (prés, pins, murets), pad, boîtes
 *  - t 0.305 → 0.675 : gorges du Bilhard — sentier de terre étroit (demi-largeur 6,5 m) le long du
 *    ruisseau, granit en défilé, 3 gués ('water'), cascades, chapelet de vasques, méandre avec
 *    raccourci par le lit du ruisseau (rochers solides), grand tremplin (16) au-dessus de la
 *    Marmite de Géants
 *  - t 0.675 → 0.80 : remontée par les prés (≤ 9 %), pad, boîtes
 *  - t 0.80 → 0.94 : Château des Évêques (porche ogival en goulet, cour, porte nord), descente
 *    pavée devant la tour de l'Arbret
 */

/** Points de contrôle (x, y, z) de la spline fermée, sens de la course. L ≈ 1 417 m. */
export const MONISTROL_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  // Place de la Victoire (départ, cap +X)
  [-18, 12, 0],
  [30, 12, 0],
  // Ruelles pavées en pente
  [72, 11.5, -4.8],
  [105.6, 10, -26.4],
  [120, 8.5, -60],
  [146.4, 7, -84],
  [156, 5.5, -120],
  [186, 4.5, -146.4],
  // Campagne vellave
  [228, 3.5, -162],
  [270, 3, -180],
  [294, 2.5, -216],
  // Gorges du Bilhard
  [300, 1.5, -258],
  [288, 1, -297.6],
  [254.4, 1, -314.4],
  [216, 1, -309.6],
  [182.4, 1, -321.6],
  // Méandre (raccourci par le lit du ruisseau, côté intérieur)
  [163.2, 1, -345.6],
  [156, 1, -374.4],
  [134.4, 1, -396],
  [105.6, 1, -391.2],
  [91.2, 1, -364.8],
  [74.4, 1, -338.4],
  [36, 1.5, -319.2],
  // Ligne droite de la Marmite de Géants (tremplin)
  [0, 1.5, -314.4],
  [-48, 1.5, -314.4],
  [-84, 2, -309.6],
  // Remontée par les prés
  [-120, 3.5, -288],
  [-144, 6, -246],
  [-150, 9, -198],
  [-150, 12.5, -150],
  // Château des Évêques (cour traversée en ligne droite, cap ≈ +Z)
  [-150, 16.5, -96],
  [-144, 16.5, -36],
  // Descente vers la place
  [-126, 15, 0],
  [-96, 13, 12],
  [-60, 12, 6],
];

export const ROAD_HALF_WIDTH = 8.5;
export const WALL_HALF_WIDTH = 12;
/** Demi-largeur du sentier de terre dans les gorges (au-delà : berges, offroad). */
export const PATH_HALF_WIDTH = 6.5;

/** Vitesse verticale (m/s) du grand saut de la Marmite : vol ≈ 2·v/g = 1.7 s (g = 30). */
export const MARMITE_JUMP_LAUNCH_UP = 25;

/** Tremplins : dos-d'âne pavé des ruelles (petit, 11) et grand tremplin de la Marmite (16). */
export const MONISTROL_RAMPS = [
  { t: 0.11, lateral: 0, halfWidth: 4.5, length: 5, height: 1.2, launchUp: 11 },
  // Grand saut des gorges (retour PO « un saut plus haut ») : vol ≈ 1.7 s, apex ≈ +10 m au-dessus
  // de la Marmite et de sa cascade, réception longue sur la ligne droite (≥ 40 m sans virage ni mur).
  { t: 0.622, lateral: 0, halfWidth: 5.5, length: 8, height: 2.6, launchUp: MARMITE_JUMP_LAUNCH_UP },
] as const;


export const MONISTROL_PADS = [
  { t: 0.215, lateral: 0 }, // sortie du bourg, début de la descente vers les prés
  { t: 0.47, lateral: 0 }, // avant le méandre : rend le raccourci du ruisseau rentable
  { t: 0.705, lateral: -2 }, // début de la remontée
] as const;

export const MONISTROL_ITEM_ROWS = [
  { t: 0.035, count: 4 }, // place de la Victoire
  { t: 0.27, count: 5 }, // campagne vellave
  { t: 0.765, count: 4 }, // remontée par les prés
] as const;

/**
 * Portes de checkpoint (15). Le méandre (t 0.497–0.537) porte une porte à l'apex (0.517) :
 * le raccourci par le lit du ruisseau reste dans la bande des murs et la franchit, mais
 * toute coupe hors-piste plus large est refusée.
 */
export const MONISTROL_CHECKPOINTS = [
  0, 0.07, 0.14, 0.21, 0.28, 0.35, 0.42, 0.48, 0.517, 0.56, 0.62, 0.69, 0.76, 0.83, 0.9,
] as const;

/** Intervalle de t (t1 peut dépasser 1 pour traverser la ligne). */
export type TRange = readonly [number, number];

export function inRange(t: number, r: TRange): boolean {
  if (t >= r[0] && t <= r[1]) return true;
  return r[1] > 1 && t + 1 >= r[0] && t + 1 <= r[1];
}

export const MONISTROL_ZONES = {
  place: [0.94, 1.05] as TRange,
  cobbles: [
    [0.05, 0.205],
    [0.8, 0.94],
  ] as TRange[],
  countryside: [
    [0.205, 0.305],
    [0.675, 0.8],
  ] as TRange[],
  dirt: [0.305, 0.675] as TRange,
  /** Centres des 3 gués (t) ; chaque gué couvre ±FORD_HALF_LENGTH m sur toute la largeur. */
  fords: [0.372, 0.452, 0.585] as const,
  /** Méandre : le lit du ruisseau côté intérieur (|lat| > PATH_HALF_WIDTH) est un raccourci 'water'. */
  shortcut: [0.497, 0.537] as TRange,
  /** Cour du château : centre (t) ; les portes sont à ±CHATEAU_GATE_OFFSET m. */
  chateau: 0.871,
} as const;

export const FORD_HALF_LENGTH = 4;
/** Marmite de Géants : centre à cette distance (m) après la fin du grand tremplin ; rayon de la vasque. */
export const MARMITE_OFFSET = 12;
export const MARMITE_RADIUS = 6.5;
export const CHATEAU_GATE_OFFSET = 26;
/** Demi-ouverture des porches du château (goulet, m). */
export const CHATEAU_GATE_HALF = 7.5;

/**
 * Modulateurs de surface (GroundHit.grip / speedMult), valeurs recommandées par src/core/types.ts.
 * NB : à factoriser dans physics/tuning.ts (propriété agent-engine-dev) — cf. rapport M3.3.
 */
export const SURF_DIRT = { grip: 0.85, speedMult: 0.9 } as const;
export const SURF_FORD = { grip: 0.7, speedMult: 0.75 } as const;
/** Lit du ruisseau (raccourci) et fond de la Marmite : eau plus profonde. */
export const SURF_STREAMBED = { grip: 0.7, speedMult: 0.6 } as const;
export const SURF_COBBLES = { grip: 0.8, speedMult: 0.95 } as const;
