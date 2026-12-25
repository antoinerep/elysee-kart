/**
 * Palette d'effets sonores d'Élysée Kart — rendu arcade « jouet » : rond, doux, jamais strident.
 *
 * Principes (cf. diagnostic docs/audio/sfx-avant → sfx-apres) :
 * - toutes les voix passent par une enveloppe ADSR à rampes (gain initial 0 : pas d'échantillon parasite au départ) ;
 * - formes d'onde douces (PeriodicWave à peu d'harmoniques, pas de carré/scie bruts) ;
 * - bruit toujours filtré (passe-bande / passe-bas), jamais blanc brut ;
 * - légère variation aléatoire de hauteur ; garde-fou de polyphonie et de répétition par effet (SfxGate) ;
 * - fréquences dominantes sous ~2 kHz (la zone 2–5 kHz, la plus agressive, n'est qu'effleurée).
 * Chaque voix crée ses nœuds, s'arrête seule et se déconnecte (`onended`) ; le budget de voix global est respecté.
 */
import type { ItemKind } from '../core/types';
import { midiToFreq, type VoiceBudget } from './audioMath';
import { POWER_SOUNDS } from './powerSfx';
import { ENV, SFX_RULES, SfxGate, envDuration, jitter, type Adsr, type SfxId } from './sfxMath';

/* ───────────────────────────── Formes d'onde ───────────────────────────── */

/** Formes d'onde de la palette : amplitudes des harmoniques (rang 1, 2, 3…). */
export const WAVES = {
  /** Rond, presque un sinus avec un peu de corps. */
  soft: [1, 0.22, 0.07, 0.025],
  /** « Jouet » : ocarina / piano jouet (impairs dominants, décroissance en 1/k²). */
  toy: [1, 0.12, 0.2, 0.04, 0.07, 0.015, 0.035, 0, 0.02],
  /** Anche douce (corne, kazoo) : riche mais bornée à 10 harmoniques en 1/k^1.3. */
  reed: [1, 0.41, 0.24, 0.16, 0.12, 0.1, 0.08, 0.067, 0.058, 0.05],
  /** Ronronnement moteur : fondamentale + 5 harmoniques décroissantes (rien au-delà de ~1 kHz). */
  purr: [1, 0.62, 0.38, 0.22, 0.12, 0.06],
} as const;
export type WaveId = keyof typeof WAVES | 'sine';

const waveCache = new WeakMap<BaseAudioContext, Map<WaveId, PeriodicWave>>();
/** PeriodicWave partagée (une par contexte et par forme). */
export function periodicWave(ctx: BaseAudioContext, id: Exclude<WaveId, 'sine'>): PeriodicWave {
  let m = waveCache.get(ctx);
  if (!m) {
    m = new Map();
    waveCache.set(ctx, m);
  }
  let w = m.get(id);
  if (!w) {
    const h = WAVES[id];
    const real = new Float32Array(h.length + 1);
    const imag = new Float32Array(h.length + 1);
    for (let k = 0; k < h.length; k++) imag[k + 1] = h[k];
    w = ctx.createPeriodicWave(real, imag);
    m.set(id, w);
  }
  return w;
}

function setWave(o: OscillatorNode, ctx: BaseAudioContext, wave: WaveId): void {
  if (wave === 'sine') o.type = 'sine';
  else o.setPeriodicWave(periodicWave(ctx, wave));
}

/* ───────────────────────────── Bruit ───────────────────────────── */

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
/** Bruit « rose doux » partagé (2 s) : bruit blanc déterministe passé dans un passe-bas à un pôle (moins cru). */
export function softNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseCache.get(ctx);
  if (!b) {
    const len = Math.floor(ctx.sampleRate * 2);
    b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    let seed = 0x7a3c19e5;
    let lp = 0;
    let peak = 1e-9;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      lp += 0.45 * (seed / 2147483648 - 1 - lp);
      d[i] = lp;
      peak = Math.max(peak, Math.abs(lp));
    }
    // Fondu de bouclage (20 ms) : le buffer boucle sans discontinuité.
    const fade = Math.floor(ctx.sampleRate * 0.02);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      d[len - fade + i] = d[len - fade + i] * (1 - k) + d[i] * k;
    }
    for (let i = 0; i < len; i++) d[i] /= peak;
    noiseCache.set(ctx, b);
  }
  return b;
}

/* ───────────────────────────── Primitives ───────────────────────────── */

export interface SfxTarget {
  ctx: AudioContext;
  out: AudioNode;
  budget: VoiceBudget;
  /** Aléa (variations de hauteur) — injectable pour les tests. */
  rnd: () => number;
}

/**
 * Applique une enveloppe ADSR à `p` (gain) : rampe d'attaque linéaire, décroissance et relâche exponentielles
 * (setTargetAtTime), zéro exact à la fin. Renvoie l'instant de fin. Le paramètre doit valoir 0 avant `t0`.
 */
export function applyEnvelope(p: AudioParam, t0: number, peak: number, env: Adsr, hold: number): number {
  const tr = t0 + env.a + Math.max(0, hold);
  const end = tr + env.r;
  p.setValueAtTime(0, t0);
  p.linearRampToValueAtTime(peak, t0 + env.a);
  if (env.s < 1) p.setTargetAtTime(peak * env.s, t0 + env.a, env.d / 3);
  p.setTargetAtTime(0, tr, env.r / 6);
  p.setValueAtTime(0, end);
  return end;
}

function release(t: SfxTarget, src: AudioScheduledSourceNode, nodes: AudioNode[], voices: number): void {
  src.onended = () => {
    for (const n of nodes) n.disconnect();
    t.budget.release(voices);
  };
}

export interface ToneSpec {
  wave: WaveId;
  /** Fréquence de départ (Hz) et d'arrivée (glissando exponentiel sur `glide` s). */
  f0: number;
  f1?: number;
  glide?: number;
  env: Adsr;
  /** Durée de tenue après l'attaque (s). */
  hold: number;
  peak: number;
  /** Passe-bas optionnel (Hz). */
  lp?: number;
  /** Vibrato : fréquence (Hz) et profondeur (cents). */
  vib?: readonly [number, number];
}

