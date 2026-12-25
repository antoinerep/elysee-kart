/**
 * La Chambre — jouets et objets géants posés hors de la piste (aucune marque, aucun personnage existant) : cubes, petite
 * voiture à cocarde, palais en cubes, fournitures de bureau, meeting du Doudou sur le lit, ours à écharpe, tipi…
 */
import * as THREE from 'three';
import { CH, PropKit, TOYS, TRICOLORE, V, addGeo, placeY } from './kit';
import { BED_Y, DESK_Y } from './layout';
import type { PanelKit } from './panels';

type M4 = THREE.Matrix4;

/** Ellipsoïde low-poly. */
export function ball(kit: PropKit, m: M4 | undefined, x: number, y: number, z: number, rx: number, ry: number, rz: number, c: number, rot: readonly [number, number, number] = [0, 0, 0], seg = 10): void {
  addGeo(kit, new THREE.SphereGeometry(1, seg, Math.max(5, Math.round(seg * 0.7))), c, [x, y, z], rot, [rx, ry, rz], m);
}

/** Crayon debout : fût hexagonal, bois taillé, mine. */
export function pencil(kit: PropKit, x: number, y: number, z: number, r: number, h: number, c: number, tilt = 0, yaw = 0): void {
  const m = placeY(x, y, z, yaw).multiply(new THREE.Matrix4().makeRotationZ(tilt));
  kit.cyl(0, 0, 0, r, h * 0.78, c, m, 6);
  kit.prim('cone8', 0, h * 0.89, 0, r * 0.98, h * 0.22, r * 0.98, 0xf0cf9a, 0, m);
  kit.prim('cone8', 0, h * 0.965, 0, r * 0.34, h * 0.08, r * 0.34, c, 0, m);
}

/** Pile de livres (dos vers +z local tourné de `yaw`). */
export function bookStack(kit: PropKit, x: number, y: number, z: number, w: number, d: number, heights: readonly number[], yaw = 0, c0 = 0): number {
  let yy = y;
  heights.forEach((h, i) => {
    const m = placeY(x + Math.sin(i * 2.1) * w * 0.03, yy, z + Math.cos(i * 1.7) * d * 0.03, yaw + Math.sin(i * 3.3) * 0.08);
    kit.box(0, 0, 0, w, h, d, TOYS[(i + c0) % TOYS.length], 0, m);
    kit.box(0, h * 0.14, -0.35, w * 0.97, h * 0.72, d * 0.98, CH.page, 0, m);
    yy += h;
  });
  return yy;
}

/** Peluche assise face au +Z local : corps, tête, oreilles rondes ou longues, écharpe tricolore. */
function plush(kit: PropKit, m: M4, s: number, fur: number, light: number, long: boolean, sash: boolean): void {
  const q = m.clone().scale(new THREE.Vector3(s, s, s));
  ball(kit, q, 0, 0.42, 0, 0.42, 0.46, 0.36, fur, [0, 0, 0], 12);
  ball(kit, q, 0, 0.4, 0.17, 0.28, 0.32, 0.22, light);
  ball(kit, q, 0, 1.08, 0.04, 0.36, 0.33, 0.32, fur, [0, 0, 0], 12);
  ball(kit, q, 0, 1.0, 0.3, 0.17, 0.13, 0.12, light);
  ball(kit, q, 0, 1.05, 0.41, 0.05, 0.04, 0.04, CH.black, [0, 0, 0], 6);
  for (const e of [-1, 1]) {
    ball(kit, q, e * 0.14, 1.14, 0.32, 0.045, 0.06, 0.04, CH.black, [0, 0, 0], 6);
    if (long) {
      ball(kit, q, e * 0.17, 1.62, 0, 0.1, 0.36, 0.07, fur, [0, 0, -e * 0.16]);
      ball(kit, q, e * 0.17, 1.62, 0.05, 0.055, 0.28, 0.05, CH.pink, [0, 0, -e * 0.16]);
    } else {
      ball(kit, q, e * 0.27, 1.36, 0, 0.13, 0.13, 0.08, fur);
      ball(kit, q, e * 0.27, 1.36, 0.05, 0.08, 0.08, 0.05, light);
    }
    ball(kit, q, e * 0.43, 0.6, 0.12, 0.12, 0.3, 0.13, fur, [-0.5, 0, e * 0.5]);
    ball(kit, q, e * 0.24, 0.13, 0.42, 0.15, 0.14, 0.32, fur);
    ball(kit, q, e * 0.24, 0.14, 0.72, 0.11, 0.11, 0.05, light);
  }
  if (sash) {
    // Écharpe en travers du ventre : trois bandes qui épousent le corps
    for (let k = 0; k < 7; k++) {
      const u = (k - 3) / 3;
      const x = u * 0.36;
      const y = 0.44 + u * 0.26;
      const z = 0.4 * Math.sqrt(Math.max(0.05, 1 - u * u * 0.75)) + 0.03;
      TRICOLORE.forEach((c, i) => addGeo(kit, new THREE.BoxGeometry(0.15, 0.075, 0.05), c, [x - (i - 1) * 0.045, y + (i - 1) * 0.07, z], [0, u * 0.75, 0.6], [1, 1, 1], q));
    }
  }
}

