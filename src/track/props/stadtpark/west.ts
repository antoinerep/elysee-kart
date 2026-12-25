/**
 * Stadtpark : bas de l'Ohlsdorfer Straße, place pavée, Alsterdorfer Straße, Himmelstraße. Façades d'après les vues de rue,
 * rangées dans l'ordre réel. Ni enseigne, ni numéro, ni plaque.
 */
import { SURFACE_LIMITS, type P2 } from './layout';
import * as THREE from 'three';
import { Face } from '../caventou/kit';
import { balcony, door, F, gable, hedge, IRON, lantern, mansard, pane, plainWall, saddle, shell, WHITE } from './kit';
import { avenue, beacons, cars, facade, front, lampsAlong, shop } from './frontage';
import { SOUTH, V, type Site } from './site';

/** Retrait des façades de la Himmelstraße, derrière les voitures en épi. */
const SET = 14.6;
const LINDEN = [0x7f8f3c, 0x8f9a45, 0xa8963a, 0x6f8a3c] as const;
const BRICK = [0x9a4a38, 0xa65a45, 0x8d4a3a] as const;
const FRAME = 0x3d444b;
/** Cuivre patiné des longs toits de la Himmelstraße. */
const VERDIGRIS = 0x86bfa6;

export function buildWest(t: Site): void {
  lowerStreet(t);
  marketplace(t);
  alster(t);
  himmel(t);
}

// ------------------------------------------------------------------ outils

/** Arbre de rue, sans jamais empiéter sur la piste ni sur le raccourci. */
function tree(t: Site, [x, z]: P2, s: number, color: number, y = 0): void {
  if (t.free(x, z, 9.2, 5)) t.trees.push({ x, z, y, s, yaw: x + z, color });
}

/** Vélo adossé : deux roues, cadre, guidon. */
export function bike(t: Site, [x, z]: P2, yaw: number, color: number, y = 0.09): void {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const q = (l: number, h: number): THREE.Vector3 => V(x + s * l, y + h, z + c * l);
  for (const l of [-0.52, 0.52]) {
    const m = new THREE.Matrix4().makeRotationY(yaw + Math.PI / 2).setPosition(x + s * l, y + 0.33, z + c * l);
    t.mass.add(new THREE.TorusGeometry(0.31, 0.03, 3, 8), m, 0x1f2224);
  }
  for (const [a, b] of [[q(-0.52, 0.33), q(-0.12, 0.8)], [q(-0.12, 0.8), q(0.38, 0.78)], [q(-0.05, 0.36), q(0.38, 0.78)], [q(0.52, 0.33), q(0.36, 0.98)]] as const) t.mass.tube(a, b, 0.025, color, 3);
}

// ------------------------------------------------------------------ Ohlsdorfer Straße, partie basse

