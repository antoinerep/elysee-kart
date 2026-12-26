/**
 * Saint-Quentin : façades relevées (enduits jaunes et ocre, brique rouge et brune, pierre claire, bandes, ardoise). Une
 * maison = une suite de travées ; les familles (`LOTS`) tirent des variantes, jamais deux voisines pareilles.
 */
import * as THREE from 'three';
import { Face, PAL, UP, windowAt, type Skin } from '../caventou/kit';
import type { Lot } from './ville';

export const TEINTE = {
  jaune: 0xf0d58c,
  orange: 0xd9943a,
  pierre: 0xe2d8c0,
  pierreUsee: 0xcbbf9f,
  blanc: 0xf4f1e8,
  beige: 0xdcc9a0,
  ocre: 0xd8b984,
  rose: 0xd9b59a,
  gris: 0xb0ada4,
  brique: 0xa04a38,
  briqueVive: 0xb2402f,
  briqueOrange: 0xc26a45,
  briqueBrune: 0x7d5643,
  ardoise: 0x4b525e,
  ardoiseClaire: 0x5f6773,
  bordeaux: 0x7d2f35,
  bois: 0x9a5a2c,
  fer: 0x2c2f34,
} as const;

/** Une travée du rez-de-chaussée : fenêtre, porte, garage, vitrine, mur plein. */
type Bay = 'f' | 'p' | 'g' | 'v' | 'm';

export interface Maison {
  w: number;
  depth?: number;
  /** Travées du rez-de-chaussée ; les étages répètent les fenêtres au-dessus. */
  bays: readonly Bay[];
  floors: number;
  /** Hauteurs du rez-de-chaussée et des étages. */
  h0?: number;
  h?: number;
  wall: number;
  skin?: Skin;
  /** Enduit du rez-de-chaussée, s'il diffère. */
  ground?: number;
  plinth?: number;
  trim?: number;
  /** Linteaux en arc. */
  rise?: number;
  /** Encadrements complets. */
  jambs?: boolean;
  /** Chaînes d'angle. */
  quoins?: boolean;
  /** Bandes horizontales. */
  stripes?: number;
  /** Bandeaux entre les niveaux et corniche. */
  band?: number | null;
  roof: 'slate' | 'mansard' | 'flat' | 'gable';
  tile?: number;
  dormers?: number;
  /** Lucarnes pointues. */
  pointed?: boolean;
  chimney?: boolean;
  shutters?: number;
  door?: number;
  garage?: number;
  shop?: number;
  frame?: number;
  /** Garde-corps noirs aux fenêtres de l'étage. */
  rails?: boolean;
  /** Grand balcon noir au premier étage. */
  balcony?: boolean;
  /** Panneaux orange sous les fenêtres de l'étage. */
  panels?: number;
}

const dim = (c: number, k = 0.86): number => new THREE.Color(c).multiplyScalar(k).getHex();

/** Garde-corps de fer : une plaque de barreaux, vue de la rue. */
export function railing(f: Face, u0: number, u1: number, y0: number, y1: number, w: number, step = 0.5): void {
  f.rect(u0, u1, y1 - 0.06, y1, w, TEINTE.fer);
  f.rect(u0, u1, y0, y0 + 0.05, w, TEINTE.fer);
  for (let u = u0; u < u1; u += step) f.rect(u, u + 0.05, y0, y1, w, TEINTE.fer);
}

