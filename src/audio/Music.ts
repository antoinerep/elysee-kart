/**
 * Lecteur de la bande-son. Séquenceur à lookahead calé sur `AudioContext.currentTime`
 * (pas de setInterval) : `update()` est appelé à chaque frame par AudioEngine.
 * Partitions : src/audio/score/*.ts (compilées par themes.ts).
 *
 * - Thème : forme intro → boucle sans couture (reprise sur `loopFrom`).
 * - Course : le thème peut être « armé » (attend le feu vert : `go()`, ou GO_TIMEOUT s de repli).
 * - Dernier tour : à la mesure suivante, saut au refrain, tempo × FINAL_LAP_TEMPO (ou celui du thème), transposition +1 demi-ton,
 *   cymbale du refrain sur le premier temps (transition propre, toujours sur une barre de mesure).
 * - Menu : lecteur à part (`menu/MenuMusic.ts`), instruments acoustiques ; le séquenceur se tait.
 * - Jingles : bus séparé (non coupé par `stop()`), file d'un jingle (le podium attend la fin de l'arrivée).
 */
import { VoiceBudget } from './audioMath';
import { MenuMusic } from './menu/MenuMusic';
import { StepSequencer } from './Sequencer';
import { drum, playNote, type VoiceTarget } from './synth';
import {
  JINGLES,
  THEMES,
  compileJingle,
  compileTheme,
  nextPosition,
  themeStepNotes,
  type CompiledTheme,
  type JingleId,
  type JingleNote,
  type NoteEvent,
  type Part,
  type ThemeId,
} from './themes';

/** Multiplicateur de tempo du dernier tour. */
export const FINAL_LAP_TEMPO = 1.08;
/** Transposition du dernier tour (demi-tons). */
export const FINAL_LAP_TRANSPOSE = 1;
/** Délai max (s) d'attente du feu vert avant de lancer quand même un thème armé. */
export const GO_TIMEOUT = 4.2;
/** Durée du fondu lors d'un changement de thème (s). */
const FADE = 0.4;
/** Fenêtre de planification des jingles (s). */
const JINGLE_LOOKAHEAD = 0.2;
/** Niveau du thème pendant une musique dédiée (étoile), jouée par-dessus. */
const FEATURE_DUCK = 0.08;
/** Thème qui s'efface devant une musique du décor (orchestre de rue), puis revient (constantes de temps, s). */
const BACKGROUND_DOWN = 0.35;
const BACKGROUND_UP = 0.8;
/** Fraction de la durée nominale réellement tenue (léger détaché). */
const GATE_LEAD = 0.92;
const GATE_OTHER = 0.9;

function isDrum(p: Part): p is 'kick' | 'snare' | 'hat' | 'crash' {
  return p === 'kick' || p === 'snare' || p === 'hat' || p === 'crash';
}

export class Music {
  private readonly ctx: AudioContext | null;
  private readonly bus: GainNode | null = null;
  /** Niveau du thème face à l'orchestre de rue (les jingles n'y passent pas). */
  private readonly backBus: GainNode | null = null;
  private background = 1;
  /** Bus de la mélodie, modulé par un LFO persistant (trémolo accordéon / orgue). */
  private readonly leadBus: GainNode | null = null;
  private readonly jingleBus: GainNode | null = null;
  private readonly tremoloLfo: OscillatorNode | null = null;
  private readonly tremoloDepth: GainNode | null = null;
  private readonly seq: StepSequencer | null = null;
  private readonly target: VoiceTarget | null = null;
  private readonly leadTarget: VoiceTarget | null = null;
  private readonly jingleTarget: VoiceTarget | null = null;
  /** Musique du menu (null en mode silencieux). */
  readonly menu: MenuMusic | null = null;
  private readonly notes: NoteEvent[] = [];
  private theme: ThemeId | null = null;
  private compiled: CompiledTheme | null = null;
  private pos = 0;
  private transpose = 0;
  /** Habillage du dernier tour en place (après la bascule sur une barre de mesure). */
  private last = false;
  private finalLap = false;
  /** Bascule dernier tour demandée, appliquée à la prochaine barre de mesure (null = rien en attente). */
  private pendingFinal: boolean | null = null;
  private armed = false;
  private armedAt = 0;
  // Jingle courant (planifié progressivement) + un jingle en file.
  private jNotes: readonly JingleNote[] | null = null;
  private jIdx = 0;
  private jStart = 0;
  private jEnd = 0;
  private jStepDur = 0.1;
  private jTranspose = 0;
  private queued: JingleId | null = null;
  private queuedTranspose = 0;
  /** Dernier jingle demandé (diagnostic / tests, y compris en mode silencieux). */
  lastJingle: JingleId | null = null;

