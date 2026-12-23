/**
 * Lille — détails locaux (DESIGN.md §7, « Détails locaux ») : petits props gourmands et populaires,
 * posés hors piste (Grand-Place entre la ligne de départ et la Vieille Bourse, boulevard Vauban).
 *
 *  1. Baraque à frites (caravane, auvent rayé rouge/blanc, cornet géant sur le toit) ×2 :
 *     Grand-Place + boulevard Vauban ;
 *  2. Terrasse moules-frites : tables, cocottes noires de moules, cornets, seau de coquilles vides ;
 *  3. Estaminet en brique à pignon à redents : devanture verte, enseigne potence (pictogramme),
 *     ardoise sur chevalet, vitrine de gaufres / merveilleux / bocaux de chicorée ;
 *  4. Étals de la Braderie : tréteaux, piles de vaisselle, lampes, livres, vieux vélo, cagette de
 *     maroilles, guirlande de fanions ;
 *  5. Deux géants de procession (effigies d'osier stylisées, sans visage ni personnage réel).
 *
 * Aucune marque, aucun texte réel : enseignes en pictogrammes. Tout est fusionné dans UN maillage
 * (matériau `structure` à vertex colors) → +1 draw call, ≈ 9 k triangles.
 */
import * as THREE from 'three';
import { mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { LILLE, PropKit } from './kit';

/** Couleurs d'appoint des détails. */
const C = {
  red: 0xd7263d,
  white: 0xf7f3ea,
  cream: 0xf1e3c2,
  fry: 0xf2c53d,
  fryDark: 0xd9a227,
  black: 0x1d1f24,
  mussel: 0x23283a,
  shell: 0x3b4466,
  wood: 0x8a5a36,
  woodDark: 0x5e3b22,
  green: 0x2f6b45,
  chalk: 0xeeeeea,
  blue: 0x2e62b5,
  copper: 0xb8733a,
  maroilles: 0xe08a2e,
  tyre: 0x2a2a2a,
  glass: 0x9cc3d6,
  waffle: 0xc8893f,
  meringue: 0xfbf6ee,
  yellow: 0xf0c419,
} as const;

/** Nom du groupe ajouté au décor (utilisé par les tests). */
export const LILLE_DETAILS_NAME = 'lille:details';

/** Triangle-fanion double face dans le plan XY local (pointe vers le bas). */
export function pennant(kit: PropKit, f: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, color: number): void {
  const a = new THREE.Vector3(x - w / 2, y, z).applyMatrix4(f);
  const b = new THREE.Vector3(x + w / 2, y, z).applyMatrix4(f);
  const c = new THREE.Vector3(x, y - h, z).applyMatrix4(f);
  const n = new THREE.Vector3(0, 0, 1).transformDirection(f);
  const col = new THREE.Color(color);
  kit.batch.tri(a, b, c, col, n);
  kit.batch.tri(a, b, c, col, n.clone().multiplyScalar(-1));
}

/** Cornet de frites (cône rayé + bâtonnets), base à y, hauteur ≈ 1,3 × s. */
export function fryCone(kit: PropKit, f: THREE.Matrix4, x: number, y: number, z: number, s: number): void {
  kit.put(f, kit.cone8, x, y + 0.5 * s, z, 0.42 * s, s, 0.42 * s, C.red, 0, Math.PI);
  kit.put(f, kit.cyl, x, y + 0.82 * s, z, 0.38 * s, 0.12 * s, 0.38 * s, C.white);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    kit.put(f, kit.box, x + Math.cos(a) * 0.17 * s, y + 1.05 * s, z + Math.sin(a) * 0.17 * s, 0.09 * s, 0.55 * s, 0.09 * s, k % 2 ? C.fry : C.fryDark, a, 0.18 * Math.cos(a), 0.18 * Math.sin(a));
  }
}

