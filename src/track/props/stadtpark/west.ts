/**
 * Stadtpark : boucle ouest, du bas de l'Ohlsdorfer Straße au carrefour de la Himmelstraße. Rues et place d'après relevé ;
 * allée, jardin sur dalle et passage couvert inventés. Ni enseigne, ni numéro, ni plaque.
 */
import * as THREE from 'three';
import { Face, UP, type Skin } from '../caventou/kit';
import { balcony, door, F, gable, hedge, IRON, lantern, mansard, pane, panes, saddle, shell, WHITE } from './kit';
import { COURT_STEPS, GARDEN_DROP, GARDEN_HALF, gardenPath, PODIUM, type P2 } from './layout';
import { ALLEY, Axis, COURT, HIMMEL, LANE, PASS, PLACE, SOUTH, V, type Site } from './site';

/** Himmelstraße dans le sens de la course (vers l'est) ; façades en retrait derrière les voitures en épi. */
const HIM = new Axis(HIMMEL.at(HIMMEL.len), HIMMEL.a);
const SET = 14.6;
const LINDEN = [0xb9a040, 0xa8963a, 0xc98a33, 0x8f9a45] as const;
const BRICK = [0x9a4a38, 0xa65a45, 0x8d4a3a] as const;
/** Résidence : enduit blanc, cadres anthracite, panneaux vert anis, verre dépoli, haies de charme rousses. */
const FRAME = 0x3d444b;
const LIME = 0x9cc03a;
const GLASS = 0xbcd6d2;
const BEECH = [0xa8683a, 0x96592f, 0xb57a40] as const;
const CONCRETE = 0xa9a9a4;

export function buildWest(t: Site): void {
  lowerStreet(t);
  marketplace(t);
  alley(t);
  court(t);
  passage(t);
  himmel(t);
}

// ------------------------------------------------------------------ outils

/** Vitrages bon marché des façades vues de loin ou de biais. */
function plain(f: Face, w: number, y0: number, y1: number, glass = 0x66747f, step = 3): void {
  for (let y = y0; y + 1.6 < y1; y += 3) for (let u = 1; u + 1.4 < w; u += step) {
    f.rect(u - 0.08, u + 1.48, y - 0.08, y + 1.68, 0.02, 0xe6e3da);
    f.rect(u, u + 1.4, y, y + 1.6, 0.035, glass);
  }
}

/** Arbre de rue, sans jamais empiéter sur la piste ni sur le raccourci. */
function tree(t: Site, [x, z]: P2, s: number, color: number, y = 0): void {
  if (t.free(x, z, 9.2, 5)) t.trees.push({ x, z, y, s, yaw: x + z, color });
}

/** Vélo adossé : deux roues, cadre, guidon. */
function bike(t: Site, [x, z]: P2, yaw: number, color: number, y = 0.09): void {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const q = (l: number, h: number): THREE.Vector3 => V(x + s * l, y + h, z + c * l);
  for (const l of [-0.52, 0.52]) {
    const m = new THREE.Matrix4().makeRotationY(yaw + Math.PI / 2).setPosition(x + s * l, y + 0.33, z + c * l);
    t.mass.add(new THREE.TorusGeometry(0.31, 0.03, 3, 8), m, 0x1f2224);
  }
  for (const [a, b] of [[q(-0.52, 0.33), q(-0.12, 0.8)], [q(-0.12, 0.8), q(0.38, 0.78)], [q(-0.05, 0.36), q(0.38, 0.78)], [q(0.52, 0.33), q(0.36, 0.98)]] as const) t.mass.tube(a, b, 0.025, color, 3);
}

