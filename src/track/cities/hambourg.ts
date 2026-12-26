/**
 * Hambourg — « Hafen Grand Prix » (Milestone 3, DESIGN.md §7.3), ≈ 1 770 m.
 *
 * Sens de la course depuis t = 0 (ligne de départ, cap +X) :
 *  - t 0.00 → 0.06 : ligne droite de départ le long de la pointe de HafenCity, **Elbphilharmonie**
 *                    sur l'eau à gauche (monument héros, LOD + contour). Rangée de boîtes 1.
 *  - t 0.06 → 0.27 : virage à droite puis **Speicherstadt** (cap +Z) : entrepôts de brique, canaux,
 *                    **pont mobile** (signature : cycle 8 s, 5 s à plat / 3 s levé à 12° ⇒ tremplin
 *                    `launchUp` 13) puis S serré (R ≈ 22 m) et pont de fer vert sur le 2e canal.
 *  - t 0.27 → 0.40 : **Landungsbrücken** (cap −X, Elbe à gauche, pad 1, boîtes 2) puis **Alter
 *                    Elbtunnel** couvert (x −30 → −115, pad 2).
 *  - t 0.40 → 0.57 : **port à conteneurs** sur pavés mouillés (grip × 0,8) : grande chicane en
 *                    « bosse » vers l'Elbe sous deux portiques (pieds = obstacles), 2 cavaliers
 *                    (straddle carriers) qui traversent la piste. **Raccourci** : l'allée de 4 m
 *                    entre deux rangées de conteneurs, en ligne droite (≈ −35 m ≈ −1,2 s) — un
 *                    3e cavalier y passe régulièrement (risque de choc).
 *  - t 0.57 → 0.75 : virage à droite puis **Köhlbrandbrücke** (cap −Z) : montée à 10 m (≤ 10 %),
 *                    pylônes en A et haubans, **grand tremplin** (16) au sommet, descente au-dessus
 *                    du bassin.
 *  - t 0.75 → 1.00 : virage à droite puis **Reeperbahn** (néons génériques, guirlandes) en léger S,
 *                    clocher vert du **Michel** en fond, pad 3, boîtes 3, retour à l'Elbphilharmonie.
 *
 * Règles du moteur respectées sans modifier TrackBuilder :
 *  - aucune portion non adjacente n'est à moins de 2 × (W + 4) = 34 m (min ≈ 80 m, testé) ;
 *  - le pont mobile, l'allée-raccourci et les pavés mouillés sont implémentés en enveloppant
 *    `sampleGround` / `project` (cf. `createTrack`) ;
 *  - obstacles mobiles exposés via `movingObstacles` et animés par `update()`.
 *
 * À FACTORISER dans TrackBuilder (suggestion) : enveloppes de surface par plage d'abscisse
 * (« zones » : grip/speedMult/surface), tremplins dynamiques (hauteur fonction du temps),
 * passages hors-corridor (raccourcis avec murs propres), découpe du talus sous les ponts.
 */
import * as THREE from 'three';
import type { GroundHit, RampInfo, TrackCreateOptions, TrackProjection } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TrackSpline, buildTrack, mulberry32, type BuiltTrack } from '../TrackBuilder';
import { lightenMeshes } from '../props/common/compact';
import { createGroundDetail, keepTriangles, coordSteps } from '../props/common/groundDetail';
import { splitInstances, splitIntoSectors } from '../props/common/sectors';
import { weldSteps } from '../props/common/simplify';
import { filterSteps, type Rect } from '../props/hambourg/kit';
import { groundKind } from '../props/hambourg/ville';
import { buildHambourgDecor, type HambourgDecorResult } from '../props/hambourg/decor';
import type { HambourgDetails } from '../props/hambourg/details';
import { hintSteps, installShortcutHints } from '../shortcutHints';
import { installHafenfest, type HafenfestInfo } from '../props/hambourg/hafenfest';
import { applyHambourgRain, type HambourgRainInfo } from '../props/hambourg/rain';
import { HAMBOURG_ENVIRONMENT, buildHambourgSky, type HambourgSky } from '../props/hambourg/sky';
import { addCrotte, type CrotteSpot } from '../props/common/crotte';
import { runSteps, type Steps } from '../../core/steps';

/** Crotte géante signature : sur le toit du hangar à bananes, droit devant à la sortie des conteneurs. */
const CROTTE: CrotteSpot = { x: -422, y: 9, z: 320, face: [-340, 320], size: 16 };

