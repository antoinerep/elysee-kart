/**
 * Caventou, nord du quartier : ligne de chemin de fer à deux voies, droite, qui passe d'un horizon à l'autre. La piste la
 * rejoint par un passage à niveau (accès inventés), roule sur la voie sud, fermée, puis en sort par un second passage
 * pendant que les rails continuent. Voie nord en service (train.ts), derrière une clôture basse. Autour : talus boisé et
 * serres au nord, chantier et sa grue au sud, voie de service, résidence. Repère `LINE` : `lat` positif vers le nord.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { carveAlong, openBarrier, wallSteps } from './crossings';
import type { Murals } from './fresque';
import { Face, PAL, UP, type Mass, type Skin } from './kit';
import { GAUGE, LINE, RAIL, RAIL_FENCE, tAt, TRAIN_LAT, WALL_HALF_WIDTH, type P2 } from './layout';
import { STREET, type Town } from './town';
import type { Steps } from '../../../core/steps';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const R = STREET.rail;
const A = STREET.abelard;
const at3 = (p: P2, y: number): [number, number, number] => [p[0], y, p[1]];
const IVORY = 0xe9e6dc;

type Along = (i: number, lat: number, y: number) => THREE.Vector3;

function along(t: Town): Along {
  const s = t.spline;
  return (i, lat, y) => {
    const k = ((i % s.n) + s.n) % s.n;
    return V(s.px[k] - s.tz[k] * lat, y, s.pz[k] + s.tx[k] * lat);
  };
}

/** Abscisses de la ligne entre lesquelles la piste roule dans l'axe de la voie ; pas de piste aux deux passages. */
export interface Ride {
  s0: number;
  s1: number;
  /** Indices de la piste, un peu avant l'accès de l'est et un peu après celui de l'ouest. */
  east: number;
  west: number;
}

export function rideOf(t: Town): Ride {
  const sp = t.spline;
  const o = { x: 0, z: 0, dx: 0, dz: 0 };
  let [s0, s1, i0, i1] = [Infinity, -Infinity, 0, 0];
  for (let i = 0; i < sp.n; i += 2) {
    if (sp.pz[i] > 50 || sp.px[i] < -100) continue;
    const [s, lat] = LINE.of(sp.px[i], sp.pz[i]);
    if (Math.abs(lat) > 0.8) continue;
    LINE.sample(s, 0, o);
    if (sp.tx[i] * o.dx + sp.tz[i] * o.dz < 0.985) continue;
    if (s < s0) [s0, i0] = [s, i];
    if (s > s1) [s1, i1] = [s, i];
  }
  const far = (i: number, d: 1 | -1): number => {
    while (LINE.of(sp.px[i], sp.pz[i])[1] > -11.5) i += d;
    return i;
  };
  return { s0, s1, east: far(i0, -1), west: far(i1, 1) };
}

export function* buildRail(t: Town, track: BuiltTrack, art: Murals): Steps<{ ride: Ride; lamps: THREE.Mesh }> {
  const ride = rideOf(t);
  yield* t.mass.keepSteps(line(t, ride));
  yield* ends(t, track, ride);
  yield;
  embankment(t);
  yield;
  glasshouses(t);
  site(t, art);
  const lamps = signals(t, ride);
  service(t);
  residence(t);
  return { ride, lamps };
}

const GRAVEL = 0x9a9182;
const SLEEPER = 0x5b4a3c;
const STEEL = 0xc3c8cb;
const RUST = 0x7a5a48;

/**
 * La ligne, d'un bout à l'autre : ballast, traverses et deux files de rails par voie. Voie sud : sous la piste, tout est au
 * ras du sol (aucune secousse) ; hors de la piste, les mêmes rails continuent, en relief. Voie nord : en service.
 */
