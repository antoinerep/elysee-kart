/**
 * Paris en grève — l'Orchestre du Nouveau Monde : 26 musiciens debout sur une estrade de la Concorde, chef sur sa
 * caisse, face aux karts qui franchissent la ligne. Personnages génériques, en chemise blanche.
 *
 * Archets, mailloches et baguette battent la même mesure (shader de `manifFigures`). La musique n'est pas faite ici :
 * `track.orchestra` donne la position à spatialiser.
 */
import * as THREE from 'three';
import type { GeometryBatch } from '../../TrackBuilder';
import type { TrackOrchestra } from '../../../core/types';
import { PARIS, type ParisKit } from './kit';
import { randomLook, type FigureSpec, type Pose } from './manifFigures';
import { orchestraRect, type PanelSpec } from './manifTexts';

const WOOD = 0x9a4f1f;
const WOOD_DARK = 0x3a2216;
const BRASS = 0xe8b53a;
const STAGE_H = 1.15;

type Kind = 'violon' | 'violoncelle' | 'contrebasse' | 'flute' | 'clarinette' | 'basson' | 'trompette' | 'trombone' | 'cor' | 'tuba' | 'timbales';

/** Pupitres, du premier rang au dernier, de gauche à droite vus de la salle. */
const ROWS: ReadonlyArray<{ r: number; rise: number; span: number; seats: readonly Kind[] }> = [
  { r: 3.3, rise: 0, span: 78, seats: ['violon', 'violon', 'violon', 'violon', 'violon', 'violoncelle', 'violoncelle', 'violoncelle'] },
  { r: 5.1, rise: 0.4, span: 74, seats: ['violon', 'violon', 'violon', 'flute', 'flute', 'clarinette', 'basson', 'contrebasse', 'contrebasse'] },
  { r: 6.9, rise: 0.8, span: 62, seats: ['cor', 'cor', 'timbales', 'trompette', 'trompette', 'trombone', 'trombone', 'tuba'] },
];

const POSES: Record<Kind, Pose> = {
  violon: 'violin',
  violoncelle: 'cello',
  contrebasse: 'cello',
  flute: 'wind',
  clarinette: 'wind',
  basson: 'wind',
  trompette: 'wind',
  trombone: 'wind',
  cor: 'wind',
  tuba: 'wind',
  timbales: 'timpani',
};

export interface OrchestraBuild {
  info: TrackOrchestra;
  musicians: FigureSpec[];
  banner: PanelSpec;
}

