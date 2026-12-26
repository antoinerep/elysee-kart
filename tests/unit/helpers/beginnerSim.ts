/**
 * Course simulée avec un ou plusieurs « débutants » (docs/BOTS-PACK.md § Détente) : vrai `RaceManager`, vrais bots, vrais
 * objets. Le débutant garde le gaz enfoncé (il le lâche seulement quand il va beaucoup trop vite pour le virage), ne
 * freine pas, ne drifte pas, ne tente ni figure ni départ turbo, voit la route en retard, tient mal sa ligne et, de
 * temps en temps, garde le volant figé un instant : c'est ce qui le sort de la route. Il lance ses objets au hasard.
 * Limite : il ne recule pas ; coincé contre un mur, il peut ne jamais arriver (temps Infinity, dernier).
 */
import { Scene } from 'three';
import type { Difficulty, KartInput, TrackData } from '../../../src/core/types';
import { RaceManager } from '../../../src/core/RaceManager';
import { createBotBrain } from '../../../src/ai/BotDriver';
import { createItemSystem } from '../../../src/items/ItemSystem';
import type { Kart } from '../../../src/physics/Kart';
import { FIXED_DT } from '../../../src/physics/tuning';
import { mulberry32 } from '../../../src/track/TrackBuilder';
import { HumanPilot, Knowledge, type Skill } from './humanPilot';

export interface Beginner extends Skill {
  /** Temps moyen entre deux inattentions (s) et durée de chacune (s) : volant figé. */
  lapseEvery: number;
  lapse: number;
  /** Le gaz est tenu : true. Sinon le pilote freine et lève le pied comme `HumanPilot`. */
  floor: boolean;
}
/** Calé pour ≈ 49 s sur un tour du circuit d'essai en 50cc (relevé d'un testeur « enfant »). */
export const BEGINNER: Beginner = { delay: 0.35, line: 0.12, brake: 0.3, corner: 0.2, timing: 0.3, lapseEvery: 8, lapse: 0.6, floor: true };

class BeginnerPilot {
  private readonly hand: HumanPilot;
  private readonly rnd: () => number;
  private frozen = 0;
  private held = 0;
  private itemAt = -1;
  constructor(road: Knowledge, private readonly b: Beginner, seed: number, rm: RaceManager, h: number, cc: Difficulty) {
    this.hand = new HumanPilot(road, b, seed, rm.racers[h].character.stats, cc);
    this.rnd = mulberry32(seed + 77);
  }
  drive(kart: Kart, time: number, hasItem: boolean, input: KartInput): void {
    const want = this.hand.drive(kart, time);
    if (time < 0.3) {
      input.throttle = 0;
      return;
    }
    if (this.frozen > 0) this.frozen -= FIXED_DT;
    else if (this.rnd() < FIXED_DT / this.b.lapseEvery) {
      this.frozen = this.b.lapse * (0.6 + 0.8 * this.rnd());
      this.held = want.steer;
    }
    input.steer = this.frozen > 0 ? this.held : want.steer;
    input.throttle = this.b.floor ? (want.brake > 0 ? 0 : 1) : want.throttle;
    input.brake = this.b.floor ? 0 : want.brake;
    input.useItem = false;
    if (!hasItem) this.itemAt = -1;
    else if (this.itemAt < 0) this.itemAt = time + 1 + 5 * this.rnd();
    else if (time >= this.itemAt) {
      input.useItem = true;
      this.itemAt = -1;
    }
  }
}

/** Ce que le débutant sait du circuit (sans règle de chute, un tremplin n'a pas de trou à franchir : rien à y chercher). */
export function roadOf(track: TrackData): Knowledge {
  return new Knowledge(track.fall ? track : (Object.create(track, { ramps: { value: [] } }) as TrackData));
}

