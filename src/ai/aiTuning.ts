/**
 * Élysée Kart — constantes de l'IA des bots (Milestone 2). Cf. DESIGN.md §6 et docs/RESEARCH.md §1.7.
 * Les bots n'ont aucun avantage physique : ils écrivent seulement `racer.input`.
 * (Rubber-banding : bots au contact des humains, `src/ai/packControl.ts` + `BOT_PACK_*` ci-dessous, appliqué par
 * core/RaceManager via `kart.externalSpeedMult` et `BotBrain.setPackEffort` — docs/BOTS-PACK.md.)
 */
import type { Difficulty, ItemKind } from '../core/types';
import { BOT_PACK_50CC_LEAD, type PackLead } from '../physics/tuning';

// ───────────────────────────── Suivi de trajectoire ─────────────────────────────
/** Lookahead du point visé : base (m) + temps (s) × vitesse. */
export const AI_LOOKAHEAD_BASE = 8;
export const AI_LOOKAHEAD_TIME = 0.6;
/** Dans les virages, le lookahead est réduit pour que la corde ne coupe pas de plus de AI_MAX_CUT (m)… */
export const AI_MAX_CUT = 1.2;
/** …sans descendre sous ce minimum (m). */
export const AI_LOOKAHEAD_MIN = 7;
/** Rappel vers la route quand |lateral| dépasse roadHalfWidth − 0.5 (braquage par mètre). */
export const AI_EDGE_GAIN = 0.5;
/** Marge (m) entre la ligne visée et le bord de la route : |offset| ≤ roadHalfWidth − marge. */
export const AI_LINE_MARGIN = 2;
/** Gain dérivé du contrôleur PD de direction (s). */
export const AI_STEER_KD = 0.08;
/** Réactivité du braquage (1/s) : min (skill 0) → max (skill 1). */
export const AI_STEER_RATE_MIN = 7;
export const AI_STEER_RATE_MAX = 30;
/** Erreur de trajectoire (m, amplitude du bruit lissé) à skill 0 ; nulle à skill 1. */
export const AI_LINE_ERROR_MAX = 2.2;
/** Période de renouvellement du bruit de trajectoire (s). */
export const AI_NOISE_PERIOD_MIN = 1.2;
export const AI_NOISE_PERIOD_MAX = 3.0;

// ───────────────────────────── Vitesse / freinage ─────────────────────────────
/** Lacet max disponible hors drift (rad/s) utilisé pour la vitesse admissible (≈ TURN_RATE_HIGH avec marge). */
export const AI_SAFE_TURN_RATE = 1.6;
/** Fenêtre d'anticipation de la courbure pour le gaz : base (m) + temps (s) × v. */
export const AI_BRAKE_LOOK_BASE = 15;
export const AI_BRAKE_LOOK_TIME = 1.2;
/** Au-delà de vAdmissible + cette marge : on lâche le gaz ; + BRAKE_MARGIN : freinage léger. */
export const AI_COAST_MARGIN = 1;
export const AI_BRAKE_MARGIN = 4;
export const AI_BRAKE_AMOUNT = 0.35;

// ───────────────────────────── Drift ─────────────────────────────
/** Fenêtre (m) sur laquelle on mesure le virage à venir pour décider un drift. */
export const AI_DRIFT_LOOK = 28;
/** Décalage (s × v) du début de la fenêtre de décision. */
export const AI_DRIFT_LEAD_TIME = 0.25;
/** Cap cumulé (rad) sur la fenêtre au-delà duquel on drifte (≈ rayon < 50 m). */
export const AI_DRIFT_MIN_HEADING = 0.55;
/** Vitesse minimale (fraction de MAX_SPEED) pour tenter un drift. */
export const AI_DRIFT_MIN_SPEED_FRAC = 0.55;
/** Lacet requis (rad/s) pour qu'un drift soit utile : entre min et max des lacets de drift. */
export const AI_DRIFT_MIN_RATE = 0.95;
/** On relâche quand le virage restant (cap sur 15 m) passe sous ce seuil (rad). */
export const AI_DRIFT_EXIT_HEADING = 0.22;
export const AI_DRIFT_EXIT_LOOK = 15;
/** Chaque moitié de la fenêtre doit tourner d'au moins ce cap (rad), du même côté (exclut les S). */
export const AI_DRIFT_HALF_HEADING = 0.15;
/** Pas de drift si l'on est déjà à plus de ce décalage (m) du côté intérieur. */
export const AI_DRIFT_MAX_INSIDE = 2.5;
/** Durée minimale (s) avant qu'une sortie de virage puisse relâcher le drift. */
export const AI_DRIFT_MIN_TIME = 0.6;
/** Délai avant un nouveau drift (s). */
export const AI_DRIFT_COOLDOWN = 0.4;
/** Abandon si le drift n'a pas démarré après le hop (s). */
export const AI_DRIFT_START_TIMEOUT = 0.45;
/** Drift max (s). */
export const AI_DRIFT_MAX_TIME = 4.5;

// ───────────────────────────── Figures ─────────────────────────────
/** Distance max (m) à un tremplin pour considérer qu'un saut en vient. */
export const AI_RAMP_RADIUS = 30;
/** Délai après décollage avant la 1re figure (s). */
export const AI_TRICK_DELAY = 0.04;
/** Marge (s) exigée sur le temps de vol estimé pour enchaîner une 2e figure. */
export const AI_TRICK_MARGIN = 0.12;

// ───────────────────────────── Évitement ─────────────────────────────
/** Distance devant (m) et demi-largeur (m) du couloir surveillé. */
export const AI_AVOID_AHEAD_KART = 14;
export const AI_AVOID_AHEAD_TRAP = 22;
export const AI_AVOID_HALF_WIDTH = 2.3;
/** Décalage d'évitement (m) et vitesse de convergence (1/s). */
export const AI_AVOID_OFFSET = 3.2;
export const AI_AVOID_RATE = 4;
/** Péage : distance (m) à laquelle un bot choisit sa voie (payante s'il a une pièce), et avance de ce choix sur l'évitement du fût. */
export const AI_TOLL_AHEAD = 90;
export const AI_TOLL_FIRST = 8;

// ───────────────────────────── Coincé ─────────────────────────────
export const AI_STUCK_SPEED = 2;
export const AI_STUCK_TIME = 1.5;
export const AI_REVERSE_TIME = 0.8;
/**
 * Bloqué de nouveau hors route à moins de cette distance (m) : recul long (s, un peu plus que OOB_STUCK_TIME, donc il finit
 * dehors ou reposé sur la piste), nez ramené dans l'axe (gain, 1/rad).
 */
