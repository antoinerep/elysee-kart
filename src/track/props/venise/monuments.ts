/**
 * Venise — monuments low-poly (primitives composées, fusionnés dans le décor statique).
 * Silhouettes : basilique aux 5 coupoles, campanile de brique à flèche verte, palais des Doges (double
 * arcade blanche, mur rose à losanges, merlons), Marciana, Procuratie, colonnes du molo, pont des Soupirs,
 * Salute, San Giorgio Maggiore, puits de campiello, sottoportego.
 *
 * Repère local d'une façade : x le long de la façade, y vers le haut, z vers l'extérieur (`placeY` avec
 * yaw = atan2(nx, nz) de la normale extérieure).
 */
import * as THREE from 'three';
import { PropKit, VEN, placeY } from './kit';
import { VENISE } from './layout';

const tmp = new THREE.Matrix4();

/** Yaw (rad) qui oriente le +z local vers la direction horizontale (nx, nz). */
export function yawTo(nx: number, nz: number): number {
  return Math.atan2(nx, nz);
}

/** Plaque (plan 1×1) posée sur une façade : centre (x, y) local, z = profondeur de la face. */
function decal(k: PropKit, m: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, color: number, rz = 0): void {
  k.prim('plane', x, y, z, w, h, 1, color, 0, m, 0, rz);
}

/** Fenêtre gothique vénitienne (arc en accolade) : rectangle sombre + pointe + encadrement blanc. */
export function gothicWindow(k: PropKit, m: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, frame: number = VEN.istria): void {
  decal(k, m, x, y + h / 2, z, w + 0.24, h + 0.12, frame);
  decal(k, m, x, y + h / 2, z + 0.01, w, h, VEN.window);
  // pointe (losange tourné : ne dépasse que le triangle supérieur)
  const s = w / Math.SQRT2;
  decal(k, m, x, y + h, z + 0.005, s + 0.17, s + 0.17, frame, Math.PI / 4);
  decal(k, m, x, y + h, z + 0.012, s, s, VEN.window, Math.PI / 4);
}

// =====================================================================================
// Basilique Saint-Marc
// =====================================================================================