/** Oscillateur doux à enveloppe ADSR (et glissando / vibrato / passe-bas optionnels). */
export function tone(t: SfxTarget, at: number, s: ToneSpec): boolean {
  const voices = s.vib ? 2 : 1;
  if (!t.budget.acquire(voices)) return false;
  const { ctx } = t;
  const o = ctx.createOscillator();
  setWave(o, ctx, s.wave);
  o.frequency.setValueAtTime(s.f0, at);
  const dur = envDuration(s.env, s.hold);
  if (s.f1 !== undefined && s.f1 !== s.f0) o.frequency.exponentialRampToValueAtTime(Math.max(10, s.f1), at + Math.max(0.01, s.glide ?? dur));
  const g = ctx.createGain();
  g.gain.value = 0;
  const nodes: AudioNode[] = [o, g];
  let head: AudioNode = o;
  if (s.lp) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = s.lp;
    f.Q.value = 0.5;
    head.connect(f);
    head = f;
    nodes.push(f);
  }
  head.connect(g).connect(t.out);
  const end = applyEnvelope(g.gain, at, s.peak, s.env, s.hold);
  let lfo: OscillatorNode | null = null;
  if (s.vib) {
    lfo = ctx.createOscillator();
    lfo.frequency.value = s.vib[0];
    const depth = ctx.createGain();
    depth.gain.value = s.vib[1];
    lfo.connect(depth).connect(o.detune);
    nodes.push(lfo, depth);
    lfo.start(at);
    lfo.stop(end + 0.02);
  }
  o.start(at);
  o.stop(end + 0.02);
  release(t, o, nodes, voices);
  return true;
}

export interface NoiseSpec {
  filter: BiquadFilterType;
  f0: number;
  f1?: number;
  q: number;
  env: Adsr;
  hold: number;
  peak: number;
  /** Passe-bas supplémentaire (Hz) : arrondit les passe-bande. */
  lp?: number;
}

/** Bruit filtré à enveloppe ADSR (balayage optionnel du filtre). */
export function noise(t: SfxTarget, at: number, s: NoiseSpec): boolean {
  if (!t.budget.acquire(1)) return false;
  const { ctx } = t;
  const src = ctx.createBufferSource();
  src.buffer = softNoiseBuffer(ctx);
  src.loop = true;
  const bf = ctx.createBiquadFilter();
  bf.type = s.filter;
  bf.Q.value = s.q;
  bf.frequency.setValueAtTime(s.f0, at);
  const dur = envDuration(s.env, s.hold);
  if (s.f1 !== undefined && s.f1 !== s.f0) bf.frequency.exponentialRampToValueAtTime(Math.max(20, s.f1), at + dur);
  const g = ctx.createGain();
  g.gain.value = 0;
  const nodes: AudioNode[] = [src, bf, g];
  let head: AudioNode = bf;
  if (s.lp) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = s.lp;
    lp.Q.value = 0.5;
    bf.connect(lp);
    head = lp;
    nodes.push(lp);
  }
  src.connect(bf);
  head.connect(g).connect(t.out);
  const end = applyEnvelope(g.gain, at, s.peak, s.env, s.hold);
  src.start(at, t.rnd() * 1.5);
  src.stop(end + 0.02);
  release(t, src, nodes, 1);
  return true;
}

/** Ding cristallin : sinus + partiel d'octave bref (2 voix), relâche longue. */
export function ding(t: SfxTarget, at: number, f: number, peak: number, hold = 0.02, env: Adsr = ENV.ding): boolean {
  const a = tone(t, at, { wave: 'sine', f0: f, env, hold, peak });
  tone(t, at, { wave: 'sine', f0: f * 2, env: { a: env.a, d: env.d * 0.4, s: 0, r: env.r * 0.4 }, hold: 0, peak: peak * 0.25 });
  return a;
}

/* ───────────────────────────── Recettes ───────────────────────────── */

/** Niveaux de crête internes (avant bus Effets / maître) — calibrés au rendu hors ligne. */
export const SFX_PEAK = {
  menu: 0.11,
  beep: 0.2,
  turbo: 0.24,
  impact: 0.42,
  chime: 0.26,
  item: 0.28,
  whoosh: 0.3,
} as const;

/** Familles d'objets : chaque famille a un geste sonore reconnaissable. */
export type ItemFamily = 'projectile' | 'papier' | 'boost' | 'defense' | 'zone';
export const ITEM_FAMILY: Readonly<Record<ItemKind, ItemFamily>> = {
  sondageExpress: 'projectile',
  sondageGuide: 'projectile',
  tripleSondage: 'projectile',
  tract: 'papier',
  referendum: 'papier',
  coalition: 'boost',
  remaniement: 'boost',
  promesse: 'boost',
  fusee: 'zone',
  etoile: 'defense',
  valise: 'boost',
  revolution: 'zone',
  coupEtat: 'zone',
  bouclier: 'defense',
  langueDeBois: 'defense',
  trahison: 'defense',
  fusion: 'boost',
  censure: 'zone',
  greve: 'zone',
};

const m2f = midiToFreq;
/** Notes des anneaux d'un même vol (mi pentatonique, sous 1,8 kHz). */
export const AIR_RING_NOTES: readonly number[] = [76, 78, 80, 83, 85, 88, 90, 92];
/** Fenêtre (s) et plafond (en demi-tons) de la série de pièces. */
const COIN_STREAK_WINDOW = 0.5;
const COIN_STREAK_MAX = 4;

/**
 * Lecteur d'effets : garde-fou par effet (SfxGate) + budget global de voix, puis recette.
 * `play*` ne lève jamais ; renvoie false si l'effet a été écarté (répétition, polyphonie, budget).
 */
/** Bonnes réponses de suite → demi-tons ajoutés : do, ré, mi, fa, sol. */
const CONJ_OK_STEPS: readonly number[] = [0, 2, 4, 5, 7];

export class SfxPlayer {
  readonly gate: SfxGate;
  /** Série de pièces : chaque pièce ramassée peu après la précédente sonne un demi-ton plus haut (plafonné). */
  private coinStreak = 0;
  private lastCoin = -Infinity;

  constructor(
    readonly T: SfxTarget,
    gate?: SfxGate,
  ) {
    this.gate = gate ?? new SfxGate();
  }

  /** Réserve l'effet `id` (règle par effet + voix disponibles dans le budget global). */
  private admit(id: SfxId, now: number): boolean {
    const b = this.T.budget;
    if (b.max - b.active < SFX_RULES[id].voices) return false;
    return this.gate.tryStart(id, now);
  }

  private j(cents: number): number {
    return jitter(cents, this.T.rnd);
  }

  /* ── Interface ── */

  menuMove(at: number): boolean {
    if (!this.admit('menuMove', at)) return false;
    const f = 880 * this.j(25);
    return tone(this.T, at, { wave: 'soft', f0: f, f1: f * 0.8, glide: 0.05, env: ENV.click, hold: 0, peak: SFX_PEAK.menu, lp: 2500 });
  }

