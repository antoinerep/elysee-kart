/**
 * Sauvegarde des Grands Prix (localStorage `elysee-kart.gp.v1`, JSON versionné) :
 * - meilleur résultat par coupe × difficulté (place finale, pilote, date) → trophée or / argent / bronze ;
 * - coupes terminées (déblocage du Tour d'Europe) ;
 * - coupe interrompue à reprendre (état sauvegardé avant chaque course).
 * Robustesse : JSON corrompu / version inconnue → reset propre ; stockage absent ou plein → mémoire seule.
 */
import type { Difficulty } from '../core/types';
import type { StorageLike } from '../records/Records';
import { CUPS } from './cups';
import { parseGpState, type GpState } from './GrandPrix';

export const GP_STORAGE_KEY = 'elysee-kart.gp.v1';
export const GP_STORE_VERSION = 1;

export interface GpBest {
  /** Place finale (1..8). */
  rank: number;
  points: number;
  characterId: string;
  date: number;
}

interface GpFile {
  version: number;
  best: Record<string, GpBest>;
  completed: string[];
  resume: GpState | null;
}

function defaultStorage(): StorageLike | null {
  try {
    return (globalThis as { localStorage?: StorageLike }).localStorage ?? null;
  } catch {
    return null;
  }
}

export function bestKey(cupId: string, difficulty: Difficulty | string): string {
  return `${cupId}|${difficulty}`;
}

function emptyFile(): GpFile {
  return { version: GP_STORE_VERSION, best: {}, completed: [], resume: null };
}

export class GpStore {
  private data: GpFile = emptyFile();
  private readonly storage: StorageLike | null;

  constructor(storage?: StorageLike | null) {
    this.storage = storage === undefined ? defaultStorage() : storage;
    this.load();
  }

  load(): void {
    this.data = emptyFile();
    let raw: string | null = null;
    try {
      raw = this.storage?.getItem(GP_STORAGE_KEY) ?? null;
    } catch {
      raw = null;
    }
    if (!raw) return;
    let v: unknown;
    try {
      v = JSON.parse(raw);
    } catch {
      return;
    }
    if (!v || typeof v !== 'object') return;
    const f = v as Record<string, unknown>;
    if (f.version !== GP_STORE_VERSION) return;
    if (f.best && typeof f.best === 'object') {
      for (const [k, e] of Object.entries(f.best as Record<string, unknown>)) {
        if (!e || typeof e !== 'object') continue;
        const b = e as Record<string, unknown>;
        if (typeof b.rank === 'number' && Number.isInteger(b.rank) && b.rank >= 1 && b.rank <= 8 && typeof b.characterId === 'string')
          this.data.best[k] = {
            rank: b.rank,
            points: typeof b.points === 'number' ? b.points : 0,
            characterId: b.characterId,
            date: typeof b.date === 'number' ? b.date : 0,
          };
      }
    }
    if (Array.isArray(f.completed)) this.data.completed = f.completed.filter((c): c is string => typeof c === 'string' && CUPS.some((x) => x.id === c));
    this.data.resume = parseGpState(f.resume);
  }

  private save(): void {
    try {
      this.storage?.setItem(GP_STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      /* quota plein / stockage indisponible : on garde la mémoire */
    }
  }

  best(cupId: string, difficulty: Difficulty | string): GpBest | null {
    return this.data.best[bestKey(cupId, difficulty)] ?? null;
  }

  get completed(): readonly string[] {
    return this.data.completed;
  }

  /** Fin de coupe : marque la coupe terminée et garde la meilleure place. Renvoie true si nouveau meilleur. */
  submit(cupId: string, difficulty: Difficulty | string, entry: GpBest): boolean {
    if (!this.data.completed.includes(cupId)) this.data.completed.push(cupId);
    const k = bestKey(cupId, difficulty);
    const prev = this.data.best[k];
    const better = !prev || entry.rank < prev.rank || (entry.rank === prev.rank && entry.points > prev.points);
    if (better) this.data.best[k] = { ...entry };
    this.save();
    return better;
  }

  get resume(): GpState | null {
    return this.data.resume;
  }

  setResume(s: GpState | null): void {
    this.data.resume = s ? (JSON.parse(JSON.stringify(s)) as GpState) : null;
    this.save();
  }

  clearAll(): void {
    this.data = emptyFile();
    try {
      this.storage?.removeItem(GP_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
}
