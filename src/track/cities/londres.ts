/**
 * Londres — « Thames Tour » (docs/research-cities-3.md §B3), ≈ 1,8 km. On roule à gauche (clin d'œil :
 * flèches « KEEP LEFT », « LOOK RIGHT » aux passages zébrés) — les commandes ne changent pas.
 *
 * Sens de la course depuis t = 0 (cap sud) :
 *  - **Whitehall** : départ face à l'**Elizabeth Tower** (Big Ben), gardes à bonnet en poil, cabines
 *    rouges, taxis noirs ; boîtes 1, pad (voie de gauche).
 *  - Gauche sur le **pont de Westminster** (vert) : **Parlement** néogothique à droite, **London Eye** en face.
 *  - **South Bank** (cap nord, l'Eye à gauche) puis droite le long de la Tamise (cap est, **The Shard** à
 *    droite) : pad + **tremplin** du skate-park, boîtes 2, salon de thé à théière géante.
 *  - Gauche sur **Tower Bridge** (cap nord) : les **bascules** se lèvent par intermittence (cycle 10 s :
 *    6 s à plat, 0,6 s de levée, 2,8 s levées à 11°, 0,6 s de descente) ⇒ tremplin dynamique (launchUp 13).
 *  - Gauche dans la **City** (cap ouest) : Tour de Londres, **Gherkin**, boîtes 3, puis boucle nord autour
 *    d'un square géorgien sous le dôme de **St Paul** — le **raccourci** est la ruelle pavée (« mews ») qui
 *    file tout droit le long de la corde (−≈1,2 s).
 *  - **Petit centre** (maisons de brique à portes colorées, pubs, fish & chips) → **Piccadilly** (gauche
 *    autour d'Éros, écrans génériques) → Whitehall.
 *
 * Variante `couronnement` (DESIGN §7.0.0 septies) : fête du couronnement d'un roi de fantaisie (`props/londres/couronnement*.ts`),
 * tracé inchangé, trois théières géantes versent un filet de thé glissant. Le miroir est appliqué par le registre.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GroundHit, RampInfo, TrackCreateOptions } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { TrackSpline, buildTrack, type BuiltTrack } from '../TrackBuilder';
import { hintSteps, installShortcutCorridor, installShortcutHints, type ShortcutCorridor } from '../shortcutHints';
import { boatRoute, type BoatPose } from '../props/common/boatRoute';
import { lightenMeshes } from '../props/common/compact';
import { createGroundDetail, keepTriangles, coordSteps } from '../props/common/groundDetail';
import { splitIntoSectors } from '../props/common/sectors';
import { weldSteps } from '../props/common/simplify';
import { LON, distToPolyline, filterSteps } from '../props/londres/kit';
import { LONDON, LONDON_POINTS, THAMES } from '../props/londres/layout';
import { buildLondonDecor, type LondonDecor } from '../props/londres/decor';
import { CORONATION_ENVIRONMENT, type CoronationInfo } from '../props/londres/couronnement';
import { groundKind } from '../props/londres/ville';
import { addCrotte, type CrotteSpot } from '../props/common/crotte';
import { runSteps, type Steps } from '../../core/steps';

/** Crotte géante signature : sur l’immeuble de brique du quai. */
const CROTTE: CrotteSpot = { x: 142, y: 14.4, z: -120.5, face: [80, -150], size: 12 };

export const meta = cityMeta('londres');

export const LONDON_ROAD_HALF_WIDTH = 9;
export const LONDON_WALL_HALF_WIDTH = 14;
export const LONDON_EMBANKMENT = 6;
export const LONDON_GROUND_Y = -1.2;
export const LONDON_WATER_Y = -0.95;
const SAMPLES = 2000;
/** Talus de TrackBuilder, repérés à cette couleur puis remplacés par les sols de la ville. */
const LONDON_VERGE = 0x9a968c;

/** Raccourci (mews pavé) : couloir de 7 m le long de la corde z = −340. */
export const LONDON_SHORTCUT = { halfWidth: 3.5, grip: 0.9, speedMult: 1 } as const;
export const LONDON_MEWS_GRIP = 0.9;

/** Tremplin fixe du skate-park de la South Bank. */
export const LONDON_LAUNCH_UP = 14;

/** Bascules de Tower Bridge. */
export const BASCULE = {
  /** Longueur d'un tablier (m), de la charnière (tour) à la pointe (milieu du pont). */
  leaf: 11,
  maxAngleDeg: 11,
  cycle: 10,
  /** 0–6 s à plat, 6–6,6 levée, 6,6–9,4 levé, 9,4–10 descente. */
  flat: 6,
  rise: 0.6,
  launchUp: 13,
} as const;

