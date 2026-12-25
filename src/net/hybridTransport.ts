/**
 * Transport du jeu en ligne : liaison directe (`inner` : WebRTC, TURN compris) et, par pair, relais de secours
 * (`RelayLeg`) quand elle n'aboutit pas ou se coupe. La session ne voit qu'un pair, sous un seul id, quel que soit
 * le chemin.
 *
 *  - L'invité décide (il est le seul à savoir s'il joint l'hôte) ; l'hôte suit : il répond par où on l'appelle.
 *  - Sur la liaison directe, chacun annonce la clé publique de son identité de relais : un tiers ne peut donc pas
 *    reprendre par relais la place d'un joueur déjà connecté.
 *  - Retour au direct : marqueur dans le flux fiable du relais ; les messages fiables suivants attendent que le relais
 *    soit vidé, pour garder l'ordre et n'en livrer aucun deux fois.
 */
import {
  NET_RELAY_DELAY,
  NET_RELAY_RECOVER,
  NET_RELAY_SILENCE,
  NET_RELAY_TIMEOUT,
  NET_RELAY_TURN_EXTRA,
  NET_RELAY_UPGRADE,
  NET_RELAY_UPGRADE_BACKOFF,
  NET_STALL_MIN,
  NET_TIMEOUT,
} from '../physics/tuning';
import { PUB_BYTES, sameBytes, type Bytes } from './relayCrypto';
import { RelayLeg } from './relayLeg';
import { createRelayLink, type RelayLink } from './relayLinks';
import type { RelayEndpoint } from './relays';
import type { NetChannel, NetTransport, PeerPath, TransportDiag, TransportStats } from './transport';
import { RELAY_FAILED_MSG, TURN_BLOCKED_MSG } from './turn';

/** Messages internes, jamais transmis à la session (une ancienne version les ignore). */
const C_KEY = 20;
const C_BYE = 21;
const C_SWITCH = 22;
const C_PROBE = 23;
const C_PROBE_ACK = 24;

const HOLD_MAX = 200;
const TICK_MS = 500;
const SWITCH_POLL_MS = 60;
const SWITCH_MAX_MS = 5000;
const RELEASE_MS = 800;

interface Peer {
  id: string;
  /** Id sur la liaison directe, si elle est ouverte. */
  inner: string | null;
  /** Identité côté relais, si elle est raccordée. */
  sid: string | null;
  key: Bytes | null;
  path: 'direct' | 'relay' | 'recovering';
  lastDirect: number;
  directSince: number;
  failures: number;
  recoverUntil: number;
  /** Messages fiables en attente d'un chemin. */
  hold: ArrayBuffer[];
  switching: { since: number; got: boolean } | null;
}

const noop = (): void => {};
const ctrl = (type: number, ...rest: Uint8Array[]): ArrayBuffer => {
  const out = new Uint8Array(1 + rest.reduce((n, r) => n + r.length, 0));
  out[0] = type;
  let o = 1;
  for (const r of rest) {
    out.set(r, o);
    o += r.length;
  }
  return out.buffer;
};

export class HybridTransport implements NetTransport {
  onPeerJoin: (peerId: string) => void = noop;
  onPeerLeave: (peerId: string) => void = noop;
  onMessage: (peerId: string, data: ArrayBuffer, ch: NetChannel) => void = noop;
  onError: (message: string) => void = noop;
  onLog: (line: string) => void = noop;
  onPath: (peer: string) => void = noop;
  readonly leg: RelayLeg;
  private readonly peers = new Map<string, Peer>();
  /** Liaisons directes sans pair reconnu (invité déjà relayé) : en attente de leur clé. */
  private readonly strays = new Map<string, number>();
  private hostId = '';
  private pinned = '';
  private readonly fallbackId = Array.from(crypto.getRandomValues(new Uint8Array(10)), (v) => v.toString(16).padStart(2, '0')).join('');
  private startTimer: ReturnType<typeof setTimeout> | null = null;
  private releaseTimer: ReturnType<typeof setTimeout> | null = null;
  private ticker: ReturnType<typeof setInterval> | null = null;
  private closed = false;
  private lastTick = 0;
  /** Fin de notre dernier gel : un silence se compte à partir de là. */
  private awake = 0;
  /** Ce poste est (ou était à l'instant) hors réseau : l'hôte n'y est pour rien, on l'attend jusque-là. */
  private ownCut = 0;
  private readonly total: TransportStats = { bytesOut: 0, bytesIn: 0, packetsOut: 0, packetsIn: 0 };

