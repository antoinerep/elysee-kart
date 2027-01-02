/**
 * Sainte-Foy-lès-Lyon : outils du relevé façade par façade. Chaque mur, portail, maison, arbre, poteau et panneau de
 * `releve.ts` est posé ici, à son abscisse relevée (`lieu`), à droite (1) ou à gauche (-1) du sens de la course.
 */
import * as THREE from 'three';
import { Face, UP, type Skin } from '../caventou/kit';
import { sAt, turn, type P2 } from './layout';
import { type Bourg } from './bourg';
import { balcon, C, cheminee, pignons, toit } from './maisons';
import { degage, ouvertures } from './carrefours';

/**
 * Mètre du relevé → abscisse du circuit (m). Trois relevés bout à bout : 0-350, la rue du départ ; 610-790, la rue droite
 * (traversée du domaine et du terrain non relevée, posée dans son propre repère) ; 881 et au-delà, la grande rue et le retour.
 */
const LIEUX: readonly (readonly [number, number])[] = (() => {
  const [droite, rue] = [sAt(turn('ecole')) - 5, sAt(turn('primeur')) - 1114.5];
  return [
    [0, -2], [14, 13], [336, 366], [350, 381], [610, droite + 15.1], [790, droite + 213.1], [881, 1083.9 + rue], [896, 1100 + rue], [910, 1116 + rue], [924, 1125 + rue], [980, 1178 + rue],
    [1036, 1233 + rue], [1064, 1257 + rue], [1176, 1390 + rue], [1288, 1508 + rue], [1302, 1515 + rue], [1437, 1660 + rue],
  ];
})();
export function lieu(m: number): number {
  let i = 0;
  while (i < LIEUX.length - 2 && m > LIEUX[i + 1][0]) i++;
  const [[a, b], [c, d]] = [LIEUX[i], LIEUX[i + 1]];
  return b + ((m - a) * (d - b)) / (c - a);
}

