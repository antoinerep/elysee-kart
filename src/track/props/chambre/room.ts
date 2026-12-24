/**
 * La Chambre — la pièce et les meubles : parquet, papier peint, fenêtre, porte, tapis-circuit, bureau, lit et
 * tête de lit, lit-tiroir (creux : le passage secret file dessous), étagère couchée. Un seul lot, sans ombre portée.
 */
import * as THREE from 'three';
import { mulberry32 } from '../../TrackBuilder';
import { CH, PropKit, UP, V, addGeo, roundedSlab } from './kit';
import { BED, BED_Y, DESK, DESK_Y, DRAWER, DRAWER_UNDER_Y, DRAWER_Y, FLOOR_Z, ROOM, ROOM_H, SECRET, SHELF, SHELF_Y } from './layout';

/** Retrait des dessus de meubles sous le ruban de piste (évite le scintillement). */
const UNDER = 0.16;
export const FLOOR_Y = -0.2;
/** Tapis-circuit : ellipse (centre, demi-axes). */
export const RUG = { x: -120, z: 48, rx: 66, rz: 97 } as const;

const rect = (kit: PropKit, x0: number, x1: number, z0: number, z1: number, y: number, c: number): void => kit.quad(V(x0, y, z0), V(x1, y, z0), V(x1, y, z1), V(x0, y, z1), c, UP);

/** Disque ou ellipse à plat. */
export function disc(kit: PropKit, x: number, y: number, z: number, rx: number, rz: number, c: number, n = 28): void {
  const col = new THREE.Color(c);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const b = ((i + 1) / n) * Math.PI * 2;
    kit.batch.tri(V(x, y, z), V(x + Math.cos(a) * rx, y, z + Math.sin(a) * rz), V(x + Math.cos(b) * rx, y, z + Math.sin(b) * rz), col, UP);
  }
}

