/**
 * « Objets » du contre-la-montre (remplace src/items : aucune boîte, aucun objet, aucune signature) :
 * TT_BOOSTS « Petit Turbo de campagne » par humain, déclenchés sur front montant de la touche Objet.
 */
import type { ItemSystemApi, RaceContext } from '../core/types';
import { TT_BOOSTS, TT_BOOST_DURATION, TT_BOOST_MULT } from '../physics/tuning';

export const TT_BOOST_NAME = 'Petit Turbo de campagne';

export interface TimeTrialItemsApi extends ItemSystemApi {
  /** Boosts restants du concurrent `id`. */
  boostsLeft(id: number): number;
}

export function createTimeTrialItems(boosts = TT_BOOSTS): (ctx: RaceContext) => TimeTrialItemsApi {
  return (ctx: RaceContext): TimeTrialItemsApi => {
    const left: number[] = [];
    const prev: boolean[] = [];
    for (let i = 0; i < ctx.racers.length; i++) {
      left.push(ctx.racers[i].isPlayer ? boosts : 0);
      prev.push(false);
    }
    return {
      update(_dt: number, c: RaceContext): void {
        for (let i = 0; i < c.racers.length; i++) {
          const r = c.racers[i];
          const down = r.input.useItem;
          const edge = down && !prev[i];
          prev[i] = down;
          if (!edge || c.phase !== 'racing' || r.finished || left[i] <= 0 || r.kart.disabled) continue;
          left[i]--;
          r.kart.applyBoost(TT_BOOST_DURATION, TT_BOOST_MULT);
          c.emit({ type: 'boost', racerId: r.id, label: 'PETIT TURBO !', count: left[i] });
        }
      },
      boostsLeft(id: number): number {
        return left[id] ?? 0;
      },
      dispose(): void {
        /* rien */
      },
    };
  };
}