/** Petite voiture sans marque, cocarde tricolore sur les portières ; avant vers le +Z local. */
function toyCar(kit: PropKit, m: M4, c: number): void {
  kit.box(0, 1.6, 0, 7.6, 2.6, 17, c, 0, m);
  kit.box(0, 4.2, -1.2, 6.6, 2.8, 8.4, CH.white, 0, m);
  kit.box(0, 4.5, 3.05, 5.8, 2, 0.3, 0x86cdf0, 0, m);
  kit.box(0, 4.5, -5.45, 5.8, 2, 0.3, 0x86cdf0, 0, m);
  kit.box(0, 7, -1.2, 6.8, 0.7, 8.8, c, 0, m);
  kit.box(0, 7.7, -1.2, 1.4, 1.3, 1.4, CH.blue, 0, m);
  for (const s of [-1, 1]) {
    kit.box(s * 3.35, 4.7, -1.2, 0.3, 1.8, 6.4, 0x86cdf0, 0, m);
    for (const z of [-5, 5.2]) {
      addGeo(kit, new THREE.CylinderGeometry(2.1, 2.1, 1.5, 12), CH.black, [s * 3.7, 2, z], [0, 0, Math.PI / 2], [1, 1, 1], m);
      addGeo(kit, new THREE.CylinderGeometry(1, 1, 1.7, 8), CH.yellow, [s * 3.7, 2, z], [0, 0, Math.PI / 2], [1, 1, 1], m);
    }
    [1.3, 0.85, 0.4].forEach((r, i) => addGeo(kit, new THREE.CylinderGeometry(r, r, 0.12, 14), TRICOLORE[i === 0 ? 2 : i === 1 ? 1 : 0], [s * (3.84 + i * 0.05), 3, -0.6], [0, 0, Math.PI / 2], [1, 1, 1], m));
    kit.box(s * 2.6, 2.6, 8.5, 1.3, 1, 0.3, CH.light, 0, m);
  }
  kit.box(0, 1.3, 8.6, 7.8, 0.9, 0.6, CH.steel, 0, m);
}

/** Palais en cubes de bois : façade à fronton, ailes, cour, drapeau. Façade vers le +Z local. */
function blockPalace(kit: PropKit, m: M4): void {
  const col = (x: number, z: number, h: number, c: number): void => kit.cyl(x, 5, z, 1.5, h, c, m);
  kit.box(0, 0, 0, 56, 5, 22, 0xe9c98d, 0, m);
  for (const s of [-1, 1]) {
    kit.box(s * 21, 5, 0, 13, 11, 14, s > 0 ? CH.blue : CH.red, 0, m);
    kit.box(s * 21, 7.5, 7.1, 4, 6, 0.6, CH.white, 0, m);
    kit.gable(m, s * 21, 16, 0, 15, 6.5, 15, CH.yellow);
    kit.box(s * 21, 0, 21, 9, 9, 9, s > 0 ? CH.yellow : CH.green, 0.1 * s, m);
    kit.prim('cone4', s * 21, 12.4, 21, 6.4, 6.8, 6.4, CH.orange, Math.PI / 4, m);
  }
  kit.box(0, 5, -2, 26, 13, 12, 0xf4dfb2, 0, m);
  for (let i = 0; i < 6; i++) col(-11 + i * 4.4, 6.5, 12, i % 2 ? CH.white : 0xffe9c2);
  kit.box(0, 17, 1.5, 30, 2.4, 14, CH.orange, 0, m);
  kit.gable(m, 0, 19.4, 1.5, 28, 8, 13, CH.red);
  kit.box(0, 5, 4.2, 5, 9, 1, CH.green, 0, m);
  kit.cyl(0, 27, 1.5, 0.35, 11, CH.steel, m);
  TRICOLORE.forEach((c, i) => kit.box(1.5 + i * 2.5, 32.5, 1.5, 2.5, 5, 0.3, c, 0, m));
}

