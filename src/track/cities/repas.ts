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
 *  - serviette pliée en tremplin ; **vol plané** (« Parachute doré ») au-dessus du vide entre les deux branches
 *    du U, sous les lustres : plateau doré, virage à gauche piloté, anneaux à la corde. Un kart qui tombe trop tôt
 *    retombe sur le plateau de service incliné et remonte sur la table d'en face, plus lentement ;
 *  - verres posés sur la nappe = piliers solides (obstacles fixes) ;
 *  - raccourci : la corde du détour du plateau de fromages, sous une baguette (miettes, 'dirt'), avec
 *    deux dalles turbo (gain visé 1–1,8 s).
 *
 * Variante « Le dessert » (`props/repas/dessert.ts`) : mêmes tracé, boîtes, raccourci et obstacles, plats changés en desserts ; quatre
 * flaques de chantilly prennent la place des taches de vin et de sauce. Le miroir est appliqué par le registre (`variants/mirror.ts`).
 */
import * as THREE from 'three';
import type { GroundHit, TrackCreateOptions } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { TrackSpline, buildTrack, type BuiltTrack } from '../TrackBuilder';
import { hintSteps, installShortcutCorridor, installShortcutHints, type ShortcutCorridor } from '../shortcutHints';
import { REP, filterSteps, recolorTriangles } from '../props/repas/kit';
import { BOTTLE, GAP_TRAY_HALF, NAPKIN_RAMP, PLATES, PLATE_RISE, REPAS, REPAS_POINTS, STAINS, jumpLineZ } from '../props/repas/layout';
import { buildRepasDecor, type RepasDecor } from '../props/repas/decor';
import { SWEET } from '../props/repas/dessertDishes';
import { addDessert, installCream, type DessertInfo } from '../props/repas/dessert';
import { addCrotte, type CrotteSpot } from '../props/common/crotte';
import { runSteps, type Steps } from '../../core/steps';

/** Crotte géante signature : servie sur un plat d’argent. */
const CROTTE: CrotteSpot = { x: 22, y: -0.1, z: 212, face: [84, 219], size: 14, base: 'plat', baseHeight: 1.6 };

export const meta = cityMeta('repas');

export const REPAS_ROAD_HALF_WIDTH = 8;
export const REPAS_WALL_HALF_WIDTH = 11;
/** Rebord de nappe sous les murs (le reste du dessus de table est posé par le décor). */
export const REPAS_EMBANKMENT = 1;
export const REPAS_GROUND_Y = -0.3;
const SAMPLES = 2000;

/** Taches de vin / sauce : glissant (grip réduit), à peine ralenti. */
export const REPAS_STAIN_GRIP = 0.62;
export const REPAS_STAIN_SPEED = 0.93;
/** Plateau de service incliné sous le vol : on y retombe si le saut est trop court. */
export const REPAS_GAP_DROP = -6;
export const REPAS_GAP_GRIP = 0.85;
export const REPAS_GAP_SPEED = 0.8;

/** Tremplins : rebord d'assiette (petit), serviette pliée (moyen), plateau doré du vol au-dessus du vide. */
export const REPAS_LAUNCH_UP_RIM = 4.5;
export const REPAS_LAUNCH_UP_NAPKIN = 6.5;
export const REPAS_LAUNCH_UP_GLIDE = 15;
/**
 * Couloir de vol (demi-largeur, m) : la butée retient le kart au bord de la zone où l'on a le droit de se poser
 * (|lat| ≤ W − 0,9 + 0,5). Frôler le bord ralentit ; y entrer trop de face (> 9 m/s) = replacement.
 */
export const REPAS_GLIDE_HALF_WIDTH = 11.4;
const FLY_RAMP = { length: 7, height: 1.6 } as const;
/** Réception du vol (m depuis le pied du tremplin) : du poser le plus court (piqué 50cc) au plus long. */
export const REPAS_LANDING: readonly [number, number] = [42, 114];
/**
 * Ligne risquée, à la corde du virage : anneaux (u = m depuis le pied, latéral − = intérieur, hauteur). Il faut
 * viser la corde dès l'ouverture et piquer : la ligne sûre passe 7 m plus à droite.
 */
