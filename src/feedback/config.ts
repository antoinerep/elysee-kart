/**
 * Retours des joueurs (docs/FEEDBACK.md) — constantes partagées par le jeu, la page `feedback.html` et le
 * script d'archive `scripts/feedback-digest.mjs`. Ce ne sont pas des constantes de gameplay (rien ici ne
 * touche à la course) : elles vivent donc avec le module et non dans `physics/tuning.ts`.
 */
import { t } from '../i18n';


/**
 * Kind Nostr des retours : **1078**, kind « régulier » (plage 1000–9999, NIP-01) donc NON remplaçable :
 * un relais conserve chaque événement tel quel, l'auteur ne peut pas en publier une version qui l'écrase
 * (contrairement aux kinds 10000–19999 / 30000–39999). Kind applicatif non attribué par les NIP au
 * 2026-12-21 (« petit frère » non remplaçable du 30078 NIP-78 déjà utilisé par la liste des salons).
 */
export const FEEDBACK_KIND = 1078;
/** Kind des « +1 » : réaction NIP-25 (kind 7, régulier, contenu « + », tag `e` = retour visé). */
export const REACTION_KIND = 7;
/** Tag `t` commun à tous les événements du système (le `v1` permet de casser le schéma plus tard). */
export const FEEDBACK_TAG = 'elysee-kart-feedback-v1';

/**
 * Preuve de travail NIP-13 (nombre de bits à zéro en tête de l'id). Mesuré le 2026-12-21 sur Mac Apple
 * Silicon avec le mineur de nostr-tools : 16 bits ≈ 0,4 s, 18 bits ≈ 1,9 s, 20 bits ≈ 10 s (moyennes,
 * distribution géométrique). 18 bits = « 1 à 3 s » demandé ; les lecteurs exigent la même valeur.
 */
export const FEEDBACK_POW = 18;
/** PoW d'un « +1 » (≈ 0,1 s : un clic ne doit pas attendre, mais une rafale de faux votes coûte). */
export const REACTION_POW = 14;

/** Limites de saisie. */
export const NICK_MIN = 2;
export const NICK_MAX = 20;
export const TEXT_MIN = 10;
export const TEXT_MAX = 500;
/** Taille maximale du contenu JSON d'un retour (texte + contexte), au-delà le lecteur ignore. */
export const CONTENT_MAX = 1600;
/** Limite locale ET côté lecteur : retours par clé et par jour UTC (les suivants sont ignorés). */
export const FEEDBACK_PER_DAY = 5;
/** Un retour daté de plus de 10 min dans le futur est ignoré (horloge truquée). */
export const FUTURE_SLACK_S = 600;
/** Similarité (trigrammes, Jaccard) à partir de laquelle deux textes sont regroupés comme doublons. */
export const DUP_SIMILARITY = 0.6;
/** Proposition sur le tableau final : au plus une course terminée sur N. */
export const RESULTS_PROMPT_EVERY = 5;

/**
 * Modération par le PO (« menu d'admin » de `feedback.html#admin`, docs/FEEDBACK.md § Sécurité de l'admin) :
 * chaque action est un événement Nostr signé par une clé d'admin, kind **1079** (régulier, NON
 * remplaçable : chaque action reste visible, rien ne s'écrase), tag `t = elysee-kart-mod-v1`, tag `e`
 * (retour visé) OU `p` (auteur visé), contenu `{ v:1, action:"hide"|"unhide", reason? }`. Une action
 * n'est appliquée que si sa signature est valide ET que son auteur figure dans `feedback/admins.json`.
 * Kind non attribué par les NIP au 2026-12-21.
 */
export const MOD_KIND = 1079;
export const MOD_TAG = 'elysee-kart-mod-v1';
/** Motif facultatif d'une action de modération (caractères). */
export const MOD_REASON_MAX = 200;
/** Stockage local de la clé d'admin (séparée de l'identité de joueur). */
export const ADMIN_STORAGE_KEY = 'elysee-kart.admin.v1';

/** Stockage local (identité + journal d'envoi). */
export const FEEDBACK_STORAGE_KEY = 'elysee-kart.feedback.v1';

/**
 * Données du PO (masquage, remerciements) et archive figée, lues à l'exécution depuis le dépôt public :
 * modifier `feedback/hidden.json` / `credits.json` / `admins.json` sur GitHub suffit, sans redéployer le site.
 */
export const FEEDBACK_RAW_BASE = 'https://raw.githubusercontent.com/antoinerep/elysee-kart/main/feedback/';

export const CATEGORIES = [
  { id: 'bug', label: t('fb.cat.bug'), icon: '🐞' },
  { id: 'idea', label: t('fb.cat.idea'), icon: '💡' },
  { id: 'track', label: t('fb.cat.track'), icon: '🛣️' },
  { id: 'balance', label: t('fb.cat.balance'), icon: '⚖️' },
  { id: 'other', label: t('fb.cat.other'), icon: '💬' },
] as const;
export type FeedbackCategory = (typeof CATEGORIES)[number]['id'];

export function categoryLabel(id: string): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? id;
}
