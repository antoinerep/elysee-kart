/**
 * Caventou : les bâtiments-repères autour de l'église, d'après les photos 10, 11 et 14 du PO (docs/lieux-3.md §1.6 bis) :
 * église Saint-Philibert, immeuble de brique à cadres gris, maison habillée de zinc, clôture et fond de la rue Le Fort.
 */
import * as THREE from 'three';
import { Face, ivyAt, PAL, UP, windowAt } from './kit';
import type { Town } from './town';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Damier de briques claires sur `rows` assises. */
function damier(f: Face, u0: number, u1: number, y: number, rows: number, w: number, color: number, s = 0.26, h = 0.14): void {
  const n = Math.round((u1 - u0) / s);
  const k = (u1 - u0) / n;
  for (let j = 0; j < rows; j++) for (let i = j % 2; i < n; i += 2) f.rect(u0 + i * k, u0 + (i + 1) * k, y + j * h, y + (j + 1) * h, w, color);
}

/** Église Saint-Philibert : tour centrale à gradins, bas-côtés en pente, rosace, porte bleue, haute croix de métal décalée. */
export function church(t: Town, f: Face): void {
  const m = t.mass;
  const b = PAL.brownBrick;
  const dark = 0x64453a;
  const band = 0xc9b69a;
  const stone = 0x978a7c;
  const w = 21;
  const c = w / 2;
  const d = 36;
  // murs-pignons des bas-côtés
  f.shape([[0, 0], [w, 0], [w, 8.1], [c + 5.4, 12.1], [c - 5.4, 12.1], [0, 8.1]], 0, b, 'brick');
  // tour à gradins : épaulements, puis travée centrale en avant, l'une et l'autre épaisses (vues de côté)
  f.block(c - 5.5, c + 5.5, 0, 14.9, -1.6, 0.6, b, 'brick', true);
  f.block(c - 3.2, c + 3.2, 0, 17.3, -1.2, 1.25, b, 'brick', true);
  f.block(c - 3.3, c + 3.3, 17.3, 17.5, -1.3, 1.35, stone, 'none', true);
  for (const s of [-1, 1]) {
    const span = (a: number, z: number): [number, number] => (s > 0 ? [c + a, c + z] : [c - z, c - a]);
    // arêtes de la travée et contreforts des épaulements
    f.block(...span(2.6, 3.25), 0, 17.6, 1.2, 1.5, dark, 'brick');
    f.block(...span(1.75, 2.1), 5.6, 8.6, 1.2, 1.4, dark, 'brick');
    f.block(...span(4.7, 5.6), 0, 13.3, 0.6, 0.95, dark, 'brick');
    f.block(...span(3.2, 5.55), 14.9, 15.08, -1.65, 0.7, stone);
    f.block(...span(4.6, 5.75), 13.3, 14.1, 0.4, 1.1, stone);
    f.block(...span(4.75, 5.6), 14.1, 15.3, 0.3, 0.95, stone);
    // pile d'angle à couronnement de pierre
    f.block(...span(9.75, 10.7), 0, 8.4, -0.4, 0.5, dark, 'brick');
    f.block(...span(9.6, 10.85), 8.4, 8.75, -0.5, 0.65, stone);
    f.block(...span(9.8, 10.65), 8.75, 9.5, -0.3, 0.5, stone);
    // rampant : couvre-mur de pierre et petits redents de brique en dessous
    const [x0, x1] = [c + s * 9.7, c + s * 5.5];
    const slope = [f.p(x0, 8.55, 0.3), f.p(x1, 12.5, 0.3)];
    m.poly([f.p(x0, 8.2, 0.3), f.p(x1, 12.15, 0.3), slope[1], slope[0]], stone, f.n);
    m.poly([slope[0], slope[1], f.p(x1, 12.5, -0.4), f.p(x0, 8.55, -0.4)], stone, UP);
    for (let k = 0; k < 8; k++) {
      const a = 5.75 + k * 0.5;
      const y = 12.1 - (a - 5.5) * 0.94;
      f.rect(...span(a, a + 0.3), y - 0.62, y - 0.05, 0.12, band);
    }
    // fenêtre en plein cintre, double arc de brique claire, vitrail sombre
    const u = c + s * 7.65;
    windowAt(f, u - 0.85, 3.2, 1.7, 2.6, { rise: 0.9, trim: [band, b], frame: 0x3a3a3c, glass: 0x252d33, panes: 2, sill: stone });
    // frise en damier à mi-hauteur, coupée par la baie, filets clairs au-dessus
    for (const [a, z] of [[5.65, 6.6], [8.7, 9.7]] as const) {
      const [p, q] = span(a, z);
      damier(f, p, q, 4.75, 5, 0.03, band);
      for (const y of [4.6, 5.47]) f.rect(p, q, y, y + 0.1, 0.03, band);
    }
    for (const y of [7.45, 7.85]) f.rect(...span(5.65, 9.7), y, y + 0.13, 0.03, band);
    damier(f, ...span(5.65, 9.7), 1.9, 2, 0.03, 0x9b7a68, 0.36);
    f.block(...span(3.25, 10.75), 0, 0.7, 0, 0.72, 0x6d6259, 'rough');
  }
  // rosace : rouleau sombre, pierre, huit lobes de verre autour d'un œil
  const disc = (u: number, y: number, r: number, off: number, col: number, k: number): void => f.shape(Array.from({ length: k }, (_, i) => [u + r * Math.cos((i * 2 * Math.PI) / k), y + r * Math.sin((i * 2 * Math.PI) / k)] as const), off, col);
  disc(c, 10.2, 1.72, 1.28, 0x54392f, 20);
  disc(c, 10.2, 1.45, 1.3, 0xb3a287, 20);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    disc(c + 0.93 * Math.cos(a), 10.2 + 0.93 * Math.sin(a), 0.33, 1.32, 0x27343c, 8);
  }
  disc(c, 10.2, 0.4, 1.32, 0x27343c, 10);
  disc(c, 10.2, 0.16, 1.34, 0xb3a287, 6);
  // portail : ébrasement de brique, linteau sombre, porte bleue à deux vantaux
  f.block(c - 2.05, c - 1.4, 0, 5.4, 1.2, 1.55, dark, 'brick');
  f.block(c + 1.4, c + 2.05, 0, 5.4, 1.2, 1.55, dark, 'brick');
  f.block(c - 2.05, c + 2.05, 5.4, 5.75, 1.2, 1.6, stone);
  f.rect(c - 1.4, c + 1.4, 0, 5.4, 1.27, 0x3a2f2c);
  f.rect(c - 1.3, c + 1.3, 0.15, 4.5, 1.3, 0x2c67a6);
  f.rect(c - 0.04, c + 0.04, 0.15, 4.5, 1.32, 0x173a62);
  for (const u of [-1.12, 0.2]) for (const [y0, y1] of [[0.4, 1.7], [1.9, 3.1], [3.3, 4.3]] as const) f.rect(c + u, c + u + 0.92, y0, y1, 1.32, 0x25578f);
  f.block(c - 2.3, c + 2.3, 0, 0.15, 1.2, 2.3, 0x8f8b84);
  f.rect(c - 3, c - 2.3, 1.7, 2.5, 1.53, 0xe5e2d8); // panneau d'affichage nu
  // haute croix de métal, sur l'arête droite de la tour vue de la rue
  const right = f.t.dot(V(f.n.z, 0, -f.n.x)) > 0 ? 1 : -1;
  const x = c + right * 3.05;
  const steel = 0x36424d;
  f.block(x - 0.13, x + 0.13, 7.4, 23.6, 1.62, 1.88, steel, 'none', true);
  f.block(x - 1.75, x + 1.75, 22.1, 22.36, 1.63, 1.87, steel, 'none', true);
  for (const y of [7.6, 12.5, 16.8]) f.block(x - 0.26, x + 0.26, y, y + 0.22, 1.2, 1.95, steel);
  // nef : murs des bas-côtés, toit d'ardoise
  for (const S of [f.side(0, -1), f.side(w, 1)]) {
    S.rect(0, d, 0, 7.6, 0, b, 'brick');
    for (const y of [5.8, 7.2]) S.rect(0, d, y, y + 0.14, 0.03, band);
    for (let k = 0; k < 6; k++) {
      windowAt(S, 3 + k * 5.5, 2.4, 1.5, 2.4, { rise: 0.75, trim: [band, b], frame: 0x3a3a3c, glass: 0x252d33, sill: null });
      S.block(1 + k * 5.5, 1.7 + k * 5.5, 0, 6.6, 0, 0.5, dark, 'brick');
    }
  }
  for (const s of [0, w]) m.poly([f.p(s, 7.6, 0), f.p(s, 7.6, -d), f.p(c, 12.3, -d), f.p(c, 12.3, 0)], PAL.slate, UP, 'tile');
  // parvis : haies taillées de part et d'autre, barrières basses vert sombre
  for (const [a, z] of [[-0.6, c - 3.6], [c + 3.6, w + 0.4]] as const) {
    f.block(a, z, 0, 1.25, 1.5, 2.6, 0x46672f, 'rough', true);
    for (let k = a + 0.5; k < z - 0.3; k += 1.05) t.bush(f.p(k, 0, 2.05).x, 1.12, f.p(k, 0, 2.05).z, 0.72, 0.34, 0.66, [0x4f7435, 0x577d3a, 0x43642d][Math.floor(k * 3) % 3], 0);
  }
  for (const u of [3.2, 6.1, 13, 15.9]) {
    for (const y of [0.35, 0.95]) f.block(u, u + 1.9, y, y + 0.06, 3.3, 3.36, 0x3d4f49, 'none', true);
    for (let k = 0; k < 3; k++) f.block(u + k * 0.92, u + 0.06 + k * 0.92, 0, 1, 3.29, 3.37, 0x3d4f49, 'none', true);
  }
}