/** Toit posé derrière la façade : renvoie la hauteur du faîte. */
export function roof(f: Face, w: number, d: number, H: number, kind: Maison['roof'], tile: number, side: number, skin: Skin): number {
  const m = f.mass;
  const [L, R] = [f.side(0, -1), f.side(w, 1)];
  const sides = (pts: readonly (readonly [number, number])[]): void => {
    for (const S of [L, R]) S.shape(pts, 0, side, skin);
  };
  if (kind === 'flat') {
    sides([[0, 0], [d, 0], [d, H + 0.35], [0, H + 0.35]]);
    f.block(0, w, H, H + 0.35, -0.3, 0.12, dim(side, 1.1));
    m.poly([f.p(0, H + 0.1), f.p(w, H + 0.1), f.p(w, H + 0.1, -d), f.p(0, H + 0.1, -d)], PAL.darkGrey, UP);
    return H + 0.4;
  }
  if (kind === 'gable') {
    const G = Math.min(3.6, w * 0.52);
    sides([[0, 0], [d, 0], [d, H], [0, H]]);
    for (const [u, n] of [[0, f.t.clone().negate()], [w, f.t.clone()]] as const) m.poly([f.p(u, H - 0.1, 0.35), f.p(u, H - 0.1, -d), f.p(w / 2, H + G, -d), f.p(w / 2, H + G, 0.35)], tile, n.add(UP), 'tile');
    return H + G;
  }
  if (kind === 'mansard') {
    const h2 = H + 2.2;
    const peak = h2 + 0.8;
    m.poly([f.p(0, H, 0.05), f.p(w, H, 0.05), f.p(w, h2, -0.8), f.p(0, h2, -0.8)], tile, f.n, 'tile');
    m.poly([f.p(0, h2, -0.8), f.p(w, h2, -0.8), f.p(w, peak, -d / 2), f.p(0, peak, -d / 2)], dim(tile, 1.15), UP);
    m.poly([f.p(0, peak, -d / 2), f.p(w, peak, -d / 2), f.p(w, H, -d), f.p(0, H, -d)], tile, UP);
    sides([[0, 0], [d, 0], [d, H], [d / 2, peak], [0.8, h2], [0, H]]);
    return peak;
  }
  const peak = H + Math.min(3.1, d * 0.34);
  m.poly([f.p(0, H, 0.3), f.p(w, H, 0.3), f.p(w, peak, -d / 2), f.p(0, peak, -d / 2)], tile, UP, 'tile');
  m.poly([f.p(0, peak, -d / 2), f.p(w, peak, -d / 2), f.p(w, H, -d), f.p(0, H, -d)], tile, UP, 'tile');
  sides([[0, 0], [d, 0], [d, H], [d / 2, peak], [0, H]]);
  return peak;
}

export function chimneyAt(f: Face, u: number, back: number, y0: number, y1: number, color: number = TEINTE.brique): void {
  f.block(u, u + 0.9, y0, y1, -back - 0.6, -back, color, 'brick', true);
  f.block(u + 0.14, u + 0.76, y1, y1 + 0.42, -back - 0.45, -back - 0.15, TEINTE.briqueOrange, 'none', true);
}

