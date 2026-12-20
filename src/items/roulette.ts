/**
 * Tirage pondéré de la roulette (logique pure, testable). DESIGN.md §5.
 */
import type { ItemKind } from '../core/types';
import { CENSURE_MIN_RACE_TIME, ITEM_ORDER, ITEM_WEIGHTS_BY_RANK, rankBracket } from './itemTuning';

/**
 * Poids effectifs pour un rang donné. La Motion de Censure est retirée avant 30 s de course,
 * quand une censure est déjà en jeu (`censureInPlay`) et, par construction, pour le 1er.
 * Écrit dans `out` (longueur ITEM_ORDER.length) et renvoie le total.
 */
export function itemWeights(rank: number, raceTime: number, censureInPlay: boolean, out: number[]): number {
  const row = ITEM_WEIGHTS_BY_RANK[rankBracket(rank)];
  let total = 0;
  for (let i = 0; i < ITEM_ORDER.length; i++) {
    let w = row[i];
    if (ITEM_ORDER[i] === 'censure' && (raceTime < CENSURE_MIN_RACE_TIME || censureInPlay || rank <= 1)) w = 0;
    out[i] = w;
    total += w;
  }
  return total;
}

const _w: number[] = [0, 0, 0, 0, 0, 0];

/** Tire un objet. `rnd` ∈ [0,1). */
export function rollItem(rank: number, raceTime: number, censureInPlay: boolean, rnd: number): ItemKind {
  const total = itemWeights(rank, raceTime, censureInPlay, _w);
  let r = rnd * total;
  for (let i = 0; i < ITEM_ORDER.length; i++) {
    r -= _w[i];
    if (r < 0 && _w[i] > 0) return ITEM_ORDER[i];
  }
  // Repli (arrondis) : dernier objet de poids non nul.
  for (let i = ITEM_ORDER.length - 1; i >= 0; i--) if (_w[i] > 0) return ITEM_ORDER[i];
  return 'tract';
}
