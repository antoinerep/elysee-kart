/**
 * Placement des portiques du mode Conjugaison (docs/mode-conjugaison.md, §3.1 et §3.2) : calcul automatique et
 * déterministe, voies, zones sans pièces. Pur (aucun rendu) : testable en Node. Alloue : à appeler au chargement.
 *
 * Abscisse `s` en mètres depuis la ligne de départ, `lateral` positif à droite du sens de la course.
 */
import { Vector3 } from 'three';
import type { Difficulty, TrackData } from '../core/types';
import { getTrackSampler } from '../ai/trackSampler';
import * as T from '../physics/tuning';
import { CONJ_ANSWERS } from './questions';
import type { ConjLevel } from './verbs';

export type Range = readonly [from: number, to: number];

const HAMBOURG: readonly Range[] = [
  [613, 652], // grues et enseignes au-dessus de la route
  [1112, 1122],
  [1145, 1145], // mât au bord du mur
  [1290, 1310], // sortie de tunnel
  [1680, 1680], // enseigne suspendue
];
const LILLE: readonly Range[] = [[258, 270]]; // sous l'aile de la Vieille Bourse ; à 255 m, le portique est dans la cour, à ciel ouvert
const MONISTROL: readonly Range[] = [[1350, 1375]]; // décor au-dessus de la route
const CAVENTOU: readonly Range[] = [[1300, 1440]]; // milieu de la voie ferrée : le portique suivant viendrait trop vite pour lire
const PARIS: readonly Range[] = [
  [1015, 1025], // sous la tour Eiffel
  [1155, 1245], // décor au-dessus de la route
  [1550, 1565],
];

/** Branches basses des arbres d'alignement, relevées tous les 5 m. */
const STADTPARK: readonly Range[] = [
  [20, 50], [155, 235], [355, 385], [480, 490], [565, 655], [740, 990], [1035, 1045], [1355, 1395],
  [1435, 1445], [1745, 1760], [2020, 2145], [2195, 2205], [2250, 2335], [2355, 2455], [2480, 2675],
];

/**
 * Endroits (m) où un portique passerait sous un pont, dans un tunnel, à travers le décor ou sur le trajet d'un obstacle :
 * `TrackData` ne le dit pas. Clé : `TrackData.name` ; le miroir suit son circuit d'origine (mêmes abscisses).
 * Rempli d'après une capture par portique ; `tests/unit/conjugaison-piste.test.ts` vérifie qu'aucun décor ne traverse un portique.
 */
export const CONJ_GATE_EXCLUDE: Readonly<Record<string, readonly Range[]>> = {
  'Hambourg — Hafen Grand Prix': HAMBOURG,
  'Hambourg — Hafen Grand Prix (pluie)': HAMBOURG,
  'Monistrol-sur-Loire — Sentiers du Bilhard': MONISTROL,
  'Monistrol-sur-Loire — Fête des conscrits': MONISTROL,
  'Monistrol-sur-Loire — La burle': MONISTROL,
  'Lille — Pavés du Nord': LILLE,
  'Lille — Grande Braderie': LILLE,
  'Rome — Circuito dei Sette Colli': [[1380, 1380], [1425, 1425]], // branches de pins
  'Repas présidentiel': [[170, 190]], // dans la bouteille
  'Stadtpark — Tour du planétarium': STADTPARK,
  'Stadtpark — Course d’anciennes': STADTPARK,
  'Repas présidentiel — Le dessert': [[170, 190]], // dans le biscuit roulé
  'Caventou — Tour du quartier': CAVENTOU,
  'Caventou — Sortie d’école': CAVENTOU,
  'Les hauteurs de Sainte-Foy — Sainte-Foy-lès-Lyon': [[1090, 1115]], // à 225 m du portique précédent : 3,6 s de lecture en 150cc
  'Paris — Grand Prix de l’Étoile': PARIS,
  'Paris — Grand Prix de l’Étoile (jour de grève)': PARIS,
};

