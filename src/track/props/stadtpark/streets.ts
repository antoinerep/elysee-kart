/**
 * Stadtpark : les rues du départ. Immeuble gris taupe et son jardin sauvage,
 * voisin rouge de 1900, carrefour de la Himmelstraße, Ulmenstraße. Ni numéro, ni enseigne, ni vrai tag.
 */
import * as THREE from 'three';
import { doorAt, Face, ivyAt, UP, windowAt, type Opening, type Skin } from '../caventou/kit';
import type { P2 } from './layout';
import { Axis, HIMMEL, OHLS, ULMEN, V, type Site } from './site';

const WHITE = 0xf1efe9;
const GLASS = 0x5d6b76;
const DARK = 0x33383e;
const TAUPE = 0xa59b8d;
const CONCRETE = 0xb5b2aa;
const LAWN = 0x7f8a45;
/** Façades à 11,4 m de l'axe : chaussée élargie, trottoirs gardés. */
const F = 11.4;
/** Ligne de façade de l’immeuble gris : elle s'écarte de la rue vers le nord, d'où le jardin. */
const LINE = new Axis([-8.4, 12.5], [-5, -52]);

export function buildStreets(t: Site): void {
  pavements(t);
  building35(t);
  garden(t);
  redHouse(t);
  southBranch(t);
  crossing(t);
  eastSide(t);
  ulmen(t);
  backdrop(t);
}

// ------------------------------------------------------------------ outils

/** Volume droit : quatre murs et une toiture-terrasse. */
function shell(f: Face, w: number, d: number, y0: number, y1: number, color: number, skin: Skin = 'none', roof = 0x77736b): void {
  f.rect(0, w, y0, y1, 0, color, skin);
  f.at(0, -d).mass.poly([f.p(0, y0, -d), f.p(w, y0, -d), f.p(w, y1, -d), f.p(0, y1, -d)], color, f.n.clone().negate(), skin);
  for (const [u, e] of [[0, -1], [w, 1]] as const) f.mass.poly([f.p(u, y0, 0), f.p(u, y0, -d), f.p(u, y1, -d), f.p(u, y1, 0)], color, f.t.clone().multiplyScalar(e), skin);
  f.mass.poly([f.p(0, y1, 0), f.p(w, y1, 0), f.p(w, y1, -d), f.p(0, y1, -d)], roof, UP);
}

/** Grille de fenêtres. */
function grid(f: Face, us: readonly number[], ys: readonly number[], w: number, h: number, o: Opening = {}): void {
  for (const y of ys) for (const u of us) windowAt(f, u, y, w, h, { sill: null, glass: GLASS, ...o });
}
const span = (a: number, step: number, n: number): number[] => Array.from({ length: n }, (_, i) => a + i * step);

/** Balcon : dalle et garde-corps. */
function balcony(f: Face, u0: number, u1: number, y: number, out: number, rail: number, solid = false, slab = WHITE): void {
  f.block(u0, u1, y - 0.18, y, 0, out, slab);
  if (solid) return f.block(u0, u1, y, y + 0.95, out - 0.08, out, rail, 'none', true);
  f.block(u0, u1, y + 0.92, y + 1, out - 0.07, out, rail, 'none', true);
  const n = Math.round((u1 - u0) / 0.45);
  for (let k = 0; k <= n; k++) f.rect(u0 + ((u1 - u0 - 0.05) * k) / n, u0 + ((u1 - u0 - 0.05) * k) / n + 0.05, y, y + 0.95, out - 0.03, rail);
  for (const u of [u0, u1]) f.mass.poly([f.p(u, y + 0.1, 0), f.p(u, y + 0.1, out), f.p(u, y + 0.95, out), f.p(u, y + 0.95, 0)], rail, f.t.clone().multiplyScalar(u === u0 ? -1 : 1));
}

/** Toit à deux pans, faîte parallèle à la façade. */
function saddle(f: Face, w: number, d: number, y: number, rise: number, color: number, wall: number, over = 0.4): void {
  const m = f.mass;
  m.poly([f.p(-over, y - 0.1, over), f.p(w + over, y - 0.1, over), f.p(w + over, y + rise, -d / 2), f.p(-over, y + rise, -d / 2)], color, f.n.clone().add(UP), 'tile');
  m.poly([f.p(-over, y - 0.1, -d - over), f.p(w + over, y - 0.1, -d - over), f.p(w + over, y + rise, -d / 2), f.p(-over, y + rise, -d / 2)], color, f.n.clone().negate().add(UP), 'tile');
  for (const [u, e] of [[0, -1], [w, 1]] as const) m.poly([f.p(u, y, 0), f.p(u, y, -d), f.p(u, y + rise - 0.1, -d / 2)], wall, f.t.clone().multiplyScalar(e));
}

/** Toit à la Mansart : brisis raide sur quatre côtés, terrasse, lucarnes. */
function mansard(f: Face, w: number, d: number, y: number, h: number, color: number, dormers: readonly number[]): void {
  const m = f.mass;
  const k = 1.5;
  const a = [f.p(-0.3, y, 0.3), f.p(w + 0.3, y, 0.3), f.p(w + 0.3, y, -d - 0.3), f.p(-0.3, y, -d - 0.3)];
  const b = [f.p(k, y + h, -k), f.p(w - k, y + h, -k), f.p(w - k, y + h, -d + k), f.p(k, y + h, -d + k)];
  const n = [f.n, f.t, f.n.clone().negate(), f.t.clone().negate()];
  for (let i = 0; i < 4; i++) m.poly([a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]], color, n[i], 'tile');
  m.poly([b[0], b[1], b[2], b[3]], 0x5a5f66, UP);
  for (const u of dormers) {
    f.block(u, u + 1.3, y + 0.5, y + 2.2, -1.5, -0.05, WHITE);
    f.rect(u + 0.15, u + 1.15, y + 0.75, y + 2, 0, GLASS);
    f.block(u - 0.12, u + 1.42, y + 2.2, y + 2.34, -1.5, 0.1, color);
  }
}

