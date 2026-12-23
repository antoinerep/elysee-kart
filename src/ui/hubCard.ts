/** Carte d'un sous-menu (mode, à plusieurs, options, réglages de la pause) : icône, nom, ligne d'explication. */
import type { MenuGroup } from './MenuGroup';
import type { EntryText } from './menuTexts';

export function hubCard(group: MenuGroup, parent: HTMLElement, id: string, cls: string, t: EntryText, run: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `menu-btn hub-card ${cls}`;
  b.innerHTML = `<i aria-hidden="true">${t.icon ?? ''}</i><b>${t.label}</b><small>${t.hint ?? ''}</small>`;
  if (t.hint) b.title = t.hint;
  parent.appendChild(b);
  group.add(id, b, run);
  return b;
}
