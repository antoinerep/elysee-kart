/**
 * Lyon — le « petit centre » : Vieux-Lyon au pied de Fourvière, entre la Saône et la courbe pavée
 * (research-cities-3 §C : façades ocre/rose des quais, tuile canal, Saint-Jean au bord de l'eau).
 *
 *  - Primatiale Saint-Jean : façade-écran plate tournée vers la Saône (est), 3 portails à gâbles,
 *    grande rose, galerie, contreforts à pinacles, nef + bas-côtés, 2 tours carrées du transept
 *    à toit plat, abside ; place Saint-Jean dallée et sa fontaine à pinacle.
 *  - Palais de justice historique « aux 24 colonnes » sur le quai, au nord de la cathédrale.
 *  - Tour Rose : tour d'escalier ronde Renaissance, rose, qui dépasse des toits de la rue Saint-Jean.
 * Les rangées d'immeubles des quais (city.ts) s'arrêtent autour de ces emprises (`VIEUX_LYON_KEEP_OUT`).
 * Tout est fusionné dans le maillage statique du circuit (0 draw call supplémentaire).
 */
import * as THREE from 'three';
import { Kit, placeMatrix } from './kit';
import { CITY_Y } from './layout';

/** Repère de la cathédrale : origine au pied de la façade, +z local = est (vers la Saône). */
export const CATHEDRAL = { x: -101, z: 33, yaw: Math.PI / 2 } as const;
/** Palais aux 24 colonnes : origine au pied de la colonnade, façade vers l'est. */
export const PALAIS = { x: -92.5, z: 5, yaw: Math.PI / 2 } as const;
export const TOUR_ROSE = { x: -120, z: 61 } as const;
/** Passerelle piétonne sur la Saône (structures.ts) : dans l'axe de la place Saint-Jean. */
export const PASSERELLE_Z = 40;

/** Emprises (AABB monde) réservées : pas d'immeuble instancié dedans. */
export const VIEUX_LYON_KEEP_OUT: ReadonlyArray<{ x0: number; x1: number; z0: number; z1: number }> = [
  { x0: -147, x1: -88, z0: 18, z1: 48 }, // cathédrale + place Saint-Jean
  { x0: -107, x1: -88, z0: -11, z1: 21 }, // palais de justice
  { x0: -125, x1: -115, z0: 56, z1: 66 }, // cour de la Tour Rose
];

const C = {
  stone: 0xe8ddc6,
  stoneShade: 0xd2c19f,
  stoneLight: 0xf0e6d0,
  dark: 0x3a3128,
  roof: 0x8c7a6c,
  rose: 0x5a4a8c,
  roseCore: 0xd9b45a,
  paving: 0xd6c8ab,
  pavingDark: 0xb9a98b,
  water: 0x6aa7c4,
  palais: 0xe8dfca,
  portico: 0x8f826c,
  tourRose: 0xe3958a,
  tile: 0xb5502e,
} as const;

const T = (m: THREE.Matrix4, x: number, y: number, z: number): THREE.Matrix4 => new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(x, y, z));

/** Ouverture gothique sombre (rectangle + arc brisé) centrée en x, base à y, sur le plan z. */
function lancet(kit: Kit, m: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, color: number = C.dark): void {
  kit.put(kit.box, x, y + h / 2, z, w, h, 0.2, color, 0, m);
  kit.gable(T(m, x, y + h, z), w, w * 0.62, 0.2, color);
}

