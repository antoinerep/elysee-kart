/** Stadtpark : pièces de façade communes aux rues (volumes, fenêtres à petits carreaux, balcons, toits, clôtures). */
import * as THREE from 'three';
import { DOWN, Face, UP, type Mass, type Skin } from '../caventou/kit';
import type { Site } from './site';

export const WHITE = 0xf1efe9;
export const GLASS = 0x5d6b76;
/** Fer forgé, réverbères. */
export const IRON = 0x23262a;
/** Façades à 11,4 m de l'axe : chaussée élargie, trottoirs gardés. */
export const F = 11.4;

/** Volume droit : quatre murs et une toiture-terrasse. */
export function shell(f: Face, w: number, d: number, y0: number, y1: number, color: number, skin: Skin = 'none', roof = 0x77736b): void {
  f.rect(0, w, y0, y1, 0, color, skin);
  f.mass.poly([f.p(0, y0, -d), f.p(w, y0, -d), f.p(w, y1, -d), f.p(0, y1, -d)], color, f.n.clone().negate(), skin);
  for (const [u, e] of [[0, -1], [w, 1]] as const) f.mass.poly([f.p(u, y0, 0), f.p(u, y0, -d), f.p(u, y1, -d), f.p(u, y1, 0)], color, f.t.clone().multiplyScalar(e), skin);
  f.mass.poly([f.p(0, y1, 0), f.p(w, y1, 0), f.p(w, y1, -d), f.p(0, y1, -d)], roof, UP);
}

export interface Pane {
  /** Carreaux en largeur et en hauteur. */
  c?: number;
  r?: number;
  frame?: number;
  glass?: number;
  /** Appui saillant ; null = aucun. */
  sill?: number | null;
  /** Encadrement plat autour de la baie. */
  band?: number;
  /** Corniche au-dessus. */
  hood?: number;
  w0?: number;
}

/** Fenêtre à petits carreaux : dormant, vitre sombre à reflet clair en haut, croisillons. */
export function pane(f: Face, u: number, y: number, w: number, h: number, o: Pane = {}): void {
  const z = o.w0 ?? 0;
  const frame = o.frame ?? WHITE;
  const glass = o.glass ?? 0x4a5762;
  if (o.band !== undefined) f.rect(u - 0.16, u + w + 0.16, y - 0.06, y + h + 0.2, z + 0.02, o.band);
  f.rect(u, u + w, y, y + h, z + 0.035, frame);
  f.rect(u + 0.08, u + w - 0.08, y + 0.08, y + h - 0.08, z + 0.05, glass);
  f.shape([[u + 0.08, y + h * 0.52], [u + w - 0.08, y + h * 0.7], [u + w - 0.08, y + h - 0.08], [u + 0.08, y + h - 0.08]], z + 0.056, new THREE.Color(glass).lerp(new THREE.Color(0xb9c6d0), 0.38).getHex());
  const c = o.c ?? 2;
  const r = o.r ?? 1;
  for (let i = 1; i < c; i++) f.rect(u + (w * i) / c - 0.045, u + (w * i) / c + 0.045, y + 0.05, y + h - 0.05, z + 0.065, frame);
  for (let i = 1; i < r; i++) f.rect(u + 0.05, u + w - 0.05, y + (h * i) / r - 0.03, y + (h * i) / r + 0.03, z + 0.07, frame);
  if (o.sill !== null) {
    const s = o.sill ?? frame;
    f.rect(u - 0.1, u + w + 0.1, y - 0.12, y, z + 0.13, s);
    f.mass.poly([f.p(u - 0.1, y, z), f.p(u + w + 0.1, y, z), f.p(u + w + 0.1, y, z + 0.13), f.p(u - 0.1, y, z + 0.13)], s, UP);
  }
  if (o.hood !== undefined) f.block(u - 0.28, u + w + 0.28, y + h + 0.24, y + h + 0.4, z, z + 0.2, o.hood);
}
export function panes(f: Face, us: readonly number[], ys: readonly number[], w: number, h: number, o: Pane = {}): void {
  for (const y of ys) for (const u of us) pane(f, u, y, w, h, o);
}

