/**
 * Bruxelles — « Rallye de la Grand-Place » : tracé (ligne centrale) et repères monde.
 *
 * Repère carte : x = est, z = sud (le nord est vers −z), y vers le haut. Sens de la course (horaire,
 * nord en haut) : Grand-Place (départ cap nord, pavés) → îlot des Galeries royales Saint-Hubert (la
 * route en fait le tour par l'est ; le raccourci traverse la galerie couverte) → Mont des Arts (montée
 * en paliers vers l'est, petit tremplin sur un palier, jardins en terrasse, carillon) → Place Royale → rond-point
 * Schuman autour du Berlaymont (180° à droite en drift) → descente → arc du Cinquantenaire (portique)
 * → ligne droite de l'Atomium (grand tremplin face aux sphères) → petit centre (rue pavée, friterie,
 * Manneken-Pis au coin) → Grand-Place. Géographie compressée et assumée (docs/research-cities-3.md B2).
 */

export type P3 = readonly [number, number, number];

/** Arc de cercle échantillonné (degrés), centre (cx, cz), à hauteur y : point = C + r(cos a, sin a). */
export function arc(cx: number, cz: number, r: number, a0: number, a1: number, n: number, y = 0): P3[] {
  const out: P3[] = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push([cx + r * Math.cos(a), y, cz + r * Math.sin(a)]);
  }
  return out;
}

/** Hauteur de la ville haute (Place Royale, rond-point Schuman), m au-dessus de la Grand-Place. */
export const UPPER_Y = 6.5;

/** Repères du tracé (monde XZ). */
export const BXL = {
  /** Grand-Place : rectangle pavé (la route la traverse du sud au nord sur x = 0). */
  square: { x0: -40, x1: 40, z0: -62, z1: 48 },
  /** Hôtel de ville (façade ouest de la place, regarde l'est) : centre de la façade. */
  townHall: [-52, -8] as const,
  /** Maison du Roi (en face, côté est). */
  kingHouse: [52, -14] as const,
  /** Galeries royales Saint-Hubert : axe x = galX, de z = galZ0 (sud) à galZ1 (nord). */
  galX: 0,
  galZ0: -84,
  galZ1: -252,
  /** Îlot contourné par la route (est de la galerie). */
  block: [40, -168] as const,
  /** Mont des Arts : montée cap est sur z = montZ, de x0 à x1. */
  montZ: -315,
  montX0: 70,
  montX1: 270,
  /** Carillon (Palais de la Dynastie) au sommet, côté nord de la route. */
  carillon: [215, -345] as const,
  /** Place Royale : église à portique, côté nord. */
  placeRoyale: [310, -352] as const,
  /** Rond-point Schuman : centre (Berlaymont), rayon de la ligne centrale. */
  schuman: [380, -275] as const,
  schumanR: 40,
  /** Arc du Cinquantenaire : la route (cap sud, x = cinqX) passe sous l'arche centrale en z = cinqZ. */
  cinqX: 270,
  cinqZ: -40,
  /** Pied du grand tremplin de l'Atomium (cap sud). */
  rampBigFoot: [270, 62] as const,
  /** Pied du petit tremplin, sur le palier du Mont des Arts (cap est). */
  rampSmallFoot: [152, -315] as const,
  /** Atomium : point au sol sous la sphère basse. */
  atomium: [300, 232] as const,
  /** Petit centre : rue pavée cap ouest sur z = streetZ. */
  streetZ: 150,
  /** Manneken-Pis : coin de rue (côté nord de la rue). */
  manneken: [96, 128] as const,
  /** Palais de Justice (silhouette lointaine, sud-ouest). */
  justice: [-230, 230] as const,
} as const;

/** Profil du Mont des Arts : paliers (x, y) sur z = montZ. */
const MONT: ReadonlyArray<readonly [number, number]> = [
  [80, 0.2],
  [115, 1.9],
  [145, 2.9],
  [170, 3.1],
  [200, 4.6],
  [232, 5.9],
  [262, UPPER_Y],
];

export const BXL_POINTS: ReadonlyArray<P3> = [
  // Grand-Place : ligne de départ (cap nord)
  [0, 0, 0],
  [0, 0, -40],
  // Îlot des Galeries : la route le contourne par l'est (la galerie suit la corde x = 0)
  [1, 0, -62],
  [2, 0, -89],
  [17, 0, -111],
  [50, 0, -131],
  [70, 0, -156],
  [70, 0, -184],
  [50, 0, -209],
  [17, 0, -229],
  [2, 0, -251],
  [0, 0, -275],
  // Droite vers l'est (R 40)
  ...arc(40, -275, 40, 180, 270, 4).slice(1),
  // Mont des Arts : montée en paliers
  ...MONT.map(([x, y]) => [x, y, BXL.montZ] as P3),
  // Place Royale puis rond-point Schuman : 180° à droite autour du Berlaymont
  [300, UPPER_Y, -315],
  [340, UPPER_Y, -315],
  ...arc(BXL.schuman[0], BXL.schuman[1], BXL.schumanR, 270, 450, 8, UPPER_Y),
  // Rue de la Loi (cap ouest) en descente, puis gauche vers le sud (R 40)
  [345, 5.6, -235],
  [310, 3.8, -235],
  ...arc(310, -195, 40, 270, 180, 4).map(([x, , z], i) => [x, 3.4 - i * 0.7, z] as P3).slice(1),
  // Avenue du Cinquantenaire (cap sud), fin de descente, arc puis ligne droite de l'Atomium
  [270, 0.2, -150],
  [270, 0, -110],
  [270, 0, -70],
  [270, 0, -30],
  [270, 0, 10],
  [270, 0, 50],
  [270, 0, 90],
  // Droite vers l'ouest (R 40), face à l'Atomium
  ...arc(230, 110, 40, 0, 90, 4).slice(1),
  // Petit centre : rue pavée cap ouest, légère chicane devant le Manneken-Pis
  [190, 0, 150],
  [150, 0, 150],
  [118, 0, 146],
  [90, 0, 150],
  [60, 0, 152],
  // Droite vers le nord (R 40), retour sur la Grand-Place
  ...arc(40, 112, 40, 90, 180, 4).slice(1),
  [0, 0, 80],
  [0, 0, 40],
];