export const AI_STUCK_NEAR = 6;
export const AI_WEDGED_REVERSE_TIME = 4;
export const AI_WALL_ALIGN = 3;
/** Pincé entre le mur (à moins de cette marge, m) et une pile : sous cette vitesse (m/s) pendant ce délai (s), recul dans l'axe (s). */
export const AI_WALL_ALONG = 0.6;
export const AI_PINCH_SPEED = 3;
export const AI_PINCH_TIME = 0.2;
export const AI_PINCH_REVERSE_TIME = 1.3;
/** Recul qui ne bouge plus (dos au mur, s) : il repart en avant, sans se croire pincé pendant ce délai (s). */
export const AI_REVERSE_STALL_TIME = 0.4;
export const AI_REVERSE_STALL_SPEED = 0.5;
export const AI_REVERSE_STALL_HOLD = 1.2;
/** 150cc / Élysée : bloqué reconnu plus vite (s). */
export const AI_STUCK_TIME_EXPERT = 0.8;

// ───────────────────────────── Objets & signature ─────────────────────────────
/** Délai aléatoire (s) entre la fin de la roulette et l'envisagement de l'objet. */
export const AI_ITEM_DELAY_MIN = 0.4;
export const AI_ITEM_DELAY_MAX = 1.6;
/** Cône (cosinus du demi-angle) et portée (m) pour tirer un Sondage Express. */
export const AI_FIRE_CONE_COS = 0.975;
export const AI_FIRE_RANGE = 55;
/** Un kart à moins de cette distance derrière (m) déclenche le Tract posé. */
export const AI_TRACT_FOLLOW_DIST = 18;
/** Le Tract est lancé devant si une cible est entre ces distances (m), dans le cône. */
export const AI_TRACT_THROW_MIN = 9;
export const AI_TRACT_THROW_MAX = 20;
/** Bouclier : gardé jusqu'à une menace à moins de ce rayon (m) ou ce délai (s). */
export const AI_SHIELD_THREAT_DIST = 25;
export const AI_SHIELD_MAX_HOLD = 5;
/** Coalition : ligne droite = cap cumulé < seuil (rad) sur la distance (m). */
export const AI_STRAIGHT_LOOK = 45;
export const AI_STRAIGHT_HEADING = 0.25;
/** Délai max (s) avant d'utiliser un objet quoi qu'il arrive. */
export const AI_ITEM_MAX_HOLD = 9;
/** Étoile : rival à moins de cette distance (m) devant → tout de suite ; sinon après ce délai (s). */
export const AI_ETOILE_RANGE = 45;
export const AI_ETOILE_HOLD = 3;
/** Grosse Valise : ouverte tout de suite à partir de ce rang ; devant, gardée AI_ITEM_MAX_HOLD s (une boîte peut la remplacer). */
export const AI_VALISE_RANK = 3;
/** Signature : délai aléatoire (s) après recharge (DESIGN §4.2). */
export const AI_SIGNATURE_DELAY_MAX = 4;
/** Ippon (Riner) : déclenche si un rival est à ≤ 5 m dans le cône de saisie (demi-angle 100°). */
export const AI_IPPON_RANGE = 5;
export const AI_IPPON_CONE_COS = Math.cos((100 * Math.PI) / 180);
/** Ippon : sans cible après ce délai (s) de jauge pleine, l'utiliser comme boost « Hajime ! » en ligne droite. */
export const AI_IPPON_FALLBACK_DELAY = 4;
/** Douane ! (Le Pen) : posée quand un rival la suit à moins de cette distance (m), derrière elle. */
export const AI_DOUANE_FOLLOW_DIST = 20;
/** Demi-largeur (m) du couloir arrière surveillé pour la Douane (la barrière couvre la moitié de la route). */
export const AI_DOUANE_FOLLOW_HALF_WIDTH = 8;
/** Signatures « tactiques » (Douane, En même temps) : utilisées quoi qu'il arrive après ce délai jauge pleine (s). */
export const AI_SIG_TACTICAL_MAX_HOLD = 10;

