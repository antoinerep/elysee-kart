/**
 * Pilotes en vedette sur l'écran titre : trois karts photographiés une seule fois (aperçu 3D existant → canvas 2D),
 * quand le titre est à l'écran et le navigateur au repos. Aucun coût ensuite.
 */
import type { CharacterDef } from '../core/types';
import { CHARACTERS, drawable } from '../data/characters';
import type { CharacterPreview } from './CharacterPreview';

export const TITLE_STARS = 3;

/** `favourite` au centre (dernier pilote joué), les autres tirés au hasard parmi les pilotes jouables. */
export function pickStars(favourite: CharacterDef | undefined, pool: readonly CharacterDef[] = CHARACTERS, random: () => number = Math.random): CharacterDef[] {
  const rest = pool.filter((c) => drawable(c) && c.id !== favourite?.id);
  const out = favourite ? [favourite] : [];
  while (out.length < TITLE_STARS && rest.length > 0) out.push(...rest.splice(Math.floor(random() * rest.length), 1));
  return out;
}

/** `favourite` est lu au moment de la photo (les pilotes perso sont alors chargés). */
export function scheduleTitleStars(canvas: HTMLCanvasElement, preview: CharacterPreview, favourite: () => CharacterDef | undefined): void {
  if (typeof IntersectionObserver !== 'function') return;
  const shoot = (): void => {
    if (preview.photograph(pickStars(favourite()), canvas)) canvas.classList.add('ready');
  };
  const io = new IntersectionObserver((seen) => {
    if (!seen.some((e) => e.isIntersecting)) return;
    io.disconnect();
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(shoot, { timeout: 1500 });
    else window.setTimeout(shoot, 400);
  });
  io.observe(canvas);
}
