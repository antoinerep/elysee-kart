/**
 * Stadtpark : le tissu réel autour de la course, d'après `survey.ts` : immeubles du second rang extrudés sur leur vraie
 * emprise, rues hors course (fermées par une barrière, seul élément ajouté) et sentiers du parc.
 */
import * as THREE from 'three';
import { UP, type Skin } from '../caventou/kit';
import { WHITE } from './kit';
import type { P2 } from './layout';
import { BLOCKS, PATHS, ROADS } from './survey';
import { V, type Site } from './site';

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
/** Le point est-il dans un immeuble du second rang (ou à moins de `margin` m de son cadre) ? */
export function inBlock(x: number, z: number, margin = 3): boolean {
  return RINGS.some((r) => {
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

export function buildFabric(t: Site): void {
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
  BLOCKS.forEach((b, i) => extrude(t, b, i));
}

/** Immeuble du second rang : murs sur l'emprise réelle, rangées de fenêtres, comble plus sombre. */
function extrude(t: Site, b: readonly number[], i: number): void {
  const [lv, rl, brick] = b;
  const ring = pairs(b, 3);
  const pts = ring.map(([x, z]) => new THREE.Vector2(x, z));
  if (THREE.ShapeUtils.area(pts) < 0) {
    pts.reverse();
    ring.reverse();
  }
  const isBrick = brick || i % 5 < 2;
  const wall = isBrick ? BRICK[i % BRICK.length] : PLASTER[i % PLASTER.length];
  const H = 0.6 + lv * 3;
  const top = rl ? H + 2.6 : H;
  const tiles = rl ? [0x8a4f3a, 0x4a4f57, 0x9c4a34, 0x555b62][i % 4] : 0x8d8981;
  const m = t.mass;
  for (let k = 0; k < ring.length; k++) {
    const [a, c] = [ring[k], ring[(k + 1) % ring.length]];
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (l < 0.3) continue;
    const [dx, dz] = [(c[0] - a[0]) / l, (c[1] - a[1]) / l];
    const n = V(dz, 0, -dx);
    const at = (u: number, y: number, w = 0): THREE.Vector3 => V(a[0] + dx * u + n.x * w, y, a[1] + dz * u + n.z * w);
    m.poly([at(0, 0), at(l, 0), at(l, H), at(0, H)], wall, n, isBrick ? 'brick' : 'none');
    if (rl) m.poly([at(0, H), at(l, H), at(l, top), at(0, top)], tiles, n, 'tile');
    if (l < 4) continue;
    const q = Math.max(1, Math.round(l / 3.1));
    for (let j = 0; j < lv; j++) for (let e = 0; e < q; e++) {
      const u = ((e + 0.5) * l) / q - 0.75;
      m.poly([at(u, 1.5 + j * 3, 0.05), at(u + 1.5, 1.5 + j * 3, 0.05), at(u + 1.5, 3.2 + j * 3, 0.05), at(u, 3.2 + j * 3, 0.05)], (e + j) % 4 ? 0x66747f : 0x8796a3, n);
    }
  }
  for (const f of THREE.ShapeUtils.triangulateShape(pts, [])) m.poly(f.map((k) => V(pts[k].x, top, pts[k].y)), tiles, UP);
}
