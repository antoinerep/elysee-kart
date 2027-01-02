/**
 * Sainte-Foy-lès-Lyon : continuité des rues. Chaque vraie rue qui touche la piste (`ouvre` dans `plan.ts`) part du bord de
 * la chaussée, à son niveau et dans sa teinte, avec ses trottoirs arrondis au coin, et file dans son axe relevé. L'ouverture
 * est fermée par des séparateurs de course rouges et blancs, posés sur la limite du circuit : le mur de piste ne change pas.
 */
import * as THREE from 'three';
import { runSteps, type Steps } from '../../../core/steps';
import { type Face, UP } from '../caventou/kit';
import { toPath, type Bourg } from './bourg';
import { ROAD_HALF_WIDTH, type P2 } from './layout';
import { STREETS, type Street } from './plan';

/** Largeur des trottoirs d'une rue voisine ; écart à l'axe de la piste où s'alignent les séparateurs (m). */
export const TROTTOIR = 1.5;
const LIMITE = 7.15;
/** Distances au bord de la piste où la chaussée de la rue est recoupée (m) ; au-delà, une bande droite suffit. */
const RANGS = [0, 0.45, 1.1, 2, 3.4, 6, 9, 12];
const BORD = ROAD_HALF_WIDTH - 0.12;
export const ROUTE = 0x686a6e;
const ACCES = 0xa9a294;
const PAVE = 0xaaa396;

/** Une extrémité de rue qui touche la piste. */
export interface Bouche {
  readonly st: Street;
  /** Axe, de la piste vers le large. */
  readonly axe: readonly P2[];
  readonly long: number;
  /** Côté de la piste (1 = droite), abscisses de l'ouverture, trottoirs compris. */
  readonly c: 1 | -1;
  readonly s0: number;
  readonly s1: number;
  /** Rayon de l'arrondi du trottoir, à gauche et à droite de la rue. */
  readonly r: readonly [number, number];
  /** Abscisse de la rue où la bande droite prend le relais. */
  readonly u1: number;
}

