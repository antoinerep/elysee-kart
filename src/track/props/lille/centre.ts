/**
 * Lille v2 — « petit centre » de la Grand-Place (vue depuis la grille de départ).
 *
 *  - Grand immeuble Art déco de la Grand-Place (rive sud de la ligne droite) : haute façade de
 *    brique rouge-orangé à travées de pierre, couronnement en pignon à TROIS GRADINS de pierre blanche
 *    et groupe doré des Trois Grâces au sommet — silhouette emblématique de la place (aucun nom ni
 *    enseigne : façade anonyme) ;
 *  - Grand'Garde (ancien corps de garde, théâtre) : pavillon classique brique + pierre, fronton
 *    triangulaire et trophée doré, à côté ;
 *  - mâts à oriflammes rouges au lys blanc (armes de Lille) devant les façades.
 *
 * Tout est écrit dans le PropKit du circuit (aucun draw call supplémentaire).
 * Repère `f` : pied de façade, +z local vers la route (repère direct de `PropKit.frame`).
 */
import * as THREE from 'three';
import { LILLE, type PropKit } from './kit';
import { FacadeWriter, facadeOutline, type Pt } from './facade';
import { HOUSE_COLORS } from './houses';

/** Demi-largeur de l'emprise du centre (immeuble + Grand'Garde), pour les exclusions du décor de masse. */
export const CENTRE_HALF_WIDTH = 25;
export const CENTRE_DEPTH = 16;

/** Profil d'une fleur de lys stylisée (lys de Lille), hauteur 1 centrée en 0, dans le plan XY. */
export function lysOutline(s: number, cx = 0, cy = 0): Pt[] {
  const P: Array<[number, number]> = [
    [0, 0.5],
    [0.12, 0.28],
    [0.13, 0.08],
    [0.24, 0.2],
    [0.38, 0.22],
    [0.42, 0.08],
    [0.32, -0.05],
    [0.15, -0.06],
    [0.2, -0.14],
    [0.08, -0.14],
    [0.12, -0.5],
    [-0.12, -0.5],
    [-0.08, -0.14],
    [-0.2, -0.14],
    [-0.15, -0.06],
    [-0.32, -0.05],
    [-0.42, 0.08],
    [-0.38, 0.22],
    [-0.24, 0.2],
    [-0.13, 0.08],
    [-0.12, 0.28],
  ];
  return P.map(([x, y]) => [cx + x * s, cy + y * s] as Pt);
}

/** Bande (bandeau) horizontale du lys : à poser par-dessus le contour. */
function lysBand(fw: FacadeWriter, s: number, cx: number, cy: number, z: number, color: number): void {
  fw.rect(cx - 0.22 * s, cx + 0.22 * s, cy - 0.13 * s, cy - 0.05 * s, z, color);
}

/** Les Trois Grâces dorées : trois figures drapées en cercle, bras levés soutenant une couronne. */
function troisGraces(kit: PropKit, f: THREE.Matrix4, y: number): void {
  kit.put(f, kit.cyl, 0, y + 0.6, 0, 1.9, 1.2, 1.9, HOUSE_COLORS.stone);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * 0.85;
    const z = Math.sin(a) * 0.85;
    kit.put(f, kit.cone8, x, y + 2.7, z, 0.62, 3, 0.62, LILLE.gold);
    kit.put(f, kit.cyl, x, y + 4.4, z, 0.32, 0.9, 0.32, LILLE.gold);
    kit.put(f, kit.ico, x, y + 5.1, z, 0.33, 0.36, 0.33, LILLE.gold);
    // bras levé vers la couronne
    kit.put(f, kit.box, x * 0.6, y + 5.4, z * 0.6, 0.16, 1.4, 0.16, LILLE.gold, -a, 0, 0.45);
  }
  kit.put(f, kit.cyl, 0, y + 6.2, 0, 0.75, 0.3, 0.75, LILLE.gold);
  kit.put(f, kit.cone8, 0, y + 6.65, 0, 0.5, 0.6, 0.5, LILLE.gold);
}

