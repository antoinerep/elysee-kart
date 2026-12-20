/**
 * Transports réseau (DESIGN §12.2.1) derrière une interface unique `NetTransport` :
 *  - `TrysteroTransport` (net/trysteroTransport.ts) : signalisation via relais Nostr publics, WebRTC ;
 *  - `LoopbackTransport` : BroadcastChannel entre onglets du même navigateur (tests e2e, sans Internet) ;
 *  - `LoopbackRtcTransport` : vrai WebRTC (canaux `rel` + `fast` pré-négociés) signalé par BroadcastChannel —
 *    valide le canal non fiable sans Internet (`?net=loopback-rtc`).
 * Deux canaux par pair : `rel` (fiable, ordonné) et `fast` (non ordonné, maxRetransmits 0 ; repli sur `rel`).
 */
import type { TurnConfig } from './turn';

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
}

export interface TransportDiag {
  /** Stratégies de signalisation actives (`nostr`, `mqtt`, `loopback`…). */
  strategies: string[];
  relaysOpen: number;
  relaysTotal: number;
  /** Relais TURN : 'off' (non configuré), 'ready' (secours prêt), 'active', 'manuel'. */
  turn?: string;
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
    if (dc.readyState !== 'open') return;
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

  close(): void {
    this.post({ k: 'bye', from: this.selfId, to: null });
    for (const id of [...this.peers.keys()]) this.drop(id);
    this.bc?.close();
    this.bc = null;
  }
}

/** Fabrique selon `?net=` : `loopback`, `loopback-rtc`, `mqtt` (MQTT seul), sinon Trystero (Nostr + secours MQTT). */
export async function createTransport(mode: string | null, ice: IceSettings, role: 'host' | 'client' = 'client', turn: TurnConfig | null = null): Promise<NetTransport> {
  if (mode === 'loopback') {
    const params = new URLSearchParams(location.search);
    return new LoopbackTransport(Number(params.get('lag') ?? 0) || 0, Number(params.get('loss') ?? 0) || 0);
  }
  if (mode === 'loopback-rtc') return new LoopbackRtcTransport();
  const mod = await import('./trysteroTransport');
  return new mod.TrysteroTransport(ice, role, mode === 'mqtt' ? 'mqtt' : mode === 'nostr' ? 'nostr' : 'auto', turn);
}
