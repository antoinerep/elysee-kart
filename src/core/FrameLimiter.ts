/**
 * Limiteur d'images : décide, à chaque `requestAnimationFrame`, si l'image doit être calculée.
 *
 * - Cadence régulière : on garde une image sur `divisor` (entier), jamais une alternance 1 / 2 rafraîchissements.
 *   L'écran à 120 Hz donne 60, 144 Hz donne 72, 90 Hz donne 45. Un dépassement de 30 % est toléré :
 *   un écran à 75 Hz reste à 75, plutôt que de tomber à 37,5.
 * - La période de l'écran est estimée sur les intervalles entre rAF (les images sautées ne coûtent rien, leurs
 *   intervalles restent donc fidèles) ; la moyenne absorbe l'arrondi à 1 ms de Safari et Firefox.
 * - La décision porte sur le temps écoulé depuis la dernière image, à une demi-période près : ni la gigue ni un
 *   rafraîchissement manqué ne décalent la suite.
 * La physique garde son pas fixe : elle rattrape le temps écoulé entre deux images rendues.
 */
import { t } from '../i18n';

export type FpsCap = 30 | 60 | 0;
/** Ordre de défilement dans le panneau Graphismes (0 = sans limite). */
export const FPS_CAP_ORDER: readonly FpsCap[] = [60, 30, 0];
export const FPS_CAP_LABELS: Record<FpsCap, string> = { 60: '60', 30: t('gfx.fpsEco'), 0: t('gfx.fpsNone') };
export const FPS_CAP_KEY = 'elysee-kart.fpsCap';
export const FPS_CAP_DEFAULT: FpsCap = 60;

/** Dépassement toléré de la limite : 75 Hz n'est pas divisé par deux (saccadé), 144 Hz l'est une seule fois (72). */
const CAP_SLACK = 1.3;
/** Intervalles mesurés par estimation de la période de l'écran. */
const SAMPLES = 24;
/** Au-delà (ms) : chargement ou retour d'onglet, exclu de l'estimation. */
const HITCH_MS = 100;
/** Avant la première estimation : part de l'intervalle visé à partir de laquelle on accepte l'image. */
const BOOT_FRACTION = 0.75;

export class FrameLimiter {
  /** Une image rendue tous les `divisor` rafraîchissements. */
  divisor = 1;
  /** Période estimée de l'écran (ms), 0 = pas encore connue. */
  period = 0;
  private cap: number;
  private lastTick = -1;
  private lastFrame = -1;
  private readonly samples = new Float64Array(SAMPLES);
  private readonly sorted = new Float64Array(SAMPLES);
  private count = 0;
  private forced = false;

  constructor(cap = 60) {
    this.cap = cap;
  }

  /** Limite courante en images par seconde (0 = aucune). */
  get limit(): number {
    return this.cap;
  }

  setLimit(cap: number): void {
    if (cap === this.cap) return;
    this.cap = cap;
    this.updateDivisor();
  }

  /** La prochaine image sera rendue quoi qu'il arrive (réaction immédiate à une action). */
  force(): void {
    this.forced = true;
  }

  /** La boucle est passée par une minuterie : le prochain intervalle ne mesure pas l'écran. */
  interrupt(): void {
    this.lastTick = -1;
    this.lastFrame = -1;
  }

  /** Durée visée entre deux images (ms) : sert de budget à la qualité automatique. */
  get budgetMs(): number {
    const base = 1000 / 60;
    if (this.cap <= 0) return base;
    // Écran non divisé : le budget reste celui de la limite, sinon un appareil saturé passerait pour un écran lent.
    return this.divisor > 1 ? Math.max(1000 / this.cap, this.divisor * this.period) : 1000 / this.cap;
  }

  /** À chaque rAF. Vrai = calculer et rendre cette image. */
  tick(now: number): boolean {
    if (this.lastTick >= 0) this.sample(now - this.lastTick);
    this.lastTick = now;
    const since = now - this.lastFrame;
    const due = this.forced || this.lastFrame < 0 || since < 0 || this.cap <= 0 || since >= this.threshold();
    if (!due) return false;
    this.forced = false;
    this.lastFrame = now;
    return true;
  }

  private threshold(): number {
    if (this.period <= 0) return (1000 / this.cap) * BOOT_FRACTION;
    return (this.divisor - 0.5) * this.period;
  }

  private sample(d: number): void {
    if (!(d > 0) || d > HITCH_MS) return;
    this.samples[this.count++] = d;
    if (this.count < SAMPLES) return;
    this.count = 0;
    // Intervalle de référence bas (les images longues sont des multiples), puis moyenne de ses voisins.
    this.sorted.set(this.samples);
    this.sorted.sort();
    // (2e passe recentrée sur la 1re moyenne : le quart bas est biaisé par la gigue).
    this.period = this.meanAround(this.meanAround(this.sorted[SAMPLES >> 2]));
    this.updateDivisor();
  }

  private meanAround(ref: number): number {
    let sum = 0;
    let n = 0;
    for (let i = 0; i < SAMPLES; i++) {
      const v = this.sorted[i];
      if (v < ref * 0.6 || v > ref * 1.4) continue;
      sum += v;
      n++;
    }
    return n > 0 ? sum / n : ref;
  }

  private divisorAt(cap: number): number {
    return cap > 0 && this.period > 0 ? Math.max(1, Math.ceil(1000 / this.period / (cap * CAP_SLACK))) : 1;
  }

  /** Durée (ms) entre deux images si la limite était `cap` (0 = écran pas encore mesuré). */
  intervalAt(cap: number): number {
    return this.period * this.divisorAt(cap);
  }

  private updateDivisor(): void {
    this.divisor = this.divisorAt(this.cap);
  }
}

/** Limite choisie par le joueur (défaut : 60). */
export function loadFpsCap(storage: Pick<Storage, 'getItem'> | null = safeStorage()): FpsCap {
  try {
    const v = storage?.getItem(FPS_CAP_KEY);
    return v === '30' ? 30 : v === '0' ? 0 : FPS_CAP_DEFAULT;
  } catch {
    return FPS_CAP_DEFAULT;
  }
}

export function saveFpsCap(cap: FpsCap, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try {
    storage?.setItem(FPS_CAP_KEY, String(cap));
  } catch {
    /* non mémorisé */
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}
