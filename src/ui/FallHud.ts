/**
 * Circuit à règle de chute (docs/circuit-tres-dur.md §4) : voile gris-bleu dans la vue du joueur qui tombe (une seule
 * montée, une seule descente, sous les éléments du HUD), et compte à rebours de fermeture dans le bloc du chrono.
 */
import type { RaceManager } from '../core/RaceManager';
import type { FallMode, FallReturn } from '../core/types';
import { FALL_CLOSE_WARNING } from '../physics/tuning';
import { t } from '../i18n';
import './fall.css';

/** Message court d'un retour. */
export function fallText(kind: FallReturn): string {
  return kind === 'start' ? t('hud.fallStart') : kind === 'mercy' ? t('hud.fallMercy') : t('hud.fallFlag');
}

/** À quoi sert un drapeau, selon la règle de la course ; null en contre-la-montre, où une chute ramène toujours au départ. */
export function flagText(f: { readonly mode: FallMode; readonly timeTrial: boolean } | null | undefined): string | null {
  return !f || f.timeTrial ? null : f.mode === 'soft' ? t('hud.flagSoft') : t('hud.flagStrict');
}

export class FallHud {
  private readonly veil: HTMLDivElement;
  private readonly close: HTMLDivElement;
  private shown = '0';
  private left = -1;

  constructor(layer: HTMLElement, timer: HTMLElement) {
    this.veil = document.createElement('div');
    this.veil.className = 'hud-fall-veil';
    layer.insertBefore(this.veil, layer.firstChild);
    this.close = document.createElement('div');
    this.close.className = 'hud-fall-close hidden';
    this.close.setAttribute('role', 'status');
    timer.appendChild(this.close);
  }

  update(race: RaceManager, id: number): void {
    const f = race.falls;
    const v = f?.veil[id] ?? 0;
    const o = (v * v * (3 - 2 * v)).toFixed(2);
    if (o !== this.shown) this.veil.style.opacity = this.shown = o;
    const s = f && f.closeIn >= 0 && f.closeIn <= FALL_CLOSE_WARNING && race.phase === 'racing' && !race.racers[id].finished ? Math.ceil(f.closeIn) : -1;
    if (s === this.left) return;
    this.left = s;
    this.close.classList.toggle('hidden', s < 0);
    if (s >= 0) this.close.textContent = t('hud.fallClose', { n: s });
  }
}
