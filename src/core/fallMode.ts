/** Réglage « En cas de chute » (docs/circuit-tres-dur.md §4.5) : défaut par cylindrée, choix du joueur mémorisé pour chacune. */
import type { Difficulty, FallMode } from './types';

export const FALL_STORAGE_KEY = 'elysee-kart.fall';
export const FALL_MODES: readonly FallMode[] = ['strict', 'soft'];

/** Doux en 50cc, la cylindrée des enfants ; strict ailleurs. */
export function defaultFallMode(d: Difficulty): FallMode {
  return d === '50cc' ? 'soft' : 'strict';
}

export const isFallMode = (v: unknown): v is FallMode => v === 'strict' || v === 'soft';

/** Choix par cylindrée, préfixés d'un « c » (les noms de champ d'une sauvegarde commencent par une lettre). */
function read(): Record<string, unknown> {
  try {
    const v = JSON.parse(localStorage.getItem(FALL_STORAGE_KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function loadFallMode(d: Difficulty): FallMode {
  const v = read()[`c${d}`];
  return isFallMode(v) ? v : defaultFallMode(d);
}

export function saveFallMode(d: Difficulty, m: FallMode): void {
  const all = read();
  const out: Record<string, FallMode> = {};
  for (const k of Object.keys(all)) if (isFallMode(all[k])) out[k] = all[k];
  out[`c${d}`] = m;
  try {
    localStorage.setItem(FALL_STORAGE_KEY, JSON.stringify(out));
  } catch {
    /* stockage indisponible */
  }
}
