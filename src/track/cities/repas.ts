/**
 * Repas présidentiel — les karts, minuscules, font la course sur la nappe d'un grand dîner d'État, ≈ 1,5 km.
 *
 * Grande table en U dans une salle de réception dorée (lustres, moulures, rideaux rouges, parquet en
 * contrebas). Les convives — des dirigeants du monde caricaturés en bustes géants — regardent passer le
 * kart de tête (décor non jouable, `props/repas/convives.ts`). Tracé détaillé : `props/repas/layout.ts`.
 *
 * Gameplay :
 *  - nappe = route ; bord brodé et miettes = hors-piste ; taches de vin / flaque de la saucière = glissant
 *    (surface 'water', grip réduit) ; porcelaine des assiettes = route ;
 *  - assiettes plates : le rebord fait tremplin (petit saut) ; assiettes creuses : épingles relevées ;
 *  - serviette pliée en tremplin ; **grand saut** au-dessus du vide entre les deux branches du U (un kart
 *    trop lent retombe sur le plateau de service incliné et remonte sur la table d'en face) ;
 *  - verres posés sur la nappe = piliers solides (obstacles fixes) ;
 *  - raccourci : la corde du détour du plateau de fromages, sous une baguette (miettes, 'dirt'), avec
 *    deux dalles turbo (gain visé 1–1,8 s).
 *
 * Variantes : le miroir est appliqué par le registre (`variants/mirror.ts`).
 */
import * as THREE from 'three';
import type { GroundHit, TrackCreateOptions } from '../../core/types';
import type { TrackMeta } from '../registry';
import { TrackSpline, buildTrack, type BuiltTrack } from '../TrackBuilder';
import { buildShortcutHints, installShortcutCorridor, installShortcutHints, type ShortcutCorridor } from '../shortcutHints';
import { REP, filterTriangles, recolorTriangles } from '../props/repas/kit';
import { BOTTLE, NAPKIN_RAMP, PLATES, PLATE_RISE, REPAS, REPAS_POINTS, STAINS } from '../props/repas/layout';
import { buildRepasDecor, type RepasDecor } from '../props/repas/decor';

export const meta: TrackMeta = { id: 'repas', name: 'Repas présidentiel', city: 'Palais de l\u2019Élysée', country: 'FR', milestone: 'M7' };

export const REPAS_ROAD_HALF_WIDTH = 8;
export const REPAS_WALL_HALF_WIDTH = 11;
/** Rebord de nappe sous les murs (le reste du dessus de table est posé par le décor). */
export const REPAS_EMBANKMENT = 1;
export const REPAS_GROUND_Y = -0.3;
const SAMPLES = 2000;

/** Taches de vin / sauce : glissant (grip réduit), à peine ralenti. */
export const REPAS_STAIN_GRIP = 0.62;
export const REPAS_STAIN_SPEED = 0.93;
/** Plateau de service incliné sous le grand saut : on y retombe si le saut est trop court. */
export const REPAS_GAP_DROP = -6;
export const REPAS_GAP_GRIP = 0.85;
export const REPAS_GAP_SPEED = 0.8;

/** Tremplins : rebord d'assiette (petit), serviette pliée (moyen), grand saut au-dessus du vide. */
export const REPAS_LAUNCH_UP_RIM = 4.5;
export const REPAS_LAUNCH_UP_NAPKIN = 6.5;
export const REPAS_LAUNCH_UP_BIG = 12;
const RIM_RAMP = { length: 4.5, height: 0.35 } as const;

/** Raccourci : couloir de miettes sous la baguette (6,4 m), deux dalles turbo. */
export const REPAS_SHORTCUT = { halfWidth: 3.2, grip: 0.85, speedMult: 0.9 } as const;
/** Dalles turbo du raccourci : abscisses (m, le long du couloir, depuis l'entrée) et longueur. */
export const REPAS_SHORTCUT_TURBOS: ReadonlyArray<number> = [10, 62];
export const REPAS_SHORTCUT_TURBO_LENGTH = 6;
export const REPAS_SHORTCUT_TURBO_HALF = 2.2;

