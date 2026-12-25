/**
 * Carrosseries personnalisées des 45 karts (DESIGN §4.2, colonne « Kart »).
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

// ───────────────────────────── 45 karts ─────────────────────────────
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

/** Cœur extrudé, face vers +Z avant rotation ; `r` = demi-largeur. */
function heart(b: PartBuilder, color: number, r: number, depth: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
  const sh = new THREE.Shape();
  sh.moveTo(0, -r * 1.05);
  sh.bezierCurveTo(-r * 1.6, 0, -r * 0.95, r * 1.25, 0, r * 0.5);
  sh.bezierCurveTo(r * 0.95, r * 1.25, r * 1.6, 0, 0, -r * 1.05);
  b.add(new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 7 }).translate(0, 0, -depth / 2), color, x, y, z, rx, ry, rz);
}

/** Écu à pointe, face vers +Z avant rotation. */
function escutcheon(b: PartBuilder, color: number, w: number, h: number, depth: number, x: number, y: number, z: number, rx = 0): void {
  const sh = new THREE.Shape();
  sh.moveTo(-w / 2, h / 2);
  sh.lineTo(-w / 2, 0);
  sh.quadraticCurveTo(-w / 2, -h * 0.33, 0, -h / 2);
  sh.quadraticCurveTo(w / 2, -h * 0.33, w / 2, 0);
  sh.lineTo(w / 2, h / 2);
  sh.closePath();
  b.add(new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, -depth / 2), color, x, y, z, rx);
}

/** Royal : roadster rose aux flancs et à la poupe crénelés, deux échauguettes à l'arrière, écu prune en proue. */
const royal: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const light = 0xfcd6e4;
  const joint = 0xdb8fae;
  // Caisse et capot bombés
  b.box(c.body, S.width, 0.3, S.length + 0.1, 0, 0.5, 0);
  b.add(new THREE.CylinderGeometry(0.42, 0.5, 0.95, 12), c.body, 0, 0.6, 0.98, PI / 2, 0, 0, 1, 1, 0.55);
  b.sphere(c.body, 0.42, 0, 0.6, 1.45, 1, 0.55, 0.45, 12, 6);
  b.box(c.accent, 0.1, 0.03, 0.85, 0, 0.865, 0.92, 0.05); // filet du capot
  for (const s of [-1, 1]) {
    b.add(new THREE.CapsuleGeometry(0.13, 0.55, 3, 8), c.body, s * 0.4, 0.6, 1.02, PI / 2); // ailes
    b.cyl(CHROME, 0.12, 0.1, 0.14, 10, s * 0.38, 0.66, 1.46, PI / 2);
    b.cyl(0xfff6d8, 0.095, 0.095, 0.03, 10, s * 0.38, 0.66, 1.54, PI / 2);
    // Muret du flanc
    b.box(c.body, 0.1, 0.18, 1.2, s * 0.5, 0.72, -0.32);
    b.box(joint, 0.11, 0.02, 1.2, s * 0.5, 0.72, -0.32);
    for (let i = 0; i < 4; i++) b.box(light, 0.12, 0.13, 0.17, s * 0.5, 0.86, 0.17 - i * 0.31);
    // Échauguette : cul-de-lampe, fût, couronne
    const [tx, tz] = [s * 0.63, -1.08];
    b.cyl(joint, 0.18, 0.05, 0.2, 9, tx, 0.62, tz);
    b.cyl(c.body, 0.18, 0.18, 0.36, 9, tx, 0.9, tz);
    b.box(c.accent, 0.05, 0.17, 0.03, tx, 0.92, tz - 0.175); // archère
    b.cyl(light, 0.225, 0.19, 0.08, 9, tx, 1.11, tz);
    for (let i = 0; i < 5; i++) {
      const a = PI + (i * 2 * PI) / 5;
      b.box(light, 0.12, 0.12, 0.07, tx + Math.sin(a) * 0.18, 1.2, tz + Math.cos(a) * 0.18, 0, a);
    }
  }
  // Courtine arrière : assises de pierre, merlons, écu
  const z = -hl - 0.13;
  b.box(c.body, 1.1, 0.5, 0.14, 0, 0.7, z);
  for (const y of [0.62, 0.8]) b.box(joint, 1.0, 0.02, 0.155, 0, y, z);
  for (let i = 0; i < 4; i++) b.box(joint, 0.02, 0.17, 0.155, -0.36 + i * 0.24, i % 2 ? 0.53 : 0.71, z);
  for (let i = 0; i < 3; i++) b.box(light, 0.18, 0.15, 0.17, (i - 1) * 0.3, 1.02, z);
  escutcheon(b, WHITE, 0.36, 0.42, 0.05, 0, 0.7, z - 0.07);
  escutcheon(b, c.accent, 0.29, 0.35, 0.07, 0, 0.7, z - 0.08);
  for (const s of [-1, 1]) b.sphere(0xd8344a, 0.055, s * 0.34, 0.6, z - 0.07, 1, 1, 0.5, 7, 4);
  // Pare-chocs crénelé et grand écu
  b.box(light, 1.24, 0.14, 0.14, 0, 0.36, hl + 0.72);
  for (let i = 0; i < 5; i++) b.box(light, 0.14, 0.12, 0.14, (i - 2) * 0.275, 0.48, hl + 0.72);
  escutcheon(b, WHITE, 0.44, 0.52, 0.06, 0, 0.62, hl + 0.8, -0.2);
  escutcheon(b, c.accent, 0.36, 0.44, 0.08, 0, 0.62, hl + 0.81, -0.2);
  heart(b, light, 0.1, 0.1, 0, 0.64, hl + 0.815, -0.2);
};

/** Contour en plan de la basket : z, demi-largeur (du talon à la pointe). */
const SHOE: readonly (readonly [number, number])[] = [
  [-1.4, 0.16], [-1.32, 0.33], [-1.12, 0.46], [-0.7, 0.51], [-0.1, 0.49], [0.5, 0.52], [0.95, 0.57], [1.3, 0.52], [1.55, 0.38], [1.68, 0.18],
];
function shoeSole(b: PartBuilder, color: number, k: number, top: number, h: number): void {
  const pts = [...SHOE.map(([z, w]) => new THREE.Vector2(w * k, z * k)), ...[...SHOE].reverse().map(([z, w]) => new THREE.Vector2(-w * k, z * k))];
  b.add(new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: h, bevelEnabled: false }).rotateX(PI / 2), color, 0, top, 0);
}

/** Sarkozy : grosse basket de course bleue sur roues, semelle et bout blancs, lacets noués, languette relevée, chronomètre. */
const sarkozy: KartBuilderFn = (b, _S, c) => {
  const deep = 0x2a6fc4;
  const navy = 0x1b2740;
  shoeSole(b, c.accent, 1.1, 0.52, 0.24);
  shoeSole(b, 0x8cc4ff, 1.115, 0.41, 0.045);
  // Tige : du laçage au talon, ouverte sur le pilote
  const side = SHOE.filter(([z]) => z <= 0.5).reverse();
  const top = (z: number): number => (z < -0.7 ? 0.86 + ((-0.7 - z) / 0.7) * 0.24 : 0.86 + Math.max(0, (z + 0.1) / 0.6) * 0.12);
  const wall = (k: number, t: number, inset = 0): P3[] => {
    const at = (s: number, [z, w]: readonly [number, number]): P3 => [s * (w * k - inset), 0.5 + (top(z) - 0.5) * t, z * k + (z < -1.2 ? inset : 0)];
    return [...side.map((p) => at(1, p)), ...[...side].reverse().map((p) => at(-1, p))];
  };
  sheet(b, c.body, wall(1, 0), wall(1, 1));
  sheet(b, navy, wall(1, 0, 0.09), wall(1, 1, 0.09), true);
  // Contrefort du talon
  const heel = side.filter(([z]) => z < -0.6);
  const cup = (t: number): P3[] => {
    const at = (s: number, [z, w]: readonly [number, number]): P3 => [s * (w * 1.04), 0.5 + (0.28 * Math.min(1, (-0.55 - z) * 1.6) + 0.02) * t, z * 1.03];
    return [...heel.map((p) => at(1, p)), ...[...heel].reverse().map((p) => at(-1, p))];
  };
  sheet(b, deep, cup(0), cup(1));
  // Bourrelet du col
  const rim = wall(1, 1, 0.045);
  for (let i = 1; i < rim.length; i++) b.limb(c.accent, 0.055, ...rim[i - 1], ...rim[i], 6);
  // Empeigne bombée, bout blanc
  const H: readonly (readonly [number, number, number])[] = [[0.5, 0.52, 0.98], [0.75, 0.545, 0.93], [1.0, 0.56, 0.84], [1.2, 0.545, 0.77], [1.42, 0.46, 0.71], [1.6, 0.28, 0.62], [1.68, 0.1, 0.54]];
  const ring = ([z, w, y]: readonly [number, number, number]): P3[] => {
    const out: P3[] = [];
    for (let k = 0; k <= 10; k++) {
      const a = (k * PI) / 10;
      out.push([Math.cos(a) * w, 0.5 + Math.sin(a) ** 0.75 * (y - 0.5), z]);
    }
    return out;
  };
  for (let i = 1; i < H.length; i++) sheet(b, i > 3 ? c.accent : c.body, ring(H[i - 1]), ring(H[i]));
  b.add(new THREE.CircleGeometry(0.5, 12, 0, PI), navy, 0, 0.5, 0.52, 0, PI, 0, 1, 0.92, 1);
  // Languette relevée
  b.box(navy, 0.42, 0.06, 0.62, 0, 0.93, 0.82, 0.3);
  b.box(deep, 0.44, 0.28, 0.07, 0, 1.03, 0.52, -0.3);
  b.box(c.accent, 0.24, 0.07, 0.085, 0, 1.08, 0.505, -0.3);
  // Lacets croisés et nœud
  const row = (i: number): readonly [number, number] => [0.66 + i * 0.13, 1.015 - i * 0.042];
  for (let i = 0; i < 4; i++) {
    const [z, y] = row(i);
    for (const s of [-1, 1]) {
      b.sphere(navy, 0.035, s * 0.25, y - 0.015, z, 1, 0.7, 1, 6, 3);
      if (i < 3) b.limb(c.accent, 0.03, s * 0.24, y, z, -s * 0.24, row(i + 1)[1] + 0.015, row(i + 1)[0], 5);
    }
  }
  b.limb(c.accent, 0.03, -0.24, 0.89, 1.05, 0.24, 0.89, 1.05, 5);
  for (const s of [-1, 1]) {
    b.add(new THREE.TorusGeometry(0.1, 0.026, 4, 9), c.accent, s * 0.13, 1.1, 0.67, -0.5, s * 0.3, 0, 1.35, 0.8, 1);
    b.limb(c.accent, 0.022, s * 0.03, 1.07, 0.68, s * 0.2, 0.96, 0.82, 4);
  }
  b.sphere(c.accent, 0.045, 0, 1.09, 0.68, 1, 1, 1, 6, 4);
  // Aérations du flanc
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.cyl(navy, 0.028, 0.028, 0.03, 6, s * 0.505, 0.64 + (i % 2) * 0.1, -0.42 + i * 0.1, 0, 0, PI / 2);
  // Talon : chronomètre et tirette tricolore
  b.cyl(navy, 0.17, 0.17, 0.05, 14, 0, 0.79, -1.44, PI / 2);
  b.cyl(c.accent, 0.135, 0.135, 0.06, 14, 0, 0.79, -1.45, PI / 2);
  b.box(FR_RED, 0.022, 0.12, 0.02, -0.025, 0.83, -1.485, 0, 0, -0.5);
  b.box(navy, 0.022, 0.08, 0.02, 0.03, 0.79, -1.485, 0, 0, PI / 2);
  b.box(navy, 0.07, 0.05, 0.05, 0, 0.98, -1.44);
  for (const [i, color] of [FR_BLUE, WHITE, FR_RED].entries()) b.box(color, 0.05, 0.17, 0.06, (1 - i) * 0.05, 1.14, -1.44);
  // Second chronomètre, au tableau de bord
  b.cyl(METAL, 0.12, 0.12, 0.05, 12, 0.3, 1.02, 0.5, PI / 2 + 0.35);
  b.cyl(WHITE, 0.095, 0.095, 0.06, 12, 0.3, 1.02, 0.495, PI / 2 + 0.35);
  b.box(FR_RED, 0.018, 0.08, 0.02, 0.315, 1.04, 0.46, 0.35, 0, 0.5);
  b.box(METAL, 0.05, 0.05, 0.04, 0.3, 1.16, 0.545);
};