/** Baraque à frites : caravane, auvent rayé, comptoir, cornet géant sur le toit. Façade vers +Z. */
export function friterie(kit: PropKit, f: THREE.Matrix4): void {
  const w = 6;
  const d = 2.8;
  // caisse sur roues + timon
  kit.put(f, kit.box, 0, 1.75, 0, w, 2.3, d, C.cream);
  kit.put(f, kit.box, 0, 0.75, 0, w + 0.04, 0.3, d + 0.04, C.red);
  kit.put(f, kit.box, 0, 2.95, 0, w + 0.3, 0.18, d + 0.3, C.red);
  for (const x of [-1.6, 1.6]) {
    for (const zs of [-1, 1]) kit.put(f, kit.cyl, x, 0.38, zs * (d / 2 - 0.1), 0.38, 0.25, 0.38, C.tyre, 0, Math.PI / 2);
  }
  kit.put(f, kit.box, -w / 2 - 0.7, 0.45, 0, 1.4, 0.1, 0.12, C.black);
  // passe-plat, comptoir, rayures de façade
  kit.put(f, kit.box, 0.4, 1.95, d / 2 + 0.01, 3.6, 1.1, 0.06, C.black);
  kit.put(f, kit.box, 0.4, 1.35, d / 2 + 0.25, 4, 0.1, 0.5, C.wood);
  kit.put(f, kit.box, -2.4, 1.7, d / 2 + 0.01, 0.6, 1.9, 0.05, C.red);
  // auvent rayé incliné (8 lés alternés)
  for (let k = 0; k < 8; k++) {
    kit.put(f, kit.box, -w / 2 + 0.375 + k * 0.75, 2.75, d / 2 + 0.55, 0.75, 0.06, 1.2, k % 2 ? C.white : C.red, 0, 0.35);
  }
  // enseigne pictogramme (panneau jaune + cornet rouge stylisé)
  kit.put(f, kit.box, 0, 3.45, d / 2 - 0.1, 3.4, 0.8, 0.12, C.yellow);
  kit.put(f, kit.cone4, -1.1, 3.45, d / 2, 0.22, 0.6, 0.06, C.red, 0, 0, Math.PI);
  kit.put(f, kit.box, 0.4, 3.45, d / 2, 1.8, 0.16, 0.05, C.red);
  // cornet géant sur le toit + petit pot de sauce
  fryCone(kit, f, 1.3, 3.0, 0, 1.5);
  kit.put(f, kit.ico, -1.6, 3.35, 0, 0.42, 0.32, 0.42, C.white);
  kit.put(f, kit.cyl, -1.6, 3.15, 0, 0.45, 0.25, 0.45, C.red);
  // cornets sur le comptoir
  fryCone(kit, f, -0.6, 1.4, d / 2 + 0.3, 0.35);
  fryCone(kit, f, 1.2, 1.4, d / 2 + 0.3, 0.35);
}

/** Table ronde de terrasse + 2 chaises, garnie selon `kind`. Centre local (x, z). */
export function bistroTable(kit: PropKit, f: THREE.Matrix4, x: number, z: number, cloth: number, kind: 'moules' | 'plain'): void {
  kit.put(f, kit.box, x, 0.38, z, 0.12, 0.76, 0.12, C.black);
  kit.put(f, kit.cyl, x, 0.78, z, 0.55, 0.06, 0.55, cloth);
  for (const dx of [-0.85, 0.85]) {
    kit.put(f, kit.box, x + dx, 0.45, z, 0.45, 0.06, 0.45, C.wood);
    kit.put(f, kit.box, x + dx * 1.22, 0.78, z, 0.06, 0.62, 0.45, C.wood);
    kit.put(f, kit.box, x + dx, 0.22, z, 0.3, 0.44, 0.3, C.woodDark);
  }
  if (kind === 'moules') {
    // cocotte noire, couvercle de biais, tas de moules ; cornet de frites
    kit.put(f, kit.cyl, x - 0.18, 0.95, z, 0.22, 0.28, 0.22, C.black);
    kit.put(f, kit.ico, x - 0.18, 1.1, z, 0.2, 0.12, 0.2, C.mussel);
    kit.put(f, kit.cyl, x + 0.12, 0.86, z - 0.28, 0.22, 0.03, 0.22, C.black, 0, 0.5);
    fryCone(kit, f, x + 0.25, 0.81, z + 0.15, 0.18);
  }
}

