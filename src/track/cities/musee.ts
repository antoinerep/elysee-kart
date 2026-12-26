import * as THREE from 'three';
import type { TrackCreateOptions } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { TrackSpline, buildTrack, type BuiltTrack } from '../TrackBuilder';
import { hintSteps, installShortcutCorridor, installShortcutHints, type ShortcutCorridor } from '../shortcutHints';
import type { ShortcutPadSpec } from '../shortcutPads';
import { CHECKPOINTS, FLOOR_Y, HALL_Y, ITEM_ROWS, MUSEE_POINTS, PADS, RAMPS, ROAD_HALF_WIDTH, SECRET, WALL_HALF_WIDTH, type XZ } from '../props/musee/layout';
import { runSteps, type Steps } from '../../core/steps';
import { compactMesh, lightenMeshes } from '../props/common/compact';
import { Gala, buildDaySky, padTrays } from '../props/musee/gala';
import { createMats, withLight, type Room } from '../props/musee/kit';
import { installNight } from '../props/musee/night';
import { buildPassage, buildPlaza, buildSky } from '../props/musee/outside';
import { Hanging } from '../props/musee/paintings';
import { buildGallery, buildGold, buildHall, buildSalon, buildStairs, type Site } from '../props/musee/rooms';
import { buildBlue, buildCourt, buildDitch, buildMoat, secretInto } from '../props/musee/rooms2';
import { skinSteps } from '../props/musee/skin';
import { addCrotte, type CrotteSpot } from '../props/common/crotte';
import { Thief } from '../props/musee/thief';

/** Crotte géante signature : chef-d’œuvre sur socle doré, salle rouge. */
const CROTTE: CrotteSpot = { x: 191, y: 1.8, z: 172, face: [188, 90], size: 8.5, base: 'socle', baseHeight: 5, glow: 0x808080 };

export const meta = cityMeta('musee');
const SAMPLES = 1800;
/** Sol visuel du constructeur, sous le hall : remplacé salle par salle (props/musee). */
const GROUND_Y = HALL_Y - 0.4;
export const MUSEE_SHORTCUT = { halfWidth: SECRET.half, grip: 1, speedMult: 1 } as const;
export const MUSEE_SHORTCUT_PADS: ShortcutPadSpec[] = [{ u0: 14 }, { u0: 48 }];

export interface MuseeTrack extends BuiltTrack {
  corridor: ShortcutCorridor;
  /** « Vernissage » : invités et tableaux (absent la nuit). */
  gala?: Gala;
}

/** Lumière du jour du vernissage : ciel clair, soleil doux, aucune zone sombre sous les verrières. */
const GALA_ENV = {
  skyColor: 0x86cdf5,
  fogColor: 0xdff1fb,
  fogNear: 220,
  fogFar: 900,
  light: { sunColor: 0xfff3da, sunIntensity: 2.3, hemiSky: 0xffffff, hemiGround: 0xe0d2bd, hemiIntensity: 1.7 },
};

export function* trackSteps(opts: TrackCreateOptions = {}): Steps<MuseeTrack> {
  const gala = opts.variant === 'vernissage';
  const v = new THREE.Vector3();
  const pre = new TrackSpline(MUSEE_POINTS, ROAD_HALF_WIDTH, WALL_HALF_WIDTH, SAMPLES, 1, GROUND_Y);
  const tAt = (p: XZ): number => pre.project(v.set(p[0], 0, p[1])).t;
  yield;
  const track = buildTrack({
    name: gala ? 'Le Lou-vroum — Vernissage' : 'Nuit au Lou-vroum',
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
    environment: gala ? GALA_ENV : { skyColor: 0x101a3c, fogColor: 0x18224a, fogNear: 160, fogFar: 620 },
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
  if (gala) track.variant = 'vernissage';
  yield* skinSteps(track, gala);
  yield* dressSteps(track, path, corridor, gala);
  yield* lightenMeshes(track.root, { structures: 40, terrain: 60 }, ['terrain', 'structures']);
  addCrotte(track.root, gala ? { ...CROTTE, glow: undefined } : CROTTE);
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
function* dressSteps(track: MuseeTrack, path: readonly THREE.Vector3[], corridor: ShortcutCorridor, day: boolean): Steps<void> {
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
  const gala = day ? new Gala(site, mats) : null;
  /** Loin du couloir dérobé : personne ne s'y tient. */
  const free = (x: number, z: number): boolean => path.every((p) => Math.hypot(p.x - x, p.z - z) > SECRET.half + 6);
  const show = (room: Room): void => {
    const meshes = room.build(mats);
    const guests = gala?.crowdOf(room.id);
    if (guests) meshes.push(guests);
    if (gala) for (const m of meshes) compactMesh(m);
    track.decor.add(...meshes);
  };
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
    const room = withLight(day, () => {
      const built = build();
      gala?.into(built, free);
      return built;
    });
    yield;
    withLight(day, () => show(room));
    yield;
  }
  installNight(track, mats, day);
  if (gala) {
    track.decor.add(buildDaySky(mats), padTrays(track));
    gala.install(track);
    track.gala = gala;
    yield;
    return;
  }
  track.decor.add(buildSky(mats));
  const thief = new Thief(mats);
  track.decor.add(...thief.meshes);
  track.addUpdater((_dt, time) => thief.update(time));
  yield;
}

export function createTrack(opts: TrackCreateOptions = {}): MuseeTrack {
  return runSteps(trackSteps(opts));
}
