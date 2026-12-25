/**
 * Caventou : square de Filbertville, d'après les photos (docs/lieux-3.md §1.5) : long mur de brique rose à lierre (blanc
 * côté jardin), portail gris ouvert au bout du mur, sols vert, bleu et terre cuite, arche d'escalade, tour à toboggan
 * jaune, platanes nus, bâtiment de brique aux bandeaux rouges, immeuble gris aux fenêtres décalées.
 * L'arche est agrandie pour enjamber l'allée : les karts passent dessous.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { Face, ivyAt, PAL, UP, windowAt } from './kit';
import type { P2 } from './layout';
import { STREET, type Town } from './town';
import { inSquare } from './streets';
import type { Steps } from '../../../core/steps';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Arche : z du plan, x des deux portiques, demi-profondeur. */
export const ARCH = { z: 132, east: -33.6, west: -52.4, half: 1.15, height: 5.6 } as const;
/** Tour de jeux (centre) et profil de son toboggan : distance vers +z depuis le bord de la tour, hauteur. */
export const TOWER = { x: -28.2, z: 132.4, half: 1.3, floor: 2.17, slideX: 0.3 } as const;
export const SLIDE: ReadonlyArray<readonly [number, number]> = [[0, 2.5], [0.7, 2.35], [1.7, 1.55], [2.9, 0.75], [3.9, 0.42], [5, 0.38]];
/** Panneau à prises de l'arche : point à la hauteur relative `f` (0 au sol, 1 au portique), décalé de `d` vers les jeux. */
export function panelAt(f: number, d = 0): readonly [x: number, y: number] {
  return [ARCH.east + 4.6 * (1 - f) ** 1.15 + d * 0.7, 0.15 + (ARCH.height - 0.25) * Math.sin((f * Math.PI) / 2) ** 0.9 + d * 0.6];
}
/** Bâtiment de brique à l'angle de Berthelot : façade sur rue A → B, pan coupé K → A, côté square K → D. */
export const SCHOOL = (() => {
  const A = STREET.berthelotE.at(17, 10.8);
  const B = STREET.berthelotE.at(41, 10.8);
  return { A, B, C: [B[0] - 5.4, B[1] + 11] as P2, D: [1.4, 164] as P2, K: [1.4, 152] as P2, height: 8.4 } as const;
})();
/** Le mur réel est à 5 m de l'axe de la rue Berthelot. */
const WALL_LAT = 5;

export function* buildSquare(t: Town, track: BuiltTrack): Steps<void> {
  yield* ground(t, track);
  walls(t);
  brickBuilding(t);
  greyBuilding(t);
  playground(t);
  yield;
  planting(t);
}

/** Couleur du sol de l'allée et des jeux, sous les roues. */
function floorColor(s: number): number {
  const [a, b] = FLOOR;
  if (s < a - 2.5 || s > b + 2.5) return 0x8c8b86;
  return s < a || s > b ? PAL.terracotta : PAL.green;
}
/** Sol vert des jeux, de part et d'autre d'une bande terre cuite : abscisses (m) depuis la ligne de départ. */
const FLOOR = [74, 160] as const;
/** Portail et sortie du square. */
const GATES = [65, 184] as const;

