// @ts-nocheck — module Node (le projet n'installe pas @types/node)
/** Mini relais Nostr (127.0.0.1) : un worker échappe à `routeWebSocket`, il lui faut un vrai serveur local. */
import { createRequire } from 'node:module';

const { WebSocketServer } = createRequire(import.meta.url)('ws');

export interface NostrEvent {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}
export interface MiniNostr {
  url: string;
  events: NostrEvent[];
  /** Lectures reçues. */
  reads: unknown[];
  close(): Promise<void>;
}

export async function startMiniNostr(): Promise<MiniNostr> {
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise((r) => wss.on('listening', r));
  const events: NostrEvent[] = [];
  const reads: unknown[] = [];
  wss.on('connection', (s) => {
    s.on('error', () => {});
    s.on('message', (d) => {
      const m = JSON.parse(String(d));
      if (m[0] === 'EVENT') {
        if (!events.some((e) => e.id === m[1].id)) events.push(m[1]);
        s.send(JSON.stringify(['OK', m[1].id, true, '']));
      } else if (m[0] === 'REQ') {
        reads.push(m[2]);
        for (const e of events) if (m[2].kinds.includes(e.kind) && e.tags.some((t) => t[0] === 't' && m[2]['#t'].includes(t[1]))) s.send(JSON.stringify(['EVENT', m[1], e]));
        s.send(JSON.stringify(['EOSE', m[1]]));
      }
    });
  });
  return {
    url: `ws://127.0.0.1:${wss.address().port}`,
    events,
    reads,
    close: () => new Promise((r) => {
      for (const c of wss.clients) c.terminate();
      wss.close(() => r());
    }),
  };
}
