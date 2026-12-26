/**
 * Bruxelles — « Rallye de la Grand-Place » (docs/research-cities-3.md B2), ≈ 1 700 m.
 *
 * Sens de la course depuis t = 0 (cap nord) :
 *  - Départ sur la **Grand-Place** pavée (grip réduit) entre l'**hôtel de ville** gothique (flèche
 *    décalée, saint Michel doré), la Maison du Roi et les **maisons des corporations** à pignons dorés.
 *  - **Galeries royales Saint-Hubert** : la route contourne l'îlot par l'est ; le **raccourci** traverse
 *    la galerie couverte (verrière, façades crème) en ligne droite (−≈1 s).
 *  - **Mont des Arts** : montée en paliers vers l'est (jardins en terrasse, carillon), **petit
 *    tremplin** sur le palier, puis la Place Royale (église à portique).
 *  - **Rond-point Schuman** : 180° à droite en drift autour du **Berlaymont** (croix de verre),
 *    drapeaux européens ; descente de la rue de la Loi.
 *  - **Arcades du Cinquantenaire** : on passe sous la baie centrale (portique), puis la ligne droite
 *    face à l'**Atomium** et son **grand tremplin** (16).
 *  - **Petit centre** : rue pavée, maisons étroites à pignons à gradins, friterie, gaufres, chocolatier,
 *    fresques BD génériques, **Manneken-Pis** au coin, retour sur la Grand-Place.
 *
 * Variantes : « Tapis de fleurs » (`fleurs`, props/bruxelles/fleurs.ts), purement visuelle ; le miroir est appliqué par le
 * registre (`variants/mirror.ts`).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GroundHit, TrackCreateOptions } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { TrackSpline, buildTrack, type BuiltTrack } from '../TrackBuilder';
import { hintSteps, installShortcutCorridor, installShortcutHints, type ShortcutCorridor } from '../shortcutHints';
import { BXP } from '../props/bruxelles/kit';
import { BXL, BXL_POINTS, UPPER_Y } from '../props/bruxelles/layout';
import { buildBruxellesDecor, type BruxellesDecor } from '../props/bruxelles/decor';
import { addFleurs, type FleursInfo } from '../props/bruxelles/fleurs';
import { groundKind } from '../props/bruxelles/ville';
import { lightenMeshes } from '../props/common/compact';
import { createGroundDetail, keepTriangles, coordSteps } from '../props/common/groundDetail';
import { splitInstances, splitIntoSectors } from '../props/common/sectors';
import { weldSteps } from '../props/common/simplify';
import { addCrotte, type CrotteSpot } from '../props/common/crotte';
import { runSteps, type Steps } from '../../core/steps';

/** Crotte géante signature : sur un immeuble de bureaux du quartier européen. */
const CROTTE: CrotteSpot = { x: 335, y: 27.1, z: -259.5, face: [397, -239], size: 13 };

export const meta = cityMeta('bruxelles');

export const BXL_ROAD_HALF_WIDTH = 9;
export const BXL_WALL_HALF_WIDTH = 13;
export const BXL_EMBANKMENT = 8;
export const BXL_GROUND_Y = -0.4;
/** Couleur repère des talus et de la nappe de TrackBuilder. */
const BXL_VERGE = 0x948b7c;
const SAMPLES = 2000;

/** Surfaces : pavés de la Grand-Place et du petit centre (grip réduit). */
export const BXL_COBBLES_GRIP = 0.9;
export const BXL_COBBLES_SPEED = 0.97;

/** Raccourci des Galeries Saint-Hubert : couloir dallé de 7 m sur l'axe x = 0. */
export const BXL_SHORTCUT = { halfWidth: 3.5, grip: 0.95, speedMult: 1 } as const;

export const BXL_LAUNCH_UP_SMALL = 11;
export const BXL_LAUNCH_UP_BIG = 16;

