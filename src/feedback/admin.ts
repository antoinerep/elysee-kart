/**
 * Clé d'admin de la modération (docs/FEEDBACK.md § Sécurité de l'admin). Le droit de modérer = posséder
 * une clé privée Nostr dont la clé publique figure dans `feedback/admins.json`. La clé privée est créée
 * ou importée dans le navigateur et reste dans localStorage (`elysee-kart.admin.v1`), SÉPARÉE de
 * l'identité de joueur ; elle ne sort que par « Exporter ». Aucun secret dans le code : sans clé listée,
 * ce module ne donne aucun pouvoir (les actions d'une clé non listée sont ignorées par les lecteurs).
 */
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { npubEncode, nsecEncode } from 'nostr-tools/nip19';
import { ADMIN_STORAGE_KEY } from './config';
import { parseSecretKey, type KeyValueStore } from './identity';
import { buildModTemplate, type ModActionKind, type SignedEvent } from './model';
import { t } from '../i18n';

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

function defaultStore(): KeyValueStore & { removeItem?(k: string): void } {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* stockage indisponible */
  }
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

export class AdminKey {
  private sk: string | null = null;

  constructor(private readonly store: KeyValueStore & { removeItem?(k: string): void } = defaultStore()) {
    try {
      const raw = JSON.parse(store.getItem(ADMIN_STORAGE_KEY) ?? 'null') as { v?: number; sk?: unknown } | null;
      if (raw && raw.v === 1 && typeof raw.sk === 'string' && /^[0-9a-f]{64}$/.test(raw.sk)) this.sk = raw.sk;
    } catch {
      this.sk = null;
    }
  }

  private save(): void {
    try {
      if (this.sk) this.store.setItem(ADMIN_STORAGE_KEY, JSON.stringify({ v: 1, sk: this.sk }));
      else if (this.store.removeItem) this.store.removeItem(ADMIN_STORAGE_KEY);
      else this.store.setItem(ADMIN_STORAGE_KEY, 'null');
    } catch {
      /* stockage indisponible : la clé vit le temps de la page */
    }
  }

  get hasKey(): boolean {
    return this.sk !== null;
  }

  /** Clé publique hex ('' sans clé). */
  get pubkey(): string {
    return this.sk ? getPublicKey(fromHex(this.sk)) : '';
  }

  /** Clé publique NIP-19 (`npub1…`) à mettre dans `feedback/admins.json` ('' sans clé). */
  get npub(): string {
    return this.sk ? npubEncode(this.pubkey) : '';
  }

  /** Crée une nouvelle clé (remplace l'éventuelle clé présente). */
  create(): string {
    this.sk = toHex(generateSecretKey());
    this.save();
    return this.npub;
  }

  /** Importe une clé (`nsec1…` ou hex) ; false si le code est invalide. */
  importKey(code: string): boolean {
    const sk = parseSecretKey(code);
    if (!sk) return false;
    this.sk = sk;
    this.save();
    return true;
  }

  /** Clé privée à sauvegarder (`nsec1…`) ; '' sans clé. */
  exportKey(): string {
    return this.sk ? nsecEncode(fromHex(this.sk)) : '';
  }

  /** Oublie la clé sur cet appareil. */
  forget(): void {
    this.sk = null;
    this.save();
  }

  /** Signe une action de modération (masquer / rétablir un retour `e` ou un auteur `p`). */
  signAction(target: { type: 'e' | 'p'; value: string }, action: ModActionKind, reason: string, nowSec = Math.floor(Date.now() / 1000)): SignedEvent {
    if (!this.sk) throw new Error(t('ad.noKey'));
    const e = finalizeEvent(buildModTemplate(target, action, reason, nowSec), fromHex(this.sk));
    return { id: e.id, pubkey: e.pubkey, created_at: e.created_at, kind: e.kind, tags: e.tags, content: e.content, sig: e.sig };
  }
}
