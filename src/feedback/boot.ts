/** Point d'entrée de feedback.html : la langue d'abord, la page ensuite (cf. `src/i18n/core.ts`). */
import { initLang } from '../i18n/load';

void initLang('feedback').then(() => import('./page'));
