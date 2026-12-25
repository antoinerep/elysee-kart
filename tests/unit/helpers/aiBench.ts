/**
 * Bench headless de l'IA (sans rendu) : un pilote seul sur un circuit réel, via le vrai `RaceManager`
 * (compte à rebours + départ turbo, portes de checkpoint, tours), sans objets ni rubber-banding ;
 * `track.update` est appelé à chaque pas (obstacles mobiles en mouvement, comme en jeu).
 */
import { Scene } from 'three';
import type { BotBrain, Difficulty, RaceContext, RacerState, TrackData } from '../../../src/core/types';
import { RaceManager } from '../../../src/core/RaceManager';
import { TRACK_REGISTRY } from '../../../src/track/registry';
import { FIXED_DT } from '../../../src/physics/tuning';
import { pickOpponents } from '../../../src/data/characters';
import type { Kart } from '../../../src/physics/Kart';
import { HumanPilot, Knowledge, PERFECT } from './humanPilot';

export interface BenchTrack {
  id: string;
  make: () => TrackData;
}

/** Les circuits livrés du registre (un circuit qui ne se construit pas est signalé puis ignoré). */
export function benchTracks(): BenchTrack[] {
  const out: BenchTrack[] = [];
  for (const e of TRACK_REGISTRY) {
    const create = e.create;
    if (!create) continue;
    try {
      create();
      out.push({ id: e.meta.id, make: create });
    } catch (err) {
      console.warn(`[bench] circuit ${e.meta.id} non construit : ${String(err)}`);
    }
  }
  return out;
}

export interface SoloResult {
  /** Temps de course (s) depuis le vert, ou Infinity si non fini. */
  time: number;
  finished: boolean;
  /** Plus longue période (s) à < 2 m/s après le départ. */
  maxStuck: number;
  respawns: number;
  wallHits: number;
  nan: boolean;
}

/** Fait rouler `brain` seul (perso `charId`) pendant `laps` tours, départ arrêté avec feux. */
export function runSolo(track: TrackData, difficulty: Difficulty, brain: BotBrain, charId = 'philippe', laps = 2, maxTime = 400): SoloResult {
  const rm = new RaceManager(new Scene(), track, { playerCharacterId: charId, difficulty, bots: 0, laps, demo: true, seed: 3 }, { createBotBrain: () => brain });
  const kart = rm.playerKart;
  let stuck = 0;
  let maxStuck = 0;
  let nan = false;
  const steps = Math.round((maxTime + 3) / FIXED_DT);
  for (let i = 0; i < steps; i++) {
    rm.step(FIXED_DT, rm.player.input);
    // Obstacles mobiles et décor animé : avancés comme par Game (une fois par pas ici).
    track.update?.(FIXED_DT, i * FIXED_DT);
    if (rm.player.finished) break;
    if (!Number.isFinite(kart.position.x) || !Number.isFinite(kart.position.z) || !Number.isFinite(kart.speed)) {
      nan = true;
      break;
    }
    if (rm.raceTime > 2 && Math.abs(kart.speed) < 2) {
      stuck += FIXED_DT;
      if (stuck > maxStuck) maxStuck = stuck;
    } else stuck = 0;
  }
  const finished = rm.player.finished && !rm.isEstimated(0);
  return {
    time: finished ? rm.player.finishTime : Infinity,
    finished,
    maxStuck,
    respawns: kart.respawnCount,
    wallHits: kart.wallHitCount,
    nan,
  };
}

/** Les 7 adversaires d'une course simple par défaut (joueur Philippe). */
export function benchRoster(): string[] {
  return pickOpponents('philippe', 7).map((c) => c.id);
}

/**
 * Bots mesurés parmi les 7 : un sur deux, des deux bouts à l'autre de l'étalement de niveau (les 4 gardent leur
 * personnage, niveau, ligne et graine de course). Relevé du 25/12/2026 sur 17 circuits : écart moyen à moins de
 * 0,9 point de celui des 7 bots.
 */
