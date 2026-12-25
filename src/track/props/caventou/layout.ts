/**
 * Caventou (Lille-Sud) : plan. Repère réel en mètres, origine au carrefour Caventou × Abélard, x vers l'est, z vers le
 * sud (carrefours calculés à partir d'OpenStreetMap, © contributeurs OpenStreetMap, ODbL).
 * Longueurs et caps des rues : à l'échelle 1. Seule la largeur change (`REAL_FACADES` et `ROAD_HALF_WIDTH`).
 */
import type { ControlPoint } from '../../TrackBuilder';

export type P2 = readonly [number, number];

/** Carrefours réels (axes de chaussée). */
export const NODES = {
  cavAbe: [0, 0],
  leAbe: [46.3, 11.2],
  miAbe: [137.2, 33.5],
  cavBer: [-44.4, 110.5],
  leBer: [0.9, 127.2],
  miBer: [68.4, 160.4],
  arBer: [189, 224],
  spBer: [225, 234],
  spAbe: [322, 77],
} as const satisfies Record<string, P2>;

/** Rue d'Arsonval : repère de la grande barre et de l'école. u vers le nord-est, lat vers l'est. */
const ARS = { x: 145, z: 379, dx: 0.522, dz: -0.853 } as const;
export const ars = (u: number, lat: number): P2 => [ARS.x + ARS.dx * u - ARS.dz * lat, ARS.z + ARS.dz * u + ARS.dx * lat];

/** Mesures réelles des rues (OSM et BD TOPO) : longueur (m), cap (degrés, nord = 0, est = 90) dans le sens de la course. */
export const REAL_STREETS = {
  caventou: { from: 'cavAbe', to: 'cavBer', length: 119, heading: 202 },
  abelard: { from: 'leAbe', to: 'miAbe', length: 94, heading: 104 },
  michelAnge: { from: 'miAbe', to: 'miBer', length: 144, heading: 208 },
  berthelot: { from: 'miBer', to: 'arBer', length: 136, heading: 118 },
  spriet: { from: 'spBer', to: 'spAbe', length: 184, heading: 32 },
  leFort: { from: 'leBer', to: 'leAbe', length: 124.5, heading: 21 },
} as const satisfies Record<string, { from: keyof typeof NODES; to: keyof typeof NODES; length: number; heading: number }>;

/** Largeur réelle de façade à façade (m), chaussée, stationnement et trottoirs compris. */
export const REAL_FACADES = 12;

/** Chaussée de jeu : 11,2 m (12 m entre bordures utiles), soit à peu près la largeur réelle de façade à façade ; les façades reculent d'autant. */
export const ROAD_HALF_WIDTH = 5.6;
export const WALL_HALF_WIDTH = 6.9;
/** Bordure de pierre (mur bas de TrackBuilder), puis stationnement et trottoir. */
export const KERB_OUT = WALL_HALF_WIDTH + 0.5;
export const PARK_OUT = KERB_OUT + 1.9;
export const FACADE = PARK_OUT + 1.3;

/** Raccourci : une allée privée entre deux immeubles de la rue Berthelot, jusqu'au parking de la barre. */
export const LANE = { half: 4.3, kerb: 4.5 } as const;

// ------------------------------------------------------------------ Tracé

/** Passage sous la barre (`u` dans le repère d'Arsonval) et axe de la piste dans la rue d'Arsonval. */
export const TUNNEL = { u: 8, lat0: -21.5, lat1: -9, half: 8.4, height: 6.6 } as const;
export const ARS_LAT = 4.5;
/** Voie que les karts empruntent (la voie sud, fermée), d'est en ouest. L'autre voie, au nord, reste en service. */
export const RAIL: readonly P2[] = [[342.7, 43.7], [287, 17.2], [258, 4.1], [230, -8.5], [196, -23.1], [162, -36.5], [45, -83.2], [-62, -126], [-90, -137]];

type Vertex = readonly [x: number, z: number, r: number];
const v = (p: P2, r: number): Vertex => [p[0], p[1], r];

/** Sommets du tracé et rayon de l'arrondi (m). */
const CORNERS: readonly Vertex[] = [
  [-41.5, 103, 40], // bas de Caventou : le mur de lierre dans l'axe, le portail au bout du mur
  [-45, 169, 18.5], // portail, arche d'escalade, demi-tour autour des jeux
  [-7.5, 181, 15.5],
  [-7.5, 148.6, 55], // sortie entre le mur et le bâtiment de brique, droit dans la rue Le Fort
  v(NODES.leAbe, 15),
  v(NODES.miAbe, 22),
  v(NODES.miBer, 17), // devant l'église, vers l'est
  v(NODES.arBer, 20), // entrée du parking de la barre
  v(ars(TUNNEL.u, -43), 18), // face au passage sous la barre
  v(ars(TUNNEL.u, ARS_LAT), 16), // sortie du passage, à gauche dans la rue d'Arsonval, face à l'école
  v(ars(142, ARS_LAT), 50),
  v(ars(172, -7.9), 50), // rue Louis Spriet
  v(RAIL[0], 17), // passage à niveau de l'est : la piste entre sur la voie
  ...RAIL.slice(1, -2).map((p) => v(p, 120)),
  v(RAIL[RAIL.length - 1], 24), // passage à niveau de l'ouest : la piste en sort, le long de la résidence
  [-90, -22, 20], // rue Abélard, côté ouest
  v(NODES.cavAbe, 14),
];
/** Ligne de départ : rue Caventou, cap au sud. Les douze places tiennent derrière elle, au début de la rue côté Abélard. */
export const START: P2 = [-21.6, 53.75];

