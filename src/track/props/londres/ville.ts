/**
 * Londres — la ville autour de la piste : plan d'occupation, sols (dalles, rues, pelouses, quais), Tamise, rangées de
 * maisons mitoyennes, remplissage des quartiers, jardins, passants sous la bruine. Aucun point de la piste ne doit
 * montrer le vide derrière la première rangée. Outils génériques : src/track/props/common/.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { CityBlocks, fillSteps } from '../common/cityBlocks';
import { Crowd, addPigeons, type CrowdLook, type CrowdMode, type CrowdUmbrellas } from '../common/crowd';
import type { GroundKind } from '../common/groundDetail';
import { Occupancy, inPolygon, trackDistance, type XZ } from '../common/occupancy';
import { createSkyline } from '../common/skyline';
import { DirectBatch, LON, PropKit, distToPolyline, lowDome, placeY } from './kit';
import { LONDON, THAMES } from './layout';
import {
  awning, basket, bench, embankmentLamp, flag, flowerBed, hangingSign, hoist, iceCreamVan, ledge, narrowboat, portico, railings, stall,
} from './street';
import { CITY, CRESCENT, DOCKS, GEORGIAN, LONDON_SKYLINE, MANSIONS, MEWS, WHITEHALL, londonAtlas, type TownStyle } from './town';
import type { Steps } from '../../../core/steps';

const UP = new THREE.Vector3(0, 1, 0);
/** Niveau du sol de la ville : 10 cm sous la chaussée (la physique, elle, ne connaît que la piste). */
export const LAND_Y = -0.1;

/** Couleurs de sol, associées à un motif par `groundKind`. */
export const SOL = { trottoir: 0xb7b0a3, rue: 0x62676e, pelouse: 0x74a350, sable: 0xcdbf9e, quai: 0xc2bbac, pave: 0x8f8b84 } as const;
const KINDS = new Map<number, GroundKind>([
  [SOL.trottoir, 'slab'], [SOL.quai, 'slab'], [SOL.rue, 'asphalt'], [SOL.pelouse, 'grass'], [SOL.sable, 'grass'], [SOL.pave, 'sett'],
]);
export const groundKind = (hex: number): GroundKind => KINDS.get(hex) ?? 'none';

const rect = (x0: number, z0: number, x1: number, z1: number): XZ[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** Espaces ouverts : polygone et sol. Rien n'y est construit par le remplissage automatique. */
const OPEN: ReadonlyArray<{ poly: ReadonlyArray<XZ>; sol: number }> = [
  { poly: [[-184, -64], [-146, -64], [-144, -34], [-134, -6], [-112, 12], [-112, 24], [-184, 30]], sol: SOL.pelouse }, // Parliament Square
  { poly: rect(-134, 24, -72, 238), sol: SOL.pelouse }, // jardins de la tour Victoria
  { poly: [[-117, -70], [-74, -70], [-74, -14], [-104, -14], [-114, -26]], sol: SOL.pelouse }, // square du pont
  { poly: rect(-8, -152, 48, -30), sol: SOL.pelouse }, // Jubilee Gardens
  { poly: [[73, -62], [134, -62], [134, -137], [96, -137], [80, -128], [73, -112]], sol: SOL.pelouse }, // jardin du coude
  { poly: [[96, -376], [112, -356], [172, -356], [190, -376], [160, -390], [124, -390]], sol: SOL.pelouse }, // square géorgien
  { poly: [[311, -327], [428, -327], [428, -270], [311, -270]], sol: SOL.pelouse }, // Tour de Londres
  { poly: [[-117, -326], [-74, -326], [-74, -284], [-117, -284]], sol: SOL.pave }, // Piccadilly
  { poly: [[2, -210], [428, -210], [428, -163], [92, -163], [66, -152], [2, -152]], sol: SOL.quai }, // promenade de la South Bank
];

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Élargissement (m) du fleuve côté South Bank : la rive s'approche de la piste là où elle la longe. Décor seul. */
const bulge = (x: number): number => 11 * smooth(100, 135, x) * (1 - smooth(362, 396, x));

/** Axe adouci de la Tamise, du sud vers l'est, un point tous les ≈ 10 m. */
function riverAxis(): XZ[] {
  let pts: XZ[] = [];
  for (let i = 0; i + 1 < THAMES.pts.length; i++) {
    const [ax, az] = THAMES.pts[i];
    const [bx, bz] = THAMES.pts[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 10));
    for (let k = 0; k < n; k++) pts.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  pts = pts.filter(([x, z]) => z < 430 && x < 780);
  for (let r = 0; r < 5; r++) pts = pts.map((p, i) => (i === 0 || i === pts.length - 1 ? p : [(pts[i - 1][0] + 2 * p[0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * p[1] + pts[i + 1][1]) / 4]));
  return pts;
}

/** À moins de `r` m de la ligne ? (carrés de distances, arrêt au premier tronçon assez proche) */
function nearLine(line: ReadonlyArray<XZ>, x: number, z: number, r: number): boolean {
  if (r <= 0) return false;
  const r2 = r * r;
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i];
    const dx = line[i + 1][0] - ax;
    const dz = line[i + 1][1] - az;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const px = ax + dx * u - x;
    const pz = az + dz * u - z;
    if (px * px + pz * pz < r2) return true;
  }
  return false;
}

export interface HouseSpot {
  /** Repère au milieu de la façade, au sol, +z vers la rue. */
  f: THREE.Matrix4;
  w: number;
  h: number;
  cell: string;
  index: number;
}

export interface Slot {
  /** Abscisse (m) du milieu et largeur du bâtiment particulier. */
  s: number;
  w: number;
  build(f: THREE.Matrix4): void;
}

export interface RowSpec {
  s0: number;
  s1: number;
  side: 1 | -1;
  /** Retrait de la façade derrière le mur de piste et profondeur (m). */
  setback: number;
  depth: number;
  style: TownStyle;
  slots?: ReadonlyArray<Slot>;
  relief?(spot: HouseSpot): void;
}

