/**
 * Logique pure des effets sonores (sans Web Audio, testable sous Node) :
 * enveloppes ADSR, règles de polyphonie / répétition par effet, variation de hauteur,
 * courbe du limiteur doux, réponse impulsionnelle de la petite réverbération partagée.
 */

/* ───────────────────────────── Enveloppes ───────────────────────────── */

/** Enveloppe ADSR (s ; `s` = niveau de maintien relatif 0..1). Attaque et relâche jamais nulles : aucun clic. */
export interface Adsr {
  readonly a: number;
  readonly d: number;
  readonly s: number;
  readonly r: number;
}

/** Attaque / relâche minimales tolérées (s) : en dessous, une enveloppe « claque ». */
export const MIN_ATTACK = 0.002;
export const MIN_RELEASE = 0.02;

/** Enveloppes de la palette (une par « geste » sonore). */
export const ENV = {
  /** Clic doux d'interface. */
  click: { a: 0.003, d: 0.03, s: 0, r: 0.04 },
  /** Petite cloche / ding : attaque nette mais arrondie, longue queue. */
  ding: { a: 0.003, d: 0.12, s: 0.25, r: 0.25 },
  /** Note de jouet (fanfare, bips) : légère tenue. */
  toy: { a: 0.006, d: 0.08, s: 0.55, r: 0.09 },
  /** Bip de feu : rond, tenu. */
  beep: { a: 0.008, d: 0.05, s: 0.8, r: 0.08 },
  /** Coup sourd (impacts, atterrissage). */
  thud: { a: 0.004, d: 0.09, s: 0.15, r: 0.12 },
  /** Souffle (boost, vent, figures) : attaque lente, relâche longue. */
  whoosh: { a: 0.06, d: 0.15, s: 0.6, r: 0.25 },
  /** Nappe douce (bouclier). */
  pad: { a: 0.12, d: 0.2, s: 0.7, r: 0.4 },
  /** Bois / papier : très court. */
  tick: { a: 0.002, d: 0.025, s: 0, r: 0.03 },
  /** Cuivre / corne (grève, fanfares graves). */
  horn: { a: 0.03, d: 0.1, s: 0.75, r: 0.12 },
  /** Gong / cloche grave. */
  gong: { a: 0.004, d: 0.4, s: 0.3, r: 0.9 },
} as const satisfies Record<string, Adsr>;

export type EnvId = keyof typeof ENV;

/** Durée totale (s) d'une enveloppe tenue `hold` s après l'attaque. */
export function envDuration(env: Adsr, hold: number): number {
  return env.a + Math.max(0, hold) + env.r;
}

/** Valeur d'une enveloppe (relative au pic) au temps `t` (s) depuis le début — référence pour les tests. */
export function envValue(env: Adsr, hold: number, t: number): number {
  if (t <= 0) return 0;
  if (t < env.a) return t / env.a;
  const relAt = env.a + Math.max(0, hold);
  const decayed = (tt: number): number => env.s + (1 - env.s) * Math.exp((-3 * tt) / Math.max(1e-4, env.d));
  if (t < relAt) return decayed(t - env.a);
  const v0 = decayed(relAt - env.a);
  if (t >= relAt + env.r) return 0;
  return v0 * Math.exp((-6 * (t - relAt)) / env.r);
}

/* ───────────────────────────── Polyphonie / répétition ───────────────────────────── */

/** Effets ponctuels de la palette. */
export type SfxId =
  | 'menuMove'
  | 'menuSelect'
  | 'countdownBeep'
  | 'countdownGo'
  | 'miniturbo'
  | 'driftLevel'
  | 'boost'
  | 'trick'
  | 'landing'
  | 'wallHit'
  | 'boxOpen'
  | 'rouletteTick'
  | 'itemGet'
  | 'coin'
  | 'coinLoss'
  | 'toll'
  | 'gust'
  | 'splat'
  | 'conjOk'
  | 'conjKo'
  | 'conjSkip'
  | 'item'
  | 'zoneItem'
  | 'hitTaken'
  | 'hitGiven'
  | 'shieldBlock'
  | 'signature'
  | 'power'
  | 'jackpot'
  | 'cage'
  | 'cageWarn'
  | 'coup'
  | 'lap'
  | 'glideOpen'
  | 'glideClose'
  | 'airRing'
  | 'glideLand'
  | 'glideMiss'
  | 'glideCrash'
  | 'glideRemote';