export interface BeginnerRace {
  ranks: number[];
  times: number[];
  /** Temps des bots arrivés, du premier au dernier. */
  bots: number[];
  /** Part du temps du 1er humain hors de la route. */
  off: number;
  /** Plus long arrêt d'un bot (< 2 m/s, s), plus petit multiplicateur de vmax. */
  stuck: number;
  minMult: number;
  /** Vitesse moyenne des bots en fraction de la vmax sur les lignes droites (hors perte de contrôle). */
  straight: number;
  /** Part du temps des bots en ligne droite sous 60 % de leur vmax (relances comprises). */
  crawl: number;
}
export interface BeginnerOpts {
  cc?: Difficulty;
  laps: number;
  seed: number;
  humans?: readonly Beginner[];
  character?: string;
  roads?: Knowledge;
}

export function beginnerRace(track: TrackData, o: BeginnerOpts): BeginnerRace {
  const cc = o.cc ?? '50cc';
  const humans = o.humans ?? [BEGINNER];
  const rm = new RaceManager(
    new Scene(),
    track,
    { playerCharacterId: o.character ?? 'philippe', difficulty: cc, laps: o.laps, seed: o.seed, coPlayerCharacterIds: ['attal', 'glucksmann', 'merkel'].slice(0, humans.length - 1) },
    { createBotBrain, createItemSystem: (ctx) => createItemSystem(ctx, { seed: o.seed * 13 + 1 }) },
  );
  const road = o.roads ?? roadOf(track);
  const nh = humans.length;
  const pilots = humans.map((b, h) => new BeginnerPilot(road, b, o.seed * 1000 + h * 17, rm, h, cc));
  const others = rm.racers.slice(1, nh).map((r) => r.input);
  const n = rm.racers.length;
  const still = new Float64Array(n);
  let off = 0;
  let ticks = 0;
  let stuck = 0;
  let minMult = 1;
  let vs = 0;
  let vn = 0;
  let slow = 0;
  for (let i = 0; i < 600 / FIXED_DT && rm.phase !== 'finished'; i++) {
    for (let h = 0; h < nh; h++) {
      const r = rm.racers[h];
      if (!r.finished) pilots[h].drive(rm.karts[h], rm.raceTime, r.item !== null && r.rouletteTime <= 0, r.input);
    }
    rm.step(FIXED_DT, rm.racers[0].input, others);
    track.update?.(FIXED_DT, i * FIXED_DT);
    if (rm.raceTime < 3) continue;
    if (!rm.racers[0].finished) {
      ticks++;
      if (Math.abs(track.project(rm.karts[0].position).lateral) > (track.halfWidthAt?.(rm.karts[0].trackT) ?? track.roadHalfWidth)) off++;
    }
    for (let k = nh; k < n; k++) {
      const kart = rm.karts[k];
      if (rm.racers[k].finished) continue;
      minMult = Math.min(minMult, kart.externalSpeedMult);
      if (kart.cageTime <= 0 && Math.abs(kart.speed) < 2) stuck = Math.max(stuck, (still[k] += FIXED_DT));
      else still[k] = 0;
      if (i % 12 === 0 && !kart.disabled && !kart.boosting && !kart.airborne && Math.abs(road.k[Math.floor(kart.trackT * road.n) % road.n]) < 0.004) {
        vs += kart.speed / kart.vmax;
        vn++;
        if (kart.speed < 0.6 * kart.vmax) slow++;
      }
    }
  }
  const t = (id: number): number => (rm.isEstimated(id) || rm.phase !== 'finished' ? Infinity : rm.racers[id].finishTime);
  return {
    ranks: humans.map((_, h) => rm.racers[h].rank),
    times: humans.map((_, h) => t(h)),
    bots: rm.racers.slice(nh).map((r) => t(r.id)).sort((a, b) => a - b),
    off: off / Math.max(1, ticks),
    stuck,
    minMult,
    straight: vs / Math.max(1, vn),
    crawl: slow / Math.max(1, vn),
  };
}
