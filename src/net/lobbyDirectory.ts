/**
 * Liste publique des salons, sans serveur (docs/research-public-lobby.md) :
 *  - `NostrDirectory` : chaque hôte publie une annonce Nostr kind 30078 (adressable, tag `d` = code,
 *    tag `t` = LOBBY_TAG, `expiration` NIP-40 à +NET_LOBBY_TTL s) signée par une clé ÉPHÉMÈRE, republiée
 *    toutes les NET_LOBBY_HEARTBEAT s ; à la fermeture, l'annonce est remplacée par une version « fermée ».
 *    Les lecteurs s'abonnent à `#t` sur les mêmes relais que Trystero et valident chaque champ.
 *    nostr-tools (`/pure` + `/pool`) est chargé à la demande.
 *  - `LoopbackDirectory` : même contrat via BroadcastChannel (tests e2e `?net=loopback`, sans Internet).
 */
import { NET_LOBBY_HEARTBEAT, NET_LOBBY_LIST_MAX, NET_LOBBY_STALE, NET_LOBBY_TTL } from '../physics/tuning';
import { LOBBY_KIND, LOBBY_TAG, mergeRoom, parseAnnouncement, sortedRooms, type AnnounceValidation, type PublicRoom, type RoomAnnouncement } from './lobbyAnnounce';
import { NOSTR_RELAYS } from './relays';

export interface LobbyDirectory {
  /** Publie le salon et le maintient (heartbeat) ; `get` est relu à chaque publication. */
  announce(get: () => RoomAnnouncement): void;
  /** Republie dès que possible (changement de joueurs / d'état), limité à 1 annonce / 10 s. */
  refresh(): void;
  /** Retire l'annonce (fermeture du salon). */
  unannounce(): void;
  /** Suit la liste ; renvoie la fonction d'arrêt. */
  watch(ok: AnnounceValidation, onList: (rooms: PublicRoom[]) => void): () => void;
  /** État lisible (relais, dernière publication). */
  status(): string;
}

const MIN_REPUBLISH_MS = 10_000;
const nowSec = (): number => Math.floor(Date.now() / 1000);

/** Squelette commun : heartbeat, limitation de débit, liste triée. */
abstract class BaseDirectory implements LobbyDirectory {
  protected get: (() => RoomAnnouncement) | null = null;
  private hb: ReturnType<typeof setInterval> | null = null;
  private pending: ReturnType<typeof setTimeout> | null = null;
  private lastPub = 0;
  protected statusText = '';

  announce(get: () => RoomAnnouncement): void {
    this.get = get;
    this.publishNow();
    if (this.hb) clearInterval(this.hb);
    this.hb = setInterval(() => this.publishNow(), NET_LOBBY_HEARTBEAT * 1000);
  }

  refresh(): void {
    if (!this.get || this.pending) return;
    const wait = Math.max(0, this.lastPub + MIN_REPUBLISH_MS - Date.now());
    this.pending = setTimeout(() => {
      this.pending = null;
      this.publishNow();
    }, wait);
  }

  private publishNow(): void {
    if (!this.get) return;
    this.lastPub = Date.now();
    this.publish(this.get(), false);
  }

  unannounce(): void {
    if (this.hb) clearInterval(this.hb);
    if (this.pending) clearTimeout(this.pending);
    this.hb = null;
    this.pending = null;
    const g = this.get;
    this.get = null;
    if (g) this.publish(g(), true);
  }

  status(): string {
    return this.statusText;
  }

  protected abstract publish(a: RoomAnnouncement, closing: boolean): void;
  abstract watch(ok: AnnounceValidation, onList: (rooms: PublicRoom[]) => void): () => void;
}

/** Tenue de la liste côté lecteur (fusion par code, fermeture par le même auteur, purge). */
class RoomList {
  readonly rooms = new Map<string, PublicRoom>();
  private readonly author = new Map<string, string>();
  constructor(
    private readonly ok: AnnounceValidation,
    private readonly onList: (rooms: PublicRoom[]) => void,
  ) {}

  ingest(content: string, createdAt: number, expiration: number | null, author: string, dTag: string): void {
    const r = parseAnnouncement(content, createdAt, expiration, nowSec(), this.ok);
    if (r && r.code === dTag) {
      const cur = this.rooms.get(r.code);
      if (cur && this.author.get(r.code) !== author && cur.at > r.at) return;
      mergeRoom(this.rooms, r);
      this.author.set(r.code, author);
    } else if (this.author.get(dTag) === author && (this.rooms.get(dTag)?.at ?? 0) <= createdAt) {
      // Annonce remplacée par son auteur par une version fermée / invalide : on retire le salon.
      this.rooms.delete(dTag);
      this.author.delete(dTag);
    } else return;
    this.emit();
  }

  emit(): void {
    this.onList(sortedRooms(this.rooms, nowSec(), NET_LOBBY_LIST_MAX));
  }
}

/* ───────────────────────── Nostr ───────────────────────── */

type Pure = typeof import('nostr-tools/pure');
type PoolMod = typeof import('nostr-tools/pool');
let nostrLibs: Promise<[Pure, PoolMod]> | null = null;
function loadNostr(): Promise<[Pure, PoolMod]> {
  nostrLibs ??= Promise.all([import('nostr-tools/pure'), import('nostr-tools/pool')]);
  return nostrLibs;
}

interface NostrEventLike {
  content: string;
  created_at: number;
  pubkey: string;
  tags: string[][];
}

