/** Bouton « Circuit suivant » du tableau final : ordre du menu, en boucle. */
import type { PlayMode } from '../analytics';
import { SURPRISE_EXCLUDED } from '../ui/surprise';

/** Modes sans suite à eux : course simple hors ligne, à un ou deux joueurs. */
export function hasNextTrack(mode: PlayMode): boolean {
  return mode === 'solo' || mode === 'split';
}

/**
 * Circuit qui suit `current` (identifiant sans variante) dans `tracks`. Sautés : circuits pas encore livrés, circuit d'essai
 * et Les Marches du pouvoir (comme « Surprise »). null : aucun autre circuit.
 */
export function nextTrackId(tracks: readonly { id: string; available: boolean }[], current: string): string | null {
  const from = tracks.findIndex((t) => t.id === current);
  for (let k = 1; k <= tracks.length; k++) {
    const t = tracks[(from + k) % tracks.length];
    if (t.available && t.id !== current && !SURPRISE_EXCLUDED.includes(t.id)) return t.id;
  }
  return null;
}
