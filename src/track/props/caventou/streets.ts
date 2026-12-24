/** Caventou : les quatre rues, leurs carrefours et leurs maisons-repères (docs/lieux-3.md §1.6 et §1.6 bis). */
import * as THREE from 'three';
import { Face, ivyAt, PAL, UP, windowAt } from './kit';
import { blueGreyEnd, climber, concreteFence, cornerGarages, evenSide, greyVan, oddSide } from './facades';
import { cornerOriel, creamBlock, garages, house, meuliere, type HouseSpec } from './houses';
import { church, farBuilding, fenceGap, modernBlock, wingWall, zincHouse } from './landmarks';
import { FACADE, LANE, WALL_HALF_WIDTH, type P2 } from './layout';
import { Axis, STREET, type Town } from './town';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

function cross(a: Axis, la: number, b: Axis, lb: number): P2 {
  const p = a.at(0, la);
  const q = b.at(0, lb);
  const k = ((q[0] - p[0]) * b.d[1] - (q[1] - p[1]) * b.d[0]) / (a.d[0] * b.d[1] - a.d[1] * b.d[0]);
  return [p[0] + a.d[0] * k, p[1] + a.d[1] * k];
}

/** Brique vernissée verte et blanche, tuiles orange (rue Abélard). */
const glazed = (i: number): Partial<HouseSpec> => ({
  brick: [0xb04a38, 0xa8402f, 0xb85540][i % 3],
  trim: i % 4 === 3 ? [PAL.white, PAL.cream] : [0x58a592, PAL.white],
  tiles: i % 3 === 2 ? PAL.tileBrown : 0xc65a30,
  roof: 'mansard',
  bands: true,
  rise: 0.24,
  ivy: i === 3,
});
/** Rue Berthelot : cintres clairs, damiers, porte à hublot ovale, jardinières. */
const chequered = (i: number): Partial<HouseSpec> => ({
  brick: [0x9e4336, 0xa84c3b, 0x93392f][i % 3],
  trim: [PAL.cream, PAL.cream],
  rise: 0.28,
  chequer: i % 2 === 0,
  oval: i % 3 === 0,
  door: i % 3 === 0 ? 0x8a5433 : 0x39424c,
  flowers: i % 3 === 0,
  roof: 'mansard',
});

/** Rangée rouge et blanche, au nord d'Abélard. */
const redWhite = (i: number): Partial<HouseSpec> => ({
  brick: i % 3 === 1 ? 0xe6e3dc : [0xa8483a, 0x9c5040][i % 2],
  skin: i % 3 === 1 ? 'none' : 'brick',
  trim: [PAL.white, PAL.white],
  plinth: 0xe9e6de,
  bands: true,
  roof: 'mansard',
  garage: false,
  ivy: false,
});

export function buildStreets(t: Town): void {
  caventou(t);
  abelard(t);
  michelAnge(t);
  berthelot(t);
  leFort(t);
  furniture(t);
}

