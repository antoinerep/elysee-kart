/**
 * Départ de l'hôte (DESIGN §12.2) : un invité prend sa suite, en course, au salon et au tableau final ; jamais deux hôtes.
 * Sessions reliées en mémoire, avec latence, sans rendu.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Scene } from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import { RaceManager, type RaceOptions } from '../../src/core/RaceManager';
import { CHARACTERS } from '../../src/data/characters';
import { heirOrder, parseHeirKarts, yields } from '../../src/net/heir';
import { HostRaceDriver, type NetRaceDriver } from '../../src/net/NetRace';
import { NetSession, type LobbySettings, type NetGameApi } from '../../src/net/NetSession';
import { encodeJson, neutralInput } from '../../src/net/protocol';
import { NullTransport, type NetChannel } from '../../src/net/transport';
import * as T from '../../src/physics/tuning';
import { ringTrack } from './helpers/ringTrack';

const CHARS = CHARACTERS.filter((c) => c.unlocked).map((c) => c.id);
const SLOW = 240_000;

describe('ordre des successeurs', () => {
  const p = (id: string, o: object = {}) => ({ id, host: false, ...o });
  it('ordinateur d’abord, puis la plus petite place ; jamais un relayé', () => {
    const list = [p('H', { host: true }), p('tel', { power: 0 as const }), p('rel', { relay: true }), p('b', { power: 2 as const }), p('c')];
    expect(heirOrder(list, new Set())).toEqual(['b', 'c', 'tel']);
  });
  it('en course, ceux qui y roulent passent avant', () => {
    expect(heirOrder([p('H', { host: true }), p('a'), p('b', { power: 0 as const })], new Set(['H', 'b']))).toEqual(['b', 'a']);
  });
  it('deux hôtes : un seul cède, le même vu des deux côtés', () => {
    const r = [{ e: 0, guests: 0, id: 'H' }, { e: 1, guests: 2, id: 'a' }, { e: 0, guests: 1, id: 'X' }, { e: 1, guests: 1, id: 'b' }, { e: 1, guests: 0, id: 'c' }];
    for (const a of r) for (const b of r) if (a !== b) expect(yields(a, b)).toBe(!yields(b, a));
    expect(yields(r[0], r[1])).toBe(true);
  });
  it('karts annoncés : mal formés ignorés', () => {
    expect(parseHeirKarts([[1, 2], 'x', [1, 0, 0, 0, 0, 0, 0, 0, 0, Infinity]])).toEqual([]);
    expect(parseHeirKarts([[1, 0, 0, 0, 0, 0, 0, 0, 0, 0]])).toHaveLength(1);
  });
});

class Hub {
  readonly nodes = new Map<string, Node>();
  /** Groupe de chaque poste : deux groupes ne se voient plus. */
  readonly side = new Map<string, number>();
  private queue: { at: number; go: () => void }[] = [];
  constructor(readonly lag: number) {}
  linked(a: string, b: string): boolean {
    return this.nodes.has(a) && this.nodes.has(b) && (this.side.get(a) ?? 0) === (this.side.get(b) ?? 0);
  }
  post(from: string, to: string | null, ch: NetChannel, data: ArrayBuffer): void {
    for (const id of this.nodes.keys()) {
      if (id === from || (to !== null && to !== id) || !this.linked(from, id)) continue;
      this.queue.push({ at: performance.now() + this.lag, go: () => this.linked(from, id) && this.nodes.get(id)!.onMessage(from, data, ch) });
    }
  }
  pump(): void {
    for (let n = 0; n < 50_000 && this.queue.length > 0 && this.queue[0].at <= performance.now() + 1e-6; n++) this.queue.shift()!.go();
  }
  cut(id: string, side: number): void {
    this.side.set(id, side);
  }
}
class Node extends NullTransport {
  constructor(readonly hub: Hub, id: string) {
    super();
    this.selfId = id;
    hub.nodes.set(id, this);
  }
  alive(): boolean {
    return false;
  }
  override send(to: string | null = null, ch: NetChannel = 'rel', data?: ArrayBuffer, len?: number): void {
    if (data) this.hub.post(this.selfId, to, ch, data.slice(0, len ?? data.byteLength));
  }
}

