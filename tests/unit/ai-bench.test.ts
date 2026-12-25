/**
 * Bench IA v0.3 (retour PO « les bots sont trop nuls ») — simulation headless, sans rendu.
 *
 * Par niveau : temps d'un tour départ arrêté de 4 des 7 bots d'une course par défaut, seuls en piste, sur les
 * circuits livrés, comparé à la « ligne de référence experte » (tests/unit/helpers/expertDriver.ts :
 * ligne optimale, drift violet dans chaque virage, pads, figures, départ turbo) pilotant le même perso.
 * Cibles DESIGN §6 : 50cc +16 % (v0.8, PO « bien plus lents en 50 » ; +12 % avant), 100cc +6 %, 150cc +2 %,
 * Élysée ≈ 0 % (tolérance ±2 %). Les courses complètes avec objets sont dans ai-bench-courses.test.ts.
 */
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../src/core/types';
import { createBotBrain } from '../../src/ai/BotDriver';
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
