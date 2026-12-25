/**
 * Stadtpark (Hambourg) : « Tour du planétarium », ≈ 1 335 m.
 *
 * Sens de la course : départ dans l'Ohlsdorfer Straße devant l'immeuble gris, carrefour de la Himmelstraße, Linnering
 * pavé et son pavillon, allée du bois, tour du planétarium, marches du bassin (saut), grand axe aller et retour, bois,
 * Ulmenstraße. RACCOURCI : le sentier du bois, qui coupe le virage de la pataugeoire.
 *
 * Variante `oldtimer` (DESIGN §7.0.0 octies) : « Course d'anciennes », `props/stadtpark/oldtimer*.ts`. Tracé, sol et
 * éléments de jeu identiques ; seul le décor change.
 *
 * Plan : © contributeurs OpenStreetMap (ODbL), parc raccourci d'environ moitié (props/stadtpark/layout.ts).
 */
import * as THREE from 'three';
import type { TrackCreateOptions, TrackData } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { buildTrack, mulberry32, type BuiltTrack } from '../TrackBuilder';
import { buildShortcutHints, carveWalls, installShortcutCorridor, installShortcutHints } from '../shortcutHints';
import { Crowd } from '../props/common/crowd';
import { lightenMeshes } from '../props/common/compact';
import { splitInstances } from '../props/common/sectors';
import { createMasonryMaterial, type Mass } from '../props/caventou/kit';
import { instances, lamp, parkedCar, signpostTracts, type Spot } from '../props/caventou/props';
import { CONTROL_POINTS, LANE_HALF, lanePath, ROAD_HALF_WIDTH, WALL_HALF_WIDTH } from '../props/stadtpark/layout';
import { buildSky, HAZE } from '../props/stadtpark/horizon';
import { buildLake } from '../props/stadtpark/lake';
import { buildPark, ground } from '../props/stadtpark/park';
import { addOldtimer, OLDTIMER_LIGHT, type OldtimerInfo } from '../props/stadtpark/oldtimer';
import { buildPlanetarium } from '../props/stadtpark/planetarium';
import { beech, bench, blobMesh, shrub, woodTree } from '../props/stadtpark/props';
import { Site } from '../props/stadtpark/site';
import { buildStreets } from '../props/stadtpark/streets';
import { thinTrack } from '../props/stadtpark/thin';

export const meta = cityMeta('stadtpark');

/** Saut en haut des marches du bassin. */
export const STADTPARK_RAMPS = [{ t: 0.3475, lateral: 0, halfWidth: 2.6, length: 5, height: 0.8, launchUp: 6 }];
export const STADTPARK_PADS = [
  { t: 0.421, lateral: 0 },
  { t: 0.571, lateral: 0 },
  { t: 0.925, lateral: 0 },
];
export const STADTPARK_ITEM_ROWS = [
  { t: 0.06, count: 4 },
  { t: 0.216, count: 4 },
  { t: 0.446, count: 4 },
  { t: 0.601, count: 4 },
  { t: 0.846, count: 4 },
];

/** Objets peu nombreux fondus dans la maçonnerie : aucun appel de dessin de plus. */
function bake(mass: Mass, geo: THREE.BufferGeometry, spots: readonly Spot[]): void {
  const m = new THREE.Matrix4();
  for (const o of spots) mass.addColored(geo, m.makeRotationY(o.yaw ?? 0).setPosition(o.x, o.y ?? 0, o.z));
  geo.dispose();
}

/** Stadtpark ; `oldtimer` : ce que la variante a posé (tests). */
export type StadtparkTrack = BuiltTrack & { oldtimer?: OldtimerInfo };

