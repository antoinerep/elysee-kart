import { describe, expect, it } from 'vitest';
import { randomTrackId } from '../../src/net/randomTrack';

const T = [
  { id: 'test', available: true },
  { id: 'lyon', available: true },
  { id: 'bientot', available: false },
  { id: 'rome', available: true },
];

describe('salon en ligne : circuit au hasard', () => {
  it('tire parmi les circuits jouables, sans le circuit d’essai', () => {
    expect([0, 0.49, 0.5, 0.999, 1].map((r) => randomTrackId(T, () => r))).toEqual(['lyon', 'lyon', 'rome', 'rome', 'rome']);
  });
  it('se rabat sur le circuit d’essai s’il est seul', () => {
    expect(randomTrackId([T[0], T[2]], () => 0.7)).toBe('test');
    expect(randomTrackId([], () => 0)).toBe('test');
  });
});
