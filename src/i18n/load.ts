/** Charge et installe la langue de la page (avant tout module du jeu) ; adapte `<html lang>`, titre et description. */
import { getLang, setMessages, t, type Lang } from './core';
import { initialLang } from './choice';

/** `withContent` : aussi les dépêches et sous-titres (inutiles sur la page des retours). */
export async function loadLang(lang: Lang, withContent: boolean): Promise<void> {
  if (lang === 'en') {
    const [m, c] = await Promise.all([import('./en'), withContent ? import('./content/en') : null]);
    setMessages('en', m.en, c?.content ?? null);
  } else if (lang === 'de') {
    const [m, c] = await Promise.all([import('./de'), withContent ? import('./content/de') : null]);
    setMessages('de', m.de, c?.content ?? null);
  } else setMessages('fr');
}

export async function initLang(page: 'game' | 'feedback'): Promise<void> {
  const lang = initialLang();
  try {
    await loadLang(lang, page === 'game');
  } catch {
    // Morceau introuvable (hors ligne, déploiement en cours) : le jeu démarre en français.
    setMessages('fr');
  }
  document.documentElement.lang = getLang();
  document.title = page === 'game' ? t('page.title') : t('page.feedbackTitle');
  document.querySelector('meta[name="description"]')?.setAttribute('content', page === 'game' ? t('page.description') : t('page.feedbackDescription'));
}
