/**
 * Caventou : continuité des rues Berthelot et Abélard. À chaque croisement, le mur bas de la piste s'ouvre sur la rue qui
 * continue ; des barrières basses à claire-voie suivent la limite et l'expliquent. Hors de la piste, la rue garde sa
 * chaussée, ses trottoirs, son stationnement et ses façades, dans le même axe, jusqu'à se fondre au loin.
 */
import * as THREE from 'three';
import { runSteps, type Steps } from '../../../core/steps';
import { mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { carveWalls } from '../../shortcutHints';
import { Face, PAL, UP } from './kit';
import { CROSSINGS, FACADE, STREET_ENDS, WALL_HALF_WIDTH, type P2 } from './layout';
import { inSquare } from './streets';
import { STREET, type Axis, type Town } from './town';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Limite extérieure du mur de piste, point par point, là où `keep` l'accepte. `n` : normale vers l'extérieur. */
export function wallLine(t: Town, keep: (x: number, z: number, nx: number, nz: number) => boolean, lat = WALL_HALF_WIDTH + 0.25): P2[][] {
  return runSteps(wallSteps(t, keep, lat));
}

/** `wallLine`, par étapes. */
export function* wallSteps(t: Town, keep: (x: number, z: number, nx: number, nz: number) => boolean, lat = WALL_HALF_WIDTH + 0.25): Steps<P2[][]> {
  const s = t.spline;
  const step = Math.max(1, Math.round(1.1 / s.ds));
  const runs: P2[][] = [];
  for (const side of [-1, 1]) {
    let run: P2[] = [];
    for (let i = 0; i <= s.n; i += step) {
      if (i % (step * 128) === step * 127) yield;
      const k = i % s.n;
      const [nx, nz] = [-s.tz[k] * side, s.tx[k] * side];
      const [x, z] = [s.px[k] + nx * lat, s.pz[k] + nz * lat];
      if (keep(x, z, nx, nz)) run.push([x, z]);
      else if (run.length) {
        if (run.length > 2) runs.push(run);
        run = [];
      }
    }
    if (run.length > 2) runs.push(run);
  }
  return runs;
}

/** Barrière basse à claire-voie rouge et blanche, le long d'une ligne : on voit la rue (ou les rails) par-dessus et au travers. */
export function openBarrier(t: Town, line: readonly P2[], colors: readonly [number, number] = [0xd1392f, 0xf3f2ee]): void {
  t.mass.keep(() => {
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i], line[i + 1]];
      const f = Face.on(t.mass, a, b, [a[0] + b[1] - a[1], a[1] - b[0] + a[0]]);
      const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const back = new Face(t.mass, f.p(0, 0, -0.03), f.t, f.n.clone().negate());
      for (const [k, q] of [f, back].entries()) {
        q.rect(0, w, 0.74, 0.92, 0, colors[i % 2]);
        q.rect(0, w, 0.4, 0.52, 0, colors[(i + 1) % 2]);
        if (i % 2 === 0) q.rect(-0.05, 0.05, 0, 0.98, 0.02 * (k + 1), PAL.grey);
      }
      if (i % 4 === 0) f.block(-0.05, 0.05, 0, 0.08, -0.3, 0.3, PAL.darkGrey, 'none', true);
    }
  });
}

/** Ouvre le mur bas le long des lignes ; à appeler avant l'installation du raccourci. */
export function carveAlong(track: BuiltTrack, runs: readonly P2[][]): void {
  carveWalls(track, runs.flat().map(([x, z]) => V(x, 0, z)), 1.15);
}

export interface Mouth {
  where: string;
  street: (typeof CROSSINGS)[number]['street'];
  dir: 1 | -1;
  line: P2[];
}

/** Lignes de barrière des bouches de rue. */
export function mouths(t: Town): Mouth[] {
  return CROSSINGS.map((c) => {
    const ax = STREET[c.street];
    const [cx, cz] = ax.at(c.u);
    const runs = wallLine(t, (x, z, nx, nz) => {
      const [u, l] = ax.of(x, z);
      return Math.hypot(x - cx, z - cz) < 30 && Math.abs(l) < 6.95 && (u - c.u) * c.dir > -22 && (nx * ax.d[0] + nz * ax.d[1]) * c.dir > 0.3;
    });
    // la plus proche du carrefour
    const near = (r: readonly P2[]): number => Math.min(...r.map(([x, z]) => Math.hypot(x - cx, z - cz)));
    return { where: c.where, street: c.street, dir: c.dir, line: runs.sort((a, b) => near(a) - near(b))[0] ?? [] };
  });
}

