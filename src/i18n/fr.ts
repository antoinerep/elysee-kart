/**
 * Textes français (langue source : ses clés et paramètres font foi pour la compilation).
 */
import backup from './fr/backup';
import conjugaison from './fr/conjugaison';
import feedback from './fr/feedback';
import hud from './fr/hud';
import keys from './fr/keys';
import loading from './fr/loading';
import menu from './fr/menu';
import modes from './fr/modes';
import relais from './fr/relais';
import net from './fr/net';
import options from './fr/options';
import powers from './fr/powers';
import settings from './fr/settings';
import stats from './fr/stats';
import workshop from './fr/workshop';

export const fr = {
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
} as const;
