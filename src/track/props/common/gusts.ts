/**
 * Rafales d'un circuit venteux (Tempête au sommet, burle de Monistrol) : cycle tiré une fois pour toutes, puis fonction pure
 * du temps de course. Même vent pour tous, sans message réseau, identique après un rejeu. N'alloue rien à l'exécution.
 */
import { mulberry32 } from '../../TrackBuilder';

export interface Gust {
  /** Début de l'annonce, dans le cycle (s). */
  readonly at: number;
  readonly x: number;
  readonly z: number;
  readonly power: number;
}

export interface GustRules {
  /** Annonce, montée, plein vent, descente (s). */
  readonly warn: number;
  readonly rise: number;
  readonly hold: number;
  readonly fall: number;
  /** Cycle (s), rafales par cycle, force la plus faible (part de la pleine), vitesse de dérive de la pleine (m/s). */
  readonly cycle: number;
  readonly count: number;
  readonly min: number;
  readonly speed: number;
  /** Aucune annonce avant ce temps de course (s). */
  readonly calmStart: number;
}

/** État du vent, réécrit par `stepGusts`. */
export interface Wind {
  windX: number;
  windZ: number;
  dirX: number;
  dirZ: number;
  force: number;
  warn: number;
}

export const smooth = (f: number): number => (f <= 0 ? 0 : f >= 1 ? 1 : f * f * (3 - 2 * f));

/** Rafales d'un cycle, espacées à peu près régulièrement ; `heading` : direction de la suivante (rad, 0 = +Z). */
export function drawGusts(seed: number, g: GustRules, heading: (rnd: () => number) => number): Gust[] {
  const rnd = mulberry32(seed);
  const slot = g.cycle / g.count;
  const whole = g.warn + g.rise + g.hold + g.fall;
  const out: Gust[] = [];
  for (let i = 0; i < g.count; i++) {
    const a = heading(rnd);
    out.push({ at: i * slot + rnd() * (slot - whole - 0.4), x: Math.sin(a), z: Math.cos(a), power: g.min + (1 - g.min) * rnd() });
  }
  return out;
}

export function stepGusts(out: Wind, gusts: readonly Gust[], g: GustRules, raceTime: number): void {
  out.force = out.warn = out.windX = out.windZ = 0;
  if (raceTime < 0) return;
  const u = raceTime % g.cycle;
  for (let i = 0; i < gusts.length; i++) {
    const q = gusts[i];
    const a = u - q.at;
    const blow = a - g.warn;
    const over = blow - g.rise - g.hold;
    if (a < 0 || raceTime - a < g.calmStart || over >= g.fall) continue;
    out.dirX = q.x;
    out.dirZ = q.z;
    out.warn = Math.min(1, a / g.warn);
    out.force = blow <= 0 ? 0 : q.power * (over > 0 ? 1 - smooth(over / g.fall) : smooth(blow / g.rise));
    out.windX = q.x * out.force * g.speed;
    out.windZ = q.z * out.force * g.speed;
    return;
  }
}

/** Table de prise au vent le long du tour (un point par mètre) : tronçons [début, fin, part], raccordés sur `blend` m. */
export function exposureTable(length: number, open: ReadonlyArray<readonly [number, number, number]>, blend: number): (t: number) => number {
  const N = Math.round(length);
  const wind = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const s = (i * length) / N;
    for (const [a, b, k] of open) wind[i] = Math.max(wind[i], k * smooth(Math.min(s - a, b - s) / blend));
  }
  return (t) => {
    const f = (t - Math.floor(t)) * N;
    const a = Math.floor(f) % N;
    return wind[a] + (wind[(a + 1) % N] - wind[a]) * (f - Math.floor(f));
  };
}
