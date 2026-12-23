/**
 * Mesure d'audience — point d'entrée. `analytics` est le singleton de l'application (inerte si aucun ID ou hors
 * navigateur) ; `track()` est sûr à appeler partout (hors boucle chaude) : no-op sans consentement.
 * Le bandeau (DOM) est créé par `setupConsentUi` depuis main.ts.
 */
import { Analytics, type AnalyticsEnv, type AnalyticsParams } from './Analytics';
import { resolveMeasurementId } from './config';

export { Analytics } from './Analytics';
export type { AnalyticsParams, ConsentChoice } from './Analytics';

export type PlayMode = 'solo' | 'split' | 'online' | 'gp' | 'timetrial' | 'battle' | 'teams' | 'relais' | 'conjugaison';

function browserEnv(): AnalyticsEnv | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  let storage: Storage | null = null;
  try {
    storage = window.localStorage;
  } catch {
    storage = null;
  }
  return {
    win: window as unknown as AnalyticsEnv['win'],
    doc: document as unknown as AnalyticsEnv['doc'],
    storage,
    hostname: location.hostname,
    now: () => Date.now(),
  };
}

function createAppAnalytics(): Analytics {
  const env = browserEnv();
  if (!env) return new Analytics('', null);
  // `?ga=G-…` / `?ga=GTM-…` (vérification) : seulement en dev ou sous automatisation (Playwright). Sans ce paramètre,
  // ni le serveur de dev ni un navigateur piloté ne sont mesurés (statistiques non polluées).
  const offline = !!import.meta.env?.DEV || navigator.webdriver === true;
  return new Analytics(resolveMeasurementId(location.search, offline, undefined, offline), env);
}

export const analytics: Analytics = createAppAnalytics();

/** Événement GA4 (aucune donnée personnelle). */
export function track(name: string, params?: AnalyticsParams): void {
  analytics.track(name, params);
}
