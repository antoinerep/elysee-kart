/**
 * Les Marches du pouvoir — route sans barrière : tablier découpé aux trous, liseré clair, murets des zones sûres,
 * toboggan, tremplins et marques peintes. Tout suit `MarchesLayout` : le bord dessiné est le bord physique.
 */
import * as THREE from 'three';
import { GeometryBatch, type TrackSpline } from '../../TrackBuilder';
import { buildPlank } from './plank';
import { PLANK, MARCHES_ROAD_HALF_WIDTH, MARCHES_WALL_HALF_WIDTH, type MarchesLayout } from './layout';

const C = (hex: number): THREE.Color => new THREE.Color(hex);
/** Palette : clair contre foncé partout, jamais rouge contre vert (daltonisme). */
export const MA = {
  carpet: 0x9b2c3c,
  carpetDark: 0x8d2639,
  /** Pli sombre au pied de chaque marche, barre de marche, galon. */
  fold: 0x5f1729,
  rod: 0xe0a733,
  braid: 0xb9822a,
  white: 0xffffff,
  navy: 0x14224d,
  side: 0x3a3150,
  under: 0x4a4266,
  stone: 0xcdbfae,
  slide: 0x2f7fbf,
  slideDark: 0x2a70ab,
  slideRim: 0x9fd0ee,
  gold: 0xffc928,
  wall: 0xf1ede2,
} as const;
const k = Object.fromEntries(Object.entries(MA).map(([n, h]) => [n, C(h)])) as Record<keyof typeof MA, THREE.Color>;

/** Largeur du liseré (m) et épaisseur du tablier. */
export const EDGE_WIDTH = 0.6;
/** Galon doré du tapis (m), à l'intérieur du liseré. */
const BRAID = 0.16;
export const DECK_THICKNESS = 1.5;
const EDGE_UP = 0.06;
const PAINT_UP = 0.05;
const WALL_HEIGHT = 0.9;
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);

export interface RoadGeometry {
  /** Tablier, bas-côtés, marques. */
  terrain: THREE.BufferGeometry;
  /** Tremplins et murets. */
  structures: THREE.BufferGeometry;
}

