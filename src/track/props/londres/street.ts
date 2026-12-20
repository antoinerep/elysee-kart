/**
 * Londres — mobilier et « petit centre » : maisons géorgiennes (géométries instanciées), pubs
 * génériques, cabines et boîtes aux lettres rouges, bus à impériale, taxis noirs, gardes à bonnet en
 * poil, fish & chips, théière géante, parapluies, balises Belisha, réverbères.
 * Aucune marque, aucun logo, aucun texte d'opérateur : tout est générique et caricatural.
 *
 * Repère local : base y = 0, façade / avant vers +z.
 */
import * as THREE from 'three';
import { LON, PropKit, lowDome } from './kit';

/** Maison géorgienne : 6 m de façade (x), 10 m de profondeur (z), façade en z = +5. */
export const HOUSE = { w: 6, d: 10, h: 12.5 } as const;

/**
 * Géométries d'une maison géorgienne en trois couches instanciées :
 *  - `body` : volume de brique en blanc (teinté par instance : brique brune ou jaune) ;
 *  - `trims` : fenêtres à guillotine, encadrements, rez-de-chaussée en stuc, toit d'ardoise,
 *    souches de cheminées et pots, grille noire, marches (couleurs fixes) ;
 *  - `door` : porte en blanc (teintée par instance : rouge, bleu, vert, noir, jaune…).
 */
export function georgianHouseGeometries(): { body: THREE.BufferGeometry; trims: THREE.BufferGeometry; door: THREE.BufferGeometry } {
  const { w, d, h } = HOUSE;
  const fz = d / 2;
  const body = new PropKit();
  body.box(0, 0, 0, w, h + 0.9, d, 0xffffff); // volume + parapet
  const t = new PropKit();
  // rez-de-chaussée en stuc crème + corniche
  t.box(0, 0, fz - 0.05, w + 0.02, 3.6, 0.2, LON.cream);
  t.box(0, h - 0.3, fz + 0.02, w + 0.04, 0.35, 0.16, 0xf6f2e8);
  // fenêtres à guillotine (vitre sombre) sur appuis blancs filants : 2 par étage × 3 étages + 1 au rez-de-chaussée
  for (let f = 0; f < 3; f++) {
    const y = 4.6 + f * 2.75;
    const wh = f === 0 ? 2.2 : f === 1 ? 1.9 : 1.4;
    t.box(0, y - 0.18, fz + 0.04, w - 1.2, 0.2, 0.16, 0xf6f4ee);
    for (const x of [-1.4, 1.4]) t.box(x, y, fz + 0.05, 1.05, wh, 0.06, LON.window);
  }
  // encadrement de porte (pilastres + imposte), marches, grille noire
  t.box(1.6, 0, fz + 0.1, 2.0, 3.1, 0.14, 0xf6f4ee);
  t.box(1.6, -0.2, fz + 0.7, 1.8, 0.35, 1.0, 0xe9e6de);
  t.box(-1.2, 0, fz + 1.6, 3.6, 1.0, 0.06, LON.black);
  // toit d'ardoise à deux pans derrière le parapet
  t.gable(new THREE.Matrix4(), 0, h + 0.2, -0.2, d - 1.6, 2.6, w - 0.3, LON.slate, Math.PI / 2);
  // souche de cheminée sur le mur mitoyen + rangée de pots en terre cuite
  t.box(-w / 2, h, -0.6, 1.0, 3.2, 2.6, 0x7a4a36);
  t.box(-w / 2, h + 3.2, -0.6, 0.5, 0.55, 2.2, 0xc06a3c);
  const door = new PropKit();
  door.box(1.6, 0, fz + 0.14, 1.2, 2.3, 0.1, 0xffffff);
  return { body: body.build(), trims: t.build(), door: door.build() };
}

/** Pub générique (rez-de-chaussée peint, bandeau doré vierge, grandes vitrines, enseigne suspendue
 * à pictogramme de chope, paniers fleuris) surmonté de deux étages de brique. Façade +z. */
