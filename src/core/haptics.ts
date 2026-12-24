/**
 * Vibrations des manettes (`GamepadHapticActuator.playEffect`, « dual-rumble »). Lit les compteurs des karts et les
 * événements de course déjà existants ; chaque joueur local ne sent que ce qui arrive à SON kart. Effets courts, dosés
 * selon la force, séparés par un silence : jamais de vibration continue. Navigateur ou manette sans moteur : rien.
 * Constantes d'ergonomie (aucun effet sur la conduite), reportées dans DESIGN.md §9.1. Aucune allocation par image.
 */
import type { Kart } from '../physics/Kart';
import { getA11yPrefs, reducedMotionActive } from '../ui/a11yPrefs';
import type { GameEvent } from './types';

export type HapticKind = 'item' | 'level' | 'landing' | 'bump' | 'wall' | 'turbo' | 'hit';

interface Spec {
  /** Un effet plus important coupe le précédent ; un moins important est ignoré tant qu'il dure. */
  rank: number;
  /** Délai minimal (ms) avant de rejouer le même effet. */
  gap: number;
  /** [force nulle, force maximale] */
  ms: readonly [number, number];
  strong: readonly [number, number];
  weak: readonly [number, number];
}

export const HAPTIC_SPECS: Readonly<Record<HapticKind, Spec>> = {
  item: { rank: 1, gap: 300, ms: [40, 40], strong: [0, 0], weak: [0.35, 0.35] },
  level: { rank: 1, gap: 100, ms: [30, 50], strong: [0, 0.1], weak: [0.25, 0.55] },
  landing: { rank: 2, gap: 300, ms: [40, 110], strong: [0.2, 0.7], weak: [0.1, 0.3] },
  bump: { rank: 3, gap: 400, ms: [50, 110], strong: [0.15, 0.6], weak: [0.25, 0.55] },
  wall: { rank: 3, gap: 400, ms: [60, 140], strong: [0.25, 0.8], weak: [0.2, 0.5] },
  turbo: { rank: 4, gap: 300, ms: [160, 160], strong: [0.5, 0.5], weak: [0.8, 0.8] },
  hit: { rank: 5, gap: 500, ms: [120, 240], strong: [0.5, 1], weak: [0.4, 0.8] },
};
/** Silence (ms) après un effet, sauf si le suivant est plus important. */
export const HAPTIC_REST_MS = 80;
/** « Mouvements réduits » : force et durée multipliées par… */
export const HAPTIC_REDUCED_FORCE = 0.5;
export const HAPTIC_REDUCED_TIME = 0.6;
/** Vitesse (m/s) à laquelle un choc est le plus faible / le plus fort. */
export const HAPTIC_SPEED: Readonly<Record<'wall' | 'bump' | 'landing', readonly [number, number]>> = { wall: [1.5, 14], bump: [2, 12], landing: [4, 20] };

export interface Dose {
  startDelay: number;
  duration: number;
  strongMagnitude: number;
  weakMagnitude: number;
}

const clamp01 = (v: number): number => (v > 0 ? Math.min(1, v) : 0);
const mix = (r: readonly [number, number], f: number): number => r[0] + (r[1] - r[0]) * f;

/** Vitesse de choc (m/s) → force 0..1. */
export function impactForce(kind: 'wall' | 'bump' | 'landing', speed: number): number {
  const [a, b] = HAPTIC_SPEED[kind];
  return clamp01((speed - a) / (b - a));
}

/** Remplit `out` (réutilisé) avec l'effet `kind` à la force 0..1. */
export function hapticDose(out: Dose, kind: HapticKind, force: number, reduced: boolean): Dose {
  const s = HAPTIC_SPECS[kind];
  const f = clamp01(force);
  const k = reduced ? HAPTIC_REDUCED_FORCE : 1;
  out.startDelay = 0;
  out.duration = Math.round(mix(s.ms, f) * (reduced ? HAPTIC_REDUCED_TIME : 1));
  out.strongMagnitude = mix(s.strong, f) * k;
  out.weakMagnitude = mix(s.weak, f) * k;
  return out;
}

type HapticKart = Pick<
  Kart,
  'wallHitCount' | 'lastWallHitSpeed' | 'bumpCount' | 'lastBumpSpeed' | 'landingCount' | 'lastLandingSpeed' | 'miniTurboCount' | 'lastMiniTurboLevel' | 'hitCount' | 'spinoutTime' | 'driftLevel' | 'drifting'
>;

/** Ce qui est lu d'une course (testable sans RaceManager). */
export interface HapticRace {
  readonly karts: readonly HapticKart[];
  readonly racers: readonly { readonly finished: boolean }[];
  isAutopilot(i: number): boolean;
}

export interface HapticPads {
  /** Manette que le joueur `i` a en main (null : clavier, doigt, aucune). */
  padInUse(i: number): Gamepad | null;
}

const NO_KIND = -1;
const KINDS: readonly HapticKind[] = ['item', 'level', 'landing', 'bump', 'wall', 'turbo', 'hit'];

class Slot {
  wall = 0;
  bump = 0;
  landing = 0;
  mini = 0;
  hit = 0;
  level = 0;
  /** Effet le plus important demandé pendant l'image (index dans KINDS). */
  want = NO_KIND;
  force = 0;
  rank = 0;
  quietUntil = -1e9;
  readonly next = new Float64Array(KINDS.length).fill(-1e9);
}

