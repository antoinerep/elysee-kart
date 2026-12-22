/**
 * Monistrol-sur-Loire — « Sentiers du Bilhard » v2 (retour PO : circuit pavé, vrai relief, gorges).
 *
 * Corrections PO (prioritaires) : PAS de pont sur la Loire, PAS d'épingles du Velay.
 * Retour PO v3 (« du bitume en dehors du centre-ville ») : seul le centre ancien est pavé (granit
 * gris-beige) — cour du Château des Évêques, descente vers la place, place de la Victoire / église,
 * haut des ruelles jusqu'au dos-d'âne (MONISTROL_COBBLE_RANGE). Tout le reste (bas des ruelles,
 * plongée sous-bois, route des gorges, remontée par les prés) est en bitume anthracite à ligne
 * médiane discontinue. La terre et l'eau ne restent que sur le raccourci (lit du ruisseau) et la
 * Marmite de Géants.
 *
 * Profil (≈ 37 m de dénivelé, pentes ≤ 11 %) — sens de la course depuis t = 0 (ligne, cap +X) :
 *  - t 0.94 → 0.04 : place de la Victoire, en haut du bourg (y ≈ 36), église Saint-Marcellin, marché
 *  - t 0.04 → 0.20 : descente rapide en lacets doux dans les ruelles pavées (36 → 15 m, ≈ 8 %),
 *    dos-d'âne pavé (t 0.11)
 *  - t 0.20 → 0.30 : plongée sous-bois dans la tranchée qui mène aux gorges (15 → 3 m)
 *  - t 0.30 → 0.635 : gorges du Bilhard (fond ≈ 3 → 8 m, falaises de granit de 20 m) : ruisseau,
 *    deux ponts de pierre en dos-d'âne, cascades, vasques, méandre + raccourci par le lit du
 *    ruisseau, tremplin de vol plané au-dessus de la Marmite de Géants (t 0.585, réception t 0.628)
 *  - t 0.635 → 0.86 : remontée raide (8 → 40 m, ≈ 10 %) par les prés et les murets, vaches Aubrac
 *  - t 0.86 → 0.90 : cour du Château des Évêques (sommet, y ≈ 40), porche ogival en goulet
 *  - t 0.90 → 0.94 : descente douce vers la place devant la tour de l'Arbret
 */

/** Points de contrôle (x, y, z) de la spline fermée, sens de la course. L ≈ 1 518 m. */
export const MONISTROL_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  // Place de la Victoire (départ, cap +X) — haut du bourg
  [-18, 36, 0],
  [30, 36, 0],
  // Descente en lacets doux dans les ruelles pavées
  [72, 32.58, -4.8],
  [105.6, 29.35, -26.4],
  [120, 26.39, -60],
  [146.4, 23.5, -84],
  [156, 20.49, -120],
  [186, 17.26, -146.4],
  // Plongée sous-bois vers les gorges
  [228, 13.63, -162],
  [270, 9.93, -180],
  [294, 6.43, -216],
  // Gorges du Bilhard (on remonte le ruisseau)
  [300, 3, -258],
  [288, 3.81, -297.6],
  [254.4, 4.54, -314.4],
  [216, 5.3, -309.6],
  [182.4, 6, -321.6],
  // Méandre (raccourci par le lit du ruisseau, côté intérieur)
  [163.2, 6.14, -345.6],
  [156, 6.27, -374.4],
  [134.4, 6.41, -396],
  [105.6, 6.54, -391.2],
  [91.2, 6.67, -364.8],
  [74.4, 6.81, -338.4],
  [36, 7, -319.2],
  // Ligne droite de la Marmite de Géants (grand saut)
  [0, 7.2, -314.4],
  [-48, 7.6, -314.4],
  [-84, 8.6, -309.6],
  // Remontée raide par les prés
  [-132, 13.13, -302],
  [-190, 18.65, -290],
  [-226, 23.81, -248],
  [-218, 28.71, -196],
  [-184, 33.89, -152],
  // Château des Évêques (sommet, cour traversée en ligne droite, cap ≈ +Z)
  [-150, 40, -96],
  [-144, 40, -36],
  // Descente douce vers la place
  [-126, 38.94, 0],
  [-96, 38.08, 12],
  [-60, 37.12, 6],
];

export const ROAD_HALF_WIDTH = 8.5;
export const WALL_HALF_WIDTH = 12;
/** Bordure de pierre (caniveau) de chaque côté de la chaussée pavée (m). */
export const CURB_WIDTH = 1.2;

