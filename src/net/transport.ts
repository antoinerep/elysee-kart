/**
 * Transports réseau (DESIGN §12.2.1) derrière une interface unique `NetTransport` :
 *  - `TrysteroTransport` (net/trysteroTransport.ts) : signalisation via relais Nostr publics, WebRTC ;
 *  - `LoopbackTransport` : BroadcastChannel entre onglets du même navigateur (tests e2e, sans Internet) ;
 *  - `LoopbackRtcTransport` : vrai WebRTC (canaux `rel` + `fast` pré-négociés) signalé par BroadcastChannel —
 *    valide le canal non fiable sans Internet (`?net=loopback-rtc`).
 * Deux canaux par pair : `rel` (fiable, ordonné) et `fast` (non ordonné, maxRetransmits 0 ; repli sur `rel`).
 */
import { NET_BACKLOG_MAX } from '../physics/tuning';
import type { TurnConfig } from './turn';
import { RELAY_ENDPOINTS, type RelayEndpoint } from './relays';

export type NetChannel = 'rel' | 'fast';

export interface NetTransport {
  readonly kind: string;
  /** Id de ce pair (connu après `join`). */
  readonly selfId: string;
  join(roomId: string): Promise<void>;
  onPeerJoin: (peerId: string) => void;
  onPeerLeave: (peerId: string) => void;
  onMessage: (peerId: string, data: ArrayBuffer, ch: NetChannel) => void;
  /** Erreur de connectivité lisible (ex. TURN nécessaire). */
  onError: (message: string) => void;
  /** Journal de diagnostic (relais, pairs, canaux) — affiché dans le salon et `window.__game.net.log`. */
  onLog: (line: string) => void;
  /** État de la signalisation (relais ouverts / total, stratégies actives). */
  diag(): TransportDiag;
  /** Envoie `data[0..len)` à `peer` (null = tous). */
  send(peer: string | null, ch: NetChannel, data: ArrayBuffer, len?: number): void;
  /** Le canal non fiable est-il ouvert vers ce pair ? (sinon `fast` passe par `rel`). */
  fastOpen(peer: string): boolean;
  close(): void;
  readonly stats: TransportStats;
  /** Chemin suivi vers ce pair (absent = direct). */
  path?(peer: string): PeerPath;
  /** Pair relayé : écart entre deux envois (ms) ; 0 = liaison directe. */
  relayGap?(peer: string): number;
  /** Des paquets `fast` viennent d'être abandonnés vers ce pair, faute de place dans le tampon d'envoi. */
  clogged?(peer: string): boolean;
  /** Silence toléré avant de considérer le pair parti (s). */
  timeout?(peer: string): number;
  /**
   * Pair muet : sa liaison tient-elle encore (page figée), ou est-ce ce poste-ci qui est hors réseau ? Faux = il est
   * parti. Absent = inconnu, traité comme un départ.
   */
  alive?(peer: string): boolean;
  /** Invité : la session a reconnu l'hôte. */
  setHost?(peer: string): void;
  /** L'hôte est parti, ce poste prend sa suite : il écoute désormais les arrivées, sous le même code. */
  becomeHost?(): void;
  /** Le chemin vers ce pair a changé en cours de session (relais ↔ direct). */
  onPath?: (peer: string) => void;
}

export type PeerPath = 'direct' | 'turn' | 'relay';

export interface TransportDiag {
  /** Stratégies de signalisation actives (`nostr`, `mqtt`, `loopback`…). */
  strategies: string[];
  relaysOpen: number;
  relaysTotal: number;
  /** Relais TURN : 'off' (non configuré), 'ready' (secours prêt), 'active', 'manuel'. */
  turn?: string;
  /** Relais de secours : état, service utilisé, compteurs de trames. */
  relay?: { state: string; link: string; open: number; total: number } & Record<string, unknown>;
}

export interface TransportStats {
  bytesOut: number;
  bytesIn: number;
  packetsOut: number;
  packetsIn: number;
}