/** Repeint la chaussée du square (aucune géométrie ajoutée sous les roues), abaisse bordures et murs bas. */
function* ground(t: Town, track: BuiltTrack): Steps<void> {
  const c = new THREE.Color();
  const terrain = track.root.getObjectByName('terrain') as THREE.Mesh;
  const p = terrain.geometry.getAttribute('position') as THREE.BufferAttribute;
  const col = terrain.geometry.getAttribute('color') as THREE.BufferAttribute;
  // un quadrilatère à la fois (6 sommets) : les limites de couleur restent droites
  for (let i = 0; i + 5 < p.count; i += 6) {
    if (i % 18432 === 18426) yield;
    let x = 0;
    let z = 0;
    let far = false;
    for (let k = i; k < i + 6; k++) {
      x += p.getX(k) / 6;
      z += p.getZ(k) / 6;
      if (p.getY(k) > 0.03) p.setY(k, 0.02); // bordure au ras de la chaussée
      if (Math.abs(p.getX(k)) > 400) far = true;
    }
    if (far) continue;
    const s = track.spline.project(V(x, 0, z)).t * track.length;
    if (s < GATES[0] || s > GATES[1]) continue;
    c.setHex(floorColor(s));
    for (let k = i; k < i + 6; k++) col.setXYZ(k, c.r, c.g, c.b);
  }
  const walls = track.root.getObjectByName('structures') as THREE.Mesh;
  const w = walls.geometry.getAttribute('position') as THREE.BufferAttribute;
  const wc = walls.geometry.getAttribute('color') as THREE.BufferAttribute;
  for (let i = 0; i < w.count; i++) {
    if (track.resolvedRamps.some((r) => Math.hypot(w.getX(i) - r.info.position.x, w.getZ(i) - r.info.position.z) < r.length + 1) && Math.abs(track.project(V(w.getX(i), 0, w.getZ(i))).lateral) < 6) continue;
    const sq = inSquare(w.getX(i), w.getZ(i));
    if (w.getY(i) > 0.5) w.setY(i, sq ? 0.42 : 0.32);
    c.setHex(sq ? PAL.black : PAL.kerb);
    wc.setXYZ(i, c.r, c.g, c.b);
  }
  yield;
  // terre et herbe du square, sous le niveau de la chaussée
  t.flat([[-110, 96], [-48, 116], [-20, 126], [-1, 134], [2, 208], [-110, 208]], -0.03, PAL.grass, t.mass);
  t.flat([[-34.8, 119], [-19, 125], [-17.6, 130.8], [-34.8, 126.2]], -0.01, 0x8c8b86, t.mass);
  // allée claire toute droite, à l'ouest des jeux
  t.flat([[-55, 116], [-52.5, 116.6], [-62.5, 170], [-66, 170]], -0.015, 0xb5ae9e, t.mass);
}

function walls(t: Town): void {
  const W = STREET.berthelotW;
  const m = t.mass;
  const pink = PAL.pink;
  const H = 3.3;
  const u = (x: number): number => (x - W.a[0] + W.d[1] * WALL_LAT) / W.d[0];
  const seg = (x0: number, x1: number, seed: number, dense: number): void => {
    const [a, b] = [u(x0), u(x1)];
    const L = b - a;
    const f = W.face(m, a, b, WALL_LAT);
    f.rect(0, L, 0, H, 0, pink, 'brick');
    const n = Math.max(1, Math.round(L / 4.4));
    const pw = L / n;
    for (let k = 0; k < n; k++) {
      // panneau en creux : cadre saillant tout autour
      f.block(k * pw, k * pw + 0.5, 0, H, 0, 0.12, pink, 'brick');
      f.block(k * pw + 0.5, (k + 1) * pw, H - 0.55, H, 0, 0.12, 0xb38073, 'brick');
      f.block(k * pw + 0.5, (k + 1) * pw, 0, 0.45, 0, 0.12, 0xa9786c, 'brick');
      if (dense > 0) ivyAt(f, k * pw + pw * 0.5, 2.1 * dense, H * (0.92 + 0.08 * Math.sin(seed + k)), seed + k * 2.3, 0.05);
      if (dense > 1 && (dense > 1.5 || k > 0)) ivyAt(f, k * pw + pw * 0.95, 2.2, H, seed + k * 4.1, 0.1);
    }
    f.block(L - 0.5, L, 0, H, 0, 0.12, pink, 'brick');
    f.block(-0.04, L + 0.04, H, H + 0.14, -0.42, 0.2, 0x3a3336);
    // côté square : mur blanc, soubassement gris, poteaux
    const g = new Face(m, f.p(0, 0, -0.36), f.t, f.n.clone().negate());
    g.rect(0, L, 0, H, 0, 0xf1efe9, 'brick');
    g.block(0, L, 0, 0.4, 0, 0.05, 0x70767c);
    for (let k = 1.5; k < L; k += 3) g.block(k, k + 0.12, 0, H - 0.3, 0, 0.1, 0x596069);
    // joues de métal sombre à l'ouverture
    for (const e of [-0.06, L - 0.06]) f.block(e, e + 0.12, 0, H + 0.05, -0.42, 0.28, 0x4a3238, 'none', true);
  };
  seg(-33.6, -20.4, 1.3, 1.35);
  seg(-150, -51.5, 4.7, 1.7);
  // portail gris bas à deux battants, grand ouvert contre les côtés de l'allée
  for (const [x0, z0, x1, z1] of [[-33.9, 119.8, -34.6, 123.6], [-51.6, 113.6, -52.4, 117.4]] as const) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const f = Face.on(m, [x0, z0], [x1, z1], [-43, 118]);
    for (const y of [0.18, 1.32]) f.block(0, len, y, y + 0.08, -0.04, 0.04, PAL.gate, 'none', true);
    for (let k = 0; k <= 16; k++) f.block((len * k) / 16 - 0.02, (len * k) / 16 + 0.03, 0.2, 1.36, -0.02, 0.02, PAL.gate, 'none', true);
    f.block(-0.18, 0.06, 0, 1.6, -0.12, 0.12, PAL.gate, 'none', true);
  }
}