/** Rangée de bacs : trois couvercles de couleur. */
function bins(f: Face, u: number, w: number, lid: number, n = 3): void {
  for (let k = 0; k < n; k++) {
    f.block(u + k * 0.75, u + k * 0.75 + 0.62, 0, 1, w, w + 0.62, 0x2a2d30, 'none', true);
    f.block(u + k * 0.75 - 0.03, u + k * 0.75 + 0.65, 1, 1.12, w - 0.04, w + 0.68, lid, 'none', true);
  }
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
  plain(b.side(w, 1), 12, 1.6, 20);
  plain(b.side(0, -1), 12, 1.6, 20);
  hedge(b, 15, 26, 1.1, 0.3, 1.1, 0x4f6b33);
  // immeuble clair de l'angle, stores jaunes
  const c = SOUTH.face(m, 110, 132, -F - 0.6);
  shell(c, 22, 12, 0, 17, 0xd9d2c4);
  for (const u of [1, 5, 9, 13, 17]) for (let k = 0; k < 4; k++) pane(c, u, 4.4 + k * 3.1, 2.4, 1.7, { c: 3, frame: 0x4a5560, sill: null });
  shopfront(c, 0, 22, 0xe2b23a);
  plain(c.side(22, 1), 12, 4.4, 16);
  plain(c.side(0, -1), 12, 4.4, 16);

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
  plain(l.side(L, 1), 12, 3.4, 18);
  for (const u of [86, 95, 104]) tree(t, SOUTH.at(u, 10.2), 0.72, t.pick(LINDEN));
  for (let k = 0; k < 6; k++) bike(t, SOUTH.at(90 + k * 0.75, 10.8), SOUTH.yaw + 1.3, [0xc93a34, 0x2f5f8c, 0x2a2d30, 0x5f9a6a][k % 4]);
  // voitures le long des deux trottoirs, réverbères, garde-corps bas
  const cars = [[78, -9.9], [84, -9.9], [90, -9.9], [118, -9.9], [124, -9.9], [30, -9.9], [58, 9.9], [64, 9.9], [70, 9.9]] as const;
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

/** Rez-de-chaussée vitré gris, bandeau de couleur et stores, sans aucune inscription. */
function shopfront(f: Face, u0: number, u1: number, awning: number): void {
  f.rect(u0, u1, 0, 3.5, 0.03, 0x4b5258);
  const n = Math.max(1, Math.round((u1 - u0) / 3.6));
  const w = (u1 - u0) / n;
  for (let k = 0; k < n; k++) {
    f.rect(u0 + k * w + 0.2, u0 + (k + 1) * w - 0.2, 0.35, 2.75, 0.05, 0x8fa0aa);
    f.rect(u0 + k * w + 0.2, u0 + (k + 1) * w - 0.2, 0.35, 1.3, 0.06, 0x64737d);
    if (k % 3 !== 2) f.mass.poly([f.p(u0 + k * w + 0.1, 3.1, 0.05), f.p(u0 + (k + 1) * w - 0.1, 3.1, 0.05), f.p(u0 + (k + 1) * w - 0.1, 2.5, 1.5), f.p(u0 + k * w + 0.1, 2.5, 1.5)], awning, f.n.clone().add(UP));
  }
}

// ------------------------------------------------------------------ la place

function marketplace(t: Site): void {
  const m = t.mass;
  // grand immeuble de brique qui suit la courbe : la façade reste parallèle à la piste jusqu'à l'allée
  const [s0, s1] = [t.sAt(SOUTH.at(115)), t.sAt(PLACE.at(58))];
  const n = Math.round((s1 - s0) / 7.4);
  const H = 17.4;
  for (let k = 0; k < n; k++) {
    const [a, b, i] = [t.on(s0 + ((s1 - s0) * (k + 1)) / n, F + 0.8), t.on(s0 + ((s1 - s0) * k) / n, F + 0.8), t.on(s0 + ((s1 - s0) * (k + 0.5)) / n, 0)];
    const w = Math.hypot(b.x - a.x, b.z - a.z);
    const f = Face.on(m, [a.x, a.z], [b.x, b.z], [i.x, i.z]);
    shell(f, w, 11, 0, H, BRICK[0], 'brick', 0x6f6a63);
    // bandeaux de fenêtres et allèges claires
    for (let j = 0; j < 4; j++) {
      const y = 4.6 + j * 3.15;
      f.rect(0, w, y - 0.16, y, 0.05, 0xd8cdb9);
      f.rect(0.35, w - 0.35, y, y + 1.75, 0.03, 0xefece4);
      for (let q = 0; q < 3; q++) f.rect(0.5 + (q * (w - 0.8)) / 3, 0.3 + ((q + 1) * (w - 0.8)) / 3, y + 0.1, y + 1.62, 0.05, q % 2 ? 0x6f818d : 0x586974);
    }
    f.block(-0.1, w + 0.1, H - 0.3, H + 0.2, -0.2, 0.3, 0xd8cdb9);
    shopfront(f, 0, w, k < 4 ? 0x7c2434 : 0x3f5a50);
  }
  // terrasse de café sous les stores bordeaux
  for (let k = 0; k < 6; k++) {
    const c = t.on(s0 + 5 + k * 4.4, 10.2);
    t.disc(c.x, c.z, 0.42, 0.42, 0.85, 0xd9c9a4, 'none', 7);
    m.tube(V(c.x, 0.09, c.z), V(c.x, 0.85, c.z), 0.04, IRON, 4);
    for (const a of [0.6, 3.6]) t.box(c.x + Math.cos(a + k) * 0.8, 0.55, c.z + Math.sin(a + k) * 0.8, 0.42, 0.08, 0.42, k, 0x8a5a38), t.box(c.x + Math.cos(a + k) * 1.0, 0.8, c.z + Math.sin(a + k) * 1.0, 0.4, 0.5, 0.06, -a - k + Math.PI / 2, 0x8a5a38);
  }
  // angle de l'Alsterdorfer Straße : immeuble clair à fines nervures, balcons d'angle, façade en arrondi
  const [r0, r1] = [t.sAt(PLACE.at(61)), t.sAt(ALLEY.at(43))];
  const q = Math.round((r1 - r0) / 6);
  const inner: P2[] = [];
  for (let k = 0; k <= q; k++) {
    const p = t.on(r0 + ((r1 - r0) * k) / q, F + 0.6);
    inner.push([p.x, p.z]);
  }
  const [cx, cz] = PLACE.at(72, 28);
  for (let k = 0; k < q; k++) {
    const [a, b] = [inner[k + 1], inner[k]];
    const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (w < 0.6) continue;
    const f = Face.on(m, a, b, [2 * a[0] - cx, 2 * a[1] - cz]);
    f.rect(0, w, 0, 20.5, 0, 0xe6e2d8);
    for (let j = 0; j < 5; j++) {
      const y = 4.5 + j * 3.1;
      f.rect(0.1, w - 0.1, y, y + 2, 0.03, 0x5f7280);
      if (k % 3 === 1) f.block(0, w, y - 0.2, y + 0.75, 0, 0.9, 0xf4f2ec);
    }
    for (let u = 0.1; u < w; u += 1.05) f.rect(u, u + 0.2, 3.6, 20.4, 0.16, 0xf4f2ec);
    f.rect(0, w, 3, 3.6, 0.12, k % 2 ? 0xe8bf3a : 0x2f6fa8);
    f.rect(0, w, 0, 3, 0.02, 0x6f8089);
  }
  m.poly([...inner.map(([x, z]) => V(x, 20.5, z)), V(PLACE.at(61, 26)[0], 20.5, PLACE.at(61, 26)[1])], 0x8a867e, UP);

  // la place : pavés en éventail, bandes de dalles, kiosques octogonaux, platanes, vélos
  const g = (x: number, z: number): P2 => [x, z];
  t.flat([g(-104, 140), g(-130, 152), g(-214, 160), g(-232, 204), g(-96, 204)], 0.06, 0x8f8579, m, 'chevron');
  for (const e of [0, 1, 2, 3]) t.flat([g(-124 - e * 26, 152 + e * 2.4), g(-126.4 - e * 26, 152.2 + e * 2.4), g(-128.4 - e * 25, 203), g(-126 - e * 25, 203)], 0.08, 0xb9b2a4, m, 'none');
  for (const [x, z] of [[-150, 166], [-194, 171]] as const) kiosk(t, x, z);
  for (const [x, z, s] of [[-128, 161, 0.95], [-139, 178, 1.05], [-164, 160, 0.9], [-172, 180, 1.1], [-182, 162, 0.95], [-208, 172, 1], [-118, 180, 1], [-206, 190, 1.05]] as const) tree(t, [x, z], s, t.pick(LINDEN));
  for (const [x, z] of [[-134, 158], [-158, 176], [-186, 166]] as const) for (let k = 0; k < 7; k++) bike(t, [x + k * 0.8, z], 0.25, [0xc93a34, 0x2f5f8c, 0x2a2d30, 0xe0b040, 0x5f9a6a][k % 5]);
  for (const [x, z] of [[-140, 170], [-144.4, 173], [-160, 168.4], [-201, 178]] as const) {
    m.tube(V(x, 0, z), V(x, 2.5, z), 0.05, 0xd9d6cc, 5);
    m.add(new THREE.ConeGeometry(1.9, 0.7, 8), new THREE.Matrix4().setPosition(x, 2.7, z), 0xf0c438);
    t.disc(x, z, 0.6, 0.6, 0.8, 0xb79a6c, 'none', 8);
  }
  for (const u of [14, 34, 54, 74]) lantern(m, ...PLACE.at(u, -10));
  // potelets et chaîne au bord de la place
  for (let s = t.sAt(PLACE.at(12)); s < t.sAt(PLACE.at(80)); s += 2.4) {
    const p = t.on(s, -8.6);
    m.tube(p, V(p.x, 0.95, p.z), 0.07, 0x3a3f42, 5);
  }
  for (const [x, z, a] of [[-146, 160.5, 0.4], [-147, 161.6, 3], [-176, 170, 1.6], [-190, 163, 5], [-131, 165, 2.4], [-168, 172, 0], [-156, 163, 3.4]] as const) t.person(x, z, a, 0.09);
  // façades au fond de la place et au bout de la rue
  const back = (x: number, z: number, w: number, yaw: number, h: number, c: number, roof: number, skin: Skin = 'none'): void => {
    const f = new Face(m, V(x, 0, z), V(Math.cos(yaw), 0, -Math.sin(yaw)), V(Math.sin(yaw), 0, Math.cos(yaw)));
    shell(f, w, 11, 0, h, c, skin);
    if (roof) saddle(f, w, 11, h, 3.6, roof, c);
    for (let y = 4.4; y + 1.7 < h; y += 3.1) for (let u = 1.1; u + 1.5 < w; u += 2.9) {
      f.rect(u - 0.1, u + 1.6, y - 0.1, y + 1.8, 0.02, 0xefece4);
      f.rect(u, u + 1.5, y, y + 1.7, 0.04, 0x64727d);
    }
    f.rect(0, w, 0, 3.4, 0.03, 0x4b5258);
    for (let u = 0.5; u + 3 < w; u += 3.6) f.rect(u, u + 3, 0.4, 2.8, 0.05, 0x9aa9b0);
  };
  back(-92, 206, 30, Math.PI, 15, 0xe3dac6, 0x8a4f3a);
  back(-124, 208, 28, Math.PI, 17, 0xa2503c, 0x6f4436, 'brick');
  back(-154, 208, 26, Math.PI, 14, 0xeceae4, 0x3e444b);
  back(-182, 208, 32, Math.PI, 16, 0xc9a27c, 0x8a4f3a);
  back(-216, 206, 20, Math.PI, 15, 0x8d4a3a, 0x6f4436, 'brick');
  back(-88, 142, 40, -Math.PI / 2 - 0.12, 19, 0xb06a50, 0, 'brick');
  back(-250, 212, 42, Math.PI / 2 + 0.12, 18, 0xe6e2d8, 0);
  back(-246, 166, 40, Math.PI / 2 - 0.1, 17, 0xb46a50, 0x7d4a38, 'brick');
  const [bx, bz] = PLACE.at(98, 0);
  const west = new Axis([bx, bz], PLACE.at(140, 0));
  t.flat([west.at(6, -6), west.at(44, -6), west.at(44, 6), west.at(6, 6)], 0.02, 0x676a6e);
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

// ------------------------------------------------------------------ résidence

interface Flats {
  wall: number;
  trim: number;
  /** Retrait de l'attique (m), 0 : aucun. */
  attic?: number;
  skin?: Skin;
  /** Longs balcons sur toute la façade. */
  long?: boolean;
  /** Abscisse de l'entrée encadrée de vert anis. */
  entry?: number;
}
/** Immeuble blanc à toit plat : balcons filants ou grandes fenêtres à volets, attique en retrait. */
function flats(f: Face, w: number, d: number, floors: number, o: Flats): void {
  const H = 0.5 + floors * 3;
  shell(f, w, d, -PODIUM, H, o.wall, o.skin, 0x8d8981); // les murs descendent sous la dalle
  f.block(-0.1, w + 0.1, H - 0.25, H + 0.15, -0.2, 0.15, o.trim);
  const n = Math.max(1, Math.round(w / 4.6));
  const step = w / n;
  for (let k = 0; k < floors; k++) {
    const y = 0.6 + k * 3;
    // longs balcons filants : fond vert anis, garde-corps en verre dépoli, cloisons blanches entre voisins
    const long = o.long && k > 0;
    if (long) {
      f.rect(0.5, w - 0.5, y - 0.1, y + 2.55, 0.015, k % 2 ? LIME : 0x8fb233);
      f.block(0.3, w - 0.3, y - 0.24, y, 0, 1.6, o.trim);
      f.block(0.3, w - 0.3, y + 0.08, y + 1.05, 1.5, 1.58, k % 2 ? GLASS : 0xaecbc8);
    }
    for (let i = 0; i < n; i++) {
      const u = i * step + step / 2;
      if (long) {
        pane(f, u - 1.3, y, 2.6, 2.2, { c: 2, frame: FRAME, sill: null });
        if (i % 2) f.block(u - step / 2 - 0.04, u - step / 2 + 0.04, y, y + 2.3, 0, 1.5, 0xf6f5f1);
        continue;
      }
      // grande fenêtre à cadre anthracite et volet à lames
      pane(f, u - 1.3, y + 0.35, 2, 1.85, { c: 2, frame: FRAME, sill: null });
      f.rect(u + 0.72, u + 1.32, y + 0.35, y + 2.2, 0.05, FRAME);
      for (const h of [0.75, 1.2, 1.65]) f.rect(u + 0.78, u + 1.26, y + h, y + h + 0.13, 0.07, 0x858c92);
    }
  }
  // entrée encadrée de panneaux vert anis
  if (o.entry !== undefined) {
    const u = o.entry;
    f.rect(u, u + 2.6, 0.02, 2.6, 0.08, 0x2b3035);
    for (const [a, b] of [[u - 0.7, u], [u + 2.6, u + 3.1]] as const) f.block(a, b, 0, 3.2, 0, 0.7, LIME);
    f.block(u - 0.7, u + 3.1, 2.6, 3.2, 0, 1.1, 0x8fb233);
  }
  if (o.attic) {
    const a = f.at(1.6, -o.attic, H);
    shell(a, w - 3.2, d - o.attic - 1.4, 0, 2.7, 0xf0eee8, 'none', 0x9a958c);
    for (let u = 0.8; u + 2.4 < w - 3.2; u += 3.6) pane(a, u, 0.3, 2.3, 2, { c: 2, frame: FRAME, sill: null });
  }
  for (const s of [f.side(0, -1), f.side(w, 1)]) plain(s, d, 1.2, H, 0x66747f, 3.4);
}

/** Portes de garage et local à vélos au pied de l'allée. */
function garages(f: Face, u0: number, n: number): void {
  for (let k = 0; k < n; k++) {
    const u = u0 + k * 3.2;
    f.rect(u, u + 2.7, 0, 2.3, 0.05, k % 3 === 1 ? 0x7f8b90 : 0x5f6a70);
    for (let j = 1; j < 4; j++) f.rect(u, u + 2.7, j * 0.56, j * 0.56 + 0.05, 0.07, 0x4a5358);
  }
}

/** Sentier du jardin : partie droite. */
function gardenAxis(): Axis {
  const path = gardenPath();
  return new Axis(path[0], path[Math.floor(path.length / 4)]);
}

/** Sentier du jardin en hauteur : à plat sur la dalle, puis il rejoint la chaussée à son niveau, au milieu des marches. */
export function gardenLine(t: Site): THREE.Vector3[] {
  const path = gardenPath();
  const out: THREE.Vector3[] = [];
  path.slice(1).forEach((b, i) => {
    const a = path[i];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.5));
    for (let k = i ? 1 : 0; k <= n; k++) {
      const [x, z] = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
      const road = t.on(t.sAt([x, z]), 0).y;
      out.push(V(x, road + (PODIUM - road) * THREE.MathUtils.smoothstep(t.toTrack(x, z), 6.5, 13.5), z));
    }
  });
  return out;
}

