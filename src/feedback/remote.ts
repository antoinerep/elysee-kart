/**
 * Fichiers du PO lus à l'exécution depuis le dépôt public (`feedback/` sur la branche main) :
 * `hidden.json` (masquage), `credits.json` (remerciements), `admins.json` (clés d'admin de la modération), `archive.jsonl` (événements figés par le
 * workflow quotidien). Indisponibles ⇒ listes vides (la page reste utilisable avec les seuls relais).
 */
import { FEEDBACK_RAW_BASE } from './config';
import { parseAdmins, parseCredits, parseHidden, type Credit, type Moderation } from './model';

const FETCH_TIMEOUT_MS = 8000;

async function fetchText(url: string): Promise<string | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), FETCH_TIMEOUT_MS);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-cache' });
    return r.ok ? await r.text() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function fetchJson(url: string): Promise<unknown> {
  const s = await fetchText(url);
  if (s === null) return null;
  try {
    return JSON.parse(s) as unknown;
  } catch {
    return null;
  }
}

export async function loadHidden(base = FEEDBACK_RAW_BASE): Promise<Moderation> {
  return parseHidden(await fetchJson(`${base}hidden.json`));
}

/**
 * Clés d'admin (`admins.json`). `ok = false` si le fichier est injoignable ou illisible : aucune action
 * signée n'est alors appliquée (on ne fait jamais confiance par défaut).
 */
export async function loadAdmins(base = FEEDBACK_RAW_BASE): Promise<{ admins: Set<string>; ok: boolean }> {
  const raw = await fetchJson(`${base}admins.json`);
  return { admins: parseAdmins(raw), ok: !!raw && typeof raw === 'object' };
}

export async function loadCredits(base = FEEDBACK_RAW_BASE): Promise<Credit[]> {
  return parseCredits(await fetchJson(`${base}credits.json`));
}

/** Lignes JSON de l'archive (non vérifiées : le `FeedbackStore` vérifie chaque événement). */
export function parseJsonl(text: string): unknown[] {
  const out: unknown[] = [];
  for (const line of text.split('\n')) {
    const l = line.trim();
    if (!l) continue;
    try {
      out.push(JSON.parse(l) as unknown);
    } catch {
      /* ligne illisible ignorée */
    }
  }
  return out;
}

export async function loadArchive(base = FEEDBACK_RAW_BASE): Promise<unknown[] | null> {
  const s = await fetchText(`${base}archive.jsonl`);
  return s === null ? null : parseJsonl(s);
}
