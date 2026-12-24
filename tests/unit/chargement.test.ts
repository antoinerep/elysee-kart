/** Chargement à la demande : nouveaux essais, fiches des villes, départ en ligne qui attend les villes. */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { lazy } from '../../src/core/chunks';
import type { NetRaceDriver } from '../../src/net/NetRace';
import { NetSession, type NetGameApi } from '../../src/net/NetSession';
import { NullTransport, type NetChannel } from '../../src/net/transport';
import * as T from '../../src/physics/tuning';
import { CITY_METAS } from '../../src/track/cityMeta';
import { TRACK_REGISTRY } from '../../src/track/registry';
import { Scene } from 'three';
import { RaceManager, type RaceOptions } from '../../src/core/RaceManager';
import { ringTrack } from './helpers/ringTrack';

describe('morceaux', () => {
  it('un seul téléchargement partagé, nouveaux essais, aucun échec mémorisé', async () => {
    let calls = 0;
    let broken = true;
    const l = lazy(async () => {
      calls++;
      if (broken) throw new Error('404');
      return 'ok';
    }, [1, 1]);
    await expect(Promise.all([l.load(), l.load()])).rejects.toThrow('404');
    expect([calls, l.value]).toEqual([3, null]);
    broken = false;
    expect(await l.load()).toBe('ok');
    expect(await l.load()).toBe('ok');
    expect([calls, l.value]).toEqual([4, 'ok']);
  });

  it('toutes les fiches ont leur ville', () => {
    for (const m of CITY_METAS) expect(TRACK_REGISTRY.find((e) => e.meta === m)?.create, m.id).toBeTypeOf('function');
  });
});

