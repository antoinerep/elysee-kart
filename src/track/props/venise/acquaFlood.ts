/**
 * Venise, mode « Acqua alta » (DESIGN §7.0.0 octodecies) — la règle : cinq tronçons de chaussée sous quelques centimètres
 * d'eau, chacun traversé par une passerelle de planches, étroite, sèche et rapide. Entre eux, la route reste sèche.
 *
 * Abscisses en mètres le long de la ligne centrale, latéraux en mètres (+ à droite). Ce fichier fait foi pour la conduite
 * (`waterAt`, `boardAt`), pour les bots (`TrackFlood`) et pour le dessin (`acqua.ts`) : les trois ne peuvent pas diverger.
 */
import type { TrackFlood } from '../../../core/types';
import * as T from '../../../physics/tuning';

/** Un morceau de passerelle : ligne brisée adoucie [abscisse, latéral], demi-largeur (m). */
export interface Boardwalk {
  line: ReadonlyArray<readonly [s: number, lat: number]>;
  half: number;
}

export interface FloodZone {
  id: 'place' | 'riva' | 'calli' | 'nord' | 'ouest';
  /** Eau : abscisses du bord. */
  s0: number;
  s1: number;
  /** Niveau de l'eau (m, monde) : la route est à 0, sauf la fondamenta ouest, qui plonge vers le canal. */
  level: number;
  boards: readonly Boardwalk[];
}

const HALF = T.ACQUA_BOARD_HALF_WIDTH;
const BEND = T.ACQUA_BOARD_HALF_WIDTH_BEND;
const FILM = T.ACQUA_WATER_DEPTH;

/** Rien sur la grille, les ponts, le grand saut, ni aux deux bouts du raccourci. */
export const FLOOD_ZONES: readonly FloodZone[] = [
  // place Saint-Marc et Piazzetta : corde du campanile, coupure, puis corde du palais
  { id: 'place', s0: 62, s1: 174, level: FILM, boards: [{ line: [[57, 2.4], [70, 3.4], [96, 3.4], [116, 1.6]], half: BEND }, { line: [[126, 0.4], [150, -3.2], [179, -3.2]], half: BEND }] },
  // Riva, après le troisième pont : la passerelle change de côté
  { id: 'riva', s0: 440, s1: 506, level: FILM, boards: [{ line: [[435, 2.8], [450, 2.8], [488, -2.8], [511, -2.8]], half: HALF }] },
  // calli : une passerelle par virage
  { id: 'calli', s0: 606, s1: 702, level: FILM, boards: [{ line: [[601, -1.2], [614, -1.2], [646, 2.8], [656, 2.6]], half: BEND }, { line: [[664, 1.8], [672, 1.2], [694, -2.6], [707, -2.6]], half: BEND }] },
  // rue du nord : les boîtes sont dans la coupure
  { id: 'nord', s0: 1086, s1: 1162, level: FILM, boards: [{ line: [[1081, -2.6], [1117, -2.6]], half: HALF }, { line: [[1129, 0.6], [1140, 1.8], [1167, 1.8]], half: HALF }] },
  // fondamenta de la rive ouest, au ras du Grand Canal
  { id: 'ouest', s0: 1488, s1: 1540, level: T.ACQUA_FORD_LEVEL, boards: [{ line: [[1484, 2.6], [1498, 2.6], [1530, -2.4], [1544, -2.4]], half: HALF }] },
];

/** Milieu d'un morceau à l'abscisse `s` (adouci entre deux points, constant au-delà). */
function middle(b: Boardwalk, s: number): number {
  const q = b.line;
  if (s <= q[0][0]) return q[0][1];
  for (let i = 1; i < q.length; i++) {
    if (s > q[i][0]) continue;
    const u = (s - q[i - 1][0]) / (q[i][0] - q[i - 1][0]);
    return q[i - 1][1] + (q[i][1] - q[i - 1][1]) * u * u * (3 - 2 * u);
  }
  return q[q.length - 1][1];
}

export const boardStart = (b: Boardwalk): number => b.line[0][0];
export const boardEnd = (b: Boardwalk): number => b.line[b.line.length - 1][0];
export const boardMiddle = middle;

/** Hauteur des planches (m, monde) au-dessus d'une route à `road` : rampe douce aux deux bouts, sans marche. */
export function boardTop(z: FloodZone, b: Boardwalk, s: number, road: number): number {
  const u = Math.max(0, Math.min(1, Math.min(s - boardStart(b), boardEnd(b) - s) / T.ACQUA_BOARD_RAMP));
  // là où la route plonge, les planches restent au même niveau : elles la rejoignent d'elles-mêmes
  if (z.level < 0) return Math.max(road, z.level + T.ACQUA_BOARD_HEIGHT - FILM);
  return road + T.ACQUA_BOARD_HEIGHT * u * u * (3 - 2 * u);
}

/** Zone dont l'eau ou les planches couvrent l'abscisse `s`, ou null. */
export function zoneAtS(s: number): FloodZone | null {
  for (let i = 0; i < FLOOD_ZONES.length; i++) {
    const z = FLOOD_ZONES[i];
    if (s < z.s0 - 8) return null;
    if (s <= z.s1 + 8) return z;
  }
  return null;
}

/** Morceau de passerelle sous (s, lat), marge `m` (m) sur le côté, ou null. */
export function boardAt(z: FloodZone, s: number, lat: number, m = 0): Boardwalk | null {
  for (let i = 0; i < z.boards.length; i++) {
    const b = z.boards[i];
    if (s >= boardStart(b) && s <= boardEnd(b) && Math.abs(lat - middle(b, s)) <= b.half + m) return b;
  }
  return null;
}

/** Ligne des passerelles pour les bots et l'adoucissement en 50cc : une valeur par mètre, d'un trait à travers les coupures. */
export function floodRule(length: number): TrackFlood {
  const n = Math.ceil(length);
  const lane = new Float32Array(n + 1).fill(NaN);
  for (const z of FLOOD_ZONES)
    for (let s = Math.ceil(boardStart(z.boards[0])); s <= boardEnd(z.boards[z.boards.length - 1]); s++) {
      const i = z.boards.findIndex((b) => s <= boardEnd(b));
      const b = z.boards[i];
      if (s >= boardStart(b)) lane[s] = middle(b, s);
      else {
        const a = z.boards[i - 1];
        const u = (s - boardEnd(a)) / (boardStart(b) - boardEnd(a));
        lane[s] = middle(a, s) + (middle(b, s) - middle(a, s)) * u * u * (3 - 2 * u);
      }
    }
  return {
    gentle: T.ACQUA_GENTLE,
    laneAt: (t) => lane[Math.min(n, Math.max(0, Math.round(t * length)))],
  };
}
