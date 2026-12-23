/**
 * Londres — mobilier et « petit centre » : reliefs des façades (portiques, stores, enseignes, palans), pubs
 * génériques, cabines et boîtes aux lettres rouges, bus à impériale, taxis noirs, gardes à bonnet en
 * poil, fish & chips, théière géante, parapluies, balises Belisha, réverbères.
 * Aucune marque, aucun logo, aucun texte d'opérateur : tout est générique et caricatural.
 *
 * Repère local : base y = 0, façade / avant vers +z.
 */
import * as THREE from 'three';
import { LON, PropKit, lowDome } from './kit';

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
  k.prim('cone4', 0, 2.2, 0, 0.26, 4.4, 0.26, 0x22302a, 0, m);
  k.box(0, 4.2, 0, 0.36, 0.6, 0.36, 0xfff0c0, 0, m);
  k.cone(0, 4.8, 0, 0.42, 0.42, 0x22302a, m, true, Math.PI / 4);
}


// ---------------------------------------------------------------------------
// Reliefs de façade : repère au milieu de la façade, au sol, +z vers la rue, `w` largeur, `h` hauteur du mur
// ---------------------------------------------------------------------------

const _v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const _n = new THREE.Vector3();

/** Boîte adossée à un mur : quatre faces visibles (avant, côtés, dessus) et dessous si `under` (surplombs). */
export function ledge(k: PropKit, m: THREE.Matrix4, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number, under = false): void {
  const q = (a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], nx: number, ny: number, nz: number): void => {
    [a, b, c, d].forEach((p, i) => _v[i].set(p[0], p[1], p[2]).applyMatrix4(m));
    k.quad(_v[0], _v[1], _v[2], _v[3], color, _n.set(nx, ny, nz).transformDirection(m));
  };
  q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1);
  q([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], 0, 1, 0);
  q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0);
  q([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], 1, 0, 0);
  if (under) q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, -1, 0);
}

/** Portique de stuc : perron, deux colonnes, entablement ; `x` : axe de la porte. */
export function portico(k: PropKit, m: THREE.Matrix4, x: number): void {
  ledge(k, m, x - 1.05, x + 1.05, 0, 0.18, 0, 1.5, 0xe4dfd2);
  for (const s of [-1, 1]) k.cyl(x + s * 0.8, 0.18, 1.2, 0.15, 3.1, 0xffffff, m, 6);
  ledge(k, m, x - 1.1, x + 1.1, 3.28, 3.75, 0, 1.5, 0xffffff, true);
}

/** Grille noire de part et d'autre de l'entrée (courette anglaise). */
export function railings(k: PropKit, m: THREE.Matrix4, x0: number, x1: number, z = 1.5): void {
  ledge(k, m, x0, x1, 1, 1.07, z - 0.05, z, LON.black);
  ledge(k, m, x0, x1, 0.12, 0.17, z - 0.05, z, LON.black);
  const n = Math.max(1, Math.round((x1 - x0) / 0.42));
  const c = new THREE.Color(LON.black);
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    _v[0].set(x - 0.03, 0, z).applyMatrix4(m);
    _v[1].set(x + 0.03, 0, z).applyMatrix4(m);
    _v[2].set(x, 1.22, z).applyMatrix4(m);
    k.batch.tri(_v[0], _v[1], _v[2], c, _n.set(0, 0, 1).transformDirection(m));
  }
}

