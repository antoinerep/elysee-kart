/**
 * Bilan réseau envoyé après une course en ligne : contenu exact, événement signé, lecture stricte. Partagé par le jeu, son
 * worker d'envoi et `scripts/net-reports.mjs`. Ni DOM, ni réseau, ni texte affiché.
 *
 * Rien d'autre que des mots d'une liste fermée et des nombres bornés : un bilan qui n'est pas, au caractère près, celui que
 * le jeu aurait écrit est refusé. Aucun texte libre ne peut donc entrer dans l'archive.
 */
import type { Difficulty, TrackVariantId } from '../../core/types';
import { hasPow, isEventShape, verifySigned, type EventTemplateLike, type SignedEvent } from '../../feedback/event';
import { RACE_MAX_RACERS } from '../../physics/tuning';
import { TRACK_VARIANT_IDS } from '../../track/variants/ids';
import type { Measures } from '../report';

/** Kind régulier (1000–9999), donc non remplaçable, distinct des avis (1078) et de leur modération (1079). */
export const REPORT_KIND = 1080;
export const REPORT_TAG = 'elysee-kart-net-report-v1';
const REPORT_ALT = 'Élysée Kart: anonymous network report';
/** Preuve de travail (bits) : moins d'une seconde sur ordinateur, quelques-unes sur téléphone, hors du fil principal. */
export const REPORT_POW = 16;
/** Parties recueillies par version publiée. */
export const PARTIES_PER_VERSION = 10;
const CONTENT_MAX = 900;
/** Un bilan daté du futur est refusé au-delà de cette marge (s). */
const FUTURE_SLACK_S = 600;
/** Aucun bilan n'existe avant cette date (2026-12-20). */
const FIRST_DATE = 1797724800;

export const VERSION_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}\+[0-9a-f]{7,12}$/;
const GAME_RE = /^[0-9a-f]{16}$/;

const WORDS = {
  role: ['host', 'guest'],
  device: ['phone', 'computer'],
  browser: ['chrome', 'safari', 'firefox', 'edge', 'other'],
  mode: ['race', 'teams'],
  cc: ['50cc', '100cc', '150cc', 'elysee'] satisfies Difficulty[],
  variant: TRACK_VARIANT_IDS,
  cause: ['ok', 'network', 'device', 'host'],
} as const;

/** Nombres : maximum, puis décimales. */
const COMMON = {
  humans: [RACE_MAX_RACERS, 0],
  bots: [RACE_MAX_RACERS, 0],
  seconds: [7200, 0],
  directPct: [100, 0],
  turnPct: [100, 0],
  relayPct: [100, 0],
  badNetworkS: [7200, 0],
  badDeviceS: [7200, 0],
  badHostS: [7200, 0],
  latencyMs: [60_000, 0],
  latencyMaxMs: [60_000, 0],
  silenceMs: [600_000, 0],
  stalls: [7200, 0],
  fps: [1000, 0],
  longestFrameMs: [600_000, 0],
} as const;
const GUEST = { jitterMs: [60_000, 0], jitterMaxMs: [60_000, 0], fixesPerMin: [10_000, 1], jumps: [10_000, 0] } as const;
const HOST = { lateInputs: [10_000_000, 0], skippedInputs: [10_000_000, 0], resyncs: [100_000, 0] } as const;

type Num<T> = { [K in keyof T]: number };
export interface ReportHead {
  /** `package.json` + commit. */
  version: string;
  /** Tiré au hasard par l'hôte pour cette course : relie les bilans d'une même partie, et rien d'autre. */
  game: string;
  role: 'host' | 'guest';
  device: 'phone' | 'computer';
  browser: (typeof WORDS.browser)[number];
  mode: 'race' | 'teams';
  cc: Difficulty;
  track: string;
  variant: TrackVariantId;
}
export type NetReport = { v: 1 } & ReportHead & { cause: (typeof WORDS.cause)[number] } & Num<typeof COMMON> & Partial<Num<typeof GUEST> & Num<typeof HOST>>;