function alley(t: Site): void {
  const m = t.mass;
  // dalle du jardin et ses abords, au niveau de la résidence
  const [r0, r1] = [t.sAt(LANE.at(0)) - 4, t.sAt(LANE.at(26))];
  for (const e of [-1, 1]) t.strip(r0, r1, e * 7.7, e * 12.8, 0.03, 0x9f998d, 'chevron', m);
  t.flat([LANE.at(26, -7.7), LANE.at(98, -7.7), LANE.at(98, -26), LANE.at(26, -26)], PODIUM - 0.02, 0x9f998d, m, 'chevron');
  const way = gardenAxis();
  const slab: P2[] = [LANE.at(26, 7.7), LANE.at(80, 7.7), COURT.at(27, 7.7), way.at(GARDEN_DROP, -5), way.at(GARDEN_DROP, 13), LANE.at(26, 30)];
  t.flat(slab, PODIUM - 0.02, 0x9f998d, m, 'chevron');
  // murs de soutènement de la dalle, vers la cour basse
  for (const [i, j] of [[2, 3], [3, 4]] as const) {
    const f = Face.on(m, slab[i], slab[j], [-130, 14]);
    const w = Math.hypot(slab[j][0] - slab[i][0], slab[j][1] - slab[i][1]);
    f.rect(0, w, 0, PODIUM - 0.02, 0, 0xb8b2a6, 'brick');
  }
  const west = (u0: number, u1: number, lat: number): Face => LANE.face(m, u0, u1, lat).at(0, 0, PODIUM);
  // à gauche en montant : arrière des immeubles de la rue, puis deux corps de la résidence
  const a = ALLEY.face(m, 10, 52, -F);
  shell(a, 42, 11, 0, 15.5, 0xd7cdb8);
  a.rect(0, 42, 0, 3.1, 0.02, 0x8b8a84);
  garages(a, 2, 5);
  garages(a, 24, 4);
  plain(a, 42, 4.2, 15.5);
  for (const u of [19, 38.4]) a.rect(u, u + 1.4, 0.1, 2.3, 0.05, 0x4c6a5a);
  bins(a, 20.6, 0.4, 0x3f6fb0, 4);
  const b = west(6, 34, -F - 1.4);
  flats(b, 28, 11, 4, { wall: 0xeeece6, trim: 0xf6f5f1, long: true, attic: 2 });
  const c = west(42, 70, -F - 3);
  flats(c, 28, 11, 4, { wall: 0xe4e2dc, trim: 0xf6f5f1, entry: 12, attic: 2.4 });
  hedge(b, 0.5, 27.5, 1.2, 1.7, 2.6, BEECH[0]);
  for (const [u0, u1] of [[0.5, 10.8], [15.6, 27.5]] as const) hedge(c, u0, u1, 1.2, 1.7, 2.6, BEECH[2]);
  bins(LANE.face(m, 35.5, 41, -F).at(0, 0, PODIUM), 0.6, 0, 0xd8b32f, 4);
  for (let k = 0; k < 5; k++) bike(t, LANE.at(38 + k * 0.8, -10.2), LANE.yaw + 1.2, [0x2f5f8c, 0xc93a34, 0x2a2d30][k % 3], PODIUM);
  // à droite : un corps, puis le jardin ouvert
  flats(west(2, 21, F + 1), 19, 11, 4, { wall: 0xe8e6e0, trim: 0xf6f5f1, attic: 2 });
  hedge(west(3, 20, F + 1), 0, 17, 1.1, 1.4, 2.2, BEECH[1]);
  for (const [u, lat] of [[0, -9.6], [39, -9.6], [76, -9.8], [24, 9.8]] as const) lamppost(t, ...LANE.at(u, lat), PODIUM);
  for (const [u, lat, s] of [[37, -14, 0.5], [77, -18, 0.6], [-6, 16, 0.5]] as const) tree(t, LANE.at(u, lat), s, t.pick(LINDEN), PODIUM - 0.1);
  t.person(...LANE.at(40, -11.6), 1.4, PODIUM);
  t.person(...LANE.at(22, 10), 4.4, PODIUM);
}

