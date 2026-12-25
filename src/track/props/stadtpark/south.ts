/**
 * Stadtpark : le sud. Carrefour à haute lampe et terre-plein d'herbes folles, briques et villas du Südring, Grasweg
 * (immeuble blanc, colonne d'affiches sans texte, chevrons, clôture de bois, maisons blanches à tuiles rouges), bas de l'Ulmenstraße.
 */
import * as THREE from 'three';
import { Face } from '../caventou/kit';
import { avenue, box, cars, facade, front, hedgeRow, lampsAlong, tubeRail } from './frontage';
import { balcony, chimney, dormer, F, gable, grooves, hedge, IRON, ironFence, lantern, pane, panes, picket, pipe, plainWall, saddle, shell, WHITE } from './kit';
import { ULMEN, V, type Site } from './site';
import { bike } from './west';

const SPRING = [0x9ab04a, 0x8aa04a, 0x7f9a45, 0xa8b858] as const;
const GREEN = [0x5f7d35, 0x6f8a3c, 0x7f8f3c, 0x8f9a45] as const;

export function buildSouth(t: Site): void {
  crossroads(t);
  suedring(t);
  grasweg(t);
  lowerUlmen(t);
}

/** Carrefour ouvert : terre-plein d'herbes folles et haute lampe, vélos, esplanade de gravier. */
function crossroads(t: Site): void {
  const m = t.mass;
  const k = t.sAt([471, 336]);
  // terre-plein, à droite de la course ; seconde chaussée puis esplanade
  t.strip(k - 74, k - 26, 8, 10.6, 0.13, 0x9a8f58, 'rough');
  t.strip(k - 74, k - 28, 10.6, 16.6, 0.03, 0x74777a, 'rough');
  t.strip(k - 74, k - 34, 17.4, 29, 0.04, 0xcdbda2, 'rough');
  for (let s = k - 73; s < k - 27; s += 0.9) {
    const p = t.on(s, 9.3);
    t.tuft(p.x, p.z, 1.1, 0.75, 6, [0xb3a368, 0x9a8f50, 0x8a9a4c, 0xc2b27c], 0.12);
  }
  tubeRail(t, k - 72, k - 34, 17.2, [0.75], 0x8b9094, 3.2);
  const lamp = t.on(k - 46, 9.3);
  m.tube(V(lamp.x, 0, lamp.z), V(lamp.x, 13.5, lamp.z), 0.14, 0x7a8086, 6, 0.08);
  t.box(lamp.x, 13.6, lamp.z, 0.5, 0.16, 1.3, t.yawAt(k - 46), 0x9aa0a5);
  // gauche : trottoir de pavés clairs, arceaux et vélos, borne d'affichage unie
  t.strip(k - 74, k - 12, -8, -15, 0.09, 0xb5ab9a, 'chevron');
  for (let i = 0; i < 7; i++) {
    const p = t.on(k - 62 + i * 1.5, -10.4);
    bike(t, [p.x, p.z], t.yawAt(k - 62) + 1.2, [0x2a2d30, 0x7f8b90, 0xc93a34, 0x3f5f86][i % 4]);
  }
  const ad = t.on(k - 40, -12.6);
  t.box(ad.x, 1.5, ad.z, 0.3, 2.6, 1.7, t.yawAt(k - 40) + 0.4, 0x4a5055);
  for (const e of [-1, 1]) t.box(ad.x + e * 0.17 * Math.cos(t.yawAt(k - 40) + 0.4), 1.6, ad.z - e * 0.17 * Math.sin(t.yawAt(k - 40) + 0.4), 0.02, 2, 1.4, t.yawAt(k - 40) + 0.4, 0x3f8fc0);
  avenue(t, k - 70, k - 14, -17.5, 13, 0.9, GREEN);
  avenue(t, k - 70, k - 40, 27, 12, 1, GREEN);
}

