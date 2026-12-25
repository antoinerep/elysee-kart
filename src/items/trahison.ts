/**
 * Veste Retournée (DESIGN §5.8, docs/objets-2.md §6), Coalitions seulement : le joueur rejoint l'autre camp, un bot d'en face prend
 * sa place. Ici : le tirage à part, ses verrous et le choix du bot ; l'échange lui-même est `RaceContext.switchTeams`.
 *
 * Un humain n'est jamais déplacé par un autre, un bot ne la tire ni ne l'utilise jamais. Verrou séparé des objets très rares.
 */
import type { RaceContext, RacerState } from '../core/types';
import { createRng } from '../ai/rng';
import { turncoatBot } from '../core/teams';
import * as T from '../physics/tuning';
import type { RareLocks } from './rare';

/** Décale la graine : ce tirage ne change ni la roulette, ni les autres objets, ni les bots. */
const SEED_SALT = 0x7e57e;

export class TurncoatSystem {
  /** Déjà sortie dans cette course (encore en main ou refusée comprise). */
  drawn = false;
  /** Tirages tentés (équilibrage). */
  tries = 0;
  private readonly rng: () => number;

  constructor(
    private readonly ctx: RaceContext,
    seed: number,
    private readonly rare: RareLocks,
  ) {
    this.rng = createRng((ctx.seed ?? seed) ^ SEED_SALT);
  }

  /** Le premier a entamé son dernier tour : ni tirage, ni usage (l'objet en main devient un Coalition Boost). */
  expired(): boolean {
    const { laps, racers } = this.ctx;
    if (laps === undefined) return false;
    for (let i = 0; i < racers.length; i++) if (racers[i].finished || racers[i].lap >= laps) return true;
    return false;
  }

  /** Bot qui prendrait la place du kart n° `index`, ou −1 (mode sans camps, bot au volant d'un absent, personne en face). */
  partner(index: number): number {
    const c = this.ctx;
    const r = c.racers[index];
    if (!c.switchTeams || !r.isPlayer || c.absent?.(r.id)) return -1;
    return turncoatBot(c.racers, index);
  }

  /** Tirage à part, avant la table ordinaire. Vrai : Veste Retournée. */
  draw(r: RacerState, index: number): boolean {
    const c = this.ctx;
    const allowed = c.track.allowedItems;
    if (this.drawn || r.rank < T.TRAHISON_MIN_RANK || c.arena || c.noGamble || (allowed && !allowed.includes('trahison'))) return false;
    if (c.raceTime < T.TRAHISON_MIN_RACE_TIME || !this.rare.fresh(index) || this.partner(index) < 0 || this.expired()) return false;
    this.tries++;
    if (this.rng() >= T.TRAHISON_CHANCE) return false;
    this.drawn = true;
    return true;
  }

  /** Appui : échange fait, renvoie le n° du bot ; −1 si personne ne peut prendre la place (l'objet reste en main). */
  fire(index: number): number {
    const bot = this.partner(index);
    if (bot >= 0) this.ctx.switchTeams?.(index, bot);
    return bot;
  }
}
