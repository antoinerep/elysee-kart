/**
 * Bruxelles — monuments en primitives composées (silhouettes, docs/research-cities-3.md B2).
 * Tout est ajouté à un `PropKit` (un seul draw call pour le décor statique).
 *
 * Repère local de chaque fonction : base à y = 0 du repère `m` (placeY), +z = façade principale.
 */
import * as THREE from 'three';
import { BXP, PropKit } from './kit';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const L = (m: THREE.Matrix4, x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 => out.set(x, y, z).applyMatrix4(m);

/** Sphère plus fine que le dôme du kit (Atomium, lanternes). */
const SPHERE = new THREE.SphereGeometry(1, 14, 10);
/** Petite sphère (statues, cloches). */
const SPHERE_S = new THREE.SphereGeometry(1, 8, 5);
/** Cylindre à 12 pans (tambours, colonnes). */
const CYL12 = new THREE.CylinderGeometry(1, 1, 1, 12);

const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _n = new THREE.Vector3();
const _col = new THREE.Color();
const _back = new THREE.Matrix4();
const ROT_PI = new THREE.Matrix4().makeRotationY(Math.PI);

/** Rectangle plat sur la face +z locale (x0..x1, y0..y1) à la profondeur z ; `peak` > 0 : ogive (triangle au-dessus). */
function rectZ(k: PropKit, m: THREE.Matrix4, x0: number, y0: number, x1: number, y1: number, z: number, color: number, peak = 0): void {
  _n.set(0, 0, 1).transformDirection(m);
  _col.setHex(color);
  k.batch.quad(L(m, x0, y0, z, _a), L(m, x1, y0, z, _b), L(m, x1, y1, z, _c), L(m, x0, y1, z, _d), _col, _n);
  if (peak > 0) k.batch.tri(L(m, x0, y1, z, _a), L(m, x1, y1, z, _b), L(m, (x0 + x1) / 2, y1 + peak, z, _c), _col, _n);
}

function sphere(k: PropKit, m: THREE.Matrix4, x: number, y: number, z: number, r: number, color: number): void {
  _m.compose(_a.set(x, y, z), _q.identity(), _s.set(r, r, r)).premultiply(m);
  k.batch.add(r < 1.5 ? SPHERE_S : SPHERE, _m, color);
}

/**
 * Hôtel de ville (gothique, XVe) : longue façade +z à arcades, 3 étages de baies, balustrade à
 * pinacles, haut toit d'ardoise à lucarnes, tours d'angle, et flèche décalée (tour carrée →
 * 3 étages octogonaux ajourés → aiguille → saint Michel doré). Longueur `w` selon x.
 */
export function townHall(k: PropKit, m: THREE.Matrix4, w: number): number {
  const S = BXP.gothic;
  const SS = BXP.gothicShade;
  const d = 18;
  const h = 17;
  const zf = d / 2;
  const towerX = -w * 0.08; // décalée du centre (façade asymétrique)
  k.box(0, -0.6, 0, w, h + 0.6, d, S, 0, m);
  // arcades du rez-de-chaussée (ogives sombres)
  const nArc = Math.floor(w / 4.2);
  for (let i = 0; i < nArc; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / nArc;
    if (Math.abs(x - towerX) < 4) continue;
    rectZ(k, m, x - 1.3, 0, x + 1.3, 3.4, zf + 0.04, BXP.black, 1.2);
    k.box(x + w / nArc / 2, 0, zf + 0.25, 0.6, 4.6, 0.5, SS, 0, m);
  }
  // étages : baies géminées, statues de niches (bandes), bandeaux
  for (let f = 0; f < 3; f++) {
    const y = 5.2 + f * 3.8;
    k.box(0, y - 0.5, zf + 0.06, w + 0.2, 0.3, 0.3, SS, 0, m);
    for (let i = 0; i < nArc; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / nArc;
      if (Math.abs(x - towerX) < 5) continue;
      rectZ(k, m, x - 0.95, y + 0.2, x - 0.15, y + 2.8, zf + 0.04, BXP.window, 0.5);
      rectZ(k, m, x + 0.15, y + 0.2, x + 0.95, y + 2.8, zf + 0.04, BXP.window, 0.5);
      rectZ(k, m, x + w / nArc / 2 - 0.18, y - 0.3, x + w / nArc / 2 + 0.18, y + 3.3, zf + 0.1, SS);
    }
  }
  // balustrade à pinacles
  k.box(0, h, zf - 0.4, w + 0.4, 1.1, 0.8, SS, 0, m);
  for (let x = -w / 2; x <= w / 2 + 1e-6; x += 2.8) k.cone(x, h + 1.1, zf - 0.4, 0.25, 1.6, SS, m, true);
  // toit d'ardoise + 2 rangs de lucarnes
  k.gable(m, 0, h, 0, d - 1, 11, w, BXP.slate, Math.PI / 2); // faîtage parallèle à la façade
  for (let r = 0; r < 2; r++) {
    for (let x = -w / 2 + 3; x < w / 2 - 2; x += 5) {
      if (Math.abs(x - towerX) < 6) continue;
      const zz = zf - 2.5 - r * 2.4;
      const yy = h + 1.2 + r * 3.4;
      k.box(x, yy, zz, 1.4, 1.8, 1.2, BXP.slateDark, 0, m);
      k.box(x, yy + 0.3, zz + 0.62, 0.8, 1.0, 0.05, BXP.window, 0, m);
      k.cone(x, yy + 1.8, zz, 0.9, 1.4, BXP.slateDark, m, true, Math.PI / 4);
    }
  }
  // tourelles d'angle
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2 - 0.6);
    k.cyl(x, 0, zf - 0.6, 1.5, h + 4, S, m, 8);
    k.cone(x, h + 4, zf - 0.6, 1.8, 5.5, BXP.slate, m);
    k.cone(x, h + 9.4, zf - 0.6, 0.15, 1.2, BXP.gold, m);
  }
  // Flèche
  const tz = zf - 3;
  const tb = 34;
  k.box(towerX, -0.6, tz, 11, tb + 0.6, 11, S, 0, m);
  k.box(towerX, 0, tz + 5.55, 4.2, 6.5, 0.1, BXP.black, 0, m); // porche
  k.prim('cone4', towerX, 7.4, tz + 5.56, 2.97, 1.8, 0.08, BXP.black, Math.PI / 4, m);
  for (let f = 0; f < 5; f++) k.box(towerX, 10 + f * 4.6, tz + 5.56, 1.2, 3, 0.08, BXP.window, 0, m);
  for (const [dx, dz] of [
    [-5.5, -5.5],
    [5.5, -5.5],
    [-5.5, 5.5],
    [5.5, 5.5],
  ]) {
    k.box(towerX + dx, 0, tz + dz, 1.3, tb + 2, 1.3, SS, 0, m); // contreforts
    k.cone(towerX + dx, tb + 2, tz + dz, 0.65, 3.4, SS, m, true, Math.PI / 4);
  }
  k.box(towerX, tb, tz, 12, 1, 12, SS, 0, m); // galerie
  let y = tb + 1;
  const stages: Array<[number, number]> = [
    [4.6, 8],
    [3.8, 7],
    [3.0, 6],
  ];
  for (const [r, hh] of stages) {
    k.cyl(towerX, y, tz, r, hh, S, m, 8);
    for (let i = 0; i < 8; i++) {
      // baies ajourées (sombres) + pinacles
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      k.prim('box', towerX + Math.cos(a) * r * 0.93, y + hh * 0.5, tz + Math.sin(a) * r * 0.93, 0.12, hh * 0.62, r * 0.5, BXP.black, -a, m);
      const ap = (i / 8) * Math.PI * 2;
      k.cone(towerX + Math.cos(ap) * r, y + hh, tz + Math.sin(ap) * r, 0.25, 1.8, SS, m, true);
    }
    k.cyl(towerX, y + hh, tz, r + 0.3, 0.5, SS, m, 8);
    y += hh + 0.5;
  }
  k.cone(towerX, y, tz, 2.4, 13, SS, m);
  for (let i = 0; i < 3; i++) k.cyl(towerX, y + 2 + i * 3.2, tz, 2.1 - i * 0.55, 0.3, BXP.gold, m, 8);
  y += 13;
  // saint Michel doré terrassant le dragon (stylisé)
  const G = BXP.gold;
  k.cone(towerX, y, tz, 0.7, 2.4, G, m);
  sphere(k, m, towerX, y + 2.7, tz, 0.4, G);
  k.prim('box', towerX - 0.6, y + 2.2, tz - 0.2, 0.1, 1.6, 0.8, G, 0, m, 0, 0.5);
  k.prim('box', towerX + 0.6, y + 2.2, tz - 0.2, 0.1, 1.6, 0.8, G, 0, m, 0, -0.5);
  L(m, towerX + 0.4, y + 1.4, tz + 0.2, _a);
  L(m, towerX + 0.2, y + 4.4, tz + 0.5, _b);
  k.beam(_a, _b, 0.12, G);
  return y + 3.2;
}

