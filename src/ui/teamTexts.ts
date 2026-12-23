/** Textes et pictogrammes du mode Coalitions (DESIGN §17.2 et §17.7), regroupés pour la traduction. */
import type { Camp, TeamId } from '../core/types';
import { TEAM_GAP_CLOSE, TEAM_GAP_WIDE } from '../physics/tuning';
import { t } from '../i18n';

export const TEAM_NAMES: Readonly<Record<TeamId, string>> = { gauche: t('team.gauche'), droite: t('team.droite') };
export const TEAM_SHORT: Readonly<Record<TeamId, string>> = { gauche: t('team.shortLeft'), droite: t('team.shortRight') };
export const TEAM_CHEVRONS: Readonly<Record<TeamId, string>> = { gauche: '‹', droite: '›' };
/** Boutons de choix du camp. */
export const TEAM_SIDES: Readonly<Record<TeamId, string>> = { gauche: `‹ ${t('team.left')}`, droite: `${t('team.right')} ›` };
/** Étiquette d'une carte de pilote. */
export const CAMP_LABELS: Readonly<Record<Camp, string>> = { ...TEAM_SIDES, 'sans-boussole': t('team.free') };

export const TEAM_TEXTS = {
  trackTitle: t('team.trackTitle'),
  campTitle: t('team.campTitle'),
  campOf: (chip: string): string => t('team.campOf', { x: chip }),
  freeCamp: t('team.free'),
  auto: t('team.auto'),
  counting: t('team.counting'),
  replay: t('team.replay'),
  driver: t('team.driver'),
  lost: t('team.lost'),
  total: t('team.total'),
  tight: t('team.tight'),
  shared: t('team.shared'),
  duoSame: t('team.duoSame'),
  duoOpposed: t('team.duoOpposed'),
  duoTrack: t('team.trackDuo'),
};

/** Départ. */
export function startLine(team: TeamId): string {
  return t('team.start', { team: TEAM_NAMES[team] });
}

/** Changement de tête (voir `LeadWatch`). */
export function leadLine(team: TeamId): string {
  return t('team.lead', { team: TEAM_NAMES[team] });
}

export function pts(n: number): string {
  return t('team.pts', { n });
}

/** Salon en ligne (§17.8). */
export const TEAM_LOBBY_TEXTS = {
  mode: t('team.mode'),
  race: t('play.race'),
  teams: t('teams.name'),
  full: t('team.full'),
  fullTitle: t('team.fullTitle'),
  swapped: 'Rive complète : on vous a trouvé un pilote sans boussole.',
  toAuto: 'Rive complète : vous passez en « Peu importe ».',
  autoHelp: t('team.autoHelp'),
  camp: [t('team.yours'), t('team.p2')],
};

/** Hôte parti en pleine course : score figé, sans vainqueur. */
export function provisionalLine(gauche: number, droite: number): string {
  return `Score provisoire : ${TEAM_CHEVRONS.gauche} Gauche ${gauche} – ${droite} Droite ${TEAM_CHEVRONS.droite}, aucun camp n’est déclaré vainqueur.`;
}

/** Joueur arrivé, course en cours ; à deux sur un écran, les points des deux. */
export function voteLine(n: number, n2?: number): string {
  return n2 === undefined ? t('team.vote1', { a: pts(n) }) : t('team.vote2', { a: pts(n), b: pts(n2) });
}

export function winTitle(team: TeamId): string {
  return t('team.win', { team: TEAM_NAMES[team] });
}

/** Sous-titre du tableau final selon l'écart de points. */
export function gapLine(gap: number): string {
  if (gap <= TEAM_GAP_CLOSE) return t('team.gapClose');
  return gap < TEAM_GAP_WIDE ? t('team.gapMid') : t('team.gapWide');
}

/** Chevron blanc sur la couleur du camp, bordé de blanc (couleurs : `teams.css`). */
export function teamChip(t: TeamId): string {
  return `<span class="tm-chip ${t}" role="img" aria-label="${TEAM_NAMES[t]}">${TEAM_CHEVRONS[t]}</span>`;
}