/** Grand immeuble Art déco à pignon à gradins (largeur 24 m, corniche 27 m, sommet ≈ 47 m). */
function artDecoTower(kit: PropKit, fw: FacadeWriter, f: THREE.Matrix4): void {
  const W = 24;
  const H = 27;
  const D = 14;
  const brick = 0xb85636;
  const stone = HOUSE_COLORS.stone;
  fw.set(f);
  // couronnement à 3 gradins (pierre blanche) : 24 → 16 → 9 m
  const steps: Array<[number, number, number]> = [
    [W, H, H + 4.5],
    [16, H + 4.5, H + 9],
    [9, H + 9, H + 14],
  ];
  const outline: Pt[] = [[-W / 2, -1], [W / 2, -1]];
  for (const [w, y0, y1] of steps) outline.push([w / 2, y0], [w / 2, y1]);
  const left = outline.slice(2).map(([x, y]) => [-x, y] as Pt).reverse();
  outline.push(...left);
  fw.poly(outline, 0, stone);
  fw.sides(outline, -1.2, 0, stone, (i) => i === 0);
  fw.box(-W / 2 + 0.05, W / 2 - 0.05, -1, H, -D, -1.2, brick, 'xXbY');
  for (const [w, y0, y1] of steps) fw.box(-w / 2 + 0.1, w / 2 - 0.1, y0, y1, -D + 2, -1.2, stone, 'xXbY');
  // brique entre les travées de pierre (3 travées : latérales brique, centrale vitrée)
  for (const sx of [-1, 1]) {
    fw.rect(sx > 0 ? 3.2 : -W / 2 + 1.1, sx > 0 ? W / 2 - 1.1 : -3.2, 4.6, H - 1.2, 0.02, brick);
  }
  // travée centrale : grande verrière verticale à meneaux
  fw.rect(-2.4, 2.4, 4.6, H + 6, 0.02, HOUSE_COLORS.glass);
  for (const x of [-1.2, 0, 1.2]) fw.rect(x - 0.12, x + 0.12, 4.6, H + 6, 0.04, stone);
  for (let y = 7.5; y < H + 6; y += 3) fw.rect(-2.4, 2.4, y, y + 0.22, 0.04, stone);
  // fenêtres des travées latérales (7 niveaux) + allèges de pierre
  for (let fl = 0; fl < 7; fl++) {
    const y = 5.2 + fl * 3.05;
    for (const sx of [-1, 1]) {
      for (let c = 0; c < 3; c++) {
        const x = sx * (4.4 + c * 2.5);
        fw.window(x, y + 1.2, 1.3, 1.7, 0.02, stone, HOUSE_COLORS.glass, false);
      }
    }
    fw.rect(-W / 2, W / 2, y - 0.1, y + 0.1, 0.03, stone);
  }
  // baies hautes du couronnement + horloge-oculus
  for (const x of [-5.5, 5.5]) fw.window(x, H + 2.2, 1.4, 2.6, 0, HOUSE_COLORS.stoneWarm, HOUSE_COLORS.glass, false);
  fw.poly(ngon(0, H + 11.4, 1.4, 10), 0.03, LILLE.gold);
  fw.poly(ngon(0, H + 11.4, 1.15, 10), 0.05, stone);
  // rez-de-chaussée : 5 arcades sur soubassement de pierre
  fw.rect(-W / 2, W / 2, -1, 4.6, 0.01, HOUSE_COLORS.stoneWarm);
  for (let k = 0; k < 5; k++) {
    const x = -9.6 + k * 4.8;
    fw.arch(x, 0, 3.4, 4.1, 0.03, stone);
    fw.arch(x, 0, 2.9, 3.8, 0.05, k === 2 ? HOUSE_COLORS.door : HOUSE_COLORS.shopGlass);
  }
  // Trois Grâces sur le gradin sommital
  troisGraces(kit, f, H + 14);
  // lys dorés sur le premier gradin
  for (const sx of [-1, 1]) {
    fw.poly(lysOutline(2.2, sx * 8, H + 2.2), 0.06, LILLE.gold);
  }
}

