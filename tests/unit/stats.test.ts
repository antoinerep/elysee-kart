/** « Mon palmarès » (src/stats, DESIGN.md § 8.7) : comptage, séries, données abîmées, remise à zéro. */
import { describe, expect, it } from 'vitest';
import type { RaceManager } from '../../src/core/RaceManager';
import type { GlideEvent } from '../../src/core/types';
import type { PlayMode } from '../../src/analytics';
import { RaceStats } from '../../src/stats/RaceStats';
import { STATS_MAX, STATS_MAX_GLIDE, STATS_MAX_IDS, STATS_STORAGE_KEY, StatsBook, emptyStats, favourite, parseStats, racesByTrack, statsToText, type RaceSummary } from '../../src/stats/Stats';

class MemStorage {
  readonly m = new Map<string, string>();
  broken = false;
  private check(): void {
    if (this.broken) throw new Error('SecurityError');
  }
  getItem(k: string): string | null {
    this.check();
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.check();
    this.m.set(k, v);
  }
  removeItem(k: string): void {
    this.check();
    this.m.delete(k);
  }
}

const race = (over: Partial<RaceSummary> = {}): RaceSummary => ({ characterId: 'merkel', trackId: 'lyon', place: 4, coins: 0, tricks: 0, falls: 0, glide: 0, ...over });

describe('comptage', () => {
  it('courses, podiums, victoires et séries', () => {
    const b = new StatsBook(new MemStorage());
    expect(b.empty).toBe(true);
    for (const place of [1, 1, 1, 2, 3, 4, 1, 1]) b.add(race({ place }));
    expect(b.data).toMatchObject({ races: 8, wins: 5, podiums: 7, streak: 2, best: 3 });
  });

  it('chiffres amusants : additions, et record du plus long vol', () => {
    const b = new StatsBook(new MemStorage());
    b.add(race({ coins: 12, tricks: 3, falls: 1, glide: 3.4567 }));
    b.add(race({ coins: 5, tricks: 0, falls: 2, glide: 1.2 }));
    expect(b.data).toMatchObject({ coins: 17, tricks: 3, falls: 3, glide: 3.5 });
  });

  it('préférés : variantes réunies, pilote disparu écarté, égalité au premier', () => {
    const b = new StatsBook(new MemStorage());
    for (const trackId of ['rome', 'lyon', 'lyon:night', 'rome', 'lyon:mirror']) b.add(race({ trackId, characterId: 'perso-00000001' }));
    b.add(race({ trackId: 'paris' }));
    expect(b.data.tracks).toEqual({ rome: 2, lyon: 1, 'lyon:night': 1, 'lyon:mirror': 1, paris: 1 });
    expect(favourite(racesByTrack(b.data.tracks))).toEqual({ id: 'lyon', n: 3 });
    expect(favourite(b.data.drivers)?.id).toBe('perso-00000001');
    expect(favourite(b.data.drivers, (id) => !id.startsWith('perso-'))).toEqual({ id: 'merkel', n: 1 });
    expect(favourite({ a: 2, b: 2 })?.id).toBe('a');
    expect(favourite({})).toBeNull();
  });

  it('gardé après rechargement, compact, sans date ; deux onglets ne s’écrasent pas', () => {
    const s = new MemStorage();
    const [a, b] = [new StatsBook(s), new StatsBook(s)];
    a.add(race());
    b.add(race());
    expect(new StatsBook(s).data.races).toBe(2);
    expect([...s.m.keys()]).toEqual([STATS_STORAGE_KEY]);
    expect(s.m.get(STATS_STORAGE_KEY)).toBe('{"v":1,"races":2,"wins":0,"podiums":0,"streak":0,"best":0,"coins":0,"tricks":0,"falls":0,"glide":0,"drivers":{"merkel":2},"tracks":{"lyon":2}}');
  });
});

