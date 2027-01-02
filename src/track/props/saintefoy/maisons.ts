/**
 * Sainte-Foy-lès-Lyon : les maisons, posées sur leurs emprises relevées. Enduits crème, ocre ou rosés, tuiles orange à larges
 * débords, volets de couleur, balcons, garages, vérandas. Deux voisines n'ont jamais la même livrée.
 */
import * as THREE from 'three';
import type { Steps } from '../../../core/steps';
import { Face, UP, type Skin } from '../caventou/kit';
import { WALL_HALF_WIDTH, real, type P2 } from './layout';
import { corners, inside, type Bourg } from './bourg';
import { lieu } from './facades';
import { PLOTS, STREETS, type Box } from './plan';

export const C = {
  creme: 0xf1e3bf, white: 0xf4f1e8, glass: 0x4f5d69, tile: 0xcf7245, tile2: 0xb9603a, tile3: 0x9c5a41, tile4: 0xd98652, anthracite: 0x3b4650, stone: 0xbdb19a, grey: 0xa9a8a2,
  iron: 0x2f3b37, green: 0x2c6b4b, rust: 0x9a5a3c, leaf: 0x4f7a3a, leaf2: 0x3f6a33, leaf3: 0x6a8f45, ivy: 0x3f6b35, wood: 0x8a6442,
} as const;

export interface Look {
  wall: number;
  tile: number;
  shutter: number | null;
  /** Hauteur d'un niveau et nombre de niveaux. */
  floors: number;
  roof: 'hip' | 'gable' | 'flat' | 'shed';
  extras: number;
  /** Devanture : bâche et vitrine au rez-de-chaussée. */
  shop?: number;
  skin?: Skin;
}

const WALLS = [0xf0e2c0, 0xe9d3a6, 0xf3ecdc, 0xe3c48f, 0xefd0b4, 0xdcc9a8, 0xf2dfa8, 0xe8dccb, 0xd9b98a, 0xe9c9b2, 0xcfc8ba, 0xf5efe2];
const OCHRE = [0xdcb06c, 0xcf9f62, 0xe2c084, 0xc99a6a, 0xe6cb98, 0xd8a878];
const TILES = [C.tile, C.tile2, C.tile4, C.tile3];
const SHUTTERS = [0x6f8796, 0x8a5a3a, 0xf1efe8, 0x4f7f5c, 0xa63f33, 0x3f6f9c, 0xb98a4a, 0x7d8f86, null];
const BLUES = [0x7f9fc4, 0x5f86b4, 0x8a6a4c, 0xa9bccb];

/** Fenêtre à volets battants ouverts, ou à volet roulant. */
export function fenetre(f: Face, u: number, y: number, w: number, h: number, shutter: number | null, sill = true): void {
  f.rect(u - 0.07, u + w + 0.07, y - 0.07, y + h + 0.07, 0.03, C.white);
  f.rect(u + 0.03, u + w / 2 - 0.04, y + 0.03, y + h - 0.03, 0.05, C.glass);
  f.rect(u + w / 2 + 0.04, u + w - 0.03, y + 0.03, y + h - 0.03, 0.05, C.glass);
  if (shutter !== null) for (const a of [u - w / 2 - 0.1, u + w + 0.1]) f.rect(a, a + w / 2, y - 0.04, y + h + 0.04, 0.07, shutter);
  if (sill) f.rect(u - 0.15, u + w + 0.15, y - 0.2, y - 0.07, 0.12, C.white);
}

