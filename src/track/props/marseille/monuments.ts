/**
 * Marseille — monuments, reconnaissables par leur silhouette (docs/research-cities-3.md §B1) :
 * Notre-Dame-de-la-Garde (rocher, clocher carré à bandes, Vierge dorée), MuCEM (cube à résille noire +
 * passerelle), fort Saint-Jean (tour carrée), cathédrale de la Major (bandes, coupoles), ombrière du
 * Vieux-Port (toit miroir), église des Réformés (flèches jumelles), château d'If, fort Saint-Nicolas.
 * Tout est fusionné dans le décor statique (`k`) ; l'or dans un lot émissif à part (`gold`).
 */
import * as THREE from 'three';
import type { Skin } from '../bruxelles/skin';
import type { PropKit } from '../londres/kit';
import { MRS, placeY } from './kit';
import { MARSEILLE } from './layout';

/** Pierre verte patinée des coupoles et des toits. */
const LEAF = 0x7c9a88;

/**
 * Corps de bâtiment habillé de travées peintes (assises blanches et vertes, baies en plein cintre) sur ses quatre
 * faces ; `rows` : nombre d'étages de travées.
 */
function clad(k: PropKit, skin: Skin, m: THREE.Matrix4, x: number, y: number, z: number, sx: number, h: number, sz: number, bay: number, rows = 1, cell = 'nef'): void {
  k.box(x, y, z, sx, h, sz, MRS.white, 0, m);
  for (let q = 0; q < 4; q++) {
    const w = q % 2 ? sz : sx;
    const d = (q % 2 ? sx : sz) / 2 + 0.05;
    const f = new THREE.Matrix4().makeRotationY((q * Math.PI) / 2).setPosition(x, 0, z).premultiply(m);
    const n = Math.max(1, Math.round(w / bay));
    for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) skin.panel(f, -w / 2 + (w * i) / n, -w / 2 + (w * (i + 1)) / n, y + (h * r) / rows, y + (h * (r + 1)) / rows, d, cell);
  }
}

