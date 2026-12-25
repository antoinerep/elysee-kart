/**
 * Suivi des records pendant UNE course (règles « qui compte ») :
 * - seuls les humains LOCAUX listés dans `humans` comptent (écran partagé : J1 et J2 ; en ligne : le joueur
 *   local) — jamais les bots ni les humains distants ;
 * - un humain repris par l'autopilote avant l'arrivée (`taint`) ou dont le temps est estimé ne compte plus ;
 * - les tours sont comparés au record dès qu'ils sont bouclés (écart + bandeau « nouveau record »), mais
 *   rien n'est écrit avant l'ARRIVÉE du pilote : une course abandonnée (menu, recommencer) n'enregistre rien.
 * Code hors boucle chaude (appelé sur les événements `lap` / `finish`).
 */
import type { Difficulty } from '../core/types';
import type { RecordBook } from './Records';

export interface RecordSessionOptions {
  trackId: string;
  /** Difficulté, ou catégorie spéciale (ex. `'tt'` = contre-la-montre, src/ghost). */
  difficulty: Difficulty | string;
  laps: number;
  /** Ids des concurrents humains locaux comptés, avec leur pilote. */
  humans: { racerId: number; characterId: string; assisted?: boolean }[];
}

export interface LapRecordResult {
  racerId: number;
  /** Numéro du tour bouclé (1-based). */
  lap: number;
  lapTime: number;
  /** Écart au record du tour (s, négatif = plus rapide) ; null s'il n'y avait aucun record. */
  delta: number | null;
  /** Ce tour bat le record du tour (stocké ou déjà battu plus tôt dans la course). */
  newRecord: boolean;
}

export interface FinishRecordResult {
  racerId: number;
  /** Course réalisée avec une aide à la conduite (records marqués « assisté »). */
  assisted?: boolean;
  totalTime: number;
  /** Meilleur tour de ce pilote pendant la course. */
  bestLap: number;
  /** Record du tour AVANT la course (null si aucun). */
  previousLapRecord: number | null;
  /** Record du tour battu pendant la course (et enregistré). */
  lapRecord: boolean;
  /** Rang du temps total dans le top 5 (1 = record ; 0 = hors top). */
  totalRank: number;
  /** Record total AVANT la course (null si aucun). */
  previousTotalRecord: number | null;
}

interface HumanState {
  characterId: string;
  /** Aide à la conduite active (records marqués « assisté »). */
  assisted: boolean;
  lap: number;
  lapStart: number;
  laps: number[];
  bestLap: number;
  tainted: boolean;
  /** Place échangée (Coup d'État) : tour en cours sans valeur, et temps de course sans valeur. */
  lapVoid: boolean;
  totalVoid: boolean;
  finished: boolean;
}

export class RaceRecordSession {
  readonly opts: RecordSessionOptions;
  private readonly book: RecordBook;
  private readonly humans = new Map<number, HumanState>();
  /** Record du tour stocké au départ. */
  readonly startLapRecord: number | null;
  readonly startTotalRecord: number | null;
  /** Meilleur tour de la course parmi les humains comptés (référence du bandeau « nouveau record »). */
  private raceBestLap = Infinity;
  private closed = false;
  /** Résultats d'arrivée (tableau final). */
  readonly finishes: FinishRecordResult[] = [];

  constructor(book: RecordBook, opts: RecordSessionOptions) {
    this.book = book;
    this.opts = opts;
    for (const h of opts.humans) {
      this.humans.set(h.racerId, { characterId: h.characterId, assisted: h.assisted === true, lap: 0, lapStart: 0, laps: [], bestLap: Infinity, tainted: false, lapVoid: false, totalVoid: false, finished: false });
    }
    this.startLapRecord = book.bestLap(opts.trackId, opts.difficulty)?.time ?? null;
    this.startTotalRecord = book.bestTotal(opts.trackId, opts.difficulty, opts.laps)?.time ?? null;
  }

