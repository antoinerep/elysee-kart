/**
 * Panneaux ouverts par-dessus un écran (réglages, À propos, avis) : un panneau REMPLACE ce qu'il recouvre.
 * Le dernier ouvert est seul visible ; les autres et l'écran d'origine sont masqués (`screens.css`), sans perdre leur état.
 */
const stack: HTMLElement[] = [];

function refresh(): void {
  document.documentElement.classList.toggle('panel-open', stack.length > 0);
  stack.forEach((e, i) => e.classList.toggle('covered', i < stack.length - 1));
}

export function openPanel(root: HTMLElement): void {
  if (stack.includes(root)) return;
  root.classList.add('ek-panel');
  root.classList.remove('hidden');
  stack.push(root);
  refresh();
}

export function closePanel(root: HTMLElement): void {
  root.classList.add('hidden');
  root.classList.remove('covered');
  const i = stack.indexOf(root);
  if (i < 0) return;
  stack.splice(i, 1);
  refresh();
}

export function anyPanelOpen(): boolean {
  return stack.length > 0;
}
