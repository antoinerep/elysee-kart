/** Envoi d'un bilan : la version en manque-t-elle encore ? puis preuve de travail, signature et publication. */
import { minePow } from 'nostr-tools/nip13';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import type { SignedEvent } from '../../feedback/event';
import { PARTIES_PER_VERSION, REPORT_POW, parseReport, reportFilter, reportTemplate, type NetReport } from './model';
import { publishTo, readRelays } from './wire';

export interface DeliverJob {
  report: NetReport;
  relays: readonly string[];
  tracks: readonly string[];
  /** Déjà signé lors d'un essai interrompu : renvoyé tel quel, les relais n'en gardent qu'un. */
  signed: SignedEvent | null;
}
/** `full` : la version a ses parties ; `offline` : aucun relais n'a répondu, donc nombre inconnu et rien envoyé. */
export type DeliverResult = 'sent' | 'full' | 'offline';

const READ_MS = 8000;
const PUBLISH_MS = 8000;

export function signReport(r: NetReport, nowSec: number): SignedEvent {
  // Clé jetable : deux bilans du même joueur n'ont rien en commun, pas même avec ses avis.
  const key = generateSecretKey();
  const mined = minePow({ ...reportTemplate(r, nowSec), pubkey: getPublicKey(key) }, REPORT_POW, { keepCreatedAt: true });
  const e = finalizeEvent({ kind: mined.kind, created_at: mined.created_at, tags: mined.tags, content: mined.content }, key);
  return { id: e.id, pubkey: e.pubkey, created_at: e.created_at, kind: e.kind, tags: e.tags, content: e.content, sig: e.sig };
}

/** Reste-t-il de la place pour cette partie ? Une partie déjà comptée peut recevoir les bilans de ses autres joueurs. */
export function wanted(r: NetReport, events: readonly unknown[], nowSec: number, tracks: ReadonlySet<string>): boolean {
  const games = new Set<string>();
  for (const e of events) {
    const x = parseReport(e, nowSec, tracks)?.report;
    if (x?.version === r.version) games.add(x.game);
  }
  return games.size < PARTIES_PER_VERSION || games.has(r.game);
}

export async function deliver(job: DeliverJob, onSigned: (ev: SignedEvent) => void, Socket?: new (url: string) => WebSocket): Promise<DeliverResult> {
  let ev = job.signed;
  if (!ev) {
    const { answered, events } = await readRelays(job.relays, reportFilter(job.report.version), READ_MS, Socket);
    if (answered === 0) return 'offline';
    const now = Math.floor(Date.now() / 1000);
    if (!wanted(job.report, events, now, new Set(job.tracks))) return 'full';
    ev = signReport(job.report, now);
    onSigned(ev);
  }
  return (await publishTo(job.relays, ev, PUBLISH_MS, Socket)) > 0 ? 'sent' : 'offline';
}