// Pouvoirs de src/items/powers (`powerTactics.ts`) : distances en m, durées en s.
/** Selfie-flash : portée utile (< 25 m) et pente du faisceau (< tan 15°). */
export const AI_SELFIE_RANGE = 23;
export const AI_SELFIE_SLOPE = 0.2;
/** Tapis Rouge : au-delà de ce délai, tant pis si un rival devant en profite. */
export const AI_TAPIS_PATIENCE = 4;
/** Fondue et piquet : un rival derrière entre ces distances. */
export const AI_FONDUE_FOLLOW = 30;
export const AI_FONDUE_MIN = 9;
export const AI_PIQUET_FOLLOW = 22;
export const AI_PIQUET_MIN = 6;
/** Pavé : écart toléré entre le point de chute et le rival attendu. */
export const AI_PAVE_AIM = 2.2;
/** Tirade : portée utile (< 12 m). */
export const AI_TIRADE_RANGE = 11;
/** Coucou : sans cible, délai avant de s'en servir comme remorque. */
export const AI_COUCOU_PATIENCE = 6;
/** Courbe inversée : portée utile (< 40 m, la cible est choisie 1,5 s plus tard) et délai sans cible. */
export const AI_COURBE_RANGE = 34;
export const AI_COURBE_PATIENCE = 5;
/** Photo sans moi : tir repéré à cette distance ; après ce délai, un rival derrière suffit. */
export const AI_PHOTO_SHOT = 28;
export const AI_PHOTO_PATIENCE = 8;
export const AI_PHOTO_FOLLOW = 15;
/** Maison à 15 € : un rival derrière entre ces distances. */
export const AI_MAISON_FOLLOW = 28;
export const AI_MAISON_MIN = 9;
/** Se canto et Gravité lunaire : portée utile (< 14 et < 15 m) et délai au bout duquel un seul rival suffit. */
export const AI_CANTO_RANGE = 12.5;
export const AI_CANTO_PATIENCE = 3;
export const AI_LUNE_RANGE = 13.5;
export const AI_LUNE_PATIENCE = 3;
/** Bravitude et Deux tiers, un tiers : tir repéré à cette distance ; après ce délai, un rival derrière (Royal) ou un moment quelconque suffit. */
export const AI_SHIELD_SHOT = 30;
export const AI_BRAVITUDE_PATIENCE = 6;
export const AI_BRAVITUDE_FOLLOW = 25;
export const AI_TIERS_PATIENCE = 7;
/** Ligne droite cherchée : longueur (m) et cap cumulé toléré (rad) ; délai au bout duquel `clear` suffit. */
export const AI_JOGGING_LOOK = 65;
export const AI_CALM_HEADING = 0.35;
export const AI_CALM_PATIENCE = 4;
export const AI_TIERS_LOOK = 55;
/** Tracteur : rival à écarter devant lui (m, demi-largeur) ; délai avant de s'en servir comme simple boost. */
export const AI_TRACTEUR_AHEAD = 14;
export const AI_TRACTEUR_HALF = 2.6;
export const AI_TRACTEUR_PATIENCE = 5;
/** Sortie de plateau : poursuivant entre ces distances, à peu près dans l'axe ; délai pour le boost seul. */
export const AI_PLATEAU_FOLLOW = 30;
export const AI_PLATEAU_MIN = 5;
export const AI_PLATEAU_HALF = 2.2;
export const AI_PLATEAU_PATIENCE = 6;
/** Sous la pédale : assez mal classé (place sur 8) pour un long boost ; sinon, délai jauge pleine avant de s'en contenter. */
export const AI_PEDALE_RANK = 5;
export const AI_PEDALE_PATIENCE = 6;
/** Sobriété : boost à couper à cette distance (< 60 m), avec au moins ce temps restant (s) ; délai avant le repli. */
export const AI_SOBRIETE_RANGE = 50;
export const AI_SOBRIETE_MIN_BOOST = 0.5;
export const AI_SOBRIETE_PATIENCE = 6;
/** Transhumance : poursuivant à cette distance (m), droite d'au moins `LOOK` m devant ; délai jauge pleine avant de s'en passer. */
export const AI_TROUPEAU_FOLLOW = 30;
export const AI_TROUPEAU_LOOK = 45;
export const AI_TROUPEAU_PATIENCE = 8;
/** Tournée du facteur, emplacement pris : délai avant le petit boost. */
export const AI_TOURNEE_PATIENCE = 5;
/** Tous ensemble : cible entre ces distances (m) ; délai avant le boost seul. */
export const AI_ENSEMBLE_MIN = 10;
export const AI_ENSEMBLE_RANGE = 38;
export const AI_ENSEMBLE_PATIENCE = 6;
/** Décomplexé : délai avant de le lancer même en ligne droite. */
export const AI_DECOMPLEXE_PATIENCE = 4;
/** La Mutation : délai avant de copier un kart moins intéressant. */
export const AI_MUTATION_PATIENCE = 4;
/** Tenir bon : tir à moins de cette distance (m) ; deux rivaux à moins de `AROUND` m ; délai avant l'élan seul. */
export const AI_TENIR_SHOT = 25;
export const AI_TENIR_AROUND = 14;
export const AI_TENIR_PATIENCE = 5;
/** Vague de paix : rival armé (objet ou jauge pleine) à moins de cette distance (m) ; délai avant de se contenter d'un voisin. */
export const AI_PAIX_RANGE = 14;
export const AI_PAIX_PATIENCE = 6;
/** Encore candidat ! : tir à moins de cette distance (m) ; rival à moins de `AROUND` m ; délai avant le boost final seul. */
export const AI_ENCORE_SHOT = 30;
export const AI_ENCORE_AROUND = 14;
export const AI_ENCORE_PATIENCE = 5;
/** Fou rire : rivaux à moins de cette distance (m) ; un seul suffit à l'approche d'un virage ; délai avant le boost seul. */
export const AI_RIRE_RANGE = 13;
export const AI_RIRE_PATIENCE = 6;
/** Arrêtez-vous ! : rival en boost, ou plus rapide que lui de `MARGIN` m/s, entre ces distances (m) ; délai avant de s'en passer. */
export const AI_ARRET_MIN = 3;
export const AI_ARRET_RANGE = 55;
export const AI_ARRET_MARGIN = 1;
export const AI_ARRET_PATIENCE = 6;
/** Prendre de la hauteur : tir à moins de cette distance (m) ; délai avant de s'envoler sans danger, en ligne droite. */
export const AI_HAUTEUR_SHOT = 25;
export const AI_HAUTEUR_PATIENCE = 5;
/** Poignées de main : rival à doubler entre 2 m et cette distance (m) ; délai avant de s'en passer. */
export const AI_POIGNEES_RANGE = 22;
export const AI_POIGNEES_PATIENCE = 7;
/** L'Accordéon : kart à suivre à moins de cette distance (m), droite d'au moins `LOOK` m ; délai avant de s'en passer. */
export const AI_ACCORDEON_RANGE = 32;
export const AI_ACCORDEON_LOOK = 45;
export const AI_ACCORDEON_PATIENCE = 6;
/** La Force tranquille : personne à moins de cette distance (m) derrière ; délai avant de la lancer quand même. */
export const AI_FORCE_FOLLOW = 10;
export const AI_FORCE_PATIENCE = 4;
/** Droits de douane : rivaux à taxer (hors boost) à moins de cette distance (m) ; un seul suffit après `ONE` s ; délai avant le boost seul. */
export const AI_TARIFF_RANGE = 16;
export const AI_TARIFF_ONE = 3;
export const AI_TARIFF_PATIENCE = 7;
/** Bot ébloui : part de son volant gardée, amplitude et pulsation (rad/s) du zigzag, accélérateur. */
export const AI_DAZZLE_STEER_KEEP = 0.5;
export const AI_DAZZLE_WOBBLE = 0.45;
export const AI_DAZZLE_WOBBLE_RATE = 7;
export const AI_DAZZLE_THROTTLE = 0.5;

// ───────────────────────────── Départ (A1) ─────────────────────────────
/** Fenêtre de départ turbo : accélérer entre −0.55 et −0.25 s avant le vert. */
export const AI_START_WINDOW_EARLY = -0.5;
export const AI_START_WINDOW_LATE = -0.3;
/** Réaction au vert (s) si le bot rate la fenêtre. */
export const AI_START_REACTION_MAX = 0.35;

/** Tricks max par saut selon la difficulté (DESIGN §6), bornés par le temps de vol réel. */
export const AI_TRICKS_BY_DIFFICULTY: Readonly<Record<Difficulty, number>> = { '50cc': 1, '100cc': 2, '150cc': 3, elysee: 3 };
/** 50cc : une figure une fois sur deux seulement. */
export const AI_TRICK_CHANCE_50CC = 0.5;

