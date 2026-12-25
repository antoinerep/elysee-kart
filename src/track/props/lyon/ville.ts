/**
 * Lyon — la ville autour de la piste : plan d'occupation, rangées de maisons mitoyennes le long de la route, des quais et
 * sur les pentes (toits de tuiles étagés), remplissage des quartiers plats, murs de soutènement et escaliers de Fourvière,
 * arbres et passants. Rien ici ne touche au sol de conduite. Outils : props/common/.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { Skin, type V3 } from '../bruxelles/skin';
import { CityBlocks, fillSteps, type BlockStyle } from '../common/cityBlocks';
import { Crowd, type CrowdLook, type CrowdMode } from '../common/crowd';
import type { FacadeAtlas } from '../common/facadeAtlas';
import { Occupancy, type XZ } from '../common/occupancy';
import { placeY } from '../hambourg/kit';
import type { PropKit } from '../londres/kit';
import { awning, ledge } from '../londres/street';
import { trackLocator, type TrackLoc } from '../marseille/terrain';
import { flowerBalcony, linen, windowBox } from '../rome/street';
import { BOUCHON_SPOT } from './details';
import { BASILICA_POS, BELLECOUR, CONFLUENCE_POS, CRAYON_POS, METAL_TOWER_POS, OPERA_POS, RIVERS, SAONE, TUNNEL } from './layout';
import type { Traboule } from './surfaces';
import type { HeightField } from './terrain';
import { CANUTS, GAUCHE, PRESQU, TILES, TINTS, VIEUX, WALLS, lyonAtlas, type TownStyle } from './town';
import { PASSERELLE_Z, VIEUX_LYON_KEEP_OUT } from './vieuxLyon';
import type { Steps } from '../../../core/steps';

export const rect = (x0: number, z0: number, x1: number, z1: number): XZ[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** Emprise d'une maison (tests, ornements). `yaw` : +z local vers la rue. */
export interface Maison {
  x: number;
  y: number;
  z: number;
  yaw: number;
  w: number;
  h: number;
  d: number;
  cell: string;
  /** Première rangée, au bord de la piste. */
  front: boolean;
}

/** Ligne de rue : point à l'abscisse `s`, décalé de `off` m (+ = vers l'arrière des maisons). */
type Street = (s: number, off: number) => XZ;

export interface RowSpec {
  s0: number;
  s1: number;
  style: TownStyle;
  /** Reliefs (balcons, stores, corniches). */
  dress?: boolean;
  /** Socle posé sur la chaussée voisine plutôt que sur le terrain. */
  road?: boolean;
  /** Hauteur maximale absolue du faîtage (vue à garder). */
  maxTop?: number;
}

export type CrowdZone = 'bellecour' | 'saint' | 'rhone' | 'colline';
export type TreeKind = 'plane' | 'round' | 'cypress';
export interface TreeSpot {
  x: number;
  y: number;
  z: number;
  s: number;
  yaw: number;
}

/** Dos d'une façade qui n'a pas deux fois la même histoire à raconter (fresque, bouchons). */
const BACKS: Readonly<Record<string, string>> = { fresque: 'canutPaille', bouchonRouge: 'saintOrange', bouchonVert: 'saintRose', saintBrique: 'saintOrange' };
/** Cote peinte (m) des façades, pour poser les reliefs au bon endroit. */
const SIZE: Readonly<Record<string, readonly [number, number]>> = { presqu: [10, 18], canut: [9, 18], gauche: [10, 20], colline: [8, 8] };
const AWNING: Readonly<Record<string, number>> = {
  bouchonRouge: 0xc8202f, bouchonVert: 0x2f6b45, saintBrique: 0xb8502a, saintRose: 0x3f6f8c, saintSoie: 0x7a4468,
  presquOcre: 0x2f6f7a, presquRose: 0x8a3550, presquCreme: 0xd0608a, presquSaumon: 0x4f7a3f, gaucheSable: 0x3f6f9a, gauchePierre: 0xa8582f,
};

const block = (s: TownStyle, roofHeight = 1.9): BlockStyle => ({ facades: s.facades, bay: s.bay, roof: 'mansard', roofCell: 'tuiles', roofColors: TILES, roofHeight, tints: TINTS, chimneys: 2, chimneyColor: 0xc98a66 });

