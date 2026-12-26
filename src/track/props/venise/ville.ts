/**
 * Venise — la ville autour de la piste : plan d'occupation, rangées de maisons mitoyennes au bord des fondamenta et les pieds
 * dans l'eau (avec leur reflet), remplissage des îlots, passants. Rien ici ne touche au sol de conduite.
 *
 * Reflets : chaque façade au bord d'un canal est redessinée tête en bas sous le plan d'eau translucide (2 triangles) ; c'est
 * un vrai miroir, juste sous tous les angles, sans second rendu.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { Skin, type V3 } from '../bruxelles/skin';
import { CityBlocks, fillSteps } from '../common/cityBlocks';
import { Crowd, type CrowdLook, type CrowdMode } from '../common/crowd';
import type { FacadeAtlas } from '../common/facadeAtlas';
import { Occupancy, trackDistance, type XZ } from '../common/occupancy';
import { ledge } from '../londres/street';
import { flowerBalcony } from '../rome/street';
import { VEN, placeY, PropKit } from './kit';
import { offsetLine, waterDist } from './layout';
import { flaredChimney, stoneBalcony, stripedAwning, wash } from './street';
import { BLOCK, CASA, PALAZZO, TILES, TINTS, WALLS, veniseAtlas, type TownStyle } from './town';
import { WADERS } from './wadersPalette';
import type { Steps } from '../../../core/steps';

export const rect = (x0: number, z0: number, x1: number, z1: number): XZ[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** Emprise d'une maison. `yaw` : +z local vers la rue ou le canal. */
export interface Maison {
  x: number;
  z: number;
  yaw: number;
  w: number;
  h: number;
  d: number;
  cell: string;
  /** Les quatre coins au sol. */
  lot: ReadonlyArray<XZ>;
  /** Au bord de la piste, ou les pieds dans l'eau. */
  front: boolean;
  wet: boolean;
}

/** Ligne de rue : point à l'abscisse `s`, reculé de `off` m vers l'arrière des maisons. */
type Street = (s: number, off: number) => XZ;

export type CrowdZone = 'piazza' | 'riva' | 'calli' | 'nord' | 'rialto';

const BLOOMS = [0xd8343a, 0xffffff, 0xe0489a, 0xf2c53d] as const;
const AWNINGS: Readonly<Record<string, number>> = { casaMasques: 0x7a3560, casaVerre: 0x2f7f98, casaBacaro: 0x9a3a32, casaPane: 0xc8803a, casaLibri: 0x3f7a5c, casaGelato: 0xe0789a };

export class VeniseVille {
  readonly occ = new Occupancy(-245, -320, 600, 260, 1.5);
  readonly atlas: FacadeAtlas;
  readonly skin: Skin;
  readonly blocks: CityBlocks;
  readonly maisons: Maison[] = [];
  readonly crowds: Record<CrowdZone, Crowd>;
  /** Distance à l'axe de la piste. */
  readonly dist: (x: number, z: number) => number;
  /** Îlots de remplissage. */
  filled = 0;
  private readonly W: number;
  private readonly L: number;
  private readonly p = new THREE.Vector3();
  private readonly t = new THREE.Vector3();
  private readonly r = new THREE.Vector3();

  constructor(
    private readonly track: BuiltTrack,
    readonly kit: PropKit,
    /** Relief des façades, non dessiné de loin. */
    private readonly relief: PropKit,
    private readonly rand: () => number,
    private readonly waterY: number,
    /** Soir de carnaval (atlas de façades). */
    private readonly festa = false,
    /** Acqua alta : les passants sont en bottes de pêche. */
    private readonly waders = false,
  ) {
    this.atlas = veniseAtlas(festa);
    this.skin = new Skin(this.atlas);
    this.W = track.wallHalfWidth;
    this.L = track.spline.length;
    this.dist = trackDistance(track.spline);
    this.blocks = new CityBlocks(this.atlas, rand);
    const crowd = (): Crowd => new Crowd(rand);
    this.crowds = { piazza: crowd(), riva: crowd(), calli: crowd(), nord: crowd(), rialto: crowd() };
  }

  /** Emprise de la piste et de l'eau : à appeler juste après la construction, avant tout bâtiment. */
  *markGround(): Steps<void> {
    this.occ.markTrack(this.track.spline, 1);
    yield;
    const { x0, z0, x1, z1, res } = this.occ;
    // l'eau, case par case ; loin de la piste, on ne bâtit pas
    for (let z = z0 + res / 2, k = 1; z < z1; z += res, k++) {
      if (k % 64 === 0) yield;
      for (let x = x0 + res / 2; x < x1; x += res) if (waterDist(x, z) < 0) this.occ.markDisk(x, z, res * 0.6);
    }
  }

  // ------------------------------------------------------------------ Repères

