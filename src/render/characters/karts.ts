/**
 * Carrosseries personnalisées des 22 karts (DESIGN §4.2, colonne « Kart »).
 * Repère châssis identique à render/KartModel : avant = +Z, roues de rayon 0.32 centrées à y = 0.32,
 * plancher ≈ 0.38, assise du pilote en (0, 0.5, -0.32), volant en (0, 0.8, 0.42).
 */
import * as THREE from 'three';
import { CHROME, DARK, FR_BLUE, FR_RED, GOLD, METAL, PartBuilder, WHITE } from './builder';
import { customLook } from './customLooks';

export interface ShapeParams {
  width: number;
  length: number;
  height: number;
  trackF: number;
  trackR: number;
  axleF: number;
  axleR: number;
}

/** Copie des silhouettes de KartModel (mêmes empattements / voies → même physique visuelle). */
const SHAPES: Record<string, ShapeParams> = {
  standard: { width: 1.3, length: 2.1, height: 0.22, trackF: 0.78, trackR: 0.82, axleF: 0.75, axleR: -0.8 },
  gros: { width: 1.55, length: 2.3, height: 0.42, trackF: 0.88, trackR: 0.92, axleF: 0.8, axleR: -0.85 },
  long: { width: 1.25, length: 2.9, height: 0.24, trackF: 0.76, trackR: 0.82, axleF: 1.15, axleR: -1.05 },
  fin: { width: 1.0, length: 1.9, height: 0.18, trackF: 0.68, trackR: 0.72, axleF: 0.7, axleR: -0.72 },
  haut: { width: 1.35, length: 2.2, height: 0.3, trackF: 0.8, trackR: 0.84, axleF: 0.78, axleR: -0.82 },
};

export function characterShape(kartShape: string | undefined): ShapeParams {
  return SHAPES[kartShape ?? 'standard'] ?? SHAPES.standard;
}

export interface KartColors {
  body: number;
  accent: number;
  driver: number;
}

export type KartBuilderFn = (b: PartBuilder, S: ShapeParams, c: KartColors) => void;

const PI = Math.PI;

/** Pièces communes : plancher (absent sous une coque), siège, colonne + volant, échappements. */
export function baseChassis(b: PartBuilder, S: ShapeParams, floor = true): void {
  const hl = S.length / 2;
  if (floor) b.box(DARK, S.width * 0.85, 0.1, S.length * 0.95, 0, 0.3, 0);
  b.box(DARK, 0.6, 0.12, 0.5, 0, 0.46, -0.35);
  b.box(DARK, 0.64, 0.55, 0.14, 0, 0.72, -0.64, -0.15);
  b.limb(METAL, 0.03, 0, 0.42, 0.78, 0, 0.78, 0.46);
  b.torus(DARK, 0.17, 0.035, 4, 10, 0, 0.8, 0.42, -0.9);
  for (const sx of [-0.32, 0.32]) b.cyl(METAL, 0.08, 0.1, 0.3, 6, sx, 0.45, -hl - 0.22, PI / 2);
}

/** Corps générique : caisse + nez + pontons + pare-chocs (utilisé par plusieurs karts). */
function tub(b: PartBuilder, S: ShapeParams, body: number, side: number, bumperF: number, bumperR = DARK): void {
  const hw = S.width / 2;
  const hl = S.length / 2;
  const yC = 0.38 + (S.height - 0.22) / 2;
  b.box(body, S.width, S.height, S.length, 0, yC, 0);
  b.add(new THREE.CylinderGeometry(0.3, 0.55, 0.9, 6), body, 0, 0.42, hl + 0.2, PI / 2, 0, 0, S.width / 1.3, 1, 0.55);
  b.box(bumperF, S.width + 0.3, 0.14, 0.3, 0, 0.34, hl + 0.55);
  b.box(bumperR, S.width + 0.2, 0.2, 0.25, 0, 0.42, -hl - 0.1);
  for (const s of [-1, 1]) b.box(side, 0.2, 0.18, S.length * 0.66, s * (hw + 0.07), 0.42, 0.05);
}

// ───────────────────────────── 22 karts ─────────────────────────────
// Teinte de parti = `c` (CharacterDef.colors, DESIGN §4.3). Les hex codés en dur ne servent qu'aux détails neutres
// (pneus, vitres, chrome, bois, fromage…) ou aux emblèmes non partisans (Europe, tricolore, tatami).

const WOOD = 0x8b5a2b;
const EU_BLUE = 0x003399;
const TATAMI_YELLOW = 0xf2c230;
const TATAMI_RED = 0xc8102e;

/** Le Pen : berline-kart carrée bleu marine RN, flamme stylisée blanche sur le capot (éolienne : accessoire `windTurbineRoof`). */
const lepen: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  tub(b, S, c.body, c.body, CHROME);
  b.box(c.body, S.width - 0.1, 0.35, 0.8, 0, 0.75, 0.8); // capot haut
  b.box(DARK, S.width - 0.3, 0.2, 0.05, 0, 0.75, 1.21); // calandre
  // Flamme : trois langues (accent blanc) posées à plat, pointant vers l'arrière
  b.add(new THREE.ConeGeometry(0.16, 0.55, 4), c.accent, 0, 0.95, 0.85, -PI / 2, 0, 0, 1, 1, 0.35);
  b.add(new THREE.ConeGeometry(0.1, 0.38, 4), c.accent, -0.2, 0.95, 0.88, -PI / 2, 0, 0.2, 1, 1, 0.35);
  b.add(new THREE.ConeGeometry(0.1, 0.38, 4), c.accent, 0.2, 0.95, 0.88, -PI / 2, 0, -0.2, 1, 1, 0.35);
  b.box(c.body, 1.4, 0.3, 0.55, 0, 0.75, -hl + 0.1); // coffre (porte l'éolienne démontée)
};

/** Bardella : kart fin et lustré bleu vif, chevrons blancs sur le capot (≠ Le Pen : plus clair, motif chevrons). */
const bardella: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  tub(b, S, c.body, c.accent, c.accent);
  b.cone(c.body, 0.22, 0.6, 6, 0, 0.5, hl + 0.25, PI / 2);
  // Chevrons (3 « V » pointant vers l'avant)
  for (let i = 0; i < 3; i++) {
    const z = hl - 0.25 - i * 0.28;
    for (const s of [-1, 1]) b.box(c.accent, 0.05, 0.025, 0.3, s * 0.1, 0.47, z, 0, s * 0.6, 0);
  }
  b.box(c.accent, 1.1, 0.05, 0.28, 0, 0.92, -hl - 0.05); // aileron fin
  for (const s of [-1, 1]) b.box(DARK, 0.05, 0.3, 0.05, s * 0.4, 0.75, -hl - 0.05);
};

