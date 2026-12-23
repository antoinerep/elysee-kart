/**
 * Tour bouclé « au joystick » : le pilote automatique décide d'un braquage, un pouce simulé (vitesse limitée,
 * tremblement) le traduit en pixels, et seul le résultat de la chaîne tactile (courbe + limiteur) arrive au kart.
 */
import { describe, expect, it } from 'vitest';
import { createBotBrain } from '../../src/ai/BotDriver';
import {
  JOYSTICK_DEADZONE,
  JOYSTICK_EXPO,
  JOYSTICK_RADIUS,
  STEER_EXPO_MAX,
  STEER_EXPO_MIN,
  TOUCH_STEER_RETURN_RATE,
  TOUCH_STEER_RISE_RATE,
} from '../../src/mobile/config';
import { joystickToSteer, slewSteer, steerExpo } from '../../src/mobile/touchMath';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { createTrack } from '../../src/track/cities/monistrol';
import type { TrackData } from '../../src/core/types';
import { makeContext, makeRacer } from './aiHelpers';

interface Tuning {
  expo: number;
  rise: number;
  back: number;
}
const at = (sens: number): Tuning => ({
  expo: steerExpo(JOYSTICK_EXPO, sens, STEER_EXPO_MIN, STEER_EXPO_MAX),
  rise: TOUCH_STEER_RISE_RATE * sens,
  back: TOUCH_STEER_RETURN_RATE,
});
/** Réglage précédent (premier adoucissement), pour comparaison. */
const BEFORE: Tuning = { expo: 1.7, rise: 3.5, back: 9 };

const THUMB_SPEED = 600; // px/s
const THUMB_TREMOR = 5; // px
const FRAME = 2; // pas physiques par image (60 i/s)

/** Un tour ; `tuning` null = pilote automatique branché en direct. */
function lap(track: TrackData, tuning: Tuning | null, seed = 7) {
  const kart = new Kart(track, { difficulty: '100cc' });
  const f = track.spawn.forward;
  kart.reset(track.spawn.position.clone(), Math.atan2(f.x, f.z));
  const racer = makeRacer(1, kart);
  const ctx = makeContext(track, [racer], '100cc');
  const brain = createBotBrain({ difficulty: '100cc', lineOffset: 0, seed, skill: 0.6 });
  const dt = T.FIXED_DT;
  let px = 0;
  let steer = 0;
  let dist = 0;
  let prevT = kart.trackT;
  let t = 0;
  let off = 0;
  let moved = 0;
  let drift = 0;
  for (let i = 0; dist < 1 && t < 240; i++) {
    brain.update(dt, racer, ctx);
    if (tuning) {
      if (i % FRAME === 0) {
        const want = racer.input.steer;
        const m = Math.abs(want);
        const goal =
          m < 0.02 ? 0 : Math.sign(want) * JOYSTICK_RADIUS * (JOYSTICK_DEADZONE + (1 - JOYSTICK_DEADZONE) * Math.pow(m, 1 / tuning.expo));
        const max = THUMB_SPEED * dt * FRAME;
        px += Math.max(-max, Math.min(max, goal - px));
        const tremor = THUMB_TREMOR * (0.6 * Math.sin(t * 13 + seed) + 0.4 * Math.sin(t * 29 + 2 * seed));
        const next = slewSteer(steer, joystickToSteer(px + tremor, JOYSTICK_RADIUS, JOYSTICK_DEADZONE, tuning.expo), dt * FRAME, tuning.rise, tuning.back);
        moved += Math.abs(next - steer);
        steer = next;
      }
      racer.input.steer = steer;
    }
    kart.step(dt, racer.input);
    t += dt;
    ctx.raceTime = t;
    let d = kart.trackT - prevT;
    if (d < -0.5) d += 1;
    if (d > 0.5) d -= 1;
    dist += d;
    prevT = kart.trackT;
    if (kart.grounded && kart.onSurface === 'offroad') off += dt;
    if (kart.drifting) drift += dt;
  }
  return { done: dist >= 1, t, off, drift, minis: kart.miniTurboCount, agitation: moved / t };
}

describe('tour d’un circuit sinueux au joystick (Monistrol, 100cc)', () => {
  const track = createTrack();
  const direct = lap(track, null);
  const before = lap(track, BEFORE);
  for (const sens of [1, 1.5, 0.5]) {
    it(`sensibilité ${sens * 100} % : tour bouclé, épingles tenues, drifts et mini-turbos conservés`, () => {
      const r = lap(track, at(sens));
      expect(r.done).toBe(true);
      expect(r.t).toBeLessThan(direct.t * 1.05);
      expect(r.off).toBeLessThan(1);
      expect(r.drift).toBeGreaterThan(2);
      expect(r.minis).toBeGreaterThanOrEqual(direct.minis);
    });
  }
  it('réglage par défaut : moins d’agitation du braquage qu’avant, temps au tour comparable', () => {
    const r = lap(track, at(1));
    expect(r.agitation).toBeLessThan(before.agitation);
    expect(r.t).toBeLessThan(before.t * 1.02);
  });
});