export function pub(k: PropKit, m: THREE.Matrix4, paint: number): void {
  const w = 9;
  const d = 10;
  k.box(0, 0, 0, w, 11, d, LON.brick, 0, m);
  k.box(0, 11, 0, w + 0.3, 0.6, d + 0.3, LON.brickDark, 0, m);
  k.box(0, 0, d / 2 + 0.1, w + 0.2, 3.8, 0.3, paint, 0, m);
  k.box(0, 3.1, d / 2 + 0.3, w + 0.3, 0.7, 0.2, 0xc9a23a, 0, m); // bandeau doré (sans texte)
  for (const x of [-2.6, 2.6]) k.box(x, 0.8, d / 2 + 0.27, 3.0, 2.1, 0.05, 0xe8c27a, 0, m); // vitrines chaudes
  k.box(0, 0, d / 2 + 0.27, 1.2, 2.6, 0.05, 0x3a2414, 0, m);
  for (let f = 0; f < 2; f++) for (const x of [-2.8, 0, 2.8]) k.box(x, 5 + f * 3, d / 2 + 0.02, 1.2, 1.8, 0.1, 0xf6f4ee, 0, m);
  for (let f = 0; f < 2; f++) for (const x of [-2.8, 0, 2.8]) k.box(x, 5.15 + f * 3, d / 2 + 0.08, 0.95, 1.5, 0.04, LON.window, 0, m);
  // enseigne suspendue (potence + panneau + chope stylisée)
  k.box(w / 2 - 0.3, 4.6, d / 2 + 1.2, 0.1, 0.1, 2.4, LON.black, 0, m);
  k.box(w / 2 - 0.3, 3.2, d / 2 + 1.8, 0.12, 1.4, 1.2, paint, 0, m);
  k.box(w / 2 - 0.22, 3.5, d / 2 + 1.8, 0.04, 0.7, 0.5, 0xe0b040, 0, m);
  k.box(w / 2 - 0.2, 4.15, d / 2 + 1.8, 0.04, 0.2, 0.5, 0xfaf6ea, 0, m); // mousse
  // paniers fleuris
  for (const x of [-4, 4]) {
    lowDome(k, x, 3.4, d / 2 + 0.6, 0.55, 0.45, 0x4f8a3a, m, true);
    lowDome(k, x, 3.75, d / 2 + 0.75, 0.4, 0.35, 0xe25d8c, m, true);
  }
  k.gable(m, 0, 11.6, 0, d - 1, 3, w, LON.slate, Math.PI / 2);
}

/** Cabine téléphonique rouge (toit en voûte, vitrages à petits bois). Façade +z. */
export function phoneBox(k: PropKit, m: THREE.Matrix4): void {
  const R = LON.red;
  k.box(0, 0, 0, 1.15, 0.25, 1.15, 0x9e1015, 0, m);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * 0.5, 0.25, sz * 0.5, 0.15, 2.2, 0.15, R, 0, m);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Matrix4().makeRotationY((i * Math.PI) / 2).premultiply(m);
    k.box(0, 0.4, 0.5, 0.86, 1.95, 0.05, 0x40505c, 0, f);
    for (let r = 0; r < 4; r++) k.box(0, 0.75 + r * 0.42, 0.53, 0.86, 0.05, 0.03, R, 0, f);
    k.box(0, 2.18, 0.53, 0.9, 0.22, 0.04, 0xf2efe4, 0, f); // bandeau lumineux (vierge)
  }
  k.box(0, 2.45, 0, 1.2, 0.2, 1.2, R, 0, m);
  k.prim('cyl8', 0, 2.65, 0, 0.62, 0.3, 0.62, R, Math.PI / 8, m);
  lowDome(k, 0, 2.8, 0, 0.62, 0.22, R, m);
}