/** Notre-Dame-de-la-Garde sur son rocher. `ground` = altitude du parvis. */
export function notreDameDeLaGarde(k: PropKit, skin: Skin, gold: PropKit, ground: number): void {
  const g = MARSEILLE.garde;
  // orientation : clocher à l'ouest (vers la mer), nef vers l'est
  const rockM = placeY(g.x, ground, g.z, Math.PI / 2 + 0.15);
  // Rocher + fortifications (soubassement)
  k.prim('cyl8', 0, -9, 0, 30, 20, 24, MRS.rock, 0.2, rockM);
  k.prim('cyl8', 0, -1.2, 0, 25, 2.6, 20, MRS.limestoneShade, 0.2, rockM);
  // parement de l'ancien fort : moellons clairs sur les huit pans du soubassement
  {
    const corner = (i: number): THREE.Vector3 => {
      const a = (i * Math.PI) / 4;
      const [x, z] = [30.1 * Math.sin(a), 24.1 * Math.cos(a)];
      return new THREE.Vector3(x * Math.cos(0.2) + z * Math.sin(0.2), 0, z * Math.cos(0.2) - x * Math.sin(0.2)).applyMatrix4(rockM);
    };
    for (let i = 0; i < 8; i++) {
      const [a, b] = [corner(i), corner(i + 1)];
      for (let j = 0; j < 3; j++)
        for (let r = 0; r < 4; r++) {
          const [p, q] = [a.clone().lerp(b, j / 3), a.clone().lerp(b, (j + 1) / 3)];
          const [y0, y1] = [ground - 19 + r * 5, ground - 14 + r * 5];
          skin.quad([p.x, y0, p.z], [q.x, y0, q.z], [q.x, y1, q.z], [p.x, y1, p.z], 'calcaire');
        }
    }
  }
  for (const [bx, bz] of [[-22, 0], [20, 10], [16, -12], [-8, 17]] as const) k.box(bx, -6, bz, 9, 7.5, 9, MRS.limestoneShade, 0.4, rockM);
  // la basilique est légèrement agrandie (×1,25) : silhouette lisible depuis tout le circuit
  const m = rockM.clone().multiply(new THREE.Matrix4().makeScale(1.25, 1.25, 1.25));
  // Nef (bandes)
  clad(k, skin, m, 0, 0, 4, 11, 12, 30, 6);
  for (const s of [-1, 1]) for (let i = 0; i <= 5; i++) k.box(s * 5.75, 0, -11 + i * 6, 0.7, 11.4, 0.9, MRS.white, 0, m); // contreforts
  k.gable(m, 0, 12, 4, 11.6, 3.2, 30.4, LEAF);
  // Coupole (tambour + dôme) à la croisée, abside
  clad(k, skin, m, 0, 12, 13, 8, 4, 8, 2.7);
  k.dome(0, 16, 13, 4.6, 4.6, MRS.white, m);
  k.cone(0, 20.4, 13, 0.6, 2, MRS.gold, m);
  k.prim('cyl8', 0, 6, 20.5, 5.2, 12, 5.2, MRS.white, 0, m);
  k.dome(0, 12, 20.5, 5.2, 3, LEAF, m);
  // Clocher carré à l'ouest
  const tz = -15;
  clad(k, skin, m, 0, 0, tz, 10, 27, 10, 10, 2);
  for (const y of [13.2, 26.6]) k.box(0, y, tz, 10.6, 0.6, 10.6, MRS.white, 0, m);
  // étage du beffroi : plus étroit, baies sombres
  k.box(0, 27, tz, 8.6, 9, 8.6, MRS.white, 0, m);
  for (const s of [-1, 1]) {
    k.box(s * 2, 29, tz - 4.35, 1.4, 5, 0.1, MRS.black, 0, m);
    k.box(s * 2, 29, tz + 4.35, 1.4, 5, 0.1, MRS.black, 0, m);
    k.box(-4.35, 29, tz + s * 2, 0.1, 5, 1.4, MRS.black, 0, m);
    k.box(4.35, 29, tz + s * 2, 0.1, 5, 1.4, MRS.black, 0, m);
  }
  for (const [cx, cz] of [[-4.3, -4.3], [4.3, -4.3], [-4.3, 4.3], [4.3, 4.3]] as const) k.cone(cx, 36, tz + cz, 0.7, 2.6, LEAF, m);
  // Piédestal (cylindrique) puis la Vierge dorée (≈ 11 m), émissive : un point d'or visible de partout
  k.box(0, 36, tz, 6.4, 1.6, 6.4, MRS.limestoneShade, 0, m);
  k.prim('cyl8', 0, 41, tz, 2.4, 7, 2.4, MRS.white, 0, m);
  gold.prim('cyl8', 0, 44.8, tz, 2.7, 0.6, 2.7, MRS.gold, 0, m);
  gold.cone(0, 45, tz, 2.1, 8.5, MRS.gold, m); // robe
  gold.prim('cyl8', 0, 51.6, tz, 1.05, 3.2, 1.05, MRS.gold, 0, m); // buste
  gold.prim('dome', 0, 53.1, tz, 0.95, 1.4, 0.95, MRS.gold, 0, m); // tête
  gold.prim('box', 0.9, 51.6, tz - 0.9, 1.1, 1.6, 1.1, MRS.gold, 0.6, m); // l'Enfant
  gold.prim('torus', 0, 54.6, tz, 0.9, 0.9, 0.9, MRS.gold, 0, m, Math.PI / 2); // couronne
  // Parvis : drapeaux génériques et lampadaires (petites touches)
  for (const s of [-1, 1]) k.box(s * 9, 0, -26, 0.2, 7, 0.2, MRS.steel, 0, m);
}

