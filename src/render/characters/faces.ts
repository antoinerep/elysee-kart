/**
 * Visages caricaturaux procéduraux des 45 pilotes (style cartoon « bobblehead » affectueux).
 *
 * - `FACE_SPECS` : traits PUBLICS et NEUTRES uniquement (forme du visage, teint, yeux, sourcils, bouche,
 *   rides d'expression, barbe) ; on exagère gentiment le trait le plus reconnaissable, jamais de déformation
 *   humiliante, rien sur l'origine, la religion ou la santé (DESIGN §1). Trait inconnu ⇒ valeur neutre.
 * - `paintFace` : peint un visage (une expression) sur un contexte 2D — aucune image externe.
 * - `faceAtlas(id)` : atlas 3 expressions côte à côte (neutre | rire | aïe), peint UNE fois par pilote
 *   et mis en cache ; repli `DataTexture` couleur peau quand il n'y a pas de canvas (Node/tests).
 * - `FaceRig` : matériau par instance dont la texture partage la source de l'atlas ; changer d'expression
 *   = décaler l'UV (`offset.x`), aucun repaint ni ré-upload.
 *
 * Code de construction (hors boucle chaude) sauf `FaceRig.setExpression` (sans allocation).
 */
import * as THREE from 'three';
import { dropPixels } from '../../core/trackMemory';
import { characterGradient } from './builder';
import { customLook, onCustomLookChange } from './customLooks';

export type FaceExpression = 'neutral' | 'laugh' | 'ouch';
export const FACE_EXPRESSIONS: readonly FaceExpression[] = ['neutral', 'laugh', 'ouch'];
/** Taille (px) d'une case d'expression ; l'atlas fait 3 cases de large. */
export const FACE_FRAME = 256;
/** Demi-largeur du visage dans la case (fraction de case par unité de sphère). */
export const FACE_UV_SCALE = 0.46;

export type EyeShape = 'round' | 'almond' | 'hooded' | 'smiling';
/** `halfSmile` : lèvres closes, un coin à peine relevé. */
/** `pinched` : petite bouche serrée, coins à peine abaissés. */
export type MouthKind = 'smirk' | 'halfSmile' | 'pinched' | 'smile' | 'grin' | 'subtle' | 'firm' | 'orator' | 'teeth';

export interface HeadShape {
  /** Échelles du crâne (largeur, hauteur, profondeur), 1 = sphère. */
  w: number;
  h: number;
  d: number;
  /** Largeur de la mâchoire au menton (1 = ronde, < 1 = effilée). */
  jaw: number;
  /** Allongement du bas du visage. */
  chin: number;
  /** Relief des pommettes (0..0.15). */
  cheek: number;
  /** Largeur du haut du crâne. */
  crown: number;
}

export interface FaceSpec {
  skin: number;
  shape: HeadShape;
  eyeColor: number;
  eyeSize: number;
  /** Demi-écart des yeux (unités de sphère, ≈ 0.34). */
  eyeGap: number;
  eyeShape: EyeShape;
  browColor: number;
  /** Épaisseur des sourcils (unités de sphère). */
  browThick: number;
  /** Remontée de l'extrémité extérieure (unités de sphère). */
  browTilt: number;
  /** 0..1 : sourcils froncés (bout intérieur abaissé). */
  browFrown: number;
  /** Sourcils plus hauts (unités de sphère, défaut 0). */
  browLift?: number;
  /** Sourcils arqués : milieu relevé (unités de sphère, défaut 0). */
  browArch?: number;
  mouth: MouthKind;
  mouthW: number;
  lip: number;
  /** Nez : largeur / longueur / saillie (1 = standard) ; `ridge` = longue arête partant d'entre les yeux. */
  nose: { w: number; l: number; p: number; ridge?: boolean };
  ears: number;
  /** Rides d'expression (0..1, purement graphiques). */
  lines: {
    smile?: number;
    forehead?: number;
    crow?: number;
    bags?: number;
    /** Arête du nez, plis des paupières, joues pleines vers la mâchoire. */
    bridge?: number;
    lid?: number;
    jowl?: number;
  };
  /** Coin extérieur des yeux abaissé (unités de sphère, défaut 0). */
  eyeDroop?: number;
  /** Paupière supérieure plus basse (0..1, yeux `hooded`). */
  lidDrop?: number;
  /** Léger double menton (0..1). */
  doubleChin?: number;
  blush: number;
  /**
   * Barbe : 'stubble' = ombre de barbe ; 'saltPepper' = barbe courte bicolore (centre foncé, côtés gris) ;
   * 'short' = barbe courte et nette, joues dégagées ;
   * 'collar' = collier : mâchoire et menton, lèvre supérieure rasée ; 'droop' = grosse moustache tombante ;
   * 'trim' = petite moustache courte et taillée ;
   * Atelier : 'moustache' (moustache seule), 'full' (barbe fournie unie).
   */
  beard?: { kind: 'stubble' | 'saltPepper' | 'moustache' | 'full' | 'short' | 'collar' | 'droop' | 'trim'; color: number; color2?: number };
}

const S = (w: number, h: number, d: number, jaw: number, chin: number, cheek: number, crown: number): HeadShape => ({
  w,
  h,
  d,
  jaw,
  chin,
  cheek,
  crown,
});
const NOSE = { w: 1, l: 1, p: 1 };
const LIP = 0xb8625c;