/** Potelet lumineux bas, à tête claire. */
function lamppost(t: Site, x: number, z: number, y: number): void {
  t.mass.tube(V(x, y, z), V(x, y + 3.4, z), 0.07, 0x5a6064, 5, 0.05);
  t.mass.add(new THREE.CylinderGeometry(0.34, 0.2, 0.36, 7), new THREE.Matrix4().setPosition(x, y + 3.55, z), 0xfff3d4);
}

function court(t: Site): void {
  const m = t.mass;
  const Y = PODIUM;
  const way = gardenAxis();
  // sol : dalle haute à l'ouest des marches, cour basse à l'est
  t.flat([COURT.at(-4, -7.7), COURT.at(27, -7.7), COURT.at(27, -14), COURT.at(-4, -14)], Y - 0.02, 0xa8a297, m, 'chevron');
  t.flat([COURT.at(29.5, -7.7), COURT.at(66, -7.7), COURT.at(66, -14), COURT.at(29.5, -14)], 0.05, 0xa8a297, m, 'chevron');
  for (const p of [
    [way.at(GARDEN_DROP, -5), way.at(GARDEN_DROP, 13), [-120, 34], [-120, 15.4], [-150, 17.6], COURT.at(27, 7.9)],
    [[-120, 15.4], [-120, 34], [-88, 32], [-88, 13]],
    [[-99.2, 13], [-88, 13], [-88, -21], [-99.2, -21]],
  ] as P2[][]) t.flat(p, 0.05, 0xa8a297, m, 'chevron');
  // marches de part et d'autre de la chaussée et au bord du jardin
  const steps = (a: P2, b: P2, dir: P2, n = 6): void => {
    for (let k = 0; k < n; k++) {
      const [o0, o1] = [k * 0.42, (k + 1) * 0.42];
      const h = Y * (1 - (k + 0.5) / n);
      t.prism([[a[0] + dir[0] * o0, a[1] + dir[1] * o0], [b[0] + dir[0] * o0, b[1] + dir[1] * o0], [b[0] + dir[0] * o1, b[1] + dir[1] * o1], [a[0] + dir[0] * o1, a[1] + dir[1] * o1]], 0, h, k % 2 ? 0xc4beb2 : 0xb2aca0);
    }
  };
  const from = COURT_STEPS.from;
  steps([from[0], from[1] - 7.8], [from[0], from[1] - 14], [1, 0]);
  steps([from[0], from[1] + 7.8], way.at(GARDEN_DROP, -6.4), [0.97, 0.25], 3);
  steps(way.at(GARDEN_DROP, 4.6), way.at(GARDEN_DROP, 9), way.d);
  // marches figurées sur la chaussée : bandes claires en travers, là où elle descend
  const down = t.sAt(COURT_STEPS.from) + 1;
  const run = t.sAt(COURT_STEPS.to) - 1 - down;
  for (let k = 0; k < 7; k++) t.strip(down + (k * run) / 7, down + ((k + 0.45) * run) / 7, -5.9, 5.9, 0.03, k % 2 ? 0xe2dccf : 0xd2cbbc, 'none', t.paint, 1);
  // talus maçonné sous le sentier qui descend
  const line = gardenLine(t);
  for (let i = 0; i + 1 < line.length; i++) {
    const [p, q] = [line[i], line[i + 1]];
    if (p.x < -168 || q.y < 0.05) continue;
    const n = V(-(q.z - p.z), 0, q.x - p.x).normalize();
    for (const e of [-1, 1]) {
      const [a, b] = [p.clone().addScaledVector(n, e * GARDEN_HALF), q.clone().addScaledVector(n, e * GARDEN_HALF)];
      if (t.toTrack(a.x, a.z) < 7.6) continue;
      m.poly([a.clone().setY(a.y - 0.02), b.clone().setY(b.y - 0.02), b.clone().setY(0), a.clone().setY(0)], 0xb8b2a6, n.clone().multiplyScalar(e), 'brick');
    }
  }
  // garde-corps de la dalle, au nord
  for (const y of [0.55, 1]) {
    const [p, q] = [COURT.at(26.6, -10.6), COURT.at(26.6, -14)];
    m.tube(V(p[0], Y + y, p[1]), V(q[0], Y + y, q[1]), 0.04, 0x8b9094, 4);
  }
  // corps nord de la cour, un haut et un bas
  flats(COURT.face(m, 26, -6, -14).at(0, 0, Y), 32, 10, 5, { wall: 0xe8e6e0, trim: 0xf6f5f1, entry: 20 });
  flats(COURT.face(m, 65, 30, -14), 35, 10, 5, { wall: 0xeeece6, trim: 0xf6f5f1, long: true });
  // corps sud, le long du sentier du jardin ; dernier corps à l'est, face au virage
  const g = Face.on(m, way.at(60, 13), way.at(16, 13), way.at(30, 0), Y);
  flats(g, 44, 11, 5, { wall: 0xeeece6, trim: 0xf6f5f1, long: true });
  hedge(g, 1, 43, 1.3, 1.7, 2.5, BEECH[0]);
  // muret blanc à couvertine sombre et ses appliques, puis une bande de pelouse jusqu'au sentier
  g.block(1, 43, 0, 0.6, 2.7, 2.95, 0xeceae4);
  g.block(0.9, 43.1, 0.6, 0.68, 2.62, 3.03, 0x4a4f54);
  for (let u = 4; u < 43; u += 6.5) g.block(u, u + 0.2, 0.22, 0.46, 2.95, 3.08, 0x2f3438);
  for (let u = 13; u < 40; u += 4.5) {
    const q: P2[] = [way.at(u, 5), way.at(u + 4.5, 5), way.at(u + 4.5, 7.6), way.at(u, 7.6)];
    if (q.every(([x, z]) => t.toTrack(x, z) > 8.6)) t.flat(q, Y + 0.02, 0x86a04c);
  }
  flats(COURT.face(m, 86, 58, 20.5), 28, 10, 4, { wall: 0xeeece6, trim: 0xf6f5f1, long: true, attic: 2 });
  flats(PASS.face(m, 22, -10, F + 2), 32, 10, 4, { wall: 0xe4e2dc, trim: 0xf6f5f1, attic: 2 });
  // jardin du triangle : pelouse, bac à sable, linge, bancs, bacs fleuris
  t.flat([LANE.at(58, 9), LANE.at(72, 9), COURT.at(14, 9), COURT.at(22, 9)], Y + 0.02, 0x86a04c);
  linen(t, LANE.at(65, 11.6), LANE.yaw + 0.3, Y);
  linen(t, COURT.at(13, 13), LANE.yaw - 0.9, Y);
  for (const [u, l] of [[20, 9.6], [28, 9.4]] as const) planter(t, ...way.at(u, l), way.yaw, Y);
  for (const [u, l] of [[12, 9.4], [40, 9.4], [52, 9.6]] as const) planter(t, ...way.at(u, l), way.yaw, Y);
  for (const [u, l, s] of [[24, 9.4, 0.42], [36, 9.8, 0.46]] as const) tree(t, way.at(u, l), s, t.pick(LINDEN), Y - 0.1);
  for (const [u, l] of [[33, 8.4], [46, 8.6]] as const) {
    const [x, z] = way.at(u, l);
    if (t.free(x, z, 9, 5)) t.benches.push({ x, z, y: Y, yaw: way.yaw - Math.PI / 2 });
  }
  // bordure de galets du sentier : on voit où il passe
  for (const e of [-1, 1]) for (let u = 13; u < 44; u += 1.9) {
    const [x, z] = way.at(u, e * (GARDEN_HALF + 1.4));
    if (t.toTrack(x, z) > 8.8) t.bush(x, Y + 0.1, z, 0.34, 0.26, 0.4, e > 0 ? 0xcfc9bc : 0xb9b3a6, 0);
  }
  // allée est, avant le porche : mur de soutènement en béton brut coiffé d'une haie, pelouse, jeunes arbres
  const v = PASS.face(m, 10.5, 27, -13.6);
  v.block(0, 16.5, 0, 2.3, -0.4, 0, CONCRETE);
  for (let u = 3.1; u < 16; u += 3.1) v.rect(u, u + 0.05, 0, 2.3, 0.01, 0x8d8d88);
  for (const u of [0.8, 2.3, 3.9, 5.4, 7, 8.5, 10.1, 11.6, 13.2, 14.7]) for (const h of [0.6, 1.7]) v.rect(u, u + 0.08, h, h + 0.08, 0.01, 0x7f7f7a);
  for (let k = 0; k < 3; k++) hedge(v, k * 5.5, k * 5.5 + 5.5, 1.1 + (k % 2) * 0.15, -1.3, -0.1, BEECH[k % 3], 2.25);
  t.flat([PASS.at(10.5, -13.5), PASS.at(27, -13.5), PASS.at(27, -9.8), PASS.at(10.5, -9.8)], 0.07, 0x86a04c);
  for (const u of [11.5, 24]) tree(t, PASS.at(u, -11.8), 0.4, u > 10 ? 0xa8963a : 0x8f9a45, 0);
  // petites assises rondes bleues reliées par une chaîne
  const seats = [13.5, 17.5, 21.5].map((u) => PASS.at(u, -11 - (u % 2)));
  seats.forEach(([x, z], k) => {
    m.tube(V(x, 0, z), V(x, 0.5, z), 0.09, 0x6f757a, 5);
    m.tube(V(x, 0.5, z), V(x, 0.58, z), 0.36, 0x3f6fae, 9, 0.4);
    m.poly(Array.from({ length: 9 }, (_, i) => V(x + Math.cos((i / 9) * 6.283) * 0.38, 0.585, z + Math.sin((i / 9) * 6.283) * 0.38)), 0x5583bf, UP);
    const next = seats[k + 1];
    if (!next) return;
    const low = V((x + next[0]) / 2, 0.24, (z + next[1]) / 2);
    m.tube(V(x, 0.46, z), low, 0.025, 0xa9adb0, 3);
    m.tube(low, V(next[0], 0.46, next[1]), 0.025, 0xa9adb0, 3);
  });
  // cour basse : vélos, bacs, bancs, réverbères, jardinières
  for (let k = 0; k < 7; k++) bike(t, COURT.at(42 + k * 0.8, -11.6), COURT.yaw + 1.3, [0xc93a34, 0x2f5f8c, 0xe0b040, 0x2a2d30][k % 4], 0.05);
  bins(COURT.face(m, 60, 54, -12.6), 0.4, 0, 0x3f8a55, 5);
  for (const [u, l] of [[50, -11.4], [72, 14.4], [80, 15]] as const) planter(t, ...COURT.at(u, l), COURT.yaw, 0.05);
  for (const [u, l, y] of [[8, -10.6, Y], [48, -10.4, 0], [66, 11, 0]] as const) lamppost(t, ...COURT.at(u, l), y);
  for (const [u, l, a, y] of [[46, -11, 0.2, 0.05], [47.2, -11.6, 3.2, 0.05], [22, -11, 0.4, Y], [70, 12.4, 3, 0.05], [74, 12.8, 2.4, 0.05]] as const) t.person(...COURT.at(u, l), a, y);
  tree(t, COURT.at(90, 9), 0.6, 0xc98a33);
  tree(t, PASS.at(-6, 16), 0.5, 0xa8963a);
}