function cathedral(kit: Kit): void {
  const m = placeMatrix(CATHEDRAL.x, CITY_Y, CATHEDRAL.z, CATHEDRAL.yaw);
  // Place Saint-Jean (dalles claires bordées, 11 m × 27 m devant la façade) + fontaine à pinacle
  kit.put(kit.box, 0, 0.03, 5.6, 28, 0.08, 11.8, C.pavingDark, 0, m);
  kit.put(kit.box, 0, 0.05, 5.6, 26.6, 0.08, 10.6, C.paving, 0, m);
  const fx = 7;
  const fz = 6;
  kit.put(kit.cyl8, fx, 0.4, fz, 2.3, 0.8, 2.3, C.stoneShade, 0, m);
  kit.put(kit.cyl8, fx, 0.45, fz, 1.95, 0.82, 1.95, C.water, 0, m);
  kit.put(kit.cyl6, fx, 1.6, fz, 0.45, 2.8, 0.45, C.stone, 0, m);
  for (const [dx, dz] of [
    [0.55, 0],
    [-0.55, 0],
    [0, 0.55],
    [0, -0.55],
  ] as const) {
    kit.put(kit.box, fx + dx, 3.5, fz + dz, 0.22, 1.6, 0.22, C.stone, 0, m);
  }
  kit.put(kit.cone4, fx, 5.3, fz, 0.85, 2.2, 0.85, C.stoneLight, Math.PI / 4, m);

  // Façade-écran
  const S = C.stone;
  kit.put(kit.box, 0, 12.5, -1.5, 22, 25, 3, S, 0, m);
  kit.gable(T(m, 0, 25, -1.5), 9, 4.2, 3, S);
  kit.put(kit.box, 0, 10.9, -1.4, 22.3, 0.5, 3.4, C.stoneLight, 0, m);
  kit.put(kit.box, 0, 19.2, -1.4, 22.3, 0.5, 3.4, C.stoneLight, 0, m);
  // galerie à arcatures sous la corniche
  for (let k = 0; k < 16; k++) lancet(kit, m, -9.75 + k * 1.3, 19.7, 0.05, 0.6, 1.4);
  // contreforts d'angle à pinacles + contreforts intermédiaires
  for (const sx of [-1, 1]) {
    kit.put(kit.box, sx * 11.6, 14, -1.3, 3, 28, 3.6, C.stoneShade, 0, m);
    kit.put(kit.cone4, sx * 11.6, 29.6, -1.3, 2.1, 3.2, 2.1, C.stoneShade, Math.PI / 4, m);
    kit.put(kit.box, sx * 4.3, 10.8, -1.2, 1.3, 21.6, 3.5, C.stoneShade, 0, m);
    // portail latéral, gâble et lancette haute
    lancet(kit, m, sx * 7.95, 0, 0.06, 3.0, 5.2);
    kit.gable(T(m, sx * 7.95, 5.8, 0.25), 4.4, 3.0, 0.45, C.stoneLight);
    lancet(kit, m, sx * 7.95, 12.6, 0.06, 1.5, 4.2);
  }
  // portail central + gâble
  lancet(kit, m, 0, 0, 0.06, 4.2, 6.4);
  kit.gable(T(m, 0, 7.0, 0.3), 6.4, 3.8, 0.5, C.stoneLight);
  // grande rose
  kit.put(kit.cyl12, 0, 15, 0.1, 3.7, 0.45, 3.7, C.stoneLight, 0, m, Math.PI / 2);
  kit.put(kit.cyl12, 0, 15, 0.14, 3.05, 0.45, 3.05, C.rose, 0, m, Math.PI / 2);
  for (let k = 0; k < 6; k++) kit.put(kit.box, 0, 15, 0.38, 0.18, 6.1, 0.06, C.stoneLight, 0, m, 0, (k * Math.PI) / 6);
  kit.put(kit.cyl8, 0, 15, 0.2, 0.7, 0.45, 0.7, C.roseCore, 0, m, Math.PI / 2);

  // Nef, bas-côtés, fenêtres hautes
  kit.put(kit.box, 0, 9.5, -20, 14, 19, 34, C.stoneShade, 0, m);
  kit.gable(T(m, 0, 19, -20), 14.6, 3.4, 34, C.roof);
  for (const sx of [-1, 1]) {
    kit.put(kit.box, sx * 9.25, 5.5, -20, 4.5, 11, 32, C.stone, 0, m);
    kit.put(kit.box, sx * 9.4, 11.5, -20, 5.2, 0.4, 32.4, C.roof, 0, m, 0, sx * 0.28);
    for (let k = 0; k < 5; k++) {
      kit.put(kit.box, sx * 7.05, 15.4, -8 - k * 5.6, 0.2, 3.4, 1.3, C.dark, 0, m);
      kit.put(kit.box, sx * 11.55, 6.2, -8 - k * 5.6, 0.2, 3.0, 1.2, C.dark, 0, m);
    }
    // tours carrées du transept, toit plat à balustrade, baies du beffroi
    kit.put(kit.box, sx * 10, 13.5, -30, 6.5, 27, 6.5, C.stone, 0, m);
    kit.put(kit.box, sx * 10, 27.3, -30, 7.2, 0.7, 7.2, C.stoneLight, 0, m);
    for (let k = 0; k < 2; k++) {
      kit.put(kit.box, sx * 13.3, 21.5, -31.4 + k * 2.8, 0.2, 3.6, 1.1, C.dark, 0, m);
      kit.put(kit.box, sx * 10 - 1.4 + k * 2.8, 21.5, -26.7, 1.1, 3.6, 0.2, C.dark, 0, m);
    }
  }
  // abside + toit conique
  kit.put(kit.halfCyl, 0, 8.5, -37, 7, 17, 7, C.stone, Math.PI, m);
  kit.put(kit.cone8, 0, 18.5, -37, 7.3, 3, 7.3, C.roof, 0, m);
}

