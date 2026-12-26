/**
 * Départ turbo (A1) : ce que vaut le dernier appui sur l'accélérateur au moment du vert.
 * `early` / `late` : raté de peu (aucun effet de jeu, seulement un message).
 */
import * as T from '../physics/tuning';

export type StartOutcome = 'boost' | 'stall' | 'early' | 'late' | 'none';

/** `held` : accélérateur tenu au vert ; `pressT` : instant du dernier appui (s, négatif avant le vert). */
export function judgeStart(held: boolean, pressT: number): StartOutcome {
  if (!held) return 'none';
  if (pressT < T.START_STALL_BEFORE) return 'stall';
  if (pressT < T.START_BOOST_WINDOW_MIN) return 'early';
  return pressT <= T.START_BOOST_WINDOW_MAX ? 'boost' : 'late';
}