/** Boîte aux lettres « pillar box » rouge à chapeau. */
export function pillarBox(k: PropKit, m: THREE.Matrix4): void {
  k.cyl(0, 0, 0, 0.38, 0.2, LON.black, m, 8);
  k.cyl(0, 0.2, 0, 0.33, 1.25, LON.red, m, 8);
  k.cyl(0, 1.45, 0, 0.4, 0.1, LON.red, m, 8);
  lowDome(k, 0, 1.55, 0, 0.38, 0.22, LON.red, m);
  k.box(0, 1.15, 0.31, 0.32, 0.05, 0.06, LON.black, 0, m);
}

/** Bus rouge à impériale, générique (sans numéro ni opérateur). Avant vers +z, longueur 11 m. */
export function doubleDecker(k: PropKit, m: THREE.Matrix4): void {
  const R = LON.red;
  k.box(0, 0.45, 0, 2.5, 4.0, 11, R, 0, m);
  k.prim('cyl8', 0, 4.45, 0, 1.25, 10.6, 0.25, R, 0, m, Math.PI / 2); // toit bombé
  // bandeaux vitrés des deux niveaux + bande crème entre les ponts (clin d'œil rétro)
  for (const y of [1.6, 3.35]) {
    for (const sx of [-1, 1]) k.box(sx * 1.26, y, -0.3, 0.04, 0.85, 9.6, 0x1f262c, 0, m);
    k.box(0, y, 5.51, 2.2, 0.85, 0.04, 0x2a343c, 0, m);
    k.box(0, y, -5.51, 2.2, 0.85, 0.04, 0x2a343c, 0, m);
  }
  for (const sx of [-1, 1]) k.box(sx * 1.27, 2.68, 0, 0.03, 0.2, 11, 0xeee3c6, 0, m);
  k.box(0, 4.15, 5.52, 1.6, 0.3, 0.04, 0x111111, 0, m); // girouette (vierge)
  for (const sx of [-1, 1]) k.box(sx * 0.9, 0.75, 5.52, 0.35, 0.2, 0.04, 0xfff4c0, 0, m);
  for (const z of [-3.6, 3.4]) {
    for (const sx of [-1, 1]) k.prim('cyl6', sx * 1.15, 0.5, z, 0.5, 0.35, 0.5, 0x161616, 0, m, 0, Math.PI / 2);
  }
  k.box(1.27, 0.5, 4.4, 0.04, 1.8, 0.9, 0x1f262c, 0, m); // porte
}

/** Taxi noir londonien (silhouette arrondie), voyant jaune sur le toit (sans texte). Avant +z. */
export function blackCab(k: PropKit, m: THREE.Matrix4): void {
  const B = 0x18191c;
  k.box(0, 0.35, 0, 1.8, 0.85, 4.4, B, 0, m);
  k.box(0, 1.2, -0.3, 1.7, 0.75, 2.6, B, 0, m);
  k.prim('cyl8', 0, 1.95, -0.3, 0.85, 2.5, 0.2, B, 0, m, Math.PI / 2);
  for (const sx of [-1, 1]) k.box(sx * 0.86, 1.25, -0.3, 0.03, 0.55, 2.3, 0x56646e, 0, m);
  k.prim('box', 0, 1.45, 1.05, 1.55, 0.55, 0.05, 0x56646e, 0, m, -0.35);
  k.box(0, 2.08, 0.45, 0.5, 0.18, 0.22, 0xffc400, 0, m);
  k.box(0, 0.5, 2.21, 1.1, 0.35, 0.04, 0xb9bec4, 0, m); // calandre
  for (const sx of [-1, 1]) {
    k.box(sx * 0.6, 0.72, 2.2, 0.3, 0.26, 0.05, 0xfff4c0, 0, m);
    for (const z of [-1.4, 1.4]) k.prim('cyl6', sx * 0.82, 0.36, z, 0.36, 0.25, 0.36, 0x0d0d0d, 0, m, 0, Math.PI / 2);
  }
}

