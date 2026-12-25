/**
 * Stadtpark : le tissu réel autour de la course, d'après `survey.ts` : immeubles du second rang extrudés sur leur vraie
 * emprise, rues hors course (fermées par une barrière, seul élément ajouté) et sentiers du parc.
 */
import * as THREE from 'three';
import { UP, type Skin } from '../caventou/kit';
import { WHITE } from './kit';
import type { P2 } from './layout';
import { BLOCKS, EXTRA, PATHS, ROADS } from './survey';
import { V, type Site } from './site';
import type { Steps } from '../../../core/steps';

const pairs = (a: readonly number[], from: number): P2[] => Array.from({ length: (a.length - from) / 2 }, (_, i) => [a[from + i * 2], a[from + i * 2 + 1]] as const);
export const ROAD_LINES: readonly { half: number; line: P2[] }[] = ROADS.map((r) => ({ half: r[0], line: pairs(r, 1) }));
export const PATH_LINES: readonly P2[][] = PATHS.map((r) => pairs(r, 0));

/** Distance d'un point à une ligne brisée. */
export function toLine(line: readonly P2[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]];
    const [ex, ez] = [b[0] - a[0], b[1] - a[1]];
    const f = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)));
    best = Math.min(best, Math.hypot(a[0] + ex * f - x, a[1] + ez * f - z));
  }
  return best;
}
/** Le point est-il sur une rue ou un sentier hors course ? */
export const onRoad = (x: number, z: number, margin = 0.6): boolean => ROAD_LINES.some((r) => toLine(r.line, x, z) < r.half + margin);
export const onPath = (x: number, z: number, margin = 1.6): boolean => PATH_LINES.some((l) => toLine(l, x, z) < 1.3 + margin);

const RINGS = BLOCKS.map((b) => pairs(b, 3));
const ADDED = EXTRA.map((b) => pairs(b, 3));
/** Le point est-il dans un immeuble du second rang (ou à moins de `margin` m de son cadre) ? `added` : seulement les ajouts. */
export function inBlock(x: number, z: number, margin = 3, added = false): boolean {
  return (added ? ADDED : RINGS).some((r) => {
    let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [a, b] of r) [x0, x1, z0, z1] = [Math.min(x0, a), Math.max(x1, a), Math.min(z0, b), Math.max(z1, b)];
    return x > x0 - margin && x < x1 + margin && z > z0 - margin && z < z1 + margin;
  });
}

const BRICK = [0x9a4a38, 0x8d4a3a, 0xa65a45, 0x74402f] as const;
const PLASTER = [0xe3dac6, 0xeceae4, 0xd9d2c4, 0xe6e2d8, 0xc9beae, 0xddd3bf] as const;

function ribbon(t: Site, line: readonly P2[], half: number, y: number, color: number, skin: Skin): void {
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nx, nz] = [(-(b[1] - a[1]) / l) * half, ((b[0] - a[0]) / l) * half];
    const [ex, ez] = [((b[0] - a[0]) / l) * half * 0.4, ((b[1] - a[1]) / l) * half * 0.4];
    t.flat([[a[0] + nx - ex, a[1] + nz - ez], [b[0] + nx + ex, b[1] + nz + ez], [b[0] - nx + ex, b[1] - nz + ez], [a[0] - nx - ex, a[1] - nz - ez]], y + (i % 2) * 0.004, color, t.mass, skin);
  }
}

export function* buildFabric(t: Site): Steps<void> {
  for (const { half, line } of ROAD_LINES) {
    ribbon(t, line, half + 2.6, 0.0, 0x9a948a, 'chevron');
    ribbon(t, line, half, 0.02, 0x676a6e, 'rough');
    // barrière de course à la bouche de la rue
    for (const [p, q] of [[line[0], line[1]], [line[line.length - 1], line[line.length - 2]]] as const) {
      const d = t.toTrack(p[0], p[1]);
      if (d > 10.5) continue;
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const k = Math.max(0, 10.6 - d) + 0.6;
      const yaw = Math.atan2(q[0] - p[0], q[1] - p[1]);
      const [cx, cz] = [p[0] + ((q[0] - p[0]) / l) * k, p[1] + ((q[1] - p[1]) / l) * k];
      const n = Math.round(half * 2);
      for (let i = 0; i < n; i++) {
        const o = i - n / 2 + 0.5;
        const [x, z] = [cx + Math.cos(yaw) * o, cz - Math.sin(yaw) * o];
        if (!t.free(x, z, 8.6, 6)) continue;
        for (const y of [0.55, 0.98]) t.box(x, y, z, 1, 0.26, 0.08, yaw, (i + (y > 0.6 ? 1 : 0)) % 2 ? WHITE : 0xc8352e);
        if (i % 3 === 1) t.box(x, 0.55, z, 0.1, 1.1, 0.12, yaw, 0x8b9094);
      }
    }
  }
  for (const line of PATH_LINES) ribbon(t, line, 1.3, 0.025, 0xa98f7a, 'rough');
  yield;
  [...BLOCKS, ...EXTRA].forEach((b, i) => extrude(t, b, i));
  yield;
}