/** Porte pleine, un ou deux battants, imposte vitrée. */
export function door(f: Face, u: number, w: number, h: number, color: number, o: { frame?: number; leaves?: number; y?: number; glass?: number } = {}): void {
  const y = o.y ?? 0.15;
  const n = o.leaves ?? 1;
  if (o.frame !== undefined) f.rect(u - 0.18, u + w + 0.18, y, y + h + 0.2, 0.03, o.frame);
  f.rect(u, u + w, y, y + h, 0.05, color);
  f.rect(u + 0.1, u + w - 0.1, y + h * 0.82, y + h - 0.08, 0.065, 0x8796a1);
  for (let i = 0; i < n; i++) {
    const a = u + (w * i) / n;
    f.rect(a + 0.1, a + w / n - 0.1, y + h * 0.4, y + h * 0.77, 0.065, o.glass ?? new THREE.Color(color).multiplyScalar(1.5).getHex());
    f.rect(a + 0.1, a + w / n - 0.1, y + 0.15, y + h * 0.35, 0.065, new THREE.Color(color).multiplyScalar(0.72).getHex());
  }
  f.block(u - 0.25, u + w + 0.25, 0, y, 0, 0.45, 0xb5b0a4);
}

/** Refends : joints horizontaux creusés dans l'enduit d'un rez-de-chaussée. */
export function grooves(f: Face, w: number, y0: number, y1: number, color = 0xc9c6be, step = 0.55, u0 = 0): void {
  for (let y = y0; y < y1; y += step) f.rect(u0, w, y, y + 0.05, 0.012, color);
}

/** Balcon : dalle et garde-corps. */
export function balcony(f: Face, u0: number, u1: number, y: number, out: number, rail: number, solid = false, slab = WHITE, gap = 0.45): void {
  f.block(u0, u1, y - 0.18, y, 0, out, slab);
  if (solid) return f.block(u0, u1, y, y + 0.95, out - 0.08, out, rail, 'none', true);
  f.block(u0, u1, y + 0.92, y + 1, out - 0.07, out, rail, 'none', true);
  const n = Math.round((u1 - u0) / gap);
  for (let k = 0; k <= n; k++) f.rect(u0 + ((u1 - u0 - 0.05) * k) / n, u0 + ((u1 - u0 - 0.05) * k) / n + 0.05, y, y + 0.95, out - 0.03, rail);
  for (const u of [u0, u1]) f.mass.poly([f.p(u, y + 0.1, 0), f.p(u, y + 0.1, out), f.p(u, y + 0.95, out), f.p(u, y + 0.95, 0)], rail, f.t.clone().multiplyScalar(u === u0 ? -1 : 1));
}

/** Garde-corps plat devant une porte-fenêtre. */
export function rail(f: Face, u0: number, u1: number, y: number, color: number, w = 0.12, h = 0.85, gap = 0.22): void {
  f.rect(u0, u1, y + h - 0.06, y + h, w, color);
  f.rect(u0, u1, y + 0.06, y + 0.11, w, color);
  const n = Math.max(2, Math.round((u1 - u0) / gap));
  for (let k = 0; k <= n; k++) f.rect(u0 + ((u1 - u0 - 0.035) * k) / n, u0 + ((u1 - u0 - 0.035) * k) / n + 0.035, y, y + h, w, color);
}

/** Fenêtres sommaires d'une façade arrière. */
export function rear(f: Face, w: number, d: number, h: number): void {
  const b = new Face(f.mass, f.p(0, 0, -d), f.t, f.n.clone().negate());
  for (let y = 1.4; y + 1.6 < h; y += 3.1) for (let u = 0.9; u + 1.4 < w; u += 2.7) {
    b.rect(u - 0.08, u + 1.38, y - 0.08, y + 1.58, 0.03, WHITE);
    b.rect(u, u + 1.3, y, y + 1.5, 0.045, 0x66747f);
  }
}

