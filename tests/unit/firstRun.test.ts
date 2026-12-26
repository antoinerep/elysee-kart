import { describe, expect, it } from 'vitest';
import { detectFirstRun, isNewPlayer } from '../../src/ui/firstRun';

const store = (data: Record<string, string>) => ({ getItem: (k: string): string | null => data[k] ?? null });

describe('nouveau joueur', () => {
  it('appareil neuf', () => {
    expect(isNewPlayer(store({}))).toBe(true);
  });
  it('a choisi un pilote et lancé une course sans la finir : toujours nouveau', () => {
    expect(isNewPlayer(store({ 'elysee-kart.last-drivers': '["philippe",null]', 'elysee-kart.last-race.v1': '{}' }))).toBe(true);
  });
  it('a choisi une difficulté', () => {
    expect(isNewPlayer(store({ 'elysee-kart.difficulty': '50cc' }))).toBe(false);
  });
  it('a fini une course', () => {
    for (const k of ['elysee-kart.records.v1', 'elysee-kart.stats.v1', 'elysee-kart.ghosts.v1']) expect(isNewPlayer(store({ [k]: '{}' }))).toBe(false);
  });
  it('stockage en panne ou absent : comportement habituel', () => {
    expect(isNewPlayer(null)).toBe(false);
    expect(
      isNewPlayer({
        getItem: () => {
          throw new Error('refusé');
        },
      }),
    ).toBe(false);
  });
  it('automatisation : habituel sauf ?firstrun=1', () => {
    expect(detectFirstRun('', true, store({}))).toBe(false);
    expect(detectFirstRun('?firstrun=1', true, store({}))).toBe(true);
    expect(detectFirstRun('', false, store({}))).toBe(true);
    expect(detectFirstRun('?firstrun=1', true, store({ 'elysee-kart.difficulty': '50cc' }))).toBe(false);
  });
});