  constructor(
    private readonly inner: NetTransport,
    private role: 'host' | 'client',
    endpoints: readonly RelayEndpoint[],
    /** Un TURN est configuré : il passe avant le relais. */
    private readonly turnFirst = false,
    makeLink: (ep: RelayEndpoint) => RelayLink = createRelayLink,
  ) {
    this.leg = new RelayLeg(role, '', endpoints.map(makeLink));
    const l = this.leg;
    l.selfId = () => this.selfId;
    l.onLog = (s) => this.onLog(s);
    l.onPeer = (sid, id, pub) => this.relayPeer(sid, id, pub);
    l.onBye = (sid) => {
      const p = this.bySid(sid);
      if (p) this.remove(p);
    };
    l.onMessage = (sid, data, fast) => {
      const p = this.bySid(sid);
      if (!p) return;
      if (new Uint8Array(data)[0] === C_SWITCH) this.onSwitch(p);
      else this.onMessage(p.id, data, fast ? 'fast' : 'rel');
    };
    l.onFailed = () => {
      if (!this.hostReached) this.onError(RELAY_FAILED_MSG);
    };
    inner.onPeerJoin = (id) => this.directJoin(id);
    inner.onPeerLeave = (id) => this.directLeave(id);
    inner.onMessage = (id, data, ch) => this.directMessage(id, data, ch);
    inner.onLog = (s) => this.onLog(s);
    inner.onError = (m) => this.innerError(m);
  }

  get kind(): string {
    return this.inner.kind;
  }

  /** Stable tant que le relais sert, même si la liaison directe change d'identifiant. */
  get selfId(): string {
    return this.pinned || this.inner.selfId || this.fallbackId;
  }

  get stats(): TransportStats {
    const a = this.inner.stats;
    const b = this.leg.stats;
    const t = this.total;
    t.bytesOut = a.bytesOut + b.bytesOut;
    t.bytesIn = a.bytesIn + b.bytesIn;
    t.packetsOut = a.packetsOut + b.framesOut;
    t.packetsIn = a.packetsIn + b.framesIn;
    return t;
  }

  async join(roomId: string): Promise<void> {
    this.leg.setRoom(roomId);
    window.addEventListener('pagehide', this.onUnload);
    this.ticker = setInterval(() => this.tick(), TICK_MS);
    void this.leg.prepare();
    try {
      await this.inner.join(roomId);
    } catch (e) {
      // Signalisation ou WebRTC indisponible (navigateur, extension) : le relais suffit.
      this.onLog(`Liaison directe indisponible : ${String(e)}`);
      if (this.role === 'client') this.startRelay();
    }
    if (this.closed) return;
    if (this.role === 'host') {
      this.pinned = this.selfId;
      void this.leg.start();
    } else if (!this.hostReached && this.leg.state === 'idle') {
      this.startTimer = setTimeout(() => {
        if (!this.hostReached) this.startRelay();
      }, (NET_RELAY_DELAY + (this.turnFirst ? NET_RELAY_TURN_EXTRA : 0)) * 1000);
    }
  }

  private readonly onUnload = (e: PageTransitionEvent): void => {
    if (!e.persisted) this.close();
  };

  /* ───────────── Invité : quand passer par le relais ───────────── */

  private get hostReached(): boolean {
    const h = this.peers.get(this.hostId);
    return !!h && h.path !== 'recovering';
  }

  private startRelay(): void {
    if (this.closed || this.role !== 'client') return;
    if (this.startTimer) clearTimeout(this.startTimer);
    if (this.releaseTimer) clearTimeout(this.releaseTimer);
    this.startTimer = this.releaseTimer = null;
    if (this.leg.state === 'searching' || this.leg.state === 'linked') return;
    this.pinned = this.selfId;
    this.onLog('Liaison directe impossible : passage par un relais…');
    void this.leg.start();
  }

  private innerError(m: string): void {
    this.onLog(this.hostReached ? 'Liaison directe toujours impossible avec un poste (sans effet : le relais ou une autre liaison suffit)' : m);
    // Un échec entre deux invités (ils n'ont pas besoin de se joindre) ne concerne pas le joueur.
    if (this.role === 'client' && !this.hostReached && m !== TURN_BLOCKED_MSG) this.startRelay();
  }

