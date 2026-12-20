/**
 * Registre des circuits. Chaque ville vit dans `src/track/cities/<id>.ts` et exporte :
 *   export const meta: TrackMeta;
 *   export function createTrack(opts?: TrackCreateOptions): TrackData;
 * Une ville absente (pas encore livrée) apparaît « Bientôt » dans le menu.
 *
 * Variantes : `create({ variant })`. Le miroir est générique (appliqué ici à tout circuit, cf.
 * `variants/mirror.ts`) ; les variantes spéciales (`meta.variants`) sont construites par la ville.
 * Identifiant composite pour le Game / les records : `lyon` (normal), `lyon:mirror`, `lyon:night`…
 */
import type { TrackCreateOptions, TrackData, TrackVariantId } from '../core/types';
import { createTestTrack } from './testTrack';
import { mirrorTrack } from './variants/mirror';

export interface TrackMeta {
  id: string;
  name: string;
  city: string;
  country: 'FR' | 'DE' | 'IT';
  /** Milestone de livraison prévu. */
  milestone: 'M1' | 'M3' | 'M4';
  /** Variantes spéciales construites par la ville (`'night'`, `'rain'`, `'strike'`). Le miroir est implicite. */
  variants?: TrackVariantId[];
}

/** Libellés de menu des variantes. */
export const VARIANT_LABELS: Record<TrackVariantId, string> = {
  normal: 'Normal',
  mirror: 'Miroir',
  night: 'Nuit — Fête des Lumières',
  rain: 'Sous la pluie',
  strike: 'Jour de grève',
};

export interface TrackEntry {
  meta: TrackMeta;
  /** null tant que le circuit n'est pas livré. */
  create: ((opts?: TrackCreateOptions) => TrackData) | null;
}

const PLANNED: TrackMeta[] = [
  { id: 'lyon', name: 'Circuit des Deux Fleuves', city: 'Lyon', country: 'FR', milestone: 'M3' },
  { id: 'hambourg', name: 'Hafen Grand Prix', city: 'Hambourg', country: 'DE', milestone: 'M3' },
  { id: 'monistrol', name: 'Sentiers du Bilhard', city: 'Monistrol-sur-Loire', country: 'FR', milestone: 'M3' },
  { id: 'lille', name: 'Pavés du Nord', city: 'Lille', country: 'FR', milestone: 'M3' },
  { id: 'paris', name: 'Grand Prix de l\u2019Étoile', city: 'Paris', country: 'FR', milestone: 'M4' },
  { id: 'rome', name: 'Circuito dei Sette Colli', city: 'Rome', country: 'IT', milestone: 'M4' },
];

type CityModule = { meta?: TrackMeta; createTrack?: (opts?: TrackCreateOptions) => TrackData };
const modules = import.meta.glob<CityModule>('./cities/*.ts', { eager: true });

export const TRACK_REGISTRY: TrackEntry[] = [
  {
    meta: { id: 'test', name: 'Circuit d\u2019essai', city: 'Rond-point de la République', country: 'FR', milestone: 'M1' },
    create: withVariants(() => createTestTrack(), []),
  },
  ...PLANNED.map((planned) => {
    const mod = modules[`./cities/${planned.id}.ts`];
    const meta = mod?.meta ?? planned;
    const create = mod?.createTrack;
    return { meta, create: create ? withVariants(create, meta.variants ?? []) : null };
  }),
];

/**
 * Enveloppe de création : `'mirror'` → circuit normal symétrisé ; variante spéciale déclarée → passée à la
 * ville ; inconnue → circuit normal.
 */
function withVariants(create: (opts?: TrackCreateOptions) => TrackData, special: TrackVariantId[]): (opts?: TrackCreateOptions) => TrackData {
  return (opts?: TrackCreateOptions): TrackData => {
    const v = opts?.variant ?? 'normal';
    if (v === 'mirror') return mirrorTrack(create({ variant: 'normal' }));
    if (v !== 'normal' && special.includes(v)) return create({ variant: v });
    return create({ variant: 'normal' });
  };
}

/** Variantes proposées pour un circuit : Normal, Miroir, puis les spéciales. */
export function trackVariants(meta: TrackMeta): TrackVariantId[] {
  return ['normal', 'mirror', ...(meta.variants ?? []).filter((v) => v !== 'normal' && v !== 'mirror')];
}

/** Identifiant composite (`lyon`, `lyon:mirror`…) — clé des records et du cache de circuits. */
export function variantTrackId(trackId: string, variant?: TrackVariantId | string | null): string {
  return !variant || variant === 'normal' ? trackId : `${trackId}:${variant}`;
}

/** Décompose un identifiant composite. */
export function parseVariantTrackId(id: string): { trackId: string; variant: TrackVariantId } {
  const i = id.indexOf(':');
  if (i < 0) return { trackId: id, variant: 'normal' };
  const v = id.slice(i + 1) as TrackVariantId;
  return { trackId: id.slice(0, i), variant: v in VARIANT_LABELS ? v : 'normal' };
}

export function getTrackEntry(id: string): TrackEntry | undefined {
  return TRACK_REGISTRY.find((e) => e.meta.id === id);
}
