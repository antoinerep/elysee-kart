/** Dernière course lancée depuis les menus (localStorage), pour le bouton « Rejouer » du titre. */
import { relaisLaps } from '../core/relais';
import { CONJ_LEVELS } from '../conjugaison/verbs';
import { isFallMode } from '../core/fallMode';
import type { MenuSelection } from './Menus';

export const LAST_RACE_STORAGE_KEY = 'elysee-kart.last-race.v1';

export function saveLastRace(sel: MenuSelection): void {
  try {
    localStorage.setItem(LAST_RACE_STORAGE_KEY, JSON.stringify(sel));
  } catch {
    /* stockage indisponible */
  }
}

/** Contenu brut mémorisé (forme minimale vérifiée) ; `Menus` contrôle ensuite pilote, circuit et réglages. */
export function loadLastRace(): MenuSelection | null {
  try {
    return parseLastRace(localStorage.getItem(LAST_RACE_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function parseLastRace(raw: string | null): MenuSelection | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== 'object') return null;
  const s = v as Partial<MenuSelection>;
  if (typeof s.characterId !== 'string' || typeof s.trackId !== 'string' || typeof s.difficulty !== 'string') return null;
  if (typeof s.laps !== 'number' || (s.players !== 1 && s.players !== 2)) return null;
  if (s.players === 2 && (typeof s.characterId2 !== 'string' || s.characterId2 === s.characterId)) return null;
  if (s.mode === 'relais') {
    // Relais : deux pilotes même à un joueur, et un nombre de tours pair.
    if (typeof s.characterId2 !== 'string' || s.characterId2 === s.characterId) return null;
    s.laps = relaisLaps(s.laps);
  }
  if (s.mode === 'conjugaison' && (s.players !== 1 || !s.level || !CONJ_LEVELS.includes(s.level))) return null;
  if (s.mode === 'teams') {
    // Coalitions : un choix de camp illisible redevient « Peu importe ».
    if (s.team !== 'gauche' && s.team !== 'droite') s.team = 'auto';
    if (s.players === 2 && s.team2 !== 'gauche' && s.team2 !== 'droite') s.team2 = 'auto';
  }
  if (!isFallMode(s.fall)) delete s.fall;
  return s as MenuSelection;
}
