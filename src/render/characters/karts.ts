/**
 * Carrosseries personnalisées des 16 karts (DESIGN §4.2, colonne « Kart »).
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

/** Pièces communes : plancher, siège, colonne + volant, échappements. */
export function baseChassis(b: PartBuilder, S: ShapeParams): void {
  const hl = S.length / 2;
  b.box(DARK, S.width * 0.85, 0.1, S.length * 0.95, 0, 0.3, 0);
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

// ───────────────────────────── 16 karts ─────────────────────────────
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
