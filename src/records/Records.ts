/**
 * Records persistants (localStorage `elysee-kart.records.v1`, JSON versionné) — par circuit × difficulté :
 * - meilleur tour (`lap`) ;
 * - meilleur temps total de course, par nombre de tours (`total`, 1 / 3 / 5…).
 * Chaque catégorie garde un top `RECORDS_TOP` (temps croissant ; à égalité, le plus ancien reste devant), avec
 * le pilote utilisé et la date.
 *
 * Robustesse : JSON corrompu, version inconnue ou forme inattendue → reset propre (entrées invalides ignorées
 * une à une) ; stockage absent ou quota plein → on continue en mémoire sans erreur.
 * Le choix de QUI compte (humains locaux, jamais les bots, pas de course abandonnée) est fait par
 * `RaceRecordSession` (src/records/RaceRecordSession.ts). Code hors boucle chaude.
 */
import type { Difficulty } from '../core/types';

export const RECORDS_STORAGE_KEY = 'elysee-kart.records.v1';
export const RECORDS_VERSION = 1;
/** Nombre d'entrées conservées par catégorie. */
export const RECORDS_TOP = 5;

export type RecordKind = 'lap' | 'total';

export interface RecordEntry {
  /** Temps (s). */
  time: number;
  /** Pilote utilisé (`CharacterDef.id`). */
  characterId: string;
  /** Date (ms depuis l'époque Unix). */
  date: number;
  /** Temps réalisé avec une aide à la conduite (accessibilité : direction / drift auto) — affiché « assisté ». */
  assisted?: true;
}

/** Sous-ensemble de `Storage` utilisé (injectable dans les tests). */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface RecordsFile {
  version: number;
  /** Clé de catégorie (cf. `categoryKey`) → top trié. */
  entries: Record<string, RecordEntry[]>;
}

/** Résultat d'une soumission. */
export interface SubmitResult {
  /** Rang obtenu dans le top (1 = record), 0 si hors top. */
  rank: number;
  /** Ancien record de la catégorie (s), null s'il n'y en avait pas. */
  previous: number | null;
}

/**
 * Variantes de circuit (ajout agent-track-artist, rétro-compatible) — identifiant de circuit à passer aux
 * méthodes du RecordBook : `lyon` pour la variante normale (clés existantes inchangées), `lyon:mirror`,
 * `lyon:night`… sinon (records séparés par variante). Même format que `variantTrackId` (src/track/registry.ts).
 */
export function recordTrackKey(trackId: string, variant?: string | null): string {
  return !variant || variant === 'normal' ? trackId : `${trackId}:${variant}`;
}

/** Clé de catégorie : `<circuit>|<difficulté>|lap` ou `<circuit>|<difficulté>|total|<tours>`. */
export function categoryKey(trackId: string, difficulty: Difficulty | string, kind: RecordKind, laps = 0): string {
  return kind === 'lap' ? `${trackId}|${difficulty}|lap` : `${trackId}|${difficulty}|total|${laps}`;
}

function defaultStorage(): StorageLike | null {
  try {
    const s = (globalThis as { localStorage?: StorageLike }).localStorage;
    return s ?? null;
  } catch {
    return null;
  }
}

function validEntry(e: unknown): e is RecordEntry {
  if (!e || typeof e !== 'object') return false;
  const r = e as Record<string, unknown>;
  return (
    typeof r.time === 'number' &&
    Number.isFinite(r.time) &&
    r.time > 0 &&
    typeof r.characterId === 'string' &&
    r.characterId.length > 0 &&
    r.characterId.length <= 64 &&
    typeof r.date === 'number' &&
    Number.isFinite(r.date)
  );
}

function sortTop(list: RecordEntry[]): RecordEntry[] {
  // Tri stable : à temps égal, l'ordre d'insertion (le plus ancien d'abord) est conservé.
  return list.sort((a, b) => a.time - b.time).slice(0, RECORDS_TOP);
}

/** Analyse un contenu stocké ; null si inexploitable (→ reset). */
export function parseRecords(raw: string | null): RecordsFile | null {
  if (raw === null) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const d = data as { version?: unknown; entries?: unknown };
  if (d.version !== RECORDS_VERSION || !d.entries || typeof d.entries !== 'object' || Array.isArray(d.entries)) return null;
  const out: RecordsFile = { version: RECORDS_VERSION, entries: {} };
  for (const [key, list] of Object.entries(d.entries as Record<string, unknown>)) {
    if (!Array.isArray(list) || key.length > 128) continue;
    const ok = list.filter(validEntry).map((e): RecordEntry => ({ time: e.time, characterId: e.characterId, date: e.date, ...(e.assisted === true ? { assisted: true as const } : {}) }));
    if (ok.length > 0) out.entries[key] = sortTop(ok);
  }
  return out;
}