export const meta = cityMeta('hambourg');

/** Arc de cercle échantillonné (degrés), centre (cx, cz). */
function arc(cx: number, cz: number, r: number, a0: number, a1: number, n: number, y = 0): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push([cx + r * Math.cos(a), y, cz + r * Math.sin(a)]);
  }
  return out;
}

export const HAMBOURG_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  // Ligne de départ (cap +X), Elbphilharmonie à gauche
  [0, 0, 0],
  [50, 0, 0],
  [95, 0, 0],
  ...arc(95, 55, 55, -90, 0, 4).slice(1),
  // Speicherstadt (cap +Z) : pont mobile sur le canal z ∈ [104, 116]
  [150, 0, 80],
  [150, 0, 110],
  [150, 0, 138],
  [138, 0, 170],
  [122, 0, 200],
  [124, 0, 228],
  [140, 0, 255],
  [150, 0, 275],
  ...arc(105, 275, 45, 0, 90, 4).slice(1),
  // Landungsbrücken puis Alter Elbtunnel (cap −X)
  [60, 0, 320],
  [0, 0, 320],
  [-60, 0, 320],
  [-120, 0, 320],
  // Port à conteneurs : chicane en bosse vers l'Elbe (l'allée-raccourci suit z = 320)
  [-145, 0, 320],
  [-170, 0, 332],
  [-195, 0, 362],
  [-230, 0, 378],
  [-265, 0, 362],
  [-290, 0, 332],
  [-315, 0, 320],
  [-345, 0, 320],
  [-370, 0, 320],
  ...arc(-370, 275, 45, 90, 180, 4).slice(1),
  // Köhlbrandbrücke (cap −Z), sommet ≈ 10 m vers z = 140
  [-415, 1.2, 245],
  [-415, 4, 215],
  [-415, 7, 185],
  [-415, 9.2, 160],
  [-415, 10, 140],
  [-415, 9.6, 122],
  [-415, 8, 102],
  [-415, 5.6, 82],
  [-415, 3, 62],
  [-415, 0.8, 44],
  ...arc(-370, 30, 45, 180, 270, 4).slice(1),
  // Reeperbahn (cap +X) en léger S, Michel au nord
  [-330, 0, -15],
  [-290, 0, -10],
  [-250, 0, 0],
  [-210, 0, -10],
  [-170, 0, -20],
  [-130, 0, -14],
  [-90, 0, -3],
  [-50, 0, 0],
];

export const ROAD_HALF_WIDTH = 9;
export const WALL_HALF_WIDTH = 13;
export const EMBANKMENT_WIDTH = 30;
export const GROUND_Y = -1.5;
export const WATER_Y = -1.2;
const VERGE = 0x8a8174;

/** Plans d'eau (Elbe, bassins, canaux de la Speicherstadt). Les ponts passent au-dessus. */
export const WATER_RECTS: Record<'elbe' | 'harbour' | 'kohlbrand' | 'canal1' | 'canal2', Rect> = {
  elbe: { x0: -980, x1: 760, z0: 425, z1: 1150 },
  harbour: { x0: -30, x1: 760, z0: -720, z1: -48 },
  kohlbrand: { x0: -980, x1: -440, z0: 160, z1: 208 },
  canal1: { x0: 40, x1: 760, z0: 104, z1: 116 },
  canal2: { x0: 40, x1: 760, z0: 262, z1: 271 },
};

/** Pont mobile de la Speicherstadt (DESIGN §7.3). */
export const DECK = {
  /** Point de charnière (début du tablier) et direction de la course. */
  hinge: [150, 103] as const,
  length: 14,
  maxAngleDeg: 12,
  cycle: 8,
  /** 0–5 s à plat, 5–5.5 levée, 5.5–7.5 levé, 7.5–8 descente. */
  flat: 5,
  rise: 0.5,
  launchUp: 13,
};

/** Allée-raccourci du port (4 m utiles entre conteneurs). */
export const ALLEY = {
  a: [-142, 320] as const,
  b: [-342, 320] as const,
  /** Demi-largeur libre (m) : le kart (rayon 0.9) est arrêté à |v| = HALF − 0.9. */
  half: 2,
  /** Demi-largeur de la zone de capture (m) au-delà de laquelle on retombe sur les murs normaux. */
  capture: 6,
  floorY: 0,
};

