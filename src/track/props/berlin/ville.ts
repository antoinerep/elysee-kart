/**
 * Berlin — la ville autour de la piste : plan d'occupation, sols, rangées mitoyennes par quartier, quais de la Spree, îlots
 * de fond, arbres, passants. Aucun point de la piste ne doit montrer le vide derrière la première rangée. Le circuit est
 * plat : toute la ville est à y = −`LAND_DROP` ; seule l'eau est en contrebas. Outils génériques : props/common/.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { Skin, type V3 } from '../bruxelles/skin';
import { CityBlocks, fillSteps } from '../common/cityBlocks';
import { Crowd, type CrowdLook, type CrowdMode } from '../common/crowd';
import type { GroundKind } from '../common/groundDetail';
import { Occupancy, inPolygon, trackDistance, type XZ } from '../common/occupancy';
import { createSkyline } from '../common/skyline';
import { DirectBatch, type PropKit } from '../londres/kit';
import { awning, hoist, ledge } from '../londres/street';
import { distToPolyline, placeY } from './kit';
import { SPREE } from './layout';
import { beerTable, tub } from './street';
import { ALT, BERLIN_SKYLINE, FILL, WALLS, berlinAtlas, type TownStyle } from './town';
import type { FacadeAtlas } from '../common/facadeAtlas';
import type { Steps } from '../../../core/steps';

const UP = new THREE.Vector3(0, 1, 0);
/** Le sol de la ville passe 10 cm sous la chaussée (la physique, elle, ne connaît que la piste). */
export const LAND_DROP = 0.1;
const G = -LAND_DROP;

/** Couleurs de sol, associées à un motif par `groundKind`. */
export const SOL = {
  dalle: 0xd2c6ac, pave: 0xb3a184, rue: 0x7c7d80, pelouse: 0x86bb52, sable: 0xeedca4, gravier: 0xdcc797, place: 0xdccca8, quai: 0xc2ae8c,
} as const;
const KINDS = new Map<number, GroundKind>([
  [SOL.dalle, 'slab'], [SOL.pave, 'sett'], [SOL.rue, 'asphalt'], [SOL.pelouse, 'grass'], [SOL.sable, 'grass'], [SOL.gravier, 'grass'], [SOL.place, 'slab'], [SOL.quai, 'sett'],
]);
export const groundKind = (hex: number): GroundKind => KINDS.get(hex) ?? 'none';

