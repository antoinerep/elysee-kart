/**
 * Atelier — apparence 3D d'un pilote perso, construite à partir de pièces paramétriques low-poly cohérentes avec
 * render/characters (même pilote « bobblehead », même visage peint, mêmes silhouettes de châssis) :
 * - `FaceSpec` (visage peint) : forme, teint, yeux, sourcils, nez, bouche, pilosité ;
 * - `DriverSpec` (corps + tête) : coiffure, lunettes, couvre-chef, tenue 2 couleurs, accessoire ;
 * - carrosserie complète (6 châssis, aileron, échappement, décor de capot, fanion) + type de roues.
 * Tout est fusionné dans les géométries existantes (kart, corps, tête, visage) : même nombre de draw calls
 * qu'un pilote du roster. Personnages FICTIFS, aucun logo réel. Code de construction (allocations permises).
 */
import * as THREE from 'three';
import type { CustomDriverData } from '../core/types';
import { CHROME, DARK, FR_BLUE, FR_RED, GOLD, METAL, WHITE, type PartBuilder } from '../render/characters/builder';
import type { DriverSpec, HairStyle } from '../render/characters/driver';
import { mixHex, type EyeShape, type FaceSpec, type HeadShape, type MouthKind } from '../render/characters/faces';
import { HEAD_CY, HEAD_R, headPoint } from '../render/characters/head';
import type { KartColors, ShapeParams } from '../render/characters/karts';
import type { CustomLook } from '../render/characters/customLooks';
import { EYE_COLORS, HAIR_COLORS, PAINT_COLORS, SKIN_TONES } from './options';

const PI = Math.PI;
const LIP = 0xb8625c;
const WOOD = 0x8b5a2b;
const GLASS = 0xbfe3f2;

// ───────────────────────────── Visage ─────────────────────────────

const shape = (w: number, h: number, d: number, jaw: number, chin: number, cheek: number, crown: number): HeadShape => ({ w, h, d, jaw, chin, cheek, crown });
const FACE_SHAPES: readonly HeadShape[] = [
  shape(1.08, 0.98, 1.0, 0.97, 0.96, 0.09, 0.97), // rond
  shape(0.95, 1.04, 0.98, 0.84, 1.02, 0.05, 0.96), // ovale
  shape(1.04, 1.0, 0.99, 1.0, 0.98, 0.04, 1.0), // carré
  shape(0.9, 1.12, 0.98, 0.85, 1.06, 0.04, 0.95), // allongé
  shape(1.0, 1.02, 0.98, 0.72, 1.04, 0.08, 1.0), // cœur
  shape(0.96, 1.0, 1.0, 1.05, 0.98, 0.1, 0.88), // poire
];
const BROWS: readonly { thick: number; tilt: number; frown: number }[] = [
  { thick: 0.028, tilt: 0.04, frown: 0 },
  { thick: 0.058, tilt: 0.02, frown: 0.1 },
  { thick: 0.046, tilt: -0.03, frown: 0.85 },
  { thick: 0.034, tilt: 0.13, frown: 0 },
];
const EYE_SHAPES: readonly EyeShape[] = ['round', 'almond', 'hooded', 'smiling'];
const NOSES: readonly { w: number; l: number; p: number }[] = [
  { w: 0.82, l: 0.85, p: 0.9 },
  { w: 1, l: 1, p: 1 },
  { w: 0.95, l: 1.22, p: 1.05 },
  { w: 1.22, l: 1.05, p: 1.15 },
];
const MOUTHS: readonly MouthKind[] = ['smile', 'grin', 'smirk', 'subtle', 'firm', 'orator'];

function hairHex(d: CustomDriverData): number {
  return HAIR_COLORS[d.hairColor].hex;
}

