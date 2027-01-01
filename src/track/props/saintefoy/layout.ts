/**
 * Sainte-Foy-lès-Lyon : plan. Relevé réel en mètres (x vers l'est, y vers le nord, OpenStreetMap, © contributeurs
 * OpenStreetMap, ODbL), puis repère du jeu : même origine, échelle `SCALE`, x vers l'est, z vers le SUD (z = −y). La
 * droite réelle reste donc la droite du pilote. L'ordre des lieux, les rues et les maisons sont relevés. Inventés : le
 * passage dans les jardins autour du bassin, les lacets du bois (le bois et son dénivelé sont vrais), l'écart du parking.
 */
import type { ControlPoint } from '../../TrackBuilder';

export type P2 = readonly [number, number];

/** 1 430 m réels, 1 670 m environ en jeu : de quoi loger une chaussée de 11 m sans pousser les maisons. */
export const SCALE = 1.1;
/** Point du plan réel (est, nord) → repère du jeu (x, z). */
export const real = (east: number, north: number): P2 => [east * SCALE, -north * SCALE];

export const ROAD_HALF_WIDTH = 5.6;
export const WALL_HALF_WIDTH = 6.9;

/** Carrefours et coudes, dans le sens de la course : rayon de l'arrondi en jeu (m), altitude par rapport au départ (m). */
interface Turn {
  readonly name: string;
  readonly at: P2;
  readonly r: number;
}
const T = (name: string, east: number, north: number, r: number): Turn => ({ name, at: real(east, north), r });

export const TURNS: readonly Turn[] = [
  T('rue', -125.8, -96.1, 400),
  T('coin', -264, -199, 14), // on quitte la rue pour l'allée du domaine
  T('hangar', -324, -156, 24),
  T('grille', -339, -139, 20), // entrée des jardins à la française
  T('bassin', -298, -93, 22), // tour du bassin, face à la cour du grand bâtiment (inventé)
  T('cour', -311, -56, 22),
  T('terrasse', -345, -62, 40),
  T('bois1', -380, -47, 24), // le bois : lacets imaginés
  T('bois2', -424, -16, 20),
  T('bois3', -369, 9, 20),
  T('bois4', -388, 50, 16), // mur de soutènement
  T('galets', -343.9, 65, 60),
  T('lierre', -302.1, 95.9, 120),
  T('village', -244, 143.5, 150),
  T('carrefour', -160, 202, 90), // étoile de la grande rue
  T('primeur', -131, 221, 90),
  T('chantier', -84, 250.5, 200),
  T('entree', -37, 280, 14), // entrée du parking
  T('parking', 13, 239, 26), // écart autour d'un îlot d'herbe
  T('ilot', 10, 202, 30),
  T('magasin', 43, 164, 60), // début de la ruelle
  T('angle', 112, 86, 13.5),
  T('fonds', 61.8, 41.7, 300), // dernier carrefour
];

const sub = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];
const len = (a: P2): number => Math.hypot(a[0], a[1]);
export const turn = (name: string): P2 => {
  const t = TURNS.find((x) => x.name === name);
  if (!t) throw new Error(`Carrefour inconnu : ${name}`);
  return t.at;
};
const heading = (a: P2, b: P2): P2 => {
  const d = sub(b, a);
  return [d[0] / len(d), d[1] / len(d)];
};

/** Ligne de départ et d'arrivée : au droit de la maison crème. */
export const START: P2 = real(4.5, -4.1);

/** Ligne brisée à sommets arrondis : droites et arcs, un point tous les `step` m environ, sans le dernier. */
export function rounded(from: P2, corners: readonly Turn[], to: P2, step: number): P2[] {
  const out: P2[] = [];
  const line = (a: P2, b: P2): void => {
    const k = Math.max(1, Math.round(len(sub(b, a)) / step));
    for (let i = 0; i < k; i++) out.push([a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k]);
  };
  let at = from;
  corners.forEach(({ at: [x, z], r }, i) => {
    const d = heading(i > 0 ? corners[i - 1].at : from, [x, z]);
    const e = heading([x, z], i + 1 < corners.length ? corners[i + 1].at : to);
    const a = Math.atan2(d[0] * e[1] - d[1] * e[0], d[0] * e[0] + d[1] * e[1]);
    const cut = r * Math.tan(Math.abs(a) / 2);
    const s = Math.sign(a);
    const p0: P2 = [x - d[0] * cut, z - d[1] * cut];
    line(at, p0);
    const [cx, cz] = [p0[0] - d[1] * r * s, p0[1] + d[0] * r * s];
    const k = Math.max(1, Math.round((Math.abs(a) * r) / (step * 0.7)));
    for (let j = 0; j < k; j++) {
      const q = (a * j) / k;
      const [rx, rz] = [p0[0] - cx, p0[1] - cz];
      out.push([cx + rx * Math.cos(q) - rz * Math.sin(q), cz + rx * Math.sin(q) + rz * Math.cos(q)]);
    }
    at = [x + e[0] * cut, z + e[1] * cut];
  });
  line(at, to);
  return out.filter((p, i) => i === 0 || len(sub(p, out[i - 1])) > 1.2);
}