/** Toit au-dessus d'un rectangle `w` × `d` (façade `f`, profondeur vers l'arrière), égout à `H`, débord `o` ; `along` : faîte parallèle à la façade. */
export function toit(f: Face, w: number, d: number, H: number, kind: Look['roof'], color: number, o = 0.55, pitch = 0.36, along?: boolean): number {
  const m = f.mass;
  const under = new THREE.Color(color).multiplyScalar(0.55).getHex();
  const A = f.p(-o, H, o);
  const B = f.p(w + o, H, o);
  const C2 = f.p(w + o, H, -d - o);
  const D = f.p(-o, H, -d - o);
  const back = f.n.clone().negate();
  if (kind === 'flat') {
    f.block(-0.2, w + 0.2, H - 0.1, H + 0.45, -d - 0.2, 0.2, color, 'none', true);
    m.poly([f.p(0, H + 0.3, 0), f.p(w, H + 0.3, 0), f.p(w, H + 0.3, -d), f.p(0, H + 0.3, -d)], 0x8f8d88, UP, 'rough');
    return H + 0.45;
  }
  const down = new THREE.Vector3(0, -1, 0);
  const long = along ?? w >= d;
  // rive : dessous des débords et bandeau (rampants laissés nets sur les pignons)
  const [front, side] = kind === 'gable' ? [long, !long] : [true, true];
  if (front) {
    m.poly([A, B, f.p(w, H, 0), f.p(0, H, 0)], under, down);
    m.poly([D, C2, f.p(w, H, -d), f.p(0, H, -d)], under, down);
  }
  if (side) {
    m.poly([A, D, f.p(0, H, -d), f.p(0, H, 0)], under, down);
    m.poly([B, C2, f.p(w, H, -d), f.p(w, H, 0)], under, down);
  }
  const t = f.t.clone();
  const e = 0.14;
  const up = (p: THREE.Vector3): THREE.Vector3 => p.clone().setY(p.y + e);
  const [a, b, c, g] = [up(A), up(B), up(C2), up(D)];
  for (const [p, q, n] of [[A, B, f.n], [C2, D, back], [B, C2, t], [D, A, t.clone().negate()]] as const) if (Math.abs(n.dot(f.n)) > 0.5 ? front : side) m.poly([p, q, up(q), up(p)], under, n);
  if (kind === 'shed') {
    const r = d * pitch * 0.7;
    const [c1, g1] = [c.clone().setY(c.y + r), g.clone().setY(g.y + r)];
    m.poly([a, b, c1, g1], color, UP, 'tile');
    m.poly([b, c, c1], under, t);
    m.poly([a, g, g1], under, t.clone().negate());
    m.poly([c, g, g1, c1], under, back);
    return H + r;
  }
  const half = (long ? d : w) / 2 + o;
  const rise = half * pitch;
  const top = H + e + rise;
  const cut = kind === 'hip' ? half : 0;
  const [r0, r1] = long ? [f.p(-o + cut, top, -d / 2), f.p(w + o - cut, top, -d / 2)] : [f.p(w / 2, top, o - cut), f.p(w / 2, top, -d - o + cut)];
  const tilt = (n: THREE.Vector3): THREE.Vector3 => n.clone().add(UP);
  const gable = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, n: THREE.Vector3): void => {
    if (kind === 'hip') m.poly([p, q, r], color, tilt(n), 'tile');
  };
  if (long) {
    m.poly([a, b, r1, r0], color, tilt(f.n), 'tile');
    m.poly([c, g, r0, r1], color, tilt(back), 'tile');
    gable(b, c, r1, t);
    gable(g, a, r0, t.clone().negate());
  } else {
    m.poly([g, a, r0, r1], color, tilt(t.clone().negate()), 'tile');
    m.poly([b, c, r1, r0], color, tilt(t), 'tile');
    gable(a, b, r0, f.n);
    gable(c, g, r1, back);
  }
  if (kind === 'gable') {
    // planche de rive en biais et dessous du débord, à chaque pignon
    const ends = long ? ([[a, r0, g, t.clone().negate()], [b, r1, c, t]] as const) : ([[a, r0, b, f.n], [g, r1, c, back]] as const);
    const low = (p: THREE.Vector3, k: number): THREE.Vector3 => p.clone().setY(p.y - k);
    for (const [p, r, q, n] of ends)
      for (const x of [p, q]) {
        m.poly([x, r, low(r, 0.26), low(x, 0.26)], under, n);
        const inner = (v: THREE.Vector3): THREE.Vector3 => low(v, 0.04).addScaledVector(n, -o);
        m.poly([low(x, 0.04), low(r, 0.04), inner(r), inner(x)], under, down);
      }
  }
  return top;
}

