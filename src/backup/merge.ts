/**
 * Import d'une sauvegarde par fusion : rien n'est effacé. Le plan est calculé sans rien écrire (aperçu), puis appliqué en
 * une fois ; en cas d'échec d'écriture, tout revient à l'état d'avant.
 */
import { CONJ_STORAGE_KEY } from '../conjugaison/store';
import { decodeCustomDriver, encodeCustomDriver, fromBase64Url, toBase64Url } from '../custom/codec';
import { CUSTOM_STORAGE_KEY, CUSTOM_STORAGE_VERSION, loadCustomDrivers } from '../custom/store';
import { cloneCustomDriver, newCustomId } from '../custom/model';
import type { CustomDriverData } from '../core/types';
import { GHOSTS_STORAGE_KEY } from '../ghost/GhostStore';
import { GP_STORAGE_KEY, GP_STORE_VERSION } from '../grandprix/GpStore';
import { CUSTOM_MAX_DRIVERS } from '../physics/tuning';
import { RECORDS_STORAGE_KEY, RECORDS_TOP, RECORDS_VERSION, parseRecords, type RecordEntry, type StorageLike } from '../records/Records';
import { STATS_STORAGE_KEY, mergeStats, parseStats, statsToText } from '../stats/Stats';
import { collectBackup, NAME_KEYS, parseJson, type BackupData } from './format';

export interface Count {
  /** Présents dans la sauvegarde. */
  total: number;
  /** Nouveaux ici, ou meilleurs que ceux d'ici. */
  better: number;
}

export interface MergePlan {
  writes: Map<string, string>;
  /** À part : trop lourds, ils peuvent ne pas tenir sans gêner le reste. */
  ghosts: string | null;
  summary: {
    records: Count;
    cups: Count;
    drivers: { total: number; added: number; noRoom: number };
    ghosts: Count;
    stats: Count;
    /** La sauvegarde contient des réglages, ou un pseudo différent de celui d'ici. */
    hasSettings: boolean;
  };
}

/** Valeurs d'avant l'import (`null` = clé absente). */
export type Snapshot = Map<string, string | null>;
export type ApplyResult = { ok: true; before: Snapshot; ghostsSkipped: boolean } | { ok: false };

/** Pseudo donné d'office par le salon : pas un choix du joueur. */
const DEFAULT_NAME = /^Député·e n°\d+$/;

/** Meilleurs temps des deux listes ; un même temps (même pilote, même date) ne compte qu'une fois et reste « assisté » s'il l'est quelque part. */
function mergeTimes(mine: readonly RecordEntry[], theirs: readonly RecordEntry[]): RecordEntry[] {
  const out = mine.map((e) => ({ ...e }));
  for (const e of theirs) {
    const same = out.find((o) => o.time === e.time && o.characterId === e.characterId && o.date === e.date);
    if (!same) out.push({ ...e });
    else if (e.assisted) same.assisted = true;
  }
  return out.sort((a, b) => a.time - b.time || a.date - b.date).slice(0, RECORDS_TOP);
}

const look = (d: CustomDriverData): string => JSON.stringify({ ...cloneCustomDriver(d), id: '' });

function mergeDrivers(mine: CustomDriverData[], codes: readonly string[]): { list: CustomDriverData[]; added: number; noRoom: number } {
  const list = [...mine];
  let added = 0;
  let noRoom = 0;
  for (const code of codes) {
    const bytes = fromBase64Url(code);
    const d = bytes && decodeCustomDriver(bytes);
    if (!d || list.some((o) => look(o) === look(d))) continue;
    if (list.length >= CUSTOM_MAX_DRIVERS) {
      noRoom++;
      continue;
    }
    while (list.some((o) => o.id === d.id)) d.id = newCustomId(); // modifié des deux côtés : les deux versions sont gardées
    list.push(d);
    added++;
  }
  return { list, added, noRoom };
}