export class LyonVille {
  readonly occ = new Occupancy(-440, -400, 440, 440, 1);
  /** Bâti, eau et mobilier : ni arbre ni passant. */
  readonly solid = new Occupancy(-440, -400, 440, 440, 1);
  readonly atlas: FacadeAtlas = lyonAtlas();
  readonly skin = new Skin(this.atlas);
  readonly blocks: CityBlocks;
  readonly maisons: Maison[] = [];
  readonly trees: Record<TreeKind, TreeSpot[]> = { plane: [], round: [], cypress: [] };
  readonly crowds: Record<CrowdZone, Crowd>;
  readonly locate: (x: number, z: number) => TrackLoc;
  /** Îlots de remplissage. */
  filled = 0;
  private readonly W: number;
  private readonly L: number;
  private readonly p = new THREE.Vector3();
  private readonly t = new THREE.Vector3();
  private readonly r = new THREE.Vector3();

  constructor(
    private readonly track: BuiltTrack,
    readonly terrain: HeightField,
    trab: Traboule,
    readonly kit: PropKit,
    private readonly rand: () => number,
  ) {
    this.W = track.wallHalfWidth;
    this.L = track.spline.length;
    this.locate = trackLocator(track.spline);
    this.blocks = new CityBlocks(this.atlas, rand);
    const crowd = (): Crowd => new Crowd(rand);
    this.crowds = { bellecour: crowd(), saint: crowd(), rhone: crowd(), colline: crowd() };
    // la piste, sauf sous la colline (des maisons la coiffent)
    const sp = track.spline;
    for (let s = 0; s < this.L; s += 3) {
      if (s > TUNNEL.s0 + 10 && s < TUNNEL.s1 - 6) continue;
      sp.frameAt(s, this.p, this.t, this.r);
      this.occ.markDisk(this.p.x, this.p.z, this.W + 1.6);
    }
    for (const o of [this.occ, this.solid]) {
      for (const r of RIVERS) o.markPolygon(rect(r.x - r.halfWidth - (o === this.occ ? 2.6 : 0.4), -400, r.x + r.halfWidth + (o === this.occ ? 2.6 : 0.4), 440));
      o.markPolygon(rect(OPERA_POS.x - 14, OPERA_POS.z - 19, OPERA_POS.x + 14, OPERA_POS.z + 19));
      o.markPolygon(rect(BASILICA_POS.x - 41, BASILICA_POS.z - 28, BASILICA_POS.x + 37, BASILICA_POS.z + 28));
      o.markDisk(METAL_TOWER_POS.x, METAL_TOWER_POS.z, 8);
      o.markDisk(CRAYON_POS.x, CRAYON_POS.z, 17);
      o.markDisk(CONFLUENCE_POS.x, CONFLUENCE_POS.z, 34);
      // portails du tunnel
      o.markPolygon(rect(8, -52, 72, -45));
      o.markPolygon(rect(127, -182, 137, -118));
      for (const x of [SAONE.x - SAONE.halfWidth - 3, SAONE.x + SAONE.halfWidth + 3]) o.markPolygon(rect(x - 3, PASSERELLE_Z - 4, x + 3, PASSERELLE_Z + 4));
      const Q = (u: number, v: number): XZ => [trab.a.x + trab.dir.x * u + trab.right.x * v, trab.a.z + trab.dir.z * u + trab.right.z * v];
      const h = trab.halfWidth + 0.75;
      o.markPolygon([Q(-6, -h), Q(trab.len + 6, -h), Q(trab.len + 6, h), Q(-6, h)]);
      const [b, w] = [BOUCHON_SPOT, this.W];
      const [s0, s1] = [b.s - b.halfAlong + 0.5, b.s + b.halfAlong - 0.5];
      o.markPolygon([this.at(s0, -(w + b.latOffset - (o === this.occ ? 4 : 0.2))), this.at(s1, -(w + b.latOffset - (o === this.occ ? 4 : 0.2))), this.at(s1, -(w + b.latOuter)), this.at(s0, -(w + b.latOuter))]);
    }
    for (const k of VIEUX_LYON_KEEP_OUT) this.occ.markPolygon(rect(k.x0, k.z0, k.x1, k.z1));
    // la nef, le palais et la tour sont pleins ; la place Saint-Jean reste ouverte aux passants
    this.solid.markPolygon(rect(-147, 18, -101, 48));
    this.solid.markPolygon(rect(-107, -11, -90, 21));
    this.solid.markDisk(-120, 61, 3.4);
    this.occ.markPolygon(rect(BELLECOUR.x0 - 2, BELLECOUR.z0 - 2, BELLECOUR.x1 + 2, BELLECOUR.z1 + 2));
    this.solid.markDisk(5, 16, 8.5);
  }