export function buildRoad(spline: TrackSpline, lay: MarchesLayout): RoadGeometry {
  const L = lay.length;
  const R = MARCHES_ROAD_HALF_WIDTH;
  const W = MARCHES_WALL_HALF_WIDTH;
  const deck = new GeometryBatch();
  const solid = new GeometryBatch();
  const fly = lay.gaps[lay.gaps.length - 1];
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  /** Point de la route : abscisse, latéral, hauteur au-dessus du sol. */
  const at = (s: number, lat: number, up: number): THREE.Vector3 => {
    spline.frameAt(s, p, t, r);
    return new THREE.Vector3(p.x + r.x * lat, p.y + up, p.z + r.z * lat);
  };
  const strip = (b: GeometryBatch, s0: number, s1: number, a0: number, b0: number, a1: number, b1: number, up: number, c: THREE.Color): void => {
    if (b0 - a0 < 1e-4 && b1 - a1 < 1e-4) return;
    b.quad(at(s0, a0, up), at(s1, a1, up), at(s1, b1, up), at(s0, b0, up), c, UP);
  };
  const side = (b: GeometryBatch, s0: number, s1: number, l0: number, l1: number, y0: number, y1: number, sg: number, c: THREE.Color): void => {
    spline.frameAt(s0, p, t, r);
    const face = r.clone().multiplyScalar(sg);
    b.quad(at(s0, l0, y0), at(s1, l1, y0), at(s1, l1, y1), at(s0, l0, y1), c, face);
  };

  const safe = (s: number): boolean => s < lay.voidFrom || s > fly.end;
  // Portions pleines entre deux trous, dans l'ordre du tour (la dernière passe par la ligne).
  const solids = [...lay.gaps, { lip: L }].map((g, i) => [i ? lay.gaps[i - 1].end : 0, g.lip] as const);
  for (const [from, to] of solids) {
    const n = Math.max(1, Math.round(to - from));
    for (let i = 0; i < n; i++) {
      const s0 = from + ((to - from) * i) / n;
      const s1 = from + ((to - from) * (i + 1)) / n;
      const mid = (s0 + s1) / 2;
      // `ground` vaut −1 juste au bord d'un trou : pris à l'intérieur de la portion.
      const h0 = lay.half(s0);
      const h1 = lay.half(s1);
      const w0 = safe(mid) ? lay.ground(Math.min(s0 + 1e-3, L)) : h0;
      const w1 = safe(mid) ? lay.ground(Math.max(0, s1 - 1e-3)) : h1;
      const slide = mid > fly.end && mid < lay.slideEnd;
      const step = Math.floor(mid / 6) % 2 === 0;
      const c = slide ? (step ? k.slide : k.slideDark) : step ? k.carpet : k.carpetDark;
      const dash = Math.floor(mid / 2) % 2 === 0 ? k.white : k.navy;
      const e = EDGE_WIDTH;
      if (mid < 3) {
        // Ligne de départ : damier.
        for (let q = 0; q < 10; q++) {
          const a = -R + e + ((2 * (R - e)) * q) / 10;
          strip(deck, s0, s1, a, a + (2 * (R - e)) / 10, a, a + (2 * (R - e)) / 10, 0.02, (q + i) % 2 === 0 ? k.navy : k.white);
        }
      } else if (slide) strip(deck, s0, s1, -h0 + e, h0 - e, -h1 + e, h1 - e, 0.02, c);
      else {
        // Tapis : galon doré le long du bord et, dans les montées, une barre de marche tous les 3 m. Bandes côte à côte,
        // jamais superposées : rien ne scintille au loin.
        const g = e + BRAID;
        for (const sg of [-1, 1]) strip(deck, s0, s1, sg > 0 ? h0 - g : -h0 + e, sg > 0 ? h0 - e : -h0 + g, sg > 0 ? h1 - g : -h1 + e, sg > 0 ? h1 - e : -h1 + g, 0.02, k.braid);
        const climbs = spline.baseY(mid + 1) - spline.baseY(mid - 1) > 0.03;
        if (climbs && i % 3 === 2) {
          const [u, v] = [s1 - 0.42, s1 - 0.16];
          const w = (s: number): number => h0 + ((h1 - h0) * (s - s0)) / (s1 - s0) - g;
          strip(deck, s0, u, -w(s0), w(s0), -w(u), w(u), 0.02, c);
          strip(deck, u, v, -w(u), w(u), -w(v), w(v), 0.02, k.fold);
          strip(deck, v, s1, -w(v), w(v), -w(s1), w(s1), 0.02, k.rod);
        } else strip(deck, s0, s1, -h0 + g, h0 - g, -h1 + g, h1 - g, 0.02, c);
      }
      for (const sg of [-1, 1] as const) {
        // Liseré clair : bord de la route.
        const lo = (x: number): number => Math.min(sg * x, sg * (x - e));
        const hi = (x: number): number => Math.max(sg * x, sg * (x - e));
        strip(deck, s0, s1, lo(h0), hi(h0), lo(h1), hi(h1), EDGE_UP, dash);
        // Bas-côté des zones sûres, et son propre liseré là où les murets s'arrêtent.
        if (w0 > h0 + 1e-3 || w1 > h1 + 1e-3) {
          const cut = mid > lay.funnelFrom && mid < lay.voidFrom;
          const o0 = Math.max(h0, cut ? w0 - e : w0);
          const o1 = Math.max(h1, cut ? w1 - e : w1);
          strip(deck, s0, s1, Math.min(sg * h0, sg * o0), Math.max(sg * h0, sg * o0), Math.min(sg * h1, sg * o1), Math.max(sg * h1, sg * o1), 0, slide ? k.slideRim : k.stone);
          if (cut) strip(deck, s0, s1, Math.min(sg * o0, sg * w0), Math.max(sg * o0, sg * w0), Math.min(sg * o1, sg * w1), Math.max(sg * o1, sg * w1), EDGE_UP, dash);
        }
        // Tranche sombre : l'épaisseur se voit d'un bras à l'autre.
        side(deck, s0, s1, sg * w0, sg * w1, -DECK_THICKNESS, EDGE_UP, sg, k.side);
        if (safe(mid) && (mid < lay.funnelFrom || mid > fly.end)) {
          const wc = slide ? k.gold : Math.floor(mid / 4) % 2 === 0 ? k.wall : k.navy;
          const x = sg * W;
          // Rebord arrondi : face, chanfrein, dessus, dos.
          side(solid, s0, s1, x, x, -0.1, WALL_HEIGHT * 0.65, -sg, wc);
          solid.quad(at(s0, x, WALL_HEIGHT * 0.65), at(s1, x, WALL_HEIGHT * 0.65), at(s1, x + sg * 0.25, WALL_HEIGHT), at(s0, x + sg * 0.25, WALL_HEIGHT), wc, UP);
          strip(solid, s0, s1, Math.min(x + sg * 0.25, x + sg * 0.6), Math.max(x + sg * 0.25, x + sg * 0.6), Math.min(x + sg * 0.25, x + sg * 0.6), Math.max(x + sg * 0.25, x + sg * 0.6), WALL_HEIGHT, wc);
          side(solid, s0, s1, x + sg * 0.6, x + sg * 0.6, -DECK_THICKNESS, WALL_HEIGHT, sg, wc);
        }
      }
      deck.quad(at(s0, -w0, -DECK_THICKNESS), at(s1, -w1, -DECK_THICKNESS), at(s1, w1, -DECK_THICKNESS), at(s0, w0, -DECK_THICKNESS), k.under, DOWN);
    }
  }

  // Bouts du tablier de part et d'autre de chaque trou, et bande blanche de réception.
  for (const g of lay.gaps) {
    for (const [s, sg] of [[g.lip, 1], [g.end, -1]] as const) {
      const w = sg > 0 || g !== fly ? lay.half(s) : W;
      spline.frameAt(s, p, t, r);
      const face = t.clone().multiplyScalar(sg);
      deck.quad(at(s, -w, -DECK_THICKNESS), at(s, w, -DECK_THICKNESS), at(s, w, 0.02), at(s, -w, 0.02), k.side, face);
    }
    const w = lay.half(g.end);
    const w1 = lay.half(g.end + 1.6);
    strip(deck, g.end, g.end + 1.6, -w, w, -w1, w1, EDGE_UP + 0.02, k.white);
  }

  buildPlank(deck, spline, lay);

  // Tremplins : bandes claires et foncées ; doré pour le vol.
  for (const ramp of spline.ramps) {
    const golden = ramp.info.glide !== undefined;
    const rows = 6;
    const w = ramp.halfWidth;
    for (let i = 0; i < rows; i++) {
      const s0 = ramp.s0 + (ramp.length * i) / rows;
      const s1 = ramp.s0 + (ramp.length * (i + 1)) / rows;
      const y0 = (ramp.height * i) / rows + PAINT_UP;
      const y1 = (ramp.height * (i + 1)) / rows + PAINT_UP;
      const c = golden ? (i % 2 ? k.white : k.gold) : i % 2 ? k.navy : k.white;
      solid.quad(at(s0, -w, y0), at(s1, -w, y1), at(s1, w, y1), at(s0, w, y0), c, UP);
      for (const sg of [-1, 1] as const) {
        spline.frameAt(s0, p, t, r);
        const face = r.clone().multiplyScalar(sg);
        solid.quad(at(s0, sg * w, 0), at(s1, sg * w, 0), at(s1, sg * w, y1), at(s0, sg * w, y0), golden ? k.gold : k.navy, face);
      }
    }
    const end = ramp.s0 + ramp.length;
    spline.frameAt(end, p, t, r);
    const face = t.clone();
    solid.quad(at(end, -w, 0), at(end, w, 0), at(end, w, ramp.height + PAINT_UP), at(end, -w, ramp.height + PAINT_UP), k.navy, face);
  }

  // Marques peintes : polygones en (m le long, m à droite).
  const paint = (s: number, pts: ReadonlyArray<readonly [number, number]>, c: THREE.Color): void => {
    const q = pts.map(([d, lat]) => at(s + d, lat, PAINT_UP));
    for (let i = 2; i < q.length; i++) deck.tri(q[0], q[i - 1], q[i], c, UP);
  };
  /** Chevron vers l'avant, sur toute la largeur utile. */
  const ahead = (s: number, w: number, c: THREE.Color): void => {
    for (const sg of [-1, 1]) paint(s, [[2.6, 0], [4.2, 0], [1.6, sg * w], [0, sg * w]], c);
  };
  /** Chevron vers le côté du virage, étiré dans le sens de la route pour rester lisible de loin. */
  const aside = (s: number, dir: 1 | -1, w: number): void => {
    for (const x of [-0.45, 0.55]) {
      const tip = dir * w * (x + 0.61) * 0.86;
      const tail = dir * w * (x - 0.29) * 0.86;
      const thick = dir * w * 0.36;
      paint(s, [[0, tail], [0, tail - thick], [3.5, tip - thick], [3.5, tip]], k.white);
      paint(s, [[7, tail], [7, tail - thick], [3.5, tip - thick], [3.5, tip]], k.white);
    }
  };
  for (const g of lay.gaps) {
    const c = g === fly ? k.gold : k.white;
    for (const d of [30, 23, 16, 9]) if (g !== fly || d < 20) ahead(g.foot - d, lay.half(g.foot - d) - 1.4, c);
  }
  // Jamais dans le virage précédent ni sur un trou : dans un enchaînement, chaque flèche annonce un seul virage.
  lay.turns.forEach((v, i) => {
    for (const d of [27, 16]) {
      const s = v.from - d;
      const clear = i === 0 || s > lay.turns[i - 1].to + 1;
      if (clear && !lay.gaps.some((g) => s < g.end + 2 && s + 7 > g.foot)) aside(s, v.side, lay.half(s) - 1.6);
    }
  });
  // Entrée de la planche : flèche dorée au bord, vers le vide.
  const enter = lay.sAt([PLANK.x, PLANK.from]);
  const rim = lay.half(enter) - EDGE_WIDTH;
  paint(enter, [[-1.3, rim - 1.6], [1.3, rim - 1.6], [0, rim]], k.gold);
  return { terrain: deck.build(), structures: solid.build() };
}
