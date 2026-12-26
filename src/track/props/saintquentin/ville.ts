/** Saint-Quentin : contexte de pose partagé. Gabarits libres (piste, raccourci, rues voisines, places) et emprises déjà bâties. */
import * as THREE from 'three';
import type { TrackSpline } from '../../TrackBuilder';
import { Face, Mass, UP, type Skin } from '../caventou/kit';
import { lanePath, LANE, ROUNDABOUTS, tAt, WALL_HALF_WIDTH, type P2 } from './layout';
import { BACK_STREETS, CROSS_STREETS } from './rues';

export interface Spot {
  x: number;
  z: number;
  yaw?: number;
  s?: number;
  y?: number;
  color?: number;
}

/** Bâtiment à poser : largeur de façade et dessin (façade tournée vers la rue, origine à son bout gauche). */
export interface Lot {
  w: number;
  depth?: number;
  build(f: Face): void;
}

/** Distances minimales d'un bâtiment à l'axe de la piste et à celui du raccourci (m). */
export const CLEAR_TRACK = 8.6;
export const CLEAR_LANE = LANE.half + 1;
/** Demi-largeur de façade à façade des rues voisines. */
export const CROSS_HALF = 6;
/** Rayon dégagé autour d'un rond-point : l'anneau, son trottoir, puis les façades. */
export const PLAZA = 24;

const segDist = (x: number, z: number, a: P2, b: P2): number => {
  const [ex, ez] = [b[0] - a[0], b[1] - a[1]];
  const f = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(a[0] + ex * f - x, a[1] + ez * f - z);
};
export const toPath = (x: number, z: number, path: readonly P2[]): number => {
  let d = Infinity;
  for (let i = 0; i + 1 < path.length; i++) d = Math.min(d, segDist(x, z, path[i], path[i + 1]));
  return d;
};

export const inside = (x: number, z: number, poly: readonly P2[]): boolean => {
  let on = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i], poly[j]];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) on = !on;
  }
  return on;
};

/** Deux polygones convexes se recouvrent-ils de plus de `slack` (m) ? */
function overlap(a: readonly P2[], b: readonly P2[], slack: number): boolean {
  for (const [p, q] of [[a, b], [b, a]] as const)
    for (let i = 0; i < p.length; i++) {
      const [u, v] = [p[i], p[(i + 1) % p.length]];
      const l = Math.hypot(v[0] - u[0], v[1] - u[1]);
      if (l < 1e-3) continue;
      const [nx, nz] = [(v[1] - u[1]) / l, (u[0] - v[0]) / l];
      const on = (r: readonly P2[]): number[] => r.map(([x, z]) => x * nx + z * nz);
      const [s, t] = [on(p), on(q)];
      if (Math.min(Math.max(...s), Math.max(...t)) - Math.max(Math.min(...s), Math.min(...t)) < slack) return false;
    }
  return true;
}

export class Ville {
  readonly mass = new Mass();
  readonly paint = new Mass();
  /** Sols sous la chaussée : reçoivent les ombres, n'en projettent pas. */
  readonly soil = new Mass();
  readonly cars: Spot[] = [];
  readonly lamps: Spot[] = [];
  readonly trees: Spot[] = [];
  readonly pines: Spot[] = [];
  readonly people: { x: number; z: number; yaw: number }[] = [];
  /** Les premiers personnages sont ceux du chantier. */
  workers = 0;
  readonly lane = lanePath();
  /** Emprises bâties. */
  readonly built: { poly: readonly P2[]; x: number; z: number; r: number }[] = [];
  /** Zones sans maison : parvis, jardins, parking. */
  readonly open: (readonly P2[])[] = [];
  /** Façade du grand hangar (la crotte se pose dessus). */
  hangar: Face | null = null;
  /** Grands platanes du parc, lampadaires verts anciens. */
  readonly planes: Spot[] = [];
  readonly lanterns: Spot[] = [];

  constructor(
    readonly spline: TrackSpline,
    readonly rand: () => number,
  ) {}

  toTrack(x: number, z: number): number {
    const s = this.spline;
    let best = Infinity;
    for (let i = 0; i < s.n; i += 3) best = Math.min(best, (s.px[i] - x) ** 2 + (s.pz[i] - z) ** 2);
    return Math.sqrt(best);
  }

