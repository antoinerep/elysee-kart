/**
 * Marseille — « Corniche de la Bonne Mère » (docs/research-cities-3.md §B1), ≈ 1 770 m, relief marqué.
 *
 * Sens de la course depuis t = 0 (cap sud) :
 *  - Départ sur le **Quai des Belges**, grille sous l'**ombrière** miroir ; la Canebière s'ouvre à gauche
 *    (flèches des Réformés au bout), poissonniers côté eau, terrasses côté ville.
 *  - Quai de **Rive-Neuve** (cap ouest) : Vieux-Port et forêt de mâts à droite, ferry-boat, pétanque,
 *    bouillabaisse géante ; pad, boîtes 1.
 *  - **Montée de la Bonne Mère** : rampe, 2 épingles (R 18), point haut ≈ 23 m sous le rocher de
 *    **Notre-Dame-de-la-Garde** (bandes blanc/vert, clocher carré, Vierge dorée émissive).
 *  - Descente vers la mer (pad), grande courbe ouverte → **Corniche** (cap nord, mer à gauche, long banc
 *    blanc, château d'If au large) : boîtes 2 avant la courbe, **tremplin de vol plané** doré au-dessus du
 *    **Vallon des Auffes** (viaduc à arches, pointus, cabanons ; réglages dans `flight.ts`), **petit tremplin** sur le pont de la passe (la sardine géante
 *    bouche le port), passage sous la passerelle **MuCEM ↔ fort Saint-Jean**.
 *  - **Le Panier** (cap est) : boucle en U qui grimpe autour d'un pâté de maisons pastel (linge au-dessus
 *    de la route) ; **raccourci** : l'escalier qui coupe tout droit (couloir pavé de 7 m, −≈1 s).
 *  - Descente vers le port (pad, navettes), virage à droite sur le Quai des Belges → arrivée.
 *
 * Variantes : `createTrack(opts)` ; `sardine` : « La sardine a bouché le port » (décor seul, `props/marseille/sardine.ts`) ;
 * le miroir est appliqué par le registre (`variants/mirror.ts`).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TrackCreateOptions } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { TrackSpline, buildTrack, createToonMaterial, type BuiltTrack } from '../TrackBuilder';
import { hintSteps, installShortcutCorridor, installShortcutHints, type ShortcutCorridor } from '../shortcutHints';
import { MRS, inBox } from '../props/marseille/kit';
import {
  AUFFES,
  BUILDER_GROUND_Y,
  CHANNEL,
  EMBANKMENT_WIDTH,
  MARSEILLE_POINTS,
  PANIER,
  ROAD_HALF_WIDTH,
  WALL_HALF_WIDTH,
} from '../props/marseille/layout';
import { AUFFES_FLIGHT, flightCoins, flightRings, gildFlightRamp } from '../props/marseille/flight';
import { lightenMeshes } from '../props/common/compact';
import { createGroundDetail, keepTriangles } from '../props/common/groundDetail';
import { splitIntoSectors } from '../props/common/sectors';
import { weldSteps } from '../props/common/simplify';
import { buildMarseilleTerrain, groundKind, trackLocator, type MarseilleTerrain, type StairBand } from '../props/marseille/terrain';
import { buildMarseilleDecor, type MarseilleDecor } from '../props/marseille/decor';
import { addSardine, type SardineInfo } from '../props/marseille/sardine';
import { addCrotte, type CrotteSpot } from '../props/common/crotte';
import { runSteps, type Steps } from '../../core/steps';

/** Crotte géante signature : sur un îlot, face à la descente vers la mer. */
const CROTTE: CrotteSpot = { x: -386, y: -2.5, z: 256, face: [-302, 255], size: 20, base: 'rocher', baseHeight: 17 };

export const meta = cityMeta('marseille');

export const MARSEILLE_ROAD_HALF_WIDTH = ROAD_HALF_WIDTH;
export const MARSEILLE_WALL_HALF_WIDTH = WALL_HALF_WIDTH;
const SAMPLES = 2000;

/** Tremplins : vol plané (Vallon des Auffes) et petit (pont de la passe). */
export const MARSEILLE_LAUNCH_UP_BIG = AUFFES_FLIGHT.launchUp;
export const MARSEILLE_LAUNCH_UP_SMALL = 9;
const BIG_RAMP_FOOT: readonly [number, number] = [-360, 138];
const SMALL_RAMP_FOOT: readonly [number, number] = [-360, -6];

