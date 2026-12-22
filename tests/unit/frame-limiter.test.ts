import { describe, expect, it } from 'vitest';
import { FrameLimiter, loadFpsCap, saveFpsCap } from '../../src/core/FrameLimiter';

/** Simule `seconds` d'un écran à `hz` ; renvoie les instants rendus. `jitter` en ms, `round` = horodatage à 1 ms. */
function run(l: FrameLimiter, hz: number, seconds: number, o: { jitter?: number; round?: boolean; start?: number } = {}): number[] {
  const out: number[] = [];
  const n = Math.round(hz * seconds);
  let seed = 7;
  for (let i = 0; i < n; i++) {
    seed = (seed * 16807) % 2147483647;
    let t = (o.start ?? 1000) + (i * 1000) / hz + (seed / 2147483647 - 0.5) * 2 * (o.jitter ?? 0);
    if (o.round) t = Math.round(t);
    if (l.tick(t)) out.push(t);
  }
  return out;
}
const gaps = (t: number[]): number[] => t.slice(1).map((v, i) => v - t[i]);

describe('FrameLimiter', () => {
  it.each([
    [60, 60, 60],
    [59.94, 60, 59.94],
    [60.3, 60, 60.3],
    [75, 60, 75],
    [90, 60, 45],
    [120, 60, 60],
    [144, 60, 72],
    [240, 60, 60],
    [60, 30, 30],
    [120, 30, 30],
    [144, 0, 144],
  ])('écran %d Hz, limite %d : %d images par seconde, régulières', (hz, cap, expected) => {
    // gigue de ± 10 % de la période, puis horodatage arrondi à 1 ms (Safari, Firefox)
    for (const o of [{}, { jitter: 100 / hz }, { round: true }]) {
      const l = new FrameLimiter(cap);
      run(l, hz, 1, o);
      const g = gaps(run(l, hz, 10, { ...o, start: 2000 }));
      const mean = g.reduce((a, b) => a + b, 0) / g.length;
      expect(1000 / mean).toBeCloseTo(expected, 0);
      // jamais un rafraîchissement de plus ou de moins : l'écart reste sous une demi-période
      const tol = 500 / hz;
      for (const v of g) expect(Math.abs(v - 1000 / expected)).toBeLessThan(tol);
    }
  });

  it('avant la première estimation, un écran 120 Hz est déjà limité', () => {
    const g = gaps(run(new FrameLimiter(60), 120, 0.15));
    for (const v of g) expect(v).toBeCloseTo(16.67, 1);
  });

  it('une image longue ne décale pas la cadence et n’entraîne pas de rattrapage', () => {
    const l = new FrameLimiter(60);
    run(l, 120, 1);
    expect(l.tick(2080)).toBe(true);
    const g = gaps(run(l, 120, 1, { start: 2080 + 1000 / 120 }));
    for (const v of g) expect(v).toBeCloseTo(16.67, 1);
    expect(l.divisor).toBe(2);
  });

  it('retour d’onglet : image immédiate, estimation conservée', () => {
    const l = new FrameLimiter(60);
    run(l, 120, 1);
    const p = l.period;
    expect(l.tick(600_000)).toBe(true);
    expect(l.tick(600_008.33)).toBe(false);
    expect(l.period).toBeCloseTo(p, 2);
  });

  it('suit un changement d’écran (120 Hz puis 60 Hz)', () => {
    const l = new FrameLimiter(60);
    run(l, 120, 1);
    const g = gaps(run(l, 60, 3, { start: 2000 })).slice(40);
    for (const v of g) expect(v).toBeCloseTo(16.67, 1);
  });

  it('force() rend la prochaine image', () => {
    const l = new FrameLimiter(30);
    run(l, 120, 1);
    l.tick(3000);
    expect(l.tick(3008.3)).toBe(false);
    l.force();
    expect(l.tick(3016.6)).toBe(true);
    expect(l.tick(3024.9)).toBe(false);
  });

  it('budget : intervalle réellement visé ; un écran saturé à 60 Hz garde le budget de 16,7 ms', () => {
    const l = new FrameLimiter(60);
    run(l, 144, 1);
    expect(l.budgetMs).toBeCloseTo(16.67, 1);
    const slow = new FrameLimiter(60);
    run(slow, 30, 2); // toutes les images ratent un rafraîchissement
    expect(slow.budgetMs).toBeCloseTo(16.67, 1);
    l.setLimit(30);
    expect(l.budgetMs).toBeCloseTo(33.33, 1);
  });

  it('préférence mémorisée, 60 par défaut', () => {
    const m = new Map<string, string>();
    const st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(loadFpsCap(st)).toBe(60);
    for (const c of [30, 0, 60] as const) {
      saveFpsCap(c, st);
      expect(loadFpsCap(st)).toBe(c);
    }
    m.set('elysee-kart.fpsCap', 'nimporte');
    expect(loadFpsCap(st)).toBe(60);
    expect(loadFpsCap(null)).toBe(60);
  });
});
