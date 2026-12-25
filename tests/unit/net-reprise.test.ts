/**
 * Reprise après rechargement de la page (docs/ONLINE.md) : clé secrète, mémoire et expiration, clé fausse, place
 * réservée, poste à 2, ancienne place remplacée. Sessions reliées en mémoire, sans réseau ni rendu.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Scene } from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import { RaceManager, type RaceOptions } from '../../src/core/RaceManager';
import { otherTeam } from '../../src/core/teams';
import { CHARACTERS } from '../../src/data/characters';
import type { ClientRaceDriver, HostRaceDriver, NetRaceDriver } from '../../src/net/NetRace';
import { NetSession, ROOM_TEXT, type NetGameApi, type ResumedAs } from '../../src/net/NetSession';
import { MSG_JSON, decodeJson, msgType, neutralInput } from '../../src/net/protocol';
import { RESUME_KEY, clearMemo, isSeatKey, loadMemo, newSeatKey, saveMemo, type ResumeMemo } from '../../src/net/resumeMemo';
import { NullTransport, type NetChannel } from '../../src/net/transport';
import * as T from '../../src/physics/tuning';
import { ringTrack } from './helpers/ringTrack';

const CHARS = CHARACTERS.filter((c) => c.unlocked).map((c) => c.id);

function fakeStorage(): Storage {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 };
}
beforeEach(() => {
  vi.stubGlobal('sessionStorage', fakeStorage());
  vi.stubGlobal('localStorage', fakeStorage());
});
afterAll(() => void vi.unstubAllGlobals());

describe('mémoire de reprise', () => {
  const memo = (at: number): ResumeMemo => ({ code: 'ABCDE', key: newSeatKey(), hosts: ['H'], at, name: 'Léa', char: 'attal', duo: { name: 'Léo', char: 'bardella' }, racing: true });

  it('clés de 128 bits, toutes différentes', () => {
    const keys = new Set(Array.from({ length: 200 }, newSeatKey));
    expect(keys.size).toBe(200);
    for (const k of keys) expect(isSeatKey(k)).toBe(true);
    for (const k of ['', 'abc', 12, null]) expect(isSeatKey(k)).toBe(false);
  });

  it('relue telle quelle, dans l’onglet seulement ; expirée après NET_RESUME_MAX s, puis effacée', () => {
    const m = memo(1_000_000);
    saveMemo(m);
    expect(localStorage.getItem(RESUME_KEY)).toBeNull();
    expect(loadMemo(1_000_000 + T.NET_RESUME_MAX * 1000)).toEqual(m);
    expect(loadMemo(1_000_001 + T.NET_RESUME_MAX * 1000)).toBeNull();
    expect(sessionStorage.getItem(RESUME_KEY)).toBeNull();
  });

  it('application de l’écran d’accueil (iPhone) : gardée hors de l’onglet', () => {
    vi.stubGlobal('navigator', { standalone: true });
    saveMemo(memo(5000));
    vi.stubGlobal('sessionStorage', fakeStorage());
    expect(loadMemo(6000)?.code).toBe('ABCDE');
    clearMemo();
    expect(loadMemo(6000)).toBeNull();
    vi.stubGlobal('navigator', {});
  });

  it('illisible ou incomplète : ignorée et effacée', () => {
    for (const raw of ['{', 'null', '[]', JSON.stringify({ ...memo(1000), key: 'x' }), JSON.stringify({ ...memo(1000), hosts: [] }), JSON.stringify({ ...memo(1000), code: 'A1' })]) {
      sessionStorage.setItem(RESUME_KEY, raw);
      expect(loadMemo(1000)).toBeNull();
      expect(sessionStorage.getItem(RESUME_KEY)).toBeNull();
    }
  });
});

/* ───────────── Sessions ───────────── */

