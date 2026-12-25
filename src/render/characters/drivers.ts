/**
 * Fiches visuelles des 45 pilotes (traits publics et neutres uniquement — DESIGN §1 garde-fous) :
 * coupe et couleur de cheveux, lunettes, tenue, accessoire signature. Visage (forme, yeux, sourcils,
 * bouche, rides, barbe, teint) : `faces.ts` (`FACE_SPECS`).
 * La couleur de veste vient de `CharacterDef.colors.driver` (palette des partis, DESIGN §4.3), sauf `suit` explicite ; les cravates
 * et détails reprennent la palette du parti, les autres hex sont neutres (chemise, cheveux, métal).
 * Les accessoires listés dans `CharacterDef.accessories` sont ajoutés par `ACCESSORY_BUILDERS`.
 */
import * as THREE from 'three';
import { DARK, FR_BLUE, FR_RED, GOLD, METAL, WHITE, type PartBuilder } from './builder';
import type { DriverSpec } from './driver';
import { customLook } from './customLooks';
import { FACE_SPECS } from './faces';
import { headPoint } from './head';

/** Accessoire visuel ajouté au corps (repère pilote) d'après `CharacterDef.accessories`. */
export type AccessoryFn = (b: PartBuilder, spec: DriverSpec, suit: number) => void;

const LIGHT_BLUE = 0xcfe0f5;
const NAVY = 0x1c2a48;
const PI_2 = Math.PI / 2;
const BUFF = 0xe3c58a;

/** Habit d'uniforme : parements et poignets chamois, boutons et épaulettes dorés. */
function uniform(b: PartBuilder): void {
  for (const s of [-1, 1]) {
    b.box(BUFF, 0.085, 0.3, 0.03, s * 0.115, 0.32, 0.165, -0.05, s * 0.3, s * 0.12);
    for (let i = 0; i < 3; i++) b.sphere(GOLD, 0.014, s * 0.125, 0.42 - i * 0.09, 0.187, 1, 1, 1, 4, 3);
    b.cyl(GOLD, 0.085, 0.095, 0.035, 6, s * 0.215, 0.5, 0, 0, 0, -s * 0.3);
    for (let i = 0; i < 3; i++) b.box(GOLD, 0.03, 0.07, 0.042, s * 0.285, 0.455, -0.06 + i * 0.06, 0, 0, s * 0.15);
    b.limb(BUFF, 0.08, s * 0.168, 0.342, 0.5, s * 0.163, 0.327, 0.585, 8);
  }
}

/** Perche à selfie tenue à droite, téléphone tourné vers le pilote. */
function selfieStick(b: PartBuilder): void {
  b.limb(METAL, 0.018, 0.16, 0.32, 0.68, 0.48, 1.35, 0.78, 4);
  b.box(DARK, 0.16, 0.26, 0.03, 0.5, 1.42, 0.8, -0.3, 0, -0.25);
}

/** Veste croisée : revers larges, deux rangs de boutons, pochette blanche au choix. */
function doubleBreasted(b: PartBuilder, lapel: number, button: number, pocket: boolean): void {
  for (const s of [-1, 1]) {
    b.box(lapel, 0.07, 0.21, 0.025, s * 0.1, 0.4, 0.168, -0.05, 0, s * 0.42);
    for (const y of [0.27, 0.19]) b.sphere(button, 0.018, s * 0.055, y, 0.175, 1, 1, 0.6, 5, 3);
  }
  if (pocket) b.box(WHITE, 0.065, 0.035, 0.02, 0.135, 0.355, 0.162, 0, 0, 0.12);
}

/** Sifflet au bout d'un cordon. */
function whistle(b: PartBuilder): void {
  b.torus(WHITE, 0.14, 0.012, 3, 10, 0, 0.47, 0.05, PI_2 + 0.4);
  b.cyl(METAL, 0.03, 0.03, 0.1, 6, 0.0, 0.34, 0.2, PI_2);
  b.box(METAL, 0.05, 0.04, 0.05, 0.0, 0.35, 0.26);
}