function* line(t: Town, ride: Ride): Steps<void> {
  const m = t.mass;
  const P = (s: number, lat: number, y: number): THREE.Vector3 => V(...at3(LINE.at(Math.min(Math.max(s, 0), LINE.length), lat), y));
  const quad = (to: Mass, a: number, b: number, l0: number, l1: number, y0: number, y1: number, c: number, skin: Skin = 'none'): void => to.poly([P(a, l0, y0), P(b, l0, y0), P(b, l1, y1), P(a, l1, y1)], c, UP, skin);
  const STEP = 1.4;
  const n = Math.floor(LINE.length / STEP);
  /** Assez près de la piste pour le détail. */
  const close = (s: number): boolean => s > ride.s0 - 95 && s < ride.s1 + 95;
  /** File de rail en relief : dessus poli, âme rouillée. */
  const rail = (a: number, b: number, l: number): void => {
    quad(m, a, b, l - 0.05, l + 0.05, 0.27, 0.27, STEEL);
    if (!close(a)) return;
    for (const d of [-1, 1]) m.poly([P(a, l + d * 0.05, 0.27), P(b, l + d * 0.05, 0.27), P(b, l + d * 0.09, 0.08), P(a, l + d * 0.09, 0.08)], RUST, P(a, l + d, 0).sub(P(a, l, 0)));
  };
  const kinds = Array.from({ length: n }, (_, k): 'ride' | 'cross' | 'open' => {
    const c = (k + 0.5) * STEP;
    return c > ride.s0 && c < ride.s1 ? 'ride' : [-3, 0, 3].some((l) => [-0.7, 0.7].some((d) => t.toTrack(...LINE.at(c + d, l)) < WALL_HALF_WIDTH - 0.5)) ? 'cross' : 'open';
  });
  yield;
  for (let k = 0; k < n; k++) {
    if (k % 48 === 47) yield;
    const [a, b] = [k * STEP, (k + 1) * STEP];
    const c = (a + b) / 2;
    // --- voie nord, en service
    if (k % 3 === 0) {
      const e = Math.min(a + STEP * 3, LINE.length);
      quad(m, a, e, TRAIN_LAT - 1.9, TRAIN_LAT + 1.9, 0.1, 0.1, k % 6 ? GRAVEL : 0x928977, 'rough');
      quad(m, a, e, 7.45, TRAIN_LAT - 1.9, 0.01, 0.1, 0xa79d8c, 'rough');
      quad(m, a, e, TRAIN_LAT + 1.9, 13.3, 0.1, 0.01, 0xa79d8c, 'rough');
      for (const d of [-1, 1]) rail(a, e, TRAIN_LAT + d * GAUGE);
    }
    if (close(c) || k % 2) quad(m, c - 0.13, c + 0.13, TRAIN_LAT - 1.3, TRAIN_LAT + 1.3, 0.13, 0.13, SLEEPER);
    // --- voie sud : par tronçons de trois traverses hors de la piste et sur la voie, traverse par traverse aux passages
    const kind = kinds[k];
    const riding = kind === 'ride';
    const first = k % 3 === 0 || kinds[k - 1] !== kind || kind === 'cross';
    let j = k + 1;
    if (kind !== 'cross') while (j < n && j % 3 && kinds[j] === kind) j++;
    const e = j * STEP;
    if (riding) {
      // au ras du ballast damé, d'une bordure à l'autre
      if (first) quad(t.paint, a, e, -5.6, 5.6, 0.014, 0.014, k % 2 ? 0x8e8677 : 0x948b7b, 'rough');
      quad(t.paint, c - 0.15, c + 0.15, -1.3, 1.3, 0.024, 0.024, SLEEPER);
      if (first) quad(m, a, e, -9.4, -7.35, 0.02, 0.02, k % 2 ? GRAVEL : 0xa79d8c, 'rough');
    } else if (kind === 'cross') {
      // passage à niveau : platelage de bois entre les rails et de part et d'autre
      for (const [l0, l1] of [[-1.95, -0.98], [-0.56, 0.56], [0.98, 1.95]] as const) quad(t.paint, a + 0.03, b - 0.03, l0, l1, 0.026, 0.026, k % 2 ? 0x9a8163 : 0x8a7154);
      for (const d of [-1, 1]) quad(t.paint, a, b, d * GAUGE - 0.24, d * GAUGE + 0.24, 0.02, 0.02, 0x3f3a36);
    } else {
      if (first) {
        quad(m, a, e, 3, 7.45, 0.01, 0.01, k % 2 ? 0xa79d8c : 0xa09684, 'rough');
        quad(m, a, e, -2, 2, 0.1, 0.1, k % 2 ? GRAVEL : 0x928977, 'rough');
        for (const d of [-1, 1]) quad(m, a, e, d * 2, d * 3, 0.1, 0.01, 0xa79d8c, 'rough');
      }
      if (close(c) || k % 2) quad(m, c - 0.13, c + 0.13, -1.3, 1.3, 0.13, 0.13, SLEEPER);
      if (k % 6 === 0) for (const d of [-1, 1]) if (t.free(...LINE.at(c, d * 2.6), 8.4, 0)) t.tuft(...LINE.at(c, d * 2.6), 0.5, 0.7, 3, [0x7a9a4e, 0x93a95a, 0xb9a65a, 0xe0b23a]);
    }
    if (first) for (const d of [-1, 1]) {
      const l = d * GAUGE;
      if (kind !== 'open') {
        quad(t.paint, a, e, l - 0.13, l + 0.13, 0.031, 0.031, 0x4a4038);
        quad(t.paint, a, e, l - 0.055, l + 0.055, 0.037, 0.037, STEEL);
      } else rail(a, e, l);
    }
    // --- clôture basse et continue entre les deux voies
    if (k % 3 === 0) {
      const f0 = Math.min(a + STEP * 3, LINE.length);
      const f = Face.on(m, LINE.at(a, RAIL_FENCE), LINE.at(f0, RAIL_FENCE), LINE.at(a, 0));
      const w = Math.hypot(LINE.at(f0, RAIL_FENCE)[0] - LINE.at(a, RAIL_FENCE)[0], LINE.at(f0, RAIL_FENCE)[1] - LINE.at(a, RAIL_FENCE)[1]);
      const back = new Face(m, f.p(0, 0, -0.02), f.t, f.n.clone().negate());
      for (const y of [0.42, 0.86]) for (const q of [f, back]) q.rect(0, w, y, y + 0.1, 0, IVORY);
      f.bar(0, 1.02, 0x3f7a4a, 0, 0.1);
    }
  }
  // bas-côté et friche au sud, hors de la piste
  for (let a = 0; a < LINE.length; a += 14) {
    const b = Math.min(a + 14, LINE.length);
    if (a + 14 > ride.s0 - 22 && a < ride.s1 + 26) continue;
    const deep = a > ride.s1 ? -42 : -9.5;
    quad(m, a, b, -3, deep, 0, 0, 0x7f9450, 'rough');
  }
}

