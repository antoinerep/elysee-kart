/**
 * Calcul des points d'un Grand Prix (DESIGN §6.1) — pur, sans DOM ni Three.js (testé en Node).
 * Barème `GP_POINTS` ; égalité départagée par la place sur la dernière course, puis le temps cumulé.
 * Présentation « intentions de vote » : points / total des points × 100, arrondi à 0,1 %.
 */
import { GP_LANDSLIDE_GAP, GP_POINTS } from '../physics/tuning';

/** Ligne du classement général. */
export interface GpStanding {
  characterId: string;
  /** Index du joueur humain local (0 = J1, 1 = J2), -1 pour un bot. */
  human: number;
  points: number;
  /** Place sur chaque course déjà courue (1..8). */
  ranks: number[];
  /** Temps cumulé (s). */
  totalTime: number;
}

/** Résultat d'une course : concurrents dans l'ordre d'arrivée. */
export interface RaceFinish {
  characterId: string;
  time: number;
}

export function pointsForRank(rank: number): number {
  return GP_POINTS[rank - 1] ?? 0;
}

/** Place sur la dernière course courue (Infinity si aucune). */
function lastRank(s: GpStanding): number {
  return s.ranks.length ? s.ranks[s.ranks.length - 1] : Infinity;
}

/** Comparateur du général : points ↓, puis dernière course ↑, puis temps cumulé ↑. */
export function compareStandings(a: GpStanding, b: GpStanding): number {
  if (a.points !== b.points) return b.points - a.points;
  const la = lastRank(a);
  const lb = lastRank(b);
  if (la !== lb) return la - lb;
  return a.totalTime - b.totalTime;
}

/** Copie triée du général. */
export function sortStandings(list: readonly GpStanding[]): GpStanding[] {
  return list.slice().sort(compareStandings);
}

/**
 * Ajoute une course au général (en place). Un concurrent absent de `finish` marque 0 point et la dernière place.
 * Renvoie les points gagnés par pilote.
 */
export function applyRace(standings: GpStanding[], finish: readonly RaceFinish[]): Map<string, number> {
  const gained = new Map<string, number>();
  for (const s of standings) {
    const i = finish.findIndex((f) => f.characterId === s.characterId);
    const rank = i >= 0 ? i + 1 : standings.length;
    const pts = i >= 0 ? pointsForRank(rank) : 0;
    s.points += pts;
    s.ranks.push(rank);
    if (i >= 0 && Number.isFinite(finish[i].time)) s.totalTime += finish[i].time;
    gained.set(s.characterId, pts);
  }
  return gained;
}

/** Intentions de vote (%) arrondies à 0,1, dans l'ordre de `list`. Total nul → 0 partout. */
export function votePercents(list: readonly { points: number }[]): number[] {
  let total = 0;
  for (const s of list) total += s.points;
  return list.map((s) => (total > 0 ? Math.round((s.points / total) * 1000) / 10 : 0));
}

/** Titre humoristique selon la place finale (et l'écart au 2e pour le vainqueur). */
export function podiumTitle(rank: number, gapToSecond = 0): string {
  if (rank === 1) return gapToSecond >= GP_LANDSLIDE_GAP ? 'Élu au premier tour !' : 'Élu au second tour, sur le fil !';
  if (rank === 2) return 'Ballottage favorable';
  if (rank === 3) return 'Il y aura un second tour';
  if (rank <= 5) return 'Défaite honorable';
  if (rank <= 7) return 'Score à deux chiffres… presque';
  return 'Frais de campagne non remboursés';
}

/** Trophée d'une place finale. */
export type Trophy = 'gold' | 'silver' | 'bronze' | null;
export function trophyFor(rank: number): Trophy {
  return rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : null;
}
