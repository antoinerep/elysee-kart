/**
 * Stadtpark : Ohlsdorfer Straße autour du départ et du carrefour, façades relevées. À droite du départ : bâtiment parme et
 * arbres têtards, maison basse de brique rose, long immeuble de brique à portes bleues. À gauche : maison blanche à toit
 * d'ardoise, klinker moderne, grand pignon de klinker. Au sud, hors course : maison bleue, maison blanche et sa clôture.
 */
import * as THREE from 'three';
import { Face, UP } from '../caventou/kit';
import { balcony, bay, chimney, door, dormer, F, frontBay, gable, grooves, hedge, IRON, ironFence, mansard, pane, panes, picket, pipe, rail, saddle, shell, skylight, WHITE } from './kit';
import { Axis, HIMMEL, OHLS, V, type Site } from './site';

/** Prolongement de la rue vers le nord, dans l'axe de la piste avant l'entrée du parc. */
export const NORTH = new Axis([45, -68], [80, -121]);

/** Côté est, du parc de stationnement au carrefour. */
export function eastSide(t: Site): void {
  const m = t.mass;
  // cour et muret peint d'aplats abstraits
  t.flat([OHLS.at(13, 11.6), OHLS.at(23, 11.6), OHLS.at(23, 27), OHLS.at(13, 27)], 0.06, 0x74767a);
  const g = OHLS.face(m, 13.4, 23, 21);
  g.block(0, 9.6, 0, 2.2, -0.25, 0, 0xc9c5bb, 'none', true);
  const c = [0xe07f45, 0x4f93b8, 0xe8c53a, 0x7a5aa0, 0x5f9a6a, 0xd85a6a, 0x3f4a55];
  for (let k = 0; k < 7; k++) {
    const u = 0.4 + k * 1.18;
    g.shape([[u, 0.3 + (k % 3) * 0.12], [u + 1, 0.3], [u + 1.25, 1.1 + (k % 2) * 0.4], [u + 0.6, 1.9 - (k % 3) * 0.2], [u - 0.1, 1.2]], 0.02 + (k % 2) * 0.01, c[k % 7]);
  }
  for (const [u, col] of [[17, 0xf0efe9], [20.2, 0x23262b]] as const) {
    const [x, z] = OHLS.at(u, 15);
    t.cars.push({ x, z, yaw: OHLS.yaw + Math.PI / 2, color: col });
  }
  parma(t, OHLS.face(m, 24.4, 40, 16.4), 15.6);
  pinkBrick(t, OHLS.face(m, 42, 57, 16), 15);
  redBrick(t, OHLS.face(m, 59, 86, 14.6), 27);
}

/** Bâtiment parme à deux niveaux : encadrements de brique, arbres têtards, cabanes grises, clôture noire. */
function parma(t: Site, f: Face, w: number): void {
  const m = f.mass;
  const wall = 0xb0aabb;
  const H = 6.7;
  shell(f, w, 9, 0, H, wall, 'none', 0x6f7073);
  f.block(-0.3, w + 0.3, H, H + 0.32, -9.3, 0.5, 0x8d9092, 'none', true);
  f.block(0, w, 3.35, 3.5, 0, 0.08, 0xc2bdca);
  for (const u of [1.6, 6, 9.6, 12.8]) {
    f.rect(u - 0.45, u + 2.25, 4.2, 5.8, 0.025, 0xa45a42, 'brick');
    pane(f, u, 4.2, 1.8, 1.6, { c: 2, frame: 0x363b40, glass: 0x55636d, sill: 0x9a5540 });
  }
  for (const u of [1, 3.4, 9, 11.4, 13.7]) pane(f, u, 0.95, 1.35, 1.95, { c: 1, frame: 0x363b40, glass: 0x6e7a80, sill: 0x8f8b98 });
  door(f, 6.6, 1.2, 2.5, 0x3a3f44, { glass: 0xa08a62 });
  pipe(f, w - 0.2, H);
  // cour : dalles, cabanes à toit plat, clôture
  m.poly([f.p(-0.5, 0.08, 0), f.p(w + 0.5, 0.08, 0), f.p(w + 0.5, 0.08, 4.6), f.p(-0.5, 0.08, 4.6)], 0x7b776c, UP, 'rough');
  for (const u of [3.8, 9.7]) {
    f.block(u, u + 3.4, 0, 1.75, 1.6, 3.1, 0xa9a9a4, 'none', true);
    for (let k = 1; k < 6; k++) f.rect(u, u + 3.4, k * 0.29, k * 0.29 + 0.025, 3.12, 0x85857f);
    f.block(u - 0.25, u + 3.65, 1.75, 1.88, 1.35, 3.45, 0xd3d4d2, 'none', true);
  }
  const g = f.at(0, 4.6);
  g.block(-0.4, w + 0.4, 0, 0.16, -0.12, 0.08, 0x8f8b82, 'none', true);
  ironFence(g, -0.4, w + 0.4, 1, 0.14);
  for (const u of [2.7, 7.6, 13.4]) pollard(t, f.p(u, 0, 3.75), u);
  pollard(t, f.p(9.05, 0, 3.75), 9);
}