/** Visage peint (FaceSpec) d'un pilote perso. */
export function customFaceSpec(d: CustomDriverData): FaceSpec {
  const skin = SKIN_TONES[d.skin].hex;
  const hair = hairHex(d);
  // Sourcils : teinte des cheveux, assombrie pour rester lisibles (blond, blanc, fantaisie).
  const brow = mixHex(hair, 0x2a1e16, d.hairColor >= 4 ? 0.45 : 0.15);
  const br = BROWS[d.brows];
  const eyeShape = EYE_SHAPES[d.eyes];
  const f: FaceSpec = {
    skin,
    shape: FACE_SHAPES[d.faceShape],
    eyeColor: EYE_COLORS[d.eyeColor].hex,
    eyeSize: eyeShape === 'round' ? 1.08 : 1,
    eyeGap: 0.34,
    eyeShape,
    browColor: brow,
    browThick: br.thick,
    browTilt: br.tilt,
    browFrown: br.frown,
    mouth: MOUTHS[d.mouth],
    mouthW: d.mouth === 1 ? 1.1 : 1,
    lip: d.skin >= 5 ? mixHex(skin, 0x5a2a22, 0.35) : LIP,
    nose: NOSES[d.nose],
    ears: 1,
    lines: d.mouth === 1 ? { smile: 0.3 } : {},
    blush: d.skin >= 6 ? 0 : 0.12,
  };
  const beardColor = d.hairStyle === 7 ? mixHex(hair, 0x1c1714, 0.3) : hair;
  switch (d.facialHair) {
    case 1:
      f.beard = { kind: 'stubble', color: beardColor };
      break;
    case 2:
      f.beard = { kind: 'moustache', color: beardColor };
      break;
    case 3:
      f.beard = { kind: 'saltPepper', color: beardColor, color2: mixHex(beardColor, skin, 0.35) };
      break;
    case 4:
      f.beard = { kind: 'full', color: beardColor };
      break;
  }
  return f;
}

// ───────────────────────────── Tête : coiffure, couvre-chef ─────────────────────────────

/** Coiffure de base (coque du module tête) par option ; chignon et afro ajoutent un volume. */
const HAIR_BASE: readonly HairStyle[] = ['short', 'side', 'tousled', 'wavy', 'swept', 'bob', 'long', 'shaved', 'sweptFlat', 'short'];
/** Hauteur ajoutée au sommet par la coiffure (pose du couvre-chef). */
const HAIR_LIFT: readonly number[] = [0.02, 0.03, 0.05, 0.05, 0.07, 0.03, 0.03, 0, 0.02, 0.17];
const GLASSES = [undefined, 'round', 'rect', 'thin', 'sun'] as const;

const _v = new THREE.Vector3();

