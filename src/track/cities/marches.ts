/**
 * Les Marches du pouvoir — circuit très dur (fiche : `docs/circuit-tres-dur.md`). Un tapis rouge
 * monte au palais : route de 11 à 5,2 m sans barrière qui serpente sur 26 m de montée, quatre trous de 16,7 à 19,7 m, une épingle,
 * une planche au-dessus du vide, trois balanciers, vol plané, toboggan.
 *
 * - Tracé, relief, largeurs, trous : `props/marches/layout.ts` ; route et marques : `road.ts` ; repères, vide et décor : `decor.ts`.
 * - Règle de chute : quatre drapeaux ; objets réduits, signatures coupées (fiche §4.5 et §5.1).
 * - Variante `tempete` (« Tempête au sommet ») : `storm.ts` (vent, flaques, jets) et `tempete.ts` (dessin) ; le reste ne change pas.
 * - `sampleGround` rend `null` au-dessus du vide ; `project` suit la route, trous compris.
 */
import type { ItemKind, TrackCreateOptions } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { buildTrack, type BuiltTrack } from '../TrackBuilder';
import { buildMarchesDecor } from '../props/marches/decor';
import { ARM_GAP, FLIGHT, JUMPS, JUMP_LENGTH, MARCHES_HALF, MARCHES_ROAD_HALF_WIDTH, MARCHES_SAMPLES, MARCHES_WALL_HALF_WIDTH, buildMarchesLayout, type MarchesLayout, type Spot } from '../props/marches/layout';
import { buildPendulums } from '../props/marches/pendulums';
import { installPlank } from '../props/marches/plank';
import { HORIZON } from '../props/marches/sky';
import { buildRoad } from '../props/marches/road';
import { addCrotte, type CrotteSpot } from '../props/common/crotte';
import { applyTempete } from '../props/marches/tempete';

/** Crotte géante signature : sur sa colonne, au-dessus du vide. */
const CROTTE: CrotteSpot = { x: 105, y: -14, z: 25, face: [46, 0], size: 14, base: 'colonne', baseHeight: 30 };

export const meta = cityMeta('marches');

/** Ni Référendum ni Grève : ralentir un rival juste avant un tremplin le ferait tomber à coup sûr. */
export const MARCHES_ALLOWED_ITEMS: readonly ItemKind[] = ['coalition', 'bouclier', 'langueDeBois'];
/** Début de la réception du vol (m après la lèvre), durée du parachute (s), demi-largeur du couloir (m). */
const LANDING_AFTER_LIP = 96;
const GLIDE_MAX_TIME = 2.6;
const GLIDE_HALF_WIDTH = 11.4;

/** Drapeaux : après le saut 1, l'épingle, après le saut 3, sommet (après le saut 4 et les balanciers). */
const FLAG_SPOTS: readonly Spot[] = [[44, 24], [-102, 20], [78, -13], [-110, -60]];
const GATE_SPOTS: readonly Spot[] = [
  [30, 220], [72, 167], [60, 62], [10, 24], [-60, 20], [-60, 0], [14, 0], [85, -32], [30, -63], [-48, -60], [-118, -60], [-150, -20], [-150, 71], [-150, 161], [-130, 220],
];

export interface MarchesTrack extends BuiltTrack {
  layout: MarchesLayout;
}

export function createTrack(opts: TrackCreateOptions = {}): MarchesTrack {
  const lay = buildMarchesLayout();
  const L = lay.length;
  const tAt = (p: Spot): number => lay.sAt(p) / L;
  const fly = lay.gaps[JUMPS.length];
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
    itemBoxRows: [row([0, 220], 6), row([-90, 20], 4), row([-122, -60], 4)],
    checkpoints: [0, ...GATE_SPOTS.map(tAt)],
    spawnBehind: 5,
    environment: {
      skyColor: 0x8cc3ef,
      fogColor: HORIZON,
      fogNear: 260,
      fogFar: 900,
      light: { sunColor: 0xfff1d6, sunIntensity: 2.4, hemiSky: 0xf2f8ff, hemiGround: 0xb9c6dd, hemiIntensity: 1.4 },
    },
    palette: { padGlow: 0xffc928, padBase: 0x14224d },
  }) as MarchesTrack;
  const spline = track.spline;
  spline.trustWithin(ARM_GAP / 2 - 0.1); // les bras de l'épingle se touchent presque

  // Route découpée aux trous à la place du ruban continu du constructeur.
  const road = buildRoad(spline, lay);
  for (const [name, geometry] of [['terrain', road.terrain], ['structures', road.structures]] as const) {
    const mesh = track.root.getObjectByName(name) as typeof track.root & { geometry: typeof geometry };
    mesh.geometry.dispose();
    mesh.geometry = geometry;
  }

  const base = track.sampleGround;
  installPlank(track, lay, (x, z) => {
    const hit = base(x, z);
    return hit && Math.abs(spline.lastLateral) <= lay.ground(spline.lastS) ? hit : null;
  });
  track.halfWidthAt = (t: number): number => lay.half(t * L);

  const swing = buildPendulums(track, lay);
  track.movingObstacles = swing.obstacles;
  track.stepObstacles = swing.step;

  const decor = buildMarchesDecor(track, lay, flags);
  track.addUpdater((dt) => decor.update(dt));
  track.fall = { flags: flags.map((s) => ({ t: s / L })), showFlags: (n) => decor.showFlags(n) };
  track.allowedItems = MARCHES_ALLOWED_ITEMS;
  track.signatures = false;
  track.layout = lay;
  if (opts.variant === 'tempete') applyTempete(track, lay);
  addCrotte(track.root, CROTTE);
  return track;
}
