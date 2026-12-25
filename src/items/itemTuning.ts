/**
 * Élysée Kart — constantes des objets (Milestone 2). Valeurs alignées sur DESIGN.md §4.2 et §5.
 * Unités : mètres, secondes. Toute modification doit être reportée dans DESIGN.md.
 */
import type { ItemKind } from '../core/types';

// ───────────────────────────── Boîtes & roulette (§5) ─────────────────────────────
/** Délai de réapparition d'une boîte ramassée (s). */
export const ITEM_BOX_RESPAWN = 2.0;
/** Durée de la roulette (s). */
export const ITEM_ROULETTE_TIME = 1.2;
/** Un appui pendant la roulette l'accélère : temps restant ramené à cette valeur (s). */
export const ITEM_ROULETTE_SKIP_TO = 0.25;
/** Rayon de ramassage d'une boîte (centre kart ↔ centre boîte, horizontal) (m). */
export const ITEM_BOX_PICKUP_RADIUS = 1.8;
/** Taille visuelle d'une boîte (arête, m). */
export const ITEM_BOX_SIZE = 1.3;
/** La Motion de Censure n'apparaît jamais avant ce temps de course (s). */
export const CENSURE_MIN_RACE_TIME = 30;

/**
 * Ordre des colonnes de ITEM_WEIGHTS_BY_RANK (v0.7) : d'abord les objets « faibles / défensifs », puis les
 * objets « forts », puis les objets de « rattrapage » (DESIGN §5.2).
 */
export const ITEM_ORDER: readonly ItemKind[] = [
  'tract',
  'sondageExpress',
  'bouclier',
  'langueDeBois',
  'promesse',
  'sondageGuide',
  'coalition',
  'tripleSondage',
  'referendum',
  'greve',
  'remaniement',
  'censure',
  'fusee',
  'etoile',
  'valise',
  'revolution',
  'coupEtat',
  'trahison',
  'fusion',
];

/** Objets « forts » (tout ce qui n'est pas faible/défensif). Sert aux tests et au bilan d'équilibrage. */
export const STRONG_ITEMS: readonly ItemKind[] = ['sondageGuide', 'coalition', 'tripleSondage', 'referendum', 'greve', 'remaniement', 'censure', 'fusee', 'etoile', 'valise', 'revolution', 'coupEtat'];
/** Objets « très forts » : au moins un tirage sur deux pour un 8e distancé. */
export const TOP_ITEMS: readonly ItemKind[] = ['fusee', 'etoile', 'remaniement'];
/** Objets de « rattrapage » : jamais pour le 1er, dopés quand on est loin du leader. */
export const CATCHUP_ITEMS: readonly ItemKind[] = ['tripleSondage', 'greve', 'remaniement', 'censure', 'fusee', 'etoile'];

/**
 * Probabilités (%) par rang (§5.2) : une ligne par place, 1er → 8e (course à 8).
 * Colonnes dans l'ordre de ITEM_ORDER. Chaque ligne totalise 100. La Révolution, le Coup d'État, la Veste Retournée et la Fusion ont leur propre tirage, avant cette table.
 * Le 1er : uniquement faibles/défensifs. Dès le 5e : forts majoritaires (≥ 60 %). 8e : plus aucun objet faible.
 */
