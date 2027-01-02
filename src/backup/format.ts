/**
 * Sauvegarde du joueur (DESIGN.md § 8.6) : contenu, format versionné, lecture stricte.
 *
 * Fichier JSON : `{ format, version, createdAt, sum, data }`, `sum` = CRC-32 de `JSON.stringify(data)`.
 * Un champ inconnu de `data` est ignoré ; un champ connu mais invalide fait refuser le fichier entier.
 * Évolution : ajouter un champ facultatif ne change pas `version` ; tout autre changement l'incrémente et garde ici
 * la lecture des versions précédentes.
 *
 * Seules les clés lues ci-dessous sortent de l'appareil. `EXCLUDED_KEYS` nomme toutes les autres : une nouvelle clé de
 * stockage doit être classée dans l'une des deux listes (vérifié par `tests/unit/backup.test.ts`).
 */
import { CONJ_STORAGE_KEY } from '../conjugaison/store';
import { decodeCustomDriver, encodeCustomDriver, fromBase64Url, toBase64Url } from '../custom/codec';
import { loadCustomDrivers } from '../custom/store';
import { decodeGhost } from '../ghost/GhostData';
import { GHOSTS_STORAGE_KEY, ghostKey } from '../ghost/GhostStore';
import { GP_STORAGE_KEY, type GpBest } from '../grandprix/GpStore';
import { GHOST_MAX_STORED_CHARS } from '../physics/tuning';
import { RECORDS_STORAGE_KEY, RECORDS_TOP, type RecordEntry, type StorageLike } from '../records/Records';
import { STATS_STORAGE_KEY, STATS_VERSION, readStats, type StatsData } from '../stats/Stats';

export const BACKUP_FORMAT = 'elysee-kart-sauvegarde';
export const BACKUP_VERSION = 1;
/** Taille maximale d'un fichier lu (octets ou caractères) : au-delà de ce que le stockage d'un navigateur peut contenir. */
export const BACKUP_MAX_CHARS = 6_000_000;
const MAX_CATEGORIES = 3000;
const MAX_CUPS = 100;
const MAX_DRIVERS = 64;
const MAX_LEVELS = 20;
const MAX_GHOSTS = 300;
const MAX_SETTING_CHARS = 4000;
/** Bornes d'un temps (s) et d'une date (ms) plausibles. */
const TIME_MIN = 3;
const TIME_MAX = 86_400;
const DATE_MAX = Date.UTC(2100, 0, 1);
/** Position la plus lointaine d'un fantôme (m). */
const GHOST_MAX_COORD = 20_000;

export const NAME_KEYS = { p1: 'elysee-kart.net.name', p2: 'elysee-kart.net.name2' } as const;

/** Réglages emportés, tels qu'ils sont stockés. `CONJ_STORAGE_KEY` : sans ses records ni son mode d'emploi. */
export const SETTING_KEYS: readonly string[] = [
  'elysee-kart.lang',
  'elysee-kart.audio',
  'elysee-kart.voice',
  'elysee-kart.keys.v1',
  'elysee-kart.touch',
  'elysee-kart.a11y.v1',
  'elysee-kart.beginner.v1', // réglages à rendre quand « Aides débutant » s'éteint : va avec les deux clés ci-dessus
  'elysee-kart.graphics',
  'elysee-kart.fpsCap',
  'elysee-kart.eco',
  'elysee-kart.hudMessages',
  'elysee-kart.newsTicker.v1',
  'elysee-kart.splitLayout',
  'elysee-kart.recordGhost',
  'elysee-kart.difficulty',
  'elysee-kart.laps',
  'elysee-kart.relais-laps',
  'elysee-kart.variants',
  'elysee-kart.fall',
  'elysee-kart.net.emotes',
  'elysee-kart.driver-sort',
  CONJ_STORAGE_KEY,
];

