/**
 * Places (« sièges ») d'un salon en ligne — partie pure, testable en Node.
 *
 * Un poste (pair réseau) occupe 1 place, ou 2 avec l'option « 👥 2 joueurs sur ce poste » (écran partagé en ligne).
 * La course attribue les ids GLOBAUX dans l'ordre des places : pour chaque poste (hôte en premier), J1 puis J2.
 * Côté invité, la course locale est permutée pour que ses karts soient les ids locaux 0 (J1) et 1 (J2) : le reste
 * du moteur (HUD, caméras, écran partagé, records) suppose « joueurs locaux = ids 0..n-1 ».
 */
import type { TeamChoice } from '../core/types';
import { NET_LOCAL_PLAYERS_MAX, NET_MAX_HUMANS, NET_MAX_HUMANS_MOBILE_HOST, NET_NAME_MAX, RACE_RACERS } from '../physics/tuning';

/** Second joueur d'un poste (J2 local). */
export interface SeatDuo {
  name: string;
  char: string;
  assist?: boolean;
  /** Coalitions : choix de camp du J2, indépendant de celui du J1. */
  team?: TeamChoice;
}

/** Ce que `seats.ts` lit d'un joueur du salon (sous-ensemble de `LobbyPlayer`). */
export interface SeatPlayer {
  id: string;
  name: string;
  char: string;
  host: boolean;
  assist?: boolean;
  /** Coalitions : choix de camp (absent = « Peu importe »). */
  team?: TeamChoice;
  duo?: SeatDuo | null;
}

/** Une place de course : poste propriétaire + joueur local (0 = J1, 1 = J2). */
export interface Seat {
  peerId: string;
  local: number;
  name: string;
  char: string;
  assist: boolean;
  host: boolean;
  team: TeamChoice;
}

/** Places d'un salon : seule source de la limite (l'hôte la diffuse dans l'état du salon, `LobbyState.max`). */
export function roomLimit(teams: boolean, phoneHost: boolean): number {
  const max = phoneHost ? NET_MAX_HUMANS_MOBILE_HOST : NET_MAX_HUMANS;
  return teams ? Math.min(max, RACE_RACERS) : max;
}

/** Bots de la prochaine course : ils complètent à RACE_RACERS, jamais au-delà. */
export function botsFor(seats: number, wanted: boolean): number {
  return wanted ? Math.max(0, RACE_RACERS - seats) : 0;
}

/** Places occupées par un joueur du salon (1, ou 2 avec un J2). */
export function seatsOf(p: SeatPlayer): number {
  return p.duo ? 2 : 1;
}

/** Places occupées dans le salon (= humains de la prochaine course). */
export function seatCount(players: readonly SeatPlayer[]): number {
  let n = 0;
  for (const p of players) n += seatsOf(p);
  return n;
}

/** Places à plat, dans l'ordre des ids globaux de la course (poste par poste, J1 puis J2). */
export function expandSeats(players: readonly SeatPlayer[], max: number): Seat[] {
  const out: Seat[] = [];
  for (const p of players) {
    if (out.length >= max) break;
    out.push({ peerId: p.id, local: 0, name: p.name, char: p.char, assist: p.assist === true, host: p.host, team: p.team ?? 'auto' });
    if (p.duo && out.length < max) out.push({ peerId: p.id, local: 1, name: p.duo.name, char: p.duo.char, assist: p.duo.assist === true, host: p.host, team: p.duo.team ?? 'auto' });
  }
  return out;
}

/** Pilotes déjà pris dans le salon (J1 et J2 de chaque poste), sauf la place (`peerId`, `local`) indiquée. */
export function takenChars(players: readonly SeatPlayer[], exceptPeer = '', exceptLocal = -1): Set<string> {
  const s = new Set<string>();
  for (const p of players) {
    if (!(p.id === exceptPeer && exceptLocal === 0)) s.add(p.char);
    if (p.duo && !(p.id === exceptPeer && exceptLocal === 1)) s.add(p.duo.char);
  }
  return s;
}

/** Peut-on ajouter un J2 au poste `peerId` ? (déjà en duo = oui ; sinon il faut une place libre). */
export function canAddDuo(players: readonly SeatPlayer[], peerId: string, max: number): boolean {
  const p = players.find((x) => x.id === peerId);
  if (!p) return false;
  if (p.duo) return true;
  return seatCount(players) + 1 <= max;
}

/** Pseudo par défaut du J2 : « <pseudo> (J2) », tronqué à NET_NAME_MAX en gardant le suffixe. */
export function defaultDuoName(name: string): string {
  const suffix = ' (J2)';
  const base = name.trim().slice(0, Math.max(1, NET_NAME_MAX - suffix.length)).trim();
  return `${base}${suffix}`;
}

/**
 * Permutation global ↔ local d'un invité dont les karts ont les ids globaux `mine` (1 ou 2) parmi `n` karts :
 * ses karts deviennent les ids locaux 0..mine.length-1 ; les karts déplacés prennent leurs anciennes places.
 * Avec un seul kart, équivaut à `swapId(i, me)` (involution 0 ↔ me).
 */
export function localPermutation(mine: readonly number[], n: number): { toLocal: number[]; toGlobal: number[] } {
  const toGlobal: number[] = [];
  for (let i = 0; i < n; i++) toGlobal.push(i);
  const m = Math.min(mine.length, NET_LOCAL_PLAYERS_MAX, n);
  for (let l = 0; l < m; l++) {
    const j = toGlobal.indexOf(mine[l]);
    if (j < 0) continue;
    const t = toGlobal[l];
    toGlobal[l] = toGlobal[j];
    toGlobal[j] = t;
  }
  const toLocal: number[] = new Array<number>(n).fill(0);
  for (let l = 0; l < n; l++) toLocal[toGlobal[l]] = l;
  return { toLocal, toGlobal };
}