function headAccessories(d: CustomDriverData, s: HeadShape): (b: PartBuilder) => void {
  const hair = hairHex(d);
  const c1 = PAINT_COLORS[d.outfitColor1].hex;
  const c2 = PAINT_COLORS[d.outfitColor2].hex;
  const kart1 = PAINT_COLORS[d.kartColor1].hex;
  const kart2 = PAINT_COLORS[d.kartColor2].hex;
  const rw = HEAD_R * s.w;
  const rd = HEAD_R * s.d;
  const top = HEAD_CY + HEAD_R * s.h;
  return (b) => {
    // Volumes de coiffure (repère tête).
    if (d.hairStyle === 8) {
      // Chignon : boule haute à l'arrière.
      const p = headPoint(s, 0, 0.55, -0.83, _v, 0.1);
      b.sphere(hair, 0.15, p.x, p.y, p.z, 1, 0.9, 0.9, 8, 6);
    } else if (d.hairStyle === 9) {
      // Afro : grand volume arrondi qui dégage le visage.
      b.sphere(hair, 1, 0, HEAD_CY + 0.18, -0.12, rw * 1.2, HEAD_R * s.h * 1.06, rd * 1.1, 12, 8);
    }
    const lift = d.hat === 1 ? 0 : HAIR_LIFT[d.hairStyle];
    const y0 = top + lift;
    switch (d.hat) {
      case 1: {
        // Casque intégral ouvert (couleurs du kart), bord avant relevé au-dessus des yeux.
        const g = new THREE.SphereGeometry(1, 14, 8, 0, PI * 2, 0, PI * 0.6);
        b.add(g, kart1, 0, HEAD_CY + 0.01, -0.01, -0.42, 0, 0, rw * 1.17, HEAD_R * s.h * 1.15, rd * 1.17);
        b.box(kart2, 0.09, 0.03, rd * 2.1, 0, top + 0.035, -0.04, -0.15);
        break;
      }
      case 2: // Béret, penché
        b.sphere(c2, 1, 0.04, y0 - 0.02, -0.01, rw * 1.08, 0.085, rd * 1.05, 12, 5);
        b.cyl(c2, 0.015, 0.02, 0.05, 5, 0.04, y0 + 0.07, -0.01);
        break;
      case 3: {
        // Casquette : calotte + visière
        const g = new THREE.SphereGeometry(1, 12, 6, 0, PI * 2, 0, PI / 2);
        b.add(g, c2, 0, y0 - HEAD_R * s.h * 0.42, 0, 0, 0, 0, rw * 1.05, HEAD_R * s.h * 0.62, rd * 1.05);
        b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 12, 1, false, -PI / 2, PI), c1, 0, y0 - HEAD_R * s.h * 0.4, rd * 0.78, 0.12, 0, 0, rw * 1.6, 1, 1.4);
        b.sphere(c1, 0.025, 0, y0 + 0.01, 0, 1, 1, 1, 5, 4);
        break;
      }
      case 4: // Chapeau melon
        b.add(new THREE.SphereGeometry(1, 12, 6, 0, PI * 2, 0, PI / 2), 0x23232a, 0, y0 - 0.1, -0.01, -0.08, 0, 0, rw * 0.86, 0.24, rd * 0.86);
        b.cyl(0x23232a, rw * 1.22, rw * 1.22, 0.025, 14, 0, y0 - 0.1, -0.01, -0.08);
        b.cyl(c2, rw * 0.87, rw * 0.87, 0.04, 14, 0, y0 - 0.075, -0.01, -0.08);
        break;
      case 5: // Haut-de-forme
        b.cyl(0x1d1d22, rw * 0.7, rw * 0.74, 0.42, 12, 0, y0 + 0.12, -0.01, -0.06);
        b.cyl(0x1d1d22, rw * 1.22, rw * 1.22, 0.025, 14, 0, y0 - 0.08, -0.01, -0.06);
        b.cyl(c2, rw * 0.755, rw * 0.755, 0.06, 12, 0, y0 - 0.03, -0.01, -0.06);
        break;
      case 6: // Canotier (paille)
        b.cyl(0xe6cf8a, rw * 0.86, rw * 0.9, 0.13, 14, 0, y0 - 0.02, -0.01, -0.06);
        b.cyl(0xe6cf8a, rw * 1.38, rw * 1.38, 0.022, 16, 0, y0 - 0.075, -0.01, -0.06);
        b.cyl(c1, rw * 0.91, rw * 0.91, 0.04, 14, 0, y0 - 0.04, -0.01, -0.06);
        break;
    }
  };
}

// ───────────────────────────── Corps : tenue, accessoire ─────────────────────────────