export function buildCrossings(t: Town, track: BuiltTrack): void {
  for (const m of mouths(t)) {
    carveAlong(track, [m.line]);
    openBarrier(t, m.line);
    // quelques adultes sur les trottoirs, de part et d'autre : la chaussée reste dégagée
    const ax = STREET[m.street];
    if (!m.line.length) continue;
    const u = m.line.reduce((k, [x, z]) => k + ax.of(x, z)[0] / m.line.length, 0);
    for (const [du, l] of [[3, -9.8], [5.4, 9.9]] as const) {
      const [x, z] = ax.at(u + du * m.dir, l);
      if (t.free(x, z, 8.6, 6) && !inSquare(x, z)) t.people.push({ x, z, yaw: Math.atan2(-ax.d[0] * m.dir, -ax.d[1] * m.dir) });
    }
  }
  const { berthelotW: W, berthelotE: E, berthelotFar: B, abelard: A } = STREET;
  const end = STREET_ENDS;
  bed(t, W, end.berthelotW, 46);
  bed(t, E, 0, 75);
  bed(t, B, 128, end.berthelotFar);
  bed(t, A, end.abelardW, -84);
  bed(t, A, 4, 46);
  bed(t, A, 143, end.abelardE);
  // façades au-delà des maisons détaillées, des deux côtés
  farRow(t, W, -FACADE, -52, end.berthelotW, 1, false);
  farRow(t, W, FACADE, -114, end.berthelotW, 2, false);
  farRow(t, B, -FACADE - 2, 236, end.berthelotFar, 3, true);
  farRow(t, B, FACADE, 236, end.berthelotFar, 4, true);
  farRow(t, A, -FACADE, 176, 292, 5, false);
  farRow(t, A, FACADE, 180, 292, 6, false);
  farRow(t, A, -FACADE, 368, end.abelardE, 7, true);
  farRow(t, A, FACADE, 368, end.abelardE, 8, false);
  farRow(t, A, -FACADE, -113, end.abelardW, 9, true);
  farRow(t, A, FACADE, -113, end.abelardW, 10, false);
  for (const [ax, u, s] of [[W, end.berthelotW, -1], [B, end.berthelotFar, 1], [A, end.abelardW, -1], [A, end.abelardE, 1]] as const) vanish(t, ax, u, s);
}

/** Trottoirs, bordures, pointillés de stationnement et voitures d'un tronçon hors piste. */
function bed(t: Town, ax: Axis, u0: number, u1: number): void {
  const clear = (u: number, l: number, r: number): boolean => t.free(...ax.at(u, l), r, 6) && !inSquare(...ax.at(u, l));
  for (const s of [-1, 1]) {
    for (let u = u0; u < u1; u += 3) {
      if (![u, u + 3].every((k) => clear(k, s * 9.6, 9.5))) continue;
      const q = (l0: number, l1: number, y0: number, y1: number, c: number): void =>
        t.mass.poly([V3(ax.at(u, s * l0), y0), V3(ax.at(u + 3, s * l0), y0), V3(ax.at(u + 3, s * l1), y1), V3(ax.at(u, s * l1), y1)], c, UP, 'rough');
      q(9.5, 10.9, 0.12, 0.12, PAL.sidewalk);
      q(9.33, 9.5, -0.02, 0.12, PAL.kerb);
    }
    for (let u = Math.ceil(u0 / 2.2) * 2.2; u < u1; u += 2.2) if (clear(u, s * 5.8, 8.4)) t.mark(ax, u, u + 1.1, s * 5.75, s * 5.85);
  }
}

const V3 = (p: P2, y: number): THREE.Vector3 => V(p[0], y, p[1]);

const TOWN = [0x8c4b3d, 0xa8483a, 0x9c5746, 0xdcd8cd, 0x7a4135, 0xb5674c, 0xc7a970, 0x95513f, 0xcf8272, 0x84604f, 0xe6e3dc, 0x8e3b31];
const LOW = [0xc9857a, 0xd4d6d6, 0xf0eeea, 0xd8c9a6, 0xb87a6c, 0xbfc1c0, 0xe3d6b8, 0xc4a58f];