  /** Point du plan à l'abscisse s et au latéral `lat` (+ = droite). */
  at(s: number, lat: number): XZ {
    this.track.spline.frameAt(((s % this.L) + this.L) % this.L, this.p, this.t, this.r);
    return [this.p.x + this.r.x * lat, this.p.z + this.r.z * lat];
  }

  sAt(x: number, z: number): number {
    return this.track.spline.project(this.p.set(x, 0, z)).t * this.L;
  }

  /** Repère au sol, +z vers la chaussée (+ `turn` rad). */
  frame(s: number, lat: number, turn = 0): THREE.Matrix4 {
    const [x, z] = this.at(s, lat);
    const g = lat > 0 ? -1 : 1;
    return placeY(x, 0, z, Math.atan2(this.r.x * g, this.r.z * g) + turn);
  }

  reserve(...polys: ReadonlyArray<ReadonlyArray<XZ>>): void {
    for (const p of polys) this.occ.markPolygon(p);
  }

  // ------------------------------------------------------------------ Maisons

  private pick<T>(a: ReadonlyArray<T>): T {
    return a[Math.min(a.length - 1, Math.floor(this.rand() * a.length))];
  }

  /** Rangée au bord de la piste : façades à `setback` m du mur. */
  roadRow(s0: number, s1: number, side: 1 | -1, setback: number, style: TownStyle, dress = true): void {
    this.row((s, off) => this.at(s, side * (this.W + setback + off)), s0, s1, style, { front: true, dress });
  }

  /** Rangée le long d'une ligne brisée ; l'arrière des maisons est à droite (1) ou à gauche (−1) du sens de parcours. */
  lineRow(pts: ReadonlyArray<XZ>, side: 1 | -1, start: number, style: TownStyle, o: { wet?: boolean; front?: boolean; dress?: boolean } = {}): void {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const near = offsetLine(pts, side * start);
    const far = offsetLine(pts, side * (start + 10));
    const line: Street = (s, off) => {
      let i = 0;
      while (i < cum.length - 2 && cum[i + 1] < s) i++;
      const f = (s - cum[i]) / (cum[i + 1] - cum[i]);
      const k = off / 10;
      const x = near[i][0] + (near[i + 1][0] - near[i][0]) * f;
      const z = near[i][1] + (near[i + 1][1] - near[i][1]) * f;
      return [x + (far[i][0] + (far[i + 1][0] - far[i][0]) * f - x) * k, z + (far[i][1] + (far[i + 1][1] - far[i][1]) * f - z) * k];
    };
    this.row(line, 0, cum[cum.length - 1], style, o);
  }