/** Store banne rayé, de x0 à x1, au-dessus de la vitrine. */
export function awning(k: PropKit, m: THREE.Matrix4, x0: number, x1: number, tone: number, y = 2.95): void {
  const n = Math.max(4, Math.round((x1 - x0) / 0.7));
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n;
    const b = x0 + ((x1 - x0) * (i + 1)) / n;
    const c = i % 2 ? 0xfbf6e8 : tone;
    const P = (x: number, yy: number, z: number, o: THREE.Vector3): THREE.Vector3 => o.set(x, yy, z).applyMatrix4(m);
    k.quad(P(a, y, 0.05, _v[0]), P(b, y, 0.05, _v[1]), P(b, y - 0.55, 1.25, _v[2]), P(a, y - 0.55, 1.25, _v[3]), c, _n.set(0, 1, 0.5).transformDirection(m));
    k.quad(P(a, y - 0.55, 1.25, _v[0]), P(b, y - 0.55, 1.25, _v[1]), P(b, y - 0.8, 1.25, _v[2]), P(a, y - 0.8, 1.25, _v[3]), c, _n.set(0, 0, 1).transformDirection(m));
  }
}

/** Enseigne suspendue en drapeau : potence, panneau, pictogramme (théière, livre, fleur…) en deux tons. */
export function hangingSign(k: PropKit, m: THREE.Matrix4, x: number, tone: number, icon: number): void {
  k.box(x, 4.35, 0.75, 0.07, 0.07, 1.5, LON.black, 0, m);
  k.box(x, 3.3, 0.95, 0.09, 1, 0.95, tone, 0, m);
  k.box(x, 3.5, 0.95, 0.13, 0.42, 0.42, icon, 0, m);
  k.box(x, 3.92, 0.95, 0.13, 0.16, 0.2, icon, 0, m);
}

/** Panier fleuri suspendu ou posé. */
export function basket(k: PropKit, m: THREE.Matrix4, x: number, y: number, z: number, tone: number): void {
  lowDome(k, x, y, z, 0.42, 0.34, 0x4f8a3a, m, true);
  lowDome(k, x, y + 0.16, z + 0.04, 0.36, 0.3, tone, m);
}

/** Palan d'entrepôt : poutre, moufle, ballot ; passerelle de fonte au niveau `y`. */
export function hoist(k: PropKit, m: THREE.Matrix4, h: number, bale: number): void {
  k.box(0, h - 2.6, 1.1, 0.28, 0.3, 2.4, 0x2f3438, 0, m);
  k.box(0, h - 6.2, 2, 0.05, 3.6, 0.05, 0x2f3438, 0, m);
  k.box(0, h - 7.4, 2, 1.1, 1.1, 0.9, bale, 0.3, m);
  for (const y of [4.3, 7.4]) {
    ledge(k, m, -1.4, 1.4, y, y + 0.14, 0, 1, 0x4a5054, true);
    ledge(k, m, -1.4, 1.4, y + 0.85, y + 0.93, 0.92, 1, 0x2f3438);
    for (const x of [-1.36, 0, 1.36]) k.box(x, y, 0.96, 0.06, 0.9, 0.06, 0x2f3438, 0, m);
  }
}

/** Mât oblique et drapeau à croix (motif générique rouge, blanc, bleu). */
export function flag(k: PropKit, m: THREE.Matrix4, y: number): void {
  k.prim('cyl6', 0, y + 1.1, 0.95, 0.06, 2.9, 0.06, 0xf2efe4, 0, m, 0.75);
  const f = new THREE.Matrix4().makeTranslation(0.05, y + 0.35, 1.75).premultiply(m);
  k.box(0, 0, 0, 0.05, 1.5, 2.3, 0x1f3f8f, 0, f);
  k.box(0, 0.5, 0, 0.09, 0.5, 2.3, 0xf6f3ea, 0, f);
  k.box(0, 0, 0, 0.09, 1.5, 0.6, 0xf6f3ea, 0, f);
  k.box(0, 0.61, 0, 0.12, 0.28, 2.3, 0xc8102e, 0, f);
  k.box(0, 0, 0, 0.12, 1.5, 0.32, 0xc8102e, 0, f);
}

