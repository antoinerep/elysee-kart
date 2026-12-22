/**
 * Paris — monuments en primitives composées (silhouettes, cf. docs/research-cities-2.md §2).
 * Repère local de chaque monument : y = 0 au sol, +z = façade / direction « vers la piste ».
 *
 * Monuments héros (Arc de Triomphe, Tour Eiffel) : géométrie propre + contour + LOD 2 niveaux.
 * Les autres sont fusionnés dans le lot de décor commun (1 draw call).
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';
import { PARIS, type ParisKit } from './kit';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------------------
// Arc de Triomphe (héros) — bloc massif clair à grande voûte, attique
// ---------------------------------------------------------------------------

/** Version détaillée. Arc ≈ 25 × 25 × 12 m (échelle ≈ 0,5), grande voûte selon z. */
export function buildArcHigh(kit: ParisKit): GeometryBatch {
  const b = new GeometryBatch();
  const I = new THREE.Matrix4();
  const stone = PARIS.stoneLight;
  const shade = PARIS.stoneShade;
  kit.put(b, I, kit.box, 0, 0.3, 0, 30, 0.6, 17, shade); // socle
  // Piles
  for (const sx of [-1, 1]) {
    kit.put(b, I, kit.box, sx * 8.5, 9, 0, 8, 17, 12, stone);
    // Petites arches latérales (fausses ouvertures sombres sur les faces ±x)
    kit.put(b, I, kit.box, sx * 12.55, 5, 0, 0.2, 8, 4.4, PARIS.iron);
    kit.put(b, I, kit.vault, sx * 12.55, 9, 0, 2.2, 0.2, 1, PARIS.iron, Math.PI / 2);
    // Groupes sculptés (reliefs) sur les faces avant/arrière
    for (const sz of [-1, 1]) {
      kit.put(b, I, kit.box, sx * 8.5, 5.5, sz * 6.15, 5, 6, 0.4, shade);
      kit.put(b, I, kit.box, sx * 8.5, 13, sz * 6.1, 6, 3, 0.3, shade);
    }
  }
  // Grande voûte : remplissage en tranches au-dessus d'un demi-cercle (R 4,5, naissance à 11 m)
  const N = 9;
  for (let i = 0; i < N; i++) {
    const x0 = -4.5 + (9 * i) / N;
    const xc = x0 + 4.5 / N;
    const yb = 11 + Math.sqrt(Math.max(0, 4.5 * 4.5 - xc * xc));
    kit.put(b, I, kit.box, xc, (yb + 17) / 2, 0, 9 / N + 0.01, 17 - yb, 12, stone);
  }
  // Intrados à caissons (bande sombre) + archivolte claire
  kit.put(b, I, kit.box, 0, 16.7, 0, 9, 0.2, 11.6, shade);
  // Entablement, frise, attique, corniche
  kit.put(b, I, kit.box, 0, 17.4, 0, 25.6, 0.8, 12.6, shade);
  kit.put(b, I, kit.box, 0, 18.8, 0, 25, 2, 12, stone);
  kit.put(b, I, kit.box, 0, 20, 0, 25.8, 0.4, 12.8, shade);
  kit.put(b, I, kit.box, 0, 22.4, 0, 25, 4.4, 12, stone);
  kit.put(b, I, kit.box, 0, 24.8, 0, 25.6, 0.5, 12.6, shade);
  // Boucliers de l'attique (rangée)
  for (const sz of [-1, 1]) {
    for (let k = 0; k < 10; k++) kit.put(b, I, kit.cyl, -10.8 + k * 2.4, 22.2, sz * 6.05, 0.7, 0.2, 0.7, shade, 0, Math.PI / 2);
  }
  // Grand drapeau tricolore pendu sous la voûte
  const flag = [PARIS.blue, PARIS.white, PARIS.red];
  for (let k = 0; k < 3; k++) kit.put(b, I, kit.box, -2.4 + k * 2.4, 11.5, 0, 2.4, 7, 0.08, flag[k]);
  // Dalle (tombe) : simple dalle sobre
  kit.put(b, I, kit.box, 0, 0.7, 0, 2.2, 0.2, 3.5, shade);
  return b;
}

/** Version lointaine (LOD 1). */
export function buildArcLow(kit: ParisKit): GeometryBatch {
  const b = new GeometryBatch();
  const I = new THREE.Matrix4();
  for (const sx of [-1, 1]) kit.put(b, I, kit.box, sx * 8.5, 9, 0, 8, 17, 12, PARIS.stoneLight);
  kit.put(b, I, kit.box, 0, 16, 0, 9, 2, 12, PARIS.stoneLight);
  kit.put(b, I, kit.box, 0, 21, 0, 25.4, 8, 12.4, PARIS.stoneShade);
  return b;
}