/** Arbre têtard : tronc noueux, moignons, gerbe de rameaux nus. */
function pollard(t: Site, o: THREE.Vector3, seed: number): void {
  const m = t.mass;
  const bark = 0x55483a;
  const h = 3.5 + (seed % 3) * 0.2;
  const at = (x: number, y: number, z: number): THREE.Vector3 => V(o.x + x, y, o.z + z);
  m.tube(at(0, 0, 0), at(0.08, h * 0.55, 0.04), 0.3, bark, 6, 0.25);
  m.tube(at(0.08, h * 0.55, 0.04), at(0, h, 0), 0.25, 0x5f5140, 6, 0.36);
  for (let i = 0; i < 5; i++) {
    const a = seed + i * 1.257;
    const tip = at(Math.cos(a) * 0.75, h + 0.75, Math.sin(a) * 0.75);
    m.tube(at(0, h - 0.15, 0), tip, 0.2, bark, 4, 0.15);
    t.bush(tip.x, tip.y, tip.z, 0.24, 0.22, 0.24, 0x4c4034, 0);
    for (let k = 0; k < 11; k++) {
      const b = a + (t.rand() - 0.5) * 2.4;
      const r = 0.35 + t.rand() * 0.75;
      const end = tip.clone().add(V(Math.cos(b) * r, 1.5 + t.rand() * 1.3, Math.sin(b) * r));
      const n = V(Math.sin(b), 0, -Math.cos(b));
      const s = V(Math.cos(b + 0.7), 0, Math.sin(b + 0.7)).multiplyScalar(0.035);
      const pts = [tip.clone().sub(s), tip.clone().add(s), end];
      m.poly(pts, 0x7a6650, n);
      m.poly(pts, 0x6b5944, n.clone().negate());
    }
  }
}

/** Maison basse de brique rose : pignon central, tuiles rouges, fenêtres à cadre vert sombre, pelouse. */
function pinkBrick(t: Site, f: Face, w: number): void {
  const brick = 0xb5786a;
  const [d, H, r] = [9, 3.3, 3.2];
  shell(f, w, d, 0, H, brick, 'brick');
  saddle(f, w, d, H, r, 0xb04f36, brick, 0.35, 'brick');
  f.rect(0, w, 0, 0.55, 0.02, 0x9b9a92, 'rough');
  const b = frontBay(f, 5, 10.4, 0, 5.9, 2, 6, brick, 0xb04f36, 'brick');
  b.rect(0, 5.4, 0, 0.55, 0.02, 0x9b9a92, 'rough');
  // frise de briques sous les rives
  for (let k = 0; k < 9; k++) for (const e of [0, 1]) {
    const a = 0.15 + k * 0.28;
    b.rect(e ? 5.4 - a - 0.16 : a, e ? 5.4 - a : a + 0.16, 5.55 + k * 0.207, 5.85 + k * 0.207, 0.05, 0x9a5b4d);
  }
  const green = 0x1f4636;
  const sash = (g: Face, u: number, y: number, wd: number, h: number): void => {
    g.rect(u - 0.1, u + wd + 0.1, y - 0.1, y + h + 0.1, 0.028, green);
    pane(g, u, y, wd, h, { c: 2, r: 2, glass: 0x7e8f98, sill: 0xa9a59b });
    g.rect(u - 0.15, u + wd + 0.15, y + h + 0.1, y + h + 0.36, 0.02, 0x9a5b4d, 'brick');
  };
  for (const u of [0.6, 2.8, 11.1, 13.2]) sash(f, u, 1.05, 1.25, 1.65);
  for (const u of [0.8, 3.3]) {
    sash(b, u, 1.05, 1.3, 1.65);
    sash(b, u + 0.15, 3.9, 1.05, 1.35);
  }
  for (const u of [1.6, 12.3]) skylight(f, u, 1.1, d, H, r, 0.45, 0.68, 0.35);
  pipe(f, 0.05, H, 0x9aa3a6);
  pipe(f, w - 0.16, H, 0x9aa3a6);
  const s = f.side(0, -1);
  pane(s, 4, 4, 0.9, 1.1, { c: 1, r: 2 });
  // pelouse et bordure
  f.mass.poly([f.p(-1, 0.09, 0), f.p(w + 1, 0.09, 0), f.p(w + 1, 0.09, 4.4), f.p(-1, 0.09, 4.4)], 0x7f9a48, UP, 'rough');
  f.block(-1, w + 1, 0, 0.2, 4.3, 4.45, 0x9b978c, 'none', true);
  for (const u of [-0.4, 11.6, 14.6]) {
    const p = f.p(u, 0, 0.7);
    t.bush(p.x, 0.45, p.z, 0.7, 0.55, 0.6, 0x5f7a3c, 0);
  }
}

