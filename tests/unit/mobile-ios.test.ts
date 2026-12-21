import { describe, expect, it } from 'vitest';
import { landscapeTiltDeg, resolveScreenAngle } from '../../src/mobile/touchMath';
import { isIOS, isIPhone, isStandalone } from '../../src/mobile/detect';

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const IPAD_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
const none = (): { matches: boolean } => ({ matches: false });

describe('iOS : angle d’écran', () => {
  it('screen.orientation prioritaire, sinon window.orientation (-90 ≡ 270), sinon portrait', () => {
    expect(resolveScreenAngle(90, undefined)).toBe(90);
    expect(resolveScreenAngle(270, 90)).toBe(270);
    expect(resolveScreenAngle(undefined, 90)).toBe(90);
    expect(resolveScreenAngle(undefined, -90)).toBe(270);
    expect(resolveScreenAngle(undefined, 180)).toBe(180);
    expect(resolveScreenAngle(undefined, undefined)).toBe(0);
    expect(resolveScreenAngle(null, null)).toBe(0);
  });
  it('iOS < 16.4 en paysage (window.orientation = 90) : le tangage beta pilote', () => {
    const a = resolveScreenAngle(undefined, 90);
    expect(landscapeTiltDeg(12, 0, a)).toBeCloseTo(12, 6);
    expect(landscapeTiltDeg(12, 0, resolveScreenAngle(undefined, -90))).toBeCloseTo(-12, 6);
  });
});

describe('iOS : détection', () => {
  it('iPhone vs iPad vs desktop', () => {
    expect(isIPhone({ navigator: { userAgent: IPHONE_UA } })).toBe(true);
    expect(isIPhone({ navigator: { userAgent: IPAD_UA, maxTouchPoints: 5 } })).toBe(false);
    expect(isIOS({ navigator: { userAgent: IPAD_UA, maxTouchPoints: 5 } })).toBe(true);
    expect(isIOS({ navigator: { userAgent: IPAD_UA, maxTouchPoints: 0 } })).toBe(false);
  });
  it('mode écran d’accueil (navigator.standalone ou display-mode)', () => {
    expect(isStandalone({ navigator: { standalone: true }, matchMedia: none })).toBe(true);
    expect(isStandalone({ navigator: {}, matchMedia: none })).toBe(false);
    expect(isStandalone({ navigator: {}, matchMedia: (q) => ({ matches: q.includes('standalone') }) })).toBe(true);
  });
});
