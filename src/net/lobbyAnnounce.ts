/**
 * Annonces de la liste publique des salons (docs/research-public-lobby.md) — partie pure, testable :
 * noms de salon générés (jamais de texte libre), schéma JSON en liste blanche, validation stricte côté lecteur.
 * Transport : `lobbyDirectory.ts` (Nostr kind 30078, ou BroadcastChannel en test).
 */
import { NET_LOBBY_STALE, NET_MAX_HUMANS, NET_PROTOCOL_VERSION } from '../physics/tuning';
import { normalizeRoomCode } from './roomCode';

/** Tag `t` des annonces (le `v1` permet de casser le schéma plus tard). */
export const LOBBY_TAG = 'elysee-kart-lobby-v1';
/** Kind Nostr NIP-78 (données applicatives, remplaçable adressable). */
export const LOBBY_KIND = 30078;
/** Version de build comparée par les lecteurs (protocole réseau : seuls les salons compatibles s'affichent). */
export const LOBBY_BUILD = `p${NET_PROTOCOL_VERSION}`;

const NAME_A = ['Commission', 'Séance', 'Cabinet', 'Conseil', 'Comité', 'Congrès', 'Tribune', 'Motion'] as const;
const NAME_B = [
  'des Baguettes',
  'du Fromage',
  'des Pavés',
  'de la Rentrée',
  'du Perchoir',
  'des Amendements',
  'du Remaniement',
  'de la Cohabitation',
  'du Quinquennat',
  'des Territoires',
  'du Bitume',
  'de la Buvette',
] as const;

/** Nom de salon généré : « Commission du Perchoir 42 ». */
export function generateRoomName(rand: () => number = Math.random): string {
  const a = NAME_A[Math.floor(rand() * NAME_A.length) % NAME_A.length];
  const b = NAME_B[Math.floor(rand() * NAME_B.length) % NAME_B.length];
  const n = 1 + (Math.floor(rand() * 99) % 99);
  return `${a} ${b} ${n}`;
}

/** Vrai seulement pour un nom que `generateRoomName` peut produire (bloque tout texte libre). */
export function isGeneratedRoomName(s: string): boolean {
  const m = /^(.+) (\d{1,2})$/.exec(s);
  if (!m) return false;
  const n = Number(m[2]);
  if (n < 1 || n > 99 || String(n) !== m[2]) return false;
  for (const a of NAME_A) for (const b of NAME_B) if (m[1] === `${a} ${b}`) return true;
  return false;
}

export interface RoomAnnouncement {
  v: 1;
  code: string;
  name: string;
  /** Id du pilote de l'hôte (validé contre le roster). */
  host: string;
  /** Id du circuit (validé contre le registre). */
  track: string;
  players: number;
  max: number;
  state: 'lobby' | 'racing';
  build: string;
}

/** Salon tel qu'affiché dans la liste (annonce validée + horodatage). */
export interface PublicRoom extends RoomAnnouncement {
  /** Date de l'annonce (s Unix). */
  at: number;
}

export interface AnnounceValidation {
  characters: ReadonlySet<string>;
  tracks: ReadonlySet<string>;
}

/** Valide une annonce reçue (contenu JSON brut + date + expiration). null si invalide, périmée ou incompatible. */
export function parseAnnouncement(content: string, createdAt: number, expiration: number | null, nowSec: number, ok: AnnounceValidation): PublicRoom | null {
  if (content.length > 600) return null;
  if (!(createdAt > nowSec - NET_LOBBY_STALE) || createdAt > nowSec + 30) return null;
  if (expiration !== null && expiration <= nowSec) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(content);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (o.v !== 1 || o.build !== LOBBY_BUILD) return null;
  const code = typeof o.code === 'string' ? normalizeRoomCode(o.code) : null;
  if (!code || code !== o.code) return null;
  if (typeof o.name !== 'string' || !isGeneratedRoomName(o.name)) return null;
  if (typeof o.host !== 'string' || !ok.characters.has(o.host)) return null;
  if (typeof o.track !== 'string' || !ok.tracks.has(o.track)) return null;
  const max = o.max;
  const players = o.players;
  if (typeof max !== 'number' || !Number.isInteger(max) || max < 2 || max > NET_MAX_HUMANS) return null;
  if (typeof players !== 'number' || !Number.isInteger(players) || players < 1 || players > max) return null;
  if (o.state !== 'lobby' && o.state !== 'racing') return null;
  return { v: 1, code, name: o.name, host: o.host, track: o.track, players, max, state: o.state, build: LOBBY_BUILD, at: createdAt };
}

/** Garde l'annonce la plus récente par code, trie (salons ouverts d'abord, puis les plus récents). */
export function mergeRoom(list: Map<string, PublicRoom>, r: PublicRoom): void {
  const cur = list.get(r.code);
  if (!cur || cur.at <= r.at) list.set(r.code, r);
}

export function sortedRooms(list: Map<string, PublicRoom>, nowSec: number, max: number): PublicRoom[] {
  const out: PublicRoom[] = [];
  for (const [code, r] of list) {
    if (r.at <= nowSec - NET_LOBBY_STALE) list.delete(code);
    else out.push(r);
  }
  out.sort((a, b) => Number(a.state === 'racing' || a.players >= a.max) - Number(b.state === 'racing' || b.players >= b.max) || b.at - a.at);
  return out.slice(0, max);
}
