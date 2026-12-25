/** Bilans réseau envoyés avec l'accord du joueur : contenu exact, accord, limite par version, lecture stricte, archive. */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Scene } from 'three';
// @ts-expect-error — pas de types Node dans le projet
import { createHash } from 'node:crypto';
import { getPow } from 'nostr-tools/nip13';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { RaceManager, type RaceOptions } from '../../src/core/RaceManager';
import { CHARACTERS } from '../../src/data/characters';
import { FEEDBACK_KIND, MOD_KIND, REACTION_KIND } from '../../src/feedback/config';
import { mergeArchive } from '../../src/feedback/digest';
import type { SignedEvent } from '../../src/feedback/event';
import type { NetRaceDriver } from '../../src/net/NetRace';
import { NetSession, type NetGameApi, type RaceOver } from '../../src/net/NetSession';
import { MSG_JSON, decodeJson, msgType, neutralInput } from '../../src/net/protocol';
import { RaceReport, type Measures } from '../../src/net/report';
import { REPORTS_KEY, reportChoice, setReportChoice } from '../../src/net/reports/choice';
import { deliver, signReport, wanted, type DeliverJob } from '../../src/net/reports/deliver';
import { mergeReports, renderReports } from '../../src/net/reports/digest';
import { PARTIES_PER_VERSION, REPORT_KIND, REPORT_POW, browserFamily, buildReport, isGameId, newGameId, parseReport, reportTemplate, type NetReport, type ReportHead } from '../../src/net/reports/model';
import { ReportSender, reportRelays } from '../../src/net/reports/sender';
import { NOSTR_RELAYS } from '../../src/net/relays';
import { NullTransport, type NetChannel } from '../../src/net/transport';
import * as T from '../../src/physics/tuning';
import { ringTrack } from './helpers/ringTrack';

const NOW = 1798113725; // 2026-12-24, hors heure ronde
const TRACKS = new Set(['test', 'paris', 'lyon']);
const VERSION = '0.9.1+abc1234';
const HEAD: ReportHead = { version: VERSION, game: '00112233445566aa', role: 'guest', device: 'phone', browser: 'safari', mode: 'race', cc: '150cc', track: 'paris', variant: 'night' };

function measures(host = false): Measures & { humans: number; bots: number } {
  const r = new RaceReport(host);
  let now = 0;
  for (let i = 0; i < 60; i++) {
    for (let f = 0; f < 60; f++) r.frame(16.7);
    for (let k = 0; k < 30; k++) r.packet('identifiant-secret', (now += 33));
    r.second({ dt: 1, rtt: 20 + (i % 3), jitter: 0.0084, path: i < 15 ? 'relay' : 'direct', cause: '' }, { tick: 0, snapshotsSent: 0, snapshotsReceived: 0, lastSnapshotBytes: 0, reconcileError: 0, corrections: 6, snaps: 1, started: true, inputsMissing: 4 });
  }
  return { ...r.measures(), humans: 2, bots: 6 };
}
const report = (h: Partial<ReportHead> = {}): NetReport => buildReport({ ...HEAD, ...h }, measures(h.role === 'host'), TRACKS)!;
/** Signature et preuve de travail valables sur un contenu quelconque. */
function forge(t: { kind: number; created_at: number; tags: string[][]; content: string }, bits = REPORT_POW): SignedEvent {
  const key = generateSecretKey();
  // Même travail que `minePow`, avec le SHA-256 natif : une dizaine de fois plus rapide pour les nombreux faux bilans.
  const m = { ...t, tags: t.tags.map((x) => [...x]).filter((x) => x[0] !== 'nonce') };
  const nonce = ['nonce', '0', String(bits)];
  m.tags.push(nonce);
  const pubkey = getPublicKey(key);
  for (let n = 0; ; n++) {
    nonce[1] = String(n);
    if (getPow(createHash('sha256').update(JSON.stringify([0, pubkey, m.created_at, m.kind, m.tags, m.content])).digest('hex')) >= bits) break;
  }
  return JSON.parse(JSON.stringify(finalizeEvent({ kind: m.kind, created_at: m.created_at, tags: m.tags, content: m.content }, key))) as SignedEvent;
}

class MemStorage {
  readonly m = new Map<string, string>();
  getItem = (k: string): string | null => this.m.get(k) ?? null;
  setItem = (k: string, v: string): void => void this.m.set(k, v);
  removeItem = (k: string): void => void this.m.delete(k);
}
beforeEach(() => void vi.stubGlobal('localStorage', new MemStorage()));
afterEach(() => void vi.useRealTimers());
afterAll(() => void vi.unstubAllGlobals());

