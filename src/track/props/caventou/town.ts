/** Caventou : contexte de pose partagé, axes des rues, gabarit libre autour de la piste et du raccourci. */
import * as THREE from 'three';
import { mulberry32, type TrackSpline } from '../../TrackBuilder';
import { Face, Mass, PAL, UP, type Skin } from './kit';
import { house, randomHouse, type HouseSpec } from './houses';
import { ars, ARS_LAT, lanePath, NODES, RAIL, type P2 } from './layout';
import type { Spot } from './props';
import { Signs } from './signs';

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
    return Face.on(mass, this.at(u0, lat), this.at(u1, lat), this.at(u0, 0));
  }

  /** Coordonnées (u, lat) d'un point du plan. */
  of(x: number, z: number): P2 {
    return [(x - this.a[0]) * this.d[0] + (z - this.a[1]) * this.d[1], -(x - this.a[0]) * this.d[1] + (z - this.a[1]) * this.d[0]];
  }

  /** Lacet d'un objet dont l'avant (+Z) suit la rue. */
  get yaw(): number {
    return Math.atan2(this.d[0], this.d[1]);
  }
}

export const STREET = {
  caventou: new Axis(NODES.cavAbe, NODES.cavBer),
  berthelotW: new Axis(NODES.cavBer, NODES.leBer),
  berthelotE: new Axis(NODES.leBer, NODES.miBer),
  michel: new Axis(NODES.miBer, NODES.miAbe),
  abelard: new Axis(NODES.cavAbe, NODES.miAbe),
  leFort: new Axis(NODES.leBer, NODES.leAbe),
  /** Rue Berthelot, de l'église au parking de la barre. */
  berthelotFar: new Axis(NODES.miBer, NODES.arBer),
  /** Rue d'Arsonval, vers le nord : la barre à gauche (lat < 0), l'école à droite. */
  arsonval: new Axis(ars(0, 0), ars(157, 0)),
  /** Même rue, repère décalé vers l'est : la piste y est à lat = 2, l'école et son trottoir au-delà. */
  ecole: new Axis(ars(0, ARS_LAT - 2), ars(157, ARS_LAT - 2)),
  spriet: new Axis(NODES.spBer, NODES.spAbe),
  /** Voie ferrée, partie droite, vers l'ouest : le quartier est à gauche (lat < 0), les serres à droite. */
  rail: new Axis(RAIL[5], RAIL[7]),
};

/** Distances minimales d'un bâtiment à l'axe de la piste et à celui du raccourci (m). */
export const CLEAR_TRACK = 8.4;
export const CLEAR_LANE = 5.1;

export class Town {
  readonly mass = new Mass();
  readonly paint = new Mass();
  readonly signs = new Signs();
  readonly cars: Spot[] = [];
  readonly bollards: Spot[] = [];
  readonly lamps: Spot[] = [];
  readonly planes: Spot[] = [];
  readonly conifers: Spot[] = [];
  /** Arbres feuillus (talus, parking, résidence). */
  readonly trees: Spot[] = [];
  readonly people: { x: number; z: number; yaw: number }[] = [];
  readonly lane = lanePath();

  constructor(
    readonly spline: TrackSpline,
    public rand: () => number,
  ) {}

  /** Pose avec un tirage à part, puis avance le tirage commun de `draws` : le reste du quartier ne bouge pas. */
  apart(draws: number, seed: number, build: () => void): void {
    const common = this.rand;
    this.rand = mulberry32(seed);
    build();
    this.rand = common;
    for (let i = 0; i < draws; i++) common();
  }

  toTrack(x: number, z: number): number {
    const s = this.spline;
    let best = Infinity;
    for (let i = 0; i < s.n; i += 4) best = Math.min(best, (s.px[i] - x) ** 2 + (s.pz[i] - z) ** 2);
    return Math.sqrt(best);
  }