const PAD_ANCHORS: Array<{ at: readonly [number, number]; lateral: number }> = [
  { at: [0, -32], lateral: 3 }, // sortie de la Grand-Place
  { at: [225, BXL.montZ], lateral: -3 }, // haut du Mont des Arts
  { at: [BXL.cinqX, -2], lateral: -3 }, // sous l'arc du Cinquantenaire
  { at: [BXL.cinqX, 34], lateral: 0 }, // élan vers le grand tremplin
  { at: [150, BXL.streetZ], lateral: 3 }, // petit centre
];
const ITEM_ANCHORS: Array<{ at: readonly [number, number]; count: number }> = [
  { at: [205, BXL.montZ], count: 4 },
  { at: [BXL.cinqX, -105], count: 5 },
  { at: [175, BXL.streetZ], count: 4 },
];
/** Portes de checkpoint (ancres monde → t). Aucune dans la boucle de l'îlot des Galeries (raccourci légal). */
const CHECKPOINT_ANCHORS: Array<readonly [number, number]> = [
  [1, -82],
  [2, -252],
  [40, -315],
  [130, -315],
  [240, -315],
  [340, -315],
  [420, -275],
  [340, -235],
  [270, -150],
  [270, -60],
  [270, 40],
  [230, 150],
  [110, 147],
  [0, 95],
];

export interface BruxellesFeatures {
  /** Abscisses (m) des zones pavées. */
  cobbles: Array<[number, number]>;
  /** Abscisses de la montée du Mont des Arts. */
  mont: [number, number];
  corridor: ShortcutCorridor;
  shortcutPath: THREE.Vector3[];
  /** Petit tremplin (Mont des Arts) et grand tremplin (Atomium), t normalisés. */
  rampSmallT: number;
  rampBigT: number;
  decor: BruxellesDecor;
}

export interface BruxellesTrack extends BuiltTrack {
  features: BruxellesFeatures;
  /** Variante « Tapis de fleurs » : personnages et objets animés. */
  fleurs?: FleursInfo;
}


/** `fleurs` : même circuit, décor fleuri. Le registre applique le miroir générique. */
export function* trackSteps(opts: TrackCreateOptions = {}): Steps<BruxellesTrack> {
  return yield* bruxellesSteps(opts.variant === 'fleurs');
}

export function createTrack(opts: TrackCreateOptions = {}): BruxellesTrack {
  return runSteps(trackSteps(opts));
}