/** Garde caricatural à bonnet en poil (tunique rouge, sans arme) devant sa guérite. Face +z. */
export function guardAndBox(k: PropKit, m: THREE.Matrix4): void {
  // guérite
  k.box(0, 0, -0.9, 1.5, 2.8, 1.3, 0xe9e4d6, 0, m);
  k.box(0, 0.2, -0.24, 1.1, 2.3, 0.04, 0x2a2f36, 0, m);
  k.gable(m, 0, 2.8, -0.9, 1.7, 0.8, 1.5, 0x3a4048);
  // garde
  for (const sx of [-1, 1]) k.box(sx * 0.14, 0, 0.3, 0.2, 0.95, 0.24, 0x1b1d24, 0, m);
  k.box(0, 0.95, 0.3, 0.56, 0.75, 0.34, 0xc8102e, 0, m);
  k.box(0, 1.08, 0.3, 0.58, 0.1, 0.36, 0xf4f4f0, 0, m); // ceinturon
  for (const sx of [-1, 1]) k.box(sx * 0.36, 1.0, 0.3, 0.14, 0.68, 0.18, 0xc8102e, 0, m);
  lowDome(k, 0, 1.72, 0.3, 0.17, 0.18, 0xf1c9a5, m, true);
  k.cyl(0, 1.85, 0.3, 0.26, 0.7, 0x111111, m, 8); // bonnet en poil
  lowDome(k, 0, 2.55, 0.3, 0.26, 0.2, 0x111111, m);
  k.box(0, 1.85, 0.52, 0.12, 0.12, 0.03, 0xe0b12f, 0, m); // jugulaire dorée
}

/** Fish & chips : boutique à store bleu et blanc, poisson géant sur le toit, cornet de frites géant. */
export function fishAndChips(k: PropKit, m: THREE.Matrix4): void {
  k.box(0, 0, 0, 7, 4.2, 6, 0xf2efe6, 0, m);
  k.box(0, 0.6, 3.02, 5.6, 2.2, 0.05, 0xf3d98a, 0, m);
  for (let i = 0; i < 7; i++) k.prim('box', -3 + i, 3.3, 3.6, 1, 0.08, 1.4, i % 2 ? 0xffffff : 0x2a62b8, 0, m, 0.45);
  // poisson géant (corps en double cône, queue, œil)
  k.prim('cone8', -0.9, 6.2, 0, 1.0, 2.4, 0.5, 0xd99a3a, 0, m, 0, Math.PI / 2);
  k.prim('cone8', 1.4, 6.2, 0, 1.0, 2.2, 0.5, 0xd99a3a, 0, m, 0, -Math.PI / 2);
  k.prim('cone4', 2.9, 6.2, 0, 0.9, 1.0, 0.3, 0xc0822a, 0, m, 0, Math.PI / 2);
  k.box(-1.5, 6.3, 0.27, 0.2, 0.2, 0.05, 0x111111, 0, m);
  k.box(0.2, 4.2, 0, 0.15, 1.2, 0.15, 0x666666, 0, m);
  // cornet de frites géant (papier journal + frites)
  k.prim('cone8', 3.9, 1.3, 3.6, 0.7, 2.6, 0.7, 0xe8e4d8, 0, m, Math.PI);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    k.prim('box', 3.9 + Math.cos(a) * 0.3, 2.9, 3.6 + Math.sin(a) * 0.3, 0.14, 1.0, 0.14, 0xf2c84b, a, m, 0.2 * Math.sin(a), 0.2 * Math.cos(a));
  }
}