export function createTrack(opts?: TrackCreateOptions): TrackData {
  const fete = opts?.variant === 'oldtimer';
  const track: StadtparkTrack = buildTrack({
    name: fete ? 'Stadtpark — Course d’anciennes' : 'Stadtpark — Tour du planétarium',
    controlPoints: CONTROL_POINTS,
    roadHalfWidth: ROAD_HALF_WIDTH,
    wallHalfWidth: WALL_HALF_WIDTH,
    bank: false,
    embankmentWidth: 5,
    groundY: -0.06,
    groundSize: 1300,
    ramps: STADTPARK_RAMPS.map((r) => ({ ...r })),
    boostPads: STADTPARK_PADS.map((p) => ({ ...p, length: 8, halfWidth: 2 })),
    itemBoxRows: STADTPARK_ITEM_ROWS.map((r) => ({ ...r })),
    environment: { skyColor: 0xc3cfd8, fogColor: HAZE, fogNear: 170, fogFar: 620, light: fete ? OLDTIMER_LIGHT : { sunColor: 0xfdf3e2, sunIntensity: 2.25, hemiSky: 0xdce7ef, hemiGround: 0x6d6a55, hemiIntensity: 1.6 } },
    palette: { rampA: 0xd9cdb0, rampB: 0xc2b290, rampSide: 0x857a66 },
  });

  const site = new Site(track.spline, mulberry32(22299), fete);
  ground(site, track);
  buildStreets(site);
  site.rand = mulberry32(2437881389); // suite propre au parc : retoucher les rues ne déplace plus un seul arbre
  buildPark(site);
  const lake = buildLake(site, track);
  const sign = buildPlanetarium(site);
  if (sign) track.decor.add(sign);
  bake(site.mass, lamp(), site.lamps);
  bake(site.mass, bench(), site.benches);
  track.decor.add(buildSky(250, -10));

  const mat = createMasonryMaterial();
  const mass = new THREE.Mesh(site.mass.build(), mat);
  mass.name = 'stadtpark:masonry';
  mass.castShadow = true;
  mass.receiveShadow = true;
  track.decor.add(mass);
  // sol lointain, d'un seul tenant (le découper en plages ne servirait à rien) ; bateaux et pique-niques : retirés en mode allégé
  for (const [name, m] of [['plaine', lake.plain], ['bateaux', lake.extras]] as const) {
    const o = new THREE.Mesh(m.build(), mat);
    o.name = `stadtpark:${name}`;
    o.receiveShadow = true;
    track.decor.add(o);
  }
  const flat = createMasonryMaterial();
  flat.polygonOffset = true;
  flat.polygonOffsetFactor = -1;
  flat.polygonOffsetUnits = -1;
  const paint = new THREE.Mesh(site.paint.build(), flat);
  paint.name = 'stadtpark:paint';
  paint.receiveShadow = true;
  track.decor.add(paint);
  const put = (name: string, geo: THREE.BufferGeometry, spots: Parameters<typeof instances>[2], shadow = true): THREE.InstancedMesh => {
    const m = instances(name, geo, spots, shadow);
    m.name = `stadtpark:${name}`;
    track.decor.add(m);
    return m;
  };
  const trees = put('trees', beech(), site.trees);
  const wood = put('wood', woodTree(), site.wood, false); // à plus de 17 m : hors de la petite zone d'ombre, ou presque
  put('shrubs', shrub(), site.shrubs, false);
  const blobs = blobMesh(site.blobs);
  track.decor.add(blobs);
  if (!fete) {
    // la course d'anciennes a ses propres voitures et son public
    put('cars', parkedCar(), site.cars);
    const crowd = new Crowd(mulberry32(35));
    site.people.forEach((p) => crowd.add(p.x, p.y, p.z, p.yaw, 'idle'));
    const people = crowd.build('passants:stadtpark');
    track.decor.add(people.mesh);
    track.addUpdater((_dt, time) => people.update(time));
  }

  // Raccourci : sentier du bois
  const path = lanePath().map(([x, z]) => new THREE.Vector3(x, 0, z));
  const { t: entryT, lateral: entryLateral } = track.project(path[0]);
  const exitT = track.project(path[path.length - 1]).t;
  const corridor = installShortcutCorridor(track, { path, halfWidth: LANE_HALF, entryT, exitT, speedMult: 0.93, pads: [{ u0: 46 }, { u0: 92 }] });
  const mouth: THREE.Vector3[] = [];
  for (let u = 0; u < corridor.length; u += 1.5) if (u < 26 || u > corridor.length - 40) mouth.push(corridor.pointAt(u, 0, new THREE.Vector3()));
  carveWalls(track, mouth, LANE_HALF + 0.4, corridor.baseProject);
  installShortcutHints(track, [
    buildShortcutHints(track, { entryT, exitT, side: 'right', entryLateral, pathPoints: path, theme: 'stadtpark', corridor, dirtPath: true, dirtWidth: 2 * LANE_HALF, pathColors: [0x9a7348, 0xa67d50], carveWalls: false }),
  ]);
  signpostTracts(track.root);

  thinTrack(track.root);
  splitInstances(trees, 260);
  splitInstances(wood, 260);
  splitInstances(blobs, 420);
  lightenMeshes(track.root, { structures: 40, terrain: 40, 'stadtpark:masonry': 34, 'stadtpark:paint': Infinity, 'stadtpark:bateaux': Infinity }, ['terrain', 'structures', 'stadtpark:masonry']);
  if (fete) {
    track.variant = 'oldtimer';
    track.oldtimer = addOldtimer(track, site);
  }
  return track;
}
