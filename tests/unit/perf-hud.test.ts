/**
 * Perf (agent-engine-dev) — le HUD n'écrit dans le DOM que si une valeur affichée change
 * (pas de reflow / recalcul de style à chaque frame pour rien).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { Scene } from 'three';
import { counter, installFakeDom, FakeElement } from './helpers/fakeDom';
import { ringTrack } from './helpers/ringTrack';
import type { KartInput } from '../../src/core/types';
import * as T from '../../src/physics/tuning';

beforeAll(() => installFakeDom());

const GAS: KartInput = { steer: 0.2, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };

describe('HUD : écritures DOM', () => {
  it('aucune écriture quand rien ne change, peu d’écritures par frame en course', async () => {
    const { Hud } = await import('../../src/ui/Hud');
    const { RaceManager } = await import('../../src/core/RaceManager');
    const root = new FakeElement('div') as unknown as HTMLElement;
    const hud = new Hud(root);
    const race = new RaceManager(new Scene(), ringTrack(), { playerCharacterId: 'philippe', difficulty: '150cc', skipCountdown: true });
    hud.bind(race);
    hud.showRace(true);
    // course figée (pause) : premières frames = rendu initial, ensuite plus rien
    for (let i = 0; i < 30; i++) hud.update(1 / 60, race, 60);
    counter.writes = 0;
    counter.log.length = 0;
    for (let i = 0; i < 120; i++) hud.update(1 / 60, race, 60);
    expect(counter.log).toEqual([]);

    // en course : chrono + vitesse changent, mais pas tout le HUD
    for (let i = 0; i < 120; i++) race.step(T.FIXED_DT, GAS);
    counter.writes = 0;
    const frames = 120;
    for (let f = 0; f < frames; f++) {
      race.step(T.FIXED_DT, GAS);
      race.step(T.FIXED_DT, GAS);
      hud.update(1 / 60, race, 60 + (f % 7)); // FPS qui fluctue : rafraîchi à 4 Hz seulement
    }
    const perFrame = counter.writes / frames;
    expect(perFrame).toBeGreaterThan(1 / 4); // le chrono avance, 20 écritures par seconde (le test mesure bien quelque chose)
    expect(perFrame).toBeLessThan(2);
    expect(counter.log.filter((l) => l.includes('FPS')).length).toBeLessThanOrEqual(Math.ceil((frames / 60) * 4) + 1);
  });
});
