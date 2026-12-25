/**
 * Rome — props de « détails locaux » (retour product owner : « des détails sur les villes »).
 *
 *  - gelaterie : devanture pastel, vitrine de bacs colorés, cornet géant sur le trottoir ;
 *  - pizza al taglio : comptoir de plaques rectangulaires, part géante en enseigne ;
 *  - terrasses de trattoria : tables à nappes à carreaux rouge/blanc, fiasques, chaises, parasols ;
 *  - Fiat 500 génériques garées (silhouette rétro, couleurs pastel, aucun logo) ;
 *  - Vespa garées en épi (génériques, sans marque) ;
 *  - Largo di Torre Argentina : enclos de ruines (podiums, tronçons de colonnes) et ses chats ;
 *  - nasoni (fontaines d'eau en fonte) le long des ruelles ;
 *  - linge tendu entre les façades des ruelles (en hauteur) et aux fenêtres.
 *
 * Aucun texte, aucune marque. Pas de collision (rien n'est ajouté à `movingObstacles`).
 * Draw calls : 3 — props statiques fusionnés (1) · Fiat 500 (1, instancié) · Vespa (1, instancié).
 * Placement : `Occupancy` + `Placer` (cf. props/hambourg/details.ts) — tout prop au sol est à
 * |latéral| ≥ W + 0,5 (derrière le mur bas), le linge au-dessus de la rue est à ≥ 8 m.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { PropKit } from '../hambourg/kit';
import { Placer, buildOccupancy, meshTriangles, placeAt, type Footprint, type Spot } from '../hambourg/details';
import type { Steps } from '../../../core/steps';

/** Palette des détails (pastels romains + fonte, travertin). */
const C = {
  white: 0xf6f3ea,
  dark: 0x2a2522,
  glass: 0xbfe0ec,
  iron: 0x3c4a44,
  water: 0x9fd8e8,
  red: 0xc8402e,
  cream: 0xf3ead3,
  wood: 0x7a5236,
  travertine: 0xe3d5b8,
  travertineDark: 0xc9b894,
  tuff: 0xa89c82,
  brick: 0xa45a3a,
  grass: 0x8fae58,
  waffle: 0xd9a35b,
  crust: 0xd49a4a,
  cheese: 0xf2c94c,
  tomato: 0xd9502e,
  basil: 0x4f8a3a,
  potato: 0xe8c77a,
  chrome: 0xd0d4d8,
  tyre: 0x1e1c1b,
  geranium: 0xd8343a,
  leaf: 0x55833f,
} as const;

const GELATO = [0x9dc46a, 0xf08da0, 0xf5e27a, 0x6b3f2a, 0xf4efe6, 0xb88a5a, 0xf7a35c, 0x8fc9e8];
const PASTELS = [0xa8e6cf, 0xbfe3f5, 0xfff1a8, 0xf6c6d0, 0xf3ead3, 0xf7b89c, 0xd7c6f0];
const VESPA = [0xbfe3f5, 0xf3ead3, 0xa8e6cf, 0xe04b3a, 0xfff1a8, 0x9fb7c9, 0xf6c6d0];
const LAUNDRY = [0xf6f3ea, 0x8fc9e8, 0xf08da0, 0xf5e27a, 0xd9502e, 0x9dc46a, 0xffffff, 0x6f8fc9];
const CATS = [0xe39b4a, 0x2a2624, 0xf2efe8, 0x8c8782, 0xa8774a, 0xe39b4a];

// ===================================================================================== Props

