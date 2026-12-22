/** Bouton « ← Retour » en tête d'un panneau de réglages (`.as-box`) : au doigt, Échap n'existe pas. */
import { BACK_LABEL } from './menuTexts';

export function addPanelBack(panel: HTMLElement, close: () => void): void {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'menu-btn as-back';
  b.textContent = BACK_LABEL;
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    b.blur();
    close();
  });
  b.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') e.stopPropagation(); // clic natif seul
  });
  panel.querySelector('.as-box')?.prepend(b);
}
