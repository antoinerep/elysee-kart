/**
 * Caventou, variante « Sortie d'école » (DESIGN §7.0.0 octies), 16 h 30 : l'école de brique à l'angle de Berthelot, sa
 * cour, les parents et les vélos cargos ; le square plein d'enfants ; craie, fanions et avion en papier dans les rues.
 *
 * Purement visuel : tracé, sol, boîtes et raccourci sont ceux de Caventou. RÈGLE DE SÉCURITÉ : personne sur la chaussée,
 * dans la rue Le Fort ni à moins de `KEEP_OUT` m du mur de piste, et toujours une barrière (`fences`) entre eux et les
 * karts. `person()` refuse toute autre place ; tests/unit/track-caventou-ecole.test.ts le vérifie, animations comprises.
 */
import * as THREE from 'three';
import type { TrackEnvironment } from '../../../core/types';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import { createToonMaterial, mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { compactMesh } from '../common/compact';
import { cullByRange } from '../common/sectors';
import { releaseAt } from '../venise/carnavalFx';
import { adult, BODY_RADIUS, child, Ducklings, EcoleFigures, HOPSCOTCH, LADDER, Movers, seated, type DuckWalk, type EcoleClock, type Person, type Pose } from './ecoleChars';
import { CHALK, Drawings, SHEETS, type DrawingId } from './ecoleDessins';
import { GiantPlane, Kites, paperConfetti, PaperPlanes, type KiteSpot } from './ecoleFx';
import { Face, Mass, PAL, UP } from './kit';
import { LANE, WALL_HALF_WIDTH, type P2 } from './layout';
import { plain } from './props';
import { SCHOOL, TOWER } from './square';
import { STREET, type Axis, type Town } from './town';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const W = WALL_HALF_WIDTH;
/** Marge (m) entre le mur de piste (ou celui du raccourci) et le corps d'un personnage. */
export const KEEP_OUT = 1;
/** Hauteur minimale (m) des fanions au-dessus de la chaussée. */
export const OVER_ROAD = 6.8;

/** Fin d'après-midi : le ciel de Caventou, un peu plus doré. */
export const ECOLE_ENVIRONMENT: TrackEnvironment = {
  skyColor: 0xbfdcee, fogColor: 0xe6e2d6, fogNear: 150, fogFar: 520,
  light: { sunColor: 0xffe7bf, sunIntensity: 2.6, hemiSky: 0xeef3f6, hemiGround: 0x9a8f80, hemiIntensity: 1.5 },
};

const CRAYONS = [0xe23b36, 0xf28c1e, 0xffcf2b, 0x3fae5a, 0x2f7fd0, 0x8f55c0, 0xf06a9b, 0x2bb0ab] as const;
const WOOD = 0xf0d2a2;

export interface EcoleInfo {
  figures: number;
  /** Places refusées car trop près des karts : doit rester à zéro, sinon le décor est à revoir. */
  refused: number;
  /** Barrières basses (crayons géants, lattes) : segments au sol. */
  fences: ReadonlyArray<readonly [P2, P2]>;
  ducks: DuckWalk;
  drawings: Drawings['ground'];
  /** Traversées de fanions : abscisse, point le plus bas. */
  garlands: ReadonlyArray<{ s: number; low: number }>;
  movers: Movers;
  ducklings: Ducklings;
  kites: Kites;
  giant: GiantPlane;
  /** Aiguilles de l'horloge (rad, sens horaire depuis midi) : heures, minutes. */
  clock: readonly [hour: number, minute: number];
}

/** Groupes de personnages : un maillage instancié chacun. */
type Lot = 'ecole' | 'cour' | 'attente' | 'jeux' | 'allee' | 'caventou' | 'michel' | 'abelard';

export function addEcole(t: Town, track: BuiltTrack): EcoleInfo {
  const sp = t.spline;
  const L = track.length;
  const m = t.mass;
  const rand = mulberry32(1630);
  const drawings = new Drawings();
  const paper = new Mass();
  const fences: [P2, P2][] = [];
  const garlands: { s: number; low: number }[] = [];
  const lots = new Map<Lot, Person[]>();
  const E = STREET.berthelotE;

  // --- repères
  const p = V(0, 0, 0);
  const d = V(0, 0, 0);
  const r = V(0, 0, 0);
  /** Point du sol à l'abscisse `s`, à `lat` de l'axe (droite positive). */
  const road = (s: number, lat: number): P2 => {
    sp.frameAt(((s % L) + L) % L, p, d, r);
    return [p.x + r.x * lat, p.z + r.z * lat];
  };
  const sOf = (q: P2): number => sp.project(V(q[0], 0, q[1])).t * L;
  const nearest = (x: number, z: number): { gap: number; x: number; z: number } => {
    let k = 0;
    let best = Infinity;
    for (let i = 0; i < sp.n; i++) {
      const e = (sp.px[i] - x) ** 2 + (sp.pz[i] - z) ** 2;
      if (e < best) [best, k] = [e, i];
    }
    return { gap: Math.sqrt(best), x: sp.px[k], z: sp.pz[k] };
  };
  let refused = 0;
  const person = (lot: Lot, who: Person): void => {
    if (nearest(who.x, who.z).gap < W + KEEP_OUT + BODY_RADIUS || t.toLane(who.x, who.z) < LANE.half + KEEP_OUT + BODY_RADIUS) {
      refused++;
      return;
    }
    const list = lots.get(lot);
    if (list) list.push(who);
    else lots.set(lot, [who]);
  };
  const toRoad = (q: P2): number => {
    const n = nearest(q[0], q[1]);
    return Math.atan2(n.x - q[0], n.z - q[1]);
  };
  const kid = (lot: Lot, q: P2, pose: Pose, yaw = toRoad(q) + (rand() - 0.5) * 0.9, y = 0, bag = true): void => person(lot, child(rand, { x: q[0], y, z: q[1], yaw, pose }, bag));
  const grown = (lot: Lot, q: P2, pose: Pose, yaw = toRoad(q) + (rand() - 0.5) * 0.7, y = 0): void => person(lot, adult(rand, { x: q[0], y, z: q[1], yaw, pose }));
  const mood = (): Pose => {
    const k = rand();
    return k < 0.34 ? 'wave' : k < 0.62 ? 'cheer' : k < 0.72 ? 'snack' : 'idle';
  };

  // --- barrières
  /** Crayon debout, pointe en l'air. */
  const crayon = (q: P2, h: number, rad: number, color: number, y = 0, k = 5): void => {
    const tip = rad * 2.6;
    m.tube(V(q[0], y, q[1]), V(q[0], y + h - tip, q[1]), rad, color, k);
    m.tube(V(q[0], y + h - tip, q[1]), V(q[0], y + h - tip * 0.32, q[1]), rad, WOOD, k, rad * 0.32);
    m.tube(V(q[0], y + h - tip * 0.32, q[1]), V(q[0], y + h, q[1]), rad * 0.32, color, k, 0.004);
  };
  const FENCE = W + 0.3;
  /** Barrière basse le long de la piste, de `s0` à `s1` : crayons géants (square) ou lattes de couleur (rues). */
  const fence = (s0: number, s1: number, side: 1 | -1, crayons: boolean): void => {
    const step = crayons ? 1.05 : 2.2;
    const n = Math.round((s1 - s0) / step);
    for (let i = 0; i < n; i++) {
      const a = road(s0 + ((s1 - s0) * i) / n, side * FENCE);
      const b = road(s0 + ((s1 - s0) * (i + 1)) / n, side * FENCE);
      if (t.toLane(a[0], a[1]) < LANE.half + 1 || t.toLane(b[0], b[1]) < LANE.half + 1) continue; // l'entrée du raccourci reste ouverte
      fences.push([a, b]);
      const f = Face.on(m, a, b, nearest(a[0], a[1]).gap > 0 ? [nearest(a[0], a[1]).x, nearest(a[0], a[1]).z] : a);
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const both = (u0: number, u1: number, y0: number, y1: number, w: number, c: number): void => {
        f.rect(u0, u1, y0, y1, w, c);
        const back = new Face(m, f.p(0, 0, 0), f.t, f.n.clone().negate());
        back.rect(u0, u1, y0, y1, 0.04 - w, c);
      };
      if (crayons) {
        crayon(a, 1.3 + 0.12 * (i % 2), 0.15, CRAYONS[i % CRAYONS.length]);
        for (const y of [0.56, 0.84]) both(0, len, y, y + 0.1, 0.05, 0xfff6df);
        continue;
      }
      both(0, len, 0.56, 0.66, 0.02, 0xfffaf0);
      both(0, len, 0.86, 0.96, 0.02, 0xfffaf0);
      for (let k = 0; k < 4; k++) {
        const u = (len * (k + 0.5)) / 4;
        const c = CRAYONS[(i * 4 + k) % CRAYONS.length];
        f.shape([[u - 0.13, 0.2], [u + 0.13, 0.2], [u + 0.13, 1], [u, 1.16], [u - 0.13, 1]], 0.05, c);
        new Face(m, f.p(0, 0, -0.01), f.t, f.n.clone().negate()).shape([[u - 0.13, 0.2], [u + 0.13, 0.2], [u + 0.13, 1], [u, 1.16], [u - 0.13, 1]], 0, c);
      }
    }
  };
  /** Place nette derrière la bordure : ni voiture, ni lampadaire. */
  const vacate = (ax: Axis, side: 1 | -1, u0: number, u1: number): void => {
    const inside = (x: number, z: number, slack: number): boolean => {
      const u = (x - ax.a[0]) * ax.d[0] + (z - ax.a[1]) * ax.d[1];
      const lat = -(x - ax.a[0]) * ax.d[1] + (z - ax.a[1]) * ax.d[0];
      return u > u0 - slack && u < u1 + slack && lat * side > 6 && lat * side < 11.5;
    };
    const keep = <T extends { x: number; z: number }>(list: T[], slack: number): void => void list.splice(0, list.length, ...list.filter((o) => !inside(o.x, o.z, slack)));
    keep(t.cars, 2.2);
    keep(t.lamps, 0.3);
    keep(t.bollards, 0);
  };
  const alongRoad = (ax: Axis, u0: number, u1: number): [number, number] => {
    const [a, b] = [sOf(ax.at(u0)), sOf(ax.at(u1))];
    return a < b ? [a, b] : [b, a];
  };
  /** Côté de la piste (droite = 1) d'un point de rue. */
  const sideOf = (q: P2): 1 | -1 => (sp.project(V(q[0], 0, q[1])).lateral > 0 ? 1 : -1);

  // =============================================================== 1. L'école
  /** Aiguilles à 16 h 30. */
  const clock = [((4 + 30 / 60) / 12) * 2 * Math.PI, Math.PI] as const;
  {
    const { A, B, K, D } = SCHOOL;
    const brick = 0x8e4236;
    const cream = 0xf3e6cc;
    // --- tour de l'horloge, sur l'angle, visible du square et des deux rues
    const c = [E.at(17.6, 11.5), E.at(21.2, 11.5), E.at(21.2, 15.1), E.at(17.6, 15.1)];
    const mid = E.at(19.4, 13.3);
    const roof = SCHOOL.height;
    const eaves = roof + 6.2;
    t.prism(c, roof - 0.2, eaves, brick, 'brick');
    c.forEach((a, i) => {
      const b = c[(i + 1) % 4];
      const out: P2 = [a[0] + b[0] - mid[0], a[1] + b[1] - mid[1]];
      const f = Face.on(m, a, b, out);
      const w = 3.6;
      f.block(-0.2, w + 0.2, eaves - 0.3, eaves + 0.1, -0.1, 0.25, cream);
      f.block(-0.12, w + 0.12, roof - 0.1, roof + 0.25, 0, 0.15, cream);
      m.poly([f.p(-0.25, eaves + 0.1, 0.25), f.p(w + 0.25, eaves + 0.1, 0.25), V(mid[0], eaves + 2.7, mid[1])], PAL.slate, f.n.clone().add(UP), 'tile');
      // cadran : u vers la droite de celui qui regarde
      const dir = f.t.x * f.n.z - f.t.z * f.n.x > 0 ? 1 : -1;
      const cy = roof + 3.8;
      const at = (ang: number, rad: number, off = 0): readonly [number, number] => [w / 2 + dir * (Math.sin(ang) * rad + Math.cos(ang) * off), cy + Math.cos(ang) * rad - Math.sin(ang) * off];
      const disc = (rad: number, lift: number, color: number): void => f.shape(Array.from({ length: 20 }, (_, k) => at((k * Math.PI) / 10, rad)), lift, color);
      const hand = (ang: number, len: number, half: number, lift: number, color: number): void => f.shape([at(ang, -0.18, half), at(ang, len, half * 0.6), at(ang, len, -half * 0.6), at(ang, -0.18, -half)], lift, color);
      disc(1.62, 0.05, 0x2763b0);
      disc(1.42, 0.08, 0xfffdf4);
      for (let h = 0; h < 12; h++) f.shape([at((h * Math.PI) / 6, 1.08, 0.05), at((h * Math.PI) / 6, 1.32, 0.05), at((h * Math.PI) / 6, 1.32, -0.05), at((h * Math.PI) / 6, 1.08, -0.05)], 0.1, 0x20242b);
      hand(clock[0], 0.72, 0.11, 0.12, 0x20242b);
      hand(clock[1], 1.12, 0.075, 0.14, 0xd7352f);
    });

    // --- portail ouvert, à fronton, au milieu de la façade sur rue
    const f = Face.on(m, A, B, E.at(17, 0));
    const door = 7.22;
    f.block(door - 2.5, door + 2.5, 0, 5.3, 0, 0.5, cream);
    f.shape([[door - 2.8, 5.3], [door + 2.8, 5.3], [door, 7]], 0.55, 0xe23b36);
    m.poly([f.p(door - 2.8, 5.3, 0.55), f.p(door, 7, 0.55), f.p(door, 7, 0.02), f.p(door - 2.8, 5.3, 0.02)], 0xb92f2b, f.t.clone().negate().add(UP));
    m.poly([f.p(door + 2.8, 5.3, 0.55), f.p(door, 7, 0.55), f.p(door, 7, 0.02), f.p(door + 2.8, 5.3, 0.02)], 0xb92f2b, f.t.clone().add(UP));
    f.rect(door - 1.6, door + 1.6, 0, 3.4, 0.52, 0x53402f);
    f.rect(door - 1.45, door + 1.45, 0, 3.25, 0.53, 0xffdc9a);
    for (const s of [-1, 1]) f.block(door + s * 1.62 - 0.05, door + s * 1.62 + 0.05, 0.05, 3.2, 0.5, 1.75, 0x2763b0, 'none', true);
    drawings.wall('ecole', f.p(door, 4.35, 0.56), f.n, 4.6);
    drawings.wall('ecole', f.p(16.9, 4.35, 0.32), f.n, 4.6);
    const g = Face.on(m, K, A, [-10, 135]);
    const gl = Math.hypot(A[0] - K[0], A[1] - K[1]);
    drawings.wall('ecole', g.p(gl / 2, 4.36, 0.32), g.n, 5.4);

    // --- dessins d'enfants aux fenêtres
    let k = 0;
    const sheets = (face: Face, bays: number, len: number, floors: readonly number[], lift: number, skip = -1): void => {
      const pw = len / bays;
      for (let b = 0; b < bays; b++)
        floors.forEach((y, l) => {
          if (b === skip && l === 0) return;
          const n = pw > 5.5 ? 4 : 3;
          for (let q = 0; q < n; q++) drawings.wall(SHEETS[(k * 3 + l) % SHEETS.length], face.p((b + (q + 1) / (n + 1)) * pw, y + 0.12 * ((k * 7) % 3), lift), face.n, 0.98, 0.09 * ((k++ % 3) - 1));
        });
    };
    sheets(f, 5, Math.hypot(B[0] - A[0], B[1] - A[1]), [2.3, 5.75], 0.1, 1);
    sheets(g, 2, gl, [2.3, 5.75], 0.1);
    const sq = Face.on(m, K, D, [-30, 158]);
    sheets(sq, 2, 12, [2.5, 6.2], 0.12);

    // --- cour, ouverte entre l'école et l'immeuble voisin
    const yard = [E.at(41.3, 10.4), E.at(47.5, 10.4), E.at(47.5, 21), E.at(38, 21)];
    t.flat(yard, 0.02, 0xb9b3a6, m);
    const wall = E.face(m, 36.5, 47.6, 21);
    wall.rect(0, 11.1, 0, 3.4, 0, 0xa3604f, 'brick');
    wall.block(0, 11.1, 3.4, 3.6, -0.3, 0.1, PAL.darkGrey);
    drawings.wall('soleil', wall.p(8.6, 2, 0.05), wall.n, 2);
    drawings.wall('fusee', wall.p(5.6, 1.9, 0.05), wall.n, 2);
    // panier de basket
    const hoop = E.at(44.6, 20.4);
    m.tube(V(hoop[0], 0, hoop[1]), V(hoop[0], 3.4, hoop[1]), 0.07, 0x596069, 5);
    const board = E.face(m, 43.7, 45.5, 20.3);
    board.block(0, 1.8, 2.7, 3.9, 0, 0.08, 0xffffff, 'none', true);
    board.rect(0.6, 1.2, 2.9, 3.35, 0.1, 0xe23b36);
    board.block(0.62, 1.18, 2.85, 2.92, 0.08, 0.6, 0xf28c1e, 'none', true);
    // piliers et grille ouverte
    for (const u of [41.7, 47.2]) {
      const [x, z] = E.at(u, 10.7);
      t.box(x, 1.35, z, 0.55, 2.7, 0.55, E.yaw, 0xa3604f);
      crayon([x, z], 1.2, 0.24, CRAYONS[u < 45 ? 4 : 0], 2.7, 6);
      const leaf = Face.on(m, E.at(u + (u < 45 ? 0.3 : -0.3), 10.9), E.at(u + (u < 45 ? 0.3 : -0.3), 13.3), E.at(44.5, 12));
      for (const y of [0.3, 1.7]) leaf.block(0, 2.4, y, y + 0.09, -0.03, 0.03, 0x2763b0, 'none', true);
      for (let q = 0; q <= 8; q++) leaf.block(q * 0.29, q * 0.29 + 0.05, 0.2, 1.9, -0.02, 0.02, 0x2763b0, 'none', true);
    }
    // goûter : une table, des tartines et des briques de jus
    const [tx, tz] = E.at(43.2, 15);
    t.box(tx, 0.62, tz, 2.4, 0.08, 0.8, E.yaw + Math.PI / 2, 0xffffff);
    t.box(tx, 0.45, tz, 2.3, 0.3, 0.7, E.yaw + Math.PI / 2, 0xffb84d);
    for (let q = 0; q < 6; q++) t.box(tx + E.d[0] * (q - 2.5) * 0.36, 0.73, tz + E.d[1] * (q - 2.5) * 0.36, 0.2, 0.14, 0.2, q, [0xc98a3e, 0xe23b36, 0x3fae5a][q % 3]);
    drawings.wall('gouter', V(tx, 0.45, tz).addScaledVector(V(E.d[1], 0, -E.d[0]), 0.42), V(E.d[1], 0, -E.d[0]), 0.9);
    const near = E.at(43.2, 14.3);
    grown('cour', E.at(43.2, 15.9), 'hold', Math.atan2(E.d[1], -E.d[0]));
    for (const q of [-0.7, 0.1, 0.8]) kid('cour', [near[0] + E.d[0] * q, near[1] + E.d[1] * q], 'snack', Math.atan2(-E.d[1], E.d[0]));
    for (const [u, lat] of [[45.6, 12.4], [46.3, 13.7], [44.4, 12.6], [45.5, 15.4], [46.4, 16.8], [45, 17.6], [42, 17.8], [40.6, 18.8], [46, 19.2]] as const) kid('cour', E.at(u, lat), rand() < 0.5 ? 'cheer' : 'wave');

    // --- trottoir de l'école : nuée d'enfants, parents, derrière les lattes de couleur
    vacate(E, 1, 14, 50);
    const [s0, s1] = [186, sOf(E.at(50, 0))];
    fence(s0, s1, 1, false);
    for (let u = 21.4; u < 41.5; u += 0.84) {
      const inDoor = Math.abs(u - 17 - door) < 1.7;
      kid('ecole', E.at(u + rand() * 0.3, 8.66 + rand() * 0.2), mood());
      if (inDoor) kid('ecole', E.at(u, 9.75), 'cheer');
      else if (rand() < 0.62) (rand() < 0.55 ? grown : kid)('ecole', E.at(u + 0.4, 9.75 + rand() * 0.2), rand() < 0.4 ? 'wave' : 'idle');
    }

    // --- trottoir d'en face : parents qui attendent, vélos cargos
    vacate(E, -1, 14, 57);
    const [n0, n1] = alongRoad(E, 15, 57);
    fence(n0, n1, -1, false);
    for (const [u, color] of [[19.5, 0xe23b36], [26, 0x2bb0ab], [32.5, 0xffcf2b], [38.6, 0x8f55c0]] as const) {
      const at = E.at(u, -9.3);
      cargoBike(m, at, E.yaw, color);
      const seat = E.at(u + 0.72, -9.3);
      kid('attente', seat, 'cheer', E.yaw + 0.5, -0.12, false);
      grown('attente', E.at(u - 1.75, -9.15), 'wave');
    }
    for (const [u, lat] of [[16.6, -9.1], [17.2, -10], [22.4, -9.1], [23.3, -9.9], [28.8, -9.1], [29.6, -10], [30.2, -9.1], [35.2, -9.1], [36, -10], [41, -9.1], [41.8, -10], [42.4, -9.1]] as const)
      (rand() < 0.62 ? grown : kid)('attente', E.at(u, lat), mood());
  }

  // =============================================================== 2. Le square
  {
    // barrière basse en crayons géants, des deux côtés du passage des karts
    fence(60, 186, 1, true);
    fence(60, 196, -1, true);
    for (const side of [-1, 1]) crayon(road(59.2, side * (W + 0.75)), 4.6, 0.42, CRAYONS[side < 0 ? 0 : 4], 0, 6);
    // échelle à côté du toboggan
    for (const s of [-0.34, 0.34]) m.tube(V(LADDER.x + s, 0, LADDER.foot - 0.3), V(LADDER.x + s, TOWER.floor + 0.3, LADDER.top - 0.1), 0.05, 0xe23b36, 5);
    for (let k = 1; k < 7; k++) m.tube(V(LADDER.x - 0.34, k * 0.32, LADDER.foot - 0.3 - k * 0.117), V(LADDER.x + 0.34, k * 0.32, LADDER.foot - 0.3 - k * 0.117), 0.035, 0xffcf2b, 4);
    // marelle à la craie, sous les pieds du sauteur
    const px = HOPSCOTCH.row / 57;
    drawings.chalk('marelle', HOPSCOTCH.x, HOPSCOTCH.z - 6 * px + 256 * px, [0, 1], 160 * px);
    drawings.chalk('chat', -31.6, 146.6, [0.2, 1], 2.2);
    drawings.chalk('fleur', -22.6, 138.4, [0, 1], 2);

    // bancs de grands-parents : ceux du square, plus deux dans les jeux
    const bench = (x: number, z: number, yaw: number): void => {
      t.box(x, 0.42, z, 2.2, 0.14, 0.6, yaw, 0x8b8a83);
      for (const s of [-0.75, 0.75]) t.box(x + s * Math.cos(yaw), 0.18, z - s * Math.sin(yaw), 0.22, 0.36, 0.5, yaw, 0x6f6e69);
    };
    bench(-20.4, 146.2, -Math.PI / 2);
    bench(-33, 151.6, Math.PI / 2 + 0.1);
    for (const [x, z, yaw, face] of [[-31, 122.3, -0.35, -0.35], [-25, 124.5, -0.35, -0.35], [-57.5, 126, 1.5, 1.5], [-56.8, 137, 1.4, 1.4], [-20.4, 146.2, -Math.PI / 2, -Math.PI / 2], [-33, 151.6, Math.PI / 2 + 0.1, Math.PI / 2 + 0.1]] as const)
      for (const s of [-0.5, 0.45]) {
        const who = adult(rand, { x: x + s * Math.cos(yaw) + 0.1 * Math.sin(face), y: 0, z: z - s * Math.sin(yaw) + 0.1 * Math.cos(face), yaw: face + (rand() - 0.5) * 0.3, pose: 'sit' }, true);
        person(x < -50 ? 'allee' : 'jeux', { ...who, y: seated(0.49, who.scale) });
      }
    // spectateurs de la marelle et du toboggan, chat perché sur l'assise bleue
    for (const [x, z, yaw] of [[-23.6, 145, -1.4], [-23.7, 147.6, -1.6], [-23.6, 150, -1.9], [-25.4, 140.2, -2.6], [-24.4, 139.4, -2.4]] as const) kid('jeux', [x, z], mood(), yaw, 0, rand() < 0.4);
    kid('jeux', [-31.2, 142.4], 'cheer', 0.4, 0.69, false);
    // contre la barrière : ils saluent les karts
    for (const [x, z] of [[-34.1, 137.6], [-34.4, 139], [-34.3, 144.6], [-33.9, 146], [-16.4, 150.4], [-16.6, 148.8], [-16.7, 152.2], [-21, 164.4], [-27.2, 165], [-29, 164.6], [-33.2, 160.6], [-32.4, 162]] as const) kid('jeux', [x, z], rand() < 0.5 ? 'wave' : 'cheer', undefined, 0, rand() < 0.5);
    // côté allée : familles le long de la barrière
    for (const [x, z] of [[-53, 125.2], [-53.2, 127.6], [-53.4, 141.2], [-53.6, 142.8], [-53.8, 147.4], [-54, 153.6], [-53.7, 156.6]] as const) {
      kid('allee', [x, z], mood());
      grown('allee', [x - 1, z + 0.7], rand() < 0.5 ? 'wave' : 'idle');
    }
  }
  const kiteSpots: KiteSpot[] = [];
  for (const [i, [x, z]] of ([[-21.4, 152.4], [-32.6, 146.8], [-23.2, 161.8], [-61.5, 141]] as const).entries()) {
    const yaw = 2.5;
    kid(x < -50 ? 'allee' : 'jeux', [x, z], 'hold', yaw, 0, false);
    // les deux mains sont levées devant la poitrine, à la taille d'un enfant
    kiteSpots.push({ x: x + 0.38 * Math.sin(yaw), y: 0.95, z: z + 0.38 * Math.cos(yaw), color: CRAYONS[[0, 2, 4, 6][i]] });
  }

  // =============================================================== 3. Les rues
  // --- agent de traversée et canetons, sur le trottoir de Berthelot
  const [dx, dz] = E.at(48.6, -9.5);
  const ducks: DuckWalk = { x: dx, z: dz, dx: E.d[0], dz: E.d[1], half: 3.7, gap: 0.5 };
  {
    const at = E.at(54.6, -9.2);
    const yaw = Math.atan2(-E.d[1], E.d[0]) - 0.55; // vers la rue, un peu vers ceux qui arrivent
    const who = adult(rand, { x: at[0], y: 0.12, z: at[1], yaw, pose: 'stop' });
    person('attente', { ...who, scale: 1.05, cloth: 0xffe01f, pants: 0x25324a, hair: 0x25324a, phase: 0 });
    // panneau rond tenu à bout de bras : main droite de la pose « stop »
    const h = V(-0.27, 1.36 - 0.6 * Math.cos(1.9), 0.6 * Math.sin(1.9)).multiplyScalar(1.05).applyAxisAngle(UP, yaw).add(V(at[0], 0.12, at[1]));
    const n = V(Math.sin(yaw), 0, Math.cos(yaw));
    m.tube(V(h.x, h.y - 0.35, h.z), V(h.x, h.y + 1.1, h.z), 0.035, 0xf3f2ee, 5);
    const c = V(h.x, h.y + 1.45, h.z);
    const back = new Face(m, c, V(n.z, 0, -n.x), n);
    back.shape(Array.from({ length: 16 }, (_, k) => [0.52 * Math.cos((k * Math.PI) / 8), 0.52 * Math.sin((k * Math.PI) / 8)] as const), 0.03, 0xffffff);
    new Face(m, c, V(n.z, 0, -n.x), n.clone().negate()).shape(Array.from({ length: 16 }, (_, k) => [0.52 * Math.cos((k * Math.PI) / 8), 0.52 * Math.sin((k * Math.PI) / 8)] as const), 0, 0xb8bcc0);
    drawings.wall('traversee', c.clone().addScaledVector(n, 0.05), n, 1.1);
    // le gag : zone 30, limitée à la vitesse du caneton
    const [zx, zz] = E.at(43.4, -9.9);
    const face = V(-E.d[0], 0, -E.d[1]);
    m.tube(V(zx, 0, zz), V(zx, 2.9, zz), 0.05, PAL.grey, 5);
    t.signs.wall('zone30', V(zx, 2.4, zz).addScaledVector(face, 0.07), face, 0.95, 1.2);
  }

  // --- petits groupes sur le chemin du retour
  const groups: ReadonlyArray<readonly [Lot, Axis, number, 1 | -1]> = [
    ['caventou', STREET.caventou, 41, -1], ['caventou', STREET.caventou, 68, -1], ['caventou', STREET.caventou, 74, 1], ['caventou', STREET.caventou, 89, 1],
    ['michel', STREET.michel, 33, -1], ['michel', STREET.michel, 57, 1], ['michel', STREET.michel, 90, -1],
    ['abelard', STREET.abelard, 108, 1], ['abelard', STREET.abelard, 84, -1], ['abelard', STREET.abelard, 58, 1],
  ];
  for (const [lot, ax, u, side] of groups) {
    vacate(ax, side, u - 3, u + 3);
    const [a, b] = alongRoad(ax, u - 3.3, u + 3.3);
    fence(a, b, sideOf(ax.at(u, side * 9)), false);
    for (const [du, lat, big] of [[-2.2, 8.7, 0], [-1.5, 9.6, 1], [-0.7, 8.7, 0], [0.2, 9.7, 1], [0.9, 8.7, 0], [1.8, 8.7, 0], [2.4, 9.6, 1]] as const) (big ? grown : kid)(lot, ax.at(u + du, side * lat), mood());
  }

  // --- fanions en papier, tenus par de grands crayons
  const garland = (s: number, lat = 9.95): void => {
    const [a, b] = [road(s, -lat), road(s, lat)];
    const top = 8.35;
    if (t.toLane(a[0], a[1]) < LANE.half + 1.2 || t.toLane(b[0], b[1]) < LANE.half + 1.2 || nearest(a[0], a[1]).gap < W + 1 || nearest(b[0], b[1]).gap < W + 1) return;
    for (const [i, q] of [a, b].entries()) crayon(q, top + 0.35, 0.16, CRAYONS[(garlands.length * 2 + i) % CRAYONS.length], 0, 6);
    const n = V(b[1] - a[1], 0, a[0] - b[0]).normalize();
    const N = 22;
    const at = (f: number): THREE.Vector3 => V(a[0] + (b[0] - a[0]) * f, top - 0.95 * Math.sin(f * Math.PI), a[1] + (b[1] - a[1]) * f);
    let low = Infinity;
    for (let i = 0; i < N; i++) {
      const [u, w] = [at((i + 0.08) / N), at((i + 0.92) / N)];
      const c = CRAYONS[(i + garlands.length * 3) % CRAYONS.length];
      const drop = 0.6;
      for (const q of [n, n.clone().negate()]) {
        paper.poly([at(i / N), at((i + 1) / N), at((i + 1) / N).setY(at((i + 1) / N).y + 0.05), at(i / N).setY(at(i / N).y + 0.05)], 0xfffaf0, q);
        // un fanion sur trois est une feuille de cahier
        if (i % 3 === 2) {
          paper.poly([u, w, w.clone().setY(w.y - drop), u.clone().setY(u.y - drop)], 0xfdfbf2, q);
          for (const k of [0.3, 0.6]) paper.poly([u, w, w, u].map((o, j) => o.clone().setY(o.y - drop * (k + (j > 1 ? 0.08 : 0))).addScaledVector(q, 0.012)), 0x8fb8e6, q);
        } else paper.poly([u, w, u.clone().lerp(w, 0.5).setY(Math.min(u.y, w.y) - drop)], c, q);
      }
      low = Math.min(low, u.y - drop, w.y - drop);
    }
    garlands.push({ s: ((s % L) + L) % L, low });
  };
  for (const [ax, us] of [
    [STREET.caventou, [24, 37, 65, 81, 96]], [STREET.berthelotE, [12.5, 27.5, 37]], [STREET.michel, [24, 40, 56, 71.5, 86, 101, 117]], [STREET.abelard, [122, 103, 88, 72, 54, 35, 20]],
  ] as const) for (const u of us) garland(sOf(ax.at(u)));

  // --- craie, à plat sur la chaussée
  let chalked = 3;
  const chalk = (ax: Axis, u: number, lat: number, w: number, id: DrawingId = CHALK[chalked++ % CHALK.length]): void => {
    const q = ax.at(u, lat);
    const { tangent } = sp.project(V(q[0], 0, q[1]));
    drawings.chalk(id, q[0], q[1], [tangent.x, tangent.z], w, 1.35); // étiré : on le voit en perspective
  };
  for (const [u, lat] of [[31.5, 2.6], [42, -2.4], [63.5, -2.8], [78, 2.8], [84, -2.6]] as const) chalk(STREET.caventou, u, lat, 3);
  for (const [u, lat] of [[11.5, 2.6], [21, -2.4], [35.5, 2.7], [42, -2.2], [50, 2.5]] as const) chalk(STREET.berthelotE, u, lat, 3);
  for (const [u, lat] of [[30, -2.6], [37, 2.4], [52, -2.2], [63, 2.6], [76, -2.4], [88, 2.4], [98, -2.4], [117, 1.8]] as const) chalk(STREET.michel, u, lat, 3);
  for (const [u, lat] of [[114, -2.4], [107, 2.4], [92, -2.2], [80, 2.5], [66, -2.5], [48, 2.4], [34, -2.4]] as const) chalk(STREET.abelard, u, lat, 3);
  for (const [s, lat] of [[92, 2.6], [104, -2.6], [124, 2.4], [142, -2.4], [156, 2.4]] as const) {
    const q = road(s, lat);
    drawings.chalk(CHALK[chalked++ % CHALK.length], q[0], q[1], [d.x, d.z], 3, 1.35);
  }

  // =============================================================== Maillages
  const time: EcoleClock = { uT: { value: 0 }, uCalm: { value: 1 } };
  const figures = new EcoleFigures(time);
  let count = 0;
  for (const [lot, list] of lots) {
    // mélangée : éclaircie, la foule garde enfants et adultes partout
    const mixed = list.map((who, k) => ({ who, k: (k * 0.618034) % 1 })).sort((a, b) => a.k - b.k).map(({ who }) => who);
    track.decor.add(figures.build(`caventou:ecole:foule:${lot}`, mixed));
    count += list.length;
  }
  const movers = new Movers(figures, rand);
  const ducklings = new Ducklings(ducks);
  const kites = new Kites(kiteSpots);
  const giant = new GiantPlane();
  const planes = new PaperPlanes();
  const confetti = paperConfetti();
  const flags = new THREE.Mesh(plain(paper), createToonMaterial({ vertexColors: true }));
  flags.name = 'caventou:ecole:fanions';
  track.decor.add(flags, drawings.build(), movers.mesh, ducklings.mesh, kites.mesh, giant.mesh, planes.mesh, confetti.mesh);
  cullByRange(flags, 40);
  compactMesh(flags);

  let calmAt = -1;
  track.addUpdater((_dt, now) => {
    if (now < calmAt && now > calmAt - 2) return;
    calmAt = now + 1;
    const calm = reducedMotionActive();
    time.uCalm.value = calm ? 0.35 : 1;
    ducklings.calm = kites.calm = time.uCalm.value;
    planes.calm = confetti.calm = calm;
  });
  // tout suit l'horloge de course : figé en pause, identique chez tous les joueurs
  track.updateShow = (raceTime, leadLaps, laps) => {
    time.uT.value = raceTime;
    movers.show(raceTime);
    ducklings.show(raceTime);
    kites.show(raceTime);
    giant.show(raceTime);
    const release = releaseAt(leadLaps, laps);
    planes.show(raceTime, release);
    confetti.release = release;
    confetti.tick(raceTime);
  };
  track.updateShow(0, 0, 0);
  return { figures: count, refused, fences, ducks, drawings: drawings.ground, garlands, movers, ducklings, kites, giant, clock };
}

/** Vélo cargo : caisse de couleur à l'avant, deux roues, béquille. `yaw` : sens de la marche. */
function cargoBike(m: Mass, at: P2, yaw: number, color: number): void {
  const M = new THREE.Matrix4().makeRotationY(yaw).setPosition(at[0], 0.12, at[1]);
  const q = (x: number, y: number, z: number): THREE.Vector3 => V(x, y, z).applyMatrix4(M);
  const frame = 0x2a2e33;
  for (const [z, r] of [[-0.95, 0.34], [1.35, 0.27]] as const) {
    const wheel = new THREE.TorusGeometry(r, 0.045, 4, 10).rotateY(Math.PI / 2);
    m.add(wheel, new THREE.Matrix4().makeTranslation(0, r + 0.02, z).premultiply(M), frame);
  }
  for (const [a, b] of [[[0, 0.36, -0.95], [0, 0.42, -0.35]], [[0, 0.42, -0.35], [0, 0.92, -0.55]], [[0, 0.42, -0.35], [0, 0.3, 1.35]], [[0, 0.42, -0.35], [0, 1.05, 0]], [[-0.3, 1.08, -0.08], [0.3, 1.08, -0.08]], [[0, 0.36, -0.95], [0, 0.8, -0.5]]] as const) m.tube(q(a[0], a[1], a[2]), q(b[0], b[1], b[2]), 0.035, color, 5);
  m.add(new THREE.BoxGeometry(0.2, 0.08, 0.3), new THREE.Matrix4().makeTranslation(0, 0.95, -0.58).premultiply(M), frame);
  // caisse évasée, ouverte dessus
  const lo: THREE.Vector3[] = [q(-0.26, 0.3, 0.32), q(0.26, 0.3, 0.32), q(0.26, 0.3, 1.02), q(-0.26, 0.3, 1.02)];
  const hi: THREE.Vector3[] = [q(-0.36, 0.78, 0.2), q(0.36, 0.78, 0.2), q(0.36, 0.78, 1.2), q(-0.36, 0.78, 1.2)];
  const c = q(0, 0.5, 0.68);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const out = lo[i].clone().add(lo[j]).multiplyScalar(0.5).sub(c).setY(0);
    m.poly([lo[i], lo[j], hi[j], hi[i]], color, out);
    m.poly([lo[i], lo[j], hi[j], hi[i]], 0xf0d2a2, out.negate());
  }
  m.poly(lo, 0xc79f66, UP);
}
