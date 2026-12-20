/**
 * Paris — détails de rue reconnaissables (retour PO) : café-terrasse, kiosque à journaux vert,
 * colonne Morris, station de vélos en libre-service générique, boulangerie, bateau-mouche.
 * Aucune marque ni logo réel. Tout est fusionné dans le lot de décor (sauf le bateau-mouche animé).
 * Repère local : y = 0 au trottoir, +z = vers la chaussée.
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';
import { PARIS, type ParisKit, whiteVertexColors } from './kit';

const AWNING_RED = 0xa8262f;
const KIOSK_GREEN = 0x2f5d3a;
const RATTAN = 0xb98a4e;

/** Terrasse de café : store rayé, guéridons ronds, chaises bistrot en rotin, ardoise. */
export function addCafeTerrace(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4, tables = 4): void {
  const w = tables * 2.4 + 1;
  // devanture + store
  kit.put(b, m, kit.box, 0, 2, -3.2, w, 4, 0.4, 0x5b2a24);
  kit.put(b, m, kit.box, 0, 1.8, -2.98, w - 1.2, 2.6, 0.06, PARIS.window);
  for (let k = 0; k < Math.ceil(w / 0.8); k++) {
    const x = -w / 2 + 0.4 + k * 0.8;
    kit.put(b, m, kit.box, x, 3.6, -1.7, 0.8, 0.08, 3, k % 2 === 0 ? AWNING_RED : PARIS.white, 0, 0.32);
  }
  kit.put(b, m, kit.box, 0, 3.05, -0.25, w, 0.35, 0.06, AWNING_RED); // lambrequin
  for (let i = 0; i < tables; i++) {
    const x = -w / 2 + 1.7 + i * 2.4;
    for (const z of [-1.4, 0.4]) {
      kit.put(b, m, kit.box, x, 0.36, z, 0.08, 0.72, 0.08, PARIS.iron);
      kit.put(b, m, kit.cyl, x, 0.74, z, 0.38, 0.04, 0.38, 0xd8d2c4); // guéridon marbre
      for (const dx of [-0.6, 0.6]) {
        kit.put(b, m, kit.box, x + dx, 0.3, z, 0.42, 0.36, 0.42, RATTAN); // assise (pieds en ombre)
        kit.put(b, m, kit.box, x + dx * 1.35, 0.75, z, 0.06, 0.6, 0.42, RATTAN); // dossier
      }
    }
  }
  // ardoise « menu » (sans texte)
  kit.put(b, m, kit.box, w / 2 + 0.4, 0.6, 0.6, 0.6, 1.1, 0.06, 0x222222, 0, 0.12);
}

/** Kiosque à journaux vert à dôme (style Davioud), présentoirs colorés. */
export function addKiosk(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4): void {
  kit.put(b, m, kit.cyl, 0, 1.4, 0, 1.4, 2.8, 1.4, KIOSK_GREEN);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    kit.put(b, m, kit.box, Math.sin(a) * 1.38, 1.6, Math.cos(a) * 1.38, 0.9, 1.1, 0.05, [0xe9c46a, 0xe76f51, 0x8ab17d, 0xf4f1de][k % 4], a);
  }
  kit.put(b, m, kit.cyl, 0, 2.95, 0, 1.7, 0.3, 1.7, KIOSK_GREEN);
  kit.put(b, m, kit.dome, 0, 3.1, 0, 1.6, 1.1, 1.6, KIOSK_GREEN);
  kit.put(b, m, kit.cone8, 0, 4.5, 0, 0.18, 0.6, 0.18, PARIS.gold);
}

/** Colonne Morris : fût vert à affiches, petit dôme festonné. */
export function addMorrisColumn(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4): void {
  kit.put(b, m, kit.cyl, 0, 0.2, 0, 0.75, 0.4, 0.75, KIOSK_GREEN);
  kit.put(b, m, kit.cyl, 0, 1.75, 0, 0.62, 2.7, 0.62, 0xe8dcc0);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    kit.put(b, m, kit.box, Math.sin(a) * 0.62, 1.9, Math.cos(a) * 0.62, 0.7, 1.4, 0.04, [0xd1495b, 0x00798c, 0xedae49, 0x30638e][k], a);
  }
  kit.put(b, m, kit.cyl, 0, 3.2, 0, 0.75, 0.25, 0.75, KIOSK_GREEN);
  kit.put(b, m, kit.dome, 0, 3.3, 0, 0.7, 0.7, 0.7, KIOSK_GREEN);
  kit.put(b, m, kit.cone8, 0, 4.1, 0, 0.1, 0.35, 0.1, KIOSK_GREEN);
}

