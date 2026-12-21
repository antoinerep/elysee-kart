/**
 * Lille — écriture de façades en polygones plats (vertex colors, fusionnés dans un GeometryBatch).
 *
 * Repère local d'une façade : x le long de la rue, y vers le haut, +z vers la rue (face avant).
 * Toutes les faces sont orientées par leur normale MONDE (`GeometryBatch.tri(…, facing)`) : le résultat
 * est correct même si la matrice de placement est indirecte (repère `trackFrame`, miroir…).
 *
 * Profils de pignons (silhouettes de la Grand-Place et du Vieux-Lille, docs/research-cities-3.md §C) :
 *  - `stepped`  : pignon à redents (gradins) à couvertine de pierre blanche ;
 *  - `volute`   : pignon baroque lillois « en cloche » (épaules à volutes, col, petit fronton) ;
 *  - `pediment` : fronton triangulaire bas (maisons enduites, lucarnes).
 */
import * as THREE from 'three';
import type { GeometryBatch } from '../../TrackBuilder';

export type Pt = readonly [number, number];
export type GableKind = 'stepped' | 'volute' | 'pediment';

const _c = new THREE.Color();

/**
 * Demi-profil droit d'un pignon de largeur `w` posé à la hauteur `h`, haut de `gh` :
 * de l'épaule (w/2, h) jusqu'au sommet (0, h + gh) exclu.
 */
export function gableHalf(kind: GableKind, w: number, h: number, gh: number, steps = 4): Pt[] {
  const hw = w / 2;
  const out: Pt[] = [[hw, h]];
  if (kind === 'stepped') {
    const top = Math.max(0.7, w * 0.17);
    const s = gh / steps;
    for (let k = 0; k < steps; k++) {
      const x = hw - ((hw - top / 2) * k) / Math.max(1, steps - 1);
      if (k > 0) out.push([x, h + k * s]);
      out.push([x, h + (k + 1) * s]);
    }
    out.push([0, h + gh]);
    out.pop();
  } else if (kind === 'volute') {
    // épaule à volute (S), col vertical, corniche du fronton, fronton cintré bas
    const pts: Pt[] = [
      [hw * 0.98, h + gh * 0.1],
      [hw * 0.86, h + gh * 0.17],
      [hw * 0.72, h + gh * 0.18],
      [hw * 0.6, h + gh * 0.26],
      [hw * 0.52, h + gh * 0.4],
      [hw * 0.5, h + gh * 0.66],
      [hw * 0.58, h + gh * 0.68],
      [hw * 0.58, h + gh * 0.74],
      [hw * 0.36, h + gh * 0.88],
      [hw * 0.16, h + gh * 0.97],
    ];
    out.push(...pts);
  } else {
    out.push([hw + 0.25, h], [hw + 0.25, h + 0.3]);
  }
  return out;
}

/** Contour complet d'une façade (anti-horaire vu de face) : base y0, corps jusqu'à h, pignon. */
export function facadeOutline(kind: GableKind, w: number, y0: number, h: number, gh: number, steps = 4): Pt[] {
  const half = gableHalf(kind, w, h, gh, steps);
  const left = half.map(([x, y]) => [-x, y] as Pt).reverse();
  return [[-w / 2, y0], [w / 2, y0], ...half, [0, h + gh], ...left];
}

