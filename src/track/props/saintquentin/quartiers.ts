/**
 * Saint-Quentin : le bâti, rue par rue, dans l'ordre de la course. Les bâtiments repères relevés d'abord, puis les maisons
 * mitoyennes par familles, les rues voisines, et des murs de clôture là où rien n'est bâti : aucun vide inexpliqué.
 */
import { mulberry32 } from '../../TrackBuilder';
import type { Steps } from '../../../core/steps';
import { Face, PAL, UP } from '../caventou/kit';
import { brickWall, farHouse, LOTS, maison, railing, street, TEINTE, type LotName, type Maison } from './facades';
import { real, ROUNDABOUTS, turn, type P2 } from './layout';
import { PARC } from './parc';
import { BACK_STREETS, CROSS_STREETS, type SideStreet } from './rues';
import { CROSS_HALF, inside, PLAZA, toPath, type Lot, type Ville } from './ville';

type Side = 1 | -1;
const L: Side = -1;
const R: Side = 1;

/** Point du plan de travail (croquis au 1/2,1) → jeu. */
const px = (x: number, y: number): P2 => real(x / 2.1 - 320, 430 - y / 2.1);

/** Parvis, jardins en bandes et parking, au sud et à l'ouest de la basilique. */
export const PARVIS: readonly P2[] = [px(872, 1660), px(990, 1625), px(1000, 1715), px(1205, 1660), px(1240, 1690), px(1172, 1722), px(1200, 1822), px(1022, 1865)];
/** Jardin du nord et du chevet, derrière sa grille. */
export const JARDIN: readonly P2[] = [px(1083, 1420), px(1236, 1395), px(1247, 1470), px(1205, 1550), px(1290, 1625), px(1285, 1660), px(1235, 1665), px(1225, 1600), px(1120, 1590), px(1100, 1560)];

const lot = (s: Maison): Lot => ({ w: s.w, depth: s.depth ?? 9, build: (f) => maison(f, s) });

/** Hangar : voûte dans l'axe de la rue, pignon arrondi face aux karts. */
export const HANGAR = { w: 22, depth: 15, wall: 5.5, rise: 5 } as const;
function hangar(f: Face): void {
  const { w, depth: d, wall: H, rise } = HANGAR;
  const cream = 0xd9d3c4;
  f.mass.keep(() => {
    const k = 10;
    const p = (i: number): [number, number] => [(d / 2) * (1 - Math.cos((Math.PI * i) / k)), H + rise * Math.sin((Math.PI * i) / k)];
    f.rect(0, w, 0, H, 0, cream, 'rough');
    new Face(f.mass, f.p(0, 0, -d), f.t, f.n.clone().negate()).rect(0, w, 0, H, 0, cream);
    for (const [u, s] of [[0, -1], [w, 1]] as const) {
      const g = f.side(u, s);
      g.shape([[0, 0], [d, 0], ...Array.from({ length: k + 1 }, (_, i) => p(k - i))], 0, 0xe4decf, 'rough');
      g.rect(d / 2 - 3, d / 2 + 3, 0, 4.6, 0.05, 0x6f7f86);
      for (let y = 0.7; y < 4.5; y += 0.7) g.rect(d / 2 - 3, d / 2 + 3, y, y + 0.06, 0.07, 0x596870);
      g.block(d / 2 - 3.4, d / 2 + 3.4, 4.6, 5, 0, 0.12, 0xb8b1a0);
    }
    for (let i = 0; i < k; i++) {
      const [a, b] = [p(i), p(i + 1)];
      f.mass.poly([f.p(-0.3, a[1] + 0.05, -a[0]), f.p(w + 0.3, a[1] + 0.05, -a[0]), f.p(w + 0.3, b[1] + 0.05, -b[0]), f.p(-0.3, b[1] + 0.05, -b[0])], i % 2 ? 0x9aa3a6 : 0xa7b0b2, UP.clone().addScaledVector(f.n, (k / 2 - i - 0.5) / 3));
    }
    for (let u = 2; u < w - 2; u += 3.6) f.rect(u, u + 2.2, 3, 4.4, 0.05, PAL.glass);
  });
}