const longueur = (p: readonly P2[]): number => p.reduce((l, q, i) => (i ? l + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);

/** Point à `u` m du début de la ligne et `q` m à sa droite ; normale adoucie aux coudes. */
export function surRue(axe: readonly P2[], u: number, q: number): P2 {
  const dir = (i: number): P2 => {
    const [a, b] = [axe[i], axe[i + 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  let i = 0;
  let v = u;
  for (; i < axe.length - 2; i++) {
    const l = Math.hypot(axe[i + 1][0] - axe[i][0], axe[i + 1][1] - axe[i][1]);
    if (v <= l) break;
    v -= l;
  }
  const d = dir(i);
  const l = Math.hypot(axe[i + 1][0] - axe[i][0], axe[i + 1][1] - axe[i][1]);
  const near = v < l / 2 ? i - 1 : i + 1;
  let n = d;
  if (near >= 0 && near < axe.length - 1) {
    const k = Math.max(0, 0.5 - Math.min(v, l - v) / Math.min(8, l));
    const e = dir(near);
    n = [d[0] + (e[0] - d[0]) * k, d[1] + (e[1] - d[1]) * k];
    const h = Math.hypot(n[0], n[1]);
    n = [n[0] / h, n[1] / h];
  }
  return [axe[i][0] + d[0] * v - n[1] * q, axe[i][1] + d[1] * v + n[0] * q];
}

const ecart = (t: Bourg, p: P2): number => Math.abs(t.spline.lateralOf(p[0], p[1]));
const demi = (st: Street, u: number): number => st.half + ((st.w0 ?? st.half) - st.half) * Math.max(0, 1 - u / 26);
const conge = (r: number, e: number): number => (e < r ? r - Math.sqrt(r * r - (r - e) ** 2) : 0);

/** Abscisse de la rue où la colonne `col(u)` franchit l'écart `d` à l'axe de la piste, en venant du large. */
function franchit(t: Bourg, axe: readonly P2[], col: (u: number) => number, d: number, far: number): number {
  let u = far;
  while (u > -6 && ecart(t, surRue(axe, u, col(u))) > d) u -= 0.5;
  let [a, b] = [u, u + 0.5];
  for (let k = 0; k < 7; k++) {
    const m = (a + b) / 2;
    if (ecart(t, surRue(axe, m, col(m))) > d) b = m;
    else a = m;
  }
  return b;
}

/** Jusqu'où chercher le bord de la piste le long d'une rue (m) : plus loin quand elle part presque dans l'axe. */
const portee = (st: Street, long: number): number => Math.min(st.w0 ? 78 : 48, long * 0.6);

const memo = new WeakMap<Bourg, readonly Bouche[]>();
/** Toutes les ouvertures, une par extrémité de rue qui touche la piste. */
export const bouches = (t: Bourg): readonly Bouche[] => memo.get(t) ?? runSteps(prepareBouches(t));

/** `bouches`, par étapes : à dérouler avant de bâtir, pour que le premier appel ne bloque pas. */
export function* prepareBouches(t: Bourg): Steps<readonly Bouche[]> {
  const out: Bouche[] = [];
  for (const st of STREETS) {
    if (!st.ouvre) continue;
    for (const axe of [st.pts, [...st.pts].reverse()] as (readonly P2[])[]) {
      if (ecart(t, axe[0]) > ROAD_HALF_WIDTH + 3) continue;
      const long = longueur(axe);
      const far = portee(st, long);
      const u0 = franchit(t, axe, () => 0, BORD, far);
      const [p, q] = [surRue(axe, u0, 0), surRue(axe, u0 + 3, 0)];
      const c = t.spline.lateralOf(q[0], q[1]) > 0 ? 1 : -1;
      const yaw = t.yaw((ecart(t, p), t.spline.lastS));
      // rue tangente à la piste : pas d'arrondi, les deux bords se prolongent
      const sin = Math.abs(((q[0] - p[0]) * Math.cos(yaw) - (q[1] - p[1]) * Math.sin(yaw)) / 3);
      const r = st.ouvre === 'rue' ? 3 * sin * sin : 1.2 * sin;
      const edge = [-1, 1].map((k) => {
        const u = franchit(t, axe, (v) => k * (demi(st, v) + conge(r, LIMITE - BORD) + (st.ouvre === 'rue' ? TROTTOIR : 0.3)), LIMITE, far);
        ecart(t, surRue(axe, u, k * (demi(st, u) + conge(r, LIMITE - BORD) + (st.ouvre === 'rue' ? TROTTOIR : 0.3))));
        return t.spline.lastS;
      });
      let [s0, s1] = [Math.min(...edge), Math.max(...edge)];
      if (s1 - s0 > t.spline.length / 2) [s0, s1] = [s1 - t.spline.length, s0];
      const u1 = Math.min(...[-1, 0, 1].map((k) => franchit(t, axe, (v) => k * (demi(st, v) + TROTTOIR), BORD + RANGS[RANGS.length - 1], far)));
      out.push({ st, axe, long, c, s0, s1, r: [r, r], u1: Math.min(u1, far) });
      yield;
    }
  }
  memo.set(t, out);
  return out;
}

/** Ouvertures d'un côté, celles qui se touchent réunies. */
export function ouvertures(t: Bourg, c: 1 | -1): [number, number][] {
  const list = bouches(t).filter((b) => b.c === c).map((b): [number, number] => [b.s0, b.s1]).sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const q of list) {
    const last = out[out.length - 1];
    if (last && q[0] < last[1] + 3) last[1] = Math.max(last[1], q[1]);
    else out.push(q);
  }
  return out;
}

/** Abscisse la plus proche de `s` où un objet de rayon `r`, à `lat` de l'axe, laisse chaussées et trottoirs libres. */
export function degage(t: Bourg, c: 1 | -1, s: number, lat: number, r: number): number {
  const libre = (v: number): boolean => {
    const [x, z] = t.at(v, c * lat);
    return bouches(t).every((b) => b.c !== c || Math.abs(((v - (b.s0 + b.s1) / 2 + t.spline.length * 1.5) % t.spline.length) - t.spline.length / 2) > 60 ||
      (toPath(x, z, b.axe) > b.st.half + (b.st.ouvre === 'rue' ? TROTTOIR : 0.2) + r && (lat > 9 || v < b.s0 - r || v > b.s1 + r)));
  };
  for (let d = 0; d < 14; d += 0.5) for (const k of [1, -1]) if (libre(s + k * d)) return s + k * d;
  return s;
}

/** Un portail du relevé au milieu d'une vraie rue n'a plus lieu d'être. */
export const dansRue = (t: Bourg, c: 1 | -1, s: number): boolean => bouches(t).some((b) => b.c === c && b.st.ouvre === 'rue' && s > b.s0 && s < b.s1);

/** Hauteur de la chaussée d'une rue : celle de la piste au bord, puis le relief. */
export function niveau(t: Bourg, x: number, z: number): number {
  const d = ecart(t, [x, z]);
  const y = t.y(t.spline.lastS) + 0.012;
  const g = t.ground(x, z) + 0.1;
  const k = Math.max(0, Math.min(1, (d - 9) / 8));
  return d < 7.6 ? y : Math.max(g, y + (g - y) * k * k * (3 - 2 * k));
}

/** Chaussée et trottoirs d'une ouverture, recoupés à distance constante de la piste. */
function raccord(t: Bourg, b: Bouche): void {
  const { st, axe } = b;
  const rue = st.ouvre === 'rue';
  const far = portee(b.st, b.long);
  const cols: [signe: number, part: number, plus: number][] = [[-1, 1, 1], [-1, 1, 0], [-1, 0.34, 0], [1, 0.34, 0], [1, 1, 0], [1, 1, 1]];
  const rows = RANGS.map((e) =>
    cols.map(([k, part, plus]) => {
      const col = (u: number): number => k * ((demi(st, u) + conge(b.r[k < 0 ? 0 : 1], e)) * part + plus * (rue ? TROTTOIR : 0));
      const u = franchit(t, axe, col, BORD + e, far);
      const [x, z] = surRue(axe, u, col(u));
      // une vraie rue passe par-dessus un accès privé voisin
      return new THREE.Vector3(x, niveau(t, x, z) + (rue ? 0.01 : 0), z);
    }),
  );
  for (let i = 0; i + 1 < rows.length; i++)
    for (let j = 0; j < 5; j++) {
      const walk = j === 0 || j === 4;
      if (walk && !rue) continue;
      for (const tri of [[rows[i][j], rows[i][j + 1], rows[i + 1][j + 1]], [rows[i][j], rows[i + 1][j + 1], rows[i + 1][j]]]) t.paint.poly(tri, walk ? PAVE : rue ? ROUTE : ACCES, UP, 'rough');
    }
}

/** Séparateur de course en plastique : socle évasé, corps, bande claire ou foncée. */
function module(f: Face, l: number, k: number): void {
  const [c, d] = k % 2 ? [0xd1322a, 0xf6f5f0] : [0xf6f5f0, 0xd1322a];
  const { mass: m, n } = f;
  const back = n.clone().negate();
  const e = l - 0.05;
  const pan = (y0: number, w0: number, y1: number, w1: number, col: number): void => {
    m.poly([f.p(0, y0, w0), f.p(e, y0, w0), f.p(e, y1, w1), f.p(0, y1, w1)], col, n);
    m.poly([f.p(0, y0, -w0), f.p(e, y0, -w0), f.p(e, y1, -w1), f.p(0, y1, -w1)], col, back);
  };
  pan(-0.15, 0.27, 0.28, 0.22, c);
  pan(0.28, 0.22, 0.62, 0.12, c);
  pan(0.62, 0.12, 0.84, 0.1, d);
  m.poly([f.p(0, 0.84, 0.1), f.p(e, 0.84, 0.1), f.p(e, 0.84, -0.1), f.p(0, 0.84, -0.1)], d, UP);
}

/** Suite de séparateurs le long de la piste, côté `c`. */
export function barriere(t: Bourg, c: 1 | -1, s0: number, s1: number, libre: (p: P2) => boolean): void {
  const [p, q] = [t.at(s0, c * LIMITE), t.at(s1, c * LIMITE)];
  const n = Math.max(1, Math.round(Math.max(s1 - s0, Math.hypot(p[0] - q[0], p[1] - q[1])) / 1.9));
  t.mass.keep(() => {
    for (let i = 0; i < n; i++) {
      const [a, b] = [t.at(s0 + ((s1 - s0) * i) / n, c * LIMITE), t.at(s0 + ((s1 - s0) * (i + 1)) / n, c * LIMITE)];
      if (!libre(a) || !libre(b)) continue;
      const s = s0 + ((s1 - s0) * (i + 0.5)) / n;
      module(t.face(a, b, t.at(s, 0), t.y(s)), Math.hypot(a[0] - b[0], a[1] - b[1]), i);
    }
  });
}

/** Suite de séparateurs sur une ligne libre (raccourci), tournée vers `toward`. */
export function separateurs(t: Bourg, a: P2, b: P2, toward: P2, y: number, k: number): void {
  const l = Math.hypot(a[0] - b[0], a[1] - b[1]);
  const n = Math.max(1, Math.round(l / 1.9));
  const f = t.face(a, b, toward, y);
  t.mass.keep(() => {
    for (let i = 0; i < n; i++) module(f.at((l * i) / n), l / n, k * 2 + i);
  });
}

/** Pile de pneus, blanche et rouge. */
function pneus(t: Bourg, s: number, lat: number): void {
  for (let k = 0; k < 3; k++) {
    const a = t.atY(s, lat, k * 0.3);
    t.mass.tube(a, a.clone().setY(a.y + 0.28), 0.36, k === 1 ? 0xf1f0ea : 0x2a2c30, 7);
  }
  const top = t.atY(s, lat, 0.88);
  t.mass.poly(Array.from({ length: 7 }, (_, i) => top.clone().add(new THREE.Vector3(0.36 * Math.cos(i * 0.8976), 0, 0.36 * Math.sin(i * 0.8976)))), 0x3a3c40, UP);
}

/** Grand panneau de virage : deux chevrons rouges vers la sortie, sur deux pieds, derrière les séparateurs. */
function chevrons(t: Bourg, s: number, c: 1 | -1, vise: number): void {
  // dans un virage à droite l'extérieur est à gauche : la pointe va vers l'aval
  const f = t.face(t.at(s, c * (LIMITE + 0.55)), t.at(s + 2, c * (LIMITE + 0.55)), t.at(vise, 0), t.y(s));
  const aval = f.p(1, 0).distanceTo(t.atY(s + 4, c * LIMITE, 0)) < f.p(-1, 0).distanceTo(t.atY(s + 4, c * LIMITE, 0)) ? 1 : -1;
  t.mass.keep(() => {
    for (const u of [-0.6, 0.6]) f.rect(u - 0.05, u + 0.05, 0, 1, 0, 0x6c747b);
    f.block(-0.95, 0.95, 0.98, 2.05, -0.06, 0, 0xf6f5f0, 'none', true);
    for (const o of [-0.62, 0.2]) {
      for (const [y0, y1] of [[1.06, 1.515], [1.97, 1.515]] as const) {
        const q = ([[o, y0], [o + 0.36, y0], [o + 0.72, y1], [o + 0.36, y1]] as const).map(([u, y]) => [u * aval, y] as const);
        f.shape(q, 0.02, 0xd1322a);
      }
    }
  });
}

/** Virages à angle droit : [côté extérieur, premier et dernier panneau]. */
const VIRAGES: readonly (readonly [nom: string, c: 1 | -1, s0: number, s1: number])[] = [
  ['coin', -1, 352, 372], ['ecole', 1, 1040, 1060], ['carrefour', -1, 1254, 1282], ['entree', -1, 1410, 1430], ['angle', -1, 1684, 1704],
];

/** Ligne et bande de stop ou passage piéton à l'entrée d'une vraie rue. */
function marques(t: Bourg, b: Bouche, libre: (p: P2) => boolean): void {
  if (b.st.ouvre !== 'rue' || b.st.half < 3.1 || b.r[0] < 1.6) return;
  const quad = (u0: number, u1: number, q0: number, q1: number): void => {
    const p = ([[u0, q0], [u1, q0], [u1, q1], [u0, q1]] as const).map(([u, q]) => surRue(b.axe, u, q));
    if (!p.every(libre)) return;
    t.paint.poly(p.map(([x, z]) => new THREE.Vector3(x, niveau(t, x, z) + 0.03, z)), 0xf0efe9, UP, 'rough');
  };
  const u = franchit(t, b.axe, () => 0, LIMITE + 1.6, portee(b.st, b.long));
  const h = b.st.half;
  for (let q = -h + 0.3; q < h - 0.4; q += 1.05) quad(u, u + 2.4, q, q + 0.52);
  // stop : la moitié droite de ceux qui arrivent
  quad(u + 3.2, u + 3.6, -h + 0.1, -0.1);
  for (let v = u + 6; v < Math.min(b.long - 3, u + 40); v += 6) quad(v, v + 2.6, -0.07, 0.07);
}

/** Bout d'une impasse : deux haies et un portail en travers, dans l'axe. */
function impasse(t: Bourg, b: Bouche): void {
  const h = b.st.half + TROTTOIR + 0.6;
  const bord = (q: number): P2 => surRue(b.axe, b.long - 0.2, q);
  const y = t.ground(...bord(0)) + 0.05;
  const f = t.face(bord(-h), bord(h), surRue(b.axe, b.long - 6, 0), y);
  const l = 2 * h;
  t.mass.keep(() => {
    for (const [u0, u1] of [[0, l / 2 - 2], [l / 2 + 2, l]] as const) f.block(u0, u1, -0.3, 1.7, -1, 0, 0x4f7a3a, 'rough', true);
    for (const u of [l / 2 - 2, l / 2 + 1.6]) f.block(u, u + 0.4, -0.3, 1.9, -0.45, 0.05, 0xe6dcc4, 'rough', true);
    f.block(l / 2 - 1.6, l / 2 + 1.6, 0.05, 1.6, -0.25, -0.15, 0x4d6b62, 'none', true);
  });
}

/** Chaussées, marquages, séparateurs, pneus et chevrons de tous les carrefours. `libre` : hors du raccourci. */
export function* buildCarrefours(t: Bourg, libre: (p: P2) => boolean, portails: (c: 1 | -1) => readonly (readonly [number, number])[]): Steps<void> {
  for (const b of bouches(t)) {
    raccord(t, b);
    yield;
    marques(t, b, libre);
    if (b.st.ouvre === 'rue' && b.long < 40 && b.st.half === 3.2 && b.c === 1) impasse(t, b);
    // rue qui part presque dans l'axe : l'accotement entre les deux chaussées disparaît
    if (b.st.ouvre === 'rue' && b.r[0] < 2.2) {
      const [a, z] = [b.s0 + TROTTOIR, b.s1 - TROTTOIR];
      const n = Math.max(1, Math.round((z - a) / 2.5));
      for (let i = 0; i < n; i++) {
        const [u, v] = [a + ((z - a) * i) / n, a + ((z - a) * (i + 1)) / n];
        t.paint.poly([t.atY(u, b.c * BORD, 0.03), t.atY(v, b.c * BORD, 0.03), t.atY(v, b.c * 7.3, 0.03), t.atY(u, b.c * 7.3, 0.03)], ROUTE, UP, 'rough');
      }
    }
  }
  for (const c of [1, -1] as const)
    for (const [s0, s1] of ouvertures(t, c)) {
      let from = s0;
      for (const [p, q] of [...portails(c)].sort((a, b) => a[0] - b[0])) {
        if (q <= from || p >= s1) continue;
        if (p > from + 0.4) barriere(t, c, from, p, libre);
        from = q;
      }
      if (from < s1 - 0.4) barriere(t, c, from, s1, libre);
      if (s1 - s0 > 8) for (const s of [s0 - 0.25, s1 + 0.25]) if (libre(t.at(s, c * 7.4))) pneus(t, s, c * 7.45);
      yield;
    }
  for (const [, c, s0, s1] of VIRAGES) for (let k = 0; k < 5; k++) {
    const s = s0 + ((s1 - s0) * k) / 4;
    // jamais un panneau dans la bouche d'un raccourci
    if (libre(t.at(s, c * LIMITE)) && libre(t.at(s, c * (LIMITE + 1.5)))) chevrons(t, s, c, s - 16);
  }
}

/** Partie d'une rue à draper en bande droite : sans ses raccords à la piste. */
export function corps(t: Bourg, st: Street): readonly P2[] {
  const own = bouches(t).filter((b) => b.st === st);
  if (!own.length) return st.pts;
  const long = longueur(st.pts);
  let [a, b] = [0, long];
  for (const q of own) {
    if (q.axe === st.pts) a = Math.max(a, q.u1);
    else b = Math.min(b, long - q.u1);
  }
  if (b - a < 0.3) return [];
  const out: P2[] = [surRue(st.pts, a, 0)];
  let u = 0;
  for (let i = 1; i < st.pts.length; i++) {
    u += Math.hypot(st.pts[i][0] - st.pts[i - 1][0], st.pts[i][1] - st.pts[i - 1][1]);
    if (u > a + 0.5 && u < b - 0.5) out.push(st.pts[i]);
  }
  out.push(surRue(st.pts, b, 0));
  return out;
}