  /** Point à `lat` de l'axe (droite +), abscisse `s`. */
  at(s: number, lat: number): P2 {
    const q = this.spline;
    const i = ((Math.round(s / q.ds) % q.n) + q.n) % q.n;
    return [q.px[i] - q.tz[i] * lat, q.pz[i] + q.tx[i] * lat];
  }
  atY(s: number, lat: number, y: number): [number, number, number] {
    const [x, z] = this.at(s, lat);
    return [x, y, z];
  }
  /** Lacet du sens de la course. */
  yaw(s: number): number {
    const q = this.spline;
    const i = ((Math.round(s / q.ds) % q.n) + q.n) % q.n;
    return Math.atan2(q.tx[i], q.tz[i]);
  }
  /** Abscisse du point de la piste le plus proche. */
  s(p: P2): number {
    return tAt(p) * this.spline.length;
  }

  /** Emprise d'une façade de largeur `w` et de profondeur `d`. */
  quad(f: Face, w: number, d: number): P2[] {
    return [f.p(0, 0), f.p(w, 0), f.p(w, 0, -d), f.p(0, 0, -d)].map((p) => [p.x, p.z] as const);
  }

  /** L'emprise est-elle libre ? `cross` : écart exigé avec les rues voisines. */
  free(poly: readonly P2[], cross = CROSS_HALF, track = CLEAR_TRACK, slack = 0.25): boolean {
    let cx = 0;
    let cz = 0;
    for (const [x, z] of poly) {
      cx += x / poly.length;
      cz += z / poly.length;
    }
    const r = Math.max(...poly.map(([x, z]) => Math.hypot(x - cx, z - cz)));
    for (const b of this.built) if (Math.hypot(b.x - cx, b.z - cz) < b.r + r && overlap(poly, b.poly, slack)) return false;
    const pts: P2[] = [[cx, cz]];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const k = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
      for (let j = 0; j < k; j++) pts.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
    });
    for (const [x, z] of pts) {
      if (this.toTrack(x, z) < track || toPath(x, z, this.lane) < CLEAR_LANE) return false;
      for (const c of Object.values(ROUNDABOUTS)) if (Math.hypot(x - c.at[0], z - c.at[1]) < PLAZA - 0.3) return false;
      for (const o of this.open) if (inside(x, z, o)) return false;
      if (cross > 0) for (const t of CROSS_STREETS) if (toPath(x, z, t.pts) < cross) return false;
      if (cross > 0) for (const t of BACK_STREETS) if (toPath(x, z, t.pts) < cross - 0.8) return false;
    }
    return true;
  }

  claim(poly: readonly P2[]): void {
    let x = 0;
    let z = 0;
    for (const p of poly) {
      x += p[0] / poly.length;
      z += p[1] / poly.length;
    }
    this.built.push({ poly, x, z, r: Math.max(...poly.map((p) => Math.hypot(p[0] - x, p[1] - z))) });
  }

  /** Façade posée le long de la piste, du côté `side` (−1 gauche, 1 droite), entre les abscisses `s` et environ `s + w`. */
  along(s: number, side: 1 | -1, lat: number, w: number): Face {
    const a = this.at(s, side * lat);
    let s1 = s + w * 0.6;
    let b = this.at(s1, side * lat);
    while (Math.hypot(b[0] - a[0], b[1] - a[1]) < w && s1 < s + w * 3) b = this.at((s1 += 0.4), side * lat);
    return Face.on(this.mass, a, b, this.at((s + s1) / 2, 0));
  }

  /** Pose un bâtiment repère à l'abscisse `s` (son milieu), ou au plus près : jusqu'à `reach` m avant ou après. */
  landmark(name: string, s: number, side: 1 | -1, lat: number, lot: Lot, reach = 26): Face {
    for (let k = 0; k <= reach * 2; k++)
      for (const depth of [lot.depth ?? 9, 6.5, 4.5]) {
        const at = s - lot.w / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2);
        const f = this.along(at, side, lat, lot.w);
        const q = this.quad(f, lot.w, depth);
        if (!this.free(q)) continue;
        this.claim(q);
        lot.build(f);
        return f;
      }
    throw new Error(`Saint-Quentin : pas de place pour « ${name} »`);
  }

  /** Remplit un côté de la piste, de `s0` à `s1`, de bâtiments mitoyens. */
  fill(s0: number, s1: number, side: 1 | -1, lat: number, next: (w: number | null) => Lot): void {
    let s = s0;
    while (s < s1 - 3) {
      const lot = next(null);
      let done = false;
      for (const [w, d] of [[lot.w, lot.depth ?? 9], [lot.w, 6], [lot.w * 0.8, 5], [Math.max(4.2, lot.w * 0.62), 3.6]] as const) {
        const f = this.along(s, side, lat, w);
        const q = this.quad(f, w, d);
        if (!this.free(q)) continue;
        this.claim(q);
        (w === lot.w && d === (lot.depth ?? 9) ? lot : { ...next(w), depth: d }).build(f);
        // la suivante commence au bout de celle-ci
        const end = f.p(w, 0);
        const lim = s + w * 3;
        let best = Infinity;
        for (let q2 = s; q2 < lim; q2 += 0.3) {
          const p = this.at(q2, side * lat);
          const e = Math.hypot(p[0] - end.x, p[1] - end.z);
          if (e < best) [best, s] = [e, q2];
        }
        done = true;
        break;
      }
      if (!done) s += 0.7;
    }
  }

  /** Sol à plat. Sous le niveau de la chaussée il va dans `soil` : la peinture, décalée vers l'œil, couvrirait la route. */
  flat(poly: readonly P2[], y: number, color: number, m: Mass = y < 0 ? this.soil : this.paint, skin: Skin = 'rough'): void {
    m.poly(poly.map(([x, z]) => new THREE.Vector3(x, y, z)), color, UP, skin);
  }

  disc(x: number, z: number, r: number, y: number, color: number, m?: Mass, k = 28): void {
    this.flat(Array.from({ length: k }, (_, i) => [x + r * Math.cos((i * 2 * Math.PI) / k), z + r * Math.sin((i * 2 * Math.PI) / k)] as const), y, color, m);
  }

  /** Fond des objets peu nombreux dans la maçonnerie : aucun appel de dessin de plus. */
  bake(geo: THREE.BufferGeometry, spots: ReadonlyArray<Spot>): void {
    for (const o of spots) this.mass.addColored(geo, new THREE.Matrix4().makeRotationY(o.yaw ?? 0).scale(new THREE.Vector3().setScalar(o.s ?? 1)).setPosition(o.x, o.y ?? 0, o.z));
    geo.dispose();
  }

  box(x: number, y: number, z: number, w: number, h: number, l: number, yaw: number, color: number): void {
    this.mass.add(new THREE.BoxGeometry(w, h, l), new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z), color);
  }

  bush(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number, detail = 0): void {
    this.mass.add(new THREE.IcosahedronGeometry(1, detail), new THREE.Matrix4().makeScale(rx, ry, rz).setPosition(x, y, z), color);
  }

  /** Prisme convexe sur un contour quelconque, dessus compris. */
  prism(poly: readonly P2[], y0: number, y1: number, color: number, skin: Skin = 'none', top = color): void {
    const cx = poly.reduce((a, p) => a + p[0] / poly.length, 0);
    const cz = poly.reduce((a, p) => a + p[1] / poly.length, 0);
    const pt = (p: P2, y: number): THREE.Vector3 => new THREE.Vector3(p[0], y, p[1]);
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      this.mass.poly([pt(a, y0), pt(b, y0), pt(b, y1), pt(a, y1)], color, new THREE.Vector3((a[0] + b[0]) / 2 - cx, 0, (a[1] + b[1]) / 2 - cz), skin);
    });
    this.mass.poly(poly.map((p) => pt(p, y1)), top, UP);
  }
}

/** Limite de la piste (milieu du mur bas), point par point, là où `keep` l'accepte. */
export function wallRuns(t: Ville, keep: (x: number, z: number, nx: number, nz: number) => boolean, lat = WALL_HALF_WIDTH + 0.25): P2[][] {
  const s = t.spline;
  const step = Math.max(1, Math.round(1 / s.ds));
  const runs: P2[][] = [];
  for (const side of [-1, 1]) {
    let run: P2[] = [];
    for (let i = 0; i <= s.n; i += step) {
      const k = i % s.n;
      const [nx, nz] = [-s.tz[k] * side, s.tx[k] * side];
      const [x, z] = [s.px[k] + nx * lat, s.pz[k] + nz * lat];
      if (keep(x, z, nx, nz)) run.push([x, z]);
      else {
        if (run.length > 2) runs.push(run);
        run = [];
      }
    }
    if (run.length > 2) runs.push(run);
  }
  return runs;
}

