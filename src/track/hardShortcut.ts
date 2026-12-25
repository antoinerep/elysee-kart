/**
 * Raccourci fou (DESIGN §7.0.2) : un couloir hors piste, une ligne étroite, et autour un piège ou un trou. Ce module pose
 * la physique (couloir commun `installShortcutCorridor`, tremplin, vide) et l'état ouvert / fermé ; l'échec et le retour
 * sont décidés par `src/core/hardShortcuts.ts`. Fermé, le circuit redevient exactement celui sans raccourci.
 */
import * as THREE from 'three';
import type { CorridorSpot, HardShortcut, TrackData } from '../core/types';
import * as T from '../physics/tuning';
import { installShortcutCorridor, type ShortcutCorridor } from './shortcutHints';

export interface HardShortcutSpec {
  name: string;
  kind: 'hole' | 'trap';
  /** Points de passage (x, z) de la ligne, reliés par une courbe douce ; bouts un peu à l'intérieur de la chaussée. */
  points: ReadonlyArray<readonly [number, number]>;
  halfWidth: number;
  /** Abscisses (m) du piège, ou bords du vide. */
  fail: readonly [number, number];
  /** Dépose : m avant l'entrée. Défaut HARD_RETURN_BACK. */
  back?: number;
}

export interface HardInstall {
  hard: HardShortcut;
  corridor: ShortcutCorridor;
  setOpen(open: boolean): void;
  onOpen(fn: (open: boolean) => void): void;
}

/** Pas (m) de l'axe. */
const STEP = 3;

export function hardPath(points: HardShortcutSpec['points']): THREE.Vector3[] {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  return curve.getSpacedPoints(Math.max(2, Math.round(curve.getLength() / STEP)));
}

export function installHardShortcut(track: TrackData, spec: HardShortcutSpec): HardInstall {
  const path = hardPath(spec.points);
  const at = new THREE.Vector3();
  const y0 = track.sampleGround(path[0].x, path[0].z)?.height ?? 0;
  const y1 = track.sampleGround(path[path.length - 1].x, path[path.length - 1].z)?.height ?? 0;
  path.forEach((p, i) => (p.y = y0 + ((y1 - y0) * i) / (path.length - 1)));
  const entryT = track.project(at.copy(path[0])).t;
  const exitT = track.project(at.copy(path[path.length - 1])).t;
  if (exitT <= entryT) throw new Error(`${spec.name} : le couloir passe la ligne d'arrivée`);
  let open = true;
  const listeners: Array<(open: boolean) => void> = [];
  const [u0, u1] = spec.fail;
  const hole = spec.kind === 'hole';
  const corridor = installShortcutCorridor(track, {
    path,
    halfWidth: spec.halfWidth,
    entryT,
    exitT,
    surface: 'road',
    grip: 1,
    speedMult: 1,
    enabled: () => open,
    floor: (u, v, hit) => {
      hit.launchUp = undefined;
      if (!hole) return;
      if (u >= u0 && u <= u1) hit.height -= T.HARD_HOLE_DEPTH;
      else if (u < u0 && u > u0 - T.HARD_RAMP_LENGTH && Math.abs(v) <= T.HARD_LINE_HALF) {
        hit.height += T.HARD_RAMP_HEIGHT * (1 - (u0 - u) / T.HARD_RAMP_LENGTH);
        hit.surface = 'ramp';
        hit.launchUp = T.HARD_RAMP_UP;
      }
    },
  });
  const project = corridor.baseProject;
  const setOpen = (on: boolean): void => {
    open = on;
    for (const fn of listeners) fn(on);
  };
  const hard: HardShortcut = {
    name: spec.name,
    kind: spec.kind,
    entryT,
    exitT,
    returnT: entryT - (spec.back ?? T.HARD_RETURN_BACK) / track.length,
    path: corridor.path,
    length: corridor.length,
    halfWidth: spec.halfWidth,
    failFrom: u0,
    failTo: u1,
    get open() {
      return open;
    },
    setOpen,
    locate: (x: number, z: number, out: CorridorSpot): boolean => {
      if (!open || !corridor.captures(x, z, project(at.set(x, 0, z)).lateral)) return false;
      out.u = corridor.u;
      out.v = corridor.v;
      return true;
    },
  };
  track.hardShortcuts = [...(track.hardShortcuts ?? []), hard];
  return { hard, corridor, setOpen, onOpen: (fn) => listeners.push(fn) };
}

/** Bande de terrain (polygone x, z) d'un raccourci, marge comprise : à réserver avant de semer le décor. */
export function hardFootprint(points: HardShortcutSpec['points'], half: number): Array<Array<readonly [number, number]>> {
  const path = hardPath(points);
  const out: Array<Array<readonly [number, number]>> = [];
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i];
    const b = path[i + 1];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    const ux = (b.x - a.x) / l;
    const uz = (b.z - a.z) / l;
    const P = (p: THREE.Vector3, k: number, v: number): readonly [number, number] => [p.x + ux * k - uz * v, p.z + uz * k + ux * v];
    out.push([P(a, -1, -half), P(b, 1, -half), P(b, 1, half), P(a, -1, half)]);
  }
  return out;
}
