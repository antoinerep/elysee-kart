/**
 * Simulation headless « bots au contact » (docs/BOTS-PACK.md) : 1..n humains scriptés + bots réels
 * (`createBotBrain`) via le vrai `RaceManager`, sans rendu ni objets (résultats déterministes).
 *
 * Humain scripté = la référence experte (`expertDriver.ts`) bridée : gaz coupé au-delà de `pace` × vmax courante
 * (hors boost), et, pour le profil « lent », pas de mini-turbo au-delà du bleu. Calibrage : « moyen » ≈ 95 % de la
 * vitesse moyenne du bot parfait, « lent » ≈ 85 %.
 */
import { Scene } from 'three';
import type { BotBrain, Difficulty, RaceContext, RacerState, TrackData } from '../../../src/core/types';
import { RaceManager } from '../../../src/core/RaceManager';
import { createBotBrain } from '../../../src/ai/BotDriver';
import { pickOpponents } from '../../../src/data/characters';
import { FIXED_DT } from '../../../src/physics/tuning';

/** Humain scripté : expert bridé à `pace` × vmax courante. */
export class ScriptedHuman implements BotBrain {
  private readonly expert: BotBrain;
  private readonly pace: number;
  constructor(p: HumanProfile, difficulty: Difficulty, seed = 99) {
    this.pace = p.pace;
    this.expert = createBotBrain({ difficulty, profile: p.level, lineOffset: 0, seed, skill: p.skill });
  }
  update(dt: number, racer: RacerState, ctx: RaceContext): void {
    this.expert.update(dt, racer, ctx);
    const k = racer.kart;
    if (ctx.phase !== 'countdown' && !k.boosting && k.speed > this.pace * k.maxSpeed) racer.input.throttle = 0;
  }
}

/** Rythmes calibrés des humains scriptés (fraction de vmax). */
export interface HumanProfile {
  /** Profil de pilotage emprunté aux bots (`AI_LEVELS`) et skill. */
  level: Difficulty;
  skill: number;
  /** Gaz coupé au-delà de pace × vmax (hors boost). */
  pace: number;
}
export const HUMANS: Readonly<Record<'average' | 'slow', HumanProfile>> = {
  average: { level: 'elysee', skill: 1, pace: 0.9 },
  slow: { level: '100cc', skill: 0.5, pace: 0.85 },
};

export interface PackSimResult {
  /** Temps d'arrivée des humains (s, Infinity si non arrivé). */
  humanTimes: number[];
  /** Places finales des humains (1..8). */
  humanRanks: number[];
  /** Temps d'arrivée des bots (s). */
  botTimes: number[];
  /** Écart moyen (s) entre chaque humain et le bot le plus proche (après les 10 premières secondes). */
  meanNearest: number;
  /** Part du temps où un humain n'a aucun bot à moins de 3 s. */
  aloneFrac: number;
  /** Nombre moyen de bots à moins de 3 s devant / derrière le premier et le dernier humain. */
  aheadOfLast: number;
  behindFirst: number;
  /** Multi-humains : nombre moyen de bots entre le premier et le dernier humain, et écart moyen (s) entre eux. */
  between: number;
  spread: number;
  /** Multiplicateur de vmax maximal observé sur un bot. */
  maxMult: number;
  minMult: number;
}

export interface PackSimOptions {
  humans?: number;
  laps?: number;
  seed?: number;
  /** Pilotage du « pack » (défaut : celui du RaceManager). */
  packControl?: boolean;
  /** Rythme de chaque humain (défaut : moyen). */
  profiles?: HumanProfile[];
}

/** Écart en secondes : Δprogress / (vmax du kart × 0.8). */
function sec(dm: number, vref: number): number {
  return dm / (vref * 0.8);
}

