/**
 * Marseille — la ville autour de la piste : plan d'occupation, rangées de maisons mitoyennes le long de la route et sur
 * les pentes (toits de tuiles étagés), ruelles en escalier, passants, arbres, horizon. Côté terre, aucun point de la
 * piste ne doit montrer le vide derrière la première rangée ; côté mer, rien ne monte. Outils : props/common/.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { Skin, type V3 } from '../bruxelles/skin';
import { CityBlocks } from '../common/cityBlocks';
import { Crowd, type CrowdLook, type CrowdMode } from '../common/crowd';
import type { FacadeAtlas } from '../common/facadeAtlas';
import { Occupancy, type XZ } from '../common/occupancy';
import { createSkyline } from '../common/skyline';
import type { PropKit } from '../londres/kit';
import { awning, ledge } from '../londres/street';
import { flowerBalcony, linen, windowBox } from '../rome/street';
import { placeY } from './kit';
import { AUFFES_FLIGHT } from './flight';
import { AUFFES, CHANNEL, PORT, coastX } from './layout';
import { trackLocator, type MarseilleTerrain, type StairBand, type TrackLoc } from './terrain';
import { MARSEILLE_SKYLINE, TILES, TINTS, WALLS, marseilleAtlas, type TownStyle } from './town';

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
  /** Reliefs (balcons, stores, linge). */
  dress?: boolean;
  /** Socle posé sur la chaussée voisine plutôt que sur le terrain. */
  road?: boolean;
  /** Hauteur maximale absolue du faîtage (vue à garder). */
  maxTop?: number;
}

export interface TreeSpot {
  x: number;
  y: number;
  z: number;
  s: number;
  yaw: number;
}

export type CrowdZone = 'port' | 'corniche' | 'panier';
export type TreeKind = 'pines' | 'planes' | 'palms' | 'cypresses';

export class MarseilleVille {
  readonly occ = new Occupancy(-480, -340, 330, 460, 1);
  /** Bâti, bassins et mobilier : ni arbre ni passant. */
  readonly solid = new Occupancy(-480, -340, 330, 460, 1);
  readonly atlas: FacadeAtlas = marseilleAtlas();
  readonly skin = new Skin(this.atlas);
  readonly blocks: CityBlocks;
  readonly maisons: Maison[] = [];
  readonly trees: Record<TreeKind, TreeSpot[]> = { pines: [], planes: [], palms: [], cypresses: [] };
  readonly crowds: Record<CrowdZone, Crowd>;
  readonly locate: (x: number, z: number) => TrackLoc;
  private readonly W: number;
  private readonly L: number;
  private readonly p = new THREE.Vector3();
  private readonly t = new THREE.Vector3();
  private readonly r = new THREE.Vector3();

  constructor(
    private readonly track: BuiltTrack,
    readonly terrain: MarseilleTerrain,
    stairs: StairBand,
    readonly kit: PropKit,
    /** Abscisse du pied du tremplin de vol. */
    private readonly flightS: number,
    private readonly rand: () => number,
  ) {
    this.W = track.wallHalfWidth;
    this.L = track.spline.length;
    this.locate = trackLocator(track.spline);
    this.blocks = new CityBlocks(this.atlas, rand);
    const crowd = (): Crowd => new Crowd(rand);
    this.crowds = { port: crowd(), corniche: crowd(), panier: crowd() };
    this.occ.markTrack(track.spline, 1.6);
    // eau : bassins, passe, crique, mer et rochers du bord
    for (const o of [this.occ, this.solid]) {
      const m = o === this.occ ? 9 : 0.5;
      o.markPolygon(rect(PORT.x0 - 6, PORT.z0 - m, PORT.x1 + 6.8, PORT.z1 + 3));
      o.markPolygon(rect(CHANNEL.x0, CHANNEL.z0 - 6, CHANNEL.x1, CHANNEL.z1 + 6));
      o.markPolygon(rect(AUFFES.x0, AUFFES.z0 - 0.5, AUFFES.x1, AUFFES.z1 + 0.5));
      for (let z = -340; z < 460; z += 10) o.markPolygon(rect(coastX(z + 5) - 26, z, coastX(z + 5) + (o === this.occ ? 22 : 3), z + 10));
      // escalier du raccourci et ses deux bouches
      o.markPolygon(rect(stairs.x0 - 14, stairs.z - stairs.half - 1.3, stairs.x1 + 14, stairs.z + stairs.half + 1.3));
    }
    // couloir de vol plané : rien au-dessus de la chaussée entre le pied et la fin de la réception
    for (let d = -2; d <= AUFFES_FLIGHT.clearEnd + 4; d += 4) this.occ.markPolygon([this.at(flightS + d, -30), this.at(flightS + d + 4.2, -30), this.at(flightS + d + 4.2, 30), this.at(flightS + d, 30)]);
  }