/** Raccourci des escaliers du Panier : couloir pavé de 7 m le long de la corde z = PANIER.cordZ. */
export const MARSEILLE_SHORTCUT = {
  halfWidth: 3.5,
  grip: 0.86,
  speedMult: 0.86,
  /**
   * Turbo au dernier tiers des escaliers (ligne droite, 16 m avant la sortie), cf. docs/SHORTCUTS.md.
   * 10 m au lieu de 8 : c'est le plus petit pad qui rend le passage rentable de 0,2 s pour un expert.
   */
  pads: [{ u0: 61, length: 10 }],
  /** Surélévation visuelle (m) du pad : les nez de marche dépassent du sol de 7 cm. */
  padLift: 0.06,
} as const;

const PAD_ANCHORS: Array<{ at: readonly [number, number]; lateral: number }> = [
  { at: [-84, 38], lateral: 3 }, // Rive-Neuve
  { at: [-214, 256], lateral: 0 }, // descente de la Bonne Mère
  { at: [-360, 178], lateral: 0 }, // élan du tremplin de vol
  { at: [-76, -140], lateral: -3 }, // sortie du Panier
];
const ITEM_ANCHORS: Array<{ at: readonly [number, number]; count: number }> = [
  { at: [-128, 38], count: 5 },
  { at: [-262, 256], count: 4 }, // avant la grande courbe : aucune boîte sous le vol ni à la réception
  { at: [-306, -140], count: 4 },
];
/** Portes de checkpoint (ancres monde → t). Aucune dans la boucle du Panier (raccourci légal). */
const CHECKPOINT_ANCHORS: Array<readonly [number, number]> = [
  [-60, 38],
  [-150, 38],
  [-202, 120],
  [-184, 190],
  [-148, 114],
  [-130, 205],
  [-215, 256],
  [-350, 225],
  [-360, 120],
  [-360, 10],
  [-350, -130],
  [-262, -140],
  [-100, -140],
  [0, -95],
];

export interface MarseilleFeatures {
  /** Abscisses (m) des ponts : viaduc des Auffes, pont de la passe. */
  auffes: [number, number];
  passe: [number, number];
  /** t du tremplin de vol et du petit tremplin. */
  rampT: number;
  smallRampT: number;
  corridor: ShortcutCorridor;
  shortcutPath: THREE.Vector3[];
  stairs: StairBand;
  terrain: MarseilleTerrain;
  decor: MarseilleDecor;
  /** Altitudes min / max de la ligne centrale (m). */
  minY: number;
  maxY: number;
}

export interface MarseilleTrack extends BuiltTrack {
  features: MarseilleFeatures;
  /** Variante « La sardine a bouché le port » : personnages et objets animés. */
  sardine?: SardineInfo;
}


/**
 * Relève les pads du raccourci (derniers quads fusionnés dans `boostPads`, 8 tranches × 6 sommets) au-dessus des nez
 * de marche. Visuel seulement : la hauteur de roulage ne change pas.
 */
function liftShortcutPads(track: BuiltTrack, count: number, dy: number): void {
  const pos = (track.root.getObjectByName('boostPads') as THREE.Mesh).geometry.getAttribute('position');
  for (let i = pos.count - count * 8 * 6; i < pos.count; i++) pos.setY(i, pos.getY(i) + dy);
}

/** `sardine` : même circuit, autre décor du port. Le registre applique le miroir générique. */
export function* trackSteps(opts: TrackCreateOptions = {}): Steps<MarseilleTrack> {
  return yield* marseilleSteps(opts.variant === 'sardine');
}

export function createTrack(opts: TrackCreateOptions = {}): MarseilleTrack {
  return runSteps(trackSteps(opts));
}