  setHost(id: string): void {
    this.hostId = id;
    if (this.startTimer) clearTimeout(this.startTimer);
    this.startTimer = null;
    const p = this.peers.get(id);
    // Hôte joint en direct pendant la recherche : le relais n'a plus lieu d'être.
    if (p?.path === 'direct' && !p.switching && this.leg.state !== 'linked') {
      this.leg.stop();
      this.pinned = '';
    }
  }

  becomeHost(): void {
    if (this.closed || this.role === 'host') return;
    if (this.startTimer) clearTimeout(this.startTimer);
    if (this.releaseTimer) clearTimeout(this.releaseTimer);
    this.startTimer = this.releaseTimer = null;
    this.pinned = this.selfId;
    this.role = 'host';
    this.hostId = '';
    this.leg.becomeHost();
    this.inner.becomeHost?.();
  }

  /* ───────────── Pairs ───────────── */

  private bySid(sid: string): Peer | null {
    for (const p of this.peers.values()) if (p.sid === sid) return p;
    return null;
  }
  private byInner(id: string): Peer | null {
    for (const p of this.peers.values()) if (p.inner === id) return p;
    return null;
  }
  private byKey(pub: Bytes): Peer | null {
    for (const p of this.peers.values()) if (p.key && sameBytes(p.key, pub)) return p;
    return null;
  }

  private add(id: string, path: Peer['path']): Peer {
    const now = performance.now();
    const p: Peer = { id, inner: null, sid: null, key: null, path, lastDirect: now, directSince: now, failures: 0, recoverUntil: 0, hold: [], switching: null };
    this.peers.set(id, p);
    return p;
  }

  private remove(p: Peer): void {
    this.peers.delete(p.id);
    if (p.sid) this.leg.drop(p.sid);
    this.onPeerLeave(p.id);
  }

  private directJoin(id: string): void {
    if (this.closed) return;
    void this.leg.prepare().then(() => {
      if (!this.closed && this.leg.pub) this.inner.send(id, 'rel', ctrl(C_KEY, new Uint8Array([this.role === 'host' ? 1 : 0]), this.leg.pub));
    });
    const known = this.peers.get(id);
    if (known) {
      known.inner = id;
      known.directSince = known.lastDirect = performance.now();
      if (known.path === 'recovering') this.resumeDirect(known);
      return;
    }
    if (this.role === 'client' && this.leg.state === 'linked') {
      this.strays.set(id, performance.now());
      return;
    }
    this.add(id, 'direct').inner = id;
    this.onPeerJoin(id);
  }

  private directLeave(id: string): void {
    this.strays.delete(id);
    const p = this.byInner(id);
    if (!p) return;
    p.inner = null;
    p.switching = null;
    if (p.path === 'relay') p.failures++;
    else if (this.canRecover(p)) this.recover(p);
    else this.remove(p);
  }

  private canRecover(p: Peer): boolean {
    return !!p.key && this.leg.linksTotal > 0 && (this.role === 'host' || p.id === this.hostId);
  }

  /** Liaison directe perdue : le relais a NET_RELAY_RECOVER s (depuis le dernier message) pour la remplacer. */
  private recover(p: Peer): void {
    if (p.path === 'recovering') return;
    p.path = 'recovering';
    p.failures++;
    p.recoverUntil = Math.max(Math.max(p.lastDirect, this.awake) + NET_RELAY_RECOVER * 1000, performance.now() + 2500);
    this.onLog(`Liaison directe perdue (${p.id.slice(0, 6)})`);
    if (this.role === 'client') {
      this.leg.hostPub = p.key;
      this.startRelay();
    }
  }

  private resumeDirect(p: Peer): void {
    p.path = 'direct';
    this.flushHold(p);
    if (this.role === 'client' && this.leg.state !== 'linked') {
      this.leg.stop();
      this.pinned = this.inner.selfId === this.pinned ? '' : this.pinned;
    }
  }

  private directMessage(from: string, data: ArrayBuffer, ch: NetChannel): void {
    if (data.byteLength === 0) return;
    const u = new Uint8Array(data);
    const type = u[0];
    if (type === C_KEY) {
      if (u.length === 2 + PUB_BYTES) this.onKey(from, u[1] === 1, u.slice(2) as Bytes);
      return;
    }
    const p = this.byInner(from);
    if (!p) return;
    p.lastDirect = performance.now();
    if (type === C_BYE) return this.remove(p);
    if (type === C_PROBE) return this.inner.send(from, 'rel', ctrl(C_PROBE_ACK));
    if (type === C_PROBE_ACK) {
      if (this.role === 'client' && p.path === 'relay' && !p.switching) this.beginSwitch(p, false);
      return;
    }
    if (p.path === 'recovering') this.resumeDirect(p);
    this.onMessage(p.id, data, ch);
  }

