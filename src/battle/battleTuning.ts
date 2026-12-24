/**
 * Mode Bataille « Débat télévisé » — constantes de gameplay (comme items/itemTuning.ts, ai/aiTuning.ts).
 * À documenter dans DESIGN.md (section Bataille, à rédiger par agent-game-designer).
 */

/** Identifiant de l'arène (à la place d'un circuit). */
export const ARENA_ID = 'battle-arena';
/** Ballons « points de sondage » par kart au départ. */
export const BATTLE_BALLOONS = 3;
/** Durée de la manche (s), à partir du feu vert. */
export const BATTLE_ROUND_TIME = 180;
/** Durée maximale de la mort subite (s) ; au-delà, départage aux arguments marqués. */
export const BATTLE_SUDDEN_DEATH_TIME = 60;
/** Invulnérabilité après la perte d'un ballon (s) : un coup = un ballon (≥ culbute max 1,2 s). */
export const BATTLE_INVULN_TIME = 1.6;
/** Délai entre la fin de manche et l'écran « Résultats du débat » (s). */
export const BATTLE_RESULTS_DELAY = 2.5;
/** Nombre de concurrents (humains + bots). */
export const BATTLE_RACERS = 8;
/** Opacité d'un kart éliminé (« grisé »). */
export const BATTLE_OUT_OPACITY = 0.3;
/** Tours fictifs passés au RaceManager (aucun tour en bataille : évite la musique « dernier tour »). */
export const BATTLE_FAKE_LAPS = 99;

// ── Arène « Plateau TV » ──
/** Boucle de patrouille (rectangle arrondi) : demi-dimensions (m) et rayon des coins. */
export const ARENA_LOOP_HALF_X = 25;
export const ARENA_LOOP_HALF_Z = 15;
export const ARENA_LOOP_CORNER = 10;
/** Distance boucle → murs (m) : arène = décalé extérieur de la boucle (≈ 90 × 70 m). */
export const ARENA_WALL_OFFSET = 20;
/** Pupitres géants (obstacles) : centre X (±), rayon des 2 cylindres de collision, écart en Z. */
export const ARENA_LECTERN_X = 14;
export const ARENA_LECTERN_RADIUS = 1.5;
export const ARENA_LECTERN_HALF_SPAN = 1.1;
/** Estrades latérales (rampes douces) : centre X (±), demi-côté du plateau, largeur des pentes, hauteur. */
export const ARENA_DAIS_X = 34;
export const ARENA_DAIS_TOP_HALF = 3;
export const ARENA_DAIS_SLOPE = 3.5;
export const ARENA_DAIS_HEIGHT = 1.1;
/** Tremplin central (dos d'âne, on monte dans les deux sens selon Z) : demi-largeur X, longueur d'une pente, hauteur, impulsion. */
export const ARENA_JUMP_HALF_WIDTH = 3.5;
export const ARENA_JUMP_LENGTH = 4;
export const ARENA_JUMP_HEIGHT = 1.0;
export const ARENA_JUMP_LAUNCH_UP = 7;
/** Rayon du cercle de départ (karts tournés vers le centre). */
export const ARENA_SPAWN_RADIUS = 24;

// ── Bots bataille ──
/** Période de re-choix de la cible (s). */
export const BBOT_RETHINK = 0.4;
/** Fuite quand il ne reste qu'1 ballon et qu'un adversaire est à moins de (m). */
export const BBOT_FLEE_RADIUS = 16;
/** Tir d'un Sondage Express : écart angulaire max (rad) et distance max (m), à skill = 1. */
export const BBOT_AIM_ANGLE = 0.14;
export const BBOT_AIM_DIST = 38;
/** Signature : adversaire à moins de (m). */
export const BBOT_SIG_RANGE = 16;
/** Une boîte ramassée est ignorée pendant (s). */
export const BBOT_BOX_MEMORY = 3;
/** Bloqué : vitesse < (m/s) pendant (s) → marche arrière pendant (s). */
export const BBOT_STUCK_SPEED = 2;
export const BBOT_STUCK_TIME = 1.0;
export const BBOT_REVERSE_TIME = 0.9;
/** Gain de braquage. */
export const BBOT_STEER_GAIN = 2.4;
/** Évitement des pupitres : distance d'anticipation (m) et marge latérale (m). */
export const BBOT_AVOID_LOOKAHEAD = 9;
export const BBOT_AVOID_MARGIN = 3.2;
