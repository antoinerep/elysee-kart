/**
 * Saint-Quentin : la maison jaune qui ferme la perspective de la rue du départ, et ses voisines. Façade d'équerre avec la
 * rue : enduit jaune pâle, soubassement orange, encadrements et chaînes harpés en pierre blanche, trois fenêtres par
 * niveau (deux à gauche, une à part), mur plein à droite, ardoise, cheminée de brique.
 */
import { Face, PAL, UP } from '../caventou/kit';
import { chimneyAt, maison, TEINTE } from './facades';
import { FINAL, turn, type P2 } from './layout';
import type { Ville } from './ville';

export const HOUSE = { w: 14, depth: 9, back: 6.6, floor: 3.75, eaves: 7.5, ridge: 9.4 } as const;
const RIGHT: P2 = [-FINAL[1], FINAL[0]];
const NODE = turn('mulot');
/** Point du repère de la maison : `lat` à droite de l'axe de la rue, `deep` au-delà du carrefour. */
export const facing = (lat: number, deep: number): P2 => [NODE[0] + RIGHT[0] * lat + FINAL[0] * deep, NODE[1] + RIGHT[1] * lat + FINAL[1] * deep];
/** Milieu de la façade. */
export const HOUSE_AT = facing(0, HOUSE.back);
const JAUNE = 0xffe08e;
const ORANGE = 0xf0982f;
const STONE = 0xfffaf0;

/** Fenêtres : bord gauche (m) et largeur. */
export const WINDOWS = [[1.35, 1.12], [3.75, 1.12], [7.5, 1.12]] as const;

function harped(f: Face, u: number, y: number, w: number, h: number): void {
  // vitre sombre, dormant blanc, petits bois
  f.rect(u - 0.1, u + w + 0.1, y, y + h, 0.03, PAL.white);
  f.rect(u, u + w / 2 - 0.05, y + 0.08, y + h - 0.1, 0.05, 0x39434c);
  f.rect(u + w / 2 + 0.05, u + w, y + 0.08, y + h - 0.1, 0.05, 0x39434c);
  f.rect(u, u + w, y + h * 0.72, y + h * 0.72 + 0.07, 0.06, PAL.white);
  const n = Math.round(h / 0.32);
  for (let k = 0; k < n; k++) {
    const q = k % 2 ? 0.52 : 0.26;
    for (const [a, b] of [[u - q, u], [u + w, u + w + q]] as const) f.rect(a, b, y + (h * k) / n, y + (h * (k + 0.9)) / n, 0.06, STONE);
  }
  f.block(u - 0.5, u + w + 0.5, y + h, y + h + 0.4, 0, 0.08, STONE);
  f.shape([[u + w * 0.3, y + h], [u + w * 0.7, y + h], [u + w * 0.78, y + h + 0.52], [u + w * 0.22, y + h + 0.52]], 0.1, STONE);
  f.block(u - 0.3, u + w + 0.3, y - 0.16, y, 0, 0.18, STONE);
}