  // -------------------------------------------------------------------------
  // Repères
  // -------------------------------------------------------------------------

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

  /** Terrain gardé libre de maisons (place, jardin), ouvert aux arbres et aux passants. */
  keepOpen(poly: ReadonlyArray<XZ>): void {
    this.occ.markPolygon(poly);
  }

  /** Dans l'emprise du vol plané (rien ne doit dépasser la chaussée) ? */
  underFlight(x: number, z: number): boolean {
    const { s, lat } = this.locate(x, z);
    return s > this.flightS - 4 && s < this.flightS + AUFFES_FLIGHT.clearEnd + 6 && Math.abs(lat) < 31;
  }

  // -------------------------------------------------------------------------
  // Maisons
  // -------------------------------------------------------------------------

  private pick<T>(a: ReadonlyArray<T>): T {
    return a[Math.min(a.length - 1, Math.floor(this.rand() * a.length))];
  }

  /** Rangée au bord de la piste : façades à `setback` m du mur. */
  roadRow(s0: number, s1: number, side: 1 | -1, setback: number, style: TownStyle, o: Partial<RowSpec> = {}): void {
    const near = this.W + setback;
    this.row((s, off) => this.at(s, side * (near + off)), { s0, s1, style, dress: true, road: true, ...o });
  }

  /** Rangée le long d'une ligne droite, façades vers `face` (gauche ou droite de a → b). */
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

  /**
   * Rangée de maisons mitoyennes : coins partagés (aucun jour dans les virages), hauteurs, enduits et toits variés,
   * pignons habités aux deux bouts, socles descendus jusqu'au terrain.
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
        if (end) this.skin.quad([m[0], lo, m[1]], [n[0], lo, n[1]], [n[0], hi.top, n[1]], [m[0], hi.top, m[1]], index % 3 === 0 ? 'pignonPub' : 'pignon', this.pick(TINTS));
        else this.skin.flat([[m[0], lo, m[1]], [n[0], lo, n[1]], [n[0], hi.top, n[1]], [m[0], hi.top, m[1]]], hi.wall, to);
      }
      if (end && hi.low < hi.y - 0.05) this.skin.quad([m[0], hi.low, m[1]], [n[0], hi.low, n[1]], [n[0], hi.y, n[1]], [m[0], hi.y, m[1]], 'calcaire');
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
        this.tree(this.rand() < 0.7 ? 'pines' : 'cypresses', tx, tz, 0.75 + this.rand() * 0.45);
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
      if (low < y - 0.05) this.skin.quad(P(A, low), P(B, low), P(B, y), P(A, y), 'calcaire');
      this.skin.quad(P(C2, y), P(D2, y), P(D2, y + h), P(C2, y + h), WALLS[cell] === WALLS.poulpe ? 'cremeBleu' : cell, tint, [0, 0.33, 1, 1]);
      if (low < y - 0.05) this.skin.quad(P(C2, low), P(D2, low), P(D2, y), P(C2, y), 'calcaire');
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

  /** Souche de cheminée ou chien-assis, une maison sur trois. */
  private chimney(m: Maison, roof: number, index: number): void {
    if (index % (m.front ? 3 : 4)) return;
    const x = m.x + Math.cos(m.yaw) * m.w * 0.28;
    const z = m.z - Math.sin(m.yaw) * m.w * 0.28;
    const f = placeY(x, m.y + m.h + roof - 0.7, z, m.yaw);
    ledge(this.kit, f, -0.45, 0.45, 0, 1.7, -0.3, 0.3, 0xe6c6a0);
    if (m.front) ledge(this.kit, f, -0.52, 0.52, 1.7, 1.95, -0.37, 0.37, 0xb8603c);
  }

