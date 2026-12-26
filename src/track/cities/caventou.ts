/**
 * Caventou (Lille-Sud) : « Tour du quartier », ≈ 1 900 m, plan réel à l'échelle 1.
 *
 * Sens de la course : rue Caventou, square (portail, arche d'escalade, demi-tour autour des jeux), rue Le Fort, rue
 * Abélard, rue Michel-Ange, rue Berthelot, parking de la grande barre, passage sous l'immeuble (inventé), rue d'Arsonval
 * entre la barre et l'école, rue Louis Spriet, voie ferrée (deux passages à niveau inventés, la voie voisine reste en
 * service), voie de service, retour par la rue Abélard devant la maison à la fresque. RACCOURCI : une allée entre deux
 * immeubles de la rue Berthelot, jusqu'au parking.
 *
 * Variante `ecole` (DESIGN §7.0.0 octies) : « Sortie d'école », purement visuelle (props/caventou/ecole*.ts).
 *
 * Plan : © contributeurs OpenStreetMap (ODbL). Chaussée élargie à 11,2 m et façades reculées (props/caventou/layout.ts).
 */
import * as THREE from 'three';
import type { TrackCreateOptions, TrackData } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { buildTrack, mulberry32, type BuiltTrack } from '../TrackBuilder';
import { hintSteps, carveWalls, installShortcutCorridor, installShortcutHints } from '../shortcutHints';
import { Crowd } from '../props/common/crowd';
import { lightenMeshes } from '../props/common/compact';
import { cullBeyond, splitInstances, splitIntoSectors } from '../props/common/sectors';
import { addEcole, ECOLE_ENVIRONMENT, type EcoleInfo } from '../props/caventou/ecole';
import { buildBarre } from '../props/caventou/barre';
import { Murals } from '../props/caventou/fresque';
import { createMasonryMaterial, Mass } from '../props/caventou/kit';
import { ars, ARS_LAT, CONTROL_POINTS, LANE, LANE_SPEED, lanePath, LENGTH, ROAD_HALF_WIDTH, tAt, WALL_HALF_WIDTH } from '../props/caventou/layout';
import { buildCrossings } from '../props/caventou/crossings';
import { buildSite, SITE_COINS, SITE_PADS, SITE_RAMPS } from '../props/caventou/chantier';
import { paintMaison } from '../props/caventou/maison';
import { buildManif } from '../props/caventou/manif';
import { barePlane, bollard, conifer, instances, lamp, leafy, parkedCar, signpostTracts } from '../props/caventou/props';
import { buildRail } from '../props/caventou/rail';
import { buildCollege } from '../props/caventou/college';
import { buildSchool } from '../props/caventou/school';
import { buildSpriet } from '../props/caventou/spriet';
import { buildSquare } from '../props/caventou/square';
import { buildStreets } from '../props/caventou/streets';
import { createClock } from '../props/paris/manifFigures';
import { Train } from '../props/caventou/train';
import { STREET, Town } from '../props/caventou/town';
import { runSteps, type Steps } from '../../core/steps';

export const meta = cityMeta('caventou');

export const CAVENTOU_RAMPS = [
  { t: 67.5 / LENGTH, lateral: 2.6, halfWidth: 2.2, length: 5, height: 0.85, launchUp: 5 },
  ...SITE_RAMPS,
];
export const CAVENTOU_PADS: { t: number; lateral: number; length?: number; halfWidth?: number }[] = [
  { t: tAt(STREET.abelard.at(95)), lateral: 0 },
  { t: tAt(STREET.michel.at(70)), lateral: 0 },
  { t: tAt(STREET.berthelotFar.at(66)), lateral: 0 },
  { t: tAt(ars(28, -43)), lateral: 0 },
  { t: tAt(STREET.spriet.at(80)), lateral: 0 },
  ...SITE_PADS,
];
export const CAVENTOU_ITEM_ROWS = [
  { t: 25.7 / LENGTH, count: 4 },
  { t: tAt(STREET.leFort.at(62)), count: 4 },
  { t: tAt(STREET.michel.at(28)), count: 4 },
  { t: tAt(STREET.berthelotFar.at(98)), count: 4 },
  { t: tAt(ars(44, -43)), count: 4 },
  { t: tAt(ars(98, ARS_LAT)), count: 4 },
  { t: tAt(STREET.spriet.at(128)), count: 4 },
  { t: 1345 / LENGTH, count: 4 },
  { t: tAt(STREET.rail.at(205)), count: 4 },
  { t: tAt([-90, -62]), count: 4 },
];