const PAD_ANCHORS: Array<{ at: readonly [number, number]; lateral: number }> = [
  { at: [-130, -95], lateral: -3 }, // Whitehall (voie de gauche)
  { at: [170, -150], lateral: 0 }, // South Bank, avant le tremplin
  { at: [440, -284], lateral: -3 }, // sortie de Tower Bridge
  { at: [-25, -340], lateral: 0 }, // petit centre, après le mews
];
const ITEM_ANCHORS: Array<{ at: readonly [number, number]; count: number }> = [
  { at: [-130, -122], count: 4 },
  { at: [335, -150], count: 5 },
  { at: [322, -340], count: 4 },
];
/** Portes de checkpoint (ancres monde → t). Aucune dans la boucle du square (raccourci légal). */
const CHECKPOINT_ANCHORS: Array<readonly [number, number]> = [
  [-130, -150],
  [-130, -55],
  [-40, 0],
  [60, -62],
  [130, -150],
  [290, -150],
  [440, -200],
  [440, -292],
  [360, -340],
  [231, -341],
  [53, -341],
  [-50, -340],
  [-130, -285],
];

export interface LondonFeatures {
  westminster: [number, number];
  towerBridge: [number, number];
  bascule: {
    sHinge1: number;
    sTip: number;
    sHinge2: number;
    leaf: number;
    ramp: RampInfo;
    readonly angle: number;
  };
  corridor: ShortcutCorridor;
  shortcutPath: THREE.Vector3[];
  /** Tremplin fixe (skate-park). */
  rampT: number;
  decor: LondonDecor;
}

export interface LondonTrack extends BuiltTrack {
  features: LondonFeatures;
  movingObstacles: { position: THREE.Vector3; radius: number }[];
  couronnement?: CoronationInfo;
}


/** Angle des bascules (rad) au temps `time` (s). */
export function basculeAngleAt(time: number): number {
  const c = ((time % BASCULE.cycle) + BASCULE.cycle) % BASCULE.cycle;
  const max = (BASCULE.maxAngleDeg * Math.PI) / 180;
  if (c < BASCULE.flat) return 0;
  if (c < BASCULE.flat + BASCULE.rise) return (max * (c - BASCULE.flat)) / BASCULE.rise;
  if (c < BASCULE.cycle - BASCULE.rise) return max;
  return (max * (BASCULE.cycle - c)) / BASCULE.rise;
}

export function* trackSteps(opts: TrackCreateOptions = {}): Steps<LondonTrack> {
  return yield* londonSteps(opts.variant === 'couronnement');
}

export function createTrack(opts: TrackCreateOptions = {}): LondonTrack {
  return runSteps(trackSteps(opts));
}

/** Abscisses d'entrée/sortie de la Tamise le long de la spline (+ marge), autour de `sMid`. */
function riverSpan(spline: TrackSpline, sMid: number, margin: number): [number, number] {
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const wet = (s: number): boolean => {
    spline.frameAt(s, p, t, r);
    return distToPolyline(THAMES.pts, p.x, p.z) < THAMES.half;
  };
  let a = sMid;
  let b = sMid;
  while (wet(a - 1)) a -= 1;
  while (wet(b + 1)) b += 1;
  return [a - margin, b + margin];
}

