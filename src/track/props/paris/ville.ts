/**
 * Paris — la ville autour de la piste : plan d'occupation, sol continu, quais de Seine, couronne de l'Étoile,
 * arrière-îlots, remplissage des quartiers et horizon. Aucun point de la piste ne doit montrer le vide derrière la
 * première rangée. Outils génériques : src/track/props/common/.
 */
import * as THREE from 'three';
import type { BuiltTrack, GeometryBatch } from '../../TrackBuilder';
import { CityBlocks, fillSteps } from '../common/cityBlocks';
import { addCityGround, cityHeightField, type CityHeight } from '../common/cityGround';
import { Occupancy, type XZ } from '../common/occupancy';
import { createSkyline } from '../common/skyline';
import type { LayoutResult } from './layout';
import { PARIS, UP } from './kit';
import { COLONNADE_STYLE, FAUBOURG_STYLE, HAUSSMANN_STYLE, PALAIS_STYLE, PARIS_SKYLINE } from './town';
import { parisAtlas } from './atlas';
import type { Steps } from '../../../core/steps';

/** Couleurs de sol (associées à un motif par `groundKind`). */
export const SOL = {
  trottoir: 0xb8ad9a,
  rue: 0x77756f,
  sable: 0xdccda6,
  /** Talus de TrackBuilder (repéré par sa couleur, puis caché ou engazonné). */
  talus: 0xa89f8c,
} as const;

/** Emprise de la ville (m, monde) : x0, z0, x1, z1. */
const BOUNDS = [-640, -230, 440, 560] as const;
/** Profondeur (m) de l'arrière-îlot posé derrière chaque module de façade détaillé. */
export const BACK_DEPTH = 16;

