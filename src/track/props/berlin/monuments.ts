/**
 * Berlin — monuments en primitives composées (silhouettes, docs/research-berlin.md §1).
 * Tout est ajouté à un `PropKit` (un seul draw call pour le décor statique).
 *
 * Repère local de chaque fonction : base à y = 0 du repère `m` (placeY), +z = façade / sens indiqué.
 */
import * as THREE from 'three';
import { BER, PropKit } from './kit';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const L = (m: THREE.Matrix4, x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 => out.set(x, y, z).applyMatrix4(m);

/**
 * Porte de Brandebourg : 6 piles (12 colonnes doriques, 6 par façade) → 5 passages, entablement,
 * attique, quadrige vert-de-gris. Repère : x = travers de la route, z = le long de la route.
 * `piers` = abscisses x des piles ; `depth` = profondeur (z) des piles. `under` = profondeur des fondations.
 */
export function brandenburgGate(k: PropKit, m: THREE.Matrix4, piers: readonly number[], depth: number, under: number): void {
  const S = BER.sandstone;
  const SS = BER.sandstoneShade;
  const colH = 13;
  for (const x of piers) {
    const outer = Math.abs(x) > 15;
    const y0 = outer ? -under : 0;
    // mur de refend entre les deux colonnes (pile profonde)
    k.box(x, y0, 0, 1.3, colH - y0, depth - 1.6, SS, 0, m);
    for (const z of [-depth / 2, depth / 2]) {
      k.box(x, y0, z, 1.9, 0.7 - y0, 1.9, SS, 0, m); // socle
      k.cyl(x, 0.7, z, 0.72, colH - 1.2, S, m);
      k.box(x, colH - 0.5, z, 1.9, 0.5, 1.9, SS, 0, m); // chapiteau
    }
  }
  const span = Math.max(...piers.map(Math.abs)) + 1.6;
  // entablement (architrave + frise à triglyphes simplifiés)
  k.box(0, colH, 0, 2 * span, 1.1, depth + 2.2, S, 0, m);
  k.box(0, colH + 1.1, 0, 2 * span, 1.0, depth + 2.0, SS, 0, m);
  for (let x = -span + 1; x <= span - 1; x += 2.2) {
    for (const z of [-depth / 2 - 1.02, depth / 2 + 1.02]) k.box(x, colH + 1.15, z, 0.5, 0.9, 0.06, S, 0, m);
  }
  k.box(0, colH + 2.1, 0, 2 * span + 0.6, 0.45, depth + 2.6, S, 0, m); // corniche
  // attique à gradins
  k.box(0, colH + 2.55, 0, 2 * span - 2, 1.6, depth + 1, S, 0, m);
  k.box(0, colH + 4.15, 0, 16, 1.8, depth - 1, S, 0, m);
  k.box(0, colH + 5.95, 0, 10, 0.6, depth - 3, SS, 0, m);
  // Quadrige (char + 4 chevaux + Victoria), vert-de-gris, tourné vers la ville (+z)
  const qy = colH + 6.55;
  const V = BER.verdigris;
  const VD = 0x5b8f78;
  for (let i = 0; i < 4; i++) {
    const hx = -2.25 + i * 1.5;
    k.box(hx, qy + 1.2, 1.2, 0.8, 1.1, 2.4, V, 0, m); // corps
    for (const dz of [0.25, 2.1]) for (const dx of [-0.25, 0.25]) k.box(hx + dx, qy, dz, 0.18, 1.25, 0.18, VD, 0, m);
    k.prim('box', hx, qy + 2.6, 2.6, 0.5, 1.3, 0.6, V, 0, m, -0.6); // encolure cabrée
    k.box(hx, qy + 3.05, 3.05, 0.42, 0.5, 0.95, V, 0, m); // tête
  }
  k.box(0, qy, -1.1, 3.6, 1.6, 1.8, VD, 0, m); // char
  k.cyl(-1.9, qy, -1.1, 0.75, 0.15, VD, m);
  k.cyl(1.9, qy, -1.1, 0.75, 0.15, VD, m);
  // Victoria : robe, buste, tête, ailes, bâton à couronne de laurier
  k.cone(0, qy + 1.6, -1.2, 0.75, 2.6, V, m);
  k.box(0, qy + 3.6, -1.2, 0.7, 0.9, 0.5, V, 0, m);
  k.dome(0, qy + 4.5, -1.2, 0.35, 0.5, V, m);
  k.prim('box', -0.9, qy + 4.2, -1.5, 0.12, 2.2, 1.0, V, 0, m, 0, 0.5);
  k.prim('box', 0.9, qy + 4.2, -1.5, 0.12, 2.2, 1.0, V, 0, m, 0, -0.5);
  L(m, 0.55, qy + 2.2, -0.9, _a);
  L(m, 0.75, qy + 6.4, -0.6, _b);
  k.beam(_a, _b, 0.12, VD, true);
  k.prim('torus', 0.75, qy + 6.6, -0.6, 0.45, 0.45, 0.45, BER.gold, 0, m);
}

/**
 * Reichstag : bloc massif à 4 tours d'angle, portique à 6 colonnes et fronton (façade +z), coupole de
 * verre surhaussée (coque translucide dans `glass` si fourni, nervures, cerces, rampes, cône à miroirs).
 * Base à y = 0 (sol).
 */
export function reichstag(k: PropKit, m: THREE.Matrix4, glass?: PropKit): void {
  const S = BER.stone;
  const SS = BER.stoneShade;
  const w = 50; // x
  const d = 34; // z
  const h = 15;
  k.box(0, 0, 0, w, h, d, S, 0, m);
  k.box(0, h, 0, w + 0.6, 0.8, d + 0.6, SS, 0, m); // corniche
  for (let i = 0; i < 4; i++) {
    // rangées de fenêtres sur les 4 faces
    const y = 2.5 + i * 3.1;
    k.box(0, y, d / 2 + 0.02, w - 4, 1.3, 0.1, BER.window, 0, m);
    k.box(0, y, -d / 2 - 0.02, w - 4, 1.3, 0.1, BER.window, 0, m);
    k.box(w / 2 + 0.02, y, 0, 0.1, 1.3, d - 4, BER.window, 0, m);
    k.box(-w / 2 - 0.02, y, 0, 0.1, 1.3, d - 4, BER.window, 0, m);
  }
  for (const x of [-w / 2, w / 2]) {
    for (const z of [-d / 2, d / 2]) {
      k.box(x, 0, z, 9, h + 5, 9, S, 0, m);
      k.box(x, h + 5, z, 9.6, 0.8, 9.6, SS, 0, m);
      k.box(x, h + 5.8, z, 6, 1.4, 6, SS, 0, m);
    }
  }
  // portique (façade +z) : perron, 6 colonnes, entablement, fronton
  k.box(0, 0, d / 2 + 4, 24, 1.6, 8, SS, 0, m);
  for (let i = 0; i < 6; i++) k.cyl(-10 + i * 4, 1.6, d / 2 + 6.2, 0.8, 11, S, m);
  k.box(0, 12.6, d / 2 + 4, 24, 1.8, 8.4, S, 0, m);
  k.gable(m, 0, 14.4, d / 2 + 4, 24, 4.6, 8.4, SS);
  k.box(0, 14.4, d / 2 + 8.25, 14, 1.2, 0.1, SS, 0, m); // bandeau (sans inscription)
  // coupole de verre (Foster) : tambour, coque vitrée translucide (maillage `glass` séparé), 24 nervures
  // méridiennes, 5 cerces, double rampe hélicoïdale et cône à miroirs (pointe en bas) visibles au travers.
  const y0 = h + 0.8;
  const R = 11.5;
  const H = 14.5; // coupole surhaussée (h/r ≈ 1,25 comme l'originale)
  const yb = y0 + 1.6;
  k.cyl(0, y0, 0, 12.6, 1.6, SS, m); // tambour
  k.box(0, y0 + 1.6, 0, 26, 0.3, 26, SS, 0, m); // terrasse du toit
  if (glass) glass.prim('dome', 0, yb, 0, R, H, R, 0xd8eef2, 0, m);
  else k.dome(0, yb, 0, R, H, BER.glass, m);
  const ell = (u: number): [number, number] => [R * Math.cos(u), H * Math.sin(u)];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    for (let j = 0; j < 4; j++) {
      const [r0, h0] = ell((j / 4) * (Math.PI / 2));
      const [r1, h1] = ell(((j + 1) / 4) * (Math.PI / 2));
      L(m, Math.cos(a) * (r0 + 0.08), yb + h0, Math.sin(a) * (r0 + 0.08), _a);
      L(m, Math.cos(a) * (r1 + 0.08), yb + h1, Math.sin(a) * (r1 + 0.08), _b);
      k.beam(_a, _b, 0.2, BER.glassDark);
    }
  }
  for (let j = 1; j <= 5; j++) {
    const [rr, hh] = ell((j / 6) * (Math.PI / 2));
    k.prim('ring', 0, yb + hh, 0, rr + 0.1, rr + 0.1, 1.2, BER.glassDark, 0, m, Math.PI / 2);
  }
  // rampes hélicoïdales (2 spires décalées)
  for (const ph of [0, Math.PI]) {
    for (let i = 0; i < 14; i++) {
      const u0 = i / 14;
      const u1 = (i + 1) / 14;
      const P = (u: number, out: THREE.Vector3): THREE.Vector3 => {
        const [rr, hh] = ell(u * 1.05);
        const a = ph + u * Math.PI * 3;
        return L(m, Math.cos(a) * (rr - 1.4), yb + hh * 0.92, Math.sin(a) * (rr - 1.4), out);
      };
      k.beam(P(u0, _a), P(u1, _b), 0.45, 0xeef1f2);
    }
  }
  k.prim('cone12', 0, yb + 6.5, 0, 3.8, 11, 3.8, 0xe7edf0, 0, m, Math.PI); // cône à miroirs
  k.prim('ring', 0, yb + H, 0, 2.6, 2.6, 2.4, BER.glassDark, 0, m, Math.PI / 2); // oculus
}