/** Philippe : remorqueur du Havre bleu Horizons et jaune, défenses-pneus, cheminée, gants de boxe en pare-chocs. */
const philippe: KartBuilderFn = (b, S, c) => {
  const hw = S.width / 2;
  const hl = S.length / 2;
  b.box(c.body, S.width, 0.32, S.length, 0, 0.46, -0.05); // coque
  b.add(new THREE.CylinderGeometry(hw, hw, 0.32, 3), c.body, 0, 0.46, hl - 0.05, 0, 0, 0, 1, 1, 0.9); // étrave
  b.box(c.accent, S.width + 0.04, 0.06, S.length, 0, 0.64, -0.05); // liston jaune
  b.box(0x8b1e1e, S.width + 0.02, 0.06, S.length - 0.05, 0, 0.29, -0.05); // ligne de flottaison
  for (const s of [-1, 1]) for (const z of [-0.5, 0.2]) b.torus(DARK, 0.11, 0.045, 4, 8, s * (hw + 0.03), 0.48, z, 0, PI / 2, 0);
  // Timonerie blanche derrière le pilote + hublots
  b.box(WHITE, 0.9, 0.55, 0.45, 0, 0.92, -hl + 0.2);
  b.box(DARK, 0.7, 0.16, 0.02, 0, 1.02, -hl + 0.44);
  b.box(c.body, 1.0, 0.06, 0.55, 0, 1.22, -hl + 0.2);
  // Cheminée bandée
  b.cyl(c.body, 0.12, 0.14, 0.5, 8, 0.28, 1.45, -hl + 0.15);
  b.cyl(c.accent, 0.125, 0.125, 0.08, 8, 0.28, 1.55, -hl + 0.15);
  b.cyl(DARK, 0.12, 0.12, 0.06, 8, 0.28, 1.72, -hl + 0.15);
  // Gants de boxe en pare-chocs
  for (const s of [-1, 1]) {
    b.sphere(0xc81d25, 0.17, s * 0.26, 0.48, hl + 0.38, 1, 0.9, 1.1, 8, 5);
    b.sphere(0xc81d25, 0.07, s * 0.39, 0.52, hl + 0.33, 1, 1, 1, 6, 4); // pouce
    b.cyl(WHITE, 0.1, 0.1, 0.12, 8, s * 0.26, 0.48, hl + 0.18, PI / 2);
  }
};

/** Attal : kart sport compact jaune et bleu, chronomètre géant. */
const attal: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  tub(b, S, c.body, c.accent, c.accent);
  b.cone(c.body, 0.22, 0.5, 6, 0, 0.5, hl + 0.2, PI / 2);
  for (const s of [-1, 1]) b.box(c.accent, 0.12, 0.02, S.length * 0.95, s * 0.18, 0.5, 0); // bandes de course
  // Chronomètre géant sur mât arrière
  const z = -hl + 0.05;
  b.limb(METAL, 0.04, 0, 0.5, z, 0, 1.25, z);
  b.cyl(WHITE, 0.32, 0.32, 0.08, 14, 0, 1.55, z, PI / 2);
  b.torus(c.accent, 0.32, 0.05, 4, 14, 0, 1.55, z);
  b.cyl(c.accent, 0.05, 0.05, 0.12, 6, 0, 1.92, z);
  b.box(c.accent, 0.14, 0.06, 0.08, 0, 2.0, z);
  b.box(DARK, 0.03, 0.22, 0.02, 0, 1.63, z - 0.05, 0, 0, -0.4); // aiguille
  b.box(DARK, 0.03, 0.14, 0.02, 0, 1.6, z - 0.05, 0, 0, 1.2);
};

/** Retailleau : char à voile vendéen bleu LR à liserés rouges, voile blanche (mât avant, voile dans l'axe). */
const retailleau: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const hw = S.width / 2;
  b.box(c.body, 0.45, 0.22, S.length + 0.3, 0, 0.42, 0.1); // fuselage central
  b.cone(c.body, 0.22, 0.6, 6, 0, 0.42, hl + 0.55, PI / 2);
  b.box(c.accent, S.width + 0.3, 0.1, 0.22, 0, 0.42, -hl + 0.05); // traverse arrière
  b.box(c.accent, S.width + 0.1, 0.08, 0.18, 0, 0.36, hl - 0.05); // traverse avant
  for (const s of [-1, 1]) b.box(c.body, 0.16, 0.12, S.length * 0.5, s * (hw - 0.05), 0.42, -0.1);
  b.box(c.body, 0.62, 0.1, 0.9, 0, 0.52, -0.3); // baquet
  // Mât + bôme + voile triangulaire blanche à bande bleue
  // Mât déporté à droite pour ne pas masquer le pilote
  const mz = 0.55;
  const mx = 0.58;
  b.box(c.accent, mx + 0.1, 0.08, 0.14, mx / 2, 0.45, mz);
  b.limb(DARK, 0.035, mx, 0.45, mz, mx, 2.5, mz - 0.1);
  b.limb(DARK, 0.025, mx, 0.95, mz - 0.05, mx, 0.95, -hl - 0.1);
  b.add(new THREE.ConeGeometry(0.8, 1.45, 3), WHITE, mx + 0.03, 1.7, -0.25, 0, 0, 0, 0.05, 1, 1);
  b.box(c.body, 0.06, 0.12, 0.66, mx + 0.04, 1.42, -0.35);
};

/** Lisnard : décapotable de la Croisette turquoise et orange, pare-brise, tapis rouge roulé à l'arrière. */
const lisnard: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const hw = S.width / 2;
  tub(b, S, c.body, c.body, c.accent, c.accent);
  b.box(c.body, S.width, 0.22, 0.7, 0, 0.6, 0.75); // capot
  for (const s of [-1, 1]) b.box(c.accent, 0.04, 0.05, S.length, s * (hw + 0.01), 0.55, 0); // jonc orange
  b.box(0xbfe3f2, S.width - 0.15, 0.3, 0.04, 0, 0.86, 0.38, -0.35); // pare-brise
  b.box(c.accent, S.width - 0.1, 0.04, 0.06, 0, 1.0, 0.33, -0.35);
  for (const s of [-1, 1]) b.sphere(0xfff3b0, 0.08, s * 0.32, 0.6, hl + 0.12, 1, 1, 0.6, 6, 4); // phares
  b.cyl(0xc8102e, 0.16, 0.16, S.width - 0.1, 10, 0, 0.62, -hl + 0.1, 0, 0, PI / 2); // tapis rouge
  for (const s of [-1, 1]) b.cyl(c.accent, 0.165, 0.165, 0.04, 10, s * (hw - 0.05), 0.62, -hl + 0.1, 0, 0, PI / 2);
};

