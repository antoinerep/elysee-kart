/** Visuel de la règle de chute, appelé à chaque image par le Game : drapeaux levés, karts protégés légèrement transparents. */
import { FALL_GHOST_OPACITY } from '../physics/tuning';
import type { RaceManager } from './RaceManager';

interface Fadable {
  readonly opacity: number;
  setOpacity(o: number): void;
}

export class FallView {
  private race: RaceManager | null = null;
  private reached = -1;

  /** Après le calcul de l'occlusion. `views` : opacités par vue en écran partagé, null en vue unique. */
  update(race: RaceManager, locals: number, models: readonly Fadable[], views: readonly number[][] | null): void {
    const falls = race.falls;
    if (!falls) return;
    if (race !== this.race) {
      this.race = race;
      this.reached = -1;
    }
    let top = 0;
    for (let i = 0; i < locals && i < race.racers.length; i++) top = Math.max(top, race.racers[i].flag ?? 0);
    if (top !== this.reached) {
      this.reached = top;
      falls.rule.showFlags?.(top);
    }
    for (let i = 0; i < race.karts.length; i++) {
      const k = race.karts[i];
      if (k.protectTime <= 0 || k.returning) continue;
      if (!views) {
        if (models[i].opacity > FALL_GHOST_OPACITY) models[i].setOpacity(FALL_GHOST_OPACITY);
      } else for (const op of views) if (op[i] > FALL_GHOST_OPACITY) op[i] = FALL_GHOST_OPACITY;
    }
  }
}