function tipi(kit: PropKit, x: number, z: number): void {
  const n = 10;
  const R = 21;
  const H = 44;
  const top = V(x, H, z);
  const c = [CH.quiltWhite, CH.orange];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    const b = ((i + 1) / n) * Math.PI * 2 + 0.3;
    if (i === 6) continue; // ouverture, vers la piste
    const A = V(x + Math.cos(a) * R, 0, z + Math.sin(a) * R);
    const B = V(x + Math.cos(b) * R, 0, z + Math.sin(b) * R);
    const f = V(Math.cos((a + b) / 2), 0.4, Math.sin((a + b) / 2));
    kit.batch.tri(A, B, top, new THREE.Color(c[i % 2]), f);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    kit.beam(V(x + Math.cos(a) * (R + 0.5), 0, z + Math.sin(a) * (R + 0.5)), V(x - Math.cos(a) * 4, H + 8, z - Math.sin(a) * 4), 0.9, CH.deskLight, true);
  }
}

/** Voiture, arche de départ, cubes à lettres, palais, jouets du parquet. */
export function buildFloorToys(kit: PropKit, small: PropKit, panels: PanelKit, noel = false): void {
  // Arche de départ en cubes de bois (passage libre : 2 × 12 m sur 11 m de haut)
  for (const s of [-1, 1]) {
    const x = -100 + s * 14.6;
    kit.box(x, 0, 5, 5, 5.4, 5, CH.blue, 0.08 * s);
    kit.box(x, 5.4, 5, 4.6, 5.6, 4.6, CH.white, -0.06 * s);
    kit.box(x, 11, 5, 4.8, 1.6, 4.8, CH.yellow, 0.04);
  }
  kit.box(-100, 12.6, 5, 36, 3.4, 4.4, CH.red);
  kit.gable(new THREE.Matrix4(), -100, 16, 5, 20, 7, 4.4, CH.yellow);
  // Damier sur la poutre, face à la grille
  for (let i = 0; i < 24; i++) kit.box(-100 + (i % 12) * 2.6 - 14.3, 12.9 + Math.floor(i / 12) * 1.4, 2.75, 2.6, 1.4, 0.2, (i + Math.floor(i / 12)) % 2 ? CH.black : CH.white);

  // Cubes « VOTE » dans l'axe de la ligne droite de départ
  const row = [-104, -117, -130, -143];
  row.forEach((x, i) => {
    const yaw = Math.PI + [0.12, -0.08, 0.06, -0.14][i];
    const z = 149 + (i % 2) * 1.5;
    kit.box(x, 0, z, 11, 11, 11, [CH.red, CH.yellow, CH.blue, CH.green][i], yaw);
    panels.wall('letters', x + Math.sin(yaw) * 5.6, 5.5, z + Math.cos(yaw) * 5.6, 10.6, 10.6, yaw, [i, 4]);
  });
  kit.box(-110, 11, 150, 8, 8, 8, CH.purple, 0.5);
  kit.prim('cone4', -136, 14.6, 150, 6.5, 7.2, 6.5, CH.orange, 0.8);

  // Allée du départ : tours de cubes des deux côtés
  const towers: ReadonlyArray<readonly [number, number, number]> = [[-82, -22, 2], [-79, -8, 3], [-81, 24, 3], [-78, 40, 2], [-82, 58, 4], [-79, 76, 2], [-78, 112, 3], [-119, -14, 2], [-133, 6, 2]];
  towers.forEach(([x, z, stages], i) => {
    const n = noel && z > 20 && z < 60 ? Math.ceil(stages / 3) : stages; // le sapin se voit depuis la grille
    let y = 0;
    for (let k = 0; k < n; k++) {
      const s = 7 - k * 1.1;
      kit.box(x + Math.sin(i + k) * 0.8, y, z + Math.cos(i * 2 + k) * 0.8, s, s, s, TOYS[(i + k * 2) % TOYS.length], Math.sin(i * 3 + k) * 0.4);
      y += s;
    }
    if (i % 3 === 0) ball(kit, undefined, x, y + 2, z, 2.2, 2.2, 2.2, CH.yellow);
    else if (i % 3 === 1) kit.prim('cone4', x, y + 2.2, z, 3.4, 4.4, 3.4, CH.red, 0.6);
  });
  toyCar(kit, placeY(-124, 0, 24, 2.7), CH.red);
  toyCar(kit, placeY(-127, 0, 98, 0.5).scale(new THREE.Vector3(0.62, 0.62, 0.62)), CH.blue);
  // Maisons et arbres de la ville du tapis
  for (const [x, z, c, r] of [[-119, 47, CH.yellow, CH.red], [-131, 52, CH.white, CH.blue], [-118, 60, CH.pink, CH.purple]] as const) {
    const m = placeY(x, 0, z, 0.3);
    kit.box(0, 0, 0, 5.5, 4.6, 5, c, 0, m);
    kit.gable(m, 0, 4.6, 0, 6.6, 3.2, 5.6, r);
    kit.box(0, 0, 2.55, 1.4, 2.6, 0.2, CH.green, 0, m);
  }
  for (const [x, z] of [[-132, 38], [-116, 36], [-119, 91], [-133, 90], [-118, 99]] as const) {
    small.cyl(x, 0, z, 0.5, 2, CH.deskDark);
    ball(small, undefined, x, 4, z, 2.4, 2.8, 2.4, CH.green, [0, 0, 0], 8);
  }

  // Au milieu de la pièce : le palais en cubes, son train, le coloriage en cours
  blockPalace(kit, placeY(-32, 0, 56, -0.5));
  // à Noël, le sapin prend la place du coloriage
  if (!noel) panels.floor('drawing', -36, 0, 128, 44, 32, 0.4);
  for (let i = 0; i < (noel ? 0 : 9); i++) {
    const m = placeY(-62 + i * 8, 0.9, 104 + ((i * 37) % 9) * 1.6, i * 1.9);
    addGeo(kit, new THREE.CylinderGeometry(0.9, 0.9, 11, 6), TOYS[i % TOYS.length], [0, 0, 0], [0, 0, Math.PI / 2], [1, 1, 1], m);
    addGeo(kit, new THREE.ConeGeometry(0.88, 2.6, 6), CH.page, [-6.8, 0, 0], [0, 0, Math.PI / 2], [1, 1, 1], m);
  }
  // Cartable, au bord de l'allée nord
  {
    const m = placeY(-6, 0, 18, 1.0);
    kit.box(0, 0, 0, 22, 19, 10, CH.blue, 0, m);
    kit.box(0, 8, 0.8, 23, 12, 11, CH.yellow, 0, m);
    kit.box(0, 1.6, 5.4, 15, 6, 2, CH.red, 0, m);
    for (const s of [-1, 1]) kit.box(s * 5.5, 8.5, 6.6, 2, 3.4, 0.6, CH.steel, 0, m);
    addGeo(kit, new THREE.TorusGeometry(3, 0.7, 5, 10, Math.PI), CH.red, [0, 20, 0], [0, 0, 0], [1, 1, 1], m);
    TRICOLORE.forEach((c, i) => kit.cyl(-1.6 + i * 1.6, 3.6, 6.5, 0.7, 0.3, c, m.clone().multiply(new THREE.Matrix4().makeRotationX(0)), 6));
  }
  // Billes
  for (let i = 0; i < 10; i++) ball(small, undefined, 4 + ((i * 53) % 9), 1.1, 60 + i * 7.5, 1.3, 1.3, 1.3, TOYS[i % TOYS.length], [0, 0, 0], 8);

  // Mur est, le long du toboggan : tambour, anneaux à empiler, ballon, robot en boîtes
  {
    kit.cyl(186, 0, -48, 9, 11, CH.red);
    for (const y of [0, 10]) kit.cyl(186, y, -48, 9.5, 1.4, CH.yellow);
    kit.cyl(186, 11.2, -48, 8.8, 0.4, CH.white);
    for (const s of [-1, 1]) kit.beam(V(180 + s * 2, 12.4, -56), V(190 + s * 3, 12.8, -40), 0.7, CH.deskLight, true);
    [8.2, 7, 5.8, 4.6, 3.4].forEach((r, i) => addGeo(kit, new THREE.TorusGeometry(r, 1.9, 7, 16), TOYS[i], [185, 2 + i * 3.4, -14], [Math.PI / 2, 0, 0]));
    ball(kit, undefined, 185, 20, -14, 2.6, 2.6, 2.6, CH.purple);
    // ballon à quartiers
    for (let i = 0; i < 6; i++) addGeo(kit, new THREE.SphereGeometry(10, 4, 10, (i / 6) * Math.PI * 2, Math.PI / 3), i % 2 ? CH.white : [CH.red, CH.yellow, CH.blue][i / 2], [185, 10, 24], [0.5, 0, 0.35]);
    const m = placeY(184, 0, 62, -1.9);
    kit.box(0, 7, 0, 11, 12, 8, CH.steel, 0, m);
    kit.box(0, 20.5, 0, 8.5, 7.5, 7, 0xd8dee6, 0, m);
    for (const s of [-1, 1]) {
      kit.box(s * 3, 0, 0, 3.6, 7, 5.4, CH.steelDark, 0, m);
      kit.box(s * 7.4, 8.5, 0.6, 2.8, 9.5, 3.4, CH.orange, 0, m);
      kit.box(s * 2, 23.6, 3.6, 1.8, 1.8, 0.4, CH.green, 0, m);
    }
    kit.box(0, 21.4, 3.6, 5, 1, 0.4, CH.red, 0, m);
    kit.cyl(0, 28, 0, 0.35, 4, CH.steelDark, m);
    ball(kit, m, 0, 33, 0, 1.2, 1.2, 1.2, CH.red);
    TRICOLORE.forEach((c, i) => kit.box(-2 + i * 2, 13, 4.1, 2, 3, 0.3, c, 0, m));
  }
  tipi(kit, 172, 139);
  // Pantoufles sur la descente de lit, xylophone, pile de livres
  for (const [x, yaw] of [[84, 0.25], [99, -0.1]] as const) {
    const m = placeY(x, 0, 136, yaw + Math.PI);
    kit.box(0, 0, 0, 8, 1.2, 19, CH.white, 0, m);
    ball(kit, m, 0, 2, 4.4, 4.2, 4, 5.8, CH.blue);
    ball(kit, m, 0, 5.8, 6.6, 1.5, 1.5, 1.5, CH.white, [0, 0, 0], 8);
  }
  for (let i = 0; i < 7; i++) kit.box(36 + i * 4.4, 1.6, 134, 3.8, 0.9, 20 - i * 1.7, [CH.red, CH.orange, CH.yellow, CH.green, 0x3cb8c9, CH.blue, CH.purple][i], 0.05);
  for (const s of [-1, 1]) kit.beam(V(33, 1, 134 + s * 6.6), V(65, 1, 134 + s * 3.6), 1.4, CH.deskLight);
  bookStack(kit, 8, 0, 120, 20, 15, [3, 2.4, 3.6, 2.6, 2], 0.5, 1);
  // Vide du vol : corbeille et brouillons de bulletins froissés
  addGeo(kit, new THREE.CylinderGeometry(6.5, 5, 9, 12, 1, true), CH.steelDark, [16, 4.4, -96]);
  addGeo(kit, new THREE.CylinderGeometry(6.3, 4.8, 8.8, 12, 1, true), CH.steel, [16, 4.5, -96], [0, 0.2, 0], [0.98, 1, 0.98]);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4;
    const inside = i < 6;
    const d = inside ? 2.6 : 9 + ((i * 7) % 11);
    addGeo(small, new THREE.IcosahedronGeometry(1.7 + (i % 3) * 0.35, 0), i % 4 === 0 ? CH.quiltPink : CH.white, [16 + Math.cos(a) * d * (inside ? 1 : 0.8), inside ? 8.4 + (i % 2) * 1.6 : 1.3, -98 + Math.sin(a) * d * (inside ? 1 : 1.5)], [i, i * 1.3, 0]);
  }
}