export function maison(f: Face, s: Maison): void {
  const { w, floors, wall } = s;
  const d = s.depth ?? 9;
  const h0 = s.h0 ?? 3.2;
  const h = s.h ?? 2.9;
  const H = h0 + h * (floors - 1) + 0.2;
  const skin = s.skin ?? 'none';
  const trim = s.trim ?? TEINTE.blanc;
  const side = dim(wall);
  const top = s.roof === 'gable' ? H + Math.min(3.6, w * 0.52) : H;
  f.rect(0, w, s.ground !== undefined ? h0 : 0, H, 0, wall, skin);
  if (s.ground !== undefined) f.rect(0, w, 0, h0, 0, s.ground, skin === 'brick' && s.ground !== TEINTE.blanc ? 'brick' : 'none');
  if (s.roof === 'gable') {
    f.shape([[0, H], [w, H], [w / 2, top]], 0, wall, skin);
    windowAt(f, w / 2 - 0.45, H + 0.35, 0.9, 1.15, { trim: [trim, trim], jambs: true });
  }
  new Face(f.mass, f.p(0, 0, -d), f.t, f.n.clone().negate()).rect(0, w, 0, H, 0, side);
  if (s.stripes !== undefined) for (let y = 0.95; y < H - 0.25; y += 0.62) f.rect(0, w, y, y + 0.24, 0.015, s.stripes);
  f.block(0, w, 0, 0.55, 0, 0.05, s.plinth ?? PAL.grey);
  if (s.quoins) for (let k = 0; 0.6 + k * 0.62 < H - 0.5; k++) for (const a of [0, 1]) {
    const q = k % 2 ? 0.55 : 0.34;
    f.rect(a ? w - q : 0, a ? w : q, 0.6 + k * 0.62, 1.1 + k * 0.62, 0.02, trim);
  }
  if (s.band !== null) for (let k = 1; k < floors; k++) f.rect(0, w, h0 + (k - 1) * h - 0.12, h0 + (k - 1) * h + 0.12, 0.06, s.band ?? trim);
  if (s.roof !== 'gable') f.block(0, w, H - 0.26, H, 0, 0.3, s.band ?? trim);

  const n = s.bays.length;
  const b = w / n;
  s.bays.forEach((bay, i) => {
    const c = b * (i + 0.5);
    const ww = Math.min(1.1, b * 0.6);
    const o = { trim: [trim, trim] as const, rise: s.rise ?? 0, jambs: s.jambs, frame: s.frame };
    if (bay === 'f') windowAt(f, c - ww / 2, 1, ww, h0 - 1.6, { ...o, shutter: s.shutters && (i + floors) % 3 === 0 ? 0.6 : 0 });
    else if (bay === 'p') {
      const dw = Math.min(1.05, b * 0.7);
      f.rect(c - dw / 2 - 0.14, c + dw / 2 + 0.14, 0, 2.75, 0.03, trim);
      f.rect(c - dw / 2, c + dw / 2, 0.12, 2.15, 0.05, s.door ?? 0x3a4148);
      f.rect(c - dw / 2, c + dw / 2, 2.22, 2.62, 0.05, PAL.glass);
      f.block(c - dw / 2 - 0.1, c + dw / 2 + 0.1, 0, 0.12, 0, 0.35, PAL.stone);
    } else if (bay === 'g') {
      const gw = Math.min(2.7, b * 0.88);
      f.rect(c - gw / 2 - 0.16, c + gw / 2 + 0.16, 0, 2.66, 0.03, trim);
      f.rect(c - gw / 2, c + gw / 2, 0, 2.45, 0.05, s.garage ?? TEINTE.bois);
      for (let y = 0.8; y < 2.4; y += 0.8) f.rect(c - gw / 2, c + gw / 2, y, y + 0.05, 0.06, dim(s.garage ?? TEINTE.bois, 0.7));
    } else if (bay === 'v') {
      f.rect(c - b / 2 + 0.12, c + b / 2 - 0.12, 0.5, 2.5, 0.05, 0x3e4a52);
      f.rect(c - b / 2 + 0.3, c + b / 2 - 0.3, 0.62, 2.36, 0.06, 0xa9bcc0);
      f.rect(c - 0.04, c + 0.04, 0.5, 2.5, 0.07, 0x3e4a52);
    }
    for (let k = 1; k < floors; k++) {
      if (bay === 'm') continue;
      const y = h0 + (k - 1) * h + 0.55;
      const hh = h - 1.15;
      windowAt(f, c - ww / 2, y, ww, hh, { ...o, sill: s.rails ? null : undefined, shutter: s.shutters && (i + k) % 3 === 1 ? s.shutters : 0 });
      if (s.panels) f.rect(c - b * 0.42, c + b * 0.42, y - 0.62, y - 0.2, 0.03, s.panels);
      if (s.rails) railing(f, c - ww / 2 - 0.08, c + ww / 2 + 0.08, y - 0.02, y + 0.7, 0.2);
    }
  });
  if (s.shop !== undefined) {
    f.block(0.1, w - 0.1, 2.62, 3.12, 0, 0.35, s.shop);
    // auvent de toile, sans texte
    f.mass.poly([f.p(0.3, 2.6, 0.3), f.p(w - 0.3, 2.6, 0.3), f.p(w - 0.3, 2.2, 1.1), f.p(0.3, 2.2, 1.1)], dim(s.shop, 1.35), UP);
  }
  if (s.balcony) {
    f.block(b * 0.2, w - b * 0.2, h0 - 0.02, h0 + 0.14, 0, 0.85, trim);
    railing(f, b * 0.2, w - b * 0.2, h0 + 0.14, h0 + 1.05, 0.83, 0.6);
  }
  const tile = s.tile ?? TEINTE.ardoise;
  const peak = roof(f, w, d, H, s.roof, tile, side, skin);
  if (s.dormers && s.roof !== 'flat' && s.roof !== 'gable') {
    for (let k = 0; k < s.dormers; k++) {
      const c = (w * (k + 0.5)) / s.dormers;
      const [y0, y1] = [H + 0.25, H + 1.75];
      f.block(c - 0.65, c + 0.65, y0, y1, -1.7, -0.15, s.pointed ? wall : PAL.white, s.pointed ? skin : 'none');
      f.rect(c - 0.42, c + 0.42, y0 + 0.2, y1 - 0.2, -0.13, PAL.glass);
      if (s.pointed) {
        f.shape([[c - 0.75, y1], [c + 0.75, y1], [c, y1 + 1.15]], -0.13, wall, skin);
        for (const e of [-1, 1]) f.mass.poly([f.p(c + e * 0.85, y1 - 0.08, 0), f.p(c, y1 + 1.2, 0), f.p(c, y1 + 1.2, -2), f.p(c + e * 0.85, y1 - 0.08, -1.8)], tile, f.t.clone().multiplyScalar(e).add(UP));
      } else f.block(c - 0.8, c + 0.8, y1, y1 + 0.14, -1.8, 0, tile);
    }
  }
  if (s.chimney !== false && s.roof !== 'flat') chimneyAt(f, w - 1.1, d * 0.45, peak - 1, peak + 1, skin === 'brick' ? side : TEINTE.brique);
}