  menuSelect(at: number): boolean {
    if (!this.admit('menuSelect', at)) return false;
    const T = this.T;
    tone(T, at, { wave: 'toy', f0: m2f(76), env: ENV.toy, hold: 0.04, peak: SFX_PEAK.menu, lp: 3000 });
    return tone(T, at + 0.075, { wave: 'toy', f0: m2f(83), env: ENV.toy, hold: 0.08, peak: SFX_PEAK.menu * 0.9, lp: 3000 });
  }

  /* ── Feux ── */

  countdownBeep(at: number): boolean {
    if (!this.admit('countdownBeep', at)) return false;
    const T = this.T;
    tone(T, at, { wave: 'sine', f0: m2f(57), env: ENV.beep, hold: 0.16, peak: SFX_PEAK.beep * 0.35 });
    return tone(T, at, { wave: 'toy', f0: m2f(69), env: ENV.beep, hold: 0.16, peak: SFX_PEAK.beep, lp: 2400 });
  }

  countdownGo(at: number): boolean {
    if (!this.admit('countdownGo', at)) return false;
    const T = this.T;
    tone(T, at, { wave: 'sine', f0: m2f(69), env: ENV.beep, hold: 0.45, peak: SFX_PEAK.beep * 0.35 });
    tone(T, at, { wave: 'toy', f0: m2f(81), env: ENV.beep, hold: 0.45, peak: SFX_PEAK.beep * 1.1, lp: 2800, vib: [5.5, 8] });
    return true;
  }

  /* ── Pilotage ── */

  /** Mini-turbo : « pop » + petit souffle ; la hauteur suit le niveau (bleu → orange → violet). */
  miniturbo(at: number, level: number): boolean {
    if (!this.admit('miniturbo', at)) return false;
    const T = this.T;
    const lv = Math.max(1, Math.min(3, Math.round(level)));
    const base = [0, 392, 523, 698][lv] * this.j(15);
    tone(T, at, { wave: 'soft', f0: base * 0.75, f1: base * 1.5, glide: 0.12, env: ENV.toy, hold: 0.08, peak: SFX_PEAK.turbo, lp: 2200 });
    noise(T, at, { filter: 'bandpass', f0: 500, f1: 1400 + 250 * lv, q: 1.1, env: ENV.whoosh, hold: 0.05 + 0.04 * lv, peak: SFX_PEAK.whoosh * (0.4 + 0.15 * lv), lp: 2500 });
    return true;
  }

  /** Passage d'un palier de drift (bleu, orange, violet) : petite note montante dans la couleur du niveau. */
  driftLevel(at: number, level: number): boolean {
    if (!this.admit('driftLevel', at)) return false;
    const lv = Math.max(1, Math.min(3, Math.round(level)));
    const f = [0, 659, 784, 988][lv];
    return tone(this.T, at, { wave: 'toy', f0: f * 0.94, f1: f, glide: 0.03, env: ENV.click, hold: 0.03, peak: SFX_PEAK.chime * 0.7, lp: 2600 });
  }

  /** Boost : souffle « whoosh » (bruit passe-bande qui s'ouvre puis retombe) + poussée grave. */
  boost(at: number): boolean {
    if (!this.admit('boost', at)) return false;
    const T = this.T;
    noise(T, at, { filter: 'bandpass', f0: 350 * this.j(40), f1: 1700, q: 0.9, env: ENV.whoosh, hold: 0.3, peak: SFX_PEAK.whoosh, lp: 2600 });
    tone(T, at, { wave: 'purr', f0: 70, f1: 140, glide: 0.35, env: ENV.whoosh, hold: 0.2, peak: SFX_PEAK.whoosh * 0.45, lp: 600 });
    return true;
  }

  /** Figure en l'air : « fwip » de souffle + deux notes de jouet montantes. */
  trick(at: number): boolean {
    if (!this.admit('trick', at)) return false;
    const T = this.T;
    const k = this.j(30);
    noise(T, at, { filter: 'bandpass', f0: 500 * k, f1: 1500 * k, q: 1.4, env: { a: 0.04, d: 0.1, s: 0.3, r: 0.12 }, hold: 0.08, peak: SFX_PEAK.whoosh * 0.6, lp: 2400 });
    tone(T, at + 0.04, { wave: 'toy', f0: m2f(72) * k, env: ENV.toy, hold: 0.03, peak: SFX_PEAK.chime * 0.8, lp: 2600 });
    tone(T, at + 0.12, { wave: 'toy', f0: m2f(79) * k, env: ENV.toy, hold: 0.06, peak: SFX_PEAK.chime * 0.8, lp: 2600 });
    return true;
  }

  /** Atterrissage : coup sourd (sinus qui tombe) + petit tassement de bruit grave. */
  landing(at: number, level: number): boolean {
    if (!this.admit('landing', at)) return false;
    const T = this.T;
    const lv = Math.max(0, Math.min(1, level));
    const k = this.j(60);
    tone(T, at, { wave: 'sine', f0: 120 * k, f1: 55 * k, glide: 0.12, env: ENV.thud, hold: 0.02, peak: SFX_PEAK.impact * (0.45 + 0.55 * lv) });
    // « corps » médium (200–300 Hz) : reste audible sur des haut-parleurs de portable qui ne rendent pas le grave
    tone(T, at, { wave: 'soft', f0: 280 * k, f1: 190 * k, glide: 0.08, env: { a: 0.003, d: 0.05, s: 0, r: 0.08 }, hold: 0, peak: SFX_PEAK.impact * 0.4 * (0.4 + 0.6 * lv), lp: 1000 });
    noise(T, at, { filter: 'lowpass', f0: 700, f1: 200, q: 0.6, env: ENV.thud, hold: 0, peak: SFX_PEAK.impact * (0.2 + 0.25 * lv) });
    return true;
  }

  /** Choc contre un mur : « bonk » sourd (sinus grave + bois creux + bruit grave), jamais métallique. */
  wallHit(at: number, level: number): boolean {
    if (!this.admit('wallHit', at)) return false;
    const T = this.T;
    const lv = Math.max(0, Math.min(1, level));
    const k = this.j(70);
    tone(T, at, { wave: 'sine', f0: 105 * k, f1: 52 * k, glide: 0.1, env: ENV.thud, hold: 0, peak: SFX_PEAK.impact * (0.5 + 0.5 * lv) });
    tone(T, at, { wave: 'soft', f0: 240 * k, f1: 170 * k, glide: 0.06, env: { a: 0.002, d: 0.04, s: 0, r: 0.06 }, hold: 0, peak: SFX_PEAK.impact * 0.6 * (0.5 + 0.5 * lv), lp: 1200 });
    noise(T, at, { filter: 'lowpass', f0: 900, f1: 250, q: 0.7, env: ENV.thud, hold: 0, peak: SFX_PEAK.impact * 0.35 * (0.4 + 0.6 * lv) });
    return true;
  }

