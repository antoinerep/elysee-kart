/**
 * Venise — « Gran Premio dei Canali » (docs/research-cities-3.md §B4), ≈ 1,7 km.
 *
 * Une ville sans voitures : les karts roulent sur les **fondamenta** (quais de pierre) et les **ponts
 * en arc** (chaque pont = une bosse + un petit tremplin à la crête qui fait décoller légèrement).
 * Sens de la course depuis t = 0 (cap est) :
 *  - **Place Saint-Marc** (dallage, départ face à la basilique aux 5 coupoles), virage à droite autour
 *    du **campanile** de brique → Piazzetta (palais des Doges rose et blanc à gauche, Marciana à droite).
 *  - **Riva degli Schiavoni** (cap est, lagune à droite : gondoles, pieux rayés, vaporetti) : pont de la
 *    Paille (pont des Soupirs en vue à gauche), pont 2, **grand saut par-dessus un rio**, pont 3.
 *  - **Calli du petit centre** (cap nord) : chicane autour d'un campiello et de son puits, façades étroites
 *    ocre/rose/brique, linge tendu au-dessus de la piste, cheminées en entonnoir.
 *  - Rue du nord (cap ouest) : boucle autour d'un îlot ; le **raccourci** est la *calle stretta* droite
 *    (couloir de 6,4 m) qui passe sous un sottoportego.
 *  - **Pont du Rialto** (grande arche, boutiques) au-dessus du Grand Canal, puis la fondamenta de la
 *    rive ouest avec l'**acqua alta** (chaussée au ras de l'eau, surface 'water', éclaboussures).
 *  - Pont de bois (type Accademia) et retour sur la place.
 *
 * Variantes : le miroir est appliqué par le registre (`variants/mirror.ts`) ; « Carnaval » habille la ville
 * (`props/venise/carnaval.ts`) sans toucher au tracé, seuls six tas de confettis ralentissent un peu ; « Acqua alta »
 * (`props/venise/acqua.ts`, `acquaFlood.ts`) inonde cinq tronçons, chacun traversé par une passerelle de planches.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GroundHit, TrackCreateOptions } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { TrackSpline, buildTrack, type BuiltTrack } from '../TrackBuilder';
import { hintSteps, installShortcutCorridor, installShortcutHints, type ShortcutCorridor } from '../shortcutHints';
import { VEN, filterSteps, recolorTriangles } from '../props/venise/kit';
import { CARNAVAL_ENVIRONMENT, type CarnavalInfo } from '../props/venise/carnaval';
import { FORD_Y, RIALTO_RISE, RII, RIO_HALF, VENISE, VENISE_POINTS } from '../props/venise/layout';
import { buildVeniseDecor, groundPaving, type VeniseDecor } from '../props/venise/decor';
import { PAVING, pavingMaterial } from '../props/venise/ground';
import { lightenMeshes } from '../props/common/compact';
import { createGroundDetail, keepTriangles, type GroundKind } from '../props/common/groundDetail';
import { cullBeyond, splitIntoSectors } from '../props/common/sectors';
import { weldSteps } from '../props/common/simplify';
import { SplashSystem } from '../props/venise/water';
import { addCrotte, type CrotteSpot } from '../props/common/crotte';
import { ACQUA_ENVIRONMENT, ACQUA_ROAD, type AcquaInfo } from '../props/venise/acqua';
import { FLOOD_ZONES, boardAt, boardTop, boardMiddle, floodRule, zoneAtS } from '../props/venise/acquaFlood';
import * as T from '../../physics/tuning';
import { runSteps, type Steps } from '../../core/steps';

/** Crotte géante signature : sur un radeau, au bout de la lagune, droit devant sur toute la Riva. */
const CROTTE: CrotteSpot = { x: 435, y: -1, z: 135, face: [330, 102], size: 13, base: 'radeau', baseHeight: 1.8 };

export const meta = cityMeta('venise');

export const VENISE_ROAD_HALF_WIDTH = 8.5;
export const VENISE_WALL_HALF_WIDTH = 12;
export const VENISE_EMBANKMENT = 3;
/** Pied des talus du constructeur (ôtés : la ville est posée sur l'eau, cf. `props/venise/ground.ts`). */
export const VENISE_GROUND_Y = -1.2;
const SAMPLES = 2000;

