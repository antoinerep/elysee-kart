/**
 * Mesure d'audience GA4 — via Google Tag Manager (ID `GTM-…`) ou gtag.js direct (ID `G-…`) — avec consentement
 * (CNIL / RGPD, Google Consent Mode v2).
 * GTM : à l'acceptation, consent `default` tout refusé poussé dans le dataLayer AVANT le chargement de gtm.js, puis
 * injection de gtm.js, puis consent `update` analytics accordé ; événements poussés sous la forme
 * `{ event: 'ek_<nom>', ek_name: '<nom>', ...params }` (une balise « Événement GA4 » sur le déclencheur regex `^ek_`).
 * - Avant le choix : rien n'est chargé, aucun cookie, aucun `gtag` ; les événements sont gardés en mémoire.
 * - Accepter : consent `default` tout refusé puis `update` analytics_storage accordé (pub toujours refusée),
 *   `config`, envoi de la file, injection unique de gtag.js.
 * - Refuser : file vidée, aucun script ; retrait après acceptation ⇒ consent `update` refusé, `ga-disable-<ID>`,
 *   suppression des cookies `_ga*`.
 * L'environnement (fenêtre, document, stockage, horloge) est injectable pour les tests unitaires.
 */
import { CONSENT_KEY, CONSENT_MAX_AGE_MS, EK_EVENT_PREFIX, EK_PARAM_KEYS, GTAG_SRC, GTM_SRC, MENU_VIEW_THROTTLE_MS, PRE_CONSENT_BUFFER } from './config';

export type ConsentChoice = 'granted' | 'denied';
export type AnalyticsParams = Record<string, string | number | boolean>;

/** Sous-ensemble de `Window` utilisé (stub en test). */
export interface AnalyticsWindow {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  [key: string]: unknown;
}
export interface ScriptLike {
  async: boolean;
  src: string;
  id: string;
}
/** Sous-ensemble de `Document` utilisé (stub en test). */
export interface AnalyticsDocument {
  cookie: string;
  createElement(tag: 'script'): ScriptLike;
  head: { appendChild(node: never): unknown };
  getElementById(id: string): unknown;
}
export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}
export interface AnalyticsEnv {
  win: AnalyticsWindow;
  doc: AnalyticsDocument;
  storage: StorageLike | null;
  hostname: string;
  now(): number;
}

export const GTAG_SCRIPT_ID = 'ek-gtag';

const DENIED_ALL = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' } as const;

interface StoredConsent {
  v: ConsentChoice;
  t: number;
}

export class Analytics {
  readonly id: string;
  /** 'gtm' (conteneur Tag Manager) ou 'gtag' (GA4 direct). */
  readonly kind: 'gtm' | 'gtag';
  private choice: ConsentChoice | null = null;
  private readonly pending: [string, AnalyticsParams | undefined][] = [];
  private configured = false;
  private scriptInjected = false;
  private readonly lastMenuView = new Map<string, number>();
  private readonly listeners: ((c: ConsentChoice | null) => void)[] = [];
  /** Nombre d'événements réellement transmis à gtag (debug / tests). */
  sent = 0;

  constructor(
    id: string,
    private readonly env: AnalyticsEnv | null,
  ) {
    this.id = env ? id : '';
    this.kind = this.id.startsWith('GTM-') ? 'gtm' : 'gtag';
    if (this.id) this.choice = this.readStored();
    if (this.choice === 'granted') this.grant();
  }

  /** ID présent : le bandeau et la mesure existent. */
  get enabled(): boolean {
    return this.id !== '';
  }
  /** Choix courant (null = pas encore choisi ou expiré). */
  get consent(): ConsentChoice | null {
    return this.choice;
  }
  /** Le bandeau doit être proposé (ID présent, aucun choix valide). */
  get needsChoice(): boolean {
    return this.enabled && this.choice === null;
  }
  get scriptLoaded(): boolean {
    return this.scriptInjected;
  }
  get queued(): number {
    return this.pending.length;
  }

  onChange(fn: (c: ConsentChoice | null) => void): void {
    this.listeners.push(fn);
  }

  /** Enregistre le choix de l'utilisateur (bandeau ou « Paramètres des cookies »). */
  setConsent(c: ConsentChoice): void {
    if (!this.enabled || !this.env) return;
    const prev = this.choice;
    this.choice = c;
    try {
      this.env.storage?.setItem(CONSENT_KEY, JSON.stringify({ v: c, t: this.env.now() } satisfies StoredConsent));
    } catch {
      /* stockage indisponible : choix valable pour la session */
    }
    if (c === 'granted') this.grant();
    else {
      this.pending.length = 0;
      if (prev === 'granted' || this.configured) this.revoke();
      else this.deleteGaCookies();
    }
    for (const fn of this.listeners) fn(c);
  }

