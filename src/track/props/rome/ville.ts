/**
 * Rome — la ville autour de la piste : plan d'occupation, sols (travertin, sampietrini, bitume, pelouses, terre des
 * fouilles), Tibre et ses quais, rangées mitoyennes, remplissage des quartiers, places, passants. Aucun point de la
 * piste ne doit montrer le vide derrière la première rangée. Outils génériques : src/track/props/common/.
 */
import * as THREE from 'three';
import type { BuiltTrack, GeometryBatch } from '../../TrackBuilder';
import { CityBlocks, fillSteps } from '../common/cityBlocks';
import { Crowd, type CrowdLook, type CrowdMode } from '../common/crowd';
import type { GroundKind } from '../common/groundDetail';
import { Occupancy, inPolygon, trackDistance, type XZ } from '../common/occupancy';
import { createSkyline } from '../common/skyline';
import { DirectBatch, PropKit } from '../londres/kit';
import { awning, ledge } from '../londres/street';
import { placeY } from './kit';
import { flowerBalcony, linen, pergola, windowBox } from './street';
import { ANTIQUE_SKYLINE, antiqueAtlas } from './antiqueTown';
import { BORGO, CENTRO, COLLI, LUNGO, RIONE, ROME_SKYLINE, WALLS, romeAtlas, type TownStyle } from './town';
import type { Steps } from '../../../core/steps';

const UP = new THREE.Vector3(0, 1, 0);
/** Niveau du sol de la ville, juste sous la chaussée (la physique, elle, ne connaît que la piste). */
export const LAND_Y = -0.1;

/** Tibre : rive gauche (côté piste), rive droite, extrémités, niveau de l'eau. Décor seul. */
export const TIBER = { east: -349.5, west: -416, z0: -640, z1: 470, y: -1 } as const;

/** Couleurs de sol, associées à un motif par `groundKind`. */
export const SOL = {
  travertin: 0xdccaa6, sampietrini: 0x9a8d7c, rue: 0x7a7168, pelouse: 0x93ae55, terre: 0xc39d69, quai: 0xd6c6a4, via: 0x8d8375,
} as const;
const KINDS = new Map<number, GroundKind>([
  [SOL.travertin, 'slab'], [SOL.quai, 'slab'], [SOL.sampietrini, 'sett'], [SOL.via, 'sett'], [SOL.rue, 'asphalt'], [SOL.pelouse, 'grass'], [SOL.terre, 'grass'],
]);
export const groundKind = (hex: number): GroundKind => KINDS.get(hex) ?? 'none';

