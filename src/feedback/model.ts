/**
 * Retours des joueurs — partie pure, partagée par le jeu, `feedback.html` et le script d'archive :
 * filtres de saisie, construction des événements, vérification (signature + PoW NIP-13 + schéma en liste
 * blanche), limites par clé et par jour, masquage (fichier + actions signées des admins) / remerciements,
 * dédoublonnage et regroupement.
 * Aucun accès DOM ni réseau ici.
 */
import { getPow } from 'nostr-tools/nip13';
import { verifyEvent } from 'nostr-tools/pure';
import { decode as nip19Decode } from 'nostr-tools/nip19';
import {
  CATEGORIES,
  CONTENT_MAX,
  DUP_SIMILARITY,
  FEEDBACK_KIND,
  FEEDBACK_PER_DAY,
  FEEDBACK_POW,
  FEEDBACK_TAG,
  FUTURE_SLACK_S,
  MOD_KIND,
  MOD_REASON_MAX,
  MOD_TAG,
  NICK_MAX,
  NICK_MIN,
  REACTION_KIND,
  REACTION_POW,
  TEXT_MAX,
  TEXT_MIN,
  categoryLabel,
  type FeedbackCategory,
} from './config';

/** Événement Nostr signé (forme JSON brute, telle que stockée dans l'archive). */
export interface SignedEvent {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}

export interface EventTemplateLike {
  kind: number;
  created_at: number;
  tags: string[][];
  content: string;
}

/** Contexte joint automatiquement (rien de personnel). */
export interface FeedbackContext {
  /** Version du jeu (`package.json` + commit court). */
  ver: string;
  /** Id du circuit ('' hors course) et son nom affiché. */
  track: string;
  trackName: string;
  /** Difficulté ('50cc'…'elysee', '' hors course). */
  diff: string;
  /** Mode : menu, course, gp, contre-la-montre, bataille, en ligne… */
  mode: string;
  dev: 'mobile' | 'desktop';
  /** FPS moyen au moment de l'envoi (arrondi). */
  fps: number;
}

export interface FeedbackInput {
  cat: FeedbackCategory;
  nick: string;
  text: string;
  /** Note 1–5 facultative. */
  rating: number | null;
}

export interface FeedbackItem {
  id: string;
  pubkey: string;
  /** Date (s Unix). */
  at: number;
  cat: FeedbackCategory;
  nick: string;
  text: string;
  rating: number | null;
  ctx: FeedbackContext;
}

export interface Reaction {
  id: string;
  pubkey: string;
  at: number;
  /** Id du retour visé. */
  target: string;
}

/* ───────────────────────── Saisie ───────────────────────── */

const URL_RE = /(https?:\/\/|www\.|\b[a-z0-9-]{2,}\.(com|fr|net|org|io|be|ch|ca|ly|gg|xyz|info|biz|ru|cn|tk|me|co|app|dev|link|site|shop|top)\b)/i;
/** Mots refusés dans un pseudo (comparés sans accents ni casse) : mots entiers courts, sous-chaînes longues. */
const BAD_WORDS = ['con', 'conne', 'pd', 'fdp', 'ntm', 'tg', 'nazi', 'pute', 'putes', 'bite', 'zob'];
const BAD_STEMS = ['connard', 'connass', 'salope', 'salaud', 'encul', 'nique', 'batard', 'pedale', 'enfoire', 'hitler', 'negro', 'bougnoul', 'youpin', 'tapette', 'merdeux', 'fuck', 'bitch', 'shit'];

