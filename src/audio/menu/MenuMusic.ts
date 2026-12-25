/**
 * Lecteur de la musique du menu : de vraies notes d'instruments, calculées une fois à l'ouverture du son
 * (`menuInstruments.ts`), puis rejouées par une séquence en temps réel. Bien moins de mémoire qu'un enregistrement
 * complet (stéréo, 2 min), aucune couture à la boucle, et deux prises différentes avant de se répéter.
 *
 * - Calcul dans un Worker (`menuWorker.ts`), après le premier geste : ni l'écran titre ni l'affichage n'attendent.
 *   Sans Worker : par tranches sur le fil principal.
 * - Échec (mémoire, vieux navigateur) : menu silencieux, sans erreur.
 * - Quitter le menu : fondu, puis notes et réverbération libérées ; elles sont recalculées au retour.
 */
import { MENU_CHOICE, MENU_PIECES } from '../score/menu';
import { arrange, noteTime, takeSeconds, type MenuNote, type MenuPiece } from './menuArranger';
import { renderNote, seeded, type MenuInstrument, type NoteSpec } from './menuInstruments';

/** Fréquence d'échantillonnage des notes : ces timbres s'arrêtent vers 5 kHz (la contrebasse vers 2 kHz). */
const RATE = 24000;
const BASS_RATE = 12000;
/** Sans Worker : temps de calcul (ms) avant de rendre la main à l'affichage. */
const SLICE_MS = 5;
/** Worker muet depuis ce délai (ms) : on calcule sur place. */
const WORKER_PATIENCE_MS = 6000;
/** Notes planifiées à l'avance (s) : une image très en retard (chargement) ne fait pas de trou. */
export const MENU_LOOKAHEAD = 1;
/** Lectures simultanées au plus. */
export const MENU_VOICES = 48;
/** Niveau d'ensemble, avant le bus Musique. */
const LEVEL = 0.62;
const FADE_IN = 0.5;
/** Pièce : durée (s) et retour de la réverbération. */
const ROOM_S = 1.3;
const ROOM_RETURN = 0.9;

interface Desk {
  gain: number;
  pan: number;
  /** Envoi vers la pièce. */
  room: number;
  /** Étouffement à la fin de la note (constante de temps, s) et durée calculée au plus (s). */
  release: number;
  longest: number;
  /** Note tenue par le souffle : enfle puis retombe. */
  blown?: boolean;
}

export const DESKS: Readonly<Record<MenuInstrument, Desk>> = {
  piano: { gain: 0.95, pan: -0.16, room: 0.3, release: 0.13, longest: 2.6 },
  guitar: { gain: 0.8, pan: 0.26, room: 0.22, release: 0.09, longest: 2.4 },
  bass: { gain: 0.95, pan: 0, room: 0.08, release: 0.07, longest: 1.6 },
  accordion: { gain: 0.62, pan: 0.38, room: 0.4, release: 0.07, longest: 3, blown: true },
  harp: { gain: 0.85, pan: -0.3, room: 0.36, release: 0.3, longest: 2.6 },
  pizz: { gain: 0.8, pan: 0.3, room: 0.3, release: 0.05, longest: 0.7 },
  clarinet: { gain: 0.8, pan: 0.12, room: 0.36, release: 0.05, longest: 2.4, blown: true },
  flute: { gain: 0.72, pan: -0.14, room: 0.42, release: 0.06, longest: 2.4, blown: true },
  tap: { gain: 0.3, pan: -0.22, room: 0.2, release: 0.1, longest: 0.3 },
  swirl: { gain: 0.16, pan: -0.28, room: 0.2, release: 0.1, longest: 0.7 },
  kick: { gain: 0.5, pan: 0, room: 0.05, release: 0.1, longest: 0.3 },
};

const PERCUSSION: readonly MenuInstrument[] = ['tap', 'swirl', 'kick'];

/** Une hauteur sur deux est calculée ; sa voisine est la même note lue un demi-ton plus vite (inaudible, moitié moins de mémoire). */
const SEMITONE = Math.pow(2, 1 / 12);

function noteKey(inst: MenuInstrument, midi: number): string {
  return `${inst}${midi & ~1}`;
}

/** Notes à calculer pour toutes les prises d'un morceau : chaque hauteur une fois, à sa plus longue durée. */
export function bankSpecs(piece: MenuPiece): NoteSpec[] {
  const specs = new Map<string, NoteSpec>();
  for (let take = 0; take < piece.takes; take++)
    for (const n of arrange(piece, take)) {
      const desk = DESKS[n.inst];
      const sec = PERCUSSION.includes(n.inst) ? desk.longest : Math.min(desk.longest, (n.beats * 60) / piece.bpm + desk.release * 4 + 0.05) * (n.midi & 1 ? SEMITONE : 1);
      const key = noteKey(n.inst, n.midi);
      const s = specs.get(key);
      if (!s) specs.set(key, { key, inst: n.inst, midi: n.midi & ~1, sec, rate: n.inst === 'bass' ? BASS_RATE : RATE });
      else s.sec = Math.max(s.sec, sec);
    }
  return [...specs.values()];
}

