/**
 * Élysée : course complète à 8 bots avec objets sur chaque circuit — aucun NaN, aucun kart arrêté > 3 s,
 * tout le monde à l'arrivée ou dans la dernière moitié du dernier tour. (À part de ai-bench.test.ts pour que les deux
 * moitiés du bench tournent sur des machines différentes.)
 */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import { RaceManager } from '../../src/core/RaceManager';
import { createBotBrain } from '../../src/ai/BotDriver';
import { createItemSystem } from '../../src/items/ItemSystem';
import { FIXED_DT, RUBBERBAND_CAP } from '../../src/physics/tuning';
import { benchTracks } from './helpers/aiBench';
import { fixedOpponents } from './helpers/roster';

const tracks = benchTracks();

describe('Élysée — courses complètes à 8 bots avec objets', () => {
  for (const bt of tracks) {
    it(`${bt.id} : 3 tours, aucun NaN, aucun kart arrêté > 3 s, rubber-banding ≤ ${RUBBERBAND_CAP}`, () => {
      const track = bt.make();
      const rm = new RaceManager(
        new Scene(),
        track,
        { playerCharacterId: 'philippe', difficulty: 'elysee', demo: true, seed: 11, opponentIds: fixedOpponents('philippe') },
        { createBotBrain, createItemSystem: (ctx) => createItemSystem(ctx, { seed: 5 }) },
      );
      const n = rm.racers.length;
      const stuck = new Array<number>(n).fill(0);
      const maxStuck = new Array<number>(n).fill(0);
      let maxMult = 0;
      let nan = false;
      const steps = Math.round(420 / FIXED_DT);
      for (let i = 0; i < steps && rm.phase !== 'finished'; i++) {
        rm.step(FIXED_DT, rm.player.input);
        track.update?.(FIXED_DT, i * FIXED_DT);
        for (let k = 0; k < n; k++) {
          const kart = rm.karts[k];
          if (!Number.isFinite(kart.position.x) || !Number.isFinite(kart.position.z) || !Number.isFinite(kart.speed)) nan = true;
          maxMult = Math.max(maxMult, kart.externalSpeedMult);
          // Cage dorée : attente voulue (5 s), pas un bot planté.
          if (rm.raceTime > 2 && !rm.racers[k].finished && kart.cageTime <= 0 && Math.abs(kart.speed) < 2) {
            stuck[k] += FIXED_DT;
            maxStuck[k] = Math.max(maxStuck[k], stuck[k]);
          } else stuck[k] = 0;
        }
        if (nan) break;
      }
      expect(nan).toBe(false);
      expect(rm.phase).toBe('finished');
      for (let k = 0; k < n; k++) {
        // La course se clôt RESULTS_MAX_WAIT (20 s) après le joueur : un bot malchanceux peut être encore en route,
        // mais jamais bloqué ni égaré, donc dans la dernière moitié de son dernier tour.
        if (rm.isEstimated(k)) expect(rm.racers[k].progress, `${rm.racers[k].character.id} loin de l'arrivée`).toBeGreaterThan(2.5 * track.length);
        expect(maxStuck[k], `${rm.racers[k].character.id} arrêté`).toBeLessThan(3);
      }
      expect(maxMult).toBeLessThanOrEqual(RUBBERBAND_CAP + 1e-9);
    }, 600000);
  }
});
