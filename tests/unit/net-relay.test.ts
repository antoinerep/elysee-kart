/**
 * Relais de secours (docs/ONLINE.md § Relais) : canal fiable sous pertes, doublons et désordre ; chiffrement, signature
 * et rejets ; un seul envoi pour plusieurs invités ; débit borné ; bascule direct ↔ relais ; client MQTT minimal.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as T from '../../src/physics/tuning';
import { HybridTransport } from '../../src/net/hybridTransport';
import { JitterClock } from '../../src/net/interp';
import { MSG_INPUT, createDecodedInputs, decodeInputs, encodeInputs, encodeJson, neutralInput } from '../../src/net/protocol';
import { RelayIdentity, ReplayWindow, deriveRoomKeys, hex, importPeerKey, openFrame, type Bytes, type RoomKeys } from '../../src/net/relayCrypto';
import { MqttLink, MqttParser, mqttPacket, type RelayLink } from '../../src/net/relayLinks';
import { InputBatcher, InputUnbatcher, Reader, ReliableReceiver, ReliableSender, Writer } from '../../src/net/relayWire';
import { RELAY_ENDPOINTS } from '../../src/net/relays';
import { describeIceFailure } from '../../src/net/rtcProbe';
import { NullTransport, relayEndpoints, type NetChannel } from '../../src/net/transport';
import { NodeWebSocket, startMiniBroker } from '../e2e/helpers/miniBroker';

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
async function until(f: () => boolean, ms = 6000): Promise<void> {
  const t = performance.now();
  while (!f()) {
    if (performance.now() - t > ms) throw new Error('délai dépassé');
    await wait(10);
  }
}

/** Service en mémoire : pertes, doublons, désordre, panne. */
class Bus {
  readonly links = new Set<MemLink>();
  readonly sent: { topic: string; frame: Bytes; at: number }[] = [];
  loss = 0;
  dup = 0;
  jitter = 0;
  down = false;
  publish(topic: string, frame: Bytes): void {
    this.sent.push({ topic, frame, at: performance.now() });
    for (const l of this.links)
      if (l.sub === topic) {
        const n = Math.random() < this.loss ? 0 : Math.random() < this.dup ? 2 : 1;
        for (let i = 0; i < n; i++) setTimeout(() => l.isOpen && l.onFrame(frame.slice()), 2 + Math.random() * this.jitter);
      }
  }
  fail(): void {
    this.down = true;
    for (const l of [...this.links]) l.drop();
  }
}
class MemLink implements RelayLink {
  readonly kind = 'mqtt' as const;
  readonly gapMs = T.NET_RELAY_GAP_MS;
  isOpen = false;
  sub = '';
  private pub = '';
  onFrame: (f: Bytes) => void = () => {};
  onState: (o: boolean) => void = () => {};
  constructor(
    private readonly bus: Bus,
    readonly name: string,
  ) {}
  open(s: string, p: string): void {
    this.sub = s;
    this.pub = p;
    if (this.isOpen || this.bus.down) return;
    setTimeout(() => {
      if (this.bus.down) return;
      this.isOpen = true;
      this.bus.links.add(this);
      this.onState(true);
    }, 1);
  }
  publish(f: Bytes): void {
    this.bus.publish(this.pub, f);
  }
  drop(): void {
    this.isOpen = false;
    this.bus.links.delete(this);
    this.onState(false);
  }
  close(): void {
    this.isOpen = false;
    this.bus.links.delete(this);
  }
}

/** Liaison directe simulée, que le test ouvre et coupe. */
class FakeDirect extends NullTransport {
  peer: FakeDirect | null = null;
  constructor(id: string) {
    super();
    this.selfId = id;
  }
  static link(a: FakeDirect, b: FakeDirect): void {
    a.peer = b;
    b.peer = a;
    a.onPeerJoin(b.selfId);
    b.onPeerJoin(a.selfId);
  }
  static cut(a: FakeDirect, tell = true): void {
    const b = a.peer;
    a.peer = null;
    if (!b) return;
    b.peer = null;
    if (tell) {
      a.onPeerLeave(b.selfId);
      b.onPeerLeave(a.selfId);
    }
  }
  override send(to?: string | null, ch?: NetChannel, data?: ArrayBuffer, len?: number): void {
    const p = this.peer;
    if (!p || !data || (to && to !== p.selfId)) return;
    const d = data.slice(0, len ?? data.byteLength);
    queueMicrotask(() => p.onMessage(this.selfId, d, ch ?? 'rel'));
  }
}

