/**
 * Lille — monuments en primitives composées (tout est fusionné dans le PropKit du circuit).
 * Lecture par silhouette (docs/RESEARCH.md §3.4) :
 *  - Colonne de la Déesse : fût fin sur bassin rond, statue dorée au bras levé ;
 *  - Vieille Bourse : carré de brique rouge à bandeaux de pierre, lucarnes ornées dorées,
 *    cour à arcades traversée par la piste (deux passages couverts), petit beffroi ;
 *  - Beffroi de l'Hôtel de Ville : très haute tour brique/pierre (~73 m), horloges, lanterne
 *    octogonale, couronne dorée, flèche d'ardoise ;
 *  - Opéra (portique à colonnes + fronton) et Chambre de commerce (brique + beffroi à bulbe) ;
 *  - Porte de Paris : arc de triomphe pierre blanche / brique au centre du rond-point ;
 *  - Citadelle Vauban : étoile pentagonale à bastions, remparts de brique, douves vertes.
 * Convention : chaque fonction reçoit un repère monde (Matrix4) posé au sol.
 */
import * as THREE from 'three';
import { LILLE, type PropKit } from './kit';
import { FacadeWriter, facadeOutline } from './facade';
import { lysOutline } from './centre';

/** Colonne de la Déesse + fontaine (≈ 28 m). */
export function addDeesse(kit: PropKit, f: THREE.Matrix4): void {
  kit.put(f, kit.cyl12, 0, 0.1, 0, 7.6, 0.6, 7.6, LILLE.paveDark);
  kit.put(f, kit.cyl12, 0, 0.45, 0, 6.6, 0.9, 6.6, LILLE.stone);
  kit.put(f, kit.cyl12, 0, 0.92, 0, 5.9, 0.06, 5.9, LILLE.water);
  kit.put(f, kit.box, 0, 2.6, 0, 3.2, 3.6, 3.2, LILLE.stoneWarm);
  kit.put(f, kit.box, 0, 4.6, 0, 3.8, 0.4, 3.8, LILLE.stone);
  kit.put(f, kit.cyl, 0, 13, 0, 0.85, 16.4, 0.85, LILLE.stone);
  for (const y of [8, 16]) kit.put(f, kit.cyl, 0, y, 0, 0.98, 0.35, 0.98, LILLE.stoneWarm);
  kit.put(f, kit.box, 0, 21.5, 0, 2.2, 0.8, 2.2, LILLE.stone);
  kit.put(f, kit.cyl, 0, 22.2, 0, 0.9, 0.6, 0.9, LILLE.gold);
  // Statue dorée : robe, buste, tête couronnée, bras droit levé tenant le boutefeu.
  kit.put(f, kit.cone8, 0, 23.8, 0, 0.95, 2.6, 0.95, LILLE.gold);
  kit.put(f, kit.cyl, 0, 25.4, 0, 0.42, 1.1, 0.42, LILLE.gold);
  kit.put(f, kit.ico, 0, 26.25, 0, 0.4, 0.4, 0.4, LILLE.gold);
  kit.put(f, kit.cyl, 0, 26.7, 0, 0.34, 0.28, 0.34, LILLE.gold);
  kit.put(f, kit.box, 0.62, 26.4, 0, 0.22, 1.5, 0.22, LILLE.gold, 0, 0, -0.35);
  kit.put(f, kit.box, 0.95, 27.5, 0, 0.1, 1.3, 0.1, LILLE.gold, 0, 0, -0.2);
  kit.put(f, kit.box, -0.52, 25.1, 0.1, 0.2, 1.2, 0.2, LILLE.gold, 0, 0, 0.25);
  // Quatre jets de fontaine (blocs d'eau stylisés).
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + Math.PI / 4;
    kit.put(f, kit.cone4, Math.cos(a) * 3.2, 1.5, Math.sin(a) * 3.2, 0.5, 1.2, 0.5, 0xbfe0f0);
  }
}

