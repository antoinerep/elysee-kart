/**
 * Logique audio pure (sans Web Audio) : mapping vitesse → régime moteur, tons de drift,
 * paramètres de roulement par surface, utilitaires musicaux. Testable sous Node.
 */
import type { ItemKind, SurfaceType } from '../core/types';

/* ───────────────────────────── Constantes de mixage (audio uniquement) ───────────────────────────── */

/** Fréquence du moteur au ralenti (Hz). */
export const ENGINE_IDLE_HZ = 55;
/** Fréquence max (haut de la dernière vitesse, Hz) — plage modérée : ronron, jamais de sifflement. */
export const ENGINE_TOP_HZ = 150;
/** Nombre de « rapports » simulés (le pitch retombe à chaque passage). */
export const ENGINE_GEARS = 3;
/** Fraction du régime conservée au passage de rapport (0..1). */
export const ENGINE_SHIFT_DROP = 0.55;
/** Polyphonie maximale tous bus confondus (sources persistantes comprises). */
export const MAX_VOICES = 64;

/**
 * Gain fixe avant le compresseur de bus : les DynamicsCompressor de Web Audio appliquent un gain de
 * compensation automatique (≈ +9 dB pour le couple compresseur + limiteur du maître), repris ici.
 */
export const MASTER_TRIM = 1;
/** Envois vers la petite réverbération partagée (post-volume de chaque bus). */
export const REVERB_SEND = { sfx: 0.22, music: 0.1, voice: 0.08 } as const;
/** Niveau du grain de pneu du drift (avant bus Effets) et surcroît par niveau de mini-turbo. */
export const DRIFT_SCRUB_GAIN = 0.2;
export const DRIFT_LEVEL_GAIN = 0.15;
/** Niveau de la tonalité de drift (relatif au grain) dès le niveau 1 (bleu). */
export const DRIFT_TONE_GAIN = 0.2;

/* ───────────────────────────── Mixage par défaut (panneau Son, touche M) ───────────────────────────── */

export const DEFAULT_MUSIC_VOLUME = 0.7;
export const DEFAULT_SFX_VOLUME = 0.8;
export const DEFAULT_VOICE_VOLUME = 0.8;
export const DEFAULT_ENGINE_VOLUME = 0.35;
/** Ancien niveau crête du moteur joueur (v0.2, avant le retour de playtest), pour mémoire / tests. */
export const LEGACY_ENGINE_PEAK = 0.32 * 0.64;
/** Niveau interne du moteur joueur : base + accélérateur + vitesse (avant le bus « Moteur »). */
export const ENGINE_LEVEL_BASE = 0.2;
export const ENGINE_LEVEL_THROTTLE = 0.1;
export const ENGINE_LEVEL_SPEED = 0.1;
/** Niveau interne d'un moteur de bot (avant atténuation de distance). */
export const BOT_ENGINE_LEVEL = 0.1;
/** Distance (m) au-delà de laquelle un moteur de bot est muet. */
export const BOT_ENGINE_RANGE = 55;
/** En dessous de cette vitesse (m/s) et sans gaz, le moteur s'éteint en fondu. */
export const ENGINE_IDLE_SPEED = 0.4;

/**
 * Niveau cible du moteur du joueur (avant le bus « Moteur »). 0 hors course (menus, résultats, pause)
 * et à l'arrêt sans gaz : plus aucun bourdonnement de fond.
 */
export function engineTargetGain(speed: number, maxSpeed: number, throttle: number, inRace: boolean): number {
  const thr = clamp(throttle, 0, 1);
  if (!inRace) return 0;
  if (Math.abs(speed) < ENGINE_IDLE_SPEED && thr < 0.05) return 0;
  const ratio = maxSpeed > 0.01 ? clamp(Math.abs(speed) / maxSpeed, 0, 1) : 0;
  return ENGINE_LEVEL_BASE + ENGINE_LEVEL_THROTTLE * thr + ENGINE_LEVEL_SPEED * ratio;
}

/** Atténuation linéaire d'un moteur de bot avec la distance (1 au contact, 0 à BOT_ENGINE_RANGE). */
export function botEngineAttenuation(distance: number): number {
  return clamp(1 - distance / BOT_ENGINE_RANGE, 0, 1);
}
/** Nombre max de moteurs de bots spatialisés. */
export const MAX_BOT_ENGINES = 3;

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Régime moteur normalisé 0..1 et rapport engagé à partir de la vitesse.
 * Dans chaque rapport le régime monte de ENGINE_SHIFT_DROP à 1 ; au rapport 0 il part de 0.
 * Écrit dans `out` (zéro allocation).
 */
export function engineRpm(speed: number, maxSpeed: number, out: { rpm: number; gear: number }): { rpm: number; gear: number } {
  const r = maxSpeed > 0.01 ? clamp(Math.abs(speed) / maxSpeed, 0, 1.25) : 0;
  if (r >= 1) {
    // Survitesse (boost) : le régime dépasse légèrement 1.
    out.gear = ENGINE_GEARS - 1;
    out.rpm = 1 + (r - 1) * 0.8;
    return out;
  }
  const scaled = r * ENGINE_GEARS;
  const gear = Math.floor(scaled);
  const within = scaled - gear;
  const base = gear === 0 ? 0 : ENGINE_SHIFT_DROP;
  out.rpm = base + (1 - base) * within;
  out.gear = gear;
  return out;
}

const _rpm = { rpm: 0, gear: 0 };

/**
 * Fréquence fondamentale du moteur (Hz). L'accélérateur ajoute un léger « coup de gaz »,
 * chaque rapport supérieur est un peu plus aigu.
 */
