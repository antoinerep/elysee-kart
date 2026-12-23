import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import { RaceManager } from '../../src/core/RaceManager';
import { CUPS, cupUnlocked, getCup } from '../../src/grandprix/cups';
import { GrandPrix, parseGpState } from '../../src/grandprix/GrandPrix';
import { GP_STORAGE_KEY, GpStore } from '../../src/grandprix/GpStore';
import { applyRace, podiumTitle, pointsForRank, sortStandings, trophyFor, votePercents, type GpStanding } from '../../src/grandprix/scoring';
import { GP_POINTS } from '../../src/physics/tuning';
import type { StorageLike } from '../../src/records/Records';
import { ringTrack } from './helpers/ringTrack';

class MemStorage implements StorageLike {
  readonly map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

const OPP = ['lepen', 'attal', 'retailleau', 'melenchon', 'glucksmann', 'macron', 'merkel'];
const finishOf = (ids: string[]): { characterId: string; time: number }[] => ids.map((id, i) => ({ characterId: id, time: 100 + i }));

describe('Grands Prix — coupes', () => {
  it('5 coupes conformes à DESIGN §6.1', () => {
    expect(CUPS.map((c) => c.id)).toEqual(['france', 'europe', 'capitales', 'banquet', 'tour']);
    // Douze circuits sont dans une coupe de trois courses, une seule fois (La Chambre est hors coupe).
    const three = CUPS.filter((c) => c.tracks.length === 3).flatMap((c) => c.tracks);
    expect(new Set(three).size).toBe(12);
    expect(three).toHaveLength(12);
    expect(getCup('france')!.tracks).toEqual(['lille', 'monistrol', 'lyon']);
    expect(getCup('europe')!.tracks).toEqual(['hambourg', 'rome', 'paris']);
    expect(getCup('tour')!.tracks).toEqual(['lille', 'monistrol', 'lyon', 'hambourg', 'rome', 'paris']);
    expect(cupUnlocked(getCup('tour')!, ['france'])).toBe(false);
    expect(cupUnlocked(getCup('tour')!, ['france', 'europe'])).toBe(true);
    expect(cupUnlocked(getCup('france')!, [])).toBe(true);
  });
});

describe('Grands Prix — points', () => {
  it('barème 15-12-10-8-6-4-2-1', () => {
    expect(GP_POINTS).toEqual([15, 12, 10, 8, 6, 4, 2, 1]);
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(pointsForRank)).toEqual([15, 12, 10, 8, 6, 4, 2, 1]);
    expect(pointsForRank(9)).toBe(0);
  });

  it('cumul sur 3 courses et pourcentages (0,1 %)', () => {
    const gp = GrandPrix.create('france', '150cc', ['philippe'], OPP, 0);
    expect(gp.state.standings).toHaveLength(8);
    gp.recordRace(finishOf(['philippe', ...OPP]));
    gp.recordRace(finishOf(['lepen', 'philippe', ...OPP.slice(1)]));
    gp.recordRace(finishOf(['philippe', ...OPP]));
    expect(gp.finished).toBe(true);
    const r = gp.ranking();
    expect(r[0].characterId).toBe('philippe');
    expect(r[0].points).toBe(15 + 12 + 15);
    expect(r[1].characterId).toBe('lepen');
    expect(r[1].points).toBe(12 + 15 + 12);
    const pcts = votePercents(r);
    const total = 3 * 58;
    expect(pcts[0]).toBe(Math.round((42 / total) * 1000) / 10);
    expect(pcts[0]).toBe(24.1);
    // somme ≈ 100 (arrondis)
    expect(Math.abs(pcts.reduce((a, b) => a + b, 0) - 100)).toBeLessThan(0.5);
    expect(votePercents([{ points: 0 }, { points: 0 }])).toEqual([0, 0]);
    expect(gp.bestHumanRank()).toBe(1);
  });

  it('égalité départagée par la dernière course, puis le temps cumulé', () => {
    const a: GpStanding = { characterId: 'a', human: -1, points: 20, ranks: [1, 5], totalTime: 300 };
    const b: GpStanding = { characterId: 'b', human: -1, points: 20, ranks: [5, 1], totalTime: 310 };
    expect(sortStandings([a, b]).map((s) => s.characterId)).toEqual(['b', 'a']);
    const c: GpStanding = { characterId: 'c', human: -1, points: 20, ranks: [3, 2], totalTime: 290 };
    const d: GpStanding = { characterId: 'd', human: -1, points: 20, ranks: [4, 2], totalTime: 280 };
    expect(sortStandings([c, d]).map((s) => s.characterId)).toEqual(['d', 'c']);
    // course réelle : deux pilotes à égalité de points après 2 manches
    const list: GpStanding[] = ['x', 'y'].map((id) => ({ characterId: id, human: -1, points: 0, ranks: [], totalTime: 0 }));
    applyRace(list, finishOf(['x', 'y']));
    applyRace(list, finishOf(['y', 'x']));
    expect(list[0].points).toBe(list[1].points);
    expect(sortStandings(list)[0].characterId).toBe('y');
  });

  it('pilote absent d’une course : 0 point, dernière place', () => {
    const list: GpStanding[] = ['x', 'y', 'z'].map((id) => ({ characterId: id, human: -1, points: 0, ranks: [], totalTime: 0 }));
    const g = applyRace(list, finishOf(['y', 'x']));
    expect(g.get('z')).toBe(0);
    expect(list[2].ranks).toEqual([3]);
  });

  it('titres et trophées', () => {
    expect(podiumTitle(1, 9)).toBe('Élu au premier tour !');
    expect(podiumTitle(1, 3)).toContain('second tour');
    expect(podiumTitle(2)).toBe('Ballottage favorable');
    expect(podiumTitle(3)).toBe('Il y aura un second tour');
    expect(podiumTitle(4)).toBe('Défaite honorable');
    expect([1, 2, 3, 4].map(trophyFor)).toEqual(['gold', 'silver', 'bronze', null]);
  });

  it('grille : adversaires triés par le général, mêmes adversaires toute la coupe', () => {
    const gp = GrandPrix.create('france', '100cc', ['philippe'], OPP, 0);
    gp.recordRace(finishOf(['merkel', 'macron', 'philippe', ...OPP.slice(0, 5)]));
    const grid = gp.gridOpponents();
    expect(grid.slice(0, 2)).toEqual(['merkel', 'macron']);
    expect([...grid].sort()).toEqual([...OPP].sort());
  });

  it('2 joueurs : classement commun, 6 adversaires', () => {
    const gp = GrandPrix.create('europe', '150cc', ['philippe', 'lepen'], OPP, 0);
    expect(gp.state.opponents).not.toContain('lepen');
    expect(gp.state.standings).toHaveLength(8);
    expect(gp.state.standings.filter((s) => s.human >= 0).map((s) => s.human)).toEqual([0, 1]);
    gp.recordRace(finishOf(['attal', 'lepen', 'philippe', ...OPP.slice(2)]));
    expect(gp.bestHumanRank()).toBe(2);
  });
});

