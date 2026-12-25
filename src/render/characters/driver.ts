/**
 * Pilote « bobblehead » low-poly : grosse tête (voir `head.ts` + visage peint `faces.ts`), petit corps.
 * Tous partagent la même morphologie chibi ; on les reconnaît au visage caricatural (traits publics
 * neutres), à la coupe/couleur de cheveux, aux lunettes, à la tenue et à l'accessoire signature
 * (DESIGN §1 garde-fous, §8 style chibi). Ce fichier : fiche `DriverSpec` + corps.
 *
 * Repère du pilote : origine = assise, +Z = avant, Y vers le haut.
 * Repère de la tête : origine = pivot du cou (pour le dodelinement), centre du crâne en (0, HEAD_CY, 0).
 */
import * as THREE from 'three';
import { DARK, FR_BLUE, FR_RED, PartBuilder, SKIN, WHITE } from './builder';

export type HairStyle =
  | 'short'
  | 'side'
  | 'swept'
  | 'sweptFlat'
  | 'bob'
  | 'long'
  | 'tousled'
  | 'wavy'
  | 'shaved'
  | 'receding'
  | 'highForehead'
  | 'crop'
  | 'powdered'
  // Coiffures de `hair.ts` (pilotes seulement ; l'Atelier a sa propre liste, sérialisée par indice).
  | 'thinning'
  | 'receded'
  | 'island'
  | 'buzz'
  | 'brushed'
  | 'thick'
  | 'parted'
  | 'waves'
  | 'pompadour'
  | 'mane'
  | 'ruffled'
  | 'curly'
  | 'pixie'
  | 'shortBob'
  | 'volumeBob'
  | 'flip'
  | 'longSwept'
  | 'longStraight'
  | 'feathered'
  | 'fringe'
  | 'cornrows'
  | 'horseshoe'
  | 'wispy'
  | 'slicked'
  | 'combedBack'
  | 'flatParted'
  | 'bareCrown'
  | 'ringlets'
  | 'swoop';
/** `thin` = rectangulaires fines, `roundThin` = rondes fines. */
export type Glasses = 'round' | 'rect' | 'thin' | 'sun' | 'roundThin';
export type Collar = 'tie' | 'open' | 'mao' | 'blouse' | 'tee' | 'scarf' | 'jabot' | 'bib';
/** Coiffe dessinée en 3D (`head.ts`) et sur les portraits 2D : tricorne galonné, bulle d'astronaute ouverte, bandeau de sport tricolore, chapeau de feutre à large bord. */
export type Hat = 'tricorne' | 'bubble' | 'headband' | 'fedora';

export interface DriverSpec {
  hair: number;
  hairStyle: HairStyle;
  /** Couleur des tempes et des côtés (poivre et sel) ; coiffures de `hair.ts`. */
  hairSide?: number;
  /** Couleur du dessus, là où les cheveux sont clairsemés ; coiffures de `hair.ts`. */
  hairTop?: number;
  /** Asymétrie de la frange / raie (rad, signe = côté). */
  hairTilt?: number;
  glasses?: Glasses;
  /** Lunettes relevées sur le front. */
  glassesUp?: boolean;
  /** Descente des verres (fraction de la demi-hauteur du visage, défaut 0) et taille (défaut 1) ; lunettes `round` et `roundThin`. */
  glassesDrop?: number;
  glassesScale?: number;
  /** Couleur de la monture (défaut selon le modèle de lunettes). */
  glassesColor?: number;
  /** Couleur de la veste si elle diffère de `CharacterDef.colors.driver` (la palette du parti reste sur le kart). */
  suit?: number;
  /** Couleur de la chemise / du haut sous la veste. */
  shirt: number;
  collar: Collar;
  tie?: number;
  /** Cravate de travers (rad). */
  tieTilt?: number;
  /** Manches retroussées : avant-bras nus. */
  rolledSleeves?: boolean;
  hat?: Hat;
  /** Couleur du pantalon (défaut : gris anthracite). */
  trousers?: number;
  /** Carrure (largeur du torse), 1 = standard. */
  build?: number;
  /** Les mains forment un losange devant le buste au lieu de tenir le volant. */
  handsDiamond?: boolean;
  /** Buste plus haut (m) : grande silhouette, visage inchangé. */
  tall?: number;
  /** Main droite levée pour saluer, la gauche tient le volant. */
  wave?: boolean;
  /** Écharpe tricolore en travers du buste (3D et portrait 2D). */
  sash?: boolean;
  /** Micro-cravate au revers (3D et portrait 2D). */
  lapelMic?: boolean;
  /** Accessoire porté par le corps (repère pilote). */
  bodyAccessory?: (b: PartBuilder, suit: number) => void;
  /** Accessoire de tête (repère tête). */
  headAccessory?: (b: PartBuilder) => void;
}

