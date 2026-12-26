/**
 * Nuit au Lou-vroum — palette et maçonnerie. L'éclairage de chaque salle est peint dans les couleurs de sommets
 * (`lightAt` : teinte de la salle + lampes), route comprise : aucune lumière de plus, et la piste reste lisible.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createToonMaterial } from '../../TrackBuilder';
import { PropKit } from '../hambourg/kit';
import { BLUE, COURT, DITCH, GALLERY, GOLD, HALL, MOAT, PASSAGE, PLAZA, PYRAMID, SALON, STAIRS, type Rect } from './layout';

export { PropKit, filterSteps, recolorTriangles } from '../hambourg/kit';

export const MU = {
  stone: 0xe6d9bd, stoneShade: 0xcdbd9d, stoneDark: 0x9d8d70,
  marble: 0xf3ede0, marbleShade: 0xd5cdbd, marbleDark: 0xa8a090,
  gold: 0xf0b93a, goldPale: 0xffe08a, goldDark: 0xb47c1e,
  red: 0xa8242f, redDark: 0x7c1824, velvet: 0xc62f3a,
  navy: 0x1d3a86, navyDark: 0x142a63, navyLight: 0x2f56b4,
  sage: 0x8fa79a, sageDark: 0x76907f,
  parquet: 0xc98d4e, parquetDark: 0xb37a40,
  slate: 0x4a5a86, slateDark: 0x38466d,
  night: 0x101a3c, nightLight: 0x2c3f7c,
  lamp: 0xffe2a0, lampHot: 0xfff3cf, window: 0xffcf6b, cool: 0xa9d4ff,
  black: 0x1b1d2a, white: 0xffffff, brass: 0xd9a441, wood: 0x7a4a28, woodDark: 0x553019, green: 0x3f8f4f, greenDark: 0x2c6b3c,
} as const;

export const C = (hex: number): THREE.Color => new THREE.Color(hex);
export const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

export type RoomId = 'esplanade' | 'hall' | 'escalier' | 'doree' | 'salon' | 'galerie' | 'bleue' | 'fosse' | 'donjon' | 'cour' | 'passage';
const inside = (r: Rect, x: number, z: number): boolean => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
/** Salle d'un point du plan. Le hall passe sous l'esplanade : seule l'emprise de la pyramide y est ouverte. */
export function roomAt(x: number, z: number): RoomId {
  if (inside(GOLD, x, z)) return 'doree';
  if (inside(STAIRS, x, z)) return 'escalier';
  if (inside(SALON, x, z)) return 'salon';
  if (inside(GALLERY, x, z)) return 'galerie';
  if (inside(BLUE, x, z)) return 'bleue';
  if (inside(DITCH, x, z)) return 'fosse';
  if (inside(MOAT, x, z)) return 'donjon';
  if (inside(COURT, x, z)) return 'cour';
  if (inside(PASSAGE, x, z)) return 'passage';
  if (inside(PYRAMID, x, z) || (inside(HALL, x, z) && z < PLAZA.z0)) return 'hall';
  return 'esplanade';
}

