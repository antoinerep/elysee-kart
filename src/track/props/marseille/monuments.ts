/**
 * Marseille — monuments, reconnaissables par leur silhouette (docs/research-cities-3.md §B1) :
 * Notre-Dame-de-la-Garde (rocher, clocher carré à bandes, Vierge dorée), MuCEM (cube à résille noire +
 * passerelle), fort Saint-Jean (tour carrée), cathédrale de la Major (bandes, coupoles), ombrière du
 * Vieux-Port (toit miroir), église des Réformés (flèches jumelles), château d'If, fort Saint-Nicolas.
 * Tout est fusionné dans le décor statique (`k`) ; l'or dans un lot émissif à part (`gold`).
 */
import * as THREE from 'three';
import { MRS, PropKit, placeY } from './kit';
import { MARSEILLE } from './layout';

/** Empilement de bandes horizontales alternées (style romano-byzantin blanc / vert). */
function bandedBox(
  k: PropKit,
  m: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  sx: number,
  h: number,
  sz: number,
  band: number,
  c0: number = MRS.white,
  c1: number = MRS.green,
): void {
  const n = Math.max(1, Math.round(h / band));
  const bh = h / n;
  for (let i = 0; i < n; i++) k.box(x, y + i * bh, z, sx, bh, sz, i % 2 === 0 ? c0 : c1, 0, m);
}

/** Notre-Dame-de-la-Garde sur son rocher. `ground` = altitude du parvis. */
export function notreDameDeLaGarde(k: PropKit, gold: PropKit, ground: number): void {
  const g = MARSEILLE.garde;
  // orientation : clocher à l'ouest (vers la mer), nef vers l'est
  const rockM = placeY(g.x, ground, g.z, Math.PI / 2 + 0.15);
  // Rocher + fortifications (soubassement)
  k.prim('cyl8', 0, -9, 0, 30, 20, 24, MRS.rock, 0.2, rockM);
  k.prim('cyl8', 0, -1.2, 0, 25, 2.6, 20, MRS.limestoneShade, 0.2, rockM);
  for (const [bx, bz] of [[-22, 0], [20, 10], [16, -12], [-8, 17]] as const) k.box(bx, -6, bz, 9, 7.5, 9, MRS.limestoneShade, 0.4, rockM);
  // la basilique est légèrement agrandie (×1,25) : silhouette lisible depuis tout le circuit
  const m = rockM.clone().multiply(new THREE.Matrix4().makeScale(1.25, 1.25, 1.25));
  // Nef (bandes)
  bandedBox(k, m, 0, 0, 4, 11, 12, 30, 1.5);
  k.gable(m, 0, 12, 4, 11.6, 3.2, 30.4, MRS.green);
  // Coupole (tambour + dôme) à la croisée, abside
  bandedBox(k, m, 0, 12, 13, 8, 4, 8, 1);
  k.dome(0, 16, 13, 4.6, 4.6, MRS.white, m);
  k.cone(0, 20.4, 13, 0.6, 2, MRS.gold, m);
  k.prim('cyl8', 0, 6, 20.5, 5.2, 12, 5.2, MRS.white, 0, m);
  k.dome(0, 12, 20.5, 5.2, 3, MRS.green, m);
  // Clocher carré à l'ouest
  const tz = -15;
  bandedBox(k, m, 0, 0, tz, 10, 27, 10, 2.25);
  // étage du beffroi : plus étroit, baies sombres
  k.box(0, 27, tz, 8.6, 9, 8.6, MRS.white, 0, m);
  for (const s of [-1, 1]) {
    k.box(s * 2, 29, tz - 4.35, 1.4, 5, 0.1, MRS.black, 0, m);
    k.box(s * 2, 29, tz + 4.35, 1.4, 5, 0.1, MRS.black, 0, m);
    k.box(-4.35, 29, tz + s * 2, 0.1, 5, 1.4, MRS.black, 0, m);
    k.box(4.35, 29, tz + s * 2, 0.1, 5, 1.4, MRS.black, 0, m);
  }
  for (const [cx, cz] of [[-4.3, -4.3], [4.3, -4.3], [-4.3, 4.3], [4.3, 4.3]] as const) k.cone(cx, 36, tz + cz, 0.7, 2.6, MRS.green, m);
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
export function laMajor(k: PropKit, y: number): void {
  const mj = MARSEILLE.major;
  const m = placeY(mj.x, y, mj.z, 0.1);
  bandedBox(k, m, 0, -3, 0, 46, 19, 14, 1.6);
  k.gable(m, 0, 16, 0, 14.4, 3.4, 46.4, MRS.green, Math.PI / 2);
  // coupole principale (croisée) + tambour
  k.prim('cyl8', 8, 22, 0, 8, 9, 8, MRS.white, 0, m);
  bandedBox(k, m, 8, 17.5, 0, 12, 3, 12, 1);
  k.dome(8, 26.5, 0, 8, 8, MRS.green, m);
  k.cone(8, 34.3, 0, 1, 3, MRS.white, m);
  // coupoles secondaires
  for (const dx of [-8, 20]) {
    k.prim('cyl8', dx, 18, 0, 4.2, 4, 4.2, MRS.white, 0, m);
    k.dome(dx, 20, 0, 4.2, 4.2, MRS.green, m);
  }
  // deux tours de façade (ouest) à petites coupoles
  for (const s of [-1, 1]) {
    bandedBox(k, m, -25, -3, s * 5, 6, 29, 6, 1.6);
    k.prim('cyl8', -25, 27.5, s * 5, 2.4, 3, 2.4, MRS.white, 0, m);
    k.dome(-25, 29, s * 5, 2.6, 3.2, MRS.green, m);
  }
  // abside
  k.prim('cyl8', 23, 4.5, 0, 7, 15, 7, MRS.white, 0, m);
  k.dome(23, 12, 0, 7, 4, MRS.green, m);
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

/** Calanques : falaises blanches découpées plongeant dans l'eau turquoise (au sud, décor lointain). */
export function calanques(k: PropKit, coast: (z: number) => number): void {
  for (let i = 0; i < 9; i++) {
    const z = 420 + i * 62;
    const x = coast(z) - 6;
    const h = 26 + ((i * 37) % 5) * 7;
    k.prim('cone4', x - 8, h / 2 - 4, z, 30, h, 22, i % 2 ? MRS.rock : MRS.limestone, 0.5 + i * 0.7);
    k.prim('cone4', x - 30, h * 0.3 - 4, z + 22, 18, h * 0.6, 14, MRS.rockShade, 0.2 + i);
    k.prim('cyl6', x + 26, h * 0.25, z - 10, 26, h * 0.5, 22, MRS.pine, 0.3 * i);
  }
}