export type Cote = 1 | -1;
/** Écart à l'axe du nu des clôtures (m). */
export const LIGNE = 7.1;
const shade = (c: number, k: number): number => new THREE.Color(c).multiplyScalar(k).getHex();
const hash = (a: number, b: number): number => {
  const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/** Bande continue le long de la rue, de `s0` à `s1` : face (et dessus) entre deux hauteurs, `l0` devant, `l1` derrière. */
export function ruban(t: Bourg, c: Cote, s0: number, s1: number, l0: number, l1: number, y0: number, y1: number, color: number, skin: Skin = 'none', top = true, step = 7.5): void {
  const n = Math.max(1, Math.ceil((s1 - s0) / step));
  for (let i = 0; i < n; i++) {
    const [a, b] = [s0 + ((s1 - s0) * i) / n, s0 + ((s1 - s0) * (i + 1)) / n];
    const P = (s: number, l: number, y: number): THREE.Vector3 => t.atY(s, c * l, y);
    const out = t.atY(a, 0, 0).sub(t.atY(a, c, 0));
    t.mass.poly([P(a, l0, y0), P(b, l0, y0), P(b, l0, y1), P(a, l0, y1)], color, out, skin);
    if (top) t.mass.poly([P(a, l0, y1), P(b, l0, y1), P(b, l1, y1), P(a, l1, y1)], color, UP, skin);
  }
  // bouts : vus dans l'axe de la rue
  for (const [s, k] of [[s0, -1], [s1, 1]] as const) {
    const dir = t.atY(s + 1.5, 0, 0).sub(t.atY(s - 1.5, 0, 0)).setY(0).multiplyScalar(k);
    t.mass.poly([t.atY(s, c * l0, y0), t.atY(s, c * l1, y0), t.atY(s, c * l1, y1), t.atY(s, c * l0, y1)], color, dir, skin);
  }
}

/** Chaperon de tuiles à deux pentes. */
function chaperon(t: Bourg, c: Cote, s0: number, s1: number, y: number, color: number, l = LIGNE): void {
  const n = Math.max(1, Math.ceil((s1 - s0) / 7.5));
  for (let i = 0; i < n; i++) {
    const [a, b] = [s0 + ((s1 - s0) * i) / n, s0 + ((s1 - s0) * (i + 1)) / n];
    for (const q of [-0.18, 0.52]) t.mass.poly([t.atY(a, c * (l + q), y), t.atY(b, c * (l + q), y), t.atY(b, c * (l + 0.17), y + 0.24), t.atY(a, c * (l + 0.17), y + 0.24)], color, UP, 'tile');
  }
}

/** Masse de lierre : sommet et ventre irréguliers, de `y0` à environ `y1`. */
export function lierre(t: Bourg, c: Cote, s0: number, s1: number, y0: number, y1: number, color: number, l = LIGNE, thick = 0.9, step = 1.9): void {
  const n = Math.max(2, Math.round((s1 - s0) / step));
  const at = (i: number): { s: number; h: number; b: number; y: number } => ({
    s: s0 + ((s1 - s0) * i) / n,
    h: y1 - (i === 0 || i === n ? (y1 - y0) * 0.45 : (y1 - y0) * 0.3 * hash(i, s0)),
    b: 0.06 + 0.17 * hash(i + 3, s0),
    y: y0 + (y0 > 0.3 ? (y1 - y0) * 0.35 * hash(i + 9, s0) : 0),
  });
  const out = t.atY(s0, 0, 0).sub(t.atY(s0, c, 0));
  for (let i = 0; i < n; i++) {
    const [p, q] = [at(i), at(i + 1)];
    const k = shade(color, [1, 1.14, 0.88][i % 3]);
    const mid = (v: typeof p): number => v.y + (v.h - v.y) * 0.62;
    t.mass.poly([t.atY(p.s, c * (l - 0.02), p.y), t.atY(q.s, c * (l - 0.02), q.y), t.atY(q.s, c * (l - q.b), mid(q)), t.atY(p.s, c * (l - p.b), mid(p))], k, out, 'rough');
    t.mass.poly([t.atY(p.s, c * (l - p.b), mid(p)), t.atY(q.s, c * (l - q.b), mid(q)), t.atY(q.s, c * (l + thick), q.h), t.atY(p.s, c * (l + thick), p.h)], shade(k, 1.12), out.clone().normalize().add(UP), 'rough');
  }
}

export interface Mur {
  c: Cote;
  a: number;
  b: number;
  /** Hauteur et couleur du mur ; `h` = 0 : pas de mur. */
  h: number;
  col: number;
  skin?: Skin;
  /** Soubassement : hauteur, couleur, motif. */
  base?: readonly [number, number, Skin?];
  /** Bande haute (rangs de galets…). */
  bande?: readonly [number, number, Skin?];
  cap?: 'tuiles' | 'plat' | 'mousse';
  capc?: number;
  /** Ce qui surmonte le mur. */
  haut?: 'lisses' | 'lisse' | 'barreaux' | 'panneaux' | 'lames' | 'brande' | 'grillage' | 'piquets';
  hh?: number;
  hc?: number;
  /** Piliers : écartement, hauteur, couleur. */
  pil?: readonly [number, number, number];
  /** Haie derrière : hauteur, couleur. */
  haie?: readonly [number, number];
  /** Lierre : bas, haut, couleur. */
  lierre?: readonly [number, number, number?];
  /** Sarments de vigne vierge. */
  vigne?: number;
}

export interface Portail {
  c: Cote;
  m: number;
  /** Largeur (m, piliers compris), hauteur. */
  w: number;
  h: number;
  kind: 'plein' | 'barreaux' | 'vague' | 'gendarme' | 'lames' | 'arc' | 'bois' | 'porte' | 'vide';
  col: number;
  pil?: readonly [number, number];
  /** Auvent de tuiles ou linteau de bois au-dessus. */
  auvent?: number;
  linteau?: number;
}

type Trou = readonly [number, number];
/** Retire des intervalles à un intervalle. */
export function reste(a: number, b: number, trous: readonly Trou[]): [number, number][] {
  let out: [number, number][] = [[a, b]];
  for (const [p, q] of trous) out = out.flatMap(([x, y]): [number, number][] => (q <= x || p >= y ? [[x, y]] : ([[x, p], [q, y]] as [number, number][]).filter(([u, v]) => v - u > 0.25)));
  return out;
}

export interface Pose {
  trous: Record<'1' | '-1', Trou[]>;
  couvert: Record<'1' | '-1', Trou[]>;
}
export function pose(t: Bourg, portails: readonly Portail[]): Pose {
  const trous = { '1': ouvertures(t, 1), '-1': ouvertures(t, -1) };
  const couvert: Pose['couvert'] = { '1': [], '-1': [] };
  for (const p of portails) {
    const s = lieu(p.m);
    for (const l of [trous, couvert]) l[`${p.c}`].push([s - p.w / 2, s + p.w / 2]);
  }
  return { trous, couvert };
}

export function mur(t: Bourg, q: Mur, o: Pose): void {
  const key = `${q.c}` as const;
  const [s0, s1] = [lieu(q.a), lieu(q.b)];
  o.couvert[key].push([s0, s1]);
  const { c, h, col } = q;
  const L = LIGNE;
  for (const [a, b] of reste(s0, s1, o.trous[key])) {
    if (q.haie) {
      const [hh, hc] = q.haie;
      const back = h > 0 ? 0.32 : 0;
      for (let s = a, k = 0; s < b - 0.05; s += 6, k++) ruban(t, c, s, Math.min(b, s + 6), L + back, L + back + 1.1, h > 0.4 ? h * 0.6 : 0, hh + 0.12 * hash(k, a), k % 2 ? hc : shade(hc, 1.1), 'rough');
    }
    if (h > 0) {
      const b0 = q.base?.[0] ?? 0;
      const b1 = h - (q.bande?.[0] ?? 0);
      if (q.base) ruban(t, c, a, b, L - 0.04, L + 0.3, -0.1, b0, q.base[1], q.base[2] ?? 'rough');
      ruban(t, c, a, b, L, L + 0.3, b0 ? b0 : -0.1, b1, col, q.skin ?? 'rough', !q.bande && !q.cap);
      if (q.bande) ruban(t, c, a, b, L - 0.02, L + 0.3, b1, h, q.bande[1], q.bande[2] ?? 'rubble');
      if (q.cap === 'tuiles') chaperon(t, c, a, b, h - 0.03, q.capc ?? C.tile3);
      else if (q.cap) ruban(t, c, a, b, L - 0.07, L + 0.36, h, h + (q.cap === 'mousse' ? 0.16 : 0.09), q.capc ?? shade(col, 1.12), q.cap === 'mousse' ? 'rough' : 'none');
    }
    if (q.haut) {
      const top = h + (q.hh ?? 0.5);
      const hc = q.hc ?? C.green;
      if (q.haut === 'lisses' || q.haut === 'lisse')
        for (const y of q.haut === 'lisses' ? [h + 0.22, top] : [top]) ruban(t, c, a, b, L + 0.1, L + 0.16, y - 0.06, y, hc);
      else if (q.haut === 'panneaux') ruban(t, c, a, b, L + 0.08, L + 0.14, h + 0.04, top, hc);
      else if (q.haut === 'grillage') for (let y = h + 0.1; y < top + 0.02; y += 0.2) ruban(t, c, a, b, L + 0.16, L + 0.17, y - 0.022, y, hc, 'none', false);
      else if (q.haut === 'brande') ruban(t, c, a, b, L + 0.16, L + 0.2, h, top, hc, 'rough');
      const gap = { lisses: 2.6, lisse: 2.6, panneaux: 2.3, grillage: 2.6, brande: 3, barreaux: 0.28, lames: 0.3, piquets: 0.26 }[q.haut];
      const wide = { lisses: 0.06, lisse: 0.06, panneaux: 0.07, grillage: 0.06, brande: 0.07, barreaux: 0.06, lames: 0.22, piquets: 0.15 }[q.haut];
      if (q.haut === 'barreaux' || q.haut === 'lames' || q.haut === 'piquets') for (const y of [h + 0.12, top - 0.14]) ruban(t, c, a, b, L + 0.13, L + 0.17, y - 0.05, y, hc, 'none', false);
      const n = Math.max(1, Math.round((b - a) / gap));
      const post = q.haut === 'panneaux' || q.haut === 'brande' ? shade(hc, 0.72) : hc;
      for (let i = 0; i <= n; i++) {
        const s = a + ((b - a - wide) * i) / n;
        const up = q.haut === 'piquets' ? top - 0.08 * (i % 2) : q.haut === 'lames' ? top - 0.03 * (i % 3) : top;
        const f = t.face(t.at(s, c * (L + 0.06)), t.at(s + 2, c * (L + 0.06)), t.at(s, 0), t.y(s));
        f.rect(0, wide, h, up, 0, q.haut === 'lames' && i % 2 ? shade(hc, 1.12) : post);
      }
    }
    if (q.pil) {
      const [gap, ph, pc] = q.pil;
      const n = Math.max(1, Math.round((b - a) / gap));
      for (let i = 0; i <= n; i++) pilier(t, c, Math.min(b - 0.4, Math.max(a, a + ((b - a) * i) / n)), 0.4, ph, pc);
    }
    if (q.lierre) lierre(t, c, a, b, q.lierre[0], q.lierre[1], q.lierre[2] ?? 0x3f5a2e);
    if (q.vigne !== undefined) {
      // lierre sec : filets très fins et irréguliers, denses sous la crête, rares vers le bas
      const [p0, p1] = [t.at(a, c * L), t.at(b, c * L)];
      const long = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      for (let u = 0.4, k = 0; u < long - 0.6; u += 0.25 + 0.55 * hash(k, 9), k++) {
        const s = a + ((b - a) * u) / long;
        const f = t.face(t.at(s, c * L), t.at(s + 1, c * L), t.at(s, 0), t.y(s));
        let [x, y] = [0, h - 0.05];
        const n = 2 + Math.floor(hash(k, 4) * 3);
        for (let i = 0; i < n; i++) {
          const [nx, ny] = [x + (hash(k, i) - 0.5) * 1.7, y - h * (0.03 + (k % 4 ? 0.09 : 0.17) * hash(i, k))];
          const l = Math.hypot(nx - x, ny - y);
          const [dx, dy] = [((y - ny) / l) * 0.014, ((nx - x) / l) * 0.014];
          f.shape([[x - dx, y - dy], [x + dx, y + dy], [nx + dx, ny + dy], [nx - dx, ny - dy]], 0.02, i % 2 ? q.vigne : shade(q.vigne, 0.8));
          [x, y] = [nx, ny];
        }
      }
      }
  }
}

/** Pilier à chapeau plat, `s` = bord amont. */
export function pilier(t: Bourg, c: Cote, s: number, w: number, h: number, color: number): void {
  const f = t.face(t.at(s, c * LIGNE), t.at(s + 3, c * LIGNE), t.at(s, 0), t.y(s) - 0.05);
  f.block(0, w, 0, h, -0.38, 0.04, color, 'rough');
  f.block(-0.06, w + 0.06, h, h + 0.1, -0.44, 0.1, shade(color, 1.06));
}

export function portail(t: Bourg, p: Portail): void {
  const s0 = lieu(p.m) - p.w / 2;
  const pw = p.pil ? 0.42 : 0;
  if (p.pil) for (const s of [s0, s0 + p.w - pw]) pilier(t, p.c, s, pw, p.pil[0], p.pil[1]);
  const [a, b] = [t.at(s0 + pw, p.c * (LIGNE + 0.12)), t.at(s0 + p.w - pw, p.c * (LIGNE + 0.12))];
  const f = t.face(a, b, t.at(s0, 0), Math.min(t.y(s0), t.y(s0 + p.w)) - 0.04);
  const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const { h, col } = p;
  const dark = shade(col, 0.72);
  const bars = (y0: number, top: (x: number) => number, gap = 0.17): void => {
    for (let u = 0.05; u < w - 0.04; u += gap) f.rect(u, u + 0.045, y0, top(Math.abs((u / w) * 2 - 1)), 0, col);
  };
  const split = (y1: number): void => f.rect(w / 2 - 0.03, w / 2 + 0.03, 0.05, y1, 0.02, dark);
  t.mass.keep(() => {
    switch (p.kind) {
      case 'plein':
        f.rect(0, w, 0.06, h, 0, col);
        for (const y of [0.35, 0.65]) f.rect(0.05, w - 0.05, h * y, h * y + 0.03, 0.01, dark);
        split(h);
        break;
      case 'porte':
        f.rect(0, w, 0, h, 0, col);
        f.rect(w * 0.15, w * 0.85, h * 0.52, h * 0.9, 0.01, dark);
        break;
      case 'lames':
        f.rect(0, w, 0.06, h, 0, dark);
        for (let u = 0.03; u < w - 0.1; u += 0.27) f.rect(u, u + 0.21, 0.08, h - 0.02, 0.015, col);
        break;
      case 'bois':
        f.rect(0, w, 0, h, 0, col);
        for (let u = 0.3; u < w; u += 0.4) f.rect(u, u + 0.035, 0.05, h, 0.01, dark);
        for (const y of [0.3, h - 0.5]) f.rect(0.05, w - 0.05, y, y + 0.16, 0.02, dark);
        split(h);
        break;
      case 'vague':
        f.rect(0, w, 0.08, h * 0.5, 0, col);
        for (const q of [0, 1]) f.shape([[w * (q * 0.5), h * 0.5], [w * (q * 0.5 + 0.5), h * 0.5], [w * (q * 0.5 + (q ? 0.5 : 0.36)), h * (q ? 0.55 : 0.66)], [w * (q * 0.5 + (q ? 0.14 : 0)), h * (q ? 0.66 : 0.55)]], 0, col);
        bars(h * 0.45, (x) => h * (1 - 0.16 * Math.sin(x * 3.1)), 0.2);
        split(h * 0.9);
        break;
      case 'gendarme': {
        const k = (x: number): number => h * (x > 0.86 ? 0.84 : x > 0.5 ? 0.88 + (0.86 - x) * 0.33 : 1.02);
        const edge: [number, number][] = [1, 0.86, 0.5, 0, -0.5, -0.86, -1].map((x) => [(w * (x + 1)) / 2, k(Math.abs(x)) - 0.12]);
        f.shape([[0, 0.06], [w, 0.06], ...edge], 0, col);
        bars(h * 0.3, (x) => k(x) + 0.1, 0.22);
        f.rect(0.05, w - 0.05, h * 0.42, h * 0.46, 0.02, dark);
        split(h);
        break;
      }
      case 'arc':
        f.rect(0, w, 0.06, h * 0.72, 0, col);
        split(h * 0.72);
        for (let u = 0.05; u < w; u += 0.24) f.rect(u, u + 0.045, h * 0.72, h * (0.78 + 0.24 * Math.sin((u / w) * Math.PI)), 0, 0x2f6a50);
        break;
      case 'barreaux':
        f.rect(0, w, 0.06, h * 0.3, 0, col);
        bars(h * 0.3, (x) => h * (1 - 0.1 * x * x));
        for (const y of [h * 0.5, h * 0.86]) f.rect(0, w, y, y + 0.05, 0.01, col);
        split(h);
        break;
      case 'vide':
    }
    if (p.auvent) {
      const y = h + 0.25;
      f.block(-0.3, w + 0.3, h, y, -0.3, 0.12, 0xc9a96a, 'rough');
      for (const q of [0.55, -0.85]) f.mass.poly([f.p(-0.4, y, q), f.p(w + 0.4, y, q), f.p(w + 0.4, y + 0.42, -0.15), f.p(-0.4, y + 0.42, -0.15)], p.auvent, UP, 'tile');
      f.rect(-0.4, w + 0.4, y - 0.1, y + 0.02, 0.56, shade(p.auvent, 0.7));
    }
    if (p.linteau) f.block(-0.5, w + 0.5, h + 0.02, h + 0.3, -0.25, 0.16, p.linteau);
  });
}

/** Ouverture : [type, place 0..1 le long de la façade (gauche → droite vu de la rue), étage, largeur, hauteur, couleur]. */
export type Baie = readonly [
  kind: 'v' | 'f' | 'r' | 'n' | 'd' | 'g' | 'p' | 'o' | 'b',
  u: number,
  floor: number,
  w?: number,
  h?: number,
  color?: number,
];

export interface Maison {
  /** Le long de la rue qui continue tout droit là où la piste tourne : abscisse du départ de la ligne droite, décalage (m). */
  droit?: readonly [number, number];
  c: Cote;
  m: number;
  /** Recul derrière la ligne des clôtures (m). */
  d: number;
  w: number;
  p: number;
  n: number;
  mur: number;
  toit: 'hip' | 'gable' | 'flat' | 'shed';
  /** Pignon sur rue. */
  pignon?: boolean;
  tuile?: number;
  pente?: number;
  debord?: number;
  /** Chevrons peints sous le débord du pignon. */
  rives?: number;
  /** Rez-de-chaussée surélevé (m). */
  sol?: number;
  niveau?: number;
  base?: readonly [number, number];
  /** Enduit du rez-de-chaussée, s'il diffère. */
  rdc?: number;
  cadre?: number;
  baies: readonly Baie[];
  /** Balcon : [u0, u1, étage, couleur, galbé]. */
  balcon?: readonly [number, number, number, number, boolean?];
  /** Souches : [u 0..1, recul 0..1, couleur, hauteur]. */
  souches?: readonly (readonly [number, number, number, number?])[];
  plus?: (f: Face, w: number, d: number, H: number, t: Bourg) => void;
}

/** Une ouverture sur la façade `f` de largeur `W` ; `y` = sol de l'étage. */
function baie(f: Face, W: number, q: Baie, y: number, cadre: number): void {
  const [kind, u, , w0, h0, color] = q;
  const w = w0 ?? (kind === 'd' ? 1 : kind === 'g' ? 2.5 : 1.05);
  const h = h0 ?? (kind === 'd' ? 2.1 : kind === 'g' ? 2.15 : 1.35);
  const a = u * W - w / 2;
  const b = a + w;
  const y0 = kind === 'd' || kind === 'g' || kind === 'b' ? y + 0.05 : y + 2.25 - h;
  const y1 = y0 + h;
  if (kind === 'o') {
    for (const [r, z, c] of [[w / 2 + 0.1, 0.03, cadre], [w / 2, 0.05, C.glass]] as const)
      f.shape(Array.from({ length: 8 }, (_, i) => [u * W + r * Math.cos(i * 0.785), y + 1.7 + r * Math.sin(i * 0.785)] as const), z, c);
    return;
  }
  f.rect(a - 0.09, b + 0.09, y0 - (kind === 'd' || kind === 'g' || kind === 'b' ? 0 : 0.14), y1 + 0.09, 0.03, cadre);
  if (kind === 'd' || kind === 'g') {
    f.rect(a, b, y0, y1, 0.05, color ?? C.wood);
    if (kind === 'd') f.rect(a + w * 0.25, b - w * 0.25, y0 + h * 0.5, y1 - 0.2, 0.06, C.glass);
    else for (let k = 1; k < 4; k++) f.rect(a, b, y0 + (h * k) / 4, y0 + (h * k) / 4 + 0.03, 0.06, shade(color ?? C.wood, 0.78));
    return;
  }
  if (kind === 'p') {
    f.rect(a, b, y0, y1, 0.05, 0xb9cdd0);
    for (let k = 1; k < 3; k++) f.rect(a + (w * k) / 3 - 0.02, a + (w * k) / 3 + 0.02, y0, y1, 0.06, 0xeeefe9);
    f.rect(a, b, (y0 + y1) / 2 - 0.02, (y0 + y1) / 2 + 0.02, 0.06, 0xeeefe9);
    return;
  }
  f.rect(a, b, y0, y1, 0.05, kind === 'f' ? (color ?? C.white) : C.glass);
  if (kind === 'f') {
    f.rect((a + b) / 2 - 0.02, (a + b) / 2 + 0.02, y0, y1, 0.06, shade(color ?? C.white, 0.7));
    return;
  }
  const n = w > 1.9 ? 3 : 2;
  for (let k = 1; k < n; k++) f.rect(a + (w * k) / n - 0.035, a + (w * k) / n + 0.035, y0, y1, 0.06, cadre);
  if (kind === 'r') f.rect(a, b, y1 - h * 0.45, y1, 0.065, color ?? 0xe9e7df);
  if (kind === 'v' && color !== undefined) for (const [p, r] of [[a - 0.12 - w / 2, a - 0.12], [b + 0.12, b + 0.12 + w / 2]] as const) {
    f.rect(p, r, y0 - 0.05, y1 + 0.05, 0.07, color);
    f.rect(p, r, (y0 + y1) / 2 - 0.05, (y0 + y1) / 2 + 0.05, 0.08, shade(color, 0.8));
  }
}

/** Pose une maison du relevé ; réserve son emprise. */
export function maison(t: Bourg, q: Maison, o: Pose): void {
  const s = lieu(q.m) + (q.droit?.[1] ?? 0);
  const key = `${q.c}` as const;
  const at = (u: number, lat: number): P2 => {
    if (!q.droit) return t.at(u, lat);
    const [o, e] = [t.at(q.droit[0], lat), t.at(q.droit[0], lat + 1)];
    return [o[0] + (e[1] - o[1]) * (u - q.droit[0]), o[1] - (e[0] - o[0]) * (u - q.droit[0])];
  };
  // vue de la rue, la gauche est vers l'aval à droite de la piste, vers l'amont à gauche
  const [a, b] = [at(s + (q.c * q.w) / 2, q.c * (LIGNE + q.d)), at(s - (q.c * q.w) / 2, q.c * (LIGNE + q.d))];
  const mid: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const sol = q.sol ?? 0.25;
  const y = q.d < 2 ? t.y(s) : t.ground(...mid);
  const f = t.face(a, b, at(s, 0), y);
  const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const d = q.p;
  const lvl = q.niveau ?? 2.8;
  const H = sol + q.n * lvl + 0.15;
  const poly = [f.p(0, 0), f.p(w, 0), f.p(w, 0, -d), f.p(0, 0, -d)].map((p) => [p.x, p.z] as const);
  t.claim(poly);
  t.releve.push(poly);
  if (q.d < 2) o.couvert[key].push([s - q.w / 2, s + q.w / 2]);
  const m = t.mass;
  const sides = [f, f.side(w, 1), f.side(0, -1)];
  const ws = [w, d, d];
  const cadre = q.cadre ?? 0xf4f1e8;
  m.keep(() => {
    sides.forEach((g, i) => {
      g.rect(0, ws[i], -1.6, H, 0, i ? shade(q.mur, 0.95) : q.mur, 'rough');
      if (q.rdc) g.rect(0, ws[i], -0.2, sol + lvl, 0.02, q.rdc, 'rough');
      if (q.base) g.rect(0, ws[i], -1.2, q.base[0], 0.03, q.base[1], 'rough');
    });
    new Face(m, f.p(0, 0, -d), f.t, f.n.clone().negate()).rect(0, w, -1.6, H, 0, shade(q.mur, 0.92));
    const along = q.toit === 'gable' || q.pignon !== undefined ? !q.pignon : w >= d;
    const pitch = q.pente ?? 0.42;
    const deb = q.debord ?? 0.6;
    if (q.toit === 'gable') pignons(f, w, d, H, q.mur, 'rough', pitch, deb, along);
    const top = toit(f, w, d, H, q.toit, q.tuile ?? C.tile, deb, pitch, along);
    for (const [u, r, c, h] of q.souches ?? []) {
      const e = along ? Math.abs(r - 0.5) * d : Math.abs(u - 0.5) * w;
      cheminee(f, u * w, r * d, top - e * pitch - 0.9, top - e * pitch + (h ?? 0.9), c);
    }
    if (q.rives !== undefined && q.pignon) {
      // rives du pignon, et chevrons
      const half = w / 2 + deb;
      const R = half * pitch;
      for (const g of [-1, 1]) {
        const P = (x: number, dy: number): THREE.Vector3 => f.p(w / 2 + g * x, H + 0.14 + R * (1 - x / half) + dy, deb + 0.02);
        m.poly([P(half, -0.3), P(0, -0.3), P(0, 0.02), P(half, 0.02)], q.rives, f.n);
      }
    }
  });
  for (const r of q.baies) baie(f, w, r, sol + r[2] * lvl, cadre);
  // façades latérales : une fenêtre simple par étage, côté d'où l'on vient
  const up = q.c > 0 ? sides[1] : sides[2];
  if (q.toit !== 'shed') for (let k = 0; k < q.n; k++) for (const u of d > 8 ? [0.3, 0.72] : [0.5]) {
    if (k === 0 && u < 0.5 && q.d > 2) continue;
    const y0 = sol + k * lvl + 0.95;
    up.rect(u * d - 0.55, u * d + 0.55, y0 - 0.06, y0 + 1.3, 0.03, cadre);
    up.rect(u * d - 0.45, u * d + 0.45, y0, y0 + 1.22, 0.05, C.glass);
  }
  if (q.balcon) {
    const [u0, u1, k, c, curved] = q.balcon;
    balcon(f, u0 * w, u1 * w, sol + k * lvl, 1.1, c, curved);
  }
  q.plus?.(f, w, d, H, t);
}

/** Platane étêté (moignons et rejets), plus léger que celui du départ. ≈ 130 triangles. */
export function tetard(t: Bourg, x: number, y: number, z: number, k: number): void {
  const V = (a: number, b: number, c: number): THREE.Vector3 => new THREE.Vector3(x + a * k, y + b * k, z + c * k);
  t.mass.tube(V(0, -0.3, 0), V(0, 3.4, 0), 0.3 * k, 0x8d8670, 5, 0.24 * k);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + x;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    t.mass.tube(V(0, 3.2, 0), V(c * 1.5, 4.9 + (i % 2) * 0.5, s * 1.5), 0.17 * k, 0x8a7f66, 4, 0.13 * k);
    for (let j = 0; j < 3; j++) {
      const b = a + (j - 1) * 0.6;
      t.mass.tube(V(c * 1.5, 4.8 + (i % 2) * 0.5, s * 1.5), V(c * 1.5 + Math.cos(b) * 0.8, 6.4 + (j % 2) * 0.6, s * 1.5 + Math.sin(b) * 0.8), 0.05 * k, 0x75684f, 3, 0.02 * k);
    }
  }
}