export function buildMaison(t: Ville): void {
  const { w, depth: d, floor, eaves: H, ridge } = HOUSE;
  const f = Face.on(t.mass, facing(-w / 2, HOUSE.back), facing(w / 2, HOUSE.back), NODE);
  t.claim(t.quad(f, w, d));
  const m = t.mass;
  m.keep(() => {
    f.rect(0, w, 0, H, 0, JAUNE);
    const [L, R] = [f.side(0, -1), f.side(w, 1)];
    for (const S of [L, R]) {
      S.rect(0, d, 0, H, 0, 0xeccb76);
      S.rect(0, d, 0, 0.95, 0.05, ORANGE);
      S.rect(0, d, floor - 0.15, floor + 0.15, 0.05, STONE);
      S.rect(0, d, H - 0.45, H, 0.06, STONE);
    }
    new Face(m, f.p(0, 0, -d), f.t, f.n.clone().negate()).rect(0, w, 0, H, 0, 0xe3c571);
    f.block(-0.05, w + 0.05, 0, 0.95, 0, 0.08, ORANGE);
    // chaînes d'angle harpées
    for (let k = 0; 0.95 + k * 0.36 < H - 0.5; k++) {
      const q = k % 2 ? 0.8 : 0.46;
      const y = 0.95 + k * 0.36;
      for (const [a, b] of [[0, q], [w - q, w]] as const) f.rect(a, b, y, y + 0.33, 0.05, STONE);
    }
    // bandeau double et corniche
    f.block(-0.05, w + 0.05, floor - 0.2, floor + 0.12, 0, 0.14, STONE);
    f.rect(0, w, floor + 0.24, floor + 0.34, 0.05, STONE);
    f.block(-0.1, w + 0.1, H - 0.5, H - 0.2, 0, 0.16, STONE);
    f.block(-0.2, w + 0.2, H - 0.2, H + 0.08, 0, 0.4, STONE);
    for (const [u, ww] of WINDOWS) {
      harped(f, u, 1.0, ww, 2.1);
      harped(f, u, floor + 0.95, ww, 1.75);
      // barreaux bas du rez-de-chaussée
      for (let k = 0; k < 5; k++) f.rect(u + 0.1 + k * 0.23, u + 0.14 + k * 0.23, 1.05, 1.7, 0.09, TEINTE.fer);
    }
    // ardoise à quatre pans, zinc en rive
    const [a, b, c, e] = [f.p(-0.3, H + 0.08, 0.45), f.p(w + 0.3, H + 0.08, 0.45), f.p(w + 0.3, H + 0.08, -d - 0.3), f.p(-0.3, H + 0.08, -d - 0.3)];
    const [r0, r1] = [f.p(2.6, ridge, -d / 2), f.p(w - 2.6, ridge, -d / 2)];
    const slate = 0x47505e;
    m.poly([a, b, r1, r0], slate, f.n.clone().add(UP), 'tile');
    m.poly([c, e, r0, r1], slate, UP, 'tile');
    m.poly([b, c, r1], slate, f.t.clone().add(UP), 'tile');
    m.poly([e, a, r0], slate, f.t.clone().negate().add(UP), 'tile');
    chimneyAt(f, w * 0.7, d / 2 - 0.3, ridge - 0.7, ridge + 1.7);
  });

  // à droite : portail de tôle brune, puis le vieux bâtiment de brique derrière
  const right = (u: number, back: number): P2 => {
    const p = f.p(u, 0, -back);
    return [p.x, p.z];
  };
  const gate = Face.on(m, right(w, 1.2), right(w + 6.4, 3), NODE);
  gate.block(0, 6.2, 0, 2.7, -0.1, 0.05, 0x6f4a34, 'none', true);
  for (let u = 0.35; u < 6.2; u += 0.45) gate.rect(u, u + 0.09, 0.05, 2.65, 0.07, 0x583826);
  gate.rect(3.05, 3.15, 0, 2.7, 0.09, 0x33231a);
  const old = Face.on(m, right(w + 1.2, 6.2), right(w + 9.4, 8.2), NODE);
  const q = t.quad(old, 8.4, 6);
  if (t.free(q, 0, 8)) {
    t.claim(q);
    maison(old, { w: 8.4, depth: 6, bays: ['m', 'f', 'f'], floors: 2, wall: 0x9c4636, skin: 'brick', trim: TEINTE.blanc, rise: 0.2, roof: 'slate' });
  }
  t.claim(t.quad(gate, 6.2, 3));

  // à gauche, de l'autre côté de la ruelle : construction basse blanche, puis la maison de brique brune
  const W: P2 = [-0.84, -0.542];
  const N: P2 = [0.542, -0.84];
  const left = (u: number, lat: number): P2 => [NODE[0] + W[0] * u + N[0] * lat, NODE[1] + W[1] * u + N[1] * lat];
  const brown = Face.on(m, left(29.5, 5.4), left(18.5, 5.4), left(25, 0));
  const b = t.quad(brown, 11, 7);
  if (t.free(b, 4.2, 8.2)) {
    t.claim(b);
    maison(brown, { w: 11, depth: 7, bays: ['f', 'p', 'f', 'f'], floors: 2, h0: 3, h: 2.6, wall: 0x855441, skin: 'brick', plinth: 0xd8d5cc, trim: 0x9b6a54, rise: 0.12, roof: 'slate', tile: 0x7a4a38, shutters: 1 });
    // pignon côté ruelle
    const g = brown.side(11, 1);
    for (const y of [1.1, 3.9]) g.rect(2.6, 3.7, y, y + 1.4, 0.04, PAL.shutter);
  }
  const low = Face.on(m, left(23, 17), left(18, 21), left(8, 10));
  const lq = t.quad(low, 6.4, 5);
  if (t.free(lq, 3.6, 8.2)) {
    t.claim(lq);
    low.block(0, 6.4, 0, 3.6, -5, 0, 0xe9e7e1);
    low.rect(2, 4.6, 0.1, 2.4, 0.05, 0xb9bdbf);
  }

  // murs bas, trottoir clair et bordure peinte en jaune et blanc devant la maison
  t.flat([facing(-9, 0.4), facing(9.6, 0.4), facing(9.6, HOUSE.back + 0.1), facing(-7.4, HOUSE.back + 0.1)], 0.0, 0x8b8a86);
}

/** La bordure devant la maison : le mur bas y laisse place à un trottoir peint, pour tout voir jusqu'au soubassement. */
export function yellowKerb(t: Ville, line: readonly P2[]): void {
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]];
    const f = Face.on(t.mass, a, b, [a[0] - (b[1] - a[1]), a[1] + (b[0] - a[0])]);
    const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
    f.block(0, w + 0.03, 0, 0.34, -0.25, 0.25, Math.floor(i / 2) % 2 ? 0xf5c22e : 0xf4f1e6, 'none', true);
  }
}