const rect = (x0: number, z0: number, x1: number, z1: number): XZ[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** Espaces ouverts : polygone et sol, le premier trouvé l'emporte. Rien n'y est construit par le remplissage. */
const OPEN: ReadonlyArray<{ poly: ReadonlyArray<XZ>; sol: number }> = [
  { poly: rect(-160, -82, -20, -77.5), sol: SOL.via }, // Via Sacra
  { poly: rect(-184, -107, -20, -64), sol: SOL.terre }, // Forum romain
  { poly: rect(-166, -64, -48, -13), sol: SOL.pelouse }, // Palatin
  { poly: rect(-48, -64, -14, -13), sol: SOL.sampietrini }, // place de l'arc
  { poly: rect(-20, -107, 80, -13), sol: SOL.travertin }, // place du Colisée
  { poly: rect(-154, 13, 6, 47), sol: SOL.pelouse }, // Circo Massimo
  { poly: [[-240, -186], [-184, -186], [-176, -172], [-176, -134], [-240, -134]], sol: SOL.terre }, // forum de Trajan
  { poly: rect(-229, -352, -203, -292), sol: SOL.sampietrini }, // Navone
  { poly: rect(-236, -292, -196, -262), sol: SOL.sampietrini }, // largo au sud de Navone
  { poly: [[-296, -96], [-164, -96], [-164, -26], [-198, -26], [-198, 14], [-262, 14], [-262, -26], [-296, -26]], sol: SOL.travertin }, // place Saint-Pierre
  { poly: rect(-319, 44, -287, 104), sol: SOL.pelouse }, // jardins du château
];

export interface CasaSpot {
  /** Repère au milieu de la façade, au niveau de la rue, +z vers la chaussée. */
  f: THREE.Matrix4;
  w: number;
  h: number;
  cell: string;
  index: number;
}

/** Emprise d'un immeuble de rue (tests, devantures). `rotY` : +z local vers la chaussée. */
export interface Casa {
  x: number;
  y: number;
  z: number;
  rotY: number;
  w: number;
  h: number;
  d: number;
  facade: number;
}

export interface RowSpec {
  s0: number;
  s1: number;
  side: 1 | -1;
  /** Retrait de la façade derrière le mur de piste et profondeur (m). */
  setback: number;
  depth: number;
  style: TownStyle;
  /** Décrochements de façade : 0 = simple corniche. */
  relief?: boolean;
}

/** Une foule par quartier : seules celles du voisinage sont dessinées. */
export type CrowdZone = 'colisee' | 'centre' | 'tibre';

export class RomeVille {
  readonly occ = new Occupancy(-560, -480, 190, 220, 1);
  readonly blocks: CityBlocks;
  readonly ground = new DirectBatch();
  readonly crowds: Record<CrowdZone, Crowd>;
  readonly casas: Casa[] = [];
  readonly pines: Array<{ x: number; y: number; z: number; s: number }> = [];
  readonly cypresses: Array<{ x: number; y: number; z: number; s: number }> = [];
  readonly planes: Array<{ x: number; y: number; z: number; s: number }> = [];
  /** Bâti, bassins et mobilier : ni arbre ni passant. */
  private readonly solid = new Occupancy(-560, -480, 190, 220, 1);
  readonly dist: (x: number, z: number) => number;
  private readonly W: number;
  private readonly L: number;
  private readonly p = new THREE.Vector3();
  private readonly t = new THREE.Vector3();
  private readonly r = new THREE.Vector3();

  constructor(
    private readonly track: BuiltTrack,
    readonly kit: PropKit,
    private readonly rand: () => number,
    /** Rome antique : façades peintes, ni cheminée ni immeuble sur l'autre rive (un aqueduc y passe). */
    private readonly antique = false,
  ) {
    this.W = track.wallHalfWidth;
    this.L = track.spline.length;
    this.dist = trackDistance(track.spline);
    this.blocks = new CityBlocks(antique ? antiqueAtlas() : romeAtlas(), rand);
    const crowd = (): Crowd => new Crowd(rand);
    this.crowds = { colisee: crowd(), centre: crowd(), tibre: crowd() };
    this.occ.markTrack(track.spline, 1.7);
    for (const { poly } of OPEN) this.occ.markPolygon(poly);
    this.occ.markPolygon(rect(TIBER.west - 3, -478, TIBER.east + 5.5, 218));
  }

  // -------------------------------------------------------------------------
  // Repères
  // -------------------------------------------------------------------------

  /** Point du plan à l'abscisse s et au latéral `lat`. */
  at(s: number, lat: number): XZ {
    this.track.spline.frameAt(((s % this.L) + this.L) % this.L, this.p, this.t, this.r);
    return [this.p.x + this.r.x * lat, this.p.z + this.r.z * lat];
  }

  /** Repère au sol, +z vers la chaussée (+ `turn` rad). */
  frame(s: number, lat: number, turn = 0): THREE.Matrix4 {
    const [x, z] = this.at(s, lat);
    const g = lat > 0 ? -1 : 1;
    return placeY(x, this.landY(x, z), z, Math.atan2(this.r.x * g, this.r.z * g) + turn);
  }

  inWater(x: number, z: number, m = 0): boolean {
    return x < TIBER.east + m && x > TIBER.west - m && z > TIBER.z0 && z < TIBER.z1;
  }

  /** Hauteur du sol : plat, sauf les talus de la rampe du château et de la Conciliazione. */
  landY(x: number, z: number): number {
    const h = this.track.spline.terrainHeight(x, z);
    return h > 0.25 ? h : LAND_Y;
  }

  /** Terrain déjà bâti ou meublé. */
  busy(x: number, z: number): boolean {
    return this.solid.at(x, z);
  }

  /** Style de quartier, sans cheminées dans l'Antiquité. */
  private style(o: TownStyle): TownStyle {
    return this.antique ? { ...o, chimneys: 0 } : o;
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

  // -------------------------------------------------------------------------
  // Sols
  // -------------------------------------------------------------------------

  private solAt(x: number, z: number): number {
    for (const { poly, sol } of OPEN) if (inPolygon(poly, x, z)) return sol;
    return SOL.rue;
  }

  *buildGround(water: GeometryBatch): Steps<void> {
    this.strips();
    yield;
    this.underlay();
    this.plain();
    yield;
    this.river(water);
  }

  /** Trottoirs et talus de part et d'autre de la piste, à la place des talus de TrackBuilder. */
  private strips(): void {
    const n = Math.round(this.L / 4);
    const { W } = this;
    const sp = this.track.spline;
    const bands = [W + 0.45, W + 4.8, W + 9.5, W + 16, W + 23];
    const c = new THREE.Color();
    const q = [0, 1, 2, 3].map(() => new THREE.Vector3());
    for (const side of [-1, 1])
      for (let i = 0; i < n; i++) {
        const high = sp.baseY(((i + 0.5) * this.L) / n) > 0.2;
        for (let k = 0; k + 1 < bands.length; k++) {
          let ok = true;
          let mx = 0;
          let mz = 0;
          for (const [j, [ds, b]] of ([[0, k], [1, k], [1, k + 1], [0, k + 1]] as const).entries()) {
            const s = ((i + ds) % n) * (this.L / n);
            const [x, z] = this.at(s, side * bands[b]);
            const d = this.dist(x, z);
            if (d < W + 0.35 || x < TIBER.east + 0.2) ok = false;
            const k01 = Math.min(1, (bands[b] - W) / 22);
            q[j].set(x, Math.max(LAND_Y, sp.baseY(s) * (1 - k01) - 0.06), z);
            mx += x / 4;
            mz += z / 4;
          }
          // chacun son côté : la bande s'arrête là où une autre portion de piste est plus proche
          if (!ok || this.dist(mx, mz) < (bands[k] + bands[k + 1]) / 2 - 2) continue;
          const sol = this.solAt(mx, mz);
          c.setHex(k === 0 ? SOL.travertin : high ? SOL.pelouse : k === 1 && sol === SOL.rue ? SOL.sampietrini : sol);
          this.ground.quad(q[0], q[1], q[2], q[3], c, UP);
        }
      }
  }

  /** Sous-couche sombre de la piste : cache les joints (≤ 1 cm) laissés par la soudure de la chaussée. */
  private underlay(): void {
    const sp = this.track.spline;
    const n = Math.round(this.L / 3);
    const c = new THREE.Color(0x4a443e);
    const P = (i: number, side: number): THREE.Vector3 => {
      const s = ((i % n) * this.L) / n;
      const [x, z] = this.at(s, side * (this.W + 0.2));
      return new THREE.Vector3(x, sp.baseY(s) - 0.08, z);
    };
    for (let i = 0; i < n; i++) this.ground.quad(P(i, -1), P(i + 1, -1), P(i + 1, 1), P(i, 1), c, UP);
  }

  /** Nappe de sol au-delà, en grandes dalles redécoupées près de l'eau, de la piste et des places. */
  private plain(): void {
    const c = new THREE.Color();
    const y = LAND_Y - 0.03;
    const near = this.W + 16;
    const edges = OPEN.map(({ poly }) => [...poly, poly[0]]);
    const crosses = (x: number, z: number, r: number): boolean => edges.some((l) => l.some((_, i) => i + 1 < l.length && segDist(l[i], l[i + 1], x, z) < r));
    const tile = (x: number, z: number, s: number): void => {
      const mx = x + s / 2;
      const mz = z + s / 2;
      const R = s * 0.7072;
      const d = this.dist(mx, mz);
      if (d + R < near) return;
      if (x >= TIBER.west && x + s <= TIBER.east) return;
      const shore = x < TIBER.east && x + s > TIBER.west;
      if (s > 4 && (d - R < near || shore || crosses(mx, mz, R))) {
        const q = s / 2;
        for (const dx of [0, q]) for (const dz of [0, q]) tile(x + dx, z + dz, q);
        return;
      }
      if (d < near || (shore && mx < TIBER.east && mx > TIBER.west)) return;
      const x0 = shore && mx > TIBER.east ? Math.max(x, TIBER.east) : x;
      const x1 = shore && mx < TIBER.west ? Math.min(x + s, TIBER.west) : x + s;
      c.setHex(this.solAt(mx, mz));
      this.ground.quad(new THREE.Vector3(x0, y, z), new THREE.Vector3(x1, y, z), new THREE.Vector3(x1, y, z + s), new THREE.Vector3(x0, y, z + s), c, UP);
    };
    const S = 128;
    for (let x = -190 - S * 5; x < -190 + S * 5; x += S) for (let z = -130 - S * 5; z < -130 + S * 5; z += S) tile(x, z, S);
  }

  /** Eau en filets de teintes voisines, rides claires, murs de quai des deux rives. */
  private river(water: GeometryBatch): void {
    const { east, west, z0, z1, y } = TIBER;
    const tones = [0x5d8f86, 0x6a9c8f, 0x548479, 0x78a898].map((h) => new THREE.Color(h));
    const lanes = 8;
    const w = (east - west) / lanes;
    const step = 37;
    for (let k = 0; k < lanes; k++)
      for (let z = z0, i = 0; z < z1; z += step, i++) {
        const x = west + k * w;
        water.quad(new THREE.Vector3(x, y, z), new THREE.Vector3(x + w, y, z), new THREE.Vector3(x + w, y, z + step), new THREE.Vector3(x, y, z + step), tones[(k * 3 + ((i + k * 5) >> 2)) % 4], UP);
      }
    const glint = new THREE.Color(0xc6e0d2);
    for (let k = 0; k < 110; k++) {
      const x = west + 3 + this.rand() * (east - west - 6);
      const z = -300 + this.rand() * 460;
      const l = 5 + this.rand() * 12;
      water.tri(new THREE.Vector3(x - 0.3, y + 0.03, z), new THREE.Vector3(x + 0.3, y + 0.03, z), new THREE.Vector3(x + this.rand() - 0.5, y + 0.03, z + l), glint, UP);
    }
    for (let z = z0; z < z1; z += 30) {
      this.blocks.panel([west, z + 30], [west, z], y - 0.2, LAND_Y + 0.05, 'quai', 0xffffff, 6);
      this.blocks.panel([east, z], [east, z + 30], y - 0.2, LAND_Y + 0.05, 'quai', 0xffffff, 6);
    }
    // muraglione : la rampe du château domine le quai bas
    const sp = this.track.spline;
    for (let z = 4; z < 116; z += 6) {
      const x = -345.2;
      const a = Math.max(LAND_Y, sp.terrainHeight(x, z));
      const b = Math.max(LAND_Y, sp.terrainHeight(x, z + 6));
      if (a < 0.2 && b < 0.2) continue;
      this.blocks.panel([x, z], [x, z + 6], LAND_Y, (a + b) / 2 + 0.4, 'quai', 0xffffff, 6);
    }
  }

  /** Allée ou esplanade posée sur le sol. */
  path(line: ReadonlyArray<XZ>, half: number, sol: number, lift = 0.03): void {
    const c = new THREE.Color(sol);
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      const l = Math.hypot(bx - ax, bz - az);
      const nx = (-(bz - az) / l) * half;
      const nz = ((bx - ax) / l) * half;
      const v = (x: number, z: number): THREE.Vector3 => new THREE.Vector3(x, LAND_Y + lift, z);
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
   * Rangée d'immeubles mitoyens le long de la piste : coins partagés (aucun jour dans les virages), hauteurs et enduits
   * variés, pignons habités aux deux bouts. Suit la montée de la piste (socle prolongé jusqu'au sol).
   */
  row(o: RowSpec): void {
    const near = o.side * (this.W + o.setback);
    const far = o.side * (this.W + o.setback + o.depth);
    const sp = this.track.spline;
    type Joint = { y: number; top: number; wall: number };
    let prev: Joint | null = null;
    let last = '';
    let s = o.s0;
    let index = 0;
    const joint = (q: number, a: Joint | null, b: Joint | null): void => {
      if (!a && !b) return;
      const f = this.at(q, near);
      const g = this.at(q, far);
      const [tx, tz] = [this.t.x, this.t.z];
      const end = !a || !b;
      const hi = !b || (a && a.top > b.top) ? (a as Joint) : (b as Joint);
      const lo = end ? hi.y : Math.min((a as Joint).top, (b as Joint).top);
      const to: XZ = hi === a ? [tx, tz] : [-tx, -tz];
      if (hi.top - lo < 0.05) return;
      this.wall(f, g, lo, hi.top, end ? (index % 2 ? 'pignonPub' : 'pignon') : 'white', end ? 0xffffff : hi.wall, to);
      if (end && hi.y > 0.3) this.wall(f, g, LAND_Y - 0.2, hi.y, 'white', 0xc9b48c, to);
    };
    while (s < o.s1 - 2) {
      const [ax, az] = this.at(s, near);
      const [bx1, bz1] = this.at(s + 1, near);
      const k = Math.hypot(bx1 - ax, bz1 - az);
      const room = (o.s1 - s) * k;
      const bay = o.style.bay;
      const w = room < bay * 1.5 ? room : room < bay * 2.3 ? room / 2 : bay * (0.84 + this.rand() * 0.34);
      const e = s + w / k;
      const poly = [this.at(s, near), this.at(e, near), this.at(e, far), this.at(s, far)];
      const inset = Math.min(1, w * 0.2) / k;
      const test = [this.at(s + inset, near + o.side * 0.8), this.at(e - inset, near + o.side * 0.8), this.at(e - inset, far - o.side), this.at(s + inset, far - o.side)];
      // intérieur d'un virage serré : l'arrière de l'immeuble se refermerait sur lui-même
      const folded = (poly[2][0] - poly[3][0]) * (poly[1][0] - ax) + (poly[2][1] - poly[3][1]) * (poly[1][1] - az) < w * w * 0.35;
      if (folded || !this.occ.isFree(test)) {
        joint(s, prev, null);
        prev = null;
        s += 1.5;
        continue;
      }
      const [bx, bz] = poly[1];
      const l = Math.hypot(bx - ax, bz - az);
      let nx = -(bz - az) / l;
      let nz = (bx - ax) / l;
      const [mx, mz] = this.at((s + e) / 2, 0);
      if (nx * (mx - ax) + nz * (mz - az) < 0) [nx, nz] = [-nx, -nz];
      const base = Math.max(LAND_Y, Math.min(sp.baseY(s % this.L), sp.baseY(e % this.L)) - 0.1);
      const yaw = Math.atan2(nx, nz);
      const f = placeY((ax + bx) / 2, base, (az + bz) / 2, yaw);
      let cell = last;
      while (cell === last) cell = o.style.facades[Math.min(o.style.facades.length - 1, Math.floor(this.rand() * o.style.facades.length))];
      last = cell;
      const h = (o.style.h[0] + this.rand() * (o.style.h[1] - o.style.h[0])) * (cell === 'medieval' ? 0.82 : 1);
      this.blocks.block(poly, base, h, { ...this.style(o.style), bay: 60 }, { skip: (i) => i === 1 || i === 3, under: base - LAND_Y + 0.2, facades: [cell] });
      const cur: Joint = { y: base, top: base + h, wall: WALLS[cell] };
      joint(s, prev, cur);
      if (o.relief !== false) this.dress({ f, w: l, h, cell, index });
      index++;
      const cx = (poly[0][0] + poly[1][0] + poly[2][0] + poly[3][0]) / 4;
      const cz = (poly[0][1] + poly[1][1] + poly[2][1] + poly[3][1]) / 4;
      this.casas.push({ x: cx, y: base, z: cz, rotY: yaw, w: l, h, d: o.depth, facade: WALLS[cell] });
      prev = cur;
      this.reserve(poly);
      s = e;
    }
    joint(s, prev, null);
  }

  /** Relief : cornicione, bandeau, stores, balcons fleuris, jardinières, linge, pergolas sur les toits. */
  private readonly dress = ({ f, w, h, cell, index }: CasaSpot): void => {
    const { kit, rand } = this;
    // les façades sont peintes sur 10 × 14 m, étirées à la taille de l'immeuble
    const X = (u: number): number => (u / 10 - 0.5) * w;
    const Y = (v: number): number => (v / 14) * h;
    ledge(kit, f, -w / 2, w / 2, h - 0.5, h + 0.02, 0, 0.6, 0xf3e7cb, true);
    if (cell === 'medieval') return;
    if (this.antique) return this.dressAntique(f, w, h, cell, index);
    if (cell !== 'palazzo') ledge(kit, f, -w / 2, w / 2, Y(4.1), Y(4.35), 0, 0.16, 0xf3e7cb);
    const tones: Readonly<Record<string, number>> = { ocreTrattoria: 0xa8321f, roseGelato: 0x3f9a8a, pompeiOsteria: 0x2f6b3a, arancioPizza: 0xc8402e, siennaCaffe: 0x6b4a32, cremeForno: 0xc98a2e };
    const tone = tones[cell];
    if (tone !== undefined) awning(kit, f, X(0.4), X(6.3), tone, Y(3.0));
    const blooms = [0xd8343a, 0xe8588a, 0xf08a3a, 0xf6e27a];
    if (cell.endsWith('Balcon') || cell === 'siennaCaffe') {
      flowerBalcony(kit, f, X(5), Y(4.95), w * 0.3, blooms[index % 4]);
      flowerBalcony(kit, f, X(5), Y(8.1), w * 0.24, blooms[(index + 1) % 4]);
    }
    if (cell === 'cremeLinge' || cell === 'arancioPizza') linen(kit, f, X(2.6), X(7.4), Y(7.95), 0.75, rand);
    if (index % 2 === 0) for (const u of [1.8, 8.2]) windowBox(kit, f, X(u), Y(4.85), w * 0.13, blooms[(index + (u > 5 ? 1 : 0)) % 4]);
    if (index % 4 === 2) pergola(kit, f, h + 1.3, w, blooms[index % 3]);
  };

  /** Relief antique : auvent des boutiques, balcon de bois et son drap, jardinières, treille sur un toit de temps en temps. */
  private dressAntique(f: THREE.Matrix4, w: number, h: number, cell: string, index: number): void {
    const { kit } = this;
    const X = (u: number): number => (u / 10 - 0.5) * w;
    const Y = (v: number): number => (v / 14) * h;
    const tones: Readonly<Record<string, number>> = { ocreTrattoria: 0xc43c2c, roseGelato: 0x2f9a8c, pompeiOsteria: 0xf0b62e, arancioPizza: 0x2f6fae, siennaCaffe: 0x8a3f7a, cremeForno: 0xd9703a };
    if (tones[cell] !== undefined) awning(kit, f, X(0.4), X(6.4), tones[cell], Y(4.6));
    if (cell.endsWith('Balcon') || cell === 'terreCuite') {
      ledge(kit, f, X(3), X(7), Y(4.7), Y(4.95), 0, 1, 0x7d4f2c, true);
      ledge(kit, f, X(3), X(7), Y(5.9), Y(6.1), 0.88, 1, 0x7d4f2c);
      for (const u of [3.05, 6.95]) ledge(kit, f, X(u) - 0.07, X(u) + 0.07, Y(4.95), Y(5.9), 0.88, 1, 0x7d4f2c);
      ledge(kit, f, X(4), X(6), Y(4.5), Y(6), 0.98, 1.04, [0xc43c2c, 0x2f6fae, 0xf0b62e][index % 3]);
    }
    if (index % 3 === 0) for (const u of [1.7, 8.3]) windowBox(kit, f, X(u), Y(5.1), w * 0.12, [0xd8343a, 0xf08a3a, 0xf6e27a][index % 4 % 3]);
    if (index % 5 === 2) pergola(kit, f, h + 1.3, w, 0x8a4fa0);
  }

  /** Bloc isolé (place, cour) : façades sur toutes ses faces. */
  casa(x: number, z: number, w: number, d: number, h: number, yaw: number, style: TownStyle = RIONE): void {
    const c = Math.cos(yaw);
    const n = Math.sin(yaw);
    const P = (a: number, b: number): XZ => [x + a * c + b * n, z - a * n + b * c];
    const poly = [P(-w / 2, -d / 2), P(w / 2, -d / 2), P(w / 2, d / 2), P(-w / 2, d / 2)];
    this.blocks.block(poly, LAND_Y, h, this.style(style), { under: 0 });
    this.reserve(poly);
  }

  /** Habille les deux petits côtés d'un monument (repère `m`, façade +z) : largeur `w`, de `z0` à `z1`, hauteur `h`. */
  flanks(m: THREE.Matrix4, w: number, z0: number, z1: number, h: number, cell = 'palazzo'): void {
    const v = new THREE.Vector3();
    const P = (x: number, z: number): XZ => {
      v.set(x, 0, z).applyMatrix4(m);
      return [v.x, v.z];
    };
    const o = w / 2 + 0.06;
    this.blocks.panel(P(o, z1), P(o, z0), LAND_Y, LAND_Y + h, cell);
    this.blocks.panel(P(-o, z0), P(-o, z1), LAND_Y, LAND_Y + h, cell);
  }

  /** Façade avant d'un monument, de `x0` à `x1` dans son repère. */
  frontage(m: THREE.Matrix4, x0: number, x1: number, h: number, cell = 'palazzo'): void {
    const a = new THREE.Vector3(x0, 0, 0.08).applyMatrix4(m);
    const b = new THREE.Vector3(x1, 0, 0.08).applyMatrix4(m);
    this.blocks.panel([a.x, a.z], [b.x, b.z], LAND_Y, LAND_Y + h, cell);
  }

  /** Façades continues de la rive droite, ouvertes face à la basilique. */
  private farBank(axisZ: number): void {
    for (let z = -430; z < 210; z += 11) {
      if (Math.abs(z + 5.5 - axisZ) < 30) continue;
      const poly: XZ[] = [[TIBER.west - 11, z], [TIBER.west - 11, z + 11], [TIBER.west - 24, z + 11], [TIBER.west - 24, z]];
      if (!this.occ.isFree(poly.map(([x, q], i) => [x + (i < 2 ? -1 : 1), q + (i === 0 || i === 3 ? 1 : -1)] as const))) continue;
      this.blocks.block(poly, LAND_Y, LUNGO.h[0] + this.rand() * (LUNGO.h[1] - LUNGO.h[0]), LUNGO, { under: 0 });
      this.occ.markPolygon(poly);
    }
  }

  /** Remplit les quartiers. À appeler une fois monuments et rangées réservés. */
  *fill(basilicaZ: number): Steps<number> {
    if (!this.antique) this.farBank(basilicaZ);
    const d = (test: (x: number, z: number) => boolean, style: TownStyle, cell: readonly [number, number], street = 6): Parameters<typeof fillSteps>[1]['districts'][number] => ({ test, style: this.style(style), cell, street, height: style.h });
    yield;
    return yield* fillSteps(this.blocks, {
      occupancy: this.occ,
      height: () => LAND_Y,
      under: 0,
      rand: this.rand,
      accept: (x, z) => this.dist(x, z) < 88 || (x < TIBER.west && x > TIBER.west - 80 && z > -330 && z < 180),
      districts: [
        d((x) => x < TIBER.west, COLLI, [34, 26]),
        d((x, z) => z > 12 && x < -160, BORGO, [33, 24]),
        d((_x, z) => z > 12, COLLI, [34, 25]),
        d((x, z) => z > -205 && x > -170, COLLI, [33, 24]),
        d(() => true, RIONE, [31, 22], 5),
      ],
    });
  }

  // -------------------------------------------------------------------------
  // Arbres et passants
  // -------------------------------------------------------------------------

  /** Arbre, si le terrain s'y prête (ni sur la piste, ni dans l'eau, ni dans un mur, ni collé à un autre). */
  tree(kind: 'pines' | 'cypresses' | 'planes', x: number, z: number, s: number, margin = 2.4): boolean {
    if (this.dist(x, z) < this.W + margin || this.inWater(x, z, 1) || this.solid.at(x, z)) return false;
    const gap = kind === 'pines' ? 30 : 9;
    for (const l of [this.pines, this.cypresses, this.planes]) if (l.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < gap)) return false;
    this[kind].push({ x, y: this.landY(x, z) - 0.1, z, s });
    return true;
  }

  /** Sème `n` arbres dans un rectangle. */
  grove(kind: 'pines' | 'cypresses', x0: number, z0: number, x1: number, z1: number, n: number, avoid?: (x: number, z: number) => boolean): void {
    for (let k = 0, made = 0; k < n * 30 && made < n; k++) {
      const x = x0 + this.rand() * (x1 - x0);
      const z = z0 + this.rand() * (z1 - z0);
      if (avoid?.(x, z)) continue;
      if (this.tree(kind, x, z, 0.8 + this.rand() * 0.4, kind === 'pines' ? 4 : 2.4)) made++;
    }
  }

  person(zone: CrowdZone, x: number, z: number, yaw: number, mode: CrowdMode, look: CrowdLook = {}): boolean {
    if (this.dist(x, z) < this.W + 0.8 || this.inWater(x, z, 0.7) || this.solid.at(x, z)) return false;
    this.crowds[zone].add(x, this.landY(x, z), z, yaw, mode, look);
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
      const f = u - i;
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      const l = Math.hypot(bx - ax, bz - az) || 1;
      const off = (this.rand() - 0.5) * 2 * spread;
      const x = ax + (bx - ax) * f - ((bz - az) / l) * off;
      const z = az + (bz - az) * f + ((bx - ax) / l) * off;
      const yaw = Math.atan2(bx - ax, bz - az);
      if (this.rand() < 0.7) this.person(zone, x, z, yaw, 'walk', { range: 2.5 + this.rand() * 4 });
      else {
        this.person(zone, x, z, yaw + 1.4, 'idle');
        this.person(zone, x + 0.9, z + 0.3, yaw - 1.6, 'idle');
      }
    }
  }

  /** Visite guidée : le guide lève son fanion devant un groupe serré. */
  tour(zone: CrowdZone, x: number, z: number, yaw: number, n: number, tone: number): void {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    if (!this.person(zone, x, z, yaw + Math.PI, 'idle', { cloth: tone, hair: 0xf3ead3 })) return;
    const y = this.landY(x, z);
    this.kit.box(x + 0.4, y + 1.2, z, 0.05, 1.7, 0.05, 0x6b4a32);
    this.kit.box(x + 0.75, y + 2.45, z, 0.7, 0.45, 0.04, tone);
    for (let i = 0; i < n; i++) {
      const a = (i % 4) - 1.5 + (this.rand() - 0.5) * 0.4;
      const b = 1.7 + Math.floor(i / 4) * 0.95 + this.rand() * 0.3;
      this.person(zone, x - fx * b + fz * a, z - fz * b - fx * a, yaw + (this.rand() - 0.5) * 0.5, 'idle');
    }
  }

  /** Points du trottoir entre s0 et s1, au latéral `lat`. */
  kerb(s0: number, s1: number, lat: number): XZ[] {
    const out: XZ[] = [];
    for (let s = s0; s <= s1; s += 9) out.push(this.at(s, lat));
    return out;
  }

  skyline(): THREE.Mesh | null {
    return createSkyline(-150, -130, this.antique ? ANTIQUE_SKYLINE : ROME_SKYLINE, 753);
  }
}

export { BORGO, CENTRO, COLLI, LUNGO, RIONE };

function segDist(a: XZ, b: XZ, x: number, z: number): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a[0] + dx * u - x, a[1] + dz * u - z);
}