/** Haie taillée. */
function hedge(f: Face, u0: number, u1: number, h: number, w0 = -0.9, w1 = 0, color = 0x4f6b33): void {
  f.block(u0, u1, 0, h, w0, w1, color, 'rough', true);
}

/** Garde-corps de métal gris à deux lisses, le long de la piste. */
function railing(t: Site, s0: number, s1: number, lat: number, color = 0x8b9094): void {
  const n = Math.round((s1 - s0) / 2.4);
  for (let k = 0; k < n; k++) {
    const a = t.on(s0 + ((s1 - s0) * k) / n, lat);
    const b = t.on(s0 + ((s1 - s0) * (k + 1)) / n, lat);
    for (const y of [0.5, 0.98]) t.mass.tube(V(a.x, y, a.z), V(b.x, y, b.z), 0.035, color, 3);
    t.mass.tube(V(a.x, 0, a.z), V(a.x, 1, a.z), 0.04, color, 4);
  }
}

// ------------------------------------------------------------------ rues

function pavements(t: Site): void {
  const L = t.spline.length;
  const s0 = t.sAt([58, 95]);
  // trottoirs : dalles beiges puis pavés, de part et d'autre
  for (const e of [-1, 1]) {
    t.strip(s0, L, e * 8, e * 11.6, 0.09, 0x9a948a, 'chevron');
    t.strip(0, 84, e * 8, e * 11.6, 0.09, 0x9a948a, 'chevron');
    t.strip(s0, L, e * 7.88, e * 8, 0.09, 0xb4b0a6);
  }
  // branches hors course : début de l'Ohlsdorfer Straße, Himmelstraße
  t.flat([OHLS.at(-80, -6), OHLS.at(-9, -6), OHLS.at(-9, 6), OHLS.at(-80, 6)], 0.02, 0x676a6e);
  for (const e of [-1, 1]) t.flat([OHLS.at(-80, e * 6.4), OHLS.at(e > 0 ? -27 : -16, e * 6.4), OHLS.at(e > 0 ? -27 : -16, e * 11.4), OHLS.at(-80, e * 11.4)], 0.07, 0x9a948a, t.mass, 'chevron');
  t.flat([HIMMEL.at(15, -5.4), HIMMEL.at(95, -5.4), HIMMEL.at(95, 5.4), HIMMEL.at(10.5, 5.4)], 0.1, 0x676a6e);
  for (let u = 18; u < 70; u += 6) t.flat([HIMMEL.at(u, -0.1), HIMMEL.at(u + 3, -0.1), HIMMEL.at(u + 3, 0.1), HIMMEL.at(u, 0.1)], 0.12, 0xe8e6de, t.mass, 'none');
  for (const e of [-1, 1]) t.flat([HIMMEL.at(16, e * 5.6), HIMMEL.at(95, e * 5.6), HIMMEL.at(95, e * 9), HIMMEL.at(16, e * 9)], 0.14, 0x9a948a, t.mass, 'chevron');
  // barrières rouges et blanches en travers des deux branches
  for (const [ax, u] of [[OHLS, -21], [HIMMEL, 16]] as const) {
    const f = Face.on(t.mass, ax.at(u, -5), ax.at(u, 5), ax.at(u + (ax === OHLS ? 20 : -20), 0));
    for (let k = 0; k < 10; k++) f.block(k, k + 1, 0.62, 0.9, -0.05, 0.05, k % 2 ? WHITE : 0xc8352e, 'none', true);
    for (const k of [0.4, 5, 9.6]) f.block(k - 0.06, k + 0.06, 0, 0.62, -0.05, 0.05, 0x8b9094, 'none', true);
  }
  // passages piétons et lignes d'arrêt du carrefour
  for (const u of [80, 106.5]) for (let l = -5.2; l < 5; l += 1.2) t.flat([OHLS.at(u, l), OHLS.at(u + 2.8, l), OHLS.at(u + 2.8, l + 0.6), OHLS.at(u, l + 0.6)], 0.045, 0xe8e6de, t.paint, 'none');
  t.flat([OHLS.at(77.5, 0.3), OHLS.at(78, 0.3), OHLS.at(78, 5.8), OHLS.at(77.5, 5.8)], 0.045, 0xe8e6de, t.paint, 'none');
}