export const ITEM_WEIGHTS_BY_RANK: readonly (readonly number[])[] = [
  //tract expr bouc ldb prom guide coal trip refe grev rema cens fus etoi vali revo coup trah fusi
  [30, 20, 22, 13, 15, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // 1er
  [21, 21, 15, 10, 12, 12, 7, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0], // 2e
  [15, 18, 10, 8, 9, 16, 12, 5, 3, 0, 0, 0, 0, 0, 4, 0, 0, 0, 0], // 3e
  [10, 13, 8, 6, 7, 18, 17, 8, 5, 0, 0, 2, 0, 0, 6, 0, 0, 0, 0], // 4e
  [5, 8, 6, 5, 5, 17, 17, 12, 8, 3, 0, 4, 0, 2, 8, 0, 0, 0, 0], // 5e
  [2, 4, 4, 4, 3, 14, 15, 14, 10, 6, 5, 6, 0, 5, 8, 0, 0, 0, 0], // 6e
  [0, 2, 2, 2, 0, 8, 11, 13, 9, 10, 12, 8, 7, 8, 8, 0, 0, 0, 0], // 7e
  [0, 0, 0, 0, 0, 2, 8, 9, 6, 9, 19, 8, 18, 14, 7, 0, 0, 0, 0], // 8e
];

/** Fusée : seulement à partir de cette place (sur 8, ramenée au nombre de karts) et de cet écart au leader (s). */
export const ITEM_FUSEE_MIN_RANK = 7;
export const ITEM_FUSEE_MIN_GAP = 5;
/** Étoile : seulement à partir de cette place ; poids réduit pour qui est encore au contact du leader (écart en s). */
export const ITEM_ETOILE_MIN_RANK = 5;
export const ITEM_ETOILE_NEAR_GAP = 3;
export const ITEM_ETOILE_NEAR_MULT = 0.5;

/** Vitesse de référence (m/s) pour convertir l'écart de progression au leader en secondes. */
export const ITEM_GAP_REF_SPEED = 24;
/** Écart au leader (s) à partir duquel la ligne de tirage « recule » vers la queue. */
export const ITEM_GAP_SHIFT_START = 2;
/** Secondes d'écart supplémentaires pour reculer d'une ligne. */
export const ITEM_GAP_SHIFT_PER_ROW = 1.5;
/** Recul maximal (en lignes) dû à l'écart. */
export const ITEM_GAP_SHIFT_MAX = 3;
/** Au-delà de cet écart (s), et à partir de la ligne du 6e, les objets de rattrapage sont dopés. */
export const ITEM_GAP_CATCHUP = 6;
/** Multiplicateur des poids de rattrapage au-delà de ITEM_GAP_CATCHUP (avant renormalisation). */
export const ITEM_GAP_CATCHUP_MULT = 1.6;
/** Ligne (0 = 1er … 7 = 8e) à partir de laquelle le dopage de rattrapage s'applique. */
export const ITEM_GAP_CATCHUP_MIN_ROW = 5;

/** Boost tiré en queue : durée × (1 + ITEM_TAIL_BOOST_TIME × queue), mult + ITEM_TAIL_BOOST_MULT × queue (queue ∈ [0,1]). */
export const ITEM_TAIL_BOOST_TIME = 0.35;
export const ITEM_TAIL_BOOST_MULT = 0.06;

/**
 * Ligne de tirage continue (0 = 1er … 7 = 8e) : rang ramené sur 8 places, puis recul selon l'écart au leader.
 * Le 1er reste toujours en ligne 0.
 */
/** Place ramenée sur 8 karts : 1 = premier … 8 = dernier. */
export function rankOutOf8(rank: number, racerCount = 8): number {
  const n = Math.max(2, racerCount);
  return 1 + ((Math.min(Math.max(rank, 1), n) - 1) / (n - 1)) * 7;
}

export function drawRow(rank: number, gapSeconds: number, racerCount = 8): number {
  if (rank <= 1) return 0;
  const base = rankOutOf8(rank, racerCount) - 1;
  const shift = Math.min(ITEM_GAP_SHIFT_MAX, Math.max(0, (gapSeconds - ITEM_GAP_SHIFT_START) / ITEM_GAP_SHIFT_PER_ROW));
  return Math.min(7, base + shift);
}

/** Libellés HUD (ton bon enfant). */
export const ITEM_LABELS: Readonly<Record<ItemKind, string>> = {
  tract: 'Tract Glissant',
  sondageExpress: 'Sondage Express',
  sondageGuide: 'Sondage-Téléguidé',
  coalition: 'Coalition Boost',
  bouclier: 'Bouclier Européen',
  censure: 'Motion de Censure',
  langueDeBois: 'Langue de Bois',
  promesse: 'Promesse de Campagne',
  tripleSondage: 'Triple Sondage',
  referendum: 'Référendum',
  greve: 'Grève Générale',
  remaniement: 'Remaniement',
  fusee: 'Fusée Remontada',
  etoile: 'Immunité étoilée',
  valise: 'Grosse Valise',
  revolution: 'Révolution',
  coupEtat: 'Coup d’État',
  trahison: 'Veste Retournée',
  fusion: 'Fusion',
};

// ───────────────────────────── Effets subis ─────────────────────────────
/** Garde-fou : aucune culbute/perte de contrôle ne dépasse cette durée (s) (§4.2). */
export const MAX_SPINOUT = 1.2;
// Le poids (§4.1) module la durée des effets subis : appliqué par physics/Kart (effectMult), pas ici.

// ───────────────────────────── Tract Glissant ─────────────────────────────
/** Distance derrière le kart où le tract est posé (m). */
export const TRACT_DROP_BACK = 2.6;
/** Distance devant à laquelle il est lancé (m). */
export const TRACT_THROW_DIST = 15;
/** Rayon de contact (m). */
export const TRACT_RADIUS = 1.4;
/** Perte de contrôle (s) et multiplicateur de vitesse au contact. */
export const TRACT_SLIP_TIME = 0.8;
export const TRACT_SPEED_MULT = 0.5;
/** Durée de vie (s). */
export const TRACT_LIFE = 60;
/** Le lanceur est immunisé contre son propre tract pendant ce délai (s). */
export const TRAP_OWNER_GRACE = 1.0;

// ───────────────────────────── Sondage Express ─────────────────────────────
export const EXPRESS_SPEED = 45;
export const EXPRESS_BOUNCES = 3;
export const EXPRESS_LIFE = 6;
/** Culbute au contact (s) et multiplicateur de vitesse — partagés avec le Téléguidé. */
export const PROJECTILE_SPIN_TIME = 1.2;
export const PROJECTILE_SPEED_MULT = 0.2;
/** Rayon de contact projectile ↔ kart (m). */
export const PROJECTILE_HIT_RADIUS = 1.5;
/** Hauteur de vol au-dessus du sol (m). */
export const PROJECTILE_HEIGHT = 0.6;
/** Distance d'apparition devant le lanceur (m). */
export const PROJECTILE_SPAWN_AHEAD = 2.4;
/** Le lanceur ne peut pas être touché par son propre projectile avant ce délai (s). */
export const PROJECTILE_OWNER_GRACE = 0.6;

// ───────────────────────────── Sondage-Téléguidé ─────────────────────────────
export const GUIDED_SPEED = 40;
export const GUIDED_LIFE = 10;
/** Distance (m) à laquelle il quitte la spline pour se verrouiller sur la cible. */
export const GUIDED_LOCK_DIST = 28;
/** Vitesse de rapprochement latéral vers la ligne centrale en mode « spline » (1/s). */
export const GUIDED_CENTER_RATE = 3;

// ───────────────────────────── Coalition Boost ─────────────────────────────
export const COALITION_BOOST_TIME = 1.2;
export const COALITION_BOOST_MULT = 1.35;
export const COALITION_RADIUS = 15;
export const COALITION_PER_KART = 0.2;
export const COALITION_MAX_BONUS = 0.6;

// ───────────────────────────── Bouclier Européen ─────────────────────────────
export const SHIELD_TIME = 8;
export const SHIELD_RADIUS = 1.7;

// ───────────────────────────── Motion de Censure ─────────────────────────────
export const CENSURE_SPEED = 60;
export const CENSURE_ALTITUDE = 7;
export const CENSURE_IMPACT_RADIUS = 5;
export const CENSURE_SLOW_TIME = 1.5;
export const CENSURE_VMAX_MULT = 0.5;
/** Distance horizontale au 1er à laquelle elle pique et explose (m). */
export const CENSURE_TRIGGER_DIST = 2.5;
export const CENSURE_LIFE = 20;

// ───────────────────────────── v0.7 — nouveaux objets (§5.3) ─────────────────────────────
/** Langue de Bois : 8 s ; renvoie le 1er projectile à son lanceur, absorbe un piège ; pas la Censure. */
export const LDB_TIME = 8;
export const LDB_RADIUS = 1.9;

/** Promesse de Campagne : fausse boîte « ? » posée derrière ; contact : glissade 1.0 s, vitesse ×0.45. */
export const PROMESSE_DROP_BACK = 3;
export const PROMESSE_RADIUS = 1.3;
export const PROMESSE_SLIP_TIME = 1.0;
export const PROMESSE_SPEED_MULT = 0.45;
export const PROMESSE_LIFE = 45;

/** Triple Sondage : 3 Téléguidés en orbite (chacun bloque 1 projectile), lancés un par appui. */
export const TRIPLE_COUNT = 3;
export const TRIPLE_ORBIT_RADIUS = 1.9;
export const TRIPLE_ORBIT_SPEED = 4.2;
/** Délai minimal entre deux tirs (s), évite de vider l'orbite par un appui maintenu/rebond. */
export const TRIPLE_FIRE_GAP = 0.25;

/** Référendum : le 1er et le 2e (hors lanceur) : vmax ×0.65 pendant 1.4 s, sans culbute. */
export const REFERENDUM_SLOW_TIME = 1.4;
export const REFERENDUM_VMAX_MULT = 0.65;
/** Durée d'affichage de l'urne au-dessus des karts visés (s). */
export const REFERENDUM_VISUAL_TIME = 1.4;

/** Grève Générale : tous les karts devant le lanceur : vmax ×0.7 pendant 1.5 s. Rattrapage uniquement. */
export const GREVE_SLOW_TIME = 1.5;
export const GREVE_VMAX_MULT = 0.7;
export const GREVE_VISUAL_TIME = 1.5;

/**
 * Remaniement : boost 2.4 s ×1.5 (hors-piste ignoré), intouchable pendant le boost (projectiles détruits,
 * pièges traversés) ; bouscule les karts frôlés (vmax ×0.7 pendant 0.6 s, poussée 5 m/s). Rattrapage uniquement.
 */
export const REMANIEMENT_TIME = 2.4;
export const REMANIEMENT_MULT = 1.5;
export const REMANIEMENT_BUMP_RADIUS = 2.4;
export const REMANIEMENT_BUMP_TIME = 0.6;
export const REMANIEMENT_BUMP_MULT = 0.7;
export const REMANIEMENT_BUMP_PUSH = 5;

// ───────────────────────────── Cadeaux des derniers : fusée et étoile (vitesses : physics/tuning.ts) ─────────────────────────────
/**
 * Fusée « Remontada » : le kart suit la piste tout seul, intouchable. La main est rendue à partir de FUSEE_TIME s, dès
 * que la suite est sûre (table `rocketExit.ts`) : FUSEE_EXIT_CLEAR m presque droits, ou, si rien de tel n'arrive avant
 * FUSEE_TIME + FUSEE_EXIT_PATIENCE s, FUSEE_EXIT_CLEAR_RELAXED m de courbe douce. Dès FUSEE_TIME_MIN s, elle rend la
 * main plus tôt s'il n'y a plus d'endroit sûr dans ce délai (lacets, zone de vol).
 */
export const FUSEE_TIME_MIN = 2.8;
export const FUSEE_TIME = 4;
export const FUSEE_EXIT_PATIENCE = 1.5;
/** Distance (m) de freinage, encore pilotée par la fusée : la courbure n'y compte pas. */
export const FUSEE_EXIT_BRAKING = 12;
/** Distance (m) sûre exigée devant (idéale, acceptable) ; courbure max (1/m) idéale et acceptable ; marge (m) après un tremplin ou un poser. */
export const FUSEE_EXIT_CLEAR = 60;
export const FUSEE_EXIT_CLEAR_RELAXED = 40;
export const FUSEE_EXIT_CURV = 1 / 50;
export const FUSEE_EXIT_CURV_RELAXED = 1 / 28;
export const FUSEE_EXIT_LANDING = 12;
/** Obstacle mobile à moins de cette distance (m) devant, dans ce demi-couloir (m) : la remise en main attend. */
export const FUSEE_EXIT_OBSTACLE_DIST = 45;
export const FUSEE_EXIT_OBSTACLE_HALF_WIDTH = 5;
/** Protection gardée après la remise en main (s). */
export const FUSEE_GUARD = 0.8;
/** Kart percuté par la fusée : rayon (m), culbute (s), vitesse conservée, poussée de côté (m/s). */
export const FUSEE_HIT_RADIUS = 2.4;
export const FUSEE_HIT_SPIN = 0.9;
export const FUSEE_HIT_SPEED_MULT = 0.45;
export const FUSEE_HIT_PUSH = 6;
/** Immunité étoilée : durée (s) ; kart touché : rayon (m), culbute (s), vitesse conservée, poussée (m/s). */
export const ETOILE_TIME = 6;
export const ETOILE_HIT_RADIUS = 2.2;
export const ETOILE_HIT_SPIN = 1.0;
export const ETOILE_HIT_SPEED_MULT = 0.35;
export const ETOILE_HIT_PUSH = 5;
/** Un même kart n'est culbuté qu'une fois par intervalle (s), toutes fusées et étoiles confondues. */
export const BLAST_HIT_COOLDOWN = 2;
/** Étoile : tours de couleur par seconde (lent : aucun clignotement brusque), étoiles en orbite, rayon du halo (m). */
export const ETOILE_COLOR_RATE = 0.45;
export const ETOILE_ORBIT_STARS = 5;
export const ETOILE_HALO_RADIUS = 1.75;

/**
 * Grosse Valise : un pari affiché avant l'appui. Suspense de VALISE_REVEAL s, puis VALISE_WIN_CHANCE de gagner un boost
 * (au plus 5,1 s : limite de l'instantané réseau), sinon la cage dorée (`CAGE_*` de physics/tuning.ts). Jamais deux cages
 * de suite : la Valise qui suit une cage gagne à coup sûr, et l'affiche.
 */
export const VALISE_WIN_CHANCE = 2 / 3;
export const VALISE_REVEAL = 0.6;
export const VALISE_BOOST_TIME = 5;
export const VALISE_BOOST_MULT = 1.75;
export const VALISE_CAGE_TIME = 5;
/** Libellés d'événements (identifiants traduits par i18n/labels.ts). */
export const VALISE_WIN_LABEL = 'Jackpot de sourires !';
export const VALISE_REFUSED = 'Une chose à la fois !';
export const VALISE_ARMED = 'Valise armée : elle s’ouvre au poser !';
export const CAGE_LABEL = 'Cage dorée !';
/** Valise affichée : hauteur au-dessus du kart (m), taille de la valise et des billets (×), temps encore visible après le suspense (s). Billets par kart et leurs couleurs. */
export const VALISE_SHOW_HEIGHT = 2.6;
export const VALISE_SHOW_SCALE = 1.45;
export const VALISE_NOTE_SCALE = 1.7;
export const VALISE_SHOW_TIME = 0.6;
export const VALISE_NOTES = 22;
export const VALISE_NOTE_COLORS: readonly number[] = [0xff9fd0, 0x8df0be, 0x9ad6ff, 0xffbe7a, 0xd3b5ff];
/** Cage affichée : rayon et longueur du câble (m), ouverture en pétales et disparition (s). */
export const CAGE_RADIUS = 1.75;
export const CAGE_ROPE = 3.4;
export const CAGE_OPEN_TIME = 0.3;
export const CAGE_FADE_TIME = 0.6;
/** Balancement : angle au braquage et au repos (rad), ressort (1/s²), amortissement (1/s). */
export const CAGE_SWAY_STEER = 0.38;
export const CAGE_SWAY_IDLE = 0.05;
export const CAGE_SWAY_SPRING = 22;
export const CAGE_SWAY_DAMP = 2.6;

/**
 * Objets très rares : un petit tirage à part, avant la table, pour que la chance reste exacte. Verrous communs : pas avant
 * RARE_MIN_RACE_TIME s, pas s'il reste moins de RARE_DRAW_END tour au premier, un seul par course, tous confondus, au moins
 * RARE_MIN_KARTS karts, RARE_MIN_PROGRESS m depuis la boîte précédente. À moins de RARE_USE_END tour de l'arrivée du premier,
 * l'objet en main devient un Coalition Boost.
 */
export const RARE_MIN_RACE_TIME = 30;
export const RARE_DRAW_END = 0.5;
export const RARE_USE_END = 0.25;
export const RARE_MIN_KARTS = 4;
export const RARE_MIN_PROGRESS = 100;
/**
 * Révolution : le premier tiers de la course passe REVOLUTION_CAGE_TIME s en cage, après REVOLUTION_WARN s d'annonce ; jamais
 * le lanceur. Chance par tirage : REVOLUTION_CHANCE_SUM partagée entre les places à partir de REVOLUTION_MIN_RANK (sur 8).
 */
export const REVOLUTION_CHANCE_SUM = 0.06;
export const REVOLUTION_MIN_RANK = 5;
export const REVOLUTION_WARN = 1.2;
export const REVOLUTION_CAGE_TIME = 3;
export const REVOLUTION_REFUSED = 'Personne à mettre en cage !';
/** Fête du lanceur (s) ; confettis autour de lui, puis par cage. */
export const REVOLUTION_SHOW_TIME = 2.6;
export const REVOLUTION_CONFETTI = 60;
export const REVOLUTION_CONFETTI_CAGE = 18;
/**
 * Coup d'État : le dernier échange sa place avec le premier. Annonce de COUP_WARN s, puis on attend au plus COUP_WAIT_MAX s que les
 * deux karts soient au sol, sur la route principale, avec COUP_CLEAR m de vrai sol devant eux (sinon l'objet est rendu). Fondu de
 * COUP_FADE s, échange, puis COUP_PROTECT_TIME s sans choc ni objet. Chacun est posé à COUP_EDGE_MARGIN m du bord au moins.
 */
export const COUP_CHANCE = 0.08;
export const COUP_WARN = 2;
export const COUP_WAIT_MAX = 4;
export const COUP_FADE = 0.25;
export const COUP_PROTECT_TIME = 2;
export const COUP_EDGE_MARGIN = 1.5;
export const COUP_CLEAR = 80;
/** Pilier, char ou autre obstacle solide : aucun à moins de COUP_OBSTACLE_SIDE m sur le côté, de COUP_OBSTACLE_BACK m derrière à COUP_OBSTACLE_AHEAD m devant. */
export const COUP_OBSTACLE_AHEAD = 14;
export const COUP_OBSTACLE_BACK = 3;
export const COUP_OBSTACLE_SIDE = 1.4;
/** Veste Retournée sans bot en face (réglages : `physics/tuning.ts`, TRAHISON_*). */
export const TRAHISON_REFUSED = 'Aucun bot en face : veste gardée !';
/** Fusion sans kart à portée ; Fusée ou Étoile appuyée pendant la fusion (réglages : `physics/tuning.ts`, FUSION_*). */
export const FUSION_REFUSED = 'Personne à accrocher !';
export const FUSION_WAIT = 'Armé : départ après la Fusion !';
export const COUP_REFUSED = 'Échange impossible : objet gardé !';
/** Scène après l'échange : fauteuil et écharpe chez l'un, tabouret chez l'autre (s) ; hauteur au-dessus du kart (m) ; confettis. */
export const COUP_SHOW_TIME = 2.4;
export const COUP_SHOW_HEIGHT = 2.7;
export const COUP_SHOW_SCALE = 0.72;
export const COUP_CONFETTI = 40;

// ───────────────────────────── Signatures (§4.2) ─────────────────────────────
/**
 * Le Pen — Douane ! (DESIGN §4.2, §10) : poste-frontière (poteaux, barrière rayée rouge/blanc, panneau STOP
 * « Contrôle ») posé 6 m derrière elle ; la barrière se ferme en 0.4 s sur 50 % de la largeur de route
 * (max 9 m, toujours ≥ 4 m libres), du côté du poursuivant le plus proche (sinon du côté où elle roule).
 * Active 5 s. Contact adversaire : vmax ×0.6 pendant 0.8 s, sans culbute ni rebond, une fois par kart.
 * Aucune représentation de personnes (garde-fou §1).
 */
export const SIG_DOUANE_DROP_BACK = 6;
export const SIG_DOUANE_WIDTH_FRAC = 0.5;
export const SIG_DOUANE_MAX_WIDTH = 9;
export const SIG_DOUANE_MIN_GAP = 4;
export const SIG_DOUANE_CLOSE_TIME = 0.4;
/** La collision devient active à partir de cet âge (s), à mi-fermeture. */
export const SIG_DOUANE_ACTIVE_AT = 0.2;
export const SIG_DOUANE_LIFE = 5;
export const SIG_DOUANE_SLOW_TIME = 0.8;
export const SIG_DOUANE_SPEED_MULT = 0.6;
export const SIG_DOUANE_COOLDOWN = 28;
/** Portée (m) de recherche du poursuivant qui détermine le côté fermé. */
export const SIG_DOUANE_PURSUER_RANGE = 40;
/** Demi-épaisseur de contact de la barrière (m, en plus de KART_RADIUS × 0.5). */
export const SIG_DOUANE_THICKNESS = 0.4;

/** Philippe — 49.3 Turbo : boost 2.0 s ×1.35, traverse les pièges. */
export const SIG_493_TIME = 2.0;
export const SIG_493_MULT = 1.35;

/** Attal — Turbo Jeunesse : boost 0.8 s ×1.45. */
export const SIG_ATTAL_TIME = 0.8;
export const SIG_ATTAL_MULT = 1.45;
/**
 * Attal — clin d'œil purement visuel (aucun effet de jeu) à l'opération « 1 000 bistrots » (sept. 2026,
 * docs/research-attal-riner.md) : une terrasse de bistrot vide (tables, chaises, un café, ardoise
 * « 1 000 BISTROTS ») apparaît au bord de la route, un peu devant lui, quand il lance Turbo Jeunesse.
 * Durée d'affichage (s), distance devant le kart le long de la piste (m), écart au bord de route (m),
 * durée de l'apparition / disparition (s).
 */
export const SIG_ATTAL_BISTROT_TIME = 2.6;
export const SIG_ATTAL_BISTROT_AHEAD = 14;
export const SIG_ATTAL_BISTROT_EDGE_GAP = 1.2;
export const SIG_ATTAL_BISTROT_POP = 0.25;

/** Retailleau — Sifflet de l'Ordre : karts de 1 à 40 m devant, vmax ×0.7 pendant 1.0 s. */
export const SIFFLET_MIN_AHEAD = 1;
export const SIFFLET_RANGE = 40;
export const SIFFLET_SLOW_TIME = 1.0;
export const SIFFLET_VMAX_MULT = 0.7;
/** Durée d'affichage du feu rouge géant (s). */
export const SIFFLET_VISUAL_TIME = 1.2;

/** Mélenchon — Hologramme : clone 5 s, attire les Téléguidés, absorbe 1 coup. */
export const HOLO_LIFE = 5;
export const HOLO_BACK = 4;
/** Rayon (m) dans lequel un Téléguidé visant le porteur est détourné vers le clone. */
export const HOLO_ATTRACT_RADIUS = 45;

/** Glucksmann — Étoiles d'Europe : 12 étoiles en orbite 6 s, bloquent 3 projectiles, bousculent (×0.8, 0.5 s). */
export const STARS_COUNT = 12;
export const STARS_LIFE = 6;
export const STARS_BLOCKS = 3;
export const STARS_ORBIT_RADIUS = 2.3;
export const STARS_ORBIT_SPEED = 3.2;
export const STARS_BUMP_RADIUS = 2.6;
export const STARS_BUMP_TIME = 0.5;
export const STARS_BUMP_MULT = 0.8;
/** Poussée latérale (m/s) de la bousculade. */
export const STARS_BUMP_PUSH = 4;
/** Un même kart n'est bousculé qu'une fois par intervalle (s). */
export const STARS_BUMP_COOLDOWN = 1.0;

/**
 * Macron — En même temps (DESIGN §4.2, §10) : à la fois un boost (1.2 s ×1.35) ET un bouclier (4 s, absorbe
 * 1 coup sauf la Motion de Censure ; réutilise `shieldTime`). Deux traînées pendant le boost :
 * rouge à gauche, bleue à droite.
 */
export const SIG_EMT_BOOST_TIME = 1.2;
export const SIG_EMT_BOOST_MULT = 1.35;
export const SIG_EMT_SHIELD_TIME = 4;
export const SIG_EMT_COOLDOWN = 30;
/** Bulle « En même temps… » à l'activation (s). */
export const SIG_EMT_BUBBLE1_TIME = 1.0;
/** Couleurs des traînées gauche / droite. */
export const SIG_EMT_TRAIL_LEFT_COLOR = 0xe53d40;
export const SIG_EMT_TRAIL_RIGHT_COLOR = 0x0066cc;
/** Points par traînée, écartement latéral (m) et période d'échantillonnage (s). */
export const SIG_EMT_TRAIL_POINTS = 10;
export const SIG_EMT_TRAIL_LATERAL = 0.75;
export const SIG_EMT_TRAIL_SAMPLE = 1 / 30;

/** HUD : durée (s) d'affichage de l'indice « C : <short> » quand la jauge de signature devient pleine (§10). */
export const SIG_READY_HINT_TIME = 3;

/** Merkel — Raute : 5 s, renvoie le 1er projectile ; intacte à l'expiration ⇒ boost 0.8 s. */
export const RAUTE_LIFE = 5;
export const RAUTE_BOOST_TIME = 0.8;
export const RAUTE_BOOST_MULT = 1.3;

/**
 * Riner — Ippon (DESIGN §4.2, §10) : saisit le kart le plus proche à ≤ 6 m devant ou à côté
 * (demi-angle 100° autour de l'avant, jamais derrière) ; culbute 1.0 s puis vmax ×0.6 pendant 1.0 s.
 * Sans cible : boost « Hajime ! » 0.6 s ×1.30. Recharge 28 s (gérée par le RaceManager via la fiche perso).
 */
export const SIG_IPPON_RANGE = 6;
/** Demi-angle du cône de saisie (degrés). */
export const SIG_IPPON_HALF_ANGLE = 100;
export const SIG_IPPON_TUMBLE_TIME = 1.0;
/** Vitesse conservée au moment de la projection (non spécifié par DESIGN : aligné sur la culbute « lourde »). */
export const SIG_IPPON_TUMBLE_SPEED_MULT = 0.3;
export const SIG_IPPON_SPEED_MULT = 0.6;
export const SIG_IPPON_SLOW_TIME = 1.0;
export const SIG_IPPON_FALLBACK_BOOST_TIME = 0.6;
export const SIG_IPPON_FALLBACK_BOOST_MULT = 1.3;
export const SIG_IPPON_COOLDOWN = 28;
/** Visuel : durée de l'arc de projection et de l'anneau d'impact (s), hauteur de l'arc (m). */
export const SIG_IPPON_FX_TIME = 0.6;
export const SIG_IPPON_ARC_HEIGHT = 2.6;
export const SIG_IPPON_RING_RADIUS = 3;

/**
 * Bardella — Selfie-flash : karts dans un cône de 25 m / 30° devant, éblouis 1,0 s (joueur : voile blanc sur les
 * bords de l'image, la route reste lisible ; bot : zigzag et accélérateur à moitié). Ni culbute ni ralentissement direct.
 */
export const SIG_SELFIE_RANGE = 25;
export const SIG_SELFIE_HALF_ANGLE = 15;
export const SIG_SELFIE_DAZZLE = 1.0;
/** Durée (s) du téléphone et du faisceau. */
export const SIG_SELFIE_FX_TIME = 0.7;
/** Voile : opacité au bord et au centre de l'image ; bord en « mouvements réduits » ; montée (s), une seule fois. */
export const SELFIE_VEIL_EDGE = 0.7;
export const SELFIE_VEIL_CENTER = 0.3;
export const SELFIE_VEIL_REDUCED = 0.35;
export const SELFIE_VEIL_RISE = 0.12;

/** Lisnard — Tapis Rouge : 15 m × 3 m déroulés devant en 0,35 s, 8 s ; boost 0,7 s ×1,35 à chaque passage, pour tous. */
export const SIG_TAPIS_START = 2;
export const SIG_TAPIS_LENGTH = 15;
export const SIG_TAPIS_WIDTH = 3;
export const SIG_TAPIS_LIFE = 8;
export const SIG_TAPIS_UNROLL = 0.35;
export const SIG_TAPIS_BOOST_TIME = 0.7;
export const SIG_TAPIS_BOOST_MULT = 1.35;
/** Morceaux de tapis dessinés (le tapis suit la courbe et le relief). */
export const SIG_TAPIS_SEGMENTS = 5;

/** Roussel — Plateau de Fromages : 3 flaques de fondue (4 m de diamètre) derrière, 10 s ; vmax ×0,6 dedans et 0,5 s après. */
export const SIG_FONDUE_SPOTS: readonly (readonly [back: number, side: number])[] = [
  [4.5, -1.8],
  [8.5, 1.8],
  [12.5, -0.6],
];
export const SIG_FONDUE_RADIUS = 2;
export const SIG_FONDUE_LIFE = 10;
/** La flaque s'étale pendant ce temps (s) avant de coller. */
export const SIG_FONDUE_SPREAD = 0.25;
export const SIG_FONDUE_SPEED_MULT = 0.6;
export const SIG_FONDUE_STICK = 0.5;

/** Zemmour — Pavé : livre en cloche, retombe 35 m devant après 0,9 s ; zone de 3 m de rayon, culbute 1,0 s. */
export const SIG_PAVE_RANGE = 35;
export const SIG_PAVE_FLIGHT = 0.9;
export const SIG_PAVE_HEIGHT = 7;
export const SIG_PAVE_RADIUS = 3;
export const SIG_PAVE_TUMBLE = 1.0;
export const SIG_PAVE_SPEED_MULT = 0.35;
/** Livre ouvert au sol après l'impact (s, visuel seul). */
export const SIG_PAVE_REST = 0.7;

/** Villepin — Tirade : onde de 12 m / 60° devant ; karts écartés de 3 m sur le côté, puis vmax ×0,6 pendant 1 s ; objets posés balayés. */
export const SIG_TIRADE_RANGE = 12;
export const SIG_TIRADE_HALF_ANGLE = 30;
/** L'onde met ce temps (s) à parcourir sa portée. */
export const SIG_TIRADE_SPREAD = 0.3;
export const SIG_TIRADE_FX_TIME = 0.6;
export const SIG_TIRADE_PUSH = 3;
export const SIG_TIRADE_PUSH_TIME = 0.35;
export const SIG_TIRADE_SLOW_TIME = 1;
export const SIG_TIRADE_SPEED_MULT = 0.6;

/** Arthaud — Grève : piquet de 3 m de large posé 3 m derrière, 6 s, solide comme un mur (elle comprise, après 1 s). */
export const SIG_PIQUET_BACK = 3;
export const SIG_PIQUET_WIDTH = 3;
export const SIG_PIQUET_LIFE = 6;
export const SIG_PIQUET_ACTIVE_AT = 0.2;
export const SIG_PIQUET_THICKNESS = 0.35;
/** Rebond contre le piquet et glissement (m/s) vers son bout le plus proche : personne n'y reste coincé. */
export const SIG_PIQUET_BOUNCE = 0.2;
export const SIG_PIQUET_SLIDE = 10;

/** Merz — Coucou du Sauerland : caisse sur le kart le plus proche devant (≤ 80 m), 1,3 s après l'appel ; culbute 0,8 s. */
export const SIG_COUCOU_RANGE = 80;
export const SIG_COUCOU_DROP_AT = 0.9;
export const SIG_COUCOU_HIT_AT = 1.3;
export const SIG_COUCOU_FX_TIME = 2.2;
export const SIG_COUCOU_TUMBLE = 0.8;
export const SIG_COUCOU_SPEED_MULT = 0.4;
export const SIG_COUCOU_ALTITUDE = 6;
/** Personne devant : l'avion remorque Merz (boost « Rückenwind ! »). */
export const SIG_COUCOU_TOW_TIME = 0.6;
export const SIG_COUCOU_TOW_MULT = 1.3;

/**
 * Hollande — Courbe inversée : 1,5 s après l'appel, boost 1 s ×1,3 ; le concurrent classé juste devant (≤ 40 m à cet
 * instant) roule à vmax ×0,75 pendant 1 s. En vol plané, le compte à rebours attend le poser.
 */
export const SIG_COURBE_DELAY = 1.5;
export const SIG_COURBE_BOOST_TIME = 1.0;
export const SIG_COURBE_BOOST_MULT = 1.3;
export const SIG_COURBE_RANGE = 40;
export const SIG_COURBE_SLOW_TIME = 1.0;
export const SIG_COURBE_SLOW_MULT = 0.75;

/** Poutou — Photo sans moi : 3,5 s intouchable (sauf Motion de Censure et chocs entre karts), sans boost. */
export const SIG_PHOTO_TIME = 3.5;
/** Opacité du kart effacé de la photo ; fin annoncée par un battement lent des coins du cadre (s). */
export const SIG_PHOTO_OPACITY = 0.45;
export const SIG_PHOTO_WARN = 0.8;

/**
 * Boutin — Maison à 15 € : maisonnette de 4 m de large, 6 m derrière, 8 s ; contact : vmax ×0,6 pendant 0,8 s, une fois
 * par rival. Il reste toujours SIG_DOUANE_MIN_GAP m libres d'un seul tenant.
 */
export const SIG_MAISON_DROP_BACK = 6;
export const SIG_MAISON_WIDTH = 4;
export const SIG_MAISON_DEPTH = 2.2;
export const SIG_MAISON_LIFE = 8;
/** La maison tombe du ciel et ne gêne qu'une fois posée (s). */
export const SIG_MAISON_ACTIVE_AT = 0.25;
export const SIG_MAISON_SLOW_TIME = 0.8;
export const SIG_MAISON_SPEED_MULT = 0.6;

/** Lassalle — Se canto : tous les karts à 14 m ou moins, vmax ×0,7 pendant 1,2 s. */
export const SIG_CANTO_RADIUS = 14;
export const SIG_CANTO_SLOW_TIME = 1.2;
export const SIG_CANTO_VMAX_MULT = 0.7;

/** Cheminade — Gravité lunaire : karts au sol à 15 m ou moins, adhérence ×0,55 pendant 1,2 s, sans perte de vitesse. */
export const SIG_LUNE_RADIUS = 15;
export const SIG_LUNE_GRIP_TIME = 1.2;
export const SIG_LUNE_GRIP_MULT = 0.55;
/** Hauteur (m) dont le kart touché se soulève (visuel seul). */
export const SIG_LUNE_LIFT = 0.2;
/** Durée (s) des ondes au sol de Se canto et de Gravité lunaire (visuel seul). */
export const SIG_ZONE_FX_TIME = 0.9;

/** Washington — Traversée du Delaware : boost 3 s ×1,12, hors-piste et pièges ignorés (pas les projectiles). */
export const SIG_DELAWARE_TIME = 3.0;
export const SIG_DELAWARE_MULT = 1.12;

/** Royal — Bravitude : bouclier 5 s (1 coup, sauf la Motion de Censure) ; coup encaissé ⇒ boost 1 s ×1,35, au poser s'il arrive en vol plané. */
export const SIG_BRAVITUDE_TIME = 5;
export const SIG_BRAVITUDE_BOOST_TIME = 1.0;
export const SIG_BRAVITUDE_BOOST_MULT = 1.35;

/** Sarkozy — Jogging présidentiel : 3 boosts de 0,5 s ×1,3, espacés de 0,3 s ; une culbute ou une glissade arrête la série. */
export const SIG_JOGGING_COUNT = 3;
export const SIG_JOGGING_TIME = 0.5;
export const SIG_JOGGING_GAP = 0.3;
export const SIG_JOGGING_MULT = 1.3;
/** Durée (s) d'une empreinte de semelle au sol (visuel seul). */
export const SIG_JOGGING_PRINT_TIME = 1.2;

/** Bayrou — Tracteur : boost 1,4 s ×1,25 ; kart frôlé à moins de 2,4 m : poussé à 5 m/s et vmax ×0,8 pendant 0,5 s, une fois par usage. */
export const SIG_TRACTEUR_TIME = 1.4;
export const SIG_TRACTEUR_MULT = 1.25;
export const SIG_TRACTEUR_BUMP_RADIUS = 2.4;
export const SIG_TRACTEUR_BUMP_TIME = 0.5;
export const SIG_TRACTEUR_BUMP_MULT = 0.8;
export const SIG_TRACTEUR_BUMP_PUSH = 5;

/** Pécresse — Deux tiers, un tiers : bouclier 4 s (1 coup, sauf la Motion de Censure), puis boost 2 s ×1,25 ; culbute ou glissade avant ⇒ pas de boost. */
export const SIG_TIERS_SHIELD_TIME = 4;
export const SIG_TIERS_BOOST_TIME = 2.0;
export const SIG_TIERS_BOOST_MULT = 1.25;

/** Hamon — Revenu universel : lui, boost 1,4 s ×1,35 ; tous les autres karts en course, boost 0,6 s ×1,15. */
export const SIG_REVENU_SELF_TIME = 1.4;
export const SIG_REVENU_SELF_MULT = 1.35;
export const SIG_REVENU_ALL_TIME = 0.6;
export const SIG_REVENU_ALL_MULT = 1.15;
/** Chute de la pièce et durée de celle des autres (s, visuel seul). */
export const SIG_REVENU_DROP = 0.35;
export const SIG_REVENU_FX_TIME = 0.8;

/**
 * Dupont-Aignan — Sortie de plateau : boost 0,9 s ×1,3 ; fauteuil 3 m derrière, 12 s, rayon TRACT_RADIUS. Le premier
 * rival qui le touche glisse comme sur un Tract (TRACT_SLIP_TIME, TRACT_SPEED_MULT), et le fauteuil disparaît.
 */
export const SIG_PLATEAU_BOOST_TIME = 0.9;
export const SIG_PLATEAU_BOOST_MULT = 1.3;
export const SIG_PLATEAU_DROP_BACK = 3;
export const SIG_PLATEAU_LIFE = 12;
export const SIG_PLATEAU_ACTIVE_AT = 0.15;

/**
 * Tondelier — Sous la pédale : boost ×1,3 dont la durée va de 0,6 s (en tête) à 2,2 s (en dernière place), fixée au
 * déclenchement d'après la place ramenée sur 8.
 */
export const SIG_PEDALE_TIME_FIRST = 0.6;
export const SIG_PEDALE_TIME_LAST = 2.2;
export const SIG_PEDALE_MULT = 1.3;
/** Crans de la jauge (visuel seul) : un par place. */
export const SIG_PEDALE_NOTCHES = 8;

/** Durée (s) du boost de Sous la pédale. */
export function pedaleTime(rank: number, racerCount: number): number {
  return SIG_PEDALE_TIME_FIRST + ((SIG_PEDALE_TIME_LAST - SIG_PEDALE_TIME_FIRST) * (rankOutOf8(rank, racerCount) - 1)) / 7;
}

/**
 * Joly — Sobriété : pendant 1,5 s, tout boost d'un adversaire à 60 m devant au plus est coupé, une fois par kart ; un
 * boost à qui il reste moins de 0,3 s est ignoré. Rien de coupé (ou personne devant) ⇒ boost 0,8 s ×1,3 pour elle.
 */
export const SIG_SOBRIETE_TIME = 1.5;
export const SIG_SOBRIETE_RANGE = 60;
export const SIG_SOBRIETE_MIN_BOOST = 0.3;
export const SIG_SOBRIETE_FALLBACK_TIME = 0.8;
export const SIG_SOBRIETE_FALLBACK_MULT = 1.3;
/** Durée (s) des cercles qui se referment sur le kart coupé (visuel seul). */
export const SIG_SOBRIETE_CUT_FX_TIME = 0.7;

/**
 * Bové — Transhumance : 5 moutons à 25 m devant traversent la largeur de la route pendant 6 s, en troupeau serré. Contact :
 * vmax ×0,6 pendant 0,8 s, une fois par kart, Bové compris. Il reste toujours un passage (tests/unit/pilotes4.test.ts).
 */
export const SIG_TROUPEAU_AHEAD = 25;
export const SIG_TROUPEAU_LIFE = 6;
/** Les moutons sautent sur la piste et ne gênent qu'ensuite (s). */
export const SIG_TROUPEAU_ACTIVE_AT = 0.4;
export const SIG_TROUPEAU_SPEED = 5;
export const SIG_TROUPEAU_SLOW_TIME = 0.8;
export const SIG_TROUPEAU_SPEED_MULT = 0.6;
/** Place de chaque mouton dans le troupeau : [côté, avant] (m), et demi-largeur du troupeau. */
export const SIG_TROUPEAU_FLOCK: readonly (readonly [number, number])[] = [[-1.35, -1.1], [0, -1.3], [1.35, -1], [-0.7, 1], [0.7, 1.2]];
export const SIG_TROUPEAU_HALF = 1.9;
/** Demi-taille d'un mouton (m) : largeur sur la piste, profondeur. */
export const SIG_TROUPEAU_SHEEP: readonly [number, number] = [0.65, 0.45];
/** Demi-largeur parcourue en Bataille (m). */
export const SIG_TROUPEAU_ARENA_HALF = 7;

/**
 * Besancenot — Tournée du facteur : un objet tout de suite, tiré comme 2 places plus loin au classement, jamais Censure,
 * Fusée ni Étoile. Emplacement déjà pris : boost 0,8 s ×1,3.
 */
export const SIG_TOURNEE_RANKS = 2;
export const SIG_TOURNEE_BOOST_TIME = 0.8;
export const SIG_TOURNEE_BOOST_MULT = 1.3;
/** Vol de l'enveloppe jusqu'au kart (s, visuel seul). */
export const SIG_TOURNEE_FX_TIME = 1.1;

/**
 * Laguiller — Tous ensemble : relié 3 s au kart de devant (40 m au plus), vmax ×1,25 tant qu'il est à plus de 4 m ; arrivé
 * au contact, ou distancé de 60 m, le lien se détache. La cible n'est pas ralentie. Personne devant : boost 0,8 s ×1,3.
 */
export const SIG_ENSEMBLE_TIME = 3;
export const SIG_ENSEMBLE_RANGE = 40;
export const SIG_ENSEMBLE_BREAK = 60;
export const SIG_ENSEMBLE_CONTACT = 4;
export const SIG_ENSEMBLE_MULT = 1.25;
/** Boost entretenu à chaque pas tant que le lien tient (s) ; assez long pour que la Sobriété puisse le couper. */
export const SIG_ENSEMBLE_HOLD = 0.35;
export const SIG_ENSEMBLE_FALLBACK_TIME = 0.8;
export const SIG_ENSEMBLE_FALLBACK_MULT = 1.3;

/** Copé — Décomplexé : pendant 5 s, la charge du mini-turbo monte 2 fois plus vite. */
export const SIG_DECOMPLEXE_TIME = 5;
export const SIG_DECOMPLEXE_CHARGE_MULT = 2;

/** Hue — La Mutation : 6 s avec les qualités du kart classé juste devant (en tête : du 2e), et boost 0,5 s ×1,3. */
export const SIG_MUTATION_TIME = 6;
export const SIG_MUTATION_BOOST_TIME = 0.5;
export const SIG_MUTATION_BOOST_MULT = 1.3;

/** Taubira — Tenir bon : boost 0,8 s ×1,3 ; pendant 6 s, les coups reçus durent 3 fois moins, sauf la Motion de Censure. */
export const SIG_TENIR_TIME = 6;
export const SIG_TENIR_HIT_MULT = 1 / 3;
export const SIG_TENIR_BOOST_TIME = 0.8;
export const SIG_TENIR_BOOST_MULT = 1.3;

/**
 * Durif — Vague de paix : pendant 4 s, à moins de 15 m de lui (lui compris), aucun objet ni pouvoir ne part. L'objet et la
 * jauge restent pleins ; ce qui est déjà lancé continue.
 */
export const SIG_PAIX_TIME = 4;
export const SIG_PAIX_RADIUS = 15;
/** Message du joueur dont l'appui est retenu (identifiant réseau, traduit par i18n/labels). */
export const SIG_PAIX_BLOCKED = 'Trêve : on garde tout en main !';

/**
 * Jean-Marie Le Pen — Encore candidat ! : pendant 8 s, à la fin du premier coup reçu (culbute, glissade ou ralentissement,
 * sauf la Motion de Censure), il reprend sa vitesse d'avant, hors boost. Aucun coup : boost 0,6 s ×1,3.
 */
export const SIG_ENCORE_TIME = 8;
/** Un coup reçu juste avant la fin compte jusqu'au bout (s). */
export const SIG_ENCORE_TAIL = 3.5;
/** Temps (s) sans aucun effet avant de considérer le coup fini. */
export const SIG_ENCORE_CALM = 0.1;
export const SIG_ENCORE_BOOST_TIME = 0.6;
export const SIG_ENCORE_BOOST_MULT = 1.3;
/** Retour du boomerang après le coup (s, visuel seul). */
export const SIG_ENCORE_FX_TIME = 0.6;
export const SIG_ENCORE_BACK = 'Encore candidat : vitesse retrouvée !';

/**
 * Coluche — Fou rire : les karts à moins de 15 m ne peuvent plus déraper pendant 3 s ; un drift en cours s'arrête sans
 * mini-turbo. Personne à portée : boost 0,8 s ×1,3.
 */
export const SIG_RIRE_TIME = 3;
export const SIG_RIRE_RADIUS = 15;
/** Élan du lanceur quand quelqu'un rit (s), même force que le boost de repli. */
export const SIG_RIRE_START_TIME = 0.5;
export const SIG_RIRE_FALLBACK_TIME = 0.8;
export const SIG_RIRE_FALLBACK_MULT = 1.3;

/**
 * Balladur — Arrêtez-vous ! : pendant 2 s, les karts à moins de 60 m devant ne roulent pas plus vite que lui, boost
 * compris, sans jamais descendre sous 0,6 fois leur vitesse max. Personne devant : boost 0,8 s ×1,3.
 */
export const SIG_ARRET_TIME = 2;
export const SIG_ARRET_RANGE = 60;
export const SIG_ARRET_FLOOR = 0.6;
export const SIG_ARRET_FALLBACK_TIME = 0.8;
export const SIG_ARRET_FALLBACK_MULT = 1.3;

/**
 * De Gaulle — Prendre de la hauteur : 2 s à 2,4 m du sol (affichage : la physique reste au sol), vmax ×1,1, l'herbe ne
 * freine pas ; pièges, tirs et autres karts passent dessous. La Motion de Censure l'atteint.
 */
export const SIG_HAUTEUR_TIME = 2;
export const SIG_HAUTEUR_MULT = 1.1;
export const SIG_HAUTEUR_LIFT = 2.4;

/** Chirac — Poignées de main : pendant 8 s, boost 0,7 s ×1,25 par kart doublé, une fois par kart, trois au plus. Élan d'entrée 0,5 s. */
export const SIG_POIGNEES_TIME = 8;
export const SIG_POIGNEES_MAX = 3;
export const SIG_POIGNEES_BOOST_TIME = 0.7;
export const SIG_POIGNEES_START_TIME = 0.5;
export const SIG_POIGNEES_MULT = 1.25;
/** Bataille, sans classement : un kart est « doublé » s'il passe de devant à derrière à moins de cette distance (m). */
export const SIG_POIGNEES_ARENA_RANGE = 12;
/** Mains qui se serrent après un dépassement (s, visuel seul). */
export const SIG_POIGNEES_FX_TIME = 0.7;

/** Giscard — L'Accordéon : pendant 8 s, aspiration `SLIPSTREAM_WIDE_*` (physics/tuning.ts), et boost 0,6 s ×1,3. */
export const SIG_ACCORDEON_TIME = 8;
export const SIG_ACCORDEON_BOOST_TIME = 0.6;
export const SIG_ACCORDEON_BOOST_MULT = 1.3;

/** Mitterrand — La Force tranquille : la vmax monte de ×1 à ×1,2 en 8 s ; culbute, glissade ou ralentissement y met fin. */
export const SIG_FORCE_TIME = 8;
export const SIG_FORCE_MULT = 1.15;

/**
 * Trump — Droits de douane : chaque rival à moins de 18 m paie 2 pièces, 4 au plus en tout, le plus proche d'abord. Sans
 * pièce : vmax ×0,75 pendant 1 s. Un rival en boost passe. Personne à taxer : boost 0,8 s ×1,3.
 */
export const SIG_TARIFF_RADIUS = 18;
export const SIG_TARIFF_COINS = 2;
export const SIG_TARIFF_MAX = 4;
export const SIG_TARIFF_SLOW_TIME = 1;
export const SIG_TARIFF_SLOW_MULT = 0.75;
export const SIG_TARIFF_FALLBACK_TIME = 0.8;
export const SIG_TARIFF_FALLBACK_MULT = 1.3;
/** Guichet au-dessus du kart taxé (s, visuel seul). */
export const SIG_TARIFF_FX_TIME = 1.1;

/** Filet de sécurité si un pilote n'a pas de pouvoir dédié (interdit par tests/unit/signature-powers.test.ts). */
export const SIG_FALLBACK_TIME = 1.0;
export const SIG_FALLBACK_MULT = 1.3;

// ───────────────────────────── Pools (zéro allocation) ─────────────────────────────
export const MAX_TRAPS = 32;
export const MAX_PROJECTILES = 24;
export const MAX_DECOYS = 16;
/** Entités des pouvoirs « un fichier par pouvoir » (src/items/powers). */
export const MAX_POWER_ENTITIES = 48;
export const TRAIL_POINTS = 6;
/** En ligne, invité : retard (s) d'un événement sans effet sur la durée d'un visuel attaché au kart ; au-delà, il est rattrapé. */
export const REMOTE_FX_GRACE = 0.5;
/** En ligne, invité : après la fin de la barrière (s), l'instantané, en retard, l'annonce encore ; son repère reste caché. */
export const REMOTE_BARRIER_TAIL = 1;