/** Surfaces : dalles des places et des ponts (pavés), acqua alta, rio du grand saut. */
export const VENISE_COBBLES_GRIP = 0.95;
export const VENISE_COBBLES_SPEED = 0.98;
export const VENISE_FORD_GRIP = 0.78;
export const VENISE_FORD_SPEED = 0.82;
/** Rio du grand saut : qui tombe à l'eau barbote (plus lent) puis remonte sur le quai d'en face. */
export const VENISE_GAP_Y = -0.7;
export const VENISE_GAP_GRIP = 0.7;
export const VENISE_GAP_SPEED = 0.6;

/** Petits tremplins de crête (ponts) et grand saut du rio. */
export const VENISE_LAUNCH_UP_BUMP = 4.5;
export const VENISE_LAUNCH_UP_BIG = 11;
const BUMP_RAMP = { length: 4.5, height: 0.35 } as const;

/** Raccourci : calle stretta (couloir pavé de 6,4 m) le long de z = northZ. */
export const VENISE_SHORTCUT = { halfWidth: 3.2, grip: 0.9, speedMult: 1 } as const;

const Z = VENISE.rivaZ;
const N = VENISE.northZ;

const PAD_ANCHORS: Array<{ at: readonly [number, number]; lateral: number }> = [
  { at: [36, 0], lateral: 0 }, // place Saint-Marc
  { at: [300, Z], lateral: -3 }, // réception du grand saut
  { at: [404, N], lateral: 3 }, // sortie des calli
  { at: [-113, -150], lateral: 2.5 }, // pied du Rialto, rive ouest
];
const ITEM_ANCHORS: Array<{ at: readonly [number, number]; count: number }> = [
  { at: [184, Z], count: 5 },
  { at: [465, 40], count: 4 },
  { at: [118, N], count: 5 },
  { at: [-113, -136], count: 4 },
];
/** Portes de checkpoint (ancres monde → t). Aucune dans la boucle de l'îlot (raccourci légal). */
const CHECKPOINT_ANCHORS: Array<readonly [number, number]> = [
  [85, 50],
  [184, Z],
  [300, Z],
  [435, 72],
  [450, -12],
  [364, N],
  [176, N],
  [80, N],
  [21, -156],
  [-60, -195],
  [-113, -140],
  [-113, -72],
  [-73, 0],
];

export interface VeniseFeatures {
  /** Abscisses (m) des zones pavées (place, ponts). */
  cobbles: Array<[number, number]>;
  /** Abscisses (m) des crêtes de pont (petits tremplins) et du Rialto. */
  bridgeCrests: number[];
  rialto: [number, number];
  /** Chaussée inondée (acqua alta). */
  ford: [number, number];
  /** Rio du grand saut (vide de chaussée). */
  gap: [number, number];
  /** t du pied du grand tremplin. */
  jumpT: number;
  corridor: ShortcutCorridor;
  shortcutPath: THREE.Vector3[];
  splash: SplashSystem;
  decor: VeniseDecor;
}

export interface VeniseTrack extends BuiltTrack {
  features: VeniseFeatures;
  /** Variante « Carnaval » : tas, confettis et mesures du décor. */
  carnaval?: CarnavalInfo;
  /** Mode « Acqua alta » : mesures du décor. */
  acqua?: AcquaInfo;
  movingObstacles: { position: THREE.Vector3; radius: number }[];
}


export function* trackSteps(opts: TrackCreateOptions = {}): Steps<VeniseTrack> {
  return yield* veniseSteps(opts.variant === 'carnaval' || opts.variant === 'acqua' ? opts.variant : 'normal');
}

export function createTrack(opts: TrackCreateOptions = {}): VeniseTrack {
  return runSteps(trackSteps(opts));
}

/** Version de la ville : seule l'habille `mode`, tracé et éléments de jeu sont communs. */
export type VeniseMode = 'normal' | 'carnaval' | 'acqua';

