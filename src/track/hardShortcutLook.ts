/**
 * Habillage des raccourcis fous (DESIGN §7.0.2) : ligne claire, matière du piège ou fosse creusée dans le sol, bornes et
 * panneau jaune et noir, sans texte ; barrières aux deux bouts quand le raccourci est fermé. Un seul maillage affiché à
 * la fois, dans le matériau des murs du circuit.
 */
import * as THREE from 'three';
import type { TrackData } from '../core/types';
import * as T from '../physics/tuning';
import { GeometryBatch, type BuiltTrack } from './TrackBuilder';
import { carveWalls } from './shortcutHints';
import type { HardInstall } from './hardShortcut';

export type HardTheme = 'chambre' | 'berlin' | 'lyon';

interface Look {
  shoulder: number;
  matter: number;
  shine: number;
  line: number;
  mark: number;
}

const LOOKS: Record<HardTheme, Look> = {
  chambre: { shoulder: 0xf2e3c2, matter: 0x57c93a, shine: 0xa6f07a, line: 0xf3c74e, mark: 0x3a2f20 },
  berlin: { shoulder: 0x8d7a4e, matter: 0x4d4a2c, shine: 0x5f97a6, line: 0xe08a34, mark: 0xb5541d },
  lyon: { shoulder: 0xc7a878, matter: 0x6b4a32, shine: 0xc9b98f, line: 0xe2b45c, mark: 0x8a5a2a },
};
const YELLOW = 0xf6c51a;
const BLACK = 0x1d1e22;
const RED = 0xd8303a;
const WHITE = 0xf6f3ea;
const UP = new THREE.Vector3(0, 1, 0);
/** Distance (m) du panneau avant l'entrée. */
const SIGN_BEFORE = 40;

