/**
 * Lyon — « Circuit des Deux Fleuves » (M3), ≈ 1 700 m (DESIGN.md §7.2).
 *
 * Bellecour (départ autour de Louis XIV) → Opéra → tunnel de la Croix-Rousse (éclairage orange puis
 * tube néon à 2 pads) → pont Churchill → berges du Rhône (flaques, petit tremplin) → pont de la
 * Guillotière → Presqu'île → pont sur la Saône → Vieux-Lyon pavé (traboule = raccourci) → 3 lacets
 * de Fourvière (basilique + tour métallique) → grand tremplin de descente → pont Bonaparte → Bellecour.
 *
 * Tracé et constantes : `props/lyon/layout.ts` ; surfaces spéciales et traboule : `props/lyon/surfaces.ts`.
 */
import * as THREE from 'three';
import type { TrackCreateOptions } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { GeometryBatch, TrackSpline, buildTrack, createToonMaterial, type BuiltTrack } from '../TrackBuilder';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lightenMeshes } from '../props/common/compact';
import { createGroundDetail, dropUndersides, keepTriangles } from '../props/common/groundDetail';
import { splitIntoSectors } from '../props/common/sectors';
import { weldSteps } from '../props/common/simplify';
import { createSkyline } from '../props/common/skyline';
import { DirectBatch, recolorTriangles } from '../props/londres/kit';
import { buildLyonDecor, type LyonDecor } from '../props/lyon/decor';
import { lyonSkyline } from '../props/lyon/town';
import { Kit, PAL, editTriangles } from '../props/lyon/kit';
import {
  BUILDER_GROUND_Y,
  COBBLES,
  CHECKPOINTS_S,
  EMBANKMENT_WIDTH,
  ITEM_ROWS_S,
  LYON_POINTS,
  PADS_S,
  RAMPS_S,
  LYON_HARD,
  ROAD_HALF_WIDTH,
  TUNNEL,
  WALL_HALF_WIDTH,
} from '../props/lyon/layout';
import { buildMonuments } from '../props/lyon/monuments';
import { PASSERELLE_Z, buildVieuxLyon } from '../props/lyon/vieuxLyon';
import { addLyonDetails } from '../props/lyon/details';
import {
  buildBridges,
  buildPasserelle,
  buildTraboule,
  buildTunnel,
  findBridges,
  type BridgeSpan,
} from '../props/lyon/structures';
import { Traboule, installLyonSurfaces } from '../props/lyon/surfaces';
import { buildLyonTerrain, groundKind, type HeightField } from '../props/lyon/terrain';
import { installHardShortcut } from '../hardShortcut';
import { digHardPit, dressHardShortcut } from '../hardShortcutLook';
import { hintSteps, installShortcutHints } from '../shortcutHints';
import { applyLyonNight, type LyonNightInfo } from '../props/lyon/night';
import { markLyonCrotte } from '../props/lyon/crotte';
import { runSteps, type Steps } from '../../core/steps';

export const meta = cityMeta('lyon');

/** Données exposées pour les tests et le débogage. */
export interface LyonFeatures {
  traboule: Traboule;
  bridges: BridgeSpan[];
  heightField: HeightField;
  /** Ville, mobilier et passants. */
  decor: LyonDecor;
  buildingCount: number;
  treeCount: number;
  lampCount: number;
  /** Immeubles en rangées mitoyennes (quais, rues, pentes). */
  rowBuildingCount: number;
  /** Centres des lanternes des réverbères (halos de la variante nuit). */
  lampSpots: THREE.Vector3[];
  /** Matériau des façades peintes (carte émissive de nuit). */
  facadeMaterial: THREE.MeshToonMaterial;
  /** Variante « nuit — Fête des Lumières » (absent en variante normale). */
  night?: LyonNightInfo;
}

export interface LyonTrack extends BuiltTrack {
  lyon: LyonFeatures;
}

