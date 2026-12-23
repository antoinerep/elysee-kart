/**
 * Mode Coalitions dans le salon en ligne (DESIGN §17.8) — partie pure, testable en Node : camp de chaque place, limite
 * de TEAM_SIZE humains par camp, arbitrage par l'hôte, lecture des valeurs venues du réseau.
 * Une « place » est un joueur du salon ou le J2 de son poste : deux places, deux choix indépendants.
 */
import type { CharacterDef, TeamChoice, TeamId } from '../core/types';
import { campOf, resolveChoice, TEAM_IDS } from '../core/teams';
import { CHARACTERS, drawable } from '../data/characters';
import { RACE_RACERS, TEAM_SIZE } from '../physics/tuning';
import type { SeatPlayer } from './seats';

export type NetMode = 'race' | 'teams';

/** Ce que l'arbitrage lit et corrige d'une place. */
export interface TeamPlace {
  char: string;
  /** Choix du joueur ; sans effet tant que son pilote a un camp. */
  team?: TeamChoice;
}

/** Une valeur inconnue est lue comme « Peu importe ». */
export function parseTeam(v: unknown): TeamChoice {
  return v === 'gauche' || v === 'droite' ? v : 'auto';
}

/** Une valeur inconnue est lue comme une course normale. */
export function parseMode(v: unknown): NetMode {
  return v === 'teams' ? 'teams' : 'race';
}

const find = (id: string): CharacterDef | undefined => CHARACTERS.find((c) => c.id === id);

/** Camp de la place : celui de son pilote s'il en a un, sinon son choix. */
export function placeTeam(p: TeamPlace): TeamChoice {
  const c = find(p.char);
  return c ? resolveChoice(c, parseTeam(p.team)) : 'auto';
}

/** Toutes les places du salon, premiers arrivés d'abord (J1 puis J2 de chaque poste). */
export function lobbyPlaces(players: readonly SeatPlayer[]): TeamPlace[] {
  return players.flatMap((p) => (p.duo ? [p, p.duo] : [p]));
}

/** Humains déjà dans le camp `t`, sans compter la place `except`. */
export function campCount(places: readonly TeamPlace[], t: TeamId, except?: TeamPlace): number {
  return places.filter((p) => p !== except && placeTeam(p) === t).length;
}

/** « Rive complète » pour la place `except` (ou pour un nouveau venu). */
export function campFull(places: readonly TeamPlace[], t: TeamId, except?: TeamPlace): boolean {
  return campCount(places, t, except) >= TEAM_SIZE;
}

/** Le pilote `id` est-il ouvert à la place `except` ? (faux : son camp est complet) */
export function driverOpen(places: readonly TeamPlace[], id: string, except?: TeamPlace): boolean {
  const c = find(id);
  const camp = c ? campOf(c) : 'sans-boussole';
  return camp === 'sans-boussole' || !campFull(places, camp, except);
}

/** Demande de camp : refusée si le camp est complet ou contraire au pilote. */
export function chooseTeam(places: readonly TeamPlace[], p: TeamPlace, t: TeamChoice): 'ok' | 'full' | 'driver' {
  const c = find(p.char);
  if (!c || campOf(c) !== 'sans-boussole') return 'driver';
  if (t !== 'auto' && campFull(places, t, p)) return 'full';
  p.team = t;
  return 'ok';
}

/**
 * Fait entrer `p` après les places `before`. Camp complet : un pilote sans boussole passe en « Peu importe » (`auto`) ;
 * un pilote à camp imposé est remplacé par un pilote sans boussole non pris (`driver`).
 */
export function fitPlace(p: TeamPlace, before: readonly TeamPlace[], taken: ReadonlySet<string>): 'ok' | 'auto' | 'driver' {
  const t = placeTeam(p);
  if (t === 'auto' || !campFull(before, t, p)) return 'ok';
  p.team = 'auto';
  if (driverOpen(before, p.char, p)) return 'auto';
  const free = CHARACTERS.find((c) => drawable(c) && !taken.has(c.id) && campOf(c) === 'sans-boussole');
  if (free) p.char = free.id;
  return 'driver';
}

/** Passage du salon en Coalitions : les TEAM_SIZE premiers de chaque camp restent. Renvoie les postes prévenus. */
export function enterTeams(players: readonly SeatPlayer[]): { peerId: string; local: number; what: 'auto' | 'driver' }[] {
  const out: { peerId: string; local: number; what: 'auto' | 'driver' }[] = [];
  const all = lobbyPlaces(players);
  const before: TeamPlace[] = [];
  for (const p of players)
    [p, p.duo].forEach((place, local) => {
      if (!place) return;
      const what = fitPlace(place, before, new Set(all.map((x) => x.char)));
      if (what !== 'ok') out.push({ peerId: p.id, local, what });
      before.push(place);
    });
  return out;
}

/** Composition décidée par l'hôte (`start`), par id global. */
export interface NetLineup {
  teams: TeamId[];
  bots: string[];
}

/** Lit `mode`, `teams` et `botChars` d'un départ à `humans` joueurs ; null = course normale ou données incohérentes. */
export function parseLineup(m: Readonly<Record<string, unknown>>, humans: number): NetLineup | null {
  if (parseMode(m.mode) !== 'teams' || !Array.isArray(m.teams) || !Array.isArray(m.botChars)) return null;
  const teams = m.teams.filter((t): t is TeamId => TEAM_IDS.includes(t as TeamId));
  const bots = m.botChars.filter((c): c is string => typeof c === 'string' && !!find(c));
  if (teams.length !== RACE_RACERS || bots.length !== RACE_RACERS - humans) return null;
  return TEAM_IDS.every((t) => teams.filter((x) => x === t).length === TEAM_SIZE) ? { teams, bots } : null;
}
