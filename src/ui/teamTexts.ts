/** Textes et pictogrammes du mode Coalitions (DESIGN §17.2 et §17.7), regroupés pour la traduction. */
import type { Camp, TeamId } from '../core/types';
import { TEAM_GAP_CLOSE, TEAM_GAP_WIDE } from '../physics/tuning';

export const TEAM_NAMES: Readonly<Record<TeamId, string>> = { gauche: 'Rive gauche', droite: 'Rive droite' };
export const TEAM_SHORT: Readonly<Record<TeamId, string>> = { gauche: 'GAUCHE', droite: 'DROITE' };
export const TEAM_CHEVRONS: Readonly<Record<TeamId, string>> = { gauche: '‹', droite: '›' };
/** Étiquette d'une carte de pilote. */
export const CAMP_LABELS: Readonly<Record<Camp, string>> = { gauche: '‹ Gauche', droite: 'Droite ›', 'sans-boussole': 'Sans boussole' };

export const TEAM_TEXTS = {
  trackTitle: 'Coalitions : choisis ton circuit',
  campTitle: 'Choisis ton camp',
  campOf: 'Son camp',
  freeCamp: 'Sans boussole',
  auto: 'Peu importe',
  counting: 'Dépouillement en cours…',
  replay: 'Nouveau scrutin',
  driver: 'Changer de pilote',
  lost: 'Place à l’opposition constructive.',
  total: 'Total',
};

export function winTitle(t: TeamId): string {
  return `Majorité pour ${TEAM_NAMES[t]} !`;
}

/** Sous-titre du tableau final selon l'écart de points. */
export function gapLine(gap: number): string {
  if (gap <= TEAM_GAP_CLOSE) return 'On recompte ? C’est tout compté.';
  return gap < TEAM_GAP_WIDE ? 'Une coalition qui tient la route.' : 'Pas besoin de second tour.';
}

/** Chevron blanc sur la couleur du camp, bordé de blanc (couleurs : `teams.css`). */
export function teamChip(t: TeamId): string {
  return `<span class="tm-chip ${t}" role="img" aria-label="${TEAM_NAMES[t]}">${TEAM_CHEVRONS[t]}</span>`;
}