  /* ── Objets ── */

  /** Ouverture d'une boîte : arpège de jouet rapide (montant). */
  boxOpen(at: number): boolean {
    if (!this.admit('boxOpen', at)) return false;
    const notes = [72, 76, 79];
    for (let i = 0; i < notes.length; i++) {
      tone(this.T, at + i * 0.045, { wave: 'toy', f0: m2f(notes[i]), env: ENV.click, hold: 0.02, peak: SFX_PEAK.chime * 0.8, lp: 2800 });
    }
    return true;
  }

  /** Tic de roulette : bloc de bois doux, hauteur `step` dans une gamme pentatonique. */
  rouletteTick(at: number, step: number): boolean {
    if (!this.admit('rouletteTick', at)) return false;
    const PENTA = [0, 2, 4, 7, 9];
    const m = 74 + PENTA[step % PENTA.length] + 12 * (Math.floor(step / PENTA.length) % 2);
    return tone(this.T, at, { wave: 'soft', f0: m2f(m), env: ENV.tick, hold: 0, peak: SFX_PEAK.menu * 0.7, lp: 2200 });
  }

  /** Objet obtenu : « ding » cristallin court, deux notes (quinte). */
  itemGet(at: number): boolean {
    if (!this.admit('itemGet', at)) return false;
    ding(this.T, at, m2f(84), SFX_PEAK.chime);
    return ding(this.T, at + 0.07, m2f(91), SFX_PEAK.chime * 0.85);
  }

  /** Pièce : ding cristallin très court (si → mi, façon pièce de jeu de plateforme, en plus doux). */
  coin(at: number): boolean {
    if (!this.admit('coin', at)) return false;
    this.coinStreak = at - this.lastCoin < COIN_STREAK_WINDOW ? Math.min(COIN_STREAK_MAX, this.coinStreak + 1) : 0;
    this.lastCoin = at;
    const k = this.j(10) * Math.pow(2, this.coinStreak / 12);
    ding(this.T, at, m2f(83) * k, SFX_PEAK.chime * 0.8, 0.01, { a: 0.002, d: 0.05, s: 0.3, r: 0.12 });
    return ding(this.T, at + 0.055, m2f(88) * k, SFX_PEAK.chime * 0.8, 0.03, { a: 0.002, d: 0.08, s: 0.3, r: 0.18 });
  }

  /** Pièces perdues : trois notes douces descendantes. */
  coinLoss(at: number): boolean {
    if (!this.admit('coinLoss', at)) return false;
    const notes = [88, 83, 76];
    for (let i = 0; i < notes.length; i++) {
      tone(this.T, at + i * 0.07, { wave: 'soft', f0: m2f(notes[i]), env: ENV.toy, hold: i === 2 ? 0.1 : 0.02, peak: SFX_PEAK.chime * 0.75, lp: 2400 });
    }
    return true;
  }

  /** Péage : petite caisse (deux notes et un déclic) si la pièce est payée, sinon jet d'eau de jouet. */
  toll(at: number, paid: boolean): boolean {
    if (!this.admit('toll', at)) return false;
    if (paid) {
      noise(this.T, at, { filter: 'bandpass', f0: 1800, q: 1.4, env: ENV.tick, hold: 0.01, peak: SFX_PEAK.chime * 0.4, lp: 2600 });
      ding(this.T, at + 0.05, m2f(79), SFX_PEAK.chime * 0.6, 0.01, ENV.toy);
      return ding(this.T, at + 0.13, m2f(84), SFX_PEAK.chime * 0.6, 0.04, ENV.toy);
    }
    noise(this.T, at, { filter: 'bandpass', f0: 900, f1: 1700, q: 1.1, env: ENV.whoosh, hold: 0.25, peak: SFX_PEAK.whoosh * 0.7, lp: 2600 });
    return noise(this.T, at + 0.12, { filter: 'lowpass', f0: 1100, f1: 350, q: 0.7, env: ENV.thud, hold: 0.1, peak: SFX_PEAK.whoosh * 0.5 });
  }

  /** Tempête, annonce d'une rafale : sifflement doux qui monte pendant l'annonce, puis souffle grave. */
  gust(at: number): boolean {
    if (!this.admit('gust', at)) return false;
    noise(this.T, at, { filter: 'bandpass', f0: 420, f1: 1250, q: 2.2, env: { a: 0.7, d: 0.3, s: 0.6, r: 0.5 }, hold: 0.4, peak: SFX_PEAK.whoosh * 0.6, lp: 2200 });
    return noise(this.T, at + 1.1, { filter: 'lowpass', f0: 700, f1: 380, q: 0.7, env: { a: 0.4, d: 0.3, s: 0.6, r: 0.6 }, hold: 0.4, peak: SFX_PEAK.whoosh * 0.55 });
  }

  /** Tempête, touché : « flop » mou de la crème, ou souffle feutré de la farine. */
  splat(at: number, flour: boolean): boolean {
    if (!this.admit('splat', at)) return false;
    if (flour) return noise(this.T, at, { filter: 'bandpass', f0: 1100, f1: 500, q: 0.8, env: ENV.whoosh, hold: 0.1, peak: SFX_PEAK.whoosh * 0.8, lp: 2400 });
    noise(this.T, at, { filter: 'lowpass', f0: 1300, f1: 260, q: 0.8, env: ENV.thud, hold: 0.06, peak: SFX_PEAK.whoosh * 0.9 });
    return tone(this.T, at, { wave: 'soft', f0: 210, f1: 95, glide: 0.12, env: ENV.toy, hold: 0.05, peak: SFX_PEAK.chime * 0.8, lp: 900 });
  }

  /** Bonne réponse : deux notes qui montent, plus haut à chaque réussite de suite (plafonné à une quinte). */
  conjOk(at: number, streak: number): boolean {
    if (!this.admit('conjOk', at)) return false;
    const k = Math.pow(2, CONJ_OK_STEPS[Math.max(0, Math.min(CONJ_OK_STEPS.length - 1, streak - 1))] / 12);
    ding(this.T, at, m2f(72) * k, SFX_PEAK.chime, 0.02, ENV.toy);
    return ding(this.T, at + 0.12, m2f(76) * k, SFX_PEAK.chime, 0.12, ENV.ding);
  }

