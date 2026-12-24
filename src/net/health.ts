/**
 * D'où vient le lag, et qui devrait créer le salon.
 *
 * `LagMonitor` classe chaque seconde de course : l'appareil du joueur (images en retard), l'hôte (sa simulation avance
 * trop lentement, ou il l'annonce lui-même), ou le réseau (gigue, latence, envois en attente). L'indicateur ne s'affiche
 * qu'après deux secondes de gêne et s'efface après quatre bonnes. Aucune donnée ne sort du poste, à part `hostLag`,
 * message facultatif qu'un poste plus ancien ignore : le protocole ne change pas.
 */
import {
  NET_LAG_CLEAR_S,
  NET_LAG_FRAME_LATE,
  NET_LAG_FRAME_SHARE,
  NET_LAG_HOST_RATE,
  NET_LAG_JITTER,
  NET_LAG_RTT,
  NET_LAG_RTT_RELAY,
  NET_LAG_SHOW_S,
} from '../physics/tuning';

export type LagCause = '' | 'device' | 'host' | 'network';

/** Mesures d'une seconde côté réseau. */
export interface LinkSample {
  /** Latence (ms). */
  rtt: number;
  /** Gigue des instantanés (s), 0 pour l'hôte. */
  jitter: number;
  /** Avancement du temps de l'hôte ÷ temps écoulé (1 = normal), -1 = inconnu ou course en pause. */
  hostRate: number;
  /** L'hôte se dit lui-même en difficulté. */
  hostSaysSlow: boolean;
  relayed: boolean;
  /** Paquets abandonnés faute de place. */
  clogged: boolean;
}

export class LagMonitor {
  /** Cause affichée ('' = tout va bien). */
  cause: LagCause = '';
  private frames = 0;
  private late = 0;
  private candidate: LagCause = '';
  private bad = 0;
  private good = 0;

  /** À chaque image de course : durée et intervalle visé (ms). */
  frame(ms: number, budgetMs: number): void {
    this.frames++;
    if (ms > budgetMs * NET_LAG_FRAME_LATE) this.late++;
  }

  reset(): void {
    this.cause = this.candidate = '';
    this.frames = this.late = this.bad = this.good = 0;
  }

  /** Cause de la dernière seconde mesurée, sans attendre qu'elle dure. */
  get last(): LagCause {
    return this.candidate;
  }

  /** Toutes les secondes. Renvoie vrai si la cause affichée change. */
  second(l: LinkSample): boolean {
    const now = this.classify(l);
    this.frames = this.late = 0;
    const before = this.cause;
    if (now === '') {
      this.bad = 0;
      if (++this.good >= NET_LAG_CLEAR_S) this.cause = '';
    } else {
      this.good = 0;
      this.bad = now === this.candidate ? this.bad + 1 : 1;
      if (this.bad >= NET_LAG_SHOW_S) this.cause = now;
    }
    this.candidate = now;
    return this.cause !== before;
  }

  private classify(l: LinkSample): LagCause {
    // L'appareil d'abord : ses images en retard retardent aussi la lecture des paquets.
    if (this.frames > 0 && this.late / this.frames > NET_LAG_FRAME_SHARE) return 'device';
    if (l.hostSaysSlow || (l.hostRate >= 0 && l.hostRate < NET_LAG_HOST_RATE)) return 'host';
    if (l.clogged || l.rtt > (l.relayed ? NET_LAG_RTT_RELAY : NET_LAG_RTT) || (!l.relayed && l.jitter > NET_LAG_JITTER)) return 'network';
    return '';
  }
}

/** Puissance annoncée au salon : 0 = téléphone, 1 = ordinateur modeste, 2 = ordinateur rapide. */
export type DevicePower = 0 | 1 | 2;

/** Processeurs en dessous desquels un ordinateur est jugé modeste, et cadence minimale constatée en course. */
const FEW_CORES = 4;
const SLOW_RACE_FPS = 45;

/** `raceFps` : cadence de la dernière course sur cet appareil (0 = inconnue), à comparer à sa limite `fpsLimit` (0 = aucune). */
export function devicePower(mobile: boolean, cores: number | undefined, raceFps = 0, fpsLimit = 60): DevicePower {
  if (mobile) return 0;
  const slow = raceFps > 0 && raceFps < Math.min(SLOW_RACE_FPS, (fpsLimit > 0 ? fpsLimit : 60) * 0.75);
  return slow || (cores !== undefined && cores <= FEW_CORES) ? 1 : 2;
}

export function parsePower(v: unknown): DevicePower | undefined {
  return v === 0 || v === 1 || v === 2 ? v : undefined;
}

/**
 * Conseil du salon : un hôte faible et quelqu'un de mieux équipé → son nom ; un téléphone sans ordinateur → `''` ;
 * rien à dire → null.
 */
export function betterHost(players: readonly { name: string; host: boolean; power?: DevicePower }[]): string | null {
  const host = players.find((p) => p.host);
  if (host?.power === undefined || host.power === 2) return null;
  const fast = players.find((p) => !p.host && p.power === 2);
  if (fast) return fast.name;
  return host.power === 0 ? '' : null;
}