/** Pignons d'un toit à deux pans, de la couleur du mur. */
export function pignons(f: Face, w: number, d: number, H: number, wall: number, skin: Skin, pitch = 0.36, o = 0.55, along?: boolean): void {
  const long = along ?? w >= d;
  const r = ((long ? d : w) / 2 + o) * pitch + 0.1;
  const k = o * pitch + 0.08;
  if (long)
    for (const [u, n] of [[0, f.t.clone().negate()], [w, f.t]] as const) f.mass.poly([f.p(u, H, 0), f.p(u, H, -d), f.p(u, H + k, -d), f.p(u, H + r, -d / 2), f.p(u, H + k, 0)], wall, n, skin);
  else for (const [v, n] of [[0, f.n], [-d, f.n.clone().negate()]] as const) f.mass.poly([f.p(0, H, v), f.p(w, H, v), f.p(w, H + k, v), f.p(w / 2, H + r, v), f.p(0, H + k, v)], wall, n, skin);
}

export function cheminee(f: Face, u: number, back: number, y0: number, y1: number, color = 0xb5765a): void {
  const g = f.at(u, -back);
  g.block(-0.35, 0.35, y0, y1, -0.3, 0.3, color, 'none', true);
  g.block(-0.42, 0.42, y1, y1 + 0.14, -0.37, 0.37, 0x8d8a84, 'none', true);
}

/** Balcon à balustres galbés (fer peint). */
export function balcon(f: Face, u0: number, u1: number, y: number, out: number, color: number, curved = false): void {
  f.block(u0, u1, y - 0.16, y, 0, out, 0xe6e0d2);
  const rail = (a: THREE.Vector3, b: THREE.Vector3): void => f.mass.tube(a, b, 0.035, color, 4);
  const top = y + 0.95;
  rail(f.p(u0, top, out), f.p(u1, top, out));
  for (const u of [u0, u1]) rail(f.p(u, top, out), f.p(u, top, 0));
  const n = Math.round((u1 - u0) / 0.22);
  for (let i = 0; i <= n; i++) {
    const u = u0 + ((u1 - u0) * i) / n;
    if (curved) {
      // ventre : trois barreaux plats
      const at = [[0, 0], [0.24, 0.16], [0.5, 0.1], [0.95, 0]] as const;
      for (let k = 0; k < 3; k++) f.mass.poly([f.p(u, y + at[k][0], out + at[k][1]), f.p(u + 0.06, y + at[k][0], out + at[k][1]), f.p(u + 0.06, y + at[k + 1][0], out + at[k + 1][1]), f.p(u, y + at[k + 1][0], out + at[k + 1][1])], color, f.n);
    } else f.rect(u, u + 0.05, y, top, out, color);
  }
  for (const [u, n2] of [[u0, f.t.clone().negate()], [u1, f.t]] as const)
    for (let v = 0.2; v < out; v += 0.25) f.mass.poly([f.p(u, y, v), f.p(u, y, v + 0.05), f.p(u, top, v + 0.05), f.p(u, top, v)], color, n2);
}

/** Façade d'un rectangle relevé, côté le plus tourné vers `toward` ; `w` le long de la façade, `d` en profondeur. */
export function front(t: Bourg, b: Box, toward: P2, y: number): { f: Face; w: number; d: number } {
  const q = corners(b);
  let best = -Infinity;
  let at = 0;
  for (let i = 0; i < 4; i++) {
    const [p, r] = [q[i], q[(i + 1) % 4]];
    const [mx, mz] = [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2];
    const l = Math.hypot(toward[0] - b[0], toward[1] - b[1]) || 1;
    const dot = ((mx - b[0]) * (toward[0] - b[0]) + (mz - b[1]) * (toward[1] - b[1])) / l / Math.hypot(mx - b[0], mz - b[1]);
    if (dot > best) [best, at] = [dot, i];
  }
  const [p, r] = [q[at], q[(at + 1) % 4]];
  // tournée vers l'extérieur du bâtiment, même si la rue longe son pignon
  const out: P2 = [p[0] + r[0] - b[0], p[1] + r[1] - b[1]];
  return { f: t.face(p, r, out, y), w: Math.hypot(r[0] - p[0], r[1] - p[1]), d: at % 2 ? b[2] : b[3] };
}