/** Mèche qui avance en visière au-dessus du front (repère tête). */
function trumpSwoop(b: PartBuilder): void {
  const shape = FACE_SPECS.trump.shape;
  const lock = (x: number, y: number, z: number, lift: number, r: number, color: number, rot: readonly [number, number, number], size: readonly [number, number, number]): void => {
    const p = headPoint(shape, x, y, z, new THREE.Vector3(), lift);
    b.add(new THREE.SphereGeometry(r, 10, 6), color, p.x, p.y, p.z, ...rot, ...size);
  };
  lock(0.05, 0.78, 0.55, 0.1, 0.16, 0xf2cf6a, [-0.5, 0, -0.35], [1.9, 0.5, 1.1]);
  lock(0.55, 0.65, 0.35, 0.08, 0.12, 0xe6be5a, [-0.3, 0.4, -0.2], [1.3, 0.55, 1.2]);
  lock(-0.5, 0.62, 0.2, 0.08, 0.12, 0xe6be5a, [0, -0.3, 0.2], [1.2, 0.6, 1.3]);
}

export const DRIVER_SPECS: Record<string, DriverSpec> = {
  lepen: { hair: 0xe9cf8c, hairStyle: 'flip', shirt: LIGHT_BLUE, collar: 'blouse' },
  bardella: { hair: 0x2a211c, hairStyle: 'side', shirt: WHITE, collar: 'tie', tie: 0x2e5fbf, build: 0.92, bodyAccessory: selfieStick },
  philippe: { hair: 0x77726d, hairStyle: 'thinning', hairTop: 0x9a857a, hairSide: 0x8f8a85, glasses: 'roundThin', glassesColor: 0x5f4a36, shirt: WHITE, collar: 'tie', tie: 0x0000ba, build: 0.92 },
  attal: { hair: 0x2b2119, hairStyle: 'side', shirt: WHITE, collar: 'tie', tie: 0xffd600, build: 0.9 },
  retailleau: { hair: 0x7b6b5b, hairStyle: 'parted', hairSide: 0x9b948b, glasses: 'round', shirt: WHITE, collar: 'tie', tie: 0xe1000f, bodyAccessory: whistle },
  lisnard: { hair: 0x4b3a2f, hairStyle: 'thick', hairSide: 0x6a5a4e, shirt: WHITE, collar: 'open' },
  melenchon: { hair: 0xaaa6a4, hairStyle: 'pompadour', hairSide: 0xbcb9b6, glasses: 'thin', glassesColor: 0x6d7078, shirt: DARK, collar: 'mao', build: 1.08 },
  // Glucksmann : cheveux très courts poivre et sel, chemise blanche col ouvert, veste bleu marine
  // (la palette du parti reste sur le kart et les accents).
  glucksmann: { hair: 0x5d5550, hairStyle: 'buzz', hairSide: 0x8a8580, shirt: WHITE, collar: 'open', suit: NAVY, build: 0.92 },
  roussel: {
    hair: 0x85827e,
    hairStyle: 'waves',
    hairSide: 0xa3a09b,
    shirt: WHITE,
    collar: 'tie',
    tie: 0xdd0000,
    build: 1.1,
  },
  zemmour: {
    hair: 0x2a2624,
    hairStyle: 'receding',
    // Lunettes rectangulaires à monture fine et sombre
    glasses: 'thin',
    glassesColor: DARK,
    shirt: WHITE,
    collar: 'tie',
    tie: 0xe4002b,
    build: 0.9,
    // Livre glissé sous le bras gauche
    bodyAccessory: (b) => b.box(0x170066, 0.06, 0.26, 0.2, -0.27, 0.3, 0.12, 0, 0, 0.15),
  },
  villepin: {
    hair: 0xe4e4ea,
    hairStyle: 'mane',
    shirt: WHITE,
    collar: 'tie',
    tie: 0xc9a24b,
    // Pochette tricolore
    bodyAccessory: (b) => {
      b.box(FR_BLUE, 0.03, 0.05, 0.02, -0.15, 0.42, 0.17);
      b.box(WHITE, 0.03, 0.05, 0.02, -0.12, 0.42, 0.17);
      b.box(FR_RED, 0.03, 0.05, 0.02, -0.09, 0.42, 0.17);
    },
  },
  arthaud: {
    hair: 0x35302d,
    hairStyle: 'pixie',
    hairSide: 0x5e5954,
    // Lunettes arrondies à monture écaille
    glasses: 'round',
    glassesColor: 0x33241f,
    shirt: 0xaa0000,
    collar: 'blouse',
    build: 0.9,
  },
  macron: {
    hair: 0x5c4430,
    hairStyle: 'side',
    shirt: WHITE,
    collar: 'tie',
    tie: 0xffd600,
    // Épinglette étoile dorée
    bodyAccessory: (b) => b.sparkle(GOLD, 0.04, -0.13, 0.42, 0.18),
  },
  merkel: { hair: 0xbd9660, hairStyle: 'shortBob', shirt: DARK, collar: 'blouse', handsDiamond: true, build: 1.05 },
  // Riner : très costaud, crâne rasé, judogi blanc (veste = colors.driver), pantalon blanc ;
  // ceinture noire et médailles via `accessories`.
  riner: { hair: 0x1c1714, hairStyle: 'shaved', shirt: 0xe4e4ea, collar: 'open', trousers: 0xf0f0f4, build: 1.4 },
  merz: { hair: 0xb3aca4, hairStyle: 'island', hairTop: 0xc3ab98, glasses: 'round', glassesColor: 0x232a40, shirt: WHITE, collar: 'tie', tie: 0xff8c00, build: 1.0 },
  hollande: { hair: 0x46352a, hairStyle: 'thinning', glasses: 'roundThin', glassesColor: 0x2b2a30, shirt: WHITE, collar: 'tie', tie: 0xc22f4e, tieTilt: 0.26 },
  // T-shirt gris à manches longues retroussées, ni veste ni cravate.
  poutou: { hair: 0xaaa7a3, hairStyle: 'thinning', hairTop: 0xd2b5a0, glasses: 'thin', glassesColor: 0x4a4c55, glassesUp: true, shirt: 0x7e868f, collar: 'tee', rolledSleeves: true, trousers: 0x33496b },
  boutin: {
    hair: 0x4d2c24,
    hairStyle: 'curly',
    glasses: 'rect',
    glassesColor: 0x2a1815,
    shirt: 0x8fd0f5,
    collar: 'scarf',
    // Boutons du tailleur
    bodyAccessory: (b) => {
      for (const y of [0.29, 0.21]) b.sphere(GOLD, 0.02, 0, y, 0.172, 1, 1, 0.6, 5, 3);
    },
    headAccessory: (b) => {
      for (const s of [-1, 1]) b.sphere(WHITE, 0.026, s * 0.385, 0.235, 0.02, 1, 1, 1, 6, 4); // perles
    },
  },
  lassalle: { hair: 0xaeada8, hairStyle: 'swept', shirt: WHITE, collar: 'open' },
  cheminade: { hair: 0xd3d0ca, hairStyle: 'ruffled', glasses: 'thin', glassesColor: 0x6d7078, shirt: WHITE, collar: 'tie', tie: 0xc1440e, hat: 'bubble' },
  washington: { hair: 0xf3f1ea, hairStyle: 'powdered', shirt: WHITE, collar: 'jabot', trousers: BUFF, hat: 'tricorne', bodyAccessory: uniform },
  // Veste blanc cassé à revers, haut prune.
  royal: {
    hair: 0x4a2e20,
    hairStyle: 'longSwept',
    shirt: 0x7a1f4b,
    collar: 'blouse',
    trousers: 0xe4ddd2,
    build: 0.92,
    bodyAccessory: (b) => {
      b.add(new THREE.ConeGeometry(0.1, 0.2, 3), 0x7a1f4b, 0, 0.43, 0.152, Math.PI, 0, 0, 1, 1, 0.3);
      for (const s of [-1, 1]) b.box(0xdcd5c8, 0.06, 0.22, 0.025, s * 0.082, 0.4, 0.172, -0.05, 0, s * 0.42);
      for (const y of [0.27, 0.19]) b.sphere(0x7a1f4b, 0.02, 0, y, 0.172, 1, 1, 0.6, 5, 3);
    },
  },
  sarkozy: { hair: 0x33251c, hairStyle: 'side', shirt: WHITE, collar: 'tie', tie: 0x3f86d8, hat: 'headband' },
  // Veste de velours brune à coudières, gilet et chemise claire.
  bayrou: {
    hair: 0xcfccc7,
    hairStyle: 'receded',
    hairTop: 0xd3c5b8,
    shirt: 0xf6efdc,
    collar: 'tie',
    tie: 0xc8561c,
    build: 1.05,
    bodyAccessory: (b) => {
      for (const s of [-1, 1]) {
        b.box(0x5f4c3b, 0.065, 0.22, 0.03, s * 0.1, 0.39, 0.166, -0.05, 0, s * 0.35);
        b.sphere(0x9a7650, 0.07, s * 0.205, 0.385, 0.31, 0.6, 0.85, 1.2, 7, 5); // coudières
      }
    },
  },
  // Tailleur bleu, chemisier blanc, pochette aux deux tiers bleue.
  pecresse: {
    hair: 0xc99a58,
    hairStyle: 'volumeBob',
    shirt: WHITE,
    collar: 'open',
    build: 0.92,
    bodyAccessory: (b) => {
      for (const s of [-1, 1]) b.box(0x3b4a88, 0.055, 0.22, 0.025, s * 0.095, 0.4, 0.168, -0.05, 0, s * 0.4);
      b.box(0x8fa3ea, 0.06, 0.04, 0.02, 0.145, 0.345, 0.168);
      b.box(WHITE, 0.03, 0.04, 0.02, 0.1, 0.345, 0.17);
    },
  },
  hamon: {
    hair: 0x32241b,
    hairStyle: 'brushed',
    shirt: 0xdcebf7,
    collar: 'open',
  },
  // Invité de plateau : micro-cravate et oreillette.
  dupontaignan: {
    hair: 0x84817d,
    hairStyle: 'parted',
    hairSide: 0xa5a29d,
    shirt: WHITE,
    collar: 'tie',
    tie: 0x3d6fc4,
    lapelMic: true,
    headAccessory: (b) => {
      b.sphere(DARK, 0.036, 0.4, 0.33, 0.0, 1, 1, 1, 6, 4);
      b.limb(DARK, 0.012, 0.4, 0.31, -0.02, 0.35, 0.12, -0.12, 4);
      b.limb(DARK, 0.012, 0.35, 0.12, -0.12, 0.17, -0.04, -0.14, 4);
    },
  },
  // Veste de travail verte boutonnée, deux grandes poches plaquées, haut clair. Aucun écusson.
  tondelier: {
    hair: 0x452b1b,
    hairStyle: 'longStraight',
    shirt: 0xf3efdf,
    collar: 'open',
    build: 0.94,
    bodyAccessory: (b) => {
      for (const s of [-1, 1]) {
        b.box(0x178a3d, 0.07, 0.13, 0.03, s * 0.085, 0.455, 0.162, -0.1, 0, s * 0.6); // col
        b.box(0x2cbf5c, 0.1, 0.12, 0.03, s * 0.105, 0.235, 0.158, 0.05, s * 0.45); // poches
        b.box(0x178a3d, 0.108, 0.035, 0.036, s * 0.105, 0.285, 0.16, 0.05, s * 0.45);
      }
      for (const y of [0.29, 0.22, 0.15]) b.sphere(0xf3efdf, 0.017, 0, y, 0.175, 1, 1, 0.6, 5, 3);
    },
  },
  // Petites lunettes rondes vert vif, bas sur le nez ; veste ardoise, haut blanc.
  joly: {
    hair: 0xdcbd84,
    hairStyle: 'feathered',
    glasses: 'round',
    glassesColor: 0x19d24b,
    glassesDrop: 0.24,
    glassesScale: 0.8,
    shirt: WHITE,
    collar: 'open',
    build: 0.94,
    bodyAccessory: (b) => {
      for (const s of [-1, 1]) b.box(0x465862, 0.055, 0.22, 0.025, s * 0.092, 0.4, 0.168, -0.05, 0, s * 0.42);
      for (const y of [0.25, 0.17]) b.sphere(0x1c272d, 0.018, 0, y, 0.172, 1, 1, 0.6, 5, 3);
    },
  },
  // Veste de toile brune sur chemise bleu clair ouverte ; la moustache a du relief.
  bove: {
    hair: 0x7d6b5a,
    hairStyle: 'brushed',
    hairSide: 0xa79d90,
    shirt: 0xa9cbe6,
    collar: 'open',
    build: 1.1,
    bodyAccessory: (b) => {
      for (const s of [-1, 1]) {
        b.box(0x6d5740, 0.06, 0.22, 0.025, s * 0.1, 0.4, 0.168, -0.05, 0, s * 0.42);
        b.box(0x4a3828, 0.1, 0.1, 0.03, s * 0.125, 0.2, 0.165, 0.05, s * 0.4);
      }
    },
    headAccessory: (b) => {
      for (const s of [-1, 1]) {
        b.add(new THREE.SphereGeometry(1, 6, 4), 0xb8966a, s * 0.07, 0.176, 0.318, 0, s * 0.35, -s * 0.5, 0.095, 0.045, 0.036);
        b.add(new THREE.SphereGeometry(1, 6, 4), 0xc6a981, s * 0.152, 0.092, 0.276, -0.15, s * 0.5, -s * 1.5, 0.075, 0.036, 0.028);
      }
    },
  },
  // Pull rouge à col en V sur t-shirt noir, sacoche en bandoulière.
  besancenot: {
    hair: 0x3a281c,
    hairStyle: 'brushed',
    shirt: 0x24242a,
    collar: 'blouse',
    trousers: 0x2c3a55,
    build: 0.92,
    bodyAccessory: (b) => {
      b.limb(0x6b4a2e, 0.018, 0.17, 0.5, 0.1, -0.17, 0.16, 0.18, 4);
      b.box(0x7d5634, 0.09, 0.17, 0.2, -0.24, 0.12, 0.04);
    },
  },
  // Veste gris-bleu, haut rouge.
  laguiller: {
    hair: 0x2b211d,
    hairStyle: 'fringe',
    shirt: 0xe03127,
    collar: 'blouse',
    build: 0.92,
    bodyAccessory: (b) => {
      for (const s of [-1, 1]) b.box(0x9fadbb, 0.055, 0.2, 0.025, s * 0.09, 0.4, 0.168, -0.05, 0, s * 0.42);
      b.add(new THREE.ConeGeometry(0.075, 0.2, 3), 0xe03127, 0, 0.42, 0.157, Math.PI, 0, 0, 1, 1, 0.3);
      for (const y of [0.25, 0.17]) b.sphere(0x5d6b78, 0.018, 0, y, 0.172, 1, 1, 0.6, 5, 3);
    },
  },
  cope: { hair: 0x54463b, hairStyle: 'receded', hairTop: 0x7d6754, hairSide: 0x6e6157, shirt: WHITE, collar: 'tie', tie: 0x2457c5, build: 0.94 },
  hue: { hair: 0x9c9185, hairStyle: 'horseshoe', hairSide: 0xa89d90, glasses: 'round', glassesColor: 0xd9a02a, shirt: WHITE, collar: 'tie', tie: 0xa8322d, build: 1.12,
    // Relief du collier sous le menton
    headAccessory: (b) => b.sphere(0xa3968a, 0.1, 0, -0.005, 0.19, 1.6, 0.6, 0.95, 8, 5),
  },
  // Tresses tirées en arrière et nouées, veste prune, foulard clair.
  taubira: {
    hair: 0x3b3432,
    hairStyle: 'cornrows',
    hairSide: 0x57504d,
    shirt: 0xf6ead2,
    collar: 'scarf',
    build: 0.95,
    bodyAccessory: (b) => {
      for (const s of [-1, 1]) b.box(0x93406f, 0.055, 0.2, 0.025, s * 0.115, 0.36, 0.165, -0.05, 0, s * 0.35);
      b.sphere(GOLD, 0.02, 0, 0.2, 0.172, 1, 1, 0.6, 5, 3);
    },
    headAccessory: (b) => {
      // Tresses nouées en chignon bas.
      b.sphere(0x37302e, 0.13, 0, 0.27, -0.39, 1.1, 0.95, 0.8, 8, 5);
      b.torus(0x57504d, 0.105, 0.03, 3, 9, 0, 0.27, -0.44, 0.1);
      b.torus(0x2b2523, 0.05, 0.028, 3, 7, 0, 0.27, -0.475, 0.1);
      for (const s of [-1, 1]) b.sphere(GOLD, 0.02, s * 0.375, 0.235, 0.0, 1, 1, 1, 5, 4);
    },
  },
  // T-shirt blanc à col en V, manches courtes ; cheveux clairs, fins et longs sur les côtés.
  durif: {
    hair: 0xb98250,
    hairStyle: 'wispy',
    hairTop: 0xd3a277,
    shirt: 0xe9b894,
    collar: 'open',
    rolledSleeves: true,
    trousers: 0x4a3d78,
    build: 0.94,
    bodyAccessory: (b) => {
      // Petite flûte de pan en sautoir.
      for (let i = 0; i < 5; i++) b.cyl(GOLD, 0.017, 0.017, 0.13 - i * 0.018, 5, -0.05 + i * 0.026, 0.25 + i * 0.009, 0.185);
      b.box(0x3d2a6d, 0.14, 0.02, 0.03, 0.002, 0.29, 0.188);
    },
  },
  // Costume sombre et cravate (campagne de 2002). Ni insigne ni pochette.
  jmlepen: { hair: 0xd9d4ca, hairStyle: 'receded', hairSide: 0xc3bdb2, shirt: 0xeaf1f8, collar: 'tie', tie: 0x3f5f9c, build: 1.14 },
  // Lot 6 (docs/pilotes-6.md). Salopette rayée sur t-shirt clair, écharpe tricolore de candidat.
  coluche: {
    hair: 0x3a2b22,
    hairStyle: 'ringlets',
    glasses: 'roundThin',
    glassesColor: 0x33302e,
    suit: 0xf6f1e4,
    shirt: 0x2f6fb5,
    collar: 'bib',
    trousers: 0x2f6fb5,
    build: 1.08,
    sash: true,
  },
  // Costume croisé ardoise, cravate à petits motifs, pochette blanche.
  balladur: {
    hair: 0xb1ada6,
    hairStyle: 'combedBack',
    hairSide: 0xa9abac,
    shirt: WHITE,
    collar: 'tie',
    tie: 0x7f9ab8,
    build: 1.08,
    bodyAccessory: (b) => doubleBreasted(b, 0x3a4160, 0xd8c48a, true),
  },
  // Grande silhouette : buste plus haut, costume civil sombre et croisé, cravate noire.
  degaulle: {
    hair: 0x8f8a84,
    hairStyle: 'flatParted',
    hairSide: 0xc2beb8,
    shirt: WHITE,
    collar: 'tie',
    tie: 0x15151a,
    tall: 0.13,
    bodyAccessory: (b) => doubleBreasted(b, 0x3b3e46, 0x55585f, false),
  },
  // Costume bleu, main levée pour saluer.
  chirac: {
    hair: 0x33271f,
    hairStyle: 'slicked',
    hairSide: 0x4c4038,
    shirt: WHITE,
    collar: 'tie',
    tie: 0xb3262e,
    tall: 0.06,
    build: 1.06,
    wave: true,
    bodyAccessory: (b) => {
      for (const s of [-1, 1]) b.box(0x2a60bd, 0.055, 0.22, 0.025, s * 0.095, 0.4, 0.168, -0.05, 0, s * 0.42);
    },
  },
  // Mince et droit : costume marine, cravate sombre à pois clairs, pochette.
  giscard: {
    hair: 0x5d5850,
    hairStyle: 'bareCrown',
    hairSide: 0x79766f,
    shirt: WHITE,
    collar: 'tie',
    tie: 0x1c2f52,
    tall: 0.06,
    build: 0.9,
    bodyAccessory: (b) => {
      for (const s of [-1, 1]) b.box(0x2c4d7c, 0.05, 0.22, 0.025, s * 0.09, 0.4, 0.168, -0.05, 0, s * 0.42);
      for (const [x, y] of [[-0.01, 0.45], [0.01, 0.41], [-0.01, 0.37], [0.01, 0.33]]) b.box(WHITE, 0.011, 0.011, 0.006, x, y, 0.187);
      b.box(WHITE, 0.06, 0.03, 0.02, 0.125, 0.355, 0.162, 0, 0, 0.12);
    },
  },
  // Chapeau de feutre noir, manteau sombre, longue écharpe rouge.
  mitterrand: {
    hair: 0x40352d,
    hairStyle: 'thinning',
    hairSide: 0x625850,
    shirt: 0xc4202b,
    collar: 'scarf',
    build: 1.06,
    hat: 'fedora',
    bodyAccessory: (b) => {
      for (const s of [-1, 1]) b.box(0x2d2d38, 0.07, 0.24, 0.025, s * 0.125, 0.36, 0.16, -0.05, 0, s * 0.3);
      // Un pan devant, long ; l'autre rejeté dans le dos.
      b.box(0xc4202b, 0.085, 0.27, 0.025, 0.055, 0.27, 0.192, -0.04, 0, 0.06);
      b.box(0xe0565c, 0.085, 0.02, 0.028, 0.063, 0.155, 0.194, -0.04, 0, 0.06);
      b.box(0xc4202b, 0.1, 0.34, 0.03, -0.1, 0.34, -0.19, 0.08, 0, -0.08);
      b.box(0xe0565c, 0.1, 0.025, 0.034, -0.085, 0.185, -0.203, 0.08, 0, -0.08);
    },
  },
  // Même allure que le convive du repas présidentiel (`track/props/repas/convives.ts`) : mèche blonde, costume marine, cravate sans fin.
  trump: {
    hair: 0xf2cf6a,
    hairStyle: 'swoop',
    hairSide: 0xdcb452,
    shirt: WHITE,
    collar: 'tie',
    tie: 0xd0202c,
    build: 1.12,
    headAccessory: trumpSwoop,
    bodyAccessory: (b) => {
      for (const s of [-1, 1]) b.box(0x2a3b66, 0.06, 0.24, 0.025, s * 0.1, 0.4, 0.17, -0.05, 0, s * 0.42);
      b.box(0xd0202c, 0.085, 0.3, 0.025, 0, 0.27, 0.2, -0.06);
      b.box(0xd0202c, 0.115, 0.05, 0.27, 0, 0.115, 0.32, 0.12);
      b.box(0xb01822, 0.115, 0.12, 0.028, 0, 0.05, 0.455, -0.1);
    },
  },
};

