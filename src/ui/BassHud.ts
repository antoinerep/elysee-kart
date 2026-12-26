/**
 * Vagues de basses (`TrackData.bass`) : bandeau d'annonce, puis « Saute ! » quand le front arrive, et un mot quand la vague est
 * bien prise. Une instance par vue. Même bandeau que les rafales (`storm.css`), sans clignotement.
 */
import type { RaceManager } from '../core/RaceManager';
import { t } from '../i18n';
import { bassCue } from '../physics/bass';
import './storm.css';

export class BassHud {
  private el: HTMLDivElement | null = null;
  private cue = 0;
  private good = -1;

  constructor(private readonly root: HTMLElement, private readonly say: (text: string) => void) {}

  clear(): void {
    this.good = -1;
    this.show(0);
  }

  private show(cue: 0 | 1 | 2): void {
    if (cue === this.cue) return;
    this.cue = cue;
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.className = 'hud-gust hud-bass hidden';
      this.el.setAttribute('role', 'status');
      this.el.innerHTML = '<svg viewBox="0 0 48 24" aria-hidden="true"><path d="M4 18a20 14 0 0 1 40 0M13 18a11 8 0 0 1 22 0"/></svg><span></span>';
      this.root.appendChild(this.el);
    }
    this.el.classList.toggle('hidden', cue === 0);
    this.el.classList.toggle('blow', cue === 2);
    if (cue) this.el.lastElementChild!.textContent = t(cue === 2 ? 'hud.bassJump' : 'hud.bass');
  }

  update(race: RaceManager, id: number): void {
    if (!race.track.bass) {
      if (this.cue) this.clear();
      return;
    }
    const kart = race.karts[id];
    this.show(race.phase === 'racing' && !race.racers[id].finished ? bassCue(race.track, kart) : 0);
    if (this.good >= 0 && kart.bassGoodCount > this.good) this.say(t('hud.bassGood'));
    this.good = kart.bassGoodCount;
  }
}
