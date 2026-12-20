/**
 * Mesure d'audience (Google Analytics 4, via Google Tag Manager) — configuration.
 * ID accepté : conteneur `GTM-XXXXXXX` (défaut) ou mesure GA4 directe `G-XXXXXXXXXX`. L'ID vient de la variable de build `VITE_GA_ID` (GitHub Actions : `vars.VITE_GA_ID`) ou, à défaut,
 * de `GA_ID_FALLBACK` ci-dessous. ID vide ⇒ module inerte (aucun bandeau, aucune requête). Voir docs/ANALYTICS.md.
 */

/** ID par défaut (conteneur Google Tag Manager du site) ; `VITE_GA_ID` le remplace. '' = désactivé. */
export const GA_ID_FALLBACK = 'GTM-NMS9ZRCV';

/** Format d'un ID : mesure GA4 (`G-…`) ou conteneur Tag Manager (`GTM-…`). */
export const GA_ID_PATTERN = /^(G-[A-Z0-9]{4,16}|GTM-[A-Z0-9]{4,12})$/;

function envId(): string {
  const v: unknown = import.meta.env?.VITE_GA_ID;
  return typeof v === 'string' ? v.trim() : '';
}

/** ID de mesure retenu au build ('' = analytics désactivé). */
export const GA_MEASUREMENT_ID: string = envId() || GA_ID_FALLBACK;

/** Choix de consentement (localStorage) : `{ v: 'granted' | 'denied', t: date ms }`. */
export const CONSENT_KEY = 'elysee-kart.consent.v1';
/** Le choix est redemandé après 13 mois (recommandation CNIL). */
export const CONSENT_MAX_AGE_MS = 395 * 24 * 3600 * 1000;
/** Script gtag.js (ID `G-…`, chargé seulement après acceptation). */
export const GTAG_SRC = 'https://www.googletagmanager.com/gtag/js?id=';
/** Script Tag Manager (ID `GTM-…`, chargé seulement après acceptation). */
export const GTM_SRC = 'https://www.googletagmanager.com/gtm.js?id=';
/** GTM : préfixe des événements du jeu dans le dataLayer (`ek_race_start`…), déclencheur regex `^ek_`. */
export const EK_EVENT_PREFIX = 'ek_';
/** GTM : paramètres d'événement possibles (variables de couche de données à déclarer dans GTM). */
export const EK_PARAM_KEYS = ['track', 'variant', 'laps', 'difficulty', 'mode', 'character', 'position', 'time_s', 'players', 'via', 'screen', 'cup', 'won'] as const;
/** Événements émis avant le choix : gardés (au plus N) puis envoyés si accepté, jetés si refusé. */
export const PRE_CONSENT_BUFFER = 30;
/** `menu_view` : au plus un envoi par écran sur cette durée. */
export const MENU_VIEW_THROTTLE_MS = 30_000;
/** Paramètre d'URL de test (`?ga=G-TEST000000`), accepté seulement en dev ou sous automatisation (Playwright). */
export const GA_URL_PARAM = 'ga';

/**
 * ID effectif : `?ga=` (si `allowOverride` et format valide) sinon `base`. Un `base` mal formé ⇒ ''.
 * `automated` (navigateur piloté : Playwright, CI) sans `?ga=` ⇒ '' : les sessions automatisées ne sont jamais comptées.
 */
export function resolveMeasurementId(search: string, allowOverride: boolean, base: string = GA_MEASUREMENT_ID, automated = false): string {
  if (allowOverride) {
    const p = new URLSearchParams(search).get(GA_URL_PARAM);
    if (p && GA_ID_PATTERN.test(p)) return p;
  }
  if (automated) return '';
  return GA_ID_PATTERN.test(base) ? base : '';
}