/** Un corps de bâtiment complet. `near` : détails de façade ; `main` : corps principal. */
function corps(t: Bourg, b: Box, look: Look, toward: P2, near: boolean, main: boolean, rnd: () => number): void {
  const q = corners(b);
  const gs = [...q, [b[0], b[1]] as P2].map(([x, z]) => t.ground(x, z));
  const [low, high] = [Math.min(...gs), Math.max(...gs)];
  const { f, w, d } = front(t, b, toward, low - 0.3);
  // niveau du rez-de-chaussée au-dessus du point le plus haut du terrain
  const g0 = Math.min(high, low + 2.4) - low + 0.45;
  const lvl = 2.85;
  const small = w * d < 26;
  const floors = small ? 1 : look.floors;
  const H = g0 + (small ? 2.5 : floors * lvl);
  const skin = look.skin ?? 'rough';
  const sides = [f, f.side(w, 1), new Face(t.mass, f.p(w, 0, -d), f.t.clone().negate(), f.n.clone().negate()), f.side(0, -1)];
  const ws = [w, d, w, d];
  sides.forEach((s, i) => s.rect(0, ws[i], 0, H, 0, look.wall, skin));
  const roof = small && look.roof !== 'flat' ? 'shed' : look.roof;
  if (roof === 'gable') pignons(f, w, d, H, look.wall, skin);
  const top = toit(f, w, d, H, roof, look.tile, small ? 0.25 : 0.55);
  if (!near) {
    // de loin : rien que les fenêtres côté piste
    if (!small) for (let k = 0; k < Math.min(floors, 3); k++) for (let u = 1.6; u < w - 1.6; u += 3.4) f.rect(u, u + 1, g0 + k * lvl + 0.85, g0 + k * lvl + 2.1, 0.04, C.glass);
    return;
  }
  if (g0 > 0.9) for (const [i, s] of sides.entries()) if (i !== 2) s.rect(0, ws[i], 0, g0 - 0.1, 0.03, new THREE.Color(look.wall).multiplyScalar(0.82).getHex(), 'rough');
  if (small) {
    f.rect(w * 0.2, w * 0.2 + Math.min(1.1, w * 0.5), g0 - 0.3, g0 + 1.9, 0.04, look.shutter ?? C.wood);
    return;
  }
  const e = look.extras;
  const shop = main && look.shop !== undefined;
  for (let k = 0; k < floors; k++) {
    const y = g0 + k * lvl;
    sides.forEach((s, i) => {
      if (i === 2) return;
      const L = ws[i];
      if (shop && i === 0 && k === 0) return;
      const n = Math.max(1, Math.floor(L / (i === 0 ? 3.1 : 4.2)));
      for (let j = 0; j < n; j++) {
        const c = (L * (j + 0.5)) / n;
        if (L / n < 2.3 && look.shutter !== null && i === 0 && j % 2) continue;
        const r = rnd();
        if (i !== 0 && r < 0.3) continue;
        if (i === 0 && k === 0 && main && j === Math.floor(e * 7) % n) {
          // porte : perron, auvent
          s.rect(c - 0.5, c + 0.5, y - 0.35, y + 1.95, 0.05, look.shutter ?? C.wood);
          s.rect(c - 0.28, c + 0.28, y + 1.1, y + 1.7, 0.07, C.glass);
          s.block(c - 0.8, c + 0.8, 0, y - 0.35, 0, 0.9, 0xb9b3a5, 'none');
          if (e > 0.5) s.block(c - 0.9, c + 0.9, y + 2.15, y + 2.27, 0, 0.9, look.tile);
          continue;
        }
        if (i === 0 && k === 0 && main && n > 2 && e < 0.45 && j === (Math.floor(e * 7) + 1) % n) {
          s.rect(c - 1.15, c + 1.15, 0.2, y + 1.75, 0.05, e < 0.2 ? C.white : 0x8f6a48);
          for (let v = 1; v < 4; v++) s.rect(c - 1.15, c + 1.15, 0.2 + ((y + 1.55) * v) / 4, 0.24 + ((y + 1.55) * v) / 4, 0.06, 0x9b968c);
          continue;
        }
        if (i === 0) {
          const wide = r > 0.82 && L / n > 2.9;
          fenetre(s, c - (wide ? 0.85 : 0.5), y + 0.8, wide ? 1.7 : 1, r > 0.5 ? 1.35 : 1.2, wide ? null : look.shutter);
        } else {
          s.rect(c - 0.5, c + 0.5, y + 0.85, y + 2.05, 0.03, C.white);
          s.rect(c - 0.42, c + 0.42, y + 0.93, y + 1.97, 0.05, C.glass);
        }
      }
    });
  }
  if (main && floors > 1 && e > 0.55 && w > 7 && !shop) balcon(f, w * 0.12, w * 0.12 + Math.min(4.4, w * 0.45), g0 + lvl, 1.1, [C.white, C.iron, 0x7b5a3e][Math.floor(e * 31) % 3]);
  if (main && roof !== 'flat') cheminee(f, w * (0.25 + e * 0.5), d * 0.42, top - 1, top + 0.9, e > 0.5 ? 0xb5765a : look.wall);
  if (shop) {
    const c = look.shop as number;
    f.rect(0.4, w - 0.4, g0 - 0.2, g0 + 2.3, 0.04, 0x3a342e);
    for (let u = 0.6; u < w - 1.5; u += 2.1) f.rect(u, u + 1.8, g0 + 0.25, g0 + 2.05, 0.06, 0x7f93a0);
    f.rect(0.3, w - 0.3, g0 + 2.3, g0 + 2.85, 0.1, c);
    f.mass.poly([f.p(0.3, g0 + 2.4, 0.1), f.p(w - 0.3, g0 + 2.4, 0.1), f.p(w - 0.3, g0 + 1.95, 1.3), f.p(0.3, g0 + 1.95, 1.3)], c, UP);
    f.rect(0.3, w - 0.3, g0 + 1.75, g0 + 1.96, 1.3, new THREE.Color(c).multiplyScalar(0.8).getHex());
  }
}