/** Bâtiment de brique : deux niveaux sur soubassement, piliers, bandeaux rouges, grandes baies blanches ; aile basse. */
function brickBuilding(t: Town): void {
  const E = STREET.berthelotE;
  const red = 0x8e4236;
  const band = 0xb8332c;
  const m = t.mass;
  // façade sur Berthelot, pan vers la sortie du square, pignon ouest à deux baies face aux jeux
  const { A, B, C, D, K } = SCHOOL;
  t.prism([A, B, C, D, K], 0, 8.4, red, 'brick');
  /** Côté rue (`street`) : soubassement de brique à soupiraux grillés, cordons sombres, coffres de volet blancs ; côté square : bandeaux rouges. */
  const face = (a: P2, b: P2, to: P2, n: number, floors: number, H: number, street = false): void => {
    const f = Face.on(m, a, b, to);
    const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const pw = w / n;
    const base = floors === 2 ? 1 : 0.8;
    if (street) {
      const dark = 0x4d5650;
      f.block(-0.2, w + 0.2, H - 0.05, H + 0.18, -0.2, 0.3, 0x5a3a33);
      for (let k = 0; k <= n; k++) f.block(Math.max(0, k * pw - 0.4), Math.min(w, k * pw + 0.4), 0, H - 0.05, 0, 0.28, 0x96452f, 'brick');
      for (let k = 0; k < n; k++) {
        const u = k * pw + 0.55;
        const ww = pw - 1.1;
        f.rect(u + 0.2, u + ww - 0.2, 0.2, 0.92, 0.03, 0x2f3533);
        for (let g = 0; g < 9; g++) f.rect(u + 0.3 + (g * (ww - 0.7)) / 8, u + 0.36 + (g * (ww - 0.7)) / 8, 0.2, 0.92, 0.05, 0x7d8783);
        for (const [y, h] of [[1.55, 2.2], [5.05, 2.35]] as const) {
          f.block(u - 0.15, u + ww + 0.15, y - 0.2, y, 0, 0.2, dark);
          f.rect(u - 0.15, u + ww + 0.15, y + h, y + h + 0.16, 0.05, dark);
          // deux châssis de trois vantaux, coffre blanc en tête
          f.rect(u, u + ww, y, y + h, 0.03, PAL.white);
          const half = ww / 2;
          for (const s0 of [u, u + half]) {
            const vw = (half - 0.32) / 3;
            for (let v = 0; v < 3; v++) f.rect(s0 + 0.1 + v * (vw + 0.06), s0 + 0.1 + v * (vw + 0.06) + vw, y + 0.1, y + h * (y > 4 ? 0.72 : 0.68), 0.045, (k + v) % 3 ? 0x66757c : 0x93a3ae);
          }
          f.rect(u + half - 0.05, u + half + 0.05, y, y + h, 0.06, 0xd6d9d8);
        }
      }
      return;
    }
    f.block(0, w, 0, base, 0, 0.06, 0x8a7f78, 'rough');
    f.block(-0.25, w + 0.25, H - 0.05, H + 0.22, -0.2, 0.35, band);
    for (let k = 0; k <= n; k++) f.block(Math.max(0, k * pw - 0.45), Math.min(w, k * pw + 0.45), 0, H - 0.05, 0, 0.28, red, 'brick');
    for (let k = 0; k < n; k++) {
      const u = k * pw + 0.65;
      const ww = pw - 1.3;
      if (floors === 2 && ww > 1.6) for (let g = 0; g < 7; g++) f.rect(u + ww / 2 - 0.7 + g * 0.2, u + ww / 2 - 0.62 + g * 0.2, 0.25, 0.8, 0.09, PAL.grey);
      for (let l = 0; l < floors; l++) {
        const y = base + 0.55 + l * 3.65;
        const h = floors === 2 ? 2.4 : 1.6;
        windowAt(f, u, y, ww, h, { panes: Math.max(2, Math.round(ww / 0.8)), glass: l ? 0x93a3ae : 0xaebac0, sill: PAL.stone });
        f.block(u - 0.25, u + ww + 0.25, y + h, y + h + 0.24, 0, 0.12, band);
        for (let q = 1; q < 4 && ww > 3; q++) f.rect(u, u + ww, y + (h * q) / 4 - 0.03, y + (h * q) / 4 + 0.03, 0.06, PAL.white);
      }
      if (k === n - 1) f.block(k * pw + pw - 0.75, k * pw + pw - 0.6, 0, H - 0.4, 0, 0.2, PAL.white);
    }
  };
  face(A, B, E.at(17, 0), 5, 2, 8.4, true);
  face(K, A, [-10, 135], 2, 2, 8.4, true);
  face(K, D, [-30, 158], 2, 2, 8.4);
  // aile basse vers le sud
  const W1: P2 = [D[0] + 0.3, D[1]];
  const W2: P2 = [W1[0] + 0.8, W1[1] + 23];
  t.prism([W1, [W1[0] + 9, W1[1] - 1], [W2[0] + 9, W2[1]], W2], 0, 4.6, red, 'brick');
  face(W1, W2, [-30, 160], 5, 1, 4.6);
  // clôture brune entre le square et le bâtiment
  for (let z = K[1] + 1; z < W2[1]; z += 2.4) t.box(K[0] - 0.7, 0.65, z + 1.1, 0.08, 1.3, 2.3, 0, 0x5b3a34);
}