/** Long immeuble de brique rouge : fenêtres blanches, loggias saillantes, portes bleues sous encadrement de pierre. */
function redBrick(t: Site, f: Face, w: number): void {
  const m = f.mass;
  const brick = 0xa3523e;
  const [d, H, fl] = [10, 13.2, 3.1];
  const main = w - 4.2;
  shell(f, main, d, 0, H, brick, 'brick');
  // toit bas à croupes, débord sombre
  const e = [f.p(-0.6, H, 0.6), f.p(main + 0.6, H, 0.6), f.p(main + 0.6, H, -d - 0.6), f.p(-0.6, H, -d - 0.6)];
  const top = [f.p(4, H + 1.7, -d / 2), f.p(main - 4, H + 1.7, -d / 2)];
  const tile = 0x5d4a44;
  m.poly([e[0], e[1], top[1], top[0]], tile, f.n.clone().add(UP), 'tile');
  m.poly([e[2], e[3], top[0], top[1]], tile, f.n.clone().negate().add(UP), 'tile');
  m.poly([e[1], e[2], top[1]], tile, f.t.clone().add(UP), 'tile');
  m.poly([e[3], e[0], top[0]], tile, f.t.clone().negate().add(UP), 'tile');
  f.block(-0.6, main + 0.6, H - 0.16, H, 0, 0.6, 0x4d4a48);
  chimney(f, main - 5, -2.4, H + 0.5, H + 2.4, 0x7d4a3c);
  const o = { c: 1, r: 1, glass: 0x7b8a94, sill: 0x6d3a2e };
  for (let k = 0; k < 4; k++) {
    const y = 1.45 + k * fl;
    for (const u of [0.5, 7.1, 9.6, 12.4, 19]) {
      if (k === 0 && (u === 9.6 || u === 19)) continue;
      pane(f, u, y, u < 1 ? 1.9 : 1.35, 1.5, { ...o, c: u < 1 ? 2 : 1 });
      f.rect(u - 0.1, u + (u < 1 ? 2 : 1.45), y + 1.5, y + 1.75, 0.015, 0x84402f, 'brick');
    }
    for (const u of [3.1, 14.8]) loggia(f, u, y, k > 0, brick);
    pane(f, 21.1, y, 1.2, 1.5, o);
  }
  for (const u of [9.5, 18.9]) blueDoor(f, u);
  // annexe basse à terrasse, au nord
  const a = f.at(main, -0.5);
  shell(a, 4.2, d - 1, 0, 6.6, brick, 'brick');
  rail(a, 0, 4.2, 6.6, 0x4a4f4c, 0, 1, 0.25);
  rail(a.side(4.2, 1), 0, d - 1, 6.6, 0x4a4f4c, 0, 1, 0.3);
  for (const y of [1.45, 1.45 + fl]) {
    pane(a, 0.4, y, 0.75, 1.5, { ...o, r: 3 });
    pane(a, 2.2, y, 1.4, 1.5, o);
    panes(a.side(4.2, 1), [1.2, 5.6], [y], 1.5, 1.5, o);
  }
  const n = f.side(main, 1);
  panes(n, [1.8, 6.4], [1.45 + 2 * fl, 1.45 + 3 * fl], 1.5, 1.5, o);
  panes(f.side(0, -1), [1.8, 6.4], [1.45, 1.45 + fl, 1.45 + 2 * fl, 1.45 + 3 * fl], 1.5, 1.5, o);
  // muret de brique sombre, main courante, haies hautes, allées des portes laissées libres
  for (const [u0, u1] of [[-0.6, 8.7], [11.5, 18.1], [20.9, w + 0.6]] as const) {
    f.block(u0, u1, 0, 0.62, 1.9, 2.25, 0x6d3f33, 'brick', true);
    f.block(u0, u1, 0.62, 0.7, 1.86, 2.3, 0x8d5a49, 'none', true);
    m.tube(f.p(u0, 0.98, 2.1), f.p(u1, 0.98, 2.1), 0.03, 0x7d8486, 4);
    m.poly([f.p(u0, 0.55, 0), f.p(u1, 0.55, 0), f.p(u1, 0.55, 1.95), f.p(u0, 0.55, 1.95)], 0x6f8a44, UP, 'rough');
    const len = u1 - u0;
    for (let k = 0; k < Math.round(len / 1.05); k++) {
      const p = f.p(u0 + 0.6 + k * 1.05, 0, 0.95);
      t.bush(p.x, 1.05, p.z, 0.75, 0.72, 0.7, t.pick([0x3c5a2c, 0x476835, 0x35522a]), 0);
    }
  }
}

function loggia(f: Face, u: number, y: number, out: boolean, brick: number): void {
  // renfoncement sombre, porte-fenêtre blanche au fond
  f.rect(u, u + 3.3, y - 0.45, y + 1.95, 0.02, 0x4a2a22, 'brick');
  pane(f, u + 0.5, y - 0.2, 2.3, 1.85, { c: 3, glass: 0x5d6b75, sill: null });
  if (!out) return rail(f, u, u + 3.3, y - 0.45, 0x3a3d3c, 0.2, 0.8);
  f.block(u, u + 3.3, y - 0.62, y - 0.42, 0, 1.25, 0xd3cfc4);
  f.block(u, u + 3.3, y - 0.42, y + 0.5, 1.12, 1.25, brick, 'brick', true);
  for (const a of [u, u + 3.18]) f.block(a, a + 0.12, y - 0.42, y + 0.5, 0, 1.15, brick, 'brick', true);
  f.block(u - 0.03, u + 3.33, y + 0.56, y + 0.62, 1.1, 1.2, 0x3a3d3c, 'none', true);
}