/** L’immeuble gris : enduit gris taupe, six niveaux de fenêtres étroites cerclées de blanc, attique sombre ; ailes blanches au nord. */
function building35(t: Site): void {
  const f = LINE.face(t.mass, 0, 64, 0);
  const g = f.at(1.6);
  const w = 25;
  const d = 14;
  const H = 19.4;
  const fl = 2.95;
  const y0 = 2.6;
  shell(g, w, d, 0, H, TAUPE, 'rough');
  // la partie gauche avance un peu, au-dessus du garage
  g.block(0, 7.4, 2.4, H, 0, 0.7, TAUPE, 'rough');
  g.rect(0, 7.4, 0, 2.4, 0.02, 0x4b4d4e);
  g.block(0, 7.4, 2.22, 2.42, 0, 0.8, WHITE);
  const left = g.at(0, 0.7);
  g.rect(0.7, 6.6, 0.05, 2.15, 0.05, 0x3a3f45);
  for (let k = 1; k < 5; k++) g.rect(0.7, 6.6, 0.05 + k * 0.42, 0.09 + k * 0.42, 0.07, 0x555b62);
  // soubassement sombre à droite, entrée encadrée de blanc
  g.rect(7.4, w, 0, 2.2, 0.03, 0x54534f);
  g.block(7.7, 10.4, 0, 4.6, 0, 0.35, WHITE);
  g.rect(8, 10.1, 0, 4.3, 0.38, 0x23282d);
  g.rect(8.3, 9, 0.2, 2.6, 0.42, 0x6b7a84);
  const slim: Opening = { panes: 1, frame: WHITE, glass: 0x3e4b57 };
  const columns = (q: Face, us: readonly number[]): void => {
    for (const u of us) {
      // encadrement blanc continu de haut en bas
      q.rect(u - 0.24, u + 1.44, y0 + 0.05, H - 0.75, 0.02, 0xe9e6dd);
      for (let k = 0; k < 5; k++) {
        q.rect(u - 0.02, u + 1.22, y0 + k * fl + 2.45, y0 + (k + 1) * fl + 0.18, 0.035, 0x8d8376);
        windowAt(q, u, y0 + 0.25 + k * fl, 1.2, 2.2, { ...slim, sill: null });
        q.rect(u + 0.05, u + 1.15, y0 + 0.95 + k * fl, y0 + 1 + k * fl, 0.09, 0x23282d);
      }
    }
  };
  columns(left, [1.1, 4.7]);
  columns(g, [11.3, 13.6, 16, 18.3, 20.7, 23]);
  g.block(-0.05, w + 0.05, H - 0.4, H, -0.1, 0.12, WHITE);
  // attique sombre en retrait
  const p = g.at(4.5, -1.8, H);
  shell(p, w - 4.5, d - 4, 0, 3, 0x4a4c4f);
  for (const u of [1, 5.4, 9.8, 14.2]) windowAt(p, u, 0.5, 3, 1.8, { panes: 3, frame: WHITE, glass: 0x8796a3, sill: null });
  p.block(-0.4, w - 4.1, 3, 3.25, -d + 4, 0.5, WHITE);
  g.block(4.4, w - 0.2, H, H + 0.9, -0.9, -0.8, 0x6f7479, 'none', true);
  // pignon sud, vu depuis l'Ulmenstraße
  const s = new Face(t.mass, g.p(0, 0, 0), g.n.clone().negate(), g.t.clone().negate());
  for (const u of [2.4, 6.4, 10.4]) for (let k = 0; k < 5; k++) {
    s.rect(u - 0.2, u + 1.4, y0 + k * fl, y0 + k * fl + 2.6, 0.02, WHITE);
    windowAt(s, u, y0 + 0.2 + k * fl, 1.2, 2.1, slim);
  }

  // aile blanche plus haute, panneaux taupe et loggias
  const a = f.at(26.6, 0.5);
  shell(a, 10.4, 14, 0, 24, WHITE);
  for (let k = 0; k < 7; k++) {
    const y = 2.6 + k * 3;
    windowAt(a, 0.9, y, 1.9, 1.7, { panes: 2, frame: 0x5b6066, glass: 0x6f8191, sill: null });
    a.rect(4.4, 6.2, y - 0.3, y + 2, 0.03, TAUPE);
    windowAt(a, 6.3, y - 0.2, 2.8, 2.1, { panes: 2, frame: 0x5b6066, glass: 0x4f5d69, sill: null });
    if (k > 0) balcony(a, 4.3, 9.6, y - 0.35, 1.2, 0x6a6660, k % 2 === 0, 0xd9d6ce);
  }
  a.rect(0, 10.4, 0, 2.3, 0.02, 0x6a6b6a);
  // corps blanc plus bas
  const b = f.at(37, -0.6);
  shell(b, 23, 13, 0, 18.6, WHITE);
  for (const u of [1.5, 6.4, 11.9, 17.2]) for (let k = 0; k < 5; k++) {
    windowAt(b, u, 3.1 + k * 3.05, 2.9, 1.8, { panes: 3, frame: 0x5b6066, glass: 0x8194a3, sill: null });
    if ((k + Math.round(u)) % 3 === 0) b.rect(u + 1.05, u + 1.9, 3.18 + k * 3.05, 4.8 + k * 3.05, 0.07, 0xa3907a);
  }
  b.rect(0, 23, 0, 2.4, 0.02, 0x8d8b85);
  for (const u of [2, 9, 16]) b.rect(u, u + 4, 0.1, 2.2, 0.05, 0x5b6066);
}

/** Rampe du garage, muret de béton, jardin de hautes herbes rousses, garde-corps au bord de la rue. */
function garden(t: Site): void {
  const f = LINE.face(t.mass, 0, 64, 0);
  const out = (u: number, w: number): P2 => {
    const p = f.p(u, 0, w);
    return [p.x, p.z];
  };
  // allée dallée du garage, jusqu'au trottoir
  t.flat([out(1.6, 0), out(12.6, 0), OHLS.at(17, -11.2), OHLS.at(3, -11.2)], 0.085, 0xa8a59d, t.mass, 'chevron');
  // muret et bac de béton
  const wall = (a: P2, b: P2, h: number): void => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    Face.on(t.mass, a, b, OHLS.at(20, 0)).block(0, len, 0, h, -0.3, 0, CONCRETE, 'rough', true);
  };
  wall(out(13.2, 0.6), out(13.2, 5.6), 1.9);
  wall(out(13.2, 5.6), out(17.4, 6.2), 1.5);
  wall(out(17.4, 6.2), out(24, 6.2), 1.1);
  wall(out(0.9, 1), out(0.9, 3), 1.2);
  // sol du jardin
  t.flat([out(13.4, 0), out(60, 0), OHLS.at(71, -11.6), OHLS.at(18, -11.6)], 0.05, LAWN);
  t.flat([out(22, 9), out(30, 12), out(29, 17), out(21, 14)], 0.07, 0x93a052);
  const grass = [0x9c5a37, 0x8a4c31, 0xb0744a, 0x7a5237, 0x99854a, 0x6d5a3a] as const;
  for (let i = 0; i < 230; i++) {
    const u = 17 + t.rand() * 52;
    const k = t.rand();
    const o = OHLS.at(u, -12.6 - k * k * 26);
    const q = [(o[0] - f.o.x) * f.n.x + (o[1] - f.o.z) * f.n.z, (o[0] - f.o.x) * f.t.x + (o[1] - f.o.z) * f.t.z];
    if (q[0] < 2.2 || q[1] < 14.6 || q[1] > 58) continue;
    if (q[0] > 9 && q[0] < 17 && q[1] > 21 && q[1] < 30) continue; // clairière
    t.tuft(o[0], o[1], 1.5, 0.9 + t.rand() * 0.7, 11, grass, 0.03);
    if (i % 5 === 0) t.bush(o[0], 0.45, o[1], 1.2, 0.85, 1.1, t.pick([0x8a4c31, 0x7a6a3c, 0x9c5a37]), 0);
  }
  for (const [u, l] of [[30, -17], [43, -20], [56, -15.5], [63, -22]] as const) {
    const [x, z] = OHLS.at(u, l);
    t.trees.push({ x, z, s: 0.46, sy: 0.5, yaw: u, color: t.pick([0xc4a045, 0xa9762f, 0x8f9a45]) });
  }
  railing(t, 6, 57, -8.4);
  // bornes à vélos, lampadaires de la rue
  for (let k = 0; k < 4; k++) {
    const [x, z] = OHLS.at(20 + k * 1.3, -10.6);
    t.mass.tube(V(x - 0.3, 0, z), V(x - 0.3, 0.85, z), 0.035, 0x8b9094, 4);
    t.mass.tube(V(x + 0.3, 0, z), V(x + 0.3, 0.85, z), 0.035, 0x8b9094, 4);
    t.mass.tube(V(x - 0.3, 0.85, z), V(x + 0.3, 0.85, z), 0.035, 0x8b9094, 4);
  }
  for (const [u, l] of [[-4, -9.2], [27, -9.2], [54, -9.2], [40, 9.2], [70, 9.2], [128, -9.2]] as const) {
    const [x, z] = OHLS.at(u, l);
    if (t.free(x, z, 8.6)) t.lamps.push({ x, z, yaw: OHLS.yaw + (l < 0 ? -Math.PI / 2 : Math.PI / 2) });
  }
  for (const [u, l, a] of [[11, -10.4, 1], [12.2, -10.2, 4], [36, -10.3, 2], [66, -10.2, 0.5], [30, 10.4, 5], [53, 10.2, 3]] as const) t.person(...OHLS.at(u, l), a, 0.09);
}

