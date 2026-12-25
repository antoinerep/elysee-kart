/**
 * Écran du circuit, hors ligne : quand construire d'avance la ville choisie. La construction bloque la page (1 à 2 s sur un
 * téléphone lent) : elle attend que le joueur ne touche plus à rien, et ne se fait qu'une fois par choix.
 */

/** Délai sans action avant de construire d'avance (s), au salon en ligne comme sur l'écran du circuit. */
export const AHEAD_IDLE_S = 1.5;

export interface AheadView {
  /** Écran de menu affiché. */
  screen: string | null;
  /** Secondes depuis la dernière action du joueur. */
  idle: number;
  /** Panneau ouvert, ou départ en cours. */
  busy: boolean;
  /** Circuit choisi, variante comprise ; null : aucun (« Surprise », circuit indisponible, code pas encore téléchargé). */
  choice: () => string | null;
  /** Déjà en mémoire. */
  built: (key: string) => boolean;
  /** Dernier circuit dont la construction a échoué : le départ réessaiera et montrera l'erreur. */
  failed: string | null;
  /** Téléphone qui affiche encore la ville de la course précédente. */
  crowded: boolean;
}

/** `drop` : libérer le circuit d'avance ; `clear` : libérer d'abord la ville affichée ; `build` : une étape de construction. */
export type AheadMove = 'wait' | 'drop' | 'clear' | 'build';

export function aheadMove(v: AheadView): AheadMove {
  // Retour au pilote : on revient d'ordinaire au même circuit.
  if (v.screen !== 'track') return v.screen === 'character' ? 'wait' : 'drop';
  if (v.busy || v.idle < AHEAD_IDLE_S) return 'wait';
  const key = v.choice();
  if (key === null || key === v.failed || v.built(key)) return 'wait';
  return v.crowded ? 'clear' : 'build';
}

/** Le navigateur demande d'économiser les données : aucune ville téléchargée avant le départ. */
export function savesData(nav: object = navigator): boolean {
  return (nav as { connection?: { saveData?: boolean } }).connection?.saveData === true;
}