/** Axe du tracé, un point tous les 5 m environ, à partir de la ligne de départ. */
export const AXIS = rounded(START, TURNS, START, 5);
export const LENGTH = AXIS.reduce((l, a, i) => l + len(sub(AXIS[(i + 1) % AXIS.length], a)), 0);

/** Abscisse (m) du point de l'axe le plus proche. */
export function sAt(p: P2): number {
  let total = 0;
  let best = Infinity;
  let at = 0;
  AXIS.forEach((a, i) => {
    const e = sub(AXIS[(i + 1) % AXIS.length], a);
    const l = len(e);
    const f = Math.max(0, Math.min(1, ((p[0] - a[0]) * e[0] + (p[1] - a[1]) * e[1]) / (l * l)));
    const d = Math.hypot(a[0] + e[0] * f - p[0], a[1] + e[1] * f - p[1]);
    if (d < best) {
      best = d;
      at = total + l * f;
    }
    total += l;
  });
  return at;
}
/** Position relative (0 à 1) du point de la piste le plus proche. */
export const tAt = (p: P2): number => sAt(p) / LENGTH;
/** Position relative à la fraction `f` du tronçon qui va du carrefour `a` au carrefour `b`. */
export const between = (a: string, b: string, f: number): number => {
  const [p, q] = [a === 'depart' ? START : turn(a), b === 'depart' ? START : turn(b)];
  return tAt([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]);
};

/** Altitudes relevées (m, départ = 0), adoucies : plateau du domaine, 21 m de descente dans le bois, longue remontée. */
const HEIGHTS: readonly (readonly [s: number, y: number])[] = (() => {
  const S = (n: string): number => sAt(turn(n));
  return [
    [0, 0], [S('rue'), -1.4], [S('coin'), -3], [S('grille'), -3.6], [S('terrasse'), -4.2], [S('bois1') - 6, -5.6],
    [S('bois4') - 12, -23.8], [S('bois4') + 16, -25], [S('lierre'), -20.4], [(S('lierre') + S('village')) / 2, -16], [S('village'), -11.4],
    [(S('village') + S('carrefour')) / 2, -6.4], [S('carrefour'), -2.6], [S('primeur'), -1.5], [S('chantier'), -0.7], [S('entree'), 0], [LENGTH, 0],
  ];
})();
/** Altitude à l'abscisse `s` : interpolation cubique monotone (Fritsch-Carlson). */
export function heightAt(s: number): number {
  const h = HEIGHTS;
  const n = h.length;
  let i = 0;
  while (i < n - 2 && s > h[i + 1][0]) i++;
  const slope = (k: number): number => (h[k + 1][1] - h[k][1]) / (h[k + 1][0] - h[k][0]);
  const tangent = (k: number): number => {
    if (k === 0 || k === n - 1) return 0;
    const [a, b] = [slope(k - 1), slope(k)];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const d = h[i + 1][0] - h[i][0];
  const u = Math.max(0, Math.min(1, (s - h[i][0]) / d));
  const [u2, u3] = [u * u, u * u * u];
  return (2 * u3 - 3 * u2 + 1) * h[i][1] + (u3 - 2 * u2 + u) * d * tangent(i) + (3 * u2 - 2 * u3) * h[i + 1][1] + (u3 - u2) * d * tangent(i + 1);
}

export const CONTROL_POINTS: ControlPoint[] = (() => {
  let s = 0;
  return AXIS.map((p, i) => {
    if (i > 0) s += len(sub(p, AXIS[i - 1]));
    return [p[0], heightAt(s), p[1]] as const;
  });
})();

/** Raccourci : le passage de service qui longe le chantier, puis la sortie des camions sur le parking. */
export const LANE = { half: 4.3 } as const;
export function lanePath(): P2[] {
  const c = (name: string, east: number, north: number, r: number): Turn => ({ name, at: real(east, north), r });
  const end = real(23, 189);
  return [...rounded(real(-99, 241), [c('passage', -76, 241, 27), c('arriere', -58, 210, 27), c('sortie', -2, 206, 50)], end, 3.5), end];
}
