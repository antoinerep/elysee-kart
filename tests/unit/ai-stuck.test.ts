/** Un bot coincé entre une pile de la Porte de Brandebourg et le mur (Berlin) en ressort seul. */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import { RaceManager } from '../../src/core/RaceManager';
import { createBotBrain } from '../../src/ai/BotDriver';
import { createItemSystem } from '../../src/items/ItemSystem';
import { FIXED_DT } from '../../src/physics/tuning';
import { getTrackSampler } from '../../src/ai/trackSampler';
import { benchTracks } from './helpers/aiBench';

describe('bot coincé', () => {
  for (const side of [-1, 1])
    it(`entre pile et mur, côté ${side < 0 ? 'gauche' : 'droit'} : reparti en moins de 10 s`, () => {
      const track = benchTracks().find((t) => t.id === 'berlin')!.make();
      const rm = new RaceManager(new Scene(), track, { playerCharacterId: 'philippe', difficulty: 'elysee', demo: true, seed: 11, skipCountdown: true, bots: 1 }, { createBotBrain, createItemSystem });
      for (let i = 0; i < 4 / FIXED_DT; i++) rm.step(FIXED_DT, rm.player.input);
      const smp = getTrackSampler(track);
      for (const nose of [0.4, 0.9, 1.1]) {
        const k = rm.karts[1];
        smp.pointAt(13, side * 12.9, k.position);
        k.prevPosition.copy(k.position);
        const t = k.position.clone();
        smp.tangentAt(13, t);
        // Nez tourné vers la pile (vers le centre) ; lacet positif = vers la gauche.
        k.yaw = k.prevYaw = Math.atan2(t.x, t.z) + side * nose;
        k.velocity.set(0, 0, 0);
        k.speed = 0;
        k.boostTime = 0;
        let free = -1;
        for (let i = 0; i < 20 / FIXED_DT && free < 0; i++) {
          rm.step(FIXED_DT, rm.player.input);
          const s = track.project(k.position).t * smp.length;
          if (s > 40 && s < 400) free = i * FIXED_DT;
        }
        expect(free, `nez ${nose}`).toBeGreaterThan(0);
        expect(free, `nez ${nose}`).toBeLessThan(10);
      }
    }, 60_000);
});