/**
 * Vol plané (DESIGN §15.6) : le grand saut de la Marmite est un tremplin « vol ». Vitesse verticale au décollage
 * (m/s) : vol de 2,0 s (piqué) à 4 s (redressé), réception 55–100 m après la lèvre, sur la montée face au pilote.
 */
export const MARMITE_JUMP_LAUNCH_UP = 21;
/** Début de l'atterrissage prévu (t) : ≈ 57 m après la lèvre, là où se pose un piqué complet. */
export const MARMITE_LANDING_T = 0.628;
/** Durée max parachute ouvert (s) : ne raccourcit que les vols entièrement redressés en 50cc. */
export const MARMITE_GLIDE_MAX_TIME = 3.3;

/**
 * Tremplins : dos-d'âne pavé des ruelles (11), deux ponts de pierre en dos-d'âne dans les gorges
 * (petites bosses qui font décoller légèrement, toute la largeur) et tremplin de vol de la Marmite.
 */
export const MONISTROL_RAMPS = [
  { t: 0.11, lateral: 0, halfWidth: 4.5, length: 5, height: 1.2, launchUp: 11 },
  { t: 0.343, lateral: 0, halfWidth: ROAD_HALF_WIDTH, length: 4, height: 0.55, launchUp: 6.5 },
  { t: 0.395, lateral: 0, halfWidth: ROAD_HALF_WIDTH, length: 4, height: 0.55, launchUp: 6.5 },
  // Vol plané des gorges : 11 m de large sur 17 m de chaussée, on peut passer à côté par la route.
  {
    t: 0.585,
    lateral: 0,
    halfWidth: 5.5,
    length: 8,
    height: 2.6,
    launchUp: MARMITE_JUMP_LAUNCH_UP,
    glide: { landingT: MARMITE_LANDING_T, maxTime: MARMITE_GLIDE_MAX_TIME },
  },
] as const;
/** Indice du grand tremplin dans MONISTROL_RAMPS. */
export const MARMITE_RAMP_INDEX = 3;
/**
 * Vol plané : anneaux de la ligne risquée, à droite, le long de la haute falaise et de sa cascade. Le premier se prend en
 * partant à droite ; les deux suivants descendent plus vite que le vol neutre : il faut piquer, puis se redresser.
 * 28, 43 et 58 m après la lèvre du tremplin ; hauteur au-dessus de la ligne centrale.
 */
export const MARMITE_RINGS = [
  { t: 0.6087, lateral: 5, height: 9.8 },
  { t: 0.6186, lateral: 6.4, height: 6.6 },
  { t: 0.6285, lateral: 7.2, height: 3.8 },
] as const;
/** Vol plané : pièces en l'air, sur la trajectoire du vol neutre au centre (ligne sûre), puis le long des anneaux. */
export const MARMITE_COINS_SAFE = [
  { t: 0.61, lateral: 0.6, height: 10.3 },
  { t: 0.6153, lateral: 1.2, height: 9.5 },
  { t: 0.6206, lateral: 1.6, height: 8.4 },
  { t: 0.6259, lateral: 1.4, height: 7.4 },
  { t: 0.6311, lateral: 0.8, height: 6.2 },
  { t: 0.6364, lateral: 0, height: 4.8 },
] as const;
export const MARMITE_COINS_RISKY = [
  { t: 0.6061, lateral: 5, height: 10.2 },
  { t: 0.6133, lateral: 6.6, height: 8.4 },
  { t: 0.616, lateral: 7.4, height: 7.2 },
  { t: 0.6232, lateral: 8.7, height: 4.9 },
  { t: 0.6259, lateral: 9, height: 4.2 },
  { t: 0.6331, lateral: 8.4, height: 2.6 },
  { t: 0.6357, lateral: 7.5, height: 2.1 },
  { t: 0.6384, lateral: 6.4, height: 1.6 },
] as const;
/** Indices des ponts en dos-d'âne. */
export const BRIDGE_RAMP_INDICES = [1, 2] as const;

export const MONISTROL_PADS = [
  { t: 0.215, lateral: 0 }, // bas des ruelles, plongée vers les gorges
  { t: 0.4388, lateral: 0 }, // dans le méandre (s ≈ 666 m) : rend le raccourci du ruisseau lisible
  { t: 0.705, lateral: -2 }, // pied de la remontée
] as const;

export const MONISTROL_ITEM_ROWS = [
  { t: 0.035, count: 4 }, // place de la Victoire
  { t: 0.27, count: 5 }, // sous-bois, avant les gorges
  { t: 0.765, count: 4 }, // remontée par les prés
] as const;

