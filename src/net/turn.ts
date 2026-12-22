/**
 * Relais TURN de secours (docs/ONLINE.md § TURN) — sans serveur à nous.
 * La configuration vient des variables de build Vite (GitHub Actions → Variables) :
 *   - `VITE_TURN_URLS`        : URL(s) TURN séparées par des virgules (ex. `turn:relay.example:3478,turns:relay.example:443?transport=tcp`) ;
 *   - `VITE_TURN_USERNAME`    : identifiant statique ;
 *   - `VITE_TURN_CREDENTIAL`  : mot de passe statique ;
 *   - `VITE_TURN_API_URL`     : OU une URL publique renvoyant un tableau `RTCIceServer[]` (ex. API d'identifiants Metered
 *                               `https://<app>.metered.live/api/v1/turn/credentials?apiKey=<clé>`) ;
 *   - `VITE_TURN_MODE`        : `fallback` (défaut : TURN seulement après échec de la connexion directe) ou `always`.
 * Sans variable : aucun TURN (comportement historique). Le TURN saisi à la main (En ligne → Réseau avancé) reste prioritaire
 * et toujours actif.
 */
import { NET_TURN_FETCH_TIMEOUT } from '../physics/tuning';

export interface TurnConfig {
  urls: string[];
  username: string;
  credential: string;
  apiUrl: string;
  mode: 'fallback' | 'always';
}

type Env = Record<string, unknown>;

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** Lit la configuration TURN d'un objet d'environnement ; null si rien n'est configuré. */
export function parseTurnEnv(env: Env | undefined): TurnConfig | null {
  if (!env) return null;
  const urls = str(env.VITE_TURN_URLS)
    .split(/[\s,]+/)
    .map((u) => u.trim())
    .filter((u) => /^turns?:/i.test(u));
  const apiUrl = str(env.VITE_TURN_API_URL);
  const okApi = /^https:\/\//i.test(apiUrl) ? apiUrl : '';
  if (urls.length === 0 && !okApi) return null;
  return {
    urls,
    username: str(env.VITE_TURN_USERNAME),
    credential: str(env.VITE_TURN_CREDENTIAL),
    apiUrl: okApi,
    mode: str(env.VITE_TURN_MODE).toLowerCase() === 'always' ? 'always' : 'fallback',
  };
}

/** Configuration du build courant (null = pas de TURN par défaut). */
export function buildTurnConfig(): TurnConfig | null {
  try {
    return parseTurnEnv(import.meta.env as unknown as Env);
  } catch {
    return null;
  }
}

/** Serveurs statiques (URLs + identifiants) de la configuration. */
export function staticTurnServers(cfg: TurnConfig): RTCIceServer[] {
  if (cfg.urls.length === 0) return [];
  const s: RTCIceServer = { urls: cfg.urls.length === 1 ? cfg.urls[0] : cfg.urls.slice() };
  if (cfg.username) s.username = cfg.username;
  if (cfg.credential) s.credential = cfg.credential;
  return [s];
}

/** Valide une réponse d'API d'identifiants : ne garde que les entrées TURN/STUN bien formées. */
export function sanitizeIceList(data: unknown): RTCIceServer[] {
  const list = Array.isArray(data) ? data : data && typeof data === 'object' && Array.isArray((data as { iceServers?: unknown }).iceServers) ? (data as { iceServers: unknown[] }).iceServers : [];
  const out: RTCIceServer[] = [];
  for (const it of list.slice(0, 10)) {
    if (!it || typeof it !== 'object') continue;
    const o = it as { urls?: unknown; username?: unknown; credential?: unknown };
    const urls = (Array.isArray(o.urls) ? o.urls : [o.urls]).filter((u): u is string => typeof u === 'string' && /^(turns?|stuns?):/i.test(u));
    if (urls.length === 0) continue;
    const s: RTCIceServer = { urls: urls.length === 1 ? urls[0] : urls };
    if (typeof o.username === 'string') s.username = o.username;
    if (typeof o.credential === 'string') s.credential = o.credential;
    out.push(s);
  }
  return out;
}

/** Serveurs TURN de la configuration (API d'identifiants si fournie, sinon / en plus statiques). */
export async function resolveTurnServers(cfg: TurnConfig, fetchFn: typeof fetch = fetch): Promise<RTCIceServer[]> {
  const out = staticTurnServers(cfg);
  if (cfg.apiUrl) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => ctrl?.abort(), NET_TURN_FETCH_TIMEOUT * 1000);
    try {
      const res = await fetchFn(cfg.apiUrl, { signal: ctrl?.signal, cache: 'no-store' });
      if (res.ok) out.push(...sanitizeIceList(await res.json()));
    } catch {
      /* API injoignable : statiques seulement */
    } finally {
      clearTimeout(timer);
    }
  }
  return out;
}

export const TURN_BLOCKED_MSG = 'Votre réseau bloque la connexion directe : nouvel essai via un relais TURN…';
export const TURN_FAILED_MSG =
  'Votre réseau bloque la connexion directe, même via le relais. Essayez un autre réseau (partage de connexion, Wi-Fi maison).';
export const NO_TURN_MSG =
  'Votre réseau bloque la connexion directe. Essayez un autre réseau (partage de connexion, Wi-Fi maison) ou renseignez un serveur TURN (En ligne → Réseau avancé).';
/** Ni liaison directe, ni relais : dernier message, court. */
export const RELAY_FAILED_MSG =
  'Hôte injoignable, même par relais. Vérifiez le code et que l’hôte est toujours là, ou essayez un autre réseau (partage de connexion).';
