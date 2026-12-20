import { describe, expect, it } from 'vitest';
import { Input, createTouchState, fuseTouchInput } from '../../src/core/Input';
import type { KartInput } from '../../src/core/types';
import { autoThrottle, joystickToSteer, landscapeTiltDeg, swipeToTrick, tiltToSteer } from '../../src/mobile/touchMath';
import { isTouchDevice, mobileParam, shouldUseMobile } from '../../src/mobile/detect';
import { parseQuality, QUALITY_PRESETS } from '../../src/mobile/quality';
import { buildServiceWorker } from '../../src/mobile/swTemplate';

const neutral = (): KartInput => ({ steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false });

function fakeInput(): Input {
  return new Input(new EventTarget() as unknown as Window);
}

describe('joystick → braquage', () => {
  it('zone morte : petits déplacements = 0', () => {
    expect(joystickToSteer(0, 70, 0.12)).toBe(0);
    expect(joystickToSteer(8, 70, 0.12)).toBe(0);
    expect(joystickToSteer(-8, 70, 0.12)).toBe(0);
  });
  it('continu en sortie de zone morte, saturé au rayon et au-delà', () => {
    expect(joystickToSteer(70 * 0.12 + 0.01, 70, 0.12)).toBeLessThan(0.01);
    expect(joystickToSteer(70, 70, 0.12)).toBe(1);
    expect(joystickToSteer(-500, 70, 0.12, 1.35)).toBe(-1);
  });
  it('monotone et symétrique, courbe expo plus douce au centre', () => {
    let prev = 0;
    for (let dx = 0; dx <= 80; dx += 4) {
      const s = joystickToSteer(dx, 70, 0.12, 1.35);
      expect(s).toBeGreaterThanOrEqual(prev);
      expect(joystickToSteer(-dx, 70, 0.12, 1.35)).toBeCloseTo(-s, 10);
      prev = s;
    }
    expect(joystickToSteer(35, 70, 0.12, 1.35)).toBeLessThan(joystickToSteer(35, 70, 0.12, 1));
  });
});

describe('gestes et gyroscope', () => {
  it('glissé → figure', () => {
    expect(swipeToTrick(5, 5, 36)).toBeNull();
    expect(swipeToTrick(0, -50, 36)).toBe('frontflip');
    expect(swipeToTrick(0, 50, 36)).toBe('backflip');
    expect(swipeToTrick(-60, 10, 36)).toBe('rollLeft');
    expect(swipeToTrick(60, -10, 36)).toBe('rollRight');
  });
  it('inclinaison en paysage : signe selon le sens de l’écran', () => {
    expect(landscapeTiltDeg(10, 0, 90)).toBeCloseTo(10, 6);
    expect(landscapeTiltDeg(10, 0, 270)).toBeCloseTo(-10, 6);
    expect(landscapeTiltDeg(10, 0, -90)).toBeCloseTo(-10, 6);
    expect(landscapeTiltDeg(0, 20, 0)).toBeCloseTo(20, 6);
  });
  it('inclinaison → braquage avec zone morte et saturation', () => {
    expect(tiltToSteer(1, 28, 2.5)).toBe(0);
    expect(tiltToSteer(28, 28, 2.5)).toBe(1);
    expect(tiltToSteer(-60, 28, 2.5)).toBe(-1);
    expect(tiltToSteer(15.25, 28, 2.5)).toBeCloseTo(0.5, 6);
  });
  it('accélération auto : seulement en course, coupée par le frein', () => {
    expect(autoThrottle(true, 'countdown', false)).toBe(0);
    expect(autoThrottle(true, 'racing', false)).toBe(1);
    expect(autoThrottle(true, 'racing', true)).toBe(0);
    expect(autoThrottle(false, 'racing', false)).toBe(0);
  });
});