export function newGameId(): string {
  return [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export const isGameId = (v: unknown): v is string => typeof v === 'string' && GAME_RE.test(v);

/** Famille du navigateur, jamais sa version ni l'appareil. */
export function browserFamily(ua: string): ReportHead['browser'] {
  if (/Edg|EdgiOS|EdgA/.test(ua)) return 'edge';
  if (/OPR|OPiOS|SamsungBrowser|YaBrowser/.test(ua)) return 'other';
  if (/Firefox|FxiOS/.test(ua)) return 'firefox';
  if (/Chrome|CriOS/.test(ua)) return 'chrome';
  return /Safari/.test(ua) ? 'safari' : 'other';
}

const numbers = (role: string): Record<string, readonly [number, number]> => ({ ...COMMON, ...(role === 'host' ? HOST : GUEST) });

/** Bilan dans l'ordre et l'arrondi d'écriture, ou null si une valeur manque ou sort des listes et des bornes. */
function canonical(r: Record<string, unknown>, tracks: ReadonlySet<string>): NetReport | null {
  if (r.v !== 1 || typeof r.version !== 'string' || !VERSION_RE.test(r.version) || !isGameId(r.game)) return null;
  if (typeof r.track !== 'string' || !tracks.has(r.track)) return null;
  const out: Record<string, unknown> = { v: 1, version: r.version, game: r.game };
  for (const [k, list] of Object.entries(WORDS)) {
    if (!(list as readonly unknown[]).includes(r[k])) return null;
    out[k] = r[k];
  }
  out.track = r.track;
  for (const [k, [max, digits]] of Object.entries(numbers(String(r.role)))) {
    const n = r[k];
    if (typeof n !== 'number' || !(n >= 0 && n <= max) || Number(n.toFixed(digits)) !== n) return null;
    out[k] = n;
  }
  return out as unknown as NetReport;
}

/** Bilan à envoyer ; null si la version, la partie ou le circuit n'est pas de ceux qu'on recueille. */
export function buildReport(head: ReportHead, m: Measures, tracks: ReadonlySet<string>): NetReport | null {
  const r: Record<string, unknown> = { v: 1, ...head, cause: m.cause };
  for (const [k, [max, digits]] of Object.entries(numbers(head.role))) {
    const n = Number(m[k as keyof Measures]);
    r[k] = Number(Math.min(max, Math.max(0, Number.isFinite(n) ? n : 0)).toFixed(digits));
  }
  return canonical(r, tracks);
}

const versionTag = (version: string): string => `${REPORT_TAG}/${version}`;
/** Bilans d'une version (étiquette indexée par les relais), ou tous. */
export const reportFilter = (version?: string): Record<string, unknown> => ({ kinds: [REPORT_KIND], '#t': [version ? versionTag(version) : REPORT_TAG], limit: version ? 500 : 5000 });

/** L'heure ronde suffit pour l'analyse, et les relais acceptent une date un peu passée. */
export function reportTemplate(r: NetReport, nowSec: number): EventTemplateLike {
  return {
    kind: REPORT_KIND,
    created_at: nowSec - (nowSec % 3600),
    tags: [['t', REPORT_TAG], ['t', versionTag(r.version)], ['alt', REPORT_ALT]],
    content: JSON.stringify(r),
  };
}

export interface ReportItem {
  ev: SignedEvent;
  report: NetReport;
}

/** Bilan valide ou null : forme, étiquettes, date, contenu, preuve de travail, signature. Tout vient d'inconnus. */
export function parseReport(raw: unknown, nowSec: number, tracks: ReadonlySet<string>): ReportItem | null {
  if (!isEventShape(raw) || raw.kind !== REPORT_KIND || raw.content.length > CONTENT_MAX) return null;
  if (!Number.isInteger(raw.created_at) || raw.created_at % 3600 !== 0 || raw.created_at < FIRST_DATE || raw.created_at > nowSec + FUTURE_SLACK_S) return null;
  let c: unknown;
  try {
    c = JSON.parse(raw.content);
  } catch {
    return null;
  }
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
  const report = canonical(c as Record<string, unknown>, tracks);
  // Champ en trop, clé en double, espace ajouté : ce n'est plus le texte du jeu.
  if (!report || JSON.stringify(report) !== raw.content) return null;
  const nonce = raw.tags[3];
  if (raw.tags.length !== 4 || nonce.length !== 3 || !/^\d{1,12}$/.test(nonce[1]) || nonce[2] !== String(REPORT_POW)) return null;
  if (JSON.stringify([...raw.tags.slice(0, 3), ['nonce', nonce[1], nonce[2]]]) !== JSON.stringify([...reportTemplate(report, 0).tags, nonce])) return null;
  return hasPow(raw, REPORT_POW) && verifySigned(raw) ? { ev: raw, report } : null;
}