export const FACE_SPECS: Record<string, FaceSpec> = {
  // Carré long blond aux pointes relevées (drivers.ts), grand sourire, yeux clairs.
  lepen: {
    skin: 0xf3cdb0, shape: S(1.04, 1.0, 0.98, 0.9, 1.0, 0.07, 0.96),
    eyeColor: 0x5f8fb8, eyeSize: 1.0, eyeGap: 0.34, eyeShape: 'almond',
    browColor: 0xb08a48, browThick: 0.035, browTilt: 0.05, browFrown: 0,
    mouth: 'grin', mouthW: 1.1, lip: 0xc8636a, nose: NOSE, ears: 0.9,
    lines: { smile: 0.5, crow: 0.3 }, blush: 0.18,
  },
  // Jeune, mâchoire nette, raie impeccable, sourcils dessinés.
  bardella: {
    skin: 0xf0c9a8, shape: S(0.95, 1.02, 0.98, 0.8, 1.03, 0.05, 0.95),
    eyeColor: 0x5a3a22, eyeSize: 1.0, eyeGap: 0.33, eyeShape: 'almond',
    browColor: 0x2a211c, browThick: 0.042, browTilt: 0.09, browFrown: 0,
    mouth: 'smile', mouthW: 0.9, lip: LIP, nose: { w: 0.9, l: 1, p: 1 }, ears: 1,
    lines: {}, blush: 0.1,
  },
  // Visage long rasé de près, yeux clairs derrière des lunettes rondes fines, léger sourire.
  philippe: {
    skin: 0xf0c6a8, shape: S(0.93, 1.1, 0.98, 0.88, 1.05, 0.04, 0.95),
    eyeColor: 0x6a8496, eyeSize: 0.95, eyeGap: 0.32, eyeShape: 'almond',
    browColor: 0x7a6a5c, browThick: 0.03, browTilt: 0.0, browFrown: 0,
    mouth: 'subtle', mouthW: 0.9, lip: LIP, nose: { w: 1, l: 1.15, p: 1.05 }, ears: 1,
    lines: { smile: 0.35, crow: 0.2 }, blush: 0.08,
  },
  // Jeune, grands yeux bruns, sourire.
  attal: {
    skin: 0xf2caa8, shape: S(0.95, 1.0, 0.98, 0.84, 1.0, 0.05, 0.96),
    eyeColor: 0x4a2e1c, eyeSize: 1.08, eyeGap: 0.34, eyeShape: 'round',
    browColor: 0x2b2119, browThick: 0.04, browTilt: 0.06, browFrown: 0,
    mouth: 'smile', mouthW: 0.95, lip: LIP, nose: NOSE, ears: 1,
    lines: {}, blush: 0.12,
  },
  // Visage allongé, sourcils bruns, lunettes rondes foncées (drivers.ts), bouche ferme.
  retailleau: {
    skin: 0xf0c7a6, shape: S(0.94, 1.09, 0.98, 0.86, 1.04, 0.05, 0.95),
    eyeColor: 0x5a4532, eyeSize: 0.92, eyeGap: 0.33, eyeShape: 'almond',
    browColor: 0x6a5644, browThick: 0.042, browTilt: 0.0, browFrown: 0.3,
    mouth: 'firm', mouthW: 0.9, lip: LIP, nose: { w: 1, l: 1.1, p: 1 }, ears: 1,
    lines: { forehead: 0.3, smile: 0.4, crow: 0.3 }, blush: 0.06,
  },
  // Teint hâlé de la Croisette, sourcils bruns, yeux rieurs, sourire tranquille.
  lisnard: {
    skin: 0xe3b089, shape: S(0.93, 1.07, 0.98, 0.88, 1.03, 0.06, 0.95),
    eyeColor: 0x5a3a22, eyeSize: 1.0, eyeGap: 0.33, eyeShape: 'smiling',
    browColor: 0x3f2f24, browThick: 0.045, browTilt: 0.05, browFrown: 0,
    mouth: 'smile', mouthW: 1.1, lip: LIP, nose: NOSE, ears: 1,
    lines: { smile: 0.55, crow: 0.4 }, blush: 0.1,
  },
  // Visage large, sourcils épais, regard vif derrière des lunettes fines (drivers.ts), verbe haut.
  melenchon: {
    skin: 0xf0c4a2, shape: S(1.08, 1.02, 1.0, 0.95, 0.96, 0.09, 0.98),
    eyeColor: 0x5a4a3a, eyeSize: 0.9, eyeGap: 0.34, eyeShape: 'hooded',
    browColor: 0x5f5a56, browThick: 0.052, browTilt: -0.04, browFrown: 0.45,
    mouth: 'orator', mouthW: 1.0, lip: LIP, nose: { w: 1.1, l: 1, p: 1.05 }, ears: 1.05,
    lines: { smile: 0.7, forehead: 0.3 }, blush: 0.15,
  },
  // Visage allongé, yeux gris-bleu, sourcils bruns, barbe de quelques jours poivre et sel.
  glucksmann: {
    skin: 0xf1c9a9, shape: S(0.92, 1.08, 0.98, 0.84, 1.04, 0.05, 0.95),
    eyeColor: 0x6a8aa6, eyeSize: 1.0, eyeGap: 0.33, eyeShape: 'almond',
    browColor: 0x43352b, browThick: 0.046, browTilt: 0.03, browFrown: 0,
    mouth: 'smile', mouthW: 0.9, lip: LIP, nose: { w: 0.95, l: 1.1, p: 1 }, ears: 1,
    lines: { smile: 0.3, crow: 0.2 }, blush: 0.08,
    beard: { kind: 'stubble', color: 0x5a5049 },
  },
  // Visage plein et jovial, sourcils gris foncé, grand sourire, joues roses.
  roussel: {
    skin: 0xf0c4a0, shape: S(1.03, 1.04, 1.0, 0.96, 1.0, 0.08, 0.97),
    eyeColor: 0x4a5a60, eyeSize: 0.95, eyeGap: 0.34, eyeShape: 'smiling',
    browColor: 0x5c5650, browThick: 0.045, browTilt: 0.04, browFrown: 0,
    mouth: 'grin', mouthW: 1.15, lip: LIP, nose: { w: 1.1, l: 1, p: 1 }, ears: 1,
    lines: { smile: 0.5, crow: 0.5 }, blush: 0.26,
  },
  // Visage étroit, grands yeux sombres aux paupières lourdes, front dégarni (coiffure en fer à cheval ;
  // lunettes rectangulaires fines : drivers.ts).
  zemmour: {
    skin: 0xeec4a2, shape: S(0.84, 1.08, 0.97, 0.8, 1.05, 0.04, 0.92),
    eyeColor: 0x3a2618, eyeSize: 1.12, eyeGap: 0.32, eyeShape: 'hooded',
    browColor: 0x2a2624, browThick: 0.036, browTilt: -0.02, browFrown: 0.2,
    mouth: 'firm', mouthW: 0.8, lip: LIP, nose: { w: 0.95, l: 1.1, p: 1.05 }, ears: 1,
    lines: { smile: 0.4, forehead: 0.3, bags: 0.5 }, blush: 0.05,
  },
  // Visage long, sourcils gris, sourire de tribun sous une chevelure blanche.
  villepin: {
    skin: 0xebbd98, shape: S(0.97, 1.1, 0.98, 0.9, 1.04, 0.06, 0.96),
    eyeColor: 0x5b4636, eyeSize: 0.95, eyeGap: 0.33, eyeShape: 'almond',
    browColor: 0x8b8780, browThick: 0.045, browTilt: 0.05, browFrown: 0,
    mouth: 'smile', mouthW: 1.1, lip: LIP, nose: { w: 1, l: 1.1, p: 1.05 }, ears: 1,
    lines: { smile: 0.5, crow: 0.4 }, blush: 0.08,
  },
  // Visage ovale, sourcils bruns, sourire franc sous des lunettes foncées (drivers.ts).
  arthaud: {
    skin: 0xf2cbab, shape: S(0.94, 1.05, 0.98, 0.84, 1.02, 0.06, 0.96),
    eyeColor: 0x5a3a22, eyeSize: 1.0, eyeGap: 0.34, eyeShape: 'smiling',
    browColor: 0x33271f, browThick: 0.036, browTilt: 0.02, browFrown: 0,
    mouth: 'smile', mouthW: 0.95, lip: 0xbf6a6a, nose: { w: 0.9, l: 0.95, p: 0.95 }, ears: 0.9,
    lines: { smile: 0.3, crow: 0.2 }, blush: 0.14,
  },
  // Sourire en coin, yeux bleus, raie sur le côté.
  macron: {
    skin: 0xf2c9a7, shape: S(0.94, 1.03, 0.98, 0.82, 1.0, 0.05, 0.96),
    eyeColor: 0x3f86c8, eyeSize: 1.12, eyeGap: 0.33, eyeShape: 'almond',
    browColor: 0x4a3424, browThick: 0.036, browTilt: 0.1, browFrown: 0,
    mouth: 'smirk', mouthW: 0.95, lip: LIP, nose: { w: 0.95, l: 1.05, p: 1 }, ears: 1.12,
    lines: { crow: 0.3, smile: 0.3 }, blush: 0.1,
  },
  // Visage doux et plein, yeux bleus, sourire discret.
  merkel: {
    skin: 0xf3cfb2, shape: S(1.06, 0.98, 1.0, 0.95, 0.97, 0.06, 0.97),
    eyeColor: 0x5b88b0, eyeSize: 0.95, eyeGap: 0.34, eyeShape: 'hooded',
    browColor: 0x9a7a4e, browThick: 0.026, browTilt: 0.0, browFrown: 0,
    mouth: 'subtle', mouthW: 0.9, lip: 0xc0736c, nose: NOSE, ears: 0.9,
    lines: { smile: 0.5, bags: 0.4 }, blush: 0.12,
  },
  // Crâne presque rasé, barbe courte, très large sourire, carrure de champion.
  riner: {
    skin: 0x7a4b2e, shape: S(1.08, 1.04, 1.0, 1.0, 1.0, 0.08, 0.98),
    eyeColor: 0x2a1a10, eyeSize: 1.0, eyeGap: 0.35, eyeShape: 'smiling',
    browColor: 0x1c1714, browThick: 0.045, browTilt: 0.04, browFrown: 0,
    mouth: 'grin', mouthW: 1.25, lip: 0x8a4a3a, nose: { w: 1.1, l: 1, p: 1 }, ears: 1.05,
    lines: { smile: 0.35 }, blush: 0,
    beard: { kind: 'short', color: 0x1c1714 },
  },
  // Grand front, lunettes rondes foncées (drivers.ts), visage long, sourire.
  merz: {
    skin: 0xf0c8a8, shape: S(0.9, 1.12, 0.98, 0.85, 1.05, 0.04, 0.95),
    eyeColor: 0x6a8fb0, eyeSize: 0.95, eyeGap: 0.32, eyeShape: 'almond',
    browColor: 0x8a7f74, browThick: 0.03, browTilt: 0.02, browFrown: 0.1,
    mouth: 'teeth', mouthW: 1.1, lip: LIP, nose: { w: 1, l: 1.15, p: 1.05 }, ears: 1,
    lines: { forehead: 0.5, smile: 0.4, crow: 0.3 }, blush: 0.08,
  },
  // Visage rond et bonhomme, joues roses, yeux rieurs derrière des lunettes fines arrondies.
  hollande: {
    skin: 0xf3c8a8, shape: S(1.06, 1.02, 1.0, 0.97, 0.98, 0.09, 0.97),
    eyeColor: 0x4a3524, eyeSize: 0.92, eyeGap: 0.33, eyeShape: 'smiling',
    browColor: 0x4a3426, browThick: 0.036, browTilt: 0.0, browFrown: -0.35,
    mouth: 'smile', mouthW: 0.85, lip: LIP, nose: NOSE, ears: 1,
    lines: { smile: 0.35 }, blush: 0.3,
  },
  // Visage fin, rasé, yeux noisette, pattes d’oie, sourire malicieux.
  poutou: {
    skin: 0xecc09a, shape: S(0.93, 1.06, 0.98, 0.84, 1.03, 0.05, 0.95),
    eyeColor: 0x5a4636, eyeSize: 1.0, eyeGap: 0.33, eyeShape: 'smiling',
    browColor: 0x5a4c42, browThick: 0.036, browTilt: 0.03, browFrown: 0,
    mouth: 'smile', mouthW: 1.15, lip: LIP, nose: NOSE, ears: 1,
    lines: { smile: 0.7, crow: 0.5, forehead: 0.2 }, blush: 0.14,
  },
  // Visage rond et doux, yeux noisette derrière des lunettes rectangulaires foncées, sourire net.
  boutin: {
    skin: 0xf5d0b6, shape: S(1.06, 1.0, 1.0, 0.94, 0.98, 0.08, 0.98),
    eyeColor: 0x5f5a3c, eyeSize: 1.02, eyeGap: 0.34, eyeShape: 'almond',
    browColor: 0x4a2e24, browThick: 0.03, browTilt: 0.03, browFrown: 0,
    mouth: 'smile', mouthW: 1.05, lip: 0xcf4f62, nose: NOSE, ears: 0.9,
    lines: { smile: 0.35, crow: 0.25 }, blush: 0.22,
  },
  // Visage long au grand air, sourcils broussailleux, immense sourire.
  lassalle: {
    skin: 0xe6b088, shape: S(0.95, 1.13, 0.99, 0.92, 1.07, 0.07, 0.95),
    eyeColor: 0x4a3a2a, eyeSize: 0.95, eyeGap: 0.33, eyeShape: 'smiling',
    browColor: 0x66605a, browThick: 0.068, browTilt: -0.02, browFrown: 0,
    mouth: 'grin', mouthW: 1.25, lip: LIP, nose: NOSE, ears: 1,
    lines: { smile: 0.7, forehead: 0.35, crow: 0.6 }, blush: 0.16,
  },
  // Visage ovale de conférencier, regard clair et curieux, sourire léger.
  cheminade: {
    skin: 0xf0caac, shape: S(1.0, 1.05, 0.98, 0.92, 1.0, 0.06, 0.97),
    eyeColor: 0x55789a, eyeSize: 1.05, eyeGap: 0.33, eyeShape: 'round',
    browColor: 0xb9b6b0, browThick: 0.044, browTilt: 0.08, browFrown: -0.3,
    mouth: 'smile', mouthW: 0.85, lip: LIP, nose: NOSE, ears: 1,
    lines: { forehead: 0.3, smile: 0.3 }, blush: 0.12,
  },
  // Portrait officiel d'époque : mâchoire carrée, regard gris-bleu, bouche ferme, joues colorées.
  washington: {
    skin: 0xf2c6a6, shape: S(1.0, 1.08, 0.99, 0.98, 1.02, 0.05, 0.96),
    eyeColor: 0x5f7f96, eyeSize: 0.92, eyeGap: 0.33, eyeShape: 'hooded',
    browColor: 0x9a8f80, browThick: 0.04, browTilt: 0.03, browFrown: 0.15,
    mouth: 'firm', mouthW: 0.95, lip: 0xb5605a, nose: NOSE, ears: 0.9,
    lines: { smile: 0.4 }, blush: 0.28,
  },
  // Visage ovale, pommettes hautes, yeux clairs, sourire franc.
  royal: {
    skin: 0xf3ccb0, shape: S(0.96, 1.04, 0.98, 0.84, 1.02, 0.09, 0.96),
    eyeColor: 0x6a7f88, eyeSize: 1.06, eyeGap: 0.34, eyeShape: 'almond',
    browColor: 0x4a3022, browThick: 0.032, browTilt: 0.03, browFrown: -0.25,
    mouth: 'teeth', mouthW: 1.2, lip: 0xc2405c, nose: { w: 0.92, l: 1, p: 0.95 }, ears: 0.9,
    lines: { smile: 0.35, crow: 0.2 }, blush: 0.2,
  },
  // Regard vif, sourcils mobiles et bien dessinés, sourire en coin.
  sarkozy: {
    skin: 0xecc09c, shape: S(0.97, 1.05, 0.98, 0.84, 1.02, 0.06, 0.95),
    eyeColor: 0x4d5a4a, eyeSize: 1.0, eyeGap: 0.33, eyeShape: 'almond',
    browColor: 0x33251c, browThick: 0.052, browTilt: 0.02, browFrown: -0.55,
    mouth: 'smirk', mouthW: 1.05, lip: LIP, nose: { w: 1, l: 1.1, p: 1.05 }, ears: 1.05,
    lines: { smile: 0.4, forehead: 0.2, crow: 0.3 }, blush: 0.12,
  },
  // Visage plein et tranquille, sourcils gris, bons yeux, léger sourire.
  bayrou: {
    skin: 0xefc3a0, shape: S(1.04, 1.03, 1.0, 0.95, 1.0, 0.08, 0.98),
    eyeColor: 0x5a6f7c, eyeSize: 0.95, eyeGap: 0.34, eyeShape: 'smiling',
    browColor: 0x8d8680, browThick: 0.04, browTilt: 0.02, browFrown: -0.2,
    mouth: 'subtle', mouthW: 1.05, lip: LIP, nose: NOSE, ears: 1.1,
    lines: { smile: 0.5, forehead: 0.25, crow: 0.4 }, blush: 0.2,
  },
  // Visage ovale, yeux noisette, sourire net.
  pecresse: {
    skin: 0xf4cfb4, shape: S(0.97, 1.05, 0.98, 0.88, 1.02, 0.06, 0.96),
    eyeColor: 0x6b5a34, eyeSize: 1.02, eyeGap: 0.33, eyeShape: 'almond',
    browColor: 0x9a7440, browThick: 0.034, browTilt: 0.03, browFrown: 0,
    mouth: 'smile', mouthW: 1.05, lip: 0xc95a68, nose: { w: 0.95, l: 1.05, p: 1 }, ears: 0.9,
    lines: { smile: 0.3 }, blush: 0.16,
  },
  // Visage ouvert, rasé de près, yeux bruns rieurs, sourire en coin.
  hamon: {
    skin: 0xefc4a2, shape: S(0.96, 1.05, 0.98, 0.88, 1.01, 0.06, 0.95),
    eyeColor: 0x4a2f1e, eyeSize: 1.05, eyeGap: 0.34, eyeShape: 'smiling',
    browColor: 0x32241b, browThick: 0.048, browTilt: 0.0, browFrown: -0.3,
    mouth: 'smirk', mouthW: 1.15, lip: LIP, nose: NOSE, ears: 1.2,
    lines: { smile: 0.35, crow: 0.3 }, blush: 0.14,
  },
  // Mâchoire nette, yeux plissés, grand sourire.
  dupontaignan: {
    skin: 0xeec4a4, shape: S(0.95, 1.08, 0.98, 0.94, 1.03, 0.04, 0.96),
    eyeColor: 0x5f86a0, eyeSize: 0.98, eyeGap: 0.33, eyeShape: 'smiling',
    browColor: 0x7a6f66, browThick: 0.038, browTilt: 0.02, browFrown: 0,
    mouth: 'teeth', mouthW: 1.2, lip: LIP, nose: { w: 1, l: 1.08, p: 1 }, ears: 1,
    lines: { smile: 0.6, crow: 0.6 }, blush: 0.08,
  },
  // Visage plein et doux, yeux verts, sourcils bruns bien dessinés, sourire franc.
  tondelier: {
    skin: 0xf2c8a9, shape: S(0.98, 1.04, 0.98, 0.9, 1.0, 0.07, 0.96),
    eyeColor: 0x5f8f5a, eyeSize: 1.04, eyeGap: 0.335, eyeShape: 'almond',
    browColor: 0x33221a, browThick: 0.04, browTilt: 0.045, browFrown: 0,
    mouth: 'teeth', mouthW: 1.05, lip: 0xc4646c, nose: NOSE, ears: 1,
    lines: { smile: 0.25 }, blush: 0.2,
  },
  // Visage rond, regard par-dessus des lunettes basses (drivers.ts), sourire discret.
  joly: {
    skin: 0xf2c9ae, shape: S(1.0, 1.02, 0.98, 0.92, 1.0, 0.07, 0.97),
    eyeColor: 0x6f8796, eyeSize: 0.95, eyeGap: 0.335, eyeShape: 'almond',
    browColor: 0xb0905a, browThick: 0.032, browTilt: 0.02, browFrown: 0,
    mouth: 'subtle', mouthW: 1.05, lip: 0xc05f72, nose: NOSE, ears: 1,
    lines: { smile: 0.35, crow: 0.2 }, blush: 0.2,
  },
  // Visage hâlé, yeux clairs, grosse moustache blonde et grise qui tombe.
  bove: {
    skin: 0xe2a57e, shape: S(0.97, 1.1, 0.99, 0.9, 1.03, 0.06, 0.95),
    eyeColor: 0x6d8f9a, eyeSize: 0.92, eyeGap: 0.335, eyeShape: 'hooded',
    browColor: 0x8a7054, browThick: 0.046, browTilt: 0.0, browFrown: 0.12,
    mouth: 'smile', mouthW: 0.9, lip: LIP, nose: { w: 1.1, l: 1.12, p: 1.1 }, ears: 1.05,
    lines: { forehead: 0.4, crow: 0.55 }, blush: 0.22,
    beard: { kind: 'droop', color: 0xb8966a, color2: 0xe8dcc4 },
  },
  // Visage juvénile rasé de près, sourcils épais, yeux bruns.
  besancenot: {
    skin: 0xf0c7a6, shape: S(0.97, 1.03, 0.98, 0.86, 0.99, 0.06, 0.96),
    eyeColor: 0x4a2f1c, eyeSize: 1.06, eyeGap: 0.335, eyeShape: 'round',
    browColor: 0x2c1f17, browThick: 0.054, browTilt: 0.02, browFrown: -0.1,
    mouth: 'smile', mouthW: 0.95, lip: LIP, nose: { w: 0.98, l: 1.02, p: 1 }, ears: 1.2,
    lines: { smile: 0.15 }, blush: 0.2,
  },
  // Visage ovale et doux, yeux bruns, sourire tranquille.
  laguiller: {
    skin: 0xf2ccb0, shape: S(0.98, 1.05, 0.98, 0.88, 1.0, 0.07, 0.96),
    eyeColor: 0x4f3524, eyeSize: 0.96, eyeGap: 0.335, eyeShape: 'round',
    browColor: 0x33251d, browThick: 0.036, browTilt: 0.02, browFrown: -0.1,
    mouth: 'smile', mouthW: 1.0, lip: 0xbf5a5c, nose: NOSE, ears: 0.95,
    lines: { smile: 0.5, crow: 0.35, bags: 0.25 }, blush: 0.12,
  },
  // Visage étroit, sourcils sombres, yeux bruns, sourire retenu.
  cope: {
    skin: 0xecc09e, shape: S(0.92, 1.1, 0.98, 0.84, 1.03, 0.05, 0.95),
    eyeColor: 0x3d2a1c, eyeSize: 0.96, eyeGap: 0.325, eyeShape: 'almond',
    browColor: 0x3d3028, browThick: 0.046, browTilt: -0.02, browFrown: -0.25,
    mouth: 'smile', mouthW: 1.05, lip: LIP, nose: { w: 1, l: 1.15, p: 1.08 }, ears: 1.1,
    lines: { smile: 0.4, forehead: 0.3, crow: 0.25 }, blush: 0.08,
  },
  // Visage plein et bonhomme, collier de barbe, lunettes claires (drivers.ts).
  hue: {
    skin: 0xf0c3a0, shape: S(1.07, 1.02, 1.0, 0.98, 1.0, 0.08, 0.98),
    eyeColor: 0x57707e, eyeSize: 0.96, eyeGap: 0.335, eyeShape: 'smiling',
    browColor: 0x8d8074, browThick: 0.042, browTilt: 0.02, browFrown: -0.3,
    mouth: 'smile', mouthW: 1.0, lip: LIP, nose: { w: 1.08, l: 1, p: 1.05 }, ears: 1.05,
    lines: { smile: 0.4, crow: 0.4 }, blush: 0.26,
    beard: { kind: 'collar', color: 0xa3968a, color2: 0xe6ded2 },
  },
  // Visage ovale, regard droit, sourcils fins, large sourire : proportions naturelles.
  taubira: {
    skin: 0xa86f4a, shape: S(0.99, 1.04, 0.98, 0.9, 1.0, 0.07, 0.97),
    eyeColor: 0x2e1c12, eyeSize: 1.0, eyeGap: 0.335, eyeShape: 'almond',
    browColor: 0x2a1c16, browThick: 0.03, browTilt: -0.02, browFrown: -0.3,
    mouth: 'teeth', mouthW: 1.05, lip: 0x9c4448, nose: NOSE, ears: 0.95,
    lines: { smile: 0.3 }, blush: 0.06,
  },
  // Visage long au teint clair, yeux clairs, sourcils blonds, sourire paisible.
  durif: {
    skin: 0xf0bf9f, shape: S(0.93, 1.1, 0.98, 0.86, 1.04, 0.05, 0.95),
    eyeColor: 0x6b8794, eyeSize: 0.98, eyeGap: 0.33, eyeShape: 'round',
    browColor: 0xb08254, browThick: 0.032, browTilt: 0.0, browFrown: -0.35,
    mouth: 'smile', mouthW: 0.95, lip: 0xc26e62, nose: { w: 1, l: 1.12, p: 1.05 }, ears: 1.05,
    lines: { smile: 0.15 }, blush: 0.24,
  },
  // Visage large, yeux clairs identiques, grand sourire de tribun.
  jmlepen: {
    skin: 0xf1c2a4, shape: S(1.03, 1.09, 1.0, 0.97, 1.04, 0.09, 0.95),
    eyeColor: 0x5f7f96, eyeSize: 0.96, eyeGap: 0.335, eyeShape: 'almond',
    browColor: 0xb5a68f, browThick: 0.046, browTilt: 0.02, browFrown: -0.15,
    mouth: 'teeth', mouthW: 1.15, lip: LIP, nose: { w: 1.12, l: 1.08, p: 1.1 }, ears: 1.1,
    lines: { smile: 0.4 }, blush: 0.2,
  },
  // Lot 6 (docs/pilotes-6.md), d'après photos. Visage plein, petits yeux clairs rieurs derrière des lunettes rondes, sourire franc.
  coluche: {
    skin: 0xefbd9a, shape: S(1.05, 1.05, 1.0, 1.08, 1.0, 0.07, 1.0),
    eyeColor: 0x6b7f86, eyeSize: 0.9, eyeGap: 0.33, eyeShape: 'smiling',
    browColor: 0x3f2e23, browThick: 0.046, browTilt: -0.04, browFrown: -0.2, browLift: 0.03,
    mouth: 'grin', mouthW: 1.0, lip: LIP, nose: { w: 1.18, l: 1.05, p: 1.12 }, ears: 0.95,
    lines: { smile: 0.55, crow: 0.3, bridge: 0.35, jowl: 0.15 }, blush: 0.2,
    beard: { kind: 'stubble', color: 0xa88470 },
  },
  // Sourcils sombres, hauts et arqués, paupières lourdes, visage plein, petite bouche serrée.
  balladur: {
    skin: 0xefb99c, shape: S(1.0, 1.13, 1.0, 1.24, 1.03, 0.03, 0.98),
    eyeColor: 0x3f2c20, eyeSize: 0.92, eyeGap: 0.31, eyeShape: 'hooded', eyeDroop: 0.03, lidDrop: 0.6,
    browColor: 0x241d1a, browThick: 0.085, browTilt: -0.03, browFrown: 0.1, browLift: 0.06, browArch: 0.07,
    mouth: 'pinched', mouthW: 0.72, lip: 0xc0665c, nose: { w: 1.12, l: 1.2, p: 1.2 }, ears: 1.15,
    lines: { smile: 0.55, bags: 0.6, bridge: 0.6, lid: 0.9, jowl: 0.75 }, blush: 0.12,
    doubleChin: 0.8,
  },
  // Visage long, long nez à l'arête droite, poches sous les yeux, petite moustache taillée, grandes oreilles.
  degaulle: {
    skin: 0xecc1a2, shape: S(0.89, 1.21, 1.0, 1.06, 1.07, 0.02, 1.05),
    eyeColor: 0x5b5a50, eyeSize: 0.86, eyeGap: 0.325, eyeShape: 'hooded', eyeDroop: 0.045, lidDrop: 0.2,
    browColor: 0x575049, browThick: 0.055, browTilt: -0.05, browFrown: -0.1, browLift: 0.01,
    mouth: 'halfSmile', mouthW: 0.9, lip: LIP, nose: { w: 1.55, l: 1.8, p: 1.7, ridge: true }, ears: 1.5,
    lines: { smile: 0.7, bags: 0.95, lid: 0.7, jowl: 0.45 }, blush: 0.1,
    beard: { kind: 'trim', color: 0x4a443f, color2: 0xb5afa6 },
  },
  // Visage long et énergique, front haut, mâchoire franche, grand sourire.
  chirac: {
    skin: 0xecbb96, shape: S(0.95, 1.14, 0.99, 1.04, 1.08, 0.04, 1.03),
    eyeColor: 0x5a4a38, eyeSize: 0.92, eyeGap: 0.325, eyeShape: 'smiling',
    browColor: 0x3d2f26, browThick: 0.036, browTilt: -0.02, browFrown: -0.1,
    mouth: 'teeth', mouthW: 1.25, lip: LIP, nose: { w: 1.05, l: 1.15, p: 1.12 }, ears: 1.12,
    lines: { smile: 0.85, crow: 0.45, forehead: 0.25, bridge: 0.65, lid: 0.3 }, blush: 0.12,
  },
  // Tête haute et ovale, crâne dégagé, yeux étroits, sourire poli.
  giscard: {
    skin: 0xf0bd9c, shape: S(0.93, 1.17, 1.02, 0.97, 1.06, 0.03, 1.08),
    eyeColor: 0x54483a, eyeSize: 0.8, eyeGap: 0.3, eyeShape: 'hooded', eyeDroop: 0.025,
    browColor: 0x4d4138, browThick: 0.042, browTilt: -0.05, browFrown: 0.2, browLift: -0.02,
    mouth: 'smile', mouthW: 0.95, lip: 0xb95f58, nose: { w: 1.0, l: 1.15, p: 1.12 }, ears: 1.15,
    lines: { smile: 0.75, crow: 0.45, bridge: 0.65, lid: 0.5, bags: 0.25 }, blush: 0.16,
  },
  // Visage ovale et calme, sourcils bruns, paupières lourdes, lèvres fines, sourire en coin.
  mitterrand: {
    skin: 0xeebd97, shape: S(1.0, 1.08, 1.0, 1.06, 1.0, 0.04, 1.0),
    eyeColor: 0x4a3626, eyeSize: 0.92, eyeGap: 0.325, eyeShape: 'hooded',
    browColor: 0x3a2b22, browThick: 0.05, browTilt: -0.015, browFrown: 0.25, browLift: -0.015,
    mouth: 'halfSmile', mouthW: 0.85, lip: LIP, nose: { w: 1.05, l: 1.12, p: 1.1 }, ears: 1.08,
    lines: { smile: 0.45, bags: 0.45, bridge: 0.65, lid: 0.6, jowl: 0.25 }, blush: 0.08,
  },
  // Teint orangé, yeux plissés, sourcils blonds, bouche en avant : le visage du convive du repas présidentiel.
  trump: {
    skin: 0xf2a864, shape: S(1.08, 1.0, 1.0, 0.95, 0.98, 0.08, 0.95),
    eyeColor: 0x5e7f9a, eyeSize: 0.82, eyeGap: 0.33, eyeShape: 'hooded',
    browColor: 0xe2c27a, browThick: 0.04, browTilt: 0.02, browFrown: 0.35,
    mouth: 'orator', mouthW: 0.85, lip: 0xc97a5e, nose: { w: 1.05, l: 1, p: 1 }, ears: 1.0,
    lines: { forehead: 0.4, bags: 0.4 }, blush: 0.12,
  },
};