/** Prépare la fusion de `inc` dans le stockage, sans rien écrire. `withSettings` : reprendre aussi réglages, langue et pseudo. */
export function planMerge(storage: StorageLike, inc: BackupData, withSettings: boolean): MergePlan {
  const mine = collectBackup(storage, false);
  const writes = new Map<string, string>();
  const object = (key: string): Record<string, unknown> => {
    const v = parseJson(storage.getItem(key));
    return typeof v === 'object' && v !== null && !Array.isArray(v) ? { ...v } : {};
  };

  // Records d'ici lus par le jeu lui-même : un contenu que l'export laisse de côté n'est pas perdu.
  const entries = parseRecords(storage.getItem(RECORDS_STORAGE_KEY))?.entries ?? {};
  const records: Count = { total: 0, better: 0 };
  let changed = false;
  for (const [k, theirs] of Object.entries(inc.records)) {
    records.total++;
    const own = entries[k] ?? [];
    if (own.length === 0 || theirs[0].time < own[0].time) records.better++;
    const merged = mergeTimes(own, theirs);
    if (JSON.stringify(merged) === JSON.stringify(own)) continue;
    entries[k] = merged;
    changed = true;
  }
  if (changed) writes.set(RECORDS_STORAGE_KEY, JSON.stringify({ version: RECORDS_VERSION, entries }));

  // Conjugaison : records et réglages partagent une clé.
  const conj = object(CONJ_STORAGE_KEY);
  const scores = { ...mine.conjugaison };
  changed = false;
  for (const [level, s] of Object.entries(inc.conjugaison)) {
    records.total++;
    const own = scores[level];
    if (own && s.pct <= own.pct && s.streak <= own.streak) continue;
    records.better++;
    scores[level] = { pct: Math.max(s.pct, own?.pct ?? 0), streak: Math.max(s.streak, own?.streak ?? 0) };
    changed = true;
  }
  if (changed) conj.records = scores;
  const conjSettings = withSettings ? inc.settings[CONJ_STORAGE_KEY] : undefined;
  if (conjSettings) Object.assign(conj, parseJson(conjSettings));
  if (changed || conjSettings) writes.set(CONJ_STORAGE_KEY, JSON.stringify(conj));

  // Coupes : meilleure place, puis meilleur total ; la coupe en cours ici n'est pas touchée.
  const gpFile = object(GP_STORAGE_KEY);
  const best = { ...mine.cups.best };
  const cups: Count = { total: 0, better: 0 };
  for (const [k, b] of Object.entries(inc.cups.best)) {
    cups.total++;
    const own = best[k];
    if (own && (own.rank < b.rank || (own.rank === b.rank && own.points >= b.points))) continue;
    cups.better++;
    best[k] = b;
  }
  const completed = [...new Set([...mine.cups.completed, ...inc.cups.completed])];
  if (cups.better > 0 || completed.length > mine.cups.completed.length)
    writes.set(GP_STORAGE_KEY, JSON.stringify({ version: GP_STORE_VERSION, best, completed, resume: gpFile.version === GP_STORE_VERSION ? (gpFile.resume ?? null) : null }));

  const drivers = mergeDrivers(loadCustomDrivers(storage), inc.drivers);
  if (drivers.added > 0) writes.set(CUSTOM_STORAGE_KEY, JSON.stringify({ version: CUSTOM_STORAGE_VERSION, drivers: drivers.list.map((d) => toBase64Url(encodeCustomDriver(d))) }));

  const stats: Count = { total: inc.stats ? 1 : 0, better: 0 };
  if (inc.stats) {
    const own = parseStats(storage.getItem(STATS_STORAGE_KEY));
    const { v: _v, ...theirs } = inc.stats;
    const merged = statsToText(mergeStats(own, theirs));
    if (!own || merged !== statsToText(own)) {
      stats.better = 1;
      writes.set(STATS_STORAGE_KEY, merged);
    }
  }

  // Pseudo : repris d'office s'il n'y en a pas ici, sinon avec les réglages.
  let otherName = false;
  for (const p of ['p1', 'p2'] as const) {
    const n = inc.names[p];
    const own = storage.getItem(NAME_KEYS[p])?.trim();
    if (!n || n === own) continue;
    const free = !own || DEFAULT_NAME.test(own);
    if (!free) otherName = true;
    if (free || withSettings) writes.set(NAME_KEYS[p], n);
  }
  if (withSettings) for (const [k, v] of Object.entries(inc.settings)) if (k !== CONJ_STORAGE_KEY) writes.set(k, v);

  const ghostCount: Count = { total: 0, better: 0 };
  const raw = object(GHOSTS_STORAGE_KEY);
  const ghosts = raw.version === 1 ? { ...(raw.ghosts as Record<string, { time: number }>) } : {};
  for (const [k, g] of Object.entries(inc.ghosts ?? {})) {
    ghostCount.total++;
    if ((ghosts[k]?.time ?? Infinity) <= g.time) continue;
    ghostCount.better++;
    ghosts[k] = g;
  }

  return {
    writes,
    ghosts: ghostCount.better > 0 ? JSON.stringify({ version: 1, ghosts }) : null,
    summary: {
      records,
      cups,
      drivers: { total: inc.drivers.length, added: drivers.added, noRoom: drivers.noRoom },
      ghosts: ghostCount,
      stats,
      hasSettings: otherName || Object.keys(inc.settings).length > 0,
    },
  };
}

/** Remet les valeurs d'avant. Les clés sont d'abord retirées : l'état d'avant tient donc toujours dans le stockage. */
export function restore(storage: StorageLike, before: Snapshot): void {
  for (const k of before.keys()) storage.removeItem(k);
  for (const [k, v] of before) if (v !== null) storage.setItem(k, v);
}

export function applyMerge(storage: StorageLike, plan: MergePlan): ApplyResult {
  const before: Snapshot = new Map();
  try {
    for (const [k, v] of plan.writes) {
      before.set(k, storage.getItem(k));
      storage.setItem(k, v);
    }
  } catch {
    restore(storage, before);
    return { ok: false };
  }
  if (plan.ghosts === null) return { ok: true, before, ghostsSkipped: false };
  const old = storage.getItem(GHOSTS_STORAGE_KEY);
  try {
    storage.setItem(GHOSTS_STORAGE_KEY, plan.ghosts);
    before.set(GHOSTS_STORAGE_KEY, old);
    return { ok: true, before, ghostsSkipped: false };
  } catch {
    return { ok: true, before, ghostsSkipped: true }; // un `setItem` refusé laisse l'ancienne valeur en place
  }
}
