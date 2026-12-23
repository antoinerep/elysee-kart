/**
 * Venise — « Gran Premio dei Canali » : tracé (ligne centrale) et repères monde.
 *
 * Repère carte : x = est, z = sud (le nord est vers −z), y vers le haut. Sens de la course :
 * place Saint-Marc (départ cap est, basilique en fond) → Piazzetta (cap sud, campanile à droite, palais
 * des Doges à gauche) → Riva degli Schiavoni (cap est, lagune à droite) : pont de la Paille (pont des
 * Soupirs en vue), pont 2, **grand saut par-dessus le rio**, pont 3 → calli du « petit centre » (cap nord,
 * chicane, campiello et son puits) → rue du nord (cap ouest) avec la boucle autour d'un îlot que coupe
 * le **raccourci** (calle stretta + sottoportego) → **pont du Rialto** (cap ouest, au-dessus du Grand
 * Canal) → fondamenta de la rive ouest (cap sud, **acqua alta** : tronçon au ras de l'eau) → pont de
 * bois (type Accademia, cap est) → place Saint-Marc. Géographie compressée et assumée.
 *
 * Chaque pont est une bosse du profil (y des points de contrôle) + un petit tremplin à la crête.
 */

export type P3 = readonly [number, number, number];
export type XZ = readonly [number, number];

/** Arc de cercle échantillonné (degrés), centre (cx, cz) : point = C + r(cos a, sin a), y = 0. */
export function arc(cx: number, cz: number, r: number, a0: number, a1: number, n: number): P3[] {
  const out: P3[] = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push([cx + r * Math.cos(a), 0, cz + r * Math.sin(a)]);
  }
  return out;
}

/** Hauteur de crête (m) des petits ponts de la Riva et du pont de bois. */
export const BRIDGE_RISE = 1.2;
/** Hauteur de crête (m) du Rialto. */
export const RIALTO_RISE = 3.4;
/** Hauteur (m) de la chaussée inondée (acqua alta) : au ras de l'eau. */
export const FORD_Y = -0.55;

/** Rii (canaux nord-sud coupant la Riva) : abscisse x du milieu, demi-largeur, étendue en z. */
export const RII = [
  { x: 150, kind: 'bridge' as const }, // ponte della Paglia (pont des Soupirs au nord)
  { x: 215, kind: 'bridge' as const },
  { x: 275, kind: 'jump' as const }, // grand saut par-dessus le canal
  { x: 335, kind: 'bridge' as const },
] as const;
export const RIO_HALF = 5.5;
export const RIO_Z0 = -66;
export const RIO_Z1 = 140;

/** Repères (monde XZ). */
export const VENISE = {
  /** Axe de la Riva (z) et de la rue du nord (z). */
  rivaZ: 102,
  northZ: -92,
  /** Campanile : au centre du virage piazza → piazzetta. */
  campanile: [55, 30] as XZ,
  /** Basilique : façade (côté ouest) en x0, coupoles vers l'est. */
  basilica: { x0: 106, x1: 143, z0: -30, z1: 16 },
  /** Palais des Doges : façade ouest sur la Piazzetta, façade sud sur la Riva. */
  doge: { x0: 101, x1: 140, z0: 24, z1: 86 },
  /** Prisons (de l'autre côté du rio du pont des Soupirs). */
  prisons: { x0: 157, x1: 190, z0: 30, z1: 86 },
  /** Bibliothèque (Marciana) à l'ouest de la Piazzetta. */
  library: { x0: 38, x1: 70, z0: 54, z1: 92 },
  /** Colonnes de Saint-Marc et Saint-Théodore (molo). */
  columns: [
    [66, 116],
    [92, 124],
  ] as XZ[],
  /** Place Saint-Marc (dallage) et molo. */
  piazza: { x0: -50, x1: 104, z0: -40, z1: 42 },
  molo: { x0: 28, x1: 116, z0: 40, z1: 128 },
  /** Campiello (petit centre) : centre du puits. */
  campiello: [488, -8] as XZ,
  /** Rialto : centre du pont (crête), cap ouest. */
  rialto: [-60, -195] as XZ,
  /** Pont de bois (Accademia) : crête, cap est. */
  accademia: [-73, 0] as XZ,
  /** Grand saut : pied du tremplin (avant le rio x = 275). */
  jumpFoot: [257, 102] as XZ,
  /** Raccourci : la calle suit z = northZ entre la sortie et l'entrée de la boucle. */
  cordX0: 340,
  cordX1: 192,
  /** Santa Maria della Salute (au sud de l'embouchure) et San Giorgio Maggiore (île, lagune). */
  salute: [-6, 196] as XZ,
  sanGiorgio: [250, 262] as XZ,
} as const;

