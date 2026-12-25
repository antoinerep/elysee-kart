/**
 * Stadtpark : Ulmenstraße, du sud au nord, façades relevées dans l'ordre réel et resserrées sur la longueur du jeu.
 * À gauche : klinker, colombages, maison blanche à tuiles rouges et sa dépendance, klinker violet, maison basse crème.
 * À droite : villa blanche, brique jaune à bandeaux bleus, maisons basses, pignon à lierre, immeuble à bow-windows,
 * immeuble à frontons courbes, 1900 rouge et blanc à passage couvert, cube noir. Ni numéro, ni plaque, ni enseigne.
 */
import * as THREE from 'three';
import { Face, ivyAt, UP } from '../caventou/kit';
import { balcony, bay, chimney, door, F, frontBay, gable, grooves, hedge, IRON, ironFence, lantern, pane, panes, picket, pipe, rail, rear, saddle, shell, skylight, WHITE } from './kit';
import type { P2 } from './layout';
import { ULMEN, V, type Site } from './site';

const LEAF = [0xc98f3a, 0xb5722f, 0xd6a640, 0xa8642c] as const;

export function ulmen(t: Site): void {
  const west = (u0: number, u1: number, back = 0): Face => ULMEN.face(t.mass, u0, u1, -F - 0.8 - back);
  const east = (u0: number, u1: number, back = 0): Face => ULMEN.face(t.mass, u0, u1, F + 0.8 + back);
  southEnd(t);
  klinkerCorner(west(-17, -3), 14);
  timbered(west(0.6, 10.4), 9.8);
  tiledHouse(west(12.4, 26), 13.6);
  annex(west(26.8, 32.8, 1.4));
  violetKlinker(west(34, 42.4), 8.4);
  creamHouse(t, west(43.8, 57.4, 1.6), 13.6);
  northTip(t);

  villa(east(22.6, 31.6, 1.8), 9);
  yellowBrick(t, east(33, 45, 1.6), 12);
  lowHouse(east(46, 51.6, 1), 5.6);
  ivyGable(t, east(52.4, 57, 0.6), 4.6);
  bowWindows(t, east(57.8, 70.3, 1.4), 12.5);
  curvedPediments(east(70.6, 78), 7.4);
  redAndWhite(t, east(78.2, 88.4), 10.2);
  blackCube(east(89, 93, 0.6));
  street(t);
}

// ------------------------------------------------------------------ côté ouest

/** Immeuble de klinker brun : fenêtres blanches à carreaux, cage d'escalier vitrée, porte à quatre jours. */
function klinkerCorner(f: Face, w: number): void {
  const brick = 0x6e4236;
  const H = 14.2;
  shell(f, w, 10, 0, H, brick, 'brick');
  f.rect(0, w, 0, 0.6, 0.02, 0x4c2f29, 'brick');
  f.rect(0.3, 2.6, 0.1, 2.9, 0.03, 0x24272a);
  const o = { c: 3, r: 2, sill: 0x57352c };
  for (const y of [1.45, 4.75, 8.05, 11.3]) {
    if (y > 2) pane(f, 0.4, y, 2.1, 1.55, o);
    pane(f, 3.6, y, 2.4, 1.55, o);
    pane(f, 11.6, y, 1.9, 1.6, o);
    // assise de briques debout
    for (const u of [3.4, 11.4]) f.rect(u, u + (u > 5 ? 2.3 : 2.8), y + 1.55, y + 1.85, 0.015, 0x57332b, 'brick');
  }
  for (const [y, h] of [[3.9, 1.7], [6, 2.8], [9.2, 2.8], [12.4, 1.3]] as const) pane(f, 7.7, y, 1.7, h, { c: 3, r: h > 2 ? 4 : 2, sill: 0x57352c });
  f.block(7.4, 9.7, 2.9, 3.12, 0, 0.22, 0x57332b, 'brick');
  door(f, 7.9, 1.25, 2.5, 0x5b3026, { glass: 0x9fb0b8 });
  // bande de briques en relief à l'angle
  for (let k = 0; k < 30; k++) f.rect(10.7, 10.95, 0.8 + k * 0.45, 1.02 + k * 0.45, 0.04, 0x84503f, 'brick');
  f.block(-0.3, w + 0.3, H, H + 0.35, -0.2, 0.45, 0x5a5650);
  const n = f.side(w, 1);
  panes(n, [1.4, 5.8], [1.45, 4.75, 8.05, 11.3], 2.2, 1.55, o);
}

/** Maison à colombages : panneaux blancs, bois noirs, pignon à croupe, tuiles brunes et souche de brique. */
function timbered(f: Face, w: number): void {
  const m = f.mass;
  const [d, e, r] = [9, 2.9, 4.6];
  const [wall, beam, tiles] = [0xf4f3ef, 0x26241f, 0x6a5242];
  shell(f, w, d, 0, e, wall);
  // pignon coupé : la croupe couvre la pointe
  const cut = 0.72;
  const x = (y: number): number => ((y - e) / r) * (w / 2);
  f.shape([[0, e], [w, e], [w - x(e + r * cut), e + r * cut], [x(e + r * cut), e + r * cut]], 0, wall);
  const ridge = [f.p(w / 2, e + r, -1.7), f.p(w / 2, e + r, -d)];
  for (const [u, s] of [[-0.45, -1], [w + 0.45, 1]] as const) {
    const k = w / 2 + 0.45;
    const top = e + r * cut;
    const at = (y: number, z: number): THREE.Vector3 => f.p(u - (s * k * (y - e + 0.42)) / (r + 0.42), y, z);
    m.poly([at(e - 0.42, 0.45), at(top, 0.45), ridge[0], ridge[1], at(e - 0.42, -d)], tiles, f.t.clone().multiplyScalar(s).add(UP), 'tile');
  }
  const h = e + r * cut;
  m.poly([f.p(x(h) - 0.25, h - 0.12, 0.5), f.p(w - x(h) + 0.25, h - 0.12, 0.5), ridge[0]], tiles, f.n.clone().add(UP), 'tile');
  f.mass.poly([f.p(0, e, -d), f.p(w, e, -d), f.p(w / 2, e + r, -d)], wall, f.n.clone().negate());
  f.rect(0, w, 0, 0.75, 0.03, 0x74797c);
  // bois : sablières, poteaux, écharpes
  const bar = (a: P2, b: P2, k = 0.09): void => {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dy);
    const [nx, ny] = [(-dy / l) * k, (dx / l) * k];
    f.shape([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], 0.03, beam);
  };
  for (const y of [0.85, 1.9, e, 4.5]) {
    const i = Math.max(0, x(y));
    bar([i, y], [w - i, y]);
  }
  bar([x(h), h - 0.1], [w - x(h), h - 0.1]);
  for (const u of [0.1, 2.1, 4, 5.8, 7.7, w - 0.1]) bar([u, 0.8], [u, e]);
  for (const u of [2.6, 3.95, 5.85, 7.2]) bar([u, e], [u, Math.min(h, e + (Math.min(u, w - u) / (w / 2)) * r)]);
  bar([0.2, e], [x(h), h]);
  bar([w - 0.2, e], [w - x(h), h]);
  bar([0.3, 0.9], [2, e - 0.1]);
  bar([w - 0.3, 0.9], [7.8, e - 0.1]);
  bar([2.7, 4.5], [3.9, h - 0.2]);
  bar([7.1, 4.5], [5.9, h - 0.2]);
  for (const u of [2.35, 6]) pane(f, u, 1.25, 1.4, 1.25, { c: 2, r: 2, w0: 0.02 });
  pane(f, 4.2, 4.65, 1.4, 1.1, { c: 2, r: 2, w0: 0.02 });
  chimney(f, w / 2 - 0.4, -3.4, e + r - 0.6, e + r + 1.3, 0x8c5040);
  // côté de la petite rue transversale
  const s = f.side(0, -1);
  s.rect(0, d, 0, 0.75, 0.03, 0x74797c);
  for (const u of [0.1, 2.2, 4.4, 6.6, d - 0.1]) s.rect(u - 0.09, u + 0.09, 0.8, e, 0.03, beam);
  for (const y of [0.85, 1.9]) s.rect(0, d, y - 0.09, y + 0.09, 0.03, beam);
  for (const u of [2.7, 4.9]) pane(s, u, 1.2, 1.3, 1.3, { c: 2, r: 2, w0: 0.02 });
}