/** Immeuble de 1900 rouge vif : encadrements blancs, socle gris, balcons noirs à droite, toit de tuiles. */
function redHouse(t: Site): void {
  const f = OHLS.face(t.mass, -17.5, -2.6, -F);
  const w = 14.9;
  const red = 0xc23b2b;
  shell(f, w, 12, 0, 16.4, red);
  f.block(0, w, 0, 2.6, 0, 0.12, 0x8f9294, 'rough');
  for (const y of [2.6, 9.4]) f.block(0, w, y, y + 0.25, 0, 0.2, WHITE);
  const o: Opening = { panes: 2, frame: WHITE, glass: GLASS, trim: [WHITE, WHITE], jambs: true, sill: WHITE };
  for (const u of [0.9, 3.7, 6.5]) {
    windowAt(f, u, 0.8, 1.3, 1.3, { frame: WHITE, glass: GLASS });
    for (let k = 0; k < 4; k++) windowAt(f, u, 3.6 + k * 3.25, 1.35, 2, o);
  }
  // travée de balcons
  f.block(9.2, 13.8, 2.85, 16.4, 0, 0.18, red);
  for (let k = 0; k < 4; k++) {
    const y = 3.2 + k * 3.25;
    windowAt(f.at(0, 0.18), 9.8, y, 1.3, 2.4, { ...o, jambs: false });
    windowAt(f.at(0, 0.18), 11.9, y, 1.3, 2.4, { ...o, jambs: false });
    balcony(f, 9.3, 13.7, y - 0.05, 1.45, 0x25282c, false, 0xd8d5cd);
  }
  for (const u of [0.15, 8.5, 14.2]) for (let k = 0; k < 22; k++) f.rect(u, u + (k % 2 ? 0.55 : 0.38), 2.95 + k * 0.6, 3.4 + k * 0.6, 0.03, WHITE);
  f.block(-0.3, w + 0.3, 16.3, 16.8, 0, 0.6, WHITE);
  mansard(f, w, 12, 16.8, 2.8, 0x8f4a34, [2, 6.4, 10.8]);
  // pignon nord, à côté de l’immeuble gris
  const n = f.side(w, 1);
  for (let k = 0; k < 4; k++) windowAt(n, 2.6, 3.6 + k * 3.25, 1.2, 1.9, o);
}

/** Début de la rue, hors course : immeuble crème à balcons bleus, maison turquoise, brique sombre à lierre. */
function southBranch(t: Site): void {
  const cream = OHLS.face(t.mass, -72, -48, -F);
  shell(cream, 24, 12, 0, 18, 0xe7dcc4);
  cream.rect(0, 24, 0, 3.6, 0.04, 0x7a4b3a, 'brick');
  for (const u of [1, 7, 13, 19]) {
    cream.rect(u, u + 3.6, 0.5, 3.1, 0.08, 0x2f4f8c);
    cream.rect(u + 0.2, u + 3.4, 0.8, 2.8, 0.1, 0x8a9aa6);
  }
  for (let k = 0; k < 4; k++) {
    grid(cream, [1.2, 8.6, 13.6, 21], [4.6 + k * 3.3], 1.7, 2.1, { panes: 2, trim: [WHITE, WHITE], sill: WHITE });
    for (const u of [4.2, 16.6]) balcony(cream, u, u + 4, 4.4 + k * 3.3, 1.2, 0x2f4f9a, false, 0xe7dcc4);
  }
  mansard(cream, 24, 12, 18, 2.6, 0x8a4f3a, [3, 10, 18]);
  const blue = OHLS.face(t.mass, -44, -27, -F - 1);
  shell(blue, 17, 10, 0, 7.6, 0x58a7b4);
  grid(blue, [2, 5.4, 10.6, 13.8], [1.1, 4.5], 1.8, 1.7, { panes: 2 });
  blue.block(-0.2, 17.2, 7.5, 7.8, 0, 0.3, WHITE);
  hedge(OHLS.face(t.mass, -44, -20, -F + 0.6), 0, 22, 1.4);
  const brick = OHLS.face(t.mass, -78, -44, F);
  shell(brick, 34, 9, 0, 15, 0x5b3a3a, 'brick');
  grid(brick, span(2.2, 5.4, 6), [1.4, 5, 8.6, 12], 2.4, 1.7, { panes: 3, frame: WHITE });
  brick.rect(16.6, 17.6, 1, 14, 0.05, 0x9fb0ba);
  for (const u of [3.6, 14.8, 25]) ivyAt(brick, u, 2.6, 7, u);
}

