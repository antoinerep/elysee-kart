/**
 * Bots sur une route étroite au-dessus du vide (docs/circuit-tres-dur.md §5.3), circuit « Les Marches du pouvoir » : ils
 * finissent tous, tombent parfois mais pas trop, n'attendent jamais longtemps devant un balancier. Tirages fixes.
 */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import type { Difficulty, KartInput, TrackData } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { createBotBrain } from '../../src/ai/BotDriver';
import { getVoidRoad } from '../../src/ai/voidRoad';
import { createItemSystem } from '../../src/items/ItemSystem';
import { FIXED_DT, RACE_LAPS } from '../../src/physics/tuning';
import { createTrack } from '../../src/track/cities/marches';
import { PENDULUMS } from '../../src/track/props/marches/layout';
import { pendulumLateral } from '../../src/track/props/marches/pendulums';
import { getTrackEntry } from '../../src/track/registry';
import { createTestTrack } from '../../src/track/testTrack';

/** Chutes par bot et par course de 3 tours à 8 karts, objets compris. */
const GOAL: Readonly<Record<Difficulty, readonly [number, number]>> = { '50cc': [0.5, 1], '100cc': [1, 1.5], '150cc': [1, 2], elysee: [0.5, 1.5] };
const CCS = Object.keys(GOAL) as Difficulty[];
const RACES = 6;
const IDLE: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false };
const track = createTrack();

/** Une course ; `parked` : le joueur reste sur la grille, la course dure donc jusqu'au dernier bot. */
function race(tr: TrackData, difficulty: Difficulty, q: number, parked: boolean): { rm: RaceManager; longest: number } {
  const rm = new RaceManager(
    new Scene(),
    tr,
    { playerCharacterId: 'philippe', difficulty, demo: !parked, packControl: parked ? false : undefined, seed: 11 + q * 17 },
    { createBotBrain, createItemSystem: (ctx) => createItemSystem(ctx, { seed: 5 + q }) },
  );
  const still = rm.racers.map(() => 0);
  let longest = 0;
  const busy = (): boolean => rm.phase !== 'finished' && (!parked || rm.racers.some((r) => !r.isPlayer && !r.finished));
  for (let i = 0; i < 420 / FIXED_DT && busy(); i++) {
    rm.step(FIXED_DT, parked ? IDLE : rm.player.input);
    for (let k = parked ? 1 : 0; k < still.length; k++) {
      const kart = rm.karts[k];
      const stopped = rm.raceTime > 2 && !rm.racers[k].finished && kart.respawnTime <= 0 && Math.abs(kart.speed) < 2;
      still[k] = stopped ? still[k] + FIXED_DT : 0;
      longest = Math.max(longest, still[k]);
    }
  }
  return { rm, longest };
}

describe('Bots au-dessus du vide', () => {
  it('lisent la route : largeurs, quatre trous et leur élan, rythme des balanciers ; rien sur un circuit ordinaire', () => {
    expect(getVoidRoad(createTestTrack())).toBeNull();
    const vr = getVoidRoad(track)!;
    expect(vr.holes).toHaveLength(4);
    vr.holes.forEach((h, i) => {
      expect(h.lip).toBeCloseTo(track.layout.gaps[i].lip, 0);
      expect(h.end).toBeCloseTo(track.layout.gaps[i].end, 0);
      expect(h.need).toBeGreaterThan(16);
      expect(h.need).toBeLessThan(20.5); // mesuré : 18,2 à 18,4 m/s ; le bot garde 10 % au plus en réserve
    });
    expect(vr.swings).toHaveLength(PENDULUMS.length);
    vr.swings.forEach((w, i) => {
      expect(w.period).toBeCloseTo(PENDULUMS[i].period, 1);
      for (const t of [0.3, 41.7, 133.3]) expect(Math.abs(vr.swingAt(w, t) - pendulumLateral(i, t))).toBeLessThan(0.25);
    });
  });

  for (const cc of CCS)
    it(`${cc} : de ${GOAL[cc][0]} à ${GOAL[cc][1]} chutes par bot, aucun arrêt de 2 s, course finie dans les délais`, () => {
      let falls = 0;
      let bots = 0;
      let longest = 0;
      for (let q = 0; q < RACES; q++) {
        const r = race(track, cc, q, false);
        expect(r.rm.phase).toBe('finished');
        longest = Math.max(longest, r.longest);
        for (const x of r.rm.racers) {
          bots++;
          falls += x.falls ?? 0;
          // À la fermeture, un attardé est dans la fin de son dernier tour. Un peu plus large que sur les autres circuits (0,5) :
          // ici une chute fait refaire du chemin, et le plus lent des pilotes peut être tiré au sort.
          if (r.rm.isEstimated(x.id)) expect(x.progress, `${q} ${x.character.id}`).toBeGreaterThan((RACE_LAPS - 0.6) * track.length);
        }
      }
      console.info(`[bots marches] ${cc} : ${(falls / bots).toFixed(2)} chute par bot, arrêt le plus long ${longest.toFixed(1)} s`);
      expect(falls / bots).toBeGreaterThanOrEqual(GOAL[cc][0]);
      expect(falls / bots).toBeLessThanOrEqual(GOAL[cc][1]);
      expect(longest).toBeLessThan(2);
    });

  it('tous passent la ligne d’arrivée, dans les 4 cylindrées, miroir compris', () => {
    const mirror = getTrackEntry('marches')!.create!({ variant: 'mirror' });
    // Le miroir ne change ni le tracé ni les obstacles : une seule course, à la cylindrée la plus rapide à tomber.
    for (const [name, tr, cc] of [...CCS.map((c) => ['normal', track, c] as const), ['miroir', mirror, '150cc'] as const, ['tempête', createTrack({ variant: 'tempete' }), '150cc'] as const]) {
      const { rm } = race(tr, cc, 3, true);
      for (const r of rm.racers) if (!r.isPlayer) expect(r.finished && !rm.isEstimated(r.id), `${cc} ${name} ${r.character.id} à ${r.progress.toFixed(0)} m`).toBe(true);
    }
  });
});
