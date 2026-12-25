/**
 * Lille — la ville autour de la piste : plan d'occupation, sols (trottoirs, rues, pelouses, allées), canal et quais,
 * parc de la Citadelle, foire, braderie, remplissage des quartiers, passants. Aucun point de la piste ne doit montrer
 * le vide derrière la première rangée. Outils génériques : src/track/props/common/.
 */
import * as THREE from 'three';
import { GeometryBatch, type BuiltTrack } from '../../TrackBuilder';
import { boatRoute, type BoatPose } from '../common/boatRoute';
import { CityBlocks, fillSteps } from '../common/cityBlocks';
import { Crowd, addPigeons, type CrowdLook, type CrowdMode } from '../common/crowd';
import type { GroundKind } from '../common/groundDetail';
import { Occupancy, inPolygon, trackDistance, type XZ } from '../common/occupancy';
import { createSkyline } from '../common/skyline';
import {
  CANAL, CANAL_HALF, CITADEL, LAND_Y, SOL, WATER_Y, addBarge, addChurch, addCitadelle, addDuck, addTent, addWheelStand,
  gateAxis, inWater, polylineDistance, ribbonEdges, smoothLine, wheelGeometry,
} from './citadelle';
import { estaminet, friterie } from './details';
import { LILLE, PropKit } from './kit';
import { FILATURE_STYLE, LILLE_SKYLINE, VAUBAN_STYLE, VIEUX_STYLE, lilleAtlas } from './town';
import type { Steps } from '../../../core/steps';

const UP = new THREE.Vector3(0, 1, 0);

/** Parc de la Citadelle et berges du canal (monde). */
const PARK: ReadonlyArray<XZ> = [
  [-176, -262], [-176, -160], [-170, -110], [-170, -30], [-196, 2], [-238, 8], [-258, 40], [-270, 92], [-330, 118], [-428, 112], [-428, 40],
  [-451, -88], [-451, -150], [-436, -206], [-396, -247], [-330, -260], [-225, -262],
];
const PARK_LOOP: ReadonlyArray<XZ> = [...PARK, PARK[0]];
export const inPark = (x: number, z: number): boolean => inPolygon(PARK, x, z);

/** Allées sablées : axe et demi-largeur. */
const PATHS: ReadonlyArray<{ line: ReadonlyArray<XZ>; half: number }> = [
  { line: [gateAxis(46), gateAxis(74)], half: 5 },
  { line: [gateAxis(72), [-228, -38], [-206, -18]], half: 2.6 },
  { line: [[-206, -18], [-196, -60], [-192, -120], [-189, -190]], half: 2.6 },
  { line: [gateAxis(66), [-224, -72], [-196, -78]], half: 2.2 },
  { line: [[-411, -14], [-352, -2], [-302, 12], [-262, 28], [-246, 40]], half: 2.4 },
  { line: [[-302, 12], [-312, 58], [-332, 112]], half: 2.4 },
];
/** Chemin de halage : décalage par rapport à l'axe du canal, côté piste. */
const TOWPATH = CANAL_HALF + 5;
/** Foire du Champ de Mars : grande roue. */
export const WHEEL = { x: -211, z: -122, r: 13, axle: 15, yaw: 0.55 } as const;

const GROUND_KINDS = new Map<number, GroundKind>([
  [SOL.trottoir, 'slab'], [SOL.berge, 'slab'], [SOL.rue, 'asphalt'], [SOL.pelouse, 'grass'], [SOL.sousBois, 'grass'], [SOL.sable, 'grass'], [LILLE.pave, 'sett'], [LILLE.paveDark, 'sett'],
]);
export const groundKind = (hex: number): GroundKind => GROUND_KINDS.get(hex) ?? 'none';

export interface VilleSpots {
  /** Arbres du parc (houppier rond) et d'alignement (taillés) : position, échelle. */
  round: Array<[THREE.Vector3, number]>;
  clipped: Array<[THREE.Vector3, number]>;
}

export class LilleVille {
  /** Emprises réservées (piste, eau, places, monuments, maisons, îlots). */
  readonly occ = new Occupancy(-600, -400, 330, 380);
  readonly blocks: CityBlocks;
  readonly ground = new GeometryBatch();
  /** Une foule par quartier : seules celles du champ de vision sont dessinées. */
  readonly crowds: Record<'place' | 'vieux' | 'vauban' | 'parc', Crowd>;
  readonly spots: VilleSpots = { round: [], clipped: [] };
  private readonly W: number;
  private readonly p = new THREE.Vector3();
  private readonly t = new THREE.Vector3();
  private readonly r = new THREE.Vector3();
  /** Emprises pleines (maisons, baraques) : interdites aux passants. */
  private readonly solid = new Occupancy(-600, -400, 330, 380, 1);
  /** Distance (m) à l'axe de la piste. */
  private readonly lat: (x: number, z: number) => number;

  constructor(
    private readonly track: BuiltTrack,
    private readonly kit: PropKit,
    private readonly moatPath: ReadonlyArray<THREE.Vector3>,
    private readonly rand: () => number,
    /** Braderie : les chineurs remplacent la plupart des spectateurs accoudés, fanions plus hauts et plus longs. */
    private readonly fete = false,
  ) {
    this.W = track.wallHalfWidth;
    this.lat = trackDistance(track.spline);
    this.blocks = new CityBlocks(lilleAtlas(), rand);
    this.crowds = { place: new Crowd(rand), vieux: new Crowd(rand), vauban: new Crowd(rand), parc: new Crowd(rand) };
    this.occ.markTrack(track.spline, 3);
    for (let i = 0; i + 1 < CANAL.length; i++) {
      const [ax, az] = CANAL[i];
      const [bx, bz] = CANAL[i + 1];
      const l = Math.hypot(bx - ax, bz - az);
      for (let d = 0; d <= l; d += 6) this.occ.markDisk(ax + ((bx - ax) * d) / l, az + ((bz - az) * d) / l, CANAL_HALF + 6);
    }
  }