/** Mélenchon : tribune mobile violet LFI, tentures rouges (accent), pupitre en bois à l'avant avec micro. */
const melenchon: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const hw = S.width / 2;
  tub(b, S, c.body, c.body, c.accent);
  b.box(c.body, S.width + 0.1, 0.12, S.length + 0.1, 0, 0.56, 0); // estrade
  b.box(0xf4f4f4, S.width + 0.12, 0.04, S.length + 0.12, 0, 0.63, 0); // bord de l'estrade
  // Tentures festonnées sur les flancs
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.sphere(c.accent, 0.13, s * (hw + 0.07), 0.47, -0.75 + i * 0.5, 0.3, 0.6, 1.4, 6, 4);
  // Pupitre en bois
  b.box(WOOD, 0.7, 0.36, 0.35, 0, 0.82, 1.0);
  b.box(WOOD, 0.8, 0.06, 0.45, 0, 1.01, 0.97, 0.3);
  b.box(0xf4f4f4, 0.3, 0.1, 0.02, 0, 0.82, 1.18); // plaque
  // Micro sur col de cygne
  b.limb(DARK, 0.015, 0.22, 1.03, 1.0, 0.18, 1.3, 0.75, 4);
  b.sphere(DARK, 0.045, 0.18, 1.32, 0.73, 1, 1, 1.3, 6, 4);
  b.box(c.body, 1.4, 0.06, 0.32, 0, 1.0, -hl - 0.05); // aileron
};

/** Glucksmann : kart rose et prune, antenne à disque bleu Europe et couronne de 12 étoiles. */
const glucksmann: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  tub(b, S, c.body, c.accent, c.accent);
  b.box(c.accent, S.width * 0.5, 0.04, 0.9, 0, 0.5, 0.6); // capot prune
  b.limb(METAL, 0.025, 0.4, 0.5, -hl + 0.1, 0.4, 1.9, -hl + 0.1, 4);
  const cx = 0.4;
  const cy = 1.75;
  const cz = -hl + 0.1;
  b.cyl(EU_BLUE, 0.3, 0.3, 0.03, 12, cx, cy, cz, PI / 2);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2;
    b.sparkle(GOLD, 0.05, cx + Math.cos(a) * 0.22, cy + Math.sin(a) * 0.22, cz + 0.03);
  }
};

/** Roussel : camionnette d'épicier rouge PCF à liserés jaunes, auvent rayé, cloche à fromage sur le toit, baguette. */
const roussel: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const hw = S.width / 2;
  tub(b, S, c.body, c.body, CHROME);
  b.box(c.body, S.width - 0.1, 0.4, 0.6, 0, 0.72, 0.9); // capot de camionnette
  b.box(0xbfe3f2, S.width - 0.3, 0.2, 0.04, 0, 0.98, 0.6, -0.3);
  // Caisse arrière basse
  b.box(c.body, S.width, 0.5, 0.6, 0, 0.82, -hl + 0.25);
  // Auvent rayé (rouge / jaune) sur les flancs
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.box(i % 2 ? c.body : c.accent, 0.04, 0.12, 0.13, s * (hw + 0.1), 1.0, -hl + i * 0.13 - 0.02, 0, 0, s * 0.5);
  // Plateau + fromage + cloche
  const z = -hl + 0.25;
  const x = 0.36;
  b.cyl(WOOD, 0.34, 0.34, 0.04, 12, x, 1.09, z);
  b.cyl(0xf2c94c, 0.18, 0.18, 0.1, 10, x, 1.16, z);
  b.add(new THREE.SphereGeometry(0.3, 12, 5, 0, PI * 2, 0, PI / 2), 0xd8eef5, x, 1.11, z);
  b.sphere(c.accent, 0.05, x, 1.44, z, 1, 1, 1, 6, 4);
  // Baguette sur le flanc
  b.add(new THREE.CapsuleGeometry(0.05, 0.6, 2, 6), 0xd9a55b, hw + 0.12, 0.62, 0.3, PI / 2, 0, 0.15);
};

/** Zemmour : bibliothèque roulante bleu nuit Reconquête à liserés rouges, rayonnages de livres, pile de livres à l'arrière. */
const zemmour: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const hw = S.width / 2;
  const books = [0x2f5d8a, 0xe0c9a6, 0x3a7d44, 0x8b1e1e, 0xd4a017, 0x5b3a6e];
  tub(b, S, c.body, c.body, c.accent);
  // Rayonnage arrière (caisse ouverte vers les côtés, tranches colorées)
  b.box(c.body, S.width, 0.56, 0.55, 0, 0.8, -hl + 0.25);
  b.box(c.accent, S.width + 0.04, 0.04, 0.58, 0, 0.8, -hl + 0.25);
  for (const s of [-1, 1]) {
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 4; i++) {
        b.box(books[(i + row * 2) % books.length], 0.03, 0.2, 0.1, s * (hw + 0.01), 0.66 + row * 0.27, -hl + 0.07 + i * 0.12);
      }
    }
  }
  // Pile de livres sur le dessus, côté gauche (le pilote reste visible)
  for (let i = 0; i < 4; i++) b.box(books[i], 0.42 - i * 0.04, 0.08, 0.32, -0.38 + 0.03 * (i % 2 ? 1 : -1), 1.12 + i * 0.08, -hl + 0.25, 0, 0.1 * i, 0);
  // Capot avec lutrin
  b.box(c.body, S.width - 0.2, 0.3, 0.6, 0, 0.66, 0.9);
  b.box(c.accent, 0.45, 0.04, 0.32, 0, 0.84, 0.95, 0.35);
};

/** Villepin : limousine diplomatique bleu ardoise à filets or, calandre chromée, deux fanions tricolores. */
const villepin: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  tub(b, S, c.body, c.body, CHROME, CHROME);
  b.box(c.body, S.width - 0.2, 0.22, 1.2, 0, 0.6, 0.95); // long capot
  b.box(CHROME, S.width - 0.45, 0.2, 0.04, 0, 0.55, 1.56); // calandre
  b.box(c.accent, 0.06, 0.02, 2.4, 0, 0.72, 0.2); // filet or
  b.box(c.body, S.width, 0.3, 0.6, 0, 0.66, -hl + 0.3); // malle
  for (const s of [-1, 1]) {
    const x = s * 0.5;
    const z = 1.4;
    b.limb(CHROME, 0.015, x, 0.7, z, x, 1.15, z, 4);
    b.box(FR_BLUE, 0.02, 0.16, 0.1, x, 1.06, z - 0.06);
    b.box(WHITE, 0.02, 0.16, 0.1, x, 1.06, z - 0.16);
    b.box(FR_RED, 0.02, 0.16, 0.1, x, 1.06, z - 0.26);
  }
};

/** Arthaud : vélo-cargo motorisé rouge LO (quadricycle), caisse avant blanche, mégaphone. */
const arthaud: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  b.box(c.body, 0.3, 0.12, S.length, 0, 0.42, 0); // poutre de cadre
  b.limb(c.body, 0.05, 0, 0.45, -0.25, 0, 0.42, -hl + 0.05);
  b.limb(c.body, 0.05, 0, 0.45, 0.3, 0, 0.82, 0.38); // tube de direction
  for (const s of [-1, 1]) b.box(c.body, 0.1, 0.1, 0.5, s * 0.6, 0.4, -0.75);
  b.box(c.body, S.width + 0.2, 0.08, 0.1, 0, 0.4, -0.75);
  // Caisse cargo avant
  b.box(c.accent, S.width, 0.42, 0.62, 0, 0.66, hl - 0.2);
  b.box(c.body, S.width + 0.04, 0.05, 0.66, 0, 0.88, hl - 0.2);
  // Mégaphone sur la caisse
  b.cyl(WHITE, 0.2, 0.06, 0.45, 10, 0.22, 1.05, hl - 0.15, PI / 2);
  b.cyl(DARK, 0.06, 0.06, 0.12, 6, 0.22, 1.05, hl - 0.43, PI / 2);
  b.limb(DARK, 0.02, 0.22, 0.9, hl - 0.25, 0.22, 1.0, hl - 0.25, 4);
  // Fanion rouge sur hampe
  b.limb(METAL, 0.015, -0.4, 0.45, -hl + 0.1, -0.4, 1.8, -hl + 0.1, 4);
  b.box(c.body, 0.02, 0.22, 0.34, -0.4, 1.68, -hl - 0.07);
};