/** Maison du Roi (néogothique) : arcades, deux étages, galerie, tourelle centrale à flèche, pinacles. */
export function kingHouse(k: PropKit, m: THREE.Matrix4, w: number): void {
  const S = 0xd8ccb2;
  const SS = 0xb5a789;
  const d = 14;
  const h = 15;
  const zf = d / 2;
  k.box(0, -0.6, 0, w, h + 0.6, d, S, 0, m);
  const n = Math.floor(w / 4);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    k.box(x, 0, zf + 0.04, 2.6, 3.2, 0.1, BXP.black, 0, m);
    k.prim('cone4', x, 3.8, zf + 0.05, 1.84, 1.2, 0.08, BXP.black, Math.PI / 4, m);
    for (let f = 0; f < 2; f++) {
      k.box(x, 6 + f * 4, zf + 0.04, 1.6, 2.6, 0.08, BXP.window, 0, m);
      k.prim('cone4', x, 8.6 + f * 4 + 0.35, zf + 0.05, 1.13, 0.7, 0.06, BXP.window, Math.PI / 4, m);
    }
  }
  k.box(0, 5, zf + 0.1, w, 0.4, 0.8, SS, 0, m); // balcon
  k.box(0, h, zf - 0.3, w + 0.3, 1, 0.6, SS, 0, m);
  for (let x = -w / 2; x <= w / 2 + 1e-6; x += 3) k.cone(x, h + 1, zf - 0.3, 0.22, 1.6, SS, m, true);
  // toit (prismes le long de z, juxtaposés)
  for (let x = -w / 2 + 3; x < w / 2; x += 6) k.gable(m, x, h, 0, 6, 6, d - 1, BXP.slate);
  k.cyl(0, h, zf - 2, 2.2, 9, S, m, 8);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    k.prim('box', Math.cos(a) * 2.1, h + 6, zf - 2 + Math.sin(a) * 2.1, 0.1, 2.6, 1, BXP.black, -a, m);
  }
  k.cone(0, h + 9, zf - 2, 2.5, 9, BXP.slate, m);
  k.cone(0, h + 17.6, zf - 2, 0.2, 1.6, BXP.gold, m);
}

