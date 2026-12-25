/**
 * Briques de synthèse ponctuelles (notes, bruits, percussions) partagées par Music et les SFX.
 * Chaque voix crée ses nœuds, s'arrête d'elle-même et se déconnecte à la fin (`onended`).
 * Le budget de polyphonie (VoiceBudget) est respecté : au-delà, la note est ignorée.
 */
import { midiToFreq, type VoiceBudget } from './audioMath';
import type { DrumKit, InstrumentId } from './themes';

/** Buffer de bruit blanc partagé (2 s), créé une fois par contexte. */
const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseCache.get(ctx);
  if (!b) {
    const len = Math.floor(ctx.sampleRate * 2);
    b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    // LCG déterministe : pas besoin de Math.random, et rendu identique d'une session à l'autre.
    let seed = 0x2f6b1a3d;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      d[i] = seed / 2147483648 - 1;
    }
    noiseCache.set(ctx, b);
  }
  return b;
}

/** Courbe d'onde « pulse 25 % » partagée (PeriodicWave). */
const pulseCache = new WeakMap<BaseAudioContext, PeriodicWave>();
function pulseWave(ctx: BaseAudioContext): PeriodicWave {
  let w = pulseCache.get(ctx);
  if (!w) {
    const n = 24;
    const real = new Float32Array(n);
    const imag = new Float32Array(n);
    for (let k = 1; k < n; k++) {
      // Série de Fourier d'un train d'impulsions de rapport cyclique 0.25.
      imag[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.25);
    }
    w = ctx.createPeriodicWave(real, imag);
    pulseCache.set(ctx, w);
  }
  return w;
}

/** Ondes à quelques harmoniques (amplitudes à partir de la fondamentale), une par timbre et par contexte. */
const RECORDER = [1, 0.12, 0.09, 0.02] as const;
const PIANO = [1, 0.55, 0.32, 0.2, 0.12, 0.07, 0.03] as const;
const softCache = new WeakMap<BaseAudioContext, Map<readonly number[], PeriodicWave>>();
function softWave(ctx: BaseAudioContext, amps: readonly number[]): PeriodicWave {
  let m = softCache.get(ctx);
  if (!m) softCache.set(ctx, (m = new Map()));
  let w = m.get(amps);
  if (!w) {
    const imag = new Float32Array(amps.length + 1);
    amps.forEach((a, i) => (imag[i + 1] = a));
    w = ctx.createPeriodicWave(new Float32Array(imag.length), imag);
    m.set(amps, w);
  }
  return w;
}

/** Voix d'homme : la note est prise un peu par en dessous, puis vibre (cents). Une courbe par chanteur, partagée. */
const VOICE_CURVE_S = 2;
function voiceCurve(offset: number, rate: number): Float32Array {
  const c = new Float32Array(161);
  for (let i = 0; i < c.length; i++) {
    const t = (i / (c.length - 1)) * VOICE_CURVE_S;
    c[i] = offset - 45 * Math.exp(-t / 0.045) + 9 * Math.min(1, t / 0.5) * Math.sin(2 * Math.PI * rate * t);
  }
  return c;
}
const VOICE_CURVES = [voiceCurve(-6, 4.7), voiceCurve(6, 5.3)];

export interface VoiceTarget {
  ctx: AudioContext;
  out: AudioNode;
  budget: VoiceBudget;
}

/** Libère la voix et déconnecte tous les nœuds quand `src` se termine. */
function cleanup(t: VoiceTarget, src: AudioScheduledSourceNode, nodes: AudioNode[], voices: number): void {
  src.onended = () => {
    for (const n of nodes) n.disconnect();
    t.budget.release(voices);
  };
}

/** Enveloppe ADSR simplifiée sur un GainNode. */
function envelope(g: GainNode, t0: number, peak: number, attack: number, hold: number, release: number): number {
  const p = g.gain;
  // Gain à 0 AVANT la 1re automatisation : sinon le GainNode vaut 1 par défaut et l'oscillateur (démarrage
  // sous-échantillon) laisse passer un échantillon plein pot → clic d'un échantillon (mesuré jusqu'à −4,5 dBFS).
  p.value = 0;
  p.setValueAtTime(0.0001, t0);
  p.linearRampToValueAtTime(peak, t0 + attack);
  p.setValueAtTime(peak, t0 + attack + hold);
  p.exponentialRampToValueAtTime(0.0001, t0 + attack + hold + release);
  return t0 + attack + hold + release + 0.02;
}

