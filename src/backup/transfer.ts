/** Sortie et entrée d'une sauvegarde : code à copier, fichier, feuille de partage, conservation par le navigateur. Aucun envoi réseau. */
import { fromBase64Url, toBase64Url } from '../custom/codec';
import { BACKUP_MAX_CHARS, backupToText, parseBackup, type BackupData, type ParseResult } from './format';

/** Code : préfixe, `z` (compressé) ou `r` (brut), base64url du même texte que le fichier. */
const CODE = /^EKS1\.([zr])([\w-]+)$/;
/** Au-delà, le code n'est plus commode à envoyer : le fichier est proposé à la place. */
export const BACKUP_MAX_CODE_CHARS = 8000;
const MAX_PASTE_CHARS = 200_000;

/** (Dé)compression ; null si le navigateur ne sait pas faire, si les données sont abîmées ou dépassent `max` octets. */
async function pipe(bytes: Uint8Array, kind: 'CompressionStream' | 'DecompressionStream', max: number): Promise<Uint8Array | null> {
  if (typeof globalThis[kind] !== 'function') return null;
  try {
    const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new globalThis[kind]('deflate-raw') as ReadableWritablePair<Uint8Array, Uint8Array<ArrayBuffer>>);
    const reader = stream.getReader();
    const parts: Uint8Array[] = [];
    let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.length;
      if (n > max) {
        void reader.cancel().catch(() => undefined);
        return null;
      }
      parts.push(value);
    }
    const out = new Uint8Array(n);
    let o = 0;
    for (const p of parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  } catch {
    return null;
  }
}

/** Code à copier (données sans fantômes) ; null s'il serait trop long. */
export async function backupToCode(data: BackupData, now = Date.now()): Promise<string | null> {
  const bytes = new TextEncoder().encode(backupToText({ ...data, ghosts: undefined }, now));
  const z = await pipe(bytes, 'CompressionStream', BACKUP_MAX_CHARS);
  const code = z ? `EKS1.z${toBase64Url(z)}` : `EKS1.r${toBase64Url(bytes)}`;
  return code.length <= BACKUP_MAX_CODE_CHARS ? code : null;
}

/** Lit le texte d'un fichier ou un code collé (espaces et retours à la ligne ajoutés par une messagerie ignorés). */
export async function readBackup(text: string): Promise<ParseResult> {
  const s = text.replace(/^\ufeff/, '').trim();
  if (!s.startsWith('EKS')) return parseBackup(s);
  if (s.length > MAX_PASTE_CHARS) return { ok: false, error: 'size' };
  const code = s.replace(/\s+/g, '');
  if (/^EKS([2-9]|\d\d)/.test(code)) return { ok: false, error: 'version' };
  const m = CODE.exec(code);
  const bytes = m && fromBase64Url(m[2]);
  const raw = m && bytes && m[1] === 'z' ? await pipe(bytes, 'DecompressionStream', BACKUP_MAX_CHARS) : bytes;
  return raw ? parseBackup(new TextDecoder().decode(raw)) : { ok: false, error: 'damaged' };
}

function backupFile(text: string, ext: 'json' | 'txt'): File {
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return new File([text], `elysee-kart-${day}.${ext}`, { type: ext === 'json' ? 'application/json' : 'text/plain' });
}

export function downloadBackup(text: string): void {
  const f = backupFile(text, 'json');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(f);
  a.download = f.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

/** Le partage de fichiers existe ici. En `.txt` : Chrome sur Android refuse de partager un `.json`. */
export function canShareBackup(): boolean {
  try {
    return typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [backupFile('', 'txt')] });
  } catch {
    return false;
  }
}

export async function shareBackup(text: string): Promise<'shared' | 'cancelled' | 'failed'> {
  try {
    await navigator.share({ files: [backupFile(text, 'txt')] });
    return 'shared';
  } catch (e) {
    return (e as { name?: string }).name === 'AbortError' ? 'cancelled' : 'failed';
  }
}

/**
 * Demande au navigateur de ne pas effacer les données du jeu. Safari et Chrome décident seuls, sans fenêtre ; Firefox en
 * ouvrirait une, donc on ne l'interroge pas. null = pas de réponse.
 */
export async function askPersist(): Promise<boolean | null> {
  try {
    if (!navigator.storage?.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return /Firefox\//.test(navigator.userAgent) ? null : await navigator.storage.persist();
  } catch {
    return null;
  }
}
