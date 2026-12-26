import * as THREE from 'three';
import type { TrackCreateOptions } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { TrackSpline, buildTrack, type BuiltTrack } from '../TrackBuilder';
import { hintSteps, installShortcutCorridor, installShortcutHints, type ShortcutCorridor } from '../shortcutHints';
import type { ShortcutPadSpec } from '../shortcutPads';
import { CHECKPOINTS, FLOOR_Y, HALL_Y, ITEM_ROWS, MUSEE_POINTS, PADS, RAMPS, ROAD_HALF_WIDTH, SECRET, WALL_HALF_WIDTH, type XZ } from '../props/musee/layout';
import { runSteps, type Steps } from '../../core/steps';
import { lightenMeshes } from '../props/common/compact';
import { createMats, type Room } from '../props/musee/kit';
import { installNight } from '../props/musee/night';
import { buildPassage, buildPlaza, buildSky } from '../props/musee/outside';
import { Hanging } from '../props/musee/paintings';
import { buildGallery, buildGold, buildHall, buildSalon, buildStairs, type Site } from '../props/musee/rooms';
import { buildBlue, buildCourt, buildDitch, buildMoat, secretInto } from '../props/musee/rooms2';
import { skinSteps } from '../props/musee/skin';
import { addCrotte, type CrotteSpot } from '../props/common/crotte';
import { Thief } from '../props/musee/thief';

/** Crotte géante signature : chef-d’œuvre sur socle doré, salle rouge. */
const CROTTE: CrotteSpot = { x: 191, y: 1.8, z: 172, face: [188, 90], size: 8.5, base: 'socle', baseHeight: 3.4, glow: 0x808080 };

export const meta = cityMeta('musee');
const SAMPLES = 1800;
/** Sol visuel du constructeur, sous le hall : remplacé salle par salle (props/musee). */
const GROUND_Y = HALL_Y - 0.4;
export const MUSEE_SHORTCUT = { halfWidth: SECRET.half, grip: 1, speedMult: 1 } as const;
export const MUSEE_SHORTCUT_PADS: ShortcutPadSpec[] = [{ u0: 14 }, { u0: 48 }];

export interface MuseeTrack extends BuiltTrack {
  corridor: ShortcutCorridor;
}

export function* trackSteps(_opts: TrackCreateOptions = {}): Steps<MuseeTrack> {
  const v = new THREE.Vector3();
  const pre = new TrackSpline(MUSEE_POINTS, ROAD_HALF_WIDTH, WALL_HALF_WIDTH, SAMPLES, 1, GROUND_Y);
  const tAt = (p: XZ): number => pre.project(v.set(p[0], 0, p[1])).t;
  yield;
  const track = buildTrack({
    name: 'Nuit au Lou-vroum',
    controlPoints: MUSEE_POINTS,
    roadHalfWidth: ROAD_HALF_WIDTH,
    wallHalfWidth: WALL_HALF_WIDTH,
    samples: SAMPLES,
    embankmentWidth: 1,
    groundY: GROUND_Y,
    groundSize: 200,
    bank: { factor: 1.8 },
    ramps: RAMPS.map((r) => ({ t: tAt(r.at), halfWidth: ROAD_HALF_WIDTH, length: r.length, height: r.height, launchUp: r.launchUp })),
    boostPads: PADS.map((p) => ({ t: tAt(p.at), lateral: p.lateral, length: 8, halfWidth: 2 })),
    itemBoxRows: ITEM_ROWS.map((r) => ({ t: tAt(r.at), count: r.count })),
    checkpoints: [0, ...CHECKPOINTS.map(tAt)],
    environment: { skyColor: 0x101a3c, fogColor: 0x18224a, fogNear: 160, fogFar: 620 },
  }) as MuseeTrack;
  yield;
  const flat = (p: XZ): THREE.Vector3 => new THREE.Vector3(p[0], FLOOR_Y, p[1]);
  const path = new THREE.CubicBezierCurve3(flat(SECRET.from), flat(SECRET.c1), flat(SECRET.c2), flat(SECRET.to)).getPoints(12);
  const entryT = tAt(SECRET.from);
  const exitT = tAt(SECRET.to);
  const corridor = installShortcutCorridor(track, { path, entryT, exitT, surface: 'road', ...MUSEE_SHORTCUT, pads: MUSEE_SHORTCUT_PADS });
  installShortcutHints(track, [yield* hintSteps(track, { entryT, exitT, side: 'right', entryLateral: Math.abs(track.spline.lateralOf(path[0].x, path[0].z)), pathPoints: path, theme: 'musee', corridor, dirtPath: false })]);
  track.corridor = corridor;
  yield;
  yield* skinSteps(track);
  yield* dressSteps(track, path, corridor);
  yield* lightenMeshes(track.root, { structures: 40, terrain: 60 }, ['terrain', 'structures']);
  addCrotte(track.root, CROTTE);
  return track;
}