export const PORT_GRIP = 0.8;
const KOHLBRAND_LAUNCH_UP = 16; // DESIGN : RAMP_LAUNCH_UP_BIG
const RAMP_FOOT: readonly [number, number] = [-415, 148];

const PAD_ANCHORS: Array<{ at: readonly [number, number]; lateral: number }> = [
  { at: [70, 320], lateral: 0 }, // Landungsbrücken
  { at: [-72, 320], lateral: -3 }, // Alter Elbtunnel
  { at: [-235, -4], lateral: 3 }, // Reeperbahn
];
const ITEM_ANCHORS: Array<{ at: readonly [number, number]; count: number }> = [
  { at: [55, 0], count: 4 },
  { at: [-5, 320], count: 5 },
  { at: [-312, -13], count: 4 },
];
/** Portes de checkpoint (ancres monde → t). Aucune entre les deux bouches de l'allée. */
const CHECKPOINT_ANCHORS: Array<readonly [number, number]> = [
  [140, 30],
  [150, 150],
  [126, 215],
  [110, 320],
  [-20, 320],
  [-100, 320],
  [-136, 320],
  [-356, 320],
  [-415, 215],
  [-415, 110],
  [-395, 0],
  [-250, 0],
  [-120, -12],
];
/** Portiques (RTG) au-dessus de la chicane du port : pieds = obstacles fixes. */
const GANTRY_ANCHORS: Array<readonly [number, number]> = [
  [-180, 344],
  [-280, 345],
];
/** Cavaliers qui traversent la piste (ancre sur la piste, période, phase). */
const CARRIER_TRACK: Array<{ at: readonly [number, number]; period: number; phase: number }> = [
  { at: [-212, 372], period: 9, phase: 0 },
  { at: [-262, 366], period: 11, phase: 2.1 },
];
const CARRIER_ALLEY = { x: -232, period: 7, phase: 0.6, amplitude: 7 };
export const CARRIER_RADIUS = 2.3;
export const GANTRY_LEG_RADIUS = 0.7;
const GANTRY_LEG_LATERAL = 11.3;

export interface HambourgFeatures {
  deck: { s0: number; length: number; ramp: RampInfo; angle: number };
  alley: { tA: number; tB: number; length: number; origin: THREE.Vector3; dir: THREE.Vector3; right: THREE.Vector3 };
  /** Plage d'abscisse (m) des pavés mouillés du port. */
  wet: [number, number];
  tunnel: [number, number];
  /** Obstacles mobiles (indices dans movingObstacles). */
  carriers: number[];
  gantryLegs: number[];
  water: Rect[];
  decor: HambourgDecorResult;
}

export interface HambourgTrack extends BuiltTrack {
  features: HambourgFeatures;
  /** Détails locaux (Fischmarkt, Fischbrötchen, Franzbrötchen, Strandkörbe, Barkassen, mouettes). */
  details: HambourgDetails;
  /** Variante « sous la pluie » (absent en variante normale). */
  rain?: HambourgRainInfo;
  /** Variante « Hafengeburtstag » (absent sinon). */
  hafenfest?: HafenfestInfo;
  /** Ciel nordique : nuages bas low-poly (1 draw call), dérive animée. */
  sky: HambourgSky;
}


