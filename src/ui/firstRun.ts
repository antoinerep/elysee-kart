/**
 * Tout premier lancement (DESIGN.md) : un nouveau joueur a Lyon et « Campagne » 100cc présélectionnés.
 * Rien n'est écrit : ce n'est qu'une présélection, tenue jusqu'à la fin de la première course (`Menus`).
 */
import type { Difficulty } from '../core/types';
import { GHOSTS_STORAGE_KEY } from '../ghost/GhostStore';
import { RECORDS_STORAGE_KEY } from '../records/Records';
import { STATS_STORAGE_KEY } from '../stats/Stats';

export const DIFFICULTY_STORAGE_KEY = 'elysee-kart.difficulty';
export const FIRST_RUN_TRACK = 'lyon';
export const FIRST_RUN_DIFFICULTY: Difficulty = '100cc';

/**
 * Traces d'un joueur existant : difficulté écrite (choisie, ou posée au chargement par les versions précédentes) et
 * courses terminées. Ni le pilote ni la dernière course (écrits avant la première arrivée) ne comptent.
 */
const PLAYED_KEYS: readonly string[] = [DIFFICULTY_STORAGE_KEY, RECORDS_STORAGE_KEY, STATS_STORAGE_KEY, GHOSTS_STORAGE_KEY];

/** Stockage absent ou qui lève : false (comportement habituel). */
export function isNewPlayer(storage: Pick<Storage, 'getItem'> | null): boolean {
  if (!storage) return false;
  try {
    return PLAYED_KEYS.every((k) => storage.getItem(k) === null);
  } catch {
    return false;
  }
}

/** Sous automatisation (Playwright), comportement habituel sauf `?firstrun=1`. */
export function detectFirstRun(search: string, webdriver: boolean, storage: Pick<Storage, 'getItem'> | null): boolean {
  const force = new URLSearchParams(search).get('firstrun');
  if (force === '0' || (webdriver && force !== '1')) return false;
  return isNewPlayer(storage);
}

export function browserFirstRun(): boolean {
  try {
    return detectFirstRun(window.location.search, navigator.webdriver === true, localStorage);
  } catch {
    return false;
  }
}