function bodyAccessories(d: CustomDriverData): (b: PartBuilder, suit: number) => void {
  const c1 = PAINT_COLORS[d.outfitColor1].hex;
  const c2 = PAINT_COLORS[d.outfitColor2].hex;
  const w = buildOf(d);
  return (b) => {
    switch (d.outfit) {
      case 1: // Survêtement : bandes et fermeture éclair
        for (const s of [-1, 1]) b.box(c2, 0.035, 0.3, 0.02, s * 0.14 * w, 0.3, 0.165);
        b.box(CHROME, 0.015, 0.3, 0.02, 0, 0.3, 0.172);
        for (const s of [-1, 1]) b.limb(c2, 0.068, s * 0.21 * w, 0.44, 0, s * 0.2 * w, 0.4, 0.15, 5);
        break;
      case 2: // Bleu de travail : bavette + poche
        b.box(c1, 0.26 * w, 0.18, 0.03, 0, 0.36, 0.165);
        b.box(mixHex(c1, 0x000000, 0.25), 0.1, 0.07, 0.02, 0.06, 0.38, 0.185);
        for (const s of [-1, 1]) b.box(c1, 0.04, 0.2, 0.025, s * 0.11 * w, 0.48, 0.13, 0.25);
        b.sphere(METAL, 0.015, 0.11 * w, 0.44, 0.18, 1, 1, 1, 4, 3);
        b.sphere(METAL, 0.015, -0.11 * w, 0.44, 0.18, 1, 1, 1, 4, 3);
        break;
      case 3: // Écharpe d'élu (bleu-blanc-rouge, en bandoulière)
        for (let i = 0; i < 3; i++) {
          const col = i === 0 ? FR_BLUE : i === 1 ? WHITE : FR_RED;
          b.box(col, 0.05, 0.52, 0.03, -0.05 + i * 0.045, 0.28, 0.17, 0, 0, -0.75);
        }
        b.sphere(GOLD, 0.03, 0.15, 0.12, 0.18, 1, 1, 0.6, 6, 4);
        break;
      case 4: // Tailleur : broche
        b.sphere(GOLD, 0.025, -0.12, 0.4, 0.18, 1, 1, 0.6, 6, 4);
        break;
    }
    switch (d.accessory) {
      case 1: // Rosette
        b.cyl(c2, 0.05, 0.05, 0.02, 10, -0.13 * w, 0.42, 0.18, PI / 2);
        b.cyl(WHITE, 0.028, 0.028, 0.025, 8, -0.13 * w, 0.42, 0.19, PI / 2);
        b.box(c2, 0.025, 0.06, 0.01, -0.14 * w, 0.36, 0.18, 0, 0, 0.2);
        b.box(c2, 0.025, 0.06, 0.01, -0.12 * w, 0.36, 0.18, 0, 0, -0.2);
        break;
      case 2: // Micro sur col de cygne, tenu par la main droite
        b.limb(DARK, 0.014, 0.16, 0.34, 0.66, 0.1, 0.62, 0.44, 4);
        b.sphere(DARK, 0.045, 0.1, 0.65, 0.42, 1, 1.25, 1, 6, 4);
        break;
      case 3: // Parapluie ouvert au-dessus du pilote
        b.limb(METAL, 0.016, 0.24, 0.32, -0.12, 0.2, 1.85, -0.1, 4);
        b.add(new THREE.ConeGeometry(0.72, 0.28, 8, 1, true), c2, 0.2, 1.78, -0.1);
        b.add(new THREE.ConeGeometry(0.72, 0.28, 8, 1, true), c2, 0.2, 1.78, -0.1, PI, 0, 0, 1, 0.08, 1);
        b.sphere(DARK, 0.03, 0.2, 1.93, -0.1, 1, 1, 1, 4, 3);
        break;
      case 4: // Baguette sous le bras
        b.add(new THREE.CapsuleGeometry(0.045, 0.55, 2, 6), 0xd9a55b, -0.27 * w, 0.32, 0.12, PI / 2 - 0.3, 0, 0.15);
        break;
      case 5: // Fleur à la boutonnière
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * PI * 2;
          b.sphere(c2, 0.022, -0.13 * w + Math.cos(a) * 0.025, 0.43 + Math.sin(a) * 0.025, 0.18, 1, 1, 0.5, 5, 3);
        }
        b.sphere(GOLD, 0.017, -0.13 * w, 0.43, 0.19, 1, 1, 1, 4, 3);
        b.limb(0x3a7d44, 0.008, -0.13 * w, 0.4, 0.18, -0.12 * w, 0.34, 0.175, 3);
        break;
    }
  };
}

/** Carrure d'après le poids (1 → 0.9, 3 → 1.06, 5 → 1.22). */
function buildOf(d: CustomDriverData): number {
  return 0.9 + (d.stats.weight - 1) * 0.08;
}

/** Fiche pilote (corps + tête) d'un pilote perso. */
export function customDriverSpec(d: CustomDriverData, face: FaceSpec): DriverSpec {
  const c1 = PAINT_COLORS[d.outfitColor1].hex;
  const c2 = PAINT_COLORS[d.outfitColor2].hex;
  // « Rasée » : coupe très courte teintée peau/cheveux (coque « short » : pas de scintillement de la coque rasée).
  const shaved = d.hairStyle === 7;
  const spec: DriverSpec = {
    hair: shaved ? mixHex(face.skin, hairHex(d), 0.45) : hairHex(d),
    hairStyle: shaved ? 'short' : HAIR_BASE[d.hairStyle],
    hairTilt: d.hairStyle === 5 ? 0.12 : 0,
    glasses: GLASSES[d.glasses],
    suit: c1,
    shirt: WHITE,
    collar: 'tie',
    tie: c2,
    build: buildOf(d),
    bodyAccessory: bodyAccessories(d),
    headAccessory: headAccessories(d, face.shape),
  };
  switch (d.outfit) {
    case 1: // survêtement
      spec.shirt = c2;
      spec.collar = 'mao';
      spec.trousers = c1;
      break;
    case 2: // bleu de travail
      spec.shirt = c2;
      spec.collar = 'open';
      spec.trousers = c1;
      break;
    case 4: // tailleur
      spec.shirt = c2;
      spec.collar = 'blouse';
      break;
    case 5: // col roulé
      spec.shirt = c1;
      spec.collar = 'mao';
      spec.trousers = c2;
      break;
  }
  return spec;
}