  /** Relief : génoise, stores, balcons, jardinières, linge à la fenêtre. */
  private dress(f: THREE.Matrix4, { w, h, cell }: Maison, index: number): void {
    const { kit, rand } = this;
    const quai = cell.startsWith('quai') || cell === 'loggias';
    const villa = cell.startsWith('villa');
    const [mw, mh] = quai ? [cell === 'loggias' ? 12 : 10, 17] : villa ? [11, 7.5] : [7.5, 11.5];
    const X = (u: number): number => (u / mw - 0.5) * w;
    const Y = (v: number): number => (v / mh) * h;
    ledge(kit, f, -w / 2, w / 2, h - 0.34, h - 0.02, 0, 0.34, 0xe4c39a, true);
    const tones: Readonly<Record<string, number>> = {
      ocreSavon: 0x5f7a3c, terreNavette: 0x2f6f94, saumonPanisse: 0xb8402e, quaiPointus: 0x1f5f86, quaiAioli: 0xb8402e, quaiBoule: 0x3f6b45, quaiGlaces: 0xc8508a,
    };
    const tone = tones[cell];
    if (tone !== undefined) awning(kit, f, X(0.4), X(quai ? 7.2 : 7.1), tone, Y(quai ? 2.7 : 2.35));
    const blooms = [0xd8343a, 0xe0489a, 0xf08a3a, 0xf6e27a];
    if (quai && cell !== 'loggias') {
      for (const y of [4.35, 12.95]) {
        ledge(kit, f, X(0.3), X(9.7), Y(y) - 0.18, Y(y), 0, 0.75, 0xf4ead2, true);
        ledge(kit, f, X(0.3), X(9.7), Y(y) + 0.82, Y(y) + 0.9, 0.68, 0.75, 0x2c3034);
      }
    } else if (villa) {
      ledge(kit, f, X(3.7), X(7.3), Y(3.45), Y(3.62), 0, 1, 0xf7f4ec, true);
      ledge(kit, f, X(3.7), X(7.3), Y(4.35), Y(4.45), 0.92, 1, 0xf7f4ec);
    } else if (cell !== 'loggias') {
      if (index % 4 === 1) flowerBalcony(kit, f, X(5.5), Y(3.65), w * 0.32, blooms[index % 4]);
      else if (index % 2 === 0) windowBox(kit, f, X(index % 4 ? 1.95 : 5.5), Y(6.2), w * 0.17, blooms[(index >> 1) % 4]);
      if (cell === 'roseLinge' || cell === 'cremeBleu') linen(kit, f, X(0.8), X(6.7), Y(6.1), 0.7, rand);
    }
  }