/** Relais en mémoire ; `down` : la connexion échoue. */
function relay(events: unknown[], down = false): { Socket: new (url: string) => WebSocket; asked: unknown[][] } {
  const asked: unknown[][] = [];
  class Socket {
    onopen: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onclose: (() => void) | null = null;
    onmessage: ((e: { data: string }) => void) | null = null;
    constructor() {
      queueMicrotask(() => (down ? this.onerror?.() : this.onopen?.()));
    }
    send(raw: string): void {
      const m = JSON.parse(raw) as unknown[];
      asked.push(m);
      const say = (x: unknown): void => queueMicrotask(() => this.onmessage?.({ data: JSON.stringify(x) }));
      if (m[0] === 'REQ') {
        for (const e of events) say(['EVENT', m[1], e]);
        say(['EOSE', m[1]]);
      } else {
        events.push(m[1]);
        say(['OK', (m[1] as SignedEvent).id, true, '']);
      }
    }
    close(): void {}
  }
  return { Socket: Socket as unknown as new (url: string) => WebSocket, asked };
}
const job = (r = report()): DeliverJob => ({ report: r, relays: ['ws://a', 'ws://b'], tracks: [...TRACKS], signed: null });

describe('contenu', () => {
  it('exactement ces champs, pour l’invité et pour l’hôte', () => {
    expect(report()).toEqual({
      v: 1, version: VERSION, game: '00112233445566aa', role: 'guest', device: 'phone', browser: 'safari', mode: 'race', cc: '150cc', variant: 'night', cause: 'ok', track: 'paris',
      humans: 2, bots: 6, seconds: 60, directPct: 75, turnPct: 0, relayPct: 25, badNetworkS: 0, badDeviceS: 0, badHostS: 0, latencyMs: 21, latencyMaxMs: 22, silenceMs: 33, stalls: 0, fps: 60, longestFrameMs: 17,
      jitterMs: 8, jitterMaxMs: 8, fixesPerMin: 6, jumps: 1,
    });
    const h = report({ role: 'host' });
    expect(Object.keys(h).slice(-3)).toEqual(['lateInputs', 'skippedInputs', 'resyncs']);
    expect(h).not.toHaveProperty('jitterMs');
  });

  it('événement : rien de plus que le bilan, heure arrondie, clé différente à chaque envoi', () => {
    const a = signReport(report(), NOW);
    const b = signReport(report(), NOW);
    expect(a.pubkey).not.toBe(b.pubkey);
    expect(Object.keys(a).sort()).toEqual(['content', 'created_at', 'id', 'kind', 'pubkey', 'sig', 'tags']);
    expect(a.created_at).toBe(NOW - (NOW % 3600));
    expect(a.tags.map((t) => t[0])).toEqual(['t', 't', 'alt', 'nonce']);
    expect(JSON.parse(a.content)).toEqual(report());
    const text = JSON.stringify(a);
    for (const x of ['secret', 'name', 'code', 'peer', 'Mozilla', 'npub']) expect(text).not.toContain(x);
    expect(text.length).toBeLessThan(1500);
    expect(parseReport(a, NOW, TRACKS)?.report).toEqual(report());
  });

  it('valeurs folles bornées ; version, partie ou circuit inconnus : pas de bilan', () => {
    const wild = { ...measures(), latencyMs: Infinity, latencyMaxMs: 1e12, fps: NaN, silenceMs: -5 };
    expect(buildReport(HEAD, wild, TRACKS)).toMatchObject({ latencyMs: 0, latencyMaxMs: 60_000, fps: 0, silenceMs: 0 });
    for (const h of [{ version: 'dev' }, { game: 'ABCDE' }, { track: 'chez-moi' }]) expect(buildReport({ ...HEAD, ...h }, measures(), TRACKS)).toBeNull();
  });

  it('navigateur : la famille seulement', () => {
    const ua = (x: string): string => `Mozilla/5.0 (iPhone; CPU iPhone OS 19_1) AppleWebKit/605.1 (KHTML, like Gecko) ${x}`;
    expect(['CriOS/140 Mobile Safari/604', 'Version/19 Safari/604', 'FxiOS/140', 'Chrome/140 Safari/537 Edg/140', 'Chrome/140 Safari/537 OPR/120', ''].map((x) => browserFamily(ua(x)))).toEqual(['chrome', 'safari', 'firefox', 'edge', 'other', 'other']);
  });
});