/** Mur de clôture de brique à chaperon. */
export function brickWall(f: Face, w: number, h: number, color: number = TEINTE.brique, skin: Skin = 'brick'): void {
  f.block(0, w, 0, h, -0.28, 0, color, skin, true);
  f.block(-0.02, w + 0.02, h, h + 0.12, -0.36, 0.08, PAL.stone, 'none', true);
}

type Rand = () => number;
const pick = <T>(r: Rand, a: readonly T[]): T => a[Math.floor(r() * a.length)];
const bays = (r: Rand, w: number, door = true): Bay[] => {
  const n = Math.max(2, Math.round(w / 2.05));
  const out: Bay[] = new Array<Bay>(n).fill('f');
  if (door) out[pick(r, [0, n - 1, Math.floor(n / 2)])] = 'p';
  return out;
};
const DOORS = [0x5b3b2a, 0x2f3a3f, 0x24472f, 0xe9e6dd, 0x39424c, 0x7a2f2a];

/** Une famille : largeur imposée ou tirée, puis dessin. */
type Family = (r: Rand, w: number | null) => Lot;
const family = (lo: number, hi: number, spec: (r: Rand, w: number) => Omit<Maison, 'w'>): Family => (r, fixed) => {
  const w = fixed ?? lo + r() * (hi - lo);
  const s = spec(r, w);
  return { w, depth: s.depth ?? 9, build: (f) => maison(f, { ...s, w }) };
};