export class RecordBook {
  private data: RecordsFile = { version: RECORDS_VERSION, entries: {} };
  private readonly storage: StorageLike | null;
  /** Dernière écriture échouée (quota plein / stockage indisponible) — debug. */
  lastWriteFailed = false;
  /** Le contenu stocké était illisible et a été réinitialisé au chargement. */
  resetOnLoad = false;

  constructor(storage: StorageLike | null = defaultStorage()) {
    this.storage = storage;
    this.load();
  }

  /** (Re)lit le stockage. JSON corrompu / version inconnue → reset propre. */
  load(): void {
    let raw: string | null = null;
    try {
      raw = this.storage?.getItem(RECORDS_STORAGE_KEY) ?? null;
    } catch {
      raw = null;
    }
    const parsed = parseRecords(raw);
    this.resetOnLoad = raw !== null && parsed === null;
    this.data = parsed ?? { version: RECORDS_VERSION, entries: {} };
    if (this.resetOnLoad) {
      try {
        this.storage?.removeItem(RECORDS_STORAGE_KEY);
      } catch {
        /* ignore */
      }
    }
  }

  /** Top trié d'une catégorie (copie). */
  top(trackId: string, difficulty: Difficulty | string, kind: RecordKind, laps = 0): RecordEntry[] {
    return (this.data.entries[categoryKey(trackId, difficulty, kind, laps)] ?? []).map((e) => ({ ...e }));
  }

  /** Meilleur tour (null si aucun). */
  bestLap(trackId: string, difficulty: Difficulty | string): RecordEntry | null {
    return this.data.entries[categoryKey(trackId, difficulty, 'lap')]?.[0] ?? null;
  }

  /** Meilleur temps total pour `laps` tours (null si aucun). */
  bestTotal(trackId: string, difficulty: Difficulty | string, laps: number): RecordEntry | null {
    return this.data.entries[categoryKey(trackId, difficulty, 'total', laps)]?.[0] ?? null;
  }

  /** Nombre de tours pour lesquels un temps total existe (circuit × difficulté), triés. */
  totalLapCounts(trackId: string, difficulty: Difficulty | string): number[] {
    const prefix = `${trackId}|${difficulty}|total|`;
    const out: number[] = [];
    for (const k of Object.keys(this.data.entries)) if (k.startsWith(prefix)) out.push(Number(k.slice(prefix.length)));
    return out.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  }

  /** Aucun record enregistré ? */
  get empty(): boolean {
    return Object.keys(this.data.entries).length === 0;
  }

  /**
   * Insère un temps. `persist` = false : calcul seulement (aucune écriture).
   * Les temps invalides (≤ 0, NaN, ∞) sont refusés (rang 0).
   */
  submit(
    trackId: string,
    difficulty: Difficulty | string,
    kind: RecordKind,
    laps: number,
    time: number,
    characterId: string,
    date = Date.now(),
    persist = true,
    assisted = false,
  ): SubmitResult {
    const key = categoryKey(trackId, difficulty, kind, laps);
    const list = this.data.entries[key] ?? [];
    const previous = list.length > 0 ? list[0].time : null;
    if (!Number.isFinite(time) || time <= 0 || !characterId) return { rank: 0, previous };
    let idx = list.length;
    for (let i = 0; i < list.length; i++) {
      if (time < list[i].time) {
        idx = i;
        break;
      }
    }
    if (idx >= RECORDS_TOP) return { rank: 0, previous };
    const next = list.slice();
    next.splice(idx, 0, assisted ? { time, characterId, date, assisted: true } : { time, characterId, date });
    this.data.entries[key] = next.slice(0, RECORDS_TOP);
    if (persist) this.save();
    return { rank: idx + 1, previous };
  }

  /** Écrit le fichier ; quota plein / stockage absent → ignoré (records gardés en mémoire). */
  save(): void {
    try {
      if (!this.storage) throw new Error('no storage');
      this.storage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(this.data));
      this.lastWriteFailed = false;
    } catch {
      this.lastWriteFailed = true;
    }
  }

  /** Efface tous les records (mémoire + stockage). */
  clear(): void {
    this.data = { version: RECORDS_VERSION, entries: {} };
    try {
      this.storage?.removeItem(RECORDS_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }

  /** Copie brute (debug / tests e2e). */
  snapshot(): Record<string, RecordEntry[]> {
    return JSON.parse(JSON.stringify(this.data.entries)) as Record<string, RecordEntry[]>;
  }
}
