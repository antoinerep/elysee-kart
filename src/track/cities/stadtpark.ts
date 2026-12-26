/**
 * Stadtpark (Hambourg) : « Tour du planétarium », ≈ 2 800 m, tout sur de vraies rues relevées en vues de rue.
 *
 * Sens de la course : Ohlsdorfer Straße vers le sud-ouest, place pavée et immeuble courbe, Alsterdorfer Straße,
 * Himmelstraße pavée, Ohlsdorfer nord et lisière du parc, Jahnring, Otto-Wels-Straße à travers la forêt, allées du grand axe
 * et tour du planétarium (marches : saut), Otto-Wels sud, carrefour, Südring, Grasweg, Ulmenstraße, retour à la fourche.
 * RACCOURCI : un vrai sentier du parc, de l'allée sud à l'Otto-Wels-Straße.
 *
 * Variante `oldtimer` (DESIGN §7.0.0 octies) : « Course d'anciennes », `props/stadtpark/oldtimer*.ts`. Tracé, sol et
 * éléments de jeu identiques ; seul le décor change.
 *
 * Plan : © contributeurs OpenStreetMap (ODbL), ville à 75 %, parc à 50 % (props/stadtpark/layout.ts).
 */
import * as THREE from 'three';
import type { TrackCreateOptions, TrackData } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { buildTrack, mulberry32, type BuiltTrack } from '../TrackBuilder';
import { hintSteps, carveWalls, installShortcutCorridor, installShortcutHints } from '../shortcutHints';
import { Crowd } from '../props/common/crowd';
import { lightenMeshes } from '../props/common/compact';
import { cullBeyond, splitInstances, splitIntoSectors } from '../props/common/sectors';
import { createMasonryMaterial, type Mass } from '../props/caventou/kit';
import { instances, lamp, parkedCar, signpostTracts, type Spot } from '../props/caventou/props';
import { ALLEY, CONTROL_POINTS, LANE_HALF, lanePath, park, ROAD_HALF_WIDTH, tAt, WALL_HALF_WIDTH } from '../props/stadtpark/layout';
import { buildSky, HAZE } from '../props/stadtpark/horizon';
import { buildPark, ground } from '../props/stadtpark/park';
import { addOldtimer, OLDTIMER_LIGHT, type OldtimerInfo } from '../props/stadtpark/oldtimer';
import { buildPlanetarium } from '../props/stadtpark/planetarium';
import { beech, bench, blobMesh, shrub, woodTree, withFar } from '../props/stadtpark/props';
import { Site, SOUTH, ULMEN } from '../props/stadtpark/site';
import { buildStreets } from '../props/stadtpark/streets';
import { thinTrack } from '../props/stadtpark/thin';
import { addCrotte, type CrotteSpot } from '../props/common/crotte';
import { runSteps, type Steps } from '../../core/steps';

/** Crotte géante signature : sur la grande pelouse, au bord de l’allée. */
const CROTTE: CrotteSpot = { x: 332, y: 0, z: -42, face: [380, -34], size: 14, light: true };

export const meta = cityMeta('stadtpark');

/** Sauts : rampe posée sur le Jahnring, marches du bassin, rampe de l'Otto-Wels sud. */
export const STADTPARK_RAMPS = [
  { t: tAt([330, -222.4]), lateral: 0, halfWidth: 2.4, length: 5, height: 0.7, launchUp: 5 },
  { t: tAt(park(6.8, -38)), lateral: 0, halfWidth: 2.6, length: 5, height: 0.8, launchUp: 6 },
  { t: tAt([436, 212.5]), lateral: 0, halfWidth: 2.4, length: 5, height: 0.7, launchUp: 4.6 },
];
export const STADTPARK_PADS = [
  { t: tAt(SOUTH.at(104)), lateral: 0 }, // fin de l'Ohlsdorfer Straße
  { t: tAt([-160, -30.4]), lateral: 0 }, // Himmelstraße
  { t: tAt([111, -139]), lateral: 0 }, // vers le Jahnring
  { t: tAt([422, -188]), lateral: 0 }, // forêt
  { t: tAt(park(120, ALLEY)), lateral: 0 },
  { t: tAt(park(134, -ALLEY)), lateral: 0 },
  { t: tAt([270, 238.6]), lateral: 0 }, // Grasweg
  { t: tAt(ULMEN.at(0)), lateral: 0 },
];
export const STADTPARK_ITEM_ROWS = [
  { t: tAt(SOUTH.at(82)), count: 4 },
  { t: tAt([-196, 62]), count: 4 },
  { t: tAt([-70, -42.4]), count: 4 },
  { t: tAt([70, -96]), count: 4 },
  { t: tAt([270, -216.3]), count: 4 },
  { t: tAt([441, -120]), count: 4 },
  { t: tAt(park(80, ALLEY)), count: 4 },
  { t: tAt(park(84, -ALLEY)), count: 4 },
  { t: tAt([403.2, 105]), count: 4 },
  { t: tAt([370, 273]), count: 4 },
  { t: tAt([170, 264]), count: 4 },
  { t: tAt([38, 175]), count: 4 },
];
/** Vitesse sur le sentier, réglée pour gagner un peu plus d’une seconde. */
const LANE_SPEED = 0.98;
/** Fenêtres et menus détails (aire d'une face, m²) : dessinés seulement à l'approche. */
const DETAIL_AREA = 1.5;

