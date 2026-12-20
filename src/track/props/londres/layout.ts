/**
 * Londres — « Thames Tour » : tracé (ligne centrale) et repères monde.
 *
 * Repère carte : x = est, z = sud (le nord est vers −z), y vers le haut. Géographie compressée :
 * la Tamise descend du sud le long de Westminster (x ≈ −40) puis tourne vers l'est (z ≈ −230).
 *
 * Sens de la course : Whitehall (cap sud, départ, Elizabeth Tower droit devant) → gauche sur le
 * pont de Westminster (Parlement à droite, London Eye en face) → South Bank (cap nord, l'Eye à
 * gauche) → droite le long de la Tamise (cap est, The Shard à droite, tremplin du skate-park) →
 * gauche sur **Tower Bridge** (bascules) → gauche dans la City (cap ouest, Gherkin, St Paul) →
 * boucle nord autour d'un square géorgien (la ruelle pavée « mews » est le raccourci) → petit centre
 * (maisons de brique, pubs) → Piccadilly (gauche autour d'Éros) → Whitehall.
 */

export type P3 = readonly [number, number, number];

/** Arc de cercle échantillonné (degrés), centre (cx, cz) : point = C + r(cos a, sin a). */
export function arc(cx: number, cz: number, r: number, a0: number, a1: number, n: number): P3[] {
  const out: P3[] = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push([cx + r * Math.cos(a), 0, cz + r * Math.sin(a)]);
  }
  return out;
}

/** Repères du tracé (monde XZ). */
export const LONDON = {
  /** Elizabeth Tower (Big Ben), au bout de Whitehall, côté sud du pont de Westminster. */
  bigBen: [-90, 36] as const,
  /** Palais de Westminster : rectangle (x0, x1, z0, z1) le long de la rive ouest. */
  parliament: { x0: -124, x1: -82, z0: 52, z1: 198 },
  /** London Eye (moyeu) sur la rive est, plan de la roue nord-sud. */
  eye: [8, -96] as const,
  eyeRadius: 28,
  eyeHub: 32,
  shard: [300, -48] as const,
  gherkin: [338, -452] as const,
  stPaul: [150, -486] as const,
  whiteTower: [340, -290] as const,
  /** Statue (Éros) au centre du virage de Piccadilly. */
  eros: [-95, -305] as const,
  /** Tower Bridge : route cap nord sur x, tours aux z indiqués (centres), profondeur des tours. */
  towerBridge: { x: 440, zSouthTower: -214, zNorthTower: -246, towerDepth: 10 },
  /** Raccourci (mews) : corde z = cordZ entre x0 (entrée, est) et x1 (sortie, ouest). */
  cordZ: -340,
  cordX0: 227,
  cordX1: 57,
  /** Square géorgien (jardin) à l'intérieur de la boucle. */
  square: [142, -368] as const,
  /** Pied du tremplin du skate-park (South Bank, cap est). */
  rampFoot: [214, -150] as const,
} as const;

/** La Tamise : polyligne (monde XZ) et demi-largeur. */
export const THAMES: { pts: ReadonlyArray<readonly [number, number]>; half: number } = {
  pts: [
    [-40, 900],
    [-40, 200],
    [-40, -100],
    [-30, -160],
    [0, -204],
    [60, -228],
    [200, -232],
    [440, -230],
    [700, -222],
    [1200, -200],
  ],
  half: 32,
};

export const LONDON_POINTS: ReadonlyArray<P3> = [
  // Whitehall (cap sud) : ligne de départ, Elizabeth Tower droit devant
  [-130, 0, -220],
  [-130, 0, -170],
  [-130, 0, -120],
  [-130, 0, -70],
  // Gauche (est) vers le pont de Westminster (R 35)
  ...arc(-95, -35, 35, 180, 90, 4),
  // Pont de Westminster (cap est)
  [-60, 0, 0],
  [-20, 0, 0],
  // Gauche (nord) sur la South Bank (R 35)
  ...arc(25, -35, 35, 90, 0, 4),
  [60, 0, -75],
  // Droite (est) le long de la Tamise (R 35)
  ...arc(95, -115, 35, 180, 270, 4),
  [140, 0, -150],
  [190, 0, -150],
  [245, 0, -150],
  [300, 0, -150],
  [355, 0, -150],
  // Gauche (nord) sur Tower Bridge (R 35)
  ...arc(405, -185, 35, 90, 0, 4),
  [440, 0, -215],
  [440, 0, -245],
  [440, 0, -275],
  // Gauche (ouest) dans la City (R 35)
  ...arc(405, -305, 35, 0, -90, 4),
  [360, 0, -340],
  [300, 0, -340],
  // Boucle nord autour du square géorgien (la corde z = −340 est le raccourci)
  [250, 0, -341],
  [223, 0, -342],
  [201, 0, -356],
  [181, 0, -384],
  [156, 0, -400],
  [128, 0, -400],
  [103, 0, -384],
  [83, 0, -356],
  [61, 0, -342],
  [35, 0, -340],
  // Petit centre (cap ouest)
  [-10, 0, -340],
  [-55, 0, -340],
  // Piccadilly : gauche (sud) autour d'Éros (R 35)
  ...arc(-95, -305, 35, -90, -180, 4),
  [-130, 0, -270],
];