/** Colonne de la Victoire (Siegessäule) : socle, salle à colonnes, fût à anneaux dorés, Victoria dorée. */
export function victoryColumn(k: PropKit, m: THREE.Matrix4): void {
  const granite = 0x8a5a52;
  const shaft = 0xd2ae8a;
  k.box(0, 0, 0, 13, 4, 13, granite, 0, m);
  k.box(0, 4, 0, 11, 0.6, 11, BER.stoneShade, 0, m);
  k.cyl(0, 4.6, 0, 4.6, 6, BER.stone, m);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    k.cyl(Math.cos(a) * 5.3, 4.6, Math.sin(a) * 5.3, 0.32, 6, BER.stone, m, 6);
  }
  k.cyl(0, 10.6, 0, 6, 0.8, BER.stoneShade, m);
  let y = 11.4;
  for (let i = 0; i < 4; i++) {
    k.cyl(0, y, 0, 2.2 - i * 0.12, 8.6, shaft, m);
    y += 8.6;
    if (i < 3) {
      k.cyl(0, y - 0.4, 0, 2.45 - i * 0.12, 0.9, BER.gold, m); // tambours de canons dorés
      y += 0.5;
    }
  }
  k.cyl(0, y, 0, 3, 1, BER.stoneShade, m); // chapiteau / plateforme
  k.cyl(0, y + 1, 0, 1.4, 1.6, BER.gold, m);
  // Victoria dorée (« Goldelse »)
  const vy = y + 2.6;
  const G = BER.gold;
  k.cone(0, vy, 0, 1.25, 4.2, G, m);
  k.box(0, vy + 3.6, 0, 1.1, 1.4, 0.7, G, 0, m);
  k.dome(0, vy + 5, 0, 0.5, 0.7, G, m);
  k.prim('box', -1.5, vy + 4.6, -0.45, 0.16, 3.6, 1.6, G, 0, m, 0, 0.55);
  k.prim('box', 1.5, vy + 4.6, -0.45, 0.16, 3.6, 1.6, G, 0, m, 0, -0.55);
  L(m, 0.5, vy + 4.2, 0.2, _a);
  L(m, 1.4, vy + 6.8, 0.6, _b);
  k.beam(_a, _b, 0.22, G);
  k.prim('torus', 1.45, vy + 7.1, 0.6, 0.55, 0.55, 0.55, G, 0, m, Math.PI / 2);
}