function blueDoor(f: Face, u: number): void {
  const stone = 0xc3b594;
  f.block(u - 0.45, u + 2, 0, 3.35, 0, 0.12, stone);
  f.block(u - 0.25, u + 1.8, 0.4, 3.1, 0.1, 0.17, 0xad9f80);
  const b = f.at(0, 0.18);
  b.rect(u, u + 1.55, 0.3, 2.9, 0, 0x1f3f9a);
  b.rect(u + 0.1, u + 1.45, 2.5, 2.8, 0.015, 0x8fa0ad);
  for (const a of [u + 0.42, u + 0.72, u + 1.02]) b.rect(a, a + 0.14, 1.1, 2.2, 0.015, 0xe6eaea);
  f.block(u - 0.4, u + 1.95, 0, 0.3, 0, 1.2, 0x9a978e);
}

/** Carrefour de la Himmelstraße et rive ouest jusqu'à l'entrée du parc. */
export function crossing(t: Site): void {
  const m = t.mass;
  // petite maison blanche à tuiles rouges, derrière une grande haie
  const s = OHLS.face(m, 62.4, 70.6, -F - 5.4);
  shell(s, 8.2, 9, 0, 3.6, 0xf1f0ec);
  saddle(s, 8.2, 9, 3.6, 3.7, 0x9c4a34, 0xf1f0ec);
  const sn = s.side(8.2, 1);
  pane(sn, 4, 4, 1.1, 1.3, { c: 2, r: 3 });
  const hf = OHLS.face(m, 59, 71.4, -F - 0.2);
  for (let k = 0; k < 9; k++) {
    const p = hf.p(0.6 + k * 1.4, 0, -1 - (k % 2) * 0.4);
    t.bush(p.x, 1.15, p.z, 1.15, 1.45, 1.1, t.pick([0x4a5f34, 0x5a6a3a, 0x3f5530]), 1);
  }
  whiteCorner(OHLS.face(m, 73, 86, -F - 1.4), 13);
  modernKlinker(OHLS.face(m, 107, 137, -F - 1), 30);
  gableKlinker(t, NORTH.face(m, 46, 65, -F - 3), 19);
  creamWithTurret(HIMMEL.face(m, 20, 36, 10.4), 16);
  signals(t);
  // angle ouest pavé jusqu'aux façades
  t.flat([OHLS.at(84, -8), OHLS.at(84, -13), HIMMEL.at(17, -9), HIMMEL.at(17, -5.6), HIMMEL.at(8, -5.6)], 0.085, 0x9a948a, m, 'chevron');
  t.flat([OHLS.at(103, -9), OHLS.at(137, -9), OHLS.at(137, -12.6), OHLS.at(107, -12.6), HIMMEL.at(18, 9), HIMMEL.at(18, 5.5)], 0.085, 0x9a948a, m, 'chevron');
  // arbres et voitures de la Himmelstraße
  for (const [u, l] of [[41, 7.8], [55, -7.8], [70, 7.8], [28, -8.4]] as const) {
    const [x, z] = HIMMEL.at(u, l);
    if (t.free(x, z, 12)) t.trees.push({ x, z, s: 0.7, yaw: u, color: t.pick([0xb9672c, 0x9a7a35, 0xa8963a]) });
  }
  for (const [u, l, c] of [[22, -4.2, 0x2f3a45], [28.5, -4.2, 0xb9bdc0], [36, -4.2, 0x7f858b], [24, 4.2, 0x51303a], [33, 4.2, 0x23262b]] as const) {
    const [x, z] = HIMMEL.at(u, l);
    t.cars.push({ x, z, yaw: HIMMEL.yaw + (l > 0 ? Math.PI : 0), color: c, y: 0.1 });
  }
  north(t);
}

/** Maison d'angle blanche à deux niveaux : corniches à fronton, toit d'ardoise noire à la Mansart, jardinières. */
function whiteCorner(f: Face, w: number): void {
  const [d, H] = [13.6, 8];
  const slate = 0x323a45;
  const trim = 0xc9c7bf;
  shell(f, w, d, 0, H, 0xf3f2ee);
  const o = { c: 2, r: 2, glass: 0x56646c, band: trim };
  const side = f.side(w, 1);
  const south = f.side(0, -1);
  for (const [q, l, us] of [[f, w, [1, 4.2, 7.4, 10.6]], [side, d, [1.5, 5, 8.5, 11.6]], [south, d, [2, 6, 10]]] as const) {
    q.rect(0, l, 0, 0.8, 0.03, 0xd2d0c9);
    q.block(0, l, 4, 4.12, 0, 0.1, trim);
    q.block(0, l, 4.3, 4.38, 0, 0.07, trim);
    q.block(-0.2, l + 0.2, 7.55, 7.95, 0, 0.42, 0xf3f2ee);
    q.block(-0.35, l + 0.35, 7.95, 8.08, 0, 0.6, 0x3a3f44);
    for (const u of us) {
      pane(q, u, 4.9, 1.25, 1.85, { ...o, hood: trim });
      if (q === f && u === 4.2) continue;
      pane(q, u, 1.35, 1.25, 1.85, o);
      // petit fronton triangulaire au-dessus des baies du bas
      q.block(u - 0.3, u + 1.55, 3.45, 3.55, 0, 0.16, trim);
      q.shape([[u - 0.28, 3.55], [u + 1.53, 3.55], [u + 0.62, 3.88]], 0.1, trim);
    }
  }
  door(f, 4.2, 1.3, 2.9, 0xe6e5df, { frame: trim, glass: 0x7b8a92 });
  f.block(3.9, 5.8, 3.4, 3.55, 0, 0.3, trim);
  mansard(f, w, d, 8.05, 3.5, slate, [1, 4.2, 7.4, 10.6], 0x4a4644);
  for (const u of [2.2, 5.6, 9]) dormer(side, u, 8.05, slate, 0x4a4644);
  pipe(f, w - 0.3, 8, 0x33373b);
  // jardinières et grille noire sur le trottoir
  f.block(5.9, w, 0, 0.35, 0.3, 1.5, 0xa29f96, 'none', true);
  ironFence(f.at(0, 1.5), 0, 3.6, 0.8);
  ironFence(f.at(0, 1.5), 5.9, w, 0.75, 0.3);
  const plants = [[6.6, 0x5a7a3a], [8.2, 0x6f8a45], [10.2, 0x4f6f35], [12, 0x7f8a45]] as const;
  for (const [u, c] of plants) f.block(u - 0.35, u + 0.35, 0.35, 0.95, 0.5, 1.15, c, 'rough', true);
  f.block(3.4, 3.8, 0, 1.5, 0.5, 0.9, 0x7a3f33, 'rough', true);
}