// ───────────────────────────── Ligne de course précalculée (racingLine.ts) ─────────────────────────────
/** Pas (m) du balayage latéral des surfaces (pads, tremplins, gués). */
export const AI_RL_SCAN_STEP = 0.5;
/** Marge (m) entre la ligne de course et le bord de la surface rapide. */
export const AI_RL_MARGIN = 1.2;
/** Largeur (m) minimale d'un intervalle « rapide » pour restreindre les bornes. */
export const AI_RL_MIN_WIDTH = 3;
/** Échelles (en échantillons) de la relaxation multi-échelle, et itérations par échelle. */
export const AI_RL_STRIDES: readonly number[] = [24, 12, 6, 3, 2, 1];
export const AI_RL_ITERATIONS = 60;
/** Facteur de relaxation (0..1). */
export const AI_RL_RELAX = 0.6;
/** Tronçon inondé : écart de la ligne au milieu de la passerelle (m), part du bruit de trajectoire et de l'évitement gardée dessus. */
export const AI_FLOOD_SLACK = 0.5;
export const AI_FLOOD_NOISE = 0.55;
export const AI_FLOOD_AVOID = 1;
/** Part de la ligne perso gardée sur la passerelle et son plafond (m) : les bots n'y roulent pas en file parfaite. */
export const AI_FLOOD_PERSONAL = 0.4;
export const AI_FLOOD_SPREAD = 0.9;

// ───────────────────────────── Niveaux de difficulté (DESIGN §6) ─────────────────────────────
/**
 * Profil de pilotage d'un niveau. Le bench `tests/unit/ai-bench.test.ts` vérifie l'écart au tour avec la
 * « ligne de référence experte » : 50cc ≈ +16 % (v0.8, « bien plus lents en 50 » ; rythme 0,92, ligne optimale à 40 %),
 * 100cc ≈ +6 %, 150cc ≈ +2 %, Élysée ≈ 0 % (±2 %).
 */
export interface AiLevel {
  /** Part des tronçons inondés pris sur la passerelle plutôt que sur la ligne perso (`TrackData.flood`). */
  boards: number;
  /** Skill imposé (null : celui fourni par le RaceManager). */
  skill: number | null;
  /** Rythme : vitesse visée hors boost = pace × vmax courante (lever de pied au-delà). */
  pace: number;
  /** Poids de la ligne de course optimale (0 : ligne perso du bot, 1 : ligne optimale). */
  lineFollow: number;
  /** Multiplicateur du bruit de trajectoire (× AI_LINE_ERROR_MAX × (1 − skill)). */
  lineError: number;
  /** Niveau de mini-turbo visé : min (skill 0) et max (skill 1). 0 = pas de drift. */
  driftLevelMin: number;
  driftLevelMax: number;
  /** Cap cumulé (rad) minimal d'un virage pour y lancer un drift. */
  driftMinHeading: number;
  /** Marge (× lacet max) du calcul de vitesse admissible en virage. */
  turnSafety: number;
  /** Va chercher pads de boost et tremplins atteignables. */
  seekPads: boolean;
  /**
   * Probabilité, par passage, d'emprunter un raccourci signalé rentable (avant personnalité et conditions de
   * placement / porte / peloton, cf. BotDriver.decideShortcut) : 50cc jamais, 100cc rarement, 150cc parfois,
   * Élysée la plupart des tours.
   */
  shortcutChance: number;
  /** Usage tactique des objets et des signatures (sinon : délais aléatoires simples). */
  tactical: boolean;
  /** Probabilité de tenter la fenêtre du départ turbo : base + skill × pente (bornée à 1). */
  startTurboBase: number;
  startTurboSkill: number;
}

export const AI_LEVELS: Readonly<Record<Difficulty, AiLevel>> = {
  '50cc': {
    skill: null, pace: 0.92, lineFollow: 0.4, boards: 0.75, lineError: 1.4, driftLevelMin: 1, driftLevelMax: 2, driftMinHeading: 0.6,
    turnSafety: 0.85, seekPads: false, shortcutChance: 0, tactical: false, startTurboBase: 0.15, startTurboSkill: 0.4,
  },
  '100cc': {
    skill: null, pace: 0.98, lineFollow: 0.6, boards: 0.85, lineError: 1, driftLevelMin: 1, driftLevelMax: 2, driftMinHeading: 0.55,
    turnSafety: 0.9, seekPads: false, shortcutChance: 0.12, tactical: false, startTurboBase: 0.25, startTurboSkill: 0.6,
  },
  '150cc': {
    skill: null, pace: 0.96, lineFollow: 0.9, boards: 0.92, lineError: 0.6, driftLevelMin: 2, driftLevelMax: 3, driftMinHeading: 0.4,
    turnSafety: 0.94, seekPads: true, shortcutChance: 0.4, tactical: true, startTurboBase: 0.5, startTurboSkill: 0.5,
  },
  elysee: {
    skill: 1, pace: 1, lineFollow: 1, boards: 1, lineError: 0, driftLevelMin: 3, driftLevelMax: 3, driftMinHeading: 0.35,
    turnSafety: 0.96, seekPads: true, shortcutChance: 0.85, tactical: true, startTurboBase: 1, startTurboSkill: 0,
  },
};

// ───────────────────────────── Pilotage v0.3 (ligne de course, drift, pads, raccourcis) ─────────────────────────────
/** Lookahead sur la ligne de course : base (m) + temps (s) × v, borné. */
export const AI_LINE_LOOK_BASE = 5;
export const AI_LINE_LOOK_TIME = 0.3;
export const AI_LINE_LOOK_MIN = 6;
export const AI_LINE_LOOK_MAX = 16;
/** Décélération (m/s²) supposée pour anticiper le freinage avant un virage. */
export const AI_BRAKE_DECEL = 18;
/** Drift : avance (s × v) de la décision ; lacet requis au-dessus du minimum de drift (rad/s). */
export const AI_DRIFT_DECISION_LEAD = 0.15;
export const AI_DRIFT_ENTRY_MARGIN = 0.15;
/** Drift : horizon (s × v) de mesure du virage, et seuil de fin (fraction du lacet de drift minimal). */
export const AI_DRIFT_SCAN_TIME = 3;
export const AI_DRIFT_SCAN_END = 0.8;
/** Drift refusé si le virage exige plus que cette fraction du lacet de drift maximal (on le prend en grip)… */
export const AI_DRIFT_MAX_RATE_USE = 0.95;
/** …sur plus de cette fraction du virage. */
export const AI_DRIFT_TIGHT_FRACTION = 0.4;
/** Drift : sortie quand le lacet requis passe sous (min − marge) pendant ce délai (s) ; abandon sans charge. */
export const AI_DRIFT_OVER_MARGIN = 0.1;
export const AI_DRIFT_OVER_TIME = 0.15;
export const AI_DRIFT_ABORT_TIME = 0.5;
/** Drift relâché quand on arrive à cette distance (m) du bord extérieur de la route (inertie comprise). */
export const AI_DRIFT_EDGE_MARGIN = 0.6;
/** Drift : à moins de cette distance (m) du bord intérieur, braquage extérieur maximal. */
export const AI_DRIFT_INSIDE_OPEN = 0.8;
/** Pads / tremplins : horizon (m + s × v) ; écart latéral atteignable = base + pente × distance. */
export const AI_SEEK_BASE = 10;
export const AI_SEEK_TIME = 1.6;
export const AI_SEEK_REACH_BASE = 1.5;
export const AI_SEEK_REACH_SLOPE = 0.3;
/** Vitesse de convergence (1/s) du décalage vers un pad / tremplin. */
export const AI_SEEK_RATE = 3;
/** Raccourci : décision et début d'approche (m avant l'entrée) ; lookahead (m + s × v) sur la route. */
export const AI_SHORTCUT_APPROACH = 70;
/** Raccourci : décision refusée si elle arrive plus de ce nombre de mètres après le début de la route (respawn…). */
export const AI_SHORTCUT_LATE_MAX = 10;
export const AI_SHORTCUT_LOOK_BASE = 4;
export const AI_SHORTCUT_LOOK_TIME = 0.25;
/**
 * Modèle de gain (src/ai/shortcutPaths.ts, docs/SHORTCUTS.md § Bots), recalé sur la mesure de référence
 * (tests/unit/helpers/shortcutGain.ts) : lissage de la polyligne (rayon en points ≈ m, 2 passes), demi-fenêtre
 * (points) de la courbure, pas de temps (s), décélération de freinage anticipé (m/s²), raccord droit (m) entre
 * l'embouchure / la sortie et la route.
 */
