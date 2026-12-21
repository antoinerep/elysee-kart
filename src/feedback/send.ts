/**
 * Envoi d'un retour / d'un « +1 » : validation, limites locales, preuve de travail (worker), signature
 * avec la clé locale, publication sur les relais. Un événement signé mais non publié (aucun relais
 * joignable) est gardé pour être republié tel quel au prochain essai (pas de nouveau minage).
 */
import { finalizeEvent } from 'nostr-tools/pure';
import { FEEDBACK_POW, REACTION_POW } from './config';
import type { FeedbackIdentity } from './identity';
import { buildFeedbackTemplate, buildReactionTemplate, textFingerprint, validateText, type FeedbackContext, type FeedbackInput, type SignedEvent } from './model';
import { minePowAsync } from './pow';
import type { FeedbackRelayClient, PublishResult } from './relayClient';

export type SendPhase = 'pow' | 'publish';

const nowSec = (): number => Math.floor(Date.now() / 1000);

export class FeedbackSender {
  private pending: { ev: SignedEvent; h: string } | null = null;
  /** Dernier événement publié (debug / tests). */
  lastEvent: SignedEvent | null = null;

  constructor(
    readonly identity: FeedbackIdentity,
    readonly relays: FeedbackRelayClient,
  ) {}

  private sign(t: { kind: number; created_at: number; tags: string[][]; content: string }): SignedEvent {
    const e = finalizeEvent(t, this.identity.secretKey());
    return { id: e.id, pubkey: e.pubkey, created_at: e.created_at, kind: e.kind, tags: e.tags, content: e.content, sig: e.sig };
  }

  /** Publie un retour ; lève une Error au message lisible en cas de refus ou d'échec. */
  async send(input: FeedbackInput, ctx: FeedbackContext, onPhase: (p: SendPhase) => void = () => {}, signal?: AbortSignal): Promise<PublishResult & { event: SignedEvent }> {
    const nickErr = this.identity.setNick(input.nick);
    if (nickErr) throw new Error(nickErr);
    const textErr = validateText(input.text);
    if (textErr) throw new Error(textErr);
    const h = textFingerprint(input.text);
    let ev = this.pending && this.pending.h === h ? this.pending.ev : null;
    if (!ev) {
      const limit = this.identity.canSend(input.text, nowSec());
      if (limit) throw new Error(limit);
      onPhase('pow');
      const t = buildFeedbackTemplate({ ...input, nick: this.identity.nick }, ctx, nowSec());
      const mined = await minePowAsync(t, this.identity.pubkey || this.pubkeyAfterKey(), FEEDBACK_POW, signal);
      ev = this.sign(mined);
      this.pending = { ev, h };
    }
    onPhase('publish');
    const res = await this.relays.publish(ev);
    if (res.ok === 0) throw new Error(`Aucun relais n’a accepté le retour (${res.errors[0] ?? 'réseau indisponible'}). Réessaie plus tard : il sera renvoyé tel quel.`);
    this.identity.recordSent(input.text, ev.created_at);
    this.pending = null;
    this.lastEvent = ev;
    return { ...res, event: ev };
  }

  /** Crée la clé si besoin et renvoie la clé publique. */
  private pubkeyAfterKey(): string {
    this.identity.secretKey();
    return this.identity.pubkey;
  }

  /** « +1 » sur un retour (un seul par clé et par retour). */
  async plusOne(target: { id: string; pubkey: string }): Promise<PublishResult & { event: SignedEvent }> {
    if (this.identity.hasVoted(target.id)) throw new Error('Déjà soutenu.');
    const pk = this.identity.pubkey || this.pubkeyAfterKey();
    if (pk === target.pubkey) throw new Error('C’est ton propre retour.');
    const mined = await minePowAsync(buildReactionTemplate(target, nowSec()), pk, REACTION_POW);
    const event = this.sign(mined);
    const res = await this.relays.publish(event);
    if (res.ok === 0) throw new Error('Aucun relais joignable.');
    this.identity.recordVote(target.id);
    return { ...res, event };
  }
}
