/**
 * Fantômes persistants (localStorage `elysee-kart.ghosts.v1`, JSON versionné) : par circuit, le meilleur TOUR
 * et la meilleure COURSE (par nombre de tours) du contre-la-montre, encodés en base64 (`GhostData.encodeGhost`).
 * Fantôme > GHOST_MAX_STORED_CHARS → refusé. Quota plein → on ne garde que les meilleurs tours (courses retirées),
 * sinon on continue en mémoire. Contenu illisible → reset propre. Code hors boucle chaude.
 */
import { GHOST_MAX_STORED_CHARS } from '../physics/tuning';
import { decodeGhost, encodeGhost, type GhostData, type GhostKind } from './GhostData';
import type { StorageLike } from '../records/Records';

export const GHOSTS_STORAGE_KEY = 'elysee-kart.ghosts.v1';
const VERSION = 1;

interface StoredGhost {
  time: number;
  characterId: string;
  date: number;
  data: string;
}

interface GhostFile {
  version: number;
  ghosts: Record<string, StoredGhost>;
}

export function ghostKey(trackId: string, kind: GhostKind, laps = 1): string {
  return kind === 'lap' ? `${trackId}|lap` : `${trackId}|race|${laps}`;
}

function defaultStorage(): StorageLike | null {
  try {
    return (globalThis as { localStorage?: StorageLike }).localStorage ?? null;
  } catch {
    return null;
  }
}

function validStored(v: unknown): v is StoredGhost {
  if (!v || typeof v !== 'object') return false;
  const s = v as Record<string, unknown>;
  return typeof s.time === 'number' && s.time > 0 && Number.isFinite(s.time) && typeof s.characterId === 'string' && typeof s.data === 'string' && typeof s.date === 'number';
}

export interface GhostSubmitResult {
  /** Le fantôme a remplacé l'ancien (meilleur temps). */
  saved: boolean;
  /** Écrit sur le stockage (false = gardé en mémoire seulement : quota / stockage absent). */
  persisted: boolean;
  /** Temps de l'ancien fantôme (null si aucun). */
  previous: number | null;
}

export class GhostStore {
  private data: GhostFile = { version: VERSION, ghosts: {} };
  private readonly cache = new Map<string, GhostData>();
  private readonly storage: StorageLike | null;
  lastWriteFailed = false;
  /** Courses retirées pour faire de la place (quota plein) lors de la dernière écriture. */
  droppedRaces = false;

  constructor(storage: StorageLike | null = defaultStorage()) {
    this.storage = storage;
    this.load();
  }

  load(): void {
    this.cache.clear();
    let raw: string | null = null;
    try {
      raw = this.storage?.getItem(GHOSTS_STORAGE_KEY) ?? null;
    } catch {
      raw = null;
    }
    this.data = { version: VERSION, ghosts: {} };
    if (raw === null) return;
    try {
      const d = JSON.parse(raw) as { version?: unknown; ghosts?: unknown };
      if (d && d.version === VERSION && d.ghosts && typeof d.ghosts === 'object') {
        for (const [k, v] of Object.entries(d.ghosts as Record<string, unknown>)) if (validStored(v)) this.data.ghosts[k] = v;
        return;
      }
    } catch {
      /* reset */
    }
    try {
      this.storage?.removeItem(GHOSTS_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }

  /** Temps du fantôme stocké (sans décodage), null si aucun. */
  bestTime(trackId: string, kind: GhostKind, laps = 1): number | null {
    return this.data.ghosts[ghostKey(trackId, kind, laps)]?.time ?? null;
  }

  /** Fantôme décodé (mis en cache), null si absent ou illisible. */
  get(trackId: string, kind: GhostKind, laps = 1): GhostData | null {
    const key = ghostKey(trackId, kind, laps);
    const c = this.cache.get(key);
    if (c) return c;
    const s = this.data.ghosts[key];
    if (!s) return null;
    const g = decodeGhost(s.data);
    if (!g || g.trackId !== trackId) return null;
    this.cache.set(key, g);
    return g;
  }

  /** Enregistre `g` s'il bat le fantôme stocké du même circuit / type. */
  submit(g: GhostData): GhostSubmitResult {
    const key = ghostKey(g.trackId, g.kind, g.laps);
    const prev = this.data.ghosts[key];
    const previous = prev?.time ?? null;
    if (prev && prev.time <= g.time) return { saved: false, persisted: false, previous };
    const enc = encodeGhost(g);
    if (enc.length > GHOST_MAX_STORED_CHARS) return { saved: false, persisted: false, previous };
    this.data.ghosts[key] = { time: g.time, characterId: g.characterId, date: g.date, data: enc };
    this.cache.set(key, g);
    return { saved: true, persisted: this.save(), previous };
  }

  /** Écrit ; quota plein → retire les fantômes de course (garde les meilleurs tours) et réessaie. */
  save(): boolean {
    this.droppedRaces = false;
    if (this.write()) return true;
    let dropped = false;
    for (const k of Object.keys(this.data.ghosts)) {
      if (k.includes('|race|')) {
        delete this.data.ghosts[k];
        this.cache.delete(k);
        dropped = true;
      }
    }
    this.droppedRaces = dropped;
    return dropped ? this.write() : false;
  }

  private write(): boolean {
    try {
      if (!this.storage) throw new Error('no storage');
      this.storage.setItem(GHOSTS_STORAGE_KEY, JSON.stringify(this.data));
      this.lastWriteFailed = false;
      return true;
    } catch {
      this.lastWriteFailed = true;
      return false;
    }
  }

  clear(): void {
    this.data = { version: VERSION, ghosts: {} };
    this.cache.clear();
    try {
      this.storage?.removeItem(GHOSTS_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }

  /** Clés stockées (debug / tests). */
  keys(): string[] {
    return Object.keys(this.data.ghosts);
  }
}