export const AI_SHORTCUT_EVAL_SMOOTH = 6;
export const AI_SHORTCUT_EVAL_CURV_WINDOW = 8;
export const AI_SHORTCUT_EVAL_DT = 1 / 60;
export const AI_SHORTCUT_EVAL_BRAKE = 18;
export const AI_SHORTCUT_EVAL_JOIN = 8;
/** Route / modèle : longueur (m) du glissement latéral ligne de course ↔ embouchure, avant l'entrée et après la sortie. */
export const AI_SHORTCUT_EVAL_RAMP = 30;
/** Route suivie par un bot engagé : commence / finit sur la ligne de course à ces distances (m) de l'entrée / la sortie. */
export const AI_SHORTCUT_ROUTE_BEFORE = 40;
export const AI_SHORTCUT_ROUTE_AFTER = 40;
/** Modèle de gain (décision) : fenêtre jusqu'à cette distance (m) après la sortie (mini-turbos perdus au raccord). */
export const AI_SHORTCUT_EVAL_AFTER = 70;
/**
 * Modèle de gain, mini-turbos des bots sur la ligne principale : drift tenu tant que le virage demande au moins ce
 * lacet (rad/s) ; charge moyenne (× DRIFT_CHARGE_RATE, braquage intérieur partiel) ; fin de virage tolérée (s) ;
 * délai (s) entre deux drifts.
 */
export const AI_SHORTCUT_EVAL_DRIFT_YAW = 0.45;
export const AI_SHORTCUT_EVAL_DRIFT_CHARGE = 1.3;
export const AI_SHORTCUT_EVAL_DRIFT_HOLD = 0.15;
export const AI_SHORTCUT_EVAL_DRIFT_COOLDOWN = 0.3;
/**
 * Modèle de gain, route des bots : crédit (s) retranché au temps de la route — la poursuite à lookahead coupe les
 * raccords mieux que le plafond « lacet / courbure » (biais moyen mesuré sur les bancs A/B bot : ≈ 0,35 s).
 */
export const AI_SHORTCUT_EVAL_ROUTE_CREDIT = 0.35;
/** Modèle de gain : un virage s'arrête après ce trou (m) de courbure insuffisante (mesure du cap cumulé). */
export const AI_SHORTCUT_EVAL_DRIFT_GAP = 4;
/** Raccourci : gain estimé minimal (s) pour l'emprunter (le modèle est recalé à ±0,4 s sur les bancs A/B bot). */
export const AI_SHORTCUT_MIN_GAIN = 0.1;
/**
 * Raccourci : Coalition Boost en poche (niveaux tactiques) — crédit (s) ajouté au gain estimé, l'objet étant gardé
 * pour la partie « tracé » de la route (raccourcis « rentables surtout en boost », DESIGN §7).
 */
export const AI_SHORTCUT_BOOST_ITEM_CREDIT = 0.5;
/**
 * Raccourci — personnalité : chance = shortcutChance du niveau × (1 + gain × (agressivité − prudence)), bornée
 * à AI_SHORTCUT_CHANCE_MAX. Écart agressivité − prudence des 30 pilotes : −0,5 (Merkel) à +0,7 (Mélenchon).
 */
export const AI_SHORTCUT_PERSONA_GAIN = 0.4;
export const AI_SHORTCUT_CHANCE_MAX = 0.97;
/**
 * Raccourci — contrôle de peloton (src/ai/packControl.ts) : sous cet effort, le bot lève le pied (lièvre trop
 * loin devant, poursuivant bridé…) et ne prend pas le raccourci (ni ne maintient une prise pas encore engagée).
 */
export const AI_SHORTCUT_PACK_MIN_EFFORT = -0.1;
/** Raccourci : sel du flux aléatoire des décisions (séparé du bruit de pilotage). */
export const AI_SHORTCUT_RNG_SALT = 0x5c0ffee;
/**
 * Raccourci — pièges gardés en défense par la politique tactique (posés quand un rival colle sur la ligne
 * principale) : le bot reste sur la route pour les poser, au lieu de s'engager dans un couloir.
 */
export const AI_SHORTCUT_BLOCKING_ITEMS: readonly ItemKind[] = ['tract', 'promesse'];
/**
 * Raccourci — « bien placé » : en contrôle, au sol, vitesse ≥ fraction de vmax, et écart latéral à l'embouchure
 * ≤ base (m) + pente × distance restante (m).
 */
export const AI_SHORTCUT_MIN_SPEED_FRAC = 0.6;
export const AI_SHORTCUT_REACH_BASE = 2;
export const AI_SHORTCUT_REACH_SLOPE = 0.45;
/**
 * Raccourci — porte encombrée : sur les DEPTH premiers mètres du tracé (rayon RADIUS m autour), un piège actif ou
 * au moins KARTS rival(aux) roulant à moins de SLOW × notre vitesse.
 */
