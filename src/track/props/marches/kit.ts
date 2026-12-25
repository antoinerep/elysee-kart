/**
 * Les Marches du pouvoir — outils du décor : palette, primitives posées dans un repère local, brume du bas.
 * Tout finit dans quelques maillages à couleurs de sommets, dessinés avec `track.materials.structure`.
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';

/** Pierre claire, ardoise et or ; jamais le damier blanc et bleu nuit, réservé au bord de la route. */
export const PA = {
  stone: 0xefe3cc,
  stoneShade: 0xd3c3a8,
  stoneDark: 0xab9a86,
  roof: 0x4d6a92,
  roofDark: 0x3b5479,
  gold: 0xf2b632,
  goldDark: 0xc98a1e,
  glass: 0x54749e,
  glow: 0xffe7ae,
  marble: 0xe6e8f0,
  marbleShade: 0xbcc4d8,
  mouth: 0x43304a,
  velvet: 0xa92f45,
  coat: 0x2b2d42,
  glove: 0xffffff,
  wood: 0xa9713f,
  hedge: 0x4f8a5c,
  paper: 0xfbf6e8,
  pigeon: 0x8b93ab,
  pigeonDark: 0x5f6784,
} as const;

const UP = new THREE.Vector3(0, 1, 0);
const geos = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.IcosahedronGeometry(1, 1),
  round: new THREE.SphereGeometry(1, 10, 7),
  dome: new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2),
};
const tubes = new Map<string, THREE.CylinderGeometry>();
/** Tronc de cône : rayon bas 1, rayon haut `k`. */
function tube(k: number, seg: number, open: boolean): THREE.CylinderGeometry {
  const key = `${k.toFixed(2)}:${seg}:${open}`;
  let g = tubes.get(key);
  if (!g) tubes.set(key, (g = new THREE.CylinderGeometry(k, 1, 1, seg, 1, open)));
  return g;
}

export class Kit {
  readonly batch = new GeometryBatch();
  /** Repère courant (monde ← local). */
  readonly at = new THREE.Matrix4();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();