  /** Vrai sur une maison, un monument ou une baraque. */
  blocked(x: number, z: number): boolean {
    return this.solid.at(x, z);
  }

  /** Hauteur du terrain (sol plat au-delà du talus). */
  h(x: number, z: number): number {
    const sp = this.track.spline;
    return this.lat(x, z) > this.W + sp.embankmentWidth ? sp.groundY : sp.terrainHeight(x, z);
  }

  /** Réserve un rectangle ou un polygone (`solid` : les passants l'évitent aussi). */
  reserve(poly: ReadonlyArray<XZ>, solid = false): void {
    this.occ.markPolygon(poly);
    if (solid) this.solid.markPolygon(poly);
  }

  rect(x0: number, z0: number, x1: number, z1: number, solid = false): void {
    this.reserve([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], solid);
  }

  /** Repère à l'abscisse s, latéral `lat`, +z vers la chaussée. */
  frame(s: number, lat: number, dy = 0): THREE.Matrix4 {
    this.track.spline.frameAt(s, this.p, this.t, this.r);
    const z = this.r.clone().multiplyScalar(lat > 0 ? -1 : 1);
    const x = new THREE.Vector3().crossVectors(UP, z);
    const px = this.p.x + this.r.x * lat;
    const pz = this.p.z + this.r.z * lat;
    return new THREE.Matrix4().makeBasis(x, UP, z).setPosition(px, this.h(px, pz) + dy, pz);
  }

  // -------------------------------------------------------------------------
  // Sols
  // -------------------------------------------------------------------------

  private colorAt(x: number, z: number): number {
    if (!inPark(x, z)) return SOL.rue;
    return Math.sin(x * 0.055 + 1.3) + Math.sin(z * 0.07) > 0.75 ? SOL.sousBois : SOL.pelouse;
  }

  /** Bandes de sol de part et d'autre de la piste, à la place des talus de TrackBuilder. */
  private strips(): void {
    const sp = this.track.spline;
    const L = sp.length;
    const n = Math.round(L / 5);
    const W = this.W;
    const bands = [W + 0.5, W + 9, W + 17, W + 24, W + 31];
    const c = new THREE.Color();
    const q = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (const side of [-1, 1])
      for (let i = 0; i < n; i++)
        for (let k = 0; k + 1 < bands.length; k++) {
          let ok = true;
          let mx = 0;
          let mz = 0;
          for (const [j, [ds, b]] of ([[0, k], [1, k], [1, k + 1], [0, k + 1]] as const).entries()) {
            sp.frameAt((((i + ds) * L) / n) % L, this.p, this.t, this.r);
            const x = this.p.x + this.r.x * side * bands[b];
            const z = this.p.z + this.r.z * side * bands[b];
            // une autre branche de la piste passe là, ou l'eau
            if (this.lat(x, z) < W + 0.35 || inWater(x, z)) ok = false;
            // talus : du niveau de la piste au sol plat (cf. TrackSpline.terrainHeight), sans nouvelle projection
            const own = this.lat(x, z) > bands[b] - 0.1;
            const y = own ? this.p.y + (sp.groundY - this.p.y) * Math.min(1, (bands[b] - W) / sp.embankmentWidth) : this.h(x, z);
            q[j].set(x, y - (b > 0 ? 0.02 : 0), z);
            mx += x / 4;
            mz += z / 4;
          }
          if (!ok) continue;
          const urban = !inPark(mx, mz);
          c.setHex(urban && k === 0 ? SOL.trottoir : this.colorAt(mx, mz));
          this.ground.quad(q[0], q[1], q[2], q[3], c, UP);
        }
  }

  /** Sous-couche sombre de la piste : cache les joints (≤ 1 cm) laissés par la soudure de la chaussée. À la
   * hauteur sans dévers, donc toujours sous la surface relevée (une corde d'un bord à l'autre dépasserait à l'intérieur). */
  private underlay(): void {
    const sp = this.track.spline;
    const L = sp.length;
    const n = Math.round(L / 3);
    const c = new THREE.Color(0x4c4b4b);
    const P = (i: number, side: number): THREE.Vector3 => {
      const s = ((i % n) * L) / n;
      sp.frameAt(s, this.p, this.t, this.r);
      const lat = side * (this.W + 0.2);
      return new THREE.Vector3(this.p.x + this.r.x * lat, sp.baseY(s) - 0.08, this.p.z + this.r.z * lat);
    };
    for (let i = 0; i < n; i++) this.ground.quad(P(i, -1), P(i + 1, -1), P(i + 1, 1), P(i, 1), c, UP);
  }