// ---------------------------------------------------------------------------
// Concorde : obélisque (granit rose, pyramidion doré) et fontaines
// ---------------------------------------------------------------------------

export function addObelisk(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4): void {
  kit.put(b, m, kit.box, 0, 0.5, 0, 7, 1, 7, PARIS.stoneShade);
  kit.put(b, m, kit.box, 0, 3, 0, 3.6, 4, 3.6, PARIS.stone);
  kit.put(b, m, kit.box, 0, 5.2, 0, 4, 0.5, 4, PARIS.stoneShade);
  const shaft = new THREE.CylinderGeometry(0.85, 1.35, 20, 4).rotateY(Math.PI / 4);
  kit.put(b, m, shaft, 0, 15.45, 0, 1, 1, 1, PARIS.pinkGranite);
  shaft.dispose();
  kit.put(b, m, kit.cone4, 0, 26.6, 0, 1.2, 1.9, 1.2, PARIS.gold, Math.PI / 4);
  // hiéroglyphes stylisés (bandes)
  for (let k = 0; k < 4; k++) kit.put(b, m, kit.box, 0, 9 + k * 4, 0, 2.3 - k * 0.12, 0.25, 2.3 - k * 0.12, PARIS.gold);
}

/** Fontaine : bassin + 2 vasques ; l'eau va dans le lot `water`. */
export function addFountain(kit: ParisKit, b: GeometryBatch, water: GeometryBatch, m: THREE.Matrix4): void {
  kit.put(b, m, kit.cyl12, 0, 0.5, 0, 8, 1, 8, PARIS.stoneShade);
  kit.put(water, m, kit.cyl12, 0, 0.75, 0, 7.4, 0.5, 7.4, PARIS.water);
  kit.put(b, m, kit.cyl, 0, 2.5, 0, 0.8, 4, 0.8, PARIS.bronzeGreen);
  kit.put(b, m, kit.cyl12, 0, 3.6, 0, 3.4, 0.5, 3.4, PARIS.bronzeGreen);
  kit.put(water, m, kit.cyl12, 0, 3.9, 0, 3.0, 0.2, 3.0, PARIS.water);
  kit.put(b, m, kit.cyl, 0, 5.2, 0, 0.5, 2.8, 0.5, PARIS.bronzeGreen);
  kit.put(b, m, kit.cyl12, 0, 6.6, 0, 1.8, 0.4, 1.8, PARIS.gold);
  kit.put(water, m, kit.cone8, 0, 7.6, 0, 0.6, 1.8, 0.6, PARIS.water);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    kit.put(b, m, kit.box, Math.cos(a) * 6, 1.6, Math.sin(a) * 6, 0.8, 1.4, 0.8, PARIS.bronzeGreen, -a);
  }
}

// Notre-Dame : monument héros à part entière, cf. notreDame.ts.

// ---------------------------------------------------------------------------
// Louvre : pyramide de verre (+ deux petites), ailes à toits mansardés, guichets
// ---------------------------------------------------------------------------

export function addPyramid(kit: ParisKit, b: GeometryBatch, water: GeometryBatch, m: THREE.Matrix4, w: number, h: number): void {
  kit.put(b, m, kit.box, 0, 0.1, 0, w + 1.6, 0.2, w + 1.6, PARIS.stoneShade);
  const base = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 0.2, 0));
  kit.pyramid(b, base, w, h, PARIS.glass);
  // arêtes et meneaux sombres
  const a = w / 2;
  const top = V(0, h + 0.2, 0);
  for (const [sx, sz] of [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ]) {
    kit.beam(b, m, V(sx * a, 0.2, sz * a), top, 0.18, PARIS.glassEdge);
  }
  for (let k = 1; k < 3; k++) {
    const f = k / 3;
    const y = 0.2 + h * f;
    const r = a * (1 - f);
    const c = [V(r, y, r), V(r, y, -r), V(-r, y, -r), V(-r, y, r)];
    for (let i = 0; i < 4; i++) kit.beam(b, m, c[i], c[(i + 1) % 4], 0.12, PARIS.glassEdge);
  }
  if (w > 10) {
    // bassins triangulaires autour
    for (const [sx, sz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      kit.put(b, m, kit.box, sx * (a + 6), 0.25, sz * (a + 6), sz ? 14 : 5, 0.5, sx ? 14 : 5, PARIS.stoneShade);
      kit.put(water, m, kit.box, sx * (a + 6), 0.45, sz * (a + 6), sz ? 13 : 4, 0.2, sx ? 13 : 4, PARIS.water);
    }
  }
}