  /** Maisons mitoyennes : coins partagés, hauteurs et enduits variés, pignons habités aux deux bouts. */
  private row(line: Street, s0: number, s1: number, style: TownStyle, o: { wet?: boolean; front?: boolean; dress?: boolean }): void {
    const D = style.depth;
    type Joint = { top: number; wall: number; roof: number };
    let prev: Joint | null = null;
    let last = '';
    let index = Math.floor(this.rand() * 7);
    const base = o.wet ? 2 * this.waterY : -0.1;
    const joint = (s: number, a: Joint | null, b: Joint | null): void => {
      if (!a && !b) return;
      const f = line(s, 0);
      const g = line(s, D);
      const q = line(s + 0.5, 0);
      const end = !a || !b;
      const hi = !b || (a && a.top > b.top) ? (a as Joint) : (b as Joint);
      const lo = end ? 0 : Math.min((a as Joint).top, (b as Joint).top);
      const sg = hi === a ? 1 : -1;
      const to: V3 = [(q[0] - f[0]) * sg, 0, (q[1] - f[1]) * sg];
      const flip = -(g[1] - f[1]) * to[0] + (g[0] - f[0]) * to[2] < 0;
      const [m, n] = flip ? [g, f] : [f, g];
      if (hi.top - lo > 0.05) {
        if (end) {
          this.skin.quad([m[0], lo, m[1]], [n[0], lo, n[1]], [n[0], hi.top, n[1]], [m[0], hi.top, m[1]], 'pignon', this.pick(TINTS));
          if (o.wet) this.skin.flat([[m[0], base, m[1]], [n[0], base, n[1]], [n[0], 0, n[1]], [m[0], 0, m[1]]], 0x9a9078, to);
        } else this.skin.flat([[m[0], lo, m[1]], [n[0], lo, n[1]], [n[0], hi.top, n[1]], [m[0], hi.top, m[1]]], hi.wall, to);
      }
      const h = line(s, D / 2);
      for (const j of [a, b]) if (j) this.skin.flat([[f[0], j.top, f[1]], [g[0], j.top, g[1]], [h[0], j.top + j.roof, h[1]]], j.wall, j === a ? [to[0] * sg, 0, to[2] * sg] : [-to[0] * sg, 0, -to[2] * sg]);
    };
    const c = new THREE.Color();
    let s = s0;
    while (s < s1 - 2) {
      const a = line(s, 0);
      const a1 = line(s + 1, 0);
      const k = Math.hypot(a1[0] - a[0], a1[1] - a[1]) || 1e-3;
      let cell = last;
      while (cell === last) cell = this.pick(style.facades);
      const grand = cell.startsWith('palazzo');
      const bay = grand ? 12.5 : Math.min(style.bay, 7.8);
      const room = (s1 - s) * k;
      const want = room < bay * 1.5 ? room : room < bay * 2.3 ? room / 2 : bay * (0.86 + this.rand() * 0.28);
      const tryW = (w: number): { e: number; b: XZ; cc: XZ; d: XZ } | null => {
        const e = s + w / k;
        const b = line(e, 0);
        const cc = line(e, D);
        const d = line(s, D);
        const i0 = Math.min(1, w * 0.2) / k;
        const folded = (cc[0] - d[0]) * (b[0] - a[0]) + (cc[1] - d[1]) * (b[1] - a[1]) < w * w * 0.3;
        // un coin au-dessus de l'eau flotterait : seules les façades de canal y descendent
        if (!o.wet && [a, b, cc, d].some(([x, z]) => waterDist(x, z) < 0)) return null;
        if ([a, b, cc, d].some(([x, z]) => this.dist(x, z) < this.W + 0.9)) return null;
        return folded || !this.occ.isFree([line(s + i0, 0.9), line(e - i0, 0.9), line(e - i0, D - 0.9), line(s + i0, D - 0.9)]) ? null : { e, b, cc, d };
      };
      const lot = want >= 3.4 ? tryW(want) : null;
      if (!lot) {
        joint(s, prev, null);
        prev = null;
        s += 1.4;
        continue;
      }
      last = cell;
      const { e, b, cc, d } = lot;
      const tint = this.pick(TINTS);
      const h = (style.h[0] + this.rand() * (style.h[1] - style.h[0])) * (grand && style.h[1] < 15 ? 1.12 : 1);
      const roof = style.roof * (0.85 + this.rand() * 0.3);
      const wall = c.setHex(WALLS[cell]).multiply(new THREE.Color(tint)).getHex();
      const back: XZ = [d[0] - a[0], d[1] - a[1]];
      const swap = -(b[1] - a[1]) * back[0] + (b[0] - a[0]) * back[1] > 0;
      const [A, B, C2, D2] = swap ? [b, a, d, cc] : [a, b, cc, d];
      const P = (q: XZ, y: number): V3 => [q[0], y, q[1]];
      const { skin } = this;
      skin.quad(P(A, 0), P(B, 0), P(B, h), P(A, h), cell, tint);
      skin.quad(P(C2, 0), P(D2, 0), P(D2, h), P(C2, h), grand ? 'casaRose' : 'casaRouge', tint, [0, 0.3, 1, 1]);
      if (o.wet) {
        // soubassement moussu jusqu'à son reflet, puis façade renversée, assombrie par l'eau
        skin.quad(P(A, base), P(B, base), P(B, 0), P(A, 0), 'white', 0x8d9074);
        skin.quad(P(A, base - h), P(B, base - h), P(B, base), P(A, base), cell, 0xc8d6d0, [0, 1, 1, 0]);
      }
      const mix = (u: XZ, v: XZ, f: number): XZ => [u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f];
      const over = 0.4 / D;
      const R1 = P(mix(A, D2, 0.5), h + roof);
      const R2 = P(mix(B, C2, 0.5), h + roof);
      const tile = this.pick(TILES);
      skin.quad(P(mix(A, D2, -over), h - 0.12), P(mix(B, C2, -over), h - 0.12), R2, R1, 'tuiles', tile);
      skin.quad(P(mix(C2, B, -over), h - 0.12), P(mix(D2, A, -over), h - 0.12), R1, R2, 'tuiles', tile);
      const cur: Joint = { top: h, wall, roof };
      joint(s, prev, cur);
      const f0 = line((s + e) / 2, 0);
      const f1 = line((s + e) / 2, 1);
      const yaw = Math.atan2(f0[0] - f1[0], f0[1] - f1[1]);
      const m: Maison = { x: (a[0] + b[0] + cc[0] + d[0]) / 4, z: (a[1] + b[1] + cc[1] + d[1]) / 4, yaw, w: Math.hypot(b[0] - a[0], b[1] - a[1]), h, d: D, cell, lot: [a, b, cc, d], front: o.front === true, wet: o.wet === true };
      if (o.dress && this.dist(m.x, m.z) < 46) this.dress(placeY((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, yaw), m, index);
      if (index % (o.front ? 2 : 3) === 0 && this.dist(m.x, m.z) < 80) flaredChimney(this.kit, placeY(m.x + Math.cos(yaw) * m.w * 0.27, h + roof - 0.9, m.z - Math.sin(yaw) * m.w * 0.27, yaw), 1 + (index % 3) * 0.2);
      this.maisons.push(m);
      this.occ.markPolygon([a, b, cc, d]);
      index++;
      prev = cur;
      s = e;
    }
    joint(s, prev, null);
  }

  /** Relief : corniche, balcons de pierre, balcons fleuris, stores, linge aux fenêtres. */
  private dress(f: THREE.Matrix4, { w, h, cell, wet }: Maison, index: number): void {
    const kit = this.relief;
    const grand = cell.startsWith('palazzo');
    const [mw, mh] = grand ? [PALAZZO.w, PALAZZO.h] : [CASA.w, CASA.h];
    const X = (u: number): number => (u / mw - 0.5) * w;
    const Y = (v: number): number => (v / mh) * h;
    ledge(kit, f, -w / 2, w / 2, h - 0.42, h - 0.04, 0, 0.42, VEN.istria, true);
    if (grand) {
      for (const y of [5.1, 9.7]) stoneBalcony(kit, f, X(3.2), X(9.8), Y(y), 0.8, !wet && y < 6);
      return;
    }
    const tone = AWNINGS[cell];
    if (tone !== undefined) stripedAwning(kit, f, X(0.35), X(5.75), Y(2.5), tone);
    const noble = ['casaMasques', 'casaGelato', 'casaOcre', 'casaEauRose', 'casaEauBrique'].includes(cell) ? [1.75, 5.75] : ['casaVerre', 'casaPane', 'casaRouge', 'casaEauOcre'].includes(cell) ? [2.1, 5.4] : null;
    if (noble) stoneBalcony(kit, f, X(noble[0]), X(noble[1]), Y(4.55), 0.7, !wet);
    else if (index % 2) flowerBalcony(kit, f, X(3.75), Y(4.6), w * 0.24, BLOOMS[index % 4]);
    if (index % 3 === (wet ? 0 : 1)) wash(this.festa ? new PropKit() : kit, f, X(0.7), X(6.8), Y(8.05), 0.65, this.rand);
  }

  /** Remplit les îlots restés libres. */
  *fill(reach: number): Steps<void> {
    this.filled = yield* fillSteps(this.blocks, {
      occupancy: this.occ,
      height: () => 0,
      districts: [{ test: () => true, style: BLOCK, cell: [23, 19], street: 4, height: [11, 15.5] }],
      accept: (x, z) => this.dist(x, z) < reach,
      rand: this.rand,
      under: 0,
    });
  }

  // ------------------------------------------------------------------ Passants

  person(zone: CrowdZone, x: number, z: number, yaw: number, mode: CrowdMode, look: CrowdLook = {}, free = false): boolean {
    if (this.dist(x, z) < this.W + 0.9 || (!free && (this.occ.at(x, z) || waterDist(x, z) < 0.6))) return false;
    this.crowds[zone].add(x, 0, z, yaw, mode, this.waders ? { ...look, pants: WADERS[this.crowds[zone].count % WADERS.length] } : look);
    return true;
  }

  /** `n` spectateurs accoudés au muret entre s0 et s1. */
  fans(zone: CrowdZone, s0: number, s1: number, side: 1 | -1, n: number): void {
    for (let i = 0; i < n; i++) {
      const [x, z] = this.at(s0 + ((s1 - s0) * (i + this.rand() * 0.8)) / n, side * (this.W + 1.1));
      const yaw = Math.atan2(-this.r.x * side, -this.r.z * side) + (this.rand() - 0.5) * 0.5;
      if (waterDist(x, z) > 0.3) this.person(zone, x, z, yaw, this.rand() < 0.55 ? 'cheer' : 'idle', {}, true);
    }
  }

  /** Passants le long de la fondamenta, entre le mur et les façades. */
  strollers(zone: CrowdZone, s0: number, s1: number, side: 1 | -1, lat: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const [x, z] = this.at(s0 + ((s1 - s0) * (i + this.rand())) / n, side * (this.W + lat + this.rand() * 0.8));
      const yaw = Math.atan2(this.t.x, this.t.z);
      if (waterDist(x, z) < 0.7) continue;
      if (this.rand() < 0.6) this.person(zone, x, z, yaw, 'walk', { range: 1.5 + this.rand() * 2 }, true);
      else {
        this.person(zone, x, z, yaw + 1.3, 'idle', {}, true);
        this.person(zone, x + this.t.x * 0.9, z + this.t.z * 0.9, yaw - 1.5, 'idle', {}, true);
      }
    }
  }

  buildTown(): THREE.Mesh {
    const mesh = this.blocks.build('venise:town');
    this.skin.mergeInto(mesh);
    mesh.userData.bankAware = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}