export function* trackSteps(opts?: TrackCreateOptions): Steps<HambourgTrack> {
  // propres à cette construction : une autre peut avancer entre deux étapes (core/steps.ts)
  const _v = new THREE.Vector3();
  // Spline de pré-calcul (mêmes paramètres que celle du buildTrack ⇒ mêmes t).
  const pre = new TrackSpline(HAMBOURG_POINTS, ROAD_HALF_WIDTH, WALL_HALF_WIDTH, 2000, EMBANKMENT_WIDTH, GROUND_Y);
  const tAt = (x: number, z: number): number => pre.project(_v.set(x, 0, z)).t;
  const L0 = pre.length;
  // Virages relevés (auto) : plats sur le pont mobile, dans l'Elbtunnel et sur la Köhlbrandbrücke (y > 0.8).
  const bankFlat: Array<readonly [number, number]> = [];
  {
    const td = tAt(DECK.hinge[0], DECK.hinge[1]);
    bankFlat.push([td - 10 / L0, td + (DECK.length + 10) / L0]);
    bankFlat.push([tAt(-30, 320) - 6 / L0, tAt(-115, 320) + 6 / L0]);
    // Port à conteneurs : cavaliers et portiques enjambent la chaussée (pieds au sol d'origine).
    for (const c of [...CARRIER_TRACK.map((k) => k.at), ...GANTRY_ANCHORS]) {
      const tc = tAt(c[0], c[1]);
      bankFlat.push([tc - 25 / L0, tc + 25 / L0]);
    }
    let i0 = -1;
    for (let i = 0; i <= pre.n; i++) {
      const up = i < pre.n && pre.py[i] > 0.8;
      if (up && i0 < 0) i0 = i;
      if (!up && i0 >= 0) {
        bankFlat.push([(i0 * pre.ds - 8) / L0, (i * pre.ds + 8) / L0]);
        i0 = -1;
      }
    }
  }
  yield;

  const track = buildTrack({
    name: 'Hambourg — Hafen Grand Prix',
    controlPoints: HAMBOURG_POINTS,
    roadHalfWidth: ROAD_HALF_WIDTH,
    wallHalfWidth: WALL_HALF_WIDTH,
    embankmentWidth: EMBANKMENT_WIDTH,
    groundY: GROUND_Y,
    groundSize: 2400,
    ramps: [{ t: tAt(RAMP_FOOT[0], RAMP_FOOT[1]), lateral: 0, halfWidth: 4.5, length: 6, height: 1.8, launchUp: KOHLBRAND_LAUNCH_UP }],
    boostPads: PAD_ANCHORS.map((p) => ({ t: tAt(p.at[0], p.at[1]), lateral: p.lateral, length: 8, halfWidth: 2 })),
    itemBoxRows: ITEM_ANCHORS.map((r) => ({ t: tAt(r.at[0], r.at[1]), count: r.count })),
    checkpoints: [0, ...CHECKPOINT_ANCHORS.map(([x, z]) => tAt(x, z))],
    bank: { flat: bankFlat },
    // v2 : ciel nordique « gris-mouette », brume froide, soleil blanc-bleuté (props/hambourg/sky.ts)
    environment: HAMBOURG_ENVIRONMENT,
    palette: {
      asphalt: 0x4a4f57,
      roadLine: 0xf2efe6,
      curbA: 0xc8102e, // rouge hanséatique
      curbB: 0xf4f4f4,
      offroad: 0x7d756b, // pavés de quai
      grass: VERGE, // talus et nappe d'origine : retirés par finishMeshes
      wallColors: [0xc8102e, 0xf4f4f4],
      wallTop: 0xdadada,
      padGlow: 0x3ad7ff,
      padBase: 0x1d2f4d,
    },
  }) as HambourgTrack;
  yield;

  const spline = track.spline;
  const L = track.length;
  const W = WALL_HALF_WIDTH;
  const R = ROAD_HALF_WIDTH;
  if (Math.abs(L - L0) > 1e-6) throw new Error('hambourg : spline de pré-calcul incohérente');
  const sAt = (x: number, z: number): number => spline.project(_v.set(x, 0, z)).t * L;

  // ------------------------------------------------------------------ Pont mobile
  const deckS0 = sAt(DECK.hinge[0], DECK.hinge[1]);
  const deckFoot = new THREE.Vector3();
  const deckFwd = new THREE.Vector3();
  const deckRight = new THREE.Vector3();
  spline.frameAt(deckS0, deckFoot, deckFwd, deckRight);
  const deckRamp: RampInfo = { position: deckFoot.clone(), forward: deckFwd.clone(), launchUp: DECK.launchUp };
  track.ramps.push(deckRamp);
  const deckState = { angle: 0 };
  const deckAngleAt = (time: number): number => {
    const c = ((time % DECK.cycle) + DECK.cycle) % DECK.cycle;
    const max = (DECK.maxAngleDeg * Math.PI) / 180;
    if (c < DECK.flat) return 0;
    if (c < DECK.flat + DECK.rise) return (max * (c - DECK.flat)) / DECK.rise;
    if (c < DECK.cycle - DECK.rise) return max;
    return (max * (DECK.cycle - c)) / DECK.rise;
  };

  // ------------------------------------------------------------------ Allée-raccourci
  const alleyOrigin = new THREE.Vector3(ALLEY.a[0], ALLEY.floorY, ALLEY.a[1]);
  const alleyDir = new THREE.Vector3(ALLEY.b[0] - ALLEY.a[0], 0, ALLEY.b[1] - ALLEY.a[1]);
  const alleyLen = alleyDir.length();
  alleyDir.normalize();
  const alleyRight = new THREE.Vector3(-alleyDir.z, 0, alleyDir.x);
  const tA = tAt(ALLEY.a[0], ALLEY.a[1]);
  const tB = tAt(ALLEY.b[0], ALLEY.b[1]);
  const alleyUV = (x: number, z: number, out: { u: number; v: number }): boolean => {
    const dx = x - alleyOrigin.x;
    const dz = z - alleyOrigin.z;
    out.u = dx * alleyDir.x + dz * alleyDir.z;
    out.v = dx * alleyRight.x + dz * alleyRight.z;
    return out.u >= 0 && out.u <= alleyLen && Math.abs(out.v) <= ALLEY.capture;
  };

  // ------------------------------------------------------------------ Zones de surface
  const wetS0 = sAt(-118, 320);
  const wetS1 = sAt(-352, 320);
  const tunnelS0 = sAt(-30, 320);
  const tunnelS1 = sAt(-115, 320);

  // ------------------------------------------------------------------ Enveloppes sampleGround / project
  const uv = { u: 0, v: 0 };
  const probe = new THREE.Vector3();
  const alleyHit: GroundHit = {
    height: ALLEY.floorY,
    normal: new THREE.Vector3(0, 1, 0),
    surface: 'cobbles',
    grip: PORT_GRIP,
    speedMult: 1,
  };
  const alleyProj: TrackProjection = { t: 0, point: new THREE.Vector3(), tangent: alleyDir.clone(), lateral: 0 };

  /**
   * L'allée prend la main (sol + murs) quand le point est dans sa zone de capture ET :
   *  - soit dans la bande libre (|v| ≤ half) au-delà de la chaussée (|lat| > R) — bouches ;
   *  - soit hors du corridor normal (|lat| > W) — intérieur de l'allée, murs propres.
   * Sinon : piste normale (le kart longeant la chicane n'est pas affecté).
   */
  const inAlleyMode = (x: number, z: number, absLat: number): boolean => {
    if (absLat <= R) return false;
    if (!alleyUV(x, z, uv)) return false;
    return absLat > W || Math.abs(uv.v) <= ALLEY.half;
  };

  const sampleGround = (x: number, z: number): GroundHit | null => {
    const hit = spline.sampleGround(x, z);
    const pr = spline.project(probe.set(x, 0, z));
    const absLat = Math.abs(pr.lateral);
    if (inAlleyMode(x, z, absLat)) {
      // Le milieu de l'allée est à > W + talus de la piste : sol propre (objet dédié réutilisé).
      alleyHit.normal.set(0, 1, 0);
      return alleyHit;
    }
    if (!hit) return null;
    // grip/speedMult déjà réécrits par TrackSpline.sampleGround (bonus de dévers) : on les module (×).
    if (absLat > W) return hit;
    const s = pr.t * L;
    const d = s - deckS0;
    if (d >= 0 && d <= DECK.length && deckState.angle > 0) {
      const tn = Math.tan(deckState.angle);
      hit.height += d * tn;
      hit.normal.set(-tn * deckFwd.x, 1, -tn * deckFwd.z).normalize();
      if (deckState.angle > (2 * Math.PI) / 180) hit.surface = 'ramp';
      return hit;
    }
    if (hit.surface === 'road' && s >= wetS0 && s <= wetS1 && absLat <= R) {
      hit.surface = 'cobbles';
      hit.grip = (hit.grip ?? 1) * PORT_GRIP;
    }
    return hit;
  };

  const project = (p: THREE.Vector3): TrackProjection => {
    const pr = spline.project(p);
    if (!inAlleyMode(p.x, p.z, Math.abs(pr.lateral))) return pr;
    // Murs propres de l'allée : latéral artificiel ⇒ le mur du kart tombe à |v| = half − rayon.
    const sg = uv.v >= 0 ? 1 : -1;
    const lat = uv.v + sg * (W - ALLEY.half);
    alleyProj.t = tA + ((tB - tA) * uv.u) / alleyLen;
    alleyProj.point.set(p.x - alleyRight.x * lat, ALLEY.floorY, p.z - alleyRight.z * lat);
    alleyProj.lateral = lat;
    return alleyProj;
  };
  track.sampleGround = sampleGround;
  track.project = project;

  // ------------------------------------------------------------------ Obstacles
  const obstacles: { position: THREE.Vector3; radius: number }[] = [];
  const gantryLegs: number[] = [];
  const gantryFrames: Array<{ p: THREE.Vector3; tan: THREE.Vector3; right: THREE.Vector3 }> = [];
  for (const [gx, gz] of GANTRY_ANCHORS) {
    const p = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const right = new THREE.Vector3();
    spline.frameAt(sAt(gx, gz), p, tan, right);
    gantryFrames.push({ p: p.clone(), tan: tan.clone(), right: right.clone() });
    for (const side of [-1, 1]) {
      for (const along of [-3.5, 3.5]) {
        const q = p.clone().addScaledVector(right, side * GANTRY_LEG_LATERAL).addScaledVector(tan, along);
        gantryLegs.push(obstacles.length);
        obstacles.push({ position: q, radius: GANTRY_LEG_RADIUS });
      }
    }
  }
  interface CarrierPath {
    center: THREE.Vector3;
    dir: THREE.Vector3;
    amplitude: number;
    period: number;
    phase: number;
    index: number;
  }
  const carrierPaths: CarrierPath[] = [];
  for (const c of CARRIER_TRACK) {
    const p = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const right = new THREE.Vector3();
    spline.frameAt(sAt(c.at[0], c.at[1]), p, tan, right);
    carrierPaths.push({ center: p, dir: right, amplitude: W + 3, period: c.period, phase: c.phase, index: obstacles.length });
    obstacles.push({ position: p.clone(), radius: CARRIER_RADIUS });
  }
  {
    const center = new THREE.Vector3(CARRIER_ALLEY.x, ALLEY.floorY, ALLEY.a[1]);
    carrierPaths.push({
      center,
      dir: alleyRight.clone(),
      amplitude: CARRIER_ALLEY.amplitude,
      period: CARRIER_ALLEY.period,
      phase: CARRIER_ALLEY.phase,
      index: obstacles.length,
    });
    obstacles.push({ position: center.clone(), radius: CARRIER_RADIUS });
  }
  track.movingObstacles = obstacles;
  const carrierIndices = carrierPaths.map((c) => c.index);

  const setCarriers = (time: number): void => {
    for (let i = 0; i < carrierPaths.length; i++) {
      const c = carrierPaths[i];
      const k = Math.sin(((time + c.phase) / c.period) * Math.PI * 2);
      obstacles[c.index].position.copy(c.center).addScaledVector(c.dir, k * c.amplitude);
    }
  };
  setCarriers(0);

  // ------------------------------------------------------------------ Découpes du terrain
  const terrain = track.root.getObjectByName('terrain') as THREE.Mesh;
  const structures = track.root.getObjectByName('structures') as THREE.Mesh;
  const carrierS = CARRIER_TRACK.map((c) => sAt(c.at[0], c.at[1]));
  const inDeck = (s: number): boolean => s >= deckS0 - 0.2 && s <= deckS0 + DECK.length + 0.2;
  yield* filterSteps(terrain.geometry, (cx, _cy, cz, area) => {
    if (area > 400) return true; // sol géant
    const pr = spline.project(probe.set(cx, 0, cz));
    const lat = Math.abs(pr.lateral);
    const s = pr.t * L;
    if (inDeck(s) && lat <= W + 0.6) return false; // remplacé par le tablier animé
    return true;
  });
  yield;
  yield* filterSteps(structures.geometry, (cx, _cy, cz) => {
    const pr = spline.project(probe.set(cx, 0, cz));
    const s = pr.t * L;
    if (Math.abs(pr.lateral) < W - 1) return true; // tremplins
    if (inDeck(s)) return false;
    if (alleyUV(cx, cz, uv) && Math.abs(uv.v) < ALLEY.half + 0.6 && Math.abs(pr.lateral) > W - 0.5) return false;
    for (const cs of carrierS) if (Math.abs(spline.wrapDelta(s - cs)) < 3.2) return false;
    return true;
  });
  // ------------------------------------------------------------------ Décor
  const decor = yield* buildHambourgDecor({
    track,
    rand: mulberry32(1949),
    water: Object.values(WATER_RECTS),
    waterY: WATER_Y,
    deck: { s0: deckS0, length: DECK.length },
    alley: { origin: alleyOrigin, dir: alleyDir, right: alleyRight, length: alleyLen, half: ALLEY.half, carrierX: CARRIER_ALLEY.x },
    tunnel: [tunnelS0, tunnelS1],
    kohlbrandWater: WATER_RECTS.kohlbrand,
    gantries: gantryFrames,
    gantryLegLateral: GANTRY_LEG_LATERAL,
    carrierCount: carrierPaths.length,
    rain: opts?.variant === 'rain',
    fest: opts?.variant === 'hafenfest',
  });

  // ------------------------------------------------------------------ Animations
  const carrierObj = new THREE.Object3D();
  const carrierMesh = decor.carriers;
  const deckPivot = decor.deckPivot;
  const neonMat = decor.neonMaterial;
  const updateDynamic = (time: number): void => {
    deckState.angle = deckAngleAt(time);
    deckPivot.rotation.x = -deckState.angle;
    setCarriers(time);
    for (let i = 0; i < carrierPaths.length; i++) {
      const c = carrierPaths[i];
      const o = obstacles[c.index].position;
      carrierObj.position.set(o.x, c.center.y, o.z);
      carrierObj.rotation.set(0, Math.atan2(c.dir.x, c.dir.z), 0);
      carrierObj.updateMatrix();
      carrierMesh.setMatrixAt(i, carrierObj.matrix);
    }
    carrierMesh.instanceMatrix.needsUpdate = true;
    neonMat.color.setScalar(0.85 + 0.15 * Math.sin(time * 9) * Math.sin(time * 2.3));
  };
  updateDynamic(0);
  track.addUpdater((_dt, time) => updateDynamic(time));

  // ------------------------------------------------------------------ Détails locaux
  const { details } = decor;
  track.details = details;
  track.addUpdater((_dt, time) => details.update(time));

  track.features = {
    deck: {
      s0: deckS0,
      length: DECK.length,
      ramp: deckRamp,
      get angle(): number {
        return deckState.angle;
      },
    },
    alley: { tA, tB, length: alleyLen, origin: alleyOrigin, dir: alleyDir, right: alleyRight },
    wet: [wetS0, wetS1],
    tunnel: [tunnelS0, tunnelS1],
    carriers: carrierIndices,
    gantryLegs,
    water: Object.values(WATER_RECTS),
    decor,
  };

  // ------------------------------------------------------------------ Indices du raccourci (module commun)
  {
    const path = alleyHintPath(track.spline, alleyOrigin, alleyDir, alleyLen);
    const hints = yield* hintSteps(track, {
      entryT: spline.project(probe.copy(path[0])).t,
      exitT: spline.project(probe.copy(path[path.length - 1])).t,
      side: spline.lateralOf(path[0].x, path[0].z) >= 0 ? 'right' : 'left',
      entryLateral: Math.abs(spline.lateralOf(path[0].x, path[0].z)),
      pathPoints: path,
      theme: 'hambourg',
      name: 'Allée des conteneurs',
      carveWalls: false,
      dirtPath: false,
    });
    installShortcutHints(track, [hints]);
  }
  yield* finishMeshes(track, (s) => s >= wetS0 && s <= wetS1);

  // ------------------------------------------------------------------ Ciel nordique
  const sky = buildHambourgSky(mulberry32(1189), -130, 150);
  track.root.add(sky.clouds);
  track.sky = sky;
  track.addUpdater((_dt, time) => sky.update(time));

  if (opts?.variant === 'rain') {
    track.rain = applyHambourgRain(track);
    // Pluie : plafond bas et gris ardoise (les nuages ne prennent pas le brouillard).
    (sky.clouds.material as THREE.MeshBasicMaterial).color.setHex(0x7d8790);
  }
  yield;
  if (decor.fest) track.hafenfest = installHafenfest(track, decor.fest, WATER_Y, sky.clouds, decor.skyline, decor.neonMaterial);
  splitInstances(track.root.getObjectByName('hamburgTrees') as THREE.InstancedMesh, 340);
  splitInstances(track.root.getObjectByName('containers') as THREE.InstancedMesh, 260);
  yield;
  yield* lightenMeshes(track.root, { structures: 18, hamburgTown: 18, terrain: 18, neon: 28 }, ['terrain', 'structures']);
  addCrotte(track.root, CROTTE);
  return track;
}