/** Longue maison blanche : toit de tuiles rouges à quatre châssis, porte noire à deux battants, treillis. */
function tiledHouse(f: Face, w: number): void {
  const [d, H, r] = [9, 5.7, 3.2];
  shell(f, w, d, 0, H, 0xf5f4f0);
  saddle(f, w, d, H, r, 0xb4583b, 0xf5f4f0);
  for (const u of [1.6, 5.4, 8.8, 11]) skylight(f, u, 1.25, d, H, r, 0.3, 0.55);
  f.block(0, w, 4.5, 4.64, 0, 0.07, 0xe2e0d8);
  f.rect(0, w, 0, 0.45, 0.02, 0xc9c6be);
  for (const u of [1, 3.7, 9.3, 11.6]) pane(f, u, 1.25, 1.15, 2.35, { c: 2, r: 4, band: 0xe9e7e0 });
  door(f, 6.1, 1.5, 3.3, IRON, { leaves: 2, frame: 0xe9e7e0, glass: 0x5b6a74 });
  for (const u of [5.5, 8]) f.block(u, u + 0.14, 2.9, 3.15, 0, 0.2, IRON);
  // treillis noirs contre le mur
  for (const u of [2.5, 5, 8.3, 10.7]) {
    for (let k = 0; k < 4; k++) f.rect(u + k * 0.2, u + k * 0.2 + 0.03, 0.3, 2.2 - (k % 3 ? 0 : 0.25), 0.09, IRON);
    for (const y of [0.6, 1.3, 2]) f.rect(u, u + 0.63, y, y + 0.03, 0.09, IRON);
    ivyAt(f, u + 0.3, 0.5, 1 + ((u * 7) % 3) * 0.3, u, 0.05);
  }
  pipe(f, w - 0.14, H);
  chimney(f, w * 0.55, -4.4, H + r - 0.7, H + r + 0.8, 0xa9553d);
  const n = f.side(w, 1);
  pane(n, 5.6, 1.6, 1.1, 1.4, { c: 2, r: 2 });
}

/** Dépendance blanche : aile basse à tuiles rouges, pignon à rives relevées. */
function annex(f: Face): void {
  shell(f, 6, 7, 0, 2.9, 0xf3f2ee);
  saddle(f, 3.2, 7, 2.9, 2.5, 0xb4583b, 0xf3f2ee, 0.2);
  for (const u of [0.5, 1.7]) skylight(f, u, 0.95, 7, 2.9, 2.5, 0.3, 0.75, 0.2);
  for (const u of [0.4, 1.8]) pane(f, u, 0.9, 1, 1.4, { c: 2, r: 2 });
  const g = f.at(2.9, 0.5);
  shell(g, 3.1, 6, 0, 2.9, 0xf3f2ee);
  gable(g, 3.1, 6, 2.9, 2.4, 0x7a5a48, 0xf3f2ee, 'none', 0.08);
  g.rect(0.5, 1.3, 0.2, 2.4, 0.03, 0xdfe0db);
  pane(g, 1.9, 0.9, 0.7, 1.5, { c: 1, r: 1, frame: 0x4a4f52 });
  chimney(g, 1.1, -0.2, 5, 6, 0xe9e7e0, 'none');
}

/** Immeuble de klinker violet et, contre lui, un haut pignon blanc aveugle. */
function violetKlinker(f: Face, w: number): void {
  const H = 13;
  shell(f, w, 7.5, 0, H, 0x54393c, 'brick');
  for (const [k, y] of [1.1, 4.7, 7.9, 10.9].entries())
    for (const u of [0.7, 4.7]) {
      pane(f, u, y, 2.9, k ? 1.75 : 2, { c: 3, r: 3, sill: 0xdedbd2 });
      f.rect(u - 0.15, u + 3.05, y + (k ? 1.75 : 2), y + (k ? 2 : 2.25), 0.016, 0x3f2a2e, 'brick');
    }
  f.block(0, w, 3.7, 3.95, 0, 0.14, 0x9aa19a);
  f.rect(0, w, 0, 0.6, 0.02, 0x3f2a2e, 'brick');
  f.block(-0.2, w + 0.2, H, H + 0.3, -0.2, 0.4, 0x4b4f52);
  // mur mitoyen aveugle, un peu plus haut
  f.at(w).block(0, 0.7, 0, H + 1, -7.5, 0.05, 0xdcdcd8, 'rough');
  pipe(f, w - 0.05, H, 0x5d6b74);
  f.at(w + 0.7, -0.4).block(0, 0.75, 0, 2.6, -0.2, 0, 0xeceae4);
}

/** Maison basse crème : fronton central, tuiles sombres moussues, fenêtres noires, clôture blanche à lattes. */
function creamHouse(t: Site, f: Face, w: number): void {
  const wall = 0xd9d2c1;
  const [d, H, r] = [6.4, 3.5, 2.5];
  shell(f, w, d, 0, H, wall);
  saddle(f, w, d, H, r, 0x5c5a4c, wall, 0.3);
  // mousse sur les tuiles
  const slope = (u: number, g: number): THREE.Vector3 => f.p(u, H - 0.07 + (r + 0.1) * g, 0.3 - (d / 2 + 0.3) * g);
  for (const [u, g, a, b] of [[0.1, 0.1, 1.5, 0.45], [1.9, 0.35, 1.3, 0.5], [3, 0.05, 1.2, 0.3], [0.4, 0.65, 2, 0.25], [11, 0.15, 1.4, 0.4], [12.2, 0.5, 1, 0.35]] as const)
    f.mass.poly([slope(u, g), slope(u + a, g + 0.05), slope(u + a * 0.9, g + b), slope(u + 0.15, g + b * 0.85)], 0x6f7a3c, f.n.clone().add(UP), 'tile');
  const b = frontBay(f, 4.2, 9.6, 0, 5.7, 1.9, 5, wall, 0x55534a);
  b.shape([[0.75, 5.95], [4.65, 5.95], [2.7, 7.25]], 0.03, 0xe6e0d1);
  b.block(-0.1, 5.5, 5.55, 5.7, 0, 0.12, 0xe6e0d1);
  const black = { c: 2, r: 3, frame: IRON, glass: 0x6a7a80 };
  for (const u of [1.1, 3.2]) pane(b, u, 3.85, 1.05, 1.45, { c: 2, r: 3, frame: IRON, glass: 0x5f6c70, sill: 0xb9b2a2 });
  for (const u of [0.9, 3.2]) pane(b, u, 0.5, 1.35, 2.3, { ...black, c: 4, band: 0xe9e3d5 });
  for (const u of [0.5, 2.5, 10.2, 12]) pane(f, u, 0.75, 1.15, 2.05, { ...black, band: 0xe9e3d5 });
  b.block(2.6, 2.8, 2.7, 2.95, 0, 0.35, 0x4a4f52);
  pipe(f, 0.1, H, 0xc9c2b2);
  chimney(f, 3.4, -2.6, H + r - 0.5, H + r + 0.6, 0x9a8d84);
  // clôture, plates-bandes et tapis de feuilles
  const g = f.at(0, 2.2);
  picket(g, -0.6, w + 0.6, 1, 0, 6);
  g.mass.poly([f.p(-0.6, 0.1, 0), f.p(w + 0.6, 0.1, 0), f.p(w + 0.6, 0.1, 2.2), f.p(-0.6, 0.1, 2.2)], 0x7d7a48, UP, 'rough');
  for (let k = 0; k < 9; k++) {
    const p = f.p(0.4 + k * 1.55, 0, 1.2);
    t.bush(p.x, 0.35, p.z, 0.5, 0.42, 0.5, t.pick([0x5a6d35, 0x7a7a3a, 0x6b5a34]), 0);
  }
}

