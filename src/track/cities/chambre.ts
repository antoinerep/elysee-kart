/**
 * La Chambre — les karts, minuscules, font la course dans une chambre d'enfant (fiche : `docs/circuit-chambre.md`).
 * Tracé détaillé et repères : `props/chambre/layout.ts` ; décor : `props/chambre/decor.ts`.
 *
 * Gameplay :
 *  - règle graduée en longue montée, slalom du bureau (crayons, pile de cahiers = piliers solides) ;
 *  - **vol plané** du bureau au lit, sur toute la largeur : tout le monde vole. Une chute dans le vide ramène sur le
 *    bureau, avant le pad d'élan ; anneaux à gauche, le long du mur aux affiches ;
 *  - oreiller mou à l'extérieur du virage, matelas qui rebondit, deux plis de couette (tremplins ordinaires) ;
 *  - étagère : saut par-dessus le livre ouvert puis passage étroit (tranches de livres = hors-piste, serre-livres) ;
 *  - raccourci « Sous le lit » : tout droit sous le lit-tiroir, dans la poussière et le noir (surface 'dirt').
 *
 * Variantes : le miroir est appliqué par le registre (`variants/mirror.ts`) ; « Nuit de Noël » habille la chambre
 * (`props/chambre/noel.ts`) sans toucher au tracé, seuls six cadeaux sont à contourner sur la chaussée.
 */
import * as THREE from 'three';
import type { GroundHit, SoftObstacle, TrackCreateOptions, TrackProjection } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { TrackSpline, buildTrack, type BuiltTrack } from '../TrackBuilder';
import type { ShortcutPadSpec } from '../shortcutPads';
import { installHardShortcut } from '../hardShortcut';
import { dressHardShortcut } from '../hardShortcutLook';
import { hintSteps, installShortcutCorridor, installShortcutHints, type ShortcutCorridor } from '../shortcutHints';
import { buildChambreDecor, type ChambreDecor } from '../props/chambre/decor';
import { NOEL_ENVIRONMENT, installNoel, type NoelInfo } from '../props/chambre/noel';
import { CH } from '../props/chambre/kit';
import { skinTrack } from '../props/chambre/skin';
import { BOOK_RAMP, BED, CHAMBRE_HARD, CHAMBRE_POINTS, DESK, FLOOR_Z, FLY_FOOT_X, FLY_RESPAWN_X, FLY_Z, FOLD_RAMPS, MATTRESS_RAMP, NARROW, PILLARS, PILLOW, RUG_TURN_Z, SECRET, SHELF_Y } from '../props/chambre/layout';
import { addCrotte, type CrotteSpot } from '../props/common/crotte';
import { runSteps, type Steps } from '../../core/steps';

/** Crotte géante signature : sur le pot. */
const CROTTE: CrotteSpot = { x: 125, y: -0.2, z: 132, face: [160, 68], size: 10, base: 'pot', baseHeight: 4 };

export const meta = cityMeta('chambre');

export const CHAMBRE_ROAD_HALF_WIDTH = 8;
export const CHAMBRE_WALL_HALF_WIDTH = 11;
const SAMPLES = 1800;

/** Élan vertical des tremplins (m/s). */
export const CHAMBRE_LAUNCH_UP_GLIDE = 15;
export const CHAMBRE_LAUNCH_UP_MATTRESS = 11;
export const CHAMBRE_LAUNCH_UP_FOLD = 4.5;
export const CHAMBRE_LAUNCH_UP_BOOK = 5.5;
/** Durée max parachute ouvert (s) et demi-largeur du couloir de vol (m). */
export const CHAMBRE_GLIDE_MAX_TIME = 3;
export const CHAMBRE_GLIDE_HALF_WIDTH = 11.4;
const FLY_RAMP = { length: 7, height: 1.6 } as const;
/** Début de la réception (m depuis le pied) et zone laissée libre : du poser le plus court au plus long. */
export const CHAMBRE_LANDING_START = 60;
export const CHAMBRE_LANDING: readonly [number, number] = [55, 132];
/** Sous cette hauteur au-dessus du vide, le kart est perdu : la projection le ramène avant le tremplin. */
export const CHAMBRE_VOID_LOST_Y = 4.2;

