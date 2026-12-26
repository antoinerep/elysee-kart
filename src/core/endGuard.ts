/**
 * Garde des écrans de fin : l'appui qui conduisait encore à l'arrivée ne doit pas quitter le classement sans
 * qu'on l'ait vu. `screen` rend l'écran de fin affiché (0 = aucun) ; le délai repart à chaque nouvel écran.
 */
import { END_CONFIRM_DELAY, END_DRIVE_QUIET } from '../physics/tuning';

export class EndGuard {
  private shown = 0;
  private since = 0;

  constructor(private readonly screen: () => number) {}

  /** À appeler à chaque image : date l'apparition de l'écran. */
  sync(now = performance.now()): void {
    const id = this.screen();
    if (id !== this.shown) this.since = now;
    this.shown = id;
  }

  /** `quiet` : repos (s) de la commande avant cet appui, Infinity si elle ne sert pas à conduire. */
  allows(quiet: number, now = performance.now()): boolean {
    this.sync(now);
    return this.shown === 0 || (now - this.since >= END_CONFIRM_DELAY * 1000 && quiet >= END_DRIVE_QUIET);
  }
}