/** Tronc de cône (cylindre effilé, ouvert) ajouté tel quel au kit. */
function frustum(k: PropKit, m: THREE.Matrix4, y: number, h: number, rBot: number, rTop: number, color: number, seg = 12): void {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, true);
  k.addGeometry(g, new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, y + h / 2, 0)), color);
  g.dispose();
}

/** Géométrie du Fernsehturm (hauteurs en m, sur-échelonné ×≈0,4 ; la sphère est l'ancre visuelle). */
export const TV = { sphereY: 97, sphereR: 10.5, bandY: 95.2, top: 152 } as const;

/**
 * Fernsehturm : pavillon d'entrée à toit plissé (6 pointes), fût de béton effilé, sphère argentée à
 * facettes et bandeau vitré (restaurant tournant = maillage séparé), fût supérieur, antenne rouge et
 * blanche. Renvoie la hauteur (m) de la base du bandeau du restaurant.
 */
export function fernsehturm(k: PropKit, m: THREE.Matrix4): number {
  const C = BER.concrete;
  // pavillon : socle + toit plissé en étoile (pignons rayonnants)
  k.cyl(0, 0, 0, 15, 3.6, 0xdedbd2, m);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const ry = -a + Math.PI / 2;
    const pm = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeRotationY(ry));
    k.gable(pm, 0, 3.6, 9.5, 7.5, 4.2, 9, 0xeeebe4);
    k.box(0, 0.3, 14.6, 6, 2.6, 0.2, BER.glassDark, 0, pm); // vitrages
  }
  // fût effilé (base évasée), anneaux de coffrage
  frustum(k, m, 0, 7, 7.2, 5.6, C);
  frustum(k, m, 7, 81, 5.6, 2.7, C);
  for (const y of [30, 55, 76]) {
    const r = 5.6 - ((y - 7) / 81) * 2.9;
    k.cyl(0, y, 0, r + 0.12, 0.5, BER.concreteDark, m, 8);
  }
  // sphère à facettes + bandeau vitré
  const { sphereY: cy, sphereR: r } = TV;
  k.prim('sphere', 0, cy, 0, r, r, r, 0xd7dde2, 0, m);
  k.prim('cyl12', 0, TV.bandY + 1.2, 0, r + 0.05, 2.6, r + 0.05, BER.glassDark, 0, m);
  k.prim('cyl12', 0, TV.bandY + 3.9, 0, r * 0.93, 0.6, r * 0.93, 0xb9c2c9, 0, m);
  // fût supérieur + antenne rayée
  k.cyl(0, cy + r - 1, 0, 2.2, 12, 0xe3e0d8, m);
  const colors = [BER.red, BER.white];
  const y0 = cy + r + 11;
  const seg = (TV.top - 3 - y0) / 7;
  for (let i = 0; i < 7; i++) k.cyl(0, y0 + i * seg, 0, 1.15 - i * 0.12, seg, colors[i % 2], m, 6);
  k.cone(0, TV.top - 3, 0, 0.35, 3, BER.red, m);
  return TV.bandY;
}

