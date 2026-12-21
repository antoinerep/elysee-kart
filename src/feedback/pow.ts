/**
 * Preuve de travail NIP-13 : dans un Web Worker quand c'est possible (navigateur), sinon en synchrone
 * (tests Node). L'événement miné garde `created_at` rafraîchi par le mineur et reçoit le tag `nonce`.
 */
import { minePow } from 'nostr-tools/nip13';
import type { UnsignedEvent } from 'nostr-tools/pure';
import type { EventTemplateLike } from './model';

export interface MinedEvent extends EventTemplateLike {
  id: string;
  pubkey: string;
}

/** Mine `t` pour la clé publique `pubkey` ; `signal` permet d'abandonner (le worker est arrêté). */
export async function minePowAsync(t: EventTemplateLike, pubkey: string, difficulty: number, signal?: AbortSignal): Promise<MinedEvent> {
  const ev: UnsignedEvent = { kind: t.kind, created_at: t.created_at, tags: t.tags.map((x) => [...x]), content: t.content, pubkey };
  if (typeof Worker === 'undefined') return minePow(ev, difficulty);
  return new Promise<MinedEvent>((resolve, reject) => {
    const w = new Worker(new URL('./powWorker.ts', import.meta.url), { type: 'module' });
    const stop = (): void => {
      w.terminate();
      reject(new Error('annulé'));
    };
    signal?.addEventListener('abort', stop, { once: true });
    w.onmessage = (e: MessageEvent<MinedEvent>) => {
      signal?.removeEventListener('abort', stop);
      w.terminate();
      resolve(e.data);
    };
    w.onerror = (e) => {
      signal?.removeEventListener('abort', stop);
      w.terminate();
      reject(new Error(e.message || 'worker PoW'));
    };
    w.postMessage({ ev, difficulty });
  });
}
