/**
 * L'Orchestre du Nouveau Monde, « enregistré » une seule fois par le navigateur dans un OfflineAudioContext :
 * 100 % oscillateurs et bruit filtré, aucun fichier. En course il ne reste qu'un buffer à lire, donc un coût quasi nul
 * et aucun craquement, alors que l'orchestre superpose plusieurs centaines d'oscillateurs.
 *
 * - Cuivres : plusieurs instrumentistes par note, attaque « par en dessous », filtre qui s'ouvre avec le souffle, formants.
 * - Cordes : 4 archets désaccordés par note, vibratos indépendants, bruit d'archet, caisse (formants) ; accords secs
 *   écrits par Dvořák, sur une nappe en trémolo très douce (seule liberté prise : elle tient l'harmonie de la mesure).
 * - Timbales : partiels d'une peau tendue, coup de mailloche, roulement. Salle : réverbération générée de 1,7 s.
 */
import { midiToFreq } from '../audioMath';
import { noiseBuffer } from '../synth';
import { NM_BARS, NM_BEATS_PER_BAR, NM_BPM, NM_HARMONY, NM_SCORE, parseBars, type NmNote, type NmPart } from './nouveauMonde';

/** Durée (s) d'une noire et du passage écrit (mesures 10 à 25) : la reprise s'enchaîne exactement là. */
export const NM_BEAT_S = 60 / NM_BPM;
export const NM_LOOP_S = NM_BARS * NM_BEATS_PER_BAR * NM_BEAT_S;
/** Silence avant la première attaque (s) et queue de réverbération gardée après la dernière mesure (s). */
export const NM_LEAD_IN = 0.03;
export const NM_TAIL_S = 2;
/** Fréquence d'échantillonnage du rendu : rien d'utile au-dessus de 12 kHz, un quart de mémoire en moins. */
export const RENDER_RATE = 32000;
/** Crête du buffer rendu (linéaire). */
export const RENDER_PEAK = 0.89;
/**
 * Mesures rendues à la fois : par tranches, chaque passe ne porte que ses propres notes (le navigateur calcule sinon
 * tous les nœuds pendant tout le morceau), et la préparation du graphe ne bloque jamais l'affichage.
 */
const SLICE_BARS = 1;
/** Résonance (s) gardée après chaque tranche : timbales et relâches. */
const SLICE_TAIL_S = 1.1;
/** Durée (s) de la boucle de foule. */
export const CROWD_S = 9;

type OfflineCtor = new (channels: number, length: number, rate: number) => OfflineAudioContext;

function offline(channels: number, seconds: number): OfflineAudioContext | null {
  const g = globalThis as unknown as { OfflineAudioContext?: OfflineCtor; webkitOfflineAudioContext?: OfflineCtor };
  const C = g.OfflineAudioContext ?? g.webkitOfflineAudioContext;
  if (!C) return null;
  for (const rate of [RENDER_RATE, 44100]) {
    try {
      return new C(channels, Math.ceil(seconds * rate), rate);
    } catch {
      /* fréquence refusée (ancien Safari) : on essaie la suivante */
    }
  }
  return null;
}

/** Tirages reproductibles : le même concert à chaque partie. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Salle : 1,7 s, premières réflexions, aigus absorbés plus vite que les graves. */
function hall(ctx: BaseAudioContext, seconds: number, rnd: () => number): AudioBuffer {
  const n = Math.floor(seconds * ctx.sampleRate);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let lp = 0;
    let energy = 0;
    for (let i = 0; i < n; i++) {
      const t = i / ctx.sampleRate;
      const k = 0.5 * Math.exp(-t * 2.2) + 0.07; // coupure qui descend avec le temps
      lp += k * (rnd() * 2 - 1 - lp);
      d[i] = lp * Math.exp((-6.2 * t) / seconds) * Math.min(1, t / 0.02);
      energy += d[i] * d[i];
    }
    for (const [ms, g] of [[19, 0.5], [31, 0.4], [43, 0.33], [59, 0.26]]) {
      const at = Math.floor(((ms + c * 3.7) / 1000) * ctx.sampleRate);
      d[at] += g * Math.sqrt(energy) * 0.5;
    }
    const norm = 1 / Math.sqrt(energy);
    for (let i = 0; i < n; i++) d[i] *= norm;
  }
  return b;
}

interface Section {
  input: AudioNode;
  /** Vibratos partagés du pupitre (en cents). */
  vibrato: AudioNode[];
}