describe('lecture stricte', () => {
  const body = report();
  const base = reportTemplate(body, NOW);
  const refuse = (what: string, t: Partial<typeof base>, bits?: number): void => expect(parseReport(forge({ ...base, ...t }, bits), NOW, TRACKS), what).toBeNull();

  it('contenu : champ en trop ou manquant, texte libre, hors bornes, doublon, espace', () => {
    const with_ = (o: object): { content: string } => ({ content: JSON.stringify({ ...body, ...o }) });
    refuse('pseudo', with_({ name: 'Zoé' }));
    refuse('mot inconnu', with_({ browser: '<img onerror=x>' }));
    refuse('circuit inconnu', with_({ track: 'paris|# titre' }));
    refuse('négatif', with_({ latencyMs: -1 }));
    refuse('trop grand', with_({ fps: 1e9 }));
    refuse('non entier', with_({ humans: 2.5 }));
    refuse('texte pour un nombre', with_({ seconds: '60' }));
    refuse('champ manquant', with_({ jumps: undefined }));
    refuse('champ d’hôte chez un invité', with_({ lateInputs: 1 }));
    refuse('espace', { content: JSON.stringify(body) + ' ' });
    refuse('clé en double', { content: JSON.stringify(body).replace('{"v":1', '{"v":1,"v":1') });
    for (const content of ['', 'null', '[]', '"x"', '{', 'x'.repeat(5000)]) refuse(content.slice(0, 5), { content });
  });

  it('étiquettes, date, type, preuve de travail, signature', () => {
    refuse('étiquette en trop', { tags: [...base.tags, ['x', 'coucou']] });
    refuse('texte modifié', { tags: [base.tags[0], base.tags[1], ['alt', 'coucou']] });
    refuse('autre version', { tags: [base.tags[0], ['t', 'elysee-kart-net-report-v1/9.9.9+0000000'], base.tags[2]] });
    refuse('minute visible', { created_at: base.created_at + 60 });
    refuse('futur', { created_at: base.created_at + 7200 });
    refuse('avis', { kind: FEEDBACK_KIND });
    refuse('travail insuffisant', {}, 4);
    const ok = forge(base);
    expect(parseReport(ok, NOW, TRACKS)).not.toBeNull();
    expect(parseReport({ ...ok, sig: ok.sig.replace(/^../, ok.sig.startsWith('00') ? '11' : '00') }, NOW, TRACKS)).toBeNull();
    expect(parseReport({ ...ok, content: ok.content.replace('"fps":60', '"fps":10') }, NOW, TRACKS)).toBeNull();
    for (const x of [null, 3, 'x', [], {}, { ...ok, tags: [[1]] }]) expect(parseReport(x, NOW, TRACKS)).toBeNull();
  });
});

describe('10 premières parties par version', () => {
  const party = (i: number, version = VERSION): SignedEvent => signReport(report({ game: i.toString(16).padStart(16, '0'), version }), NOW);
  const ten = Array.from({ length: PARTIES_PER_VERSION }, (_, i) => party(i));

  it('une onzième est refusée, sauf si la partie est déjà comptée ; autres versions et faux bilans ne comptent pas', () => {
    expect(wanted(report(), ten.slice(1), NOW, TRACKS)).toBe(true);
    expect(wanted(report(), ten, NOW, TRACKS)).toBe(false);
    expect(wanted(report({ game: ten[3].content.match(/"game":"(\w+)"/)![1] }), ten, NOW, TRACKS)).toBe(true);
    expect(wanted(report({ version: '0.9.2+abc1234' }), ten, NOW, TRACKS)).toBe(true);
    const fake = ten.map((e, i) => (i ? e : { ...e, sig: 'f'.repeat(128) }));
    expect(wanted(report(), fake, NOW, TRACKS)).toBe(true);
    // Plusieurs bilans d'une même partie n'en font qu'une.
    expect(wanted(report(), [...ten.slice(1), signReport(report({ game: '0000000000000001', role: 'host' }), NOW)], NOW, TRACKS)).toBe(true);
  });

  it('relais lus avant l’envoi ; version complète ou relais muets : rien n’est publié', async () => {
    const real = vi.spyOn(Date, 'now').mockReturnValue(NOW * 1000);
    const open = relay([]);
    const signed: SignedEvent[] = [];
    expect(await deliver(job(), (e) => signed.push(e), open.Socket)).toBe('sent');
    expect(open.asked.map((m) => m[0])).toEqual(['REQ', 'REQ', 'EVENT', 'EVENT']);
    expect(open.asked[2][1]).toEqual(signed[0]);
    const full = relay([...ten]);
    expect(await deliver(job(), () => {}, full.Socket)).toBe('full');
    expect(full.asked.every((m) => m[0] === 'REQ')).toBe(true);
    const down = relay([], true);
    expect(await deliver(job(), () => {}, down.Socket)).toBe('offline');
    expect(down.asked).toEqual([]);
    // Essai interrompu après la signature : le même événement repart, sans nouvelle clé.
    const again = relay([]);
    expect(await deliver({ ...job(), signed: signed[0] }, () => {}, again.Socket)).toBe('sent');
    expect(again.asked).toEqual([['EVENT', signed[0]], ['EVENT', signed[0]]]);
    real.mockRestore();
  });
});