/** Bouts de la voie des karts : le mur bas s'ouvre sur les rails, une barrière et un heurtoir fleuri ferment le passage. */
function* ends(t: Town, track: BuiltTrack, ride: Ride): Steps<void> {
  const m = t.mass;
  for (const [near, dir] of [[ride.s0, -1], [ride.s1, 1]] as const) {
    const runs = yield* wallSteps(t, (x, z) => {
      const [s, lat] = LINE.of(x, z);
      return Math.abs(lat) < 3.6 && Math.abs(s - near) < 45 && (s - near) * dir > 0;
    });
    const run = runs.sort((a, b) => b.length - a.length)[0];
    if (!run) continue;
    carveAlong(track, [run]);
    openBarrier(t, run);
    const s = LINE.of(...run[Math.floor(run.length / 2)])[0] + dir * 6.5;
    const f = Face.on(m, LINE.at(s, -1.7), LINE.at(s, 1.7), LINE.at(s - dir * 9, 0));
    m.keep(() => {
      // heurtoir : deux montants, traverse rouge et blanche, bac de fleurs
      for (const u of [0.75, 2.35]) f.block(u, u + 0.3, 0, 1.25, -0.5, 0, PAL.darkGrey, 'none', true);
      for (let k = 0; k < 6; k++) f.block(k * 0.57, k * 0.57 + 0.57, 0.8, 1.2, -0.05, 0.2, k % 2 ? 0xf3f2ee : 0xd1392f, 'none', true);
      f.block(0.1, 3.3, 0.1, 0.6, 0.35, 1.05, 0x8a6f4e, 'none', true);
      const c = f.p(1.7, 0.75, 0.7);
      for (const d of [-1.1, -0.35, 0.4, 1.1]) t.bush(c.x + f.t.x * d, 0.72, c.z + f.t.z * d, 0.45, 0.32, 0.4, [0xe06a9b, 0xf0b428, 0xf3f2ee, 0x6a8f42][Math.round(d + 1.1) % 4], 0);
    });
  }
  // au loin : fourrés de part et d'autre de la dernière courbe, elle s'y perd
  for (const [s0, d] of [[4, 1], [LINE.length - 4, -1]] as const)
    for (let k = 0; k < 9; k++) {
      const [x, z] = LINE.at(s0 + d * k * 7, k % 2 ? -8 - (k % 3) * 3 : 17);
      t.trees.push({ x, z, yaw: k, s: 1.5 });
    }
}

const top = (x: number, z: number): number => {
  const [u, l] = R.of(x, z);
  return u > 60 && u < 165 && l > 0 ? 1.1 : 2.7;
};