/** Minuscules, sans accents, ponctuation → espaces, espaces compactés. */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[0@]/g, (c) => (c === '0' ? 'o' : 'a'))
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Pseudo nettoyé (espaces compactés). */
export function cleanNick(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

/** null si le pseudo est acceptable, sinon le message d'erreur à afficher. */
export function validateNick(raw: string): string | null {
  const s = cleanNick(raw);
  const n = [...s].length;
  if (n < NICK_MIN || n > NICK_MAX) return `Pseudo : ${NICK_MIN} à ${NICK_MAX} caractères.`;
  if (!/^[\p{L}\p{N} ._'’-]+$/u.test(s)) return 'Pseudo : lettres, chiffres, espace, point, tiret ou apostrophe.';
  if ((s.match(/[\p{L}\p{N}]/gu) ?? []).length < NICK_MIN) return 'Pseudo : au moins 2 lettres ou chiffres.';
  if (URL_RE.test(s)) return 'Pas de lien dans le pseudo.';
  const norm = normalizeText(s);
  const words = norm.split(' ');
  const glued = norm.replace(/ /g, '');
  if (words.some((w) => BAD_WORDS.includes(w)) || BAD_STEMS.some((b) => glued.includes(b))) return 'Pseudo refusé : reste bon enfant !';
  return null;
}

/** null si le texte est acceptable, sinon le message d'erreur. */
export function validateText(raw: string): string | null {
  const s = raw.trim();
  const n = [...s].length;
  if (n < TEXT_MIN) return `Texte : au moins ${TEXT_MIN} caractères.`;
  if (n > TEXT_MAX) return `Texte : ${TEXT_MAX} caractères maximum.`;
  if (URL_RE.test(s)) return 'Pas de lien dans le texte (anti-spam) : décris plutôt la page ou l’écran.';
  if (new Set(normalizeText(s).replace(/ /g, '')).size < 5) return 'Texte trop répétitif.';
  return null;
}

/** Empreinte courte d'un texte normalisé (FNV-1a 32 bits, hex) — journal local anti-doublons. */
export function textFingerprint(s: string): string {
  const t = normalizeText(s);
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function trigrams(s: string): Set<string> {
  const t = ` ${normalizeText(s)} `;
  const out = new Set<string>();
  for (let i = 0; i + 3 <= t.length; i++) out.add(t.slice(i, i + 3));
  return out;
}

/** Similarité de deux textes (Jaccard des trigrammes de caractères normalisés), 0..1. */
export function similarity(a: string, b: string): number {
  const A = trigrams(a);
  const B = trigrams(b);
  if (A.size === 0 && B.size === 0) return 1;
  let inter = 0;
  for (const g of A) if (B.has(g)) inter++;
  return inter / (A.size + B.size - inter);
}

export function isNearDuplicate(a: string, b: string): boolean {
  return normalizeText(a) === normalizeText(b) || similarity(a, b) >= DUP_SIMILARITY;
}

/* ───────────────────────── Événements ───────────────────────── */

function sanitizeCtx(raw: unknown): FeedbackContext | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const str = (v: unknown, max = 48): string | null => (typeof v === 'string' && v.length <= max && !/[\u0000-\u001f\u007f<>]/.test(v) ? v : null);
  const ver = str(o.ver);
  const track = str(o.track);
  const trackName = str(o.trackName);
  const diff = str(o.diff, 16);
  const mode = str(o.mode, 24);
  const fps = o.fps;
  if (ver === null || track === null || trackName === null || diff === null || mode === null) return null;
  if (o.dev !== 'mobile' && o.dev !== 'desktop') return null;
  if (typeof fps !== 'number' || !Number.isInteger(fps) || fps < 0 || fps > 999) return null;
  if (!/^[a-z0-9_.:-]*$/i.test(track)) return null;
  return { ver, track, trackName, diff, mode, dev: o.dev, fps };
}

/** Contenu JSON d'un retour (sans nonce : la PoW est ajoutée par le mineur). */
export function buildFeedbackTemplate(input: FeedbackInput, ctx: FeedbackContext, nowSec: number): EventTemplateLike {
  const content = JSON.stringify({
    v: 1,
    cat: input.cat,
    nick: cleanNick(input.nick),
    text: input.text.trim(),
    rating: input.rating,
    ctx,
  });
  return {
    kind: FEEDBACK_KIND,
    created_at: nowSec,
    tags: [
      ['t', FEEDBACK_TAG],
      // NIP-31 : texte de repli pour les clients Nostr qui ne connaissent pas ce kind.
      ['alt', 'Retour de joueur Élysée Kart'],
    ],
    content,
  };
}

/** « +1 » sur un retour (réaction NIP-25). */
export function buildReactionTemplate(target: SignedEvent | { id: string; pubkey: string }, nowSec: number): EventTemplateLike {
  return {
    kind: REACTION_KIND,
    created_at: nowSec,
    tags: [
      ['e', target.id],
      ['p', target.pubkey],
      ['k', String(FEEDBACK_KIND)],
      ['t', FEEDBACK_TAG],
    ],
    content: '+',
  };
}

function tagValue(tags: string[][], name: string): string | null {
  for (const t of tags) if (Array.isArray(t) && t[0] === name && typeof t[1] === 'string') return t[1];
  return null;
}

function hasTag(tags: string[][], name: string, value: string): boolean {
  for (const t of tags) if (Array.isArray(t) && t[0] === name && t[1] === value) return true;
  return false;
}

/** Forme d'un événement Nostr (types JSON) — rien n'est supposé sur ce qui vient d'un relais ou d'un fichier. */
export function isEventShape(raw: unknown): raw is SignedEvent {
  if (!raw || typeof raw !== 'object') return false;
  const e = raw as Record<string, unknown>;
  return (
    typeof e.id === 'string' &&
    /^[0-9a-f]{64}$/.test(e.id) &&
    typeof e.pubkey === 'string' &&
    /^[0-9a-f]{64}$/.test(e.pubkey) &&
    typeof e.sig === 'string' &&
    /^[0-9a-f]{128}$/.test(e.sig) &&
    typeof e.kind === 'number' &&
    typeof e.created_at === 'number' &&
    typeof e.content === 'string' &&
    Array.isArray(e.tags) &&
    e.tags.every((t) => Array.isArray(t) && t.every((x) => typeof x === 'string'))
  );
}

/** PoW NIP-13 : bits à zéro réels ≥ min ET cible annoncée dans le tag `nonce` ≥ min (pas de chance « gratuite »). */
export function hasPow(ev: SignedEvent, min: number): boolean {
  if (getPow(ev.id) < min) return false;
  for (const t of ev.tags) if (t[0] === 'nonce') return Number(t[2]) >= min;
  return false;
}

/** Signature + id (copie neuve : le cache de vérification de nostr-tools ne doit pas être réutilisé). */
export function verifySigned(ev: SignedEvent): boolean {
  try {
    return verifyEvent({ id: ev.id, pubkey: ev.pubkey, created_at: ev.created_at, kind: ev.kind, tags: ev.tags, content: ev.content, sig: ev.sig });
  } catch {
    return false;
  }
}

export interface ParseOptions {
  /** Date de référence (s) pour refuser les dates futures. */
  nowSec: number;
  feedbackPow?: number;
  reactionPow?: number;
}

/** Retour valide (signature, PoW, schéma, filtres) ou null. */
export function parseFeedback(raw: unknown, o: ParseOptions): FeedbackItem | null {
  if (!isEventShape(raw)) return null;
  const ev = raw;
  if (ev.kind !== FEEDBACK_KIND || !hasTag(ev.tags, 't', FEEDBACK_TAG)) return null;
  if (ev.content.length > CONTENT_MAX || ev.created_at > o.nowSec + FUTURE_SLACK_S) return null;
  if (!hasPow(ev, o.feedbackPow ?? FEEDBACK_POW) || !verifySigned(ev)) return null;
  let c: unknown;
  try {
    c = JSON.parse(ev.content);
  } catch {
    return null;
  }
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
  const x = c as Record<string, unknown>;
  if (x.v !== 1) return null;
  const cat = CATEGORIES.find((k) => k.id === x.cat)?.id;
  if (!cat) return null;
  if (typeof x.nick !== 'string' || validateNick(x.nick) !== null || cleanNick(x.nick) !== x.nick) return null;
  if (typeof x.text !== 'string' || validateText(x.text) !== null) return null;
  const rating = x.rating ?? null;
  if (rating !== null && (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5)) return null;
  const ctx = sanitizeCtx(x.ctx);
  if (!ctx) return null;
  return { id: ev.id, pubkey: ev.pubkey, at: ev.created_at, cat, nick: x.nick, text: x.text.trim(), rating, ctx };
}

/** « +1 » valide ou null. */
export function parseReaction(raw: unknown, o: ParseOptions): Reaction | null {
  if (!isEventShape(raw)) return null;
  const ev = raw;
  if (ev.kind !== REACTION_KIND || ev.content !== '+' || !hasTag(ev.tags, 't', FEEDBACK_TAG)) return null;
  if (ev.created_at > o.nowSec + FUTURE_SLACK_S) return null;
  const target = tagValue(ev.tags, 'e');
  if (!target || !/^[0-9a-f]{64}$/.test(target)) return null;
  if (!hasPow(ev, o.reactionPow ?? REACTION_POW) || !verifySigned(ev)) return null;
  return { id: ev.id, pubkey: ev.pubkey, at: ev.created_at, target };
}

/** « Pseudo#abcd » : le suffixe (4 premiers caractères hex de la clé publique) empêche d'usurper un pseudo. */
export function displayName(nick: string, pubkey: string): string {
  return `${nick}#${pubkey.slice(0, 4)}`;
}

/* ───────────────────────── Modération / remerciements ───────────────────────── */

export interface Moderation {
  ids: Set<string>;
  pubkeys: Set<string>;
}

export interface Credit {
  pubkey: string;
  nick: string;
  note: string;
  date: string;
}

/** Clé publique hex depuis « hex » ou « npub1… » ; null si invalide. */
export function toHexPubkey(s: string): string | null {
  const t = s.trim();
  if (/^[0-9a-f]{64}$/i.test(t)) return t.toLowerCase();
  if (t.startsWith('npub1')) {
    try {
      const d = nip19Decode(t);
      if (d.type === 'npub') return d.data;
    } catch {
      return null;
    }
  }
  return null;
}

/** `feedback/hidden.json` : `{ "ids": [...], "pubkeys": [...] }` (entrées invalides ignorées). */
export function parseHidden(raw: unknown): Moderation {
  const out: Moderation = { ids: new Set(), pubkeys: new Set() };
  if (!raw || typeof raw !== 'object') return out;
  const o = raw as Record<string, unknown>;
  if (Array.isArray(o.ids)) for (const v of o.ids) if (typeof v === 'string' && /^[0-9a-f]{64}$/i.test(v.trim())) out.ids.add(v.trim().toLowerCase());
  if (Array.isArray(o.pubkeys))
    for (const v of o.pubkeys) {
      const k = typeof v === 'string' ? toHexPubkey(v) : null;
      if (k) out.pubkeys.add(k);
    }
  return out;
}

/** `feedback/credits.json` : `{ "credits": [{ "pubkey", "nick", "note", "date" }] }`. */
export function parseCredits(raw: unknown): Credit[] {
  const out: Credit[] = [];
  if (!raw || typeof raw !== 'object') return out;
  const list = (raw as Record<string, unknown>).credits;
  if (!Array.isArray(list)) return out;
  for (const c of list) {
    if (!c || typeof c !== 'object') continue;
    const o = c as Record<string, unknown>;
    const pubkey = typeof o.pubkey === 'string' ? toHexPubkey(o.pubkey) : null;
    if (!pubkey) continue;
    const s = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    out.push({ pubkey, nick: s(o.nick, 40), note: s(o.note, 200), date: s(o.date, 20) });
  }
  return out;
}

/* ───────────────────────── Modération signée (admins) ───────────────────────── */

export type ModActionKind = 'hide' | 'unhide';

/** Action de modération vérifiée (signature OK ; l'appartenance à `admins.json` est vérifiée à l'application). */
export interface ModAction {
  id: string;
  /** Clé publique de l'auteur de l'action (doit figurer dans `admins.json` pour compter). */
  pubkey: string;
  at: number;
  action: ModActionKind;
  /** `e` = un retour (ou un « +1 ») par son id ; `p` = tout ce qu'un auteur a publié. */
  target: { type: 'e' | 'p'; value: string };
  reason: string;
}

/** `feedback/admins.json` : `{ "pubkeys": ["<hex ou npub1…>"] }` → clés hex (entrées invalides ignorées). */
export function parseAdmins(raw: unknown): Set<string> {
  const out = new Set<string>();
  if (!raw || typeof raw !== 'object') return out;
  const list = (raw as Record<string, unknown>).pubkeys;
  if (!Array.isArray(list)) return out;
  for (const v of list) {
    const k = typeof v === 'string' ? toHexPubkey(v) : null;
    if (k) out.add(k);
  }
  return out;
}

/** Motif nettoyé : une ligne, sans caractères de contrôle ni chevrons, tronqué. */
export function cleanReason(s: string): string {
  return [...s.replace(/[\u0000-\u001f\u007f<>]+/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, MOD_REASON_MAX).join('');
}

/** Action d'admin à signer : masquer / rétablir un retour (`e`) ou un auteur (`p`). */
export function buildModTemplate(target: { type: 'e' | 'p'; value: string }, action: ModActionKind, reason: string, nowSec: number): EventTemplateLike {
  if (!/^[0-9a-f]{64}$/.test(target.value)) throw new Error('Cible de modération invalide.');
  const r = cleanReason(reason);
  const content: { v: 1; action: ModActionKind; reason?: string } = { v: 1, action };
  if (r) content.reason = r;
  return {
    kind: MOD_KIND,
    created_at: nowSec,
    tags: [
      ['t', MOD_TAG],
      [target.type, target.value],
      ['alt', 'Modération des retours Élysée Kart'],
    ],
    content: JSON.stringify(content),
  };
}

/**
 * Action de modération valide (forme, kind, tag, UNE seule cible `e` ou `p`, contenu en liste blanche,
 * signature Schnorr + id) ou null. N'exige pas de PoW : une action d'une clé non listée est ignorée.
 */
export function parseModAction(raw: unknown, o: ParseOptions): ModAction | null {
  if (!isEventShape(raw)) return null;
  const ev = raw;
  if (ev.kind !== MOD_KIND || !hasTag(ev.tags, 't', MOD_TAG)) return null;
  if (ev.content.length > 600 || ev.created_at > o.nowSec + FUTURE_SLACK_S) return null;
  const targets = ev.tags.filter((t) => t[0] === 'e' || t[0] === 'p');
  if (targets.length !== 1) return null;
  const [type, value] = targets[0] as ['e' | 'p', string | undefined];
  if (typeof value !== 'string' || !/^[0-9a-f]{64}$/.test(value)) return null;
  let c: unknown;
  try {
    c = JSON.parse(ev.content);
  } catch {
    return null;
  }
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
  const x = c as Record<string, unknown>;
  if (x.v !== 1 || (x.action !== 'hide' && x.action !== 'unhide')) return null;
  if (x.reason !== undefined && (typeof x.reason !== 'string' || x.reason.length > MOD_REASON_MAX * 2)) return null;
  if (!verifySigned(ev)) return null;
  return { id: ev.id, pubkey: ev.pubkey, at: ev.created_at, action: x.action, target: { type, value }, reason: typeof x.reason === 'string' ? cleanReason(x.reason) : '' };
}

/**
 * Masquage résultant des actions signées : seules comptent celles des clés de `admins` ; pour une même
 * cible, la DERNIÈRE action (date `created_at`, puis id pour départager) l'emporte.
 */
export function applyModActions(actions: Iterable<ModAction>, admins: ReadonlySet<string>): Moderation {
  const last = new Map<string, ModAction>();
  for (const a of actions) {
    if (!admins.has(a.pubkey)) continue;
    const k = `${a.target.type}:${a.target.value}`;
    const cur = last.get(k);
    if (!cur || a.at > cur.at || (a.at === cur.at && a.id > cur.id)) last.set(k, a);
  }
  const out: Moderation = { ids: new Set(), pubkeys: new Set() };
  for (const a of last.values()) if (a.action === 'hide') (a.target.type === 'e' ? out.ids : out.pubkeys).add(a.target.value);
  return out;
}

/** Pourquoi un événement est masqué (plusieurs causes possibles, elles s'additionnent). */
export interface HiddenCause {
  /** `hidden.json`, par id ou par clé (à retirer du fichier pour rétablir). */
  byFile: boolean;
  /** Action d'admin visant ce retour. */
  byId: boolean;
  /** Action d'admin visant son auteur. */
  byAuthor: boolean;
}

/* ───────────────────────── Agrégation ───────────────────────── */

/** Garde au plus `max` événements par clé et par jour UTC (les plus anciens, puis ordre d'id). */
export function applyDailyLimit<T extends { pubkey: string; at: number; id: string }>(list: readonly T[], max: number): T[] {
  const sorted = [...list].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const count = new Map<string, number>();
  const out: T[] = [];
  for (const e of sorted) {
    const k = `${e.pubkey}:${Math.floor(e.at / 86400)}`;
    const n = count.get(k) ?? 0;
    if (n >= max) continue;
    count.set(k, n + 1);
    out.push(e);
  }
  return out;
}

/** « +1 » maximum par clé et par jour (au-delà : ignorés). */
export const REACTIONS_PER_DAY = 60;

export interface Cluster {
  /** Retour le plus ancien du groupe (affiché). */
  primary: FeedbackItem;
  /** Tous les retours du groupe (primary compris), du plus ancien au plus récent. */
  items: FeedbackItem[];
  /** Soutiens distincts : auteurs des doublons + « +1 », hors auteur du premier retour. */
  supporters: Set<string>;
  /** Date du retour le plus récent du groupe. */
  lastAt: number;
}

export interface TrackGroup {
  track: string;
  name: string;
  clusters: Cluster[];
}

export interface CategoryGroup {
  cat: FeedbackCategory;
  label: string;
  count: number;
  tracks: TrackGroup[];
}

export interface Contributor {
  pubkey: string;
  nick: string;
  name: string;
  count: number;
  plusOnes: number;
  credits: Credit[];
}

export interface ViewFilter {
  cat?: string;
  /** Seulement les retours postérieurs à cette date (s). */
  sinceSec?: number;
  /** Recherche dans « pseudo#abcd » (insensible à la casse). */
  who?: string;
  /** Vue admin : inclure les retours masqués. */
  includeHidden?: boolean;
}

export type SortMode = 'recent' | 'votes';

/** Ensemble d'événements vérifiés (dédupliqués par id), avec vues agrégées. */
export class FeedbackStore {
  private readonly feedback = new Map<string, FeedbackItem>();
  private readonly reactions = new Map<string, Reaction>();
  /** Actions de modération signées (toutes clés ; seules celles des admins sont appliquées). */
  private readonly modActions = new Map<string, ModAction>();
  /** Événements bruts acceptés (pour l'archive). */
  readonly raw = new Map<string, SignedEvent>();
  /** Masquage manuel du PO (`feedback/hidden.json`). */
  mod: Moderation = { ids: new Set(), pubkeys: new Set() };
  /** Clés d'admin (`feedback/admins.json`). */
  admins: Set<string> = new Set();
  credits: Credit[] = [];

  constructor(private readonly opts: Omit<ParseOptions, 'nowSec'> = {}) {}

  /** Ajoute un événement brut ; true s'il est nouveau et valide. */
  add(raw: unknown, nowSec = Math.floor(Date.now() / 1000)): boolean {
    if (!isEventShape(raw) || this.raw.has(raw.id)) return false;
    const o: ParseOptions = { ...this.opts, nowSec };
    if (raw.kind === FEEDBACK_KIND) {
      const f = parseFeedback(raw, o);
      if (!f) return false;
      this.feedback.set(f.id, f);
    } else if (raw.kind === REACTION_KIND) {
      const r = parseReaction(raw, o);
      if (!r) return false;
      this.reactions.set(r.id, r);
    } else if (raw.kind === MOD_KIND) {
      const m = parseModAction(raw, o);
      if (!m) return false;
      this.modActions.set(m.id, m);
    } else return false;
    this.raw.set(raw.id, { id: raw.id, pubkey: raw.pubkey, created_at: raw.created_at, kind: raw.kind, tags: raw.tags, content: raw.content, sig: raw.sig });
    return true;
  }

  get size(): number {
    return this.feedback.size;
  }

  /** Retour vérifié par son id (masqué ou non). */
  getItem(id: string): FeedbackItem | undefined {
    return this.feedback.get(id);
  }

  /** Actions de modération des admins listés, de la plus récente à la plus ancienne (journal). */
  adminActions(): ModAction[] {
    return [...this.modActions.values()].filter((a) => this.admins.has(a.pubkey)).sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));
  }

  /** Masquage effectif : `hidden.json` + actions signées des admins (les deux s'additionnent). */
  effectiveModeration(): Moderation {
    const signed = applyModActions(this.modActions.values(), this.admins);
    for (const id of this.mod.ids) signed.ids.add(id);
    for (const k of this.mod.pubkeys) signed.pubkeys.add(k);
    return signed;
  }

  /** Causes de masquage d'un événement (toutes fausses = visible). */
  hiddenCause(id: string, pubkey: string): HiddenCause {
    const signed = applyModActions(this.modActions.values(), this.admins);
    return { byFile: this.mod.ids.has(id) || this.mod.pubkeys.has(pubkey), byId: signed.ids.has(id), byAuthor: signed.pubkeys.has(pubkey) };
  }

  isHidden(id: string, pubkey: string): boolean {
    const c = this.hiddenCause(id, pubkey);
    return c.byFile || c.byId || c.byAuthor;
  }

  /** Retours après limite quotidienne par clé (masqués compris). */
  private limitedItems(): FeedbackItem[] {
    return applyDailyLimit([...this.feedback.values()], FEEDBACK_PER_DAY);
  }

  /** Retours visibles : limite quotidienne par clé puis masquage (fichier + admins). */
  visibleItems(): FeedbackItem[] {
    const m = this.effectiveModeration();
    return this.limitedItems().filter((f) => !m.ids.has(f.id) && !m.pubkeys.has(f.pubkey));
  }

  /** Retours masqués (vue admin). */
  hiddenItems(): FeedbackItem[] {
    const m = this.effectiveModeration();
    return this.limitedItems().filter((f) => m.ids.has(f.id) || m.pubkeys.has(f.pubkey));
  }

  /** Votants distincts par retour (hors auteur du retour, un vote par clé). */
  votesByTarget(): Map<string, Set<string>> {
    const out = new Map<string, Set<string>>();
    const m = this.effectiveModeration();
    for (const r of applyDailyLimit([...this.reactions.values()], REACTIONS_PER_DAY)) {
      if (m.ids.has(r.id) || m.pubkeys.has(r.pubkey)) continue;
      const target = this.feedback.get(r.target);
      if (!target || target.pubkey === r.pubkey) continue;
      let s = out.get(r.target);
      if (!s) out.set(r.target, (s = new Set()));
      s.add(r.pubkey);
    }
    return out;
  }

  /** Groupes de doublons (même catégorie et même circuit, textes proches). */
  clusters(filter: ViewFilter = {}): Cluster[] {
    const votes = this.votesByTarget();
    const who = filter.who?.trim().toLowerCase() ?? '';
    const items = (filter.includeHidden ? this.limitedItems() : this.visibleItems()).filter(
      (f) => (!filter.cat || f.cat === filter.cat) && (!filter.sinceSec || f.at >= filter.sinceSec) && (!who || displayName(f.nick, f.pubkey).toLowerCase().includes(who)),
    );
    return clusterItems(items, votes);
  }

  /** Vue groupée : catégorie → circuit → groupes de doublons, triés. */
  grouped(filter: ViewFilter = {}, sort: SortMode = 'recent'): CategoryGroup[] {
    return groupClusters(this.clusters(filter), sort);
  }

  /** Contributeurs (retours visibles, « +1 » reçus, remerciements du PO). */
  contributors(): Contributor[] {
    const votes = this.votesByTarget();
    const by = new Map<string, Contributor & { lastAt: number }>();
    const m = this.effectiveModeration();
    for (const f of this.visibleItems()) {
      let c = by.get(f.pubkey);
      if (!c) by.set(f.pubkey, (c = { pubkey: f.pubkey, nick: f.nick, name: '', count: 0, plusOnes: 0, credits: [], lastAt: 0 }));
      c.count++;
      c.plusOnes += votes.get(f.id)?.size ?? 0;
      if (f.at >= c.lastAt) {
        c.lastAt = f.at;
        c.nick = f.nick;
      }
    }
    for (const cr of this.credits) {
      if (m.pubkeys.has(cr.pubkey)) continue;
      let c = by.get(cr.pubkey);
      if (!c) by.set(cr.pubkey, (c = { pubkey: cr.pubkey, nick: cr.nick.replace(/#.*$/, '') || '?', name: '', count: 0, plusOnes: 0, credits: [], lastAt: 0 }));
      c.credits.push(cr);
    }
    const out: Contributor[] = [];
    for (const c of by.values()) out.push({ pubkey: c.pubkey, nick: c.nick, name: displayName(c.nick, c.pubkey), count: c.count, plusOnes: c.plusOnes, credits: c.credits });
    out.sort((a, b) => b.credits.length - a.credits.length || b.count + b.plusOnes - (a.count + a.plusOnes) || a.name.localeCompare(b.name));
    return out;
  }

  isCredited(pubkey: string): boolean {
    return this.credits.some((c) => c.pubkey === pubkey);
  }
}

/** Regroupe les retours proches (glouton, du plus ancien au plus récent ; même catégorie + même circuit). */
export function clusterItems(items: readonly FeedbackItem[], votes: Map<string, Set<string>> = new Map()): Cluster[] {
  const sorted = [...items].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const clusters: Cluster[] = [];
  for (const f of sorted) {
    const key = `${f.cat}|${f.ctx.track}`;
    const c = clusters.find((k) => `${k.primary.cat}|${k.primary.ctx.track}` === key && k.items.some((i) => isNearDuplicate(i.text, f.text)));
    if (c) {
      c.items.push(f);
      c.lastAt = Math.max(c.lastAt, f.at);
    } else clusters.push({ primary: f, items: [f], supporters: new Set(), lastAt: f.at });
  }
  for (const c of clusters) {
    for (const i of c.items) {
      c.supporters.add(i.pubkey);
      for (const v of votes.get(i.id) ?? []) c.supporters.add(v);
    }
    c.supporters.delete(c.primary.pubkey);
  }
  return clusters;
}

function sortClusters(list: Cluster[], sort: SortMode): void {
  list.sort((a, b) => (sort === 'votes' ? b.supporters.size - a.supporters.size : 0) || b.lastAt - a.lastAt || (a.primary.id < b.primary.id ? -1 : 1));
}

export function groupClusters(clusters: readonly Cluster[], sort: SortMode): CategoryGroup[] {
  const out: CategoryGroup[] = [];
  for (const cat of CATEGORIES) {
    const mine = clusters.filter((c) => c.primary.cat === cat.id);
    if (!mine.length) continue;
    const byTrack = new Map<string, TrackGroup>();
    for (const c of mine) {
      const t = c.primary.ctx.track;
      let g = byTrack.get(t);
      if (!g) byTrack.set(t, (g = { track: t, name: t ? c.primary.ctx.trackName || t : 'Général (hors circuit)', clusters: [] }));
      g.clusters.push(c);
    }
    const tracks = [...byTrack.values()];
    for (const g of tracks) sortClusters(g.clusters, sort);
    const weight = (g: TrackGroup): number => g.clusters.reduce((s, c) => s + c.items.length + (sort === 'votes' ? c.supporters.size : 0), 0);
    // Circuits les plus cités d'abord, « Général » en dernier.
    tracks.sort((a, b) => Number(a.track === '') - Number(b.track === '') || weight(b) - weight(a) || a.name.localeCompare(b.name));
    out.push({ cat: cat.id, label: categoryLabel(cat.id), count: mine.reduce((s, c) => s + c.items.length, 0), tracks });
  }
  return out;
}