/** Repère du vol : u = m depuis le pied, latéral (− = gauche), y absolu. */
export interface AirSpot {
  readonly u: number;
  readonly lateral: number;
  readonly y: number;
}
export const CHAMBRE_RINGS: readonly AirSpot[] = [
  { u: 26, lateral: -5, y: 17.5 },
  { u: 38, lateral: -6.5, y: 15.4 },
  { u: 50, lateral: -5.8, y: 12.7 },
];
export const CHAMBRE_RING_RADIUS = 2;
/** Pièces du vol : ligne sûre au centre (neutre), ligne risquée entre les anneaux (piqué), prises aux 4 cylindrées. */
export const CHAMBRE_COINS_SAFE: readonly AirSpot[] = [
  { u: 40, lateral: 0, y: 16.4 },
  { u: 50, lateral: 0, y: 15.3 },
  { u: 60, lateral: 0, y: 14.1 },
  { u: 70, lateral: 0, y: 12.8 },
];
export const CHAMBRE_COINS_RISKY: readonly AirSpot[] = [
  { u: 29, lateral: -6.2, y: 17.3 },
  { u: 32, lateral: -6.4, y: 16.9 },
  { u: 35, lateral: -6.6, y: 16.4 },
  { u: 41, lateral: -6.8, y: 15 },
  { u: 44, lateral: -6.8, y: 14.4 },
  { u: 47, lateral: -6.8, y: 13.7 },
];

/** Oreiller : mou à l'extérieur du virage. */
export const CHAMBRE_PILLOW_SPEED = 0.8;
export const CHAMBRE_PILLOW_GRIP = 0.9;
/** Passage secret sous le lit-tiroir. */
export const CHAMBRE_SHORTCUT = { halfWidth: SECRET.half, grip: 0.85, speedMult: 0.9 } as const;
/**
 * Turbo du passage (réserve prévue par la fiche). Sans lui : 1,10 s de gain sans drift, mais −0,40 s pour un expert
 * Élysée qui enchaîne les mini-turbos sur la route. Avec lui : 1,70 s et +0,16 s.
 */
export const CHAMBRE_SHORTCUT_PADS: ShortcutPadSpec[] = [{ u0: 100, length: 8 }];

const PAD_ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [-100, 25],
  [-150, 42],
  [-34, FLY_Z],
];
const ITEM_ANCHORS: ReadonlyArray<{ at: readonly [number, number]; count: number }> = [
  { at: [-150, 70], count: 5 },
  { at: [-116, FLY_Z], count: 4 },
  { at: [160, 44], count: 5 },
  { at: [25, 15], count: 4 },
];
/** Portes de checkpoint (ancres monde → t). Aucune dans la section contournée par le passage secret. */
const CHECKPOINT_ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [-125, RUG_TURN_Z + 25],
  [-150, -15],
  [-150, -75],
  [-78, FLY_Z],
  [-20, FLY_Z],
  [80, FLY_Z],
  [151, -111],
  [160, -24],
  [151, FLOOR_Z - 9],
  [16, -51],
  [-37, -60],
  [-91, -51],
];

export interface ChambreFeatures {
  /** t du pied du tremplin de vol. */
  jumpT: number;
  /** Vide du vol (abscisses m). */
  gap: [number, number];
  corridor: ShortcutCorridor;
  shortcutPath: THREE.Vector3[];
  decor: ChambreDecor;
}

export interface ChambreTrack extends BuiltTrack {
  features: ChambreFeatures;
  /** Variante « Nuit de Noël » : cadeaux, train, lumières et mesures du décor. */
  noel?: NoelInfo;
  movingObstacles: { position: THREE.Vector3; radius: number; soft?: SoftObstacle }[];
}


export function* trackSteps(opts: TrackCreateOptions = {}): Steps<ChambreTrack> {
  return yield* chambreSteps(opts.variant === 'noel');
}

export function createTrack(opts: TrackCreateOptions = {}): ChambreTrack {
  return runSteps(trackSteps(opts));
}