/** Niveau crête de base d'une note (avant vélocité et correction par instrument). */
const NOTE_PEAK = 0.15;

/**
 * Joue une note d'instrument. `dur` = durée nominale (s). Renvoie false si budget plein.
 * Toutes les notes ont une enveloppe (attaque ≥ 3 ms, relâche exponentielle) : aucun clic.
 */
export function playNote(t: VoiceTarget, instrument: InstrumentId, midi: number, time: number, dur: number, vel: number): boolean {
  const { ctx } = t;
  const f = midiToFreq(midi);
  if (instrument === 'mandolin') {
    // Trémolo de médiator : notes très courtes répétées toutes les triples croches.
    const pick = 0.055;
    const count = Math.max(1, Math.min(8, Math.round(dur / pick)));
    let ok = false;
    for (let i = 0; i < count; i++) {
      ok = pluck(t, f, time + i * pick, pick * 1.4, vel * (i === 0 ? 1 : 0.7)) || ok;
    }
    return ok;
  }
  if (instrument === 'bell') return bell(t, f, time, dur, vel);
  // Lames et tiges frappées : fondamentale en sinus + un partiel très bref (l'attaque), jamais de carré ni de scie.
  if (instrument === 'musicbox') return struck(t, f, time, Math.min(0.75, Math.max(0.34, dur * 1.5)), 0.2 * vel, 4, 0.2, 0.05);
  if (instrument === 'xylo') return struck(t, f, time, 0.22, 0.25 * vel, 3, 0.3, 0.025);
  if (instrument === 'toypiano') return struck(t, f, time, Math.min(0.55, Math.max(0.18, dur * 1.4)), 0.2 * vel, 2, 0.4, 0.08);
  if (instrument === 'roundbass') return struck(t, f, time, Math.min(0.6, Math.max(0.2, dur * 1.2)), 0.23 * vel, 3, 0.35, 0.2);

  // Cour d'école et swing : timbres à un seul oscillateur (une voix du budget chacun).
  if (instrument === 'metallo') return struck(t, f, time, Math.min(0.62, Math.max(0.36, dur * 1.5)), 0.215 * vel, 4, 0.28, 0.07);
  if (instrument === 'upright') return struck(t, f, time, Math.min(0.55, Math.max(0.26, dur)), 0.26 * vel, 2, 0.6, 0.35);
  if (instrument === 'schoolbell') return schoolBell(t, f * 2, time, dur, 0.09 * vel);

  const twoOsc = instrument === 'accordion' || instrument === 'barrel' || instrument === 'hurdy' || instrument === 'synth' || instrument === 'choir';
  const voices = twoOsc ? 2 : 1;
  if (!t.budget.acquire(voices)) return false;
  const g = ctx.createGain();
  const o1 = ctx.createOscillator();
  const nodes: AudioNode[] = [o1, g];
  let head: AudioNode = g;
  let peak = NOTE_PEAK * vel;
  let attack = 0.006;
  let release = 0.06;
  /** Filtre passe-bas / passe-bande optionnel (créé à la demande). */
  const filter = (type: BiquadFilterType, freq: number, q: number): BiquadFilterNode => {
    const bf = ctx.createBiquadFilter();
    bf.type = type;
    bf.frequency.setValueAtTime(Math.min(freq, 12000), time);
    bf.Q.value = q;
    bf.connect(g);
    head = bf;
    nodes.push(bf);
    return bf;
  };
  switch (instrument) {
    case 'square':
      o1.type = 'square';
      peak *= 0.6;
      break;
    case 'pulse':
      o1.setPeriodicWave(pulseWave(ctx));
      peak *= 0.7;
      break;
    case 'triangle':
      o1.type = 'triangle';
      peak *= 1.5;
      break;
    case 'flute':
      o1.type = 'triangle';
      attack = 0.035;
      release = 0.14;
      peak *= 1.2;
      break;
    case 'recorder': {
      // Flûte à bec : presque un sinus, un souffle de hauteur à l'attaque.
      o1.setPeriodicWave(softWave(ctx, RECORDER));
      o1.detune.setValueAtTime(-35, time);
      o1.detune.linearRampToValueAtTime(0, time + 0.04);
      attack = 0.018;
      release = 0.07;
      peak *= 0.74;
      break;
    }
    case 'piano': {
      // Piano droit : le marteau est clair, puis la corde s'assombrit et s'éteint tant que la touche est tenue.
      o1.setPeriodicWave(softWave(ctx, PIANO));
      const bf = filter('lowpass', Math.min(f * 7, 3600), 0.3);
      bf.frequency.setTargetAtTime(f * 2.2, time + 0.01, 0.12);
      const fade = ctx.createGain();
      fade.gain.setValueAtTime(1, time);
      fade.gain.setTargetAtTime(0.12, time + 0.01, 0.28);
      fade.connect(bf);
      head = fade;
      nodes.push(fade);
      attack = 0.004;
      release = 0.09;
      peak *= 1.5;
      break;
    }
    case 'muted': {
      // Trompette bouchée : bosse nasale de la sourdine vers 1,3 kHz, rien au-dessus de 2,6 kHz, attaque un peu par en dessous.
      o1.type = 'sawtooth';
      o1.detune.setValueAtTime(-40, time);
      o1.detune.linearRampToValueAtTime(0, time + 0.05);
      const lp = filter('lowpass', 2600, 0.5);
      const mute = ctx.createBiquadFilter();
      mute.type = 'peaking';
      mute.frequency.value = 1300;
      mute.Q.value = 1.1;
      mute.gain.value = 7;
      mute.connect(lp);
      head = mute;
      nodes.push(mute);
      attack = 0.014;
      release = 0.06;
      peak *= 0.68;
      break;
    }
    case 'saw':
      o1.type = 'sawtooth';
      peak *= 0.55;
      break;
    case 'accordion':
    case 'hurdy': {
      o1.type = 'sawtooth';
      if (instrument === 'hurdy') filter('bandpass', 1100, 0.9);
      else filter('lowpass', 2400, 0.7);
      attack = 0.025;
      release = 0.08;
      peak *= instrument === 'hurdy' ? 0.85 : 0.5;
      break;
    }
    case 'barrel':
      o1.type = 'square';
      attack = 0.012;
      release = 0.05;
      peak *= 0.4;
      break;
    case 'brass': {
      // Cuivre : scie, filtre qui « s'ouvre » à l'attaque (souffle) puis se pose.
      o1.type = 'sawtooth';
      const bf = filter('lowpass', f * 1.5, 1.2);
      bf.frequency.linearRampToValueAtTime(Math.min(f * 7, 6000), time + 0.04);
      bf.frequency.setTargetAtTime(Math.min(f * 4, 4000), time + 0.05, 0.08);
      attack = 0.03;
      release = 0.09;
      peak *= 0.6;
      break;
    }
    case 'cornet': {
      // Cornet / trompette de rue : comme `brass`, plus rond (filtre plafonné à 3 kHz).
      o1.type = 'sawtooth';
      const bf = filter('lowpass', f * 1.5, 0.9);
      bf.frequency.linearRampToValueAtTime(Math.min(f * 5, 3000), time + 0.035);
      bf.frequency.setTargetAtTime(Math.min(f * 3.2, 2400), time + 0.045, 0.08);
      attack = 0.018;
      release = 0.08;
      peak *= 0.75;
      break;
    }
    case 'trombone': {
      // Trombone : la coulisse arrive par en dessous en 70 ms, timbre sombre.
      o1.type = 'sawtooth';
      o1.detune.setValueAtTime(-90, time);
      o1.detune.linearRampToValueAtTime(0, time + 0.07);
      const bf = filter('lowpass', f * 1.5, 0.9);
      bf.frequency.linearRampToValueAtTime(Math.min(f * 6, 2000), time + 0.05);
      bf.frequency.setTargetAtTime(Math.min(f * 4, 1500), time + 0.06, 0.1);
      attack = 0.025;
      release = 0.08;
      peak *= 0.85;
      break;
    }
    case 'choir': {
      // Deux chanteurs sur « oh » : formant vers 480 Hz, rien au-dessus de la voix (passe-bas).
      o1.type = 'sawtooth';
      const lp = filter('lowpass', 950, 0.8);
      const formant = ctx.createBiquadFilter();
      formant.type = 'peaking';
      formant.frequency.value = 480;
      formant.Q.value = 1.6;
      formant.gain.value = 9;
      formant.connect(lp);
      head = formant;
      nodes.push(formant);
      attack = 0.05;
      release = 0.12;
      peak *= 0.55;
      break;
    }
    case 'cabrette':
      // Cabrette (cornemuse auvergnate) : anche nasillarde = scie dans un passe-bande serré.
      o1.type = 'sawtooth';
      filter('bandpass', Math.max(900, f * 2.5), 1.6);
      attack = 0.012;
      release = 0.04;
      peak *= 1.1;
      break;
    case 'synth':
      // Lead synthpop : deux scies désaccordées, passe-bas doux.
      o1.type = 'sawtooth';
      filter('lowpass', Math.min(f * 6, 3200), 1);
      attack = 0.008;
      release = 0.1;
      peak *= 0.42;
      break;
    case 'tuba':
      o1.type = 'sawtooth';
      filter('lowpass', Math.min(f * 3, 700), 0.7);
      attack = 0.02;
      release = 0.07;
      peak *= 1.3;
      break;
    case 'synthbass': {
      o1.type = 'sawtooth';
      const bf = filter('lowpass', 1600, 2);
      bf.frequency.setTargetAtTime(Math.max(180, f * 3), time + 0.005, 0.05);
      attack = 0.004;
      release = 0.05;
      peak *= 0.95;
      break;
    }
    case 'guitar': {
      // Guitare (pompe) : attaque sèche, décroissance rapide.
      o1.type = 'sawtooth';
      filter('lowpass', Math.min(f * 5, 2600), 0.8);
      attack = 0.003;
      release = 0.12;
      peak *= 0.5;
      dur = Math.min(dur, 0.16);
      break;
    }
    case 'clarinet':
      // Clarinette : harmoniques impaires (carré) adoucies.
      o1.type = 'square';
      filter('lowpass', Math.min(f * 4, 2200), 0.7);
      attack = 0.03;
      release = 0.08;
      peak *= 0.7;
      break;
    case 'drone':
      // Bourdon de vielle / cabrette : grave, doux, fondu long (pas de trou entre deux mesures).
      o1.type = 'sawtooth';
      filter('lowpass', 700, 0.6);
      attack = 0.06;
      release = 0.12;
      peak *= 0.5;
      break;
    default:
      o1.type = 'square';
      peak *= 0.6;
  }
  o1.frequency.value = f;
  o1.connect(head);
  let o2: OscillatorNode | null = null;
  if (twoOsc) {
    o2 = ctx.createOscillator();
    nodes.push(o2);
    if (instrument === 'barrel') {
      o2.type = 'sine';
      o2.frequency.value = f * 2; // jeu de flûte à l'octave
    } else if (instrument === 'choir') {
      o2.type = 'sawtooth';
      o2.frequency.value = f;
      o1.detune.setValueCurveAtTime(VOICE_CURVES[0], time, VOICE_CURVE_S);
      o2.detune.setValueCurveAtTime(VOICE_CURVES[1], time, VOICE_CURVE_S);
    } else {
      o2.type = 'sawtooth';
      o2.frequency.value = f;
      const cents = instrument === 'synth' ? 7 : 9; // anches désaccordées (effet « musette »)
      o2.detune.value = cents;
      o1.detune.value = -cents;
    }
    o2.connect(head);
  }
  g.connect(t.out);
  const hold = Math.max(0, dur - attack - release * 0.5);
  const end = envelope(g, time, peak, attack, hold, release);
  o1.start(time);
  o1.stop(end);
  if (o2) {
    o2.start(time);
    o2.stop(end);
  }
  cleanup(t, o1, nodes, voices);
  return true;
}

