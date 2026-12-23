/**
 * « Réglages » de la pause et des écrans d'avant-course (bouton ⚙️) : les mêmes panneaux que dans « Options » (Son, Graphismes et batterie, Accessibilité,
 * Commandes ou Commandes tactiles), plus les options propres au mode en cours (partage de l'écran à deux).
 * Échap ou « ← Retour » : écran d'où l'on vient.
 */
import type { MenuAction } from '../core/Input';
import { hubCard } from './hubCard';
import { MenuGroup } from './MenuGroup';
import { HUB_KEYS_HINT, SETTINGS_TITLE, type EntryText } from './menuTexts';
import { screenBar } from './screenBar';
import { closePanel, openPanel } from './screenStack';

export class SettingsHub {
  readonly root: HTMLElement;
  private readonly group: MenuGroup;
  private readonly cards: HTMLElement;
  private readonly dynamic: { b: HTMLButtonElement; hint?: () => string; visible: () => boolean }[] = [];
  onToggle: ((open: boolean) => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'overlay menu hub hub-settings hidden';
    this.root.dataset.testid = 'settings-hub';
    const box = document.createElement('div');
    box.className = 'menu-box hub-box';
    const h = document.createElement('h2');
    h.textContent = SETTINGS_TITLE;
    this.cards = document.createElement('div');
    this.cards.className = 'hub-cards';
    const hint = document.createElement('p');
    hint.className = 'menu-hint';
    hint.innerHTML = HUB_KEYS_HINT;
    box.append(h, this.cards, hint);
    this.root.appendChild(box);
    parent.appendChild(this.root);
    screenBar(this.root, box, h, () => this.hide(), 'menu-back');
    this.group = new MenuGroup(this.root);
  }

  /** `hint` : ligne recalculée à chaque affichage et à chaque clic ; `visible` : carte propre à un mode ou à un appareil. */
  add(cls: string, t: EntryText, run: () => void, visible: () => boolean = () => true, hint?: () => string): void {
    const b = hubCard(this.group, this.cards, cls, cls, t, () => {
      run();
      this.refresh();
    });
    this.dynamic.push({ b, visible, hint });
  }

  private refresh(): void {
    for (const d of this.dynamic) {
      d.b.classList.toggle('hidden', !d.visible());
      const s = d.b.querySelector('small');
      if (d.hint && s) s.textContent = d.hint();
    }
  }

  get open(): boolean {
    return !this.root.classList.contains('hidden');
  }

  show(): void {
    if (this.open) return;
    this.refresh();
    openPanel(this.root);
    this.group.select('');
    this.group.restore();
    this.onToggle?.(true);
  }

  hide(): void {
    if (!this.open) return;
    closePanel(this.root);
    this.onToggle?.(false);
  }

  /** Un panneau vient de se fermer : la carte d'où l'on vient reprend le focus. */
  refocus(): void {
    this.group.restore();
  }

  nav(a: MenuAction): void {
    if (!this.group.nav(a)) this.hide();
  }
}

/** Bouton ⚙️ en haut à droite, à gauche du son. Mêmes précautions que `MuteButton` : ni départ de course, ni touche de jeu. */
export function gearButton(parent: HTMLElement, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'gear-corner hidden';
  b.dataset.testid = 'gear';
  b.textContent = '⚙️';
  b.title = SETTINGS_TITLE;
  b.setAttribute('aria-label', SETTINGS_TITLE);
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    b.blur();
    onClick();
  });
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  b.addEventListener('keydown', (e) => e.stopPropagation());
  parent.appendChild(b);
  return b;
}