/** Ligne brisée à sommets arrondis : droites et arcs, un point tous les `step` m environ. Les deux bouts sont gardés, sauf le dernier. */
function rounded(from: P2, corners: readonly Vertex[], to: P2, step: number): P2[] {
  const out: P2[] = [];
  const line = (a: P2, b: P2): void => {
    const k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let i = 0; i < k; i++) out.push([a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k]);
  };
  let at = from;
  corners.forEach(([x, z, r], i) => {
    const a = i > 0 ? corners[i - 1] : from;
    const b = i + 1 < corners.length ? corners[i + 1] : to;
    const la = Math.hypot(x - a[0], z - a[1]);
    const lb = Math.hypot(b[0] - x, b[1] - z);
    const d: P2 = [(x - a[0]) / la, (z - a[1]) / la];
    const e: P2 = [(b[0] - x) / lb, (b[1] - z) / lb];
    const turn = Math.atan2(d[0] * e[1] - d[1] * e[0], d[0] * e[0] + d[1] * e[1]);
    const T = r * Math.tan(Math.abs(turn) / 2);
    const s = Math.sign(turn);
    const p0: P2 = [x - d[0] * T, z - d[1] * T];
    line(at, p0);
    // centre de l'arc : à droite (+) ou à gauche (−) du sens de marche
    const cx = p0[0] - d[1] * r * s;
    const cz = p0[1] + d[0] * r * s;
    const k = Math.max(1, Math.round((Math.abs(turn) * r) / (step * 0.7)));
    for (let j = 0; j < k; j++) {
      const q = (turn * j) / k;
      const rx = p0[0] - cx;
      const rz = p0[1] - cz;
      out.push([cx + rx * Math.cos(q) - rz * Math.sin(q), cz + rx * Math.sin(q) + rz * Math.cos(q)]);
    }
    at = [x + e[0] * T, z + e[1] * T];
  });
  line(at, to);
  // virages presque nuls : pas de points confondus
  return out.filter((p, i) => i === 0 || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 1.2);
}

const AXIS = rounded(START, CORNERS, START, 5);
/** Axe du tracé, un point tous les 5 m environ, à partir de la ligne de départ. */
export const centerline = (): P2[] => AXIS.map(([x, z]) => [x, z] as const);

export const CONTROL_POINTS: ControlPoint[] = AXIS.map(([x, z]) => [x, 0, z] as const);

/** Longueur du tracé (m). */
export const LENGTH = AXIS.reduce((l, a, i) => l + Math.hypot(AXIS[(i + 1) % AXIS.length][0] - a[0], AXIS[(i + 1) % AXIS.length][1] - a[1]), 0);

/** Position relative (0 à 1) du point de la piste le plus proche. */
export function tAt(p: P2): number {
  let total = 0;
  let best = Infinity;
  let at = 0;
  AXIS.forEach((a, i) => {
    const b = AXIS[(i + 1) % AXIS.length];
    const [ex, ez] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(ex, ez);
    const f = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ez) / (l * l)));
    const d = Math.hypot(a[0] + ex * f - p[0], a[1] + ez * f - p[1]);
    if (d < best) {
      best = d;
      at = total + l * f;
    }
    total += l;
  });
  return at / total;
}

/** Axe du raccourci : à droite de la rue Berthelot, entre l'immeuble sombre et la salle au toit courbe, jusqu'au parking. */
export function lanePath(): P2[] {
  const B = heading(NODES.miBer, NODES.arBer);
  const at = (u: number, lat: number): P2 => [NODES.miBer[0] + B[0] * u - B[1] * lat, NODES.miBer[1] + B[1] * u + B[0] * lat];
  const end = ars(50, -43.5);
  return [...rounded(at(70, 3.2), [v(at(86, 5), 14), v(ars(68, -46), 40)], end, 3.5), end];
}
/** Allée goudronnée : pleine allure, mais étroite et à prendre de côté. */
export const LANE_SPEED = 1;

function heading(a: P2, b: P2): P2 {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
}

// ------------------------------------------------------------------ Voie ferrée