function shell(kit: PropKit, flat: PropKit, lit: PropKit, night: boolean): void {
  // Parquet : lames de 9 m, joints décalés
  const W = 9.75;
  const tones = [CH.parquetA, CH.parquetB, CH.parquetC];
  const rnd = mulberry32(12);
  for (let x = ROOM.x0, i = 0; x < ROOM.x1 - 0.1; x += W, i++) {
    let z = ROOM.z0;
    let last = i % 3;
    while (z < ROOM.z1) {
      const e = Math.min(ROOM.z1, z + 38 + rnd() * 44);
      last = (last + 1 + Math.floor(rnd() * 2)) % 3;
      rect(kit, x, x + W, z, e, FLOOR_Y, tones[last]);
      z = e;
    }
  }
  // Murs : papier peint à rayures, frise, plinthe
  const wall = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number): void => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.round(len / 13);
    const f = V(nx, 0, nz);
    const P = (u: number, y: number, o = 0): THREE.Vector3 => V(ax + ((bx - ax) * u) / n + nx * o, y, az + ((bz - az) * u) / n + nz * o);
    for (let i = 0; i < n; i++) flat.quad(P(i, FLOOR_Y), P(i + 1, FLOOR_Y), P(i + 1, ROOM_H), P(i, ROOM_H), i % 2 ? CH.wallB : CH.wallA, f);
    kit.quad(P(0, FLOOR_Y, 1), P(n, FLOOR_Y, 1), P(n, 7, 1), P(0, 7, 1), CH.skirting, f);
    kit.quad(P(0, 7, 1), P(n, 7, 1), P(n, 7, 0), P(0, 7, 0), CH.frameShade, UP);
    flat.quad(P(0, 88, 0.3), P(n, 88, 0.3), P(n, 97, 0.3), P(0, 97, 0.3), CH.frieze, f);
    // Frise : petites urnes en papier découpé, bulletin dans la fente
    for (let i = 1; i < n; i += 2) {
      const c = [CH.red, CH.blue, CH.green][i % 3];
      kit.quad(P(i - 0.22, 89.5, 0.6), P(i + 0.22, 89.5, 0.6), P(i + 0.22, 93, 0.6), P(i - 0.22, 93, 0.6), c, f);
      kit.quad(P(i - 0.1, 93, 0.6), P(i + 0.1, 93, 0.6), P(i + 0.1, 95.6, 0.6), P(i - 0.1, 95.6, 0.6), CH.white, f);
    }
  };
  wall(ROOM.x0, ROOM.z0, ROOM.x1, ROOM.z0, 0, 1);
  wall(ROOM.x1, ROOM.z0, ROOM.x1, ROOM.z1, -1, 0);
  wall(ROOM.x1, ROOM.z1, ROOM.x0, ROOM.z1, 0, -1);
  wall(ROOM.x0, ROOM.z1, ROOM.x0, ROOM.z0, 1, 0);
  flat.quad(V(ROOM.x0, ROOM_H, ROOM.z0), V(ROOM.x1, ROOM_H, ROOM.z0), V(ROOM.x1, ROOM_H, ROOM.z1), V(ROOM.x0, ROOM_H, ROOM.z1), CH.ceiling, V(0, -1, 0));

  // Fenêtre (mur sud, face au départ) : ciel de fin d'après-midi, toits, croisillons, rideaux
  {
    const z = ROOM.z1 - 0.6;
    const x = -100;
    const f = V(0, 0, -1);
    const pane = (x0: number, x1: number, y0: number, y1: number, c: number, o = 0): void => lit.quad(V(x0, y0, z - o), V(x1, y0, z - o), V(x1, y1, z - o), V(x0, y1, z - o), c, f);
    const sky = night ? [0x3f5aa6, 0x2f478f, 0x243877, 0x1a2a60, 0x13204c] : [0xffc37a, 0xffd596, 0xffe6b4, 0xcfe9f7, 0x9fd6f5];
    sky.forEach((c, i) => pane(x - 34, x + 34, 34 + i * 10.5, 34 + (i + 1) * 10.5, c));
    const sun = new THREE.Color(night ? 0xe9f0ff : 0xfff6cf);
    const sy = night ? 73 : 54;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const b = ((i + 1) / 16) * Math.PI * 2;
      lit.batch.tri(V(x + 14, sy, z - 0.2), V(x + 14 + Math.cos(a) * 7, sy + Math.sin(a) * 7, z - 0.2), V(x + 14 + Math.cos(b) * 7, sy + Math.sin(b) * 7, z - 0.2), sun, f);
    }
    const roofs = [9, 13, 7, 15, 10, 17, 8, 12, 14, 9];
    roofs.forEach((h, i) => {
      pane(x - 34 + i * 6.8, x - 34 + (i + 1) * 6.8, 34, 34 + h, night ? (i % 2 ? 0x223062 : 0x1b2754) : i % 2 ? 0x7f8fb8 : 0x6f7fab, 0.4);
      if (night) pane(x - 34.2 + i * 6.8, x - 33.8 + (i + 1) * 6.8, 33.4 + h, 34.8 + h, 0xe6eeff, 0.45); // neige sur les toits
      pane(x - 32 + i * 6.8, x - 30 + i * 6.8, 34 + h * 0.4, 34 + h * 0.4 + 2, 0xffe08a, 0.5);
    });
    kit.box(x, 30, z - 2, 76, 4, 5, CH.skirting);
    kit.box(x, 86, z - 1, 74, 3.5, 2.5, CH.skirting);
    for (const s of [-35.5, 0, 35.5]) kit.box(x + s, 34, z - 1, 3, 52, 2, CH.skirting);
    kit.box(x, 60, z - 1, 70, 2.4, 2, CH.skirting);
    kit.beam(V(x - 52, 92, z - 5), V(x + 52, 92, z - 5), 1.6, CH.yellow, true);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) kit.prim('cyl8', x + s * (48 - i * 4.2), 58, z - 5, 2.5, 68, 2.5, i % 2 ? CH.quiltRed : 0xff8f7a);
  }
  // Porte entrouverte (mur ouest) : le couloir est allumé, les parents ne sont pas loin
  {
    const x = ROOM.x0 + 0.6;
    kit.box(x, 0, -10, 1.6, 104, 58, CH.skirting);
    lit.quad(V(x + 0.9, 0, 15), V(x + 0.9, 0, -35), V(x + 0.9, 98, -35), V(x + 0.9, 98, 15), 0xffe9a8, V(1, 0, 0));
    const m = new THREE.Matrix4().makeRotationY(0.32).setPosition(x + 1, 0, -35);
    kit.box(0, 0.5, 25, 2, 97, 50, 0xfdfaf2, 0, m);
    for (const [y, h] of [[10, 34], [54, 36]] as const) kit.box(1.1, y, 25, 0.5, h, 34, 0xdfe9f2, 0, m);
    kit.prim('dome', 2.4, 47, 45, 2.6, 2.6, 2.6, CH.gold, 0, m, 0, -Math.PI / 2);
  }
}

