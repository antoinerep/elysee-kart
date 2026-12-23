/**
 * Réglages et records du mode Conjugaison (docs/mode-conjugaison.md §9.6 et §10), sous une clé à part : la course simple,
 * ses records et ses fantômes n'y touchent pas, et ce mode ne touche pas aux leurs. Seuls des nombres sont gardés.
 */
import type { Difficulty } from '../core/types';
import { CONJ_RECORD_MIN_QUESTIONS } from '../physics/tuning';
import { CONJ_DIFFICULTY } from './gates';
import { CONJ_LEVELS, type ConjLevel } from './verbs';

export const CONJ_STORAGE_KEY = 'elysee-kart.conjugaison';

const SPEEDS: readonly Difficulty[] = ['50cc', '100cc', '150cc', 'elysee'];
const LAPS: readonly number[] = [1, 3, 5];

export interface ConjRecord {
  /** Meilleur pourcentage de bonnes réponses, meilleure série : pas forcément dans la même course. */
  pct: number;
  streak: number;
}

export interface ConjSave {
  level: ConjLevel;
  difficulty: Difficulty;
  laps: number;
  /** Lire la question à voix haute. */
  read: boolean;
  /** Le mode d'emploi du premier départ a été montré. */
  seen: boolean;
  records: Partial<Record<ConjLevel, ConjRecord>>;
}

export function defaultConjSave(): ConjSave {
  return { level: 'ce2', difficulty: CONJ_DIFFICULTY.ce2, laps: 3, read: false, seen: false, records: {} };
}

const whole = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;

/** Lecture tolérante : ce qui est illisible reprend sa valeur de départ, le reste est gardé. */
export function parseConjSave(raw: string | null): ConjSave {
  const s = defaultConjSave();
  let v: unknown;
  try {
    v = JSON.parse(raw ?? '');
  } catch {
    return s;
  }
  if (!v || typeof v !== 'object') return s;
  const o = v as Partial<Record<keyof ConjSave, unknown>>;
  if (CONJ_LEVELS.includes(o.level as ConjLevel)) s.level = o.level as ConjLevel;
  s.difficulty = SPEEDS.includes(o.difficulty as Difficulty) ? (o.difficulty as Difficulty) : CONJ_DIFFICULTY[s.level];
  if (LAPS.includes(o.laps as number)) s.laps = o.laps as number;
  s.read = o.read === true;
  s.seen = o.seen === true;
  const r = o.records && typeof o.records === 'object' ? (o.records as Partial<Record<ConjLevel, Partial<ConjRecord> | null>>) : {};
  for (const l of CONJ_LEVELS) {
    const e = r[l];
    if (e && whole(e.pct, 100) && whole(e.streak, 999)) s.records[l] = { pct: e.pct, streak: e.streak };
  }
  return s;
}

export function loadConj(): ConjSave {
  try {
    return parseConjSave(localStorage.getItem(CONJ_STORAGE_KEY));
  } catch {
    return defaultConjSave();
  }
}

/** Change une partie des réglages, sans toucher au reste. */
export function updateConj(patch: Partial<ConjSave>): void {
  try {
    localStorage.setItem(CONJ_STORAGE_KEY, JSON.stringify({ ...loadConj(), ...patch }));
  } catch {
    /* stockage indisponible */
  }
}

/** Pourcentage de portiques réussis, sans arrondir à 100 s'il reste une faute. */
export function conjPercent(correct: number, total: number): number {
  return total > 0 ? Math.floor((100 * correct) / total) : 0;
}

/** Nouveau record, ou null. Une première course assez longue en pose un, sauf sans aucune bonne réponse. */
export function betterRecord(old: ConjRecord | undefined, correct: number, total: number, streak: number): ConjRecord | null {
  if (total < CONJ_RECORD_MIN_QUESTIONS || correct === 0) return null;
  const pct = conjPercent(correct, total);
  if (old && pct <= old.pct && streak <= old.streak) return null;
  return { pct: Math.max(pct, old?.pct ?? 0), streak: Math.max(streak, old?.streak ?? 0) };
}

/** Course terminée : enregistre le record du niveau s'il est battu. */
export function saveConjRecord(level: ConjLevel, correct: number, total: number, streak: number): boolean {
  const { records } = loadConj();
  const r = betterRecord(records[level], correct, total, streak);
  if (r) updateConj({ records: { ...records, [level]: r } });
  return r !== null;
}
