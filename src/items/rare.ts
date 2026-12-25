/**
 * Verrous communs des objets très rares (DESIGN §5.6 et §5.7, docs/objets-2.md §2.3) : Révolution et Coup d'État. Un seul par
 * course, tous confondus : personne ne subit donc deux fois un tel coup dans la même course.
 */
import type { ItemKind, RaceContext } from '../core/types';
import * as I from './itemTuning';

export class RareLocks {
  /** Un objet très rare est sorti (encore en main compris). */
  drawn = false;
  /** Par kart : progression à la dernière boîte, tirage rare permis. */
  private readonly mark: number[] = [];
  private readonly far: boolean[] = [];

  constructor(private readonly ctx: RaceContext) {}

  /** Boîte ramassée : tourner autour d'une rangée ne donne pas de tirage rare en plus. */
  box(index: number, progress: number): void {
    this.far[index] = progress - (this.mark[index] ?? -Infinity) >= I.RARE_MIN_PROGRESS;
    this.mark[index] = progress;
  }

  /** Assez loin de la boîte précédente pour un tirage à part (Veste Retournée comprise). */
  fresh(index: number): boolean {
    return !!this.far[index];
  }

  /** Coup d'État : le repère suit la progression échangée. */
  swap(a: number, b: number): void {
    const m = this.mark[a];
    this.mark[a] = this.mark[b];
    this.mark[b] = m;
  }

  /** Tours restants au premier (0 = arrivé). */
  private leaderLeft(): number {
    if (this.ctx.laps === undefined) return Infinity;
    let best = -Infinity;
    for (const o of this.ctx.racers) if (o.progress > best) best = o.progress;
    return this.ctx.laps - best / this.ctx.track.length;
  }

  /** Le kart n° `index` peut-il tirer `kind` maintenant ? `drawn` : déjà sorti (la Fusion a son propre verrou). */
  open(index: number, kind: ItemKind, drawn = this.drawn): boolean {
    const c = this.ctx;
    // `allowedItems` : liste réduite d'un circuit (docs/objets-2.md §2.4) ; absente = tous les objets.
    const allowed = c.track.allowedItems;
    if (drawn || c.racers.length < I.RARE_MIN_KARTS || c.arena || c.noGamble || (allowed && !allowed.includes(kind))) return false;
    return !!this.far[index] && c.raceTime >= I.RARE_MIN_RACE_TIME && this.leaderLeft() >= I.RARE_DRAW_END;
  }

  /** Fin de course trop proche : l'objet en main devient un Coalition Boost. */
  expired(): boolean {
    return this.leaderLeft() < I.RARE_USE_END;
  }
}