/** MuCEM : cube sur la jetée J4, résille de béton sombre, rampe, passerelle vers le fort Saint-Jean. */
export function mucem(k: PropKit, fortTopY: number): void {
  const c = MARSEILLE.mucem;
  const y0 = MARSEILLE.j4.y;
  const h = c.h;
  const s = c.half;
  // noyau vitré (en retrait)
  k.box(c.x, y0, c.z, 2 * s - 4, h - 0.6, 2 * s - 4, 0x5d6a75);
  k.box(c.x, y0 + h - 0.6, c.z, 2 * s, 0.6, 2 * s, MRS.concrete);
  // résille : poteaux arborescents + diagonales, sur les 4 faces
  const col = MRS.concrete;
  const n = 16;
  for (let face = 0; face < 4; face++) {
    const ang = (face * Math.PI) / 2;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const P = (u: number, y: number): THREE.Vector3 => new THREE.Vector3(c.x + ca * u - sa * s, y, c.z + sa * u + ca * s);
    for (let i = 0; i <= n; i++) {
      const u = -s + (2 * s * i) / n;
      k.beam(P(u, y0), P(u, y0 + h), 0.45, col);
      if (i < n) {
        const u1 = -s + (2 * s * (i + 1)) / n;
        const mid = y0 + h * (0.3 + 0.4 * (((i * 7) % 5) / 4));
        k.beam(P(u, y0 + 0.2), P(u1, mid), 0.34, col);
        k.beam(P(u1, mid), P(u, y0 + h - 0.3), 0.34, col);
        k.beam(P(u, mid), P(u1, y0 + h * 0.8), 0.26, col);
      }
    }
    k.beam(P(-s, y0 + h * 0.5), P(s, y0 + h * 0.52), 0.25, col);
  }
  // résille du toit-terrasse (bord)
  for (let i = 0; i < 8; i++) {
    const u = -s + (2 * s * (i + 0.5)) / 8;
    k.box(c.x + u, y0 + h, c.z, 0.35, 0.5, 2 * s, col);
  }
  // passerelle (fine, noire) du toit vers le fort Saint-Jean, au-dessus de la Corniche
  const f = MARSEILLE.fort;
  const a = new THREE.Vector3(c.x + s, y0 + h - 0.4, c.z + 6);
  const b = new THREE.Vector3(f.x0 + 4, fortTopY, (f.z0 + f.z1) / 2 + 4);
  k.beam(a, b, 2.4, MRS.black);
  k.beam(a.clone().setY(a.y + 1.1), b.clone().setY(b.y + 1.1), 0.12, MRS.steel);
  // la passerelle est « aplatie » : un second faisceau élargit le tablier
  k.beam(a.clone().setZ(a.z + 1), b.clone().setZ(b.z + 1), 2.4, MRS.black);
  // jetée J4 : quai
  const j = MARSEILLE.j4;
  k.box((j.x0 + j.x1) / 2, -2, (j.z0 + j.z1) / 2, j.x1 - j.x0, j.y + 2.05, j.z1 - j.z0, MRS.quay);
}

/** Fort Saint-Jean : remparts ocre, tour carrée du roi René, tour ronde du Fanal. `y` = sol. */
export function fortSaintJean(k: PropKit, y: number): number {
  const f = MARSEILLE.fort;
  const top = y + 9;
  const t = 3.2;
  const col = MRS.ochreLight;
  const cx = (f.x0 + f.x1) / 2;
  const cz = (f.z0 + f.z1) / 2;
  k.box(cx, y - 4, f.z0 + t / 2, f.x1 - f.x0, 13, t, col);
  k.box(cx, y - 4, f.z1 - t / 2, f.x1 - f.x0, 13, t, col);
  k.box(f.x0 + t / 2, y - 4, cz, t, 13, f.z1 - f.z0, col);
  k.box(f.x1 - t / 2, y - 4, cz, t, 13, f.z1 - f.z0, col);
  // créneaux
  for (let x = f.x0 + 2; x < f.x1 - 1; x += 3.4) {
    k.box(x, top, f.z0 + t / 2, 1.6, 1, t, col);
    k.box(x, top, f.z1 - t / 2, 1.6, 1, t, col);
  }
  // cour intérieure
  k.box(cx, y - 2, cz, f.x1 - f.x0 - 2 * t, 8.6, f.z1 - f.z0 - 2 * t, MRS.garrigue);
  // tour du roi René (carrée, haute) côté passe
  const rx = f.x0 + 9;
  const rz = f.z1 - 8;
  k.box(rx, y - 2, rz, 12, 26, 12, MRS.ochre);
  for (const [dx, dz] of [[-5, -5], [5, -5], [-5, 5], [5, 5], [0, -5], [0, 5], [-5, 0], [5, 0]] as const) k.box(rx + dx, y + 24, rz + dz, 2, 1.4, 2, MRS.ochre);
  // tour du Fanal (ronde)
  k.cyl(f.x1 - 6, y - 2, f.z0 + 6, 4.4, 20, MRS.ochreLight);
  k.cone(f.x1 - 6, y + 18, f.z0 + 6, 3.2, 3.5, MRS.terracotta);
  return top;
}

