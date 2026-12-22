/**
 * Repas présidentiel — tracé (ligne centrale) et repères monde.
 *
 * Échelle : les karts sont « miniatures » ; 1 cm réel ≈ 0,6 m de jeu. La nappe (dessus de table) est
 * à y = 0, le parquet de la salle à PARQUET_Y en contrebas.
 *
 * Repère carte : x = est, z = sud (le nord est vers −z). Grande table en U ouverte vers le sud :
 *  - le **haut** du U (table d'honneur, nord, z ∈ [BASE_Z0, BASE_Z1]) où l'hôte préside en bout de table ;
 *  - deux **branches** (est x ∈ [VOID_HALF, TABLE_HALF], ouest symétrique) jusqu'à TIP_Z ;
 *  - entre les branches, le **vide** (x ∈ [−VOID_HALF, VOID_HALF]) qu'on franchit en vol plané.
 *
 * Sens de la course depuis t = 0 (cap est, devant l'hôte) :
 *  1. table d'honneur (départ), virage à droite vers la branche est ;
 *  2. allée extérieure est (cap sud) : bouteille couchée en tunnel, grand détour autour du plateau de
 *     fromages (tache de vin à la corde) — le **raccourci** file tout droit sous la **baguette** —,
 *     assiette plate (le rebord fait tremplin), verre-pilier ;
 *  3. épingle de l'**assiette creuse** (virage relevé) au bout de la branche est ;
 *  4. allée intérieure est (cap nord), virage à gauche puis **vol plané** par-dessus le vide, sous les lustres
 *     (cap ouest-sud-ouest), et grand virage de réception à gauche (R ≈ 62 m) ;
 *  5. allée intérieure ouest (cap sud) : boîtes, pad et flaque de la saucière après la réception ; épingle autour
 *     de la pièce montée ;
 *  6. allée extérieure ouest (cap nord) : serviette pliée en tremplin, slalom, tache de vin, pont-couteau,
 *     seconde assiette plate ; virage à droite vers la table d'honneur.
 */

export type P3 = readonly [number, number, number];
export type P4 = readonly [number, number, number, number];
export type XZ = readonly [number, number];

/** Arc de cercle (degrés) de centre (cx, cz) : point = C + r(cos a, sin a), y = 0, dévers optionnel. */
export function arc(cx: number, cz: number, r: number, a0: number, a1: number, n: number, bank?: number): Array<P3 | P4> {
  const out: Array<P3 | P4> = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    const x = cx + r * Math.cos(a);
    const z = cz + r * Math.sin(a);
    out.push(bank === undefined ? [x, 0, z] : [x, 0, z, bank]);
  }
  return out;
}

/** Hauteur (m) du plateau d'une assiette plate traversée (au-dessus de la nappe). */
export const PLATE_RISE = 0.6;
/** Parquet de la salle (m) : 75 cm de table à l'échelle. */
export const PARQUET_Y = -45;

/** Repères de la table et de la salle. */
export const REPAS = {
  /** Demi-largeur extérieure du U (bord est à +TABLE_HALF). */
  tableHalf: 132,
  /** Demi-largeur du vide entre les branches. */
  voidHalf: 9,
  /** Table d'honneur (haut du U) : bord nord BASE_Z0, bord intérieur BASE_Z1. */
  baseZ0: -245,
  baseZ1: -150,
  /** Bout des branches (sud). */
  tipZ: 245,
  /** Allée de départ (z) et allées des branches (|x|). */
  startZ: -195,
  outerX: 95,
  innerX: 50,
  /** Épingles : centre (|x|, z) et rayon. */
  hairpinX: 72.5,
  hairpinZ: 200,
  hairpinR: 22.5,
  /**
   * Vol au-dessus du vide : z de la traversée en x = 0, cap (degrés vers le sud depuis l'ouest) et pied du
   * tremplin (x). La traversée en biais laisse un virage de réception doux (R ≈ 62 m) jusqu'à l'allée ouest.
   */
  jumpZ: 28,
  jumpDeg: 20,
  jumpFootX: 19,
  /** Début de la réception prévue (≈ 32 m après la lèvre, avant la portée du vol le plus court). */
  landMark: [-20, 37] as XZ,
  /** Raccourci : corde x = shortcutX sous la baguette, entre les z de l'entrée et de la sortie (approx.). */
  shortcutX: 95,
  shortcutZ0: -100,
  shortcutZ1: 50,
  /** Salle : murs à |x| = hallX, z ∈ [hallZ0, hallZ1]. */
  hallX: 330,
  hallZ0: -440,
  hallZ1: 430,
} as const;

const JUMP_A = (REPAS.jumpDeg * Math.PI) / 180;
/** z de la ligne de vol (droite) à l'abscisse x. */
export function jumpLineZ(x: number): number {
  return REPAS.jumpZ - x * Math.tan(JUMP_A);
}
/** Virages qui encadrent le vol : centre z du virage est (R 20) ; rayon et z de fin du virage de réception. */
export const JUMP = (() => {
  const xEast = 30 - 20 * Math.sin(JUMP_A);
  const landR = (REPAS.innerX - REPAS.voidHalf) / (1 - Math.sin(JUMP_A));
  return {
    eastZ: jumpLineZ(xEast) + 20 * Math.cos(JUMP_A),
    landR,
    landZ: jumpLineZ(-REPAS.voidHalf) + landR * Math.cos(JUMP_A),
  } as const;
})();