/**
 * Riner : « tatami roulant » bleu judo bordé de blanc, liserés jaune/rouge façon bord de tapis,
 * tapis roulé à l'arrière, un anneau doré décoratif par flanc (générique, pas de symbole olympique).
 */
const riner: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const hw = S.width / 2;
  tub(b, S, c.body, c.accent, TATAMI_YELLOW, TATAMI_RED);
  // Bloc de tatami sur le capot, cadre blanc + bord jaune
  b.box(c.accent, S.width - 0.02, 0.06, 0.9, 0, 0.72, 0.75);
  b.box(c.body, S.width - 0.16, 0.12, 0.78, 0, 0.77, 0.75);
  b.box(TATAMI_YELLOW, S.width - 0.02, 0.05, 0.06, 0, 0.72, 1.22);
  // Liserés rouges le long du plateau
  for (const s of [-1, 1]) b.box(TATAMI_RED, 0.06, 0.05, S.length * 0.9, s * (hw - 0.03), 0.71, -0.05);
  // Coutures du tatami (lignes blanches transversales)
  for (let i = 0; i < 2; i++) b.box(c.accent, S.width - 0.18, 0.015, 0.03, 0, 0.835, 0.55 + i * 0.4);
  // Tapis roulé derrière le pilote, extrémités blanches
  b.cyl(c.body, 0.2, 0.2, S.width - 0.25, 10, 0, 0.88, -hl + 0.15, 0, 0, PI / 2);
  for (const s of [-1, 1]) b.cyl(c.accent, 0.205, 0.205, 0.05, 10, s * (hw - 0.15), 0.88, -hl + 0.15, 0, 0, PI / 2);
  // Un anneau doré décoratif par flanc (sur les pontons)
  for (const s of [-1, 1]) b.torus(GOLD, 0.13, 0.025, 4, 12, s * (hw + 0.18), 0.44, 0.15, 0, PI / 2, 0);
};

/** Macron (invité) : kart « Jupiter » marine à double bande jaune (inversion d'Attal), grande étoile et constellation. */
const macron: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const hw = S.width / 2;
  tub(b, S, c.body, c.body, c.accent);
  b.cone(c.body, 0.22, 0.55, 6, 0, 0.52, hl + 0.2, PI / 2);
  b.star(c.accent, 0.3, 0.06, 0, 0.82, hl - 0.05, -0.2); // étoile de capot
  for (const s of [-1, 1]) b.box(c.accent, 0.1, 0.02, S.length * 0.9, s * 0.17, 0.5, -0.05); // double bande
  const pts: [number, number, number][] = [
    [-0.4, 0.5, 0.3], [0.45, 0.5, -0.1], [-0.25, 0.5, -0.8], [0.3, 0.5, 0.75], [-0.5, 0.5, 0.85], [0.55, 0.5, -0.7],
  ];
  for (const [x, y, z] of pts) b.sparkle(c.accent, 0.06, x, y, z, -PI / 2);
  for (const s of [-1, 1]) b.sparkle(c.accent, 0.07, s * (hw + 0.18), 0.42, 0.05, 0, PI / 2, 0);
  b.box(c.body, 1.4, 0.06, 0.32, 0, 0.98, -hl - 0.1); // aileron
  b.star(c.accent, 0.16, 0.05, 0, 1.12, -hl - 0.1);
  for (const s of [-1, 1]) b.box(DARK, 0.06, 0.3, 0.06, s * 0.5, 0.8, -hl - 0.1);
};

/** Merkel (invitée) : Chancellerie-mobile noir doux, cube à panneaux turquoise (blazer), oculus. */
const merkel: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const hw = S.width / 2;
  tub(b, S, c.body, c.body, c.accent);
  b.box(c.body, S.width - 0.1, 0.2, 0.75, 0, 0.66, 0.85);
  // Cube de la Chancellerie (bas, pour laisser voir le pilote)
  b.box(0xece7dc, S.width - 0.1, 0.5, 0.55, 0, 0.84, -hl + 0.32);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box(c.accent, 0.03, 0.36, 0.15, s * (hw - 0.04), 0.84, -hl + 0.14 + i * 0.18);
  b.cyl(0x9cc6d9, 0.16, 0.16, 0.04, 12, 0, 0.86, -hl + 0.04, PI / 2); // oculus
  b.torus(0xece7dc, 0.16, 0.035, 4, 12, 0, 0.86, -hl + 0.03);
  b.box(c.body, S.width, 0.06, 0.62, 0, 1.12, -hl + 0.32); // toit
  // Double bande de capot turquoise
  for (const s of [-1, 1]) b.box(c.accent, 0.16, 0.03, 0.6, s * 0.2, 0.77, 0.85);
};

/** Merz (invité) : kart orange très allongé, damier noir sur le capot, ailes, empennage et hélice à l'avant. */
const merz: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  tub(b, S, c.body, c.body, c.body);
  b.box(c.body, S.width - 0.3, 0.2, 1.1, 0, 0.6, 0.95);
  // Damier (accent noir) sur le capot : 2 × 4 cases, une sur deux
  for (let r = 0; r < 4; r++) for (let q = 0; q < 2; q++) if ((r + q) % 2 === 0) b.box(c.accent, 0.22, 0.02, 0.24, -0.11 + q * 0.22, 0.71, 0.6 + r * 0.24);
  b.cone(c.body, 0.25, 0.4, 8, 0, 0.55, hl + 0.45, PI / 2);
  // Hélice
  b.cone(c.accent, 0.1, 0.2, 8, 0, 0.55, hl + 0.75, PI / 2);
  b.box(0x5a5a5f, 0.1, 0.9, 0.03, 0, 0.55, hl + 0.68, 0, 0, 0.5);
  // Ailes
  for (const s of [-1, 1]) {
    b.box(c.body, 0.7, 0.05, 0.42, s * 0.9, 0.55, 0.2, 0, 0, s * 0.08);
    b.box(c.accent, 0.12, 0.06, 0.42, s * 1.22, 0.58, 0.2, 0, 0, s * 0.08);
  }
  // Empennage
  b.box(c.body, 0.06, 0.55, 0.45, 0, 1.0, -hl + 0.05);
  b.box(c.accent, 0.07, 0.15, 0.3, 0, 1.25, -hl);
  b.box(c.body, 1.1, 0.05, 0.3, 0, 0.75, -hl - 0.05);
  for (const s of [-1, 1]) b.box(c.accent, 0.15, 0.06, 0.3, s * 0.5, 0.76, -hl - 0.05);
};