/** Prolongements de la ligne hors de la piste : droits d'abord, puis une grande courbe cachée derrière le talus boisé. */
const EAST: readonly Vertex[] = [[560, 80, 160], [470, 88, 220], [396, 69, 240]];
const WEST: readonly Vertex[] = [[-262, -204, 260], [-352, -258, 220]];
const FAR_EAST: P2 = [640, 44];
const FAR_WEST: P2 = [-408, -352];
/** Voie en service : écart à la voie des karts (m), vers le nord ; clôture basse continue entre les deux. */
export const TRAIN_LAT = 10.6;
export const RAIL_FENCE = 8.3;
export const GAUGE = 0.75;

/** Axe de la voie des karts, d'un bout à l'autre de la ligne, d'est en ouest : `s` en mètres, `lat` vers le nord. */
export const LINE = (() => {
  const pts = [...rounded(FAR_EAST, [...EAST, ...RAIL.map((p) => v(p, 120)), ...WEST], FAR_WEST, 4), FAR_WEST];
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const length = cum[cum.length - 1];
  const tan = pts.map((_, i) => heading(pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]));
  /** Écrit x, z et la tangente (dx, dz) dans `out`. N'alloue rien. */
  const sample = (s: number, lat: number, out: { x: number; z: number; dx: number; dz: number }): void => {
    let [lo, hi] = [0, cum.length - 1];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= s) lo = mid;
      else hi = mid;
    }
    const f = (s - cum[lo]) / (cum[hi] - cum[lo]);
    let dx = tan[lo][0] + (tan[hi][0] - tan[lo][0]) * f;
    let dz = tan[lo][1] + (tan[hi][1] - tan[lo][1]) * f;
    const l = Math.hypot(dx, dz);
    dx /= l;
    dz /= l;
    out.dx = dx;
    out.dz = dz;
    out.x = pts[lo][0] + (pts[hi][0] - pts[lo][0]) * f - dz * lat;
    out.z = pts[lo][1] + (pts[hi][1] - pts[lo][1]) * f + dx * lat;
  };
  const o = { x: 0, z: 0, dx: 0, dz: 0 };
  const at = (s: number, lat = 0): P2 => {
    sample(s, lat, o);
    return [o.x, o.z];
  };
  /** Abscisse et écart d'un point du plan. */
  const of = (x: number, z: number): P2 => {
    let best = Infinity;
    let r: P2 = [0, 0];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ex, ez] = [pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]];
      const l = Math.hypot(ex, ez);
      const f = Math.max(0, Math.min(1, ((x - pts[i][0]) * ex + (z - pts[i][1]) * ez) / (l * l)));
      const [px, pz] = [x - pts[i][0] - ex * f, z - pts[i][1] - ez * f];
      const d = px * px + pz * pz;
      if (d < best) {
        best = d;
        r = [cum[i] + l * f, (-px * ez + pz * ex) / l];
      }
    }
    return r;
  };
  return { length, sample, at, of };
})();

// ------------------------------------------------------------------ Rues traversées

/**
 * Bouches de rue : endroits où la piste croise ou quitte une rue qui continue. `dir` : côté de la rue (repère
 * `STREET`) où elle continue derrière des barrières basses, le long du mur de piste ouvert.
 */
export const CROSSINGS = [
  { street: 'berthelotW', u: 0, dir: -1, where: 'arrivée au parc, côté ouest' },
  { street: 'berthelotW', u: 0, dir: 1, where: 'arrivée au parc, côté est' },
  { street: 'berthelotE', u: 0, dir: -1, where: 'sortie du parc, côté ouest' },
  { street: 'berthelotE', u: 0, dir: 1, where: 'sortie du parc, côté est' },
  { street: 'berthelotFar', u: 0, dir: -1, where: 'église, côté ouest' },
  { street: 'berthelotFar', u: 136.3, dir: 1, where: 'entrée du parking, côté est' },
  { street: 'berthelotFar', u: 176, dir: -1, where: 'sortie de l’école, côté ouest' },
  { street: 'berthelotFar', u: 176, dir: 1, where: 'sortie de l’école, côté est' },
  { street: 'abelard', u: -92, dir: -1, where: 'retour de la voie ferrée, côté ouest' },
  { street: 'abelard', u: 0, dir: 1, where: 'carrefour Caventou, côté est' },
  { street: 'abelard', u: 47.6, dir: -1, where: 'carrefour Le Fort, côté ouest' },
  { street: 'abelard', u: 141.2, dir: 1, where: 'carrefour Michel-Ange, côté est' },
  { street: 'abelard', u: 331, dir: -1, where: 'carrefour Spriet, côté ouest' },
  { street: 'abelard', u: 331, dir: 1, where: 'carrefour Spriet, côté est' },
] as const;

/** Bouts des deux rues, hors de la piste (abscisses des axes) : assez loin pour se fondre dans la brume. */
export const STREET_ENDS = { berthelotW: -215, berthelotFar: 400, abelardW: -245, abelardE: 470 } as const;