function tagValue(tags: string[][], name: string): string | null {
  for (const t of tags) if (t[0] === name && typeof t[1] === 'string') return t[1];
  return null;
}

export class NostrDirectory extends BaseDirectory {
  private sk: Uint8Array | null = null;
  private pool: InstanceType<PoolMod['SimplePool']> | null = null;
  private readonly relays = [...NOSTR_RELAYS];

  constructor(private readonly log: (line: string) => void = () => {}) {
    super();
  }

  private async ready(): Promise<[Pure, InstanceType<PoolMod['SimplePool']>]> {
    const [pure, poolMod] = await loadNostr();
    this.pool ??= new poolMod.SimplePool();
    return [pure, this.pool];
  }

  protected publish(a: RoomAnnouncement, closing: boolean): void {
    void (async () => {
      const [pure, pool] = await this.ready();
      this.sk ??= pure.generateSecretKey(); // clé éphémère, propre à cet hôte et cette session
      const now = nowSec();
      const content = closing ? JSON.stringify({ v: 1, closed: true }) : JSON.stringify(a);
      const ev = pure.finalizeEvent(
        {
          kind: LOBBY_KIND,
          created_at: now,
          tags: [
            ['d', a.code],
            ['t', LOBBY_TAG],
            ['expiration', String(now + (closing ? 5 : NET_LOBBY_TTL))],
          ],
          content,
        },
        this.sk,
      );
      const res = await Promise.allSettled(pool.publish(this.relays, ev));
      const ok = res.filter((r) => r.status === 'fulfilled').length;
      this.statusText = `Annonce publique ${closing ? 'retirée' : 'publiée'} sur ${ok}/${this.relays.length} relais`;
      this.log(this.statusText);
    })().catch((e: unknown) => {
      this.statusText = `Annonce publique impossible (${String(e)})`;
      this.log(this.statusText);
    });
  }

  watch(ok: AnnounceValidation, onList: (rooms: PublicRoom[]) => void): () => void {
    const list = new RoomList(ok, onList);
    let stopped = false;
    let close: (() => void) | null = null;
    const prune = setInterval(() => list.emit(), 5000);
    this.statusText = 'Recherche des salons publics…';
    void this.ready()
      .then(([, pool]) => {
        if (stopped) return;
        const sub = pool.subscribeMany(
          this.relays,
          { kinds: [LOBBY_KIND], '#t': [LOBBY_TAG], since: nowSec() - NET_LOBBY_STALE, limit: 50 },
          {
            onevent: (ev: NostrEventLike) => {
              const d = tagValue(ev.tags, 'd');
              if (!d) return;
              const exp = tagValue(ev.tags, 'expiration');
              list.ingest(ev.content, ev.created_at, exp === null ? null : Number(exp) || 0, ev.pubkey, d);
            },
            oneose: () => {
              this.statusText = 'Liste des salons à jour';
              list.emit();
            },
          },
        );
        close = () => sub.close();
      })
      .catch((e: unknown) => {
        this.statusText = `Liste publique indisponible (${String(e)})`;
        list.emit();
      });
    return () => {
      stopped = true;
      clearInterval(prune);
      close?.();
    };
  }
}

/* ───────────────────────── Loopback (tests) ───────────────────────── */

interface LoopDirMsg {
  k: 'ann' | 'query';
  content?: string;
  at?: number;
  exp?: number;
  author?: string;
  d?: string;
}

export class LoopbackDirectory extends BaseDirectory {
  private readonly id = Math.random().toString(36).slice(2);
  private readonly bc = new BroadcastChannel('ek-lobby-dir');
  private last: LoopDirMsg | null = null;
  private readonly listeners = new Set<(m: LoopDirMsg) => void>();

  constructor() {
    super();
    this.bc.onmessage = (e: MessageEvent<LoopDirMsg>) => {
      const m = e.data;
      if (m.k === 'query' && this.last) this.bc.postMessage(this.last);
      else if (m.k === 'ann') for (const l of this.listeners) l(m);
    };
  }

  protected publish(a: RoomAnnouncement, closing: boolean): void {
    const at = nowSec();
    const m: LoopDirMsg = { k: 'ann', content: closing ? '{"v":1,"closed":true}' : JSON.stringify(a), at, exp: at + (closing ? 5 : NET_LOBBY_TTL), author: this.id, d: a.code };
    this.last = closing ? null : m;
    this.bc.postMessage(m);
    this.statusText = `Annonce publique ${closing ? 'retirée' : 'publiée'} (loopback)`;
  }

  watch(ok: AnnounceValidation, onList: (rooms: PublicRoom[]) => void): () => void {
    const list = new RoomList(ok, onList);
    const fn = (m: LoopDirMsg): void => list.ingest(m.content ?? '', m.at ?? 0, m.exp ?? null, m.author ?? '', m.d ?? '');
    this.listeners.add(fn);
    this.bc.postMessage({ k: 'query' } satisfies LoopDirMsg);
    const prune = setInterval(() => list.emit(), 2000);
    list.emit();
    return () => {
      this.listeners.delete(fn);
      clearInterval(prune);
    };
  }
}

/** Annuaire selon `?net=` (loopback en test, Nostr sinon). */
export function createDirectory(mode: string | null, log?: (line: string) => void): LobbyDirectory {
  return mode === 'loopback' || mode === 'loopback-rtc' ? new LoopbackDirectory() : new NostrDirectory(log);
}