/** Lampe, fournitures, isoloir de poupée sur le bureau. */
export function buildDeskToys(kit: PropKit, small: PropKit, panels: PanelKit): void {
  const Y = DESK_Y;
  // Lampe : socle au centre du virage, bras articulé, abat-jour au-dessus de la piste
  const L: readonly [number, number] = [-120, -90];
  kit.cyl(L[0], Y - 0.2, L[1], 9, 1.8, CH.lamp);
  kit.cyl(L[0], Y + 1.6, L[1], 3.4, 1.4, CH.lampDark);
  const elbow = V(-108, Y + 28, -80);
  const head = V(-137, Y + 34, -107);
  kit.beam(V(L[0], Y + 2, L[1]), elbow, 1.5, CH.steel, true);
  ball(kit, undefined, elbow.x, elbow.y, elbow.z, 2.2, 2.2, 2.2, CH.lampDark);
  kit.beam(elbow, head, 1.4, CH.steel, true);
  addGeo(kit, new THREE.CylinderGeometry(3, 10, 11, 14, 1, true), CH.lamp, [head.x - 2, head.y - 3, head.z - 2], [0.12, 0, -0.12]);
  addGeo(kit, new THREE.CylinderGeometry(3.4, 3.4, 3, 12), CH.lampDark, [head.x - 2.6, head.y + 3.4, head.z - 1.4], [0.12, 0, -0.12]);

  // Pot à crayons, taille-crayon, gomme, colle
  kit.cyl(-96, Y - 0.2, -92, 7, 13, CH.blue);
  kit.cyl(-96, Y + 9.6, -92, 7.15, 1.4, CH.white);
  kit.cyl(-96, Y + 12.4, -92, 6.4, 0.5, CH.black);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    pencil(kit, -96 + Math.cos(a) * 3.6, Y + 4, -92 + Math.sin(a) * 3.6, 1.2, 21 + (i % 3) * 3, TOYS[i % TOYS.length], -0.16, -a);
  }
  {
    const m = placeY(-79, Y - 0.1, -101, 0.5);
    kit.box(0, 0, 0, 7, 5, 9, CH.green, 0, m);
    kit.box(0, 5, -0.6, 4.6, 0.6, 7, CH.steel, 0.12, m);
    addGeo(kit, new THREE.CylinderGeometry(1.7, 1.7, 0.4, 10), CH.black, [0, 2.5, 4.6], [Math.PI / 2, 0, 0], [1, 1, 1], m);
    for (let i = 0; i < 7; i++) addGeo(small, new THREE.TorusGeometry(1.2, 0.35, 4, 7, 4), 0xf0cf9a, [-81 + i * 2, Y + 0.3, -93 + ((i * 5) % 6)], [Math.PI / 2, 0, i]);
  }
  kit.box(-30, Y - 0.1, -101, 11, 4, 6, CH.white, 0.3);
  kit.box(-31.6, Y - 0.05, -100.6, 5.6, 4.2, 6.2, CH.blue, 0.3);
  // Cahier ouvert : dictée ratée
  for (const s of [-1, 1]) kit.box(-60 + s * 9.2, Y - 0.12, -90, 18, 0.9, 22, CH.page, 0);
  panels.floor('dictee', -50.8, Y + 0.84, -90, 17, 20, Math.PI);
  panels.floor('drawing', -69.2, Y + 0.84, -90, 17, 18, Math.PI);
  // Globe
  kit.cyl(-22, Y - 0.2, -90, 6, 1.4, CH.deskDark);
  kit.cyl(-22, Y + 1, -90, 0.9, 4, CH.gold);
  ball(kit, undefined, -22, Y + 12.6, -90, 8.4, 8.4, 8.4, 0x3f9be6, [0, 0, 0.4], 16);
  for (const [a, b, s] of [[0.4, 0.5, 4.2], [2.0, -0.1, 3.6], [3.1, 0.6, 4.6], [4.4, 0.2, 4.8], [5.4, -0.5, 3.2]] as const) ball(kit, undefined, -22 + Math.cos(a) * Math.cos(b) * 5.6, Y + 12.6 + Math.sin(b) * 5.6, -90 + Math.sin(a) * Math.cos(b) * 5.6, s * 0.8, s * 0.8, s * 0.8, CH.green, [a, b, 0], 7);
  addGeo(kit, new THREE.TorusGeometry(9.4, 0.5, 5, 20, Math.PI * 1.1), CH.gold, [-22, Y + 12.6, -90], [0, 0.6, -1.9]);
  // Isoloir de poupée : rideau, urne, et deux petites chaussures qui dépassent
  {
    const m = placeY(-118, Y - 0.1, -138.5, 0).scale(new THREE.Vector3(0.9, 1, 0.75));
    kit.box(0, 0, -2.2, 11, 13, 0.6, CH.frame, 0, m);
    for (const s of [-1, 1]) kit.box(s * 5.3, 0, 0, 0.6, 13, 5, CH.frame, 0, m);
    kit.box(0, 13, 0, 11.6, 1.6, 5.4, CH.blue, 0, m);
    for (let i = 0; i < 7; i++) kit.cyl(-4.5 + i * 1.5, 3.4, 2.3, 0.8, 9.6, i % 2 ? CH.white : CH.red, m, 6);
    for (const s of [-1, 1]) ball(kit, m, s * 1.5, 0.7, 2.4, 0.9, 0.7, 1.5, CH.black, [0, 0, 0], 6);
  }
  // Bande nord : livres debout calés contre le mur, trombones, « Mon programme »
  const sizes = [[3, 14], [4, 17], [2.4, 12], [3.4, 16], [2.8, 13], [4.2, 15]] as const;
  for (const x0 of [-103, -74, -46]) {
    let x = x0;
    sizes.forEach(([w, h], i) => {
      kit.box(x + w / 2, Y - 0.1, -141, w, h, 6, TOYS[(i + Math.abs(x0)) % TOYS.length]);
      kit.box(x + w / 2, Y + h * 0.72, -137.9, w * 1.02, 1, 0.3, CH.white);
      x += w + 0.15;
    });
  }
  kit.box(-22, Y - 0.1, -141, 13, 18, 2.4, CH.red);
  panels.wall('prog', -22, Y + 8.9, -139.6, 12.6, 17.6, 0);
  for (let i = 0; i < 8; i++) {
    const m = placeY(-140 + ((i * 31) % 130), Y + 0.15, i % 2 ? -106 + (i % 3) : -80, i * 1.3);
    for (const [r, l] of [[1.1, 4], [0.7, 2.6]] as const) addGeo(small, new THREE.TorusGeometry(r, 0.18, 4, 8), i % 3 ? CH.steel : CH.red, [0, 0, 0], [Math.PI / 2, 0, 0], [1, l / (2 * r), 1], m);
  }
  // Cadre au mur, au-dessus du bureau
  kit.box(-108, 34, -169.2, 62, 47, 1.2, CH.deskLight);
  panels.wall('drawing', -108, 57.5, -168.4, 58, 43, 0);
}