  /** Nappe de sol au-delà, en grandes dalles redécoupées près de l'eau et de la piste. */
  private plain(): void {
    const c = new THREE.Color();
    const y = LAND_Y - 0.05;
    const near = this.W + 22;
    const tile = (x: number, z: number, s: number): void => {
      const mx = x + s / 2;
      const mz = z + s / 2;
      const R = s * 0.7072; // demi-diagonale : une distance au centre suffit à trancher pour toute la dalle
      const d = this.lat(mx, mz);
      if (d + R < near) return;
      const canal = polylineDistance(CANAL, mx, mz) - CANAL_HALF;
      const moat = Math.hypot(mx - CITADEL.x, mz - CITADEL.z) - 60;
      const wetEdge = canal < R || moat < R;
      const parkEdge = polylineDistance(PARK_LOOP, mx, mz) < R;
      const split = d - R < near || wetEdge ? s > 8 : s > 16 && (parkEdge || inPark(mx, mz));
      if (split) {
        const q = s / 2;
        for (const dx of [0, q]) for (const dz of [0, q]) tile(x + dx, z + dz, q);
        return;
      }
      if (d < near) return;
      if (wetEdge && [[x, z], [x + s, z], [x, z + s], [x + s, z + s]].some(([px, pz]) => inWater(px, pz))) return;
      c.setHex(this.colorAt(mx, mz));
      this.ground.quad(new THREE.Vector3(x, y, z), new THREE.Vector3(x + s, y, z), new THREE.Vector3(x + s, y, z + s), new THREE.Vector3(x, y, z + s), c, UP);
    };
    const S = 128;
    for (let x = -130 - S * 6; x < -130 + S * 6; x += S) for (let z = -20 - S * 6; z < -20 + S * 6; z += S) tile(x, z, S);
  }

  /** Ruban posé sur le terrain (allée, quai). */
  private ribbon(line: ReadonlyArray<XZ>, half: number, color: number, dy: number): void {
    const { left, right } = ribbonEdges(line, half);
    const c = new THREE.Color(color);
    const v = (q: XZ): THREE.Vector3 => new THREE.Vector3(q[0], this.h(q[0], q[1]) + dy, q[1]);
    for (let i = 0; i + 1 < line.length; i++) {
      if ([left[i], right[i], left[i + 1], right[i + 1]].some(([x, z]) => this.lat(x, z) < this.W + 0.6)) continue;
      this.ground.quad(v(left[i]), v(left[i + 1]), v(right[i + 1]), v(right[i]), c, UP);
    }
  }

  private canal(): void {
    const line = smoothLine(CANAL, 9);
    const { left, right } = ribbonEdges(line, CANAL_HALF);
    // eau : trois filets de teintes voisines, alternées (reflets)
    const tones = [0x5b92a3, 0x659eae, 0x54899a];
    const mix = (a: XZ, b: XZ, f: number): XZ => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    for (let i = 0; i + 1 < line.length; i++)
      for (let k = 0; k < 4; k++) {
        const tone = tones[(i * 2 + k * k + (i % 3)) % 3];
        const p = mix(left[i], right[i], k / 4);
        const q = mix(left[i + 1], right[i + 1], (k + 1) / 4);
        this.blocks.floor(p, mix(left[i + 1], right[i + 1], k / 4), q, WATER_Y, tone);
        this.blocks.floor(p, q, mix(left[i], right[i], (k + 1) / 4), WATER_Y, tone);
      }
    // murs de quai (vus depuis l'eau) et berges
    for (const [edge, side] of [[left, -1], [right, 1]] as const) {
      const outer = ribbonEdges(line, CANAL_HALF + 12)[side < 0 ? 'left' : 'right'];
      const lip = ribbonEdges(line, CANAL_HALF + 0.9)[side < 0 ? 'left' : 'right'];
      const c0 = new THREE.Color(LILLE.stoneWarm);
      for (let i = 0; i + 1 < line.length; i++) {
        const a = edge[i];
        const b = edge[i + 1];
        const ya = this.h(a[0], a[1]) + 0.07;
        const [l, r] = side < 0 ? [a, b] : [b, a];
        this.blocks.panel(r, l, WATER_Y - 0.3, ya, 'quai', 0xffffff, 9);
        const v = (q: XZ, d: number): THREE.Vector3 => new THREE.Vector3(q[0], this.h(q[0], q[1]) + d, q[1]);
        this.ground.quad(v(a, 0.07), v(b, 0.07), v(lip[i + 1], 0.07), v(lip[i], 0.07), c0, UP);
        if (this.lat(outer[i][0], outer[i][1]) < this.W + 0.6 || this.lat(outer[i + 1][0], outer[i + 1][1]) < this.W + 0.6) continue;
        const mx = (outer[i][0] + a[0]) / 2;
        const mz = (outer[i][1] + a[1]) / 2;
        const c = new THREE.Color(inPark(mx, mz) ? SOL.pelouse : SOL.berge);
        this.ground.quad(v(lip[i], 0.05), v(lip[i + 1], 0.05), v(outer[i + 1], 0.01), v(outer[i], 0.01), c, UP);
      }
    }
  }

  /** Chemin de halage : points du côté de la piste, tous les ~9 m. */
  private towpath(): XZ[] {
    // l'intérieur (la piste) est à gauche ou à droite selon le sens : on garde le bord le plus proche du circuit
    const line = smoothLine(CANAL, 9);
    const e = ribbonEdges(line, TOWPATH);
    const mid = Math.floor(line.length / 2);
    const inner = this.lat(e.left[mid][0], e.left[mid][1]) < this.lat(e.right[mid][0], e.right[mid][1]) ? e.left : e.right;
    return inner.filter(([x, z]) => z < 100 && x < -150);
  }

  *buildGround(): Steps<void> {
    this.strips();
    yield;
    this.underlay();
    this.plain();
    yield;
    this.canal();
    for (const { line, half } of PATHS) this.ribbon(smoothLine(line, 6), half, SOL.sable, 0.05);
    this.ribbon(this.towpath(), 1.7, SOL.sable, 0.1);
  }

  // -------------------------------------------------------------------------
  // Parc de la Citadelle
  // -------------------------------------------------------------------------

  private onPath(x: number, z: number, margin: number): boolean {
    for (const { line, half } of PATHS) if (polylineDistance(line, x, z) < half + margin) return true;
    return false;
  }