/** Immeuble moderne de klinker brun-beige : baies décalées, panneaux blancs, balcons vitrés d'angle, socle gris. */
function modernKlinker(f: Face, w: number): void {
  const brick = 0x968270;
  const [d, H] = [13, 17];
  shell(f, w, d, 0, H, brick, 'brick');
  f.rect(0, w, 0, 3.3, 0.03, 0x8d8c88);
  for (const u of [1.5, 7, 12.5, 18, 23.5]) pane(f, u, 0.5, 4.2, 2.3, { c: 3, frame: 0x4b4f54, glass: 0x4f5d66, sill: null });
  const o = { c: 2, frame: 0x4b4f54, glass: 0x6f8191, sill: 0x5b534b };
  for (let k = 0; k < 4; k++) {
    const y = 4.4 + k * 3.2;
    for (let i = 0; i < 8; i++) {
      const u = 1.2 + i * 3.55 + (k % 2) * 0.7;
      const wide = (i + k) % 3 === 0;
      pane(f, u, y, wide ? 1.4 : 1.25, 1.95, o);
      if (wide) f.rect(u + 1.42, u + 2.5, y, y + 1.95, 0.04, 0xd9d5cc);
    }
  }
  f.block(-0.05, w + 0.05, H - 0.15, H + 0.1, -0.2, 0.12, 0x6d6862);
  const s = f.side(0, -1);
  s.rect(0, d, 0, 3.3, 0.03, 0x8d8c88);
  pane(s, 1, 0.5, 4.6, 2.3, { c: 3, frame: 0x4b4f54, glass: 0x4f5d66, sill: null });
  for (let k = 0; k < 4; k++) {
    const y = 4.4 + k * 3.2;
    for (const [i, u] of [1, 5.2, 9.4].entries()) {
      pane(s, u, y, 1.5, 1.95, o);
      if ((i + k) % 2) s.rect(u + 1.52, u + 2.6, y, y + 1.95, 0.04, 0xd9d5cc);
    }
  }
}

/** Immeuble de klinker brun foncé à grand pignon : loggias, petits carreaux blancs, tuiles rouges, haie et piliers. */
function gableKlinker(t: Site, f: Face, w: number): void {
  const brick = 0x584039;
  const [H, r] = [9.9, 8];
  const o = { c: 3, r: 3, sill: 0x3f2d29 };
  // aile longue, toit rouge
  shell(f, w, 11, 0, H, brick, 'brick');
  saddle(f, w, 11, H, 5, 0xa8492f, brick, 0.3, 'brick');
  const g = f.at(1.5, 1.2);
  const gw = 12;
  shell(g, gw, 6, 0, H, brick, 'brick');
  gable(g, gw, 8, H, r, 0xa8492f, brick, 'brick', 0.45);
  for (const y of [3.1, 6.4]) g.block(0, gw, y, y + 0.16, 0, 0.06, 0x3f2d29);
  for (const y of [1, 4.1, 7.4]) {
    for (const u of [0.8, 9.6]) pane(g, u, y, 1.7, 1.6, o);
    for (const u of [3.6, 6.4]) {
      // loggias creusées, jardinières
      g.rect(u, u + 2.1, y - 0.3, y + 1.8, 0.02, 0x2a2220);
      pane(g, u + 0.35, y - 0.05, 1.4, 1.6, { c: 2, r: 2, sill: null, glass: 0x3e4a52 });
      g.block(u, u + 2.1, y - 0.3, y + 0.35, 0, 0.12, 0x4a3630, 'brick');
      if (y > 2) g.block(u + 0.1, u + 2, y + 0.35, y + 0.55, 0, 0.3, 0x5a7a3a, 'rough');
    }
  }
  for (const u of [3, 4.7, 6.4, 8.1]) pane(g, u, H + 1, 0.95, 1.25, { c: 2, r: 2, sill: null });
  for (const u of [5.05, 6.25]) pane(g, u, H + 3.7, 0.7, 1.05, { c: 1, r: 2, sill: null });
  for (const y of [1, 4.1, 7.4]) pane(f, 15, y, 2.6, 1.6, { ...o, c: 4 });
  // haie, piliers de brique
  const e = f.at(0, 3.3);
  for (let k = 0; k < 6; k++) {
    e.block(k * 3.7, k * 3.7 + 0.5, 0, 1.5, -0.5, 0, 0x5d4038, 'brick', true);
    if (k < 5) hedge(e, k * 3.7 + 0.5, k * 3.7 + 3.7, 1.35, -0.75, -0.05, 0x5a7a38);
  }
  for (const [u, l] of [[43.5, -10.4], [64, -10.6]] as const) {
    const [x, z] = NORTH.at(u, l);
    if (t.free(x, z, 9.6)) t.trees.push({ x, z, s: 0.8, sy: 0.92, yaw: u, color: t.pick([0x8f9a45, 0xb3a640]) });
  }
}