/**
 * Façade alignée sur un axe : pilastres de pierre, fenêtres sur 2 niveaux, bandeaux.
 * `axis` 'x' : façade le long de X à z = c (normale ±Z selon `n`) ; 'z' : le long de Z à x = c.
 * `open(u)` : vrai si le rez-de-chaussée est ouvert (passage de la piste) à l'abscisse u.
 */
function facade(
  kit: PropKit,
  f: THREE.Matrix4,
  axis: 'x' | 'z',
  c: number,
  n: number,
  u0: number,
  u1: number,
  h1: number,
  h2: number,
  open: (u: number) => boolean = () => false,
): void {
  const at = (u: number, y: number, off: number, su: number, sy: number, sn: number, color: number): void => {
    if (axis === 'x') kit.put(f, kit.box, u, y, c + n * off, su, sy, sn, color);
    else kit.put(f, kit.box, c + n * off, y, u, sn, sy, su, color);
  };
  const len = u1 - u0;
  const mid = (u0 + u1) / 2;
  // bandeaux de pierre
  at(mid, h1, 0.15, len + 0.4, 0.5, 0.5, LILLE.stone);
  at(mid, h2 - 0.3, 0.2, len + 0.6, 0.7, 0.6, LILLE.stone);
  at(mid, h2 + 0.15, 0.25, len + 0.8, 0.3, 0.7, LILLE.gold);
  const step = 3;
  const count = Math.floor(len / step);
  const start = mid - ((count - 1) * step) / 2;
  for (let k = 0; k < count; k++) {
    const u = start + k * step;
    // pilastre entre les baies
    at(u - step / 2, h2 / 2, 0.12, 0.55, h2, 0.35, LILLE.stoneWarm);
    if (!open(u)) at(u, h1 * 0.48, 0.06, 1.5, h1 * 0.55, 0.2, LILLE.window);
    at(u, (h1 + h2) / 2, 0.06, 1.4, (h2 - h1) * 0.55, 0.2, LILLE.window);
    // linteau orné (pierre) au-dessus des fenêtres de l'étage
    at(u, (h1 + h2) / 2 + (h2 - h1) * 0.33, 0.14, 1.8, 0.35, 0.3, LILLE.stone);
  }
}

/** Lucarne flamande ornée : pignon baroque à volutes en pierre, incrustation de brique, fleuron doré. Face +Z de `f`. */
function ornateDormer(kit: PropKit, f: THREE.Matrix4, x: number, y: number, z: number, rotY: number): void {
  const fw = new FacadeWriter(kit.batch).set(kit.child(f, x, y, z, rotY));
  const outer = facadeOutline('volute', 2.5, -0.2, 2.1, 1.9, 3);
  fw.poly(outer, 0.3, LILLE.stone);
  fw.sides(outer, -0.9, 0.3, LILLE.stone, (i) => i === 0);
  fw.poly(facadeOutline('volute', 1.9, 0.3, 2.1, 1.5, 3), 0.32, LILLE.brick);
  fw.rect(-0.45, 0.45, 0.45, 2.0, 0.34, LILLE.window);
  fw.rect(-0.62, 0.62, 2.0, 2.18, 0.35, LILLE.stone);
  fw.poly([[0, 3.9], [0.22, 4.3], [0, 4.85], [-0.22, 4.3]], 0.33, LILLE.gold);
}

/**
 * Vieille Bourse, centrée sur la piste (piste le long de X local). Cour intérieure ±15 m en Z,
 * ailes de 9 m ; les ailes Est/Ouest enjambent la piste (passages couverts de 8 m, hauteur 6,6 m).
 */
