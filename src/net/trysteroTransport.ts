/**
 * Transport Trystero : signalisation par relais publics (sans compte ni serveur à nous), puis WebRTC direct.
 * Chargé à la demande (import dynamique) pour ne pas alourdir le bundle solo.
 *
 * Stratégies (« jambes ») :
 *  - `nostr` (principale) : relais Nostr explicites (`NOSTR_RELAYS`, vérifiés par smoke test) ;
 *  - `mqtt` (secours, DESIGN §12) : brokers MQTT publics (`MQTT_BROKERS`).
 * En mode `auto`, l'hôte écoute les deux dès la création (un invité en secours MQTT le trouve) ;
 * l'invité commence par Nostr et ajoute MQTT si aucun pair n'apparaît en NET_SIGNAL_TIMEOUT s,
 * puis ferme la jambe inutile dès qu'il a trouvé l'hôte.
 *
 * Canal `rel` = action Trystero (fiable, ordonnée). Attention : Trystero ≥ 0.27 livre les binaires en
 * `Uint8Array` (et non `ArrayBuffer`) — c'était la panne du mode en ligne (tous les messages ignorés).
 * Canal `fast` = DataChannel pré-négocié (`negotiated: true`, id FAST_CHANNEL_ID, non ordonné,
 * maxRetransmits 0) sur le `RTCPeerConnection` exposé par `room.getPeers()` ; repli sur `rel`.
 */
import type { Room } from 'trystero';
import { NET_SIGNAL_TIMEOUT } from '../physics/tuning';
import { MQTT_BROKERS, NOSTR_RELAYS, TRYSTERO_APP_ID } from './relays';
import { createFastChannel, iceServers, type IceSettings, type NetChannel, type NetTransport, type TransportDiag, type TransportStats } from './transport';

const noop = (): void => {};

type LegName = 'nostr' | 'mqtt';
export type TrysteroMode = 'auto' | 'nostr' | 'mqtt';

interface Leg {
  name: LegName;
  room: Room;
  relays: readonly string[];
  sockets: () => Record<string, WebSocket>;
  send: (data: ArrayBuffer, target: string | null) => void;
  selfId: string;
}

/** Normalise une charge utile Trystero (ArrayBuffer ou vue) en ArrayBuffer, sans copie si possible. */
export function toArrayBuffer(d: unknown): ArrayBuffer | null {
  if (d instanceof ArrayBuffer) return d;
  if (ArrayBuffer.isView(d)) {
    const buf = d.buffer;
    if (!(buf instanceof ArrayBuffer)) return null;
    if (d.byteOffset === 0 && d.byteLength === buf.byteLength) return buf;
    return buf.slice(d.byteOffset, d.byteOffset + d.byteLength);
  }
  return null;
}

const normUrl = (u: string): string => u.replace(/\/+$/, '');

export class TrysteroTransport implements NetTransport {
  readonly kind = 'trystero';
  selfId = '';
  onPeerJoin: (peerId: string) => void = noop;
  onPeerLeave: (peerId: string) => void = noop;
  onMessage: (peerId: string, data: ArrayBuffer, ch: NetChannel) => void = noop;
  onError: (message: string) => void = noop;
  onLog: (line: string) => void = noop;
  readonly stats: TransportStats = { bytesOut: 0, bytesIn: 0, packetsOut: 0, packetsIn: 0 };
  private readonly legs: Leg[] = [];
  private readonly peerLeg = new Map<string, Leg>();
  private readonly fast = new Map<string, RTCDataChannel>();
  private roomId = '';
  private fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  private sendFailLogged = false;

  constructor(
    private readonly ice: IceSettings,
    private readonly role: 'host' | 'client',
    private readonly mode: TrysteroMode = 'auto',
  ) {}

  get kindDetail(): string {
    return `trystero-${this.legs.map((l) => l.name).join('+') || 'none'}`;
  }

