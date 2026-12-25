/**
 * Outils communs aux villes — îlots et maisons « de fond » : murs texturés par un atlas (cf. facadeAtlas.ts), toits
 * et cheminées. ≈ 40 triangles par îlot de 35 m, tout fusionné en UN maillage.
 *
 * Trois outils :
 *  - `block(poly, y, h, style)`  : îlot fermé sur un polygone convexe ; chaque travée tire sa façade et sa teinte,
 *    l'îlot se lit comme une suite d'immeubles mitoyens ; toit mansardé, à pans ou plat ;
 *  - `house(x, y, z, yaw, w, d, h, style)` : maison étroite, pignons habillés, toit à deux pans ;
 *  - `panel(a, b, y0, y1, cell)` : habille un mur existant (panneau plaqué).
 * `fillCity` remplit tout seul le terrain libre d'un plan d'occupation.
 */
import * as THREE from 'three';
import type { Steps } from '../../../core/steps';
import { createToonMaterial } from '../../TrackBuilder';
import type { FacadeAtlas } from './facadeAtlas';
import type { Occupancy, XZ } from './occupancy';

export interface BlockStyle {
  /** Cellules de façade tirées au hasard, travée par travée. */
  facades: ReadonlyArray<string>;
  /** Largeur visée d'une travée (m). */
  bay: number;
  /** Cellules de pignon (maisons). */
  gables?: ReadonlyArray<string>;
  /** `stepped` : rangée de maisons flamandes, un pignon à redents sur rue pour une partie des travées. */
  roof: 'mansard' | 'gable' | 'flat' | 'stepped';
  /** `stepped` : part de la cellule (en hauteur) réservée à la façade ; le haut habille le pignon. */
  gableSplit?: number;
  /** `stepped` : part des travées à pignon (0..1, défaut 0,6). */
  gableShare?: number;
  /** Cellule du pan de toit visible (lucarnes…). */
  roofCell: string;
  roofColors: ReadonlyArray<number>;
  roofHeight: number;
  /** Teintes des murs (multipliées par la façade). */
  tints: ReadonlyArray<number>;
  /** Cheminées par îlot (au plus). */
  chimneys: number;
  chimneyColor?: number;
}

const WHITE = 0xffffff;