export function runPackRace(track: TrackData, diff: Difficulty, opts: PackSimOptions = {}): PackSimResult {
  const humans = opts.humans ?? 1;
  const co = ['attal', 'glucksmann', 'merkel'].slice(0, humans - 1);
  const raceOpts: Record<string, unknown> = { playerCharacterId: 'philippe', difficulty: diff, laps: opts.laps ?? 3, seed: opts.seed ?? 7, coPlayerCharacterIds: co,
    // Peloton de référence (celui du calibrage) : le tirage au sort ne doit pas déplacer les mesures.
    opponentIds: pickOpponents(['philippe', ...co], 7).map((c) => c.id) };
  if (opts.packControl !== undefined) raceOpts.packControl = opts.packControl;
  const rm = new RaceManager(new Scene(), track, raceOpts as unknown as ConstructorParameters<typeof RaceManager>[2], { createBotBrain });
  const drivers: BotBrain[] = [];
  for (let h = 0; h < humans; h++) drivers.push(new ScriptedHuman(opts.profiles?.[h] ?? HUMANS.average, diff, 99 + h * 31));
  const others: RacerState['input'][] = [];
  for (let h = 1; h < humans; h++) others.push(rm.racers[h].input);
  const n = rm.racers.length;
  let samples = 0;
  let nearestSum = 0;
  let alone = 0;
  let aheadSum = 0;
  let behindSum = 0;
  let betweenSum = 0;
  let spreadSum = 0;
  let maxMult = 0;
  let minMult = 10;
  const steps = Math.round(600 / FIXED_DT);
  for (let i = 0; i < steps && rm.phase !== 'finished'; i++) {
    for (let h = 0; h < humans; h++) if (!rm.racers[h].finished) drivers[h].update(FIXED_DT, rm.racers[h], rm.ctx);
    rm.step(FIXED_DT, rm.racers[0].input, others);
    track.update?.(FIXED_DT, i * FIXED_DT);
    for (let k = humans; k < n; k++) {
      if (rm.racers[k].finished) continue;
      maxMult = Math.max(maxMult, rm.karts[k].externalSpeedMult);
      minMult = Math.min(minMult, rm.karts[k].externalSpeedMult);
    }
    if (rm.raceTime < 10 || i % 12 !== 0) continue;
    let first = -1;
    let last = -1;
    for (let h = 0; h < humans; h++) {
      const r = rm.racers[h];
      if (r.finished) continue;
      if (first < 0 || r.progress > rm.racers[first].progress) first = h;
      if (last < 0 || r.progress < rm.racers[last].progress) last = h;
      let best = Infinity;
      for (let k = humans; k < n; k++) {
        if (rm.racers[k].finished) continue;
        best = Math.min(best, Math.abs(sec(rm.racers[k].progress - r.progress, rm.karts[h].vmax)));
      }
      if (best === Infinity) continue;
      samples++;
      nearestSum += Math.min(best, 30);
      if (best > 3) alone++;
    }
    if (first < 0) continue;
    let ah = 0;
    let bh = 0;
    let bw = 0;
    const pf = rm.racers[first].progress;
    const pl = rm.racers[last].progress;
    spreadSum += sec(pf - pl, rm.karts[first].vmax);
    for (let k = humans; k < n; k++) {
      if (rm.racers[k].finished) continue;
      const dl = sec(rm.racers[k].progress - rm.racers[last].progress, rm.karts[last].vmax);
      const df = sec(rm.racers[first].progress - rm.racers[k].progress, rm.karts[first].vmax);
      if (dl > 0 && dl < 3) ah++;
      if (df > 0 && df < 3) bh++;
      if (rm.racers[k].progress < pf && rm.racers[k].progress > pl) bw++;
    }
    betweenSum += bw;
    aheadSum += ah;
    behindSum += bh;
  }
  if (rm.phase !== 'finished') rm.finalize();
  const humanTimes: number[] = [];
  const humanRanks: number[] = [];
  for (let h = 0; h < humans; h++) {
    humanTimes.push(rm.isEstimated(h) ? Infinity : rm.racers[h].finishTime);
    humanRanks.push(rm.racers[h].rank);
  }
  const botTimes: number[] = [];
  for (let k = humans; k < n; k++) botTimes.push(rm.racers[k].finishTime);
  const pts = Math.max(1, samples);
  const ticks = Math.max(1, samples / humans);
  return {
    humanTimes,
    humanRanks,
    botTimes,
    meanNearest: nearestSum / pts,
    aloneFrac: alone / pts,
    aheadOfLast: aheadSum / ticks,
    behindFirst: behindSum / ticks,
    between: betweenSum / ticks,
    spread: spreadSum / ticks,
    maxMult,
    minMult,
  };
}