export const GENERIC_DRIVER: DriverSpec = { hair: 0x3a2a1e, hairStyle: 'short', shirt: WHITE, collar: 'tie', tie: DARK };

export function driverSpecFor(id: string): DriverSpec {
  return DRIVER_SPECS[id] ?? customLook(id)?.driver ?? GENERIC_DRIVER;
}

const BRACELET = 0x1a1a1a;
const DIODE = 0x3be36b;
const BELT = 0x111111;

/**
 * Accessoires visuels (DESIGN §10, aucun effet de jeu, aucun texte).
 * Le bracelet est posé au poignet gauche : la cheville est masquée par la carrosserie en course.
 */
export const ACCESSORY_BUILDERS: Record<string, AccessoryFn> = {
  bracelet: (b, spec) => {
    const sh = 0.21 * (spec.build ?? 1);
    // Point à 85 % du bras gauche (épaule → main sur le volant)
    const t = 0.85;
    const x = -sh + t * (sh - 0.16);
    const y = 0.44 - t * 0.12;
    const z = t * 0.62;
    b.torus(BRACELET, 0.074, 0.022, 4, 10, x, y, z, 0.19);
    b.box(BRACELET, 0.08, 0.05, 0.08, x, y + 0.08, z);
    b.sphere(DIODE, 0.014, x, y + 0.108, z + 0.02, 1, 1, 1, 4, 3);
  },
  judogi: (b, spec) => {
    // Revers croisés du judogi (V sur la poitrine), blanc cassé
    const w = spec.build ?? 1;
    for (const s of [-1, 1]) b.box(0xdcdce2, 0.05, 0.3, 0.025, s * 0.06 * w, 0.36, 0.165, 0.15, 0, s * 0.45);
  },
  blackBelt: (b, spec) => {
    const w = spec.build ?? 1;
    // Tore horizontal à la taille, mis à l'échelle de la carrure (torse = capsule r 0.2 × (w, 1, 0.85))
    b.add(new THREE.TorusGeometry(0.2, 0.03, 4, 14), BELT, 0, 0.14, 0, Math.PI / 2, 0, 0, w * 1.02, 0.88, 1);
    // Nœud devant + deux pans
    b.box(BELT, 0.1, 0.06, 0.05, 0, 0.14, 0.18);
    for (const s of [-1, 1]) b.box(BELT, 0.04, 0.14, 0.025, s * 0.04, 0.06, 0.19, 0, 0, s * 0.25);
  },
  goldMedals: (b) => {
    // Trois médailles d'or sur rubans (tricolore neutre)
    const xs = [-0.09, 0, 0.09];
    const ribbons = [FR_BLUE, WHITE, FR_RED];
    for (let i = 0; i < 3; i++) {
      const x = xs[i];
      b.limb(ribbons[i], 0.012, x * 0.6, 0.5, 0.1, x, 0.33, 0.19, 4);
      b.cyl(GOLD, 0.045, 0.045, 0.015, 10, x, 0.3, 0.2, Math.PI / 2);
    }
  },
};
