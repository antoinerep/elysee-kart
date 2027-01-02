/**
 * Sainte-Foy-lès-Lyon : « Les hauteurs de Sainte-Foy », ≈ 1 860 m, plan réel × 1,1, presque plat.
 *
 * Sens de la course : rue pavillonnaire, allée du domaine, bord ouest des jardins à la française (parking rose à gauche),
 * tour du grand bâtiment par le nord le long du bois, cour derrière la chapelle à coupole, saut par la brèche du mur sur le
 * terrain de sport traversé en diagonale, allée de l'école, rue droite (ralentisseur-tremplin, chicane de travaux), étals
 * du primeur et grande rue, parking du marché couvert, ruelle entre le magasin et un mur gris, dernier carrefour, rue du départ.
 * RACCOURCI : par le passage de chantier, derrière la palissade de la grande rue, droit vers le parking.
 * RACCOURCI DISCRET : le chemin du bois, par la palissade entrouverte du coin nord ; lacets de terre, puis la vieille rue
 * entre ses murs, jusqu'au carrefour en étoile.
 *
 * Plan : © contributeurs OpenStreetMap (ODbL). Chaussée élargie à 11,2 m, façades reculées ; la traversée du domaine et du
 * terrain, le bassin, l'écart du parking et le passage de chantier sont inventés.
 */
import * as THREE from 'three';
import type { TrackCreateOptions, TrackData } from '../../core/types';
import { runSteps, type Steps } from '../../core/steps';
import { cityMeta } from '../cityMeta';
import { buildTrack, mulberry32 } from '../TrackBuilder';
import { carveWalls, discreetShortcut, hintSteps, installShortcutCorridor, installShortcutHints } from '../shortcutHints';
import { lightenMeshes } from '../props/common/compact';
import { Crowd } from '../props/common/crowd';
import { cullBeyond, splitInstances, splitIntoSectors } from '../props/common/sectors';
import { createMasonryMaterial } from '../props/caventou/kit';
import { instances, lamp, signpostTracts } from '../props/caventou/props';
import { buildAnnexes } from '../props/saintefoy/annexes';
import { ligneBois, buildBois, degageBois, RETOUR } from '../props/saintefoy/bois';
import { Bourg, inside } from '../props/saintefoy/bourg';
import { buildCommerces } from '../props/saintefoy/commerces';
import { buildDangers } from '../props/saintefoy/dangers';
import { buildDepart } from '../props/saintefoy/depart';
import { buildDomaine, GARDEN } from '../props/saintefoy/domaine';
import { lieu } from '../props/saintefoy/facades';
import { buildHabitants } from '../props/saintefoy/habitants';
import { prepareBouches } from '../props/saintefoy/carrefours';
import { between, BOIS, BOIS_AXE, BOIS_TERRE, CONTROL_POINTS, LANE, lanePath, LENGTH, real, ROAD_HALF_WIDTH, WALL_HALF_WIDTH } from '../props/saintefoy/layout';
import { buildMaisons } from '../props/saintefoy/maisons';
import { arbreNu, cedre, cypres, feuillu, lyonAuLoin } from '../props/saintefoy/plantes';
import { buildArbres, buildReleve, buildRues, poseReleve, repeint, retireMurs, WOOD } from '../props/saintefoy/rues';
import { buildStade } from '../props/saintefoy/stade';
import { smallCar } from '../props/saintquentin/voiture';

export const meta = cityMeta('saintefoy');

