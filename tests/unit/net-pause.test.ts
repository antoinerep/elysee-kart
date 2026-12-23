/** Pause commune en ligne : règles de l'hôte, gel des deux pilotes de course, reprise sans saut, délais suspendus. */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Scene } from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import { RaceManager, type RaceOptions } from '../../src/core/RaceManager';
import { createItemSystem } from '../../src/items/ItemSystem';
import { ClientRaceDriver, HostRaceDriver, type NetRaceDriver } from '../../src/net/NetRace';
import { NetSession, type NetGameApi } from '../../src/net/NetSession';
import { FreezeClock, PauseRules } from '../../src/net/pause';
import { neutralInput } from '../../src/net/protocol';
import { NullTransport, type NetChannel } from '../../src/net/transport';
import * as T from '../../src/physics/tuning';
import { ringTrack } from './helpers/ringTrack';

const S = 1000;

describe('pause — règles de l’hôte', () => {
  it('refus : feux, course finie ; une seule pause à la fois ; limite par poste', () => {
    const r = new PauseRules();
    expect(r.request('A', 1, 'countdown', 0)).toBe('lights');
    expect(r.request('A', -1, 'racing', 0)).toBe('done');
    expect(r.request('A', 1, 'finished', 0)).toBe('done');
    let t = 0;
    for (let i = 0; i < T.NET_PAUSE_LIMIT; i++) {
      expect(r.request('A', 1, 'racing', t)).toBeNull();
      expect(r.request('B', 2, 'racing', t)).toBe('busy');
      expect(r.resume('A', false, t)).toBe(true);
      t += T.NET_PAUSE_COUNTDOWN * S;
    }
    expect(r.request('A', 1, 'racing', t)).toBe('limit');
    expect(r.request('B', 2, 'racing', t)).toBeNull();
    r.reset();
    expect(r.request('A', 1, 'racing', t)).toBeNull();
  });

  it('reprise : le demandeur ou l’hôte, personne d’autre ; départ du demandeur ; délai maximal', () => {
    const r = new PauseRules();
    r.request('A', 1, 'racing', 0);
    expect(r.resume('B', false, 1)).toBe(false);
    expect(r.left('B', 1)).toBe(false);
    expect(r.resume('H', true, 1)).toBe(true);
    expect(r.goAt).toBe(1 + T.NET_PAUSE_COUNTDOWN * S);
    expect(r.resume('A', false, 2)).toBe(false); // 3-2-1 déjà lancé
    r.request('A', 1, 'racing', 5 * S);
    expect(r.left('A', 6 * S)).toBe(true);
    expect(r.reason).toBe('left');
    r.request('B', 2, 'racing', 20 * S);
    expect(r.tick((20 + T.NET_PAUSE_MAX) * S - 1)).toBe(false);
    expect(r.tick((20 + T.NET_PAUSE_MAX) * S)).toBe(true);
    expect(r.reason).toBe('time');
  });

  it('horloge de course : les pauses n’y comptent pas', () => {
    let now = 0;
    const f = new FreezeClock(() => now);
    now = 10;
    f.freeze(now);
    now = 50;
    expect([f.frozen, f.raceNow()]).toEqual([true, 10]);
    f.release(60);
    now = 59;
    expect(f.frozen).toBe(true);
    now = 65;
    expect([f.frozen, f.raceNow()]).toEqual([false, 15]);
  });
});

/* ───────────── Sessions reliées en mémoire, avec latence ───────────── */

const LAG = 50;
class Hub {
  readonly nodes = new Map<string, Node>();
  post(from: string, to: string | null, ch: NetChannel, data: ArrayBuffer): void {
    for (const id of this.nodes.keys()) if (id !== from && (to === null || to === id)) setTimeout(() => this.nodes.has(from) && this.nodes.get(id)?.onMessage(from, data, ch), LAG);
  }
}
class Node extends NullTransport {
  constructor(
    readonly hub: Hub,
    id: string,
  ) {
    super();
    this.selfId = id;
    hub.nodes.set(id, this);
  }
  override send(to: string | null = null, ch: NetChannel = 'rel', data?: ArrayBuffer, len?: number): void {
    if (data) this.hub.post(this.selfId, to, ch, data.slice(0, len ?? data.byteLength));
  }
}
interface Post {
  s: NetSession;
  race: () => RaceManager;
  net: () => NetRaceDriver;
  refused: string[];
}