/**
 * Atomium (×0,75) : 9 sphères argentées aux sommets et au centre d'un cube posé sur une pointe,
 * reliées par 20 tubes (12 arêtes + 8 diagonales), 3 bipodes, pavillon d'accueil, bandeau vitré
 * dans la sphère haute. Base y = 0 sous la sphère basse. Renvoie la hauteur du sommet.
 */
export function atomium(k: PropKit, m: THREE.Matrix4): { top: number; centers: THREE.Vector3[]; radius: number } {
  const edge = 36;
  const r = 7;
  const tube = 2.1;
  const y0 = 9.5;
  const half = edge / 2;
  const diag = (edge * Math.sqrt(3)) / 2;
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 1, 1).normalize(), new THREE.Vector3(0, 1, 0));
  // petite rotation autour de y : une sphère basse face à la route
  const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 6);
  q.premultiply(qy);
  const cube = new THREE.Matrix4().compose(new THREE.Vector3(0, y0 + diag, 0), q, new THREE.Vector3(1, 1, 1)).premultiply(m);
  const verts: THREE.Vector3[] = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) verts.push(new THREE.Vector3(sx * half, sy * half, sz * half).applyMatrix4(cube));
  const center = new THREE.Vector3().applyMatrix4(cube);
  const S = BXP.silver;
  const SS = BXP.silverShade;
  // tubes : arêtes (sommets différant d'une coordonnée) + diagonales vers le centre
  for (let i = 0; i < 8; i++) {
    for (let j = i + 1; j < 8; j++) {
      const diff = (i ^ j) & 7;
      if (diff === 1 || diff === 2 || diff === 4) k.beam(verts[i], verts[j], tube, SS, true);
    }
    k.beam(verts[i], center, tube, SS, true);
  }
  for (const v of verts) sphere(k, new THREE.Matrix4(), v.x, v.y, v.z, r, S);
  sphere(k, new THREE.Matrix4(), center.x, center.y, center.z, r, S);
  // rivets de panneaux (taches sombres) sur chaque sphère
  const all = [...verts, center];
  for (const c of all) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      for (const el of [-0.45, 0.45]) {
        _a.set(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)).multiplyScalar(r * 0.97).add(c);
        k.prim('box', _a.x, _a.y, _a.z, 0.9, 0.9, 0.9, 0x8d97a3, a);
      }
    }
  }
  // sphère haute : bandeau vitré (restaurant / belvédère)
  let top = verts[0];
  let bottom = verts[0];
  for (const v of verts) {
    if (v.y > top.y) top = v;
    if (v.y < bottom.y) bottom = v;
  }
  k.prim('cyl8', top.x, top.y + 0.8, top.z, r * 1.01, 1.4, r * 1.01, BXP.glassDark);
  // bipodes vers les 3 sphères basses intermédiaires + fût central
  const inv = new THREE.Matrix4().copy(m).invert();
  const lower = verts.filter((v) => v !== bottom && v.y < center.y).slice(0, 3);
  for (const v of lower) {
    const local = v.clone().applyMatrix4(inv);
    const dir = new THREE.Vector2(local.x, local.z).normalize();
    for (const side of [-1, 1]) {
      L(m, local.x + dir.x * 4 - dir.y * side * 3, 0, local.z + dir.y * 4 + dir.x * side * 3, _a);
      _b.copy(v).add(new THREE.Vector3(0, -r * 0.6, 0));
      k.beam(_a, _b, 1.1, SS);
    }
  }
  L(m, 0, 0, 0, _a);
  _b.copy(bottom);
  k.beam(_a, _b, 2.4, SS, true);
  // pavillon d'accueil
  k.box(0, -0.4, 0, 14, 3.6, 10, 0xe9eef2, 0, m);
  k.box(0, 0.4, 5.02, 12, 2.2, 0.1, BXP.glassDark, 0, m);
  k.box(0, 3.2, 0, 14.6, 0.4, 10.6, SS, 0, m);
  return { top: top.y + r, centers: all, radius: r };
}

