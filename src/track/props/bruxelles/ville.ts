/**
 * Bruxelles — la ville autour de la piste : relief (ville basse, ville haute, jardins en pente du Mont des Arts), plan
 * d'occupation, sols, rangées mitoyennes à pignons, îlots de fond, tours du quartier européen, arbres, passants. Aucun
 * point de la piste ne doit montrer le vide derrière la première rangée. Outils génériques : src/track/props/common/.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { CityBlocks, fillSteps } from '../common/cityBlocks';
import { Crowd, type CrowdLook, type CrowdMode } from '../common/crowd';
import type { FacadeAtlas } from '../common/facadeAtlas';
import type { GroundKind } from '../common/groundDetail';
import { Occupancy, inPolygon, trackDistance, type XZ } from '../common/occupancy';
import { createSkyline } from '../common/skyline';
import { DirectBatch, PropKit } from '../londres/kit';
import { awning, ledge } from '../londres/street';
import { BXP, placeY } from './kit';
import { BXL } from './layout';
import { Skin, type V3 } from './skin';
import { cafe, facadeFlag } from './street';
import {
  BXL_SKYLINE, CENTRE, EUROPE, FILL, GUILDES, GUILD_FACADE, GUILD_GABLE, HOUSE_FACADE, HOUSE_GABLE, ILOT, NOUVEAU, ROYAL, WALLS, bxlAtlas, type TownStyle,
} from './town';
import type { Steps } from '../../../core/steps';

const UP = new THREE.Vector3(0, 1, 0);
/** Le sol de la ville passe 10 cm sous la chaussée (la physique, elle, ne connaît que la piste). */
export const LAND_DROP = 0.1;

/** Couleurs de sol, associées à un motif par `groundKind`. */
export const SOL = {
  bleue: 0xaaa79f, pave: 0x9a8f80, rue: 0x666a70, pelouse: 0x7dab52, gravier: 0xd2c29c, place: 0xa59a89,
} as const;
const KINDS = new Map<number, GroundKind>([
  [SOL.bleue, 'slab'], [SOL.pave, 'sett'], [SOL.rue, 'asphalt'], [SOL.pelouse, 'grass'], [SOL.gravier, 'grass'], [SOL.place, 'sett'],
]);
export const groundKind = (hex: number): GroundKind => KINDS.get(hex) ?? 'none';

