/**
 * Pause commune en ligne (DESIGN §12.2.3) : une pause fige la course chez tout le monde. L'hôte arbitre (`PauseRules`) ;
 * chaque pilote de course se fige avec `FreezeClock`. Chez tous, la durée figée est la même : l'avance de l'invité
 * sur ses entrées et le retard de ses instantanés sont donc intacts à la reprise.
 */
import type { RaceContext } from '../core/types';
import { t } from '../i18n';
import { playerName } from '../i18n/wire';
import { NET_PAUSE_COUNTDOWN, NET_PAUSE_LIMIT, NET_PAUSE_MAX } from '../physics/tuning';

/** Pourquoi une pause est refusée (`busy` : il y en a déjà une). */
export type PauseRefusal = 'lights' | 'done' | 'limit' | 'busy';
/** Pourquoi la course reprend d'elle-même. */
export type ResumeReason = 'left' | 'time';

/** Textes regroupés pour la traduction. */
export const PAUSE_TEXT = {
  by: (name: string): string => t('net.pause.by', { name: playerName(name) }),
  mine: t('net.pause.mine'),
  auto: (s: number): string => t('net.pause.auto', { s }),
  resume: t('net.pause.resume'),
  waiting: (name: string): string => t('net.pause.waiting', { name: playerName(name) }),
  asking: t('net.pause.asking'),
  close: t('net.pause.close'),
  refused: {
    lights: t('net.pause.lights'),
    done: t('net.pause.done'),
    limit: t('net.pause.limit', { n: NET_PAUSE_LIMIT }),
    busy: t('net.pause.busy'),
  } satisfies Record<PauseRefusal, string>,
  resuming: t('net.pause.resuming'),
  left: (name: string): string => t('net.pause.left', { name: playerName(name) }),
  time: t('net.pause.time'),
  go: t('net.pause.go'),
  someone: t('net.pause.someone'),
} as const;

/** Ce que le menu de pause affiche en ligne. */
export interface PauseInfo {
  text: string;
  hint: string;
  resume: string;
  /** Ce poste ne peut pas reprendre. */
  locked: boolean;
}

/** Pause en cours, vue de ce poste (heures locales, ms). */
export interface PauseView {
  /** Numéro de la pause dans la course. */
  n: number;
  name: string;
  mine: boolean;
  canResume: boolean;
  /** Reprise automatique. */
  deadline: number;
  /** Fin du 3-2-1 (0 = toujours en pause). */
  goAt: number;
  reason: ResumeReason | null;
}

/** Course figée entre deux instants, et temps de course réellement écoulé. */
export class FreezeClock {
  /** Début du gel (ms ; -1 = la course roule). */
  from = -1;
  private to = Infinity;
  private total = 0;

  constructor(private readonly now: () => number) {}

  /** Fige la course (`at` : instant de la pause) ; une reprise encore attendue est abandonnée. */
  freeze(at: number): void {
    if (this.frozen) this.end(this.now());
    this.from = at;
    this.to = Infinity;
  }

  /** La course repartira à `at`. */
  release(at: number): void {
    if (this.from >= 0) this.to = at;
  }

  get frozen(): boolean {
    if (this.from >= 0 && this.now() >= this.to) this.end(this.to);
    return this.from >= 0;
  }

  /** Heure (ms) sans les pauses : délais propres à la course. */
  raceNow(): number {
    return (this.frozen ? this.from : this.now()) - this.total;
  }

  private end(at: number): void {
    this.total += Math.max(0, at - this.from);
    this.from = -1;
  }
}

/** Règles de l'hôte : qui met en pause, qui reprend, combien de fois, combien de temps. */
export class PauseRules {
  /** Poste qui a mis en pause ('' = pas de pause). */
  peer = '';
  /** Kart (id global) au nom duquel la pause est affichée. */
  by = -1;
  n = 0;
  since = 0;
  goAt = 0;
  reason: ResumeReason | null = null;
  private readonly used = new Map<string, number>();

  /** Nouvelle course. */
  reset(): void {
    this.clear();
    this.used.clear();
  }

  clear(): void {
    this.peer = '';
    this.goAt = 0;
  }

  /** Le poste `from` est revenu sous l'identifiant `to` : ses pauses restent comptées. */
  rename(from: string, to: string): void {
    const n = this.used.get(from);
    if (n === undefined) return;
    this.used.delete(from);
    this.used.set(to, n);
  }

  /** Demande du poste `peer` ; `kart` : son premier kart encore en course (-1 = aucun). `null` = accordée. */
  request(peer: string, kart: number, phase: RaceContext['phase'], now: number): PauseRefusal | null {
    this.tick(now);
    if (this.peer) return 'busy';
    if (phase === 'countdown') return 'lights';
    if (phase === 'finished' || kart < 0) return 'done';
    const used = this.used.get(peer) ?? 0;
    if (used >= NET_PAUSE_LIMIT) return 'limit';
    this.used.set(peer, used + 1);
    this.peer = peer;
    this.by = kart;
    this.n++;
    this.since = now;
    this.goAt = 0;
    this.reason = null;
    return null;
  }

  /** Reprise demandée par `peer` : lui-même s'il a mis en pause, ou l'hôte. Vrai = le 3-2-1 commence. */
  resume(peer: string, isHost: boolean, now: number): boolean {
    return (isHost || peer === this.peer) && this.go(null, now);
  }

  /** Le poste `peer` ne roule plus : sa pause ne retient personne. */
  left(peer: string, now: number): boolean {
    return peer === this.peer && this.go('left', now);
  }

  /** À appeler régulièrement : vrai si la pause a trop duré (le 3-2-1 commence). */
  tick(now: number): boolean {
    if (this.goAt > 0 && now >= this.goAt) this.clear();
    return this.peer !== '' && now - this.since >= NET_PAUSE_MAX * 1000 && this.go('time', now);
  }

  private go(reason: ResumeReason | null, now: number): boolean {
    if (!this.peer || this.goAt > 0) return false;
    this.goAt = now + NET_PAUSE_COUNTDOWN * 1000;
    this.reason = reason;
    return true;
  }
}