/** Murs relevés sur les vues aériennes, dans l'ordre des dizaines : blanc, crème, grège, brique rouge, brique brune, ocre, gris sombre. */
const WALLS = [WHITE, 0xe6decb, 0xcbc2b2, 0x9a4a38, 0x74473a, 0xd9c79c, 0x67686c] as const;
/** Toits, dans l'ordre des unités ; les quatre premiers sont des terrasses, les autres des combles. */
const ROOFS = [0x6d5f57, 0x54565c, 0x8a8a88, 0xc4c6c6, 0xa24a3c, 0xc7643f, 0x50565f, 0x6e4a44, 0x86bfa6] as const;

/** Contour rentré de `d` m ; null si une arête disparaît ou se retourne. */
function inset(ring: readonly P2[], d: number): P2[] | null {
  const n = ring.length;
  const dir = ring.map(([x, z], k) => {
    const [c, e] = ring[(k + 1) % n];
    const l = Math.hypot(c - x, e - z) || 1;
    return [(c - x) / l, (e - z) / l] as const;
  });
  const res = ring.map(([x, z], k): P2 => {
    const [p, q] = [dir[(k + n - 1) % n], dir[k]];
    const [mx, mz] = [-p[1] - q[1], p[0] + q[0]];
    const f = (2 * d) / Math.max(0.5, mx * mx + mz * mz);
    return [x + mx * f, z + mz * f];
  });
  return res.every(([x, z], k) => {
    const [c, e] = res[(k + 1) % n];
    return (c - x) * dir[k][0] + (e - z) * dir[k][1] > 0.05;
  }) ? res : null;
}

