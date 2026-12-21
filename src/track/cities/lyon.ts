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
import type { TrackMeta } from '../registry';
import { GeometryBatch, TrackSpline, buildTrack, createToonMaterial, type BuiltTrack } from '../TrackBuilder';
import { buildCity } from '../props/lyon/city';
import { Kit, PAL, editTriangles } from '../props/lyon/kit';
import {
  BUILDER_GROUND_Y,
  CHECKPOINTS_S,
  EMBANKMENT_WIDTH,
  ITEM_ROWS_S,
  LYON_POINTS,
  PADS_S,
  RAMPS_S,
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
import { buildLyonTerrain, type HeightField } from '../props/lyon/terrain';
import { buildShortcutHints, installShortcutHints } from '../shortcutHints';
import { applyLyonNight, type LyonNightInfo } from '../props/lyon/night';

export const meta: TrackMeta = { id: 'lyon', name: 'Circuit des Deux Fleuves', city: 'Lyon', country: 'FR', milestone: 'M3', variants: ['night'] };

/** Données exposées pour les tests et le débogage. */
export interface LyonFeatures {
  traboule: Traboule;
  bridges: BridgeSpan[];
  heightField: HeightField;
  buildingCount: number;
  treeCount: number;
  lampCount: number;
  /** Immeubles en rangées mitoyennes (quais, rues). */
  rowBuildingCount: number;
  /** Centres des lanternes des réverbères (halos de la variante nuit). */
  lampSpots: THREE.Vector3[];
  /** Matériau des façades procédurales (uniforme nuit). */
  facadeMaterial: THREE.Material;
  /** Variante « nuit — Fête des Lumières » (absent en variante normale). */
  night?: LyonNightInfo;
}

export interface LyonTrack extends BuiltTrack {
  lyon: LyonFeatures;
}

export function createTrack(opts?: TrackCreateOptions): LyonTrack {
  // Les éléments sont placés en abscisse s (m) : t = s / L, L étant celle de la même spline (mêmes échantillons).
  const pre = new TrackSpline(LYON_POINTS, ROAD_HALF_WIDTH, WALL_HALF_WIDTH);
  const L0 = pre.length;
  const tOf = (s: number): number => s / L0;
  // Virages relevés (auto) : plats dans le tunnel de la Croix-Rousse et sur les ponts (tabliers construits à plat).
  const bankFlat: Array<readonly [number, number]> = [[tOf(TUNNEL.s0 - 4), tOf(TUNNEL.s1 + 4)]];
  for (const br of findBridges(pre)) bankFlat.push([tOf(br.s0 - 8), tOf(br.s1 + 8)]);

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

  // --- Sol, collines, eau, calques
  const terrain = buildLyonTerrain(spline, trab);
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
  const statics = new GeometryBatch();
  const glow = new GeometryBatch();
  const neon = new GeometryBatch();
  const kit = new Kit(statics);
  const bridges = findBridges(spline);
  buildTunnel(spline, kit, glow, neon);
  buildBridges(spline, kit, bridges);
  buildPasserelle(kit, PASSERELLE_Z);
  buildTraboule(spline, kit, glow, trab);
  buildMonuments(kit, terrain);
  buildVieuxLyon(kit);
  kit.dispose();
  // --- Ville (instanciée ; réverbères fusionnés dans `statics` / `glow`)
  const city = buildCity(spline, terrain, trab, bridges, track.materials.structure, statics, glow);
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

  track.decor.add(groundMesh, waterMesh, overlayMesh, staticMesh, glowMesh, neonMesh, ...city.meshes);
  addLyonDetails(track);
  addTrabouleHints(track, trab);

  // Néons : la teinte tourne lentement, pulsation (projections lumineuses du tube « mode doux »)
  track.addUpdater((_dt, time) => {
    neonMat.color.setHSL((time * 0.08) % 1, 0.35, 0.75 + 0.15 * Math.sin(time * 3));
  });

  const out = track as LyonTrack;
  out.lyon = {
    traboule: trab,
    bridges,
    heightField: terrain,
    buildingCount: city.buildingCount,
    treeCount: city.treeCount,
    lampCount: city.lampCount,
    rowBuildingCount: city.rowBuildingCount,
    lampSpots: city.lampSpots,
    facadeMaterial: city.facadeMaterial,
  };
  if (opts?.variant === 'night') out.lyon.night = applyLyonNight(out, terrain, trab, city);
  return out;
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
function addTrabouleHints(track: BuiltTrack, trab: Traboule): void {
  const spline = track.spline;
  const path = trabouleHintPath(spline, trab);
  const tmp = new THREE.Vector3();
  const hints = buildShortcutHints(track, {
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