/** Bac à fleurs de bois, buis et vivaces. */
function planter(t: Site, x: number, z: number, yaw: number, y: number): void {
  if (!t.free(x, z, 8.8, 4.6)) return;
  t.box(x, y + 0.35, z, 0.9, 0.7, 2, yaw, 0x8a6a48);
  for (const d of [-0.55, 0.55]) t.bush(x + Math.sin(yaw) * d, y + 0.95, z + Math.cos(yaw) * d, 0.55, 0.5, 0.6, t.pick([0x5f7a3a, 0xc9558a, 0xd8a03a, 0x6f8238]), 0);
}

/** Étendoir : deux poteaux, deux fils, draps et maillots de couleur. */
function linen(t: Site, [x, z]: P2, yaw: number, y: number): void {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const at = (l: number, h: number, o = 0): THREE.Vector3 => V(x + s * l + c * o, y + h, z + c * l - s * o);
  for (const l of [-2.6, 2.6]) t.mass.tube(at(l, 0), at(l, 2.1), 0.05, 0x8b9094, 5);
  const n = V(c, 0, -s);
  for (const o of [-0.35, 0.35]) {
    t.mass.tube(at(-2.6, 2, o), at(2.6, 2, o), 0.012, 0xe8e6de, 3);
    [0xf4f2ec, 0xd8573f, 0x4f93b8, 0xf4f2ec, 0xe8c53a].forEach((k, i) => {
      const [a, w, h] = [-2.3 + i * 0.95, i % 3 ? 0.55 : 0.8, i % 3 ? 0.7 : 1.15];
      const pts = [at(a, 2, o), at(a + w, 2, o), at(a + w, 2 - h, o + 0.1), at(a, 2 - h, o + 0.06)];
      t.mass.poly(pts, k, n);
      t.mass.poly(pts, k, n.clone().negate());
    });
  }
}