interface Post {
  t: HybridTransport;
  direct: FakeDirect;
  got: { from: string; text: string; ch: NetChannel }[];
  joined: string[];
  left: string[];
  errors: string[];
}
const open: HybridTransport[] = [];
async function post(role: 'host' | 'client', id: string, buses: Bus[], room = 'elysee-kart/v1/ABCDE'): Promise<Post> {
  const direct = new FakeDirect(id);
  const t = new HybridTransport(direct, role, buses.map((_, i) => ({ kind: 'mqtt', name: `b${i}`, url: 'x' })), false, (ep) => new MemLink(buses[Number(ep.name.slice(1))], ep.name));
  const p: Post = { t, direct, got: [], joined: [], left: [], errors: [] };
  t.onMessage = (from, d, ch) => p.got.push({ from, text: new TextDecoder().decode(new Uint8Array(d).subarray(1)), ch });
  t.onPeerJoin = (x) => p.joined.push(x);
  t.onPeerLeave = (x) => p.left.push(x);
  t.onError = (m) => p.errors.push(m);
  await t.join(room);
  open.push(t);
  return p;
}
const json = (v: unknown): ArrayBuffer => encodeJson(v);
/** Démarre le relais sans attendre NET_RELAY_DELAY (comme sur un échec ICE signalé). */
const failDirect = (p: Post): void => p.direct.onError('échec');

beforeAll(() => {
  const g = globalThis as unknown as Record<string, unknown>;
  g.window ??= { addEventListener() {}, removeEventListener() {} };
});
afterEach(() => {
  for (const t of open.splice(0)) t.close();
});

describe('relais — canal fiable', () => {
  it('pertes, doublons et désordre : tout arrive une fois, dans l’ordre', () => {
    const s = new ReliableSender();
    s.add('g');
    const r = new ReliableReceiver();
    const out: number[] = [];
    let seed = 7;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const wire: { seq: number; data: Bytes; at: number }[] = [];
    for (let now = 0; now < 60_000; now += 90) {
      if (now < 18_000) s.push(0, new Uint8Array([(now / 90) & 255]));
      for (const g of s.take(now)) for (let k = rnd() < 0.3 ? 0 : rnd() < 0.3 ? 2 : 1; k > 0; k--) wire.push({ seq: g.seq, data: g.data, at: now + rnd() * 600 });
      for (let i = wire.length - 1; i >= 0; i--) if (wire[i].at <= now) r.push(wire[i].seq, 0, wire.splice(i, 1)[0].data, (_t, d) => out.push(d[0]));
      if (rnd() > 0.3) s.ack('g', r.last);
    }
    expect(out).toEqual(Array.from({ length: 200 }, (_, i) => i & 255));
    expect(s.pending).toBe(0);
  });

  it('attend l’acquittement de tous les destinataires ; un message trop gros est refusé', () => {
    const s = new ReliableSender();
    s.add('a');
    s.add('b');
    s.push(0, new Uint8Array(3));
    s.ack('a', 1);
    expect(s.pending).toBe(1);
    s.ack('b', 99); // acquittement impossible : ignoré
    expect(s.pending).toBe(1);
    s.remove('b');
    expect(s.pending).toBe(0);
    expect(s.push(0, new Uint8Array(T.NET_RELAY_MSG_MAX + 1))).toBe(false);
  });
});