const PAD_ANCHORS: Array<{ at: readonly [number, number]; lateral: number }> = [
  { at: [50, 142], lateral: 0 }, // allée intérieure est
  { at: [29, REPAS.jumpZ], lateral: 0 }, // élan du grand saut
  { at: [-50, 72], lateral: 2 }, // réception, allée intérieure ouest
  { at: [-96, -44], lateral: -2.5 }, // sortie du slalom ouest
];
const ITEM_ANCHORS: Array<{ at: readonly [number, number]; count: number }> = [
  { at: [95, -92], count: 5 },
  { at: [50, 108], count: 4 },
  { at: [-50, 92], count: 4 },
  { at: [-94, 84], count: 5 },
  { at: [-95, -146], count: 4 },
];
/** Portes de checkpoint (ancres monde → t). Aucune dans le détour du plateau de fromages (raccourci légal). */
const CHECKPOINT_ANCHORS: Array<readonly [number, number]> = [
  [62, -195],
  [95, -118],
  [95, 70],
  [95, 150],
  [72.5, 222.5],
  [50, 140],
  [22, REPAS.jumpZ],
  [-22, REPAS.jumpZ],
  [-50, 110],
  [-72.5, 222.5],
  [-95, 140],
  [-90, 50],
  [-100, -20],
  [-95, -110],
  [-80, -192],
];

export interface RepasFeatures {
  /** Vide du grand saut (abscisses m). */
  gap: [number, number];
  /** t du pied du grand tremplin. */
  jumpT: number;
  /** Abscisses (m) des plateaux d'assiette plate. */
  plates: Array<[number, number]>;
  /** Épingles des assiettes creuses (abscisses m). */
  bowls: Array<[number, number]>;
  corridor: ShortcutCorridor;
  shortcutPath: THREE.Vector3[];
  /** Dalles turbo du raccourci (centre monde). */
  shortcutTurbos: THREE.Vector3[];
  decor: RepasDecor;
}

export interface RepasTrack extends BuiltTrack {
  features: RepasFeatures;
  movingObstacles: { position: THREE.Vector3; radius: number }[];
}

const _v = new THREE.Vector3();

export function createTrack(opts: TrackCreateOptions = {}): RepasTrack {
  void opts;
  return createRepasTrack();
}