  // ------------------------------------------------------------------ Repères

  /** Point du plan à l'abscisse s et au latéral `lat` (+ = droite). */
  at(s: number, lat: number): XZ {
    this.track.spline.frameAt(((s % this.L) + this.L) % this.L, this.p, this.t, this.r);
    return [this.p.x + this.r.x * lat, this.p.z + this.r.z * lat];
  }

  sAt(x: number, z: number): number {
    return this.locate(x, z).s;
  }

  /** Distance à l'axe de la piste. */
  dist(x: number, z: number): number {
    return Math.abs(this.locate(x, z).lat);
  }

  y(x: number, z: number): number {
    return this.terrain.heightAt(x, z);
  }

  wet(x: number, m = 0): boolean {
    return RIVERS.some((r) => Math.abs(x - r.x) < r.halfWidth + m);
  }

  /** Repère au sol, +z vers la chaussée (+ `turn` rad). */
  frame(s: number, lat: number, turn = 0): THREE.Matrix4 {
    const [x, z] = this.at(s, lat);
    const g = lat > 0 ? -1 : 1;
    return placeY(x, this.y(x, z), z, Math.atan2(this.r.x * g, this.r.z * g) + turn);
  }

  /** Repère au sol en (x, z), +z vers `yaw`. */
  spot(x: number, z: number, yaw: number, dy = 0): THREE.Matrix4 {
    return placeY(x, this.y(x, z) + dy, z, yaw);
  }

  reserve(poly: ReadonlyArray<XZ>): void {
    this.occ.markPolygon(poly);
    this.solid.markPolygon(poly);
  }

  reserveDisk(x: number, z: number, r: number): void {
    this.occ.markDisk(x, z, r);
    this.solid.markDisk(x, z, r);
  }

  // ------------------------------------------------------------------ Maisons

  private pick<T>(a: ReadonlyArray<T>): T {
    return a[Math.min(a.length - 1, Math.floor(this.rand() * a.length))];
  }

  /** Rangée au bord de la piste : façades à `setback` m du mur. */
  roadRow(s0: number, s1: number, side: 1 | -1, setback: number, style: TownStyle, o: Partial<RowSpec> = {}): void {
    const near = this.W + setback;
    this.row((s, off) => this.at(s, side * (near + off)), { s0, s1, style, dress: true, road: true, ...o });
  }

  /** Rangée le long d'une ligne droite ; l'arrière des maisons est à gauche (1) ou à droite (−1) de a → b, vu du ciel. */
  lineRow(a: XZ, b: XZ, side: 1 | -1, style: TownStyle, o: Partial<RowSpec> = {}, wave = 0): void {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dx = (b[0] - a[0]) / l;
    const dz = (b[1] - a[1]) / l;
    const ph = a[0] * 0.37 + a[1] * 0.23;
    this.row(
      (s, off) => {
        const k = off + wave * Math.sin(s / 23 + ph);
        return [a[0] + dx * s - dz * side * k, a[1] + dz * s + dx * side * k];
      },
      { s0: 0, s1: l, style, ...o },
    );
  }

  /** Rangée est-ouest, façades au sud (`face` = 1) ou au nord (−1). */
  rowX(x0: number, x1: number, z: number, face: 1 | -1, style: TownStyle, o: Partial<RowSpec> = {}, wave = 0): void {
    this.lineRow([x0, z], [x1, z], face > 0 ? -1 : 1, style, o, wave);
  }

  /** Rangée nord-sud, façades à l'est (`face` = 1) ou à l'ouest (−1). */
  rowZ(z0: number, z1: number, x: number, face: 1 | -1, style: TownStyle, o: Partial<RowSpec> = {}, wave = 0): void {
    this.lineRow([x, z0], [x, z1], face > 0 ? 1 : -1, style, o, wave);
  }