function lowerStreet(t: Site): void {
  const m = t.mass;
  // rive est : haies au pied du klinker gris, puis grand immeuble de brique brun-rouge à cage d'escalier vitrée
  const h = SOUTH.face(m, 18, 45, -F);
  h.block(0, 27, 0, 0.7, -0.5, 0, 0x8a5a48, 'brick', true);
  hedge(h, 0, 27, 2, -1.6, -0.5, 0x46612f);
  tree(t, SOUTH.at(24, -16), 0.62, 0xc98a33);
  tree(t, SOUTH.at(35, -18), 0.7, 0xa8963a);
  const w = 32;
  const b = SOUTH.face(m, 75.5, 75.5 + w, -F - 1);
  const wall = 0x74402f;
  shell(b, w, 12, 0, 20, wall, 'brick');
  for (const u of [1.4, 4.6, 7.8, 16.2, 19.4, 22.6, 27, 29.6]) for (let k = 0; k < 6; k++) {
    if (k === 0 && u > 26) continue;
    pane(b, u, 1.5 + k * 3, 1.7, 1.45, { c: 2, frame: WHITE });
  }
  b.rect(12, 14.2, 2.6, 19.4, 0.04, WHITE);
  for (let k = 0; k < 11; k++) b.rect(12.12, 14.08, 2.75 + k * 1.52, 4.12 + k * 1.52, 0.06, 0x7f909c);
  door(b, 12.3, 1.6, 2.3, 0x2f3a40);
  // porche du garage, lierre au pied
  b.rect(26.6, 31.2, 0, 2.7, 0.03, 0x1c1f22);
  b.block(26.3, 31.5, 2.7, 3, 0, 0.7, 0xb9b4a8);
  for (let k = 0; k < 7; k++) b.shape([[0.2 + k * 1.6, 0], [2 + k * 1.6, 0], [1.7 + k * 1.6, 1.4 + (k % 3) * 0.9], [0.9 + k * 1.6, 2.2 + (k % 2) * 1.4]], 0.075 + k * 0.002, k % 2 ? 0x4a5f34 : 0x5a6a30, 'rough');
  plainWall(b.side(w, 1), 12, 1.6, 20);
  plainWall(b.side(0, -1), 12, 1.6, 20);
  hedge(b, 15, 26, 1.1, 0.3, 1.1, 0x4f6b33);
  // terrasse de bistrot au pied de l'angle, balises rouges et blanches
  for (let k = 0; k < 4; k++) {
    const [x, z] = SOUTH.at(110 + k * 3, -10.6);
    t.disc(x, z, 0.45, 0.45, 0.8, 0xd9c9a4, 'none', 7);
    m.tube(V(x, 0, z), V(x, 0.8, z), 0.04, IRON, 4);
    for (const a of [0.4, 3.5]) t.box(x + Math.cos(a) * 0.8, 0.45, z + Math.sin(a) * 0.8, 0.42, 0.5, 0.42, a, 0x8a5a38);
  }
  const bottom = t.sAt(SOUTH.at(112));
  beacons(t, [[bottom, -8.7], [bottom + 5, -8.7], [bottom + 10, -8.7]]);

  // rive ouest : grands arbres, puis immeuble à longs balcons blancs
  const l = SOUTH.face(m, 110, 82, F + 1.6);
  const L = 28;
  shell(l, L, 12, 0, 18, 0xe4dfd3);
  l.rect(0, L, 0, 3, 0.03, 0x6d6a64);
  for (let k = 0; k < 5; k++) {
    const y = 3.4 + k * 2.9;
    for (const u of [0.8, 4.6, 8.4, 15.4, 19.2, 23]) pane(l, u, y, 2.7, 2, { c: 2, frame: 0x5b6066, sill: null });
    for (const [u0, u1] of [[0.4, 12.4], [15, 27]] as const) l.block(u0, u1, y - 0.25, y + 0.85, 0, 1.3, WHITE, 'none');
  }
  for (const u of [2, 8, 18, 23]) l.rect(u, u + 2.8, 0.1, 2.5, 0.05, 0x3d4348);
  plainWall(l.side(L, 1), 12, 3.4, 18);
  for (const u of [86, 95, 104]) tree(t, SOUTH.at(u, 10.2), 0.72, t.pick(LINDEN));
  for (let k = 0; k < 6; k++) bike(t, SOUTH.at(90 + k * 0.75, 10.8), SOUTH.yaw + 1.3, [0xc93a34, 0x2f5f8c, 0x2a2d30, 0x5f9a6a][k % 4]);
  // voitures le long des deux trottoirs, réverbères, garde-corps bas
  const cars = [[78, -9.9], [84, -9.9], [90, -9.9], [30, -9.9], [58, 9.9], [64, 9.9], [70, 9.9]] as const;
  const colors = [0xb9bdc0, 0xb0302c, 0x2f3a45, 0xe5e6e2, 0x51603a, 0x23262b, 0x7f858b, 0x9a7a35, 0x3d4147];
  cars.forEach(([u, lat], i) => {
    const [x, z] = SOUTH.at(u, lat);
    t.cars.push({ x, z, yaw: SOUTH.yaw + (lat > 0 ? 0 : Math.PI), color: colors[i], y: 0.09 });
  });
  for (const [u, lat] of [[56, -9.4], [98, -9.4], [112, 9.4], [76, 9.4]] as const) {
    const [x, z] = SOUTH.at(u, lat);
    t.lamps.push({ x, z, yaw: SOUTH.yaw + (lat < 0 ? Math.PI / 2 : -Math.PI / 2) });
  }
  for (const [u, lat, a] of [[60, -10.4, 1], [72, -10.2, 4], [100, 10.6, 2], [102, 10.2, 5.2], [46, 10.6, 3]] as const) t.person(...SOUTH.at(u, lat), a, 0.09);
}

// ------------------------------------------------------------------ la place

