/**
 * Caventou (Lille-Sud) : plan. Repère réel en mètres, origine au carrefour Caventou × Abélard, x vers l'est, z vers le
 * sud (docs/lieux-3.md §1.2 ; carrefours calculés à partir d'OpenStreetMap, © contributeurs OpenStreetMap, ODbL).
 * Longueurs et caps des rues : à l'échelle 1. Seule la largeur change (`REAL` et `ROAD_HALF_WIDTH`).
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
} as const satisfies Record<string, P2>;

/** Mesures réelles des rues (OSM et BD TOPO) : longueur (m), cap (degrés, nord = 0, est = 90) dans le sens de la course. */
export const REAL_STREETS = {
  caventou: { from: 'cavAbe', to: 'cavBer', length: 119, heading: 202 },
  berthelot: { from: 'leBer', to: 'miBer', length: 75, heading: 116 },
  michelAnge: { from: 'miBer', to: 'miAbe', length: 144, heading: 28 },
  abelard: { from: 'miAbe', to: 'cavAbe', length: 142, heading: 284 },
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

/** Rue Le Fort (raccourci) : presque sa vraie largeur. */
export const LANE = { half: 4.3, kerb: 4.5, park: 6.3, facade: 7.3 } as const;

// ------------------------------------------------------------------ Tracé

/** Sommets du tracé et rayon de l'arrondi (m). */
const CORNERS: ReadonlyArray<readonly [number, number, number]> = [
  [-41.5, 103, 40], // bas de Caventou : le mur de lierre dans l'axe, le portail au bout du mur
  [-45, 169, 18.5], // portail, arche d'escalade, demi-tour autour des jeux
  [-7.5, 181, 17],
  [-7.5, 123.3, 21], // sortie entre le mur et le bâtiment de brique, vers Berthelot
  [32, 142, 60],
  [68.4, 160.4, 22], // devant l'église
  [137.2, 33.5, 22],
  [0, 0, 13],
];
/** Ligne de départ : rue Caventou, cap au sud. Les douze places tiennent derrière elle, au début de la rue côté Abélard. */
export const START: P2 = [-21.6, 53.75];

/** Axe du tracé : droites et arcs, un point tous les 5 m environ, à partir de la ligne de départ. */
export function centerline(): P2[] {
  const out: P2[] = [];
  const n = CORNERS.length;
  const cut = CORNERS.map(([x, z, r], i) => {
    const a = CORNERS[(i + n - 1) % n];
    const b = CORNERS[(i + 1) % n];
    const la = Math.hypot(x - a[0], z - a[1]);
    const lb = Math.hypot(b[0] - x, b[1] - z);
    const u: P2 = [(x - a[0]) / la, (z - a[1]) / la];
    const v: P2 = [(b[0] - x) / lb, (b[1] - z) / lb];
    const turn = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]);
    const T = r * Math.tan(Math.abs(turn) / 2);
    return { x, z, r, u, v, turn, T };
  });
  const line = (a: P2, b: P2): void => {
    const k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5));
    for (let i = 0; i < k; i++) out.push([a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k]);
  };
  let from = START;
  for (const c of cut) {
    const p0: P2 = [c.x - c.u[0] * c.T, c.z - c.u[1] * c.T];
    line(from, p0);
    const s = Math.sign(c.turn);
    // centre de l'arc : à droite (+) ou à gauche (−) du sens de marche
    const cx = p0[0] - c.u[1] * c.r * s;
    const cz = p0[1] + c.u[0] * c.r * s;
    const k = Math.max(1, Math.round((Math.abs(c.turn) * c.r) / 3.5));
    for (let i = 0; i < k; i++) {
      const a = (c.turn * i) / k;
      const rx = p0[0] - cx;
      const rz = p0[1] - cz;
      out.push([cx + rx * Math.cos(a) - rz * Math.sin(a), cz + rx * Math.sin(a) + rz * Math.cos(a)]);
    }
    from = [c.x + c.v[0] * c.T, c.z + c.v[1] * c.T];
  }
  line(from, START);
  return out;
}

export const CONTROL_POINTS: ControlPoint[] = centerline().map(([x, z]) => [x, 0, z] as const);

/** Axe du raccourci par la rue Le Fort, de la chaussée de Berthelot à celle d'Abélard. */
export function lanePath(): P2[] {
  const V: ReadonlyArray<readonly [number, number, number]> = [
    [-1.9, 136.2, 0],
    [6.8, 112, 40],
    [46.3, 11.2, 14],
    [28, 6.8, 0],
  ];
  const out: P2[] = [[V[0][0], V[0][1]]];
  for (let i = 1; i < V.length - 1; i++) {
    const [x, z, r] = V[i];
    const la = Math.hypot(x - V[i - 1][0], z - V[i - 1][1]);
    const lb = Math.hypot(V[i + 1][0] - x, V[i + 1][1] - z);
    const u: P2 = [(x - V[i - 1][0]) / la, (z - V[i - 1][1]) / la];
    const v: P2 = [(V[i + 1][0] - x) / lb, (V[i + 1][1] - z) / lb];
    const turn = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]);
    const T = r * Math.tan(Math.abs(turn) / 2);
    const s = Math.sign(turn);
    const p0: P2 = [x - u[0] * T, z - u[1] * T];
    const cx = p0[0] - u[1] * r * s;
    const cz = p0[1] + u[0] * r * s;
    const k = Math.max(3, Math.ceil(Math.abs(turn) / 0.12));
    for (let j = 0; j <= k; j++) {
      const a = (turn * j) / k;
      const rx = p0[0] - cx;
      const rz = p0[1] - cz;
      out.push([cx + rx * Math.cos(a) - rz * Math.sin(a), cz + rx * Math.sin(a) + rz * Math.cos(a)]);
    }
  }
  return out;
}

/** Zone « 30 » de la rue Le Fort : la vraie rue ferait gagner dix secondes, on y roule donc au pas. */
export const LANE_SPEED = 0.54;