function caventou(t: Town): void {
  const C = STREET.caventou;
  const A = STREET.abelard;
  const m = t.mass;
  const F = FACADE;

  // --- côté ouest (à droite) : maison récente, haie, garages, haut pignon
  {
    const poly: P2[] = [C.at(12, F + 0.6), C.at(24, F + 0.6), C.at(24, F + 12), C.at(12, F + 12)];
    const bk = 0x9d8064;
    t.prism(poly, 0, 6, bk, 'brick');
    const f = C.face(m, 12, 24, F + 0.6);
    f.block(3.4, 6.2, 0, 1.1, 0, 0.25, 0xd9cfb8);
    f.rect(3.4, 6.2, 1.1, 3, 0.06, 0xb9c6d0);
    f.rect(3.4, 6.2, 3, 4.1, 0.08, 0xddd5c2);
    f.rect(3.4, 6.2, 4.1, 5.9, 0.06, 0xe6e5df);
    windowAt(f, 8.4, 1.1, 1.6, 1.4, { shutter: 1, sill: 0xddd5c2 });
    const fa = Face.on(m, C.at(12, F + 0.6), C.at(12, F + 12), C.at(0, F));
    windowAt(fa, 2, 1.1, 2.2, 1.5, { shutter: 0.5, sill: 0xddd5c2 });
    windowAt(fa, 6.5, 1.1, 2.2, 1.5, { shutter: 1, sill: 0xddd5c2 });
    windowAt(fa, 4, 3.9, 2, 1.4, { sill: 0xddd5c2 });
    // croupe d'ardoise débordante
    const e = [C.at(11, F - 0.6), C.at(25, F - 0.6), C.at(25, F + 13), C.at(11, F + 13)].map(([x, z]) => V(x, 5.7, z));
    const r = [C.at(16, F + 6.3), C.at(20, F + 6.3)].map(([x, z]) => V(x, 10.6, z));
    m.poly([e[0], e[1], r[1], r[0]], 0x5f6066, f.n.clone().add(UP), 'tile');
    m.poly([e[1], e[2], r[1]], 0x54565c, V(C.d[0], 1, C.d[1]), 'tile');
    m.poly([e[2], e[3], r[0], r[1]], 0x5f6066, f.n.clone().negate().add(UP), 'tile');
    m.poly([e[3], e[0], r[0]], 0x66686e, V(-C.d[0], 1, -C.d[1]), 'tile');
    m.poly(e, 0x8d8a84, V(0, -1, 0));
    f.block(8.8, 10.3, 0, 12, -1.1, 0.5, 0x8a6a55, 'brick', true); // haute cheminée carrée
    t.signs.wall('caventou', f.p(11.2, 3, 0.06), f.n, 0.95, 0.48);
    for (const u of [10.4, 13]) t.bush(...at3(C.at(u, F - 1.2), 0.7), 1.3, 1, 0.8, 0x4f7a34);
    for (const u of [26, 27.7, 29.4, 31.1, 32.4]) t.bush(...at3(C.at(u, F + 0.9), 1.8), 1.35, 2.1, 1.35, u === 29.4 || u === 32.4 ? 0x5d8a38 : 0x537f34);
    C.face(m, 25, 33.3, F).block(0, 8.3, 0, 0.6, -0.25, 0, 0xddd3c2, 'none', true);
    shelter(t, C, 28.5, 8.6);
  }
  evenSide(t, C, F);
  // van gris devant la haute maison, le long du trottoir, dans le sens de la rue
  greyVan(m, ...C.at(VAN.u, VAN.lat), C.yaw);
  shed(t);

  // --- côté est (à gauche) : bâtiment d'angle bas, garages, grand pignon triangulaire
  {
    const q = cross(C, -F, A, F);
    const uc = (q[0] - C.a[0]) * C.d[0] + (q[1] - C.a[1]) * C.d[1];
    const ua = (q[0] - A.a[0]) * A.d[0] + (q[1] - A.a[1]) * A.d[1];
    const poly: P2[] = [C.at(uc + 1.9, -F), C.at(uc + 8, -F), C.at(uc + 8, -F - 7), A.at(ua + 9.5, F + 6), A.at(ua + 9.5, F), A.at(ua + 1.9, F)];
    const br = 0xb4543c;
    t.prism(poly, 0, 3.7, br, 'brick', 0x8c8a84);
    const c = C.face(m, uc + 1.9, uc + 8, -F);
    const cut = Face.on(m, A.at(ua + 1.9, F), C.at(uc + 1.9, -F), [0, 0]);
    const a = A.face(m, ua + 1.9, ua + 9.5, F);
    for (const [f, w] of [[c, 6.1], [cut, Math.hypot(A.at(ua + 1.9, F)[0] - C.at(uc + 1.9, -F)[0], A.at(ua + 1.9, F)[1] - C.at(uc + 1.9, -F)[1])], [a, 7.6]] as const) {
      f.block(0, w, 0, 0.45, 0, 0.05, 0xa89a80);
      f.block(-0.05, w + 0.05, 3.35, 3.75, 0, 0.16, 0xa09478);
      f.rect(0, w, 2.05, 2.15, 0.03, 0xa09478);
    }
    c.rect(1.4, 3.4, 2.3, 3.1, 0.04, 0xa79f8a);
    t.signs.wall('caventou', c.p(1.1, 1.75, 0.06), c.n, 0.95, 0.48);
    t.signs.wall('abelard', a.p(0.9, 2.6, 0.06), a.n, 0.95, 0.48);
    a.block(2.4, 4.2, 0.1, 2.5, 0, 0.08, 0x66777b);
    a.rect(2.2, 4.6, 2.65, 3.25, 0.04, 0x6d6c58);
    a.rect(5.6, 6.4, 0.8, 1.5, 0.04, 0x4a4640);
    c.block(4.2, 5.7, 0.05, 2.35, 0, 0.05, 0x7f8683);
    const g0 = uc + 8;
    const gar = C.face(m, g0, 33.5, -F);
    garages(gar, 33.5 - g0);
    for (let k = 0; k * 2.6 < 33 - g0 - 1; k += 2) gar.rect(0.4 + k * 2.6, 2.5 + k * 2.6, 0.05, 2.3, 0.07, 0x8c9390);
    house(C.face(m, 33.5, 40, -F), { w: 6.5, floors: 2, eaves: 7.6, depth: 13, brick: 0x85483b, trim: [PAL.cream, PAL.cream], tiles: PAL.tileBrown, bands: true, doorLeft: true });
    // grand pignon triangulaire au-dessus du comble à la Mansart
    m.poly([v3(C.at(33.45, -F - 0.4), 7.4), v3(C.at(33.45, -F - 12.8), 7.4), v3(C.at(33.45, -F - 6.5), 12.6)], 0x85483b, V(-C.d[0], 0, -C.d[1]), 'brick');
    m.poly([v3(C.at(33.45, -F - 0.4), 7.5), v3(C.at(40, -F - 0.4), 7.5), v3(C.at(40, -F - 6.5), 12.65), v3(C.at(33.45, -F - 6.5), 12.65)], PAL.tileBrown, C.face(m, 33.5, 40, -F).n.clone().add(UP), 'tile');
    m.poly([v3(C.at(33.45, -F - 12.8), 7.5), v3(C.at(40, -F - 12.8), 7.5), v3(C.at(40, -F - 6.5), 12.65), v3(C.at(33.45, -F - 6.5), 12.65)], PAL.tileBrown, UP, 'tile');
    m.poly([v3(C.at(40, -F - 0.4), 7.4), v3(C.at(40, -F - 12.8), 7.4), v3(C.at(40, -F - 6.5), 12.6)], 0x85483b, V(C.d[0], 0, C.d[1]), 'brick');
  }
  oddSide(t, C, -F);
  // angle nord-est du bas de la rue : brique orangée, volets blancs
  house(C.face(m, 94, 101.5, -F), { w: 7.5, depth: 9, eaves: 6.9, brick: PAL.orange, trim: [PAL.white, PAL.white], rise: 0, tiles: PAL.tileRed, shutters: [1, 1, 1, 1], sideWindows: [false, true], door: 0xf0efe9 });
  t.signs.wall('caventou', C.face(m, 94, 101.5, -F).p(6.9, 3.3, 0.07), C.face(m, 94, 101.5, -F).n, 0.95, 0.48);

  // --- marquages : passage piéton, bande cyclable, flèche, zigzag jaune, stationnement
  t.zebra(C, 13.5);
  t.zebra(C, 101.5);
  t.mark(C, 90, 98, 4.2, 5.7, PAL.bikeGreen);
  t.mark(C, 17.2, 25, -5.7, -4.2, PAL.bikeGreen);
  t.mark(C, 17.2, 25, -4.2, -4, PAL.paint);
  t.signs.ground('bike', ...C.at(22, -4.95), C.d, 1.2, 1.2);
  t.signs.ground('arrow', ...C.at(20.5, 1), C.d, 1.6, 4.4);
  // chevrons orange le long du trottoir : devant les garages à l'ouest, au sud à l'est
  const bar = (u0: number, l0: number, u1: number, l1: number): void => {
    const [p, q] = [C.at(u0, l0), C.at(u1, l1)];
    const k = 0.09 / Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n: P2 = [-(q[1] - p[1]) * k, (q[0] - p[0]) * k];
    t.flat([[p[0] - n[0], p[1] - n[1]], [q[0] - n[0], q[1] - n[1]], [q[0] + n[0], q[1] + n[1]], [p[0] + n[0], p[1] + n[1]]], 0.04, 0xe8983a, t.paint, false);
  };
  for (const [u0, n, s] of [[33.6, 6, 1], [79.6, 8, -1]] as const) {
    for (let k = 0; k < n; k++) {
      const u = u0 + k * 1.7;
      bar(u, s * 5.7, u + 0.75, s * 4.95);
      bar(u + 0.95, s * 4.95, u + 1.6, s * 5.7);
      bar(u + 0.1, s * 6.15, u + 1.1, s * 6.15);
      bar(u + 0.1, s * 4.5, u + 1.1, s * 4.5);
    }
  }
  t.signs.ground('thirty', ...C.at(27, 0), C.d, 3, 1.7);
  // l'entrée cachée du square s'annonce au sol, deux fois, avant le bout du mur
  t.signs.ground('square', ...C.at(70, 0), C.d, 4.6, 3.6);
  t.signs.ground('square', ...C.at(97, -0.4), C.d, 4.6, 3.6);
  t.signs.ground('crottoir', ...C.at(108.5, -1.2), C.d, 4, 2.5);
  // sens interdits au bas de la rue
  for (const [lat, bikes] of [[8.2, true], [-8.2, false]] as const) {
    const [x, z] = C.at(101, lat);
    t.mass.tube(V(x, 0, z), V(x, 3, z), 0.05, PAL.grey, 5);
    const n = V(C.d[0], 0, C.d[1]);
    t.signs.wall('noEntry', V(x, 2.65, z).addScaledVector(n, 0.07), n, 0.8, 0.8);
    if (bikes) t.signs.wall('exceptBikes', V(x, 2.05, z).addScaledVector(n, 0.07), n, 0.7, 0.26);
  }
  {
    const n = V(-C.d[0], 0, -C.d[1]);
    const [x, z] = C.at(17.5, 8);
    t.mass.tube(V(x, 0, z), V(x, 3, z), 0.05, PAL.darkGrey, 5);
    t.signs.wall('oneWay', V(x, 2.7, z).addScaledVector(n, 0.07), n, 0.85, 0.85);
    // câbles tendus entre les façades
    for (const u of [57, 66, 88]) cable(t, C.at(u, F), C.at(u + 2, -F), 7);
  }
}