  /** Quartier étagé : rangées parallèles, de `x0` à `x1` (ou en z), façades vers `face`. */
  terraces(axis: 'x' | 'z', face: 1 | -1, x0: number, z0: number, x1: number, z1: number, street: number, style: TownStyle, o: Partial<RowSpec> & { wave?: number } = {}): void {
    const pitch = style.depth + street;
    if (axis === 'x') {
      const n = Math.floor((z1 - z0) / pitch);
      for (let i = 0; i < n; i++) {
        const z = face > 0 ? z1 - i * pitch : z0 + i * pitch;
        this.lineRow([x0, z], [x1, z], face > 0 ? -1 : 1, style, o, o.wave ?? 2.2);
      }
    } else {
      const n = Math.floor((x1 - x0) / pitch);
      for (let i = 0; i < n; i++) {
        const x = face > 0 ? x1 - i * pitch : x0 + i * pitch;
        this.lineRow([x, z0], [x, z1], face > 0 ? 1 : -1, style, o, o.wave ?? 2.2);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Ruelle en escalier
  // -------------------------------------------------------------------------

  /**
   * Ruelle qui s'ouvre entre deux maisons de la rangée : marches, murets, linge tendu, porte au fond. À appeler avant
   * les rangées. Largeur 4,6 m, longueur `len` depuis `setback` m derrière le mur de piste.
   */
  alley(s: number, side: 1 | -1, setback: number, len: number): void {
    const { kit } = this;
    const near = this.W + setback - 0.6;
    const [ax, az] = this.at(s, side * near);
    const [ox, oz] = [this.r.x * side, this.r.z * side];
    const base = this.track.spline.baseY(((s % this.L) + this.L) % this.L) - 0.1;
    const ex = ax + ox * len;
    const ez = az + oz * len;
    const yaw = Math.atan2(-ox, -oz);
    const rise = Math.max(1.2, Math.min(9, this.y(ex, ez) - base));
    const m = placeY(ax, base, az, yaw); // +z vers la piste
    const half = 2.1;
    const n = Math.max(6, Math.round(rise / 0.32));
    for (let i = 0; i < n; i++) {
      const z1 = -(len * i) / n;
      ledge(kit, m, -half, half, (rise * i) / n - 0.3, (rise * (i + 1)) / n, -len, z1 - 0.5, i % 2 ? 0xe4d6b6 : 0xd6c6a2);
    }
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) kit.box(sd * (half - 0.25), (rise * (i + 0.6)) / 3.2, -(len * (i + 0.8)) / 3.2, 0.45, 0.75, 0.45, [0xb5623e, 0x3a77a8, 0xe9b25e][i], 0, m);
    for (const [q, y] of [[2.5, 5.2], [6, 7.2]] as const) linen(kit, placeY(ax + ox * (q + 0.7), base, az + oz * (q + 0.7), yaw), -half - 0.1, half + 0.1, y, 0.7, this.rand);
    const P = (a: number, b: number): XZ => {
      const v = new THREE.Vector3(a, 0, -b).applyMatrix4(m);
      return [v.x, v.z];
    };
    this.keepOpen([P(-2.3, 0), P(2.3, 0), P(2.3, len), P(-2.3, len)]);
    this.solid.markPolygon([P(-2.3, 0), P(2.3, 0), P(2.3, len), P(-2.3, len)]);
  }

  // -------------------------------------------------------------------------
  // Arbres et passants
  // -------------------------------------------------------------------------

  /** Arbre, si le terrain s'y prête (ni sur la piste, ni dans l'eau, ni dans un mur, ni sous le vol, ni collé à un autre). */
  tree(kind: TreeKind, x: number, z: number, s: number, margin = 2.6): boolean {
    if (this.dist(x, z) < this.W + margin || this.terrain.isWater(x, z) || this.solid.at(x, z) || this.underFlight(x, z)) return false;
    // ni sur une rupture de pente : le pied serait enterré ou en l'air
    const h = [this.y(x + 2.5, z), this.y(x - 2.5, z), this.y(x, z + 2.5), this.y(x, z - 2.5)];
    if (Math.max(...h) - Math.min(...h) > 1.6) return false;
    const gap = kind === 'pines' ? 26 : 9;
    for (const l of Object.values(this.trees)) if (l.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < gap)) return false;
    this.trees[kind].push({ x, y: Math.min(this.y(x, z), ...h) - 0.1, z, s, yaw: this.rand() * Math.PI * 2 });
    return true;
  }

  /** Sème `n` arbres dans un rectangle. */
  grove(kind: TreeKind, x0: number, z0: number, x1: number, z1: number, n: number, margin = 4): void {
    for (let k = 0, made = 0; k < n * 20 && made < n; k++) {
      const x = x0 + this.rand() * (x1 - x0);
      const z = z0 + this.rand() * (z1 - z0);
      if (this.tree(kind, x, z, 0.75 + this.rand() * 0.45, margin)) made++;
    }
  }

  person(zone: CrowdZone, x: number, z: number, yaw: number, mode: CrowdMode, look: CrowdLook = {}, y?: number): boolean {
    if (this.dist(x, z) < this.W + 0.8 || (y === undefined && this.terrain.isWater(x, z)) || this.solid.at(x, z)) return false;
    this.crowds[zone].add(x, y ?? this.y(x, z) + 0.02, z, yaw, mode, look);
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
      if (this.rand() < 0.65) this.person(zone, x, z, yaw, 'walk', { range: 2 + this.rand() * 3 });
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

  // -------------------------------------------------------------------------
  // Assemblage
  // -------------------------------------------------------------------------

  /** Mur habillé d'une cellule de l'atlas, de a à b (vu de l'extérieur, a à gauche). */
  wall(a: XZ, b: XZ, y0: number, y1: number, cell: string, bay = Infinity): void {
    this.blocks.panel(a, b, y0, y1, cell, 0xffffff, bay);
  }

  /** Panneau peint dans le repère `m`, face +z. */
  sign(m: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, cell: string): void {
    this.skin.panel(m, x - w / 2, x + w / 2, y, y + h, z, cell);
  }

  buildTown(): THREE.Mesh {
    const mesh = this.blocks.build('marseille:town');
    this.skin.mergeInto(mesh);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Horizon : massifs calcaires, toits lointains côté terre seulement (la mer reste ouverte). */
  skyline(): THREE.Mesh | null {
    const mesh = createSkyline(-150, 40, MARSEILLE_SKYLINE, 1660);
    if (!mesh) return null;
    const g = mesh.geometry;
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    const P: number[] = [];
    const U: number[] = [];
    for (let i = 0; i + 2 < pos.count; i += 3) {
      const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3 + 150;
      const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3 - 40;
      const a = Math.abs(Math.atan2(z, -x)); // 0 = plein ouest
      if (a < (Math.hypot(x, z) < 800 ? 1.35 : 0.95)) continue;
      for (let k = i; k < i + 3; k++) {
        P.push(pos.getX(k), pos.getY(k), pos.getZ(k));
        U.push(uv.getX(k), uv.getY(k));
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    return mesh;
  }
}