const rectPoly = (x0: number, z0: number, x1: number, z1: number): XZ[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

export class ParisVille {
  readonly occ = new Occupancy(BOUNDS[0], BOUNDS[1], BOUNDS[2], BOUNDS[3]);
  readonly field: CityHeight;
  readonly blocks: CityBlocks;

  constructor(
    private readonly track: BuiltTrack,
    private readonly layout: LayoutResult,
    private readonly seine: ReadonlyArray<readonly [number, number]>,
    private readonly seineHalf: number,
    private readonly rand: () => number,
  ) {
    this.field = cityHeightField(track.spline);
    this.blocks = new CityBlocks(parisAtlas(), rand);
    this.occ.markTrack(track.spline, 5);
  }

  /** Distance (m) à l'axe de la Seine (bras autour de la Cité compris : 0 à l'intérieur). */
  seineDistance(x: number, z: number): number {
    const nd = this.layout.centers.notreDame;
    if (x > nd.x + 30 && x < nd.x + 222 && Math.abs(z - nd.z) < 54) return 0;
    let best = Infinity;
    for (let i = 0; i + 1 < this.seine.length; i++) {
      const [ax, az] = this.seine[i];
      const [bx, bz] = this.seine[i + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(ax + dx * f - x, az + dz * f - z));
    }
    return best;
  }

  /** Réserve l'eau et ses quais. */
  markWater(): void {
    for (let i = 0; i + 1 < this.seine.length; i++) {
      const [ax, az] = this.seine[i];
      const [bx, bz] = this.seine[i + 1];
      const l = Math.hypot(bx - ax, bz - az);
      for (let d = 0; d <= l; d += 6) this.occ.markDisk(ax + ((bx - ax) * d) / l, az + ((bz - az) * d) / l, this.seineHalf + 9);
    }
    const nd = this.layout.centers.notreDame;
    this.occ.markPolygon(rectPoly(nd.x + 30, nd.z - 64, nd.x + 232, nd.z + 64));
  }

  /** Polygone aligné sur la piste : abscisses s0..s1, latéraux latA..latB. */
  trackPoly(s0: number, s1: number, latA: number, latB: number): XZ[] {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    const at = (s: number, lat: number): XZ => {
      this.track.spline.frameAt(s, p, t, r);
      return [p.x + r.x * lat, p.z + r.z * lat];
    };
    return [at(s0, latA), at(s1, latA), at(s1, latB), at(s0, latB)];
  }

  /** Arrière d'un module de façade détaillé (cap `yaw`, demi-largeur hw, demi-profondeur hd). */
  back(x: number, y: number, z: number, yaw: number, hw: number, hd: number, openL: boolean, openR: boolean): void {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = fz;
    const rz = -fx;
    const P = (l: number, d: number): XZ => [x + rx * l - fx * d, z + rz * l - fz * d];
    for (const depth of [BACK_DEPTH, 9]) {
      const test = [P(-hw, hd + 0.5), P(hw, hd + 0.5), P(hw, hd + depth), P(-hw, hd + depth)];
      if (!this.occ.isFree(test)) continue;
      // 0 : contre le module (caché) · 1 : pignon droit · 2 : arrière · 3 : pignon gauche
      this.blocks.block([P(-hw, hd - 0.2), P(hw, hd - 0.2), P(hw, hd + depth), P(-hw, hd + depth)], y, 18.6, HAUSSMANN_STYLE, {
        skip: (i) => i === 0 || (i === 1 && !openR) || (i === 3 && !openL),
        under: 5,
      });
      this.occ.markPolygon(test);
      return;
    }
  }

  /**
   * Couronne de la place de l'Étoile : 12 secteurs de deux modules détaillés, séparés par les avenues, prolongés par
   * des îlots en coin qui bordent chaque avenue. `place` pose un module (x, y, z, cap).
   */
  etoileCrown(place: (x: number, y: number, z: number, yaw: number) => void): void {
    const e = this.layout.centers.etoile;
    const y = this.layout.markers.etoile.y - 0.1;
    const R = 86; // centre des modules : façades à 80 m du centre
    const step = 5.5 * (Math.PI / 180);
    for (let k = 0; k < 12; k++) {
      const mid = ((k + 0.5) * Math.PI) / 6;
      let placed = 0;
      for (const s of [-1, 1]) {
        const a = mid + s * step;
        const x = e.x + Math.cos(a) * R;
        const z = e.z + Math.sin(a) * R;
        const u: XZ = [-Math.sin(a), Math.cos(a)];
        const o: XZ = [Math.cos(a), Math.sin(a)];
        const c = (l: number, d: number): XZ => [x + u[0] * l + o[0] * d, z + u[1] * l + o[1] * d];
        const foot = [c(-7, -5.5), c(7, -5.5), c(7, 5.5), c(-7, 5.5)];
        if (!this.occ.isFree(foot)) continue;
        place(x, y, z, Math.atan2(-Math.cos(a), -Math.sin(a)));
        this.occ.markPolygon(foot);
        placed++;
      }
      // îlot en coin derrière les modules : les façades continuent le long des avenues
      const half = (r: number): number => Math.PI / 12 - 6.5 / r;
      for (const r1 of [146, 124, 108]) {
        const r0 = placed > 0 ? 91.6 : 80;
        const P = (r: number, a: number): XZ => [e.x + Math.cos(a) * r, e.z + Math.sin(a) * r];
        const poly = [P(r0, mid - half(r0)), P(r1, mid - half(r1)), P(r1, mid + half(r1)), P(r0, mid + half(r0))];
        const inner = [P(r0 + 1.5, mid - half(r0)), P(r1, mid - half(r1)), P(r1, mid + half(r1)), P(r0 + 1.5, mid + half(r0))];
        if (!this.occ.isFree(inner)) continue;
        this.blocks.block(poly, y, 19, HAUSSMANN_STYLE, { skip: (i) => i === 3 && placed === 2, under: 6 });
        this.occ.markPolygon(poly);
        break;
      }
    }
    // les avenues restent ouvertes en perspective
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6;
      for (let r = 90; r < 150; r += 6) this.occ.markDisk(e.x + Math.cos(a) * r, e.z + Math.sin(a) * r, 6);
    }
  }

  /** Remplit les quartiers. À appeler une fois tous les monuments et rangées réservés. */
  *fill(): Steps<number> {
    const nd = this.layout.centers.notreDame;
    const near = (x: number, z: number): boolean => {
      if (x > nd.x + 20 && z > nd.z - 120 && z < nd.z + 120) return x < nd.x + 270;
      return this.field.distance(x, z) < 128;
    };
    const butte = (x: number, z: number): boolean => x > -345 && x < -28 && z > 96 && z < 262;
    return yield* fillSteps(this.blocks, {
      occupancy: this.occ,
      height: (x, z) => this.field.height(x, z) - 0.1,
      accept: near,
      rand: this.rand,
      districts: [
        { test: butte, style: FAUBOURG_STYLE, cell: [18, 15], street: 4, height: [8.5, 12] },
        { test: () => true, style: HAUSSMANN_STYLE, cell: [38, 30], street: 9, height: [17, 20.5] },
      ],
    });
  }

  /** Bâtiment classique sur un rectangle du monde (Louvre, École militaire, hôtels de la Concorde…). */
  palace(x0: number, z0: number, x1: number, z1: number, y: number, h: number, kind: 'palais' | 'colonnade' = 'palais'): void {
    const poly = rectPoly(x0, z0, x1, z1);
    this.blocks.block(poly, y, h, kind === 'palais' ? PALAIS_STYLE : COLONNADE_STYLE, { under: 5 });
    this.occ.markPolygon(rectPoly(x0 - 2, z0 - 2, x1 + 2, z1 + 2));
  }

  /** Sol de la ville entre les immeubles, sauf là où `hole` répond oui (esplanade posée à part). */
  ground(batch: GeometryBatch, hole: (x: number, z: number) => boolean = () => false): void {
    const nd = this.layout.centers.notreDame;
    const clearWater = this.seineHalf + 11.5;
    addCityGround(batch, this.field, this.track.spline, [BOUNDS[0] + 16, BOUNDS[1] + 16, BOUNDS[2] - 16, BOUNDS[3] - 48], 16, 0.16, (x, z) => {
      if (this.seineDistance(x, z) < clearWater || hole(x, z)) return null;
      const d = this.field.distance(x, z);
      if (d > 170 && !(x > nd.x && Math.abs(z - nd.z) < 150)) return null;
      return SOL.rue;
    });
  }

  /** Quais : berge pavée et mur de pierre le long des deux rives, interrompus par la piste. */
  quays(ground: GeometryBatch, props: GeometryBatch, waterY: number): void {
    const path = this.seine;
    const v = [0, 1, 2, 3].map(() => new THREE.Vector3());
    const stone = new THREE.Color(PARIS.stoneShade);
    const pave = new THREE.Color(PARIS.pave);
    const nd = this.layout.centers.notreDame;
    // normales moyennées aux coudes : bords continus
    const dirs = path.slice(0, -1).map(([ax, az], i) => {
      const [bx, bz] = path[i + 1];
      const l = Math.hypot(bx - ax, bz - az);
      return [(bx - ax) / l, (bz - az) / l] as const;
    });
    const normalAt = (i: number): XZ => {
      const a = dirs[Math.max(0, i - 1)];
      const b = dirs[Math.min(dirs.length - 1, i)];
      const nx = -(a[1] + b[1]);
      const nz = a[0] + b[0];
      const l = Math.hypot(nx, nz);
      return [nx / l, nz / l];
    };
    for (let i = 0; i + 1 < path.length; i++) {
      const [ax, az] = path[i];
      const [bx, bz] = path[i + 1];
      const l = Math.hypot(bx - ax, bz - az);
      const n = Math.ceil(l / 9);
      const na = normalAt(i);
      const nb = normalAt(i + 1);
      for (const side of [-1, 1]) {
        const at = (f: number, off: number): XZ => {
          const nx = na[0] + (nb[0] - na[0]) * f;
          const nz = na[1] + (nb[1] - na[1]) * f;
          return [ax + (bx - ax) * f + nx * side * off, az + (bz - az) * f + nz * side * off];
        };
        for (let k = 0; k < n; k++) {
          const p0 = at(k / n, this.seineHalf - 0.3);
          const p1 = at((k + 1) / n, this.seineHalf - 0.3);
          const q1 = at((k + 1) / n, this.seineHalf + 24);
          const q0 = at(k / n, this.seineHalf + 24);
          if (Math.max(p0[0], p1[0]) > nd.x + 34) continue; // bras de l'île : quais à part
          const D = (p: XZ): number => this.field.distance(p[0], p[1]);
          const W = this.track.wallHalfWidth;
          if (D(p0) < W + 1 || D(p1) < W + 1) continue;
          const Y = (p: XZ): number => this.field.height(p[0], p[1]) - 0.08;
          v[0].set(p0[0], Y(p0), p0[1]);
          v[1].set(p1[0], Y(p1), p1[1]);
          if (D(q0) > W + 1 && D(q1) > W + 1) {
            v[2].set(q1[0], Y(q1), q1[1]);
            v[3].set(q0[0], Y(q0), q0[1]);
            ground.quad(v[0], v[1], v[2], v[3], pave, UP);
          }
          v[2].set(p1[0], waterY - 1, p1[1]);
          v[3].set(p0[0], waterY - 1, p0[1]);
          const f = (k + 0.5) / n;
          const face = new THREE.Vector3(ax + (bx - ax) * f - p0[0], 0, az + (bz - az) * f - p0[1]);
          props.quad(v[0], v[1], v[2], v[3], stone, face);
        }
      }
    }
  }

  /** Horizon (navigateur seulement). */
  skyline(): THREE.Mesh | null {
    return createSkyline(-130, 140, PARIS_SKYLINE, 1889);
  }
}
