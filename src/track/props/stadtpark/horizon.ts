/**
 * Stadtpark : ce qu'on voit au loin. Voûte continue de la forêt au-delà des arbres isolés, ville basse à toits de tuiles
 * tout autour (silhouettes inventées), ciel gris clair à nuages. Le ciel tient en un maillage sans ombre ni brouillard.
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeometryBatch, mulberry32 } from '../../TrackBuilder';
import { Face, UP } from '../caventou/kit';
import { saddle, shell } from './kit';
import { clearing } from './lake';
import { AXIS_END, POOL, STADIUM, toPark } from './layout';
import { OHLS, ULMEN, V, type Site } from './site';

/** Couleur du brouillard, reprise au bas du ciel. */
export const HAZE = 0xd3d9da;
const CANOPY = [0x5a6a34, 0x6a7238, 0x7f7a36, 0x96742f, 0x4f6231, 0x8a5a2c, 0x62703a, 0xa8842f] as const;
/** Côté d'une maille de la voûte (m), début de la forêt continue (m de la piste). */
const CELL = 12.5;
const EDGE = 36;

/** La maille (centre) est-elle de la forêt sans détail ? */
function wooded(t: Site, x: number, z: number): boolean {
  const [s, l] = toPark(x, z);
  if (s > 10 && s < AXIS_END + 10 && Math.abs(l) < 62) return false;
  if (clearing(x, z)) return false;
  if (((x - STADIUM.x) / (STADIUM.rx + 12)) ** 2 + ((z - STADIUM.z) / (STADIUM.rz + 12)) ** 2 < 1) return false;
  if (((x - POOL.x) / (POOL.rx + 12)) ** 2 + ((z - POOL.z) / (POOL.rz + 12)) ** 2 < 1) return false;
  // quartier bâti : profondeur des parcelles derrière chaque rue
  const lat = (a: typeof ULMEN): number => -(x - a.a[0]) * a.d[1] + (z - a.a[1]) * a.d[0];
  if (z < 112 && z > 10 && lat(ULMEN) < 46) return false;
  if (z <= 10 && lat(OHLS) < 34) return false;
  if (x < 60) return false;
  // la rue au nord de l'entrée du parc reste ouverte
  if (z < -120 && x < 165 + (z + 120) * -0.62) return false;
  return t.toTrack(x, z) > EDGE && t.toLane(x, z) > 26;
}

/** Couronnes jointives : une petite pyramide par maille, et un rideau sombre jusqu'au sol en lisière. */
export function canopy(t: Site): void {
  const rnd = mulberry32(904);
  const [x0, z0, nx, nz] = [60, -330, 50, 52];
  const h = Array.from({ length: (nx + 1) * (nz + 1) }, () => [rnd(), rnd(), rnd()] as const);
  const corner = (i: number, j: number): THREE.Vector3 => {
    const r = h[j * (nx + 1) + i];
    return V(x0 + (i + (r[0] - 0.5) * 0.5) * CELL, 8.2 + r[1] * 2.6, z0 + (j + (r[2] - 0.5) * 0.5) * CELL);
  };
  const inside = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < nx && j < nz && wooded(t, x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL);
  const grid = Array.from({ length: nx * nz }, (_, k) => inside(k % nx, Math.floor(k / nx)));
  const on = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < nx && j < nz && grid[j * nx + i];
  const c = new THREE.Color();
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      if (!on(i, j)) continue;
      const q = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
      const top = V(0, 12.6 + rnd() * 3, 0);
      for (const p of q) top.set(top.x + p.x / 4, top.y, top.z + p.z / 4);
      const base = CANOPY[Math.floor(rnd() * CANOPY.length)];
      for (let k = 0; k < 4; k++) {
        c.setHex(base).multiplyScalar([0.82, 1.06, 1, 0.76][k]);
        t.mass.poly([q[k], q[(k + 1) % 4], top], c.getHex(), UP, 'rough');
      }
      const sides = [on(i, j - 1), on(i + 1, j), on(i, j + 1), on(i - 1, j)];
      const out = [V(0, 0, -1), V(1, 0, 0), V(0, 0, 1), V(-1, 0, 0)];
      sides.forEach((next, k) => {
        if (next) return;
        const [a, b] = [q[k], q[(k + 1) % 4]];
        const mid = V((a.x + b.x) / 2, 2.6, (a.z + b.z) / 2).addScaledVector(out[k], 1.4);
        const low = (p: THREE.Vector3): THREE.Vector3 => V(p.x, -0.05, p.z).addScaledVector(out[k], 0.8);
        c.setHex(base).multiplyScalar(0.5);
        t.mass.poly([a, b, mid], c.getHex(), out[k], 'rough');
        t.mass.poly([a, mid, low(a)], 0x343d22, out[k], 'rough');
        t.mass.poly([b, mid, low(b)], 0x39401f, out[k], 'rough');
        t.mass.poly([low(a), low(b), mid], 0x4c5a2c, out[k], 'rough');
      });
    }
}

