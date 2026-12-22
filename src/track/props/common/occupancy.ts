/**
 * Outils communs aux villes — plan d'occupation du sol : grille de cases (2 m) où l'on marque la piste, l'eau, les
 * monuments et les immeubles déjà posés, puis où l'on demande « ce terrain est-il libre ? ». Sert au remplissage
 * automatique des îlots : aucun immeuble ne peut mordre sur la piste ni sur un monument. Construction seulement.
 */
import type { TrackSpline } from '../../TrackBuilder';

export type XZ = readonly [number, number];

/** Point dans un polygone convexe ou non (règle pair-impair). */
export function inPolygon(poly: ReadonlyArray<XZ>, x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export class Occupancy {
  private readonly w: number;
  private readonly h: number;
  private readonly cells: Uint8Array;

  constructor(
    readonly x0: number,
    readonly z0: number,
    readonly x1: number,
    readonly z1: number,
    readonly res = 2,
  ) {
    this.w = Math.ceil((x1 - x0) / res);
    this.h = Math.ceil((z1 - z0) / res);
    this.cells = new Uint8Array(this.w * this.h);
  }

  markDisk(x: number, z: number, r: number): void {
    const i0 = Math.max(0, Math.floor((x - r - this.x0) / this.res));
    const i1 = Math.min(this.w - 1, Math.floor((x + r - this.x0) / this.res));
    const k0 = Math.max(0, Math.floor((z - r - this.z0) / this.res));
    const k1 = Math.min(this.h - 1, Math.floor((z + r - this.z0) / this.res));
    for (let k = k0; k <= k1; k++)
      for (let i = i0; i <= i1; i++) {
        const dx = this.x0 + (i + 0.5) * this.res - x;
        const dz = this.z0 + (k + 0.5) * this.res - z;
        if (dx * dx + dz * dz <= r * r) this.cells[k * this.w + i] = 1;
      }
  }

  /** Marque la piste entière (demi-largeur aux murs + `margin`). */
  markTrack(spline: TrackSpline, margin: number): void {
    const step = Math.max(1, Math.round(3 / spline.ds));
    for (let i = 0; i < spline.n; i += step) this.markDisk(spline.px[i], spline.pz[i], spline.wallHalfWidth + margin);
  }

  markPolygon(poly: ReadonlyArray<XZ>): void {
    this.scan(poly, (o) => {
      this.cells[o] = 1;
      return true;
    });
  }

  /** Le terrain couvert par `poly` est-il entièrement libre (et dans la grille) ? */
  isFree(poly: ReadonlyArray<XZ>): boolean {
    for (const [x, z] of poly) if (x < this.x0 || x >= this.x1 || z < this.z0 || z >= this.z1 || this.at(x, z)) return false;
    return this.scan(poly, (o) => this.cells[o] === 0);
  }

  at(x: number, z: number): boolean {
    const i = Math.floor((x - this.x0) / this.res);
    const k = Math.floor((z - this.z0) / this.res);
    return i >= 0 && k >= 0 && i < this.w && k < this.h && this.cells[k * this.w + i] === 1;
  }

  private scan(poly: ReadonlyArray<XZ>, fn: (index: number) => boolean): boolean {
    let ax = Infinity;
    let bx = -Infinity;
    let az = Infinity;
    let bz = -Infinity;
    for (const [x, z] of poly) {
      ax = Math.min(ax, x);
      bx = Math.max(bx, x);
      az = Math.min(az, z);
      bz = Math.max(bz, z);
    }
    const i0 = Math.max(0, Math.floor((ax - this.x0) / this.res));
    const i1 = Math.min(this.w - 1, Math.floor((bx - this.x0) / this.res));
    const k0 = Math.max(0, Math.floor((az - this.z0) / this.res));
    const k1 = Math.min(this.h - 1, Math.floor((bz - this.z0) / this.res));
    for (let k = k0; k <= k1; k++)
      for (let i = i0; i <= i1; i++) {
        if (!inPolygon(poly, this.x0 + (i + 0.5) * this.res, this.z0 + (k + 0.5) * this.res)) continue;
        if (!fn(k * this.w + i)) return false;
      }
    return true;
  }
}