export function* londonSteps(fete = false): Steps<LondonTrack> {
  // propres à cette construction : une autre peut avancer entre deux étapes (core/steps.ts)
  const _v = new THREE.Vector3();
  const R = LONDON_ROAD_HALF_WIDTH;
  const W = LONDON_WALL_HALF_WIDTH;
  // Spline de pré-calcul (mêmes paramètres que buildTrack ⇒ mêmes t).
  const pre = new TrackSpline(LONDON_POINTS, R, W, SAMPLES, LONDON_EMBANKMENT, LONDON_GROUND_Y);
  const L0 = pre.length;
  const tAt = (x: number, z: number): number => pre.project(_v.set(x, 0, z)).t;
  const rampT = tAt(LONDON.rampFoot[0], LONDON.rampFoot[1]);
  const westminster0 = riverSpan(pre, tAt(-40, 0) * L0, 6);
  const tower0 = riverSpan(pre, tAt(LONDON.towerBridge.x, -230) * L0, 8);
  yield;

  const track = buildTrack({
    name: fete ? 'Londres — Couronnement' : 'Londres — Thames Tour',
    controlPoints: LONDON_POINTS,
    // Virages relevés automatiques, ponts à plat (bascules, tabliers).
    bank: { flat: [[westminster0[0] / L0, westminster0[1] / L0], [(tower0[0] - 10) / L0, (tower0[1] + 10) / L0]] },
    roadHalfWidth: R,
    wallHalfWidth: W,
    samples: SAMPLES,
    embankmentWidth: LONDON_EMBANKMENT,
    groundY: LONDON_GROUND_Y,
    groundSize: 2400,
    ramps: [{ t: rampT, lateral: 0, halfWidth: 4.5, length: 6, height: 1.6, launchUp: LONDON_LAUNCH_UP }],
    boostPads: PAD_ANCHORS.map((p) => ({ t: tAt(p.at[0], p.at[1]), lateral: p.lateral, length: 8, halfWidth: 2 })),
    itemBoxRows: ITEM_ANCHORS.map((r) => ({ t: tAt(r.at[0], r.at[1]), count: r.count })),
    checkpoints: [0, ...CHECKPOINT_ANCHORS.map(([x, z]) => tAt(x, z))],
    spawnBehind: 5,
    // Ciel gris laiteux, brume sur la Tamise, soleil bas et pâle
    environment: fete ? CORONATION_ENVIRONMENT : {
      skyColor: 0xc3c8ce,
      fogColor: 0xc9ccd0,
      fogNear: 170,
      fogFar: 820,
      light: { sunColor: 0xf4e7d4, sunIntensity: 1.9, hemiSky: 0xd3d7dd, hemiGround: 0x6a5a50, hemiIntensity: 1.35 },
    },
    palette: {
      asphalt: fete ? LON.asphalt : LON.asphaltWet,
      roadLine: 0xf2f0ea,
      curbA: 0xd8d4cc, // bordures de granit (pas de vibreurs rouges en ville)
      curbB: 0xb3aea4,
      offroad: LON.pavement, // trottoirs en dalles
      grass: LONDON_VERGE,
      wallColors: fete ? [0xc8202c, 0xf6f1e4] : [0x1c1d20, 0xc8102e],
      wallTop: fete ? 0xf4bb35 : 0x2a2b2f,
      padGlow: 0xffc400,
      padBase: 0x1c2a4a,
    },
  }) as LondonTrack;
  yield;

  const spline = track.spline;
  const L = track.length;
  if (Math.abs(L - L0) > 1e-6) throw new Error('londres : spline de pré-calcul incohérente');
  const sAt = (x: number, z: number): number => spline.project(_v.set(x, 0, z)).t * L;
  const westminster = riverSpan(spline, sAt(-40, 0), 6);
  const towerBridge = riverSpan(spline, sAt(LONDON.towerBridge.x, -230), 8);

  // ------------------------------------------------------------------ Bascules de Tower Bridge
  const tb = LONDON.towerBridge;
  const sHinge1 = sAt(tb.x, tb.zSouthTower - tb.towerDepth / 2);
  const sHinge2 = sAt(tb.x, tb.zNorthTower + tb.towerDepth / 2);
  const sTip = (sHinge1 + sHinge2) / 2;
  const leaf = (sHinge2 - sHinge1) / 2;
  const hingeP = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  spline.frameAt(sHinge1, hingeP, fwd, right);
  const basculeRamp: RampInfo = { position: hingeP.clone(), forward: fwd.clone(), launchUp: BASCULE.launchUp };
  track.ramps.push(basculeRamp);
  const state = { angle: 0 };

  // ------------------------------------------------------------------ Requête de sol enrichie
  const baseSample = track.sampleGround;
  const probe = new THREE.Vector3();
  const sampleGround = (x: number, z: number): GroundHit | null => {
    const hit = baseSample(x, z);
    if (!hit || state.angle <= 0) return hit;
    const pr = spline.project(probe.set(x, 0, z));
    if (Math.abs(pr.lateral) > W) return hit;
    const s = pr.t * L;
    const tn = Math.tan(state.angle);
    const d1 = s - sHinge1;
    if (d1 >= 0 && d1 < leaf) {
      hit.height += d1 * tn;
      hit.normal.set(-tn * fwd.x, 1, -tn * fwd.z).normalize();
      if (state.angle > (2 * Math.PI) / 180) hit.surface = 'ramp';
      return hit;
    }
    const d2 = s - sTip;
    if (d2 >= 0 && d2 <= leaf) {
      hit.height += (leaf - d2) * tn;
      hit.normal.set(tn * fwd.x, 1, tn * fwd.z).normalize();
    }
    return hit;
  };
  track.sampleGround = sampleGround;
  track.movingObstacles = [];

  // ------------------------------------------------------------------ Terrain : Tamise sous les ponts, bascules, couleurs
  const terrain = track.root.getObjectByName('terrain') as THREE.Mesh;
  const structures = track.root.getObjectByName('structures') as THREE.Mesh;
  const inLeaves = (s: number): boolean => s >= sHinge1 - 0.3 && s <= sHinge2 + 0.3;
  yield* filterSteps(terrain.geometry, (cx, _cy, cz, area) => {
    if (area > 400) return true; // sol géant
    const pr = spline.project(probe.set(cx, 0, cz));
    const lat = Math.abs(pr.lateral);
    if (inLeaves(pr.t * L) && lat <= W + 0.8) return false; // remplacé par les bascules animées
    if (distToPolyline(THAMES.pts, cx, cz) > THAMES.half + 0.5) return true;
    return lat <= W + 0.4;
  });
  yield;
  yield* filterSteps(structures.geometry, (cx, _cy, cz) => {
    const pr = spline.project(probe.set(cx, 0, cz));
    if (Math.abs(pr.lateral) < W - 1) return true; // tremplins
    return !inLeaves(pr.t * L);
  });
  // ------------------------------------------------------------------ Raccourci : mews pavé le long de la corde z = −340
  const cordZ = LONDON.cordZ;
  let xIn: number = LONDON.cordX0;
  let xOut: number = LONDON.cordX1;
  const xMid = (LONDON.cordX0 + LONDON.cordX1) / 2;
  for (let x = LONDON.cordX0 + 30; x > xMid; x -= 0.5) {
    if (Math.abs(spline.lateralOf(x, cordZ)) > R + 1) {
      xIn = x;
      break;
    }
  }
  for (let x = LONDON.cordX1 - 30; x < xMid; x += 0.5) {
    if (Math.abs(spline.lateralOf(x, cordZ)) > R + 1) {
      xOut = x;
      break;
    }
  }
  const shortcutPath: THREE.Vector3[] = [];
  {
    const n = Math.max(2, Math.round((xIn - xOut) / 15));
    for (let i = 0; i <= n; i++) shortcutPath.push(new THREE.Vector3(xIn + ((xOut - xIn) * i) / n, 0, cordZ));
  }
  const entryT = spline.project(_v.copy(shortcutPath[0])).t;
  const exitT = spline.project(_v.copy(shortcutPath[shortcutPath.length - 1])).t;
  const corridor = installShortcutCorridor(track, {
    path: shortcutPath,
    halfWidth: LONDON_SHORTCUT.halfWidth,
    entryT,
    exitT,
    surface: 'cobbles',
    grip: LONDON_SHORTCUT.grip,
    speedMult: LONDON_SHORTCUT.speedMult,
  });

  // ------------------------------------------------------------------ Décor
  const decor = yield* buildLondonDecor({
    track,
    groundY: LONDON_GROUND_Y,
    waterY: LONDON_WATER_Y,
    s: { westminster, tower: towerBridge },
    bascule: { sHinge1, sTip, sHinge2, leaf },
    corridor: { x0: xIn, x1: xOut, z: cordZ, half: LONDON_SHORTCUT.halfWidth },
    rampS: rampT * L,
    couronnement: fete,
  });
  if (fete) track.variant = 'couronnement';
  if (decor.couronnement) track.couronnement = decor.couronnement;

  // ------------------------------------------------------------------ Animations : bascules, Eye, bateau, bruine
  const [leaf1, leaf2] = decor.leaves;
  const boat = decor.boat;
  // boucle à deux voies : cap est côté South Bank, retour côté City, vrais demi-tours de 12 m de rayon entre les bouées
  const route = boatRoute([[70, -223, 12], [392, -223, 12], [392, -247, 12], [70, -247, 12]], { speed: 4, turn: 0.3, half: 7 });
  const pose: BoatPose = { x: 0, z: 0, yaw: 0 };
  const update = (time: number): void => {
    state.angle = basculeAngleAt(time);
    leaf1.rotation.x = -state.angle;
    leaf2.rotation.x = -state.angle;
    decor.eye.rotation.z = time * 0.04;
    route.place(time, pose);
    boat.position.x = pose.x;
    boat.position.z = pose.z;
    boat.rotation.y = pose.yaw;
    if (decor.couronnement) decor.couronnement.tick(time);
    else decor.rain.update(time);
  };
  update(0);
  track.addUpdater((_dt, time) => update(time));

  // ------------------------------------------------------------------ Indices du raccourci (module commun)
  const hints = yield* hintSteps(track, {
    entryT,
    exitT,
    side: spline.lateralOf(shortcutPath[0].x, shortcutPath[0].z) >= 0 ? 'right' : 'left',
    entryLateral: Math.abs(spline.lateralOf(shortcutPath[0].x, shortcutPath[0].z)),
    pathPoints: shortcutPath,
    theme: 'londres',
    name: 'Mews Shortcut',
    hintText: 'Shortcut',
    corridor,
    dirtWidth: 2 * LONDON_SHORTCUT.halfWidth - 0.6,
    pathColors: [0x8d8a84, 0x7a7771],
  });
  installShortcutHints(track, [hints]);
  yield* finishMeshes(track, decor);

  track.features = {
    westminster,
    towerBridge,
    bascule: {
      sHinge1,
      sTip,
      sHinge2,
      leaf,
      ramp: basculeRamp,
      get angle(): number {
        return state.angle;
      },
    },
    corridor,
    shortcutPath,
    rampT,
    decor,
  };
  yield* lightenMeshes(track.root, { structures: 28, londonTown: 28, terrain: 28, londonGround: Infinity, 'londres:couronnement:fete': Infinity, 'londres:couronnement:palais': Infinity, 'londres:couronnement:carrosse': Infinity, 'londres:couronnement:carrosse-chiens': Infinity, 'londres:couronnement:vedettes': Infinity, 'londres:couronnement:balcon': Infinity }, ['terrain', 'londonTown']);
  addCrotte(track.root, CROTTE);
  return track;
}