const BENCH_PICKS: readonly number[] = [0, 2, 4, 6];

/** Skill de base des bots par niveau (miroir de `RaceManager`), étalé de ±0.1 sur les 7 bots. */
export const BENCH_BASE_SKILL: Readonly<Record<Difficulty, number>> = { '50cc': 0.35, '100cc': 0.6, '150cc': 0.85, elysee: 1 };

/**
 * Référence d'un circuit à règle de chute : la « ligne de référence experte » (drift violet dans chaque virage, largeur
 * constante) y tombe sans fin, donc ne mesure rien. On prend le pilote sans erreur des tests du tracé, qui boucle toujours.
 */
class FlawlessBrain implements BotBrain {
  private pilot: HumanPilot | null = null;
  constructor(private readonly road: Knowledge, private readonly difficulty: Difficulty) {}
  update(_dt: number, racer: RacerState, ctx: RaceContext): void {
    if (ctx.phase === 'countdown') {
      racer.input.throttle = ctx.raceTime >= -0.4 ? 1 : 0;
      return;
    }
    this.pilot ??= new HumanPilot(this.road, PERFECT, 1, racer.character.stats, this.difficulty);
    Object.assign(racer.input, this.pilot.drive(racer.kart as Kart, ctx.raceTime));
  }
}

export type BrainFactory = (opts: { difficulty: Difficulty; lineOffset: number; seed: number; skill: number }) => BotBrain;

export interface LevelBench {
  /** Écart relatif moyen (temps bot / temps référence − 1) sur tous les circuits et bots. */
  mean: number;
  /** Lignes lisibles par circuit. */
  rows: string[];
  /** Plus long arrêt (< 2 m/s) observé chez un bot (s). */
  maxStuck: number;
  unfinished: number;
  nan: boolean;
}

/**
 * Bench d'un niveau : pour chaque circuit et 4 des 7 bots (perso, skill, ligne et graine comme en course),
 * temps de `laps` tour(s) départ arrêté du bot, comparé à la référence experte pilotant le même personnage.
 */
export function benchLevel(diff: Difficulty, makeBot: BrainFactory, makeRef: () => BotBrain, tracks: BenchTrack[], laps = 1): LevelBench {
  const roster = benchRoster();
  const gaps: number[] = [];
  const rows: string[] = [];
  let maxStuck = 0;
  let unfinished = 0;
  let nan = false;
  for (const bt of tracks) {
    const track = bt.make();
    const cells: string[] = [];
    const road = track.fall ? new Knowledge(track) : null;
    for (const j of BENCH_PICKS) {
      const ch = roster[j];
      const ref = runSolo(track, diff, road ? new FlawlessBrain(road, diff) : makeRef(), ch, laps);
      const skill = Math.min(1, Math.max(0, BENCH_BASE_SKILL[diff] + (j / 6 - 0.5) * 0.2));
      const id = j + 1;
      const bot = runSolo(track, diff, makeBot({ difficulty: diff, lineOffset: ((id % 4) - 1.5) * 1.6, seed: 1234 + id * 7919, skill }), ch, laps);
      maxStuck = Math.max(maxStuck, bot.maxStuck);
      if (!bot.finished) unfinished++;
      if (bot.nan) nan = true;
      const gap = bot.finished && ref.finished ? bot.time / ref.time - 1 : 1;
      gaps.push(gap);
      cells.push(`${ch} ${(gap * 100).toFixed(1)}%${bot.maxStuck > 1 ? ` (arrêt ${bot.maxStuck.toFixed(1)} s, respawns ${bot.respawns})` : ""}`);
    }
    rows.push(`${diff} ${bt.id}: ${cells.join(', ')}`);
  }
  const mean = gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length);
  return { mean, rows, maxStuck, unfinished, nan };
}