function pluck(t: VoiceTarget, f: number, time: number, dur: number, vel: number): boolean {
  if (!t.budget.acquire(1)) return false;
  const { ctx } = t;
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = f;
  const g = ctx.createGain();
  o.connect(g).connect(t.out);
  const p = g.gain;
  p.value = 0; // pas d'échantillon parasite avant l'enveloppe (cf. envelope)
  p.setValueAtTime(0.0001, time);
  p.linearRampToValueAtTime(0.22 * vel, time + 0.003);
  p.exponentialRampToValueAtTime(0.0001, time + dur);
  o.start(time);
  o.stop(time + dur + 0.02);
  cleanup(t, o, [o, g], 1);
  return true;
}

/** Ondes « lame frappée » (fondamentale + un partiel), une par timbre et par contexte. */
const struckCache = new WeakMap<BaseAudioContext, Map<number, PeriodicWave>>();
function struckWave(ctx: BaseAudioContext, ratio: number, amt: number): PeriodicWave {
  let m = struckCache.get(ctx);
  if (!m) struckCache.set(ctx, (m = new Map()));
  let w = m.get(ratio * 100 + amt);
  if (!w) {
    const imag = new Float32Array(ratio + 1);
    imag[1] = 1;
    imag[ratio] = amt;
    w = ctx.createPeriodicWave(new Float32Array(ratio + 1), imag);
    m.set(ratio * 100 + amt, w);
  }
  return w;
}