// ───────────────────────────── Kart ─────────────────────────────

/** Repères posés par le châssis pour les pièces optionnelles. */
interface Deck {
  /** Dessus du capot (y) et centre (z) du décor. */
  hoodY: number;
  hoodZ: number;
  /** Largeur utile du capot (décor). */
  hoodW: number;
  /** Hauteur de l'aileron (au-dessus de l'arrière du châssis). */
  rearY: number;
}

/** Plancher, siège, dossier, colonne + volant (comme `baseChassis`, sans les échappements). */
function floorAndSeat(b: PartBuilder, S: ShapeParams): void {
  b.box(DARK, S.width * 0.85, 0.1, S.length * 0.95, 0, 0.3, 0);
  b.box(DARK, 0.6, 0.12, 0.5, 0, 0.46, -0.35);
  b.box(DARK, 0.64, 0.55, 0.14, 0, 0.72, -0.64, -0.15);
  b.limb(METAL, 0.03, 0, 0.42, 0.78, 0, 0.78, 0.46);
  b.torus(DARK, 0.17, 0.035, 4, 10, 0, 0.8, 0.42, -0.9);
}

/** Caisse générique : caisse + nez + pare-chocs + pontons. */
function tub(b: PartBuilder, S: ShapeParams, body: number, side: number, bumper: number): void {
  const hw = S.width / 2;
  const hl = S.length / 2;
  const yC = 0.38 + (S.height - 0.22) / 2;
  b.box(body, S.width, S.height, S.length, 0, yC, 0);
  b.add(new THREE.CylinderGeometry(0.3, 0.55, 0.9, 6), body, 0, 0.42, hl + 0.2, PI / 2, 0, 0, S.width / 1.3, 1, 0.55);
  b.box(bumper, S.width + 0.3, 0.14, 0.3, 0, 0.34, hl + 0.55);
  b.box(DARK, S.width + 0.2, 0.2, 0.25, 0, 0.42, -hl - 0.1);
  for (const s of [-1, 1]) b.box(side, 0.2, 0.18, S.length * 0.66, s * (hw + 0.07), 0.42, 0.05);
}

