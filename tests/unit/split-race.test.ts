/**
 * RaceManager générique sur plusieurs humains (`humanIds`) : base de l'écran partagé et du mode en ligne.
 */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import type { KartInput } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import * as T from '../../src/physics/tuning';
import { ringTrack } from './helpers/ringTrack';

const IDLE: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false };
const GAS: KartInput = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };

describe('Course à 2 humains', () => {
  it('2 humains + 6 bots, pilotes distincts, humains derrière la grille', () => {
    const race = new RaceManager(new Scene(), ringTrack(), { playerCharacterId: 'philippe', coPlayerCharacterIds: ['macron'], difficulty: '150cc' });
    expect(race.racers).toHaveLength(T.RACE_RACERS);
    expect(race.humanIds).toEqual([0, 1]);
    expect(race.racers[0].isPlayer).toBe(true);
    expect(race.racers[1].isPlayer).toBe(true);
    expect(race.racers[1].character.id).toBe('macron');
    for (let i = 2; i < race.racers.length; i++) expect(race.racers[i].isPlayer).toBe(false);
    const ids = race.racers.map((r) => r.character.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([race.racers[0].rank, race.racers[1].rank].sort()).toEqual([7, 8]);
  });

  it('les deux humains sont pilotés indépendamment, jamais par l’IA ni le rubber-band', () => {
    const race = new RaceManager(new Scene(), ringTrack(), {
      playerCharacterId: 'philippe',
      coPlayerCharacterIds: ['macron'],
      difficulty: '150cc',
      skipCountdown: true,
      bots: 0,
    });
    expect(race.racers).toHaveLength(2);
    const n = Math.round(2 / T.FIXED_DT);
    for (let i = 0; i < n; i++) race.step(T.FIXED_DT, GAS, [IDLE]);
    expect(race.karts[0].speed).toBeGreaterThan(5);
    expect(Math.abs(race.karts[1].speed)).toBeLessThan(0.5);
    for (let i = 0; i < n; i++) race.step(T.FIXED_DT, IDLE, [GAS]);
    expect(race.karts[1].speed).toBeGreaterThan(5);
    expect(race.karts[0].externalSpeedMult).toBe(1);
    expect(race.karts[1].externalSpeedMult).toBe(1);
  });

  it('solo : comportement historique (1 humain, joueur 8e sur la grille)', () => {
    const race = new RaceManager(new Scene(), ringTrack(), { playerCharacterId: 'philippe', difficulty: '150cc' });
    expect(race.humanIds).toEqual([0]);
    expect(race.racers[0].rank).toBe(8);
    expect(race.isHuman(1)).toBe(false);
  });
});
