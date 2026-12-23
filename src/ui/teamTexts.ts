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
  tight: 'Scrutin serré !',
  shared: 'Accord de coalition !',
  duoSame: 'Même camp : vous voilà alliés.',
  duoOpposed: 'Camps opposés : débat en direct.',
  duoTrack: 'Coalitions : choisissez votre circuit',
};

/** Départ. */
export function startLine(t: TeamId): string {
  return `Vous roulez pour ${TEAM_NAMES[t]}.`;
}

/** Changement de tête (voir `LeadWatch`). */
export function leadLine(t: TeamId): string {
  return `${TEAM_NAMES[t]} prend la majorité !`;
}

export function pts(n: number): string {
  return `${n} pt${n > 1 ? 's' : ''}`;
}

/** Salon en ligne (§17.8). */
export const TEAM_LOBBY_TEXTS = {
  mode: 'Mode',
  race: 'Course',
  teams: 'Coalitions',
  full: 'Rive complète',
  fullTitle: 'Rive complète : 4 joueurs au plus par camp',
  swapped: 'Rive complète : on vous a trouvé un pilote sans boussole.',
  toAuto: 'Rive complète : vous passez en « Peu importe ».',
  autoHelp: 'camp attribué au lancement',
  camp: ['Votre camp', 'Camp de J2'],
};

/** Hôte parti en pleine course : score figé, sans vainqueur. */
export function provisionalLine(gauche: number, droite: number): string {
  return `Score provisoire : ${TEAM_CHEVRONS.gauche} Gauche ${gauche} – ${droite} Droite ${TEAM_CHEVRONS.droite}, aucun camp n’est déclaré vainqueur.`;
}

/** Joueur arrivé, course en cours ; à deux sur un écran, les points des deux. */
export function voteLine(n: number, n2?: number): string {
  return `${n2 === undefined ? `Vote enregistré : ${pts(n)}` : `Votes enregistrés : ${pts(n)} (J1), ${pts(n2)} (J2)`}. On attend les autres bulletins.`;
}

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