describe('accord et file d’envoi', () => {
  const workers: { sent: DeliverJob[]; dead: boolean; onmessage: ((e: MessageEvent) => void) | null; onerror: (() => void) | null }[] = [];
  let racing = false;
  function sender(): ReportSender {
    workers.length = 0;
    racing = false;
    vi.useFakeTimers();
    return new ReportSender(['ws://a'], [...TRACKS], () => racing, () => {
      const w = { sent: [] as DeliverJob[], dead: false, onmessage: null, onerror: null };
      workers.push(w);
      return Object.assign(w, { postMessage: (m: DeliverJob) => void w.sent.push(m), terminate: () => void (w.dead = true) }) as never;
    });
  }
  const reply = (i: number, data: object): void => workers[i].onmessage!({ data } as MessageEvent);

  it('sans réponse, « Non » ou accord aux statistiques seulement : rien ne part', () => {
    const s = sender();
    localStorage.setItem('elysee-kart.consent.v1', JSON.stringify({ choice: 'granted' }));
    for (const c of ['', 'asked', 'no'] as const) {
      if (c) setReportChoice(c);
      expect(reportChoice()).toBe(c);
      s.add(report());
      vi.advanceTimersByTime(5000);
    }
    localStorage.setItem(REPORTS_KEY, 'true');
    s.add(report());
    vi.advanceTimersByTime(5000);
    expect([workers.length, s.pending]).toEqual([0, 0]);
  });

  it('« Oui » : un seul envoi par course, jamais pendant une course ; interrompu, il reprend le même événement', () => {
    const s = sender();
    setReportChoice('yes');
    s.add(report());
    s.add(report());
    racing = true;
    vi.advanceTimersByTime(5000);
    expect(workers).toHaveLength(0);
    racing = false;
    vi.advanceTimersByTime(600);
    expect(workers).toHaveLength(1);
    const ev = signReport(report(), NOW);
    reply(0, { signed: ev });
    racing = true;
    s.update();
    expect(workers[0].dead).toBe(true);
    racing = false;
    vi.advanceTimersByTime(600);
    expect(workers[1].sent[0].signed).toEqual(ev);
    reply(1, { result: 'sent' });
    vi.advanceTimersByTime(5000);
    expect([workers.length, s.pending, s.last, vi.getTimerCount()]).toEqual([2, 0, 'sent', 0]);
  });

  it('« Non » pendant l’envoi l’arrête ; panne sans effet ; version complète : on ne redemande plus', () => {
    const s = sender();
    setReportChoice('yes');
    s.add(report());
    vi.advanceTimersByTime(600);
    setReportChoice('no');
    expect([workers[0].dead, s.pending]).toEqual([true, 0]);
    setReportChoice('yes');
    s.add(report());
    vi.advanceTimersByTime(600);
    workers[1].onerror!();
    expect([s.pending, s.last]).toEqual([0, 'offline']);
    s.add(report());
    vi.advanceTimersByTime(600);
    reply(2, { result: 'full' });
    s.add(report({ game: 'ffffffffffffffff' }));
    vi.advanceTimersByTime(5000);
    expect([workers.length, s.pending]).toEqual([3, 0]);
  });

  it('jamais en local, en test ni avec `?net=` ; l’option de test ne vise que cette machine', () => {
    const site = { search: '', hostname: 'antoinerep.github.io', automated: false, version: VERSION };
    expect(reportRelays(site)).toEqual(NOSTR_RELAYS);
    for (const e of [{ hostname: 'localhost' }, { hostname: '127.0.0.1' }, { hostname: 'copie.example' }, { search: '?net=loopback' }, { automated: true }, { version: 'dev' }, { search: '?reports=wss://ailleurs.example' }, { search: '?reports=ws://127.0.0.1:80@x.example' }])
      expect(reportRelays({ ...site, ...e }), JSON.stringify(e)).toEqual([]);
    expect(reportRelays({ search: '?net=loopback&reports=ws://127.0.0.1:4001', hostname: '127.0.0.1', automated: true, version: 'dev' })).toEqual(['ws://127.0.0.1:4001']);
  });
});