describe('données abîmées', () => {
  it('illisible, autre version ou vide : palmarès neuf', () => {
    for (const raw of [null, '', '{', 'null', '[]', '3', '{}', '{"v":2,"races":4}', '{"v":1,"races":0}', '{"v":1,"races":"4"}']) expect(parseStats(raw), String(raw)).toBeNull();
  });

  it('valeur par valeur : le reste est gardé, les nombres restent bornés et cohérents', () => {
    const raw = '{"v":1,"races":5,"wins":99,"podiums":2,"streak":1e400,"best":-3,"coins":1e30,"tricks":"8","falls":2.7,"glide":9999,"drivers":{"merkel":3,"<b>":2,"__proto__":4,"constructor":2},"tracks":[1]}';
    expect(parseStats(raw)).toEqual({ races: 5, wins: 2, podiums: 2, streak: 0, best: 0, coins: STATS_MAX, tricks: 0, falls: 2, glide: STATS_MAX_GLIDE, drivers: { merkel: 3, constructor: 2 }, tracks: {} });
    const many = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`p${i}`, 1]));
    const d = parseStats(statsToText({ ...emptyStats(), races: 1, drivers: many }))!;
    expect(Object.keys(d.drivers)).toHaveLength(STATS_MAX_IDS);
  });

  it('les nombres s’arrêtent au maximum, le pilote de trop est ignoré', () => {
    const s = new MemStorage();
    s.setItem(STATS_STORAGE_KEY, statsToText({ ...emptyStats(), races: STATS_MAX, coins: STATS_MAX, drivers: Object.fromEntries(Array.from({ length: STATS_MAX_IDS }, (_, i) => [`p${i}`, 1])) }));
    const b = new StatsBook(s);
    b.add(race({ coins: 50, characterId: 'constructor' }));
    expect([b.data.races, b.data.coins, Object.keys(b.data.drivers).length]).toEqual([STATS_MAX, STATS_MAX, STATS_MAX_IDS]);
  });

  it('stockage absent ou refusé : le palmarès vit en mémoire', () => {
    const s = new MemStorage();
    s.broken = true;
    for (const b of [new StatsBook(null), new StatsBook(s)]) {
      b.add(race({ place: 1 }));
      b.add(race({ place: 1 }));
      b.load();
      expect(b.data).toMatchObject({ races: 2, best: 2 });
      b.clear();
      expect(b.empty).toBe(true);
    }
  });
});

it('remise à zéro : la clé disparaît, puis tout repart de un', () => {
  const s = new MemStorage();
  const b = new StatsBook(s);
  b.add(race({ place: 1 }));
  b.clear();
  expect([s.m.size, b.data]).toEqual([0, emptyStats()]);
  b.add(race({ place: 1 }));
  expect(new StatsBook(s).data).toMatchObject({ races: 1, best: 1 });
});

describe('arrivée d’une course', () => {
  const racer = (over: object = {}) => ({ rank: 2, finished: true, finishTime: 60, character: { id: 'merkel' }, ...over });
  const manager = (me: object = {}, others: object[] = [], track: object = {}) =>
    ({ racers: [racer(me), ...others], karts: [{ trickScore: 4, fallCount: 3, glideCrashCount: 1 }], coins: { collected: [7] }, track }) as unknown as RaceManager;
  const close = { type: 'close', racerId: 0 } as GlideEvent;

  it('une seule fois par course ; quittée ou recommencée, elle ne laisse rien', () => {
    const b = new StatsBook(null);
    const r = new RaceStats(b);
    r.begin();
    r.onGlide(close, 3.9);
    r.begin(); // « Recommencer »
    r.onGlide(close, 2);
    r.onGlide(close, 1);
    r.onGlide({ ...close, racerId: 1 }, 4);
    r.finish(manager(), 'lyon:night', 'solo', false);
    r.finish(manager(), 'lyon:night', 'solo', false);
    expect(b.data).toEqual({ races: 1, wins: 0, podiums: 1, streak: 0, best: 0, coins: 7, tricks: 4, falls: 1, glide: 2, drivers: { merkel: 1 }, tracks: { 'lyon:night': 1 } });
    r.begin();
    r.finish(manager({}, [], { fall: {} }), 'marches', 'solo', false);
    expect(b.data).toMatchObject({ races: 2, falls: 4 });
  });

  it('modes comptés et modes écartés', () => {
    const counted = (mode: PlayMode): number => {
      const b = new StatsBook(null);
      new RaceStats(b).finish(manager(), 'lyon', mode, false);
      return b.data.races;
    };
    expect((['solo', 'split', 'online', 'gp', 'teams', 'relais'] as const).map(counted)).toEqual([1, 1, 1, 1, 1, 1]);
    expect((['timetrial', 'conjugaison', 'battle'] as const).map(counted)).toEqual([0, 0, 0]);
  });

  it('Relais : premier pilote du duo ; invité en ligne : place d’après les temps d’arrivée', () => {
    const b = new StatsBook(null);
    const r = new RaceStats(b);
    r.finish(manager({ relais: { drivers: [{ id: 'attal' }, { id: 'merkel' }] } }), 'lyon', 'relais', false);
    expect(b.data.drivers).toEqual({ attal: 1 });
    r.begin();
    r.finish(manager({ rank: 5 }, [racer({ finishTime: 61 }), racer({ finished: false, finishTime: 0 })]), 'lyon', 'online', true);
    expect(b.data.wins).toBe(1);
  });
});