/** Pose tout ce qui se voit. À appeler avant la fusion des murs ; la fosse se creuse après (`digHardPit`). */
export function dressHardShortcut(track: TrackData, inst: HardInstall, theme: HardTheme): void {
  const { hard, corridor } = inst;
  const look = LOOKS[theme];
  const { spline, materials } = track as BuiltTrack;
  const L = track.length;
  const hw = hard.halfWidth;
  const len = hard.length;
  const box = new THREE.BoxGeometry(1, 1, 1);
  const ball = new THREE.IcosahedronGeometry(1, 1);
  const gem = new THREE.IcosahedronGeometry(1, 0);
  const disc = new THREE.CircleGeometry(1, 7).rotateX(-Math.PI / 2);
  const cone = new THREE.ConeGeometry(1, 1, 8);
  const open = new GeometryBatch();
  const shut = new GeometryBatch();
  const P = (u: number, v: number, y: number): THREE.Vector3 => {
    const p = corridor.pointAt(u, v, new THREE.Vector3());
    // Aux deux bouts, la bande épouse la chaussée et son trottoir (virage relevé).
    if (Math.abs(spline.lateralOf(p.x, p.z)) < track.wallHalfWidth + 0.5) p.y = Math.max(p.y, corridor.baseSample(p.x, p.z)?.height ?? p.y);
    p.y += y;
    return p;
  };
  /** Part du couloir hors de la chaussée. */
  const offRoad = (u: number, v: number): boolean => {
    const p = P(u, v, 0);
    return Math.abs(spline.lateralOf(p.x, p.z)) > track.roadHalfWidth;
  };
  const yawAt = (u: number): number => {
    const a = P(Math.max(0, u - 1), 0, 0);
    const b = P(Math.min(len, u + 1), 0, 0);
    return Math.atan2(b.x - a.x, b.z - a.z);
  };
  const place = (p: THREE.Vector3, yaw: number, sx: number, sy: number, sz: number, roll = 0): THREE.Matrix4 =>
    new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, roll, 'YXZ')), new THREE.Vector3(sx, sy, sz));
  const strip = (u0: number, u1: number, v0: (u: number) => number, v1: (u: number) => number, y: (u: number) => number, color: number, step = 2): void => {
    const c = new THREE.Color(color);
    const n = Math.max(1, Math.ceil((u1 - u0) / step));
    for (let i = 0; i < n; i++) {
      const a = u0 + ((u1 - u0) * i) / n;
      const b = u0 + ((u1 - u0) * (i + 1)) / n;
      open.quad(P(a, v0(a), y(a)), P(b, v0(b), y(b)), P(b, v1(b), y(b)), P(a, v1(a), y(a)), c, UP);
    }
  };
  const flat = (y: number) => (): number => y;
  const half = T.HARD_LINE_HALF;
  const [f0, f1] = [hard.failFrom, hard.failTo];

  // --- Sol du couloir, sauf au-dessus du vide
  const hole = hard.kind === 'hole';
  for (const [a, b] of hole ? [[0, f0], [f1, len]] : [[0, len]]) {
    const c = new THREE.Color(look.shoulder);
    const w = (hw + 0.4) / 5;
    // Fin près des deux bouts (la bande s'arrête au bord de la chaussée), large ailleurs.
    for (let u = a; u < b - 0.01; ) {
      const near = u < 14 || u > len - 17;
      const q = Math.min(b, u + (near ? 1.5 : 4));
      const wide = near ? 1 : 10;
      for (let k = -5; k < 5; k += wide)
        if (!near || offRoad((u + q) / 2, (k + 0.5) * w)) open.quad(P(u, k * w, 0.04), P(q, k * w, 0.04), P(q, (k + wide) * w, 0.04), P(u, (k + wide) * w, 0.04), c, UP);
      u = q;
    }
  }

  if (hole) {
    // Tremplin de planches, fosse, sacs de sable
    const u0 = f0 - T.HARD_RAMP_LENGTH;
    const rise = (u: number): number => 0.07 + (T.HARD_RAMP_HEIGHT * (u - u0)) / T.HARD_RAMP_LENGTH;
    for (let k = 0; k < 5; k++) strip(u0 + k, u0 + k + 1, flat(-half), flat(half), rise, k % 2 ? look.line : look.mark, 1);
    for (const s of [-half, half]) open.quad(P(u0, s, 0), P(f0, s, 0), P(f0, s, rise(f0)), P(u0, s, rise(u0)), new THREE.Color(YELLOW), P(u0, s * 2, 0).sub(P(u0, 0, 0)));
    strip(1, u0, flat(-half), flat(half), flat(0.08), look.line);
    const D = -T.HARD_HOLE_DEPTH;
    const earth = new THREE.Color(look.matter);
    const dark = new THREE.Color(look.matter).multiplyScalar(0.7);
    const wall = (a: [number, number], b: [number, number], inward: THREE.Vector3): void => open.quad(P(a[0], a[1], D), P(b[0], b[1], D), P(b[0], b[1], 0.04), P(a[0], a[1], 0.04), inward.y ? dark : earth, inward);
    const along = P(f1, 0, 0).sub(P(f0, 0, 0)).setY(0);
    const across = P(f0, 1, 0).sub(P(f0, 0, 0)).setY(0);
    wall([f0, -hw], [f0, hw], along);
    wall([f1, -hw], [f1, hw], along.clone().negate());
    wall([f0, -hw], [f1, -hw], across);
    wall([f0, hw], [f1, hw], across.clone().negate());
    open.quad(P(f0, -hw, D), P(f1, -hw, D), P(f1, hw, D), P(f0, hw, D), dark, UP);
    for (let i = 0; i < 26; i++) open.add(box, place(P(f0 + 2 + (i * 7.3) % (f1 - f0 - 4), -hw + 1 + ((i * 3.7) % (2 * hw - 2)), D + 0.35), i * 1.3, 1.7, 0.7, 1), look.shine);
    // Rives rayées : bord de départ et bord d'arrivée
    for (const [u, w] of [[f0 - 0.6, 0.6], [f1, 1]] as const)
      for (let k = 0; k < 10; k++) {
        const v = -hw + k * (hw / 5);
        if (u < f0 && Math.abs(v + hw / 10) < half + 0.3) continue;
        strip(u, u + w, flat(v), flat(v + hw / 5), flat(0.09), k % 2 ? BLACK : YELLOW, 2);
      }
  } else {
    // Matière du piège, bords irréguliers, reflets
    const edge = (s: number) => (u: number): number => s * (hw - 0.2 + 0.45 * Math.sin(u * 0.9 + s) + 0.25 * Math.sin(u * 2.3));
    strip(f0, f1, edge(-1), edge(1), flat(0.07), look.matter, 1.5);
    for (let i = 0, n = Math.round((f1 - f0) / 2.6); i < n; i++) {
      const s = i % 2 ? 1 : -1;
      const p = P(f0 + 1.6 + i * 2.6, s * (2.4 + ((i * 1.7) % 1.8)), 0.1);
      if (theme === 'chambre') open.add(ball, place(p, 0, 0.4 + (i % 3) * 0.15, 0.22, 0.4 + (i % 3) * 0.15), look.shine);
      else open.add(disc, place(p, i, 1.1, 0.04, 0.7), look.shine);
    }
    // Ligne : règle graduée ou sentier de feuilles
    strip(1, len - 1, flat(-half), flat(half), flat(0.12), look.line);
    for (let u = f0; u <= f1; u += 1) {
      const long = Math.round(u - f0) % 5 === 0;
      if (theme === 'chambre') strip(u, u + 0.12, flat(half - (long ? 1.2 : 0.6)), flat(half - 0.05), flat(0.15), look.mark);
      else {
        const v = ((u * 7.7) % 2) - 1.1;
        strip(u, u + 0.4, flat(v), flat(v + 0.35), flat(0.15), long ? 0xf0c040 : look.mark);
      }
    }
  }

  // --- Bornes jaunes et noires le long du couloir : la limite se voit
  for (let u = 3, i = 0; u < len - 2; u += len > 100 ? 6 : 4, i++)
    for (const s of [-1, 1]) {
      const p = P(u, s * (hw + 0.5), 0.45);
      if (Math.abs(spline.lateralOf(p.x, p.z)) < track.wallHalfWidth + 0.3) continue;
      open.add(box, place(p, yawAt(u), 0.35, 0.9, 0.35), i % 2 ? BLACK : YELLOW);
    }

  // --- Porte d'entrée : deux mâts rayés, visibles de loin
  for (const s of [-1, 1]) {
    let u = 0;
    for (; u < len / 2; u += 0.5) {
      const p = P(u, s * (hw + 0.7), 0);
      if (Math.abs(spline.lateralOf(p.x, p.z)) > track.wallHalfWidth + 0.8) break;
    }
    for (let k = 0; k < 6; k++) open.add(box, place(P(u, s * (hw + 0.7), 0.35 + k * 0.7), yawAt(u), 0.5, 0.7, 0.5), k % 2 ? BLACK : YELLOW);
    open.add(gem, place(P(u, s * (hw + 0.7), 4.5), 0, 0.5, 0.5, 0.5), RED);
  }

  // --- Personnages de la scène
  if (theme === 'berlin')
    for (const [u, v] of [[20, 3.6], [30, -3.8], [31.6, -3.3], [42, 3.7], [54, -3.6]] as const) {
      const yaw = yawAt(u) + (v > 0 ? 2.2 : -2.2);
      const f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      open.add(gem, place(P(u, v, 0.35), yaw, 0.32, 0.3, 0.5), 0x8a6a48);
      open.add(gem, place(P(u, v, 0.85).addScaledVector(f, 0.35), yaw, 0.2, 0.22, 0.22), 0x1f7a4a);
      open.add(box, place(P(u, v, 0.82).addScaledVector(f, 0.6), yaw, 0.16, 0.07, 0.25), 0xf0a020);
    }
  if (theme === 'lyon')
    for (const [u, s] of [[f0 + 5, -1], [f0 + 14, 1], [f1 - 5, -1]] as const) {
      const p = P(u, s * (hw + 1.6), 0);
      if (Math.abs(spline.lateralOf(p.x, p.z)) < track.wallHalfWidth + 1) continue;
      open.add(cone, place(p.clone().setY(p.y + 0.5), 0, 0.4, 1, 0.4), 0xf07020);
    }

  // --- Panneau, avant l'entrée, du côté du raccourci : triangle jaune, point d'exclamation noir
  const side = spline.lateralOf(P(len / 2, 0, 0).x, P(len / 2, 0, 0).z) >= 0 ? 1 : -1;
  const at = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  const frame = (s: number, lat: number, y: number): THREE.Vector3 => {
    spline.frameAt(((s % L) + L) % L, at, tan, right);
    return at.clone().addScaledVector(right, lat).add(new THREE.Vector3(0, y, 0));
  };
  {
    const s = hard.entryT * L - SIGN_BEFORE;
    const lat = side * (track.wallHalfWidth + 0.9);
    const foot = frame(s, lat, 0);
    const yaw = Math.atan2(tan.x, tan.z);
    const back = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const r = new THREE.Vector3(right.x, 0, right.z);
    const Q = (x: number, y: number, d: number): THREE.Vector3 => foot.clone().addScaledVector(r, x).addScaledVector(back, d).add(new THREE.Vector3(0, y, 0));
    open.add(box, place(Q(0, 1.4, 0), yaw, 0.2, 2.8, 0.2), BLACK);
    const tri = (k: number, d: number, c: number, f: THREE.Vector3): void => open.tri(Q(-1.5 * k, 3.6 - 0.9 * k, d), Q(1.5 * k, 3.6 - 0.9 * k, d), Q(0, 3.6 + 1.7 * k, d), new THREE.Color(c), f);
    tri(1, 0.12, BLACK, back);
    tri(1, 0.1, BLACK, back.clone().negate());
    tri(0.78, 0.16, YELLOW, back);
    open.add(box, place(Q(0, 3.85, 0.18), yaw, 0.26, 0.9, 0.06), BLACK);
    open.add(box, place(Q(0, 3.15, 0.18), yaw, 0.26, 0.24, 0.06), BLACK);
  }

  // --- Murs : ouverts sur la largeur du couloir ; fermé, une barrière rouge et blanche bouche les deux trous
  carveWalls(track, corridor.path, hw, (p) => ({ ...corridor.baseProject(p) }));
  const lat = side * track.wallHalfWidth;
  for (const s0 of [hard.entryT * L, hard.exitT * L]) {
    const cut: number[] = [];
    for (let s = s0 - 40; s <= s0 + 40; s += 1) {
      const p = frame(s, lat, 0);
      if (corridor.path.some((q) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (hw + 1) ** 2)) cut.push(s);
    }
    for (let i = 0; i + 2 < cut.length; i += 2) {
      const a = frame(cut[i], lat, 0);
      const b = frame(cut[i + 2], lat, 0);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const l = a.distanceTo(b) + 0.05;
      const m = a.add(b).multiplyScalar(0.5);
      for (const [y, h, k] of [[0.45, 0.4, 0], [1.05, 0.4, 1]] as const) shut.add(box, place(m.clone().setY(m.y + y), yaw, 0.18, h, l), (i / 2 + k) % 2 ? RED : WHITE);
      if (i % 4 === 0) shut.add(box, place(m.clone().setY(m.y + 0.65), yaw, 0.3, 1.3, 0.3), BLACK);
    }
  }
  if (hole) {
    // fermé, la fosse reste ouverte : couvercle de planches
    for (let u = f0; u < f1; u += 1) shut.quad(P(u, -hw, 0.05), P(u + 1, -hw, 0.05), P(u + 1, hw, 0.05), P(u, hw, 0.05), new THREE.Color(Math.round(u) % 2 ? look.line : look.mark), UP);
  }

  const mesh = (g: GeometryBatch, name: string): THREE.Mesh => {
    const m = new THREE.Mesh(g.build(), materials.structure);
    m.name = name;
    m.receiveShadow = true;
    track.root.add(m);
    return m;
  };
  const shown = mesh(open, 'hard:open');
  const closed = mesh(shut, 'hard:shut');
  closed.visible = false;
  inst.onOpen((on) => {
    shown.visible = on;
    closed.visible = !on;
  });
  box.dispose();
  ball.dispose();
  gem.dispose();
  disc.dispose();
  cone.dispose();
}

