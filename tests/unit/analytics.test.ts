/** Mesure d'audience (src/analytics) : consentement CNIL, Consent Mode v2, chargement différé de gtag.js. */
import { describe, expect, it } from 'vitest';
import { Analytics, type AnalyticsEnv, type ScriptLike } from '../../src/analytics/Analytics';
import { CONSENT_KEY, CONSENT_MAX_AGE_MS, GA_ID_FALLBACK, GA_ID_PATTERN, GTAG_SRC, GTM_SRC, MENU_VIEW_THROTTLE_MS, PRE_CONSENT_BUFFER, resolveMeasurementId } from '../../src/analytics/config';
import { analytics as appAnalytics, track } from '../../src/analytics';

const ID = 'G-TEST000000';

interface FakeEnv extends AnalyticsEnv {
  scripts: ScriptLike[];
  store: Map<string, string>;
  cookieWrites: string[];
  cookies: string;
  clock: { t: number };
}

function fakeEnv(stored?: Record<string, string>): FakeEnv {
  const store = new Map<string, string>(Object.entries(stored ?? {}));
  const scripts: ScriptLike[] = [];
  const cookieWrites: string[] = [];
  const clock = { t: Date.UTC(2026, 11, 20) };
  const env: FakeEnv = {
    scripts,
    store,
    cookieWrites,
    cookies: '',
    clock,
    win: {},
    doc: {
      get cookie() {
        return env.cookies;
      },
      set cookie(v: string) {
        cookieWrites.push(v);
      },
      createElement: () => ({ async: false, src: '', id: '' }),
      head: {
        appendChild: (n: never) => {
          scripts.push(n as ScriptLike);
          return n;
        },
      },
      getElementById: (id: string) => scripts.find((s) => s.id === id) ?? null,
    },
    storage: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => void store.set(k, v),
      removeItem: (k) => void store.delete(k),
    },
    hostname: 'antoinerep.github.io',
    now: () => clock.t,
  };
  return env;
}

/** Commandes gtag poussées dans le dataLayer (objets `arguments` → tableaux). */
function commands(env: FakeEnv): unknown[][] {
  return (env.win.dataLayer ?? []).map((a) => Array.from(a as ArrayLike<unknown>));
}

describe('analytics — configuration', () => {
  it('ID vide ou mal formé ⇒ inerte ; ?ga= accepté seulement si autorisé', () => {
    expect(resolveMeasurementId('', false, '')).toBe('');
    expect(resolveMeasurementId('', false, 'pas-un-id')).toBe('');
    expect(resolveMeasurementId('', false, 'G-ABC1234')).toBe('G-ABC1234');
    expect(resolveMeasurementId('?ga=G-TEST000000', false, '')).toBe('');
    expect(resolveMeasurementId('?ga=G-TEST000000', true, '')).toBe('G-TEST000000');
    expect(resolveMeasurementId('?ga=<script>', true, '')).toBe('');
    expect(resolveMeasurementId('', false, 'GTM-NMS9ZRCV')).toBe('GTM-NMS9ZRCV');
    expect(resolveMeasurementId('?ga=GTM-TEST000', true, 'GTM-NMS9ZRCV', true)).toBe('GTM-TEST000');
    // navigateur piloté / dev sans ?ga= : jamais mesuré
    expect(resolveMeasurementId('', true, 'GTM-NMS9ZRCV', true)).toBe('');
  });

  it('ID par défaut = conteneur GTM du site', () => {
    expect(GA_ID_FALLBACK).toBe('GTM-NMS9ZRCV');
    expect(GA_ID_PATTERN.test(GA_ID_FALLBACK)).toBe(true);
  });

  it('le singleton de l’application est inerte hors navigateur / sans ID', () => {
    expect(appAnalytics.enabled).toBe(false);
    expect(() => track('race_start', { mode: 'solo' })).not.toThrow();
    expect(appAnalytics.queued).toBe(0);
  });

  it('ID vide ⇒ aucun bandeau, aucune file, aucun script même après « accepter »', () => {
    const env = fakeEnv();
    const a = new Analytics('', env);
    expect(a.enabled).toBe(false);
    expect(a.needsChoice).toBe(false);
    a.track('race_start');
    a.setConsent('granted');
    expect(a.queued).toBe(0);
    expect(env.scripts).toHaveLength(0);
    expect(env.win.gtag).toBeUndefined();
    expect(env.store.size).toBe(0);
  });
});