export function basilica(k: PropKit): void {
  const b = VENISE.basilica;
  const zc = (b.z0 + b.z1) / 2;
  const width = b.z1 - b.z0; // le long de la façade
  const depth = b.x1 - b.x0;
  const m = placeY(b.x0, 0, zc, -Math.PI / 2); // +z local = −x monde (vers la place)
  const marble = 0xeadfca;
  const marbleShade = 0xd6c6aa;
  // Corps et nef
  k.box(0, -0.5, -depth / 2 - 2, width - 4, 17, depth - 4, marbleShade, 0, m);
  k.box(0, -0.5, -depth / 2 - 2, 12, 21, depth - 2, marble, 0, m); // bras de la croix (est-ouest)
  k.box(0, -0.5, -depth / 2 - 2, width - 2, 21, 12, marble, 0, m); // bras nord-sud
  // Façade : registre inférieur (5 portails) + terrasse
  k.box(0, -0.5, -2.5, width, 13.5, 5, marble, 0, m);
  const portals = [-2, -1, 0, 1, 2].map((i) => i * (width / 5.2));
  for (const [i, px] of portals.entries()) {
    const big = i === 2;
    const w = big ? 7 : 5.6;
    const h = big ? 8.5 : 7.2;
    // colonnes de marbre polychrome
    for (const sx of [-1, 1]) k.cyl(px + (sx * (w + 0.8)) / 2, 0, 0.35, 0.32, h - 1, 0xc9a8a0, m, 6);
    // lunette dorée (mosaïque) derrière l'arc sombre
    k.prim('circle', px, h - 0.4, 0.02, w / 2, w / 2, 1, VEN.gold, 0, m);
    decal(k, m, px, (h - 0.4) / 2, 0.04, w - 0.6, h - 0.4, 0x3b2a2a);
    decal(k, m, px, h - 0.4 - w * 0.18, 0.05, w * 0.55, w * 0.3, VEN.gold);
  }
  // terrasse (balustrade) et les 4 chevaux de bronze au-dessus du portail central
  k.box(0, 13, 0.4, width, 0.8, 1.2, VEN.istria, 0, m);
  for (let i = 0; i < 4; i++) {
    const hx = -2.7 + i * 1.8;
    k.box(hx, 13.8, 0.4, 0.45, 0.9, 1.6, VEN.bronze, 0, m); // corps
    k.box(hx, 14.4, 1.25, 0.35, 0.9, 0.4, VEN.bronze, 0, m); // encolure
    k.box(hx, 15.1, 1.45, 0.3, 0.35, 0.6, VEN.bronze, 0, m); // tête
    for (const lz of [-0.55, 0.55]) k.box(hx, 13.8 - 0.9, 0.4 + lz, 0.18, 0.9, 0.18, VEN.bronze, 0, m);
  }
  // Registre supérieur : 5 arcs en accolade (lunettes dorées), fleurons et pinacles
  k.box(0, 13, -3, width - 2, 6.5, 3.6, marble, 0, m);
  for (const [i, px] of portals.entries()) {
    const r = i === 2 ? 3.8 : 3.0;
    k.prim('circle', px, 18.6, -1.15, r + 0.35, r + 0.35, 1, VEN.istria, 0, m);
    k.prim('circle', px, 18.6, -1.1, r, r, 1, i === 2 ? 0x2b4f9a : VEN.gold, 0, m); // centrale : ciel étoilé + lion
    if (i === 2) k.box(px, 18, -1.05, 1.6, 1.1, 0.2, VEN.gold, 0, m); // lion doré
    // couronnement en accolade (fleuron blanc) + statue
    k.prim('cone4', px, 18.6 + r + 1.1, -1.4, r * 0.85, 2.6, 0.6, VEN.istria, Math.PI / 4, m);
    k.cyl(px, 18.6 + r + 2.4, -1.4, 0.3, 1.2, VEN.istria, m, 6);
    // pinacles entre les arcs
    if (i < 4) {
      const qx = (px + portals[i + 1]) / 2;
      k.box(qx, 19.5, -1.4, 0.8, 2.5, 0.8, VEN.istria, 0, m);
      k.cone(qx, 22, -1.4, 0.55, 2.6, VEN.istria, m);
    }
  }
  for (const sx of [-1, 1]) {
    k.box((sx * width) / 2 - sx * 0.8, 13, -1.4, 1.6, 9, 1.6, VEN.istria, 0, m);
    k.cone((sx * width) / 2 - sx * 0.8, 22, -1.4, 1.0, 4, VEN.istria, m);
  }
  // Les 5 coupoles (plomb) sur tambours, lanternes à bulbe et croix dorées
  const domes: Array<[number, number, number]> = [
    [0, -9, 5.2], // ouest (au-dessus du narthex)
    [0, -20, 6.2], // centre
    [0, -31, 5.2], // est
    [-12.5, -20, 5.2], // nord
    [12.5, -20, 5.2], // sud
  ];
  for (const [dx, dz, r] of domes) {
    const y0 = 20.5;
    k.cyl(dx, y0, dz, r * 0.92, 2.6, marbleShade, m, 8);
    k.dome(dx, y0 + 2.6, dz, r, r * 1.35, VEN.lead, m);
    k.cyl(dx, y0 + 2.6 + r * 1.3, dz, 0.55, 1.4, VEN.lead, m, 6);
    k.prim('dome', dx, y0 + 4 + r * 1.3, dz, 0.9, 1.3, 0.9, VEN.lead, 0, m);
    k.box(dx, y0 + 5 + r * 1.3, dz, 0.16, 1.6, 0.16, VEN.gold, 0, m);
    k.box(dx, y0 + 6 + r * 1.3, dz, 0.9, 0.16, 0.16, VEN.gold, 0, m);
  }
}

// =====================================================================================
// Campanile
// =====================================================================================

