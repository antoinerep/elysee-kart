/**
 * Couleurs et libellés des pilotes humains (écran partagé, en ligne) — distinction humains / bots
 * (étiquettes au-dessus des karts, classements, minimap, salon). J1 jaune, J2 cyan, puis une couleur par joueur.
 */
export const HUMAN_COLORS: readonly string[] = ['#ffd23f', '#3fd1ff', '#ff7ad9', '#7dff7a', '#ff9f43', '#b18cff', '#ff5d5d', '#f2f2f2'];

/** Couleur du joueur d'index `slot` (ordre de la grille de l'hôte en ligne, J1/J2 en local). */
export function humanColor(slot: number): string {
  return HUMAN_COLORS[((slot % HUMAN_COLORS.length) + HUMAN_COLORS.length) % HUMAN_COLORS.length];
}

/** Icônes : humain / bot. */
export const HUMAN_ICON = '👤';
export const BOT_ICON = '🤖';
