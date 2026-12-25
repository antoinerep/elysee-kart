/**
 * Jambe « relais » (docs/ONLINE.md § Relais) : les postes qui ne peuvent pas se joindre en WebRTC échangent leurs
 * paquets par un service public (`relayLinks.ts`), en trames chiffrées et signées (`relayCrypto.ts`).
 *
 *  - L'hôte écoute en silence sur tous les services dès l'ouverture du salon ; il n'émet que si un invité le demande.
 *  - L'invité appelle sur tous les services joignables (KNOCK), l'hôte répond (WELCOME) ; l'invité retient le mieux
 *    classé et garde un second service ouvert en réserve. Si le service tombe : nouvel appel, même flux (`resume`).
 *  - Un défi (nonce / jeton) empêche de rejouer un ancien appel enregistré.
 *  - L'hôte émet UNE trame pour tous ses invités relayés (par service utilisé), au plus une tous les `gapMs`.
 */
import {
  NET_RELAY_CHOICE_MS,
  NET_RELAY_KNOCK_MAX,
  NET_RELAY_KNOCK_MS,
  NET_RELAY_NOSTR_AFTER_MS,
  NET_RELAY_SAME_MS,
  NET_RELAY_SILENCE,
} from '../physics/tuning';
import { MSG_INPUT, MSG_SNAPSHOT, SNAP_ACK_OFFSET } from './protocol';
import { LAST_COUNTER, PUB_BYTES, RelayIdentity, ReplayWindow, SID_BYTES, deriveRoomKeys, hex, importPeerKey, openFrame, randomBytes, sameBytes, sidOf, type Bytes, type OpenedFrame, type RoomKeys } from './relayCrypto';
import type { RelayLink } from './relayLinks';
import { InputBatcher, InputUnbatcher, Reader, ReliableReceiver, ReliableSender, Writer } from './relayWire';

const F_KNOCK = 1;
const F_WELCOME = 2;
const F_DOWN = 3;
const F_UP = 4;
const F_BYE = 5;
const NO_SNAPSHOT = 0xffffffff;
const TOKEN = 8;
const GUESTS_MAX = 32;
/** Un appel sans suite est oublié (ms). */
const PENDING_TTL_MS = 20_000;
const RX_QUEUE_MAX = 64;
const FAST_QUEUE_MAX = 16;
/** Après l'échec : appels espacés, puis arrêt complet. */
const SLOW_KNOCK_MS = 10_000;
const SLOW_KNOCK_MAX = 12;
const TICK_MS = 250;

export type RelayState = 'idle' | 'listening' | 'searching' | 'linked' | 'failed';

interface Remote {
  sid: string;
  id: string;
  pub: Bytes;
  key: CryptoKey;
  token: Bytes;
  idx: number;
  link: RelayLink;
  replay: ReplayWindow;
  recv: ReliableReceiver;
  lastHeard: number;
  lastCounter: number;
}

interface Guest extends Remote {
  nonce: Bytes;
  admitted: boolean;
  createdAt: number;
  inputs: InputUnbatcher;
  /** Dernier tick d'entrée appliqué, à renvoyer avec l'instantané (NO_SNAPSHOT = pas en course). */
  inputAck: number;
  ackDue: boolean;
  /** Dernier message fiable émis avant son arrivée. */
  base?: number;
}

interface FastItem {
  idx: number;
  data: Bytes;
}

export interface RelayLegStats {
  framesOut: number;
  framesIn: number;
  bytesOut: number;
  bytesIn: number;
  /** Trames rejetées (clé, signature, rejeu, format, taille). */
  rejected: number;
  /** Trames manquantes d'après les compteurs reçus. */
  lost: number;
  resent: number;
}

const noop = (): void => {};
const view = (data: ArrayBuffer, len?: number): Bytes => new Uint8Array(data.slice(0, len ?? data.byteLength));

export class RelayLeg {
  onPeer: (sid: string, id: string, pub: Bytes) => void = noop;
  /** Départ annoncé par le pair (BYE). */
  onBye: (sid: string) => void = noop;
  onMessage: (sid: string, data: ArrayBuffer, fast: boolean) => void = noop;
  onFailed: () => void = noop;
  onLog: (line: string) => void = noop;
  /** Id public de ce poste, annoncé aux pairs. */
  selfId: () => string = () => '';
  /** Invité : clé de l'hôte déjà connue par la liaison directe (reprise) ; toute autre est refusée. */
  hostPub: Bytes | null = null;
  readonly stats: RelayLegStats = { framesOut: 0, framesIn: 0, bytesOut: 0, bytesIn: 0, rejected: 0, lost: 0, resent: 0 };
  state: RelayState = 'idle';