/** Place du van gris (repère de la rue Caventou). */
export const VAN = { u: 47.4, lat: 8.42 } as const;

const v3 = (p: P2, y: number): THREE.Vector3 => V(p[0], y, p[1]);
const at3 = (p: P2, y: number): [number, number, number] => [p[0], y, p[1]];

function cable(t: Town, a: P2, b: P2, y: number): void {
  let p = v3(a, y);
  for (let i = 1; i <= 6; i++) {
    const f = i / 6;
    const q = V(a[0] + (b[0] - a[0]) * f, y - 0.7 * Math.sin(Math.PI * f), a[1] + (b[1] - a[1]) * f);
    t.mass.tube(p, q, 0.025, PAL.black, 3);
    p = q;
  }
}

/** Abri à vélos en demi-cylindre gris et rouge. */
function shelter(t: Town, ax: Axis, u: number, lat: number): void {
  const k = 8;
  const pt = (i: number, du: number, r = 1): THREE.Vector3 => {
    const a = (Math.PI * i) / k;
    const [x, z] = ax.at(u + du, lat - Math.cos(a) * 0.95 * r);
    return V(x, Math.sin(a) * 1.55 * r, z);
  };
  const c = v3(ax.at(u, lat), 0);
  for (let i = 0; i < k; i++) {
    const o = pt(i, -1.5).add(pt(i + 1, -1.5)).multiplyScalar(0.5).sub(c).setY(1);
    t.mass.poly([pt(i, -1.5), pt(i + 1, -1.5), pt(i + 1, 1.5), pt(i, 1.5)], 0x9ea3a6, o);
    for (const d of [-1.52, 1.52]) t.mass.poly([pt(i, d), pt(i + 1, d), pt(i + 1, d, 0.86), pt(i, d, 0.86)], 0xa8323a, V(ax.d[0] * d, 0, ax.d[1] * d));
  }
  for (const d of [-1.5, 1.5]) t.mass.poly(Array.from({ length: k + 1 }, (_, i) => pt(i, d, 0.86)), 0x55595c, V(ax.d[0] * d, 0, ax.d[1] * d));
}

/** Hangar blanc écaillé à pignon et tôle ondulée, au bas de Caventou. */
function shed(t: Town): void {
  const C = STREET.caventou;
  const f = C.face(t.mass, 97.5, 106, FACADE);
  const w = 8.5;
  const wh = 0xe4e0d6;
  f.rect(0, w, 0, 4.4, 0, wh, 'rough');
  f.shape([[0, 4.4], [w, 4.4], [w / 2, 6.8]], 0, wh, 'rough');
  for (const S of [f.side(0, -1), f.side(w, 1)]) S.rect(0, 11, 0, 4.4, 0, 0xd6d1c5, 'rough');
  for (const [a, b] of [[0, w / 2], [w, w / 2]] as const) f.mass.poly([f.p(a, 4.3, 0.3), f.p(b, 6.9, 0.3), f.p(b, 6.9, -11), f.p(a, 4.3, -11)], 0x8d8f8c, UP, 'tile');
  f.rect(2.6, 5.8, 0.05, 3, 0.03, 0x8f979a);
  for (const [u, y, a] of [[0.6, 2.6, 1.2], [6.6, 3.4, 1], [6.4, 1, 1.5], [3.6, 5, 1.3]] as const) f.shape([[u, y], [u + a, y + 0.15], [u + a * 0.7, y + 0.7], [u + 0.2, y + 0.5]], 0.02, 0xa8614c, 'brick');
}