/** Plateau de la rue pavillonnaire, saut de la brèche vers le terrain de sport, ralentisseur de la rue droite (toute la largeur), rampe du retour. */
export const RAMPS = [
  { t: between('rue', 'coin', 0.3), lateral: -1.8, halfWidth: 2.3, length: 5.5, height: 1.05, launchUp: 5.5 },
  { t: between('stade', 'touche', 0.19), lateral: 0, halfWidth: 3.4, length: 7, height: 1.5, launchUp: 6.5 },
  { t: lieu(710) / LENGTH, lateral: 0, halfWidth: 5, length: 4.6, height: 0.5, launchUp: 3.6 },
  { t: between('angle', 'fonds', 0.45), lateral: -1.8, halfWidth: 2.3, length: 5.5, height: 1, launchUp: 5.5 },
];
export const PADS: { t: number; lateral: number }[] = [
  { t: between('depart', 'rue', 0.3), lateral: 0 },
  { t: between('rue', 'coin', 0.72), lateral: 1.8 },
  { t: between('hangar', 'nord', 0.55), lateral: 0 },
  { t: between('nord', 'chevet', 0.3), lateral: -1.8 },
  { t: between('stade', 'touche', 0.58), lateral: 1.8 },
  { t: lieu(646) / LENGTH, lateral: -1.8 },
  { t: lieu(728) / LENGTH, lateral: 1.8 },
  { t: between('magasin', 'angle', 0.3), lateral: 0 },
  { t: between('fonds', 'depart', 0.25), lateral: 1.8 },
];
export const ITEM_ROWS = [
  { t: between('depart', 'rue', 0.75), count: 4 },
  { t: between('rue', 'coin', 0.55), count: 4 },
  { t: between('hangar', 'nord', 0.3), count: 4 },
  { t: between('nord', 'chevet', 0.6), count: 4 },
  { t: between('stade', 'touche', 0.72), count: 5 },
  { t: lieu(631) / LENGTH, count: 4 },
  { t: lieu(757) / LENGTH, count: 4 },
  { t: between('entree', 'parking', 0.45), count: 5 },
  { t: between('magasin', 'angle', 0.6), count: 4 },
  { t: between('fonds', 'depart', 0.55), count: 4 },
];
/** Vitesse dans le passage de chantier (gravats tassés). */
export const LANE_SPEED = 0.96;
/** Chemin du bois : terre des lacets, puis vieille rue de la montée ; les bords sont du sous-bois, qui freine comme le hors-piste. */
export const CHEMIN_TERRE = { speedMult: 0.73, grip: 0.85 };
export const CHEMIN_RUE = { speedMult: 0.78, grip: 1 };

/** Surface (m²) sous laquelle un triangle de maçonnerie est un détail, dessiné de près seulement. */
const DETAIL_AREA = 1.5;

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
    samples: 800,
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
    [at('hangar', 'nord', -0.1), 0xc99a8c, 0xcdb79a],
    [at('nord', 'chevet', 0), 0xa79f92, 0x8a8f62],
    [at('nord', 'chevet', 0.72), 0x8f9093, 0x9b9a94],
    [at('stade', 'touche', 0.235), 0x46a548, 0x3f9a43],
    [at('stade', 'touche', 0.845), 0x6b6d70, 0xa9a294],
    [at('ecole', 'carrefour', 0), 0x66696d, 0xaca69a],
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
  town.drape(GARDEN, 0.03, 0xd0c4a4);
  buildDepart(town);
  yield* buildDomaine(town);
  yield* buildStade(town);
  yield* buildCommerces(town);
  yield* prepareBouches(town);
  const releve = poseReleve(town);
  yield* buildReleve(town, releve);
  yield* buildMaisons(town);
  yield* buildRues(town, releve);
  yield* buildAnnexes(town);
  yield* buildBois(town);
  yield* buildArbres(town);
  degageBois(town);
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
  yield;
  buildHabitants(town, track, mat);
  // vue sur la ville, au nord-est, au-dessus des toits de la grande rue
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
  yield;
  // Raccourci discret : l'ancien chemin du bois
  const chemin = BOIS_AXE.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const [cin, cout] = [BOIS.s0 / LENGTH, BOIS.s1 / LENGTH];
  installShortcutCorridor(track, {
    path: chemin, halfWidth: BOIS.half, entryT: cin, exitT: cout, surface: 'road', ...CHEMIN_RUE, homeOnAxis: true,
    floor: (u, v, hit) => {
      if (Math.abs(v) > BOIS.trace && u > 12 && u < RETOUR) hit.surface = 'offroad';
      else if (u < BOIS_TERRE) {
        hit.surface = 'dirt';
        hit.speedMult = CHEMIN_TERRE.speedMult;
        hit.grip = CHEMIN_TERRE.grip;
      }
    },
  });
  installShortcutHints(track, [discreetShortcut('Chemin du bois', cin, cout, ligneBois())]);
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
