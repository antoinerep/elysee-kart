/**
 * Couleurs et libellés des pilotes humains (écran partagé, en ligne) — distinction humains / bots
 * (étiquettes au-dessus des karts, classements, minimap, salon). J1 jaune, J2 cyan, puis une couleur par joueur.
 */
export const HUMAN_COLORS: readonly string[] = ['#ffd23f', '#3fd1ff', '#ff7ad9', '#7dff7a', '#ff9f43', '#b18cff', '#ff5d5d', '#f2f2f2', '#5b7cff', '#c8ff2e', '#00c2a8', '#d2a679'];

/** Couleur du joueur d'index `slot` (ordre de la grille de l'hôte en ligne, J1/J2 en local). */
export function humanColor(slot: number): string {
  return HUMAN_COLORS[((slot % HUMAN_COLORS.length) + HUMAN_COLORS.length) % HUMAN_COLORS.length];
}

/** Coalitions en ligne : seuls les joueurs du poste ont une couleur (J1 jaune, J2 cyan) ; les autres ont leur camp (DESIGN §17.7). */
export const HUMAN_PLAIN = '#ffffff';
export function teamHumanColor(local: number, localCount: number): string {
  return local >= 0 && local < localCount ? humanColor(local) : HUMAN_PLAIN;
}

/** Icônes : humain / bot. */
export const HUMAN_ICON = '👤';
export const BOT_ICON = '🤖';