/** Bayrou : tracteur orange, capot étroit, calandre crème, cheminée verticale, phares ronds, grandes roues arrière, gerbe de blé. */
const bayrou: KartBuilderFn = (b, S, c) => {
  const grey = 0x3c3f46;
  // Châssis et pont avant
  b.box(grey, 0.42, 0.18, 2.3, 0, 0.42, 0.1);
  b.limb(grey, 0.055, -S.trackF, 0.34, S.axleF, S.trackF, 0.34, S.axleF, 6);
  b.limb(grey, 0.08, -S.trackR, 0.6, S.axleR, S.trackR, 0.6, S.axleR, 6);
  // Capot
  b.box(c.body, 0.62, 0.36, 1.0, 0, 0.7, 0.93);
  b.add(new THREE.CylinderGeometry(0.31, 0.31, 1.0, 12, 1, false, 0, PI), c.body, 0, 0.88, 0.93, PI / 2, PI / 2, 0, 0.45, 1, 1);
  for (const s of [-1, 1]) {
    b.box(c.accent, 0.03, 0.07, 0.94, s * 0.315, 0.82, 0.93);
    for (let i = 0; i < 3; i++) b.box(grey, 0.03, 0.14, 0.05, s * 0.315, 0.66, 0.68 + i * 0.13);
  }
  // Calandre
  b.box(grey, 0.5, 0.36, 0.05, 0, 0.72, 1.45);
  for (let i = 0; i < 5; i++) b.box(c.accent, 0.04, 0.34, 0.04, (i - 2) * 0.1, 0.72, 1.47);
  // Phares ronds
  for (const s of [-1, 1]) {
    b.limb(grey, 0.025, s * 0.28, 0.8, 1.2, s * 0.45, 0.9, 1.25, 4);
    b.add(new THREE.SphereGeometry(0.145, 10, 6), c.body, s * 0.46, 0.92, 1.21, 0, 0, 0, 1, 1, 0.9);
    b.cyl(CHROME, 0.15, 0.15, 0.04, 12, s * 0.46, 0.92, 1.32, PI / 2);
    b.cyl(0xfff6c8, 0.12, 0.12, 0.05, 12, s * 0.46, 0.92, 1.335, PI / 2);
  }
  // Cheminée, à gauche du capot : elle dépasse à côté de la tête, vue de derrière
  b.limb(grey, 0.05, 0.28, 0.78, 1.02, 0.58, 0.86, 1.02, 6);
  b.cyl(grey, 0.05, 0.05, 0.95, 8, 0.58, 1.3, 1.02);
  b.cyl(CHROME, 0.09, 0.09, 0.34, 9, 0.58, 1.25, 1.02);
  b.cyl(grey, 0.085, 0.05, 0.08, 8, 0.58, 1.76, 1.02);
  b.box(grey, 0.15, 0.025, 0.15, 0.58, 1.85, 0.98, -0.5);
  // Plancher, ailes, tableau arrière
  b.box(grey, 0.95, 0.08, 1.15, 0, 0.44, -0.2);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const a = (0.03 + i * 0.165) * PI;
      b.box(c.body, 0.42, 0.055, 0.4, s * S.trackR, 0.624 + Math.sin(a) * 0.7, S.axleR + Math.cos(a) * 0.7, PI / 2 - a);
    }
    b.add(new THREE.CylinderGeometry(0.69, 0.69, 0.06, 12, 1, false, 0, PI), c.body, s * 0.6, 0.6, S.axleR, 0, 0, PI / 2);
    b.sphere(0xd8344a, 0.07, s * 0.84, 1.08, -1.4, 1, 1, 0.6, 8, 5);
  }
  b.box(c.body, 1.1, 0.42, 0.1, 0, 0.68, -1.02);
  b.box(c.accent, 1.1, 0.06, 0.12, 0, 0.88, -1.02);
  // Panneau triangulaire de véhicule lent
  b.add(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 3), 0xd8344a, 0, 0.66, -1.09, -PI / 2, 0, 0);
  b.add(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 3), c.accent, 0, 0.66, -1.095, -PI / 2, 0, 0);
  // Attelage
  for (const s of [-1, 1]) b.limb(grey, 0.035, s * 0.2, 0.42, -1.0, s * 0.3, 0.36, -1.42, 5);
  b.limb(METAL, 0.035, -0.34, 0.36, -1.42, 0.34, 0.36, -1.42, 5);
  // Gerbe de blé couchée derrière le siège
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) * 0.16;
    b.limb(0xd9b04a, 0.018, a * 0.35, 0.8, -0.88, Math.sin(a) * 0.32, 1.06, -0.98, 3);
    b.add(new THREE.SphereGeometry(0.05, 5, 4), i % 2 ? 0xf0cc62 : 0xe2b548, Math.sin(a) * 0.4, 1.12 + Math.cos(a) * 0.03, -1.0, 0.2, 0, -a, 0.75, 1.9, 0.75);
  }
};

/** Pécresse : longue berline décapotée, deux tiers pervenche à gauche et un tiers blanc à droite, jauge à trois cases à l'arrière. */
const pecresse: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const W = 1.2;
  const cut = W / 2 - (2 * W) / 3; // −0,2 : la droite du pilote est à −X
  const glass = 0xbfe2f7;
  /** Pièce d'un bord à l'autre, coupée aux deux tiers. */
  const split = (w: number, h: number, d: number, y: number, z: number, rx = 0): void => {
    b.box(c.body, w / 2 - cut, h, d, (w / 2 + cut) / 2, y, z, rx);
    b.box(c.accent, w / 2 + cut, h, d, (cut - w / 2) / 2, y, z, rx);
  };
  // Profil de berline extrudé en deux morceaux
  const prof: readonly (readonly [number, number])[] = [
    [-hl - 0.14, 0.34], [-hl - 0.18, 0.66], [-hl - 0.08, 0.86], [-0.98, 0.93], [-0.9, 0.6], [0.52, 0.6], [0.58, 0.9], [1.3, 0.82], [hl + 0.18, 0.7], [hl + 0.24, 0.52], [hl + 0.2, 0.34],
  ];
  for (const [x0, x1, color] of [[cut, W / 2, c.body], [-W / 2, cut, c.accent]] as const) {
    const sh = new THREE.Shape(prof.map(([z, y]) => new THREE.Vector2(z, y)));
    b.add(new THREE.ExtrudeGeometry(sh, { depth: x1 - x0, bevelEnabled: false }).rotateY(-PI / 2), color, x1, 0, 0);
  }
  // Portières, baguettes, poignées
  for (const s of [-1, 1]) {
    b.box(s > 0 ? c.body : c.accent, 0.11, 0.3, 1.5, s * (W / 2 - 0.055), 0.75, -0.19);
    b.box(CHROME, 0.02, 0.03, S.length + 0.1, s * (W / 2 + 0.008), 0.66, 0);
    b.box(CHROME, 0.03, 0.03, 0.14, s * (W / 2 + 0.012), 0.78, -0.45);
    b.box(DARK, 0.012, 0.28, 0.02, s * (W / 2 + 0.004), 0.75, 0.42);
    // Rétroviseurs
    b.box(s > 0 ? c.body : c.accent, 0.12, 0.09, 0.08, s * (W / 2 + 0.06), 0.96, 0.52);
  }
  // Pare-brise bas et lunette arrière
  for (const s of [-1, 1]) b.limb(CHROME, 0.022, s * 0.54, 0.88, 0.64, s * 0.48, 1.12, 0.5, 5);
  b.limb(CHROME, 0.022, -0.48, 1.12, 0.5, 0.48, 1.12, 0.5, 5);
  b.box(glass, 0.98, 0.09, 0.02, 0, 0.93, 0.62, -0.5);
  split(1.02, 0.07, 0.1, 1.13, -0.98);
  b.box(glass, 0.86, 0.2, 0.03, 0, 1.02, -1.04, 0.35);
  for (const s of [-1, 1]) b.limb(s > 0 ? c.body : c.accent, 0.045, s * 0.49, 1.12, -0.98, s * 0.55, 0.88, -1.14, 5);
  split(1.12, 0.05, 0.16, 0.92, -hl - 0.06, 0.2); // béquet
  // Jauge à trois cases
  const z = -hl - 0.18;
  b.box(0x1c2340, 0.84, 0.25, 0.07, 0, 0.65, z);
  for (let i = 0; i < 3; i++) b.box(i < 2 ? 0x7f98ff : 0xffffff, 0.22, 0.16, 0.05, 0.26 - i * 0.26, 0.65, z - 0.03);
  for (const s of [-1, 1]) b.box(0xd8344a, 0.1, 0.2, 0.06, s * 0.52, 0.66, z);
  b.box(CHROME, W + 0.12, 0.1, 0.14, 0, 0.42, z - 0.02);
  // Avant : calandre, phares, pare-chocs
  b.box(DARK, 0.56, 0.14, 0.05, 0, 0.58, hl + 0.22);
  for (let i = 0; i < 3; i++) b.box(CHROME, 0.5, 0.018, 0.06, 0, 0.54 + i * 0.04, hl + 0.23);
  for (const s of [-1, 1]) {
    b.cyl(CHROME, 0.1, 0.1, 0.06, 12, s * 0.44, 0.6, hl + 0.21, PI / 2);
    b.cyl(0xfff6d8, 0.08, 0.08, 0.07, 12, s * 0.44, 0.6, hl + 0.22, PI / 2);
  }
  b.box(CHROME, W + 0.16, 0.1, 0.16, 0, 0.4, hl + 0.28);
};

/** Hamon : petit kart vert tout rond, cœur rouge au capot, gros distributeur de pièces rond à l'arrière et son bac. */
const hamon: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const mint = 0xb8f5d8;
  const deep = 0x0f7f57;
  b.box(c.body, S.width, 0.26, S.length - 0.1, 0, 0.47, 0);
  b.sphere(c.body, 0.52, 0, 0.5, 0.85, 1, 0.62, 1.15, 14, 8); // capot rond
  heart(b, c.accent, 0.2, 0.08, 0, 0.8, 0.98, -PI / 2 + 0.3);
  for (const s of [-1, 1]) {
    b.add(new THREE.CapsuleGeometry(0.1, 0.7, 3, 8), mint, s * 0.54, 0.46, -0.02, PI / 2);
    b.box(c.body, 0.1, 0.2, 0.95, s * 0.46, 0.68, -0.25);
    b.sphere(mint, 0.1, s * 0.3, 0.66, 1.26, 1, 1, 0.7, 9, 6);
    b.sphere(0xfffbe6, 0.075, s * 0.3, 0.665, 1.31, 1, 1, 0.6, 8, 5);
  }
  b.add(new THREE.TorusGeometry(0.5, 0.07, 6, 12, PI), mint, 0, 0.36, 0.92, PI / 2, 0, 0, 1.1, 1.15, 1); // pare-chocs rond
  // Distributeur : tambour, jante menthe, cœur, fente
  const z = -hl - 0.18;
  const y = 0.84;
  const back = z - 0.17;
  b.cyl(c.body, 0.46, 0.46, 0.34, 20, 0, y, z, PI / 2);
  b.torus(mint, 0.45, 0.05, 5, 20, 0, y, back);
  b.torus(deep, 0.35, 0.018, 3, 18, 0, y, back - 0.01);
  b.torus(mint, 0.45, 0.04, 4, 18, 0, y, z + 0.17);
  heart(b, c.accent, 0.19, 0.08, 0, y + 0.04, back - 0.02, 0, PI);
  b.box(DARK, 0.16, 0.03, 0.03, 0, y + 0.29, back - 0.01);
  // Manette à gauche
  b.cyl(METAL, 0.05, 0.05, 0.12, 6, 0.5, y, z, 0, 0, PI / 2);
  b.limb(METAL, 0.025, 0.55, y, z, 0.6, y + 0.2, z - 0.02, 5);
  b.sphere(c.accent, 0.06, 0.6, y + 0.24, z - 0.02, 1, 1, 1, 8, 5);
  // Goulotte et bac où tombent les pièces vertes
  b.box(DARK, 0.3, 0.13, 0.04, 0, 0.51, back - 0.02);
  b.box(deep, 0.64, 0.05, 0.3, 0, 0.36, back - 0.12);
  b.box(deep, 0.64, 0.09, 0.04, 0, 0.4, back - 0.26);
  for (const s of [-1, 1]) b.box(deep, 0.04, 0.12, 0.3, s * 0.31, 0.42, back - 0.12);
  for (const [x, dz, rx, rz] of [[-0.17, 0.14, -0.6, 0.2], [0.03, 0.17, -0.8, -0.15], [0.19, 0.13, -0.6, -0.3], [-0.05, 0.08, -1.2, 0.1]]) {
    b.cyl(0x7df0bd, 0.11, 0.11, 0.035, 10, x, 0.48, back - dz, rx, 0, rz);
    b.cyl(c.body, 0.065, 0.065, 0.05, 8, x, 0.48, back - dz, rx, 0, rz);
  }
};

