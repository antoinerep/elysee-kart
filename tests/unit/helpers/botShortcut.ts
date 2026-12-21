/**
 * Banc « bot dans un raccourci » (docs/SHORTCUTS.md § Bots) : un vrai `Kart` piloté par un `BotDriver`
 * (stats moyennes) part `before` m avant l'entrée d'un raccourci, lancé, et roule jusqu'à `after` m après la sortie.
 * Politique de raccourci forcée (`always` / `never`) pour comparer les deux options avec le même pilote.
 * Rejoue les portes de checkpoint (logique du RaceManager) et compte murs / respawns / passage dans le couloir.
 */
import type { Difficulty, ItemKind, TrackData } from '../../../src/core/types';
import { createBotBrain, getBotShortcutStats, type BotShortcutStats } from '../../../src/ai/BotDriver';
import { Kart } from '../../../src/physics/Kart';
import { CHECKPOINT_MAX_STEP_T, FIXED_DT } from '../../../src/physics/tuning';
import { makeContext, makeRacer, RealKartControl } from '../aiHelpers';
import { replayGates } from './shortcutDrive';

export interface BotPassResult {
  time: number;
  reached: boolean;
  /** Le kart est passé dans le couloir du raccourci (`touchShortcuts`) ou sur son tracé. */
  inside: boolean;
  wallHits: number;
  respawns: number;
  gates: { passed: number; expected: number };
  /** Compteurs de décision du bot (politique 'auto'). */
  stats: BotShortcutStats;
}

export interface BotPassOptions {
  before?: number;
  after?: number;
  seed?: number;
  charId?: string;
  /** Objet détenu pendant toute la passe. */
  item?: ItemKind;
  /** Effort de peloton imposé (src/ai/packControl.ts). */
  packEffort?: number;
  /** Un kart arrêté posé à l'embouchure (porte encombrée). */
  blocker?: boolean;
  /** Arrêt dès que le kart a dépassé l'entrée de ce nombre de mètres (mesure de décision seulement). */
  stopAfterEntry?: number;
}

export function botPass(
  track: TrackData,
  index: number,
  difficulty: Difficulty,
  policy: 'auto' | 'always' | 'never',
  opts: BotPassOptions = {},
): BotPassResult {
  const sc = track.shortcuts?.[index];
  if (!sc) throw new Error(`${track.name} : pas de raccourci ${index}`);
  const before = opts.before ?? 150;
  const after = opts.after ?? 70;
  const L = track.length;
  const sIn = sc.entryT * L;
  let sOut = sc.exitT * L;
  if (sOut < sIn) sOut += L;
  const s0 = sIn - before;
  const goal = opts.stopAfterEntry !== undefined ? sIn - s0 + opts.stopAfterEntry : sOut - s0 + after;
  const t0 = (((s0 / L) % 1) + 1) % 1;
  const p = track.centerline.getPointAt(t0);
  const ahead = track.centerline.getPointAt((t0 + 2 / L) % 1);
  const yaw = Math.atan2(ahead.x - p.x, ahead.z - p.z);
  const kart = new Kart(track, { difficulty });
  kart.reset(p.setY(track.sampleGround(p.x, p.z)?.height ?? 0), yaw);
  kart.velocity.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(22);
  const racer = makeRacer(1, new RealKartControl(kart), opts.charId ?? 'macron');
  racer.isPlayer = false;
  if (opts.item) racer.item = opts.item;
  const racers = [racer];
  if (opts.blocker) {
    const bk = new Kart(track, { difficulty });
    const p0 = sc.path[0];
    const p1 = sc.path[1];
    bk.reset(p0.clone().setY(track.sampleGround(p0.x, p0.z)?.height ?? 0), Math.atan2(p1.x - p0.x, p1.z - p0.z));
    const other = makeRacer(2, new RealKartControl(bk), 'merkel');
    other.isPlayer = false;
    racers.push(other);
  }
  const ctx = makeContext(track, racers, difficulty);
  ctx.raceTime = 10;
  const brain = createBotBrain({ difficulty, lineOffset: 0, seed: opts.seed ?? 7, skill: 1, shortcutPolicy: policy });
  if (opts.packEffort !== undefined) brain.setPackEffort?.(opts.packEffort);
  let inside = false;
  let dist = 0;
  let prevT = track.project(kart.position).t;
  const ts: number[] = [prevT];
  const walls0 = kart.wallHitCount;
  let time = 0;
  let reached = false;
  while (time < 40) {
    brain.update(FIXED_DT, racer, ctx);
    if (opts.item) racer.item = opts.item;
    racer.input.useItem = false;
    kart.step(FIXED_DT, racer.input);
    ctx.raceTime += FIXED_DT;
    time += FIXED_DT;
    let d = kart.trackT - prevT;
    if (d < -0.5) d += 1;
    if (d > 0.5) d -= 1;
    dist += d;
    prevT = kart.trackT;
    ts.push(kart.trackT);
    racer.progress = dist * L;
    if (track.touchShortcuts?.(kart.position) === index) inside = true;
    if (dist * L >= goal) {
      reached = true;
      break;
    }
  }
  return {
    time,
    reached,
    inside,
    wallHits: kart.wallHitCount - walls0,
    respawns: kart.respawnCount,
    gates: replayGates(track.checkpoints ?? [], ts, CHECKPOINT_MAX_STEP_T),
    stats: { ...(getBotShortcutStats(brain) as BotShortcutStats) },
  };
}