  /** Mauvaise réponse : petit « pouêt » rond et grave, bref ; rien de strident. */
  conjKo(at: number): boolean {
    if (!this.admit('conjKo', at)) return false;
    tone(this.T, at, { wave: 'soft', f0: m2f(58), env: ENV.toy, hold: 0.06, peak: SFX_PEAK.chime * 0.8, lp: 1100 });
    return tone(this.T, at + 0.13, { wave: 'soft', f0: m2f(55), f1: m2f(53), glide: 0.16, env: ENV.toy, hold: 0.14, peak: SFX_PEAK.chime * 0.8, lp: 1000 });
  }

  /** Entre deux voies : une seule note, neutre. */
  conjSkip(at: number): boolean {
    if (!this.admit('conjSkip', at)) return false;
    return tone(this.T, at, { wave: 'soft', f0: m2f(64), env: ENV.toy, hold: 0.08, peak: SFX_PEAK.chime * 0.7, lp: 1600 });
  }

  /** Utilisation d'un objet (`vol` : 1 = le joueur, < 1 = objet de zone lancé par un autre). */
  item(at: number, item: ItemKind | null, vol: number): boolean {
    const fam = item ? ITEM_FAMILY[item] : null;
    if (!this.admit(fam === 'zone' ? 'zoneItem' : 'item', at)) return false;
    const T = this.T;
    const P = SFX_PEAK.item * vol;
    const k = this.j(20);
    switch (item) {
      /* Projectiles (sondages) : sifflet à coulisse doux. */
      case 'sondageExpress':
        tone(T, at, { wave: 'soft', f0: 1100 * k, f1: 480 * k, glide: 0.32, env: ENV.whoosh, hold: 0.12, peak: P, lp: 2000 });
        noise(T, at, { filter: 'bandpass', f0: 900, f1: 500, q: 1, env: ENV.whoosh, hold: 0.1, peak: P * 0.35, lp: 2000 });
        return true;
      case 'sondageGuide':
        tone(T, at, { wave: 'soft', f0: 520 * k, f1: 1100 * k, glide: 0.25, env: ENV.whoosh, hold: 0.12, peak: P, lp: 2000 });
        tone(T, at + 0.33, { wave: 'toy', f0: m2f(81), env: ENV.click, hold: 0.02, peak: P * 0.7, lp: 2600 });
        tone(T, at + 0.43, { wave: 'toy', f0: m2f(81), env: ENV.click, hold: 0.02, peak: P * 0.7, lp: 2600 });
        return true;
      case 'tripleSondage':
        for (let i = 0; i < 3; i++) {
          tone(T, at + i * 0.09, { wave: 'soft', f0: (480 + i * 120) * k, f1: (950 + i * 160) * k, glide: 0.14, env: ENV.toy, hold: 0.06, peak: P * 0.75, lp: 2000 });
        }
        return true;
      /* Papier : froissement filtré (bruit passe-bande arrondi) + objet. */
      case 'tract':
        for (let i = 0; i < 4; i++) {
          noise(T, at + i * 0.05 + T.rnd() * 0.015, { filter: 'bandpass', f0: 1000 + T.rnd() * 600, q: 1.4, env: ENV.tick, hold: 0.012, peak: P * 1.3, lp: 2000 });
        }
        tone(T, at + 0.05, { wave: 'soft', f0: 600 * k, f1: 300 * k, glide: 0.2, env: ENV.toy, hold: 0.05, peak: P * 0.4, lp: 1500 });
        return true;
      case 'referendum':
        noise(T, at, { filter: 'bandpass', f0: 1600, f1: 1100, q: 1.4, env: { a: 0.01, d: 0.06, s: 0.4, r: 0.06 }, hold: 0.1, peak: P * 0.55, lp: 2600 });
        ding(T, at + 0.22, m2f(79), P * 0.8);
        ding(T, at + 0.36, m2f(74), P * 0.7);
        return true;
      /* Boosts : accord de jouet gratté + souffle. */
      case 'coalition': {
        const chord = [60, 64, 67, 72];
        for (let i = 0; i < chord.length; i++) tone(T, at + i * 0.035, { wave: 'toy', f0: m2f(chord[i]), env: ENV.toy, hold: 0.25, peak: P * 0.5, lp: 2400 });
        noise(T, at, { filter: 'bandpass', f0: 400, f1: 1400, q: 0.9, env: ENV.whoosh, hold: 0.2, peak: P * 0.5, lp: 2400 });
        return true;
      }
      case 'remaniement': {
        const up = [60, 64, 67, 72];
        for (let i = 0; i < up.length; i++) tone(T, at + i * 0.05, { wave: 'toy', f0: m2f(up[i]), env: ENV.toy, hold: 0.05, peak: P * 0.55, lp: 2400 });
        noise(T, at, { filter: 'lowpass', f0: 500, f1: 1600, q: 0.7, env: ENV.whoosh, hold: 0.4, peak: P * 0.5 });
        return true;
      }
      case 'fusee': {
        // Allumage grave qui monte, puis trois notes d'appel (entendu par tous : elle arrive).
        noise(T, at, { filter: 'lowpass', f0: 260, f1: 1500, q: 0.7, env: ENV.whoosh, hold: 0.75, peak: P * 0.7 });
        tone(T, at, { wave: 'soft', f0: 85 * k, f1: 250 * k, glide: 0.8, env: ENV.whoosh, hold: 0.6, peak: P * 0.7, lp: 1100 });
        const call = [62, 69, 74];
        for (let i = 0; i < call.length; i++) tone(T, at + 0.3 + i * 0.11, { wave: 'toy', f0: m2f(call[i]), env: ENV.toy, hold: i === 2 ? 0.22 : 0.05, peak: P * 0.5, lp: 2400 });
        return true;
      }
      case 'etoile': {
        // Éclat cristallin montant (la musique dédiée prend la suite).
        const up = [77, 84, 89];
        for (let i = 0; i < up.length; i++) ding(T, at + i * 0.055, m2f(up[i]), P * 0.5);
        return true;
      }
      case 'valise': {
        // Loquets, puis roulement de jouet qui s'accélère jusqu'au résultat : le son ne dit pas lequel.
        for (let i = 0; i < 2; i++) noise(T, at + i * 0.07, { filter: 'bandpass', f0: 2100, q: 3, env: ENV.tick, hold: 0, peak: P * 0.6, lp: 2600 });
        const roll = [0.16, 0.27, 0.36, 0.43];
        for (let i = 0; i < roll.length; i++) tone(T, at + roll[i], { wave: 'toy', f0: m2f(62 + i * 2), env: ENV.toy, hold: 0.02, peak: P * (0.3 + i * 0.06), lp: 2000 });
        return true;
      }
      case 'promesse': {
        // Arpège « cadeau » trop beau pour être vrai… qui se dégonfle (« pfffiou »).
        const notes = [72, 76, 79, 84];
        for (let i = 0; i < notes.length; i++) tone(T, at + i * 0.06, { wave: 'sine', f0: m2f(notes[i]), env: ENV.ding, hold: 0.02, peak: P * 0.45 });
        tone(T, at + 0.32, { wave: 'soft', f0: 520, f1: 140, glide: 0.45, env: ENV.whoosh, hold: 0.2, peak: P * 0.55, lp: 1400, vib: [9, 40] });
        return true;
      }
      /* Défense : nappe ou bois. */
      case 'bouclier': {
        const triad = [65, 69, 72];
        for (let i = 0; i < triad.length; i++) {
          tone(T, at, { wave: 'soft', f0: m2f(triad[i]), f1: m2f(triad[i] + 0.25), env: ENV.pad, hold: 0.45, peak: P * 0.35, lp: 1800 });
        }
        return true;
      }
      case 'langueDeBois':
        tone(T, at, { wave: 'soft', f0: 620 * k, f1: 560 * k, glide: 0.03, env: ENV.tick, hold: 0.01, peak: P * 0.8, lp: 1600 });
        tone(T, at + 0.09, { wave: 'soft', f0: 470 * k, f1: 420 * k, glide: 0.03, env: ENV.tick, hold: 0.01, peak: P * 0.8, lp: 1600 });
        // « blabla » de kazoo : deux syllabes nasales douces
        tone(T, at + 0.22, { wave: 'reed', f0: 220, f1: 200, glide: 0.1, env: ENV.toy, hold: 0.06, peak: P * 0.35, lp: 1100, vib: [11, 30] });
        tone(T, at + 0.36, { wave: 'reed', f0: 196, f1: 175, glide: 0.1, env: ENV.toy, hold: 0.08, peak: P * 0.35, lp: 1100, vib: [11, 30] });
        return true;
      /* Zone (entendus par tous) : solennel puis ridicule. */
      case 'censure':
        // Marteau de séance ×2 (bois sourd), gong grave… puis « boing » qui le rend ridicule.
        for (let i = 0; i < 2; i++) {
          tone(T, at + i * 0.15, { wave: 'sine', f0: 190, f1: 110, glide: 0.05, env: ENV.thud, hold: 0, peak: P * 1.2 });
          noise(T, at + i * 0.15, { filter: 'bandpass', f0: 800, q: 2, env: ENV.tick, hold: 0, peak: P * 0.6, lp: 2000 });
        }
        tone(T, at + 0.34, { wave: 'soft', f0: m2f(43), env: ENV.gong, hold: 0.1, peak: P * 1.1, lp: 900, vib: [3, 6] });
        tone(T, at + 0.34, { wave: 'sine', f0: m2f(43) * 2.4, env: ENV.gong, hold: 0, peak: P * 0.25 });
        tone(T, at + 1.0, { wave: 'soft', f0: 330, f1: 150, glide: 0.3, env: ENV.toy, hold: 0.15, peak: P * 0.6, lp: 1400, vib: [12, 60] });
        return true;
      case 'greve':
        // Corne de manif (deux tons, anche douce) + sifflet à roulette (sinus, trémolo).
        tone(T, at, { wave: 'reed', f0: 311, env: ENV.horn, hold: 0.28, peak: P * 0.55, lp: 1300 });
        tone(T, at + 0.38, { wave: 'reed', f0: 262, f1: 255, env: ENV.horn, hold: 0.38, peak: P * 0.55, lp: 1300 });
        tone(T, at + 0.12, { wave: 'sine', f0: 1750, env: ENV.toy, hold: 0.08, peak: P * 0.22, vib: [28, 60] });
        tone(T, at + 0.27, { wave: 'sine', f0: 1750, env: ENV.toy, hold: 0.12, peak: P * 0.22, vib: [28, 60] });
        return true;
      case 'revolution': {
        // Petite fanfare de fête (composition originale) : deux coups de caisse claire, cinq notes de cuivre doux, « pouet » final.
        for (let i = 0; i < 2; i++) noise(T, at + i * 0.09, { filter: 'bandpass', f0: 1500, q: 1.1, env: ENV.tick, hold: 0.01, peak: P * 0.55, lp: 2400 });
        const tune: readonly (readonly [number, number, number])[] = [[0.2, 65, 0.05], [0.33, 69, 0.05], [0.46, 72, 0.14], [0.72, 70, 0.05], [0.86, 74, 0.32]];
        for (const [dt, note, hold] of tune) tone(T, at + dt, { wave: 'reed', f0: m2f(note), env: ENV.toy, hold, peak: P * 0.55, lp: 1900 });
        tone(T, at + 1.36, { wave: 'soft', f0: 233, f1: 175, glide: 0.18, env: ENV.toy, hold: 0.1, peak: P * 0.6, lp: 1200, vib: [14, 50] });
        return true;
      }
      case 'coupEtat': {
        // Trois notes de fanfare (composition originale), la dernière tenue… puis un petit grincement de fauteuil.
        const tune: readonly (readonly [number, number, number])[] = [[0, 67, 0.12], [0.24, 71, 0.12], [0.48, 74, 0.5]];
        for (const [dt, note, hold] of tune) {
          tone(T, at + dt, { wave: 'reed', f0: m2f(note), env: ENV.horn, hold, peak: P * 0.55, lp: 1700 });
          tone(T, at + dt, { wave: 'soft', f0: m2f(note - 12), env: ENV.horn, hold, peak: P * 0.4, lp: 900 });
        }
        tone(T, at + 1.25, { wave: 'reed', f0: 190, f1: 250, glide: 0.22, env: ENV.toy, hold: 0.12, peak: P * 0.35, lp: 1000, vib: [22, 40] });
        return true;
      }
      case 'trahison':
        // Veste qu'on retourne : froissement d'étoffe qui va puis revient, et deux notes, l'une répond à l'autre.
        noise(T, at, { filter: 'bandpass', f0: 600, f1: 1700, q: 0.9, env: ENV.whoosh, hold: 0.06, peak: SFX_PEAK.whoosh * 0.6, lp: 2400 });
        noise(T, at + 0.2, { filter: 'bandpass', f0: 1700, f1: 600, q: 0.9, env: ENV.whoosh, hold: 0.06, peak: SFX_PEAK.whoosh * 0.6, lp: 2400 });
        tone(T, at + 0.12, { wave: 'soft', f0: m2f(67), env: ENV.toy, hold: 0.08, peak: P * 0.6, lp: 1700 });
        tone(T, at + 0.36, { wave: 'soft', f0: m2f(74), env: ENV.toy, hold: 0.16, peak: P * 0.6, lp: 1700 });
        return true;
      case 'fusion':
        // Ruban qu'on tire, « clic » du nœud, puis deux notes ensemble.
        noise(T, at, { filter: 'bandpass', f0: 500, f1: 1900, q: 0.9, env: ENV.whoosh, hold: 0.3, peak: SFX_PEAK.whoosh * 0.6, lp: 2400 });
        tone(T, at + 0.62, { wave: 'toy', f0: 660, env: ENV.click, hold: 0.03, peak: P * 0.6, lp: 2400 });
        tone(T, at + 0.72, { wave: 'soft', f0: m2f(67), env: ENV.toy, hold: 0.2, peak: P * 0.5, lp: 1700 });
        tone(T, at + 0.72, { wave: 'soft', f0: m2f(71), env: ENV.toy, hold: 0.2, peak: P * 0.5, lp: 1700 });
        return true;
      default:
        return tone(T, at, { wave: 'toy', f0: 660, env: ENV.click, hold: 0.03, peak: P * 0.6, lp: 2400 });
    }
  }

