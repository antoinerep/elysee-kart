/**
 * Le Grand Stade — palette, éclairage peint et maçonnerie. La lumière de chaque zone (projecteurs de la pelouse, couleurs
 * de la boîte à spectacles, lampadaires du parvis) est peinte dans les couleurs de sommets : aucune lumière de plus.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createToonMaterial } from '../../TrackBuilder';
import { PropKit } from '../hambourg/kit';
import { bowlDistance, LID, TIER, zoneAt, type Zone } from './layout';

export { PropKit, filterSteps } from '../hambourg/kit';

/** Couleurs des deux clubs inventés : Pantoufles (violet et menthe), Moustaches (orange et bleu canard). */
export const ST = {
  violet: 0x8a4fe0, violetDark: 0x5b2fa3, mint: 0x7df0c0, mintDark: 0x3fb98c,
  orange: 0xff8a2b, orangeDark: 0xc95f12, teal: 0x18a3b8, tealDark: 0x0f6f84,
  grass: 0x4fbf4a, grassDark: 0x3da43f, line: 0xffffff,
  concrete: 0xc9cbd8, concreteDark: 0x9a9db0, concreteDeep: 0x6d708a, steel: 0xdfe4f0, steelDark: 0x7d86a6,
  night: 0x141c44, nightLight: 0x2b3a80, black: 0x1a1c2c, white: 0xffffff,
  lamp: 0xffe6a8, lampHot: 0xfff6da, cool: 0xcfe6ff, yellow: 0xffd23c, red: 0xe5404a, pink: 0xff6fb5,
  fry: 0xffc93f, fryDark: 0xe8a322, wood: 0x9a6238,
} as const;
export const CLUBS: ReadonlyArray<readonly [number, number]> = [[ST.violet, ST.mint], [ST.orange, ST.teal]];

export const C = (hex: number): THREE.Color => new THREE.Color(hex);
export const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

interface Lamp {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
  readonly i: number;
  readonly c: THREE.Color;
}
const lamps: Lamp[] = [];
const L = (x: number, y: number, z: number, r: number, i: number, c: number): void => void lamps.push({ x, y, z, r, i, c: new THREE.Color(c) });
/** Lampadaires du parvis (posés par `outside.ts`). */
export const LAMPPOSTS: ReadonlyArray<readonly [number, number]> = [[25, 200], [55, 200], [25, 232], [56, 236], [24, 262], [-62, 200], [-14, 214], [-14, 250], [-62, 256], [-32, 290], [-86, 300], [-90, 340], [-62, 386], [-24, 387], [14, 357], [44, 387], [88, 378], [106, 340], [74, 340], [70, 306], [98, 298], [44, 318]];
for (const [x, z] of LAMPPOSTS) L(x, 4, z, 15, 0.8, 0xffdca4);
for (const x of [40, -48]) L(x, 4, 184, 18, 0.7, 0xfff0d0);
const PARTY = [0xff5fc0, 0x4fd8ff, 0xffa53a, 0x9a6bff];
[[-20, -20], [22, -30], [52, -10], [-20, -70], [22, -58], [56, -84], [0, -104], [40, -106]].forEach(([x, z], i) => L(x, -6, z, 17, 0.75, PARTY[i % 4]));

const AMBIENT: Readonly<Record<Zone, THREE.Color>> = {
  parvis: new THREE.Color(0.56, 0.6, 0.98),
  tunnel: new THREE.Color(0.95, 0.86, 0.74),
  pelouse: new THREE.Color(1, 1, 1),
  echarpe: new THREE.Color(1, 1, 1),
  tribune: new THREE.Color(0.86, 0.88, 1),
  boite: new THREE.Color(0.6, 0.52, 0.86),
};
const _tint = new THREE.Color();
/** Lumière peinte en un point ; objet réutilisé. */
export function lightAt(x: number, y: number, z: number, zone?: Zone): THREE.Color {
  let k = zone ?? zoneAt(x, z);
  if (!zone && k === 'boite' && y > -0.7 && x <= LID.x1) k = 'pelouse';
  if (!zone && k === 'tunnel' && y > 8.5) k = bowlDistance(x, z) > TIER.facade - 1 ? 'parvis' : 'tribune';
  _tint.copy(AMBIENT[k]);
  if (k === 'boite' || k === 'parvis')
    for (const l of lamps) {
      if ((l.y < 0) !== (k === 'boite')) continue;
      const d2 = (x - l.x) ** 2 + (z - l.z) ** 2 + (y - l.y) ** 2;
      if (d2 > l.r * l.r * 9) continue;
      const w = l.i / (1 + (d2 / (l.r * l.r)) * 1.4) ** 2;
      _tint.r += l.c.r * w;
      _tint.g += l.c.g * w;
      _tint.b += l.c.b * w;
    }
  return _tint;
}

/** Triangles à couleur par sommet. */
export class Shell {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ca: THREE.Color, cb = ca, cc = ca): void {
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    this.col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  }
  /** Quad a-b-c-d (ordre du contour), face visible du côté de `to`. */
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

const PANE = new THREE.PlaneGeometry(1, 1);

/** Un morceau de décor : objets et maçonnerie opaques, lueurs sans éclairage, halos additifs ; un maillage chacun. */
export class Part {
  readonly solid = new PropKit();
  readonly shell = new Shell();
  readonly glow = new PropKit();
  readonly halo = new Shell();
  constructor(readonly name: string, private readonly zone?: Zone) {}