/** Petite pièce boisée : bruit qui s'éteint, aigus absorbés, gauche et droite différentes. */
function roomImpulse(ctx: BaseAudioContext): AudioBuffer {
  const n = Math.floor(ROOM_S * ctx.sampleRate);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  const rnd = seeded(75008);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let lp = 0;
    let energy = 0;
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate;
      lp += (0.06 + 0.4 * Math.exp(-t * 5)) * (rnd() * 2 - 1 - lp);
      d[i] = lp * Math.exp((-6.9 * t) / ROOM_S) * Math.min(1, t / 0.012);
      energy += d[i] * d[i];
    }
    const k = 1 / Math.sqrt(energy);
    for (let i = 0; i < n; i++) d[i] *= k;
  }
  return b;
}

/** Une ouverture du menu : son graphe, ses notes, ses lectures en cours. */
interface Session {
  out: GainNode;
  desks: Map<MenuInstrument, AudioNode>;
  bank: Map<string, AudioBuffer> | null;
  live: Set<AudioBufferSourceNode>;
  closed: boolean;
}

export class MenuMusic {
  piece: MenuPiece = MENU_PIECES[MENU_CHOICE];
  /** Résolue quand les notes sont prêtes (ou que le calcul a échoué). */
  ready: Promise<void> = Promise.resolve();
  /** Dernier calcul : attente (ms), octets gardés (diagnostic). */
  readonly cost = { ms: 0, bytes: 0 };
  private session: Session | null = null;
  private take = 0;
  private notes: MenuNote[] = [];
  private next = 0;
  /** Instant audio du début de la prise en cours (négatif : pas encore commencée). */
  private origin = -1;

  constructor(
    private readonly ctx: AudioContext,
    private readonly destination: AudioNode,
  ) {}

  /** Lectures en cours ou planifiées. */
  get voices(): number {
    return this.session?.live.size ?? 0;
  }

  get playing(): boolean {
    return this.origin >= 0;
  }

  start(): void {
    if (this.session) return;
    try {
      const s = this.open();
      this.session = s;
      this.ready = this.build(s).then(
        (bank) => {
          if (!s.closed) s.bank = bank;
        },
        () => undefined, // pas de musique au menu : le jeu continue
      );
    } catch {
      this.session = null;
    }
  }

  stop(fade: number): void {
    const s = this.session;
    if (!s) return;
    this.session = null;
    this.origin = -1;
    s.closed = true;
    s.bank = null;
    const now = this.ctx.currentTime;
    s.out.gain.cancelScheduledValues(now);
    s.out.gain.setValueAtTime(s.out.gain.value, now);
    s.out.gain.setTargetAtTime(0, now, fade / 4);
    if (!s.live.size) s.out.disconnect();
    for (const src of s.live) src.stop(now + fade * 1.5);
  }

  /** À chaque frame : planifie la seconde qui vient. */
  update(): void {
    const s = this.session;
    if (!s?.bank) return;
    const now = this.ctx.currentTime;
    if (this.origin < 0) {
      this.take = 0;
      this.load();
      this.origin = now + 0.1;
      s.out.gain.setValueAtTime(0, now);
      s.out.gain.linearRampToValueAtTime(LEVEL, now + FADE_IN);
    }
    for (;;) {
      if (this.next >= this.notes.length) {
        this.origin += takeSeconds(this.piece);
        this.take++;
        this.load();
      }
      const n = this.notes[this.next];
      let t = this.origin + noteTime(this.piece, n);
      if (t >= now + MENU_LOOKAHEAD) return;
      if (t < now) {
        // Volume revenu, page figée : la musique reprend là où elle en était.
        this.origin += now + 0.03 - t;
        t = now + 0.03;
      }
      this.play(s, s.bank, n, t);
      this.next++;
    }
  }

  private load(): void {
    this.notes = arrange(this.piece, this.take);
    this.next = 0;
  }