/* ───────────── Sessions reliées en mémoire ───────────── */

describe('une course, un bilan par poste', () => {
  const nodes = new Map<string, Node>();
  const queue: (() => void)[] = [];
  const starts: Record<string, unknown>[] = [];
  class Node extends NullTransport {
    constructor(id: string) {
      super();
      this.selfId = id;
      nodes.set(id, this);
    }
    override send(to: string | null = null, ch: NetChannel = 'rel', data?: ArrayBuffer, len?: number): void {
      if (!data) return;
      const copy = data.slice(0, len ?? data.byteLength);
      if (msgType(copy) === MSG_JSON) {
        const m = decodeJson(copy) as Record<string, unknown>;
        if (m.t === 'start') starts.push(m);
      }
      for (const [id, n] of nodes) if (id !== this.selfId && (to === null || to === id)) queue.push(() => n.onMessage(this.selfId, copy, ch));
    }
  }
  const pump = (): void => {
    while (queue.length) queue.shift()!();
  };
  interface Post { s: NetSession; over: RaceOver[]; race: () => RaceManager; net: () => NetRaceDriver | null }
  async function enter(id: string): Promise<Post> {
    let race: RaceManager | null = null;
    const over: RaceOver[] = [];
    const game = {
      net: null as NetRaceDriver | null,
      get race() {
        return race!;
      },
      notify: () => {},
      toMenu: () => {},
      startNetRace(o: RaceOptions, _t: string, make: (r: RaceManager) => NetRaceDriver) {
        race = new RaceManager(new Scene(), ringTrack(), o);
        this.net = make(race);
      },
    };
    const s = new NetSession(id === 'H' ? 'host' : 'client', 'ABCDE', new Node(id), game as unknown as NetGameApi, `Joueur ${id}`, CHARACTERS[0].id, { trackId: 'paris:night', laps: 3, difficulty: '100cc', bots: false });
    s.onRaceOver = (r) => void over.push(r);
    await s.start();
    for (const [other, n] of nodes) if (other !== id) {
      n.onPeerJoin(id);
      s.transport.onPeerJoin(other);
    }
    pump();
    return { s, over, race: () => race!, net: () => game.net };
  }
  function run(posts: Post[], s: number): void {
    const inp = { ...neutralInput(), throttle: 1 };
    for (let i = 0; i < Math.round(s / T.FIXED_DT); i++) {
      vi.advanceTimersByTime(T.FIXED_DT * 1000);
      for (const p of posts) {
        p.net()?.step(T.FIXED_DT, inp, inp);
        if (i % 2 === 0) p.s.report?.frame(16.7);
      }
      pump();
    }
  }
  function finish(p: Post, i: number): void {
    const race = p.race();
    race.racers[i].finished = true;
    race.racers[i].finishTime = race.raceTime;
    if (race.humanIds.every((k) => !race.isRacing(k))) race.playerFinishTime = race.raceTime;
  }

  it('rien avant la dernière arrivée ; hôte et invité partagent l’identifiant de la partie, étranger au code du salon', async () => {
    vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {}, location: { search: '' } });
    vi.stubGlobal('sessionStorage', new MemStorage());
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance'] });
    const h = await enter('H');
    const g = await enter('G');
    h.s.launch();
    pump();
    run([h, g], 9);
    finish(h, 0);
    run([h, g], 1);
    expect([h.over.length, g.over.length]).toEqual([0, 0]);
    finish(h, 1);
    run([h, g], 1.5);
    expect([h.over.length, g.over.length]).toEqual([1, 1]);
    const [a, b] = [h.over[0], g.over[0]];
    expect(isGameId(a.head.game)).toBe(true);
    expect(starts[0].game).toBe(a.head.game);
    expect(b.head.game).toBe(a.head.game);
    expect(a.head).toEqual({ game: a.head.game, role: 'host', mode: 'race', cc: '100cc', track: 'paris', variant: 'night' });
    expect(b.head.role).toBe('guest');
    expect([a.measures.humans, a.measures.bots]).toEqual([2, 0]);
    expect(b.measures.seconds).toBeGreaterThan(2);
    // Course suivante, abandonnée : autre identifiant, aucun bilan.
    h.s.hostBackToLobby();
    pump();
    h.s.launch();
    pump();
    run([h, g], 8);
    expect(starts[1].game).not.toBe(a.head.game);
    g.s.leaveRace();
    h.s.leaveRace();
    pump();
    expect([h.over.length, g.over.length]).toEqual([1, 1]);
    h.s.close();
    g.s.close();
  }, 60_000);

  it('identifiants tous différents', () => {
    expect(new Set(Array.from({ length: 500 }, newGameId)).size).toBe(500);
  });
});