type P3 = readonly [number, number, number];
/**
 * Bordage : surface réglée entre deux lignes de points, tournée d'un seul côté (`flip` l'inverse). Une paroi mince se
 * fait en deux surfaces écartées de plus que le contour du joueur, sinon son côté noir recouvre l'autre.
 */
function sheet(b: PartBuilder, color: number, a: readonly P3[], c: readonly P3[], flip = false): void {
  const pos: number[] = [];
  for (let i = 1; i < a.length; i++) {
    const [p, q, r, s] = [a[i - 1], a[i], c[i], c[i - 1]];
    for (const v of flip ? [p, r, q, p, s, r] : [p, q, r, p, r, s]) pos.push(v[0], v[1], v[2]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  b.add(g, color, 0, 0, 0);
}

/** Hollande : pédalo à roues, deux flotteurs roses, pont blanc, roue à aubes à l'arrière, petit nuage gris au bout d'une tige. */
const hollande: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const deep = 0xc23d68;
  for (const s of [-1, 1]) {
    const x = s * 0.7;
    b.add(new THREE.CapsuleGeometry(0.23, 2.25, 4, 10), c.body, x, 0.76, 0.05, PI / 2);
    b.cyl(c.body, 0.12, 0.23, 0.55, 10, x, 0.86, 1.38, PI / 2 - 0.4); // proue relevée
    b.sphere(c.body, 0.13, x, 0.965, 1.63, 1, 1, 1, 8, 6);
    b.box(c.accent, 0.07, 0.03, 2.1, x, 0.985, -0.05); // filet blanc
    b.torus(deep, 0.235, 0.03, 4, 12, x, 0.76, 0.75);
    b.torus(deep, 0.235, 0.03, 4, 12, x, 0.76, -0.75);
  }
  // Pont blanc, dossier, proue plate entre les flotteurs
  b.box(c.accent, 1.1, 0.12, S.length + 0.5, 0, 0.44, 0.1);
  b.box(c.body, 0.95, 0.05, 0.3, 0, 0.52, hl + 0.12);
  b.box(c.accent, 0.72, 0.42, 0.1, 0, 0.78, -0.75, -0.15);
  // Pédalier devant le pilote
  b.limb(METAL, 0.03, -0.26, 0.6, 0.62, 0.26, 0.6, 0.62);
  for (const s of [-1, 1]) {
    b.box(METAL, 0.03, 0.2, 0.05, s * 0.2, 0.6 + s * 0.07, 0.62);
    b.box(DARK, 0.15, 0.035, 0.12, s * 0.2, 0.6 + s * 0.16, 0.62);
  }
  // Roue à aubes
  const z = -hl - 0.28;
  b.limb(METAL, 0.05, -0.5, 0.8, z, 0.5, 0.8, z);
  for (let i = 0; i < 4; i++) b.box(i % 2 ? c.body : c.accent, 0.72, 0.7, 0.045, 0, 0.8, z, (i * PI) / 4);
  for (const s of [-1, 1]) b.torus(deep, 0.32, 0.03, 4, 14, s * 0.38, 0.8, z, 0, PI / 2, 0);
  // Nuage sur sa tige, à gauche : la droite est réservée au graphique du pouvoir
  b.limb(METAL, 0.018, 0.62, 0.95, -0.95, 0.74, 1.85, -1.0, 5);
  b.sphere(0xaab2bd, 0.2, 0.74, 2.0, -1.0, 1.15, 0.9, 1, 9, 6);
  b.sphere(0xb9c0ca, 0.15, 0.96, 1.94, -1.0, 1.1, 0.85, 1, 8, 5);
  b.sphere(0x9ca4b0, 0.15, 0.53, 1.93, -1.0, 1.1, 0.85, 1, 8, 5);
};

/** Poutou : chariot d'atelier en tôle, grosse caisse à outils rouge à l'arrière, clé plate géante en aileron, « 8 » peint à la main. */
const poutou: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const hw = S.width / 2;
  const light = 0x8a939f;
  // Bac en tôle à rebords, montants d'angle
  b.box(c.body, S.width, 0.16, S.length + 0.3, 0, 0.42, 0.05);
  for (const s of [-1, 1]) {
    b.box(c.body, 0.05, 0.24, S.length + 0.3, s * hw, 0.58, 0.05);
    b.box(light, 0.09, 0.05, S.length + 0.34, s * hw, 0.71, 0.05);
    for (const z of [-0.45, 0.15, 0.75]) b.box(light, 0.03, 0.26, 0.07, s * (hw + 0.03), 0.56, z);
  }
  b.box(c.body, S.width, 0.24, 0.05, 0, 0.58, hl + 0.2);
  b.box(light, S.width + 0.09, 0.05, 0.09, 0, 0.71, hl + 0.2);
  // Capot incliné et son « 8 » de travers
  b.box(c.body, S.width - 0.1, 0.06, 0.62, 0, 0.73, 0.86, 0.12);
  const eight = (x: number, y: number, z: number, rx: number, k: number): void => {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, 0.12)).setPosition(x, y, z);
    for (const s of [-1, 1]) b.addMatrix(new THREE.TorusGeometry(0.075 * k, 0.026 * k, 4, 9).translate(0, s * 0.077 * k, 0), WHITE, m);
  };
  eight(0, 0.775, 0.9, -PI / 2 + 0.12, 1.25);
  // Barre de poussée à l'avant, en guise de pare-chocs
  for (const s of [-1, 1]) b.limb(CHROME, 0.035, s * 0.42, 0.42, hl + 0.2, s * 0.42, 0.46, hl + 0.5);
  b.limb(c.accent, 0.05, -0.5, 0.46, hl + 0.5, 0.5, 0.46, hl + 0.5, 8);
  // Caisse à outils : tiroirs, couvercle à deux pans, fermoirs
  const z = -hl - 0.02;
  const back = z - 0.29;
  b.box(c.accent, 1.06, 0.4, 0.56, 0, 0.7, z);
  b.add(new THREE.CylinderGeometry(0.3, 0.4, 0.14, 4).rotateY(PI / 4), c.accent, 0, 0.97, z, 0, 0, 0, 1.87, 1, 0.98);
  b.box(DARK, 1.07, 0.025, 0.57, 0, 0.9, z);
  b.box(DARK, 1.07, 0.02, 0.57, 0, 0.68, z);
  for (const s of [-1, 1]) {
    b.box(CHROME, 0.1, 0.1, 0.04, s * 0.38, 0.9, back);
    b.box(CHROME, 0.2, 0.035, 0.04, s * 0.32, 0.58, back);
  }
  eight(0, 0.73, back - 0.01, 0, 0.85);
  // Clé plate en aileron : œil à gauche, fourche à droite, inclinée vers la caméra
  const wy = 1.17;
  const wz = z - 0.12;
  for (const s of [-1, 1]) b.limb(METAL, 0.035, s * 0.36, 0.95, z, s * 0.36, wy - 0.03, wz, 5);
  const w = new THREE.Matrix4().makeRotationX(0.75).setPosition(0, wy, wz);
  const bit = (g: THREE.BufferGeometry, color = CHROME): void => b.addMatrix(g, color, w);
  bit(new THREE.BoxGeometry(1.1, 0.15, 0.07));
  bit(new THREE.BoxGeometry(0.8, 0.05, 0.085), METAL);
  bit(new THREE.TorusGeometry(0.15, 0.065, 5, 10).translate(0.68, 0, 0));
  bit(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 10).rotateX(PI / 2).translate(-0.6, 0, 0));
  for (const s of [-1, 1]) bit(new THREE.BoxGeometry(0.3, 0.11, 0.08).rotateZ(s * 0.15).translate(-0.8, s * 0.13, 0));
};