export function* chambreSteps(noel = false): Steps<ChambreTrack> {
  // propres à cette construction : une autre peut avancer entre deux étapes (core/steps.ts)
  const _v = new THREE.Vector3();
  const R = CHAMBRE_ROAD_HALF_WIDTH;
  const W = CHAMBRE_WALL_HALF_WIDTH;
  const pre = new TrackSpline(CHAMBRE_POINTS, R, W, SAMPLES, 1, 0);
  const Lp = pre.length;
  const tAt = (x: number, z: number): number => pre.project(_v.set(x, 0, z)).t;
  const jumpT = tAt(FLY_FOOT_X, FLY_Z);
  const air = (a: AirSpot): { t: number; lateral: number; height: number } => ({ t: jumpT + a.u / Lp, lateral: a.lateral, height: a.y - pre.baseY(jumpT * Lp + a.u) });
  yield;

  const track = buildTrack({
    name: noel ? 'La Chambre — Nuit de Noël' : 'La Chambre',
    controlPoints: CHAMBRE_POINTS,
    roadHalfWidth: R,
    wallHalfWidth: W,
    samples: SAMPLES,
    embankmentWidth: 1,
    groundY: 0,
    groundSize: 200,
    bank: { factor: 0.8, flat: [[tAt(-60, FLY_Z), tAt(118, FLY_Z)], [tAt(-10, -60), tAt(-66, -60)]] },
    ramps: [
      { t: jumpT, halfWidth: R, ...FLY_RAMP, launchUp: CHAMBRE_LAUNCH_UP_GLIDE, glide: { landingT: jumpT + CHAMBRE_LANDING_START / Lp, maxTime: CHAMBRE_GLIDE_MAX_TIME, halfWidth: CHAMBRE_GLIDE_HALF_WIDTH } },
      { t: tAt(MATTRESS_RAMP[0], MATTRESS_RAMP[1]), halfWidth: R, length: 5, height: 0.9, launchUp: CHAMBRE_LAUNCH_UP_MATTRESS },
      ...FOLD_RAMPS.map(([x, z]) => ({ t: tAt(x, z), halfWidth: R, length: 4, height: 0.35, launchUp: CHAMBRE_LAUNCH_UP_FOLD })),
      { t: tAt(BOOK_RAMP[0], BOOK_RAMP[1]), halfWidth: R, length: 5, height: 0.65, launchUp: CHAMBRE_LAUNCH_UP_BOOK },
    ],
    airRings: CHAMBRE_RINGS.map((a) => ({ ...air(a), radius: CHAMBRE_RING_RADIUS })),
    airCoins: [...CHAMBRE_COINS_SAFE, ...CHAMBRE_COINS_RISKY].map(air),
    boostPads: PAD_ANCHORS.map(([x, z]) => ({ t: tAt(x, z), lateral: 0, length: 8, halfWidth: 2 })),
    itemBoxRows: ITEM_ANCHORS.map((r) => ({ t: tAt(r.at[0], r.at[1]), count: r.count })),
    checkpoints: [0, ...CHECKPOINT_ANCHORS.map(([x, z]) => tAt(x, z))],
    spawnBehind: 5,
    environment: noel ? NOEL_ENVIRONMENT : {
      skyColor: 0xbfe0f2, // papier peint clair au-delà des murs
      fogColor: 0xd8e6ee, // air un peu laiteux de fin d'après-midi
      fogNear: 260,
      fogFar: 980,
      light: { sunColor: 0xffe6bd, sunIntensity: 2.3, hemiSky: 0xf2f8ff, hemiGround: 0xe3c9a6, hemiIntensity: 1.4 },
    },
    palette: { asphalt: CH.rugRoad, checkerA: CH.black, checkerB: CH.white, padGlow: 0xffb300, padBase: 0x24305e },
  }) as ChambreTrack;
  yield;

  const spline = track.spline;
  const L = track.length;
  const sAt = (x: number, z: number): number => spline.project(_v.set(x, 0, z)).t * L;

  // ------------------------------------------------------------------ Requête de sol enrichie
  let decor: ChambreDecor | null = null;
  const overVoid = (x: number, z: number): boolean => x > DESK.x1 && x < BED.x0 && z < DESK.z1;
  const baseSample = track.sampleGround;
  const cos0 = Math.cos((PILLOW.a0 * Math.PI) / 180);
  const cos1 = Math.cos((PILLOW.a1 * Math.PI) / 180);
  const rIn = PILLOW.r - PILLOW.latIn;
  track.sampleGround = (x: number, z: number): GroundHit | null => {
    if (overVoid(x, z)) return null;
    if (x > BED.x0 && x < BED.x0 + 14 && z < BED.z1) decor?.wakeUp();
    const hit = baseSample(x, z);
    if (!hit || hit.surface !== 'road') return hit;
    // Étagère : seule la bande centrale est roulante, les tranches de livres freinent comme le bas-côté.
    if (x > NARROW.x0 && x < NARROW.x1 && hit.height > SHELF_Y * 0.5 && Math.abs(z + 60) > NARROW.half) {
      hit.surface = 'offroad';
      return hit;
    }
    // Oreiller : arc extérieur du virage du lit.
    const dx = x - PILLOW.c[0];
    const dz = z - PILLOW.c[1];
    if (dx > 0 && dz < 0) {
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d > rIn && d < PILLOW.r + R && dx > d * cos0 && dx < d * cos1) {
        hit.grip = CHAMBRE_PILLOW_GRIP;
        hit.speedMult = CHAMBRE_PILLOW_SPEED;
      }
    }
    return hit;
  };

  // Chute dans le vide : la projection ramène au bureau, avant le tremplin (jamais au-dessus du vide ni au-delà).
  // y = 0 exactement : requête de planification (ligne de course, minimap…), pas un kart.
  const baseProject = track.project;
  track.project = (p: THREE.Vector3): TrackProjection => (p.y < CHAMBRE_VOID_LOST_Y && p.y !== 0 && overVoid(p.x, p.z) ? baseProject(_v.set(FLY_RESPAWN_X, 0, p.z)) : baseProject(p));

  // ------------------------------------------------------------------ Passage secret (bord de route à bord de route)
  const flat = (p: readonly [number, number]): THREE.Vector3 => new THREE.Vector3(p[0], 0, p[1]);
  const a = flat(SECRET.from);
  const b = flat(SECRET.to);
  const shortcutPath = new THREE.CubicBezierCurve3(a, flat(SECRET.c1), flat(SECRET.c2), b).getPoints(14);
  const entryT = spline.project(_v.copy(a)).t;
  const exitT = spline.project(_v.copy(b)).t;
  const corridor = installShortcutCorridor(track, { path: shortcutPath, entryT, exitT, surface: 'dirt', ...CHAMBRE_SHORTCUT, pads: CHAMBRE_SHORTCUT_PADS });

  // ------------------------------------------------------------------ Habillage et décor
  yield* skinTrack(track, [-141, -111], SAMPLES);
  const dressed = yield* buildChambreDecor({ track, footS: jumpT * L, landing: CHAMBRE_LANDING, corridor, noel });
  track.addUpdater((dt, time) => dressed.update(dt, time));
  yield;

  const hints = yield* hintSteps(track, {
    entryT,
    exitT,
    side: 'right',
    entryLateral: Math.abs(spline.lateralOf(a.x, a.z)),
    pathPoints: shortcutPath,
    theme: 'chambre',
    corridor,
    dirtWidth: 2 * CHAMBRE_SHORTCUT.halfWidth - 0.6,
    pathColors: [0x57507a, 0x4c456d],
  });
  installShortcutHints(track, [hints]);
  dressHardShortcut(track, installHardShortcut(track, CHAMBRE_HARD), 'chambre');

  track.movingObstacles = PILLARS.map((p) => ({ position: new THREE.Vector3(p.c[0], p.y, p.c[1]), radius: p.r }));
  if (dressed.noel) {
    track.variant = 'noel';
    track.noel = dressed.noel;
    track.movingObstacles.push(...dressed.noel.obstacles);
    installNoel(track, dressed.noel);
  }
  decor = dressed; // le réveil n'écoute qu'une fois le circuit construit
  track.features = { decor: dressed, jumpT, gap: [sAt(DESK.x1, FLY_Z), sAt(BED.x0, FLY_Z)], corridor, shortcutPath };
  addCrotte(track.root, CROTTE);
  return track;
}

export function createChambreTrack(noel = false): ChambreTrack {
  return runSteps(chambreSteps(noel));
}