export const rect = (x0: number, z0: number, x1: number, z1: number): XZ[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const S = BXL.square;

/** Parc autour de l'Atomium. */
const HEYSEL: XZ[] = [[286, 66], [404, 66], [404, 318], [206, 318], [206, 166], [240, 166], [262, 158], [280, 140], [286, 112]];

/** Espaces ouverts : polygone et sol. Rien n'y est construit par le remplissage automatique. */
const OPEN: ReadonlyArray<{ poly: ReadonlyArray<XZ>; sol: number }> = [
  { poly: rect(S.x0 - 3, S.z0, S.x1 + 3, S.z1), sol: SOL.place }, // Grand-Place
  { poly: rect(-7, -252, 7, -84), sol: SOL.place }, // passage des Galeries
  { poly: rect(72, -297, 280, -269), sol: SOL.pelouse }, // jardins du Mont des Arts
  { poly: rect(72, -269, 280, -256.5), sol: SOL.pave }, // rue du tram
  { poly: rect(189, -148, 252, 30), sol: SOL.pelouse }, // Cinquantenaire
  { poly: rect(288, -148, 351, 30), sol: SOL.pelouse },
  { poly: HEYSEL, sol: SOL.pelouse },
];

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Emprise d'une maison de rue (tests). `rotY` : +z local vers la chaussée. */
export interface Maison {
  x: number;
  y: number;
  z: number;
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

interface RowOpts {
  style: TownStyle;
  /** Murs de bout : cellule vue en arrivant (début de rangée) et vue en se retournant (fin). */
  ends?: readonly [string | null, string | null];
  /** Reliefs : stores, balcons, drapeaux, terrasses. */
  relief?: boolean;
  /** Tables d'estaminet sur le trottoir. */
  terrace?: boolean;
  h?: readonly [number, number];
}

export interface RowSpec extends RowOpts {
  s0: number;
  s1: number;
  side: 1 | -1;
  /** Retrait de la façade derrière le mur de piste et profondeur (m). */
  setback: number;
  depth: number;
}

/** Une foule par quartier : seules celles du voisinage sont dessinées. */
export type CrowdZone = 'place' | 'ilot' | 'mont' | 'europe' | 'parc' | 'centre';

const GABLED = /^(brique|enduit)/;
/** Redents : [hauteur, demi-largeur] en fractions, par marche. */
const STEPS: ReadonlyArray<readonly [number, number]> = [0, 1, 2, 3, 4].map((k) => [k / 5, 1 - k * 0.19] as const);
/** Profil « en cloche » des maisons de guildes : bas et haut de tranche, demi-largeurs. */
const BELL: ReadonlyArray<readonly [number, number, number, number]> = [
  [0, 0.16, 1, 0.94], [0.16, 0.3, 0.8, 0.6], [0.3, 0.54, 0.58, 0.52], [0.54, 0.62, 0.62, 0.62], [0.62, 0.86, 0.46, 0.4], [0.86, 1, 0.38, 0.1],
];
const BLOOMS = [0xd8343a, 0xf2c53d, 0xe8588a, 0xf4f0ff];
const SHADES = [0xc8302a, 0xf3e3b8, 0x2f5a47, 0x23262b];

/** Façades à bière et drapeaux remplacés par des cellules déjà peintes ; les drapeaux deviennent des bannières à rosace. */
function flowered(atlas: FacadeAtlas): FacadeAtlas {
  const swap: Readonly<Record<string, string>> = { pubBiere: 'pubChoco', briqueBiere: 'briqueRose', enduitOcre: 'enduitChoco' };
  return {
    texture: atlas.texture,
    uv: (cell) => {
      if (!cell.startsWith('drapeau')) return atlas.uv(swap[cell] ?? cell);
      const [u0, v0, u1, v1] = atlas.uv('tapis');
      return [u0, v0 + (v1 - v0) * 0.35, u1, v0 + (v1 - v0) * 0.65];
    },
  };
}

export class BxlVille {
  readonly occ = new Occupancy(-200, -470, 560, 340, 1);
  readonly blocks: CityBlocks;
  readonly skin: Skin;
  readonly ground = new DirectBatch();
  readonly trees: Array<{ x: number; y: number; z: number; s: number }> = [];
  readonly maisons: Maison[] = [];
  /** Abscisses des guirlandes de la variante « Tapis de fleurs ». */
  readonly garlands: number[] = [];
  readonly crowds: Record<CrowdZone, Crowd>;
  readonly dist: (x: number, z: number) => number;
  /** Bâti, bassins et mobilier : ni arbre ni passant. */
  private readonly solid = new Occupancy(-200, -470, 560, 340, 1);
  private readonly W: number;
  private readonly L: number;
  private readonly p = new THREE.Vector3();
  private readonly t = new THREE.Vector3();
  private readonly r = new THREE.Vector3();
  private readonly knots: Float64Array;

  constructor(
    readonly track: BuiltTrack,
    readonly kit: PropKit,
    private readonly rand: () => number,
    /** Variante « Tapis de fleurs » : ni bière, ni drapeau, guirlandes confiées à `fleurs.ts`. */
    private readonly fleurs = false,
  ) {
    const sp = track.spline;
    this.W = track.wallHalfWidth;
    this.L = sp.length;
    this.dist = trackDistance(sp);
    const step = Math.max(1, Math.round(5 / sp.ds));
    const n = Math.floor(sp.n / step);
    this.knots = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) this.knots.set([sp.px[i * step], sp.py[i * step], sp.pz[i * step]], i * 3);
    const atlas = fleurs ? flowered(bxlAtlas()) : bxlAtlas();
    this.blocks = new CityBlocks(atlas, rand);
    this.skin = new Skin(atlas);
    const crowd = (): Crowd => new Crowd(rand);
    this.crowds = { place: crowd(), ilot: crowd(), mont: crowd(), europe: crowd(), parc: crowd(), centre: crowd() };
    this.occ.markTrack(sp, 2);
    for (const { poly } of OPEN) this.occ.markPolygon(poly);
  }

  // -------------------------------------------------------------------------
  // Relief et repères
  // -------------------------------------------------------------------------

  /** Sol de la ville : celui de la piste à son contact, moyenne au-delà ; les jardins du Mont des Arts descendent. */
  landY(x: number, z: number): number {
    if (z > -108 || (Math.abs(x) < 14 && z > -258)) return -LAND_DROP;
    const K = this.knots;
    let sw = 0;
    let sy = 0;
    let best = Infinity;
    let bi = 0;
    for (let i = 0; i < K.length; i += 3) {
      const d2 = (K[i] - x) ** 2 + (K[i + 2] - z) ** 2 + 1;
      if (d2 < best) {
        best = d2;
        bi = i;
      }
      const w = 1 / (d2 * d2);
      sw += w;
      sy += w * K[i + 1];
    }
    // projection sur le tronçon voisin : pas de marches le long de la pente
    let by = K[bi + 1];
    for (const o of [3, -3]) {
      const j = (bi + o + K.length) % K.length;
      const dx = K[j] - K[bi];
      const dz = K[j + 2] - K[bi + 2];
      const u = ((x - K[bi]) * dx + (z - K[bi + 2]) * dz) / (dx * dx + dz * dz || 1);
      if (u > 0) {
        by += (K[j + 1] - by) * Math.min(1, u);
        break;
      }
    }
    const garden = smooth(-299, -270, z) * (1 - smooth(-252, -236, z) * smooth(200, 240, x)) * smooth(52, 74, x) * (1 - smooth(262, 296, x));
    const far = (sy / sw) * (1 - garden);
    const h = by + (far - by) * smooth(this.W + 3, this.W + 27, Math.sqrt(best));
    return h * (1 - smooth(-150, -110, z)) - LAND_DROP;
  }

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

  put(x: number, z: number, yaw = 0): THREE.Matrix4 {
    return placeY(x, this.landY(x, z), z, yaw);
  }

  /** Cap d'un personnage tourné vers la chaussée, du côté `side`. */
  facing(s: number, side: 1 | -1): number {
    this.at(s, 0);
    return Math.atan2(-this.r.x * side, -this.r.z * side);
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
    return z < -240 && x > 285 ? SOL.bleue : SOL.rue;
  }

  *buildGround(): Steps<void> {
    this.strips();
    yield;
    this.underlay();
    this.plain();
    yield;
  }

  /** Trottoirs de part et d'autre de la piste, à la place des talus de TrackBuilder. */
  private strips(): void {
    const n = Math.round(this.L / 4);
    const { W } = this;
    const bands = [W + 0.45, W + 4.8, W + 9.5, W + 16, W + 24];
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
            if (this.dist(x, z) < W + 0.35) ok = false;
            q[j].set(x, this.landY(x, z) + (b === 0 ? 0.05 : 0), z);
            mx += x / 4;
            mz += z / 4;
          }
          // chacun son côté : la bande s'arrête là où une autre portion de piste est plus proche
          if (!ok || this.dist(mx, mz) < (bands[k] + bands[k + 1]) / 2 - 2) continue;
          const sol = this.solAt(mx, mz);
          c.setHex(sol === SOL.place ? sol : k === 0 ? SOL.bleue : sol === SOL.rue && k === 1 ? SOL.pave : sol);
          this.ground.quad(q[0], q[1], q[2], q[3], c, UP);
        }
  }

  /** Sous-couche sombre de la piste : cache les joints (≤ 1 cm) laissés par la soudure de la chaussée. */
  private underlay(): void {
    const sp = this.track.spline;
    const n = Math.round(this.L / 3);
    const c = new THREE.Color(0x4a4a4c);
    const P = (i: number, side: number): THREE.Vector3 => {
      const s = ((i % n) * this.L) / n;
      const [x, z] = this.at(s, side * (this.W + 0.2));
      return new THREE.Vector3(x, sp.baseY(s) - 0.08, z);
    };
    for (let i = 0; i < n; i++) this.ground.quad(P(i, -1), P(i + 1, -1), P(i + 1, 1), P(i, 1), c, UP);
  }

  /** Nappe de sol au-delà, en grandes dalles redécoupées sur les pentes, près de la piste et des places. */
  private plain(): void {
    const c = new THREE.Color();
    const near = this.W + 17;
    const edges = OPEN.map(({ poly }) => [...poly, poly[0]]);
    const crosses = (x: number, z: number, r: number): boolean => edges.some((l) => l.some((_, i) => i + 1 < l.length && segDist(l[i], l[i + 1], x, z) < r));
    const tile = (x: number, z: number, s: number): void => {
      const mx = x + s / 2;
      const mz = z + s / 2;
      const R = s * 0.7072;
      const d = this.dist(mx, mz);
      if (d + R < near) return;
      const slope = s > 8 && z < -108 && d < 130;
      if ((s > 4 && (d - R < near || crosses(mx, mz, R))) || slope) {
        const q = s / 2;
        for (const dx of [0, q]) for (const dz of [0, q]) tile(x + dx, z + dz, q);
        return;
      }
      if (d < near) return;
      c.setHex(this.solAt(mx, mz));
      const V = (px: number, pz: number): THREE.Vector3 => new THREE.Vector3(px, this.landY(px, pz) - 0.03, pz);
      this.ground.quad(V(x, z), V(x + s, z), V(x + s, z + s), V(x, z + s), c, UP);
    };
    const T = 128;
    for (let x = 200 - T * 5; x < 200 + T * 5; x += T) for (let z = -80 - T * 5; z < -80 + T * 5; z += T) tile(x, z, T);
  }

  /** Allée posée sur le sol, tronçonnée pour suivre la pente. */
  path(line: ReadonlyArray<XZ>, half: number, sol: number = SOL.gravier): void {
    const c = new THREE.Color(sol);
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      const l = Math.hypot(bx - ax, bz - az);
      const nx = (-(bz - az) / l) * half;
      const nz = ((bx - ax) / l) * half;
      const v = (f: number, g: number): THREE.Vector3 => {
        const x = ax + (bx - ax) * f + nx * g;
        const z = az + (bz - az) * f + nz * g;
        return new THREE.Vector3(x, this.landY(x, z) + 0.04, z);
      };
      const n = Math.min(az, bz) < -108 ? Math.ceil(l / 5) : 1;
      for (let k = 0; k < n; k++) this.ground.quad(v(k / n, -1), v((k + 1) / n, -1), v((k + 1) / n, 1), v(k / n, 1), c, UP);
    }
  }

  /** Esplanade ronde. */
  disc(x: number, z: number, r: number, sol: number, dy = 0.04, n = 20): void {
    const c = new THREE.Color(sol);
    const y = this.landY(x, z) + dy;
    const P = (i: number): THREE.Vector3 => new THREE.Vector3(x + Math.cos((i / n) * Math.PI * 2) * r, y, z + Math.sin((i / n) * Math.PI * 2) * r);
    for (let i = 0; i < n; i++) this.ground.tri(new THREE.Vector3(x, y, z), P(i), P(i + 1), c, UP);
  }

  // -------------------------------------------------------------------------
  // Maisons
  // -------------------------------------------------------------------------

  /** Rangée le long de la piste. */
  row(o: RowSpec): void {
    const near = o.side * (this.W + o.setback);
    const far = o.side * (this.W + o.setback + o.depth);
    this.run({ s0: o.s0, s1: o.s1, near: (s) => this.at(s, near), far: (s) => this.at(s, far) }, o);
  }

  /** Rangée droite de a à b, façades tournées à gauche de a → b (vu de dessus, nord en haut : repère x est, z sud) si `flip` est faux. */
  street(a: XZ, b: XZ, depth: number, away: XZ, o: RowOpts & { force?: boolean }): void {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const P = (s: number, d: number): XZ => [a[0] + ((b[0] - a[0]) * s) / l + away[0] * d, a[1] + ((b[1] - a[1]) * s) / l + away[1] * d];
    this.run({ s0: 0, s1: l, near: (s) => P(s, 0), far: (s) => P(s, depth) }, o, o.force);
  }

  /**
   * Maisons mitoyennes : coins partagés (aucun jour dans les virages), hauteurs et façades variées, pignons découpés,
   * bouts de rangée habillés. Chaque maison suit la pente ; son mur arrière descend jusqu'au sol.
   */
  private run(line: Line, o: RowOpts, force = false): void {
    type Joint = { y: number; top: number; cell: string; tint: number };
    const [startCell, endCell] = o.ends ?? ['pignonBrique', 'pignonEnduit'];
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
      // le mur regarde du côté le plus bas
      const other = hi === a ? line.near(q + 1) : line.near(q - 1);
      const to: XZ = [other[0] - f[0], other[1] - f[1]];
      const flip = -(g[1] - f[1]) * to[0] + (g[0] - f[0]) * to[1] <= 0;
      const [u, v] = flip ? [g, f] : [f, g];
      const wall = (y0: number, y1: number, cell: string, color: number, bay = 1): void => {
        for (let k = 0; k < bay; k++) {
          const P = (e: number, y: number): V3 => [u[0] + (v[0] - u[0]) * e, y, u[1] + (v[1] - u[1]) * e];
          this.skin.quad(P(k / bay, y0), P((k + 1) / bay, y0), P((k + 1) / bay, y1), P(k / bay, y1), cell, color);
        }
      };
      const lo = end ? hi.y : Math.min((a as Joint).top, (b as Joint).top);
      if (hi.top - lo < 0.05) return;
      const glass = EUROPE.facades.includes(hi.cell);
      if (glass) {
        const n = Math.max(1, Math.round((hi.top - lo) / 16));
        for (let k = 0; k < n; k++) wall(lo + ((hi.top - lo) * k) / n, lo + ((hi.top - lo) * (k + 1)) / n, hi.cell, 0xffffff);
      } else {
        const c = end ? (a ? endCell : startCell) : 'white';
        if (c === 'white' || c === null) wall(lo, hi.top, 'white', WALLS[hi.cell]);
        else wall(lo, hi.top, c, 0xffffff, c.startsWith('guilde') ? 2 : 1);
      }
      if (end) wall(Math.min(this.landY(...f), this.landY(...g), hi.y) - 0.2, hi.y, 'white', 0x9a9a96);
    };
    const { style } = o;
    while (s < line.s1 - 2) {
      const [ax, az] = line.near(s);
      const [cx, cz] = line.near(s + 1);
      const k = Math.hypot(cx - ax, cz - az);
      const room = (line.s1 - s) * k;
      const { bay } = style;
      const w = room < bay * 1.5 ? room : room < bay * 2.3 ? room / 2 : bay * (0.92 + this.rand() * 0.18);
      const e = s + w / k;
      const poly = [line.near(s), line.near(e), line.far(e), line.far(s)];
      const inset = Math.min(1, w * 0.2) / k;
      const mix = (a: XZ, b: XZ, f: number): XZ => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      const [i0, i1] = [s + inset, e - inset];
      const test = [mix(line.near(i0), line.far(i0), 0.08), mix(line.near(i1), line.far(i1), 0.08), mix(line.near(i1), line.far(i1), 0.92), mix(line.near(i0), line.far(i0), 0.92)];
      // intérieur d'un virage serré : l'arrière se refermerait sur lui-même
      const folded = (poly[2][0] - poly[3][0]) * (poly[1][0] - ax) + (poly[2][1] - poly[3][1]) * (poly[1][1] - az) < w * w * 0.3;
      if (folded || (!force && !this.occ.isFree(test))) {
        joint(s, prev, null);
        prev = null;
        s += 1.5;
        continue;
      }
      let cell = last;
      for (let g = 0; g < 6 && cell === last; g++) cell = style.facades[Math.min(style.facades.length - 1, Math.floor(this.rand() * style.facades.length))];
      last = cell;
      const range = o.h ?? style.h;
      const h = range[0] + this.rand() * (range[1] - range[0]);
      const y = Math.min(this.landY(...poly[0]), this.landY(...poly[1]));
      const tint = style.tints[Math.floor(this.rand() * style.tints.length)];
      const f = this.house(poly, y, h, cell, tint, style, index);
      const cur: Joint = { y, top: y + h, cell, tint };
      joint(s, prev, cur);
      if (o.relief !== false) this.dress(f, w, h, cell, index, o.terrace === true);
      index++;
      prev = cur;
      this.reserve(poly);
      s = e;
    }
    joint(s, prev, null);
  }

  /** Une maison sur le quadrilatère [rue s, rue e, arrière e, arrière s] ; renvoie son repère de façade. */
  private house(poly: ReadonlyArray<XZ>, y: number, h: number, cell: string, tint: number, style: TownStyle, index: number): THREE.Matrix4 {
    const { skin } = this;
    const mid = (a: XZ, b: XZ): XZ => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const F = mid(poly[0], poly[1]);
    const B = mid(poly[2], poly[3]);
    const l = Math.hypot(poly[1][0] - poly[0][0], poly[1][1] - poly[0][1]);
    let nx = -(poly[1][1] - poly[0][1]) / l;
    let nz = (poly[1][0] - poly[0][0]) / l;
    if (nx * (F[0] - B[0]) + nz * (F[1] - B[1]) < 0) [nx, nz] = [-nx, -nz];
    // gauche et droite vues de la rue (droite = haut × normale)
    const first = (poly[1][0] - poly[0][0]) * nz - (poly[1][1] - poly[0][1]) * nx > 0;
    const [L, R, BL, BR] = first ? [poly[0], poly[1], poly[3], poly[2]] : [poly[1], poly[0], poly[2], poly[3]];
    const f = placeY(F[0], y, F[1], Math.atan2(nx, nz));
    const at = (q: XZ, yy: number): V3 => [q[0], yy, q[1]];
    const lerp = (a: XZ, b: XZ, u: number): XZ => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    const top = y + h;
    const roof = style.roofColors[Math.floor(this.rand() * style.roofColors.length)];
    const back: V3 = [-nx, 0, -nz];
    const rear = Math.min(this.landY(...BL), this.landY(...BR), y) - 0.2;
    const guild = cell.startsWith('guilde');
    const gabled = guild || GABLED.test(cell);
    if (style === EUROPE) {
      // hall, étages répétés, attique technique
      const hall = 4.8;
      skin.quad(at(L, y), at(R, y), at(R, y + hall), at(L, y + hall), 'hall');
      const n = Math.max(1, Math.round((h - hall) / 16));
      for (let k = 0; k < n; k++) {
        const [a, b] = [y + hall + ((h - hall) * k) / n, y + hall + ((h - hall) * (k + 1)) / n];
        skin.quad(at(L, a), at(R, a), at(R, b), at(L, b), cell, tint);
        skin.quad(at(BR, a), at(BL, a), at(BL, b), at(BR, b), cell, tint);
      }
      skin.quad(at(BR, rear), at(BL, rear), at(BL, y + hall), at(BR, y + hall), 'hall');
      skin.flat([at(L, top), at(R, top), at(BR, top), at(BL, top)], 0x98a4aa, [0, 1, 0]);
      ledge(this.kit, f, -l * 0.3, l * 0.3, h, h + 2.6, -9, -3, 0xb4bec4);
    } else {
      const split = guild ? GUILD_FACADE / (GUILD_FACADE + GUILD_GABLE) : gabled ? HOUSE_FACADE / (HOUSE_FACADE + HOUSE_GABLE) : 1;
      skin.quad(at(L, y), at(R, y), at(R, top), at(L, top), cell, tint, [0, 0, 1, split]);
      skin.quad(at(BR, rear), at(BL, rear), at(BL, top), at(BR, top), index % 2 ? 'pignonBrique' : 'pignonEnduit', 0xffffff, [0, 0, 0.62, 1]);
      if (gabled) {
        // pignon sur rue, faîtage perpendiculaire
        const gh = guild ? 5.4 : Math.min(4.6, l * 0.66);
        const slice = (v0: number, v1: number, w0: number, w1: number): void =>
          skin.quad(at(lerp(L, R, 0.5 - w0 / 2), top + v0 * gh), at(lerp(L, R, 0.5 + w0 / 2), top + v0 * gh), at(lerp(L, R, 0.5 + w1 / 2), top + v1 * gh), at(lerp(L, R, 0.5 - w1 / 2), top + v1 * gh),
            cell, tint, [0, split + (1 - split) * v0, 1, split + (1 - split) * v1], [0.5 - w0 / 2, 0.5 + w0 / 2, 0.5 + w1 / 2, 0.5 - w1 / 2]);
        if (guild) for (const [a, b, w0, w1] of BELL) slice(a, b, w0, w1);
        else for (const [v, w] of STEPS) slice(v, v + 0.2, w, w);
        const ridge = top + gh * (guild ? 0.62 : 0.84);
        const a = at(F, ridge);
        const b = at(B, ridge);
        skin.quad(at(BL, top), at(L, top), a, b, 'ardoise', roof);
        skin.quad(at(R, top), at(BR, top), b, a, 'ardoise', roof);
        skin.flat([at(BL, top), at(BR, top), b], WALLS[cell], back);
        // revers du pignon, au-dessus du toit
        if (guild) skin.flat([at(lerp(L, R, 0.24), top), at(lerp(L, R, 0.76), top), at(lerp(L, R, 0.62), top + gh), at(lerp(L, R, 0.38), top + gh)], WALLS[cell], back);
      } else {
        // toit à la Mansart, lucarnes sur rue
        const rh = style.roofHeight;
        const i = (q: XZ, r: XZ): XZ => lerp(q, r, 0.17);
        const [l1, r1, bl1, br1] = [i(L, BL), i(R, BR), i(BL, L), i(BR, R)];
        skin.quad(at(L, top), at(R, top), at(r1, top + rh), at(l1, top + rh), style.roofCell, roof);
        skin.quad(at(BR, top), at(BL, top), at(bl1, top + rh), at(br1, top + rh), 'ardoise', roof);
        skin.flat([at(l1, top + rh), at(r1, top + rh), at(br1, top + rh), at(bl1, top + rh)], 0x7a838c, [0, 1, 0]);
        const sx: V3 = [R[0] - L[0], 0, R[1] - L[1]];
        skin.flat([at(L, top), at(l1, top + rh), at(bl1, top + rh), at(BL, top)], WALLS[cell], [-sx[0], 0, -sx[2]]);
        skin.flat([at(R, top), at(r1, top + rh), at(br1, top + rh), at(BR, top)], WALLS[cell], sx);
      }
      if (style.chimneys > 0 && index % 2 === 0) {
        const m = f.clone().multiply(new THREE.Matrix4().makeTranslation(l * 0.34, h, -4.2));
        ledge(this.kit, m, -0.35, 0.35, 0, gabled ? 3.6 : style.roofHeight + 1.6, -0.8, 0.8, style.chimneyColor ?? 0xa85c42);
        if (index % 4 === 0) ledge(this.kit, m, -0.16, 0.16, gabled ? 3.6 : style.roofHeight + 1.6, (gabled ? 3.6 : style.roofHeight + 1.6) + 0.5, -0.5, 0.5, 0xd08a58);
      }
    }
    this.maisons.push({ x: (F[0] + B[0]) / 2, y, z: (F[1] + B[1]) / 2, rotY: Math.atan2(nx, nz), w: l, h, d: Math.hypot(F[0] - B[0], F[1] - B[1]), cell });
    return f;
  }

  /** Relief : corniches, stores, bow-windows, balcons, dorures, drapeaux, terrasses. */
  private dress(f: THREE.Matrix4, w: number, h: number, cell: string, index: number, terrace: boolean): void {
    const { kit, skin, rand } = this;
    if (cell.startsWith('guilde')) {
      const Y = (v: number): number => (v / GUILD_FACADE) * h;
      ledge(kit, f, -w / 2, w / 2, h - 0.4, h + 0.06, 0, 0.6, BXP.gold, true);
      ledge(kit, f, -w / 2, w / 2, Y(4), Y(4.2), 0, 0.35, 0xf1e8d4, true);
      ledge(kit, f, -w / 2, w / 2, Y(7.5), Y(7.66), 0, 0.2, BXP.gold);
      for (const x of [-w / 2 + 0.35, w / 2 - 0.35]) {
        kit.prim('cone4', x, h + 0.95, -0.2, 0.36, 1.9, 0.36, BXP.gold, 0, f);
        ledge(kit, f, x - 0.22, x + 0.22, 0, h - 0.4, 0, 0.22, index % 2 ? 0xe6d8b4 : 0xcfb98a);
      }
      // figure dorée au sommet
      kit.prim('cone4', 0, h + 6.2, -0.3, 0.5, 1.7, 0.5, BXP.gold, 0, f);
      kit.box(0, h + 6.9, -0.3, 0.42, 0.5, 0.42, BXP.gold, 0.78, f);
      if (index % 3 === 1) facadeFlag(kit, skin, f, 0, Y(7.9), index % 2 ? 'drapeauBE' : 'drapeauUE');
      return;
    }
    if (GABLED.test(cell)) {
      const X = (u: number): number => (u / 6.4 - 0.5) * w;
      const Y = (v: number): number => (v / HOUSE_FACADE) * h;
      ledge(kit, f, -w / 2, w / 2, h - 0.32, h + 0.04, 0, 0.28, 0xf1e8d4, true);
      const tones: Readonly<Record<string, number>> = { briqueFrites: 0xc8302a, briqueBiere: 0x2f5a47, briqueRose: 0x3a4a6b, enduitOcre: 0x8a4a2a, enduitChoco: 0x5a2f1e };
      const tone = tones[cell];
      if (tone !== undefined) awning(kit, f, X(0.3), X(4.9), tone, Y(2.75));
      if (cell === 'briqueBiere' || cell === 'enduitOcre') {
        // enseigne en drapeau : chope mousseuse, ou pot de fleurs
        kit.box(X(6), Y(4.4), 0.6, 0.07, 0.07, 1.2, 0x22302a, 0, f);
        kit.box(X(6), Y(3.35), 0.75, 0.12, 0.8, 0.6, this.fleurs ? 0xc8643c : 0xe0a030, 0, f);
        kit.box(X(6), Y(3.35) + 0.8, 0.75, 0.16, 0.22, 0.68, this.fleurs ? 0xff6fae : 0xfff8e6, 0, f);
      }
      if (terrace && (tone !== undefined || index % 3 === 0)) {
        const shade = SHADES[index % 4];
        for (const [i, u] of [-w * 0.25, w * 0.25].entries()) cafe(kit, f, u, 2.3, i === 0 ? shade : null, this.fleurs ? 0xff8ab8 : undefined);
        const P = new THREE.Vector3();
        for (const u of [-w * 0.25 - 0.85, w * 0.25 + 0.85]) {
          P.set(u, 0, 2.3 + (rand() - 0.5) * 0.3).applyMatrix4(f);
          this.solid.markDisk(P.x, P.z, 0.9);
        }
      }
      if (index % 5 === 2) facadeFlag(kit, skin, f, 0, Y(7.2), 'drapeauBE');
      return;
    }
    if (cell.startsWith('nouveau')) {
      // bow-window en saillie : la façade peinte avance de 70 cm
      const X = (u: number): number => (u / 6.8 - 0.5) * w;
      const Y = (v: number): number => (v / 14) * h;
      const [x0, x1, y0, y1] = [X(1.5), X(5.9), Y(4.2), Y(8.1)];
      const trim = { nouveau1: 0x5f8f7a, nouveau2: 0x3f6f8f, nouveau3: 0x4f7a4a, nouveau4: 0xf1e8d4 }[cell] ?? 0xf1e8d4;
      skin.panel(f, x0, x1, y0, y1, 0.7, cell, [1.5 / 6.8, 4.2 / 14, 5.9 / 6.8, 8.1 / 14]);
      ledge(kit, f, x0, x1, y0 - 0.25, y0, 0, 0.78, 0xf1e8d4, true);
      ledge(kit, f, x0, x1, y1, y1 + 0.25, 0, 0.85, 0xf1e8d4, true);
      for (const x of [x0, x1 - 0.12]) ledge(kit, f, x, x + 0.12, y0, y1, 0, 0.68, trim);
      ledge(kit, f, -w / 2, w / 2, h - 0.35, h + 0.05, 0, 0.55, trim, true);
      return;
    }
    if (cell.startsWith('maitre')) {
      const X = (u: number): number => (u / 7 - 0.5) * w;
      const Y = (v: number): number => (v / 14) * h;
      ledge(kit, f, X(2.2), X(6.8), Y(4.42), Y(4.65), 0, 0.9, 0xf4ead4, true);
      ledge(kit, f, X(2.2), X(6.8), Y(5.5), Y(5.58), 0.82, 0.9, 0x22302a);
      for (const x of [X(2.25), X(4.5), X(6.75)]) ledge(kit, f, x - 0.04, x + 0.04, Y(4.65), Y(5.5), 0.82, 0.9, 0x22302a);
      if (index % 2) ledge(kit, f, X(2.6), X(6.4), Y(4.65), Y(4.65) + 0.45, 0.55, 0.95, BLOOMS[index % 4]);
      ledge(kit, f, -w / 2, w / 2, h - 0.6, h + 0.05, 0, 0.6, 0xf6edda, true);
      if (index % 4 === 1) facadeFlag(kit, skin, f, 0, Y(8.4), 'drapeauBE');
      return;
    }
    if (cell === 'royal') {
      ledge(kit, f, -w / 2, w / 2, h * 0.885, h * 0.93, 0, 0.7, 0xfbf4e2, true);
      ledge(kit, f, -w / 2, w / 2, h * 0.312, h * 0.34, 0, 0.35, 0xfbf4e2, true);
      if (index % 2) for (const [x, c] of [[-w * 0.125, 'drapeauUE'], [w * 0.125, 'drapeauBE']] as const) facadeFlag(kit, skin, f, x, h * 0.42, c);
      return;
    }
    // bureaux : auvent d'entrée, drapeaux
    ledge(kit, f, -w * 0.16, w * 0.16, 3.6, 3.85, 0, 2, 0xeef3f5, true);
    ledge(kit, f, -w / 2, w / 2, h - 0.2, h + 0.5, -0.2, 0.3, 0xdfe6ea, true);
  }

  /** Tour de bureaux isolée : quatre faces vitrées, étages répétés, couronnement en retrait. */
  tower(x: number, z: number, w: number, d: number, h: number, yaw: number, cell: string): void {
    const c = Math.cos(yaw);
    const n = Math.sin(yaw);
    const P = (a: number, b: number): XZ => [x + a * c + b * n, z - a * n + b * c];
    const q = [P(-w / 2, d / 2), P(w / 2, d / 2), P(w / 2, -d / 2), P(-w / 2, -d / 2)];
    const y = this.landY(x, z) - 0.4;
    const tiers = Math.max(1, Math.round((h - 5) / 16));
    for (let i = 0; i < 4; i++) {
      const a = q[i];
      const b = q[(i + 1) % 4];
      this.blocks.panel(a, b, y, y + 5, 'hall', 0xffffff, 12);
      for (let k = 0; k < tiers; k++) this.blocks.panel(a, b, y + 5 + ((h - 5) * k) / tiers, y + 5 + ((h - 5) * (k + 1)) / tiers, cell, 0xffffff, 12);
    }
    this.blocks.floor(q[0], q[1], q[2], y + h, 0x97a3aa);
    this.blocks.floor(q[0], q[2], q[3], y + h, 0x97a3aa);
    ledge(this.kit, placeY(x, y + h, z, yaw), -w * 0.3, w * 0.3, 0, 3.2, -d * 0.3, d * 0.3, 0xb4bec4);
    this.reserve(q);
  }

  /** Habille les petits côtés (et l'arrière si `rear`) d'un monument : repère `m` (façade +z), largeur `w`, de `z0` à `z1`. */
  flanks(m: THREE.Matrix4, w: number, z0: number, z1: number, h: number, cell: string, bay = Infinity, rear = false): void {
    const v = new THREE.Vector3();
    const y = v.set(0, 0, 0).applyMatrix4(m).y;
    const P = (x: number, z: number): XZ => {
      v.set(x, 0, z).applyMatrix4(m);
      return [v.x, v.z];
    };
    const o = w / 2 + 0.06;
    this.blocks.panel(P(o, z1), P(o, z0), y, y + h, cell, 0xffffff, bay);
    this.blocks.panel(P(-o, z0), P(-o, z1), y, y + h, cell, 0xffffff, bay);
    if (rear) this.blocks.panel(P(w / 2, z0 - 0.06), P(-w / 2, z0 - 0.06), y, y + h, cell, 0xffffff, bay);
  }

  /** Remplit les quartiers. À appeler une fois monuments et rangées réservés. */
  *fill(): Steps<number> {
    const d = (test: (x: number, z: number) => boolean, style: TownStyle, cell: readonly [number, number], street = 6): Parameters<typeof fillSteps>[1]['districts'][number] => ({ test, style, cell, street, height: style.h });
    const office: TownStyle = { ...EUROPE, h: [15, 21] };
    return yield* fillSteps(this.blocks, {
      occupancy: this.occ,
      height: (x, z) => this.landY(x, z),
      rand: this.rand,
      accept: (x, z) => this.dist(x, z) < 90 || (z > -160 && z < 44 && x > 130 && x < 412) || (z < -200 && x > 60 && x < 250),
      districts: [
        d((x, z) => x > 335 && z < -170, office, [30, 26], 9),
        d((x, z) => z < -334 && x > 45, FILL.royal, [34, 24]),
        d((x, z) => x > 285 && z < -150, FILL.royal, [30, 22]),
        d((x, z) => (z < -262 && x < 45) || (x > 125 && z > -200), FILL.faubourg, [30, 22]),
        d(() => true, FILL.centre, [29, 21]),
      ],
    });
  }

  // -------------------------------------------------------------------------
  // Arbres et passants
  // -------------------------------------------------------------------------

  /** Arbre, si le terrain s'y prête (ni sur la piste, ni dans un mur, ni collé à un autre). */
  tree(x: number, z: number, s: number, margin = 3): boolean {
    if (this.dist(x, z) < this.W + margin || this.solid.at(x, z)) return false;
    if (this.trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 22)) return false;
    this.trees.push({ x, y: this.landY(x, z) - 0.1, z, s });
    return true;
  }

  /** Sème `n` arbres dans un rectangle. */
  grove(x0: number, z0: number, x1: number, z1: number, n: number, avoid?: (x: number, z: number) => boolean): void {
    for (let k = 0, made = 0; k < n * 30 && made < n; k++) {
      const x = x0 + this.rand() * (x1 - x0);
      const z = z0 + this.rand() * (z1 - z0);
      if (avoid?.(x, z)) continue;
      if (this.tree(x, z, 0.85 + this.rand() * 0.45, 4)) made++;
    }
  }

  person(zone: CrowdZone, x: number, z: number, yaw: number, mode: CrowdMode, look: CrowdLook = {}): boolean {
    if (this.dist(x, z) < this.W + 0.8 || this.solid.at(x, z)) return false;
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

  /** Passants le long d'une ligne : marche (terrain plat) ou petits groupes en conversation. */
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
      const flat = Math.abs(this.landY(x + ((bx - ax) / l) * 3, z + ((bz - az) / l) * 3) - this.landY(x, z)) < 0.05;
      if (flat && this.rand() < 0.7) this.person(zone, x, z, yaw, 'walk', { range: 2.5 + this.rand() * 3.5 });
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

  /** Terrain libre pour un objet : ni piste, ni mur, ni mobilier. */
  clear(x: number, z: number, margin = 1.2): boolean {
    return this.dist(x, z) > this.W + margin && !this.solid.at(x, z);
  }

  /** Guirlande de fanions noir, jaune, rouge en travers de la chaussée, à plus de 8,5 m. */
  bunting(s: number, reach = this.W + 4): void {
    if (this.fleurs) return void this.garlands.push(s);
    const cols = [0x26262a, 0xf4c430, 0xd2232a].map((c) => new THREE.Color(c));
    const [ax, az] = this.at(s, -reach);
    const [bx, bz] = this.at(s, reach);
    const l = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / l;
    const uz = (bz - az) / l;
    for (let k = 0; k < 26; k++) {
      const u = ((k + 0.5) / 26) * l;
      const y = 10.4 - 1.4 * Math.sin((u / l) * Math.PI);
      const P = (d: number, dy: number): THREE.Vector3 => new THREE.Vector3(ax + ux * (u + d), y + dy, az + uz * (u + d));
      for (const g of [1, -1]) this.kit.batch.tri(P(-0.5, 0), P(0.5, 0), P(0, -0.9), cols[k % 3], new THREE.Vector3(-uz * g, 0, ux * g));
    }
  }

  /** Points du trottoir entre s0 et s1, au latéral `lat`. */
  kerb(s0: number, s1: number, lat: number): XZ[] {
    const out: XZ[] = [];
    for (let s = s0; s <= s1; s += 9) out.push(this.at(s, lat));
    return out;
  }

  skyline(): THREE.Mesh | null {
    return createSkyline(190, -80, BXL_SKYLINE, 1958);
  }
}

export { CENTRE, EUROPE, GUILDES, ILOT, NOUVEAU, ROYAL };

function segDist(a: XZ, b: XZ, x: number, z: number): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a[0] + dx * u - x, a[1] + dz * u - z);
}