/** Dupont-Aignan : plateau de télévision, estrade violette lumineuse, pupitre et micro, panneau à flèche de sortie, deux projecteurs jaunes. */
const dupontaignan: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const night = 0x2a2766;
  const lilac = 0x8f8bf0;
  // Estrade à deux marches, liseré lumineux
  b.box(night, 1.02, 0.1, S.length + 0.25, 0, 0.36, -0.02);
  b.cyl(night, 0.51, 0.51, 0.1, 16, 0, 0.36, hl + 0.1);
  b.box(c.accent, 1.06, 0.045, S.length + 0.25, 0, 0.43, -0.02);
  b.cyl(c.accent, 0.53, 0.53, 0.045, 16, 0, 0.43, hl + 0.1);
  b.box(c.body, 1.0, 0.1, S.length + 0.2, 0, 0.5, -0.02);
  b.cyl(c.body, 0.5, 0.5, 0.1, 16, 0, 0.5, hl + 0.1);
  // Pupitre arrondi
  const desk = (r: number, h: number, y: number, color: number): void =>
    b.add(new THREE.CylinderGeometry(r, r * 0.94, h, 12, 1, false, -PI / 2, PI), color, 0, y, 0.72, 0, 0, 0, 1, 1, 0.75);
  desk(0.52, 0.3, 0.7, c.body);
  desk(0.535, 0.05, 0.68, c.accent);
  desk(0.6, 0.06, 0.88, 0xf2f1fb);
  b.limb(DARK, 0.014, 0.16, 0.9, 0.92, 0.13, 1.06, 0.82, 4);
  b.sphere(DARK, 0.04, 0.12, 1.09, 0.79, 1, 1, 1.3, 7, 5);
  b.cyl(0xc9ecff, 0.04, 0.034, 0.12, 8, -0.26, 0.97, 0.92); // verre d'eau
  b.box(WHITE, 0.17, 0.012, 0.13, -0.03, 0.917, 0.95, 0, 0.25);
  // Panneau de fond et flèche de sortie
  const z = -hl - 0.12;
  b.box(night, 1.12, 0.56, 0.08, 0, 0.78, z);
  for (const s of [-1, 1]) b.box(lilac, 0.05, 0.6, 0.1, s * 0.56, 0.79, z);
  b.box(lilac, 1.17, 0.045, 0.1, 0, 1.07, z);
  const sh = new THREE.Shape([[-0.3, 0.06], [0.05, 0.06], [0.05, 0.17], [0.32, 0], [0.05, -0.17], [0.05, -0.06], [-0.3, -0.06]].map(([x, y]) => new THREE.Vector2(x, y)));
  b.add(new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false }), c.accent, 0, 0.79, z - 0.08);
  // Deux projecteurs sur pied, tournés vers le pilote
  for (const s of [-1, 1]) {
    const [x, y, pz] = [s * 0.74, 1.5, -1.02];
    b.limb(DARK, 0.026, s * 0.56, 0.5, pz, x, y - 0.16, pz, 5);
    b.add(new THREE.TorusGeometry(0.19, 0.02, 4, 8, PI), DARK, x, y, pz, 0, 0, PI);
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.3, -s * 0.5, 0, 'YXZ')).setPosition(x, y, pz);
    const bit = (g: THREE.BufferGeometry, color: number): void => b.addMatrix(g, color, m);
    bit(new THREE.CylinderGeometry(0.17, 0.13, 0.3, 12).rotateX(PI / 2), c.accent);
    bit(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 10).rotateX(PI / 2).translate(0, 0, -0.16), DARK);
    bit(new THREE.CylinderGeometry(0.175, 0.175, 0.04, 12).rotateX(PI / 2).translate(0, 0, 0.13), DARK);
    bit(new THREE.CylinderGeometry(0.145, 0.145, 0.02, 12).rotateX(PI / 2).translate(0, 0, 0.16), 0xfffbe0);
    for (const k of [-1, 1]) bit(new THREE.BoxGeometry(0.28, 0.02, 0.15).rotateX(-k * 0.45).translate(0, k * 0.2, 0.2), DARK);
  }
};

/** Bac évasé (ouvert en haut) : grand et petit rectangles [largeur, longueur] en haut et en bas. */
function trough(b: PartBuilder, color: number, top: readonly [number, number], low: readonly [number, number], y0: number, y1: number, z: number): void {
  const p: number[] = [];
  const at = ([w, l]: readonly [number, number], y: number, k: number): number[] => [(k === 0 || k === 3 ? -1 : 1) * (w / 2), y, (k < 2 ? 1 : -1) * (l / 2)];
  for (let k = 0; k < 4; k++) {
    const [a, c, d, e] = [at(low, y0, k), at(low, y0, (k + 1) % 4), at(top, y1, (k + 1) % 4), at(top, y1, k)];
    p.push(...a, ...c, ...d, ...a, ...d, ...e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  b.add(g, color, 0, 0, z);
  b.box(color, low[0], 0.04, low[1], 0, y0, z);
}

/** Tondelier : brouette-potager, bac vert anis plein de terre, salades, fanes de carottes, poireaux, brancards ; veste de rechange sur un cintre. */
const tondelier: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const leaf = 0x4fae3a;
  const pale = 0xb9ec6a;
  const wood = 0xc08a4e;
  // Bac, rebord roulé, renforts, terre
  trough(b, c.body, [1.42, 2.55], [0.98, 1.95], 0.36, 0.76, 0.05);
  b.box(0x7dbd1f, 1.0, 0.1, 1.7, 0, 0.4, 0.05);
  for (const s of [-1, 1]) {
    b.box(0xc6f26e, 0.09, 0.08, 2.63, s * 0.71, 0.77, 0.05);
    for (const z of [-0.45, 0.5]) b.box(0x7dbd1f, 0.05, 0.4, 0.08, s * 0.63, 0.56, z, 0, 0, -s * 0.5);
    // Brancards en bois : ils longent le bac et dépassent à l'arrière
    b.limb(wood, 0.045, s * 0.5, 0.33, 1.25, s * 0.56, 0.4, -1.1, 6);
    b.limb(wood, 0.045, s * 0.56, 0.4, -1.1, s * 0.62, 0.68, -1.75, 6);
    b.limb(0x2f7d2b, 0.058, s * 0.6, 0.6, -1.56, s * 0.63, 0.73, -1.87, 7);
    b.limb(METAL, 0.03, s * 0.5, 0.4, -0.95, s * 0.5, 0.12, -1.2, 5); // béquilles
  }
  for (const [z, w] of [[1.32, 1.5], [-1.22, 1.5]]) b.box(0xc6f26e, w, 0.08, 0.09, 0, 0.77, z);
  b.box(c.accent, 1.3, 0.05, 0.72, 0, 0.72, 0.92);
  b.box(c.accent, 1.3, 0.05, 0.42, 0, 0.72, -0.98);
  for (const s of [-1, 1]) {
    b.box(c.accent, 0.36, 0.05, 1.4, s * 0.48, 0.72, -0.1);
    b.box(0x46301c, 0.04, 0.34, 1.4, s * 0.33, 0.55, -0.1); // parois du trou où elle est assise
  }
  b.box(0x46301c, 0.66, 0.34, 0.04, 0, 0.55, 0.6);
  for (let i = 0; i < 6; i++) b.sphere(0x6d482b, 0.075, -0.5 + i * 0.2, 0.745, 1.17 - (i % 2) * 0.1, 1.2, 0.5, 1, 5, 3);
  // Petite roue de brouette, décorative, tenue par une fourche
  b.torus(DARK, 0.2, 0.06, 5, 14, 0, 0.27, hl + 0.55, 0, PI / 2);
  b.cyl(0xc6f26e, 0.15, 0.15, 0.05, 10, 0, 0.27, hl + 0.55, 0, 0, PI / 2);
  b.cyl(METAL, 0.04, 0.04, 0.26, 6, 0, 0.27, hl + 0.55, 0, 0, PI / 2);
  for (const s of [-1, 1]) b.limb(wood, 0.04, s * 0.12, 0.27, hl + 0.55, s * 0.3, 0.45, 1.1, 5);
  // Deux salades devant
  for (const s of [-1, 1]) {
    const [x, z] = [s * 0.33, 1.02];
    b.sphere(pale, 0.14, x, 0.86, z, 1, 0.9, 1, 8, 5);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 2 * PI;
      b.sphere(i % 2 ? leaf : 0x86d14a, 0.13, x + Math.sin(a) * 0.15, 0.81, z + Math.cos(a) * 0.15, 1, 0.75, 1, 6, 4);
    }
  }
  // Quatre carottes sur les flancs : un bout d'orange, fanes en éventail
  for (const s of [-1, 1])
    for (const z of [0.42, 0.05]) {
      const x = s * 0.55;
      b.cyl(0xff8a2a, 0.055, 0.045, 0.08, 7, x, 0.77, z);
      for (const [dx, dz] of [[0, 0], [0.09, 0.03], [-0.08, 0.05], [0.02, -0.09]]) b.cone(leaf, 0.032, 0.24, 4, x + dx * 0.7, 0.9, z + dz * 0.7, dz * 3, 0, -dx * 3);
    }
  // Trois poireaux dressés à l'arrière gauche : fût blanc, feuilles en éventail
  for (const [x, z, h] of [[0.6, -1.08, 0.5], [0.41, -1.12, 0.42], [0.5, -0.9, 0.58]]) {
    b.cyl(0xf6f7ea, 0.055, 0.065, h, 8, x, 0.74 + h / 2, z);
    b.cyl(0xa9d977, 0.06, 0.055, 0.14, 8, x, 0.78 + h, z);
    for (const a of [-0.5, 0, 0.5]) b.add(new THREE.ConeGeometry(0.065, 0.4, 4), 0x2f8f45, x + a * 0.2, 0.98 + h, z, 0, 0, -a, 1, 1, 0.45);
  }
  // Veste de rechange sur un cintre, à gauche
  const [jx, jz, jy] = [0.98, -0.42, 1.2];
  b.limb(METAL, 0.024, 0.68, 0.76, jz, 0.74, 1.62, jz, 5);
  b.limb(METAL, 0.024, 0.74, 1.62, jz, jx + 0.04, 1.62, jz, 5);
  b.add(new THREE.TorusGeometry(0.045, 0.012, 4, 8, PI * 1.4), METAL, jx, 1.56, jz, 0, 0, -0.6);
  b.limb(wood, 0.022, jx - 0.2, jy + 0.21, jz, jx, jy + 0.3, jz, 5);
  b.limb(wood, 0.022, jx + 0.2, jy + 0.21, jz, jx, jy + 0.3, jz, 5);
  b.add(new THREE.CylinderGeometry(0.2, 0.25, 0.5, 8), c.driver, jx, jy, jz, 0, 0, 0, 1, 1, 0.42);
  b.sphere(c.driver, 0.2, jx, jy + 0.23, jz, 1.05, 0.35, 0.44, 8, 5);
  for (const s of [-1, 1]) {
    b.limb(c.driver, 0.062, jx + s * 0.2, jy + 0.2, jz, jx + s * 0.29, jy - 0.16, jz, 6);
    for (const f of [-1, 1]) b.box(0x2cbf5c, 0.12, 0.12, 0.02, jx + s * 0.11, jy - 0.11, jz + f * 0.1);
  }
  for (const f of [-1, 1]) b.box(0x178a3d, 0.025, 0.42, 0.02, jx, jy - 0.02, jz + f * 0.1);
};

