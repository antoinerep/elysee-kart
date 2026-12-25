/**
 * Ce qu'une course ajoute au palmarès, lu une seule fois, à l'arrivée du joueur principal (kart 0). Rien n'est calculé en
 * course : les compteurs existent déjà, seul le plus long vol est retenu à la fermeture d'un parachute.
 */
import type { GlideEvent } from '../core/types';
import type { RaceManager } from '../core/RaceManager';
import type { PlayMode } from '../analytics';
import type { StatsBook } from './Stats';

/** Ni course à places, ni adversaires comparables : pas comptés. Le tutoriel est écarté par le Game. */
const NOT_RACES: readonly PlayMode[] = ['timetrial', 'conjugaison', 'battle'];

export class RaceStats {
  private glide = 0;
  private done = false;

  constructor(private readonly book: StatsBook) {}

  /** Nouvelle course : une course quittée ou recommencée n'a rien laissé. */
  begin(): void {
    this.glide = 0;
    this.done = false;
  }

  onGlide(e: GlideEvent, time: number): void {
    if (e.type === 'close' && e.racerId === 0) this.glide = Math.max(this.glide, time);
  }

  /** `guest` : invité en ligne, dont le rang affiché peut avoir un instantané de retard à l'arrivée. */
  finish(race: RaceManager, trackId: string, mode: PlayMode, guest: boolean): void {
    if (this.done || NOT_RACES.includes(mode)) return;
    this.done = true;
    const r = race.racers[0];
    const k = race.karts[0];
    let place = r.rank;
    if (guest) {
      place = 1;
      for (const o of race.racers) if (o !== r && o.finished && o.finishTime < r.finishTime) place++;
    }
    this.book.add({
      characterId: (r.relais?.drivers[0] ?? r.character).id,
      trackId,
      place,
      coins: race.coins.collected[0],
      tricks: k.trickScore,
      falls: race.track.fall ? k.fallCount : k.glideCrashCount,
      glide: this.glide,
    });
  }
}