/** Terrasse moules-frites : 6 tables + parasols + seau de coquilles vides. Façade vers +Z. */
function moulesFrites(kit: PropKit, f: THREE.Matrix4): void {
  // plancher de terrasse
  kit.put(f, kit.box, 0, 0.06, 0, 15, 0.12, 7.2, C.woodDark);
  const cloths = [C.white, LILLE.gold, C.white];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 2; j++) {
      const x = -5 + i * 5;
      const z = -1.7 + j * 3.4;
      bistroTable(kit, f, x, z, cloths[i], 'moules');
      kit.put(f, kit.box, x, 1.6, z, 0.06, 1.7, 0.06, C.black);
      kit.put(f, kit.cone8, x, 2.6, z, 1.5, 0.6, 1.5, j === 0 ? C.red : LILLE.gold);
    }
  }
  // montagne de coquilles vides dans un seau de zinc
  kit.put(f, kit.cyl, 7, 0.55, 2.8, 0.45, 0.9, 0.45, 0x8d949c);
  kit.put(f, kit.ico, 7, 1.05, 2.8, 0.55, 0.45, 0.55, C.shell);
  kit.put(f, kit.ico, 7.2, 1.35, 2.7, 0.3, 0.3, 0.3, C.mussel);
  // grande marmite fumante en vitrine (sur un tréteau)
  kit.put(f, kit.box, -7, 0.5, 2.9, 0.9, 0.9, 0.9, C.wood);
  kit.put(f, kit.cyl, -7, 1.25, 2.9, 0.5, 0.6, 0.5, C.black);
  kit.put(f, kit.ico, -7, 1.6, 2.9, 0.42, 0.25, 0.42, C.mussel);
  kit.put(f, kit.ico, -7, 2.3, 2.9, 0.3, 0.3, 0.3, 0xe8eef2);
  kit.put(f, kit.ico, -6.85, 2.85, 2.85, 0.22, 0.22, 0.22, 0xf4f7f9);
}