/** Immeuble d'angle rose et pierre : tourelle à toit d'ardoise et balcon rond. */
function tourelle(f: Face): void {
  maison(f, { w: 13, bays: ['v', 'v', 'p', 'v', 'v'], floors: 3, h0: 3.6, h: 3, wall: 0xc98872, ground: 0xeadfca, trim: 0xf0e7d3, jambs: true, quoins: true, roof: 'mansard', dormers: 3, rails: true });
  const c = f.p(11.2, 0, 0.1);
  const m = f.mass;
  m.keep(() => {
    const k = 8;
    const p = (i: number, r: number, y: number) => c.clone().addScaledVector(f.t, r * Math.cos((i * Math.PI * 2) / k)).addScaledVector(f.n, r * Math.sin((i * Math.PI * 2) / k)).setY(y);
    for (let i = 0; i < k; i++) {
      const out = p(i + 0.5, 1, 0).sub(c.clone().setY(0));
      if (out.dot(f.n) < -0.8) continue;
      const quad = (r0: number, r1: number, y0: number, y1: number, col: number): void => m.poly([p(i, r0, y0), p(i + 1, r0, y0), p(i + 1, r1, y1), p(i, r1, y1)], col, out);
      quad(1.05, 1.05, 3.8, 13.2, 0xf0e7d3);
      quad(0.7, 0.7, 0, 3.8, 0xeadfca);
      for (const y of [4.8, 7.8, 10.9]) quad(1.08, 1.08, y, y + 1.6, PAL.glass);
      quad(1.35, 0.05, 13.2, 17.4, TEINTE.ardoise);
      // balcon rond
      quad(1.35, 1.35, 6.9, 7.1, 0xf0e7d3);
      quad(1.33, 1.33, 7.1, 7.9, TEINTE.fer);
    }
  });
}

/** Immeuble crème d'angle à colonnes rondes, soubassement bordeaux. */
function colonnes(f: Face): void {
  const w = 12;
  maison(f, { w, bays: ['v', 'v', 'p', 'v', 'v'], floors: 2, h0: 3.8, h: 3, wall: 0xf0e2c4, trim: 0xfaf3e2, plinth: TEINTE.bordeaux, roof: 'slate', dormers: 0, shutters: 0.5 });
  f.block(0, w, 3.5, 4.2, 0, 1.15, 0xf0e2c4);
  for (let i = 0; i < 4; i++) {
    const [a, b] = [f.p(0.8 + i * 3.45, 0.75, 0.75), f.p(0.8 + i * 3.45, 3.5, 0.75)];
    f.mass.tube(a, b, 0.33, 0xf4ead2, 8, 0.28);
    f.block(0.4 + i * 3.45, 1.2 + i * 3.45, 0, 0.75, 0.35, 1.13, TEINTE.bordeaux);
    f.block(0.42 + i * 3.45, 1.18 + i * 3.45, 3.25, 3.5, 0.4, 1.1, 0xfaf3e2);
  }
}

/** Long bâtiment de pierre à hautes fenêtres grillagées, un seul niveau. */
function grillages(f: Face): void {
  const [w, d, H] = [27, 8, 7];
  f.rect(0, w, 0, H, 0, 0xcfc5ab, 'rough');
  for (const [u, s] of [[0, -1], [w, 1]] as const) f.side(u, s).rect(0, d, 0, H, 0, 0xb9ae93, 'rough');
  f.block(0, w, 0, 1.1, 0, 0.12, 0xb3a88e);
  f.block(0, w, H - 0.7, H, 0, 0.4, 0xe2d9c0);
  railing(f, 0, w, H, H + 0.8, 0, 0.7);
  f.mass.poly([f.p(0, H), f.p(w, H), f.p(w, H, -d), f.p(0, H, -d)], PAL.darkGrey, UP);
  for (let i = 0; i < 6; i++) {
    const u = 1.4 + i * 4.3;
    f.rect(u - 0.25, u + 2.65, 1.9, 5.5, 0.03, 0xe2d9c0);
    f.rect(u, u + 2.4, 2.1, 5.25, 0.05, 0x3a5350);
    for (let k = 1; k < 6; k++) f.rect(u + k * 0.4 - 0.03, u + k * 0.4 + 0.03, 2.1, 5.25, 0.09, 0x23302f);
    for (const y of [2.9, 3.7, 4.5]) f.rect(u, u + 2.4, y, y + 0.06, 0.09, 0x23302f);
    f.rect(u + 0.7, u + 1.7, 0.45, 0.85, 0.14, PAL.black);
  }
}

/** Immeuble long des années 1960 : béton clair, trois niveaux de fenêtres en bandes, au fond de sa cour. */
function annees60(f: Face): void {
  const [w, d, H] = [28, 7, 11.4];
  f.rect(0, w, 0, H, 0, 0xdadad4);
  for (const [u, s] of [[0, -1], [w, 1]] as const) f.side(u, s).rect(0, d, 0, H, 0, 0xc4c4bd);
  f.mass.poly([f.p(0, H), f.p(w, H), f.p(w, H, -d), f.p(0, H, -d)], PAL.darkGrey, UP);
  f.block(-0.1, w + 0.1, H - 0.4, H, 0, 0.35, 0xf0f0ea);
  for (let k = 0; k < 3; k++) {
    const y = 2.2 + k * 3;
    f.rect(0.4, w - 0.4, y, y + 1.6, 0.04, 0x3f4d5b);
    for (let u = 0.4; u <= w - 0.4; u += 1.46) f.rect(u - 0.09, u + 0.09, y - 0.1, y + 1.7, 0.08, 0xf0f0ea);
  }
}