interface Eq {
  type: BiquadFilterType;
  f: number;
  q?: number;
  db?: number;
}

class Stage {
  private readonly dry: AudioNode;
  private readonly wet: AudioNode;
  private readonly noise: AudioBuffer;

  constructor(
    readonly ctx: OfflineAudioContext,
    readonly rnd: () => number,
  ) {
    // Voies 1-2 : son direct ; voies 3-4 : envoi vers la salle, ajoutée une seule fois au mixage final.
    const out = ctx.createChannelMerger(4);
    out.connect(ctx.destination);
    const pair = (first: number): GainNode => {
      const bus = ctx.createGain();
      bus.gain.value = 0.32;
      bus.channelCount = 2;
      bus.channelCountMode = 'explicit';
      const split = ctx.createChannelSplitter(2);
      bus.connect(split);
      split.connect(out, 0, first);
      split.connect(out, 1, first + 1);
      return bus;
    };
    this.dry = pair(0);
    this.wet = pair(2);
    this.noise = noiseBuffer(ctx);
  }

  eq(e: Eq): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = e.type;
    f.frequency.value = e.f;
    // Un réglage tous les 4 ms suffit à l'oreille, et divise le coût du rendu.
    if ('automationRate' in f.frequency) f.frequency.automationRate = 'k-rate';
    f.Q.value = e.q ?? 0.7;
    if (e.db !== undefined) f.gain.value = e.db;
    return f;
  }

  /** Dent de scie dont la hauteur bouge par pas de 4 ms (vibrato, attaque) : bien moins cher qu'à chaque échantillon. */
  private saw(): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = 'sawtooth';
    for (const p of [o.detune, o.frequency]) if ('automationRate' in p) p.automationRate = 'k-rate';
    return o;
  }

  /** Pupitre : timbre de caisse (formants), place sur l'estrade, envoi vers la salle. */
  section(gain: number, pan: number, reverb: number, shape: Eq[], vibratoHz: number[] = [], cents = 0): Section {
    const { ctx } = this;
    const input = ctx.createGain();
    input.gain.value = gain;
    let node: AudioNode = input;
    for (const e of shape) node = node.connect(this.eq(e));
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      node = node.connect(p);
    }
    node.connect(this.dry);
    const send = ctx.createGain();
    send.gain.value = reverb;
    node.connect(send).connect(this.wet);
    const vibrato = vibratoHz.map((hz) => {
      const o = ctx.createOscillator();
      o.frequency.value = hz;
      const depth = ctx.createGain();
      depth.gain.value = cents;
      o.connect(depth);
      o.start(this.rnd() * 0.15);
      return depth;
    });
    return { input, vibrato };
  }

  /** Souffle ou archet : bruit filtré très bref qui donne une matière à l'attaque. */
  private breath(out: AudioNode, t: number, freq: number, level: number, len: number, q = 0.8): void {
    const { ctx } = this;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.eq({ type: 'bandpass', f: freq, q });
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.008);
    g.gain.setTargetAtTime(0, t + 0.012, len / 3);
    s.connect(f).connect(g).connect(out);
    s.start(t, this.rnd() * 1.4, len * 2 + 0.05);
  }

  /**
   * Cuivre. Le filtre suit le souffle : fermé avant l'attaque, grand ouvert à son sommet, puis posé ;
   * c'est ce mouvement, plus que la forme d'onde, qui fait entendre du métal.
   */
  brass(sec: Section, midi: number, t: number, dur: number, vel: number, players: number, bright: number, attack: number): void {
    const { ctx, rnd } = this;
    const f = midiToFreq(midi);
    const rel = 0.11;
    const end = t + dur;
    for (let p = 0; p < players; p++) {
      const at = t + rnd() * 0.014;
      const o = this.saw();
      o.frequency.value = f;
      const tune = (rnd() - 0.5) * 11;
      o.detune.value = tune - 45;
      o.detune.setValueAtTime(tune - 45, at);
      o.detune.setTargetAtTime(tune, at, 0.018);
      if (dur > 0.5 && sec.vibrato.length) {
        // vibrato qui n'arrive qu'une fois la note posée
        const v = ctx.createGain();
        v.gain.value = 0;
        v.gain.setValueAtTime(0, at + 0.22);
        v.gain.linearRampToValueAtTime(1, at + 0.5);
        sec.vibrato[p % sec.vibrato.length].connect(v).connect(o.detune);
      }
      const a = this.eq({ type: 'lowpass', f: f * 1.1, q: 0.6 });
      const b = this.eq({ type: 'lowpass', f: f * 1.6, q: 0.5 });
      const open = Math.min(9000, f * bright * (0.55 + 0.45 * vel));
      for (const [flt, k] of [[a, 1], [b, 1.35]] as const) {
        const q = flt.frequency;
        q.setValueAtTime(Math.max(180, f * 1.1), at);
        q.linearRampToValueAtTime(open * k, at + attack * 1.7);
        q.setTargetAtTime(open * k * 0.62, at + attack * 1.7, 0.12);
        q.setTargetAtTime(f * 1.4, end, 0.05);
      }
      const g = ctx.createGain();
      const peak = (0.5 * vel) / Math.sqrt(players);
      g.gain.value = 0;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(peak, at + attack);
      g.gain.setTargetAtTime(peak * 0.8, at + attack, 0.13);
      g.gain.setTargetAtTime(0, Math.max(at + attack + 0.02, end - 0.02), rel / 3);
      o.connect(a).connect(b).connect(g).connect(sec.input);
      o.start(at);
      o.stop(end + rel * 2);
    }
    this.breath(sec.input, t, Math.min(2600, f * 4), 0.05 * vel, 0.05);
  }

  /** Cordes : `tremolo` = nappe frémissante ; sinon coup d'archet (accord sec, trait). */
  strings(sec: Section, midi: number, t: number, dur: number, vel: number, tremolo: boolean): void {
    const { ctx, rnd } = this;
    const f = midiToFreq(midi);
    const n = tremolo ? 3 : 4;
    const attack = tremolo ? 0.12 : 0.022;
    const rel = tremolo ? 0.2 : 0.16;
    const end = t + dur;
    const lp = this.eq({ type: 'lowpass', f: Math.min(5200, f * 5 + 900), q: 0.4 });
    if (!tremolo) {
      const top = Math.min(6500, f * 7 + 1200);
      lp.frequency.setValueAtTime(top, t);
      lp.frequency.setTargetAtTime(top * 0.55, t + 0.04, 0.12);
    }
    const g = ctx.createGain();
    const peak = (0.3 * vel) / Math.sqrt(n);
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    if (!tremolo) g.gain.setTargetAtTime(peak * 0.72, t + attack, 0.1);
    g.gain.setTargetAtTime(0, Math.max(t + attack + 0.01, end - 0.03), rel / 3);
    lp.connect(g).connect(sec.input);
    for (let i = 0; i < n; i++) {
      const o = this.saw();
      o.frequency.value = f;
      o.detune.value = ((i + 0.5) / n - 0.5) * 22 + (rnd() - 0.5) * 6;
      if (sec.vibrato.length) sec.vibrato[i % sec.vibrato.length].connect(o.detune);
      const at = t + rnd() * 0.012;
      if (tremolo) {
        // chaque archet va et vient à sa vitesse : frémissement, pas vibreur de téléphone
        const am = ctx.createGain();
        am.gain.value = 0.62;
        const bow = ctx.createOscillator();
        bow.type = 'triangle';
        bow.frequency.value = 10.6 + rnd() * 2.8;
        const depth = ctx.createGain();
        depth.gain.value = 0.38;
        bow.connect(depth).connect(am.gain);
        bow.start(at);
        bow.stop(end + rel * 2);
        o.connect(am).connect(lp);
      } else o.connect(lp);
      o.start(at);
      o.stop(end + rel * 2);
    }
    if (!tremolo) this.breath(sec.input, t, Math.min(3000, f * 3), 0.09 * vel, 0.06);
  }

  /** Bois : flûte (sinus et souffle), anches (harmoniques choisies). Ils colorent les accords, sans dominer. */
  wood(sec: Section, midi: number, t: number, dur: number, vel: number, wave: PeriodicWave): void {
    const { ctx, rnd } = this;
    const o = ctx.createOscillator();
    o.setPeriodicWave(wave);
    o.frequency.value = midiToFreq(midi);
    o.detune.value = (rnd() - 0.5) * 8;
    if (sec.vibrato.length) sec.vibrato[0].connect(o.detune);
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.22 * vel, t + 0.03);
    g.gain.setTargetAtTime(0, Math.max(t + 0.05, t + dur - 0.03), 0.04);
    o.connect(g).connect(sec.input);
    o.start(t);
    o.stop(t + dur + 0.3);
  }

  timpani(sec: Section, midi: number, t: number, vel: number, ring: number): void {
    const { ctx } = this;
    const f = midiToFreq(midi);
    for (const [ratio, amp, decay] of [[1, 1, 0.55], [1.5, 0.5, 0.38], [1.99, 0.28, 0.27], [2.44, 0.14, 0.18]]) {
      const o = ctx.createOscillator();
      o.frequency.value = f * ratio;
      o.frequency.setValueAtTime(f * ratio * 1.035, t);
      o.frequency.setTargetAtTime(f * ratio, t, 0.03);
      const g = ctx.createGain();
      g.gain.value = 0;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.75 * amp * vel, t + 0.004);
      g.gain.setTargetAtTime(0, t + 0.006, decay * ring);
      o.connect(g).connect(sec.input);
      o.start(t);
      o.stop(t + decay * ring * 7);
    }
    this.breath(sec.input, t, 260, 0.9 * vel, 0.07, 0.6);
  }
}