/** Ajoute l'estrade et les instruments au lot `b` (repère `m`, d'échelle `k` : +z = vers le public). */
export function buildOrchestra(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4, k: number, rand: () => number): OrchestraBuild {
  const at = (x: number, y: number, z: number, yaw = 0): THREE.Matrix4 =>
    new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z));
  // estrade à trois niveaux, jupe rouge et liseré doré
  kit.put(b, m, kit.box, 0, STAGE_H / 2 - 0.4, 0.2, 15, STAGE_H + 0.8, 11, 0x8f1f2c);
  kit.put(b, m, kit.box, 0, STAGE_H - 0.1, 0.2, 15.2, 0.12, 11.2, BRASS);
  kit.put(b, m, kit.box, 0, STAGE_H, 0.2, 14.9, 0.1, 10.9, 0xb98a56);
  kit.put(b, m, kit.box, 0, STAGE_H + 0.2, -2.3, 13.4, 0.4, 5.6, 0xa87a48);
  kit.put(b, m, kit.box, 0, STAGE_H + 0.4, -3.6, 13, 0.8, 3, 0x966a3c);
  for (let k = 0; k < 7; k++) kit.put(b, m, kit.dome, -6.6 + k * 2.2, STAGE_H - 0.18, 5.72, 1.05, 0.55, 0.06, k % 2 ? 0xf6ecd4 : 0x2f5fc4, 0, Math.PI);

  const musicians: FigureSpec[] = [];
  const v = new THREE.Vector3();
  const heading = Math.atan2(m.elements[8], m.elements[10]);
  const seat = (x: number, y: number, z: number, yaw: number, pose: Pose, phase: number, hair?: number): THREE.Matrix4 => {
    v.set(x, y, z).applyMatrix4(m);
    const look = { ...randomLook(rand), cloth: 0xf8f5ec, pants: 0x1c1c26, scale: 1.02 * k };
    if (hair !== undefined) Object.assign(look, { hair, cloth: 0x1c1c26 });
    else if (look.hair === 0xd7263d || look.hair === 0x2f6db3) look.hair = 0x4a2c1a;
    musicians.push({ pose, look, x: v.x, y: v.y, z: v.z, yaw: heading + yaw, phase });
    return at(x, y, z, yaw);
  };
  const CZ = 3.7;
  // chef : dos au public, sur une caisse
  kit.put(b, m, kit.box, 0, STAGE_H + 0.35, CZ + 0.3, 1.3, 0.7, 1.1, 0xd9a355);
  for (const y of [0.12, 0.58]) kit.put(b, m, kit.box, 0, STAGE_H + y, CZ + 0.3, 1.36, 0.08, 1.16, 0x8a5a2c);
  seat(0, STAGE_H + 0.7, CZ + 0.3, Math.PI, 'conductor', 0, 0xe8e8ec);

  let i = 0;
  for (const row of ROWS) {
    const n = row.seats.length;
    row.seats.forEach((kind, j) => {
      const a = (((j / (n - 1)) * 2 - 1) * row.span * Math.PI) / 180;
      const x = Math.sin(a) * row.r;
      const z = CZ - Math.cos(a) * row.r;
      const y = STAGE_H + 0.05 + row.rise;
      const f = seat(x, y, z, Math.atan2(-x, CZ - z), POSES[kind], ((i * 0.37) % 1) * 0.15);
      addInstrument(kit, b, f, kind);
      if (i % 2 === 0 && kind !== 'timbales') {
        // pupitre
        kit.put(b, f, kit.box, 0.45, 0.5, 0.95, 0.04, 1, 0.04, PARIS.iron);
        kit.put(b, f, kit.box, 0.45, 1.02, 0.95, 0.5, 0.34, 0.03, 0xfffdf4, 0, 0.5);
      }
      i++;
    });
  }
  // mâts et banderole au-dessus du dernier rang
  for (const s of [-1, 1]) {
    kit.put(b, m, kit.cyl, s * 6.9, STAGE_H + 2.1, -5, 0.09, 6.2, 0.09, BRASS);
    kit.put(b, m, kit.dome, s * 6.9, STAGE_H + 5.2, -5, 0.2, 0.25, 0.2, BRASS);
  }
  v.set(0, 0, -4.95).applyMatrix4(m);
  const banner: PanelSpec = { x: v.x, y: v.y, z: v.z, yaw: heading, w: 13.6 * k, h: 1.36 * k, cy: (STAGE_H + 4.35) * k, front: orchestraRect(), phase: 0, sway: 0 };
  const position = new THREE.Vector3(0, STAGE_H + 1.4, 0).applyMatrix4(m);
  const facing = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
  return { info: { name: 'Orchestre du Nouveau Monde', position, facing, radius: 8 * k }, musicians, banner };
}

