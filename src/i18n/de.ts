import type { Messages } from './core';
import backup from './de/backup';
import conjugaison from './de/conjugaison';
import feedback from './de/feedback';
import hud from './de/hud';
import keys from './de/keys';
import loading from './de/loading';
import menu from './de/menu';
import modes from './de/modes';
import relais from './de/relais';
import net from './de/net';
import options from './de/options';
import powers from './de/powers';
import settings from './de/settings';
import stats from './de/stats';
import workshop from './de/workshop';

export const de: Messages = {
  ...backup,
  ...conjugaison,
  ...feedback,
  ...hud,
  ...keys,
  ...loading,
  ...menu,
  ...modes,
  ...relais,
  ...net,
  ...options,
  ...powers,
  ...settings,
  ...stats,
  ...workshop,
};