/** Mur bas à damier et porte sombre, entre l'église et la maison à redents. */
export function wingWall(f: Face): void {
  const b = 0x8f5a48;
  f.block(0, 4.4, 0, 4.3, -5, 0, b, 'brick', true);
  f.block(-0.03, 4.43, 4.3, 4.5, -5, 0.12, 0x978a7c);
  damier(f, 0.2, 4.2, 2.9, 5, 0.03, 0xd8c7a4);
  f.rect(0, 4.4, 3.75, 3.87, 0.03, 0xd8c7a4);
  f.block(2.3, 3.7, 2.55, 2.8, 0, 0.12, 0x3a4046);
  f.rect(2.45, 3.55, 0.05, 2.55, 0.05, 0x2e3a3c);
}

/** Baie à cadre de métal gris saillant ; `bars` : garde-corps à barreaux sur la hauteur donnée. */
function framed(f: Face, u: number, y: number, w: number, h: number, panes: number, bars = 0): void {
  const g = PAL.frameGrey;
  f.rect(u, u + w, y, y + h, 0.03, 0x7f888c);
  const pw = (w - 0.16) / panes;
  for (let k = 0; k < panes; k++) f.rect(u + 0.12 + k * pw, u + 0.04 + (k + 1) * pw, y + 0.1, y + h - 0.1, 0.045, k % 2 ? 0x55646f : 0x647480);
  for (const a of [u - 0.1, u + w]) f.block(a, a + 0.1, y - 0.1, y + h + 0.1, 0, 0.26, g);
  for (const b of [y - 0.1, y + h]) f.block(u - 0.1, u + w + 0.1, b, b + 0.1, 0, 0.26, g);
  if (bars > 0) {
    const n = Math.round(w / 0.17);
    for (let k = 0; k < n; k++) f.rect(u + (k * w) / n + 0.03, u + (k * w) / n + 0.1, y, y + bars, 0.2, g);
    f.rect(u, u + w, y + bars, y + bars + 0.07, 0.21, g);
  }
}