describe('relais — entrées regroupées', () => {
  it('60 Hz → paquets INPUT identiques, sans trou ni doublon malgré des trames perdues, J2 compris', () => {
    const b = new InputBatcher();
    const u = new InputUnbatcher();
    const seen: number[] = [];
    const dec = createDecodedInputs();
    const steer = (t: number, s: number): number => Math.round((((t >> 3) % 5) / 4 - 0.5) * 127 * (s ? -1 : 1)) / 127;
    for (let t = 1; t <= 300; t++) {
      const buf = new ArrayBuffer(64);
      const len = encodeInputs(buf, t, [2, 3], 2, (s, i) => (t - i > 0 ? { ...neutralInput(), throttle: 1, steer: steer(t - i, s) } : null));
      b.add(buf.slice(0, len));
      if (t % 6 !== 0) continue;
      const w = new Writer();
      b.write(w);
      expect(w.len).toBeLessThan(80);
      if (t % 18 === 0) continue; // une trame sur trois perdue
      u.read(new Reader(w.done()), (p) => {
        expect(new Uint8Array(p)[0]).toBe(MSG_INPUT);
        expect(decodeInputs(p, dec)).toBe(true);
        for (let i = dec.count - 1; i >= 0; i--) {
          const k = dec.tick - i;
          seen.push(k);
          for (const s of [0, 1]) expect(dec.inputs[s][i].steer).toBeCloseTo(steer(k, s), 5);
        }
      });
    }
    expect(seen).toEqual(Array.from({ length: 300 }, (_, i) => i + 1));
  });
});

describe('relais — chiffrement et rejets', () => {
  let keys: RoomKeys;
  beforeAll(async () => {
    keys = await deriveRoomKeys('elysee-kart/v1/ABCDE');
  });

  it('aller-retour ; mauvais code, octet modifié, taille ou version invalides : rejet', async () => {
    const me = await RelayIdentity.create();
    const f = await me.seal(keys, new Uint8Array([3, 1, 2, 3]));
    const o = await openFrame(keys, f);
    expect([...o!.body]).toEqual([3, 1, 2, 3]);
    expect(o!.sid).toBe(hex(me.sid));
    expect(await o!.verify(await importPeerKey(me.pub))).toBe(true);
    // signature d'un autre participant du même salon
    const other = await RelayIdentity.create();
    expect(await o!.verify(await importPeerKey(other.pub))).toBe(false);
    expect(await openFrame(await deriveRoomKeys('elysee-kart/v1/ABCDF'), f)).toBeNull();
    for (const i of [0, 3, 12, 20, f.length - 1]) {
      const bad = f.slice();
      bad[i] ^= 1;
      expect(await openFrame(keys, bad), `octet ${i}`).toBeNull();
    }
    expect(await openFrame(keys, new Uint8Array(5))).toBeNull();
    expect(await openFrame(keys, new Uint8Array(T.NET_RELAY_FRAME_MAX + 1))).toBeNull();
  });

  it('sujet : stable, propre au salon, sans le code', async () => {
    expect((await deriveRoomKeys('elysee-kart/v1/ABCDE')).topic).toBe(keys.topic);
    expect((await deriveRoomKeys('elysee-kart/v1/ABCDF')).topic).not.toBe(keys.topic);
    expect(keys.topic).toMatch(/^ek1\/[0-9a-f]{32}$/);
  });

  it('fenêtre anti-rejeu', () => {
    const w = new ReplayWindow();
    expect([1, 3, 2, 2, 3, 40, 5, 39, 39].map((c) => w.accept(c))).toEqual([true, true, true, false, false, true, false, true, false]);
  });
});