/** Immeuble du second rang : murs sur l'emprise réelle, rangées de fenêtres, toit d'après les vues aériennes. */
function extrude(t: Site, b: readonly number[], i: number): void {
  const [lv, rl, style] = b;
  // points confondus ou alignés retirés : ils gêneraient le retrait du toit
  const ring = pairs(b, 3).filter(([x, z], k, all) => {
    const [p, q] = [all[(k + all.length - 1) % all.length], all[(k + 1) % all.length]];
    return Math.abs((x - p[0]) * (q[1] - z) - (z - p[1]) * (q[0] - x)) > 0.02 * Math.hypot(q[0] - p[0], q[1] - p[1]);
  });
  let pts = ring.map(([x, z]) => new THREE.Vector2(x, z));
  if (THREE.ShapeUtils.area(pts) < 0) {
    pts.reverse();
    ring.reverse();
  }
  const m = t.mass;
  if (!lv) return t.flat(ring, 0.03, 0xb39c7c, m, 'rough'); // terrain nu
  const known = style >= 10; // sinon : hors des vues aériennes, teintes de quartier
  const isBrick = known ? style >= 40 && style < 60 : style === 1 || i % 5 < 2;
  const wall = known ? WALLS[Math.floor(style / 10) - 1] : isBrick ? BRICK[i % BRICK.length] : PLASTER[i % PLASTER.length];
  const kind = style % 10;
  const pitched = known ? kind > 3 : rl > 0;
  const tiles = known ? ROOFS[kind] : rl ? [0x8a4f3a, 0x4a4f57, 0x9c4a34, 0x555b62][i % 4] : 0x8d8981;
  const H = 0.6 + lv * 3;
  const glass = isBrick ? 0x8496a2 : 0x5f6d78;
  const near = known && ring.some(([x, z]) => t.toTrack(x, z) < 26);
  const dormers = known && kind === 4 && lv > 4;
  for (let k = 0; k < ring.length; k++) {
    const [a, c] = [ring[k], ring[(k + 1) % ring.length]];
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (l < 0.3) continue;
    const [dx, dz] = [(c[0] - a[0]) / l, (c[1] - a[1]) / l];
    const n = V(dz, 0, -dx);
    const at = (u: number, y: number, w = 0): THREE.Vector3 => V(a[0] + dx * u + n.x * w, y, a[1] + dz * u + n.z * w);
    m.poly([at(0, 0), at(l, 0), at(l, H), at(0, H)], wall, n, isBrick ? 'brick' : 'none');
    if (l < (near ? 2.4 : 4)) continue;
    const q = Math.max(1, Math.round(l / 3.1));
    for (let j = 0; j < lv; j++) for (let e = 0; e < q; e++) {
      const u = ((e + 0.5) * l) / q - 0.75;
      if (near) m.poly([at(u - 0.12, 1.38 + j * 3, 0.03), at(u + 1.62, 1.38 + j * 3, 0.03), at(u + 1.62, 3.32 + j * 3, 0.03), at(u - 0.12, 3.32 + j * 3, 0.03)], WHITE, n);
      m.poly([at(u, 1.5 + j * 3, 0.05), at(u + 1.5, 1.5 + j * 3, 0.05), at(u + 1.5, 3.2 + j * 3, 0.05), at(u, 3.2 + j * 3, 0.05)], (e + j) % 4 ? glass : 0x8796a3, n);
    }
    if (dormers && l > 6) for (let e = 0; e < Math.round(l / 3.6); e++) {
      const u = ((e + 0.5) * l) / Math.round(l / 3.6) - 0.7;
      m.poly([at(u, H + 0.5, -0.5), at(u + 1.4, H + 0.5, -0.5), at(u + 1.4, H + 2, -0.5), at(u, H + 2, -0.5)], WHITE, n);
      m.poly([at(u, H + 2, -0.5), at(u + 1.4, H + 2, -0.5), at(u + 1.4, H + 2, -2.4), at(u, H + 2, -2.4)], WHITE, UP);
      for (const [v, s] of [[u, -1], [u + 1.4, 1]] as const) m.poly([at(v, H + 0.5, -0.5), at(v, H + 2, -0.5), at(v, H + 2, -2.4)], WHITE, V(dx * s, 0, dz * s));
    }
  }
  const cap = (r: readonly P2[], y: number, c: number): void => {
    pts = r.map(([x, z]) => new THREE.Vector2(x, z));
    for (const f of THREE.ShapeUtils.triangulateShape(pts, [])) m.poly(f.map((k) => V(pts[k].x, y, pts[k].y)), c, UP);
  };
  /** Versants ou rebord, du contour `r` (hauteur y0) au contour rentré `s` (hauteur y1). */
  const skirt = (r: readonly P2[], s: readonly P2[], y0: number, y1: number, c: number, skin: Skin): void => r.forEach((p, k) => {
    const e = (k + 1) % r.length;
    m.poly([V(p[0], y0, p[1]), V(r[e][0], y0, r[e][1]), V(s[e][0], y1, s[e][1]), V(s[k][0], y1, s[k][1])], c, V(r[e][1] - p[1], Math.hypot(r[e][0] - p[0], r[e][1] - p[1]), p[0] - r[e][0]), skin);
  });
  if (!pitched) {
    const r = known && (kind === 0 || kind === 1) ? inset(ring, 0.5) : null;
    if (r) skirt(ring, r, H, H - 0.05, wall, 'none');
    return cap(r ?? ring, r ? H - 0.05 : H, tiles);
  }
  if (ring.length === 4) {
    // deux pans, faîte dans la longueur, pignons maçonnés
    const len = (k: number): number => Math.hypot(ring[(k + 1) % 4][0] - ring[k][0], ring[(k + 1) % 4][1] - ring[k][1]);
    const o = len(0) + len(2) > len(1) + len(3) ? 0 : 1;
    const c = [0, 1, 2, 3].map((k) => ring[(k + o) % 4]);
    const y = H + Math.min(3.2, 0.32 * Math.min(len(1 - o), len(3 - o)) + 0.4);
    const [p, q] = [[1, 2], [3, 0]].map(([g, h]) => V((c[g][0] + c[h][0]) / 2, y, (c[g][1] + c[h][1]) / 2));
    const v = c.map(([x, z]) => V(x, H, z));
    const out = (g: number, h: number): THREE.Vector3 => V(c[h][1] - c[g][1], 0, c[g][0] - c[h][0]).normalize();
    m.poly([v[0], v[1], p, q], tiles, out(0, 1).add(UP), 'tile');
    m.poly([v[2], v[3], q, p], tiles, out(2, 3).add(UP), 'tile');
    m.poly([v[1], v[2], p], wall, out(1, 2), isBrick ? 'brick' : 'none');
    m.poly([v[3], v[0], q], wall, out(3, 0), isBrick ? 'brick' : 'none');
    return;
  }
  for (const d of [3.4, 2.4, 1.5, 0.8, 0.4]) {
    const r = inset(ring, d);
    if (!r) continue;
    skirt(ring, r, H, H + 2.5, tiles, 'tile');
    return cap(r, H + 2.5, tiles);
  }
  cap(ring, H, tiles);
}
