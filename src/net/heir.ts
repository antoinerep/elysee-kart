/**
 * Succession de l'hôte (DESIGN §12.2) — partie pure, testable en Node.
 *
 * Aucun vote : chaque invité calcule la même liste à partir du dernier état du salon, commun à tous. Il n'accepte un nouvel
 * hôte que s'il a lui-même perdu l'ancien ET que ce poste est le premier de SA liste qu'il puisse joindre.
 */
import type { DevicePower } from './health';

export interface HeirPlayer {
  id: string;
  host: boolean;
  power?: DevicePower;
  relay?: boolean;
}

/**
 * Successeurs possibles, dans l'ordre. En course, seuls ceux qui y roulent (`racing`) peuvent la reprendre ; un ordinateur passe avant
 * un téléphone, puis la plus petite place. Un poste relayé ne joint que l'hôte : il ne succède à personne.
 */
export function heirOrder(players: readonly HeirPlayer[], racing: ReadonlySet<string>): string[] {
  const list = players.map((p, seat) => ({ p, seat })).filter((x) => !x.p.host && x.p.relay !== true);
  const inRace = racing.size > 0 && list.some((x) => racing.has(x.p.id));
  const key = (x: { p: HeirPlayer; seat: number }): number => (inRace && !racing.has(x.p.id) ? 2000 : 0) + (x.p.power === 0 ? 1000 : 0) + x.seat;
  return list.sort((a, b) => key(a) - key(b)).map((x) => x.p.id);
}

/** Un hôte vu par l'autre : numéro d'hôte (0 = celui qui a créé le salon), invités qui lui parlent encore, identifiant. */
export interface Rival {
  e: number;
  guests: number;
  id: string;
}

/** Deux hôtes du même salon : lequel s'efface ? Même réponse des deux côtés. Un hôte sans invité cède ; sinon le plus ancien reste. */
export function yields(me: Rival, other: Rival): boolean {
  if (me.guests > 0 !== other.guests > 0) return me.guests === 0;
  if (me.e !== other.e) return me.e > other.e;
  return me.id > other.id;
}

/** Kart annoncé par un invité au nouvel hôte : id commun, x, y, z, cap, vx, vy, vz, fusée (s), étoile (s). */
export const HEIR_KART = 10;

export function parseHeirKarts(v: unknown): number[][] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 2).filter((k): k is number[] => Array.isArray(k) && k.length === HEIR_KART && k.every((x) => typeof x === 'number' && Number.isFinite(x)));
}