interface Post {
  id: string;
  s: NetSession;
  said: string[];
  closed: string[];
  race: () => RaceManager;
  net: () => NetRaceDriver | null;
}

describe('départ de l’hôte', () => {
  const all: NetSession[] = [];
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
    vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {}, location: { search: '' } });
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'] });
    let s = 7919;
    vi.spyOn(Math, 'random').mockImplementation(() => (s = (s * 16807) % 2147483647) / 2147483647);
  });
  afterEach(() => {
    for (const s of all.splice(0)) s.close();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  afterAll(() => void vi.unstubAllGlobals());

  async function enter(hub: Hub, id: string, duo = false, settings: Partial<LobbySettings> = {}): Promise<Post> {
    const said: string[] = [];
    const closed: string[] = [];
    let race: RaceManager | null = null;
    const game = {
      net: null as NetRaceDriver | null,
      get race() {
        return race!;
      },
      notify: (t: string) => void said.push(t),
      toMenu: () => {},
      createBotBrain,
      replaceNet(d: NetRaceDriver) {
        this.net = d;
      },
      startNetRace(opts: RaceOptions, _t: string, make: (r: RaceManager) => NetRaceDriver) {
        race = new RaceManager(new Scene(), ringTrack(), opts, { createBotBrain });
        this.net = make(race);
      },
    };
    const base: LobbySettings = { trackId: 'paris', laps: 3, difficulty: 'normal' as LobbySettings['difficulty'], bots: true, ...settings } as LobbySettings;
    const s = new NetSession(id === 'H' ? 'host' : 'client', 'ABCDE', new Node(hub, id), game as unknown as NetGameApi, `Joueur ${id}`, CHARS[hub.nodes.size], base);
    s.onClosed = (r) => void closed.push(r);
    all.push(s);
    if (duo) s.setDuo(true);
    await s.start();
    for (const [other, n] of hub.nodes) {
      if (other === id) continue;
      n.onPeerJoin(id);
      s.transport.onPeerJoin(other);
    }
    return { id, s, said, closed, race: () => race!, net: () => game.net };
  }

  /** `s` secondes ; `each` : appelé à chaque pas. */
  function run(hub: Hub, posts: Post[], s: number, each?: () => void): void {
    const inp = { ...neutralInput(), throttle: 1 };
    for (let i = 0; i < Math.round(s / T.FIXED_DT); i++) {
      vi.advanceTimersByTime(T.FIXED_DT * 1000);
      hub.pump();
      for (const p of posts) if (hub.nodes.has(p.id) && !p.s.isClosed) {
          p.net()?.step(T.FIXED_DT, inp, inp);
          p.race()?.drainEvents((e) => p.net()?.onRaceEvent(e));
        }
      each?.();
    }
  }
  async function room(lag: number, o: { duo?: boolean; settings?: Partial<LobbySettings>; guests?: number } = {}): Promise<{ hub: Hub; h: Post; g: Post[]; posts: Post[] }> {
    const hub = new Hub(lag);
    const h = await enter(hub, 'H', o.duo, o.settings);
    const g: Post[] = [];
    for (let i = 0; i < (o.guests ?? 3); i++) {
      g.push(await enter(hub, `G${i}`));
      run(hub, [], 0.5);
    }
    const posts = [h, ...g];
    run(hub, posts, 1.5);
    expect(h.s.state.players).toHaveLength(posts.length);
    return { hub, h, g, posts };
  }
  /** Bouton « Quitter » : l'adieu part, puis la liaison tombe. */
  function quit(hub: Hub, p: Post): void {
    p.s.close();
    run(hub, [], (hub.lag + 10) / 1000);
    drop(hub, p);
  }
  /** Liaison coupée, vue tout de suite par les autres (onglet fermé). */
  function drop(hub: Hub, p: Post): void {
    hub.nodes.delete(p.id);
    for (const n of hub.nodes.values()) n.onPeerLeave(p.id);
  }
  const hosts = (posts: Post[]): string[] => posts.filter((p) => p.s.isHost && !p.s.isClosed).map((p) => p.id);
  /** Kart commun `g` vu par un poste. */
  const kart = (p: Post, g: number) => {
    const d = p.net() as unknown as { toLocal: readonly number[] };
    const l = d.toLocal[g];
    return { r: p.race().racers[l], k: p.race().karts[l] };
  };
  const dist = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

  for (const lag of [0, 75])
    it(`en pleine course (aller-retour ${2 * lag} ms) : rien ne recule, tours, pièces et objets gardés`, { timeout: SLOW }, async () => {
      const { hub, h, g, posts } = await room(lag, { duo: true });
      h.s.launch();
      run(hub, posts, 16);
      const n = h.race().karts.length;
      h.race().racers[0].coins = 4;
      h.race().racers[3].item = 'etoile';
      run(hub, posts, 0.5);
      const before = g.map((p) => Array.from({ length: n }, (_, i) => ({ d: kart(p, i).r.progress, x: kart(p, i).k.position.x, z: kart(p, i).k.position.z, lap: kart(p, i).r.lap, coins: kart(p, i).r.coins })));
      const time = g[0].race().ctx.raceTime;
      quit(hub, h);
      let frozen = 0;
      let jump = 0;
      let double = 0;
      const last = g.map((p) => Array.from({ length: n }, (_, i) => ({ x: kart(p, i).k.position.x, z: kart(p, i).k.position.z })));
      run(hub, g, 6, () => {
        if (g.some((p) => p.net()!.freeze.frozen)) frozen += T.FIXED_DT;
        if (hosts(g).length > 1) double++;
        g.forEach((p, j) => {
          for (let i = 0; i < n; i++) {
            const { k } = kart(p, i);
            const q = last[j][i];
            // Recul : déplacement contre le cap, en un pas.
            jump = Math.max(jump, -((k.position.x - q.x) * Math.sin(k.yaw) + (k.position.z - q.z) * Math.cos(k.yaw)));
            q.x = k.position.x;
            q.z = k.position.z;
          }
        });
      });
      expect(hosts(g)).toEqual(['G0']);
      expect(double).toBe(0);
      expect(g.map((p) => p.closed)).toEqual([[], [], []]);
      let gap = 0;
      for (let i = 2; i < 5; i++) gap = Math.max(gap, dist(kart(g[i - 2], i).k.position, kart(g[0], i).k.position));
      expect(gap).toBeLessThan(4); // l'invité joue en avance de sa latence
      expect(frozen).toBeLessThan(3);
      expect(jump).toBeLessThan(2.5);
      g.forEach((p, j) => {
        for (let i = 0; i < n; i++) {
          expect(kart(p, i).r.lap).toBeGreaterThanOrEqual(before[j][i].lap);
          expect(kart(p, i).r.progress).toBeGreaterThan(before[j][i].d - 1);
        }
        expect(p.race().ctx.raceTime).toBeGreaterThan(time + 2);
      });
      // Karts de l'ancien hôte (J1 et J2) : des bots, qui roulent.
      const d = g[0].net() as HostRaceDriver;
      expect(d).toBeInstanceOf(HostRaceDriver);
      expect([0, 1, 2, 3, 4].map((i) => d.isBot(d.toLocal[i]))).toEqual([true, true, false, false, false]);
      expect(kart(g[0], 0).k.speed).toBeGreaterThan(5);
      expect(kart(g[0], 3).r.item).toBe('etoile');
      expect(g[0].s.state.players.map((p) => p.id)).toEqual(['G0', 'G1', 'G2']);
      expect(g[1].s.debugInfo()).toMatchObject({ hostId: 'G0', hostEpoch: 1, electing: false });
    });

  it('la course reprise se termine : arrivées communes, retour au salon, nouvelle course', { timeout: SLOW }, async () => {
    const { hub, h, g, posts } = await room(40, { settings: { laps: 1 } });
    h.s.launch();
    run(hub, posts, 8);
    // Une arrivée déjà acquise ne se perd pas.
    const r2 = h.race().racers[2];
    r2.finished = true;
    r2.finishTime = 2.5;
    h.race().ctx.emit({ type: 'finish', racerId: 2 });
    run(hub, posts, 0.5);
    quit(hub, h);
    run(hub, g, 4);
    for (const p of g) expect(kart(p, 2).r).toMatchObject({ finished: true, finishTime: 2.5 });
    run(hub, g, 240 - 12, undefined);
    expect(g[0].s.isHost).toBe(true);
    expect(g.map((p) => p.s.state.inRace)).toEqual([false, false, false]);
    expect(g.map((p) => p.closed.length)).toEqual([0, 0, 0]);
    expect(g[0].s.launch()).toBe(true);
    run(hub, g, 8);
    expect(g.map((p) => p.s.inRaceLocal)).toEqual([true, true, true]);
    expect(g[1].race().ctx.phase).toBe(g[0].race().ctx.phase);
  });

  for (const lag of [0, 75])
    it(`au salon (${2 * lag} ms) : réglages et joueurs gardés, un nouveau venu entre avec le même code`, { timeout: SLOW }, async () => {
      const { hub, h, g } = await room(lag);
      h.s.setSettings({ laps: 2 });
      run(hub, [], 1);
      quit(hub, h);
      run(hub, [], 3);
      expect(hosts(g)).toEqual(['G0']);
      for (const p of g) {
        expect(p.s.state.settings.laps).toBe(2);
        expect(p.s.state.players.map((x) => x.id)).toEqual(['G0', 'G1', 'G2']);
        expect(p.s.state.players.filter((x) => x.host).map((x) => x.id)).toEqual(['G0']);
      }
      // L'ancien hôte revient par le code : simple invité.
      const back = await enter(hub, 'H2');
      run(hub, [], 2);
      expect(back.s.debugInfo()).toMatchObject({ role: 'client', hostId: 'G0' });
      expect(g[2].s.state.players).toHaveLength(4);
      expect(g[0].s.launch()).toBe(true);
      run(hub, [...g, back], 5);
      expect(back.s.inRaceLocal).toBe(true);
    });

  it('au tableau final : compte à rebours gardé, salon rouvert', { timeout: SLOW }, async () => {
    const { hub, h, g, posts } = await room(75);
    h.s.launch();
    run(hub, posts, 8);
    (h.net() as HostRaceDriver).endForAll();
    run(hub, posts, 3);
    expect(g[1].s.returnIn).toBeGreaterThan(0);
    quit(hub, h);
    run(hub, g, 3);
    expect(hosts(g)).toEqual(['G0']);
    expect(g.every((p) => p.race().ctx.phase === 'finished')).toBe(true);
    run(hub, g, T.NET_RETURN_DELAY);
    expect(g.map((p) => p.s.state.inRace)).toEqual([false, false, false]);
    expect(g[0].s.launch()).toBe(true);
  });

  it('deux départs de suite, puis le dernier joueur continue seul', { timeout: SLOW }, async () => {
    const { hub, h, g, posts } = await room(75);
    h.s.launch();
    run(hub, posts, 9);
    // Le successeur désigné disparaît au moment où il est attendu.
    h.s.close();
    run(hub, [], 0.09);
    drop(hub, g[0]);
    drop(hub, h);
    run(hub, g.slice(1), 4);
    expect(hosts(g.slice(1))).toEqual(['G1']);
    const t = g[2].race().ctx.raceTime;
    quit(hub, g[1]);
    run(hub, [g[2]], 4);
    expect(hosts([g[2]])).toEqual(['G2']);
    expect(g[2].s.debugInfo().hostEpoch).toBe(2);
    expect(g[2].race().ctx.raceTime).toBeGreaterThan(t + 1);
    expect(g[2].closed).toEqual([]);
  });

  it('usurpation : refusée tant que l’hôte est là', { timeout: SLOW }, async () => {
    const { hub, h, g, posts } = await room(20);
    h.s.launch();
    run(hub, posts, 7);
    const lie = (m: object): void => g[0].s.transport.send(null, 'rel', encodeJson(m));
    const fake = { ...g[0].s.state, e: 1, hostId: 'G0', players: g[0].s.state.players.map((p) => ({ ...p, host: p.id === 'G0' })) };
    run(hub, posts, 5, () => {
      if (Math.random() > 0.02) return;
      lie({ t: 'heir', e: 0 });
      lie({ t: 'heirOk', e: 0, tick: 1, karts: [] });
      lie({ t: 'lobby', s: fake });
      lie({ t: 'go', at: 0, ms: 9000 });
      lie({ t: 'rival', e: 0, n: 9, ask: true });
      lie({ t: 'over' });
      lie({ t: 'hostHere', e: 0 });
    });
    expect(hosts(posts)).toEqual(['H']);
    for (const p of posts) expect(p.closed).toEqual([]);
    for (const p of g) expect(p.s.debugInfo()).toMatchObject({ hostId: 'H', hostEpoch: 0, electing: false });
    expect(g[1].net()!.freeze.frozen).toBe(false);
  });

  it('coupure franche : l’hôte isolé est remplacé, puis s’efface à son retour', { timeout: SLOW }, async () => {
    const { hub, h, g, posts } = await room(30);
    h.s.launch();
    run(hub, posts, 7);
    hub.cut('H', 1);
    run(hub, posts, 14);
    expect(hosts(g)).toEqual(['G0']);
    hub.cut('H', 0);
    for (const p of g) {
      h.s.transport.onPeerJoin(p.id);
      p.s.transport.onPeerJoin('H');
    }
    run(hub, posts, 12);
    expect(hosts(posts)).toEqual(['G0']);
    expect(h.closed[0]).toContain('nouvel hôte');
    expect(g.map((p) => p.closed.length)).toEqual([0, 0, 0]);
  });

  it('coupure en deux groupes égaux : l’hôte garde le sien, l’autre s’arrête proprement', { timeout: SLOW }, async () => {
    const { hub, h, g, posts } = await room(30);
    h.s.launch();
    run(hub, posts, 7);
    hub.cut('G1', 1);
    hub.cut('G2', 1);
    run(hub, posts, 40);
    expect(hosts(posts)).toEqual(['H']);
    expect(g[0].closed).toEqual([]);
    expect(g[1].closed).toHaveLength(1);
    expect(g[2].closed).toHaveLength(1);
  });

  it('courte coupure de l’hôte : personne ne prend sa place', { timeout: SLOW }, async () => {
    const { hub, h, posts } = await room(30);
    h.s.launch();
    run(hub, posts, 7);
    hub.cut('H', 1);
    run(hub, posts, 4);
    hub.cut('H', 0);
    run(hub, posts, 5);
    expect(hosts(posts)).toEqual(['H']);
    expect(posts.every((p) => p.closed.length === 0 && !p.net()!.freeze.frozen)).toBe(true);
  });

  it('pendant les feux : le départ est donné par le nouvel hôte', { timeout: SLOW }, async () => {
    const { hub, h, g, posts } = await room(75);
    h.s.launch();
    run(hub, posts, 3);
    expect(g[0].race().ctx.phase).toBe('countdown');
    quit(hub, h);
    run(hub, g, 9);
    expect(hosts(g)).toEqual(['G0']);
    expect(g.map((p) => p.race().ctx.phase)).toEqual(['racing', 'racing', 'racing']);
    expect(Math.abs(g[1].race().ctx.raceTime - g[0].race().ctx.raceTime)).toBeLessThan(0.3);
  });

  it('en pause : la course reprend après un délai', { timeout: SLOW }, async () => {
    const { hub, h, g, posts } = await room(30);
    h.s.launch();
    run(hub, posts, 8);
    g[2].s.askPause(true);
    run(hub, posts, 1);
    expect(g[0].s.pause).not.toBeNull();
    const t = g[0].race().ctx.raceTime;
    quit(hub, h);
    run(hub, g, 6);
    expect(g.map((p) => p.s.pause)).toEqual([null, null, null]);
    for (const p of g) expect(p.race().ctx.raceTime).toBeGreaterThan(t + 1);
  });

  it('Coalitions : camps et score gardés', { timeout: SLOW }, async () => {
    const { hub, h, g, posts } = await room(30, { settings: { mode: 'teams' } as Partial<LobbySettings> });
    h.s.launch();
    run(hub, posts, 9);
    const camps = h.race().racers.map((r) => r.team);
    quit(hub, h);
    run(hub, g, 5);
    expect(hosts(g)).toEqual(['G0']);
    for (const p of g) expect(camps.map((_, i) => kart(p, i).r.team)).toEqual(camps);
    for (const p of g) expect(p.race().teams).toBeTruthy();
  });
});