// ------------------------------------------------------------------ passage couvert

/** Immeuble traversé : porche de 5,4 m de haut, large comme la chaussée et ses trottoirs. */
const HIGH = 5.4;
const SIDE = 8.7;
function passage(t: Site): void {
  const m = t.mass;
  const [u0, u1] = [28, 47]; // le long du passage, vers le nord
  const d = u1 - u0;
  const wall = 0xeeece6;
  const H = 18.4;
  // le bloc entier, du pignon ouest au pignon est, vu des deux côtés
  const w = 58;
  const south = PASS.at(u0);
  const s = Face.on(m, [south[0] - 41, south[1]], [south[0] + 17, south[1]], [south[0], south[1] + 20]);
  const n = Face.on(m, [south[0] + 17, south[1] - d], [south[0] - 41, south[1] - d], [south[0], south[1] - d - 20]);
  const cut: Record<'s' | 'n', number> = { s: 41, n: 17 };
  for (const [f, c] of [[s, cut.s], [n, cut.n]] as const) {
    f.rect(0, c - SIDE, 0, H, 0, wall);
    f.rect(c + SIDE, w, 0, H, 0, wall);
    f.rect(c - SIDE, c + SIDE, HIGH, H, 0, wall);
    // cadre du porche en panneaux vert anis, joints verticaux
    f.block(c - SIDE - 1.1, c - SIDE, 0, HIGH + 1.3, 0, 0.45, LIME);
    f.block(c + SIDE, c + SIDE + 1.1, 0, HIGH + 1.3, 0, 0.45, LIME);
    f.block(c - SIDE, c + SIDE, HIGH, HIGH + 1.3, 0, 0.45, LIME);
    for (let u = c - SIDE - 0.7; u < c + SIDE + 1; u += 0.8) f.rect(u, u + 0.05, u > c - SIDE && u < c + SIDE ? HIGH : 0, HIGH + 1.3, 0.47, 0x7f9f2c);
    f.block(-0.1, w + 0.1, H - 0.3, H + 0.2, -0.2, 0.3, 0xe9e4d8);
    for (let u = 1.2; u + 2 < w; u += 3.9) for (let k = 0; k < 5; k++) {
      const y = 1.4 + k * 3.4;
      if (y < HIGH + 1.4 && u + 2.2 > c - SIDE - 1 && u < c + SIDE + 1) continue;
      pane(f, u, y, 1.9, 1.8, { c: 2, frame: FRAME });
      f.rect(u + 1.96, u + 2.5, y, y + 1.8, 0.05, FRAME);
      for (const h of [0.35, 0.8, 1.25]) f.rect(u + 2.02, u + 2.44, y + h, y + h + 0.13, 0.07, 0x858c92);
    }
    // haies rousses de part et d'autre
    for (const [p, q] of [[1, c - SIDE - 1.6], [c + SIDE + 1.6, w - 1]] as const) if (q - p > 3) hedge(f, p, q, 1.5, 0.6, 1.7, BEECH[p > 1 ? 0 : 2]);
  }
  for (const f of [s.side(0, -1), s.side(w, 1)]) {
    f.rect(0, d, 0, H, 0, wall);
    plain(f, d, 1.4, H - 1);
  }
  m.poly([s.p(0, H, 0), s.p(w, H, 0), n.p(0, H, 0), n.p(w, H, 0)], 0x8d8981, UP);
  // intérieur : murs blancs, soubassement gris, vélos rangés contre les murs, plafond clair et rampes lumineuses
  for (const e of [-1, 1]) {
    const f = PASS.face(m, u0, u1, e * SIDE);
    f.rect(0, d, 0, HIGH, 0, 0xf1f0eb);
    f.rect(0, d, 0, 0.3, 0.02, 0x8b8f92);
    for (let u = 3; u < d; u += 4.6) f.block(u, u + 0.22, 3, 3.35, 0, 0.12, 0x2f3438);
    for (let k = 0; k < 4; k++) bike(t, PASS.at(u0 + 2.6 + k * (e > 0 ? 4.2 : 2.3), e * (SIDE - 0.32)), PASS.yaw, [0x2a2d30, 0x2f5f8c, 0xc93a34, 0x6f7a80][(k + e + 1) % 4], 0.07);
  }
  const q = (u: number, l: number, y: number): THREE.Vector3 => V(PASS.at(u, l)[0], y, PASS.at(u, l)[1]);
  const down = V(0, -1, 0);
  m.poly([q(u0, -SIDE, HIGH), q(u1, -SIDE, HIGH), q(u1, SIDE, HIGH), q(u0, SIDE, HIGH)], 0xd9d2c0, down);
  for (let u = u0 + 1.6; u < u1; u += 3.8) {
    m.poly([q(u, -SIDE, HIGH - 0.02), q(u + 0.5, -SIDE, HIGH - 0.02), q(u + 0.5, SIDE, HIGH - 0.02), q(u, SIDE, HIGH - 0.02)], 0xb3a98f, down);
    for (const l of [-5.5, 0, 5.5]) m.poly([q(u + 1.4, l - 1, HIGH - 0.04), q(u + 2.4, l - 1, HIGH - 0.04), q(u + 2.4, l + 1, HIGH - 0.04), q(u + 1.4, l + 1, HIGH - 0.04)], 0xfff7de, down);
  }
  for (const e of [-1, 1]) t.flat([PASS.at(14, e * 7.8), PASS.at(u1 + 2, e * 7.8), PASS.at(u1 + 2, e * SIDE), PASS.at(14, e * SIDE)], 0.06, 0xa8a297, m, 'chevron');
}

