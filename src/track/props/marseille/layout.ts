/**
 * Marseille — « Corniche de la Bonne Mère » : tracé (ligne centrale, relief) et géographie compressée.
 *
 * Repère carte : x = est, z = sud (nord vers −z), y vers le haut. Sens de la course depuis t = 0 :
 *  1. Quai des Belges (cap sud) : départ sous l'**ombrière** miroir, la Canebière s'ouvre à gauche.
 *  2. Virage à droite → quai de Rive-Neuve (cap ouest), Vieux-Port et forêt de mâts à droite.
 *  3. Virage à gauche → **montée de la Bonne Mère** : ligne droite en pente, 2 épingles (R 18), point haut
 *     au pied du rocher de **Notre-Dame-de-la-Garde** (≈ 23 m).
 *  4. Descente vers la mer, grande courbe ouverte à droite → **Corniche** (cap nord, mer à gauche) :
 *     **tremplin de vol plané** au-dessus du **Vallon des Auffes** (viaduc), puis pont sur la passe du port
 *     (**petit tremplin**), passage sous la passerelle **MuCEM ↔ fort Saint-Jean**.
 *  5. Virage à droite → **le Panier** (cap est) : boucle en U qui grimpe autour d'un pâté de maisons ;
 *     le **raccourci** est l'escalier qui coupe tout droit (corde z = PANIER.cordZ).
 *  6. Descente vers le port, virage à droite sur le Quai des Belges → arrivée.
 */

export type P3 = readonly [number, number, number];

/** Arc de cercle (degrés, a0 → a1), centre (cx, cz), rampe de hauteur y0 → y1. Point = C + r(cos a, sin a). */
export function arcY(cx: number, cz: number, r: number, a0: number, a1: number, n: number, y0: number, y1 = y0): P3[] {
  const out: P3[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const a = ((a0 + (a1 - a0) * k) * Math.PI) / 180;
    out.push([cx + r * Math.cos(a), y0 + (y1 - y0) * k, cz + r * Math.sin(a)]);
  }
  return out;
}

export const ROAD_HALF_WIDTH = 8.5;
export const WALL_HALF_WIDTH = 11.5;
/** Talus du builder très étroit : le relief (collines, falaises, quais) est modelé par `terrain.ts`. */
export const EMBANKMENT_WIDTH = 1.5;
/** Sol « infini » du builder, caché sous la ville et sous la mer. */
export const BUILDER_GROUND_Y = -8;
/** Niveau de la mer (Vieux-Port, passe, Vallon des Auffes, large). */
export const SEA_Y = -1.2;
/** Fond marin / fond du port (sous l'eau opaque). */
export const SEABED_Y = -5;
/** Sol de la ville basse (quais, Canebière). */
export const CITY_Y = 0.2;

/** Bassin du Vieux-Port (rectangle d'eau). */
export const PORT = { x0: -185, x1: -19, z0: -75, z1: 23 } as const;
/** Passe d'entrée du port, vers la mer (ouest). */
export const CHANNEL = { x0: -400, x1: -185, z0: -55, z1: -15 } as const;
/** Vallon des Auffes : crique sous le viaduc de la Corniche, survolée par la zone de vol plané (`flight.ts`). */
export const AUFFES = { x0: -420, x1: -334, z0: 72, z1: 126 } as const;
/** Trait de côte (x) en fonction de z : la mer est à l'ouest. */
export function coastX(z: number): number {
  return -392 + 9 * Math.sin(z / 41) + 5 * Math.sin(z / 13 + 1.3) - (z > 300 ? (z - 300) * 0.35 : 0);
}

/** Repères (monde XZ). */
export const MARSEILLE = {
  /** Ombrière : centre (x, z), demi-dimensions (travers x, long z), hauteur du toit. */
  ombriere: { x: 0, z: -62, hx: 11, hz: 21, y: 7.5 },
  /** Notre-Dame-de-la-Garde : sommet du rocher (x, z) et altitude du parvis. */
  garde: { x: -86, z: 196, y: 36 },
  /** MuCEM sur la jetée J4 (cube), fort Saint-Jean (rectangle), cathédrale de la Major. */
  mucem: { x: -425, z: -98, half: 22, h: 17 },
  j4: { x0: -460, x1: -384, z0: -140, z1: -60, y: 2.2 },
  fort: { x0: -318, x1: -268, z0: -98, z1: -60, y: 4.5 },
  major: { x: -330, z: -214 },
  /** Église des Réformés au bout de la Canebière. */
  reformes: { x: 330, z: -18 },
  canebiere: { z: -18, x0: 18, x1: 300, half: 16 },
  chateauIf: { x: -640, z: 40 },
  /** Fort Saint-Nicolas (rive sud de la passe). */
  saintNicolas: { x: -250, z: 6 },
} as const;