export function campanile(k: PropKit): void {
  const [x, z] = VENISE.campanile;
  const s = 8.4;
  const shaftH = 34;
  k.box(x, -0.5, z, s + 1.2, 1.5, s + 1.2, VEN.istria); // socle (loggetta stylisée)
  k.box(x, 1, z, s, shaftH - 1, s, VEN.campanileBrick);
  // lésènes (bandes verticales en relief) : 3 par face
  for (const f of [0, 1, 2, 3]) {
    const m = placeY(x, 0, z, (f * Math.PI) / 2);
    for (const lx of [-2.7, 0, 2.7]) k.box(lx, 1, s / 2 + 0.1, 0.9, shaftH - 2.5, 0.25, 0x93392a, 0, m);
    // arcature sommitale
    k.box(0, shaftH - 1.6, s / 2 + 0.15, s, 0.6, 0.3, VEN.istria, 0, m);
  }
  // cella des cloches : piliers blancs d'angle, intérieur sombre, 4 baies par face
  const y0 = shaftH;
  k.box(x, y0, z, s + 0.6, 0.6, s + 0.6, VEN.istria);
  k.box(x, y0 + 0.6, z, s - 2.2, 5.4, s - 2.2, 0x2a2224);
  for (const [cx, cz] of [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ]) {
    k.box(x + (cx * (s - 1)) / 2, y0 + 0.6, z + (cz * (s - 1)) / 2, 1.1, 5.4, 1.1, VEN.istria);
  }
  for (const f of [0, 1, 2, 3]) {
    const m = placeY(x, 0, z, (f * Math.PI) / 2);
    for (const lx of [-1.6, 0, 1.6]) k.box(lx, y0 + 0.6, s / 2 - 0.4, 0.35, 5.4, 0.35, VEN.istria, 0, m);
    k.box(0, y0 + 4.9, s / 2 - 0.3, s, 1.1, 0.5, VEN.istria, 0, m);
  }
  // attique (lions en relief) puis flèche pyramidale verte et ange doré
  k.box(x, y0 + 6, z, s, 0.6, s, VEN.istria);
  k.box(x, y0 + 6.6, z, s - 0.6, 5, s - 0.6, 0xe4d6c0);
  for (const f of [0, 1, 2, 3]) {
    const m = placeY(x, 0, z, (f * Math.PI) / 2);
    decal(k, m, 0, y0 + 9, (s - 0.6) / 2 + 0.03, 2.2, 1.6, VEN.gold);
  }
  k.prim('cone4', x, y0 + 11.6 + 6.5, z, (s - 0.6) * 0.72, 13, (s - 0.6) * 0.72, VEN.copper, Math.PI / 4);
  const ay = y0 + 11.6 + 13;
  k.cyl(x, ay, z, 0.25, 1.2, VEN.gold, undefined, 6);
  k.cone(x, ay + 1.2, z, 0.5, 1.8, VEN.gold);
  k.prim('cone4', x, ay + 2.4, z, 0.25, 0.6, 0.25, VEN.gold);
  k.box(x, ay + 1.8, z, 2.2, 0.5, 0.15, VEN.gold); // ailes
}

// =====================================================================================
// Palais des Doges
// =====================================================================================

/** Une façade du palais (longueur `len`) dans le repère `m` (x le long, z vers l'extérieur, z = 0). */
function dogeFacade(k: PropKit, m: THREE.Matrix4, len: number, bigWindows: number[]): void {
  const half = len / 2;
  // Arcade du rez-de-chaussée : fond sombre en retrait, colonnes trapues, bandeau
  decal(k, m, 0, 3.0, -1.6, len, 6, 0x3a2f2c);
  for (let x = -half + 2; x <= half - 1.9; x += 4) {
    k.cyl(x, 0, -0.4, 0.5, 4.6, VEN.istria, m, 6);
    k.box(x, 4.5, -0.4, 1.4, 0.5, 1.4, VEN.istria, 0, m); // chapiteau
  }
  k.box(0, 5.0, -0.6, len, 2.3, 1.2, VEN.istria, 0, m);
  for (let x = -half + 4; x <= half - 3.9; x += 4) decal(k, m, x, 5.0, 0.01, 2.6, 1.3, 0x3a2f2c, Math.PI / 4); // arcs
  // Loggia : colonnettes serrées, quadrilobes
  decal(k, m, 0, 9.2, -1.4, len, 4.6, 0x3a2f2c);
  for (let x = -half + 1; x <= half - 0.9; x += 2) k.cyl(x, 7.3, -0.3, 0.22, 3.4, VEN.istria, m, 6);
  k.box(0, 7.0, 0, len, 0.45, 0.9, VEN.istria, 0, m); // balustrade
  k.box(0, 10.6, -0.3, len, 1.7, 0.8, VEN.istria, 0, m);
  for (let x = -half + 2; x <= half - 1.9; x += 2) k.prim('circle', x, 11.45, 0.12, 0.45, 0.45, 1, 0x3a2f2c, 0, m);
  // Mur rose à losanges blancs
  k.box(0, 12.3, -1.2, len, 9, 2.4, VEN.dogePink, 0, m);
  for (let row = 0; row < 6; row++) {
    const y = 13.2 + row * 1.35;
    const off = row % 2 === 0 ? 0 : 0.9;
    for (let x = -half + 0.9 + off; x <= half - 0.9; x += 1.8) decal(k, m, x, y, 0.02, 0.6, 0.6, 0xf7efe6, Math.PI / 4);
  }
  // Grandes fenêtres en ogive
  for (const wx of bigWindows) gothicWindow(k, m, wx, 14.2, 0.05, 1.9, 3.6);
  // Corniche et merlons
  k.box(0, 21.2, -1.0, len + 0.4, 0.5, 2.8, VEN.istria, 0, m);
  for (let x = -half + 0.8; x <= half - 0.7; x += 1.6) {
    k.box(x, 21.7, 0.1, 0.5, 0.8, 0.3, VEN.istria, 0, m);
    k.prim('cone4', x, 22.75, 0.1, 0.36, 0.5, 0.22, VEN.istria, Math.PI / 4, m);
  }
}