  async join(roomId: string): Promise<void> {
    this.roomId = roomId;
    const first: LegName = this.mode === 'mqtt' ? 'mqtt' : 'nostr';
    await this.addLeg(first);
    if (this.mode !== 'auto') return;
    if (this.role === 'host') {
      // L'hôte écoute aussi MQTT (sans bloquer l'ouverture du salon) pour les invités en secours.
      void this.addLeg('mqtt').catch((e: unknown) => this.onLog(`MQTT indisponible : ${String(e)}`));
    } else {
      this.fallbackTimer = setTimeout(() => {
        this.fallbackTimer = null;
        if (this.closed || this.peerLeg.size > 0) return;
        this.onLog(`Aucun pair via Nostr en ${NET_SIGNAL_TIMEOUT} s → essai via MQTT`);
        void this.addLeg('mqtt').catch((e: unknown) => this.onLog(`MQTT indisponible : ${String(e)}`));
      }, NET_SIGNAL_TIMEOUT * 1000);
    }
  }

  private async addLeg(name: LegName): Promise<void> {
    if (this.closed || this.legs.some((l) => l.name === name)) return;
    this.onLog(`Connexion aux relais ${name === 'nostr' ? 'Nostr' : 'MQTT'}…`);
    const mod = name === 'nostr' ? await import('trystero') : await import('@trystero-p2p/mqtt');
    if (this.closed) return;
    const relays = name === 'nostr' ? NOSTR_RELAYS : MQTT_BROKERS;
    const room = mod.joinRoom(
      {
        appId: TRYSTERO_APP_ID,
        // Identité éphémère : deux onglets du même navigateur restent deux joueurs distincts.
        identity: 'none',
        rtcConfig: { iceServers: iceServers(this.ice) },
        relayConfig: { urls: [...relays], warnOnRelayFailure: false },
      },
      this.roomId,
    );
    const action = room.makeAction<ArrayBuffer>('m');
    const leg: Leg = {
      name,
      room,
      relays,
      sockets: mod.getRelaySockets,
      selfId: '',
      send: (data, target) => {
        action.send(data, { target }).catch((e: unknown) => {
          if (this.sendFailLogged) return;
          this.sendFailLogged = true;
          this.onLog(`Envoi ${name} refusé : ${String(e)}`);
        });
      },
    };
    this.legs.push(leg);
    action.onMessage((data, ctx) => {
      const buf = toArrayBuffer(data);
      if (!buf) return;
      this.stats.bytesIn += buf.byteLength;
      this.stats.packetsIn++;
      this.onMessage(ctx.peerId, buf, 'rel');
    });
    room.onPeerJoin(({ peerId }) => {
      if (this.closed) return;
      this.peerLeg.set(peerId, leg);
      this.onLog(`Pair détecté via ${name} (${peerId.slice(0, 6)})`);
      this.openFast(peerId, leg);
      if (this.role === 'client') this.dropOtherLegs(leg);
      this.onPeerJoin(peerId);
    });
    room.onPeerLeave(({ peerId }) => {
      if (this.peerLeg.get(peerId) !== leg) return;
      this.peerLeg.delete(peerId);
      this.fast.get(peerId)?.close();
      this.fast.delete(peerId);
      this.onLog(`Pair parti (${peerId.slice(0, 6)})`);
      this.onPeerLeave(peerId);
    });
    room.onError((e) => {
      this.onLog(`Erreur ${name} : ${e.code}${'peerId' in e && e.peerId ? ` (${e.peerId.slice(0, 6)})` : ''}`);
      if (e.code === 'peer-connect-failed')
        this.onError('Votre réseau bloque la connexion directe. Essayez un autre réseau (partage de connexion, Wi-Fi maison) ou renseignez un serveur TURN.');
      else if (e.code === 'relay-failed' && this.legs.length <= 1) this.onError("Impossible de joindre l'hémicycle (relais injoignables) — réessayez.");
    });
    const self = await room.getSelf();
    leg.selfId = self.peerId;
    if (!this.selfId) this.selfId = self.peerId;
    this.onLog(`Salon ouvert sur ${name} (moi : ${self.peerId.slice(0, 6)})`);
  }