/** Grand Canal : polyligne (monde XZ) et demi-largeur. Passe sous le Rialto et le pont de bois. */
export const GRAND_CANAL: { pts: ReadonlyArray<XZ>; half: number } = {
  pts: [
    [-24, -560],
    [-48, -270],
    [-58, -195],
    [-78, -60],
    [-74, 0],
    [-56, 60],
    [-20, 115],
    [50, 160],
    [150, 190],
    [420, 205],
  ],
  half: 16,
};

/** Bord de la lagune (au sud de la Riva) : z au-delà duquel c'est l'eau (hors molo). */
export const LAGOON_Z = 117;

/** Profil d'un petit pont centré en x (cap est, z = zc) : 5 points. */
function hump(xc: number, zc: number, rise: number, half = 7, dir = 1): P3[] {
  return [
    [xc - dir * half * 2, 0, zc],
    [xc - dir * half, rise * 0.62, zc],
    [xc, rise, zc],
    [xc + dir * half, rise * 0.62, zc],
    [xc + dir * half * 2, 0, zc],
  ];
}

const Z = VENISE.rivaZ;
const N = VENISE.northZ;

export const VENISE_POINTS: ReadonlyArray<P3> = [
  // Ligne d'arrivée / départ : place Saint-Marc, cap est vers la basilique
  [0, 0, 0],
  [28, 0, 0],
  // Virage à droite autour du campanile (R 30) → Piazzetta (cap sud)
  ...arc(55, 30, 30, -90, 0, 4),
  [85, 0, 52],
  // Virage à gauche (R 30) → Riva degli Schiavoni (cap est)
  ...arc(115, 72, 30, 180, 90, 4),
  [128, 0, Z],
  // Pont de la Paille
  ...hump(150, Z, BRIDGE_RISE),
  [180, 0, Z],
  // Pont 2
  ...hump(215, Z, BRIDGE_RISE),
  [245, 0, Z],
  // Grand saut au-dessus du rio x = 275 (chaussée plate, tremplin + vide)
  [262, 0, Z],
  [275, 0, Z],
  [290, 0, Z],
  [306, 0, Z],
  // Pont 3
  ...hump(335, Z, BRIDGE_RISE),
  [372, 0, Z],
  [410, 0, Z],
  // Virage à gauche (R 30) → calli (cap nord)
  ...arc(435, 72, 30, 90, 0, 4),
  // Petit centre : chicane autour du campiello
  [465, 0, 48],
  [461, 0, 26],
  [450, 0, 8],
  [444, 0, -12],
  [450, 0, -32],
  [461, 0, -48],
  // Virage à gauche (R 30) → rue du nord (cap ouest)
  ...arc(435, -62, 30, 0, -90, 4),
  [405, 0, N],
  [372, 0, N],
  [350, 0, N - 1],
  // Boucle autour de l'îlot (la calle droite z = N est le raccourci)
  [331, 0, N - 15],
  [316, 0, N - 40],
  [294, 0, N - 60],
  [266, 0, N - 67],
  [238, 0, N - 60],
  [216, 0, N - 40],
  [201, 0, N - 15],
  [182, 0, N - 1],
  [158, 0, N],
  [130, 0, N],
  [100, 0, N],
  [76, 0, N],
  // Descente en S vers le Rialto
  [52, 0, N - 4],
  [34, 0, N - 16],
  [25, 0, -132],
  [21, 0, -156],
  [15, 0, -177],
  [3, 0, -191],
  [-12, 0, -195],
  // Rialto (cap ouest)
  [-30, 0, -195],
  [-40, RIALTO_RISE * 0.47, -195],
  [-50, RIALTO_RISE * 0.88, -195],
  [-60, RIALTO_RISE, -195],
  [-70, RIALTO_RISE * 0.88, -195],
  [-80, RIALTO_RISE * 0.47, -195],
  [-90, 0, -195],
  // Virage à gauche (R 22) → fondamenta rive ouest (cap sud)
  ...arc(-90, -173, 22, -90, -180, 4).slice(1),
  [-113, 0, -150],
  [-113, 0, -128],
  // Acqua alta : chaussée au ras de l'eau
  [-113, FORD_Y, -110],
  [-113, FORD_Y, -90],
  [-113, FORD_Y, -70],
  [-113, 0, -50],
  // Virage à gauche (R 22) → pont de bois (cap est)
  ...arc(-91, -22, 22, 180, 90, 4),
  [-82, BRIDGE_RISE * 0.62, 0],
  [-73, BRIDGE_RISE, 0],
  [-64, BRIDGE_RISE * 0.62, 0],
  [-54, 0, 0],
  [-27, 0, 0],
];

/** Canal de décor : ligne brisée (monde XZ) et demi-largeur. */
export interface Canal {
  id: string;
  pts: ReadonlyArray<XZ>;
  half: number;
}