/** Jamais exporté ni écrit par un import. */
export const EXCLUDED_KEYS: readonly string[] = [
  'elysee-kart.net.resume', // jeton secret de reprise d'une course en ligne, valable une minute
  'elysee-kart.feedback.v1', // clé d'identité des retours : export à part
  'elysee-kart.admin.v1',
  'elysee-kart.consent.v1',
  'elysee-kart.feedback.prompt',
  'elysee-kart.net.reports', // accord à l'envoi du bilan technique : propre à l'appareil, jamais transporté
  'elysee-kart.net.ice', // peut contenir un identifiant de serveur TURN
  'elysee-kart.net.public',
  'elysee-kart.net.char',
  'elysee-kart.net.char2',
  // Mémoire propre à l'appareil : astuces déjà vues, dernière course, surveillance des arrêts.
  'elysee-kart.run',
  'elysee-kart.last-race.v1',
  'elysee-kart.last-drivers',
  'elysee-kart.shortcuts',
  'elysee-kart.seenPowers',
  'elysee-kart.glideHint',
  'elysee-kart.startBoost',
  'elysee-kart.tutorial.v1',
  'elysee-kart.a2hs-dismissed',
  'elysee-kart.silent-tip',
];

export interface ConjScore {
  pct: number;
  streak: number;
}

export interface GhostEntry {
  time: number;
  characterId: string;
  date: number;
  data: string;
}

export interface BackupData {
  /** Clé de catégorie (`Records.categoryKey`) → meilleurs temps triés. */
  records: Record<string, RecordEntry[]>;
  cups: { best: Record<string, GpBest>; completed: string[] };
  /** Pilotes de l'Atelier (`encodeCustomDriver`, base64url). */
  drivers: string[];
  conjugaison: Record<string, ConjScore>;
  names: { p1?: string; p2?: string };
  settings: Record<string, string>;
  /** « Mon palmarès » ; absent s'il est vide. */
  stats?: StatsData & { v: number };
  /** Absent du code à copier. */
  ghosts?: Record<string, GhostEntry>;
}

export type BackupError = 'size' | 'format' | 'version' | 'damaged' | 'invalid' | 'empty';
export type ParseResult = { ok: true; data: BackupData; createdAt: number } | { ok: false; error: BackupError };

// ───────────────────────────── Lecture d'une valeur : propre, ou null ─────────────────────────────

const TRACK = '[a-z0-9][a-z0-9-]{0,31}(?::[a-z0-9-]{1,31})?';
const LAPS = '[1-9]\\d?';
const RECORD_KEY = new RegExp(`^${TRACK}\\|[a-z0-9]{1,16}\\|(?:lap|total\\|${LAPS})$`);
const GHOST_KEY = new RegExp(`^${TRACK}\\|(?:lap|race\\|${LAPS})$`);
const CUP_KEY = /^[a-z0-9-]{1,32}\|[a-z0-9]{1,16}$/;
const CUP_ID = /^[a-z0-9-]{1,32}$/;
const LEVEL = /^[a-z0-9]{2,8}$/;
/** Affiché tel quel dans une page quand le pilote est inconnu : aucun signe autre que lettres, chiffres et tirets. */
const CHARACTER_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** Pseudo : ni balise, ni caractère de contrôle ou d'inversion du sens de lecture. */
const NAME = /^[^\p{Cc}<>\u2028\u2029\u202a-\u202e\u2066-\u2069]{1,24}$/u;
const WORD = /^[\w.:-]{1,32}$/;
const FIELD = /^[A-Za-z][\w.:-]{0,31}$/;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const within = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && v >= min && v <= max;
const isInt = (v: unknown, min: number, max: number): v is number => within(v, min, max) && Number.isInteger(v);
const isId = (v: unknown): v is string => typeof v === 'string' && CHARACTER_ID.test(v);

function cleanRecord(v: unknown): RecordEntry | null {
  if (!isObj(v) || !within(v.time, TIME_MIN, TIME_MAX) || !isId(v.characterId) || !within(v.date, 0, DATE_MAX)) return null;
  if (v.assisted !== undefined && typeof v.assisted !== 'boolean') return null;
  return { time: v.time, characterId: v.characterId, date: v.date, ...(v.assisted ? { assisted: true as const } : {}) };
}

function cleanBest(v: unknown): GpBest | null {
  if (!isObj(v) || !isInt(v.rank, 1, 8) || !within(v.points, 0, 10_000) || !isId(v.characterId) || !within(v.date, 0, DATE_MAX)) return null;
  return { rank: v.rank, points: v.points, characterId: v.characterId, date: v.date };
}

function cleanDriver(v: unknown): string | null {
  const bytes = typeof v === 'string' && v.length <= 200 ? fromBase64Url(v) : null;
  const d = bytes && decodeCustomDriver(bytes);
  return d ? toBase64Url(encodeCustomDriver(d)) : null;
}

function cleanScore(v: unknown): ConjScore | null {
  return isObj(v) && isInt(v.pct, 0, 100) && isInt(v.streak, 0, 999) ? { pct: v.pct, streak: v.streak } : null;
}