/** Ouverture d'un mur percé par le raccourci : bornes, le long du mur, des deux bords du couloir. */
function breach(path: readonly THREE.Vector3[], axis: 'x' | 'z', at: number): { a: number; b: number; top: number } {
  const other = axis === 'x' ? 'z' : 'x';
  let a = Infinity;
  let b = -Infinity;
  for (let i = 0; i + 1 < path.length; i++) {
    const d = path[i + 1].clone().sub(path[i]).setY(0).normalize();
    for (const side of [-1, 1]) {
      const w = side * (SECRET.half + 0.7);
      const p = path[i].clone().add(new THREE.Vector3(d.z * w, 0, -d.x * w));
      const q = path[i + 1].clone().add(new THREE.Vector3(d.z * w, 0, -d.x * w));
      if ((p[other] - at) * (q[other] - at) > 0) continue;
      const u = p[axis] + ((q[axis] - p[axis]) * (at - p[other])) / (q[other] - p[other]);
      a = Math.min(a, u);
      b = Math.max(b, u);
    }
  }
  return { a, b, top: FLOOR_Y + 6 };
}

/** Salles, tableaux, cambrioleur et ronde de nuit. Chaque étape tient dans une image. */
function* dressSteps(track: MuseeTrack, path: readonly THREE.Vector3[], corridor: ShortcutCorridor): Steps<void> {
  const { spline } = track;
  const probe = new THREE.Vector3();
  const project = corridor.baseProject;
  const site: Site = {
    spline,
    clear: (x, z) => Math.abs(spline.lateralOf(x, z)) < 6.8,
    at: (x, z) => Math.round(project(probe.set(x, 0, z)).t * spline.n) % spline.n,
    secretGallery: breach(path, 'x', 150),
    secretBlue: breach(path, 'z', -148),
  };
  const mats = createMats();
  const show = (room: Room): void => void track.decor.add(...room.build(mats));
  const builders: ReadonlyArray<() => Room> = [
    () => buildPlaza(site.clear),
    () => buildHall(site),
    () => buildStairs(site),
    () => buildGold(site),
    () => {
      const art = new Hanging();
      const room = buildSalon(site, art);
      track.decor.add(art.build('salon'));
      return room;
    },
    () => {
      const art = new Hanging();
      const room = buildGallery(site, art);
      track.decor.add(art.build('galerie'));
      return room;
    },
    () => {
      const art = new Hanging();
      const room = buildBlue(site, art);
      secretInto(room, path, site);
      track.decor.add(art.build('bleue'));
      return room;
    },
    () => buildDitch(site),
    () => buildMoat(site),
    () => buildCourt(site),
    () => buildPassage(site.clear),
  ];
  for (const build of builders) {
    const room = build();
    yield;
    show(room);
    yield;
  }
  track.decor.add(buildSky(mats));
  const thief = new Thief(mats);
  track.decor.add(...thief.meshes);
  track.addUpdater((_dt, time) => thief.update(time));
  installNight(track, mats);
  yield;
}

export function createTrack(opts: TrackCreateOptions = {}): MuseeTrack {
  return runSteps(trackSteps(opts));
}
