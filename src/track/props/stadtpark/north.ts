/**
 * Stadtpark : Ohlsdorfer Straße vers le nord (briques et contre-allée à gauche, lisière du parc et conteneurs à verre à
 * droite), puis le Jahnring : deux chaussées séparées par un terre-plein planté, immeubles au nord, bouleaux au sud.
 */
import * as THREE from 'three';
import { avenue, beacons, box, cars, facade, front, hedgeRow, lampsAlong, tubeRail } from './frontage';
import { balcony, pane, saddle, shell, WHITE } from './kit';
import { V, type Site } from './site';

const GREEN = [0x5f7d35, 0x6f8a3c, 0x56722f, 0x7f8f3c] as const;

export function buildNorth(t: Site): void {
  ohlsdorferNorth(t);
  jahnring(t);
}

function ohlsdorferNorth(t: Site): void {
  const m = t.mass;
  const k = t.sAt([26, -52]);
  // --- gauche : immeubles de brique perpendiculaires, pelouse, haie, tilleuls, contre-allée et ses voitures
  const brick = { lv: 3, wall: 0x7a4334, skin: 'brick' as const, win: { w: 1.8, h: 1.4, step: 3.3, c: 2 }, roof: 'flat' as const, plinth: 0x5d4038 };
  front(t, k + 70, k + 88, -1, { ...brick, lv: 2, wall: 0x6a4a40, strip: true, back: 5 });
  front(t, k + 101, k + 126, -1, { ...brick, lv: 4, back: 11.5, balc: { at: [2, 5], rail: WHITE } });
  // porche sombre et arbustes au pied de la brique
  const { f } = facade(t, k + 104, k + 109, -23.3);
  f.rect(0, 5, 0, 2.7, 0.06, 0x23201f);
  front(t, k + 128, k + 142, -1, { ...brick, lv: 4, wall: 0x8a4c3a, back: 11.5 });
  front(t, k + 146, k + 158, -1, { ...brick, wall: 0xb9b2a6, skin: 'none', back: 14 });
  t.strip(k + 96, k + 146, -14.6, -19.4, 0.07, 0x7b7d80, 'rough');
  t.strip(k + 96, k + 146, -11.6, -14.6, 0.08, 0x7f8a48, 'rough');
  t.strip(k + 70, k + 92, -11.6, -16.6, 0.08, 0x7f8a48, 'rough');
  cars(t, k + 100, k + 144, -17.9, { step: 5.6, skip: (q) => q % 4 === 2 });
  hedgeRow(t, k + 70, k + 92, -12, 1.1);
  avenue(t, k + 48, k + 150, -10.6, 13, 0.82, GREEN);
  cars(t, k + 50, k + 96, -9.4, { step: 5.4, skip: (q) => q % 5 === 4 });
  // --- droite : voitures et fourgon blanc, sol tassé, conteneurs à verre vert bouteille
  cars(t, k + 32, k + 84, 9.5, { step: 5.6, skip: (q) => q === 2 || q === 6 });
  box(t, k + 43.6, 9.6, 0xeceded);
  t.strip(k + 30, k + 150, 7.9, 12.4, 0.085, 0x7a6650, 'rough');
  for (let i = 0; i < 7; i++) {
    const p = t.on(k + 96 + i * 3.1, 9.7);
    const yaw = t.yawAt(k + 96 + i * 3.1);
    const at = (dx: number, y: number, dz: number): THREE.Vector3 => V(p.x + dx * Math.cos(yaw) + dz * Math.sin(yaw), y, p.z - dx * Math.sin(yaw) + dz * Math.cos(yaw));
    const [w, l] = [0.85, 1.25];
    const green = i % 3 === 1 ? 0x4b5a3a : 0x2f4634;
    // cuve trapézoïdale à toit incliné
    const b = [at(-w, 0.12, -l), at(w, 0.12, -l), at(w, 0.12, l), at(-w, 0.12, l)];
    const c = [at(-w, 1.25, -l), at(w, 1.25, -l), at(w, 1.25, l), at(-w, 1.25, l)];
    const d = [at(-w * 0.45, 1.75, -l), at(w * 0.45, 1.75, -l), at(w * 0.45, 1.75, l), at(-w * 0.45, 1.75, l)];
    const out = [at(0, 0, -1).sub(at(0, 0, 0)), at(1, 0, 0).sub(at(0, 0, 0)), at(0, 0, 1).sub(at(0, 0, 0)), at(-1, 0, 0).sub(at(0, 0, 0))];
    for (let e = 0; e < 4; e++) {
      m.poly([b[e], b[(e + 1) % 4], c[(e + 1) % 4], c[e]], green, out[e]);
      m.poly([c[e], c[(e + 1) % 4], d[(e + 1) % 4], d[e]], green, out[e].clone().setY(0.6));
    }
    m.poly(d, 0x3d5642, V(0, 1, 0));
    const hole = at(-w - 0.02, 1.45, 0);
    t.box(hole.x, 1.35, hole.z, 0.06, 0.34, 0.34, yaw, 0x14191a);
  }
  lampsAlong(t, k + 40, k + 230, 8.9, 34);
  // --- arrêt de bus : poteaux rouges, corbeille, abri, bande de pavés, arbre pourpre
  const stop = k + 168;
  t.strip(stop - 8, stop + 34, -7.9, -11.8, 0.1, 0x857f76, 'brick');
  for (const d of [2, 24]) {
    const p = t.on(stop + d, -9);
    m.tube(V(p.x, 0, p.z), V(p.x, 3.4, p.z), 0.08, 0xc8352e, 5);
    t.box(p.x, 3.2, p.z, 0.5, 0.5, 0.06, t.yawAt(stop + d), 0xf1efe9);
  }
  const bin = t.on(stop + 3.2, -9.2);
  t.box(bin.x, 0.9, bin.z, 0.5, 0.6, 0.4, 0, 0xc8352e);
  const hut = facade(t, stop + 10, stop + 15, -11.2).f;
  hut.block(0, 5, 2.4, 2.55, -1.4, 0.1, 0x4a5055, 'none', true);
  hut.block(0, 5, 0.4, 2.3, -1.4, -1.34, 0x9fb0b8, 'none', true);
  for (const u of [0.1, 4.8]) hut.block(u, u + 0.1, 0, 2.4, -1.3, -1.2, 0x4a5055, 'none', true);
  const purple = t.on(stop + 6, -17);
  t.trees.push({ x: purple.x, z: purple.z, s: 0.85, sy: 0.8, yaw: 1, color: 0x5a3440 });
  avenue(t, stop + 14, stop + 44, -16, 10, 0.8, GREEN);
  hedgeRow(t, stop - 6, stop + 30, -13, 1);
}