export function* trackSteps(opts?: TrackCreateOptions): Steps<LyonTrack> {
  // Les éléments sont placés en abscisse s (m) : t = s / L, L étant celle de la même spline (mêmes échantillons).
  const pre = new TrackSpline(LYON_POINTS, ROAD_HALF_WIDTH, WALL_HALF_WIDTH);
  const L0 = pre.length;
  const tOf = (s: number): number => s / L0;
  // Virages relevés (auto) : plats dans le tunnel de la Croix-Rousse et sur les ponts (tabliers construits à plat).
  const bankFlat: Array<readonly [number, number]> = [[tOf(TUNNEL.s0 - 4), tOf(TUNNEL.s1 + 4)]];
  for (const br of findBridges(pre)) bankFlat.push([tOf(br.s0 - 8), tOf(br.s1 + 8)]);
  yield;

  const track = buildTrack({
    name: 'Lyon — Circuit des Deux Fleuves',
    controlPoints: LYON_POINTS,
    roadHalfWidth: ROAD_HALF_WIDTH,
    wallHalfWidth: WALL_HALF_WIDTH,
    embankmentWidth: EMBANKMENT_WIDTH,
    groundY: BUILDER_GROUND_Y,
    ramps: RAMPS_S.map((r) => ({ t: tOf(r.s), lateral: 0, halfWidth: 4.5, length: 6, height: r.height, launchUp: r.launchUp })),
    boostPads: PADS_S.map((p) => ({ t: tOf(p.s), lateral: p.lat, length: 8, halfWidth: 2 })),
    itemBoxRows: ITEM_ROWS_S.map((r) => ({ t: tOf(r.s), count: r.count })),
    checkpoints: CHECKPOINTS_S.map(tOf),
    bank: { flat: bankFlat },
    // Lumière dorée de fin d'après-midi (soleil chaud, brume pêche) : Lyon ≠ Paris (gris-bleu) ≠ Venise (rose).
    environment: {
      skyColor: 0x8fc3ec,
      fogColor: 0xf1d7bb,
      fogNear: 190,
      fogFar: 760,
      light: { sunColor: 0xffdcae, sunIntensity: 2.7, hemiSky: 0xd8e7f5, hemiGround: 0x8a6448, hemiIntensity: 1.3 },
    },
    palette: {
      asphalt: PAL.asphalt,
      roadLine: PAL.stone,
      curbA: PAL.tile,
      curbB: PAL.stone,
      offroad: PAL.sidewalk,
      grass: 0xb8aa92,
      wallColors: [0xe6dac4, PAL.ocre],
      wallTop: PAL.stone,
    },
  });
  yield;
  const spline = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;

  // --- Surfaces spéciales + raccourci
  const trab = new Traboule(spline);
  installLyonSurfaces(track, trab);
  track.movingObstacles = [{ position: new THREE.Vector3(trab.pillar.x, trab.floorY(trab.len / 2), trab.pillar.z), radius: trab.pillarRadius }];

  // --- Retouches des maillages du builder : tunnel assombri, ouverture du mur sur la traboule
  const tmp = new THREE.Vector3();
  const tunnelShade = (cx: number, cz: number): 'keep' | number => {
    const pr = spline.project(tmp.set(cx, 0, cz));
    const s = pr.t * L;
    if (s < TUNNEL.s0 || s > TUNNEL.s1 || Math.abs(pr.lateral) > W + 1.2) return 'keep';
    return s >= TUNNEL.sNeon ? 0.4 : 0.5;
  };
  const terrainMesh = track.root.getObjectByName('terrain') as THREE.Mesh | undefined;
  const structMesh = track.root.getObjectByName('structures') as THREE.Mesh | undefined;
  if (terrainMesh) editTriangles(terrainMesh.geometry, (x, _y, z) => tunnelShade(x, z));
  yield;
  if (structMesh) {
    editTriangles(structMesh.geometry, (x, _y, z) => {
      const pr = spline.project(tmp.set(x, 0, z));
      const lat = pr.lateral;
      if (lat > W - 0.4 && lat < W + 0.9) {
        trab.locate(x, z);
        if (trab.u > -2 && trab.u < trab.len + 2 && Math.abs(trab.v) <= trab.halfWidth + 0.15) return 'remove';
      }
      return tunnelShade(x, z);
    });
  }
  yield;

  // --- Sol, collines, eau, calques
  const terrain = buildLyonTerrain(spline, trab);
  yield;
  const groundMesh = new THREE.Mesh(terrain.ground, track.materials.terrain);
  groundMesh.name = 'lyon:ground';
  groundMesh.userData.bankAware = true; // relief calé sur la chaussée relevée (terrain.ts)
  groundMesh.receiveShadow = true;
  const waterMat = createToonMaterial({ vertexColors: true, emissive: new THREE.Color(0x0d2a3d), emissiveIntensity: 0.6 });
  const waterMesh = new THREE.Mesh(terrain.water, waterMat);
  waterMesh.name = 'lyon:water';
  waterMesh.receiveShadow = true;
  const overlayMat = createToonMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const overlayMesh = new THREE.Mesh(terrain.overlays, overlayMat);
  overlayMesh.name = 'lyon:overlays';
  overlayMesh.receiveShadow = true;

  // --- Ouvrages et monuments (1 maillage), lumières (1), néons (1, animé)
  const statics = new DirectBatch();
  const glow = new DirectBatch();
  const neon = new GeometryBatch();
  const kit = new Kit(statics);
  const bridges = findBridges(spline);
  buildTunnel(spline, kit, glow, neon);
  buildBridges(spline, kit, bridges);
  buildPasserelle(kit, PASSERELLE_Z);
  buildTraboule(spline, kit, glow, trab);
  yield;
  buildMonuments(kit, terrain);
  yield;
  buildVieuxLyon(kit);
  kit.dispose();
  // --- Ville : rangées, îlots, mobilier et passants (réverbères et guirlandes dans `glow`)
  const decor = yield* buildLyonDecor(track, terrain, trab, bridges, glow);
  const staticMesh = new THREE.Mesh(statics.build(), track.materials.structure);
  staticMesh.name = 'lyon:structures';
  staticMesh.castShadow = true;
  staticMesh.receiveShadow = true;
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const glowMesh = new THREE.Mesh(glow.build(), glowMat);
  glowMesh.name = 'lyon:lights';
  const neonMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const neonMesh = new THREE.Mesh(neon.build(), neonMat);
  neonMesh.name = 'lyon:neon';

  track.decor.add(groundMesh, waterMesh, overlayMesh, staticMesh, glowMesh, neonMesh);
  yield;
  const skyline = createSkyline(20, -20, lyonSkyline(opts?.variant === 'night'), 1793);
  yield;
  if (skyline) track.decor.add(skyline);
  addLyonDetails(track);
  yield* addTrabouleHints(track, trab);
  const facadeMaterial = (track.root.getObjectByName('lyon:town') as THREE.Mesh).material as THREE.MeshToonMaterial;
  const hard = installHardShortcut(track, LYON_HARD);
  dressHardShortcut(track, hard, 'lyon');
  yield* finishMeshes(track, terrain.heightAt, decor);
  yield;
  digHardPit(track, hard, ['terrain', 'lyon:ground', 'lyon:overlays']);
  yield;

  // Néons : la teinte tourne lentement, pulsation (projections lumineuses du tube « mode doux »)
  track.addUpdater((_dt, time) => {
    neonMat.color.setHSL((time * 0.08) % 1, 0.35, 0.75 + 0.15 * Math.sin(time * 3));
  });

  const out = track as LyonTrack;
  out.lyon = {
    traboule: trab,
    bridges,
    heightField: terrain,
    decor,
    buildingCount: decor.ville.maisons.length + decor.ville.filled,
    treeCount: decor.treeCount,
    lampCount: decor.lampCount,
    rowBuildingCount: decor.ville.maisons.length,
    lampSpots: decor.lampSpots,
    facadeMaterial,
  };
  markLyonCrotte(track.root, terrain);
  if (opts?.variant === 'night') out.lyon.night = applyLyonNight(out, terrain, trab, { lampSpots: decor.lampSpots, facadeMaterial, ville: decor.ville });
  yield;
  yield* lightenMeshes(track.root, { structures: 28, 'lyon:town': 28, terrain: 28, 'lyon:details:props': 28 }, ['terrain']);
  return out;
}

