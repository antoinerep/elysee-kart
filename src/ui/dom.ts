/**
 * Écrit un texte en réutilisant le nœud existant. `textContent =` remplace le nœud, et ce changement de structure fait
 * recalculer au navigateur toutes les règles CSS `:has()` : sur téléphone, le style de tout le HUD à chaque image.
 */
export function setText(e: Element, s: string): void {
  const n = e.firstChild;
  if (n && n === e.lastChild && n.nodeType === 3) (n as Text).data = s;
  else e.textContent = s;
}