function jahnring(t: Site): void {
  const m = t.mass;
  const [s0, s1] = [t.sAt([176, -196]), t.sAt([400, -229.5])];
  // --- terre-plein d'herbe planté, seconde chaussée, trottoir, bouleaux et haute clôture du terrain de sport
  t.strip(s0, s1, 7.9, 12, 0.13, 0x8a9148, 'rough', m, 8);
  t.strip(s0, s1, 12, 20, 0.03, 0x676a6e, 'rough', m, 8);
  t.strip(s0, s1, 20, 22.4, 0.09, 0x9a948a, 'chevron', m, 8);
  t.strip(s0, s1, 22.4, 30, 0.02, 0x7f8a48, 'rough', m, 8);
  for (let s = s0; s < s1 - 4; s += 8) t.strip(s, s + 3.6, 15.9, 16.1, 0.05, 0xe8e6de, 'none', t.paint, 4);
  avenue(t, s0 + 26, s1 - 6, 10.1, 15.5, 0.86, [0x6f8a3c, 0x5f7d35, 0x7f8f3c]);
  avenue(t, s0 + 8, s1, 25, 9, 0.95, [0x8aa04a, 0x7f9a45, 0x6f8a3c]);
  for (let s = s0 + 30; s < s0 + 128; s += 8) {
    const [a, b] = [t.on(s, 23.4), t.on(s + 8, 23.4)];
    m.tube(V(a.x, 0, a.z), V(a.x, 7, a.z), 0.09, 0x8b9094, 4);
    for (const y of [1.2, 2.6, 4, 5.4, 6.8]) m.tube(V(a.x, y, a.z), V(b.x, y, b.z), 0.03, 0x8b9094, 3);
  }
  // voies de la course : deux lignes tiretées, flèches
  for (let s = s0 - 30; s < s1 - 6; s += 9) for (const l of [-2.1, 2.1]) t.strip(s, s + 4, l - 0.09, l + 0.09, 0.042, 0xe8e6de, 'none', t.paint, 4);
  for (const s of [s0 + 18, s0 + 58]) for (const l of [-4, 0, 4]) {
    t.strip(s, s + 2.6, l - 0.1, l + 0.1, 0.043, 0xe8e6de, 'none', t.paint, 3);
    t.flat([[-0.5, 2.6], [0.5, 2.6], [0, 4.2]].map(([a, b]) => {
      const p = t.on(s + b, l + a);
      return [p.x, p.z] as const;
    }), 0.043, 0xe8e6de, t.paint, 'none');
  }
  beacons(t, [[s0 + 14, 8.3], [s0 + 24, 8.3], [s0 + 35, 8.3], [s0 + 47, 8.3]]);
  for (const e of [-9.1, 9]) lampsAlong(t, s0 + 20, s1 - 8, e, 42);

  // --- nord : brique rouge à loggias et fenêtres blanches, haie ; puis façades crème derrière les arbres, chantier et grue
  const loggia = (a: number, b: number, back: number, wall: number): void => {
    const { f, w } = facade(t, a, b, -11.9 - back);
    shell(f, w, 11, 0, 12.8, wall, 'brick');
    for (let k = 0; k < 4; k++) {
      const y = 1.1 + k * 3.05;
      const n = Math.floor(w / 3.4);
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) * (w / n) - 0.95;
        if (i % 4 === 1 || i % 4 === 2) {
          f.rect(u - 0.2, u + 2.1, y - 0.55, y + 1.75, 0.02, 0x2a2220);
          pane(f, u, y - 0.5, 1.9, 2.1, { c: 3, r: 2, sill: null, glass: 0x3e4a52 });
          f.block(u - 0.25, u + 2.15, y - 0.6, y + 0.25, 0, 0.16, 0x7d3f32, 'brick');
          f.block(u, u + 1.9, y + 0.25, y + 0.45, 0, 0.35, 0x5a7a3a, 'rough');
        } else pane(f, u, y, 1.8, 1.5, { c: 3, r: 2 });
      }
    }
    f.block(-0.1, w + 0.1, 12.6, 13, -0.2, 0.35, 0xe4e1d8);
    saddle(f, w, 11, 13, 3.2, 0x8a4630, wall, 0.4, 'brick');
  };
  const s = (d: number): number => s0 + 6 + d;
  front(t, s(4), s(18), -1, { lv: 4, wall: 0xa2503c, skin: 'brick', roof: 'saddle', tiles: 0x8a4630, back: 1.5, win: { w: 1.7, h: 1.5, step: 3.2, c: 3, r: 2 } });
  loggia(s(20), s(42), 0.4, 0x8d4a3a);
  loggia(s(43), s(64), 0.4, 0x94503c);
  hedgeRow(t, s(20), s(64), -11.4, 1, 0.8);
  loggia(s(69), s(88), 3, 0x8d4a3a);
  for (const [a, b, back, wall, tiles] of [[100, 114, 0.4, 0xe3dcc6, 0x8a4f3a], [115, 129, 0.4, 0xe9e2cc, 0x8a4f3a], [152, 168, 3.4, 0xe6dfc8, 0x555b62], [190, 210, 0.6, 0xe9e3d0, 0x8a4f3a]] as const) {
    const f = front(t, s(a), s(b), -1, { lv: 3, wall, back: back + 1, roof: 'saddle', tiles, win: { w: 1.7, h: 1.4, step: 3.6, c: 2 }, plinth: 0x9a978e });
    for (let k = 1; k < 3; k++) balcony(f, 5, 8.4, 0.5 + k * 3.1, 1.1, 0xb9b2a0, true);
  }
  // chantier : palissade sombre, blocs de lest, grue jaune, barrières
  const yard = facade(t, s(131), s(150), -11.8);
  yard.f.block(0, yard.w, 0, 2, -0.1, 0, 0x3a4038, 'none', true);
  const g = t.on(s(142), -19);
  t.box(g.x, 0.9, g.z, 4.6, 1.8, 4.6, 0.2, 0xc9c5bb);
  for (const [dx, dz] of [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]] as const) m.tube(V(g.x + dx, 1.8, g.z + dz), V(g.x + dx, 34, g.z + dz), 0.12, 0xe0a22e, 3);
  for (let y = 1.8, k = 0; y < 33; y += 2.2, k++) for (const [a, b] of [[-0.9, 0.9], [0.9, -0.9]] as const) {
    m.tube(V(g.x + a, y, g.z - 0.9), V(g.x + b, y + 2.2, g.z - 0.9), 0.06, 0xe0a22e, 3);
    if (k % 2) m.tube(V(g.x - 0.9, y, g.z + a), V(g.x - 0.9, y + 2.2, g.z + b), 0.06, 0xe0a22e, 3);
  }
  t.box(g.x, 34.6, g.z, 1.6, 1.6, 1.6, 0.4, 0xe0a22e);
  m.tube(V(g.x - 11, 34.8, g.z - 6), V(g.x + 30, 34.8, g.z + 16), 0.3, 0xe0a22e, 4);
  t.box(g.x - 9.5, 33.7, g.z - 5.2, 2.4, 1.8, 1.4, -0.49, 0xb5b2aa);
  tubeRail(t, s(131), s(150), -10.6, [0.5, 1], 0xd8573f, 2.4);
  // voitures, fourgon sombre et caravane le long du trottoir de pavés
  cars(t, s(24), s(124), -9.4, { step: 6.2, skip: (k) => k % 4 === 2 });
  box(t, s(134), -9.6, 0x3d464d, { l: 5.6, h: 2.2 });
  box(t, s(148), -9.6, 0xf1f0ea, { l: 6, h: 2.1, w: 2.1 });
  cars(t, s(157), s1 - 12, -9.4, { step: 6.6, skip: (k) => k % 3 === 2 });
  avenue(t, s(12), s1 - 8, -10.9, 14.5, 0.84, [0x7f9a45, 0x6f8a3c, 0x8aa04a]);
}