export function dogePalace(k: PropKit): void {
  const d = VENISE.doge;
  const lenW = d.z1 - d.z0;
  const lenS = d.x1 - d.x0;
  // volume + toit de plomb
  k.box((d.x0 + d.x1) / 2 + 1, -0.5, (d.z0 + d.z1) / 2 - 1, lenS - 2, 22, lenW - 2, VEN.dogePink);
  k.box((d.x0 + d.x1) / 2 + 1, 21.5, (d.z0 + d.z1) / 2 - 1, lenS - 4, 1.5, lenW - 4, 0x7d7f80);
  // façade ouest (Piazzetta) et façade sud (Riva)
  dogeFacade(k, placeY(d.x0, 0, (d.z0 + d.z1) / 2, -Math.PI / 2), lenW, [-24, -14, -4, 8, 18, 26]);
  dogeFacade(k, placeY((d.x0 + d.x1) / 2, 0, d.z1, 0), lenS, [-14, -6, 4, 13]);
  // balcon central (façade sud) blanc à pinacles
  const ms = placeY((d.x0 + d.x1) / 2, 0, d.z1, 0);
  k.box(-1, 13.4, 0.5, 5, 0.5, 1.2, VEN.istria, 0, ms);
  k.box(-1, 13.9, 0.2, 4, 7, 0.4, VEN.istria, 0, ms);
  k.cone(-1, 20.9, 0.2, 0.9, 3, VEN.istria, ms);
  // Porta della Carta : jonction avec la basilique
  k.box(d.x0 + 4, -0.5, d.z0 - 3, 5, 18, 6, VEN.istria);
  k.cone(d.x0 + 4, 17.5, d.z0 - 3, 1.6, 4, VEN.istria);
}

// =====================================================================================
// Marciana, Procuratie, molo
// =====================================================================================

/** Bâtiment à arcades superposées (Procuratie, Marciana) : façade vers +z local. */
export function arcadeBuilding(k: PropKit, m: THREE.Matrix4, len: number, depth: number, levels: number, statues: boolean, lit = false): void {
  const lh = 4.6;
  const h = levels * lh + 1;
  const half = len / 2;
  k.box(0, -0.5, -depth / 2, len, h + 0.5, depth, 0xeee2cc, 0, m);
  for (let lv = 0; lv < levels; lv++) {
    const y = lv * lh;
    const ground = lv === 0;
    for (let x = -half + 2; x <= half - 1.9; x += 3.6) {
      // soir de fête : deux fenêtres sur trois allumées
      const glass = ground ? 0x463a35 : lit && (Math.round(x / 3.6) + lv * 2 + 99) % 3 ? 0xffd27a : VEN.window;
      decal(k, m, x, y + (ground ? 2.1 : 2.4), 0.02, ground ? 2.6 : 1.5, ground ? 4.2 : 2.6, glass);
      const rr = ground ? 1.3 : 0.75;
      decal(k, m, x, y + (ground ? 4.2 : 3.7), 0.01, rr * Math.SQRT2, rr * Math.SQRT2, glass, Math.PI / 4);
    }
    k.box(0, y + lh - 0.35, 0.15, len, 0.35, 0.4, VEN.istria, 0, m); // corniche d'étage
  }
  k.box(0, h - 0.5, 0.15, len, 0.9, 0.6, VEN.istria, 0, m); // balustrade
  if (statues) for (let x = -half + 1.8; x <= half; x += 3.6) k.prim('cone4', x, h + 1.1, 0.1, 0.32, 1.6, 0.32, VEN.istria, Math.PI / 4, m);
}