/** Pointe nord, dans le creux de l'épingle : muret blanc, herbe, colonne d'affichage ancienne aux aplats de couleur inventés. */
function northTip(t: Site): void {
  const w = ULMEN.face(t.mass, 57.8, 63.5, -F - 1.2);
  w.block(0, 5.7, 0, 2.3, -0.25, 0, 0xe9e8e3, 'none', true);
  w.block(-0.05, 5.75, 2.3, 2.4, -0.3, 0.06, 0xb9b8b2, 'none', true);
  const [cx, cz] = ULMEN.at(59.4, -21);
  t.disc(cx, cz, 11.4, 11.4, 0.115, 0x7f9548);
  const [x, z] = ULMEN.at(65.4, -20);
  for (let k = 0; k < 9; k++) t.bush(cx + 9.6 * Math.cos(k * 0.36 - 2.6), 0.4, cz + 9.6 * Math.sin(k * 0.36 - 2.6), 0.9, 0.6, 0.9, k % 2 ? 0x5a6a3a : 0x8a5236, 0);
  t.mass.tube(V(x, 0, z), V(x, 3.3, z), 0.72, 0x5d6660, 10);
  // aplats de couleur inventés
  const c = [0xe8b13a, 0x3f7fa8, 0xd8573f, 0xe9e4d6, 0x5f9a6a, 0x8a5aa0, 0xe9e4d6, 0x2f4f8c, 0xe07f45, 0xcfd6d8];
  for (let k = 0; k < 10; k++) {
    const a = (k * Math.PI) / 5;
    const n = V(Math.cos(a), 0, Math.sin(a));
    const q = (d: number, y: number): THREE.Vector3 => V(x + n.x * 0.73 - n.z * d, y, z + n.z * 0.73 + n.x * d);
    t.mass.poly([q(-0.19, 0.7), q(0.19, 0.7), q(0.19, 1.75), q(-0.19, 1.75)], c[k], n);
    t.mass.poly([q(-0.19, 1.85), q(0.19, 1.85), q(0.19, 2.9), q(-0.19, 2.9)], c[(k + 4) % 10], n);
  }
  t.mass.add(new THREE.ConeGeometry(0.95, 0.55, 10), new THREE.Matrix4().setPosition(x, 3.55, z), 0x4c5650);
}

// ------------------------------------------------------------------ côté est

/** Villa blanche : pignon à lambrequin de bois découpé, balcon et grille en fer forgé, piliers. */
function villa(f: Face, w: number): void {
  const [d, H, r] = [10, 7, 3];
  const wall = 0xf4f3ef;
  shell(f, w, d, 0, H, wall);
  gable(f, w, d, H, r, 0x4e545a, wall, 'none', 0.8);
  // lambrequin : dents de bois sous la rive
  const k = r / (w / 2);
  for (const e of [0, 1])
    for (let i = 0; i < 12; i++) {
      const a = -0.75 + i * 0.44;
      const x = (v: number): number => (e ? w - v : v);
      const y = H + a * k - 0.2;
      f.shape([[x(a), y], [x(a + 0.44), y + 0.44 * k], [x(a + 0.22), y - 0.28]], 0.82, 0xfafaf7);
    }
  f.block(0, w, 3.7, 3.95, 0, 0.16, 0xe4e2da);
  f.block(0, w, 6.75, 6.9, 0, 0.12, 0xe4e2da);
  f.rect(0, w, 0, 0.7, 0.03, 0xb9b7b0);
  const o = { c: 2, r: 2, band: 0xe9e8e2 };
  for (const u of [0.7, 2.1, 5.4, 7]) pane(f, u, 4.4, 0.95, 1.75, { ...o, hood: 0xe9e8e2 });
  for (const u of [0.7, 2.1]) pane(f, u, 1.2, 0.95, 1.8, o);
  pane(f, 3.9, 7.4, 1.2, 1.35, o);
  for (const u of [2.2, 6]) pane(f, u, 7.5, 0.55, 0.8, { ...o, c: 1, r: 1 });
  // avant-corps du rez-de-chaussée portant le balcon
  f.block(4.3, 8.5, 0, 3.75, 0, 1.3, wall);
  f.block(4.1, 8.7, 3.6, 3.85, 0, 1.5, 0xe4e2da);
  const p = f.at(0, 1.3);
  door(p, 5.7, 1.3, 2.7, 0xe8e6df, { leaves: 2, frame: 0xdedcd4, glass: 0x6a7780 });
  for (const u of [4.55, 7.5]) pane(p, u, 1.1, 0.75, 1.7, { c: 1, r: 2, frame: 0x6e7a80 });
  rail(f, 4.2, 8.6, 3.85, IRON, 1.4, 1, 0.16);
  for (const u of [4.2, 8.6]) f.mass.poly([f.p(u, 3.95, 0), f.p(u, 3.95, 1.4), f.p(u, 4.85, 1.4), f.p(u, 4.85, 0)], IRON, f.t.clone().multiplyScalar(u < 5 ? -1 : 1));
  // grille sur muret sombre, piliers blancs
  const g = f.at(0, 2.2);
  g.block(-0.4, w + 0.4, 0, 0.45, -0.2, 0, 0x55595b, 'none', true);
  ironFence(g, -0.4, 2.1, 0.85, 0.45);
  ironFence(g, 3.7, w + 0.4, 0.85, 0.45);
  for (const u of [-0.5, 2.1, 3.3, w]) {
    g.block(u, u + 0.45, 0, 1.55, -0.35, 0.08, 0xeceae3, 'none', true);
    g.block(u - 0.07, u + 0.52, 1.55, 1.7, -0.42, 0.15, 0xd2d0c8, 'none', true);
  }
  // flanc sud, vu en arrivant du parc
  const s = f.side(0, -1);
  panes(s, [1.4, 4.6, 7.8], [1.2, 4.4], 1, 1.75, o);
  s.block(0, d, 3.7, 3.95, 0, 0.12, 0xe4e2da);
}