/**
 * Lame frappée : fondamentale `f` éteinte en `len` s, plus un partiel `ratio` × f (niveau relatif `amt`) que le
 * passe-bas referme avec une constante de temps `ping` (s). Un seul oscillateur, donc une seule voix du budget ;
 * filtre plafonné à 3,5 kHz : rien de strident, même au dernier tour.
 */
function struck(t: VoiceTarget, f: number, time: number, len: number, peak: number, ratio: number, amt: number, ping: number): boolean {
  if (!t.budget.acquire(1)) return false;
  const { ctx } = t;
  const o = ctx.createOscillator();
  o.setPeriodicWave(struckWave(ctx, ratio, amt));
  o.frequency.value = f;
  const bf = ctx.createBiquadFilter();
  bf.type = 'lowpass';
  bf.Q.value = 0;
  bf.frequency.setValueAtTime(Math.min(f * ratio * 1.6, 3500), time);
  bf.frequency.setTargetAtTime(f * 1.6, time + 0.01, ping);
  const g = ctx.createGain();
  o.connect(bf).connect(g).connect(t.out);
  const p = g.gain;
  p.value = 0; // pas d'échantillon parasite avant l'enveloppe (cf. envelope)
  p.setValueAtTime(0.0001, time);
  p.linearRampToValueAtTime(peak, time + 0.004);
  // Décroissance arrêtée à 4 % puis refermée en 15 ms : la lame chante sans retenir une voix du budget.
  p.exponentialRampToValueAtTime(peak * 0.04, time + len);
  p.linearRampToValueAtTime(0.0001, time + len + 0.015);
  o.start(time);
  o.stop(time + len + 0.02);
  cleanup(t, o, [o, bf, g], 1);
  return true;
}