export function piazzaBuildings(k: PropKit, lit = false): void {
  const p = VENISE.piazza;
  // Procuratie Vecchie (nord) et Nuove (sud), face à la place
  arcadeBuilding(k, placeY((p.x0 + 96) / 2, 0, p.z0 + 16 - 0.01, 0), 96 - p.x0, 14, 3, false, lit);
  arcadeBuilding(k, placeY((p.x0 + 44) / 2, 0, p.z1 - 18, Math.PI), 44 - p.x0, 14, 3, false, lit);
  // Ala Napoleonica (fond ouest) : deux ailes et un passage couvert au-dessus de la piste
  for (const sz of [-1, 1]) arcadeBuilding(k, placeY(p.x0 - 1, 0, sz * 24, Math.PI / 2), 22, 10, 3, true, lit);
  k.box(p.x0 - 6, 8.4, 0, 10, 6.2, 27, 0xeee2cc);
  k.box(p.x0 - 6, 8.2, 0, 10.4, 0.4, 27.4, VEN.istria);
  k.prim('plane', p.x0 - 0.98, 11.4, 0, 3, 3, 1, VEN.window, Math.PI / 2);
  // Marciana (face à la Piazzetta, vers +x)
  const lb = VENISE.library;
  arcadeBuilding(k, placeY(lb.x1, 0, (lb.z0 + lb.z1) / 2, Math.PI / 2), lb.z1 - lb.z0, lb.x1 - lb.x0, 2, true, lit);
  // Colonnes de Saint-Marc (lion ailé) et Saint-Théodore
  for (const [i, [cx, cz]] of VENISE.columns.entries()) {
    k.box(cx, -0.5, cz, 3, 1.6, 3, VEN.istria);
    k.prim('box', cx, 1.6, cz, 2.2, 0.8, 2.2, VEN.istriaShade, Math.PI / 4);
    k.cyl(cx, 1.6, cz, 0.85, 13, i === 0 ? 0x9b8f8c : 0xb39c96, undefined, 8);
    k.box(cx, 14.6, cz, 2.0, 1.0, 2.0, VEN.istria);
    if (i === 0) {
      k.box(cx, 15.6, cz, 1.0, 1.2, 2.4, VEN.bronze); // lion
      k.box(cx, 16.4, cz + 1.0, 0.9, 1.2, 0.9, VEN.bronze);
      for (const sx of [-1, 1]) k.prim('cone4', cx + sx * 0.9, 17.2, cz - 0.2, 0.7, 1.8, 0.15, VEN.bronze, 0, undefined, 0, sx * 0.6);
    } else {
      k.cyl(cx, 15.6, cz, 0.45, 2.2, VEN.istria, undefined, 6); // saint Théodore et son crocodile
      k.prim('dome', cx, 17.8, cz, 0.4, 0.5, 0.4, VEN.istria);
      k.box(cx, 15.6, cz + 0.4, 0.5, 0.4, 2.2, 0x6f8a5a);
    }
  }
}

// =====================================================================================
// Pont des Soupirs, prisons
// =====================================================================================