function rug(kit: PropKit): void {
  const { x, z, rx, rz } = RUG;
  // Franges
  for (let i = 0; i < 84; i++) {
    const a = (i / 84) * Math.PI * 2;
    kit.box(x + Math.cos(a) * (rx + 1), FLOOR_Y, z + Math.sin(a) * (rz + 1), 1.1, 0.1, 4, CH.rugCream, Math.atan2(Math.cos(a) / rx, Math.sin(a) / rz));
  }
  disc(kit, x, -0.14, z, rx, rz, CH.rugCream, 48);
  disc(kit, x, -0.12, z, rx - 3, rz - 3, CH.rugCoral, 48);
  disc(kit, x, -0.1, z, rx - 7, rz - 7, CH.rug, 48);
  // Ville imprimée au centre : mare, square, petites rues
  disc(kit, x - 5, -0.07, 72, 9, 13, CH.rugWater, 20);
  disc(kit, x - 5, -0.05, 72, 3.4, 5, CH.rugDark, 14);
  for (let i = 0; i < 6; i++) rect(kit, x - 13 + (i % 2) * 12, x - 5 + (i % 2) * 12, 2 + i * 9, 8 + i * 9, -0.07, i % 3 === 0 ? CH.rugDark : i % 3 === 1 ? 0x86cf7a : CH.rugDark);
  // Passage piéton imprimé avant le demi-tour
  for (let i = 0; i < 7; i++) rect(kit, -107 + i * 2.1, -105.9 + i * 2.1, 84, 88, 0.05, CH.white);
}

function desk(kit: PropKit): void {
  addGeo(kit, roundedSlab(DESK.x0, DESK.x1, DESK.z0, DESK.z1, DESK_Y - 3, DESK_Y - UNDER, [5, 5, 5, 5]), CH.desk, [0, 0, 0]);
  // Veines du bois sur le plateau
  for (let i = 0; i < 10; i++) rect(kit, DESK.x0 + 8, DESK.x1 - 6 - (i % 3) * 20, DESK.z0 + 4 + i * 6.7, DESK.z0 + 4.8 + i * 6.7, DESK_Y - UNDER + 0.03, i % 2 ? CH.deskLight : CH.deskDark);
  for (const x of [DESK.x0 + 6, DESK.x1 - 5]) for (const z of [DESK.z0 + 5, DESK.z1 - 5]) kit.box(x, FLOOR_Y, z, 5, DESK_Y - 3, 5, CH.deskDark);
  // Caisson à tiroirs, côté est : visible pendant le vol
  kit.box(-26, FLOOR_Y, -110, 36, DESK_Y - 2.8, 56, CH.deskDark);
  for (let i = 0; i < 3; i++) {
    kit.box(-7.8, 0.6 + i * 2.8, -110, 0.7, 2.3, 50, CH.deskLight);
    kit.box(-7.2, 1.5 + i * 2.8, -110, 0.8, 0.5, 9, CH.gold);
  }
  // Chant du plateau, face au lit : bande claire pour lire le bord
  kit.quad(V(DESK.x1 + 0.05, DESK_Y - 1.2, -139), V(DESK.x1 + 0.05, DESK_Y - 1.2, -81), V(DESK.x1 + 0.05, DESK_Y - 0.2, -81), V(DESK.x1 + 0.05, DESK_Y - 0.2, -139), CH.gold, V(1, 0, 0));
}