/** Immeuble récent de brique rouge sombre : quatre niveaux, loggias à cadre gris, fenêtres hautes décalées, grille à barreaux côté église. */
export function modernBlock(f: Face): void {
  const r = PAL.darkRed;
  const w = 16.3;
  const H = 12.9;
  const d = 11;
  const grey = PAL.frameGrey;
  f.shape([[0, 0], [w, 0], [w, H - 1.7], [w - 3.4, H], [0, H]], 0, r, 'brick');
  f.side(0, -1).rect(0, d, 0, H, 0, r, 'brick');
  const E = f.side(w, 1);
  E.rect(0, d, 0, H - 1.7, 0, r, 'brick');
  f.mass.poly([f.p(0, H, 0), f.p(w - 3.4, H, 0), f.p(w - 3.4, H, -d), f.p(0, H, -d)], PAL.darkGrey, UP);
  f.mass.poly([f.p(w - 3.4, H, 0), f.p(w, H - 1.7, 0), f.p(w, H - 1.7, -d), f.p(w - 3.4, H, -d)], PAL.darkGrey, UP);
  f.block(0, w - 3.4, H, H + 0.1, -0.3, 0.05, 0x55302a);
  // rez-de-chaussée : grille de garage, portillon, panneau gris, deux fenêtres
  f.rect(8.2, w - 0.5, 0, 3.05, 0.02, 0x33383c);
  for (const [a, b] of [[9.7, 11.1], [11.35, w - 0.6]] as const) {
    const n = Math.round((b - a) / 0.2);
    for (let k = 0; k < n; k++) f.rect(a + ((b - a) * k) / n, a + ((b - a) * k) / n + 0.1, 0.1, 2.85, 0.08, 0xb9bec0);
    for (const y of [0.12, 1.05, 2.8]) f.rect(a, b, y, y + 0.1, 0.1, 0xb9bec0);
  }
  f.block(11.1, 11.35, 0, 3.05, 0, 0.14, grey);
  f.block(8.2, 9.7, 0, 2.95, 0, 0.12, 0xb4b9bb);
  f.rect(8.5, 8.75, 0.9, 1.6, 0.14, 0xd9d6c6);
  f.rect(9.1, 9.4, 0.6, 1.7, 0.14, 0xd9d6c6);
  f.block(8, w, 3.05, 3.2, 0, 0.1, grey);
  framed(f, 5.6, 0.8, 1.5, 2.2, 1);
  framed(f, 2.2, 0.8, 1.3, 2.2, 1);
  // colonnes de fenêtres hautes, décalées d'un niveau à l'autre
  for (const [u, y] of [[6, 4], [5, 7.1], [6, 10], [2.6, 3.8], [1.7, 6.6], [2.6, 9.7]] as const) framed(f, u, y, 0.85, 2.5, 1);
  // loggias
  framed(f, 9.2, 4, 4.4, 2.5, 3, 1.25);
  framed(f, 11.2, 7.3, 4.2, 2.3, 3, 1.1);
  f.block(8.4, 12.2, 9.95, 10.15, 0, 1.1, 0xc8c3b8);
  framed(f, 8.5, 10.15, 3.5, 2.2, 3);
  const rail = f.at(0, 1.04);
  for (let k = 0; k < 20; k++) rail.rect(8.45 + k * 0.19, 8.53 + k * 0.19, 10.15, 11.15, 0, grey);
  rail.rect(8.4, 12.2, 11.12, 11.2, 0.01, grey);
  f.block(8.4, 12.2, 12.35, 12.5, 0, 1.1, 0xc8c3b8);
  // pignon vers l'église
  for (const [u, y] of [[2.4, 4], [2.4, 7.2]] as const) framed(E, u, y, 0.85, 2.4, 1);
}