/**
 * Canaux du décor. Le « rio de la ronde » longe l'intérieur du circuit : il est visible depuis les calli, la rue du nord et
 * la descente vers le Rialto. Rien ici ne touche au sol de conduite.
 */
export const CANALS: ReadonlyArray<Canal> = [
  { id: 'grande', ...GRAND_CANAL },
  // le Grand Canal s'élargit jusqu'à la fondamenta de la rive ouest
  { id: 'ouest', pts: [[-72, -158], [-84.5, -128], [-85.5, -58], [-82, -34]], half: 14.6 },
  {
    id: 'ronde',
    pts: [
      [335, 24], [396, 22], [414, 9], [421, -14], [427, -34], [427, -54], [413, -67.5], [345, -68.5], [210, -68.5], [80, -68.5],
      [48, -73], [18.5, -94], [3, -126], [-1, -149], [-14, -165], [-62, -166],
    ],
    half: 9.6,
  },
  ...RII.map((r) => ({ id: `rio${r.x}`, pts: [[r.x, RIO_Z0], [r.x, RIO_Z1]] as XZ[], half: RIO_HALF })),
  // les rii s'élargissent au nord de la Riva : l'eau se voit depuis les ponts
  ...[215, 275, 335].map((x) => ({ id: `large${x}`, pts: [[x, RIO_Z0], [x, 74]] as XZ[], half: 8 })),
];

/** Lagune ouverte : au sud de la Riva et du molo, et anse nord au sommet de la boucle de l'îlot. */
export const LAGOONS: ReadonlyArray<{ x0: number; x1: number; z0: number; z1: number }> = [
  { x0: 115, x1: 446, z0: LAGOON_Z, z1: 900 },
  { x0: 8, x1: 117, z0: 128, z1: 900 },
  { x0: 206, x1: 328, z0: -900, z1: -174.5 },
];

/** Tronçons de canaux à plat : ax, az, dx, dz, 1/l², demi-largeur, puis boîte englobante. Lus des centaines de milliers de fois à la construction. */
const SEG = 10;
const SEGMENTS = Float64Array.from(
  CANALS.flatMap((c) =>
    c.pts.slice(1).flatMap(([bx, bz], i) => {
      const [ax, az] = c.pts[i];
      const [dx, dz] = [bx - ax, bz - az];
      return [ax, az, dx, dz, 1 / (dx * dx + dz * dz || 1), c.half, Math.min(ax, bx), Math.max(ax, bx), Math.min(az, bz), Math.max(az, bz)];
    }),
  ),
);

/** Distance (m) signée au bord de l'eau : négative dans un canal ou la lagune. */
export function waterDist(x: number, z: number): number {
  let best = Infinity;
  for (const r of LAGOONS) {
    const dx = Math.max(r.x0 - x, x - r.x1);
    const dz = Math.max(r.z0 - z, z - r.z1);
    best = Math.min(best, dx > 0 && dz > 0 ? Math.sqrt(dx * dx + dz * dz) : Math.max(dx, dz));
  }
  const S = SEGMENTS;
  for (let i = 0; i < S.length; i += SEG) {
    const reach = best + S[i + 5];
    if (S[i + 6] - x >= reach || x - S[i + 7] >= reach || S[i + 8] - z >= reach || z - S[i + 9] >= reach) continue;
    const px = x - S[i];
    const pz = z - S[i + 1];
    const t = Math.max(0, Math.min(1, (px * S[i + 2] + pz * S[i + 3]) * S[i + 4]));
    const ex = px - S[i + 2] * t;
    const ez = pz - S[i + 3] * t;
    best = Math.min(best, Math.sqrt(ex * ex + ez * ez) - S[i + 5]);
  }
  return best;
}

/** Vrai si (x, z) est dans un canal ou la lagune, marge `m` (m). */
export function inChannel(x: number, z: number, m = 0): boolean {
  return waterDist(x, z) < m;
}

/** Ligne décalée de `off` m (+ = à droite, vu du ciel, z vers le bas), angles en onglet. */
export function offsetLine(pts: ReadonlyArray<XZ>, off: number): XZ[] {
  const n = pts.length;
  const dir = (i: number): XZ => {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const l = Math.hypot(bx - ax, bz - az) || 1;
    return [(bx - ax) / l, (bz - az) / l];
  };
  return pts.map(([x, z], i) => {
    const a = dir(Math.max(0, i - 1));
    const b = dir(Math.min(n - 2, i));
    let nx = -(a[1] + b[1]);
    let nz = a[0] + b[0];
    const l = Math.hypot(nx, nz) || 1;
    nx /= l;
    nz /= l;
    const k = off / Math.max(0.5, nx * -b[1] + nz * b[0]);
    return [x + nx * k, z + nz * k] as const;
  });
}
