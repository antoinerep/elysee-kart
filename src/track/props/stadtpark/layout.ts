/**
 * Stadtpark (Hambourg) : plan. Mètres, x vers l'est, z vers le sud, origine 20 m au nord du carrefour Ohlsdorfer Straße ×
 * Ulmenstraße (axes de rues tirés d'OpenStreetMap, © contributeurs OpenStreetMap, ODbL).
 * Ohlsdorfer Straße et la boucle ouest (place, résidence, Himmelstraße) sont à l'échelle 1 ; le parc est raccourci
 * d'environ moitié, ordre des lieux et angles gardés.
 */
import type { ControlPoint } from '../../TrackBuilder';

export type P2 = readonly [number, number];

export const ROAD_HALF_WIDTH = 6;
export const WALL_HALF_WIDTH = 7.4;

/** Tour du planétarium : centre, et axe du parc (cap 112°, celui des vraies allées). */
export const TOWER: P2 = [300, -46];
const AXIS = (112.4 * Math.PI) / 180;
/** Le long du grand axe, en s'éloignant de la tour ; puis vers la gauche (nord-nord-est). */
export const AX: P2 = [Math.sin(AXIS), -Math.cos(AXIS)];
export const AL: P2 = [AX[1], -AX[0]];
/** Repère de la tour : `s` le long de l'axe, `l` à gauche. */
export const park = (s: number, l: number): P2 => [TOWER[0] + AX[0] * s + AL[0] * l, TOWER[1] + AX[1] * s + AL[1] * l];

/** Écart de chaque allée à l'axe, bassin, pelouse, et sommet du demi-tour sur l'axe (abscisses `s`). */
export const ALLEY = 19;
export const BASIN = { from: 40, to: 84, half: 10.4 } as const;
export const LAWN = { from: 90, to: 172 } as const;
export const AXIS_END = 202;

/** Hauteur du parvis du planétarium, descendue par les marches jusqu'au bassin. */
export const TERRACE = 2.2;

/** Sommet de l'épingle, au bout de l'Ulmenstraße. */
const FORK: P2 = [4.1, 20.7];
/** Ligne de départ : Ohlsdorfer Straße, sens sud-ouest, assez loin de l'épingle pour que la grille soit en ligne droite. */
export const START: P2 = [-48.8, 70.4];

interface Corner {
  p: P2;
  r: number;
}
const c = (p: P2, r: number): Corner => ({ p, r });
/** Sommets du tracé et rayon des arrondis (m). */
const CORNERS: readonly Corner[] = [
  c([-117, 134.6], 34), // bord nord de la place
  c([-225, 146], 17), // angle de l'Alsterdorfer Straße
  c([-204, 97], 60), // allée de service
  c([-187, 13], 16), // première cour
  c([-107, 7], 16), // seconde cour
  c([-107, -59.4], 17), // sortie du passage couvert, Himmelstraße
  c([45, -68], 30), // carrefour, vers le Linnering
  c([80, -121], 19), // entrée du parc
  c([150, -112], 19), // haut du Linnering
  c([131, -47], 17), // pavillon, allée du bois
  c(park(-39, -42), 26), // pied de la tour
  c(park(-39, 38), 27),
  c(park(12, 38), 40),
  c(park(46, ALLEY), 60), // bas des marches, bassin
  c(park(AXIS_END, ALLEY), 18.9),
  c(park(AXIS_END, -ALLEY), 18.9),
  c(park(27, -ALLEY), 20), // on quitte l'axe devant la tour
  c([291, 74], 21),
  c([196, 97], 34),
  c([112, 70], 46),
  c([30.5, 109], 20), // Ulmenstraße
  c(FORK, 21), // épingle de la fourche
];

/** Axe du tracé : droites et arcs, un point tous les 5 m environ, à partir de la ligne de départ. */
function fillet(from: P2, corners: readonly Corner[], to: P2): P2[] {
  const out: P2[] = [];
  const line = (a: P2, b: P2): void => {
    const k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5));
    for (let i = 0; i < k; i++) out.push([a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k]);
  };
  let at = from;
  corners.forEach(({ p: [x, z], r }, i) => {
    const a = i ? corners[i - 1].p : from;
    const b = i + 1 < corners.length ? corners[i + 1].p : to;
    const la = Math.hypot(x - a[0], z - a[1]);
    const lb = Math.hypot(b[0] - x, b[1] - z);
    const u: P2 = [(x - a[0]) / la, (z - a[1]) / la];
    const v: P2 = [(b[0] - x) / lb, (b[1] - z) / lb];
    const turn = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]);
    const T = r * Math.tan(Math.abs(turn) / 2);
    const p0: P2 = [x - u[0] * T, z - u[1] * T];
    line(at, p0);
    // centre de l'arc : à droite (+) ou à gauche (−) du sens de marche
    const s = Math.sign(turn);
    const cx = p0[0] - u[1] * r * s;
    const cz = p0[1] + u[0] * r * s;
    const k = Math.max(1, Math.round((Math.abs(turn) * r) / 3.5));
    for (let j = 0; j < k; j++) {
      const g = (turn * j) / k;
      const rx = p0[0] - cx;
      const rz = p0[1] - cz;
      out.push([cx + rx * Math.cos(g) - rz * Math.sin(g), cz + rx * Math.sin(g) + rz * Math.cos(g)]);
    }
    at = [x + v[0] * T, z + v[1] * T];
  });
  line(at, to);
  return out;
}