function cleanGhost(key: string, v: unknown): GhostEntry | null {
  if (!isObj(v) || !within(v.time, TIME_MIN, TIME_MAX) || !isId(v.characterId) || !within(v.date, 0, DATE_MAX)) return null;
  if (typeof v.data !== 'string' || v.data.length > GHOST_MAX_STORED_CHARS) return null;
  const g = decodeGhost(v.data);
  if (!g || ghostKey(g.trackId, g.kind, g.laps) !== key || g.characterId !== v.characterId || Math.abs(g.time - v.time) > 0.002) return null;
  for (let i = 0; i < g.count; i++) {
    if (Math.max(Math.abs(g.x[i]), Math.abs(g.y[i]), Math.abs(g.z[i])) > GHOST_MAX_COORD || Math.max(Math.abs(g.ux[i]), Math.abs(g.uz[i])) > 1.01) return null;
  }
  return { time: v.time, characterId: v.characterId, date: v.date, data: v.data };
}

const cleanName = (v: unknown): string | null => (typeof v === 'string' && NAME.test(v.trim()) ? v.trim() : null);

/** Objet de réglages : booléens, nombres et mots courts seulement, donc aucun texte libre. */
function plain(v: unknown, depth: number): boolean {
  if (v === null || typeof v === 'boolean') return true;
  if (typeof v === 'number') return Math.abs(v) <= 10_000;
  if (typeof v === 'string') return v === '' || WORD.test(v);
  if (depth === 0) return false;
  if (Array.isArray(v)) return v.length <= 16 && v.every((x) => plain(x, depth - 1));
  return Object.entries(v as Obj).every(([k, x]) => FIELD.test(k) && plain(x, depth - 1));
}

/**
 * Réglage : un mot, ou du JSON sans texte libre. Les valeurs elles-mêmes sont contrôlées au démarrage par le module qui
 * les lit, et une valeur inconnue y redevient celle par défaut.
 */
function cleanSetting(key: string, v: unknown): string | null {
  if (typeof v !== 'string' || v.length > MAX_SETTING_CHARS) return null;
  const o = parseJson(v);
  if (key === CONJ_STORAGE_KEY) {
    if (!isObj(o)) return null;
    delete o.records;
    delete o.seen;
  }
  if (typeof o === 'object' && o !== null) return plain(o, 4) ? JSON.stringify(o) : null;
  return WORD.test(v) ? v : null;
}

export function parseJson(raw: string | null): unknown {
  try {
    return raw === null ? undefined : (JSON.parse(raw) as unknown);
  } catch {
    return undefined;
  }
}

// ───────────────────────────── Contenu complet ─────────────────────────────

class InvalidBackup extends Error {}

/** `strict` : la première anomalie lève une erreur (fichier reçu) ; sinon elle est laissée de côté (stockage local). */
function readData(d: Obj, strict: boolean): BackupData {
  const refuse = (): void => {
    if (strict) throw new InvalidBackup();
  };
  const map = <T>(v: unknown, key: RegExp, max: number, clean: (k: string, x: unknown) => T | null): Record<string, T> => {
    const out: Record<string, T> = {};
    if (v === undefined) return out;
    if (!isObj(v)) return refuse(), out;
    const list = Object.entries(v);
    if (list.length > max) refuse();
    for (const [k, x] of list.slice(0, max)) {
      const c = key.test(k) ? clean(k, x) : null;
      if (c === null) refuse();
      else out[k] = c;
    }
    return out;
  };
  const array = <T>(v: unknown, max: number, clean: (x: unknown) => T | null): T[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v)) return refuse(), [];
    if (v.length > max) refuse();
    const out: T[] = [];
    for (const x of v.slice(0, max)) {
      const c = clean(x);
      if (c === null) refuse();
      else out.push(c);
    }
    return out;
  };

  const records = map(d.records, RECORD_KEY, MAX_CATEGORIES, (_k, v) => {
    const l = array(v, RECORDS_TOP, cleanRecord).sort((a, b) => a.time - b.time);
    return l.length > 0 ? l : null;
  });
  if (d.cups !== undefined && !isObj(d.cups)) refuse();
  const cups = isObj(d.cups) ? d.cups : {};
  const data: BackupData = {
    records,
    cups: {
      best: map(cups.best, CUP_KEY, MAX_CUPS, (_k, v) => cleanBest(v)),
      completed: array(cups.completed, MAX_CUPS, (v) => (typeof v === 'string' && CUP_ID.test(v) ? v : null)),
    },
    drivers: array(d.drivers, MAX_DRIVERS, cleanDriver),
    conjugaison: map(d.conjugaison, LEVEL, MAX_LEVELS, (_k, v) => cleanScore(v)),
    names: {},
    settings: {},
  };
  if (d.names !== undefined && !isObj(d.names)) refuse();
  if (d.settings !== undefined && !isObj(d.settings)) refuse();
  const names = isObj(d.names) ? d.names : {};
  for (const p of ['p1', 'p2'] as const) {
    if (names[p] === undefined) continue;
    const n = cleanName(names[p]);
    if (n === null) refuse();
    else data.names[p] = n;
  }
  const settings = isObj(d.settings) ? d.settings : {};
  for (const k of SETTING_KEYS) {
    if (!Object.hasOwn(settings, k)) continue;
    const s = cleanSetting(k, settings[k]);
    if (s === null) refuse();
    else data.settings[k] = s;
  }
  const stats = d.stats === undefined ? null : readStats(d.stats, refuse);
  if (stats) data.stats = { v: STATS_VERSION, ...stats };
  if (d.ghosts !== undefined) data.ghosts = map(d.ghosts, GHOST_KEY, MAX_GHOSTS, cleanGhost);
  return data;
}

