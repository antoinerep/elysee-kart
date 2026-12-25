/**
 * Fondu du Coup d'État dans la vue du joueur concerné : l'image s'assombrit, il change de place, l'image revient. Une seule
 * descente et une seule remontée, sans flash. Sous les éléments du HUD, propre à chaque vue en écran partagé.
 */
export class CoupVeil {
  private readonly el: HTMLDivElement;
  private shown = 0;

  constructor(layer: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'hud-coup-veil';
    Object.assign(this.el.style, { position: 'absolute', inset: '0', pointerEvents: 'none', background: '#10132a', display: 'none' });
    layer.insertBefore(this.el, layer.firstChild);
  }

  /** `k` : 0 = image normale, 1 = noir complet. */
  set(k: number): void {
    const o = Math.round(k * 50) / 50;
    if (o === this.shown) return;
    if ((o > 0) !== (this.shown > 0)) this.el.style.display = o > 0 ? '' : 'none';
    this.shown = o;
    this.el.style.opacity = String(o);
  }
}