  /** Terrain planté ou meublé possible : hors piste, eau, raccourci, allées, emprises. */
  private freeGreen(x: number, z: number, m: number): boolean {
    if (this.lat(x, z) < this.W + m || inWater(x, z, m) || this.onPath(x, z, 1.2)) return false;
    for (const q of this.moatPath) if ((q.x - x) ** 2 + (q.z - z) ** 2 < 49) return false;
    return !this.solid.at(x, z);
  }

  park(): void {
    const { kit, rand } = this;
    addCitadelle({ kit, blocks: this.blocks, ground: this.ground, rand });
    this.foire();

    const plant = (x: number, z: number, sc: number, m = 2.4): boolean => {
      if (!this.freeGreen(x, z, m)) return false;
      this.spots.round.push([new THREE.Vector3(x, this.h(x, z), z), sc]);
      return true;
    };
    // allées plantées
    for (const { line } of PATHS.slice(1)) {
      const e = ribbonEdges(smoothLine(line, 10), 4.6);
      for (const side of [e.left, e.right]) for (const [x, z] of side) plant(x, z, 0.95 + rand() * 0.2, 2.2);
    }
    const tow = this.towpath();
    tow.forEach(([x, z], i) => {
      if (i % 2) return;
      // rangée de peupliers entre le halage et la piste
      const d = Math.hypot(x - CITADEL.x, z - CITADEL.z) || 1;
      plant(x - ((x - CITADEL.x) / d) * 3.2, z - ((z - CITADEL.z) / d) * 3.2, 1 + rand() * 0.25, 2);
    });
    // bois : dense au sud-ouest et vers la ville, clairsemé entre la piste et les douves (la Citadelle reste visible)
    for (let k = 0, n = 0; k < 2600 && n < 160; k++) {
      const x = -452 + rand() * 284;
      const z = -262 + rand() * 382;
      if (!inPark(x, z)) continue;
      const r = Math.hypot(x - CITADEL.x, z - CITADEL.z);
      if (r < 100 && z < -40 && rand() < 0.8) continue;
      if (Math.hypot(x - WHEEL.x, z - WHEEL.z) < 17) continue;
      if (this.spots.round.some(([p]) => (p.x - x) ** 2 + (p.z - z) ** 2 < 30)) continue;
      if (plant(x, z, 0.95 + rand() * 0.6, 3)) n++;
    }
    // quelques arbres sur le terre-plein du rempart
    for (let k = 0; k < 5; k++) {
      const a = ((70 + 72 * k) * Math.PI) / 180 + (k === 0 ? 0.42 : 0.1);
      this.spots.round.push([new THREE.Vector3(CITADEL.x + Math.cos(a) * 25, 7.9, CITADEL.z + Math.sin(a) * 25), 0.8]);
    }

    // canards et cygnes : douves et canal
    for (let k = 0; k < 26; k++) {
      const a = rand() * Math.PI * 2;
      const r = 40 + rand() * 8;
      const x = CITADEL.x + Math.cos(a) * r;
      const z = CITADEL.z + Math.sin(a) * r;
      if (inWater(x, z)) addDuck(kit, x, WATER_Y, z, rand() * 6.28, k % 4 === 0);
    }
    const line = smoothLine(CANAL, 9);
    const inner = this.canalInner();
    for (let i = 14; i < line.length - 14; i += 4) {
      const [x, z] = line[i];
      // en file le long de la berge du parc : le milieu du canal est à la péniche
      const [ax, az] = line[i - 1];
      const l = Math.hypot(x - ax, z - az);
      const [tx, tz] = [(x - ax) / l, (z - az) / l];
      for (let k = 0; k < 3; k++) {
        const along = (rand() - 0.5) * 9;
        const off = inner * (7.2 + (rand() - 0.5) * 3);
        addDuck(kit, x + tx * along - tz * off, WATER_Y, z + tz * along + tx * off, rand() * 6.28, k === 0 && i % 3 === 0);
      }
    }
    // péniches amarrées sur l'autre rive
    const far = ribbonEdges(line, CANAL_HALF - 3.4);
    const out = this.lat(far.left[20][0], far.left[20][1]) > this.lat(far.right[20][0], far.right[20][1]) ? far.left : far.right;
    const boats: ReadonlyArray<readonly [number, number, number, 'logis' | 'fret']> = [
      [-196, -250, 0xd7263d, 'logis'], [-262, -250, 0x2e62b5, 'fret'], [-326, -249, 0x2f6b45, 'logis'], [-426, -200, 0xd4a93a, 'logis'], [-440, -128, 0xd7263d, 'fret'], [-436, -70, 0x2e62b5, 'logis'],
    ];
    for (const [bx, bz, tone, kind] of boats) {
      let i = 1;
      for (let k = 1; k < line.length - 1; k++) if (Math.hypot(line[k][0] - bx, line[k][1] - bz) < Math.hypot(line[i][0] - bx, line[i][1] - bz)) i = k;
      const a = line[i - 1];
      const b = line[i + 1];
      addBarge(kit, kit.frame(out[i][0], WATER_Y, out[i][1], Math.atan2(b[0] - a[0], b[1] - a[1])), tone, kind);
    }
    this.bench();
  }

