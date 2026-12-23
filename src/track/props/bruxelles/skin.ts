/**
 * Bruxelles — écriture directe de murs peints (atlas de `town.ts`) dans les mêmes attributs que `CityBlocks` : façades,
 * pignons découpés, drapeaux, enseignes. `mergeInto` verse le tout dans le maillage de la ville : aucun draw call de plus.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FacadeAtlas } from '../common/facadeAtlas';

export type V3 = readonly [number, number, number];
/** Portion de cellule [u0, v0, u1, v1], v = 0 en bas. */
export type Sub = readonly [number, number, number, number];
const FULL: Sub = [0, 0, 1, 1];

export class Skin {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];
  private readonly c = new THREE.Color();
  private readonly p = new THREE.Vector3();

  constructor(private readonly atlas: FacadeAtlas) {}

  private tri(a: V3, b: V3, c: V3, uv: ReadonlyArray<number>): void {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-6) return;
    this.pos.push(...a, ...b, ...c);
    this.uv.push(...uv);
    for (let k = 0; k < 3; k++) {
      this.nor.push(nx / l, ny / l, nz / l);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
  }

  /** Quad bas-gauche, bas-droite, haut-droite, haut-gauche, vu de l'extérieur. `trim` : rognage [bas g., bas d., haut d., haut g.] en u. */
  quad(a: V3, b: V3, c: V3, d: V3, cell: string, color = 0xffffff, sub: Sub = FULL, trim?: Sub): void {
    const [u0, v0, u1, v1] = this.atlas.uv(cell);
    const U = (f: number): number => u0 + (u1 - u0) * f;
    const V = (f: number): number => v0 + (v1 - v0) * f;
    const t = trim ?? [sub[0], sub[2], sub[2], sub[0]];
    this.c.setHex(color);
    this.tri(a, b, c, [U(t[0]), V(sub[1]), U(t[1]), V(sub[1]), U(t[2]), V(sub[3])]);
    this.tri(a, c, d, [U(t[0]), V(sub[1]), U(t[2]), V(sub[3]), U(t[3]), V(sub[3])]);
  }

  /** Polygone uni (3 ou 4 points), tourné vers `to`. */
  flat(pts: ReadonlyArray<V3>, color: number, to: V3): void {
    const [a, b, c] = pts;
    const n = [
      (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
      (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
      (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
    ];
    const q = n[0] * to[0] + n[1] * to[1] + n[2] * to[2] < 0 ? [...pts].reverse() : pts;
    const [u0, v0, u1, v1] = this.atlas.uv('white');
    const u = (u0 + u1) / 2;
    const v = (v0 + v1) / 2;
    this.c.setHex(color);
    for (let i = 1; i + 1 < q.length; i++) this.tri(q[0], q[i], q[i + 1], [u, v, u, v, u, v]);
  }

  /** Panneau dans le plan z = `z` du repère `m`. */
  panel(m: THREE.Matrix4, x0: number, x1: number, y0: number, y1: number, z: number, cell: string, sub: Sub = FULL, color = 0xffffff): void {
    const P = (x: number, y: number): V3 => {
      this.p.set(x, y, z).applyMatrix4(m);
      return [this.p.x, this.p.y, this.p.z];
    };
    this.quad(P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1), cell, color, sub);
  }

  /** Dalle horizontale peinte, x vers la droite et z vers le bas de l'image. */
  floor(x0: number, x1: number, z0: number, z1: number, y: number, cell: string): void {
    this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], cell);
  }

  /** Étoffe à deux faces, ondulée : du mât (x0) vers x1, dans le plan z = `z` de `m`. */
  cloth(m: THREE.Matrix4, x0: number, x1: number, y0: number, y1: number, z: number, cell: string, wave = 0.18): void {
    const P = (f: number, y: number): V3 => {
      this.p.set(x0 + (x1 - x0) * f, y - f * 0.12, z + (f === 0.5 ? wave : 0)).applyMatrix4(m);
      return [this.p.x, this.p.y, this.p.z];
    };
    for (const [a, b] of [[0, 0.5], [0.5, 1]] as const) {
      this.quad(P(a, y0), P(b, y0), P(b, y1), P(a, y1), cell, 0xffffff, [a, 0, b, 1]);
      this.quad(P(b, y0), P(a, y0), P(a, y1), P(b, y1), cell, 0xffffff, FULL, [b, a, a, b]);
    }
  }

  mergeInto(mesh: THREE.Mesh): void {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    const all = mergeGeometries([mesh.geometry, g], false);
    if (!all) throw new Error('Bruxelles : façades et îlots incompatibles');
    mesh.geometry.dispose();
    g.dispose();
    mesh.geometry = all;
  }
}