export const BOURSE_HALF_X = 22;
export const BOURSE_HALF_Z = 24;
export const BOURSE_CLEARANCE = 6.6;
export function addVieilleBourse(kit: PropKit, f: THREE.Matrix4): void {
  const HX = BOURSE_HALF_X;
  const HZ = BOURSE_HALF_Z;
  const IN = 15; // face intérieure de la cour
  const H1 = BOURSE_CLEARANCE;
  const H2 = 13;
  // Ailes Nord / Sud : rez-de-chaussée en retrait (galerie), étage plein.
  for (const sz of [-1, 1]) {
    kit.span(f, -HX, HX, -0.6, H1, sz * HZ, sz * (IN + 2), LILLE.brick);
    kit.span(f, -HX, HX, H1, H2, sz * HZ, sz * IN, LILLE.brick);
    // galerie à arcades sur la cour : colonnes + arcs en plein cintre
    for (let x = -19.5; x <= 19.5; x += 3) {
      kit.put(f, kit.cyl, x, H1 / 2, sz * (IN + 0.55), 0.32, H1, 0.32, LILLE.stone);
    }
    for (let x = -18; x <= 18; x += 3) {
      kit.put(f, kit.vault, x, H1 - 1.6, sz * (IN + 0.2), 1.35, 1.4, 0.4, LILLE.stoneWarm);
    }
    facade(kit, f, 'x', sz * HZ, sz, -HX, HX, H1, H2);
    facade(kit, f, 'x', sz * IN, -sz, -HX + 8, HX - 8, H1, H2, () => true);
    // toit d'ardoise (faîtage selon X) + lucarnes ornées
    kit.gable(f, 0, H2, sz * (HZ + IN) / 2, HZ - IN + 0.8, 4.6, 2 * HX + 0.8, LILLE.slate, Math.PI / 2);
    for (let x = -18; x <= 18; x += 4) ornateDormer(kit, f, x, H2, sz * (HZ - 1.2), sz > 0 ? 0 : Math.PI);
  }
  // Ailes Est / Ouest : piles + pont habité au-dessus de la piste.
  for (const sx of [-1, 1]) {
    const x0 = sx * (HX - 8);
    const x1 = sx * HX;
    for (const sz of [-1, 1]) kit.span(f, x0, x1, -0.6, H1, sz * HZ, sz * (IN - 1), LILLE.brick);
    kit.span(f, x0, x1, H1, H2, -HZ, HZ, LILLE.brick);
    // arc surbaissé sous le passage (intrados en pierre) et clé dorée
    for (const xx of [x0, x1]) {
      kit.span(f, xx - 0.3, xx + 0.3, H1 - 0.7, H1, -IN + 1, IN - 1, LILLE.stone);
      kit.put(f, kit.box, xx, H1 + 0.4, 0, 0.7, 1.2, 1.4, LILLE.gold);
    }
    facade(kit, f, 'z', x1, sx, -HZ, HZ, H1, H2, (u) => Math.abs(u) < IN);
    facade(kit, f, 'z', x0, -sx, -IN + 1, IN - 1, H1, H2, () => true);
    kit.gable(f, (x0 + x1) / 2, H2, 0, 8.8, 4.6, 2 * HZ + 0.8, LILLE.slate);
    for (let z = -20; z <= 20; z += 4) ornateDormer(kit, f, x1 - sx * 1.2, H2, z, sx > 0 ? Math.PI / 2 : -Math.PI / 2);
  }
  // Petit beffroi sur l'aile nord (horloge, lanterne, dôme d'ardoise, boule dorée).
  const b = kit.child(f, 0, H2, -(HZ + IN) / 2);
  kit.put(b, kit.box, 0, 3.6, 0, 3.6, 7.2, 3.6, LILLE.stoneWarm);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    kit.put(b, kit.circle, Math.sin(a) * 1.82, 5.4, Math.cos(a) * 1.82, 1.0, 1.0, 1, LILLE.stone, a);
    kit.put(b, kit.circle, Math.sin(a) * 1.84, 5.4, Math.cos(a) * 1.84, 0.2, 0.2, 1, LILLE.iron, a);
  }
  kit.put(b, kit.cyl, 0, 8.7, 0, 1.4, 3, 1.4, LILLE.brick);
  kit.put(b, kit.cone8, 0, 11.6, 0, 1.7, 2.8, 1.7, LILLE.slate);
  kit.put(b, kit.ico, 0, 13.3, 0, 0.45, 0.45, 0.45, LILLE.gold);
}