  /** Repère local : pied (x, y, z), regard vers +z tourné de `yaw`, échelle `s`. */
  place(x: number, y: number, z: number, yaw = 0, s = 1): this {
    this.at.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, yaw), new THREE.Vector3(s, s, s));
    return this;
  }

  put(g: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, rx = 0, ry = 0, rz = 0): void {
    this.m.compose(new THREE.Vector3(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)).premultiply(this.at);
    this.batch.add(g, this.m, color);
  }

  /** Boîte : centre en x et z, posée sur `y`. */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, ry = 0): void {
    this.put(geos.box, x, y + sy / 2, z, sx, sy, sz, color, 0, ry);
  }

  /** Tronc de cône posé sur `y`. */
  cyl(x: number, y: number, z: number, r: number, h: number, color: number, k = 1, seg = 8, open = false): void {
    this.put(tube(k, seg, open), x, y + h / 2, z, r, h, r, color);
  }

  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number, smooth = false): void {
    this.put(smooth ? geos.round : geos.ball, x, y, z, rx, ry, rz, color);
  }

  /** Boule lisse (visages, coussins). */
  puff(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number): void {
    this.ball(x, y, z, rx, ry, rz, color, true);
  }

  dome(x: number, y: number, z: number, r: number, h: number, color: number): void {
    this.put(geos.dome, x, y, z, r, h, r, color);
  }

  /** Barre ronde d'un point à l'autre. */
  bar(a: readonly [number, number, number], b: readonly [number, number, number], r: number, color: number, k = 1, seg = 6): void {
    const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const d = q.clone().sub(p);
    const len = d.length();
    this.m.compose(p.add(q).multiplyScalar(0.5), this.q.setFromUnitVectors(UP, d.divideScalar(len)), new THREE.Vector3(r, len, r)).premultiply(this.at);
    this.batch.add(tube(k, seg, false), this.m, color);
  }

  /** Fronton triangulaire : base de largeur `w` à la hauteur `y`. */
  gable(x: number, y: number, z: number, w: number, h: number, d: number, color: number): void {
    const v = (a: number, b: number, c: number): THREE.Vector3 => new THREE.Vector3(x + a, y + b, z + c).applyMatrix4(this.at);
    const n = (a: number, b: number, c: number): THREE.Vector3 => new THREE.Vector3(a, b, c).transformDirection(this.at);
    const c = new THREE.Color(color);
    for (const s of [1, -1]) this.batch.tri(v(-w / 2, 0, (s * d) / 2), v(w / 2, 0, (s * d) / 2), v(0, h, (s * d) / 2), c, n(0, 0, s));
    for (const s of [1, -1]) this.batch.quad(v((s * w) / 2, 0, d / 2), v((s * w) / 2, 0, -d / 2), v(0, h, -d / 2), v(0, h, d / 2), c, n(s * h, w / 2, 0));
  }

  /** Comble à quatre pentes : base `w` × `d`, faîte réduit à la part `k`. */
  roof(x: number, y: number, z: number, w: number, h: number, d: number, k: number, color: number): void {
    const v = (a: number, b: number, c: number): THREE.Vector3 => new THREE.Vector3(x + a, y + b, z + c).applyMatrix4(this.at);
    const n = (a: number, b: number, c: number): THREE.Vector3 => new THREE.Vector3(a, b, c).transformDirection(this.at);
    const c = new THREE.Color(color);
    const [a, b] = [w / 2, d / 2];
    const inset = ((1 - k) * Math.min(w, d)) / 2;
    const [e, f] = [a - inset, b - inset];
    this.batch.quad(v(-a, 0, b), v(a, 0, b), v(e, h, f), v(-e, h, f), c, n(0, 0.3, 1));
    this.batch.quad(v(-a, 0, -b), v(a, 0, -b), v(e, h, -f), v(-e, h, -f), c, n(0, 0.3, -1));
    this.batch.quad(v(a, 0, -b), v(a, 0, b), v(e, h, f), v(e, h, -f), c, n(1, 0.3, 0));
    this.batch.quad(v(-a, 0, -b), v(-a, 0, b), v(-e, h, f), v(-e, h, -f), c, n(-1, 0.3, 0));
    this.batch.quad(v(-e, h, -f), v(e, h, -f), v(e, h, f), v(-e, h, f), c, n(0, 1, 0));
  }

  /** Panneau plat tourné vers +z : fenêtres, portes, ombres peintes. `arch` : haut en demi-cercle. */
  pane(x: number, y: number, z: number, w: number, h: number, color: number, arch = false): void {
    const c = new THREE.Color(color);
    const n = new THREE.Vector3(0, 0, 1).transformDirection(this.at);
    const v = (a: number, b: number): THREE.Vector3 => new THREE.Vector3(x + a, y + b, z).applyMatrix4(this.at);
    const top = arch ? h - w / 2 : h;
    this.batch.quad(v(-w / 2, 0), v(w / 2, 0), v(w / 2, top), v(-w / 2, top), c, n);
    if (arch)
      for (let i = 0; i < 6; i++) {
        const [a, b] = [(i * Math.PI) / 6, ((i + 1) * Math.PI) / 6];
        this.batch.tri(v(0, top), v((w / 2) * Math.cos(a), top + (w / 2) * Math.sin(a)), v((w / 2) * Math.cos(b), top + (w / 2) * Math.sin(b)), c, n);
      }
  }

  /** Vide le lot dans un maillage. */
  mesh(name: string, material: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(this.batch.build(), material);
    mesh.name = name;
    mesh.receiveShadow = false;
    return mesh;
  }
}

const HAZE = new THREE.Color(0xa9c8e6);
/** Fond le bas des maçonneries dans la brume : couleurs de sommets tirées vers celle des nuages de `y1` à `y0`. */
export function sinkInHaze(g: THREE.BufferGeometry, y0: number, y1: number): void {
  const pos = g.getAttribute('position');
  const col = g.getAttribute('color') as THREE.BufferAttribute;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const f = Math.min(0.92, Math.max(0, (y1 - pos.getY(i)) / (y1 - y0)));
    if (f <= 0) continue;
    c.fromBufferAttribute(col, i).lerp(HAZE, f);
    col.setXYZ(i, c.r, c.g, c.b);
  }
}