function marketplace(t: Site): void {
  const m = t.mass;
  t.strip(t.sAt(SURFACE_LIMITS.square), t.sAt(SURFACE_LIMITS.asphalt), -5.95, 5.95, 0.018, 0x88837b, 'rubble', t.paint, 3);
  // rangée nord, d'est en ouest : longue brique courbe à comble brun, brique à toit orange, immeuble blanc plus haut, angle nervuré à toit rouge
  const [s0, s1] = [t.sAt(SOUTH.at(113)), t.sAt([-134, 112.5])];
  const n = Math.round((s1 - s0) / 7);
  const H = 17.4;
  for (let k = 0; k < n; k++) {
    const { f, w } = facade(t, s0 + ((s1 - s0) * k) / n, s0 + ((s1 - s0) * (k + 1)) / n, F + 0.8);
    const orange = k >= n * 0.58;
    const wall = orange ? BRICK[1] : BRICK[0];
    shell(f, w, 11, 0, H, wall, 'brick', 0x6f6a63);
    saddle(f, w, 11, H + 0.2, 3, orange ? 0xcf6a42 : 0x6d5c55, wall, 0.04, 'brick');
    // bandeaux de fenêtres et panneaux bruns ; fenêtres séparées sous le toit orange
    for (let j = 0; j < 4; j++) {
      const y = 4.6 + j * 3.15;
      if (orange) {
        for (const u of [0.5, 2.8, 5]) if (u + 1.5 < w) pane(f, u, y, 1.5, 1.7, { c: 2 });
        continue;
      }
      f.rect(0, w, y - 0.16, y, 0.05, 0xd8cdb9);
      f.rect(0.35, w - 0.35, y, y + 1.75, 0.03, 0xefece4);
      for (let q = 0; q < 3; q++) f.rect(0.5 + (q * (w - 0.8)) / 3, 0.3 + ((q + 1) * (w - 0.8)) / 3, y + 0.1, y + 1.62, 0.05, q % 2 ? 0x6f818d : j % 2 ? 0x586974 : 0x6b4a3c);
    }
    f.block(-0.1, w + 0.1, H - 0.3, H + 0.2, -0.2, 0.3, 0xd8cdb9);
    shop(f, w, 0x7c2434);
  }
  const tall = s1 + 19;
  for (const [u0, u1] of [[s1 + 0.4, s1 + 9.5], [s1 + 9.5, tall]] as const)
    front(t, u0, u1, 1, { lv: 6, wall: 0xeeece6, win: { w: 1.9, h: 1.7, step: 2.9, c: 2, frame: 0x4a5056 }, long: { rail: WHITE, slab: 0xdad7ce }, roof: 'mansard', tiles: 0x3b4048, shop: 0x8a3346 });
  // terrasse de café sous les stores bordeaux
  for (let k = 0; k < 7; k++) {
    const c = t.on(s0 + 5 + k * 4.4, 10.2);
    t.disc(c.x, c.z, 0.42, 0.42, 0.85, 0xd9c9a4, 'none', 7);
    m.tube(V(c.x, 0.09, c.z), V(c.x, 0.85, c.z), 0.04, IRON, 4);
    for (const a of [0.6, 3.6]) t.box(c.x + Math.cos(a + k) * 0.8, 0.55, c.z + Math.sin(a + k) * 0.8, 0.42, 0.08, 0.42, k, 0x8a5a38), t.box(c.x + Math.cos(a + k) * 1.0, 0.8, c.z + Math.sin(a + k) * 1.0, 0.4, 0.5, 0.06, -a - k + Math.PI / 2, 0x8a5a38);
  }
  // angle de l'Alsterdorfer Straße : immeuble clair à fines nervures, balcons arrondis beiges, façade en arrondi, toit rouge bas
  const [r0, r1] = [tall + 0.4, t.sAt([-182, 86]) - 14];
  const q = Math.max(3, Math.round((r1 - r0) / 6));
  for (let k = 0; k < q; k++) {
    const { f, w } = facade(t, r0 + ((r1 - r0) * k) / q, r0 + ((r1 - r0) * (k + 1)) / q, F + 0.6);
    const top = 17.4;
    shell(f, w, 9, 0, top, 0xe6e1d5);
    saddle(f, w, 9, top, 2.4, 0x8f4338, 0xe6e1d5, 0.04);
    for (let j = 0; j * 3.1 + 6 < top; j++) {
      const y = 4.5 + j * 3.1;
      f.rect(0.1, w - 0.1, y, y + 2, 0.03, 0x5f7280);
      if (k === q - 1) f.block(0, w, y - 0.2, y + 0.75, 0, 0.9, 0xd9cbb0);
    }
    for (let u = 0.1; u < w; u += 1.05) f.rect(u, u + 0.2, 3.6, top - 0.1, 0.16, 0xf4f2ec);
    f.rect(0, w, 3, 3.6, 0.12, k % 2 ? 0xe8bf3a : 0x2f6fa8);
    f.rect(0, w, 0, 3, 0.02, 0x4f5d66);
    for (let u = 0; u < w; u += 1.5) f.rect(u, u + 0.12, 0, 3, 0.05, 0xb9b5ab);
    f.rect(0, w, 0, 0.4, 0.06, 0x8d8a82);
    if (k === q - 1) plainWall(f.side(w, 1), 9, 4.4, top);
  }

  // la place : pavés en éventail, bandes de dalles, kiosques octogonaux, platanes, vélos
  t.flat([[-99, 119], [-112, 123.5], [-170, 121], [-176, 140], [-100, 146], [-92, 128]], 0.06, 0x8f8579, m, 'chevron');
  for (const x of [-108, -124, -140, -156]) t.flat([[x, 123], [x - 2, 123], [x - 3, 142], [x - 1, 142]], 0.08, 0xb9b2a4, m, 'none');
  for (const [x, z] of [[-120, 133], [-152, 132]] as const) kiosk(t, x, z);
  // deux bosquets de platanes serrés aux deux bouts, une rangée plus basse au sud, la terrasse au milieu
  const groves = [[-167, 125], [-161, 123.5], [-154.5, 125], [-148.5, 125.5], [-166, 132], [-159.5, 129.5], [-146.5, 132], [-161, 137.5], [-122.5, 125], [-116, 123], [-109, 124], [-103.5, 128.5], [-112.5, 129.5], [-126, 131], [-107.5, 135], [-114, 136.5]] as const;
  groves.forEach(([x, z], i) => tree(t, [x, z], 1.02 + (i % 3) * 0.1, i < 8 ? t.pick(LINDEN) : LINDEN[i % 2])); // huit tirages, pas un de plus : la suite des rues ne bouge pas
  for (const x of [-152, -145, -138, -131, -124]) tree(t, [x, 140.5], 0.66, LINDEN[Math.abs(x) % 2]);
  for (const [x, z] of [[-114, 126], [-134, 131], [-147, 139]] as const) for (let k = 0; k < 7; k++) bike(t, [x + k * 0.8, z], 0.25, [0xc93a34, 0x2f5f8c, 0x2a2d30, 0xe0b040, 0x5f9a6a][k % 5]);
  for (const [x, z] of [[-141, 129], [-137, 133], [-132, 128.5], [-141.5, 135.5], [-131, 134.5]] as const) {
    m.tube(V(x, 0, z), V(x, 2.5, z), 0.05, 0xd9d6cc, 5);
    m.add(new THREE.ConeGeometry(1.9, 0.7, 8), new THREE.Matrix4().setPosition(x, 2.7, z), 0xf0c438);
    t.disc(x, z, 0.6, 0.6, 0.8, 0xb79a6c, 'none', 8);
  }
  const edge = [t.sAt([-104, 113]), t.sAt([-166, 111])] as const;
  for (let s = edge[0]; s < edge[1]; s += 17) {
    const p = t.on(s, -10);
    if (t.free(p.x, p.z, 8.8)) lantern(m, p.x, p.z);
  }
  for (let s = edge[0]; s < edge[1]; s += 2.4) {
    const p = t.on(s, -8.6);
    m.tube(p, V(p.x, 0.95, p.z), 0.07, 0x3a3f42, 5);
  }
  for (const [x, z, a] of [[-131, 132, 0.4], [-132, 133.2, 3], [-146, 131, 1.6], [-157, 127, 5], [-110, 130, 2.4], [-126, 130, 0], [-117, 126, 3.4]] as const) t.person(x, z, a, 0.09);
}