/** Ce que le joueur emporte, lu dans le stockage. Une entrée locale illisible est laissée de côté. */
export function collectBackup(storage: StorageLike, withGhosts: boolean): BackupData {
  const json = (key: string): Obj => {
    const v = parseJson(storage.getItem(key));
    return isObj(v) ? v : {};
  };
  const gp = json(GP_STORAGE_KEY);
  const pick = (key: string): string | undefined => storage.getItem(key) || undefined;
  const settings: Obj = {};
  for (const k of SETTING_KEYS) {
    const v = storage.getItem(k);
    if (v !== null) settings[k] = v;
  }
  return readData(
    {
      records: json(RECORDS_STORAGE_KEY).entries,
      cups: { best: gp.best, completed: gp.completed },
      drivers: loadCustomDrivers(storage).map((d) => toBase64Url(encodeCustomDriver(d))),
      conjugaison: json(CONJ_STORAGE_KEY).records,
      names: { p1: pick(NAME_KEYS.p1), p2: pick(NAME_KEYS.p2) },
      settings,
      stats: parseJson(storage.getItem(STATS_STORAGE_KEY)),
      ghosts: withGhosts ? (json(GHOSTS_STORAGE_KEY).ghosts ?? {}) : undefined,
    },
    false,
  );
}

/** CRC-32 (détecte un fichier abîmé ; n'authentifie rien). */
export function crc32(s: string): number {
  let c = ~0;
  for (const b of new TextEncoder().encode(s)) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return ~c >>> 0;
}

export function backupToText(data: BackupData, now = Date.now()): string {
  return JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: now, sum: crc32(JSON.stringify(data)), data });
}

function isEmpty(d: BackupData): boolean {
  return [d.records, d.cups.best, d.cups.completed, d.drivers, d.conjugaison, d.names, d.settings, d.stats ?? {}, d.ghosts ?? {}].every((x) => Object.keys(x).length === 0);
}

/** Lit une sauvegarde de provenance inconnue. Ne touche jamais au stockage. */
export function parseBackup(text: string): ParseResult {
  if (text.length > BACKUP_MAX_CHARS) return { ok: false, error: 'size' };
  const f = parseJson(text);
  if (!isObj(f) || f.format !== BACKUP_FORMAT || !isInt(f.version, 1, 1e6)) return { ok: false, error: text.includes(BACKUP_FORMAT) ? 'damaged' : 'format' };
  if (f.version > BACKUP_VERSION) return { ok: false, error: 'version' };
  if (!isObj(f.data)) return { ok: false, error: 'damaged' };
  try {
    if (crc32(JSON.stringify(f.data)) !== f.sum) return { ok: false, error: 'damaged' };
    if (!within(f.createdAt, 0, DATE_MAX)) return { ok: false, error: 'invalid' };
    const data = readData(f.data, true);
    return isEmpty(data) ? { ok: false, error: 'empty' } : { ok: true, data, createdAt: f.createdAt };
  } catch {
    return { ok: false, error: 'invalid' };
  }
}