// ------------------------------------------------------------------ Himmelstraße

function himmel(t: Site): void {
  const m = t.mass;
  const [s0, s1] = [t.sAt(HIM.at(14)), t.sAt(HIM.at(128))];
  for (const e of [-1, 1]) {
    t.strip(s0, s1, e * 7.8, e * 12.3, 0.06, 0x7d766d, 'brick', m, 8);
    t.strip(s0, s1, e * 12.3, e * SET, 0.12, 0x9a948a, 'chevron', m, 8);
  }
  // rive nord, contre le virage
  const outer = t.on(t.sAt(HIM.at(4)), -12);
  t.flat([[-122, -53], [-122, -76], [outer.x + 14, -76], [outer.x + 14, outer.z - 1], [outer.x - 6, outer.z + 2]], 0.05, 0x9a948a, m, 'chevron');
  // bout fermé de la rue, vers l'ouest
  const far = new Axis(HIM.at(-2), HIM.at(-90));
  t.flat([far.at(8, -6), far.at(88, -6), far.at(88, 6), far.at(8, 6)], 0.07, 0x7b736b, m, 'brick');
  const bar = Face.on(m, far.at(13, -6), far.at(13, 6), far.at(0, 0));
  for (const y of [0.42, 0.86]) for (let k = 0; k < 12; k++) bar.block(k, k + 1, y, y + 0.26, -0.05, 0.05, (k + (y > 0.5 ? 1 : 0)) % 2 ? WHITE : 0xc8352e, 'none', true);
  for (const k of [0.4, 6, 11.6]) bar.block(k - 0.06, k + 0.06, 0, 1.2, -0.05, 0.05, 0x8b9094, 'none', true);

  const S = (a: number, b: number, back = 0): Face => HIM.face(m, b, a, SET + back);
  const N = (a: number, b: number, back = 0): Face => HIM.face(m, a, b, -SET - back);
  // --- côté sud : brique orangée à balcons crème, brique et blanc à colonne vitrée, bureaux beiges à fenêtres en bandeau
  const o = S(27, 45);
  shell(o, 18, 11, 0, 15.6, 0xb8633f, 'brick');
  for (let k = 0; k < 4; k++) {
    const y = 1.6 + k * 3.4;
    for (const u of [0.9, 7.8, 15.2]) pane(o, u, y, 1.9, 1.7, { c: 2, frame: WHITE });
    for (const u of [3.6, 10.6]) {
      pane(o, u + 0.4, y - 0.5, 2.6, 2.2, { c: 3, frame: WHITE, sill: null });
      if (k) balcony(o, u, u + 3.6, y - 0.6, 1.3, 0xe9dcc0, true, 0xe9dcc0);
    }
  }
  const p = S(46.5, 65);
  shell(p, 18.5, 11, 0, 15.4, 0xa4503c, 'brick');
  p.rect(0, 18.5, 0, 3.2, 0.03, 0xeeebe3);
  p.block(7.6, 10.8, 0, 17.2, 0, 0.8, 0xeeebe3);
  for (let k = 0; k < 9; k++) p.rect(7.9, 10.5, 0.4 + k * 1.8, 2 + k * 1.8, 0.84, k % 2 ? 0x8fa3af : 0x748894);
  for (const u of [0.8, 4, 11.8, 15.2]) for (let k = 0; k < 4; k++) pane(p, u, 0.9 + k * 3.6, 2.2, 1.8, { c: 2, frame: FRAME, band: WHITE, sill: null });
  mansard(p, 18.5, 11, 15.4, 2.8, 0x5b4a44, [2.4, 14.2]);
  const q = S(66, 87);
  shell(q, 21, 11, 0, 13.4, 0xcdbd9c, 'brick');
  for (let k = 0; k < 4; k++) {
    q.rect(0.5, 20.5, 1.2 + k * 3.1, 2.95 + k * 3.1, 0.03, 0x50575d);
    for (let u = 0.7; u < 20; u += 1.98) q.rect(u, u + 1.8, 1.32 + k * 3.1, 2.83 + k * 3.1, 0.05, k % 2 ? 0x7f929e : 0x6b7f8b);
    q.rect(0, 21, 3.3 + k * 3.1, 3.5 + k * 3.1, 0.04, 0xe9dfc8);
  }
  // --- côté nord : bureaux crème et portail de garage, façade 1900 gris mauve, deux immeubles blancs, angle crème, maison bleue
  const a = N(10, 34);
  shell(a, 24, 11, 0, 17, 0xe0d6bf);
  for (let k = 0; k < 5; k++) for (let u = 1; u < 22.6; u += 3.1) {
    if (k === 0 && u > 14 && u < 20) continue;
    a.rect(u - 0.12, u + 1.92, 1.1 + k * 3.2, 3.14 + k * 3.2, 0.03, 0xf1ece0);
    a.rect(u, u + 1.8, 1.22 + k * 3.2, 3.02 + k * 3.2, 0.05, (k + Math.round(u)) % 3 ? 0x5f7079 : 0x7d8f99);
  }
  a.rect(13.6, 19.8, 0, 3.1, 0.06, 0x3f4a50);
  for (let u = 13.9; u < 19.6; u += 0.5) a.rect(u, u + 0.12, 0.1, 3, 0.08, 0x6f7c82);
  const g = N(35.4, 51);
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
  for (const [u0, u1, h, c] of [[53, 72, 14.6, 0xf0ede5], [73.4, 91, 16.8, 0xe9e6dc]] as const) {
    const f = N(u0, u1);
    const w = u1 - u0;
    shell(f, w, 11, 0, h, c);
    f.rect(0, w, 0, 1, 0.03, 0x8b8a86);
    for (let k = 0; k * 3.1 + 3 < h; k++) for (let u = 1; u + 1.8 < w; u += 3.5) {
      pane(f, u, 1.3 + k * 3.1, 1.6, 1.8, { c: 2, frame: 0x5b6066 });
      if (k && Math.round(u) % 7 === 1) balcony(f, u - 0.5, u + 2.1, 1.2 + k * 3.1, 1, 0x4a5055, k % 2 === 0, WHITE, 0.4);
    }
    f.block(-0.1, w + 0.1, h - 0.2, h + 0.25, -0.2, 0.25, 0xd3cfc4);
  }
  const b = N(99, 112, 1);
  shell(b, 13, 8, 0, 4, 0x93bfd6);
  saddle(b, 13, 8, 4, 3.6, 0x8a4a36, 0x93bfd6);
  panes(b, [0.9, 3.2, 8.4, 10.8], [1.1], 1.3, 1.7, { c: 2, r: 2, band: WHITE });
  door(b, 5.8, 1.4, 2.5, WHITE, { frame: WHITE, glass: 0x9aa9b0 });
  for (const u of [2, 8.4]) {
    b.block(u, u + 2.4, 4.4, 6.4, -2.6, -0.7, 0x93bfd6, 'none', true);
    pane(b, u + 0.55, 4.7, 1.3, 1.4, { c: 2, r: 2, w0: -0.7 });
    m.poly([b.p(u - 0.2, 6.4, -0.5), b.p(u + 2.6, 6.4, -0.5), b.p(u + 2.6, 6.9, -3), b.p(u - 0.2, 6.9, -3)], 0x8a4a36, UP);
  }
  hedge(b, 0, 12.8, 1, 0.6, 1.4, 0x55713a);
  // --- voitures en épi des deux côtés, grands arbres, réverbères
  const colors = [0x2f3a45, 0xb9bdc0, 0xb0302c, 0x7f858b, 0x23262b, 0xe5e6e2, 0x51303a, 0x3f5f86, 0x9aa0a5];
  let k = 0;
  for (const e of [-1, 1]) for (let u = e < 0 ? 17 : 29; u < 112; u += 3.5) {
    k++;
    if (k % 6 === 4) continue; // place vide, souvent un arbre
    const [x, z] = HIM.at(u, e * 10.7);
    if (t.toTrack(x, z) > 10.2) t.cars.push({ x, z, yaw: HIM.yaw - e * (Math.PI / 2 - 0.42) + (k % 3) * 0.03, color: colors[(k * 4) % 9], y: 0.07 });
  }
  for (const [u, l] of [[27.5, -12.6], [48.5, -12.6], [69.5, -12.6], [90.5, -12.6], [39.5, 12.6], [60.5, 12.6], [81.5, 12.6], [114, -12], [102, 12.8]] as const) tree(t, HIM.at(u, l), 0.86, t.pick(LINDEN));
  for (const [u, l] of [[38, -12.8], [76, -12.8], [52, 12.8], [93, 12.6]] as const) lantern(m, ...HIM.at(u, l));
  for (const [u, l, y] of [[44, -13.4, 3], [71, 13.4, 0.2], [96, -13.2, 2.6], [97, -13.7, 5.6]] as const) t.person(...HIM.at(u, l), y, 0.12);
  // immeubles du cœur d'îlot et du nord, aperçus par-dessus les toits
  for (const [x, z, w, d, h, c] of [[-74, 6, 14, 20, 17.5, 0xd9d2c4], [-72, 34, 14, 16, 18, 0xe6e2d8], [-46, 2, 12, 20, 17, 0xb98a6a], [-146, -96, 26, 12, 16, 0xa2503c], [-176, -88, 24, 12, 15, 0xe3dac6], [-190, -46, 34, 11, 14, 0xc9a27c], [-154, -44, 20, 10, 14, 0xd9d2c4], [-60, -104, 30, 12, 17, 0xb46a50], [-14, -108, 26, 12, 15, 0xe0dccf], [-118, 84, 16, 12, 15, 0xc9beae], [-148, 92, 18, 12, 14, 0xb4694f]] as const) {
    const f = new Face(m, V(x - w / 2, 0, z + d / 2), V(1, 0, 0), V(0, 0, 1));
    shell(f, w, d, 0, h, c, 'none', 0x8d8981);
    plain(f, w, 1.6, h);
    plain(f.side(w, 1), d, 1.6, h);
    plain(f.side(0, -1), d, 1.6, h);
  }
}