/** Position de l'assise dans le repère châssis (même référentiel que KartModel). */
export const SEAT = { x: 0, y: 0.5, z: -0.32 } as const;
/** Pivot du cou dans le repère pilote. */
export const NECK_Y = 0.55;
export { HEAD_CY, HEAD_R } from './head';

const TROUSERS = 0x24262e;

/** Corps (torse, bras, jambes, mains, tenue, accessoire) dans le repère pilote. */
export function buildDriverBody(b: PartBuilder, spec: DriverSpec, suit: number, skin: number = SKIN): void {
  const w = spec.build ?? 1;
  const up = spec.tall ?? 0;
  // Torse + bassin
  b.add(new THREE.CapsuleGeometry(0.2, 0.18 + up, 3, 8), suit, 0, 0.27 + up / 2, 0, 0, 0, 0, w, 1, 0.85);
  // Jambes vers les pédales
  for (const sx of [-0.1, 0.1]) {
    b.limb(spec.trousers ?? TROUSERS, 0.07, sx, 0.04, 0.05, sx * 1.2, 0.0, 0.62);
    b.box(DARK, 0.11, 0.1, 0.16, sx * 1.2, 0.02, 0.7);
  }
  // Col / tenue, puis épaules et bras : remontés d'un bloc pour un grand buste.
  const lifted = up ? new PartBuilder() : b;
  buildUpperBody(lifted, spec, suit, skin, w, up);
  if (up) {
    const g = lifted.build();
    g.translate(0, up, 0);
    b.addRaw(g);
  }
}

