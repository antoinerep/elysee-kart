/**
 * Partage d'un fantôme par lien `?ghost=<base64url>` : binaire du fantôme compressé « deflate-raw »
 * (CompressionStream, si disponible et plus court), préfixé `z` (compressé) ou `r` (brut).
 * Au-delà de GHOST_MAX_LINK_CHARS → refusé (« fantôme trop long »).
 */
import { GHOST_MAX_LINK_CHARS } from '../physics/tuning';
import { decodeGhostBytes, encodeGhostBytes, fromBase64Url, toBase64Url, type GhostData } from './GhostData';

export const GHOST_URL_PARAM = 'ghost';

type StreamCtor = new (format: 'deflate-raw') => { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array> };

async function pipe(bytes: Uint8Array, ctorName: 'CompressionStream' | 'DecompressionStream'): Promise<Uint8Array | null> {
  const Ctor = (globalThis as unknown as Record<string, StreamCtor | undefined>)[ctorName];
  if (!Ctor) return null;
  try {
    const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new Ctor('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

export interface GhostLinkResult {
  ok: boolean;
  /** Paramètre `ghost` (sans URL) si ok. */
  param: string;
  /** URL complète si ok. */
  url: string;
  /** Longueur du paramètre (diagnostic). */
  length: number;
}

/** Paramètre `ghost` d'un fantôme. */
export async function encodeGhostParam(g: GhostData): Promise<string> {
  const raw = encodeGhostBytes(g);
  const z = await pipe(raw, 'CompressionStream');
  return z && z.length < raw.length ? `z${toBase64Url(z)}` : `r${toBase64Url(raw)}`;
}

export async function decodeGhostParam(param: string): Promise<GhostData | null> {
  if (param.length < 2 || param.length > GHOST_MAX_LINK_CHARS * 2) return null;
  const bytes = fromBase64Url(param.slice(1));
  if (!bytes) return null;
  if (param[0] === 'r') return decodeGhostBytes(bytes);
  if (param[0] !== 'z') return null;
  const raw = await pipe(bytes, 'DecompressionStream');
  return raw ? decodeGhostBytes(raw) : null;
}

/** Lien de partage (`base` = URL de la page). */
export async function makeGhostLink(g: GhostData, base: string): Promise<GhostLinkResult> {
  const param = await encodeGhostParam(g);
  if (param.length > GHOST_MAX_LINK_CHARS) return { ok: false, param: '', url: '', length: param.length };
  const u = new URL(base);
  u.search = '';
  u.hash = '';
  u.searchParams.set(GHOST_URL_PARAM, param);
  return { ok: true, param, url: u.toString(), length: param.length };
}