function chassisBody(b: PartBuilder, S: ShapeParams, kind: number, c: KartColors): Deck {
  const hl = S.length / 2;
  const hw = S.width / 2;
  const top = 0.38 + (S.height - 0.22) + 0.11;
  switch (kind) {
    case 1: {
      // Tribune : estrade, pupitre en bois à l'avant, guirlande festonnée
      tub(b, S, c.body, c.body, c.accent);
      b.box(c.body, S.width + 0.1, 0.12, S.length + 0.1, 0, 0.62, 0);
      b.box(WHITE, S.width + 0.12, 0.04, S.length + 0.12, 0, 0.69, 0);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.sphere(c.accent, 0.13, s * (hw + 0.07), 0.52, -0.75 + i * 0.5, 0.3, 0.6, 1.4, 6, 4);
      b.box(WOOD, 0.62, 0.32, 0.3, 0, 0.86, 1.02);
      b.box(WOOD, 0.72, 0.05, 0.4, 0, 1.03, 0.99, 0.3);
      return { hoodY: 1.06, hoodZ: 0.99, hoodW: 0.6, rearY: 1.0 };
    }
    case 2: {
      // Camionnette : capot haut + pare-brise, caisse arrière haute avec bande
      tub(b, S, c.body, c.body, CHROME);
      b.box(c.body, S.width - 0.1, 0.36, 0.62, 0, 0.72, 0.88);
      b.box(GLASS, S.width - 0.3, 0.2, 0.04, 0, 0.96, 0.58, -0.3);
      b.box(c.body, S.width, 0.72, 0.62, 0, 0.92, -hl + 0.28);
      b.box(c.accent, S.width + 0.03, 0.12, 0.64, 0, 0.98, -hl + 0.28);
      for (const s of [-1, 1]) b.sphere(0xfff3b0, 0.08, s * 0.4, 0.68, hl + 0.18, 1, 1, 0.6, 6, 4);
      return { hoodY: 0.91, hoodZ: 0.92, hoodW: S.width - 0.2, rearY: 1.36 };
    }
    case 3: {
      // Cabriolet : long capot, pare-brise, phares, coffre arrondi
      tub(b, S, c.body, c.accent, CHROME);
      b.box(c.body, S.width, 0.2, 0.78, 0, 0.6, 0.66);
      b.box(GLASS, S.width - 0.12, 0.28, 0.04, 0, 0.84, 0.28, -0.35);
      b.box(CHROME, S.width - 0.06, 0.04, 0.06, 0, 0.98, 0.23, -0.35);
      for (const s of [-1, 1]) b.sphere(0xfff3b0, 0.08, s * 0.3, 0.6, hl + 0.1, 1, 1, 0.6, 6, 4);
      b.add(new THREE.SphereGeometry(0.5, 10, 5, 0, PI * 2, 0, PI / 2), c.body, 0, 0.5, -hl + 0.25, 0, 0, 0, S.width * 0.95, 0.55, 0.7);
      return { hoodY: 0.71, hoodZ: 0.7, hoodW: S.width - 0.2, rearY: 0.95 };
    }
    case 4: {
      // Péniche : coque, liston, timonerie arrière, bouée
      b.box(c.body, S.width, 0.32, S.length, 0, 0.46, -0.05);
      b.add(new THREE.CylinderGeometry(hw, hw, 0.32, 3), c.body, 0, 0.46, hl - 0.05, 0, 0, 0, 1, 1, 0.9);
      b.box(c.accent, S.width + 0.04, 0.06, S.length, 0, 0.64, -0.05);
      b.box(0x8b1e1e, S.width + 0.02, 0.06, S.length - 0.05, 0, 0.29, -0.05);
      b.box(c.body, S.width - 0.1, 0.05, 1.0, 0, 0.64, 0.75);
      b.box(WHITE, 0.95, 0.46, 0.5, 0, 0.88, -hl + 0.3);
      b.box(GLASS, 0.75, 0.14, 0.02, 0, 0.95, -hl + 0.56);
      b.box(c.accent, 1.05, 0.06, 0.6, 0, 1.13, -hl + 0.3);
      for (const s of [-1, 1]) b.torus(s > 0 ? WHITE : c.accent, 0.12, 0.045, 4, 10, s * (hw + 0.03), 0.48, -0.2, 0, PI / 2, 0);
      return { hoodY: 0.68, hoodZ: 0.8, hoodW: S.width - 0.3, rearY: 1.22 };
    }
    case 5: {
      // Bolide : fuselage étroit, nez pointu, aileron avant, pontons, capot moteur
      b.box(c.body, 0.62, 0.24, S.length, 0, 0.44, 0);
      b.cone(c.body, 0.24, 0.7, 6, 0, 0.42, hl + 0.32, PI / 2);
      b.box(c.accent, S.width + 0.35, 0.05, 0.26, 0, 0.3, hl + 0.5);
      for (const s of [-1, 1]) b.box(c.accent, 0.04, 0.14, 0.3, s * (hw + 0.17), 0.35, hl + 0.5);
      for (const s of [-1, 1]) b.box(c.body, 0.28, 0.22, S.length * 0.55, s * (hw - 0.02), 0.42, -0.15);
      b.add(new THREE.CylinderGeometry(0.12, 0.3, 0.7, 6), c.body, 0, 0.66, -hl + 0.35, PI / 2, 0, 0, 1, 1, 0.7);
      return { hoodY: 0.57, hoodZ: 0.62, hoodW: 0.48, rearY: 0.95 };
    }
    default: {
      // Classique
      tub(b, S, c.body, c.accent, c.accent);
      b.cone(c.body, 0.22, 0.5, 6, 0, 0.5, hl + 0.22, PI / 2);
      return { hoodY: top, hoodZ: hl - 0.42, hoodW: S.width - 0.3, rearY: 0.95 };
    }
  }
}