/** Cathédrale de la Major : nef à bandes, coupoles néo-byzantines, deux tours de façade. */
export function laMajor(k: PropKit, skin: Skin, y: number): void {
  const mj = MARSEILLE.major;
  const m = placeY(mj.x, y, mj.z, 0.1);
  clad(k, skin, m, 0, 0, 0, 46, 16, 14, 7);
  k.box(0, -4, 0, 46.6, 4.2, 14.6, MRS.limestoneShade, 0, m);
  // bas-côtés
  for (const s of [-1, 1]) {
    clad(k, skin, m, 0, 0, s * 9.4, 38, 8.6, 5, 5.4);
    k.box(0, 8.6, s * 9.4, 38.6, 0.5, 5.6, LEAF, 0, m);
  }
  k.gable(m, 0, 16, 0, 14.4, 3.4, 46.4, LEAF, Math.PI / 2);
  // coupole principale (croisée) + tambour
  k.prim('cyl8', 8, 22, 0, 8, 9, 8, MRS.white, 0, m);
  clad(k, skin, m, 8, 16.5, 0, 12, 4, 12, 3);
  k.dome(8, 26.5, 0, 8, 8, LEAF, m);
  for (let i = 0; i < 8; i++) k.box(8 + 8.05 * Math.cos(i * 0.785), 18.6, 8.05 * Math.sin(i * 0.785), 1.1, 6.4, 1.1, MRS.window, -i * 0.785, m);
  k.cone(8, 34.3, 0, 1, 3, MRS.white, m);
  // coupoles secondaires
  for (const dx of [-8, 20]) {
    k.prim('cyl8', dx, 18, 0, 4.2, 4, 4.2, MRS.white, 0, m);
    k.dome(dx, 20, 0, 4.2, 4.2, LEAF, m);
  }
  // deux tours de façade (ouest) à petites coupoles
  for (const s of [-1, 1]) {
    clad(k, skin, m, -25, 0, s * 6.6, 6, 26, 6, 6, 2);
    k.box(-25, -4, s * 6.6, 6.6, 4.2, 6.6, MRS.limestoneShade, 0, m);
    k.prim('cyl8', -25, 27.5, s * 6.6, 2.4, 3, 2.4, MRS.white, 0, m);
    k.dome(-25, 29, s * 6.6, 2.6, 3.2, LEAF, m);
  }
  // porche monumental entre les tours, perron
  {
    const f = new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(-25, 0, 0).premultiply(m);
    k.box(-24.4, 0, 0, 4, 19, 7.4, MRS.white, 0, m);
    skin.panel(f, -3.7, 3.7, 0, 19, 1.5, 'parvis');
    k.gable(f, 0, 19, -0.5, 7.6, 2.4, 4, LEAF);
    for (let i = 0; i < 4; i++) k.box(0, -4, 5.5 - i * 1.2, 22 - i * 1.4, 2.7 + i * 0.42, 9, i % 2 ? MRS.limestone : MRS.quay, 0, f);
  }
  // abside
  k.prim('cyl8', 23, 4.5, 0, 7, 15, 7, MRS.white, 0, m);
  k.dome(23, 12, 0, 7, 4, LEAF, m);
}

