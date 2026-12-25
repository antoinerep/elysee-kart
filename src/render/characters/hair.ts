/**
 * Coiffures décrites UNE fois et dessinées partout pareil : coque 3D (`head.ts`), portrait de la carte et médaillon
 * de la minimap (`ui/portraitHead.ts`). Une coiffure = une ligne d'implantation (angle θ depuis le sommet selon
 * l'azimut φ, 0 = milieu du front, + = droite de l'image vue de face) et un volume autour du crâne.
 * Les coupes plus anciennes (`short`, `side`, `bob`…, partagées avec l'Atelier) restent dans `head.ts` / `portraitHead.ts`.
 * Code de construction uniquement.
 */
import type { HairStyle } from './driver';

export interface HairShape {
  /** Implantation : [φ en degrés, θ en fraction de π], φ croissant ; de 0 à 180 (miroir) ou de −180 à 180. */
  line: readonly (readonly [number, number])[];
  /** Épaisseur de base (fraction du rayon), puis volume en plus au sommet, sur les côtés, à l'arrière. */
  vol: number;
  top?: number;
  side?: number;
  back?: number;
  /** Cheveux longs : tombent droit sous les tempes au lieu d'épouser la mâchoire ; pointes relevées vers l'extérieur. */
  hang?: boolean;
  kick?: number;
  /** Pans lisses qui descendent devant les épaules : longueur (m) sous le centre du crâne. */
  strands?: number;
  /** Ondulation : amplitude et nombre (impair) de vagues autour du crâne. */
  wave?: number;
  freq?: number;
  /** Décalage des mèches en azimut (rad) entre la racine et le sommet : sens du coiffage. */
  sweep?: number;
  /** Mèches peu marquées (cheveux ras). */
  fine?: boolean;
  /** Boucles arrondies sur le pourtour ; `'sides'` : seulement sur les côtés. */
  curls?: boolean | 'sides';
  /** Nattes plaquées : sillons marqués de la racine vers l'arrière. */
  rows?: boolean;
  /** Dessus du crâne nu : les cheveux ne commencent qu'à cet angle depuis le sommet (fraction de π). */
  from?: number;
}

