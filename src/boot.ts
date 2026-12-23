/** Point d'entrée du jeu : la langue d'abord, le jeu ensuite (cf. `src/i18n/core.ts`). */
import { initLang } from './i18n/load';

void initLang('game').then(() => import('./main'));