/** Petit kiosque octogonal de brique, toit gris débordant. */
function kiosk(t: Site, x: number, z: number): void {
  const ring = (r: number): P2[] => Array.from({ length: 8 }, (_, i) => [x + r * Math.cos((i + 0.5) * (Math.PI / 4)), z + r * Math.sin((i + 0.5) * (Math.PI / 4))]);
  t.prism(ring(3.6), 0, 3, BRICK[1], 'brick');
  const r = ring(3.6);
  r.forEach((a, i) => {
    const b = r[(i + 1) % 8];
    const f = Face.on(t.mass, a, b, [2 * a[0] - x, 2 * a[1] - z]);
    f.rect(0.45, 2.3, 0.9, 2.5, 0.04, 0xe9e5da);
    f.rect(0.55, 2.2, 1, 2.4, 0.06, 0x7f909a);
  });
  t.mass.add(new THREE.CylinderGeometry(4.7, 4.9, 0.3, 8), new THREE.Matrix4().makeRotationY(Math.PI / 8).setPosition(x, 3.15, z), 0x5d6468);
  t.mass.add(new THREE.ConeGeometry(4.5, 1.5, 8), new THREE.Matrix4().makeRotationY(Math.PI / 8).setPosition(x, 4.05, z), 0x70787c);
}

// ------------------------------------------------------------------ Alsterdorfer Straße

