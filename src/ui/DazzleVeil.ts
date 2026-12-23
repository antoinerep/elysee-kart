/**
 * Voile du Selfie-flash (Bardella) dans la vue du joueur ébloui : un halo blanc, dense au bord et léger au centre pour
 * que la route reste lisible. Une seule montée puis une descente continue : aucun clignotement. Atténué et uniforme en
 * « mouvements réduits ». Placé sous les éléments du HUD, propre à chaque vue en écran partagé.
 */
import { SELFIE_VEIL_CENTER, SELFIE_VEIL_EDGE, SELFIE_VEIL_REDUCED, SELFIE_VEIL_RISE } from '../items/itemTuning';
import { reducedMotionActive } from './a11yPrefs';

export class DazzleVeil {
  private readonly el: HTMLDivElement;
  private left = 0;
  private total = 1;
  private shown = '0';

  constructor(layer: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'hud-dazzle';
    Object.assign(this.el.style, { position: 'absolute', inset: '0', pointerEvents: 'none', opacity: '0', display: 'none' });
    layer.insertBefore(this.el, layer.firstChild);
  }

  start(duration: number): void {
    const c = `rgba(255,252,240,`;
    const edge = SELFIE_VEIL_EDGE;
    this.el.style.background = reducedMotionActive()
      ? `${c}${SELFIE_VEIL_REDUCED})`
      : `radial-gradient(ellipse 62% 58% at 50% 58%, ${c}${SELFIE_VEIL_CENTER}) 0%, ${c}${SELFIE_VEIL_CENTER}) 35%, ${c}${edge}) 100%)`;
    this.left = this.total = duration;
    this.el.style.display = '';
  }

  update(dt: number): void {
    if (this.left <= 0) return;
    this.left = Math.max(0, this.left - dt);
    const age = this.total - this.left;
    const k = Math.min(1, age / SELFIE_VEIL_RISE, this.left / (this.total * 0.5));
    const o = k.toFixed(2);
    if (o !== this.shown) this.el.style.opacity = this.shown = o;
    if (this.left === 0) this.el.style.display = 'none';
  }

  clear(): void {
    this.left = 0;
    this.el.style.display = 'none';
  }
}
