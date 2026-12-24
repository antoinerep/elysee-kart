/**
 * Mémoire de reprise d'un invité (docs/ONLINE.md § Reprise après rechargement) : de quoi retrouver sa place si la page
 * se recharge. La clé vient de l'hôte ; elle n'est connue que de lui et de ce poste.
 *
 * `sessionStorage` : propre à l'onglet, il survit au rechargement et à la page tuée faute de mémoire (l'onglet reste),
 * et un second onglet ne propose pas de prendre la place du premier. Seule exception, le jeu ajouté à l'écran d'accueil
 * d'un iPhone : fermée par le système, l'application repart avec un `sessionStorage` vide ; elle n'a qu'une fenêtre,
 * `localStorage` y est donc sans danger. Dans les deux cas, la mémoire expire NET_RESUME_MAX s après le dernier signe de vie.
 */
import { NET_RESUME_MAX } from '../physics/tuning';
import { normalizeRoomCode } from './roomCode';

export const RESUME_KEY = 'elysee-kart.net.resume';

export interface ResumeMemo {
  code: string;
  key: string;
  /** Identifiants de l'hôte : la clé n'est envoyée qu'à lui. */
  hosts: string[];
  /** Dernier signe de vie (ms, `Date.now()`). */
  at: number;
  name: string;
  char: string;
  duo: { name: string; char: string } | null;
  /** Ce poste roulait. */
  racing: boolean;
}

/** Clé secrète d'une place : 128 bits. */
export function newSeatKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, '0')).join('');
}

export function isSeatKey(v: unknown): v is string {
  return typeof v === 'string' && /^[0-9a-f]{32}$/.test(v);
}

function store(): Storage | null {
  try {
    const app = typeof navigator !== 'undefined' && (navigator as Navigator & { standalone?: boolean }).standalone === true;
    return app ? localStorage : sessionStorage;
  } catch {
    return null; // stockage interdit : pas de reprise
  }
}

export function saveMemo(m: ResumeMemo): void {
  try {
    store()?.setItem(RESUME_KEY, JSON.stringify(m));
  } catch {
    /* stockage plein ou interdit */
  }
}

export function clearMemo(): void {
  try {
    store()?.removeItem(RESUME_KEY);
  } catch {
    /* rien à effacer */
  }
}

/** Salon à reprendre, ou null ; une mémoire expirée ou illisible est effacée. */
export function loadMemo(now: number): ResumeMemo | null {
  let raw: string | null = null;
  try {
    raw = store()?.getItem(RESUME_KEY) ?? null;
  } catch {
    return null;
  }
  if (!raw) return null;
  const m = parseMemo(raw, now);
  if (!m) clearMemo();
  return m;
}

export function parseMemo(raw: string, now: number): ResumeMemo | null {
  try {
    const o = JSON.parse(raw) as Partial<Record<keyof ResumeMemo, unknown>> | null;
    if (!o || typeof o !== 'object') return null;
    const code = typeof o.code === 'string' ? normalizeRoomCode(o.code) : null;
    const age = typeof o.at === 'number' ? now - o.at : Infinity;
    if (!code || !isSeatKey(o.key) || !(age >= -1000 && age <= NET_RESUME_MAX * 1000)) return null;
    if (typeof o.name !== 'string' || typeof o.char !== 'string') return null;
    const hosts = Array.isArray(o.hosts) ? o.hosts.filter((h): h is string => typeof h === 'string' && h !== '') : [];
    if (hosts.length === 0) return null;
    const d = o.duo as { name?: unknown; char?: unknown } | null | undefined;
    const duo = d && typeof d.name === 'string' && typeof d.char === 'string' ? { name: d.name, char: d.char } : null;
    return { code, key: o.key, hosts, at: o.at as number, name: o.name, char: o.char, duo, racing: o.racing === true };
  } catch {
    return null;
  }
}