/** Station de vélos en libre-service générique (borne grise, vélos gris-vert sans logo). */
export function addBikeStation(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4, bikes = 6): void {
  kit.put(b, m, kit.box, -bikes * 0.45 - 0.8, 0.9, 0, 0.5, 1.8, 0.35, 0x8a9399); // borne
  kit.put(b, m, kit.box, -bikes * 0.45 - 0.8, 1.4, 0.18, 0.36, 0.3, 0.02, 0x30363f); // écran
  const wheel = new THREE.TorusGeometry(0.33, 0.04, 3, 8);
  for (let i = 0; i < bikes; i++) {
    const x = -bikes * 0.45 + 0.45 + i * 0.9;
    kit.put(b, m, kit.box, x, 0.45, -0.6, 0.12, 0.9, 0.12, 0x8a9399); // point d'attache
    for (const z of [-0.45, 0.45]) kit.put(b, m, wheel, x, 0.33, z, 1, 1, 1, 0x222222, Math.PI / 2);
    kit.put(b, m, kit.box, x, 0.62, 0, 0.08, 0.08, 0.95, 0x6f8f7f, 0, -0.25); // cadre
    kit.put(b, m, kit.box, x, 0.95, -0.38, 0.32, 0.06, 0.18, 0x222222); // selle
    kit.put(b, m, kit.box, x, 1.0, 0.4, 0.5, 0.05, 0.05, 0x222222); // guidon
    kit.put(b, m, kit.box, x, 0.85, 0.52, 0.3, 0.2, 0.25, 0x6f8f7f); // panier
  }
  wheel.dispose();
}

/** Boulangerie : petite échoppe à devanture bois peinte, vitrine de baguettes et croissants. */
export function addBoulangerie(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4): void {
  const FRONT = 0x2e4a6b;
  kit.put(b, m, kit.box, 0, 2.6, -2.2, 7, 5.2, 4.4, PARIS.stone);
  kit.put(b, m, kit.box, 0, 2.1, 0.05, 7.2, 4.2, 0.2, FRONT);
  kit.put(b, m, kit.box, 0, 4.45, 0.12, 6.4, 0.6, 0.1, PARIS.gold); // bandeau (sans texte)
  kit.put(b, m, kit.box, -1.4, 2, 0.17, 3.4, 2.4, 0.06, 0xf6e7c1); // vitrine éclairée
  kit.put(b, m, kit.box, 2.2, 1.6, 0.17, 1.4, 2.8, 0.06, 0x3a2a20); // porte
  // baguettes en panier et croissants en vitrine
  for (let k = 0; k < 6; k++) kit.put(b, m, kit.cyl, -2.6 + k * 0.45, 1.6, 0.3, 0.07, 1.2, 0.07, 0xd9a35b, 0, 0, 0.25);
  for (let k = 0; k < 4; k++) kit.put(b, m, kit.dome, -2.4 + k * 0.8, 2.5, 0.3, 0.25, 0.14, 0.14, 0xc9853a);
  for (let k = 0; k < Math.ceil(7 / 0.7); k++) {
    kit.put(b, m, kit.box, -3.15 + k * 0.7, 4.95, 0.75, 0.7, 0.06, 1.4, k % 2 === 0 ? 0xe9e2cf : FRONT, 0, 0.3);
  }
  kit.mansard(b, new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 5.2, -2.2)), 7, 4.4, 1.8, 1, PARIS.zinc);
}

/** Bateau-mouche (géométrie propre, animé le long de la Seine). Avant vers +x, base à la flottaison. */
export function buildBateauMouche(kit: ParisKit): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const I = new THREE.Matrix4();
  kit.put(b, I, kit.box, 0, 0.3, 0, 26, 1.6, 5.6, PARIS.white);
  kit.put(b, I, kit.box, 0, -0.35, 0, 26.2, 0.3, 5.8, 0x23324a);
  kit.put(b, I, kit.cone4, 13.6, 0.3, 0, 2.2, 3.2, 2.9, PARIS.white, 0, 0, -Math.PI / 2);
  // salon vitré
  kit.put(b, I, kit.box, -1, 1.8, 0, 19, 1.6, 5, 0x9fc4d6);
  kit.put(b, I, kit.box, -1, 2.7, 0, 19.4, 0.2, 5.4, PARIS.white);
  for (let k = 0; k < 10; k++) kit.put(b, I, kit.box, -10 + k * 2, 1.8, 0, 0.15, 1.6, 5.05, PARIS.white);
  // pont supérieur, bancs, passagers stylisés
  for (let k = 0; k < 6; k++) {
    kit.put(b, I, kit.box, -7 + k * 2.6, 3.0, 0, 0.5, 0.35, 3.6, 0x8b5a3c);
    kit.put(b, I, kit.box, -7 + k * 2.6, 3.5, -1 + (k % 3), 0.4, 0.7, 0.4, [0xe76f51, 0x2a9d8f, 0xe9c46a][k % 3]);
  }
  kit.put(b, I, kit.box, 10.5, 2.2, 0, 2, 2.2, 3.6, PARIS.white); // timonerie
  kit.put(b, I, kit.box, 10.5, 2.6, 0, 2.05, 0.6, 3.65, PARIS.window);
  kit.put(b, I, kit.cyl, -12.5, 3.2, 0, 0.06, 2.4, 0.06, PARIS.iron);
  return b.build();
}

