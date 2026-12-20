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
import { DARK, PartBuilder, SKIN } from './builder';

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
  | 'highForehead';
export type Glasses = 'round' | 'rect' | 'thin' | 'sun';
export type Collar = 'tie' | 'open' | 'mao' | 'blouse';

export interface DriverSpec {
  hair: number;
  hairStyle: HairStyle;
  /** Asymétrie de la frange / raie (rad, signe = côté). */
  hairTilt?: number;
  glasses?: Glasses;
  /** Couleur de la monture (défaut selon le modèle de lunettes). */
  glassesColor?: number;
  /** Couleur de la veste si elle diffère de `CharacterDef.colors.driver` (la palette du parti reste sur le kart). */
  suit?: number;
  /** Couleur de la chemise / du haut sous la veste. */
  shirt: number;
  collar: Collar;
  tie?: number;
  /** Couleur du pantalon (défaut : gris anthracite). */
  trousers?: number;
  /** Carrure (largeur du torse), 1 = standard. */
  build?: number;
  /** Les mains forment un losange devant le buste au lieu de tenir le volant. */
  handsDiamond?: boolean;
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
  // Torse + bassin
  b.add(new THREE.CapsuleGeometry(0.2, 0.18, 3, 8), suit, 0, 0.27, 0, 0, 0, 0, w, 1, 0.85);
  // Jambes vers les pédales
  for (const sx of [-0.1, 0.1]) {
    b.limb(spec.trousers ?? TROUSERS, 0.07, sx, 0.04, 0.05, sx * 1.2, 0.0, 0.62);
    b.box(DARK, 0.11, 0.1, 0.16, sx * 1.2, 0.02, 0.7);
  }
  // Col / tenue
  switch (spec.collar) {
    case 'tie':
      b.add(new THREE.ConeGeometry(0.09, 0.22, 3), spec.shirt, 0, 0.42, 0.155, Math.PI, 0, 0, 1, 1, 0.3);
      b.box(spec.tie ?? DARK, 0.045, 0.17, 0.02, 0, 0.39, 0.175);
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
      b.limb(suit, 0.065, s * sh, 0.44, 0, s * 0.16, 0.32, 0.62);
      b.sphere(skin, 0.065, s * 0.16, 0.32, 0.68, 1, 1, 1, 6, 4);
    }
  }
  spec.bodyAccessory?.(b, suit);
}