function alster(t: Site): void {
  const m = t.mass;
  const a = t.sAt([-181, 86]);
  const cream = { h: 1.8, w: 1.5, step: 3.1, c: 2, r: 2, band: 0xf4f1e8 };
  // trottoir pavé au pied de la brique arrondie, côté place
  t.strip(a - 26, t.sAt(SURFACE_LIMITS.alster), -8, -11.9, 0.085, 0x9a948a, 'chevron', m, 4);
  t.flat([[-182, 142], [-171, 143], [-169, 132], [-170, 125], [-171, 117], [-175, 113.5], [-179, 116]], 0.012, 0x9a948a, m, 'chevron');
  // droite : longue rangée continue de cinq étages, gris clair puis blanc et crème, une travée de brique, terrasse blanche au bout
  const row = { w: 1.7, h: 1.6, step: 3, c: 2 };
  front(t, a - 13.6, a - 1.5, 1, { lv: 5, wall: 0xc6c5c0, win: row, roof: 'mansard', tiles: 0x565a60, plinth: 0x7d7b76 });
  front(t, a - 1.5, a + 13, 1, { lv: 5, wall: 0xcfcdc7, win: row, roof: 'mansard', tiles: 0x7c463d, plinth: 0x7d7b76 });
  front(t, a + 13, a + 29, 1, { lv: 5, wall: 0xe3dac4, win: row, roof: 'mansard', tiles: 0x4a4f57, plinth: 0x7d7b76, balc: { at: [1, 3], rail: 0x5b6066 } });
  front(t, a + 29, a + 53, 1, { lv: 5, wall: 0xc5cdd1, win: row, roof: 'mansard', tiles: 0x555b62, plinth: 0x7d7b76, balc: { at: [2, 5], rail: 0x5b6066 } });
  front(t, a + 53, a + 70, 1, { lv: 5, wall: 0x9a4a38, skin: 'brick', win: row, roof: 'mansard', tiles: 0x555b62, plinth: 0x6f6a63 });
  front(t, a + 70, a + 96, 1, { lv: 5, wall: 0xeceae4, win: row, roof: 'attic', tiles: 0xd9d7d0, plinth: 0x7d7b76 });
  // gauche : immeubles blancs et crème à balcons, combles sombres ou rouge foncé
  front(t, a - 13.5, a - 4, -1, { lv: 5, wall: 0xeae7de, win: cream, roof: 'mansard', tiles: 0x7a4038, plinth: 0x9a978e });
  front(t, a - 4, a + 8, -1, { lv: 5, wall: 0xf1eee6, win: cream, roof: 'mansard', tiles: 0x8a4f3a, balc: { at: [1, 2], rail: IRON }, shop: 0x3f5a50 });
  front(t, a + 8, a + 21, -1, { lv: 5, wall: 0xe6dcc3, win: cream, roof: 'mansard', tiles: 0x4a4f57, balc: { at: [0, 3], rail: WHITE, solid: true }, grooves: 0xcfc4aa });
  front(t, a + 21, a + 33, -1, { lv: 5, wall: 0xf0ede5, win: cream, roof: 'mansard', tiles: 0x8a4f3a, balc: { at: [2], rail: IRON }, plinth: 0x9a978e });
  front(t, a + 33, a + 51, -1, { lv: 5, wall: 0xe3dac6, win: cream, roof: 'mansard', tiles: 0x4a4f57, balc: { at: [1, 4], rail: IRON }, plinth: 0x9a978e });
  front(t, a + 57, a + 74, -1, { lv: 5, wall: 0xa65a45, skin: 'brick', win: { w: 1.6, h: 1.6, step: 3.1, c: 2 }, roof: 'flat', plinth: 0x6f6a63 });
  front(t, a + 75, a + 94, -1, { lv: 5, wall: 0xeceae4, win: { w: 1.8, h: 1.6, step: 3.4, c: 2 }, roof: 'flat', plinth: 0x8d8b85 });
  front(t, a + 95, a + 106, -1, { lv: 4, wall: 0xc9a27c, win: cream, roof: 'mansard', tiles: 0x8a4f3a });
  for (const e of [-1, 1]) {
    cars(t, a + 2, a + 92, e * 9.75, { step: 5.3, skip: (k) => k % 5 === 3 });
    avenue(t, a + 7, a + 92, e * 10.6, 17, 0.72, LINDEN);
    lampsAlong(t, a + 14, a + 92, e * 9.3, 38);
  }
}

// ------------------------------------------------------------------ Himmelstraße