export function* bruxellesSteps(fleurs = false): Steps<BruxellesTrack> {
  // propres à cette construction : une autre peut avancer entre deux étapes (core/steps.ts)
  const _v = new THREE.Vector3();
  const R = BXL_ROAD_HALF_WIDTH;
  const W = BXL_WALL_HALF_WIDTH;
  // Spline de pré-calcul (mêmes paramètres que buildTrack ⇒ mêmes t).
  const pre = new TrackSpline(BXL_POINTS, R, W, SAMPLES, BXL_EMBANKMENT, BXL_GROUND_Y);
  const tAt = (x: number, z: number): number => pre.project(_v.set(x, 0, z)).t;
  const rampSmallT = tAt(BXL.rampSmallFoot[0], BXL.rampSmallFoot[1]);
  const rampBigT = tAt(BXL.rampBigFoot[0], BXL.rampBigFoot[1]);
  yield;

  const track = buildTrack({
    name: fleurs ? 'Bruxelles — Tapis de fleurs' : 'Bruxelles — Rallye de la Grand-Place',
    controlPoints: BXL_POINTS,
    roadHalfWidth: R,
    wallHalfWidth: W,
    samples: SAMPLES,
    embankmentWidth: BXL_EMBANKMENT,
    groundY: BXL_GROUND_Y,
    groundSize: 2400,
    // Îlot des Galeries à plat (raccord du couloir du raccourci au niveau de la chaussée).
    bank: { flat: [[tAt(0, -50), tAt(0, -268)]] },
    ramps: [
      { t: rampSmallT, lateral: 0, halfWidth: 4.5, length: 6, height: 1.4, launchUp: BXL_LAUNCH_UP_SMALL },
      { t: rampBigT, lateral: 0, halfWidth: 4.5, length: 6, height: 1.8, launchUp: BXL_LAUNCH_UP_BIG },
    ],
    boostPads: PAD_ANCHORS.map((p) => ({ t: tAt(p.at[0], p.at[1]), lateral: p.lateral, length: 8, halfWidth: 2 })),
    itemBoxRows: ITEM_ANCHORS.map((r) => ({ t: tAt(r.at[0], r.at[1]), count: r.count })),
    checkpoints: [0, ...CHECKPOINT_ANCHORS.map(([x, z]) => tAt(x, z))],
    spawnBehind: 5,
    environment: {
      skyColor: 0xb9c6d2,
      fogColor: 0xc9d1d8,
      fogNear: 240,
      fogFar: 1000,
      light: { sunColor: 0xffe8c4, sunIntensity: 2.1, hemiSky: 0xd6dee6, hemiGround: 0x6e5f4e, hemiIntensity: 1.55 },
    },
    palette: {
      asphalt: BXP.asphalt,
      roadLine: 0xf2ede0,
      curbA: BXP.beRed,
      curbB: BXP.beYellow,
      offroad: 0xb3aa9a, // trottoirs en pierre bleue claire
      grass: BXL_VERGE, // talus et nappe d'origine, retirés par finishMeshes
      wallColors: [0xd8ccb2, BXP.brick],
      wallTop: 0xe8dfcb,
      padGlow: BXP.gold,
      padBase: 0x2b2f38,
    },
  }) as BruxellesTrack;
  yield;

  const spline = track.spline;
  const L = track.length;
  if (Math.abs(L - pre.length) > 1e-6) throw new Error('bruxelles : spline de pré-calcul incohérente');
  const sAt = (x: number, z: number): number => spline.project(_v.set(x, 0, z)).t * L;

  // ------------------------------------------------------------------ Zones (abscisses)
  const cobbles: Array<[number, number]> = [
    [sAt(0, 46), L],
    [0, sAt(0, -60)],
    [sAt(205, BXL.streetZ), sAt(52, 152)],
  ];
  const inCobbles = (s: number): boolean => {
    for (const [a, b] of cobbles) if (s >= a && s <= b) return true;
    return false;
  };
  const mont: [number, number] = [sAt(BXL.montX0, BXL.montZ), sAt(BXL.montX1, BXL.montZ)];

  // ------------------------------------------------------------------ Requête de sol enrichie (pavés)
  const baseSample = track.sampleGround;
  const probe = new THREE.Vector3();
  const sampleGround = (x: number, z: number): GroundHit | null => {
    const hit = baseSample(x, z);
    if (!hit || hit.surface !== 'road') return hit;
    const s = spline.project(probe.set(x, 0, z)).t * L;
    if (inCobbles(s)) {
      hit.surface = 'cobbles';
      hit.grip = BXL_COBBLES_GRIP;
      hit.speedMult = BXL_COBBLES_SPEED;
    }
    return hit;
  };
  track.sampleGround = sampleGround;

  // ------------------------------------------------------------------ Raccourci des Galeries (axe x = galX)
  const gx = BXL.galX;
  let zIn: number = BXL.galZ0;
  let zOut: number = BXL.galZ1;
  for (let z = BXL.galZ0 + 30; z > -168; z -= 0.5) {
    if (Math.abs(spline.lateralOf(gx, z)) > R + 1) {
      zIn = z;
      break;
    }
  }
  for (let z = BXL.galZ1 - 30; z < -168; z += 0.5) {
    if (Math.abs(spline.lateralOf(gx, z)) > R + 1) {
      zOut = z;
      break;
    }
  }
  const shortcutPath: THREE.Vector3[] = [];
  {
    const n = Math.max(2, Math.round((zIn - zOut) / 15));
    for (let i = 0; i <= n; i++) shortcutPath.push(new THREE.Vector3(gx, 0, zIn + ((zOut - zIn) * i) / n));
  }
  const entryT = spline.project(_v.copy(shortcutPath[0])).t;
  const exitT = spline.project(_v.copy(shortcutPath[shortcutPath.length - 1])).t;
  const corridor = installShortcutCorridor(track, {
    path: shortcutPath,
    halfWidth: BXL_SHORTCUT.halfWidth,
    entryT,
    exitT,
    surface: 'cobbles',
    grip: BXL_SHORTCUT.grip,
    speedMult: BXL_SHORTCUT.speedMult,
  });

  // ------------------------------------------------------------------ Décor
  const decor = yield* buildBruxellesDecor({
    track,
    groundY: BXL_GROUND_Y,
    upperY: UPPER_Y,
    corridor: { x: gx, z0: zIn, z1: zOut, half: BXL_SHORTCUT.halfWidth },
    mont,
    fleurs,
  });

  // ------------------------------------------------------------------ Indices du raccourci (module commun)
  const hints = yield* hintSteps(track, {
    entryT,
    exitT,
    side: spline.lateralOf(shortcutPath[0].x, shortcutPath[0].z) >= 0 ? 'right' : 'left',
    entryLateral: Math.abs(spline.lateralOf(shortcutPath[0].x, shortcutPath[0].z)),
    pathPoints: shortcutPath,
    theme: 'bruxelles',
    name: 'Galeries royales Saint-Hubert',
    hintText: 'Par les Galeries',
    corridor,
    dirtPath: false, // sol dallé propre (damier de marbre) posé par le décor des Galeries
  });
  installShortcutHints(track, [hints]);
  yield* finishMeshes(track, decor, inCobbles);
  if (decor.fleurs) {
    track.variant = 'fleurs';
    track.fleurs = addFleurs(track, decor.fleurs);
  }
  yield;

  track.features = { cobbles, mont, corridor, shortcutPath, rampSmallT, rampBigT, decor };
  for (const name of ['bxlTrees']) splitInstances(track.root.getObjectByName(name) as THREE.InstancedMesh, 260);
  yield* lightenMeshes(track.root, { structures: 28, bxlTown: 28, terrain: 28, 'bruxelles:fleurs:massifs': 40 }, ['terrain']);
  addCrotte(track.root, CROTTE);
  return track;
}