/** Fourré touffu au bord d'une rue, des buissons jusqu'au sol : deux rangs de part et d'autre de l'abscisse. */
export function thicket(t: Site, s0: number, s1: number, side: 1 | -1, lat = 13): void {
  const n = Math.max(1, Math.round((s1 - s0) / 2.3));
  for (let k = 0; k <= n; k++) {
    const s = s0 + ((s1 - s0) * k) / n;
    for (const [d, r, h] of [[0, 1.3, 1.25], [2.3, 1.8, 2.5], [4.6, 2.3, 3.9]] as const) {
      const p = t.on(s + (t.rand() - 0.5) * 1.6, side * (lat + d + (t.rand() - 0.5) * 0.7));
      if (!t.free(p.x, p.z, 9.6 + r, 7.5)) continue;
      const [ux, uz] = [p.x - ULMEN.a[0], p.z - ULMEN.a[1]];
      const u = ux * ULMEN.d[0] + uz * ULMEN.d[1];
      const l = -ux * ULMEN.d[1] + uz * ULMEN.d[0];
      if (u > 19 && l < 29) continue; // jardins de l'Ulmenstraße
      t.bush(p.x, p.y + h * 0.55, p.z, r, h * (0.62 + t.rand() * 0.16), r, t.pick(d < 2 ? [0x5f7a35, 0x6f8238, 0x7a7a34, 0x8a6a30] : [0x46602c, 0x3d5528, 0x54682f, 0x6a6a2f]), 0);
    }
  }
}

/** Anneau de ville basse autour du parc : blocs à toits de tuiles, rangées de fenêtres, deux clochers. */
export function town(t: Site): void {
  const rnd = mulberry32(77);
  const block = (x: number, z: number, yaw: number, w: number, h: number): void => {
    const f = new Face(t.mass, V(x, 0, z), V(Math.cos(yaw), 0, -Math.sin(yaw)), V(Math.sin(yaw), 0, Math.cos(yaw)));
    const [wall, skin] = ([[0xa0523d, 'brick'], [0xe0d8c6, 'none'], [0x8d4a3a, 'brick'], [0xeceae4, 'none'], [0xb98a6a, 'brick']] as const)[Math.floor(rnd() * 5)];
    shell(f, w, 12, 0, h, wall, skin);
    saddle(f, w, 12, h, 4.2, rnd() < 0.7 ? 0xa04d35 : 0x555b62, wall);
    for (let y = 1.6; y + 1.6 < h; y += 3.1) for (let u = 1.6; u + 1.5 < w; u += 3.4) f.rect(u, u + 1.5, y, y + 1.6, 0.05, 0x66747f);
  };
  // de grands arcs autour du plan, tournés vers le parc
  const [cx, cz] = [265, -15];
  for (let i = 0; i < 62; i++) {
    const a = (i / 62) * Math.PI * 2;
    // à l'ouest, l'anneau passe derrière la place et la Himmelstraße
    const wide = Math.cos(a) < 0 ? 1 - Math.cos(a) * 0.36 : 1;
    const [x, z] = [cx + Math.cos(a) * 425 * wide, cz + Math.sin(a) * 338];
    const yaw = Math.atan2(cx - x, cz - z);
    const w = 26 + rnd() * 12;
    block(x - (Math.cos(yaw) * w) / 2, z + (Math.sin(yaw) * w) / 2, yaw, w, 12 + rnd() * 7);
  }
  // rues à l'ouest, vues dans l'enfilade des carrefours
  for (const [x, z, w, h] of [[-52, -160, 32, 15], [-20, -190, 30, 13], [16, -196, 28, 15], [54, -206, 28, 14], [-30, 178, 32, 14], [14, 186, 28, 13]] as const)
    block(x, z, Math.atan2(30 - x, -15 - z), w, h);
  for (const [x, z, h] of [[-262, -44, 46], [118, 330, 52]] as const) {
    t.box(x, h * 0.32, z, 7, h * 0.64, 7, 0.3, 0x8d4a3a);
    t.mass.add(new THREE.ConeGeometry(5, h * 0.42, 4), new THREE.Matrix4().makeRotationY(0.3 + Math.PI / 4).setPosition(x, h * 0.85, z), 0x6f9a8a);
  }
}

