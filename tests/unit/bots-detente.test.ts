/** Détente (50cc) : un débutant sans drift finit vers le milieu du peloton et gagne parfois (docs/BOTS-PACK.md § Détente). */
import { describe, expect, it } from 'vitest';
import { BOT_PACK_LEVELS } from '../../src/ai/aiTuning';
import { PackController } from '../../src/ai/packControl';
import { BOT_PACK_50CC_LEAD, FIXED_DT } from '../../src/physics/tuning';
import { TRACK_REGISTRY } from '../../src/track/registry';
import { beginnerRace, roadOf } from './helpers/beginnerSim';

const V = 20;
const at = (sec: number[]): { progress: number; finished: boolean }[] => sec.map((s) => ({ progress: s * V, finished: false }));

describe('Détente — peloton autour du débutant', () => {
  it('réglage réservé à la 50cc', () => {
    expect(BOT_PACK_LEVELS['50cc'].lead).toBe(BOT_PACK_50CC_LEAD);
    for (const d of ['100cc', '150cc', 'elysee'] as const) expect(BOT_PACK_LEVELS[d].lead).toBeNull();
  });

  it('trois bots au plus devant le premier humain, les autres derrière le dernier', () => {
    for (const humans of [1, 2]) {
      const pc = new PackController(8, humans, '50cc');
      pc.update(FIXED_DT, 10, at([50, humans > 1 ? 48 : 56, 55, 54, 53, 52, 51, 49]), 3, 1000, V);
      const his = Array.from(pc.hi.slice(humans)).sort((a, b) => b - a);
      expect(his.filter((h) => h > 50).length).toBeLessThanOrEqual(BOT_PACK_50CC_LEAD.leaders);
      expect(his[BOT_PACK_50CC_LEAD.leaders]).toBeLessThanOrEqual((humans > 1 ? 48 : 50) - BOT_PACK_50CC_LEAD.tailGap + 1e-9);
    }
  });

  it('dernier virage : le bot devant un débutant lève encore le pied, mais n’attaque jamais', () => {
    const end = 2900 / V;
    const ahead = new PackController(2, 1, '50cc');
    ahead.update(FIXED_DT, 100, at([end, end + 2]), 3, 1000, V);
    expect(ahead.target[1]).toBeLessThan(0);
    const behind = new PackController(2, 1, '50cc');
    behind.update(FIXED_DT, 100, at([end, end - 2.8]), 3, 1000, V);
    expect(behind.target[1]).toBe(0);
  });

  it('16 courses d’un tour : place moyenne entre 2 et 5, au moins une victoire, aucun bot à l’arrêt', () => {
    const ranks: number[] = [];
    let stuck = 0;
    let crawl = 0;
    for (const id of ['test', 'lyon']) {
      const track = TRACK_REGISTRY.find((e) => e.meta.id === id)!.create!();
      const roads = roadOf(track);
      for (let q = 0; q < 8; q++) {
        const r = beginnerRace(track, { laps: 1, seed: 501 + q, roads });
        ranks.push(r.ranks[0]);
        stuck = Math.max(stuck, r.stuck);
        crawl += r.crawl / 16;
      }
    }
    const mean = ranks.reduce((a, b) => a + b, 0) / ranks.length;
    console.info(`[détente] places ${ranks.join(' ')} : moyenne ${mean.toFixed(2)}, plus long arrêt ${stuck.toFixed(1)} s, lent ${(crawl * 100).toFixed(1)} %`);
    expect(mean).toBeGreaterThanOrEqual(2);
    expect(mean).toBeLessThanOrEqual(5);
    expect(Math.min(...ranks)).toBe(1);
    expect(stuck).toBeLessThan(3); // une perte de contrôle (objet) dure au plus ~2 s
    expect(crawl).toBeLessThan(0.06);
  }, 60000);
});
