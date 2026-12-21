/**
 * Identité locale des retours : paire de clés Nostr + pseudo, journal d'envoi (limite 5/jour, doublons),
 * « +1 » déjà donnés. Le tout dans localStorage
 * (`elysee-kart.feedback.v1`). La clé secrète ne sort de l'appareil que par « Exporter ma clé ».
 */
import { generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { decode as nip19Decode, nsecEncode } from 'nostr-tools/nip19';
import { FEEDBACK_PER_DAY, FEEDBACK_STORAGE_KEY } from './config';
import { cleanNick, isNearDuplicate, textFingerprint, validateNick } from './model';

export interface KeyValueStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

interface SentEntry {
  /** Date (s). */
  at: number;
  /** Empreinte du texte normalisé. */
  h: string;
  /** Début du texte (comparaison « presque identique »). */
  s: string;
}

interface FeedbackFile {
  v: 1;
  sk: string;
  nick: string;
  sent: SentEntry[];
  votes: string[];
}

const SENT_KEEP = 40;
const VOTES_KEEP = 500;

function toHex(b: Uint8Array): string {
  let s = '';
  for (const x of b) s += x.toString(16).padStart(2, '0');
  return s;
}

function fromHex(h: string): Uint8Array {
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function memoryStore(): KeyValueStore {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

function defaultStore(): KeyValueStore {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* stockage indisponible (navigation privée stricte) */
  }
  return memoryStore();
}

/** Clé secrète hex depuis « nsec1… » ou 64 caractères hex ; null si invalide. */
export function parseSecretKey(s: string): string | null {
  const t = s.trim();
  if (/^[0-9a-f]{64}$/i.test(t)) return t.toLowerCase();
  if (t.startsWith('nsec1')) {
    try {
      const d = nip19Decode(t);
      if (d.type === 'nsec') return toHex(d.data);
    } catch {
      return null;
    }
  }
  return null;
}

export class FeedbackIdentity {
  private data: FeedbackFile | null = null;
  private loaded = false;

  constructor(private readonly store: KeyValueStore = defaultStore()) {}

  private load(): FeedbackFile | null {
    if (this.loaded) return this.data;
    this.loaded = true;
    try {
      const raw = JSON.parse(this.store.getItem(FEEDBACK_STORAGE_KEY) ?? 'null') as Partial<FeedbackFile> | null;
      if (raw && raw.v === 1) {
        this.data = {
          v: 1,
          sk: typeof raw.sk === 'string' && /^[0-9a-f]{64}$/.test(raw.sk) ? raw.sk : '',
          nick: typeof raw.nick === 'string' ? raw.nick : '',
          sent: Array.isArray(raw.sent) ? raw.sent.filter((e) => e && typeof e.at === 'number' && typeof e.h === 'string').map((e) => ({ at: e.at, h: e.h, s: typeof e.s === 'string' ? e.s : '' })) : [],
          votes: Array.isArray(raw.votes) ? raw.votes.filter((v): v is string => typeof v === 'string') : [],
        };
      }
    } catch {
      this.data = null;
    }
    return this.data;
  }

  private file(): FeedbackFile {
    const d = this.load();
    if (d) return d;
    this.data = { v: 1, sk: '', nick: '', sent: [], votes: [] };
    return this.data;
  }

  private save(): void {
    try {
      this.store.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(this.file()));
    } catch {
      /* quota / stockage indisponible : l'identité vit le temps de la page */
    }
  }

  /** Une clé existe déjà (identité créée par un premier envoi ou un « +1 »). */
  get hasKey(): boolean {
    return !!this.load()?.sk;
  }

  get nick(): string {
    return this.load()?.nick ?? '';
  }

  /** Clé publique hex ('' sans identité). */
  get pubkey(): string {
    const sk = this.load()?.sk;
    return sk ? getPublicKey(fromHex(sk)) : '';
  }

  /** Clé secrète (crée la paire si besoin). */
  secretKey(): Uint8Array {
    const f = this.file();
    if (!f.sk) {
      f.sk = toHex(generateSecretKey());
      this.save();
    }
    return fromHex(f.sk);
  }

  /** Enregistre le pseudo (validé) ; renvoie l'erreur éventuelle. */
  setNick(nick: string): string | null {
    const err = validateNick(nick);
    if (err) return err;
    this.file().nick = cleanNick(nick);
    this.save();
    return null;
  }

  /** Code à recopier sur un autre appareil (nsec NIP-19). '' sans identité. */
  exportKey(): string {
    const sk = this.load()?.sk;
    return sk ? nsecEncode(fromHex(sk)) : '';
  }

  /** Remplace la clé par une clé importée (nsec ou hex) ; false si le code est invalide. */
  importKey(code: string): boolean {
    const sk = parseSecretKey(code);
    if (!sk) return false;
    const f = this.file();
    f.sk = sk;
    f.votes = [];
    this.save();
    return true;
  }

  /** Retours envoyés dans le jour UTC courant. */
  sentToday(nowSec: number): number {
    const day = Math.floor(nowSec / 86400);
    return (this.load()?.sent ?? []).filter((e) => Math.floor(e.at / 86400) === day).length;
  }

  /** null si l'envoi est permis, sinon la raison (limite quotidienne, doublon d'un envoi précédent). */
  canSend(text: string, nowSec: number): string | null {
    if (this.sentToday(nowSec) >= FEEDBACK_PER_DAY) return `Limite atteinte : ${FEEDBACK_PER_DAY} retours par jour. Merci, reviens demain !`;
    const h = textFingerprint(text);
    for (const e of this.load()?.sent ?? []) if (e.h === h || (e.s && isNearDuplicate(e.s, text))) return 'Tu as déjà envoyé ce retour (ou un retour très proche).';
    return null;
  }

  recordSent(text: string, nowSec: number): void {
    const f = this.file();
    f.sent.push({ at: nowSec, h: textFingerprint(text), s: text.trim().slice(0, 500) });
    if (f.sent.length > SENT_KEEP) f.sent.splice(0, f.sent.length - SENT_KEEP);
    this.save();
  }

  hasVoted(id: string): boolean {
    return this.load()?.votes.includes(id) ?? false;
  }

  recordVote(id: string): void {
    const f = this.file();
    if (f.votes.includes(id)) return;
    f.votes.push(id);
    if (f.votes.length > VOTES_KEEP) f.votes.splice(0, f.votes.length - VOTES_KEEP);
    this.save();
  }
}