  /** Ce concurrent compte-t-il pour les records ? */
  counts(racerId: number): boolean {
    const h = this.humans.get(racerId);
    return !!h && !h.tainted && !h.finished && !this.closed;
  }

  /** Record du tour courant (stocké ou battu pendant la course), null si aucun. */
  get currentLapRecord(): number | null {
    const s = this.startLapRecord ?? Infinity;
    const r = Math.min(s, this.raceBestLap);
    return Number.isFinite(r) ? r : null;
  }

  /** Le concurrent ne compte plus (autopilote forcé, déconnexion…). */
  taint(racerId: number): void {
    const h = this.humans.get(racerId);
    if (h) h.tainted = true;
  }

  /** Coup d'État : le tour en cours et le temps de course ne comptent plus ; les autres tours, si. */
  swapped(racerId: number): void {
    const h = this.humans.get(racerId);
    if (h) h.lapVoid = h.totalVoid = true;
  }

  /** Course abandonnée : plus rien ne sera enregistré. */
  abandon(): void {
    this.closed = true;
  }

  /**
   * Tour bouclé à l'instant `now` (temps de course). `exactLapTime` (fourni par le RaceManager) prime sur
   * l'écart entre événements. Renvoie null si le concurrent ne compte pas.
   */
  lap(racerId: number, now: number, exactLapTime?: number): LapRecordResult | null {
    const h = this.humans.get(racerId);
    if (!h || !this.counts(racerId)) return null;
    const lapTime = exactLapTime !== undefined && Number.isFinite(exactLapTime) && exactLapTime > 0 ? exactLapTime : now - h.lapStart;
    h.lapStart = now;
    h.lap++;
    const mixed = h.lapVoid;
    h.lapVoid = false;
    if (mixed || !Number.isFinite(lapTime) || lapTime <= 0) return null;
    h.laps.push(lapTime);
    if (lapTime < h.bestLap) h.bestLap = lapTime;
    const ref = this.currentLapRecord;
    const newRecord = ref === null || lapTime < ref;
    if (lapTime < this.raceBestLap) this.raceBestLap = lapTime;
    return { racerId, lap: h.lap, lapTime, delta: ref === null ? null : lapTime - ref, newRecord };
  }

  /**
   * Arrivée : enregistre les tours (meilleur tour du pilote) et le temps total, puis écrit le stockage une fois.
   * `estimated` (temps extrapolé) → rien. Renvoie null si le concurrent ne compte pas.
   */
  finish(racerId: number, totalTime: number, estimated = false, date = Date.now()): FinishRecordResult | null {
    const h = this.humans.get(racerId);
    if (!h || !this.counts(racerId)) return null;
    h.finished = true;
    if (estimated || !Number.isFinite(totalTime) || totalTime <= 0 || h.laps.length === 0 || (!h.totalVoid && h.laps.length < this.opts.laps)) return null;
    const { trackId, difficulty, laps } = this.opts;
    const book = this.book;
    let lapRecord = false;
    // Chaque tour est candidat au top 5 (le meilleur en premier pour que le bandeau et le stockage concordent).
    const sorted = h.laps.slice().sort((a, b) => a - b);
    for (let i = 0; i < sorted.length; i++) {
      const r = book.submit(trackId, difficulty, 'lap', 0, sorted[i], h.characterId, date, false, h.assisted);
      if (r.rank === 0) break;
      if (r.rank === 1) lapRecord = true;
    }
    const tot = h.totalVoid ? { rank: 0 } : book.submit(trackId, difficulty, 'total', laps, totalTime, h.characterId, date, false, h.assisted);
    book.save();
    const res: FinishRecordResult = {
      racerId,
      assisted: h.assisted,
      totalTime,
      bestLap: h.bestLap,
      previousLapRecord: this.startLapRecord,
      lapRecord,
      totalRank: tot.rank,
      previousTotalRecord: this.startTotalRecord,
    };
    this.finishes.push(res);
    return res;
  }
}
