/**
 * Barre commune des écrans : « ← Retour » en haut à gauche et titre centré, fixés à l'écran (`screens.css`), donc au
 * même endroit partout, quelle que soit la hauteur du panneau. Seul composant autorisé à créer un bouton « ← Retour ».
 */
import './screens.css';
import { BACK_LABEL } from './menuTexts';

/** Bouton « ← Retour » seul. `cls` : classe propre à l'écran (tests). */
export function backButton(parent: HTMLElement, onBack: () => void, cls = ''): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `menu-btn ek-back ${cls}`.trim();
  b.textContent = BACK_LABEL;
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    b.blur();
    onBack();
  });
  b.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') e.stopPropagation(); // clic natif seul
  });
  parent.prepend(b);
  return b;
}

/** `screen` : écran entier (réserve la hauteur de la barre) ; `box` : panneau qui contient `title`. */
export function screenBar(screen: HTMLElement, box: HTMLElement, title: HTMLElement | null, onBack: () => void, cls = ''): HTMLButtonElement {
  screen.classList.add('has-bar');
  title?.classList.add('ek-title');
  return backButton(box, onBack, cls);
}
