/** Retour d'un invité dans la même course : qui reprend son kart, qui ne le reprend pas ; hôte muet ; coupure de ce poste. */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Scene } from 'three';
import { RaceManager } from '../../src/core/RaceManager';
import { HostRaceDriver, type NetLink } from '../../src/net/NetRace';
import { NetSession, type NetGameApi } from '../../src/net/NetSession';
import { HybridTransport } from '../../src/net/hybridTransport';
import { MSG_JSON, decodeJson, encodeInputs, encodeJson, msgType, neutralInput } from '../../src/net/protocol';
import { NullTransport, type NetChannel, type NetTransport } from '../../src/net/transport';
import * as T from '../../src/physics/tuning';
import { ringTrack } from './helpers/ringTrack';

function setup(guests: (string | null)[]) {
  const chars = ['philippe', 'bardella', 'attal', 'melenchon'].slice(0, guests.length + 1);
  const race = new RaceManager(new Scene(), ringTrack(), { playerCharacterId: chars[0], coPlayerCharacterIds: chars.slice(1), difficulty: '150cc', bots: 0, skipCountdown: true });
  const clock = { ms: 0 };
  const sent: { to: string | null; m: Record<string, unknown> }[] = [];
  const fast: (string | null)[] = [];
  const link: NetLink = { sendFast: (p) => void fast.push(p), sendJson: (to, m) => void sent.push({ to, m: m as Record<string, unknown> }), rtt: () => 0, now: () => clock.ms };
  const hd = new HostRaceDriver(race, [{ peerId: null, name: 'H' }, ...guests.map((peerId, i) => ({ peerId, name: `G${i}` }))], link, 0, undefined);
  const run = (s: number, each?: () => void): void => {
    for (let i = 0; i < Math.round(s / T.FIXED_DT); i++) {
      clock.ms += T.FIXED_DT * 1000;
      each?.();
      hd.step(T.FIXED_DT, neutralInput(), null);
    }
  };
  return { race, hd, run, clock, sent, fast };
}
const packet = (tick: number, ids: number[], throttle: number): ArrayBuffer => {
  const buf = new ArrayBuffer(64);
  const inp = { ...neutralInput(), throttle };
  const len = encodeInputs(buf, tick, ids, ids.length, () => inp);
  return buf.slice(0, len);
};

describe('retour en course — pilote de l’hôte', () => {
  it('le poste reprend ses deux karts là où les stagiaires les ont menés, et ses commandes comptent de nouveau', () => {
    const s = setup(['A', 'A']);
    s.run(1);
    expect(s.hd.peerLeft('A')).toBe(2);
    expect(s.hd.waiting()).toBe(1);
    s.run(5);
    const x = s.race.karts[1].position.clone();
    expect(s.hd.peerBack('A')).toBe('back');
    expect(s.race.karts[1].position.distanceTo(x)).toBe(0);
    expect([s.hd.isBot(1), s.hd.isBot(2), s.hd.waiting()]).toEqual([false, false, 3]);
    s.fast.length = 0;
    let tick = 1000;
    s.run(0.5, () => void s.hd.onInput('A', packet(++tick, [1, 2], 1)));
    expect(s.race.racers[1].input.throttle).toBeGreaterThan(0.9);
    expect(s.fast).toContain('A');
    // Plus rien reçu : neutre, donc plus de stagiaire aux commandes.
    s.run(T.NET_INPUT_QUEUE_MAX / 60 + T.NET_INPUT_HOLD + 0.1);
    expect(s.race.racers[1].input.throttle).toBe(0);
  });

  it('trop tard : il regarde le stagiaire finir', () => {
    const s = setup(['A']);
    s.hd.peerLeft('A');
    s.clock.ms += T.NET_RESUME_MAX * 1000 + 1;
    expect(s.hd.peerBack('A')).toBe('late');
    expect(s.hd.isBot(1)).toBe(true);
    s.fast.length = 0;
    s.run(0.2);
    expect(s.fast).toContain('A');
  });

  it('départ voulu : aucun retour ; inactif : le stagiaire garde le volant', () => {
    const q = setup(['A']);
    q.hd.peerLeft('A');
    q.hd.peerLeft('A', true);
    expect(q.hd.peerBack('A')).toBe('none');
    expect(q.hd.isBot(1)).toBe(true);
    const i = setup(['A']);
    i.race.racers[0].finished = true;
    i.run(T.NET_IDLE_LIMIT + 1);
    expect(i.hd.isBot(1)).toBe(true);
    i.hd.peerLeft('A');
    expect(i.hd.peerBack('A')).not.toBe('back');
    expect(i.hd.isBot(1)).toBe(true);
  }, 20_000);

  it('course terminée pendant l’absence : il reçoit les résultats', () => {
    const s = setup(['A']);
    s.run(0.5);
    s.hd.peerLeft('A');
    s.hd.endForAll();
    s.run(0.1);
    s.sent.length = 0;
    expect(s.hd.peerBack('A')).not.toBe('back');
    expect(s.sent.map((x) => [x.to, x.m.t])).toEqual([['A', 'results']]);
  });
});