/** Devanture de gelateria : origine au pied de la façade, +Z = rue, largeur w. */
function gelateria(k: PropKit, m: THREE.Matrix4, w: number): void {
  k.box(0, 0, 0.04, w, 3.4, 0.1, 0xa8dcc8, 0, m); // bandeau pastel
  k.box(-w / 2 + 0.9, 0, 0.1, 1.1, 2.3, 0.04, C.dark, 0, m); // porte
  k.box(0.4, 0.9, 0.1, w - 3.0, 1.5, 0.04, C.glass, 0, m); // vitrine
  for (let i = 0; i < 6; i++) {
    k.prim('box', -w / 2 + (w / 6) * (i + 0.5), 3.1, 0.6, w / 6, 0.07, 1.1, i % 2 === 0 ? 0xf08da0 : C.white, 0, m, -0.3);
  }
  // comptoir réfrigéré + bacs de glace (2 rangs)
  const cw = Math.min(3.2, w - 2.6);
  const cx = 0.6;
  k.box(cx, 0, 0.45, cw, 0.95, 0.7, C.white, 0, m);
  k.box(cx, 0.95, 0.45, cw, 0.05, 0.72, C.glass, 0, m);
  const n = Math.max(3, Math.floor(cw / 0.42));
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < n; i++) {
      const x = cx - cw / 2 + (cw / n) * (i + 0.5);
      k.box(x, 1.0, 0.3 + r * 0.32, cw / n - 0.06, 0.06, 0.26, GELATO[(i + r * 3) % GELATO.length], 0, m);
      k.prim('cone4', x, 1.11, 0.3 + r * 0.32, cw / n / 2 - 0.04, 0.1, 0.13, GELATO[(i + r * 3) % GELATO.length], Math.PI / 4, m); // crème en dôme
    }
  }
  // cornet géant sur pied
  const gx = w / 2 - 0.6;
  k.cyl(gx, 0, 0.6, 0.06, 1.3, C.iron, m, 6);
  k.prim('cone8', gx, 1.75, 0.6, 0.38, 1.0, 0.38, C.waffle, 0, m, Math.PI); // pointe en bas
  k.prim('dome', gx, 2.2, 0.6, 0.42, 0.42, 0.42, GELATO[1], 0, m);
  k.prim('dome', gx, 2.2, 0.6, 0.4, 0.18, 0.4, GELATO[1], 0, m, Math.PI);
  k.prim('dome', gx, 2.55, 0.6, 0.34, 0.34, 0.34, GELATO[0], 0, m);
  k.prim('dome', gx, 2.55, 0.6, 0.32, 0.14, 0.32, GELATO[0], 0, m, Math.PI);
  k.prim('dome', gx, 2.85, 0.6, 0.27, 0.3, 0.27, GELATO[4], 0, m);
  k.prim('cone4', gx + 0.1, 3.15, 0.6, 0.05, 0.12, 0.05, 0xc8402e, 0, m); // cerise
}

/** Pizza al taglio : origine au pied de la façade, +Z = rue, largeur w. */
function pizzaAlTaglio(k: PropKit, m: THREE.Matrix4, w: number): void {
  k.box(0, 0, 0.04, w, 3.4, 0.1, 0x8e3b26, 0, m);
  k.box(w / 2 - 0.9, 0, 0.1, 1.1, 2.3, 0.04, C.dark, 0, m);
  for (let i = 0; i < 6; i++) {
    k.prim('box', -w / 2 + (w / 6) * (i + 0.5), 3.1, 0.6, w / 6, 0.07, 1.1, i % 2 === 0 ? 0x2f8a4e : C.white, 0, m, -0.3);
  }
  // comptoir de plaques rectangulaires
  const cw = Math.min(3.6, w - 2.4);
  const cx = -0.5;
  k.box(cx, 0, 0.45, cw, 1.0, 0.7, C.travertine, 0, m);
  const toppings = [C.tomato, C.potato, C.basil, C.tomato, C.cheese];
  const n = Math.max(2, Math.floor(cw / 0.7));
  for (let i = 0; i < n; i++) {
    const x = cx - cw / 2 + (cw / n) * (i + 0.5);
    k.box(x, 1.0, 0.45, cw / n - 0.08, 0.05, 0.55, 0x5e5a56, 0, m); // plaque
    k.box(x, 1.05, 0.45, cw / n - 0.16, 0.05, 0.47, toppings[i % toppings.length], 0, m);
    if (i % 2 === 0) for (const dz of [-0.12, 0.12]) k.box(x + dz, 1.1, 0.45 + dz, 0.12, 0.02, 0.12, C.cheese, 0, m);
  }
  // part géante en enseigne (pointe vers le bas), au-dessus de la porte
  const sx = w / 2 - 0.9;
  k.prim('cone4', sx, 3.0, 0.35, 0.75, 1.3, 0.06, C.cheese, 0, m, Math.PI);
  k.prim('box', sx, 3.6, 0.35, 1.1, 0.18, 0.12, C.crust, 0, m);
  for (const [dx, dy] of [
    [-0.2, 3.3],
    [0.15, 3.15],
    [0, 2.85],
  ] as const) {
    k.prim('cyl8', sx + dx, dy, 0.42, 0.1, 0.03, 0.1, C.tomato, 0, m, Math.PI / 2);
  }
}

