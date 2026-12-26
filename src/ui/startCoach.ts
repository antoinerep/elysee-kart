/**
 * Aide au départ turbo pour les débutants : consigne pendant le compte à rebours (jusqu'au premier départ turbo
 * réussi, puis plus jamais), et verdict court au vert. Sans DOM : `Hud` affiche ce que `update` rend.
 */
import type { StartOutcome } from '../core/startBoost';
import { START_COACH_TIME } from '../physics/tuning';

export const START_BOOST_LEARNED_KEY = 'elysee-kart.startBoost';

export type CoachView = 'tip' | Exclude<StartOutcome, 'none'> | null;

function seen(): boolean {
  try {
    return localStorage.getItem(START_BOOST_LEARNED_KEY) === '1';
  } catch {
    return false;
  }
}

export class StartCoach {
  private learned = false;
  private counting = false;
  private result: CoachView = null;
  private left = 0;

  /** Nouvelle course. */
  reset(): void {
    this.learned = seen();
    this.counting = false;
    this.result = null;
    this.left = 0;
  }

  /**
   * `outcome` : verdict du départ, lu une fois au vert. `canPress` : le joueur a de quoi accélérer pendant les feux
   * (faux au téléphone en accélération automatique, où la pédale est cachée).
   */
  update(dt: number, countdown: boolean, outcome: StartOutcome | undefined, canPress: boolean): CoachView {
    if (countdown) {
      this.counting = true;
      this.left = 0;
      return canPress && !this.learned ? 'tip' : null;
    }
    if (this.counting) {
      this.counting = false;
      if (outcome && outcome !== 'none' && canPress) {
        this.result = outcome;
        this.left = START_COACH_TIME;
        if (outcome === 'boost' && !this.learned) {
          this.learned = true;
          try {
            localStorage.setItem(START_BOOST_LEARNED_KEY, '1');
          } catch {
            /* stockage refusé : retenu pour cette course seulement */
          }
        }
      }
    }
    if (this.left <= 0) return null;
    this.left -= dt;
    return this.result;
  }
}
