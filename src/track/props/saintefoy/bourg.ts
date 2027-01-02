/**
 * Sainte-Foy-lès-Lyon : contexte de pose partagé. Relief (grille de triangles qui épouse la piste), pose d'objets et de sols
 * drapés dessus, emprises déjà bâties.
 */
import * as THREE from 'three';
import type { Steps } from '../../../core/steps';
import type { TrackSpline } from '../../TrackBuilder';
import { Face, Mass, UP, type Skin } from '../caventou/kit';
import { BOIS, BOIS_AXE, LANE, lanePath, real, tAt, WALL_HALF_WIDTH, type P2 } from './layout';
import { STREETS, type Box } from './plan';

export interface Spot {
  x: number;
  z: number;
  y?: number;
  yaw?: number;
  s?: number;
  sy?: number;
  color?: number;
}

const segDist = (x: number, z: number, a: P2, b: P2): number => {
  const [ex, ez] = [b[0] - a[0], b[1] - a[1]];
  const f = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(a[0] + ex * f - x, a[1] + ez * f - z);
};
export const toPath = (x: number, z: number, path: readonly P2[]): number => {
  let d = Infinity;
  for (let i = 0; i + 1 < path.length; i++) d = Math.min(d, segDist(x, z, path[i], path[i + 1]));
  return d;
};
export const inside = (x: number, z: number, poly: readonly P2[]): boolean => {
  let on = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i], poly[j]];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) on = !on;
  }
  return on;
};
/** Coins d'un rectangle orienté, agrandi de `g`. */
export const corners = ([x, z, w, d, t]: Box, g = 0): P2[] => {
  const [c, s] = [Math.cos(t), Math.sin(t)];
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => [x + a * (w / 2 + g) * c - b * (d / 2 + g) * s, z + a * (w / 2 + g) * s + b * (d / 2 + g) * c] as const);
};

/** Côté d'une maille (m), emprise de la grille fine, et distance à la piste au-delà de laquelle le relief n'est qu'ébauché. */
const CELL = 8;
const X0 = -656;
const Z0 = -440;
const NX = 116;
const NZ = 102;
const REACH = 78;
const REACH_BOIS = 34;
/** Le relief passe ce qu'il faut sous la chaussée (m). */
const SINK = 0.16;

/** Altitudes de loin, relevées : plateau du domaine, vallon à l'ouest, creux au sud, replat du nord. */
const ANCHORS: readonly (readonly [number, number, number])[] = (
  [
    [-300, -20, -3], [-240, -60, -1.8], [-250, 20, -1.6], [-200, 60, -1], [-120, 40, 0], [-60, 0, 0], [-60, 90, 0.4], [-130, 110, 0], [-150, -20, 0], [-190, 150, -1.5], [-300, 90, -7], [-400, -120, -4], [-330, -250, -5], [-440, -200, -7], [-440, -110, -8], [-480, -40, -17],
    [-460, 40, -27], [-470, 130, -28], [-400, 180, -24], [-330, 220, -16], [-240, 260, -8], [-170, 320, -4], [-60, 380, -2], [120, 320, 1], [220, 150, 1], [210, 20, 0],
    [100, -40, -2], [0, -130, -7], [-130, -230, -11], [-240, -320, -9], [-420, -330, -11], [-620, -100, -30], [-620, 200, -32], [-500, -420, -18], [0, -400, -20], [300, -300, -12],
    [420, 200, 2], [200, 600, -4], [-300, 600, -18], [-900, 0, -34], [700, 0, -6],
  ] as const
).map(([e, n, y]) => [e * 1.1, -n * 1.1, y] as const);
/**
 * Altitudes relevées le long des rues voisines (x, z en jeu ; m, départ = 0), recalées sur la piste à leur débouché :
 * elles montent ou descendent comme en vrai, au lieu de prolonger la piste à plat.
 */