/** Sonnette électrique d'école, feutrée : un timbre frappé 15 fois par seconde. */
function schoolBell(t: VoiceTarget, f: number, time: number, dur: number, peak: number): boolean {
  if (!t.budget.acquire(1)) return false;
  const { ctx } = t;
  const o = ctx.createOscillator();
  o.setPeriodicWave(struckWave(ctx, 2, 0.3));
  o.frequency.value = f;
  const g = ctx.createGain();
  o.connect(g).connect(t.out);
  const p = g.gain;
  p.value = 0; // pas d'échantillon parasite avant l'enveloppe (cf. envelope)
  const hit = 1 / 15;
  const hits = Math.max(1, Math.round(dur / hit));
  p.setValueAtTime(0.0001, time);
  for (let i = 0; i < hits; i++) {
    p.linearRampToValueAtTime(peak, time + i * hit + 0.006);
    if (i < hits - 1) p.linearRampToValueAtTime(peak * 0.35, time + (i + 1) * hit);
  }
  const end = time + (hits - 1) * hit + 0.35;
  p.exponentialRampToValueAtTime(0.0001, end);
  o.start(time);
  o.stop(end + 0.02);
  cleanup(t, o, [o, g], 1);
  return true;
}

function bell(t: VoiceTarget, f: number, time: number, dur: number, vel: number): boolean {
  if (!t.budget.acquire(2)) return false;
  const { ctx } = t;
  const g = ctx.createGain();
  const o1 = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  o1.type = 'sine';
  o2.type = 'sine';
  o1.frequency.value = f;
  o2.frequency.value = f * 2.76; // partiel inharmonique de cloche
  const g2 = ctx.createGain();
  g2.gain.value = 0.35;
  o1.connect(g);
  o2.connect(g2).connect(g);
  g.connect(t.out);
  const len = Math.max(0.5, dur * 1.5);
  const p = g.gain;
  p.value = 0; // pas d'échantillon parasite avant l'enveloppe (cf. envelope)
  p.setValueAtTime(0.0001, time);
  p.linearRampToValueAtTime(0.25 * vel, time + 0.004);
  p.exponentialRampToValueAtTime(0.0001, time + len);
  o1.start(time);
  o2.start(time);
  o1.stop(time + len + 0.02);
  o2.stop(time + len + 0.02);
  cleanup(t, o1, [o1, o2, g, g2], 2);
  return true;
}