describe('Grands Prix — sauvegarde & reprise', () => {
  it('meilleur résultat par coupe × difficulté, persistant', () => {
    const mem = new MemStorage();
    const s1 = new GpStore(mem);
    expect(s1.best('france', '150cc')).toBeNull();
    expect(s1.submit('france', '150cc', { rank: 3, points: 30, characterId: 'philippe', date: 1 })).toBe(true);
    expect(s1.submit('france', '150cc', { rank: 5, points: 20, characterId: 'philippe', date: 2 })).toBe(false);
    expect(s1.submit('france', '150cc', { rank: 1, points: 41, characterId: 'merz', date: 3 })).toBe(true);
    const s2 = new GpStore(mem);
    expect(s2.best('france', '150cc')!.rank).toBe(1);
    expect(s2.best('france', '150cc')!.characterId).toBe('merz');
    expect(s2.best('france', '50cc')).toBeNull();
    expect(s2.completed).toEqual(['france']);
  });

  it('reprise : l’état sauvegardé entre deux courses est relu à l’identique', () => {
    const mem = new MemStorage();
    const store = new GpStore(mem);
    const gp = GrandPrix.create('france', 'elysee', ['philippe'], OPP, 42);
    gp.recordRace(finishOf(['lepen', 'philippe', ...OPP.slice(1)]));
    store.setResume(gp.state);
    const again = new GpStore(mem).resume;
    expect(again).not.toBeNull();
    const gp2 = new GrandPrix(again!);
    expect(gp2.state.raceIndex).toBe(1);
    expect(gp2.currentTrackId).toBe('monistrol');
    expect(gp2.state.opponents).toEqual(gp.state.opponents);
    expect(gp2.ranking().map((s) => [s.characterId, s.points])).toEqual(gp.ranking().map((s) => [s.characterId, s.points]));
    store.setResume(null);
    expect(new GpStore(mem).resume).toBeNull();
  });

  it('stockage corrompu / incohérent → reset propre', () => {
    const mem = new MemStorage();
    mem.setItem(GP_STORAGE_KEY, '{pas du json');
    expect(new GpStore(mem).resume).toBeNull();
    mem.setItem(GP_STORAGE_KEY, JSON.stringify({ version: 99, best: {}, completed: [] }));
    expect(new GpStore(mem).best('france', '150cc')).toBeNull();
    const gp = GrandPrix.create('france', '150cc', ['philippe'], OPP, 0);
    const bad = { ...gp.state, raceIndex: 1 }; // aucune course enregistrée mais index 1
    expect(parseGpState(bad)).toBeNull();
    expect(parseGpState({ ...gp.state, cupId: 'inconnue' })).toBeNull();
    expect(parseGpState(gp.state)).not.toBeNull();
    const ok = new GpStore(null);
    ok.submit('europe', '50cc', { rank: 2, points: 30, characterId: 'attal', date: 0 });
    expect(ok.best('europe', '50cc')!.rank).toBe(2);
  });
});

describe('Grands Prix — RaceManager', () => {
  it('opponentIds impose les adversaires et l’ordre de la grille', () => {
    const order = ['merkel', 'macron', 'glucksmann', 'melenchon', 'retailleau', 'attal', 'lepen'];
    const race = new RaceManager(new Scene(), ringTrack(), { playerCharacterId: 'philippe', difficulty: '150cc', opponentIds: order, skipCountdown: true });
    expect(race.racers.slice(1).map((r) => r.character.id)).toEqual(order);
    // humain retiré, ids inconnus ignorés, complété par le roster
    const r2 = new RaceManager(new Scene(), ringTrack(), {
      playerCharacterId: 'philippe',
      difficulty: '150cc',
      opponentIds: ['philippe', 'nobody', 'merz'],
      skipCountdown: true,
    });
    const ids = r2.racers.map((r) => r.character.id);
    expect(ids).toHaveLength(8);
    expect(ids[1]).toBe('merz');
    expect(new Set(ids).size).toBe(8);
  });
});