/**
 * Hôtel de Ville + Beffroi Art déco (≈ 104 m, repère visible de tout le circuit). Tour à l'origine de
 * `f`, corps du bâtiment le long de −X local (x ∈ [−32, −5]).
 * Silhouette : fût carré de brique à nervures verticales, haut fût en tronc de pyramide de brique,
 * horloges, lanterne octogonale de pierre claire, couronne dorée et flèche élancée.
 */
export function addBeffroi(kit: PropKit, f: THREE.Matrix4): void {
  const fw = new FacadeWriter(kit.batch);
  const brickHdv = 0xb24a32;
  // --- Corps de l'hôtel de ville : brique, hautes baies verticales, rangée de pignons à redents
  kit.span(f, -32, -5, -1, 17, -8, 8, brickHdv);
  kit.gable(f, -18.5, 17, 0, 16.6, 4.4, 27.4, LILLE.slate, Math.PI / 2);
  kit.span(f, -32.3, -4.8, -1, 3.2, -8.3, 8.3, LILLE.stoneWarm);
  for (const sz of [-1, 1]) {
    for (let x = -30; x <= -7; x += 2.3) kit.put(f, kit.box, x, 9.5, sz * 8.03, 0.9, 11, 0.1, LILLE.window);
    for (let k = 0; k < 5; k++) {
      const gx = -29 + k * 5.4;
      fw.set(kit.child(f, gx, 0, sz * 8, sz > 0 ? 0 : Math.PI));
      const o = facadeOutline('stepped', 4.8, 16, 17, 5.2, 3);
      fw.poly(o, 0.05, brickHdv);
      fw.sides(o, -0.6, 0.05, brickHdv, (i) => i === 0);
      fw.rect(-0.5, 0.5, 18.2, 20.4, 0.07, LILLE.window);
    }
  }
  // --- Fût (0 → 60 m) : brique, socle de pierre, nervures d'angle, longues baies verticales
  kit.span(f, -5.5, 5.5, -1, 5, -5.5, 5.5, LILLE.stoneWarm);
  kit.span(f, -5, 5, 5, 60, -5, 5, brickHdv);
  for (const cx of [-1, 1]) {
    for (const cz of [-1, 1]) kit.span(f, cx * 4.2, cx * 5.4, 5, 62, cz * 4.2, cz * 5.4, LILLE.brickDark);
  }
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const s = Math.sin(a);
    const c = Math.cos(a);
    for (const u of [-1.7, 0, 1.7]) {
      kit.put(f, kit.box, s * 5.02 + c * u, 33, c * 5.02 - s * u, 0.7, 50, 0.2, u === 0 ? LILLE.window : LILLE.brickDark, a);
    }
  }
  for (const y of [5, 32, 60]) kit.span(f, -5.6, 5.6, y - 0.4, y + 0.4, -5.6, 5.6, LILLE.stone);
  // --- Haut du fût en tronc de pyramide (60 → 80 m), contreforts d'angle, horloges
  const frustum = new THREE.CylinderGeometry(3.2 * Math.SQRT2, 5 * Math.SQRT2, 20, 4, 1).rotateY(Math.PI / 4);
  kit.batch.add(frustum, new THREE.Matrix4().multiplyMatrices(f, new THREE.Matrix4().makeTranslation(0, 70, 0)), brickHdv);
  frustum.dispose();
  for (const cx of [-1, 1]) {
    for (const cz of [-1, 1]) {
      kit.put(f, kit.box, cx * 4.4, 64, cz * 4.4, 1.4, 8, 1.4, LILLE.brickDark);
      kit.put(f, kit.cone4, cx * 4.4, 69.5, cz * 4.4, 1.05, 3, 1.05, LILLE.stone, Math.PI / 4);
    }
  }
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const s = Math.sin(a);
    const c = Math.cos(a);
    const r = 4.62;
    kit.put(f, kit.circle, s * r, 65.5, c * r, 2.1, 2.1, 1, LILLE.gold, a, -0.088);
    kit.put(f, kit.circle, s * (r + 0.03), 65.5, c * (r + 0.03), 1.75, 1.75, 1, LILLE.stone, a, -0.088);
    kit.put(f, kit.box, s * (r + 0.1), 66.0, c * (r + 0.1), 0.18, 1.1, 0.05, LILLE.iron, a, -0.088);
    kit.put(f, kit.box, s * (r + 0.1) + c * 0.35, 65.5, c * (r + 0.1) - s * 0.35, 0.8, 0.16, 0.05, LILLE.iron, a, -0.088);
    // baies hautes du tronc de pyramide
    kit.put(f, kit.box, s * 3.9, 75, c * 3.9, 0.9, 6, 0.3, LILLE.window, a, -0.088);
  }
  kit.span(f, -3.8, 3.8, 79.6, 80.6, -3.8, 3.8, LILLE.stone);
  // --- Lanterne octogonale de pierre claire (80 → 90 m) et couronne dorée
  kit.put(f, kit.cyl, 0, 85, 0, 3, 9, 3, LILLE.stone);
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 + Math.PI / 8;
    kit.put(f, kit.box, Math.sin(a) * 2.82, 85, Math.cos(a) * 2.82, 1, 5.5, 0.4, LILLE.window, a);
  }
  kit.put(f, kit.cyl, 0, 89.8, 0, 3.4, 0.8, 3.4, LILLE.gold);
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    kit.put(f, kit.cone4, Math.sin(a) * 3.1, 91.2, Math.cos(a) * 3.1, 0.38, 2.2, 0.38, LILLE.gold);
  }
  // --- Flèche élancée et girouette
  kit.put(f, kit.cone8, 0, 96.5, 0, 2.2, 13, 2.2, LILLE.stoneWarm);
  kit.put(f, kit.cyl, 0, 103.3, 0, 0.08, 2.4, 0.08, LILLE.gold);
  kit.put(f, kit.ico, 0, 103.2, 0, 0.5, 0.5, 0.5, LILLE.gold);
  kit.put(f, kit.box, 0.4, 104.3, 0, 0.9, 0.5, 0.06, LILLE.gold);
}