/** Le Panier : boucle en U au nord de la corde z = cordZ (de x = cordX0 à cordX1), sommet z = topZ. */
export const PANIER = { cordZ: -140, cordX0: -248, cordX1: -112, topZ: -196, legW: -222, legE: -138, yIn: 9, yTop: 12.2, yOut: 7.6 } as const;

const P = PANIER;
const HR = 18; // rayon des épingles de la montée
const QR = 26; // rayon des quarts de virage de la boucle du Panier

export const MARSEILLE_POINTS: ReadonlyArray<P3> = [
  // 1. Quai des Belges, cap sud — t = 0 : ligne de départ (sortie de l'ombrière)
  [0, 0, -40],
  [0, 0, -14],
  [0, 0, 8],
  // 2. Droite vers le quai de Rive-Neuve (cap ouest)
  ...arcY(-30, 8, 30, 0, 90, 4, 0).slice(1),
  [-68, 0, 38],
  [-108, 0, 38],
  [-146, 0, 38],
  // 3. Gauche vers la montée (cap sud)
  ...arcY(-172, 68, 30, 270, 180, 4, 0, 0.6),
  [-202, 2.4, 98],
  [-202, 4.6, 132],
  [-202, 6.6, 166],
  // Épingle 1 (gauche, R 18) puis branche nord, épingle 2 (droite) puis branche sud
  ...arcY(-184, 172, HR, 180, 0, 6, 7.2, 9.8).slice(1),
  [-166, 10.8, 150],
  ...arcY(-148, 132, HR, 180, 360, 6, 11.6, 14.6),
  [-130, 16.2, 160],
  [-130, 19.2, 196],
  // 4. Point haut (pied de la Bonne Mère), droite vers la mer (cap ouest)
  ...arcY(-160, 226, 30, 0, 90, 4, 21.2, 22.6),
  [-198, 22.2, 256],
  [-240, 19.4, 256],
  // Grande courbe ouverte à droite (R 62) vers la Corniche (cap nord)
  ...arcY(-298, 194, 62, 90, 180, 6, 17.2, 13.4).slice(1),
  [-360, 12.4, 160],
  // Vallon des Auffes (viaduc, tremplin de vol plané)
  [-360, 11.6, 132],
  [-360, 11.2, 110],
  [-360, 10.6, 88],
  [-360, 9.2, 56],
  [-360, 7.2, 22],
  // Pont sur la passe du port (petit tremplin), MuCEM / fort Saint-Jean
  [-360, 5.2, -8],
  [-360, 4.6, -36],
  [-360, 4.4, -64],
  [-360, 4.4, -92],
  // 5. Droite vers le Panier (cap est)
  ...arcY(-330, -110, 30, 180, 270, 4, 4.6, 5.6).slice(1),
  [-292, 7.2, P.cordZ],
  // Boucle du Panier (U vers le nord) — la corde est le raccourci des escaliers
  ...arcY(P.legW - QR, P.cordZ - QR, QR, 90, 0, 4, P.yIn, 10.3),
  ...arcY(P.legW + QR, P.topZ + QR, QR, 180, 270, 4, 10.5, P.yTop - 0.2),
  [(P.legW + P.legE) / 2, P.yTop, P.topZ],
  ...arcY(P.legE - QR, P.topZ + QR, QR, 270, 360, 4, P.yTop - 0.2, 10.9),
  ...arcY(P.legE + QR, P.cordZ - QR, QR, 180, 90, 4, 10.75, P.yOut),
  // 6. Descente vers le port, droite sur le Quai des Belges (cap sud)
  [-66, 4.7, P.cordZ],
  [-38, 2.5, P.cordZ],
  ...arcY(-30, -110, 30, 270, 360, 4, 1.2, 0).slice(1),
  [0, 0, -78],
];