export function engineFrequency(speed: number, maxSpeed: number, throttle: number): number {
  engineRpm(speed, maxSpeed, _rpm);
  const gearLift = _rpm.gear * 9;
  const span = ENGINE_TOP_HZ - ENGINE_IDLE_HZ - (ENGINE_GEARS - 1) * 9;
  return ENGINE_IDLE_HZ + gearLift + span * _rpm.rpm + clamp(throttle, 0, 1) * 6;
}

/** Coupure plafonnée du filtre moteur (Hz) : timbre doux, aucun aigu agressif. */
export const ENGINE_CUTOFF_MAX = 900;
/** Fréquence de coupure du filtre moteur (Hz) : s'ouvre un peu à l'accélération, plafonnée. */
export function engineCutoff(freq: number, throttle: number, boosting: boolean): number {
  return clamp(freq * (3 + clamp(throttle, 0, 1) * 2.5) + (boosting ? 250 : 0), 250, ENGINE_CUTOFF_MAX);
}

/** Centre du passe-bande (large) du grain de drift selon le niveau 0..3 (monte avec le niveau, reste sous 1,2 kHz). */
export const DRIFT_BAND_HZ: readonly number[] = [620, 740, 880, 1050];
export function driftBandFrequency(level: number): number {
  const i = clamp(Math.round(level), 0, DRIFT_BAND_HZ.length - 1);
  return DRIFT_BAND_HZ[i];
}

/** Paramètres du bruit de roulement par surface. */
export interface RumbleParams {
  /** Type de filtre appliqué au bruit. */
  filter: BiquadFilterType;
  /** Fréquence du filtre (Hz). */
  freq: number;
  q: number;
  /** Gain à vitesse max. */
  gain: number;
  /** Modulation d'amplitude (cahots) : fréquence par m/s, 0 = aucune. */
  bumpPerMps: number;
  /** Profondeur de la modulation 0..1. */
  bumpDepth: number;
}

const RUMBLE: Readonly<Record<SurfaceType, RumbleParams>> = {
  road: { filter: 'lowpass', freq: 260, q: 0.7, gain: 0.05, bumpPerMps: 0, bumpDepth: 0 },
  boost: { filter: 'lowpass', freq: 400, q: 0.7, gain: 0.06, bumpPerMps: 0, bumpDepth: 0 },
  ramp: { filter: 'lowpass', freq: 320, q: 0.7, gain: 0.06, bumpPerMps: 0, bumpDepth: 0 },
  offroad: { filter: 'bandpass', freq: 520, q: 0.9, gain: 0.22, bumpPerMps: 0.55, bumpDepth: 0.35 },
  dirt: { filter: 'lowpass', freq: 700, q: 1.2, gain: 0.18, bumpPerMps: 0.4, bumpDepth: 0.25 },
  cobbles: { filter: 'bandpass', freq: 380, q: 2.5, gain: 0.2, bumpPerMps: 1.1, bumpDepth: 0.8 },
  water: { filter: 'bandpass', freq: 1400, q: 0.8, gain: 0.24, bumpPerMps: 0.25, bumpDepth: 0.5 },
};

export function rumbleParams(surface: string | undefined): RumbleParams {
  return (surface && (RUMBLE as Record<string, RumbleParams>)[surface]) || RUMBLE.road;
}

/** Note MIDI → fréquence (La4 = 69 = 440 Hz). */
export function midiToFreq(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

/** Degré (peut sortir de la gamme : octaves auto) → note MIDI. */
export function degreeToMidi(root: number, scale: readonly number[], degree: number): number {
  const n = scale.length;
  const oct = Math.floor(degree / n);
  const idx = degree - oct * n;
  return root + oct * 12 + scale[idx];
}

/** Volume perçu → gain (courbe quadratique, plus naturelle qu'un gain linéaire). */
export function volumeToGain(v: number): number {
  const c = clamp(v, 0, 1);
  return c * c;
}

/** Retrouve l'objet à partir d'un libellé HUD (« Coalition Boost ×3 », « Motion de Censure »…). */
export function itemFromLabel(label: string | undefined): ItemKind | null {
  if (!label) return null;
  const l = label.toLowerCase();
  if (l.includes('tract')) return 'tract';
  if (l.includes('triple')) return 'tripleSondage';
  if (l.includes('langue de bois')) return 'langueDeBois';
  if (l.includes('promesse')) return 'promesse';
  if (l.includes('référendum') || l.includes('referendum')) return 'referendum';
  if (l.includes('grève') || l.includes('greve')) return 'greve';
  if (l.includes('remaniement')) return 'remaniement';
  if (l.includes('remontada')) return 'fusee';
  if (l.includes('immunité')) return 'etoile';
  if (l.includes('valise')) return 'valise';
  if (l.includes('révolution')) return 'revolution';
  if (l.includes('veste')) return 'trahison';
  if (l === 'fusion') return 'fusion';
  if (l.includes('coup d')) return 'coupEtat';
  if (l.includes('téléguid') || l.includes('teleguid')) return 'sondageGuide';
  if (l.includes('sondage')) return 'sondageExpress';
  if (l.includes('coalition')) return 'coalition';
  if (l.includes('bouclier')) return 'bouclier';
  if (l.includes('censure')) return 'censure';
  return null;
}

/** Compteur de voix partagé (budget de polyphonie). */
export class VoiceBudget {
  active = 0;
  constructor(readonly max: number = MAX_VOICES) {}
  /** Réserve n voix ; false si le budget est dépassé (la note est alors ignorée). */
  acquire(n = 1): boolean {
    if (this.active + n > this.max) return false;
    this.active += n;
    return true;
  }
  release(n = 1): void {
    this.active = Math.max(0, this.active - n);
  }
}