/** Joly : « la Monture », paire de lunettes géante ; deux cercles verts devant les roues avant, pont en travers du capot, branches le long des flancs. */
const joly: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const deep = 0x0fa03b;
  const light = 0xe9fdf0;
  // Coque menthe, tout en rondeurs
  b.add(new THREE.CapsuleGeometry(0.46, 1.1, 4, 12), c.body, 0, 0.5, -0.08, PI / 2, 0, 0, 1.06, 1, 0.5);
  b.sphere(c.body, 0.44, 0, 0.55, 0.92, 0.95, 0.62, 1.05, 12, 6);
  for (const s of [-1, 1]) {
    b.add(new THREE.CapsuleGeometry(0.09, 0.85, 2, 7), light, s * 0.47, 0.66, -0.3, PI / 2);
    b.box(c.accent, 0.03, 0.05, 1.0, s * 0.555, 0.55, -0.28);
  }
  b.box(light, 0.12, 0.03, 0.7, 0, 0.83, 0.92, 0.12);
  // Cercles, liseré clair, pont
  const z = hl + 0.2;
  for (const s of [-1, 1]) {
    const x = s * 0.58;
    b.torus(c.accent, 0.4, 0.075, 6, 20, x, 0.5, z);
    b.torus(light, 0.4, 0.024, 3, 20, x, 0.5, z + 0.07);
    // Charnière, branche le long du flanc, crochet derrière la roue arrière
    b.box(c.accent, 0.1, 0.15, 0.16, s * 0.97, 0.66, z - 0.05);
    b.limb(c.accent, 0.045, s * 0.97, 0.68, z - 0.06, s * 0.98, 0.76, -0.75, 6);
    b.limb(c.accent, 0.045, s * 0.98, 0.76, -0.75, s * 0.93, 0.68, -1.05, 6);
    b.limb(c.accent, 0.05, s * 0.93, 0.68, -1.05, s * 0.84, 0.44, -1.27, 6);
    b.sphere(deep, 0.075, s * 0.83, 0.41, -1.29, 1, 1.2, 1, 6, 4);
    for (const [bz, by] of [[0.18, 0.725], [-0.62, 0.755]]) b.limb(deep, 0.026, s * 0.5, 0.64, bz, s * 0.97, by, bz, 4); // attaches
  }
  b.add(new THREE.TorusGeometry(0.17, 0.07, 6, 9, PI), c.accent, 0, 0.6, z);
  b.add(new THREE.TorusGeometry(0.34, 0.055, 5, 12, PI), c.accent, 0, 0.55, 0.62, 0, 0, 0, 1.24, 0.98, 1); // arceau sur le capot
  // Arrière : deux feux ronds, comme deux verres, et leur pont
  for (const s of [-1, 1]) {
    b.torus(c.accent, 0.15, 0.035, 4, 14, s * 0.21, 0.6, -hl - 0.12);
    b.cyl(0xffd9d2, 0.13, 0.13, 0.06, 12, s * 0.21, 0.6, -hl - 0.09, PI / 2);
  }
  b.box(c.accent, 0.12, 0.05, 0.06, 0, 0.64, -hl - 0.13);
};

/** Botte ronde, spirale de paille sur les bouts visibles ; axe le long de Z (`ry` : tournée). */
function bale(b: PartBuilder, r: number, len: number, x: number, y: number, z: number, ry = 0, ends: readonly number[] = [-1, 1]): void {
  const [sx, cz] = [Math.sin(ry), Math.cos(ry)];
  b.add(new THREE.CylinderGeometry(r, r, len, 14).rotateX(PI / 2), 0xe3c463, x, y, z, 0, ry, 0);
  for (const s of ends) {
    const e = s * (len / 2 - 0.04); // disques épais : leur face interne reste sous le contour
    b.add(new THREE.CylinderGeometry(r * 0.93, r * 0.93, 0.12, 14).rotateX(PI / 2), 0xf0d98a, x + sx * e, y, z + cz * e, 0, ry, 0);
    b.add(new THREE.CylinderGeometry(r * 0.64, r * 0.64, 0.14, 11).rotateX(PI / 2), 0xb08f3a, x + sx * e, y, z + cz * e, 0, ry, 0);
    b.add(new THREE.CylinderGeometry(r * 0.52, r * 0.52, 0.16, 10).rotateX(PI / 2), 0xf0d98a, x + sx * e, y, z + cz * e, 0, ry, 0);
  }
  for (const k of ends.length > 1 ? [-0.25, 0.25] : [0]) b.add(new THREE.TorusGeometry(r + 0.004, 0.014, 3, 12), 0xb08f3a, x + sx * k * len, y, z + cz * k * len, 0, ry, 0); // liens
}

/** Bové : « la Fenaison », plateau de foin vert olive, une grosse botte ronde pour capot, deux derrière, une gerbe à gauche. */
const bove: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const hw = S.width / 2;
  const deep = 0x6c701f;
  b.box(WOOD, S.width, 0.12, S.length + 0.35, 0, 0.46, -0.02);
  for (const s of [-1, 1]) {
    // Longerons et barreaux : plateau ouvert
    b.box(c.body, 0.09, 0.16, S.length + 0.4, s * (hw - 0.02), 0.56, -0.02);
    b.box(c.body, 0.07, 0.09, 1.25, s * (hw - 0.02), 0.84, -0.12);
    for (const z of [-0.7, -0.28, 0.14, 0.5]) b.box(deep, 0.06, 0.34, 0.07, s * (hw - 0.02), 0.7, z);
    b.sphere(c.accent, 0.1, s * 0.5, 0.5, hl + 0.42, 1, 1, 0.6, 8, 5); // phares
    b.box(c.body, 0.1, 0.12, 0.5, s * 0.5, 0.42, hl + 0.2);
  }
  b.box(c.body, S.width + 0.1, 0.14, 0.12, 0, 0.42, hl + 0.36);
  bale(b, 0.31, 1.2, 0, 0.81, 0.98, PI / 2);
  bale(b, 0.34, 0.62, 0.4, 0.83, -hl + 0.02, 0, [-1]);
  bale(b, 0.34, 0.62, -0.4, 0.83, -hl + 0.02, 0, [-1]);
  b.box(deep, S.width - 0.05, 0.12, 0.1, 0, 0.5, -hl - 0.18);
  // Gerbe de blé nouée, à gauche
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 2 * PI;
    const [dx, dz] = [Math.sin(a), Math.cos(a)];
    b.limb(0xd9b64e, 0.02, 0.76 + dx * 0.05, 0.84, -0.45 + dz * 0.05, 0.8 + dx * 0.15, 1.36, -0.45 + dz * 0.15, 4);
    b.sphere(0xf2d36b, 0.045, 0.8 + dx * 0.16, 1.43, -0.45 + dz * 0.16, 0.8, 1.8, 0.8, 5, 4);
  }
  b.torus(0xa8322d, 0.085, 0.022, 4, 9, 0.775, 1.06, -0.45, PI / 2);
};

/** Besancenot : triporteur de facteur crème, grande caisse rouge débordant d'enveloppes devant, sacoches derrière. */
const besancenot: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const paper = 0xfffaf0;
  const steel = 0x8d949c;
  // Cadre tubulaire crème
  b.add(new THREE.CapsuleGeometry(0.2, 1.1, 3, 9), c.body, 0, 0.48, -0.3, PI / 2, 0, 0, 1.7, 1, 0.8);
  for (const s of [-1, 1]) {
    b.limb(c.body, 0.05, s * 0.4, 0.5, -0.95, s * 0.46, 0.62, 0.5, 7);
    b.limb(steel, 0.03, s * 0.46, 0.62, 0.5, s * 0.6, 0.4, 0.95, 5);
  }
  // Caisse rouge : quatre parois, liseré crème, ouverte sur le courrier
  const [z, y] = [0.98, 0.72];
  for (const s of [-1, 1]) b.box(c.accent, 0.06, 0.46, 0.86, s * 0.53, y, z, 0, 0, -s * 0.08);
  for (const s of [-1, 1]) b.box(c.accent, 1.1, 0.46, 0.06, 0, y, z + s * 0.43, s * 0.08);
  b.box(0x9c1b2b, 1.0, 0.08, 0.84, 0, 0.5, z);
  for (const s of [-1, 1]) {
    b.box(c.body, 0.08, 0.06, 0.98, s * 0.55, 0.96, z);
    b.box(c.body, 1.18, 0.06, 0.08, 0, 0.96, z + s * 0.46);
  }
  // Grande enveloppe peinte sur la face avant
  b.box(paper, 0.52, 0.3, 0.03, 0, 0.74, z + 0.49, 0.08);
  for (const s of [-1, 1]) b.box(steel, 0.3, 0.022, 0.02, s * 0.125, 0.8, z + 0.51, 0.08, 0, s * 0.5);
  // Courrier en vrac
  const mail: [number, number, number, number, number][] = [[-0.3, -0.18, 0.3, 0.4, 0.2], [0.05, -0.22, -0.25, -0.2, -0.15], [0.33, -0.12, 0.2, 0.5, 0.25], [-0.2, 0.14, -0.35, 0.2, -0.3], [0.16, 0.16, 0.35, -0.5, 0.1], [0.36, 0.2, -0.2, 0.1, -0.2], [-0.4, 0.05, 0.1, -0.4, 0.35]];
  for (const [i, [x, dz, rx, ry, rz]] of mail.entries()) {
    b.box(paper, 0.32, 0.22, 0.05, x, 0.99 + (i % 3) * 0.03, z + dz, rx - 0.5, ry, rz);
    b.box(c.accent, 0.06, 0.06, 0.056, x, 0.99 + (i % 3) * 0.03, z + dz, rx - 0.5, ry, rz);
  }
  b.box(c.body, 0.95, 0.42, 0.7, 0, 0.72, z);
  // Phare, sonnette
  b.sphere(0xfff0b8, 0.09, 0, 0.45, z + 0.5, 1, 1, 0.7, 8, 5);
  b.sphere(CHROME, 0.055, 0.3, 0.92, 0.42, 1, 0.7, 1, 7, 4);
  // Sacoches de cuir et porte-bagages
  b.box(steel, 0.7, 0.04, 0.46, 0, 0.74, -hl + 0.02);
  for (const s of [-1, 1]) {
    b.box(0x8a5f39, 0.16, 0.36, 0.46, s * 0.5, 0.66, -hl + 0.05);
    b.box(0x6b4a2e, 0.18, 0.14, 0.48, s * 0.5, 0.8, -hl + 0.05);
    b.box(GOLD, 0.03, 0.05, 0.08, s * 0.6, 0.72, -hl + 0.05);
  }
  b.box(c.accent, 0.6, 0.24, 0.36, 0, 0.88, -hl + 0.02); // colis rouge, ficelle crème
  b.box(c.body, 0.05, 0.25, 0.37, 0, 0.885, -hl + 0.02);
  b.box(c.body, 0.61, 0.25, 0.05, 0, 0.885, -hl + 0.02);
};

