/** Textes allemands. `de/hud.ts` (affichage en course) est prêt mais pas branché, comme `fr/hud.ts` : l'ajouter ici en même temps que dans `fr.ts`. */
import type { Messages } from './core';
import feedback from './de/feedback';
import keys from './de/keys';
import menu from './de/menu';
import modes from './de/modes';
import net from './de/net';
import options from './de/options';
import powers from './de/powers';
import settings from './de/settings';
import workshop from './de/workshop';

export const de: Messages = {
  ...feedback,
  ...keys,
  ...menu,
  ...modes,
  ...net,
  ...options,
  ...powers,
  ...settings,
  ...workshop,
};
