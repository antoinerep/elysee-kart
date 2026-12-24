/** Point d'entrée du jeu : la langue d'abord, le jeu ensuite (cf. `src/i18n/core.ts`). */
import { initLang } from './i18n/load';
import { lazy } from './core/chunks';

declare const __EK_VERSION__: string;
declare global {
  interface Window {
    /** Message « Recharger le jeu » de `index.html`. */
    __bootFailed?: () => void;
  }
}
// Version publiée, dans le fichier `main-*.js` que désigne la page.
document.documentElement.dataset.version = __EK_VERSION__;

void initLang('game')
  .then(() => lazy(() => import('./main')).load())
  .catch((err: unknown) => {
    window.__bootFailed?.();
    throw err;
  });