interface Lamp {
  readonly x: number;
  readonly z: number;
  /** Rayon à mi-puissance (m). */
  readonly r: number;
  readonly i: number;
  readonly c: THREE.Color;
}
/** Teinte de fond de chaque salle (multiplie les couleurs) : claire là où l'on roule. */
const AMBIENT: Readonly<Record<RoomId, THREE.Color>> = {
  esplanade: new THREE.Color(0.5, 0.6, 0.98),
  hall: new THREE.Color(0.84, 0.8, 0.72),
  escalier: new THREE.Color(0.74, 0.74, 0.82),
  doree: new THREE.Color(0.86, 0.72, 0.5),
  salon: new THREE.Color(0.78, 0.66, 0.6),
  galerie: new THREE.Color(0.7, 0.74, 0.86),
  bleue: new THREE.Color(0.52, 0.6, 0.95),
  fosse: new THREE.Color(0.5, 0.52, 0.68),
  donjon: new THREE.Color(0.46, 0.5, 0.72),
  cour: new THREE.Color(0.6, 0.72, 0.98),
  passage: new THREE.Color(0.74, 0.66, 0.58),
};
/** « Vernissage » : plein jour par les verrières. Les lampes n'y ajoutent rien. */
const AMBIENT_DAY: Readonly<Record<RoomId, THREE.Color>> = {
  esplanade: new THREE.Color(1, 0.99, 0.95),
  hall: new THREE.Color(1, 0.98, 0.94),
  escalier: new THREE.Color(0.98, 0.98, 1),
  doree: new THREE.Color(1, 0.96, 0.88),
  salon: new THREE.Color(1, 0.96, 0.94),
  galerie: new THREE.Color(1, 0.99, 0.96),
  bleue: new THREE.Color(0.97, 0.99, 1),
  fosse: new THREE.Color(0.95, 0.94, 0.95),
  donjon: new THREE.Color(0.96, 0.95, 0.95),
  cour: new THREE.Color(0.98, 0.99, 1),
  passage: new THREE.Color(1, 0.97, 0.92),
};
let day = false;
/**
 * Construit de jour ou de nuit. À n'entourer que d'un travail d'un seul tenant, jamais d'un `yield` : un autre musée peut
 * se construire entre deux étapes.
 */
export function withLight<T>(isDay: boolean, work: () => T): T {
  const was = day;
  day = isDay;
  try {
    return work();
  } finally {
    day = was;
  }
}
export const isDay = (): boolean => day;
/** Vitres et lueurs, le jour : ciel derrière les verrières, reflets clairs aux fenêtres. */
const DAY_PANE: Readonly<Record<number, number>> = {
  [MU.nightLight]: 0xa9dcf7, [MU.lamp]: 0xdff3ff, [MU.window]: 0xc4e8fb, 0x48629e: 0xb9e6ff, 0x5877c4: 0xb9e6ff, 0x35539c: 0xaee0ff, 0x5a7fd0: 0xcdefff, 0xffd98a: 0xfff3d2, 0xffe0a0: 0xc9ecff,
};
const lamps: Lamp[] = [];
const L = (x: number, z: number, r: number, i: number, c = 0xffd9a0): void => void lamps.push({ x, z, r, i, c: new THREE.Color(c) });
for (const z of [36, 72, 108]) for (const x of [-17, 17]) L(x, z, 9, 0.75);
for (const x of [-64, -40]) L(x, 108, 9, 0.7);
L(0, 10, 16, 0.6);
L(0, -30, 22, 0.3);
for (const x of [60, 90, 125, 165]) L(x, -105, 16, 0.4, 0xffe4b8);
L(198, -105, 14, 0.9, 0xfff2d8);
for (const z of [-60, -36, -12, 12, 36, 58]) L(190, z, 9, 0.5, 0xffd070);
for (const z of [90, 130, 165]) L(172, z, 18, 0.35);
for (let x = -130; x <= 130; x += 29) L(x, 165, 9, 0.5, 0xffe6bd);
L(-160, 58, 13, 1.1, 0xfff0cc);
L(-182, 20, 18, 0.45, 0xffe6bd);
L(-180, 150, 18, 0.5, 0xd6e4ff);
L(-180, 92, 14, 0.4, 0xd6e4ff);
for (const z of [-4, -28]) L(-180, z, 9, 0.6, 0xffa85c);
for (let k = 0; k < 7; k++) {
  const a = Math.PI + (k * Math.PI) / 6;
  L(-150 + 42 * Math.cos(a), -70 + 42 * Math.sin(a), 13, 0.95, 0xffa04f);
}
for (const z of [-24, 14, 52, 80]) L(-120, z, 12, 0.45, 0xe9f0ff);
for (let k = 0; k < 8; k++) L(-150 + 15 * Math.cos((k * Math.PI) / 4), -70 + 15 * Math.sin((k * Math.PI) / 4), 5, 0.6, 0xffa04f);
L(-112, 118, 12, 0.8);
export const LAMPS: ReadonlyArray<Lamp> = lamps;