/** Long pavillon bas de pierre claire devant l'immeuble des années 1960 : fenêtres hautes serrées, toit plat. */
function pavillon(f: Face): void {
  const [w, d, H] = [26, 6, 4.4];
  f.rect(0, w, 0, H, 0, 0xe4dfd0, 'rough');
  for (const [u, s] of [[0, -1], [w, 1]] as const) f.side(u, s).rect(0, d, 0, H, 0, 0xcfc9b9, 'rough');
  f.mass.poly([f.p(0, H), f.p(w, H), f.p(w, H, -d), f.p(0, H, -d)], PAL.darkGrey, UP);
  f.block(-0.2, w + 0.2, H - 0.35, H + 0.1, 0, 0.45, 0xf3f0e6);
  for (let u = 1; u < w - 1.2; u += 1.5) f.rect(u, u + 0.95, 1.5, 3.7, 0.04, PAL.glass);
}

/** Résidence blanche à six niveaux : loggias grises à gauche, pignon plein, grille verte au trottoir. */
function residenceBlanche(f: Face): void {
  const [w, d, H] = [17, 9, 18.4];
  f.rect(0, w, 0, H, 0, 0xeceae4);
  for (const [u, s] of [[0, -1], [w, 1]] as const) f.side(u, s).rect(0, d, 0, H, 0, 0xdedbd3);
  f.mass.poly([f.p(0, H), f.p(w, H), f.p(w, H, -d), f.p(0, H, -d)], PAL.darkGrey, UP);
  f.block(-0.1, w + 0.1, H - 0.3, H + 0.3, 0, 0.2, 0xcfccc4);
  for (let k = 0; k < 6; k++) {
    const y = 1 + k * 2.95;
    for (let i = 0; i < 5; i++) {
      const u = 0.9 + i * 3.2;
      f.rect(u, u + 2.3, y, y + 1.6, 0.04, PAL.glass);
      f.rect(u + 1.1, u + 1.2, y, y + 1.6, 0.06, 0xf4f4f0);
      if (k > 0) f.rect(u - 0.1, u + 2.4, y - 0.85, y - 0.1, 0.05, i % 2 ? 0xb9bcbd : 0x9fb0b8);
    }
  }
  const g = f.at(0, 4.4);
  g.block(0, w, 0, 0.7, -0.25, 0, 0xd2cec3, 'rough', true);
  g.rect(0, w, 1.45, 1.52, -0.1, 0x6f9a8c);
  for (let u = 0; u < w; u += 0.4) g.rect(u, u + 0.06, 0.7, 1.5, -0.1, 0x6f9a8c);
}

/** Grand immeuble de brique rouge à bandes blanches et bow-windows. */
function hotelRouge(f: Face): void {
  const w = 24;
  maison(f, { w, bays: ['v', 'v', 'p', 'v', 'v', 'v', 'v', 'v'], floors: 5, h0: 3.4, h: 2.7, wall: 0xb5492f, skin: 'brick', trim: TEINTE.blanc, band: null, roof: 'flat', plinth: 0x54585c });
  for (const u of [3.1, 9.1, 15.1, 21.1]) {
    f.block(u - 1.2, u + 1.2, 3.3, 14.2, 0, 0.85, 0xa8412a, 'brick');
    for (let k = 0; k < 4; k++) {
      const y = 3.6 + k * 2.7;
      f.rect(u - 0.95, u + 0.95, y + 0.55, y + 1.95, 0.88, PAL.glass);
      f.block(u - 1.28, u + 1.28, y - 0.3, y + 0.3, 0, 0.93, TEINTE.blanc);
    }
  }
}

/** Maison à damier : brique rouge, panneaux orange, pierre blanche, combles d'ardoise. */
function damier(f: Face): void {
  const w = 12.5;
  maison(f, { w, depth: 7, bays: ['p', 'f', 'f', 'f', 'f', 'p'], floors: 2, h0: 3.6, h: 3.2, wall: 0xf1ebdc, trim: 0xf1ebdc, plinth: 0xe6dfce, roof: 'mansard', tile: 0x3d434d, dormers: 3, shutters: 0, door: 0x24272c });
  const b = w / 6;
  for (let i = 0; i < 6; i++) for (const [y0, h] of [[1, 2], [4.35, 2.1]] as const) for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
    const c = b * (i + 0.5) + s * (0.62 + (k % 2 ? 0.05 : 0.14));
    f.rect(c - (k % 2 ? 0.13 : 0.24), c + (k % 2 ? 0.13 : 0.24), y0 + (h * k) / 5, y0 + (h * (k + 0.92)) / 5, 0.055, 0xb23f2f);
  }
  for (let i = 0; i < 6; i++) f.rect(b * i + 0.25, b * (i + 1) - 0.25, 3.72, 4.12, 0.08, 0xd9803a);
}

