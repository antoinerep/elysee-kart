/** Codes de salon (DESIGN §12.2.2) : 5 lettres sans I ni O ; liens `?room=XXXXX` ou `#/salon/XXXXX`. */
import { NET_ROOM_ALPHABET, NET_ROOM_CODE_LEN, NET_ROOM_NAMESPACE } from '../physics/tuning';

export function generateRoomCode(rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < NET_ROOM_CODE_LEN; i++) s += NET_ROOM_ALPHABET[Math.floor(rand() * NET_ROOM_ALPHABET.length) % NET_ROOM_ALPHABET.length];
  return s;
}

/** Normalise une saisie (casse, espaces, O→… non : lettres hors alphabet refusées). null si invalide. */
export function normalizeRoomCode(raw: string): string | null {
  const s = raw.trim().toUpperCase().replace(/[^A-Z]/g, '');
  if (s.length !== NET_ROOM_CODE_LEN) return null;
  for (const c of s) if (!NET_ROOM_ALPHABET.includes(c)) return null;
  return s;
}

/** Id de room réseau (espace de noms figé : les versions du protocole se rencontrent et se refusent poliment). */
export function roomId(code: string): string {
  return `elysee-kart/v${NET_ROOM_NAMESPACE}/${code}`;
}

/** Code de salon présent dans l'URL (`?room=` ou `#/salon/`), sinon null. */
export function roomFromUrl(href: string): string | null {
  try {
    const u = new URL(href);
    const q = u.searchParams.get('room');
    if (q) return normalizeRoomCode(q);
    const m = /#\/salon\/([A-Za-z]+)/.exec(u.hash);
    return m ? normalizeRoomCode(m[1]) : null;
  } catch {
    return null;
  }
}

/** Lien d'invitation (conserve `?net=` éventuel pour les tests). */
export function inviteLink(href: string, code: string): string {
  const u = new URL(href);
  u.hash = '';
  u.searchParams.set('room', code);
  return u.toString();
}