function spoiler(b: PartBuilder, S: ShapeParams, kind: number, c: KartColors, y: number): void {
  if (kind === 0) return;
  const z = -S.length / 2 - 0.12;
  if (kind === 3) {
    // Grand GT : haut, plaques latérales
    const yy = y + 0.25;
    b.box(c.accent, 1.55, 0.06, 0.4, 0, yy, z - 0.05, -0.1);
    for (const s of [-1, 1]) {
      b.box(c.body, 0.04, 0.24, 0.44, s * 0.78, yy + 0.02, z - 0.05);
      b.box(DARK, 0.06, yy - 0.5, 0.06, s * 0.45, (yy + 0.5) / 2, z + 0.05);
    }
    return;
  }
  b.box(c.accent, 1.35, 0.06, 0.32, 0, y, z);
  if (kind === 2) b.box(c.body, 1.25, 0.05, 0.26, 0, y + 0.16, z - 0.03);
  for (const s of [-1, 1]) b.box(DARK, 0.06, Math.max(0.1, y - 0.5), 0.06, s * 0.5, (y + 0.5) / 2, z + 0.03);
  if (kind === 2) for (const s of [-1, 1]) b.box(c.accent, 0.04, 0.22, 0.3, s * 0.66, y + 0.08, z);
}

function exhausts(b: PartBuilder, S: ShapeParams, kind: number): void {
  const hl = S.length / 2;
  const hw = S.width / 2;
  switch (kind) {
    case 1:
      b.cyl(METAL, 0.15, 0.18, 0.36, 8, 0, 0.48, -hl - 0.24, PI / 2);
      b.cyl(DARK, 0.1, 0.1, 0.38, 8, 0, 0.48, -hl - 0.25, PI / 2);
      break;
    case 2:
      for (const x of [-0.42, -0.22, 0.22, 0.42]) b.cyl(CHROME, 0.06, 0.07, 0.32, 6, x, 0.44, -hl - 0.22, PI / 2);
      break;
    case 3:
      for (const s of [-1, 1]) {
        b.limb(CHROME, 0.06, s * (hw + 0.2), 0.36, 0.45, s * (hw + 0.2), 0.36, -hl + 0.1, 6);
        b.cyl(DARK, 0.065, 0.065, 0.06, 6, s * (hw + 0.2), 0.36, -hl + 0.08, PI / 2);
      }
      break;
    default:
      for (const x of [-0.32, 0.32]) b.cyl(METAL, 0.08, 0.1, 0.3, 6, x, 0.45, -hl - 0.22, PI / 2);
  }
}

/** Segments 7-seg (a b c d e f g) de chaque chiffre. */
const DIGITS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abfgcd'];

/**
 * Chiffre à plat sur le capot, lisible depuis la caméra de poursuite (haut du chiffre vers +Z,
 * droite du chiffre vers −X).
 */
function digit(b: PartBuilder, n: number, cx: number, y: number, cz: number, col: number): void {
  const w = 0.11;
  const h = 0.2;
  const t = 0.032;
  const segs: Record<string, [number, number, boolean]> = {
    a: [0, h / 2, true],
    b: [w / 2, h / 4, false],
    c: [w / 2, -h / 4, false],
    d: [0, -h / 2, true],
    e: [-w / 2, -h / 4, false],
    f: [-w / 2, h / 4, false],
    g: [0, 0, true],
  };
  for (const k of DIGITS[n]) {
    const [u, v, horiz] = segs[k];
    b.box(col, horiz ? w + t : t, 0.012, horiz ? t : h / 2 + t, cx - u, y, cz + v);
  }
}

function heartGeometry(r: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -r);
  s.bezierCurveTo(r * 0.2, -r * 0.55, r * 1.1, -r * 0.1, r * 0.95, r * 0.45);
  s.bezierCurveTo(r * 0.8, r * 0.95, r * 0.2, r * 0.95, 0, r * 0.5);
  s.bezierCurveTo(-r * 0.2, r * 0.95, -r * 0.8, r * 0.95, -r * 0.95, r * 0.45);
  s.bezierCurveTo(-r * 1.1, -r * 0.1, -r * 0.2, -r * 0.55, 0, -r);
  return new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false, curveSegments: 3 });
}