/** Immeuble gris, fenêtres à cadre blanc décalées d'un niveau à l'autre, rez-de-chaussée vitré sombre. */
function greyBuilding(t: Town): void {
  const g = 0xa9abad;
  const P: P2[] = [[-81, 185], [-68.5, 162], [-54, 170.5], [-61, 184], [-59.5, 185], [-66, 195]];
  t.prism(P, 3.2, 13.4, g);
  const inner = P.map(([x, z]): P2 => [x + (x < -67 ? 0.9 : -0.5), z + 0.9]);
  t.prism(inner, 0, 3.2, 0x2f353b);
  const face = (a: P2, b: P2, to: P2, cols: number): void => {
    const f = Face.on(t.mass, a, b, to);
    const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
    f.block(0, w, 3, 3.25, -0.4, 0.02, 0xc5c7c8);
    for (let k = 0; k < Math.floor(w / 2.2); k++) f.block(k * 2.2 + 0.2, k * 2.2 + 0.4, 0, 3.1, -0.3, -0.1, 0x8d9296);
    for (let l = 0; l < 3; l++)
      for (let k = 0; k < cols; k++) {
        const u = 1 + ((w - 3) * (k + (l % 2 ? 0.42 : 0.05) * (k % 2 ? 1 : 0.6))) / cols;
        const [ww, h] = (k + l) % 3 === 0 ? [1.7, 1.9] : [1.05, 2.2];
        f.block(u - 0.16, u + ww + 0.16, 4.1 + l * 3.1 - 0.16, 4.1 + l * 3.1 + h + 0.16, 0, 0.22, PAL.white);
        f.rect(u, u + ww, 4.1 + l * 3.1, 4.1 + l * 3.1 + h, 0.24, (k * 3 + l) % 5 === 0 ? 0xb98a5a : 0x6e7f8c);
      }
  };
  face(P[1], P[2], [-45, 145], 5);
  face(P[0], P[1], [-90, 150], 7);
  face(P[2], P[3], [-30, 180], 4);
}

