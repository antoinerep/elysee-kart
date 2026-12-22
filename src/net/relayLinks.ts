/**
 * Liaisons WebSocket du relais de secours : un broker MQTT 3.1.1 (client minimal, QoS 0) ou un relais Nostr
 * (événements éphémères). Chacune transporte des trames opaques, déjà chiffrées et signées (`relayCrypto.ts`).
 * Reconnexion automatique avec attente croissante jusqu'à `close()`.
 */
import { NET_RELAY_FRAME_MAX, NET_RELAY_GAP_MS, NET_RELAY_GAP_NOSTR_MS } from '../physics/tuning';
import type { Bytes } from './relayCrypto';
import type { RelayEndpoint } from './relays';

export interface RelayLink {
  readonly name: string;
  readonly kind: 'mqtt' | 'nostr';
  /** Écart minimal entre deux trames (ms). */
  readonly gapMs: number;
  readonly isOpen: boolean;
  open(subTopic: string, pubTopic: string): void;
  publish(frame: Bytes): void;
  close(): void;
  onFrame: (frame: Bytes) => void;
  onState: (open: boolean) => void;
}

const noop = (): void => {};
const RETRY_MIN_MS = 1000;
const RETRY_MAX_MS = 30_000;
const CONNECT_TIMEOUT_MS = 6000;
/** Au-delà, la connexion n'écoule plus : on jette plutôt que d'empiler du retard. */
const BUFFERED_MAX = 48_000;

abstract class WsLink implements RelayLink {
  abstract readonly kind: 'mqtt' | 'nostr';
  abstract readonly gapMs: number;
  onFrame: (frame: Bytes) => void = noop;
  onState: (open: boolean) => void = noop;
  protected ws: WebSocket | null = null;
  protected sub = '';
  protected pub = '';
  private ready = false;
  private wanted = false;
  private retry = RETRY_MIN_MS;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private openTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(protected readonly ep: RelayEndpoint) {}

  get name(): string {
    return this.ep.name;
  }
  get isOpen(): boolean {
    return this.ready;
  }

  protected abstract protocols(): string[];
  protected abstract hello(ws: WebSocket): void;
  protected abstract receive(data: unknown): void;
  protected stopped(): void {}

  open(subTopic: string, pubTopic: string): void {
    this.sub = subTopic;
    this.pub = pubTopic;
    if (this.wanted) return;
    this.wanted = true;
    this.retry = RETRY_MIN_MS;
    this.connect();
  }

  private connect(): void {
    this.retryTimer = null;
    if (!this.wanted) return;
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.ep.url, this.protocols());
    } catch {
      this.again();
      return;
    }
    this.ws = ws;
    ws.binaryType = 'arraybuffer';
    this.openTimer = setTimeout(() => {
      if (this.ws === ws) this.down();
    }, CONNECT_TIMEOUT_MS);
    ws.onopen = () => {
      if (this.ws === ws) this.hello(ws);
    };
    ws.onmessage = (e: MessageEvent<unknown>) => {
      if (this.ws === ws) this.receive(e.data);
    };
    ws.onclose = () => {
      if (this.ws === ws) this.down();
    };
  }

  /** L'abonnement est confirmé : la liaison est utilisable. */
  protected up(): void {
    if (this.ready || !this.wanted) return;
    if (this.openTimer) clearTimeout(this.openTimer);
    this.ready = true;
    this.retry = RETRY_MIN_MS;
    this.onState(true);
  }

  /** Ferme la connexion courante (perdue ou invalide) et programme la suivante. */
  protected down(): void {
    const was = this.ready;
    this.release();
    if (was) this.onState(false);
    this.again();
  }

  private again(): void {
    if (!this.wanted || this.retryTimer) return;
    this.retryTimer = setTimeout(() => this.connect(), this.retry * (0.8 + Math.random() * 0.4));
    this.retry = Math.min(RETRY_MAX_MS, this.retry * 2);
  }

  private release(): void {
    if (this.openTimer) clearTimeout(this.openTimer);
    this.openTimer = null;
    this.ready = false;
    const ws = this.ws;
    this.ws = null;
    this.stopped();
    if (ws && ws.readyState <= 1) ws.close();
  }

  protected canSend(): boolean {
    return this.ready && !!this.ws && this.ws.readyState === 1 && this.ws.bufferedAmount < BUFFERED_MAX;
  }

  abstract publish(frame: Bytes): void;

  close(): void {
    this.wanted = false;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.release();
  }
}

/* ───────────────────────── MQTT 3.1.1 ───────────────────────── */

const KEEPALIVE_S = 30;
const enc = new TextEncoder();
const dec = new TextDecoder();

function mqttString(s: string): number[] {
  const b = enc.encode(s);
  return [b.length >> 8, b.length & 255, ...b];
}

export function mqttPacket(type: number, body: Uint8Array | number[]): Bytes {
  const len: number[] = [];
  let n = body.length;
  do {
    const d = n % 128;
    n = Math.floor(n / 128);
    len.push(n > 0 ? d | 128 : d);
  } while (n > 0);
  const out = new Uint8Array(1 + len.length + body.length);
  out[0] = type;
  out.set(len, 1);
  out.set(body, 1 + len.length);
  return out;
}

/** Découpe un flux d'octets en paquets MQTT ; lève une erreur si un paquet dépasse la taille permise. */
export class MqttParser {
  private buf: Bytes = new Uint8Array(0);