function wave(ctx: BaseAudioContext, partials: number[]): PeriodicWave {
  const imag = new Float32Array(partials.length + 1);
  partials.forEach((a, i) => (imag[i + 1] = a));
  return ctx.createPeriodicWave(new Float32Array(imag.length), imag);
}

/** Pose sur le contexte la tranche `slice` (SLICE_BARS mesures) de la partition. */
function scoreSlice(ctx: OfflineAudioContext, slice: number): void {
  const S = new Stage(ctx, seeded(1893 + slice * 7919));
  const from = slice * SLICE_BARS * NM_BEATS_PER_BAR;
  const inSlice = (n: NmNote): boolean => n.beat >= from && n.beat < from + SLICE_BARS * NM_BEATS_PER_BAR;
  const { rnd } = S;
  const cut = (f: number): Eq => ({ type: 'lowpass', f, q: 0.5 });
  const low = (f: number): Eq => ({ type: 'highpass', f, q: 0.6 });
  const peak = (f: number, db: number, q = 1): Eq => ({ type: 'peaking', f, db, q });
  const each = (part: NmPart, fn: (midi: number, t: number, dur: number, index: number, beat: number) => void): void => {
    for (const n of parseBars(NM_SCORE[part]).filter(inSlice))
      n.midi.forEach((m, i) => fn(m, NM_LEAD_IN + (n.beat - from) * NM_BEAT_S, n.beats * NM_BEAT_S, i, n.beat));
  };
  /** Thème : appui sur le premier temps, notes longues tenues, détaché marqué ailleurs (accents « > » de la partition). */
  const accent = (beat: number): number => (beat % 4 === 0 ? 1 : beat % 1 === 0 ? 0.92 : 0.82);
  const held = (dur: number): number => (dur > NM_BEAT_S * 1.4 ? dur * 0.95 : dur * 0.84);

  // ── Le thème : cors III-IV et trompettes, au premier plan.
  const horns = S.section(1.25, -0.28, 0.9, [low(110), peak(430, 3, 0.9), cut(4600)], [4.6, 5.1], 5);
  each('hornsLow', (m, t, d, _i, b) => S.brass(horns, m, t, held(d), accent(b), 3, 9.5, 0.034));
  const trumpets = S.section(1.2, 0.12, 0.75, [low(200), peak(1300, 4, 0.8), peak(3200, 1, 0.9), cut(8500)], [5, 5.6], 7);
  each('trumpets', (m, t, d, _i, b) => S.brass(trumpets, m, t, held(d), accent(b) * (m >= 75 ? 0.62 : 1), 2, m >= 75 ? 7 : 13, 0.024));

  // ── Les accords : brefs et secs, ils laissent le thème sonner entre deux.
  const stab = (d: number): number => (d > NM_BEAT_S * 1.4 ? d * 0.95 : d * 0.72);
  const horns2 = S.section(0.5, -0.36, 0.9, [low(90), peak(430, 3, 0.9), cut(2600)]);
  each('hornsHigh', (m, t, d) => S.brass(horns2, m, t, stab(d), 0.8, 1, 6, 0.034));
  const bones = S.section(0.5, 0.36, 0.8, [low(80), peak(560, 3, 0.9), cut(4500)]);
  each('trombones', (m, t, d) => S.brass(bones, m, t, stab(d), 0.9, 2, 8, 0.028));

  const vib = [5.1, 5.5, 5.9, 6.3];
  const body = [peak(480, 2.5, 1), peak(1150, 1.5, 1), peak(2700, -3.5, 0.8)];
  const vn1 = S.section(0.95, -0.5, 0.85, [low(190), ...body, cut(7000)], vib, 9);
  const vn2 = S.section(0.75, -0.24, 0.85, [low(190), ...body, cut(6500)], vib, 9);
  const va = S.section(0.62, 0.2, 0.85, [low(120), ...body, cut(4200)], vib, 8);
  const vc = S.section(0.85, 0.42, 0.75, [low(60), peak(250, 2, 1), cut(3000)], vib, 7);
  const db = S.section(1.15, 0.52, 0.5, [low(36), peak(110, 2.5, 0.9), cut(1500)], [4.8, 5.2], 4);
  const bow = (sec: Section, vel: number) => (m: number, t: number, d: number): void => S.strings(sec, m, t, d < 0.3 ? d * 0.95 : stab(d), vel, false);
  each('violins1', bow(vn1, 0.95));
  each('violins2', bow(vn2, 0.9));
  each('violas', bow(va, 0.85));
  each('cellos', bow(vc, 0.95));
  each('basses', bow(db, 1));

  // ── Nappe en trémolo : l'harmonie tenue tout bas sous le thème.
  const pad = S.section(0.32, -0.1, 1, [low(220), ...body, cut(4500)], vib, 9);
  for (const n of parseBars(NM_HARMONY).filter(inSlice))
    for (const m of n.midi) S.strings(pad, m, NM_LEAD_IN + (n.beat - from) * NM_BEAT_S, n.beats * NM_BEAT_S, 0.8, true);

  // ── Bois.
  const woods = S.section(0.42, 0, 0.9, [low(150), cut(4200)], [5.3], 6);
  const flute = wave(ctx, [1, 0.22, 0.06]);
  const reed = wave(ctx, [0.7, 1, 0.8, 0.5, 0.3, 0.2, 0.1]);
  const clarinet = wave(ctx, [1, 0.05, 0.6, 0.05, 0.3, 0.04, 0.12]);
  const bassoon = wave(ctx, [0.6, 1, 0.9, 0.6, 0.35, 0.2, 0.12, 0.06]);
  each('flutes', (m, t, d) => S.wood(woods, m, t, stab(d), 0.7, flute));
  each('oboes', (m, t, d) => S.wood(woods, m, t, stab(d), 0.5, reed));
  each('clarinets', (m, t, d) => S.wood(woods, m, t, stab(d), 0.7, clarinet));
  each('bassoons', (m, t, d) => S.wood(woods, m, t, stab(d), 0.8, bassoon));

  // ── Timbales ; la blanche des mes. 17 et 25 est un roulement (« e2:16 »), en crescendo.
  const timp = S.section(0.8, -0.05, 0.7, [low(45), cut(1800)]);
  each('timpani', (m, t, d) => {
    if (d < NM_BEAT_S * 1.5) return S.timpani(timp, m, t, 0.95, 1);
    const hits = Math.round(d / (NM_BEAT_S / 4));
    for (let i = 0; i < hits; i++) S.timpani(timp, m, t + (i * d) / hits + rnd() * 0.004, 0.4 + (0.4 * i) / hits, 0.6);
  });
}

