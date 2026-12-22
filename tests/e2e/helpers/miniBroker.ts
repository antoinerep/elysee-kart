// @ts-nocheck — module Node (le projet n'installe pas @types/node)
/** Mini broker MQTT 3.1.1 sur WebSocket (127.0.0.1) pour tester le relais sans Internet : QoS 0, sujets exacts. */
import { createRequire } from 'node:module';

interface Sock {
  on(ev: string, cb: (d: Buffer) => void): void;
  send(b: Uint8Array): void;
  terminate(): void;
}
interface Wss {
  on(ev: 'connection', cb: (s: Sock) => void): void;
  on(ev: 'listening', cb: () => void): void;
  address(): { port: number };
  close(cb?: () => void): void;
}
const ws = createRequire(import.meta.url)('ws');
const WebSocketServer = ws.WebSocketServer as new (o: { port: number; host: string; handleProtocols?: () => string }) => Wss;
/** Client WebSocket pour les tests unitaires (Node 20 n'en a pas de global). */
export const NodeWebSocket: unknown = ws.WebSocket;

export interface MiniBroker {
  url: string;
  port: number;
  /** Trames publiées, par sujet. */
  published: { topic: string; bytes: number; at: number; payload: Uint8Array }[];
  connections(): number;
  /** Coupe les connexions et refuse les suivantes (panne du service). */
  fail(): void;
  close(): Promise<void>;
}

export async function startMiniBroker(latencyMs = 0, jitterMs = 0, loss = 0): Promise<MiniBroker> {
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1', handleProtocols: () => 'mqtt' });
  await new Promise<void>((r) => wss.on('listening', r));
  const socks = new Map<Sock, Set<string>>();
  const published: MiniBroker['published'] = [];
  let down = false;
  const packet = (type: number, body: Buffer): Buffer => {
    const len: number[] = [];
    let n = body.length;
    do {
      const d = n % 128;
      n = Math.floor(n / 128);
      len.push(n > 0 ? d | 128 : d);
    } while (n > 0);
    return Buffer.concat([Buffer.from([type, ...len]), body]);
  };
  wss.on('connection', (s) => {
    if (down) return s.terminate();
    socks.set(s, new Set());
    let buf = Buffer.alloc(0);
    s.on('close', () => socks.delete(s));
    s.on('error', () => socks.delete(s));
    s.on('message', (d) => {
      buf = Buffer.concat([buf, d]);
      for (;;) {
        let len = 0;
        let i = 1;
        let mul = 1;
        for (; ; i++, mul *= 128) {
          if (i >= buf.length) return;
          len += (buf[i] & 127) * mul;
          if ((buf[i] & 128) === 0) break;
        }
        i++;
        if (buf.length < i + len) return;
        const type = buf[0] >> 4;
        const raw = buf.subarray(0, i + len);
        const body = Buffer.from(buf.subarray(i, i + len));
        buf = buf.subarray(i + len);
        if (type === 1) s.send(packet(0x20, Buffer.from([0, 0])));
        else if (type === 8) {
          const n = body.readUInt16BE(2);
          socks.get(s)?.add(body.toString('utf8', 4, 4 + n));
          s.send(packet(0x90, Buffer.from([body[0], body[1], 0])));
        } else if (type === 12) s.send(packet(0xd0, Buffer.alloc(0)));
        else if (type === 3) {
          const n = body.readUInt16BE(0);
          const topic = body.toString('utf8', 2, 2 + n);
          published.push({ topic, bytes: body.length - 2 - n, at: performance.now(), payload: body.subarray(2 + n) });
          const copy = Buffer.from(raw);
          for (const [o, subs] of socks) {
            if (!subs.has(topic) || Math.random() < loss) continue;
            const go = (): void => {
              if (socks.has(o)) o.send(copy);
            };
            if (latencyMs + jitterMs > 0) setTimeout(go, latencyMs + Math.random() * jitterMs);
            else go();
          }
        }
      }
    });
  });
  const port = wss.address().port;
  return {
    url: `ws://127.0.0.1:${port}`,
    port,
    published,
    connections: () => socks.size,
    fail() {
      down = true;
      for (const s of socks.keys()) s.terminate();
      socks.clear();
    },
    close: () =>
      new Promise((r) => {
        down = true;
        for (const s of socks.keys()) s.terminate();
        wss.close(() => r());
      }),
  };
}