  private onKey(from: string, isHost: boolean, pub: Bytes): void {
    const p = this.byInner(from);
    const same = this.byKey(pub);
    if (same && same !== p && same.path === 'relay') {
      // Le même poste, revenu en direct sous un autre identifiant.
      same.inner = from;
      same.directSince = same.lastDirect = performance.now();
      this.strays.delete(from);
      if (p) {
        this.peers.delete(p.id);
        this.onPeerLeave(p.id);
      }
      return;
    }
    if (!p) return;
    p.key ??= pub;
    if (isHost && this.role === 'client' && !this.hostId) this.setHost(p.id);
  }

  /** Pair raccordé par le relais. */
  private relayPeer(sid: string, id: string, pub: Bytes): void {
    let p = this.byKey(pub);
    if (!p) {
      const q = this.peers.get(id);
      // Id déjà pris par un joueur connecté en direct, sans la bonne clé : usurpation, refusée.
      if (q && (q.key || performance.now() - q.lastDirect < NET_RELAY_SILENCE * 1000)) {
        this.onLog(`Relais : identité refusée (${id.slice(0, 6)})`);
        this.leg.drop(sid);
        return;
      }
      p = q ?? null;
    }
    const fresh = !p;
    p ??= this.add(id, 'relay');
    p.key = pub;
    p.sid = sid;
    p.path = 'relay';
    p.switching = null;
    if (this.role === 'client') this.hostId = p.id;
    this.onLog(`Pair ${p.id.slice(0, 6)} : connexion relayée (${this.leg.linkName})`);
    if (fresh) this.onPeerJoin(p.id);
    this.flushHold(p);
    this.onPath(p.id);
  }

  private flushHold(p: Peer): void {
    const h = p.hold;
    p.hold = [];
    for (const d of h) this.send(p.id, 'rel', d);
  }

  /* ───────────── Retour au direct ───────────── */

  private beginSwitch(p: Peer, got: boolean): void {
    if (!p.sid || !p.inner) return;
    p.switching = { since: performance.now(), got };
    this.leg.sendRel(p.sid, ctrl(C_SWITCH));
    p.path = 'direct';
    p.lastDirect = performance.now();
    this.pollSwitch(p);
  }

  private onSwitch(p: Peer): void {
    if (p.switching) p.switching.got = true;
    else if (this.role === 'host') this.beginSwitch(p, true);
  }

  private pollSwitch(p: Peer): void {
    const s = p.switching;
    if (!s || !p.sid || this.closed) return;
    if (!(s.got && this.leg.drained(p.sid)) && performance.now() - s.since < SWITCH_MAX_MS) {
      setTimeout(() => this.pollSwitch(p), SWITCH_POLL_MS);
      return;
    }
    p.switching = null;
    const sid = p.sid;
    this.onLog(`Pair ${p.id.slice(0, 6)} : liaison directe rétablie`);
    // Le relais reste le temps d'acquitter les derniers messages de l'autre.
    this.releaseTimer = setTimeout(() => {
      if (p.path !== 'direct' || p.sid !== sid) return;
      p.sid = null;
      this.leg.drop(sid);
    }, RELEASE_MS);
    this.flushHold(p);
    this.onPath(p.id);
  }

  private tick(): void {
    const now = performance.now();
    const gap = this.lastTick > 0 ? now - this.lastTick : 0;
    this.lastTick = now;
    if (gap >= NET_STALL_MIN * 1000) {
      // Notre page était figée : les messages reçus entre-temps ne sont pas encore lus.
      this.awake = now;
      for (const p of this.peers.values()) p.recoverUntil += gap;
    }
    if (this.role === 'client' && typeof navigator !== 'undefined' && navigator.onLine === false) this.ownCut = now + NET_RELAY_RECOVER * 1000;
    for (const p of [...this.peers.values()]) {
      if (p.path === 'recovering' && now > p.recoverUntil) {
        if (this.role === 'client' && this.alive(p.id)) continue;
        this.onLog(`Pair ${p.id.slice(0, 6)} perdu`);
        this.remove(p);
      } else if (p.path === 'relay' && p.sid && now > this.ownCut && now - Math.max(this.leg.lastHeard(p.sid), this.awake) > (NET_RELAY_TIMEOUT + 2) * 1000) this.remove(p);
      else if (this.role === 'client' && p.id === this.hostId) {
        if (p.path === 'direct' && this.canRecover(p) && now - Math.max(p.lastDirect, this.awake) > NET_RELAY_SILENCE * 1000) {
          p.switching = null;
          this.recover(p);
        } else if (p.path === 'relay' && p.inner && now - p.directSince > NET_RELAY_UPGRADE * (p.failures > 0 ? NET_RELAY_UPGRADE_BACKOFF : 1) * 1000)
          this.inner.send(p.inner, 'rel', ctrl(C_PROBE));
      }
    }
  }

