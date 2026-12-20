import { describe, expect, it } from 'vitest';
import type { Difficulty, RacerState } from '../../src/core/types';
import { createBotBrain } from '../../src/ai/BotDriver';
import { createItemSystem } from '../../src/items/ItemSystem';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { createTestTrack } from '../../src/track/testTrack';
import { makeContext, makeRacer } from './aiHelpers';

const ROSTER = ['lepen', 'philippe', 'attal', 'retailleau', 'melenchon', 'glucksmann', 'macron', 'merkel'];

describe('IA + objets — course de 8 bots sur le circuit d’essai', () => {
  for (const diff of ['100cc', '150cc'] as Difficulty[]) {
    it(`${diff} : 75 s sans NaN, tout le monde progresse, objets et signatures utilisés`, () => {
      const track = createTestTrack();
      const karts: Kart[] = [];
      const racers: RacerState[] = [];
      for (let i = 0; i < 8; i++) {
        const k = new Kart(track, { difficulty: diff });
        const fwd = track.spawn.forward;
        const pos = track.spawn.position.clone().addScaledVector(fwd, -6 * Math.floor(i / 2) - 3 * (i % 2));
        pos.x += (i % 2 ? 1 : -1) * 2 * -fwd.z;
        pos.z += (i % 2 ? 1 : -1) * 2 * fwd.x;
        k.reset(pos, Math.atan2(fwd.x, fwd.z));
        karts.push(k);
        const r = makeRacer(i, k, ROSTER[i]);
        r.isPlayer = false;
        racers.push(r);
      }
      const ctx = makeContext(track, racers, diff);
      const items = createItemSystem(ctx, { seed: 7 });
      const brains = racers.map((_, i) =>
        createBotBrain({ difficulty: diff, lineOffset: ((i % 5) - 2) * 2, seed: 100 + i, skill: i / 7 }),
      );
      const prevT = karts.map((k) => k.trackT);
      const dist = karts.map(() => 0);
      const dt = T.FIXED_DT;
      for (let step = 0; step < 75 * 120; step++) {
        for (let i = 0; i < 8; i++) brains[i].update(dt, racers[i], ctx);
        for (let i = 0; i < 8; i++) karts[i].step(dt, racers[i].input);
        items.update(dt, ctx);
        for (let i = 0; i < 8; i++) {
          let d = karts[i].trackT - prevT[i];
          if (d < -0.5) d += 1;
          if (d > 0.5) d -= 1;
          dist[i] += d;
          prevT[i] = karts[i].trackT;
          racers[i].progress = dist[i] * track.length;
          racers[i].signatureCharge = Math.min(1, racers[i].signatureCharge + dt / 15);
        }
        const order = racers.map((r) => r).sort((a, b) => b.progress - a.progress);
        order.forEach((r, k) => (r.rank = k + 1));
        ctx.raceTime += dt;
        if (step % 6 === 0) items.render?.(0.5, ctx.raceTime);
      }
      for (let i = 0; i < 8; i++) {
        expect(Number.isFinite(karts[i].position.x)).toBe(true);
        expect(dist[i]).toBeGreaterThan(1.2); // > 1 tour en 75 s malgré les objets
      }
      const types = new Set(ctx.events.map((e) => e.type));
      expect(types.has('itemUse')).toBe(true);
      expect(types.has('signature')).toBe(true);
      expect(ctx.events.filter((e) => e.type === 'signature').length).toBeGreaterThanOrEqual(8);
      items.dispose();
    });
  }
});
