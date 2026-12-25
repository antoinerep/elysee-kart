import { describe, expect, it } from 'vitest';
import { TRACK_REGISTRY, trackVariants } from '../../src/track/registry';
import { drawSurprise, SURPRISE_EXCLUDED, type SurpriseDraw, type SurpriseTrack } from '../../src/ui/surprise';

/** Même liste que le menu (`main.ts`). */
const TRACKS: SurpriseTrack[] = TRACK_REGISTRY.map((e) => ({ id: e.meta.id, available: e.create !== null, variants: trackVariants(e.meta).map((id) => ({ id })) }));
const seq = (...v: number[]) => () => v.shift() ?? 0;
/** Générateur reproductible (mulberry32). */
function seeded(a: number): () => number {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const key = (d: SurpriseDraw | null) => `${d?.trackId}:${d?.variant}`;

describe('carte Surprise', () => {
  it('atteint tous les modes de tous les circuits permis, et eux seuls, sans répétition', () => {
    const rnd = seeded(7);
    const seen = new Set<string>();
    const perTrack = new Map<string, number>();
    let last: SurpriseDraw | null = null;
    const N = 20_000;
    for (let i = 0; i < N; i++) {
      const d = drawSurprise(TRACKS, last, undefined, rnd);
      expect(key(d)).not.toBe(key(last));
      seen.add(key(d));
      perTrack.set(d!.trackId, (perTrack.get(d!.trackId) ?? 0) + 1);
      last = d;
    }
    const pool = TRACKS.filter((t) => !SURPRISE_EXCLUDED.includes(t.id));
    expect([...seen].sort()).toEqual(pool.flatMap((t) => t.variants!.map((v) => `${t.id}:${v.id}`)).sort());
    // Circuit uniforme, quel que soit son nombre de modes.
    for (const t of pool) expect(Math.abs((perTrack.get(t.id) ?? 0) / N - 1 / pool.length)).toBeLessThan(0.012);
  });

  it('exclut le circuit d’essai, Les Marches et ce que le mode de jeu refuse', () => {
    expect(TRACKS.map((t) => t.id)).toEqual(expect.arrayContaining([...SURPRISE_EXCLUDED]));
    const rnd = seeded(3);
    for (let i = 0; i < 500; i++) expect(['lyon', 'rome']).toContain(drawSurprise(TRACKS, null, (id) => ['lyon', 'rome', 'marches', 'test'].includes(id), rnd)?.trackId);
    expect(drawSurprise(TRACKS, null, () => false)).toBeNull();
  });

  it('écarte le dernier couple, pas le circuit ; se répète seulement s’il n’y a rien d’autre', () => {
    const a: SurpriseTrack = { id: 'a', available: true, variants: [{ id: 'normal' }, { id: 'mirror' }] };
    const b: SurpriseTrack = { id: 'b', available: true };
    const last: SurpriseDraw = { trackId: 'a', variant: 'normal' };
    expect(drawSurprise([a, b], last, undefined, seq(0, 0))).toEqual({ trackId: 'a', variant: 'mirror' });
    expect(drawSurprise([a, b], { trackId: 'b', variant: 'normal' }, undefined, seq(0.99, 0))).toEqual({ trackId: 'a', variant: 'normal' });
    expect(drawSurprise([b], { trackId: 'b', variant: 'normal' })).toEqual({ trackId: 'b', variant: 'normal' });
    expect(drawSurprise([{ ...a, available: false }], null)).toBeNull();
  });
});