/** Instrument dans le repère du musicien (+z = devant lui, −x = sa main droite). */
function addInstrument(kit: ParisKit, b: GeometryBatch, f: THREE.Matrix4, kind: Kind): void {
  const H = Math.PI / 2;
  if (kind === 'violon') {
    const g = new THREE.Matrix4().multiplyMatrices(f, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.12, 0.12, 0.25)).setPosition(0.17, 1.47, 0.24));
    kit.put(b, g, kit.cyl, 0, 0, 0, 0.13, 0.07, 0.14, WOOD);
    kit.put(b, g, kit.cyl, 0, 0, 0.2, 0.11, 0.07, 0.12, WOOD);
    kit.put(b, g, kit.box, 0, 0.03, 0.46, 0.035, 0.04, 0.34, WOOD_DARK);
    return;
  }
  if (kind === 'violoncelle' || kind === 'contrebasse') {
    const k = kind === 'violoncelle' ? 1 : 1.4;
    const g = new THREE.Matrix4().multiplyMatrices(f, new THREE.Matrix4().makeRotationX(-0.14).setPosition(0.08, 0.06, 0.5));
    kit.put(b, g, kit.cyl, 0, 0.42 * k, 0, 0.28 * k, 0.16 * k, 0.3 * k, WOOD, 0, H);
    kit.put(b, g, kit.cyl, 0, 0.8 * k, 0, 0.22 * k, 0.16 * k, 0.24 * k, WOOD, 0, H);
    kit.put(b, g, kit.box, 0, 1.2 * k, 0.03, 0.05, 0.75 * k, 0.06, WOOD_DARK);
    kit.put(b, g, kit.box, 0, 0.62 * k, 0.09 * k + 0.02, 0.05, 0.5 * k, 0.03, WOOD_DARK);
    return;
  }
  if (kind === 'timbales') {
    for (const x of [-0.5, 0.5]) {
      kit.put(b, f, kit.dome, x, 0.82, 0.72, 0.46, 0.6, 0.46, 0xc9713a, 0, Math.PI);
      kit.put(b, f, kit.cyl, x, 0.85, 0.72, 0.48, 0.08, 0.48, 0xf6ecd4);
      kit.put(b, f, kit.cyl, x, 0.2, 0.72, 0.1, 0.5, 0.1, PARIS.iron);
    }
    return;
  }
  if (kind === 'flute') {
    kit.put(b, f, kit.cyl, -0.24, 1.5, 0.28, 0.022, 0.7, 0.022, 0xd6dde6, 0, 0, H);
    return;
  }
  // vents tenus devant la bouche
  const g = new THREE.Matrix4().multiplyMatrices(f, new THREE.Matrix4().makeRotationX(kind === 'trompette' || kind === 'trombone' ? 0.05 : 0.95).setPosition(0, 1.5, 0.2));
  const bell = (z: number, r: number, len: number, col: number): void => kit.put(b, g, kit.cone8, 0, 0, z, r, len, r, col, 0, -H);
  switch (kind) {
    case 'clarinette':
      kit.put(b, g, kit.cyl, 0, 0, 0.35, 0.028, 0.65, 0.028, 0x1b1b1f, 0, H);
      bell(0.68, 0.075, 0.14, 0x1b1b1f);
      break;
    case 'basson':
      kit.put(b, f, kit.cyl, -0.16, 1.15, 0.36, 0.05, 1.5, 0.05, 0x7a2f1c, 0, 0.1, 0.2);
      break;
    case 'trompette':
      kit.put(b, g, kit.cyl, 0, 0, 0.3, 0.035, 0.6, 0.035, BRASS, 0, H);
      kit.put(b, g, kit.box, 0, -0.03, 0.3, 0.05, 0.17, 0.24, BRASS);
      bell(0.62, 0.15, 0.24, BRASS);
      break;
    case 'trombone':
      for (const x of [0, 0.12]) kit.put(b, g, kit.cyl, x, 0, 0.5, 0.025, 1, 0.025, BRASS, 0, H);
      kit.put(b, g, kit.box, 0.06, 0, 1, 0.16, 0.04, 0.04, BRASS);
      kit.put(b, g, kit.cone8, 0.12, 0.05, 0.62, 0.18, 0.32, 0.18, BRASS, 0, -H);
      break;
    case 'cor':
      kit.put(b, f, kit.cyl12, 0, 1.2, 0.42, 0.24, 0.08, 0.24, BRASS, 0, H);
      kit.put(b, f, kit.cyl12, 0, 1.2, 0.43, 0.14, 0.09, 0.14, 0x8a6418, 0, H);
      kit.put(b, f, kit.cone8, -0.3, 1.08, 0.36, 0.2, 0.3, 0.2, BRASS, 0, 0, -1.2);
      break;
    default:
      // tuba : pavillon vers le ciel
      kit.put(b, f, kit.cyl, 0.05, 1.05, 0.42, 0.22, 0.7, 0.2, BRASS);
      kit.put(b, f, kit.cone8, 0.05, 1.72, 0.42, 0.42, 0.75, 0.42, BRASS, 0, Math.PI);
      kit.put(b, f, kit.cyl, 0.05, 2.06, 0.42, 0.36, 0.06, 0.36, 0x8a6418);
  }
}