/** Position dans le repère de la tour. */
export const toPark = (x: number, z: number): [s: number, l: number] => {
  const dx = x - TOWER[0];
  const dz = z - TOWER[1];
  return [dx * AX[0] + dz * AX[1], dx * AL[0] + dz * AL[1]];
};

export const CENTER: P2[] = fillet(START, CORNERS, START);

/** Marches du bassin, abscisses `s` du repère de la tour. */
export const STEPS = { from: 22, to: 33 } as const;
/** Hauteur de la résidence : son jardin est sur dalle, au-dessus des garages. */
export const PODIUM = 1.2;
/** Marches de la cour, du haut vers le bas : on y saute. */
/** Pied des marches relevé de 4 cm : la courbe lissée ne passe pas sous la pelouse. */
const FOOT = 0.04;
export const COURT_STEPS = { from: [-160, 11], to: [-146, 9.9] } as const satisfies Record<string, P2>;
/** Hauteur de la piste : montée douce par le bois, parvis, puis marches ; même chose, plus bas, pour la résidence. */
function withHeights(line: readonly P2[]): ControlPoint[] {
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const near = (p: P2): number => {
    let best = 0;
    line.forEach(([x, z], i) => {
      if (Math.hypot(x - p[0], z - p[1]) < Math.hypot(line[best][0] - p[0], line[best][1] - p[1])) best = i;
    });
    return cum[best];
  };
  const [up0, up1, down0, down1] = [park(-105, -45), park(-45, -36), park(STEPS.from, 34), park(STEPS.to, 27)].map(near);
  const ramp = (s: number, a: number, b: number): number => {
    const t = Math.max(0, Math.min(1, (s - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const [in0, in1, out0, out1] = [[-213, 118] as const, [-199, 73] as const, COURT_STEPS.from, COURT_STEPS.to].map(near);
  return line.map(
    ([x, z], i) => [x, TERRACE * ramp(cum[i], up0, up1) * (1 - ramp(cum[i], down0, down1)) + PODIUM * ramp(cum[i], in0, in1) * (1 - ramp(cum[i], out0, out1)) + (cum[i] === out1 ? FOOT : 0), z] as const,
  );
}
export const CONTROL_POINTS: ControlPoint[] = withHeights(CENTER);

/** Raccourci : sentier du bois, qui coupe le grand virage du sud. */
export const LANE_HALF = 4.2;
export function lanePath(): P2[] {
  const from: P2 = [302, 17];
  return [...fillet(from, [c([277, 45], 34), c([205, 73], 90)], [150, 80.5]), [150, 80.5]];
}

/** Second raccourci : sentier étroit en travers du jardin de la résidence, qui rejoint la cour après les marches. */
export const GARDEN_HALF = 3.1;
/** Abscisse du sentier où il quitte la dalle, vers la cour basse. */
export const GARDEN_DROP = 52;
export function gardenPath(): P2[] {
  const from: P2 = [-197.5, 64.9];
  return [...fillet(from, [c([-146, 9.9], 40)], [-122, 8.1]), [-122, 8.1]];
}

/** Part du tour (0 à 1) d'un point de l'axe. */
export function tAt(p: P2): number {
  let total = 0;
  let best = Infinity;
  let at = 0;
  CENTER.forEach((a, i) => {
    const b = CENTER[(i + 1) % CENTER.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const f = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (len * len)));
    const d = Math.hypot(a[0] + (b[0] - a[0]) * f - p[0], a[1] + (b[1] - a[1]) * f - p[1]);
    if (d < best) {
      best = d;
      at = total + len * f;
    }
    total += len;
  });
  return at / total;
}

/** Limites des revêtements : dalles de la résidence, pavés (Himmelstraße, Linnering), allées du parc, bitume de l'Ulmenstraße. */
export const SURFACE_LIMITS = { court: [-203, 95], cobbles: [-107, -24], park: [146, -44], street: [58, 95] } as const satisfies Record<string, P2>;
/** Stade à l'ouest de la tour : centre et demi-axes de la piste rouge. */
export const STADIUM = { x: 210, z: -99, rx: 25, rz: 40 } as const;
/** Pataugeoire et plage de sable, au sud du bois. */
export const POOL = { x: 246, z: 119, rx: 30, rz: 13 } as const;