/** Table de trattoria (nappe à carreaux 3 × 3) + 2 chaises. Origine = pied de table. */
function trattoriaTable(k: PropKit, m: THREE.Matrix4, x: number, z: number): void {
  k.box(x, 0, z, 0.1, 0.74, 0.1, C.dark, 0, m);
  const s = 0.34;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) k.box(x + (i - 1) * s, 0.74, z + (j - 1) * s, s, 0.04, s, (i + j) % 2 === 0 ? C.red : C.white, 0, m);
  }
  k.box(x, 0.6, z, 1.06, 0.16, 1.06, C.white, 0, m); // retombée de nappe
  // fiasque de chianti (générique) : panse paillée + col vert
  k.cyl(x + 0.1, 0.78, z, 0.09, 0.14, 0xc9a45c, m, 6);
  k.cyl(x + 0.1, 0.92, z, 0.07, 0.08, 0x2f6b3a, m, 6);
  k.cyl(x + 0.1, 1.0, z, 0.025, 0.16, 0x2f6b3a, m, 6);
  for (const dz of [-0.85, 0.85]) {
    k.box(x, 0, z + dz, 0.45, 0.45, 0.45, C.wood, 0, m);
    k.box(x, 0.45, z + dz + Math.sign(dz) * 0.2, 0.45, 0.5, 0.06, C.wood, 0, m);
  }
}

/** Terrasse de trattoria (8 × 4,5 m) : 3 tables, jardinières de géraniums, 2 parasols. +Z = piste. */
function trattoriaTerrace(k: PropKit, m: THREE.Matrix4): void {
  k.box(0, 0, 0, 8, 0.08, 4.5, C.travertineDark, 0, m); // dallage
  for (const x of [-2.6, 0, 2.6]) trattoriaTable(k, m, x, -0.3);
  for (const x of [-1.3, 1.3]) {
    k.cyl(x, 0, -0.3, 0.05, 2.4, C.wood, m, 6);
    k.cone(x, 2.2, -0.3, 1.6, 0.6, C.cream, m);
  }
  // jardinières côté rue
  for (const x of [-3, -1, 1, 3]) {
    k.box(x, 0, 1.9, 1.6, 0.45, 0.4, C.brick, 0, m);
    k.box(x, 0.45, 1.9, 1.5, 0.25, 0.32, C.leaf, 0, m);
    for (const dx of [-0.45, 0, 0.45]) k.box(x + dx, 0.62, 1.9, 0.24, 0.2, 0.24, C.geranium, 0.6, m);
  }
  // ardoise du menu (sans texte)
  k.prim('box', 3.6, 0.55, 1.4, 0.6, 1.1, 0.05, C.dark, 0.3, m, -0.15);
}

/** Nasone (fontaine en fonte) : origine au sol, +Z = bec. */
function nasone(k: PropKit, m: THREE.Matrix4): void {
  k.box(0, 0, 0.1, 0.6, 0.08, 0.7, 0x6f6a64, 0, m);
  k.cyl(0, 0.08, 0, 0.22, 1.05, C.iron, m);
  k.dome(0, 1.13, 0, 0.23, 0.12, C.iron, m);
  k.box(0, 0.78, 0.28, 0.09, 0.09, 0.3, C.iron, 0, m); // bec
  k.box(0, 0.08, 0.4, 0.05, 0.72, 0.05, C.water, 0, m); // filet d'eau
  k.box(0, 0.08, 0.4, 0.3, 0.02, 0.3, 0x2c2a28, 0, m); // grille
}

/** Chat (assis ou couché), ×1,5 pour la lisibilité. Origine au sol, +Z = museau. */
function cat(k: PropKit, m: THREE.Matrix4, color: number, lying: boolean): void {
  const s = 1.5;
  if (lying) {
    k.prim('cyl6', 0, 0.09 * s, 0, 0.11 * s, 0.4 * s, 0.1 * s, color, 0, m, Math.PI / 2);
    k.prim('cyl6', 0, 0.14 * s, 0.24 * s, 0.09 * s, 0.14 * s, 0.09 * s, color, 0, m, Math.PI / 2);
  } else {
    k.prim('cone8', 0, 0.16 * s, 0, 0.13 * s, 0.32 * s, 0.11 * s, color, 0, m);
    k.prim('cyl6', 0, 0.36 * s, 0.02 * s, 0.09 * s, 0.14 * s, 0.09 * s, color, 0, m, Math.PI / 2);
  }
  const hy = lying ? 0.22 * s : 0.44 * s;
  const hz = lying ? 0.26 * s : 0.04 * s;
  for (const ex of [-0.05, 0.05]) k.prim('cone4', ex * s, hy, hz, 0.035 * s, 0.08 * s, 0.03 * s, color, 0, m);
  k.prim('box', 0, (lying ? 0.06 : 0.04) * s, -0.24 * s, 0.03 * s, 0.03 * s, 0.3 * s, color, 0.5, m);
}