function abelard(t: Town): void {
  const A = STREET.abelard;
  const m = t.mass;
  const F = FACADE;
  // au nord : longue rangée à briques vernissées
  t.row(A, -F, -44, 44.6, { style: glazed, tall: 0 });
  const end = blueGreyEnd(A.face(m, 44.6, 62.4, -F));
  t.row(A, -F, 44.6 + end, 128, { style: (i) => (i < 2 ? glazed(i) : {}), tall: 0.25 });
  // au bout de la rue Michel-Ange : maisons rouges et blanches
  t.row(A, -F, 128, 158, { tall: 0.5, style: redWhite });
  t.row(A, -F, 158, 176, { tall: 0.25 });
  // au sud : haut pignon à fresque inventée, puis maisons
  const tall = A.face(m, 19.6, 26, F);
  house(tall, { w: 6.4, floors: 3, eaves: 10, depth: 8.5, brick: 0x9a4434, trim: [PAL.cream, PAL.stone], tiles: PAL.slate, bands: true, sideWindows: [false, false] });
  const g = tall.side(0, -1);
  t.signs.wall('mural', g.p(4.3, 6.4, 0.08), g.n, 7.6, 3.4);
  t.row(A, F, 26, 31.6, { tall: 0.15 });
  // angle ouest de la rue Le Fort : long pignon aveugle de brique, soubassement blanc (photo 14)
  {
    const f = A.face(m, 31.6, 38.2, F);
    house(f, { w: 6.6, floors: 2, eaves: 7.6, depth: 8.5, brick: 0x9d5442, sideBrick: 0xa05c49, trim: [PAL.white, PAL.white], big: true, plinth: 0xe6e3da, tiles: PAL.tileBrown, doorLeft: true, shutters: [0.4, 1, 0, 0], peak: 12.2 });
    const g = f.side(6.6, 1);
    g.block(0, 8.5, 0, 1.5, 0, 0.05, 0xd8d5cd);
    // petite fenêtre, œil rond, lucarne étroite vers Abélard
    windowAt(g, 5.7, 4.1, 1.25, 1.6, { frame: 0x8a4a35, trim: [0xb9705a, 0xb9705a], sill: 0xb9705a });
    windowAt(g, 0.9, 3.9, 0.6, 1.1, { frame: 0x8a4a35, sill: 0xb9705a });
    const disc = (r: number, w: number, c: number): void => g.shape(Array.from({ length: 12 }, (_, k) => [4.1 + r * Math.cos((k * Math.PI) / 6), 7 + r * Math.sin((k * Math.PI) / 6)] as const), w, c);
    disc(0.55, 0.03, 0x7a3c30);
    disc(0.4, 0.05, PAL.black);
  }
  // angle est : garages de brique
  {
    // garages bas, puis le pignon d'enduit gris de la maison voisine
    cornerGarages(A.face(m, 53.8, 60.4, F).side(0, -1), 8.5, 6.6);
    const f = A.face(m, 60.4, 66.4, F);
    house(f, { w: 6, floors: 3, eaves: 9, brick: 0x9c5746, sideBrick: 0x8d877c, trim: W2, tiles: PAL.tileBrown, bands: true, peak: 12.4 });
    f.side(0, -1).rect(0, 8.5, 3.5, 8.8, 0.02, 0x9a9488);
  }
  t.row(A, F, 66.4, 131, { tall: 0.15 });
  // amorces de rue, fermées plus loin
  t.row(A, F, -44, -25, {});
  for (const [u, s] of [[-46, 1], [177, -1]] as const) {
    const e = new Axis(A.at(u, -16), A.at(u, 16));
    t.row(new Axis(s > 0 ? e.at(0) : e.at(e.len), s > 0 ? e.at(e.len) : e.at(0)), 0.01 * s, 0, e.len, {});
  }
  t.zebra(A, 14);
  t.zebra(A, 122);
  t.signs.ground('thirty', ...A.at(100, 0), [-A.d[0], -A.d[1]], 3, 1.7);
  t.signs.ground('crottoir', ...A.at(24, -8.3), A.d, 2, 1.25, 0.16);
  {
    const [x, z] = A.at(18, 8.2);
    const n = V(-A.d[0], 0, -A.d[1]);
    t.mass.tube(V(x, 0, z), V(x, 3.2, z), 0.05, PAL.darkGrey, 5);
    t.signs.wall('priority', V(x, 2.9, z).addScaledVector(n, 0.07), n, 0.85, 0.85);
  }
  for (const [u, lid] of [[27, 0xe3b52f], [28, 0x3b3f45], [62, 0xe3b52f], [88, 0x3b3f45]] as const) t.bin(...A.at(u, -F + 0.5), A.yaw, lid);
  for (const u of [40, 95]) cable(t, A.at(u, -F), A.at(u + 2, F), 7);
}

/** Suite de maisons choisies une à une, de `u0` vers les u croissants. */
function terrace(t: Town, ax: Axis, lat: number, u0: number, specs: readonly HouseSpec[]): void {
  let u = u0;
  for (const s of specs) {
    house(ax.face(t.mass, u, u + s.w, lat), { depth: 8.5, ...s });
    u += s.w;
  }
}

/** Trottoir élargi en pavés de brique posés en chevrons, le long de la piste. */
function chevronWalk(t: Town, inside: (x: number, z: number) => boolean): void {
  const sp = t.spline;
  const step = Math.max(1, Math.round(1.6 / sp.ds));
  for (let i = 0; i < sp.n; i += step) {
    if (!inside(sp.px[i], sp.pz[i])) continue;
    const j = (i + step) % sp.n;
    for (const s of [-1, 1]) {
      const p = (k: number, lat: number): P2 => [sp.px[k] - sp.tz[k] * lat * s, sp.pz[k] + sp.tx[k] * lat * s];
      const [a, b] = [WALL_HALF_WIDTH + 0.5, 10.75];
      t.flat([p(i, a), p(j, a), p(j, a + 0.22), p(i, a + 0.22)], 0.15, PAL.kerb, t.mass);
      t.mass.poly([p(i, a + 0.22), p(j, a + 0.22), p(j, b), p(i, b)].map((q) => v3(q, 0.15)), PAL.chevron, UP, 'chevron');
    }
  }
}

const W2 = [PAL.white, PAL.white] as const;
const ARCHED = [PAL.cream, 0xb9785f] as const;
const OCHRE = 0xc7a970;

