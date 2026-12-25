/**
 * Écran du circuit, hors ligne : quand construire d'avance la ville choisie. Par petites étapes, une ou deux par image : le menu
 * répond toujours. Elle s'arrête tant que le joueur agit, reprend ensuite, et ne se fait qu'une fois par choix.
 */

/** Délai sans action avant de construire d'avance (s), au salon en ligne comme sur l'écran du circuit. */
export const AHEAD_IDLE_S = 0.6;

/** Temps de construction par image (ms) : au-delà, la main est rendue après l'étape en cours (docs/PERF.md : la plus longue). */
export const AHEAD_FRAME_MS = 12;

/** Même chose derrière l'écran de chargement, où seule la barre bouge. */
export const LOADING_FRAME_MS = 60;

export interface AheadView {
  /** Écran de menu affiché. */
  screen: string | null;
  /** Secondes depuis la dernière action du joueur. */
  idle: number;
  /** Panneau ouvert, ou départ en cours. */
  busy: boolean;
  /** Circuit choisi, variante comprise ; null : aucun (« Surprise », circuit indisponible, code pas encore téléchargé, ville d'un seul bloc). */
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