/** Enclos du Largo di Torre Argentina (16 × 10 m) : podiums de temples, colonnes, chats. +Z = piste. */
function torreArgentina(k: PropKit, m: THREE.Matrix4, rand: () => number): number {
  // muret + garde-corps
  for (const [x, z, w, d] of [
    [0, 4.8, 16, 0.4],
    [0, -4.8, 16, 0.4],
    [-7.8, 0, 0.4, 9.6],
    [7.8, 0, 0.4, 9.6],
  ] as const) {
    k.box(x, 0, z, w, 0.6, d, C.travertineDark, 0, m);
    k.box(x, 1.05, z, w, 0.06, d, C.iron, 0, m);
  }
  for (let x = -7.6; x <= 7.6; x += 1.9) for (const z of [-4.8, 4.8]) k.box(x, 0.6, z, 0.06, 0.45, 0.06, C.iron, 0, m);
  k.box(0, 0, 0, 15.2, 0.1, 9.2, C.grass, 0, m);
  // trois podiums en tuf + temple rond (B)
  k.box(-4.5, 0.1, -1.2, 4.2, 0.9, 5, C.tuff, 0, m);
  k.box(4.6, 0.1, -1.5, 4, 0.7, 4.6, C.tuff, 0, m);
  k.cyl(0, 0.1, -0.6, 2.4, 0.8, C.travertineDark, m);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const h = 1.2 + rand() * 3.2;
    k.cyl(Math.cos(a) * 2.0, 0.9, -0.6 + Math.sin(a) * 2.0, 0.24, h, C.travertine, m);
  }
  for (const [x, z, h] of [
    [-6, -3, 3.6],
    [-3.2, -3, 1.6],
    [-6, 0.6, 2.4],
    [3.2, -3.3, 2.8],
    [6, -3.3, 0.9],
  ] as const) {
    k.cyl(x, 0.9, z, 0.26, h, C.travertine, m);
  }
  k.box(1.5, 0.1, 3.2, 3, 0.5, 0.6, C.brick, 0.2, m); // pan de mur en briques
  k.prim('box', 5, 0.3, 2.6, 2.2, 0.5, 0.55, C.travertine, 1.1, m, 0, Math.PI / 2); // fût couché
  // chats (posés sur les podiums, colonnes, pelouse)
  const spots: Array<[number, number, number, boolean]> = [
    [-4.5, 1.0, -1.0, false],
    [-5.2, 1.0, -2.6, true],
    [4.6, 0.8, -0.8, true],
    [0.4, 0.9, 0.9, false],
    [-1.0, 0.1, 2.6, true],
    [6.2, 0.1, 2.0, false],
    [-6.6, 0.1, 3.4, false],
  ];
  spots.forEach(([x, y, z, lying], i) => {
    const cm = new THREE.Matrix4().multiplyMatrices(m, placeAt(x, y, z, rand() * Math.PI * 2));
    cat(k, cm, CATS[i % CATS.length], lying);
  });
  return spots.length;
}

/** Linge : corde de a à b (monde) avec n pièces pendantes. */
function laundryLine(k: PropKit, a: THREE.Vector3, b: THREE.Vector3, n: number, rand: () => number, sag = 0.5): void {
  const mid = a.clone().lerp(b, 0.5);
  mid.y -= sag;
  k.beam(a, mid, 0.03, C.white);
  k.beam(mid, b, 0.03, C.white);
  const ry = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2;
  const p = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5 + (rand() - 0.5) * 0.4) / n;
    p.copy(a).lerp(b, f);
    p.y -= sag * (1 - (2 * f - 1) ** 2);
    const w = 0.5 + rand() * 0.6;
    const h = 0.6 + rand() * 0.7;
    k.prim('box', p.x, p.y - h / 2, p.z, w, h, 0.04, LAUNDRY[Math.floor(rand() * LAUNDRY.length)], ry);
  }
}

// ===================================================================================== Instanciés