  constructor(ctx: AudioContext | null, destination: AudioNode | null, budget: VoiceBudget = new VoiceBudget(), jingleBudget: VoiceBudget = new VoiceBudget(10)) {
    this.ctx = ctx;
    if (!ctx || !destination) return;
    this.bus = ctx.createGain();
    this.bus.gain.value = 1;
    this.backBus = ctx.createGain();
    this.backBus.gain.value = 1;
    this.bus.connect(this.backBus).connect(destination);
    this.leadBus = ctx.createGain();
    this.leadBus.gain.value = 1;
    this.leadBus.connect(this.bus);
    this.jingleBus = ctx.createGain();
    this.jingleBus.gain.value = 1;
    this.jingleBus.connect(destination);
    this.menu = new MenuMusic(ctx, destination);
    this.tremoloLfo = ctx.createOscillator();
    this.tremoloLfo.type = 'sine';
    this.tremoloLfo.frequency.value = 6;
    this.tremoloDepth = ctx.createGain();
    this.tremoloDepth.gain.value = 0;
    this.tremoloLfo.connect(this.tremoloDepth).connect(this.leadBus.gain);
    this.tremoloLfo.start();
    this.target = { ctx, out: this.bus, budget };
    this.leadTarget = { ctx, out: this.leadBus, budget };
    this.jingleTarget = { ctx, out: this.jingleBus, budget: jingleBudget };
    this.seq = new StepSequencer(ctx, (step, time, d) => this.onStep(step, time, d), { bpm: 150, stepsPerBeat: 4 });
  }

  get currentTheme(): ThemeId | null {
    return this.theme;
  }

  get isFinalLap(): boolean {
    return this.finalLap;
  }

  /** true pendant un jingle. */
  get jinglePlaying(): boolean {
    return !!this.ctx && this.ctx.currentTime < this.jEnd;
  }

  /** Niveau du thème face au décor : sous 1 devant l'orchestre de rue, un peu au-dessus devant une fanfare de fête ; sans effet si la valeur ne change pas. */
  setBackground(level: number): void {
    if (!this.ctx || !this.backBus || Math.abs(level - this.background) < (level === 1 ? 1e-6 : 0.01)) return;
    this.backBus.gain.setTargetAtTime(level, this.ctx.currentTime, level < this.background ? BACKGROUND_DOWN : BACKGROUND_UP);
    this.background = level;
  }

  /** true tant qu'un thème armé attend le feu vert. */
  get isArmed(): boolean {
    return this.armed;
  }

  /** Transposition courante (0, ou +1 au dernier tour une fois la transition faite). */
  get currentTranspose(): number {
    return this.transpose;
  }

  /**
   * Lance un thème (no-op s'il joue déjà). `waitForGo` : n'entre qu'au feu vert (`go()`) ou après GO_TIMEOUT.
   * En mode silencieux, mémorise seulement le choix.
   */
  play(id: ThemeId, waitForGo = false): void {
    if (this.theme === id && (id === 'menu' || !this.seq || this.seq.running || this.armed)) return;
    this.theme = id;
    this.finalLap = false;
    this.pendingFinal = null;
    this.transpose = 0;
    this.last = false;
    this.pos = 0;
    if (id === 'menu') {
      this.compiled = null;
      this.armed = false;
      this.hush(FADE);
      this.menu?.start();
      return;
    }
    this.menu?.stop(FADE);
    const def = THEMES[id];
    this.compiled = compileTheme(def);
    this.armed = waitForGo;
    if (!this.ctx || !this.seq || !this.bus || !this.tremoloLfo || !this.tremoloDepth) return;
    const now = this.ctx.currentTime;
    this.armedAt = now;
    this.seq.stop();
    this.seq.bpm = def.bpm;
    this.seq.stepsPerBeat = def.meter.stepsPerBeat;
    this.seq.tempoMult = 1;
    this.tremoloLfo.frequency.setValueAtTime(def.tremolo.rate, now);
    this.tremoloDepth.gain.setValueAtTime(def.tremolo.depth, now);
    // Fondu court : les notes de l'ancien thème déjà planifiées s'éteignent sous le fondu (pas de clic).
    const g = this.bus.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    g.linearRampToValueAtTime(0.0001, now + 0.06);
    g.exponentialRampToValueAtTime(1, now + 0.06 + FADE);
    if (!waitForGo) this.seq.start(now + 0.08);
  }

  /** Feu vert : démarre un thème armé. Renvoie true si un thème vient de démarrer. */
  go(): boolean {
    if (!this.armed) return false;
    this.armed = false;
    if (this.ctx && this.seq) this.seq.start(this.ctx.currentTime + 0.03);
    return true;
  }

  stop(fade = FADE): void {
    this.theme = null;
    this.armed = false;
    this.pendingFinal = null;
    this.menu?.stop(fade);
    this.hush(fade);
  }

  /** Arrête le séquenceur ; les notes déjà planifiées s'éteignent en fondu. */
  private hush(fade: number): void {
    if (!this.ctx || !this.seq || !this.bus) return;
    this.seq.stop();
    const now = this.ctx.currentTime;
    const g = this.bus.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    g.exponentialRampToValueAtTime(0.0001, now + fade);
  }

