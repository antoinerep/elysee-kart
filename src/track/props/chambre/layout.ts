/**
 * La Chambre — tracé (ligne centrale) et repères monde (fiche : `docs/circuit-chambre.md`).
 *
 * Échelle des objets : 1 cm réel ≈ 0,6 m de jeu (comme le Repas présidentiel) ; hauteurs des meubles réduites.
 * Repère : x = est, z = sud, y = hauteur. Parquet à y = 0, bureau à y = 12, lit à y = 8.
 *
 * Sens de la course depuis t = 0 (tapis, cap sud) : demi-tour, règle graduée (cap nord), virage de la lampe,
 * slalom du bureau (cap est), vol plané jusqu'au lit, virage de l'oreiller, matelas puis couette en toboggan
 * (cap sud), tour du lit au sol (cap ouest puis nord) avec le passage « Sous le lit » à la corde, étagère (cap
 * ouest), retour au tapis. La piste ne se croise jamais.
 */
export type P3 = readonly [number, number, number];
export type XZ = readonly [number, number];
export interface Box2 {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

/** Hauteurs des surfaces roulantes. */
export const DESK_Y = 12;
export const BED_Y = 8;
export const SHELF_Y = 1;
/** Dessus et dessous du lit-tiroir (personne n'y roule ; le passage secret file dessous). */
export const DRAWER_Y = 7;
export const DRAWER_UNDER_Y = 5.6;

/** Bouts sud du tracé : centre du demi-tour du tapis (z) et allée au pied du lit (z). */
export const RUG_TURN_Z = 100;
export const FLOOR_Z = 101;

/** Emprises des meubles et de la pièce. */
export const DESK: Box2 = { x0: -165, x1: -1, z0: -145, z1: -75 };
export const BED: Box2 = { x0: 37, x1: 175, z0: -145, z1: -72 };
export const DRAWER: Box2 = { x0: 37, x1: 148, z0: -72, z1: FLOOR_Z - 12 };
export const SHELF: Box2 = { x0: -70, x1: -17, z0: -71.5, z1: -48.5 };
export const ROOM: Box2 = { x0: -190, x1: 200, z0: -170, z1: 165 };
export const ROOM_H = 130;

/** Axe du vol (z) et abscisse du pied du tremplin. */
export const FLY_Z = -120;
export const FLY_FOOT_X = -10;
/** Réapparition après une chute dans le vide : sur le bureau, juste avant le pad d'élan. */
export const FLY_RESPAWN_X = -35;

/** Tremplins ordinaires : pied (monde). */
export const MATTRESS_RAMP: XZ = [160, -78];
export const FOLD_RAMPS: readonly XZ[] = [
  [160, -20],
  [160, 6],
];
export const BOOK_RAMP: XZ = [-22, -60];

/** Partie étroite de l'étagère (x décroissant dans le sens de la course) et demi-largeur roulante. */
export const NARROW = { x0: -67, x1: -37, half: 5.5 } as const;
/** Oreiller : zone molle à l'extérieur du virage (latéral − = gauche), en fraction du virage R 30. */
export const PILLOW = { c: [130, -90] as XZ, r: 30, a0: -67, a1: -22, latIn: -2 } as const;

/** Piliers solides : crayons, pile de cahiers, serre-livres. */
export const PILLARS: ReadonlyArray<{ c: XZ; y: number; r: number; kind: 'pencils' | 'notebooks' | 'bookend' }> = [
  { c: [-95, -118.2], y: DESK_Y, r: 1.5, kind: 'pencils' },
  { c: [-61, -123.6], y: DESK_Y, r: 1.6, kind: 'notebooks' },
  { c: [-56, -52.5], y: SHELF_Y, r: 1.5, kind: 'bookend' },
  { c: [-56, -67.5], y: SHELF_Y, r: 1.5, kind: 'bookend' },
  { c: [-64, -52.5], y: SHELF_Y, r: 1.5, kind: 'bookend' },
  { c: [-64, -67.5], y: SHELF_Y, r: 1.5, kind: 'bookend' },
];

/**
 * Passage secret : courbe douce sous le lit-tiroir, de bord de route à bord de route (points de Bézier). Tout droit,
 * l'entrée est trop en travers de la route : le gain mesuré tombe à 0,07 s.
 */
export const SECRET = {
  from: [125, FLOOR_Z - 9] as XZ,
  c1: [85, FLOOR_Z - 29] as XZ,
  c2: [48, 25] as XZ,
  to: [34, -20] as XZ,
  half: 4,
} as const;

/** Arc de cercle (degrés, centre cx cz) à hauteur constante ; `n` segments, extrémités comprises. */
function arc(cx: number, cz: number, r: number, a0: number, a1: number, n: number, y: number): P3[] {
  const out: P3[] = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push([cx + r * Math.cos(a), y, cz + r * Math.sin(a)]);
  }
  return out;
}

