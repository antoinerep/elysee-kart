import * as THREE from 'three';
import type { TrackCreateOptions } from '../../core/types';
import { runSteps, type Steps } from '../../core/steps';
import { cityMeta } from '../cityMeta';
import { TrackSpline, buildTrack, type BuiltTrack } from '../TrackBuilder';
import { lightenMeshes } from '../props/common/compact';
import { bowlSteps, createSite } from '../props/stade/bowl';
import { fanSteps, type Crowds } from '../props/stade/fans';
import { createBass, type Bass } from '../props/stade/bass';
import { concertGround, createConcert, createLights } from '../props/stade/concert';
import { createMats, onlyFrom, type Part } from '../props/stade/kit';
import { CHECKPOINTS, ITEM_ROWS, PADS, PIT_Y, RAMPS, ROAD_HALF_WIDTH, SECRET, STADE_POINTS, WALL_HALF_WIDTH, type XZ } from '../props/stade/layout';
import { buildSky, outsideSteps, type Gate } from '../props/stade/outside';
import { pitchSteps } from '../props/stade/pitch';
import { installShow, type Show } from '../props/stade/show';
import { buildBoards, Signs } from '../props/stade/signs';
import { skinSteps } from '../props/stade/skin';
import { hintSteps, installShortcutCorridor, installShortcutHints, type ShortcutCorridor } from '../shortcutHints';
import { addCrotte, type CrotteSpot } from '../props/common/crotte';
import type { ShortcutPadSpec } from '../shortcutPads';

/** Crotte géante signature : sur le parvis des supporters. */
const CROTTE: CrotteSpot = { x: 5, y: -0.1, z: 343, face: [-60, 362], size: 14, light: true };

export const meta = cityMeta('stade');
const SAMPLES = 1500;
/** Sol visuel du constructeur, sous la boîte à spectacles : retiré à l'habillage (props/stade). */
const GROUND_Y = PIT_Y - 1;
export const STADE_SHORTCUT = { halfWidth: SECRET.half, grip: 1, speedMult: 1 } as const;
export const STADE_SHORTCUT_PADS: ShortcutPadSpec[] = [{ u0: 14 }];

export interface StadeTrack extends BuiltTrack {
  corridor: ShortcutCorridor;
  show: Show;
  crowds: Crowds;
}

export function* trackSteps(opts: TrackCreateOptions = {}): Steps<StadeTrack> {
  const concert = opts.variant === 'concert';
  const v = new THREE.Vector3();
  const pre = new TrackSpline(STADE_POINTS, ROAD_HALF_WIDTH, WALL_HALF_WIDTH, SAMPLES, 1, GROUND_Y);
  const tAt = (p: XZ): number => pre.project(v.set(p[0], 0, p[1])).t;
  yield;
  const track = buildTrack({
    name: concert ? 'Le Grand Stade — Soir de concert' : 'Le Grand Stade',
    controlPoints: STADE_POINTS,
    roadHalfWidth: ROAD_HALF_WIDTH,
    wallHalfWidth: WALL_HALF_WIDTH,
    samples: SAMPLES,
    embankmentWidth: 1,
    groundY: GROUND_Y,
    groundSize: 200,
    bank: { factor: 1.3 },
    ramps: RAMPS.map((r) => ({ t: tAt(r.at), halfWidth: ROAD_HALF_WIDTH, length: r.length, height: r.height, launchUp: r.launchUp })),
    boostPads: PADS.map((p) => ({ t: tAt(p.at), lateral: p.lateral, length: 8, halfWidth: 2 })),
    itemBoxRows: ITEM_ROWS.map((r) => ({ t: tAt(r.at), count: r.count })),
    checkpoints: [0, ...CHECKPOINTS.map(tAt)],
    environment: { skyColor: 0x141c4a, fogColor: 0x222c62, fogNear: 220, fogFar: 760 },
  }) as StadeTrack;
  yield;
  const flat = (p: XZ): THREE.Vector3 => new THREE.Vector3(p[0], 0, p[1]);
  const curve = new THREE.CubicBezierCurve3(flat(SECRET.from), flat(SECRET.c1), flat(SECRET.c2), flat(SECRET.to));
  const path = curve.getPoints(12);
  const entryT = tAt(SECRET.from);
  const exitT = tAt(SECRET.to);
  const corridor = installShortcutCorridor(track, { path, entryT, exitT, surface: 'road', ...STADE_SHORTCUT, pads: STADE_SHORTCUT_PADS });
  installShortcutHints(track, [yield* hintSteps(track, { entryT, exitT, side: 'left', entryLateral: Math.abs(track.spline.lateralOf(path[0].x, path[0].z)), pathPoints: path, theme: 'stade', corridor, dirtPath: false })]);
  track.corridor = corridor;
  if (concert) {
    track.variant = 'concert';
    track.bass = createBass(track);
    // le thème du circuit, un peu plus fort près de la scène
    track.orchestra = { name: 'Les Amendements', position: new THREE.Vector3(19, 6, -14), facing: new THREE.Vector3(0, 0, 1), radius: 22, playsTheme: true };
  }
  yield;
  yield* skinSteps(track);
  const m = curve.getPoint(0.5);
  const d = curve.getTangent(0.5);
  yield* dressSteps(track, { x: m.x, z: m.z, ry: Math.atan2(d.x, d.z) });
  yield* lightenMeshes(track.root, { structures: 40, terrain: 60 }, ['terrain', 'structures']);
  addCrotte(track.root, CROTTE);
  return track;
}

/** Morceaux que la façade cache depuis le parvis, et l'inverse. */
const INSIDE: ReadonlySet<string> = new Set(['tribune-basse', 'tribune-haute', 'coursive', 'montee', 'pelouse', 'boite']);
const OUTSIDE: ReadonlySet<string> = new Set(['parvis', 'village', 'facade']);

/** Cuvette, terrain, parvis, public et spectacle. Chaque étape tient dans une image. */
function* dressSteps(track: StadeTrack, gate: Gate): Steps<void> {
  const site = createSite(track.spline);
  const waves = track.bass as Bass | undefined;
  const signs = new Signs(waves !== undefined);
  const mats = createMats();
  if (waves) mats.toon.color.setRGB(0.68, 0.64, 0.88); // la salle baisse un peu la lumière ; la route garde la sienne
  const lights = createLights();
  let cones: THREE.Matrix4[][] = [];
  const show = function* (parts: readonly Part[]): Steps<void> {
    for (const p of parts) {
      const meshes = p.build(mats);
      const side = OUTSIDE.has(p.name) ? 'dehors' : INSIDE.has(p.name) ? 'dedans' : null;
      if (side) for (const m of meshes) onlyFrom(m, side);
      track.decor.add(...meshes);
      yield;
    }
  };
  yield* show(yield* bowlSteps(site, signs));
  yield* show(yield* pitchSteps(site, signs, waves && ((p) => (cones = concertGround(p, signs, site)))));
  yield* show(yield* outsideSteps(site, signs, gate, waves !== undefined));
  track.decor.add(buildSky(mats), signs.build());
  yield;
  const crowds = yield* fanSteps(site, waves && lights);
  const board = buildBoards([[0, 37, -113, 0, 84], [0, 37, 111, Math.PI, 84]], waves !== undefined);
  yield;
  track.crowds = crowds;
  const concert = waves && createConcert(mats, lights, waves, cones);
  yield;
  track.show = installShow(track, mats, crowds, board, waves && concert && { bass: waves, concert });
  yield;
}

export function createTrack(opts: TrackCreateOptions = {}): StadeTrack {
  return runSteps(trackSteps(opts));
}