export interface SfxRule {
  /** Instances simultanées max de cet effet. */
  readonly max: number;
  /** Écart minimal (s) entre deux déclenchements (anti-mitraillette). */
  readonly gap: number;
  /** Durée nominale (s) d'une instance (pour compter les instances actives). */
  readonly len: number;
  /** Voix (sources) consommées par une instance : l'effet n'est joué que si le budget les a toutes. */
  readonly voices: number;
}

export const SFX_RULES: Readonly<Record<SfxId, SfxRule>> = {
  menuMove: { max: 2, gap: 0.035, len: 0.08, voices: 1 },
  menuSelect: { max: 1, gap: 0.08, len: 0.3, voices: 2 },
  countdownBeep: { max: 1, gap: 0.3, len: 0.35, voices: 2 },
  countdownGo: { max: 1, gap: 0.3, len: 0.7, voices: 3 },
  miniturbo: { max: 1, gap: 0.15, len: 0.45, voices: 2 },
  driftLevel: { max: 1, gap: 0.1, len: 0.25, voices: 1 },
  boost: { max: 1, gap: 0.2, len: 0.8, voices: 2 },
  trick: { max: 1, gap: 0.2, len: 0.45, voices: 3 },
  landing: { max: 1, gap: 0.12, len: 0.3, voices: 3 },
  wallHit: { max: 2, gap: 0.12, len: 0.3, voices: 3 },
  boxOpen: { max: 1, gap: 0.2, len: 0.3, voices: 3 },
  rouletteTick: { max: 2, gap: 0.05, len: 0.06, voices: 1 },
  itemGet: { max: 1, gap: 0.15, len: 0.5, voices: 4 },
  coin: { max: 3, gap: 0.045, len: 0.3, voices: 4 },
  coinLoss: { max: 1, gap: 0.25, len: 0.45, voices: 3 },
  toll: { max: 1, gap: 0.5, len: 0.6, voices: 3 },
  gust: { max: 1, gap: 2, len: 2.6, voices: 2 },
  splat: { max: 2, gap: 0.2, len: 0.45, voices: 3 },
  conjOk: { max: 1, gap: 0.3, len: 0.6, voices: 4 },
  conjKo: { max: 1, gap: 0.3, len: 0.5, voices: 2 },
  conjSkip: { max: 1, gap: 0.3, len: 0.3, voices: 1 },
  item: { max: 2, gap: 0.08, len: 1.2, voices: 6 },
  zoneItem: { max: 1, gap: 0.3, len: 2, voices: 9 },
  hitTaken: { max: 1, gap: 0.25, len: 0.8, voices: 5 },
  hitGiven: { max: 2, gap: 0.12, len: 0.3, voices: 2 },
  shieldBlock: { max: 1, gap: 0.15, len: 0.5, voices: 3 },
  signature: { max: 1, gap: 0.5, len: 0.9, voices: 5 },
  power: { max: 2, gap: 0.12, len: 1.5, voices: 6 },
  jackpot: { max: 1, gap: 0.5, len: 0.9, voices: 9 },
  cage: { max: 1, gap: 0.3, len: 0.8, voices: 4 },
  cageWarn: { max: 1, gap: 0.5, len: 1.2, voices: 3 },
  coup: { max: 1, gap: 0.5, len: 1.4, voices: 7 },
  lap: { max: 1, gap: 0.5, len: 0.7, voices: 4 },
  glideOpen: { max: 2, gap: 0.1, len: 0.5, voices: 4 },
  glideClose: { max: 2, gap: 0.1, len: 0.25, voices: 2 },
  airRing: { max: 3, gap: 0.06, len: 0.4, voices: 3 },
  glideLand: { max: 2, gap: 0.2, len: 0.6, voices: 4 },
  glideMiss: { max: 1, gap: 0.2, len: 0.45, voices: 3 },
  glideCrash: { max: 1, gap: 0.3, len: 0.6, voices: 2 },
  glideRemote: { max: 2, gap: 0.12, len: 0.5, voices: 4 },
};

/** Plus grand `max` de la table (taille des anneaux préalloués). */
const MAX_INSTANCES = 4;

/**
 * Garde-fou par effet : limite le nombre d'instances simultanées et l'écart entre deux déclenchements.
 * Sans allocation après construction.
 */
export class SfxGate {
  private readonly ends = new Map<SfxId, Float64Array>();
  private readonly last = new Map<SfxId, number>();

  constructor(private readonly rules: Readonly<Record<SfxId, SfxRule>> = SFX_RULES) {
    for (const id of Object.keys(rules) as SfxId[]) {
      this.ends.set(id, new Float64Array(Math.min(MAX_INSTANCES, Math.max(1, rules[id].max))).fill(-Infinity));
      this.last.set(id, -Infinity);
    }
  }