export class CityBlocks {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];
  private readonly c = new THREE.Color();
  /** Nombre d'îlots et de maisons posés. */
  count = 0;

  constructor(
    private readonly atlas: FacadeAtlas,
    private readonly rand: () => number,
  ) {}

  get triangles(): number {
    return this.pos.length / 9;
  }

  private pick<T>(a: ReadonlyArray<T>): T {
    return a[Math.min(a.length - 1, Math.floor(this.rand() * a.length))];
  }

  /** Quad bas-gauche, bas-droite, haut-droite, haut-gauche, vu de l'extérieur (public : monuments sur mesure). */
  quad(p: ReadonlyArray<readonly [number, number, number]>, cell: string, color: number, sub?: readonly [number, number, number, number]): void {
    let [u0, v0, u1, v1] = this.atlas.uv(cell);
    if (sub) {
      const du = u1 - u0;
      const dv = v1 - v0;
      [u0, v0, u1, v1] = [u0 + du * sub[0], v0 + dv * sub[1], u0 + du * sub[2], v0 + dv * sub[3]];
    }
    const U = [u0, u1, u1, u0];
    const V = [v0, v0, v1, v1];
    this.tri(p[0], p[1], p[2], color, [U[0], V[0], U[1], V[1], U[2], V[2]]);
    this.tri(p[0], p[2], p[3], color, [U[0], V[0], U[2], V[2], U[3], V[3]]);
  }

  /** Triangle vu de l'extérieur ; `uv` en coordonnées d'atlas, cellule blanche par défaut. */
  tri(a: readonly [number, number, number], b: readonly [number, number, number], c: readonly [number, number, number], color: number, uv?: number[]): void {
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
    if (l < 1e-6) return; // quad dégénéré en triangle
    this.c.setHex(color);
    this.pos.push(...a, ...b, ...c);
    for (let k = 0; k < 3; k++) {
      this.nor.push(nx / l, ny / l, nz / l);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
    if (uv) this.uv.push(...uv);
    else {
      const [u0, v0, u1, v1] = this.atlas.uv('white');
      for (let k = 0; k < 3; k++) this.uv.push((u0 + u1) / 2, (v0 + v1) / 2);
    }
  }

  /** Face horizontale en éventail (polygone convexe), tournée vers le haut. */
  private cap(poly: ReadonlyArray<XZ>, y: number, color: number): void {
    for (let i = 1; i < poly.length - 1; i++) {
      const a: [number, number, number] = [poly[0][0], y, poly[0][1]];
      const b: [number, number, number] = [poly[i][0], y, poly[i][1]];
      const c: [number, number, number] = [poly[i + 1][0], y, poly[i + 1][1]];
      const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0;
      if (up) this.tri(a, b, c, color);
      else this.tri(a, c, b, color);
    }
  }

  /** Habille un mur : panneau de a à b (vu de l'extérieur, a à gauche), une cellule tous les `bay` m. */
  panel(a: XZ, b: XZ, y0: number, y1: number, cell: string, color = WHITE, bay = Infinity): void {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(len / bay));
    for (let k = 0; k < n; k++) {
      const p = (f: number, y: number): [number, number, number] => [a[0] + (b[0] - a[0]) * f, y, a[1] + (b[1] - a[1]) * f];
      this.quad([p(k / n, y0), p((k + 1) / n, y0), p((k + 1) / n, y1), p(k / n, y1)], cell, color);
    }
  }

  /** Dalle horizontale unie (eau, terrasse) : évite un maillage de plus pour quelques surfaces planes. */
  floor(a: XZ, b: XZ, c: XZ, y: number, color: number): void {
    const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0;
    const A = [a[0], y, a[1]] as const;
    const B = [b[0], y, b[1]] as const;
    const C = [c[0], y, c[1]] as const;
    if (up) this.tri(A, B, C, color);
    else this.tri(A, C, B, color);
  }

  private chimney(x: number, y: number, z: number, along: readonly [number, number], color: number, h = 2): void {
    const [dx, dz] = along;
    const a = 1.5;
    const b = 0.4;
    const q: XZ[] = [
      [x - dx * a - dz * b, z - dz * a + dx * b],
      [x + dx * a - dz * b, z + dz * a + dx * b],
      [x + dx * a + dz * b, z + dz * a - dx * b],
      [x - dx * a + dz * b, z - dz * a - dx * b],
    ];
    for (let i = 0; i < 4; i++) {
      const p = q[i];
      const r = q[(i + 1) % 4];
      this.quad([[p[0], y - 1, p[1]], [r[0], y - 1, r[1]], [r[0], y + h, r[1]], [p[0], y + h, p[1]]], 'white', color);
    }
    this.cap(q, y + h, 0xd9824e); // rangée de mitrons, vue de loin
  }

  /**
   * Îlot fermé. `poly` : contour convexe (sens quelconque) ; `skip(i)` : arêtes cachées (mitoyennes) de i à i+1,
   * non dessinées et sans retrait de toiture. `under` : prolongement du mur sous le trottoir (terrains en pente).
   */
  block(polyIn: ReadonlyArray<XZ>, y: number, h: number, style: BlockStyle, opts: { skip?: (i: number) => boolean; under?: number; facades?: ReadonlyArray<string> } = {}): void {
    // contour remis dans le sens où l'extérieur est à droite de a → b vu de dessus (façade lue de gauche à droite)
    let area = 0;
    const n = polyIn.length;
    for (let i = 0; i < n; i++) {
      const [ax, az] = polyIn[i];
      const [bx, bz] = polyIn[(i + 1) % n];
      area += ax * bz - bx * az;
    }
    const flip = area > 0;
    const poly = flip ? [...polyIn].reverse() : [...polyIn];
    // arête j (retournée) : relie d'origine n−2−j à n−1−j
    const skip = (j: number): boolean => !!opts.skip?.(flip ? (((n - 2 - j) % n) + n) % n : j);
    const under = opts.under ?? 2;
    const facades = opts.facades ?? style.facades;
    const stepped = style.roof === 'stepped';
    // `stepped` : pans à ≈ 45°, sans dépasser le tiers du plus petit côté
    const inset = stepped ? Math.min(style.roofHeight, this.thickness(poly) * 0.34) : 1.3;
    const top = this.insetPoly(poly, (i) => (skip(i) || style.roof === 'flat' ? 0 : inset));
    const roofC = this.pick(style.roofColors);
    const rh = style.roof === 'flat' ? 0 : stepped ? inset * 1.05 : style.roofHeight;
    const facadeUv = stepped && style.gableSplit ? ([0, 0, 1, style.gableSplit] as const) : undefined;
    for (let i = 0; i < n; i++) {
      if (skip(i)) continue;
      const [ax, az] = poly[i];
      const [bx, bz] = poly[(i + 1) % n];
      const [cx, cz] = top[i];
      const [dx, dz] = top[(i + 1) % n];
      const len = Math.hypot(bx - ax, bz - az);
      const bays = Math.max(1, Math.round(len / style.bay));
      for (let k = 0; k < bays; k++) {
        const f0 = k / bays;
        const f1 = (k + 1) / bays;
        const P = (f: number, yy: number): [number, number, number] => [ax + (bx - ax) * f, yy, az + (bz - az) * f];
        const Q = (f: number, yy: number): [number, number, number] => [cx + (dx - cx) * f, yy, cz + (dz - cz) * f];
        const cell = this.pick(facades);
        const tint = this.pick(style.tints);
        this.quad([P(f0, y), P(f1, y), P(f1, y + h), P(f0, y + h)], cell, tint, facadeUv);
        const half = len / bays / 2;
        const mid = (k + 0.5) * half * 2;
        if (stepped && Math.min(mid, len - mid) >= inset * 0.95 && this.rand() < (style.gableShare ?? 0.6)) {
          this.steppedGable(P, f0, f1, y + h, rh, [(bz - az) / len, -(bx - ax) / len], inset, cell, tint, roofC, style.gableSplit ?? 0);
        }
        if (rh > 0) this.quad([P(f0, y + h), P(f1, y + h), Q(f1, y + h + rh), Q(f0, y + h + rh)], style.roofCell, roofC);
      }
      if (under > 0) this.quad([[ax, y - under, az], [bx, y - under, bz], [bx, y, bz], [ax, y, az]], 'white', 0xb8aa8e);
    }
    this.c.setHex(roofC).multiplyScalar(0.86);
    this.cap(top, y + h + rh, this.c.getHex());
    const k = Math.min(style.chimneys, n);
    for (let i = 0; i < k; i++) {
      const j = (i * 2 + (this.rand() < 0.5 ? 0 : 1)) % n;
      const a = top[j];
      const b = top[(j + 1) % n];
      const mx = top.reduce((s, p) => s + p[0], 0) / n;
      const mz = top.reduce((s, p) => s + p[1], 0) / n;
      const f = 0.25 + this.rand() * 0.5;
      const ex = a[0] + (b[0] - a[0]) * f;
      const ez = a[1] + (b[1] - a[1]) * f;
      const dl = Math.hypot(mx - ex, mz - ez) || 1;
      const inn = Math.min(2.5, dl * 0.5);
      this.chimney(ex + ((mx - ex) / dl) * inn, y + h + rh, ez + ((mz - ez) / dl) * inn, [(mx - ex) / dl, (mz - ez) / dl], style.chimneyColor ?? 0xb0745a, 1.6 + this.rand());
    }
    this.count++;
  }

  /** Pignon à redents d'une travée et son toit en pénétration dans le pan principal. */
  private steppedGable(
    P: (f: number, y: number) => [number, number, number],
    f0: number,
    f1: number,
    y: number,
    rh: number,
    inward: XZ,
    inset: number,
    cell: string,
    tint: number,
    roofC: number,
    split: number,
  ): void {
    const N = 4;
    const fm = (f0 + f1) / 2;
    for (let k = 0; k < N; k++) {
      const s = 1 - k / N;
      const a = fm + (f0 - fm) * s;
      const b = fm + (f1 - fm) * s;
      const y0 = y + (rh * k) / N;
      const y1 = y + (rh * (k + 1)) / N + (k === N - 1 ? 0.5 : 0.12);
      const v = (q: number): number => split + (1 - split) * (q / N);
      this.quad([P(a, y0), P(b, y0), P(b, y1), P(a, y1)], cell, tint, [0.5 - s / 2, v(k), 0.5 + s / 2, v(k + 1)]);
    }
    const apex = P(fm, y + rh);
    const back: [number, number, number] = [apex[0] + inward[0] * inset, apex[1], apex[2] + inward[1] * inset];
    this.c.setHex(roofC).multiplyScalar(0.9);
    const c = this.c.getHex();
    this.tri(P(f0, y), apex, back, c);
    this.tri(P(f1, y), back, apex, c);
  }

  /** Plus petite dimension d'un polygone convexe (distance minimale entre appuis parallèles à une arête). */
  private thickness(poly: ReadonlyArray<XZ>): number {
    let best = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const [ax, az] = poly[i];
      const [bx, bz] = poly[(i + 1) % poly.length];
      const l = Math.hypot(bx - ax, bz - az) || 1;
      let w = 0;
      for (const [x, z] of poly) w = Math.max(w, Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / l);
      best = Math.min(best, w);
    }
    return best;
  }

  /** Maison : façade vers `yaw` (+z local), pignons habillés, toit à deux pans (faîtage parallèle à la rue). */
  house(x: number, y: number, z: number, yaw: number, w: number, d: number, h: number, style: BlockStyle, opts: { under?: number; sides?: boolean } = {}): void {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    // droite vue de face : up × n
    const rx = fz;
    const rz = -fx;
    const P = (lx: number, yy: number, lz: number): [number, number, number] => [x + rx * lx + fx * lz, yy, z + rz * lx + fz * lz];
    const hw = w / 2;
    const hd = d / 2;
    const y0 = y - (opts.under ?? 3);
    const tint = this.pick(style.tints);
    const roofC = this.pick(style.roofColors);
    const rh = style.roofHeight;
    for (const s of [1, -1]) {
      this.quad([P(-hw * s, y, hd * s), P(hw * s, y, hd * s), P(hw * s, y + h, hd * s), P(-hw * s, y + h, hd * s)], this.pick(style.facades), tint);
      if (opts.sides !== false) {
        const g = this.pick(style.gables ?? ['white']);
        this.quad([P(hw * s, y, hd * s), P(hw * s, y, -hd * s), P(hw * s, y + h, -hd * s), P(hw * s, y + h, hd * s)], g, tint);
        this.tri(P(hw * s, y + h, hd * s), P(hw * s, y + h, -hd * s), P(hw * s, y + h + rh, 0), tint);
        this.quad([P(hw * s, y0, hd * s), P(hw * s, y0, -hd * s), P(hw * s, y, -hd * s), P(hw * s, y, hd * s)], 'white', 0xb8aa8e);
      }
      // pan de toit, léger débord sur la rue
      this.quad([P(-hw * s, y + h - 0.15, (hd + 0.35) * s), P(hw * s, y + h - 0.15, (hd + 0.35) * s), P(hw * s, y + h + rh, 0), P(-hw * s, y + h + rh, 0)], style.roofCell, roofC);
      this.quad([P(-hw * s, y0, hd * s), P(hw * s, y0, hd * s), P(hw * s, y, hd * s), P(-hw * s, y, hd * s)], 'white', 0xb8aa8e);
    }
    if (style.chimneys > 0) {
      const p = P(hw * 0.7 * (this.rand() < 0.5 ? 1 : -1), 0, 0);
      this.chimney(p[0], y + h + rh, p[2], [fx, fz], style.chimneyColor ?? 0xb0745a, 1.3);
    }
    this.count++;
  }

  /** Polygone convexe rentré de `d(i)` mètres sur l'arête i. */
  private insetPoly(poly: ReadonlyArray<XZ>, d: (i: number) => number): XZ[] {
    const n = poly.length;
    const mx = poly.reduce((s, p) => s + p[0], 0) / n;
    const mz = poly.reduce((s, p) => s + p[1], 0) / n;
    const line = (i: number): [number, number, number, number] => {
      const [ax, az] = poly[i];
      const [bx, bz] = poly[(i + 1) % n];
      const l = Math.hypot(bx - ax, bz - az) || 1;
      let nx = -(bz - az) / l;
      let nz = (bx - ax) / l;
      if (nx * (mx - ax) + nz * (mz - az) < 0) {
        nx = -nx;
        nz = -nz;
      }
      return [ax + nx * d(i), az + nz * d(i), (bx - ax) / l, (bz - az) / l];
    };
    return poly.map((_, i) => {
      const [px, pz, ux, uz] = line((i + n - 1) % n);
      const [qx, qz, vx, vz] = line(i);
      const den = ux * vz - uz * vx;
      if (Math.abs(den) < 1e-6) return [qx, qz] as const;
      const t = ((qx - px) * vz - (qz - pz) * vx) / den;
      return [px + ux * t, pz + uz * t] as const;
    });
  }

  build(name: string): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    const mat = createToonMaterial({ vertexColors: true });
    if (this.atlas.texture) mat.map = this.atlas.texture;
    mat.name = 'cityBlocks';
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    return m;
  }
}