/** Opéra : façade néoclassique (+Z local), portique à 6 colonnes, fronton, groupe sculpté doré. */
export function addOpera(kit: PropKit, f: THREE.Matrix4): void {
  kit.span(f, -14, 14, -1, 18, -12, 10, LILLE.stone);
  kit.span(f, -13, 13, 18, 22, -11, 9, LILLE.slate);
  kit.span(f, -13.6, 13.6, 17.6, 18.4, -11.6, 10.6, LILLE.stoneWarm);
  kit.span(f, -12, 12, -1, 1.2, 10, 15, LILLE.stoneWarm);
  for (let x = -10; x <= 10; x += 4) kit.put(f, kit.cyl, x, 6.9, 13, 0.62, 11.4, 0.62, LILLE.stone);
  kit.span(f, -12, 12, 12.6, 14.4, 10.6, 14, LILLE.stone);
  kit.gable(f, 0, 14.4, 12.3, 24.4, 4.6, 3.4, LILLE.stone);
  kit.put(f, kit.ico, 0, 15.6, 14.1, 1.5, 1.0, 0.4, LILLE.gold);
  for (const x of [-12, 12]) kit.put(f, kit.ico, x, 19.4, 11.5, 0.9, 1.4, 0.9, LILLE.gold);
  kit.put(f, kit.box, 0, 22.8, 9, 7, 2, 1, LILLE.stoneWarm);
  kit.put(f, kit.ico, 0, 24.6, 9, 1.6, 1.4, 0.8, LILLE.gold);
  for (const x of [-13.9, 13.9]) {
    for (let z = -9; z <= 7; z += 4) {
      kit.put(f, kit.box, x, 7, z, 0.12, 4.2, 1.6, LILLE.window);
      kit.put(f, kit.vault, x, 9.1, z, 0.8, 0.8, 0.13, LILLE.window, Math.PI / 2);
    }
  }
}

