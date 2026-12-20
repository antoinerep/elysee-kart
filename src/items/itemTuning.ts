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

/** Ordre des colonnes de ITEM_WEIGHTS_BY_RANK. */
export const ITEM_ORDER: readonly ItemKind[] = ['tract', 'sondageExpress', 'bouclier', 'sondageGuide', 'coalition', 'censure'];

/**
 * Probabilités (%) par tranche de position (§5) : [1er], [2–3], [4–5], [6–8].
 * Colonnes dans l'ordre de ITEM_ORDER. Chaque ligne totalise 100.
 */
export const ITEM_WEIGHTS_BY_RANK: readonly (readonly number[])[] = [
  [40, 30, 25, 5, 0, 0],
  [25, 25, 20, 20, 10, 0],
  [15, 20, 15, 25, 22, 3],
  [5, 10, 10, 25, 35, 15],
];

/** Tranche de la table de probabilités pour un rang 1..8. */
export function rankBracket(rank: number): number {
  if (rank <= 1) return 0;
  if (rank <= 3) return 1;
  if (rank <= 5) return 2;
  return 3;
}

/** Libellés HUD (ton bon enfant). */
export const ITEM_LABELS: Readonly<Record<ItemKind, string>> = {
  tract: 'Tract Glissant',
  sondageExpress: 'Sondage Express',
  sondageGuide: 'Sondage-Téléguidé',
  coalition: 'Coalition Boost',
  bouclier: 'Bouclier Européen',
  censure: 'Motion de Censure',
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

/** Repli générique pour les signatures non implémentées (TODO M3) : boost 1.0 s ×1.3. */
export const SIG_FALLBACK_TIME = 1.0;
export const SIG_FALLBACK_MULT = 1.3;

// ───────────────────────────── Pools (zéro allocation) ─────────────────────────────
export const MAX_TRAPS = 32;
export const MAX_PROJECTILES = 24;
export const MAX_DECOYS = 16;
export const TRAIL_POINTS = 6;