/** Boutin : maisonnette sur roues, murs crème, toit bleu à deux pans derrière elle, volets, cheminée, boîte aux lettres et barrière blanche. */
const boutin: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const hw = S.width / 2;
  const roof = 0x4f9fd6;
  const dark = 0x2f6ea8;
  b.box(c.body, S.width, 0.34, S.length, 0, 0.5, 0);
  b.box(0xc9b48e, S.width + 0.06, 0.08, S.length + 0.06, 0, 0.35, 0); // soubassement
  // Façade avant : porte et deux fenêtres, sous un auvent bleu
  b.box(c.body, S.width - 0.1, 0.3, 0.5, 0, 0.72, hl - 0.2);
  b.box(roof, S.width + 0.08, 0.06, 0.66, 0, 0.9, hl - 0.16, 0.14);
  b.box(dark, 0.26, 0.4, 0.04, 0, 0.62, hl + 0.07);
  for (const s of [-1, 1]) {
    b.box(0xaee3ff, 0.2, 0.2, 0.04, s * 0.42, 0.67, hl + 0.06);
    // Fenêtre et volets sur les flancs
    b.box(0xaee3ff, 0.04, 0.2, 0.26, s * (hw + 0.005), 0.55, 0.05);
    for (const v of [-1, 1]) b.box(c.accent, 0.05, 0.24, 0.12, s * (hw + 0.015), 0.55, 0.05 + v * 0.2);
  }
  // Barrière blanche en pare-chocs
  for (let i = 0; i < 7; i++) {
    const x = -0.6 + i * 0.2;
    b.box(WHITE, 0.09, 0.26, 0.04, x, 0.4, hl + 0.4);
    b.cone(WHITE, 0.064, 0.09, 4, x, 0.57, hl + 0.4, 0, PI / 4);
  }
  for (const y of [0.34, 0.47]) b.box(WHITE, 1.4, 0.045, 0.03, 0, y, hl + 0.36);
  for (const s of [-1, 1]) b.box(WHITE, 0.05, 0.05, 0.34, s * 0.45, 0.4, hl + 0.2);
  // Boîte aux lettres
  b.limb(WOOD, 0.03, 0.58, 0.5, hl + 0.2, 0.58, 0.95, hl + 0.2, 5);
  b.box(c.accent, 0.19, 0.17, 0.28, 0.58, 1.02, hl + 0.2);
  b.cyl(c.accent, 0.095, 0.095, 0.28, 8, 0.58, 1.1, hl + 0.2, PI / 2);
  b.box(0xe05a4e, 0.02, 0.14, 0.05, 0.7, 1.14, hl + 0.2);
  // Maison derrière le siège : pignon vers l'arrière, faîte sous la nuque
  const z = -hl - 0.02;
  const d = 0.6;
  b.box(c.body, S.width - 0.05, 0.34, d, 0, 0.72, z);
  b.add(new THREE.CylinderGeometry(1, 1, 1, 3).rotateX(-PI / 2).scale((hw - 0.03) * 1.1547, 0.25, d), c.body, 0, 1.0, z);
  const slope = Math.atan2(0.36, hw);
  for (const s of [-1, 1]) b.box(roof, 0.92, 0.075, d + 0.2, s * 0.4, 1.07, z, 0, 0, -s * slope);
  b.box(dark, 0.09, 0.07, d + 0.22, 0, 1.28, z);
  const f = z - d / 2;
  b.box(dark, 0.25, 0.38, 0.04, 0, 0.7, f); // porte de derrière
  b.sphere(GOLD, 0.025, 0.08, 0.7, f - 0.03, 1, 1, 1, 5, 3);
  for (const s of [-1, 1]) {
    b.box(0xaee3ff, 0.18, 0.22, 0.04, s * 0.4, 0.73, f);
    for (const v of [-1, 1]) b.box(c.accent, 0.085, 0.27, 0.06, s * 0.4 + v * 0.14, 0.73, f);
  }
  // Cheminée sur le pan gauche
  b.box(0xb5533c, 0.17, 0.42, 0.17, 0.47, 1.25, z + 0.05);
  b.box(0x8f3f2d, 0.22, 0.06, 0.22, 0.47, 1.47, z + 0.05);
};