  /** Dernier tour : refrain, tempo +8 %, +1 demi-ton — appliqué à la prochaine barre de mesure. */
  setFinalLap(on: boolean): void {
    if (this.finalLap === on) return;
    this.finalLap = on;
    this.pendingFinal = on;
    if (!this.seq) {
      // Mode silencieux : état appliqué immédiatement.
      this.transpose = on ? FINAL_LAP_TRANSPOSE : 0;
      this.pendingFinal = null;
    }
  }

  /**
   * Joue un jingle. `matchTheme` : transposé dans la tonalité du thème courant (départ).
   * `queue` : attend la fin du jingle en cours au lieu de le remplacer.
   */
  playJingle(id: JingleId, opts: { matchTheme?: boolean; queue?: boolean } = {}): void {
    this.lastJingle = id;
    const def = JINGLES[id];
    let tr = 0;
    if (opts.matchTheme && this.theme && this.theme !== 'menu') {
      tr = (((THEMES[this.theme].root - def.root) % 12) + 12) % 12;
      if (tr > 5) tr -= 12;
      tr += this.transpose;
    }
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (opts.queue && this.jNotes && now < this.jEnd) {
      this.queued = id;
      this.queuedTranspose = tr;
      return;
    }
    this.startJingle(id, tr, now + 0.03);
  }

  /** Musique dédiée à un pouvoir : transposée dans la tonalité du thème, qui s'efface le temps qu'elle dure. */
  playFeature(id: JingleId): void {
    this.playJingle(id, { matchTheme: true });
    if (!this.ctx || !this.bus) return;
    const now = this.ctx.currentTime;
    const g = this.bus.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(FEATURE_DUCK, now, 0.08);
    g.setTargetAtTime(1, Math.max(now + 0.3, this.jEnd - 0.15), 0.3);
  }

  private startJingle(id: JingleId, transpose: number, at: number): void {
    const def = JINGLES[id];
    const j = compileJingle(def);
    this.jNotes = j.notes;
    this.jIdx = 0;
    this.jStart = at;
    this.jStepDur = 60 / (def.bpm * def.meter.stepsPerBeat);
    this.jEnd = at + j.steps * this.jStepDur;
    this.jTranspose = transpose;
  }

  /** À appeler à chaque frame (planifie les notes de la fenêtre de lookahead). `audible` faux : volume à zéro, aucune note créée. */
  update(audible = true): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.armed && now - this.armedAt > GO_TIMEOUT) this.go();
    if (audible) {
      this.seq?.tick(); // au retour du volume, le séquenceur saute les pas manqués
      this.menu?.update();
    }
    this.tickJingle(now, audible);
  }

  private tickJingle(now: number, audible: boolean): void {
    const list = this.jNotes;
    const T = this.jingleTarget;
    if (!list || !T) return;
    const horizon = now + JINGLE_LOOKAHEAD;
    while (this.jIdx < list.length) {
      const n = list[this.jIdx];
      const t = this.jStart + n.step * this.jStepDur;
      if (t >= horizon) break;
      const at = Math.max(t, now);
      if (!audible) {
        // muet : la note passe sans être jouée
      } else if (isDrum(n.part)) drum(T, n.part, at, n.velocity);
      else playNote(T, n.instrument, n.midi + this.jTranspose, at, n.steps * this.jStepDur * GATE_LEAD, n.velocity);
      this.jIdx++;
    }
    if (this.jIdx >= list.length) {
      this.jNotes = null;
      if (this.queued) {
        const q = this.queued;
        this.queued = null;
        this.startJingle(q, this.queuedTranspose, Math.max(now + 0.03, this.jEnd + 0.15));
      }
    }
  }

  private onStep(_step: number, time: number, stepDur: number): void {
    const c = this.compiled;
    if (!this.theme || !c || !this.target || !this.leadTarget) return;
    const def = c.theme;
    if (this.pendingFinal !== null && this.pos % def.meter.stepsPerBar === 0) {
      const on = this.pendingFinal;
      this.pendingFinal = null;
      this.last = on;
      if (on) {
        this.transpose = FINAL_LAP_TRANSPOSE;
        if (this.seq) this.seq.tempoMult = def.finalLap?.tempo ?? FINAL_LAP_TEMPO;
        this.pos = c.finaleStart; // le refrain commence par une cymbale (themeStepNotes)
      } else {
        this.transpose = 0;
        if (this.seq) this.seq.tempoMult = 1;
      }
    }
    themeStepNotes(def, this.pos, this.notes, this.transpose, this.last);
    for (const n of this.notes) {
      const t = time + n.offset * stepDur;
      if (isDrum(n.part)) drum(this.target, n.part, t, n.velocity, def.kit);
      else if (n.part === 'lead') playNote(this.leadTarget, n.instrument, n.midi, t, n.steps * stepDur * GATE_LEAD, n.velocity);
      else playNote(this.target, n.instrument, n.midi, t, n.steps * stepDur * (n.part === 'drone' ? 1 : GATE_OTHER), n.velocity);
    }
    this.pos = nextPosition(c, this.pos);
  }
}
