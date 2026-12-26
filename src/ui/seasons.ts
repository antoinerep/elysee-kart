/**
 * Fêtes de saison (DESIGN.md, « Fêtes de saison ») : le mode mis en avant selon la date de l'appareil.
 * Une suggestion seulement : rien n'est présélectionné, masqué, stocké ni envoyé. Table unique, à compléter ici.
 */
import type { TrackVariantId } from '../core/types';
import type { MessageKey } from '../i18n';

/** Jour de l'année, sans année : [mois 1-12, jour 1-31]. */
export type MonthDay = readonly [month: number, day: number];

export interface Season {
  trackId: string;
  variant: TrackVariantId;
  /** Nom de la fête, montré après « En ce moment : ». */
  label: Exclude<Extract<MessageKey, `season.${string}`>, 'season.now'>;
  /** Premier et dernier jour, inclus. `to` avant `from` : la période passe le 31 décembre. */
  from: MonthDay;
  to: MonthDay;
  /** Deux périodes se croisent : la plus grande priorité gagne (0 par défaut ; égalité interdite, voir le test). */
  priority?: number;
}

export const SEASONS: readonly Season[] = [
  { trackId: 'chambre', variant: 'noel', label: 'season.noel', from: [12, 1], to: [1, 6] },
  { trackId: 'lyon', variant: 'night', label: 'season.night', from: [12, 5], to: [12, 12], priority: 1 }, // sur Noël
  { trackId: 'venise', variant: 'carnaval', label: 'season.carnaval', from: [1, 25], to: [3, 5] },
  { trackId: 'hambourg', variant: 'hafenfest', label: 'season.hafenfest', from: [5, 1], to: [5, 15] },
  { trackId: 'bruxelles', variant: 'fleurs', label: 'season.fleurs', from: [8, 10], to: [8, 25] },
  { trackId: 'caventou', variant: 'ecole', label: 'season.ecole', from: [8, 26], to: [9, 12] },
  { trackId: 'lille', variant: 'braderie', label: 'season.braderie', from: [9, 1], to: [9, 8], priority: 1 }, // sur la rentrée
  { trackId: 'stadtpark', variant: 'oldtimer', label: 'season.oldtimer', from: [9, 13], to: [9, 30] },
  { trackId: 'venise', variant: 'acqua', label: 'season.acqua', from: [10, 10], to: [10, 31] },
  { trackId: 'berlin', variant: 'nuit89', label: 'season.nuit89', from: [11, 5], to: [11, 12] },
];

const rank = ([m, d]: MonthDay): number => m * 100 + d;

/** La date (locale) tombe-t-elle dans la période ? */
export function inSeason(s: Season, date: Date): boolean {
  const day = rank([date.getMonth() + 1, date.getDate()]);
  const [a, b] = [rank(s.from), rank(s.to)];
  return a <= b ? day >= a && day <= b : day >= a || day <= b;
}

/** Fête du jour ; null hors période. */
export function seasonOn(date: Date, seasons: readonly Season[] = SEASONS): Season | null {
  let best: Season | null = null;
  for (const s of seasons) if (inSeason(s, date) && (!best || (s.priority ?? 0) > (best.priority ?? 0))) best = s;
  return best;
}
