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

/**
 * Distance (m) à l'axe de la piste, pour les très nombreuses questions de la construction du décor : la piste est
 * découpée en tronçons à cercle englobant, on n'examine que ceux qui peuvent être plus proches (≈ 20 fois moins de
 * calcul que `TrackSpline.lateralOf` loin de la piste). Distance au point le plus
 * proche (un tous les 1,6 m) : erreur < 3 cm à plus de 14 m de l'axe, jusqu'à 0,7 m sur l'axe ; à réserver au hors-piste.
 */
export function trackDistance(spline: TrackSpline): (x: number, z: number) => number {
  const stride = Math.max(1, Math.round(1.6 / spline.ds));
  const n = Math.floor(spline.n / stride);
  const CH = 16;
  const m = Math.ceil(n / CH);
  const P = new Float64Array(n * 2);
  for (let i = 0; i < n; i++) {
    P[i * 2] = spline.px[i * stride];
    P[i * 2 + 1] = spline.pz[i * stride];
  }
  const C = new Float64Array(m * 3);
  for (let c = 0; c < m; c++) {
    const a = c * CH;
    const b = Math.min(n, a + CH);
    const mid = Math.floor((a + b) / 2);
    let r = 0;
    for (let i = a; i < b; i++) r = Math.max(r, Math.hypot(P[i * 2] - P[mid * 2], P[i * 2 + 1] - P[mid * 2 + 1]));
    C.set([P[mid * 2], P[mid * 2 + 1], r], c * 3);
  }
  let last = 0;
  return (x, z) => {
    let best = Infinity;
    let reach = Infinity;
    const first = last;
    for (let k = 0; k < m; k++) {
      const c = first + k < m ? first + k : first + k - m;
      const dx = C[c * 3] - x;
      const dz = C[c * 3 + 1] - z;
      const lim = reach + C[c * 3 + 2];
      if (dx * dx + dz * dz >= lim * lim) continue;
      for (let i = c * CH, e = Math.min(n, i + CH); i < e; i++) {
        const d = (P[i * 2] - x) ** 2 + (P[i * 2 + 1] - z) ** 2;
        if (d < best) {
          best = d;
          last = c;
        }
      }
      reach = Math.sqrt(best);
    }
    return Math.sqrt(best);
  };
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
    // mêmes calculs que `inPolygon`, mais les croisements de la rangée ne sont cherchés qu'une fois
    const cross: number[] = [];
    for (let k = k0; k <= k1; k++) {
      const z = this.z0 + (k + 0.5) * this.res;
      cross.length = 0;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, zi] = poly[i];
        const [xj, zj] = poly[j];
        if (zi > z !== zj > z) cross.push(((xj - xi) * (z - zi)) / (zj - zi) + xi);
      }
      if (cross.length === 0) continue;
      for (let i = i0; i <= i1; i++) {
        const x = this.x0 + (i + 0.5) * this.res;
        let inside = false;
        for (const c of cross) if (x < c) inside = !inside;
        if (inside && !fn(k * this.w + i)) return false;
      }
    }
    return true;
  }
}
