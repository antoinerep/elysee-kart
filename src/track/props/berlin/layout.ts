/**
 * Berlin — « Spree Express » : tracé (ligne centrale) et repères monde.
 *
 * Repère carte : x = est, z = sud (le nord est vers −z), y vers le haut. Le circuit tourne dans le
 * sens : Porte de Brandebourg (cap ouest) → Reichstag (droite) → Tiergarten → Großer Stern (gauche,
 * 135°) → Potsdamer Platz (chicane) → Checkpoint Charlie (boucle sud + raccourci en corde) → East Side
 * Gallery (cap est) → Oberbaumbrücke (cap nord, sous le viaduc) → Fernsehturm (gauche) → pont de l'île
 * aux Musées (tremplin) → Unter den Linden → Porte. Géographie compressée et assumée (docs/research-berlin.md).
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
export const BERLIN = {
  /** Porte de Brandebourg : centre (x, z), juste après la ligne (cap ouest). */
  gate: [-16, 0] as const,
  reichstag: [-52, -82] as const,
  /** Großer Stern : centre du rond-point (Colonne de la Victoire). */
  stern: [-330, -125] as const,
  sternR: 45,
  potsdam: [-240, 70] as const,
  /** Checkpoint Charlie : la corde (raccourci) suit z = cordZ de cordX0 à cordX1. */
  cordZ: 200,
  cordX0: -192,
  cordX1: -22,
  checkpointHut: [-107, 194] as const,
  /** East Side Gallery : mur côté nord du tronçon z = 200, de x0 à x1. */
  esg: { z: 200, x0: 8, x1: 250 },
  /** Oberbaumbrücke : route cap nord sur x, viaduc de zSouth à zNorth. */
  oberbaum: { x: 290, zSouth: 166, zNorth: 40 },
  fernsehturm: [254, 36] as const,
  /** Horloge universelle (Weltzeituhr), Alexanderplatz. */
  alexClock: [226, 26] as const,
  /** Berliner Dom (île aux Musées). */
  dom: [112, -66] as const,
  /** Pied du grand tremplin (pont de la Spree, cap ouest). */
  rampFoot: [146, 0] as const,
} as const;

/** La Spree : polyligne (monde XZ) et demi-largeur. Coupe l'Oberbaumbrücke et Unter den Linden. */
export const SPREE: { pts: ReadonlyArray<readonly [number, number]>; half: number } = {
  pts: [
    [760, 118],
    [520, 112],
    [360, 104],
    [290, 100],
    [222, 82],
    [180, 52],
    [160, 24],
    [150, -30],
    [146, -120],
    [150, -260],
    [170, -700],
  ],
  half: 13,
};

export const BERLIN_POINTS: ReadonlyArray<P3> = [
  // Ligne d'arrivée / départ (cap ouest), Porte de Brandebourg juste après
  [0, 0, 0],
  [-50, 0, 0],
  [-95, 0, 0],
  // Virage à droite autour du Reichstag (R 40)
  ...arc(-95, -40, 40, 90, 180, 4).slice(1),
  [-135, 0, -80],
  [-135, 0, -130],
  // Gauche vers le Tiergarten (R 40)
  ...arc(-175, -130, 40, 0, -90, 4).slice(1),
  [-215, 0, -170],
  [-255, 0, -170],
  [-295, 0, -170],
  // Großer Stern : 135° à gauche autour de la Colonne (R 45)
  ...arc(BERLIN.stern[0], BERLIN.stern[1], BERLIN.sternR, -90, -225, 6),
  // Descente vers Potsdamer Platz puis chicane (2 × ~60°, R ≈ 22)
  [-343, 0, -68],
  [-331, 0, -36],
  [-326, 0, 0],
  [-322, 0, 34],
  [-318, 0, 52],
  [-300, 0, 72],
  [-293, 0, 98],
  [-297, 0, 128],
  // Gauche vers l'est (Checkpoint Charlie)
  [-292, 0, 160],
  [-276, 0, 188],
  [-250, 0, 200],
  [-215, 0, 201],
  // Boucle sud autour du bloc (la corde z = 200 est le raccourci)
  [-188, 0, 202],
  [-166, 0, 216],
  [-146, 0, 244],
  [-121, 0, 260],
  [-93, 0, 260],
  [-68, 0, 244],
  [-48, 0, 216],
  [-26, 0, 202],
  [0, 0, 200],
  // East Side Gallery (cap est)
  [50, 0, 200],
  [110, 0, 200],
  [170, 0, 200],
  [220, 0, 200],
  [256, 0, 200],
  // Gauche vers le nord (R 34), Oberbaumbrücke
  ...arc(256, 166, 34, 90, 0, 4).slice(1),
  [290, 0, 130],
  [290, 0, 100],
  [290, 0, 70],
  [290, 0, 36],
  // Gauche autour du Fernsehturm (R 36)
  ...arc(254, 36, 36, 0, -90, 4).slice(1),
  // Pont de la Spree (île aux Musées) puis Unter den Linden (cap ouest)
  [205, 0, 0],
  [150, 0, 0],
  [100, 0, 0],
  [50, 0, 0],
];
