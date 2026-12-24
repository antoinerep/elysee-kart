/**
 * File d'envoi des bilans, côté jeu. Un worker n'existe qu'entre deux courses : un départ l'arrête, l'envoi reprend après
 * l'arrivée. Tout échec est silencieux.
 */
import type { SignedEvent } from '../../feedback/event';
import { NOSTR_RELAYS } from '../relays';
import { onReportChoice, reportChoice } from './choice';
import type { DeliverJob, DeliverResult } from './deliver';
import { VERSION_RE, type NetReport } from './model';

/** Seul site dont les parties sont recueillies : ni poste de développement, ni copie du jeu. */
const REPORT_HOST = 'antoinerep.github.io';
const QUEUE_MAX = 3;
const POLL_MS = 500;

export interface ReportEnv {
  search: string;
  hostname: string;
  /** Navigateur piloté par un programme. */
  automated: boolean;
  version: string;
}

/**
 * Relais où envoyer ; vide = envoi impossible ici, et la question n'est pas posée. Option de test explicite :
 * `?reports=ws://127.0.0.1:<port>`, qui ne peut viser que cette machine.
 */
export function reportRelays(e: ReportEnv): readonly string[] {
  const q = new URLSearchParams(e.search);
  const local = q.get('reports');
  if (local !== null) return /^ws:\/\/127\.0\.0\.1:\d{1,5}$/.test(local) ? [local] : [];
  if (e.hostname !== REPORT_HOST || q.has('net') || e.automated || !VERSION_RE.test(e.version)) return [];
  return NOSTR_RELAYS;
}

type Link = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror'>;

export class ReportSender {
  private readonly queue: { report: NetReport; signed: SignedEvent | null }[] = [];
  private worker: Link | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private full = false;
  /** Dernier résultat (debug, tests). */
  last: DeliverResult | '' = '';

  constructor(
    private readonly relays: readonly string[],
    private readonly tracks: readonly string[],
    /** Une course roule sur ce poste. */
    private readonly racing: () => boolean,
    private readonly spawn: () => Link = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  ) {
    onReportChoice(() => {
      if (reportChoice() !== 'yes') this.clear();
    });
  }

  get possible(): boolean {
    return this.relays.length > 0;
  }

  get pending(): number {
    return this.queue.length;
  }

  add(report: NetReport): void {
    if (!this.possible || this.full || reportChoice() !== 'yes') return;
    if (this.queue.some((x) => x.report.game === report.game)) return;
    this.queue.push({ report, signed: null });
    if (this.queue.length > QUEUE_MAX) this.queue.splice(this.worker ? 1 : 0, 1);
    this.timer ??= setInterval(() => this.update(), POLL_MS);
  }

  /** À chaque départ, puis deux fois par seconde tant qu'il reste un bilan. */
  update(): void {
    if (this.racing()) return this.stop();
    const job = this.queue[0];
    if (!job || this.worker) return;
    if (reportChoice() !== 'yes') return this.clear();
    try {
      const w = (this.worker = this.spawn());
      w.onmessage = (e: MessageEvent<{ signed?: SignedEvent; result?: DeliverResult }>) => {
        if (this.worker !== w) return;
        if (e.data.signed) job.signed = e.data.signed;
        if (e.data.result) this.done(e.data.result);
      };
      w.onerror = () => {
        if (this.worker === w) this.done('offline');
      };
      w.postMessage({ report: job.report, relays: this.relays, tracks: this.tracks, signed: job.signed } satisfies DeliverJob);
    } catch {
      this.done('offline'); // pas de worker ici : on n'envoie pas plutôt que de figer le jeu
    }
  }

  private done(r: DeliverResult): void {
    this.last = r;
    this.stop();
    this.queue.shift();
    if (r === 'full') {
      this.full = true;
      this.clear();
    }
    if (this.queue.length === 0) this.idle();
  }

  private stop(): void {
    this.worker?.terminate();
    this.worker = null;
  }

  private idle(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  private clear(): void {
    this.stop();
    this.idle();
    this.queue.length = 0;
  }
}