/** Maisons simples, toutes différentes, vues de loin : volumes, toits, baies. `u1` peut être avant `u0`. */
export function farRow(t: Town, ax: Axis, lat: number, u0: number, u1: number, seed: number, low: boolean): void {
  const rnd = mulberry32(8800 + seed);
  const dir = Math.sign(u1 - u0);
  const L = Math.abs(u1 - u0);
  let last = -1;
  t.mass.keep(() => {
    for (let u = 0; u < L - 4; ) {
      const w = 4.9 + rnd() * (low ? 2.6 : 2);
      const gap = low && rnd() < 0.22 ? 2 + rnd() * 2 : 0;
      const [a, b] = [u0 + dir * u, u0 + dir * (u + w)];
      const f = ax.face(t.mass, Math.min(a, b), Math.max(a, b), lat);
      u += w + gap;
      const pal = low ? LOW : TOWN;
      let k = Math.floor(rnd() * pal.length);
      if (k === last) k = (k + 1) % pal.length;
      last = k;
      const H = low ? 5.1 + rnd() * 0.6 : 6.4 + rnd() * 1.4 + (rnd() < 0.16 ? 2.6 : 0);
      const [r, big, roof] = [rnd(), rnd() < 0.5, rnd()];
      if (!t.fits(f, 0, w, 8)) continue;
      const c = pal[k];
      const dark = new THREE.Color(c).multiplyScalar(0.84).getHex();
      const brick = low || r < 0.7;
      f.rect(0, w, 0, H, 0, c, brick ? 'brick' : 'none');
      const peak = H + (low ? 1.5 : 2.6);
      for (const S of [f.side(0, -1), f.side(w, 1)]) S.shape([[0, 0], [8, 0], [8, H], [4, peak], [0, H]], 0, dark, 'brick');
      const tiles = [PAL.tileRed, PAL.tileBrown, PAL.slate][Math.floor(roof * 3)];
      t.mass.poly([f.p(0, H, 0.2), f.p(w, H, 0.2), f.p(w, peak, -4), f.p(0, peak, -4)], tiles, UP, 'tile');
      const trim = [PAL.white, PAL.cream, 0xb9b2a5][Math.floor(r * 3)];
      const du = big ? w - 1.5 : 0.5;
      const wu = big ? 0.6 : 1.9;
      const ww = w - 2.6;
      const win = (x: number, y: number, a2: number, h: number): void => {
        f.rect(x - 0.14, x + a2 + 0.14, y - 0.14, y + h + 0.2, 0.03, trim);
        f.rect(x, x + a2, y, y + h, 0.05, rnd() < 0.3 ? PAL.shutter : PAL.glass);
      };
      win(wu, 1, ww, 1.5);
      f.rect(du, du + 1, 0, 2.3, 0.04, [0x5b3b2a, 0xf0efe9, 0x2f3a3f, 0x3f6a58][Math.floor(rnd() * 4)]);
      for (let y = 3.5; y + 2 < H + 0.7; y += 2.8) {
        win(wu + 0.1, y, ww - 0.2, 1.5);
        win(du + 0.05, y, 0.9, 1.5);
      }
      if (!low && rnd() < 0.5) f.block(w * 0.36, w * 0.36 + 1.4, H + 0.2, H + 1.7, -1.6, 0, trim);
      if (low && rnd() < 0.7) f.block(0.2, w - 1.8, 0, 1, 1.2, 1.9, rnd() < 0.5 ? 0x4f7a34 : 0x5d8a38, 'rough', true);
      if (rnd() < 0.6) f.block(w - 0.8, w - 0.1, peak - 0.8, peak + 0.8, -4.4, -3.7, 0x7a4d3c, 'none', true);
    }
  });
}

/** Bout lointain d'une rue : elle bute sur un square planté, dans la brume. */
function vanish(t: Town, ax: Axis, u: number, s: number): void {
  const at = (du: number, l: number): P2 => ax.at(u + s * du, l);
  t.mass.keep(() => {
    t.flat([at(8, -26), at(8, 26), at(46, 26), at(46, -26)], -0.03, PAL.grass, t.mass);
    for (const [du, l, r] of [[14, -13, 5], [18, -2, 6], [13, 9, 5], [20, 18, 6], [22, -22, 6], [30, 6, 7]] as const) {
      const [x, z] = at(du, l);
      t.mass.tube(V(x, 0, z), V(x, r * 0.7, z), 0.35, 0x6b5240, 5);
      t.bush(x, r * 1.05, z, r * 0.8, r * 0.72, r * 0.8, l > 0 ? 0x5f8440 : 0x557a3c, 0);
    }
  });
}
