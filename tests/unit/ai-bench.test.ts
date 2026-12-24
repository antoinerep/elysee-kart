/**
 * Bench IA v0.3 (retour PO « les bots sont trop nuls ») — simulation headless, sans rendu.
 *
 * 1. Par niveau : temps d'un tour départ arrêté des 7 bots d'une course par défaut, seuls en piste, sur les
 *    circuits livrés, comparé à la « ligne de référence experte » (tests/unit/helpers/expertDriver.ts :
 *    ligne optimale, drift violet dans chaque virage, pads, figures, départ turbo) pilotant le même perso.
 *    Cibles DESIGN §6 : 50cc +16 % (v0.8, PO « bien plus lents en 50 » ; +12 % avant), 100cc +6 %, 150cc +2 %,
 *    Élysée ≈ 0 % (tolérance ±2 %).
 * 2. Élysée : course complète à 8 bots avec objets sur chaque circuit — aucun NaN, aucun kart arrêté > 3 s,
 *    tout le monde à l'arrivée ou dans la dernière moitié du dernier tour.
 */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import type { Difficulty } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { createBotBrain } from '../../src/ai/BotDriver';
import { createItemSystem } from '../../src/items/ItemSystem';
import { FIXED_DT, RUBBERBAND_CAP } from '../../src/physics/tuning';
import { ExpertDriver } from './helpers/expertDriver';
import { benchLevel, benchTracks } from './helpers/aiBench';

const TARGETS: Readonly<Record<Difficulty, number>> = { '50cc': 0.16, '100cc': 0.06, '150cc': 0.02, elysee: 0 };
const TOLERANCE = 0.02;
const tracks = benchTracks();

describe('bench IA — écart au tour vs ligne de référence experte', () => {
  it('au moins le circuit d’essai et une ville sont construits', () => {
    expect(tracks.length).toBeGreaterThanOrEqual(2);
  });
  for (const diff of Object.keys(TARGETS) as Difficulty[]) {
    const target = TARGETS[diff];
    it(`${diff} : écart moyen ${(target * 100).toFixed(0)} % ± ${(TOLERANCE * 100).toFixed(0)} %, aucun bot bloqué`, () => {
      const r = benchLevel(diff, createBotBrain, () => new ExpertDriver(), tracks, 1);
      console.info(`${r.rows.join('\n')}\n→ ${diff} : écart moyen ${(r.mean * 100).toFixed(2)} % (cible ${(target * 100).toFixed(0)} %)`);
      expect(r.nan).toBe(false);
      expect(r.unfinished).toBe(0);
      expect(r.maxStuck).toBeLessThan(3);
      expect(Math.abs(r.mean - target)).toBeLessThanOrEqual(TOLERANCE);
    }, 600000);
  }
});

describe('Élysée — courses complètes à 8 bots avec objets', () => {
  for (const bt of tracks) {
    it(`${bt.id} : 3 tours, aucun NaN, aucun kart arrêté > 3 s, rubber-banding ≤ ${RUBBERBAND_CAP}`, () => {
      const track = bt.make();
      const rm = new RaceManager(
        new Scene(),
        track,
        { playerCharacterId: 'philippe', difficulty: 'elysee', demo: true, seed: 11 },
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