/** Laguiller : « la Ronéo », duplicateur à tracts rouge ; gros rouleau encreur devant, manivelle, pile de feuilles derrière. */
const laguiller: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const hw = S.width / 2;
  const paper = 0xfffdf4;
  b.box(c.body, S.width, 0.26, S.length, 0, 0.44, 0);
  for (const s of [-1, 1]) {
    // Flasques arrondies qui portent les rouleaux
    b.box(c.body, 0.1, 0.4, 0.95, s * hw, 0.66, 0.92);
    b.add(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 16), c.body, s * hw, 0.78, 1.0, 0, 0, PI / 2);
    b.add(new THREE.CylinderGeometry(0.14, 0.14, 0.14, 10), CHROME, s * (hw + 0.02), 0.78, 1.0, 0, 0, PI / 2);
    b.box(c.accent, 0.16, 0.12, S.length * 0.6, s * (hw + 0.02), 0.44, -0.25);
  }
  b.add(new THREE.CylinderGeometry(0.35, 0.35, 1.2, 16), c.accent, 0, 0.78, 1.0, 0, 0, PI / 2);
  b.add(new THREE.CylinderGeometry(0.13, 0.13, 1.2, 10), CHROME, 0, 0.5, 1.38, 0, 0, PI / 2);
  // Feuille qui sort du rouleau, cintrée
  for (let i = 0; i < 5; i++) {
    const a = -0.5 + i * 0.42;
    b.box(paper, 0.86, 0.02, 0.17, 0, 0.78 + Math.cos(a) * 0.37, 1.0 + Math.sin(a) * 0.37, a);
    if (i > 0 && i < 4) b.box(i === 3 ? c.body : 0x8b8b90, i === 3 ? 0.6 : 0.66, 0.022, 0.05, 0, 0.78 + Math.cos(a) * 0.372, 1.0 + Math.sin(a) * 0.372, a);
  }
  b.box(paper, 0.86, 0.02, 0.4, 0, 0.5, hl + 0.62, 0.12);
  b.box(c.body, 0.6, 0.024, 0.07, 0, 0.525, hl + 0.52, 0.12);
  // Manivelle à gauche
  b.limb(CHROME, 0.035, hw, 0.78, 1.0, hw + 0.2, 0.78, 1.0, 6);
  b.limb(CHROME, 0.035, hw + 0.2, 0.78, 1.0, hw + 0.2, 1.06, 0.86, 6);
  b.limb(DARK, 0.05, hw + 0.19, 1.06, 0.86, hw + 0.36, 1.06, 0.86, 7);
  // Bac arrière : pile de tracts, quelques-uns qui s'envolent
  b.box(c.body, 1.12, 0.24, 0.62, 0, 0.66, -hl + 0.06);
  for (let i = 0; i < 5; i++) b.box(i % 2 ? 0xf1ecdd : paper, 0.84, 0.06, 0.52, (i % 2) * 0.02, 0.81 + i * 0.06, -hl + 0.06, 0, (i % 3) * 0.05 - 0.05);
  b.box(c.body, 0.6, 0.02, 0.1, 0, 1.09, -hl - 0.06);
  for (let i = 0; i < 3; i++) b.box(0x8b8b90, 0.62, 0.02, 0.035, 0, 1.09, -hl + 0.04 + i * 0.08);
  for (const [x, y, z, rx, rz] of [[0.72, 1.02, -hl - 0.1, 0.4, 0.5], [-0.7, 0.96, -hl - 0.2, -0.3, -0.45], [0.55, 0.82, -hl - 0.5, 0.7, 0.2]]) {
    b.box(paper, 0.32, 0.055, 0.42, x, y, z, rx, 0.3, rz);
    b.box(c.body, 0.22, 0.062, 0.05, x, y, z, rx, 0.3, rz);
  }
};

/** Copé : meule de brie couchée sur quatre roues, une part découpée à l'avant et posée derrière en aileron ; plat bleu. */
const cope: KartBuilderFn = (b, _S, c) => {
  const [R, H, W] = [1.18, 0.34, 0.86];
  const y = 0.6;
  const cheese = 0xf7d879;
  const cut = 0.62; // ouverture de la part (rad)
  const from = PI / 2 - 0.95 - cut; // avant gauche
  b.add(new THREE.CylinderGeometry(R + 0.06, R - 0.06, 0.1, 26), c.body, 0, 0.38, 0, 0, 0, 0, W, 1, 1.06);
  b.add(new THREE.TorusGeometry(R + 0.05, 0.035, 4, 26), WHITE, 0, 0.43, 0, PI / 2, 0, 0, W, 1.06, 1);
  // Meule : croûte fleurie, dessus plus clair, stries de la claie
  const T = 2 * PI - cut;
  b.add(new THREE.CylinderGeometry(R, R, H, 30, 1, true, from + cut, T), 0xefe3c4, 0, y, 0, 0, 0, 0, W, 1, 1.03);
  b.add(new THREE.CylinderGeometry(R * 0.985, R, 0.05, 30, 1, false, from + cut, T), 0xfffaec, 0, y + H / 2, 0, 0, 0, 0, W, 1, 1.03);
  for (const k of [0.92, 0.62]) b.add(new THREE.TorusGeometry(R * k, 0.014, 3, 26, T).rotateX(-PI / 2).rotateY(from + cut - PI / 2), 0xe2d2a6, 0, y + H / 2 + 0.028, 0, 0, 0, 0, W, 1, 1.03);
  // Tranches : pâte dorée
  for (const a of [from, from + cut]) {
    const [dx, dz] = [Math.sin(a) * W, Math.cos(a) * 1.03];
    b.box(cheese, 0.02, H - 0.03, R * Math.hypot(dx, dz), (dx * R) / 2, y, (dz * R) / 2, 0, Math.atan2(dx, dz), 0);
  }
  b.add(new THREE.CylinderGeometry(R * 0.96, R * 0.96, 0.03, 8, 1, false, from, cut), cheese, 0, y - H / 2 + 0.02, 0, 0, 0, 0, W, 1, 1.03);
  // Baquet et capot bleu
  b.box(c.body, 0.78, 0.1, 0.9, 0, y + H / 2 + 0.03, -0.2);
  for (const s of [-1, 1]) b.sphere(0xfff3c0, 0.1, s * 0.42, 0.52, 1.2, 1, 1, 0.6, 8, 5);
  // La part découpée, sur deux montants : aileron
  const wedge = (h: number, r: number, dy: number, col: number): void => b.add(new THREE.CylinderGeometry(r, r, h, 6, 1, false, -0.42, 0.84), col, 0, 1.0 + dy, -0.6, 0, PI, 0, 1.15, 1, 0.8);
  wedge(0.2, 0.84, 0, cheese);
  wedge(0.07, 0.87, 0.09, 0xfffaec);
  wedge(0.07, 0.87, -0.09, 0xefe3c4);
  for (const s of [-1, 1]) b.box(c.body, 0.06, 0.24, 0.1, s * 0.24, 0.86, -1.02);
};

/** Aile repliée de papillon, dressée le long du flanc (plan YZ), côté `s`. */
function foldedWing(b: PartBuilder, s: number, c: KartColors): void {
  const x = s * 0.86;
  const disc = (r: number, sy: number, sz: number, y: number, z: number, dx: number, col: number): void => b.add(new THREE.CylinderGeometry(r, r, 0.05, 12).rotateZ(PI / 2), col, x + s * dx, y, z, 0, 0, s * -0.12, 1, sy, sz);
  disc(0.42, 0.95, 1.2, 0.98, -0.82, 0, c.accent);
  disc(0.36, 0.92, 1.2, 0.98, -0.82, 0.012, 0xe2683a);
  disc(0.17, 1, 1.2, 1.08, -0.92, 0.024, 0x3a2430);
  disc(0.09, 1, 1.2, 1.08, -0.92, 0.036, c.accent);
  disc(0.28, 0.9, 1.15, 0.72, -0.4, 0.004, c.accent);
  disc(0.22, 0.9, 1.15, 0.72, -0.4, 0.016, 0xe2683a);
}

/** Hue : « la Chrysalide », petit bus rond rouge brique en trois anneaux de chenille, antennes, ailes repliées sur les flancs. */
const hue: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const cream = c.accent;
  // Trois anneaux : l'avant est la bouille du bus
  b.sphere(c.body, 0.62, 0, 0.62, 0.95, 1.12, 0.78, 0.95, 12, 7);
  b.add(new THREE.CapsuleGeometry(0.34, 1.0, 3, 10), c.body, 0, 0.48, -0.15, PI / 2, 0, 0, 2.05, 1, 0.72);
  b.sphere(0xb93d36, 0.6, 0, 0.6, -hl + 0.12, 1.12, 0.72, 0.75, 12, 7);
  for (const z of [0.42, -0.62]) b.add(new THREE.TorusGeometry(0.6, 0.04, 3, 14), cream, 0, 0.4, z, 0, 0, 0, 1.16, 0.62, 1);
  // Bandeau crème et vitres de bus
  b.add(new THREE.TorusGeometry(0.63, 0.05, 4, 14, PI), cream, 0, 0.58, 0.95, PI / 2, 0, 0, 1.11, 0.95, 1);
  for (const a of [-0.9, -0.3, 0.3, 0.9]) b.sphere(0x9fd8ea, 0.13, Math.sin(a) * 0.62, 0.8, 0.95 + Math.cos(a) * 0.5, 1.1, 0.75, 0.55, 8, 5);
  // Phares ronds, pare-chocs souriant
  for (const s of [-1, 1]) {
    b.sphere(cream, 0.12, s * 0.34, 0.5, hl + 0.28, 1, 1, 0.6, 9, 6);
    b.sphere(0xfff6cf, 0.085, s * 0.34, 0.5, hl + 0.33, 1, 1, 0.6, 8, 5);
    // Antennes enroulées
    b.limb(0x3a2430, 0.026, s * 0.16, 1.0, 1.18, s * 0.34, 1.28, 1.42, 5);
    b.torus(0x3a2430, 0.06, 0.024, 3, 7, s * 0.39, 1.31, 1.45, 0, s * 0.6);
    foldedWing(b, s, c);
  }
  b.add(new THREE.TorusGeometry(0.3, 0.035, 4, 12, PI), cream, 0, 0.44, hl + 0.33, 0.1, 0, PI);
  // Feux arrière
  for (const s of [-1, 1]) b.sphere(0xffb07a, 0.09, s * 0.36, 0.66, -hl - 0.3, 1, 1, 0.5, 8, 5);
  b.box(cream, 0.42, 0.06, 0.05, 0, 0.5, -hl - 0.32);
};

/** Taubira : « la Plume », grand livre ouvert bleu nuit dont le nez est un bec de plume doré ; plume en aileron, encrier. */
const taubira: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const page = 0xfbf3dc;
  const L = S.length - 0.55;
  const zc = -0.12;
  // Couverture et pages, ouvertes en V de part et d'autre du dos
  b.box(c.body, 0.3, 0.16, S.length, 0, 0.42, 0);
  for (const s of [-1, 1]) {
    const tilt = s * 0.26;
    b.box(c.body, 0.62, 0.06, L + 0.12, s * 0.42, 0.49, zc, 0, 0, tilt);
    b.box(page, 0.56, 0.09, L, s * 0.41, 0.555, zc, 0, 0, tilt);
    b.box(0xe6dab8, 0.55, 0.02, L - 0.02, s * 0.405, 0.608, zc, 0, 0, tilt);
    b.box(c.accent, 0.035, 0.12, L + 0.12, s * 0.725, 0.575, zc, 0, 0, tilt);
    // Lignes d'écriture sur le plat avant (traits, aucun texte)
    for (let i = 0; i < 5; i++) b.box(0x7c86b8, i === 4 ? 0.22 : 0.38, 0.012, 0.03, s * 0.43, 0.627, 1.02 - i * 0.12, 0, 0, tilt);
  }
  // Capot : fût de la plume, puis bec doré fendu
  b.cyl(c.body, 0.2, 0.3, 0.8, 10, 0, 0.6, 1.02, PI / 2);
  b.torus(c.accent, 0.215, 0.035, 5, 14, 0, 0.6, 1.4);
  b.add(new THREE.ConeGeometry(0.21, 0.6, 10), c.accent, 0, 0.57, hl + 0.28, PI / 2 + 0.08, 0, 0, 1.15, 1, 0.55);
  b.box(DARK, 0.022, 0.02, 0.32, 0, 0.665, hl + 0.28, 0.25);
  b.sphere(DARK, 0.035, 0, 0.7, hl + 0.14, 1, 0.5, 1, 6, 4);
  // Grande plume dorée couchée en travers : aileron
  const z = -hl + 0.18;
  for (const s of [-1, 1]) b.box(c.body, 0.06, 0.42, 0.1, s * 0.36, 0.78, z);
  b.limb(0xfff3cf, 0.026, -0.86, 0.97, z + 0.02, 0.98, 1.06, z - 0.04, 6);
  for (let i = 0; i < 9; i++) {
    const x = -0.62 + i * 0.175;
    const w = 0.13 + 0.17 * Math.sin(((i + 0.6) / 9.2) * PI);
    for (const s of [-1, 1]) b.add(new THREE.SphereGeometry(1, 6, 4), i % 2 ? c.accent : 0xf6d271, x + 0.05, 0.99 + x * 0.045, z + s * w * 0.55, 0, s * 0.5, 0, 0.115, 0.055, w);
  }
  // Encrier à l'arrière gauche
  b.cyl(0x1f2c66, 0.13, 0.17, 0.2, 8, 0.45, 0.74, -hl + 0.55);
  b.cyl(c.accent, 0.075, 0.075, 0.07, 8, 0.45, 0.87, -hl + 0.55);
};