/** Col, cou, bras et accessoire, pour une épaule à 0,44 m ; `up` = hauteur ajoutée ensuite (les mains restent au volant). */
function buildUpperBody(b: PartBuilder, spec: DriverSpec, suit: number, skin: number, w: number, up: number): void {
  switch (spec.collar) {
    case 'tie':
      b.add(new THREE.ConeGeometry(0.09, 0.22, 3), spec.shirt, 0, 0.42, 0.155, Math.PI, 0, 0, 1, 1, 0.3);
      if (spec.tieTilt) {
        // Nœud resté au col, pan qui part de côté.
        const a = spec.tieTilt;
        b.box(spec.tie ?? DARK, 0.065, 0.05, 0.035, 0, 0.475, 0.17, 0, 0, a);
        b.box(spec.tie ?? DARK, 0.06, 0.24, 0.025, Math.sin(a) * 0.13, 0.475 - Math.cos(a) * 0.13, 0.192, 0, 0, a);
      } else b.box(spec.tie ?? DARK, 0.045, 0.17, 0.02, 0, 0.39, 0.175);
      break;
    case 'open':
      b.add(new THREE.ConeGeometry(0.1, 0.24, 3), spec.shirt, 0, 0.42, 0.155, Math.PI, 0, 0, 1, 1, 0.3);
      break;
    case 'mao':
      b.cyl(suit, 0.1, 0.12, 0.08, 8, 0, 0.5, 0.0);
      for (let i = 0; i < 3; i++) b.sphere(DARK, 0.018, 0, 0.42 - i * 0.08, 0.18, 1, 1, 1, 4, 3);
      break;
    case 'blouse':
      b.cyl(spec.shirt, 0.1, 0.12, 0.06, 8, 0, 0.5, 0.0);
      break;
    case 'tee': // encolure ronde, patte à deux boutons
      b.torus(spec.shirt, 0.105, 0.026, 4, 10, 0, 0.485, 0.01, Math.PI / 2);
      b.box(spec.shirt, 0.055, 0.14, 0.02, 0, 0.4, 0.17, -0.12);
      for (const y of [0.43, 0.38]) b.sphere(DARK, 0.011, 0, y, 0.184, 1, 1, 1, 4, 3);
      break;
    case 'scarf': // foulard uni noué, deux pans courts
      b.torus(spec.shirt, 0.115, 0.045, 5, 10, 0, 0.5, 0.02, Math.PI / 2 - 0.15);
      b.sphere(spec.shirt, 0.05, 0.05, 0.46, 0.16, 1, 0.9, 0.8, 6, 4);
      for (const s of [-1, 1]) b.box(spec.shirt, 0.06, 0.13, 0.02, 0.05 + s * 0.035, 0.38, 0.182, -0.1, 0, s * 0.3);
      break;
    case 'bib': // salopette rayée : bavette, bretelles et boutons, sur un t-shirt à la couleur `suit`
      b.torus(suit, 0.105, 0.024, 4, 10, 0, 0.485, 0.01, Math.PI / 2);
      b.box(spec.shirt, 0.25, 0.2, 0.03, 0, 0.29, 0.168, -0.04);
      b.add(new THREE.CapsuleGeometry(0.206, 0.02, 3, 10), spec.shirt, 0, 0.13, 0, 0, 0, 0, w, 0.9, 0.87);
      for (let i = -2; i <= 2; i++) b.box(0xf4f4f4, 0.014, 0.2, 0.01, i * 0.05, 0.29, 0.186, -0.04);
      for (const s of [-1, 1]) {
        b.limb(spec.shirt, 0.026, s * 0.1, 0.37, 0.172, s * 0.12, 0.49, 0.07, 4);
        b.limb(spec.shirt, 0.026, s * 0.12, 0.49, 0.07, s * 0.05, 0.3, -0.17, 4);
        b.sphere(0xf2c14e, 0.02, s * 0.1, 0.365, 0.198, 1, 1, 0.6, 6, 4);
      }
      break;
    case 'jabot': // cravate blanche nouée, plis qui tombent
      b.cyl(spec.shirt, 0.1, 0.12, 0.08, 8, 0, 0.5, 0.0);
      for (let i = 0; i < 3; i++) b.sphere(spec.shirt, 0.055 - i * 0.008, 0, 0.45 - i * 0.055, 0.16 + i * 0.008, 1, 0.75, 0.6, 6, 4);
      break;
  }
  // Cou
  b.cyl(skin, 0.07, 0.08, 0.12, 6, 0, NECK_Y - 0.03, 0);
  // Bras + mains
  const sh = 0.21 * w;
  if (spec.handsDiamond) {
    for (const s of [-1, 1]) {
      b.limb(suit, 0.065, s * sh, 0.44, 0, s * 0.1, 0.34, 0.26);
      b.sphere(skin, 0.06, s * 0.07, 0.36, 0.29, 1, 1, 1, 6, 4);
    }
    // Losange des mains
    b.add(new THREE.TorusGeometry(0.08, 0.024, 4, 4), skin, 0, 0.38, 0.31, 0, 0, Math.PI / 4, 1, 1.25, 1);
  } else {
    for (const s of [-1, 1]) {
      if (spec.rolledSleeves) {
        // Manche jusqu'au coude, revers épais, avant-bras nu.
        const t = 0.45;
        const ex = s * (sh + (0.16 - sh) * t);
        const ey = 0.44 - 0.12 * t;
        const ez = 0.62 * t;
        b.limb(suit, 0.072, s * sh, 0.44, 0, ex, ey, ez);
        b.limb(spec.shirt, 0.086, ex, ey, ez, ex - s * 0.007, ey - 0.012, ez + 0.07, 8);
        b.limb(skin, 0.055, ex, ey, ez, s * 0.16, 0.32, 0.62);
      } else if (spec.wave && s < 0) {
        // Coude écarté, avant-bras levé, paume ouverte vers l'avant.
        b.limb(suit, 0.065, -sh, 0.44, 0, -0.43, 0.42, 0.14);
        b.sphere(suit, 0.065, -0.43, 0.42, 0.14, 1, 1, 1, 6, 4);
        b.limb(suit, 0.062, -0.43, 0.42, 0.14, -0.55, 0.72, 0.2);
        b.limb(0xf4f4f4, 0.055, -0.55, 0.72, 0.2, -0.562, 0.75, 0.206);
        b.sphere(skin, 0.075, -0.585, 0.82, 0.215, 1, 1.1, 0.55, 7, 5);
        for (let i = 0; i < 4; i++) b.limb(skin, 0.02, -0.545 - i * 0.03, 0.87, 0.215, -0.525 - i * 0.05, 0.985 - Math.abs(i - 1.3) * 0.015, 0.22, 4);
        b.limb(skin, 0.022, -0.53, 0.81, 0.215, -0.475, 0.875, 0.22, 4);
        continue;
      } else b.limb(suit, 0.065, s * sh, 0.44, 0, s * 0.16, 0.32 - up, 0.62);
      b.sphere(skin, 0.065, s * 0.16, 0.32 - up, 0.68, 1, 1, 1, 6, 4);
    }
  }
  if (spec.sash) {
    // De l'épaule droite à la hanche gauche, trois bandes jointives, un nœud à la hanche.
    for (const [i, color] of [FR_BLUE, WHITE, FR_RED].entries()) {
      const d = (i - 1) * 0.036;
      b.limb(color, 0.021, -0.17 + d * 0.75, 0.47 + d * 0.65, 0.09, -0.02 + d * 0.75, 0.31 + d * 0.65, 0.203, 4);
      b.limb(color, 0.021, -0.02 + d * 0.75, 0.31 + d * 0.65, 0.203, 0.17 + d * 0.75, 0.13 + d * 0.65, 0.16, 4);
      b.limb(color, 0.02, -0.17 + d * 0.75, 0.47 + d * 0.65, 0.09, -0.04 + d * 0.75, 0.32 + d * 0.65, -0.19, 4);
    }
  }
  if (spec.lapelMic) {
    b.box(0x9aa0aa, 0.05, 0.02, 0.025, 0.11, 0.375, 0.178);
    b.sphere(DARK, 0.026, 0.11, 0.405, 0.186, 1, 1.25, 1, 6, 4);
    b.limb(DARK, 0.007, 0.11, 0.37, 0.182, 0.13, 0.2, 0.165, 3);
  }
  spec.bodyAccessory?.(b, suit);
}