export function createBruxellesTrack(fleurs = false): BruxellesTrack {
  return runSteps(bruxellesSteps(fleurs));
}

/**
 * Dernière passe de rendu, une fois les murs retouchés par le raccourci : talus de TrackBuilder retirés (la ville a son
 * sol), bandes soudées, motifs de pavés, de bitume et de dalles, puis fusion de ce qui partage un matériau. La nappe
 * d'origine, loin dessous, reste en filet de sécurité. Rien ici ne touche au sol de conduite (`sampleGround`).
 */
function* finishMeshes(track: BruxellesTrack, decor: BruxellesDecor, inCobbles: (s: number) => boolean): Steps<void> {
  const mesh = (name: string): THREE.Mesh => track.root.getObjectByName(name) as THREE.Mesh;
  const { spline } = track;
  const terrain = mesh('terrain');
  const coords = yield* coordSteps(terrain.geometry, spline);
  const col = terrain.geometry.getAttribute('color') as THREE.BufferAttribute;
  const pos = terrain.geometry.getAttribute('position');
  const c = new THREE.Color();
  const sett = new THREE.Color(0x9b9184);
  const keep: number[] = [];
  for (let k = 0; k < coords.lat.length; k++) {
    const i = k * 3;
    if (c.fromBufferAttribute(col, i).getHex() === BXL_VERGE) {
      if (Math.hypot(pos.getX(i + 1) - pos.getX(i), pos.getZ(i + 1) - pos.getZ(i)) < 100) continue;
      for (let v = 0; v < 3; v++) pos.setY(i + v, -6);
    } else if (Math.abs(coords.lat[k]) < spline.roadHalfWidth - 1.2 && inCobbles(coords.s[k])) {
      for (let v = 0; v < 3; v++) col.setXYZ(i + v, sett.r, sett.g, sett.b);
    }
    keep.push(i);
  }
  yield;
  keepTriangles(terrain.geometry, keep);
  yield* weldSteps(terrain.geometry, 24, 0.009); // joints cachés par la sous-couche (cf. BxlVille.underlay)
  const det = createGroundDetail();
  yield;
  det.applyTrack(terrain, spline, (s) => (inCobbles(s) ? 'sett' : 'asphalt'), () => 'slab');
  yield;
  const landGeo = decor.ville.ground.build();
  yield* weldSteps(landGeo, 40);
  const land = new THREE.Mesh(landGeo, terrain.material);
  yield;
  det.applyByColor(land, groundKind);
  absorb(terrain, land);
  terrain.renderOrder = 5; // après la ville : le sol caché par les façades n'est pas calculé

  const walls = mesh('structures');
  const p = walls.geometry.getAttribute('position');
  const solid: number[] = [];
  for (let i = 0; i + 2 < p.count; i += 3) if (p.getX(i) !== p.getX(i + 1) || p.getZ(i) !== p.getZ(i + 1) || p.getY(i) !== p.getY(i + 1)) solid.push(i);
  keepTriangles(walls.geometry, solid); // mur ouvert au passage du raccourci
  yield* weldSteps(walls.geometry, 24, 0.01);
  const props = mesh('bxlProps');
  props.removeFromParent();
  absorb(walls, props);
  yield;
  splitIntoSectors(walls, 200);
  yield;
}

/** Verse la géométrie de `from` dans `into` (mêmes attributs, même matériau). */
function absorb(into: THREE.Mesh, from: THREE.Mesh): void {
  const g = mergeGeometries([into.geometry, from.geometry], false);
  if (!g) throw new Error(`Bruxelles : maillages ${into.name} et ${from.name} incompatibles`);
  into.geometry.dispose();
  from.geometry.dispose();
  into.geometry = g;
}