function michelAnge(t: Town): void {
  const M = STREET.michel;
  const F = FACADE;
  creamBlock(M.face(t.mass, 67, 86, -F));
  // côté ouest, de l'église vers Abélard : à droite sur les photos 11 à 13
  terrace(t, M, -F, 14, [
    { w: 8, eaves: 6.8, brick: 0xb87156, sideBrick: 0xb06a50, trim: W2, big: true, roof: 'parapet', shutters: [0, 0.6, 1], door: 0xf0efe9 },
    { w: 5.6, eaves: 7.6, brick: 0xa04e3c, trim: [PAL.cream, 0xa04e3c], rise: 0.3, tiles: PAL.tileBrown, bands: true, doorLeft: true, door: 0x39424c },
    { w: 5.4, eaves: 7.9, brick: 0xcfcdc6, skin: 'none', trim: [0xe6e4de, 0xe6e4de], rise: 0.12, tiles: PAL.slate, bands: true, quoins: true, plinth: PAL.grey },
    { w: 5.8, eaves: 7.7, brick: 0x7b362f, trim: [0x9c4a3c, PAL.cream], rise: 0.36, tiles: PAL.slate, bands: true, doorLeft: true, door: 0x5b3b2a },
    { w: 5.8, floors: 3, eaves: 9.7, brick: 0x8a4437, trim: [PAL.cream, PAL.stone], rise: 0.42, tiles: PAL.slate, quoins: true, plinth: PAL.white, door: 0x6b4a35 },
    { w: 6.6, eaves: 8.2, brick: 0xa8483a, frieze: true, rise: 0.46, tiles: PAL.tileRed, plinth: 0x747b80, door: 0xf0efe9, doorLeft: false },
    { w: 5.8, eaves: 7.3, brick: 0x9c6650, trim: W2, rise: 0, tiles: PAL.tileBrown, doorLeft: true, door: 0xf0efe9, ivy: true, plinth: 0xd9d4c8 },
    { w: 4, eaves: 7.3, brick: 0x8e4a3b, trim: [PAL.cream, PAL.stone], tiles: PAL.tileBrown, bands: true },
  ]);
  terrace(t, M, -F, 86, [
    { w: 5.9, floors: 3, eaves: 9.6, brick: 0xbdbab2, skin: 'none', trim: [0xdedbd3, 0xdedbd3], rise: 0.1, tiles: PAL.slate, bands: true },
    { w: 5.5, floors: 3, eaves: 9.3, brick: PAL.brownBrick, trim: ARCHED, rise: 0.24, tiles: PAL.tileBrown, doorLeft: true },
    { w: 5.5, eaves: 7.4, brick: 0x9c6b55, trim: [PAL.cream, PAL.cream], rise: 0.3, tiles: PAL.tileRed, ivy: true, doorLeft: true, shutters: [1, 0, 0] },
    { w: 5.5, eaves: 7.7, brick: OCHRE, skin: 'none', sideBrick: 0x9c5746, trim: [0xa04a3a, 0xa04a3a], rise: 0, plinth: 0xd9d4c8, roof: 'parapet', bands: true, door: 0xf0efe9 },
    { w: 7.6, floors: 3, eaves: 9.6, brick: 0xa8503a, trim: [0xe2d8bf, 0xe2d8bf], big: true, garage: true, roof: 'parapet', door: 0x5a2c34, shutters: [1, 1, 1, 1], plinth: 0xd9d4c8 },
    { w: 6.7, floors: 3, eaves: 8.9, brick: 0x86594a, trim: W2, rise: 0, roof: 'parapet', door: 0x5a2c34, shutters: [0.3, 0.5, 0, 0.5], sideWindows: [false, true], plinth: 0x9c948a },
  ]);
  {
    // dalle de balcon et bandeau de béton de la maison des années 1930
    const f = M.face(t.mass, 108.4, 116, -F);
    f.block(0, 7.6, 3.55, 3.75, 0, 0.35, 0xe2d8bf);
    f.block(0.4, 3.7, 4.05, 4.4, 0, 0.8, 0xe2d8bf);
    for (const u of [0.7, 1.8, 2.9]) f.block(u, u + 0.4, 3.75, 4.05, 0, 0.55, 0xd2c7ac);
  }
  // côté est : à gauche sur les photos ; l'angle s'ouvre sur la suite de la rue Berthelot
  terrace(t, M, F, 11.5, [
    { w: 7.5, eaves: 8.6, brick: 0x8f4a3c, trim: [0x7fb04f, PAL.cream], rise: 0.4, roof: 'gable', bands: true, quoins: true, sideWindows: [true, false], frame: 0x2c3b50, shutters: [0.7, 0.6, 0.5], door: 0x2c3b50 },
    { w: 5.6, eaves: 7.2, brick: 0x9c5746, trim: ARCHED, roof: 'gable', ivy: true, doorLeft: true },
    { w: 5.4, eaves: 7.4, brick: 0xa04e3c, trim: W2, rise: 0, tiles: PAL.tileBrown, bands: true },
    { w: 5.6, eaves: 7.1, brick: OCHRE, skin: 'none', sideBrick: 0x9c5746, trim: [0x9c5746, 0x9c5746], rise: 0, roof: 'parapet', garage: true },
    { w: 5.6, eaves: 7.4, brick: 0xb89a62, skin: 'none', sideBrick: 0x9c5746, trim: W2, rise: 0, roof: 'parapet', doorLeft: true, bands: true },
    { w: 5.8, eaves: 8.1, brick: 0xdcdad4, skin: 'none', trim: [0xefede8, 0xefede8], rise: 0.14, tiles: PAL.slate, bands: true, quoins: true, door: 0x5a2c34, doorLeft: true },
    { w: 6.6, floors: 3, eaves: 9.7, brick: 0x86604f, trim: W2, big: true, garage: true, roof: 'parapet', shutters: [0, 1, 0.5, 1], door: 0xf0efe9 },
    { w: 6.6, eaves: 7.2, brick: 0xb0603f, trim: [0xb0603f, 0xb0603f], big: true, plinth: PAL.white, tiles: PAL.tileRed, door: 0xf0efe9 },
  ]);
  t.row(M, F, 60.2, 101.4, { tall: 0.3 });
  terrace(t, M, F, 101.4, [
    { w: 6, eaves: 7.7, brick: 0x8d4b43, trim: [PAL.cream, PAL.stone], rise: 0.3, tiles: PAL.tileBrown, bands: true, ivy: true },
    { w: 6.2, eaves: 7.5, brick: 0xa9684a, trim: [PAL.cream, PAL.cream], rise: 0.5, tiles: PAL.tileBrown, quoins: true, doorLeft: true, plinth: 0xb7ad98 },
    { w: 5.6, eaves: 7.7, brick: 0xe4ddd3, skin: 'none', trim: [0xf4efe8, 0xf4efe8], rise: 0.4, tiles: PAL.slate, bands: true, shutters: [0.8, 0, 0], door: 0xf0efe9 },
    { w: 6.6, eaves: 7.3, brick: 0xb06a48, trim: [0xb06a48, 0xb06a48], big: true, tiles: PAL.tileRed, plinth: 0xb7ad98, door: 0x5b3b2a, doorLeft: true },
  ]);
  // longue façade basse à corniche blanche, garage vert sombre
  terrace(t, M, F, 125.8, [{ w: 7.6, eaves: 6.8, brick: 0x96503e, trim: W2, big: true, rise: 0, roof: 'parapet', garage: true, garageDoor: 0x24453a, shutters: [0, 0.35, 1], door: PAL.white, doorLeft: true, plinth: 0xb7ad98 }]);
  // début de la rue : avancées de trottoir en chevrons, bande bleue et place réservée (photo 13)
  const along = (x: number, z: number): number => (x - M.a[0]) * M.d[0] + (z - M.a[1]) * M.d[1];
  const across = (x: number, z: number): number => -(x - M.a[0]) * M.d[1] + (z - M.a[1]) * M.d[0];
  chevronWalk(t, (x, z) => along(x, z) > 111 && along(x, z) < 131 && Math.abs(across(x, z)) < 16);
  t.mark(M, 104.5, 114.5, -5.55, -3.95, 0x6fa3d8);
  for (const u of [107, 112]) t.signs.ground('pmr', ...M.at(u, -4.75), [-M.d[0], -M.d[1]], 1.35, 1.35);
  t.mark(M, 104.4, 104.52, -9.2, -7.5);
  t.mark(M, 110.8, 110.92, -9.2, -7.5);
  t.signs.ground('pmr', ...M.at(107.6, -8.35), [-M.d[0], -M.d[1]], 1.7, 1.7);
  // plaque sur l'angle de la rue
  const [x, z] = M.at(15.5, -8.6);
  t.mass.tube(V(x, 0, z), V(x, 2.9, z), 0.05, PAL.darkGrey, 5);
  const n = V(-M.d[0], 0, -M.d[1]);
  t.signs.wall('michel', V(x, 2.65, z).addScaledVector(n, 0.07), n, 1.3, 0.65);
  t.zebra(M, 13.5);
  t.zebra(M, 126);
  t.signs.ground('thirty', ...M.at(45, 0), M.d, 3, 1.7);
  // devant l'église : bande cyclable terre cuite à contresens, hachures de l'autre côté (photo 11)
  t.mark(M, 17, 25, 3.6, 5.4, 0xa8625a);
  t.mark(M, 17, 25, 3.4, 3.6);
  t.signs.ground('bike', ...M.at(19, 4.5), M.d, 1.3, 1.3);
  t.signs.ground('arrow', ...M.at(22.5, 4.5), M.d, 1, 2.8);
  t.mark(M, 17, 25, -3.6, -3.45);
  for (let k = 0; k < 4; k++) t.flat([M.at(17.2 + k * 2, -5.6), M.at(17.8 + k * 2, -5.6), M.at(18.8 + k * 2, -3.6), M.at(18.2 + k * 2, -3.6)], 0.04, PAL.paint, t.paint, false);
  for (const u of [35, 60, 100]) cable(t, M.at(u, -F), M.at(u + 2, F), 7);
}