export interface IceSettings {
  /** STUN publics par défaut ; TURN optionnel (vide = aucun). */
  turnUrl: string;
  turnUser: string;
  turnCredential: string;
}

export const DEFAULT_STUN: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
export const ICE_STORAGE_KEY = 'elysee-kart.net.ice';

export function loadIceSettings(): IceSettings {
  try {
    const raw = localStorage.getItem(ICE_STORAGE_KEY);
    if (raw) {
      const v = JSON.parse(raw) as Partial<IceSettings>;
      return { turnUrl: v.turnUrl ?? '', turnUser: v.turnUser ?? '', turnCredential: v.turnCredential ?? '' };
    }
  } catch {
    /* stockage indisponible */
  }
  return { turnUrl: '', turnUser: '', turnCredential: '' };
}

export function saveIceSettings(s: IceSettings): void {
  try {
    localStorage.setItem(ICE_STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export function iceServers(s: IceSettings): RTCIceServer[] {
  const out = DEFAULT_STUN.slice();
  if (s.turnUrl.trim()) out.push({ urls: s.turnUrl.trim(), username: s.turnUser || undefined, credential: s.turnCredential || undefined });
  return out;
}

/** Durée (ms) pendant laquelle un abandon compte comme une saturation. */
const CLOG_MS = 1000;

/**
 * Tampons d'envoi des canaux `fast` : un paquet d'état périmé ne vaut rien, on l'abandonne plutôt que d'allonger la file
 * (sur un Wi-Fi saturé, elle ajouterait sa durée à la latence de tous les paquets suivants).
 */
export class Backlog {
  dropped = 0;
  private readonly at = new Map<string, number>();

  /** Vrai = ne pas envoyer. */
  full(peer: string, dc: Pick<RTCDataChannel, 'bufferedAmount'>): boolean {
    if (dc.bufferedAmount <= NET_BACKLOG_MAX) return false;
    this.dropped++;
    this.at.set(peer, performance.now());
    return true;
  }

  clogged(peer: string): boolean {
    return performance.now() - (this.at.get(peer) ?? -Infinity) < CLOG_MS;
  }
}

/** Id du canal `fast` pré-négocié (élevé pour ne pas croiser les ids auto-assignés). */
export const FAST_CHANNEL_ID = 42;

/** Crée le canal non fiable pré-négocié sur une connexion existante (null si impossible). */
export function createFastChannel(pc: RTCPeerConnection): RTCDataChannel | null {
  try {
    const dc = pc.createDataChannel('fast', { negotiated: true, id: FAST_CHANNEL_ID, ordered: false, maxRetransmits: 0 });
    dc.binaryType = 'arraybuffer';
    return dc;
  } catch {
    return null;
  }
}

function randomId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function toBuffer(data: ArrayBuffer, len?: number): ArrayBuffer {
  return len === undefined || len === data.byteLength ? data : data.slice(0, len);
}

const noop = (): void => {};

/* ───────────────────────── Loopback (BroadcastChannel) ───────────────────────── */

interface LoopMsg {
  k: 'hello' | 'here' | 'bye' | 'msg';
  from: string;
  to: string | null;
  ch?: NetChannel;
  data?: ArrayBuffer;
}

/**
 * Transport de test : tous les onglets du même navigateur qui ouvrent la même room se voient.
 * Option : latence simulée (`lagMs`) et perte sur `fast` (`loss` 0..1).
 */
export class LoopbackTransport implements NetTransport {
  readonly kind: string = 'loopback';
  selfId = randomId();
  onPeerJoin: (peerId: string) => void = noop;
  onPeerLeave: (peerId: string) => void = noop;
  onMessage: (peerId: string, data: ArrayBuffer, ch: NetChannel) => void = noop;
  onError: (message: string) => void = noop;
  onLog: (line: string) => void = noop;
  readonly stats: TransportStats = { bytesOut: 0, bytesIn: 0, packetsOut: 0, packetsIn: 0 };
  private bc: BroadcastChannel | null = null;
  private readonly peers = new Set<string>();

  diag(): TransportDiag {
    return { strategies: [this.kind], relaysOpen: this.bc ? 1 : 0, relaysTotal: 1 };
  }

  constructor(private readonly lagMs = 0, private readonly loss = 0) {}

  join(roomId: string): Promise<void> {
    this.bc = new BroadcastChannel(`ek-loop/${roomId}`);
    this.bc.onmessage = (ev: MessageEvent<LoopMsg>) => this.receive(ev.data);
    this.post({ k: 'hello', from: this.selfId, to: null });
    window.addEventListener('pagehide', this.onUnload);
    return Promise.resolve();
  }

  private readonly onUnload = (): void => this.close();

  private post(m: LoopMsg): void {
    this.bc?.postMessage(m);
  }

  private receive(m: LoopMsg): void {
    if (m.from === this.selfId || (m.to !== null && m.to !== this.selfId)) return;
    if (m.k === 'hello' || m.k === 'here') {
      if (m.k === 'hello') this.post({ k: 'here', from: this.selfId, to: m.from });
      if (!this.peers.has(m.from)) {
        this.peers.add(m.from);
        this.onPeerJoin(m.from);
      }
    } else if (m.k === 'bye') {
      if (this.peers.delete(m.from)) this.onPeerLeave(m.from);
    } else if (m.k === 'msg' && m.data && m.ch) {
      if (!this.peers.has(m.from)) {
        this.peers.add(m.from);
        this.onPeerJoin(m.from);
      }
      const data = m.data;
      const ch = m.ch;
      const deliver = (): void => {
        this.stats.bytesIn += data.byteLength;
        this.stats.packetsIn++;
        this.onMessage(m.from, data, ch);
      };
      if (this.lagMs > 0) setTimeout(deliver, this.lagMs);
      else deliver();
    }
  }

  send(peer: string | null, ch: NetChannel, data: ArrayBuffer, len?: number): void {
    if (!this.bc) return;
    if (ch === 'fast' && this.loss > 0 && Math.random() < this.loss) return;
    const buf = toBuffer(data, len);
    const n = peer === null ? this.peers.size : 1;
    this.stats.bytesOut += buf.byteLength * n;
    this.stats.packetsOut += n;
    this.post({ k: 'msg', from: this.selfId, to: peer, ch, data: buf });
  }

  fastOpen(): boolean {
    return true;
  }

  alive(peer: string): boolean {
    return this.peers.has(peer);
  }

  close(): void {
    if (!this.bc) return;
    this.post({ k: 'bye', from: this.selfId, to: null });
    this.bc.close();
    this.bc = null;
    this.peers.clear();
    window.removeEventListener('pagehide', this.onUnload);
  }
}

/* ───────────────────────── Loopback WebRTC ───────────────────────── */

interface RtcSignal {
  k: 'hello' | 'here' | 'bye' | 'sdp' | 'ice';
  from: string;
  to: string | null;
  sdp?: RTCSessionDescriptionInit;
  ice?: RTCIceCandidateInit;
}

interface RtcPeer {
  pc: RTCPeerConnection;
  rel: RTCDataChannel;
  fast: RTCDataChannel | null;
  open: boolean;
}

/**
 * Vrai WebRTC entre onglets (ICE en local, sans STUN) : la signalisation passe par BroadcastChannel.
 * Les canaux `rel` (id 0) et `fast` (FAST_CHANNEL_ID) sont pré-négociés comme avec Trystero.
 */
export class LoopbackRtcTransport implements NetTransport {
  readonly kind = 'loopback-rtc';
  selfId = randomId();
  onPeerJoin: (peerId: string) => void = noop;
  onPeerLeave: (peerId: string) => void = noop;
  onMessage: (peerId: string, data: ArrayBuffer, ch: NetChannel) => void = noop;
  onError: (message: string) => void = noop;
  onLog: (line: string) => void = noop;
  readonly stats: TransportStats = { bytesOut: 0, bytesIn: 0, packetsOut: 0, packetsIn: 0 };
  private bc: BroadcastChannel | null = null;
  private readonly peers = new Map<string, RtcPeer>();
  private readonly backlog = new Backlog();

  clogged(peer: string): boolean {
    return this.backlog.clogged(peer);
  }

  diag(): TransportDiag {
    return { strategies: [this.kind], relaysOpen: this.bc ? 1 : 0, relaysTotal: 1 };
  }

  join(roomId: string): Promise<void> {
    this.bc = new BroadcastChannel(`ek-rtc/${roomId}`);
    this.bc.onmessage = (ev: MessageEvent<RtcSignal>) => void this.signal(ev.data);
    this.post({ k: 'hello', from: this.selfId, to: null });
    return Promise.resolve();
  }

  private post(m: RtcSignal): void {
    this.bc?.postMessage(m);
  }

  private makePeer(id: string): RtcPeer {
    const pc = new RTCPeerConnection({ iceServers: [] });
    const rel = pc.createDataChannel('rel', { negotiated: true, id: 0 });
    rel.binaryType = 'arraybuffer';
    const fast = createFastChannel(pc);
    const p: RtcPeer = { pc, rel, fast, open: false };
    pc.onicecandidate = (e) => {
      if (e.candidate) this.post({ k: 'ice', from: this.selfId, to: id, ice: e.candidate.toJSON() });
    };
    rel.onopen = () => {
      p.open = true;
      this.onPeerJoin(id);
    };
    rel.onclose = () => this.drop(id);
    rel.onmessage = (e: MessageEvent<ArrayBuffer>) => this.deliver(id, e.data, 'rel');
    if (fast) fast.onmessage = (e: MessageEvent<ArrayBuffer>) => this.deliver(id, e.data, 'fast');
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') this.onError('Connexion directe impossible (TURN nécessaire ?)');
    };
    this.peers.set(id, p);
    return p;
  }

  private deliver(id: string, data: ArrayBuffer, ch: NetChannel): void {
    this.stats.bytesIn += data.byteLength;
    this.stats.packetsIn++;
    this.onMessage(id, data, ch);
  }

  private drop(id: string): void {
    const p = this.peers.get(id);
    if (!p) return;
    this.peers.delete(id);
    p.pc.close();
    if (p.open) this.onPeerLeave(id);
  }

  private async signal(m: RtcSignal): Promise<void> {
    if (m.from === this.selfId || (m.to !== null && m.to !== this.selfId)) return;
    if (m.k === 'hello') {
      this.post({ k: 'here', from: this.selfId, to: m.from });
    } else if (m.k === 'here') {
      // le pair qui reçoit « here » fait l'offre
      if (this.peers.has(m.from)) return;
      const p = this.makePeer(m.from);
      const offer = await p.pc.createOffer();
      await p.pc.setLocalDescription(offer);
      this.post({ k: 'sdp', from: this.selfId, to: m.from, sdp: offer });
    } else if (m.k === 'sdp' && m.sdp) {
      const p = this.peers.get(m.from) ?? this.makePeer(m.from);
      await p.pc.setRemoteDescription(m.sdp);
      if (m.sdp.type === 'offer') {
        const ans = await p.pc.createAnswer();
        await p.pc.setLocalDescription(ans);
        this.post({ k: 'sdp', from: this.selfId, to: m.from, sdp: ans });
      }
    } else if (m.k === 'ice' && m.ice) {
      const p = this.peers.get(m.from);
      if (p) await p.pc.addIceCandidate(m.ice).catch(noop);
    } else if (m.k === 'bye') this.drop(m.from);
  }

  send(peer: string | null, ch: NetChannel, data: ArrayBuffer, len?: number): void {
    const buf = toBuffer(data, len);
    if (peer === null) {
      for (const id of this.peers.keys()) this.sendTo(id, ch, buf);
    } else this.sendTo(peer, ch, buf);
  }

  private sendTo(id: string, ch: NetChannel, buf: ArrayBuffer): void {
    const p = this.peers.get(id);
    if (!p || !p.open) return;
    const dc = ch === 'fast' && p.fast && p.fast.readyState === 'open' ? p.fast : p.rel;
    if (dc.readyState !== 'open' || (dc === p.fast && this.backlog.full(id, dc))) return;
    try {
      dc.send(buf);
      this.stats.bytesOut += buf.byteLength;
      this.stats.packetsOut++;
    } catch {
      /* tampon plein : paquet perdu */
    }
  }

  fastOpen(peer: string): boolean {
    return this.peers.get(peer)?.fast?.readyState === 'open';
  }

  alive(peer: string): boolean {
    return this.peers.get(peer)?.pc.connectionState === 'connected';
  }

  close(): void {
    this.post({ k: 'bye', from: this.selfId, to: null });
    for (const id of [...this.peers.keys()]) this.drop(id);
    this.bc?.close();
    this.bc = null;
  }
}

/** Transport sans liaison directe possible (tests du relais sans Internet : `?net=relay-local`). */
export class NullTransport implements NetTransport {
  readonly kind = 'none';
  selfId = randomId();
  onPeerJoin: (peerId: string) => void = noop;
  onPeerLeave: (peerId: string) => void = noop;
  onMessage: (peerId: string, data: ArrayBuffer, ch: NetChannel) => void = noop;
  onError: (message: string) => void = noop;
  onLog: (line: string) => void = noop;
  readonly stats: TransportStats = { bytesOut: 0, bytesIn: 0, packetsOut: 0, packetsIn: 0 };
  join(): Promise<void> {
    return Promise.resolve();
  }
  diag(): TransportDiag {
    return { strategies: [this.kind], relaysOpen: 0, relaysTotal: 0 };
  }
  send(): void {}
  fastOpen(): boolean {
    return false;
  }
  close(): void {}
}

/**
 * Services de relais de cette page. `?relay=ws://127.0.0.1:<port>[,…]` les remplace pour les tests — uniquement vers
 * ce poste : un lien d'invitation piégé ne peut pas détourner les joueurs. `?ports=443` et `?relayKind=nostr` restreignent la liste.
 */
export function relayEndpoints(search: string): RelayEndpoint[] {
  const q = new URLSearchParams(search);
  const local = (q.get('relay') ?? '').split(',').filter((u) => /^ws:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(u));
  if (local.length > 0) return local.map((url, i) => ({ kind: 'mqtt', name: `local${i + 1}`, url }));
  const ports = q.get('ports');
  const kind = q.get('relayKind');
  return RELAY_ENDPOINTS.filter((e) => (!ports || ports.split(',').includes(new URL(e.url).port || '443')) && (!kind || e.kind === kind));
}

/**
 * Fabrique selon `?net=` : `loopback`, `loopback-rtc`, `relay-local` (relais seul, tests hors ligne), `mqtt` / `nostr`
 * (une seule signalisation), `relay` (vraie signalisation, WebRTC neutralisé), sinon Trystero (Nostr + secours MQTT).
 * Hors `loopback`, le relais de secours (`HybridTransport`) prend le relais quand WebRTC n'aboutit pas.
 */
export async function createTransport(mode: string | null, ice: IceSettings, role: 'host' | 'client' = 'client', turn: TurnConfig | null = null): Promise<NetTransport> {
  const params = new URLSearchParams(location.search);
  if (mode === 'loopback') return new LoopbackTransport(Number(params.get('lag') ?? 0) || 0, Number(params.get('loss') ?? 0) || 0);
  if (mode === 'loopback-rtc' && !params.has('relay')) return new LoopbackRtcTransport();
  const { HybridTransport } = await import('./hybridTransport');
  const ends = relayEndpoints(location.search);
  if (mode === 'loopback-rtc') return new HybridTransport(new LoopbackRtcTransport(), role, ends);
  if (mode === 'relay-local') return new HybridTransport(new NullTransport(), role, ends);
  const mod = await import('./trysteroTransport');
  const inner = new mod.TrysteroTransport(ice, role, mode === 'mqtt' ? 'mqtt' : mode === 'nostr' ? 'nostr' : 'auto', turn, mode === 'relay');
  return new HybridTransport(inner, role, ends, (turn !== null && turn.mode === 'fallback') || ice.turnUrl.trim() !== '');
}