const PENTES: readonly (readonly [number, number, number])[] = [
  [-222, 300, -2.8], [-220, 288, -2.7], [-228, 280, -2.5], [-236, 272, -2.3], [-244, 263, -2.1], [-252, 255, -2.1], [-260, 246, -2.4], [-268, 238, -2.7], [-276, 230, -2.9],
  [-288, 240, -2.7], [-289, 252, -2.5], [-290, 263, -2.4], [-292, 275, -2.1], [-293, 287, -2.1], [-295, 299, -2.2], [-296, 310, -2.3], [-298, 322, -2.4],
  [48, -13, -0.8], [51, -7, -1.3], [53, -2, -1.8], [59, 10, -2.9], [63, 21, -4], [67, 32, -5.8], [71, 42, -7.2], [75, 54, -8.4], [79, 60, -9.1], [93, 69, -11.4],
  [-132, -272, -0.5], [-139, -278, -0.3], [-148, -288, -0], [-157, -297, 0.1], [-165, -307, 0.2], [-174, -317, 0.1], [-183, -327, 0], [-183, -339, -0.1],
  [-211, -272, -1.6], [-220, -284, -2.2], [-229, -295, -3.1], [-237, -304, -3.5],
  [126, -78, -0.6], [134, -71, -0.7], [142, -63, -0.8], [150, -56, -1.4], [153, -41, -1.9], [167, -26, -5], [168, -17, -5.5],
  [-64, 76, -0.9], [-57, 85, -1], [-51, 94, -0.9], [-45, 102, -1.1], [-53, 114, -1.2],
  [-176, 163, -2], [-168, 171, -1.6], [-160, 178, -1.2], [-153, 186, -0.8], [-145, 194, -0.7], [-145, 204, -0.9], [-146, 214, -1.2], [-151, 221, -1.3], [-157, 228, -1.6], [-156, 240, -1.9],
  [-145, 194, -0.7], [-133, 207, -0.8], [-132, 217, -1],
];

export class Bourg {
  readonly mass = new Mass();
  readonly paint = new Mass();
  /** Relief et sols : reçoivent les ombres, n'en projettent pas. */
  readonly soil = new Mass();
  readonly cars: Spot[] = [];
  /** Feuillus en feuilles, arbres nus du bois et des jardins, cyprès, cèdres, lampadaires. */
  readonly trees: Spot[] = [];
  readonly bare: Spot[] = [];
  readonly cypress: Spot[] = [];
  readonly cedars: Spot[] = [];
  readonly lamps: Spot[] = [];
  readonly people: { x: number; z: number; yaw: number; cheer?: boolean }[] = [];
  readonly lane = lanePath();
  /** Axe du raccourci discret par le bois. */
  readonly bois: readonly P2[] = BOIS_AXE.map(([x, , z]) => [x, z] as const);
  readonly built: { poly: readonly P2[]; x: number; z: number; r: number }[] = [];
  /** Emprises des maisons relevées une à une. */
  readonly releve: (readonly P2[])[] = [];
  private readonly h = new Float64Array((NX + 1) * (NZ + 1));
  private readonly near = new Uint8Array((NX + 1) * (NZ + 1));
  /** Un point de la piste (et du raccourci) tous les 4 m : x, y, z. */
  private readonly spots: number[] = [];
  /** Début des points du chemin du bois dans `spots`. */
  private readonly spotsBois: number;

  constructor(
    readonly spline: TrackSpline,
    readonly rand: () => number,
  ) {
    const s = spline;
    const k = Math.max(1, Math.round(4 / s.ds));
    for (let i = 0; i < s.n; i += k) this.spots.push(s.px[i], s.py[i], s.pz[i]);
    this.lane.forEach(([x, z], i) => this.spots.push(x, this.laneY(i), z));
    this.spotsBois = this.spots.length;
    for (const q of BOIS_AXE) this.spots.push(...q);
  }