  /* ───────────── Envoi ───────────── */

  send(peer: string | null, ch: NetChannel, data: ArrayBuffer, len?: number): void {
    if (this.closed) return;
    if (peer !== null) {
      const p = this.peers.get(peer);
      if (p) this.sendTo(p, ch, data, len);
      return;
    }
    let direct = true;
    let relayed = 0;
    let allRelay = true;
    for (const p of this.peers.values()) {
      if (p.path !== 'direct' || p.switching) direct = false;
      if (p.path === 'relay') relayed++;
      else if (p.sid) allRelay = false;
    }
    if (direct) return this.inner.send(null, ch, data, len);
    // Un seul envoi pour tous les pairs relayés, quand aucun n'est en train de changer de chemin.
    const once = ch === 'rel' && relayed > 0 && allRelay;
    if (once) this.leg.sendRel(null, data, len);
    for (const p of this.peers.values()) if (!(once && p.path === 'relay')) this.sendTo(p, ch, data, len);
  }

  private sendTo(p: Peer, ch: NetChannel, data: ArrayBuffer, len?: number): void {
    if (p.path === 'relay' && p.sid) {
      if (ch === 'fast') this.leg.sendFast(p.sid, data, len);
      else this.leg.sendRel(p.sid, data, len);
    } else if (ch === 'rel' && (p.switching || p.path === 'recovering')) {
      if (p.hold.length < HOLD_MAX) p.hold.push(data.slice(0, len ?? data.byteLength));
    } else if (p.path === 'direct' && p.inner) this.inner.send(p.inner, ch, data, len);
  }

  /* ───────────── État ───────────── */

  fastOpen(peer: string): boolean {
    const p = this.peers.get(peer);
    return !!p && p.path === 'direct' && !!p.inner && this.inner.fastOpen(p.inner);
  }

  alive(peer: string): boolean {
    if (performance.now() < this.ownCut) return true;
    const p = this.peers.get(peer);
    return !!p?.inner && this.inner.alive?.(p.inner) === true;
  }

  path(peer: string): PeerPath {
    const p = this.peers.get(peer);
    if (!p || p.path !== 'direct') return p ? 'relay' : 'direct';
    return (p.inner && this.inner.path?.(p.inner)) || 'direct';
  }

  clogged(peer: string): boolean {
    const p = this.peers.get(peer);
    return p?.path === 'direct' && !!p.inner && this.inner.clogged?.(p.inner) === true;
  }

  relayGap(peer: string): number {
    return this.peers.get(peer)?.path === 'relay' ? this.leg.gapMs : 0;
  }

  timeout(peer: string): number {
    const p = this.peers.get(peer);
    if (!p) return NET_TIMEOUT;
    if (p.path === 'relay') return NET_RELAY_TIMEOUT;
    return this.canRecover(p) ? NET_RELAY_RECOVER + 1 : NET_TIMEOUT;
  }

  diag(): TransportDiag {
    const l = this.leg;
    return { ...this.inner.diag(), relay: { state: l.state, link: l.linkName, open: l.linksOpen, total: l.linksTotal, ...l.stats } };
  }

  close(): void {
    if (this.closed) return;
    // Adieu explicite : les autres n'attendent pas une reprise par relais.
    for (const p of this.peers.values())
      if (p.inner && p.key) {
        this.inner.send(p.inner, 'fast', ctrl(C_BYE));
        this.inner.send(p.inner, 'rel', ctrl(C_BYE));
      }
    this.closed = true;
    for (const t of [this.startTimer, this.releaseTimer]) if (t) clearTimeout(t);
    if (this.ticker) clearInterval(this.ticker);
    window.removeEventListener('pagehide', this.onUnload);
    this.leg.close();
    this.inner.close();
    this.peers.clear();
  }
}
