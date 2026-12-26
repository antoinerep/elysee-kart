/**
 * Berlin — « Spree Express » (8e circuit, docs/research-berlin.md §4), ≈ 1 935 m.
 *
 * Sens de la course depuis t = 0 (cap ouest) :
 *  - Départ devant la **Porte de Brandebourg** (5 passages : piles = obstacles fixes), Pariser Platz
 *    pavée, pad 1 → virage à droite autour du **Reichstag** (coupole de verre).
 *  - **Tiergarten** (forêt, boîtes 1) → **Großer Stern** : 135° à gauche en drift autour de la
 *    **Colonne de la Victoire** (Victoria dorée).
 *  - **Potsdamer Platz** : chicane (R ≈ 22) entre tours de verre, rails de tram, 3 flaques (grip ×0,75).
 *  - **Checkpoint Charlie** : la piste fait le tour du bloc par le sud ; le **raccourci** est la corde
 *    pavée (couloir de 7 m) qui longe la guérite symbolique (−≈1,2 s).
 *  - **East Side Gallery** (cap est, fresques génériques, boîtes 2) → **Oberbaumbrücke** : passage sous
 *    le viaduc gothique en brique, rame U-Bahn jaune animée au-dessus (décor non collisionnable), 2 pads.
 *  - **Fernsehturm** (Alexanderplatz) : virage à gauche autour de la tour, rails de tram.
 *  - **Pont de l'île aux Musées** (Berliner Dom) : **grand tremplin** (16) au-dessus du quai.
 *  - **Unter den Linden** : ligne droite d'arrivée bordée de tilleuls, pad, boîtes 3.
 *
 * Identité visuelle (v3) : ville continue (`props/berlin/ville.ts`) — Altbauten colorés à oriels, hôtels d'Unter den Linden,
 * verre et béton blanc du quartier du gouvernement, barres de l'Est aux loggias vives, entrepôts de brique et péniches de la
 * Spree, fresques inventées, tilleuls, tramway jaune, passants, horizon peint ; bordures jaune U-Bahn / anthracite.
 *
 * Variante `nuit89` (« Nuit du 9 novembre 1989 ») : `props/berlin/nuit89*.ts`, décor seul.
 * Variantes : `createTrack(opts)` accepte les options du registre (ex. `variant`) ; le miroir éventuel
 * est appliqué par le système générique du registre, pas ici.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GroundHit, TrackCreateOptions } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { TrackSpline, buildTrack, type BuiltTrack } from '../TrackBuilder';
import { installHardShortcut } from '../hardShortcut';
import { dressHardShortcut } from '../hardShortcutLook';
import { hintSteps, installShortcutCorridor, installShortcutHints, type ShortcutCorridor } from '../shortcutHints';
import { BER, distToPolyline, filterTriangles } from '../props/berlin/kit';
import { BERLIN, BERLIN_POINTS, SPREE } from '../props/berlin/layout';
import { GATE_DEPTH, GATE_PIERS, BERLIN_HARD, buildBerlinDecor, type BerlinDecor } from '../props/berlin/decor';
import type { Nuit89Info } from '../props/berlin/nuit89';
import { groundKind } from '../props/berlin/ville';
import { lightenMeshes } from '../props/common/compact';
import { createGroundDetail, keepTriangles, coordSteps } from '../props/common/groundDetail';
import { splitInstances, splitIntoSectors } from '../props/common/sectors';
import { weldSteps } from '../props/common/simplify';
import { addCrotte, type CrotteSpot } from '../props/common/crotte';
import { runSteps, type Steps } from '../../core/steps';

/** Crotte géante signature : sur le toit des bureaux modernes, face à la première ligne droite (loin des trois pans du Mur de nuit89). */
const CROTTE: CrotteSpot = { x: -133, y: 20.8, z: -181, face: [-135, -80], size: 16, light: 'mini' };

export const meta = cityMeta('berlin');