export const HAIR_SHAPES: Readonly<Partial<Record<HairStyle, HairShape>>> = {
  // Très court, front très dégagé.
  thinning: { line: [[0, 0.15], [24, 0.12], [44, 0.18], [60, 0.36], [74, 0.48], [90, 0.53], [130, 0.57], [180, 0.63]], vol: 0.03, side: 0.02, fine: true },
  // Front dégagé, cheveux coiffés en arrière et épais sur les côtés.
  receded: { line: [[0, 0.17], [24, 0.14], [44, 0.2], [60, 0.35], [73, 0.47], [90, 0.54], [130, 0.6], [180, 0.67]], vol: 0.05, top: 0.05, side: 0.07, back: 0.05 },
  // Grand front, petite houppe courte au milieu.
  island: { line: [[0, 0.2], [20, 0.195], [36, 0.15], [50, 0.21], [63, 0.38], [75, 0.48], [90, 0.53], [130, 0.57], [180, 0.63]], vol: 0.035, top: 0.05, side: 0.02, wave: 0.012, freq: 11, fine: true },
  // Tondeuse, tempes un peu dégagées.
  buzz: { line: [[0, 0.24], [26, 0.21], [46, 0.27], [62, 0.41], [76, 0.5], [90, 0.54], [130, 0.57], [180, 0.63]], vol: 0.028, top: 0.015, fine: true },
  // Court, relevé au-dessus d'un front un peu dégagé.
  brushed: { line: [[0, 0.235], [27, 0.205], [46, 0.26], [63, 0.4], [77, 0.51], [90, 0.55], [130, 0.58], [180, 0.65]], vol: 0.045, top: 0.09, wave: 0.02, freq: 13 },
  // Fourni et texturé, petite frange courte.
  thick: { line: [[0, 0.285], [16, 0.265], [32, 0.29], [50, 0.33], [65, 0.43], [77, 0.53], [90, 0.57], [130, 0.6], [180, 0.67]], vol: 0.075, top: 0.12, side: 0.02, wave: 0.02, freq: 13, sweep: 0.25 },
  // Raie sur le côté, dessus coiffé en travers.
  parted: {
    line: [[-180, 0.65], [-130, 0.59], [-90, 0.55], [-77, 0.5], [-62, 0.39], [-42, 0.28], [-15, 0.25], [14, 0.22], [34, 0.19], [48, 0.26], [63, 0.4], [77, 0.51], [90, 0.55], [130, 0.59], [180, 0.65]],
    vol: 0.06, top: 0.1, side: 0.01, wave: 0.012, freq: 9, sweep: 0.7,
  },
  // Grosses vagues rejetées en arrière.
  waves: { line: [[0, 0.25], [18, 0.27], [36, 0.24], [52, 0.3], [66, 0.43], [78, 0.54], [90, 0.6], [130, 0.64], [180, 0.72]], vol: 0.09, top: 0.18, side: 0.06, back: 0.05, wave: 0.065, freq: 7, sweep: 0.4 },
  // Fourni, coiffé en arrière et haut.
  pompadour: { line: [[0, 0.22], [26, 0.2], [46, 0.25], [62, 0.38], [76, 0.49], [90, 0.55], [130, 0.6], [180, 0.69]], vol: 0.06, top: 0.23, side: 0.04, back: 0.06, wave: 0.01, freq: 9, sweep: 0.2 },
  // Volume et longueur, mèche qui retombe d'un côté.
  mane: {
    line: [[-180, 0.75], [-130, 0.68], [-90, 0.585], [-76, 0.52], [-62, 0.4], [-46, 0.31], [-26, 0.29], [-4, 0.25], [16, 0.2], [32, 0.23], [50, 0.3], [64, 0.41], [77, 0.52], [90, 0.585], [130, 0.68], [180, 0.75]],
    vol: 0.1, top: 0.2, side: 0.05, back: 0.08, wave: 0.045, freq: 9, sweep: 0.8,
  },
  // Un peu long, ébouriffé.
  ruffled: { line: [[0, 0.19], [14, 0.22], [30, 0.2], [46, 0.26], [62, 0.4], [76, 0.53], [90, 0.61], [130, 0.66], [180, 0.73]], vol: 0.07, top: 0.06, side: 0.1, back: 0.05, wave: 0.055, freq: 11, sweep: -0.3 },
  // Courts, bouclés et volumineux.
  curly: { line: [[0, 0.28], [16, 0.25], [32, 0.29], [48, 0.32], [62, 0.43], [74, 0.56], [90, 0.64], [130, 0.7], [180, 0.75]], vol: 0.15, top: 0.13, side: 0.09, back: 0.06, wave: 0.085, freq: 9, curls: true, sweep: 0.5 },
  // Très court au féminin, mèche balayée.
  pixie: {
    line: [[-180, 0.67], [-130, 0.61], [-90, 0.58], [-76, 0.53], [-62, 0.42], [-44, 0.345], [-20, 0.32], [4, 0.28], [22, 0.22], [36, 0.24], [52, 0.32], [66, 0.45], [78, 0.54], [90, 0.58], [130, 0.61], [180, 0.67]],
    vol: 0.065, top: 0.09, back: 0.03, wave: 0.022, freq: 11, sweep: 0.8,
  },
  // Carré court qui couvre les oreilles, frange souple sur le côté.
  shortBob: {
    line: [[-180, 0.66], [-90, 0.64], [-66, 0.61], [-54, 0.5], [-42, 0.36], [-20, 0.33], [4, 0.31], [20, 0.26], [32, 0.3], [44, 0.38], [54, 0.5], [66, 0.61], [90, 0.64], [180, 0.66]],
    vol: 0.1, top: 0.1, side: 0.04, hang: true, wave: 0.012, freq: 9, sweep: 0.5,
  },
  // Carré en volume, raie sur le côté, front dégagé, pointes au menton.
  volumeBob: {
    line: [[-180, 0.72], [-90, 0.71], [-62, 0.69], [-53, 0.55], [-42, 0.36], [-26, 0.27], [0, 0.21], [18, 0.17], [32, 0.25], [44, 0.39], [54, 0.58], [63, 0.69], [90, 0.71], [180, 0.72]],
    vol: 0.12, top: 0.12, side: 0.08, hang: true, wave: 0.02, freq: 7, sweep: 0.6,
  },
  // Carré long, mèche sur le côté, pointes relevées vers l'extérieur.
  flip: {
    line: [[-180, 0.745], [-90, 0.745], [-62, 0.72], [-52, 0.55], [-40, 0.38], [-22, 0.31], [2, 0.25], [18, 0.19], [32, 0.26], [44, 0.4], [53, 0.57], [62, 0.72], [90, 0.745], [180, 0.745]],
    vol: 0.08, top: 0.11, side: 0.03, hang: true, kick: 0.22, wave: 0.012, freq: 7, sweep: 0.6,
  },
  // Longs, raie sur le côté, frange balayée qui dégage le front.
  longSwept: {
    line: [[-180, 0.79], [-90, 0.785], [-60, 0.77], [-51, 0.57], [-40, 0.37], [-26, 0.28], [-4, 0.22], [14, 0.17], [28, 0.25], [41, 0.38], [51, 0.57], [60, 0.77], [90, 0.785], [180, 0.79]],
    vol: 0.09, top: 0.1, side: 0.05, hang: true, wave: 0.02, freq: 7, sweep: 0.6,
  },
  // Courts et souples, en volume : grande mèche balayée sur le front, haut des oreilles couvert, nuque longue.
  feathered: {
    line: [[-180, 0.74], [-130, 0.69], [-90, 0.595], [-77, 0.55], [-64, 0.46], [-50, 0.385], [-30, 0.35], [-8, 0.32], [12, 0.275], [27, 0.235], [40, 0.27], [54, 0.36], [67, 0.48], [78, 0.56], [90, 0.595], [130, 0.69], [180, 0.74]],
    vol: 0.09, top: 0.13, side: 0.06, back: 0.06, wave: 0.06, freq: 9, sweep: 0.9,
  },
  // Longs et lisses, raie sur le côté : la mèche retombe vers la droite de l'image, deux pans passent devant les épaules.
  longStraight: {
    line: [[-180, 0.8], [-90, 0.795], [-62, 0.78], [-55, 0.6], [-47, 0.41], [-37, 0.3], [-26, 0.235], [-14, 0.205], [0, 0.225], [14, 0.265], [27, 0.325], [37, 0.42], [46, 0.57], [57, 0.78], [90, 0.795], [180, 0.8]],
    vol: 0.075, top: 0.075, side: 0.06, back: 0.04, hang: true, strands: 0.62, sweep: 0.6,
  },
  // Court et lisse, petite frange droite sur le front, haut des oreilles couvert.
  fringe: { line: [[0, 0.335], [20, 0.33], [38, 0.345], [50, 0.39], [62, 0.46], [74, 0.52], [90, 0.54], [130, 0.62], [180, 0.69]], vol: 0.07, top: 0.13, side: 0.0, back: 0.04, wave: 0.024, freq: 13, sweep: 0.2 },
  // Nattes fines tirées en arrière, front et tempes dégagés.
  cornrows: { line: [[0, 0.225], [24, 0.215], [44, 0.26], [60, 0.37], [74, 0.47], [90, 0.52], [130, 0.6], [180, 0.68]], vol: 0.042, top: 0.02, back: 0.03, rows: true },
  // Couronne de cheveux autour d'un crâne dégarni.
  horseshoe: { line: [[0, 0.2], [44, 0.2], [54, 0.27], [64, 0.42], [76, 0.52], [90, 0.555], [130, 0.6], [180, 0.67]], vol: 0.05, side: 0.05, back: 0.03, wave: 0.014, freq: 11, from: 0.24 },
  // Lissés en arrière, front haut, tempes dégagées.
  slicked: { line: [[0, 0.185], [22, 0.165], [42, 0.195], [58, 0.33], [72, 0.47], [90, 0.545], [130, 0.6], [180, 0.67]], vol: 0.04, top: 0.05, side: 0.015, back: 0.08, wave: 0.008, freq: 13 },
  // Fins, peignés en arrière sur un front haut ; côtés fournis.
  combedBack: { line: [[0, 0.15], [16, 0.135], [32, 0.13], [46, 0.19], [59, 0.35], [72, 0.49], [90, 0.555], [130, 0.62], [180, 0.7]], vol: 0.045, top: 0.05, side: 0.15, back: 0.08, wave: 0.006, freq: 13, sweep: 0.1 },
  // Ras et plaqués, raie basse sur le côté.
  flatParted: {
    line: [[-180, 0.63], [-130, 0.58], [-90, 0.535], [-76, 0.47], [-60, 0.35], [-42, 0.215], [-20, 0.175], [6, 0.155], [28, 0.15], [44, 0.225], [60, 0.36], [76, 0.475], [90, 0.535], [130, 0.58], [180, 0.63]],
    vol: 0.035, top: 0.05, side: 0.015, sweep: 0.9,
  },
  // Haut du crâne nu, côtés courts et nets.
  bareCrown: { line: [[0, 0.24], [46, 0.24], [56, 0.29], [66, 0.42], [77, 0.52], [90, 0.56], [130, 0.6], [180, 0.67]], vol: 0.035, side: 0.02, back: 0.03, fine: true, from: 0.27 },
  // Front haut, boucles en couronne qui couvrent le haut des oreilles.
  ringlets: { line: [[0, 0.225], [18, 0.21], [36, 0.235], [50, 0.31], [63, 0.45], [75, 0.56], [90, 0.615], [130, 0.68], [180, 0.74]], vol: 0.06, top: 0.0, side: 0.17, back: 0.1, wave: 0.07, freq: 11, curls: 'sides', sweep: 0.3 },
  // Longue mèche ramenée en visière sur le front, d'un côté à l'autre, côtés plaqués vers l'arrière.
  swoop: {
    line: [[-180, 0.7], [-130, 0.63], [-90, 0.575], [-77, 0.52], [-64, 0.415], [-50, 0.335], [-30, 0.315], [-8, 0.295], [14, 0.265], [32, 0.235], [47, 0.275], [62, 0.4], [77, 0.52], [90, 0.575], [130, 0.63], [180, 0.7]],
    vol: 0.085, top: 0.17, side: 0.07, back: 0.09, wave: 0.014, freq: 9, sweep: 1.1,
  },
  // Grand front dégagé, cheveux fins et longs qui moussent sur les côtés.
  wispy: { line: [[0, 0.13], [24, 0.11], [42, 0.15], [55, 0.3], [67, 0.47], [79, 0.57], [90, 0.63], [130, 0.71], [180, 0.77]], vol: 0.04, top: 0.03, side: 0.17, back: 0.07, wave: 0.06, freq: 13, fine: true, sweep: 0.2 },
};