  /** Coup d'État accompli : souffle et glissade vers le haut (`up`, nouveau premier) ou vers le bas, puis « pof » sur le siège. */
  coup(at: number, up: boolean): boolean {
    if (!this.admit('coup', at)) return false;
    const T = this.T;
    const P = SFX_PEAK.item;
    noise(T, at, { filter: 'bandpass', f0: up ? 500 : 1400, f1: up ? 1400 : 400, q: 0.9, env: ENV.whoosh, hold: 0.12, peak: SFX_PEAK.whoosh * 0.6, lp: 2400 });
    tone(T, at, { wave: 'soft', f0: up ? 300 : 620, f1: up ? 620 : 210, glide: 0.32, env: ENV.toy, hold: 0.24, peak: P * 0.6, lp: 1600 });
    tone(T, at + 0.42, { wave: 'sine', f0: up ? 190 : 130, f1: 80, glide: 0.08, env: ENV.thud, hold: 0, peak: P });
    if (up) this.fanfare(at + 0.5, [67, 71, 74], 0.1, 0.25);
    return true;
  }

  /** Touché (victime) : « bonk » sourd + petite chute + oiseaux d'étourdissement (doux, médium). */
  hitTaken(at: number): boolean {
    if (!this.admit('hitTaken', at)) return false;
    const T = this.T;
    const k = this.j(30);
    tone(T, at, { wave: 'sine', f0: 150 * k, f1: 60 * k, glide: 0.15, env: ENV.thud, hold: 0.02, peak: SFX_PEAK.impact * 0.9 });
    tone(T, at, { wave: 'soft', f0: 520 * k, f1: 160 * k, glide: 0.3, env: ENV.toy, hold: 0.12, peak: SFX_PEAK.item * 0.6, lp: 1500 });
    noise(T, at, { filter: 'lowpass', f0: 1000, f1: 250, q: 0.7, env: ENV.thud, hold: 0, peak: SFX_PEAK.impact * 0.3 });
    tone(T, at + 0.36, { wave: 'sine', f0: 1180, f1: 1400, glide: 0.06, env: ENV.click, hold: 0.02, peak: SFX_PEAK.chime * 0.45 });
    tone(T, at + 0.48, { wave: 'sine', f0: 1180, f1: 1400, glide: 0.06, env: ENV.click, hold: 0.02, peak: SFX_PEAK.chime * 0.45 });
    return true;
  }