  /** Distance au bord du raccourci le plus proche (m, négative dedans). */
  horsVoies(x: number, z: number): number {
    return Math.min(toPath(x, z, this.lane) - LANE.half, this.horsBois(x, z));
  }
  horsBois(x: number, z: number): number {
    return toPath(x, z, this.bois) - BOIS.half;
  }

  /** Altitude du raccourci au sommet `i` : interpolée entre ses deux bouts. */
  laneY(i: number): number {
    const a = this.spline;
    const y = ([x, z]: P2): number => a.py[this.index(this.s([x, z]))];
    const [p, q] = [y(this.lane[0]), y(this.lane[this.lane.length - 1])];
    return p + ((q - p) * i) / (this.lane.length - 1);
  }

  index(s: number): number {
    const q = this.spline;
    return ((Math.round(s / q.ds) % q.n) + q.n) % q.n;
  }

  toTrack(x: number, z: number): number {
    const s = this.spline;
    let best = Infinity;
    for (let i = 0; i < s.n; i += 2) best = Math.min(best, (s.px[i] - x) ** 2 + (s.pz[i] - z) ** 2);
    return Math.sqrt(best);
  }

  /** Relief idéal : la piste de près, puis un lissage entre la piste et les repères lointains. */
  private raw(x: number, z: number): [y: number, d: number, piste: number] {
    const p = this.spots;
    let [w, v, best, at, far] = [0, 0, Infinity, 0, Infinity];
    for (let i = 0; i < p.length; i += 3) {
      const d2 = (p[i] - x) ** 2 + (p[i + 2] - z) ** 2;
      if (d2 < best) [best, at] = [d2, i];
      if (i < this.spotsBois) far = Math.min(far, d2);
      const k = 1 / (d2 + 4) ** 2.5;
      w += k;
      v += k * p[i + 1];
    }
    for (const [ax, az, y] of ANCHORS) {
      const k = 6 / ((ax - x) ** 2 + (az - z) ** 2 + 400) ** 2.5;
      w += k;
      v += k * y;
    }
    for (const [ax, az, y] of PENTES) {
      const k = 3 / ((ax - x) ** 2 + (az - z) ** 2 + 4) ** 2.5;
      w += k;
      v += k * y;
    }
    const d = Math.sqrt(best);
    let y = v / w;
    if (d < 17) {
      // altitude exacte du profil, entre les deux points voisins
      let e = Infinity;
      let on = p[at + 1];
      for (const j of [at - 3, at]) {
        if (j < 0 || j + 5 >= p.length) continue;
        const [ex, ez] = [p[j + 3] - p[j], p[j + 5] - p[j + 2]];
        const l = ex * ex + ez * ez;
        if (l > 200) continue;
        const f = Math.max(0, Math.min(1, ((x - p[j]) * ex + (z - p[j + 2]) * ez) / l));
        const q = Math.hypot(p[j] + ex * f - x, p[j + 2] + ez * f - z);
        if (q < e) [e, on] = [q, p[j + 1] + (p[j + 4] - p[j + 1]) * f];
      }
      const k = Math.max(0, Math.min(1, (d - 9) / 8));
      y = on + (y - on) * k * k * (3 - 2 * k);
    }
    return [y, d, Math.sqrt(far)];
  }

