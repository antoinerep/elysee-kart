/**
 * Séquenceur à pas avec planification anticipée (« lookahead ») sur une horloge audio
 * (`AudioContext.currentTime`). Aucun timer interne : `tick()` est appelé depuis la boucle
 * de rendu ; toutes les notes dont l'instant tombe dans la fenêtre [now, now + lookahead]
 * sont planifiées à l'avance avec un horodatage précis, donc un frame en retard ne décale rien.
 * Pur et testable avec une horloge factice.
 */

export interface AudioClock {
  readonly currentTime: number;
}

/** Callback appelé pour chaque pas planifié. `time` = instant audio exact du pas. */
export type StepCallback = (step: number, time: number, stepDuration: number) => void;

export interface SequencerOptions {
  bpm: number;
  /** Pas par temps (4 = doubles croches). */
  stepsPerBeat?: number;
  /** Fenêtre de planification (s). */
  lookahead?: number;
  /** Si l'horloge a dépassé le prochain pas de plus que ce délai (onglet en arrière-plan),
   *  on saute les pas manqués au lieu de les jouer en rafale (s). */
  maxLag?: number;
}

export class StepSequencer {
  bpm: number;
  /** Pas par temps (modifiable : 4 en binaire, 3 en 12/8). */
  stepsPerBeat: number;
  readonly lookahead: number;
  readonly maxLag: number;
  /** Multiplicateur de tempo (dernier tour : 1.08). */
  tempoMult = 1;
  running = false;
  /** Index du prochain pas à planifier (croît sans fin ; modulo côté appelant). */
  nextStep = 0;
  /** Instant audio du prochain pas. */
  nextTime = 0;

  constructor(
    private readonly clock: AudioClock,
    private readonly onStep: StepCallback,
    opts: SequencerOptions,
  ) {
    this.bpm = opts.bpm;
    this.stepsPerBeat = opts.stepsPerBeat ?? 4;
    this.lookahead = opts.lookahead ?? 0.15;
    this.maxLag = opts.maxLag ?? 0.25;
  }

  /** Durée d'un pas (s) au tempo courant. */
  get stepDuration(): number {
    return 60 / (this.bpm * this.tempoMult) / this.stepsPerBeat;
  }

  /** Démarre au temps `at` (défaut : maintenant + 50 ms). */
  start(at?: number): void {
    this.running = true;
    this.nextStep = 0;
    this.nextTime = at ?? this.clock.currentTime + 0.05;
  }

  stop(): void {
    this.running = false;
  }

  /** Planifie tous les pas de la fenêtre. Renvoie le nombre de pas planifiés. */
  tick(): number {
    if (!this.running) return 0;
    const now = this.clock.currentTime;
    if (now - this.nextTime > this.maxLag) {
      // Rattrapage : on saute les pas manqués en restant calé sur la grille.
      const d = this.stepDuration;
      const missed = Math.ceil((now - this.nextTime) / d);
      this.nextStep += missed;
      this.nextTime += missed * d;
    }
    let n = 0;
    const horizon = now + this.lookahead;
    // Garde-fou : jamais plus de 64 pas par appel.
    while (this.nextTime < horizon && n < 64) {
      const d = this.stepDuration;
      this.onStep(this.nextStep, this.nextTime, d);
      this.nextStep++;
      this.nextTime += d;
      n++;
    }
    return n;
  }
}
