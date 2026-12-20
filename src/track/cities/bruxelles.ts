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
 * Variantes : aucune spéciale ; le miroir est appliqué par le registre (`variants/mirror.ts`).
 */
import * as THREE from 'three';
import type { GroundHit, TrackCreateOptions } from '../../core/types';
import type { TrackMeta } from '../registry';
import { TrackSpline, buildTrack, type BuiltTrack } from '../TrackBuilder';
import { buildShortcutHints, installShortcutCorridor, installShortcutHints, type ShortcutCorridor } from '../shortcutHints';
import { BXP, recolorTriangles } from '../props/bruxelles/kit';
import { BXL, BXL_POINTS, UPPER_Y } from '../props/bruxelles/layout';
import { buildBruxellesDecor, type BruxellesDecor } from '../props/bruxelles/decor';

export const meta: TrackMeta = { id: 'bruxelles', name: 'Rallye de la Grand-Place', city: 'Bruxelles', country: 'BE', milestone: 'M7' };

export const BXL_ROAD_HALF_WIDTH = 9;
export const BXL_WALL_HALF_WIDTH = 13;
export const BXL_EMBANKMENT = 8;
export const BXL_GROUND_Y = -0.4;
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
}

const _v = new THREE.Vector3();

/** Aucune variante spéciale : le registre applique le miroir générique (`variants/mirror.ts`). */
export function createTrack(opts: TrackCreateOptions = {}): BruxellesTrack {
  void opts;
  return createBruxellesTrack();
}

export function createBruxellesTrack(): BruxellesTrack {
  const R = BXL_ROAD_HALF_WIDTH;
  const W = BXL_WALL_HALF_WIDTH;
  // Spline de pré-calcul (mêmes paramètres que buildTrack ⇒ mêmes t).
  const pre = new TrackSpline(BXL_POINTS, R, W, SAMPLES, BXL_EMBANKMENT, BXL_GROUND_Y);
  const tAt = (x: number, z: number): number => pre.project(_v.set(x, 0, z)).t;
  const rampSmallT = tAt(BXL.rampSmallFoot[0], BXL.rampSmallFoot[1]);
  const rampBigT = tAt(BXL.rampBigFoot[0], BXL.rampBigFoot[1]);

  const track = buildTrack({
    name: 'Bruxelles — Rallye de la Grand-Place',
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
      grass: 0x948b7c, // pavage urbain (talus + sol)
      wallColors: [0xd8ccb2, BXP.brick],
      wallTop: 0xe8dfcb,
      padGlow: BXP.gold,
      padBase: 0x2b2f38,
    },
  }) as BruxellesTrack;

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

  // ------------------------------------------------------------------ Terrain : pavés, jardins du Mont des Arts
  const terrain = track.root.getObjectByName('terrain') as THREE.Mesh;
  const asphalt = new THREE.Color(BXP.asphalt);
  const grass = new THREE.Color(0x948b7c);
  const offroad = new THREE.Color(0xb3aa9a);
  const cobA = new THREE.Color(BXP.cobble);
  const cobB = new THREE.Color(BXP.cobbleDark);
  const lawn = new THREE.Color(BXP.lawn);
  const lawnDark = new THREE.Color(BXP.lawnDark);
  const same = (r: number, g: number, b: number, c: THREE.Color): boolean =>
    Math.abs(r - c.r) < 1e-3 && Math.abs(g - c.g) < 1e-3 && Math.abs(b - c.b) < 1e-3;
  const inMontGarden = (x: number, z: number): boolean => x > BXL.montX0 - 10 && x < BXL.montX1 + 30 && z > BXL.montZ - 40 && z < BXL.montZ + 40;
  recolorTriangles(terrain.geometry, (cx, cy, cz, r, g, b) => {
    if (same(r, g, b, asphalt)) {
      const s = spline.project(probe.set(cx, 0, cz)).t * L;
      if (!inCobbles(s)) return null;
      return Math.floor(s / 1.2) % 2 === 0 ? cobA : cobB;
    }
    // talus du Mont des Arts : jardins en terrasses (bandes de hauteur)
    if (inMontGarden(cx, cz) && (same(r, g, b, grass) || same(r, g, b, offroad)) && cy > BXL_GROUND_Y + 0.5) {
      return Math.floor(cy / 1.3) % 2 === 0 ? lawn : lawnDark;
    }
    return null;
  });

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
  const decor = buildBruxellesDecor({
    track,
    groundY: BXL_GROUND_Y,
    upperY: UPPER_Y,
    corridor: { x: gx, z0: zIn, z1: zOut, half: BXL_SHORTCUT.halfWidth },
    mont,
  });

  // ------------------------------------------------------------------ Indices du raccourci (module commun)
  const hints = buildShortcutHints(track, {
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

  track.features = { cobbles, mont, corridor, shortcutPath, rampSmallT, rampBigT, decor };
  return track;
}