/** Vert « mobilier parisien » (fonte peinte : bancs, fontaines, entrées de métro). */
const FONTE_GREEN = 0x2d5444;

/**
 * Entrée de métro « Art nouveau » générique (sans logo ni texte) : trémie d'escalier, balustrade en
 * fonte verte, deux candélabres recourbés à globes ambrés et fronton à panneau crème. Repère : +z vers
 * la chaussée, l'escalier descend selon −x.
 */
export function addMetroEntrance(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4): void {
  kit.put(b, m, kit.box, 0, 0.04, 0, 5.6, 0.08, 2.6, 0x16181b); // trémie (sombre)
  for (let k = 0; k < 4; k++) kit.put(b, m, kit.box, -1.6 + k * 0.9, 0.06, 0, 0.12, 0.1, 2.2, 0x55524c); // marches
  // balustrade en U
  kit.put(b, m, kit.box, 0, 0.5, 1.35, 5.8, 0.9, 0.08, FONTE_GREEN);
  kit.put(b, m, kit.box, 0, 0.5, -1.35, 5.8, 0.9, 0.08, FONTE_GREEN);
  kit.put(b, m, kit.box, -2.85, 0.5, 0, 0.08, 0.9, 2.7, FONTE_GREEN);
  // candélabres recourbés (tiges « végétales ») + globes ambrés
  for (const z of [-1.35, 1.35]) {
    kit.put(b, m, kit.box, 2.85, 1.6, z, 0.16, 3.2, 0.16, FONTE_GREEN);
    kit.put(b, m, kit.box, 2.85, 3.35, z * 0.82, 0.14, 0.6, 0.14, FONTE_GREEN, 0, z > 0 ? -0.5 : 0.5);
    kit.put(b, m, kit.cone8, 2.85, 3.75, z * 0.68, 0.22, 0.55, 0.22, 0xf08a24, 0, Math.PI);
  }
  // fronton : traverse + panneau crème (sans texte)
  kit.put(b, m, kit.box, 2.85, 2.7, 0, 0.12, 0.12, 2.7, FONTE_GREEN);
  kit.put(b, m, kit.box, 2.88, 2.35, 0, 0.06, 0.5, 1.9, 0xe8d9a0);
}

/** Fontaine Wallace : socle, quatre cariatides stylisées, dôme festonné — fonte vert bouteille. */
export function addWallaceFountain(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4): void {
  kit.put(b, m, kit.cyl, 0, 0.35, 0, 0.55, 0.7, 0.55, FONTE_GREEN);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    kit.put(b, m, kit.box, Math.sin(a) * 0.28, 1.35, Math.cos(a) * 0.28, 0.16, 1.3, 0.16, FONTE_GREEN, a);
  }
  kit.put(b, m, kit.cyl, 0, 2.05, 0, 0.5, 0.12, 0.5, FONTE_GREEN);
  kit.put(b, m, kit.cone8, 0, 2.4, 0, 0.5, 0.6, 0.5, FONTE_GREEN);
}

/** Banc Davioud (InstancedMesh) : assise et dossier à lattes vertes, pieds en fonte. Face vers +z. */
export function davioudBenchGeometry(kit: ParisKit): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const I = new THREE.Matrix4();
  kit.put(b, I, kit.box, 0, 0.45, 0, 1.9, 0.07, 0.45, FONTE_GREEN);
  kit.put(b, I, kit.box, 0, 0.78, -0.24, 1.9, 0.45, 0.06, FONTE_GREEN, 0, -0.18);
  for (const x of [-0.8, 0.8]) kit.put(b, I, kit.box, x, 0.3, -0.03, 0.08, 0.6, 0.5, PARIS.iron);
  return whiteVertexColors(b.build());
}
