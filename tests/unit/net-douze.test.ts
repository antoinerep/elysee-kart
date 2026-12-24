/**
 * Salon en ligne jusqu'à 12 joueurs : limite selon l'hôte et le mode, bots, départ à plus de 8 karts, absence, retour et
 * pause, instantané complet à 12 karts. Sessions reliées en mémoire, sans réseau ni rendu.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Scene } from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import { RaceManager, type RaceOptions } from '../../src/core/RaceManager';
import { CHARACTERS } from '../../src/data/characters';
import { publishHazards } from '../../src/items/hazards';
import { createItemSystem } from '../../src/items/ItemSystem';
import { MAX_PROJECTILES, MAX_TRAPS } from '../../src/items/itemTuning';
import { ClientRaceDriver, HostRaceDriver, type NetRaceDriver } from '../../src/net/NetRace';
import { NetSession, ROOM_TEXT, type NetGameApi } from '../../src/net/NetSession';
import { createSnapshot, decodeSnapshot, neutralInput, snapshotBytes } from '../../src/net/protocol';
import { botsFor, roomLimit } from '../../src/net/seats';
import { NullTransport, type NetChannel } from '../../src/net/transport';
import * as T from '../../src/physics/tuning';
import { ringTrack } from './helpers/ringTrack';

const CHARS = CHARACTERS.filter((c) => c.unlocked).map((c) => c.id);

describe('limites', () => {
  it('12 places ; 8 si l’hôte est un téléphone ; 8 en Coalitions', () => {
    expect([roomLimit(false, false), roomLimit(false, true), roomLimit(true, false), roomLimit(true, true)]).toEqual([12, 8, 8, 8]);
    expect(T.NET_MAX_HUMANS).toBeLessThanOrEqual(T.RACE_MAX_RACERS);
  });
  it('les bots complètent à 8, jamais moins de 0', () => {
    expect([1, 7, 8, 9, 12].map((n) => botsFor(n, true))).toEqual([7, 1, 0, 0, 0]);
    expect(botsFor(3, false)).toBe(0);
  });
});

/** Réseau en mémoire : livre à la main (`pump`), dans l'ordre. */
class Hub {
  readonly nodes = new Map<string, Node>();
  private readonly queue: (() => void)[] = [];
  now = 0;
  bytes = 0;
  post(from: string, to: string | null, ch: NetChannel, data: ArrayBuffer): void {
    if (!this.nodes.has(from)) return;
    this.bytes = Math.max(this.bytes, ch === 'fast' ? data.byteLength : 0);
    for (const [id, n] of this.nodes) if (id !== from && (to === null || to === id)) this.queue.push(() => this.nodes.has(id) && n.onMessage(from, data, ch));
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
  s: NetSession;
  said: string[];
  closed: string[];
  race: () => RaceManager;
  net: () => NetRaceDriver;
}

describe('sessions', () => {
  const closing: NetSession[] = [];
  const win = { addEventListener() {}, removeEventListener() {}, location: { search: '' } };
  beforeAll(() => void vi.stubGlobal('window', win));
  afterEach(() => {
    for (const c of closing.splice(0)) c.close();
    win.location.search = '';
    vi.useRealTimers();
  });
  afterAll(() => void vi.unstubAllGlobals());

  async function join(hub: Hub, id: string, duo = false): Promise<Post> {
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
      startNetRace(opts: RaceOptions, _track: string, make: (r: RaceManager) => NetRaceDriver) {
        race = new RaceManager(new Scene(), ringTrack(), opts, { createItemSystem, createBotBrain });
        this.net = make(race);
      },
    };
    const s = new NetSession(id === 'H' ? 'host' : 'client', 'ABCDE', new Node(hub, id), game as unknown as NetGameApi, `Joueur ${id}`, CHARS[0], { trackId: 'test', laps: 3, difficulty: '150cc', bots: true });
    s.onClosed = (r) => void closed.push(r);
    closing.push(s);
    if (duo) s.setDuo(true);
    await s.start();
    hub.pump();
    return { s, said, closed, race: () => race!, net: () => game.net! };
  }
  async function room(guests: number, duos = 0): Promise<{ hub: Hub; h: Post; g: Post[] }> {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'] });
    const hub = new Hub();
    const h = await join(hub, 'H');
    const g: Post[] = [];
    for (let i = 0; i < guests; i++) g.push(await join(hub, `G${i}`, i < duos));
    return { hub, h, g };
  }

  it('hôte sur ordinateur : 12 joueurs aux pilotes tous différents, le 13e est refusé, l’annonce dit 12', async () => {
    const { hub, h, g } = await room(11);
    expect(h.s.seats).toBe(12);
    expect(new Set(h.s.state.players.map((p) => p.char)).size).toBe(12);
    expect(g.map((x) => [x.s.seats, x.s.maxSeats])).toEqual(g.map(() => [12, 12]));
    expect(h.s.publicInfo()).toMatchObject({ players: 12, max: 12 });
    expect((await join(hub, 'X')).closed).toEqual([ROOM_TEXT.full(12)]);
    g[0].s.setDuo(true);
    hub.pump();
    expect(h.s.seats).toBe(12);
    expect(g[0].said.at(-1)).toMatch(/^Salon complet : pas de place/);
  });

  it('hôte sur téléphone : 8 joueurs, le 9e est refusé ; un téléphone peut entrer dans un salon de 12', async () => {
    win.location.search = '?mobile=1';
    const { hub, h } = await room(7);
    expect([h.s.maxSeats, h.s.publicInfo().max]).toEqual([8, 8]);
    expect((await join(hub, 'X')).closed).toEqual([ROOM_TEXT.full(8)]);
    win.location.search = '';
    const big = await room(8);
    win.location.search = '?mobile=1';
    const phone = await join(big.hub, 'P');
    expect([phone.closed, phone.s.seats, phone.s.maxSeats]).toEqual([[], 10, 12]);
  });

  it('Coalitions : 8 joueurs au plus, impossibles à choisir ou à lancer au-delà', async () => {
    const { hub, h, g } = await room(7);
    h.s.setSettings({ mode: 'teams' });
    expect([h.s.mode, h.s.maxSeats, h.s.publicInfo().max]).toEqual(['teams', 8, 8]);
    expect((await join(hub, 'X')).closed).toEqual([ROOM_TEXT.teamsFull(8)]);
    h.s.setSettings({ mode: 'race' });
    await join(hub, 'Y');
    expect(h.s.seats).toBe(9);
    h.s.setSettings({ mode: 'teams', laps: 1 });
    hub.pump();
    expect([h.s.mode, h.s.maxSeats, h.s.state.settings.laps, g[0].s.mode]).toEqual(['race', 12, 1, 'race']);
    expect(h.said.at(-1)).toBe(ROOM_TEXT.teamsTooMany(8, 9));
    h.s.state.settings.mode = 'teams'; // même forcé, pas de départ
    expect(h.s.launch()).toBe(false);
    expect(h.s.state.inRace).toBe(false);
  });

  for (const [guests, duos, karts] of [[6, 0, 8], [5, 3, 9], [6, 5, 12]] as const)
    it(`départ : ${1 + guests + duos} joueurs sur ${1 + guests} postes = ${karts} karts chez tous`, async () => {
      const { hub, h, g } = await room(guests, duos);
      expect(h.s.launch()).toBe(true);
      hub.pump();
      const humans = 1 + guests + duos;
      for (const p of [h, ...g]) {
        expect(p.race().racers).toHaveLength(karts);
        expect(p.race().humanIds).toHaveLength(humans);
      }
      expect(g.flatMap((p) => (p.s.debugInfo().myGlobals as number[]))).toEqual(Array.from({ length: humans - 1 }, (_, i) => i + 1));
    });

  it('à 12 : tous reçoivent la course ; le dernier poste (2 joueurs) part, revient, met en pause et la relance', async () => {
    const { hub, h, g } = await room(6, 0);
    for (const i of [0, 1, 2, 3, 5]) g[i].s.setDuo(true);
    hub.pump();
    expect(h.s.launch()).toBe(true);
    hub.pump();
    const all = [h, ...g];
    const hd = h.net() as HostRaceDriver;
    const run = (s: number): void => {
      for (let i = 0; i < Math.round(s / T.FIXED_DT); i++) {
        vi.advanceTimersByTime(T.FIXED_DT * 1000);
        for (const p of all) if (hub.nodes.has(p.s.selfId)) p.net().step(T.FIXED_DT, { ...neutralInput(), throttle: 1 }, { ...neutralInput(), throttle: 1 });
        hub.pump();
      }
    };
    run(8);
    for (const p of g) {
      const d = p.net() as ClientRaceDriver;
      expect(d.debug.snapshotsReceived).toBeGreaterThan(60);
      expect(d.debug.reconcileError).toBeLessThan(3);
    }
    const last = g[5];
    expect(last.s.debugInfo().myGlobals).toEqual([10, 11]);
    expect(h.race().racers[11].input.throttle).toBe(1);

    const node = hub.nodes.get('G5')!;
    hub.nodes.delete('G5');
    h.s.transport.onPeerLeave('G5');
    hub.pump();
    expect([hd.isBot(9), hd.isBot(10), hd.isBot(11)]).toEqual([false, true, true]);
    run(1);
    expect(g[0].s.seats).toBe(10);
    hub.nodes.set('G5', node);
    last.s.transport.onPeerJoin('H');
    hub.pump();
    run(1);
    expect([hd.isBot(10), hd.isBot(11), h.s.seats]).toEqual([false, false, 12]);

    last.s.askPause(true);
    hub.pump();
    for (const p of all) expect([p.net().freeze.frozen, p.s.pause?.mine]).toEqual([true, p === last]);
    last.s.askPause(false);
    hub.pump();
    run(T.NET_PAUSE_COUNTDOWN + 0.2);
    for (const p of all) expect(p.net().freeze.frozen).toBe(false);
    expect(hub.bytes).toBeLessThan(1100);
  }, 60_000);
});