export const GENERIC_FACE: FaceSpec = {
  skin: 0xf0c8a0, shape: S(1, 1, 1, 0.88, 1, 0.05, 0.96),
  eyeColor: 0x4a3020, eyeSize: 1, eyeGap: 0.34, eyeShape: 'round',
  browColor: 0x3a2a1e, browThick: 0.035, browTilt: 0.04, browFrown: 0,
  mouth: 'smile', mouthW: 1, lip: LIP, nose: NOSE, ears: 1, lines: {}, blush: 0.12,
};

export function faceSpecFor(id: string): FaceSpec {
  return FACE_SPECS[id] ?? customLook(id)?.face ?? GENERIC_FACE;
}

// ───────────────────────────── Peinture ─────────────────────────────

/** Sous-ensemble de CanvasRenderingContext2D utilisé (permet un faux contexte dans les tests). */
export type FaceCtx = Pick<
  CanvasRenderingContext2D,
  | 'save' | 'restore' | 'beginPath' | 'closePath' | 'moveTo' | 'lineTo' | 'quadraticCurveTo' | 'bezierCurveTo'
  | 'ellipse' | 'arc' | 'fill' | 'stroke' | 'clip' | 'fillRect' | 'translate' | 'rotate'
> & { fillStyle: string | CanvasGradient | CanvasPattern; strokeStyle: string | CanvasGradient | CanvasPattern; lineWidth: number; lineCap: CanvasLineCap; lineJoin: CanvasLineJoin; globalAlpha: number };