/** Maison basse : brique orangée au rez-de-chaussée, étage habillé de zinc à joints debout, petites baies sombres. */
export function zincHouse(f: Face): void {
  const w = 13.8;
  const d = 3.2;
  const h0 = 3.35;
  const H = 7.3;
  const brick = 0xbd7459;
  const black = 0x33383d;
  f.block(0, w, 0, h0, -d, 0, brick, 'brick', true);
  f.block(-0.03, w + 0.03, h0, H, -d, 0.12, PAL.zinc, 'none', true);
  f.block(-0.06, w + 0.06, H, H + 0.12, -d, 0.18, 0x6c7775, 'none', true);
  const holes: ReadonlyArray<readonly [number, number, number, number]> = [[0.7, 4.3, 1.7, 1.6], [3.5, 4.6, 0.5, 1.5], [4.7, 4.6, 0.5, 1.5], [7.9, 4.9, 0.85, 1.75], [11.7, 5.1, 1.1, 1.75]];
  // joints debout, interrompus par les baies
  for (let u = 0.3; u < w; u += 0.52) {
    const hole = holes.find(([a, , ww]) => u > a - 0.1 && u < a + ww + 0.1);
    for (const [a, b] of hole ? ([[h0, hole[1]], [hole[1] + hole[3], H]] as const) : ([[h0, H]] as const)) f.block(u, u + 0.045, a, b, 0.12, 0.19, 0x65706e);
  }
  for (const S of [f.side(w, 1)]) for (let u = 0.3; u < d; u += 0.52) S.block(u, u + 0.045, h0, H, 0.03, 0.1, 0x65706e);
  for (const [u, y, ww, h] of holes) {
    f.block(u - 0.06, u + ww + 0.06, y - 0.06, y + h + 0.06, 0.12, 0.2, 0x56605f);
    f.rect(u, u + ww, y, y + h, 0.21, black);
    f.rect(u + ww * 0.45, u + ww - 0.06, y + 0.08, y + h - 0.08, 0.22, 0x4d5a63);
  }
  for (let k = 1; k < 7; k++) f.rect(0.7, 2.4, 4.3 + k * 0.22, 4.34 + k * 0.22, 0.23, 0x555c61);
  // porte en renfoncement, volet roulant sombre, coffret blanc
  f.rect(0.7, 4, 0.05, 2.75, 0.03, 0x24282c);
  f.rect(0.85, 2.5, 0.05, 2.65, 0.05, 0x474e53);
  f.block(2.6, 3.1, 0, 2.75, 0, 0.1, black);
  f.block(5.2, 9.5, 0.75, 0.9, 0, 0.14, 0x3e454a);
  f.rect(5.3, 9.4, 0.9, 2.8, 0.03, black);
  for (let k = 0; k < 11; k++) f.rect(5.36, 9.34, 0.96 + k * 0.165, 1.06 + k * 0.165, 0.045, 0x555d63);
  f.block(11.4, 12.2, 0.6, 1.4, 0, 0.1, 0xecebe5);
  f.block(-0.1, 0.02, 0, H, 0.1, 0.24, 0x6f7c74);
}