/** Une foule par rive et par quartier : seules celles du voisinage sont dessinées. */
export type CrowdZone = 'ouest' | 'sud' | 'nord' | 'centre';

export class LondonVille {
  readonly occ = new Occupancy(-420, -720, 760, 420, 1);
  readonly blocks: CityBlocks;
  readonly ground = new DirectBatch();
  readonly trees: Array<{ x: number; z: number; s: number }> = [];
  readonly crowds: Record<CrowdZone, Crowd>;
  readonly river = riverAxis();
  private readonly riverCells = new Map<number, number>();
  houses = 0;
  private readonly solid = new Occupancy(-420, -720, 760, 420, 1);
  private readonly dist: (x: number, z: number) => number;
  private readonly W: number;
  private readonly L: number;
  private readonly p = new THREE.Vector3();
  private readonly t = new THREE.Vector3();
  private readonly r = new THREE.Vector3();

  constructor(
    private readonly track: BuiltTrack,
    private readonly kit: PropKit,
    private readonly waterY: number,
    private readonly rand: () => number,
    /** Jour de couronnement : chapeaux au lieu de parapluies, promenade dégagée pour le carrosse. */
    private readonly hats: CrowdUmbrellas | null = null,
  ) {
    this.W = track.wallHalfWidth;
    this.L = track.spline.length;
    this.dist = trackDistance(track.spline);
    this.blocks = new CityBlocks(londonAtlas(), rand);
    const umbrellas = { share: 0.55, colors: [0x20242b, 0x20242b, 0xd0161c, 0x2a62b8, 0xf2c200, 0x2f8f6a, 0xe86a9a, 0xf4f0e6] };
    const crowd = (): Crowd => (hats ? new Crowd(rand, undefined, null, null, hats) : new Crowd(rand, undefined, umbrellas));
    this.crowds = { ouest: crowd(), sud: crowd(), nord: crowd(), centre: crowd() };
    this.occ.markTrack(track.spline, 2.2);
    for (const { poly } of OPEN) this.occ.markPolygon(poly);
    for (const [x, z] of this.river) this.occ.markDisk(x, z, THAMES.half + 7.5);
    for (let x = 105; x < 392; x += 8) this.occ.markDisk(x, -231 + bulge(x), THAMES.half + 7.5);
  }

  // -------------------------------------------------------------------------
  // Repères
  // -------------------------------------------------------------------------

  /** Point du plan à l'abscisse s et au latéral `lat`. */
  at(s: number, lat: number): XZ {
    this.track.spline.frameAt(((s % this.L) + this.L) % this.L, this.p, this.t, this.r);
    return [this.p.x + this.r.x * lat, this.p.z + this.r.z * lat];
  }

  /** Repère au sol de la ville, +z vers la chaussée (+ `turn` rad). */
  frame(s: number, lat: number, turn = 0): THREE.Matrix4 {
    const [x, z] = this.at(s, lat);
    const g = lat > 0 ? -1 : 1;
    return placeY(x, LAND_Y, z, Math.atan2(this.r.x * g, this.r.z * g) + turn);
  }

  inWater(x: number, z: number, m = 0): boolean {
    if (this.riverWithin(x, z, THAMES.half + m)) return true;
    return x > 100 && x < 396 && z > -232 && z < -231 + THAMES.half + bulge(x) + m;
  }

  /** À moins de `r` m de l'axe du fleuve ? Les cases de 16 m tranchent la plupart des questions sans calcul exact. */
  private riverWithin(x: number, z: number, r: number): boolean {
    const i = Math.floor(x / 16);
    const k = Math.floor(z / 16);
    const key = i * 4096 + k;
    let d = this.riverCells.get(key);
    if (d === undefined) this.riverCells.set(key, (d = distToPolyline(this.river, i * 16 + 8, k * 16 + 8)));
    if (d - 11.32 > r) return false;
    if (d + 11.32 < r) return true;
    return nearLine(this.river, x, z, r);
  }

  /** Demi-largeur (m) entre les murs de piste. */
  get wallHalf(): number {
    return this.W;
  }

  /** Terrain déjà bâti ou réservé ? */
  isSolid(x: number, z: number): boolean {
    return this.solid.at(x, z);
  }

  /** Petit obstacle : ni passant ni arbre à moins de `r` m. */
  block(x: number, z: number, r: number): void {
    this.solid.markDisk(x, z, r);
  }

  /** Interdit un terrain aux immeubles et aux passants. */
  reserve(poly: ReadonlyArray<XZ>): void {
    this.occ.markPolygon(poly);
    this.solid.markPolygon(poly);
  }

  // -------------------------------------------------------------------------
  // Sols
  // -------------------------------------------------------------------------

  private solAt(x: number, z: number): number {
    for (const { poly, sol } of OPEN) if (inPolygon(poly, x, z)) return sol;
    return SOL.rue;
  }

  /** `skip` : abscisses des bascules, sans sous-couche. */
  *buildGround(skip: readonly [number, number]): Steps<void> {
    this.strips();
    yield;
    this.underlay(skip);
    this.plain();
    yield;
    this.water();
  }

  /** Trottoirs de part et d'autre de la piste, à la place des talus de TrackBuilder. */
  private strips(): void {
    const n = Math.round(this.L / 4);
    const { W } = this;
    const bands = [W + 0.45, W + 4.6, W + 9, W + 16, W + 24];
    const c = new THREE.Color();
    const q = [0, 1, 2, 3].map(() => new THREE.Vector3());
    for (const side of [-1, 1])
      for (let i = 0; i < n; i++)
        for (let k = 0; k + 1 < bands.length; k++) {
          let ok = true;
          let mx = 0;
          let mz = 0;
          for (const [j, [ds, b]] of ([[0, k], [1, k], [1, k + 1], [0, k + 1]] as const).entries()) {
            const [x, z] = this.at(((i + ds) * this.L) / n, side * bands[b]);
            if (this.dist(x, z) < W + 0.35 || this.inWater(x, z, -0.2)) ok = false;
            q[j].set(x, LAND_Y + (k === 0 && b === 0 ? 0.05 : 0), z);
            mx += x / 4;
            mz += z / 4;
          }
          if (!ok) continue;
          const sol = this.solAt(mx, mz);
          c.setHex(k === 0 || (k === 1 && sol === SOL.rue) ? SOL.trottoir : sol);
          this.ground.quad(q[0], q[1], q[2], q[3], c, UP);
        }
  }

