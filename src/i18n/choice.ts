/** Choix de la langue : mémorisé, sinon `?lang=`, sinon navigateur (français pour `fr*`, anglais pour le reste). */
import { LANGS, getLang, type Lang } from './core';

export const LANG_KEY = 'elysee-kart.lang';

export function asLang(v: string | null | undefined): Lang | null {
  const s = (v ?? '').toLowerCase();
  return LANGS.find((l) => l === s) ?? null;
}

export function resolveLang(stored: string | null, search: string, browser: string): Lang {
  return asLang(stored) ?? asLang(new URLSearchParams(search).get('lang')) ?? (/^fr\b/i.test(browser) ? 'fr' : 'en');
}

function storedLang(): string | null {
  try {
    return globalThis.localStorage?.getItem(LANG_KEY) ?? null;
  } catch {
    return null;
  }
}

/** Langue à afficher au démarrage de la page. */
export function initialLang(): Lang {
  return resolveLang(storedLang(), globalThis.location?.search ?? '', globalThis.navigator?.language ?? '');
}

/** L'autre langue proposée (bouton du titre et des Options). */
export function otherLang(): Lang {
  return LANGS.find((l) => l !== getLang()) ?? 'fr';
}

/** Mémorise la langue et recharge la page : appelé depuis les menus seulement, jamais pendant une course. */
export function switchLang(l: Lang): void {
  if (l === getLang()) return;
  const url = new URL(location.href);
  try {
    localStorage.setItem(LANG_KEY, l);
    url.searchParams.delete('lang');
  } catch {
    // Stockage refusé (navigation privée) : le choix passe par l'adresse.
    url.searchParams.set('lang', l);
  }
  // Invitation déjà utilisée : le rechargement ne doit pas rouvrir le salon.
  url.searchParams.delete('room');
  url.hash = '';
  history.replaceState(null, '', url);
  location.reload();
}