describe('relais — bascule et salon', () => {
  it('direct impossible : raccord par relais, messages dans les deux sens sous 25 % de pertes, sans erreur affichée', async () => {
    const bus = new Bus();
    bus.jitter = 40;
    const h = await post('host', 'H', [bus]);
    const g = await post('client', 'G', [bus]);
    expect(bus.sent.length).toBe(0); // l'hôte écoute sans émettre
    failDirect(g);
    await until(() => g.joined.length === 1 && h.joined.length === 1);
    expect(h.joined).toEqual(['G']);
    expect(g.joined).toEqual(['H']);
    expect(h.t.path('G')).toBe('relay');
    bus.loss = 0.25;
    bus.dup = 0.2;
    for (let i = 0; i < 40; i++) {
      h.t.send('G', 'rel', json(i));
      g.t.send('H', 'rel', json(100 + i));
      await wait(15);
    }
    await until(() => h.got.length >= 40 && g.got.length >= 40, 15_000);
    expect(g.got.map((m) => Number(m.text))).toEqual(Array.from({ length: 40 }, (_, i) => i));
    expect(h.got.map((m) => Number(m.text))).toEqual(Array.from({ length: 40 }, (_, i) => 100 + i));
    expect(g.errors).toEqual([]);
    expect(h.errors).toEqual([]);
  }, 30_000);

  it('un seul envoi de l’hôte pour trois invités, au plus 12 trames/s, ack propre à chacun', async () => {
    const bus = new Bus();
    const h = await post('host', 'H', [bus]);
    const gs = await Promise.all(['A', 'B', 'C'].map((id) => post('client', id, [bus])));
    gs.forEach(failDirect);
    await until(() => h.joined.length === 3 && gs.every((g) => g.joined.length === 1));
    const acks: number[][] = [[], [], []];
    gs.forEach((g, i) => (g.t.onMessage = (_f, d) => new Uint8Array(d)[0] === 2 && acks[i].push(new DataView(d).getUint32(5))));
    await wait(300);
    const down = `${(await deriveRoomKeys('elysee-kart/v1/ABCDE')).topic}/d`;
    const from = bus.sent.length;
    const t0 = performance.now();
    let tick = 0;
    // 2 s d'envoi ; plus longtemps seulement si une machine chargée n'a pas encore livré assez de trames.
    const enough = (): boolean => acks.every((a) => a.length > 14);
    while (performance.now() - t0 < 2000 || (!enough() && performance.now() - t0 < 12_000)) {
      // instantanés à ~30 Hz, ack différent par invité, comme HostRaceDriver
      const s = new ArrayBuffer(420);
      const dv = new DataView(s);
      dv.setUint8(0, 2);
      dv.setUint32(1, ++tick);
      dv.setUint32(20, tick);
      ['A', 'B', 'C'].forEach((id, i) => {
        dv.setUint32(5, 1000 * (i + 1) + tick);
        h.t.send(id, 'fast', s);
      });
      await wait(33);
    }
    await wait(150);
    const span = (performance.now() - t0 - 50) / 1000;
    const frames = bus.sent.slice(from).filter((x) => x.topic === down);
    expect(frames.length).toBeGreaterThan(12);
    expect(frames.length / span).toBeLessThanOrEqual(12);
    // Sur deux intervalles : un envoi retardé par une machine chargée ne compte pas comme une rafale.
    for (let i = 2; i < frames.length; i++) expect(frames[i].at - frames[i - 2].at).toBeGreaterThan(2 * T.NET_RELAY_GAP_MS * 0.7);
    acks.forEach((a, i) => {
      expect(a.length).toBeGreaterThan(12);
      for (const v of a) expect(Math.floor(v / 1000)).toBe(i + 1);
    });
    // État inchangé : presque plus rien.
    const s = new ArrayBuffer(420);
    new DataView(s).setUint8(0, 2);
    h.t.send('A', 'fast', s);
    await wait(150);
    const n = bus.sent.length;
    for (let i = 0; i < 20; i++) {
      h.t.send('A', 'fast', s);
      await wait(25);
    }
    expect(bus.sent.length - n).toBeLessThanOrEqual(2);
  }, 20_000);

  it('coupure du direct en pleine partie : reprise par relais sans départ ni doublon, puis panne du service', async () => {
    const [b0, b1] = [new Bus(), new Bus()];
    const h = await post('host', 'H', [b0, b1]);
    const g = await post('client', 'G', [b0, b1]);
    FakeDirect.link(h.direct, g.direct);
    // Échange des clés : sa durée dépend de la charge de la machine, on attend le résultat.
    const keyed = (p: Post): boolean => [...(p.t as unknown as { peers: Map<string, { key: unknown }> }).peers.values()].every((x) => !!x.key);
    await until(() => keyed(h) && keyed(g), 15_000);
    h.t.send(null, 'rel', json('direct'));
    await until(() => g.got.length === 1);
    expect(b0.sent.length + b1.sent.length).toBe(0);
    g.t.setHost('H');
    FakeDirect.cut(h.direct);
    h.t.send('G', 'rel', json('retenu')); // émis pendant la reprise
    await until(() => g.t.path('H') === 'relay' && h.t.path('G') === 'relay' && g.t.relayGap('H') > 0);
    await until(() => g.got.length === 2);
    expect(g.got[1].text).toBe('"retenu"');
    // Le service utilisé tombe : l'autre prend la suite, même flux.
    expect(g.t.leg.linkName).toBe('b0');
    b0.fail();
    g.t.send('H', 'rel', json('après la panne'));
    await until(() => h.got.length === 1);
    expect(g.t.leg.linkName).toBe('b1');
    expect(h.joined).toEqual(['G']);
    expect(g.joined).toEqual(['H']);
    expect(h.left.concat(g.left)).toEqual([]);
  }, 20_000);

  it('liaison directe arrivée plus tard : retour au direct, ordre gardé, services fermés chez l’invité', async () => {
    const bus = new Bus();
    bus.jitter = 60;
    const h = await post('host', 'H', [bus]);
    const g = await post('client', 'G', [bus]);
    failDirect(g);
    await until(() => h.joined.length === 1);
    FakeDirect.link(h.direct, g.direct);
    let n = 0;
    const t0 = performance.now();
    while ((g.t.path('H') === 'relay' || g.t.leg.state !== 'idle') && performance.now() - t0 < 12_000) {
      h.t.send('G', 'rel', json(n++));
      await wait(30);
    }
    h.t.send('G', 'rel', json(n++));
    await until(() => g.got.length === n);
    expect(g.got.map((m) => Number(m.text))).toEqual(Array.from({ length: n }, (_, i) => i));
    expect(h.t.path('G')).toBe('direct');
    expect(h.joined).toEqual(['G']);
    expect(g.joined).toEqual(['H']);
    expect(bus.links.size).toBe(1); // seul l'hôte écoute encore
  }, 25_000);

  it('départ annoncé : immédiat (pas de reprise) ; trames rejouées ou étrangères ignorées', async () => {
    const bus = new Bus();
    const h = await post('host', 'H', [bus]);
    const g = await post('client', 'G', [bus]);
    failDirect(g);
    await until(() => h.joined.length === 1);
    g.t.send('H', 'rel', json('x'));
    await until(() => h.got.length === 1);
    // Rejeu intégral de tout ce que l'invité a émis, puis du bruit.
    const up = bus.sent.filter((s) => s.topic.endsWith('/u'));
    for (const s of up) bus.publish(s.topic, s.frame);
    for (const size of [0, 1, 200, 30_000]) bus.publish(up[0].topic, crypto.getRandomValues(new Uint8Array(size)));
    await wait(200);
    expect(h.got.length).toBe(1);
    expect(h.joined).toEqual(['G']);
    expect(h.t.leg.stats.rejected).toBeGreaterThanOrEqual(up.length + 3);
    g.t.close();
    await until(() => h.left.length === 1, 1000);
    // Rejouer l'appel d'un joueur parti ne le fait pas revenir.
    for (const s of up) bus.publish(s.topic, s.frame);
    await wait(300);
    expect(h.joined).toEqual(['G']);
  }, 20_000);

  it('usurpation : un tiers qui connaît le code ne prend pas l’id d’un joueur en direct', async () => {
    const bus = new Bus();
    const h = await post('host', 'H', [bus]);
    const g = await post('client', 'G', [bus]);
    FakeDirect.link(h.direct, g.direct);
    await wait(150);
    const evil = await post('client', 'G', [bus]);
    failDirect(evil);
    await wait(600);
    expect(h.t.path('G')).toBe('direct');
    expect(h.joined).toEqual(['G']);
  });

  it('autre code : aucun raccord', async () => {
    const bus = new Bus();
    const h = await post('host', 'H', [bus]);
    const g = await post('client', 'G', [bus], 'elysee-kart/v1/ZZZZZ');
    failDirect(g);
    await wait(500);
    expect(h.joined.concat(g.joined)).toEqual([]);
  });
});