  private open(): Session {
    const { ctx } = this;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(this.destination);
    const room = ctx.createConvolver();
    room.normalize = false;
    room.buffer = roomImpulse(ctx);
    const back = ctx.createGain();
    back.gain.value = ROOM_RETURN;
    room.connect(back).connect(out);
    const desks = new Map<MenuInstrument, AudioNode>();
    for (const inst of new Set(bankSpecs(this.piece).map((x) => x.inst))) {
      const d = DESKS[inst];
      const input = ctx.createGain();
      input.gain.value = d.gain;
      let node: AudioNode = input;
      if (typeof ctx.createStereoPanner === 'function') {
        const p = ctx.createStereoPanner();
        p.pan.value = d.pan;
        node = input.connect(p);
      }
      node.connect(out);
      const send = ctx.createGain();
      send.gain.value = d.room;
      node.connect(send).connect(room);
      desks.set(inst, input);
    }
    return { out, desks, bank: null, live: new Set(), closed: false };
  }

  /** Calcule toutes les notes : dans un Worker, ou par tranches sur le fil principal s'il n'y en a pas. */
  private async build(s: Session): Promise<Map<string, AudioBuffer>> {
    const bank = new Map<string, AudioBuffer>();
    const specs = bankSpecs(this.piece);
    this.cost.ms = 0;
    this.cost.bytes = 0;
    const from = performance.now();
    const keep = (spec: NoteSpec, d: Float32Array): void => {
      const b = this.ctx.createBuffer(1, d.length, spec.rate);
      b.getChannelData(0).set(d);
      bank.set(spec.key, b);
      this.cost.bytes += d.byteLength;
    };
    if (!(await inWorker(specs, keep, () => s.closed))) {
      await pause(); // jamais dans le geste qui ouvre le son
      let slice = performance.now();
      for (const spec of specs) {
        if (s.closed) break;
        if (bank.has(spec.key)) continue;
        keep(spec, renderNote(spec.inst, spec.midi, spec.sec, spec.rate));
        if (performance.now() - slice > SLICE_MS) {
          await pause();
          slice = performance.now();
        }
      }
    }
    this.cost.ms = performance.now() - from;
    return bank;
  }

  private play(s: Session, bank: Map<string, AudioBuffer>, n: MenuNote, t: number): void {
    const buffer = bank.get(noteKey(n.inst, n.midi));
    const desk = s.desks.get(n.inst);
    if (!buffer || !desk || s.live.size >= MENU_VOICES) return;
    const { ctx } = this;
    const d = DESKS[n.inst];
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const speed = n.midi & 1 ? SEMITONE : 1;
    src.playbackRate.value = speed;
    const seconds = buffer.duration / speed;
    // Jouer doucement, c'est aussi jouer plus sombre.
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.Q.value = 0.5;
    tone.frequency.value = 1500 + 5500 * n.vel;
    const g = ctx.createGain();
    const len = Math.min((n.beats * 60) / this.piece.bpm, seconds);
    const end = t + len * 0.96;
    g.gain.setValueAtTime(d.blown ? n.vel * 0.82 : n.vel, t);
    if (d.blown && len > 0.5) {
      g.gain.linearRampToValueAtTime(n.vel, t + len * 0.45);
      g.gain.linearRampToValueAtTime(n.vel * 0.78, end);
    }
    let stop = t + seconds;
    if (!PERCUSSION.includes(n.inst)) {
      g.gain.setTargetAtTime(0, end, d.release);
      stop = Math.min(stop, end + d.release * 7);
    }
    src.connect(tone).connect(g).connect(desk);
    src.onended = () => {
      g.disconnect();
      s.live.delete(src);
      if (s.closed && !s.live.size) s.out.disconnect();
    };
    s.live.add(src);
    src.start(t);
    src.stop(stop);
  }
}

function pause(): Promise<void> {
  return new Promise((ok) => setTimeout(ok, 0));
}

/** Notes calculées par un Worker, dans l'ordre. Faux : pas de Worker, ou il a échoué (le reste se fait sur place). */
function inWorker(specs: readonly NoteSpec[], keep: (spec: NoteSpec, d: Float32Array) => void, closed: () => boolean): Promise<boolean> {
  return new Promise((ok) => {
    let w: Worker;
    try {
      w = new Worker(new URL('./menuWorker.ts', import.meta.url), { type: 'module' });
    } catch {
      ok(false);
      return;
    }
    let i = 0;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const end = (done: boolean): void => {
      clearTimeout(quiet);
      w.terminate();
      ok(done);
    };
    const wait = (): void => {
      clearTimeout(quiet);
      quiet = setTimeout(() => end(false), WORKER_PATIENCE_MS);
    };
    wait();
    w.onerror = () => end(false);
    w.onmessage = (e: MessageEvent<Float32Array | null>) => {
      if (!e.data || closed()) return end(true);
      wait();
      try {
        keep(specs[i++], e.data);
      } catch {
        end(false);
      }
    };
    w.postMessage(specs);
  });
}
