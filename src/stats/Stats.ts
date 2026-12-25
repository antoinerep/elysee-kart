/**
 * « Mon palmarès » (DESIGN.md § 8.7) : statistiques du joueur principal, gardées sur l'appareil seulement.
 *
 * Une clé compacte et versionnée, sans date. Lecture tolérante : une valeur abîmée est ignorée ou ramenée dans ses bornes,
 * le reste est gardé. Stockage indisponible : le palmarès vit en mémoire. Écrit une fois par course (`RaceStats`).
 */
import { parseVariantTrackId } from '../track/variants/ids';
import type { StorageLike } from '../records/Records';

export const STATS_STORAGE_KEY = 'elysee-kart.stats.v1';
export const STATS_VERSION = 1;
/** Bornes : un nombre reste lisible, un fichier reste petit. */
export const STATS_MAX = 999_999;
export const STATS_MAX_GLIDE = 60;
export const STATS_MAX_IDS = 100;

const DRIVER_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const TRACK_KEY = /^[a-z0-9][a-z0-9-]{0,31}(?::[a-z0-9-]{1,31})?$/;

export interface StatsData {
  races: number;
  wins: number;
  podiums: number;
  /** Victoires de suite en cours, puis record. */
  streak: number;
  best: number;
  coins: number;
  tricks: number;
  falls: number;
  /** Plus long vol plané (s, au dixième). */
  glide: number;
  /** Pilote → courses terminées. */
  drivers: Record<string, number>;
  /** Circuit, variante comprise (`lyon`, `lyon:night`) → courses terminées. */
  tracks: Record<string, number>;
}

/** Une course terminée. */
export interface RaceSummary {
  characterId: string;
  trackId: string;
  place: number;
  coins: number;
  tricks: number;
  falls: number;
  glide: number;
}

export function emptyStats(): StatsData {
  return { races: 0, wins: 0, podiums: 0, streak: 0, best: 0, coins: 0, tricks: 0, falls: 0, glide: 0, drivers: {}, tracks: {} };
}

const count = (v: unknown): number => (typeof v === 'number' && v > 0 ? Math.min(STATS_MAX, Math.floor(v)) : 0);
const seconds = (v: unknown): number => (typeof v === 'number' && v > 0 ? Math.min(STATS_MAX_GLIDE, Math.round(v * 10) / 10) : 0);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Lit un palmarès de provenance inconnue ; null s'il est vide ou illisible. `onBad` : appelé à chaque valeur corrigée. */
export function readStats(v: unknown, onBad: () => void = () => undefined): StatsData | null {
  if (!isObj(v) || v.v !== STATS_VERSION) return onBad(), null;
  const checked = (raw: unknown, clean: number): number => {
    if (raw !== clean) onBad();
    return clean;
  };
  const upTo = (raw: unknown, max: number): number => checked(raw, Math.min(max, count(raw)));
  const ids = (raw: unknown, key: RegExp): Record<string, number> => {
    const out: Record<string, number> = {};
    if (!isObj(raw)) return onBad(), out;
    let n = 0;
    for (const [k, x] of Object.entries(raw)) {
      if (!key.test(k) || count(x) === 0 || n >= STATS_MAX_IDS) onBad();
      else {
        out[k] = checked(x, count(x));
        n++;
      }
    }
    return out;
  };
  const races = upTo(v.races, STATS_MAX);
  if (races === 0) return onBad(), null;
  const podiums = upTo(v.podiums, races);
  const wins = upTo(v.wins, podiums);
  const best = upTo(v.best, wins);
  return {
    races,
    wins,
    podiums,
    streak: upTo(v.streak, best),
    best,
    coins: upTo(v.coins, STATS_MAX),
    tricks: upTo(v.tricks, STATS_MAX),
    falls: upTo(v.falls, STATS_MAX),
    glide: checked(v.glide, seconds(v.glide)),
    drivers: ids(v.drivers, DRIVER_ID),
    tracks: ids(v.tracks, TRACK_KEY),
  };
}

export function parseStats(raw: string | null): StatsData | null {
  if (!raw) return null;
  try {
    return readStats(JSON.parse(raw));
  } catch {
    return null;
  }
}

export const statsToText = (d: StatsData): string => JSON.stringify({ v: STATS_VERSION, ...d });