/** Grand'Garde : pavillon classique (brique + pierre), fronton triangulaire et trophée doré. */
function grandGarde(kit: PropKit, fw: FacadeWriter, f: THREE.Matrix4): void {
  const W = 18;
  const H = 12;
  const brick = HOUSE_COLORS.bricks[0];
  const stone = HOUSE_COLORS.stone;
  fw.set(f);
  const outline = facadeOutline('pediment', W, -1, H, 4.2);
  fw.poly(outline, 0, stone);
  fw.sides(outline, -0.6, 0, stone, (i) => i === 0);
  fw.box(-W / 2 + 0.05, W / 2 - 0.05, -1, H, -12, -0.6, brick, 'xXb');
  fw.roofX(-W / 2, W / 2, H, 4, -12, -0.6, HOUSE_COLORS.slate[1], stone);
  fw.rect(-W / 2 + 1, W / 2 - 1, 4.6, H - 0.8, 0.02, brick);
  fw.poly(facadeOutline('pediment', W - 2.4, H - 0.2, H + 0.2, 3.1), 0.02, HOUSE_COLORS.stoneWarm);
  for (let k = 0; k < 5; k++) {
    const x = -7 + k * 3.5;
    fw.arch(x, 0, 2.5, 3.9, 0.03, HOUSE_COLORS.door);
    fw.window(x, 7.8, 1.3, 2.6, 0.02, stone, HOUSE_COLORS.glass, true);
    fw.rect(x - 1.75 + 0.1, x - 1.75 + 0.5, 4.6, H - 0.8, 0.04, stone);
  }
  fw.rect(-W / 2, W / 2, 4.3, 4.7, 0.04, stone);
  kit.put(f, kit.ico, 0, H + 1.6, 0.3, 1.2, 0.9, 0.35, LILLE.gold);
  for (const sx of [-1, 1]) {
    kit.put(f, kit.box, sx * (W / 2 - 0.6), H + 0.6, -0.2, 1, 1.2, 1, stone);
    kit.put(f, kit.cone4, sx * (W / 2 - 0.6), H + 1.9, -0.2, 0.45, 1.4, 0.45, LILLE.gold, Math.PI / 4);
  }
}

/** Mât à oriflamme rouge au lys blanc. */
function banner(kit: PropKit, fw: FacadeWriter, f: THREE.Matrix4, x: number): void {
  kit.put(f, kit.cyl, x, 4.5, 2.2, 0.1, 9, 0.1, LILLE.iron);
  kit.put(f, kit.ico, x, 9.1, 2.2, 0.2, 0.2, 0.2, LILLE.gold);
  fw.set(f);
  // oriflamme double face (dans le plan x, z = 2.2)
  for (const back of [false, true]) {
    const z = back ? 2.18 : 2.22;
    fw.poly([[x + 0.1, 8.6], [x + 1.6, 8.6], [x + 1.6, 4.6], [x + 0.85, 5.2], [x + 0.1, 4.6]], z, 0xc8102e, back);
    const lz = back ? z - 0.02 : z + 0.02;
    fw.poly(lysOutline(1.5, x + 0.85, 6.9), lz, HOUSE_COLORS.white, back);
    if (!back) lysBand(fw, 1.5, x + 0.85, 6.9, lz + 0.01, HOUSE_COLORS.white);
  }
}

function ngon(x: number, y: number, r: number, n: number): Pt[] {
  const out: Pt[] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  return out;
}

/**
 * Rive sud de la Grand-Place : immeuble Art déco (centre en x = 0 local) et Grand'Garde à sa gauche
 * (x local −). `f` : pied de façade au milieu de l'immeuble, +z vers la route.
 */
export function addGrandPlaceCentre(kit: PropKit, f: THREE.Matrix4): void {
  const fw = new FacadeWriter(kit.batch);
  artDecoTower(kit, fw, f);
  grandGarde(kit, fw, kit.child(f, 22, 0, 0.4));
  for (const x of [-15, -5.5, 5.5, 15]) banner(kit, fw, f, x);
}