describe('analytics — consentement', () => {
  it('avant le choix : aucun gtag, aucun dataLayer, aucun script ; événements en file', () => {
    const env = fakeEnv();
    const a = new Analytics(ID, env);
    expect(a.needsChoice).toBe(true);
    a.track('race_start', { mode: 'solo' });
    a.menuView('title');
    expect(env.win.gtag).toBeUndefined();
    expect(env.win.dataLayer).toBeUndefined();
    expect(env.scripts).toHaveLength(0);
    expect(env.cookieWrites).toHaveLength(0);
    expect(a.queued).toBe(2);
  });

  it('file plafonnée avant le choix', () => {
    const a = new Analytics(ID, fakeEnv());
    for (let i = 0; i < PRE_CONSENT_BUFFER + 10; i++) a.track('menu_view');
    expect(a.queued).toBe(PRE_CONSENT_BUFFER);
  });

  it('refus ⇒ aucun script, file vidée, plus rien envoyé ; choix mémorisé', () => {
    const env = fakeEnv();
    const a = new Analytics(ID, env);
    a.track('race_start');
    a.setConsent('denied');
    a.track('race_finish');
    expect(env.scripts).toHaveLength(0);
    expect(env.win.gtag).toBeUndefined();
    expect(a.queued).toBe(0);
    expect(a.sent).toBe(0);
    expect(JSON.parse(env.store.get(CONSENT_KEY)!).v).toBe('denied');
    expect(new Analytics(ID, env).needsChoice).toBe(false);
  });

  it('acceptation ⇒ Consent Mode v2 (default refusé, update analytics), config, file envoyée, script injecté une fois', () => {
    const env = fakeEnv();
    const a = new Analytics(ID, env);
    a.track('race_start', { mode: 'solo' });
    a.setConsent('granted');
    a.track('race_finish', { position: 1 });
    a.setConsent('granted');
    const cmds = commands(env);
    expect(cmds[0]).toEqual(['consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied', wait_for_update: 500 }]);
    expect(cmds[1]).toEqual(['consent', 'update', { analytics_storage: 'granted' }]);
    expect(cmds[2][0]).toBe('js');
    expect(cmds[3]).toEqual(['config', ID]);
    const events = cmds.filter((c) => c[0] === 'event').map((c) => c[1]);
    expect(events).toEqual(['race_start', 'race_finish']);
    // la pub n'est jamais accordée
    expect(cmds.some((c) => c[0] === 'consent' && JSON.stringify(c[2]).includes('"ad_storage":"granted"'))).toBe(false);
    expect(env.scripts).toHaveLength(1);
    expect(env.scripts[0].src).toBe(GTAG_SRC + ID);
    expect(env.scripts[0].async).toBe(true);
    expect(a.sent).toBe(2);
  });

  it('choix accepté mémorisé ⇒ gtag chargé au démarrage suivant, sans bandeau', () => {
    const env = fakeEnv();
    new Analytics(ID, env).setConsent('granted');
    const env2 = fakeEnv(Object.fromEntries(env.store));
    const b = new Analytics(ID, env2);
    expect(b.needsChoice).toBe(false);
    expect(env2.scripts).toHaveLength(1);
  });

  it('choix redemandé après 13 mois', () => {
    const env = fakeEnv();
    new Analytics(ID, env).setConsent('denied');
    env.clock.t += CONSENT_MAX_AGE_MS + 1000;
    const b = new Analytics(ID, env);
    expect(b.needsChoice).toBe(true);
    expect(env.store.has(CONSENT_KEY)).toBe(false);
  });

  it('retrait après acceptation ⇒ consent refusé, ga-disable, cookies _ga* supprimés', () => {
    const env = fakeEnv();
    const a = new Analytics(ID, env);
    a.setConsent('granted');
    env.cookies = '_ga=GA1.1.123; _ga_TEST000000=GS1.1; autre=1';
    a.setConsent('denied');
    const cmds = commands(env);
    expect(cmds[cmds.length - 1]).toEqual(['consent', 'update', { analytics_storage: 'denied' }]);
    expect(env.win[`ga-disable-${ID}`]).toBe(true);
    expect(env.cookieWrites.some((c) => c.startsWith('_ga=;') && c.includes('domain=.antoinerep.github.io'))).toBe(true);
    expect(env.cookieWrites.some((c) => c.startsWith('_ga_TEST000000=;'))).toBe(true);
    expect(env.cookieWrites.some((c) => c.startsWith('autre='))).toBe(false);
    const before = a.sent;
    a.track('race_start');
    expect(a.sent).toBe(before);
  });

  it('menu_view limité à un envoi par écran', () => {
    const env = fakeEnv();
    const a = new Analytics(ID, env);
    a.setConsent('granted');
    a.menuView('title');
    a.menuView('title');
    a.menuView('character');
    expect(a.sent).toBe(2);
    env.clock.t += MENU_VIEW_THROTTLE_MS + 1;
    a.menuView('title');
    expect(a.sent).toBe(3);
  });
});

