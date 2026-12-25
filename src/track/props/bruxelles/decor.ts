/**
 * Bruxelles — décor complet du « Rallye de la Grand-Place », quartier par quartier : monuments, rangées mitoyennes
 * (`ville.ts`), Galeries Saint-Hubert, jardins et tram du Mont des Arts, quartier européen, Cinquantenaire, parc de
 * l'Atomium, petit centre, passants.
 *
 * Rendu : façades (atlas), mobilier fusionné avec les murs, sols fusionnés avec la chaussée, arbres instanciés, une foule
 * par quartier, un tram mobile, un horizon. La fusion finale est faite par `finishMeshes` (cities/bruxelles.ts).
 */
import * as THREE from 'three';
import { mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { addPigeons } from '../common/crowd';
import { dropUndersides } from '../common/groundDetail';
import { cullBeyond, splitIntoSectors } from '../common/sectors';
import { treeRound } from '../common/trees';
import { PropKit } from '../londres/kit';
import { bench, flowerBed, stall } from '../londres/street';
import { makeInstanced } from '../rome/instanced';
import { stageFleurs, type FleursStage } from './fleurs';
import { BXP, placeY } from './kit';
import { BXL } from './layout';
import { atomium, carillon, cinquantenaire, kingHouse, mannekenPis, palaisJustice, placeRoyaleChurch, townHall } from './monuments';
import { friterie, gaufres, kiosk, lamp, mast, praline, shelter, tram, tub } from './street';
import { BxlVille, CENTRE, EUROPE, GUILDES, ILOT, LAND_DROP, NOUVEAU, ROYAL, SOL, rect } from './ville';
import type { Steps } from '../../../core/steps';

export interface BruxellesDecorInput {
  track: BuiltTrack;
  groundY: number;
  upperY: number;
  /** Couloir du raccourci (axe x, de z0 = entrée à z1 = sortie). */
  corridor: { x: number; z0: number; z1: number; half: number };
  /** Abscisses de la montée du Mont des Arts. */
  mont: [number, number];
  /** Variante « Tapis de fleurs ». */
  fleurs?: boolean;
}

export interface BruxellesDecor {
  /** Centres des sphères de l'Atomium (monde) et rayon. */
  atomium: { centers: THREE.Vector3[]; radius: number; top: number };
  /** Galerie couverte : étendue z de la verrière. */
  gallery: { z0: number; z1: number; roofY: number };
  ville: BxlVille;
  /** Places du spectacle, variante « Tapis de fleurs » seulement. */
  fleurs?: FleursStage;
  stats: { houses: number; blocks: number; trees: number; lamps: number; flags: number; people: number };
}

/** Hauteur des murs des Galeries. */
const ROOF_Y = 13;
const G = -LAND_DROP;
const PI = Math.PI;

export function* buildBruxellesDecor(input: BruxellesDecorInput): Steps<BruxellesDecor> {
  const { track, upperY } = input;
  const { spline } = track;
  const L = track.length;
  const W = track.wallHalfWidth;
  const rand = mulberry32(1958);
  const k = new PropKit();
  yield;
  const party = input.fleurs === true;
  const ville = new BxlVille(track, k, rand, party);
  yield;
  const { skin } = ville;
  const v = new THREE.Vector3();
  const sAt = (x: number, z: number): number => spline.project(v.set(x, 0, z)).t * L;
  const st = BXL.streetZ;
  let lamps = 0;
  let flags = 0;

  // =====================================================================================
  // Monuments (terrains réservés avant les rangées)
  // =====================================================================================
  const sq = BXL.square;
  townHall(k, placeY(sq.x0 - 13, G, -8, PI / 2), 70);
  ville.flanks(placeY(sq.x0 - 13, G, -8, PI / 2), 70, -9, 9, 17, 'pignonEnduit', 11, true);
  ville.reserve(rect(sq.x0 - 22.5, -43.5, sq.x0 - 3, 27.5));
  kingHouse(k, placeY(sq.x1 + 11, G, -12, -PI / 2), 32);
  ville.flanks(placeY(sq.x1 + 11, G, -12, -PI / 2), 32, -7, 7, 15, 'pignonEnduit', 11, true);
  ville.reserve(rect(sq.x1 + 3, -28.3, sq.x1 + 18.5, 4.3));

  const [cx, cz] = BXL.carillon;
  const carY = ville.landY(cx, cz + 4);
  carillon(k, placeY(cx, carY, cz - 5, 0), 2);
  ville.flanks(placeY(cx, carY, cz - 5, 0), 34, -6, 6, 14, 'pignonEnduit', 11, true);
  ville.reserve(rect(cx - 17.5, cz - 12, cx + 17.5, cz + 5));
  const [px, pz] = BXL.placeRoyale;
  placeRoyaleChurch(k, placeY(px, upperY - 0.2, pz, 0), 2);
  ville.flanks(placeY(px, upperY - 0.2, pz, 0), 22, -19, 4, 16, 'maitre1', 7.7, true);
  ville.reserve(rect(px - 12.5, pz - 20, px + 12.5, pz + 14));
  palaisJustice(k, placeY(BXL.justice[0], -1, BXL.justice[1], 0.5));

  const sc = BXL.schuman;
  const islandR = BXL.schumanR - W - 1.2;
  // Berlaymont : quatre ailes vitrées en croix autour d'un noyau
  for (let i = 0; i < 4; i++) {
    const a = 0.98 + (i * PI) / 2 + (i % 2 ? -0.1 : 0.1);
    const len = [22, 19, 22, 18][i];
    ville.tower(sc[0] + Math.sin(a) * (len / 2 + 2), sc[1] + Math.cos(a) * (len / 2 + 2), 10, len, 36, a, 'lames');
  }
  k.cyl(sc[0], upperY - 1, sc[1], 7.5, 39, 0xc9d3d9);
  k.box(sc[0], upperY + 38, sc[1], 7, 3, 7, 0xa9b4bb);
  ville.reserveDisk(sc[0], sc[1], islandR);
  yield;

  cinquantenaire(k, placeY(BXL.cinqX, 0, BXL.cinqZ, 0), 1);
  for (const s of [-1, 1]) ville.reserve(rect(BXL.cinqX + s * 47 - 31, BXL.cinqZ - 5, BXL.cinqX + s * 47 + 31, BXL.cinqZ + 5));
  const [ax, az] = BXL.atomium;
  const at = atomium(k, placeY(ax, input.groundY, az, 0.4), party);
  ville.reserveDisk(ax, az, 9);

  // =====================================================================================
  // Rangées
  // =====================================================================================
  const gal = gallery(input, k, ville);
  // --- Grand-Place : quatre côtés, façades complètes aussi vers la route
  const zN = sq.z0;
  const zS = sq.z1;
  const guild = { style: GUILDES, relief: true };
  ville.street([sq.x0 - 15, zN], [-(W + 2.6), zN], 13, [0, -1], { ...guild, ends: [null, 'guilde1'] });
  ville.street([W + 4.2, zN], [sq.x1 + 15, zN], 13, [0, -1], { ...guild, ends: ['guilde3', null] });
  ville.street([sq.x0 - 15, zS], [-(W + 2.6), zS], 13, [0, 1], { ...guild, ends: [null, 'guilde4'] });
  ville.street([W + 2.6, zS], [sq.x1 + 15, zS], 13, [0, 1], { ...guild, ends: ['guilde1', null] });
  ville.street([sq.x1 + 3, zN], [sq.x1 + 3, -28.5], 12, [1, 0], guild);
  ville.street([sq.x1 + 3, 4.5], [sq.x1 + 3, zS], 12, [1, 0], guild);
  yield;
  ville.street([sq.x0 - 3, zN], [sq.x0 - 3, -43.6], 12, [-1, 0], guild);
  ville.street([sq.x0 - 3, 27.6], [sq.x0 - 3, zS], 12, [-1, 0], guild);

  // --- Îlot des Galeries : estaminets des deux côtés, face au passage à l'ouest
  ville.row({ s0: sAt(1, -77), s1: sAt(1, -262), side: 1, setback: 5, depth: 13, style: ILOT, terrace: true, ends: ['pubBiere', 'pignonBrique'] });
  ville.row({ s0: sAt(34, -121), s1: sAt(34, -219), side: -1, setback: 5, depth: 10, style: ILOT, terrace: true, ends: ['fresquePigeon', 'pubChoco'] });
  ville.street([-20, -77], [-20, -256], 12, [-1, 0], { style: ILOT, ends: ['pubChoco', 'pubBiere'], terrace: true });

  // --- Virage nord et montée du Mont des Arts : Art nouveau, puis ville haute
  ville.row({ s0: sAt(0, -258), s1: sAt(66, -315), side: -1, setback: 5, depth: 12, style: NOUVEAU, ends: ['pignonEnduit', 'pignonEnduit'] });
  yield;
  ville.row({ s0: sAt(68, -315), s1: sAt(340, -315), side: -1, setback: 6, depth: 14, style: ROYAL, ends: ['pignonEnduit', 'pignonEnduit'] });
  ville.row({ s0: sAt(0, -266), s1: sAt(56, -315), side: 1, setback: 9, depth: 9, style: NOUVEAU, ends: ['pubBiere', 'fresqueGaufre'] });
  ville.street([74, -256], [292, -256], 12, [0, 1], { style: { ...NOUVEAU, facades: [...NOUVEAU.facades, 'royal'] }, ends: ['pignonBrique', 'pubChoco'] });

  // --- Quartier européen
  ville.row({ s0: sAt(284, -315), s1: sAt(337, -315), side: 1, setback: 6, depth: 13, style: ROYAL, ends: ['maitre1', 'maitre2'] });
  ville.row({ s0: sAt(342, -315), s1: sAt(318, -235), side: -1, setback: 8, depth: 18, style: EUROPE });
  ville.row({ s0: sAt(343, -235), s1: sAt(312, -235), side: 1, setback: 6, depth: 12, style: EUROPE, h: [17, 23] });
  ville.row({ s0: sAt(311, -235), s1: sAt(270, -152), side: 1, setback: 5, depth: 11, style: NOUVEAU, ends: ['pignonEnduit', 'fresqueChou'] });
  ville.row({ s0: sAt(306, -235), s1: sAt(270, -152), side: -1, setback: 9, depth: 9, style: NOUVEAU, ends: ['pignonEnduit', 'pubBiere'] });
  for (const [x, z, w, h, cell] of [[452, -338, 26, 58, 'verre'], [462, -276, 24, 46, 'lames'], [442, -212, 24, 52, 'grille']] as const) ville.tower(x, z, w, 22, h, 0.12, cell);

  // --- Cinquantenaire : le parc est fermé par de longues rangées ; puis la ligne droite de l'Atomium
  ville.street([188, -150], [188, 30], 13, [-1, 0], { style: { ...NOUVEAU, facades: [...NOUVEAU.facades, 'royal'] }, relief: false });
  ville.street([352, -150], [352, 30], 13, [1, 0], { style: { ...NOUVEAU, facades: [...NOUVEAU.facades, 'royal'] }, relief: false });
  ville.row({ s0: sAt(270, 31), s1: sAt(270, 82), side: 1, setback: 5, depth: 12, style: CENTRE, terrace: true, ends: ['fresqueGaufre', 'pignonBrique'] });
  ville.row({ s0: sAt(270, 84), s1: sAt(228, 150), side: 1, setback: 9, depth: 9, style: CENTRE, ends: ['pignonBrique', 'pignonEnduit'] });
  ville.row({ s0: sAt(270, 31), s1: sAt(270, 60), side: -1, setback: 5, depth: 12, style: NOUVEAU, ends: ['pubBiere', 'pubChoco'] });

  // --- Petit centre, retour vers la Grand-Place
  const [mx, mz] = BXL.manneken;
  ville.reserve(rect(mx - 6, mz - 8, mx + 6, mz + 4));
  ville.row({ s0: sAt(224, st), s1: sAt(48, 152), side: 1, setback: 5, depth: 12, style: CENTRE, terrace: true, ends: ['pubChoco', 'pignonBrique'] });
  ville.row({ s0: sAt(44, 152), s1: sAt(0, 106), side: 1, setback: 9, depth: 9, style: CENTRE, ends: ['fresquePigeon', 'pignonBrique'] });
  ville.row({ s0: sAt(0, 104), s1: sAt(0, 64), side: 1, setback: 5, depth: 12, style: ILOT, terrace: true, ends: ['pubBiere', 'pignonEnduit'] });
  yield;
  ville.row({ s0: sAt(202, st), s1: sAt(0, 64), side: -1, setback: 5, depth: 13, style: CENTRE, terrace: true, ends: ['fresqueChou', 'fresqueGaufre'] });
  // fond du parc de l'Atomium
  ville.street([206, 320], [404, 320], 13, [0, 1], { style: { ...NOUVEAU }, relief: false });
  ville.street([406, 34], [406, 332], 13, [1, 0], { style: { ...NOUVEAU }, relief: false });

  const blocks = yield* ville.fill();

  // =====================================================================================
  // Grand-Place : tapis de fleurs, étals, mâts
  // =====================================================================================
  let fleurs: FleursStage | undefined;
  if (party) for (const s of [-1, 1]) ville.reserve(rect(s * 12.5, -63, s * 39, 47)); // tout est placé par `fleurs.ts`
  else {
    skin.floor(-36, -24, -20, 4, G + 0.09, 'tapis');
    ville.reserve(rect(-36.5, -20.5, -23.5, 4.5));
    for (const [z, tone] of [[-46, 0xf2c94c], [-40, 0xd2232a], [18, 0x2f8a8a], [24, 0xe8588a], [30, 0xf2c94c]] as const) {
      stall(k, placeY(31, G, z, -PI / 2), tone, rand);
      ville.reserveDisk(31, z, 2.6);
    }
    for (const [z, cell] of [[-30, 'drapeauBE'], [-10, 'drapeauUE'], [10, 'drapeauBE'], [30, 'drapeauUE']] as const)
      for (const s of [-1, 1]) {
        mast(k, skin, placeY(s * 17.5, G, z, s > 0 ? 0 : PI), 9, cell);
        ville.reserveDisk(s * 17.5, z, 0.7);
        flags++;
      }
  }

  // =====================================================================================
  // Mont des Arts : terrasses, bassins, haies, tram
  // =====================================================================================
  const garden = BXL.montZ + W + 1;
  const topiaries: Array<readonly [number, number]> = [];
  for (const [i, x] of [98, 140, 182, 224, 262].entries()) {
    const z = -283;
    ville.disc(x, z, 8.6, SOL.gravier, 0.03);
    ville.disc(x, z, 5.6, 0xe8e0cc, 0.1);
    ville.disc(x, z, 5.1, 0x6fb0cc, 0.14);
    k.cyl(x, G, z, 0.9, 1.3, 0xe8e0cc, undefined, 6);
    k.cyl(x, G + 1.2, z, 2, 0.25, 0xf4eedd);
    k.prim('cone4', x, G + 2.7, z, 0.4, 2.6, 0.4, 0xd8eef6);
    for (let q = 0; q < 6; q++) k.prim('box', x + Math.cos(q * 1.047) * 1.1, G + 1.7, z + Math.sin(q * 1.047) * 1.1, 0.1, 1.1, 0.1, 0xd8eef6, -q * 1.047, undefined, 0, 0.7);
    ville.reserveDisk(x, z, 6.2);
    for (const dz of [-1, 1]) flowerBed(k, placeY(x, G, z + dz * 8.4, 0), 9, 1.6, [[0xd8343a, 0xf2c53d], [0xe8588a, 0xf6f0ff], [0xf2c53d, 0x7a4fa8]][i % 3]);
    ville.reserve(rect(x - 4.6, z - 9.4, x + 4.6, z - 7.4));
    ville.reserve(rect(x - 4.6, z + 7.4, x + 4.6, z + 9.4));
    if (i < 4) for (const dz of [-9, -3, 3, 9]) topiaries.push([x + 21, z + dz]);
  }
  ville.path([[76, -283], [276, -283]], 1.5);
  // escaliers du jardin
  for (const x of [119, 203]) {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const z = garden + 0.8 + i * 1.15;
      const y = ville.landY(x, z);
      k.box(x, y - 0.6, z, 5, 0.85, 1.2, i % 2 ? 0xeee6d2 : 0xdfd5bd);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const z = garden + 2 + i * 4.4;
      k.box(x + s * 3.1, ville.landY(x, z) - 0.8, z, 0.9, 1.9, 3.9, BXP.hedge);
    }
    ville.reserve(rect(x - 3.8, garden, x + 3.8, garden + 17));
  }
  for (let x = 80; x < 270; x += 6.2) {
    if (Math.abs(x - 119) < 6 || Math.abs(x - 203) < 6) continue;
    for (const lat of [6.5, 12]) {
      const z = BXL.montZ + W + lat;
      k.box(x, ville.landY(x, z) - 0.5, z, 5, 1.4, 1, lat > 7 ? BXP.hedge : 0x5f9440, 0);
    }
  }
  // tram : rails, caténaire, arrêt, une rame garée place Royale et une en marche
  const railZ = -263;
  for (const dz of [-0.72, 0.72]) k.box(177, G + 0.02, railZ + dz, 204, 0.05, 0.12, 0x8f979c);
  k.box(177, 6.2, railZ, 204, 0.05, 0.05, 0x2b3034);
  for (let x = 80; x < 280; x += 24) {
    k.cyl(x, G, railZ - 3.6, 0.1, 6.6, 0x2f5a47, undefined, 6);
    k.box(x, 6.3, railZ - 1.8, 0.08, 0.08, 3.7, 0x2f5a47);
    ville.reserveDisk(x, railZ - 3.6, 0.6);
  }
  for (const x of [130, 214]) {
    shelter(k, skin, placeY(x, G, railZ + 3.4, PI));
    ville.reserve(rect(x - 2.4, railZ + 2.4, x + 2.4, railZ + 4.4));
  }
  ville.reserve(rect(74, railZ - 1.5, 279, railZ + 1.5));
  const tramKit = new PropKit();
  tram(tramKit);
  const tramMesh = new THREE.Mesh(tramKit.build(), track.materials.structure);
  tramMesh.name = 'bxlTram';
  tramMesh.rotation.y = PI / 2;
  tramMesh.position.set(100, G, railZ);
  tramMesh.castShadow = true;
  track.decor.add(cullBeyond(tramMesh, 177, railZ, 230));
  track.addUpdater((_dt, time) => {
    // aller-retour de 130 m, départs et arrêts adoucis
    const u = (time * 0.021) % 2;
    const f = u < 1 ? u : 2 - u;
    const e = Math.min(1, Math.max(0, (f - 0.08) / 0.84));
    tramMesh.position.x = 100 + 152 * e * e * (3 - 2 * e);
  });
  // rame à l'arrêt, au pied de l'église
  {
    const s = sAt(268, BXL.montZ);
    const m = ville.frame(s, W + 5.2, PI / 2);
    tram(k, m);
    v.setFromMatrixPosition(m);
    ville.reserve(rect(v.x - 11.5, v.z - 1.6, v.x + 11.5, v.z + 1.6));
  }

  // =====================================================================================
  // Quartier européen : parvis, mâts
  // =====================================================================================
  ville.disc(sc[0], sc[1], islandR, SOL.bleue, 0.05, 28);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * PI * 2 + 0.1;
    const x = sc[0] + Math.cos(a) * (islandR - 1.2);
    const z = sc[1] + Math.sin(a) * (islandR - 1.2);
    mast(k, skin, placeY(x, upperY, z, -a - PI / 2), 8, i % 7 === 3 ? 'drapeauBE' : 'drapeauUE');
    flags++;
  }
  const masts = (s0: number, s1: number, step: number, lat: number, cells: ReadonlyArray<string>): void => {
    for (let s = s0, i = 0; s < s1; s += step, i++) {
      const [x, z] = ville.at(s, lat);
      if (!ville.clear(x, z, 1)) continue;
      mast(k, skin, ville.frame(s, lat, PI / 2), 8, cells[i % cells.length]);
      ville.reserveDisk(x, z, 0.6);
      flags++;
    }
  };
  masts(sAt(345, -315), sAt(322, -235), 11, -(W + 3), ['drapeauUE', 'drapeauUE', 'drapeauBE']);
  masts(sAt(BXL.cinqX, -20), sAt(BXL.cinqX, 24), 12, -(W + 2.6), ['drapeauBE', 'drapeauUE']);
  masts(sAt(BXL.cinqX, -20), sAt(BXL.cinqX, 24), 12, W + 2.6, ['drapeauUE', 'drapeauBE']);

  // =====================================================================================
  // Parcs : Cinquantenaire et Heysel
  // =====================================================================================
  for (const s of [-1, 1]) {
    const x = BXL.cinqX + s * 49;
    ville.path([[x, -146], [x, -47]], 2.2);
    ville.path([[x, -33], [x, 28]], 2.2);
    ville.path([[BXL.cinqX + s * 20, -100], [BXL.cinqX + s * 80, -100]], 1.8);
    for (const z of [-100, 0]) {
      ville.disc(x, z, 9, SOL.gravier, 0.05);
      ville.disc(x, z, 4.6, 0xe8e0cc, 0.12);
      ville.disc(x, z, 4.1, 0x6fb0cc, 0.16);
      k.cyl(x, G, z, 0.8, 1.6, 0xe8e0cc, undefined, 6);
      k.prim('cone4', x, G + 3, z, 0.4, 2.8, 0.4, 0xd8eef6);
      ville.reserveDisk(x, z, 5);
      for (const q of [0, 1, 2, 3]) {
        const a = PI / 4 + (q * PI) / 2;
        flowerBed(k, placeY(x + Math.cos(a) * 11, G, z + Math.sin(a) * 11, -a + PI / 2), 4.5, 1.4, [0xd8343a, 0xf2c53d]);
        ville.reserveDisk(x + Math.cos(a) * 11, z + Math.sin(a) * 11, 2.2);
      }
    }
    for (let z = -140; z < 26; z += 13) if (Math.abs(z - BXL.cinqZ) > 10) topiaries.push([x + 4, z], [x - 4, z]);
  }
  ville.disc(ax, az, 15, SOL.gravier, 0.05, 24);
  ville.path([[ax - 12, az - 12], [ax - 46, az - 46], [ax - 72, az - 52]], 2.6);
  ville.path([[ax + 8, az - 14], [ax + 26, az - 90], [ax + 24, az - 160]], 2.4);
  ville.path([[ax + 14, az + 6], [ax + 60, az + 40], [ax + 98, az + 44]], 2.2);
  ville.path([[ax - 14, az + 6], [ax - 60, az + 34], [ax - 92, az + 38]], 2.2);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2 + 0.2;
    const [x, z] = [ax + Math.cos(a) * 18.5, az + Math.sin(a) * 18.5];
    flowerBed(k, placeY(x, G, z, -a + PI / 2), 6, 1.5, i % 2 ? [0xd8343a, 0xf2c53d, 0x2b2b30] : [0x3f62c0, 0xf2c53d]);
    ville.reserveDisk(x, z, 2.8);
  }
  for (const [x, z] of topiaries) {
    if (!ville.clear(x, z, 2)) continue;
    const y = ville.landY(x, z);
    k.prim('cone8', x, y + 1.6, z, 0.95, 3.2, 0.95, 0x4f8238);
    ville.reserveDisk(x, z, 0.9);
  }

  // =====================================================================================
  // Rue : baraques, gaufres, fontaine, réverbères, bacs, bancs
  // =====================================================================================
  if (!party) mannekenPis(k, placeY(mx, G, mz - 3, 0));
  const stand = (s: number, lat: number, r: number, build: (m: THREE.Matrix4) => void): void => {
    const [x, z] = ville.at(s, lat);
    build(ville.frame(s, lat));
    ville.reserveDisk(x, z, r);
  };
  const fr = (m: THREE.Matrix4): void => friterie(k, skin, m, rand);
  const ga = (m: THREE.Matrix4): void => gaufres(k, skin, m);
  const ki = (m: THREE.Matrix4): void => kiosk(k, m);
  stand(sAt(238, 149), -(W + 7), 4.4, fr);
  stand(sAt(268, 96), -(W + 7), 3, ga);
  if (!party) {
    stand(sAt(-1, 20), W + 12, 4.4, fr);
    stand(sAt(0, -22), -(W + 6), 2.6, ga);
  }
  stand(sAt(BXL.cinqX, -78), W + 7, 4.4, fr);
  stand(sAt(BXL.cinqX, -122), -(W + 7), 2.6, ga);
  stand(sAt(BXL.cinqX, 14), -(W + 8), 2.6, ki);
  stand(sAt(84, BXL.montZ), W + 5, 2.6, ki);
  stand(sAt(330, -235), W + 3, 2, ki);
  // friterie et gaufres en contrebas, face à l'esplanade de l'Atomium
  friterie(k, skin, ville.put(ax - 34, az - 22, 2.4), rand);
  ville.reserveDisk(ax - 34, az - 22, 4.4);
  gaufres(k, skin, ville.put(ax + 26, az - 30, -2.6));
  ville.reserveDisk(ax + 26, az - 30, 2.8);
  // praline géante sur le toit de deux chocolatiers
  for (const h of ville.maisons.filter((q) => q.cell === 'enduitChoco' && ville.dist(q.x, q.z) < 27).filter((_, i) => i % 3 === 0)) praline(k, placeY(h.x, h.y + h.h + 2.4, h.z, h.rotY), 1.1);

  const lampLine = (s0: number, s1: number, step: number, lat: number, sides: ReadonlyArray<1 | -1> = [-1, 1]): void => {
    for (let s = s0; s < s1; s += step)
      for (const g of sides) {
        const [x, z] = ville.at(s, g * lat);
        if (!ville.clear(x, z, 0.8)) continue;
        lamp(k, ville.frame(s, g * lat));
        ville.reserveDisk(x, z, 0.5);
        lamps++;
      }
  };
  lampLine(sAt(0, 100), L, 16, W + 1.7);
  lampLine(2, sAt(1, -78), 16, W + 1.7);
  lampLine(sAt(20, -114), sAt(0, -262), 19, W + 1.7, [1]);
  lampLine(input.mont[0], sAt(340, -315), 20, W + 1.7);
  lampLine(sAt(300, -235), sAt(BXL.cinqX, 60), 22, W + 1.7);
  lampLine(sAt(215, st), sAt(48, 152), 16, W + 1.7);
  const furnish = (s0: number, s1: number, step: number, lat: number): void => {
    for (let s = s0, i = 0; s < s1; s += step, i++)
      for (const g of [-1, 1]) {
        const [x, z] = ville.at(s, g * lat);
        if (!ville.clear(x, z, 1.4)) continue;
        const m = ville.frame(s, g * lat);
        if (i % 2) bench(k, m);
        else tub(k, m, 0, 0, [0xd8343a, 0xf2c53d, 0xe8588a, 0xf4f0ff][(i + (g > 0 ? 1 : 0)) % 4]);
        ville.reserveDisk(x, z, 0.9);
      }
  };
  furnish(sAt(0, 96), sAt(0, 54), 6, W + 2.2);
  furnish(sAt(34, -121), sAt(12, -232), 9, W + 2);
  furnish(input.mont[0] + 6, sAt(335, -315), 10, W + 2);
  furnish(sAt(BXL.cinqX, -145), sAt(BXL.cinqX, 58), 11, W + 2.4);
  furnish(sAt(208, st), sAt(52, 152), 7, W + 2.2);
  for (const [x, z] of [[186, st], [156, st], [126, 147], [70, 151]]) ville.bunting(sAt(x, z));
  for (const [x, z] of [[62, -143], [62, -198], [0, 76]]) ville.bunting(sAt(x, z));
  if (!party) for (const [x, z] of [[-20, -30], [24, -4], [-19, 36], [22, 38]]) addPigeons(k.batch, rand, x, G, z, 8, 2.4);
  addPigeons(k.batch, rand, ax - 20, G, az - 26, 9, 3);

  // =====================================================================================
  // Arbres
  // =====================================================================================
  for (const s of [-1, 1]) {
    ville.grove(BXL.cinqX + s * 48 - 29, -146, BXL.cinqX + s * 48 + 29, -50, 26, (x) => Math.abs(x - BXL.cinqX - s * 49) < 7);
    ville.grove(BXL.cinqX + s * 48 - 29, -30, BXL.cinqX + s * 48 + 29, 28, 13, (x) => Math.abs(x - BXL.cinqX - s * 49) < 7);
  }
  for (let x = 76; x < 280; x += 12) ville.tree(x, -271, 0.8);
  for (let s = input.mont[0] + 8; s < sAt(196, -315); s += 17) ville.tree(...ville.at(s, -(W + 3.4)), 0.7, 2.6);
  // Heysel : lisières denses, l'axe route → Atomium reste dégagé
  const seen = (x: number, z: number): boolean => Math.hypot(x - ax, z - az) < 40 || (z < 200 && x < 330);
  ville.grove(330, 70, 402, 316, 46, seen);
  ville.grove(210, 262, 400, 316, 34, seen);
  ville.grove(208, 206, 262, 316, 14, seen);
  const trees = ville.trees.length;

  // =====================================================================================
  // Passants
  // =====================================================================================
  for (const s of [-1, 1] as const) {
    ville.fans('place', L - 44, L, s, 14);
    ville.fans('place', 0, 50, s, 14);
    ville.fans('centre', sAt(206, st), sAt(52, 152), s, 24);
    ville.fans('parc', sAt(BXL.cinqX, 40), sAt(BXL.cinqX, 92), s, 14);
    ville.fans('parc', sAt(BXL.cinqX, -140), sAt(BXL.cinqX, -10), s, 13);
    ville.fans('mont', input.mont[0], sAt(330, -315), s, 20);
  }
  ville.fans('ilot', sAt(14, -109), sAt(14, -231), 1, 20);
  ville.fans('europe', sAt(345, -315), sAt(310, -235), -1, 18);
  ville.fans('parc', sAt(262, 134), sAt(214, 150), -1, 16, 2);
  ville.walkers('place', [[-20, 40], [-20, -56]], 12, 3.4);
  ville.walkers('place', [[22, -56], [22, 44]], 12, 5);
  ville.walkers('place', [[-40, -24], [-40, 20]], 8, 1.4);
  ville.queue('place', 25 - 3, 23, -0.3, 1, 5);
  ville.walkers('ilot', ville.kerb(sAt(1, -84), sAt(1, -258), W + 3.4), 16, 0.7);
  ville.walkers('ilot', ville.kerb(sAt(40, -125), sAt(40, -215), -(W + 3.4)), 9, 0.7);
  ville.walkers('ilot', [[-16.4, -96], [-16.4, -246]], 18, 2.2);
  ville.walkers('mont', [[78, -283], [274, -283]], 14, 6);
  ville.walkers('mont', [[82, -259], [276, -259]], 16, 1.2);
  ville.walkers('mont', ville.kerb(input.mont[0], sAt(336, -315), -(W + 4.4)), 16, 0.9);
  ville.walkers('europe', ville.kerb(sAt(345, -315), sAt(316, -235), -(W + 5.4)), 14, 1.4);
  ville.walkers('europe', ville.kerb(sAt(300, -233), sAt(270, -156), W + 3), 9, 0.8);
  for (const s of [-1, 1]) {
    ville.walkers('parc', [[BXL.cinqX + s * 49, -140], [BXL.cinqX + s * 49, -52]], 9, 1.6);
    ville.walkers('parc', [[BXL.cinqX + s * 49, -28], [BXL.cinqX + s * 49, 24]], 6, 1.6);
  }
  ville.walkers('parc', [[ax - 12, az - 15], [ax - 44, az - 44]], 12, 3);
  ville.walkers('parc', [[ax + 8, az - 18], [ax + 24, az - 84], [ax + 24, az - 140]], 12, 2);
  ville.walkers('parc', [[ax - 22, az - 4], [ax - 58, az + 32]], 6, 2);
  ville.queue('parc', ax - 31, az - 25, 0.7, -0.75, 6);
  ville.walkers('centre', ville.kerb(sAt(208, st), sAt(48, 152), W + 3.3), 13, 0.6);
  ville.walkers('centre', ville.kerb(sAt(200, st), sAt(0, 70), -(W + 3.3)), 18, 0.6);
  ville.queue('centre', mx - 3, mz + 4, 1, 0.1, 7);
  {
    const [qx, qz] = ville.at(sAt(238, 149), -(W + 4));
    ville.queue('centre', qx, qz, -0.95, -0.3, 6);
  }
  yield;

  if (party) fleurs = stageFleurs(k, ville, W, at);
  yield;

  // =====================================================================================
  // Assemblage
  // =====================================================================================
  yield* ville.buildGround();
  const town = ville.blocks.build('bxlTown');
  skin.mergeInto(town);
  town.userData.bankAware = true;
  town.castShadow = true;
  town.receiveShadow = true;
  track.decor.add(town);
  splitIntoSectors(town, 400);

  const propsGeo = k.build();
  yield;
  dropUndersides(propsGeo, (x, z) => ville.landY(x, z), 0.4);
  yield;
  const statics = new THREE.Mesh(propsGeo, track.materials.structure);
  statics.name = 'bxlProps';
  track.decor.add(statics);

  const tint = new THREE.Color();
  track.decor.add(
    makeInstanced(
      'bxlTrees',
      treeRound({ trunk: 0x6a4f38, light: 0x7bb04e, mid: 0x639a42, dark: 0x4c8038 }),
      track.materials.structure,
      ville.trees.map((t) => ({ x: t.x, y: t.y, z: t.z, rotY: rand() * PI * 2, sx: t.s, sy: t.s * (0.9 + rand() * 0.25), sz: t.s, color: tint.setScalar(0.88 + rand() * 0.12).getHex() })),
      true,
    ),
  );

  let people = 0;
  for (const [zone, x, z] of [['place', 0, -8], ['ilot', 30, -170], ['mont', 190, -290], ['europe', 370, -270], ['parc', 275, 40], ['centre', 110, 145]] as const) {
    const crowd = ville.crowds[zone];
    people += crowd.count;
    const c = crowd.build(`passants:${zone}`);
    track.decor.add(cullBeyond(c.mesh, x, z, zone === 'parc' ? 260 : 210));
    track.addUpdater((_dt, time) => c.update(time));
  }
  yield;
  const sky = ville.skyline();
  yield;
  if (sky) track.decor.add(sky);

  return {
    atomium: { centers: at.centers, radius: at.radius, top: at.top },
    gallery: gal,
    ville,
    fleurs,
    stats: { houses: ville.maisons.length, blocks, trees, lamps, flags, people },
  };
}