  private keys: RoomKeys | null = null;
  private me: RelayIdentity | null = null;
  private setup: Promise<void> | null = null;
  private bye: Bytes | null = null;
  private closed = false;
  private readonly guests = new Map<string, Guest>();
  private nextIdx = 1;
  private host: Remote | null = null;
  private sender = new ReliableSender();
  private readonly inputs = new InputBatcher();
  private fast: FastItem[] = [];
  private snapshot: Bytes | null = null;
  private lastSnapshot: Bytes | null = null;
  private lastSnapshotAt = 0;
  private ackDue = false;
  private lastFlush = -1e9;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private flushAt = Infinity;
  private ticker: ReturnType<typeof setInterval> | null = null;
  private rx: Promise<void> = Promise.resolve();
  private rxPending = 0;
  private tx: Promise<void> = Promise.resolve();
  // Recherche (invité)
  private nonce: Bytes = randomBytes(TOKEN);
  private searchAt = 0;
  private knocks = 0;
  private lastKnock = 0;
  private offers: { link: RelayLink; host: Remote; base: number }[] = [];
  private choiceTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private role: 'host' | 'client',
    private room: string,
    private readonly links: RelayLink[],
  ) {
    for (const l of links) {
      l.onFrame = (f) => this.enqueue(l, f);
      l.onState = (open) => this.linkState(l, open);
    }
  }

  setRoom(room: string): void {
    this.room = room;
  }

  private now(): number {
    return performance.now();
  }

  /** Clés et identité (utile avant même le relais : la clé publique est annoncée sur la liaison directe). */
  prepare(): Promise<void> {
    this.setup ??= (async () => {
      const [k, m] = await Promise.all([deriveRoomKeys(this.room), RelayIdentity.create()]);
      this.keys = k;
      this.me = m;
      // Prête d'avance : à la fermeture de l'onglet, il n'y a plus le temps de chiffrer.
      this.bye = await m.seal(k, new Uint8Array([F_BYE]), LAST_COUNTER);
    })();
    return this.setup;
  }

  get pub(): Bytes | null {
    return this.me?.pub ?? null;
  }

  get linkName(): string {
    if (this.role === 'client') return this.host?.link.name ?? '';
    return [...this.activeLinks()].map((l) => l.name).join('+');
  }
  get linksOpen(): number {
    return this.links.filter((l) => l.isOpen).length;
  }
  get linksTotal(): number {
    return this.links.length;
  }
  /** Écart entre trames (ms) sur les services utilisés. */
  get gapMs(): number {
    let g = 0;
    for (const l of this.activeLinks()) g = Math.max(g, l.gapMs);
    return g || (this.links[0]?.gapMs ?? 100);
  }

  /** Hôte : écoute. Invité : cherche l'hôte. Sans effet si déjà en cours. */
  async start(): Promise<void> {
    if (this.closed || this.state === 'searching' || this.state === 'linked' || this.state === 'listening') return;
    this.state = this.role === 'host' ? 'listening' : 'searching';
    this.searchAt = this.now();
    this.knocks = 0;
    await this.prepare();
    if (this.closed || (this.state as RelayState) === 'idle') return;
    this.ticker ??= setInterval(() => this.tick(), TICK_MS);
    if (this.role === 'host') for (const l of this.links) this.openLink(l);
    else this.search(false);
  }

  private openLink(l: RelayLink): void {
    if (!this.keys) return;
    const up = `${this.keys.topic}/u`;
    const down = `${this.keys.topic}/d`;
    if (this.role === 'host') l.open(up, down);
    else l.open(down, up);
  }

  private linkState(l: RelayLink, open: boolean): void {
    if (this.closed) return;
    this.onLog(`Relais ${l.name} ${open ? 'joint' : 'perdu'}`);
    if (this.role !== 'client') return;
    if (open && (this.state === 'searching' || this.state === 'failed')) this.knock(l);
    if (!open && this.state === 'linked' && this.host?.link === l) this.search(true);
  }

  /* ───────────── Invité : recherche ───────────── */

  private search(resume: boolean): void {
    this.state = 'searching';
    this.searchAt = this.now();
    this.knocks = 0;
    this.offers = [];
    this.nonce = randomBytes(TOKEN);
    if (!resume) this.host = null;
    else this.onLog('Relais muet : reprise par un autre service…');
    for (const l of this.links) if (l.kind === 'mqtt') this.openLink(l);
    this.knockAll();
  }

  private knockAll(): void {
    this.knocks++;
    this.lastKnock = this.now();
    for (const l of this.links) if (l.isOpen) this.knock(l);
  }

  private knock(l: RelayLink): void {
    const pub = this.pub;
    if (!pub) return;
    const id = new TextEncoder().encode(this.selfId()).subarray(0, 64);
    this.post(new Writer().u8(F_KNOCK).bytes(pub).bytes(this.nonce).u8(this.host ? 1 : 0).u8(id.length).bytes(id).done(), [l]);
  }

  private async onWelcome(l: RelayLink, f: OpenedFrame): Promise<void> {
    const r = new Reader(f.body);
    r.u8();
    const pub = r.bytes(PUB_BYTES);
    const target = r.bytes(SID_BYTES);
    const nonce = r.bytes(TOKEN);
    const token = r.bytes(TOKEN);
    const idx = r.u8();
    const base = r.u32();
    const id = new TextDecoder().decode(r.bytes(r.u8()));
    if (this.state !== 'searching' && this.state !== 'failed') return;
    if (!this.me || !sameBytes(target, this.me.sid)) return;
    const known = this.host?.pub ?? this.hostPub;
    if (!sameBytes(nonce, this.nonce) || (known && !sameBytes(known, pub)) || hex(await sidOf(pub)) !== f.sid) return this.reject();
    const key = await importPeerKey(pub);
    if (!(await f.verify(key))) return this.reject();
    const first = this.offers[0];
    if (first && !sameBytes(first.host.pub, pub)) return this.reject();
    const host: Remote = { sid: f.sid, id, pub, key, token, idx, link: l, replay: new ReplayWindow(), recv: new ReliableReceiver(base), lastHeard: this.now(), lastCounter: 0 };
    this.offers.push({ link: l, host, base });
    if (l === this.links[0]) this.choose();
    else this.choiceTimer ??= setTimeout(() => this.choose(), NET_RELAY_CHOICE_MS);
  }

  private choose(): void {
    if (this.choiceTimer) clearTimeout(this.choiceTimer);
    this.choiceTimer = null;
    if (this.closed || this.offers.length === 0 || (this.state !== 'searching' && this.state !== 'failed')) return;
    this.offers.sort((a, b) => this.links.indexOf(a.link) - this.links.indexOf(b.link));
    const best = this.offers[0];
    const prev = this.host;
    if (prev && sameBytes(prev.token, best.host.token)) {
      // Même flux, autre service : tout ce qui n'est pas acquitté repart aussitôt.
      prev.link = best.link;
      prev.lastHeard = this.now();
      this.sender.resendAll();
    } else {
      const pending = this.sender.unacked().map((s) => s.data);
      this.sender = new ReliableSender();
      this.sender.add(best.host.sid);
      for (const d of pending) this.sender.push(0, d);
      this.host = best.host;
    }
    this.offers = [];
    this.state = 'linked';
    this.closeSpare();
    this.ackDue = true;
    this.flushNow();
    this.onLog(`Connexion relayée par ${best.link.name}`);
    if (this.host && this.host !== prev) this.onPeer(this.host.sid, this.host.id, this.host.pub);
  }

  /** Garde le service utilisé et un seul service de réserve. */
  private closeSpare(): void {
    const used = this.host?.link;
    const spare = this.links.find((l) => l !== used && l.isOpen && l.kind === 'mqtt') ?? this.links.find((l) => l !== used && l.isOpen);
    for (const l of this.links) if (l !== used && l !== spare) l.close();
  }

  private tick(): void {
    const now = this.now();
    if (this.role === 'host') {
      for (const g of [...this.guests.values()]) if (!g.admitted && now - g.createdAt > PENDING_TTL_MS) this.drop(g.sid);
      return;
    }
    if (this.state === 'linked' && this.host && now - this.host.lastHeard > NET_RELAY_SILENCE * 1600) this.search(true);
    if (this.state !== 'searching' && this.state !== 'failed') return;
    if (now - this.searchAt > NET_RELAY_NOSTR_AFTER_MS) for (const l of this.links) if (l.kind === 'nostr') this.openLink(l);
    const failed = this.state === 'failed';
    if (now - this.lastKnock < (failed ? SLOW_KNOCK_MS : NET_RELAY_KNOCK_MS)) return;
    if (!failed && this.knocks >= NET_RELAY_KNOCK_MAX) {
      this.state = 'failed';
      this.knocks = 0;
      this.lastKnock = now;
      this.onLog('Relais : aucune réponse de l’hôte');
      this.onFailed();
    } else if (failed && this.knocks >= SLOW_KNOCK_MAX) this.stop();
    else this.knockAll();
  }

  /* ───────────── Hôte : accueil ───────────── */

  private async onKnock(l: RelayLink, f: OpenedFrame): Promise<void> {
    const r = new Reader(f.body);
    r.u8();
    const pub = r.bytes(PUB_BYTES);
    const nonce = r.bytes(TOKEN);
    const resume = r.u8() === 1;
    const id = new TextDecoder().decode(r.bytes(r.u8()));
    let g = this.guests.get(f.sid);
    if (g ? !sameBytes(g.pub, pub) : hex(await sidOf(pub)) !== f.sid) return this.reject();
    const key = g?.key ?? (await importPeerKey(pub));
    if (!(await f.verify(key))) return this.reject();
    if (g && !g.replay.accept(f.counter)) return this.reject();
    if (!g || (!resume && !sameBytes(g.nonce, nonce))) {
      const replay = g?.replay ?? new ReplayWindow();
      if (g) this.drop(g.sid);
      else replay.accept(f.counter);
      if (this.guests.size >= GUESTS_MAX || !id) return;
      const now = this.now();
      g = {
        sid: f.sid, id, pub, key, nonce, link: l, replay, token: randomBytes(TOKEN), idx: this.freeIdx(), recv: new ReliableReceiver(0),
        inputs: new InputUnbatcher(), admitted: false, createdAt: now, lastHeard: now, lastCounter: 0, inputAck: NO_SNAPSHOT, ackDue: false,
      };
      this.guests.set(f.sid, g);
      g.base = this.sender.add(f.sid);
    }
    if (!this.me) return;
    const me = new TextEncoder().encode(this.selfId()).subarray(0, 64);
    this.post(
      new Writer().u8(F_WELCOME).bytes(this.me.pub).bytes(hexBytes(g.sid)).bytes(nonce).bytes(g.token).u8(g.idx).u32(g.base ?? 0).u8(me.length).bytes(me).done(),
      [l],
    );
  }

  private freeIdx(): number {
    const used = new Set([...this.guests.values()].map((g) => g.idx));
    do this.nextIdx = (this.nextIdx % 250) + 1;
    while (used.has(this.nextIdx));
    return this.nextIdx;
  }

  /** Oublie un invité (parti, expiré ou repassé en direct). */
  drop(sid: string): void {
    if (this.role === 'host') {
      if (this.guests.delete(sid)) this.sender.remove(sid);
    } else if (this.host?.sid === sid) this.stop();
  }

  /** Invité : ferme les services (retour au direct ou abandon). */
  /** Invité devenu hôte : il écoute sous le même code. */
  becomeHost(): void {
    if (this.closed || this.role === 'host') return;
    this.stop();
    this.role = 'host';
    void this.start();
  }

  stop(): void {
    if (this.role === 'host') return;
    this.state = 'idle';
    this.host = null;
    this.offers = [];
    this.fast = [];
    this.sender = new ReliableSender();
    if (this.choiceTimer) clearTimeout(this.choiceTimer);
    this.choiceTimer = null;
    if (this.ticker) clearInterval(this.ticker);
    this.ticker = null;
    for (const l of this.links) l.close();
  }

  /* ───────────── Émission ───────────── */

  private *activeLinks(): Generator<RelayLink> {
    if (this.role === 'client') {
      if (this.host) yield this.host.link;
      return;
    }
    const seen = new Set<RelayLink>();
    for (const g of this.guests.values())
      if (g.admitted && !seen.has(g.link)) {
        seen.add(g.link);
        yield g.link;
      }
  }

  has(sid: string): boolean {
    return this.role === 'host' ? this.guests.get(sid)?.admitted === true : this.host?.sid === sid;
  }

  lastHeard(sid: string): number {
    return (this.role === 'host' ? this.guests.get(sid) : this.host)?.lastHeard ?? 0;
  }

  /** Canal fiable. `sid` null = tous les pairs relayés (un seul envoi). */
  sendRel(sid: string | null, data: ArrayBuffer, len?: number): void {
    const target = sid === null || this.role === 'client' ? 0 : this.guests.get(sid)?.idx;
    if (target === undefined) return;
    if (!this.sender.push(target, view(data, len))) return;
    this.schedule();
  }

  /** Canal rapide : l'instantané le plus récent remplace le précédent, les entrées sont regroupées. */
  sendFast(sid: string, data: ArrayBuffer, len?: number): void {
    const type = new Uint8Array(data, 0, 1)[0];
    if (this.role === 'client') {
      if (type === MSG_INPUT) this.inputs.add(len === undefined ? data : data.slice(0, len));
      else this.pushFast({ idx: 0, data: view(data, len) });
    } else {
      const g = this.guests.get(sid);
      if (!g?.admitted) return;
      if (type === MSG_SNAPSHOT) {
        g.inputAck = new DataView(data).getUint32(SNAP_ACK_OFFSET);
        const s = view(data, len);
        const now = this.now();
        if (this.lastSnapshot && now - this.lastSnapshotAt < NET_RELAY_SAME_MS && sameSnapshot(s, this.lastSnapshot)) return;
        this.snapshot = s;
      } else this.pushFast({ idx: g.idx, data: view(data, len) });
    }
    this.schedule();
  }

  private pushFast(it: FastItem): void {
    this.fast.push(it);
    if (this.fast.length > FAST_QUEUE_MAX) this.fast.shift();
  }

  drained(sid: string): boolean {
    return this.sender.drained(sid);
  }

  /** Programme la prochaine trame : tout de suite si l'écart minimal est respecté, sinon dès qu'il l'est. */
  private schedule(): void {
    if (this.closed) return;
    const fresh = this.snapshot || this.inputs.fresh || this.fast.length > 0 || this.ackDue;
    const want = fresh ? 0 : this.sender.nextDue();
    if (want === Infinity) return;
    const at = Math.max(want, this.lastFlush + this.gapMs);
    if (this.flushTimer && this.flushAt <= at) return;
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushAt = at;
    this.flushTimer = setTimeout(() => this.flushNow(), Math.max(0, at - this.now()));
  }

  private flushNow(): void {
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    this.flushAt = Infinity;
    if (this.closed) return;
    const links = [...this.activeLinks()];
    if (links.length === 0) {
      this.snapshot = null;
      this.fast = [];
      return;
    }
    const now = this.now();
    if (now - this.lastFlush < this.gapMs - 1) return this.schedule();
    this.lastFlush = now;
    const w = new Writer();
    if (this.role === 'host') {
      const list = [...this.guests.values()].filter((g) => g.admitted);
      const snap = this.snapshot;
      w.u8(F_DOWN).u8(list.length);
      for (const g of list) {
        w.u8(g.idx).u32(g.recv.last).u32(snap ? g.inputAck : NO_SNAPSHOT);
        g.ackDue = false;
        g.inputAck = NO_SNAPSHOT;
      }
      w.u16(snap ? snap.length : 0);
      if (snap) {
        w.bytes(snap);
        this.lastSnapshot = snap;
        this.lastSnapshotAt = now;
      }
      this.snapshot = null;
    } else if (this.host) w.u8(F_UP).bytes(this.host.token).u32(this.host.recv.last);
    this.ackDue = false;
    w.u8(this.fast.length);
    for (const f of this.fast) w.u8(f.idx).u16(f.data.length).bytes(f.data);
    this.fast = [];
    const segs = this.sender.take(now);
    w.u8(segs.length);
    for (const s of segs) {
      if (s.tries > 1) this.stats.resent++;
      w.u32(s.seq).u8(s.target).u16(s.data.length).bytes(s.data);
    }
    if (this.role === 'client') {
      const has = this.inputs.fresh;
      w.u8(has ? 1 : 0);
      if (has) this.inputs.write(w);
    }
    this.post(w.done(), links);
    this.schedule();
  }

  /** Scelle une trame et l'envoie sur `links` (scellée une fois, dans l'ordre). */
  private post(body: Bytes, links: RelayLink[]): void {
    this.tx = this.tx
      .then(async () => {
        if (!this.keys || !this.me) return;
        const f = await this.me.seal(this.keys, body);
        for (const l of links) {
          if (!l.isOpen) continue;
          l.publish(f);
          this.stats.framesOut++;
          this.stats.bytesOut += f.length;
        }
      })
      .catch(noop);
  }

  /* ───────────── Réception ───────────── */

  private reject(): void {
    this.stats.rejected++;
  }

  private enqueue(l: RelayLink, frame: Bytes): void {
    if (this.closed || !this.keys) return;
    if (this.rxPending >= RX_QUEUE_MAX) return this.reject();
    this.rxPending++;
    this.rx = this.rx
      .then(() => this.handle(l, frame))
      .catch(() => this.reject())
      .then(() => {
        this.rxPending--;
      });
  }

  private async handle(l: RelayLink, frame: Bytes): Promise<void> {
    if (this.closed || !this.keys) return;
    const f = await openFrame(this.keys, frame);
    if (!f) return this.reject();
    this.stats.framesIn++;
    this.stats.bytesIn += frame.length;
    const type = f.body[0];
    if (type === F_KNOCK) {
      if (this.role === 'host') await this.onKnock(l, f);
      return;
    }
    if (type === F_WELCOME) {
      if (this.role === 'client') await this.onWelcome(l, f);
      return;
    }
    const p = this.role === 'host' ? this.guests.get(f.sid) : this.host?.sid === f.sid ? this.host : null;
    if (!p || !(await f.verify(p.key)) || !p.replay.accept(f.counter)) return this.reject();
    if (this.closed) return;
    const newest = p.replay.isNewest(f.counter);
    p.lastHeard = this.now();
    if (newest) {
      if (p.lastCounter > 0 && type !== F_BYE) this.stats.lost += f.counter - p.lastCounter - 1;
      p.lastCounter = f.counter;
    } else if (this.stats.lost > 0) this.stats.lost--;
    if (type === F_BYE) this.onBye(f.sid);
    else if (type === F_UP && this.role === 'host') this.readUp(l, p as Guest, new Reader(f.body), newest);
    else if (type === F_DOWN && this.role === 'client') this.readDown(p, new Reader(f.body), newest);
    else this.reject();
    this.schedule();
  }

  private readUp(l: RelayLink, g: Guest, r: Reader, newest: boolean): void {
    r.u8();
    if (!sameBytes(r.bytes(TOKEN), g.token)) return this.reject();
    if (newest) g.link = l;
    if (!g.admitted) {
      g.admitted = true;
      this.onPeer(g.sid, g.id, g.pub);
    }
    this.sender.ack(g.sid, r.u32());
    this.readItems(g, 0, r, newest);
    if (r.u8() === 1 && newest) g.inputs.read(r, (b) => this.onMessage(g.sid, b, true));
  }

  private readDown(h: Remote, r: Reader, newest: boolean): void {
    r.u8();
    let ack = NO_SNAPSHOT;
    for (let n = r.u8(); n > 0; n--) {
      const idx = r.u8();
      const rel = r.u32();
      const inp = r.u32();
      if (idx !== h.idx) continue;
      this.sender.ack(h.sid, rel);
      ack = inp;
    }
    const len = r.u16();
    if (len > 0) {
      const s = r.bytes(len);
      if (newest && ack !== NO_SNAPSHOT && len > SNAP_ACK_OFFSET + 4) {
        new DataView(s.buffer).setUint32(SNAP_ACK_OFFSET, ack);
        this.onMessage(h.sid, s.buffer, true);
      }
    }
    this.readItems(h, h.idx, r, newest);
  }

  private readItems(p: Remote, me: number, r: Reader, newest: boolean): void {
    for (let n = r.u8(); n > 0; n--) {
      const idx = r.u8();
      const d = r.bytes(r.u16());
      if (idx === me && newest) this.onMessage(p.sid, d.buffer, true);
    }
    const n = r.u8();
    for (let i = 0; i < n; i++) {
      const seq = r.u32();
      const target = r.u8();
      p.recv.push(seq, target, r.bytes(r.u16()), (t, d) => {
        if (t === 0 || t === me) this.onMessage(p.sid, d.buffer, false);
      });
    }
    if (n > 0) this.ackDue = true;
  }

  /** `bye` : prévient les pairs relayés que ce poste part vraiment. */
  close(bye = true): void {
    if (this.closed) return;
    if (bye && this.bye) for (const l of this.activeLinks()) if (l.isOpen) l.publish(this.bye);
    this.closed = true;
    if (this.flushTimer) clearTimeout(this.flushTimer);
    if (this.choiceTimer) clearTimeout(this.choiceTimer);
    if (this.ticker) clearInterval(this.ticker);
    for (const l of this.links) l.close();
  }
}

function hexBytes(s: string): Bytes {
  const b = new Uint8Array(s.length / 2);
  for (let i = 0; i < b.length; i++) b[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return b;
}

/** Même état de course (hors tick, acquittement et temps : octets 1 à 12) ? */
function sameSnapshot(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 13; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