/** Ombrière de Foster : grand toit plat miroir sur piliers fins, au-dessus de la grille de départ. */
export function ombriere(k: PropKit, y: number): void {
  const o = MARSEILLE.ombriere;
  const top = y + o.y;
  k.box(o.x, top, o.z, 2 * o.hx, 0.35, 2 * o.hz, MRS.mirror);
  // sous-face : reflets (le quai, l'eau, la foule)
  const refl = [MRS.azure, MRS.ochre, MRS.red, 0x3a6ea5, MRS.cream, MRS.navy];
  let n = 0;
  for (let x = -o.hx + 1.5; x < o.hx - 1; x += 2.6) {
    for (let z = -o.hz + 1.5; z < o.hz - 1; z += 2.8) {
      n++;
      const c = (n * 7) % 11 < 3 ? refl[n % refl.length] : x < -6 ? 0x9ec6dc : 0xd5dde2;
      k.box(o.x + x + ((n * 13) % 5) * 0.12, top - 0.04, o.z + z, 1.3, 0.04, 1.1, c);
    }
  }
  for (const sx of [-1, 1]) {
    for (let z = -o.hz + 3; z <= o.hz - 3 + 1e-6; z += (2 * o.hz - 6) / 3) {
      k.cyl(o.x + sx * (o.hx + 1.2), y - 0.5, o.z + z, 0.18, o.y + 0.9, MRS.steel);
    }
  }
}

/** Église Saint-Vincent-de-Paul (« les Réformés ») : deux flèches néo-gothiques au bout de la Canebière. */
export function reformes(k: PropKit, y: number): void {
  const r = MARSEILLE.reformes;
  const m = placeY(r.x, y, r.z, -Math.PI / 2);
  k.box(0, 0, 14, 22, 20, 34, MRS.cream, 0, m);
  k.gable(m, 0, 20, 14, 22.4, 8, 34.4, MRS.limestoneShade);
  for (const s of [-1, 1]) {
    k.box(s * 7, 0, -3, 7, 34, 7, MRS.cream, 0, m);
    k.cone(s * 7, 34, -3, 4.6, 22, MRS.limestoneShade, m, true, Math.PI / 4);
  }
  k.box(0, 6, -6.6, 5, 9, 0.3, MRS.window, 0, m); // rosace / portail
}

/** Château d'If : îlot rocheux, fort carré à trois tours rondes. */
export function chateauIf(k: PropKit): void {
  const c = MARSEILLE.chateauIf;
  const m = placeY(c.x, 0, c.z, 0.3);
  k.prim('cyl8', 0, -1, 0, 52, 8, 34, MRS.rock, 0.3, m);
  k.prim('cyl6', -10, 3, 6, 30, 4, 22, MRS.rockShade, 0.5, m);
  k.box(4, 4, 0, 18, 11, 18, MRS.limestone, 0, m);
  for (const [dx, dz] of [[-5, -9], [13, -9], [13, 9]] as const) {
    k.cyl(dx, 4, dz, 3.4, 14, MRS.limestone, m);
    k.box(dx, 18, dz, 1.4, 1, 1.4, MRS.limestoneShade, 0, m);
  }
  k.box(-20, 3, 10, 26, 3, 2, MRS.limestoneShade, 0, m); // enceinte basse
}

/** Îles du Frioul (silhouettes blanches, au large). */
export function frioul(k: PropKit): void {
  for (const [x, z, sx, sz, h, ry] of [
    [-820, -120, 140, 46, 14, 0.4],
    [-900, 120, 180, 60, 20, -0.2],
    [-760, 260, 70, 30, 9, 0.8],
  ] as const) {
    k.prim('cyl8', x, h / 2 - 3, z, sx / 2, h, sz / 2, MRS.rock, ry);
    k.prim('cyl6', x + 10, h - 1, z - 4, sx / 4, 4, sz / 4, MRS.rockShade, ry + 0.3);
  }
}