export const CHAMBRE_POINTS: readonly P3[] = [
  // 1. Tapis : départ cap sud, demi-tour à droite (R 25)
  [-100, 0, 5],
  [-100, 0, 35],
  [-100, 0, 68],
  ...arc(-125, RUG_TURN_Z, 25, 0, 180, 8, 0),
  [-150, 0, 72],
  // 2. La règle : 11 %, cap nord
  [-150, 0, 45],
  [-150, 0.5, 35],
  [-150, 6, -15],
  [-150, 11.5, -65],
  [-150, DESK_Y, -75],
  // 3. Virage de la lampe (R 30), cap est
  ...arc(-120, -90, 30, 180, 270, 4, DESK_Y),
  // 4. Slalom du bureau
  [-112, DESK_Y, -121],
  [-103.5, DESK_Y, -123.1],
  [-95, DESK_Y, -124],
  [-86.5, DESK_Y, -122.8],
  [-78, DESK_Y, FLY_Z],
  [-69.5, DESK_Y, -117.2],
  [-61, DESK_Y, -116],
  [-52.5, DESK_Y, -116.9],
  [-44, DESK_Y, -119],
  [-34, DESK_Y, FLY_Z],
  [-24, DESK_Y, FLY_Z],
  [-10, DESK_Y, FLY_Z],
  [-1, DESK_Y, FLY_Z],
  // 5. Le vide, puis le lit
  [18, 10, FLY_Z],
  [37, BED_Y, FLY_Z],
  [48, BED_Y, FLY_Z],
  [80, BED_Y, FLY_Z],
  [108, BED_Y, FLY_Z],
  // 6. Virage de l'oreiller (R 30), cap sud
  ...arc(130, -90, 30, -90, 0, 4, BED_Y),
  // 7. Matelas, couette en toboggan (9,5 %)
  [160, BED_Y, -72],
  [160, 7.6, -62],
  [160, 4, -24],
  [160, 0.4, 14],
  [160, 0, 26],
  // 8. Tour du lit au sol
  [160, 0, 46],
  ...arc(130, FLOOR_Z - 30, 30, 0, 90, 4, 0),
  [106, 0, FLOOR_Z],
  [80, 0, FLOOR_Z],
  ...arc(55, FLOOR_Z - 30, 30, 90, 180, 4, 0),
  [25, 0, 35],
  [25, 0, 0],
  ...arc(-5, -30, 30, 0, -90, 4, 0),
  // 9. L'étagère couchée
  [-10, 0.25, -60],
  [-17, 0.9, -60],
  [-21, SHELF_Y, -60],
  [-37, SHELF_Y, -60],
  [-55, SHELF_Y, -60],
  [-63, SHELF_Y, -60],
  // 10. Retour au tapis (R 30), cap sud
  [-70, 0.4, -60],
  ...arc(-70, -30, 30, 247.5, 180, 3, 0),
];

/** Raccourci fou « La règle sur le slime » : au pied du demi-tour du tapis (DESIGN §7.0.2). */
export const CHAMBRE_HARD = {
  name: 'La règle sur le slime',
  kind: 'trap',
  points: [[-106, 66], [-112, 74], [-125, 78], [-138, 74], [-144, 66]],
  halfWidth: 5,
  fail: [7, 38],
  back: 30,
} as const;