  toLane(x: number, z: number): number {
    let best = Infinity;
    for (let i = 0; i + 1 < this.lane.length; i++) {
      const [a, b] = [this.lane[i], this.lane[i + 1]];
      const ex = b[0] - a[0];
      const ez = b[1] - a[1];
      const f = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez)));
      best = Math.min(best, Math.hypot(a[0] + ex * f - x, a[1] + ez * f - z));
    }
    return best;
  }

  free(x: number, z: number, track = CLEAR_TRACK, lane = CLEAR_LANE): boolean {
    return this.toTrack(x, z) >= track && this.toLane(x, z) >= lane;
  }

  /** L'emprise [u, u+w] × [−d, 0] de la façade est-elle dégagée ? */
  fits(f: Face, u: number, w: number, d: number): boolean {
    for (const a of [0, 0.5, 1]) for (const b of [0, 0.5, 1]) {
      const p = f.p(u + w * a, 0, -d * b);
      if (!this.free(p.x, p.z)) return false;
    }
    return true;
  }

  /** Rangée de maisons mitoyennes de 4,9 à 6,4 m. */
  row(ax: Axis, lat: number, u0: number, u1: number, o: { tall?: number; style?: (i: number) => Partial<HouseSpec>; depth?: number } = {}): void {
    const f = ax.face(this.mass, u0, u1, lat);
    const L = u1 - u0;
    let u = 0;
    let i = 0;
    let prev = false;
    while (L - u > 4.2) {
      let w = 4.9 + this.rand() * 1.5;
      if (L - u - w < 4.4) w = Math.min(7, L - u);
      const depth = o.depth ?? 8.5;
      if (!this.fits(f, u, w, depth)) {
        u += 0.8;
        prev = false;
        continue;
      }
      const s = { ...randomHouse(this.rand, w, o.tall ?? 0.12), depth, ...o.style?.(i) };
      if (!prev) s.sideWindows = [false, false];
      house(f.at(u), s);
      u += w;
      i++;
      prev = true;
    }
  }

  /** Prisme sur un contour quelconque. */
  prism(poly: ReadonlyArray<P2>, y0: number, y1: number, color: number, skin: Skin = 'none', top: number = PAL.darkGrey): void {
    let cx = 0;
    let cz = 0;
    for (const [x, z] of poly) {
      cx += x / poly.length;
      cz += z / poly.length;
    }
    const pt = (p: P2, y: number): THREE.Vector3 => new THREE.Vector3(p[0], y, p[1]);
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const out = new THREE.Vector3((a[0] + b[0]) / 2 - cx, 0, (a[1] + b[1]) / 2 - cz);
      this.mass.poly([pt(a, y0), pt(b, y0), pt(b, y1), pt(a, y1)], color, out, skin);
    });
    this.mass.poly(poly.map((p) => pt(p, y1)), top, UP);
  }

  /** Aplat au sol. */
  flat(poly: ReadonlyArray<P2>, y: number, color: number, m: Mass = this.paint, rough = true): void {
    m.poly(poly.map(([x, z]) => new THREE.Vector3(x, y, z)), color, UP, rough ? 'rough' : 'none');
  }

  disc(x: number, z: number, rx: number, rz: number, y: number, color: number): void {
    this.flat(Array.from({ length: 20 }, (_, i) => [x + rx * Math.cos((i * Math.PI) / 10), z + rz * Math.sin((i * Math.PI) / 10)] as const), y, color);
  }

  /** Rectangle peint dans le repère d'une rue. */
  mark(ax: Axis, u0: number, u1: number, la: number, lb: number, color: number = PAL.paint, y = 0.04): void {
    this.flat([ax.at(u0, la), ax.at(u1, la), ax.at(u1, lb), ax.at(u0, lb)], y, color, this.paint, false);
  }

  zebra(ax: Axis, u: number, half = 5.4): void {
    for (let l = -half + 0.3; l < half - 0.3; l += 1.15) this.mark(ax, u, u + 3, l, l + 0.55);
  }

  /** Boule de feuillage écrasée. */
  bush(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number, detail = 1): void {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const k = 0.86 + 0.28 * Math.abs(Math.sin(p.getX(i) * 9.1 + p.getY(i) * 7.3 + p.getZ(i) * 5.7 + x));
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    this.mass.add(g, new THREE.Matrix4().makeScale(rx, ry, rz).setPosition(x, y, z), color);
  }

  /** Touffe de feuilles : triangles fins dressés, vus des deux côtés. */
  tuft(x: number, z: number, r: number, h: number, n: number, colors: readonly number[], y0 = 0): void {
    const rnd = this.rand;
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.283;
      const d = Math.sqrt(rnd()) * r;
      const c = new THREE.Vector3(x + d * Math.cos(a), y0 + rnd() * h * 0.45, z + d * Math.sin(a));
      const yaw = rnd() * 6.283;
      const w = h * (0.13 + rnd() * 0.12);
      const s = new THREE.Vector3(Math.cos(yaw) * w, 0, Math.sin(yaw) * w);
      const tip = new THREE.Vector3(c.x + Math.cos(a) * h * 0.3 * rnd(), c.y + h * (0.45 + rnd() * 0.45), c.z + Math.sin(a) * h * 0.3 * rnd());
      const f = new THREE.Vector3(-s.z, 0.02, s.x);
      const col = colors[Math.floor(rnd() * colors.length)];
      const pts = [c.clone().sub(s), c.clone().add(s), tip];
      this.mass.poly(pts, col, f);
      this.mass.poly(pts, col, f.negate());
    }
  }

  /** Fond des objets peu nombreux (identiques, sans échelle) dans la maçonnerie. */
  bake(geo: THREE.BufferGeometry, spots: ReadonlyArray<Spot>): void {
    for (const o of spots) this.mass.addColored(geo, new THREE.Matrix4().makeRotationY(o.yaw ?? 0).scale(new THREE.Vector3().setScalar(o.s ?? 1)).setPosition(o.x, o.y ?? 0, o.z));
    geo.dispose();
  }

  box(x: number, y: number, z: number, w: number, h: number, l: number, yaw: number, color: number): void {
    this.mass.add(new THREE.BoxGeometry(w, h, l), new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z), color);
  }

  /** Poubelle à roulettes. */
  bin(x: number, z: number, yaw: number, lid: number): void {
    this.box(x, 0.55, z, 0.55, 0.95, 0.65, yaw, 0x3b3f45);
    this.box(x, 1.06, z, 0.6, 0.08, 0.72, yaw, lid);
  }
}