describe('départ en ligne', () => {
  const closing: NetSession[] = [];
  beforeAll(() => void vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} }));
  afterEach(() => {
    for (const c of closing.splice(0)) c.close();
    vi.useRealTimers();
  });
  afterAll(() => void vi.unstubAllGlobals());

  const nodes = new Map<string, Node>();
  class Node extends NullTransport {
    constructor(id: string) {
      super();
      this.selfId = id;
      nodes.set(id, this);
    }
    override send(to: string | null = null, ch: NetChannel = 'rel', data?: ArrayBuffer, len?: number): void {
      if (!data) return;
      const copy = data.slice(0, len ?? data.byteLength);
      for (const id of nodes.keys()) if (id !== this.selfId && (to === null || to === id)) setTimeout(() => nodes.get(id)?.onMessage(this.selfId, copy, ch), 50);
    }
  }
  /** `cities` : villes chargées ; absent = version sans chargement à la demande. */
  async function join(id: string, char: string, cities?: Set<string>, prepareTrack?: (c: string) => Promise<boolean> | null): Promise<{ s: NetSession; arrive(c: string): void; started: () => string }> {
    let race: RaceManager | null = null;
    let started = '';
    const waiting: { c: string; ok: (v: boolean) => void }[] = [];
    const game = {
      net: null as NetRaceDriver | null,
      get race() {
        return race!;
      },
      notify: () => {},
      toMenu: () => {},
      ...(cities ? { cityReady: (c: string) => cities.has(c), loadCity: (c: string) => (cities.has(c) ? Promise.resolve(true) : new Promise<boolean>((ok) => waiting.push({ c, ok }))) } : {}),
      ...(prepareTrack ? { prepareTrack } : {}),
      startNetRace(opts: RaceOptions, t: string, make: (r: RaceManager) => NetRaceDriver) {
        started = t;
        race = new RaceManager(new Scene(), ringTrack(), opts, {});
        this.net = make(race);
      },
    };
    const s = new NetSession(id === 'H' ? 'host' : 'client', 'ABCDE', new Node(id), game as unknown as NetGameApi, `Joueur ${id}`, char, { trackId: 'test', laps: 3, difficulty: '150cc', bots: true });
    closing.push(s);
    await s.start();
    await vi.advanceTimersByTimeAsync(300);
    return {
      s,
      started: () => started,
      arrive(c) {
        cities!.add(c);
        for (const w of waiting) if (w.c === c) w.ok(true);
      },
    };
  }
  async function room(guestCities?: Set<string>): Promise<Awaited<ReturnType<typeof join>>[]> {
    vi.useFakeTimers();
    nodes.clear();
    const h = await join('H', 'philippe', new Set(['test', 'lyon']));
    const a = await join('A', 'attal', guestCities);
    await vi.advanceTimersByTimeAsync(1500);
    h.s.setSettings({ trackId: 'lyon' });
    return [h, a];
  }

  it('attend l’invité, puis part pour tout le monde', async () => {
    const [h, a] = await room(new Set(['test']));
    await vi.advanceTimersByTimeAsync(500);
    expect(h.s.launch()).toBe(true);
    expect([h.s.waitingCity, h.s.canLaunch()]).toEqual([true, false]);
    await vi.advanceTimersByTimeAsync(5000);
    expect([h.started(), a.started()]).toEqual(['', '']);
    a.arrive('lyon');
    await vi.advanceTimersByTimeAsync(500);
    expect([h.started(), a.started(), h.s.waitingCity]).toEqual(['lyon', 'lyon', false]);
  });

  it('part sans le retardataire au bout de NET_CITY_WAIT ; il rejoint la course à l’arrivée de la ville', async () => {
    const [h, a] = await room(new Set(['test']));
    await vi.advanceTimersByTimeAsync(500);
    h.s.launch();
    await vi.advanceTimersByTimeAsync((T.NET_CITY_WAIT + 1) * 1000);
    expect([h.started(), a.started()]).toEqual(['lyon', '']);
    a.arrive('lyon');
    await vi.advanceTimersByTimeAsync(500);
    expect([a.started(), a.s.inRaceLocal]).toEqual(['lyon', true]);
  });

  it('un invité d’une version antérieure, muet sur sa ville, ne retient personne', async () => {
    const [h, a] = await room();
    await vi.advanceTimersByTimeAsync(500);
    h.s.launch();
    await vi.advanceTimersByTimeAsync(500);
    expect([h.started(), a.started()]).toEqual(['lyon', 'lyon']);
  });

  /** Construction du circuit derrière l'écran de chargement : `ms` sur chaque poste. */
  async function slowRoom(hostMs: number, guestMs: number): Promise<Awaited<ReturnType<typeof join>>[]> {
    vi.useFakeTimers();
    nodes.clear();
    const slow = (ms: number) => (): Promise<boolean> | null => (ms ? new Promise((ok) => setTimeout(() => ok(true), ms)) : null);
    const h = await join('H', 'philippe', new Set(['test', 'lyon']), slow(hostMs));
    const a = await join('A', 'attal', new Set(['test', 'lyon']), slow(guestMs));
    await vi.advanceTimersByTimeAsync(2000);
    h.s.setSettings({ trackId: 'lyon' });
    await vi.advanceTimersByTimeAsync(500);
    return [h, a];
  }

  it('l’hôte construit son circuit avant de fixer l’heure du départ : l’invité garde tout le délai', async () => {
    const [h, a] = await slowRoom(3000, 0);
    expect(h.s.launch()).toBe(true);
    await vi.advanceTimersByTimeAsync(2900);
    expect([h.started(), a.started(), h.s.canLaunch()]).toEqual(['', '', false]);
    await vi.advanceTimersByTimeAsync(200);
    expect([h.started(), a.started()]).toEqual(['lyon', 'lyon']);
    const left = (a.s.driver as unknown as { startAtLocal: number }).startAtLocal - performance.now();
    expect(left).toBeGreaterThan((T.NET_START_DELAY - 0.3) * 1000);
  });

  it('l’invité construit le sien à la réception du départ, puis rejoint la course', async () => {
    const [h, a] = await slowRoom(0, 1000);
    h.s.launch();
    await vi.advanceTimersByTimeAsync(500);
    expect([h.started(), a.started()]).toEqual(['lyon', '']);
    await vi.advanceTimersByTimeAsync(700);
    expect([a.started(), a.s.inRaceLocal]).toEqual(['lyon', true]);
  });

  it('réglages changés ou salon fermé pendant la construction : pas de départ', async () => {
    const [h, a] = await slowRoom(3000, 0);
    h.s.launch();
    await vi.advanceTimersByTimeAsync(1000);
    h.s.setSettings({ trackId: 'test' });
    await vi.advanceTimersByTimeAsync(4000);
    expect([h.started(), a.started(), h.s.canLaunch()]).toEqual(['', '', true]);
    h.s.launch();
    h.s.close();
    await vi.advanceTimersByTimeAsync(4000);
    expect(h.started()).toBe('');
  });
});