export const BERLIN_ROAD_HALF_WIDTH = 9;
export const BERLIN_WALL_HALF_WIDTH = 14;
export const BERLIN_EMBANKMENT = 6;
export const BERLIN_GROUND_Y = -1.2;
export const BERLIN_WATER_Y = -0.95;
const SAMPLES = 2000;

/** Surfaces (docs/research-berlin.md §3 ; recommandations de types.ts). */
export const BERLIN_COBBLES_GRIP = 0.95;
export const BERLIN_COBBLES_SPEED = 0.98;
export const BERLIN_PUDDLE_GRIP = 0.75;
export const BERLIN_RAIL_GRIP = 0.9;

/** Raccourci du Checkpoint : couloir pavé de 7 m le long de la corde z = 200. */
export const BERLIN_SHORTCUT = { halfWidth: 3.5, grip: 0.9, speedMult: 1 } as const;

/** Piles de la Porte : rayon des cylindres d'obstacle (5 par pile, tous les 2 m). */
export const GATE_OBSTACLE_RADIUS = 0.8;

export const BERLIN_LAUNCH_UP_BIG = 16;

/** Talus et nappe d'origine : retirés par `finishMeshes` (la ville a son propre sol). */
const BERLIN_VERGE = 0x9e9d98;
/** Bas-côtés en dalles de granit clair. */
const BERLIN_OFFROAD = 0xcabd9f;

const PAD_ANCHORS: Array<{ at: readonly [number, number]; lateral: number }> = [
  { at: [-52, 0], lateral: 0 }, // après la Porte
  { at: [290, 142], lateral: -3 }, // Oberbaumbrücke (entrée)
  { at: [290, 60], lateral: 3 }, // Oberbaumbrücke (sortie)
  { at: [62, 0], lateral: 3 }, // Unter den Linden
];
const ITEM_ANCHORS: Array<{ at: readonly [number, number]; count: number }> = [
  { at: [-238, -170], count: 4 },
  { at: [60, 200], count: 5 },
  { at: [102, 0], count: 4 },
];
/** Portes de checkpoint (ancres monde → t). Aucune dans la boucle du Checkpoint (raccourci légal). */
const CHECKPOINT_ANCHORS: Array<readonly [number, number]> = [
  [-135, -70],
  [-240, -170],
  [-375, -125],
  [-326, 0],
  [-293, 98],
  [-196, 201],
  [-18, 201],
  [130, 200],
  [290, 110],
  [279, 10],
  [180, 0],
  [80, 0],
];
const PUDDLES: Array<{ at: readonly [number, number]; lateral: number; r: number }> = [
  { at: [-320, 45], lateral: -3.5, r: 2.2 },
  { at: [-296, 85], lateral: 3, r: 2.0 },
  { at: [-295, 112], lateral: -2, r: 1.8 },
];
const RAIL_LATERAL = -3;

export interface BerlinFeatures {
  /** Abscisses (m) des zones pavées. */
  cobbles: Array<[number, number]>;
  bridge: [number, number];
  oberbaum: [number, number];
  potsdam: [number, number];
  alex: [number, number];
  /** Obstacles fixes des piles de la Porte (indices dans movingObstacles). */
  gateObstacles: number[];
  corridor: ShortcutCorridor;
  shortcutPath: THREE.Vector3[];
  puddles: Array<{ x: number; z: number; r: number }>;
  /** Grand tremplin du pont de la Spree. */
  rampT: number;
  decor: BerlinDecor;
}

export interface BerlinTrack extends BuiltTrack {
  features: BerlinFeatures;
  movingObstacles: { position: THREE.Vector3; radius: number }[];
  /** Variante « Nuit du 9 novembre 1989 » : le Mur, la foule, les voitures, les lumières. */
  nuit89?: Nuit89Info;
}