/** Chambre de commerce : brique + pierre, beffroi à horloge et bulbe d'ardoise (~48 m). Façade +Z. */
export function addCci(kit: PropKit, f: THREE.Matrix4): void {
  kit.span(f, -12, 12, -1, 15, -10, 8, LILLE.brick);
  for (const cx of [-1, 1]) kit.span(f, cx * 11.2, cx * 12.3, -1, 16, -10.3, 8.3, LILLE.stone);
  kit.span(f, -12.3, 12.3, 7, 7.6, -10.3, 8.3, LILLE.stone);
  kit.gable(f, 0, 15, -1, 18.6, 6, 24.6, LILLE.slate, Math.PI / 2);
  for (let x = -9; x <= 9; x += 3) {
    kit.put(f, kit.box, x, 3.8, 8.05, 1.2, 3.2, 0.12, LILLE.window);
    kit.put(f, kit.box, x, 11, 8.05, 1.2, 3.2, 0.12, LILLE.window);
  }
  for (let x = -8; x <= 8; x += 4) ornateDormer(kit, f, x, 15, 7.2, 0);
  const t = kit.child(f, 7, 0, -4);
  kit.span(t, -3, 3, -1, 34, -3, 3, LILLE.brick);
  for (const y of [12, 24, 34]) kit.span(t, -3.3, 3.3, y - 0.35, y + 0.35, -3.3, 3.3, LILLE.stone);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    kit.put(t, kit.circle, Math.sin(a) * 3.02, 30, Math.cos(a) * 3.02, 1.7, 1.7, 1, LILLE.gold, a);
    kit.put(t, kit.circle, Math.sin(a) * 3.05, 30, Math.cos(a) * 3.05, 1.4, 1.4, 1, LILLE.stone, a);
  }
  kit.put(t, kit.cyl, 0, 37, 0, 2.2, 5.4, 2.2, LILLE.stone);
  kit.put(t, kit.ico, 0, 41, 0, 2.5, 2.8, 2.5, LILLE.slate);
  kit.put(t, kit.cone8, 0, 45.2, 0, 0.8, 4, 0.8, LILLE.slate);
  kit.put(t, kit.ico, 0, 47.4, 0, 0.4, 0.4, 0.4, LILLE.gold);
}