function bump(map: Record<string, number>, id: string, key: RegExp): void {
  const known = Object.hasOwn(map, id);
  if (key.test(id) && (known || Object.keys(map).length < STATS_MAX_IDS)) map[id] = Math.min(STATS_MAX, (known ? map[id] : 0) + 1);
}

/** Ajoute une course terminée. */
export function addRace(d: StatsData, r: RaceSummary): void {
  const add = (a: number, b: number): number => Math.min(STATS_MAX, a + count(b));
  d.races = add(d.races, 1);
  if (r.place <= 3) d.podiums = add(d.podiums, 1);
  if (r.place === 1) {
    d.wins = add(d.wins, 1);
    d.streak = add(d.streak, 1);
    d.best = Math.max(d.best, d.streak);
  } else d.streak = 0;
  d.coins = add(d.coins, r.coins);
  d.tricks = add(d.tricks, r.tricks);
  d.falls = add(d.falls, r.falls);
  d.glide = Math.max(d.glide, seconds(r.glide));
  bump(d.drivers, r.characterId, DRIVER_ID);
  bump(d.tracks, r.trackId, TRACK_KEY);
}

/**
 * Fusion d'une sauvegarde : le plus grand de chaque nombre, jamais la somme (les mêmes courses peuvent être des deux côtés).
 * La série en cours est celle du palmarès qui compte le plus de courses.
 */
export function mergeStats(mine: StatsData | null, theirs: StatsData): StatsData {
  if (!mine) return theirs;
  const ids = (a: Record<string, number>, b: Record<string, number>): Record<string, number> => {
    const out = { ...a };
    for (const [k, n] of Object.entries(b)) {
      if (Object.hasOwn(out, k)) out[k] = Math.max(out[k], n);
      else if (Object.keys(out).length < STATS_MAX_IDS) out[k] = n;
    }
    return out;
  };
  const out = { ...mine, drivers: ids(mine.drivers, theirs.drivers), tracks: ids(mine.tracks, theirs.tracks) };
  for (const k of ['races', 'wins', 'podiums', 'best', 'coins', 'tricks', 'falls', 'glide'] as const) out[k] = Math.max(mine[k], theirs[k]);
  if (theirs.races > mine.races) out.streak = theirs.streak;
  return out;
}

/** Identifiant le plus compté parmi ceux que `ok` accepte (égalité : le premier utilisé). */
export function favourite(map: Readonly<Record<string, number>>, ok: (id: string) => boolean = () => true): { id: string; n: number } | null {
  let top: { id: string; n: number } | null = null;
  for (const [id, n] of Object.entries(map)) if ((!top || n > top.n) && ok(id)) top = { id, n };
  return top;
}

/** Courses par circuit, toutes variantes réunies. */
export function racesByTrack(tracks: Readonly<Record<string, number>>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(tracks)) {
    const id = parseVariantTrackId(k).trackId;
    out[id] = (Object.hasOwn(out, id) ? out[id] : 0) + n;
  }
  return out;
}

function browserStorage(): StorageLike | null {
  try {
    return (globalThis as { localStorage?: StorageLike }).localStorage ?? null;
  } catch {
    return null;
  }
}

export class StatsBook {
  data: StatsData = emptyStats();
  private readonly storage: StorageLike | null;
  /** Dernière écriture refusée : la mémoire fait foi. */
  private offline = false;

  constructor(storage: StorageLike | null = browserStorage()) {
    this.storage = storage;
    this.load();
  }

  get empty(): boolean {
    return this.data.races === 0;
  }

  /** Relit le stockage (autre onglet, import d'une sauvegarde). */
  load(): void {
    if (!this.storage || this.offline) return;
    try {
      this.data = parseStats(this.storage.getItem(STATS_STORAGE_KEY)) ?? emptyStats();
    } catch {
      /* stockage indisponible : on garde la mémoire */
    }
  }

  add(r: RaceSummary): void {
    this.load();
    addRace(this.data, r);
    try {
      this.storage?.setItem(STATS_STORAGE_KEY, statsToText(this.data));
      this.offline = false;
    } catch {
      this.offline = true;
    }
  }

  clear(): void {
    this.data = emptyStats();
    this.offline = false;
    try {
      this.storage?.removeItem(STATS_STORAGE_KEY);
    } catch {
      this.offline = true;
    }
  }
}