  /** Mur vertical de (ax, az) à (bx, bz), visible depuis `to` (x, z), en dégradé ; `y0b`, `y1b` : hauteurs au second bout. */
  wall(ax: number, az: number, bx: number, bz: number, y0: number, y1: number, to: readonly [number, number], low: number, high = low, y0b = y0, y1b = y1): void {
    const [l, h] = [C(low), C(high)];
    this.shell.quad(V(ax, y0, az), V(bx, y0b, bz), V(bx, y1b, bz), V(ax, y1, az), V(to[0], y0, to[1]), l, l, h, h);
  }
  /** Rectangle horizontal, vu du dessus (ou du dessous). */
  flat(x0: number, x1: number, z0: number, z1: number, y: number, color: number, down = false): void {
    this.shell.quad(V(x0, y, z0), V(x1, y, z0), V(x1, y, z1), V(x0, y, z1), V(x0, y + (down ? -1 : 1), z0), C(color));
  }
  /** Panneau lumineux : centre, normale, axe horizontal, dimensions. */
  pane(c: THREE.Vector3, n: THREE.Vector3, u: THREE.Vector3, w: number, h: number, color: number): void {
    const v = new THREE.Vector3().crossVectors(n, u).normalize();
    this.glow.batch.add(PANE, new THREE.Matrix4().makeBasis(u.clone(), v, n.clone()).scale(V(w, h, 1)).setPosition(c), color);
  }
  /** Flaque de lumière au sol (additive). */
  pool(x: number, y: number, z: number, r: number, color: number, k = 0.4): void {
    const c = C(color).multiplyScalar(k);
    const off = C(0);
    const m = V(x, y, z);
    for (let i = 0; i < 12; i++) {
      const [a, b] = [(i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2];
      this.halo.tri(m, V(x + r * Math.cos(b), y, z + r * Math.sin(b)), V(x + r * Math.cos(a), y, z + r * Math.sin(a)), c, off, off);
    }
  }

  build(mats: Mats): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    const parts = [this.solid.batch.isEmpty ? null : this.solid.batch.build(), this.shell.empty ? null : this.shell.build()].filter((g): g is THREE.BufferGeometry => g !== null);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, kind: string): void => {
      const mesh = new THREE.Mesh(g, m);
      mesh.name = `stade:${kind}:${this.name}`;
      mesh.userData.bankAware = true;
      out.push(mesh);
    };
    if (parts.length) {
      const g = parts.length > 1 ? (mergeGeometries(parts, false) as THREE.BufferGeometry) : parts[0];
      const p = g.getAttribute('position');
      const c = g.getAttribute('color');
      for (let i = 0; i < p.count; i++) {
        const l = lightAt(p.getX(i), p.getY(i), p.getZ(i), this.zone);
        c.setXYZ(i, Math.min(1, c.getX(i) * l.r), Math.min(1, c.getY(i) * l.g), Math.min(1, c.getZ(i) * l.b));
      }
      add(g, mats.toon, 'bati');
      out[0].receiveShadow = true;
    }
    if (!this.glow.batch.isEmpty) add(this.glow.batch.build(), mats.glow, 'lueurs');
    if (!this.halo.empty) {
      add(this.halo.build(), mats.halo, 'halos');
      out[out.length - 1].renderOrder = 2;
    }
    return out;
  }
}

/** D'où l'on voit : le dedans du stade est masqué depuis le parvis (façade pleine), et l'inverse. Vue haute : tout. */
export type Side = 'dedans' | 'dehors';
export function seenFrom(side: Side, camera: THREE.Camera): boolean {
  const { y, z } = camera.position;
  return y > 34 || (side === 'dedans' ? z < 222 : z > 100);
}
/** N'envoie un maillage à la carte graphique que s'il peut être vu. */
export function onlyFrom(mesh: THREE.Mesh, side: Side): void {
  mesh.onBeforeRender = (_r, _s, camera, geometry) => geometry.setDrawRange(0, seenFrom(side, camera) ? Infinity : 0);
}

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

/** Personnage drôle et lisible de loin, ≈ 3 m une fois agrandi : arbitre, serveur, jardinier. */
export function person(k: PropKit, m: THREE.Matrix4, look: { shirt: number; shirt2?: number; pants: number; skin?: number; hat?: number }): void {
  const skin = look.skin ?? 0xf0c49a;
  for (const s of [-1, 1]) {
    k.box(s * 0.2, 0, 0, 0.27, 0.9, 0.3, look.pants, 0, m);
    k.box(s * 0.2, 0, 0.1, 0.3, 0.16, 0.5, ST.black, 0, m);
  }
  k.box(0, 0.85, 0, 0.95, 0.95, 0.55, look.shirt, 0, m);
  if (look.shirt2 !== undefined) for (const x of [-0.24, 0.24]) k.box(x, 0.84, 0, 0.18, 0.97, 0.57, look.shirt2, 0, m);
  k.prim('dome', 0, 2.05, 0, 0.36, 0.38, 0.36, skin, 0, m);
  k.prim('dome', 0, 2.06, 0, 0.36, 0.3, 0.36, skin, 0, m, Math.PI);
  for (const s of [-1, 1]) k.box(s * 0.13, 2.08, 0.32, 0.08, 0.1, 0.06, ST.black, 0, m);
  if (look.hat !== undefined) k.cyl(0, 2.25, 0, 0.38, 0.24, look.hat, m);
}