/** Fiat 500 générique (rétro, arrondie, sans logo) : +Z = avant, base au sol. Carrosserie blanche (teintée). */
function fiat500Geometry(): THREE.BufferGeometry {
  const k = new PropKit();
  const I = new THREE.Matrix4();
  k.box(0, 0.22, 0, 1.4, 0.5, 2.9, 0xffffff, 0, I); // caisse
  k.prim('dome', 0, 0.7, 0.85, 0.68, 0.22, 0.62, 0xffffff, 0, I); // capot bombé
  k.prim('dome', 0, 0.7, -0.95, 0.68, 0.2, 0.5, 0xffffff, 0, I); // malle arrière
  k.box(0, 0.72, -0.15, 1.24, 0.46, 1.45, 0x2c3440, 0, I); // vitres
  for (const x of [-0.6, 0.6]) for (const z of [-0.8, 0.5]) k.box(x, 0.72, z, 0.08, 0.46, 0.08, 0xffffff, 0, I); // montants
  k.prim('dome', 0, 1.15, -0.15, 0.64, 0.16, 0.78, 0xffffff, 0, I); // pavillon arrondi
  for (const x of [-0.66, 0.66]) {
    for (const z of [-0.95, 0.95]) k.prim('cyl6', x, 0.27, z, 0.27, 0.18, 0.27, C.tyre, 0, I, 0, Math.PI / 2);
  }
  for (const x of [-0.45, 0.45]) k.prim('cyl6', x, 0.6, 1.46, 0.11, 0.05, 0.11, 0xfdf6d8, 0, I, Math.PI / 2); // phares ronds
  k.box(0, 0.25, 1.47, 1.3, 0.08, 0.06, C.chrome, 0, I); // pare-chocs
  k.box(0, 0.25, -1.47, 1.3, 0.08, 0.06, C.chrome, 0, I);
  return k.build();
}

/** Vespa générique (sans marque) : +Z = avant, base au sol. Carrosserie blanche (teintée). */
function vespaGeometry(): THREE.BufferGeometry {
  const k = new PropKit();
  const I = new THREE.Matrix4();
  for (const z of [-0.6, 0.62]) k.prim('cyl6', 0, 0.2, z, 0.2, 0.1, 0.2, C.tyre, 0, I, 0, Math.PI / 2);
  k.prim('dome', 0, 0.28, -0.4, 0.33, 0.42, 0.5, 0xffffff, 0, I); // capot arrière galbé
  k.box(0, 0.2, 0.1, 0.36, 0.08, 0.55, 0xffffff, 0, I); // plancher
  k.prim('box', 0, 0.62, 0.42, 0.46, 0.85, 0.07, 0xffffff, 0, I, -0.2); // tablier
  k.prim('dome', 0, 0.3, 0.62, 0.17, 0.16, 0.26, 0xffffff, 0, I); // garde-boue avant
  k.prim('cyl6', 0, 0.85, 0.52, 0.04, 0.6, 0.04, 0x444444, 0, I, -0.2);
  k.box(0, 1.1, 0.58, 0.66, 0.07, 0.1, 0xffffff, 0, I); // guidon
  k.prim('cyl6', 0, 1.12, 0.65, 0.07, 0.04, 0.07, 0xfdf6d8, 0, I, Math.PI / 2); // phare
  k.box(0, 0.68, -0.38, 0.3, 0.1, 0.62, 0x4a3426, 0, I); // selle
  return k.build();
}

function instanced(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, list: Array<{ x: number; y: number; z: number; ry: number; color: number }>): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  mesh.name = name;
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  list.forEach((it, i) => {
    o.position.set(it.x, it.y, it.z);
    o.rotation.set(0, it.ry, 0);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, c.setHex(it.color));
  });
  mesh.count = list.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

// ===================================================================================== Assemblage

export interface RomeDetailsInput {
  /** Plage d'abscisse curviligne (m, sur la spline) d'une séquence du tracé (cf. ROME_SEGMENTS). */
  sRange: (tag: string) => [number, number];
  rand: () => number;
  /** Hauteur du sol visible de la ville. */
  groundY(x: number, z: number): number;
  /** v2 — Emprises des immeubles de rue (centre, rotation Y, largeur sx × hauteur sy × profondeur sz). */
  buildings?: ReadonlyArray<{ x: number; y: number; z: number; rotY: number; sx: number; sy: number; sz: number }>;
}

/** Élément en hauteur au-dessus de la rue (linge) : altitude minimale. */
export interface Overhead {
  a: THREE.Vector3;
  b: THREE.Vector3;
  minY: number;
}

