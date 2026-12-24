/**
 * Les Marches du pouvoir — circuit très dur (fiche : `docs/circuit-tres-dur.md`). Tracé NU, à faire essayer avant tout
 * décor : route étroite sans barrière qui serpente sur 26 m de montée, trois trous de 8, 10 et 12 m, vol plané, toboggan.
 *
 * - Tracé, relief, largeurs, trous : `props/marches/layout.ts` ; route et marques : `road.ts` ; repères et vide : `decor.ts`.
 * - Règle de chute : quatre drapeaux ; objets réduits, signatures coupées (fiche §4.5 et §5.1).
 * - `sampleGround` rend `null` au-dessus du vide ; `project` suit la route, trous compris.
 */
import type { GroundHit, ItemKind, TrackCreateOptions } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { buildTrack, type BuiltTrack } from '../TrackBuilder';
import { buildMarchesDecor } from '../props/marches/decor';
import { FLIGHT, JUMPS, JUMP_LENGTH, MARCHES_HALF, MARCHES_ROAD_HALF_WIDTH, MARCHES_SAMPLES, MARCHES_WALL_HALF_WIDTH, buildMarchesLayout, type MarchesLayout, type Spot } from '../props/marches/layout';
import { buildRoad } from '../props/marches/road';

export const meta = cityMeta('marches');

export const MARCHES_ALLOWED_ITEMS: readonly ItemKind[] = ['coalition', 'bouclier', 'langueDeBois', 'referendum', 'greve'];
/** Début de la réception du vol (m après la lèvre), durée du parachute (s), demi-largeur du couloir (m). */
const LANDING_AFTER_LIP = 96;
const GLIDE_MAX_TIME = 2.6;
const GLIDE_HALF_WIDTH = 11.4;

/** Drapeaux : sortie de la montée, épingle 1, épingle 2, sommet. */
const FLAG_SPOTS: readonly Spot[] = [[50.3, 22.9], [-66.8, 18.8], [46.9, -21.2], [-93, -60]];
const GATE_SPOTS: readonly Spot[] = [
  [30, 220], [72, 160], [66, 60], [8, 20], [-77, 11], [-21, -20], [60, -39], [-20, -60], [-118, -60], [-150, -20], [-150, 71], [-150, 161], [-130, 220],
];

export interface MarchesTrack extends BuiltTrack {
  layout: MarchesLayout;
}

export function createTrack(_opts: TrackCreateOptions = {}): MarchesTrack {
  const lay = buildMarchesLayout();
  const L = lay.length;
  const tAt = (p: Spot): number => lay.sAt(p) / L;
  const fly = lay.gaps[3];
  const flags = FLAG_SPOTS.map(lay.sAt);
  const row = (p: Spot, count: number): { t: number; count: number; halfWidth: number } => ({ t: tAt(p), count, halfWidth: lay.half(lay.sAt(p)) });

  const track = buildTrack({
    name: meta.name,
    controlPoints: lay.points,
    bank: false,
    roadHalfWidth: MARCHES_ROAD_HALF_WIDTH,
    wallHalfWidth: MARCHES_WALL_HALF_WIDTH,
    samples: MARCHES_SAMPLES,
    embankmentWidth: 1,
    groundY: 0,
    groundSize: 10,
    ramps: [
      ...JUMPS.map((j) => ({ t: tAt(j.foot), halfWidth: j.half, length: JUMP_LENGTH, height: j.height, launchUp: j.launchUp })),
      {
        t: tAt(FLIGHT.foot),
        halfWidth: MARCHES_HALF.top,
        length: FLIGHT.length,
        height: FLIGHT.height,
        launchUp: FLIGHT.launchUp,
        glide: { landingT: (fly.lip + LANDING_AFTER_LIP) / L, maxTime: GLIDE_MAX_TIME, halfWidth: GLIDE_HALF_WIDTH },
      },
    ],
    boostPads: [{ t: tAt([-150, -38]), lateral: 0, length: 8, halfWidth: 5 }],
    itemBoxRows: [row([0, 220], 6), row([-80, 0], 4), row([-103, -60], 5)],
    checkpoints: [0, ...GATE_SPOTS.map(tAt)],
    spawnBehind: 5,
    environment: {
      skyColor: 0x7db9ea,
      fogColor: 0xa9cdec,
      fogNear: 260,
      fogFar: 900,
      light: { sunColor: 0xfff1d6, sunIntensity: 2.4, hemiSky: 0xf2f8ff, hemiGround: 0xb9c6dd, hemiIntensity: 1.4 },
    },
    palette: { padGlow: 0xffc928, padBase: 0x14224d },
  }) as MarchesTrack;
  const spline = track.spline;

  // Route découpée aux trous à la place du ruban continu du constructeur.
  const road = buildRoad(spline, lay);
  for (const [name, geometry] of [['terrain', road.terrain], ['structures', road.structures]] as const) {
    const mesh = track.root.getObjectByName(name) as typeof track.root & { geometry: typeof geometry };
    mesh.geometry.dispose();
    mesh.geometry = geometry;
  }

  const base = track.sampleGround;
  track.sampleGround = (x: number, z: number): GroundHit | null => {
    const hit = base(x, z);
    return hit && Math.abs(spline.lastLateral) <= lay.ground(spline.lastS) ? hit : null;
  };
  track.halfWidthAt = (t: number): number => lay.half(t * L);

  const decor = buildMarchesDecor(track, lay, flags);
  track.addUpdater((dt) => decor.update(dt));
  track.fall = { flags: flags.map((s) => ({ t: s / L })), showFlags: (n) => decor.showFlags(n) };
  track.allowedItems = MARCHES_ALLOWED_ITEMS;
  track.signatures = false;
  track.layout = lay;
  return track;
}