/** `nuit89` : même circuit, la nuit où le Mur s'ouvre. Le registre applique le miroir générique (`variants/mirror.ts`). */
export function* trackSteps(opts: TrackCreateOptions = {}): Steps<BerlinTrack> {
  return yield* berlinSteps(opts.variant === 'nuit89');
}

export function createTrack(opts: TrackCreateOptions = {}): BerlinTrack {
  return runSteps(trackSteps(opts));
}

export function* berlinSteps(nuit89 = false): Steps<BerlinTrack> {
  // propres à cette construction : une autre peut avancer entre deux étapes (core/steps.ts)
  const _v = new THREE.Vector3();
  const R = BERLIN_ROAD_HALF_WIDTH;
  const W = BERLIN_WALL_HALF_WIDTH;
  // Spline de pré-calcul (mêmes paramètres que buildTrack ⇒ mêmes t).
  const pre = new TrackSpline(BERLIN_POINTS, R, W, SAMPLES, BERLIN_EMBANKMENT, BERLIN_GROUND_Y);
  const tAt = (x: number, z: number): number => pre.project(_v.set(x, 0, z)).t;
  const rampT = tAt(BERLIN.rampFoot[0], BERLIN.rampFoot[1]);
  yield;

  const track = buildTrack({
    name: nuit89 ? 'Berlin — Nuit de 1989' : 'Berlin — Spree Express',
    controlPoints: BERLIN_POINTS,
    roadHalfWidth: R,
    wallHalfWidth: W,
    samples: SAMPLES,
    embankmentWidth: BERLIN_EMBANKMENT,
    groundY: BERLIN_GROUND_Y,
    groundSize: 2400,
    ramps: [{ t: rampT, lateral: 0, halfWidth: 4.5, length: 6, height: 1.8, launchUp: BERLIN_LAUNCH_UP_BIG }],
    boostPads: PAD_ANCHORS.map((p) => ({ t: tAt(p.at[0], p.at[1]), lateral: p.lateral, length: 8, halfWidth: 2 })),
    itemBoxRows: ITEM_ANCHORS.map((r) => ({ t: tAt(r.at[0], r.at[1]), count: r.count })),
    checkpoints: [0, ...CHECKPOINT_ANCHORS.map(([x, z]) => tAt(x, z))],
    spawnBehind: 5,
    // Belle journée d'été : ciel bleu franc, soleil doré, brume légère qui laisse voir l'horizon.
    environment: {
      skyColor: 0x9fcdf0,
      fogColor: 0xcfe3ee,
      fogNear: 260,
      fogFar: 1150,
      light: { sunColor: 0xfff0d2, sunIntensity: 2.5, hemiSky: 0xdcebf8, hemiGround: 0xa08f70, hemiIntensity: 1.5 },
    },
    palette: {
      asphalt: BER.asphalt,
      roadLine: 0xf2f0ea,
      curbA: BER.yellow, // jaune des rames U-Bahn
      curbB: 0x3a3e45, // anthracite
      offroad: BERLIN_OFFROAD,
      grass: BERLIN_VERGE,
      wallColors: [0xf4ead2, 0x2f9a94], // crème et bleu-vert
      wallTop: 0xfffaf0,
      padGlow: 0xf2c200,
      padBase: 0x2b2f38,
    },
  }) as BerlinTrack;
  yield;

  const spline = track.spline;
  const L = track.length;
  if (Math.abs(L - pre.length) > 1e-6) throw new Error('berlin : spline de pré-calcul incohérente');
  const sAt = (x: number, z: number): number => spline.project(_v.set(x, 0, z)).t * L;
  const wrapS = (s: number): number => ((s % L) + L) % L;

  // ------------------------------------------------------------------ Zones (abscisses)
  /** Abscisses d'entrée/sortie d'un plan d'eau (centre de route dans la Spree, + marge). */
  const riverSpan = (sMid: number, margin: number): [number, number] => {
    let a = sMid;
    let b = sMid;
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    const wet = (s: number): boolean => {
      spline.frameAt(s, p, t, r);
      return distToPolyline(SPREE.pts, p.x, p.z) < SPREE.half;
    };
    while (wet(a - 1)) a -= 1;
    while (wet(b + 1)) b += 1;
    return [a - margin, b + margin];
  };
  const bridge = riverSpan(sAt(155, 0), 5);
  const oberbaum = riverSpan(sAt(290, 100), 6);
  const potsdam: [number, number] = [sAt(-324, 30), sAt(-297, 128)];
  const alex: [number, number] = [sAt(290, 30), sAt(225, 0)];
  const gateS = sAt(BERLIN.gate[0], BERLIN.gate[1]);
  const cobbles: Array<[number, number]> = [
    [wrapS(-40), L],
    [0, gateS + 40],
    [bridge[0] - 4, bridge[1] + 4],
  ];
  const inCobbles = (s: number): boolean => {
    for (const [a, b] of cobbles) if (s >= a && s <= b) return true;
    return false;
  };
  const inRange = (s: number, r: [number, number]): boolean => s >= r[0] && s <= r[1];

  const puddles = PUDDLES.map((pd) => {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    spline.frameAt(sAt(pd.at[0], pd.at[1]), p, t, r);
    p.addScaledVector(r, pd.lateral);
    return { x: p.x, z: p.z, r: pd.r };
  });

  // ------------------------------------------------------------------ Requête de sol enrichie
  const baseSample = track.sampleGround;
  const probe = new THREE.Vector3();
  const sampleGround = (x: number, z: number): GroundHit | null => {
    const hit = baseSample(x, z);
    if (!hit) return null;
    // grip/speedMult déjà réécrits par TrackSpline.sampleGround (bonus de dévers) : on les module (×).
    if (hit.surface !== 'road') return hit;
    const pr = spline.project(probe.set(x, 0, z));
    const s = pr.t * L;
    for (let i = 0; i < puddles.length; i++) {
      const pd = puddles[i];
      const dx = x - pd.x;
      const dz = (z - pd.z) / 0.7;
      if (dx * dx + dz * dz < pd.r * pd.r) {
        hit.surface = 'cobbles';
        hit.grip = (hit.grip ?? 1) * BERLIN_PUDDLE_GRIP;
        return hit;
      }
    }
    if (inCobbles(s)) {
      hit.surface = 'cobbles';
      hit.grip = (hit.grip ?? 1) * BERLIN_COBBLES_GRIP;
      hit.speedMult = (hit.speedMult ?? 1) * BERLIN_COBBLES_SPEED;
    } else if ((inRange(s, potsdam) || inRange(s, alex)) && Math.abs(pr.lateral - RAIL_LATERAL) < 0.9) {
      hit.grip = (hit.grip ?? 1) * BERLIN_RAIL_GRIP;
    }
    return hit;
  };
  track.sampleGround = sampleGround;

  // ------------------------------------------------------------------ Porte de Brandebourg : piles solides
  const obstacles: { position: THREE.Vector3; radius: number }[] = [];
  const gateObstacles: number[] = [];
  {
    // repère de la Porte : x local = nord (−z monde), z local = est (+x monde)
    for (const px of GATE_PIERS) {
      if (Math.abs(px) > W + 1) continue;
      for (let zl = -GATE_DEPTH / 2; zl <= GATE_DEPTH / 2 + 1e-6; zl += 2) {
        gateObstacles.push(obstacles.length);
        obstacles.push({ position: new THREE.Vector3(BERLIN.gate[0] + zl, 0, BERLIN.gate[1] - px), radius: GATE_OBSTACLE_RADIUS });
      }
    }
  }
  track.movingObstacles = obstacles;

  // ------------------------------------------------------------------ Terrain : Spree sous les ponts
  const terrain = track.root.getObjectByName('terrain') as THREE.Mesh;
  filterTriangles(terrain.geometry, (cx, _cy, cz, area) => {
    if (area > 400) return true; // sol géant
    if (distToPolyline(SPREE.pts, cx, cz) > SPREE.half + 0.5) return true;
    return Math.abs(spline.lateralOf(cx, cz)) <= W + 0.4;
  });
  yield;

  // ------------------------------------------------------------------ Raccourci du Checkpoint (corde z = 200)
  const cordZ = BERLIN.cordZ;
  let xIn: number = BERLIN.cordX0;
  let xOut: number = BERLIN.cordX1;
  for (let x = BERLIN.cordX0 - 30; x < -107; x += 0.5) {
    if (Math.abs(spline.lateralOf(x, cordZ)) > R + 1) {
      xIn = x;
      break;
    }
  }
  for (let x = BERLIN.cordX1 + 30; x > -107; x -= 0.5) {
    if (Math.abs(spline.lateralOf(x, cordZ)) > R + 1) {
      xOut = x;
      break;
    }
  }
  const shortcutPath: THREE.Vector3[] = [];
  {
    const n = Math.max(2, Math.round((xOut - xIn) / 15));
    for (let i = 0; i <= n; i++) shortcutPath.push(new THREE.Vector3(xIn + ((xOut - xIn) * i) / n, 0, cordZ));
  }
  const entryT = spline.project(_v.copy(shortcutPath[0])).t;
  const exitT = spline.project(_v.copy(shortcutPath[shortcutPath.length - 1])).t;
  const corridor = installShortcutCorridor(track, {
    path: shortcutPath,
    halfWidth: BERLIN_SHORTCUT.halfWidth,
    entryT,
    exitT,
    surface: 'cobbles',
    grip: BERLIN_SHORTCUT.grip,
    speedMult: BERLIN_SHORTCUT.speedMult,
  });

  // ------------------------------------------------------------------ Décor
  const decor = yield* buildBerlinDecor({
    track,
    groundY: BERLIN_GROUND_Y,
    waterY: BERLIN_WATER_Y,
    s: { bridge, oberbaum, potsdam, alex },
    corridor: { x0: xIn, x1: xOut, z: cordZ, half: BERLIN_SHORTCUT.halfWidth },
    puddles,
    railLateral: RAIL_LATERAL,
    nuit89,
  });

  // ------------------------------------------------------------------ Animations : U-Bahn, tramway, restaurant tournant
  const tp = decor.trainPath;
  const TRAIN_PERIOD = 16;
  const trainZ = (time: number): number => {
    const c = ((time % TRAIN_PERIOD) + TRAIN_PERIOD) % TRAIN_PERIOD;
    const ease = (u: number): number => u * u * (3 - 2 * u);
    let f: number;
    if (c < 2) f = 0;
    else if (c < 8) f = ease((c - 2) / 6);
    else if (c < 10) f = 1;
    else f = 1 - ease((c - 10) / 6);
    return tp.zMin + (tp.zMax - tp.zMin) * f;
  };
  track.addUpdater((_dt, time) => {
    decor.train.position.z = trainZ(time);
    decor.resto.rotation.y = time * 0.9;
    // tramway : aller-retour de 132 m, départs et arrêts adoucis
    const u = (time * 0.05) % 2;
    const f = Math.min(1, Math.max(0, ((u < 1 ? u : 2 - u) - 0.08) / 0.84));
    decor.tram.position.z = 4 + 132 * f * f * (3 - 2 * f);
  });

  // ------------------------------------------------------------------ Indices du raccourci (module commun)
  const hints = yield* hintSteps(track, {
    entryT,
    exitT,
    side: spline.lateralOf(shortcutPath[0].x, shortcutPath[0].z) >= 0 ? 'right' : 'left',
    entryLateral: Math.abs(spline.lateralOf(shortcutPath[0].x, shortcutPath[0].z)),
    pathPoints: shortcutPath,
    theme: 'berlin',
    name: 'Passage du Checkpoint',
    hintText: 'Abkürzung',
    corridor,
    dirtWidth: 2 * BERLIN_SHORTCUT.halfWidth - 0.6,
    pathColors: [0xb9a684, 0xa08d6e],
  });
  installShortcutHints(track, [hints]);
  if (decor.night) {
    track.variant = 'nuit89';
    track.nuit89 = decor.night;
  }
  yield;
  dressHardShortcut(track, installHardShortcut(track, BERLIN_HARD), 'berlin');
  yield* finishMeshes(track, decor, (s) => inCobbles(wrapS(s)));

  track.features = {
    cobbles,
    bridge,
    oberbaum,
    potsdam,
    alex,
    gateObstacles,
    corridor,
    shortcutPath,
    puddles,
    rampT,
    decor,
  };
  for (const name of ['berlinTrees']) splitInstances(track.root.getObjectByName(name) as THREE.InstancedMesh, 260);
  yield* lightenMeshes(track.root, { structures: 28, berlinTown: 28, terrain: 28, berlinGround: Infinity }, ['terrain']);
  addCrotte(track.root, nuit89 ? { ...CROTTE, glow: 0xb0b0b0 } : CROTTE);
  return track;
}