/** Carrefour de la Himmelstraße. */
function crossing(t: Site): void {
  const m = t.mass;
  // maison d'angle blanche : corniche, toit d'ardoise à la Mansart
  const f = OHLS.face(m, 73, 86, -F - 0.2);
  shell(f, 13, 15, 0, 7.85, WHITE);
  const side = f.side(13, 1);
  const south = f.side(0, -1);
  const o: Opening = { panes: 2, frame: WHITE, glass: 0x4d5963, trim: [0xd9d6cd, 0xd9d6cd], jambs: true, sill: 0xd9d6cd };
  for (const u of [1.2, 5.7, 10]) for (const y of [1.3, 4.7]) windowAt(f, u, y, 1.7, 1.9, o);
  for (const q of [side, south]) for (const u of [1.4, 5, 8.6, 12]) for (const y of [1.3, 4.7]) windowAt(q, u, y, 1.5, 1.9, o);
  for (const [q, w] of [[f, 13], [side, 15], [south, 15]] as const) {
    q.block(0, w, 0, 0.7, 0, 0.06, 0x8f9294);
    q.block(0, w, 3.85, 4.05, 0, 0.1, 0xd9d6cd);
    q.block(-0.2, w + 0.2, 7.4, 7.8, 0, 0.4, WHITE);
  }
  mansard(f, 13, 15, 7.8, 3.6, 0x4b5563, [1.6, 5.8, 10]);
  for (const u of [3, 7, 11]) {
    side.block(u, u + 1.3, 8.3, 10, -1.5, -0.05, WHITE);
    side.rect(u + 0.15, u + 1.15, 8.55, 9.8, 0, GLASS);
  }
  hedge(f, 0.6, 12, 0.9, 0.7, 1.5, 0x3f5a34);
  // immeuble moderne de brique beige, à l'angle nord
  const g = OHLS.face(m, 107, 137, -F - 1);
  shell(g, 30, 13, 0, 17, 0xb39f86, 'brick');
  for (let k = 0; k < 5; k++) for (let i = 0; i < 8; i++) {
    const u = 1 + i * 3.65 + (k % 2) * 0.5;
    windowAt(g, u, 1.3 + k * 3.2, 1.6, 2, { panes: 2, frame: 0x4b4f54, glass: 0x6f8191, sill: null });
    if ((i + k) % 3 === 0) g.rect(u + 1.65, u + 2.5, 1.3 + k * 3.2, 3.3 + k * 3.2, 0.05, 0xd8cdb8);
  }
  const gs = g.side(0, -1);
  for (let k = 0; k < 5; k++) grid(gs, [1.4, 5, 8.8], [1.3 + k * 3.2], 1.6, 2, { panes: 2, frame: 0x4b4f54, glass: 0x6f8191 });
  // feux en potence au-dessus de la rue, boîte rouge, feu sur mât
  const signal = (x: number, y: number, z: number, yaw: number): void => {
    t.box(x, y, z, 0.42, 1.15, 0.34, yaw, 0x22262a);
    for (const [k, c] of [[0.36, 0xe23a2e], [0, 0x5c4a1c], [-0.36, 0x1d4a2c]] as const) t.box(x - Math.sin(yaw) * 0.2, y + k, z - Math.cos(yaw) * 0.2, 0.26, 0.26, 0.06, yaw, c);
  };
  for (const [u, l] of [[89, 8.9], [104, -8.9]] as const) {
    const [x, z] = OHLS.at(u, l);
    const [ex, ez] = OHLS.at(u, l * 0.42);
    m.tube(V(x, 0, z), V(x, 6.3, z), 0.13, 0x8b9094, 7, 0.1);
    m.tube(V(x, 6.3, z), V((x + ex) / 2, 7.1, (z + ez) / 2), 0.09, 0x8b9094, 6);
    m.tube(V((x + ex) / 2, 7.1, (z + ez) / 2), V(ex, 7.1, ez), 0.07, 0x8b9094, 6);
    signal(ex, 6.7, ez, OHLS.yaw);
    signal(x, 3.1, z, OHLS.yaw);
  }
  {
    const [x, z] = OHLS.at(88.5, -9.4);
    t.box(x, 0.85, z, 0.62, 1.1, 0.5, OHLS.yaw, 0xd1261f);
    t.box(x, 0.15, z, 0.2, 0.3, 0.2, OHLS.yaw, 0x8b9094);
  }
  // colonne d'affiches ronde, à l'angle est ; aplats de couleur inventés
  {
    const [x, z] = OHLS.at(3, 13.4);
    m.tube(V(x, 0, z), V(x, 3.3, z), 0.72, 0x5d6660, 10);
    const c = [0xe8b13a, 0x3f7fa8, 0xd8573f, 0xe9e4d6, 0x5f9a6a, 0x8a5aa0, 0xe9e4d6, 0x2f4f8c, 0xe07f45, 0xcfd6d8];
    for (let k = 0; k < 10; k++) {
      const a = (k * Math.PI) / 5;
      const n = V(Math.cos(a), 0, Math.sin(a));
      const q = (d: number, y: number): THREE.Vector3 => V(x + n.x * 0.73 - n.z * d, y, z + n.z * 0.73 + n.x * d);
      m.poly([q(-0.19, 0.7), q(0.19, 0.7), q(0.19, 1.75), q(-0.19, 1.75)], c[k], n);
      m.poly([q(-0.19, 1.85), q(0.19, 1.85), q(0.19, 2.9), q(-0.19, 2.9)], c[(k + 4) % 10], n);
    }
    m.add(new THREE.ConeGeometry(0.95, 0.55, 10), new THREE.Matrix4().setPosition(x, 3.55, z), 0x4c5650);
  }
  // arbres et voitures de la Himmelstraße
  for (const [u, l] of [[26, 7.6], [40, 7.6], [55, -7.8], [70, 7.6]] as const) {
    const [x, z] = HIMMEL.at(u, l);
    t.trees.push({ x, z, s: 0.7, yaw: u, color: 0xb9672c });
  }
  for (const [u, l, c] of [[22, -4.2, 0x2f3a45], [28.5, -4.2, 0xb9bdc0], [36, -4.2, 0x7f858b], [24, 4.2, 0x51303a], [33, 4.2, 0x23262b]] as const) {
    const [x, z] = HIMMEL.at(u, l);
    t.cars.push({ x, z, yaw: HIMMEL.yaw + (l > 0 ? Math.PI : 0), color: c, y: 0.1 });
  }
}