/**
 * Weltzeituhr (horloge universelle d'Alexanderplatz) : colonne, tambour à 24 pans de couleurs (sans
 * inscriptions), anneau et modèle d'atome (orbites + sphère) au sommet.
 */
export function weltzeituhr(k: PropKit, m: THREE.Matrix4): void {
  k.cyl(0, 0, 0, 2.6, 0.4, 0x8c8a84, m);
  k.cyl(0, 0.4, 0, 0.45, 4.2, 0x9aa1a6, m, 8);
  k.cyl(0, 4.6, 0, 2.3, 0.35, 0xc9ccce, m);
  const cols = [0x3d6fb0, 0xe0b12f, 0xc8102e, 0x2f7d4a, 0xf2f0ea, 0x6a4c93];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    k.prim('box', Math.cos(a) * 1.95, 6.0, Math.sin(a) * 1.95, 1.05, 2.5, 0.12, cols[i % cols.length], Math.PI / 2 - a, m);
  }
  k.cyl(0, 4.95, 0, 1.85, 2.5, 0xe9e6df, m);
  k.cyl(0, 7.45, 0, 2.3, 0.3, 0xc9ccce, m);
  k.cyl(0, 7.75, 0, 0.15, 1.6, 0x9aa1a6, m, 6);
  for (let i = 0; i < 3; i++) k.prim('ring', 0, 9.9, 0, 1.6, 1.6, 2.5, 0xd8b24a, (i * Math.PI) / 3, m, Math.PI / 2 + 0.9);
  k.prim('sphere', 0, 9.9, 0, 0.45, 0.45, 0.45, 0xe0b12f, 0, m);
}

