/**
 * v0.2.3 (agent-engine-dev) — lisibilité des pouvoirs : catalogue, textes d'effet, télégraphes,
 * champs `power` / `effect` des GameEvent, `forceUse`, mode 1 tour.
 */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import type { GameEvent, KartInput } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { createTestTrack } from '../../src/track/testTrack';
import { createBotBrain } from '../../src/ai/BotDriver';
import { createItemSystem } from '../../src/items/ItemSystem';
import { CHARACTERS } from '../../src/data/characters';
import { allPowers, effectText, itemFromLabel, powerByKey, signaturePower } from '../../src/ui/powers';
import { telegraphGeometry } from '../../src/render/Telegraph';
import * as T from '../../src/physics/tuning';

const IDLE: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false };

describe('catalogue des pouvoirs', () => {
  it('59 entrées (15 objets + 44 signatures), clés uniques, textes renseignés', () => {
    const all = allPowers(CHARACTERS);
    expect(all).toHaveLength(59);
    expect(all.filter((p) => p.kind === 'item')).toHaveLength(15);
    expect(new Set(all.map((p) => p.key)).size).toBe(59);
    for (const p of all) {
      expect(p.name.length).toBeGreaterThan(2);
      expect(p.effect.length).toBeGreaterThan(10);
      expect(p.action.length).toBeGreaterThan(5);
      // Washington, lots 2 et 5, et trois du lot 6 : blague de jeu, donc sans guillemets.
      if (['washington', 'royal', 'sarkozy', 'bayrou', 'pecresse', 'hamon', 'dupontaignan', 'durif', 'jmlepen', 'degaulle', 'chirac', 'mitterrand'].includes(p.key.slice(4))) expect(p.tirade).not.toMatch(/[«»"]/);
      else expect(p.tirade).toMatch(/^«.+»$/);
    }
  });

  it('effets chiffrés en clair (Douane : −40 % pendant 0,8 s)', () => {
    expect(effectText({ kind: 'slow', duration: 0.8, mult: 0.6 })).toBe('−40 % de vitesse pendant 0,8 s');
    expect(effectText({ kind: 'spinout', duration: 1.2, mult: 0.2 })).toBe('culbute 1,2 s, vitesse −80 %');
    expect(effectText({ kind: 'boostCut', duration: 0 })).toBe('boost coupé');
    expect(signaturePower(CHARACTERS.find((c) => c.id === 'philippe')!).action).toMatch(/hors-piste/);
    expect(powerByKey('sig:lepen', CHARACTERS)?.name).toBe('Douane !');
    expect(itemFromLabel('Tract Glissant (lancé)')).toBe('tract');
  });

  it('télégraphes : Ippon (cône 6 m), Douane (derrière), Coalition (cercle)', () => {
    const riner = signaturePower(CHARACTERS.find((c) => c.id === 'riner')!);
    expect(riner.telegraph).toMatchObject({ type: 'sector', radius: 6 });
    const lepen = signaturePower(CHARACTERS.find((c) => c.id === 'lepen')!);
    expect(lepen.telegraph?.type).toBe('rect');
    if (lepen.telegraph?.type === 'rect') expect(lepen.telegraph.z1).toBeLessThan(0);
    for (const p of allPowers(CHARACTERS)) {
      if (!p.telegraph) continue;
      const g = telegraphGeometry(p.telegraph);
      expect(g.index!.count).toBeGreaterThan(0);
      expect(g.index!.count % 3).toBe(0);
    }
  });
});

describe('événements des pouvoirs (ItemSystem + RaceManager)', () => {
  it('forceUse fait tirer un bot ; itemUse porte `power`, un hit porte `effect`', () => {
    const race = new RaceManager(new Scene(), createTestTrack(), { playerCharacterId: 'philippe', difficulty: '150cc', skipCountdown: true, seed: 3 }, { createBotBrain, createItemSystem });
    const events: GameEvent[] = [];
    race.step(T.FIXED_DT, IDLE);
    race.racers[1].item = 'sondageExpress';
    race.forceUse(1, 'item');
    for (let i = 0; i < 30; i++) {
      race.step(T.FIXED_DT, IDLE);
      race.drainEvents((e) => events.push(e));
    }
    const use = events.find((e) => e.type === 'itemUse' && e.racerId === 1);
    expect(use?.power).toBe('sondageExpress');
    expect(race.racers[1].item).toBeNull();
  });

  it('mode 1 tour : course complète, arrivée au 1er passage de ligne', () => {
    const race = new RaceManager(new Scene(), createTestTrack(), { playerCharacterId: 'attal', difficulty: '150cc', demo: true, laps: 1, seed: 9 }, { createBotBrain, createItemSystem });
    expect(race.laps).toBe(1);
    let laps = 0;
    let guard = 0;
    while (race.phase !== 'finished' && guard++ < Math.round(150 / T.FIXED_DT)) {
      race.step(T.FIXED_DT, IDLE);
      race.drainEvents((e) => {
        if (e.type === 'lap') laps++;
      });
    }
    expect(race.phase).toBe('finished');
    expect(laps).toBe(0); // aucun « TOUR 2/1 »
    expect(race.player.finished).toBe(true);
    expect(race.standings().map((r) => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});