/** Côté est de l'Ohlsdorfer Straße : parc de stationnement, petites maisons blanches, immeuble de brique à balcons. */
function eastSide(t: Site): void {
  const m = t.mass;
  // cour, muret peint d'aplats abstraits
  t.flat([OHLS.at(14, 11.6), OHLS.at(36, 11.6), OHLS.at(36, 30), OHLS.at(14, 30)], 0.06, 0x74767a);
  const g = OHLS.face(m, 15, 36, 21);
  g.block(0, 21, 0, 2.2, -0.25, 0, 0xc9c5bb, 'none', true);
  const c = [0xe07f45, 0x4f93b8, 0xe8c53a, 0x7a5aa0, 0x5f9a6a, 0xd85a6a, 0x3f4a55];
  for (let k = 0; k < 17; k++) {
    const u = 0.4 + k * 1.18;
    g.shape([[u, 0.3 + (k % 3) * 0.12], [u + 1, 0.3], [u + 1.25, 1.1 + (k % 2) * 0.4], [u + 0.6, 1.9 - (k % 3) * 0.2], [u - 0.1, 1.2]], 0.02 + (k % 2) * 0.01, c[k % 7]);
  }
  for (const [u, col] of [[17.5, 0x2f3a45], [20.6, 0x23262b], [23.7, 0xf0efe9], [30, 0x8b9096]] as const) {
    const [x, z] = OHLS.at(u, 15);
    t.cars.push({ x, z, yaw: OHLS.yaw + Math.PI / 2, color: col });
  }
  // deux petites maisons blanches
  for (const [u, w, roof] of [[38, 9.4, 0x5b5f66], [49, 8.6, 0x9a5236]] as const) {
    const f = OHLS.face(m, u, u + w, F + 0.6);
    shell(f, w, 8, 0, 3.9, WHITE);
    saddle(f, w, 8, 3.9, 3.4, roof, WHITE);
    grid(f, [1, w - 3], [1.1], 1.5, 1.5, { panes: 2 });
    doorAt(f, w / 2 - 0.5, 1, 2.3, 0x3f5a44, { frame: WHITE });
  }
  // immeuble de brique rouge, porte bleue, balcons
  const f = OHLS.face(m, 60.5, 85, F + 0.8);
  const w = 24.5;
  shell(f, w, 11, 0, 12.6, 0xa2503c, 'brick');
  f.rect(0, w, 0, 0.7, 0.03, 0x7d4638, 'brick');
  const o: Opening = { panes: 2, frame: WHITE, glass: GLASS, sill: 0xb9b2a5 };
  for (const u of [1.2, 5, 15.2, 20.6]) for (let k = 0; k < 4; k++) windowAt(f, u, 1.3 + k * 3, 2.1, 1.6, o);
  for (let k = 0; k < 4; k++) {
    windowAt(f, 10.2, 1.1 + k * 3, 2.7, 1.9, { ...o, panes: 3 });
    if (k) {
      f.block(9.4, 13.8, k * 3 + 0.7, k * 3 + 1.6, 1, 1.1, 0x9a5a48, 'brick', true);
      f.block(9.4, 13.8, k * 3 + 0.55, k * 3 + 0.7, 0, 1.1, 0xd8d3c8);
      for (const u of [9.4, 13.7]) f.block(u, u + 0.1, k * 3 + 0.7, k * 3 + 1.6, 0, 1, 0x9a5a48, 'brick', true);
    }
  }
  f.block(17.9, 20, 0.2, 3.1, 0, 0.12, 0xd6c79e);
  f.rect(18.15, 19.75, 0.2, 2.8, 0.14, 0x1f3f9a);
  for (const u of [18.55, 19.1]) f.rect(u, u + 0.3, 0.8, 2.4, 0.16, 0xd8dde0);
  saddle(f, w, 11, 12.6, 3.2, 0x7d4a38, 0xa2503c);
  hedge(f, 0.5, 16.8, 1, 1.5, 2.4);
  // pignon nord, côté carrefour
  const n = f.side(w, 1);
  for (const u of [1.6, 6.6]) for (let k = 0; k < 4; k++) windowAt(n, u, 1.3 + k * 3, 1.9, 1.6, o);
  n.block(0, 11, 9.3, 10.2, 0.9, 1, 0x4a4f4c, 'none', true);
  n.block(0, 11, 9.15, 9.3, 0, 1, 0xd8d3c8);
  // arbres de la lisière et voitures en file, au nord du carrefour
  for (const [u, col] of [[107, 0x8b9096], [113.5, 0x23262b], [120, 0xb9bdc0]] as const) {
    const [x, z] = OHLS.at(u, 9.9);
    if (t.free(x, z, 9.3)) t.cars.push({ x, z, yaw: OHLS.yaw, color: col });
  }
  for (const [u, l] of [[92, 15], [101, 13.5], [111, 15], [120, 19], [101, 23], [142, -14], [150, -12.5], [146, -22]] as const) {
    const [x, z] = OHLS.at(u, l);
    if (t.free(x, z, 12)) t.trees.push({ x, z, s: 0.95, yaw: u, color: t.pick([0xc4a045, 0x8f9a45, 0xb9672c]) });
  }
}