  /** Sous-couche sombre de la piste : cache les joints (≤ 1 cm) laissés par la soudure de la chaussée. */
  private underlay([a, b]: readonly [number, number]): void {
    const sp = this.track.spline;
    const n = Math.round(this.L / 3);
    const c = new THREE.Color(0x45484d);
    const P = (i: number, side: number): THREE.Vector3 => {
      const s = ((i % n) * this.L) / n;
      const [x, z] = this.at(s, side * (this.W + 0.2));
      return new THREE.Vector3(x, sp.baseY(s) - 0.08, z);
    };
    for (let i = 0; i < n; i++) {
      const s = ((i + 0.5) * this.L) / n;
      if (s > a - 2.5 && s < b + 2.5) continue;
      this.ground.quad(P(i, -1), P(i + 1, -1), P(i + 1, 1), P(i, 1), c, UP);
    }
  }

  /** Nappe de sol au-delà, en grandes dalles redécoupées près de l'eau, de la piste et des jardins. */
  private plain(): void {
    const c = new THREE.Color();
    const y = LAND_Y - 0.03;
    const near = this.W + 17;
    const loops = OPEN.map(({ poly }) => [...poly, poly[0]]);
    const tile = (x: number, z: number, s: number): void => {
      const mx = x + s / 2;
      const mz = z + s / 2;
      const R = s * 0.7072;
      const d = this.dist(mx, mz);
      if (d + R < near) return;
      const wet = this.inWater(mx, mz, R);
      if (wet && [[x, z], [x + s, z], [x, z + s], [x + s, z + s], [mx, mz]].every(([px, pz]) => this.inWater(px, pz))) return;
      if (s > 8 && (d - R < near || wet || loops.some((l) => nearLine(l, mx, mz, R)))) {
        const q = s / 2;
        for (const dx of [0, q]) for (const dz of [0, q]) tile(x + dx, z + dz, q);
        return;
      }
      if (d < near) return;
      if (wet && [[x, z], [x + s, z], [x, z + s], [x + s, z + s]].some(([px, pz]) => this.inWater(px, pz))) return;
      c.setHex(this.solAt(mx, mz));
      this.ground.quad(new THREE.Vector3(x, y, z), new THREE.Vector3(x + s, y, z), new THREE.Vector3(x + s, y, z + s), new THREE.Vector3(x, y, z + s), c, UP);
    };
    const S = 128;
    for (let x = 155 - S * 5; x < 155 + S * 5; x += S) for (let z = -170 - S * 5; z < -170 + S * 5; z += S) tile(x, z, S);
  }

  /** Bords du fleuve décalés de `off` m vers la terre (gauche = rive nord et ouest, droite = South Bank). */
  bank(side: 1 | -1, off: number): XZ[] {
    const pts = this.river;
    return pts.map(([x, z], i) => {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const h = side * (THAMES.half + off + (side > 0 ? bulge(x) : 0));
      return [x - ((b[1] - a[1]) / l) * h, z + ((b[0] - a[0]) / l) * h] as const;
    });
  }

  /** Eau en filets de teintes voisines, reflets, murs de quai, berges dallées. */
  private water(): void {
    const L = this.bank(-1, 0);
    const R = this.bank(1, 0);
    const Y = this.waterY;
    const tones = [0x5f8f9c, 0x6b9ba6, 0x568592, 0x74a4ad];
    const mix = (a: XZ, b: XZ, f: number): XZ => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    const lanes = 6;
    for (let i = 0; i + 1 < L.length; i++) {
      for (let k = 0; k < lanes; k++) {
        const tone = k === 0 ? 0x4f7a80 : k === lanes - 1 ? 0x54818a : tones[(k * 3 + ((i + k * 5) >> 3)) % 4];
        const a = mix(L[i], R[i], k / lanes);
        const b = mix(L[i + 1], R[i + 1], k / lanes);
        const c = mix(L[i + 1], R[i + 1], (k + 1) / lanes);
        const d = mix(L[i], R[i], (k + 1) / lanes);
        this.blocks.floor(a, b, c, Y, tone);
        this.blocks.floor(a, c, d, Y, tone);
      }
      // rides claires
      for (let k = 0; k < 3; k++) {
        const f = 0.08 + this.rand() * 0.84;
        const a = mix(L[i], R[i], f);
        const b = mix(L[i + 1], R[i + 1], f);
        const u = this.rand() * 0.4;
        const p = mix(a, b, u);
        const q = mix(a, b, u + 0.35 + this.rand() * 0.25);
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const nx = (-(q[1] - p[1]) / l) * 0.22;
        const nz = ((q[0] - p[0]) / l) * 0.22;
        this.blocks.floor([p[0] - nx, p[1] - nz], q, [p[0] + nx, p[1] + nz], Y + 0.03, 0xb9d2d6);
      }
    }
    const c = new THREE.Color();
    for (const side of [-1, 1] as const) {
      const edge = side < 0 ? L : R;
      const outer = this.bank(side, 13);
      for (let i = 0; i + 1 < edge.length; i++) {
        const [a, b] = [edge[i], edge[i + 1]];
        // vu depuis l'eau : la rive est derrière le mur
        const [l, r] = side < 0 ? [a, b] : [b, a];
        this.blocks.panel(l, r, Y - 0.2, LAND_Y + 0.04, 'quai', 0xffffff, 4);
        if ([a, b, outer[i], outer[i + 1]].some(([x, z]) => this.dist(x, z) < this.W + 0.5)) continue;
        const v = (q: XZ): THREE.Vector3 => new THREE.Vector3(q[0], LAND_Y + 0.02, q[1]);
        this.ground.quad(v(a), v(b), v(outer[i + 1]), v(outer[i]), c.setHex(SOL.quai), UP);
      }
    }
  }