/** Talus boisé au nord, tout le long de la ligne ; friche et jardins au sud, côté quartier. */
function embankment(t: Town): void {
  const P = (s: number, lat: number, y: number): THREE.Vector3 => V(...at3(LINE.at(Math.min(s, LINE.length), lat), y));
  const ride = rideOf(t);
  let k = 0;
  for (let s = 0; s < LINE.length; s += 7, k++) {
    const h = (a: number): number => top(...LINE.at(Math.min(a, LINE.length), 16));
    const [ha, hb] = [h(s), h(s + 7)];
    const q = (l0: number, l1: number, a0: number, a1: number, b0: number, b1: number, c: number): void => t.mass.poly([P(s, l0, a0), P(s + 7, l0, b0), P(s + 7, l1, b1), P(s, l1, a1)], c, UP, 'rough');
    q(13.2, 19, 0, ha, 0, hb, k % 2 ? 0x6f8f45 : 0x67863f);
    q(19, 170, ha, ha, hb, hb, 0x7a9a4e);
    const low = ha < 2;
    const riding = s > ride.s0 - 40 && s < ride.s1 + 40;
    if (k % (s > ride.s0 - 60 && s < ride.s1 + 60 ? 2 : 4) === 0) {
      const [x, z] = LINE.at(s + 2, 15 + Math.sin(k * 2.3));
      t.bush(x, ha * 0.3 + 0.35, z, 1.3, 0.8, 1.2, k % 4 ? 0x5a7f38 : 0x4d7033, 0);
    }
    for (const [l, m] of [[21, 0], [29.5, 1]] as const) {
      if ((low && l > 20) || (m && !riding) || (k + m) % (riding ? 2 : 3)) continue;
      const [x, z] = LINE.at(s, l + 1.6 * Math.sin(k * 2.3 + l));
      t.trees.push({ x, z, y: ha - 0.2, yaw: k * 1.7, s: 0.95 + 0.4 * Math.abs(Math.sin(k * 1.3 + l)) });
    }
    // hors de la piste : haie au sud de la voie, trouée de loin en loin
    if (!riding && k % 3) {
      const [x, z] = LINE.at(s, -6.8);
      if (t.free(x, z, 10, 6)) t.bush(x, 0.8, z, 2.2, 1.2, 1.4, k % 2 ? 0x5a7f38 : 0x6d8f42, 0);
    }
  }
  t.flat([R.at(-128, -9.4), R.at(42, -9.4), R.at(42, -44), R.at(-128, -44)], -0.045, 0x7f9450, t.mass);
  t.flat([R.at(134, -9.4), R.at(232, -9.4), R.at(232, -40), R.at(134, -40)], -0.045, 0x7f9450, t.mass);
  // côté quartier : arbustes et clôture de jardin, hors chantier
  for (let u = -5; u < 232; u += 7) {
    if (u > 38 && u < 138) continue;
    const [x, z] = R.at(u, -12 - (u % 3));
    if (t.free(x, z, 10, 6)) t.bush(x, 0.8, z, 1.8, 1.3, 1.5, u % 2 ? 0x5a7f38 : 0x6d8f42, 0);
  }
  for (const [a, b] of [[4, 38], [138, 226]] as const) fence(t, R.at(a, -14.5), R.at(b, -14.5), R.at(a, 0), 1.9, 0x8a6f4e);
  for (let i = 0; i + 1 < 4; i++) {
    const [a, b] = [RAIL[i + 1], RAIL[i + 2]];
    const n: P2 = [-(b[1] - a[1]), b[0] - a[0]];
    const l = Math.hypot(...n);
    const off = (q: P2): P2 => [q[0] - (n[0] / l) * 14.5, q[1] - (n[1] / l) * 14.5];
    fence(t, off(a), off(b), a, 1.9, i % 2 ? 0x9a7f5c : 0x8a6f4e);
  }
  for (let k2 = 0; k2 < 12; k2++) {
    const [x, z] = R.at(146 + k2 * 11, -22 - (k2 % 3) * 4);
    if (t.free(x, z, 14, 8)) t.trees.push({ x, z, yaw: k2, s: 0.9 + 0.1 * (k2 % 4) });
  }
}

/** Palissade de planches. */
function fence(t: Town, a: P2, b: P2, to: P2, h: number, color: number): void {
  const f = Face.on(t.mass, a, b, to);
  const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.ceil(w / 3);
  for (let k = 0; k < n; k++) f.block((k * w) / n, ((k + 0.97) * w) / n, 0, h + 0.12 * Math.sin(k * 2.7), -0.08, 0, k % 3 ? color : 0x7a6145, 'none', true);
}

