import type { Messages } from './core';
import conjugaison from './de/conjugaison';
import feedback from './de/feedback';
import hud from './de/hud';
import keys from './de/keys';
import menu from './de/menu';
import modes from './de/modes';
import relais from './de/relais';
import net from './de/net';
import options from './de/options';
import powers from './de/powers';
import settings from './de/settings';
import workshop from './de/workshop';

export const de: Messages = {
  ...conjugaison,
  ...feedback,
  ...hud,
  ...keys,
  ...menu,
  ...modes,
  ...relais,
  ...net,
  ...options,
  ...powers,
  ...settings,
  ...workshop,
};