function himmel(t: Site): void {
  const m = t.mass;
  const k = t.sAt([26, -52]); // carrefour
  const s0 = t.sAt([-216, -26]);
  // gros pavés bosselés de la chaussée : calque texturé, lisible à hauteur de kart
  t.strip(s0, k - 6, -5.95, 5.95, 0.018, 0x7f7972, 'rubble', t.paint, 6);
  for (const e of [-1, 1]) {
    t.strip(s0, k - 14, e * 7.8, e * 12.3, 0.06, 0x7d766d, 'brick', m, 8);
    t.strip(s0, k - 14, e * 12.3, e * SET, 0.12, 0x9a948a, 'chevron', m, 8);
  }
  const at = (a: number, b: number, lat: number): Face => facade(t, a, b, lat).f;
  const S = (a: number, b: number, back = 0): Face => at(a, b, SET + back);
  const N = (a: number, b: number, back = 0): Face => at(a, b, -SET - back);
  // --- premiers îlots, au-delà des façades relevées : rangées de cinq étages, brique au sud, enduits et brique au nord
  const old = { w: 1.4, h: 1.9, step: 3, c: 2, r: 2, band: 0xeae5d9 };
  const back = SET - F - 0.6;
  front(t, s0 + 14, s0 + 32, 1, { lv: 5, wall: 0xb4694f, skin: 'brick', back, win: old, roof: 'mansard', tiles: 0x565a60, balc: { at: [1, 4], rail: 0xe9dcc0, solid: true }, door: 0x3a4a3c });
  front(t, s0 + 32, s0 + 53, 1, { lv: 4, wall: 0xe3dac6, back, win: old, roof: 'mansard', tiles: 0x4a4f57, balc: { at: [2, 4], rail: IRON }, door: 0x5a3a2c });
  front(t, s0 + 53, s0 + 74, 1, { lv: 5, wall: 0xa2503c, skin: 'brick', back, win: old, roof: 'mansard', tiles: 0x555b62, balc: { at: [1, 5], rail: WHITE, solid: true }, door: 0x33403c });
  front(t, s0 + 74, k - 132, 1, { lv: 5, wall: 0xd9cdb6, back, win: old, roof: 'mansard', tiles: 0x5f6468, balc: { at: [0, 3, 6], rail: IRON }, door: 0x4d4037 });
  front(t, s0 + 10, s0 + 25, -1, { lv: 5, wall: 0xeceae4, back, win: old, roof: 'mansard', tiles: 0x4a4f57, balc: { at: [1, 3], rail: IRON }, door: 0x5a3a2c });
  front(t, s0 + 25, s0 + 44, -1, { lv: 5, wall: 0xc9a27c, back, win: old, roof: 'mansard', tiles: 0x565a60, balc: { at: [2, 3], rail: WHITE, solid: true }, door: 0x33403c });
  front(t, s0 + 58, s0 + 79, -1, { lv: 5, wall: 0xe6dcc3, back, win: old, roof: 'mansard', tiles: 0x4a4f57, balc: { at: [1, 5], rail: IRON }, grooves: 0xcfc4aa, door: 0x5a3a2c });
  front(t, s0 + 79, s0 + 101, -1, { lv: 5, wall: 0x9a4a38, skin: 'brick', back, win: old, roof: 'mansard', tiles: 0x86503f, balc: { at: [2, 4], rail: 0xe9dcc0, solid: true }, door: 0x33403c });
  front(t, s0 + 101, s0 + 126, -1, { lv: 5, wall: 0xe0dccf, back, win: old, roof: 'mansard', tiles: 0x4a4f57, balc: { at: [0, 3, 6], rail: IRON }, door: 0x4d4037 });
  front(t, k - 102, k - 89, -1, { lv: 5, wall: 0xd8c9a8, back, win: old, roof: 'mansard', tiles: 0xa0503c, balc: { at: [1, 3], rail: IRON }, door: 0x5a3a2c });
  // --- côté sud : brique orangée à balcons crème, brique et blanc à colonne vitrée, bureaux beiges à fenêtres en bandeau
  const o = S(k - 129, k - 111);
  shell(o, 18, 11, 0, 15.6, 0xb8633f, 'brick');
  for (let k = 0; k < 4; k++) {
    const y = 1.6 + k * 3.4;
    for (const u of [0.9, 7.8, 15.2]) pane(o, u, y, 1.9, 1.7, { c: 2, frame: WHITE });
    for (const u of [3.6, 10.6]) {
      pane(o, u + 0.4, y - 0.5, 2.6, 2.2, { c: 3, frame: WHITE, sill: null });
      if (k) balcony(o, u, u + 3.6, y - 0.6, 1.3, 0xe9dcc0, true, 0xe9dcc0);
    }
  }
  mansard(o, 18, 11, 15.6, 2.8, 0x7b5748, [3, 13.6], 0xb8633f);
  const p = S(k - 107, k - 88.5);
  shell(p, 18.5, 11, 0, 15.4, 0xa4503c, 'brick');
  p.rect(0, 18.5, 0, 3.2, 0.03, 0xeeebe3);
  p.block(7.6, 10.8, 0, 17.2, 0, 0.8, 0xeeebe3);
  for (let k = 0; k < 9; k++) p.rect(7.9, 10.5, 0.4 + k * 1.8, 2 + k * 1.8, 0.84, k % 2 ? 0x8fa3af : 0x748894);
  for (const u of [0.8, 4, 11.8, 15.2]) for (let k = 0; k < 4; k++) pane(p, u, 0.9 + k * 3.6, 2.2, 1.8, { c: 2, frame: FRAME, band: WHITE, sill: null });
  mansard(p, 18.5, 11, 15.4, 2.8, 0x5b4a44, [2.4, 14.2]);
  const q = S(k - 84, k - 63);
  shell(q, 21, 11, 0, 13.4, 0xcdbd9c, 'brick');
  for (let k = 0; k < 4; k++) {
    q.rect(0.5, 20.5, 1.2 + k * 3.1, 2.95 + k * 3.1, 0.03, 0x50575d);
    for (let u = 0.7; u < 20; u += 1.98) q.rect(u, u + 1.8, 1.32 + k * 3.1, 2.83 + k * 3.1, 0.05, k % 2 ? 0x7f929e : 0x6b7f8b);
    q.rect(0, 21, 3.3 + k * 3.1, 3.5 + k * 3.1, 0.04, 0xe9dfc8);
  }
  // attique en retrait, pignons percés
  shell(q.at(1.2, -1.6), 18.6, 8, 13.4, 16.2, 0xd9d3c4, 'none', 0x5c5f66);
  plainWall(q.at(1.2, -1.6), 18.6, 13.9, 16);
  plainWall(q.side(0, -1), 11, 1.4, 13.4);
  plainWall(q.side(21, 1), 11, 1.4, 13.4);
  // --- côté nord : bureaux crème sous un long toit vert-de-gris et portail de garage, façade 1900 gris mauve, deux immeubles blancs, angle crème, maison bleue
  const a = N(k - 88, k - 64);
  shell(a, 24, 11, 0, 17, 0xe0d6bf);
  for (let k = 0; k < 5; k++) for (let u = 1; u < 22.6; u += 3.1) {
    if (k === 0 && u > 14 && u < 20) continue;
    a.rect(u - 0.12, u + 1.92, 1.1 + k * 3.2, 3.14 + k * 3.2, 0.03, 0xf1ece0);
    a.rect(u, u + 1.8, 1.22 + k * 3.2, 3.02 + k * 3.2, 0.05, (k + Math.round(u)) % 3 ? 0x5f7079 : 0x7d8f99);
  }
  a.rect(13.6, 19.8, 0, 3.1, 0.06, 0x3f4a50);
  for (let u = 13.9; u < 19.6; u += 0.5) a.rect(u, u + 0.12, 0.1, 3, 0.08, 0x6f7c82);
  saddle(a, 24, 11, 17, 2.4, VERDIGRIS, 0xe0d6bf, 0.3);
  const g = N(k - 62.5, k - 47);
  const mauve = 0xa79ca6;
  shell(g, 15.6, 11, 0, 16.4, mauve);
  g.block(0, 15.6, 0, 1.2, 0, 0.14, 0x7f7880);
  for (const y of [4.4, 8, 11.6]) g.block(0, 15.6, y - 0.35, y - 0.1, 0, 0.2, 0xe6e0e2);
  for (const u of [0.9, 3.6, 10.6, 13.2]) for (let k = 0; k < 4; k++) pane(g, u, 1.5 + k * 3.6, 1.3, 2.1, { c: 2, r: 2, band: 0xe6e0e2 });
  for (let k = 1; k < 4; k++) {
    pane(g, 6.4, 1.3 + k * 3.6, 2.6, 2.3, { c: 3, r: 2, band: 0xe6e0e2 });
    balcony(g, 5.9, 9.5, 1.2 + k * 3.6, 1.1, IRON, false, 0xe6e0e2, 0.35);
  }
  door(g, 6.8, 1.8, 2.8, 0x5a3a2c, { leaves: 2, frame: 0xe6e0e2 });
  gable(g, 6.4, 11, 16.4, 3.2, 0x5b4f58, mauve, 'none', 0.2, 4.6);
  mansard(g, 15.6, 11, 16.4, 2.4, 0x5b4f58, []);
  for (const [u0, u1, h, c] of [[-46, -31, 16.8, 0xf0ede5], [-30.4, -20, 14.6, 0xe9e6dc]] as const) {
    const f = N(k + u0, k + u1);
    const w = u1 - u0;
    shell(f, w, 11, 0, h, c);
    f.rect(0, w, 0, 1, 0.03, 0x8b8a86);
    for (let k = 0; k * 3.1 + 3 < h; k++) for (let u = 1; u + 1.8 < w; u += 3.5) {
      pane(f, u, 1.3 + k * 3.1, 1.6, 1.8, { c: 2, frame: 0x5b6066 });
      if (k && Math.round(u) % 7 === 1) balcony(f, u - 0.5, u + 2.1, 1.2 + k * 3.1, 1, 0x4a5055, k % 2 === 0, WHITE, 0.4);
    }
    f.block(-0.1, w + 0.1, h - 0.2, h + 0.25, -0.2, 0.25, 0xd3cfc4);
    if (h > 16) saddle(f, w, 11, h + 0.25, 2.2, VERDIGRIS, c, 0.2);
  }
  // maisons basses, la bleu ciel en dernier avant le carrefour
  lowHouse(S(k - 61, k - 47, 0.4), 14, 0xefece4, 0x4a4f57);
  skyHouse(S(k - 45.6, k - 32.6, 0.4));
  // --- voitures en épi des deux côtés, grands arbres, réverbères
  for (const e of [-1, 1]) {
    cars(t, s0 + 10, k - 26, e * 10.7, { step: 3.4, tilt: 1.12, skip: (q) => q % 6 === 4, y: 0.07 });
    avenue(t, s0 + 20, k - 16, e * 12.7, 20.4, 0.88, LINDEN);
    for (let s = s0 + 12; s < k - 20; s += 41) {
      const p = t.on(s, e * 13);
      lantern(m, p.x, p.z);
    }
  }
  for (const [s, l, y] of [[k - 80, -13.4, 3], [k - 48, 13.4, 0.2], [k - 30, -13.2, 2.6], [k - 29, -13.7, 5.6]] as const) {
    const p = t.on(s, l);
    t.person(p.x, p.z, y, 0.12);
  }
}