/** Étal de marché sous toile rayée : cageots de couleurs vives. */
export function stall(k: PropKit, m: THREE.Matrix4, tone: number, rand: () => number): void {
  ledge(k, m, -1.9, 1.9, 0, 0.85, -0.6, 0.6, tone);
  const goods = [0xe2572b, 0xf2c53d, 0x5fa341, 0xc8304a, 0xf6efe0, 0x7a3f8c];
  for (let i = 0; i < 6; i++) ledge(k, m, -1.8 + i * 0.6, -1.3 + i * 0.6, 0.85, 1.05 + rand() * 0.2, -0.5, 0.5, goods[Math.floor(rand() * goods.length)]);
  for (const s of [-1, 1]) k.box(s * 1.95, 0, -0.55, 0.08, 2.5, 0.08, LON.black, 0, m);
  awning(k, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.75)), -2.1, 2.1, tone, 2.75);
}

/** Banc public à lattes et accoudoirs de fonte. */
export function bench(k: PropKit, m: THREE.Matrix4): void {
  k.box(0, 0.42, 0, 1.9, 0.09, 0.5, 0x2f6b4f, 0, m);
  k.box(0, 0.6, -0.24, 1.9, 0.42, 0.07, 0x2f6b4f, 0, m);
  for (const s of [-1, 1]) k.box(s * 0.8, 0, 0, 0.08, 0.6, 0.46, LON.black, 0, m);
}

/** Massif fleuri bordé de buis. */
export function flowerBed(k: PropKit, m: THREE.Matrix4, w: number, d: number, tones: ReadonlyArray<number>): void {
  ledge(k, m, -w / 2, w / 2, 0, 0.32, -d / 2, d / 2, 0x4c7f38);
  const n = Math.max(2, Math.round(w / 0.9));
  for (let i = 0; i < n; i++) lowDome(k, -w / 2 + ((i + 0.5) * w) / n, 0.3, 0, w / n / 2.1, 0.36, tones[i % tones.length], m);
}

/** Péniche habitée (« narrowboat ») : coque peinte, cabine à hublots, pots de fleurs. Axe +z, flottaison y = 0. */
export function narrowboat(k: PropKit, m: THREE.Matrix4, hull: number, cabin: number, len = 13): void {
  k.box(0, -0.3, 0, 2.6, 1.15, len, hull, 0, m);
  k.prim('cone4', 0, 0.28, len / 2 + 0.9, 1.84, 2, 0.82, hull, Math.PI / 4, m, Math.PI / 2);
  k.box(0, 0.85, -0.6, 2.1, 1.15, len * 0.72, cabin, 0, m);
  k.box(0, 2, -0.6, 2.3, 0.1, len * 0.74, 0xf2efe4, 0, m);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.box(s * 1.06, 1.2, -3.4 + i * 1.9, 0.05, 0.5, 0.8, 0x2f3842, 0, m);
  basket(k, m, 0, 2.15, 1.6, 0xe2466f);
  basket(k, m, 0, 2.15, -2.6, 0xf2c53d);
}

/** Camionnette de glaces (sans marque) : caisse crème et rose, auvent, cornet géant. Avant +z. */
export function iceCreamVan(k: PropKit, m: THREE.Matrix4): void {
  k.box(0, 0.4, -0.4, 2, 2, 4, 0xfdf3dc, 0, m);
  k.box(0, 0.4, 2, 1.9, 1.1, 1, 0xf2a7bd, 0, m);
  k.box(0, 0.4, -0.4, 2.06, 0.5, 4.06, 0xf2a7bd, 0, m);
  k.box(1.02, 1.35, -0.4, 0.05, 0.8, 1.9, 0x3a4853, 0, m);
  k.box(0, 1.5, 1.62, 1.7, 0.7, 0.06, 0x3a4853, 0, m);
  k.cone(0, 2.4, -0.8, 0.45, 1.1, 0xd99a4a, m);
  lowDome(k, 0, 3.4, -0.8, 0.55, 0.5, 0xffffff, m, true);
  for (const s of [-1, 1]) for (const z of [-1.5, 1.5]) k.prim('cyl6', s * 0.92, 0.38, z, 0.38, 0.25, 0.38, 0x161616, 0, m, 0, Math.PI / 2);
}