describe('archive et tableau', () => {
  const g1 = [signReport(report({ role: 'host', device: 'computer', browser: 'chrome' }), NOW), signReport(report(), NOW)];

  it('ajout seul, sans doublon ni bilan de trop ; tableau par version avec synthèse', () => {
    // Bilans de trop identiques aux premiers : à heure égale (arrondie), l'ordre suit l'id, donc la clé jetable tirée au hasard.
    const extraHost = signReport(report({ role: 'host', device: 'computer', browser: 'chrome' }), NOW);
    const m = mergeReports([], [...g1, g1[0], { id: 'x' }, extraHost, signReport(report(), NOW)], NOW, TRACKS);
    expect([m.append.length, m.rejected]).toEqual([2, 3]); // un hôte et un invité pour deux humains
    const again = mergeReports(m.append.map((l) => JSON.parse(l) as unknown), g1, NOW, TRACKS);
    expect([again.items.length, again.append.length]).toEqual([2, 0]);
    const md = renderReports(m.items);
    expect(md).toContain(`## ${VERSION}`);
    expect(md).toContain('1 partie(s), 2 bilan(s). Causes : rien d’anormal 2.');
    expect(md).toMatch(/\| 1 \| paris \(night\) 150cc \| 2 \+ 6 \| \*\*hôte\*\* \| ordinateur chrome \| direct 75 % \+ relais 25 % \|/);
    expect(renderReports(m.items, '9.9.9+0000000')).toContain('Aucun bilan');
  });

  it('jamais dans les avis : ni archive, ni résumé, ni page (types lus : avis, +1, modération)', () => {
    expect([FEEDBACK_KIND, REACTION_KIND, MOD_KIND]).not.toContain(REPORT_KIND);
    const r = mergeArchive([], g1, NOW);
    expect([r.append.length, r.rejected, r.store.raw.size]).toEqual([0, 2, 0]);
  });

  it('script : lit un fichier, archive, écrit le tableau, puis n’ajoute plus rien', async () => {
    const fs = (await import('node:fs' as string)) as { mkdtempSync(p: string): string; writeFileSync(p: string, s: string): void; readFileSync(p: string, e: string): string; rmSync(p: string, o: object): void };
    const os = (await import('node:os' as string)) as { tmpdir(): string };
    const cp = (await import('node:child_process' as string)) as { execFileSync(c: string, a: string[], o: object): string };
    const dir = fs.mkdtempSync(`${os.tmpdir()}/ek-bilans-`);
    try {
      fs.writeFileSync(`${dir}/in.jsonl`, [...g1.map((e) => JSON.stringify(e)), '{"kind":1080}', 'pas du json'].join('\n'));
      const run = (): string => cp.execFileSync('node', ['scripts/net-reports.mjs', '--offline', '--input', `${dir}/in.jsonl`, '--dir', dir, '--now', String(NOW), '--version', VERSION], { encoding: 'utf8' });
      expect(run()).toContain('+2 nouveau(x), 1 rejeté(s)');
      const first = fs.readFileSync(`${dir}/net-reports.jsonl`, 'utf8');
      expect(run()).toContain('+0 nouveau(x)');
      expect(fs.readFileSync(`${dir}/net-reports.jsonl`, 'utf8')).toBe(first);
      expect(fs.readFileSync(`${dir}/NET-REPORTS.md`, 'utf8')).toContain('**Synthèse** : 1 partie(s), 2 bilan(s)');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