describe('relais — services', () => {
  it('client MQTT contre un vrai serveur WebSocket : abonnement, trame binaire, reconnexion refusée après close()', async () => {
    const g = globalThis as unknown as Record<string, unknown>;
    const had = g.WebSocket;
    g.WebSocket = NodeWebSocket;
    const broker = await startMiniBroker();
    try {
      const a = new MqttLink({ kind: 'mqtt', name: 'a', url: broker.url });
      const b = new MqttLink({ kind: 'mqtt', name: 'b', url: broker.url, username: 'public', password: 'public' });
      const got: Bytes[] = [];
      b.onFrame = (f) => got.push(f);
      a.open('t/d', 't/u');
      b.open('t/u', 't/d');
      await until(() => a.isOpen && b.isOpen);
      const f = crypto.getRandomValues(new Uint8Array(3000));
      a.publish(f);
      await until(() => got.length === 1);
      expect(got[0]).toEqual(f);
      a.close();
      b.close();
      await until(() => broker.connections() === 0);
    } finally {
      await broker.close();
      g.WebSocket = had;
    }
  });

  it('paquets MQTT coupés n’importe où ; longueur absurde refusée', () => {
    const body = crypto.getRandomValues(new Uint8Array(300));
    const all = new Uint8Array([...mqttPacket(0x30, body), ...mqttPacket(0xd0, [])]);
    for (const cut of [1, 2, 3, 150, all.length - 1]) {
      const p = new MqttParser();
      const out: number[] = [];
      p.push(all.slice(0, cut), (t, b) => out.push(t, b.length));
      p.push(all.slice(cut), (t, b) => out.push(t, b.length));
      expect(out).toEqual([0x30, 300, 0xd0, 0]);
    }
    expect(() => new MqttParser().push(new Uint8Array([0x30, 255, 255, 255, 127]), () => {})).toThrow();
  });

  it('au moins deux services en 443 ; `?relay=` limité à ce poste', () => {
    expect(RELAY_ENDPOINTS.every((e) => e.url.startsWith('wss://'))).toBe(true);
    expect(relayEndpoints('?ports=443').map((e) => e.name)).toEqual(['shiftr', 'nostr-primal', 'nostr-nos']);
    expect(relayEndpoints('?relay=ws://127.0.0.1:5000').map((e) => e.url)).toEqual(['ws://127.0.0.1:5000']);
    for (const bad of ['wss://evil.example/x', 'ws://127.0.0.1.evil.example:80', 'ws://evil@127.0.0.1:80']) expect(relayEndpoints(`?relay=${encodeURIComponent(bad)}`)).toEqual(RELAY_ENDPOINTS);
  });

  it('diagnostic ICE : même réseau reconnu, aucune adresse écrite', () => {
    const c = (ip: string, typ: string): string => `a=candidate:1 1 udp 1 ${ip} 5000 typ ${typ}\n`;
    const s = describeIceFailure(c('aa-1.local', 'host') + c('203.0.113.9', 'srflx'), c('bb-2.local', 'host') + c('203.0.113.9', 'srflx'));
    expect(s).toContain('même adresse publique');
    expect(s).toContain('mDNS');
    expect(s).not.toMatch(/\d+\.\d+\.\d+/);
    expect(describeIceFailure(c('aa-1.local', 'host'), c('bb-2.local', 'host'))).toContain('UDP');
  });
});

describe('relais — horloge d’affichage', () => {
  it('gigue de 0 à 120 ms : avance régulière (±12 %), les instantanés sont là à temps', () => {
    const c = new JitterClock();
    let seed = 3;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const q: { at: number; t: number }[] = [];
    for (let i = 0; i < 300; i++) q.push({ at: 0.1 * i + 0.08 + rnd() * 0.12, t: 0.1 * i });
    let last = 0;
    let newest = 0;
    let missing = 0;
    let steps = 0;
    for (let now = 0; now < 30; now += 1 / 120) {
      for (const s of q) if (s.at <= now && s.at > now - 1 / 120 && s.t >= newest) c.onSnapshot((newest = s.t));
      const v = c.advance(1 / 120);
      if (now > 5) {
        steps++;
        expect((v - last) * 120).toBeGreaterThan(0.88);
        expect((v - last) * 120).toBeLessThan(1.12);
        if (v > newest + 0.001) missing++;
      }
      last = v;
    }
    expect(missing / steps).toBeLessThan(0.02);
    expect(c.delay).toBeLessThan(0.35);
  });
});
