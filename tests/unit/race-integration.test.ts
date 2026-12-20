import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import type { GameEvent, KartInput } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { createTestTrack } from '../../src/track/testTrack';
import { createBotBrain } from '../../src/ai/BotDriver';
import { createItemSystem } from '../../src/items/ItemSystem';
import * as T from '../../src/physics/tuning';

const IDLE: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false };

describe('Intégration M2 : RaceManager + BotDriver + ItemSystem sur le circuit d’essai', () => {
  it('course de 3 tours avec compte à rebours jusqu’au classement final', () => {
    const track = createTestTrack();
    const scene = new Scene();
    const race = new RaceManager(scene, track, { playerCharacterId: 'philippe', difficulty: '150cc', demo: true, seed: 7 }, { createBotBrain, createItemSystem });
    expect(race.gates.length).toBeGreaterThanOrEqual(8);
    const counts: Record<string, number> = {};
    let guard = 0;
    const maxSteps = Math.round(300 / T.FIXED_DT);
    while (race.phase !== 'finished' && guard++ < maxSteps) {
      race.step(T.FIXED_DT, IDLE);
      race.drainEvents((e: GameEvent) => (counts[e.type] = (counts[e.type] ?? 0) + 1));
    }
    const st = race.standings();
    console.log(
      '[intégration] temps :',
      st.map((r) => `${r.rank}. ${r.character.id} ${r.finishTime.toFixed(1)}s${race.isEstimated(r.id) ? '~' : ''}`).join(' | '),
      '\n[intégration] évènements :',
      JSON.stringify(counts),
    );
    expect(race.phase).toBe('finished');
    expect(st.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(counts.countdown).toBeGreaterThanOrEqual(4);
    expect(counts.lap).toBeGreaterThanOrEqual(8);
    expect(counts.finish).toBeGreaterThanOrEqual(1);
    // le vainqueur boucle 3 tours de ~950 m en un temps plausible
    expect(st[0].finishTime).toBeGreaterThan(80);
    expect(st[0].finishTime).toBeLessThan(200);
    // au moins la moitié des concurrents arrivent réellement (pas d'estimation)
    expect(st.filter((r) => !race.isEstimated(r.id)).length).toBeGreaterThanOrEqual(4);
    race.dispose();
  }, 60_000);
});