/** Durif : flûte de pan roulante ; tuyaux dorés de longueurs croissantes pour capot, une seconde rangée dressée derrière, étoiles. */
const durif: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const hw = S.width / 2;
  const bore = 0x3a2a10;
  const deep = 0x2a1c50;
  b.box(c.body, S.width, 0.24, S.length - 0.2, 0, 0.44, -0.05);
  b.box(deep, S.width + 0.08, 0.1, S.length - 0.5, 0, 0.34, -0.05);
  // Capot : sept tuyaux couchés, bouchés devant, de plus en plus longs vers la gauche
  for (let i = 0; i < 7; i++) {
    const x = -hw + 0.09 + i * ((2 * hw - 0.18) / 6);
    const len = 0.95 + i * 0.13;
    const gold = i % 2 ? c.accent : 0xe3b23a;
    b.cyl(gold, 0.098, 0.098, len, 8, x, 0.62, 0.5 + len / 2, PI / 2);
    b.sphere(gold, 0.098, x, 0.62, 0.5 + len, 1, 1, 0.6, 8, 4);
    b.cyl(bore, 0.062, 0.062, 0.03, 7, x, 0.62, 0.49, PI / 2);
  }
  for (const z of [0.72, 1.2]) b.box(c.body, S.width + 0.06, 0.07, 0.13, 0, 0.71, z);
  // Rangée dressée à l'arrière : la silhouette de la flûte, plus basse à droite
  const z = -hl + 0.06;
  for (let i = 0; i < 8; i++) {
    const x = -hw + 0.02 + i * ((2 * hw - 0.04) / 7);
    const h = 0.42 + i * 0.08;
    b.cyl(i % 2 ? c.accent : 0xe3b23a, 0.088, 0.088, h, 8, x, 0.46 + h / 2, z);
    b.cyl(bore, 0.056, 0.056, 0.03, 7, x, 0.462 + h, z);
  }
  b.box(c.body, S.width + 0.16, 0.1, 0.24, 0, 0.62, z);
  b.box(0xf4f1e8, S.width + 0.17, 0.025, 0.25, 0, 0.62, z);
  // Étoiles sur les flancs et au milieu du bandeau arrière
  for (const s of [-1, 1]) for (const [q, r] of [[-0.75, 0.11], [-0.2, 0.14], [0.32, 0.1]]) b.star(c.accent, r, 0.05, s * (hw + 0.015), 0.46, q, 0, PI / 2);
  b.star(c.accent, 0.12, 0.05, 0, 0.62, z - 0.14);
  for (const s of [-1, 1]) b.sphere(0xfff6cf, 0.085, s * 0.44, 0.44, hl - 0.12, 1, 1, 0.6, 8, 5);
};

/** Jean-Marie Le Pen : chalutier à roues, coque sarcelle et liseré crème, cabine basse à l'avant, bouées orange, casiers derrière. */
const jmlepen: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const cream = 0xfaf0dc;
  const slat = 0xb9854c;
  // Coque : z, demi-largeur et hauteur en haut, puis en bas
  const ribs: readonly (readonly [number, number, number, number, number])[] = [
    [-hl - 0.12, 0.64, 0.8, 0.5, 0.36], [-0.5, 0.72, 0.76, 0.54, 0.3], [0.3, 0.72, 0.78, 0.52, 0.3], [0.95, 0.6, 0.86, 0.36, 0.34], [1.4, 0.34, 0.96, 0.14, 0.44], [1.68, 0.03, 1.06, 0.02, 0.62],
  ];
  const line = (s: number, t: number): P3[] => ribs.map(([z, wt, yt, wb, yb]) => [s * (wb + (wt - wb) * t), yb + (yt - yb) * t, z] as const);
  for (const s of [-1, 1]) {
    sheet(b, 0xa8432f, line(s, 0), line(s, 0.3), s > 0);
    sheet(b, c.body, line(s, 0.3), line(s, 0.78), s > 0);
    sheet(b, cream, line(s, 0.78), line(s, 1), s > 0);
    const top = line(s, 1);
    for (let i = 1; i < top.length; i++) b.limb(cream, 0.035, ...top[i - 1], ...top[i], 4);
    // Bouées sur les flancs
    for (const q of [-0.55, 0.42]) {
      b.torus(c.accent, 0.15, 0.055, 6, 12, s * 0.745, 0.58, q, 0, PI / 2);
      // Trois bandes sur l'anneau seul : jamais de croix dans un cercle.
      for (let i = 0; i < 3; i++) {
        const a = (i * 2 * PI) / 3;
        b.box(cream, 0.125, 0.125, 0.07, s * 0.745, 0.58 + Math.cos(a) * 0.15, q + Math.sin(a) * 0.15, a);
      }
    }
  }
  b.box(c.body, 1.28, 0.44, 0.06, 0, 0.58, -hl - 0.1);
  b.box(cream, 1.3, 0.08, 0.09, 0, 0.8, -hl - 0.1);
  b.box(slat, 1.24, 0.06, S.length - 0.5, 0, 0.56, -0.3);
  b.box(slat, 0.9, 0.06, 0.7, 0, 0.74, 0.9);
  // Cabine basse, vitres, toit sarcelle, projecteur
  b.box(cream, 0.66, 0.36, 0.46, 0, 0.93, 0.98);
  b.box(0x9fd8ea, 0.56, 0.15, 0.48, 0, 0.98, 0.98);
  b.box(0x9fd8ea, 0.68, 0.15, 0.32, 0, 0.98, 0.98);
  for (const x of [-0.29, 0, 0.29]) b.box(cream, 0.05, 0.16, 0.485, x, 0.98, 0.98);
  b.box(c.body, 0.78, 0.07, 0.6, 0, 1.13, 0.98);
  b.sphere(0xfff0b8, 0.075, 0, 1.2, 1.12, 1, 0.9, 1, 8, 5);
  for (const s of [-1, 1]) b.sphere(0xfff0b8, 0.07, s * 0.36, 0.78, 1.28, 1, 1, 0.8, 7, 5);
  // Casiers à l'arrière : lattes et filet, deux côte à côte, un petit flotteur sur chacun
  const z = -hl + 0.1;
  for (const s of [-1, 1]) {
    b.box(0x3b4a4a, 0.5, 0.3, 0.42, s * 0.31, 0.92, z);
    for (const y of [0.78, 0.92, 1.06]) b.box(slat, 0.56, 0.045, 0.48, s * 0.31, y, z);
    for (const x of [-0.25, 0, 0.25]) b.box(slat, 0.045, 0.32, 0.48, s * 0.31 + x, 0.92, z);
    b.sphere(c.accent, 0.105, s * 0.47, 1.17, z, 1, 1, 1, 8, 6);
    b.torus(cream, 0.105, 0.02, 3, 10, s * 0.47, 1.17, z, PI / 2);
  }
};

/** Surface de révolution : profil (rayon, hauteur) de l'extérieur vers l'intérieur, étirée en x et z. Les tronçons d'une même cuve se touchent et partent du centre : une coque fermée, donc une ombre juste. */
function lathe(b: PartBuilder, color: number, profile: readonly (readonly [number, number])[], sx: number, sz: number, z = 0, seg = 18): void {
  b.add(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg), color, 0, 0, z, 0, 0, 0, sx, 1, sz);
}

/** Coluche : grosse marmite d'émail jaune, le pilote assis dedans ; couvercle entrouvert qui fume, louche en aileron. Aucun logo. */
const coluche: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const [rx, rz] = [0.72, hl + 0.02];
  // Extérieur, liseré rouge, bord, intérieur sombre
  lathe(b, c.body, [[0, 0.27], [0.6, 0.27], [0.88, 0.34], [1, 0.48], [1.01, 0.74]], rx, rz);
  lathe(b, 0xfff3d0, [[1.012, 0.62], [1.03, 0.645], [1.012, 0.67]], rx, rz);
  lathe(b, c.accent, [[1.01, 0.74], [1.07, 0.76], [1.07, 0.82], [0.96, 0.83]], rx, rz);
  lathe(b, 0x4a4038, [[0.96, 0.83], [0.88, 0.42], [0, 0.42]], rx, rz);
  // Deux anses
  for (const s of [-1, 1]) {
    b.torus(c.accent, 0.17, 0.045, 5, 10, s * (rx + 0.06), 0.66, 0, PI / 2, 0, 0);
    for (const z of [-0.16, 0.16]) b.sphere(c.accent, 0.065, s * (rx + 0.01), 0.66, z, 0.8, 1, 1, 6, 4);
  }
  // Couvercle entrouvert à l'avant, bouton rouge
  const lid = new PartBuilder();
  lid.add(new THREE.SphereGeometry(1, 14, 4, 0, 2 * PI, 0, PI / 2), c.body, 0, 0, 0, 0, 0, 0, 0.54, 0.13, 0.42);
  lid.add(new THREE.TorusGeometry(1, 0.06, 4, 14), c.accent, 0, 0, 0, PI / 2, 0, 0, 0.53, 0.41, 0.5);
  lid.cyl(METAL, 0.04, 0.05, 0.05, 6, 0, 0.14, 0);
  lid.sphere(c.accent, 0.075, 0, 0.19, 0, 1, 0.7, 1, 7, 4);
  const g = lid.build();
  g.rotateX(0.2);
  g.translate(0, 0.86, 0.84);
  b.addRaw(g);
  // Vapeur qui s'échappe de chaque côté
  for (const s of [-1, 1]) for (const [x, y, z, r] of [[0.54, 0.9, 0.62, 0.09], [0.64, 1.02, 0.56, 0.12], [0.6, 1.19, 0.48, 0.09]] as const) b.sphere(0xf3f7fa, r, s * x, y, z, 1, 0.9, 1, 7, 4);
  // Petites flammes sous la marmite
  for (const [x, z] of [[-0.3, hl + 0.02], [0, hl + 0.1], [0.3, hl + 0.02], [-0.3, -hl + 0.02], [0, -hl - 0.05], [0.3, -hl + 0.02]]) {
    b.cone(0xf2701d, 0.1, 0.26, 5, x, 0.3, z);
    b.cone(0xffd84a, 0.055, 0.15, 5, x, 0.26, z + Math.sign(z) * 0.06);
  }
  // Louche en aileron : manche en travers, cuiller creuse à gauche
  const z = -hl - 0.08;
  for (const s of [-1, 1]) b.limb(METAL, 0.032, s * 0.34, 0.78, -hl + 0.12, s * 0.34, 1.05, z, 5);
  b.limb(CHROME, 0.045, -0.78, 1.07, z, 0.52, 1.07, z, 7);
  b.torus(CHROME, 0.075, 0.025, 4, 8, -0.84, 1.07, z);
  b.add(new THREE.SphereGeometry(0.24, 10, 4, 0, 2 * PI, PI / 2, PI / 2), CHROME, 0.72, 1.14, z);
  b.add(new THREE.CylinderGeometry(0.225, 0.225, 0.02, 10), 0xe8743b, 0.72, 1.12, z);
  b.torus(CHROME, 0.235, 0.022, 4, 12, 0.72, 1.14, z, PI / 2);
};