describe('instantané à 12 karts', () => {
  it('tous les objets posés et lancés sont transmis, sous 1 100 octets', () => {
    expect(T.NET_MAX_PROJECTILES).toBeGreaterThanOrEqual(MAX_TRAPS + MAX_PROJECTILES);
    expect(snapshotBytes(T.RACE_MAX_RACERS, T.NET_MAX_PROJECTILES)).toBeLessThan(1100);
    expect(createSnapshot().karts).toHaveLength(12);
    const track = ringTrack();
    const race = new RaceManager(new Scene(), track, { playerCharacterId: CHARS[0], coPlayerCharacterIds: CHARS.slice(1, 12), difficulty: '150cc', skipCountdown: true });
    const at = (i: number) => ({ active: true, x: i, z: -i, ownerId: i % 12 });
    publishHazards(track, {
      traps: Array.from({ length: MAX_TRAPS }, (_, i) => ({ ...at(i), radius: 1, barrier: false, freeLat: 0 })),
      projectiles: Array.from({ length: MAX_PROJECTILES }, (_, i) => ({ ...at(100 + i), vx: 0, vz: 0, targetId: -1 })),
    });
    let got: ArrayBuffer | null = null;
    const hd = new HostRaceDriver(race, race.humanIds.map((i) => ({ peerId: i ? `P${i}` : null, name: `J${i}` })), { sendFast: (_p, b, n) => void (got = b.slice(0, n)), sendJson: () => {}, rtt: () => 0, now: () => 1 }, 0, undefined);
    for (let i = 0; i < 2 * T.NET_TICK_STEPS; i++) hd.step(T.FIXED_DT, neutralInput());
    const out = createSnapshot();
    expect(got!.byteLength).toBe(872);
    expect(decodeSnapshot(got!, out, 0, 0, 0)).toBe(true);
    expect([out.kartCount, out.hazardCount]).toEqual([12, 56]);
    expect(out.hazards[55].owner).toBe((100 + MAX_PROJECTILES - 1) % 12);
  });
});