export function bridgeOfSighs(k: PropKit, rioX: number): void {
  const pr = VENISE.prisons;
  // Prisons (pierre d'Istrie, fenêtres grillagées)
  const m = placeY((pr.x0 + pr.x1) / 2, 0, pr.z1, 0);
  k.box((pr.x0 + pr.x1) / 2, -0.5, (pr.z0 + pr.z1) / 2, pr.x1 - pr.x0, 16, pr.z1 - pr.z0, 0xd9d0bf);
  for (let lv = 0; lv < 3; lv++) {
    for (let x = -13; x <= 13; x += 4.3) {
      decal(k, m, x, 3 + lv * 4.4, 0.03, 1.4, 2.0, VEN.window);
      for (const gx of [-0.35, 0, 0.35]) decal(k, m, x + gx, 3 + lv * 4.4, 0.05, 0.08, 2.0, 0x9a9a9a);
    }
  }
  k.box((pr.x0 + pr.x1) / 2, 15.5, (pr.z0 + pr.z1) / 2, pr.x1 - pr.x0 + 0.6, 0.7, pr.z1 - pr.z0 + 0.6, VEN.istria);
  // Pont couvert, en arc, au-dessus du rio
  const zc = 66;
  const x0 = VENISE.doge.x1 - 1;
  const x1 = pr.x0 + 1;
  const xm = (x0 + x1) / 2;
  const mb = placeY(xm, 0, zc, 0);
  k.box(0, 7.5, 0, x1 - x0, 4.6, 4.4, VEN.istria, 0, mb);
  k.prim('cyl8', 0, 12.1, 0, 2.2, x1 - x0, 1.0, VEN.istria, 0, mb, 0, Math.PI / 2); // toit bombé
  k.gable(mb, 0, 12.6, 2.25, 6, 1.6, 0.5, VEN.istria);
  for (const sx of [-1, 1]) {
    gothicWindow(k, mb, sx * 2.6, 9, 2.23, 1.2, 1.4, VEN.istriaShade);
    for (const gx of [-0.3, 0, 0.3]) decal(k, mb, sx * 2.6 + gx, 9.8, 2.26, 0.07, 1.6, 0xb0b0b0);
  }
  // arc inférieur
  for (let i = 0; i < 6; i++) {
    const a0 = Math.PI * (i / 6);
    const a1 = Math.PI * ((i + 1) / 6);
    const r = (x1 - x0) / 2;
    k.beam(new THREE.Vector3(xm - r * Math.cos(a0), 7.6 - r * 0.35 * Math.sin(a0) + 0.0, zc + 2.3), new THREE.Vector3(xm - r * Math.cos(a1), 7.6 - r * 0.35 * Math.sin(a1), zc + 2.3), 0.5, VEN.istria);
  }
  void rioX;
}

// =====================================================================================
// Salute, San Giorgio Maggiore (silhouettes lointaines sur l'eau)
// =====================================================================================

export function salute(k: PropKit): void {
  const [x, z] = VENISE.salute;
  k.box(x, -1, z, 60, 1.4, 40, VEN.quay); // pointe de terre
  k.cyl(x, 0, z, 15, 14, 0xf0eadc, undefined, 8);
  // volutes (« orecchioni ») autour du tambour
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    k.prim('dome', x + Math.cos(a) * 14.5, 13.5, z + Math.sin(a) * 14.5, 2.2, 3.2, 2.2, VEN.istria);
    k.cone(x + Math.cos(a) * 15, 14, z + Math.sin(a) * 15, 0.6, 3.6, VEN.istria);
  }
  k.cyl(x, 14, z, 12.5, 5, 0xf0eadc, undefined, 8);
  k.dome(x, 19, z, 13, 13, 0xc9cdcc);
  k.cyl(x, 31.5, z, 2.4, 4, VEN.istria, undefined, 8);
  k.dome(x, 35.5, z, 2.6, 3, 0xc9cdcc);
  k.cone(x, 38, z, 0.6, 3.2, VEN.istria);
  // petite coupole et deux campaniles à l'arrière (sud)
  k.cyl(x + 6, 0, z + 22, 8, 16, 0xf0eadc, undefined, 8);
  k.dome(x + 6, 16, z + 22, 7, 7.5, 0xc9cdcc);
  for (const sx of [-1, 1]) {
    k.box(x + 6 + sx * 9, 0, z + 29, 3, 24, 3, 0xf0eadc);
    k.cone(x + 6 + sx * 9, 24, z + 29, 1.8, 4, 0xc9cdcc);
  }
  // portail classique face au canal (nord)
  const m = placeY(x, 0, z - 14.6, Math.PI);
  k.box(0, 0, 0, 10, 14, 1.4, VEN.istria, 0, m);
  k.gable(m, 0, 14, 0.2, 10.4, 3, 1.6, VEN.istria);
  for (const sx of [-1.5, -0.5, 0.5, 1.5]) k.cyl(sx * 3, 0, 1, 0.45, 13, VEN.white, m, 6);
}