/** Théière géante (porcelaine blanche à motif bleu) sur le toit d'un salon de thé. Base y = 0. */
export function giantTeapot(k: PropKit, m: THREE.Matrix4, s: number): void {
  const W = 0xf4f6f8;
  const B = 0x2f5ea8;
  k.cyl(0, 0, 0, 1.4 * s, 0.3 * s, W, m, 8);
  k.dome(0, 1.3 * s, 0, 2.1 * s, 1.7 * s, W, m);
  k.prim('dome', 0, 1.3 * s, 0, 2.1 * s, 1.3 * s, 2.1 * s, W, 0, m, Math.PI);
  k.cyl(0, 1.0 * s, 0, 2.16 * s, 0.35 * s, B, m, 8); // bande bleue
  lowDome(k, 0, 2.9 * s, 0, 0.9 * s, 0.4 * s, B, m);
  lowDome(k, 0, 3.4 * s, 0, 0.25 * s, 0.25 * s, W, m);
  const a = new THREE.Vector3(1.8 * s, 1.0 * s, 0).applyMatrix4(m);
  const b = new THREE.Vector3(3.2 * s, 2.6 * s, 0).applyMatrix4(m);
  k.beam(a, b, 0.45 * s, W, true);
  k.prim('torus', -2.1 * s, 1.5 * s, 0, 0.9 * s, 0.9 * s, 2.2 * s, W, 0, m);
  // petit nuage de vapeur
  for (let i = 0; i < 3; i++) lowDome(k, 3.4 * s + i * 0.3 * s, 2.9 * s + i * 0.7 * s, 0, (0.35 - i * 0.07) * s, (0.35 - i * 0.07) * s, 0xffffff, m);
}

/** Passant sous son parapluie (silhouette simple). `umbrella` : couleur du parapluie. */
export function umbrellaPerson(k: PropKit, m: THREE.Matrix4, coat: number, umbrella: number): void {
  for (const sx of [-1, 1]) k.box(sx * 0.11, 0, 0, 0.16, 0.85, 0.2, 0x2a2a30, 0, m);
  k.box(0, 0.85, 0, 0.48, 0.75, 0.3, coat, 0, m);
  lowDome(k, 0, 1.66, 0, 0.15, 0.16, 0xf0c8a4, m, true);
  k.box(0.18, 1.2, 0.12, 0.04, 1.3, 0.04, 0x222222, 0, m);
  k.cone(0.18, 2.2, 0.12, 0.75, 0.45, umbrella, m);
}

/** Balise Belisha (passage piéton « zebra ») : poteau rayé noir et blanc, globe ambré. */
export function belisha(k: PropKit, m: THREE.Matrix4): void {
  for (let i = 0; i < 6; i++) k.cyl(0, i * 0.45, 0, 0.07, 0.45, i % 2 ? 0xf2f2f2 : 0x141414, m, 6);
  lowDome(k, 0, 2.85, 0, 0.26, 0.26, 0xffa31a, m, true);
}

/** Réverbère de quai (fût noir orné, lanterne). */
export function embankmentLamp(k: PropKit, m: THREE.Matrix4): void {
  k.cyl(0, 0, 0, 0.28, 0.7, 0x22302a, m, 6);
  k.cyl(0, 0.7, 0, 0.12, 3.6, 0x22302a, m, 6);
  k.box(0, 4.3, 0, 0.5, 0.12, 0.5, 0x22302a, 0, m);
  k.box(0, 4.42, 0, 0.36, 0.55, 0.36, 0xfff0c0, 0, m);
  k.cone(0, 4.97, 0, 0.36, 0.35, 0x22302a, m, true, Math.PI / 4);
}

/** Platane de Londres (instancié) : fût clair tacheté, houppier en 2 masses. */
export function planeTreeGeometry(): THREE.BufferGeometry {
  const b = new PropKit();
  b.cyl(0, 0, 0, 0.26, 3.4, 0x9c9580, undefined, 6);
  lowDome(b, 0, 3.0, 0, 2.6, 3.4, LON.plane);
  b.prim('cone8', 0, 2.6, 0, 2.6, 0.9, 2.6, 0x5e8740, 0, undefined, Math.PI);
  return b.build();
}

/** Immeuble générique (bloc + bandeaux de fenêtres + corniche), base y = 0, hauteur 1 (instancié). */
export function officeGeometry(): THREE.BufferGeometry {
  const b = new PropKit();
  b.box(0, 0, 0, 1, 1, 1, 0xffffff);
  for (let i = 0; i < 3; i++) b.box(0, 0.2 + i * 0.26, 0, 1.01, 0.07, 1.01, 0x7d8894);
  b.box(0, 0.985, 0, 1.03, 0.03, 1.03, 0x8a8478);
  return b.build();
}