/** Südring : immeuble de brique en deux volumes et muret arrondi, puis villas à grands toits d'ardoise, haies. */
function suedring(t: Site): void {
  const m = t.mass;
  const k = t.sAt([471, 336]);
  const red = { wall: 0xa04a38, skin: 'brick' as const, roof: 'flat' as const, win: { w: 1.2, h: 1.7, step: 3.3, c: 1, frame: 0x5b6066 } };
  front(t, k + 14, k + 36, -1, { lv: 4, ...red, back: 3 });
  front(t, k + 38, k + 53, -1, { lv: 3, ...red, wall: 0x8d3f33, back: 1, win: { w: 1.4, h: 1.9, step: 4.4, c: 1, frame: 0x5b6066 } });
  // muret de brique arrondi à l'entrée
  for (let i = 0; i < 9; i++) {
    const [a, b] = [i, i + 1].map((q) => t.on(k + 30 + q * 1.25, -10.6 - 1.9 * Math.sin((q / 9) * Math.PI)));
    const c = t.on(k + 35, 0);
    const f = Face.on(m, [a.x, a.z], [b.x, b.z], [c.x, c.z]);
    f.block(0, Math.hypot(b.x - a.x, b.z - a.z), 0, 1.05, -0.35, 0, 0xa8503c, 'brick', true);
  }
  // villas de brique, pignon sur le côté, toits d'ardoise jusqu'au rez-de-chaussée
  [66, 82, 98, 114].forEach((d, i) => {
    const { f, w } = facade(t, k + d, k + d + 11, -19.5 - (i % 2));
    const wall = i === 2 ? 0xe3dcc6 : 0x8a4a3a;
    const skin = i === 2 ? 'none' : 'brick';
    const slate = i % 2 ? 0x565b60 : 0x4a4644;
    shell(f, w, 9, 0, 3.6, wall, skin);
    if (i % 2) {
      saddle(f, w, 9, 3.6, 5, slate, wall, 0.5, skin);
      dormer(f, w / 2 - 0.9, 3.8, slate, 0xe9e5da);
    } else {
      gable(f, w, 9, 3.6, 5.2, slate, wall, skin, 0.5);
      panes(f, [w / 2 - 1.7, w / 2 + 0.3], [4.6], 1.4, 1.3, { c: 2, r: 2 });
    }
    chimney(f, w * 0.7, -4, 7.4, 9.6, 0x7d4a38);
    panes(f, [0.9, w - 2.9], [1.1], 2, 1.4, { c: 3, r: 2 });
    f.rect(w / 2 - 0.6, w / 2 + 0.6, 0.1, 2.3, 0.05, 0x3f5a44);
    for (const e of [f.side(0, -1), f.side(w, 1)]) plainWall(e, 9, 1, 3.4);
  });
  hedgeRow(t, k + 60, k + 128, -12.2, 1.3, 1.2, 0x55703a);
  // le grand virage : haute haie sombre, scooter
  const bend = t.sAt([360, 256]);
  hedgeRow(t, bend - 18, bend + 34, -11.9, 2.7, 1.6, 0x3a5230, 5);
  const p = t.on(bend + 2, -9.5);
  const yaw = t.yawAt(bend + 2);
  for (const l of [-0.6, 0.6]) m.add(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 8), new THREE.Matrix4().makeRotationY(yaw).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)).setPosition(p.x + Math.sin(yaw) * l, 0.35, p.z + Math.cos(yaw) * l), 0x17181b);
  t.box(p.x, 0.55, p.z, 0.34, 0.24, 1.1, yaw, 0x23262b);
  t.box(p.x - Math.sin(yaw) * 0.3, 0.85, p.z - Math.cos(yaw) * 0.3, 0.34, 0.18, 0.7, yaw, 0x14161a);
  t.box(p.x + Math.sin(yaw) * 0.55, 0.9, p.z + Math.cos(yaw) * 0.55, 0.4, 0.55, 0.12, yaw, 0x23262b);
  // voitures et fourgons sous les chênes
  cars(t, k + 26, k + 60, -9.3, { step: 6 });
  box(t, k + 70, -9.5, 0xeceded, { h: 2.3 });
  cars(t, k + 78, k + 122, -9.3, { step: 6, skip: (q) => q % 3 === 1 });
  cars(t, k + 66, k + 118, 9.3, { step: 6.4, skip: (q) => q === 2 || q === 5 });
  box(t, k + 79, 9.5, 0xf1f1ee, { h: 2.4, l: 5.8 });
  avenue(t, k + 12, k + 126, -10.8, 12.5, 0.92, SPRING);
  lampsAlong(t, k + 20, bend + 60, -9, 44);
}

