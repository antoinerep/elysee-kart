/**
 * Instruments acoustiques de la musique du menu, calculés en JavaScript pur (sans Web Audio, donc testables sous Node).
 * Chaque fonction rend UNE note dans un Float32Array mono ; `MenuMusic` les garde en mémoire et les rejoue.
 *
 * - Cordes pincées (guitare nylon, harpe, contrebasse, pizzicato) : Karplus-Strong accordé (passe-tout fractionnaire),
 *   point d'attaque, deux polarisations légèrement désaccordées, résonances de caisse, bruit de doigt.
 * - Piano feutré : partiels inharmoniques, deux cordes par note, chaque partiel s'éteint à sa vitesse, choc du marteau.
 * - Accordéon, clarinette, flûte : harmoniques choisies, souffle, vibrato qui n'arrive qu'une fois la note posée.
 * - Balais et grosse caisse effleurée : bruit filtré.
 */
import { midiToFreq } from '../audioMath';

export type MenuInstrument = 'guitar' | 'piano' | 'bass' | 'accordion' | 'harp' | 'pizz' | 'clarinet' | 'flute' | 'tap' | 'swirl' | 'kick';

/** Une note à calculer (`sec` secondes à `rate` Hz). */
export interface NoteSpec {
  key: string;
  inst: MenuInstrument;
  midi: number;
  sec: number;
  rate: number;
}

/** Tirages reproductibles. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

type Biquad = readonly [b0: number, b1: number, b2: number, a1: number, a2: number];

function biquad(type: 'peak' | 'low' | 'high' | 'band', rate: number, f: number, q: number, db = 0): Biquad {
  const w = (2 * Math.PI * Math.min(f, rate * 0.45)) / rate;
  const c = Math.cos(w);
  const al = Math.sin(w) / (2 * q);
  if (type === 'peak') {
    const A = Math.pow(10, db / 40);
    const a0 = 1 + al / A;
    return [(1 + al * A) / a0, (-2 * c) / a0, (1 - al * A) / a0, (-2 * c) / a0, (1 - al / A) / a0];
  }
  const a0 = 1 + al;
  const a1 = (-2 * c) / a0;
  const a2 = (1 - al) / a0;
  if (type === 'low') return [(1 - c) / 2 / a0, (1 - c) / a0, (1 - c) / 2 / a0, a1, a2];
  if (type === 'high') return [(1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, a1, a2];
  return [al / a0, 0, -al / a0, a1, a2];
}

function filter(d: Float32Array, [b0, b1, b2, a1, a2]: Biquad): void {
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < d.length; i++) {
    const x = d[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    d[i] = y;
  }
}

interface Pluck {
  /** Extinction à 60 dB (s) au la2 (110 Hz) ; elle raccourcit vers l'aigu. */
  t60: number;
  /** Étouffement des aigus à chaque aller-retour de la corde (0..0,5). */
  damp: number;
  /** Largeur de l'attaque (s) : la pulpe du doigt est large, donc douce. */
  soft: number;
  /** Point d'attaque, en fraction de la corde. */
  at: number;
  /** Part de bruit dans l'attaque, et niveau du choc du doigt sur la caisse. */
  grain: number;
  thump: number;
  /** Écart (cents) entre les deux polarisations de la corde. */
  beat: number;
  body: readonly (readonly ['peak' | 'low' | 'high', f: number, q: number, db: number])[];
}

const GUITAR: Pluck = {
  t60: 7, damp: 0.13, soft: 0.0002, at: 0.21, grain: 0.35, thump: 0.12, beat: 1.6,
  body: [['high', 75, 0.7, 0], ['peak', 108, 3, 4], ['peak', 215, 2.4, 3.5], ['peak', 430, 1.6, 2], ['peak', 1500, 0.8, -2.5], ['low', 4800, 0.7, 0]],
};
const HARP: Pluck = {
  t60: 11, damp: 0.1, soft: 0.00026, at: 0.4, grain: 0.15, thump: 0.05, beat: 1.2,
  body: [['high', 90, 0.7, 0], ['peak', 260, 1.4, 3], ['peak', 700, 1, 1.5], ['low', 5200, 0.7, 0]],
};
const BASS: Pluck = {
  t60: 4.2, damp: 0.22, soft: 0.0006, at: 0.27, grain: 0.3, thump: 0.3, beat: 2.2,
  body: [['high', 36, 0.7, 0], ['peak', 98, 2, 4], ['peak', 190, 1.6, 4], ['peak', 620, 1.2, 2.5], ['low', 1900, 0.7, 0]],
};
const PIZZ: Pluck = {
  t60: 0.95, damp: 0.25, soft: 0.0003, at: 0.18, grain: 0.35, thump: 0.18, beat: 2,
  body: [['high', 80, 0.7, 0], ['peak', 240, 1.8, 4], ['peak', 480, 1.6, 2.5], ['peak', 1100, 1, 1], ['low', 3600, 0.7, 0]],
};