/** La Madeleine : temple à colonnade et fronton, au fond de la rue Royale (façade +z). */
export function addMadeleine(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4): void {
  kit.put(b, m, kit.box, 0, 1.5, 0, 26, 3, 46, PARIS.stoneShade);
  kit.put(b, m, kit.box, 0, 9.5, -2, 18, 13, 38, 0xb9ad94);
  for (let k = 0; k < 8; k++) kit.put(b, m, kit.cyl, -10.5 + k * 3, 9, 20, 0.85, 12, 0.85, PARIS.stoneLight);
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) kit.put(b, m, kit.cyl, s * 10.5, 9, 14 - k * 6, 0.85, 12, 0.85, PARIS.stoneLight);
  kit.put(b, m, kit.box, 0, 16, 0, 24, 2, 43, PARIS.stoneLight);
  kit.gable(b, new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 17, 0)), 25, 5, 44, PARIS.stoneShade);
}

/** Habille une face d'un monument (repère local, de gauche à droite vue de l'extérieur) d'une façade peinte. */
export type FacePanel = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, bay: number) => void;

/** Arc surbaissé en pierre au-dessus d'une ouverture (−hs..hs), de la naissance y0 au sommet y1, plaqué en z. */
function archFront(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4, hs: number, y0: number, y1: number, z: number, color: number): void {
  const n = 10;
  for (let i = 0; i < n; i++) {
    const x = -hs + (2 * hs * (i + 0.5)) / n;
    const yb = y0 + (y1 - 0.35 - y0) * Math.sqrt(Math.max(0, 1 - (x / hs) ** 2));
    kit.put(b, m, kit.box, x, (yb + y1) / 2, z, (2 * hs) / n + 0.02, y1 - yb, 0.6, color);
  }
}

/**
 * Guichets du Louvre : bâtiment-pont au-dessus de la route (passage couvert). Repère : x = travers
 * de la piste (centre de la route en 0), z = le long de la piste, y = 0 au niveau de la route.
 */
export function addGuichets(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4, halfSpan: number, len: number, panel: FacePanel): void {
  for (const sx of [-1, 1]) {
    kit.put(b, m, kit.box, sx * (halfSpan + 4), 8, 0, 8, 20, len, PARIS.stone);
    // arcades sombres sur la face côté route
    for (let k = 0; k < 3; k++) {
      const z = -len / 2 + len * ((k + 0.5) / 3);
      kit.put(b, m, kit.box, sx * (halfSpan + 0.05), 2.5, z, 0.2, 5, 4, PARIS.iron);
      kit.put(b, m, kit.vault, sx * (halfSpan + 0.05), 5, z, 2, 2, 0.2, PARIS.iron, Math.PI / 2);
    }
  }
  // étage au-dessus de la route
  kit.put(b, m, kit.box, 0, 13.5, 0, 2 * halfSpan + 0.2, 9, len, PARIS.stone);
  kit.put(b, m, kit.box, 0, 9.2, 0, 2 * halfSpan + 0.4, 0.4, len + 0.4, PARIS.stoneShade);
  for (const sz of [-1, 1]) {
    // arc du guichet, puis façades peintes : piles et étage noble
    archFront(kit, b, m, halfSpan, 5.6, 9.2, sz * (len / 2 + 0.1), PARIS.stoneLight);
    const z = sz * (len / 2 + 0.12);
    const o = halfSpan + 8;
    panel(-o * sz, z, o * sz, z, 9.4, 18, 7.4);
    panel(-o * sz, z, (-halfSpan - 0.1) * sz, z, 0, 9.4, 8);
    panel((halfSpan + 0.1) * sz, z, o * sz, z, 0, 9.4, 8);
    // face latérale (x = ± o)
    const x = sz * (o + 0.1);
    panel(x, (sz * len) / 2, x, (-sz * len) / 2, 0, 9.2, 10);
    panel(x, (sz * len) / 2, x, (-sz * len) / 2, 9.4, 18, 7.5);
  }
  const roof = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 18, 0));
  kit.mansard(b, roof, 2 * halfSpan + 16, len, 5, 3, PARIS.zinc);
}

