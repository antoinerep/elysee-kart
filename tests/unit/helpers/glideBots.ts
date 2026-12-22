/** Banc « bot en vol » : un vrai `Kart` piloté par un `BotDriver`, lancé avant un tremplin de vol, jusqu'après l'atterrissage. */
import type { Difficulty, TrackData } from '../../../src/core/types';
import { createBotBrain, getBotGlideStats, type BotGlideStats } from '../../../src/ai/BotDriver';
import { getGlideZones } from '../../../src/ai/glidePlan';
import { Kart } from '../../../src/physics/Kart';
import { FIXED_DT } from '../../../src/physics/tuning';
import { CHARACTERS } from '../../../src/data/characters';
import { makeContext, makeRacer } from '../aiHelpers';

export const LEVELS: readonly Difficulty[] = ['50cc', '100cc', '150cc', 'elysee'];
const SKILL: Readonly<Record<Difficulty, number>> = { '50cc': 0.35, '100cc': 0.6, '150cc': 0.85, elysee: 1 };

export interface GlideRun {
  /** Le tremplin a été pris ; vol terminé au sol ; vol terminé par un replacement. */
  flew: boolean;
  landed: boolean;
  crashed: boolean;
  aligned: boolean;
  offroad: boolean;
  rings: number;
  tricks: number;
  trickFails: number;
  /** Position latérale (m) à l'atterrissage et à mi-vol. */
  landLat: number;
  midLat: number;
  airTime: number;
  /** Temps (s) jusqu'à 100 m après `landingT` (Infinity : jamais atteint) et plus long arrêt (s). */
  time: number;
  maxStuck: number;
  stats: BotGlideStats;
}

export interface GlideRunOptions {
  charId?: string;
  lineOffset?: number;
  seed?: number;
  packEffort?: number;
  /** Vitesse au départ du banc (× vmax). */
  speed?: number;
  before?: number;
}

export function glideRun(track: TrackData, zoneIndex: number, difficulty: Difficulty, o: GlideRunOptions = {}): GlideRun {
  const zone = getGlideZones(track)[zoneIndex];
  const L = track.length;
  const before = o.before ?? 120;
  const ch = CHARACTERS.find((c) => c.id === (o.charId ?? 'philippe'));
  if (!ch) throw new Error('pilote inconnu');
  const t0 = (((zone.footS - before) / L) % 1 + 1) % 1;
  const p = track.centerline.getPointAt(t0);
  const a = track.centerline.getPointAt((t0 + 2 / L) % 1);
  const yaw = Math.atan2(a.x - p.x, a.z - p.z);
  const kart = new Kart(track, { difficulty, stats: ch.stats });
  const lat = Math.max(-3, Math.min(3, o.lineOffset ?? 0));
  p.x += -Math.cos(yaw) * lat;
  p.z += Math.sin(yaw) * lat;
  p.y = track.sampleGround(p.x, p.z)?.height ?? 0;
  kart.reset(p, yaw);
  kart.velocity.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(kart.vmax * (o.speed ?? 0.85));
  const racer = makeRacer(1, kart, ch.id);
  racer.character = ch;
  racer.isPlayer = false;
  const ctx = makeContext(track, [racer], difficulty);
  ctx.raceTime = 10;
  const brain = createBotBrain({ difficulty, lineOffset: o.lineOffset ?? 0, seed: o.seed ?? 7, skill: SKILL[difficulty] });
  if (o.packEffort !== undefined) brain.setPackEffort?.(o.packEffort);
  const r: GlideRun = { flew: false, landed: false, crashed: false, aligned: false, offroad: false, rings: 0, tricks: 0, trickFails: 0, landLat: 0, midLat: 0, airTime: 0, time: Infinity, maxStuck: 0, stats: { ...getBotGlideStats(brain)! } };
  const goal = before + zone.landD + 100;
  let dist = 0;
  let prevT = track.project(kart.position).t;
  let stuck = 0;
  let mid = false;
  for (let time = 0; time < 40; time += FIXED_DT) {
    brain.update(FIXED_DT, racer, ctx);
    const was = kart.glideFlight;
    kart.step(FIXED_DT, racer.input);
    track.update?.(FIXED_DT, time);
    ctx.raceTime += FIXED_DT;
    if (kart.glideFlight) {
      r.flew = true;
      if (!r.landed && !r.crashed) r.airTime += FIXED_DT;
      if (!mid && r.airTime > 1.5) {
        mid = true;
        r.midLat = kart.lateral;
      }
    }
    if (was && !kart.glideFlight && !r.landed && !r.crashed) {
      r.crashed = kart.glideCrashCount > 0;
      r.landed = !r.crashed;
      r.aligned = kart.glideAlignedCount > 0;
      r.offroad = kart.onSurface === 'offroad';
      r.landLat = kart.lateral;
      r.rings = kart.airRingCount;
      r.tricks = kart.trickStartCount;
      r.trickFails = kart.trickFailCount;
    }
    let d = kart.trackT - prevT;
    d -= Math.round(d);
    dist += d * L;
    prevT = kart.trackT;
    racer.progress = dist;
    stuck = kart.respawnTime <= 0 && Math.abs(kart.speed) < 2 ? stuck + FIXED_DT : 0;
    r.maxStuck = Math.max(r.maxStuck, stuck);
    if (dist >= goal && kart.grounded) {
      r.time = time;
      break;
    }
  }
  r.stats = { ...getBotGlideStats(brain)! };
  return r;
}

/** Une course type : tous les pilotes, lignes et graines comme `RaceManager`. */
export function glideField(track: TrackData, zoneIndex: number, difficulty: Difficulty, seeds = 1, o: GlideRunOptions = {}): GlideRun[] {
  const out: GlideRun[] = [];
  for (let k = 0; k < seeds; k++)
    CHARACTERS.forEach((c, i) => out.push(glideRun(track, zoneIndex, difficulty, { ...o, charId: c.id, lineOffset: ((i % 4) - 1.5) * 1.6, seed: 1234 + k * 977 + i * 7919 })));
  return out;
}

export const rate = (l: readonly GlideRun[], f: (r: GlideRun) => boolean): number => l.filter(f).length / Math.max(1, l.length);
export const mean = (l: readonly GlideRun[], f: (r: GlideRun) => number): number => l.reduce((a, r) => a + f(r), 0) / Math.max(1, l.length);
export function summary(l: readonly GlideRun[]): string {
  const pc = (f: (r: GlideRun) => boolean): string => `${(rate(l, f) * 100).toFixed(0)} %`;
  return `vol ${pc((r) => r.flew)} · posés ${pc((r) => r.landed)} · alignés ${pc((r) => r.aligned)} · herbe ${pc((r) => r.offroad)} · figure ${pc((r) => r.tricks > 0)} · anneaux ${pc((r) => r.rings > 0)} (${mean(l, (r) => r.rings).toFixed(2)}/vol, choisis ${pc((r) => r.stats.ringsChosen > 0)}) · vol ${mean(l, (r) => r.airTime).toFixed(2)} s · temps ${mean(l, (r) => r.time).toFixed(2)} s · arrêt max ${Math.max(...l.map((r) => r.maxStuck)).toFixed(2)} s`;
}