export type Plante = readonly [kind: 'cedre' | 'cypres' | 'tetard' | 'nu' | 'feuillu' | 'boule' | 'buisson' | 'rose', c: Cote, m: number, lat: number, k?: number, color?: number];
export function plante(t: Bourg, [kind, c, m, lat, k = 1, color]: Plante): void {
  const [x, z] = t.at(degage(t, c, lieu(m), LIGNE + lat, { cedre: 2, cypres: 1, feuillu: 1.2, tetard: 1, nu: 0.7, rose: 1, boule: 1, buisson: 1 }[kind] * k), c * (LIGNE + lat));
  const y = t.ground(x, z);
  const spot = { x, z, s: k, y: y - 0.15, yaw: m };
  if (kind === 'cedre') t.cedars.push(spot);
  else if (kind === 'cypres') t.cypress.push(spot);
  else if (kind === 'nu') t.bare.push(spot);
  else if (kind === 'feuillu') t.trees.push({ ...spot, color: color ?? 0xffffff, sy: k * 1.1 });
  else if (kind === 'rose') {
    // arbre en fleurs : couleur peinte, l'instance des arbres verdirait le rose
    t.mass.keep(() => {
      t.mass.tube(new THREE.Vector3(x, y - 0.2, z), new THREE.Vector3(x, y + 3 * k, z), 0.22 * k, 0x6a5648, 5);
      for (const [a, h, b, r] of [[0, 4.6, 0, 2.1], [1.5, 3.7, 0.8, 1.5], [-1.4, 3.9, -0.6, 1.6], [0.3, 6, -0.4, 1.4]] as const) t.bush(x + a * k, y + h * k, z + b * k, r * k, r * 0.8 * k, r * k, h > 4 ? 0xefc6d2 : 0xdca8ba, 0);
    });
  }
  else if (kind === 'tetard') tetard(t, x, y, z, k);
  else if (kind === 'boule') {
    t.mass.tube(new THREE.Vector3(x, y - 0.2, z), new THREE.Vector3(x, y + 1.6 * k, z), 0.18 * k, 0x5f4c3a, 5);
    t.bush(x, y + 2.5 * k, z, 1.9 * k, 1.15 * k, 1.9 * k, color ?? 0x37502f, 1);
  } else t.bush(x, y + 0.7 * k, z, 1.2 * k, 1 * k, 1.1 * k, color ?? 0x4f6b3a, 0);
}