/**
 * Portes de checkpoint (15). Le raccourci (s 630 → 800 m, t 0.415 → 0.527) est remappé en t
 * par le couloir : les portes 0.42 / 0.48 / 0.517 sont franchies dans l'ordre ; toute coupe
 * hors-piste plus large est refusée.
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
  place: [0.94, 1.04] as TRange,
  /** Bourg : ruelles en descente, abords du château et descente vers la place (maisons). */
  town: [
    [0.04, 0.2],
    [0.84, 0.94],
  ] as TRange[],
  /** Tranchée sous-bois qui plonge vers les gorges. */
  woods: [0.2, 0.3] as TRange,
  /** Gorges du Bilhard (fond, falaises de granit, ruisseau). */
  gorge: [0.3, 0.635] as TRange,
  /** Remontée par les prés (murets, vaches). */
  climb: [0.635, 0.84] as TRange,
  /** Méandre : le raccourci coupe son col par le lit du ruisseau (côté intérieur). */
  shortcut: [0.415, 0.527] as TRange,
  /** Cour du château : centre (t) ; les portes sont à ±CHATEAU_GATE_OFFSET m. */
  chateau: 0.879,
} as const;

/** Marmite de Géants : centre à cette distance (m) après la fin du grand tremplin ; rayon de la vasque. */
export const MARMITE_OFFSET = 12;
export const MARMITE_RADIUS = 6.5;
/** Cascade de la haute falaise (côté droit), longée par le vol : distance (m) après le centre de la Marmite. */
export const GREAT_FALL_OFFSET = 34;
export const CHATEAU_GATE_OFFSET = 26;
/** Demi-ouverture des porches du château (goulet, m). */
export const CHATEAU_GATE_HALF = 7.5;

/**
 * Relief (heightfield du décor). Plateau vellave à PLATEAU_Y (± collines), butte du bourg et du
 * château centrée en TOWN_HILL. Le long de la piste : replat de `terrace` m au-delà du mur (même
 * hauteur que la chaussée), puis talus/falaise sur `slope` m jusqu'au terrain naturel.
 */
export const PLATEAU_Y = 27;
export const TOWN_HILL = { x: -60, z: -40, height: 12, radius: 180 } as const;
/** Échancrure au nord de la ligne droite de la Marmite : le château se voit depuis les gorges. */
export const CHATEAU_NOTCH = { x: -50, z: -252, depth: 15, radius: 70 } as const;
export const TERRAIN_PROFILE = {
  town: { terrace: 16, slope: 40 },
  woods: { terrace: 5, slope: 22 },
  gorge: { terrace: 13, slope: 12 },
  climb: { terrace: 8, slope: 30 },
} as const;

/**
 * Modulateurs de surface (GroundHit.grip / speedMult).
 * NB : à factoriser dans physics/tuning.ts (propriété agent-engine-dev) — cf. rapport M3.3.
 * Pavés de Monistrol : grip légèrement réduit mais agréable (granit sec), pas de perte de vitesse.
 */
export const SURF_PAVED = { grip: 0.92, speedMult: 1 } as const;
/**
 * Bitume (hors centre ancien) : route normale — surface 'road', aucun modulateur (grip et vmax = 1,
 * hors bonus des virages relevés).
 */
export const SURF_ASPHALT = { grip: 1, speedMult: 1 } as const;

/**
 * Centre ancien pavé, en t (traverse la ligne) : de l'approche de la cour du château (porche amont à
 * t ≈ 0.862) jusqu'au dos-d'âne pavé des ruelles (t 0.11, inclus). Hors de cet intervalle : bitume.
 * La frontière physique (sampleGround) est exactement ces deux bornes ; le visuel y pose une bordure
 * de granit et un fondu de texture de ±SURF_FADE / 2 m.
 */
export const MONISTROL_COBBLE_RANGE: TRange = [0.845, 1.12];
/** Largeur (m) du fondu visuel pavé ↔ bitume, centré sur la bordure. */
export const SURF_FADE = 2.5;

/** Vrai si l'abscisse relative t ∈ [0, 1) est dans le centre ancien pavé. */
export function isCobbleT(t: number): boolean {
  return inRange(t, MONISTROL_COBBLE_RANGE);
}

/** Lit du ruisseau (raccourci) et fond de la Marmite : eau peu profonde. */
export const SURF_STREAMBED = { grip: 0.7, speedMult: 0.6 } as const;
