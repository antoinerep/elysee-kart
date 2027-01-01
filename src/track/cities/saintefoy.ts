/**
 * Sainte-Foy-lès-Lyon : « Les hauteurs de Sainte-Foy », ≈ 1 660 m, plan réel × 1,1.
 *
 * Sens de la course : rue pavillonnaire, allée du domaine, jardins à la française autour du bassin (grand bâtiment en U,
 * chapelle ronde à coupole), bois en forte descente et son grand saut, remontée entre les murs de galets, étals du primeur
 * et grande rue, parking du marché couvert, ruelle entre le magasin et un mur gris, dernier carrefour, rue du départ.
 * RACCOURCI : par le passage de chantier, derrière la palissade de la grande rue, droit vers le parking.
 *
 * Plan : © contributeurs OpenStreetMap (ODbL). Chaussée élargie à 11,2 m, façades reculées ; le tour du bassin, les lacets du
 * bois, l'écart du parking et le passage de chantier sont inventés.
 */
import * as THREE from 'three';
import type { TrackCreateOptions, TrackData } from '../../core/types';
import { runSteps, type Steps } from '../../core/steps';
import { cityMeta } from '../cityMeta';
import { buildTrack, mulberry32 } from '../TrackBuilder';
import { carveWalls, hintSteps, installShortcutCorridor, installShortcutHints } from '../shortcutHints';
import { lightenMeshes } from '../props/common/compact';
import { Crowd } from '../props/common/crowd';
import { cullBeyond, splitInstances, splitIntoSectors } from '../props/common/sectors';
import { createMasonryMaterial } from '../props/caventou/kit';
import { instances, lamp, signpostTracts } from '../props/caventou/props';
import { buildAnnexes } from '../props/saintefoy/annexes';
import { Bourg, inside } from '../props/saintefoy/bourg';
import { buildCommerces } from '../props/saintefoy/commerces';
import { buildDangers } from '../props/saintefoy/dangers';
import { buildDepart } from '../props/saintefoy/depart';
import { buildDomaine } from '../props/saintefoy/domaine';
import { between, CONTROL_POINTS, LANE, lanePath, real, ROAD_HALF_WIDTH, WALL_HALF_WIDTH } from '../props/saintefoy/layout';
import { buildMaisons } from '../props/saintefoy/maisons';
import { arbreNu, cedre, cypres, feuillu, lyonAuLoin } from '../props/saintefoy/plantes';
import { buildArbres, buildReleve, buildRues, poseReleve, repeint, retireMurs } from '../props/saintefoy/rues';
import { smallCar } from '../props/saintquentin/voiture';

export const meta = cityMeta('saintefoy');

/** Grand saut du bois dans la descente, plateau de camion de la grande montée, rampe du parking. */
export const RAMPS = [
  { t: between('rue', 'coin', 0.3), lateral: -1.8, halfWidth: 2.3, length: 5.5, height: 1.05, launchUp: 5.5 },
  { t: between('bois2', 'bois3', 0.3), lateral: 0, halfWidth: 3.2, length: 6.5, height: 1.5, launchUp: 6.5 },
  { t: between('village', 'carrefour', 0.3), lateral: 1.8, halfWidth: 2.3, length: 5.5, height: 1, launchUp: 5.5 },
  { t: between('angle', 'fonds', 0.45), lateral: -1.8, halfWidth: 2.3, length: 5.5, height: 1, launchUp: 5.5 },
];
export const PADS: { t: number; lateral: number }[] = [
  { t: between('depart', 'rue', 0.3), lateral: 0 },
  { t: between('rue', 'coin', 0.72), lateral: 1.8 },
  { t: between('terrasse', 'bois1', 0.3), lateral: 0 },
  { t: between('galets', 'lierre', 0.2), lateral: 0 },
  { t: between('lierre', 'village', 0.65), lateral: -1.8 },
  { t: between('village', 'carrefour', 0.55), lateral: -1.8 },
  { t: between('magasin', 'angle', 0.3), lateral: 0 },
  { t: between('fonds', 'depart', 0.25), lateral: 1.8 },
];
export const ITEM_ROWS = [
  { t: between('depart', 'rue', 0.75), count: 4 },
  { t: between('rue', 'coin', 0.55), count: 4 },
  { t: between('grille', 'bassin', 0.45), count: 4 },
  { t: between('bois3', 'bois4', 0.45), count: 4 },
  { t: between('lierre', 'village', 0.25), count: 4 },
  { t: between('village', 'carrefour', 0.8), count: 4 },
  { t: between('entree', 'parking', 0.45), count: 5 },
  { t: between('magasin', 'angle', 0.6), count: 4 },
  { t: between('fonds', 'depart', 0.55), count: 4 },
];
/** Vitesse dans le passage de chantier (gravats tassés). */
export const LANE_SPEED = 0.96;