/** Panneaux de signalisation usuels, tournés vers ceux qui arrivent. */
export type Panneau = readonly [kind: 'stationnement' | 'trente' | 'triangle' | 'sens' | 'bleu' | 'miroir' | 'trois' | 'fleche', c: Cote, m: number];
const disque = (f: Face, y: number, r: number, w: number, color: number, k = 10): void =>
  f.shape(Array.from({ length: k }, (_, i) => [r * Math.cos(((i + 0.5) * 6.2832) / k), y + r * Math.sin(((i + 0.5) * 6.2832) / k)] as const), w, color);
export function panneau(t: Bourg, [kind, c, m]: Panneau): void {
  const s = degage(t, c, lieu(m), LIGNE, 0.4);
  const big = kind === 'fleche';
  const lat = c * (big ? 7.9 : 6.98);
  const [x, z] = t.at(s, lat);
  const y = t.y(s);
  t.mass.tube(new THREE.Vector3(x, y - 0.1, z), new THREE.Vector3(x, y + (kind === 'trois' ? 3.9 : 2.95), z), big ? 0.09 : 0.045, 0x9aa1a6, 5);
  const back = t.at(s - 5, lat);
  const left = t.at(s, lat - 1);
  const p = new THREE.Vector3(x, y, z);
  const n = new THREE.Vector3(back[0] - x, 0, back[1] - z);
  const f = new Face(t.mass, p.addScaledVector(n.clone().normalize(), 0.06), new THREE.Vector3(x - left[0], 0, z - left[1]), n);
  const red = 0xcf2e2a;
  const blue = 0x2456a6;
  const white = 0xf5f4ef;
  t.mass.keep(() => {
    if (kind === 'stationnement') {
      disque(f, 2.6, 0.34, 0, red);
      disque(f, 2.6, 0.26, 0.01, blue);
      f.shape([[-0.2, 2.76], [-0.15, 2.81], [0.2, 2.44], [0.15, 2.39]], 0.02, red);
      f.shape([[0.2, 2.76], [0.15, 2.81], [-0.2, 2.44], [-0.15, 2.39]], 0.02, red);
    } else if (kind === 'trente' || kind === 'trois') {
      for (const h of kind === 'trois' ? [2.2, 2.9, 3.6] : [2.6]) {
        disque(f, h, 0.34, 0, red);
        disque(f, h, 0.25, 0.01, white);
        f.rect(-0.15, 0.15, h - 0.05, h + 0.07, 0.02, 0x23262b);
      }
    } else if (kind === 'sens') {
      disque(f, 2.6, 0.36, 0, red);
      f.rect(-0.25, 0.25, 2.54, 2.66, 0.01, white);
    } else if (kind === 'triangle') {
      f.shape([[-0.42, 2.9], [0.42, 2.9], [0, 2.2]], 0, red);
      f.shape([[-0.26, 2.81], [0.26, 2.81], [0, 2.38]], 0.01, white);
    } else if (kind === 'bleu') {
      f.rect(-0.32, 0.32, 2.3, 2.94, 0, blue);
      f.shape([[-0.14, 2.42], [0.14, 2.42], [0, 2.82]], 0.01, white);
    } else if (kind === 'miroir') {
      f.rect(-0.45, 0.45, 2.1, 2.9, 0, 0x23262b);
      for (const [a, b] of [[-0.45, 2.1], [0.15, 2.1], [-0.45, 2.6], [0.15, 2.6]] as const) f.rect(a, a + 0.3, b, b + 0.3, 0.01, white);
      f.rect(-0.3, 0.3, 2.24, 2.76, 0.02, 0xa9c4d2);
    } else {
      // grand panneau fléché vers le parking
      f.rect(-1.1, 1.1, 2.5, 3.7, 0, blue);
      f.rect(-1, 1, 2.6, 3.05, 0.01, white);
      f.shape([[0.2, 3.2], [0.65, 3.2], [0.65, 3.12], [0.95, 3.35], [0.65, 3.58], [0.65, 3.5], [0.2, 3.5]], 0.01, white);
      f.rect(-0.9, -0.15, 3.22, 3.5, 0.01, white);
    }
  });
}