function playground(t: Town): void {
  const m = t.mass;
  // sols peints de l'îlot : bleu sous la tour, rond jaune, disque et bande terre cuite
  t.flat([[-34.6, 126.5], [-19.2, 130.5], [-15.6, 140], [-15.4, 160], [-20, 170], [-30, 170], [-35.6, 160]], 0.0, PAL.green, m);
  t.flat([[-33.6, 124.6], [-19.2, 129], [-19.2, 131.4], [-33.6, 127]], 0.01, PAL.terracotta, m);
  t.flat([[-32, 128.4], [-20.4, 131.6], [-20, 137], [-24, 139.4], [-30, 137.4]], 0.02, PAL.blue, m);
  t.disc(-24.6, 135.6, 1.6, 1.3, 0.035, PAL.yellow);
  t.disc(-30.4, 139.2, 1.5, 1.1, 0.035, PAL.terracotta);
  // bordure noire entre la terre cuite et les jeux
  for (let k = 0; k < 7; k++) t.box(-32.6 + k * 1.95, 0.18, 127.6 + k * 0.58, 2, 0.36, 0.42, -0.29, PAL.black);

  // --- tour bleue, verte et rouge à toboggan jaune (agrandie ~1,7 fois)
  const { x: tx, z: tz } = TOWER;
  const navy = 0x22304a;
  for (const [dx, dz] of [[-1.3, -1.3], [1.3, -1.3], [1.3, 1.3], [-1.3, 1.3]] as const) {
    m.tube(V(tx + dx, 0, tz + dz), V(tx + dx, 5, tz + dz), 0.14, navy, 7);
    for (const y of [2.2, 3.4, 4.7]) m.add(new THREE.CylinderGeometry(0.19, 0.19, 0.16, 7), new THREE.Matrix4().setPosition(tx + dx, y, tz + dz), 0xc9cdd0);
  }
  t.box(tx, 2.1, tz, 2.6, 0.14, 2.6, 0, 0x3a3f46);
  for (const [dx, dz, yaw] of [[0, -1.3, 0], [-1.3, 0, Math.PI / 2]] as const) {
    t.box(tx + dx, 4.35, tz + dz, 2.5, 0.95, 0.1, yaw, 0x2763b0);
    t.box(tx + dx, 3.35, tz + dz, 2.5, 0.95, 0.1, yaw, 0x15795a);
    t.box(tx + dx, 2.55, tz + dz, 2, 0.5, 0.1, yaw, 0xc8322d);
  }
  t.box(tx + 1.3, 3.6, tz, 2.5, 1.5, 0.1, Math.PI / 2, 0x15795a);
  for (let k = 0; k < 4; k++) m.tube(V(tx - 1.3 - (3 - k) * 0.22, k * 0.55, tz - 1), V(tx - 1.3 - (3 - k) * 0.22, k * 0.55, tz + 1), 0.05, 0xc9cdd0, 4);
  for (const s of [-1, 1]) m.tube(V(tx - 2.1, 0, tz + s), V(tx - 1.3, 2.2, tz + s), 0.05, 0xb3262a, 4);
  // toboggan : auge jaune, départ raide puis replat
  for (let k = 0; k + 1 < SLIDE.length; k++) {
    const [a, b] = [SLIDE[k], SLIDE[k + 1]];
    const y = 0xf2b52b;
    const at = (q: readonly [number, number], x: number, dy: number): THREE.Vector3 => V(tx + 0.3 + x, q[1] + dy, tz + 1.3 + q[0]);
    m.poly([at(a, -0.5, 0), at(b, -0.5, 0), at(b, 0.5, 0), at(a, 0.5, 0)], y, UP);
    m.poly([at(a, -0.5, -0.1), at(b, -0.5, -0.1), at(b, 0.5, -0.1), at(a, 0.5, -0.1)], 0xd79a1c, V(0, -1, 0));
    for (const s of [-1, 1]) for (const n of [-1, 1]) m.poly([at(a, s * 0.5, -0.1), at(b, s * 0.5, -0.1), at(b, s * 0.5, 0.35), at(a, s * 0.5, 0.35)], n * s > 0 ? 0xe0a11f : y, V(n, 0, 0));
  }

  climbingArch(t);

  // jeu à ressort rouge et orange, siège bleu nuit
  for (const [dx, c] of [[-0.9, 0xd8323c], [0.9, 0xe98a2b]] as const) t.bush(-23.4 + dx, 0.75, 141.4, 0.42, 0.42, 0.42, c, 1);
  m.tube(V(-24.3, 0.75, 141.4), V(-22.5, 0.75, 141.4), 0.08, 0xe98a2b, 5);
  m.tube(V(-23.4, 0, 141.4), V(-23.4, 0.7, 141.4), 0.2, 0x3c4146, 6);
  t.box(-31.2, 0.6, 142.4, 1.5, 0.18, 0.7, 0.5, 0x23305a);
  t.box(-31.5, 1, 142.8, 1.5, 0.8, 0.14, 0.5, 0x23305a);
  // bancs de béton et poubelles gris-bleu le long du mur blanc
  for (const [x, z, yaw] of [[-31, 122.3, -0.35], [-25, 124.5, -0.35], [-57.5, 126, 1.5], [-56.8, 137, 1.4]] as const) {
    t.box(x, 0.42, z, 2.2, 0.14, 0.6, yaw, 0x8b8a83);
    for (const s of [-0.75, 0.75]) t.box(x + s * Math.cos(yaw), 0.18, z - s * Math.sin(yaw), 0.22, 0.36, 0.5, yaw, 0x6f6e69);
  }
  for (const [x, z] of [[-33, 121.6], [-22, 126.2], [-55.5, 121], [-33.6, 160]] as const) {
    m.tube(V(x, 0.1, z), V(x, 1.05, z), 0.26, 0x7b8ea0, 9);
    t.disc(x, z, 0.26, 0.26, 1.05, 0x5d6d7c);
  }
}