export function createTrack(opts?: TrackCreateOptions): LyonTrack {
  return runSteps(trackSteps(opts));
}

/**
 * Dernière passe de rendu, une fois les murs retouchés par le raccourci : bandes soudées, motifs de bitume, pavés, dalles et
 * herbe, sols de la ville versés avec la chaussée, décor fixe avec les murs, puis découpe en secteurs. Rien ici ne touche
 * au sol de conduite (`sampleGround`).
 */
function* finishMeshes(track: BuiltTrack, heightAt: (x: number, z: number) => number, decor: LyonDecor): Steps<void> {
  const mesh = (name: string): THREE.Mesh => track.root.getObjectByName(name) as THREE.Mesh;
  const { spline } = track;
  const terrain = mesh('terrain');
  const ground = mesh('lyon:ground');
  const old = (s: number): boolean => s > COBBLES.s0 && s < COBBLES.s1;
  // chaussée du Vieux-Lyon : teinte de pierre, le motif de pavés vient de la texture de sol
  const at = new THREE.Vector3();
  const pave = new THREE.Color(PAL.cobbleB);
  yield;
  recolorTriangles(terrain.geometry, (x, _y, z) => {
    const pr = spline.project(at.set(x, 0, z));
    return old(pr.t * spline.length) && Math.abs(pr.lateral) < spline.roadHalfWidth - 1.2 ? pave : null;
  });
  yield;
  yield* weldSteps(terrain.geometry, 24, 0.009);
  yield;
  const det = createGroundDetail();
  det.applyTrack(terrain, spline, (s) => (old(s) ? 'sett' : 'asphalt'), (s) => (old(s) ? 'sett' : 'slab'));
  yield;
  yield* weldSteps(ground.geometry, 40, 0.02);
  yield;
  det.applyByColor(ground, groundKind);
  absorb(terrain, ground);
  terrain.renderOrder = 5; // après la ville : le sol caché par les façades n'est pas calculé

  const walls = mesh('structures');
  const p = walls.geometry.getAttribute('position');
  const solid: number[] = [];
  for (let i = 0; i + 2 < p.count; i += 3) if (p.getX(i) !== p.getX(i + 1) || p.getZ(i) !== p.getZ(i + 1) || p.getY(i) !== p.getY(i + 1)) solid.push(i);
  keepTriangles(walls.geometry, solid); // mur ouvert au passage de la traboule
  yield* weldSteps(walls.geometry, 24, 0.01);
  dropUndersides(decor.statics, heightAt, 0.4);
  absorb(walls, mesh('lyon:structures'));
  absorb(walls, new THREE.Mesh(decor.statics, walls.material));
  yield;
  splitIntoSectors(walls, 300); // derrière la caméra ou hors de la zone d'ombre : pas dessiné
  yield;
  splitIntoSectors(mesh('lyon:town'), 340, 1500);
}