export function createTrack(opts?: TrackCreateOptions): HambourgTrack {
  return runSteps(trackSteps(opts));
}

/** Tracé conseillé dans l'allée (axe), de la brèche du mur (|latéral| ≥ W − 0,5) à la sortie. */
export function alleyHintPath(spline: TrackSpline, origin: THREE.Vector3, dir: THREE.Vector3, length: number): THREE.Vector3[] {
  const W = spline.wallHalfWidth;
  const P = (u: number): THREE.Vector3 => origin.clone().addScaledVector(dir, u).setY(ALLEY.floorY);
  let uIn = 0;
  let uOut = length;
  for (let u = 0; u < length / 2; u += 0.5) {
    const q = P(u);
    if (Math.abs(spline.lateralOf(q.x, q.z)) > W - 0.5) {
      uIn = u;
      break;
    }
  }
  for (let u = length; u > length / 2; u -= 0.5) {
    const q = P(u);
    if (Math.abs(spline.lateralOf(q.x, q.z)) > W - 0.5) {
      uOut = u;
      break;
    }
  }
  const pts: THREE.Vector3[] = [];
  const n = Math.max(2, Math.round((uOut - uIn) / 20));
  for (let k = 0; k <= n; k++) pts.push(P(uIn + ((uOut - uIn) * k) / n));
  return pts;
}