/** Orme de rue : tronc dégagé, charpentières, couronne claire en petites masses au-dessus des façades basses. */
export function elm(t: Site, x: number, z: number, k: number, seed: number, colors: readonly number[]): void {
  const m = t.mass;
  const V = (a: number, b: number, c: number): THREE.Vector3 => new THREE.Vector3(x + a * k, b * k, z + c * k);
  const bark = 0x4d4136;
  m.tube(V(0, 0, 0), V(0.1, 4.6, 0), 0.27 * k, bark, 6, 0.2 * k);
  m.tube(V(0.1, 4.6, 0), V(-0.1, 8.4, 0.2), 0.18 * k, bark, 4, 0.07 * k);
  for (let i = 0; i < 4; i++) {
    const a = seed + i * 1.6;
    m.tube(V(0.1, 3.9 + (i % 2) * 0.7, 0), V(Math.cos(a) * 1.9, 7 + (i % 3) * 0.6, Math.sin(a) * 1.9), 0.12 * k, bark, 4, 0.05 * k);
  }
  const put = (a: number, y: number, r: number, s: number): void => t.bush(x + Math.cos(a) * r * k, y * k, z + Math.sin(a) * r * k, s * k, s * 0.82 * k, s * k, t.pick(colors), 0);
  for (let i = 0; i < 5; i++) put(seed + i * 1.257, 7.3 + (i % 2) * 0.9, 2, 1.35 + t.rand() * 0.35);
  for (let i = 0; i < 3; i++) put(seed + 0.6 + i * 2.1, 9.3, 1.1, 1.45 + t.rand() * 0.3);
  put(0, 10.7, 0, 1.4);
}

/** Toit à deux pans, faîte parallèle à la façade. */
export function saddle(f: Face, w: number, d: number, y: number, rise: number, color: number, wall: number, over = 0.4, skin: Skin = 'none'): void {
  const m = f.mass;
  m.poly([f.p(-over, y - 0.1, over), f.p(w + over, y - 0.1, over), f.p(w + over, y + rise, -d / 2), f.p(-over, y + rise, -d / 2)], color, f.n.clone().add(UP), 'tile');
  m.poly([f.p(-over, y - 0.1, -d - over), f.p(w + over, y - 0.1, -d - over), f.p(w + over, y + rise, -d / 2), f.p(-over, y + rise, -d / 2)], color, f.n.clone().negate().add(UP), 'tile');
  for (const [u, e] of [[0, -1], [w, 1]] as const) m.poly([f.p(u, y, 0), f.p(u, y, -d), f.p(u, y + rise - 0.1, -d / 2)], wall, f.t.clone().multiplyScalar(e), skin);
  // gouttière
  f.rect(-over, w + over, y - 0.22, y - 0.08, over + 0.01, 0x5a5e60);
}

/** Châssis vitré sur le pan avant d'un toit `saddle`, entre les fractions g0 et g1 de la pente. */
export function skylight(f: Face, u: number, w: number, d: number, y: number, rise: number, g0 = 0.35, g1 = 0.6, over = 0.4): void {
  const n = f.n.clone().multiplyScalar(rise).add(UP.clone().multiplyScalar(d / 2)).normalize().multiplyScalar(0.06);
  const at = (a: number, g: number): THREE.Vector3 => f.p(a, y - 0.1 + (rise + 0.1) * g, over - (d / 2 + over) * g);
  const quad = (a: number, b: number, h0: number, h1: number, k: number, c: number): void => {
    const o = n.clone().multiplyScalar(k);
    f.mass.poly([at(a, h0).add(o), at(b, h0).add(o), at(b, h1).add(o), at(a, h1).add(o)], c, UP);
  };
  quad(u, u + w, g0, g1, 1, 0x4d5257);
  quad(u + 0.1, u + w - 0.1, g0 + 0.03, g1 - 0.03, 1.4, 0xa9bccb);
}