/** Porte de Paris : arc de triomphe (passage selon Z local) sur l'îlot du rond-point. */
export function addPorteDeParis(kit: PropKit, f: THREE.Matrix4, islandRadius: number): void {
  kit.put(f, kit.cyl12, 0, -0.05, 0, islandRadius, 0.5, islandRadius, LILLE.park);
  kit.put(f, kit.cyl12, 0, 0.0, 0, islandRadius - 2.5, 0.52, islandRadius - 2.5, 0x7fae5a);
  kit.span(f, -10.5, 10.5, -0.5, 0.8, -5, 5, LILLE.stoneWarm);
  for (const sx of [-1, 1]) {
    kit.span(f, sx * 3, sx * 9, 0.8, 13, -3.5, 3.5, LILLE.stone);
    for (const sz of [-1, 1]) {
      kit.span(f, sx * 4.6, sx * 7.4, 2.2, 11, sz * 3.5, sz * 3.68, LILLE.brick);
      for (const cx of [3.8, 8.2]) kit.put(f, kit.cyl, sx * cx, 6.9, sz * 3.9, 0.42, 12.2, 0.42, LILLE.stone);
      kit.put(f, kit.ico, sx * 6, 7, sz * 3.8, 0.9, 1.3, 0.35, LILLE.gold);
    }
  }
  // Voûte : bloc plein au-dessus de 8 m, demi-disque sombre peint sur chaque face (lecture d'arc).
  kit.span(f, -3, 3, 8, 13, -3.5, 3.5, LILLE.stone);
  for (const sz of [-1, 1]) {
    kit.put(f, kit.vault, 0, 8, sz * 3.52, 3, 2.6, 0.06, LILLE.window);
    kit.put(f, kit.vault, 0, 8, sz * 3.5, 3.5, 3.1, 0.06, LILLE.stoneWarm);
  }
  kit.put(f, kit.box, 0, 11.3, 0, 1.1, 1.6, 7.4, LILLE.gold);
  kit.span(f, -9.6, 9.6, 13, 17.4, -3.9, 3.9, LILLE.stone);
  kit.span(f, -10.1, 10.1, 17.4, 18.1, -4.3, 4.3, LILLE.stoneWarm);
  for (const sx of [-1, 1]) {
    kit.put(f, kit.box, sx * 8, 19.2, 0, 2, 2.2, 3, LILLE.stoneWarm);
    kit.put(f, kit.ico, sx * 8, 21, 0, 1.1, 1.3, 1.1, LILLE.gold);
  }
  // Groupe sculpté : Victoire ailée
  kit.put(f, kit.box, 0, 19, 0, 4, 1.8, 3, LILLE.stoneWarm);
  kit.put(f, kit.cone8, 0, 21.2, 0, 1, 2.6, 1, LILLE.gold);
  kit.put(f, kit.ico, 0, 23, 0, 0.5, 0.5, 0.5, LILLE.gold);
  for (const sx of [-1, 1]) kit.put(f, kit.box, sx * 1.1, 22.4, -0.3, 1.6, 0.9, 0.15, LILLE.gold, 0, 0, sx * 0.5);
}

/** Étoile bastionnée (contour XY) : `n` bastions, pointe à rTip, épaules à rShoulder, courtine à rCurtain. */
function starShape(rTip: number, rShoulder: number, rCurtain: number, n = 5): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  const step = (Math.PI * 2) / n;
  for (let k = 0; k < n; k++) {
    const a = k * step + Math.PI / 2;
    const v = (ang: number, r: number): THREE.Vector2 => new THREE.Vector2(Math.cos(ang) * r, Math.sin(ang) * r);
    pts.push(v(a - step * 0.24, rShoulder), v(a, rTip), v(a + step * 0.24, rShoulder), v(a + step * 0.5, rCurtain));
  }
  return pts;
}