// ---------------------------------------------------------------------------
// Pont de pierre au-dessus des quais (tunnel court) — même repère que les guichets
// ---------------------------------------------------------------------------

export function addQuaiBridge(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4, halfSpan: number, len: number): void {
  kit.put(b, m, kit.box, 0, 8, 0, 2 * halfSpan + 30, 2.4, len, PARIS.stone);
  for (const sx of [-1, 1]) {
    kit.put(b, m, kit.box, sx * (halfSpan + 3), 3.5, 0, 6, 9, len, PARIS.stoneShade);
    // appliques lumineuses sous la voûte
    for (let k = -2; k <= 2; k++) kit.put(b, m, kit.box, sx * (halfSpan - 0.12), 4.6, k * 9, 0.2, 0.5, 1.6, 0xfff0bf);
    // parapets
    kit.put(b, m, kit.box, 0, 9.8, sx * (len / 2 - 0.4), 2 * halfSpan + 30, 1.2, 0.8, PARIS.stoneLight);
  }
  for (const sz of [-1, 1]) {
    archFront(kit, b, m, halfSpan, 3.6, 6.9, sz * (len / 2 + 0.1), PARIS.stoneLight);
    // clé sculptée et médaillons
    kit.put(b, m, kit.box, 0, 7.6, sz * (len / 2 + 0.2), 1.4, 2.2, 0.7, PARIS.stoneShade);
    for (const sx of [-1, 1]) kit.put(b, m, kit.cyl12, sx * (halfSpan - 2.2), 7.9, sz * (len / 2 + 0.15), 0.9, 0.3, 0.9, PARIS.bronzeGreen, 0, Math.PI / 2);
    // réverbères sur le pont
    for (const sx of [-1, 1]) {
      kit.put(b, m, kit.cyl, sx * (halfSpan - 2), 12.5, sz * (len / 2 - 0.4), 0.12, 4, 0.12, PARIS.iron);
      kit.put(b, m, kit.box, sx * (halfSpan - 2), 14.7, sz * (len / 2 - 0.4), 0.6, 0.8, 0.6, PARIS.gold);
    }
  }
}

// ---------------------------------------------------------------------------
// Sacré-Cœur : dômes blancs ovoïdes, campanile (décor neutre)
// ---------------------------------------------------------------------------

export function addSacreCoeur(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4): void {
  const W = PARIS.sacreCoeur;
  const SH = 0xe3ded0;
  kit.put(b, m, kit.box, 0, 7, -4, 26, 14, 30, W);
  // porche à trois arches
  kit.put(b, m, kit.box, 0, 6, 12.5, 18, 12, 4, W);
  for (const px of [-5.5, 0, 5.5]) {
    kit.put(b, m, kit.box, px, 3, 14.55, 3, 6, 0.2, 0x8d8a83);
    kit.put(b, m, kit.vault, px, 6, 14.55, 1.5, 1.6, 0.2, 0x8d8a83);
  }
  for (const sx of [-1, 1]) {
    const ped = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(sx * 4.5, 12, 12.5));
    kit.gable(b, ped, 8, 2.5, 4.2, SH);
  }
  // dôme central : tambour, dôme ovoïde, lanterne
  kit.put(b, m, kit.cyl12, 0, 17, -4, 7, 6, 7, W);
  kit.put(b, m, kit.cyl12, 0, 20.3, -4, 7.6, 0.6, 7.6, SH);
  kit.put(b, m, kit.dome, 0, 20.5, -4, 7, 10, 7, W);
  kit.put(b, m, kit.cyl, 0, 31.5, -4, 1.4, 2.4, 1.4, W);
  kit.put(b, m, kit.dome, 0, 32.7, -4, 1.4, 2.2, 1.4, W);
  kit.put(b, m, kit.cone8, 0, 35.8, -4, 0.35, 2, 0.35, SH);
  // quatre petits dômes
  for (const [sx, sz] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ]) {
    kit.put(b, m, kit.cyl, sx * 10, 16, -4 + sz * 10, 2.6, 4, 2.6, W);
    kit.put(b, m, kit.dome, sx * 10, 18, -4 + sz * 10, 2.6, 4.2, 2.6, W);
    kit.put(b, m, kit.cone8, sx * 10, 23, -4 + sz * 10, 0.25, 1.6, 0.25, SH);
  }
  // campanile carré à l'arrière
  kit.put(b, m, kit.box, 0, 17, -22, 6, 34, 6, W);
  kit.put(b, m, kit.cyl, 0, 35.5, -22, 2.8, 3, 2.8, W);
  kit.put(b, m, kit.dome, 0, 37, -22, 2.8, 4, 2.8, W);
  kit.put(b, m, kit.cone8, 0, 41.8, -22, 0.3, 2, 0.3, SH);
}