/** Toit à deux pans, pignon sur rue. */
export function gable(f: Face, w: number, d: number, y: number, rise: number, color: number, wall: number, skin: Skin = 'none', over = 0.35, u0 = 0, verge = 0xe4e1d8): void {
  f.shape([[u0, y], [u0 + w, y], [u0 + w / 2, y + rise]], 0, wall, skin);
  f.mass.poly([f.p(u0, y, -d), f.p(u0 + w, y, -d), f.p(u0 + w / 2, y + rise, -d)], wall, f.n.clone().negate(), skin);
  const k = (over * 2 * rise) / w;
  for (const [u, e] of [[u0 - over, -1], [u0 + w + over, 1]] as const) f.mass.poly([f.p(u, y - k, over), f.p(u, y - k, -d), f.p(u0 + w / 2, y + rise + 0.06, -d), f.p(u0 + w / 2, y + rise + 0.06, over)], color, f.t.clone().multiplyScalar(e).add(UP), 'tile');
  // rive
  const b = 0.22;
  for (const e of [0, 1]) {
    const x = (v: number): number => (e ? u0 + w - v : u0 + v);
    f.shape([[x(-over), y - k - b], [x(-over), y - k], [x(w / 2), y + rise + 0.06], [x(w / 2), y + rise + 0.06 - b]], over, verge);
  }
}

/** Avant-corps à pignon au milieu d'une façade basse : mur, fronton, toit perpendiculaire. */
export function frontBay(f: Face, u0: number, u1: number, y0: number, y1: number, rise: number, depth: number, wall: number, tiles: number, skin: Skin = 'none', out = 0.14): Face {
  const g = f.at(u0, out);
  const w = u1 - u0;
  g.rect(0, w, y0, y1, 0, wall, skin);
  for (const [u, e] of [[0, -1], [w, 1]] as const) g.mass.poly([g.p(u, y0, 0), g.p(u, y0, -depth), g.p(u, y1, -depth), g.p(u, y1, 0)], wall, g.t.clone().multiplyScalar(e), skin);
  gable(g, w, depth, y1, rise, tiles, wall, skin, 0.3, 0, new THREE.Color(tiles).multiplyScalar(0.7).getHex());
  return g;
}

/** Toit à la Mansart : brisis raide sur quatre côtés, terrasse, lucarnes. */
export function mansard(f: Face, w: number, d: number, y: number, h: number, color: number, dormers: readonly number[], cheek: number = WHITE): void {
  const m = f.mass;
  const k = 1.5;
  const a = [f.p(-0.3, y, 0.3), f.p(w + 0.3, y, 0.3), f.p(w + 0.3, y, -d - 0.3), f.p(-0.3, y, -d - 0.3)];
  const b = [f.p(k, y + h, -k), f.p(w - k, y + h, -k), f.p(w - k, y + h, -d + k), f.p(k, y + h, -d + k)];
  const n = [f.n, f.t, f.n.clone().negate(), f.t.clone().negate()];
  for (let i = 0; i < 4; i++) m.poly([a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]], color, n[i], 'tile');
  m.poly([b[0], b[1], b[2], b[3]], 0x5a5f66, UP);
  for (const u of dormers) dormer(f, u, y, color, cheek);
}
export function dormer(f: Face, u: number, y: number, color: number, cheek: number = WHITE): void {
  f.block(u, u + 1.3, y + 0.5, y + 2.2, -1.5, -0.05, cheek);
  pane(f, u + 0.14, y + 0.72, 1.02, 1.3, { w0: -0.04, sill: null });
  f.block(u - 0.15, u + 1.45, y + 2.2, y + 2.36, -1.5, 0.12, color);
}