/** Rue Le Fort : jardin entre deux pignons, appentis de tôle sombre, clôture de lattes et lierre. */
export function fenceGap(t: Town, f: Face): void {
  const w = 12.2;
  // appentis contre le grand pignon
  f.block(0, 1.7, 0, 2.6, -6, -0.2, 0x7d5543, 'brick', true);
  f.rect(0.25, 1.5, 0.05, 2.1, -0.17, 0xd5d2ca);
  f.mass.poly([f.p(0, 3.7, -0.6), f.p(0, 3.7, -9), f.p(7.5, 2.7, -9), f.p(7.5, 2.7, -0.6)], 0x4b4d50, UP, 'tile');
  f.block(1.7, w, 0, 2.15, -0.12, 0, 0x3f3b35, 'none', true);
  for (let u = 1.8; u < w; u += 0.24) f.rect(u, u + 0.17, 0.05, 2.1, 0.02, Math.round(u * 10) % 3 ? 0x574f44 : 0x4a443b);
  for (const u of [4.4, 7, 9.6]) f.block(u, u + 0.12, 0, 2.3, 0, 0.1, 0x2e2f2f);
  ivyAt(f, 2.3, 1.6, 2.5, 3.7, 0.04);
  ivyAt(f, 3.6, 1.8, 2.4, 2.2, 0.04);
  ivyAt(f, 11.4, 1.4, 2.4, 1.2, 0.04);
  for (const [u, y, k, r] of [[2, 2.15, -0.35, 0.75], [2.8, 2.2, -0.35, 0.7], [3.7, 2.15, -0.35, 0.75], [10.9, 2.15, -0.35, 0.75], [9.2, 3.2, -4.6, 1.9], [11, 3.9, -5.6, 2.2]] as const) t.bush(f.p(u, 0, k).x, y, f.p(u, 0, k).z, r, r * (r > 1 ? 0.85 : 0.5), r * 0.75, r > 1 ? 0x56773a : PAL.ivy, 1);
  // herbes folles au pied
  for (const u of [3, 5.2, 6.8, 8.4, 10]) t.tuft(f.p(u, 0, 0.35).x, f.p(u, 0, 0.35).z, 0.35, 0.8, 9, [0x7a9a4e, 0x93a65a, 0x6a7f42]);
}

/** Long bâtiment de brique à deux niveaux et baies blanches, au bout de l'axe de la rue Le Fort. */
export function farBuilding(f: Face): void {
  const w = 42;
  const H = 10.4;
  const n = 10;
  const pw = w / n;
  f.block(0, w, 0, H, -9, 0, 0x8a4a3c, 'brick', true);
  f.block(-0.2, w + 0.2, H, H + 0.35, -9.2, 0.35, 0x9c3b31, 'none', true);
  f.block(w / 2 - 2, w / 2 + 2, H + 0.35, H + 1.4, -3, 0.1, 0x8a4a3c, 'brick', true);
  for (let k = 0; k < n; k++) for (const y of [2.2, 6.3]) windowAt(f, k * pw + 0.6, y, pw - 1.2, 2.5, { panes: 4, glass: 0x9fb0ba, trim: [0xa8483a, 0xa8483a], sill: PAL.stone });
}