  push(chunk: Bytes, on: (type: number, body: Bytes) => void): void {
    if (this.buf.length === 0) this.buf = chunk;
    else {
      const j = new Uint8Array(this.buf.length + chunk.length);
      j.set(this.buf);
      j.set(chunk, this.buf.length);
      this.buf = j;
    }
    for (;;) {
      let len = 0;
      let i = 1;
      let mul = 1;
      for (; ; i++, mul *= 128) {
        if (i > 4) throw new Error('longueur MQTT invalide');
        if (i >= this.buf.length) return;
        len += (this.buf[i] & 127) * mul;
        if ((this.buf[i] & 128) === 0) break;
      }
      i++;
      if (len > NET_RELAY_FRAME_MAX + 256) throw new Error('paquet MQTT trop gros');
      if (this.buf.length < i + len) return;
      const type = this.buf[0];
      const body = this.buf.slice(i, i + len);
      this.buf = this.buf.slice(i + len);
      on(type, body);
    }
  }
}

export class MqttLink extends WsLink {
  readonly kind = 'mqtt' as const;
  readonly gapMs = NET_RELAY_GAP_MS;
  private parser = new MqttParser();
  private pinger: ReturnType<typeof setInterval> | null = null;
  private pongDue = false;

  protected protocols(): string[] {
    return ['mqtt'];
  }

  protected hello(ws: WebSocket): void {
    this.parser = new MqttParser();
    this.pongDue = false;
    const { username, password } = this.ep;
    const flags = 2 | (username ? 128 : 0) | (password ? 64 : 0);
    const id = `ek${Array.from(crypto.getRandomValues(new Uint8Array(8)), (v) => v.toString(16).padStart(2, '0')).join('')}`;
    ws.send(
      mqttPacket(0x10, [...mqttString('MQTT'), 4, flags, 0, KEEPALIVE_S, ...mqttString(id), ...(username ? mqttString(username) : []), ...(password ? mqttString(password) : [])]),
    );
    this.pinger = setInterval(() => {
      if (this.pongDue) return this.down();
      if (this.ws?.readyState !== 1) return;
      this.pongDue = true;
      this.ws.send(mqttPacket(0xc0, []));
    }, KEEPALIVE_S * 600);
  }

  protected receive(data: unknown): void {
    if (!(data instanceof ArrayBuffer)) return;
    try {
      this.parser.push(new Uint8Array(data), (t, b) => this.packet(t, b));
    } catch {
      this.down();
    }
  }

  private packet(type: number, b: Bytes): void {
    switch (type >> 4) {
      case 2: // CONNACK
        if (b.length < 2 || b[1] !== 0) this.down();
        else this.ws?.send(mqttPacket(0x82, [0, 1, ...mqttString(this.sub), 0]));
        return;
      case 9: // SUBACK
        if (b.length < 3 || b[2] === 0x80) this.down();
        else this.up();
        return;
      case 3: {
        // PUBLISH (QoS 0 : pas d'identifiant de paquet)
        if (b.length < 2 || (type & 6) !== 0) return;
        const n = (b[0] << 8) | b[1];
        if (b.length < 2 + n || dec.decode(b.subarray(2, 2 + n)) !== this.sub) return;
        this.onFrame(b.slice(2 + n));
        return;
      }
      case 13:
        this.pongDue = false;
        return;
      default:
    }
  }

  publish(frame: Bytes): void {
    if (!this.canSend()) return;
    const t = mqttString(this.pub);
    const body = new Uint8Array(t.length + frame.length);
    body.set(t);
    body.set(frame, t.length);
    this.ws?.send(mqttPacket(0x30, body));
  }

  protected override stopped(): void {
    if (this.pinger) clearInterval(this.pinger);
    this.pinger = null;
  }
}

/* ───────────────────────── Nostr (dernier recours) ───────────────────────── */

/** Événement éphémère (20000–29999) : relayé aux abonnés, non conservé (NIP-01). */
const NOSTR_KIND = 21_742;

type Signer = (content: string, topic: string) => unknown;

/** Clé jetable, sans rapport avec un compte ; nostr-tools n'est chargé que si ce recours sert. */
async function loadSigner(): Promise<Signer> {
  const { finalizeEvent, generateSecretKey } = await import('nostr-tools/pure');
  const sk = generateSecretKey();
  return (content, topic) => finalizeEvent({ kind: NOSTR_KIND, created_at: Math.floor(Date.now() / 1000), tags: [['t', topic]], content }, sk);
}

let signer: Promise<Signer> | null = null;

function toBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x2000) s += String.fromCharCode(...b.subarray(i, i + 0x2000));
  return btoa(s);
}

export class NostrLink extends WsLink {
  readonly kind = 'nostr' as const;
  readonly gapMs = NET_RELAY_GAP_NOSTR_MS;

  protected protocols(): string[] {
    return [];
  }

  protected hello(ws: WebSocket): void {
    ws.send(JSON.stringify(['REQ', 'ek', { kinds: [NOSTR_KIND], '#t': [this.sub] }]));
  }

  protected receive(data: unknown): void {
    if (typeof data !== 'string' || data.length > NET_RELAY_FRAME_MAX * 2) return;
    try {
      const m = JSON.parse(data) as unknown[];
      if (!Array.isArray(m)) return;
      if (m[0] === 'EOSE') this.up();
      else if (m[0] === 'CLOSED') this.down();
      else if (m[0] === 'EVENT') {
        const content = (m[2] as { content?: unknown } | undefined)?.content;
        if (typeof content !== 'string') return;
        const raw = atob(content);
        const out = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
        this.onFrame(out);
      }
    } catch {
      /* message étranger : ignoré */
    }
  }

  publish(frame: Bytes): void {
    if (!this.canSend()) return;
    signer ??= loadSigner();
    void signer.then((sign) => {
      if (this.canSend()) this.ws?.send(JSON.stringify(['EVENT', sign(toBase64(frame), this.pub)]));
    });
  }
}

export function createRelayLink(ep: RelayEndpoint): RelayLink {
  return ep.kind === 'mqtt' ? new MqttLink(ep) : new NostrLink(ep);
}