/**
 * Berlaymont : bâtiment en croix (4 ailes en X autour d'un noyau), verre bleuté à brise-soleil
 * horizontaux clairs, toit technique. Base y = 0.
 */
export function berlaymont(k: PropKit, m: THREE.Matrix4): void {
  const h = 34;
  const wing = 22;
  const wd = 9;
  const core = 0xb9c3cc;
  k.cyl(0, 0, 0, 7, h + 2, core, m, 8);
  const lens = [wing, wing * 0.9, wing, wing * 0.8];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2 + (i % 2 === 0 ? 0.08 : -0.08);
    const len = lens[i];
    const cx = Math.sin(a) * (len / 2 + 2);
    const cz = Math.cos(a) * (len / 2 + 2);
    k.prim('box', cx, h / 2, cz, wd, h, len, BXP.glass, a, m);
    for (let y = 2; y < h; y += 2.6) k.prim('box', cx, y, cz, wd + 0.3, 0.55, len + 0.2, 0xe4e9ee, a, m); // brise-soleil
    k.prim('box', cx, h + 0.4, cz, wd + 0.4, 0.8, len + 0.4, 0xd5dbe1, a, m);
    // extrémité arrondie
    const ex = Math.sin(a) * (len + 2);
    const ez = Math.cos(a) * (len + 2);
    k.cyl(ex, 0, ez, wd / 2, h, BXP.glass, m, 8);
    k.cyl(ex, h, ez, wd / 2 + 0.2, 0.8, 0xd5dbe1, m, 8);
  }
  k.box(0, h + 2, 0, 9, 3, 9, 0x9aa6b1, 0, m); // édicule technique
  k.cyl(0, 0, 0, 30, 0.3, 0xcfd6dc, m, 8); // parvis
}

/**
 * Arcades du Cinquantenaire, allégées : baie centrale praticable (30 m), deux baies latérales presque aussi hautes, piles
 * élancées à niche et colonnes engagées, attique mince, quadrige, et colonnades ouvertes (le parc se voit au travers).
 * Repère : x = travers de la route, z = le long ; base y = 0. `under` : profondeur des fondations.
 */