/** Une corde de Karplus-Strong ajoutée à `out`. */
function string(out: Float32Array, rate: number, f: number, p: Pluck, gain: number, rnd: () => number): void {
  const period = rate / f;
  const s = p.damp;
  let whole = Math.floor(period - s);
  let frac = period - s - whole;
  if (frac < 0.2) {
    whole--;
    frac++;
  }
  const ap = (1 - frac) / (1 + frac);
  const t60 = p.t60 * Math.pow(110 / f, 0.45);
  const g = Math.pow(10, -3 / (f * t60));
  // Attaque : une bosse douce plus un peu de grain, moins la même décalée (point d'attaque).
  const n = Math.ceil(period);
  const exc = new Float32Array(n);
  const width = Math.max(3, Math.min(n * 0.8, p.soft * 4 * rate));
  let lp = 0;
  const k = 1 - Math.exp(-1 / (p.soft * rate));
  for (let i = 0; i < n; i++) {
    lp += k * (rnd() * 2 - 1 - lp);
    exc[i] = (i < width ? 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / width) : 0) + lp * p.grain;
  }
  const off = Math.max(1, Math.round(n * p.at));
  const line = new Float32Array(whole);
  let mean = 0;
  for (let i = 0; i < n; i++) mean += (exc[i] - exc[(i - off + n) % n]) / n;
  let pos = 0;
  let x1 = 0;
  let apx = 0;
  let apy = 0;
  for (let i = 0; i < out.length; i++) {
    const v = line[pos] + (i < n ? exc[i] - exc[(i - off + n) % n] - mean : 0);
    out[i] += v * gain;
    const lowp = g * ((1 - s) * v + s * x1);
    x1 = v;
    apy = ap * (lowp - apy) + apx;
    apx = lowp;
    line[pos] = apy;
    if (++pos === whole) pos = 0;
  }
}

function pluck(rate: number, f: number, sec: number, p: Pluck, rnd: () => number): Float32Array {
  const d = new Float32Array(Math.ceil(sec * rate));
  const half = Math.pow(2, p.beat / 2400);
  string(d, rate, f * half, p, 0.6, rnd);
  string(d, rate, f / half, p, 0.4, rnd);
  // Doigt sur la table : bruit sourd de 25 ms.
  let lp = 0;
  const k = 1 - Math.exp((-2 * Math.PI * 320) / rate);
  for (let i = 0; i < Math.min(d.length, 0.12 * rate); i++) {
    lp += k * (rnd() * 2 - 1 - lp);
    d[i] += lp * p.thump * 3 * Math.exp(-i / (0.018 * rate)) * Math.min(1, i / (0.002 * rate));
  }
  for (const [type, bf, q, db] of p.body) filter(d, biquad(type, rate, bf, q, db));
  return d;
}

