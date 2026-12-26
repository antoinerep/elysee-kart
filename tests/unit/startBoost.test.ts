import { beforeEach, describe, expect, it, vi } from 'vitest';
import { judgeStart } from '../../src/core/startBoost';
import { START_BOOST_LEARNED_KEY, StartCoach } from '../../src/ui/startCoach';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });

/** Une course : une image de compte à rebours, puis le vert. */
function start(coach: StartCoach, held: boolean, pressT: number, canPress = true) {
  coach.reset();
  const before = coach.update(0.016, true, undefined, canPress);
  return { before, after: coach.update(0.016, false, judgeStart(held, pressT), canPress) };
}

describe('départ turbo pour les débutants', () => {
  beforeEach(() => store.clear());

  it('classe : réussi, trop tôt, trop tard, calé, pas essayé', () => {
    expect(judgeStart(true, -0.4)).toBe('boost');
    expect(judgeStart(true, -0.55)).toBe('boost');
    expect(judgeStart(true, -0.25)).toBe('boost');
    expect(judgeStart(true, -0.8)).toBe('early');
    expect(judgeStart(true, -1)).toBe('early');
    expect(judgeStart(true, -0.1)).toBe('late');
    expect(judgeStart(true, -2)).toBe('stall');
    expect(judgeStart(false, -0.4)).toBe('none');
  });

  it('la consigne reste jusqu’à la première réussite, puis disparaît pour toujours', () => {
    const c = new StartCoach();
    expect(start(c, false, 0)).toEqual({ before: 'tip', after: null });
    expect(start(c, true, -0.8)).toEqual({ before: 'tip', after: 'early' });
    expect(start(c, true, -0.1)).toEqual({ before: 'tip', after: 'late' });
    expect(start(c, true, -0.4)).toEqual({ before: 'tip', after: 'boost' });
    expect(store.get(START_BOOST_LEARNED_KEY)).toBe('1');
    expect(start(new StartCoach(), true, -0.8)).toEqual({ before: null, after: 'early' });
  });

  it('le verdict s’efface, et rien sans pédale de gaz', () => {
    const c = new StartCoach();
    start(c, true, -0.8);
    for (let i = 0; i < 200; i++) c.update(0.016, false, 'early', true);
    expect(c.update(0.016, false, 'early', true)).toBeNull();
    expect(start(c, true, -0.4, false)).toEqual({ before: null, after: null });
    expect(store.size).toBe(0);
  });
});