  /**
   * Rangée de maisons mitoyennes : coins partagés (aucun jour dans les virages), hauteurs, enduits et toits variés,
   * pignons habités aux deux bouts, socles de pierre dorée descendus jusqu'au terrain.
   */
  row(line: Street, o: RowSpec): void {
    const { style } = o;
    const sp = this.track.spline;
    const c = new THREE.Color();
    type Joint = { y: number; top: number; low: number; wall: number; roof: number };
    let prev: Joint | null = null;
    let last = '';
    let index = Math.floor(this.rand() * 7);
    const D = style.depth;
    const joint = (s: number, a: Joint | null, b: Joint | null): void => {
      if (!a && !b) return;
      const f = line(s, 0);
      const g = line(s, D);
      const q = line(s + 0.5, 0);
      const end = !a || !b;
      const hi = !b || (a && a.top > b.top) ? (a as Joint) : (b as Joint);
      const lo = end ? hi.y : Math.min((a as Joint).top, (b as Joint).top);
      const sg = hi === a ? 1 : -1;
      const to: V3 = [(q[0] - f[0]) * sg, 0, (q[1] - f[1]) * sg];
      const flip = -(g[1] - f[1]) * to[0] + (g[0] - f[0]) * to[2] < 0;
      const [m, n] = flip ? [g, f] : [f, g];
      if (hi.top - lo > 0.05) {
        if (end) this.skin.quad([m[0], lo, m[1]], [n[0], lo, n[1]], [n[0], hi.top, n[1]], [m[0], hi.top, m[1]], this.rand() < 0.14 ? 'pignonPub' : 'pignon', this.pick(TINTS));
        else this.skin.flat([[m[0], lo, m[1]], [n[0], lo, n[1]], [n[0], hi.top, n[1]], [m[0], hi.top, m[1]]], hi.wall, to);
      }
      if (end && hi.low < hi.y - 0.05) this.skin.quad([m[0], hi.low, m[1]], [n[0], hi.low, n[1]], [n[0], hi.y, n[1]], [m[0], hi.y, m[1]], 'doree');
      // triangle du toit
      const h = line(s, D / 2);
      for (const j of [a, b]) if (j) this.skin.flat([[f[0], j.top, f[1]], [g[0], j.top, g[1]], [h[0], j.top + j.roof, h[1]]], j.wall, j === a ? [to[0] * sg, 0, to[2] * sg] : [-to[0] * sg, 0, -to[2] * sg]);
    };
    let s = o.s0;
    while (s < o.s1 - 2) {
      if (style.garden > 0 && this.rand() < style.garden) {
        joint(s, prev, null);
        prev = null;
        const gap = 5 + this.rand() * 6;
        const [tx, tz] = line(s + gap / 2, D * (0.25 + this.rand() * 0.4));
        this.tree(this.rand() < 0.6 ? 'round' : 'cypress', tx, tz, 0.75 + this.rand() * 0.4);
        s += gap;
        continue;
      }
      const a = line(s, 0);
      const a1 = line(s + 1, 0);
      const k = Math.hypot(a1[0] - a[0], a1[1] - a[1]);
      const room = (o.s1 - s) * k;
      const w = room < style.bay * 1.5 ? room : room < style.bay * 2.3 ? room / 2 : style.bay * (0.84 + this.rand() * 0.34);
      const e = s + w / k;
      const b = line(e, 0);
      const cc = line(e, D);
      const d = line(s, D);
      const i0 = Math.min(1, w * 0.2) / k;
      // intérieur d'un virage serré : l'arrière de la maison se refermerait sur lui-même
      const folded = (cc[0] - d[0]) * (b[0] - a[0]) + (cc[1] - d[1]) * (b[1] - a[1]) < w * w * 0.3;
      if (w < 3.5 || folded || !this.occ.isFree([line(s + i0, 0.7), line(e - i0, 0.7), line(e - i0, D - 0.8), line(s + i0, D - 0.8)])) {
        joint(s, prev, null);
        prev = null;
        s += 1.5;
        continue;
      }
      let cell = last;
      while (cell === last) cell = this.pick(style.facades);
      const mx = (a[0] + b[0]) / 2;
      const mz = (a[1] + b[1]) / 2;
      const ys = [a, b, cc, d].map(([x, z]) => this.y(x, z));
      const low = Math.min(...ys) - 0.6;
      const y = o.road ? Math.min(sp.baseY(this.sAt(a[0], a[1])), sp.baseY(this.sAt(b[0], b[1]))) - 0.12 : Math.max(Math.min(ys[0], ys[1]), Math.min(ys[2], ys[3]) - 1);
      const roof = style.roof * (0.85 + this.rand() * 0.3);
      let h = style.h[0] + this.rand() * (style.h[1] - style.h[0]);
      if (o.maxTop !== undefined) h = Math.min(h, o.maxTop - y - roof);
      if (h < 4) {
        joint(s, prev, null);
        prev = null;
        s = e;
        continue;
      }
      last = cell;
      const tint = this.pick(TINTS);
      const wall = c.setHex(WALLS[cell]).multiply(new THREE.Color(tint)).getHex();
      // façade lue de gauche à droite depuis la rue
      const back: XZ = [d[0] - a[0], d[1] - a[1]];
      const swap = -(b[1] - a[1]) * back[0] + (b[0] - a[0]) * back[1] > 0;
      const [A, B, C2, D2] = swap ? [b, a, d, cc] : [a, b, cc, d];
      const P = (q: XZ, yy: number): V3 => [q[0], yy, q[1]];
      this.skin.quad(P(A, y), P(B, y), P(B, y + h), P(A, y + h), cell, tint);
      if (low < y - 0.05) this.skin.quad(P(A, low), P(B, low), P(B, y), P(A, y), 'doree');
      this.skin.quad(P(C2, y), P(D2, y), P(D2, y + h), P(C2, y + h), BACKS[cell] ?? cell, tint, [0, 0.33, 1, 1]);
      if (low < y - 0.05) this.skin.quad(P(C2, low), P(D2, low), P(D2, y), P(C2, y), 'doree');
      // toit à deux pans, avant-toits débordants
      const mix = (u: XZ, v: XZ, f: number): XZ => [u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f];
      const over = 0.45 / D;
      const R1 = P(mix(A, D2, 0.5), y + h + roof);
      const R2 = P(mix(B, C2, 0.5), y + h + roof);
      const tile = this.pick(TILES);
      this.skin.quad(P(mix(A, D2, -over), y + h - 0.12), P(mix(B, C2, -over), y + h - 0.12), R2, R1, 'tuiles', tile);
      this.skin.quad(P(mix(C2, B, -over), y + h - 0.12), P(mix(D2, A, -over), y + h - 0.12), R1, R2, 'tuiles', tile);
      const cur: Joint = { y, top: y + h, low, wall, roof };
      joint(s, prev, cur);
      const f0 = line((s + e) / 2, 0);
      const f1 = line((s + e) / 2, 1);
      const yaw = Math.atan2(f0[0] - f1[0], f0[1] - f1[1]);
      const m = { x: (a[0] + b[0] + cc[0] + d[0]) / 4, y, z: (a[1] + b[1] + cc[1] + d[1]) / 4, yaw, w: Math.hypot(b[0] - a[0], b[1] - a[1]), h, d: D, cell, front: o.road === true };
      if (o.dress) this.dress(placeY(mx, y, mz, yaw), m, index);
      this.maisons.push(m);
      this.chimney(m, roof, index);
      index++;
      prev = cur;
      this.reserve([a, b, cc, d]);
      s = e;
    }
    joint(s, prev, null);
  }