/** Au-delà de l'entrée du parc : la rue file vers le nord entre immeubles et lisière. */
function north(t: Site): void {
  t.flat([NORTH.at(64, -5.6), NORTH.at(150, -5.6), NORTH.at(150, 5.6), NORTH.at(76, 5.6)], 0.02, 0x676a6e);
  t.flat([NORTH.at(66, -5.8), NORTH.at(150, -5.8), NORTH.at(150, -11), NORTH.at(66, -11)], 0.09, 0x9a948a, t.mass, 'chevron');
  for (let u = 84; u < 145; u += 7) t.flat([NORTH.at(u, -0.1), NORTH.at(u + 3, -0.1), NORTH.at(u + 3, 0.1), NORTH.at(u, 0.1)], 0.04, 0xe8e6de, t.mass, 'none');
  const f = Face.on(t.mass, NORTH.at(82, -5), NORTH.at(82, 5), NORTH.at(60, 0));
  for (let k = 0; k < 10; k++) f.block(k, k + 1, 0.62, 0.9, -0.05, 0.05, k % 2 ? WHITE : 0xc8352e, 'none', true);
  for (const k of [0.4, 5, 9.6]) f.block(k - 0.06, k + 0.06, 0, 0.62, -0.05, 0.05, 0x8b9094, 'none', true);
  const b = NORTH.face(t.mass, 70, 100, -17);
  shell(b, 30, 11, 0, 11.5, 0x8d4a3a, 'brick');
  saddle(b, 30, 11, 11.5, 4.4, 0xa8492f, 0x8d4a3a, 0.3, 'brick');
  panes(b, [1.4, 5.2, 9, 12.8, 16.6, 20.4, 24.2, 27.4], [1.3, 4.6, 7.9], 1.7, 1.6, { c: 2, r: 2 });
  for (const [u, l] of [[78, -9.4], [90, -9.4], [104, -9.6], [118, -10], [132, -10]] as const) {
    const [x, z] = NORTH.at(u, l);
    if (t.free(x, z, 11)) t.trees.push({ x, z, s: 0.85, yaw: u, color: t.pick([0xc4a045, 0x8f9a45, 0xb9672c]) });
  }
  for (const [u, l, c] of [[90, -4.4, 0x23262b], [97, -4.4, 0xe8e8e4], [94, 4.4, 0x8b9096]] as const) {
    const [x, z] = NORTH.at(u, l);
    t.cars.push({ x, z, yaw: NORTH.yaw, color: c });
  }
}

/** Immeuble crème de 1900 au fond du carrefour : balcons noirs, tourelle d'angle à toit pointu. */
function creamWithTurret(f: Face, w: number): void {
  const wall = 0xe6dcc3;
  const H = 16.6;
  shell(f, w, 12, 0, H, wall);
  grooves(f, w, 0.6, 3.6, 0xcfc4aa, 0.6);
  f.block(0, w, 3.8, 4.05, 0, 0.18, WHITE);
  for (let k = 0; k < 4; k++) {
    const y = 4.7 + k * 3.05;
    for (const u of [9.4, 11.8, 14.2]) pane(f, u, y, 1.2, 1.9, { c: 2, r: 2, band: WHITE });
    pane(f, 5.2, y, 2.4, 2.1, { c: 3, r: 2, band: WHITE });
    balcony(f, 4.6, 8.2, y - 0.1, 1.2, IRON, false, WHITE, 0.3);
  }
  for (const u of [1, 5, 9.4, 12.4]) pane(f, u, 1, 1.6, 2, { c: 2, r: 2 });
  f.block(-0.2, w + 0.2, H, H + 0.4, 0, 0.5, WHITE);
  mansard(f, w, 12, H + 0.4, 2.8, 0x46505c, [2, 6, 10]);
  for (const [g, l] of bay(f, 0.2, 2.8, 4, H + 1.4, 1, 0.7, wall)) for (let k = 0; k < 4; k++) pane(g, 0.2, 4.7 + k * 3.05, l - 0.4, 1.9, { c: 1, r: 2 });
  const p = f.p(1.5, 0, 0.1);
  f.mass.add(new THREE.ConeGeometry(2, 4.2, 6), new THREE.Matrix4().setPosition(p.x, H + 3.5, p.z), 0x3f4854);
  for (const s of [f.side(w, 1), f.side(0, -1)]) panes(s, [3, 7], [4.7, 7.75, 10.8, 13.85], 1.2, 1.9, { c: 2, r: 2 });
}