  /** Calcule la grille, puis l'abaisse partout où elle toucherait la chaussée ou le raccourci. */
  *terrain(tint: (x: number, z: number, d: number) => number): Steps<void> {
    for (let j = 0; j <= NZ; j++) {
      for (let i = 0; i <= NX; i++) {
        const [y, d, e] = this.raw(X0 + i * CELL, Z0 + j * CELL);
        this.h[j * (NX + 1) + i] = y - SINK * 0.6;
        this.near[j * (NX + 1) + i] = Math.min(255, Math.round(Math.min(e, d + REACH - REACH_BOIS)));
      }
      if (j % 6 === 5) yield;
    }
    const sink = (x: number, z: number, y: number): void => {
      const over = this.ground(x, z) - (y - SINK);
      if (over <= 0) return;
      const [i, j] = [Math.floor((x - X0) / CELL), Math.floor((z - Z0) / CELL)];
      for (const k of [0, 1, NX + 1, NX + 2]) this.h[j * (NX + 1) + i + k] -= over;
    };
    const s = this.spline;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < s.n; i++) for (let lat = -7.6; lat <= 7.7; lat += 1.9) sink(s.px[i] - s.tz[i] * lat, s.pz[i] + s.tx[i] * lat, s.py[i]);
      for (let i = 0; i + 1 < this.lane.length; i++) {
        const [a, b] = [this.lane[i], this.lane[i + 1]];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let lat = -LANE.half; lat <= LANE.half; lat += LANE.half / 2) for (const f of [0, 0.5]) sink(a[0] + (b[0] - a[0]) * f - ((b[1] - a[1]) / l) * lat, a[1] + (b[1] - a[1]) * f + ((b[0] - a[0]) / l) * lat, this.laneY(i) + 0.1);
      }
      for (let i = 0; i + 1 < BOIS_AXE.length; i++) {
        const [a, b] = [BOIS_AXE[i], BOIS_AXE[i + 1]];
        const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
        for (let lat = -4.5; lat <= 4.5; lat += 1.5) for (const f of [0, 0.5]) sink(a[0] + (b[0] - a[0]) * f - ((b[2] - a[2]) / l) * lat, a[2] + (b[2] - a[2]) * f + ((b[0] - a[0]) / l) * lat, a[1] + (b[1] - a[1]) * f);
      }
      yield;
    }
    const v = (i: number, j: number): THREE.Vector3 => new THREE.Vector3(X0 + i * CELL, this.h[j * (NX + 1) + i], Z0 + j * CELL);
    const fine = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < NX && j < NZ && this.near[j * (NX + 1) + i] < REACH;
    for (let j = 0; j < NZ; j++) {
      for (let i = 0; i < NX; i++) {
        if (!fine(i, j)) continue;
        const [x, z] = [X0 + (i + 0.5) * CELL, Z0 + (j + 0.5) * CELL];
        const c = tint(x, z, this.near[j * (NX + 1) + i]);
        const [a, b, d, e] = [v(i, j), v(i + 1, j), v(i, j + 1), v(i + 1, j + 1)];
        this.soil.poly([a, b, d], c, UP, 'rough');
        this.soil.poly([b, e, d], c, UP, 'rough');
      }
      if (j % 12 === 11) yield;
    }
    // lointain : mailles de 48 m, un peu plus bas que la grille fine
    const B = 6;
    for (let j = -14; j < NZ / B + 12; j++) {
      for (let i = -14; i < NX / B + 14; i++) {
        let hidden = true;
        for (let q = 0; q < B && hidden; q++) for (let p = 0; p < B && hidden; p++) hidden = fine(i * B + p, j * B + q);
        if (hidden) continue;
        const pt = (a: number, b: number): THREE.Vector3 => {
          const [x, z] = [X0 + a * B * CELL, Z0 + b * B * CELL];
          return new THREE.Vector3(x, this.raw(x, z)[0] - 1.6, z);
        };
        const [a, b, d, e] = [pt(i, j), pt(i + 1, j), pt(i, j + 1), pt(i + 1, j + 1)];
        const c = tint(a.x + 24, a.z + 24, 255);
        this.soil.poly([a, b, d], c, UP, 'none');
        this.soil.poly([b, e, d], c, UP, 'none');
      }
      yield;
    }
  }

  /** Altitude du relief dessiné. */
  ground(x: number, z: number): number {
    const [u, w] = [(x - X0) / CELL, (z - Z0) / CELL];
    const [i, j] = [Math.floor(u), Math.floor(w)];
    if (i < 0 || j < 0 || i >= NX || j >= NZ) return this.raw(x, z)[0] - 1.6;
    const [f, g] = [u - i, w - j];
    const k = j * (NX + 1) + i;
    const [a, b, c, d] = [this.h[k], this.h[k + 1], this.h[k + NX + 1], this.h[k + NX + 2]];
    return f + g <= 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g);
  }

  /** Polygone convexe posé sur le relief, découpé maille par maille, `dy` au-dessus. */
  drape(poly: readonly P2[], dy: number, color: number, m: Mass = this.soil, skin: Skin = 'rough'): void {
    let area = 0;
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length];
      area += p[0] * q[1] - q[0] * p[1];
    });
    if (Math.abs(area) < 0.02) return;
    const xs = poly.map((p) => p[0]);
    const zs = poly.map((p) => p[1]);
    const clip = (pts: P2[], ax: number, az: number, bx: number, bz: number): P2[] => {
      const side = (p: P2): number => (bx - ax) * (p[1] - az) - (bz - az) * (p[0] - ax);
      const out: P2[] = [];
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length];
        const [s, t] = [side(p), side(q)];
        if (s >= 0) out.push(p);
        if (s > 0 !== t > 0 && s !== t) out.push([p[0] + ((q[0] - p[0]) * s) / (s - t), p[1] + ((q[1] - p[1]) * s) / (s - t)]);
      });
      return out;
    };
    const lo = (v: number[], o: number): number => Math.floor((Math.min(...v) - o) / CELL);
    const hi = (v: number[], o: number): number => Math.floor((Math.max(...v) - o) / CELL);
    for (let j = Math.max(0, lo(zs, Z0)); j <= Math.min(NZ - 1, hi(zs, Z0)); j++)
      for (let i = Math.max(0, lo(xs, X0)); i <= Math.min(NX - 1, hi(xs, X0)); i++) {
        const [x, z] = [X0 + i * CELL, Z0 + j * CELL];
        const [x1, z1] = [x + CELL, z + CELL];
        for (const t of [[x, z, x1, z, x, z1], [x1, z, x1, z1, x, z1]] as const) {
          let p: P2[] = [...poly];
          for (let k = 0; k < 3 && p.length > 2; k++) p = clip(p, t[k * 2], t[k * 2 + 1], t[((k + 1) % 3) * 2], t[((k + 1) % 3) * 2 + 1]);
          if (p.length < 3) continue;
          // hauteur du plan de ce triangle, même sur son bord
          const [ya, yb, yc] = [0, 1, 2].map((k) => this.ground(t[k * 2], t[k * 2 + 1]));
          const det = (t[2] - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (t[3] - t[1]);
          const y = (q: P2): number => {
            const u = ((q[0] - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (q[1] - t[1])) / det;
            const w = ((t[2] - t[0]) * (q[1] - t[1]) - (q[0] - t[0]) * (t[3] - t[1])) / det;
            return ya + (yb - ya) * u + (yc - ya) * w + dy;
          };
          m.poly(p.map((q) => new THREE.Vector3(q[0], y(q), q[1])), color, UP, skin);
        }
      }
  }

  /** Bande drapée de `w0` à `w1` (à droite de la ligne). */
  band(pts: readonly P2[], w0: number, w1: number, dy: number, color: number, m?: Mass, skin?: Skin): void {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 0.05) continue;
      const n: P2 = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      const e: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      // léger débord : pas de coin vide aux coudes
      const k = Math.min(0.9, Math.max(Math.abs(w0), Math.abs(w1)) * 0.3);
      const p = (q: P2, w: number, o: number): P2 => [q[0] + n[0] * w + e[0] * o, q[1] + n[1] * w + e[1] * o];
      this.drape([p(a, w0, i ? -k : 0), p(b, w0, i + 2 < pts.length ? k : 0), p(b, w1, i + 2 < pts.length ? k : 0), p(a, w1, i ? -k : 0)], dy, color, m, skin);
    }
  }

  /** Point à `lat` de l'axe (droite +), abscisse `s`. */
  at(s: number, lat: number): P2 {
    // interpolé entre deux échantillons : murs et portails gardent leur vraie largeur
    const q = this.spline;
    const u = s / q.ds;
    const k = u - Math.floor(u);
    const i = this.index(Math.floor(u) * q.ds);
    const j = (i + 1) % q.n;
    const [tx, tz] = [q.tx[i] + (q.tx[j] - q.tx[i]) * k, q.tz[i] + (q.tz[j] - q.tz[i]) * k];
    return [q.px[i] + (q.px[j] - q.px[i]) * k - tz * lat, q.pz[i] + (q.pz[j] - q.pz[i]) * k + tx * lat];
  }
  /** Altitude de la piste. */
  y(s: number): number {
    const q = this.spline;
    const u = s / q.ds;
    const i = this.index(Math.floor(u) * q.ds);
    return q.py[i] + (q.py[(i + 1) % q.n] - q.py[i]) * (u - Math.floor(u));
  }
  atY(s: number, lat: number, y: number): THREE.Vector3 {
    const [x, z] = this.at(s, lat);
    return new THREE.Vector3(x, this.y(s) + y, z);
  }
  /** Lacet du sens de la course. */
  yaw(s: number): number {
    const q = this.spline;
    const i = this.index(s);
    return Math.atan2(q.tx[i], q.tz[i]);
  }
  /** Abscisse du point de la piste le plus proche. */
  s(p: P2): number {
    return tAt(p) * this.spline.length;
  }
  /** Abscisse d'un point du plan réel (est, nord). */
  sr(east: number, north: number): number {
    return this.s(real(east, north));
  }

  claim(poly: readonly P2[]): void {
    let [x, z] = [0, 0];
    for (const p of poly) {
      x += p[0] / poly.length;
      z += p[1] / poly.length;
    }
    this.built.push({ poly, x, z, r: Math.max(...poly.map((p) => Math.hypot(p[0] - x, p[1] - z))) });
  }
  /** Point libre : à `r` m de la piste (mur compris), du raccourci, des rues et du bâti. */
  free(x: number, z: number, r: number): boolean {
    if (this.toTrack(x, z) < WALL_HALF_WIDTH + r || this.horsVoies(x, z) < r) return false;
    for (const b of this.built) {
      if (Math.hypot(b.x - x, b.z - z) > b.r + r) continue;
      if (inside(x, z, b.poly) || toPath(x, z, [...b.poly, b.poly[0]]) < r) return false;
    }
    return STREETS.every((s) => toPath(x, z, s.pts) > s.half + r);
  }

  /** Façade sur le segment a → b, tournée vers `toward`, posée à l'altitude `y`. */
  face(a: P2, b: P2, toward: P2, y: number): Face {
    return Face.on(this.mass, a, b, toward, y);
  }
  box(x: number, y: number, z: number, w: number, h: number, l: number, yaw: number, color: number, m: Mass = this.mass): void {
    m.add(new THREE.BoxGeometry(w, h, l), new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z), color);
  }
  bush(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number, detail = 0): void {
    this.mass.add(new THREE.IcosahedronGeometry(1, detail), new THREE.Matrix4().makeRotationY(x * 1.3 + z).scale(new THREE.Vector3(rx, ry, rz)).setPosition(x, y, z), color);
  }
  /** Fond des objets peu nombreux dans la maçonnerie : aucun appel de dessin de plus. */
  bake(geo: THREE.BufferGeometry, spots: ReadonlyArray<Spot>): void {
    for (const o of spots) this.mass.addColored(geo, new THREE.Matrix4().makeRotationY(o.yaw ?? 0).scale(new THREE.Vector3(o.s ?? 1, o.sy ?? o.s ?? 1, o.s ?? 1)).setPosition(o.x, o.y ?? this.ground(o.x, o.z), o.z));
    geo.dispose();
  }
}