/** Arche d'escalade : panneau à prises, deux portiques, échelle courbe, tubes qui redescendent. */
function climbingArch(t: Town): void {
  const m = t.mass;
  const { z, east, west, half, height: H } = ARCH;
  const steel = 0xb9bfc4;
  const black = 0x1f2226;
  for (const x of [east, west])
    for (const s of [-1, 1]) {
      m.tube(V(x, 0, z + s * half), V(x, H + 0.9, z + s * half), 0.15, steel, 8);
      m.tube(V(x, H + 0.9, z + s * half), V(x, H + 1.25, z + s * half), 0.16, black, 8);
      for (const y of [1.1, H - 1.6, H]) m.tube(V(x, y - 0.17, z + s * half), V(x, y + 0.17, z + s * half), 0.26, black, 8);
    }
  for (const x of [east, west]) m.tube(V(x, H + 0.7, z - half), V(x, H + 0.7, z + half), 0.07, steel, 5);
  // échelle courbe au-dessus de l'allée
  const n = 14;
  const arc = (i: number, s: number): THREE.Vector3 => {
    const f = i / n;
    return V(east + (west - east) * f, H + 1.25 * Math.sin(Math.PI * f), z + s * half);
  };
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) m.tube(arc(i, s), arc(i + 1, s), 0.11, steel, 6);
  for (let i = 1; i < n; i++) {
    m.tube(arc(i, -1), arc(i, 1), 0.055, 0x8d949a, 5);
    for (const s of [-0.5, 0.5]) m.tube(arc(i, s).setY(arc(i, s).y - 0.4), arc(i, s), 0.05, black, 4);
  }
  // tubes de descente, côté ouest
  for (const s of [-1, 1]) {
    let p = V(west, H, z + s * half);
    for (let i = 1; i <= 6; i++) {
      const f = i / 6;
      const q = V(west - 5.2 * f, H * (1 - f * f * 0.55 - f * 0.45), z + s * (half + 0.3 * f));
      m.tube(p, q, 0.11, steel, 6);
      p = q;
    }
  }
  // panneau à prises, bombé, côté est : du sol au portique
  const k = 7;
  const q = (i: number, s: number, d = 0): THREE.Vector3 => {
    const [x, y] = panelAt(i / k, d);
    return V(x, y, z + s * half);
  };
  for (let i = 0; i < k; i++) {
    m.poly([q(i, -0.85), q(i + 1, -0.85), q(i + 1, 0.85), q(i, 0.85)], 0x66707b, V(1, 0.7, 0));
    m.poly([q(i, -0.85, -0.12), q(i + 1, -0.85, -0.12), q(i + 1, 0.85, -0.12), q(i, 0.85, -0.12)], 0x59636e, V(-1, -0.7, 0));
    for (const s of [-1, 1]) m.tube(q(i, s), q(i + 1, s), 0.1, steel, 6);
    // prises noires des deux côtés
    for (const [s, d] of [[((i * 5) % 7) / 7 - 0.45, 0.1], [((i * 3 + 2) % 7) / 7 - 0.5, -0.2]] as const) {
      const a = q(i, s, d).lerp(q(i + 1, s, d), 0.5);
      m.add(new THREE.IcosahedronGeometry(0.15, 0), new THREE.Matrix4().setPosition(a), black);
    }
  }
}