/** Bandeau du restaurant tournant (maillage séparé animé) : 16 baies alternées autour de la sphère. */
export function fernsehturmResto(k: PropKit, radius: number): void {
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    k.prim('box', Math.cos(a) * radius, 0.9, Math.sin(a) * radius, 0.25, 1.8, 3.4, i % 2 === 0 ? 0xffe8a0 : BER.window, -a);
  }
}

/** Berliner Dom : nef, tambour + grand dôme vert-de-gris, lanterne, 4 tours d'angle à petits dômes. Façade +z. */
export function berlinerDom(k: PropKit, m: THREE.Matrix4): void {
  const S = 0xd3c7ae;
  const SS = 0xb5a789;
  const V = BER.verdigris;
  k.box(0, 0, 0, 40, 18, 30, S, 0, m);
  k.box(0, 18, 0, 40.6, 0.8, 30.6, SS, 0, m);
  for (let i = 0; i < 3; i++) k.box(0, 4 + i * 4.5, 15.05, 34, 2, 0.1, BER.window, 0, m);
  k.cyl(0, 18.8, 0, 10, 7, S, m, 8);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    k.cyl(Math.cos(a) * 10.3, 18.8, Math.sin(a) * 10.3, 0.4, 7, SS, m, 6);
  }
  k.dome(0, 25.8, 0, 11.5, 13, V, m);
  k.cyl(0, 38.6, 0, 1.8, 4, S, m);
  k.dome(0, 42.6, 0, 1.9, 2, V, m);
  k.cone(0, 44.4, 0, 0.5, 2.6, BER.gold, m);
  for (const x of [-17, 17]) {
    for (const z of [-12, 12]) {
      k.box(x, 18, z, 7, 9, 7, S, 0, m);
      k.cyl(x, 27, z, 3.2, 2, SS, m);
      k.dome(x, 29, z, 3.4, 4.6, V, m);
      k.cone(x, 33.4, z, 0.35, 2, BER.gold, m);
    }
  }
  // portique (façade +z)
  k.box(0, 0, 17.5, 22, 1.4, 5, SS, 0, m);
  for (let i = 0; i < 6; i++) k.cyl(-9 + i * 3.6, 1.4, 19, 0.7, 12, S, m);
  k.box(0, 13.4, 17.5, 22, 1.6, 5.4, S, 0, m);
  k.gable(m, 0, 15, 17.5, 22, 4, 5.4, SS);
}

/**
 * Potsdamer Platz : tours de verre et d'acier (prisme vitré, tour de brique à pointe, tour courbe à
 * pans) et la tour à feux historique (5 pans verts, horloge, feux). Base y = 0 du repère.
 */
