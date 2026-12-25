/**
 * Berlin — décor complet du « Spree Express », quartier par quartier : Porte et tilleuls d'Unter den Linden, quartier du
 * gouvernement, Tiergarten, Potsdamer Platz et son tramway jaune, passage du Checkpoint et son marché aux puces, East Side
 * Gallery et Kiez, entrepôts et péniches de la Spree, Alexanderplatz.
 *
 * Rendu : façades (atlas), mobilier fusionné avec les murs, sols fusionnés avec la chaussée, marquages au sol, arbres
 * instanciés, une foule par quartier, tramway et U-Bahn mobiles, coupole de verre, restaurant tournant, un horizon. La
 * fusion finale est faite par `finishMeshes` (cities/berlin.ts).
 */
import * as THREE from 'three';
import { hardFootprint } from '../../hardShortcut';
import { GeometryBatch, mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { addPigeons } from '../common/crowd';
import { dropUndersides } from '../common/groundDetail';
import { cullBeyond, splitIntoSectors } from '../common/sectors';
import { compactMesh } from '../common/compact';
import { treeRound } from '../common/trees';
import { DirectBatch } from '../londres/kit';
import { bench, flowerBed, ledge, stall } from '../londres/street';
import { makeInstanced } from '../rome/instanced';
import { BER, PropKit as MonumentKit, berlinMaterial, placeY } from './kit';
import { BERLIN, SPREE } from './layout';
import { TV, berlinerDom, brandenburgGate, checkpointHut, fernsehturm, fernsehturmResto, forumRoof, reichstag, trafficTower, victoryColumn, weltzeituhr } from './monuments';
import { DECK_TOP, deckUnder, eastSideGallery, oberbaumViaduct } from './ouvrages';
import { FastKit, StreetKit, ampel, barge, beerTable, bike, cart, deckchair, gasLamp, litfass, mast, oldTram, paintedBear, shelter, tram, tub, wurstStand } from './street';
import { GLAS, KIEZ, LINDEN, PLATTE, SPEICHER, berlinNightAtlas, type TownStyle } from './town';
import { Nuit89, type Nuit89Info } from './nuit89';
import { glowOwn } from './nuit89Lights';
import { NIGHT_CELLS } from './nuit89Wall';
import { BerlinVille, LAND_DROP, SOL, rect, type CrowdZone } from './ville';
import type { Steps } from '../../../core/steps';

/** Abscisses (travers de route) des piles de la Porte et profondeur des piles (m). */
export const GATE_PIERS = [-17.5, -11.5, -6, 6, 11.5, 17.5] as const;
export const GATE_DEPTH = 8;
/** Kiez face à l'East Side Gallery : nu des façades et cour ouverte (Biergarten). */
export const KIEZ_FRONT = { z: 223.5, x0: 24, x1: 238, gap: [116, 132] } as const;

export interface BerlinDecorInput {
  track: BuiltTrack;
  groundY: number;
  waterY: number;
  /** Abscisses (s) utiles. */
  s: { bridge: [number, number]; oberbaum: [number, number]; potsdam: [number, number]; alex: [number, number] };
  /** Couloir du raccourci (corde z = cordZ). */
  corridor: { x0: number; x1: number; z: number; half: number };
  puddles: Array<{ x: number; z: number; r: number }>;
  /** Bande des rails de tram (latéral signé du centre de la voie). */
  railLateral: number;
  /** Nuit du 9 novembre 1989 : même ville sans ce qui a été construit depuis, le Mur et la fête en plus. */
  nuit89: boolean;
}

export interface BerlinDecor {
  train: THREE.Mesh;
  tram: THREE.Mesh;
  /** Coque translucide de la coupole du Reichstag (hors scène en 1989). */
  dome: THREE.Mesh;
  resto: THREE.Mesh;
  /** Position de repos de la rame (z du centre) et course. */
  trainPath: { x: number; y: number; zMin: number; zMax: number };
  ville: BerlinVille;
  /** Variante « Nuit du 9 novembre 1989 ». */
  night: Nuit89Info | null;
  stats: { houses: number; blocks: number; trees: number; lamps: number; bears: number; people: number };
}

const G = -LAND_DROP;
const PI = Math.PI;
const UP = new THREE.Vector3(0, 1, 0);

/** Raccourci fou « La mare aux canards » : par le parc, sous le rond-point de la colonne (DESIGN §7.0.2). */
export const BERLIN_HARD = {
  name: 'La mare aux canards',
  kind: 'trap',
  points: [[-256, -162], [-267, -138], [-283, -116], [-291, -94], [-307, -60], [-320, -24]],
  halfWidth: 5,
  fail: [12, 60],
} as const;

export function* buildBerlinDecor(input: BerlinDecorInput): Steps<BerlinDecor> {
  const { track, waterY, nuit89 } = input;
  const { spline } = track;
  const L = track.length;
  const W = track.wallHalfWidth;
  const R = track.roadHalfWidth;
  const rand = mulberry32(1987);
  const batch = new DirectBatch();
  const k = new StreetKit(batch);
  // la nuit, les monuments ont leur propre lot, éclairé par des projecteurs
  const mk = new FastKit(nuit89 ? new DirectBatch() : batch);
  yield;
  const ville = new BerlinVille(track, k, rand, nuit89 ? berlinNightAtlas(NIGHT_CELLS) : null);
  yield;
  const { skin } = ville;
  const v = new THREE.Vector3();
  const sAt = (x: number, z: number): number => spline.project(v.set(x, 0, z)).t * L;
  const mat = track.materials.structure;
  const night = nuit89 ? new Nuit89(track, ville, k, G, sAt, input.corridor) : null;
  night?.reserve();
  const lampFeet: Array<readonly [number, number]> = [];

  // =====================================================================================
  // Monuments (terrains réservés avant les rangées)
  // =====================================================================================
  const [gx, gz] = BERLIN.gate;
  brandenburgGate(mk, placeY(gx, 0, gz, PI / 2), GATE_PIERS, GATE_DEPTH, 0.4); // quadrige vers la ville
  ville.reserve(rect(gx - 7, -21, gx + 7, 21));

  const glass = new MonumentKit();
  const [rx, rz] = BERLIN.reichstag;
  const rm = placeY(rx, G, rz, -PI / 2); // portique vers la Platz der Republik
  reichstag(mk, rm, glass, !nuit89);
  ville.clad(rm, 50, 34, 0, 15, 'reich', 10);
  for (const a of [-25, 25]) for (const b of [-17, 17]) {
    const t = new THREE.Matrix4().makeTranslation(a, 0, b).premultiply(rm);
    ville.clad(t, 9, 9, 0, 15, 'reich', 10);
    mast(k, skin, new THREE.Matrix4().makeTranslation(a, 22.2, b).premultiply(rm), 8, 'flaggeD');
  }
  ville.reserve(rect(rx - 26, rz - 30, rx + 22, rz + 30));

  const [sx, sz] = BERLIN.stern;
  const [tx, tz] = BERLIN.fernsehturm;
  victoryColumn(mk, placeY(sx, G, sz, 0));
  ville.reserveDisk(sx, sz, 10);
  const tvY = fernsehturm(mk, placeY(tx, G, tz, 0));
  ville.reserveDisk(tx, tz, 17);
  const [wx, wz] = BERLIN.alexClock;
  weltzeituhr(mk, placeY(wx, G, wz, 0.4));
  ville.reserveDisk(wx, wz, 3.2);

  const [dx, dz] = BERLIN.dom;
  const dm = placeY(dx, G, dz, 0);
  berlinerDom(mk, dm);
  ville.clad(dm, 40, 30, 0, 18, 'domWall', 10);
  ville.reserve(rect(dx - 21, dz - 16, dx + 21, dz + 21));

  // Potsdamer Platz : tour de verre, tour de brique à gradins, tour ronde, toit-tente
  const [px, pz] = BERLIN.potsdam;
  const pm = placeY(px, G, pz, 0.15);
  const pAt = (x: number, z: number): readonly [number, number] => {
    v.set(x, 0, z).applyMatrix4(pm);
    return [v.x, v.z];
  };
  // 1989 : la place est un grand terrain vide
  if (!nuit89) {
    ville.tower(...pAt(-20, 0), 11.4, 62.2, 0.5, 'verre');
    k.box(...at3(pAt(-20, 0), 62.2), 9, 3.4, 9, 0xe6eef0, 0.5);
    ville.tower(...pAt(4, -8), 10.4, 47.8, 0.15, 'klinker');
    ville.tower(...pAt(4, -8), 7.4, 62.2, 0.15, 'klinker');
    k.cone(...at3(pAt(4, -8), 62.2), 6.6, 7, BER.verdigris, undefined, true, 0.15 + PI / 4);
    ville.tower(...pAt(24, 10), 9.2, 47.8, 0.15, 'bunt', 8);
    forumRoof(mk, pm);
    ville.reserveDisk(...pAt(10, 24), 15.5);
    trafficTower(mk, ville.frame(input.s.potsdam[0] + 18, W + 4));
    ville.reserveDisk(...ville.at(input.s.potsdam[0] + 18, W + 4), 2);
  }

  deckUnder(mk, spline, waterY, ...input.s.bridge, BER.stone, BER.stoneShade, true);
  oberbaumViaduct(mk, W);
  deckUnder(mk, spline, waterY, ...input.s.oberbaum, BER.brickDark, BER.brick, false);
  yield;
  if (!nuit89) eastSideGallery(mk, W);
  for (const s of [-1, 1]) ville.reserve(rect(BERLIN.oberbaum.x + s * 19 - 3.8, 96, BERLIN.oberbaum.x + s * 19 + 3.8, 104));

  const kiezGap = KIEZ_FRONT.gap;
  ville.keepOpen(rect(kiezGap[0] + 0.5, KIEZ_FRONT.z - 14, kiezGap[1] - 0.5, KIEZ_FRONT.z + 24));

  // =====================================================================================
  // Rangées
  // =====================================================================================
  const mix = (a: TownStyle, more: ReadonlyArray<string>): TownStyle => ({ ...a, facades: [...a.facades, ...more] });
  /** Verre et béton blanc ; en 1989, des immeubles anciens. */
  const modern = nuit89 ? KIEZ : GLAS;
  // --- Unter den Linden et Pariser Platz, des deux côtés, jusqu'au virage du Reichstag
  for (const side of [-1, 1] as const) {
    ville.row({ s0: sAt(205, 0), s1: sAt(62, 0), side, setback: 11, depth: 14, style: mix(KIEZ, ['altCafe', 'altBuch']), terrace: true, ends: ['freskeLinde', 'werbungKaffee'] });
    ville.row({ s0: sAt(62, 0), s1: L - 1, side, setback: 11, depth: 14, style: LINDEN, ends: ['wandPutz', 'linden1'] });
  }
  ville.row({ s0: 0, s1: sAt(-30, 0), side: 1, setback: 11, depth: 14, style: LINDEN, ends: ['linden2', 'linden1'] });
  ville.row({ s0: 0, s1: sAt(-134, -34), side: -1, setback: 9, depth: 14, style: LINDEN, ends: ['linden2', 'wandPutz'] });

  // --- Quartier du gouvernement : verre et béton blanc autour de la pelouse
  ville.street([-29, -131], [-29, -27], 15, [1, 0], { style: modern });
  ville.street([-116, -131], [-29, -131], 15, [0, -1], { style: modern });
  ville.row({ s0: sAt(-135, -96), s1: sAt(-262, -170), side: 1, setback: 7, depth: 15, style: modern });

  // --- Tiergarten : la ville referme l'horizon derrière la forêt
  ville.street([-430, -233], [-204, -233], 14, [0, -1], { style: KIEZ, relief: false });
  ville.street([-431, -246], [-431, -16], 14, [-1, 0], { style: KIEZ, relief: false });

  // --- Potsdamer Platz
  ville.row({ s0: sAt(-332, -34), s1: sAt(-292, 158), side: 1, setback: 6, depth: 14, style: modern });
  ville.row({ s0: sAt(-326, -8), s1: sAt(-322, 33), side: -1, setback: 6, depth: 11, style: KIEZ, terrace: true, ends: ['wandPutz', 'freskeWurst'] });
  ville.street([-264, 33], [-210, 33], 13, [0, -1], { style: mix(KIEZ, []), ends: ['werbungSenf', 'wandZiegel'] });
  ville.street([-208, 20], [-208, 122], 13, [1, 0], { style: modern });
  ville.street([-264, 109], [-210, 109], 13, [0, 1], { style: modern });
  ville.street([-264, 123], [-264, 166], 12, [1, 0], { style: KIEZ, ends: ['wandZiegel', 'freskeReiher'] });
  ville.street([-264, -13], [-160, -13], 13, [0, 1], { style: KIEZ, relief: false });
  yield;

  // --- Checkpoint : façades au nord du passage, îlot dans la boucle, Kiez à l'extérieur
  ville.street([-256, 182], [2, 182], 14, [0, -1], { style: KIEZ, terrace: true, ends: ['freskeBaer', 'freskeFuchs'] });
  ville.row({ s0: sAt(-292, 158), s1: sAt(18, 200), side: 1, setback: 6, depth: 13, style: KIEZ, terrace: true, ends: ['wandZiegel', 'werbungKaffee'] });
  ville.street([-139, 213], [-75, 213], 12, [0, 1], { style: KIEZ, terrace: true, ends: ['freskeBaer', 'freskeWurst'] });
  ville.street([-128, 240], [-86, 240], 12, [0, -1], { style: KIEZ, ends: ['freskeReiher', 'freskeLinde'] });

  // --- East Side Gallery : barres colorées derrière le mur, Kiez en face
  ville.street([4, 168], [262, 168], 13, [0, -1], { style: PLATTE });
  const kz = KIEZ_FRONT.z;
  ville.street([KIEZ_FRONT.x0 - 4, kz], [kiezGap[0], kz], 14, [0, 1], { style: KIEZ, terrace: true, ends: ['werbungSenf', 'freskeBaer'] });
  ville.street([kiezGap[1], kz], [KIEZ_FRONT.x1, kz], 14, [0, 1], { style: KIEZ, terrace: true, ends: ['freskeFuchs', 'wandPutz'] });
  ville.street([kiezGap[0] - 9, kz + 24.5], [kiezGap[1] + 9, kz + 24.5], 12, [0, 1], { style: { ...KIEZ, facades: ['altHof', 'altCreme', 'altBlau'] } });

  // --- Oberbaumbrücke et berges : entrepôts de brique
  ville.row({ s0: sAt(240, 200), s1: sAt(290, 128), side: 1, setback: 9.5, depth: 14, style: SPEICHER, ends: ['werbungKaffee', 'freskeReiher'] });
  ville.row({ s0: sAt(289, 158), s1: sAt(290, 122), side: -1, setback: 9.5, depth: 14, style: SPEICHER, ends: ['wandZiegel', 'freskeWurst'] });
  ville.quay(300, 590, 1, 8.5, 14, { style: SPEICHER, ends: ['wandZiegel', 'wandZiegel'] });
  yield;
  ville.quay(300, 612, -1, 8.5, 14, { style: SPEICHER, ends: ['wandZiegel', 'freskeLinde'] });
  ville.quay(660, 830, 1, 8.5, 14, { style: SPEICHER });
  ville.quay(660, 830, -1, 8.5, 14, { style: SPEICHER });

  // --- Alexanderplatz : barres hautes et colorées à l'extérieur du virage
  ville.row({ s0: sAt(290, 78), s1: sAt(206, 0), side: 1, setback: 9.5, depth: 14, style: PLATTE });

  const blocks = yield* ville.fill();

  // =====================================================================================
  // Marquages au sol : pistes cyclables, rails, flaques (épousent les virages relevés, cf. bankDrape)
  // =====================================================================================
  const ground = new GeometryBatch();
  const C = (hex: number): THREE.Color => new THREE.Color(hex);
  const A = { p: new THREE.Vector3(), t: new THREE.Vector3(), r: new THREE.Vector3() };
  const at = (s: number, lat: number, dy: number): THREE.Vector3 => {
    spline.frameAt(s, A.p, A.t, A.r);
    return A.p.clone().addScaledVector(A.r, lat).setY(A.p.y + dy);
  };
  const band = (s0: number, s1: number, lat0: number, lat1: number, dy: number, color: number): void => {
    for (let s = s0; s < s1 - 1e-6; s += 2) {
      const e = Math.min(s1, s + 2);
      ground.quad(at(s, lat0, dy), at(e, lat0, dy), at(e, lat1, dy), at(s, lat1, dy), C(color), UP);
    }
  };
  for (const [s0, s1] of [[sAt(10, 200), sAt(240, 200)], [sAt(200, 0), sAt(178, 0)], [sAt(130, 0), sAt(10, 0)]] as const)
    for (const g of [-1, 1]) {
      band(s0, s1, g * (R + 1.4), g * (R + 3.2), 0.03, 0xb5533c);
      band(s0, s1, g * (R + 3.2), g * (R + 3.4), 0.035, BER.white);
    }
  for (const [s0, s1] of [input.s.potsdam, input.s.alex]) for (const d of [-0.72, 0.72]) band(s0, s1, input.railLateral + d - 0.07, input.railLateral + d + 0.07, 0.04, BER.rail);
  for (const pd of input.puddles) {
    const y = spline.terrainHeight(pd.x, pd.z) + 0.045;
    const P = (i: number): THREE.Vector3 => new THREE.Vector3(pd.x + Math.cos((i / 10) * PI * 2) * pd.r, y, pd.z + Math.sin((i / 10) * PI * 2) * pd.r * 0.7);
    for (let i = 0; i < 10; i++) ground.tri(new THREE.Vector3(pd.x, y, pd.z), P(i), P(i + 1), C(0x83b4d4), UP);
  }

  // =====================================================================================
  // Outils de pose
  // =====================================================================================
  let lamps = 0;
  let bears = 0;
  const stand = (s: number, lat: number, r: number, build: (m: THREE.Matrix4) => void, turn = 0): void => {
    const [x, z] = ville.at(s, lat);
    if (!ville.clear(x, z, 1.4)) return;
    build(ville.frame(s, lat, turn));
    ville.reserveDisk(x, z, r);
  };
  const place = (x: number, z: number, yaw: number, r: number, build: (m: THREE.Matrix4) => void): void => {
    if (!ville.clear(x, z, 1.4)) return;
    build(ville.put(x, z, yaw));
    ville.reserveDisk(x, z, r);
  };
  const COATS: ReadonlyArray<readonly [number, number]> = [[0x2f8fd0, 0xffd23f], [0xe8486a, 0xffffff], [0x3fae6a, 0xf6cf3a], [0xf2a02c, 0x2f6f9e], [0x8a5fc0, 0x7ce0d0], [0xf6f2e6, 0xe2303a], [0x2fb0a8, 0xf08ab0], [0xf6cf3a, 0x24523f]];
  const bear = (m: THREE.Matrix4): void => nuit89 ? tub(k, m, 0, 0, COATS[bears++ % COATS.length][0]) : paintedBear(k, m, ...COATS[bears++ % COATS.length]);
  const wurst = (m: THREE.Matrix4): void => wurstStand(k, skin, m);
  const BIKES = [0x2b6fb0, 0xd22f27, 0x2f9a5a, 0xf2f0ea, 0xf2c200, 0xe8588a, 0x2fa39a];
  /** `n` vélos garés côte à côte, perpendiculaires à la rue. */
  const rack = (s: number, lat: number, n: number): void => {
    for (let i = 0; i < n; i++) stand(s + i * 0.85, lat, 0.4, (m) => bike(k, m, BIKES[(i * 3 + n) % 7]), (rand() - 0.5) * 0.25);
  };
  const lampLine = (s0: number, s1: number, step: number, lat: number, sides: ReadonlyArray<1 | -1> = [-1, 1]): void => {
    for (let s = s0; s < s1; s += step)
      for (const g of sides) {
        const [x, z] = ville.at(s, g * lat);
        if (!ville.clear(x, z, 0.8)) continue;
        gasLamp(k, ville.frame(s, g * lat));
        lampFeet.push([x, z]);
        ville.reserveDisk(x, z, 0.5);
        lamps++;
      }
  };
  const furnish = (s0: number, s1: number, step: number, lat: number): void => {
    for (let s = s0, i = 0; s < s1; s += step, i++)
      for (const g of [-1, 1]) stand(s, g * lat, 0.9, (m) => (i % 2 ? bench(k, m) : tub(k, m, 0, 0, [0xe03a4a, 0xf6cf3a, 0xe8588a, 0xf4f0ff][(i + (g > 0 ? 1 : 0)) % 4])));
  };

  for (const q of hardFootprint(BERLIN_HARD.points, BERLIN_HARD.halfWidth + 2.6)) ville.reserve(q);

  // =====================================================================================
  // Unter den Linden, Pariser Platz, Platz der Republik
  // =====================================================================================
  const bridgeGap = (s: number): boolean => s > input.s.bridge[0] - 4 && s < input.s.bridge[1] + 4;
  for (let s = sAt(202, 0); s < sAt(4, 0); s += 9) if (!bridgeGap(s)) for (const g of [-1, 1]) for (const lat of [3.6, 8.2]) ville.tree(...ville.at(s, g * (W + lat)), 0.86 + rand() * 0.1, 2.6);
  lampLine(sAt(198, 0) + 4.5, sAt(8, 0), 18, W + 1.7);
  if (nuit89) lampLine(sAt(118, 0) + 4.5, sAt(8, 0), 18, W + 4.6, [-1]);
  furnish(sAt(196, 0) + 2, sAt(12, 0), 13.5, W + 5.8);
  stand(sAt(120, 0), -(W + 6), 3.6, wurst);
  stand(sAt(56, 0), W + 6, 2, (m) => cart(k, skin, m, 'brezeln', 0x2f6fb0));
  if (!nuit89) stand(sAt(84, 0), -(W + 6), 2, (m) => cart(k, skin, m, 'eis', 0xe8588a));
  stand(sAt(36, 0), W + 5.5, 1.4, bear);
  stand(sAt(20, 0), -(W + 5.5), 1.4, bear);
  stand(sAt(96, 0), W + 5.5, 1.4, bear);
  stand(sAt(68, 0), -(W + 5.8), 1.2, (m) => litfass(k, m, 2));
  rack(sAt(76, 0), -(W + 5.8), 6);
  rack(sAt(46, 0), W + 5.8, 6);
  for (const [x, cell] of [[-34, 'flaggeD'], [-42, 'flaggeB'], [-50, 'flaggeD'], [-58, 'flaggeB'], [2, 'flaggeB'], [10, 'flaggeD']] as const) for (const g of [-1, 1]) stand(sAt(x, 0), g * (W + 3.2), 0.6, (m) => mast(k, skin, m, 9, cell), PI / 2);
  // Lustgarten et pelouse du Reichstag : allées, bassin, massifs
  ville.path([[dx, -44], [dx, -15]], 2.4);
  ville.disc(dx, -31, 6.4, SOL.gravier, 0.05);
  ville.disc(dx, -31, 3.4, 0xf0e6cc, 0.12, 14);
  ville.disc(dx, -31, 2.9, 0x6fc0d8, 0.16, 14);
  k.prim('cone4', dx, 1.4, -31, 0.4, 2.8, 0.4, 0xd8eef6);
  ville.reserveDisk(dx, -31, 3.8);
  ville.path([[-78, rz], [-120, rz]], 3);
  ville.path([[-99, -128], [-99, -24]], 2);
  for (const [i, [x, z]] of ([[-92, -92], [-92, -72], [-106, -92], [-106, -72], [dx - 14, -24], [dx + 14, -24], [dx - 14, -38], [dx + 14, -38]] as const).entries()) {
    flowerBed(k, ville.put(x, z), 8, 1.8, i % 2 ? [0xe03a4a, 0xf6cf3a] : [0xf6cf3a, 0xffffff, 0xe8588a]);
    ville.reserve(rect(x - 4.2, z - 1.2, x + 4.2, z + 1.2));
  }
  for (const [x, z] of [[-86, -60], [-86, -104]] as const) place(x, z, 1.2, 1.4, bear);
  for (const z of [-124, -118]) for (let x = -112; x < -36; x += 11) ville.tree(x + (z % 4), z, 0.95);
  for (let x = -112; x < -34; x += 12) ville.tree(x, -26, 0.8);

  // =====================================================================================
  // Tiergarten et Großer Stern : massifs autour de la Colonne, allées, forêt
  // =====================================================================================
  ville.disc(sx, sz, 14, SOL.gravier, 0.05, 24);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2 + 0.13;
    const [x, z] = [sx + Math.cos(a) * 17.5, sz + Math.sin(a) * 17.5];
    flowerBed(k, placeY(x, G, z, -a + PI / 2), 6, 1.8, [[0xe03a4a, 0xf6cf3a], [0xe8588a, 0xffffff], [0xf08a3a, 0x8a5fc0]][i % 3]);
    ville.reserveDisk(x, z, 2.8);
  }
  for (const a of [0.4, 1.97, 3.54, 5.11]) ville.path([[sx + Math.cos(a) * 13, sz + Math.sin(a) * 13], [sx + Math.cos(a) * 29, sz + Math.sin(a) * 29]], 1.6);
  ville.path([[-216, -40], [-216, -140]], 1.8);
  ville.path([[-280, -90], [-160, -90]], 1.8);
  stand(sAt(-226, -170), W + 7, 3.6, wurst);
  if (!nuit89) stand(sAt(-262, -170), W + 6, 2, (m) => cart(k, skin, m, 'eis', 0x2fa39a));
  stand(sAt(-282, -170), -(W + 5), 1.4, bear);
  lampLine(sAt(-135, -84), sAt(-326, -4), 24, W + 1.7);
  furnish(sAt(-222, -170), sAt(-300, -168), 14, W + 3);
  {
    const inTrees = (x: number, z: number): boolean => Math.hypot(x - sx, z - sz) < 27 || Math.abs(x + 216) < 5 || Math.abs(z + 90) < 5;
    ville.grove(-424, -228, -204, -190, 56, inTrees);
    ville.grove(-424, -190, -378, -34, 44, inTrees);
    ville.grove(-284, -152, -156, -34, 58, inTrees);
    ville.grove(-378, -78, -348, -34, 10, inTrees);
    ville.grove(-314, -78, -284, -34, 12, inTrees);
  }

  // =====================================================================================
  // Potsdamer Platz : tramway jaune, arrêt, fontaine
  // =====================================================================================
  const railX = -272;
  for (const d of [-0.72, 0.72]) k.box(railX + d, G + 0.02, 70, 0.12, 0.05, 172, 0x8f979c);
  k.box(railX, 5.1, 70, 0.05, 0.05, 172, 0x2b3034);
  for (let z = -10; z < 156; z += 27) {
    k.cyl(railX + 3.4, G, z, 0.1, 5.6, 0x24523f, undefined, 6);
    k.box(railX + 1.7, 5.2, z, 3.5, 0.08, 0.08, 0x24523f);
    ville.reserveDisk(railX + 3.4, z, 0.6);
  }
  ville.reserve(rect(railX - 1.6, -14, railX + 1.6, 154));
  shelter(k, skin, ville.put(railX + 3.6, 58, -PI / 2));
  ville.reserve(rect(railX + 2.4, 55.6, railX + 5, 60.4));
  const tramKit = new StreetKit(new DirectBatch());
  (nuit89 ? oldTram : tram)(tramKit);
  const tramMesh = new THREE.Mesh(tramKit.build(), mat);
  tramMesh.name = 'berlinTram';
  tramMesh.castShadow = true;
  tramMesh.position.set(railX, G, 70);
  track.decor.add(cullBeyond(tramMesh, railX, 70, 210));
  place(-226, 48, -0.6, 3.6, wurst);
  place(-256, 98, -1.2, 1.4, bear);
  place(-258, 44, -1.3, 1.2, (m) => litfass(k, m, 5));
  for (const [x, z] of [[-222, 96], [-232, 101], [-216, 60], [-216, 74]] as const) ville.tree(x, z, 0.85);
  lampLine(sAt(-324, 6), sAt(-292, 164), 19, W + 1.7);
  furnish(sAt(-324, 8), sAt(-292, 160), 11, W + 2.6);

  // =====================================================================================
  // Passage du Checkpoint : pavés, barrières, guérite générique, marché aux puces
  // =====================================================================================
  const cor = input.corridor;
  ville.path([[cor.x0 + 10, cor.z - 3], [cor.x1 - 10, cor.z - 3]], cor.half + 4, SOL.pave);
  for (let x = cor.x0; x < cor.x1; x += 2)
    for (const g of [-1, 1]) {
      const z = cor.z + g * (cor.half + 0.3);
      if (Math.abs(spline.lateralOf(x + 1, z)) < W + 1.2) continue;
      k.box(x + 1, -0.06, z, 1.9, 0.8, 0.5, Math.floor(x / 2) % 2 === 0 ? 0xe2303a : BER.white);
    }
  const hx = BERLIN.checkpointHut[0];
  const hz = cor.z - cor.half - 3.2;
  checkpointHut(mk, placeY(hx, -0.06, hz, 0), !nuit89);
  ville.reserve(rect(hx - 3.6, hz - 2, hx + 3, cor.z + cor.half + 1));
  ville.reserve(rect(cor.x0, cor.z - cor.half - 0.8, cor.x1, cor.z + cor.half + 0.8));
  {
    const bx = cor.x0 + 34;
    const bz = cor.z + cor.half + 0.9;
    k.box(bx, -0.06, bz, 0.5, 1.1, 0.5, BER.white);
    for (let i = 0; i < 6; i++) {
      const P = (d: number): THREE.Vector3 => new THREE.Vector3(bx, 1 + Math.sin(1.25) * d, bz - Math.cos(1.25) * d);
      k.beam(P(0.2 + i * 0.7), P(0.9 + i * 0.7), 0.18, i % 2 === 0 ? 0xe2303a : BER.white);
    }
  }
  for (let x = -166, i = 0; x < -48; x += 7.2, i++) {
    if (Math.abs(x - hx) < 7) continue;
    place(x, 189.6, 0, 2.3, (m) => stall(k, m, [0xe2303a, 0x2fa39a, 0xf6cf3a, 0x3a7fc4, 0xf08a3a, 0x8a5fc0][i % 6], rand));
  }
  k.box(-128, G, 186.6, 0.14, 5, 0.14, 0x24523f);
  k.box(-122, G, 186.6, 0.14, 5, 0.14, 0x24523f);
  k.box(-125, 3.6, 186.6, 6.2, 1.6, 0.12, 0x24523f);
  skin.panel(ville.put(-125, 186.7), -3, 3, 3.75, 5.25, 0, 'flohmarkt');
  place(-140, 208.5, 0, 1.4, bear);
  place(-70, 207.8, 0.4, 3.6, wurst);
  for (const [x, z] of [[-246, 0], [-150, 0], [-60, 0], [-28, 0]] as const) place(x, 185 + z, 0, 1.1, (m) => litfass(k, m, x & 7));
  const sLoop0 = sAt(-250, 200);
  const sLoop1 = sAt(-26, 202);
  lampLine(sLoop0, sLoop1, 19, W + 1.7, [1]);
  furnish(sLoop0 + 5, sLoop1, 11, W + 2.4);
  for (let s = sAt(-160, 224); s < sAt(-48, 216); s += 16) ville.tree(...ville.at(s, W + 3.2), 0.66, 2.6);
  ville.garland(sAt(-236, 201), 'fanions');
  ville.garland(sAt(-107, 260), 'fanions');
  ville.garland(sAt(-76, 251), 'lampions');

  // =====================================================================================
  // Kiez et East Side Gallery : rue commerçante, cour à Biergarten, promenade
  // =====================================================================================
  const z0 = 200 + W;
  for (let x = 30, i = 0; x < 240; x += 13, i++) if (x < kiezGap[0] - 3 || x > kiezGap[1] + 3) ville.tree(x, z0 + 2.9, 0.66 + rand() * 0.06, 2.6);
  lampLine(sAt(23, 200), sAt(238, 200), 13, W + 1.6, [1]);
  stand(sAt(66, 200), W + 4.2, 1.2, (m) => litfass(k, m, 1));
  stand(sAt(178, 200), W + 4.2, 1.2, (m) => litfass(k, m, 4));
  stand(sAt(108, 200), W + 4.6, 3.4, wurst);
  stand(sAt(142, 200), W + 4, 1.4, bear);
  if (!nuit89) stand(sAt(204, 200), W + 4, 2, (m) => cart(k, skin, m, 'eis', 0xf08a3a));
  for (const x of [50, 88, 158, 214]) rack(sAt(x, 200), W + 4, 6);
  for (const x of [46, 100, 168, 226]) ville.garland(sAt(x, 200), x === 100 || x === 226 ? 'lampions' : 'fanions', W + 9);
  {
    const [g0, g1] = kiezGap;
    ville.path([[(g0 + g1) / 2, kz - 0.5], [(g0 + g1) / 2, kz + 13]], (g1 - g0) / 2 - 0.2, SOL.gravier);
    ville.path([[(g0 + g1) / 2, kz + 13], [(g0 + g1) / 2, kz + 24]], (g1 - g0) / 2 - 0.2, SOL.pave);
    const m = ville.put((g0 + g1) / 2, kz, PI);
    if (!nuit89) {
      for (let i = 0; i < 6; i++) beerTable(k, m, -5 + (i % 3) * 5, -3.2 - Math.floor(i / 3) * 4.4, i % 2 ? [0xe2574a, 0xf6cf3a, 0x2f9a8a][i >> 1] : null);
      for (const x of [-7.4, 7.4]) ledge(k, m, x - 0.12, x + 0.12, 0, 4.6, -0.12, 0.12, 0x24523f);
      ledge(k, m, -7.6, 7.6, 4.5, 6.1, -0.1, 0.1, 0x24523f, true);
      skin.panel(m, -3, 3, 4.55, 6.05, 0.13, 'biergarten');
    }
    for (const [i, c] of [0x2b6fb0, 0xf2c200, 0x8a5a36, 0x6b7078].entries()) {
      k.box(g0 + 2 + i * 1.4, G, kz + 22, 1.1, 1.2, 1.1, 0x4f555c);
      k.box(g0 + 2 + i * 1.4, G + 1.2, kz + 22, 1.2, 0.16, 1.2, c);
    }
    for (let i = 0; i < 5; i++) bike(k, ville.put(g1 - 7 + i * 0.9, kz + 21.6, 0.1 * i), BIKES[i]);
    ville.tree(g0 + 4, kz + 15.5, 1);
    ville.tree(g1 - 4.4, kz + 16.5, 0.86);
    for (let i = 0; i < 9; i++) for (const s of [0, PI]) k.prim('cone4', g0 + 1.2 + i * 1.7, 5.2 - Math.sin((i / 8) * PI) * 0.8 + (s ? -0.2 : 0.2), kz + 6, 0.3, 0.4, 0.3, [0xffd76a, 0xf0604a, 0x5fc0b0][i % 3], 0, undefined, s);
  }
  for (let x = 14; x < 256; x += 11) ville.tree(x, 176 + (x % 3), 0.9 + rand() * 0.12);
  for (const x of [30, 96, 162, 228]) place(x, 181.4, PI, 1.4, bear);

  // =====================================================================================
  // Spree : péniches amarrées ; Alexanderplatz : marché, tram garé, plage
  // =====================================================================================
  const moor = (d: number, side: 1 | -1, hull: number, cabin: number, len: number, cargo: boolean): void => {
    const [x, z] = ville.bank(d, side * (SPREE.half - 3.4));
    const [ax, az] = ville.bank(d + 1, side * (SPREE.half - 3.4));
    if (ville.dist(x, z) < W + len / 2 + 6) return;
    barge(k, placeY(x, waterY, z, Math.atan2(ax - x, az - z)), hull, cabin, len, cargo);
  };
  yield;
  moor(424, -1, 0x24523f, 0xf2dcae, 22, false);
  moor(420, 1, 0x2f5f9e, 0xf6cf3a, 26, true);
  moor(502, -1, 0xb8382e, 0xfbf3de, 20, false);
  moor(532, 1, 0x2f7a8a, 0xf08a3a, 22, false);
  moor(560, -1, 0x2a3440, 0xe2574a, 20, true);
  moor(588, 1, 0x8a3f5a, 0xf6e6c0, 16, false);
  moor(690, -1, 0x2f5f9e, 0xfbf3de, 22, false);
  moor(700, 1, 0xc8502e, 0xf6cf3a, 20, true);
  moor(736, -1, 0x24523f, 0xf08ab0, 22, false);

  ville.disc(wx, wz, 7, 0xe6d8b4, 0.05, 20);
  ville.disc(tx, tz, 19, 0xe2d2ac, 0.03, 28);
  for (const [i, [x, z, yaw]] of ([[212, 22, 1.2], [212, 30, 1.2], [214, 38, 1.5], [222, 44, 2.6], [231, 49, 2.8]] as const).entries()) place(x, z, yaw, 2.4, (m) => stall(k, m, [0xe2303a, 0xf6cf3a, 0x2fa39a, 0xe8588a, 0x3a7fc4][i], rand));
  place(236, 21, -2.6, 1.4, bear);
  place(274 - 3, 58, -1.8, 1.4, bear);
  place(258, 58, 2.9, 3.6, wurst);
  (nuit89 ? oldTram : tram)(k, ville.put(212, 17.2, PI / 2));
  ville.reserve(rect(200.5, 15.6, 223.5, 18.8));
  // plage au bord de l'eau (l'été, et depuis les années 2000)
  if (!nuit89) {
    for (const [i, [x, z]] of ([[182, 20], [185, 25], [189, 21], [190, 29], [193.5, 26], [186, 30]] as const).entries()) {
      deckchair(k, ville.put(x, z, -1.9 + i * 0.12), [0xe2303a, 0x3a7fc4, 0xf6cf3a, 0x2fa39a][i % 4]);
      if (i % 2 === 0) {
        k.prim('cone4', x + 1.4, 2.4, z, 1.7, 0.7, 1.7, [0xf08a3a, 0x2fa39a, 0xe8588a][i / 2], PI / 4);
        k.box(x + 1.4, G, z, 0.08, 2.3, 0.08, BER.white);
      }
    }
    k.box(195, G, 19, 3, 2.6, 3, 0xd99a4a);
    k.prim('cone4', 195, 3.3, 19, 3, 1.4, 3, 0xe8c878, PI / 4);
    skin.panel(ville.put(193.4, 19, -PI / 2), -1.4, 1.4, 1.7, 2.4, 0, 'strand');
    ville.reserve(rect(193.2, 17.2, 196.8, 20.8));
  }
  lampLine(sAt(290, 70), sAt(206, 0), 19, W + 1.7);
  lampLine(sAt(262, 199), sAt(290, 122), 19, W + 1.7);
  furnish(sAt(289, 40), sAt(206, 0), 11, W + 2.6);
  for (const [x, z] of [[240, 56], [248, 59], [205, 34], [203, 27]] as const) ville.tree(x, z, 0.84);

  for (const [s, lat] of [
    [sAt(30, 0), W + 1.6], [sAt(30, 0), -(W + 1.6)], [sAt(-75, 0), -(W + 1.6)], [input.s.potsdam[0] + 6, W + 1.6], [input.s.potsdam[0] + 6, -(W + 1.6)], [input.s.potsdam[1] - 6, W + 1.6],
    [sAt(20, 200), W + 1.6], [sAt(200, 200), W + 1.6], [input.s.alex[0] + 8, W + 1.6], [input.s.alex[1] - 8, -(W + 1.6)], [sAt(200, 0), -(W + 1.6)], [sAt(110, 0), W + 1.6],
  ]) stand(s, lat, 0.4, (m) => ampel(k, m));
  for (const [x, z] of [[-92, -82], [dx, -22], [-236, 90], [222, 34], [-88, 192], [124, 220]]) addPigeons(k.batch, rand, x, G, z, 8, 2.6);
  yield;

  // =====================================================================================
  // Passants
  // =====================================================================================
  for (const s of [-1, 1] as const) {
    ville.fans('linden', sAt(196, 0), sAt(6, 0), s, 32);
    ville.fans('linden', 0, sAt(-90, 0), s, 20);
    ville.fans('potsdam', sAt(-324, 16), sAt(-292, 160), s, 24);
    ville.fans('alex', sAt(290, 74), sAt(210, 0), s, 20);
  }
  ville.fans('park', sAt(-214, -170), sAt(-292, -170), 1, 20, 2);
  ville.fans('park', sAt(-374, -110), sAt(-346, -76), -1, 9);
  ville.fans('park', sAt(-135, -50), sAt(-135, -124), 1, 16);
  ville.fans('checkpoint', sAt(-258, 198), sAt(-30, 204), 1, 34);
  ville.fans('checkpoint', sAt(-142, 248), sAt(-70, 246), -1, 14);
  ville.fans('kiez', sAt(20, 200), sAt(244, 200), 1, 36);
  ville.fans('alex', sAt(262, 199), sAt(290, 120), 1, 12);
  for (const g of [-1, 1]) {
    ville.walkers('linden', ville.kerb(sAt(196, 0), sAt(6, 0), g * (W + 9.8)), 18, 0.7);
    ville.walkers('linden', ville.kerb(4, sAt(-90, 0), g * (W + 5)), 9, 1.4);
  }
  ville.walkers('linden', [[dx, -44], [dx, -20]], 8, 5);
  ville.walkers('park', [[-80, rz], [-118, rz]], 9, 2.4);
  ville.walkers('park', [[-99, -122], [-99, -30]], 10, 1.6);
  ville.walkers('park', [[-216, -46], [-216, -136]], 9, 1.4);
  for (let i = 0; i < 8; i++) ville.person('park', sx + Math.cos(i * 0.8 + 0.4) * 12, sz + Math.sin(i * 0.8 + 0.4) * 12, i, 'walk', { range: 2 });
  ville.walkers('potsdam', [[-258, 48], [-214, 52]], 11, 3.4);
  ville.walkers('potsdam', [[-258, 92], [-214, 98]], 11, 4);
  ville.walkers('potsdam', [[-266, 44], [-266, 102]], 7, 0.8);
  ville.queue('potsdam', -228, 51.5, -0.8, 0.6, 5);
  ville.walkers('checkpoint', [[-178, 192.4], [-44, 192.4]], 26, 0.7);
  ville.walkers('checkpoint', [[-180, 186], [-40, 186]], 14, 0.8);
  ville.walkers('checkpoint', [[-136, 209.4], [-78, 209.4]], 10, 1);
  ville.walkers('checkpoint', ville.kerb(sLoop0, sLoop1, W + 4.4), 24, 0.8);
  ville.walkers('kiez', ville.kerb(sAt(26, 200), sAt(238, 200), W + 5.6), 34, 0.7);
  ville.queue('kiez', 106, 214.8 + 6, -1, 0.1, 5);
  ville.walkers('kiez', [[124, 226], [124, 244]], 9, 5);
  ville.walkers('kiez', [[8, 172], [258, 172]], 22, 2);
  ville.walkers('alex', [[202, 22], [262, 17]], 9, 2);
  ville.walkers('alex', [[207, 24], [212, 46], [246, 60]], 14, 3);
  for (let i = 0; i < 10; i++) ville.person('alex', wx + Math.cos(i * 0.63) * (4.6 + (i % 3)), wz + Math.sin(i * 0.63) * (4.6 + (i % 3)), i * 1.7, i % 3 ? 'idle' : 'walk');
  ville.walkers('alex', [[181, 18], [190, 33]], 7, 3);

  // =====================================================================================
  // Assemblage
  // =====================================================================================
  night?.build(lampFeet);
  yield;
  yield* ville.buildGround(waterY);
  const town = ville.blocks.build('berlinTown');
  skin.mergeInto(town);
  town.userData.bankAware = true;
  town.castShadow = true;
  town.receiveShadow = true;
  track.decor.add(town);
  let nightInfo: Nuit89Info | null = null;
  if (night) {
    const lit = new THREE.Mesh(mk.build(), berlinMaterial());
    lit.name = 'berlin:nuit89:monuments';
    lit.castShadow = true;
    track.decor.add(lit);
    yield;
    nightInfo = night.finish(town, lit);
    yield;
    for (const part of splitIntoSectors(lit, 260)) compactMesh(part);
  }
  splitIntoSectors(town, 400);

  const propsGeo = k.build();
  yield;
  dropUndersides(propsGeo, (x, z) => (ville.wet(x, z) ? waterY : G), 0.4);
  yield;
  const statics = new THREE.Mesh(propsGeo, mat);
  statics.name = 'berlinProps';
  track.decor.add(statics);

  const groundMesh = new THREE.Mesh(ground.build(), berlinMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  groundMesh.name = 'berlinGround';
  groundMesh.receiveShadow = true;
  groundMesh.renderOrder = 6;
  track.decor.add(groundMesh);

  // Coque de verre du Reichstag : translucide, sans écriture de profondeur (nervures et cône visibles)
  const dome = new THREE.Mesh(glass.build(), berlinMaterial({ transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, emissive: 0x9fc4cf, emissiveIntensity: 0.25 }));
  dome.name = 'berlinReichstagGlass';
  dome.renderOrder = 7;
  if (!nuit89) track.decor.add(dome);

  // Rame U-Bahn jaune (2 voitures), sur la voie est du viaduc, cap nord-sud
  const trainKit = new MonumentKit();
  for (const z of [-8.3, 8.3]) {
    trainKit.box(0, 0.4, z, 2.6, 2.7, 16, BER.yellow);
    trainKit.box(0, 1.55, z, 2.64, 0.9, 14.6, nuit89 ? 0xffdc94 : 0x30363d); // bandeau de fenêtres
    trainKit.box(0, 3.1, z, 2.3, 0.15, 15.4, 0xd8d8d8);
    for (const d of [-5.5, 5.5]) trainKit.box(0, 0, z + d, 2.0, 0.5, 2.4, 0x2b2b2b); // bogies
  }
  for (const z of [-16.35, 16.35]) trainKit.box(0, 1.6, z, 2.0, 0.6, 0.05, 0xfff3b0); // phares
  const train = new THREE.Mesh(trainKit.build(), mat);
  train.name = 'berlinUBahn';
  train.castShadow = true;
  const ob = BERLIN.oberbaum;
  const trainPath = { x: ob.x + 3, y: DECK_TOP, zMin: ob.zNorth + 18, zMax: ob.zSouth - 18 };
  train.position.set(trainPath.x, trainPath.y, (trainPath.zMin + trainPath.zMax) / 2);
  track.decor.add(train);

  const restoKit = new MonumentKit();
  fernsehturmResto(restoKit, TV.sphereR + 0.12);
  const resto = new THREE.Mesh(restoKit.build(), mat);
  resto.name = 'berlinResto';
  resto.position.set(tx, G + tvY, tz);
  track.decor.add(resto);

  const tint = new THREE.Color();
  // la nuit, les tilleuls d'automne prennent la lumière des lanternes
  const leaves = nuit89 ? berlinMaterial() : mat;
  if (nuit89) glowOwn(leaves as THREE.MeshToonMaterial, 'arbres', [0.46, 0.38, 0.3]);
  track.decor.add(
    makeInstanced(
      'berlinTrees',
      treeRound(nuit89 ? { trunk: 0x6a4f38, light: 0xffc45a, mid: 0xe8963e, dark: 0xb8703a } : { trunk: 0x6a4f38, light: 0x92c452, mid: 0x74ae45, dark: 0x558c3a }),
      leaves,
      ville.trees.map((t) => ({ x: t.x, y: G, z: t.z, rotY: rand() * PI * 2, sx: t.s, sy: t.s * (0.95 + rand() * 0.25), sz: t.s, color: tint.setScalar(0.88 + rand() * 0.12).getHex() })),
      true,
    ),
  );

  let people = 0;
  const zones: ReadonlyArray<readonly [CrowdZone, number, number, number]> = [['linden', 50, 0, 240], ['park', -200, -110, 240], ['potsdam', -270, 80, 200], ['checkpoint', -130, 215, 210], ['kiez', 130, 205, 220], ['alex', 240, 60, 210]];
  if (nightInfo) people = nightInfo.people;
  else for (const [zone, x, z, far] of zones) {
    const crowd = ville.crowds[zone];
    people += crowd.count;
    const c = crowd.build(`passants:${zone}`);
    track.decor.add(cullBeyond(c.mesh, x, z, far));
    track.addUpdater((_dt, time) => c.update(time));
  }
  yield;
  const horizon = ville.skyline();
  yield;
  if (horizon) track.decor.add(horizon);
  if (horizon && nuit89) (horizon.material as THREE.MeshBasicMaterial).color.setHex(0x3a4274);

  return { train, tram: tramMesh, dome, resto, trainPath, ville, night: nightInfo, stats: { houses: ville.maisons.length, blocks, trees: ville.trees.length, lamps, bears, people } };
}

const at3 = ([x, z]: readonly [number, number], y: number): [number, number, number] => [x, y, z];