const BEIGE = lot({ w: 7.5, bays: ['f', 'g'], floors: 2, h0: 3.1, h: 2.4, wall: 0xdccba6, trim: 0xe9dcc0, roof: 'mansard', tile: 0x4a4e57, dormers: 1, garage: 0xf1efe8, plinth: 0xcab78e });

/** Toutes les rues, par étapes. */
export function* buildQuartiers(t: Ville): Steps<void> {
  t.open.push(PARVIS, JARDIN, PARC);
  const at = (name: string): number => t.s(turn(name));
  /** Abscisse à la fraction `f` du tronçon `a` → `b` (la ligne de départ coupe le dernier). */
  const on = (a: string, b: string, f: number): number => {
    const [s0, s1] = [at(a), at(b)];
    return s0 + (s1 > s0 ? s1 - s0 : s1 - s0 + t.spline.length) * f;
  };
  const mark = (name: string, a: string, b: string, f: number, side: Side, lat: number, l: Lot): Face => t.landmark(name, on(a, b, f), side, lat, l);

  // ---- 1. rue Mulot
  const yellow = mark('mur jaune', 'mulot', 'pompidou', 0.24, L, 9, { w: 6, depth: 4, build: (f) => { f.block(0, 6, 0, 3.4, -0.3, 0, 0xecc977, 'rough', true); f.block(0, 6, 0, 0.8, 0, 0.05, 0xd9943a); f.block(0, 6, 3.4, 3.55, -0.4, 0.1, TEINTE.blanc, 'none', true); } });
  void yellow;
  mark('maison grise', 'mulot', 'pompidou', 0.33, L, 9, lot({ w: 9, bays: ['m', 'f', 'm'], floors: 3, h: 2.8, wall: TEINTE.gris, skin: 'rough', trim: 0x8f8d86, band: null, roof: 'slate' }));
  mark('maison beige', 'mulot', 'pompidou', 0.18, R, 9, BEIGE);
  mark('clôture claire', 'mulot', 'pompidou', 0.45, R, 9, { w: 26, depth: 9, build: (f) => { f.block(0, 26, 0, 2.2, -0.1, 0, 0xb9c4a4, 'none', true); for (let u = 0; u < 26; u += 1.6) f.block(u, u + 0.1, 0, 2.35, 0, 0.08, 0x8f9a7e); for (let y = 0.4; y < 2.2; y += 0.4) f.rect(0, 26, y, y + 0.04, 0.02, 0x99a585); } });
  mark('bâtiment de brique', 'mulot', 'pompidou', 0.72, R, 9, lot({ w: 11, bays: ['f', 'f', 'g', 'f'], floors: 3, wall: 0x7f4a3a, skin: 'brick', trim: 0xc9b79a, roof: 'slate' }));
  // ---- 3. place Crommelin et boulevard : large, stationnement et arbres taillés des deux côtés
  mark('angle à colonnes', 'crommelin', 'boulevard', 0.2, R, 12.6, { w: 12, build: colonnes });
  // relevé sur place, dans l'ordre : un seul long immeuble clair de la place à l'impasse, puis boutique, brique, hôtel
  // de pierre, maison à damier, pavillon bas et immeuble des années 1960 au fond de la cour, maison d'angle
  const bd = (name: string, east: number, side: Side, lat: number, l: Lot): Face => t.landmark(name, t.s(real(east, 186.2 + east * 0.204)), side, lat, l);
  bd('long immeuble clair', 1.4, L, 13, lot({ w: 33, depth: 8, bays: ['g', 'f', 'p', 'f', 'f', 'f', 'f', 'p', 'f', 'f', 'f', 'f', 'f'], floors: 2, h0: 3.5, h: 3.2, wall: 0xf0ede4, skin: 'rough', trim: 0xd9cbb6, jambs: true, band: null, plinth: 0xb5afa3, garage: 0x2f4f9e, door: 0x4a5257, frame: 0xffffff, roof: 'mansard', tile: 0x6a5140, dormers: 11, chimney: false }));
  bd('boutique blanche', 51, L, 13, lot({ w: 7, bays: ['v', 'v', 'p'], floors: 2, h0: 3.3, wall: 0xe9e6de, skin: 'brick', trim: 0xf4f1e8, shop: 0xb3262b, roof: 'slate' }));
  bd('brique à garages', 63.3, L, 13, lot({ w: 9, bays: ['p', 'g', 'g'], floors: 2, wall: TEINTE.brique, skin: 'brick', trim: 0xe6dfce, garage: 0xd9d5ca, roof: 'slate' }));
  bd('hôtel de pierre du boulevard', 79, L, 13, lot({ w: 12, bays: ['f', 'f', 'p', 'f', 'f'], floors: 2, h0: 3.7, h: 3.4, wall: 0xd9d2c0, trim: 0xf0ebdd, jambs: true, quoins: true, rails: true, rise: 0.2, roof: 'mansard', dormers: 3 }));
  bd('pierre et brique en damier', 95.5, L, 13, lot({ w: 9.5, bays: ['f', 'f', 'p'], floors: 3, h: 3, wall: 0xb0664c, skin: 'brick', stripes: 0xd8ccb0, trim: 0xe2d8c0, jambs: true, quoins: true, frame: 0xffffff, roof: 'slate' }));
  bd('pavillon bas', 133, L, 18, { w: 26, depth: 6, build: (f) => { pavillon(f); const g = f.at(0, 5); g.block(0, 26, 0, 1, -0.3, 0, 0xc4bba6, 'rough', true); g.block(0.4, 25.6, 1, 1.7, -0.9, -0.35, 0x4d6b3c, 'none', true); } });
  const cour = t.along(t.s(real(122, 211)) - 10.5, L, 13, 21);
  t.claim(t.quad(cour, 21, 4.5)); // la cour reste ouverte : on voit le pavillon et l'immeuble derrière
  bd('immeuble des années 1960', 128, L, 27, { w: 28, depth: 7, build: annees60 });
  bd('angle de brique et pierre', 178, L, 13, lot({ w: 11, bays: ['f', 'f', 'p', 'f', 'f'], floors: 2, h0: 3.7, h: 3.4, wall: 0xa9543c, skin: 'brick', trim: 0xd8c9a4, jambs: true, quoins: true, frame: 0xffffff, roof: 'mansard', dormers: 3 }));
  bd('brique à corniche', 2, R, 13, lot({ w: 10, bays: ['f', 'f', 'f'], floors: 2, h0: 3.4, h: 3.2, wall: 0x9c4a3a, skin: 'brick', trim: 0xe9e4d8, panels: 0x7c3529, shutters: 0.9, rise: 0.15, roof: 'slate', dormers: 2, pointed: true }));
  bd('enduit beige à lucarnes', 18.5, R, 13, lot({ w: 11.5, bays: ['f', 'f', 'p', 'f', 'f'], floors: 2, h0: 3.1, h: 2.8, wall: 0xd8d0bb, skin: 'rough', trim: 0xc7bda6, band: null, door: 0x8a5a34, roof: 'slate', dormers: 2, pointed: true, chimney: false }));
  const res = bd('résidence blanche', 52, R, 17.5, { w: 17, depth: 9, build: residenceBlanche });
  t.claim(t.quad(res.at(0, 4.4), 17, 3.5));
  bd('bâtiment gris moderne', 68, R, 14, lot({ w: 7, depth: 5, bays: ['f', 'v', 'f'], floors: 2, h0: 3.6, wall: 0xb4b7b8, trim: 0x8e9496, band: null, roof: 'flat' }));
  // ---- 6. bas de la rue des Jacobins
  mark('fenêtres grillagées', 'jacobinsCoude', 'jacobinsBas', 0.78, L, 8.9, { w: 27, depth: 8, build: grillages });
  // ---- 7. rue du Gouvernement
  mark('porte cochère', 'gouvernement', 'gouvernementCoude', 0.24, R, 9.4, lot({ w: 9, depth: 6, bays: ['v', 'p', 'g'], floors: 3, h0: 3.5, wall: TEINTE.pierreUsee, skin: 'rough', trim: 0xe0d6bc, garage: 0x6e3b20, roof: 'mansard', dormers: 2, shop: 0x3b3d42 }));
  mark('maison à damier', 'gouvernementCoude', 'frereuse', 0.3, R, 9.4, { w: 12.5, depth: 6.4, build: damier });
  mark('lucarnes pointues', 'gouvernementCoude', 'frereuse', 0.56, R, 9.4, lot({ w: 10, depth: 6.4, bays: ['p', 'f', 'f', 'f', 'f'], floors: 2, wall: TEINTE.briqueBrune, skin: 'brick', trim: 0x9c7d62, roof: 'slate', dormers: 2, pointed: true, frame: 0x33363b, shutters: 1 }));
  // ---- 8 et 9. chevet, parking
  mark('grande façade blanche', 'moine', 'chevalier', 0.52, R, 9.2, lot({ w: 13, bays: ['f', 'f', 'f', 'f', 'f'], floors: 3, h0: 3.8, h: 3, wall: 0xf1eee6, skin: 'brick', trim: 0xffffff, frame: 0xffffff, roof: 'slate' }));
  mark('brique et pierre longue', 'chevalier', 'nordet', 0.5, L, 9.4, lot({ w: 28, bays: ['f', 'f', 'f', 'f', 'g', 'p', 'f', 'f', 'f', 'f', 'f'], floors: 3, h: 2.8, wall: 0x9a5140, skin: 'brick', ground: 0xe0d5bb, trim: 0xe6dcc4, jambs: true, quoins: true, roof: 'mansard', dormers: 7 }));
  // ---- 10. place de la Basilique
  mark('brique à bandes blanches', 'nordet', 'raspail', 0.27, L, 9.4, { w: 24, build: hotelRouge });
  // ---- 11 et 12
  mark('tourelle', 'raspail', 'serurier', 0.32, R, 9.4, { w: 13, build: tourelle });
  mark('pierre sculptée', 'raspail', 'serurier', 0.3, L, 9.4, lot({ w: 18, bays: ['f', 'f', 'f', 'p', 'f', 'f', 'f'], floors: 3, h0: 4.4, h: 3.4, wall: 0xe0d3b4, trim: 0xf4ecd8, jambs: true, quoins: true, rise: 0.35, roof: 'mansard', dormers: 5, balcony: true }));
  mark('vitres dépolies', 'raspail', 'serurier', 0.86, R, 9.4, LOTS.depoli(t.rand, 14));
  // ---- 13. rue Le Serurier
  mark('hôtel de pierre', 'serurier', 'richelieu', 0.3, L, 9.4, lot({ w: 15, bays: ['f', 'f', 'p', 'f', 'f', 'f'], floors: 3, h0: 4, h: 3.3, wall: 0xd3c39c, trim: 0xeee2c4, jambs: true, quoins: true, rise: 0.3, balcony: true, rails: true, roof: 'mansard', dormers: 4 }));
  mark('maisonnette grise', 'serurier', 'richelieu', 0.3, R, 9.4, lot({ w: 7, depth: 5, bays: ['m', 'p', 'm'], floors: 1, h0: 3.6, wall: 0xb9b0a2, trim: 0xa59c8d, band: null, roof: 'slate', tile: TEINTE.ardoiseClaire, chimney: false }));
  // ---- 14. rue Albert Thomas
  mark('hangar', 'richelieu', 'florimond', 0.62, R, 10.5, { w: HANGAR.w, depth: HANGAR.depth, build: hangar });
  mark('bâtiment blanc', 'richelieu', 'florimond', 0.42, L, 16, lot({ w: 22, depth: 8, bays: ['f', 'f', 'f', 'f', 'f', 'f', 'f', 'f'], floors: 3, h0: 3.2, wall: 0xeceae2, trim: 0xd5d3ca, band: 0xd5d3ca, roof: 'flat' }));
  // ---- 15. entrée de la rue du départ
  mark('angle rayé', 'florimond', 'depart', 0.62, L, 9.3, lot({ w: 11, bays: ['v', 'p', 'v', 'v'], floors: 3, wall: 0xc4683f, skin: 'brick', stripes: 0xecdcb6, trim: 0xecdcb6, shop: 0x3a3d40, balcony: true, roof: 'mansard', dormers: 2 }));
  mark('angle de brique rouge', 'depart', 'mulot', 0.17, R, 9.4, lot({ w: 11, bays: ['f', 'f', 'p', 'f', 'f'], floors: 2, wall: 0xa9382d, skin: 'brick', trim: TEINTE.blanc, ground: 0xa9382d, roof: 'slate', dormers: 2, plinth: 0xd8d2c4 }));
  mark('mur à rideau de fer', 'depart', 'mulot', 0.22, L, 9, { w: 8, depth: 6, build: (f) => { f.block(0, 8, 0, 3.6, -6, 0, 0x8f4f3b, 'brick', true); f.rect(2, 6, 0.9, 2.9, 0.04, 0xbab4a6); f.rect(2.3, 5.7, 1.1, 2.7, 0.06, 0x3a4048); for (let y = 1.25; y < 2.7; y += 0.22) f.rect(2.3, 5.7, y, y + 0.05, 0.08, 0x2c3138); } });
  mark('petite maison blanche', 'depart', 'mulot', 0.3, L, 9, lot({ w: 6, bays: ['p', 'f'], floors: 1, h0: 3, wall: 0xf2efe6, trim: 0xc9b79a, band: null, roof: 'gable', tile: 0x7a4a38 }));
  mark('façade ornée', 'depart', 'mulot', 0.3, R, 9.4, LOTS.ornee(t.rand, 9));
  yield;

  // ---- maisons mitoyennes
  const rows: readonly (readonly [string, string, number, number, readonly LotName[]])[] = [
    ['mulot', 'pompidou', L, 9, ['enduit', 'rouge', 'grise', 'brune']],
    ['mulot', 'pompidou', R, 9, ['enduit', 'rouge', 'brune']],
    ['pompidou', 'crommelin', L, 9.4, ['rouge', 'enduit', 'enduit', 'boutique']],
    ['pompidou', 'crommelin', R, 9.2, ['basse']],
    ['crommelin', 'boulevard', L, 13, ['mixte', 'rouge', 'enduit']],
    ['crommelin', 'boulevard', R, 13, ['boutique', 'mixte', 'enduit']],
    ['boulevard', 'parc', L, 13, ['rouge', 'mixte', 'brune', 'enduit']],
    ['moulin', 'jacobins', L, 8.9, ['rouge', 'enduit', 'garage', 'brune']],
    ['moulin', 'jacobins', R, 8.9, ['enduit', 'rouge', 'garage', 'rouge']],
    ['jacobins', 'gouvernement', L, 8.9, ['garage', 'rouge']],
    ['jacobins', 'gouvernement', R, 8.9, ['garage', 'rouge', 'garage']],
    ['gouvernement', 'gouvernementCoude', L, 9.4, ['brune', 'pierre', 'enduit']],
    ['gouvernementCoude', 'frereuse', L, 9.4, ['enduit', 'rouge', 'brune', 'pierre']],
    ['gouvernementCoude', 'frereuse', R, 9.4, ['enduit', 'brune']],
    ['frereuse', 'moine', L, 9.4, ['brune', 'enduit']],
    ['moine', 'chevalier', L, 9.4, ['enduit', 'brune', 'rouge']],
    ['moine', 'chevalier', R, 9.2, ['enduit']],
    ['chevalier', 'nordet', L, 9.4, ['mixte', 'enduit']],
    ['nordet', 'raspail', L, 9.4, ['pierre', 'boutique', 'mixte']],
    ['raspail', 'serurier', L, 9.4, ['pierre', 'boutique', 'mixte', 'pierre', 'brune']],
    ['raspail', 'serurier', R, 9.4, ['mixte', 'boutique', 'pierre', 'enduit']],
    ['serurier', 'richelieu', L, 9.4, ['enduit', 'pierre', 'rouge']],
    ['serurier', 'richelieu', R, 9.4, ['enduit', 'enduit', 'pierre', 'mixte']],
    ['florimond', 'depart', L, 9.4, ['rouge', 'enduit']],
    ['florimond', 'depart', R, 9.4, ['rouge', 'brune']],
    ['depart', 'mulot', L, 9, ['bandes', 'bandes', 'enduit']],
    ['depart', 'mulot', R, 9.4, ['ornee', 'rouge', 'bandes']],
  ];
  // résidence neuve juste après la tour, avant le carrefour du Gouvernement
  const after = t.s(real(98, -365));
  t.fill(after, t.s(turn('raspail')) - 6, R, 9.6, street(t.rand, ['residence']));
  for (const [a, b, side, lat, names] of rows) {
    const s0 = at(a);
    let s1 = at(b);
    if (s1 < s0) s1 += t.spline.length;
    t.fill(s0, s1, side as Side, lat, street(t.rand, names));
    yield;
  }

  // ---- le tour des deux places, au-delà de l'anneau
  for (const [k, c] of Object.values(ROUNDABOUTS).entries()) {
    const next = street(t.rand, k ? ['mixte', 'pierre', 'enduit'] : ['boutique', 'enduit', 'mixte']);
    for (let a = 0; a < Math.PI * 2; ) {
      const l = next(null);
      const da = (2 * Math.asin(l.w / 2 / (PLAZA + 0.4))) as number;
      const p = (q: number): P2 => [c.at[0] + (PLAZA + 0.4) * Math.cos(q), c.at[1] + (PLAZA + 0.4) * Math.sin(q)];
      const f = Face.on(t.mass, p(a), p(a + da), c.at);
      const q = t.quad(f, l.w, l.depth ?? 9);
      // la façade corde le cercle : on la recule de la flèche
      const back = PLAZA + 0.4 - (PLAZA + 0.4) * Math.cos(da / 2);
      const g = f.at(0, -back - 0.1);
      if (t.free(t.quad(g, l.w, l.depth ?? 9), CROSS_HALF - 0.4) && q.length) {
        t.claim(t.quad(g, l.w, l.depth ?? 9));
        l.build(g);
        a += da;
      } else a += 0.06;
    }
    yield;
  }

  // ---- rues voisines
  const far = mulberry32(3107);
  for (const st of CROSS_STREETS) {
    yield* sideRow(t, st, far, true);
    yield;
  }
  for (const st of BACK_STREETS) {
    yield* sideRow(t, st, far, false);
    yield;
  }
  yield* closeGaps(t);
}