export function cinquantenaire(k: PropKit, m: THREE.Matrix4, under: number): void {
  const S = 0xeadfc6;
  const SS = 0xcdbf9f;
  const NICHE = 0xb7a886;
  const d = 6.4;
  const top = 28.6;
  const bronze = 0x4f6a58;
  const zf = d / 2;
  const bays: Array<[number, number, number]> = [
    [0, 15, 12.4],
    [-27.6, 8, 14],
    [27.6, 8, 14],
  ];
  // piles : [bord intérieur, bord extérieur]
  for (const [a, b] of [[-19.6, -15], [15, 19.6], [-40, -35.6], [35.6, 40]] as const) {
    const x = (a + b) / 2;
    const w = b - a;
    k.box(x, -under, 0, w, top + under, d, S, 0, m);
    k.box(x, 0, 0, w + 0.5, 1.3, d + 1.6, SS, 0, m);
    for (const sz of [-1, 1]) {
      for (const dx of [-1.55, 1.55]) k.cyl(x + dx, 1.3, sz * (zf + 0.35), 0.42, 10.6, 0xf6eedb, m, 6);
      k.box(x, 11.9, sz * (zf + 0.3), w + 0.5, 0.7, 0.9, SS, 0, m);
      const f = sz > 0 ? m : _back.multiplyMatrices(m, ROT_PI);
      const fx = sz * x;
      rectZ(k, f, fx - 0.85, 2.6, fx + 0.85, 7.6, zf + 0.03, NICHE, 0.9); // niche et statue
      k.cone(fx, 2.7, zf + 0.5, 0.5, 3.4, bronze, f, true);
      sphere(k, f, fx, 6.3, zf + 0.5, 0.36, bronze);
      rectZ(k, f, fx - 1.1, 14, fx + 1.1, 21.5, zf + 0.03, NICHE);
      rectZ(k, f, fx - 0.8, 14.3, fx + 0.8, 21.2, zf + 0.05, S);
      sphere(k, f, fx, 24.6, zf, 0.9, BXP.gold);
    }
    // flancs (vus en passant dessous) : panneau et niche
    for (const sx of [-1, 1]) {
      const f = new THREE.Matrix4().makeRotationY((sx * Math.PI) / 2).setPosition(x, 0, 0).premultiply(m);
      rectZ(k, f, -1.5, 2.4, 1.5, 8.2, w / 2 + 0.03, NICHE, 1.4);
      rectZ(k, f, -1.15, 2.7, 1.15, 8, w / 2 + 0.05, 0x8f9a86, 1.1);
      k.box(0, 11.6, w / 2, d + 0.6, 0.5, 0.5, SS, 0, f);
    }
  }
  const c = new THREE.Color(S);
  const light = new THREE.Color(0xf4ebd6);
  const cs = new THREE.Color(SS);
  const V = (x: number, y: number, z: number): THREE.Vector3 => L(m, x, y, z, new THREE.Vector3());
  const N = 12;
  for (const [cx, r, spring] of bays) {
    for (let i = 0; i < N; i++) {
      const [a0, a1] = [Math.PI - (i / N) * Math.PI, Math.PI - ((i + 1) / N) * Math.PI];
      const [c0, s0, c1, s1] = [Math.cos(a0), Math.sin(a0), Math.cos(a1), Math.sin(a1)];
      const P = (R: number, q: number): [number, number] => (q ? [cx + c1 * R, spring + s1 * R] : [cx + c0 * R, spring + s0 * R]);
      const [x0, y0] = P(r, 0);
      const [x1, y1] = P(r, 1);
      for (const sz of [-1, 1]) {
        const z = sz * zf;
        const n = new THREE.Vector3(0, 0, sz).transformDirection(m);
        k.quad(V(x0, y0, z), V(x1, y1, z), V(x1, top, z), V(x0, top, z), c, n);
        // archivolte
        const [X0, Y0] = P(r + 0.9, 0);
        const [X1, Y1] = P(r + 0.9, 1);
        k.quad(V(x0, y0, z + sz * 0.08), V(x1, y1, z + sz * 0.08), V(X1, Y1, z + sz * 0.08), V(X0, Y0, z + sz * 0.08), i % 2 ? light : cs, n);
      }
      // intrados à caissons
      const nIn = new THREE.Vector3(-(c0 + c1) / 2, -(s0 + s1) / 2, 0).transformDirection(m);
      k.quad(V(x0, y0, -zf), V(x1, y1, -zf), V(x1, y1, zf), V(x0, y0, zf), i % 2 ? cs : c, nIn);
    }
    for (const sz of [-1, 1]) k.box(cx, spring + r - 0.3, sz * (zf + 0.2), 1.1, 1.8, 0.5, 0xf6eedb, 0, m);
  }
  // entablement, attique mince à panneaux
  k.box(0, top, 0, 81.4, 0.9, d + 1.8, SS, 0, m);
  k.box(0, top + 0.9, 0, 79.6, 2.7, d - 0.6, S, 0, m);
  for (const sz of [-1, 1]) {
    const f = sz > 0 ? m : _back.multiplyMatrices(m, ROT_PI);
    for (let i = 0; i < 13; i++) rectZ(k, f, -37.4 + i * 5.9, top + 1.4, -33 + i * 5.9, top + 3.1, zf - 0.27, i % 3 === 0 ? BXP.gold : NICHE);
  }
  k.box(0, top + 3.6, 0, 81, 0.5, d + 0.6, SS, 0, m);
  for (const x of [-37.8, -17.3, 17.3, 37.8]) {
    k.cone(x, top + 4.1, 0, 0.9, 3.2, bronze, m, true);
    sphere(k, m, x, top + 7.6, 0, 0.5, bronze);
  }
  // Quadrige de bronze (Brabant) au centre
  const qy = top + 4.1;
  k.box(0, qy, 0, 13, 1.2, 5.6, SS, 0, m);
  const qb = qy + 1.2;
  for (let i = 0; i < 4; i++) {
    const hx = -3.3 + i * 2.2;
    k.box(hx, qb + 1.6, 1.2, 1.1, 1.5, 3.2, bronze, 0, m);
    for (const dz of [-0.1, 2.5]) for (const dx of [-0.35, 0.35]) k.box(hx + dx, qb, dz, 0.25, 1.7, 0.25, bronze, 0, m);
    k.prim('box', hx, qb + 3.5, 3.1, 0.7, 1.8, 0.8, bronze, 0, m, -0.6);
    k.box(hx, qb + 4.1, 3.6, 0.55, 0.7, 1.3, bronze, 0, m);
  }
  k.box(0, qb, -1.6, 5, 2.2, 2.2, bronze, 0, m);
  k.cone(0, qb + 2.2, -1.6, 0.9, 3.2, bronze, m);
  sphere(k, m, 0, qb + 5.8, -1.6, 0.5, bronze);
  L(m, 0.6, qb + 4.4, -1.4, _a);
  L(m, 1.3, qb + 8.4, -1.0, _b);
  k.beam(_a, _b, 0.18, bronze, true);
  // colonnades ouvertes, terminées par un pavillon
  for (const sx of [-1, 1]) {
    const mid = sx * 56;
    k.box(mid, -under, 0, 32, under + 0.7, 6.4, SS, 0, m);
    for (let i = 0; i < 9; i++) for (const z of [-2.2, 2.2]) k.cyl(sx * (42 + i * 3.4), 0.7, z, 0.42, 9.6, 0xf6eedb, m, 6);
    k.box(mid, 10.3, 0, 32.6, 1.3, 6.2, S, 0, m);
    k.box(mid, 11.6, 0, 33.4, 0.45, 7, SS, 0, m);
    for (let i = 0; i < 9; i++) k.box(sx * (42 + i * 3.4), 12.05, 2.6, 0.5, 1, 0.5, 0xf6eedb, 0, m);
    k.box(sx * 74, -under, 0, 5, 13.4 + under, 7.4, S, 0, m);
    for (const f of [m, _back.multiplyMatrices(m, ROT_PI)]) for (const x of [-74, 74]) rectZ(k, f, x - 1.3, 0.8, x + 1.3, 7, 3.73, 0x4a5560, 1.4);
    k.box(sx * 74, 13.4, 0, 5.8, 0.6, 8.2, SS, 0, m);
    k.cone(sx * 74, 14, 0, 3.6, 2.6, BXP.slate, m, true, Math.PI / 4);
  }
}