  /** Bancs publics et lampadaires des allées. */
  private bench(): void {
    const { kit } = this;
    for (const { line, half } of PATHS) {
      const l = smoothLine(line, 14);
      const e = ribbonEdges(l, half + 0.7);
      l.forEach((_, i) => {
        const side = i % 2 ? e.left : e.right;
        const [x, z] = side[i];
        if (this.lat(x, z) < this.W + 1.5 || inWater(x, z, 1)) return;
        const f = kit.frame(x, this.h(x, z), z, Math.atan2(l[i][0] - x, l[i][1] - z));
        if (i % 4 < 2) {
          kit.put(f, kit.box, 0, 0.45, 0, 1.8, 0.1, 0.5, 0x4d6b3c);
          kit.put(f, kit.box, 0, 0.8, -0.26, 1.8, 0.45, 0.08, 0x4d6b3c);
          for (const s of [-1, 1]) kit.put(f, kit.box, s * 0.75, 0.22, 0, 0.1, 0.44, 0.45, LILLE.iron);
        } else {
          kit.put(f, kit.box, 0, 1.9, 0, 0.14, 3.8, 0.14, LILLE.iron);
          kit.put(f, kit.cone4, 0, 4.05, 0, 0.36, 0.7, 0.36, 0xf6dc8a, 0, Math.PI);
          kit.put(f, kit.cone4, 0, 4.55, 0, 0.44, 0.35, 0.44, LILLE.iron);
        }
      });
    }
  }

  private foire(): void {
    const { kit } = this;
    addWheelStand(kit, kit.frame(WHEEL.x, LAND_Y, WHEEL.z, WHEEL.yaw), WHEEL.axle);
    this.solid.markPolygon([[WHEEL.x - 8, WHEEL.z - 7], [WHEEL.x + 8, WHEEL.z - 7], [WHEEL.x + 8, WHEEL.z + 7], [WHEEL.x - 8, WHEEL.z + 7]]);
    const tents: ReadonlyArray<readonly [number, number, number, number, number]> = [
      [-204, -160, 5, 0xd7263d, 0xf7f3ea], [-181, -140, 4.2, 0x2e62b5, 0xf0c419], [-206, -84, 5.2, 0xf0c419, 0xd7263d], [-182, -92, 4.4, 0x2f6b45, 0xf7f3ea], [-183, -52, 4.6, 0xd7263d, 0xf0c419],
    ];
    for (const [x, z, r, a, b] of tents) {
      addTent(kit, kit.frame(x, this.h(x, z), z), r, a, b);
      this.solid.markPolygon([[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]]);
    }
    friterie(kit, kit.frame(-181, this.h(-181, -116), -116, -Math.PI / 2));
    this.solid.markPolygon([[-184, -120], [-179, -120], [-179, -112], [-184, -112]]);
  }

  // -------------------------------------------------------------------------
  // Quartiers
  // -------------------------------------------------------------------------

  /** Églises de quartier et filatures : repères au-dessus des toits. */
  landmarks(): void {
    const { kit } = this;
    const churches: ReadonlyArray<readonly [number, number, number, number, number]> = [
      [-128, -108, -Math.PI / 2, 44, 0xb4553a], [36, -168, 0, 48, 0xa8432c], [-292, 168, Math.PI, 42, 0xb4553a], [-34, 112, -Math.PI / 2, 40, 0xc98f62],
    ];
    for (const [x, z, yaw, h, c] of churches) {
      const dx = Math.sin(yaw);
      const dz = Math.cos(yaw);
      const P = (u: number, v: number): XZ => [x + dz * u + dx * v, z - dx * u + dz * v];
      const foot = [P(-8, -24), P(8, -24), P(8, 15), P(-8, 15)];
      addChurch(kit, kit.frame(x, LAND_Y, z, yaw), h, c);
      this.reserve(foot, true);
    }
    // cheminées de filature, au-delà du canal
    for (const [x, z, h] of [[-352, -302, 34], [-478, -196, 38], [-496, -52, 32]] as const) {
      const f = kit.frame(x, LAND_Y, z);
      kit.put(f, kit.cyl, 0, h / 2, 0, 1.5, h, 1.5, 0xa5563c);
      kit.put(f, kit.cyl, 0, h, 0, 1.9, 1, 1.9, 0x7c3a28);
      kit.put(f, kit.cyl, 0, h * 0.8, 0, 1.75, 0.5, 1.75, 0xd9a070);
      this.occ.markDisk(x, z, 4);
    }
  }

  /** Rive d'en face : rangée continue de maisons et de filatures le long du canal. */
  private farBank(): void {
    const line = smoothLine(CANAL, 27);
    const a = ribbonEdges(line, CANAL_HALF + 6.5);
    const b = ribbonEdges(line, CANAL_HALF + 20);
    for (let i = 0; i + 1 < line.length; i++) {
      const west = this.lat(a.left[i][0], a.left[i][1]) > this.lat(a.right[i][0], a.right[i][1]);
      const [n, f] = west ? [a.left, b.left] : [a.right, b.right];
      if (Math.abs(line[i][1]) > 330) continue;
      const factory = i % 5 === 3;
      this.blocks.block([n[i], n[i + 1], f[i + 1], f[i]], LAND_Y, factory ? 11.5 : 9.5 + this.rand() * 3, factory ? FILATURE_STYLE : VIEUX_STYLE, { under: 1 });
      this.occ.markPolygon([n[i], n[i + 1], f[i + 1], f[i]]);
    }
  }

  /** À appeler une fois maisons, places et monuments réservés. */
  *fill(): Steps<number> {
    this.farBank();
    yield;
    return yield* fillSteps(this.blocks, {
      occupancy: this.occ,
      height: () => LAND_Y,
      under: 0,
      rand: this.rand,
      accept: (x, z) => {
        if (inPark(x, z)) return false;
        if (this.lat(x, z) < 80) return true;
        return x < -150 && polylineDistance(PARK_LOOP, x, z) < 44;
      },
      districts: [
        { test: (x, z) => polylineDistance(PARK_LOOP, x, z) < 60 && (x < -330 || z < -262), style: FILATURE_STYLE, cell: [36, 22], street: 7, height: [9.5, 12] },
        { test: (x, z) => z > 30 || x < -200, style: VAUBAN_STYLE, cell: [38, 25], street: 7, height: [9.5, 12.5] },
        { test: () => true, style: VIEUX_STYLE, cell: [38, 25], street: 6, height: [11, 14.5] },
      ],
    });
  }