export function sanGiorgio(k: PropKit): void {
  const [x, z] = VENISE.sanGiorgio;
  k.box(x + 10, -1, z + 10, 110, 1.6, 54, VEN.quay); // île
  // église : façade palladienne blanche (vers le nord, −z)
  const m = placeY(x, 0, z - 12, Math.PI);
  k.box(x, 0, z + 6, 22, 20, 36, 0xf1ebe0);
  k.box(0, 0, 0, 30, 14, 1.5, VEN.white, 0, m);
  k.gable(m, 0, 14, 0.2, 30.6, 3.5, 1.6, VEN.white);
  k.box(0, 14, 0.2, 14, 7, 1.4, VEN.white, 0, m);
  k.gable(m, 0, 21, 0.4, 14.6, 3.2, 1.6, VEN.white);
  for (const sx of [-1.5, -0.5, 0.5, 1.5]) k.cyl(sx * 3.4, 0, 1.1, 0.6, 20.5, VEN.white, m, 6);
  decal(k, m, 0, 4, 0.8, 2.8, 5, VEN.window);
  k.cyl(x, 20, z + 14, 6, 4, 0xf1ebe0, undefined, 8);
  k.dome(x, 24, z + 14, 6.4, 7, 0xb9bdbb);
  k.cone(x, 31, z + 14, 0.5, 3, VEN.istria);
  // campanile (brique claire, flèche conique verte)
  const cx = x + 22;
  const cz = z + 24;
  k.box(cx, 0, cz, 6, 34, 6, 0xd99a7c);
  k.box(cx, 34, cz, 6.6, 5, 6.6, VEN.istria);
  k.box(cx, 34.6, cz, 4.4, 3.8, 6.8, 0x2a2224);
  k.box(cx, 34.6, cz, 6.8, 3.8, 4.4, 0x2a2224);
  k.cone(cx, 39, cz, 3.3, 10, VEN.copper);
  k.cone(cx, 49, cz, 0.4, 1.5, VEN.gold);
  // couvent (ailes basses)
  k.box(x + 30, 0, z + 2, 24, 10, 14, 0xe8d7bf);
  k.box(x - 22, 0, z + 6, 18, 9, 20, 0xe3c7a6);
}

// =====================================================================================
// Petit centre : puits de campiello, sottoportego
// =====================================================================================

export function wellHead(k: PropKit, x: number, y: number, z: number): void {
  k.box(x, y, z, 4.4, 0.25, 4.4, VEN.istriaShade); // marche
  k.cyl(x, y + 0.25, z, 1.35, 1.1, VEN.istria, undefined, 8);
  k.cyl(x, y + 1.0, z, 1.45, 0.25, VEN.istriaShade, undefined, 8);
  k.cyl(x, y + 1.25, z, 0.95, 0.04, 0x16302f, undefined, 8); // bouche sombre
  // carved band (lion) and iron arch
  k.box(x, y + 0.5, z + 1.3, 1.0, 0.5, 0.12, VEN.gold);
  for (const sx of [-1, 1]) k.box(x + sx * 1.1, y + 1.25, z, 0.1, 1.6, 0.1, 0x2b2b2e);
  k.box(x, y + 2.8, z, 2.3, 0.1, 0.1, 0x2b2b2e);
}

/** Sottoportego : passage couvert au-dessus de la calle (axe x, largeur `w`). */
export function sottoportego(k: PropKit, x: number, z: number, y: number, w: number, color: number): void {
  const m = placeY(x, y, z, 0);
  const len = 10;
  for (const sz of [-1, 1]) k.box(0, -1.2, sz * (w / 2 + 3), len, 14.2, 6, color, 0, m);
  k.box(0, 4.6, 0, len, 8.4, w + 0.2, color, 0, m);
  k.box(0, 4.4, 0, len + 0.2, 0.3, w + 0.4, VEN.istria, 0, m); // linteau
  k.box(0, 4.3, 0, len - 0.2, 0.12, w, 0x3a3030, 0, m); // plafond à poutres sombres
  for (const sx of [-1, 1]) {
    const mm = placeY(x + (sx * len) / 2, y, z, sx > 0 ? Math.PI / 2 : -Math.PI / 2);
    gothicWindow(k, mm, 0, 7, 0.02, 1.4, 2.2);
    gothicWindow(k, mm, -w / 2 - 2.5, 7, 0.02, 1.1, 2.0);
    gothicWindow(k, mm, w / 2 + 2.5, 7, 0.02, 1.1, 2.0);
    // nizioleto (plaque de rue peinte)
    decal(k, mm, -w / 2 - 0.9, 3.2, 0.03, 1.4, 0.5, VEN.white);
    decal(k, mm, -w / 2 - 0.9, 3.2, 0.04, 1.0, 0.12, VEN.black);
  }
  k.prim('cone4', 0, 13 + 0.9, 0, 6.4, 1.8, w * 0.9 + 6, VEN.roofTile, Math.PI / 4, m);
  tmp.identity();
}
