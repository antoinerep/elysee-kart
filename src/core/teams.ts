/**
 * Mode Coalitions (DESIGN §17) — camps, composition, grille, points, et le test « alliés ? » partagé par les objets,
 * les pouvoirs, les bots et les chocs. Hors de ce mode aucun kart n'a de `team` : tous les tests répondent « non ».
 */
import type { Camp, CharacterDef, RacerState, TeamChoice, TeamId } from './types';
import { CHARACTERS, drawable } from '../data/characters';
import { TEAM_LEAD_HOLD, TEAM_LEAD_MSG_GAP, TEAM_LEAD_MSG_START, TEAM_POINTS, TEAM_SIZE } from '../physics/tuning';
import { mulberry32 } from './rng';

export const TEAM_IDS: readonly TeamId[] = ['gauche', 'droite'];
export const TEAM_CHOICES: readonly TeamChoice[] = ['gauche', 'auto', 'droite'];

/** Décale la graine : le tirage des camps ne rejoue pas la suite des bots ni celle des objets. */
const TEAM_SEED_SALT = 0x7ea35;

export function campOf(c: CharacterDef): Camp {
  return c.camp ?? 'sans-boussole';
}

/** Camp reçu du réseau : valide ? */
export function isTeam(v: unknown): v is TeamId {
  return v === 'gauche' || v === 'droite';
}

export function otherTeam(t: TeamId): TeamId {
  return t === 'gauche' ? 'droite' : 'gauche';
}

type Side = { readonly team?: TeamId; readonly id?: number; readonly fused?: number } | null | undefined;

/** Deux karts différents du même camp, ou accrochés l'un à l'autre (Fusion). Aucune allocation : appelé dans la boucle chaude. */
export function allied(a: Side, b: Side): boolean {
  return !!a && !!b && a !== b && ((a.team !== undefined && a.team === b.team) || (a.fused !== undefined && a.fused === b.id));
}

/** Même test à partir des ids de course (−1 ou inconnu : jamais allié). */
export function alliedIds(racers: readonly RacerState[], a: number, b: number): boolean {
  return a !== b && allied(racers[a], racers[b]);
}

/** Camp effectif d'un joueur : celui du pilote s'il en a un, sinon son choix. */
export function resolveChoice(c: CharacterDef, choice: TeamChoice | undefined): TeamChoice {
  const camp = campOf(c);
  return camp === 'sans-boussole' ? (choice ?? 'auto') : camp;
}

export interface TeamLineup {
  /** Camp de chaque kart, par id (humains d'abord, puis bots). */
  teams: TeamId[];
  /** Pilotes des bots, dans l'ordre de tirage. */
  bots: CharacterDef[];
}

/** Composition 4 contre 4 (DESIGN §17.1) ; même graine et mêmes humains = même résultat. */
export function composeTeams(humans: readonly CharacterDef[], choices: readonly TeamChoice[], seed: number, roster: readonly CharacterDef[] = CHARACTERS): TeamLineup {
  const rnd = mulberry32(seed ^ TEAM_SEED_SALT);
  const count: Record<TeamId, number> = { gauche: 0, droite: 0 };
  const least = (): TeamId => (count.gauche === count.droite ? (rnd() < 0.5 ? 'gauche' : 'droite') : count.gauche < count.droite ? 'gauche' : 'droite');
  const teams: TeamId[] = [];
  const join = (id: number, t: TeamId): void => {
    // Camp plein : ne peut venir que d'un appelant qui n'a pas appliqué la limite de TEAM_SIZE humains par camp.
    const to = count[t] < TEAM_SIZE ? t : otherTeam(t);
    teams[id] = to;
    count[to]++;
  };
  const wish = humans.map((c, i) => resolveChoice(c, choices[i]));
  wish.forEach((w, i) => w !== 'auto' && join(i, w));
  wish.forEach((w, i) => w === 'auto' && join(i, least()));

  const taken = new Set(humans.map((c) => c.id));
  const pool = roster.filter((c) => drawable(c) && !c.custom && !taken.has(c.id));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const bots: CharacterDef[] = [];
  for (const c of pool) {
    if (teams.length >= TEAM_SIZE * 2) break;
    const camp = campOf(c);
    if (camp !== 'sans-boussole' && count[camp] >= TEAM_SIZE) continue;
    join(teams.length, camp === 'sans-boussole' ? least() : camp);
    bots.push(c);
  }
  return { teams, bots };
}

/**
 * Place de grille (0 = pole) de chaque id : camps A B B A A B B A, A = camp du premier humain de `humanOrder`.
 * Chaque humain prend la place libre la plus reculée de son camp, les bots remplissent le reste depuis la pole.
 */