/** Serres : trois nefs vitrées à charpente claire, plantes derrière les vitres. */
function glasshouses(t: Town): void {
  const m = t.mass;
  for (const [u0, len, l0, w, h] of [[72, 32, 22, 11, 4.2], [108, 22, 23, 15, 6.4], [134, 26, 22, 11, 4.2]] as const) {
    const y = 1.1;
    const c = (u: number, l: number, yy: number): THREE.Vector3 => V(...at3(R.at(u, l), yy));
    const ridge = h + w * 0.32;
    const f = Face.on(m, R.at(u0, l0), R.at(u0 + len, l0), R.at(u0, 0));
    f.rect(0, len, 0, y + 0.8, 0, PAL.cream, 'brick');
    f.rect(0, len, y + 0.8, y + h, 0, 0xa9d3cf);
    for (let k = 0; k * 2 < len - 1; k++) {
      f.rect(k * 2 + 0.35, k * 2 + 1.7, y + 0.8, y + 1.6 + 1.7 * Math.abs(Math.sin(k * 1.9 + u0)), 0.02, k % 2 ? 0x4f8f4a : 0x6faa55);
      f.block(k * 2 - 0.07, k * 2 + 0.07, y + 0.8, y + h, 0, 0.1, IVORY);
    }
    f.block(0, len, y + h - 0.1, y + h + 0.15, 0, 0.2, IVORY);
    const mid = l0 + w / 2;
    m.poly([c(u0, l0, y + h), c(u0 + len, l0, y + h), c(u0 + len, mid, y + ridge), c(u0, mid, y + ridge)], 0xc3e2df, UP);
    m.poly([c(u0, l0 + w, y + h), c(u0 + len, l0 + w, y + h), c(u0 + len, mid, y + ridge), c(u0, mid, y + ridge)], 0xb4d8d5, UP);
    for (let k = 0; k <= len / 4; k++) m.tube(c(u0 + k * 4, l0, y + h + 0.06), c(u0 + k * 4, mid, y + ridge + 0.06), 0.07, IVORY, 4);
    m.tube(c(u0, mid, y + ridge), c(u0 + len, mid, y + ridge), 0.12, IVORY, 4);
    for (const u of [u0, u0 + len]) {
      const g = Face.on(m, R.at(u, l0), R.at(u, l0 + w), R.at(u === u0 ? u0 - 9 : u0 + len + 9, l0));
      g.shape([[0, 0], [w, 0], [w, y + h], [w / 2, y + ridge], [0, y + h]], 0, 0xa9d3cf);
      for (const x of [0, w / 4, w / 2, (3 * w) / 4, w]) g.block(x - 0.07, x + 0.07, 0, y + h + (w / 2 - Math.abs(x - w / 2)) * 0.64, 0, 0.08, IVORY);
    }
  }
  // planches de fleurs devant les vitrages
  for (let k = 0; k < 14; k++) t.tuft(...R.at(74 + k * 6.4, 20.4), 1.1, 0.8, 7, [0xe06a9b, 0xf0b428, 0x8a5fc0, 0x6a8f42, 0xf3f2ee], 1.05);
}

/** Petit chantier : palissade, dalle, poteaux, un étage de béton, tas de sable, cabanes, grue rouge et blanche. */
function site(t: Town, art: Murals): void {
  const m = t.mass;
  const f = Face.on(m, R.at(42, -14.5), R.at(134, -14.5), R.at(42, 0));
  for (let k = 0; k < 38; k++) f.block(k * 2.42, k * 2.42 + 2.38, 0, 2, -0.08, 0, k % 2 ? 0xe9e7df : 0x3f86ab, 'none', true);
  for (const u of [16, 62]) art.wall('chantier', f.p(u, 1.15, 0.06), f.n, 5.2, 1.3);
  t.flat([R.at(42, -15), R.at(134, -15), R.at(134, -48), R.at(42, -48)], -0.02, 0xa58d6c, m);
  const slab = (u0: number, u1: number, l0: number, l1: number, y0: number, y1: number, c: number): void => t.prism([R.at(u0, l0), R.at(u1, l0), R.at(u1, l1), R.at(u0, l1)], y0, y1, c, 'none', 0xc9c7c0);
  for (const [y, u1] of [[0, 128], [3.4, 128], [6.8, 112]] as const) {
    slab(92, u1, -36, -20, y, y + 0.35, 0xb9b7b0);
    if (y < 6) for (let u = 92.4; u < u1; u += 5.8) for (const l of [-20.4, -28, -35.6]) t.box(...at3(R.at(u, l), y + 1.85), 0.45, 3.1, 0.45, R.yaw, 0xaaa8a1);
  }
  for (let u = 92; u <= 112; u += 2.5) m.tube(V(...at3(R.at(u, -20.2), 7.1)), V(...at3(R.at(u, -20.2), 8.2)), 0.04, 0xd98a2b, 4);
  m.tube(V(...at3(R.at(92, -20.2), 8.1)), V(...at3(R.at(112, -20.2), 8.1)), 0.05, 0xd98a2b, 4);
  for (let k = 0; k < 7; k++) m.tube(V(...at3(R.at(114 + k * 2, -24), 7.1)), V(...at3(R.at(114 + k * 2, -24), 8.4)), 0.05, 0x9a5a3a, 4);
  // cabanes empilées et tas de sable
  for (const [u, y, c] of [[50, 0, 0xf3f2ee], [50, 2.6, 0x3f86ab], [57, 0, 0xf0b428]] as const) {
    slab(u, u + 6, -22, -19.4, y, y + 2.5, c);
    const g = Face.on(m, R.at(u, -19.4), R.at(u + 6, -19.4), R.at(u, 0));
    g.rect(0.6, 2.2, y + 1, y + 2, 0.04, PAL.glass);
    g.rect(3.6, 4.6, y + 0.1, y + 2.1, 0.04, PAL.darkGrey);
  }
  for (const [u, l, r] of [[68, -30, 4], [73, -33, 3]] as const) m.add(new THREE.ConeGeometry(r, r * 0.6, 9), new THREE.Matrix4().setPosition(...at3(R.at(u, l), r * 0.3)), 0xd9b679);
  m.keep(() => crane(t, R.at(80, -27)));
}