const _tint = new THREE.Color();
/** Lumière peinte en (x, z) ; objet réutilisé. */
export function lightAt(x: number, z: number, room = roomAt(x, z)): THREE.Color {
  if (day) return _tint.copy(AMBIENT_DAY[room]);
  _tint.copy(AMBIENT[room]);
  for (const l of lamps) {
    const d2 = (x - l.x) ** 2 + (z - l.z) ** 2;
    if (d2 > l.r * l.r * 9) continue;
    const k = l.i / (1 + (d2 / (l.r * l.r)) * 1.4) ** 2;
    _tint.r += l.c.r * k;
    _tint.g += l.c.g * k;
    _tint.b += l.c.b * k;
  }
  return _tint;
}
/** Couleur éclairée, bornée à 1. */
export function lit(c: THREE.Color, x: number, z: number, room?: RoomId, k = 1): THREE.Color {
  const t = lightAt(x, z, room);
  return new THREE.Color(Math.min(1, c.r * t.r * k), Math.min(1, c.g * t.g * k), Math.min(1, c.b * t.b * k));
}

/** Triangles à couleur par sommet (dégradés de lumière). */
export class Shell {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];

  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ca: THREE.Color, cb: THREE.Color, cc: THREE.Color): void {
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    this.col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  }
  /** Quad a-b-c-d (dans l'ordre du contour), face visible du côté de `to`. */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, to: THREE.Vector3, ca: THREE.Color, cb = ca, cc = ca, cd = ca): void {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    if (n.dot(new THREE.Vector3().subVectors(to, a)) >= 0) {
      this.tri(a, b, c, ca, cb, cc);
      this.tri(a, c, d, ca, cc, cd);
    } else {
      this.tri(a, c, b, ca, cc, cb);
      this.tri(a, d, c, ca, cd, cc);
    }
  }
  get empty(): boolean {
    return this.pos.length === 0;
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }
}

/** Ouverture d'un mur : de `a` à `b` (coordonnée du monde le long du mur), du sol jusqu'à `top` (absolu). */
export interface Gap {
  readonly a: number;
  readonly b: number;
  readonly top: number;
}
/** Murs repeints pour le vernissage : salles claires, la salle rouge reste rouge. */
const DAY_WALLS: Readonly<Partial<Record<RoomId, WallLook>>> = {
  hall: { base: 0xd9b98a, body: 0xfbeed3, high: 0xfff8e8, trim: MU.white },
  escalier: { base: MU.marbleShade, body: 0xfaf3e4, high: 0xdcefe6, trim: MU.white },
  salon: { base: 0xffffff, body: 0xd63a4c, high: 0xf0606a, trim: MU.goldPale },
  galerie: { base: 0xffffff, body: 0xbfe3d2, high: 0xe4f5ec, trim: MU.goldPale },
  bleue: { base: 0xffffff, body: 0x8cc7f2, high: 0xcdeafd, trim: MU.goldPale },
  fosse: { base: 0xcdb88e, body: 0xefdfba, high: 0xf7ecd2, trim: 0xe2cfa4 },
  donjon: { base: 0xcdb88e, body: 0xefdfba, high: 0xf7ecd2, trim: 0xe2cfa4 },
  cour: { base: 0xd9ccb2, body: 0xfdf6e6, high: 0xeaf6ff, trim: MU.white },
};
export interface WallLook {
  readonly base: number;
  readonly body: number;
  /** Couleur en haut du mur (dégradé). */
  readonly high: number;
  readonly trim: number;
}

/** Une salle : maçonnerie opaque, lueurs (sans éclairage) et halos additifs, chacune en un maillage. */
export class Room {
  readonly solid = new PropKit();
  readonly shell = new Shell();
  readonly glow = new PropKit();
  readonly halo = new Shell();
  constructor(readonly id: RoomId, readonly rect: Rect) {}