// ---------------------------------------------------------------------------
// Palais de l'Élysée (clin d'œil) : grille dorée, cour pavée, perron + tapis rouge, garde-corps
// ---------------------------------------------------------------------------

/** Repère : façade sur rue en z = 0 (regarde +z, vers la piste), palais en −z. */
export function addElysee(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4, panel: FacePanel): void {
  const S = PARIS.stone;
  const SLATE = 0x4d5560;
  // mur de rue + portail monumental
  for (const sx of [-1, 1]) {
    // mur bahut et grille : la cour se voit depuis la rue
    kit.put(b, m, kit.box, sx * 19.5, 0.6, -0.5, 25.5, 1.2, 0.8, S);
    kit.put(b, m, kit.box, sx * 19.5, 1.25, -0.5, 25.7, 0.15, 1, PARIS.stoneShade);
    for (const y of [1.7, 3.7]) kit.put(b, m, kit.box, sx * 19.5, y, -0.5, 25.5, 0.09, 0.09, PARIS.iron);
    for (let k = 0; k < 22; k++) kit.put(b, m, kit.cone4, sx * (7.6 + k * 1.15), 2.7, -0.5, 0.09, 3, 0.09, k % 4 ? PARIS.iron : PARIS.gold);
    for (const k of [0, 1, 2]) kit.put(b, m, kit.box, sx * (15 + k * 8.4), 2.4, -0.5, 0.9, 4.8, 1, S);
    kit.put(b, m, kit.box, sx * 5.8, 5, -0.5, 1.6, 10, 1.8, S); // piliers du portail
    kit.put(b, m, kit.box, sx * 5.8, 10.4, -0.5, 2, 0.8, 2.2, PARIS.stoneShade);
  }
  kit.put(b, m, kit.vault, 0, 9.5, -0.5, 5, 2.2, 1.8, S);
  kit.put(b, m, kit.box, 0, 12, -0.5, 13.5, 1.2, 2, S);
  // grille dorée
  for (let k = -9; k <= 9; k++) kit.put(b, m, kit.box, k * 0.52, 4.3, 0.2, 0.1, 8.6, 0.1, PARIS.gold);
  kit.put(b, m, kit.box, 0, 1, 0.2, 10, 0.18, 0.14, PARIS.gold);
  kit.put(b, m, kit.box, 0, 7.6, 0.2, 10, 0.18, 0.14, PARIS.gold);
  kit.put(b, m, kit.cyl12, 0, 6, 0.3, 0.9, 0.12, 0.9, PARIS.gold, 0, Math.PI / 2); // médaillon
  // cour d'honneur pavée
  kit.put(b, m, kit.box, 0, 0.05, -20, 40, 0.1, 38, PARIS.pave);
  kit.put(b, m, kit.box, 0, 0.12, -20, 3.2, 0.06, 36, PARIS.red); // tapis rouge
  // palais : corps principal + ailes en retour
  kit.put(b, m, kit.box, 0, 7, -44, 52, 14, 14, S);
  const roof = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 14, -44));
  kit.mansard(b, roof, 52, 14, 3.5, 2.5, SLATE);
  for (const sx of [-1, 1]) {
    kit.put(b, m, kit.box, sx * 23, 6, -22, 8, 12, 32, S);
    const wr = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(sx * 23, 12, -22));
    kit.mansard(b, wr, 8, 32, 3, 2, SLATE);
  }
  // avant-corps central à colonnes + fronton
  kit.put(b, m, kit.box, 0, 7.5, -36.5, 16, 15, 2, PARIS.stoneLight);
  for (let k = -2; k <= 2; k++) kit.put(b, m, kit.cyl, k * 3.2, 6, -35.2, 0.45, 9, 0.45, PARIS.stoneLight);
  const ped = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 15, -36.5));
  kit.gable(b, ped, 16.5, 3, 2.4, PARIS.stoneShade);
  // façades peintes : corps principal, ailes
  panel(-26, -36.9, 26, -36.9, 0, 14, 10.4);
  panel(26.1, -37, 26.1, -51, 0, 14, 12);
  panel(-26.1, -51, -26.1, -37, 0, 14, 12);
  for (const s of [-1, 1]) {
    panel(s * 18.9, s > 0 ? -38 : -6, s * 18.9, s > 0 ? -6 : -38, 0, 12, 10.6);
    panel(s * 27.1, s > 0 ? -6 : -38, s * 27.1, s > 0 ? -38 : -6, 0, 12, 10.6);
    panel(s * 23 - 4, -5.9, s * 23 + 4, -5.9, 0, 12, 8);
  }
  // perron + garde-corps (balustrade)
  kit.put(b, m, kit.box, 0, 0.5, -34, 14, 1, 3, PARIS.stoneShade);
  kit.put(b, m, kit.box, 0, 0.9, -34.2, 3.2, 0.06, 2.6, PARIS.red);
  for (const sx of [-1, 1]) {
    kit.put(b, m, kit.box, sx * 7, 1.6, -34, 0.3, 1.2, 3, PARIS.stoneLight);
    for (let k = 0; k < 8; k++) kit.put(b, m, kit.box, sx * (9 + k * 1.6), 0.6, -36.5, 0.25, 1.2, 0.25, PARIS.stoneLight);
    kit.put(b, m, kit.box, sx * 14.6, 1.25, -36.5, 12, 0.2, 0.4, PARIS.stoneLight);
  }
  // mât (le drapeau animé est un mesh séparé)
  kit.put(b, m, kit.cyl, 0, 20.5, -44, 0.12, 6, 0.12, 0xdddddd);
}