/** Livrées relevées sur place : la maison dont le centre est à moins de 9 m du point (plan réel). */
const KNOWN: readonly (readonly [number, number, Partial<Look>])[] = [
  [-52, -60, { wall: 0xd9ab6c, tile: C.tile3, floors: 2, shutter: 0xf1efe8, roof: 'hip' }], // vieille maison ocre, au ras du trottoir
  [-42, -13, { wall: 0xf2e6cf, tile: C.tile, floors: 2, shutter: 0xf1efe8, roof: 'hip' }],
  [-72, -78, { wall: 0xeef0ee, tile: C.tile2, floors: 2, shutter: 0x6f9ac4, roof: 'gable' }],
  [-85, -74, { wall: 0xf6f3ea, tile: C.tile3, floors: 2, shutter: 0x4d5960, roof: 'gable' }],
  [-298, -176, { wall: 0xd5c7a8, tile: C.tile3, floors: 2, shutter: 0xc2463a, roof: 'gable' }],
  [-250, -170, { wall: 0xdcc59a, tile: C.tile2, floors: 2, shutter: 0xb5382c, roof: 'hip' }],
  [-269, 42, { wall: 0xdcc79f, tile: C.tile, floors: 1, shutter: 0x8a5a3a, roof: 'gable' }], // maison basse au nord de la cour
  [-34, 13, { wall: 0xe9dcc0, tile: C.tile, floors: 1, shutter: 0xf1efe8, roof: 'hip' }], // derrière la haie de laurier
  [36, 77, { wall: 0xf1dcae, tile: C.tile, floors: 2, shutter: 0xf1efe8, roof: 'hip' }],
];

/** Abscisse d'un tronçon relevé des deux côtés. */
const releve = (s: number): boolean => s < lieu(338) || (s > lieu(610) && s < lieu(985)) || (s > lieu(1200) && s < lieu(1250)) || s > lieu(1284);