  /** Mur droit le long de x (z constant) ou de z (x constant), vu de l'intérieur de la salle. */
  wall(axis: 'x' | 'z', at: number, from: number, to: number, y0: number, y1: number, look: WallLook, gaps: readonly Gap[] = [], step = 6): void {
    const cx = (this.rect.x0 + this.rect.x1) / 2;
    const cz = (this.rect.z0 + this.rect.z1) / 2;
    const P = (u: number, y: number): THREE.Vector3 => (axis === 'x' ? V(u, y, at) : V(at, y, u));
    const cuts = [from, to, ...gaps.flatMap((g) => [g.a, g.b])].filter((u) => u >= from && u <= to).sort((p, q) => p - q);
    const paint = (day && DAY_WALLS[this.id]) || look;
    const [base, body, high, trim] = [paint.base, paint.body, paint.high, paint.trim].map(C);
    const h = y1 - y0;
    const rows: Array<[number, number, THREE.Color, THREE.Color]> = [
      [y0, y0 + Math.min(1.2, h * 0.12), base, base],
      [y0 + Math.min(1.2, h * 0.12), y0 + h * 0.55, body, body.clone().lerp(high, 0.45)],
      [y0 + h * 0.55, y1 - Math.min(1, h * 0.08), body.clone().lerp(high, 0.45), high],
      [y1 - Math.min(1, h * 0.08), y1, trim, trim],
    ];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const len = cuts[i + 1] - cuts[i];
      if (len < 0.05) continue;
      const mid = (cuts[i] + cuts[i + 1]) / 2;
      const gap = gaps.find((g) => mid > g.a && mid < g.b);
      const n = Math.max(1, Math.round(len / step));
      for (let k = 0; k < n; k++) {
        const u0 = cuts[i] + (len * k) / n;
        const u1 = cuts[i] + (len * (k + 1)) / n;
        const shade = k % 2 ? 0.95 : 1;
        const L0 = axis === 'x' ? lightAt(u0, at + Math.sign(cz - at), this.id).clone() : lightAt(at + Math.sign(cx - at), u0, this.id).clone();
        const L1 = axis === 'x' ? lightAt(u1, at + Math.sign(cz - at), this.id).clone() : lightAt(at + Math.sign(cx - at), u1, this.id).clone();
        const mul = (c: THREE.Color, l: THREE.Color): THREE.Color => new THREE.Color(Math.min(1, c.r * l.r * shade), Math.min(1, c.g * l.g * shade), Math.min(1, c.b * l.b * shade));
        for (const [ya, yb, ca, cb] of rows) {
          const lo = Math.max(ya, gap ? gap.top : -Infinity);
          if (yb - lo < 0.02) continue;
          this.shell.quad(P(u0, lo), P(u1, lo), P(u1, yb), P(u0, yb), axis === 'x' ? V(u0, lo, cz) : V(cx, lo, u0), mul(ca, L0), mul(ca, L1), mul(cb, L1), mul(cb, L0));
        }
      }
      if (gap) this.frame(axis, at, gap, y0, look.trim);
    }
  }

  /** Encadrement d'une ouverture : jambages et linteau, des deux côtés du mur. */
  private frame(axis: 'x' | 'z', at: number, g: Gap, y0: number, color: number): void {
    const box = (u: number, y: number, su: number, sy: number): void => (axis === 'x' ? this.solid.box(u, y, at, su, sy, 1.6, color) : this.solid.box(at, y, u, 1.6, sy, su, color));
    box(g.a - 0.4, y0, 0.9, g.top - y0);
    box(g.b + 0.4, y0, 0.9, g.top - y0);
    box((g.a + g.b) / 2, g.top, g.b - g.a + 2.6, 1);
  }

  /** Sol ou plafond en dalles éclairées ; `skip` : dalle absente (centre). */
  slab(r: Rect, y: number, step: number, colors: readonly number[], opts: { down?: boolean; skip?: (x: number, z: number) => boolean; pattern?: (i: number, j: number, x: number, z: number) => number; k?: number } = {}): void {
    const nx = Math.max(1, Math.round((r.x1 - r.x0) / step));
    const nz = Math.max(1, Math.round((r.z1 - r.z0) / step));
    const pal = colors.map(C);
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const xa = r.x0 + ((r.x1 - r.x0) * i) / nx;
        const xb = r.x0 + ((r.x1 - r.x0) * (i + 1)) / nx;
        const za = r.z0 + ((r.z1 - r.z0) * j) / nz;
        const zb = r.z0 + ((r.z1 - r.z0) * (j + 1)) / nz;
        const mx = (xa + xb) / 2;
        const mz = (za + zb) / 2;
        if (opts.skip?.(mx, mz)) continue;
        const c = pal[(opts.pattern ? opts.pattern(i, j, mx, mz) : i + j) % pal.length];
        const l = (x: number, z: number): THREE.Color => lit(c, x, z, this.id, opts.k ?? 1);
        this.shell.quad(V(xa, y, za), V(xb, y, za), V(xb, y, zb), V(xa, y, zb), V(xa, y + (opts.down ? -1 : 1), za), l(xa, za), l(xb, za), l(xb, zb), l(xa, zb));
      }
  }

  /**
   * Voûte en berceau le long de x ou de z : `mid` axe, `half` demi-largeur, naissance à `y`, flèche `rise`.
   * `color(k, i)` : couleur du pan k (0 à segs − 1) de la travée i ; null = verrière (`glass`, sans éclairage).
   */
  vault(axis: 'x' | 'z', mid: number, half: number, from: number, to: number, y: number, rise: number, bays: number, color: (k: number, i: number) => number | null, glass: number = MU.nightLight, segs = 8): void {
    const P = (k: number, u: number): THREE.Vector3 => {
      const a = Math.PI * (k / segs);
      const w = mid - half * Math.cos(a);
      const h = y + rise * Math.sin(a);
      return axis === 'x' ? V(u, h, w) : V(w, h, u);
    };
    for (let i = 0; i < bays; i++) {
      const u0 = from + ((to - from) * i) / bays;
      const u1 = from + ((to - from) * (i + 1)) / bays;
      const eye = axis === 'x' ? V((u0 + u1) / 2, y - 2, mid) : V(mid, y - 2, (u0 + u1) / 2);
      for (let k = 0; k < segs; k++) {
        const hex = color(k, i);
        const q = [P(k, u0), P(k, u1), P(k + 1, u1), P(k + 1, u0)] as const;
        if (hex === null) {
          const m = q[0].clone().add(q[2]).multiplyScalar(0.5);
          const n = q[1].clone().sub(q[0]).cross(q[3].clone().sub(q[0])).normalize();
          if (n.dot(eye.clone().sub(m)) < 0) n.negate();
          this.pane(m, n, axis === 'x' ? V(1, 0, 0) : V(0, 0, 1), u1 - u0, q[0].distanceTo(q[3]), glass);
          continue;
        }
        const c = C(hex);
        const dim = 0.95 - 0.25 * Math.sin((Math.PI * (k + 0.5)) / segs);
        const l = (p: THREE.Vector3): THREE.Color => lit(c, p.x, p.z, this.id, dim);
        this.shell.quad(q[0], q[1], q[2], q[3], eye, l(q[0]), l(q[1]), l(q[2]), l(q[3]));
      }
    }
  }

  /** Vitre ou panneau lumineux : centre, normale, axe horizontal, dimensions. */
  pane(c: THREE.Vector3, n: THREE.Vector3, u: THREE.Vector3, w: number, h: number, color: number): void {
    const v = new THREE.Vector3().crossVectors(n, u).normalize();
    this.glow.batch.add(PANE, new THREE.Matrix4().makeBasis(u.clone(), v, n.clone()).scale(V(w, h, 1)).setPosition(c), (day && DAY_PANE[color]) || color);
  }

  /** Flaque de lumière au sol (additive : noir au bord). */
  pool(x: number, y: number, z: number, r: number, color: number, k = 0.5): void {
    if (day) return;
    const c = C(color).multiplyScalar(k);
    const off = C(0);
    const m = V(x, y, z);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const b = ((i + 1) / 14) * Math.PI * 2;
      this.halo.tri(m, V(x + r * Math.cos(b), y, z + r * Math.sin(b)), V(x + r * Math.cos(a), y, z + r * Math.sin(a)), c, off, off);
    }
  }

  /** Flaque de soleil tombée d'une verrière, étirée en biais (jour seulement). */
  sun(x: number, y: number, z: number, w: number, d: number, skew: number): void {
    const c = C(0xfff0c8).multiplyScalar(0.16);
    this.halo.quad(V(x - w / 2, y, z - d / 2), V(x + w / 2, y, z - d / 2), V(x + w / 2 + skew, y, z + d / 2), V(x - w / 2 + skew, y, z + d / 2), V(x, y + 4, z), c);
  }

  /** Faisceau vertical en cône ouvert (additif). */
  shaft(x: number, y0: number, z: number, r0: number, y1: number, r1: number, color: number, k = 0.22): void {
    if (day) return;
    const c = C(color).multiplyScalar(k);
    const off = C(0);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const b = ((i + 1) / 10) * Math.PI * 2;
      const p = (r: number, t: number, y: number): THREE.Vector3 => V(x + r * Math.cos(t), y, z + r * Math.sin(t));
      const q = [p(r1, a, y1), p(r1, b, y1), p(r0, b, y0), p(r0, a, y0)] as const;
      this.halo.tri(q[0], q[1], q[2], c, c, off);
      this.halo.tri(q[0], q[2], q[3], c, off, off);
    }
  }

  /** Éclaire les objets posés (couleur unie) comme le reste de la salle. */
  private paint(g: THREE.BufferGeometry): THREE.BufferGeometry {
    const p = g.getAttribute('position');
    const c = g.getAttribute('color');
    for (let i = 0; i < p.count; i++) {
      const l = lightAt(p.getX(i), p.getZ(i), this.id);
      c.setXYZ(i, Math.min(1, c.getX(i) * l.r), Math.min(1, c.getY(i) * l.g), Math.min(1, c.getZ(i) * l.b));
    }
    return g;
  }

  /** Maillages de la salle. */
  build(mats: Mats): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    const parts = [this.solid.batch.isEmpty ? null : this.paint(this.solid.batch.build()), this.shell.empty ? null : this.shell.build()].filter((g): g is THREE.BufferGeometry => g !== null);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, name: string): void => {
      const mesh = new THREE.Mesh(g, m);
      mesh.name = `musee:${name}:${this.id}`;
      out.push(mesh);
    };
    if (parts.length) add(parts.length > 1 ? (mergeGeometries(parts, false) as THREE.BufferGeometry) : parts[0], mats.toon, 'salle');
    if (!this.glow.batch.isEmpty) add(this.glow.batch.build(), mats.glow, 'lueurs');
    if (!this.halo.empty) {
      add(this.halo.build(), mats.halo, 'halos');
      out[out.length - 1].renderOrder = 2;
    }
    if (out[0]) out[0].receiveShadow = true;
    return out;
  }
}
const PANE = new THREE.PlaneGeometry(1, 1);

export interface Mats {
  readonly toon: THREE.MeshToonMaterial;
  readonly glow: THREE.MeshBasicMaterial;
  readonly halo: THREE.MeshBasicMaterial;
}
export function createMats(): Mats {
  return {
    toon: createToonMaterial({ vertexColors: true }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    halo: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
  };
}

/** Repère posé en (x, y, z), tourné de `ry` et agrandi de `s`. */
export function frame(x: number, y: number, z: number, ry = 0, s = 1): THREE.Matrix4 {
  return new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(s, s, s));
}
