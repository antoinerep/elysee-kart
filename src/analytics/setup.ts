/**
 * Branchement de la mesure d'audience dans l'application (appelé depuis main.ts) : bandeau de consentement
 * (menus uniquement), bouton « Cookies » (Options), `menu_view`, événements « en ligne »
 * (création / arrivée dans un salon), `mobile_session`. Rien n'est fait si aucun ID n'est configuré.
 */
import type { Game } from '../core/Game';
import type { LobbyUI } from '../net/LobbyUI';
import { analytics, track } from './index';
import { ConsentBanner } from './ConsentBanner';

/** Fréquence de vérification « en course / dans les menus » du bandeau (ms) — hors boucle de jeu. */
const BANNER_POLL_MS = 300;

export interface AnalyticsDebug {
  enabled: boolean;
  id: string;
  consent: string | null;
  bannerVisible: boolean;
  scriptLoaded: boolean;
  queued: number;
  sent: number;
}

export interface AnalyticsUi {
  /** À appeler une fois le salon en ligne chargé, avant de s'en servir. */
  watchLobby(lobby: LobbyUI): void;
  banner: ConsentBanner | null;
  debug(): AnalyticsDebug;
}

export function setupAnalytics(game: Game, opts: { mobile: boolean }): AnalyticsUi {
  const ui: AnalyticsUi = {
    banner: null,
    watchLobby: () => {},
    debug: () => ({
      enabled: analytics.enabled,
      id: analytics.id,
      consent: analytics.consent,
      bannerVisible: ui.banner?.visible ?? false,
      scriptLoaded: analytics.scriptLoaded,
      queued: analytics.queued,
      sent: analytics.sent,
    }),
  };
  if (!analytics.enabled) return ui;

  const banner = new ConsentBanner(analytics);
  ui.banner = banner;
  // « Cookies » : carte des Options (garde la classe `.ek-consent-link`).
  game.menus.setCookiesAction(() => banner.open());
  const inRace = (): boolean => game.mode === 'race';
  banner.setSuppressed(inRace());
  setInterval(() => banner.setSuppressed(inRace()), BANNER_POLL_MS);

  // Écrans de menu (titre, pilote, circuit…) et salon en ligne.
  const prevScreen = game.menus.onScreenChange;
  game.menus.onScreenChange = (s) => {
    prevScreen?.(s);
    if (s) analytics.menuView(s);
  };
  if (game.menus.screen) analytics.menuView(game.menus.screen);
  const prevOnline = game.menus.onOnline;
  game.menus.onOnline = () => {
    prevOnline?.();
    analytics.menuView('online');
  };

  // En ligne : salon créé / rejoint (via lien d'invitation, code saisi ou liste publique).
  let via: 'link' | 'code' | 'list' = 'code';
  document.addEventListener(
    'click',
    (e) => {
      const t = e.target as Element | null;
      if (t?.closest?.('[data-testid="net-public-join"]')) via = 'list';
    },
    true,
  );
  ui.watchLobby = (lobby) => {
    const create = lobby.create.bind(lobby);
    lobby.create = async () => {
      await create();
      if (lobby.session?.isHost) track('online_room_create');
    };
    const join = lobby.join.bind(lobby);
    lobby.join = async (raw: string) => {
      const how = via;
      via = 'code';
      const had = lobby.session;
      await join(raw);
      if (!had && lobby.session && !lobby.session.isHost) track('online_join', { via: how });
    };
    const joinFromUrl = lobby.joinFromUrl.bind(lobby);
    lobby.joinFromUrl = async () => {
      via = 'link';
      const ok = await joinFromUrl();
      if (!ok) via = 'code';
      return ok;
    };
  };

  if (opts.mobile) track('mobile_session');
  return ui;
}