/** Estaminet : maison de brique à pignon à redents, devanture verte, enseigne potence. Façade +Z. */
export function estaminet(kit: PropKit, f: THREE.Matrix4): void {
  const w = 8;
  const d = 7;
  kit.span(f, -w / 2, w / 2, -0.5, 8, -d / 2, d / 2, LILLE.brick);
  kit.steppedGable(f, 0, 8, d / 2 - 0.25, w, 0.9, 4, 0.5, LILLE.brick);
  kit.gable(f, 0, 8, -0.2, w, 3.2, d - 0.4, LILLE.slate);
  kit.span(f, -w / 2, w / 2, 3.5, 3.8, d / 2, d / 2 + 0.06, LILLE.stone);
  // devanture verte : porte + 2 vitrines
  kit.span(f, -w / 2 + 0.3, w / 2 - 0.3, 0, 3.3, d / 2, d / 2 + 0.12, C.green);
  kit.span(f, -0.7, 0.7, 0, 2.6, d / 2 + 0.12, d / 2 + 0.16, C.woodDark);
  for (const x of [-2.4, 2.4]) kit.span(f, x - 1.3, x + 1.3, 0.9, 2.8, d / 2 + 0.12, d / 2 + 0.16, C.glass);
  // vitrine gauche : gaufres empilées + merveilleux
  for (let k = 0; k < 3; k++) kit.put(f, kit.box, -3.2 + k * 0.8, 1.05 + k * 0.03, d / 2 + 0.4, 0.6, 0.08 + k * 0.04, 0.4, C.waffle);
  for (let k = 0; k < 3; k++) kit.put(f, kit.ico, -2.9 + k * 0.7, 1.45, d / 2 + 0.4, 0.26, 0.24, 0.26, C.meringue);
  // vitrine droite : pyramide de bocaux de chicorée (bleu/jaune génériques)
  for (let row = 0; row < 3; row++) {
    for (let k = 0; k < 3 - row; k++) {
      const x = 2.4 + (k - (2 - row) / 2) * 0.55;
      kit.put(f, kit.cyl, x, 1.1 + row * 0.42, d / 2 + 0.4, 0.2, 0.4, 0.2, (row + k) % 2 ? C.blue : C.yellow);
    }
  }
  kit.span(f, 1.1, 3.7, 0.85, 0.9, d / 2 + 0.16, d / 2 + 0.7, C.wood);
  // façade arrière (vue depuis la Vieille Bourse) : pignon à redents + fenêtres
  kit.steppedGable(f, 0, 8, -d / 2 + 0.25, w, 0.9, 4, 0.5, LILLE.brick);
  for (const x of [-2.4, 0, 2.4]) {
    kit.span(f, x - 0.55, x + 0.55, 4.6, 6.6, -d / 2 - 0.06, -d / 2, LILLE.window);
    kit.span(f, x - 0.55, x + 0.55, 1.0, 2.6, -d / 2 - 0.06, -d / 2, LILLE.window);
  }
  // fenêtres d'étage
  for (const x of [-2.4, 0, 2.4]) kit.span(f, x - 0.55, x + 0.55, 4.6, 6.6, d / 2, d / 2 + 0.06, LILLE.window);
  // enseigne potence : bras de fer forgé + panneau or (pictogramme chope + gaufre)
  kit.put(f, kit.box, w / 2 - 0.4, 3.95, d / 2 + 0.75, 0.08, 0.08, 1.5, LILLE.iron);
  kit.put(f, kit.box, w / 2 - 0.4, 3.3, d / 2 + 1.2, 0.08, 1.2, 0.9, LILLE.gold);
  kit.put(f, kit.cyl, w / 2 - 0.35, 3.35, d / 2 + 1.2, 0.18, 0.45, 0.18, C.cream);
  kit.put(f, kit.box, w / 2 - 0.35, 3.35, d / 2 + 0.98, 0.06, 0.25, 0.12, C.cream);
  // ardoise sur chevalet (lignes de craie)
  kit.put(f, kit.box, -1.6, 0.8, d / 2 + 1.6, 0.9, 1.3, 0.06, C.black, 0, -0.18);
  for (let k = 0; k < 4; k++) kit.put(f, kit.box, -1.6, 1.15 - k * 0.22, d / 2 + 1.63 + k * 0.04, 0.6 - (k % 2) * 0.2, 0.04, 0.02, C.chalk, 0, -0.18);
  kit.put(f, kit.box, -1.6, 0.6, d / 2 + 1.3, 0.06, 1.2, 0.06, C.wood, 0, 0.35);
  // terrasse devant
  bistroTable(kit, f, -2.6, d / 2 + 3, C.red, 'plain');
  bistroTable(kit, f, 2.6, d / 2 + 3, C.red, 'plain');
}

