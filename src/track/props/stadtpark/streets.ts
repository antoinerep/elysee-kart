/**
 * Stadtpark : les rues du départ. Immeuble gris taupe et son jardin sauvage, voisin rouge de 1900, chaussées et fonds ;
 * le reste de l'Ohlsdorfer Straße est dans ohls.ts, l'Ulmenstraße dans ulmen.ts. Ni numéro, ni enseigne, ni vrai tag.
 */
import { Face, windowAt, type Opening, type Skin } from '../caventou/kit';
import { buildFabric, onRoad } from './fabric';
import { balcony, F, GLASS, mansard, shell, WHITE } from './kit';
import { SURFACE_LIMITS, type P2 } from './layout';
import { buildNorth } from './north';
import { crossing, eastSide, southBranch } from './ohls';
import { Axis, LOWER, OHLS, V, type Site } from './site';
import { buildSouth } from './south';
import { ulmen } from './ulmen';
import { buildWest } from './west';
import type { Steps } from '../../../core/steps';

const TAUPE = 0xa59b8d;
const CONCRETE = 0xb5b2aa;

/** Ligne de façade de l’immeuble gris : elle s'écarte de la rue vers le nord, d'où le jardin. */
const LINE = new Axis([-8.4, 12.5], [-5, -52]);

export function* buildStreets(t: Site): Steps<void> {
  pavements(t);
  yield;
  greyBlock(t);
  garden(t);
  redHouse(t);
  yield;
  southBranch(t);
  crossing(t);
  yield;
  eastSide(t);
  yield;
  ulmen(t);
  yield;
  buildWest(t);
  yield;
  buildNorth(t);
  yield;
  buildSouth(t);
  yield;
  yield* buildFabric(t);
}

/** Garde-corps de métal gris à deux lisses, le long d'une rue. */
export function railing(t: Site, ax: Axis, s0: number, s1: number, lat: number, color = 0x8b9094): void {
  const n = Math.round((s1 - s0) / 2.4);
  for (let k = 0; k < n; k++) {
    const [a, b] = [ax.at(s0 + ((s1 - s0) * k) / n, lat), ax.at(s0 + ((s1 - s0) * (k + 1)) / n, lat)];
    for (const y of [0.5, 0.98]) t.mass.tube(V(a[0], y, a[1]), V(b[0], y, b[1]), 0.035, color, 3);
    t.mass.tube(V(a[0], 0, a[1]), V(a[0], 1, a[1]), 0.04, color, 4);
  }
}

// ------------------------------------------------------------------ rues

/** Trottoirs de dalles, coupés à la bouche des rues ; bordures. */
function pavements(t: Site): void {
  const L = t.spline.length;
  const at = (p: P2): number => t.sAt(p);
  // [début, fin, bord extérieur à gauche, à droite, largeur du trottoir]
  const spans = [
    [at(SURFACE_LIMITS.gras) - L, at(SURFACE_LIMITS.square), 11.8, 11.8],
    [at(SURFACE_LIMITS.square), at(SURFACE_LIMITS.alster), 0, 11.8],
    [at(SURFACE_LIMITS.alster), at(SURFACE_LIMITS.cobbles) - 8, 11.8, 11.8],
    [at(SURFACE_LIMITS.ohls), at([111, -139]), 11.8, 11],
    [at([111, -139]), at([398, -227]), 11.8, 0],
    [at([466, 288]), at([353, 247]), 11.4, 0],
    [at([353, 247]), at(SURFACE_LIMITS.gras), 11.4, 0],
  ] as const;
  for (const [s0, s1, left, right] of spans)
    for (const [e, out] of [[-1, left], [1, right]] as const) {
      if (!out) continue;
      const n = Math.round((s1 - s0) / 4);
      for (let k = 0; k < n; k++) {
        const [a, b] = [s0 + ((s1 - s0) * k) / n, s0 + ((s1 - s0) * (k + 1)) / n];
        const p = t.on((a + b) / 2 + L, e * 10);
        if (onRoad(p.x, p.z, 0.2)) continue;
        t.strip(a + L, b + L, e * 8, e * out, 0.09, 0x9a948a, 'chevron');
        t.strip(a + L, b + L, e * 7.86, e * 8, 0.09, 0xb4b0a6);
      }
    }
  openLink(t);
}