/** Immeuble de brique jaune : allèges bleues, balcons blancs arrondis, cage d'escalier vitrée, porche de garage. */
function yellowBrick(t: Site, f: Face, w: number): void {
  const H = 12.4;
  const [blue, white] = [0x4a669c, 0xf0efea];
  shell(f, w, 11, 0, H, 0xb7a06c, 'brick');
  rear(f, w, 11, H);
  f.block(-0.4, w + 0.4, H, H + 0.3, -11.3, 0.6, 0x8a8478, 'none', true);
  f.rect(0, w, 0, 1.1, 0.02, 0x9a8659, 'brick');
  const tall = { c: 2, r: 1, glass: 0x74848e, sill: null };
  for (let k = 0; k < 3; k++) {
    const y = 1.9 + k * 3.45;
    for (const u of [0.5, 9.4]) {
      if (k === 0 && u < 1) continue;
      pane(f, u, y, 2.3, 2.3, { ...tall, c: 3 });
      f.rect(u - 0.1, u + 2.4, y - 0.62, y, 0.05, blue);
      rail(f, u - 0.05, u + 2.35, y, white, 0.16, 0.8, 0.26);
    }
    for (const u of [3.3, 7.4]) {
      // deux balcons par étage autour de la cage d'escalier
      if (u > 7) continue;
      pane(f, u, y, 1, 2.35, tall);
      pane(f, u + 1.15, y, 1, 2.35, tall);
      curvedBalcony(f, u - 0.25, u + 2.4, y - 0.05, 1.1, white);
    }
    pane(f, 7.6, y, 1.1, 2.35, tall);
    if (k) curvedBalcony(f, 7.35, 9, y - 0.05, 0.9, white);
  }
  // cage d'escalier et entrée sous auvent de verre
  f.rect(5.85, 7.15, 3.6, 11.6, 0.03, white);
  for (let k = 0; k < 5; k++) for (const a of [5.95, 6.55]) f.rect(a, a + 0.5, 3.75 + k * 1.6, 5.2 + k * 1.6, 0.05, k % 2 ? 0x8fa0ab : 0x72828d);
  door(f, 5.9, 1.2, 2.5, 0x4d4037, { frame: white, glass: 0x9fb0b8 });
  f.block(5.5, 7.5, 2.95, 3.05, 0, 1, 0xd5dde0);
  for (const u of [5.2, 7.6]) f.at(0, 1.5).block(u, u + 0.7, 0.5, 1.5, -0.05, 0, white, 'none', true);
  // porche sombre au bout sud
  f.rect(0.3, 2.9, 0.05, 1.95, 0.06, 0x1f2224);
  f.rect(0.2, 3, 1.95, 2.35, 0.07, blue);
  pipe(f, w - 0.14, H, 0xe2e1db);
  // massifs au pied de l'immeuble
  for (let k = 0; k < 13; k++) {
    const u = 3.3 + k * 0.68;
    if (u > 5.4 && u < 7.4) continue;
    const p = f.p(u, 0, 0.9 + (k % 3) * 0.3);
    t.bush(p.x, 0.4, p.z, 0.6, 0.5, 0.55, t.pick([0x6f8a45, 0x86914a, 0x587038]), 0);
  }
}

/** Balcon à coins arrondis, dalle grise et barreaux blancs. */
function curvedBalcony(f: Face, u0: number, u1: number, y: number, out: number, color: number): void {
  const c = 0.4;
  const ring: P2[] = [[u0, 0], [u0, out - c], [u0 + c, out], [u1 - c, out], [u1, out - c], [u1, 0]];
  f.mass.poly(ring.map(([u, w]) => f.p(u, y, w)), 0xdedcd5, UP);
  f.mass.poly(ring.map(([u, w]) => f.p(u, y - 0.25, w)), 0x6b6a66, V(0, -1, 0));
  for (let i = 0; i + 1 < ring.length; i++) {
    const [a, b] = [ring[i], ring[i + 1]];
    const out3 = f.t.clone().multiplyScalar((a[0] + b[0]) / 2 - (u0 + u1) / 2).add(f.n.clone().multiplyScalar(i === 0 || i === 4 ? 0 : 1.5));
    const band = (y0: number, y1: number, k: number): void => f.mass.poly([f.p(a[0], y0, a[1]), f.p(b[0], y0, b[1]), f.p(b[0], y1, b[1]), f.p(a[0], y1, a[1])], k, out3);
    band(y - 0.25, y, 0x6b6a66);
    band(y + 0.86, y + 0.94, color);
    band(y + 0.08, y + 0.14, color);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(l / 0.2));
    for (let k = 0; k < n; k++) {
      const [p, q] = [(k + 0.3) / n, (k + 0.3) / n + 0.045 / l];
      const at = (g: number, h: number): THREE.Vector3 => f.p(a[0] + (b[0] - a[0]) * g, h, a[1] + (b[1] - a[1]) * g);
      f.mass.poly([at(p, y), at(q, y), at(q, y + 0.9), at(p, y + 0.9)], color, out3);
    }
  }
}

/** Maison basse blanche à tuiles, lierre à l'angle, muret planté. */
function lowHouse(f: Face, w: number): void {
  shell(f, w, 8.5, 0, 3.7, 0xf4f3ef, 'brick');
  saddle(f, w, 8.5, 3.7, 3.1, 0xa35238, 0xf4f3ef, 0.35);
  for (const u of [0.6, 3.6]) pane(f, u, 1, 1.2, 1.7, { c: 2, r: 2, frame: 0x3f4a4c });
  f.block(1.9, 3.6, 3.9, 5.6, -2.6, -0.4, 0xf4f3ef);
  pane(f, 2.1, 4.2, 1.3, 1.1, { c: 2, w0: -0.39, sill: null });
  f.block(1.7, 3.8, 5.6, 5.75, -2.7, -0.2, 0x8a4630);
  door(f, 2.2, 1, 2.2, 0x33403c, { frame: 0xe9e7e0 });
  ivyAt(f, w - 0.5, 1, 3.6, 3);
  ivyAt(f, 0.2, 0.8, 3, 6);
  hedge(f, 0, 2, 0.7, 1.1, 1.9, 0x5a7a3a);
  hedge(f, 3.5, w, 0.7, 1.1, 1.9, 0x5a7a3a);
}

/** Petite maison blanche, pignon sur rue : porte noire entre deux colonnes de lierre, jardinière maçonnée. */
function ivyGable(t: Site, f: Face, w: number): void {
  const wall = 0xf1f2f1;
  shell(f, w, 9, 0, 4.7, wall, 'brick');
  gable(f, w, 9, 4.7, 2.9, 0xb4583b, wall, 'brick', 0.15);
  f.block(0, w, 3.75, 3.9, 0, 0.07, 0xdcddda);
  for (const u of [1, 2.7]) pane(f, u, 4.3, 0.8, 1.35, { c: 2, r: 2, frame: 0x3b4044, sill: 0xdcddda });
  door(f, 1.75, 1.1, 2.7, 0x33383c, { glass: 0x74848e });
  hedge(f, 0.25, 1.35, 3.2, 0, 0.35, 0x44632c);
  hedge(f, 3.25, 4.35, 3.1, 0, 0.35, 0x3d5a2a);
  f.block(-0.3, 1.4, 0, 0.55, 0.9, 2.2, 0xa9a59b, 'rough', true);
  f.block(3.1, w + 0.3, 0, 0.55, 0.9, 2.2, 0xa9a59b, 'rough', true);
  for (const u of [0.1, 0.9, 3.5, 4.3]) {
    const p = f.p(u, 0, 1.55);
    t.bush(p.x, 0.75, p.z, 0.7, 0.45, 0.65, 0x5a7a3a, 0);
  }
}

