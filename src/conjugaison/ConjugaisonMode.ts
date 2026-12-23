/**
 * Mode Conjugaison, partie course (docs/mode-conjugaison.md, §3.3, §3.4, §4 et §11) : quelle question pour quel portique,
 * quand l'afficher, passages, turbo et coup de frein, réussite des bots. Sans rendu : testable en Node.
 *
 * Appelé par le RaceManager à chaque pas fixe, sans allocation hors d'un passage du joueur. L'affichage (portiques, bandeau,
 * bilan) ne fait que lire l'état public ; les étapes sont aussi émises en `GameEvent` (`type: 'conjugaison'`).
 */
import type { ConjugaisonOptions, ConjStep, GameEvent, KartControl, RacerState, TrackData } from '../core/types';
import { mulberry32 } from '../core/rng';
import * as T from '../physics/tuning';
import { conjGroup, laneAt, laneLimits, placeGates } from './gates';
import { QuestionSource, type Outcome, type Question } from './questions';
import type { ConjLevel } from './verbs';

/** Décale la graine de la course : ni les questions ni les bots ne rejouent la suite d'un autre tirage. */
const QUESTION_SEED_SALT = 0x3c0147;
const BOT_SEED_SALT = 0x51b07e;

/** Une question jugée, dans l'ordre de la course. */
export interface ConjResult {
  readonly question: Question;
  readonly outcome: Outcome;
  /** Voie prise (0 = gauche), −1 entre deux voies. */
  readonly lane: number;
  /** Bonnes réponses de suite, celle-ci comprise. */
  readonly streak: number;
  /** Turbo reçu (s), 0 sans turbo. */
  readonly boost: number;
  /** Numéro du portique depuis le départ, instant de la course (s) et tour. */
  readonly gate: number;
  readonly time: number;
  readonly lap: number;
}

/** Ce que le mode lit d'un kart (`physics/Kart`). */
export interface ConjKart extends KartControl {
  readonly trackT: number;
  readonly lateral: number;
  readonly vmax: number;
  readonly respawnCount: number;
}

export class ConjugaisonMode {
  readonly level: ConjLevel;
  /** Portiques d'un tour (m depuis la ligne), limites entre les voies (`lateral`) et nombre de voies. */
  readonly gates: readonly number[];
  readonly limits: readonly number[];
  readonly lanes: number;
  /** Durée d'affichage visée d'une question (s) : longueur de la barre de temps. */
  readonly readTime: number;

  // ── État du joueur, à lire par le portique, le bandeau et le bilan ──
  /** Question du prochain portique ; null s'il n'y en a plus, ou le temps d'une image après un passage. */
  question: Question | null = null;
  /** La question doit être affichée (elle attend la fin du message précédent). */
  visible = false;
  /** Voie actuelle (0 = gauche), −1 entre deux voies. */
  lane = -1;
  /** Avant le prochain portique : distance (m) et temps (s, à la vitesse du kart ou à sa vitesse maximale si elle est plus grande). */
  distance = Infinity;
  timeLeft = Infinity;
  /** Dernier résultat, et temps restant de son message (s, 0 = effacé). */
  last: ConjResult | null = null;
  messageTime = 0;
  /** Bonnes réponses de suite : en cours, meilleure. */
  streak = 0;
  bestStreak = 0;
  correct = 0;
  /** Questions jugées ; les questions annulées n'y sont pas. */
  readonly history: ConjResult[] = [];
  cancelled = 0;
  /** Numéro du prochain portique depuis le départ. Change à chaque passage. */
  gate = 0;
  /** Temps d'affichage de chaque question jugée (s) : mesure du temps de lecture. */
  readonly shownFor: number[] = [];