  /** Souche de cheminée, une maison sur trois. */
  private chimney(m: Maison, roof: number, index: number): void {
    if (index % (m.front ? 3 : 4)) return;
    const f = placeY(m.x + Math.cos(m.yaw) * m.w * 0.28, m.y + m.h + roof - 0.7, m.z - Math.sin(m.yaw) * m.w * 0.28, m.yaw);
    ledge(this.kit, f, -0.7, 0.7, 0, 1.8, -0.3, 0.3, 0xd9a078);
    if (m.front) ledge(this.kit, f, -0.55, 0.55, 1.8, 2.1, -0.18, 0.18, 0xb8603c);
  }

  /** Relief : corniche, stores, balcons fleuris, jardinières. */
  private dress(f: THREE.Matrix4, { w, h, cell }: Maison, index: number): void {
    const { kit } = this;
    const kind = Object.keys(SIZE).find((k) => cell.startsWith(k));
    const [mw, mh] = kind ? SIZE[kind] : cell === 'fresque' ? [16, 18] : [7.5, 13];
    const X = (u: number): number => (u / mw - 0.5) * w;
    const Y = (v: number): number => (v / mh) * h;
    const deep = kind === 'presqu' || kind === 'gauche' ? 0.6 : 0.4;
    ledge(kit, f, -w / 2, w / 2, h - 0.4, h - 0.04, 0, deep, kind ? 0xf1e4c8 : 0xc08a5c, true);
    const tone = AWNING[cell];
    if (tone !== undefined) awning(kit, f, X(0.4), X(kind ? 7.2 : 7.1), tone, Y(kind ? 2.52 : 2.28)); // sous l'enseigne peinte
    const blooms = [0xd8343a, 0xe0489a, 0xf2c53d, 0xffffff];
    if (kind === 'presqu') {
      ledge(kit, f, X(0.3), X(9.7), Y(4.5), Y(4.68), 0, 0.8, 0xf1e4c8, true);
      ledge(kit, f, X(0.3), X(9.7), Y(5.5), Y(5.58), 0.73, 0.8, 0x2c3034);
      if (index % 3 === 1) flowerBalcony(kit, f, X(5), Y(7.9), w * 0.2, blooms[index % 4]);
    } else if (kind === 'gauche') {
      ledge(kit, f, X(0.3), X(9.7), Y(4.3), Y(4.5), 0, 0.8, 0xf1e4c8, true);
      ledge(kit, f, X(0.3), X(9.7), Y(5.35), Y(5.43), 0.73, 0.8, 0x2c3034);
    } else if (kind === 'colline') {
      if (index % 2) windowBox(kit, f, X(4), Y(4.45), w * 0.16, blooms[index % 4]);
    } else if (!kind && cell !== 'fresque') {
      if (index % 2) windowBox(kit, f, X(5.55), Y(7.05), w * 0.24, blooms[index % 4]);
      else if (index % 4 === 0) linen(kit, f, X(0.8), X(6.7), Y(9.4), 0.7, this.rand);
    }
  }

