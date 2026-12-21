/**
 * Accès aux relais Nostr publics pour les retours (mêmes relais que le jeu en ligne, `net/relays.ts`).
 * nostr-tools (`/pool`) est chargé à la demande. Utilisé par le jeu (publication), `feedback.html`
 * (lecture en direct) et le script d'archive (lecture jusqu'à EOSE).
 */
import { NOSTR_RELAYS } from '../net/relays';
import { FEEDBACK_KIND, FEEDBACK_TAG, REACTION_KIND } from './config';
import type { SignedEvent } from './model';

type PoolMod = typeof import('nostr-tools/pool');
type Pool = InstanceType<PoolMod['SimplePool']>;

export interface PublishResult {
  ok: number;
  total: number;
  errors: string[];
}

/** Délai maximal d'une publication / d'une lecture complète (ms). */
const PUBLISH_WAIT_MS = 8000;

export class FeedbackRelayClient {
  private pool: Promise<Pool> | null = null;

  /**
   * `makePool` : fabrique du pool (le script Node fournit la sienne : le module runner de Vite qui charge
   * ce fichier est fermé après l'import, un `import()` différé y échouerait).
   */
  constructor(
    readonly urls: readonly string[] = NOSTR_RELAYS,
    private readonly makePool: () => Promise<Pool> = () => import('nostr-tools/pool').then((m) => new m.SimplePool()),
  ) {}

  private getPool(): Promise<Pool> {
    this.pool ??= this.makePool();
    return this.pool;
  }

  async publish(ev: SignedEvent): Promise<PublishResult> {
    const pool = await this.getPool();
    const res = await Promise.allSettled(pool.publish([...this.urls], ev, { maxWait: PUBLISH_WAIT_MS }));
    const errors: string[] = [];
    for (const r of res) if (r.status === 'rejected') errors.push(String(r.reason));
    return { ok: res.length - errors.length, total: this.urls.length, errors };
  }

  /**
   * Suit les retours et les « +1 » (historique puis direct). `onEose` est appelé quand les deux
   * abonnements ont fini de livrer l'historique. Renvoie la fonction d'arrêt.
   */
  subscribe(onEvent: (ev: SignedEvent) => void, onEose: () => void = () => {}): () => void {
    let stopped = false;
    const closers: (() => void)[] = [];
    void this.getPool().then((pool) => {
      if (stopped) return;
      let pending = 2;
      const eose = (): void => {
        if (--pending === 0) onEose();
      };
      for (const kind of [FEEDBACK_KIND, REACTION_KIND]) {
        const sub = pool.subscribeMany([...this.urls], { kinds: [kind], '#t': [FEEDBACK_TAG], limit: 5000 }, { onevent: (e) => onEvent(e), oneose: eose, maxWait: PUBLISH_WAIT_MS });
        closers.push(() => sub.close());
      }
    });
    return () => {
      stopped = true;
      for (const c of closers) c();
    };
  }

  /** Lit tout l'historique disponible puis ferme (script d'archive). */
  fetchAll(timeoutMs = 15_000): Promise<SignedEvent[]> {
    return new Promise((resolve) => {
      const out: SignedEvent[] = [];
      let stop: (() => void) | null = null;
      const done = (): void => {
        clearTimeout(timer);
        stop?.();
        resolve(out);
      };
      const timer = setTimeout(done, timeoutMs);
      stop = this.subscribe((e) => out.push(e), done);
    });
  }

  async close(): Promise<void> {
    if (!this.pool) return;
    (await this.pool).destroy();
  }
}