/** Lassalle : charrette de berger en bois et vert, roues à rayons, deux cloches devant, un mouton tourné vers les poursuivants. */
const lassalle: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const hw = S.width / 2;
  const plank = 0xa8743c;
  b.box(plank, S.width - 0.1, 0.12, S.length + 0.3, 0, 0.44, 0);
  for (const s of [-1, 1]) {
    // Ridelles évasées : deux lisses vertes, montants de bois
    for (const y of [0.62, 0.86]) b.box(c.body, 0.06, 0.12, S.length + 0.35, s * (hw - 0.05 + (y - 0.5) * 0.3), y, -0.02, 0, 0, -s * 0.28);
    for (let i = 0; i < 5; i++) b.limb(plank, 0.032, s * (hw - 0.1), 0.42, -1.05 + i * 0.52, s * (hw + 0.09), 1.0, -1.05 + i * 0.52, 5);
    // Brancards
    b.limb(WOOD, 0.045, s * 0.42, 0.46, hl, s * 0.34, 0.6, hl + 0.75);
    // Lanière et cloche
    b.limb(WOOD, 0.03, s * 0.3, 0.98, hl + 0.12, s * 0.3, 0.86, hl + 0.2, 4);
    b.cyl(GOLD, 0.07, 0.15, 0.2, 9, s * 0.3, 0.76, hl + 0.22);
    b.torus(0xc89a2e, 0.145, 0.022, 4, 10, s * 0.3, 0.665, hl + 0.22, PI / 2);
    b.sphere(DARK, 0.04, s * 0.3, 0.64, hl + 0.22, 1, 1, 1, 5, 4);
  }
  // Face avant et banc
  b.box(c.body, S.width - 0.05, 0.3, 0.07, 0, 0.66, hl + 0.08);
  b.box(plank, S.width + 0.1, 0.08, 0.1, 0, 0.98, hl + 0.1);
  for (const s of [-1, 1]) b.limb(plank, 0.035, s * 0.5, 0.5, hl + 0.1, s * 0.5, 0.98, hl + 0.1, 5);
  b.limb(WOOD, 0.045, -0.36, 0.6, hl + 0.72, 0.36, 0.6, hl + 0.72);
  b.box(c.body, S.width - 0.1, 0.2, 0.07, 0, 0.58, -hl - 0.14); // hayon bas : le mouton dépasse
  // Paille et mouton
  b.sphere(0xe0c060, 0.5, 0, 0.5, -hl + 0.12, 1.05, 0.35, 0.62, 9, 5);
  const wool = 0xfaf6ea;
  const z = -hl + 0.02;
  b.sphere(wool, 0.27, 0, 0.88, z, 1.15, 0.95, 1, 9, 6);
  for (const s of [-1, 1]) b.sphere(0xf0e9d6, 0.19, s * 0.23, 0.86, z - 0.03, 1, 1, 1.1, 8, 5);
  b.sphere(wool, 0.18, 0, 1.04, z - 0.18, 1.1, 0.75, 0.9, 8, 5); // toupet
  const face = 0x25222a;
  b.sphere(face, 0.15, 0, 0.93, z - 0.32, 0.88, 1.1, 0.95, 8, 6);
  for (const s of [-1, 1]) {
    b.sphere(face, 0.09, s * 0.2, 1.0, z - 0.27, 1.35, 0.5, 0.6, 7, 4); // oreilles
    b.sphere(0xffffff, 0.038, s * 0.058, 0.98, z - 0.445, 1, 1, 0.6, 6, 4);
    b.sphere(0x101014, 0.019, s * 0.055, 0.98, z - 0.468, 1, 1, 0.6, 5, 3);
  }
  b.sphere(GOLD, 0.05, 0, 0.73, z - 0.4, 1, 1, 1, 6, 4);
  // Bâton de marche dressé, à gauche
  b.limb(WOOD, 0.032, 0.6, 0.45, -0.95, 0.72, 2.0, -1.0, 6);
  b.add(new THREE.TorusGeometry(0.11, 0.032, 5, 9, PI * 1.15), WOOD, 0.62, 2.0, -1.0);
};

/** Cheminade : fusée couchée sur quatre roues, cône rouge martien, hublots, trois ailerons et tuyère. */
const cheminade: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const grey = 0xaeb7c6;
  // Baquet : flancs bas autour du pilote
  for (const s of [-1, 1]) b.add(new THREE.CapsuleGeometry(0.2, 1.7, 3, 8), c.body, s * 0.44, 0.5, -0.1, PI / 2, 0, 0, 1, 1, 1.15);
  b.box(c.body, 0.95, 0.16, 1.9, 0, 0.42, -0.1);
  // Avant : fût puis cône à pointe ronde
  b.cyl(c.body, 0.44, 0.46, 0.85, 14, 0, 0.56, 1.08, PI / 2);
  b.sphere(grey, 0.44, 0, 0.56, 0.66, 1, 1, 0.12, 14, 5); // cloison
  b.torus(c.accent, 0.455, 0.025, 4, 16, 0, 0.56, 0.86);
  b.cyl(c.accent, 0.27, 0.44, 0.5, 14, 0, 0.56, hl + 0.3, PI / 2);
  b.cyl(c.accent, 0.1, 0.27, 0.38, 14, 0, 0.56, hl + 0.74, PI / 2);
  b.sphere(c.accent, 0.1, 0, 0.56, hl + 0.93, 1, 1, 1, 8, 6);
  // Arrière : réservoir, bande rouge, tuyère rougeoyante
  b.cyl(c.body, 0.46, 0.46, 0.75, 14, 0, 0.7, -1.12, PI / 2);
  b.sphere(c.body, 0.46, 0, 0.7, -0.76, 1, 1, 0.3, 14, 6);
  b.torus(c.accent, 0.47, 0.03, 4, 16, 0, 0.7, -0.95);
  b.cyl(grey, 0.46, 0.34, 0.14, 14, 0, 0.7, -hl - 0.1, PI / 2);
  b.cyl(0x4a4f5a, 0.2, 0.33, 0.34, 12, 0, 0.7, -hl - 0.3, PI / 2);
  b.cyl(0xffa23a, 0.25, 0.25, 0.1, 12, 0, 0.7, -hl - 0.44, PI / 2);
  b.cyl(0xffe08a, 0.13, 0.13, 0.12, 10, 0, 0.7, -hl - 0.45, PI / 2);
  // Hublots
  for (const s of [-1, 1]) {
    b.torus(grey, 0.1, 0.025, 4, 10, s * 0.445, 0.68, 1.12, 0, PI / 2, 0);
    b.cyl(0x7cc4ee, 0.095, 0.095, 0.03, 10, s * 0.44, 0.68, 1.12, 0, 0, PI / 2);
  }
  // Trois ailerons en flèche : un dressé (mince), deux sur les côtés
  const fin = (rz: number, len: number): void => {
    const sh = new THREE.Shape();
    sh.moveTo(0.36, 0.42);
    sh.lineTo(0.36, -0.3);
    sh.lineTo(0.4 + len, -0.48);
    sh.lineTo(0.4 + len, -0.2);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.055, bevelEnabled: false, curveSegments: 1 });
    g.translate(0, 0, -0.0275).rotateX(PI / 2).rotateZ(rz).translate(0, 0.7, -1.25);
    b.add(g, c.accent, 0, 0, 0);
  };
  fin(PI / 2, 0.4);
  fin(0.12, 0.62);
  fin(PI - 0.12, 0.62);
};