export function potsdamerTowers(k: PropKit, m: THREE.Matrix4): void {
  // Tour vitrée (pans + bandeaux)
  k.box(-20, 0, 0, 16, 62, 16, BER.glass, 0.35, m);
  for (let y = 4; y < 62; y += 6) k.box(-20, y, 0, 16.3, 0.5, 16.3, BER.glassDark, 0.35, m);
  // Tour de brique sombre à gradins (sans enseigne)
  k.box(4, 0, -8, 15, 48, 13, 0x6e3b2e, 0, m);
  k.box(4, 48, -8, 12, 10, 10, 0x6e3b2e, 0, m);
  k.box(4, 58, -8, 7, 6, 6, 0x5c3127, 0, m);
  for (let y = 3; y < 48; y += 3.5) k.box(4, y, -1.45, 13, 1.4, 0.1, BER.window, 0, m);
  // Tour courbe (cylindre à 8 pans) + toit-tente
  k.cyl(24, 0, 10, 9, 54, 0x8fb5c4, m, 8);
  for (let y = 5; y < 54; y += 5) k.cyl(24, y, 10, 9.15, 0.5, BER.glassDark, m, 8);
  k.cone(10, 18, 24, 15, 7, 0xd5dde2, m); // toit-tente du forum
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    L(m, 10 + Math.cos(a) * 14, 0, 24 + Math.sin(a) * 14, _a);
    L(m, 10 + Math.cos(a) * 12, 18.5, 24 + Math.sin(a) * 12, _b);
    k.beam(_a, _b, 0.5, BER.metal);
  }
}

/** Tour à feux historique de Potsdamer Platz (5 pans verts, horloge, feux tricolores). */
export function trafficTower(k: PropKit, m: THREE.Matrix4): void {
  const G = 0x2f5d3a;
  k.cyl(0, 0, 0, 1.1, 7, G, m, 6);
  k.cyl(0, 7, 0, 1.5, 2.2, G, m, 6);
  k.cyl(0, 9.2, 0, 1.7, 0.4, BER.gold, m, 6);
  k.cone(0, 9.6, 0, 0.6, 1.2, G, m);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const c = [BER.red, BER.yellow, 0x2fbf4a][i % 3];
    k.prim('box', Math.cos(a) * 1.5, 8.1, Math.sin(a) * 1.5, 0.12, 0.5, 0.5, c, -a, m);
    k.prim('box', Math.cos(a) * 1.15, 5.5, Math.sin(a) * 1.15, 0.12, 0.9, 0.9, BER.white, -a, m);
  }
}

/**
 * Checkpoint Charlie symbolique : guérite blanche à toit plat, sacs de sable, panneau générique sur
 * deux poteaux. Aucun uniforme, aucun drapeau, aucun personnage. Repère : +z vers le couloir.
 */
export function checkpointHut(k: PropKit, m: THREE.Matrix4): void {
  k.box(0, 0, 0, 3.2, 2.6, 2.8, BER.white, 0, m);
  k.box(0, 2.6, 0, 3.8, 0.3, 3.4, 0xdedad0, 0, m);
  for (const x of [-0.8, 0.8]) k.box(x, 1.2, 1.42, 1.1, 0.9, 0.06, BER.window, 0, m);
  k.box(1.61, 0, 0.2, 0.06, 2.1, 1, 0x9aa3a8, 0, m);
  k.box(0, 2.9, 0, 1.6, 0.5, 0.15, BER.white, 0, m); // panneau de toit (vierge)
  // sacs de sable : murets devant et sur le côté
  for (let row = 0; row < 3; row++) {
    const n = 7 - (row % 2);
    for (let i = 0; i < n; i++) k.box(-2.7 + i * 0.9 + (row % 2) * 0.45, row * 0.34, 2.4, 0.82, 0.34, 0.55, BER.sandbag, (i % 2) * 0.08, m);
    for (let i = 0; i < 4; i++) k.box(-2.6, row * 0.34, -1.3 + i * 0.9 + (row % 2) * 0.3, 0.55, 0.34, 0.82, BER.sandbag, 0, m);
  }
}