/** Maison basse à comble et lucarnes. */
function lowHouse(f: Face, w: number, wall: number, tiles: number): void {
  shell(f, w, 8, 0, 6.6, wall);
  saddle(f, w, 8, 6.6, 3, tiles, wall);
  for (const y of [1.1, 4.2]) for (let u = 0.8; u + 1.3 < w; u += 2.6) if (y > 2 || Math.abs(u - 6) > 1.4) pane(f, u, y, 1.2, 1.7, { c: 2, r: 2, band: WHITE });
  door(f, 5.7, 1.3, 2.4, 0x3a4a3c, { frame: WHITE });
  plainWall(f.side(0, -1), 8, 1.2, 6.4);
  plainWall(f.side(w, 1), 8, 1.2, 6.4);
}

/** Maison bleu ciel à deux niveaux : comble sombre à lucarnes, petit porche blanc, haie. */
function skyHouse(b: Face): void {
  const blue = 0xa9d0e8;
  const w = 13;
  shell(b, w, 9, 0, 6.4, blue);
  b.rect(0, w, 0, 0.6, 0.03, 0x7a8288);
  b.block(-0.15, w + 0.15, 6.25, 6.5, 0, 0.35, WHITE);
  mansard(b, w, 9, 6.5, 2.8, 0x3a4048, [1.6, 5.6, 9.6], blue);
  for (const y of [1.1, 3.9]) for (const u of [0.9, 3.2, 8.4, 10.8]) pane(b, u, y, 1.3, 1.65, { c: 2, r: 2, band: WHITE });
  pane(b, 5.9, 3.9, 1.3, 1.65, { c: 2, r: 2, band: WHITE });
  door(b, 5.8, 1.4, 2.4, WHITE, { frame: WHITE, glass: 0x9aa9b0 });
  b.block(5.2, 7.8, 2.7, 2.95, 0, 1.3, WHITE);
  for (const u of [5.3, 7.55]) b.block(u, u + 0.16, 0, 2.7, 1.1, 1.26, WHITE, 'none', true);
  hedge(b, 0, 4.8, 1, 0.6, 1.4, 0x55713a);
  hedge(b, 8.2, 12.8, 1, 0.6, 1.4, 0x55713a);
  for (const e of [b.side(0, -1), b.side(w, 1)]) for (const y of [1.1, 3.9]) for (const u of [1.8, 5.4]) pane(e, u, y, 1.3, 1.65, { c: 2, r: 2, band: WHITE });
}