/** Grue à tour : mât et flèche en treillis, tronçons rouges et blancs. */
function crane(t: Town, [x, z]: P2): void {
  const m = t.mass;
  const H = 34;
  const truss = (a: THREE.Vector3, b: THREE.Vector3, w: number, n: number): void => {
    const d = b.clone().sub(a);
    const side = Math.abs(d.y) > 1 ? V(1, 0, 0) : V(-d.z, 0, d.x).normalize();
    const other = Math.abs(d.y) > 1 ? V(0, 0, 1) : V(0, 1, 0);
    for (let k = 0; k < n; k++) {
      const c = k % 2 ? IVORY : 0xd1392f;
      const p = a.clone().addScaledVector(d, k / n);
      const q = a.clone().addScaledVector(d, (k + 1) / n);
      const at = (o: THREE.Vector3, i: number, j: number): THREE.Vector3 => o.clone().addScaledVector(side, i * w).addScaledVector(other, j * w);
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) m.tube(at(p, i, j), at(q, i, j), 0.11, c, 4);
      for (const s of [-1, 1]) {
        m.tube(at(p, -1, s), at(q, 1, s), 0.06, c, 3);
        m.tube(at(p, s, -1), at(q, s, 1), 0.06, c, 3);
      }
    }
  };
  t.box(x, 0.5, z, 4.4, 1, 4.4, 0, 0xb9b7b0);
  truss(V(x, 1, z), V(x, H, z), 0.8, 11);
  const dir = V(R.d[0], 0, R.d[1]);
  const o = V(x, H, z);
  truss(o.clone().addScaledVector(dir, -10), o.clone().addScaledVector(dir, 30), 0.55, 13);
  m.tube(o, V(x, H + 6, z), 0.25, 0xd1392f, 4);
  for (const k of [-9, 14, 26]) m.tube(V(x, H + 6, z), o.clone().addScaledVector(dir, k).setY(H + 0.5), 0.06, PAL.darkGrey, 3);
  const cw = o.clone().addScaledVector(dir, -8.5);
  t.box(cw.x, H - 1.4, cw.z, 2.2, 2.4, 2.2, R.yaw, 0x8f938f);
  t.box(x + 1.3, H - 1.2, z + 0.6, 1.5, 2, 1.8, R.yaw, 0xf0b428);
  const hook = o.clone().addScaledVector(dir, 18);
  m.tube(hook, V(hook.x, 13, hook.z), 0.05, PAL.black, 3);
  t.box(hook.x, 12.4, hook.z, 3.4, 0.5, 1.2, R.yaw, 0xc9a26a);
}

/**
 * Deux passages à niveau : barrières levées, croix de Saint-André, bande d'arrêt, feux rouges doubles (le maillage rendu
 * les allume à l'approche du train). Guirlandes de fanions au-dessus de la voie.
 */