/** Surface (m²) sous laquelle un triangle de maçonnerie est un détail, dessiné de près seulement. */
const DETAIL_AREA = 1.5;

const GARDENS = [real(-374, -70), real(-327, -28), real(-262, -95), real(-325, -140)];
const WOOD = [real(-345, -66), real(-322, -12), real(-286, 34), real(-246, 92), real(-262, 128), real(-345, 60), real(-404, 62), real(-470, 30), real(-474, -60), real(-400, -90)];

export function* trackSteps(_opts?: TrackCreateOptions): Steps<TrackData> {
  const track = buildTrack({
    name: 'Les hauteurs de Sainte-Foy — Sainte-Foy-lès-Lyon',
    controlPoints: CONTROL_POINTS,
    roadHalfWidth: ROAD_HALF_WIDTH,
    wallHalfWidth: WALL_HALF_WIDTH,
    bank: false,
    embankmentWidth: 0.52,
    groundY: -40,
    groundSize: 1800,
    samples: 860,
    ramps: RAMPS.map((r) => ({ ...r })),
    boostPads: PADS.map((p) => ({ length: 8, halfWidth: 2, ...p })),
    itemBoxRows: ITEM_ROWS.map((r) => ({ ...r })),
    environment: { skyColor: 0xa9cdec, fogColor: 0xd3e2ee, fogNear: 190, fogFar: 620 },
    palette: {
      asphalt: 0x65686d,
      roadLine: 0x65686d,
      curbA: 0x65686d,
      curbB: 0x65686d,
      offroad: 0xa39d90,
      grass: 0x7f9a55,
      wallColors: [0xb9b2a5],
      wallTop: 0xc6c0b4,
      rampA: 0xf2b52b,
      rampB: 0xe6a51f,
      rampSide: 0x22304a,
    },
  });
  yield;
  retireMurs(track);
  const at = (a: Parameters<typeof between>[0], b: Parameters<typeof between>[1], f: number): number => between(a, b, f) * track.spline.length;
  repeint(track, [
    [0, 0x65686d, 0xa9a294],
    [at('coin', 'hangar', 0.3), 0xa9a294, 0x8a9b5d],
    [at('hangar', 'grille', 0.6), 0xd6c9aa, 0xb9b58a],
    [at('terrasse', 'bois1', 0.35), 0x9c8360, 0x8a7350],
    [at('bois4', 'galets', 0.1), 0x6b6d70, 0x9c9686],
    [at('village', 'carrefour', 0.5), 0x606368, 0xb2ab9d],
    [at('chantier', 'entree', 0.9), 0x75767a, 0x8d8e8e],
    [at('magasin', 'angle', 0), 0x7d7c79, 0x92938c],
    [at('magasin', 'angle', 0.85), 0x65686d, 0xa9a294],
  ]);
  yield;
  const town = new Bourg(track.spline, mulberry32(20271));
  yield* town.terrain((x, z, d) => {
    const n = Math.sin(x * 0.11 + z * 0.07) + Math.sin(z * 0.13 - x * 0.05);
    if (inside(x, z, WOOD)) return n > 0.4 ? 0x8e6f48 : n < -0.7 ? 0x7d6b42 : 0x866a45;
    if (d > 150) return n > 0 ? 0x83a05f : 0x7d9a5b;
    return n > 0.6 ? 0x85a258 : n < -0.8 ? 0x7a9852 : 0x7f9c54;
  });
  town.drape(GARDENS, 0.03, 0xd0c4a4);
  buildDepart(town);
  yield* buildDomaine(town);
  yield* buildCommerces(town);
  const releve = poseReleve(town);
  yield* buildReleve(town, releve);
  yield* buildMaisons(town);
  yield* buildRues(town, releve);
  yield* buildAnnexes(town);
  yield* buildArbres(town);
  town.bake(lamp(), town.lamps);
  yield;

  const mat = createMasonryMaterial();
  const [large, small] = yield* town.mass.buildBySize(DETAIL_AREA);
  const mass = new THREE.Mesh(large, mat);
  mass.name = 'saintefoy:masonry';
  const fine = new THREE.Mesh(small, mat);
  fine.name = 'saintefoy:details';
  for (const m of [mass, fine]) m.castShadow = m.receiveShadow = true;
  const flat = createMasonryMaterial();
  flat.polygonOffset = true;
  flat.polygonOffsetFactor = -2;
  flat.polygonOffsetUnits = -2;
  const paint = new THREE.Mesh(town.paint.build(), flat);
  paint.name = 'saintefoy:paint';
  paint.receiveShadow = true;
  const soil = new THREE.Mesh(town.soil.build(), mat);
  soil.name = 'saintefoy:sols';
  soil.receiveShadow = true;
  track.decor.add(mass, fine, paint, soil);
  yield;
  const KINDS = [
    ['bare', arbreNu(), town.bare, 190, 300],
    ['trees', feuillu(), town.trees, 190, 340],
    ['cypress', cypres(), town.cypress, 260, 600],
    ['cedars', cedre(), town.cedars, 260, 600],
    ['cars', smallCar(), town.cars, 75, 260],
  ] as const;
  for (const [name, geo, spots] of KINDS) {
    const m = instances(name, geo, spots.map((o) => ({ ...o, y: o.y ?? town.ground(o.x, o.z) + 0.08 })));
    m.name = `saintefoy:${name}`;
    track.decor.add(m);
  }
  const crowd = new Crowd(mulberry32(17));
  town.people.forEach((p, i) => crowd.add(p.x, town.ground(p.x, p.z) + 0.1, p.z, p.yaw, p.cheer || i % 3 === 0 ? 'cheer' : 'idle'));
  const people = crowd.build('passants:saintefoy');
  track.decor.add(people.mesh);
  track.addUpdater((_dt, time) => people.update(time));
  buildDangers(town, track, mat);
  // vue sur la ville, dans l'axe de la remontée vers le nord-est
  const [lx, lz] = real(330, 620);
  track.decor.add(lyonAuLoin(lx, 8, lz, Math.atan2(lx - real(-240, 150)[0], lz - real(-240, 150)[1])));
  yield;

  // Raccourci : le passage de chantier
  const path = lanePath().map(([x, z], i) => new THREE.Vector3(x, town.laneY(i), z));
  const entry = track.project(path[0]);
  const entryT = entry.t;
  const entryLateral = entry.lateral;
  const exitT = track.project(path[path.length - 1]).t;
  const corridor = installShortcutCorridor(track, { path, halfWidth: LANE.half, entryT, exitT, surface: 'road', grip: 1, speedMult: LANE_SPEED, pads: [] });
  const mouth: THREE.Vector3[] = [];
  for (let u = 0; u < corridor.length; u += 1.5) if (u < 26 || u > corridor.length - 28) mouth.push(corridor.pointAt(u, 0, new THREE.Vector3()));
  carveWalls(track, mouth, LANE.half + 0.5, corridor.baseProject);
  yield;
  installShortcutHints(track, [
    yield* hintSteps(track, { entryT, exitT, side: 'right', entryLateral, pathPoints: path, theme: 'saintefoy', corridor, dirtPath: false, carveWalls: false }),
  ]);
  signpostTracts(track.root);
  yield;

  splitIntoSectors(mass, 215);
  yield;
  const near = (m: THREE.Mesh, reach: number): void => {
    if (m instanceof THREE.InstancedMesh) m.computeBoundingSphere();
    else m.geometry.computeBoundingSphere();
    const { center, radius } = (m instanceof THREE.InstancedMesh ? m : m.geometry).boundingSphere as THREE.Sphere;
    track.decor.add(cullBeyond(m, center.x, center.z, radius + reach));
  };
  for (const m of splitIntoSectors(fine, 125)) near(m, Math.max(70, (m.geometry.boundingSphere?.radius ?? 0) + 20)); // portée encore suffisante réduite de moitié (qualité basse)
  yield;
  for (const [name, , , reach, cell] of KINDS) for (const m of splitInstances(track.root.getObjectByName(`saintefoy:${name}`) as THREE.InstancedMesh, cell)) near(m, reach);
  yield* lightenMeshes(track.root, { structures: 28, terrain: 28, 'saintefoy:masonry': 28, 'saintefoy:details': 28, 'saintefoy:sols': 28, 'saintefoy:paint': Infinity }, ['terrain', 'structures']);
  return track;
}

export function createTrack(opts?: TrackCreateOptions): TrackData {
  return runSteps(trackSteps(opts));
}
