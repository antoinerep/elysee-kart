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
 * Identité visuelle (v2) : bâti instancié berlinois (Altbauten Gründerzeit crème/gris à corniches alignées,
 * oriels, toits mansardés ; Plattenbauten RDA à loggias colorées à l'est), **Kiez** face à l'East Side
 * Gallery (trottoir berlinois, Späti, café, Imbiss, Litfaßsäulen, lanternes à gaz, dent creuse ouverte sur
 * un Hinterhof), coupole de verre translucide du Reichstag, Fernsehturm effilé, Weltzeituhr, ogives de
 * l'Oberbaumbrücke ; ciel pâle et lumière froide, bordures jaune U-Bahn / anthracite (cf. props/berlin/).
 *
 * Variantes : `createTrack(opts)` accepte les options du registre (ex. `variant`) ; le miroir éventuel
 * est appliqué par le système générique du registre, pas ici.
 */
import * as THREE from 'three';
import type { GroundHit, TrackCreateOptions } from '../../core/types';
import type { TrackMeta } from '../registry';
import { TrackSpline, buildTrack, type BuiltTrack } from '../TrackBuilder';
import { buildShortcutHints, installShortcutCorridor, installShortcutHints, type ShortcutCorridor } from '../shortcutHints';
import { BER, distToPolyline, filterTriangles, recolorTriangles } from '../props/berlin/kit';
import { BERLIN, BERLIN_POINTS, SPREE } from '../props/berlin/layout';
import { GATE_DEPTH, GATE_PIERS, buildBerlinDecor, type BerlinDecor } from '../props/berlin/decor';

export const meta: TrackMeta = { id: 'berlin', name: 'Spree Express', city: 'Berlin', country: 'DE', milestone: 'M4' };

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

/** Sol urbain (gris froid du granit berlinois) et trottoirs. */
const BERLIN_PAVING = 0x9e9d97;
const BERLIN_OFFROAD = 0xb4b3ad;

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
}

const _v = new THREE.Vector3();

/** Aucune variante spéciale : le registre applique le miroir générique (`variants/mirror.ts`). */
export function createTrack(opts: TrackCreateOptions = {}): BerlinTrack {
  void opts;
  return createBerlinTrack();
}

export function createBerlinTrack(): BerlinTrack {
  const R = BERLIN_ROAD_HALF_WIDTH;
  const W = BERLIN_WALL_HALF_WIDTH;
  // Spline de pré-calcul (mêmes paramètres que buildTrack ⇒ mêmes t).
  const pre = new TrackSpline(BERLIN_POINTS, R, W, SAMPLES, BERLIN_EMBANKMENT, BERLIN_GROUND_Y);
  const tAt = (x: number, z: number): number => pre.project(_v.set(x, 0, z)).t;
  const rampT = tAt(BERLIN.rampFoot[0], BERLIN.rampFoot[1]);

  const track = buildTrack({
    name: 'Berlin — Spree Express',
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
    // Ciel pâle et lumière froide et nette (hiver continental), loin du gris-mouette humide de Hambourg.
    environment: {
      skyColor: 0xc6d5e3,
      fogColor: 0xdde4ea,
      fogNear: 240,
      fogFar: 1000,
      light: { sunColor: 0xeef3ff, sunIntensity: 2.35, hemiSky: 0xdae4ee, hemiGround: 0x7b7f7a, hemiIntensity: 1.45 },
    },
    palette: {
      asphalt: BER.asphalt,
      roadLine: 0xf2f0ea,
      curbA: BER.yellow, // jaune des rames U-Bahn
      curbB: 0x3a3e45, // anthracite
      offroad: BERLIN_OFFROAD, // trottoirs en dalles
      grass: BERLIN_PAVING, // pavage urbain (talus + sol)
      wallColors: [0x9a9a98, 0xd8d4cc],
      wallTop: 0xe2ded6,
      padGlow: 0xf2c200,
      padBase: 0x2b2f38,
    },
  }) as BerlinTrack;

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

  // ------------------------------------------------------------------ Terrain : Spree sous les ponts, couleurs
  const terrain = track.root.getObjectByName('terrain') as THREE.Mesh;
  filterTriangles(terrain.geometry, (cx, _cy, cz, area) => {
    if (area > 400) return true; // sol géant
    if (distToPolyline(SPREE.pts, cx, cz) > SPREE.half + 0.5) return true;
    return Math.abs(spline.lateralOf(cx, cz)) <= W + 0.4;
  });
  const asphalt = new THREE.Color(BER.asphalt);
  const grass = new THREE.Color(BERLIN_PAVING);
  const offroad = new THREE.Color(BERLIN_OFFROAD);
  const cobA = new THREE.Color(0x8f8d88);
  const cobB = new THREE.Color(0x7e7c77);
  const lawn = new THREE.Color(BER.lawn);
  const lawnDark = new THREE.Color(0x6c9548);
  const same = (r: number, g: number, b: number, c: THREE.Color): boolean =>
    Math.abs(r - c.r) < 1e-3 && Math.abs(g - c.g) < 1e-3 && Math.abs(b - c.b) < 1e-3;
  recolorTriangles(terrain.geometry, (cx, _cy, cz, r, g, b) => {
    if (same(r, g, b, asphalt)) {
      const s = spline.project(probe.set(cx, 0, cz)).t * L;
      if (!inCobbles(s)) return null;
      return Math.floor(s / 1.2) % 2 === 0 ? cobA : cobB;
    }
    const tier = cx > -470 && cx < -150 && cz > -320 && cz < -30;
    if (tier && same(r, g, b, grass)) return lawn;
    if (tier && same(r, g, b, offroad)) return lawnDark;
    return null;
  });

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
  const decor = buildBerlinDecor({
    track,
    groundY: BERLIN_GROUND_Y,
    waterY: BERLIN_WATER_Y,
    s: { bridge, oberbaum, potsdam, alex },
    corridor: { x0: xIn, x1: xOut, z: cordZ, half: BERLIN_SHORTCUT.halfWidth },
    puddles,
    railLateral: RAIL_LATERAL,
  });

  // ------------------------------------------------------------------ Animations : U-Bahn, restaurant tournant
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
  });

  // ------------------------------------------------------------------ Indices du raccourci (module commun)
  const hints = buildShortcutHints(track, {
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
    pathColors: [0x8f8d88, 0x7e7c77],
  });
  installShortcutHints(track, [hints]);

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
  return track;
}

