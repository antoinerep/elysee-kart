/**
 * Hambourg — la ville autour de la piste : plan d'occupation, sols, bassins et canaux bordés de quais, rangées mitoyennes par
 * quartier (entrepôts à pignons les pieds dans l'eau, maisons de marchands, immeubles du port, théâtres), îlots de fond,
 * arbres, passants. La ville est à y = −`LAND_DROP`, l'eau 1,1 m plus bas ; le sol de conduite n'en dépend pas.
 * Outils génériques : props/common/.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { Skin, type V3 } from '../bruxelles/skin';
import { beerTable, tub } from '../berlin/street';
import { CityBlocks, fillSteps } from '../common/cityBlocks';
import { Crowd, type CrowdLook, type CrowdMode, type CrowdUmbrellas } from '../common/crowd';
import type { GroundKind } from '../common/groundDetail';
import { Occupancy, inPolygon, trackDistance, type XZ } from '../common/occupancy';
import { createSkyline } from '../common/skyline';
import { DirectBatch, type PropKit } from '../londres/kit';
import { awning, ledge } from '../londres/street';
import { inRect, placeY, type Rect } from './kit';
import { COPPER, FILL, HAMBOURG_SKYLINE, KAUF, WALLS, hambourgAtlas, type TownStyle } from './town';
import type { Steps } from '../../../core/steps';

const UP = new THREE.Vector3(0, 1, 0);
export const LAND_DROP = 0.1;
const G = -LAND_DROP;

/** Couleurs de sol, associées à un motif par `groundKind`. */
export const SOL = { dalle: 0xcfc8ba, pave: 0xa89a8a, rue: 0x777a80, place: 0xd8ceb8, beton: 0xb4b2aa, sable: 0xeedca4, pelouse: 0x82b356, quai: 0xb8a68e } as const;
const KINDS = new Map<number, GroundKind>([
  [SOL.dalle, 'slab'], [SOL.pave, 'sett'], [SOL.rue, 'asphalt'], [SOL.place, 'slab'], [SOL.beton, 'slab'], [SOL.sable, 'grass'], [SOL.pelouse, 'grass'], [SOL.quai, 'sett'],
]);
export const groundKind = (hex: number): GroundKind => KINDS.get(hex) ?? 'none';

