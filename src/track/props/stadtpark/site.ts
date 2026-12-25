/** Stadtpark : contexte de pose partagé, axes des rues, gabarit libre autour de la piste et du sentier. */
import * as THREE from 'three';
import type { TrackSpline } from '../../TrackBuilder';
import { Face, Mass, UP, type Skin } from '../caventou/kit';
import type { Spot } from '../caventou/props';
import { gardenPath, lanePath, type P2 } from './layout';

export const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Repère d'une rue : u le long de l'axe, lat à droite. */
export class Axis {
  readonly d: P2;
  readonly len: number;
  constructor(
    readonly a: P2,
    b: P2,
  ) {
    this.len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    this.d = [(b[0] - a[0]) / this.len, (b[1] - a[1]) / this.len];
  }

  at(u: number, lat = 0): P2 {
    return [this.a[0] + this.d[0] * u - this.d[1] * lat, this.a[1] + this.d[1] * u + this.d[0] * lat];
  }

  /** Façade de u0 à u1, à `lat` de l'axe, tournée vers la rue. */
  face(mass: Mass, u0: number, u1: number, lat: number): Face {
    return Face.on(mass, this.at(u0, lat), this.at(u1, lat), this.at(u0, lat > 0 ? lat - 50 : lat + 50));
  }

  /** Lacet d'un objet dont l'avant (+Z) suit la rue. */
  get yaw(): number {
    return Math.atan2(this.d[0], this.d[1]);
  }
}

/** Ohlsdorfer Straße (tronçon fermé, de la fourche au carrefour), Ulmenstraße vers le nord, Himmelstraße vers l'ouest. */
export const OHLS = new Axis([3, 17], [45, -68]);
export const ULMEN = new Axis([30.5, 109], [3, 17]);
export const HIMMEL = new Axis([45, -68], [-107, -59.4]);
/** Boucle ouest, dans le sens de la course : Ohlsdorfer Straße vers le sud-ouest, bord de la place, allée, cour, passage. */
export const SOUTH = new Axis([-8, 32], [-117, 134.6]);
export const PLACE = new Axis([-117, 134.6], [-225, 146]);
export const ALLEY = new Axis([-225, 146], [-204, 97]);
export const LANE = new Axis([-204, 97], [-187, 13]);
export const COURT = new Axis([-187, 13], [-107, 7]);
export const PASS = new Axis([-107, 7], [-107, -59.4]);
/** Le bas de l'Ohlsdorfer Straße repris vers le nord-est : les façades gardent leurs abscisses, comptées depuis la fourche. */
export const LOWER = new Axis(SOUTH.at(-7), SOUTH.at(-107));

export interface Blob {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  color: number;
}

export class Site {
  /** Maçonnerie en cours : `quarter` remplace `mass` pendant la pose de la boucle ouest. */
  mass = new Mass();
  readonly quarter = new Mass();
  readonly paint = new Mass();
  readonly cars: Spot[] = [];
  readonly lamps: Spot[] = [];
  readonly trees: Spot[] = [];
  readonly wood: Spot[] = [];
  readonly shrubs: Spot[] = [];
  readonly benches: Spot[] = [];
  readonly blobs: Blob[] = [];
  readonly people: { x: number; y: number; z: number; yaw: number }[] = [];
  readonly lanes = [lanePath(), gardenPath()];
  private readonly p = new THREE.Vector3();
  private readonly t = new THREE.Vector3();
  private readonly r = new THREE.Vector3();

  constructor(
    readonly spline: TrackSpline,
    public rand: () => number,
    /** Course d'anciennes : le Linnering est laissé au paddock, pas de fourgon moderne. */
    readonly vintage = false,
  ) {}

  pick<T>(a: readonly T[]): T {
    return a[Math.floor(this.rand() * a.length)];
  }

  /** Abscisse de la piste au plus près d'un point. */
  sAt(p: P2): number {
    const s = this.spline;
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < s.n; i++) {
      const d = (s.px[i] - p[0]) ** 2 + (s.pz[i] - p[1]) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best * s.ds;
  }

  /** Point à l'abscisse s, décalé de `lat` à droite ; y = hauteur de la piste. */
  on(s: number, lat: number, dy = 0): THREE.Vector3 {
    this.spline.frameAt(s, this.p, this.t, this.r);
    return V(this.p.x + this.r.x * lat, this.p.y + dy, this.p.z + this.r.z * lat);
  }

  /** Lacet du sens de la course à l'abscisse s. */
  yawAt(s: number): number {
    this.spline.frameAt(s, this.p, this.t, this.r);
    return Math.atan2(this.t.x, this.t.z);
  }

  toTrack(x: number, z: number): number {
    const s = this.spline;
    let best = Infinity;
    for (let i = 0; i < s.n; i += 4) best = Math.min(best, (s.px[i] - x) ** 2 + (s.pz[i] - z) ** 2);
    return Math.sqrt(best);
  }