function feltPiano(rate: number, f: number, sec: number, rnd: () => number): Float32Array {
  const d = new Float32Array(Math.ceil(sec * rate));
  const B = 0.00035;
  for (let n = 1; n <= 11; n++) {
    const fn = f * n * Math.sqrt(1 + B * n * n);
    if (fn > 5200) break;
    // Feutre : les partiels tombent vite ; le marteau (1/8 de la corde) en efface quelques-uns.
    const amp = (Math.abs(Math.sin((Math.PI * n) / 8.3)) + 0.12) * Math.exp(-fn / 1150) / Math.sqrt(n);
    const slow = (2.6 * Math.pow(220 / f, 0.4)) / (1 + 0.38 * (n - 1));
    for (const [cents, share] of [[-0.7, 0.55], [0.8, 0.45]]) {
      const w = (2 * Math.PI * fn * Math.pow(2, cents / 1200)) / rate;
      const c = 2 * Math.cos(w);
      const ph = rnd() * 0.6;
      let y1 = Math.sin(ph - w);
      let y2 = Math.sin(ph - 2 * w);
      let fast = amp * share * 0.55;
      let long = amp * share * 0.45;
      const kf = Math.exp(-1 / (slow * 0.18 * rate));
      const kl = Math.exp(-1 / (slow * 0.75 * rate));
      for (let i = 0; i < d.length; i++) {
        const y = c * y1 - y2;
        y2 = y1;
        y1 = y;
        d[i] += y * (fast + long);
        fast *= kf;
        long *= kl;
        if (long < 1e-5) break; // partiel éteint : rien à calculer de plus
      }
    }
  }
  const rise = 0.006 * rate;
  let lp = 0;
  const k = 1 - Math.exp((-2 * Math.PI * 480) / rate);
  for (let i = 0; i < Math.min(d.length, 0.15 * rate); i++) {
    lp += k * (rnd() * 2 - 1 - lp);
    if (i < rise) d[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / rise);
    d[i] += lp * 0.22 * Math.exp(-i / (0.02 * rate)) * Math.min(1, i / (0.003 * rate));
  }
  return d;
}

interface Wind {
  /** Harmoniques toujours là, et harmoniques qui n'apparaissent qu'à pleine pression. */
  dark: readonly number[];
  bright: readonly number[];
  attack: number;
  vibrato: number;
  cents: number;
  /** Souffle ajouté. */
  breath: number;
  /** Écarts (cents) des lames qui jouent ensemble. */
  reeds: readonly number[];
}

const ACCORDION: Wind = { dark: [1, 0.5, 0.32, 0.16, 0.1], bright: [0, 0.1, 0.12, 0.1, 0.08, 0.06, 0.04, 0.03], attack: 0.07, vibrato: 0, cents: 0, breath: 0.012, reeds: [-3, 3] };
const CLARINET: Wind = { dark: [1, 0.03, 0.3, 0.02, 0.08], bright: [0, 0.02, 0.22, 0.05, 0.16, 0.05, 0.08, 0.03, 0.03], attack: 0.045, vibrato: 4.7, cents: 3, breath: 0.02, reeds: [0] };
const FLUTE: Wind = { dark: [1, 0.2, 0.05], bright: [0, 0.12, 0.06, 0.03], attack: 0.06, vibrato: 5.1, cents: 7, breath: 0.07, reeds: [0] };

/** Échantillons entre deux réglages du souffle. */
const CONTROL = 16;

function wind(rate: number, f: number, sec: number, w: Wind, rnd: () => number): Float32Array {
  const d = new Float32Array(Math.ceil(sec * rate));
  const count = Math.min(w.bright.length, Math.floor(6000 / f));
  const drift = rnd() * 6;
  for (const cents of w.reeds) {
    const base = (2 * Math.PI * f * Math.pow(2, cents / 1200)) / rate;
    let ph = rnd() * 6;
    let step = 0;
    let env = 0;
    let open = 0;
    let rise = 0;
    for (let i = 0; i < d.length; i++) {
      // Souffle et vibrato : une valeur tous les 16 échantillons (0,7 ms) suffit, l'enveloppe est lissée entre deux.
      if (i % CONTROL === 0) {
        const t = i / rate;
        const settle = Math.min(1, Math.max(0, (t - 0.25) / 0.45));
        // Note prise un peu par en dessous, puis vibrato et légère instabilité.
        const c = w.cents * settle * Math.sin(2 * Math.PI * w.vibrato * t) - 14 * Math.exp(-t / 0.025) * (w.cents > 0 ? 1 : 0) + 1.2 * Math.sin(1.7 * t + drift);
        step = base * (1 + c * 0.000578);
        const goal = 1 - Math.exp(-(t + CONTROL / rate) / (w.attack * 0.5));
        rise = (goal - env) / CONTROL;
        open = goal * goal * (0.75 + 0.25 * Math.sin(0.9 * t + drift));
      }
      env += rise;
      ph += step;
      // Harmoniques par récurrence : sin(n·φ) = 2·cos φ·sin((n−1)φ) − sin((n−2)φ).
      const c2 = 2 * Math.cos(ph);
      let a = 0;
      let b = Math.sin(ph);
      let sum = 0;
      for (let n = 0; n < count; n++) {
        sum += b * ((w.dark[n] ?? 0) + w.bright[n] * open);
        const next = c2 * b - a;
        a = b;
        b = next;
      }
      d[i] += (sum * env) / w.reeds.length;
    }
  }
  const air = new Float32Array(d.length);
  for (let i = 0; i < air.length; i++) {
    const t = i / rate;
    air[i] = (rnd() * 2 - 1) * (1 - Math.exp(-t / 0.02)) * (0.6 + 1.6 * Math.exp(-t / 0.06));
  }
  filter(air, biquad('band', rate, Math.min(4200, f * 3), 0.7));
  for (let i = 0; i < d.length; i++) d[i] += air[i] * w.breath * 2;
  filter(d, biquad('low', rate, 5200, 0.6));
  return d;
}

