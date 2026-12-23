/** Choix de la langue sur la page publique des retours (dans le jeu : bouton du titre et carte des Options, `Menus.ts`). */
import { LANGS, LANG_NAMES, getLang, switchLang } from '../i18n';
import './langSelector.css';

export function addPageLang(parent: HTMLElement): void {
  const box = document.createElement('div');
  box.className = 'lang-row';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Langue / Language');
  for (const l of LANGS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lang-btn';
    b.dataset.lang = l;
    b.lang = l;
    b.textContent = LANG_NAMES[l];
    b.setAttribute('aria-pressed', String(l === getLang()));
    b.addEventListener('click', () => switchLang(l));
    box.appendChild(b);
  }
  parent.appendChild(box);
}