/** Feux en potence au-dessus de la rue, corbeille rouge accrochée au garde-corps. */
function signals(t: Site): void {
  const m = t.mass;
  const signal = (x: number, y: number, z: number, yaw: number): void => {
    t.box(x, y, z, 0.42, 1.15, 0.34, yaw, 0x1f3a30);
    for (const [k, c] of [[0.36, 0xe23a2e], [0, 0x5c4a1c], [-0.36, 0x1d4a2c]] as const) t.box(x - Math.sin(yaw) * 0.2, y + k, z - Math.cos(yaw) * 0.2, 0.26, 0.26, 0.06, yaw, c);
  };
  for (const [u, l] of [[89, 8.9], [104, -8.9]] as const) {
    const [x, z] = OHLS.at(u, l);
    const [ex, ez] = OHLS.at(u, l * 0.42);
    m.tube(V(x, 0, z), V(x, 6.3, z), 0.13, 0x6f7a80, 7, 0.1);
    m.tube(V(x, 6.3, z), V((x + ex) / 2, 7.1, (z + ez) / 2), 0.09, 0x6f7a80, 6);
    m.tube(V((x + ex) / 2, 7.1, (z + ez) / 2), V(ex, 7.1, ez), 0.07, 0x6f7a80, 6);
    signal(ex, 6.7, ez, OHLS.yaw);
    signal(x, 3.1, z, OHLS.yaw);
  }
  const [x, z] = OHLS.at(84.2, -8.75);
  m.add(new THREE.CylinderGeometry(0.27, 0.24, 0.85, 8), new THREE.Matrix4().setPosition(x, 0.85, z), 0xd1261f);
  m.add(new THREE.SphereGeometry(0.27, 8, 4), new THREE.Matrix4().makeScale(1, 0.75, 1).setPosition(x, 1.28, z), 0xd1261f);
  m.tube(V(x, 0.09, z), V(x, 0.5, z), 0.05, 0x8b9094, 4);
}