/** Immeuble blanc à bow-windows : refends, porte noire sous auvent, haies et buis taillés en boule. */
function bowWindows(t: Site, f: Face, w: number): void {
  const wall = 0xf0efec;
  const H = 14;
  const line = 0xc9c7bf;
  shell(f, w, 11, 0, H, wall);
  rear(f, w, 11, H);
  grooves(f, w, 0.9, 3.7, line, 0.62);
  f.block(-0.2, w + 0.2, H - 0.1, H + 0.25, -0.2, 0.4, 0x6c7074);
  f.block(0, w, 3.8, 3.98, 0, 0.1, line);
  const dark = { c: 2, r: 1, frame: IRON, glass: 0x5c6a74, sill: line };
  // travée du sud : garage au pied, portes-fenêtres au-dessus
  f.rect(0.4, 3, 0.05, 1.7, 0.05, 0x2b2e33);
  for (const y of [0.45, 0.9, 1.3]) f.rect(0.5, 2.9, y, y + 0.04, 0.06, 0x454a50);
  pane(f, 0.9, 2.05, 1.5, 1.5, dark);
  for (const y of [4.5, 7.5]) {
    pane(f, 0.9, y, 1.5, 2.1, { ...dark, band: 0xe2e0d9 });
    rail(f, 0.85, 2.45, y, 0x4a4f55, 0.12, 0.8);
  }
  pane(f, 0.9, 10.6, 1.5, 1.5, dark);
  // deux saillies à trois pans sur un cul-de-lampe, balcon au sommet
  for (const u0 of [3.5, 9]) {
    const u1 = u0 + 3.4;
    f.block(u0 - 0.35, u1 + 0.35, 4, 4.75, 0, 0.95, wall);
    f.block(u0 - 0.5, u1 + 0.5, 4.7, 4.85, 0, 1.1, line);
    for (const [k, [g, l]] of bay(f, u0, u1, 4.8, 10.8, 1.15, 0.75, wall).entries()) {
      for (const y of [5.5, 8.4]) pane(g, k === 1 ? 0.2 : 0.35, y, k === 1 ? l - 0.4 : l - 0.75, 1.65, { ...dark, c: k === 1 ? 2 : 1 });
      g.block(0, l, 7.6, 7.75, 0, 0.06, line);
      rail(g, 0, l, 10.8, IRON, 0, 0.95, 0.2);
    }
    pane(f, u0 + 0.7, 11, 2, 2.1, dark);
    pane(f, u0 + 0.7, 1.55, 1.9, 1.7, { ...dark, band: 0xe2e0d9 });
  }
  // baies étroites entre les saillies
  for (const y of [5.4, 8.3, 11]) for (const u of [7.25, 8.1]) pane(f, u, y, 0.55, 1.6, { ...dark, c: 1 });
  // entrée : chambranle, porte noire, auvent sombre, deux pots
  f.block(6.95, 8.95, 0.2, 3.05, 0, 0.1, 0xe6e4dd);
  door(f.at(0, 0.1), 7.4, 1.1, 2.4, 0x23262a, { glass: 0x4a545b });
  f.block(6.5, 9.4, 3.2, 3.5, 0, 0.95, 0x33373c);
  for (const u of [6.7, 9]) {
    f.block(u, u + 0.4, 0, 0.75, 0.5, 0.9, 0x5d6166);
    const p = f.p(u + 0.2, 0, 0.7);
    t.bush(p.x, 1.1, p.z, 0.36, 0.5, 0.36, 0x3f5a2e, 0);
  }
  f.block(6.9, 9.2, 0, 0.16, 0, 1.2, 0x9a978e);
  // plates-bandes maçonnées : haie au fond, buis roux et boules devant
  for (const [a, b] of [[3.4, 6.5], [9.5, 12.4]] as const) {
    f.block(a, b, 0, 0.42, 0.2, 2.2, 0xa29e94, 'rough', true);
    hedge(f, a + 0.1, b - 0.1, 0.95, 0.3, 0.95, 0x3f6130, 0.42);
    hedge(f, a + 0.1, b - 0.1, 0.35, 1.7, 2.1, 0x8a7a3e, 0.42);
    for (const u of [a + 0.5, (a + b) / 2, b - 0.5]) {
      const p = f.p(u, 0, 1.45);
      t.bush(p.x, 0.85, p.z, 0.44, 0.44, 0.44, u === a + 0.5 ? 0x9a7f42 : 0x7f7a3a, 1);
    }
  }
  pipe(f, 0.05, H);
  const s = f.side(0, -1);
  for (const y of [7.6, 10.7]) for (const u of [2, 6.6]) pane(s, u, y, 1.1, 1.5, dark);
}

/** Immeuble blanc 1900 : baies jumelées sous fronton courbe, devanture à colonnettes noires, garage. */
function curvedPediments(f: Face, w: number): void {
  const wall = 0xeceae5;
  const H = 11;
  const line = 0xc6c3ba;
  shell(f, w, 11, 0, H, wall);
  rear(f, w, 11, H);
  grooves(f, w, 0.7, 3.8, line, 0.45);
  f.block(0, w, 3.95, 4.15, 0, 0.22, 0xdedbd3);
  f.block(-0.1, w + 0.1, H - 0.5, H, 0, 0.45, 0xdedbd3);
  for (let k = 0; k < 14; k++) f.block(0.2 + k * 0.52, 0.42 + k * 0.52, H - 0.72, H - 0.5, 0, 0.25, 0xdedbd3);
  const o = { c: 2, r: 2, glass: 0x4f5e60, sill: null };
  for (const u of [0.6, 4]) {
    for (const a of [u, u + 1.5]) pane(f, a, 4.9, 1, 2.1, o);
    f.rect(u + 1, u + 1.5, 4.9, 7, 0.04, 0xf4f3ee);
    f.block(u - 0.25, u + 2.75, 7.15, 7.35, 0, 0.22, line);
    // fronton segmentaire
    const arc = Array.from({ length: 8 }, (_, i): P2 => [u - 0.2 + (2.9 * i) / 7, 7.35 + 0.75 * Math.sin((Math.PI * i) / 7)]);
    f.shape([...arc].reverse(), 0.1, 0xf6f5f1);
    for (let i = 0; i < 7; i++) f.shape([[arc[i][0], arc[i][1] - 0.02], [arc[i + 1][0], arc[i + 1][1] - 0.02], [arc[i + 1][0], arc[i + 1][1] + 0.13], [arc[i][0], arc[i][1] + 0.13]], 0.2, line);
    f.block(u - 0.2, u + 2.7, 4.65, 4.85, 0, 0.2, line);
    for (const a of [u, u + 1.5]) pane(f, a, 8.55, 1, 1.55, o);
  }
  // devanture : deux grandes baies noires entre des colonnettes ; garage clair au sud
  f.rect(2.9, 7, 0.15, 3.6, 0.03, 0xf4f3ee);
  for (const u of [3.1, 5.4]) pane(f, u, 0.9, 1.4, 2.5, { c: 2, frame: IRON, glass: 0x3f4a50 });
  for (const u of [4.65, 5.15]) {
    const p = f.p(u, 0, 0.16);
    f.mass.tube(V(p.x, 0.25, p.z), V(p.x, 3.4, p.z), 0.12, IRON, 6, 0.09);
    f.block(u - 0.17, u + 0.17, 0, 0.3, 0, 0.33, IRON);
    f.block(u - 0.17, u + 0.17, 3.35, 3.55, 0, 0.33, IRON);
  }
  f.rect(0.3, 2.3, 0.05, 3, 0.03, 0xd8d8d3);
  for (const y of [0.7, 1.4, 2.1]) f.rect(0.35, 2.25, y, y + 0.04, 0.04, 0xb2b2ad);
  pipe(f, w - 0.12, H, 0x6b7478);
}