export const AI_SHORTCUT_DOOR_DEPTH = 20;
export const AI_SHORTCUT_DOOR_RADIUS = 4;
export const AI_SHORTCUT_DOOR_KARTS = 1;
export const AI_SHORTCUT_DOOR_SLOW = 0.5;
/** Raccourci : phase de raccord (s) après la sortie du tracé, sans lancer de drift (le cap n'est pas encore celui de la route). */
export const AI_SHORTCUT_EXIT_TIME = 0.5;
/** Raccourci : abandon si le kart s'écarte de plus de cette distance (m) de la route. */
export const AI_SHORTCUT_ABORT_DIST = 7;
/** Figures : marge (s) sur le temps de vol restant pour lancer une figure. */
export const AI_TRICK_AIR_MARGIN = 0.03;
/** Obstacles mobiles (scooters, voitures) : distance surveillée devant (m) et marge latérale (m). */
export const AI_AVOID_AHEAD_OBSTACLE = 12;
/** …+ ce temps (s) × v ; prédiction de leur position plafonnée à ce délai (s). */
export const AI_AVOID_OBSTACLE_TIME = 1.2;
export const AI_AVOID_OBSTACLE_MAX_PREDICT = 1.5;
export const AI_AVOID_OBSTACLE_MARGIN = 1.6;
/** Anti-blocage contre un mur : face au mur (cos) à moins de cette vitesse (m/s) pendant ce délai (s). */
export const AI_WALL_STUCK_SPEED = 6;
export const AI_WALL_STUCK_TIME = 0.6;
export const AI_WALL_FACING_COS = 0.5;
/** Objets tactiques : Sondage-Téléguidé tiré depuis la 3e place ou plus après ce délai (s). */
export const AI_GUIDE_HOLD_BACK = 6;
/** Signature « Coup de sifflet » (Retailleau) : rival devant dans [1, 40] m (portée de l'objet). */
export const AI_SIFFLET_MIN = 3;
export const AI_SIFFLET_MAX = 38;
/** Signatures défensives (hologramme, étoiles) : rival à moins de cette distance (m). */
export const AI_SIG_DEFENSE_DIST = 30;

// ───────────────────────────── Bots au contact des humains (« pack », docs/BOTS-PACK.md) ─────────────────────────────
/**
 * Rubber-banding discret v0.8 (`src/ai/packControl.ts`) : chaque bot reçoit une bande de position (en secondes
 * de course, relatives aux humains) et un « effort » lissé e ∈ [−1, 1] qui module son pilotage (rythme, niveau de
 * mini-turbo visé, fidélité à la ligne optimale) et, dans des bornes étroites, sa vmax (`kart.externalSpeedMult`).
 * Le caractère du niveau est préservé : bornes et bandes dépendent du niveau.
 */
export interface BotPackLevel {
  /** Effort +1 : vmax × (1 + vmaxUp). Toujours ≤ RUBBERBAND_CAP − 1. */
  vmaxUp: number;
  /** Effort −1 : vmax × (1 − vmaxDown). */
  vmaxDown: number;
  /** Effort −1 : rythme (lever de pied) abaissé de cette fraction de vmax. */
  paceDrop: number;
  /** Effort −1 : marge de lacet en virage (`turnSafety`) réduite d'autant (virages pris plus prudemment). */
  cornerDrop: number;
  /** Bots « libres » : plus de cette avance (s) sur le 1er humain ⇒ ils lèvent le pied. */
  front: number;
  /** Bots « libres » : plus de ce retard (s) sur le dernier humain ⇒ ils attaquent. */
  back: number;
  /** Lièvres (bots juste devant un humain) : avance max (s) avant de lever le pied. */
  rabbitFar: number;
  /**
   * Poursuivants (bots juste derrière un humain) : position max (s, relative à l'humain) tolérée avant de lever
   * le pied — négative = ils restent dans son sillage sans le doubler (sauf erreur de l'humain) ; null = libres de doubler.
   */
  pressCap: number | null;
  /**
   * Niveau pour débutants : bots admis devant les humains, avance et retard tolérés, calme des bots qui attendent.
   * Le lever de pied reste alors permis jusqu'à l'arrivée (jamais l'attaque). Null : peloton libre, fin naturelle.
   */
  lead: Readonly<PackLead> | null;
}

export const BOT_PACK_LEVELS: Readonly<Record<Difficulty, BotPackLevel>> = {
  '50cc': { vmaxUp: 0.04, vmaxDown: 0.08, paceDrop: BOT_PACK_50CC_LEAD.paceDrop, cornerDrop: BOT_PACK_50CC_LEAD.cornerDrop, front: 3, back: 5, rabbitFar: 2, pressCap: -1, lead: BOT_PACK_50CC_LEAD },
  '100cc': { vmaxUp: 0.04, vmaxDown: 0.08, paceDrop: 0.05, cornerDrop: 0.08, front: 3, back: 4.5, rabbitFar: 2, pressCap: -0.6, lead: null },
  '150cc': { vmaxUp: 0.03, vmaxDown: 0.08, paceDrop: 0.05, cornerDrop: 0.08, front: 5, back: 4, rabbitFar: 2.5, pressCap: null, lead: null },
  elysee: { vmaxUp: 0.02, vmaxDown: 0.08, paceDrop: 0.05, cornerDrop: 0.08, front: 7, back: 4, rabbitFar: 2.5, pressCap: null, lead: null },
};
/** Écarts convertis en secondes : Δprogression / (vmax moyenne des humains × cette fraction ≈ vitesse moyenne). */
export const BOT_PACK_GAP_SPEED_FRAC = 0.8;
/** Pas de modulation pendant les premières secondes de course (le départ reste naturel). */
export const BOT_PACK_START_DELAY = 4;
/** Poursuivants : nombre de bots juste derrière le 1er humain (1 derrière chacun des autres). */
export const BOT_PACK_PRESSERS_FIRST = 2;
/** Lièvres : nombre de bots juste devant le dernier humain (1 devant chacun des autres). */
export const BOT_PACK_RABBITS_LAST = 2;
/** Poursuivants : retard max (s) sur leur humain avant d'attaquer. */
export const BOT_PACK_PRESS_FAR = 2;
/** Multi-humains : marge (s) ajoutée à la demi-largeur de créneau des bots libres répartis entre 1er et dernier. */
export const BOT_PACK_SLOT_MARGIN = 1;
/** Hystérésis (s) : activation à plus de H hors bande, retour au repos à H à l'intérieur. */
export const BOT_PACK_HYSTERESIS = 0.5;
/** Écart (s) hors bande donnant l'effort maximal. */
export const BOT_PACK_RAMP = 1.5;
/** Constante de temps (s) du lissage de l'effort (montée / descente sur plusieurs secondes). */
export const BOT_PACK_TAU = 2.5;
/** Dernier tour : au-delà de cette fraction du tour, plus de modulation près d'un humain (fin méritée)… */
export const BOT_PACK_FINAL_FRACTION = 2 / 3;
/** …à moins de cet écart (s) d'un humain. */
export const BOT_PACK_FINAL_TIGHT = 3;
/** Pilotage : |effort| au-delà duquel le niveau de mini-turbo visé monte / baisse d'un cran (borné à 1..3). */
export const BOT_PACK_DRIFT_STEP = 0.5;
/** Pilotage : poids de la ligne optimale ajouté (effort > 0) ou retiré (effort < 0) à effort ±1. */
export const BOT_PACK_LINE_GAIN = 0.25;

