/**
 * Écrit un texte en réutilisant le nœud existant. `textContent =` remplace le nœud, et ce changement de structure fait
 * recalculer au navigateur toutes les règles CSS `:has()` : sur téléphone, le style de tout le HUD à chaque image.
 */
export function setText(e: Element, s: string): void {
  const n = e.firstChild;
  if (n && n === e.lastChild && n.nodeType === 3) (n as Text).data = s;
  else e.textContent = s;
}

const playing = new WeakMap<Element, Animation>();

/**
 * Rejoue une animation courte sur `e` en arrêtant la précédente. `getAnimations()` ferait recalculer aussitôt le style de
 * toute la page, plusieurs fois par image quand les coups s'enchaînent.
 */
export function replayAnimation(e: Element, frames: Keyframe[], options: KeyframeAnimationOptions): void {
  playing.get(e)?.cancel();
  const a = e.animate?.(frames, options);
  if (a) playing.set(e, a);
}
