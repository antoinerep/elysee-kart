/**
 * Registre des circuits. Fiches dans `cityMeta.ts` ; chaque ville vit dans `src/track/cities/<id>.ts`, chargée à la
 * demande, et exporte :
 *   export const meta = cityMeta('<id>');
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
import { CITY_METAS, type TrackMeta } from './cityMeta';
import { lazy } from '../core/chunks';

export type { TrackMeta } from './cityMeta';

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
  carnaval: 'Carnaval',
  couronnement: 'Couronnement',
  ecole: 'Sortie d’école',
  sardine: 'La sardine a bouché le port',
  fleurs: 'Tapis de fleurs',
  noel: 'Nuit de Noël',
  oldtimer: 'Course d\u2019anciennes',
  antique: 'Rome antique',
  dessert: 'Le dessert',
  nuit89: 'Nuit de 1989',
  tempete: 'Tempête au sommet',
};

export interface TrackEntry {
  meta: TrackMeta;
  /** null tant que le circuit n'est pas livré. Lève une erreur si `loaded` est faux : appeler `load()` avant. */
  create: ((opts?: TrackCreateOptions) => TrackData) | null;
  /** Le code de la ville est en mémoire. */
  readonly loaded: boolean;
  load(): Promise<void>;
}

type CityModule = { createTrack?: (opts?: TrackCreateOptions) => TrackData };
/** Un fichier par ville, téléchargé à la première demande (`TrackEntry.load`). */
const modules = import.meta.glob<CityModule>('./cities/*.ts');

export const TRACK_REGISTRY: TrackEntry[] = [
  {
    meta: { id: 'test', name: 'Circuit d\u2019essai', city: 'Rond-point de la République', country: 'FR', milestone: 'M1' },
    create: withVariants(() => createTestTrack(), []),
    loaded: true,
    load: () => Promise.resolve(),
  },
  ...CITY_METAS.map(cityEntry),
];

function cityEntry(meta: TrackMeta): TrackEntry {
  const get = modules[`./cities/${meta.id}.ts`];
  if (!get) return { meta, create: null, loaded: true, load: () => Promise.resolve() };
  const city = lazy(get);
  return {
    meta,
    create: withVariants((o) => {
      const make = city.value?.createTrack;
      if (!make) throw new Error(`Circuit pas encore chargé : ${meta.id} (TrackEntry.load)`);
      return make(o);
    }, meta.variants ?? []),
    get loaded() {
      return city.value !== null;
    },
    load: () => city.load().then(() => undefined),
  };
}

/** Toutes les villes (tests, préchargement complet). */
export async function loadAllCities(): Promise<void> {
  await Promise.all(TRACK_REGISTRY.map((e) => e.load()));
}

// Tests unitaires : `create` reste utilisable sans attente. Absent du jeu publié.
if (import.meta.env.VITEST) await loadAllCities();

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