const noop = (): void => {};

export class Haptics {
  /** Vibration du téléphone, posée par src/mobile (essai du réglage quand aucune manette ne vibre). */
  phone: ((ms: number) => void) | null = null;
  /** Effets joués, par joueur (debug, tests). */
  readonly played: [number, number] = [0, 0];
  private readonly slots = [new Slot(), new Slot()];
  private readonly dose: Dose = { startDelay: 0, duration: 0, strongMagnitude: 0, weakMagnitude: 0 };
  /** Relais à deux : un seul kart, le conducteur sent la route et l'autre reçoit les objets. */
  private crew: { readonly driver: number; readonly holder: number } | null = null;
  private locals = 0;

  constructor(private readonly pads: HapticPads) {}

  /** Nouvelle course : repart des compteurs actuels. `locals` : karts conduits sur ce poste (0 = démo). */
  bind(race: HapticRace, locals: number, crew: { readonly driver: number; readonly holder: number } | null = null): void {
    this.locals = Math.min(locals, this.slots.length);
    this.crew = crew;
    for (const s of this.slots) {
      s.want = NO_KIND;
      s.level = 0;
    }
    for (let i = 0; i < this.locals; i++) this.sync(this.slots[i], race.karts[i]);
  }

  private sync(s: Slot, k: HapticKart): void {
    s.wall = k.wallHitCount;
    s.bump = k.bumpCount;
    s.landing = k.landingCount;
    s.mini = k.miniTurboCount;
    s.hit = k.hitCount;
    s.level = k.drifting ? k.driftLevel : 0;
  }

  private ask(player: number, kind: HapticKind, force: number): void {
    const s = this.slots[player];
    if (!s) return;
    const i = KINDS.indexOf(kind);
    if (s.want !== NO_KIND && HAPTIC_SPECS[KINDS[s.want]].rank > HAPTIC_SPECS[kind].rank) return;
    s.force = s.want === i ? Math.max(s.force, force) : force;
    s.want = i;
  }

  /** Événement de course : objet reçu, coup reçu. */
  onEvent(e: GameEvent): void {
    if (e.type === 'itemGet' && e.racerId < this.locals) this.ask(this.crew ? this.crew.holder : e.racerId, 'item', 0);
    else if (e.type === 'hit' && e.targetId !== undefined && e.targetId < this.locals) this.ask(this.crew ? this.crew.driver : e.targetId, 'hit', e.effect?.kind === 'spinout' ? 1 : 0.4);
  }

  /** Une image de course (hors pause), après les pas de simulation. `now` en ms. */
  update(now: number, race: HapticRace): void {
    for (let i = 0; i < this.locals; i++) {
      const k = race.karts[i];
      const s = this.slots[i];
      const p = this.crew ? this.crew.driver : i;
      if (k.wallHitCount !== s.wall) this.ask(p, 'wall', impactForce('wall', k.lastWallHitSpeed));
      if (k.bumpCount !== s.bump) this.ask(p, 'bump', impactForce('bump', k.lastBumpSpeed));
      if (k.landingCount !== s.landing) this.ask(p, 'landing', impactForce('landing', k.lastLandingSpeed));
      if (k.miniTurboCount !== s.mini && k.lastMiniTurboLevel === 3) this.ask(p, 'turbo', 1);
      if (k.hitCount !== s.hit) this.ask(p, 'hit', k.spinoutTime > 0 ? 1 : 0.4);
      if (k.drifting && k.driftLevel > s.level) this.ask(p, 'level', (k.driftLevel - 1) / 2);
      this.sync(s, k);
      // Arrivé ou remplacé : le kart roule tout seul.
      if (race.racers[i].finished || race.isAutopilot(i)) this.slots[p].want = NO_KIND;
    }
    for (let p = 0; p < this.slots.length; p++) this.flush(p, now);
  }

  private flush(p: number, now: number): void {
    const s = this.slots[p];
    if (s.want === NO_KIND) return;
    const i = s.want;
    s.want = NO_KIND;
    const kind = KINDS[i];
    const spec = HAPTIC_SPECS[kind];
    if (now < s.next[i] || (now < s.quietUntil && spec.rank <= s.rank)) return;
    if (!this.play(p, kind, s.force)) return;
    s.rank = spec.rank;
    s.next[i] = now + spec.gap;
    s.quietUntil = now + this.dose.duration + HAPTIC_REST_MS;
  }

  /** Le joueur a-t-il en main une manette qui sait vibrer ? */
  canRumble(p: number): boolean {
    return typeof this.pads.padInUse(p)?.vibrationActuator?.playEffect === 'function';
  }

  private play(p: number, kind: HapticKind, force: number): boolean {
    if (!getA11yPrefs().vibration || !this.canRumble(p)) return false;
    hapticDose(this.dose, kind, force, reducedMotionActive());
    try {
      const r = this.pads.padInUse(p)?.vibrationActuator.playEffect('dual-rumble', this.dose) as Promise<unknown> | undefined;
      r?.catch?.(noop);
    } catch {
      return false; // effet non géré par cette manette
    }
    this.played[p]++;
    return true;
  }

  /** Réglage remis à « Oui » : un essai bref, pour sentir ce qu'on vient de choisir. */
  preview(): void {
    let any = false;
    for (let p = 0; p < this.slots.length; p++) if (this.play(p, 'bump', 0.5)) any = true;
    if (!any) this.phone?.(40);
  }
}