/** Extrusion verticale d'un contour XZ (y0 → y0 + h), avec trou optionnel. */
function extrudeXZ(outer: THREE.Vector2[], hole: THREE.Vector2[] | null, h: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(outer);
  if (hole) shape.holes.push(new THREE.Path([...hole].reverse()));
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 1 });
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Citadelle Vauban : douves en étoile, remparts de brique à cordon de pierre, place d'armes, porte Royale. */
export const CITADEL_MOAT_RADIUS = 58;
export function addCitadelle(kit: PropKit, f: THREE.Matrix4): void {
  const scale = (pts: THREE.Vector2[], k: number): THREE.Vector2[] => pts.map((p) => p.clone().multiplyScalar(k));
  const star = starShape(44, 33, 29);
  const moat = extrudeXZ(scale(star, 1.32), null, 0.25);
  const glacis = extrudeXZ(scale(star, 1.42), null, 0.2);
  const ramp = extrudeXZ(star, scale(star, 0.8), 5.2);
  const cordon = extrudeXZ(scale(star, 1.015), scale(star, 0.79), 0.45);
  const yard = extrudeXZ(scale(star, 0.8), null, 0.15);
  const id = new THREE.Matrix4();
  const at = (dy: number): THREE.Matrix4 => id.multiplyMatrices(f, new THREE.Matrix4().makeTranslation(0, dy, 0));
  kit.batch.add(glacis, at(-0.32), LILLE.park);
  kit.batch.add(moat, at(-0.24), LILLE.moat);
  kit.batch.add(ramp, at(-0.5), LILLE.brick);
  kit.batch.add(cordon, at(4.7), LILLE.stone);
  kit.batch.add(yard, at(0.05), 0x8fae6a);
  for (const g of [moat, glacis, ramp, cordon, yard]) g.dispose();
  // Bâtiments de la place d'armes (arsenal, chapelle, pavillons)
  kit.span(f, -14, 14, 0, 8, -6, 2, LILLE.brick);
  kit.gable(f, 0, 8, -2, 8.4, 4, 28.4, LILLE.slate, Math.PI / 2);
  kit.span(f, -4, 4, 0, 10, 6, 16, LILLE.stoneWarm);
  kit.gable(f, 0, 10, 11, 8.4, 4.5, 10.4, LILLE.slate);
  kit.put(f, kit.cone4, 0, 17, 15, 1.2, 4, 1.2, LILLE.slate, Math.PI / 4);
  kit.span(f, -1, 1, 10, 15, 14, 16, LILLE.stoneWarm);
  for (const sx of [-1, 1]) {
    kit.span(f, sx * 12, sx * 20, 0, 7, 4, 12, LILLE.brick);
    kit.gable(f, sx * 16, 7, 8, 8.4, 3.5, 8.4, LILLE.slate);
  }
  // Porte Royale : pavillon de pierre sur la courtine sud (+Z local), arc et fronton.
  const g = kit.child(f, 0, 0, 30);
  kit.span(g, -6, 6, -0.5, 9, -2.5, 2.5, LILLE.stone);
  kit.span(g, -2, 2, 0, 5, 2.4, 2.7, LILLE.window);
  kit.put(g, kit.vault, 0, 5, 2.55, 2, 1.6, 0.3, LILLE.window);
  kit.gable(g, 0, 9, 0, 12.4, 3, 5.4, LILLE.stoneWarm);
  kit.put(g, kit.ico, 0, 10.5, 2.6, 1.2, 1, 0.4, LILLE.gold);
  // Pont dormant sur les douves vers la porte
  kit.span(f, -2.5, 2.5, 0, 0.6, 32, 46, LILLE.stoneWarm);
}

/** Portique de départ : piliers de brique, poutre de pierre à pignon à redents, bannière rouge au lys blanc (armes de Lille). */
export function addStartGantry(kit: PropKit, f: THREE.Matrix4, span: number): void {
  for (const sx of [-1, 1]) {
    kit.put(f, kit.box, sx * span, 4, 0, 1.2, 8, 1.2, LILLE.brick);
    kit.put(f, kit.box, sx * span, 8.3, 0, 1.6, 0.6, 1.6, LILLE.stone);
    kit.put(f, kit.cone4, sx * span, 9.2, 0, 0.9, 1.2, 0.9, LILLE.gold, Math.PI / 4);
  }
  kit.put(f, kit.box, 0, 7.6, 0, 2 * span, 0.8, 0.9, LILLE.stone);
  kit.put(f, kit.box, 0, 6.2, 0, 2 * span - 3, 2, 0.3, 0xc8102e);
  // lys de Lille (blanc sur gueules) des deux côtés de la bannière
  const fw = new FacadeWriter(kit.batch).set(f);
  for (const x of [-span * 0.55, 0, span * 0.55]) {
    fw.poly(lysOutline(1.7, x, 6.2), 0.17, LILLE.stone);
    fw.poly(lysOutline(1.7, x, 6.2), -0.17, LILLE.stone, true);
  }
  // crête de la poutre : pignon à redents central
  const o = facadeOutline('stepped', 7, 7.95, 8, 2.6, 3);
  fw.poly(o, 0.46, LILLE.brick);
  fw.poly(o, -0.46, LILLE.brick, true);
  fw.sides(o, -0.46, 0.46, LILLE.stone, (i) => i === 0);
}