/** Bruit filtré ponctuel (balayage de fréquence optionnel). */
export function noiseBurst(
  t: VoiceTarget,
  time: number,
  dur: number,
  vel: number,
  filter: BiquadFilterType,
  f0: number,
  f1: number = f0,
  q = 1,
  attack = 0.002,
): boolean {
  if (!t.budget.acquire(1)) return false;
  const { ctx } = t;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = true;
  const bf = ctx.createBiquadFilter();
  bf.type = filter;
  bf.Q.value = q;
  bf.frequency.setValueAtTime(f0, time);
  if (f1 !== f0) bf.frequency.exponentialRampToValueAtTime(Math.max(20, f1), time + dur);
  const g = ctx.createGain();
  src.connect(bf).connect(g).connect(t.out);
  const p = g.gain;
  p.value = 0; // pas d'échantillon parasite avant l'enveloppe (cf. envelope)
  p.setValueAtTime(0.0001, time);
  p.linearRampToValueAtTime(vel, time + attack);
  p.exponentialRampToValueAtTime(0.0001, time + dur);
  // Décalage aléatoire dans le buffer : deux bruits consécutifs ne sonnent pas identiques.
  src.start(time, Math.random() * 1.5);
  src.stop(time + dur + 0.02);
  cleanup(t, src, [src, bf, g], 1);
  return true;
}

/** Oscillateur ponctuel avec glissando (f0 → f1) et enveloppe percussive. */
export function sweep(
  t: VoiceTarget,
  type: OscillatorType,
  time: number,
  dur: number,
  vel: number,
  f0: number,
  f1: number = f0,
  attack = 0.004,
): boolean {
  if (!t.budget.acquire(1)) return false;
  const { ctx } = t;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, time);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), time + dur);
  const g = ctx.createGain();
  o.connect(g).connect(t.out);
  const p = g.gain;
  p.value = 0; // pas d'échantillon parasite avant l'enveloppe (cf. envelope)
  p.setValueAtTime(0.0001, time);
  p.linearRampToValueAtTime(vel, time + attack);
  p.exponentialRampToValueAtTime(0.0001, time + dur);
  o.start(time);
  o.stop(time + dur + 0.02);
  cleanup(t, o, [o, g], 1);
  return true;
}

/** Percussions synthétiques (sinus balayé + bruits filtrés). */
export function drum(t: VoiceTarget, kind: 'kick' | 'snare' | 'hat' | 'crash', time: number, vel: number, kit: DrumKit = 'arcade'): boolean {
  if (kit === 'toy') return toyDrum(t, kind, time, vel);
  if (kit === 'street') return streetDrum(t, kind, time, vel);
  if (kit === 'school') return schoolDrum(t, kind, time, vel);
  if (kit === 'brushes') return brushDrum(t, kind, time, vel);
  switch (kind) {
    case 'kick':
      return sweep(t, 'sine', time, 0.18, 0.5 * vel, 140, 42, 0.003);
    case 'snare':
      return noiseBurst(t, time, 0.12, 0.2 * vel, 'bandpass', 2200, 1600, 0.8);
    case 'hat':
      return noiseBurst(t, time, 0.035, 0.07 * vel, 'highpass', 7500);
    case 'crash':
      return noiseBurst(t, time, 0.9, 0.09 * vel, 'highpass', 5000, 4000, 0.7, 0.004);
  }
}