  /** Touché (attaquant) : « pok ! » satisfaisant, deux notes de jouet. */
  hitGiven(at: number): boolean {
    if (!this.admit('hitGiven', at)) return false;
    const T = this.T;
    tone(T, at, { wave: 'toy', f0: m2f(76), f1: m2f(79), glide: 0.04, env: ENV.click, hold: 0.03, peak: SFX_PEAK.chime, lp: 2600 });
    return tone(T, at + 0.08, { wave: 'toy', f0: m2f(84), env: ENV.toy, hold: 0.06, peak: SFX_PEAK.chime * 0.9, lp: 2600 });
  }

  /** Bouclier qui bloque : « tink » de verre doux (pas de bruit aigu). */
  shieldBlock(at: number): boolean {
    if (!this.admit('shieldBlock', at)) return false;
    const T = this.T;
    ding(T, at, m2f(81) * this.j(10), SFX_PEAK.chime * 1.1);
    return noise(T, at, { filter: 'bandpass', f0: 1800, q: 3, env: ENV.tick, hold: 0, peak: SFX_PEAK.chime * 0.4, lp: 2600 });
  }

  /** Fanfare de jouet (signature, tour). */
  private fanfare(at: number, notes: readonly number[], gap: number, lastHold: number): void {
    for (let i = 0; i < notes.length; i++) {
      const last = i === notes.length - 1;
      tone(this.T, at + i * gap, { wave: 'toy', f0: m2f(notes[i]), env: ENV.toy, hold: last ? lastHold : gap * 0.5, peak: SFX_PEAK.chime * 0.95, lp: 2600, vib: last ? [5.5, 10] : undefined });
    }
  }

  signature(at: number): boolean {
    if (!this.admit('signature', at)) return false;
    this.fanfare(at, [67, 72, 76, 79], 0.085, 0.32);
    return true;
  }

  /** Pouvoir de src/items/powers : son propre au personnage, entendu aussi des karts proches (`vol` < 1). */
  power(at: number, id: string, vol = 1): boolean {
    const play = POWER_SOUNDS[id];
    if (!play) return this.signature(at);
    if (!this.admit('power', at)) return false;
    play(this.T, at, vol);
    return true;
  }

  /** Grosse Valise gagnante : pluie de notes et souffle. */
  jackpot(at: number): boolean {
    if (!this.admit('jackpot', at)) return false;
    const notes = [72, 79, 84, 91];
    for (let i = 0; i < notes.length; i++) ding(this.T, at + i * 0.07, m2f(notes[i]), SFX_PEAK.chime * 0.7);
    return noise(this.T, at, { filter: 'bandpass', f0: 500, f1: 1700, q: 0.9, env: ENV.whoosh, hold: 0.4, peak: SFX_PEAK.item * 0.5, lp: 2600 });
  }

