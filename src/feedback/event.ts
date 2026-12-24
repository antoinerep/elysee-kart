/**
 * Événements Nostr signés : forme, preuve de travail, signature. Commun aux avis (`model.ts`) et aux bilans réseau
 * (`src/net/reports/`), sans texte ni langue : ce module entre aussi dans un worker.
 */
import { getPow } from 'nostr-tools/nip13';
import { verifyEvent } from 'nostr-tools/pure';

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

export function hasTag(tags: string[][], name: string, value: string): boolean {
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