function brush(rate: number, kind: 'tap' | 'swirl', rnd: () => number): Float32Array {
  const sec = kind === 'tap' ? 0.24 : 0.62;
  const d = new Float32Array(Math.ceil(sec * rate));
  for (let i = 0; i < d.length; i++) {
    const t = i / rate;
    const env =
      kind === 'tap'
        ? Math.min(1, t / 0.005) * (Math.exp(-t / 0.028) + 0.18 * Math.exp(-t / 0.08))
        : Math.pow(Math.sin((Math.PI * t) / sec), 1.6) * (0.8 + 0.2 * Math.sin(2 * Math.PI * 9 * t));
    d[i] = (rnd() * 2 - 1) * env;
  }
  filter(d, biquad('high', rate, kind === 'tap' ? 500 : 1100, 0.6));
  filter(d, biquad('low', rate, kind === 'tap' ? 4600 : 4200, 0.6));
  return d;
}

function softKick(rate: number): Float32Array {
  const d = new Float32Array(Math.ceil(0.3 * rate));
  let ph = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / rate;
    ph += (2 * Math.PI * (56 + 30 * Math.exp(-t / 0.025))) / rate;
    d[i] = Math.sin(ph) * Math.min(1, t / 0.006) * Math.exp(-t / 0.075);
  }
  return d;
}

/** Ramène l'énergie des 300 premières ms à un niveau commun, et ferme la fin en fondu (jamais de clic). */
function settle(d: Float32Array, rate: number): Float32Array {
  const n = Math.min(d.length, Math.floor(0.3 * rate));
  let e = 0;
  let peak = 1e-9;
  for (let i = 0; i < d.length; i++) {
    if (i < n) e += d[i] * d[i];
    peak = Math.max(peak, Math.abs(d[i]));
  }
  const k = Math.min(0.16 / Math.sqrt(e / n + 1e-12), 0.9 / peak);
  const fade = Math.min(d.length, Math.floor(0.05 * rate));
  for (let i = 0; i < d.length; i++) d[i] *= k * Math.min(1, (d.length - 1 - i) / fade);
  return d;
}

/** Une note de `sec` secondes (les percussions ont leur propre durée). */
export function renderNote(inst: MenuInstrument, midi: number, sec: number, rate: number): Float32Array {
  const rnd = seeded(midi * 7919 + inst.length * 104729 + inst.charCodeAt(0));
  const f = midiToFreq(midi);
  const raw = (): Float32Array => {
    switch (inst) {
      case 'guitar': return pluck(rate, f, sec, GUITAR, rnd);
      case 'harp': return pluck(rate, f, sec, HARP, rnd);
      case 'bass': return pluck(rate, f, sec, BASS, rnd);
      case 'pizz': return pluck(rate, f, sec, PIZZ, rnd);
      case 'piano': return feltPiano(rate, f, sec, rnd);
      case 'accordion': return wind(rate, f, sec, ACCORDION, rnd);
      case 'clarinet': return wind(rate, f, sec, CLARINET, rnd);
      case 'flute': return wind(rate, f, sec, FLUTE, rnd);
      case 'kick': return softKick(rate);
      default: return brush(rate, inst, rnd);
    }
  };
  return settle(raw(), rate);
}