/** Plateau de service sous le vol : demi-profondeur (z) autour de `jumpZ` (la piste le traverse en biais). */
export const GAP_TRAY_HALF = 17;

/** Assiettes plates traversées par la piste (centre monde) et rayon visuel. */
export const PLATES: ReadonlyArray<{ c: XZ; r: number }> = [
  { c: [95, 100], r: 17 },
  { c: [-95, -110], r: 17 },
];

/** Taches glissantes (vin, sauce) : centre, rayon, sorte. */
export const STAINS: ReadonlyArray<{ c: XZ; r: number; kind: 'wine' | 'sauce' }> = [
  { c: [62, -24], r: 6.5, kind: 'wine' },
  { c: [-53.5, 162], r: 5.5, kind: 'sauce' },
  { c: [-101, -2], r: 6, kind: 'wine' },
];

/** Verres posés sur la piste (piliers solides) : centre, rayon de collision, sorte. */
export const PILLARS: ReadonlyArray<{ c: XZ; r: number; kind: 'wine' | 'flute' }> = [
  { c: [90, 160], r: 1.5, kind: 'wine' },
  { c: [-91, 152], r: 1.4, kind: 'flute' },
  { c: [-46, 150], r: 1.5, kind: 'wine' },
];

/** Tunnel de la bouteille couchée (allée extérieure est) : z de l'entrée et de la sortie. */
export const BOTTLE = { x: 95, z0: -140, z1: -104, r: 12.5 } as const;
/** Pont-couteau (allée extérieure ouest) : z. */
export const KNIFE_BRIDGE = { x: -95, z: 52 } as const;
/** Serviette pliée en tremplin (allée extérieure ouest). */
export const NAPKIN_RAMP: XZ = [-95, 120];

const R = REPAS;
const PR = PLATE_RISE;
const HB = 0.2; // dévers explicite des épingles (assiettes creuses), plafonné à TRACK_BANK_MAX

/** Profil d'une assiette plate (cap ±z) : nappe → plateau → nappe. */
function plate(x: number, zc: number, dir: 1 | -1): P3[] {
  return [
    [x, 0, zc - dir * 24],
    [x, PR * 0.85, zc - dir * 12],
    [x, PR, zc - dir * 4],
    [x, PR, zc + dir * 4],
    [x, PR * 0.85, zc + dir * 12],
    [x, 0, zc + dir * 24],
  ];
}

export const REPAS_POINTS: ReadonlyArray<P3 | P4> = [
  // 1. Table d'honneur : départ cap est, devant l'hôte
  [-20, 0, R.startZ],
  [10, 0, R.startZ],
  [42, 0, R.startZ],
  ...arc(70, -170, 25, -90, 0, 4).slice(0, 5),
  // 2. Allée extérieure est (cap sud) : bouteille-tunnel, slalom, assiette plate
  [95, 0, -140],
  [95, 0, -104],
  // Détour du plateau de fromages (la corde x = 95 est le raccourci sous la baguette)
  [92, 0, -86],
  [82, 0, -68],
  [69, 0, -50],
  [62, 0, -30],
  [63, 0, -10],
  [72, 0, 10],
  [86, 0, 28],
  [94, 0, 46],
  [95, 0, 62],
  ...plate(95, PLATES[0].c[1], 1),
  [95, 0, 150],
  [95, 0, 176],
  // 3. Épingle de l'assiette creuse (virage relevé à droite)
  ...arc(R.hairpinX, R.hairpinZ, R.hairpinR, 0, 180, 6, HB),
  // 4. Allée intérieure est (cap nord) puis virage à gauche vers le saut
  [50, 0, 176],
  [50, 0, 150],
  [50, 0, 120],
  [50, 0, 90],
  [50, 0, 60],
  ...arc(30, JUMP.eastZ, 20, 0, -90 - R.jumpDeg, 5),
  // Vol en biais par-dessus le vide, puis grand virage de réception vers le sud
  [R.jumpFootX - 4, 0, jumpLineZ(R.jumpFootX - 4)],
  [2, 0, jumpLineZ(2)],
  ...arc(-R.innerX + JUMP.landR, JUMP.landZ, JUMP.landR, -90 - R.jumpDeg, -180, 6),
  // 5. Allée intérieure ouest (cap sud)
  [-50, 0, 90],
  [-50, 0, 120],
  [-50, 0, 150],
  [-50, 0, 176],
  // Épingle autour de la pièce montée (virage relevé à droite)
  ...arc(-R.hairpinX, R.hairpinZ, R.hairpinR, 0, 180, 6, HB),
  // 6. Allée extérieure ouest (cap nord) : serviette, slalom, pont-couteau, assiette plate
  [-95, 0, 176],
  [-95, 0, 150],
  [-95, 0, 120],
  [-94, 0, 96],
  [-88, 0, 72],
  [-90, 0, 48],
  [-98, 0, 24],
  [-102, 0, 0],
  [-101, 0, -24],
  [-96, 0, -48],
  [-95, 0, -70],
  ...plate(-95, PLATES[1].c[1], -1),
  [-95, 0, -150],
  ...arc(-70, -170, 25, 180, 270, 4),
  [-45, 0, R.startZ],
];

/** Vrai si (x, z) est sur le dessus de la table en U (marge m vers l'extérieur). */
export function onTable(x: number, z: number, m = 0): boolean {
  const ax = Math.abs(x);
  if (ax > R.tableHalf + m || z < R.baseZ0 - m || z > R.tipZ + m) return false;
  if (z <= R.baseZ1 + m) return true;
  return ax >= R.voidHalf - m;
}