export function createLondonTrack(fete = false): LondonTrack {
  return runSteps(londonSteps(fete));
}

/**
 * Dernière passe de rendu (le raccourci retouche les murs avant) : talus de TrackBuilder retirés, bandes soudées,
 * motifs de bitume et de dalles, puis fusion de ce qui partage un matériau : décor fixe avec les murs, sols de la
 * ville avec la chaussée. La nappe d'origine, loin dessous, reste en filet de sécurité.
 */
function* finishMeshes(track: LondonTrack, decor: LondonDecor): Steps<void> {
  const mesh = (name: string): THREE.Mesh => track.root.getObjectByName(name) as THREE.Mesh;
  const terrain = mesh('terrain');
  const { spline } = track;
  const coords = yield* coordSteps(terrain.geometry, spline);
  const col = terrain.geometry.getAttribute('color') as THREE.BufferAttribute;
  const c = new THREE.Color();
  const plain = new THREE.Color(0x6f716e);
  const keep: number[] = [];
  for (let k = 0; k < coords.lat.length; k++) {
    if (c.fromBufferAttribute(col, k * 3).getHex() === LONDON_VERGE) {
      if (Math.abs(coords.lat[k]) < 60 && !isPlain(terrain.geometry, k * 3)) continue;
      for (let v = 0; v < 3; v++) col.setXYZ(k * 3 + v, plain.r, plain.g, plain.b);
    }
    keep.push(k * 3);
  }
  keepTriangles(terrain.geometry, keep);
  yield;
  yield* weldSteps(terrain.geometry, 24, 0.009); // joints cachés par la sous-couche (cf. LondonVille.underlay)
  const det = createGroundDetail();
  yield;
  det.applyTrack(terrain, spline, () => 'asphalt', () => 'slab');
  yield;
  yield* weldSteps(decor.land, 40);
  const land = new THREE.Mesh(decor.land, terrain.material);
  det.applyByColor(land, groundKind);
  absorb(terrain, land);
  terrain.renderOrder = 5; // après la ville : le sol caché par les façades n'est pas calculé

  const walls = mesh('structures');
  yield* weldSteps(walls.geometry, 24, 0.01); // 1 cm à 13 m de la caméra : moins d'un pixel
  absorb(walls, decor.statics);
  yield;
  splitIntoSectors(walls, 230); // derrière la caméra ou hors de la zone d'ombre : pas dessiné
  yield;
}

/** Triangle de la nappe géante (plus de 100 m de côté). */
function isPlain(geo: THREE.BufferGeometry, i: number): boolean {
  const p = geo.getAttribute('position');
  return Math.hypot(p.getX(i + 1) - p.getX(i), p.getZ(i + 1) - p.getZ(i)) > 100;
}

/** Verse la géométrie de `from` dans `into` (mêmes attributs, même matériau). */
function absorb(into: THREE.Mesh, from: THREE.Mesh): void {
  const g = mergeGeometries([into.geometry, from.geometry], false);
  if (!g) throw new Error(`Londres : maillages ${into.name} et ${from.name} incompatibles`);
  into.geometry.dispose();
  from.geometry.dispose();
  into.geometry = g;
}