/** Percussions jouets : petite caisse, tambour de fer-blanc mat, tic-tac de bois, cymbale feutrée. */
function toyDrum(t: VoiceTarget, kind: 'kick' | 'snare' | 'hat' | 'crash', time: number, vel: number): boolean {
  switch (kind) {
    case 'kick':
      return sweep(t, 'sine', time, 0.16, 0.32 * vel, 170, 62, 0.003);
    case 'snare': {
      const skin = sweep(t, 'sine', time, 0.09, 0.16 * vel, 330, 210, 0.003);
      return noiseBurst(t, time, 0.09, 0.2 * vel, 'bandpass', 1700, 1300, 0.9) || skin;
    }
    case 'hat':
      return sweep(t, 'sine', time, 0.03, 0.07 * vel, 1250, 1000, 0.002);
    case 'crash':
      return noiseBurst(t, time, 0.6, 0.06 * vel, 'bandpass', 4200, 3000, 0.6, 0.006);
  }
}

/** Batterie de rue : grosse caisse ronde et longue, tambour à peau, petites cymbales à main feutrées. */
function streetDrum(t: VoiceTarget, kind: 'kick' | 'snare' | 'hat' | 'crash', time: number, vel: number): boolean {
  switch (kind) {
    case 'kick':
      return sweep(t, 'sine', time, 0.26, 0.46 * vel, 105, 48, 0.005);
    case 'snare': {
      const skin = sweep(t, 'sine', time, 0.08, 0.13 * vel, 260, 180, 0.003);
      return noiseBurst(t, time, 0.1, 0.17 * vel, 'bandpass', 1800, 1400, 0.8) || skin;
    }
    case 'hat':
      return noiseBurst(t, time, 0.06, 0.05 * vel, 'bandpass', 4200, 3600, 0.9);
    case 'crash':
      return noiseBurst(t, time, 0.7, 0.06 * vel, 'bandpass', 4000, 3000, 0.6, 0.006);
  }
}

/** Cour d'école : petite grosse caisse, claquements de mains, claves de bois ; le refrain s'ouvre sur un tintement de sonnette. */
function schoolDrum(t: VoiceTarget, kind: 'kick' | 'snare' | 'hat' | 'crash', time: number, vel: number): boolean {
  switch (kind) {
    case 'kick':
      return sweep(t, 'sine', time, 0.18, 0.4 * vel, 150, 58, 0.004);
    case 'snare': {
      // Deux mains pas tout à fait ensemble.
      const first = noiseBurst(t, time, 0.03, 0.2 * vel, 'bandpass', 1300, 1300, 1.4);
      return noiseBurst(t, time + 0.014, 0.11, 0.34 * vel, 'bandpass', 1250, 1050, 1.4) || first;
    }
    case 'hat':
      return sweep(t, 'sine', time, 0.045, 0.09 * vel, 980, 900, 0.002);
    case 'crash':
      return schoolBell(t, 1174.7, time, 0.4, 0.05 * vel);
  }
}

/** Balais de jazz : grosse caisse effleurée, balai frotté sur la peau, ride feutrée, cymbale qui gonfle. */
function brushDrum(t: VoiceTarget, kind: 'kick' | 'snare' | 'hat' | 'crash', time: number, vel: number): boolean {
  switch (kind) {
    case 'kick':
      return sweep(t, 'sine', time, 0.16, 0.3 * vel, 95, 50, 0.006);
    case 'snare':
      return noiseBurst(t, time, 0.17, 0.2 * vel, 'bandpass', 1900, 2600, 0.7, 0.014);
    case 'hat':
      return noiseBurst(t, time, 0.1, 0.055 * vel, 'bandpass', 5200, 4600, 0.9, 0.003);
    case 'crash':
      return noiseBurst(t, time, 0.8, 0.05 * vel, 'bandpass', 3800, 3000, 0.6, 0.03);
  }
}