export const rect = (x0: number, z0: number, x1: number, z1: number): XZ[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** Parc du Tiergarten. */
export const TIERGARTEN: XZ[] = [[-430, -232], [-200, -232], [-200, -150], [-149, -130], [-149, -29], [-430, -29]];
/** Plage au bord de la Spree, avant le tremplin. */
export const STRAND: XZ[] = [[178, 15.5], [198, 15.5], [198, 36], [189, 34]];

/** Espaces ouverts : polygone et sol. Rien n'y est construit par le remplissage automatique. */
const OPEN: ReadonlyArray<{ poly: ReadonlyArray<XZ>; sol: number }> = [
  { poly: TIERGARTEN, sol: SOL.pelouse },
  { poly: rect(-121, -130, -31, -20), sol: SOL.pelouse }, // Platz der Republik
  { poly: rect(72, -46, 133, -14), sol: SOL.pelouse }, // Lustgarten
  { poly: rect(-282, -14, -265, 154), sol: SOL.pave }, // ligne de tram
  { poly: rect(-282, 34, -209, 108), sol: SOL.place }, // Potsdamer Platz
  { poly: STRAND, sol: SOL.sable },
  { poly: [[192, 14], [276, 14], [276, 62], [226, 62], [192, 38]], sol: SOL.place }, // Alexanderplatz
  { poly: rect(4, 169, 262, 186), sol: SOL.dalle }, // promenade derrière l'East Side Gallery
  { poly: rect(-200, 184, -16, 209), sol: SOL.pave }, // passage du Checkpoint
];

export interface Maison {
  x: number;
  z: number;
  /** +z local vers la rue. */
  rotY: number;
  w: number;
  h: number;
  d: number;
  cell: string;
}

interface Line {
  s0: number;
  s1: number;
  near(s: number): XZ;
  far(s: number): XZ;
}

export interface RowOpts {
  style: TownStyle;
  /** Murs de bout : cellule vue en arrivant (début de rangée) et vue en se retournant (fin). */
  ends?: readonly [string, string];
  /** Reliefs : oriels, balcons, stores, terrasses. */
  relief?: boolean;
  terrace?: boolean;
  h?: readonly [number, number];
}

export interface RowSpec extends RowOpts {
  s0: number;
  s1: number;
  side: 1 | -1;
  setback: number;
  depth: number;
}

export type CrowdZone = 'linden' | 'park' | 'potsdam' | 'checkpoint' | 'kiez' | 'alex';

const BLOOMS = [0xe03a4a, 0xf6cf3a, 0xe8588a, 0xfff6e0];
const SHADES = [0xe2574a, 0xf6cf3a, 0x2f9a8a, 0xf08a3a];
const AWNINGS: Readonly<Record<string, number>> = { altSpaeti: 0x2f6f9e, altCafe: 0x2f8a6a, altBlumen: 0xb0508a, altBrot: 0xc8762e, altBuch: 0xc8382e, altKlinker: 0x2f6a5a };
/** Teinte des cages d'escalier en saillie des barres. */
const TOWERS: Readonly<Record<string, number>> = { platteOrange: 0xf07f34, platteTuerkis: 0x2fa39a, plattePink: 0xd8508a, platteBlau: 0x3a7fc4 };

export class BerlinVille {
  readonly occ = new Occupancy(-480, -340, 480, 340, 1);
  readonly blocks: CityBlocks;
  readonly skin: Skin;
  readonly ground = new DirectBatch();
  readonly trees: Array<{ x: number; z: number; s: number }> = [];
  readonly maisons: Maison[] = [];
  readonly crowds: Record<CrowdZone, Crowd>;
  readonly dist: (x: number, z: number) => number;
  readonly atlas: FacadeAtlas;
  readonly night: boolean;
  /** Bâti et mobilier : ni arbre ni passant. */
  private readonly solid = new Occupancy(-480, -340, 480, 340, 1);
  private readonly W: number;
  private readonly L: number;
  private readonly p = new THREE.Vector3();
  private readonly t = new THREE.Vector3();
  private readonly r = new THREE.Vector3();

  constructor(
    private readonly track: BuiltTrack,
    readonly kit: PropKit,
    private readonly rand: () => number,
    /** Nuit du 9 novembre 1989 : atlas de nuit ; ni fresques ni terrasses. */
    nightAtlas: FacadeAtlas | null = null,
  ) {
    this.night = nightAtlas !== null;
    const sp = track.spline;
    this.W = track.wallHalfWidth;
    this.L = sp.length;
    this.dist = trackDistance(sp);
    const atlas = nightAtlas ?? berlinAtlas();
    this.atlas = atlas;
    this.blocks = new CityBlocks(atlas, rand);
    this.skin = new Skin(atlas);
    const crowd = (): Crowd => new Crowd(rand);
    this.crowds = { linden: crowd(), park: crowd(), potsdam: crowd(), checkpoint: crowd(), kiez: crowd(), alex: crowd() };
    this.occ.markTrack(sp, 2);
    for (const { poly } of OPEN) this.occ.markPolygon(poly);
    for (let i = 0; i + 1 < SPREE.pts.length; i++) {
      const [ax, az] = SPREE.pts[i];
      const [bx, bz] = SPREE.pts[i + 1];
      const l = Math.hypot(bx - ax, bz - az);
      for (let d = 0; d <= l; d += 3) {
        const [x, z] = [ax + ((bx - ax) * d) / l, az + ((bz - az) * d) / l];
        this.occ.markDisk(x, z, SPREE.half + 6.5);
        this.solid.markDisk(x, z, SPREE.half + 0.9);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Repères
  // -------------------------------------------------------------------------

  /** Point du plan à l'abscisse s (repliée) et au latéral `lat` (+ = droite). */
  at(s: number, lat: number): XZ {
    this.track.spline.frameAt(((s % this.L) + this.L) % this.L, this.p, this.t, this.r);
    return [this.p.x + this.r.x * lat, this.p.z + this.r.z * lat];
  }

  /** Repère au sol, +z vers la chaussée (+ `turn` rad). */
  frame(s: number, lat: number, turn = 0): THREE.Matrix4 {
    const [x, z] = this.at(s, lat);
    const g = lat > 0 ? -1 : 1;
    return placeY(x, G, z, Math.atan2(this.r.x * g, this.r.z * g) + turn);
  }

  put(x: number, z: number, yaw = 0): THREE.Matrix4 {
    return placeY(x, G, z, yaw);
  }

  /** Interdit un terrain aux immeubles, aux arbres et aux passants. */
  reserve(poly: ReadonlyArray<XZ>): void {
    this.occ.markPolygon(poly);
    this.solid.markPolygon(poly);
  }

  reserveDisk(x: number, z: number, r: number): void {
    this.occ.markDisk(x, z, r);
    this.solid.markDisk(x, z, r);
  }

  /** Terrain gardé libre d'immeubles, ouvert aux arbres et aux passants. */
  keepOpen(poly: ReadonlyArray<XZ>): void {
    this.occ.markPolygon(poly);
  }

  wet(x: number, z: number, margin = 0): boolean {
    return distToPolyline(SPREE.pts, x, z) < SPREE.half + margin;
  }

  // -------------------------------------------------------------------------
  // Sols
  // -------------------------------------------------------------------------

  private solAt(x: number, z: number): number {
    for (const { poly, sol } of OPEN) if (inPolygon(poly, x, z)) return sol;
    return SOL.rue;
  }

  *buildGround(waterY: number): Steps<void> {
    this.strips();
    yield;
    this.underlay();
    yield;
    this.plain();
    yield;
    this.river(waterY);
  }

  /** Trottoirs de part et d'autre de la piste, à la place des talus de TrackBuilder. */
  private strips(): void {
    const n = Math.round(this.L / 4);
    const { W } = this;
    const bands = [W + 0.4, W + 2.6, W + 6.5, W + 12, W + 24];
    const c = new THREE.Color();
    const q = [0, 1, 2, 3].map(() => new THREE.Vector3());
    for (const side of [-1, 1])
      for (let i = 0; i < n; i++)
        for (let k = 0; k + 1 < bands.length; k++) {
          let ok = true;
          let mx = 0;
          let mz = 0;
          for (const [j, [ds, b]] of ([[0, k], [1, k], [1, k + 1], [0, k + 1]] as const).entries()) {
            const [x, z] = this.at((((i + ds) % n) * this.L) / n, side * bands[b]);
            if (this.dist(x, z) < W + 0.3 || this.wet(x, z, -0.5)) ok = false;
            q[j].set(x, G + (b === 0 ? 0.05 : 0), z);
            mx += x / 4;
            mz += z / 4;
          }
          // la bande s'arrête là où une autre portion de piste est plus proche
          if (!ok || this.dist(mx, mz) < (bands[k] + bands[k + 1]) / 2 - 2) continue;
          const sol = this.solAt(mx, mz);
          // trottoir berlinois : mosaïque de petits pavés de part et d'autre des grandes dalles
          c.setHex(sol === SOL.pelouse || sol === SOL.sable || sol === SOL.place ? sol : k === 0 ? SOL.pave : k === 1 ? SOL.dalle : k === 2 ? SOL.pave : sol);
          this.ground.quad(q[0], q[1], q[2], q[3], c, UP);
        }
  }

  /** Sous-couche sombre de la piste : cache les joints (≤ 1 cm) laissés par la soudure de la chaussée. */
  private underlay(): void {
    const sp = this.track.spline;
    const n = Math.round(this.L / 3);
    const c = new THREE.Color(0x55565a);
    const { W } = this;
    const S = (i: number): number => ((i % n) * this.L) / n;
    const P = (i: number, lat: number): THREE.Vector3 => {
      const [x, z] = this.at(S(i), lat * (1 + 0.2 / W));
      return new THREE.Vector3(x, sp.surfaceY(S(i), lat) - 0.08, z);
    };
    // virage relevé : le profil en travers n'est pas droit, la sous-couche le suit
    const bent = (i: number): boolean => [-10, -5, 0, 5, 10].some((lat) => sp.surfaceY(S(i), -W) + ((sp.surfaceY(S(i), W) - sp.surfaceY(S(i), -W)) * (lat + W)) / (2 * W) > sp.surfaceY(S(i), lat) + 0.03);
    for (let i = 0; i < n; i++) {
      const cuts = bent(i) || bent(i + 1) ? [-W, -11, -8, -4, 0, 4, 8, 11, W] : [-W, W];
      for (let k = 0; k + 1 < cuts.length; k++) this.ground.quad(P(i, cuts[k]), P(i + 1, cuts[k]), P(i + 1, cuts[k + 1]), P(i, cuts[k + 1]), c, UP);
    }
  }

  /** Nappe de sol au-delà, en grandes dalles redécoupées près de la piste, de l'eau et des places. */
  private plain(): void {
    const c = new THREE.Color();
    const near = this.W + 17;
    const shore = SPREE.half + 5;
    const edges = OPEN.map(({ poly }) => [...poly, poly[0]]);
    const crosses = (x: number, z: number, r: number): boolean => edges.some((l) => l.some((a, i) => i + 1 < l.length && distToPolyline([a, l[i + 1]], x, z) < r));
    const tile = (x: number, z: number, s: number): void => {
      const mx = x + s / 2;
      const mz = z + s / 2;
      const R = s * 0.7072;
      const d = this.dist(mx, mz);
      const w = distToPolyline(SPREE.pts, mx, mz);
      if (d + R < near || w + R < shore) return;
      if (s > 4 && (d - R < near || w - R < shore || crosses(mx, mz, R))) {
        const q = s / 2;
        for (const dx of [0, q]) for (const dz of [0, q]) tile(x + dx, z + dz, q);
        return;
      }
      if (d < near || w < shore) return;
      c.setHex(this.solAt(mx, mz));
      const V = (px: number, pz: number): THREE.Vector3 => new THREE.Vector3(px, G - 0.03, pz);
      this.ground.quad(V(x, z), V(x + s, z), V(x + s, z + s), V(x, z + s), c, UP);
    };
    const T = 128;
    for (let x = -10 * T; x < 10 * T; x += T) for (let z = -9 * T; z < 9 * T; z += T) if (Math.hypot(x + 64 + 60, z + 64) < 950) tile(x, z, T);
  }

  /** Point de la berge : `d` m le long de la Spree (de l'est vers le nord), décalé de `off` m. */
  bank(d: number, off: number): XZ {
    const { pts } = SPREE;
    let i = 0;
    let l = 0;
    for (; i + 2 < pts.length; i++) {
      l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      if (d <= l) break;
      d -= l;
    }
    l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    const N = (j: number): XZ => {
      const a = pts[Math.max(0, j - 1)];
      const b = pts[Math.min(pts.length - 1, j + 1)];
      const m = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [-(b[1] - a[1]) / m, (b[0] - a[0]) / m];
    };
    const f = d / l;
    const [n0, n1] = [N(i), N(i + 1)];
    return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f + (n0[0] + (n1[0] - n0[0]) * f) * off, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f + (n0[1] + (n1[1] - n0[1]) * f) * off];
  }

  /** La Spree : eau à reflets, murs de quai, bordure de pierre et berge pavée. */
  private river(waterY: number): void {
    const c = new THREE.Color();
    const V = (q: XZ, y: number): THREE.Vector3 => new THREE.Vector3(q[0], y, q[1]);
    const H = SPREE.half;
    const flat = (a: XZ, b: XZ, e: XZ, f: XZ, y: number, hex: number): void => this.ground.quad(V(a, y), V(b, y), V(e, y), V(f, y), c.setHex(hex), UP);
    const step = 6;
    for (let d = 0; d < 1150; d += step) {
      const B = (off: number, dd = d): XZ => this.bank(dd, off);
      const e = d + step;
      flat(B(-H - 0.3), B(-H - 0.3, e), B(H + 0.3, e), B(H + 0.3), waterY, 0x3f93a0);
      if (d > 760) continue;
      const k = (d / step) % 5;
      for (const [off, len, w] of [[-7.5 + k * 2.4, 4.6, 0.32], [6 - k * 2.9, 3.2, 0.24]]) flat(B(off), B(off, d + len), B(off + w, d + len), B(off + w), waterY + 0.02, k % 2 ? 0x7cc4cc : 0x5fb0bb);
      for (const s of [-1, 1]) {
        const [a, b] = [B(s * H), B(s * H, e)];
        const open = Math.min(this.dist(a[0], a[1]), this.dist(b[0], b[1])) > this.W + 0.4;
        this.ground.quad(V(a, waterY - 0.2), V(b, waterY - 0.2), V(b, G + 0.02), V(a, G + 0.02), c.setHex(0xa8916c), new THREE.Vector3((B(0)[0] - a[0]), 0, B(0)[1] - a[1]));
        if (!open) continue;
        flat(a, b, B(s * (H + 0.8), e), B(s * (H + 0.8)), G + 0.05, 0xe6d6b4);
        const [m0, m1] = [B(s * (H + 8)), B(s * (H + 8), e)];
        if (Math.min(this.dist(m0[0], m0[1]), this.dist(m1[0], m1[1])) > this.W + 0.4) flat(B(s * (H + 0.8)), B(s * (H + 0.8), e), m1, m0, G + 0.02, inPolygon(STRAND, m0[0], m0[1]) ? SOL.sable : SOL.quai);
      }
    }
  }

  /** Allée posée sur le sol. */
  path(line: ReadonlyArray<XZ>, half: number, sol: number = SOL.gravier): void {
    const c = new THREE.Color(sol);
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      const l = Math.hypot(bx - ax, bz - az);
      const nx = (-(bz - az) / l) * half;
      const nz = ((bx - ax) / l) * half;
      const v = (f: number, g: number): THREE.Vector3 => new THREE.Vector3(ax + (bx - ax) * f + nx * g, G + 0.04, az + (bz - az) * f + nz * g);
      this.ground.quad(v(0, -1), v(1, -1), v(1, 1), v(0, 1), c, UP);
    }
  }

  /** Esplanade ronde. */
  disc(x: number, z: number, r: number, sol: number, dy = 0.04, n = 20): void {
    const c = new THREE.Color(sol);
    const P = (i: number): THREE.Vector3 => new THREE.Vector3(x + Math.cos((i / n) * Math.PI * 2) * r, G + dy, z + Math.sin((i / n) * Math.PI * 2) * r);
    for (let i = 0; i < n; i++) this.ground.tri(new THREE.Vector3(x, G + dy, z), P(i), P(i + 1), c, UP);
  }

  // -------------------------------------------------------------------------
  // Rangées
  // -------------------------------------------------------------------------

  /** Rangée le long de la piste. */
  row(o: RowSpec): void {
    const near = o.side * (this.W + o.setback);
    const far = o.side * (this.W + o.setback + o.depth);
    this.run({ s0: o.s0, s1: o.s1, near: (s) => this.at(s, near), far: (s) => this.at(s, far) }, o);
  }

  /** Rangée droite de a à b ; `away` : direction de la rue vers l'arrière des maisons. */
  street(a: XZ, b: XZ, depth: number, away: XZ, o: RowOpts & { force?: boolean }): void {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const P = (s: number, d: number): XZ => [a[0] + ((b[0] - a[0]) * s) / l + away[0] * d, a[1] + ((b[1] - a[1]) * s) / l + away[1] * d];
    this.run({ s0: 0, s1: l, near: (s) => P(s, 0), far: (s) => P(s, depth) }, o, o.force);
  }

  /** Rangée le long de la Spree, entre `d0` et `d1` m. */
  quay(d0: number, d1: number, side: 1 | -1, setback: number, depth: number, o: RowOpts): void {
    const n = side * (SPREE.half + setback);
    const f = side * (SPREE.half + setback + depth);
    this.run({ s0: d0, s1: d1, near: (s) => this.bank(s, n), far: (s) => this.bank(s, f) }, o);
  }

  /** Immeubles mitoyens : coins partagés (aucun jour dans les virages), hauteurs et façades variées, bouts habillés. */
  private run(line: Line, o: RowOpts, force = false): void {
    type Joint = { top: number; cell: string };
    const { style } = o;
    const [startCell, endCell] = (o.ends ?? ['wandZiegel', 'wandPutz']).map((c, i) => (this.night && c.startsWith('freske') ? ['wandZiegel', 'wandPutz'][i] : c));
    let prev: Joint | null = null;
    let last = '';
    let s = line.s0;
    let index = 0;
    const joint = (q: number, a: Joint | null, b: Joint | null): void => {
      if (!a && !b) return;
      const f = line.near(q);
      const g = line.far(q);
      const hi = !b || (a && a.top > b.top) ? (a as Joint) : b;
      const end = !a || !b;
      const other = hi === a ? line.near(q + 1) : line.near(q - 1);
      const to: XZ = [other[0] - f[0], other[1] - f[1]];
      const flip = -(g[1] - f[1]) * to[0] + (g[0] - f[0]) * to[1] <= 0;
      const [u, v] = flip ? [g, f] : [f, g];
      const wall = (y0: number, y1: number, cell: string, color: number): void => this.skin.quad([u[0], y0, u[1]], [v[0], y0, v[1]], [v[0], y1, v[1]], [u[0], y1, u[1]], cell, color);
      const lo = end ? G : Math.min((a as Joint).top, (b as Joint).top);
      if (hi.top - lo < 0.05) return;
      const tiered = style.tier !== undefined;
      if (tiered && end) {
        // pignon de barre à grand motif, ou retour de façade vitrée
        const gable = hi.cell.startsWith('platte') ? 'platteGiebel' : hi.cell;
        const n = Math.max(1, Math.round((hi.top - lo) / 15));
        for (let k = 0; k < n; k++) wall(lo + ((hi.top - lo) * k) / n, lo + ((hi.top - lo) * (k + 1)) / n, gable, 0xffffff);
      } else if (end) wall(lo, hi.top, a ? endCell : startCell, 0xffffff);
      else wall(lo, hi.top, 'white', WALLS[hi.cell]);
    };
    while (s < line.s1 - 2) {
      const [ax, az] = line.near(s);
      const [cx, cz] = line.near(s + 1);
      const k = Math.hypot(cx - ax, cz - az);
      const room = (line.s1 - s) * k;
      const { bay } = style;
      const w = room < bay * 1.5 ? room : room < bay * 2.3 ? room / 2 : bay * (0.93 + this.rand() * 0.16);
      const e = s + w / k;
      const poly = [line.near(s), line.near(e), line.far(e), line.far(s)];
      const mix = (a: XZ, b: XZ, f: number): XZ => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      const inset = Math.min(1, w * 0.2) / k;
      const [i0, i1] = [s + inset, e - inset];
      const test = [mix(line.near(i0), line.far(i0), 0.08), mix(line.near(i1), line.far(i1), 0.08), mix(line.near(i1), line.far(i1), 0.92), mix(line.near(i0), line.far(i0), 0.92)];
      // intérieur d'un virage serré : l'arrière se refermerait sur lui-même
      const folded = (poly[2][0] - poly[3][0]) * (poly[1][0] - ax) + (poly[2][1] - poly[3][1]) * (poly[1][1] - az) < w * w * 0.3;
      if (w < 3.5 || folded || (!force && !this.occ.isFree(test))) {
        joint(s, prev, null);
        prev = null;
        s += 1.5;
        continue;
      }
      let cell = last;
      for (let g = 0; g < 6 && cell === last; g++) cell = style.facades[Math.min(style.facades.length - 1, Math.floor(this.rand() * style.facades.length))];
      last = cell;
      const range = o.h ?? style.h;
      let h = range[0] + this.rand() * (range[1] - range[0]);
      if (style.tier) {
        const floor = cell.startsWith('platte') ? style.tier.h / 4 : style.tier.h;
        h = style.tier.baseH + Math.max(1, Math.round((h - style.tier.baseH) / floor)) * floor;
      }
      const f = this.house(poly, h, cell, style.tints[Math.floor(this.rand() * style.tints.length)], style, index);
      const cur: Joint = { top: G + h, cell };
      joint(s, prev, cur);
      // reliefs réservés aux façades proches de la piste
      if (o.relief !== false && this.dist(...mix(poly[0], poly[1], 0.5)) < this.W + 34) this.dress(f, w, h, cell, index, o.terrace === true && !this.night);
      index++;
      prev = cur;
      this.reserve(poly);
      s = e;
    }
    joint(s, prev, null);
  }

  /** Un immeuble sur le quadrilatère [rue s, rue e, arrière e, arrière s] ; renvoie son repère de façade. */
  private house(poly: ReadonlyArray<XZ>, h: number, cell: string, tint: number, style: TownStyle, index: number): THREE.Matrix4 {
    const { skin } = this;
    const lerp = (a: XZ, b: XZ, u: number): XZ => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    const F = lerp(poly[0], poly[1], 0.5);
    const B = lerp(poly[2], poly[3], 0.5);
    const l = Math.hypot(poly[1][0] - poly[0][0], poly[1][1] - poly[0][1]);
    let nx = -(poly[1][1] - poly[0][1]) / l;
    let nz = (poly[1][0] - poly[0][0]) / l;
    if (nx * (F[0] - B[0]) + nz * (F[1] - B[1]) < 0) [nx, nz] = [-nx, -nz];
    // gauche et droite vues de la rue (droite = haut × normale)
    const first = (poly[1][0] - poly[0][0]) * nz - (poly[1][1] - poly[0][1]) * nx > 0;
    const [L, R, BL, BR] = first ? [poly[0], poly[1], poly[3], poly[2]] : [poly[1], poly[0], poly[2], poly[3]];
    const f = placeY(F[0], G, F[1], Math.atan2(nx, nz));
    const at = (q: XZ, y: number): V3 => [q[0], y, q[1]];
    const top = G + h;
    if (style.tier) {
      const { h: th, base, baseH } = style.tier;
      const cols = Math.max(1, Math.round(l / 12));
      for (const [a, b] of [[L, R], [BR, BL]] as const)
        for (let i = 0; i < cols; i++) {
          const [p, q] = [lerp(a, b, i / cols), lerp(a, b, (i + 1) / cols)];
          skin.quad(at(p, G), at(q, G), at(q, G + baseH), at(p, G + baseH), base);
          for (let y = G + baseH; y < top - 0.05; y += th) {
            const y1 = Math.min(top, y + th);
            skin.quad(at(p, y), at(q, y), at(q, y1), at(p, y1), cell, tint, [0, 0, 1, (y1 - y) / th]);
          }
        }
      skin.flat([at(L, top), at(R, top), at(BR, top), at(BL, top)], cell.startsWith('platte') ? 0xb9b4a8 : 0xa9bcc4, [0, 1, 0]);
      ledge(this.kit, f, -l * 0.22, l * 0.1, h, h + 2.6, -8, -3, cell.startsWith('platte') ? WALLS[cell] : 0xd3dde0);
    } else {
      const roof = style.roofColors[Math.floor(this.rand() * style.roofColors.length)];
      const rh = style.roofHeight;
      skin.quad(at(L, G), at(R, G), at(R, top), at(L, top), cell, tint);
      skin.quad(at(BR, G), at(BL, G), at(BL, top), at(BR, top), index % 2 ? 'wandPutz' : 'wandZiegel');
      const i = (q: XZ, r: XZ): XZ => lerp(q, r, 0.17);
      const [l1, r1, bl1, br1] = [i(L, BL), i(R, BR), i(BL, L), i(BR, R)];
      skin.quad(at(L, top), at(R, top), at(r1, top + rh), at(l1, top + rh), style.roofCell, roof);
      skin.quad(at(BR, top), at(BL, top), at(bl1, top + rh), at(br1, top + rh), 'ziegel', roof);
      skin.flat([at(l1, top + rh), at(r1, top + rh), at(br1, top + rh), at(bl1, top + rh)], 0x8d8f92, [0, 1, 0]);
      const sx: V3 = [R[0] - L[0], 0, R[1] - L[1]];
      skin.flat([at(L, top), at(l1, top + rh), at(bl1, top + rh), at(BL, top)], WALLS[cell], [-sx[0], 0, -sx[2]]);
      skin.flat([at(R, top), at(r1, top + rh), at(br1, top + rh), at(BR, top)], WALLS[cell], sx);
      if (index % 2 === 0) {
        const m = f.clone().multiply(new THREE.Matrix4().makeTranslation(l * 0.3, h, -4.4));
        ledge(this.kit, m, -0.4, 0.4, 0, rh + 1.7, -0.9, 0.9, style.chimneyColor ?? 0xb0603f);
      }
    }
    this.maisons.push({ x: (F[0] + B[0]) / 2, z: (F[1] + B[1]) / 2, rotY: Math.atan2(nx, nz), w: l, h, d: Math.hypot(F[0] - B[0], F[1] - B[1]), cell });
    return f;
  }

  /** Relief : oriels, balcons fleuris, corniches, stores, terrasses, palans, cages d'escalier colorées. */
  private dress(f: THREE.Matrix4, w: number, h: number, cell: string, index: number, terrace: boolean): void {
    const { kit, skin } = this;
    if (cell.startsWith('alt')) {
      const X = (u: number): number => (u / ALT.w - 0.5) * w;
      const Y = (v: number): number => (v / ALT.h) * h;
      const [u0, v0, u1, v1] = ALT.erker;
      const trim = cell === 'altBuch' ? 0xd8c49a : cell === 'altKlinker' ? 0xf2dcae : 0xfbf5e6;
      if (index % 3 !== 2) {
        const [x0, x1, y0, y1] = [X(u0), X(u1), Y(v0), Y(v1)];
        skin.panel(f, x0, x1, y0, y1, 1, cell, [u0 / ALT.w, v0 / ALT.h, u1 / ALT.w, v1 / ALT.h]);
        for (const [a, b] of [[x0, x0], [x1, x1]]) {
          const side = a === x0 ? -1 : 1;
          const P = (y: number, z: number): THREE.Vector3 => new THREE.Vector3(b, y, z).applyMatrix4(f);
          kit.quad(P(y0, 0), P(y0, 1), P(y1, 1), P(y1, 0), WALLS[cell], new THREE.Vector3(side, 0, 0).transformDirection(f));
        }
        ledge(kit, f, x0 - 0.1, x1 + 0.1, y0 - 0.3, y0, 0, 1.1, trim, true);
        ledge(kit, f, x0 - 0.15, x1 + 0.15, y1, y1 + 0.35, 0, 1.2, index % 2 ? 0x6fa88f : 0xb05a40, true);
      }
      for (const [a, b, y] of [[0.15, 2.3, 8.35], [6.7, 8.85, 11.7]]) {
        ledge(kit, f, X(a), X(b), Y(y) - 0.2, Y(y), 0, 0.95, trim, true);
        ledge(kit, f, X(a), X(b), Y(y) + 0.55, Y(y) + 1, 0.78, 0.98, BLOOMS[(index + Math.round(y)) % 4]);
      }
      ledge(kit, f, -w / 2, w / 2, h - 0.75, h + 0.05, 0, 0.55, trim, true);
      const tone = AWNINGS[cell];
      if (tone !== undefined) awning(kit, f, X(0.3), X(6.8), tone, Y(2.95));
      if (terrace && (cell === 'altCafe' || cell === 'altSpaeti' || cell === 'altBrot')) {
        for (const [i, u] of [X(1.7), X(5.2)].entries()) {
          beerTable(kit, f, u, 3, i === index % 2 ? SHADES[index % 4] : null);
          const P = new THREE.Vector3(u, 0, 3).applyMatrix4(f);
          this.solid.markDisk(P.x, P.z, 1.3);
        }
      } else if (cell === 'altBlumen') for (const [i, u] of [0.9, 2.2, 3.5, 4.8].entries()) tub(kit, f, X(u), 0.9, [0xe8486a, 0xf6cf3a, 0xffffff, 0x9a5fc0][i]);
      return;
    }
    if (cell.startsWith('linden')) {
      const Y = (v: number): number => (v / 18) * h;
      ledge(kit, f, -w / 2, w / 2, Y(15.8), Y(16.5), 0, 0.7, 0xfbf5e6, true);
      ledge(kit, f, -w / 2, w / 2, Y(5), Y(5.45), 0, 0.4, 0xfbf5e6, true);
      ledge(kit, f, -w * 0.23, w * 0.23, Y(5.45), Y(5.65), 0, 1.1, 0xfbf5e6, true);
      ledge(kit, f, -w * 0.23, w * 0.23, Y(6.1), Y(6.1) + 0.45, 0.9, 1.15, BLOOMS[index % 4]);
      return;
    }
    if (cell.startsWith('speicher')) {
      ledge(kit, f, -w / 2, w / 2, h - 0.4, h + 0.05, 0, 0.35, 0xe9c58c, true);
      if (index % 2 === 0) hoist(kit, f, h, [0xd9b27a, 0xc8502e, 0x3f8f9a][index % 3]);
      else awning(kit, f, -w * 0.46, -w * 0.1, SHADES[index % 4], 3.6);
      return;
    }
    if (cell.startsWith('platte')) {
      // cage d'escalier en saillie, balcons en bandes, auvents d'entrée
      ledge(kit, f, -1.1, 1.1, 3.2, h + 1.6, 0, 1, TOWERS[cell]);
      ledge(kit, f, -1.7, 1.7, 2.75, 3.1, 0, 2.2, 0xf2c200, true);
      ledge(kit, f, -w / 2, w / 2, h - 0.1, h + 0.5, -0.2, 0.25, TOWERS[cell], true);
      return;
    }
    ledge(kit, f, -w * 0.18, w * 0.18, 3.5, 3.75, 0, 2, 0xffffff, true);
    ledge(kit, f, -w / 2, w / 2, h - 0.2, h + 0.5, -0.2, 0.35, 0xf6f8f8, true);
  }

  /** Tour isolée : quatre faces, tranches répétées de 14,4 m, attique. `sides` pans (4 ou 8). */
  tower(x: number, z: number, r: number, h: number, yaw: number, cell: string, sides: 4 | 8 = 4, base = 'hall'): void {
    const q: XZ[] = [];
    for (let i = 0; i < sides; i++) {
      const a = yaw + ((i + 0.5) / sides) * Math.PI * 2;
      q.push([x + Math.sin(a) * r, z + Math.cos(a) * r]);
    }
    const n = Math.max(1, Math.round((h - 4.6) / 14.4));
    for (let i = 0; i < sides; i++) {
      const a = q[i];
      const b = q[(i + 1) % sides];
      this.blocks.panel(a, b, G, 4.6, base, 0xffffff, 12);
      for (let k = 0; k < n; k++) this.blocks.panel(a, b, 4.6 + ((h - 4.6) * k) / n, 4.6 + ((h - 4.6) * (k + 1)) / n, cell, 0xffffff, 12);
      if (i > 0 && i + 1 < sides) this.blocks.floor(q[0], a, b, h, 0xb8c6cc);
    }
    this.reserve(q);
  }

  /** Habille les faces d'un bâtiment rectangulaire (repère `m`) d'une cellule d'atlas, en saillie de `o` m. */
  clad(m: THREE.Matrix4, w: number, d: number, y0: number, y1: number, cell: string, bay: number, faces = 'NSEW'): void {
    const v = new THREE.Vector3();
    const P = (x: number, z: number): XZ => {
      v.set(x, 0, z).applyMatrix4(m);
      return [v.x, v.z];
    };
    const y = v.setFromMatrixPosition(m).y;
    const [a, b] = [w / 2 + 0.12, d / 2 + 0.12];
    for (const [k, p, q] of [['S', P(-a, b), P(a, b)], ['N', P(a, -b), P(-a, -b)], ['E', P(a, b), P(a, -b)], ['W', P(-a, -b), P(-a, b)]] as const) if (faces.includes(k)) this.blocks.panel(p, q, y + y0, y + y1, cell, 0xffffff, bay);
  }

  /** Remplit les arrière-plans. À appeler une fois monuments et rangées réservés. */
  *fill(): Steps<number> {
    return yield* fillSteps(this.blocks, {
      occupancy: this.occ,
      height: () => G,
      rand: this.rand,
      under: 0,
      accept: (x, z) => this.dist(x, z) < 84,
      districts: [
        { test: (x, z) => this.wet(x, z, 45) && z > -60, style: FILL.spree, cell: [30, 22], street: 7, height: FILL.spree.h },
        { test: () => true, style: FILL.kiez, cell: [32, 24], street: 7, height: FILL.kiez.h },
      ],
    });
  }

  // -------------------------------------------------------------------------
  // Arbres et passants
  // -------------------------------------------------------------------------

  /** Arbre, si le terrain s'y prête (ni sur la piste, ni dans l'eau, ni dans un mur, ni collé à un autre). */
  tree(x: number, z: number, s: number, margin = 2.4): boolean {
    if (this.dist(x, z) < this.W + margin || this.solid.at(x, z)) return false;
    if (this.trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 20)) return false;
    this.trees.push({ x, z, s });
    return true;
  }

  /** Sème `n` arbres dans un rectangle. */
  grove(x0: number, z0: number, x1: number, z1: number, n: number, avoid?: (x: number, z: number) => boolean): void {
    for (let k = 0, made = 0; k < n * 30 && made < n; k++) {
      const x = x0 + this.rand() * (x1 - x0);
      const z = z0 + this.rand() * (z1 - z0);
      if (avoid?.(x, z)) continue;
      if (this.tree(x, z, 1 + this.rand() * 0.6, 4)) made++;
    }
  }

  person(zone: CrowdZone, x: number, z: number, yaw: number, mode: CrowdMode, look: CrowdLook = {}): boolean {
    if (this.dist(x, z) < this.W + 0.8 || this.solid.at(x, z)) return false;
    this.crowds[zone].add(x, G, z, yaw, mode, look);
    return true;
  }

  /** `n` spectateurs accoudés au muret entre s0 et s1. */
  fans(zone: CrowdZone, s0: number, s1: number, side: 1 | -1, n: number, rows = 1): void {
    for (let i = 0; i < n; i++) {
      const s = s0 + ((s1 - s0) * (i + this.rand() * 0.8)) / n;
      const [x, z] = this.at(s, side * (this.W + 0.95 + (i % rows) * 0.95));
      this.person(zone, x, z, Math.atan2(-this.r.x * side, -this.r.z * side) + (this.rand() - 0.5) * 0.5, this.rand() < 0.6 ? 'cheer' : 'idle');
    }
  }

  /** Passants le long d'une ligne : marche ou petits groupes en conversation. */
  walkers(zone: CrowdZone, line: ReadonlyArray<XZ>, n: number, spread: number): void {
    for (let k = 0; k < n; k++) {
      const u = ((k + this.rand() * 0.9) / n) * (line.length - 1);
      const i = Math.min(line.length - 2, Math.floor(u));
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      const l = Math.hypot(bx - ax, bz - az) || 1;
      const off = (this.rand() - 0.5) * 2 * spread;
      const x = ax + (bx - ax) * (u - i) - ((bz - az) / l) * off;
      const z = az + (bz - az) * (u - i) + ((bx - ax) / l) * off;
      const yaw = Math.atan2(bx - ax, bz - az);
      if (this.rand() < 0.65) this.person(zone, x, z, yaw, 'walk', { range: 2.5 + this.rand() * 3 });
      else {
        this.person(zone, x, z, yaw + 1.4, 'idle');
        this.person(zone, x + 0.9, z + 0.3, yaw - 1.6, 'idle');
      }
    }
  }

  /** File d'attente de `n` personnes à partir de (x, z), vers (dx, dz). */
  queue(zone: CrowdZone, x: number, z: number, dx: number, dz: number, n: number): void {
    for (let i = 0; i < n; i++) this.person(zone, x + dx * i * 0.95 + (this.rand() - 0.5) * 0.3, z + dz * i * 0.95 + (this.rand() - 0.5) * 0.3, Math.atan2(-dx, -dz), 'idle');
  }

  /** Terrain libre pour un objet : ni piste, ni eau, ni mur, ni mobilier. */
  clear(x: number, z: number, margin = 1.2): boolean {
    return this.dist(x, z) > this.W + margin && !this.solid.at(x, z);
  }

  /** Guirlande au-dessus de la chaussée, à plus de 8,5 m : fanions multicolores ou lampions. */
  garland(s: number, kind: 'fanions' | 'lampions', reach = this.W + 4): void {
    const cols = [0xe2303a, 0xf6cf3a, 0x2fa39a, 0xffffff, 0x8a5fc0, 0xf08a3a].map((c) => new THREE.Color(c));
    const [ax, az] = this.at(s, -reach);
    const [bx, bz] = this.at(s, reach);
    const l = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / l;
    const uz = (bz - az) / l;
    const n = kind === 'fanions' ? 26 : 15;
    for (let k = 0; k < n; k++) {
      const u = ((k + 0.5) / n) * l;
      const y = 10.6 - 1.4 * Math.sin((u / l) * Math.PI);
      if (kind === 'lampions') {
        for (const g of [0, Math.PI]) this.kit.prim('cone4', ax + ux * u, y - 0.45 + (g ? -0.32 : 0.32), az + uz * u, 0.5, 0.64, 0.5, k % 2 ? 0xffd76a : [0xf0604a, 0x5fc0b0, 0xf08ab0][k % 3], 0.5, undefined, g);
        continue;
      }
      const P = (d: number, dy: number): THREE.Vector3 => new THREE.Vector3(ax + ux * (u + d), y + dy, az + uz * (u + d));
      for (const g of [1, -1]) this.kit.batch.tri(P(-0.5, 0), P(0.5, 0), P(0, -0.9), cols[k % 6], new THREE.Vector3(-uz * g, 0, ux * g));
    }
  }

  /** Points du trottoir entre s0 et s1, au latéral `lat`. */
  kerb(s0: number, s1: number, lat: number): XZ[] {
    const out: XZ[] = [];
    for (let s = s0; s <= s1; s += 9) out.push(this.at(s, lat));
    return out;
  }

  skyline(): THREE.Mesh | null {
    return createSkyline(-65, 0, BERLIN_SKYLINE, 1989);
  }
}
