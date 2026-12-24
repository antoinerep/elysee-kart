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
import { TrackSpline } from './TrackBuilder';
import { drapeDecorOnBank } from './bankDrape';

export interface TrackMeta {
  id: string;
  name: string;
  city: string;
  country: 'FR' | 'DE' | 'IT' | 'BE' | 'GB';
  /** Milestone de livraison prévu. */
  milestone: 'M1' | 'M3' | 'M4' | 'M7';
  /** Variantes spéciales construites par la ville (`'night'`, `'rain'`, `'strike'`, `'braderie'`, `'hafenfest'`, `'conscrits'`). Le miroir est implicite. */
  variants?: TrackVariantId[];
}

/** Libellés de menu des variantes. */
export const VARIANT_LABELS: Record<TrackVariantId, string> = {
  normal: 'Normal',
  mirror: 'Miroir',
  night: 'Nuit — Fête des Lumières',
  rain: 'Sous la pluie',
  strike: 'Jour de grève',
  braderie: 'Braderie',
  hafenfest: 'Hafengeburtstag (fête du port)',
  conscrits: 'Fête des conscrits',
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
  { id: 'berlin', name: 'Spree Express', city: 'Berlin', country: 'DE', milestone: 'M4' },
  { id: 'marseille', name: 'Corniche de la Bonne Mère', city: 'Marseille', country: 'FR', milestone: 'M7' },
  { id: 'bruxelles', name: 'Rallye de la Grand-Place', city: 'Bruxelles', country: 'BE', milestone: 'M7' },
  { id: 'londres', name: 'Thames Tour', city: 'Londres', country: 'GB', milestone: 'M7' },
  { id: 'venise', name: 'Gran Premio dei Canali', city: 'Venise', country: 'IT', milestone: 'M7' },
  { id: 'repas', name: 'Repas présidentiel', city: 'Palais de l\u2019Élysée', country: 'FR', milestone: 'M7' },
  { id: 'chambre', name: 'La Chambre', city: 'Chambre d\u2019enfant', country: 'FR', milestone: 'M7' },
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
function withVariants(createRaw: (opts?: TrackCreateOptions) => TrackData, special: TrackVariantId[]): (opts?: TrackCreateOptions) => TrackData {
  // Virages relevés : calques de chaussée du décor relevés une fois le circuit complet (avant le miroir).
  const create = (o: TrackCreateOptions): TrackData => {
    const t = createRaw(o);
    const sp = (t as { spline?: unknown }).spline;
    if (sp instanceof TrackSpline) drapeDecorOnBank(t.root, sp);
    return t;
  };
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

export { parseVariantTrackId, variantTrackId } from './variants/ids';

export function getTrackEntry(id: string): TrackEntry | undefined {
  return TRACK_REGISTRY.find((e) => e.meta.id === id);
}