export function* veniseSteps(mode: VeniseMode = 'normal'): Steps<VeniseTrack> {
  const carnaval = mode === 'carnaval';
  const acqua = mode === 'acqua';
  // propres à cette construction : une autre peut avancer entre deux étapes (core/steps.ts)
  const _v = new THREE.Vector3();
  const R = VENISE_ROAD_HALF_WIDTH;
  const W = VENISE_WALL_HALF_WIDTH;
  // Spline de pré-calcul (mêmes paramètres que buildTrack ⇒ mêmes t).
  const pre = new TrackSpline(VENISE_POINTS, R, W, SAMPLES, VENISE_EMBANKMENT, VENISE_GROUND_Y);
  const Lp = pre.length;
  const tAt = (x: number, z: number): number => pre.project(_v.set(x, 0, z)).t;
  const wrapT = (t: number): number => ((t % 1) + 1) % 1;

  // Crêtes des ponts (sens de la course) et petits tremplins (pied 4,5 m avant la crête)
  const crestXZ: Array<readonly [number, number]> = [
    ...RII.filter((r) => r.kind === 'bridge').map((r) => [r.x, Z] as const),
    VENISE.rialto,
    VENISE.accademia,
  ];
  const crestT = crestXZ.map(([x, z]) => tAt(x, z));
  const jumpT = tAt(VENISE.jumpFoot[0], VENISE.jumpFoot[1]);
  const span = (t: number, before: number, after: number): [number, number] => [wrapT(t - before / Lp), wrapT(t + after / Lp)];
  const rialtoT = tAt(VENISE.rialto[0], VENISE.rialto[1]);
  const fordT0 = tAt(-113, -128);
  const fordT1 = tAt(-113, -50);
  yield;

  const track = buildTrack({
    name: carnaval ? 'Venise — Carnaval' : acqua ? 'Venise — Acqua alta' : 'Venise — Gran Premio dei Canali',
    controlPoints: VENISE_POINTS,
    roadHalfWidth: R,
    wallHalfWidth: W,
    samples: SAMPLES,
    embankmentWidth: VENISE_EMBANKMENT,
    groundY: VENISE_GROUND_Y,
    groundSize: 2400,
    // Virages relevés modérés ; ponts, saut, acqua alta et place à plat.
    bank: {
      factor: 0.6,
      flat: [
        ...crestT.map((t) => span(t, 18, 18)),
        span(rialtoT, 36, 36),
        span(jumpT, 12, 34),
        [fordT0, fordT1],
        span(0, 60, 40),
        // l'eau est plate : pas de dévers sous elle
        ...(acqua ? FLOOD_ZONES.map((z) => [(z.s0 - 8) / Lp, (z.s1 + 8) / Lp] as [number, number]) : []),
      ],
    },
    ramps: [
      ...crestT.map((t) => ({ t: wrapT(t - BUMP_RAMP.length / Lp), lateral: 0, halfWidth: R, length: BUMP_RAMP.length, height: BUMP_RAMP.height, launchUp: VENISE_LAUNCH_UP_BUMP })),
      { t: jumpT, lateral: 0, halfWidth: R, length: 7, height: 1.6, launchUp: VENISE_LAUNCH_UP_BIG },
    ],
    boostPads: PAD_ANCHORS.map((p) => ({ t: tAt(p.at[0], p.at[1]), lateral: p.lateral, length: 8, halfWidth: 2 })),
    itemBoxRows: ITEM_ANCHORS.map((r) => ({ t: tAt(r.at[0], r.at[1]), count: r.count })),
    checkpoints: [0, ...CHECKPOINT_ANCHORS.map(([x, z]) => tAt(x, z))],
    spawnBehind: 5,
    environment: carnaval ? CARNAVAL_ENVIRONMENT : acqua ? ACQUA_ENVIRONMENT : {
      skyColor: 0xf2cdb8, // rose doré
      fogColor: 0xe9d6cc, // brume lagunaire
      fogNear: 150,
      fogFar: 720,
      light: { sunColor: 0xffd7a8, sunIntensity: 2.3, hemiSky: 0xbfe6e4, hemiGround: 0xd9a58c, hemiIntensity: 1.05 },
    },
    palette: {
      asphalt: VEN.masegni,
      roadLine: VEN.masegni, // pas de marquage : dalles de trachyte
      curbA: VEN.istria,
      curbB: VEN.istriaShade,
      offroad: VEN.quay,
      grass: VEN.quayWall,
      wallColors: [VEN.istria, VEN.istriaShade],
      wallTop: VEN.white,
      rampA: VEN.istria,
      rampB: VEN.terracotta,
      rampSide: VEN.istriaShade,
      padGlow: 0x5ff2e0,
      padBase: 0x1f4f5c,
    },
  }) as VeniseTrack;
  yield;

  const spline = track.spline;
  const L = track.length;
  if (Math.abs(L - Lp) > 1e-6) throw new Error('venise : spline de pré-calcul incohérente');
  const sAt = (x: number, z: number): number => spline.project(_v.set(x, 0, z)).t * L;
  const wrapS = (s: number): number => ((s % L) + L) % L;

  // ------------------------------------------------------------------ Zones (abscisses)
  const bridgeCrests = crestT.map((t) => t * L);
  const rialto: [number, number] = [sAt(-30, VENISE.rialto[1]), sAt(-90, VENISE.rialto[1])];
  const gapX0 = RII[2].x - RIO_HALF;
  const gap: [number, number] = [sAt(gapX0, Z), sAt(RII[2].x + RIO_HALF, Z)];
  // Acqua alta : là où la ligne centrale passe sous FORD_Y / 2
  let f0 = fordT0 * L;
  let f1 = fordT1 * L;
  {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    const wet = (s: number): boolean => {
      spline.frameAt(s, p, t, r);
      return p.y < FORD_Y * 0.5;
    };
    let a = (f0 + f1) / 2;
    let b = a;
    while (wet(a - 0.5) && a > f0 - 30) a -= 0.5;
    while (wet(b + 0.5) && b < f1 + 30) b += 0.5;
    f0 = a;
    f1 = b;
  }
  const ford: [number, number] = [f0, f1];
  const cobbles: Array<[number, number]> = [
    [wrapS(sAt(-50, 0)), L],
    [0, sAt(85, 40)],
    [rialto[0] - 4, rialto[1] + 4],
    ...bridgeCrests.filter((s) => Math.abs(s - rialtoT * L) > 30).map((s) => [s - 14, s + 14] as [number, number]),
  ];
  const inRange = (s: number, r: readonly [number, number]): boolean => s >= r[0] && s <= r[1];
  const inCobbles = (s: number): boolean => {
    for (const c of cobbles) if (inRange(s, c)) return true;
    return false;
  };

  // ------------------------------------------------------------------ Requête de sol enrichie
  const splash = new SplashSystem();
  const baseSample = track.sampleGround;
  const probe = new THREE.Vector3();
  const sampleGround = (x: number, z: number): GroundHit | null => {
    const hit = baseSample(x, z);
    if (!hit) return null;
    if (hit.surface === 'ramp' || hit.surface === 'boost') return hit;
    const pr = spline.project(probe.set(x, 0, z));
    const s = pr.t * L;
    const absLat = Math.abs(pr.lateral);
    if (absLat <= W && inRange(s, gap)) {
      hit.height = VENISE_GAP_Y;
      hit.normal.set(0, 1, 0);
      hit.surface = 'water';
      hit.grip = VENISE_GAP_GRIP;
      hit.speedMult = VENISE_GAP_SPEED;
      splash.emit(x, VENISE_GAP_Y, z);
      return hit;
    }
    if (hit.surface !== 'road') return hit;
    if (acqua) {
      const flood = zoneAtS(s);
      if (flood) {
        const road = hit.height;
        const b = boardAt(flood, s, pr.lateral, T.ACQUA_BOARD_EDGE);
        if (b) {
          const over = Math.abs(pr.lateral - boardMiddle(b, s)) - b.half;
          const top = boardTop(flood, b, s, road);
          if (over <= 0) {
            hit.height = top;
            return hit;
          }
          hit.height = top + (road - top) * (over / T.ACQUA_BOARD_EDGE);
        }
        if (s >= flood.s0 && s <= flood.s1) {
          hit.surface = 'water';
          hit.grip = T.ACQUA_WATER_GRIP;
          hit.speedMult = T.ACQUA_WATER_SPEED;
          splash.emit(x, Math.max(road, flood.level), z);
          return hit;
        }
      }
    }
    if (!acqua && inRange(s, ford)) {
      hit.surface = 'water';
      hit.grip = VENISE_FORD_GRIP;
      hit.speedMult = VENISE_FORD_SPEED;
      splash.emit(x, hit.height, z);
    } else if (inCobbles(s)) {
      hit.surface = 'cobbles';
      hit.grip = VENISE_COBBLES_GRIP;
      hit.speedMult = VENISE_COBBLES_SPEED;
    }
    return hit;
  };
  track.sampleGround = sampleGround;
  if (acqua) track.flood = floodRule(L);

  // ------------------------------------------------------------------ Terrain : rii et Grand Canal sous les ponts, vide du saut
  const terrain = track.root.getObjectByName('terrain') as THREE.Mesh;
  const structures = track.root.getObjectByName('structures') as THREE.Mesh;
  const sOf = (x: number, z: number): number => spline.project(probe.set(x, 0, z)).t * L;
  yield* filterSteps(terrain.geometry, (cx, _cy, cz, area) => {
    if (area > 400) return false; // fond géant : l'eau translucide laisse voir les reflets
    if (inRange(sOf(cx, cz), gap)) return false;
    return Math.abs(spline.lateralOf(cx, cz)) < W + 0.55; // talus remplacés par le terre-plein et les murs de quai
  });
  yield;
  yield* filterSteps(structures.geometry, (cx, _cy, cz) => {
    const s = sOf(cx, cz);
    if (!inRange(s, [gap[0] - 0.4, gap[1] + 0.4])) return true;
    return Math.abs(spline.lateralOf(cx, cz)) < R; // murs ôtés au-dessus du rio (le tremplin reste)
  });
  // Teintes de la chaussée par quartier ; l'appareillage (dalles, chevrons, filets) vient de la texture des sols
  const asphalt = new THREE.Color(VEN.masegni);
  const verge = new THREE.Color(VEN.quay);
  const fordCol = new THREE.Color(0x7f9a90);
  const [wetCol, bandCol] = [new THREE.Color(ACQUA_ROAD.wet), new THREE.Color(ACQUA_ROAD.band)];
  const same = (r: number, g: number, b: number, c: THREE.Color): boolean =>
    Math.abs(r - c.r) < 1e-3 && Math.abs(g - c.g) < 1e-3 && Math.abs(b - c.b) < 1e-3;
  const piazzaS: [number, number] = [wrapS(sAt(-50, 0)), sAt(85, 46)];
  const calliS: ReadonlyArray<readonly [number, number]> = [[sAt(465, 74), sAt(462, -50)], [sAt(326, -115), sAt(208, -118)], [sAt(26, -128), sAt(14, -179)]];
  const stoneS: ReadonlyArray<readonly [number, number]> = [rialto, ...bridgeCrests.slice(0, 3).map((s) => [s - 14, s + 14] as const)];
  const woodS = bridgeCrests[bridgeCrests.length - 1];
  const inWood = (s: number): boolean => Math.abs(s - woodS) < 17.5;
  const onPiazza = (s: number): boolean => s >= piazzaS[0] || s <= piazzaS[1];
  const paved = (s: number): keyof typeof PAVING => (onPiazza(s) ? 'piazza' : calliS.some((r) => inRange(s, r)) ? 'chevrons' : stoneS.some((r) => inRange(s, r)) ? 'istria' : 'masegni');
  const ROAD: Record<keyof typeof PAVING, THREE.Color> = { piazza: new THREE.Color(0xa1968a), chevrons: new THREE.Color(0xa8765f), istria: new THREE.Color(0xb9b0a1), masegni: new THREE.Color(0x928d8a) };
  const woodA = new THREE.Color(VEN.woodLight);
  const woodB = new THREE.Color(0x96683f);
  yield;
  recolorTriangles(terrain.geometry, (cx, _cy, cz, r, g, b) => {
    const s = sOf(cx, cz);
    // pont de bois : planches sur toute la chaussée (vibreurs compris)
    if (inWood(s) && Math.abs(spline.lateralOf(cx, cz)) <= R) return Math.floor(s / 0.9) % 2 === 0 ? woodA : woodB;
    if (acqua && Math.abs(spline.lateralOf(cx, cz)) <= W) {
      const z = zoneAtS(s);
      const d = z ? s - z.s0 : -99;
      if (z && d > -5.2 && d < -0.4 && !(d > -2.9 && d < -2)) return bandCol; // deux bandes claires : l'eau s'annonce
      if (z && d >= 0 && s <= z.s1) return wetCol;
    }
    if (same(r, g, b, verge)) return onPiazza(s) ? new THREE.Color(VEN.piazza) : null;
    if (!same(r, g, b, asphalt)) return null;
    return !acqua && inRange(s, ford) ? fordCol : ROAD[paved(s)];
  });
  yield;

  // ------------------------------------------------------------------ Raccourci : calle stretta (z = N)
  let xIn: number = VENISE.cordX0;
  let xOut: number = VENISE.cordX1;
  for (let x = VENISE.cordX0 + 30; x > 266; x -= 0.5) {
    if (Math.abs(spline.lateralOf(x, N)) > R + 1) {
      xIn = x;
      break;
    }
  }
  for (let x = VENISE.cordX1 - 30; x < 266; x += 0.5) {
    if (Math.abs(spline.lateralOf(x, N)) > R + 1) {
      xOut = x;
      break;
    }
  }
  const shortcutPath: THREE.Vector3[] = [];
  {
    const n = Math.max(2, Math.round((xIn - xOut) / 15));
    for (let i = 0; i <= n; i++) shortcutPath.push(new THREE.Vector3(xIn + ((xOut - xIn) * i) / n, 0, N));
  }
  const entryT = spline.project(_v.copy(shortcutPath[0])).t;
  const exitT = spline.project(_v.copy(shortcutPath[shortcutPath.length - 1])).t;
  const corridor = installShortcutCorridor(track, {
    path: shortcutPath,
    halfWidth: VENISE_SHORTCUT.halfWidth,
    entryT,
    exitT,
    surface: 'cobbles',
    grip: VENISE_SHORTCUT.grip,
    speedMult: VENISE_SHORTCUT.speedMult,
  });

  // ------------------------------------------------------------------ Décor
  const decor = yield* buildVeniseDecor({
    track,
    s: { gap, ford, rialto, bridgeCrests },
    corridor: { x0: xOut, x1: xIn, z: N, half: VENISE_SHORTCUT.halfWidth },
    rialtoRise: RIALTO_RISE,
    ...(carnaval ? { carnaval: { shortcutS: entryT * L } } : {}),
    acqua,
  });
  // au bord de l'eau, le mur bas est dessiné en garde-corps à colonnettes (même place, même hauteur) : l'eau se voit au travers
  yield* filterSteps(structures.geometry, (cx, _cy, cz) => {
    const lat = spline.lateralOf(cx, cz);
    if (Math.abs(lat) < W - 0.05) return true;
    const s = sOf(cx, cz);
    return !decor.waterSides.some((w) => w.side * lat > 0 && s > w.s0 && s < w.s1);
  });
  splash.mesh.name = 'veniseSplash';
  track.decor.add(splash.mesh);
  track.addUpdater((dt, time) => {
    decor.update(dt, time);
    splash.update(dt);
  });

  // ------------------------------------------------------------------ Indices du raccourci (module commun)
  const hints = yield* hintSteps(track, {
    entryT,
    exitT,
    side: spline.lateralOf(shortcutPath[0].x, shortcutPath[0].z) >= 0 ? 'right' : 'left',
    entryLateral: Math.abs(spline.lateralOf(shortcutPath[0].x, shortcutPath[0].z)),
    pathPoints: shortcutPath,
    theme: 'venise',
    name: 'Calle stretta',
    hintText: 'Calle stretta',
    corridor,
    dirtWidth: 2 * VENISE_SHORTCUT.halfWidth - 0.6,
    pathColors: [0x9a948c, 0x86817a],
  });
  installShortcutHints(track, [hints]);
  yield* finishMeshes(track, decor, (s) => (inWood(s) ? 'none' : PAVING[paved(s)]), (s) => (inWood(s) ? 'none' : onPiazza(s) ? PAVING.piazza : PAVING.istria));

  if (mode !== 'normal') track.variant = mode;
  track.carnaval = decor.carnaval;
  track.acqua = decor.acqua;
  track.movingObstacles = decor.obstacles;
  track.features = {
    cobbles,
    bridgeCrests,
    rialto,
    ford,
    gap,
    jumpT,
    corridor,
    shortcutPath,
    splash,
    decor,
  };
  yield* lightenMeshes(track.root, { structures: 28, 'venise:town': 28, 'venise:relief': 28, terrain: 28 }, ['terrain']);
  addCrotte(track.root, CROTTE);
  return track;
}

