/**
 * Bouton 🔊/🔇 en coin haut-droit (menus, salon en ligne, pause, tableau final) : coupe tout le son en un clic.
 * État persisté par `AudioSettings` (clé `elysee-kart.audio`, champ `muted`, lu au démarrage avant toute lecture).
 * Masqué en course (hors pause) et sur l'écran titre (qui a son propre bouton dans la rangée secondaire).
 */
import { muteIcon } from './Menus';

export class MuteButton {
  readonly el: HTMLButtonElement;
  private shown = false;

  constructor(parent: HTMLElement, onClick: () => void) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mute-corner hidden';
    b.title = 'Couper / rétablir le son';
    b.addEventListener('click', (e) => {
      e.stopPropagation(); // un clic sur le titre lancerait la partie
      onClick();
    });
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('keydown', (e) => e.stopPropagation());
    parent.appendChild(b);
    this.el = b;
  }

  setMuted(muted: boolean): void {
    this.el.textContent = muteIcon(muted);
    this.el.setAttribute('aria-label', muted ? 'Son coupé — rétablir le son' : 'Couper le son');
    this.el.setAttribute('aria-pressed', String(muted));
    this.el.classList.toggle('muted', muted);
  }

  /** Appelé à chaque frame : ne touche le DOM que si la visibilité change. */
  setVisible(v: boolean): void {
    if (v === this.shown) return;
    this.shown = v;
    this.el.classList.toggle('hidden', !v);
  }
}