/** Ramène la crête à RENDER_PEAK et ferme la toute fin en fondu. */
function finish(b: AudioBuffer, peakTo: number, fade: number): AudioBuffer {
  let peak = 1e-6;
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  }
  const k = peakTo / peak;
  const n = Math.floor(fade * b.sampleRate);
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] *= i >= d.length - n ? (k * (d.length - 1 - i)) / Math.max(1, n) : k;
  }
  return b;
}

/** Rendu complet (null : navigateur sans rendu hors ligne ; le jeu continue sans orchestre). */
export async function renderOrchestra(): Promise<AudioBuffer | null> {
  const final = offline(2, NM_LEAD_IN + NM_LOOP_S + NM_TAIL_S);
  if (!final) return null;
  const rate = final.sampleRate;
  const dry = final.createBuffer(2, final.length, rate);
  const send = final.createBuffer(2, final.length, rate);
  const bars = SLICE_BARS * NM_BEATS_PER_BAR * NM_BEAT_S;
  for (let k = 0; k * SLICE_BARS < NM_BARS; k++) {
    const ctx = offline(4, NM_LEAD_IN + bars + SLICE_TAIL_S);
    if (!ctx) return null;
    scoreSlice(ctx, k);
    const part = await ctx.startRendering();
    const at = Math.round(k * bars * rate);
    for (let c = 0; c < 4; c++) {
      const from = part.getChannelData(c);
      const to = (c < 2 ? dry : send).getChannelData(c % 2);
      const n = Math.min(from.length, to.length - at);
      const fade = 0.3 * rate; // la queue de chaque tranche se ferme en fondu
      for (let i = 0; i < n; i++) to[at + i] += from[i] * Math.min(1, (from.length - 1 - i) / fade);
    }
  }
  // Mixage final : la salle, un peu moins d'aigus, et un compresseur doux qui lie les pupitres.
  const air = final.createBiquadFilter();
  air.type = 'highshelf';
  air.frequency.value = 5200;
  air.gain.value = -2;
  const glue = final.createDynamicsCompressor();
  glue.threshold.value = -16;
  glue.knee.value = 14;
  glue.ratio.value = 2.4;
  glue.attack.value = 0.02;
  glue.release.value = 0.22;
  air.connect(glue).connect(final.destination);
  const conv = final.createConvolver();
  conv.normalize = false;
  conv.buffer = hall(final, 1.7, seeded(1893));
  // La salle reste derrière le son direct : les triolets du thème doivent rester nets.
  const room = final.createGain();
  room.gain.value = 0.5;
  conv.connect(room).connect(air);
  for (const [buffer, to] of [[dry, air], [send, conv]] as const) {
    const src = final.createBufferSource();
    src.buffer = buffer;
    src.connect(to);
    src.start();
  }
  return finish(await final.startRendering(), RENDER_PEAK, 0.4);
}