/**
 * Dernière passe de rendu, une fois les murs retouchés par le raccourci : talus de TrackBuilder retirés (la ville a son
 * sol), bandes soudées, motifs de pavés, de bitume et de dalles, puis fusion de ce qui partage un matériau. La nappe
 * d'origine, loin dessous, reste en filet de sécurité. Rien ici ne touche au sol de conduite (`sampleGround`).
 */
function* finishMeshes(track: HambourgTrack, inWet: (s: number) => boolean): Steps<void> {
  const mesh = (name: string): THREE.Mesh => track.root.getObjectByName(name) as THREE.Mesh;
  const { spline } = track;
  const { ville } = track.features.decor;
  const terrain = mesh('terrain');
  const coords = yield* coordSteps(terrain.geometry, spline);
  const col = terrain.geometry.getAttribute('color') as THREE.BufferAttribute;
  const pos = terrain.geometry.getAttribute('position');
  const c = new THREE.Color();
  // pavés mouillés du port : une seule teinte bleutée, le dessin vient du motif
  const sett = new THREE.Color(0x747c88);
  const keep: number[] = [];
  for (let k = 0; k < coords.lat.length; k++) {
    const i = k * 3;
    if (c.fromBufferAttribute(col, i).getHex() === VERGE) {
      if (Math.hypot(pos.getX(i + 1) - pos.getX(i), pos.getZ(i + 1) - pos.getZ(i)) < 100) continue;
      for (let v = 0; v < 3; v++) pos.setY(i + v, -6);
    } else if (Math.abs(coords.lat[k]) < spline.roadHalfWidth - 1.2 && inWet(coords.s[k])) {
      for (let v = 0; v < 3; v++) col.setXYZ(i + v, sett.r, sett.g, sett.b);
    }
    keep.push(i);
  }
  yield;
  keepTriangles(terrain.geometry, keep);
  yield* weldSteps(terrain.geometry, 24, 0.009); // joints cachés par la sous-couche (cf. HambourgVille.underlay)
  const det = createGroundDetail();
  yield;
  det.applyTrack(terrain, spline, (s) => (inWet(s) ? 'sett' : 'asphalt'), () => 'slab');
  yield;
  const landGeo = ville.ground.build();
  yield;
  yield* weldSteps(landGeo, 40);
  const land = new THREE.Mesh(landGeo, terrain.material);
  yield;
  det.applyByColor(land, groundKind);
  absorb(terrain, land);
  terrain.renderOrder = 5; // après la ville : le sol caché par les façades n'est pas calculé

  const walls = mesh('structures');
  yield* weldSteps(walls.geometry, 24, 0.01);
  const props = mesh('hamburg-decor');
  props.removeFromParent();
  absorb(walls, props);
  yield;
  splitIntoSectors(walls, 200);
  yield;
}

/** Verse la géométrie de `from` dans `into` (mêmes attributs, même matériau). */
function absorb(into: THREE.Mesh, from: THREE.Mesh): void {
  const g = mergeGeometries([into.geometry, from.geometry], false);
  if (!g) throw new Error(`Hambourg : maillages ${into.name} et ${from.name} incompatibles`);
  into.geometry.dispose();
  from.geometry.dispose();
  into.geometry = g;
}