/**
 * Manneken-Pis (gag bon enfant) : fontaine d'angle — niche de pierre, vasque, grille en fer forgé,
 * socle, statuette surdimensionnée vue de dos, en petit costume générique (tunique + chapeau), jet
 * d'eau stylisé. Repère : +z = vers la rue ; la statuette regarde la vasque (−z… vue de dos).
 */
export function mannekenPis(k: PropKit, m: THREE.Matrix4): void {
  const S = 0xcfc3a8;
  const SS = 0xa99d84;
  // niche adossée (fond à −z)
  k.box(0, 0, -3.2, 7, 6.5, 1.2, S, 0, m);
  k.prim('cyl8', 0, 6.5, -3.2, 3.5, 1.2, 3.5, S, 0, m, Math.PI / 2);
  k.box(0, 1.2, -2.55, 4.6, 5, 0.1, 0x8c826e, 0, m);
  // vasque, grille, socle
  k.cyl(0, 0, 0, 3, 0.9, SS, m, 8);
  k.cyl(0, 0.7, 0, 2.6, 0.25, BXP.water, m, 8);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    k.cyl(Math.cos(a) * 3.6, 0, Math.sin(a) * 3.6, 0.05, 1.4, BXP.black, m, 6);
  }
  k.prim('torus', 0, 1.35, 0, 3.6, 3.6, 2, BXP.black, 0, m, Math.PI / 2);
  k.cyl(0, 0, -1.6, 0.8, 3.2, S, m, 8);
  k.cyl(0, 3.2, -1.6, 1, 0.3, SS, m, 8);
  // statuette (≈ 2,2 m), vue de dos depuis la rue
  const B = 0x5b4632; // bronze
  const y = 3.5;
  const z = -1.6;
  for (const sx of [-0.22, 0.22]) k.cyl(sx, y, z, 0.17, 0.75, B, m, 6);
  k.cone(0, y + 0.55, z, 0.62, 1.1, BXP.beRed, m); // tunique rouge (costume générique)
  k.cyl(0, y + 0.55, z, 0.5, 0.1, BXP.beYellow, m, 8);
  k.cyl(0, y + 1.25, z, 0.3, 0.5, BXP.beRed, m, 6);
  sphere(k, m, 0, y + 1.95, z, 0.36, B);
  k.cyl(0, y + 2.2, z, 0.42, 0.06, BXP.black, m, 8); // bord du chapeau
  k.cyl(0, y + 2.25, z, 0.26, 0.35, BXP.black, m, 8);
  k.cone(0, y + 2.6, z, 0.08, 0.5, BXP.beYellow, m); // plumet
  for (const sx of [-1, 1]) k.prim('box', sx * 0.42, y + 1.2, z + 0.15, 0.14, 0.6, 0.14, B, 0, m, -0.5, sx * 0.3);
  // jet d'eau (arc fin) vers la vasque
  let px = 0;
  let py = y + 0.7;
  let pz = z + 0.35;
  for (let i = 1; i <= 6; i++) {
    const t = i / 6;
    const nx = 0;
    const nz = z + 0.35 + t * 1.7;
    const ny = y + 0.7 + 0.5 * t - 3.1 * t * t;
    L(m, px, py, pz, _a);
    L(m, nx, ny, nz, _b);
    k.beam(_a, _b, 0.08, 0xbfe3f2);
    px = nx;
    py = ny;
    pz = nz;
  }
}