/** Panneau d'agence immobilière (poteaux + cadre) ; le visuel texte est posé à part. */
export function addAgencyPanelFrame(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4): void {
  kit.put(b, m, kit.box, -1.6, 1.6, 0, 0.15, 3.2, 0.15, PARIS.iron);
  kit.put(b, m, kit.box, 1.6, 1.6, 0, 0.15, 3.2, 0.15, PARIS.iron);
  kit.put(b, m, kit.box, 0, 3.2, -0.06, 4.2, 2.2, 0.08, 0xffffff);
}

// ---------------------------------------------------------------------------
// Péniches, bouquinistes (géométrie d'une boîte), statues du pont d'Iéna
// ---------------------------------------------------------------------------

/** Péniche le long de x (longueur `len`). */
export function addPeniche(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4, len: number, hull: number): void {
  kit.put(b, m, kit.box, 0, 0.6, 0, len, 1.6, 5, hull);
  kit.put(b, m, kit.box, 0, 1.45, 0, len + 0.2, 0.15, 5.2, 0x222222);
  kit.put(b, m, kit.box, -len / 2 + 4, 2.6, 0, 5, 2.2, 3.8, PARIS.white);
  kit.put(b, m, kit.box, -len / 2 + 4, 2.9, 0, 5.1, 0.6, 3.9, PARIS.window);
  kit.put(b, m, kit.box, len / 2 - 3, 1.7, 0, 2, 0.6, 3, PARIS.trunk);
  for (let k = 0; k < 4; k++) kit.put(b, m, kit.box, -len / 2 + 9 + k * 3, 1.9, 0, 1.6, 0.8, 1.6, 0x3c7a3a); // jardinières
}

/** Géométrie unitaire d'une boîte de bouquiniste (couvercle ouvert), base à y = 0, face vers +z. */
export function bouquinisteGeometry(kit: ParisKit): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const I = new THREE.Matrix4();
  kit.put(b, I, kit.box, 0, 0.45, 0, 2, 0.7, 0.9, PARIS.bouquiniste);
  kit.put(b, I, kit.box, 0, 0.83, 0.05, 1.8, 0.06, 0.7, 0xe8dcc0); // livres
  kit.put(b, I, kit.box, 0, 1.25, -0.45, 2, 0.9, 0.06, PARIS.bouquiniste, 0, -0.25); // couvercle
  kit.put(b, I, kit.box, 0, 1.25, -0.42, 1.5, 0.5, 0.04, 0xd9c79a, 0, -0.25); // affiches
  return b.build();
}

export function addIenaStatue(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4): void {
  kit.put(b, m, kit.box, 0, 2, 0, 3, 4, 3, PARIS.stone);
  kit.put(b, m, kit.box, 0, 4.2, 0, 3.4, 0.4, 3.4, PARIS.stoneShade);
  kit.put(b, m, kit.box, 0, 5.4, 0, 1.4, 2, 2.4, PARIS.stoneShade); // cavalier stylisé
  kit.put(b, m, kit.box, 0, 7, 0.4, 0.8, 1.4, 0.8, PARIS.stoneShade);
}