/** Barrière rouge et blanche en travers d'une rue, à l'abscisse `u`, tournée vers `toward`. */
export function barrier(t: Site, ax: Axis, u: number, toward: 1 | -1, half = 5): void {
  const f = Face.on(t.mass, ax.at(u, -half), ax.at(u, half), ax.at(u + 20 * toward, 0));
  const n = Math.round(half * 2);
  for (const y of [0.42, 0.86]) for (let k = 0; k < n; k++) f.block(k, k + 1, y, y + 0.26, -0.05, 0.05, (k + (y > 0.5 ? 1 : 0)) % 2 ? WHITE : 0xc8352e, 'none', true);
  for (const k of [0.4, half, n - 0.4]) {
    f.block(k - 0.06, k + 0.06, 0, 1.2, -0.05, 0.05, 0x8b9094, 'none', true);
    f.block(k - 0.32, k + 0.32, 0, 0.12, -0.3, 0.3, 0x3a3d40, 'none', true);
    f.block(k - 0.13, k + 0.13, 1.2, 1.42, -0.09, 0.09, 0xf2a52a, 'none', true);
  }
}

/** Ohlsdorfer Straße de la fourche au carrefour : vraie rue, hors course, fermée par deux barrières. */
function openLink(t: Site): void {
  const band = (u0: number, u1: number, l0: number, l1: number, y: number, c: number, skin: Skin = 'rough', m = t.mass): void => t.flat([OHLS.at(u0, l0), OHLS.at(u1, l0), OHLS.at(u1, l1), OHLS.at(u0, l1)], y, c, m, skin);
  band(-3, 76, -6.4, 6.4, 0.02, 0x676a6e);
  for (const e of [-1, 1]) {
    band(4, 66, e * 6.4, e * 11.6, 0.085, 0x9a948a, 'chevron');
    band(4, 66, e * 6.3, e * 6.45, 0.12, 0xb4b0a6, 'none');
  }
  // pointe de la fourche : triangle d'herbe, pavés jusqu'aux façades
  t.flat([OHLS.at(-4, -6.4), OHLS.at(6, -11.6), LOWER.at(-2, -11.2), LOWER.at(-22, -11.2), LOWER.at(-22, -8)], 0.055, 0x8d877d, t.mass, 'chevron');
  for (let u = 6; u < 60; u += 6) band(u, u + 3, -0.1, 0.1, 0.04, 0xe8e6de, 'none', t.paint);
  barrier(t, OHLS, 4, -1);
  barrier(t, OHLS, 64, 1);
  for (let l = -5.2; l < 5; l += 1.2) t.flat([OHLS.at(67, l), OHLS.at(69.8, l), OHLS.at(69.8, l + 0.6), OHLS.at(67, l + 0.6)], 0.045, 0xe8e6de, t.paint, 'none');
  // voitures garées dans la rue
  for (const [u, l, c] of [[16, 5.2, 0x7f858b], [27, 5.2, 0x23262b], [33, 5.2, 0x9a2430], [44, 5.2, 0xc9cccd], [22, -5.2, 0x33383e], [38, -5.2, 0x2c3f5c]] as const) {
    const [x, z] = OHLS.at(u, l);
    if (t.free(x, z, 10)) t.cars.push({ x, z, yaw: OHLS.yaw + (l < 0 ? Math.PI : 0), color: c, y: 0.02 });
  }
}

