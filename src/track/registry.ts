/**
 * Registre des circuits. Fiches dans `cityMeta.ts` ; chaque ville vit dans `src/track/cities/<id>.ts`, chargée à la
 * demande, et exporte :
 *   export const meta = cityMeta('<id>');
 *   export function createTrack(opts?: TrackCreateOptions): TrackData;
 *   export function* trackSteps(opts?: TrackCreateOptions): Steps<TrackData>; // la même, découpée (core/steps.ts)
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
import { runSteps, type Steps } from '../core/steps';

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
  burle: 'La burle',
  concert: 'Soir de concert',
  carnaval: 'Carnaval',
  acqua: 'Acqua alta',
  couronnement: 'Couronnement',
  ecole: 'Sortie d’école',
  sardine: 'La sardine a bouché le port',
  fleurs: 'Tapis de fleurs',
  noel: 'Nuit de Noël',
  oldtimer: 'Course d\u2019anciennes',
  vernissage: 'Vernissage',
  antique: 'Rome antique',
  dessert: 'Le dessert',
  nuit89: 'Nuit de 1989',
  tempete: 'Tempête au sommet',
};

export interface TrackEntry {
  meta: TrackMeta;
  /** null tant que le circuit n'est pas livré. Lève une erreur si `loaded` est faux : appeler `load()` avant. */
  create: ((opts?: TrackCreateOptions) => TrackData) | null;
  /** Le même circuit que `create`, par étapes. null : ville pas encore découpée, `create` seulement. */
  readonly steps: ((opts?: TrackCreateOptions) => Steps<TrackData>) | null;
  /** Le code de la ville est en mémoire. */
  readonly loaded: boolean;
  load(): Promise<void>;
}

type CityModule = {
  createTrack?: (opts?: TrackCreateOptions) => TrackData;
  trackSteps?: (opts?: TrackCreateOptions) => Steps<TrackData>;
};
/** Un fichier par ville, téléchargé à la première demande (`TrackEntry.load`). */
const modules = import.meta.glob<CityModule>('./cities/*.ts');

export const TRACK_REGISTRY: TrackEntry[] = [
  {
    meta: { id: 'test', name: 'Circuit d\u2019essai', city: 'Rond-point de la République', country: 'FR', milestone: 'M1', level: 'easy' },
    create: (o) => runSteps(variantSteps(testSteps, [], o)),
    steps: null,
    loaded: true,
    load: () => Promise.resolve(),
  },
  ...CITY_METAS.map(cityEntry),
];

function cityEntry(meta: TrackMeta): TrackEntry {
  const get = modules[`./cities/${meta.id}.ts`];
  if (!get) return { meta, create: null, steps: null, loaded: true, load: () => Promise.resolve() };
  const city = lazy(get);
  const raw = function* (o?: TrackCreateOptions): Steps<TrackData> {
    const m = city.value;
    if (m?.trackSteps) return yield* m.trackSteps(o);
    if (!m?.createTrack) throw new Error(`Circuit pas encore chargé : ${meta.id} (TrackEntry.load)`);
    return m.createTrack(o);
  };
  const steps = (o?: TrackCreateOptions): Steps<TrackData> => variantSteps(raw, meta.variants ?? [], o);
  return {
    meta,
    create: (o) => runSteps(steps(o)),
    get steps() {
      return city.value?.trackSteps ? steps : null;
    },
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

function* testSteps(): Steps<TrackData> {
  return createTestTrack();
}

/**
 * Enveloppe de création : `'mirror'` → circuit normal symétrisé ; variante spéciale déclarée → passée à la
 * ville ; inconnue → circuit normal.
 */
function* variantSteps(raw: (opts?: TrackCreateOptions) => Steps<TrackData>, special: TrackVariantId[], opts?: TrackCreateOptions): Steps<TrackData> {
  const v = opts?.variant ?? 'normal';
  const t = yield* raw({ variant: v !== 'mirror' && special.includes(v) ? v : 'normal' });
  yield;
  // Virages relevés : calques de chaussée du décor relevés une fois le circuit complet (avant le miroir).
  const sp = (t as { spline?: unknown }).spline;
  if (sp instanceof TrackSpline) drapeDecorOnBank(t.root, sp);
  if (v !== 'mirror') return t;
  yield;
  return mirrorTrack(t);
}

/** Variantes proposées pour un circuit : Normal, Miroir, puis les spéciales. */
export function trackVariants(meta: TrackMeta): TrackVariantId[] {
  return ['normal', 'mirror', ...(meta.variants ?? []).filter((v) => v !== 'normal' && v !== 'mirror')];
}

export { parseVariantTrackId, variantTrackId } from './variants/ids';

export function getTrackEntry(id: string): TrackEntry | undefined {
  return TRACK_REGISTRY.find((e) => e.meta.id === id);
}