// ───────────────────────────── Vol plané (src/ai/glidePlan.ts, DESIGN §15) ─────────────────────────────
/** Profil de vol d'un niveau (aucun avantage physique : mêmes commandes que le joueur). */
export interface AiGlideLevel {
  /** Probabilité, par vol, d'envisager les anneaux (avant personnalité ; pris seulement s'ils sont rentables). */
  ringChance: number;
  /** Probabilité de tenter une figure au décollage (avant personnalité). */
  trickChance: number;
  /** Erreur (m) sur la ligne d'atterrissage visée, tirée une fois par vol. */
  aimError: number;
  /** Délai (s) entre deux décisions de posture et de trajectoire. */
  replan: number;
  /** Cherche la posture la plus rapide ; sinon vol neutre tant qu'il suffit. */
  optimize: boolean;
}
export const AI_GLIDE_LEVELS: Readonly<Record<Difficulty, AiGlideLevel>> = {
  '50cc': { ringChance: 0, trickChance: 0.3, aimError: 1.5, replan: 0.4, optimize: false },
  '100cc': { ringChance: 0.15, trickChance: 0.55, aimError: 1, replan: 0.3, optimize: false },
  '150cc': { ringChance: 0.65, trickChance: 0.85, aimError: 0.5, replan: 0.25, optimize: true },
  elysee: { ringChance: 0.95, trickChance: 1, aimError: 0.15, replan: 0.18, optimize: true },
};
/** Personnalité : chances d'anneaux et de figure × (1 + gain × (agressivité − prudence)), anneaux bornés à CHANCE_MAX. */
export const AI_GLIDE_PERSONA_GAIN = 0.4;
export const AI_GLIDE_CHANCE_MAX = 0.98;
/** Sel du flux aléatoire des décisions de vol (séparé du bruit de pilotage). */
export const AI_GLIDE_RNG_SALT = 0x61de;
/** Approche : début de l'alignement sur le tremplin et alignement complet (m avant le pied) ; plus de drift en deçà de NO_DRIFT. */
export const AI_GLIDE_APPROACH = 70;
export const AI_GLIDE_APPROACH_FULL = 30;
export const AI_GLIDE_NO_DRIFT = 30;
/** Approche : marge (m) au bord du tremplin ; écart latéral atteignable = base (m) + pente × distance. */
export const AI_GLIDE_RAMP_MARGIN = 1.5;
export const AI_GLIDE_REACH_BASE = 1;
export const AI_GLIDE_REACH_SLOPE = 0.3;
/** Point visé en vol : temps devant (s) par défaut, et autres essais quand la trajectoire prévue échoue. */
export const AI_GLIDE_LOOK = 1.1;
export const AI_GLIDE_LOOK_ALT: readonly number[] = [0.7, 1.7, 2.4];
/** Braquage max pendant les dernières SETTLE_TIME s : au-delà, la vitesse ne suit plus le nez (atterrissage non aligné). */
export const AI_GLIDE_SETTLE_TIME = 0.5;
export const AI_GLIDE_SETTLE_STEER = 0.45;
/** Prédiction : pas (s) et durée max (s). */
export const AI_GLIDE_SIM_DT = 1 / 24;
export const AI_GLIDE_SIM_MAX = 7;
/** Coûts (s) d'une prédiction : vol raté, hors-piste, par mètre trop près du bord, réception trop près du vide, avant landingT (par m). */
export const AI_GLIDE_COST_FAIL = 100;
export const AI_GLIDE_COST_OFFROAD = 1;
export const AI_GLIDE_COST_EDGE = 0.3;
export const AI_GLIDE_COST_GAP = 2;
export const AI_GLIDE_COST_SHORT = 0.03;
/** Marges (m) : bord de route et bord aval du vide. */
export const AI_GLIDE_EDGE_MARGIN = 1.5;
export const AI_GLIDE_GAP_MARGIN = 4;
/** Coût d'une fermeture avant le sol (durée max, dépassement) et d'un frottement de mur (s). */
export const AI_GLIDE_COST_CLOSED = 0.6;
export const AI_GLIDE_COST_WALL = 1;
/** Niveaux simples : une posture n'est changée que si le vol neutre coûte au moins ceci de plus (s). */
export const AI_GLIDE_KEEP_MARGIN = 0.5;
/** Anneaux : pris s'ils ne coûtent pas plus que ceci (s) face à la meilleure ligne sûre ; un choix en cours garde ce bonus (s). */
export const AI_GLIDE_RING_TOLERANCE = 0.05;
export const AI_GLIDE_RING_STICKY = 0.06;
/** Anneaux : temps visé devant (s), essais ; distance (m) pour revenir du dernier anneau à la ligne d'atterrissage. */
export const AI_GLIDE_RING_LOOK: readonly number[] = [0.45, 0.8];
export const AI_GLIDE_RING_EXIT = 35;
/** Ligne d'atterrissage : part de la ligne de course et part de la ligne perso du bot. */
export const AI_GLIDE_LAND_LINE = 0.4;
export const AI_GLIDE_LAND_PERSONAL = 0.9;

// ───────────────────────────── Route au-dessus du vide (src/ai/voidRoad.ts, docs/circuit-tres-dur.md §5.3) ─────────────────────
/**
 * Erreurs d'un niveau, tirées lentement (écart type) : ce sont elles qui font tomber les bots. Aucun avantage physique.
 * `line` : ligne tenue (s de route, × vitesse = m) ; `brake` : point de freinage (s) ; `corner` : vitesse jugée bonne en
 * virage (part) ; `timing` : moment jugé pour croiser un obstacle mobile (s).
 */