function grasweg(t: Site): void {
  const m = t.mass;
  const g = t.sAt([320, 227]);
  // --- immeuble blanc : corps bas à très larges fenêtres, corps haut à lucarnes et petits balcons, muret
  const low = facade(t, g + 2, g + 23, -F - 3);
  shell(low.f, low.w, 11, 0, 8.6, 0xf1f1ee);
  low.f.block(-0.1, low.w + 0.1, 8.3, 8.8, -0.2, 0.35, 0xdedcd5);
  for (const y of [1.4, 5]) for (const u of [1.2, 7.8, 14.4]) pane(low.f, u, y, 5, 2.2, { c: 4, r: 2, glass: 0x3f4f58 });
  plainWall(low.f.side(0, -1), 11, 1.4, 8);
  const high = front(t, g + 23.5, g + 45, -1, { lv: 3, wall: 0xf3f2ee, back: 2.2, win: { w: 1.7, h: 1.6, step: 3.5, c: 2 }, roof: 'mansard', tiles: 0x3f444a });
  for (let k = 1; k < 3; k++) for (const u of [3.4, 12.6]) balcony(high, u, u + 3, 0.5 + k * 3.1, 1.1, 0xb9bdc0);
  plainWall(high.side(0, -1), 10, 9.4, 13);
  const wall = facade(t, g + 2, g + 45, -11.7);
  wall.f.block(0, wall.w, 0, 0.7, -0.3, 0, 0x8d8a82, 'rough', true);
  hedge(wall.f, 0, wall.w, 0.5, -1.4, -0.3, 0x4f6b33);
  // --- maisons blanches, haie, colonne d'affiches à l'angle (aplats de couleur, sans texte), armoire grise
  for (const [d, wallC, tiles] of [[52, 0xf1efe9, 0x5d4a44], [66, 0xe9e6dc, 0x7d4a38]] as const) {
    const { f, w } = facade(t, g + d, g + d + 11, -20);
    shell(f, w, 9, 0, 5.8, wallC);
    saddle(f, w, 9, 5.8, 3.8, tiles, wallC, 0.6);
    panes(f, [0.9, 4.4, 7.9], [1.1, 3.8], 1.7, 1.4, { c: 2 });
    for (const e of [f.side(0, -1), f.side(w, 1)]) plainWall(e, 9, 1.1, 5.8);
  }
  hedgeRow(t, g + 48, g + 82, -12, 1.7, 1.5, 0x4f6b33);
  const p = t.on(g + 87, -11.6);
  m.tube(V(p.x, 0, p.z), V(p.x, 3.5, p.z), 0.72, 0x5d6b78, 10);
  const c = [0xe8b13a, 0x3f7fa8, 0xd8573f, 0xe9e4d6, 0xd84a7a, 0x8a5aa0, 0xe9e4d6, 0x2f4f8c, 0xe07f45, 0xcfd6d8];
  for (let k = 0; k < 10; k++) {
    const a = (k * Math.PI) / 5;
    const n = V(Math.cos(a), 0, Math.sin(a));
    const q = (d: number, y: number): THREE.Vector3 => V(p.x + n.x * 0.73 - n.z * d, y, p.z + n.z * 0.73 + n.x * d);
    m.poly([q(-0.19, 0.6), q(0.19, 0.6), q(0.19, 1.7), q(-0.19, 1.7)], c[k], n);
    m.poly([q(-0.19, 1.8), q(0.19, 1.8), q(0.19, 3), q(-0.19, 3)], c[(k + 4) % 10], n);
  }
  m.add(new THREE.CylinderGeometry(0.86, 0.86, 0.32, 10), new THREE.Matrix4().setPosition(p.x, 3.66, p.z), 0x3a5aa8);
  const cab = t.on(g + 91, -10.4);
  t.box(cab.x, 0.65, cab.z, 0.45, 1.3, 1, t.yawAt(g + 91), 0xa9aaa4);
  // --- chevrons rouges et blancs à droite, dans la courbe
  const first = facade(t, g + 66, g + 69.6, 8.9).f;
  chevrons(first, 3.6, 0.55, 1.35, 4);
  for (let i = 0; i < 5; i++) chevrons(facade(t, g + 75 + i * 4.6, g + 76 + i * 4.6, 9 + i * 0.1).f, 1, 0.7, 1.5, 1);
  // --- clôture de bois à piliers de brique, jardins ; brique sombre derrière les arbres
  const [f0, f1] = [t.sAt([200, 258]), t.sAt([140, 273])];
  for (let s = f0; s + 7 < f1; s += 7) {
    const { f, w } = facade(t, s, s + 7, -11.9);
    f.block(0, 0.55, 0, 1.6, -0.55, 0, 0x8a4f3e, 'brick', true);
    f.block(-0.05, 0.6, 1.6, 1.72, -0.6, 0.05, 0xb9b4a8, 'none', true);
    for (let u = 0.7; u < w; u += 0.24) f.rect(u, u + 0.13, 0.12, 1.3, -0.2, 0xb59a72);
    f.block(0.55, w, 0.4, 0.5, -0.32, -0.22, 0x8d7550, 'none', true);
    hedge(f, 0.7, w, 2.3, -2.4, -0.9, 0x44602f);
  }
  for (const [d, wallC, tiles] of [[6, 0xeceae4, 0x5b4038], [24, 0xd9cdb6, 0x8a4f3a], [42, 0xe9e6dc, 0x4a4644]] as const) {
    const { f, w } = facade(t, f0 + d, f0 + d + 11, -24);
    shell(f, w, 9, 0, 6, wallC);
    gable(f, w, 9, 6, 4, tiles, wallC, 'none', 0.5);
    panes(f, [1, 4.6, 8.2], [1.1, 3.9], 1.6, 1.5, { c: 2, r: 2 });
  }
  const u = t.sAt([62.4, 289]);
  const dark = { wall: 0x5d3a34, skin: 'brick' as const, roof: 'flat' as const, plinth: 0x4a302f, win: { w: 1.7, h: 1.5, step: 3.4, c: 2 } };
  front(t, u - 58, u - 34, -1, { lv: 4, ...dark, back: 2.6 });
  front(t, u - 33, u - 10, -1, { lv: 4, ...dark, wall: 0x68403a, back: 2 });
  hedgeRow(t, u - 58, u - 12, -12, 1.2, 1, 0x4f5f35);
  tubeRail(t, u - 58, u - 40, -11.2, [0.6], 0x8b9094);
  // --- droite : maisons blanches à tuiles rouges et lucarnes, grandes portes-fenêtres, bacs blancs ; puis hauts immeubles clairs
  const red = 0xb0452f;
  [[-60, -46], [-45.6, -34]].forEach(([a, b], i) => {
    const { f, w } = facade(t, u + a, u + b, F + 1);
    const H = 6.6;
    shell(f, w, 10, 0, H, 0xf6f5f1);
    saddle(f, w, 10, H, 4.4, red, 0xf6f5f1, 0.45);
    f.block(-0.2, w + 0.2, H - 0.2, H, 0, 0.45, 0xe4e1d8);
    for (const x of i ? [1.4, 7] : [1.4, 5.8, 10.4]) {
      dormer(f, x, H + 0.3, red, 0xf6f5f1);
      pane(f, x, 0.9, 2, 1.7, { c: 2, r: 2, band: 0xffffff });
      pane(f, x + 0.2, 3.9, 1.6, 1.9, { c: 2, r: 2, band: 0xffffff });
    }
    for (const x of [0.4, w - 1.5]) {
      f.block(x, x + 1.1, 0.1, 0.75, 1, 2.1, WHITE, 'none', true);
      const q = f.p(x + 0.55, 0, 1.55);
      t.bush(q.x, 1.15, q.z, 0.55, 0.5, 0.55, 0x4f6b33, 0);
    }
  });
  // passage bas, puis immeubles hauts à pignons roses et blancs
  front(t, u - 33.4, u - 27, 1, { lv: 2, wall: 0xf1efe9, roof: 'flat', win: { w: 1.6, h: 1.6, step: 2.6, c: 2 } });
  front(t, u - 26.6, u - 14, 1, { lv: 5, wall: 0xf3f0ea, roof: 'mansard', tiles: 0x9c4a5a, win: { w: 1.5, h: 1.8, step: 3, c: 2, r: 2, band: 0xffffff }, balc: { at: [1, 3], rail: 0xb06a5a } });
  // --- voitures, arbres, réverbères
  cars(t, g + 4, g + 82, -9.3, { step: 5.8, skip: (k) => k % 6 === 5 });
  cars(t, g + 8, g + 44, 9.3, { step: 6.2, skip: (k) => k % 3 === 2 });
  box(t, g + 30, 9.5, 0x5fa0c8, { l: 4.6, h: 1.8 });
  cars(t, f0 - 6, u - 12, -9.3, { step: 6, skip: (k) => k % 7 === 3 });
  cars(t, f0 - 4, u - 14, 9.3, { step: 5.7, skip: (k) => k % 8 === 5 });
  avenue(t, g + 50, u - 14, -10.8, 15, 0.86, SPRING);
  avenue(t, f0 - 10, u - 62, 13.4, 13, 0.9, GREEN);
  lampsAlong(t, g + 24, u - 20, -9, 42);
}