/** Meeting du Doudou, ours à l'écharpe, oreillers, jouets du lit-tiroir. */
export function buildBedToys(kit: PropKit, small: PropKit, panels: PanelKit): void {
  const Y = BED_Y - 0.15;
  // Gros oreiller à l'extérieur du virage, calé contre la tête de lit
  {
    const m = placeY(170.5, Y, -130.5, Math.PI / 4 + Math.PI / 2);
    ball(kit, m, 0, 5.4, -1, 9.5, 6.4, 15.5, CH.pillow, [0, 0, 0], 14);
    ball(kit, m, -1.5, 6.4, -1, 8.2, 6.4, 12, CH.pillowShade, [0, 0, 0], 12);
    for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const) ball(kit, m, a * 7, 3.6, -1 + b * 12, 4, 3.2, 4.4, CH.pillow, [0, 0, 0], 8);
  }
  ball(kit, undefined, 175, Y + 5, -100, 2.6, 5.4, 11, CH.yellow, [0, 0, 0.08], 10);
  // L'ours, au bord du lit : il regarde arriver les karts
  plush(kit, placeY(56, Y, -92, -1.15), 13, CH.fur, CH.furLight, false, true);
  // Meeting du Doudou (à la corde du virage) : pupitre tricolore, micro, foule de petites peluches
  {
    const m = placeY(133, Y, -92, -1.9);
    kit.box(0, 0, -1, 24, 1.6, 14, CH.blue, 0, m);
    plush(kit, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 1.6, -3)), 8.4, 0xf3c69c, 0xffe7cf, true, true);
    TRICOLORE.forEach((c, i) => kit.box(-2.6 + i * 2.6, 1.6, 5.2, 2.6, 6, 2.4, c, 0, m));
    kit.box(0, 7.6, 5.2, 9, 0.8, 3.6, CH.white, 0, m);
    kit.beam(V(0, 8, 5.2).applyMatrix4(m), V(0.6, 12, 4.4).applyMatrix4(m), 0.35, CH.black, true);
    ball(kit, m, 0.6, 12.4, 4.3, 0.9, 1.1, 0.9, CH.steelDark, [0, 0, 0], 8);
    const fans = [CH.yellow, CH.pink, CH.green, 0x9fd6f5, CH.orange, CH.purple, CH.white];
    for (let i = 0; i < 7; i++) {
      const f = m.clone().multiply(placeY(-10.5 + (i % 4) * 7 + (i > 3 ? 3.4 : 0), 0, 16 + (i > 3 ? 6.5 : 0), Math.PI));
      plush(kit, f, 3.6, fans[i], CH.white, i % 2 === 0, false);
    }
    // Pancartes
    for (const s of [-1, 1]) {
      const at = V(s * 9, 0, 24).applyMatrix4(m);
      kit.beam(at, V(at.x, Y + 9, at.z), 0.45, CH.deskLight, true);
      const yaw = -1.9;
      kit.box(at.x, Y + 7.4, at.z, 5.8, 7.8, 0.4, CH.white, yaw);
      for (const f of [0, Math.PI]) panels.wall('doudou', at.x + Math.sin(yaw + f) * 0.3, Y + 11.3, at.z + Math.cos(yaw + f) * 0.3, 5.4, 7.4, yaw + f);
    }
  }
  // Livre retourné et dé sur le dessus-de-lit
  for (const s of [-1, 1]) kit.prim('box', 88 + s * 4.6, Y + 2.2, -84, 10.4, 0.8, 15, CH.green, 0, undefined, 0, -s * 0.42);
  kit.box(76, Y, -100, 5.4, 5.4, 5.4, CH.white, 0.5);
  for (const [a, b] of [[-1, -1], [0, 0], [1, 1]] as const) ball(small, placeY(76, Y + 5.45, -100, 0.5), a * 1.4, 0, b * 1.4, 0.55, 0.12, 0.55, CH.red, [0, 0, 0], 6);

  // Lit-tiroir : petit train de bois, ballon, coussins (vus depuis le toboggan)
  const D = 6.85;
  {
    [0, 1, 2, 3].forEach((i) => {
      const m = placeY(140 - Math.sin(i * 0.12) * 4, D, -46 + i * 11, 0.06 * i);
      kit.box(0, 1.6, 0, 6, i === 0 ? 3 : 4, 9, [CH.red, CH.yellow, CH.blue, CH.green][i], 0, m);
      if (i === 0) {
        kit.box(0, 4.6, 2.4, 5.6, 4.4, 4, CH.red, 0, m);
        kit.box(0, 9, 2.4, 6.6, 0.8, 5, CH.black, 0, m);
        kit.cyl(0, 4.6, -2.6, 1, 3.6, CH.black, m);
        kit.prim('dome', 0, 8, -2.6, 1.7, 1.2, 1.7, CH.yellow, 0, m);
      } else ball(kit, m, 0, 5.8, 0, 2.6, 2.4, 3.4, [CH.white, CH.orange, CH.pink][i - 1], [0, 0, 0], 8);
      for (const s of [-1, 1]) for (const z of [-2.8, 2.8]) addGeo(kit, new THREE.CylinderGeometry(1.5, 1.5, 0.9, 10), CH.deskDark, [s * 3, 1.5, z], [0, 0, Math.PI / 2], [1, 1, 1], m);
    });
    for (const [x, z, c] of [[134, 26, CH.pink], [70, 10, CH.yellow], [54, -50, CH.white]] as const) ball(kit, undefined, x, D + 2.6, z, 9, 3.4, 7, c, [0, z, 0], 10);
    ball(kit, undefined, 116, D + 6, -20, 6, 6, 6, CH.orange, [0, 0, 0], 12);
    // Jeu de l'oie électoral abandonné en pleine partie : cases en spirale, pions, dés
    kit.box(92, D, 22, 46, 0.5, 46, CH.quiltWhite, 0.12);
    const board = placeY(92, D, 22, 0.12);
    let n = 0;
    for (const [r, k] of [[19, 7], [11.5, 4]] as const)
      for (let side = 0; side < 4; side++)
        for (let i = 0; i < k; i++) {
          const a = -r + (2 * r * i) / k;
          const [bx, bz] = side === 0 ? [a, -r] : side === 1 ? [r, a] : side === 2 ? [-a, r] : [-r, -a];
          kit.box(bx, 0.5, bz, 5, 0.18, 5, TOYS[n++ % TOYS.length], 0, board);
        }
    kit.box(0, 0.5, 0, 11, 0.2, 11, CH.gold, 0, board);
    TRICOLORE.forEach((c, i) => kit.box(-3 + i * 3, 0.7, 0, 3, 0.15, 7, c, 0, board));
    for (const [x, z, c] of [[-19, -8, CH.red], [8, -19, CH.blue], [19, 14, CH.green], [-5, 11.5, CH.purple]] as const) {
      kit.cyl(x, 0.6, z, 1.9, 1, c, board);
      kit.prim('cone8', x, 4, z, 1.6, 5.4, 1.6, c, 0, board);
      ball(kit, board, x, 7, z, 1.6, 1.6, 1.6, c, [0, 0, 0], 8);
    }
    for (const [x, z, a] of [[4, 6, 0.4], [-6, -4, 1]] as const) {
      const m = board.clone().multiply(placeY(x, 0.8, z, a));
      kit.box(0, 0, 0, 3.6, 3.6, 3.6, CH.red, 0, m);
      for (const s of [-1, 0, 1]) ball(small, m, s, 3.65, s, 0.4, 0.1, 0.4, CH.white, [0, 0, 0], 6);
    }
    // Avions en papier et livres d'images éparpillés
    for (const [x, z, yaw, c] of [[62, -30, 0.6, CH.pink], [84, -44, -0.8, CH.white], [104, -52, 2.2, CH.yellow], [118, 58, 1.2, CH.white]] as const) {
      const m = placeY(x, D + 0.3, z, yaw);
      const P = (a: number, b: number, d: number): THREE.Vector3 => V(a, b, d).applyMatrix4(m);
      for (const s of [-1, 1]) kit.batch.tri(P(0, 1.6, 8), P(s * 6, 2.8, -6), P(s * 0.4, 0.4, -6), new THREE.Color(c), V(0, 1, 0));
    }
    bookStack(kit, 66, D, 58, 15, 11, [2.2, 1.8, 2.6], 0.4, 3);
    bookStack(kit, 100, D, -20, 13, 10, [2, 1.6], -0.5, 0);
    kit.box(46, D, 20, 9, 9, 9, CH.purple, 0.4);
    kit.box(46, D + 9, 20, 6.5, 6.5, 6.5, CH.yellow, 0.1);
    kit.box(48, D, 40, 8, 8, 8, CH.red, -0.3);
  }
}