export const REPAS_RINGS: ReadonlyArray<{ u: number; lateral: number; height: number }> = [
  { u: 28, lateral: -6.8, height: 5.6 },
  { u: 37, lateral: -7.2, height: 4.4 },
  { u: 46, lateral: -6.6, height: 2.6 },
];
export const REPAS_RING_RADIUS = 2;
/** Pièces du vol (même repère que les anneaux), à une hauteur prise en 50cc comme en Élysée. */
export const REPAS_COINS_SAFE: ReadonlyArray<{ u: number; lateral: number; height: number }> = [
  { u: 30, lateral: -0.4, height: 5.7 },
  { u: 36, lateral: -0.4, height: 5.4 },
  { u: 42, lateral: 0.1, height: 4.9 },
  { u: 48, lateral: 0.9, height: 4.3 },
];
export const REPAS_COINS_RISKY: ReadonlyArray<{ u: number; lateral: number; height: number }> = [
  { u: 28, lateral: -6.2, height: 5.7 },
  { u: 32, lateral: -6.9, height: 5.4 },
  { u: 36, lateral: -7.3, height: 4.9 },
  { u: 40, lateral: -7.5, height: 4.4 },
  { u: 44, lateral: -7.5, height: 3.75 },
  { u: 48, lateral: -7.3, height: 3.1 },
];
const RIM_RAMP = { length: 4.5, height: 0.35 } as const;

/** Raccourci : couloir de miettes sous la baguette (6,4 m), deux dalles turbo. */
export const REPAS_SHORTCUT = { halfWidth: 3.2, grip: 0.85, speedMult: 0.9 } as const;
/** Dalles turbo du raccourci : abscisses (m, le long du couloir, depuis l'entrée) et longueur. */
export const REPAS_SHORTCUT_TURBOS: ReadonlyArray<number> = [10, 62];
export const REPAS_SHORTCUT_TURBO_LENGTH = 6;
export const REPAS_SHORTCUT_TURBO_HALF = 2.2;

const PAD_ANCHORS: Array<{ at: readonly [number, number]; lateral: number }> = [
  { at: [50, 142], lateral: 0 }, // allée intérieure est
  { at: [28, jumpLineZ(28)], lateral: 0 }, // élan du vol
  { at: [-50, 134], lateral: 0 }, // allée intérieure ouest, après la réception du vol
  { at: [-96, -44], lateral: -2.5 }, // sortie du slalom ouest
];
const ITEM_ANCHORS: Array<{ at: readonly [number, number]; count: number }> = [
  { at: [95, -92], count: 5 },
  { at: [50, 108], count: 4 },
  { at: [-50, 114], count: 4 },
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
  [22, jumpLineZ(22)],
  [-22, jumpLineZ(-22)],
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
  /** Variante « Le dessert » : ce qu'elle a posé. */
  dessert?: DessertInfo;
}


export function* trackSteps(opts: TrackCreateOptions = {}): Steps<RepasTrack> {
  return yield* repasSteps(opts.variant === 'dessert');
}

export function createTrack(opts: TrackCreateOptions = {}): RepasTrack {
  return runSteps(trackSteps(opts));
}

