/**
 * Caventou (Lille-Sud) : « Tour du quartier », ≈ 572 m, plan réel à l'échelle 1 (docs/lieux-3.md §1).
 *
 * Sens de la course : départ rue Caventou, face au square et à son mur de lierre ; portail au bout du mur, passage sous
 * l'arche d'escalade, demi-tour autour des jeux, sortie sur Berthelot, église Saint-Philibert, rue Michel-Ange, rue
 * Abélard, retour. RACCOURCI : rue Le Fort, bien plus courte, mais en zone 30.
 *
 * Variante `ecole` (DESIGN §7.0.0 octies) : « Sortie d'école », purement visuelle (props/caventou/ecole*.ts).
 *
 * Plan : © contributeurs OpenStreetMap (ODbL). Chaussée élargie à 11,2 m et façades reculées (props/caventou/layout.ts).
 */
import * as THREE from 'three';
import type { TrackCreateOptions, TrackData } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { buildTrack, mulberry32, type BuiltTrack } from '../TrackBuilder';
import { buildShortcutHints, carveWalls, installShortcutCorridor, installShortcutHints } from '../shortcutHints';
import { Crowd } from '../props/common/crowd';
import { lightenMeshes } from '../props/common/compact';
import { splitInstances, splitIntoSectors } from '../props/common/sectors';
import { addEcole, ECOLE_ENVIRONMENT, type EcoleInfo } from '../props/caventou/ecole';
import { createMasonryMaterial } from '../props/caventou/kit';
import { CONTROL_POINTS, LANE, LANE_SPEED, lanePath, ROAD_HALF_WIDTH, WALL_HALF_WIDTH } from '../props/caventou/layout';
import { barePlane, bollard, conifer, instances, lamp, parkedCar, signpostTracts } from '../props/caventou/props';
import { buildSquare } from '../props/caventou/square';
import { buildStreets } from '../props/caventou/streets';
import { Town } from '../props/caventou/town';

export const meta = cityMeta('caventou');

export const CAVENTOU_RAMPS = [{ t: 0.118, lateral: 2.6, halfWidth: 2.2, length: 5, height: 0.85, launchUp: 5 }];
export const CAVENTOU_PADS = [
  { t: 0.49, lateral: 0 },
  { t: 0.74, lateral: 0 },
];
export const CAVENTOU_ITEM_ROWS = [
  { t: 0.045, count: 4 },
  { t: 0.375, count: 4 },
  { t: 0.57, count: 4 },
  { t: 0.81, count: 4 },
];

/** Circuit construit ; `ecole` : mesures du décor de « Sortie d'école ». */
export type CaventouTrack = BuiltTrack & { ecole?: EcoleInfo };

export function createTrack(opts?: TrackCreateOptions): TrackData {
  const fete = opts?.variant === 'ecole';
  const track: CaventouTrack = buildTrack({
    name: fete ? 'Caventou — Sortie d’école' : 'Caventou — Tour du quartier',
    controlPoints: CONTROL_POINTS,
    roadHalfWidth: ROAD_HALF_WIDTH,
    wallHalfWidth: WALL_HALF_WIDTH,
    bank: false,
    embankmentWidth: 0.52,
    groundY: -0.06,
    groundSize: 900,
    ramps: CAVENTOU_RAMPS.map((r) => ({ ...r })),
    boostPads: CAVENTOU_PADS.map((p) => ({ ...p, length: 8, halfWidth: 2 })),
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

  const town = new Town(track.spline, mulberry32(59000));
  town.ecole = fete;
  buildStreets(town);
  buildSquare(town, track);
  if (fete) {
    track.variant = 'ecole';
    track.ecole = addEcole(town, track);
  }
  // peu nombreux : fondus dans la maçonnerie, sans appel de dessin
  town.bake(conifer(), town.conifers);
  town.bake(bollard(), town.bollards);
  town.bake(lamp(), town.lamps);

  const mat = createMasonryMaterial();
  const mass = new THREE.Mesh(town.mass.build(), mat);
  mass.name = 'caventou:masonry';
  mass.castShadow = true;
  mass.receiveShadow = true;
  track.decor.add(mass);
  const flat = createMasonryMaterial();
  flat.polygonOffset = true;
  flat.polygonOffsetFactor = -2;
  flat.polygonOffsetUnits = -2;
  const paint = new THREE.Mesh(town.paint.build(), flat);
  paint.name = 'caventou:paint';
  paint.receiveShadow = true;
  track.decor.add(paint, town.signs.build());
  track.decor.add(
    instances('planes', barePlane(), town.planes),
    instances('cars', parkedCar(), town.cars),
  );
  const crowd = new Crowd(mulberry32(17));
  town.people.forEach((p, i) => crowd.add(p.x, 0, p.z, p.yaw, i % 3 ? 'cheer' : 'idle'));
  const people = crowd.build('passants:caventou');
  track.decor.add(people.mesh);
  track.addUpdater((_dt, time) => people.update(time));

  // Raccourci : rue Le Fort
  const path = lanePath().map(([x, z]) => new THREE.Vector3(x, 0, z));
  const entry = track.project(path[0]);
  const entryT = entry.t;
  const entryLateral = entry.lateral;
  const exitT = track.project(path[path.length - 1]).t;
  const corridor = installShortcutCorridor(track, { path, halfWidth: LANE.half, entryT, exitT, surface: 'road', grip: 1, speedMult: LANE_SPEED });
  const mouth: THREE.Vector3[] = [];
  for (let u = 0; u < corridor.length; u += 1.5) if (u < 24 || u > corridor.length - 26) mouth.push(corridor.pointAt(u, 0, new THREE.Vector3()));
  carveWalls(track, mouth, LANE.half + 0.5, corridor.baseProject);
  installShortcutHints(track, [
    buildShortcutHints(track, { entryT, exitT, side: 'left', entryLateral, pathPoints: path, theme: 'caventou', corridor, dirtPath: false, carveWalls: false }),
  ]);

  signpostTracts(track.root);

  splitIntoSectors(mass, 95);
  if (fete) {
    // la fête ajoute du monde : platanes et voitures hors champ ne sont plus dessinés
    for (const name of ['caventou:planes', 'caventou:cars']) splitInstances(track.root.getObjectByName(name) as THREE.InstancedMesh, 60);
  }
  lightenMeshes(track.root, { structures: 28, terrain: 28, 'caventou:masonry': 28, 'caventou:paint': Infinity }, ['terrain', 'structures']);
  return track;
}