function signals(t: Town, ride: Ride): THREE.Mesh {
  const m = t.mass;
  const p = along(t);
  const s = t.spline;
  const idx = (q: P2): number => Math.round(tAt(q) * s.n);
  const lit: THREE.Vector3[][] = [[], []];
  for (const [i, d0] of [[ride.east, 1], [ride.west, -1]] as const) {
    // bande d'arrêt, chevrons d'approche
    const k0 = i - d0 * Math.round(1.5 / s.ds);
    const w = Math.max(1, Math.round(0.45 / s.ds));
    t.paint.poly([p(k0, -5.4, 0.04), p(k0 + w, -5.4, 0.04), p(k0 + w, 5.4, 0.04), p(k0, 5.4, 0.04)], PAL.paint, UP);
    m.keep(() => {
      for (const d of [-1, 1]) {
        const c = p(i, d * 8.1, 0);
        const run = V(s.tx[i], 0, s.tz[i]);
        const side = V(-s.tz[i], 0, s.tx[i]);
        // coffre et lisse levée
        t.box(c.x, 0.55, c.z, 0.5, 1.1, 0.5, Math.atan2(run.x, run.z), 0xd9d6cc);
        const tip = p(i, d * 9.2, 6.6);
        for (let k = 0; k < 6; k++) m.tube(c.clone().setY(1).lerp(tip, k / 6), c.clone().setY(1).lerp(tip, (k + 1) / 6), 0.1, k % 2 ? IVORY : 0xd1392f, 4);
        // mât : croix, deux feux, vus des deux côtés
        const q = p(i - d0 * Math.round(2.4 / s.ds), d * 8.3, 0);
        m.tube(q, q.clone().setY(3.9), 0.08, IVORY, 5);
        for (const e of [-1, 1]) {
          const n = run.clone().multiplyScalar(e);
          const f = new Face(m, q.clone().addScaledVector(n, 0.12), side, n);
          for (const z of [-1, 1]) {
            f.shape([[-0.85, 3.45 - z * 0.42 - 0.12], [-0.85, 3.45 - z * 0.42 + 0.12], [0.85, 3.45 + z * 0.42 + 0.12], [0.85, 3.45 + z * 0.42 - 0.12]], 0.02 * (z + 1), 0xf6f4ee);
            f.shape([[-0.85, 3.45 - z * 0.42 - 0.12], [-0.85, 3.45 - z * 0.42 + 0.12], [-0.5, 3.45 - z * 0.25 + 0.12], [-0.5, 3.45 - z * 0.25 - 0.12]], 0.02 * (z + 1) + 0.01, 0xd1392f);
            f.shape([[0.5, 3.45 + z * 0.25 - 0.12], [0.5, 3.45 + z * 0.25 + 0.12], [0.85, 3.45 + z * 0.42 + 0.12], [0.85, 3.45 + z * 0.42 - 0.12]], 0.02 * (z + 1) + 0.01, 0xd1392f);
          }
          f.rect(-0.75, 0.75, 2.05, 2.75, 0.03, 0x1d2024);
          for (const [g, u] of [[0, -0.38], [1, 0.38]] as const) {
            const ring = (r: number, z: number): THREE.Vector3[] => Array.from({ length: 10 }, (_, k) => f.p(u + r * Math.cos((k * Math.PI) / 5), 2.4 + r * Math.sin((k * Math.PI) / 5), z));
            m.poly(ring(0.25, 0.05), 0x5a2422, n);
            const lamp = ring(0.27, 0.08);
            const mid = f.p(u, 2.4, 0.08);
            for (let k = 0; k < 10; k++) {
              const [a, b] = [lamp[k], lamp[(k + 1) % 10]];
              const right = b.clone().sub(a).cross(mid.clone().sub(a)).dot(n) > 0;
              lit[g].push(mid, right ? a : b, right ? b : a);
            }
          }
        }
      }
    });
  }
  const geo = new THREE.BufferGeometry().setFromPoints([...lit[0], ...lit[1]]);
  const lamps = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xff2a1c }));
  lamps.name = 'caventou:feux';
  lamps.frustumCulled = false;
  lamps.visible = false;
  // fanions : bien au-dessus des karts
  const COL = [0xd1392f, 0xf0b428, 0x3f86ab, 0x3f9d6d, 0xe79ab8];
  for (const q of [[250, 0.5], [178, -30], [128, -50], [20, -93]] as const) {
    const i = idx(q);
    const [a, b] = [p(i, -7.9, 0), p(i, 7.9, 0)];
    for (const c of [a, b]) m.tube(c, c.clone().setY(7.6), 0.09, IVORY, 5);
    const at = (k: number): THREE.Vector3 => a.clone().lerp(b, k).setY(7.5 - 1.3 * 4 * k * (1 - k));
    for (let k = 0; k < 14; k++) {
      const [u, v] = [at(k / 14), at((k + 1) / 14)];
      m.tube(u, v, 0.02, PAL.darkGrey, 3);
      const mid = u.clone().lerp(v, 0.5).add(V(0, -0.75, 0));
      const n = V(s.tx[i], 0, s.tz[i]);
      for (const d of [-1, 1]) m.poly([u.clone().lerp(v, 0.15), u.clone().lerp(v, 0.85), mid], COL[k % 5], n.clone().multiplyScalar(d));
    }
  }
  return lamps;
}

/** Voie de service, à l'ouest de la résidence : grillage, friche d'herbes hautes, buissons. */
function service(t: Town): void {
  const m = t.mass;
  const w = Face.on(m, [-100.5, -112], [-100.5, -50], [-90, -60]);
  for (const y of [0.1, 0.95, 1.8]) w.block(0, 62, y, y + 0.06, -0.03, 0.03, 0x8f979c, 'none', true);
  for (let k = 0; k <= 41; k++) w.bar(k * 1.5 - 0.025, k % 2 ? 1.85 : 2, 0x8f979c);
  t.flat([[-99, -112], [-99, -50], [-150, -56], [-150, -112]], -0.02, 0x8fa054, m);
  for (let k = 0; k < 26; k++) t.tuft(-103 - (k % 4) * 3.4, -108 + k * 2.1, 1.6, 1.3, 9, [0xa9a55a, 0x8a9a4e, 0xc0ae66, 0x6f8a40]);
  for (let k = 0; k < 7; k++) t.bush(-118 - (k % 3) * 5, 1.1, -108 + k * 7.6, 2.6, 1.8, 2.2, k % 2 ? 0x5a7f38 : 0x6d8f42, 0);
  for (let k = 0; k < 5; k++) t.trees.push({ x: -126 - (k % 2) * 6, z: -106 + k * 11, yaw: k, s: 1.2 });
}