/** Immeuble de 1900 rouge et blanc : balcons en fer forgé sur consoles, perron, passage couvert pavé. */
function redAndWhite(t: Site, f: Face, w: number): void {
  const m = f.mass;
  const [red, white, line] = [0xa8402f, 0xf0eee9, 0xd0cdc5];
  const H = 15.4;
  const d = 11;
  const [p0, p1, ph] = [0.5, 3.3, 3.7];
  // murs percés d'un passage de part en part
  f.rect(0, p0, 0, 4.4, 0, white);
  f.rect(p1, w, 0, 4.4, 0, white);
  f.rect(p0, p1, ph, 4.4, 0, white);
  f.rect(0, w, 4.4, H, 0, red, 'brick');
  const back = new Face(m, f.p(0, 0, -d), f.t, f.n.clone().negate());
  back.rect(0, p0, 0, H, 0, 0xd8d5cd);
  back.rect(p1, w, 0, H, 0, 0xd8d5cd);
  back.rect(p0, p1, ph, H, 0, 0xd8d5cd);
  for (let y = 5; y < 14; y += 3.3) for (const u of [1, 3.6, 6, 8.4]) back.rect(u, u + 1.2, y, y + 1.7, 0.03, 0x66747f);
  for (const [u, e] of [[0, -1], [w, 1]] as const) m.poly([f.p(u, 0, 0), f.p(u, 0, -d), f.p(u, H, -d), f.p(u, H, 0)], 0xd8d5cd, f.t.clone().multiplyScalar(e));
  for (const [u, e] of [[p0, 1], [p1, -1]] as const) m.poly([f.p(u, 0, 0), f.p(u, 0, -d), f.p(u, ph, -d), f.p(u, ph, 0)], 0xc4c1b8, f.t.clone().multiplyScalar(e));
  m.poly([f.p(p0, ph, 0), f.p(p1, ph, 0), f.p(p1, ph, -d), f.p(p0, ph, -d)], 0x8d8a83, V(0, -1, 0));
  m.poly([f.p(p0, 0.1, 2.4), f.p(p1, 0.1, 2.4), f.p(p1, 0.1, -d - 6), f.p(p0, 0.1, -d - 6)], 0x6f6f66, UP, 'chevron');
  // cour claire au fond du passage
  const yard = f.at(0, -d - 6);
  yard.block(-1, 5.5, 0, 5, -0.3, 0, 0xe6e4dc);
  for (const u of [0.4, 2.4]) pane(yard, u, 1.3, 1.2, 1.6);
  hedge(yard, p0, 1.6, 1.4, 0.3, 1.2, 0x7f9548);
  // encadrement du passage, chasse-roues
  f.block(p0 - 0.15, p1 + 0.15, ph, ph + 0.12, 0, 0.12, line);
  for (const u of [p0 - 0.05, p1 - 0.25]) f.block(u, u + 0.3, 0, 0.7, 0, 0.3, 0x8d8a83);
  // rez-de-chaussée à refends, porte et perron, grilles
  grooves(f, w, 0.6, 4.2, line, 0.6, p1);
  f.block(0, w, 4.3, 4.6, 0, 0.25, white);
  const dark = { c: 2, r: 2, frame: 0x2b2f34, glass: 0x55636c };
  pane(f, 4, 2.1, 1.7, 1.75, { ...dark, band: white });
  pane(f, 8.1, 2.1, 1.7, 1.75, { ...dark, band: white });
  pane(f, 3.9, 0.2, 1.9, 1.15, { ...dark, c: 3, r: 1, sill: null });
  door(f, 6.4, 1.2, 3, 0x26292d, { y: 0.95, glass: 0x4a545b });
  for (let k = 0; k < 4; k++) f.block(6.2, 7.8, 0, 0.95 - k * 0.24, 0.4 + k * 0.3, 0.7 + k * 0.3, 0xa9a59b);
  for (const u of [6.15, 7.8]) f.block(u, u + 0.12, 0, 1.4, 0.45, 1.6, 0xd9d3bd, 'none', true);
  // étages : baies jumelées à chambranle blanc, balcons noirs sur consoles
  for (let k = 0; k < 3; k++) {
    const y = 5 + k * 3.35;
    for (const u of [0.7, 2.1, 7.9]) {
      pane(f, u, y, 1, 1.9, { ...dark, band: white, sill: white });
      f.block(u - 0.22, u + 1.22, y + 2.12, y + 2.32, 0, 0.2, white);
    }
    f.rect(4.1, 7.2, y - 0.4, y + 2.75, 0.02, white);
    pane(f, 4.4, y, 1.1, 2.3, dark);
    pane(f, 5.8, y, 1.1, 2.3, dark);
    balcony(f, 3.9, 7.4, y - 0.1, 1.2, IRON, false, white, 0.16);
    rail(f, 3.9, 7.4, y - 0.1, IRON, 1.21, 0.5, 0.5);
    for (const u of [4.2, 6.8]) f.mass.poly([f.p(u, y - 0.28, 0), f.p(u, y - 0.28, 1), f.p(u, y - 0.95, 0)], line, f.t);
    for (const u of [4.2, 6.8]) f.mass.poly([f.p(u + 0.3, y - 0.28, 0), f.p(u + 0.3, y - 0.28, 1), f.p(u + 0.3, y - 0.95, 0)], line, f.t.clone().negate());
    for (const u of [4.2, 6.8]) f.mass.poly([f.p(u, y - 0.95, 0), f.p(u + 0.3, y - 0.95, 0), f.p(u + 0.3, y - 0.28, 1), f.p(u, y - 0.28, 1)], white, f.n);
  }
  // chaînes d'angle et corniche, fronton rond au-dessus des balcons
  for (const u of [0, w - 0.42]) for (let k = 0; k < 18; k++) f.rect(u, u + (k % 2 ? 0.42 : 0.3), 4.7 + k * 0.58, 5.12 + k * 0.58, 0.02, white);
  f.block(-0.15, w + 0.15, H - 0.5, H, 0, 0.5, white);
  const dome = Array.from({ length: 9 }, (_, i): P2 => [3.9 + (3.5 * (8 - i)) / 8, H + 1.7 * Math.sin((Math.PI * i) / 8)]);
  f.shape(dome, 0.05, white);
  f.shape(dome.map(([u, y]) => [5.65 + (u - 5.65) * 0.6, H + 0.2 + (y - H) * 0.6] as const), 0.07, red, 'brick');
  m.poly([f.p(0, H, 0), f.p(w, H, 0), f.p(w, H + 2.6, -4), f.p(0, H + 2.6, -4)], 0x5a5f66, f.n.clone().add(UP), 'tile');
  m.poly([f.p(0, H + 2.6, -4), f.p(w, H + 2.6, -4), f.p(w, H, -d), f.p(0, H, -d)], 0x5a5f66, UP, 'tile');
  // bacs et plantes devant le perron
  hedge(f, 8.2, 10, 0.7, 0.9, 1.7, 0x4a6b36);
  const q = f.p(5.2, 0, 1.4);
  t.bush(q.x, 0.4, q.z, 0.6, 0.55, 0.6, 0x5a7a3a, 0);
}

function blackCube(f: Face): void {
  f.block(0, 4, 0, 8.6, -6, 0, 0x2d343b, 'none', true);
  for (let u = 0.5; u < 4; u += 0.5) f.rect(u, u + 0.03, 0.1, 8.5, 0.01, 0x232a30);
  pane(f, 0.8, 5.4, 2.2, 2, { c: 2, frame: 0x4a5259, glass: 0x6b7a86, sill: null });
  pane(f, 0.8, 0.5, 2.4, 2.4, { c: 2, frame: 0x4a5259, glass: 0x55626c, sill: null });
}

// ------------------------------------------------------------------ chaussée et trottoirs