/** Balladur : chaise à porteurs à roulettes, caisse ardoise à moulures dorées, fenêtres à rideaux ivoire, deux longs brancards dorés. */
const balladur: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const hw = 0.62;
  const deep = 0x38526f;
  const glass = 0xbfe0ee;
  const zr = -hl + 0.02; // face arrière
  // Socle et caisse basse
  b.box(deep, 2 * hw + 0.08, 0.1, S.length + 0.06, 0, 0.36, 0);
  for (const s of [-1, 1]) {
    b.box(c.body, 0.07, 0.4, S.length, s * hw, 0.58, 0);
    // Panneaux moulurés
    for (const z of [-0.62, 0.1, 0.76]) {
      b.box(GOLD, 0.082, 0.27, z > 0.5 ? 0.5 : 0.62, s * hw, 0.58, z);
      b.box(c.accent, 0.094, 0.21, z > 0.5 ? 0.44 : 0.56, s * hw, 0.58, z);
    }
    b.box(GOLD, 0.1, 0.045, S.length + 0.02, s * hw, 0.79, 0);
    // Fenêtre latérale derrière l'épaule : montants, vitre, rideau, traverse cintrée
    for (const z of [zr + 0.04, -0.3]) b.box(c.body, 0.075, 0.42, 0.08, s * hw, 1.0, z);
    b.box(glass, 0.03, 0.36, 0.72, s * hw, 0.98, -0.68);
    for (const [z, w] of [[-0.95, 0.15], [-0.42, 0.15]]) b.box(c.accent, 0.055, 0.36, w, s * hw, 0.98, z);
    b.box(c.body, 0.09, 0.08, 0.86, s * hw, 1.21, -0.68);
    b.box(GOLD, 0.1, 0.03, 0.88, s * hw, 1.255, -0.68);
    // Brancards, au-dessus des roues, poignées ivoire
    b.limb(GOLD, 0.045, s * 0.76, 0.83, -hl - 0.62, s * 0.76, 0.83, hl + 0.72, 8);
    for (const z of [-hl - 0.62, hl + 0.72]) {
      b.limb(c.accent, 0.058, s * 0.76, 0.83, z, s * 0.76, 0.83, z - Math.sign(z) * 0.22, 8);
      b.sphere(GOLD, 0.07, s * 0.76, 0.83, z, 1, 1, 1, 7, 5);
    }
    for (const z of [-0.75, 0.65]) b.box(GOLD, 0.14, 0.09, 0.1, s * 0.69, 0.81, z);
  }
  // Face avant bombée : panneau ivoire, moulure en éventail, lanternes
  b.box(c.body, 2 * hw + 0.07, 0.5, 0.1, 0, 0.63, hl);
  b.add(new THREE.CylinderGeometry(hw, hw, 0.1, 14, 1, false, -PI / 2, PI).rotateX(-PI / 2), c.body, 0, 0.86, hl, 0, 0, 0, 1, 0.28, 1);
  b.box(GOLD, 0.86, 0.36, 0.12, 0, 0.62, hl);
  b.box(c.accent, 0.78, 0.29, 0.14, 0, 0.62, hl);
  for (let i = -2; i <= 2; i++) b.limb(GOLD, 0.03, Math.sin(i * 0.5) * 0.07, 0.56, hl + 0.075, Math.sin(i * 0.5) * 0.27, 0.51 + Math.cos(i * 0.5) * 0.2, hl + 0.075, 4);
  for (const s of [-1, 1]) {
    b.box(GOLD, 0.13, 0.19, 0.13, s * 0.53, 0.68, hl + 0.09);
    b.box(0xfff3c4, 0.1, 0.13, 0.15, s * 0.53, 0.68, hl + 0.09);
    b.cone(GOLD, 0.1, 0.09, 4, s * 0.53, 0.82, hl + 0.09, 0, PI / 4);
  }
  // Face arrière haute : fenêtre, rideaux noués, fronton arrondi, quatre pommes dorées
  b.box(c.body, 2 * hw + 0.07, 0.42, 0.08, 0, 0.6, zr);
  b.box(GOLD, 0.92, 0.27, 0.1, 0, 0.58, zr - 0.005);
  b.box(c.accent, 0.85, 0.2, 0.12, 0, 0.58, zr - 0.005);
  b.box(glass, 1.1, 0.38, 0.04, 0, 0.99, zr);
  for (const s of [-1, 1]) {
    // Rideau drapé : large en haut, serré par l'embrasse, évasé dessous
    sheet(b, c.accent, [[s * 0.06, 1.17, zr - 0.05], [s * 0.55, 1.17, zr - 0.05]], [[s * 0.4, 0.93, zr - 0.05], [s * 0.55, 0.93, zr - 0.05]], s < 0);
    sheet(b, 0xdccfb2, [[s * 0.4, 0.93, zr - 0.05], [s * 0.55, 0.93, zr - 0.05]], [[s * 0.33, 0.81, zr - 0.05], [s * 0.55, 0.81, zr - 0.05]], s < 0);
    b.box(GOLD, 0.19, 0.045, 0.05, s * 0.475, 0.93, zr - 0.05);
  }
  b.box(c.body, 2 * hw + 0.1, 0.08, 0.1, 0, 1.21, zr);
  b.add(new THREE.CylinderGeometry(hw, hw, 0.08, 14, 1, false, -PI / 2, PI).rotateX(-PI / 2), c.body, 0, 1.24, zr, 0, 0, 0, 1, 0.24, 1);
  b.add(new THREE.TorusGeometry(hw, 0.03, 4, 14, PI), GOLD, 0, 1.24, zr, 0, 0, 0, 1, 0.25, 1);
  for (const s of [-1, 1]) for (const z of [zr, -0.3]) b.sphere(GOLD, 0.06, s * hw, 1.3, z, 1, 1.2, 1, 7, 5);
};

/** Écran bombé de téléviseur dans son cadre, tourné vers `dir` (1 = avant, −1 = arrière). */
function tvScreen(b: PartBuilder, z: number, dir: number, y: number, w: number, h: number, x: number): void {
  b.box(0xe9dfc6, w + 0.13, h + 0.13, 0.05, x, y, z + dir * 0.01);
  b.box(0x23272b, w + 0.05, h + 0.05, 0.05, x, y, z + dir * 0.025);
  // Verre bombé aux coins arrondis, reflet en biais.
  const [nu, nv] = [8, 5];
  const at = (i: number, j: number): P3 => {
    const [u, v] = [(i / nu) * 2 - 1, (j / nv) * 2 - 1];
    const k = 1 - 0.1 * u * u * v * v;
    return [x + (u * k * w) / 2, y + (v * k * h) / 2, z + dir * (0.055 + 0.075 * (1 - u * u) * (1 - v * v) + 0.02 * (1 - u * u))];
  };
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const shine = i * dir + (dir < 0 ? nu - 1 : 0) - j;
      sheet(b, shine === -1 || shine === 0 ? 0xdcf0f4 : 0x9fc3cf, [at(i, j), at(i + 1, j)], [at(i, j + 1), at(i + 1, j + 1)], dir < 0);
    }
}

/** De Gaulle : poste de télévision des années 1960, caisse en bois verni, écran bombé, deux boutons ronds, antenne en râteau. */
const degaulle: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const wood = 0x9a5f30;
  const dark = 0x6f4120;
  const cream = 0xe9dfc6;
  // Caisse basse et filet bleu nuit
  b.box(dark, S.width - 0.12, 0.12, S.length, 0, 0.36, 0);
  for (const s of [-1, 1]) {
    b.box(wood, 0.09, 0.4, S.length, s * 0.68, 0.6, 0);
    b.box(c.body, 0.1, 0.1, S.length - 0.6, s * 0.685, 0.62, 0);
    b.box(c.accent, 0.105, 0.03, S.length - 0.6, s * 0.685, 0.54, 0);
  }
  // Poste avant : écran à gauche, boutons et haut-parleur à droite (vu de face)
  b.box(wood, 1.46, 0.66, 0.62, 0, 0.71, hl - 0.24);
  b.box(dark, 1.54, 0.06, 0.7, 0, 1.06, hl - 0.24);
  b.box(cream, 1.36, 0.56, 0.02, 0, 0.71, hl + 0.075);
  tvScreen(b, hl + 0.08, 1, 0.71, 0.82, 0.46, -0.2);
  for (const y of [0.87, 0.71]) {
    b.cyl(dark, 0.075, 0.085, 0.07, 10, 0.5, y, hl + 0.11, PI / 2);
    b.box(GOLD, 0.02, 0.1, 0.02, 0.5, y, hl + 0.15);
  }
  for (let i = 0; i < 3; i++) b.box(dark, 0.22, 0.022, 0.02, 0.5, 0.58 - i * 0.045, hl + 0.09);
  // Poste arrière : l'écran se voit aussi depuis la caméra de course
  b.box(wood, 1.46, 0.66, 0.4, 0, 0.75, -hl + 0.16);
  b.box(dark, 1.54, 0.06, 0.48, 0, 1.1, -hl + 0.16);
  b.box(cream, 1.36, 0.56, 0.02, 0, 0.75, -hl - 0.045);
  tvScreen(b, -hl - 0.05, -1, 0.75, 0.82, 0.46, 0.2);
  for (const y of [0.91, 0.75]) {
    b.cyl(dark, 0.075, 0.085, 0.07, 10, -0.5, y, -hl - 0.08, PI / 2);
    b.box(GOLD, 0.02, 0.1, 0.02, -0.5, y, -hl - 0.12);
  }
  for (let i = 0; i < 3; i++) b.box(dark, 0.22, 0.022, 0.02, -0.5, 0.62 - i * 0.045, -hl - 0.06);
  // Antenne en râteau, sur la gauche : la tête et le côté droit restent dégagés
  const [ax, az] = [0.6, -hl + 0.14];
  b.cyl(dark, 0.09, 0.11, 0.05, 8, ax, 1.15, az);
  b.limb(CHROME, 0.022, ax, 1.13, az, ax, 1.86, az, 5);
  b.limb(CHROME, 0.022, ax, 1.62, az - 0.3, ax, 2.08, az + 0.26, 5);
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const w = 0.36 - t * 0.16;
    b.limb(i ? CHROME : c.accent, 0.026, ax - w, 1.62 + t * 0.46, az - 0.3 + t * 0.56, ax + w, 1.62 + t * 0.46, az - 0.3 + t * 0.56, 4);
  }
};

/** Chirac : grosse pomme rouge entière sur quatre roues, le pilote dans le creux du dessus ; queue et feuille en antenne, cageot derrière. */
const chirac: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const [rx, rz] = [0.9, hl + 0.06];
  // Peau : rouge, puis dorée autour du creux, chair d'ombre au fond
  lathe(b, 0xa82420, [[0, 0.36], [0.25, 0.34], [0.42, 0.27], [0.66, 0.36]], rx, rz, 0, 20);
  lathe(b, c.body, [[0.66, 0.36], [0.87, 0.54], [0.99, 0.75], [0.98, 0.88], [0.88, 1.0]], rx, rz, 0, 20);
  lathe(b, 0xdc4a35, [[0.88, 1.0], [0.76, 1.06], [0.66, 1.05]], rx, rz, 0, 20);
  lathe(b, 0xe9b04a, [[0.66, 1.05], [0.56, 0.99], [0.5, 0.9]], rx, rz, 0, 20);
  lathe(b, 0x7c2a1c, [[0.5, 0.9], [0.46, 0.44], [0, 0.44]], rx, rz, 0, 20);
  // Reflets de peau lustrée
  for (const s of [-1, 1]) {
    b.sphere(0xf08a72, 1, s * 0.52, 0.985, 0.66, 0.12, 0.03, 0.17, 8, 4);
    b.sphere(0xfff6cf, 0.09, s * 0.42, 0.6, hl - 0.08, 1, 1, 0.6, 8, 5);
  }
  // Queue et grande feuille, à gauche derrière l'épaule
  b.limb(0x6b4526, 0.045, 0.42, 0.94, -0.72, 0.5, 1.22, -0.8, 6);
  b.limb(0x7d5430, 0.05, 0.5, 1.22, -0.8, 0.46, 1.46, -0.92, 6);
  b.add(new THREE.SphereGeometry(1, 8, 5), c.accent, 0.78, 1.42, -0.86, 0.35, 0.25, 0.45, 0.3, 0.035, 0.17);
  b.limb(0x4b8a27, 0.014, 0.5, 1.3, -0.82, 1.02, 1.55, -0.86, 4);
  // Cageot de petites pommes
  const z = -hl - 0.2;
  const slat = 0xc79a5c;
  b.box(0x8f6636, 1.0, 0.05, 0.42, 0, 0.5, z);
  for (const y of [0.6, 0.76]) {
    for (const s of [-1, 1]) {
      b.box(slat, 1.06, 0.11, 0.035, 0, y, z + s * 0.21);
      b.box(slat, 0.035, 0.11, 0.42, s * 0.52, y, z);
    }
  }
  for (const s of [-1, 1]) for (const q of [-0.2, 0.2]) b.box(0xa87a42, 0.07, 0.4, 0.06, s * 0.5, 0.66, z + q);
  for (const [x, dz, i] of [[-0.34, 0, 0], [-0.12, 0.06, 1], [0.11, -0.04, 0], [0.33, 0.03, 2]]) {
    b.sphere([c.body, 0xe9b04a, 0x9cc24a][i], 0.125, x, 0.83, z + dz, 1, 0.92, 1, 8, 6);
    b.cyl(0x6b4526, 0.012, 0.012, 0.08, 4, x, 0.96, z + dz);
  }
};

/** Soufflet plissé le long de z : anneaux rectangulaires alternés, deux teintes par pli. */
function bellows(b: PartBuilder, z0: number, z1: number, n: number, w: number, y0: number, y1: number, depth: number, light: number, dark: number, trim: number): void {
  const ring = (i: number, k = 0): P3[] => {
    const d = i % 2 ? depth : 0;
    const z = z0 + ((z1 - z0) * i) / n;
    return [[-w + d - k, y0, z], [-w + d - k, y1 - d + k, z], [w - d + k, y1 - d + k, z], [w - d + k, y0, z]];
  };
  for (let i = 0; i < n; i++) sheet(b, i % 2 ? dark : light, ring(i), ring(i + 1), true);
  // Arêtes renforcées
  for (let i = 0; i <= n; i += 2) {
    const r = ring(i, 0.006);
    for (let j = 0; j < 3; j++) b.limb(trim, 0.017, ...r[j], ...r[j + 1], 4);
  }
}

