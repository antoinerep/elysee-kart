import { describe, expect, it } from 'vitest';
import { RUN_FRESH_MS, RUN_KEY, takeCrash } from '../../src/core/crashWatch';

function store(v: string | null): { m: Map<string, string>; s: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> } {
  const m = new Map<string, string>(v === null ? [] : [[RUN_KEY, v]]);
  return { m, s: { getItem: (k) => m.get(k) ?? null, setItem: (k, x) => void m.set(k, x), removeItem: (k) => void m.delete(k) } };
}
const NOW = 1_000_000_000;
const mark = (at: number): string => JSON.stringify({ track: 'paris:strike', mode: 'online-guest', at });

describe('repérage des plantages', () => {
  it('signale une fois une course interrompue récemment', () => {
    const { m, s } = store(mark(NOW - 5000));
    expect(takeCrash(s, NOW)).toMatchObject({ track: 'paris:strike', mode: 'online-guest' });
    expect(m.size).toBe(0);
    expect(takeCrash(s, NOW)).toBeNull();
  });
  it('ignore une marque ancienne, future, absente ou illisible', () => {
    for (const v of [mark(NOW - RUN_FRESH_MS), mark(NOW + 1), null, '{', '{"track":1}', 'null']) expect(takeCrash(store(v).s, NOW)).toBeNull();
  });
});