/** Ulmenstraße, vers le nord : à droite les maisons blanches et leurs haies, à gauche les bureaux et la brique. */
function ulmen(t: Site): void {
  const m = t.mass;
  // immeuble blanc à balcons arrondis
  const a = ULMEN.face(m, 22.5, 37.5, F + 1.2);
  shell(a, 15, 12, 0, 13, WHITE);
  for (let k = 0; k < 4; k++) {
    const y = 0.9 + k * 3.05;
    windowAt(a, 1, y, 2.6, 2.1, { panes: 2, frame: 0x4b4f54, sill: null });
    windowAt(a, 10, y, 3.4, 2.1, { panes: 3, frame: 0x4b4f54, sill: null });
    windowAt(a, 5.2, y + 0.3, 2.2, 1.6, { panes: 1, frame: 0xd9d8d2, glass: 0xe4e3dd, sill: null });
    if (k) for (const c of [2.4, 11.6]) roundBalcony(a, c, y - 0.2, 2.5);
  }
  a.block(3, 12, 13, 15.6, -9, -3, 0xa9553d, 'none', true);
  windowAt(a.at(0, -3, 13), 4.5, 0.5, 2.4, 1.7, { panes: 2, sill: null });
  hedge(ULMEN.face(m, 23, 37, F - 0.1), 0, 9.5, 1.5);
  for (let k = 0; k < 4; k++) a.block(12.6, 14.6, 0, 0.8 - k * 0.2, 0, 0.5 + k * 0.4, 0xc9c5bb);

  // petite maison blanche à pignon d'ardoise, puis maison de brique peinte à toit de tuiles
  const b = ULMEN.face(m, 39.5, 48.5, F + 0.8);
  shell(b, 9, 10, 0, 4.6, WHITE, 'brick');
  gable(b, 9, 10, 4.6, 3.6, 0x4c525c, WHITE);
  grid(b, [0.9, 3.7, 6.5], [1.2], 1.4, 1.9, { panes: 2, trim: [0xd9d6cd, 0xd9d6cd] });
  windowAt(b, 3.8, 5, 1.3, 1.6, { panes: 2, sill: null });
  const c = ULMEN.face(m, 50, 65, F + 0.8);
  shell(c, 15, 10, 0, 5.6, 0xf3f3f0, 'brick');
  saddle(c, 15, 10, 5.6, 3.4, 0xb25f3c, WHITE);
  for (const u of [5.6, 8.6, 11.6]) {
    windowAt(c, u, 0.9, 1.6, 1.9, { rise: 0.3, frame: 0x3f4a50, panes: 2, sill: null });
    windowAt(c, u, 3.7, 1.6, 1.2, { rise: 0.2, frame: 0x3f4a50, panes: 3, sill: null });
  }
  c.rect(2.2, 3.6, 0.2, 2.7, 0.05, 0x2f3840);
  ivyAt(c, 1.2, 1.3, 3.2, 2);
  ivyAt(c, 4.5, 1.2, 3.4, 5);
  hedge(ULMEN.face(m, 39.5, 65, F - 0.4), 0, 8.4, 1.1);
  hedge(ULMEN.face(m, 39.5, 65, F - 0.4), 16, 25, 1);

  // immeuble blanc à balcons et volume en saillie, cube noir à l'angle
  const e = ULMEN.face(m, 66.5, 81.5, F + 0.8);
  shell(e, 15, 11, 0, 10.2, 0xeeede8);
  for (let k = 1; k < 3; k++) {
    windowAt(e, 1.2, 0.8 + k * 3.1, 2.4, 1.6, { panes: 2, frame: 0x4b4f54, sill: null });
    windowAt(e, 10, 0.8 + k * 3.1, 3, 1.8, { panes: 2, frame: 0x4b4f54, sill: null });
    balcony(e, 9, 14.4, k * 3.1 + 0.4, 1.2, 0xe2e1dc, true);
  }
  e.rect(1, 4.2, 0.1, 2.5, 0.04, 0x3a3f45);
  e.rect(6, 7.8, 0.1, 9.4, 0.05, 0x55616a);
  for (let k = 1; k < 12; k++) e.rect(6, 7.8, 0.1 + k * 0.78, 0.18 + k * 0.78, 0.07, 0xc9ced1);
  hedge(ULMEN.face(m, 66.5, 81.5, F - 0.2), 0.4, 3.6, 1.2, -0.8, 0);
  const q = ULMEN.face(m, 83, 91.5, F + 1.6);
  q.block(0, 8.5, 0, 9, -8, 0, 0x2d343b, 'none', true);
  q.rect(1, 3.2, 5.6, 8, 0.04, 0x6b7a86);
  q.rect(4.6, 7.6, 0.4, 3, 0.04, 0x55626c);

  // à gauche : bureaux de brique sombre et bandeaux blancs
  const l = ULMEN.face(m, 10, 40, -F - 0.8);
  shell(l, 30, 12, 0, 13.4, 0xdad8d2);
  l.rect(0, 30, 0, 3.4, 0.04, 0x54363a, 'brick');
  l.rect(3, 11, 0.4, 2.8, 0.07, DARK);
  for (let k = 0; k < 3; k++) {
    l.rect(0, 30, 4.4 + k * 3.2, 6.3 + k * 3.2, 0.04, 0x4c5964);
    for (let i = 0; i <= 15; i++) l.rect(i * 1.98, i * 1.98 + 0.14, 4.4 + k * 3.2, 6.3 + k * 3.2, 0.07, WHITE);
  }
  hedge(ULMEN.face(m, 10, 40, -F), 0, 29, 0.9);
  // petite maison claire, avant la pointe de brique
  const s = ULMEN.face(m, 43, 52, -F - 0.6);
  shell(s, 9, 7, 0, 6, 0xe9e2d2);
  saddle(s, 9, 7, 6, 3, 0x9a5236, 0xe9e2d2);
  grid(s, [1, 3.9, 6.8], [1.2, 3.9], 1.3, 1.5, { panes: 2, trim: [WHITE, WHITE] });

  // ormes jaunes au bord des trottoirs, voitures, public
  for (const [u, lat, k] of [[2, 11.5, 1], [21, 13, 0.85], [38.5, 11.4, 0.74], [49.3, 11.4, 0.8], [65.7, 11.3, 0.76], [6, -11.5, 0.9], [41.6, -11.4, 0.8], [55, -12, 0.75]] as const) {
    const [x, z] = ULMEN.at(u, lat);
    if (t.free(x, z, 9.6)) t.trees.push({ x, z, s: k, sy: k * 0.95, yaw: u * 3, color: t.pick([0xe0b83e, 0xcfae3f, 0xb3a640]) });
  }
  for (const [u, lat, col] of [[66, -14, 0x8b9096], [73, -14.4, 0x2b3440], [33, 9.8, 0x9aa0a5], [44, 9.8, 0x7d8ea0], [56, 9.8, 0xd9dcde], [72, 9.8, 0x8b2f2a], [22, -9.8, 0x9fc0a4], [34, -9.8, 0x3d4147]] as const) {
    const [x, z] = ULMEN.at(u, lat);
    if (t.free(x, z, 9.3)) t.cars.push({ x, z, yaw: ULMEN.yaw, color: col, y: 0.09 });
  }
  for (const [u, lat, y] of [[39, 10.3, 1], [66, 10.2, 4], [41, -10.2, 2]] as const) t.person(...ULMEN.at(u, lat), y, 0.09);
}