/**
 * Creuse la fosse d'un raccourci à trou dans les maillages de sol `names` : les triangles qui passent au-dessus sont
 * découpés le long de ses bords. À appeler après la fusion des sols. Renvoie le nombre de triangles touchés.
 */
export function digHardPit(track: TrackData, inst: HardInstall, names: readonly string[]): number {
  const { hard, corridor } = inst;
  if (hard.kind !== 'hole') return 0;
  const hw = hard.halfWidth;
  const q = [[hard.failFrom, -hw], [hard.failTo, -hw], [hard.failTo, hw], [hard.failFrom, hw]].map(([u, v]) => corridor.pointAt(u, v, new THREE.Vector3()));
  let area = 0;
  for (let i = 0; i < 4; i++) area += q[i].x * q[(i + 1) % 4].z - q[(i + 1) % 4].x * q[i].z;
  if (area < 0) q.reverse();
  const top = q[0].y + 0.5;
  const low = q[0].y - T.HARD_HOLE_DEPTH + 0.05;
  let touched = 0;
  for (const name of names)
    track.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (o.name === name && mesh.isMesh) touched += cutQuad(mesh, q, low, top);
    });
  return touched;
}

/** Retire de `mesh` (triangles non indexés) ce qui recouvre le quadrilatère convexe `q`, entre les hauteurs données. */
function cutQuad(mesh: THREE.Mesh, q: THREE.Vector3[], low: number, top: number): number {
  if (mesh.geometry.index) mesh.geometry = mesh.geometry.toNonIndexed();
  const geo = mesh.geometry;
  const names = Object.keys(geo.attributes);
  const attrs = names.map((n) => geo.getAttribute(n) as THREE.BufferAttribute);
  const pi = names.indexOf('position');
  const out: number[][] = names.map(() => []);
  type Vert = number[][];
  const read = (i: number): Vert => attrs.map((a) => Array.from(a.array.slice(i * a.itemSize, (i + 1) * a.itemSize)));
  const emit = (poly: Vert[]): void => {
    for (let i = 1; i + 1 < poly.length; i++) for (const v of [poly[0], poly[i], poly[i + 1]]) v.forEach((c, k) => out[k].push(...c));
  };
  const mix = (a: Vert, b: Vert, f: number): Vert => a.map((c, k) => c.map((x, j) => x + (b[k][j] - x) * f));
  const minX = Math.min(...q.map((p) => p.x));
  const maxX = Math.max(...q.map((p) => p.x));
  const minZ = Math.min(...q.map((p) => p.z));
  const maxZ = Math.max(...q.map((p) => p.z));
  const n = attrs[pi].count;
  const drop = new Set<number>();
  for (let i = 0; i + 2 < n; i += 3) {
    const p = attrs[pi];
    const xs = [p.getX(i), p.getX(i + 1), p.getX(i + 2)];
    const ys = [p.getY(i), p.getY(i + 1), p.getY(i + 2)];
    const zs = [p.getZ(i), p.getZ(i + 1), p.getZ(i + 2)];
    if (Math.max(...xs) <= minX || Math.min(...xs) >= maxX || Math.max(...zs) <= minZ || Math.min(...zs) >= maxZ) continue;
    if (Math.max(...ys) > top || Math.min(...ys) < low) continue;
    let rest: Vert[] = [read(i), read(i + 1), read(i + 2)];
    const kept: Vert[][] = [];
    for (let e = 0; e < 4 && rest.length > 2; e++) {
      const a = q[e];
      const b = q[(e + 1) % 4];
      // > 0 : du côté intérieur de cette arête
      const d = (v: Vert): number => (b.x - a.x) * (v[pi][2] - a.z) - (b.z - a.z) * (v[pi][0] - a.x);
      const inside: Vert[] = [];
      const outside: Vert[] = [];
      for (let k = 0; k < rest.length; k++) {
        const v = rest[k];
        const w = rest[(k + 1) % rest.length];
        const dv = d(v);
        const dw = d(w);
        (dv >= 0 ? inside : outside).push(v);
        if (dv >= 0 !== dw >= 0) {
          const m = mix(v, w, dv / (dv - dw));
          inside.push(m);
          outside.push(m);
        }
      }
      if (outside.length > 2) kept.push(outside);
      rest = inside;
    }
    if (rest.length < 3) continue;
    drop.add(i);
    kept.forEach(emit);
  }
  if (drop.size === 0) return 0;
  const next = new THREE.BufferGeometry();
  attrs.forEach((a, k) => {
    const size = a.itemSize;
    const add = out[k];
    const Arr = a.array.constructor as new (n: number) => THREE.TypedArray;
    const arr = new Arr((n - drop.size * 3) * size + add.length);
    let w = 0;
    for (let i = 0; i < n; i++) {
      if (drop.has(i - (i % 3))) continue;
      for (let j = 0; j < size; j++) arr[w++] = a.array[i * size + j];
    }
    for (const x of add) arr[w++] = x;
    next.setAttribute(names[k], new THREE.BufferAttribute(arr, size, a.normalized));
  });
  next.computeBoundingSphere();
  geo.dispose();
  mesh.geometry = next;
  return drop.size;
}
