import type { Messages } from './core';
import conjugaison from './en/conjugaison';
import feedback from './en/feedback';
import hud from './en/hud';
import keys from './en/keys';
import menu from './en/menu';
import modes from './en/modes';
import relais from './en/relais';
import net from './en/net';
import options from './en/options';
import powers from './en/powers';
import settings from './en/settings';
import workshop from './en/workshop';

export const en: Messages = {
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
