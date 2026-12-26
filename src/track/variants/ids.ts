/**
 * Identifiants composites circuit × variante (module léger, sans dépendance aux villes) :
 * `lyon` (normal), `lyon:mirror`, `lyon:night`… Clé du cache de circuits du Game et des records.
 */
import type { TrackVariantId } from '../../core/types';

export const TRACK_VARIANT_IDS: readonly TrackVariantId[] = ['normal', 'mirror', 'night', 'rain', 'strike', 'braderie', 'hafenfest', 'conscrits', 'burle', 'concert', 'carnaval', 'acqua', 'noel', 'couronnement', 'ecole', 'oldtimer', 'sardine', 'antique', 'fleurs', 'dessert', 'nuit89', 'tempete', 'vernissage'];

/** Identifiant composite (`lyon`, `lyon:mirror`…). Normal → identifiant de base (rétro-compatible). */
export function variantTrackId(trackId: string, variant?: TrackVariantId | string | null): string {
  const base = parseVariantTrackId(trackId).trackId;
  if (!variant || variant === 'normal') return trackId;
  return `${base}:${variant}`;
}

/** Décompose un identifiant composite ; variante inconnue → `'normal'`. */
export function parseVariantTrackId(id: string): { trackId: string; variant: TrackVariantId } {
  const i = id.indexOf(':');
  if (i < 0) return { trackId: id, variant: 'normal' };
  const v = id.slice(i + 1) as TrackVariantId;
  return { trackId: id.slice(0, i), variant: TRACK_VARIANT_IDS.includes(v) ? v : 'normal' };
}
