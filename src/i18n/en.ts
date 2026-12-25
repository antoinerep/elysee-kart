import type { Messages } from './core';
import backup from './en/backup';
import conjugaison from './en/conjugaison';
import feedback from './en/feedback';
import hud from './en/hud';
import keys from './en/keys';
import loading from './en/loading';
import menu from './en/menu';
import modes from './en/modes';
import relais from './en/relais';
import net from './en/net';
import options from './en/options';
import powers from './en/powers';
import settings from './en/settings';
import stats from './en/stats';
import workshop from './en/workshop';

export const en: Messages = {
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