  /** Une façade voulue à un endroit voulu (fresque), avec murs et toit. */
  landmark(x: number, z: number, yaw: number, w: number, d: number, h: number, cell: string): void {
    const y = Math.min(this.y(x, z), this.y(x, z - d));
    const m = placeY(x, y, z, yaw);
    this.skin.panel(m, -w / 2, w / 2, 0, h, 0, cell);
    const V = (a: number, b: number, c: number): V3 => {
      this.p.set(a, b, c).applyMatrix4(m);
      return [this.p.x, this.p.y, this.p.z];
    };
    for (const g of [-1, 1]) {
      const [n, q] = g < 0 ? [-d, 0] : [0, -d];
      const X = (g * w) / 2;
      this.skin.quad(V(X, 0, n), V(X, 0, q), V(X, h, q), V(X, h, n), 'pignon');
      this.skin.flat([V(X, h, 0), V(X, h, -d), V(X, h + 2.4, -d / 2)], WALLS.pignon, [Math.cos(yaw) * g, 0, -Math.sin(yaw) * g]);
    }
    this.skin.quad(V(w / 2, 0, -d), V(-w / 2, 0, -d), V(-w / 2, h, -d), V(w / 2, h, -d), BACKS[cell] ?? cell);
    this.skin.quad(V(-w / 2, -1.6, 0), V(w / 2, -1.6, 0), V(w / 2, 0, 0), V(-w / 2, 0, 0), 'doree');
    this.skin.quad(V(-w / 2 - 0.4, h - 0.1, 0.5), V(w / 2 + 0.4, h - 0.1, 0.5), V(w / 2 + 0.4, h + 2.4, -d / 2), V(-w / 2 - 0.4, h + 2.4, -d / 2), 'tuiles', TILES[0]);
    this.skin.quad(V(w / 2 + 0.4, h - 0.1, -d - 0.5), V(-w / 2 - 0.4, h - 0.1, -d - 0.5), V(-w / 2 - 0.4, h + 2.4, -d / 2), V(w / 2 + 0.4, h + 2.4, -d / 2), 'tuiles', TILES[0]);
    ledge(this.kit, m, -w / 2, w / 2, h - 0.4, h - 0.02, 0, 0.6, 0xf1e4c8, true);
    const c = V(0, 0, -d / 2);
    this.maisons.push({ x: c[0], y, z: c[2], yaw, w, h, d, cell, front: false });
    const [a, b, e, g] = [V(-w / 2, 0, 0), V(w / 2, 0, 0), V(w / 2, 0, -d), V(-w / 2, 0, -d)];
    this.reserve([[a[0], a[2]], [b[0], b[2]], [e[0], e[2]], [g[0], g[2]]]);
  }