/** Panneau de virage : chevrons rouges et blancs pointés vers la gauche. */
function chevrons(f: Face, w: number, y0: number, y1: number, n: number): void {
  f.block(0, w, y0, y1, -0.06, 0, WHITE, 'none', true);
  for (const x of [0.12, w - 0.2]) f.block(x, x + 0.08, 0, y0, -0.05, 0, 0x8b9094, 'none', true);
  const [q, h] = [w / n, (y1 - y0) / 2];
  for (let i = 0; i < n; i++) {
    const [a, b] = [i * q + q * 0.06, i * q + q * 0.52];
    const d = q * 0.42;
    // u suit la course : la pointe regarde vers u croissant
    f.shape([[a, y0], [b, y0], [b + d, y0 + h], [a + d, y0 + h]], 0.02, 0xd2342f);
    f.shape([[a + d, y0 + h], [b + d, y0 + h], [b, y1], [a, y1]], 0.02, 0xd2342f);
  }
}

/** Ulmenstraße, du Grasweg aux façades déjà relevées : 1900 crème et brique brune à gauche, longs balcons noirs à droite. */
function lowerUlmen(t: Site): void {
  const m = t.mass;
  const u = t.sAt([62.4, 289]);
  const end = t.sAt(ULMEN.at(-19));
  // --- gauche : immeuble crème à refends, grande porte brune à perron, balcons de fer ; vélos ; brique brune à fenêtres blanches
  const { f: c, w } = facade(t, u + 14, u + 31, -F - 0.6);
  const cream = 0xdccfae;
  shell(c, w, 11, 0, 16.6, cream);
  grooves(c, w, 0.9, 4, 0xb9ab8a, 0.5);
  c.rect(0, w, 0, 0.9, 0.03, 0x8d8a82);
  for (const y of [4.1, 7.4, 10.6]) c.block(0, w, y, y + 0.22, 0, 0.22, 0xe9e0c8);
  c.rect(w - 5.2, w - 2.6, 0.9, 3.9, 0.05, 0x4a261f);
  for (const x of [w - 4.9, w - 3.8]) c.rect(x, x + 0.9, 1.6, 3.2, 0.07, 0x6b3a2c);
  for (let k = 0; k < 4; k++) c.block(w - 5.4, w - 2.4, 0, 0.8 - k * 0.2, 0, 0.7 + k * 0.32, 0x9a978e);
  for (const x of [w - 6, w - 2.4]) c.block(x, x + 0.6, 0, 1.2, 0, 1.6, 0xb5b2aa);
  for (let k = 0; k < 5; k++) for (const x of [1, 4.2, 7.4, w - 4.6, w - 2]) if (k || x < 8) pane(c, x, 1.3 + k * 3.25, 1.35, 1.95, { c: 2, r: 2, frame: 0x5a3a2c, band: 0xe9e0c8, hood: k ? 0xe9e0c8 : undefined });
  for (let k = 1; k < 5; k++) balcony(c, 3.6, 6.2, 1.2 + k * 3.25, 1, IRON, false, 0xe9e0c8, 0.35);
  c.block(-0.2, w + 0.2, 16.4, 17, 0, 0.6, 0xe9e0c8);
  plainWall(c.side(0, -1), 11, 1.6, 16);
  for (let k = 0; k < 9; k++) {
    const p = t.on(u + 26 + k * 0.9, -9.6);
    bike(t, [p.x, p.z], t.yawAt(u + 26) + 1.25, [0x2a2d30, 0x7f8b90, 0xc93a34, 0x2f5f8c, 0x2a2d30][k % 5]);
  }
  const brick = { skin: 'brick' as const, win: { w: 1.7, h: 1.5, step: 3.2, c: 2 }, roof: 'flat' as const };
  front(t, u + 31.6, u + 50, -1, { lv: 5, wall: 0x6e4236, ...brick, door: 0x7c2434 });
  front(t, u + 50.4, u + 68, -1, { lv: 4, wall: 0x7a4838, ...brick, door: 0x3a4a3c });
  // maison basse, brique, puis immeuble à bandeaux de verre sur socle de brique
  const small = facade(t, u + 74, u + 84, -F - 1.6);
  shell(small.f, small.w, 9, 0, 4, 0xf1efe9);
  saddle(small.f, small.w, 9, 4, 3.4, 0x4a4f57, 0xf1efe9);
  panes(small.f, [1, 4.2, 7.4], [1.1], 1.4, 1.7, { c: 2, r: 2, band: 0xe0ddd4 });
  front(t, u + 86, u + 96, -1, { lv: 4, wall: 0x7a4838, ...brick });
  front(t, u + 100, Math.min(u + 124, end - 1), -1, { lv: 4, wall: 0xe9e8e3, strip: true, win: { w: 1.4, h: 1.7, step: 3, frame: 0x5b6066 }, roof: 'attic', tiles: 0xd9d6ce, plinth: 0x6a3f36, back: 1.6 });
  hedgeRow(t, u + 98, Math.min(u + 124, end - 1), -12, 0.9, 0.9, 0x55703a);
  // --- droite : longue façade à balcons filants noirs, haie ; tour blanche ; pignon blanc, clôture ; balcons arrondis
  const long = facade(t, u + 13, u + 43, F + 2.6);
  shell(long.f, long.w, 11, 0, 16, 0xf1f1ee);
  for (let k = 0; k < 5; k++) {
    const y = 0.9 + k * 3.05;
    for (let x = 0.8; x + 3 < long.w; x += 4.1) pane(long.f, x, y + 0.2, 3, 1.9, { c: 2, frame: 0xe6e4de, glass: 0x5a6872, sill: null });
    long.f.block(0.2, long.w - 0.2, y - 0.25, y - 0.05, 0, 1.6, 0xe4e2dc);
    for (let q = 0; q < 4; q++) long.f.block(0.2, long.w - 0.2, y + q * 0.27, y + q * 0.27 + 0.2, 1.52, 1.58, 0x2a3138, 'none', true);
    for (let x = 4.4; x < long.w; x += 8.2) long.f.block(x, x + 0.1, y, y + 2.4, 0, 1.5, 0xd9d8d3, 'none', true);
  }
  long.f.block(-0.2, long.w + 0.2, 15.8, 16.3, -0.2, 1.4, 0xe4e2dc);
  hedgeRow(t, u + 13, u + 43, F + 0.7, 1.9, 1.3, 0x5a7a34);
  front(t, u + 45, u + 57, 1, { lv: 5, wall: 0xf3f2ee, win: { w: 1.4, h: 1.9, step: 2.9, c: 2, r: 2, band: 0xffffff }, roof: 'mansard', tiles: 0x4a4f57, balc: { at: [1], rail: IRON }, door: 0x33383c });
  front(t, u + 57.4, u + 74, 1, { lv: 3, wall: 0xe9e6dc, win: { w: 1.4, h: 1.8, step: 3, c: 2, r: 2 }, roof: 'mansard', tiles: 0x8a4f3a, door: 0x3a4a3c });
  const round = front(t, u + 76, u + 92, 1, { lv: 4, wall: 0xf3f3f0, win: { w: 2.2, h: 1.7, step: 4.6, c: 2, frame: 0x4a5055 }, roof: 'flat', back: 1.2, plinth: 0xb9b5ab });
  for (let k = 1; k < 4; k++) for (const x of [1, 9.4]) balcony(round, x, x + 5, 0.45 + k * 3.1, 1.7, 0x9aa0a5, false, 0xe9e8e4, 0.3);
  hedgeRow(t, u + 76, u + 92, F + 0.7, 1.2, 1, 0x46612f);
  const gab = facade(t, u + 96, u + 103, F + 2);
  shell(gab.f, gab.w, 10, 0, 4.6, 0xf4f3ef);
  gable(gab.f, gab.w, 10, 4.6, 3, 0x6b6f74, 0xf4f3ef, 'none', 0.35);
  panes(gab.f, [0.8, 2.9, 5], [1.2], 1.2, 1.9, { c: 2, r: 2, band: 0xdedcd4 });
  pane(gab.f, gab.w / 2 - 0.5, 4.7, 1, 1.4, { c: 2, r: 2 });
  pipe(gab.f, 0.2, 4.6);
  picket(facade(t, u + 92.5, u + 96, F + 0.4).f, 0, 3.4, 1.4);
  ironFence(facade(t, u + 96, u + 103, F + 0.2).f, 0, 7, 0.9);
  const rest = end + 38 - (u + 106);
  front(t, u + 106, u + 106 + rest * 0.45, 1, { lv: 3, wall: 0xeceae4, win: { w: 1.4, h: 1.8, step: 3, c: 2, r: 2, band: 0xdedcd4 }, roof: 'mansard', tiles: 0x4a4f57, door: 0x33403c });
  front(t, u + 107 + rest * 0.45, u + 105 + rest, 1, { lv: 2, wall: 0xf1efe9, win: { w: 1.3, h: 1.8, step: 2.9, c: 2, r: 2, band: 0xdedcd4 }, roof: 'saddle', tiles: 0xa35238, door: 0x3f5a44 });
  // --- voitures des deux côtés, arbres, lanternes noires, feuilles contre les bordures
  for (const e of [-1, 1]) {
    cars(t, u + 18, end + 16, e * 9.1, { step: 4.9, skip: (k) => k % 9 === 6 || (e < 0 && k === 2) });
    avenue(t, u + 22 + e * 4, end + 14, e * 10.5, 14, 0.8, [0x7f9a45, 0xa8963a, 0x8f9a45, 0xc09a38]);
    for (let s = u + 30 + e * 6; s < end; s += 34) {
      const p = t.on(s, e * 10.1);
      if (t.free(p.x, p.z, 8.7)) lantern(m, p.x, p.z);
    }
  }
}