function decal(b: PartBuilder, kind: number, num: number, c: KartColors, deck: Deck): void {
  const y = deck.hoodY + 0.008;
  const z = deck.hoodZ;
  const hw = deck.hoodW / 2;
  switch (kind) {
    case 1: {
      // Numéro de course : pastille blanche + chiffres sombres
      b.cyl(WHITE, 0.25, 0.25, 0.02, 14, 0, y, z);
      const tens = Math.floor(num / 10);
      const units = num % 10;
      if (tens > 0) {
        digit(b, tens, -0.08, y + 0.015, z, DARK);
        digit(b, units, 0.08, y + 0.015, z, DARK);
      } else digit(b, units, 0, y + 0.015, z, DARK);
      break;
    }
    case 2:
      b.star(c.accent, 0.26, 0.03, 0, y + 0.01, z, -PI / 2);
      break;
    case 3: // Éclair
      b.box(c.accent, 0.08, 0.02, 0.26, 0.05, y + 0.005, z + 0.15, 0, 0.45, 0);
      b.box(c.accent, 0.08, 0.02, 0.24, 0, y + 0.006, z, 0, -0.9, 0);
      b.box(c.accent, 0.08, 0.02, 0.26, -0.05, y + 0.007, z - 0.15, 0, 0.45, 0);
      break;
    case 4: // Damier
      for (let r = 0; r < 4; r++) for (let q = 0; q < 3; q++) if ((r + q) % 2 === 0) b.box(c.accent, 0.15, 0.02, 0.15, -0.15 + q * 0.15, y, z - 0.22 + r * 0.15);
      break;
    case 5: // Bandes
      for (const s of [-1, 1]) b.box(c.accent, 0.1, 0.02, 0.7, s * Math.min(0.16, hw * 0.5), y, z);
      break;
    case 6:
      b.add(heartGeometry(0.22), c.accent, 0, y + 0.01, z, -PI / 2);
      break;
    case 7: // Pois
      for (const [x, dz] of [[0, 0], [0.17, 0.16], [-0.17, 0.16], [0.17, -0.16], [-0.17, -0.16]] as const)
        if (Math.abs(x) < hw) b.cyl(c.accent, 0.065, 0.065, 0.02, 10, x, y, z + dz);
      break;
  }
}

/** Drapeau extrudé : points (distance derrière la hampe, hauteur) dans le plan YZ. */
function flag(b: PartBuilder, pts: readonly [number, number][], col: number, x: number, y: number, z: number): void {
  const s = new THREE.Shape();
  pts.forEach(([u, v], i) => (i === 0 ? s.moveTo(u, v) : s.lineTo(u, v)));
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, -0.01);
  b.add(g, col, x, y, z, 0, PI / 2, 0);
}

function pennant(b: PartBuilder, S: ShapeParams, kind: number, c: KartColors, rearY: number): void {
  if (kind === 0) return;
  const x = -0.5;
  const z = -S.length / 2 + 0.12;
  const yTop = Math.max(1.75, rearY + 0.5);
  b.limb(METAL, 0.015, x, 0.45, z, x, yTop, z, 4);
  b.sphere(GOLD, 0.03, x, yTop + 0.02, z, 1, 1, 1, 5, 3);
  const y0 = yTop - 0.3;
  switch (kind) {
    case 1:
      flag(b, [[0, 0], [0.48, 0.12], [0, 0.26]], c.accent, x, y0, z);
      break;
    case 2:
      flag(b, [[0, 0.13], [0.46, 0.13], [0.46, 0.27], [0, 0.27]], c.accent, x, y0, z);
      flag(b, [[0, 0], [0.46, 0], [0.46, 0.13], [0, 0.13]], c.body, x, y0, z);
      break;
    case 3:
      flag(b, [[0, 0.14], [0.42, 0.21], [0, 0.28]], c.accent, x, y0, z);
      flag(b, [[0, 0], [0.42, 0.07], [0, 0.14]], c.body, x, y0, z);
      break;
    case 4:
      flag(b, [[0, 0], [0.5, 0], [0.36, 0.14], [0.5, 0.28], [0, 0.28]], c.accent, x, y0, z);
      break;
  }
}

/** Carrosserie complète d'un pilote perso (remplace `baseChassis` + carrosserie du roster). */
export function customKartBuilder(d: CustomDriverData): (b: PartBuilder, S: ShapeParams, c: KartColors) => void {
  return (b, S, c) => {
    floorAndSeat(b, S);
    const deck = chassisBody(b, S, d.chassis, c);
    exhausts(b, S, d.exhaust);
    spoiler(b, S, d.spoiler, c, deck.rearY);
    decal(b, d.decal, d.decalNumber, c, deck);
    pennant(b, S, d.pennant, c, deck.rearY);
  };
}

/** Apparence complète à enregistrer dans render/characters (`registerCustomLook`). */
export function buildCustomLook(d: CustomDriverData): CustomLook {
  const face = customFaceSpec(d);
  return { face, driver: customDriverSpec(d, face), kart: customKartBuilder(d), wheel: d.wheels, decal: d.decal };
}