/** Fort Saint-Nicolas (rive sud de la passe) : bastions bas en étoile, pierre rosée. */
export function saintNicolas(k: PropKit, y: number): void {
  const n = MARSEILLE.saintNicolas;
  const m = placeY(n.x, y, n.z, 0.2);
  k.box(0, -3, 0, 54, 12, 22, 0xd9a888, 0, m);
  for (const [dx, dz] of [[-27, 0], [27, 0], [0, 11]] as const) k.box(dx, -3, dz, 10, 12, 10, 0xc99878, Math.PI / 4, m);
  k.box(-12, 9, 0, 10, 6, 10, 0xd9a888, 0, m);
}

/**
 * Calanques : massif de calcaire blanc au sud, du bord de mer aux crêtes, entaillé de vallons et taché de pins, qui
 * s'avance en cap dans la mer. Un seul relief à mailles brisées (≈ 700 triangles), hors de portée des ombres.
 */
export function calanques(k: PropKit, coast: (z: number) => number): void {
  const NX = 26;
  const NZ = 13;
  const Z0 = 455;
  const DZ = 34;
  const noise = (a: number, b: number): number => {
    const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const rows: THREE.Vector3[][] = [];
  for (let j = 0; j <= NZ; j++) {
    const z = Z0 + j * DZ;
    const west = coast(z) - 14 - 85 * Math.exp(-(((z - 690) / 90) ** 2)) - 46 * Math.exp(-(((z - 545) / 32) ** 2));
    const row: THREE.Vector3[] = [];
    for (let i = 0; i <= NX; i++) {
      const u = i / NX;
      const x = west + (230 - west) * u ** 1.35;
      // montée raide depuis la mer, crêtes aiguës, vallons tous les 120 m
      const shore = Math.min(1, i / 3.2);
      const ridge = 0.45 + 0.55 * Math.abs(Math.sin(z * 0.021 + x * 0.006)) + 0.35 * (noise(i, j) - 0.5);
      const front = Math.min(1, j / 3.5);
      const h = i === 0 ? -2.5 : (34 + 62 * Math.min(1, j / NZ + 0.25)) * ridge * shore * (0.25 + 0.75 * front);
      row.push(new THREE.Vector3(x + (noise(j, i) - 0.5) * 9, j === 0 ? -1 : h, z + (noise(i + 9, j) - 0.5) * 16));
    }
    rows.push(row);
  }
  const up = new THREE.Vector3(0, 1, 0);
  const n = new THREE.Vector3();
  const e = new THREE.Vector3();
  const tones = [0xf3eee0, 0xe4dcc8, 0xd3cab6].map((c) => new THREE.Color(c));
  const pines = [0x8aa05a, 0x78924e].map((c) => new THREE.Color(c));
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, seed: number): void => {
    n.subVectors(b, a).cross(e.subVectors(c, a)).normalize();
    const low = Math.min(a.y, b.y, c.y);
    const flat = Math.abs(n.y);
    k.batch.tri(a, b, c, flat > 0.72 && low > 3 && seed % 3 ? pines[seed % 2] : tones[seed % 3], up);
  };
  for (let j = 0; j < NZ; j++)
    for (let i = 0; i < NX; i++) {
      const [a, b, c, d] = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]];
      const s = i * 7 + j * 13;
      if ((i + j) % 2) {
        tri(a, b, c, s);
        tri(a, c, d, s + 1);
      } else {
        tri(a, b, d, s);
        tri(b, c, d, s + 1);
      }
    }
  // aiguilles et îlots au pied du cap
  for (const [x, z, r, h] of [[-505, 560, 9, 17], [-545, 640, 16, 21], [-590, 700, 24, 28], [-660, 730, 34, 22], [-470, 500, 7, 10]] as const) {
    k.prim('cyl6', x, h * 0.2 - 2, z, r, h * 0.55, r * 0.8, MRS.rock, x);
    k.cone(x, h * 0.4 - 2, z, r * 0.72, h * 0.75, MRS.limestone, undefined, true, z);
  }
}
