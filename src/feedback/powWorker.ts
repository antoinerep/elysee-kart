/**
 * Web Worker de preuve de travail NIP-13 (le minage prend 1 à 3 s : il ne doit pas figer le jeu).
 * Message entrant : `{ ev: UnsignedEvent, difficulty }` ; réponse : l'événement miné (id + tag `nonce`).
 */
import { minePow } from 'nostr-tools/nip13';
import type { UnsignedEvent } from 'nostr-tools/pure';

self.addEventListener('message', (e: MessageEvent<{ ev: UnsignedEvent; difficulty: number }>) => {
  const mined = minePow(e.data.ev, e.data.difficulty);
  self.postMessage(mined);
});