  /** Remplit les quartiers plats restés libres. */
  *fill(reach: number): Steps<void> {
    const flat = (): boolean => true;
    yield;
    this.filled = yield* fillSteps(this.blocks, {
      occupancy: this.occ,
      height: (x, z) => this.y(x, z),
      districts: [
        { test: (x) => x < SAONE.x, style: block(VIEUX), cell: [27, 23], street: 6, height: [11, 14.5] },
        { test: (x, z) => x < 140 && z < -40, style: block(CANUTS), cell: [28, 24], street: 7, height: [15, 18.5] },
        { test: (x) => x < 158, style: block(PRESQU), cell: [30, 26], street: 7, height: [15, 19] },
        { test: flat, style: block(GAUCHE), cell: [34, 30], street: 8, height: [17, 22] },
      ],
      accept: (x, z) => this.dist(x, z) < reach && this.y(x, z) < 1 && this.y(x - 12, z) < 2 && this.y(x + 12, z) < 2,
      rand: this.rand,
      under: 0.4,
    });
  }

  // ------------------------------------------------------------------ Pentes de Fourvière

  /** Mur de soutènement fleuri côté amont, de s0 à s1, interrompu devant les escaliers `gaps`. */
  retaining(s0: number, s1: number, side: 1 | -1, h: number, gaps: ReadonlyArray<number> = []): void {
    const { kit } = this;
    const lat = side * (this.W + 1.3);
    const n = Math.max(1, Math.round((s1 - s0) / 5));
    const yAt = (s: number): number => this.track.spline.baseY(s);
    for (let i = 0; i < n; i++) {
      const a = s0 + ((s1 - s0) * i) / n;
      const b = s0 + ((s1 - s0) * (i + 1)) / n;
      if (gaps.some((g) => g > a - 2 && g < b + 2)) continue;
      const [A, B] = [this.at(a, lat), this.at(b, lat)];
      const [ya, yb] = [yAt(a), yAt(b)];
      const V = (q: XZ, y: number): V3 => [q[0], y, q[1]];
      const [l, r, yl, yr] = side > 0 ? [B, A, yb, ya] : [A, B, ya, yb]; // vu depuis la piste
      this.skin.quad(V(l, yl - 0.6), V(r, yr - 0.6), V(r, yr + h), V(l, yl + h), 'lierre', TINTS[i % 5]);
      const [C, D] = [this.at(a, lat + side * 0.7), this.at(b, lat + side * 0.7)];
      this.skin.flat([V(A, ya + h), V(B, yb + h), V(D, yb + h), V(C, ya + h)], 0xe9d9b4, [0, 1, 0]);
      if (i % 3 === 1) {
        const [x, z] = this.at((a + b) / 2, lat);
        const m = placeY(x, (ya + yb) / 2, z, Math.atan2(-this.r.x * side, -this.r.z * side));
        ledge(kit, m, -0.5, 0.5, -0.4, h - 0.5, 0, 0.5, 0xc9a870);
        ledge(kit, m, -1.6, 1.6, h, h + 0.4, -0.7, 0.15, 0x5f8f42);
        ledge(kit, m, -1.4, 1.4, h + 0.4, h + 0.7, -0.6, 0.1, [0xd8343a, 0xb06ac8, 0xf2c53d, 0xe0489a][i % 4]);
      }
    }
  }