export interface FillDistrict {
  /** Le quartier s'applique-t-il en (x, z) ? Le premier qui répond oui l'emporte. */
  test(x: number, z: number): boolean;
  style: BlockStyle;
  /** Taille d'un îlot (m) et largeur de rue. */
  cell: readonly [number, number];
  street: number;
  height: readonly [number, number];
}

export interface FillOptions {
  occupancy: Occupancy;
  /** Hauteur du sol de la ville. */
  height(x: number, z: number): number;
  districts: ReadonlyArray<FillDistrict>;
  /** N'installe rien là où c'est faux (trop loin de la piste, parc, perspective voulue…). */
  accept(x: number, z: number): boolean;
  rand: () => number;
  /** Prolongement des murs sous le sol : calculé d'après la pente par défaut ; 0 sur un terrain plat (rien à cacher). */
  under?: number;
}

/**
 * Remplit le terrain libre d'îlots alignés sur une trame : essaie l'îlot entier, puis ses moitiés, puis ses quarts,
 * pour épouser la piste sans laisser de vide. Renvoie le nombre d'îlots posés.
 */
export function* fillSteps(blocks: CityBlocks, o: FillOptions): Steps<number> {
  let n = 0;
  const occ = o.occupancy;
  const tryRect = (d: FillDistrict, x0: number, z0: number, x1: number, z1: number, depth: number): void => {
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const c = Math.min(3, (x1 - x0) * 0.15, (z1 - z0) * 0.15); // pans coupés
    const rect: XZ[] = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    if (o.accept(cx, cz) && occ.isFree(rect)) {
      const poly: XZ[] =
        depth > 0
          ? rect
          : [
              [x0 + c, z0], [x1 - c, z0], [x1, z0 + c], [x1, z1 - c],
              [x1 - c, z1], [x0 + c, z1], [x0, z1 - c], [x0, z0 + c],
            ];
      const h = d.height[0] + o.rand() * (d.height[1] - d.height[0]);
      let lo = Infinity;
      for (const [x, z] of rect) lo = Math.min(lo, o.height(x, z));
      const y = o.height(cx, cz);
      blocks.block(poly, y, h, d.style, { under: o.under ?? Math.max(1, y - lo + 1.5) });
      occ.markPolygon(rect);
      n++;
      return;
    }
    if (depth >= 2) return;
    // coupe dans la plus grande dimension
    if (x1 - x0 > z1 - z0) {
      if (x1 - x0 < 16) return;
      tryRect(d, x0, z0, cx - 0.01, z1, depth + 1);
      tryRect(d, cx + 0.01, z0, x1, z1, depth + 1);
    } else {
      if (z1 - z0 < 16) return;
      tryRect(d, x0, z0, x1, cz - 0.01, depth + 1);
      tryRect(d, x0, cz + 0.01, x1, z1, depth + 1);
    }
  };
  for (const d of o.districts) {
    const [w, h] = d.cell;
    for (let x = occ.x0 + 4, k = 1; x + w < occ.x1; x += w + d.street, k++) {
      if (k % 4 === 0) yield;
      for (let z = occ.z0 + 4; z + h < occ.z1; z += h + d.street) {
        const cx = x + w / 2;
        const cz = z + h / 2;
        if (o.districts.find((q) => q.test(cx, cz)) === d) tryRect(d, x, z, x + w, z + h, 0);
      }
    }
  }
  return n;
}