describe('analytics — Google Tag Manager', () => {
  const GTM = 'GTM-TEST000';

  it('avant le choix / refus : rien dans le dataLayer, gtm.js jamais injecté', () => {
    const env = fakeEnv();
    const a = new Analytics(GTM, env);
    expect(a.kind).toBe('gtm');
    a.track('race_start', { mode: 'solo' });
    expect(env.win.dataLayer).toBeUndefined();
    a.setConsent('denied');
    expect(env.win.dataLayer).toBeUndefined();
    expect(env.scripts).toHaveLength(0);
  });

  it('acceptation : consent default refusé AVANT gtm.js, puis update accordé, événements ek_*', () => {
    const env = fakeEnv();
    let dlAtInject = -1;
    const append = env.doc.head.appendChild;
    env.doc.head.appendChild = (n: never) => {
      dlAtInject = env.win.dataLayer?.length ?? -1;
      return append(n);
    };
    const a = new Analytics(GTM, env);
    a.track('race_start', { track: 'paris', mode: 'solo' });
    a.setConsent('granted');
    a.track('race_quit', { mode: 'solo' });
    const dl = env.win.dataLayer!;
    expect(Array.from(dl[0] as ArrayLike<unknown>)).toEqual(['consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied', wait_for_update: 500 }]);
    expect((dl[1] as Record<string, unknown>).event).toBe('gtm.js');
    expect(dlAtInject).toBe(2); // script injecté après default + gtm.start, avant l'update
    expect(Array.from(dl[2] as ArrayLike<unknown>)).toEqual(['consent', 'update', { analytics_storage: 'granted' }]);
    expect(env.scripts).toHaveLength(1);
    expect(env.scripts[0].src).toBe(GTM_SRC + GTM);
    const evs = dl.filter((e) => typeof (e as { event?: string }).event === 'string' && (e as { event: string }).event.startsWith('ek_')) as Record<string, unknown>[];
    expect(evs.map((e) => e.event)).toEqual(['ek_race_start', 'ek_race_quit']);
    expect(evs[0]).toMatchObject({ ek_name: 'race_start', track: 'paris', mode: 'solo' });
    // pas de fuite de paramètres d'un événement à l'autre (modèle de données GTM fusionné)
    expect('track' in evs[1] && evs[1].track === undefined).toBe(true);
    expect(dl.some((e) => !Array.isArray(e) && typeof e === 'object' && e !== null && 'gtag' in e)).toBe(false);
    expect(a.sent).toBe(2);
  });

  it('retrait : consent update refusé, cookies _ga* supprimés', () => {
    const env = fakeEnv();
    const a = new Analytics(GTM, env);
    a.setConsent('granted');
    env.cookies = '_ga=GA1.1.1; _ga_ABC=GS1';
    a.setConsent('denied');
    const dl = env.win.dataLayer!;
    expect(Array.from(dl[dl.length - 1] as ArrayLike<unknown>)).toEqual(['consent', 'update', { analytics_storage: 'denied' }]);
    expect(env.cookieWrites.some((c) => c.startsWith('_ga_ABC=;'))).toBe(true);
  });
});