/** Deux rangs de maisons le long d'une rue voisine. */
function* sideRow(t: Ville, st: SideStreet, rnd: () => number, near: boolean): Steps<void> {
  const next = street(rnd, ['rouge', 'enduit', 'brune', 'enduit', 'mixte']);
  for (const side of [-1, 1] as const)
    for (let i = 0; i + 1 < st.pts.length; i++) {
      const [a, b] = [st.pts[i], st.pts[i + 1]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const d: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      const p = (u: number): P2 => [a[0] + d[0] * u - d[1] * side * (CROSS_HALF + 0.3), a[1] + d[1] * u + d[0] * side * (CROSS_HALF + 0.3)];
      for (let u = 0; u < l - 3; ) {
        const w = 5.4 + rnd() * 3;
        const [x, z] = p(u + w / 2);
        const reach = t.toTrack(x, z);
        if (reach > (near ? 80 : 46)) {
          u += w;
          continue;
        }
        const f = Face.on(t.mass, p(u), p(u + w), [a[0] + d[0] * u, a[1] + d[1] * u]);
        const depth = 8;
        const q = t.quad(f, w, depth);
        if (!t.free(q, CROSS_HALF - 0.2)) {
          u += 1.2;
          continue;
        }
        t.claim(q);
        if (near && reach < 19) next(w).build(f);
        else farHouse(f, w, depth, rnd);
        u += w + (rnd() < 0.08 ? 3 : 0);
      }
      yield;
    }
}

/** Murs de clôture, arbres derrière, partout où la piste longe une parcelle sans maison. */
function* closeGaps(t: Ville): Steps<void> {
  const len = t.spline.length;
  const rnd = mulberry32(77);
  // sur le boulevard, les façades sont en retrait derrière le stationnement : la clôture aussi
  const [bd0, bd1] = [t.s(ROUNDABOUTS.crommelin.at) + 14, t.s(turn('parc')) - 8];
  const line = (s: number): number => (s > bd0 && s < bd1 ? 13.4 : 9.5);
  for (const side of [L, R]) {
    let run: number[] = [];
    const flush = (): void => {
      if (run.length > 1) {
        const h = 2.3 + rnd() * 0.7;
        const color = [TEINTE.brique, 0x96503f, 0x86604c][Math.floor(rnd() * 3)];
        for (let i = 0; i + 1 < run.length; i++) {
          const [a, b] = [t.at(run[i], side * line(run[i])), t.at(run[i + 1], side * line(run[i + 1]))];
          brickWall(Face.on(t.mass, a, b, t.at(run[i], 0)), Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.02, h, color);
          if (i % 3 === 1) {
            const [x, z] = t.at(run[i], side * (line(run[i]) + 4));
            if (!t.built.some((q) => inside(x, z, q.poly)) && t.toTrack(x, z) > 12 && !CROSS_STREETS.some((c) => toPath(x, z, c.pts) < 5)) t.trees.push({ x, z, yaw: rnd() * 6, s: 0.95 + rnd() * 0.5 });
          }
        }
      }
      run = [];
    };
    for (let s = 0, n = 1; s < len; s += 3, n++) {
      if (n % 60 === 0) yield;
      const lat0 = line(s);
      const [x, z] = t.at(s, side * lat0);
      const ok =
        ![-0.55, 0.5, 2.3, ...(lat0 > 10 ? [5.5] : [])].some((off) => {
          const p = t.at(s, side * (lat0 + off));
          return t.built.some((q) => inside(p[0], p[1], q.poly));
        }) &&
        t.toTrack(x, z) > 9 &&
        toPath(x, z, t.lane) > 6 &&
        !inside(x, z, PARVIS) &&
        !inside(x, z, PARC) &&
        !(inside(x, z, JARDIN) && z < px(0, 1500)[1]) &&
        !CROSS_STREETS.some((c) => toPath(x, z, c.pts) < 5) &&
        !Object.values(ROUNDABOUTS).some((c) => Math.hypot(x - c.at[0], z - c.at[1]) < PLAZA + 1) &&
        Math.hypot(x - turn('mulot')[0], z - turn('mulot')[1]) > 15;
      if (ok) run.push(s);
      else flush();
    }
    flush();
  }
}