export function* repasSteps(dessert = false): Steps<RepasTrack> {
  // propres à cette construction : une autre peut avancer entre deux étapes (core/steps.ts)
  const _v = new THREE.Vector3();
  const linen = dessert ? SWEET : REP;
  /** Taches de vin et de sauce : aucune au dessert, la chantilly les remplace. */
  const stains = dessert ? [] : STAINS;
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
  const jumpT = tAt(REPAS.jumpFootX, jumpLineZ(REPAS.jumpFootX));
  const hairpinT = [tAt(REPAS.hairpinX, REPAS.hairpinZ + REPAS.hairpinR), tAt(-REPAS.hairpinX, REPAS.hairpinZ + REPAS.hairpinR)];
  yield;

  const track = buildTrack({
    name: dessert ? 'Repas présidentiel — Le dessert' : 'Repas présidentiel',
    controlPoints: REPAS_POINTS,
    roadHalfWidth: R,
    wallHalfWidth: W,
    samples: SAMPLES,
    embankmentWidth: REPAS_EMBANKMENT,
    groundY: REPAS_GROUND_Y,
    groundSize: 200,
    bank: {
      factor: 0.8,
      flat: [...plateT.map((t) => span(t, 30, 30)), span(napkinT, 10, 20), span(jumpT, 14, 175)],
    },
    ramps: [
      ...rimT.map((t) => ({ t, lateral: 0, halfWidth: R, length: RIM_RAMP.length, height: RIM_RAMP.height, launchUp: REPAS_LAUNCH_UP_RIM })),
      { t: napkinT, lateral: 0, halfWidth: 5, length: 5, height: 0.9, launchUp: REPAS_LAUNCH_UP_NAPKIN },
      { t: jumpT, lateral: 0, halfWidth: R, length: FLY_RAMP.length, height: FLY_RAMP.height, launchUp: REPAS_LAUNCH_UP_GLIDE, glide: { landingT: tAt(REPAS.landMark[0], REPAS.landMark[1]), halfWidth: REPAS_GLIDE_HALF_WIDTH } },
    ],
    airRings: REPAS_RINGS.map((a) => ({ t: jumpT + a.u / Lp, lateral: a.lateral, height: a.height, radius: REPAS_RING_RADIUS })),
    airCoins: [...REPAS_COINS_SAFE, ...REPAS_COINS_RISKY].map((c) => ({ t: jumpT + c.u / Lp, lateral: c.lateral, height: c.height })),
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
      asphalt: linen.cloth,
      roadLine: linen.cloth, // pas de marquage : la nappe
      curbA: REP.embroidery,
      curbB: linen.cloth,
      offroad: REP.crumbs,
      grass: linen.clothShade,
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
  yield;

  const spline = track.spline;
  const L = track.length;
  if (Math.abs(L - Lp) > 1e-6) throw new Error('repas : spline de pré-calcul incohérente');
  const sAt = (x: number, z: number): number => spline.project(_v.set(x, 0, z)).t * L;

  // ------------------------------------------------------------------ Zones (abscisses)
  const gap: [number, number] = [sAt(REPAS.voidHalf, jumpLineZ(REPAS.voidHalf)), sAt(-REPAS.voidHalf, jumpLineZ(-REPAS.voidHalf))];
  const plates: Array<[number, number]> = PLATES.map((p, i) => {
    const dir = i === 0 ? 1 : -1;
    return [sAt(p.c[0], p.c[1] - dir * 14), sAt(p.c[0], p.c[1] + dir * 14)];
  });
  const bowls: Array<[number, number]> = hairpinT.map((t) => [t * L - 38, t * L + 38]);
  /** Au-dessus du vide entre les branches (bords droits x = ±voidHalf, piste en biais). */
  const overVoid = (x: number, z: number): boolean => Math.abs(x) < REPAS.voidHalf && z > REPAS.baseZ1;
  const inRange = (s: number, r: readonly [number, number]): boolean => s >= r[0] && s <= r[1];

  // ------------------------------------------------------------------ Requête de sol enrichie
  const baseSample = track.sampleGround;
  const probe = new THREE.Vector3();
  const sampleGround = (x: number, z: number): GroundHit | null => {
    const hit = baseSample(x, z);
    if (!hit) return null;
    if (hit.surface === 'ramp' || hit.surface === 'boost') return hit;
    if (overVoid(x, z)) {
      // Hors du plateau : le vide. Un vol raté y tombe (replacement avant le tremplin).
      if (Math.abs(z - REPAS.jumpZ) > GAP_TRAY_HALF) return null;
      // Plateau de service incliné : remonte vers l'ouest, de REPAS_GAP_DROP jusqu'à la nappe d'en face.
      const k = REPAS_GAP_DROP / (2 * REPAS.voidHalf);
      hit.height = (x + REPAS.voidHalf) * k;
      hit.normal.set(-k, 1, 0).normalize();
      hit.surface = 'road';
      hit.grip = REPAS_GAP_GRIP;
      hit.speedMult = REPAS_GAP_SPEED;
      return hit;
    }
    if (hit.surface !== 'road') return hit;
    for (let i = 0; i < stains.length; i++) {
      const st = stains[i];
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
  const same = (r: number, g: number, b: number, c: THREE.Color): boolean =>
    Math.abs(r - c.r) < 1e-3 && Math.abs(g - c.g) < 1e-3 && Math.abs(b - c.b) < 1e-3;
  yield* filterSteps(terrain.geometry, (cx, _cy, cz, area) => {
    if (area > 2000) return false; // sol plat du builder : remplacé par la nappe et le parquet du décor
    return !(overVoid(cx, cz) && Math.abs(cz - REPAS.jumpZ) < 40);
  });
  // La piste franchit le bord de la table en biais : les triangles de rive sont ramenés au droit du bord.
  {
    const pos = terrain.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      if (overVoid(x, pos.getZ(i)) && Math.abs(pos.getZ(i) - REPAS.jumpZ) < 40) pos.setX(i, x < 0 ? -REPAS.voidHalf : REPAS.voidHalf);
    }
  }
  yield;
  yield* filterSteps(structures.geometry, (cx, _cy, cz) => {
    if (Math.abs(cz - REPAS.jumpZ) > 40 || Math.abs(cx) >= REPAS.voidHalf + 0.3) return true;
    return cx > 0 && Math.abs(spline.lateralOf(cx, cz)) < R; // murs ôtés au-dessus du vide (le tremplin reste)
  });
  // Tremplin de vol : plateau doré (les autres tremplins sont en porcelaine et rouge).
  {
    const footS = jumpT * L;
    const gold = new THREE.Color(REP.gold);
    const goldPale = new THREE.Color(REP.champagne);
    const goldDark = new THREE.Color(REP.goldDark);
    const rampA = new THREE.Color(REP.porcelain);
    const rampB = new THREE.Color(REP.napkinRed);
    const side = new THREE.Color(REP.clothShade);
    yield;
    recolorTriangles(structures.geometry, (cx, _cy, cz, r, g, b) => {
      const s = sOf(cx, cz);
      if (s < footS - 0.2 || s > footS + FLY_RAMP.length + 0.2 || Math.abs(spline.lateralOf(cx, cz)) > R + 0.1) return null;
      return same(r, g, b, rampA) ? goldPale : same(r, g, b, rampB) ? gold : same(r, g, b, side) ? goldDark : null;
    });
  }

  // Nappe : plis légers, porcelaine des assiettes et des assiettes creuses, taches de vin et de sauce.
  const cloth = new THREE.Color(linen.cloth);
  const fold = new THREE.Color(linen.clothFold);
  // au dessert : crèmes brûlées dans les assiettes plates, crème anglaise dans les assiettes creuses
  const porcelain = new THREE.Color(dessert ? SWEET.caramel : REP.porcelain);
  const porcelainShade = new THREE.Color(REP.porcelainShade);
  const burnt = new THREE.Color(SWEET.crust);
  const bowlTone = new THREE.Color(dessert ? SWEET.custard : REP.porcelain);
  const bowlFold = new THREE.Color(dessert ? SWEET.custardFold : REP.gold);
  const goldFilet = new THREE.Color(REP.gold);
  const wine = new THREE.Color(REP.wine);
  const sauce = new THREE.Color(REP.sauce);
  yield;
  recolorTriangles(terrain.geometry, (cx, _cy, cz, r, g, b) => {
    if (!same(r, g, b, cloth)) return null;
    for (const st of stains) {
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
        if (dessert && d < p.r * 0.72 && Math.sin(cx * 1.9 + Math.sin(cz)) * Math.sin(cz * 1.6) > 0.45) return burnt;
        return d > p.r * 0.72 ? porcelainShade : porcelain;
      }
    }
    for (const bw of bowls) if (inRange(s, bw)) return Math.floor(s / 4) % 5 === 0 ? bowlFold : bowlTone;
    return Math.floor(s / 7) % 4 === 0 ? fold : null;
  });
  yield;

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
  const decor = yield* buildRepasDecor({
    track,
    gap,
    plates,
    corridor: { x: X, z0: zIn, z1: zOut, half: REPAS_SHORTCUT.halfWidth },
    turbos: shortcutTurbos.map((p) => ({ center: p, length: REPAS_SHORTCUT_TURBO_LENGTH, half: REPAS_SHORTCUT_TURBO_HALF })),
    bottle: BOTTLE,
    plateRise: PLATE_RISE,
    flight: { footS: jumpT * L, landing: REPAS_LANDING },
    dessert,
  });
  if (!dessert) track.addUpdater((dt, time) => decor.update(dt, time)); // au dessert, tout suit l'horloge de course (`updateShow`)

  // ------------------------------------------------------------------ Indices du raccourci (module commun)
  const hints = yield* hintSteps(track, {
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
  if (dessert) {
    track.variant = 'dessert';
    track.dessert = yield* addDessert(track, decor, installCream(track));
  }
  track.features = { gap, jumpT, plates, bowls, corridor, shortcutPath, shortcutTurbos, decor };
  addCrotte(track.root, CROTTE);
  return track;
}

export function createRepasTrack(dessert = false): RepasTrack {
  return runSteps(repasSteps(dessert));
}