/** Saillie à trois pans (bow-window) ; renvoie les façades gauche, milieu, droite et leurs largeurs. */
export function bay(f: Face, u0: number, u1: number, y0: number, y1: number, out: number, cut: number, color: number, skin: Skin = 'none'): [Face, number][] {
  const q = [f.p(u0, 0, 0), f.p(u0 + cut, 0, out), f.p(u1 - cut, 0, out), f.p(u1, 0, 0)];
  const res: [Face, number][] = [];
  for (let i = 0; i < 3; i++) {
    const d = new THREE.Vector3().subVectors(q[i + 1], q[i]);
    const n = new THREE.Vector3(-d.z, 0, d.x);
    if (n.dot(f.n) < 0) n.negate();
    const g = new Face(f.mass, q[i], d, n);
    g.rect(0, d.length(), y0, y1, 0, color, skin);
    res.push([g, d.length()]);
  }
  const lid = (y: number): THREE.Vector3[] => q.map((p) => p.clone().setY(f.o.y + y));
  f.mass.poly(lid(y1), color, UP);
  f.mass.poly(lid(y0), new THREE.Color(color).multiplyScalar(0.8).getHex(), DOWN);
  return res;
}

/** Haie taillée. */
export function hedge(f: Face, u0: number, u1: number, h: number, w0 = -0.9, w1 = 0, color = 0x4f6b33, y0 = 0): void {
  f.block(u0, u1, y0, y0 + h, w0, w1, color, 'rough', true);
}

/** Clôture blanche à lattes, en vagues entre les poteaux (`wave` = 0 : droite). */
export function picket(f: Face, u0: number, u1: number, h = 0.95, wave = 0, bays = 5): void {
  const len = u1 - u0;
  const c = 0xf4f3ee;
  for (const y of [0.28, h * 0.68]) f.block(u0, u1, y, y + 0.07, -0.06, -0.01, c, 'none', true);
  const n = Math.round(len / 0.19);
  for (let k = 0; k < n; k++) {
    const g = ((k + 0.5) / n) * bays;
    const top = h - wave * Math.sin(Math.PI * (g % 1));
    f.rect(u0 + (len * k) / n, u0 + (len * k) / n + 0.11, 0.08, top, 0.02, c);
  }
  for (let k = 0; k <= bays; k++) {
    const u = u0 + (len * k) / bays;
    f.block(u - 0.07, u + 0.07, 0, h + 0.12, -0.1, 0.05, c, 'none', true);
  }
}

/** Clôture basse à barreaux noirs. */
export function ironFence(f: Face, u0: number, u1: number, h = 0.95, y0 = 0): void {
  for (const y of [0.12, h - 0.05]) f.block(u0, u1, y0 + y, y0 + y + 0.05, -0.03, 0.02, IRON, 'none', true);
  const n = Math.round((u1 - u0) / 0.24);
  for (let k = 0; k <= n; k++) f.rect(u0 + ((u1 - u0) * k) / n - 0.02, u0 + ((u1 - u0) * k) / n + 0.02, y0, y0 + h, 0.025, IRON);
}

/** Souche de cheminée. */
export function chimney(f: Face, u: number, w: number, y0: number, y1: number, color: number, skin: Skin = 'brick'): void {
  f.block(u, u + 0.9, y0, y1, w - 0.7, w, color, skin, true);
  f.block(u - 0.06, u + 0.96, y1, y1 + 0.12, w - 0.76, w + 0.06, 0x8e8a82, 'none', true);
}

/** Descente d'eaux pluviales. */
export function pipe(f: Face, u: number, y: number, color = 0x7d8486): void {
  f.block(u, u + 0.11, 0.1, y, 0, 0.12, color);
}

/** Réverbère ancien noir : fût mouluré, lanterne vitrée à chapeau. */
export function lantern(m: Mass, x: number, z: number, y0 = 0.09): void {
  const v = (y: number): THREE.Vector3 => new THREE.Vector3(x, y0 + y, z);
  m.tube(v(0), v(0.7), 0.15, IRON, 6, 0.1);
  m.tube(v(0.7), v(3.1), 0.065, IRON, 5, 0.05);
  m.tube(new THREE.Vector3(x - 0.28, y0 + 2.75, z), new THREE.Vector3(x + 0.28, y0 + 2.75, z), 0.03, IRON, 3);
  m.tube(v(3.1), v(3.62), 0.13, 0xe9e2c4, 6, 0.24);
  m.tube(v(3.62), v(3.86), 0.31, IRON, 6, 0.1);
  m.tube(v(3.86), v(4.05), 0.06, IRON, 4, 0.02);
}
