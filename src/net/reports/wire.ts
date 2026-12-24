/** Lecture et publication sur des relais Nostr (NIP-01), sans bibliothèque : le strict nécessaire, pour un worker ou Node. */
import type { SignedEvent } from '../../feedback/event';

type SocketClass = new (url: string) => WebSocket;
const MESSAGE_MAX = 8000;
const EVENTS_MAX = 6000;

/** Une connexion : `open` écrit, `message` renvoie vrai quand la réponse est complète. Vrai si elle l'a été à temps. */
function talk(url: string, ms: number, first: string, message: (m: unknown[]) => boolean, Socket: SocketClass): Promise<boolean> {
  return new Promise((resolve) => {
    let ws: WebSocket;
    const end = (ok: boolean): void => {
      clearTimeout(timer);
      resolve(ok);
      try {
        ws?.close();
      } catch {
        /* jamais ouverte */
      }
    };
    const timer = setTimeout(() => end(false), ms);
    try {
      ws = new Socket(url);
    } catch {
      return end(false);
    }
    ws.onopen = () => ws.send(first);
    ws.onerror = ws.onclose = () => end(false);
    ws.onmessage = (e: MessageEvent) => {
      if (typeof e.data !== 'string' || e.data.length > MESSAGE_MAX) return;
      try {
        const m = JSON.parse(e.data) as unknown;
        if (Array.isArray(m) && message(m)) end(true);
      } catch {
        /* message illisible */
      }
    };
  });
}

/** Événements connus des relais ; `answered` : nombre de relais qui ont répondu jusqu'au bout. */
export async function readRelays(urls: readonly string[], filter: Record<string, unknown>, ms: number, Socket: SocketClass = WebSocket): Promise<{ answered: number; events: unknown[] }> {
  const events: unknown[] = [];
  const done = await Promise.all(
    urls.map((u) =>
      talk(u, ms, JSON.stringify(['REQ', 'r', filter]), (m) => {
        if (m[0] === 'EVENT' && events.length < EVENTS_MAX) events.push(m[2]);
        return m[0] === 'EOSE';
      }, Socket),
    ),
  );
  return { answered: done.filter(Boolean).length, events };
}

/** Nombre de relais qui ont accepté l'événement. */
export async function publishTo(urls: readonly string[], ev: SignedEvent, ms: number, Socket: SocketClass = WebSocket): Promise<number> {
  let ok = 0;
  await Promise.all(
    urls.map((u) =>
      talk(u, ms, JSON.stringify(['EVENT', ev]), (m) => {
        if (m[0] !== 'OK' || m[1] !== ev.id) return false;
        if (m[2] === true) ok++;
        return true;
      }, Socket),
    ),
  );
  return ok;
}