export function createVeniseTrack(mode: VeniseMode = 'normal'): VeniseTrack {
  return runSteps(veniseSteps(mode));
}

/**
 * Dernière passe de rendu, une fois les murs retouchés par le raccourci : bandes soudées, appareillages de sol, terre-plein de
 * la ville versé avec la chaussée, décor fixe avec les murs, puis découpe en secteurs. Rien ici ne touche au sol de conduite.
 */
function* finishMeshes(track: BuiltTrack, decor: VeniseDecor, road: (s: number) => GroundKind, side: (s: number) => GroundKind): Steps<void> {
  const mesh = (name: string): THREE.Mesh => track.root.getObjectByName(name) as THREE.Mesh;
  const terrain = mesh('terrain');
  yield* weldSteps(terrain.geometry, 24, 0.009);
  const det = createGroundDetail();
  yield;
  det.applyTrack(terrain, track.spline, road, side);
  yield;
  yield* weldSteps(decor.ground, 40, 0.02);
  const land = new THREE.Mesh(decor.ground);
  det.applyByColor(land, (hex) => {
    const p = groundPaving(hex);
    return p ? PAVING[p] : 'none';
  });
  absorb(terrain, land.geometry);
  terrain.material = pavingMaterial();
  terrain.renderOrder = 5; // après la ville : le sol caché par les façades n'est pas calculé

  const walls = mesh('structures');
  const p = walls.geometry.getAttribute('position');
  const solid: number[] = [];
  for (let i = 0; i + 2 < p.count; i += 3) if (p.getX(i) !== p.getX(i + 1) || p.getZ(i) !== p.getZ(i + 1) || p.getY(i) !== p.getY(i + 1)) solid.push(i);
  yield;
  keepTriangles(walls.geometry, solid); // mur ouvert à l'entrée et à la sortie de la calle
  yield* weldSteps(walls.geometry, 24, 0.01);
  absorb(walls, decor.props);
  const fine = new THREE.Mesh(decor.fine, walls.material);
  fine.name = 'venise:relief';
  fine.castShadow = walls.castShadow;
  fine.receiveShadow = walls.receiveShadow;
  fine.userData.bankAware = true;
  track.root.add(fine);
  yield;
  for (const m of splitIntoSectors(fine, 150)) {
    const { x, z } = (m.geometry.boundingSphere as THREE.Sphere).center;
    track.root.add(cullBeyond(m, x, z, 260)); // au moins 150 m : balcons et pieux ne font plus que quelques pixels
  }
  yield;
  splitIntoSectors(walls, 300); // derrière la caméra ou hors de la zone d'ombre : pas dessiné
  yield;
  splitIntoSectors(mesh('venise:town'), 340, 1500);
}

/** Verse `from` dans la géométrie de `into` (mêmes attributs). */
function absorb(into: THREE.Mesh, from: THREE.BufferGeometry): void {
  const g = mergeGeometries([into.geometry, from], false);
  if (!g) throw new Error(`Venise : géométrie incompatible avec ${into.name}`);
  into.geometry.dispose();
  from.dispose();
  into.geometry = g;
}