/** L’immeuble gris : enduit gris taupe, six niveaux de fenêtres étroites cerclées de blanc, attique sombre ; aile blanche au nord. */
function greyBlock(t: Site): void {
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
  p.block(-0.4, w - 4.1, 3, 3.25, -d + 4, 0.5, 0xb4b5b4);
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
  // pignon nord, au-dessus des maisons basses
  const e = a.side(10.4, 1);
  for (const u of [1.6, 5.4, 9.2]) for (let k = 0; k < 7; k++) windowAt(e, u, 2.7 + k * 3, 2, 1.7, { panes: 2, frame: 0x5b6066, glass: 0x8194a3, sill: null });
  e.rect(0, 14, 0, 2.4, 0.02, 0x8d8b85);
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
  // sol du jardin, jusqu'au trottoir
  t.flat([out(13.4, 0), out(31, 0), OHLS.at(33, -10.4), OHLS.at(18, -10.4)], 0.1, 0x7a6a3e);
  t.flat([out(22, 9), out(30, 12), out(29, 17), out(21, 14)], 0.12, 0x93a052);
  /** Place libre du jardin : ni contre la façade, ni dans la clairière. */
  const wild = (x: number, z: number, margin: number): boolean => {
    const [w, u] = [(x - f.o.x) * f.n.x + (z - f.o.z) * f.n.z, (x - f.o.x) * f.t.x + (z - f.o.z) * f.t.z];
    if (w < 1.4 + margin || u < 13.8 + margin || u > 37 - margin) return false;
    return !(w > 9 - margin && w < 17 + margin && u > 21 - margin && u < 30 + margin);
  };
  const grass = [0x8f5a3c, 0x80503a, 0xa3704c, 0x755440, 0x94804c, 0x6d5a3a] as const;
  // fourré roux continu, plus haut en s'éloignant de la rue, puis hautes herbes qui en sortent
  for (let row = 0; row < 6; row++)
    for (let u = 19 + (row % 2) * 1.1; u < 31; u += 2.1 + row * 0.16) {
      const r = 1.15 + t.rand() * 0.35 + row * 0.05;
      const [x, z] = OHLS.at(u + t.rand() * 0.7, -11.7 - row * 1.9 - t.rand() * 0.5);
      if (wild(x, z, r)) t.bush(x, 0.3, z, r, 0.62 + row * 0.07 + t.rand() * 0.25, r, t.pick([0x8a5236, 0x7a5a38, 0x96603c, 0x7d6a40, 0x6f4a32]), 0);
    }
  for (let i = 0; i < 260; i++) {
    const k = t.rand();
    const [x, z] = OHLS.at(17 + t.rand() * 15, -10.8 - k * k * 15);
    if (wild(x, z, 0.8)) t.tuft(x, z, 1.2, 0.95 + t.rand() * 0.65, 7, grass, 0.1);
  }
  for (const [u, l] of [[30, -17], [37, -20]] as const) {
    const [x, z] = OHLS.at(u, l);
    t.trees.push({ x, z, s: 0.46, sy: 0.5, yaw: u, color: t.pick([0xc4a045, 0xa9762f, 0x8f9a45]) });
  }
  railing(t, OHLS, 14, 42, -8.4);
  railing(t, OHLS, 15, 57, 8.4);
  // bornes à vélos, lampadaires de la rue
  for (let k = 0; k < 4; k++) {
    const [x, z] = OHLS.at(12.6 + k * 1.3, -10.6);
    t.mass.tube(V(x - 0.3, 0, z), V(x - 0.3, 0.85, z), 0.035, 0x8b9094, 4);
    t.mass.tube(V(x + 0.3, 0, z), V(x + 0.3, 0.85, z), 0.035, 0x8b9094, 4);
    t.mass.tube(V(x - 0.3, 0.85, z), V(x + 0.3, 0.85, z), 0.035, 0x8b9094, 4);
  }
  for (const [u, l] of [[27, -9.2], [40, 9.2]] as const) {
    const [x, z] = OHLS.at(u, l);
    if (t.free(x, z, 8.6)) t.lamps.push({ x, z, yaw: OHLS.yaw + (l < 0 ? -Math.PI / 2 : Math.PI / 2) });
  }
  for (const [u, l, a] of [[9.4, -10.4, 1], [10.6, -10.2, 4], [36, -9.7, 2], [30, 10.4, 5]] as const) t.person(...OHLS.at(u, l), a, 0.09);
}

/** Immeuble de 1900 rouge vif : encadrements blancs, socle gris, balcons noirs à droite, toit de tuiles. */
function redHouse(t: Site): void {
  const f = LOWER.face(t.mass, -17.5, -2.6, -F);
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