  toLane(x: number, z: number): number {
    let best = Infinity;
    for (const lane of this.lanes) for (let i = 0; i + 1 < lane.length; i++) {
      const [a, b] = [lane[i], lane[i + 1]];
      const ex = b[0] - a[0];
      const ez = b[1] - a[1];
      const f = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez)));
      best = Math.min(best, Math.hypot(a[0] + ex * f - x, a[1] + ez * f - z));
    }
    return best;
  }

  free(x: number, z: number, track = 8.6, lane = 5.4): boolean {
    return this.toTrack(x, z) >= track && this.toLane(x, z) >= lane;
  }

  /** Bande le long de la piste, `y` au-dessus d'elle. */
  strip(s0: number, s1: number, lat0: number, lat1: number, y: number, color: number, skin: Skin = 'none', m: Mass = this.mass, step = 4): void {
    const n = Math.max(1, Math.round((s1 - s0) / step));
    for (let i = 0; i < n; i++) {
      const a = s0 + ((s1 - s0) * i) / n;
      const b = s0 + ((s1 - s0) * (i + 1)) / n;
      m.poly([this.on(a, lat0, y), this.on(b, lat0, y), this.on(b, lat1, y), this.on(a, lat1, y)], color, UP, skin);
    }
  }

  /** Prisme sur un contour convexe. */
  prism(poly: ReadonlyArray<P2>, y0: number, y1: number, color: number, skin: Skin = 'none', top = color, topSkin: Skin = 'none'): void {
    let cx = 0;
    let cz = 0;
    for (const [x, z] of poly) {
      cx += x / poly.length;
      cz += z / poly.length;
    }
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      this.mass.poly([V(a[0], y0, a[1]), V(b[0], y0, b[1]), V(b[0], y1, b[1]), V(a[0], y1, a[1])], color, V((a[0] + b[0]) / 2 - cx, 0, (a[1] + b[1]) / 2 - cz), skin);
    });
    this.mass.poly(poly.map(([x, z]) => V(x, y1, z)), top, UP, topSkin);
  }

  /** Aplat au sol. */
  flat(poly: ReadonlyArray<P2>, y: number, color: number, m: Mass = this.mass, skin: Skin = 'rough'): void {
    m.poly(poly.map(([x, z]) => V(x, y, z)), color, UP, skin);
  }

  disc(x: number, z: number, rx: number, rz: number, y: number, color: number, skin: Skin = 'rough', n = 20): void {
    this.flat(Array.from({ length: n }, (_, i) => [x + rx * Math.cos((i * 2 * Math.PI) / n), z + rz * Math.sin((i * 2 * Math.PI) / n)] as const), y, color, this.mass, skin);
  }

  /** Boule de feuillage écrasée ; les plus simples (`detail` 0) sont des instances d'une même boule. */
  bush(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number, detail = 1): void {
    if (!detail) return void this.blobs.push({ x, y, z, rx, ry, rz, color });
    this.mass.add(bumpy(detail, x), new THREE.Matrix4().makeScale(rx, ry, rz).setPosition(x, y, z), color);
  }

  /** Touffe de brins : triangles fins dressés, vus des deux côtés. */
  tuft(x: number, z: number, r: number, h: number, n: number, colors: readonly number[], y0 = 0): void {
    const rnd = this.rand;
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.283;
      const d = Math.sqrt(rnd()) * r;
      const base = V(x + d * Math.cos(a), y0, z + d * Math.sin(a));
      const yaw = rnd() * 6.283;
      const w = h * (0.12 + rnd() * 0.12);
      const s = V(Math.cos(yaw) * w, 0, Math.sin(yaw) * w);
      const tip = V(base.x + Math.cos(a) * h * 0.3 * rnd(), y0 + h * (0.6 + rnd() * 0.5), base.z + Math.sin(a) * h * 0.3 * rnd());
      const f = V(-s.z, 0.02, s.x);
      const col = this.pick(colors);
      const pts = [base.clone().sub(s), base.clone().add(s), tip];
      this.mass.poly(pts, col, f);
      this.mass.poly(pts, col, f.negate());
    }
  }

  box(x: number, y: number, z: number, w: number, h: number, l: number, yaw: number, color: number): void {
    this.mass.add(new THREE.BoxGeometry(w, h, l), new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z), color);
  }

  /** Personnage immobile, seulement hors de la piste. */
  person(x: number, z: number, yaw: number, y = 0): void {
    if (this.free(x, z, 9)) this.people.push({ x, y, z, yaw });
  }
}

/** Icosaèdre bosselé, normales lissées par sommet. */
export function bumpy(detail: number, seed: number, amount = 0.28): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = 1 - amount / 2 + amount * Math.abs(Math.sin(p.getX(i) * 9.1 + p.getY(i) * 7.3 + p.getZ(i) * 5.7 + seed));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}