/** Poteaux (béton ajouré ou bois) et leurs nappes de fils ; `lampe` : crosse d'éclairage. */
export type Poteau = readonly [c: Cote, m: number, bois?: boolean, lampe?: boolean];
export function poteaux(t: Bourg, list: readonly Poteau[]): void {
  const fil = (g: THREE.Vector3, h: THREE.Vector3, sag: number): void => {
    const m = g.clone().add(h).multiplyScalar(0.5);
    m.y -= sag;
    const wide = new THREE.Vector3(0, 0.035, 0);
    for (const [a, b] of [[g, m], [m, h]] as const) {
      const n = new THREE.Vector3(a.z - b.z, 0, b.x - a.x);
      const pts = [a, b, b.clone().add(wide), a.clone().add(wide)];
      t.mass.poly(pts, 0x2a2b2e, n);
      t.mass.poly(pts, 0x2a2b2e, n.clone().negate());
    }
  };
  let prev: { top: THREE.Vector3; s: number } | null = null;
  t.mass.keep(() => {
    for (const [c, m, bois, lampe] of list) {
      const s = degage(t, c, lieu(m), 7.02, 0.5);
      const p = t.atY(s, c * 7.02, 0);
      const h = bois ? 8.6 : 9.6;
      const top = p.clone().setY(p.y + h);
      const yaw = t.yaw(s);
      if (bois) t.mass.tube(p.clone().setY(p.y - 0.2), top, 0.14, 0x6f5b45, 5, 0.1);
      else {
        t.box(p.x + 0, p.y + h / 2, p.z, 0.22, h, 0.32, yaw, 0xaaa69b);
        for (let y = 2.6; y < h - 1; y += 1.5) t.box(p.x, p.y + y, p.z, 0.24, 0.8, 0.12, yaw, 0x6f6c64);
      }
      const [ix, iz] = [t.at(s, 0)[0] - p.x, t.at(s, 0)[1] - p.z];
      const l = Math.hypot(ix, iz);
      if (lampe) {
        const e = new THREE.Vector3(p.x + (ix / l) * 1.7, p.y + h - 0.6, p.z + (iz / l) * 1.7);
        t.mass.tube(top.clone().setY(top.y - 1.3), e, 0.05, 0x9aa1a6, 4);
        t.box(e.x, e.y - 0.05, e.z, 0.6, 0.14, 0.3, yaw, 0xe9e7df);
      }
      t.box(top.x, top.y - 0.4, top.z, 1.3, 0.09, 0.09, yaw, 0x5b5348);
      if (prev && s - prev.s < 75) {
        const [cx, cz] = [Math.cos(yaw), -Math.sin(yaw)];
        for (const [u, dy] of [[-0.55, -0.3], [0, -0.3], [0.55, -0.3], [0, -1], [0.05, -1.5]] as const) fil(prev.top.clone().add(new THREE.Vector3(cx * u, dy, cz * u)), top.clone().add(new THREE.Vector3(cx * u, dy, cz * u)), 0.5);
      }
      // branchement vers la maison d'en face
      if (!lampe) {
        const far = t.at(s + 7, -c * 15);
        fil(top.clone().setY(top.y - 0.7), new THREE.Vector3(far[0], t.ground(...far) + 5.9, far[1]), 0.35);
      }
      prev = { top, s };
    }
  });
}

/** Passage piéton et autres marques : à `m`, ou à l'abscisse `s`. */
export const surLigne = (o: Pose, c: Cote, s: number, e = 0): boolean => o.couvert[`${c}`].some(([a, b]) => s > a - e && s < b + e);