/** Giscard : accordéon bleu ciel, deux caisses reliées par un long soufflet ; clavier nacré devant, boutons nacrés derrière. */
const giscard: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const deep = 0x2f7fb4;
  const pearl = 0xf4f0ea;
  const hw = S.width / 2;
  b.box(0x26507a, S.width - 0.2, 0.1, S.length - 0.3, 0, 0.34, 0);
  // Caisse avant, arrondie, grille dorée
  b.box(c.body, S.width, 0.5, 0.72, 0, 0.62, hl - 0.4);
  b.add(new THREE.CylinderGeometry(0.25, 0.25, S.width, 12, 1).rotateZ(PI / 2), c.body, 0, 0.62, hl - 0.05);
  b.box(CHROME, S.width + 0.04, 0.04, 0.7, 0, 0.4, hl - 0.4);
  // Clavier en travers du capot : touches blanches, dièses
  b.box(deep, S.width - 0.04, 0.04, 0.42, 0, 0.88, hl - 0.4);
  for (let i = 0; i < 10; i++) b.box(pearl, 0.105, 0.05, 0.36, -0.531 + i * 0.118, 0.905, hl - 0.4);
  for (const i of [0, 1, 3, 4, 5, 7, 8]) b.box(DARK, 0.055, 0.04, 0.2, -0.472 + i * 0.118, 0.945, hl - 0.48);
  // Clavier sur les deux flancs
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) b.box(pearl, 0.04, 0.26, 0.095, s * (hw + 0.01), 0.66, hl - 0.68 + i * 0.108);
    for (const i of [0, 1, 3, 4]) b.box(DARK, 0.04, 0.14, 0.05, s * (hw + 0.03), 0.72, hl - 0.626 + i * 0.108);
    b.sphere(0xfff6cf, 0.085, s * 0.42, 0.62, hl + 0.19, 1, 1, 0.6, 8, 5);
  }
  for (let i = 0; i < 4; i++) b.box(CHROME, 0.4, 0.025, 0.03, 0, 0.52 + i * 0.06, hl + 0.19);
  // Soufflet
  bellows(b, -hl + 0.5, hl - 0.76, 14, hw + 0.02, 0.36, 0.8, 0.13, pearl, 0x3f6f9c, c.body);
  // Caisse arrière : rangées de boutons nacrés, filet chromé, courroie
  b.box(c.body, S.width + 0.06, 0.62, 0.5, 0, 0.7, -hl + 0.26);
  b.box(CHROME, S.width + 0.1, 0.04, 0.52, 0, 0.42, -hl + 0.26);
  b.box(CHROME, S.width + 0.1, 0.04, 0.52, 0, 1.0, -hl + 0.26);
  b.box(deep, S.width - 0.12, 0.44, 0.03, 0, 0.71, -hl);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) b.cyl(pearl, 0.045, 0.045, 0.05, 6, -0.44 + i * 0.165 + j * 0.03, 0.84 - j * 0.13, -hl - 0.02, PI / 2);
};

/** Mitterrand : pyramide de verre, panneaux bleutés et arêtes de métal ; le pilote dans la pente avant, la pointe derrière lui. */
const mitterrand: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const [w, y0, zf, zb] = [0.76, 0.42, hl + 0.2, -hl - 0.08];
  const apex: P3 = [0, 1.4, -hl + 0.12];
  const steel = 0x7f8fa0;
  const panes = [c.body, 0xa9cfe2, 0xe6f3f8, 0x8fbdd6];
  const mix = (p: P3, q: P3, t: number): P3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  const N = 6;
  /** Face A-B-sommet : `rows` rangées de losanges, puis le treillis ; `back` = envers sombre visible depuis l'habitacle. */
  const face = (A: P3, B: P3, rows: number, back: boolean): void => {
    const at = (i: number, k: number): P3 => {
      const t = k / N;
      const [p, q] = [mix(A, apex, t), mix(B, apex, t)];
      return k === N ? apex : mix(p, q, i / (N - k));
    };
    for (let k = 0; k < rows; k++)
      for (let i = 0; i < N - k; i++) {
        sheet(b, panes[(i * 3 + k) % 4], [at(i, k), at(i + 1, k)], [at(i, k + 1), at(i, k + 1)]);
        if (i < N - k - 1) sheet(b, panes[(i * 3 + k + 2) % 4], [at(i + 1, k), at(i + 1, k + 1)], [at(i, k + 1), at(i, k + 1)]);
      }
    // Envers en retrait : plus loin que le contour du joueur, sinon son côté noir recouvre le verre.
    if (back) {
      const inn = (p: P3): P3 => [p[0] * 0.82, p[1] - 0.02, p[2] * 0.88];
      const top: P3 = [0, apex[1] - 0.2, apex[2] * 0.88];
      sheet(b, 0x5f8299, [inn(A), inn(B)], [top, top], true);
    }
    for (let i = 1; i < N; i++) {
      const top = Math.min(rows, N - i);
      b.limb(steel, 0.011, ...at(i, 0), ...at(i, top), 3);
      b.limb(steel, 0.011, ...at(N - i, 0), ...at(N - i - top, top), 3);
      if (i <= rows && N - i > 0) b.limb(steel, 0.011, ...at(0, i), ...at(N - i, i), 3);
    }
  };
  const [fl, fr, bl, br]: P3[] = [[w, y0, zf], [-w, y0, zf], [w, y0, zb], [-w, y0, zb]];
  face(fr, fl, 2, false);
  face(fl, bl, N, true);
  face(br, fr, N, true);
  face(bl, br, N, true);
  // Arêtes et pointe
  for (const p of [fl, fr, bl, br]) b.limb(CHROME, 0.03, ...p, ...apex, 6);
  b.sphere(CHROME, 0.05, ...apex, 1, 1, 1, 7, 5);
  // Socle de pierre, liseré rose, bassin et phares
  b.box(0xd9cfbc, 2 * w + 0.1, 0.12, zf - zb + 0.1, 0, 0.36, (zf + zb) / 2);
  b.box(c.accent, 2 * w + 0.13, 0.04, zf - zb + 0.13, 0, 0.33, (zf + zb) / 2);
  for (const s of [-1, 1]) b.sphere(0xfff6cf, 0.08, s * 0.5, 0.38, zf + 0.06, 1, 0.8, 0.6, 8, 5);
};

/** Trump : porte-conteneurs doré, trois conteneurs empilés derrière le siège, cravate géante en banderole. */
const trump: KartBuilderFn = (b, S, c) => {
  const hl = S.length / 2;
  const navy = 0x1d2a4a;
  const dark = 0x9a6f1c;
  // Châssis et plateau
  b.box(c.body, 1.0, 0.16, S.length, 0, 0.42, 0);
  b.box(dark, 1.36, 0.08, 1.1, 0, 0.53, -1.08);
  for (const s of [-1, 1]) {
    b.box(c.body, 0.16, 0.2, 1.15, s * 0.58, 0.46, 0.08);
    b.box(c.accent, 0.17, 0.05, 1.17, s * 0.585, 0.47, 0.08);
    // Garde-boue, marchepied
    for (const z of [S.axleF, S.axleR]) b.box(c.body, 0.3, 0.05, 0.7, s * 0.77, 0.69, z);
    b.box(CHROME, 0.2, 0.04, 0.42, s * 0.66, 0.37, 0.1);
  }
  // Cabine basse : capot, pare-brise couché, calandre chromée, phares
  b.box(c.body, 0.98, 0.34, 0.92, 0, 0.62, hl - 0.38);
  b.box(0xe3b548, 0.8, 0.06, 0.8, 0, 0.81, hl - 0.4);
  b.box(0xbfe6f5, 0.86, 0.24, 0.04, 0, 0.88, hl - 0.86, -0.55);
  b.box(c.body, 0.94, 0.05, 0.06, 0, 0.99, hl - 0.93);
  b.box(CHROME, 0.72, 0.36, 0.06, 0, 0.6, hl + 0.09);
  for (let i = 0; i < 4; i++) b.box(navy, 0.62, 0.045, 0.03, 0, 0.49 + i * 0.075, hl + 0.12);
  b.box(CHROME, 1.3, 0.14, 0.2, 0, 0.35, hl + 0.16);
  for (const s of [-1, 1]) {
    b.sphere(0xfff3c4, 0.09, s * 0.44, 0.66, hl + 0.1, 1, 1, 0.6, 8, 5);
    b.sphere(0xff9f2e, 0.04, s * 0.3, 0.86, hl - 0.05, 1, 0.8, 1, 6, 4);
  }
  // Conteneurs en travers du plateau : deux dessous, un dessus ; nervures verticales, portes à l'arrière
  const container = (color: number, rib: number, x: number, y: number, w: number): void => {
    const [h, d, z] = [0.33, 0.92, -1.12];
    b.box(color, w, h, d, x, y + h / 2, z);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) b.box(rib, 0.025, h - 0.07, 0.06, x + (s * w) / 2, y + h / 2, z - d / 2 + 0.12 + i * 0.136);
      b.box(rib, w + 0.03, 0.035, 0.035, x, y + h - 0.012, z + (s * d) / 2);
      b.box(rib, 0.02, h - 0.08, 0.03, x + s * w * 0.22, y + h / 2, z - d / 2);
      b.box(rib, 0.035, h, 0.035, x + (s * w) / 2, y + h / 2, z - d / 2);
    }
    b.box(rib, 0.018, h - 0.04, 0.02, x, y + h / 2, z - d / 2);
  };
  container(0x2f7f86, 0x1f5a60, 0.335, 0.57, 0.64);
  container(navy, 0x3a4f80, -0.335, 0.57, 0.64);
  container(0xe3b548, dark, 0, 0.91, 0.72);
  // Cravate banderole : nœud à l'avant du conteneur du haut, pan posé sur le toit puis au vent, pointe
  b.box(0xb01822, 0.2, 0.1, 0.13, 0, 1.28, -0.74);
  const pan: [number, number, number][] = [[0.09, 1.28, -0.78], [0.15, 1.27, -1.2], [0.19, 1.27, -1.58], [0.23, 1.12, -1.78], [0.26, 1.12, -1.98], [0.28, 0.94, -2.14], [0, 0.84, -2.32]];
  // Pan épais : une nappe sans épaisseur disparaît sous le contour noir du joueur.
  const e = 0.07;
  for (let i = 0; i < pan.length - 1; i++) {
    const [[w0, y0, z0], [w1, y1, z1]] = [pan[i], pan[i + 1]];
    const col = i % 2 ? 0xb81c27 : c.accent;
    sheet(b, col, [[-w0, y0 + e, z0], [w0, y0 + e, z0]], [[-w1, y1 + e, z1], [w1, y1 + e, z1]]);
    sheet(b, 0x961019, [[-w0, y0, z0], [w0, y0, z0]], [[-w1, y1, z1], [w1, y1, z1]], true);
    for (const s of [-1, 1]) sheet(b, 0x961019, [[s * w0, y0, z0], [s * w0, y0 + e, z0]], [[s * w1, y1, z1], [s * w1, y1 + e, z1]], s > 0);
  }
};

/** Karts dont la caisse est une coque fermée : pas de plancher sombre dessous. */
export const KART_HULLS: ReadonlySet<string> = new Set(['washington', 'sarkozy', 'bayrou', 'coluche', 'chirac']);

/** Roues propres à un kart (voir `characterWheelGeometry`) ; absent = roues standard. */
export const KART_WHEELS: Readonly<Record<string, number>> = { lassalle: 3, washington: 3, bayrou: 4, bove: 3 };

/** Échelle des roues arrière (défaut 1,25) : plus grandes, elles sont remontées d'autant. Visuel seul. */
export const KART_REAR_WHEELS: Readonly<Record<string, number>> = { bayrou: 1.95 };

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
  royal,
  sarkozy,
  bayrou,
  pecresse,
  hamon,
  dupontaignan,
  tondelier,
  joly,
  bove,
  besancenot,
  laguiller,
  cope,
  hue,
  taubira,
  durif,
  jmlepen,
  coluche,
  balladur,
  degaulle,
  chirac,
  giscard,
  mitterrand,
  trump,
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