describe('fusion des entrées tactiles', () => {
  it('source inactive ignorée', () => {
    const t = createTouchState();
    t.steer = 1;
    t.drift = true;
    const o = fuseTouchInput(neutral(), t);
    expect(o.steer).toBe(0);
    expect(o.drift).toBe(false);
  });
  it('plus grande amplitude, max des pédales, OU des boutons', () => {
    const t = createTouchState();
    t.active = true;
    t.steer = -0.4;
    t.throttle = 1;
    t.drift = true;
    t.useSignature = true;
    const kb = neutral();
    kb.steer = 1;
    kb.brake = 1;
    kb.useItem = true;
    const o = fuseTouchInput(kb, t);
    expect(o.steer).toBe(1);
    expect(o.throttle).toBe(1);
    expect(o.brake).toBe(1);
    expect(o.drift && o.useItem && o.useSignature).toBe(true);
    t.steer = -2;
    expect(fuseTouchInput(neutral(), t).steer).toBe(-1);
  });
  it('Input.poll() fusionne input.touch', () => {
    const input = fakeInput();
    expect(input.poll().drift).toBe(false);
    input.touch.active = true;
    input.touch.drift = true;
    input.touch.steer = 0.7;
    const o = input.poll();
    expect(o.drift).toBe(true);
    expect(o.steer).toBeCloseTo(0.7);
    input.touch.active = false;
    expect(input.poll().drift).toBe(false);
  });
  it('figures : geste ignoré au sol, accepté en l’air ; appui Drift en l’air = figure', () => {
    const input = fakeInput();
    input.pushTrick('backflip');
    expect(input.poll().trick).toBe(false);
    input.setAirborne(true);
    input.pushTrick('backflip');
    let o = input.poll();
    expect(o.trick).toBe(true);
    expect(o.trickDir).toBe('backflip');
    input.consumeTrick();
    input.touch.active = true;
    input.touch.steer = -0.9;
    input.touch.drift = true;
    o = input.poll();
    expect(o.trickDir).toBe('rollLeft');
  });
  it('pause tactile = front de pause', () => {
    const input = fakeInput();
    input.pushPause();
    expect(input.consumePause()).toBe(true);
    expect(input.consumePause()).toBe(false);
  });
});

describe('détection, qualité, service worker', () => {
  const mm = (coarse: boolean, fine: boolean) => (q: string) => ({ matches: q.includes('coarse') ? coarse : fine });
  it('isTouchDevice / ?mobile=', () => {
    expect(isTouchDevice({ matchMedia: mm(true, false), navigator: { maxTouchPoints: 5 } })).toBe(true);
    expect(isTouchDevice({ matchMedia: mm(false, true), navigator: { maxTouchPoints: 0 } })).toBe(false);
    expect(isTouchDevice({ matchMedia: mm(false, true), navigator: { maxTouchPoints: 10 } })).toBe(false);
    expect(mobileParam('?mobile=1')).toBe(true);
    expect(mobileParam('?mobile=0')).toBe(false);
    expect(mobileParam('')).toBeNull();
    expect(shouldUseMobile({ matchMedia: mm(false, true), location: { search: '?mobile=1' } })).toBe(true);
    expect(shouldUseMobile({ matchMedia: mm(true, false), navigator: { maxTouchPoints: 5 }, location: { search: '?mobile=0' } })).toBe(false);
  });
  it('préréglages', () => {
    expect(parseQuality('?quality=low')).toBe('low');
    expect(parseQuality('?quality=ultra')).toBeNull();
    expect(QUALITY_PRESETS.mobile.maxPixelRatio).toBeLessThanOrEqual(1.5);
    expect(QUALITY_PRESETS.mobile.particleScale).toBe(0.5);
    expect(QUALITY_PRESETS.low.shadows).toBe(false);
  });
  it('service worker : chemins relatifs, version, network-first pour la page', () => {
    const sw = buildServiceWorker('abc123', ['index.html', 'assets/index-x.js', 'sw.js', 'icons/icon-192.png']);
    expect(sw).toContain("'elysee-kart-abc123'");
    expect(sw).toContain('"./assets/index-x.js"');
    expect(sw).toContain('"./icons/icon-192.png"');
    expect(sw).not.toContain('"./sw.js"');
    expect(sw).not.toMatch(/"\/assets/);
    expect(sw).toContain("req.mode === 'navigate'");
  });
});