  /** Instances encore actives de `id` à l'instant `now`. */
  active(id: SfxId, now: number): number {
    const e = this.ends.get(id);
    if (!e) return 0;
    let n = 0;
    for (let i = 0; i < e.length; i++) if (e[i] > now) n++;
    return n;
  }

  /** true (et réserve une instance) si l'effet peut être joué maintenant. */
  tryStart(id: SfxId, now: number, len = this.rules[id].len): boolean {
    const e = this.ends.get(id);
    if (!e) return false;
    if (now - (this.last.get(id) ?? -Infinity) < this.rules[id].gap - 1e-9) return false;
    let slot = -1;
    for (let i = 0; i < e.length; i++) {
      if (e[i] <= now + 1e-9) {
        slot = i;
        break;
      }
    }
    if (slot < 0) return false;
    e[slot] = now + len;
    this.last.set(id, now);
    return true;
  }
}

/* ───────────────────────────── Hauteur ───────────────────────────── */

/** Facteur de hauteur aléatoire dans ±`cents` (légère variation : deux coups ne sonnent jamais identiques). */
export function jitter(cents: number, rnd: () => number = Math.random): number {
  return Math.pow(2, (cents * (rnd() * 2 - 1)) / 1200);
}

/** Tonalité du crissement de drift par niveau de mini-turbo (0 = pas encore, 1 bleu, 2 orange, 3 violet), Hz. */
export const DRIFT_TONE_HZ: readonly number[] = [0, 330, 440, 587];
export function driftToneFrequency(level: number): number {
  const i = Math.max(0, Math.min(DRIFT_TONE_HZ.length - 1, Math.round(level)));
  return DRIFT_TONE_HZ[i];
}

/* ───────────────────────────── Bus maître ───────────────────────────── */

/** Plafond du limiteur doux (amplitude linéaire, ≈ −0,5 dBFS). */
export const SOFT_CLIP_CEILING = 0.94;
/** Seuil sous lequel le limiteur doux est transparent (amplitude linéaire). */
export const SOFT_CLIP_KNEE = 0.6;

/**
 * Courbe de WaveShaper du limiteur doux : identité sous SOFT_CLIP_KNEE, puis saturation tanh
 * tendant vers SOFT_CLIP_CEILING. Monotone, impaire. `n` points sur [−1, 1].
 */
export function softClipCurve(n = 2049): Float32Array {
  const c = new Float32Array(n);
  const room = SOFT_CLIP_CEILING - SOFT_CLIP_KNEE;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const ax = Math.abs(x);
    const y = ax <= SOFT_CLIP_KNEE ? ax : SOFT_CLIP_KNEE + room * Math.tanh((ax - SOFT_CLIP_KNEE) / room);
    c[i] = Math.sign(x) * y;
  }
  return c;
}

/**
 * Réponse impulsionnelle stéréo de la petite réverbération partagée (« pièce » courte) :
 * bruit déterministe à décroissance exponentielle, assombri au fil du temps (passe-bas à un pôle qui se ferme),
 * pré-délai court. Normalisée (énergie unité) pour que le niveau de retour ne dépende pas de la durée.
 */
export function reverbImpulse(sampleRate: number, seconds = 0.7, preDelay = 0.012, seed = 0x51ced): [Float32Array, Float32Array] {
  const len = Math.max(1, Math.floor(sampleRate * seconds));
  const pre = Math.floor(sampleRate * preDelay);
  const out: [Float32Array, Float32Array] = [new Float32Array(len), new Float32Array(len)];
  let s = seed >>> 0;
  for (let ch = 0; ch < 2; ch++) {
    const d = out[ch];
    let lp = 0;
    let energy = 0;
    for (let i = pre; i < len; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const white = s / 2147483648 - 1;
      const k = (i - pre) / (len - pre);
      // coefficient du passe-bas : ouvert au début (brillant), fermé à la fin (queue sombre)
      const a = 0.65 - 0.5 * k;
      lp += a * (white - lp);
      const v = lp * Math.exp(-5.5 * k) * (1 - Math.exp(-(i - pre) / (sampleRate * 0.002)));
      d[i] = v;
      energy += v * v;
    }
    const norm = energy > 0 ? 1 / Math.sqrt(energy) : 0;
    for (let i = 0; i < len; i++) d[i] *= norm;
  }
  return out;
}