  skyline(): THREE.Mesh | null {
    return createSkyline(-140, -10, LILLE_SKYLINE, 1667);
  }

  // -------------------------------------------------------------------------
  // Vie : braderie, estaminets, passants
  // -------------------------------------------------------------------------

  /** Étal de braderie sous une toile à deux pans : nappe, bric-à-brac, cagettes (≈ 170 triangles). */
  stall(f: THREE.Matrix4, tone: number, maroilles = false): void {
    const { kit, rand } = this;
    kit.span(f, -2, 2, 0, 0.85, -0.55, 0.6, maroilles ? 0xe9d8b4 : 0xf7f3ea);
    kit.span(f, -2.03, 2.03, 0.55, 0.66, -0.58, 0.63, tone);
    const goods = [0xd7263d, 0x2e62b5, 0x2f6b45, LILLE.gold, 0x9fc4e0, 0xb8733a, 0xf0f0e6];
    for (let k = 0; k < 7; k++) {
      const x = -1.65 + k * 0.55;
      const h = maroilles ? 0.16 : 0.18 + rand() * 0.42;
      kit.span(f, x - 0.17, x + 0.17, 0.85, 0.85 + h, -0.2, 0.22, maroilles ? 0xe08a2e : goods[Math.floor(rand() * goods.length)]);
    }
    kit.span(f, -1.5, -0.5, 0, 0.35, 0.8, 1.3, 0x8a5a36);
    for (const s of [-1, 1]) kit.put(f, kit.box, s * 2.1, 1.25, -0.7, 0.08, 2.5, 0.08, LILLE.iron);
    const c = [new THREE.Color(tone), new THREE.Color(0xf7f3ea)];
    const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(f);
    const D = (y: number, z: number): THREE.Vector3 => new THREE.Vector3(0, y, z).transformDirection(f);
    for (let k = 0; k < 4; k++) {
      const x0 = -2.3 + k * 1.15;
      kit.batch.quad(P(x0, 2.95, -0.2), P(x0 + 1.15, 2.95, -0.2), P(x0 + 1.15, 2.3, 1.2), P(x0, 2.3, 1.2), c[k % 2], D(1, 0.5));
      kit.batch.quad(P(x0, 2.95, -0.2), P(x0 + 1.15, 2.95, -0.2), P(x0 + 1.15, 2.4, -1.1), P(x0, 2.4, -1.1), c[k % 2], D(1, -0.5));
    }
  }

  private addPerson(crowd: Crowd, x: number, z: number, yaw: number, mode: CrowdMode, look: CrowdLook = {}): boolean {
    if (this.lat(x, z) < this.W + 0.75 || inWater(x, z, 0.6)) return false;
    if (this.solid.at(x, z)) return false;
    crowd.add(x, this.h(x, z), z, yaw, mode, look);
    return true;
  }

  /** `n` spectateurs entre s0 et s1, accoudés au muret (`rows` rangs si le trottoir est large). */
  private fans(crowd: Crowd, s0: number, s1: number, side: 1 | -1, n: number, rows = 1): void {
    if (this.fete) n = Math.ceil(n * 0.25);
    const sp = this.track.spline;
    for (let i = 0; i < n; i++) {
      const s = s0 + ((s1 - s0) * (i + this.rand() * 0.8)) / n;
      sp.frameAt(((s % sp.length) + sp.length) % sp.length, this.p, this.t, this.r);
      const lat = side * (this.W + 0.88 + (i % rows) * 0.95);
      const x = this.p.x + this.r.x * lat;
      const z = this.p.z + this.r.z * lat;
      this.addPerson(crowd, x, z, Math.atan2(-this.r.x * side, -this.r.z * side) + (this.rand() - 0.5) * 0.5, this.rand() < 0.7 ? 'cheer' : 'idle');
    }
  }

  /** Promeneurs le long d'une ligne (allée, trottoir). */
  private walkers(crowd: Crowd, line: ReadonlyArray<XZ>, n: number, spread: number): void {
    for (let k = 0; k < n; k++) {
      const u = ((k + this.rand() * 0.9) / n) * (line.length - 1);
      const i = Math.min(line.length - 2, Math.floor(u));
      const f = u - i;
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      const off = (this.rand() - 0.5) * 2 * spread;
      const l = Math.hypot(bx - ax, bz - az) || 1;
      const x = ax + (bx - ax) * f - ((bz - az) / l) * off;
      const z = az + (bz - az) * f + ((bx - ax) / l) * off;
      const yaw = Math.atan2(bx - ax, bz - az);
      if (this.rand() < 0.72) this.addPerson(crowd, x, z, yaw, 'walk', { range: 3 + this.rand() * 4 });
      else {
        this.addPerson(crowd, x, z, yaw + 1.4, 'idle');
        this.addPerson(crowd, x + 0.9, z + 0.3, yaw - 1.6, 'idle');
      }
    }
  }

  /** Points du trottoir : abscisses s0..s1 au latéral `lat`. */
  private kerb(s0: number, s1: number, lat: number): XZ[] {
    const sp = this.track.spline;
    const out: XZ[] = [];
    for (let s = s0; s <= s1; s += 12) {
      sp.frameAt(s % sp.length, this.p, this.t, this.r);
      out.push([this.p.x + this.r.x * lat, this.p.z + this.r.z * lat]);
    }
    return out;
  }

