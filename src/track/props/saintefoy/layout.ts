/**
 * Sainte-Foy-lès-Lyon : plan. Relevé réel en mètres (x vers l'est, y vers le nord, OpenStreetMap, © contributeurs
 * OpenStreetMap, ODbL), puis repère du jeu : même origine, échelle `SCALE`, x vers l'est, z vers le SUD (z = −y). La
 * droite réelle reste donc la droite du pilote. L'ordre des lieux, les rues et les maisons sont relevés. Inventés : la
 * traversée du domaine puis du terrain de sport (murets ouverts pour la course), l'écart du parking.
 */
import type { ControlPoint } from '../../TrackBuilder';

export type P2 = readonly [number, number];

/** 1 600 m réels, 1 780 m environ en jeu : de quoi loger une chaussée de 11 m sans pousser les maisons. */
export const SCALE = 1.1;
/** Point du plan réel (est, nord) → repère du jeu (x, z). */
export const real = (east: number, north: number): P2 => [east * SCALE, -north * SCALE];

export const ROAD_HALF_WIDTH = 5.6;
export const WALL_HALF_WIDTH = 6.9;

/** Repère du grand bâtiment : milieu de son corps central, `u` le long de lui (vers le sud-est), `v` vers les jardins. */
const DOMAINE: P2 = [-299.8, 44.3];
export const ANGLE = 0.961;
const [UX, UZ] = [Math.cos(ANGLE), Math.sin(ANGLE)];
export const plan = (u: number, v: number): P2 => [DOMAINE[0] + UX * u - UZ * v, DOMAINE[1] + UZ * u + UX * v];
/** Inverse de `plan`. */
export const unplan = (x: number, z: number): P2 => [(x - DOMAINE[0]) * UX + (z - DOMAINE[1]) * UZ, -(x - DOMAINE[0]) * UZ + (z - DOMAINE[1]) * UX];
/** Terrain de sport, dans le même repère. */
export const STADE = { u0: 0, u1: 70.5, v0: -216, v1: -98.4 } as const;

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
  { name: 'hangar', at: plan(68, 117), r: 24 }, // bord ouest des jardins, sur le parking rose
  { name: 'nord', at: plan(-64, 117), r: 24 }, // le long du bois, sous le pignon nord
  { name: 'chevet', at: plan(-64, -46), r: 20 }, // cour derrière la chapelle
  { name: 'stade', at: plan(2, -58), r: 24 }, // élan vers le terrain, qu'on traverse en diagonale
  { name: 'touche', at: plan(83, -213), r: 50 }, // allée de l'école
  T('ecole', -6, 59, 20), // rue droite
  T('carrefour', -162.3, 200.5, 20), // étoile de la grande rue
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

/** Altitudes relevées (m, départ = 0), adoucies : moins de 5 m d'écart sur tout le tour. */
const HEIGHTS: readonly (readonly [s: number, y: number])[] = (() => {
  const S = (n: string): number => sAt(turn(n));
  return [
    [0, 0], [S('rue'), -1.4], [S('coin'), -3], [S('hangar'), -3.3], [S('nord'), -4], [S('chevet'), -1.6], [S('stade'), -0.3], [S('stade') + 20, 0], [S('touche'), 0],
    [S('ecole'), 0.6], [S('carrefour') - 90, 0.2], [S('carrefour'), -1.1], [S('primeur'), -0.9], [S('chantier'), -0.5], [S('entree'), 0], [LENGTH, 0],
  ];
})();
/** Interpolation cubique monotone (Fritsch-Carlson) d'un profil. */
function profil(h: readonly (readonly [s: number, y: number])[], s: number): number {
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
/** Altitude de la piste à l'abscisse `s`. */
export const heightAt = (s: number): number => profil(HEIGHTS, s);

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

/** Point à `lat` de l'axe (droite +), abscisse `s`. */
function surAxe(s: number, lat: number): P2 {
  let u = s;
  let i = 0;
  while (i < AXIS.length - 2 && u > len(sub(AXIS[i + 1], AXIS[i]))) u -= len(sub(AXIS[i + 1], AXIS[i++]));
  const [x, z] = heading(AXIS[i], AXIS[i + 1]);
  return [AXIS[i][0] + x * u - z * lat, AXIS[i][1] + z * u + x * lat];
}

/**
 * Raccourci discret : l'ancien chemin du bois. Il quitte la piste par une trouée entre les arbres, descend en lacets
 * (imaginés) sur la terre, puis remonte la vraie rue entre ses murs de galets et de lierre jusqu'à l'étoile de la grande rue.
 * `half` : demi-largeur entre les talus ; `trace` : demi-largeur roulée, au-delà le sous-bois freine.
 */
export const BOIS = { half: 3.6, trace: 2.5, s0: 627, s1: 1285 } as const;
const LACETS: readonly (Turn & { readonly y: number })[] = [
  { name: 'trouee', at: [-373, -17], r: 18, y: -6.2 },
  { name: 'epingle', at: [-434, -7], r: 14, y: -10 },
  { name: 'retour', at: [-434, -39], r: 14, y: -12.4 },
  { name: 'soutien', at: [-379, -41], r: 15, y: -15.8 },
  { name: 'galets', at: [-371, -76], r: 20, y: -18 },
  { name: 'lierre', at: [-332.2, -105.6], r: 120, y: -15 },
  { name: 'coude', at: [-291.5, -143], r: 90, y: -10.8 },
  { name: 'village', at: [-268.4, -158.4], r: 150, y: -8.2 },
];
/** Axe du chemin, un point tous les 3,5 m environ : x, altitude, z. */
export const BOIS_AXE: readonly (readonly [number, number, number])[] = (() => {
  const [a, b] = [surAxe(BOIS.s0, -3), surAxe(BOIS.s1, -3)];
  const pts = [...rounded(a, LACETS, b, 3.5), b];
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + len(sub(pts[i], pts[i - 1])));
  const total = cum[cum.length - 1];
  const at = (p: P2): number => {
    let best = 0;
    pts.forEach((q, i) => {
      if (len(sub(q, p)) < len(sub(pts[best], p))) best = i;
    });
    return cum[best];
  };
  const [y0, y1] = [heightAt(BOIS.s0), heightAt(BOIS.s1)];
  const h = [[0, y0], [9, y0], ...LACETS.map((q) => [at(q.at), q.y] as const), [total - 26, y1], [total, y1]] as const;
  return pts.map(([x, z], i) => [x, profil(h as readonly (readonly [number, number])[], cum[i]), z] as const);
})();
/** Longueur du chemin (m). */
export const BOIS_LONG = BOIS_AXE.reduce((l, [x, , z], i) => (i ? l + Math.hypot(x - BOIS_AXE[i - 1][0], z - BOIS_AXE[i - 1][2]) : 0), 0);
/** Abscisse le long du chemin (m) où la terre laisse place à la vieille rue. */
export const BOIS_TERRE = ((): number => {
  let l = 0;
  for (let i = 1; i < BOIS_AXE.length && Math.hypot(BOIS_AXE[i][0] + 364, BOIS_AXE[i][2] + 81) > 3; i++) l += Math.hypot(BOIS_AXE[i][0] - BOIS_AXE[i - 1][0], BOIS_AXE[i][2] - BOIS_AXE[i - 1][2]);
  return l;
})();
