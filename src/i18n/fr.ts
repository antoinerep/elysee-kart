/**
 * Textes français (langue source : ses clés et paramètres font foi pour la compilation).
 * `hud.ts` (affichage en course, étape 2) est prêt mais pas encore branché : à ajouter ici, dans `en.ts` et `de.ts`.
 */
import feedback from './fr/feedback';
import keys from './fr/keys';
import menu from './fr/menu';
import modes from './fr/modes';
import net from './fr/net';
import options from './fr/options';
import powers from './fr/powers';
import settings from './fr/settings';
import workshop from './fr/workshop';

export const fr = {
  ...feedback,
  ...keys,
  ...menu,
  ...modes,
  ...net,
  ...options,
  ...powers,
  ...settings,
  ...workshop,
} as const;
