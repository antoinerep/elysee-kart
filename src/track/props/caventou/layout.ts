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

/** Raccourci : le sud de la rue d'Arsonval, piétonne, entre la barre et l'école. */
export const LANE = { half: 4.3, kerb: 4.5 } as const;

// ------------------------------------------------------------------ Tracé

/** Passage sous la barre (`u` dans le repère d'Arsonval) et ligne de la cour de l'école. */
export const TUNNEL = { u: 8, lat0: -21.5, lat1: -9, half: 8.4, height: 6.6 } as const;
export const YARD_LAT = 28;
/** Préau franchi par la piste. */
export const PREAU = { u0: 44, u1: 55, height: 5.6 } as const;
/** Axe de la voie ferrée désaffectée (milieu des deux voies), d'est en ouest. */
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
  v(ars(TUNNEL.u, YARD_LAT), 18), // dans la cour
  v(ars(61, YARD_LAT), 24), // sortie du préau, vers la rue
  v(ars(92, 2), 26),
  v(ars(145, 2), 50),
  v(ars(172, -7.9), 50), // rue Louis Spriet
  v(RAIL[0], 17), // accès inventé à la voie ferrée
  ...RAIL.slice(1, -2).map((p) => v(p, 120)),
  v(RAIL[RAIL.length - 1], 24), // le long de la résidence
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

/** Axe du raccourci : à gauche dès la sortie du passage, par la rue d'Arsonval, jusqu'à la piste qui revient de la cour. */
export function lanePath(): P2[] {
  const end = ars(99, 1.8);
  return [...rounded(ars(TUNNEL.u, -14.5), [v(ars(TUNNEL.u, -0.5), 13.5), v(ars(80, -0.5), 60)], end, 3.5), end];
}

/** Rue piétonne : pleine allure, mais étroite et à prendre dès la sortie du passage. */
export const LANE_SPEED = 1;