export interface AiVoidLevel {
  line: number;
  brake: number;
  corner: number;
  timing: number;
}
export const AI_VOID_LEVELS: Readonly<Record<Difficulty, AiVoidLevel>> = {
  '50cc': { line: 0.07, brake: 0.28, corner: 0.2, timing: 0.25 },
  '100cc': { line: 0.08, brake: 0.3, corner: 0.235, timing: 0.29 },
  '150cc': { line: 0.068, brake: 0.21, corner: 0.2, timing: 0.25 },
  elysee: { line: 0.042, brake: 0.1, corner: 0.115, timing: 0.15 },
};
/** Sel du tirage des erreurs (flux séparé : rien ne bouge sur les autres circuits). */
export const AI_VOID_RNG_SALT = 0x7a11;
/** Durée d'une erreur (s), min et max, et vitesse (1/s) à laquelle elle s'installe. */
export const AI_VOID_ERR_MIN = 0.8;
export const AI_VOID_ERR_MAX = 2;
export const AI_VOID_ERR_RATE = 2.5;
/** Peloton serré : un rival à moins de cette distance (m) rend attentif, les erreurs sont multipliées par `CARE`. */
export const AI_VOID_CARE_DIST = 9;
export const AI_VOID_CARE = 0.6;
/** Chat échaudé : à partir de `WARY` chutes dans la course, les erreurs sont multipliées par `WARY_MULT` à chaque chute. */
export const AI_VOID_WARY = 1;
export const AI_VOID_WARY_MULT = 0.6;
/** Pilotage prudent dès que le vide est à moins de cette distance devant (m). */
export const AI_VOID_AHEAD = 50;
/** Vue devant (m), décélération comptée au freinage (m/s²), part du braquage plein utilisée en virage : étroit → large. */
export const AI_VOID_VIEW = 75;
export const AI_VOID_DECEL = 26;
export const AI_VOID_RESERVE_NARROW = 0.82;
export const AI_VOID_RESERVE_WIDE = 0.86;
export const AI_VOID_HALF_NARROW = 2.6;
export const AI_VOID_HALF_WIDE = 5.5;
/** Marge (m) entre le flanc du kart et le bord pour la ligne voulue ; part de la ligne perso gardée au large. */
export const AI_VOID_EDGE = 0.5;
export const AI_VOID_PERSONAL = 0.4;
/** Sauts : élan voulu (× vitesse minimale), et distance au pied (m) où la ligne redevient centrale. */
export const AI_VOID_JUMP_SPEED = 1.06;
export const AI_VOID_JUMP_ALIGN = 45;
/** Doubler : longueur regardée (m), demi-largeur minimale (m), courbure maximale (rad/m), distance à un saut ou un obstacle (m), écart (m). */
export const AI_VOID_PASS_LOOK = 25;
export const AI_VOID_PASS_HALF = 4.4;
export const AI_VOID_PASS_CURV = 0.03;
export const AI_VOID_PASS_JUMP = 45;
export const AI_VOID_PASS_SIDE = 2.3;
/** File : écart voulu = base (m) + temps (s) × vitesse ; gain (1/s) ; couloir (m) ; derrière un kart arrêté, délai (s) puis vitesse (m/s) pour le contourner. */
export const AI_VOID_FOLLOW_BASE = 2.6;
export const AI_VOID_FOLLOW_TIME = 0.14;
export const AI_VOID_FOLLOW_GAIN = 2;
export const AI_VOID_FOLLOW_SIDE = 2.4;
export const AI_VOID_BLOCK_TIME = 0.8;
export const AI_VOID_BLOCK_SPEED = 6;
/** Obstacles mobiles : pas et durée d'observation (s), écart toléré d'un cycle à l'autre (m), vue devant (m), marge (m), arrêt avant (m). */
export const AI_VOID_SWING_DT = 0.05;
export const AI_VOID_SWING_WATCH = 40;
export const AI_VOID_SWING_MATCH = 0.05;
export const AI_VOID_SWING_VIEW = 40;
export const AI_VOID_SWING_MARGIN = 0.25;
export const AI_VOID_SWING_STOP = 5;
/** À moins de cette distance (m), un passage jugé libre est engagé pour de bon. */
export const AI_VOID_SWING_COMMIT = 7;
/** Part de l'accélération comptée pour repartir. */
export const AI_VOID_SWING_ACCEL = 0.75;
/** Allures essayées pour passer un obstacle mobile sans s'arrêter. */
export const AI_VOID_SWING_PACES: readonly number[] = [1, 0.8, 0.6, 0.45];
/** Boost d'objet : pas de vide à moins de cette distance devant (m). */
export const AI_VOID_BOOST_CLEAR = 60;
/** Direction : gains de cap (1/s) et d'écart (1/s), avance (s). */
export const AI_VOID_HEAD_GAIN = 5;
export const AI_VOID_LINE_GAIN = 2.2;
export const AI_VOID_LEAD = 0.12;
/** Tempête : part de la dérive du vent compensée au cap ; jets : vue devant (m), marge de temps (s) et de place (m) autour de la marque. */
export const AI_STORM_WIND_FEEL = 0.7;
export const AI_STORM_THROW_VIEW = 42;
export const AI_STORM_THROW_TIME = 0.25;
export const AI_STORM_THROW_MARGIN = 0.35;

// ───────────────────────────── Raccourcis fous (DESIGN §7.0.2) ─────────────────────────────
/** Probabilité qu'un bot tente, à chaque passage devant l'entrée. */
export const BOT_HARD_CHANCE: Record<Difficulty, number> = { '50cc': 0, '100cc': 0.01, '150cc': 0.05, elysee: 0.12 };
/** Part des tentatives ratées (route décalée hors de la ligne). */
export const BOT_HARD_FAIL: Record<Difficulty, number> = { '50cc': 0, '100cc': 0.4, '150cc': 0.3, elysee: 0.25 };
/** Décalage (m) de la route d'un raté. */
export const BOT_HARD_FAIL_SHIFT = 3.3;
/** Trou : distance (m) à l'entrée où le bot relâche son dérapage ; sans mini-turbo chargé, il renonce. */
export const BOT_HARD_HOLE_BEFORE = 16;
/** Décision à cette distance (m) de l'entrée. */
export const BOT_HARD_APPROACH = 70;
export const BOT_HARD_RNG_SALT = 0x0f0fbad;
/** Vagues de basses : petit saut AI_BASS_LEAD s avant le front, touche tenue AI_BASS_HOLD s (moins qu'un saut : aucun dérapage ne part) ; part des vagues bien prises. */
export const AI_BASS_LEAD = 0.14;
export const AI_BASS_HOLD = 0.08;
export const AI_BASS_SKILL = { '50cc': 0.4, '100cc': 0.55, '150cc': 0.75, elysee: 0.9 } as const;