/** Bout sud hors course : la rue continue derrière une barrière, maisons et arbres en enfilade. */
function southEnd(t: Site): void {
  t.flat([ULMEN.at(-70, -5.4), ULMEN.at(-7, -5.4), ULMEN.at(-7, 5.4), ULMEN.at(-70, 5.4)], 0.02, 0x676a6e);
  for (const e of [-1, 1]) t.flat([ULMEN.at(-70, e * 5.6), ULMEN.at(-8, e * 5.6), ULMEN.at(-8, e * 11.6), ULMEN.at(-70, e * 11.6)], 0.09, 0x9a948a, t.mass, 'chevron');
  // abords du virage : pavés jusqu'aux façades
  t.flat([ULMEN.at(-8, -11.8), ULMEN.at(-8, 5.6), ULMEN.at(2, 0), ULMEN.at(24, -8), ULMEN.at(24, -11.8)], 0.05, 0x8d877d, t.mass, 'chevron');
  t.flat([ULMEN.at(-8, 5.6), ULMEN.at(-8, 11.6), ULMEN.at(-2, 22), ULMEN.at(6, 10)], 0.05, 0x8d877d, t.mass, 'chevron');
  const f = Face.on(t.mass, ULMEN.at(-9, -5), ULMEN.at(-9, 5), ULMEN.at(10, 0));
  for (let k = 0; k < 10; k++) f.block(k, k + 1, 0.62, 0.9, -0.05, 0.05, k % 2 ? WHITE : 0xc8352e, 'none', true);
  for (const k of [0.4, 5, 9.6]) f.block(k - 0.06, k + 0.06, 0, 0.62, -0.05, 0.05, 0x8b9094, 'none', true);
  const yellow = ULMEN.face(t.mass, -40, -22, -12.4);
  shell(yellow, 18, 10, 0, 11, 0x9c4f3c, 'brick');
  panes(yellow, [1.2, 5, 8.8, 12.6, 15.6], [1.3, 4.5, 7.7], 1.7, 1.6, { c: 2, r: 2 });
  saddle(yellow, 18, 10, 11, 3.2, 0x8a4a36, 0x9c4f3c, 0.4, 'brick');
  const row = ULMEN.face(t.mass, -42, -20, 12.6);
  shell(row, 22, 9, 0, 5.6, 0xeeece4);
  saddle(row, 22, 9, 5.6, 3.4, 0xa35238, 0xeeece4);
  panes(row, [1.5, 5.2, 9.6, 14, 18.2], [1.2, 3.6], 1.3, 1.5, { c: 2, r: 2 });
  for (const [u, lat, k] of [[-14, 9.3, 0.8], [-20, -9, 0.75], [-32, 9.2, 0.85], [-34, -9, 0.8], [-48, 6, 0.95], [-52, -5, 1]] as const) {
    const [x, z] = ULMEN.at(u, lat);
    t.trees.push({ x, z, s: k, yaw: u, color: t.pick([0xe0b83e, 0xb3a640, 0xb9672c]) });
  }
  for (const [u, lat, c] of [[-14, -4, 0x8b2f2a], [-20, 4, 0x23262b], [-26, -4, 0x7f858b]] as const) {
    const [x, z] = ULMEN.at(u, lat);
    t.cars.push({ x, z, yaw: ULMEN.yaw + (lat > 0 ? 0 : Math.PI), color: c });
  }
}

/** Couronne d'un orme de la voûte : écart vers la rue, le long de la rue, hauteur, rayon. */
const CROWN = [
  [-0.2, 0, 9.4, 1.6], [0.5, 2.2, 8.7, 1.6], [0.5, -2.2, 8.9, 1.6], [2.3, 1.3, 9.4, 1.7], [2.3, -1.4, 9.2, 1.6], [1.5, 0, 11.3, 1.8], [3.7, 0.3, 11.9, 1.6],
  // au-dessus de la chaussée : bas des feuilles à plus de 8 m
  [4.5, 1, 10.1, 1.95], [4.9, -2, 10.4, 1.95], [6.9, 2.4, 10.9, 1.9], [7.4, -0.8, 11, 2.1], [9.6, 1, 11.4, 2], [9.4, -2.6, 11.7, 1.8],
] as const;
const OVER_STREET = 7;

/** Grand orme penché sur la rue ; `reach` : sa couronne rejoint celle d'en face. */
function archElm(t: Site, u: number, lat: number, k: number, colors: readonly number[], reach: boolean): void {
  const e = -Math.sign(lat);
  const at = (d: number, a: number, y: number): THREE.Vector3 => {
    const [x, z] = ULMEN.at(u + a * k, lat + e * d);
    return V(x, y * k, z);
  };
  const bark = 0x4d4136;
  t.mass.tube(at(0, 0, 0), at(0.1, 0.1, 5.2), 0.3 * k, bark, 6, 0.23 * k);
  t.mass.tube(at(0.1, 0.1, 5.2), at(1.4, 0, 10.6), 0.21 * k, bark, 5, 0.08 * k);
  const limbs = [[2.2, 1.3, 8.7], [0.5, -2, 8.4], [0.4, 2, 8.2], [reach ? 5.4 : 2.6, -0.8, reach ? 10.2 : 9]] as const;
  limbs.forEach(([d, a, y], i) => t.mass.tube(at(0.1, 0.1, 4.7 + i * 0.35), at(d, a, y), 0.14 * k, bark, 4, 0.06 * k));
  for (const [d, a, y, r] of reach ? CROWN : CROWN.slice(0, OVER_STREET)) {
    const c = at(d, a + (t.rand() - 0.5) * 0.7, y + (t.rand() - 0.5) * 0.5);
    const s = r * k * (0.95 + t.rand() * 0.2);
    t.bush(c.x, c.y, c.z, s, s * 0.74, s, t.pick(colors), 0);
  }
}