export function teamGrid(teams: readonly TeamId[], humanOrder: readonly number[]): number[] {
  const n = teams.length;
  const a = teams[humanOrder[0] ?? 0];
  const camp: TeamId[] = [];
  for (let s = 0; s < n; s++) camp.push(s % 4 === 0 || s % 4 === 3 ? a : otherTeam(a));
  const slots = new Array<number>(n).fill(-1);
  const free = new Array<boolean>(n).fill(true);
  const take = (id: number, slot: number): void => {
    slots[id] = slot;
    free[slot] = false;
  };
  for (const id of humanOrder) {
    for (let s = n - 1; s >= 0; s--)
      if (free[s] && camp[s] === teams[id]) {
        take(id, s);
        break;
      }
  }
  for (let id = 0; id < n; id++) {
    if (slots[id] >= 0) continue;
    take(id, camp.findIndex((c, s) => free[s] && c === teams[id]));
  }
  return slots;
}

/** Rang de `o` parmi les seuls adversaires de `r` (1 = le mieux classé). Mode Coalitions uniquement. */
export function opponentRank(racers: readonly RacerState[], r: RacerState, o: RacerState): number {
  let n = 1;
  for (let i = 0; i < racers.length; i++) if (racers[i].team !== r.team && racers[i].rank < o.rank) n++;
  return n;
}

/** Nombre d'adversaires classés devant `r` ; sans équipes, tous ceux qui le précèdent. */
export function opponentsAhead(racers: readonly RacerState[], r: RacerState): number {
  return r.team === undefined ? r.rank - 1 : opponentRank(racers, r, r) - 1;
}

/** Deux joueurs du même poste seront-ils alliés ? « Peu importe » va toujours en face (règle 2 de `composeTeams`). */
export function duoAllied(a: TeamChoice, b: TeamChoice): boolean {
  return a !== 'auto' && a === b;
}

/** Points d'une place (1..8). */
export function teamPoints(rank: number): number {
  return TEAM_POINTS[rank - 1] ?? 0;
}

/** Score d'un camp d'après les places actuelles. */
export function teamScore(racers: readonly RacerState[], team: TeamId): number {
  let s = 0;
  for (let i = 0; i < racers.length; i++) if (racers[i].team === team) s += teamPoints(racers[i].rank);
  return s;
}

/** Score du camp `team` si les karts `a` et `b` échangeaient leur camp. Sans allocation. */
export function teamScoreAfter(racers: readonly RacerState[], a: number, b: number, team: TeamId): number {
  let s = 0;
  for (let i = 0; i < racers.length; i++) {
    const t = racers[i === a ? b : i === b ? a : i].team;
    if (t === team) s += teamPoints(racers[i].rank);
  }
  return s;
}

/**
 * Veste Retournée (DESIGN §5.8) : bot d'en face qui prendrait la place du kart `index`, −1 s'il n'y en a pas. Jamais un humain, jamais
 * un kart arrivé. Le plus proche au classement ; à égalité un pilote « Sans boussole », puis le mieux classé. Sans allocation.
 */
export function turncoatBot(racers: readonly RacerState[], index: number): number {
  const r = racers[index];
  if (!r || r.team === undefined) return -1;
  let best = -1;
  let score = Infinity;
  for (let i = 0; i < racers.length; i++) {
    const o = racers[i];
    if (o.isPlayer || o.finished || o.team === undefined || o.team === r.team) continue;
    // Écart de places d'abord, puis le camp du pilote (½), puis le rang (toujours < ½).
    const s = Math.abs(o.rank - r.rank) + (campOf(o.character) === 'sans-boussole' ? 0 : 0.5) + o.rank * 0.01;
    if (s < score) {
      score = s;
      best = i;
    }
  }
  return best;
}

/**
 * Annonce des changements de tête (DESIGN §17.7) : l'avance doit tenir TEAM_LEAD_HOLD, au plus un message toutes les
 * TEAM_LEAD_MSG_GAP, aucun avant TEAM_LEAD_MSG_START. Temps = `raceTime`, donc rien ne court en pause. Sans allocation.
 */
export class LeadWatch {
  /** Dernier camp connu en tête du public : annoncé, ou en tête pendant le silence du départ. */
  private known: TeamId | null = null;
  private leader: TeamId | null = null;
  private since = 0;
  private lastMsg = -Infinity;

  reset(): void {
    this.known = this.leader = null;
    this.lastMsg = -Infinity;
  }

  /** Camp à annoncer à cet instant, sinon null. */
  update(raceTime: number, gauche: number, droite: number): TeamId | null {
    const t: TeamId = gauche > droite ? 'gauche' : 'droite';
    if (t !== this.leader) {
      this.leader = t;
      this.since = raceTime;
    }
    if (t === this.known || raceTime - this.since < TEAM_LEAD_HOLD) return null;
    if (raceTime < TEAM_LEAD_MSG_START || this.known === null) {
      this.known = t;
      return null;
    }
    if (raceTime - this.lastMsg < TEAM_LEAD_MSG_GAP) return null;
    this.known = t;
    this.lastMsg = raceTime;
    return t;
  }
}