export const LOTS = {
  /** Brique rouge à bandeaux et linteaux clairs. */
  rouge: family(5, 7.4, (r, w) => ({ bays: bays(r, w), floors: 2, h: 2.8 + r() * 0.3, wall: pick(r, [TEINTE.brique, TEINTE.briqueVive, 0x8c4334]), skin: 'brick', trim: pick(r, [TEINTE.blanc, TEINTE.pierre]), rise: r() < 0.5 ? 0.18 : 0, roof: r() < 0.35 ? 'mansard' : 'slate', dormers: r() < 0.6 ? 1 : 0, door: pick(r, DOORS), shutters: r() < 0.4 ? 0.5 : 0 })),
  /** Brique brune à lucarnes pointues. */
  brune: family(6, 9, (r, w) => ({ bays: bays(r, w), floors: 2, wall: pick(r, [TEINTE.briqueBrune, 0x86604c, 0x74503f]), skin: 'brick', trim: pick(r, [0xb39a7c, TEINTE.pierre]), roof: 'slate', dormers: Math.round(w / 3.4), pointed: r() < 0.7, door: 0x33302e, frame: 0x3b3f45, shutters: 0.7 })),
  /** Enduit ocre, beige ou rosé, encadrements de pierre. */
  enduit: family(5.6, 8.6, (r, w) => ({ bays: bays(r, w), floors: r() < 0.25 ? 3 : 2, wall: pick(r, [TEINTE.beige, TEINTE.ocre, TEINTE.rose, 0xe6d9bd, 0xcfc0a2]), trim: pick(r, [TEINTE.blanc, TEINTE.pierre, 0xc9a27c]), jambs: r() < 0.6, plinth: pick(r, [0xb79a72, 0x9c958a]), roof: r() < 0.25 ? 'mansard' : 'slate', dormers: r() < 0.5 ? 1 : 0, door: pick(r, DOORS), shutters: r() < 0.5 ? 1 : 0 })),
  /** Pierre claire, trois niveaux, garde-corps noirs, combles. */
  pierre: family(7, 10.5, (r, w) => ({ bays: bays(r, w), floors: 3, h0: 3.6, h: 3, wall: pick(r, [TEINTE.pierre, TEINTE.pierreUsee, 0xd8cdb2]), trim: TEINTE.blanc, jambs: true, quoins: r() < 0.5, roof: 'mansard', dormers: Math.round(w / 3.2), rails: true, balcony: r() < 0.35, door: 0x4a3524 })),
  /** Brique et pierre à combles. */
  mixte: family(6.4, 9, (r, w) => ({ bays: bays(r, w), floors: 3, h: 2.8, wall: pick(r, [TEINTE.brique, 0xb06a52, TEINTE.briqueBrune]), skin: 'brick', ground: TEINTE.pierre, trim: TEINTE.pierre, jambs: true, quoins: true, roof: 'mansard', dormers: Math.round(w / 3.2), door: pick(r, DOORS) })),
  /** Commerce bas à auvent, étages crème. */
  boutique: family(6, 9, (r, w) => ({ bays: ((): Bay[] => { const b: Bay[] = new Array<Bay>(Math.max(2, Math.round(w / 2.4))).fill('v'); b[0] = 'p'; return b; })(), floors: r() < 0.4 ? 3 : 2, wall: pick(r, [0xe9dfc8, TEINTE.blanc, 0xb06a52, TEINTE.beige]), trim: TEINTE.blanc, shop: pick(r, [TEINTE.bordeaux, 0x2f5d50, 0x35506e, 0x8a6a2c, 0x5c4a66]), roof: r() < 0.5 ? 'mansard' : 'slate', dormers: 1 })),
  /** Maison basse de brique brune à grands combles, chaînes et bandeaux clairs. */
  basse: family(6, 8.4, (r, w) => ({ bays: bays(r, w), floors: 1, h0: 3.5, wall: pick(r, [0x7a4d40, 0x6f4639, TEINTE.briqueBrune]), skin: 'brick', trim: TEINTE.blanc, jambs: true, quoins: true, stripes: undefined, roof: 'mansard', dormers: Math.round(w / 3), garage: 0xe4ddcc, frame: TEINTE.blanc, shutters: 1 })),
  /** Bandes de brique rouge et d'enduit blanc, pignon sur rue. */
  bandes: family(4.8, 6.2, (r, w) => ({ bays: bays(r, w), floors: 2, h: 2.7, wall: pick(r, [TEINTE.briqueVive, 0xa94a38, 0xbb5a40]), skin: 'brick', stripes: TEINTE.blanc, trim: TEINTE.blanc, roof: r() < 0.65 ? 'gable' : 'slate', tile: pick(r, [0x8a4a34, TEINTE.ardoise]), dormers: 1, door: pick(r, DOORS) })),
  /** Façade de brique ornée, linteaux en arc et chaînes. */
  ornee: family(6.4, 8.6, (r, w) => ({ bays: bays(r, w), floors: 2, h0: 3.5, h: 3.1, wall: pick(r, [0x9b4c3b, 0xa85a42, 0x8c4334]), skin: 'brick', trim: pick(r, [0xe8d9b8, TEINTE.blanc]), rise: 0.26, jambs: true, quoins: true, roof: r() < 0.4 ? 'gable' : 'mansard', dormers: 1, door: 0xcfd3cf, rails: r() < 0.5 })),
  /** Brique avec grande porte de garage en bois. */
  garage: family(5.4, 7.2, (r) => ({ bays: r() < 0.5 ? ['g', 'p'] : ['p', 'g'], floors: 2, h0: 3.1, h: 2.7, wall: pick(r, [TEINTE.briqueVive, 0xa5523e, 0x8f4636]), skin: 'brick', trim: pick(r, [0xc9b79a, TEINTE.blanc]), band: 0x4a4c50, roof: 'slate', garage: pick(r, [TEINTE.bois, 0x85491f, 0xd8d5cc]), door: 0x54585c })),
  /** Immeuble crème à grandes vitres dépolies. */
  depoli: family(8, 11, (_r, w) => ({ bays: new Array<Bay>(Math.round(w / 2.7)).fill('v'), floors: 3, h0: 3.5, wall: 0xeadfc6, trim: 0xf6f1e4, band: 0xf6f1e4, roof: 'flat', rails: true })),
  /** Maison étroite et haute, enduit gris aveugle. */
  grise: family(6, 8, (r) => ({ bays: ['m', 'f', 'm'], floors: 3, h: 2.6, wall: pick(r, [TEINTE.gris, 0xa7a59d]), trim: 0x8f8d86, band: null, roof: 'slate', shutters: 0 })),
  /** Résidence neuve : pignons blancs pointus, brique rouge entre deux. */
  residence: ((r, fixed) => {
    const w = fixed ?? 6.4;
    const white = r() < 0.55;
    return { w, depth: 10, build: (f) => maison(f, { w, depth: 10, bays: ['f', 'f', 'f'], floors: 4, h0: 3, h: 2.7, wall: white ? 0xf2f1ec : TEINTE.briqueOrange, skin: white ? 'none' : 'brick', trim: white ? 0xd8d8d2 : TEINTE.blanc, band: null, roof: 'gable', tile: TEINTE.ardoiseClaire, rails: true, chimney: false, frame: 0x4b525e }) };
  }) as Family,
} as const;
export type LotName = keyof typeof LOTS;