/** Étal de braderie : tréteaux + plateau + bric-à-brac aléatoire. Façade vers +Z. */
export function braderieStall(kit: PropKit, f: THREE.Matrix4, rand: () => number, maroilles: boolean): void {
  const w = 4;
  kit.put(f, kit.box, 0, 0.82, 0, w, 0.06, 1.2, rand() < 0.5 ? C.white : 0xe9d8b4);
  for (const x of [-1.6, 1.6]) {
    for (const s of [-1, 1]) kit.put(f, kit.box, x, 0.4, s * 0.25, 0.07, 0.86, 0.07, C.wood, 0, s * 0.45);
  }
  const plates = [C.white, 0x9fc4e0, 0xe7c8a0];
  let x = -1.6;
  while (x < 1.5) {
    const r = rand();
    if (r < 0.3) {
      // pile d'assiettes
      const n = 3 + Math.floor(rand() * 4);
      kit.put(f, kit.cyl12, x + 0.25, 0.85 + n * 0.025, 0, 0.24, n * 0.05, 0.24, plates[Math.floor(rand() * 3)]);
      x += 0.6;
    } else if (r < 0.5) {
      // lampe ancienne
      kit.put(f, kit.cyl, x + 0.2, 1.1, 0, 0.06, 0.5, 0.06, C.copper);
      kit.put(f, kit.cone8, x + 0.2, 1.45, 0, 0.26, 0.3, 0.26, rand() < 0.5 ? 0xe9b44c : 0x6aa36f);
      x += 0.5;
    } else if (r < 0.75) {
      // livres
      for (let k = 0; k < 4; k++) kit.put(f, kit.box, x + 0.1 + k * 0.12, 1.0, 0, 0.1, 0.3 + rand() * 0.12, 0.24, [C.red, C.blue, C.green, LILLE.gold][k]);
      x += 0.6;
    } else {
      // vase / cafetière émaillée
      kit.put(f, kit.cyl, x + 0.2, 1.05, 0, 0.14, 0.42, 0.14, [C.blue, C.red, 0xf0f0e6][Math.floor(rand() * 3)]);
      x += 0.45;
    }
  }
  if (maroilles) {
    // cagette de maroilles (pavés orange) au pied de l'étal
    kit.put(f, kit.box, -1, 0.15, 0.9, 1, 0.3, 0.6, C.wood);
    for (let k = 0; k < 3; k++) kit.put(f, kit.box, -1.3 + k * 0.3, 0.34, 0.9, 0.24, 0.1, 0.24, C.maroilles);
  } else if (rand() < 0.6) {
    // vieux vélo appuyé contre l'étal
    for (const dx of [-0.55, 0.55]) kit.put(f, kit.cyl12, 1.1 + dx, 0.36, 0.75, 0.34, 0.04, 0.34, C.tyre, 0, Math.PI / 2);
    kit.put(f, kit.box, 1.1, 0.55, 0.75, 1.1, 0.05, 0.05, C.red, 0, 0, 0.25);
    kit.put(f, kit.box, 1.45, 0.62, 0.75, 0.05, 0.6, 0.05, C.red);
    kit.put(f, kit.box, 1.5, 0.95, 0.75, 0.05, 0.05, 0.45, C.black);
  }
}

/** Géant de procession (effigie d'osier stylisée, sans visage). Hauteur ≈ 7 m. Façade vers +Z. */
function geant(kit: PropKit, f: THREE.Matrix4, robe: number, trim: number, hat: number): void {
  kit.put(f, kit.cone8, 0, 2.2, 0, 1.6, 4.4, 1.6, robe);
  kit.put(f, kit.cyl, 0, 0.25, 0, 1.62, 0.5, 1.62, trim);
  kit.put(f, kit.cyl, 0, 3.3, 0, 1.05, 0.25, 1.05, trim);
  kit.put(f, kit.box, 0, 4.6, 0, 1.3, 1.6, 0.9, robe);
  kit.put(f, kit.box, 0, 5.35, 0.02, 1.4, 0.18, 1, trim);
  for (const s of [-1, 1]) {
    kit.put(f, kit.box, s * 0.85, 4.4, 0.1, 0.34, 1.6, 0.34, robe, 0, 0, s * 0.25);
    kit.put(f, kit.ico, s * 1.08, 3.55, 0.2, 0.17, 0.17, 0.17, 0xe8c9a6);
  }
  kit.put(f, kit.ico, 0, 6.1, 0, 0.55, 0.62, 0.55, 0xe8c9a6);
  kit.put(f, kit.cyl, 0, 6.65, 0, 0.75, 0.08, 0.75, hat);
  kit.put(f, kit.cyl, 0, 6.95, 0, 0.42, 0.55, 0.42, hat);
  kit.put(f, kit.box, 0.3, 7.25, 0, 0.08, 0.5, 0.08, trim, 0, 0, -0.4);
}