function berthelot(t: Town): void {
  const W = STREET.berthelotW;
  const E = STREET.berthelotE;
  const m = t.mass;
  const F = FACADE;
  // --- nord, entre Caventou et Le Fort
  t.row(W, -F, 20, 34, { style: chequered });
  // mur de panneaux de béton et porte bleue, à l'angle ouest de Le Fort
  {
    const f = W.face(m, 33, 42, -F - 1.5);
    let u1 = 9;
    while (u1 > 0 && !t.free(f.p(u1, 0).x, f.p(u1, 0).z, 8.4, 4.4)) u1 -= 0.3;
    if (u1 > 1) {
      concreteFence(f, u1, u1 > 6 ? [4.8] : []);
      if (u1 > 3) f.rect(1.8, 2.8, 0.05, 2.05, 0.03, 0x3f6fa8);
    }
  }
  // --- nord, entre Le Fort et Michel-Ange
  t.row(E, -F, 14.5, 40.3, { style: chequered });
  // côté nord, près de l'église : maison à haut pignon brun et porte cochère, puis maison habillée de zinc (photo 10)
  house(E.face(m, 40.3, 46.8, -F), { w: 6.5, floors: 3, eaves: 9.4, depth: 10, brick: 0xa5503c, sideBrick: 0x7b5240, trim: [PAL.cream, 0x5d8f5a], rise: 0.3, tiles: PAL.tileBrown, bands: true, ivy: true, peak: 14, plinth: PAL.white, door: 0x2f3a3f });
  zincHouse(E.face(m, 46.8, 60.6, -F));
  for (const y of [8.4, 8.9, 9.4]) cable(t, E.at(24, -F + 0.6), E.at(62, -F + 1.2 + (y - 8.4)), y);
  // --- sud : cour, immeuble rouge sombre, église, maison à redents
  const s = E.face(m, 42.5, 47.6, F);
  s.block(0, 5.1, 0, 2.6, -0.3, 0, 0xa3604f, 'brick', true);
  s.block(0, 5.1, 0, 0.8, 0, 0.05, 0xe8e6df, 'brick');
  s.block(-0.05, 5.15, 2.6, 2.75, -0.35, 0.06, PAL.darkGrey);
  for (let k = 0; k < 1; k++) ivyAt(s, 2.4 + k * 4.8, 2, 2.6, k * 3.1);
  modernBlock(E.face(m, 47.6, 63.9, F));
  church(t, E.face(m, 64.6, 85.6, F + 2));
  wingWall(E.face(m, 85.6, 90, F + 1.2));
  house(E.face(m, 90, 97, F), { w: 7, eaves: 6.4, roof: 'gable', brick: 0xa04a3a, trim: [PAL.cream, PAL.cream], chequer: false, sideWindows: [true, false], depth: 10 });
  t.row(E, F, 97, 125, {});
  t.row(E, -F, 94.6, 125, {});
  t.row(new Axis(E.at(126, 17), E.at(126, -17)), -0.01, 0, 34, {});
  t.zebra(E, 56);
  t.zebra(E, 5);
  // dents de requin
  for (let k = 0; k < 8; k++) t.flat([E.at(1.6, -5 + k * 1.3), E.at(1.6, -4.2 + k * 1.3), E.at(2.7, -4.6 + k * 1.3)], 0.04, PAL.paint, t.paint, false);
  t.signs.ground('thirty', ...E.at(28, 0), E.d, 3, 1.7);
  // --- vers l'ouest : rue fermée, bâtiment de brique au fond, grue de chantier au loin
  t.row(W, -F, -46, -11, {});
  t.row(new Axis(W.at(-50, -18), W.at(-50, 14)), -0.01, 0, 32, {});
  const [cx, cz] = W.at(-95, -14);
  for (let k = 0; k < 12; k++) t.box(cx, 1.7 + k * 3.2, cz, 1.4, 3.2, 1.4, 0.4, k % 2 ? 0xf0efe9 : 0xc8392f);
  for (let k = 0; k < 9; k++) t.box(cx + (k - 2.5) * 4.4, 39, cz + (k - 2.5) * 1.5, 4.7, 1.1, 1, -0.33, k % 2 ? 0xf0efe9 : 0xc8392f);
}