describe('pause — sessions', () => {
  const closing: NetSession[] = [];
  beforeAll(() => void vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} }));
  afterEach(() => {
    for (const c of closing.splice(0)) c.close();
    vi.useRealTimers();
  });
  afterAll(() => void vi.unstubAllGlobals());

  async function join(hub: Hub, id: string, char: string): Promise<Post> {
    let race: RaceManager | null = null;
    const game = {
      net: null as NetRaceDriver | null,
      get race() {
        return race!;
      },
      notify: () => {},
      toMenu: () => {},
      createBotBrain,
      startNetRace(opts: RaceOptions, _t: string, make: (r: RaceManager) => NetRaceDriver) {
        race = new RaceManager(new Scene(), ringTrack(), opts, { createItemSystem, createBotBrain });
        this.net = make(race);
      },
    };
    const s = new NetSession(id === 'H' ? 'host' : 'client', 'ABCDE', new Node(hub, id), game as unknown as NetGameApi, `Joueur ${id}`, char, { trackId: 'test', laps: 3, difficulty: '150cc', bots: true });
    closing.push(s);
    const refused: string[] = [];
    s.onPauseRefused = (w) => refused.push(w);
    await s.start();
    vi.advanceTimersByTime(LAG * 3);
    return { s, race: () => race!, net: () => game.net!, refused };
  }
  /** Fait vivre tous les postes : 3 pas de physique toutes les 25 ms. */
  function run(posts: Post[], sec: number): void {
    const gas = { ...neutralInput(), throttle: 1 };
    for (let i = 0; i < sec * 40; i++) {
      vi.advanceTimersByTime(25);
      for (const p of posts) if (p.s.inRaceLocal) for (let k = 0; k < 3; k++) p.net().step(T.FIXED_DT, gas, null);
    }
  }
  const poses = (p: Post): number[] => p.race().karts.flatMap((k) => [k.position.x, k.position.z]).concat(p.race().raceTime);
  async function start(ids: string[]): Promise<Post[]> {
    vi.useFakeTimers();
    const hub = new Hub();
    const chars = ['philippe', 'attal', 'melenchon'];
    const posts: Post[] = [];
    for (const [i, id] of ids.entries()) posts.push(await join(hub, id, chars[i]));
    run(posts, 1);
    expect(posts[0].s.launch()).toBe(true);
    run(posts, 1);
    return posts;
  }

  it('pause de l’invité : tout est figé plus longtemps que NET_TIMEOUT, l’hôte reprend, aucun saut chez l’invité', async () => {
    const [h, a, b] = await start(['H', 'A', 'B']);
    a.s.askPause(true);
    run([h, a, b], 0.3);
    expect(a.refused).toEqual(['lights']);
    run([h, a, b], T.NET_START_DELAY + 5);
    const hd = h.net() as HostRaceDriver;
    const cd = a.net() as ClientRaceDriver;
    const lead = (): number => cd.debug.tick - cd.snap.ack;
    /** Plus grand écart avec l'hôte pendant 1 s de course. */
    const worst = (): number => {
      let m = 0;
      for (let i = 0; i < 20; i++) {
        run([h, a, b], 0.05);
        m = Math.max(m, cd.debug.reconcileError);
      }
      return m;
    };
    const before = { err: worst(), lead: lead(), snaps: cd.debug.snaps };

    a.s.askPause(true);
    run([h, a, b], 0.3);
    for (const p of [h, a, b]) expect(p.net().freeze.frozen).toBe(true);
    expect([h, a, b].map((p) => [p.s.pause!.name, p.s.pause!.mine, p.s.pause!.canResume])).toEqual([['Joueur A', false, true], ['Joueur A', true, true], ['Joueur A', false, false]]);
    const at = [h, a, b].map(poses);
    run([h, a, b], T.NET_TIMEOUT + T.NET_RELAY_TIMEOUT);
    b.s.askPause(false); // ni l'hôte, ni le demandeur
    run([h, a, b], 1);
    expect([h, a, b].map(poses)).toEqual(at);
    expect([h.s.state.players.length, a.s.isClosed, b.s.isClosed, hd.isBot(1), hd.isBot(2)]).toEqual([3, false, false, false, false]);

    h.s.askPause(false);
    run([h, a, b], T.NET_PAUSE_COUNTDOWN - 0.5);
    expect([h, a, b].every((p) => p.net().freeze.frozen && p.s.pause!.goAt > 0)).toBe(true);
    run([h, a, b], 0.6);
    const err = worst();
    expect([h, a, b].map((p) => [p.net().freeze.frozen, p.s.pause])).toEqual([[false, null], [false, null], [false, null]]);
    // Même avance de l'invité sur l'hôte qu'avant : ni file d'entrées plus longue, ni kart replacé.
    expect(Math.abs(lead() - before.lead)).toBeLessThanOrEqual(3);
    expect(cd.debug.snaps).toBe(before.snaps);
    // Un ou deux ticks de décalage au plus (0,5 m par tick à pleine vitesse), à comparer aux 3 m d'un saut.
    expect(err).toBeLessThan(before.err + 1);
    expect(Math.abs(a.race().raceTime - h.race().raceTime)).toBeLessThan(0.1);
  }, 60_000);

  it('délai maximal, départ du demandeur, « Terminer pour tout le monde »', async () => {
    const [h, a, b] = await start(['H', 'A', 'B']);
    run([h, a, b], T.NET_START_DELAY + 4);
    h.s.askPause(true);
    run([h, a, b], 0.3);
    a.s.askPause(false);
    run([h, a, b], T.NET_PAUSE_MAX - 1);
    expect(a.net().freeze.frozen && a.s.pause!.goAt === 0).toBe(true);
    run([h, a, b], T.NET_PAUSE_COUNTDOWN + 1.5);
    expect([h, a, b].map((p) => p.net().freeze.frozen)).toEqual([false, false, false]);

    a.s.askPause(true);
    run([h, a, b], 1);
    a.s.leaveRace();
    run([h, a, b], 0.3);
    expect([b.s.pause!.reason, b.s.pause!.goAt > 0]).toEqual(['left', true]);
    run([h, a, b], T.NET_PAUSE_COUNTDOWN + 0.3);
    expect([h, b].map((p) => p.net().freeze.frozen)).toEqual([false, false]);

    b.s.askPause(true);
    run([h, a, b], 0.3);
    h.s.endForAll();
    run([h, a, b], 0.3);
    expect([h.s.pause, b.s.pause, b.race().phase]).toEqual([null, null, 'finished']);
    h.s.askPause(true);
    expect(h.refused).toEqual(['done']);
  }, 60_000);

  it('inactivité et délai de retour : le temps de pause ne compte pas ; un revenant voit la pause', async () => {
    const [h, a, b] = await start(['H', 'A', 'B']);
    run([h, a, b], T.NET_START_DELAY + 4);
    const hd = h.net() as HostRaceDriver;
    const idle: number[] = [];
    hd.onIdle = (id) => idle.push(id);
    hd.peerLeft('B');
    a.s.askPause(true);
    run([h, a, b], T.NET_RESUME_MAX + 10);
    expect(idle).toEqual([]);
    expect(hd.peerBack('B')).toBe('back');
    // `hello` d'un poste déjà connu (coupure brève) : l'état de la pause lui est renvoyé.
    (b.s as unknown as { endPause(): void }).endPause();
    b.net().freeze.release(0);
    expect(b.net().freeze.frozen).toBe(false);
    (b.s as unknown as { sendHello(p: string): void }).sendHello('H');
    run([h, a, b], 0.3);
    expect([b.net().freeze.frozen, b.s.pause!.name]).toEqual([true, 'Joueur A']);
  }, 60_000);
});
