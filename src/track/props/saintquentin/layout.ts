/**
 * Saint-Quentin : plan. Relevé réel en mètres (x vers l'est, y vers le nord, OpenStreetMap, © contributeurs
 * OpenStreetMap, ODbL), puis repère du jeu : même origine, échelle `SCALE`, x vers l'est, z vers le SUD (z = −y). La
 * droite réelle reste donc la droite du pilote. Seules les largeurs sont élargies pour douze karts.
 */
import type { ControlPoint } from '../../TrackBuilder';

export type P2 = readonly [number, number];

/** Compression du plan : 2 600 m réels, 1 750 m environ en jeu. */
export const SCALE = 0.67;
/** Point du plan réel (est, nord) → repère du jeu (x, z). */
export const real = (east: number, north: number): P2 => [east * SCALE, -north * SCALE];

export const ROAD_HALF_WIDTH = 5.6;
export const WALL_HALF_WIDTH = 6.9;
export const FACADE = 9.1;

/** Carrefours et coudes du trajet réel, dans le sens de la course, avec le rayon de l'arrondi en jeu (m). */
interface Turn {
  readonly name: string;
  readonly at: P2;
  readonly r: number;
}

/** Rond-point contourné par la droite (îlot à main gauche) : centre réel et rayon de l'axe en jeu. */
export const ROUNDABOUTS = {
  crommelin: { at: real(-60, 174), r: 14.5 },
} as const;
/** Rayon de l'îlot central, muret compris. */
export const ISLAND = 14.5 - WALL_HALF_WIDTH - 0.1;
/** Kiosque à musique du parc, au centre de son anneau d'allées : contourné par la gauche (kiosque à main droite). */
export const KIOSK = { at: real(309, 25), r: 18.5 } as const;

const T = (name: string, east: number, north: number, r: number): Turn => ({ name, at: real(east, north), r });

const TURNS_IN: readonly (Turn | { round: string; at: P2; r: number; side: 1 | -1 })[] = [
  T('mulot', -162, 376, 15), // face à la maison jaune, à droite
  T('pompidou', -23.3, 290.8, 13),
  T('pompidouBas', -61, 216, 12),
  { round: 'crommelin', ...ROUNDABOUTS.crommelin, side: 1 },
  T('boulevard', 92, 205, 90),
  T('parc', 181, 224, 15), // on quitte le boulevard pour la grande allée
  T('alleeBas', 272, 80.5, 34),
  { round: 'kiosque', ...KIOSK, side: -1 },
  T('moulin', 247, -31.5, 60),
  T('jacobins', 126, -69, 12.5),
  T('jacobinsCoude', 147, -112, 50),
  T('jacobinsBas', 155, -212, 34),
  T('gouvernement', 183, -258, 12),
  T('gouvernementCoude', 270, -246, 14),
  T('frereuse', 327, -340, 13),
  T('moine', 283, -364, 11.5),
  T('chevalier', 304.5, -420, 12.5),
  T('nordet', 166, -457, 15), // tour ouest de la basilique
  T('raspail', 62, -316, 90),
  T('serurier', -60, -118, 90),
  T('richelieu', -180, 66, 90),
  T('florimond', -234, 127, 40),
  T('depart', -258.5, 184, 17), // entrée de la rue du départ
];

const sub = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];
const len = (a: P2): number => Math.hypot(a[0], a[1]);

/** Sommet dont l'arrondi de rayon `r` est exactement le cercle du rond-point : croisement des deux tangentes venues de `a` et de `b`. */
function aroundIsland(a: P2, c: P2, r: number, b: P2, side: 1 | -1): P2 {
  // îlot à gauche (`side` = 1) : la tangente s'écarte vers la droite du sens de marche (+x → +z)
  const tangent = (from: P2, sign: number): { p: P2; d: P2 } => {
    const v = sub(c, from);
    const q = Math.asin(r / len(v)) * sign;
    const d: P2 = [(v[0] * Math.cos(q) - v[1] * Math.sin(q)) / len(v), (v[0] * Math.sin(q) + v[1] * Math.cos(q)) / len(v)];
    return { p: from, d };
  };
  const s = tangent(a, side);
  const e = tangent(b, -side);
  const w = sub(e.p, s.p);
  const k = (w[0] * e.d[1] - w[1] * e.d[0]) / (s.d[0] * e.d[1] - s.d[1] * e.d[0]);
  return [s.p[0] + s.d[0] * k, s.p[1] + s.d[1] * k];
}

export const TURNS: readonly Turn[] = TURNS_IN.map((t, i) => {
  if (!('round' in t)) return t;
  return { name: t.round, r: t.r, at: aroundIsland(TURNS_IN[i - 1].at, t.at, t.r, TURNS_IN[i + 1].at, t.side) };
});
export const turn = (name: string): P2 => {
  const t = TURNS.find((x) => x.name === name);
  if (!t) throw new Error(`Carrefour inconnu : ${name}`);
  return t.at;
};

const heading = (a: P2, b: P2): P2 => {
  const d = sub(b, a);
  return [d[0] / len(d), d[1] / len(d)];
};
/** Sens de la rue du départ, vers la maison jaune. */
export const FINAL = heading(turn('depart'), turn('mulot'));
/** Ligne de départ et d'arrivée : au bout de la rue, 24 m avant le carrefour. */
export const START: P2 = [turn('mulot')[0] - FINAL[0] * 25, turn('mulot')[1] - FINAL[1] * 25];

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
export const CONTROL_POINTS: ControlPoint[] = AXIS.map(([x, z]) => [x, 0, z] as const);
export const LENGTH = AXIS.reduce((l, a, i) => l + len(sub(AXIS[(i + 1) % AXIS.length], a)), 0);

/** Position relative (0 à 1) du point de la piste le plus proche. */
export function tAt(p: P2): number {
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
  return at / total;
}
/** Position relative à la fraction `f` du tronçon qui va du carrefour `a` au carrefour `b`. */
export const between = (a: string, b: string, f: number): number => {
  const [p, q] = [turn(a), turn(b)];
  return tAt([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]);
};

/**
 * Raccourci : tout droit par la place des Enfants de Chœur au lieu de tourner à gauche, puis l'allée du parking au sud
 * de la basilique, jusqu'à la rue Quentin de La Tour. La basilique reste à plus de 9 m du bord de l'allée.
 */
export const LANE = { half: 4.3 } as const;
export function lanePath(): P2[] {
  const c = (name: string, east: number, north: number, r: number): Turn => ({ name, at: real(east, north), r });
  const end = real(203, -447.5);
  return [...rounded(real(305, -352), [c('place', 243, -385, 30), c('allee', 224, -434, 30)], end, 3.5), end];
}