  /** Invité : une fois l'hôte trouvé, les autres stratégies sont fermées (évite un double raccord). */
  private dropOtherLegs(keep: Leg): void {
    if (this.fallbackTimer) clearTimeout(this.fallbackTimer);
    this.fallbackTimer = null;
    for (let i = this.legs.length - 1; i >= 0; i--) {
      const l = this.legs[i];
      if (l === keep) continue;
      this.legs.splice(i, 1);
      void l.room.leave();
      this.onLog(`Stratégie ${l.name} fermée (pair trouvé via ${keep.name})`);
    }
    if (keep.selfId) this.selfId = keep.selfId;
  }

  private openFast(peerId: string, leg: Leg): void {
    const pc = leg.room.getPeers()[peerId]?.connection;
    if (!pc) return;
    const dc = createFastChannel(pc);
    if (!dc) return;
    dc.onopen = () => this.onLog(`Canal rapide ouvert (${peerId.slice(0, 6)})`);
    dc.onmessage = (e: MessageEvent<unknown>) => {
      const buf = toArrayBuffer(e.data);
      if (!buf) return;
      this.stats.bytesIn += buf.byteLength;
      this.stats.packetsIn++;
      this.onMessage(peerId, buf, 'fast');
    };
    this.fast.set(peerId, dc);
  }

  send(peer: string | null, ch: NetChannel, data: ArrayBuffer, len?: number): void {
    const buf = len === undefined || len === data.byteLength ? data : data.slice(0, len);
    if (ch === 'fast') {
      if (peer === null) {
        for (const id of this.peerLeg.keys()) this.sendFastTo(id, buf);
      } else this.sendFastTo(peer, buf);
      return;
    }
    this.relSend(buf, peer);
  }

  private sendFastTo(id: string, buf: ArrayBuffer): void {
    const dc = this.fast.get(id);
    if (dc && dc.readyState === 'open') {
      try {
        dc.send(buf);
        this.stats.bytesOut += buf.byteLength;
        this.stats.packetsOut++;
        return;
      } catch {
        /* repli */
      }
    }
    this.relSend(buf, id);
  }

  private relSend(buf: ArrayBuffer, peer: string | null): void {
    if (peer !== null) {
      const leg = this.peerLeg.get(peer);
      if (!leg) return;
      leg.send(buf, peer);
    } else {
      // Diffusion : chaque stratégie à ses propres pairs uniquement.
      for (const leg of this.legs) {
        let any = false;
        for (const l of this.peerLeg.values()) if (l === leg) any = true;
        if (any) leg.send(buf, null);
      }
    }
    this.stats.bytesOut += buf.byteLength;
    this.stats.packetsOut++;
  }

  fastOpen(peer: string): boolean {
    return this.fast.get(peer)?.readyState === 'open';
  }

  diag(): TransportDiag {
    let open = 0;
    let total = 0;
    for (const leg of this.legs) {
      const wanted = new Set(leg.relays.map(normUrl));
      total += wanted.size;
      let sockets: Record<string, WebSocket> = {};
      try {
        sockets = leg.sockets();
      } catch {
        /* ignore */
      }
      for (const [url, ws] of Object.entries(sockets)) if (wanted.has(normUrl(url)) && ws.readyState === 1) open++;
    }
    return { strategies: this.legs.map((l) => l.name), relaysOpen: open, relaysTotal: total };
  }

  close(): void {
    this.closed = true;
    if (this.fallbackTimer) clearTimeout(this.fallbackTimer);
    this.fallbackTimer = null;
    for (const dc of this.fast.values()) dc.close();
    this.fast.clear();
    for (const leg of this.legs) void leg.room.leave();
    this.legs.length = 0;
    this.peerLeg.clear();
  }
}