/** Washington : barque à roues en bois, proue dorée relevée, rames rangées à bord, petit drapeau à treize étoiles. */
const washington: KartBuilderFn = (b, S, c) => {
  // Essieux
  for (const [x, z] of [[S.trackF, S.axleF], [S.trackR, S.axleR]]) b.limb(METAL, 0.045, -x, 0.32, z, x, 0.32, z, 4);
  // Couples de la coque : z, demi-largeur et hauteur en haut, puis en bas
  const ribs: readonly (readonly [number, number, number, number, number])[] = [
    [-1.55, 0.6, 1.0, 0.44, 0.34],
    [-1.05, 0.78, 0.9, 0.5, 0.28],
    [-0.4, 0.86, 0.85, 0.52, 0.26],
    [0.3, 0.86, 0.85, 0.52, 0.26],
    [0.95, 0.76, 0.9, 0.42, 0.29],
    [1.5, 0.52, 0.96, 0.26, 0.42],
    [1.9, 0.25, 1.05, 0.1, 0.56],
    [2.15, 0.03, 1.14, 0.02, 0.78],
  ];
  const line = (s: number, t: number, inset = 0): P3[] => ribs.map(([z, wt, yt, wb, yb]) => [s * Math.max(0.005, wb + (wt - wb) * t ** 0.8 - inset), yb + (yt - yb) * t, z] as const);
  const tones = [0x5d3d22, c.body, 0x94683f];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) sheet(b, tones[i], line(s, i / 3), line(s, (i + 1) / 3), s > 0);
    sheet(b, 0xa87a4c, line(s, 0.2, 0.07), line(s, 1, 0.07), s < 0); // vaigrage
    const top = line(s, 1);
    for (let i = 1; i < top.length; i++) b.limb(c.accent, 0.045, ...top[i - 1], ...top[i], 4); // plat-bord chamois
  }
  // Tableau arrière, liseré, gouvernail
  for (const [z, front] of [[-1.55, false], [-1.48, true]] as const) sheet(b, c.body, [[-0.44, 0.34, z], [0.44, 0.34, z]], [[-0.6, 1.0, z], [0.6, 1.0, z]], !front);
  b.limb(c.accent, 0.045, -0.6, 1.0, -1.55, 0.6, 1.0, -1.55, 5);
  b.box(tones[2], 0.95, 0.07, 0.03, 0, 0.67, -1.57);
  b.box(tones[0], 0.07, 0.62, 0.24, 0, 0.66, -1.68);
  b.star(GOLD, 0.12, 0.04, -0.3, 0.83, -1.575);
  // Plancher et bancs
  b.box(0xa87a4c, 0.95, 0.04, 2.6, 0, 0.38, -0.1);
  b.box(tones[2], 1.45, 0.06, 0.22, 0, 0.74, -1.12);
  b.box(tones[2], 1.1, 0.06, 0.2, 0, 0.8, 1.1);
  // Proue dorée : étrave et volute
  b.limb(GOLD, 0.055, 0, 0.54, 1.98, 0, 1.16, 2.2, 6);
  b.add(new THREE.TorusGeometry(0.12, 0.05, 4, 8, PI * 1.6), GOLD, 0, 1.2, 2.12, 0, PI / 2, 0);
  b.sphere(GOLD, 0.06, 0, 1.2, 2.12, 1, 1, 1, 6, 4);
  // Rames rangées à plat le long du bord, pelles vers l'avant : celles du pouvoir sortent sur les côtés
  for (const s of [-1, 1]) {
    b.limb(0xb98a52, 0.03, s * 0.6, 0.82, -1.35, s * 0.52, 0.9, 1.05, 5);
    b.box(c.accent, 0.16, 0.035, 0.42, s * 0.47, 0.93, 1.25, -0.12, -s * 0.12);
  }
  // Drapeau à treize étoiles, à gauche : canton bleu, bandes rouges et blanches
  const fx = 0.62;
  const fz = -1.45;
  b.limb(0xb98a52, 0.022, fx, 0.95, fz, fx, 2.02, fz, 5);
  b.sphere(GOLD, 0.04, fx, 2.04, fz, 1, 1, 1, 6, 4);
  const [w, h] = [0.66, 0.42];
  for (let i = 0; i < 7; i++) b.box(i % 2 ? WHITE : 0xc23a3a, w, h / 7, 0.05, fx + w / 2, 1.96 - (i + 0.5) * (h / 7), fz);
  const [cx, cy] = [fx + 0.17, 1.96 - (h * 2) / 7];
  b.box(0x24407a, 0.34, (h * 4) / 7, 0.058, cx, cy, fz);
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * PI * 2;
    b.cyl(WHITE, 0.02, 0.02, 0.075, 4, cx + Math.cos(a) * 0.088, cy + Math.sin(a) * 0.088, fz, PI / 2);
  }
};

/** Karts dont la caisse est une coque fermée : pas de plancher sombre dessous. */
export const KART_HULLS: ReadonlySet<string> = new Set(['washington']);

/** Roues propres à un kart (voir `characterWheelGeometry`) ; absent = roues standard. */
export const KART_WHEELS: Readonly<Record<string, number>> = { lassalle: 3, washington: 3 };

/** Kart générique (id inconnu). */
const generic: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  tub(b, S, c.body, c.accent, c.accent);
  b.box(c.accent, 1.4, 0.06, 0.32, 0, 0.95, -hl - 0.15);
  for (const s of [-1, 1]) b.box(DARK, 0.06, 0.3, 0.06, s * 0.5, 0.78, -hl - 0.15);
};

export const KART_BUILDERS: Record<string, KartBuilderFn> = {
  lepen,
  bardella,
  philippe,
  attal,
  retailleau,
  lisnard,
  melenchon,
  glucksmann,
  roussel,
  zemmour,
  villepin,
  arthaud,
  riner,
  macron,
  merkel,
  merz,
  hollande,
  poutou,
  boutin,
  lassalle,
  cheminade,
  washington,
};

const TURBINE_WHITE = 0xf2f2f2;
const TURBINE_GREY = 0xb8bec6;
const ROPE = 0x7a6a52;

/**
 * Accessoires visuels posés sur la carrosserie (DESIGN §4.2, §10), fusionnés dans le maillage du kart :
 * aucun draw call en plus, aucun effet de jeu.
 */
export const KART_ACCESSORY_BUILDERS: Record<string, KartBuilderFn> = {
  /**
   * Éolienne démontée sur le toit (coffre) de Le Pen : galerie, mât couché en travers, nacelle + moyeu,
   * 3 pales ficelées en fagot. ≈ 200 triangles.
   */
  windTurbineRoof: (b, S) => {
    const z = -S.length / 2 + 0.1; // au-dessus du coffre
    const y0 = 0.9; // dessus du coffre
    // Galerie : deux barres transversales
    for (const dz of [-0.17, 0.17]) b.box(DARK, 1.3, 0.05, 0.05, 0, y0 + 0.03, z + dz);
    // Mât couché (tronc de cône) le long de X, base à droite
    b.cyl(TURBINE_WHITE, 0.07, 0.11, 1.5, 8, 0.05, y0 + 0.15, z, 0, 0, PI / 2);
    // Nacelle + moyeu au sommet du mât (côté gauche)
    b.box(TURBINE_WHITE, 0.3, 0.17, 0.2, -0.78, y0 + 0.16, z);
    b.add(new THREE.ConeGeometry(0.08, 0.14, 6), TURBINE_GREY, -0.78, y0 + 0.16, z + 0.17, PI / 2, 0, 0);
    // 3 pales en fagot, posées sur le mât (profil aplati, effilé vers la droite)
    const blades: [number, number][] = [
      [0.3, -0.07],
      [0.31, 0.07],
      [0.375, 0],
    ];
    for (const [dy, dz] of blades) {
      b.add(new THREE.ConeGeometry(0.07, 1.45, 4), dy > 0.33 ? TURBINE_GREY : TURBINE_WHITE, 0.08, y0 + dy, z + dz, 0, 0, -PI / 2, 1, 1, 0.4);
    }
    // Deux liens de ficelle autour du fagot
    for (const x of [-0.3, 0.35]) b.torus(ROPE, 0.12, 0.014, 3, 8, x, y0 + 0.33, z, 0, PI / 2, 0);
  },
};

export function kartBuilderFor(id: string): KartBuilderFn {
  return KART_BUILDERS[id] ?? customLook(id)?.kart ?? generic;
}