  /** Cage annoncée (Révolution) : un sifflet à coulisse descend jusqu'au « boing » de la chute. */
  cageWarn(at: number): boolean {
    if (!this.admit('cageWarn', at)) return false;
    tone(this.T, at, { wave: 'soft', f0: 1150, f1: 260, glide: 1.05, env: ENV.whoosh, hold: 0.85, peak: SFX_PEAK.item * 0.75, lp: 1900, vib: [7, 35] });
    return tone(this.T, at, { wave: 'toy', f0: m2f(81), env: ENV.toy, hold: 0.05, peak: SFX_PEAK.chime * 0.7, lp: 2400 });
  }

  /** Cage dorée : elle tombe (« boing »), ou s'ouvre (petit oiseau). */
  cage(at: number, inside: boolean): boolean {
    if (!this.admit('cage', at)) return false;
    if (!inside) {
      for (let i = 0; i < 3; i++) tone(this.T, at + i * 0.1, { wave: 'sine', f0: 1500 + i * 130, f1: 1900 + i * 130, glide: 0.06, env: ENV.ding, hold: 0.02, peak: SFX_PEAK.chime * 0.45 });
      return true;
    }
    ding(this.T, at, m2f(67), SFX_PEAK.chime * 0.8);
    return tone(this.T, at + 0.03, { wave: 'soft', f0: 150, f1: 300, glide: 0.3, env: ENV.whoosh, hold: 0.25, peak: SFX_PEAK.item, lp: 1300, vib: [13, 220] });
  }

  lap(at: number): boolean {
    if (!this.admit('lap', at)) return false;
    this.fanfare(at, [67, 72, 76], 0.09, 0.28);
    return true;
  }

  /* ── Vol plané (src/audio/glideAudio.ts) — `T` : sortie spatialisée d'un adversaire (défaut : le joueur) ── */

  /** Ouverture : la toile claque en douceur (deux battements de tissu sourds) puis se gonfle. */
  glideOpen(at: number, vol = 1, T: SfxTarget = this.T): boolean {
    if (!this.admit(T === this.T ? 'glideOpen' : 'glideRemote', at)) return false;
    const k = this.j(50);
    const P = SFX_PEAK.impact * 0.8 * vol;
    noise(T, at, { filter: 'lowpass', f0: 1100 * k, f1: 320, q: 0.6, env: { a: 0.012, d: 0.07, s: 0.25, r: 0.12 }, hold: 0.03, peak: P });
    tone(T, at, { wave: 'sine', f0: 150 * k, f1: 78 * k, glide: 0.12, env: ENV.thud, hold: 0.02, peak: P * 0.6 });
    noise(T, at + 0.1, { filter: 'lowpass', f0: 800 * k, f1: 300, q: 0.6, env: { a: 0.015, d: 0.06, s: 0.2, r: 0.12 }, hold: 0.02, peak: P * 0.55 });
    noise(T, at + 0.08, { filter: 'bandpass', f0: 320, f1: 850, q: 0.9, env: ENV.whoosh, hold: 0.1, peak: P * 0.4, lp: 1800 });
    return true;
  }

  /** Fermeture : la toile se replie (froissement bref, descendant). */
  glideClose(at: number): boolean {
    if (!this.admit('glideClose', at)) return false;
    const T = this.T;
    const k = this.j(50);
    noise(T, at, { filter: 'bandpass', f0: 950 * k, f1: 350, q: 0.9, env: { a: 0.01, d: 0.06, s: 0.3, r: 0.1 }, hold: 0.05, peak: SFX_PEAK.whoosh * 0.75, lp: 1800 });
    tone(T, at, { wave: 'soft', f0: 260 * k, f1: 170 * k, glide: 0.1, env: ENV.click, hold: 0.03, peak: SFX_PEAK.whoosh * 0.3, lp: 900 });
    return true;
  }

  /** Anneau : note claire ; `step` (0 = premier du vol) la fait monter sur une gamme pentatonique. */
  airRing(at: number, step: number, vol = 1, T: SfxTarget = this.T): boolean {
    if (!this.admit(T === this.T ? 'airRing' : 'glideRemote', at)) return false;
    const f = m2f(AIR_RING_NOTES[Math.max(0, Math.min(AIR_RING_NOTES.length - 1, step))]);
    tone(T, at, { wave: 'toy', f0: f * 0.5, env: ENV.toy, hold: 0.04, peak: SFX_PEAK.chime * 0.45 * vol, lp: 2400 });
    return ding(T, at, f, SFX_PEAK.chime * vol, 0.05);
  }

  /** Atterrissage aligné : petite fanfare de trois notes (le choc au sol est joué par `landing`). */
  glideLand(at: number, vol = 1, T: SfxTarget = this.T): boolean {
    if (!this.admit(T === this.T ? 'glideLand' : 'glideRemote', at)) return false;
    const notes = [72, 79, 84];
    for (let i = 0; i < notes.length; i++) {
      const last = i === notes.length - 1;
      tone(T, at + 0.03 + i * 0.075, { wave: 'toy', f0: m2f(notes[i]), env: ENV.toy, hold: last ? 0.16 : 0.03, peak: SFX_PEAK.chime * 0.85 * vol, lp: 2600, vib: last ? [5.5, 9] : undefined });
    }
    return true;
  }

  /** Atterrissage de travers : « pouf » mou, sans punition sonore. */
  glideMiss(at: number): boolean {
    if (!this.admit('glideMiss', at)) return false;
    const T = this.T;
    const k = this.j(30);
    tone(T, at + 0.02, { wave: 'soft', f0: 290 * k, f1: 175 * k, glide: 0.25, env: ENV.toy, hold: 0.14, peak: SFX_PEAK.item * 0.6, lp: 1100, vib: [10, 45] });
    noise(T, at, { filter: 'lowpass', f0: 650, f1: 220, q: 0.6, env: ENV.thud, hold: 0.03, peak: SFX_PEAK.impact * 0.45 });
    return true;
  }

  /** Vol raté (replacement) : sifflet à coulisse qui descend. */
  glideCrash(at: number): boolean {
    if (!this.admit('glideCrash', at)) return false;
    const T = this.T;
    tone(T, at, { wave: 'soft', f0: 640, f1: 170, glide: 0.42, env: ENV.whoosh, hold: 0.22, peak: SFX_PEAK.item * 0.7, lp: 1500 });
    noise(T, at, { filter: 'bandpass', f0: 800, f1: 280, q: 0.9, env: ENV.whoosh, hold: 0.18, peak: SFX_PEAK.whoosh * 0.35, lp: 1600 });
    return true;
  }
}