/** Résidence : plots gris clair de quatre niveaux, volumes brun cuivré à panneaux dorés, portail blanc, grille noire. */
function residence(t: Town): void {
  const m = t.mass;
  t.flat([[-80, -104], [-80, -27], [22, -5], [22, -74]], -0.03, PAL.grass, m);
  const box = (u: number, l: number, w: number, d: number, h: number, c: number, copper: boolean): void => {
    const poly = [A.at(u, l), A.at(u + w, l), A.at(u + w, l + d), A.at(u, l + d)];
    if (poly.some(([x, z]) => !t.free(x, z, 9.6, 6))) return;
    t.prism(poly, 0, h, c, 'none', 0x9b9c98);
    const mid = A.at(u + w / 2, l + d / 2);
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % 4];
      const f = Face.on(m, a, b, [a[0] + b[0] - mid[0], a[1] + b[1] - mid[1]]);
      const W = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (i === 0) return; // dos des immeubles, jamais vu
      const n = Math.round(W / 3.1);
      for (let y = 0.8; y + 2 < h; y += 3)
        for (let k = 0; k < n; k++) {
          const x = (k * W) / n + 0.55;
          if (copper && (k + Math.round(y)) % 2) {
            f.rect(x - 0.2, x + 1.9, y - 0.5, y + 1.9, 0.04, 0xc9a04a);
            for (let j = 0; j < 3; j++) f.rect(x + 0.05 + j * 0.65, x + 0.25 + j * 0.65, y - 0.4, y + 1.8, 0.05, 0x8a6a30);
          } else {
            f.rect(x, x + 1.6, y, y + 1.6, 0.04, PAL.glass);
            if (!copper && k % 3 === 1 && y > 3) {
              f.block(x - 0.3, x + 1.9, y - 0.55, y - 0.4, 0, 1.1, 0xd7d6cf);
              f.block(x - 0.3, x + 1.9, y - 0.4, y + 0.5, 1.02, 1.1, 0x8f979c, 'none', true);
            }
          }
        }
      f.block(0, W, h - 0.05, h + 0.35, -0.2, 0.1, copper ? 0x5a4030 : 0xb9bcbe, 'none', true);
    });
  };
  const COPPER = 0x7a5238;
  for (const [u, l, w, d, h, c] of [[-66, -30, 13, 13, 12.4, 0], [-49, -32, 11, 12, 9.4, 1], [-34, -30, 13, 13, 12.4, 0], [-17, -32, 11, 12, 9.4, 1], [-2, -30, 11, 12, 12.4, 0], [-60, -54, 12, 13, 12.4, 0], [-42, -56, 12, 12, 9.4, 1], [-24, -54, 13, 13, 12.4, 0], [-5, -55, 12, 12, 9.4, 1]] as const)
    box(u, l, w, d, h, c ? COPPER : 0xd3d5d4, c === 1);
  // grille noire sur Abélard, portail blanc
  const f = A.face(m, -72, 6, -10.6);
  for (const [a, b] of [[0, 30], [36, 78]] as const) {
    for (const y of [0.15, 1.35]) f.block(a, b, y, y + 0.07, -0.03, 0.03, PAL.black, 'none', true);
    for (let x = a; x <= b; x += 0.5) {
      const q = f.p(x, 0);
      if (t.free(q.x, q.z, 9, 5)) f.bar(x - 0.02, 1.6, PAL.black);
    }
  }
  for (const x of [30.2, 35.4]) f.block(x, x + 0.4, 0, 2.1, -0.25, 0.1, PAL.white, 'none', true);
  for (let x = 30.8; x < 35.3; x += 0.4) f.block(x, x + 0.2, 0.15, 1.7, -0.05, 0, PAL.white, 'none', true);
  for (let k = 0; k < 9; k++) {
    const q = A.at(-68 + k * 8.4, -13.6);
    if (k !== 4 && t.free(q[0], q[1], 10, 6)) t.bush(q[0], 0.6, q[1], 1.9, 0.85, 1, k % 2 ? 0x4f7a34 : 0x5d8a38, 0);
  }
  for (const [x, z] of [[-76, -88], [-60, -96], [-34, -92], [-10, -84], [8, -72], [-77, -50]] as const) if (t.free(x, z, 11, 6)) t.trees.push({ x, z, yaw: x, s: 1.1 });
}