function bed(kit: PropKit): void {
  const { x0, x1, z0, z1 } = BED;
  addGeo(kit, roundedSlab(x0 + 1, x1, z0, z1, 3, BED_Y - UNDER, [4, 4, 4, 4]), CH.duvet, [0, 0, 0]);
  kit.box((x0 + x1) / 2, 1.4, (z0 + z1) / 2, x1 - x0 - 4, 2, z1 - z0 - 3, CH.frame);
  for (const x of [x0 + 5, x1 - 5]) for (const z of [z0 + 5, z1 - 4]) kit.cyl(x, FLOOR_Y, z, 2.2, 2.2, CH.frameShade);
  // Pois du couvre-lit
  for (let i = 0; i < 17; i++) for (let j = 0; j < 9; j++) disc(kit, x0 + 7 + i * 8 + (j % 2) * 4, BED_Y - UNDER + 0.03, z0 + 5 + j * 8, 1.3, 1.3, (i + j) % 5 === 0 ? CH.quiltWhite : CH.duvetLight, 8);
  // Pan de couverture qui pend face au bureau : gros carreaux rouges et blancs, la cible du vol
  const f = V(-1, 0, 0);
  const cell = 5.2;
  const nz = Math.round((z1 - z0 - 8) / cell);
  for (let i = 0; i < nz; i++)
    for (let j = 0; j < 2; j++) {
      const za = z0 + 4 + i * cell;
      const wob = (k: number): number => x0 - 0.1 - 0.5 * Math.sin(k * 1.3);
      const y1 = BED_Y - UNDER - j * 3.4;
      const y0 = y1 - 3.4 - (j === 1 ? 0.5 * Math.sin(i * 1.7) : 0);
      kit.quad(V(wob(i), y0, za), V(wob(i + 1), y0, za + cell), V(wob(i + 1), y1, za + cell), V(wob(i), y1, za), (i + j) % 2 ? CH.quiltRed : i % 4 === 0 ? CH.quiltPink : CH.quiltWhite, f);
    }
  // Tête de lit : planche découpée en hémicycle, barreaux
  const hx = x1 + 4;
  kit.box(hx, FLOOR_Y, (z0 + z1) / 2, 4, 22, z1 - z0 + 4, 0xffe9a8);
  addGeo(kit, new THREE.CylinderGeometry(30, 30, 4, 24, 1, false, 0, Math.PI), 0xffe9a8, [hx, 21.6, (z0 + z1) / 2], [0, 0, Math.PI / 2]);
  for (let r = 0; r < 3; r++)
    for (let i = 0; i < 7 + r * 2; i++) {
      const a = Math.PI * ((i + 0.5) / (7 + r * 2));
      const d = 11 + r * 6.5;
      addGeo(kit, new THREE.CylinderGeometry(1.7, 1.7, 0.8, 8), [CH.red, CH.orange, CH.yellow, CH.green, CH.blue, CH.purple][Math.min(5, Math.floor((i / (7 + r * 2)) * 6))], [hx - 2.2, 22 + Math.sin(a) * d, (z0 + z1) / 2 + Math.cos(a) * d], [0, 0, Math.PI / 2]);
    }
}