function leFort(t: Town): void {
  const L = STREET.leFort;
  const E = STREET.berthelotE;
  const m = t.mass;
  const F = LANE.facade;
  const q = cross(L, F, E, -FACADE);
  const u0 = (q[0] - L.a[0]) * L.d[0] + (q[1] - L.a[1]) * L.d[1];
  const lf = new Face(m, v3(q, 0), V(L.d[0], 0, L.d[1]), V(-L.d[1], 0, L.d[0]).negate());
  const be = new Face(m, v3(q, 0), V(E.d[0], 0, E.d[1]), V(-E.d[1], 0, E.d[0]));
  cornerOriel(lf, be);
  t.signs.wall('lefort', lf.p(2.9, 3.35, 0.24), lf.n, 0.95, 0.48);
  t.signs.wall('berthelot', be.p(2.9, 3.3, 0.08), be.n, 0.95, 0.48);
  garages(L.face(m, u0 + 11, u0 + 18, F), 7);
  // meulière à oriel bleu, au milieu de la rue, côté est
  t.row(L, F, u0 + 18, 56, { tall: 0.2 });
  meuliere(L.face(m, 56, 67, F));
  t.row(L, F, 67, 86.3, { tall: 0.35 });
  // début de la rue côté Abélard (photo 14) ; à gauche sur la photo
  terrace(t, L, F, 86.3, [
    { w: 5.4, floors: 3, eaves: 9.3, brick: 0x8a5a48, trim: ARCHED, rise: 0.28, tiles: PAL.slate, bands: true },
    { w: 5.6, eaves: 7.6, brick: 0xa93f38, sideBrick: 0x9c5746, trim: [0xeccfc6, 0xa93f38], rise: 0.32, roof: 'parapet', doorLeft: false, door: 0x3c4448, bands: true, plinth: 0xeae4da },
    { w: 7.2, eaves: 6.6, brick: 0xbd6d45, trim: W2, big: true, garage: true, tiles: PAL.tileRed, plinth: 0xeae6dc, shutters: [0.65, 0.8, 0.5], door: 0xe6e3da, doorLeft: true },
  ]);
  {
    // bandeau crème au-dessus du garage
    const f = L.face(m, 97.3, 104.5, F);
    f.block(0, 7.2, 2.85, 3.95, 0, 0.07, 0xe4ded0);
  }
  // angle de Berthelot : clôture de béton, hangar bas derrière, pignon couvert de lierre
  {
    let a = 6;
    while (a < 21 && !t.free(...L.at(a, -F), 8.9, 6.6)) a += 0.25;
    const f = L.face(m, a, 22, -F);
    concreteFence(f, 22 - a, [2.2, 5.6].filter((u) => u < 21 - a));
    const g = L.face(m, 22, 28.4, -F);
    house(g, { w: 6.4, floors: 3, eaves: 8.6, depth: 9.5, brick: 0x9c5746, sideBrick: 0x7f4d3f, trim: [PAL.cream, PAL.stone], tiles: PAL.tileBrown, bands: true, peak: 12.8, doorLeft: false });
    const side = g.side(0, -1);
    climber(side, 3.4, 4.6, 9.4, 4.4);
    climber(side, 6.4, 2.4, 6.6, 8.2);
  }
  // à droite : grand pignon aveugle de brique brune, appentis, clôture sombre couverte de lierre
  t.row(L, -F, 28.4, 86.4, { tall: 0.2, style: (i) => (i % 3 ? { brick: [0x9c5746, 0x8c4b3d, 0xa5503f, 0x84483b][i % 4], skin: 'brick' } : {}) });
  house(L.face(m, 86.4, 92.4, -F), { w: 6, floors: 3, eaves: 9.6, depth: 13, brick: 0xa5594b, sideBrick: 0x7d5543, trim: [PAL.cream, 0x8a3f34], rise: 0.34, tiles: PAL.tileRed, bands: true, peak: 15, plinth: 0xb9a99b, door: 0x24472f });
  fenceGap(t, L.face(m, 92.4, 104.6, -F));
  // fond de rue : long bâtiment de brique à baies blanches, au-delà des arbres du square
  farBuilding(Face.on(m, L.at(-74, -21), L.at(-74, 21), L.at(0, 0)));
  // chaussée étroite, bordures, trottoirs terre cuite
  const n = t.lane.length;
  const P = t.lane;
  const off = (i: number, v: number): P2 => {
    const a = P[Math.max(0, i - 1)];
    const b = P[Math.min(n - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [P[i][0] - ((b[1] - a[1]) / l) * v, P[i][1] + ((b[0] - a[0]) / l) * v];
  };
  for (let i = 0; i < n - 1; i++) {
    // subdivise les longues droites : bordures par tronçons, ouvertes au droit de la piste
    const k = Math.max(1, Math.round(Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) / 3));
    for (let j = 0; j < k; j++) {
      const mix = (v: number, f: number): P2 => {
        const a = off(i, v);
        const b = off(i + 1, v);
        return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      };
      const [f0, f1] = [j / k, (j + 1) / k];
      t.flat([mix(-LANE.kerb, f0), mix(-LANE.kerb, f1), mix(LANE.kerb, f1), mix(LANE.kerb, f0)], 0.004, PAL.asphalt, m);
      for (const s of [-1, 1]) {
        const c = mix(s * LANE.kerb, (f0 + f1) / 2);
        if (t.toTrack(c[0], c[1]) < 7.9) continue;
        t.prism([mix(s * 4.35, f0), mix(s * 4.35, f1), mix(s * 4.65, f1), mix(s * 4.65, f0)], 0, 0.3, PAL.kerb, 'none', PAL.kerb);
        const w = mix(s * 6.8, (f0 + f1) / 2);
        if (i > 0 && (w[0] - L.a[0]) * L.d[0] + (w[1] - L.a[1]) * L.d[1] > 93 && t.toTrack(w[0], w[1]) > 8.6) {
          m.poly([mix(s * 4.66, f0), mix(s * 4.66, f1), mix(s * 7.4, f1), mix(s * 7.4, f0)].map((p) => v3(p, 0.13)), PAL.chevron, UP, 'chevron');
        } else if (t.toTrack(w[0], w[1]) > (s < 0 ? 18 : 13)) t.prism([mix(s * 6.35, f0), mix(s * 6.35, f1), mix(s * 7.4, f1), mix(s * 7.4, f0)], -0.05, 0.12, PAL.redWalk, 'rough', PAL.redWalk);
      }
    }
  }
  // zone 30 : coussins peints, marquages, panneaux
  for (const u of [28, 48, 68, 88]) {
    t.mark(L, u, u + 2.2, -1.6, 1.6, 0xa8463f);
    for (let k = 0; k < 4; k++) t.flat([L.at(u, -1.5 + k * 0.8), L.at(u, -0.9 + k * 0.8), L.at(u + 0.9, -1.2 + k * 0.8)], 0.045, PAL.paint, t.paint, false);
  }
  for (const u of [24, 58, 80]) t.signs.ground('thirty', ...L.at(u, 0), L.d, 3, 1.7);
  for (const u of [21, 60]) {
    const [x, z] = L.at(u, 5);
    t.mass.tube(V(x, 0, z), V(x, 2.9, z), 0.05, PAL.grey, 5);
    const back = V(-L.d[0], 0, -L.d[1]);
    t.signs.wall('zone30', V(x, 2.4, z).addScaledVector(back, 0.07), back, 0.95, 1.2);
  }
  shelter(t, L, 17.5, 5.9);
  for (const u of [40, 75]) cable(t, L.at(u, -F), L.at(u + 1, F), 6.6);
}

const CAR_COLORS = [0xe9e9e6, 0xb9bdc0, 0x4a4f55, 0x2b2e33, 0x8a1f2a, 0x2f4f7a, 0xcfcfca, 0x5f6a66, 0xd8d3c4, 0x6d8aa3];

/** Voitures, potelets, lampadaires, trottoirs et bordures le long de la piste. */
function furniture(t: Town): void {
  const { caventou: C, abelard: A, michel: M, berthelotE: E, leFort: L } = STREET;
  const rand = t.rand;
  const park = (ax: Axis, lat: number, u0: number, u1: number, track: number, lane: number, skip: ReadonlyArray<readonly [number, number]> = []): void => {
    for (let u = u0; u < u1; u += 5.4) {
      if (rand() < 0.18 || skip.some(([a, b]) => u > a - 2.6 && u < b + 2.6)) continue;
      const [x, z] = ax.at(u + rand() * 0.5, lat);
      const ok = [-2, 0, 2].every((k) => {
        const p = ax.at(u + k, lat);
        return t.free(p[0], p[1], track, lane);
      });
      if (!ok) continue;
      t.cars.push({ x, z, yaw: ax.yaw + (rand() < 0.5 ? Math.PI : 0), sy: rand() < 0.15 ? 1.2 : 1, color: CAR_COLORS[Math.floor(rand() * CAR_COLORS.length)] });
    }
  };
  park(C, 8.4, 33, 98, 8.3, 9, [[33, 51.5]]);
  park(C, -8.4, 38, 98, 8.3, 9, [[49.5, 52], [80, 92]]);
  park(A, -8.4, 32, 128, 8.3, 7);
  park(A, 8.4, 24, 128, 8.3, 7);
  park(M, 8.4, 27, 108, 8.3, 9);
  park(M, -8.4, 27, 108, 8.3, 9, [[103.5, 112]]);
  park(E, -8.4, 18, 56, 8.3, 7);
  park(L, 5.6, 26, 90, 9.5, 5.4);
  for (const [ax, us] of [[C, [30, 62, 96]], [A, [30, 72, 112]], [M, [30, 72, 114]], [E, [20, 50]]] as const)
    us.forEach((u, i) => {
      const lat = i % 2 ? -9.6 : 9.6;
      const [x, z] = ax.at(u, lat);
      if (!t.free(x, z, 8.2, 5)) return;
      const c = ax.at(u, 0);
      t.lamps.push({ x, z, yaw: Math.atan2(c[0] - x, c[1] - z) });
    });
  for (const [ax, u0, side] of [[C, 13, 1], [C, 13, -1], [A, 16, -1], [M, 13, 1], [M, 13, -1], [E, 5, -1], [E, 58, -1], [E, 66, 1]] as const)
    for (let k = 0; k < 4; k++) {
      const [x, z] = ax.at(u0 + k * 1.5, side * 7.9);
      if (t.free(x, z, 7.7, 4.6)) t.bollards.push({ x, z });
    }
  // trottoirs, hors square, amorces de rue et raccourci
  const sp = t.spline;
  const stubs: ReadonlyArray<readonly [Axis, number, number]> = [[STREET.abelard, -40, 0], [STREET.abelard, 137, 175], [STREET.berthelotW, -45, 40], [STREET.berthelotE, 70, 120]];
  const inStub = (x: number, z: number): boolean =>
    stubs.some(([ax, a, b]) => {
      const u = (x - ax.a[0]) * ax.d[0] + (z - ax.a[1]) * ax.d[1];
      const l = -(x - ax.a[0]) * ax.d[1] + (z - ax.a[1]) * ax.d[0];
      return u > a && u < b && Math.abs(l) < 6.2;
    });
  const step = Math.max(1, Math.round(2.4 / sp.ds));
  for (let i = 0; i < sp.n; i += step) {
    const j = Math.min(i + step, sp.n) % sp.n;
    for (const s of [-1, 1]) {
      const p = (k: number, lat: number): P2 => [sp.px[k] - sp.tz[k] * lat * s, sp.pz[k] + sp.tx[k] * lat * s];
      const c = p(i, 10);
      if (inSquare(c[0], c[1]) || inStub(c[0], c[1]) || t.toLane(c[0], c[1]) < 7 || t.toTrack(c[0], c[1]) < 9.2) continue;
      const red = Math.abs((c[0] - A.a[0]) * -A.d[1] + (c[1] - A.a[1]) * A.d[0] + 10) < 2.5;
      t.prism([p(i, 9.35), p(j, 9.35), p(j, 10.75), p(i, 10.75)], -0.05, 0.12, red ? PAL.redWalk : PAL.sidewalk, 'rough', red ? PAL.redWalk : PAL.sidewalk);
    }
  }
  // stationnement : pointillés blancs au bord de la chaussée
  for (const [ax, u0, u1] of [[C, 32, 98], [A, 22, 124], [M, 20, 122], [E, 12, 54]] as const)
    for (let u = u0; u < u1; u += 2)
      for (const l of [-5.85, 5.75]) {
        if (ax === C && (l > 0 ? u < 44 : u > 79 && u < 93.5)) continue;
        t.mark(ax, u, u + 1, l, l + 0.1);
      }
  // amorces de rue : barrières rouge et blanc, public adulte derrière
  for (const [ax, u, dir] of [[A, -10.5, -1], [A, 147.5, 1], [STREET.berthelotW, -12, -1], [E, 86, 1]] as const) {
    for (let l = -5; l <= 5; l += 2.4) {
      const [x, z] = ax.at(u, l);
      if (!t.free(x, z, 8.2, 5)) continue;
      const yaw = ax.yaw;
      for (let k = 0; k < 4; k++) {
        const [bx, bz] = ax.at(u, l + (k - 1.5) * 0.56);
        t.box(bx, 0.85, bz, 0.56, 0.22, 0.06, yaw, k % 2 ? 0xf3f2ee : 0xd1392f);
        t.box(bx, 0.45, bz, 0.56, 0.14, 0.06, yaw, k % 2 ? 0xd1392f : 0xf3f2ee);
      }
      for (const e of [-1, 1]) {
        const [bx, bz] = ax.at(u, l + e * 1.05);
        t.box(bx, 0.5, bz, 0.08, 1, 0.4, yaw, PAL.grey);
      }
      if (rand() < 0.75) {
        const [px, pz] = ax.at(u + dir * (1.1 + rand()), l + rand());
        t.people.push({ x: px, z: pz, yaw: Math.atan2(-ax.d[0] * dir, -ax.d[1] * dir) });
      }
    }
  }
}

/** Emprise du square (murs de Berthelot compris). */
export function inSquare(x: number, z: number): boolean {
  const W = STREET.berthelotW;
  const lat = -(x - W.a[0]) * W.d[1] + (z - W.a[1]) * W.d[0];
  return x < -1 && lat > 4.4;
}