/** Verse la géométrie de `from` dans `into` (mêmes attributs, même matériau) et retire `from`. */
function absorb(into: THREE.Mesh, from: THREE.Mesh): void {
  const g = mergeGeometries([into.geometry, from.geometry], false);
  if (!g) throw new Error(`Lyon : maillages ${into.name} et ${from.name} incompatibles`);
  from.removeFromParent();
  into.geometry.dispose();
  from.geometry.dispose();
  into.geometry = g;
}

/** Tracé conseillé dans la traboule : de la brèche du mur à la sortie, voie droite du pilier (v = +2,2). */
export function trabouleHintPath(spline: TrackSpline, trab: Traboule): THREE.Vector3[] {
  const W = spline.wallHalfWidth;
  const P = (u: number, v: number): THREE.Vector3 =>
    trab.a.clone().addScaledVector(trab.dir, u).addScaledVector(trab.right, v).setY(trab.floorY(u));
  let uIn = 0;
  let uOut = trab.len;
  for (let u = -10; u < trab.len / 2; u += 0.5) {
    const q = P(u, 0);
    if (spline.lateralOf(q.x, q.z) > W - 0.5) {
      uIn = u;
      break;
    }
  }
  for (let u = trab.len + 10; u > trab.len / 2; u -= 0.5) {
    const q = P(u, 0);
    if (spline.lateralOf(q.x, q.z) > W - 0.5) {
      uOut = u;
      break;
    }
  }
  return [P(uIn, 0), P(uIn + 5, 0), P(trab.len * 0.32, 2.2), P(trab.len * 0.5, 2.2), P(trab.len * 0.68, 2.2), P(uOut - 5, 0), P(uOut, 0)];
}

/** Indices de la traboule (module commun) ; l'indice thématique (porte, lanterne, plaque) est dans structures. */
function* addTrabouleHints(track: BuiltTrack, trab: Traboule): Steps<void> {
  const spline = track.spline;
  const path = trabouleHintPath(spline, trab);
  const tmp = new THREE.Vector3();
  const hints = yield* hintSteps(track, {
    entryT: spline.project(tmp.copy(path[0])).t,
    exitT: spline.project(tmp.copy(path[path.length - 1])).t,
    side: 'right',
    entryLateral: spline.lateralOf(path[0].x, path[0].z),
    pathPoints: path,
    theme: 'lyon',
    name: 'Traboule Saint-Jean',
    carveWalls: false,
    dirtPath: false,
  });
  installShortcutHints(track, [hints]);
}