  /** Braderie de la Grand-Place : deux allées d'étals entre la Déesse et la Vieille Bourse, chalands. */
  braderie(): void {
    const { kit, rand } = this;
    const tones = [0xd7263d, 0x2e62b5, 0x2f6b45, 0xf0c419];
    for (let k = 0; k < 6; k++) {
      const x = -21 + k * 8.4;
      const south = k % 2 === 0;
      if (Math.abs(x - 42) < 11) continue;
      this.stall(kit.frame(x, 0.03, -49, 0), tones[k % 4], south);
      this.stall(kit.frame(x + 2, 0.03, -37, Math.PI), tones[(k + 2) % 4]);
      for (const [sx, sz] of [[x, -49], [x + 2, -37]]) this.solid.markPolygon([[sx - 2.5, sz - 1.3], [sx + 2.5, sz - 1.3], [sx + 2.5, sz + 1.3], [sx - 2.5, sz + 1.3]]);
    }
    const c = this.crowds.place;
    this.walkers(c, [[-24, -43], [30, -43]], 18, 2.6);
    this.walkers(c, [[-20, -31], [32, -32]], 9, 1.6);
    this.walkers(c, [[-22, -55], [66, -55]], 14, 1.6);
    this.walkers(c, [[52, -28], [62, -34], [66, -46], [60, -54]], 8, 3);
    this.walkers(c, [[-18, -17.5], [54, -17.5]], 16, 1.2);
    addPigeons(kit.batch, rand, 54, 0.03, -46, 8);
    addPigeons(kit.batch, rand, 36, 0.03, -29, 7);
  }

  /** `at(x, z)` : abscisse (m) du point de piste le plus proche. */
  life(at: (x: number, z: number) => number, ramps: ReadonlyArray<number>): void {
    const { kit } = this;
    const L = this.track.spline.length;
    const { place: C, vieux: X, vauban: B } = this.crowds;
    const K = this.crowds.parc;
    // départ et Grand-Place
    for (const side of [-1, 1] as const) {
      this.fans(C, L - 62, L + 52, side, 36);
      this.fans(C, 60, 190, side, side > 0 ? 22 : 18, side > 0 ? 1 : 2);
      // Vieux-Lille
      this.fans(X, at(-36, -82), at(-140, -200), side, 30);
      // ligne du Beffroi, plus serrés au grand tremplin
      this.fans(B, ramps[1] - 22, ramps[1] + 46, side, 26);
      this.fans(C, at(-98, 78), L - 66, side, 12);
      // remparts
      this.fans(K, ramps[0] - 26, ramps[0] + 44, side, 22, 2);
      this.fans(K, at(-182, -214), at(-311, -192), side, 12, 2);
    }
    // tremplin des remparts : buvette et étals
    const r0 = ramps[0];
    friterie(kit, this.frame(r0 + 34, this.W + 6));
    this.stall(this.frame(r0 + 22, this.W + 5), 0xd7263d, true);
    this.stall(this.frame(r0 - 14, this.W + 5), 0x2e62b5);
    this.stall(this.frame(r0 - 22, this.W + 5), 0xf0c419);

    // boulevard Vauban et Porte de Paris
    const v0 = at(-216, 12);
    const v1 = at(-189, 134);
    for (const side of [-1, 1] as const) {
      this.walkers(B, this.kerb(v0, v1, side * (this.W + 5.4)), 17, 1.6);
      this.fans(B, v0, v1, side, 8);
    }
    this.fans(B, at(-186, 168), at(-114, 168), 1, 18);
    this.walkers(B, this.kerb(at(-186, 168), at(-114, 168), -(this.W + 3)), 8, 1);
    for (const [s, side, tone] of [[v0 + 30, 1, 0xd7263d], [v0 + 38, 1, 0x2f6b45], [v0 + 84, -1, 0x2e62b5], [v0 + 92, -1, 0xf0c419]] as const) this.stall(this.frame(s, side * (this.W + 5.2)), tone, tone === 0x2f6b45);

    // parc : allées, halage, foire, porte Royale
    for (const { line, half } of PATHS) this.walkers(K, smoothLine(line, 8), Math.round(line.length * 3), half - 0.6);
    this.walkers(K, this.towpath(), 20, 1.1);
    for (const [x, z, n, sp] of [[-194, -146, 6, 6], [-194, -92, 6, 6], [-204, -104, 5, 4], [-188, -112, 4, 3]] as const) this.walkers(K, [[x - sp, z - 3], [x + sp, z + 3]], n, 3);
    const [gx, gz] = gateAxis(49);
    const [ux, uz] = [Math.sin(1.2217), -Math.cos(1.2217)];
    for (const s of [-1, 1]) this.addPerson(K, gx + ux * 4.4 * s, gz + uz * 4.4 * s, Math.PI / 2 - 1.2217, 'idle', { cloth: 0x24408e, pants: 0xf1ede4, hair: 0x1d2433, scale: 1.08 });
    // pêcheurs au bord du canal
    this.towpath().forEach(([x, z], i) => {
      if (i % 5 !== 2) return;
      const n = this.nearestCanal(x, z);
      const d = Math.hypot(n[0] - x, n[1] - z);
      const f = (d - CANAL_HALF - 0.7) / d;
      const px = x + (n[0] - x) * f;
      const pz = z + (n[1] - z) * f;
      const yaw = Math.atan2(n[0] - x, n[1] - z);
      if (this.addPerson(K, px, pz, yaw, 'idle')) kit.put(kit.frame(px, this.h(px, pz), pz, yaw), kit.box, 0.3, 1.7, 1.7, 0.05, 0.05, 3.6, 0x6b4a2e, 0, -0.45);
    });
  }

  private axis: XZ[] | null = null;