/** Tirage sans deux maisons de suite identiques : ni la famille quand c'est possible, ni la teinte. */
export function street(r: Rand, names: readonly LotName[]): (w: number | null) => Lot {
  let last = -1;
  return (w) => {
    if (w !== null && last >= 0) return LOTS[names[last]](r, w);
    let k = Math.floor(r() * names.length);
    if (k === last && names.length > 1 && r() < 0.8) k = (k + 1) % names.length;
    last = k;
    return LOTS[names[k]](r, null);
  };
}

/** Maison lointaine : volume, toit, deux rangs de baies (≈ 24 triangles). */
export function farHouse(f: Face, w: number, d: number, r: Rand): void {
  const wall = pick(r, [TEINTE.brique, TEINTE.briqueBrune, TEINTE.beige, TEINTE.pierre, 0x9c5746, 0xe3dccb, TEINTE.rose, 0x8c4334]);
  const brick = wall === TEINTE.brique || wall === TEINTE.briqueBrune || wall === 0x9c5746 || wall === 0x8c4334;
  const H = 5.8 + r() * 2.6;
  const back = new Face(f.mass, f.p(0, 0, -d), f.t, f.n.clone().negate());
  f.rect(0, w, 0, H, 0, wall, brick ? 'brick' : 'none');
  back.rect(0, w, 0, H, 0, dim(wall));
  roof(f, w, d, H, 'slate', pick(r, [TEINTE.ardoise, TEINTE.ardoiseClaire, 0x6b4238, 0x565d68]), dim(wall), brick ? 'brick' : 'none');
  const n = Math.max(2, Math.round(w / 2.6));
  for (let i = 0; i < n; i++) for (const y of [1, 3.9]) {
    const c = (w * (i + 0.5)) / n;
    f.rect(c - 0.6, c + 0.6, y, y + 1.6, 0.03, y === 1 && i === 0 ? 0x4c3a30 : PAL.glass);
  }
}
