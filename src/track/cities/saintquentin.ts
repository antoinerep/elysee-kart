/**
 * Saint-Quentin : « Le Tour de la basilique », ≈ 1 770 m, plan réel au 0,67.
 *
 * Sens de la course : départ au bout d'une rue de brique, face à la maison jaune, rue Mulot, rue Pompidou, rond-point,
 * boulevard, traversée du parc (stabilisé, pelouses roulables, kiosque contourné), rue du Moulin, rue des Jacobins avec la
 * flèche dans l'axe, rue du Gouvernement, chevet, parking, tour ouest, longue descente vers la rue Albert Thomas, puis la
 * rue du départ. RACCOURCI : tout droit par la place derrière le chevet, puis l'allée du parking, au large de l'édifice.
 *
 * Plan : © contributeurs OpenStreetMap (ODbL). Chaussée élargie à 11,2 m et façades reculées.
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
import { conifer, instances, lamp, leafy, signpostTracts } from '../props/caventou/props';
import { buildBasilique } from '../props/saintquentin/basilique';
import { between, CONTROL_POINTS, LANE, lanePath, ROAD_HALF_WIDTH, WALL_HALF_WIDTH } from '../props/saintquentin/layout';
import { buildMaison } from '../props/saintquentin/maison';
import { buildMobilier } from '../props/saintquentin/mobilier';
import { buildParc, FROM, lantern, openMeadow, platane, TO } from '../props/saintquentin/parc';
import { buildQuartiers } from '../props/saintquentin/quartiers';
import { Ville } from '../props/saintquentin/ville';
import { smallCar } from '../props/saintquentin/voiture';

export const meta = cityMeta('saintquentin');

const inPark = (f: number): number => FROM + (TO - FROM) * f;

/** Butte de terre dans l'allée du parc, camion-plateau de la rue Raspail, rampe de chantier rue Albert Thomas. */
export const RAMPS = [
  { t: inPark(0.27), lateral: 0, halfWidth: 3, length: 6.5, height: 1.1, launchUp: 6 },
  { t: between('raspail', 'serurier', 0.56), lateral: -1.8, halfWidth: 2.3, length: 6, height: 1.15, launchUp: 6 },
  { t: between('richelieu', 'florimond', 0.2), lateral: 1.7, halfWidth: 2.3, length: 5.5, height: 1, launchUp: 5.5 },
];
export const PADS: { t: number; lateral: number }[] = [
  { t: between('mulot', 'pompidou', 0.42), lateral: 0 },
  { t: between('crommelin', 'boulevard', 0.55), lateral: 1.8 },
  { t: inPark(0.1), lateral: 0 },
  { t: between('moulin', 'jacobins', 0.5), lateral: 0 },
  { t: between('gouvernement', 'gouvernementCoude', 0.12), lateral: 0 },
  { t: between('nordet', 'raspail', 0.45), lateral: 0 },
  { t: between('serurier', 'richelieu', 0.55), lateral: 1.8 },
];
export const ITEM_ROWS = [
  { t: between('mulot', 'pompidou', 0.68), count: 4 },
  { t: between('crommelin', 'boulevard', 0.8), count: 4 },
  { t: inPark(0.5), count: 5 },
  { t: between('jacobins', 'jacobinsBas', 0.45), count: 4 },
  { t: between('gouvernement', 'gouvernementCoude', 0.5), count: 4 },
  { t: between('chevalier', 'nordet', 0.75), count: 4 },
  { t: between('raspail', 'serurier', 0.2), count: 4 },
  { t: between('serurier', 'richelieu', 0.2), count: 4 },
  { t: between('depart', 'mulot', 0.35), count: 4 },
];
/** Vitesse dans l'allée du parking (dalles usées). */
export const LANE_SPEED = 0.92;

/** Surface (m²) sous laquelle un triangle de maçonnerie est un détail, dessiné de près seulement. */
const DETAIL_AREA = 1.5;

