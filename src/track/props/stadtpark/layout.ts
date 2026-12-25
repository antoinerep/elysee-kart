/**
 * Stadtpark (Hambourg) : plan. Mètres, x vers l'est, z vers le sud. Boucle dessinée sur les vraies rues, toutes relevées
 * en vues de rue : Ohlsdorfer Straße, place, Alsterdorfer Straße, Himmelstraße, Ohlsdorfer nord, Jahnring, Otto-Wels-Straße,
 * allées du planétarium, Otto-Wels sud, Südring, Grasweg, Ulmenstraße. Axes et emprises : © contributeurs OpenStreetMap
 * (ODbL), resserrés : ville à 75 %, parc à 50 %, ordre des lieux et angles gardés.
 */
import type { ControlPoint } from '../../TrackBuilder';

export type P2 = readonly [number, number];

export const ROAD_HALF_WIDTH = 6;
export const WALL_HALF_WIDTH = 7.4;

/** Tour du planétarium : centre, et axe du parc (cap 123° une fois le plan resserré). */
export const TOWER: P2 = [259, -90];
const AXIS = (122.9 * Math.PI) / 180;
/** Le long du grand axe, en s'éloignant de la tour ; puis vers la gauche (nord-est). */
export const AX: P2 = [Math.sin(AXIS), -Math.cos(AXIS)];
export const AL: P2 = [AX[1], -AX[0]];
/** Repère de la tour : `s` le long de l'axe, `l` à gauche. */
export const park = (s: number, l: number): P2 => [TOWER[0] + AX[0] * s + AL[0] * l, TOWER[1] + AX[1] * s + AL[1] * l];
/** Position dans le repère de la tour. */
export const toPark = (x: number, z: number): [s: number, l: number] => {
  const dx = x - TOWER[0];
  const dz = z - TOWER[1];
  return [dx * AX[0] + dz * AX[1], dx * AL[0] + dz * AL[1]];
};

/** Écart de chaque allée à l'axe, bassin, pelouse, et abscisse de la rue qui coupe le bout de l'axe. */
export const ALLEY = 19;
export const BASIN = { from: 40, to: 84, half: 10.4 } as const;
export const LAWN = { from: 90, to: 176 } as const;
export const AXIS_END = 192;

/** Hauteur du parvis du planétarium, descendue par les marches jusqu'au bassin. */
export const TERRACE = 2.2;

/** Fourche, au bout de l'Ulmenstraße. */
export const FORK: P2 = [2.3, 15];
/** Ligne de départ : Ohlsdorfer Straße, sens sud-ouest, assez loin de la fourche pour que la grille soit en ligne droite. */
export const START: P2 = [-55.4, 67.4];

interface Corner {
  p: P2;
  r: number;
}
const c = (p: P2, r: number): Corner => ({ p, r });
/** Sommets du tracé et rayon des arrondis (m). */
const CORNERS: readonly Corner[] = [
  c([-107.7, 114.8], 38), // la place
  c([-165, 112], 26), // Alsterdorfer Straße
  c([-198, 59], 120),
  c([-233.8, -23.8], 18), // Himmelstraße
  c([30, -54], 45), // Ohlsdorfer Straße, vers le nord
  c([111, -139], 200),
  c([188, -202], 70), // Jahnring
  c([238, -213], 150),
  c([410.8, -230.8], 19), // Otto-Wels-Straße, à travers la forêt
  c([433, -145], 200),
  c([449, -94.6], 60),
  c([442, -56], 200),
  c(park(AXIS_END + 1, ALLEY), 17), // allée nord du grand axe
  c(park(46, ALLEY), 60),
  c(park(12, 38), 40),
  c(park(-39, 38), 27), // derrière la tour
  c(park(-39, -38), 27),
  c(park(12, -38), 40),
  c(park(46, -ALLEY), 60), // bas des marches, bassin
  c(park(183, -ALLEY), 24), // Otto-Wels-Straße, vers le sud
  c([404.6, 88], 90),
  c([403, 113], 120),
  c([412, 160], 160),
  c([460, 265], 200),
  c([474, 312], 30),
  c([471, 338], 17.5), // Südring
  c([416, 326], 60),
  c([389, 301], 90),
  c([351, 244], 40), // le grand virage à gauche
  c([318, 226.5], 50),
  c([222, 251], 150), // Grasweg
  c([146, 270], 300),
  c([62.4, 291], 18), // Ulmenstraße
  c([33.5, 150], 400),
  c([16, 67], 400),
  c(FORK, 18.5), // la fourche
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

export const CENTER: P2[] = fillet(START, CORNERS, START);

/** Marches au bord du bassin, abscisses `s` du repère de la tour (côté sud, l < 0). */
export const STEPS = { from: 22, to: 33 } as const;
/** Hauteur de la piste : montée douce le long du bassin, parvis, tour du planétarium, puis marches. */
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
  const [up0, up1, down0, down1] = [park(58, 20), park(12, 36), park(STEPS.from, -34), park(STEPS.to, -27)].map(near);
  const ramp = (s: number, a: number, b: number): number => {
    const t = Math.max(0, Math.min(1, (s - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  return line.map(([x, z], i) => [x, TERRACE * ramp(cum[i], up0, up1) * (1 - ramp(cum[i], down0, down1)), z] as const);
}
export const CONTROL_POINTS: ControlPoint[] = withHeights(CENTER);

/** Raccourci : vrai sentier du parc, de l'allée sud à l'Otto-Wels-Straße, à travers bois (relevé OpenStreetMap). */
export const LANE_HALF = 4.2;
export function lanePath(): P2[] {
  const end: P2 = [429.4, 206.4];
  const corners = [c([329.5, -17], 24), c([321, 35], 60), c([328, 52], 60), c([341, 86], 60), c([379, 129], 50), c([388, 152], 80), c([405, 184], 40)];
  return [...fillet(park(68, -ALLEY - 1.8), corners, end), end];
}

/** Contour du Stadtpark, de l'Ohlsdorfer Straße au Südring. */
const PARK: readonly P2[] = [[56, -62], [190, -194], [300, -206], [402, -216], [560, -235], [560, 330], [486, 330], [472, 345], [416, 334], [383, 305], [346, 250], [318, 234], [222, 258], [135, 280], [118, 215], [128, 110], [105, 30], [56, -50]];
export function inPark(x: number, z: number): boolean {
  let odd = false;
  PARK.forEach(([ax, az], i) => {
    const [bx, bz] = PARK[(i + 1) % PARK.length];
    if (az > z !== bz > z && x < ax + ((z - az) * (bx - ax)) / (bz - az)) odd = !odd;
  });
  return odd;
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

/** Changements de revêtement, dans l'ordre du tour : pavés de la place, asphalte, pavés de la Himmelstraße, asphalte, allées de gravier, asphalte. */
export const SURFACE_LIMITS = { square: [-92, 100], asphalt: [-121, 113], alster: [-181, 86], cobbles: [-216, -26], ohls: [24, -52], gravel: [437, -28], wels: [409, 30], gras: [133, 273] } as const satisfies Record<string, P2>;