  /** Escalier de pierre qui grimpe la pente, perpendiculaire à la piste, rampe au milieu. */
  stairs(s: number, side: 1 | -1, len: number): void {
    const { kit } = this;
    const near = this.W + 1.2;
    const [ax, az] = this.at(s, side * near);
    const [ox, oz] = [this.r.x * side, this.r.z * side];
    const base = this.track.spline.baseY(s) - 0.1;
    const m = placeY(ax, base, az, Math.atan2(-ox, -oz)); // +z vers la piste
    const n = Math.max(6, Math.round(len / 0.9));
    let top = 0;
    for (let i = 0; i < n; i++) {
      const q = (len * (i + 0.5)) / n;
      top = Math.max(top + 0.12, this.y(ax + ox * q, az + oz * q) - base + 0.25);
      ledge(kit, m, -1.9, 1.9, top - 1.4, top, -(len * (i + 1)) / n - 0.1, -(len * i) / n, i % 2 ? 0xe9dcc0 : 0xd8c6a0);
      if (i % 4 === 1) {
        ledge(kit, m, -0.05, 0.05, top, top + 1.05, -q - 0.05, -q + 0.05, 0x2f3a34);
        for (const g of [-2.2, 2.2]) ledge(kit, m, g - 0.3, g + 0.3, top - 1, top + 0.55, -q - 1.6, -q + 0.3, 0xcbb082);
      }
    }
    const P = (a: number, b: number): XZ => {
      const v = new THREE.Vector3(a, 0, -b).applyMatrix4(m);
      return [v.x, v.z];
    };
    this.reserve([P(-2.6, 0), P(2.6, 0), P(2.6, len), P(-2.6, len)]);
  }

  // ------------------------------------------------------------------ Arbres et passants

  /** Arbre, si le terrain s'y prête (ni sur la piste, ni dans l'eau, ni dans un mur, ni collé à un autre). */
  tree(kind: TreeKind, x: number, z: number, s: number, margin = 2.6): boolean {
    if (this.dist(x, z) < this.W + margin || this.solid.at(x, z)) return false;
    const h = [this.y(x + 1.5, z), this.y(x - 1.5, z), this.y(x, z + 1.5), this.y(x, z - 1.5)];
    if (Math.max(...h) - Math.min(...h) > 3.4) return false;
    const gap = kind === 'cypress' ? 5 : 16;
    for (const l of Object.values(this.trees)) if (l.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < gap)) return false;
    this.trees[kind].push({ x, y: Math.min(this.y(x, z), ...h) - 0.1, z, s, yaw: this.rand() * Math.PI * 2 });
    return true;
  }

  /** Sème `n` arbres dans un rectangle, là où le terrain dépasse `minY`. */
  grove(x0: number, z0: number, x1: number, z1: number, n: number, minY = -1, margin = 3.4): void {
    for (let k = 0, made = 0; k < n * 14 && made < n; k++) {
      const x = x0 + this.rand() * (x1 - x0);
      const z = z0 + this.rand() * (z1 - z0);
      if (this.y(x, z) >= minY && this.tree(this.rand() < 0.68 ? 'round' : 'cypress', x, z, 0.7 + this.rand() * 0.45, margin)) made++;
    }
  }

  person(zone: CrowdZone, x: number, z: number, yaw: number, mode: CrowdMode, look: CrowdLook = {}, y?: number): boolean {
    if (this.dist(x, z) < this.W + 0.8 || (y === undefined && this.solid.at(x, z))) return false;
    this.crowds[zone].add(x, y ?? this.y(x, z) + 0.05, z, yaw, mode, look);
    return true;
  }

  /** `n` spectateurs accoudés au muret entre s0 et s1. */
  fans(zone: CrowdZone, s0: number, s1: number, side: 1 | -1, n: number, rows = 1): void {
    for (let i = 0; i < n; i++) {
      const s = s0 + ((s1 - s0) * (i + this.rand() * 0.8)) / n;
      const [x, z] = this.at(s, side * (this.W + 1 + (i % rows) * 0.95));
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
      if (this.rand() < 0.62) this.person(zone, x, z, yaw, 'walk', { range: 2 + this.rand() * 2.5 });
      else {
        this.person(zone, x, z, yaw + 1.4, 'idle');
        this.person(zone, x + 0.9, z + 0.3, yaw - 1.6, 'idle');
      }
    }
  }

  /** Points du trottoir entre s0 et s1, au latéral `lat`. */
  kerb(s0: number, s1: number, lat: number): XZ[] {
    const out: XZ[] = [];
    for (let s = s0; s <= s1; s += 9) out.push(this.at(s, lat));
    return out;
  }

  // ------------------------------------------------------------------ Assemblage

  /** Panneau peint dans le repère `m`, face +z. */
  sign(m: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, cell: string): void {
    this.skin.panel(m, x - w / 2, x + w / 2, y, y + h, z, cell);
  }

  buildTown(): THREE.Mesh {
    const mesh = this.blocks.build('lyon:town');
    this.skin.mergeInto(mesh);
    mesh.userData.bankAware = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