export function* buildMaisons(t: Bourg): Steps<void> {
  const near: { x: number; z: number; look: Look }[] = [];
  const [g0, g1] = [t.sr(-163, 200), t.sr(-80, 253)];
  for (const [n, [levels, light, ...parts]] of PLOTS.entries()) {
    const [x, z] = parts[0];
    const d = t.toTrack(x, z);
    if (d > 122) continue; // noyée dans la brume
    if (parts.some((b) => corners(b).some((p) => t.toTrack(...p) < WALL_HALF_WIDTH + 0.7))) continue;
    // tronçons relevés façade par façade : ces maisons-là sont déjà debout
    if (d < 23 && releve(t.s([x, z]))) continue;
    if (t.releve.some((r) => parts.some((b) => [...corners(b), [b[0], b[1]] as P2].some((p) => inside(p[0], p[1], r)) || r.some((p) => inside(p[0], p[1], corners(b)))))) continue;
    let seed = (Math.imul(Math.round(x * 7) ^ 0x5bd1, 2654435761) ^ Math.imul(Math.round(z * 11), 1597334677)) >>> 0;
    const rnd = (): number => {
      seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
      return seed / 4294967296;
    };
    if (light) {
      // simple auvent : poteaux et toit
      for (const b of parts) {
        const y = t.ground(b[0], b[1]);
        const { f, w, d: dd } = front(t, b, [x + 5, z], y);
        toit(f, w, dd, 2.5, 'shed', C.tile3, 0.2);
        for (const u of [0.2, w - 0.2]) for (const q of [0.2, dd - 0.2]) t.mass.tube(f.p(u, -0.4, -q), f.p(u, 2.5, -q), 0.08, C.wood, 4);
        t.claim(corners(b));
      }
      continue;
    }
    const s = t.s([x, z]);
    const area = parts.reduce((a, b) => a + b[2] * b[3], 0);
    const old = d < 34 && s > g0 && s < g1;
    const block = levels >= 3 || area > 620;
    const closest = near.filter((o) => Math.hypot(o.x - x, o.z - z) < 48);
    const pick = <V>(list: readonly V[], same: (l: Look) => V): V => {
      for (let k = 0; k < 9; k++) {
        const c = list[Math.floor(rnd() * list.length)];
        if (k > 6 || !closest.slice(-5).some((o) => same(o.look) === c)) return c;
      }
      return list[0];
    };
    const look: Look = {
      wall: pick<number>(old ? OCHRE : WALLS, (l) => l.wall),
      tile: block ? 0xc9c3b5 : pick<number>(TILES, (l) => l.tile),
      shutter: block ? null : pick<number | null>(old ? BLUES : SHUTTERS, (l) => l.shutter),
      floors: levels > 0 ? Math.min(levels, 5) : block ? 3 : area > 75 && rnd() > 0.34 ? 2 : 1,
      roof: block ? 'flat' : rnd() > 0.45 ? 'hip' : 'gable',
      extras: rnd(),
    };
    // grande rue : vitrines au rez-de-chaussée
    if (d < 22 && s > g0 && s < g1 && area > 60) {
      look.shop = [0x8c3a34, 0x3f6b58, 0x3b4c74, 0xb9812f][n % 4];
      look.floors = Math.max(2, look.floors);
    }
    for (const [e, no, k] of KNOWN) {
      const [kx, kz] = real(e, no);
      if (Math.hypot(kx - x, kz - z) < 9.5) Object.assign(look, k);
    }
    near.push({ x, z, look });
    // façade vers la piste, ou vers la rue voisine si elle est plus proche
    const i = t.index(s);
    let toward: P2 = [t.spline.px[i], t.spline.pz[i]];
    if (d > 30) {
      let best = d;
      for (const st of STREETS) for (const p of st.pts) {
        const q = Math.hypot(p[0] - x, p[1] - z);
        if (q < best) [best, toward] = [q, p];
      }
    }
    parts.forEach((b, k) => {
      const l = k === 0 ? look : { ...look, floors: Math.max(1, look.floors - (b[2] * b[3] < parts[0][2] * parts[0][3] * 0.6 ? 1 : 0)) };
      corps(t, b, l, toward, d < 38 && !releve(s), k === 0, rnd);
      t.claim(corners(b));
    });
    if (n % 24 === 23) yield;
  }

}