  private nearestCanal(x: number, z: number): XZ {
    let best: XZ = CANAL[0];
    let bd = Infinity;
    this.axis ??= smoothLine(CANAL, 3);
    for (const p of this.axis) {
      const d = (p[0] - x) ** 2 + (p[1] - z) ** 2;
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  /** Habille les murs latéraux restés à nu aux extrémités des rangées de maisons. */
  gables(houses: ReadonlyArray<{ foot: ReadonlyArray<XZ>; top: number }>): void {
    let n = 0;
    for (const { foot, top } of houses) {
      const [fl, fr, br, bl] = foot;
      for (const [a, b, o] of [[fr, br, fl], [bl, fl, fr]] as const) {
        const mx = (a[0] + b[0]) / 2;
        const mz = (a[1] + b[1]) / 2;
        const w = Math.hypot(fr[0] - fl[0], fr[1] - fl[1]);
        const front = a === fr ? a : b;
        const ux = (front[0] - o[0]) / w;
        const uz = (front[1] - o[1]) / w;
        const near = houses.filter((h) => Math.abs(h.foot[0][0] - mx) + Math.abs(h.foot[0][1] - mz) < 28);
        const hit = (d: number): boolean => near.some((h) => inPolygon(h.foot, mx + ux * d, mz + uz * d));
        if (hit(1.6)) continue;
        const open = !hit(3) && !hit(6) && !hit(9);
        const e = (p: XZ): XZ => [p[0] + ux * 0.06, p[1] + uz * 0.06];
        this.blocks.panel(e(a), e(b), LAND_Y, top, open && n++ % 2 === 0 ? 'pignonPub' : 'pignon');
      }
    }
  }

  /** Estaminets posés sur l'alignement des maisons du boulevard. */
  estaminets(list: ReadonlyArray<readonly [number, number]>): void {
    for (const [s, lat] of list) {
      const f = this.frame(s, lat);
      estaminet(this.kit, f);
      const P = (x: number, z: number): XZ => {
        const v = new THREE.Vector3(x, 0, z).applyMatrix4(f);
        return [v.x, v.z];
      };
      this.reserve([P(-4.2, -3.6), P(4.2, -3.6), P(4.2, 4), P(-4.2, 4)], true);
    }
  }

  /** Guirlandes de fanions tendues d'une façade à l'autre (au-dessus de 7 m : jamais dans le champ de la caméra). */
  bunting(s: number, kit: PropKit = this.kit): void {
    const out = this.fete ? 5 : 1;
    const f = this.frame(s, -(this.W + out));
    const span = 2 * (this.W + out);
    const cols = [0xd7263d, 0xf0c419, 0xf7f3ea, 0x2e62b5].map((c) => new THREE.Color(c));
    const n = this.fete ? 30 : 22;
    let top = 9.6;
    if (this.fete) {
      // plus de 8 m au-dessus du point le plus haut de la chaussée, virage relevé compris
      const sp = this.track.spline;
      top = 10.6;
      for (let lat = -this.W; lat <= this.W; lat += 2) top = Math.max(top, 10.6 + sp.surfaceY(s, lat) - f.elements[13]);
    }
    const y = (u: number): number => top - 1.5 * Math.sin(u * Math.PI);
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n;
      const P = (dz: number, dy: number): THREE.Vector3 => new THREE.Vector3(0, y(u) + dy, u * span + dz).applyMatrix4(f);
      const nrm = new THREE.Vector3(1, 0, 0).transformDirection(f);
      for (const g of [1, -1]) kit.batch.tri(P(-0.45, 0), P(0.45, 0), P(0, -0.85), cols[k % 4], nrm.clone().multiplyScalar(g));
    }
  }

  /** La grande roue, maillage à part (elle tourne). */
  wheel(material: THREE.Material): THREE.Mesh {
    const k = new PropKit();
    wheelGeometry(k, WHEEL.r);
    const m = new THREE.Mesh(k.build(), material);
    k.dispose();
    m.name = 'grandeRoue';
    m.position.set(WHEEL.x, LAND_Y + WHEEL.axle, WHEEL.z);
    m.rotation.set(0, WHEEL.yaw, 0, 'YXZ');
    return m;
  }

  /** Côté du canal tourné vers la piste : +1 à droite de l'axe (dans le sens de `CANAL`), −1 à gauche. */
  private canalInner(): 1 | -1 {
    const { left, right } = ribbonEdges(smoothLine(CANAL, 9), CANAL_HALF);
    return this.lat(left[20][0], left[20][1]) > this.lat(right[20][0], right[20][1]) ? 1 : -1;
  }

  /** La péniche en route : maillage à part et mise à jour sans allocation. */
  barge(material: THREE.Material): { mesh: THREE.Mesh; update(time: number): void } {
    const k = new PropKit();
    addBarge(k, k.frame(0, 0, 0), 0xf0c419, 'logis');
    const mesh = new THREE.Mesh(k.build(), material);
    k.dispose();
    mesh.name = 'peniche';
    // Le canal est trop étroit pour virer : elle le descend d'un bout à l'autre, tous deux cachés de la piste par la ville,
    // et reprend au nord. Un peu décalée vers le parc, elle laisse 2 m aux péniches amarrées en face.
    const axis = smoothLine(CANAL, 12);
    const lane = ribbonEdges(axis, 1)[this.canalInner() > 0 ? 'right' : 'left'];
    const route = boatRoute(lane.slice(5, -2).map(([x, z]) => [x, z, 60] as const), { speed: 3, turn: 0.2, half: 9, open: true });
    const pose: BoatPose = { x: 0, z: 0, yaw: 0 };
    const START = 90; // au départ de la course, elle longe la Citadelle
    const update = (time: number): void => {
      route.place(time + START, pose);
      mesh.position.set(pose.x, WATER_Y, pose.z);
      mesh.rotation.y = pose.yaw;
    };
    update(0);
    return { mesh, update };
  }
}
