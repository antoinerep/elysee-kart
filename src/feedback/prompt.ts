/**
 * Proposition discrète « Un avis sur le jeu ? » sur le tableau final : au plus une course terminée sur
 * RESULTS_PROMPT_EVERY, jamais si la limite d'envoi du jour est déjà atteinte. Module léger (sans
 * nostr-tools) : chargé avec le jeu, le reste du système de retours est chargé à la demande.
 */
import { FEEDBACK_PER_DAY, FEEDBACK_STORAGE_KEY, RESULTS_PROMPT_EVERY } from './config';
import type { KeyValueStore } from './identity';

export const PROMPT_STORAGE_KEY = 'elysee-kart.feedback.prompt';

function sentToday(store: KeyValueStore, nowSec: number): number {
  try {
    const raw = JSON.parse(store.getItem(FEEDBACK_STORAGE_KEY) ?? 'null') as { sent?: { at?: unknown }[] } | null;
    const day = Math.floor(nowSec / 86400);
    return (raw?.sent ?? []).filter((e) => typeof e?.at === 'number' && Math.floor(e.at / 86400) === day).length;
  } catch {
    return 0;
  }
}

/** Une course vient de se terminer : vrai s'il faut afficher la proposition (et la compte comme affichée). */
export function noteRaceFinished(store: KeyValueStore, nowSec: number): boolean {
  let races = 0;
  let shownAt = 0;
  try {
    const raw = JSON.parse(store.getItem(PROMPT_STORAGE_KEY) ?? 'null') as { races?: unknown; shownAt?: unknown } | null;
    if (typeof raw?.races === 'number') races = raw.races;
    if (typeof raw?.shownAt === 'number') shownAt = raw.shownAt;
  } catch {
    /* fichier illisible : on repart de zéro */
  }
  races++;
  const show = races - shownAt >= RESULTS_PROMPT_EVERY && sentToday(store, nowSec) < FEEDBACK_PER_DAY;
  if (show) shownAt = races;
  try {
    store.setItem(PROMPT_STORAGE_KEY, JSON.stringify({ races, shownAt }));
  } catch {
    /* stockage indisponible */
  }
  return show;
}
