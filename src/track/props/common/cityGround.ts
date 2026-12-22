/**
 * Outils communs aux villes — sol continu de la ville : hauteur interpolée depuis la piste (la ville suit les
 * montées), et nappe de sol qui remplace l'herbe vide entre les immeubles.
 */
import * as THREE from 'three';
import type { GeometryBatch, TrackSpline } from '../../TrackBuilder';

export interface CityHeight {
  /** Hauteur du sol de la ville en (x, z) : celle de la piste à son contact, moyenne pondérée au-delà. */
  height(x: number, z: number): number;
  /** Distance (m) à l'axe de la piste (échantillonnage ≈ 5 m). */
  distance(x: number, z: number): number;
}

export function cityHeightField(spline: TrackSpline): CityHeight {
  const step = Math.max(1, Math.round(5 / spline.ds));
  const m = Math.floor(spline.n / step);
  const X = new Float64Array(m);
  const Y = new Float64Array(m);
  const Z = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    X[i] = spline.px[i * step];
    Y[i] = spline.py[i * step];
    Z[i] = spline.pz[i * step];
  }
  const near = spline.wallHalfWidth + 6;
  let dist = 0;
  const height = (x: number, z: number): number => {
    let sw = 0;
    let sy = 0;
    let best = Infinity;
    let by = 0;
    for (let i = 0; i < m; i++) {
      const d2 = (X[i] - x) ** 2 + (Z[i] - z) ** 2 + 1;
      if (d2 < best) {
        best = d2;
        by = Y[i];
      }
      const w = 1 / (d2 * d2);
      sw += w;
      sy += w * Y[i];
    }
    dist = Math.sqrt(best);
    const t = Math.max(0, Math.min(1, (dist - near) / 25));
    return by + (sy / sw - by) * t * t * (3 - 2 * t);
  };
  return {
    height,
    distance: (x, z) => {
      height(x, z);
      return dist;
    },
  };
}

/**
 * Nappe de sol (grille de `cell` m) dans `batch`, posée `drop` m sous le niveau de la ville. `color(x, z)` → null
 * pour un trou (eau). Les cases qui touchent la piste sont omises : prévoir des trottoirs le long des murs.
 */
export function addCityGround(
  batch: GeometryBatch,
  field: CityHeight,
  spline: TrackSpline,
  bounds: readonly [number, number, number, number],
  cell: number,
  drop: number,
  color: (x: number, z: number) => number | null,
): number {
  const [x0, z0, x1, z1] = bounds;
  const nx = Math.ceil((x1 - x0) / cell);
  const nz = Math.ceil((z1 - z0) / cell);
  const W = spline.wallHalfWidth + 1.5;
  const H = new Float64Array((nx + 1) * (nz + 1));
  const D = new Float64Array((nx + 1) * (nz + 1));
  for (let k = 0; k <= nz; k++)
    for (let i = 0; i <= nx; i++) {
      const o = k * (nx + 1) + i;
      const x = x0 + i * cell;
      const z = z0 + k * cell;
      H[o] = field.height(x, z) - drop;
      D[o] = field.distance(x, z);
    }
  const up = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Color();
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let n = 0;
  for (let k = 0; k < nz; k++)
    for (let i = 0; i < nx; i++) {
      const o = k * (nx + 1) + i;
      const ids = [o, o + 1, o + nx + 2, o + nx + 1];
      if (ids.some((q) => D[q] < W)) continue;
      const x = x0 + i * cell;
      const z = z0 + k * cell;
      const hex = color(x + cell / 2, z + cell / 2);
      if (hex === null) continue;
      v[0].set(x, H[ids[0]], z);
      v[1].set(x + cell, H[ids[1]], z);
      v[2].set(x + cell, H[ids[2]], z + cell);
      v[3].set(x, H[ids[3]], z + cell);
      batch.quad(v[0], v[1], v[2], v[3], c.setHex(hex), up);
      n++;
    }
  return n;
}