export const rect = (x0: number, z0: number, x1: number, z1: number): XZ[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** Parc à conteneurs. */
export const YARD: Rect = { x0: -396, x1: -124, z0: 226, z1: 424 };
/** Rathausmarkt et trouée du Michel. */
export const MARKT: Rect = { x0: 16, x1: 62, z0: 14, z1: 62 };
export const MICHEL_GAP: Rect = { x0: -219, x1: -191, z0: -96, z1: -26 };

/** Espaces ouverts : rien n'y est construit par le remplissage automatique. */
const OPEN: ReadonlyArray<{ r: Rect; sol: number }> = [
  { r: MARKT, sol: SOL.place },
  { r: MICHEL_GAP, sol: SOL.place },
  { r: YARD, sol: SOL.beton },
  { r: { x0: -124, x1: -22, z0: 334, z1: 426 }, sol: SOL.beton },
  { r: { x0: -22, x1: 170, z0: 333, z1: 426 }, sol: SOL.dalle }, // Landungsbrücken et quai
  { r: { x0: -34, x1: 124, z0: -50, z1: -13 }, sol: SOL.dalle }, // promenade du départ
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

export type CrowdZone = 'kai' | 'speicher' | 'markt' | 'hafen' | 'kiez';

const BLOOMS = [0xe03a4a, 0xf6cf3a, 0xe8588a, 0xfff6e0];
const SHADES = [0xc8232c, 0xf6cf3a, 0x2f8a9a, 0xfbf3de];
const AWNINGS: Readonly<Record<string, number>> = { kaufRot: 0x2f7a6a, kaufWeiss: 0x2f5f9e, kaufFach: 0xc8762e, kaufDunkel: 0xc8382e, hafenTuerkis: 0x2f6f8e, hafenGelb: 0x2f7a5a, hafenCreme: 0x9a4f8a };
const NEON = [0xff4fa3, 0x33e0ff, 0xffe14d, 0xb05cff, 0x5dff8a, 0xff7a2f];
/** Largeur naturelle d'une façade (m). */
const bayOf = (cell: string): number => (cell.startsWith('speicher') ? 13 : cell.startsWith('kauf') ? 7.4 : cell.startsWith('hafen') ? 9 : cell.startsWith('kontor') ? 12 : cell.startsWith('buehne') || cell.startsWith('schuppen') ? 14 : 13);

/** Partie d'un polygone convexe du côté n·p ≤ c. */
function clip(poly: ReadonlyArray<XZ>, nx: number, nz: number, c: number): XZ[] {
  const out: XZ[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = a[0] * nx + a[1] * nz - c;
    const db = b[0] * nx + b[1] * nz - c;
    if (da <= 0) out.push(a);
    if (da * db < 0) {
      const f = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    }
  }
  return out;
}

/** Polygone convexe privé de rectangles : morceaux convexes, bords exacts. */
function minus(poly: ReadonlyArray<XZ>, rects: ReadonlyArray<Rect>): XZ[][] {
  let parts: XZ[][] = [[...poly]];
  for (const r of rects) {
    const next: XZ[][] = [];
    for (const p of parts) {
      const xs = p.map((q) => q[0]);
      const zs = p.map((q) => q[1]);
      if (Math.max(...xs) <= r.x0 || Math.min(...xs) >= r.x1 || Math.max(...zs) <= r.z0 || Math.min(...zs) >= r.z1) {
        next.push(p);
        continue;
      }
      const mid = clip(clip(p, 0, 1, r.z1), 0, -1, -r.z0);
      for (const q of [clip(p, 0, 1, r.z0), clip(p, 0, -1, -r.z1), clip(mid, 1, 0, r.x0), clip(mid, -1, 0, -r.x1)]) if (q.length >= 3) next.push(q);
    }
    parts = next;
  }
  return parts;
}

export class HambourgVille {
  readonly occ = new Occupancy(-600, -330, 340, 440, 1);
  readonly blocks: CityBlocks;
  readonly skin: Skin;
  readonly ground = new DirectBatch();
  readonly trees: Array<{ x: number; z: number; s: number }> = [];
  readonly maisons: Maison[] = [];
  readonly crowds: Record<CrowdZone, Crowd>;
  readonly dist: (x: number, z: number) => number;
  /** Bâti et mobilier : ni arbre ni passant. */
  private readonly solid = new Occupancy(-600, -330, 340, 440, 1);
  private wetSkip = 0;
  private readonly W: number;
  private readonly L: number;
  private readonly p = new THREE.Vector3();
  private readonly t = new THREE.Vector3();
  private readonly r = new THREE.Vector3();

  constructor(
    private readonly track: BuiltTrack,
    readonly kit: PropKit,
    private readonly neon: PropKit,
    private readonly rand: () => number,
    /** Plans d'eau visibles. */
    readonly water: ReadonlyArray<Rect>,
    readonly waterY: number,
    private readonly umbrellas: CrowdUmbrellas | null,
  ) {
    const sp = track.spline;
    this.W = track.wallHalfWidth;
    this.L = sp.length;
    this.dist = trackDistance(sp);
    const atlas = hambourgAtlas();
    this.blocks = new CityBlocks(atlas, rand);
    this.skin = new Skin(atlas);
    const crowd = (): Crowd => new Crowd(rand, undefined, umbrellas);
    this.crowds = { kai: crowd(), speicher: crowd(), markt: crowd(), hafen: crowd(), kiez: crowd() };
  }

  /** Emprise de la piste, des places et de l'eau : à appeler juste après la construction, avant tout bâtiment. */
  *markGround(): Steps<void> {
    this.occ.markTrack(this.track.spline, 2);
    yield;
    for (const { r } of OPEN) this.occ.markPolygon(rect(r.x0, r.z0, r.x1, r.z1));
    for (const w of this.water) {
      this.occ.markPolygon(rect(w.x0, w.z0, w.x1, w.z1));
      this.solid.markPolygon(rect(w.x0 - 0.9, w.z0 - 0.9, w.x1 + 0.9, w.z1 + 0.9));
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

  /** Bâti, mobilier ou eau en (x, z) ? */
  taken(x: number, z: number): boolean {
    return this.solid.at(x, z);
  }

  wet(x: number, z: number, margin = 0): boolean {
    return this.water.some((r) => inRect(r, x, z, margin));
  }

  // -------------------------------------------------------------------------
  // Sols et eaux
  // -------------------------------------------------------------------------

  private solAt(x: number, z: number): number {
    for (const { r, sol } of OPEN) if (inRect(r, x, z)) return sol;
    if (x < -424) return SOL.beton;
    if (x > 36 && z > 84) return SOL.pave; // Speicherstadt
    if (z < -48 && x > -200) return SOL.pave;
    return SOL.rue;
  }

  /** Polygone horizontal, privé des plans d'eau. */
  private slab(poly: ReadonlyArray<XZ>, y: number, c: THREE.Color): void {
    const V = (q: XZ): THREE.Vector3 => new THREE.Vector3(q[0], y, q[1]);
    for (const p of minus(poly, this.water)) for (let i = 1; i + 1 < p.length; i++) this.ground.tri(V(p[0]), V(p[i]), V(p[i + 1]), c, UP);
  }

  /** `deck` : abscisses du tablier mobile, sous lequel on voit le canal. */
  *buildGround(deck: readonly [number, number]): Steps<void> {
    this.strips();
    yield;
    this.underlay(deck);
    this.plain();
    this.basins();
  }

  /** Trottoirs de part et d'autre de la piste, à la place des talus ; sous le pont haubané, le sol continue. */
  private strips(): void {
    const n = Math.round(this.L / 4);
    const { W } = this;
    const low = [W + 0.4, W + 2.6, W + 6.5, W + 12, W + 24];
    const high = [0, 7, W + 0.4, W + 12, W + 24];
    const c = new THREE.Color();
    const S = (i: number): number => ((i % n) * this.L) / n;
    const raised = (i: number): boolean => {
      this.at(S(i), 0);
      return this.p.y > 0.12;
    };
    for (const side of [-1, 1])
      for (let i = 0; i < n; i++) {
        const up = raised(i) || raised(i + 1);
        const bands = up ? high : low;
        for (let k = 0; k + 1 < bands.length; k++) {
          const q = ([[0, k], [1, k], [1, k + 1], [0, k + 1]] as const).map(([d, b]) => this.at(S(i + d), side * bands[b]));
          const mx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4;
          const mz = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
          if (!up && q.some(([x, z]) => this.dist(x, z) < W + 0.3)) continue;
          if (this.dist(mx, mz) < (bands[k] + bands[k + 1]) / 2 - 2) continue; // autre portion plus proche
          const sol = this.solAt(mx, mz);
          c.setHex(up || sol === SOL.beton || sol === SOL.place ? sol : k === 0 ? SOL.quai : k === 1 ? SOL.dalle : k === 2 ? SOL.pave : sol);
          this.slab(q, G + (k === 0 && !up ? 0.02 : 0), c);
        }
      }
  }

  /** Sous-couche sombre de la piste : cache les joints (≤ 1 cm) laissés par la soudure de la chaussée. */
  private underlay([d0, d1]: readonly [number, number]): void {
    const sp = this.track.spline;
    const n = Math.round(this.L / 3);
    const c = new THREE.Color(0x4e5156);
    const { W } = this;
    const S = (i: number): number => ((i % n) * this.L) / n;
    const P = (i: number, lat: number): THREE.Vector3 => {
      const [x, z] = this.at(S(i), lat * (1 + 0.2 / W));
      return new THREE.Vector3(x, sp.surfaceY(S(i), lat) - 0.08, z);
    };
    const bent = (i: number): boolean => [-10, -5, 0, 5, 10].some((lat) => sp.surfaceY(S(i), -W) + ((sp.surfaceY(S(i), W) - sp.surfaceY(S(i), -W)) * (lat + W)) / (2 * W) > sp.surfaceY(S(i), lat) + 0.03);
    for (let i = 0; i < n; i++) {
      if (S(i + 1) > d0 && S(i) < d1) continue;
      const cuts = bent(i) || bent(i + 1) ? [-W, -11, -8, -4, 0, 4, 8, 11, W] : [-W, W];
      for (let k = 0; k + 1 < cuts.length; k++) this.ground.quad(P(i, cuts[k]), P(i + 1, cuts[k]), P(i + 1, cuts[k + 1]), P(i, cuts[k + 1]), c, UP);
    }
  }

  /** Nappe de sol au-delà, en grandes dalles redécoupées près de la piste et des places, percées des bassins. */
  private plain(): void {
    const c = new THREE.Color();
    const near = this.W + 17;
    const crosses = (x: number, z: number, h: number): boolean =>
      OPEN.some(({ r }) => x + h > r.x0 && x - h < r.x1 && z + h > r.z0 && z - h < r.z1 && !(x - h >= r.x0 && x + h <= r.x1 && z - h >= r.z0 && z + h <= r.z1));
    const tile = (x: number, z: number, s: number): void => {
      const mx = x + s / 2;
      const mz = z + s / 2;
      if (this.water.some((r) => x >= r.x0 && x + s <= r.x1 && z >= r.z0 && z + s <= r.z1)) return;
      const R = s * 0.7072;
      const d = this.dist(mx, mz);
      if (d + R < near) return;
      if (s > 4 && (d - R < near || (s > 8 && crosses(mx, mz, s / 2)))) {
        const q = s / 2;
        for (const dx of [0, q]) for (const dz of [0, q]) tile(x + dx, z + dz, q);
        return;
      }
      if (d < near) return;
      this.slab(rect(x, z, x + s, z + s), G - 0.03, c.setHex(this.solAt(mx, mz)));
    };
    const T = 128;
    for (let x = -10 * T; x < 8 * T; x += T) for (let z = -8 * T; z < 10 * T; z += T) if (Math.hypot(x + 64 + 130, z + 64 - 150) < 900) tile(x, z, T);
  }

  /** Eaux à reflets, murs de quai, margelles de pierre. */
  private basins(): void {
    const c = new THREE.Color();
    const y = this.waterY;
    const flat = (x0: number, z0: number, x1: number, z1: number, yy: number, hex: number): void => {
      this.ground.quad(new THREE.Vector3(x0, yy, z0), new THREE.Vector3(x1, yy, z0), new THREE.Vector3(x1, yy, z1), new THREE.Vector3(x0, yy, z1), c.setHex(hex), UP);
    };
    const rand = this.rand;
    for (const r of this.water) {
      const wide = r.z1 - r.z0 > 60;
      flat(r.x0, r.z0, r.x1, r.z1, y, wide ? 0x3f83a6 : 0x3b7f92);
      // reflets : traits clairs, plus serrés près de la piste
      const span = Math.min(r.x1, 330) - Math.max(r.x0, -560);
      const deep = wide ? 130 : r.z1 - r.z0 - 1;
      for (let k = 0, n = wide ? 170 : 60; k < n; k++) {
        const x = Math.max(r.x0, -560) + rand() * (span - 9);
        const z = r.z0 > 400 ? r.z0 + 0.5 + rand() ** 1.5 * deep : wide ? r.z1 - 1 - rand() ** 1.5 * deep : r.z0 + 0.4 + rand() * deep;
        const l = 2.5 + rand() * 6;
        flat(x, z, x + l, z + 0.2 + rand() * 0.25, y + 0.03, k % 3 ? 0x67aec6 : 0x9fd0dc);
      }
      const wall = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number): void => {
        this.ground.quad(new THREE.Vector3(x0, y - 0.2, z0), new THREE.Vector3(x1, y - 0.2, z1), new THREE.Vector3(x1, G + 0.05, z1), new THREE.Vector3(x0, G + 0.05, z0), c.setHex(0x8f7a66), new THREE.Vector3(nx, 0, nz));
        // margelle, interrompue sous la chaussée
        const l = Math.hypot(x1 - x0, z1 - z0);
        const n = Math.ceil(l / 4);
        let from = -1;
        for (let k = 0; k <= n; k++) {
          const f = (Math.min(k, n - 1) + 0.5) / n;
          const free = k < n && this.dist(x0 + (x1 - x0) * f, z0 + (z1 - z0) * f) > this.W + 3;
          if (free && from < 0) from = k;
          if (!free && from >= 0) {
            const [a, b] = [from / n, k / n];
            flat(Math.min(x0 + (x1 - x0) * a, x0 + (x1 - x0) * a - nx * 0.9), Math.min(z0 + (z1 - z0) * a, z0 + (z1 - z0) * a - nz * 0.9), Math.max(x0 + (x1 - x0) * b, x0 + (x1 - x0) * b - nx * 0.9), Math.max(z0 + (z1 - z0) * b, z0 + (z1 - z0) * b - nz * 0.9), G + 0.06, 0xe2d6be);
            from = -1;
          }
        }
      };
      wall(r.x0, r.z0, r.x1, r.z0, 0, 1);
      wall(r.x0, r.z1, r.x1, r.z1, 0, -1);
      wall(r.x0, r.z0, r.x0, r.z1, 1, 0);
      wall(r.x1, r.z0, r.x1, r.z1, -1, 0);
    }
  }

  /** Allée posée sur le sol. */
  path(line: ReadonlyArray<XZ>, half: number, sol: number): void {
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

  /** Immeubles mitoyens : coins partagés, hauteurs et façades variées, bouts habillés. */
  private run(line: Line, o: RowOpts, force = false): void {
    type Joint = { top: number; cell: string };
    const { style } = o;
    const [startCell, endCell] = o.ends ?? ['wandZiegel', 'wandPutz'];
    let prev: Joint | null = null;
    /** Façades récentes : pas deux fois la même à la suite. */
    const recent: string[] = [];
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
      if (end) {
        const cell = a ? endCell : startCell;
        wall(lo, hi.top, cell === 'same' ? hi.cell : cell, 0xffffff);
      } else wall(lo, hi.top, 'white', WALLS[hi.cell]);
    };
    while (s < line.s1 - 2) {
      let cell = '';
      for (let g = 0; g < 9 && (cell === '' || recent.includes(cell)); g++) cell = style.facades[Math.min(style.facades.length - 1, Math.floor(this.rand() * style.facades.length))];
      const [ax, az] = line.near(s);
      const [cx, cz] = line.near(s + 1);
      const k = Math.hypot(cx - ax, cz - az);
      const room = (line.s1 - s) * k;
      const bay = bayOf(cell);
      const w = room < bay * 1.5 ? room : room < bay * 2.3 ? room / 2 : bay * (0.93 + this.rand() * 0.16);
      const e = s + w / k;
      const poly = [line.near(s), line.near(e), line.far(e), line.far(s)];
      const mix = (a: XZ, b: XZ, f: number): XZ => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      const inset = Math.min(1, w * 0.2) / k;
      const [i0, i1] = [s + inset, e - inset];
      const test = [mix(line.near(i0), line.far(i0), 0.1), mix(line.near(i1), line.far(i1), 0.1), mix(line.near(i1), line.far(i1), 0.9), mix(line.near(i0), line.far(i0), 0.9)];
      const folded = (poly[2][0] - poly[3][0]) * (poly[1][0] - ax) + (poly[2][1] - poly[3][1]) * (poly[1][1] - az) < w * w * 0.3;
      if (w < 3.5 || folded || (!force && !this.occ.isFree(test))) {
        joint(s, prev, null);
        prev = null;
        s += 1.5;
        continue;
      }
      recent.push(cell);
      if (recent.length > Math.min(4, style.facades.length - 1)) recent.shift();
      const range = o.h ?? style.h;
      let h = range[0] + this.rand() * (range[1] - range[0]);
      if (style.tier) h = style.tier.baseH + Math.max(1, Math.round((h - style.tier.baseH) / (style.tier.h / 4))) * (style.tier.h / 4);
      // au bord de l'eau, le mur descend jusque dans le canal
      const mid = mix(poly[0], poly[1], 0.5);
      const f = this.house(poly, h, cell, style.tints[Math.floor(this.rand() * style.tints.length)], style, index);
      const cur: Joint = { top: G + h, cell };
      joint(s, prev, cur);
      if (o.relief !== false && this.dist(mid[0], mid[1]) < this.W + 60) this.dress(f, w, h, cell, index, o.terrace === true, this.dist(mid[0], mid[1]) < this.W + 34);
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
    const first = (poly[1][0] - poly[0][0]) * nz - (poly[1][1] - poly[0][1]) * nx > 0;
    const [L, R, BL, BR] = first ? [poly[0], poly[1], poly[3], poly[2]] : [poly[1], poly[0], poly[2], poly[3]];
    const f = placeY(F[0], G, F[1], Math.atan2(nx, nz));
    const at = (q: XZ, y: number): V3 => [q[0], y, q[1]];
    const top = G + h;
    const roof = style.roofColors[Math.floor(this.rand() * style.roofColors.length)];
    const back = index % 2 ? 'wandPutz' : 'wandZiegel';
    const sx: V3 = [R[0] - L[0], 0, R[1] - L[1]];
    const nsx: V3 = [-sx[0], 0, -sx[2]];
    if (style.tier) {
      const { h: th, base, baseH } = style.tier;
      for (const [a, b] of [[L, R], [BR, BL]] as const) {
        skin.quad(at(a, G), at(b, G), at(b, G + baseH), at(a, G + baseH), base);
        for (let y = G + baseH; y < top - 0.05; y += th) {
          const y1 = Math.min(top, y + th);
          skin.quad(at(a, y), at(b, y), at(b, y1), at(a, y1), cell, tint, [0, 0, 1, (y1 - y) / th]);
        }
      }
      skin.flat([at(L, top), at(R, top), at(BR, top), at(BL, top)], 0xa9b4b0, [0, 1, 0]);
      ledge(this.kit, f, -l * 0.25, l * 0.15, h, h + 2.6, -9, -3, 0xdfe3e0);
    } else if (style.top === 'pignon') {
      // pignon sur rue : faîtage perpendiculaire
      const split = KAUF.eave / KAUF.h;
      const rh = (l / 7.4) * 5.8;
      const ridge = top + rh * 0.86;
      skin.quad(at(L, G), at(R, G), at(R, top), at(L, top), cell, tint, [0, 0, 1, split]);
      skin.quad(at(BR, G), at(BL, G), at(BL, top), at(BR, top), back);
      const Fr = at(F, ridge);
      const Br = at(B, ridge);
      skin.quad(at(BL, top), at(L, top), Fr, Br, 'ziegel', roof);
      skin.quad(at(R, top), at(BR, top), Br, Fr, 'ziegel', roof);
      skin.flat([at(BL, top), at(BR, top), Br], WALLS[cell], [-nx, 0, -nz]);
      this.gable(f, l, h, rh, cell, tint, index % 3, split);
    } else {
      skin.quad(at(L, G), at(R, G), at(R, top), at(L, top), cell, tint);
      skin.quad(at(BR, G), at(BL, G), at(BL, top), at(BR, top), cell.startsWith('speicher') ? cell : back);
      const rh = style.roofHeight;
      if (style.top === 'faitage') {
        const [Lr, Rr] = [lerp(L, BL, 0.5), lerp(R, BR, 0.5)];
        skin.quad(at(L, top), at(R, top), at(Rr, top + rh), at(Lr, top + rh), style.roofCell, roof);
        skin.quad(at(BR, top), at(BL, top), at(Lr, top + rh), at(Rr, top + rh), style.roofCell, roof);
        skin.flat([at(BL, top), at(L, top), at(Lr, top + rh)], WALLS[cell], nsx);
        skin.flat([at(R, top), at(BR, top), at(Rr, top + rh)], WALLS[cell], sx);
      } else {
        const i = (q: XZ, r: XZ): XZ => lerp(q, r, 0.17);
        const [l1, r1, bl1, br1] = [i(L, BL), i(R, BR), i(BL, L), i(BR, R)];
        skin.quad(at(L, top), at(R, top), at(r1, top + rh), at(l1, top + rh), style.roofCell, roof);
        skin.quad(at(BR, top), at(BL, top), at(bl1, top + rh), at(br1, top + rh), 'ziegel', roof);
        skin.flat([at(l1, top + rh), at(r1, top + rh), at(br1, top + rh), at(bl1, top + rh)], 0x8d8f92, [0, 1, 0]);
        skin.flat([at(L, top), at(l1, top + rh), at(bl1, top + rh), at(BL, top)], WALLS[cell], nsx);
        skin.flat([at(R, top), at(r1, top + rh), at(br1, top + rh), at(BR, top)], WALLS[cell], sx);
      }
      if (index % 2 === 0 && style.chimneys > 0) {
        const m = f.clone().multiply(new THREE.Matrix4().makeTranslation(l * 0.32, h, -4.4));
        ledge(this.kit, m, -0.45, 0.45, 0, rh + 1.7, -0.9, 0.9, style.chimneyColor ?? 0xa8553c);
      }
    }
    // pieds dans l'eau : le mur descend sous le niveau du quai
    if (this.wet(F[0] + nx * 1.2, F[1] + nz * 1.2)) {
      const o = 0.02;
      const D = (q: XZ, y: number): V3 => [q[0] + nx * o, y, q[1] + nz * o];
      const base = (a: XZ, b: XZ): void => skin.quad(D(a, this.waterY - 0.1), D(b, this.waterY - 0.1), D(b, G + 0.1), D(a, G + 0.1), 'white', 0x8a7868);
      base(L, R);
    }
    this.maisons.push({ x: (F[0] + B[0]) / 2, z: (F[1] + B[1]) / 2, rotY: Math.atan2(nx, nz), w: l, h, d: Math.hypot(F[0] - B[0], F[1] - B[1]), cell });
    return f;
  }

  /** Pignon sur rue découpé (0 pointu à palan, 1 baroque à volutes, 2 en cloche), peint dans le haut de la cellule. */
  private gable(f: THREE.Matrix4, w: number, h: number, rh: number, cell: string, tint: number, shape: number, split: number): void {
    const outline: ReadonlyArray<readonly [number, number]> =
      shape === 0 ? [[0, 1], [0.9, 0.1], [0.98, 0.08]] : shape === 1 ? [[0, 1], [0.16, 1], [0.2, 0.8], [0.4, 0.66], [0.44, 0.76], [0.52, 0.76], [0.56, 0.5], [0.76, 0.4], [0.82, 0.46], [0.86, 0.46], [1.06, 0.02]] : [[0, 1], [0.12, 0.94], [0.3, 0.68], [0.55, 0.5], [0.76, 0.44], [0.9, 0.3], [1, 0.08]];
    const P = (u: number, y: number): V3 => {
      this.p.set((u * w) / 2, h + y * rh, 0.06).applyMatrix4(f);
      return [this.p.x, this.p.y, this.p.z];
    };
    const V = (y: number): number => split + (1 - split) * Math.min(1, y);
    for (let i = 0; i + 1 < outline.length; i++) {
      const [y0, a] = outline[i];
      const [y1, b] = outline[i + 1];
      if (y1 - y0 < 1e-3) continue;
      this.skin.quad(P(-a, y0), P(a, y0), P(b, y1), P(-b, y1), cell, tint, [0, V(y0), 1, V(y1)], [0.5 - a / 2, 0.5 + a / 2, 0.5 + b / 2, 0.5 - b / 2]);
    }
    if (shape === 0) {
      ledge(this.kit, f, -0.16, 0.16, h + rh * 0.62, h + rh * 0.62 + 0.3, 0, 1.5, 0x4a3326, true);
      ledge(this.kit, f, -0.03, 0.03, h + rh * 0.62 - 1.6, h + rh * 0.62, 1.3, 1.36, 0x2f3438);
    } else for (const y of shape === 1 ? [0.16, 0.52, 0.84] : [0.05]) {
      const u = shape === 1 ? (y < 0.2 ? 1 : y < 0.6 ? 0.78 : 0.48) : 1;
      ledge(this.kit, f, (-u * w) / 2, (u * w) / 2, h + y * rh, h + y * rh + 0.18, 0, 0.22, 0xfbf5e6);
    }
  }

  /** Relief : pignons à palan et tourelles des entrepôts, stores, terrasses, marquises et enseignes lumineuses. */
  private dress(f: THREE.Matrix4, w: number, h: number, cell: string, index: number, terrace: boolean, close: boolean): void {
    const { kit, skin, neon } = this;
    if (cell.startsWith('speicher')) {
      const dark = cell === 'speicherB' || cell === 'speicherK';
      const g = dark ? 'giebelDunkel' : 'giebelRot';
      const tone = COPPER[index % COPPER.length];
      const cap = 0xecd3a2;
      ledge(kit, f, -w / 2, w / 2, h - 0.35, h + 0.12, 0, 0.42, cap, true);
      const gw = Math.min(8, w * 0.62);
      const kind = index % 3;
      const roof = (hw: number, y0: number, top: number, z0: number, z1: number): void => {
        const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(f);
        for (const s of [-1, 1]) kit.quad(P(s * hw, y0, z1), P(s * hw, y0, z0), P(0, top, z0), P(0, top, z1), tone, new THREE.Vector3(s, 0.8, 0).transformDirection(f));
      };
      const slab = (a: number, b: number, y0: number, y1: number): void => {
        const P = (x: number, y: number): V3 => {
          this.p.set(x, h + y, 0.2).applyMatrix4(f);
          return [this.p.x, this.p.y, this.p.z];
        };
        const U = (x: number): number => 0.5 + x / gw;
        skin.quad(P(-a, y0), P(a, y0), P(b, y1), P(-b, y1), g, 0xffffff, [0, y0 / 8, 1, y1 / 8], [U(-a), U(a), U(b), U(-b)]);
      };
      if (kind === 0) {
        // pignon néogothique à gradins, couvertines de pierre et pinacles de cuivre
        for (const [a, y0, y1] of [[gw / 2, 0.1, 2.7], [gw * 0.36, 2.7, 4.6], [gw * 0.22, 4.6, 6.5]]) {
          slab(a, a, y0, y1);
          for (const s of [-1, 1]) {
            const inner = y1 > 6 ? 0 : a - gw * 0.14;
            ledge(kit, f, Math.min(s * a, s * inner) - 0.06, Math.max(s * a, s * inner) + 0.06, h + y1 - 0.05, h + y1 + 0.2, -0.3, 0.32, cap);
          }
        }
        roof(gw * 0.42, h + 0.3, h + 5.7, -7, 0);
        for (const s of [-1, 1]) kit.prim('cone4', s * (gw / 2 - 0.35), h + 3.7, -0.1, 0.42, 1.8, 0.42, tone, Math.PI / 4, f);
        kit.prim('cone4', 0, h + 7.6, -0.1, 0.42, 2.2, 0.42, tone, Math.PI / 4, f);
      } else if (kind === 1) {
        // Windenhaus : pignon pointu, toit de cuivre débordant qui abrite le treuil
        slab(gw * 0.4, gw * 0.4, 0.1, 3.3);
        slab(gw * 0.4, 0.05, 3.3, 7);
        roof(gw * 0.46, h + 2.9, h + 7.2, -7, 1.5);
      } else {
        // tourelles d'angle et petit fronton
        slab(gw * 0.3, gw * 0.3, 0.1, 3);
        slab(gw * 0.3, 0.05, 3, 5.4);
        roof(gw * 0.35, h + 2.7, h + 5.6, -5, 0.5);
        for (const s of [-1, 1]) {
          kit.cyl(s * (w / 2 - 1), h - 3.4, 0.1, 0.95, 5.6, WALLS[cell], f, 6);
          kit.cyl(s * (w / 2 - 1), h + 2, 0.1, 1.1, 0.25, cap, f, 6);
          kit.prim('cone8', s * (w / 2 - 1), h + 4.2, 0.1, 1.15, 3.9, 1.15, tone, 0, f);
        }
      }
      if (kind < 2 || cell === 'speicherN') {
        // treuil : poutre, câble, ballot suspendu
        const y = h + (kind === 0 ? 3.6 : kind === 1 ? 4 : 2.8);
        ledge(kit, f, -0.17, 0.17, y, y + 0.34, 0.2, 2.1, 0x33383c, true);
        const drop = 5 + ((index * 5) % 8);
        ledge(kit, f, -0.035, 0.035, y - drop, y, 1.75, 1.82, 0x2a2e32);
        if (close) kit.box(0, y - drop - 1, 1.78, 1.25, 1, 1, [0xd9b27a, 0xc8502e, 0x3f8f9a, 0xe8d6a8][index % 4], 0.3 * (index % 3), f);
      }
      if (close && !this.wet(f.elements[12] + f.elements[8] * 3, f.elements[14] + f.elements[10] * 3)) {
        if (index % 2) awning(kit, f, -w * 0.46, -w * 0.18, SHADES[index % 4], 3.7);
        // quai de chargement et caisses
        ledge(kit, f, w * 0.2, w * 0.44, 0, 0.9, 0, 1.6, 0x9a8f80);
        for (const [i, c] of [0xc89a5a, 0x8a5a36, 0xd8b070].entries()) ledge(kit, f, w * 0.22 + i * 0.95, w * 0.22 + i * 0.95 + 0.8, 0.9, 1.55 + (i % 2) * 0.35, 0.3, 1.1, c);
      } else if (close) {
        // passerelles de levage au-dessus du canal
        for (const y of [7.6, 13.2]) {
          ledge(kit, f, -1.2, 1.2, y, y + 0.12, 0, 0.9, 0x3a4044, true);
          ledge(kit, f, -1.2, 1.2, y + 0.8, y + 0.87, 0.84, 0.9, 0x3a4044);
        }
      }
      return;
    }
    if (cell.startsWith('buehne')) {
      const nc = NEON[index % NEON.length];
      const nc2 = NEON[(index * 5 + 2) % NEON.length];
      const y = (v: number): number => (v / 14) * h;
      ledge(kit, f, -w * 0.4, w * 0.4, y(4.15), y(5.3), 0, 2.6, 0xf8f1de, true);
      skin.panel(f, -w * 0.4, w * 0.4, y(4.2), y(5.28), 2.63, cell, [0.05, 4.22 / 14, 0.95, 5.28 / 14]);
      neon.box(0, y(5.3), 2.55, w * 0.8, 0.14, 0.14, nc, 0, f);
      neon.box(0, y(4.05), 2.55, w * 0.8, 0.14, 0.14, nc2, 0, f);
      for (let x = -w * 0.36; x <= w * 0.37; x += w * 0.12) neon.face(x, y(4.13) - 0.02, 2.66, 0.2, 0.2, 0xfff0b0, 0, f);
      // cadre de l'enseigne
      for (const v of [6, 8.72]) neon.face(0, y(v), 0.16, w * 0.79, 0.18, nc, 0, f);
      for (const s of [-1, 1]) neon.face(s * w * 0.392, y(6), 0.16, 0.18, y(2.8), nc, 0, f);
      // enseigne en drapeau : fût lumineux et motif
      const s = index % 2 ? 1 : -1;
      const sx = s * (w / 2 - 0.9);
      kit.box(sx, y(6.2), 1, 0.4, y(6.4), 1.7, 0x2a2433, 0, f);
      for (const z of [0.15, 1.85]) neon.box(sx, y(6.2), z, 0.5, y(6.4), 0.12, nc2, 0, f);
      for (let k = 0; k < 4; k++) for (const g of [-1, 1]) neon.face(sx + g * 0.22, y(6.7 + k * 1.45), 1, 0.9, 0.9, k % 2 ? nc : 0xffffff, (g * Math.PI) / 2, f);
      if (index % 3 === 0) {
        // étoile ou anneaux au faîte
        neon.prim('ring', 0, h + 2.6, 0.2, 2, 2, 2, nc, 0, f);
        neon.prim('ring', 0, h + 2.6, 0.24, 1.3, 1.3, 1.3, nc2, 0, f);
        kit.box(0, h, 0, 0.3, 1, 0.3, 0x2a2433, 0, f);
      } else if (index % 3 === 1) for (let k = 0; k < 5; k++) neon.prim('cone4', -3 + k * 1.5, h + 0.9 + (k === 2 ? 0.7 : k % 2 ? 0.35 : 0), 0.15, 0.62, 1.5, 0.12, k % 2 ? nc : nc2, 0, f);
      return;
    }
    if (cell.startsWith('hafen')) {
      const X = (u: number): number => (u / 9 - 0.5) * w;
      const Y = (v: number): number => (v / 17) * h;
      ledge(kit, f, -w / 2, w / 2, h - 0.8, h + 0.05, 0, 0.55, 0xfbf5e6, true);
      ledge(kit, f, X(2.5), X(6.5), Y(8.2) - 0.25, Y(8.2) - 0.05, 0, 1, 0xfbf5e6, true);
      ledge(kit, f, X(2.5), X(6.5), Y(8.2) + 0.5, Y(8.2) + 0.95, 0.82, 1.02, BLOOMS[index % 4]);
      if (index % 3 === 0) {
        // bow-window sur deux étages
        const [x0, x1, y0, y1] = [X(0.4), X(2.45), Y(4.5), Y(13.8)];
        skin.panel(f, x0, x1, y0, y1, 0.9, cell, [0.4 / 9, 4.5 / 17, 2.45 / 9, 13.8 / 17]);
        for (const [a, d] of [[x0, -1], [x1, 1]]) {
          const P = (y: number, z: number): THREE.Vector3 => new THREE.Vector3(a, y, z).applyMatrix4(f);
          kit.quad(P(y0, 0), P(y0, 0.9), P(y1, 0.9), P(y1, 0), WALLS[cell], new THREE.Vector3(d, 0, 0).transformDirection(f));
        }
        ledge(kit, f, x0 - 0.1, x1 + 0.1, y0 - 0.25, y0, 0, 1, 0xfbf5e6, true);
        ledge(kit, f, x0 - 0.15, x1 + 0.15, y1, y1 + 0.35, 0, 1.1, 0x7cc0a6);
      }
    } else if (cell.startsWith('schuppen')) {
      ledge(kit, f, -w / 2, w / 2, (4.9 / 8) * h, (4.9 / 8) * h + 0.2, 0, 2, 0x5a6066, true);
      ledge(kit, f, -w / 2, w / 2, 0, 0.8, 0, 1.4, 0xa8a196);
      return;
    } else if (cell.startsWith('city')) {
      ledge(kit, f, -w * 0.2, w * 0.2, 3.5, 3.75, 0, 2, 0xffffff, true);
      ledge(kit, f, -w / 2, w / 2, h - 0.2, h + 0.5, -0.2, 0.35, 0xf3f0e6, true);
      for (const y of [5.4, 12.6]) if (y + 2 < h) ledge(kit, f, w * 0.02, w * 0.3, y, y + 0.9, 0, 1.3, 0xd6e6ea, true);
      return;
    } else if (cell.startsWith('kontor')) {
      ledge(kit, f, -w / 2, w / 2, h - 0.6, h + 0.05, 0, 0.6, 0xecd3a2, true);
      return;
    }
    const tone = AWNINGS[cell];
    const kauf = cell.startsWith('kauf');
    const [u0, u1] = kauf ? [-0.48, 0.22] : [-0.47, 0.26];
    if (tone !== undefined) awning(kit, f, w * u0, w * u1, tone, (kauf ? 2.85 / 13.5 : 2.95 / 17) * h);
    if (terrace && tone !== undefined && index % 2 === 0) {
      // la terrasse tient entre la façade et le mur de la piste
      const tz = Math.min(3, this.dist(f.elements[12], f.elements[14]) - this.W - 1.6);
      for (const [i, u] of [w * -0.3, w * 0.12].entries()) {
        beerTable(kit, f, u, tz, i === index % 4 >> 1 ? SHADES[index % 4] : null);
        const P = new THREE.Vector3(u, 0, tz).applyMatrix4(f);
        this.solid.markDisk(P.x, P.z, 1.3);
      }
    } else if (close && index % 2) tub(kit, f, w * 0.42, 0.9, BLOOMS[index % 4]);
  }

  /** Remplit les arrière-plans. À appeler une fois monuments et rangées réservés. */
  *fill(): Steps<number> {
    const under = { under: 0 };
    const n = yield* fillSteps(this.blocks, {
      occupancy: this.occ,
      height: () => G,
      rand: this.rand,
      ...under,
      // autour du pont, la vue plonge : la ville va plus loin
      accept: (x, z) => {
        const d = this.dist(x, z);
        return d > this.W + 7 && d < (x < -230 && z > 0 && z < 260 ? 185 : 84);
      },
      districts: [
        { test: (x) => x < -424, style: FILL.hafen, cell: [38, 22], street: 12, height: FILL.hafen.h },
        { test: (x, z) => x > 40 && z > 84, style: FILL.speicher, cell: [32, 22], street: 7, height: FILL.speicher.h },
        { test: (x) => x < -170, style: FILL.neustadt, cell: [34, 24], street: 8, height: FILL.neustadt.h },
        { test: () => true, style: FILL.stadt, cell: [32, 24], street: 7, height: FILL.stadt.h },
      ],
    });
    return n;
  }

  // -------------------------------------------------------------------------
  // Arbres et passants
  // -------------------------------------------------------------------------

  tree(x: number, z: number, s: number, margin = 2.4): boolean {
    if (this.dist(x, z) < this.W + margin || this.solid.at(x, z)) return false;
    if (this.trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 20)) return false;
    this.trees.push({ x, z, s });
    return true;
  }

  person(zone: CrowdZone, x: number, z: number, yaw: number, mode: CrowdMode, look: CrowdLook = {}): boolean {
    if (this.dist(x, z) < this.W + 0.8 || this.solid.at(x, z)) return false;
    if (this.umbrellas && this.wetSkip++ % 3 === 0) return false; // un tiers des gens reste au sec
    this.crowds[zone].add(x, G, z, yaw, mode, look);
    return true;
  }

  /** `n` spectateurs accoudés au muret entre s0 et s1. */
  fans(zone: CrowdZone, s0: number, s1: number, side: 1 | -1, n: number, look: CrowdLook = {}): void {
    for (let i = 0; i < n; i++) {
      const s = s0 + ((s1 - s0) * (i + this.rand() * 0.8)) / n;
      const [x, z] = this.at(s, side * (this.W + 0.95));
      this.person(zone, x, z, Math.atan2(-this.r.x * side, -this.r.z * side) + (this.rand() - 0.5) * 0.5, this.rand() < 0.6 ? 'cheer' : 'idle', look);
    }
  }

  /** Passants le long d'une ligne : marche ou petits groupes en conversation. */
  walkers(zone: CrowdZone, line: ReadonlyArray<XZ>, n: number, spread: number, look: CrowdLook = {}): void {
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
      if (this.rand() < 0.65) this.person(zone, x, z, yaw, 'walk', { range: 2.5 + this.rand() * 3, ...look });
      else {
        this.person(zone, x, z, yaw + 1.4, 'idle', look);
        this.person(zone, x + 0.9, z + 0.3, yaw - 1.6, 'idle', look);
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

  /** Points du trottoir entre s0 et s1, au latéral `lat`. */
  kerb(s0: number, s1: number, lat: number): XZ[] {
    const out: XZ[] = [];
    for (let s = s0; s <= s1; s += 9) out.push(this.at(s, lat));
    return out;
  }

  inOpen(x: number, z: number): boolean {
    return OPEN.some(({ r }) => inRect(r, x, z)) || inPolygon(rect(-600, 425, 340, 440), x, z);
  }

  skyline(): THREE.Mesh | null {
    return createSkyline(-130, 150, HAMBOURG_SKYLINE, 1189);
  }
}