/** Début de la rue, hors course : immeuble crème à oriels, maison bleue, maison blanche à fronton et clôture ondulée. */
export function southBranch(t: Site): void {
  const m = t.mass;
  const cream = OHLS.face(m, -84, -60, -F);
  shell(cream, 24, 12, 0, 17.4, 0xddd3bf);
  cream.rect(0, 24, 0, 3.6, 0.04, 0x7a4b3a, 'brick');
  for (const u of [1, 7, 13, 19]) pane(cream, u, 0.5, 3.6, 2.6, { c: 3, frame: 0x2f4f8c, glass: 0x7b8a96, sill: null });
  for (let k = 0; k < 4; k++) {
    const y = 4.7 + k * 3.2;
    for (const u of [1, 6.8, 14.2, 21.6]) pane(cream, u, y, 1.3, 2, { c: 2, r: 2, band: WHITE });
    pane(cream, 9.4, y, 2.6, 2.1, { c: 3, r: 2, band: WHITE });
    balcony(cream, 8.8, 12.8, y - 0.1, 1.2, 0x27344f, false, 0xddd3bf, 0.25);
    for (const [g, l] of bay(cream, 16.6, 20.6, y - 0.7, y + 2.5, 1, 0.8, 0xe6ddca)) pane(g, 0.2, y, l - 0.4, 1.9, { c: l > 1.6 ? 2 : 1, r: 2 });
  }
  cream.block(-0.2, 24.2, 17.4, 17.8, 0, 0.5, 0xe9e1cf);
  mansard(cream, 24, 12, 17.8, 2.6, 0x8a4f3a, [3, 10, 18]);
  // pignon nord aveugle, deux jours
  const blind = cream.side(24, 1);
  for (const y of [9, 13]) pane(blind, 8, y, 0.7, 0.9, { c: 1, sill: null });

  const blue = OHLS.face(m, -58.6, -46.6, -F - 1.4);
  const sky = 0x6fa9c6;
  shell(blue, 12, 10, 0, 7.6, sky);
  blue.block(-0.15, 12.15, 7.5, 7.75, -0.2, 0.16, 0xe9ebea);
  blue.block(3.4, 9, 4.3, 6.4, 0, 0.12, 0xf1f1ec);
  panes(blue.at(0, 0.12), [3.65, 5.5, 7.35], [4.6], 1.45, 1.5, { c: 1 });
  pane(blue, 1.6, 1, 2.6, 1.6, { c: 2 });
  pane(blue, 7.4, 1, 2.6, 1.6, { c: 2 });
  hedge(blue, -1.6, 11.8, 1.6, 1.2, 2.3, 0x46612f);
  for (const [u, r] of [[10.4, 1.3], [11.8, 1]] as const) {
    const p = blue.p(u, 0, 1.6);
    t.bush(p.x, 1.4, p.z, r, 1.9, r, 0x2f4a2c, 1);
  }

  // maison basse blanche : fronton central, ardoise, deux portes blanches
  const w = 19;
  const f = OHLS.face(m, -45.4, -45.4 + w, -F - 4.6);
  const [d, H, r] = [8, 3.7, 3];
  const wall = 0xf4f3f1;
  shell(f, w, d, 0, H, wall);
  saddle(f, w, d, H, r, 0x3e444b, wall, 0.35);
  const b = frontBay(f, 5.6, 13.4, 0, 6, 2.9, 5.4, wall, 0x3e444b);
  pane(b, 1.2, 3.9, 1.25, 1.75, { c: 2, r: 2, band: 0xe6e4de });
  pane(b, 5.3, 3.9, 1.25, 1.75, { c: 2, r: 2, band: 0xe6e4de });
  b.shape(Array.from({ length: 8 }, (_, i) => [3.9 + 0.6 * Math.cos((i * Math.PI) / 7), 7.2 + 0.6 * Math.sin((i * Math.PI) / 7)] as const), 0.03, 0x5d6b76);
  const o = { c: 2, r: 2, band: 0xe6e4de };
  for (const u of [0.6, 3.1, 14.4, 16.9]) pane(f, u, 1, 1.35, 1.8, o);
  pane(b, 0.4, 1, 1.3, 1.8, o);
  pane(b, 6.1, 1, 1.3, 1.8, o);
  for (const u of [2.3, 4.3]) door(b, u, 1.25, 2.6, 0xeeeeea, { leaves: 2, frame: 0xe2e0da, glass: 0x9aa9b0 });
  skylight(f, 2.6, 1.1, d, H, r, 0.35, 0.62, 0.35);
  skylight(f, 15.4, 1.1, d, H, r, 0.35, 0.62, 0.35);
  chimney(f, 13.6, -3, H + r - 0.6, H + r + 0.7, 0x8a8782);
  // jardin : buis taillés, clôture ondulée, trois tilleuls en boule
  m.poly([f.p(-1, 0.09, 0), f.p(w + 1, 0.09, 0), f.p(w + 1, 0.09, 4.2), f.p(-1, 0.09, 4.2)], 0x8a8a4a, UP, 'rough');
  for (const u of [0.7, 5.4, 8.9, 13.7]) f.block(u, u + 1.3, 0, 1.75, 1, 1.9, 0x40552e, 'rough', true);
  picket(f.at(0, 4.3), -0.8, w + 0.8, 1.35, 0.3, 6);
  for (const u of [2.4, 7, 13.2]) lime(t, f.p(u, 0, 3.4), u);
  hedge(f, w + 1.2, w + 7, 1.5, 3, 4.2, 0x4a6432);

  // garde-corps tubulaire et feuilles au bord de la chaussée
  for (let u = -60; u < -24; u += 3) {
    const [a, c] = [OHLS.at(u, -6.8), OHLS.at(u + 3, -6.8)];
    for (const y of [0.5, 0.95]) m.tube(V(a[0], y, a[1]), V(c[0], y, c[1]), 0.035, 0x8b9094, 3);
    m.tube(V(a[0], 0, a[1]), V(a[0], 0.98, a[1]), 0.04, 0x8b9094, 4);
    t.disc(...OHLS.at(u + t.rand() * 3, -10.6 + t.rand()), 0.9, 0.7, 0.1 + (u % 2) * 0.004, 0xb5722f, 'rough', 6);
  }
  // rive est : klinker gris-beige à attique blanc, balcons à barreaux, perron de brique claire, bacs à couvercle rouge
  const g = OHLS.face(m, -80, -53, F);
  shell(g, 27, 8, 0, 11, 0xa59c8f, 'brick');
  const p = g.at(0, -1.4);
  shell(p, 27, 6, 11, 14.2, 0xeeeeea);
  for (const u of [1.5, 5.5, 9.5, 14, 18, 22.5]) {
    for (const y of [2.2, 5.2, 8.2]) {
      pane(g, u, y, 1.8, 2, { c: 2, frame: 0x3d3a36, glass: 0x6f7f8a, sill: null });
      rail(g, u - 0.05, u + 1.85, y, 0x3d3a36, 0.1, 0.8);
    }
    pane(p, u, 11.7, 1.7, 1.8, { c: 2, frame: 0x3d3a36, sill: null });
  }
  g.block(8, 14, 0, 1.6, 0, 1.6, 0xb3a792, 'brick');
  for (const u of [15, 15.8, 16.6]) {
    g.block(u, u + 0.6, 0, 1, 0.5, 1.1, 0x26282b, 'none', true);
    g.block(u - 0.03, u + 0.63, 1, 1.12, 0.45, 1.15, 0xc93a34, 'none', true);
  }
  panes(g.side(27, 1), [1.4, 4.8], [2.2, 5.2, 8.2], 1.6, 1.9, { c: 2, frame: 0x3d3a36, sill: null });
}

/** Tilleul taillé en boule au-dessus d'un tronc sombre. */
function lime(t: Site, o: THREE.Vector3, seed: number): void {
  t.mass.tube(V(o.x, 0, o.z), V(o.x, 3.2, o.z), 0.2, 0x3f362c, 6, 0.16);
  for (const a of [0.4, 2.5, 4.6]) t.mass.tube(V(o.x, 2.9, o.z), V(o.x + Math.cos(a) * 0.8, 4, o.z + Math.sin(a) * 0.8), 0.1, 0x3f362c, 4);
  const c = [0x6f8a3c, 0x9a9a40, 0xb0a044][Math.floor(seed) % 3];
  t.bush(o.x, 4.5, o.z, 1.35, 1.75, 1.35, c, 1);
}