  /** Allée ou esplanade posée sur la pelouse. */
  path(line: ReadonlyArray<XZ>, half: number, sol: number = SOL.sable): void {
    const c = new THREE.Color(sol);
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      const l = Math.hypot(bx - ax, bz - az);
      const nx = (-(bz - az) / l) * half;
      const nz = ((bx - ax) / l) * half;
      const v = (x: number, z: number): THREE.Vector3 => new THREE.Vector3(x, LAND_Y + 0.03, z);
      this.ground.quad(v(ax - nx, az - nz), v(bx - nx, bz - nz), v(bx + nx, bz + nz), v(ax + nx, az + nz), c, UP);
    }
  }

  // -------------------------------------------------------------------------
  // Immeubles
  // -------------------------------------------------------------------------

  /** Mur vertical de a à b tourné vers `to`. */
  private wall(a: XZ, b: XZ, y0: number, y1: number, cell: string, color: number, to: XZ): void {
    const facing = -(b[1] - a[1]) * to[0] + (b[0] - a[0]) * to[1] > 0;
    if (facing) this.blocks.panel(a, b, y0, y1, cell, color);
    else this.blocks.panel(b, a, y0, y1, cell, color);
  }

  /**
   * Rangée de maisons mitoyennes le long de la piste : coins partagés (aucun jour dans les virages), hauteurs et
   * façades variées, murs coupe-feu dépassant des toits et souches de cheminées à chaque mitoyenneté.
   */
  row(o: RowSpec): void {
    const near = o.side * (this.W + o.setback);
    const far = o.side * (this.W + o.setback + o.depth);
    const slots = [...(o.slots ?? [])].sort((a, b) => a.s - b.s);
    type Joint = { h: number; top: number };
    let prev: Joint | null = null;
    let s = o.s0;
    let index = 0;
    const along = (q: number): XZ => {
      this.at(q, 0);
      return [this.t.x, this.t.z];
    };
    const joint = (q: number, a: Joint | null, b: Joint | null): void => {
      if (!a && !b) return;
      const f = this.at(q, near);
      const g = this.at(q, far);
      const [tx, tz] = along(q);
      const mix = (u: number): XZ => [f[0] + (g[0] - f[0]) * u, f[1] + (g[1] - f[1]) * u];
      const y = (h: number): number => LAND_Y + h;
      const lo = Math.min(a?.h ?? 0, b?.h ?? 0);
      const hi = Math.max(a?.h ?? 0, b?.h ?? 0);
      const top = Math.max(a?.top ?? 0, b?.top ?? 0) + 0.3;
      const to: XZ = (a?.h ?? 0) < (b?.h ?? 0) ? [-tx, -tz] : [tx, tz];
      if (hi - lo > 0.05) this.wall(f, g, y(lo), y(hi), lo === 0 ? (index % 2 ? 'pignonPub' : 'pignon') : 'white', lo === 0 ? 0xffffff : 0x9a7258, to);
      if (top - hi < 0.6) return;
      for (const d of [1, -1]) this.wall(mix(0.06), mix(0.94), y(hi) - 0.02, y(top), 'white', 0xa98468, [tx * d, tz * d]);
      const [cx, cz] = mix(0.42);
      const m = placeY(cx, y(hi), cz, Math.atan2(tx, tz));
      const H = top - hi + 1.3;
      ledge(this.kit, m, -1.2, 1.2, 0, H, -0.45, 0.45, 0x8f5d45);
      for (const x of [-0.65, 0.65]) ledge(this.kit, m, x - 0.17, x + 0.17, H, H + 0.6, -0.17, 0.17, 0xd08050);
    };
    while (s < o.s1 - 2) {
      const k = Math.hypot(this.at(s + 1, near)[0] - this.at(s, near)[0], this.at(s + 1, near)[1] - this.at(s, near)[1]);
      while (slots.length > 0 && slots[0].s + slots[0].w / 2 < s) slots.shift();
      const slot = slots[0];
      const stop = slot ? Math.min(o.s1, slot.s - slot.w / 2 / k) : o.s1;
      const special = slot !== undefined && stop - s < 0.7;
      const room = (stop - s) * k;
      const w = special ? slot.w : room < o.style.bay * 1.6 ? room : room < o.style.bay * 2.4 ? room / 2 : o.style.bay * (0.96 + this.rand() * 0.08);
      const e = s + w / k;
      const poly = [this.at(s, near), this.at(e, near), this.at(e, far), this.at(s, far)];
      const inset = Math.min(1, w * 0.2) / k;
      const test = [this.at(s + inset, near + o.side * 0.8), this.at(e - inset, near + o.side * 0.8), this.at(e - inset, far - o.side), this.at(s + inset, far - o.side)];
      if (!this.occ.isFree(test)) {
        joint(s, prev, null);
        prev = null;
        s = special ? e : s + 1.5;
        if (special) slots.shift();
        continue;
      }
      const [ax, az] = poly[0];
      const [bx, bz] = poly[1];
      const f = placeY((ax + bx) / 2, LAND_Y, (az + bz) / 2, 0);
      {
        const l = Math.hypot(bx - ax, bz - az);
        let nx = -(bz - az) / l;
        let nz = (bx - ax) / l;
        const [mx, mz] = this.at((s + e) / 2, 0);
        if (nx * (mx - ax) + nz * (mz - az) < 0) [nx, nz] = [-nx, -nz];
        placeY((ax + bx) / 2, LAND_Y, (az + bz) / 2, Math.atan2(nx, nz), f);
      }
      if (special) {
        joint(s, prev, null);
        prev = null;
        slot.build(f);
        slots.shift();
        s = e;
        this.reserve(poly);
        if (s < o.s1 - 2) continue;
        return;
      }
      const st = o.style;
      const cell = st.facades[Math.min(st.facades.length - 1, Math.floor(this.rand() * st.facades.length))];
      const h = st.h[0] + this.rand() * (st.h[1] - st.h[0]);
      const flat = cell === 'verre';
      this.blocks.block(poly, LAND_Y, h, { ...st, chimneys: 0, roof: flat ? 'flat' : 'mansard' }, { skip: (i) => i === 1 || i === 3, under: 0, facades: [cell] });
      this.houses++;
      const cur: Joint = { h, top: h + (flat ? 0 : st.roofHeight) };
      joint(s, prev, cur);
      o.relief?.({ f, w, h, cell, index: index++ });
      prev = cur;
      this.reserve(poly);
      s = e;
    }
    joint(s, prev, null);
  }

  /** Relief des façades de terrasse : portiques, grilles, stores, enseignes, paniers fleuris, palans. */
  readonly dress = ({ f, w, h, cell, index }: HouseSpot): void => {
    const { kit } = this;
    const X = (u: number): number => (u / 6 - 0.5) * w;
    const tones = [0xd0161c, 0x1f5a4a, 0x2b3f7a, 0xd9702c, 0x7a2a5a, 0x2f8f8a];
    const blooms = [0xe2466f, 0xf2c53d, 0xf4f0ff, 0xe8622e];
    const shop = cell === 'geoThe' || cell === 'geoLivres' || cell === 'geoFleurs' || cell === 'stucCafe';
    if (shop) {
      const tone = cell === 'geoThe' ? 0x1f5a4a : cell === 'geoLivres' ? 0x2b3f7a : cell === 'geoFleurs' ? 0xb8324a : 0xd9702c;
      awning(kit, f, -w / 2 + 0.3, X(4.35), tone, 2.8);
      hangingSign(kit, f, w / 2 - 0.35, tones[index % tones.length], 0xf2d684);
      if (cell === 'geoFleurs') for (let i = 0; i < 4; i++) basket(kit, f, -w / 2 + 0.8 + i * 0.85, 0.3, 0.9 + (i % 2) * 0.35, blooms[(i + index) % 4]);
      ledge(kit, f, -w / 2, w / 2, 3.72, 3.92, 0, 0.18, 0xf6efdc, true);
    } else if (cell === 'stucNoir') {
      portico(kit, f, X(4.35));
      ledge(kit, f, -w / 2, X(3.2), 4.12, 4.32, 0, 0.7, 0xffffff, true);
      ledge(kit, f, -w / 2 + 0.1, X(3.2), 5.15, 5.25, 0.6, 0.68, LON.black);
      railings(kit, f, -w / 2, X(3.2));
    } else if (cell.startsWith('geo')) {
      ledge(kit, f, X(3.55), X(5.25), 0, 0.16, 0, 1.2, 0xe4dfd2);
      railings(kit, f, -w / 2, X(3.4));
      if (index % 3 === 0) for (const x of [X(1.6), X(4.4)]) basket(kit, f, x, 4.3, 0.3, blooms[index % 4]);
      if (index % 2) lowDome(kit, X(5.55), 0.75, 0.7, 0.36, 0.62, 0x3f7a35, f, true); // buis taillé en boule près de la porte
    } else if (cell === 'victorien') {
      awning(kit, f, -w * 0.46, -w * 0.13, 0x274a52, 2.8);
      awning(kit, f, w * 0.05, w * 0.36, 0x7a2433, 2.8);
      for (const x of [w * (2.2 / 9 - 0.5), w * (6.8 / 9 - 0.5)]) {
        ledge(kit, f, x - 1.45, x + 1.45, 4, 4.3, 0, 0.55, 0xf7f0df, true);
        ledge(kit, f, x - 1.6, x + 1.6, h * 0.846, h * 0.87, 0, 0.6, 0xf7f0df, true);
      }
    } else if (cell.startsWith('dock')) hoist(kit, f, h, [0xc99a5a, 0xb56a3a, 0x8f9a5a][index % 3]);
    else if (cell === 'ministere' || cell === 'bandeaux' || cell === 'city') {
      ledge(kit, f, -w / 2, w / 2, h * 0.835, h * 0.9, 0, 0.45, cell === 'city' ? 0xefe7d5 : 0xf8f3e6, true);
      if (cell === 'ministere') {
        const x = w * (4.5 / 12 - 0.5);
        for (const s of [-1, 1]) column(kit, f, x + s * 1.35, 0.5);
        ledge(kit, f, x - 1.8, x + 1.8, 4.2, 4.7, 0, 0.95, 0xfbf8ee, true);
        ledge(kit, f, x - 1.9, x + 1.9, 0, 0.2, 0, 1.5, 0xdcd6c6);
      }
      if (index % 3 === 1) flag(kit, f, 7.4);
    }
  };

  /** Tour moderne : mur-rideau répété tous les 16 m, couronnement en retrait. */
  tower(x: number, z: number, w: number, d: number, h: number, yaw: number, tint: number): void {
    const c = Math.cos(yaw);
    const n = Math.sin(yaw);
    const P = (a: number, b: number): XZ => [x + a * c + b * n, z - a * n + b * c];
    const q = [P(-w / 2, -d / 2), P(w / 2, -d / 2), P(w / 2, d / 2), P(-w / 2, d / 2)];
    const tiers = Math.max(1, Math.round(h / 16));
    for (let i = 0; i < 4; i++) {
      const a = q[i];
      const b = q[(i + 1) % 4];
      const to: XZ = [(a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - z];
      const facing = -(b[1] - a[1]) * to[0] + (b[0] - a[0]) * to[1] > 0;
      for (let k = 0; k < tiers; k++) this.blocks.panel(facing ? a : b, facing ? b : a, LAND_Y + (h * k) / tiers, LAND_Y + (h * (k + 1)) / tiers, 'verre', tint, 8);
    }
    this.blocks.floor(q[0], q[1], q[2], LAND_Y + h, 0x8c9aa2);
    this.blocks.floor(q[0], q[2], q[3], LAND_Y + h, 0x8c9aa2);
    ledge(this.kit, placeY(x, LAND_Y + h, z, yaw), -w * 0.3, w * 0.3, 0, 3.4, -d * 0.3, d * 0.3, 0xaebac0);
    this.kit.cyl(x, LAND_Y + h + 3, z, 0.16, 7, 0xd9dde0, undefined, 6);
    this.reserve(q);
  }

  /** Façades continues au bord de l'eau, d'un bout à l'autre du fleuve. */
  private riverFront(): void {
    for (const side of [-1, 1] as const) {
      const a = this.bank(side, 11);
      const b = this.bank(side, 24);
      for (let i = 0; i + 2 < a.length; i += 2) {
        const poly = [a[i], a[i + 2], b[i + 2], b[i]];
        const mid = (p: XZ, q: XZ, u: number): XZ => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
        const inner = [mid(a[i], b[i + 2], 0.12), mid(a[i + 2], b[i], 0.12), mid(b[i + 2], a[i], 0.12), mid(b[i], a[i + 2], 0.12)];
        if (!this.occ.isFree(inner)) continue;
        const [x, z] = a[i];
        const st = x > 250 ? DOCKS : side < 0 ? (z > -170 ? WHITEHALL : i % 6 < 2 ? CITY : i % 6 < 4 ? MANSIONS : CRESCENT) : z > 20 ? (i % 6 < 3 ? MANSIONS : DOCKS) : MANSIONS;
        this.blocks.block(poly, LAND_Y, st.h[0] + this.rand() * (st.h[1] - st.h[0]), st, { under: 0 });
        this.occ.markPolygon(poly);
      }
    }
  }

  /** Remplit les quartiers. À appeler une fois monuments et rangées réservés. */
  *fill(): Steps<number> {
    this.riverFront();
    const near = (x: number, z: number): boolean => this.dist(x, z) < 92 || (nearLine(this.river, x, z, THAMES.half + 58) && z < 330 && x < 640);
    const d = (test: (x: number, z: number) => boolean, style: TownStyle, cell: readonly [number, number], street = 7): Parameters<typeof fillSteps>[1]['districts'][number] => ({ test, style, cell, street, height: style.h });
    return yield* fillSteps(this.blocks, {
      occupancy: this.occ,
      height: () => LAND_Y,
      under: 0,
      rand: this.rand,
      accept: near,
      districts: [
        d((x, z) => x > 395 || (x > 330 && z > -262), DOCKS, [36, 24]),
        d((x, z) => x > 215 && z < -255, CITY, [34, 26]),
        d((x) => x < -60, WHITEHALL, [40, 28]),
        d((x, z) => z < -255 && x < 60, GEORGIAN, [38, 24]),
        d((_x, z) => z < -255, CRESCENT, [38, 24]),
        d((x) => x > 120, GEORGIAN, [38, 24]),
        d(() => true, MANSIONS, [36, 26]),
      ],
    });
  }

  /** Maisonnettes du mews : deux rangs bas de part et d'autre de la ruelle pavée du raccourci. */
  mews(x0: number, x1: number, z: number, half: number): void {
    const st = MEWS;
    for (const sg of [-1, 1]) {
      let run: Array<[number, number]> = [];
      const flush = (): void => {
        for (const [i, [a, b]] of run.entries()) {
          const zn = z + sg * (half + 2);
          const zf = zn + sg * 7.5;
          const h = st.h[0] + this.rand() * (st.h[1] - st.h[0]);
          this.blocks.block([[a, zn], [b, zn], [b, zf], [a, zf]], LAND_Y, h, st, { skip: (e) => (e === 1 && i < run.length - 1) || (e === 3 && i > 0), under: 0 });
          this.reserve([[a, zn], [b, zn], [b, zf], [a, zf]]);
          const f = placeY((a + b) / 2, LAND_Y, zn, sg > 0 ? Math.PI : 0);
          const tone = [0xe2466f, 0xf2c53d, 0xf4f0ff, 0xe8622e][i % 4];
          for (const x of [-2.4, 2.4]) if ((i + (x > 0 ? 1 : 0)) % 2) basket(this.kit, f, x, 0.35, 0.45, tone);
        }
        run = [];
      };
      for (let x = x0; x + 5.4 <= x1 + 0.01; x += 5.4) {
        const ok = [x, x + 5.4].every((q) => [half + 2, half + 9.5].every((l) => this.dist(q, z + sg * l) > this.W + 4.5));
        if (ok) run.push([x, x + 5.4]);
        else flush();
      }
      flush();
    }
  }

  // -------------------------------------------------------------------------
  // Jardins et mobilier
  // -------------------------------------------------------------------------

  /** Arbre, si le terrain s'y prête (ni sur la piste, ni dans l'eau, ni dans un mur, ni collé à un autre). */
  tree(x: number, z: number, s: number, margin = 2.6): boolean {
    if (this.dist(x, z) < this.W + margin || this.inWater(x, z, 1.5) || this.solid.at(x, z)) return false;
    if (this.trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 22)) return false;
    this.trees.push({ x, z, s });
    return true;
  }

  /** Sème `n` arbres dans un rectangle. */
  grove(x0: number, z0: number, x1: number, z1: number, n: number, avoid?: (x: number, z: number) => boolean): void {
    for (let k = 0, made = 0; k < n * 30 && made < n; k++) {
      const x = x0 + this.rand() * (x1 - x0);
      const z = z0 + this.rand() * (z1 - z0);
      if (avoid?.(x, z)) continue;
      if (this.tree(x, z, 0.85 + this.rand() * 0.4, 3.4)) made++;
    }
  }

  /** Quais : garde-corps ajourés, réverbères, bancs, péniches habitées à l'amarre, bouées. */
  quays(): void {
    const { kit } = this;
    for (const side of [-1, 1] as const) {
      const e = this.bank(side, 0.7);
      for (let i = 0; i + 1 < e.length; i++) {
        const [a, b] = [e[i], e[i + 1]];
        const mx = (a[0] + b[0]) / 2;
        const mz = (a[1] + b[1]) / 2;
        if (mz > 240 || mx > 560 || this.dist(mx, mz) < this.W + 8) continue;
        const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const m = placeY(mx, LAND_Y, mz, yaw);
        rail(kit, m, l);
        if (i % 2 === 0) embankmentLamp(kit, placeY(a[0], LAND_Y, a[1], 0));
      }
    }
    const inner = this.bank(-1, -3.2);
    const south = this.bank(1, -3);
    const boats: ReadonlyArray<readonly [ReadonlyArray<XZ>, number, number, number, number]> = [
      [south, 168, -190, 0xb8262e, 0x1f5a4a], [south, 186, -190, 0x1f3f8f, 0xd9a02c], [south, 262, -189, 0x1f5a3a, 0xc8443c], [south, 281, -189, 0x3a2f52, 0x2f8f8a], [south, 334, -190, 0xd9702c, 0x23456b],
      [inner, 110, -262, 0x1f3f8f, 0xc8443c], [inner, 236, -263, 0x7a2433, 0xe0c27a], [inner, 372, -262, 0x1f5a4a, 0xd9702c], [inner, -71, 60, 0xb8262e, 0xe0c27a], [inner, -71, -60, 0x1f5a4a, 0xc8443c],
    ];
    for (const [line, x, z, hull, cabin] of boats) {
      let i = 1;
      for (let k = 1; k < line.length - 1; k++) if (Math.hypot(line[k][0] - x, line[k][1] - z) < Math.hypot(line[i][0] - x, line[i][1] - z)) i = k;
      const a = line[i - 1];
      const b = line[i + 1];
      narrowboat(kit, placeY(line[i][0], this.waterY, line[i][1], Math.atan2(b[0] - a[0], b[1] - a[1])), hull, cabin);
    }
    for (const [x, z] of [[150, -214], [244, -240], [330, -216], [-34, 74], [-46, -72], [20, -222]] as const) {
      kit.cyl(x, this.waterY - 0.3, z, 0.8, 0.9, 0xd0161c, undefined, 6);
      kit.cone(x, this.waterY + 0.6, z, 0.6, 1.5, 0xf2efe4);
    }
  }

  /** Jardins : allées, massifs, bancs, kiosques. */
  gardens(): void {
    const { kit, rand } = this;
    const bloom = [0xe2466f, 0xf2c53d, 0xf4f0ff, 0xe8622e];
    const g = (x: number, z: number, yaw = 0): THREE.Matrix4 => placeY(x, LAND_Y, z, yaw);
    // Jubilee Gardens, au pied de la grande roue
    this.path([[31, -146], [31, -66], [38, -36]], 1.6);
    this.path([[14, -96], [45, -96]], 1.6);
    for (const [x, z] of [[24, -122], [38, -122], [24, -78], [38, -78], [24, -56]] as const) flowerBed(kit, g(x, z), 5, 2.2, bloom);
    for (const z of [-134, -112, -88, -66]) bench(kit, g(33.4, z, Math.PI / 2));
    this.grove(16, -146, 45, -40, 15, (x, z) => Math.abs(x - 31) < 3.4 || Math.abs(z - 96) < 3 || (Math.abs(z + 96) < 17 && x < 42));
    iceCreamVan(kit, g(41, -103, 0.3));
    this.solid.markPolygon(rect(39, -106, 43, -100));
    // jardin du coude : bassins de skate, étals, kiosque
    this.path([[76, -70], [100, -88], [128, -96]], 1.7);
    this.path([[100, -88], [108, -134]], 1.7);
    for (const [x, z, y] of [[90, -100, 0.5], [118, -110, -0.4], [116, -76, 0.2]] as const) flowerBed(kit, g(x, z, y), 6, 2.4, bloom);
    for (const [x, z, y] of [[96, -122, 0.7], [112, -92, 2.6], [86, -84, 0.6]] as const) bench(kit, g(x, z, y));
    this.grove(76, -132, 132, -64, 15, (x, z) => nearLine([[76, -70], [100, -88], [128, -96]], x, z, 3.4) || nearLine([[100, -88], [108, -134]], x, z, 3.4));
    // Parliament Square et abbaye
    this.path([[-184, -20], [-150, -20]], 2.4);
    this.path([[-168, -58], [-168, 26]], 1.6);
    for (const [x, z] of [[-176, -40], [-159, -40], [-176, 2], [-159, 2]] as const) flowerBed(kit, g(x, z, Math.PI / 2), 6, 2.4, bloom);
    this.grove(-182, -62, -148, 26, 9, (x, z) => Math.abs(z + 20) < 9 || Math.abs(x + 168) < 3);
    this.grove(-133, 206, -76, 236, 10);
    for (let z = 60; z < 200; z += 13) this.tree(-77.5, z, 0.9);
    // square du pont : statue d'un ministre inconnu sous son parapluie
    this.path([[-96, -68], [-96, -18]], 1.5);
    {
      const m = g(-104, -44, 2.2);
      kit.box(0, 0, 0, 2.6, 2.6, 2.6, 0xd8d2c2, 0, m);
      kit.box(0, 2.6, 0, 1, 1.7, 0.7, 0x4f6f63, 0, m);
      kit.box(0, 4.3, 0, 1.3, 1.6, 0.8, 0x4f6f63, 0, m);
      lowDome(kit, 0, 6.3, 0, 0.45, 0.5, 0x4f6f63, m, true);
      kit.box(0.7, 4.6, 0.3, 0.12, 3.2, 0.12, 0x4f6f63, 0, m);
      kit.cone(0.7, 7.4, 0.3, 1.7, 0.9, 0x5f8c7c, m);
    }
    for (const [x, z, y] of [[-91, -56, 0], [-91, -34, 0], [-108, -58, 0.6]] as const) flowerBed(kit, g(x, z, y), 5, 2, bloom);
    this.grove(-114, -68, -78, -18, 6, (x, z) => Math.hypot(x + 104, z + 44) < 8 || Math.abs(x + 96) < 3);
    // Tour de Londres : corbeaux et massifs
    for (const [x, z] of [[366, -314], [384, -302], [402, -290], [376, -282]] as const) flowerBed(kit, g(x, z, 0.3), 5, 2.2, bloom);
    this.grove(362, -322, 420, -274, 7);
    // platanes des quais
    for (let s = 552; s < 838; s += 11.5) for (const lat of this.hats ? [-(this.W + 12.5)] : [-(this.W + 5), -(this.W + 14)]) {
      const [x, z] = this.at(s, lat);
      if (Math.abs(s - 668) > 9) this.tree(x, z, 0.95 + rand() * 0.2);
    }
    const north = this.bank(-1, 5);
    for (let i = 0; i < north.length; i += 1) if (north[i][1] < 200 && north[i][0] < 420) this.tree(north[i][0], north[i][1], 0.9 + rand() * 0.2, 9);
    // place de Piccadilly : pigeons autour de la fontaine
    addPigeons(kit.batch, rand, LONDON.eros[0] + 6, LAND_Y, LONDON.eros[1] - 5, 9);
    addPigeons(kit.batch, rand, LONDON.eros[0] - 5, LAND_Y, LONDON.eros[1] + 6, 8);
  }

  /** Marché couvert de la South Bank : étals entre le trottoir et les façades. */
  market(s0: number, s1: number, lat: number): void {
    const tones = [0xd0161c, 0x1f5a4a, 0x2b62b8, 0xe08a2e];
    let i = 0;
    for (let s = s0; s <= s1; s += 5.2) {
      stall(this.kit, this.frame(s, lat), tones[i++ % 4], this.rand);
      const [x, z] = this.at(s, lat);
      this.solid.markDisk(x, z, 2);
    }
  }

  /** Fanions tendus d'une façade à l'autre, à plus de 8 m : jamais dans le champ de la caméra. */
  bunting(s: number, reach = this.W + 4): void {
    const cols = [0xd0161c, 0xf8f5ec, 0x1f3f8f].map((c) => new THREE.Color(c));
    const [ax, az] = this.at(s, -reach);
    const [bx, bz] = this.at(s, reach);
    const l = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / l;
    const uz = (bz - az) / l;
    const n = 26;
    for (let k = 0; k < n; k++) {
      const u = ((k + 0.5) / n) * l;
      const y = 10 - 1.5 * Math.sin((u / l) * Math.PI);
      const P = (d: number, dy: number): THREE.Vector3 => new THREE.Vector3(ax + ux * (u + d), y + dy, az + uz * (u + d));
      for (const g of [1, -1]) this.kit.batch.tri(P(-0.5, 0), P(0.5, 0), P(0, -0.95), cols[k % 3], new THREE.Vector3(-uz * g, 0, ux * g));
    }
  }

  // -------------------------------------------------------------------------
  // Vie
  // -------------------------------------------------------------------------

  person(zone: CrowdZone, x: number, z: number, yaw: number, mode: CrowdMode, look: CrowdLook = {}): boolean {
    if (this.dist(x, z) < this.W + 0.8 || this.inWater(x, z, 0.9) || this.solid.at(x, z)) return false;
    this.crowds[zone].add(x, LAND_Y, z, yaw, mode, look);
    return true;
  }

  /** `n` spectateurs accoudés au muret entre s0 et s1. */
  fans(zone: CrowdZone, s0: number, s1: number, side: 1 | -1, n: number, rows = 1, out = 0.95): void {
    for (let i = 0; i < n; i++) {
      const s = s0 + ((s1 - s0) * (i + this.rand() * 0.8)) / n;
      const [x, z] = this.at(s, side * (this.W + out + (i % rows) * 1));
      this.person(zone, x, z, Math.atan2(-this.r.x * side, -this.r.z * side) + (this.rand() - 0.5) * 0.5, this.rand() < 0.6 ? 'cheer' : 'idle');
    }
  }

  /** Passants le long d'une ligne : marche ou petits groupes. */
  walkers(zone: CrowdZone, line: ReadonlyArray<XZ>, n: number, spread: number): void {
    for (let k = 0; k < n; k++) {
      const u = ((k + this.rand() * 0.9) / n) * (line.length - 1);
      const i = Math.min(line.length - 2, Math.floor(u));
      const f = u - i;
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      const l = Math.hypot(bx - ax, bz - az) || 1;
      const off = (this.rand() - 0.5) * 2 * spread;
      const x = ax + (bx - ax) * f - ((bz - az) / l) * off;
      const z = az + (bz - az) * f + ((bx - ax) / l) * off;
      const yaw = Math.atan2(bx - ax, bz - az);
      if (this.rand() < 0.75) this.person(zone, x, z, yaw, 'walk', { range: 3 + this.rand() * 4 });
      else {
        this.person(zone, x, z, yaw + 1.4, 'idle');
        this.person(zone, x + 0.9, z + 0.3, yaw - 1.6, 'idle');
      }
    }
  }

  /** Points du trottoir entre s0 et s1, au latéral `lat`. */
  kerb(s0: number, s1: number, lat: number): XZ[] {
    const out: XZ[] = [];
    for (let s = s0; s <= s1; s += 10) out.push(this.at(s, lat));
    return out;
  }

  /** File d'attente impeccable : `n` personnes alignées le long du trottoir. */
  queue(zone: CrowdZone, s: number, lat: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const [x, z] = this.at(s + i * 1.05, lat);
      this.person(zone, x, z, Math.atan2(-this.t.x, -this.t.z), 'idle');
    }
  }

  skyline(): THREE.Mesh | null {
    return createSkyline(155, -170, LONDON_SKYLINE, 1894);
  }
}

/** Colonne de portique de ministère. */
function column(kit: PropKit, f: THREE.Matrix4, x: number, z: number): void {
  kit.cyl(x, 0.2, z, 0.24, 4, 0xfbf8ee, f, 6);
}

/** Travée de garde-corps de quai : lisse et deux potelets. Axe +z. */
function rail(kit: PropKit, m: THREE.Matrix4, l: number): void {
  ledge(kit, m, -0.04, 0.04, 0.98, 1.07, -l / 2, l / 2, 0x24483a, true);
  for (const z of [-l / 2, 0]) ledge(kit, m, -0.07, 0.07, 0, 1.15, z - 0.07, z + 0.07, 0x24483a);
}