export function* marseilleSteps(sardine = false): Steps<MarseilleTrack> {
  // propres à cette construction : une autre peut avancer entre deux étapes (core/steps.ts)
  const _v = new THREE.Vector3();
  const R = ROAD_HALF_WIDTH;
  const W = WALL_HALF_WIDTH;
  const pre = new TrackSpline(MARSEILLE_POINTS, R, W, SAMPLES, EMBANKMENT_WIDTH, BUILDER_GROUND_Y);
  const Lp = pre.length;
  const tAt = (x: number, z: number): number => pre.project(_v.set(x, 0, z)).t;
  /** Plage d'abscisses où la ligne centrale survole une zone d'eau (+ marge). */
  const spanOver = (box: { x0: number; x1: number; z0: number; z1: number }, margin: number): [number, number] => {
    let a = Infinity;
    let b = -Infinity;
    for (let i = 0; i < pre.n; i++) {
      if (inBox(box, pre.px[i], pre.pz[i])) {
        const s = i * pre.ds;
        a = Math.min(a, s);
        b = Math.max(b, s);
      }
    }
    return [a - margin, b + margin];
  };
  const auffes = spanOver({ ...AUFFES, x0: -380, x1: -340 }, 6);
  const passe = spanOver({ ...CHANNEL, x0: -380, x1: -340 }, 6);
  const rampT = tAt(BIG_RAMP_FOOT[0], BIG_RAMP_FOOT[1]);
  const smallRampT = tAt(SMALL_RAMP_FOOT[0], SMALL_RAMP_FOOT[1]);
  yield;

  const track = buildTrack({
    name: sardine ? 'Marseille — La sardine a bouché le port' : 'Marseille — Corniche de la Bonne Mère',
    controlPoints: MARSEILLE_POINTS,
    bank: { flat: [[auffes[0] / Lp, auffes[1] / Lp], [passe[0] / Lp, passe[1] / Lp]] },
    roadHalfWidth: R,
    wallHalfWidth: W,
    samples: SAMPLES,
    embankmentWidth: EMBANKMENT_WIDTH,
    groundY: BUILDER_GROUND_Y,
    groundSize: 2600,
    ramps: [
      { t: rampT, lateral: 0, halfWidth: 4.5, length: 6, height: 1.8, launchUp: MARSEILLE_LAUNCH_UP_BIG, glide: { landingT: rampT + AUFFES_FLIGHT.landing / Lp, maxTime: AUFFES_FLIGHT.maxTime, halfWidth: AUFFES_FLIGHT.halfWidth } },
      { t: smallRampT, lateral: 0, halfWidth: 4, length: 5, height: 1.1, launchUp: MARSEILLE_LAUNCH_UP_SMALL },
    ],
    airRings: flightRings(rampT * Lp, Lp),
    airCoins: flightCoins(rampT * Lp, Lp),
    boostPads: PAD_ANCHORS.map((p) => ({ t: tAt(p.at[0], p.at[1]), lateral: p.lateral, length: 8, halfWidth: 2 })),
    itemBoxRows: ITEM_ANCHORS.map((r) => ({ t: tAt(r.at[0], r.at[1]), count: r.count })),
    checkpoints: [0, ...CHECKPOINT_ANCHORS.map(([x, z]) => tAt(x, z))],
    spawnBehind: 5,
    // Ciel bleu profond, soleil haut et dur, rebond chaud du calcaire : Marseille d'un coup d'œil
    environment: {
      skyColor: 0x4fa6ea,
      fogColor: 0xcfe7f7,
      fogNear: 260,
      fogFar: 1250,
      light: { sunColor: 0xfff0d2, sunIntensity: 3.0, hemiSky: 0xcfe9ff, hemiGround: 0xd9b77a, hemiIntensity: 1.25 },
    },
    palette: {
      asphalt: MRS.asphalt,
      roadLine: 0xf7f4ec,
      curbA: 0x2f9ad8, // bleu ciel et blanc
      curbB: 0xf7f4ec,
      offroad: MRS.pavement,
      grass: MRS.limestoneShade,
      wallColors: [0xf2ede0, 0xe8c99a],
      wallTop: 0xf7f4ec,
      padGlow: 0xffc83a,
      padBase: 0x1d4f7c,
    },
  }) as MarseilleTrack;
  yield;

  const spline = track.spline;
  const L = track.length;
  if (Math.abs(L - Lp) > 1e-6) throw new Error('marseille : spline de pré-calcul incohérente');
  const inBridge = (s: number): boolean => (s >= auffes[0] && s <= auffes[1]) || (s >= passe[0] && s <= passe[1]);

  // ------------------------------------------------------------------ Ponts : talus du builder retiré
  const probe = new THREE.Vector3();
  const locate = trackLocator(spline);
  const terrainMesh = track.root.getObjectByName('terrain') as THREE.Mesh;
  {
    const P = terrainMesh.geometry.getAttribute('position').array;
    const keep: number[] = [];
    for (let i = 0; i + 2 < P.length / 3; i += 3) {
      const o = i * 3;
      const [ax, ay, az] = [P[o], P[o + 1], P[o + 2]];
      const [ux, uy, uz, vx, vy, vz] = [P[o + 3] - ax, P[o + 4] - ay, P[o + 5] - az, P[o + 6] - ax, P[o + 7] - ay, P[o + 8] - az];
      const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      const pr = locate(ax + (ux + vx) / 3, az + (uz + vz) / 3);
      if (area > 400 || Math.abs(pr.lat) <= W + 0.4 || !inBridge(pr.s)) keep.push(i);
    }
    yield;
    keepTriangles(terrainMesh.geometry, keep);
  }
  yield;

  gildFlightRamp(track, 0);

  // ------------------------------------------------------------------ Escaliers du Panier (corde z = cordZ)
  const cordZ = PANIER.cordZ;
  let xIn: number = PANIER.cordX0;
  let xOut: number = PANIER.cordX1;
  const xMid = (PANIER.cordX0 + PANIER.cordX1) / 2;
  for (let x = PANIER.cordX0 - 20; x < xMid; x += 0.5) {
    if (Math.abs(spline.lateralOf(x, cordZ)) > R + 1) {
      xIn = x;
      break;
    }
  }
  for (let x = PANIER.cordX1 + 20; x > xMid; x -= 0.5) {
    if (Math.abs(spline.lateralOf(x, cordZ)) > R + 1) {
      xOut = x;
      break;
    }
  }
  const roadY = (x: number, z: number): number => {
    const pr = spline.project(probe.set(x, 0, z));
    return spline.surfaceY(pr.t * L, Math.max(-W, Math.min(W, pr.lateral)));
  };
  const yIn = roadY(xIn, cordZ);
  const yOut = roadY(xOut, cordZ);
  const shortcutPath: THREE.Vector3[] = [];
  {
    const n = Math.max(2, Math.round((xOut - xIn) / 12));
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      shortcutPath.push(new THREE.Vector3(xIn + (xOut - xIn) * f, yIn + (yOut - yIn) * f, cordZ));
    }
  }
  const stairs: StairBand = { x0: xIn, x1: xOut, z: cordZ, y0: yIn, y1: yOut, half: MARSEILLE_SHORTCUT.halfWidth };

  // ------------------------------------------------------------------ Sol, eau
  const terrain = yield* buildMarseilleTerrain(spline, [auffes, passe], stairs);
  const waterMat = createToonMaterial({ vertexColors: true, emissive: new THREE.Color(0x0b3a5a), emissiveIntensity: 0.5 });
  const water = new THREE.Mesh(terrain.water, waterMat);
  water.name = 'marseille:water';
  water.receiveShadow = false; // grande surface à l’écran, ombres (± 38 m) imperceptibles

  // ------------------------------------------------------------------ Décor
  const decor = yield* buildMarseilleDecor({ track, terrain, auffes, passe, flightRampS: rampT * L, stairs, sardine });
  track.decor.add(water, decor.statics, ...decor.meshes);

  // ------------------------------------------------------------------ Couloir physique du raccourci
  const entryT = spline.project(_v.copy(shortcutPath[0])).t;
  const exitT = spline.project(_v.copy(shortcutPath[shortcutPath.length - 1])).t;
  const corridor = installShortcutCorridor(track, {
    path: shortcutPath,
    halfWidth: MARSEILLE_SHORTCUT.halfWidth,
    entryT,
    exitT,
    surface: 'cobbles',
    grip: MARSEILLE_SHORTCUT.grip,
    speedMult: MARSEILLE_SHORTCUT.speedMult,
    pads: MARSEILLE_SHORTCUT.pads.map((p) => ({ ...p })),
  });
  liftShortcutPads(track, corridor.pads.length, MARSEILLE_SHORTCUT.padLift);

  // ------------------------------------------------------------------ Animation : ferry-boat du Vieux-Port
  const fp = decor.ferryPath;
  const FERRY_PERIOD = 32; // 13 s par traversée, 3 s à quai
  track.addUpdater((_dt, time) => {
    const c = ((time % FERRY_PERIOD) + FERRY_PERIOD) % FERRY_PERIOD;
    const ease = (u: number): number => u * u * (3 - 2 * u);
    let f: number;
    if (c < 3) f = 0;
    else if (c < 16) f = ease((c - 3) / 13);
    else if (c < 19) f = 1;
    else f = 1 - ease((c - 19) / 13);
    decor.ferry.position.z = fp.zMax + (fp.zMin - fp.zMax) * f;
    decor.ferry.position.y = -1.2 + 0.4 + 0.08 * Math.sin(time * 1.7);
    decor.ferry.rotation.z = 0.02 * Math.sin(time * 1.3);
  });

  // ------------------------------------------------------------------ Indices du raccourci (module commun)
  const hints = yield* hintSteps(track, {
    entryT,
    exitT,
    side: spline.lateralOf(shortcutPath[0].x, shortcutPath[0].z) >= 0 ? 'right' : 'left',
    entryLateral: Math.abs(spline.lateralOf(shortcutPath[0].x, shortcutPath[0].z)),
    pathPoints: shortcutPath,
    theme: 'marseille',
    name: 'Escaliers du Panier',
    hintText: 'Par les escaliers',
    corridor,
    dirtPath: false,
  });
  installShortcutHints(track, [hints]);
  yield* finishMeshes(track, terrain, decor);
  yield;
  if (decor.sardine) {
    track.variant = 'sardine';
    track.sardine = addSardine(track, decor.sardine);
  }

  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < spline.n; i++) {
    minY = Math.min(minY, spline.py[i]);
    maxY = Math.max(maxY, spline.py[i]);
  }
  track.features = { auffes, passe, rampT, smallRampT, corridor, shortcutPath, stairs, terrain, decor, minY, maxY };
  yield* lightenMeshes(track.root, { structures: 28, 'marseille:town': 28, terrain: 28 }, ['terrain']);
  addCrotte(track.root, CROTTE);
  return track;
}