/** Palais de justice historique : podium, 24 colonnes corinthiennes, entablement, attique. */
function palais(kit: Kit): void {
  const m = placeMatrix(PALAIS.x, CITY_Y, PALAIS.z, PALAIS.yaw);
  const len = 28;
  for (let k = 0; k < 4; k++) kit.put(kit.box, 0, 0.18 + k * 0.3, 1.4 - k * 0.55, len + 1 - k * 0.3, 0.36 + k * 0.3, 1.2, C.stoneLight, 0, m);
  kit.put(kit.box, 0, 1.25, -6.5, len, 0.5, 13, C.stoneLight, 0, m);
  kit.put(kit.box, 0, 8, -7.4, len, 13.5, 11, C.palais, 0, m);
  kit.put(kit.box, 0, 6.3, -1.95, len - 1, 9.6, 0.2, C.portico, 0, m);
  for (let k = 0; k < 12; k++) kit.put(kit.box, -12.1 + k * 2.2, 6.6, -1.8, 0.9, 3.2, 0.1, C.dark, 0, m);
  for (let k = 0; k < 24; k++) {
    const x = -12.65 + k * 1.1;
    kit.put(kit.cyl8, x, 6.3, -0.6, 0.4, 9.6, 0.4, C.stoneLight, 0, m);
    kit.put(kit.box, x, 11.25, -0.6, 0.95, 0.4, 0.95, C.stoneLight, 0, m);
  }
  kit.put(kit.box, 0, 12.1, -1.2, len + 0.6, 1.3, 2.4, C.stoneLight, 0, m);
  kit.put(kit.box, 0, 13.9, -6.6, len + 0.4, 2.6, 13.2, C.palais, 0, m);
  kit.put(kit.box, 0, 15.3, -6.6, len + 0.8, 0.35, 13.6, C.stoneShade, 0, m);
  // façade arrière (vue depuis la descente de Fourvière) : 2 rangs de fenêtres hautes ; pignons
  for (let k = 0; k < 9; k++) {
    for (const y of [4.6, 9.8]) kit.put(kit.box, -11.2 + k * 2.8, y, -12.95, 1.2, 2.6, 0.12, C.dark, 0, m);
  }
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      for (const y of [4.6, 9.8]) kit.put(kit.box, sx * (len / 2 + 0.05), y, -4.5 - k * 3, 0.12, 2.6, 1.2, C.dark, 0, m);
    }
  }
}

/** Tour Rose (rue du Bœuf) : tour d'escalier ronde, crépi rose, fenêtres en spirale, toit conique. */
function tourRose(kit: Kit): void {
  const m = placeMatrix(TOUR_ROSE.x, CITY_Y, TOUR_ROSE.z, 0.4);
  kit.put(kit.cyl8, 0, 11, 0, 2.7, 22, 2.7, C.tourRose, 0, m);
  kit.put(kit.cyl8, 0, 22.2, 0, 3.0, 0.45, 3.0, C.stoneLight, 0, m);
  kit.put(kit.cone8, 0, 23.7, 0, 3.2, 2.6, 3.2, C.tile, 0, m);
  for (let k = 0; k < 6; k++) {
    const a = k * 1.15;
    kit.put(kit.box, Math.sin(a) * 2.68, 4 + k * 3, Math.cos(a) * 2.68, 0.8, 1.3, 0.2, C.dark, a, m);
  }
}

export function buildVieuxLyon(kit: Kit): void {
  cathedral(kit);
  palais(kit);
  tourRose(kit);
}
