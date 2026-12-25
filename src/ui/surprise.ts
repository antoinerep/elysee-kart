/** Carte « Surprise » de l'écran circuit (DESIGN.md, « Choix du circuit ») : un circuit et un de ses modes au hasard. */
import type { TrackVariantId } from '../core/types';
import { randomTrackId } from '../net/randomTrack';

/**
 * Circuits jamais tirés : le circuit d'essai, et Les Marches du pouvoir, trop dures pour être imposées sans prévenir
 * (elles se choisissent sur leur carte).
 */
export const SURPRISE_EXCLUDED: readonly string[] = ['test', 'marches'];

export interface SurpriseTrack {
  id: string;
  available: boolean;
  variants?: readonly { id: TrackVariantId }[];
}

export interface SurpriseDraw {
  trackId: string;
  variant: TrackVariantId;
}

const modesOf = (t: SurpriseTrack | undefined): TrackVariantId[] => (t?.variants?.length ? t.variants.map((v) => v.id) : ['normal']);

/**
 * Circuit uniforme, puis mode uniforme parmi les siens. `last` (tirage précédent) ne ressort pas, sauf s'il est le seul
 * possible. `fits` : circuits permis par le mode de jeu. null : aucun circuit possible.
 */
export function drawSurprise(tracks: readonly SurpriseTrack[], last: SurpriseDraw | null, fits: (id: string) => boolean = () => true, rnd: () => number = Math.random): SurpriseDraw | null {
  const pool = tracks.filter((t) => t.available && !SURPRISE_EXCLUDED.includes(t.id) && fits(t.id));
  if (!pool.length) return null;
  const fresh = (t: SurpriseTrack): TrackVariantId[] => modesOf(t).filter((v) => t.id !== last?.trackId || v !== last.variant);
  const open = pool.filter((t) => fresh(t).length > 0);
  if (!open.length) return last;
  const trackId = randomTrackId(open, rnd);
  const modes = fresh(open.find((t) => t.id === trackId) ?? open[0]);
  return { trackId, variant: modes[Math.min(modes.length - 1, Math.floor(rnd() * modes.length))] };
}