function planting(t: Town): void {
  const rand = t.rand;
  const clear = (x: number, z: number, d = 8.5): boolean => t.free(x, z, d, 5);
  // platanes : gros sujets, plusieurs dans des jardinières rondes noires
  const planes: [number, number, number, boolean][] = [
    [-21.6, 126.6, 1, false], [-19.4, 147, 0.9, false],  [-53, 137.6, 1.15, false], [-54, 150.4, 1.2, false], [-54.6, 161.5, 1.15, false], [-28.6, 156, 1.02, true], [-54.5, 122.4, 1.18, false], [-57, 144.8, 1.05, true], [-64, 131, 1.08, false], [-70, 119, 1, false], [-82, 116, 1.1, false], [-76, 139, 1.05, false], [-49, 178, 1.1, true], [-39, 186.6, 1.1, true], [-27.5, 189.4, 1.05, false], [-16, 188.4, 1.12, true], [-5, 184.4, 1, false], [-12, 197, 1.1, false], [-33, 197.5, 1.12, false], [-68, 150, 1, false],
  ];
  for (const [x, z, s, pot] of planes) {
    if (!clear(x, z, 8.6)) continue;
    t.planes.push({ x, z, s: s * 1.05, sy: s * (0.98 + rand() * 0.16), yaw: rand() * 6.28 });
    if (pot) {
      const r = 2.1;
      if (!clear(x, z, r + 7.6)) continue;
      const n = 14;
      for (let i = 0; i < n; i++) {
        const a = (i + 0.5) * ((2 * Math.PI) / n);
        t.box(x + r * Math.cos(a), 0.27, z + r * Math.sin(a), 0.16, 0.54, 1, -a, PAL.black);
      }
      t.disc(x, z, r, r, 0.4, PAL.soil);
    }
  }
  for (const [x, z, s] of [[-44, 193, 1], [-38.5, 195, 0.8], [-21, 196, 1.1], [-79, 128, 0.9]] as const) t.conifers.push({ x, z, s, yaw: rand() * 6 });
  // haies de bambous autour des jeux
  const hedge = (x: number, z: number, h: number): void => {
    if (!clear(x, z, 9.4)) return;
    t.bush(x, h * 0.45, z, 1.5, h * 0.62, 1.25, [0x6f8f3e, 0x5f8238, 0x7d9a48][Math.floor(rand() * 3)], 1);
    t.tuft(x, z, 1.5, h * 0.75, 16, [0x7f9f47, 0x6a8c3e, 0x93ab55], h * 0.45);
  };
  for (let a = 0.1; a < 2; a += 0.075) hedge(-26 + 29.4 * Math.cos(a) + rand() * 0.6, 157 + 29.4 * Math.sin(a), 2.1 + rand() * 0.8);
  // grande haie de lierre au fond, dans l'axe de la rue Caventou, devant l'immeuble gris
  for (let k = 0; k < 14; k++) {
    const a = 1.98 + k * 0.08;
    const [x, z] = [-26 + 29.4 * Math.cos(a), 157 + 29.4 * Math.sin(a)];
    if (clear(x, z, 9)) t.bush(x, 1.4, z, 1.8, 1.9, 1.5, [0x4a7332, 0x55803a, 0x3f662c][k % 3], 1);
  }
  // haie basse à feuilles brunes et herbes hautes à droite de l'allée
  for (let k = 0; k < 13; k++) {
    const [x, z] = [-53.4 - rand() * 2.6, 118 + k * 2.1];
    if (!clear(x, z, 8.8)) continue;
    t.tuft(x, z, 0.8, 0.95, 26, [0x9a5a3c, 0x86492f, 0xb0704a, 0x6e4a34]);
  }
  for (let k = 0; k < 26; k++) {
    const [x, z] = [-67 - rand() * 22, 116 + rand() * 30];
    t.tuft(x, z, 1.5, 1.1, 22, [0xa9a45c, 0x8d9c4c, 0xbbae6b]);
  }
  // lampadaires fins de l'allée, public adulte derrière la haie
  for (const [x, z] of [[-55.6, 131], [-58, 149], [-17.5, 150]] as const) if (clear(x, z, 8.2)) t.lamps.push({ x, z, yaw: Math.PI / 2, sy: 0.8 });
  for (const [x, z] of [[-57.6, 119.5], [-58.6, 121.2], [-59, 126.5], [-59.4, 128], [-59.4, 134.5], [-60.2, 136], [-60, 140.5]] as const) if (clear(x, z, 9)) t.people.push({ x, z, yaw: Math.PI / 2 - 0.2 + rand() * 0.4 });
}