  // ── Par concurrent ──
  /** Portiques franchis et réussis (bots compris). */
  readonly passed: Int32Array;
  readonly succeeded: Int32Array;
  private readonly nextGate: Int32Array;
  /** Distance parcourue depuis la ligne (m, négative sur la grille), sans retour à zéro à chaque tour. */
  private readonly dist: Float64Array;
  private readonly prevT: Float64Array;
  private readonly prevLateral: Float64Array;
  private readonly respawns: Int32Array;

  private readonly group: T.ConjGroup;
  private readonly source: QuestionSource;
  private readonly botRandom: () => number;
  private readonly botSuccess: number;
  private shown = 0;

  constructor(
    opts: ConjugaisonOptions,
    private readonly track: TrackData,
    private readonly racers: readonly RacerState[],
    private readonly karts: readonly ConjKart[],
    private readonly laps: number,
    difficulty: keyof (typeof T.CONJ_BOT_SUCCESS)['ce2'],
    seed: number,
    private readonly emit: (e: GameEvent) => void,
  ) {
    this.level = opts.level;
    this.group = conjGroup(opts.level);
    this.gates = placeGates(track, opts.level).gates;
    this.limits = laneLimits(opts.level, track.roadHalfWidth);
    this.lanes = this.limits.length + 1;
    this.readTime = T.CONJ_READ_TIME[this.group];
    this.source = new QuestionSource(opts.level, mulberry32(seed ^ QUESTION_SEED_SALT));
    this.botRandom = mulberry32(seed ^ BOT_SEED_SALT);
    this.botSuccess = T.CONJ_BOT_SUCCESS[this.group][difficulty];
    const n = karts.length;
    this.passed = new Int32Array(n);
    this.succeeded = new Int32Array(n);
    this.nextGate = new Int32Array(n);
    this.dist = new Float64Array(n);
    this.prevT = new Float64Array(n);
    this.prevLateral = new Float64Array(n);
    this.respawns = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const k = karts[i];
      this.prevT[i] = k.trackT;
      this.dist[i] = (k.trackT > 0.5 ? k.trackT - 1 : k.trackT) * track.length;
      this.prevLateral[i] = k.lateral;
      this.respawns[i] = k.respawnCount;
    }
    this.prepare();
    // La première question est lisible dès le compte à rebours.
    this.visible = this.question !== null;
    this.updatePlayer(0);
  }

  /** Portique (rang dans `gates`) qui attend le joueur, −1 s'il n'y en a plus avant l'arrivée. */
  get pendingGate(): number {
    return this.question ? this.gate % this.gates.length : -1;
  }

  /** Prépare la question suivante. À appeler entre deux images : le tirage alloue. Sans effet si elle est déjà prête. */
  prepare(): void {
    if (this.question || this.isLast()) return;
    this.question = this.source.next();
  }

  /** Un pas fixe, après la physique, les collisions et la progression. Compte à rebours compris. */
  step(dt: number, raceTime: number): void {
    if (this.gates.length === 0) return;
    for (let i = 0; i < this.karts.length; i++) this.advance(i, raceTime);
    this.updatePlayer(dt);
  }

  /** Le prochain portique du joueur est-il après l'arrivée ? */
  private isLast(): boolean {
    const r = this.racers[0];
    if (this.gates.length === 0 || r.finished) return true;
    return this.gateAt(this.gate) - this.dist[0] > this.laps * this.track.length - r.progress;
  }

  /** Distance depuis le départ du portique de rang `n`. */
  private gateAt(n: number): number {
    const g = this.gates.length;
    return Math.floor(n / g) * this.track.length + this.gates[n % g];
  }

  private advance(i: number, raceTime: number): void {
    const k = this.karts[i];
    let d = k.trackT - this.prevT[i];
    if (d > 0.5) d -= 1;
    else if (d < -0.5) d += 1;
    d *= this.track.length;
    const from = this.dist[i];
    const to = from + d;
    const at = this.gateAt(this.nextGate[i]);
    const moved = k.respawnCount !== this.respawns[i] || d > T.CONJ_MAX_STEP_DIST;
    if (from < at && to >= at && !this.racers[i].finished) {
      this.nextGate[i]++;
      // Replacé (ou projeté) au-delà sans franchir le portique : ni effet, ni faute.
      if (moved) {
        if (i === 0) this.cancel();
      } else {
        const lateral = this.prevLateral[i] + ((k.lateral - this.prevLateral[i]) * (at - from)) / d;
        if (i === 0) this.answer(k, laneAt(lateral, this.limits), raceTime);
        else this.botAnswer(i, k);
      }
    }
    this.dist[i] = to;
    this.prevT[i] = k.trackT;
    this.prevLateral[i] = k.lateral;
    this.respawns[i] = k.respawnCount;
  }

  private answer(k: ConjKart, lane: number, time: number): void {
    this.prepare(); // déjà fait depuis longtemps, sauf si personne ne l'a demandé (tests sans rendu)
    const question = this.question;
    if (!question) return;
    const outcome: Outcome = lane < 0 ? 'abstention' : lane === question.correctLane ? 'ok' : 'ko';
    this.streak = outcome === 'ok' ? this.streak + 1 : 0;
    if (this.streak > this.bestStreak) this.bestStreak = this.streak;
    const boost = outcome === 'ok' ? (this.streak >= T.CONJ_STREAK_MIN ? T.CONJ_BOOST_STREAK_DURATION : T.CONJ_BOOST_DURATION) : 0;
    this.passed[0]++;
    if (outcome === 'ok') {
      this.correct++;
      this.succeeded[0]++;
      k.applyBoost(boost, T.CONJ_BOOST_MULT);
    } else if (outcome === 'ko') this.brake(k);
    this.source.report(question, outcome);
    this.last = { question, outcome, lane, streak: this.streak, boost, gate: this.gate, time, lap: this.racers[0].lap };
    this.history.push(this.last);
    this.shownFor.push(this.shown);
    this.messageTime = outcome === 'ok' ? T.CONJ_MSG_OK_TIME : T.CONJ_MSG_KO_TIME;
    this.nextQuestion(outcome);
  }

  private cancel(): void {
    this.cancelled++;
    this.nextQuestion('annulee');
  }

  private nextQuestion(step: ConjStep): void {
    this.gate = this.nextGate[0];
    this.question = null;
    this.visible = false;
    this.shown = 0;
    this.emit({ type: 'conjugaison', racerId: 0, conj: step, count: this.streak });
  }

  /** Réussite tirée au sort, sans rapport avec la voie du bot : le suivre n'apprend rien. */
  private botAnswer(i: number, k: ConjKart): void {
    this.passed[i]++;
    if (this.botRandom() < this.botSuccess) {
      this.succeeded[i]++;
      k.applyBoost(T.CONJ_BOOST_DURATION, T.CONJ_BOOST_MULT);
    } else this.brake(k);
  }

  private brake(k: ConjKart): void {
    k.cancelBoost?.();
    k.applySlow(T.CONJ_SLOW_DURATION[this.group], T.CONJ_SLOW_MULT[this.group]);
  }

  private updatePlayer(dt: number): void {
    const k = this.karts[0];
    this.lane = laneAt(k.lateral, this.limits);
    if (this.messageTime > 0) this.messageTime = Math.max(0, this.messageTime - dt);
    if (this.isLast()) {
      this.question = null;
      this.visible = false;
      this.distance = this.timeLeft = Infinity;
      return;
    }
    this.distance = this.gateAt(this.gate) - this.dist[0];
    this.timeLeft = this.distance / Math.max(k.speed, k.vmax);
    if (!this.visible && this.messageTime <= 0 && this.timeLeft <= this.readTime) {
      this.prepare();
      this.visible = true;
      this.emit({ type: 'conjugaison', racerId: 0, conj: 'question' });
    }
    if (this.visible) this.shown += dt;
  }
}