export function* trackSteps(_opts?: TrackCreateOptions): Steps<TrackData> {
  const track = buildTrack({
    name: 'Saint-Quentin — Le Tour de la basilique',
    controlPoints: CONTROL_POINTS,
    roadHalfWidth: ROAD_HALF_WIDTH,
    wallHalfWidth: WALL_HALF_WIDTH,
    bank: false,
    embankmentWidth: 0.52,
    groundY: -0.06,
    groundSize: 1200,
    samples: 940,
    ramps: RAMPS.map((r) => ({ ...r })),
    boostPads: PADS.map((p) => ({ length: 8, halfWidth: 2, ...p })),
    itemBoxRows: ITEM_ROWS.map((r) => ({ ...r })),
    environment: { skyColor: 0xb5d3ec, fogColor: 0xd6e2ea, fogNear: 170, fogFar: 560 },
    palette: {
      asphalt: 0x62656a,
      roadLine: 0x62656a,
      curbA: 0x62656a,
      curbB: 0x62656a,
      offroad: 0x77756f,
      grass: 0x74766f,
      wallColors: [0xb9b2a5],
      wallTop: 0xc6c0b4,
      rampA: 0xf2b52b,
      rampB: 0xe6a51f,
      rampSide: 0x22304a,
    },
  });
  yield;
  openMeadow(track);
  const town = new Ville(track.spline, mulberry32(20260));
  buildMaison(town);
  buildBasilique(town);
  yield;
  yield* buildQuartiers(town);
  yield* buildParc(town, track);
  yield* buildMobilier(town, track);
  // peu nombreux : fondus dans la maçonnerie, sans appel de dessin
  town.bake(conifer(), town.pines);
  town.bake(lamp(), town.lamps);
  town.bake(lantern(), town.lanterns);
  yield;

  const mat = createMasonryMaterial();
  const [large, small] = yield* town.mass.buildBySize(DETAIL_AREA);
  const mass = new THREE.Mesh(large, mat);
  mass.name = 'saintquentin:masonry';
  // fenêtres, barreaux, grilles : seulement de près (voir la découpe, plus bas)
  const fine = new THREE.Mesh(small, mat);
  fine.name = 'saintquentin:details';
  for (const m of [mass, fine]) m.castShadow = m.receiveShadow = true;
  const flat = createMasonryMaterial();
  flat.polygonOffset = true;
  flat.polygonOffsetFactor = -2;
  flat.polygonOffsetUnits = -2;
  const paint = new THREE.Mesh(town.paint.build(), flat);
  paint.name = 'saintquentin:paint';
  paint.receiveShadow = true;
  const soil = new THREE.Mesh(town.soil.build(), mat);
  soil.name = 'saintquentin:sols';
  soil.receiveShadow = true;
  track.decor.add(mass, fine, paint, soil);
  yield;
  for (const [name, geo, spots] of [['planes', platane(), town.planes], ['trees', leafy(), town.trees], ['cars', smallCar(), town.cars]] as const) {
    const m = instances(name, geo, spots);
    m.name = `saintquentin:${name}`;
    track.decor.add(m);
  }
  const crowd = new Crowd(mulberry32(17));
  // chantier : le premier s'active, les autres regardent
  town.people.forEach((p, i) => crowd.add(p.x, 0, p.z, p.yaw, i === 0 || (i >= town.workers && i % 3) ? 'cheer' : 'idle'));
  const people = crowd.build('passants:saintquentin');
  track.decor.add(people.mesh);
  track.addUpdater((_dt, time) => people.update(time));

  // Raccourci : la place derrière le chevet, puis l'allée du parking
  const path = lanePath().map(([x, z]) => new THREE.Vector3(x, 0, z));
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
    yield* hintSteps(track, { entryT, exitT, side: 'right', entryLateral, pathPoints: path, theme: 'saintquentin', corridor, dirtPath: false, carveWalls: false }),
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
  for (const m of splitIntoSectors(fine, 130)) near(m, 70);
  yield;
  for (const [name, reach, cell] of [['cars', 60, 170], ['trees', 150, 260], ['planes', 240, 120]] as const)
    for (const m of splitInstances(track.root.getObjectByName(`saintquentin:${name}`) as THREE.InstancedMesh, cell)) near(m, reach);
  yield* lightenMeshes(track.root, { structures: 28, terrain: 28, 'saintquentin:masonry': 28, 'saintquentin:details': 28, 'saintquentin:paint': Infinity }, ['terrain', 'structures']);
  return track;
}

export function createTrack(opts?: TrackCreateOptions): TrackData {
  return runSteps(trackSteps(opts));
}
