/**
 * Implémentations de repli utilisées tant que src/ai/BotDriver.ts et src/items/ItemSystem.ts
 * n'existent pas (même technique que testTrack en M1), et pour l'autopilote du joueur après l'arrivée.
 * Bot minimal : suit la ligne centrale avec un regard en avant et un décalage latéral, plein gaz.
 */
import { Vector3 } from 'three';
import type { BotBrain, Difficulty, ItemSystemApi, RaceContext, RacerState } from './types';

export type BotBrainFactory = (opts: { difficulty: Difficulty; lineOffset: number; seed: number; skill: number }) => BotBrain;
export type ItemSystemFactory = (ctx: RaceContext) => ItemSystemApi;

const _target = new Vector3();
const LOOKAHEAD_M = 14;
const STEER_GAIN = 2.2;

function wrap(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export const createStubBotBrain: BotBrainFactory = (opts) => {
  const offset = opts.lineOffset;
  return {
    update(_dt: number, racer: RacerState, ctx: RaceContext): void {
      const tr = ctx.track;
      const k = racer.kart;
      const p = tr.project(k.position);
      const t = (p.t + LOOKAHEAD_M / tr.length) % 1;
      tr.centerline.getPointAt(t, _target);
      // décalage latéral (droite = (-tz, 0, tx)) en gardant la tangente locale approximée
      const tx = p.tangent.x;
      const tz = p.tangent.z;
      _target.x += -tz * offset;
      _target.z += tx * offset;
      const want = Math.atan2(_target.x - k.position.x, _target.z - k.position.z);
      const err = wrap(want - k.yaw);
      const inp = racer.input;
      if (ctx.phase === 'countdown') {
        inp.throttle = 0;
        inp.steer = 0;
        return;
      }
      inp.steer = Math.max(-1, Math.min(1, -err * STEER_GAIN));
      inp.throttle = 1;
      inp.brake = 0;
      inp.drift = false;
      inp.trick = false;
      inp.useItem = false;
      inp.useSignature = false;
    },
  };
};

export const createStubItemSystem: ItemSystemFactory = () => ({
  update(): void {
    /* pas d'objets tant que src/items/ItemSystem.ts n'existe pas */
  },
  dispose(): void {
    /* rien */
  },
});