/** Circuits (id) à griser : trop peu de portiques, quelle que soit la variante. Vérifié par le test 6. */
export const CONJ_TRACKS_TOO_SHORT: Readonly<Record<T.ConjGroup, readonly string[]>> = {
  ce2: ['test', 'venise', 'chambre', 'stade'],
  autres: ['test', 'lyon', 'venise', 'repas', 'chambre', 'stade'],
};

/** Vitesse conseillée à chaque niveau ; le joueur peut en choisir une autre. */
export const CONJ_DIFFICULTY: Readonly<Record<ConjLevel, Difficulty>> = { ce2: '50cc', cm: '100cc', college: '100cc', academie: '150cc' };

export interface GateLayout {
  /** Abscisses des portiques, croissantes. */
  readonly gates: readonly number[];
  /** Faux : trop peu de lignes droites pour ce niveau, le circuit est grisé. */
  readonly enough: boolean;
}

export function conjGroup(level: ConjLevel): T.ConjGroup {
  return level === 'ce2' ? 'ce2' : 'autres';
}

/** Zones exclues à la main pour ce circuit. */
export function excludedRanges(track: TrackData): readonly Range[] {
  return CONJ_GATE_EXCLUDE[(track as { mirrorOf?: TrackData }).mirrorOf?.name ?? track.name] ?? [];
}

/** Pas entre deux positions essayées, et entre deux points de contrôle du sol (m). */
const STEP = 5;
const GROUND_STEP = 2.5;

const mod = (x: number, L: number): number => ((x % L) + L) % L;
/** `s` est-il entre `from` et `to`, sur une boucle de longueur L ? */
const inside = (s: number, [from, to]: Range, L: number): boolean => mod(s - from, L) <= to - from;

/** Zones interdites par les tremplins, les vols, les raccourcis et la ligne de départ. */
function closedRanges(track: TrackData): Range[] {
  const L = track.length;
  const out: Range[] = [[-T.CONJ_START_BEFORE, T.CONJ_START_AFTER], ...excludedRanges(track)];
  for (const r of track.ramps) {
    const s = track.project(r.position).t * L;
    out.push([s - T.CONJ_RAMP_BEFORE, s + (r.glide ? mod(r.glide.landingT * L - s, L) + T.CONJ_GLIDE_AFTER : T.CONJ_RAMP_AFTER)]);
  }
  for (const c of track.shortcuts ?? []) {
    const s = c.entryT * L;
    out.push([s - T.CONJ_SHORTCUT_MARGIN, s + mod(c.exitT * L - s, L) + T.CONJ_SHORTCUT_MARGIN]);
  }
  return out;
}

/** Positions possibles pour un rayon minimal donné, tous les `STEP` mètres. */
export function gateCandidates(track: TrackData, radius: number): number[] {
  const L = track.length;
  const sampler = getTrackSampler(track);
  const closed = closedRanges(track);
  const edge = track.roadHalfWidth - 0.5;
  const p = new Vector3();
  const flat = new Map<number, boolean>();
  /** Route ordinaire sur toute la largeur, à l'abscisse k × GROUND_STEP. */
  const plain = (k: number): boolean => {
    let ok = flat.get(k);
    if (ok === undefined) {
      ok = true;
      for (let i = -3; i <= 3 && ok; i++) {
        sampler.pointAt(k * GROUND_STEP, (i / 3) * edge, p);
        const g = track.sampleGround(p.x, p.z);
        ok = g !== null && (g.surface === 'road' || g.surface === 'dirt' || g.surface === 'cobbles');
      }
      flat.set(k, ok);
    }
    return ok;
  };
  const out: number[] = [];
  for (let s = 0; s < L; s += STEP) {
    if (closed.some((r) => inside(s, r, L))) continue;
    if (sampler.maxAbsCurvature(s - T.CONJ_GATE_CLEAR_BEFORE, T.CONJ_GATE_CLEAR_BEFORE + T.CONJ_GATE_CLEAR_AFTER) > 1 / radius) continue;
    let ok = true;
    for (let k = Math.floor((s - T.CONJ_GATE_CLEAR_BEFORE) / GROUND_STEP); ok && k * GROUND_STEP <= s + T.CONJ_GATE_GROUND_AFTER; k++) ok = plain(k);
    if (ok) out.push(s);
  }
  return out;
}