type Msg = Record<string, unknown>;
class Hub {
  readonly nodes = new Map<string, Node>();
  readonly seen: { from: string; to: string; m: Msg }[] = [];
  private readonly queue: (() => void)[] = [];
  post(from: string, to: string | null, ch: NetChannel, data: ArrayBuffer): void {
    if (!this.nodes.has(from)) return;
    for (const [id, n] of this.nodes) {
      if (id === from || (to !== null && to !== id)) continue;
      if (msgType(data) === MSG_JSON) this.seen.push({ from, to: id, m: decodeJson(data) as Msg });
      this.queue.push(() => this.nodes.has(id) && n.onMessage(from, data, ch));
    }
  }
  pump(): void {
    for (let n = 0; this.queue.length && n < 50_000; n++) this.queue.shift()!();
  }
}
class Node extends NullTransport {
  constructor(readonly hub: Hub, id: string) {
    super();
    this.selfId = id;
    hub.nodes.set(id, this);
  }
  alive(): boolean {
    return true;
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
  resumed: ResumedAs[];
  records: boolean[];
  race: () => RaceManager;
  net: () => NetRaceDriver | null;
  /** Mémoire de cet onglet (le stockage est commun à tous dans ce test). */
  memo: () => ResumeMemo;
}

describe('reprise d’une place', () => {
  const closing: NetSession[] = [];
  beforeAll(() => void vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {}, location: { search: '' } }));
  beforeEach(() => {
    vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {}, location: { search: '' } });
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'] });
    draw(1);
  });
  /** Tirages de la partie (graine de course : bots, adversaires) reproductibles. */
  function draw(seed: number): void {
    let s = seed * 7919;
    vi.spyOn(Math, 'random').mockImplementation(() => (s = (s * 16807) % 2147483647) / 2147483647);
  }
  afterEach(() => {
    for (const c of closing.splice(0)) c.close();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function enter(hub: Hub, id: string, o: { duo?: boolean; memo?: ResumeMemo } = {}): Promise<Post> {
    const p: Partial<Post> & Pick<Post, 'said' | 'closed' | 'resumed' | 'records'> = { said: [], closed: [], resumed: [], records: [] };
    let race: RaceManager | null = null;
    const game = {
      net: null as NetRaceDriver | null,
      get race() {
        return race!;
      },
      notify: (t: string) => void p.said.push(t),
      toMenu: () => {},
      createBotBrain,
      startNetRace(opts: RaceOptions, _t: string, make: (r: RaceManager) => NetRaceDriver, _n?: number, records = true) {
        p.records.push(records);
        race = new RaceManager(new Scene(), ringTrack(), opts, { createBotBrain });
        this.net = make(race);
      },
    };
    const s = new NetSession(id === 'H' ? 'host' : 'client', 'ABCDE', new Node(hub, id), game as unknown as NetGameApi, o.memo?.name ?? `Joueur ${id}`, CHARS[0], { trackId: 'test', laps: 3, difficulty: '150cc', bots: true });
    s.onClosed = (r) => void p.closed.push(r);
    s.onResumed = (r) => void p.resumed.push(r);
    closing.push(s);
    if (o.memo) s.resumeFrom(o.memo);
    else if (o.duo) s.setDuo(true);
    await s.start();
    // Chacun voit arriver l'autre, comme avec un vrai transport.
    for (const [other, n] of hub.nodes) {
      if (other === id) continue;
      n.onPeerJoin(id);
      s.transport.onPeerJoin(other);
    }
    hub.pump();
    const key = (): string => String(hub.seen.filter((x) => x.to === id && x.m.t === 'seat').at(-1)?.m.key ?? '');
    return Object.assign(p, {
      id,
      s,
      race: () => race!,
      net: () => game.net,
      memo: (): ResumeMemo => ({ code: 'ABCDE', key: key(), hosts: ['H'], at: 0, name: s.me!.name, char: s.me!.char, duo: s.me!.duo ? { name: s.me!.duo.name, char: s.me!.duo.char } : null, racing: true }),
    }) as Post;
  }
  /** L'onglet meurt ; `told` : l'hôte l'apprend tout de suite. */
  function die(hub: Hub, p: Post, told = true): void {
    hub.nodes.delete(p.id);
    if (told) for (const n of hub.nodes.values()) n.onPeerLeave(p.id);
    hub.pump();
  }
  function run(hub: Hub, posts: Post[], s: number): void {
    const inp = { ...neutralInput(), throttle: 1 };
    for (let i = 0; i < Math.round(s / T.FIXED_DT); i++) {
      vi.advanceTimersByTime(T.FIXED_DT * 1000);
      for (const p of posts) if (hub.nodes.has(p.id)) p.net()?.step(T.FIXED_DT, inp, inp);
      hub.pump();
    }
  }
  async function room(guests: number, duo = false): Promise<{ hub: Hub; h: Post; g: Post[] }> {
    const hub = new Hub();
    const h = await enter(hub, 'H');
    const g: Post[] = [];
    for (let i = 0; i < guests; i++) g.push(await enter(hub, `G${i}`, { duo: duo && i === 0 }));
    return { hub, h, g };
  }
  const bots = (h: Post, ids: number[]): boolean[] => ids.map((i) => (h.net() as HostRaceDriver).isBot(i));

  it('chaque invité a sa clé, connue de lui et de l’hôte seulement', async () => {
    const { hub, h, g } = await room(3);
    h.s.launch();
    hub.pump();
    const keys = g.map((p) => p.memo().key);
    expect(new Set(keys).size).toBe(3);
    keys.forEach((k, i) => {
      expect(isSeatKey(k)).toBe(true);
      for (const x of hub.seen) if (JSON.stringify(x.m).includes(k)) expect([x.from, x.to].sort()).toEqual([`G${i}`, 'H']);
      expect(JSON.stringify(h.s.debugInfo())).not.toContain(k);
    });
    // Notée dans l'onglet, effacée en quittant.
    expect(loadMemo(Date.now())).toMatchObject({ code: 'ABCDE', hosts: ['H'] });
    g[2].s.close();
    expect(sessionStorage.getItem(RESUME_KEY)).toBeNull();
  });

  for (const told of [true, false])
    it(`poste à 2 rechargé en course (${told ? 'départ vu' : 'pas encore déclaré parti'}) : mêmes karts, aucun doublon`, async () => {
      draw(told ? 1 : 6); // 6 : un choc prédit contre un kart en retard laissait l'invité à 5,24 m de sa place chez l'hôte
      const { hub, h, g } = await room(2, true);
      h.s.launch();
      hub.pump();
      run(hub, [h, ...g], 7);
      const memo = g[0].memo();
      const other = g[0].net();
      expect(other?.localCount).toBe(2);
      die(hub, g[0], told);
      run(hub, [h, g[1]], 1);
      expect(bots(h, [1, 2, 3])).toEqual([told, told, false]);
      h.race().racers[1].lap = 2;
      h.race().racers[1].item = 'etoile';
      const back = await enter(hub, 'N', { memo });
      expect(back.resumed).toEqual(['race']);
      // Pendant qu'il charge, les stagiaires conduisent.
      expect(bots(h, [1, 2])).toEqual([true, true]);
      expect(h.s.state.players.map((p) => p.id).sort()).toEqual(['G1', 'H', 'N']);
      expect(h.s.seats).toBe(4);
      expect(back.s.debugInfo()).toMatchObject({ myGlobals: [1, 2], seats: 4 });
      expect(back.records).toEqual([false]);
      const all = [h, g[1], back];
      run(hub, all, 0.6);
      expect(bots(h, [1, 2, 3])).toEqual([false, false, false]);
      run(hub, all, 2);
      expect(back.race().raceTime).toBeCloseTo(h.race().raceTime, 0);
      expect([back.race().racers[0].lap, back.race().racers[0].item]).toEqual([h.race().racers[1].lap, h.race().racers[1].item]);
      for (const l of [0, 1]) {
        expect(back.race().racers[l].character.id).toBe(h.race().racers[l + 1].character.id);
        expect(back.race().karts[l].position.distanceTo(h.race().karts[l + 1].position)).toBeLessThan(3);
        expect(h.race().racers[l + 1].input.throttle).toBe(1);
      }
      // Un second rechargement marche avec la même clé.
      die(hub, back);
      const again = await enter(hub, 'M', { memo });
      run(hub, [h, g[1], again], 0.6);
      expect([again.resumed, bots(h, [1, 2])]).toEqual([['race'], [false, false]]);
    }, 60_000);

  it('Coalitions : page rechargée après une Veste Retournée, il retrouve les camps du moment et non ceux du départ', async () => {
    const { hub, h, g } = await room(1);
    h.s.setSettings({ mode: 'teams' });
    hub.pump();
    h.s.launch();
    hub.pump();
    run(hub, [h, ...g], 7);
    const memo = g[0].memo();
    die(hub, g[0]);
    const r = h.race();
    // L'échange se fait pendant que la page se recharge : l'hôte et un bot d'en face.
    const from = r.racers[0].team!;
    const bot = r.racers.findIndex((x, i) => i > 1 && x.team !== from);
    expect(bot).toBeGreaterThan(1);
    r.setTeam(bot, from);
    r.setTeam(0, otherTeam(from));
    const back = await enter(hub, 'N', { memo });
    run(hub, [h, back], 1);
    expect(back.resumed).toEqual(['race']);
    const globals = (back.net() as ClientRaceDriver).toGlobal;
    expect(back.race().racers.map((x) => x.team)).toEqual(globals.map((i) => r.racers[i].team));
    expect(back.race().karts.map((x) => x.team)).toEqual(globals.map((i) => r.karts[i].team));
  }, 60_000);

  it('clé fausse, vide ou d’un exclu : refusée, sans toucher à la place ; l’ancienne page encore ouverte est fermée', async () => {
    const { hub, h, g } = await room(2);
    h.s.launch();
    hub.pump();
    const memo = g[0].memo();
    for (const [i, key] of [newSeatKey(), '', 'zz'].entries()) {
      const bad = await enter(hub, `B${i}`, { memo: { ...memo, key } });
      expect(bad.closed).toEqual([ROOM_TEXT.seatLost]);
    }
    expect(h.s.state.players.map((p) => p.id)).toEqual(['H', 'G0', 'G1']);
    expect(bots(h, [1])).toEqual([false]);
    const dup = await enter(hub, 'D', { memo });
    expect(dup.resumed).toEqual(['race']);
    expect(g[0].closed).toEqual([ROOM_TEXT.seatMoved]);
    expect(h.s.state.players.map((p) => p.id)).toEqual(['H', 'G1', 'D']);
    const kicked = g[1].memo();
    h.s.kick('G1');
    hub.pump();
    expect((await enter(hub, 'K', { memo: kicked })).closed).toEqual([ROOM_TEXT.seatLost]);
  });

  it('salon plein : la place d’un joueur coupé en course est gardée NET_RESUME_MAX s, puis rendue', async () => {
    const { hub, h, g } = await room(11);
    h.s.launch();
    hub.pump();
    const all = [h, ...g];
    run(hub, all, 0.5);
    const node = hub.nodes.get('G3')!;
    die(hub, g[3]);
    expect(h.s.seats).toBe(11);
    expect(h.s.publicInfo()).toMatchObject({ players: 12, max: 12 });
    expect((await enter(hub, 'X')).closed).toEqual([ROOM_TEXT.full(12)]);
    // Revenu dans la même page…
    hub.nodes.set('G3', node);
    g[3].s.transport.onPeerJoin('H');
    hub.pump();
    expect([h.s.seats, bots(h, [4])]).toEqual([12, [false]]);
    // … ou après un rechargement.
    const memo = g[3].memo();
    die(hub, g[3]);
    const back = await enter(hub, 'N', { memo });
    expect([back.resumed, h.s.seats]).toEqual([['race'], 12]);
    // Délai passé : la place est libre, et lui est refusé tant que le salon est plein.
    const memo5 = g[5].memo();
    die(hub, g[5]);
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + T.NET_RESUME_MAX * 1000 + 1);
    expect((await enter(hub, 'Y')).closed).toEqual([]);
    expect(h.s.seats).toBe(12);
    expect((await enter(hub, 'Z', { memo: memo5 })).closed).toEqual([ROOM_TEXT.full(12)]);
    vi.mocked(performance.now).mockRestore();
  }, 60_000);

  it('trop tard, course finie, ou simple salon : il retrouve le salon, son pseudo et son pilote', async () => {
    const { hub, h, g } = await room(3);
    const lobby = g[2].memo();
    die(hub, g[2]);
    const a = await enter(hub, 'A', { memo: lobby });
    expect([a.resumed, a.s.me?.name, a.s.me?.char]).toEqual([['lobby'], lobby.name, lobby.char]);
    h.s.launch();
    hub.pump();
    const late = g[0].memo();
    die(hub, g[0]);
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + T.NET_RESUME_MAX * 1000 + 1);
    const b = await enter(hub, 'B', { memo: late });
    expect([b.resumed, b.net(), bots(h, [1])]).toEqual([['late'], null, [true]]);
    vi.mocked(performance.now).mockRestore();
    const done = g[1].memo();
    die(hub, g[1]);
    h.race().racers[2].finished = true;
    const c = await enter(hub, 'C', { memo: done });
    expect([c.resumed, c.net()]).toEqual([['done'], null]);
    h.s.hostBackToLobby();
    hub.pump();
    expect(h.s.state.players).toHaveLength(4);
  });

  it('salon disparu : abandon après NET_RESUME_WAIT s, clé effacée et jamais envoyée à un autre', async () => {
    const hub = new Hub();
    const key = newSeatKey();
    const memo: ResumeMemo = { code: 'ABCDE', key, hosts: ['parti'], at: Date.now(), name: 'Léa', char: CHARS[1], duo: null, racing: true };
    saveMemo(memo);
    await enter(hub, 'H'); // un autre poste occupe le même code
    const p = await enter(hub, 'A', { memo });
    vi.advanceTimersByTime((T.NET_RESUME_WAIT - 1) * 1000);
    hub.pump();
    expect(p.closed).toEqual([]);
    vi.advanceTimersByTime(1500);
    expect(p.closed).toEqual(['Salon introuvable : la partie est terminée ou l’hôte est parti.']);
    expect(sessionStorage.getItem(RESUME_KEY)).toBeNull();
    expect(JSON.stringify(hub.seen)).not.toContain(key);
  });
});