export function createBerlinTrack(nuit89 = false): BerlinTrack {
  return runSteps(berlinSteps(nuit89));
}

/**
 * Dernière passe de rendu, une fois les murs retouchés par le raccourci : talus de TrackBuilder retirés (la ville a son
 * sol), bandes soudées, motifs de pavés, de bitume et de dalles, puis fusion de ce qui partage un matériau. La nappe
 * d'origine, loin dessous, reste en filet de sécurité. Rien ici ne touche au sol de conduite (`sampleGround`).
 */
function* finishMeshes(track: BerlinTrack, decor: BerlinDecor, inCobbles: (s: number) => boolean): Steps<void> {
  const mesh = (name: string): THREE.Mesh => track.root.getObjectByName(name) as THREE.Mesh;
  const { spline } = track;
  const terrain = mesh('terrain');
  yield;
  const coords = yield* coordSteps(terrain.geometry, spline);
  const col = terrain.geometry.getAttribute('color') as THREE.BufferAttribute;
  const pos = terrain.geometry.getAttribute('position');
  const c = new THREE.Color();
  const sett = new THREE.Color(0xa1917a);
  const keep: number[] = [];
  for (let k = 0; k < coords.lat.length; k++) {
    const i = k * 3;
    if (c.fromBufferAttribute(col, i).getHex() === BERLIN_VERGE) {
      if (Math.hypot(pos.getX(i + 1) - pos.getX(i), pos.getZ(i + 1) - pos.getZ(i)) < 100) continue;
      for (let v = 0; v < 3; v++) pos.setY(i + v, -6);
    } else if (Math.abs(coords.lat[k]) < spline.roadHalfWidth - 1.2 && inCobbles(coords.s[k])) {
      for (let v = 0; v < 3; v++) col.setXYZ(i + v, sett.r, sett.g, sett.b);
    }
    keep.push(i);
  }
  yield;
  keepTriangles(terrain.geometry, keep);
  yield* weldSteps(terrain.geometry, 24, 0.009); // joints cachés par la sous-couche (cf. BerlinVille.underlay)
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
  const props = mesh('berlinProps');
  props.removeFromParent();
  absorb(walls, props);
  yield;
  splitIntoSectors(walls, 200);
  yield;
}

/** Verse la géométrie de `from` dans `into` (mêmes attributs, même matériau). */
function absorb(into: THREE.Mesh, from: THREE.Mesh): void {
  const g = mergeGeometries([into.geometry, from.geometry], false);
  if (!g) throw new Error(`Berlin : maillages ${into.name} et ${from.name} incompatibles`);
  into.geometry.dispose();
  from.geometry.dispose();
  into.geometry = g;
}