const DEG = Math.PI / 180;

/** Implantation θ (rad) à l'azimut φ (rad, −π..π) : courbe d'Hermite passant par les points de `line`. */
export function hairlineAt(h: HairShape, ph: number): number {
  const L = h.line;
  const x = (L[0][0] < 0 ? ph : Math.abs(ph)) / DEG;
  let i = 0;
  while (i < L.length - 2 && x > L[i + 1][0]) i++;
  const slope = (k: number): number => {
    const a = L[Math.max(0, k - 1)];
    const b = L[Math.min(L.length - 1, k + 1)];
    return k === 0 || k === L.length - 1 ? 0 : (b[1] - a[1]) / (b[0] - a[0]);
  };
  const w = L[i + 1][0] - L[i][0];
  const t = Math.min(1, Math.max(0, (x - L[i][0]) / w));
  const t2 = t * t;
  const t3 = t2 * t;
  return Math.PI * ((2 * t3 - 3 * t2 + 1) * L[i][1] + (t3 - 2 * t2 + t) * w * slope(i) + (3 * t2 - 2 * t3) * L[i + 1][1] + (t3 - t2) * w * slope(i + 1));
}

/**
 * Pan devant l'épaule, côté `sx` (−1 ou 1), de haut en bas : [x, y, z, demi-largeur, demi-épaisseur] en m depuis le
 * centre du crâne. Commun à la 3D et au portrait.
 */
