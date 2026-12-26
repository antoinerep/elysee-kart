import { describe, expect, it } from 'vitest';
import { TRACK_REGISTRY, trackVariants } from '../../src/track/registry';
import { inSeason, SEASONS, seasonOn } from '../../src/ui/seasons';

const on = (y: number, m: number, d: number, h = 12) => seasonOn(new Date(y, m - 1, d, h))?.variant ?? null;

/** Bornes attendues, dans l'ordre de l'année : [premier jour, dernier jour, mode]. */
const YEAR: [number, number, string][] = [
  [101, 106, 'noel'],
  [125, 305, 'carnaval'],
  [501, 515, 'hafenfest'],
  [810, 825, 'fleurs'],
  [826, 831, 'ecole'],
  [901, 908, 'braderie'],
  [909, 912, 'ecole'],
  [913, 930, 'oldtimer'],
  [1010, 1031, 'acqua'],
  [1105, 1112, 'nuit89'],
  [1201, 1204, 'noel'],
  [1205, 1212, 'night'],
  [1213, 1231, 'noel'],
];

describe('fêtes de saison', () => {
  it('chaque jour de l’année, bissextile ou non, donne la fête attendue ou rien', () => {
    for (const year of [2026, 2028]) {
      let days = 0;
      for (const d = new Date(year, 0, 1, 12); d.getFullYear() === year; d.setDate(d.getDate() + 1), days++) {
        const md = (d.getMonth() + 1) * 100 + d.getDate();
        expect(seasonOn(d)?.variant ?? null, `${year} ${md}`).toBe(YEAR.find(([a, b]) => md >= a && md <= b)?.[2] ?? null);
      }
      expect(days).toBe(year === 2028 ? 366 : 365);
    }
  });

  it('29 février, 31 décembre, et l’heure du jour ne compte pas', () => {
    expect(on(2028, 2, 29)).toBe('carnaval');
    expect([on(2026, 12, 31, 23), on(2027, 1, 1, 0)]).toEqual(['noel', 'noel']);
    expect([on(2027, 1, 6, 23), on(2027, 1, 7, 0)]).toEqual(['noel', null]);
    expect([on(2026, 11, 30, 23), on(2026, 12, 1, 0)]).toEqual([null, 'noel']);
  });

  it('deux périodes qui se croisent n’ont jamais la même priorité', () => {
    for (const d = new Date(2028, 0, 1, 12); d.getFullYear() === 2028; d.setDate(d.getDate() + 1)) {
      const p = SEASONS.filter((s) => inSeason(s, d)).map((s) => s.priority ?? 0);
      expect(new Set(p).size, d.toDateString()).toBe(p.length);
    }
  });

  it('chaque fête existe : circuit livré, mode présent dans le registre', () => {
    for (const s of SEASONS) {
      const e = TRACK_REGISTRY.find((x) => x.meta.id === s.trackId);
      expect(e?.create, s.trackId).toBeTruthy();
      expect(trackVariants(e!.meta), s.trackId).toContain(s.variant);
    }
  });
});