/** Objets peu nombreux fondus dans la maçonnerie : aucun appel de dessin de plus. */
function bake(mass: Mass, geo: THREE.BufferGeometry, spots: readonly Spot[]): void {
  const m = new THREE.Matrix4();
  for (const o of spots) mass.addColored(geo, m.makeRotationY(o.yaw ?? 0).setPosition(o.x, o.y ?? 0, o.z));
  geo.dispose();
}

/**
 * Retire les menus détails que personne ne voit en course : ceux qui tournent le dos à toute la piste et au sentier, et ceux
 * qui restent trop petits à l'écran depuis le point le plus proche (`fine` : surface divisée par le carré de la distance,
 * un peu plus sévère en ville, où les façades cachent les arrière-plans).
 */
function* facingTrack(geo: THREE.BufferGeometry, track: BuiltTrack, lane: ReadonlyArray<readonly [number, number]>, fine: number): Steps<THREE.BufferGeometry> {
  const CELL = 40;
  const TOWN_EAST = 56; // lisière du parc
  const REACH = 3; // cases explorées de chaque côté, soit 120 m au moins
  const eyes = new Map<number, number[]>();
  const key = (x: number, z: number): number => (Math.floor(x / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512;
  const see = (x: number, y: number, z: number): void => {
    const k = key(x, z);
    const list = eyes.get(k);
    if (list) list.push(x, y, z);
    else eyes.set(k, [x, y, z]);
  };
  const [p, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let s = 0; s < track.length; s += 9) {
    track.spline.frameAt(s, p, t, r);
    for (const l of [-WALL_HALF_WIDTH, WALL_HALF_WIDTH]) for (const y of [1, 9]) see(p.x + r.x * l, y, p.z + r.z * l);
  }
  for (const [x, z] of lane) for (const y of [1, 7]) see(x, y, z);
  const src = geo.index ? geo.toNonIndexed() : geo;
  const pos = src.getAttribute('position');
  const [a, b, c, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const seen = (): boolean => {
    const far = n.length() / 2 / (a.x < TOWN_EAST ? fine * 2 : fine);
    for (let i = -REACH; i <= REACH; i++) for (let j = -REACH; j <= REACH; j++) {
      const list = eyes.get(key(a.x + i * CELL, a.z + j * CELL));
      if (list) for (let k = 0; k < list.length; k += 3) {
        const [x, y, z] = [list[k] - a.x, list[k + 1] - a.y, list[k + 2] - a.z];
        if (x * n.x + y * n.y + z * n.z > 0 && x * x + y * y + z * z < far) return true;
      }
    }
    return false;
  };
  yield;
  const keep: number[] = [];
  for (let i = 0; i + 2 < pos.count; i += 3) {
    if (i % 24576 === 24573) yield;
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1).sub(a);
    c.fromBufferAttribute(pos, i + 2).sub(a);
    n.crossVectors(b, c);
    if (seen()) keep.push(i, i + 1, i + 2);
  }
  const out = new THREE.BufferGeometry();
  yield;
  for (const [name, attr] of Object.entries(src.attributes)) {
    const size = attr.itemSize;
    const from = attr.array;
    const to = new (from.constructor as new (n: number) => typeof from)(keep.length * size);
    keep.forEach((v, i) => { for (let k = 0; k < size; k++) to[i * size + k] = from[v * size + k]; });
    out.setAttribute(name, new THREE.BufferAttribute(to, size, attr.normalized));
  }
  return out;
}

/** Stadtpark ; `oldtimer` : ce que la variante a posé (tests). */
export type StadtparkTrack = BuiltTrack & { oldtimer?: OldtimerInfo };

export function* trackSteps(opts?: TrackCreateOptions): Steps<TrackData> {
  const fete = opts?.variant === 'oldtimer';
  const track: StadtparkTrack = buildTrack({
    name: fete ? 'Stadtpark — Course d’anciennes' : 'Stadtpark — Tour du planétarium',
    controlPoints: CONTROL_POINTS,
    roadHalfWidth: ROAD_HALF_WIDTH,
    wallHalfWidth: WALL_HALF_WIDTH,
    bank: false,
    embankmentWidth: 5,
    groundY: -0.06,
    groundSize: 1500,
    ramps: STADTPARK_RAMPS.map((r) => ({ ...r })),
    boostPads: STADTPARK_PADS.map((p) => ({ ...p, length: 8, halfWidth: 2 })),
    itemBoxRows: STADTPARK_ITEM_ROWS.map((r) => ({ ...r })),
    environment: { skyColor: 0xc3cfd8, fogColor: HAZE, fogNear: 150, fogFar: 520, light: fete ? OLDTIMER_LIGHT : { sunColor: 0xfdf3e2, sunIntensity: 2.25, hemiSky: 0xdce7ef, hemiGround: 0x6d6a55, hemiIntensity: 1.6 } },
    palette: { rampA: 0xd9cdb0, rampB: 0xc2b290, rampSide: 0x857a66 },
  });
  yield;

  const site = new Site(track.spline, mulberry32(22299), fete);
  yield* ground(site, track);
  yield;
  yield* buildStreets(site);
  site.rand = mulberry32(2437881389); // suite propre au parc : retoucher les rues ne déplace plus un seul arbre
  yield* buildPark(site);
  yield;
  const sign = buildPlanetarium(site);
  yield;
  if (sign) track.decor.add(sign);
  bake(site.mass, lamp(), site.lamps);
  bake(site.mass, bench(), site.benches);
  yield;
  track.decor.add(buildSky(140, 50));

  const mat = createMasonryMaterial();
  yield;
  const [large, all] = yield* site.mass.buildBySize(DETAIL_AREA);
  const small = yield* facingTrack(all, track, lanePath(), fete ? 1.6e-4 : 4e-5);
  yield;
  const mass = new THREE.Mesh(large, mat);
  mass.name = 'stadtpark:masonry';
  const fine = new THREE.Mesh(small, mat);
  fine.name = 'stadtpark:details';
  for (const m of [mass, fine]) m.castShadow = m.receiveShadow = true;
  track.decor.add(mass, fine);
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
  const shrubs = put('shrubs', shrub(), site.shrubs.filter((p) => site.toTrack(p.x, p.z) > 9.6), false);
  const blobs = blobMesh(site.blobs);
  track.decor.add(blobs);
  const near = (m: THREE.Mesh, reach: number): void => {
    if (m instanceof THREE.InstancedMesh) m.computeBoundingSphere();
    else m.geometry.computeBoundingSphere();
    const { center, radius } = (m instanceof THREE.InstancedMesh ? m : m.geometry).boundingSphere as THREE.Sphere;
    track.decor.add(cullBeyond(m, center.x, center.z, radius + reach));
  };
  if (!fete) {
    // la course d'anciennes a ses propres voitures et son public
    for (const m of splitInstances(put('cars', parkedCar(), site.cars), 150)) near(m, 60);
    const crowd = new Crowd(mulberry32(35));
    site.people.forEach((p) => crowd.add(p.x, p.y, p.z, p.yaw, 'idle'));
    const people = crowd.build('passants:stadtpark');
    track.decor.add(people.mesh);
    track.addUpdater((_dt, time) => people.update(time));
  }

  // Raccourci : sentier de terre sous les arbres
  const path = lanePath().map(([x, z]) => new THREE.Vector3(x, 0, z));
  const { t: entryT, lateral: entryLateral } = track.project(path[0]);
  const exitT = track.project(path[path.length - 1]).t;
  const corridor = installShortcutCorridor(track, { path, halfWidth: LANE_HALF, entryT, exitT, speedMult: LANE_SPEED, pads: [{ u0: 60 }, { u0: 125 }, { u0: 190 }] });
  const mouth: THREE.Vector3[] = [];
  for (let u = 0; u < corridor.length; u += 1.5) if (u < 60 || u > corridor.length - 40) mouth.push(corridor.pointAt(u, 0, new THREE.Vector3()));
  yield;
  carveWalls(track, mouth, LANE_HALF + 0.4, corridor.baseProject);
  installShortcutHints(track, [
    (yield* hintSteps(track, { entryT, exitT, side: 'right', entryLateral, pathPoints: path, theme: 'stadtpark', corridor, dirtWidth: 2 * LANE_HALF, carveWalls: false, dirtPath: true, pathColors: [0x9a7348, 0xa67d50] })),
  ]);
  signpostTracts(track.root);
  yield;

  thinTrack(track.root, track.spline.n);
  yield;
  splitIntoSectors(mass, fete ? 600 : 280);
  yield;
  for (const m of splitIntoSectors(fine, 240)) near(m, 60);
  yield;
  for (const m of splitInstances(shrubs, 330)) near(m, 110);
  withFar(splitInstances(trees, fete ? 900 : 400), 'trees', 110);
  withFar(splitInstances(wood, fete ? 900 : 480), 'wood', 90);
  withFar(splitInstances(blobs, fete ? 900 : 480), 'blobs', 110);
  yield* lightenMeshes(track.root, { structures: 28, terrain: 28, 'stadtpark:masonry': 28, 'stadtpark:details': 28, 'stadtpark:paint': Infinity }, ['terrain', 'structures']);
  if (fete) {
    track.variant = 'oldtimer';
    track.oldtimer = yield* addOldtimer(track, site);
  }
  addCrotte(track.root, CROTTE);
  return track;
}

export function createTrack(opts?: TrackCreateOptions): TrackData {
  return runSteps(trackSteps(opts));
}