/**
 * Foule : 22 voix sans paroles (syllabes tirées au hasard, deux formants chacune) et quelques sifflets doux au loin.
 * Boucle mono dont la fin est fondue dans le début.
 */
export async function renderCrowd(): Promise<AudioBuffer | null> {
  const overlap = 1;
  const ctx = offline(1, CROWD_S + overlap);
  if (!ctx) return null;
  const rnd = seeded(1789);
  const total = CROWD_S + overlap;
  const out = ctx.createBiquadFilter();
  out.type = 'lowpass';
  out.frequency.value = 2200;
  out.connect(ctx.destination);
  for (let v = 0; v < 22; v++) {
    const base = v % 2 ? 105 + rnd() * 45 : 180 + rnd() * 70;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = base;
    const g = ctx.createGain();
    g.gain.value = 0;
    const formants = [0, 1].map(() => {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 4;
      o.connect(f).connect(g);
      return f;
    });
    g.connect(out);
    let t = rnd() * 0.4;
    while (t < total) {
      const len = 0.12 + rnd() * 0.2;
      o.frequency.setTargetAtTime(base * (0.88 + rnd() * 0.34), t, 0.05);
      formants[0].frequency.setTargetAtTime(320 + rnd() * 450, t, 0.03);
      formants[1].frequency.setTargetAtTime(850 + rnd() * 900, t, 0.03);
      g.gain.setTargetAtTime(0.25 + rnd() * 0.5, t, 0.03);
      g.gain.setTargetAtTime(0.03, t + len, 0.04);
      t += len + 0.05 + (rnd() < 0.2 ? rnd() * 0.9 : 0);
    }
    o.start();
  }
  for (const at of [1.6, 4.9, 7.2]) {
    const o = ctx.createOscillator();
    const f = 1050 + rnd() * 250;
    o.frequency.setValueAtTime(f, at);
    o.frequency.linearRampToValueAtTime(f * 1.25, at + 0.18);
    o.frequency.linearRampToValueAtTime(f * 0.95, at + 0.5);
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.35, at + 0.08);
    g.gain.setTargetAtTime(0, at + 0.36, 0.05);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + 0.9);
  }
  const b = await ctx.startRendering();
  const d = b.getChannelData(0);
  const body = Math.floor(CROWD_S * b.sampleRate);
  const n = d.length - body;
  for (let i = 0; i < n; i++) {
    const x = i / n;
    d[i] = d[i] * Math.sqrt(x) + d[body + i] * Math.sqrt(1 - x);
  }
  return finish(b, 0.8, 0);
}