export function strandPath(length: number, sx: number, w: number): readonly (readonly [number, number, number, number, number])[] {
  const L = length;
  return [
    [sx * 0.345 * w, -0.08, -0.02, 0.05, 0.11],
    [sx * 0.33 * w, -L * 0.4, 0.05, 0.075, 0.09],
    [sx * 0.285, -L * 0.7, 0.13, 0.085, 0.065],
    [sx * 0.235, -L * 0.92, 0.165, 0.07, 0.045],
    [sx * 0.2, -L, 0.165, 0.02, 0.015],
  ];
}

/** Les cheveux couvrent les oreilles : inutile de les dessiner. */
export function hairCoversEars(style: HairStyle): boolean {
  const h = HAIR_SHAPES[style];
  return style === 'powdered' || (h !== undefined && hairlineAt(h, Math.PI / 2) > 0.6 * Math.PI);
}

/** Épaisseur des cheveux (fraction du rayon) à (θ, φ), affinée près de l'implantation (sauf cheveux longs). */
export function hairVolumeAt(h: HairShape, th: number, ph: number): number {
  const s = Math.sin(th);
  const x = Math.abs(s * Math.sin(ph));
  const z = s * Math.cos(ph);
  const y = Math.cos(th);
  let v = h.vol + (h.top ?? 0) * Math.max(0, y) ** 1.5 + (h.side ?? 0) * x * x + (h.back ?? 0) * Math.max(0, -z);
  if (h.rows) v += 0.02 * Math.abs(Math.sin(11 * ph)) * Math.min(1, 3 * s);
  if (h.wave) v += h.wave * Math.min(1, 3 * s) * Math.sin((h.freq ?? 7) * ph) * Math.sin((h.freq ?? 7) * th + 0.8 * Math.abs(ph));
  const t = th / hairlineAt(h, ph);
  if (h.hang) {
    // Cheveux longs : la racine se pose sur le front, sans jour dessous.
    if (h.strands && y > 0.3) v *= 1 - 0.9 * Math.max(0, (t - 0.7) / 0.3) ** 2;
    if (y < 0) v = (1 + v) / Math.max(0.35, s) - 1;
    if (h.kick) v += h.kick * Math.max(0, (t - 0.8) / 0.2) ** 2 * Math.max(0, -y);
    else if (y < 0) v -= 0.3 * Math.max(0, (t - 0.85) / 0.15) ** 2 * -y; // pointes qui rentrent
    return v;
  }
  // Plancher à l'arrière : les facettes plus larges ne laissent pas passer le crâne.
  return Math.max(0.012 + 0.036 * Math.max(0, -Math.cos(ph)) * Math.min(1, 3 * s), v * (1 - 0.6 * Math.max(0, (t - 0.8) / 0.2) ** 2));
}