  /**
   * Événement GA4 (snake_case, paramètres courts, aucune donnée personnelle). Avant le choix : mis en file ;
   * refusé / inerte : ignoré.
   */
  track(name: string, params?: AnalyticsParams): void {
    if (!this.enabled || this.choice === 'denied') return;
    if (this.choice === null) {
      if (this.pending.length < PRE_CONSENT_BUFFER) this.pending.push([name, params]);
      return;
    }
    this.send(name, params);
  }

  /** `menu_view` limité à un envoi par écran toutes les `MENU_VIEW_THROTTLE_MS`. */
  menuView(screen: string): void {
    if (!this.enabled || this.choice === 'denied' || !this.env) return;
    const now = this.env.now();
    const last = this.lastMenuView.get(screen);
    if (last !== undefined && now - last < MENU_VIEW_THROTTLE_MS) return;
    this.lastMenuView.set(screen, now);
    this.track('menu_view', { screen });
  }

  private readStored(): ConsentChoice | null {
    if (!this.env) return null;
    try {
      const raw = this.env.storage?.getItem(CONSENT_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw) as Partial<StoredConsent>;
      if ((s.v !== 'granted' && s.v !== 'denied') || typeof s.t !== 'number') return null;
      if (this.env.now() - s.t > CONSENT_MAX_AGE_MS) {
        this.env.storage?.removeItem(CONSENT_KEY);
        return null;
      }
      return s.v;
    } catch {
      return null;
    }
  }

  private gtag(...args: unknown[]): void {
    this.env?.win.gtag?.(...args);
  }

  private send(name: string, params: AnalyticsParams | undefined): void {
    if (!this.configured) return;
    if (this.kind === 'gtm') {
      // Clés connues remises à zéro : le modèle de données GTM fusionne les pushes (pas de fuite d'un événement à l'autre).
      const ev: Record<string, unknown> = { event: EK_EVENT_PREFIX + name, ek_name: name };
      for (const k of EK_PARAM_KEYS) ev[k] = undefined;
      if (params) Object.assign(ev, params);
      this.env?.win.dataLayer?.push(ev);
    } else this.gtag('event', name, params ?? {});
    this.sent++;
  }

  private grant(): void {
    const env = this.env;
    if (!env) return;
    const w = env.win;
    delete w[`ga-disable-${this.id}`];
    if (!this.configured) {
      const dl = (w.dataLayer = w.dataLayer ?? []);
      // gtag.js attend des objets `arguments` (pas des tableaux) dans le dataLayer.
      w.gtag ??= function gtag() {
        dl.push(arguments);
      };
      this.gtag('consent', 'default', { ...DENIED_ALL, wait_for_update: 500 });
      if (this.kind === 'gtm') {
        dl.push({ 'gtm.start': env.now(), event: 'gtm.js' });
        this.injectScript();
        this.gtag('consent', 'update', { analytics_storage: 'granted' });
      } else {
        this.gtag('consent', 'update', { analytics_storage: 'granted' });
        this.gtag('js', new Date());
        this.gtag('config', this.id);
      }
      this.configured = true;
    } else this.gtag('consent', 'update', { analytics_storage: 'granted' });
    for (const [n, p] of this.pending) this.send(n, p);
    this.pending.length = 0;
    this.injectScript();
  }

  private injectScript(): void {
    const env = this.env;
    if (!env || this.scriptInjected) return;
    this.scriptInjected = true;
    if (env.doc.getElementById(GTAG_SCRIPT_ID)) return;
    const s = env.doc.createElement('script');
    s.async = true;
    s.id = GTAG_SCRIPT_ID;
    s.src = (this.kind === 'gtm' ? GTM_SRC : GTAG_SRC) + encodeURIComponent(this.id);
    env.doc.head.appendChild(s as never);
  }

  /** Retrait du consentement : plus aucune collecte, cookies `_ga*` supprimés. */
  private revoke(): void {
    const env = this.env;
    if (!env) return;
    this.gtag('consent', 'update', { analytics_storage: 'denied' });
    env.win[`ga-disable-${this.id}`] = true;
    this.deleteGaCookies();
  }

  /** Supprime les cookies `_ga`, `_ga_<ID>`… du domaine courant et de ses domaines parents. */
  deleteGaCookies(): void {
    const env = this.env;
    if (!env) return;
    const names: string[] = [];
    for (const part of env.doc.cookie.split(';')) {
      const name = part.split('=')[0]?.trim() ?? '';
      if (name.startsWith('_ga') || name === '_gid' || name === '_gat') names.push(name);
    }
    if (names.length === 0) return;
    const labels = env.hostname.split('.');
    const domains = [''];
    for (let i = 0; i < labels.length - 1; i++) domains.push(`; domain=.${labels.slice(i).join('.')}`);
    for (const n of names) for (const d of domains) env.doc.cookie = `${n}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d}`;
  }
}
