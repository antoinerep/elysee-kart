/**
 * Transport Trystero (stratégie Nostr : relais publics redondants, sans compte ni serveur à nous).
 * Chargé à la demande (import dynamique) pour ne pas alourdir le bundle solo.
 * Canal `rel` = action Trystero (DataChannel fiable et ordonné). Canal `fast` = DataChannel pré-négocié
 * (`negotiated: true`, id FAST_CHANNEL_ID, non ordonné, maxRetransmits 0) créé des deux côtés sur le
 * `RTCPeerConnection` exposé par `room.getPeers()` ; repli automatique sur `rel` s'il n'est pas ouvert.
 * Plans B documentés (docs/ONLINE.md) : `@trystero-p2p/mqtt` ou PeerJS derrière la même interface.
 */
import { joinRoom, type Room } from 'trystero';
import { createFastChannel, iceServers, type IceSettings, type NetChannel, type NetTransport, type TransportStats } from './transport';

const APP_ID = 'elysee-kart-2026';
const noop = (): void => {};

export class TrysteroTransport implements NetTransport {
  readonly kind = 'trystero-nostr';
  selfId = '';
  onPeerJoin: (peerId: string) => void = noop;
  onPeerLeave: (peerId: string) => void = noop;
  onMessage: (peerId: string, data: ArrayBuffer, ch: NetChannel) => void = noop;
  onError: (message: string) => void = noop;
  readonly stats: TransportStats = { bytesOut: 0, bytesIn: 0, packetsOut: 0, packetsIn: 0 };
  private room: Room | null = null;
  private sendRel: ((data: ArrayBuffer, target: string | null) => void) | null = null;
  private readonly fast = new Map<string, RTCDataChannel>();

  constructor(private readonly ice: IceSettings) {}

  async join(roomId: string): Promise<void> {
    const room = joinRoom({ appId: APP_ID, rtcConfig: { iceServers: iceServers(this.ice) } }, roomId);
    this.room = room;
    const action = room.makeAction<ArrayBuffer>('m');
    this.sendRel = (data, target) => {
      void action.send(data, { target }).catch(noop);
    };
    action.onMessage((data, ctx) => {
      if (!(data instanceof ArrayBuffer)) return;
      this.stats.bytesIn += data.byteLength;
      this.stats.packetsIn++;
      this.onMessage(ctx.peerId, data, 'rel');
    });
    room.onPeerJoin(({ peerId }) => {
      this.openFast(peerId);
      this.onPeerJoin(peerId);
    });
    room.onPeerLeave(({ peerId }) => {
      this.fast.get(peerId)?.close();
      this.fast.delete(peerId);
      this.onPeerLeave(peerId);
    });
    room.onError((e) => {
      if (e.code === 'peer-connect-failed')
        this.onError('Votre réseau bloque la connexion directe. Essayez un autre réseau (partage de connexion, Wi-Fi maison) ou renseignez un serveur TURN.');
      else if (e.code === 'relay-failed') this.onError("Impossible de joindre l'hémicycle (relais injoignables) — réessayez.");
    });
    const self = await room.getSelf();
    this.selfId = self.peerId;
  }

  private openFast(peerId: string): void {
    const pc = this.room?.getPeers()[peerId]?.connection;
    if (!pc) return;
    const dc = createFastChannel(pc);
    if (!dc) return;
    dc.onmessage = (e: MessageEvent<ArrayBuffer>) => {
      if (!(e.data instanceof ArrayBuffer)) return;
      this.stats.bytesIn += e.data.byteLength;
      this.stats.packetsIn++;
      this.onMessage(peerId, e.data, 'fast');
    };
    this.fast.set(peerId, dc);
  }

  send(peer: string | null, ch: NetChannel, data: ArrayBuffer, len?: number): void {
    const buf = len === undefined || len === data.byteLength ? data : data.slice(0, len);
    if (ch === 'fast') {
      const targets = peer === null ? [...this.fast.keys()] : [peer];
      let allFast = true;
      for (const id of targets) {
        const dc = this.fast.get(id);
        if (dc && dc.readyState === 'open') {
          try {
            dc.send(buf);
            this.stats.bytesOut += buf.byteLength;
            this.stats.packetsOut++;
            continue;
          } catch {
            /* repli */
          }
        }
        allFast = false;
        this.relSend(buf, id);
      }
      if (peer === null && allFast && targets.length === 0) this.relSend(buf, null);
      return;
    }
    this.relSend(buf, peer);
  }

  private relSend(buf: ArrayBuffer, peer: string | null): void {
    this.sendRel?.(buf, peer);
    this.stats.bytesOut += buf.byteLength;
    this.stats.packetsOut++;
  }

  fastOpen(peer: string): boolean {
    return this.fast.get(peer)?.readyState === 'open';
  }

  close(): void {
    for (const dc of this.fast.values()) dc.close();
    this.fast.clear();
    void this.room?.leave();
    this.room = null;
  }
}