/** Voûte d'ormes, réverbères noirs, files de voitures au ras des bordures, feuilles au sol. */
function street(t: Site): void {
  const e = 0.09;
  // bandes pavées de part et d'autre du bitume : la chaussée paraît étroite, on roule dessus pareil
  const [s0, s1] = [t.sAt(ULMEN.at(6)), t.sAt(ULMEN.at(60))];
  for (const side of [-1, 1]) t.strip(s0, s1, side * 4.7, side * 7.4, 0.03, 0x858077, 'brick', t.paint);
  const pits: P2[] = [];
  for (const [u, lat, k] of [[1.8, -10.4, 0.95], [11.4, -10.3, 1], [19.3, -10.4, 0.95], [29.8, -10.3, 1.02], [38.2, -10.4, 0.96], [47.2, -10.4, 1.04], [57.6, -10.4, 1], [67, -10.6, 1.05], [23.4, 10.4, 0.95], [32.2, 10.3, 1.02], [43.2, 10.3, 0.96], [51.4, 10.3, 1.03], [59.2, 10.3, 0.97], [71.2, 10.3, 1.03], [79.2, 10.4, 0.96], [88.5, 10.4, 1]] as const) {
    if (!t.free(...ULMEN.at(u, lat), 9.4)) continue;
    pits.push([u, lat]);
    // course d'anciennes : la rue reste ouverte au-dessus, les fanions y passent
    archElm(t, u, lat, k, [[0xd2a83a, 0xbf9a38, 0xa8963a], [0xa8963a, 0x8f9a45, 0xb9a040], [0xc98a33, 0xd2a83a, 0xb06f2c]][pits.length % 3], !t.vintage);
  }
  for (const [u, lat] of pits) {
    const c = ULMEN.at(u, lat);
    const [a, b] = [Math.sign(lat) * 9.3, Math.sign(lat) * 11.2];
    t.flat([ULMEN.at(u - 2, a), ULMEN.at(u + 2, a), ULMEN.at(u + 1.8, b), ULMEN.at(u - 1.8, b)], e + 0.02, 0x5f4c38);
    for (let k = 0; k < 3; k++) t.tuft(...ULMEN.at(u - 1.5 + k * 1.5, (a + b) / 2 + (t.rand() - 0.5)), 0.4, 0.5, 5, [0x5f7d38, 0x7f8f3c, 0x8aa04a], e);
    // tapis de feuilles autour du pied
    for (let k = 0; k < 4; k++) t.disc(c[0] + (t.rand() - 0.5) * 2.2, c[1] + (t.rand() - 0.5) * 3.4, 0.5 + t.rand() * 0.5, 0.4 + t.rand() * 0.5, e + 0.03 + k * 0.004, t.pick(LEAF), 'rough', 6);
  }
  for (const [u, lat] of [[-1, -10.2], [21.6, -10.2], [45.3, -10.2], [35.5, 10.2], [56.9, 10.2], [77, 10.2]] as const) {
    const [x, z] = ULMEN.at(u, lat);
    if (t.free(x, z, 8.8)) lantern(t.mass, x, z);
  }
  parked(t);
  for (const [u, lat, y] of [[37.5, 10.8, 1], [75, 10.7, 4], [49.8, -10.7, 2], [24, -11, 5]] as const) t.person(...ULMEN.at(u, lat), y, 0.09);
  // feuilles tombées sur la chaussée, serrées contre les bordures
  for (let i = 0; i < 520; i++) {
    const s = s0 - 8 + t.rand() * (s1 - s0 + 14);
    const c = t.on(s, (t.rand() < 0.5 ? -1 : 1) * (7.3 - 5.5 * t.rand() ** 2.2));
    const [r, a] = [0.1 + t.rand() * 0.15, t.rand() * 6];
    t.flat([0, 1, 2].map((k): P2 => [c.x + r * Math.cos(a + k * 2.1), c.z + r * Math.sin(a + k * 2.1)]), 0.05, t.pick(LEAF), t.paint, 'none');
  }
  for (let i = 0; i < 110; i++) {
    const c = t.on(s0 + t.rand() * (s1 - s0), (i % 2 ? -1 : 1) * (6.6 + t.rand() * 0.6));
    const [r, a, l] = [0.2 + t.rand() * 0.25, ULMEN.yaw + (t.rand() - 0.5) * 0.4, 1.6 + t.rand() * 1.8];
    t.flat([0, 1, 2, 3, 4].map((k): P2 => {
      const [p, q] = [r * l * Math.cos(k * 1.257), r * Math.sin(k * 1.257)];
      return [c.x + p * Math.sin(a) + q * Math.cos(a), c.z + p * Math.cos(a) - q * Math.sin(a)];
    }), 0.042, t.pick(LEAF), t.paint);
  }
  // traînées de feuilles le long des bordures et des clôtures
  for (let i = 0; i < 90; i++) {
    const [x, z] = ULMEN.at(-2 + t.rand() * 90, (t.rand() < 0.5 ? -1 : 1) * (8.2 + t.rand() * 3));
    if (t.free(x, z, 8.6)) t.disc(x, z, 0.3 + t.rand() * 0.6, 0.35 + t.rand() * 0.8, e + 0.035 + (i % 6) * 0.002, t.pick(LEAF), 'rough', 5);
  }
  // feuilles en désordre sur les trottoirs
  for (let i = 0; i < 350; i++) {
    const u = -2 + t.rand() * 88;
    const lat = (t.rand() < 0.5 ? -1 : 1) * (7.95 + t.rand() * 3.3);
    const [x, z] = ULMEN.at(u, lat);
    if (!t.free(x, z, 7.9)) continue;
    const r = 0.09 + t.rand() * 0.14;
    const a = t.rand() * 6;
    t.flat([0, 1, 2].map((k): P2 => [x + r * Math.cos(a + k * 2.1), z + r * Math.sin(a + k * 2.1)]), e + 0.045, t.pick(LEAF), t.paint, 'none');
  }
}

/** Voitures garées : files continues, pare-chocs contre pare-chocs ; la course d'anciennes les espace pour la paille et le public. */
function parked(t: Site): void {
  const put = (u: number, lat: number, color: number): void => {
    const [x, z] = ULMEN.at(u, lat);
    if (t.free(x, z, 8.7)) t.cars.push({ x, z, yaw: ULMEN.yaw + (lat < 0 ? Math.PI : 0), color, y: 0.09 });
  };
  if (t.vintage) {
    for (const [u, lat, color] of [[5.6, -9.9, 0x9a2430], [16, -9.9, 0x33383e], [24, -9.9, 0x2c3f5c], [35, -9.9, 0x5b6876], [41.6, -9.9, 0xffffff], [51.4, -9.9, 0x24325a], [62, -9.7, 0xe4e6e6], [27, 9.9, 0xb02a2c], [40, 9.9, 0x9aa0a5], [46.4, 9.9, 0x23262b], [62.5, 9.9, 0x3a4350], [67, 9.9, 0xc9cccd], [82.6, 9.9, 0x7d8ea0]] as const) put(u, lat, color);
    return;
  }
  const colors = [0x33383e, 0xc9cccd, 0x2c3f5c, 0x7f858b, 0x9a2430, 0x23262b, 0xe4e6e6, 0x5b6876, 0x24325a, 0x9aa0a5, 0x3a4350, 0xb02a2c, 0x7d8ea0] as const;
  let i = 0;
  // places vides : devant les garages et le passage couvert
  for (const [side, from, to, gaps] of [[-1, 1, 76, [32.4]], [1, 24, 94, [80.2]]] as const)
    for (let u: number = from; u < to; u += 4.5 + t.rand() * 0.35) {
      if (gaps.some((g) => Math.abs(g - u) < 3)) continue;
      i++;
      const vanColor = side < 0 && Math.abs(u - 42) < 2.3 ? 0xa9c9ae : side > 0 && Math.abs(u - 62) < 2.3 ? 0xb4b8ba : 0;
      if (vanColor) {
        van(t, ...ULMEN.at(u, side * 8.95), ULMEN.yaw + (side < 0 ? Math.PI : 0), vanColor);
        u += 0.6;
      } else put(u, side * (8.76 + t.rand() * 0.1), colors[(i * 5) % colors.length]);
    }
}

/** Fourgon de camping garé, toit relevé, sans marque. */
function van(t: Site, x: number, z: number, yaw: number, color: number): void {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const box = (w: number, h: number, l: number, a: number, y: number, b: number, c: number): void => t.box(x + a * cos + b * sin, y + 0.09, z - a * sin + b * cos, w, h, l, yaw, c);
  box(1.86, 0.85, 4.6, 0, 0.78, 0, color);
  box(1.72, 0.72, 3.5, 0, 1.55, -0.45, 0x2b343a);
  box(1.76, 0.16, 3.6, 0, 1.96, -0.45, color);
  for (const l of [-2.16, -0.95, 0.35]) box(1.78, 0.74, 0.14, 0, 1.55, l, color);
  box(1.6, 0.5, 0.1, 0, 1.42, 1.38, 0x2b343a);
  box(1.88, 0.14, 4.7, 0, 0.42, 0, 0x4a5552);
  for (const s of [-1, 1]) {
    box(0.36, 0.2, 0.05, s * 0.68, 0.85, 2.32, 0xf4f3e6);
    box(0.16, 0.4, 0.05, s * 0.82, 0.95, -2.32, 0xb3262a);
    for (const l of [1.45, -1.45]) t.mass.add(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 9), new THREE.Matrix4().makeRotationY(yaw).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)).setPosition(x + s * 0.86 * cos + l * sin, 0.43, z - s * 0.86 * sin + l * cos), 0x17181b);
  }
}