/** Balcon en demi-rond, garde-corps à lisses. */
function roundBalcony(f: Face, c: number, y: number, r: number): void {
  const n = 7;
  const at = (i: number, k = 1): [number, number] => [c - r * k * Math.cos((i * Math.PI) / n), r * 0.62 * k * Math.sin((i * Math.PI) / n)];
  const ring = Array.from({ length: n + 1 }, (_, i) => at(i));
  f.mass.poly(ring.map(([u, w]) => f.p(u, y, w)), 0xdedcd5, UP);
  f.mass.poly(ring.map(([u, w]) => f.p(u, y - 0.28, w)), 0xc9c7c0, V(0, -1, 0));
  for (let i = 0; i < n; i++) {
    const [a, b] = [ring[i], ring[i + 1]];
    const out = f.p((a[0] + b[0]) / 2 - c, 0, (a[1] + b[1]) / 2).sub(f.p(0, 0, 0));
    f.mass.poly([f.p(a[0], y - 0.28, a[1]), f.p(b[0], y - 0.28, b[1]), f.p(b[0], y, b[1]), f.p(a[0], y, a[1])], WHITE, out);
    for (const h of [0.35, 0.65, 0.98]) f.mass.tube(f.p(a[0], y + h, a[1]), f.p(b[0], y + h, b[1]), 0.035, 0x8b9094, 3);
    f.mass.tube(f.p(a[0], y, a[1]), f.p(a[0], y + 1, a[1]), 0.03, 0x8b9094, 3);
  }
}

/** Toit à deux pans, pignon sur rue. */
function gable(f: Face, w: number, d: number, y: number, rise: number, color: number, wall: number): void {
  f.shape([[0, y], [w, y], [w / 2, y + rise]], 0, wall, 'brick');
  f.at(0, -d).mass.poly([f.p(0, y, -d), f.p(w, y, -d), f.p(w / 2, y + rise, -d)], wall, f.n.clone().negate());
  for (const [u, e] of [[-0.35, -1], [w + 0.35, 1]] as const) f.mass.poly([f.p(u, y - 0.25, 0.35), f.p(u, y - 0.25, -d), f.p(w / 2, y + rise + 0.05, -d), f.p(w / 2, y + rise + 0.05, 0.35)], color, f.t.clone().multiplyScalar(e).add(UP), 'tile');
}

/** Immeubles du second plan, simples volumes à rangées de fenêtres. */
function backdrop(t: Site): void {
  const far = (x: number, z: number, w: number, d: number, h: number, yaw: number, c: number, roof: number, skin: Skin = 'none'): void => {
    const f = new Face(t.mass, V(x, 0, z), V(Math.cos(yaw), 0, -Math.sin(yaw)), V(Math.sin(yaw), 0, Math.cos(yaw)));
    shell(f, w, d, 0, h, c, skin);
    if (roof) saddle(f, w, d, h, 3.4, roof, c);
    for (let y = 1.4; y + 1.7 < h; y += 3.1) for (let u = 1.2; u + 1.4 < w; u += 2.9) f.rect(u, u + 1.4, y, y + 1.6, 0.04, 0x66747f);
    for (const q of [f.side(0, -1), f.side(w, 1)]) for (let y = 1.4; y + 1.7 < h; y += 3.1) for (const u of [2, 5, 8]) q.rect(u, u + 1.3, y, y + 1.6, 0.04, 0x66747f);
  };
  // au nord de la Himmelstraße et derrière le jardin (tournés vers l'est)
  const E = Math.PI / 2;
  far(-34, -8, 24, 11, 13, E, 0xd9cdb6, 0x8a4f3a);
  far(-30, -40, 22, 11, 15, E, 0xb46a50, 0x7d4a38, 'brick');
  far(-26, -80, 40, 11, 14, 0.06, 0xd8d3c8, 0x8a4f3a);
  far(30, -146, 22, 11, 14, 0.3, 0xa2503c, 0x7d4a38, 'brick');
  far(-14, -134, 26, 11, 16, 0.2, 0xe0dccf, 0);
  // entre l'Ohlsdorfer Straße et le bois, au sud de l'Ulmenstraße
  far(44, 32, 18, 9, 9, -E + 0.3, 0xd9d2c2, 0x9a5236);
  far(52, 62, 20, 9, 11, -E + 0.3, 0xa65a45, 0x6f4436, 'brick');
  far(-44, 82, 26, 11, 14, E - 0.4, 0xdcd4c2, 0x8a4f3a);
  far(-8, 136, 26, 11, 13, Math.PI, 0xa2503c, 0x7d4a38, 'brick');
  far(26, 146, 28, 11, 12, Math.PI, 0xe6e2d8, 0x8a4f3a);
}