/** Voûte dégradée et bancs de nuages, dessus clair, dessous gris : un seul maillage, sans éclairage. */
export function buildSky(cx: number, cz: number): THREE.Mesh {
  const rnd = mulberry32(5150);
  const b = new GeometryBatch();
  const ico = new THREE.IcosahedronGeometry(1, 1);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const banks = 13;
  for (let i = 0; i < banks; i++) {
    const a = (i / banks) * Math.PI * 2 + rnd() * 0.25;
    const r = 430 + rnd() * 330;
    const size = 34 + rnd() * 34;
    const y = 120 + r * 0.16 + rnd() * 90;
    for (let k = 0; k < 3; k++) {
      const u = (k / 2 - 0.5) * size * 2.6;
      const s = size * (0.7 + 0.55 * Math.sin(((k + 0.5) / 3) * Math.PI)) * (0.85 + rnd() * 0.3);
      q.setFromAxisAngle(UP, -a);
      m.compose(V(Math.cos(a) * r - Math.sin(a) * u, y + s * 0.12, Math.sin(a) * r + Math.cos(a) * u), q, V(s * 0.9, s * 0.24, s * 1.45));
      b.add(ico, m, 0xffffff);
    }
  }
  const clouds = b.build();
  const n = clouds.getAttribute('normal');
  const col = clouds.getAttribute('color');
  const c = new THREE.Color();
  const [light, dark] = [new THREE.Color(0xe6ebee), new THREE.Color(0xbcc6cf)];
  for (let i = 0; i < n.count; i++) {
    c.lerpColors(dark, light, THREE.MathUtils.smoothstep(n.getY(i), -0.9, 0.5));
    col.setXYZ(i, c.r, c.g, c.b);
  }
  // demi-sphère tournée vers l'intérieur, plus bleue au zénith
  const dome = new THREE.SphereGeometry(1000, 24, 8, 0, Math.PI * 2, 0, Math.PI * 0.53).toNonIndexed();
  dome.deleteAttribute('uv');
  const p = dome.getAttribute('position');
  const dc = new Float32Array(p.count * 3);
  const [low, mid, high] = [new THREE.Color(HAZE), new THREE.Color(0xbccad6), new THREE.Color(0x8fabc4)];
  for (let i = 0; i < p.count; i++) {
    const k = Math.max(0, p.getY(i) / 1000);
    c.copy(low).lerp(mid, Math.min(1, k * 3)).lerp(high, THREE.MathUtils.smoothstep(k, 0.3, 1));
    dc.set([c.r, c.g, c.b], i * 3);
  }
  // nuages, puis voûte aux faces retournées
  const join = (name: string, x: ArrayLike<number>, y: ArrayLike<number>): void => {
    const out = new Float32Array(x.length + y.length);
    out.set(x);
    out.set(y, x.length);
    raw.setAttribute(name, new THREE.BufferAttribute(out, 3));
  };
  const raw = new THREE.BufferGeometry();
  const flip = (a: Float32Array): Float32Array => {
    for (let i = 0; i + 8 < a.length; i += 9) for (let k = 0; k < 3; k++) [a[i + 3 + k], a[i + 6 + k]] = [a[i + 6 + k], a[i + 3 + k]];
    return a;
  };
  join('position', clouds.getAttribute('position').array, flip(Float32Array.from(p.array)));
  join('color', col.array, flip(dc));
  const geo = mergeVertices(raw);
  geo.computeBoundingSphere();
  for (const o of [clouds, dome, ico]) o.dispose();
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  mesh.name = 'stadtpark:ciel';
  mesh.position.set(cx, -20, cz);
  return mesh;
}