export interface RomeDetails {
  root: THREE.Group;
  footprints: Footprint[];
  overhead: Overhead[];
  fiats: THREE.InstancedMesh;
  vespas: THREE.InstancedMesh;
  stats: {
    drawCalls: number;
    triangles: number;
    gelaterie: number;
    pizzerie: number;
    terraces: number;
    fiats: number;
    vespas: number;
    cats: number;
    nasoni: number;
    laundryLines: number;
    ruins: number;
  };
}

/** Rues « ruelles / centre historique » où l'on pose devantures, linge et nasoni. */
const OLD_TOWN = ['alley', 'alley2', 'alley3', 'alley4', 'alley5', 'trevi', 'trevi3', 'corso', 'navonaE', 'navona', 'navonaN', 'navonaS', 'tevere'];
const ALLEYS = ['alley', 'alley2', 'alley3', 'alley4', 'alley5', 'corso'];

export function* buildRomeDetails(track: BuiltTrack, inp: RomeDetailsInput): Steps<RomeDetails> {
  const sp = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const rand = inp.rand;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < sp.n; i++) {
    minX = Math.min(minX, sp.px[i]);
    maxX = Math.max(maxX, sp.px[i]);
    minZ = Math.min(minZ, sp.pz[i]);
    maxZ = Math.max(maxZ, sp.pz[i]);
  }
  yield;
  const occ = buildOccupancy(track.decor, { x0: minX - 70, x1: maxX + 70, z0: minZ - 70, z1: maxZ + 70 }, 0.35);
  const placer = new Placer(track, occ, 0.5);
  const kit = new PropKit();
  const overhead: Overhead[] = [];
  const _p = new THREE.Vector3();
  const sOf = (x: number, z: number): number => sp.project(_p.set(x, 0, z)).t * L;
  const ranges = OLD_TOWN.map((t) => inp.sRange(t));
  const inOldTown = (s: number): boolean => ranges.some(([a, b]) => s >= a && s <= b);

  // ---------------------------------------------------------------- Devantures (gelateria, pizza al taglio)
  let gelaterie = 0;
  let pizzerie = 0;
  const shopFronts: Array<{ x: number; z: number; ry: number; w: number }> = [];
  {
    const cands: Array<{ s: number; x: number; z: number; ry: number; w: number; y: number; h: number }> = [];
    {
      const pos = new THREE.Vector3();
      const scl = new THREE.Vector3();
      const zAx = new THREE.Vector3();
      yield;
      for (const b of inp.buildings ?? []) {
        pos.set(b.x, b.y, b.z);
        scl.set(b.sx, b.sy, b.sz);
        zAx.set(Math.sin(b.rotY), 0, Math.cos(b.rotY));
        let best: { x: number; z: number; lat: number; sg: number } | null = null;
        for (const sg of [-1, 1]) {
          const x = pos.x + zAx.x * sg * (scl.z / 2 + 0.02);
          const z = pos.z + zAx.z * sg * (scl.z / 2 + 0.02);
          const lat = Math.abs(sp.lateralOf(x, z));
          if (!best || lat < best.lat) best = { x, z, lat, sg };
        }
        if (!best || best.lat > W + 6 || scl.x < 9) continue;
        const s = sOf(best.x, best.z);
        if (!inOldTown(s)) continue;
        const ry = Math.atan2(zAx.x * best.sg, zAx.z * best.sg);
        cands.push({ s, x: best.x, z: best.z, ry, w: Math.min(7, scl.x - 1.5), y: pos.y, h: scl.y });
      }
    }
    cands.sort((a, b) => a.s - b.s);
    // une devanture sur trois immeubles, en alternance gelateria / pizza al taglio
    let k = 0;
    for (let i = 1; i < cands.length && gelaterie + pizzerie < 7; i += 3) {
      const c = cands[i];
      // la saillie au sol (comptoir, cornet : 1 m) doit rester derrière le mur : |lat| ≥ W + 0,5
      const fx = c.x + Math.sin(c.ry) * 1.0;
      const fz = c.z + Math.cos(c.ry) * 1.0;
      if (Math.abs(sp.lateralOf(fx, fz)) < W + 0.5) continue;
      const y = inp.groundY(c.x, c.z);
      const m = placeAt(c.x, y, c.z, c.ry);
      if (k % 2 === 0) {
        gelateria(kit, m, c.w);
        gelaterie++;
      } else {
        pizzaAlTaglio(kit, m, c.w);
        pizzerie++;
      }
      k++;
      // empreinte au sol (comptoir, cornet) : centre 0,6 m devant la façade
      const cx = c.x + Math.sin(c.ry) * 0.6;
      const cz = c.z + Math.cos(c.ry) * 0.6;
      placer.claim(k % 2 === 1 ? 'gelateria' : 'pizza-al-taglio', cx, cz, c.w, 1.2, c.ry, y);
      shopFronts.push({ x: c.x, z: c.z, ry: c.ry, w: c.w });
    }
    // linge aux fenêtres (immeubles sans devanture)
    let n = 0;
    for (let i = 2; i < cands.length && n < 8; i += 3) {
      const c = cands[i];
      if (c.h < 11) continue;
      const fy = 6.2 + (n % 2) * 3;
      const off = 0.55;
      const ux = Math.cos(c.ry);
      const uz = -Math.sin(c.ry);
      const ox = c.x + Math.sin(c.ry) * off;
      const oz = c.z + Math.cos(c.ry) * off;
      const half = Math.min(2, c.w / 2 - 0.5);
      const a = new THREE.Vector3(ox - ux * half, fy, oz - uz * half);
      const b = new THREE.Vector3(ox + ux * half, fy, oz + uz * half);
      for (const e of [a, b]) kit.beam(new THREE.Vector3(c.x + (e.x - ox), fy, c.z + (e.z - oz)), e, 0.05, C.iron);
      laundryLine(kit, a, b, 4, rand, 0.12);
      overhead.push({ a, b, minY: fy - 1.6 });
      n++;
    }
  }

  // ---------------------------------------------------------------- Linge tendu au-dessus des ruelles
  let laundryLines = 0;
  // v2 : la piazza du Trastevere ouvre un côté d'alley4/alley5 → on tend aussi du linge sur le Lungotevere bâti
  for (const tag of [...ALLEYS, 'tevere']) {
    const [s0, s1] = inp.sRange(tag);
    const spot: Spot = { x: 0, z: 0, ry: 0, s: 0, tx: 0, tz: 1 };
    const spot2: Spot = { x: 0, z: 0, ry: 0, s: 0, tx: 0, tz: 1 };
    for (let s = s0 + 6; s < s1 - 4; s += 18) {
      placer.spotAt(s, -(W + 2.4), spot);
      placer.spotAt(s, W + 2.4, spot2);
      if (!occ.occupied(spot.x, spot.z) || !occ.occupied(spot2.x, spot2.z)) continue;
      placer.spotAt(s, -(W + 1.6), spot);
      placer.spotAt(s + 3, W + 1.6, spot2);
      const y = 9 + (laundryLines % 3) * 0.8;
      const a = new THREE.Vector3(spot.x, y, spot.z);
      const b = new THREE.Vector3(spot2.x, y + 0.3, spot2.z);
      laundryLine(kit, a, b, 9, rand, 0.9);
      overhead.push({ a, b, minY: y - 0.9 - 1.3 });
      laundryLines++;
    }
  }

  // ---------------------------------------------------------------- Nasoni (bord des ruelles, derrière le mur)
  let nasoni = 0;
  for (const tag of [...ALLEYS, 'navona', 'navonaW', 'tevere', 'quay', 'via']) {
    const [s0, s1] = inp.sRange(tag);
    for (let s = s0 + 10; s < s1 && nasoni < 10; s += 45) {
      const side = nasoni % 2 === 0 ? 1 : -1;
      const sp2 = placer.search(s, Math.min(s1, s + 12), 3, side, [0.6, 1.4, 2.4], 0.7, 0.8);
      if (!sp2) continue;
      const y = inp.groundY(sp2.x, sp2.z);
      nasone(kit, placeAt(sp2.x, y, sp2.z, sp2.ry));
      placer.claim('nasone', sp2.x, sp2.z, 0.7, 0.8, sp2.ry, y);
      nasoni++;
    }
  }
  yield;

  // ---------------------------------------------------------------- Largo di Torre Argentina (ruines + chats)
  let cats = 0;
  let ruins = 0;
  for (const tag of ['corso', 'navonaE', 'tevere', 'tevere2', 'via', 'colosseo', 'circo', 'quay']) {
    if (ruins > 0) break;
    const [s0, s1] = inp.sRange(tag);
    for (const side of [1, -1]) {
      const r = placer.search(s0 + 4, s1 - 4, 4, side, [1.5, 3, 5, 8, 11], 16.4, 10.4);
      if (!r) continue;
      const y = inp.groundY(r.x, r.z);
      cats += torreArgentina(kit, placeAt(r.x, y, r.z, r.ry), rand);
      placer.claim('torre-argentina', r.x, r.z, 16.4, 10.4, r.ry, y);
      ruins++;
      break;
    }
  }
  yield;

  // ---------------------------------------------------------------- Terrasses de trattoria
  let terraces = 0;
  for (const tag of ['navona', 'navonaW', 'corso', 'tevere', 'trevi3', 'quay', 'colosseo', 'circo', 'conciliazione']) {
    if (terraces >= 3) break;
    const [s0, s1] = inp.sRange(tag);
    for (const side of [1, -1]) {
      const r = placer.search(s0 + 3, s1 - 3, 3, side, [0.6, 1.5, 3, 5], 8.6, 4.8);
      if (!r) continue;
      const y = inp.groundY(r.x, r.z);
      const m = placeAt(r.x, y, r.z, r.ry);
      trattoriaTerrace(kit, m);
      placer.claim('trattoria', r.x, r.z, 8.6, 4.8, r.ry, y);
      // un chat de passage sous la terrasse
      cat(kit, new THREE.Matrix4().multiplyMatrices(m, placeAt(-3.6, 0.08, -1.6, 0.8)), CATS[terraces % CATS.length], terraces % 2 === 0);
      cats++;
      terraces++;
      break;
    }
  }

  // ---------------------------------------------------------------- Fiat 500 + Vespa garées
  const fiatList: Array<{ x: number; y: number; z: number; ry: number; color: number }> = [];
  const vespaList: Array<{ x: number; y: number; z: number; ry: number; color: number }> = [];
  const parkTags = ['corso', 'tevere', 'navonaW', 'quay', 'via', 'trevi3', 'alley5', 'conciliazione', 'circo', 'colosseo', 'start', 'alley', 'navona'];
  for (const tag of parkTags) {
    const [s0, s1] = inp.sRange(tag);
    for (const side of [1, -1]) {
      let s = s0 + 3;
      let perSide = 0;
      while (s < s1 - 3 && perSide < 2 && fiatList.length < 10) {
        const c = placer.search(s, s1 - 3, 2.5, side, [2.5, 3.5, 1.5, 5], 1.6, 3.2, true);
        if (!c) break;
        const y = inp.groundY(c.x, c.z);
        const flip = rand() < 0.5 ? Math.PI : 0;
        fiatList.push({ x: c.x, y, z: c.z, ry: c.ry + flip, color: PASTELS[fiatList.length % PASTELS.length] });
        placer.claim('fiat500', c.x, c.z, 1.6, 3.2, c.ry, y, 0.6);
        perSide++;
        // 2 ou 3 Vespa garées en épi juste après
        let v = 0;
        for (let k = 0; k < 4 && v < 3 && vespaList.length < 15; k++) {
          const sv = c.s + 3 + k * 1.1;
          const vs = placer.search(sv, sv + 0.5, 0.5, side, [2.5, 1.5, 3.5], 0.9, 2.0);
          if (!vs) continue;
          const vy = inp.groundY(vs.x, vs.z);
          vespaList.push({ x: vs.x, y: vy, z: vs.z, ry: vs.ry + (rand() - 0.5) * 0.5, color: VESPA[vespaList.length % VESPA.length] });
          placer.claim('vespa', vs.x, vs.z, 0.9, 2.0, vs.ry, vy, 0.1);
          v++;
        }
        s = c.s + 25 + rand() * 20;
      }
    }
  }
  yield;

  // ---------------------------------------------------------------- Assemblage
  const staticMesh = new THREE.Mesh(kit.build(), track.materials.structure);
  staticMesh.name = 'rome-details';
  staticMesh.castShadow = false;
  staticMesh.receiveShadow = true;
  const fiats = instanced('fiat500', fiat500Geometry(), track.materials.structure, fiatList);
  const vespas = instanced('vespa', vespaGeometry(), track.materials.structure, vespaList);
  const root = new THREE.Group();
  root.name = 'rome-local-details';
  root.add(staticMesh, fiats, vespas);
  track.decor.add(root);

  return {
    root,
    footprints: placer.footprints,
    overhead,
    fiats,
    vespas,
    stats: {
      drawCalls: 3,
      triangles: meshTriangles(staticMesh) + meshTriangles(fiats) + meshTriangles(vespas),
      gelaterie,
      pizzerie,
      terraces,
      fiats: fiatList.length,
      vespas: vespaList.length,
      cats,
      nasoni,
      laundryLines,
      ruins,
    },
  };
}