export interface LilleDetailsOptions {
  /** Position monde de la Grand-Place (zone libre entre la ligne de départ et la Bourse). */
  grandPlaceY?: number;
}

/**
 * Ajoute les détails locaux de Lille dans `track.decor` (1 maillage fusionné).
 * Repères monde : voir lille.ts (Grand-Place libre pour x ∈ [-24, 80], z ∈ [-54, -18] ; bande nord x ∈ [26, 72] jusqu'à z = −64 — à l'ouest, l'aile sud de la Vieille Bourse).
 */
export function addLilleDetails(track: BuiltTrack, opts: LilleDetailsOptions = {}): THREE.Group {
  const kit = new PropKit();
  const rand = mulberry32(59000);
  const y = opts.grandPlaceY ?? 0.03;

  // Grand-Place, bande sud (vue depuis la ligne de départ, façades vers +Z)
  friterie(kit, kit.frame(-14, y, -22));
  moulesFrites(kit, kit.frame(6, y, -24));
  estaminet(kit, kit.frame(26, y, -26.5));

  // Grand-Place, bande nord (vue depuis la Vieille Bourse, façades vers −Z) : Braderie
  for (let i = 0; i < 6; i++) {
    braderieStall(kit, kit.frame(28.5 + i * 6.5, y, -60, Math.PI), rand, i === 2);
  }
  // guirlande de fanions au-dessus des étals (mâts + fanions rouge/jaune/blanc)
  {
    const f = kit.frame(44.75, y, -61.6, Math.PI);
    const x0 = -19.5;
    const x1 = 19.5;
    for (const x of [x0, (x0 + x1) / 2, x1]) kit.put(f, kit.box, x, 1.75, 0, 0.1, 3.5, 0.1, LILLE.iron);
    const cols = [C.red, C.yellow, C.white, C.blue];
    for (let k = 0; k < 26; k++) {
      const x = x0 + 0.75 + k * 1.5;
      const u = ((x - x0) % ((x1 - x0) / 2)) / ((x1 - x0) / 2);
      const sag = 0.45 * Math.sin(u * Math.PI);
      pennant(kit, f, x, 3.4 - sag, 0, 0.9, 0.7, cols[k % cols.length]);
    }
  }

  // Géants de procession à l'intérieur de la boucle de la Déesse (visibles dans le virage)
  geant(kit, kit.frame(68, y, -24, Math.PI * 0.85), 0xb3262f, LILLE.gold, C.black);
  geant(kit, kit.frame(74, y, -44, Math.PI * 0.5), 0x2b5aa8, C.white, 0x7a1f3a);

  // Boulevard Vauban : seconde baraque à frites, côté gauche, façade vers la route
  {
    const spline = track.spline;
    const L = track.length;
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    const s = 0.705 * L;
    spline.frameAt(s, p, t, r);
    const lat = -(track.wallHalfWidth + 4.6);
    const x = p.x + r.x * lat;
    const z = p.z + r.z * lat;
    // +Z local regarde la route (direction +right), +X local = sens inverse de la course
    const zAx = r.clone();
    const xAx = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), zAx);
    const f = new THREE.Matrix4().makeBasis(xAx, new THREE.Vector3(0, 1, 0), zAx).setPosition(x, spline.terrainHeight(x, z), z);
    kit.put(f, kit.box, 0, -0.25, 0.6, 8, 0.5, 5.6, LILLE.pave);
    friterie(kit, f);
    bistroTable(kit, f, -2, 2.4, C.white, 'plain');
  }

  const mesh = new THREE.Mesh(kit.build(), track.materials.structure);
  mesh.name = 'lille:details:props';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  kit.dispose();

  const group = new THREE.Group();
  group.name = LILLE_DETAILS_NAME;
  group.add(mesh);
  track.decor.add(group);
  return group;
}