/* ───────────── Session et transport ───────────── */

class Wire extends NullTransport {
  up = true;
  out: Record<string, unknown>[] = [];
  constructor(id: string) {
    super();
    this.selfId = id;
  }
  alive(): boolean {
    return this.up;
  }
  override send(_p?: string | null, _c?: NetChannel, data?: ArrayBuffer, len?: number): void {
    if (data && msgType(data) === MSG_JSON) this.out.push(decodeJson(data.slice(0, len ?? data.byteLength)) as Record<string, unknown>);
  }
}
const said: string[] = [];
const game = { notify: (t: string) => void said.push(t), net: null } as unknown as NetGameApi;
const settings = { trackId: 'test', laps: 1, difficulty: '150cc' as const, bots: true };

describe('retour en course — session et transport', () => {
  const closing: { close(): void }[] = [];
  beforeAll(() => {
    vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} });
  });
  afterEach(() => {
    for (const c of closing.splice(0)) c.close();
    vi.useRealTimers();
    said.length = 0;
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  async function guest(): Promise<{ s: NetSession; w: Wire; hear: () => void }> {
    vi.useFakeTimers();
    const w = new Wire('A');
    const s = new NetSession('client', 'ABCDE', w, game, 'Alice', 'attal', settings);
    closing.push(s);
    await s.start();
    w.onPeerJoin('H');
    const p = (id: string, host: boolean) => ({ id, name: id, char: host ? 'philippe' : 'attal', ready: true, ping: 0, host });
    const hear = (): void => w.onMessage('H', encodeJson({ t: 'lobby', s: { v: T.NET_PROTOCOL_VERSION, hostId: 'H', players: [p('H', true), p('A', false)], settings, inRace: true } }), 'rel');
    hear();
    return { s, w, hear };
  }

  it('hôte muet, liaison ouverte : attendu NET_HOST_GRACE s, et la partie reprend s’il revient', async () => {
    const { s, hear } = await guest();
    vi.advanceTimersByTime((T.NET_TIMEOUT + 5) * 1000);
    expect([s.isClosed, s.hostSilent, said.length]).toEqual([false, true, 1]);
    hear();
    vi.advanceTimersByTime(500);
    expect([s.isClosed, s.hostSilent]).toEqual([false, false]);
    vi.advanceTimersByTime((T.NET_TIMEOUT + T.NET_HOST_GRACE + 1) * 1000);
    expect([s.isClosed, s.isHost]).toEqual([false, true]); // plus personne d'autre : il garde la partie
  });

  it('hôte muet, liaison morte : remplacé à NET_TIMEOUT', async () => {
    const { s, w } = await guest();
    w.up = false;
    vi.advanceTimersByTime((T.NET_TIMEOUT - 0.5) * 1000);
    expect(s.isHost).toBe(false);
    vi.advanceTimersByTime(1000);
    expect([s.isClosed, s.isHost]).toEqual([false, true]);
  });

  it('coupure du réseau de ce poste : l’hôte n’est pas déclaré parti tant qu’elle dure', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    const direct = new Wire('A');
    const link = { kind: 'mqtt' as const, name: 'b', gapMs: 90, isOpen: false, onFrame() {}, onState() {}, open() {}, close() {}, publish() {} };
    const t = new HybridTransport(direct, 'client', [{ kind: 'mqtt', name: 'b', url: 'x' }], false, () => link);
    closing.push(t);
    const left: string[] = [];
    t.onPeerLeave = (id) => left.push(id);
    await t.join('elysee-kart/v1/ABCDE');
    vi.useFakeTimers({ now: Date.now() });
    // Liaison directe avec l'hôte (type 20 : clé de son identité de relais).
    direct.onPeerJoin('H');
    direct.onMessage('H', new Uint8Array([20, 1, ...new Uint8Array(65).fill(4)]).buffer, 'rel');
    // `join` a créé la minuterie en temps réel : on la rejoue ici.
    const tick = (s: number): void => {
      for (let i = 0; i < s * 2; i++) {
        vi.advanceTimersByTime(500);
        (t as unknown as { tick(): void }).tick();
      }
    };
    vi.stubGlobal('navigator', { onLine: false });
    tick(1);
    direct.onPeerLeave('H');
    tick(15);
    expect([left, (t as NetTransport).alive!('H')]).toEqual([[], true]);
    vi.stubGlobal('navigator', { onLine: true });
    tick(T.NET_RELAY_RECOVER + 3);
    expect([left, (t as NetTransport).alive!('H')]).toEqual([['H'], false]);
  });
});
