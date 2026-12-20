import { describe, expect, it } from 'vitest';
import { RECORDS_STORAGE_KEY, RECORDS_TOP, RECORDS_VERSION, RecordBook, categoryKey, parseRecords, type StorageLike } from '../../src/records/Records';
import { RaceRecordSession } from '../../src/records/RaceRecordSession';
import { formatDelta } from '../../src/core/LapTimer';

class MemStorage implements StorageLike {
  map = new Map<string, string>();
  writes = 0;
  failWrites = false;
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    if (this.failWrites) throw new DOMException('quota', 'QuotaExceededError');
    this.writes++;
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

describe('records — RecordBook', () => {
  it('insère, trie et garde un top 5 par catégorie', () => {
    const st = new MemStorage();
    const b = new RecordBook(st);
    const times = [40, 35, 50, 33, 45, 38, 60];
    times.forEach((t, i) => b.submit('lyon', '150cc', 'lap', 0, t, 'merkel', 1000 + i));
    const top = b.top('lyon', '150cc', 'lap');
    expect(top).toHaveLength(RECORDS_TOP);
    expect(top.map((e) => e.time)).toEqual([33, 35, 38, 40, 45]);
    expect(b.bestLap('lyon', '150cc')?.time).toBe(33);
    // hors top : rang 0, ancien record renvoyé
    expect(b.submit('lyon', '150cc', 'lap', 0, 99, 'merkel')).toEqual({ rank: 0, previous: 33 });
    // nouveau record : rang 1
    expect(b.submit('lyon', '150cc', 'lap', 0, 30, 'macron').rank).toBe(1);
    expect(b.bestLap('lyon', '150cc')?.characterId).toBe('macron');
  });

  it('égalité : le plus ancien reste devant', () => {
    const b = new RecordBook(new MemStorage());
    b.submit('t', '50cc', 'lap', 0, 30, 'a', 1);
    expect(b.submit('t', '50cc', 'lap', 0, 30, 'b', 2).rank).toBe(2);
    expect(b.bestLap('t', '50cc')?.characterId).toBe('a');
  });

  it('catégories séparées : circuit × difficulté × (tour | total par nombre de tours)', () => {
    const b = new RecordBook(new MemStorage());
    b.submit('lyon', '150cc', 'lap', 0, 30, 'a');
    b.submit('lyon', '100cc', 'lap', 0, 20, 'a');
    b.submit('rome', '150cc', 'lap', 0, 10, 'a');
    b.submit('lyon', '150cc', 'total', 1, 32, 'a');
    b.submit('lyon', '150cc', 'total', 3, 95, 'a');
    expect(b.bestLap('lyon', '150cc')?.time).toBe(30);
    expect(b.bestLap('lyon', '100cc')?.time).toBe(20);
    expect(b.bestLap('rome', '150cc')?.time).toBe(10);
    expect(b.bestTotal('lyon', '150cc', 1)?.time).toBe(32);
    expect(b.bestTotal('lyon', '150cc', 3)?.time).toBe(95);
    expect(b.bestTotal('lyon', '150cc', 5)).toBeNull();
    expect(b.totalLapCounts('lyon', '150cc')).toEqual([1, 3]);
    expect(categoryKey('lyon', 'elysee', 'total', 5)).toBe('lyon|elysee|total|5');
  });

  it('persiste et relit (survit au rechargement)', () => {
    const st = new MemStorage();
    const b = new RecordBook(st);
    b.submit('lyon', '150cc', 'lap', 0, 31.5, 'riner', 123);
    const raw = JSON.parse(st.getItem(RECORDS_STORAGE_KEY)!);
    expect(raw.version).toBe(RECORDS_VERSION);
    const b2 = new RecordBook(st);
    expect(b2.bestLap('lyon', '150cc')).toEqual({ time: 31.5, characterId: 'riner', date: 123 });
  });

  it('JSON corrompu → reset propre', () => {
    const st = new MemStorage();
    st.map.set(RECORDS_STORAGE_KEY, '{pas du json');
    const b = new RecordBook(st);
    expect(b.resetOnLoad).toBe(true);
    expect(b.empty).toBe(true);
    expect(st.getItem(RECORDS_STORAGE_KEY)).toBeNull();
    b.submit('lyon', '150cc', 'lap', 0, 30, 'a');
    expect(new RecordBook(st).bestLap('lyon', '150cc')?.time).toBe(30);
  });

  it('version inconnue / forme invalide → reset ; entrées invalides ignorées une à une', () => {
    expect(parseRecords(JSON.stringify({ version: 999, entries: {} }))).toBeNull();
    expect(parseRecords(JSON.stringify({ version: RECORDS_VERSION, entries: [] }))).toBeNull();
    expect(parseRecords('null')).toBeNull();
    const ok = parseRecords(
      JSON.stringify({
        version: RECORDS_VERSION,
        entries: {
          'lyon|150cc|lap': [
            { time: 40, characterId: 'a', date: 1 },
            { time: -3, characterId: 'b', date: 1 },
            { time: 'x', characterId: 'c', date: 1 },
            { time: 30, characterId: 'd', date: 2 },
          ],
          bad: 'nope',
        },
      }),
    );
    expect(ok?.entries['lyon|150cc|lap'].map((e) => e.time)).toEqual([30, 40]);
    expect(ok?.entries.bad).toBeUndefined();
    const st = new MemStorage();
    st.map.set(RECORDS_STORAGE_KEY, JSON.stringify({ version: 0, entries: { 'a|b|lap': [{ time: 1, characterId: 'x', date: 1 }] } }));
    expect(new RecordBook(st).empty).toBe(true);
  });

  it('quota plein / stockage absent → ignoré, records gardés en mémoire', () => {
    const st = new MemStorage();
    st.failWrites = true;
    const b = new RecordBook(st);
    expect(() => b.submit('lyon', '150cc', 'lap', 0, 30, 'a')).not.toThrow();
    expect(b.lastWriteFailed).toBe(true);
    expect(b.bestLap('lyon', '150cc')?.time).toBe(30);
    const none = new RecordBook(null);
    expect(() => none.submit('lyon', '150cc', 'lap', 0, 30, 'a')).not.toThrow();
    expect(none.bestLap('lyon', '150cc')?.time).toBe(30);
  });

  it('refuse les temps invalides et efface tout', () => {
    const st = new MemStorage();
    const b = new RecordBook(st);
    expect(b.submit('t', '50cc', 'lap', 0, NaN, 'a').rank).toBe(0);
    expect(b.submit('t', '50cc', 'lap', 0, 0, 'a').rank).toBe(0);
    expect(b.submit('t', '50cc', 'lap', 0, Infinity, 'a').rank).toBe(0);
    b.submit('t', '50cc', 'lap', 0, 12, 'a');
    b.clear();
    expect(b.empty).toBe(true);
    expect(st.getItem(RECORDS_STORAGE_KEY)).toBeNull();
  });

  it('formatDelta : signe et centièmes', () => {
    expect(formatDelta(-0.4234)).toBe('\u22120.42');
    expect(formatDelta(1.1)).toBe('+1.10');
  });
});

describe('records — RaceRecordSession (qui compte)', () => {
  const opts = (humans: number[]) => ({
    trackId: 'lyon',
    difficulty: '150cc' as const,
    laps: 3,
    humans: humans.map((id) => ({ racerId: id, characterId: `p${id}` })),
  });

  it('bots ignorés : seul un humain listé compte', () => {
    const st = new MemStorage();
    const b = new RecordBook(st);
    const s = new RaceRecordSession(b, opts([0]));
    expect(s.lap(3, 30, 30)).toBeNull(); // bot
    expect(s.finish(3, 90)).toBeNull();
    expect(s.counts(3)).toBe(false);
    expect(b.empty).toBe(true);
    expect(st.writes).toBe(0);
  });

  it('écart au record et bandeau « nouveau record » ; écriture seulement à l\u2019arrivée', () => {
    const st = new MemStorage();
    const b = new RecordBook(st);
    b.submit('lyon', '150cc', 'lap', 0, 30, 'old', 1);
    const w0 = st.writes;
    const s = new RaceRecordSession(b, opts([0]));
    const l1 = s.lap(0, 31.1, 31.1)!;
    expect(l1.delta).toBeCloseTo(1.1, 6);
    expect(l1.newRecord).toBe(false);
    const l2 = s.lap(0, 60.68, 29.58)!;
    expect(l2.delta).toBeCloseTo(-0.42, 6);
    expect(l2.newRecord).toBe(true);
    expect(s.currentLapRecord).toBeCloseTo(29.58, 6);
    expect(st.writes).toBe(w0); // rien d'écrit avant l'arrivée
    s.lap(0, 90.68, 30.0);
    const f = s.finish(0, 90.68)!;
    expect(f.lapRecord).toBe(true);
    expect(f.totalRank).toBe(1);
    expect(f.bestLap).toBeCloseTo(29.58, 6);
    expect(st.writes).toBe(w0 + 1); // une seule écriture
    expect(b.bestLap('lyon', '150cc')?.time).toBeCloseTo(29.58, 6);
    expect(b.top('lyon', '150cc', 'lap').map((e) => e.characterId)).toEqual(['p0', 'old', 'p0', 'p0']);
    expect(b.bestTotal('lyon', '150cc', 3)?.time).toBeCloseTo(90.68, 6);
  });

  it('course abandonnée, autopilote ou temps estimé → aucun record', () => {
    const b = new RecordBook(new MemStorage());
    const s = new RaceRecordSession(b, opts([0, 1]));
    s.lap(0, 30, 30);
    s.lap(1, 31, 31);
    s.abandon();
    expect(s.lap(0, 60, 30)).toBeNull();
    expect(s.finish(0, 90)).toBeNull();
    const s2 = new RaceRecordSession(b, opts([0, 1]));
    for (let i = 1; i <= 3; i++) {
      s2.lap(0, 30 * i, 30);
      s2.lap(1, 30 * i, 30);
    }
    s2.taint(0);
    expect(s2.finish(0, 90)).toBeNull();
    expect(s2.finish(1, 90, true)).toBeNull(); // estimé
    expect(b.empty).toBe(true);
  });

  it('écran partagé : chaque humain local compte', () => {
    const b = new RecordBook(new MemStorage());
    const s = new RaceRecordSession(b, { ...opts([0, 1]), laps: 1 });
    s.lap(0, 30, 30);
    s.lap(1, 28, 28);
    expect(s.finish(0, 30)?.totalRank).toBe(1);
    expect(s.finish(1, 28)?.totalRank).toBe(1);
    expect(b.top('lyon', '150cc', 'total', 1).map((e) => e.characterId)).toEqual(['p1', 'p0']);
  });
});