/**
 * Galeries royales Saint-Hubert : le passage couvert du raccourci. Murs de boutiques peints (intérieur et rue), verrière
 * cintrée, damier de marbre, et deux entrées légères : colonnes fines, tympan vitré, fronton. Le gabarit reste celui
 * d'avant (7,8 m de large, plus de 9 m sous le tympan).
 */
function gallery(input: BruxellesDecorInput, k: PropKit, ville: BxlVille): { z0: number; z1: number; roofY: number } {
  const { track, corridor: cor } = input;
  const { spline } = track;
  const { skin } = ville;
  const W = track.wallHalfWidth;
  const gx = cor.x;
  const inner = cor.half + 0.4;
  const outer = inner + 8;
  // étendue couverte : là où le couloir est bien dégagé des murs de la route
  let z0 = cor.z0;
  let z1 = cor.z1;
  const free = (z: number): boolean => Math.abs(spline.lateralOf(gx, z)) > W + cor.half + 12;
  for (let z = cor.z0; z > cor.z1; z -= 0.5) if (free(z)) { z0 = z; break; }
  for (let z = cor.z1; z < cor.z0; z += 0.5) if (free(z)) { z1 = z; break; }
  ville.reserve(rect(gx - outer - 1, z1 - 2, gx + outer + 1, z0 + 2));
  ville.reserve(rect(gx - inner - 2, cor.z1 - 4, gx + inner + 2, cor.z0 + 4));
  const len = z0 - z1;
  const mid = (z0 + z1) / 2;
  const UP: readonly [number, number, number] = [0, 1, 0];
  const n = Math.round(len / 8);
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const [a, b] = [z1 + (len * i) / n, z1 + (len * (i + 1)) / n];
      const wall = (x: number, face: number, cell: string): void => {
        const [p, q] = face > 0 ? [b, a] : [a, b]; // vu de +x : la gauche est vers +z
        skin.quad([x, G, p], [x, G, q], [x, ROOF_Y, q], [x, ROOF_Y, p], cell);
      };
      wall(gx + s * inner, -s, 'galerieInt');
      wall(gx + s * outer, s, 'galerieExt');
    }
    // toit des ailes et corniches
    skin.flat([[gx + s * inner, ROOF_Y, z1], [gx + s * outer, ROOF_Y, z1], [gx + s * outer, ROOF_Y, z0], [gx + s * inner, ROOF_Y, z0]], 0x76808a, UP);
    k.box(gx + s * (outer + 0.05), ROOF_Y - 0.5, mid, 0.7, 0.7, len, 0xfff3d8);
    k.box(gx + s * (inner - 0.1), ROOF_Y - 0.4, mid, 0.5, 0.5, len, 0xfff3d8);
    for (let i = 0; i < 3; i++) k.box(gx + s * (inner + 4), ROOF_Y, z1 + (len * (i + 0.5)) / 3, 1.1, 2.2, 0.7, 0xa85c42);
  }
  // verrière : arcs de fer et vitrage bleuté
  const N = 6;
  const arc = (i: number): [number, number] => [gx + Math.cos(PI - (i / N) * PI) * inner, ROOF_Y + Math.sin((i / N) * PI) * 3.4];
  for (let i = 0; i < N; i++) {
    const [xa, ya] = arc(i);
    const [xb, yb] = arc(i + 1);
    const nr = new THREE.Vector3(-(yb - ya), xb - xa, 0).normalize();
    const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
    k.quad(P(xa, ya, z1), P(xb, yb, z1), P(xb, yb, z0), P(xa, ya, z0), i % 2 ? 0xc3dde8 : 0xb3d2df, nr);
    k.quad(P(xa, ya - 0.02, z1), P(xb, yb - 0.02, z1), P(xb, yb - 0.02, z0), P(xa, ya - 0.02, z0), i % 2 ? 0xd6ebf3 : 0xc6e0ea, nr.clone().negate());
    for (let q = 0; q <= n * 2; q++) k.beam(P(xa, ya, z1 + (len * q) / (n * 2)), P(xb, yb, z1 + (len * q) / (n * 2)), 0.16, 0x33413c);
  }
  k.box(gx, ROOF_Y + 3.4, mid, 0.4, 0.25, len, 0x33413c);
  // lanternes suspendues et drapeaux
  for (let i = 0; i < n; i++) {
    const z = z1 + (len * (i + 0.5)) / n;
    k.box(gx, 10.6, z, 0.05, 5.6, 0.05, 0x2b3034);
    k.prim('cone4', gx, 10.3, z, 0.5, 0.9, 0.5, BXP.windowWarm, PI / 4, undefined, PI);
    k.prim('cone4', gx, 11, z, 0.6, 0.5, 0.6, 0x2b3034, PI / 4);
  }
  // sol dallé du passage, de la route à la route : damier de marbre
  k.box(gx, G - 0.5, (cor.z0 + cor.z1) / 2, 2 * inner + 0.4, -0.03 - G + 0.5, cor.z0 - cor.z1, 0xe4dac6);
  const grey = new THREE.Color(0xa39d90);
  const up = new THREE.Vector3(0, 1, 0);
  for (let z = cor.z1, r = 0; z < cor.z0 - 1e-6; z += 2.4, r++)
    for (let i = 0; i < 3; i++) {
      if ((r + i) % 2 === 0) continue;
      const xa = gx - inner + (i * 2 * inner) / 3;
      const xb = xa + (2 * inner) / 3;
      const zb = Math.min(cor.z0, z + 2.4);
      k.batch.quad(new THREE.Vector3(xa, -0.018, z), new THREE.Vector3(xb, -0.018, z), new THREE.Vector3(xb, -0.018, zb), new THREE.Vector3(xa, -0.018, zb), grey, up);
    }
  // entrées
  for (const [z, s] of [[z0, 1], [z1, -1]] as const) {
    const m = placeY(gx, G, z, s > 0 ? 0 : PI);
    const top = ROOF_Y - G;
    for (const g of [-1, 1]) {
      const [xa, xb] = g > 0 ? [inner, outer] : [-outer, -inner];
      skin.panel(m, xa, xb, 0, top, 0.02, 'galerieExt');
      for (const x of [inner + 0.55, outer - 0.55]) {
        k.cyl(g * x, 0, 0.55, 0.36, 9, 0xfff6df, m, 6);
        k.box(g * x, 0, 0.55, 1, 0.7, 1, 0xd9ccae, 0, m);
        k.box(g * x, 8.9, 0.55, 0.95, 0.4, 0.95, BXP.gold, 0, m);
      }
      k.box(g * (inner + 4), 9.3, 0.5, 8.2, 0.6, 1.1, 0xfff6df, 0, m);
      tub(k, m, g * (inner + 4), 1.4, 0xd8343a);
    }
    // tympan vitré, visible aussi de l'intérieur
    skin.panel(m, -inner, inner, 9.2, top, 0.02, 'verriere');
    skin.panel(new THREE.Matrix4().makeRotationY(PI).premultiply(m), -inner, inner, 9.2, top, -0.01, 'verriere');
    k.box(0, 9, 0.3, 2 * inner, 0.32, 0.7, BXP.gold, 0, m);
    k.box(0, top, 0.1, 2 * outer + 0.6, 0.7, 1.2, 0xfff6df, 0, m);
    k.gable(m, 0, top + 0.7, 0.1, 2 * inner + 5, 3.6, 0.9, 0xf3e7ca);
    k.prim('cyl8', 0, top + 2, 0.6, 0.95, 0.1, 0.95, 0xffffff, 0, m, PI / 2);
    k.box(0, top + 1.95, 0.68, 0.12, 0.75, 0.05, 0x2b3034, 0, m);
    k.box(0.22, top + 1.95, 0.68, 0.5, 0.1, 0.05, 0x2b3034, 0, m);
  }
  return { z0, z1, roofY: ROOF_Y };
}