/**
 * Mont des Arts : Palais de la Dynastie à arcade et horloge-carillon (jacquemart), beffroi à
 * clochetons. Façade +z vers la route.
 */
export function carillon(k: PropKit, m: THREE.Matrix4, under: number): void {
  const S = 0xd4c8ae;
  const SS = 0xaea082;
  k.box(0, -under, 0, 34, 14 + under, 12, S, 0, m);
  k.box(0, 14, 0, 34.6, 0.8, 12.6, SS, 0, m);
  for (let f = 0; f < 3; f++) for (let i = 0; i < 9; i++) k.box(-14 + i * 3.5, 2.5 + f * 3.8, 6.04, 1.3, 2.2, 0.08, BXP.window, 0, m);
  // arcade de passage + horloge
  k.box(0, 0, 6.1, 9, 18, 2.4, S, 0, m);
  k.box(0, 0, 7.32, 5, 7, 0.1, BXP.black, 0, m);
  k.prim('cyl8', 0, 7, 7.32, 2.5, 0.1, 2.5, BXP.black, 0, m, Math.PI / 2);
  k.prim('cyl8', 0, 12.5, 7.35, 2.6, 0.12, 2.6, BXP.white, 0, m, Math.PI / 2);
  k.prim('torus', 0, 12.5, 7.42, 2.6, 2.6, 2, BXP.gold, 0, m);
  k.prim('box', 0, 13.3, 7.45, 0.18, 1.7, 0.06, BXP.black, 0, m, 0, 0.3);
  k.prim('box', 0.5, 12.5, 7.46, 0.14, 1.2, 0.06, BXP.black, 0, m, 0, -1.2);
  // jacquemart (silhouette générique) sous l'horloge
  k.cone(-3.4, 9.2, 7.4, 0.45, 1.6, BXP.beRed, m);
  sphere(k, m, -3.4, 11.1, 7.4, 0.3, 0xe8c9a0);
  k.cyl(3.4, 9.2, 7.4, 0.35, 1.6, BXP.euBlue, m, 6);
  sphere(k, m, 3.4, 11.1, 7.4, 0.3, 0xe8c9a0);
  // beffroi + clocher
  k.box(0, 18, 6.1, 6, 6, 4, S, 0, m);
  k.cyl(0, 24, 6.1, 2.4, 3, SS, m, 8);
  for (let i = 0; i < 6; i++) sphere(k, m, -1.8 + i * 0.72, 23.2, 8.15, 0.28, BXP.gold); // cloches
  k.dome(0, 27, 6.1, 2.6, 3, BXP.slate, m);
  k.cone(0, 29.8, 6.1, 0.3, 2.4, BXP.gold, m);
  k.gable(m, 0, 14.8, 0, 12, 4, 34, BXP.slate, Math.PI / 2);
}