function css(hex: number, alpha = 1): string {
  const r = (hex >> 16) & 255;
  const g = (hex >> 8) & 255;
  const b = hex & 255;
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}

/** Mélange deux couleurs hex (t = 0 → a, 1 → b). */
export function mixHex(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** Générateur pseudo-aléatoire déterministe (mêmes visages à chaque lancement). */
function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

/**
 * Peint un visage (repère : unités de la sphère unité vue de face, x à droite de l'image = +X du pilote
 * vu de face, y vers le haut) dans la case [ox, ox + size] × [0, size].
 */
export function paintFace(ctx: FaceCtx, f: FaceSpec, expr: FaceExpression, ox: number, size: number): void {
  const k = size * FACE_UV_SCALE;
  const X = (u: number) => ox + size * 0.5 + u * k;
  const Y = (v: number) => size * 0.5 - v * k;
  const L = (d: number) => d * k;
  const dark = mixHex(f.skin, 0x2a1408, 0.45);
  const line = (alpha: number) => css(mixHex(f.skin, 0x3a1a0c, 0.55), alpha);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ox, 0);
  ctx.lineTo(ox + size, 0);
  ctx.lineTo(ox + size, size);
  ctx.lineTo(ox, size);
  ctx.closePath();
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 1;
  ctx.fillStyle = css(f.skin);
  ctx.fillRect(ox, 0, size, size);

  // Joues
  const blush = f.blush + (expr === 'laugh' ? 0.12 : 0);
  if (blush > 0) {
    ctx.fillStyle = css(0xe8707a, Math.min(0.5, blush));
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(X(s * (f.eyeGap + 0.14)), Y(-0.24), L(0.13), L(0.08), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (f.beard && f.beard.kind !== 'droop') paintBeard(ctx, f, X, Y, L);

  // Rides d'expression
  const mw = 0.24 * f.mouthW;
  const ln = f.lines;
  ctx.lineWidth = L(0.016);
  if (ln.smile) {
    ctx.strokeStyle = line(0.2 + 0.35 * ln.smile);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(X(s * 0.2), Y(-0.2));
      ctx.quadraticCurveTo(X(s * (mw + 0.1)), Y(-0.28), X(s * (mw + 0.07)), Y(-0.4));
      ctx.stroke();
    }
  }
  if (ln.forehead) {
    ctx.strokeStyle = line(0.25 + 0.35 * ln.forehead);
    for (const y of [0.5, 0.6]) {
      ctx.beginPath();
      ctx.moveTo(X(-0.28), Y(y));
      ctx.quadraticCurveTo(X(0), Y(y + 0.04), X(0.28), Y(y));
      ctx.stroke();
    }
  }
  if (ln.crow || expr === 'laugh') {
    ctx.strokeStyle = line(0.2 + 0.3 * (ln.crow ?? 0.4));
    for (const s of [-1, 1]) {
      const x0 = s * (f.eyeGap + 0.15 * f.eyeSize);
      for (const dy of [-0.03, 0.03]) {
        ctx.beginPath();
        ctx.moveTo(X(x0), Y(0.08 + dy * 0.5));
        ctx.lineTo(X(x0 + s * 0.05), Y(0.08 + dy * 1.5));
        ctx.stroke();
      }
    }
  }
  if (ln.bags) {
    ctx.strokeStyle = line(0.25 + 0.4 * ln.bags);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(X(s * f.eyeGap), Y(-0.0), L(0.1 * f.eyeSize), L(0.06), 0, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      if (ln.bags > 0.8) {
        // Poche marquée : creux ombré et second pli.
        ctx.fillStyle = line(0.16);
        ctx.beginPath();
        ctx.ellipse(X(s * (f.eyeGap + 0.01)), Y(-0.045), L(0.125 * f.eyeSize), L(0.062), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(X(s * (f.eyeGap + 0.01)), Y(-0.04), L(0.14 * f.eyeSize), L(0.078), 0, 0.1 * Math.PI, 0.82 * Math.PI);
        ctx.stroke();
      }
    }
  }

  if (ln.bridge && !f.nose.ridge) {
    ctx.strokeStyle = line(0.12 + 0.3 * ln.bridge);
    ctx.lineWidth = L(0.018);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(X(s * 0.1), Y(0.24));
      ctx.quadraticCurveTo(X(s * 0.045), Y(0.14), X(s * 0.062), Y(-0.06));
      ctx.quadraticCurveTo(X(s * 0.12 * f.nose.w), Y(-0.12), X(s * 0.115 * f.nose.w), Y(-0.19));
      ctx.stroke();
    }
  }
  if (ln.lid && expr === 'neutral') {
    ctx.strokeStyle = line(0.2 + 0.35 * ln.lid);
    ctx.lineWidth = L(0.015);
    for (const s of [-1, 1]) {
      const r = 0.128 * f.eyeSize;
      ctx.beginPath();
      ctx.moveTo(X(s * (f.eyeGap - r * 0.95)), Y(0.13));
      ctx.quadraticCurveTo(X(s * f.eyeGap), Y(0.24), X(s * (f.eyeGap + r * 1.2)), Y(0.11 - (f.eyeDroop ?? 0) * 1.3));
      ctx.stroke();
    }
  }
  if (ln.jowl) {
    ctx.strokeStyle = line(0.15 + 0.35 * ln.jowl);
    ctx.lineWidth = L(0.016);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(X(s * (mw + 0.09)), Y(-0.5));
      ctx.quadraticCurveTo(X(s * (mw + 0.14)), Y(-0.62), X(s * (mw + 0.03)), Y(-0.7));
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(X(-0.13), Y(-0.69));
    ctx.quadraticCurveTo(X(0), Y(-0.65), X(0.13), Y(-0.69));
    ctx.stroke();
  }
  paintEyes(ctx, f, expr, X, Y, L, dark);
  paintBrows(ctx, f, expr, X, Y);
  paintMouth(ctx, f, expr, X, Y, L, mw);
  if (f.beard?.kind === 'droop') paintBeard(ctx, f, X, Y, L); // par-dessus la bouche

  if (expr === 'ouch') {
    // Goutte de sueur sur la tempe (lisibilité : « aïe »)
    ctx.fillStyle = css(0x9fd4ff, 0.95);
    ctx.strokeStyle = css(0x2a6fa8);
    ctx.lineWidth = L(0.012);
    ctx.beginPath();
    ctx.moveTo(X(0.66), Y(0.42));
    ctx.quadraticCurveTo(X(0.74), Y(0.28), X(0.7), Y(0.24));
    ctx.quadraticCurveTo(X(0.63), Y(0.22), X(0.62), Y(0.3));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

type Map1 = (v: number) => number;

function paintBeard(ctx: FaceCtx, f: FaceSpec, X: Map1, Y: Map1, L: Map1): void {
  const b = f.beard;
  if (!b) return;
  const lower = () => {
    ctx.beginPath();
    ctx.moveTo(X(-1.05), Y(-0.05));
    ctx.quadraticCurveTo(X(-0.6), Y(-0.25), X(-0.32), Y(-0.3));
    ctx.lineTo(X(-0.22), Y(-0.24));
    ctx.quadraticCurveTo(X(0), Y(-0.19), X(0.22), Y(-0.24));
    ctx.lineTo(X(0.32), Y(-0.3));
    ctx.quadraticCurveTo(X(0.6), Y(-0.25), X(1.05), Y(-0.05));
    ctx.lineTo(X(1.05), Y(-1.1));
    ctx.lineTo(X(-1.05), Y(-1.1));
    ctx.closePath();
  };
  const r = rng(b.color ^ f.skin);
  if (b.kind === 'stubble') {
    ctx.fillStyle = css(b.color, 0.22);
    lower();
    ctx.fill();
    ctx.fillStyle = css(b.color, 0.35);
    for (let i = 0; i < 140; i++) {
      const x = -0.9 + r() * 1.8;
      const y = -0.3 - r() * 0.7;
      ctx.fillRect(X(x), Y(y), L(0.012), L(0.012));
    }
    return;
  }
  if (b.kind === 'short') {
    ctx.fillStyle = css(b.color, 0.7);
    ctx.beginPath();
    ctx.moveTo(X(-1.05), Y(0.1));
    ctx.quadraticCurveTo(X(-0.8), Y(-0.05), X(-0.68), Y(-0.34));
    ctx.quadraticCurveTo(X(-0.5), Y(-0.56), X(-0.38), Y(-0.4));
    ctx.quadraticCurveTo(X(-0.32), Y(-0.24), X(-0.14), Y(-0.25));
    ctx.quadraticCurveTo(X(0), Y(-0.29), X(0.14), Y(-0.25));
    ctx.quadraticCurveTo(X(0.32), Y(-0.24), X(0.38), Y(-0.4));
    ctx.quadraticCurveTo(X(0.5), Y(-0.56), X(0.68), Y(-0.34));
    ctx.quadraticCurveTo(X(0.8), Y(-0.05), X(1.05), Y(0.1));
    ctx.lineTo(X(1.05), Y(-1.1));
    ctx.lineTo(X(-1.05), Y(-1.1));
    ctx.closePath();
    ctx.fill();
    return;
  }
  if (b.kind === 'collar') {
    // Bord haut : favori, joue, puis autour de la bouche ; tout ce qui est dessous est barbu.
    ctx.fillStyle = css(b.color, 0.97);
    ctx.beginPath();
    ctx.moveTo(X(-1.05), Y(0.14));
    ctx.quadraticCurveTo(X(-0.8), Y(-0.02), X(-0.7), Y(-0.36));
    ctx.quadraticCurveTo(X(-0.58), Y(-0.64), X(-0.3), Y(-0.63));
    ctx.quadraticCurveTo(X(0), Y(-0.58), X(0.3), Y(-0.63));
    ctx.quadraticCurveTo(X(0.58), Y(-0.64), X(0.7), Y(-0.36));
    ctx.quadraticCurveTo(X(0.8), Y(-0.02), X(1.05), Y(0.14));
    ctx.lineTo(X(1.05), Y(-1.1));
    ctx.lineTo(X(-1.05), Y(-1.1));
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = L(0.014);
    for (let i = 0; i < 90; i++) {
      const x = -0.8 + r() * 1.6;
      const y = -0.67 - r() * 0.3 + Math.max(0, Math.abs(x) - 0.55) * 1.2;
      ctx.strokeStyle = css(r() < 0.6 ? (b.color2 ?? 0xffffff) : mixHex(b.color, 0x3a3028, 0.4), 0.6);
      ctx.beginPath();
      ctx.moveTo(X(x), Y(y));
      ctx.lineTo(X(x * 0.97), Y(y - 0.05));
      ctx.stroke();
    }
    return;
  }
  if (b.kind === 'droop') {
    // Deux gros pans qui passent les coins de la bouche et tombent vers la mâchoire.
    for (const s of [-1, 1]) {
      ctx.fillStyle = css(b.color);
      ctx.beginPath();
      ctx.moveTo(X(-s * 0.01), Y(-0.25));
      ctx.quadraticCurveTo(X(s * 0.3), Y(-0.2), X(s * 0.42), Y(-0.42));
      ctx.quadraticCurveTo(X(s * 0.49), Y(-0.6), X(s * 0.44), Y(-0.76));
      ctx.quadraticCurveTo(X(s * 0.31), Y(-0.68), X(s * 0.28), Y(-0.52));
      ctx.quadraticCurveTo(X(s * 0.2), Y(-0.41), X(-s * 0.01), Y(-0.42));
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = L(0.013);
      for (let i = 0; i < 9; i++) {
        const t = i / 8;
        ctx.strokeStyle = css(mixHex(b.color, i % 2 ? 0x4a3420 : (b.color2 ?? 0xffffff), 0.45), 0.8);
        ctx.beginPath();
        ctx.moveTo(X(s * (0.03 + t * 0.2)), Y(-0.27 - 0.02 * t));
        ctx.quadraticCurveTo(X(s * (0.12 + t * 0.27)), Y(-0.35), X(s * (0.2 + t * 0.21)), Y(-0.42 - t * 0.22));
        ctx.stroke();
      }
    }
    return;
  }
  if (b.kind === 'trim') {
    // Deux petits pans séparés par le sillon, juste au-dessus de la lèvre.
    for (const s of [-1, 1]) {
      ctx.fillStyle = css(b.color, 0.92);
      ctx.beginPath();
      ctx.moveTo(X(s * 0.012), Y(-0.285));
      ctx.quadraticCurveTo(X(s * 0.12), Y(-0.275), X(s * 0.2), Y(-0.345));
      ctx.quadraticCurveTo(X(s * 0.12), Y(-0.365), X(s * 0.012), Y(-0.355));
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = L(0.01);
      for (let i = 0; i < 6; i++) {
        ctx.strokeStyle = css(b.color2 ?? 0xffffff, 0.55);
        ctx.beginPath();
        ctx.moveTo(X(s * (0.03 + i * 0.027)), Y(-0.293 - i * 0.004));
        ctx.lineTo(X(s * (0.035 + i * 0.029)), Y(-0.348));
        ctx.stroke();
      }
    }
    return;
  }
  if (b.kind === 'moustache') {
    ctx.fillStyle = css(b.color);
    ctx.beginPath();
    ctx.moveTo(X(0), Y(-0.27));
    ctx.quadraticCurveTo(X(0.2), Y(-0.22), X(0.34), Y(-0.36));
    ctx.quadraticCurveTo(X(0.2), Y(-0.33), X(0), Y(-0.34));
    ctx.quadraticCurveTo(X(-0.2), Y(-0.33), X(-0.34), Y(-0.36));
    ctx.quadraticCurveTo(X(-0.2), Y(-0.22), X(0), Y(-0.27));
    ctx.closePath();
    ctx.fill();
    return;
  }
  // Poivre et sel : côtés gris clair, moustache + bouc foncés, mouchetures des deux teintes (`full` : unie).
  const c2 = b.color2 ?? b.color;
  ctx.fillStyle = css(c2);
  lower();
  ctx.fill();
  ctx.fillStyle = css(b.color);
  ctx.beginPath();
  ctx.moveTo(X(-0.3), Y(-0.29));
  ctx.quadraticCurveTo(X(0), Y(-0.2), X(0.3), Y(-0.29));
  ctx.quadraticCurveTo(X(0.36), Y(-0.45), X(0.26), Y(-0.6));
  ctx.quadraticCurveTo(X(0.2), Y(-0.92), X(0), Y(-0.96));
  ctx.quadraticCurveTo(X(-0.2), Y(-0.92), X(-0.26), Y(-0.6));
  ctx.quadraticCurveTo(X(-0.36), Y(-0.45), X(-0.3), Y(-0.29));
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 260; i++) {
    const x = -0.95 + r() * 1.9;
    const y = -0.28 - r() * 0.75;
    ctx.fillStyle = css(r() < 0.5 ? b.color : c2, 0.7);
    ctx.fillRect(X(x), Y(y), L(0.014), L(0.014));
  }
}

function paintEyes(ctx: FaceCtx, f: FaceSpec, expr: FaceExpression, X: Map1, Y: Map1, L: Map1, dark: number): void {
  const ey = 0.08;
  const rx = 0.128 * f.eyeSize;
  const ink = css(0x1f1714);
  if (expr === 'laugh') {
    // Yeux plissés de rire : arcs « ∩ »
    ctx.strokeStyle = ink;
    ctx.lineWidth = L(0.035);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(X(s * f.eyeGap - rx), Y(ey - 0.02));
      ctx.quadraticCurveTo(X(s * f.eyeGap), Y(ey + 0.12), X(s * f.eyeGap + rx), Y(ey - 0.02));
      ctx.stroke();
    }
    return;
  }
  if (expr === 'ouch') {
    // Yeux fermés de surprise : « > < »
    ctx.strokeStyle = ink;
    ctx.lineWidth = L(0.035);
    for (const s of [-1, 1]) {
      const cx = s * f.eyeGap;
      ctx.beginPath();
      ctx.moveTo(X(cx - s * rx), Y(ey + 0.07));
      ctx.lineTo(X(cx + s * rx * 0.8), Y(ey));
      ctx.lineTo(X(cx - s * rx), Y(ey - 0.07));
      ctx.stroke();
    }
    return;
  }
  const ry = f.eyeShape === 'round' ? rx * 0.95 : f.eyeShape === 'almond' ? rx * 0.68 : rx * 0.78;
  for (const s of [-1, 1]) {
    const cx = s * f.eyeGap;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(X(cx), Y(ey), L(rx), L(ry), 0, 0, Math.PI * 2);
    ctx.fillStyle = css(0xfbfbf8);
    ctx.fill();
    ctx.clip();
    // Iris légèrement tourné vers l'avant/centre
    const ix = cx - s * 0.012;
    ctx.fillStyle = css(f.eyeColor);
    ctx.beginPath();
    ctx.arc(X(ix), Y(ey), L(0.075 * f.eyeSize), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = css(mixHex(f.eyeColor, 0x000000, 0.35));
    ctx.lineWidth = L(0.01);
    ctx.strokeStyle = css(mixHex(f.eyeColor, 0x000000, 0.5));
    ctx.stroke();
    ctx.fillStyle = css(0x0e0b0a);
    ctx.beginPath();
    ctx.arc(X(ix), Y(ey), L(0.036 * f.eyeSize), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = css(0xffffff);
    ctx.beginPath();
    ctx.arc(X(ix - 0.022), Y(ey + 0.026), L(0.017), 0, Math.PI * 2);
    ctx.fill();
    // Paupière lourde / yeux rieurs : peau qui recouvre le haut ou le bas
    if (f.eyeShape === 'hooded') {
      ctx.fillStyle = css(mixHex(f.skin, dark, 0.15));
      ctx.beginPath();
      ctx.ellipse(X(cx), Y(ey + ry * (1.05 - 0.3 * (f.lidDrop ?? 0))), L(rx * 1.2), L(ry * 0.75), 0, 0, Math.PI * 2);
      ctx.fill();
      if (f.eyeDroop) {
        ctx.beginPath();
        ctx.ellipse(X(cx + s * rx * 0.75), Y(ey + ry * 0.95), L(rx * 0.7), L(ry * 0.75 + f.eyeDroop * 0.4), 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (f.eyeShape === 'smiling') {
      ctx.fillStyle = css(f.skin);
      ctx.beginPath();
      ctx.ellipse(X(cx), Y(ey - ry * 1.15), L(rx * 1.3), L(ry * 0.6), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Trait de paupière supérieure (cils)
    ctx.strokeStyle = ink;
    ctx.lineWidth = L(0.026);
    ctx.beginPath();
    const top = f.eyeShape === 'hooded' ? ey + ry * (0.3 - 0.3 * (f.lidDrop ?? 0)) : ey + ry * 0.75;
    ctx.moveTo(X(cx - s * rx * 1.05), Y(ey - 0.005));
    ctx.quadraticCurveTo(X(cx), Y(top + ry * 0.45), X(cx + s * rx * 1.08), Y(ey + 0.012 - (f.eyeDroop ?? 0)));
    ctx.stroke();
  }
}

function paintBrows(ctx: FaceCtx, f: FaceSpec, expr: FaceExpression, X: Map1, Y: Map1): void {
  let base = 0.29 + (f.browLift ?? 0);
  let inner = -f.browFrown * 0.07;
  let outer = f.browTilt;
  if (expr === 'laugh') {
    base += 0.05;
    inner = Math.max(inner, 0) + 0.02;
  } else if (expr === 'ouch') {
    inner = 0.08;
    outer = -0.04;
  }
  const t = f.browThick;
  ctx.fillStyle = css(f.browColor);
  for (const s of [-1, 1]) {
    const xi = s * (f.eyeGap - 0.15);
    const xo = s * (f.eyeGap + 0.17 + (f.browArch ? 0.035 : 0));
    const yi = base + inner;
    const yo = base + outer;
    const ym = base + 0.035 + (f.browArch ?? 0) + (inner + outer) * 0.5;
    ctx.beginPath();
    ctx.moveTo(X(xi), Y(yi + t * 0.6));
    ctx.quadraticCurveTo(X((xi + xo) / 2), Y(ym + t * 0.9), X(xo), Y(yo + t * 0.2));
    ctx.quadraticCurveTo(X((xi + xo) / 2), Y(ym - t * 0.4), X(xi), Y(yi - t * 0.6));
    ctx.closePath();
    ctx.fill();
  }
}

function paintMouth(ctx: FaceCtx, f: FaceSpec, expr: FaceExpression, X: Map1, Y: Map1, L: Map1, mw: number): void {
  let my = -0.44;
  const ink = css(0x3a1714);
  const inside = css(0x5a1c1c);
  const teeth = css(0xfbfaf4);
  const lip = css(f.lip, 0.85);

  const openMouth = (w: number, top: number, depth: number, smileLift: number, teethBand: number) => {
    ctx.beginPath();
    ctx.moveTo(X(-w), Y(my + top + smileLift));
    ctx.quadraticCurveTo(X(0), Y(my + top - 0.03), X(w), Y(my + top + smileLift));
    ctx.quadraticCurveTo(X(w * 0.7), Y(my - depth), X(0), Y(my - depth));
    ctx.quadraticCurveTo(X(-w * 0.7), Y(my - depth), X(-w), Y(my + top + smileLift));
    ctx.closePath();
    ctx.fillStyle = inside;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = teeth;
    ctx.fillRect(X(-w), Y(my + top + smileLift + 0.02), L(2 * w), L(teethBand + smileLift + 0.04));
    ctx.fillStyle = css(0xd9646e);
    ctx.beginPath();
    ctx.ellipse(X(0), Y(my - depth + 0.02), L(w * 0.5), L(depth * 0.35), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = ink;
    ctx.lineWidth = L(0.022);
    ctx.stroke();
  };

  if (expr === 'laugh') {
    openMouth(mw * 1.15, 0.06, 0.26, 0.05, 0.06);
    return;
  }
  if (expr === 'ouch') {
    // Grimace : dents serrées, bouche en vague
    const w = mw * 1.1;
    ctx.beginPath();
    ctx.moveTo(X(-w), Y(my + 0.02));
    ctx.quadraticCurveTo(X(-w * 0.5), Y(my + 0.07), X(0), Y(my + 0.03));
    ctx.quadraticCurveTo(X(w * 0.5), Y(my - 0.01), X(w), Y(my + 0.04));
    ctx.lineTo(X(w), Y(my - 0.08));
    ctx.quadraticCurveTo(X(w * 0.5), Y(my - 0.13), X(0), Y(my - 0.09));
    ctx.quadraticCurveTo(X(-w * 0.5), Y(my - 0.05), X(-w), Y(my - 0.1));
    ctx.closePath();
    ctx.fillStyle = teeth;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = L(0.022);
    ctx.stroke();
    ctx.lineWidth = L(0.012);
    ctx.beginPath();
    ctx.moveTo(X(-w), Y(my - 0.035));
    ctx.quadraticCurveTo(X(0), Y(my - 0.03), X(w), Y(my - 0.025));
    for (let i = -2; i <= 2; i++) {
      ctx.moveTo(X(i * w * 0.33), Y(my + 0.04));
      ctx.lineTo(X(i * w * 0.33), Y(my - 0.1));
    }
    ctx.stroke();
    return;
  }

  ctx.strokeStyle = ink;
  ctx.lineWidth = L(0.026);
  switch (f.mouth) {
    case 'grin':
      openMouth(mw * 1.05, 0.04, 0.17, 0.05, 0.07);
      return;
    case 'teeth': {
      // Large sourire, dents du haut visibles
      const w = mw * 1.05;
      ctx.beginPath();
      ctx.moveTo(X(-w), Y(my + 0.09));
      ctx.quadraticCurveTo(X(0), Y(my - 0.04), X(w), Y(my + 0.09));
      ctx.quadraticCurveTo(X(w * 0.55), Y(my - 0.1), X(0), Y(my - 0.1));
      ctx.quadraticCurveTo(X(-w * 0.55), Y(my - 0.1), X(-w), Y(my + 0.09));
      ctx.closePath();
      ctx.fillStyle = teeth;
      ctx.fill();
      ctx.lineWidth = L(0.02);
      ctx.stroke();
      break;
    }
    case 'orator':
      // Bouche entrouverte de tribun
      ctx.beginPath();
      ctx.ellipse(X(0), Y(my - 0.02), L(mw * 0.62), L(0.075), 0, 0, Math.PI * 2);
      ctx.fillStyle = inside;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = teeth;
      ctx.fillRect(X(-mw), Y(my + 0.07), L(2 * mw), L(0.04));
      ctx.restore();
      ctx.stroke();
      return;
    case 'smirk':
      // Sourire en coin (côté droit de l'image relevé) + fossette
      ctx.beginPath();
      ctx.moveTo(X(-mw * 0.9), Y(my - 0.005));
      ctx.quadraticCurveTo(X(0), Y(my - 0.05), X(mw), Y(my + 0.08));
      ctx.stroke();
      ctx.lineWidth = L(0.016);
      ctx.beginPath();
      ctx.moveTo(X(mw + 0.03), Y(my + 0.12));
      ctx.quadraticCurveTo(X(mw + 0.07), Y(my + 0.06), X(mw + 0.03), Y(my + 0.01));
      ctx.stroke();
      break;
    case 'halfSmile':
      ctx.beginPath();
      ctx.moveTo(X(-mw * 0.9), Y(my + 0.005));
      ctx.quadraticCurveTo(X(mw * 0.1), Y(my - 0.05), X(mw * 0.98), Y(my + 0.045));
      ctx.stroke();
      break;
    case 'pinched':
      ctx.beginPath();
      ctx.moveTo(X(-mw * 0.85), Y(my - 0.012));
      ctx.quadraticCurveTo(X(-mw * 0.4), Y(my + 0.008), X(0), Y(my - 0.008));
      ctx.quadraticCurveTo(X(mw * 0.4), Y(my + 0.008), X(mw * 0.85), Y(my - 0.008));
      ctx.stroke();
      break;
    case 'smile':
      ctx.beginPath();
      ctx.moveTo(X(-mw), Y(my + 0.06));
      ctx.quadraticCurveTo(X(0), Y(my - 0.1), X(mw), Y(my + 0.06));
      ctx.stroke();
      break;
    case 'subtle':
      ctx.beginPath();
      ctx.moveTo(X(-mw * 0.85), Y(my - 0.01));
      ctx.quadraticCurveTo(X(0), Y(my - 0.04), X(mw * 0.85), Y(my - 0.01));
      ctx.stroke();
      break;
    case 'firm':
      ctx.beginPath();
      ctx.moveTo(X(-mw * 0.85), Y(my - 0.02));
      ctx.quadraticCurveTo(X(0), Y(my + 0.01), X(mw * 0.85), Y(my - 0.02));
      ctx.stroke();
      break;
  }
  // Lèvre inférieure (plus bas sous un sourire à dents)
  if (f.mouth === 'teeth') my -= 0.045;
  ctx.strokeStyle = lip;
  ctx.lineWidth = L(0.03);
  ctx.beginPath();
  ctx.moveTo(X(-mw * 0.45), Y(my - 0.08));
  ctx.quadraticCurveTo(X(0), Y(my - 0.13), X(mw * 0.45), Y(my - 0.08));
  ctx.stroke();
}

// ───────────────────────────── Textures ─────────────────────────────

export interface FaceAtlas {
  texture: THREE.Texture;
  /** true si peint sur canvas ; false = repli couleur unie (Node / pas de DOM). */
  painted: boolean;
  /** Pilotes affichés qui s'en servent (`FaceRig`) ; à zéro, l'image peut être libérée. */
  users: number;
}

const atlasCache = new Map<string, FaceAtlas>();

function createCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Atlas des 3 expressions d'un pilote : 0,8 Mo, partagé, gardé tant qu'un `FaceRig` s'en sert (`trimFaceAtlases`). */
export function faceAtlas(id: string): FaceAtlas {
  const hit = atlasCache.get(id);
  if (hit) return hit;
  const spec = faceSpecFor(id);
  const canvas = createCanvas(FACE_FRAME * FACE_EXPRESSIONS.length, FACE_FRAME);
  const ctx = canvas?.getContext('2d') ?? null;
  let atlas: FaceAtlas;
  if (canvas && ctx) {
    FACE_EXPRESSIONS.forEach((e, i) => paintFace(ctx, spec, e, i * FACE_FRAME, FACE_FRAME));
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    atlas = { texture: t, painted: true, users: 0 };
  } else {
    // Repli : 1 pixel couleur peau (octets sRGB, comme le canvas).
    const px = new Uint8Array([(spec.skin >> 16) & 255, (spec.skin >> 8) & 255, spec.skin & 255, 255]);
    const t = new THREE.DataTexture(px, 1, 1, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    atlas = { texture: t, painted: false, users: 0 };
  }
  t0(atlas.texture);
  atlasCache.set(id, atlas);
  return atlas;
}

function t0(t: THREE.Texture): void {
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.name = 'face-atlas';
}

// Pilote perso modifié / supprimé : oublie son atlas et ses portraits (les instances existantes gardent leur texture).
onCustomLookChange((id) => {
  const a = atlasCache.get(id);
  atlasCache.delete(id);
  if (a) freeIfUnused(a);
  for (const k of [...portraitCache.keys()]) if (k.startsWith(id + '|')) portraitCache.delete(k);
});

function freeIfUnused(a: FaceAtlas): boolean {
  if (a.users > 0) return false;
  a.texture.dispose();
  if (a.painted) dropPixels(a.texture);
  return true;
}

/** Libère les atlas dont aucun pilote affiché ne se sert (fin de construction d'une course). */
export function trimFaceAtlases(): void {
  for (const [id, a] of atlasCache) if (freeIfUnused(a)) atlasCache.delete(id);
}

/** Nombre d'atlas en mémoire (tests). */
export function faceAtlasCount(): number {
  return atlasCache.size;
}

const EXPR_INDEX: Record<FaceExpression, number> = { neutral: 0, laugh: 1, ouch: 2 };

/**
 * Visage d'une instance de pilote : matériau propre + texture clonée (même source GPU que l'atlas).
 * `setExpression` ne fait que décaler l'UV : aucune allocation, aucun ré-upload.
 */
export class FaceRig {
  readonly material: THREE.MeshToonMaterial;
  readonly texture: THREE.Texture;
  readonly painted: boolean;
  expression: FaceExpression = 'neutral';
  /** Case du pilote dans la texture (toute la texture hors course). */
  private u = 0;
  private w = 1;
  /** Atlas dont dépend ce visage ; plus aucun une fois passé à la texture commune. */
  private atlas: FaceAtlas | null;

  constructor(readonly id: string) {
    const atlas = faceAtlas(id);
    atlas.users++;
    this.atlas = atlas;
    this.painted = atlas.painted;
    this.texture = atlas.texture.clone();
    this.material = new THREE.MeshToonMaterial({ map: this.texture, gradientMap: characterGradient() });
    this.material.name = `face-${id}`;
  }

  setExpression(e: FaceExpression): void {
    if (e === this.expression) return;
    this.expression = e;
    if (this.painted) this.texture.offset.x = this.u + (this.frame / FACE_EXPRESSIONS.length) * this.w;
  }

  /** Rang de l'expression dans l'atlas. */
  get frame(): number {
    return EXPR_INDEX[this.expression];
  }

  /** Course : lit la texture commune des visages (`FaceSheet`) au lieu de la sienne, qui ne part donc pas au GPU. */
  bindSheet(sheet: THREE.Texture, cell: { u: number; v: number; w: number; h: number }): void {
    this.u = cell.u;
    this.w = cell.w;
    this.leaveAtlas();
    this.texture.source = sheet.source;
    this.texture.repeat.set(cell.w, cell.h);
    this.texture.offset.set(cell.u + (this.frame / FACE_EXPRESSIONS.length) * cell.w, cell.v);
  }

  private leaveAtlas(): FaceAtlas | null {
    const a = this.atlas;
    this.atlas = null;
    if (a) a.users--;
    return a;
  }

  /** Pilote retiré de l'affichage : son atlas part avec le dernier qui s'en servait. */
  dispose(): void {
    this.material.dispose();
    this.texture.dispose();
    const a = this.leaveAtlas();
    if (a && freeIfUnused(a) && atlasCache.get(this.id) === a) atlasCache.delete(this.id);
  }
}

// ───────────────────────────── Portraits 2D (minimap, menus) ─────────────────────────────

/** Taille (px) par défaut d'un portrait. */
export const PORTRAIT_SIZE = 64;
/** Zone recadrée dans une case de l'atlas : centre (unités de sphère, y vers le haut) et demi-côté. */
const PORTRAIT_CENTER_V = 0.06;
const PORTRAIT_HALF = 0.86;
const portraitCache = new Map<string, HTMLCanvasElement | null>();
/** Brouillon d'une case, pour les portraits d'un pilote dont l'atlas n'est pas en mémoire. */
let draft: HTMLCanvasElement | null = null;

/** Image contenant l'expression voulue, et l'abscisse de sa case : l'atlas s'il existe, sinon la seule case utile. */
function faceFrame(id: string, expr: FaceExpression): { image: HTMLCanvasElement; x: number } | null {
  const atlas = atlasCache.get(id);
  if (atlas) return atlas.painted ? { image: atlas.texture.image as HTMLCanvasElement, x: EXPR_INDEX[expr] * FACE_FRAME } : null;
  draft ??= createCanvas(FACE_FRAME, FACE_FRAME);
  const g = draft?.getContext('2d');
  if (!draft || !g) return null;
  g.clearRect(0, 0, FACE_FRAME, FACE_FRAME);
  g.save();
  paintFace(g, faceSpecFor(id), expr, 0, FACE_FRAME);
  g.restore();
  return { image: draft, x: 0 };
}

/**
 * Portrait carré `size`×`size` du visage d'un pilote (même rendu qu'en jeu : recadrage de la case
 * d'expression de `faceAtlas`). À la taille par défaut, peint UNE fois par (pilote, expression) puis mis en cache ;
 * plus grand, il ne sert qu'à composer une carte et n'est pas gardé.
 * `null` sans canvas (Node / tests sans DOM). Hors boucle chaude.
 */
export function facePortrait(id: string, expr: FaceExpression = 'neutral', size = PORTRAIT_SIZE): HTMLCanvasElement | null {
  const key = `${id}|${expr}|${size}`;
  if (portraitCache.has(key)) return portraitCache.get(key) ?? null;
  const src = faceFrame(id, expr);
  const c = createCanvas(size, size);
  const g = c?.getContext('2d') ?? null;
  if (!c || !g) {
    portraitCache.set(key, null);
    return null;
  }
  if (src) {
    const k = FACE_FRAME * FACE_UV_SCALE;
    const half = PORTRAIT_HALF * k;
    const cx = src.x + FACE_FRAME * 0.5;
    const cy = FACE_FRAME * 0.5 - PORTRAIT_CENTER_V * k;
    g.drawImage(src.image, cx - half, cy - half, 2 * half, 2 * half, 0, 0, size, size);
  } else {
    g.fillStyle = css(faceSpecFor(id).skin);
    g.fillRect(0, 0, size, size);
  }
  if (size <= PORTRAIT_SIZE) portraitCache.set(key, c);
  return c;
}

/** Nombre de portraits en cache (tests). */
export function facePortraitCacheSize(): number {
  return portraitCache.size;
}