export function createRepasTrack(): RepasTrack {
  const R = REPAS_ROAD_HALF_WIDTH;
  const W = REPAS_WALL_HALF_WIDTH;
  const pre = new TrackSpline(REPAS_POINTS, R, W, SAMPLES, REPAS_EMBANKMENT, REPAS_GROUND_Y);
  const Lp = pre.length;
  const tAt = (x: number, z: number): number => pre.project(_v.set(x, 0, z)).t;
  const wrapT = (t: number): number => ((t % 1) + 1) % 1;
  const span = (t: number, before: number, after: number): [number, number] => [wrapT(t - before / Lp), wrapT(t + after / Lp)];

  // Tremplins : rebord des assiettes plates (sens de la course), serviette, grand saut.
  const plateT = PLATES.map((p) => tAt(p.c[0], p.c[1]));
  const rimT = PLATES.map((p, i) => {
    const dir = i === 0 ? 1 : -1; // est : cap sud ; ouest : cap nord
    return tAt(p.c[0], p.c[1] - dir * 16);
  });
  const napkinT = tAt(NAPKIN_RAMP[0], NAPKIN_RAMP[1]);
  const jumpT = tAt(REPAS.jumpFootX, REPAS.jumpZ);
  const hairpinT = [tAt(REPAS.hairpinX, REPAS.hairpinZ + REPAS.hairpinR), tAt(-REPAS.hairpinX, REPAS.hairpinZ + REPAS.hairpinR)];

  const track = buildTrack({
    name: 'Repas présidentiel',
    controlPoints: REPAS_POINTS,
    roadHalfWidth: R,
    wallHalfWidth: W,
    samples: SAMPLES,
    embankmentWidth: REPAS_EMBANKMENT,
    groundY: REPAS_GROUND_Y,
    groundSize: 200,
    bank: {
      factor: 0.8,
      flat: [...plateT.map((t) => span(t, 30, 30)), span(napkinT, 10, 20), span(jumpT, 14, 40)],
    },
    ramps: [
      ...rimT.map((t) => ({ t, lateral: 0, halfWidth: R, length: RIM_RAMP.length, height: RIM_RAMP.height, launchUp: REPAS_LAUNCH_UP_RIM })),
      { t: napkinT, lateral: 0, halfWidth: 5, length: 5, height: 0.9, launchUp: REPAS_LAUNCH_UP_NAPKIN },
      { t: jumpT, lateral: 0, halfWidth: R, length: 7, height: 1.6, launchUp: REPAS_LAUNCH_UP_BIG },
    ],
    boostPads: PAD_ANCHORS.map((p) => ({ t: tAt(p.at[0], p.at[1]), lateral: p.lateral, length: 8, halfWidth: 2 })),
    itemBoxRows: ITEM_ANCHORS.map((r) => ({ t: tAt(r.at[0], r.at[1]), count: r.count })),
    checkpoints: [0, ...CHECKPOINT_ANCHORS.map(([x, z]) => tAt(x, z))],
    spawnBehind: 5,
    environment: {
      skyColor: 0x4a2c1c, // boiseries sombres et plafond dans la pénombre
      fogColor: 0x5a3a24, // halo chaud des lustres
      fogNear: 180,
      fogFar: 760,
      light: { sunColor: 0xfff1dc, sunIntensity: 2.0, hemiSky: 0xfff4e4, hemiGround: 0xb08a66, hemiIntensity: 1.2 },
    },
    palette: {
      asphalt: REP.cloth,
      roadLine: REP.cloth, // pas de marquage : la nappe
      curbA: REP.embroidery,
      curbB: REP.cloth,
      offroad: REP.crumbs,
      grass: REP.clothShade,
      wallColors: [REP.silver, REP.silverDark],
      wallTop: REP.porcelain,
      rampA: REP.porcelain,
      rampB: REP.napkinRed,
      rampSide: REP.clothShade,
      checkerA: REP.goldDark,
      checkerB: REP.porcelain,
      padGlow: 0xffd34d,
      padBase: 0x5a1a22,
    },
  }) as RepasTrack;

  const spline = track.spline;
  const L = track.length;
  if (Math.abs(L - Lp) > 1e-6) throw new Error('repas : spline de pré-calcul incohérente');
  const sAt = (x: number, z: number): number => spline.project(_v.set(x, 0, z)).t * L;

  // ------------------------------------------------------------------ Zones (abscisses)
  const gap: [number, number] = [sAt(REPAS.voidHalf, REPAS.jumpZ), sAt(-REPAS.voidHalf, REPAS.jumpZ)];
  const plates: Array<[number, number]> = PLATES.map((p, i) => {
    const dir = i === 0 ? 1 : -1;
    return [sAt(p.c[0], p.c[1] - dir * 14), sAt(p.c[0], p.c[1] + dir * 14)];
  });
  const bowls: Array<[number, number]> = hairpinT.map((t) => [t * L - 38, t * L + 38]);
  const inRange = (s: number, r: readonly [number, number]): boolean => s >= r[0] && s <= r[1];

  // ------------------------------------------------------------------ Requête de sol enrichie
  const baseSample = track.sampleGround;
  const probe = new THREE.Vector3();
  const gapLen = gap[1] - gap[0];
  const sampleGround = (x: number, z: number): GroundHit | null => {
    const hit = baseSample(x, z);
    if (!hit) return null;
    if (hit.surface === 'ramp' || hit.surface === 'boost') return hit;
    const pr = spline.project(probe.set(x, 0, z));
    const s = pr.t * L;
    if (Math.abs(pr.lateral) <= W + REPAS_EMBANKMENT && inRange(s, gap)) {
      // Plateau de service incliné : remonte de REPAS_GAP_DROP jusqu'à la nappe d'en face.
      const k = -REPAS_GAP_DROP / gapLen;
      hit.height = REPAS_GAP_DROP + (s - gap[0]) * k;
      hit.normal.set(-pr.tangent.x * k, 1, -pr.tangent.z * k).normalize();
      hit.surface = 'road';
      hit.grip = REPAS_GAP_GRIP;
      hit.speedMult = REPAS_GAP_SPEED;
      return hit;
    }
    if (hit.surface !== 'road') return hit;
    for (let i = 0; i < STAINS.length; i++) {
      const st = STAINS[i];
      const dx = x - st.c[0];
      const dz = z - st.c[1];
      if (dx * dx + dz * dz <= st.r * st.r) {
        hit.surface = 'water';
        hit.grip = REPAS_STAIN_GRIP;
        hit.speedMult = REPAS_STAIN_SPEED;
        return hit;
      }
    }
    return hit;
  };
  track.sampleGround = sampleGround;

  // ------------------------------------------------------------------ Terrain : vide du saut, sol géant
  const terrain = track.root.getObjectByName('terrain') as THREE.Mesh;
  const structures = track.root.getObjectByName('structures') as THREE.Mesh;
  const sOf = (x: number, z: number): number => spline.project(probe.set(x, 0, z)).t * L;
  filterTriangles(terrain.geometry, (cx, _cy, cz, area) => {
    if (area > 2000) return false; // sol plat du builder : remplacé par la nappe et le parquet du décor
    if (Math.abs(cx) < REPAS.voidHalf - 0.05 && Math.abs(cz - REPAS.jumpZ) < W + 3) return false;
    return true;
  });
  filterTriangles(structures.geometry, (cx, _cy, cz) => {
    if (Math.abs(cz - REPAS.jumpZ) > W + 3) return true;
    if (Math.abs(cx) >= REPAS.voidHalf + 0.3) return true;
    return Math.abs(spline.lateralOf(cx, cz)) < R; // murs ôtés au-dessus du vide (le tremplin reste)
  });

  // Nappe : plis légers, porcelaine des assiettes et des assiettes creuses, taches de vin et de sauce.
  const cloth = new THREE.Color(REP.cloth);
  const fold = new THREE.Color(REP.clothFold);
  const porcelain = new THREE.Color(REP.porcelain);
  const porcelainShade = new THREE.Color(REP.porcelainShade);
  const goldFilet = new THREE.Color(REP.gold);
  const wine = new THREE.Color(REP.wine);
  const sauce = new THREE.Color(REP.sauce);
  const same = (r: number, g: number, b: number, c: THREE.Color): boolean =>
    Math.abs(r - c.r) < 1e-3 && Math.abs(g - c.g) < 1e-3 && Math.abs(b - c.b) < 1e-3;
  recolorTriangles(terrain.geometry, (cx, _cy, cz, r, g, b) => {
    if (!same(r, g, b, cloth)) return null;
    for (const st of STAINS) {
      const d = Math.hypot(cx - st.c[0], cz - st.c[1]);
      // contour irrégulier (gouttes)
      const wob = 1 + 0.18 * Math.sin(Math.atan2(cz - st.c[1], cx - st.c[0]) * 5 + st.c[0]);
      if (d <= st.r * wob) return st.kind === 'wine' ? wine : sauce;
    }
    const s = sOf(cx, cz);
    for (let i = 0; i < PLATES.length; i++) {
      const p = PLATES[i];
      const d = Math.hypot(cx - p.c[0], cz - p.c[1]);
      if (d <= p.r) {
        if (Math.abs(d - p.r * 0.72) < 0.6) return goldFilet;
        return d > p.r * 0.72 ? porcelainShade : porcelain;
      }
    }
    for (const bw of bowls) if (inRange(s, bw)) return Math.floor(s / 4) % 5 === 0 ? goldFilet : porcelain;
    return Math.floor(s / 7) % 4 === 0 ? fold : null;
  });

  // ------------------------------------------------------------------ Raccourci : la corde x = 95 sous la baguette
  const X = REPAS.shortcutX;
  let zIn: number = REPAS.shortcutZ0;
  let zOut: number = REPAS.shortcutZ1;
  for (let z = -20; z > REPAS.shortcutZ0 - 30; z -= 0.5) {
    if (Math.abs(spline.lateralOf(X, z)) <= R + 1) {
      zIn = z + 0.5;
      break;
    }
  }
  for (let z = -20; z < REPAS.shortcutZ1 + 30; z += 0.5) {
    if (Math.abs(spline.lateralOf(X, z)) <= R + 1) {
      zOut = z - 0.5;
      break;
    }
  }
  const shortcutPath: THREE.Vector3[] = [];
  {
    const n = Math.max(2, Math.round((zOut - zIn) / 15));
    for (let i = 0; i <= n; i++) shortcutPath.push(new THREE.Vector3(X, 0, zIn + ((zOut - zIn) * i) / n));
  }
  const entryT = spline.project(_v.copy(shortcutPath[0])).t;
  const exitT = spline.project(_v.copy(shortcutPath[shortcutPath.length - 1])).t;
  const corridor = installShortcutCorridor(track, {
    path: shortcutPath,
    halfWidth: REPAS_SHORTCUT.halfWidth,
    entryT,
    exitT,
    surface: 'dirt',
    grip: REPAS_SHORTCUT.grip,
    speedMult: REPAS_SHORTCUT.speedMult,
  });
  // Dalles turbo dans le couloir (surface 'boost' comme un pad)
  const shortcutTurbos = REPAS_SHORTCUT_TURBOS.map((u) => new THREE.Vector3(X, 0, zIn + u + REPAS_SHORTCUT_TURBO_LENGTH / 2));
  {
    const corrSample = track.sampleGround;
    const half = REPAS_SHORTCUT_TURBO_LENGTH / 2;
    track.sampleGround = (x: number, z: number): GroundHit | null => {
      const hit = corrSample(x, z);
      if (!hit || hit.surface !== 'dirt') return hit;
      if (Math.abs(x - X) > REPAS_SHORTCUT_TURBO_HALF) return hit;
      for (let i = 0; i < shortcutTurbos.length; i++) {
        if (Math.abs(z - shortcutTurbos[i].z) <= half) {
          hit.surface = 'boost';
          return hit;
        }
      }
      return hit;
    };
  }

  // ------------------------------------------------------------------ Décor
  const decor = buildRepasDecor({
    track,
    gap,
    plates,
    corridor: { x: X, z0: zIn, z1: zOut, half: REPAS_SHORTCUT.halfWidth },
    turbos: shortcutTurbos.map((p) => ({ center: p, length: REPAS_SHORTCUT_TURBO_LENGTH, half: REPAS_SHORTCUT_TURBO_HALF })),
    bottle: BOTTLE,
    plateRise: PLATE_RISE,
  });
  track.addUpdater((dt, time) => decor.update(dt, time));

  // ------------------------------------------------------------------ Indices du raccourci (module commun)
  const hints = buildShortcutHints(track, {
    entryT,
    exitT,
    side: spline.lateralOf(shortcutPath[1].x, shortcutPath[1].z) >= 0 ? 'right' : 'left',
    entryLateral: Math.abs(spline.lateralOf(shortcutPath[0].x, shortcutPath[0].z)),
    pathPoints: shortcutPath,
    theme: 'repas',
    name: 'Sous la baguette',
    hintText: 'Par la baguette',
    corridor,
    dirtWidth: 2 * REPAS_SHORTCUT.halfWidth - 0.6,
    pathColors: [REP.crumbs, REP.bread],
  });
  installShortcutHints(track, [hints]);

  track.movingObstacles = decor.obstacles;
  track.features = { gap, jumpT, plates, bowls, corridor, shortcutPath, shortcutTurbos, decor };
  return track;
}