/** Église Saint-Jacques-sur-Coudenberg (Place Royale) : portique à 6 colonnes, fronton, clocher à coupole. */
export function placeRoyaleChurch(k: PropKit, m: THREE.Matrix4, under: number): void {
  const S = 0xe6dcc6;
  const SS = 0xc7b994;
  k.box(0, -under, -6, 22, 16 + under, 26, S, 0, m);
  k.box(0, -under, 8, 24, 1.6 + under, 8, SS, 0, m);
  for (let i = 0; i < 6; i++) k.cyl(-10 + i * 4, 1.6, 10.5, 0.8, 11, S, m);
  k.box(0, 12.6, 8, 24, 1.8, 8.4, S, 0, m);
  k.gable(m, 0, 14.4, 8, 24, 5, 8.4, SS);
  // fresque dorée du fronton
  k.box(0, 15.2, 12.25, 9, 1.8, 0.1, BXP.gold, 0, m);
  k.cyl(0, 16, -6, 4, 7, S, m, 8);
  k.cyl(0, 23, -6, 4.4, 0.6, SS, m, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    k.cyl(Math.cos(a) * 3.6, 23.6, -6 + Math.sin(a) * 3.6, 0.3, 4.5, S, m, 6);
  }
  k.dome(0, 28, -6, 4, 4.2, 0x6fa88f, m);
  k.cyl(0, 32, -6, 0.9, 2, S, m, 6);
  k.cone(0, 34, -6, 0.6, 1.6, BXP.gold, m);
  k.gable(m, 0, 16, -12, 22, 5, 14, BXP.slate);
}

/** Palais de Justice (silhouette lointaine) : socle colossal à colonnades, tambour, dôme doré, lanterne. */
export function palaisJustice(k: PropKit, m: THREE.Matrix4): void {
  const S = 0xc9c0ad;
  const SS = 0xa79e8a;
  k.box(0, 0, 0, 110, 24, 90, S, 0, m);
  k.box(0, 24, 0, 112, 2, 92, SS, 0, m);
  for (const sz of [-1, 1]) for (let i = 0; i < 14; i++) k.cyl(-45 + i * 7, 2, sz * 46, 1.2, 20, S, m);
  k.box(0, 26, 0, 60, 18, 50, S, 0, m);
  k.box(0, 44, 0, 62, 2, 52, SS, 0, m);
  _m.compose(_a.set(0, 46 + 9, 0), _q.identity(), _s.set(18, 18, 18)).premultiply(m);
  k.batch.add(CYL12, _m, S);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    k.cyl(Math.cos(a) * 19, 46, Math.sin(a) * 19, 0.9, 18, SS, m, 6);
  }
  k.cyl(0, 64, 0, 19.5, 1.5, SS, m, 8);
  k.dome(0, 65.5, 0, 17, 20, BXP.gold, m);
  k.cyl(0, 85, 0, 3, 6, S, m, 8);
  k.dome(0, 91, 0, 3.2, 3, BXP.gold, m);
  k.cone(0, 93.6, 0, 0.6, 5, BXP.gold, m);
}