export function createMarseilleTrack(sardine = false): MarseilleTrack {
  return runSteps(marseilleSteps(sardine));
}

/**
 * Dernière passe de rendu, une fois les murs retouchés par le raccourci : bandes soudées, motifs de bitume, de pavés et de
 * dalles, sols de la ville versés avec la chaussée, décor fixe avec les murs, puis découpe en secteurs. Rien ici ne
 * touche au sol de conduite (`sampleGround`).
 */
function* finishMeshes(track: MarseilleTrack, land: MarseilleTerrain, decor: MarseilleDecor): Steps<void> {
  // propres à cette construction : une autre peut avancer entre deux étapes (core/steps.ts)
  const _v = new THREE.Vector3();
  const mesh = (name: string): THREE.Mesh => track.root.getObjectByName(name) as THREE.Mesh;
  const { spline } = track;
  const terrain = mesh('terrain');
  yield* weldSteps(terrain.geometry, 24, 0.009); // joints cachés par la sous-couche (cf. terrain.ts)
  yield;
  const det = createGroundDetail();
  const panier = [spline.project(_v.set(-300, 0, PANIER.cordZ)).t, spline.project(_v.set(-60, 0, PANIER.cordZ)).t].map((q) => q * spline.length);
  det.applyTrack(terrain, spline, () => 'asphalt', (s) => (s > panier[0] && s < panier[1] ? 'sett' : 'slab'));
  yield;
  yield* weldSteps(land.ground, 40, 0.02);
  const ground = new THREE.Mesh(land.ground, terrain.material);
  yield;
  det.applyByColor(ground, groundKind);
  absorb(terrain, ground);
  terrain.renderOrder = 5; // après la ville : le sol caché par les façades n'est pas calculé

  const walls = mesh('structures');
  const p = walls.geometry.getAttribute('position');
  const solid: number[] = [];
  for (let i = 0; i + 2 < p.count; i += 3) if (p.getX(i) !== p.getX(i + 1) || p.getZ(i) !== p.getZ(i + 1) || p.getY(i) !== p.getY(i + 1)) solid.push(i);
  keepTriangles(walls.geometry, solid); // mur ouvert au passage du raccourci
  yield* weldSteps(walls.geometry, 24, 0.01);
  decor.statics.removeFromParent();
  absorb(walls, decor.statics);
  yield;
  splitIntoSectors(walls, 200); // derrière la caméra ou hors de la zone d'ombre : pas dessiné
  yield;
  splitIntoSectors(mesh('marseille:town'), 260, 2000);
}

/** Verse la géométrie de `from` dans `into` (mêmes attributs, même matériau). */
function absorb(into: THREE.Mesh, from: THREE.Mesh): void {
  const g = mergeGeometries([into.geometry, from.geometry], false);
  if (!g) throw new Error(`Marseille : maillages ${into.name} et ${from.name} incompatibles`);
  into.geometry.dispose();
  from.geometry.dispose();
  into.geometry = g;
}