/** Surface (m²) sous laquelle un triangle de maçonnerie est un détail, dessiné de près seulement. */
const DETAIL_AREA = 1.5;

/** Circuit construit ; `ecole` : mesures du décor de « Sortie d'école ». */
export type CaventouTrack = BuiltTrack & { ecole?: EcoleInfo };

export function* trackSteps(opts?: TrackCreateOptions): Steps<TrackData> {
  const fete = opts?.variant === 'ecole';
  const track: CaventouTrack = buildTrack({
    name: fete ? 'Caventou — Sortie d’école' : 'Caventou — Tour du quartier',
    controlPoints: CONTROL_POINTS,
    roadHalfWidth: ROAD_HALF_WIDTH,
    wallHalfWidth: WALL_HALF_WIDTH,
    bank: false,
    embankmentWidth: 0.52,
    groundY: -0.06,
    groundSize: 1100,
    ramps: CAVENTOU_RAMPS.map((r) => ({ ...r })),
    boostPads: CAVENTOU_PADS.map((p) => ({ length: 8, halfWidth: 2, ...p })),
    airCoins: SITE_COINS,
    itemBoxRows: CAVENTOU_ITEM_ROWS.map((r) => ({ ...r })),
    environment: fete ? ECOLE_ENVIRONMENT : { skyColor: 0xc9d6e2, fogColor: 0xd9dfe4, fogNear: 150, fogFar: 520 },
    palette: {
      asphalt: 0x62656a,
      roadLine: 0x62656a,
      curbA: 0x62656a,
      curbB: 0x62656a,
      offroad: 0x5a5c60,
      grass: 0x66686a,
      wallColors: [0xb9b2a5],
      wallTop: 0xc6c0b4,
      rampA: 0xf2b52b,
      rampB: 0xe6a51f,
      rampSide: 0x22304a,
    },
  });
  yield;

  const town = new Town(track.spline, mulberry32(59000));
  yield* buildStreets(town);
  yield* buildSquare(town, track);
  const art = new Murals();
  const lights = new Mass();
  yield;
  buildSpriet(town);
  yield;
  buildBarre(town, art, lights, track.root);
  buildSchool(town, art);
  yield;
  buildCollege(town);
  yield;
  const { ride, lamps } = yield* buildRail(town, track, art);
  paintMaison(town, art);
  yield;
  buildCrossings(town, track);
  yield;
  const clock = createClock();
  if (!fete) buildManif(town, track, art, clock);
  if (fete) {
    track.variant = 'ecole';
    track.ecole = yield* addEcole(town, track);
  }
  // train : même horloge que le décor animé de la variante
  const train = new Train(lamps, [ride.s0, ride.s1]);
  track.decor.add(train.mesh, lamps);
  const show = track.updateShow;
  track.updateShow = (raceTime, leadLaps, laps) => {
    show?.(raceTime, leadLaps, laps);
    train.show(raceTime);
  };
  // peu nombreux : fondus dans la maçonnerie, sans appel de dessin
  town.bake(conifer(), town.conifers);
  town.bake(bollard(), town.bollards);
  town.bake(lamp(), town.lamps);

  const mat = createMasonryMaterial();
  yield;
  const [large, small] = yield* town.mass.buildBySize(DETAIL_AREA);
  const mass = new THREE.Mesh(large, mat);
  mass.name = 'caventou:masonry';
  // fenêtres, barreaux, herbes : seulement de près (voir la découpe, plus bas)
  const fine = new THREE.Mesh(small, mat);
  fine.name = 'caventou:details';
  for (const m of [mass, fine]) m.castShadow = m.receiveShadow = true;
  // flèches du chantier : au-dessus des rails et des traverses peints
  const siteMat = createMasonryMaterial();
  siteMat.polygonOffset = true;
  siteMat.polygonOffsetFactor = -4;
  siteMat.polygonOffsetUnits = -4;
  track.decor.add(mass, fine, buildSite(track, siteMat));
  const flat = createMasonryMaterial();
  flat.polygonOffset = true;
  flat.polygonOffsetFactor = -2;
  flat.polygonOffsetUnits = -2;
  const paint = new THREE.Mesh(town.paint.build(), flat);
  paint.name = 'caventou:paint';
  paint.receiveShadow = true;
  const glow = new THREE.Mesh(lights.build(), new THREE.MeshBasicMaterial({ vertexColors: true }));
  yield;
  glow.name = 'caventou:lights';
  // qualité basse (ombres coupées) : manif et pancartes figées
  let lively = true;
  const murals = art.build(clock);
  murals.onBeforeRender = (renderer) => {
    lively = renderer.shadowMap.enabled;
    clock.uCalm.value = lively ? 1 : 0;
  };
  track.addUpdater((_dt, time) => {
    if (lively) clock.uT.value = time;
  });
  yield;
  track.decor.add(paint, town.signs.build(), murals, glow);
  track.decor.add(
    instances('planes', barePlane(), town.planes),
    instances('cars', parkedCar(), town.cars),
    instances('trees', leafy(), town.trees),
  );
  const crowd = new Crowd(mulberry32(17));
  town.people.forEach((p, i) => crowd.add(p.x, 0, p.z, p.yaw, i % 3 ? 'cheer' : 'idle'));
  const people = crowd.build('passants:caventou');
  track.decor.add(people.mesh);
  track.addUpdater((_dt, time) => people.update(time));

  // Raccourci : l'allée entre deux immeubles de la rue Berthelot
  const path = lanePath().map(([x, z]) => new THREE.Vector3(x, 0, z));
  const entry = track.project(path[0]);
  const entryT = entry.t;
  const entryLateral = entry.lateral;
  const exitT = track.project(path[path.length - 1]).t;
  const corridor = installShortcutCorridor(track, { path, halfWidth: LANE.half, entryT, exitT, surface: 'road', grip: 1, speedMult: LANE_SPEED, pads: [{ u0: 18 }] });
  const mouth: THREE.Vector3[] = [];
  for (let u = 0; u < corridor.length; u += 1.5) if (u < 24 || u > corridor.length - 26) mouth.push(corridor.pointAt(u, 0, new THREE.Vector3()));
  carveWalls(track, mouth, LANE.half + 0.5, corridor.baseProject);
  yield;
  installShortcutHints(track, [
    (yield* hintSteps(track, { entryT, exitT, side: 'right', entryLateral, pathPoints: path, theme: 'caventou', corridor, dirtPath: false, carveWalls: false })),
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
  for (const m of splitIntoSectors(fine, 120)) near(m, 75);
  yield;
  for (const [name, reach, cell] of [['cars', 60, 120], ['planes', 90, 80], ['trees', 170, 230]] as const) for (const m of splitInstances(track.root.getObjectByName(`caventou:${name}`) as THREE.InstancedMesh, cell)) near(m, reach);
  yield* lightenMeshes(track.root, { structures: 28, terrain: 28, 'caventou:masonry': 28, 'caventou:details': 28, 'caventou:chantier:obstacles': 28, 'caventou:paint': Infinity }, ['terrain', 'structures']);
  return track;
}

export function createTrack(opts?: TrackCreateOptions): TrackData {
  return runSteps(trackSteps(opts));
}