/** Aire signée (> 0 : anti-horaire). */
function area(pts: readonly Pt[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

/**
 * Écrivain de façades : un repère local→monde courant (`set`) et des primitives plates.
 * Construction uniquement (hors boucle chaude) : allocations libres.
 */
export class FacadeWriter {
  private m = new THREE.Matrix4();
  private readonly nz = new THREE.Vector3();
  private readonly nx = new THREE.Vector3();
  private readonly ny = new THREE.Vector3();

  constructor(readonly batch: GeometryBatch) {}

  set(m: THREE.Matrix4): this {
    this.m = m.clone();
    this.nx.set(1, 0, 0).transformDirection(this.m);
    this.ny.set(0, 1, 0).transformDirection(this.m);
    this.nz.set(0, 0, 1).transformDirection(this.m);
    return this;
  }

  get matrix(): THREE.Matrix4 {
    return this.m;
  }

  P(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.m);
  }

  /** Direction locale → monde (normalisée). */
  D(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, y, z).transformDirection(this.m);
  }

  /** Rectangle vertical dans le plan z (face vers +z, ou −z si `back`). */
  rect(x0: number, x1: number, y0: number, y1: number, z: number, color: number, back = false): void {
    const f = back ? this.nz.clone().negate() : this.nz;
    this.batch.quad(this.P(x0, y0, z), this.P(x1, y0, z), this.P(x1, y1, z), this.P(x0, y1, z), _c.setHex(color).clone(), f);
  }

  /** Quadrilatère quelconque (points locaux), orienté vers `facing` (local). */
  quad(a: Pt3, b: Pt3, c: Pt3, d: Pt3, color: number, facing: Pt3): void {
    this.batch.quad(this.P(...a), this.P(...b), this.P(...c), this.P(...d), _c.setHex(color).clone(), this.D(...facing));
  }

  tri(a: Pt3, b: Pt3, c: Pt3, color: number, facing: Pt3): void {
    this.batch.tri(this.P(...a), this.P(...b), this.P(...c), _c.setHex(color).clone(), this.D(...facing));
  }

  /** Polygone plat dans le plan z (contour quelconque, simple), face vers +z (ou −z). */
  poly(pts: readonly Pt[], z: number, color: number, back = false): void {
    const contour = (area(pts) < 0 ? [...pts].reverse() : pts).map(([x, y]) => new THREE.Vector2(x, y));
    const tris = THREE.ShapeUtils.triangulateShape(contour, []);
    const col = _c.setHex(color).clone();
    const f = back ? this.nz.clone().negate() : this.nz;
    const W = contour.map((v) => this.P(v.x, v.y, z));
    for (const [a, b, c] of tris) this.batch.tri(W[a], W[b], W[c], col, f);
  }

  /**
   * Flancs d'un contour extrudé entre z0 (arrière) et z1 (avant) ; `skip(i)` saute l'arête i→i+1
   * (base enterrée, arête cachée…).
   */
  sides(pts: readonly Pt[], z0: number, z1: number, color: number, skip: (i: number) => boolean = () => false): void {
    const ccw = area(pts) >= 0;
    const col = _c.setHex(color).clone();
    for (let i = 0; i < pts.length; i++) {
      if (skip(i)) continue;
      const [ax, ay] = pts[i];
      const [bx, by] = pts[(i + 1) % pts.length];
      const dx = bx - ax;
      const dy = by - ay;
      // normale extérieure (contour anti-horaire : (dy, −dx))
      const n = ccw ? this.D(dy, -dx, 0) : this.D(-dy, dx, 0);
      this.batch.quad(this.P(ax, ay, z1), this.P(bx, by, z1), this.P(bx, by, z0), this.P(ax, ay, z0), col, n);
    }
  }

  /** Boîte alignée (faces choisies : 'fbxXyY' = front, back, −x, +x, bas, haut). */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number, faces = 'fxXY'): void {
    const col = _c.setHex(color).clone();
    const q = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3): void => this.batch.quad(a, b, c, d, col, n);
    const P = (x: number, y: number, z: number): THREE.Vector3 => this.P(x, y, z);
    if (faces.includes('f')) q(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), this.nz);
    if (faces.includes('b')) q(P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0), this.nz.clone().negate());
    if (faces.includes('x')) q(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), this.nx.clone().negate());
    if (faces.includes('X')) q(P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0), this.nx);
    if (faces.includes('y')) q(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), this.ny.clone().negate());
    if (faces.includes('Y')) q(P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1), this.ny);
  }

  /** Toit à deux pans, faîtage selon z (pignon sur rue) : de z0 à z1, égout à h, faîtage à h + rh. */
  roofZ(w: number, h: number, rh: number, z0: number, z1: number, color: number, backGable?: number): void {
    const hw = w / 2;
    this.quad([-hw, h, z1], [-hw, h, z0], [0, h + rh, z0], [0, h + rh, z1], color, [-rh, hw, 0]);
    this.quad([hw, h, z1], [hw, h, z0], [0, h + rh, z0], [0, h + rh, z1], color, [rh, hw, 0]);
    if (backGable !== undefined) this.tri([-hw, h, z0], [hw, h, z0], [0, h + rh, z0], backGable, [0, 0, -1]);
  }

  /** Toit à deux pans, faîtage selon x (gouttereau sur rue) : égout avant à z1, arrière à z0. */
  roofX(x0: number, x1: number, h: number, rh: number, z0: number, z1: number, color: number, gableColor?: number): void {
    const zm = (z0 + z1) / 2;
    const hd = (z1 - z0) / 2;
    this.quad([x0, h, z1], [x1, h, z1], [x1, h + rh, zm], [x0, h + rh, zm], color, [0, hd, rh]);
    this.quad([x0, h, z0], [x1, h, z0], [x1, h + rh, zm], [x0, h + rh, zm], color, [0, hd, -rh]);
    if (gableColor !== undefined) {
      this.tri([x0, h, z0], [x0, h, z1], [x0, h + rh, zm], gableColor, [-1, 0, 0]);
      this.tri([x1, h, z0], [x1, h, z1], [x1, h + rh, zm], gableColor, [1, 0, 0]);
    }
  }

  /**
   * Fenêtre à croisée lilloise : encadrement de pierre, vitrage sombre, meneau + traverse.
   * Centre (x, y), taille (w, h), plan z (posée à z + ε).
   */
  window(x: number, y: number, w: number, h: number, z: number, frame: number, glass: number, cross = true): void {
    const e = 0.16;
    this.rect(x - w / 2 - e, x + w / 2 + e, y - h / 2 - e, y + h / 2 + e * 1.6, z + 0.02, frame);
    this.rect(x - w / 2, x + w / 2, y - h / 2, y + h / 2, z + 0.04, glass);
    if (cross) {
      this.rect(x - 0.05, x + 0.05, y - h / 2, y + h / 2, z + 0.06, frame);
      this.rect(x - w / 2, x + w / 2, y + h * 0.18 - 0.05, y + h * 0.18 + 0.05, z + 0.06, frame);
    }
  }

  /** Baie en plein cintre (porte, arcade) : polygone à demi-cercle de 6 segments. */
  arch(x: number, y0: number, w: number, h: number, z: number, color: number): void {
    const r = w / 2;
    const pts: Pt[] = [
      [x - r, y0],
      [x + r, y0],
    ];
    for (let k = 0; k <= 6; k++) {
      const a = (k / 6) * Math.PI;
      pts.push([x + Math.cos(a) * r, y0 + h - r + Math.sin(a) * r]);
    }
    this.poly(pts, z, color);
  }
}

export type Pt3 = readonly [number, number, number];