function drawer(kit: PropKit): void {
  const { x0, x1, z0, z1 } = DRAWER;
  // Matelas mince posé sur un sommier : dessus rayé, dessous sombre
  addGeo(kit, roundedSlab(x0, x1, z0 + 0.4, z1, DRAWER_UNDER_Y + 0.02, DRAWER_Y - UNDER, [0, 0, 18, 18]), CH.sheetA, [0, 0, 0]);
  addGeo(kit, roundedSlab(x0 + 0.5, x1 - 0.5, z0 + 1, z1 - 0.5, DRAWER_UNDER_Y - 0.12, DRAWER_UNDER_Y, [0, 0, 18, 18]), CH.darkRoof, [0, 0, 0]);
  for (let z = z0 + 4; z < z1 - 20; z += 9) rect(kit, x0 + 1, x1 - 1, z, z + 4, DRAWER_Y - UNDER + 0.03, CH.sheetB);
  // Sol sombre et poussiéreux
  addGeo(kit, roundedSlab(x0 + 1, x1 - 1, z0 + 2, z1 - 1, FLOOR_Y + 0.02, FLOOR_Y + 0.09, [0, 0, 18, 18]), CH.darkFloor, [0, 0, 0]);
  for (let x = x0 + 8; x < x1 - 20; x += 18) rect(kit, x, x + 8, z0 + 3, z1 - 20, FLOOR_Y + 0.12, CH.darkFloorB);
  // Pieds à roulettes
  for (const [x, z] of [[x0 + 4, 40], [x1 - 4, 40], [x1 - 4, -20], [x0 + 4, -60], [100, z1 - 4], [62, z1 - 4]] as const) {
    kit.cyl(x, 1.4, z, 1.1, 4.2, CH.frameShade);
    addGeo(kit, new THREE.CylinderGeometry(1.4, 1.4, 1.4, 10), CH.black, [x, 1.2, z], [0, 0, Math.PI / 2]);
  }
  // Volant de drap qui pend tout autour, sauf devant l'entrée et la sortie : la fente sombre reste visible dessous
  const edge: THREE.Vector3[] = [];
  const arcTo = (cx: number, cz: number, a0: number, a1: number): void => {
    for (let i = 0; i <= 8; i++) {
      const a = a0 + ((a1 - a0) * i) / 8;
      edge.push(V(cx + Math.cos(a) * 18, 0, cz + Math.sin(a) * 18));
    }
  };
  for (let z = z0 + 2; z < z1 - 18; z += 4) edge.push(V(x1, 0, z));
  arcTo(x1 - 18, z1 - 18, 0, Math.PI / 2);
  for (let x = x1 - 22; x > x0 + 18; x -= 4) edge.push(V(x, 0, z1));
  arcTo(x0 + 18, z1 - 18, Math.PI / 2, Math.PI);
  for (let z = z1 - 22; z > z0; z -= 4) edge.push(V(x0, 0, z));
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const open = (p: THREE.Vector3): boolean => Math.hypot(p.x - SECRET.from[0] + 5, p.z - SECRET.from[1]) < 10.5 || Math.hypot(p.x - SECRET.to[0], p.z - SECRET.to[1] - 5) < 15;
  for (let i = 0; i < edge.length - 1; i++) {
    const a = edge[i];
    const b = edge[i + 1];
    const n = V((a.x + b.x) / 2 - cx, 0, (a.z + b.z) / 2 - cz);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const low = open(mid) ? DRAWER_UNDER_Y - 0.1 : 3.1 + (i % 2) * 0.5;
    const o = n.clone().normalize().multiplyScalar(0.25);
    kit.quad(V(a.x + o.x, low, a.z + o.z), V(b.x + o.x, low, b.z + o.z), V(b.x + o.x, DRAWER_Y - 0.1, b.z + o.z), V(a.x + o.x, DRAWER_Y - 0.1, a.z + o.z), i % 2 ? CH.quiltWhite : CH.sheetB, n);
  }
}

function shelf(kit: PropKit): void {
  const { x0, x1, z0, z1 } = SHELF;
  kit.box((x0 + x1) / 2, FLOOR_Y, (z0 + z1) / 2, x1 - x0, SHELF_Y - UNDER - FLOOR_Y, z1 - z0, CH.shelf);
  for (const z of [z0, z1]) kit.box((x0 + x1) / 2, FLOOR_Y, z, x1 - x0, SHELF_Y + 0.3 - FLOOR_Y, 0.9, CH.shelfDark);
}

/**
 * `flat` reçoit murs et plafond, `lit` la vue de la fenêtre et la porte éclairée : couleurs pleines, sans éclairage.
 * `night` : nuit d'hiver derrière la vitre (variante Nuit de Noël).
 */
export function buildRoom(flat: PropKit, lit: PropKit = flat, night = false): PropKit {
  const kit = new PropKit();
  shell(kit, flat, lit, night);
  rug(kit);
  desk(kit);
  bed(kit);
  drawer(kit);
  shelf(kit);
  // Descente de lit, au pied du lit-tiroir, et chemin de lumière dans le virage du sol
  disc(kit, 92, -0.14, FLOOR_Z + 34, 44, 17, CH.purple, 32);
  disc(kit, 92, -0.12, FLOOR_Z + 34, 39, 13.5, CH.pink, 32);
  disc(kit, 92, -0.1, FLOOR_Z + 34, 30, 8.5, CH.rugCream, 32);
  return kit;
}