/** `n` positions espacées d'au moins `gap` (boucle comprise), les mieux réparties ; null si c'est impossible. */
export function spread(candidates: readonly number[], n: number, gap: number, L: number): number[] | null {
  const c = candidates;
  let best: number[] | null = null;
  let bestCost = Infinity;
  // Somme des carrés des écarts, minimale quand ils sont égaux. Programmation dynamique pour chaque premier portique possible.
  for (let first = 0; first < c.length; first++) {
    let cost = c.map((_, i) => (i === first ? 0 : Infinity));
    const from: Int32Array[] = [];
    for (let k = 1; k < n; k++) {
      const next = c.map(() => Infinity);
      const back = new Int32Array(c.length).fill(-1);
      for (let j = first + 1; j < c.length; j++)
        for (let i = first; i < j && c[j] - c[i] >= gap; i++) {
          const v = cost[i] + (c[j] - c[i]) ** 2;
          if (v < next[j]) {
            next[j] = v;
            back[j] = i;
          }
        }
      cost = next;
      from.push(back);
    }
    for (let j = first; j < c.length; j++) {
      const close = L - (c[j] - c[first]);
      if (cost[j] === Infinity || close < gap || cost[j] + close * close >= bestCost) continue;
      bestCost = cost[j] + close * close;
      best = [c[j]];
      for (let k = n - 2, i = j; k >= 0; k--) best.unshift(c[(i = from[k][i])]);
    }
  }
  return best;
}

const cache = new WeakMap<TrackData, Partial<Record<T.ConjGroup, GateLayout>>>();

/** Portiques d'un circuit à ce niveau (mis en cache). */
export function placeGates(track: TrackData, level: ConjLevel): GateLayout {
  const group = conjGroup(level);
  let entry = cache.get(track);
  if (!entry) cache.set(track, (entry = {}));
  return (entry[group] ??= compute(track, group));
}

function compute(track: TrackData, group: T.ConjGroup): GateLayout {
  const L = track.length;
  const target = T.CONJ_GATES_TARGET[group];
  const gap = T.CONJ_GATE_GAP[group];
  const wide = gateCandidates(track, T.CONJ_GATE_RADIUS);
  for (let n = T.CONJ_GATES_MAX[group]; n > target; n--) {
    const more = L >= n * gap * T.CONJ_GATE_ROOM ? spread(wide, n, gap, L) : null;
    if (more) return { gates: more, enough: true };
  }
  const tight = gateCandidates(track, T.CONJ_GATE_RADIUS_MIN);
  // Assouplir dans l'ordre (rayon, puis écart) dès que le nombre visé n'est pas atteint, avant d'en poser moins.
  const passes: readonly (readonly [readonly number[], number])[] = [[wide, gap], [tight, gap], [tight, T.CONJ_GATE_GAP_MIN[group]]];
  for (let n = target; n > 0; n--)
    for (const [candidates, min] of passes) {
      const gates = spread(candidates, n, min, L);
      if (gates) return { gates, enough: n >= T.CONJ_GATES_MIN[group] };
    }
  return { gates: [], enough: false };
}

/** Limites entre les voies (`lateral`, de gauche à droite). */
export function laneLimits(level: ConjLevel, roadHalfWidth: number): readonly number[] {
  return CONJ_ANSWERS[level] === 2 ? [0] : [-roadHalfWidth / 3, roadHalfWidth / 3];
}

/** Voie d'un kart (0 = la plus à gauche), −1 s'il est à cheval sur une limite. Les voies extérieures vont jusqu'aux murs. */
export function laneAt(lateral: number, limits: readonly number[]): number {
  let lane = 0;
  for (let i = 0; i < limits.length; i++) {
    if (Math.abs(lateral - limits[i]) < T.CONJ_LINE_TOLERANCE) return -1;
    if (lateral > limits[i]) lane = i + 1;
  }
  return lane;
}

/** Zones sans pièces (m), pour `withoutCoins`. */
export function coinFreeRanges(gates: readonly number[]): Range[] {
  return gates.map((s) => [s - T.CONJ_COIN_BEFORE, s + T.CONJ_COIN_AFTER]);
}
