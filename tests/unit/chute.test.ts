/** Règle de chute hors ligne (docs/circuit-tres-dur.md §4.1, 4.2, 4.3, 4.5) sur un anneau sans barrière. */
import { flagText } from '../../src/ui/FallHud';
import { describe, expect, it, vi } from 'vitest';
import { Scene } from 'three';
import type { GameEvent, ItemKind, KartInput, TrackData } from '../../src/core/types';
import { RaceManager, type RaceOptions } from '../../src/core/RaceManager';
import { backupToText, collectBackup, parseBackup } from '../../src/backup/format';
import { defaultFallMode, FALL_STORAGE_KEY, loadFallMode, saveFallMode } from '../../src/core/fallMode';
import { GhostRecorder } from '../../src/ghost/GhostData';
import { TimeTrial } from '../../src/ghost/TimeTrial';
import { createItemSystem } from '../../src/items/ItemSystem';
import { itemWeights, rollItem } from '../../src/items/roulette';
import { ITEM_ORDER } from '../../src/items/itemTuning';
import { Kart } from '../../src/physics/Kart';
import { resolveKartCollisions, resolveObstacleCollisions } from '../../src/physics/collisions';
import * as T from '../../src/physics/tuning';
import { ringTrack } from './helpers/ringTrack';
import { arc, follow, putAt, VT_FLAGS, VT_FOOT, VT_GAP, VT_L, VT_LAUNCH, VT_LIP, VT_RAMP_H, VT_Y, voidTrack } from './helpers/voidTrack';

const DT = T.FIXED_DT;
const none = (): KartInput => ({ steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false });
const ALLOWED: ItemKind[] = ['coalition', 'bouclier', 'langueDeBois', 'referendum', 'greve'];

function race(o: Partial<RaceOptions> = {}, track: TrackData = voidTrack()): RaceManager {
  return new RaceManager(new Scene(), track, { playerCharacterId: 'philippe', difficulty: '100cc', skipCountdown: true, bots: 0, ...o });
}
function steps(r: RaceManager, seconds: number, each?: () => void): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    r.step(DT, none());
    each?.();
  }
}
/** Pousse le kart `id` au-dessus du vide à l'abscisse `s` et attend que la chute soit définitive. */
function drop(r: RaceManager, id: number, s: number): void {
  const k = r.karts[id];
  const pushed = k.pushedTime;
  putAt(k, s, 7.5);
  k.pushedTime = pushed;
  for (let i = 0; i < 240 && !k.returning; i++) r.step(DT, none());
  expect(k.falling).toBe(true);
}
function back(r: RaceManager, id = 0): number {
  let t = 0;
  while (r.karts[id].respawnTime > 0 && t < 10) {
    r.step(DT, none());
    t += DT;
  }
  return t;
}
/** Le concurrent a déjà passé la ligne et toutes les portes jusqu'à `s`. */
function mid(r: RaceManager, id: number, s: number, lap = 1): void {
  putAt(r.karts[id], s);
  const x = r.racers[id];
  x.lap = lap;
  const g = r.gates.findIndex((t) => t * VT_L > s);
  x.nextCheckpoint = g < 0 ? 0 : g;
  (r as unknown as { internals: { crossedStart: boolean; prevT: number }[] }).internals[id].crossedStart = true;
  r.step(DT, none());
}
const events = (r: RaceManager): GameEvent[] => {
  const out: GameEvent[] = [];
  r.drainEvents((e) => out.push({ ...e }));
  return out;
};
const lastFall = (r: RaceManager, id = 0): string | null | undefined => r.falls?.last[id];

describe('Kart : chute définitive', () => {
  it('à plus de 1,2 m sous le bord, il ne remonte jamais sur la route ; plus haut, il se pose', () => {
    for (const [depth, saved] of [[1.3, false], [1.0, true]] as const) {
      const k = new Kart(voidTrack());
      putAt(k, 250);
      k.position.y = VT_Y - depth;
      k.grounded = false;
      k.verticalVel = -1;
      let top = -Infinity;
      for (let i = 0; i < 40; i++) {
        k.step(DT, none());
        top = Math.max(top, k.position.y);
      }
      expect(k.grounded, `${depth}`).toBe(saved);
      if (!saved) expect(top).toBeLessThan(VT_Y - 1.2);
    }
  });

  it('au-dessus du vide, aucun mur : il file au-delà de wallHalfWidth et tombe', () => {
    const k = new Kart(voidTrack());
    putAt(k, 250, 5, 0);
    k.velocity.set(k.trackTangent.z * -25, 0, k.trackTangent.x * 25);
    k.yaw = Math.atan2(k.velocity.x, k.velocity.z);
    const walls = k.wallHitCount;
    let far = 0;
    for (let i = 0; i < 70; i++) {
      k.step(DT, none());
      far = Math.max(far, Math.hypot(k.position.x, k.position.z) - 200);
    }
    expect(k.falling).toBe(true);
    expect(far).toBeGreaterThan(13);
    expect(k.wallHitCount).toBe(walls);
  });

  it('les murs restent là où il y a du sol', () => {
    const k = new Kart(voidTrack());
    putAt(k, 40, 9, 0);
    k.velocity.set(k.trackTangent.z * -20, 0, k.trackTangent.x * 20);
    for (let i = 0; i < 120; i++) k.step(DT, none());
    expect(k.returning).toBe(false);
    expect(Math.hypot(k.position.x, k.position.z) - 200).toBeLessThanOrEqual(13 - T.KART_RADIUS + 1e-3);
  });

  it('saut : passe à la vitesse minimale + 0,5 m/s, tombe à 1 m/s en dessous', () => {
    const vMin = VT_GAP / ((VT_LAUNCH + Math.sqrt(VT_LAUNCH ** 2 + 2 * T.GRAVITY * VT_RAMP_H)) / T.GRAVITY);
    for (const [dv, ok] of [[0.5, true], [-1, false]] as const) {
      const k = new Kart(voidTrack());
      const v = vMin + dv;
      putAt(k, VT_FOOT - 1, 0, v);
      const inp = none();
      for (let i = 0; i < 400 && !k.returning && arc(k) < VT_LIP + VT_GAP + 3; i++) {
        if (k.grounded) k.velocity.setLength(v); // élan tenu jusqu'à la lèvre
        k.step(DT, follow(k, inp, 0));
      }
      expect(k.falling, `${dv}`).toBe(!ok);
    }
  });
});

describe('4.1 Règle stricte', () => {
  it('replace 6 m après la ligne en 2,5 s, à 40 % de vmax, tour inchangé et à refaire, chrono continu', () => {
    const r = race({ laps: 3 });
    mid(r, 0, 800, 2);
    r.racers[0].item = 'bouclier';
    r.coins.counts[0] = 5;
    const lapStart = r.lapStartOf(0);
    drop(r, 0, 800);
    const t0 = r.raceTime;
    expect(lastFall(r)).toBe('start');
    expect(r.racers[0].item).toBeNull();
    expect(r.coins.counts[0]).toBe(5 - T.FALL_COINS_LOST);
    const rank = r.racers[0].progress;
    const t = back(r);
    expect(rank).toBeGreaterThan(VT_L);
    expect(Math.abs(t - T.FALL_RETURN_TIME)).toBeLessThan(0.1);
    const k = r.karts[0];
    expect(Math.abs(arc(k) - T.FALL_START_OFFSET)).toBeLessThan(1);
    expect(T.FALL_LANES.some((l) => Math.abs(l - k.lateral) < 0.05)).toBe(true);
    expect(k.speed).toBeCloseTo(0.4 * k.vmax, 3);
    expect(Math.cos(k.yaw) * k.trackTangent.z + Math.sin(k.yaw) * k.trackTangent.x).toBeGreaterThan(0.999);
    expect([r.racers[0].lap, r.racers[0].nextCheckpoint, r.racers[0].falls]).toEqual([2, 1, 1]);
    expect(r.racers[0].progress).toBeCloseTo(VT_L + 6, 0);
    expect(r.lapStartOf(0)).toBe(lapStart);
    expect(r.raceTime - t0).toBeCloseTo(t, 6);
  });

  it('protège 3 s des chocs et des objets, puis plus', () => {
    const r = race({ bots: 1 });
    mid(r, 0, 800);
    drop(r, 0, 800);
    back(r);
    const k = r.karts[0];
    expect(k.protectTime).toBeCloseTo(T.FALL_PROTECT_TIME, 1);
    const other = r.karts[1];
    const speed = k.speed;
    k.applySpinout(1, 0.2);
    k.applySlip(1, 0.2);
    k.applySlow(1, 0.2);
    expect([k.spinoutTime, k.slipTime, k.slowTime, k.speed]).toEqual([0, 0, 0, speed]);
    other.position.copy(k.position);
    other.respawnTime = 0;
    expect(resolveKartCollisions([k, other])).toBe(0);
    expect(resolveObstacleCollisions([k], [{ position: k.position.clone(), radius: 2 }])).toBe(0);
    k.protectTime = 0;
    expect(resolveKartCollisions([k, other])).toBe(1);
    k.applySlow(1, 0.5);
    expect(k.slowTime).toBeGreaterThan(0);
  });

  it('voile : une montée, une descente, plein avant la dépose ; chute visible 0,7 s au plus', () => {
    for (const mode of ['strict', 'soft'] as const) {
      const r = race({ fallMode: mode });
      mid(r, 0, 800);
      drop(r, 0, 800);
      let prev = 0;
      let turns = 0;
      let up = true;
      let seen = 0;
      let atPlace = -1;
      steps(r, 4, () => {
        const v = r.falls?.veil[0] ?? 0;
        if (v === 0 && up) seen += DT;
        if (up ? v < prev : v > prev) {
          up = !up;
          turns++;
        }
        if (atPlace < 0 && !r.karts[0].returning) atPlace = prev;
        prev = v;
      });
      expect([turns, prev, atPlace], mode).toEqual([1, 0, 1]);
      expect(seen).toBeLessThanOrEqual(T.FALL_SEEN_TIME);
    }
  });

  it('files : quatre karts tombés ensemble reviennent sur quatre files', () => {
    const r = race({ bots: 0, coPlayerCharacterIds: ['macron', 'melenchon', 'lepen'] });
    for (let i = 0; i < r.karts.length; i++) mid(r, i, 780 + i * 10);
    for (let i = 0; i < r.karts.length; i++) putAt(r.karts[i], 780 + i * 10, 7.5);
    steps(r, 2);
    expect(new Set(r.karts.map((k) => Math.round(k.lateral * 10))).size).toBe(r.karts.length);
  });

  it("aucun tour gagné, aucune porte offerte : chute après la dernière porte, puis tour complet à refaire", () => {
    const r = race({ laps: 2 });
    mid(r, 0, VT_L - 105);
    r.racers[0].nextCheckpoint = 0;
    drop(r, 0, VT_L - 105);
    back(r);
    expect([r.racers[0].lap, r.racers[0].nextCheckpoint]).toEqual([1, 1]);
    // Reculer derrière la ligne puis la repasser ne donne rien.
    putAt(r.karts[0], VT_L - 3, 0, 20);
    steps(r, 0.5);
    expect([r.racers[0].lap, r.racers[0].nextCheckpoint]).toEqual([1, 1]);
    const inp = none();
    putAt(r.karts[0], 10, 0, 20);
    for (let i = 0; i < 90 / DT && r.racers[0].lap === 1; i++) r.step(DT, follow(r.karts[0], inp));
    expect(r.racers[0].lap).toBe(2);
    expect(r.racers[0].falls).toBe(1);
  });

  it('classement : celui qui est revenu au départ passe derrière', () => {
    const r = race({ coPlayerCharacterIds: ['macron'] });
    mid(r, 1, 400);
    mid(r, 0, 800);
    r.step(DT, none());
    expect(r.racers[0].rank).toBe(1);
    drop(r, 0, 800);
    back(r);
    r.step(DT, none());
    expect([r.racers[0].rank, r.racers[1].rank]).toEqual([2, 1]);
  });
});

describe('4.2 Cas particuliers', () => {
  it('poussé dans les 1,5 s : dernier drapeau, sans compter de retour au départ ; après 1,5 s : départ', () => {
    for (const [wait, kind] of [[0, 'pushed'], [1.6, 'start']] as const) {
      const r = race({ coPlayerCharacterIds: ['macron'] });
      mid(r, 0, VT_FLAGS[0] + 1);
      steps(r, 0.05);
      expect(r.racers[0].flag).toBe(1);
      mid(r, 0, 400);
      const [k, o] = r.karts;
      putAt(o, 400, -1.2);
      o.velocity.set(k.trackTangent.z * -8, 0, k.trackTangent.x * 8);
      resolveKartCollisions([k, o]);
      expect(k.pushedTime).toBe(T.FALL_BLAME_TIME);
      expect(o.pushedTime).toBe(0); // celui qui fonce n'est pas excusé
      putAt(o, 100);
      steps(r, wait);
      drop(r, 0, 400);
      expect(lastFall(r)).toBe(kind);
      expect(r.falls?.starts[0]).toBe(kind === 'start' ? 1 : 0);
      const t = back(r);
      expect(Math.abs(t - (kind === 'start' ? T.FALL_RETURN_TIME : T.FALL_FLAG_TIME))).toBeLessThan(0.1);
      expect(Math.abs(arc(r.karts[0]) - (kind === 'start' ? 6 : VT_FLAGS[0]))).toBeLessThan(1);
    }
  });

  it('un objet reçu compte aussi ; le sien, non', () => {
    const r = race({ coPlayerCharacterIds: ['macron'] });
    mid(r, 0, 800);
    r.ctx.emit({ type: 'hit', racerId: 0, targetId: 0 });
    expect(r.karts[0].pushedTime).toBe(0);
    r.ctx.emit({ type: 'hit', racerId: 1, targetId: 0 });
    expect(r.karts[0].pushedTime).toBe(T.FALL_BLAME_TIME);
  });

  it('après 3 retours au départ, dernier drapeau ; un bot, après 1', () => {
    for (const [id, max] of [[0, T.FALL_STRICT_MAX], [1, T.FALL_STRICT_MAX_BOT]] as const) {
      const r = race({ bots: 1 });
      const kinds: (string | null | undefined)[] = [];
      for (let n = 0; n <= max; n++) {
        mid(r, id, 800);
        r.karts[id].protectTime = 0;
        drop(r, id, 800);
        kinds.push(lastFall(r, id));
        back(r, id);
      }
      expect(kinds).toEqual([...Array<string>(max).fill('start'), 'mercy']);
      expect(r.racers[id].falls).toBe(max + 1);
    }
  });

  it('2 joueurs : la chute de J1 ne change rien pour J2', () => {
    const run = (fall: boolean): number[] => {
      const r = race({ coPlayerCharacterIds: ['macron'] });
      mid(r, 1, 200);
      mid(r, 0, 800);
      if (fall) putAt(r.karts[0], 800, 7.5);
      const inp = none();
      for (let i = 0; i < 480; i++) r.step(DT, none(), [follow(r.karts[1], inp)]);
      expect(r.karts[0].fallCount).toBe(fall ? 1 : 0);
      expect(r.falls?.veil[1]).toBe(0);
      const k = r.karts[1];
      return [k.position.x, k.position.y, k.position.z, k.speed, r.racers[1].progress];
    };
    expect(run(true)).toEqual(run(false));
  });

  it('« Se replacer » : une chute au-dessus du vide ; sur la route, dernier drapeau, jamais plus loin', () => {
    const r = race();
    mid(r, 0, VT_FLAGS[0] + 1);
    steps(r, 0.05);
    mid(r, 0, 420);
    r.racers[0].item = 'bouclier';
    r.resetRacer(0);
    expect([r.karts[0].returning, r.karts[0].falling]).toEqual([true, false]);
    expect(Math.abs(back(r) - T.FALL_FLAG_TIME)).toBeLessThan(0.1);
    expect(Math.abs(arc(r.karts[0]) - VT_FLAGS[0])).toBeLessThan(1);
    expect([r.racers[0].falls, r.racers[0].item]).toEqual([0, 'bouclier']);

    // Revenu en arrière du drapeau : reposé au départ, pas au drapeau.
    mid(r, 0, 250);
    r.resetRacer(0);
    back(r);
    expect(Math.abs(arc(r.karts[0]) - T.FALL_START_OFFSET)).toBeLessThan(1);

    // Derrière la ligne : reposé sur place.
    putAt(r.karts[0], VT_L - 20);
    r.resetRacer(0);
    back(r);
    expect(arc(r.karts[0])).toBeGreaterThan(VT_L - 21);

    // En l'air au-dessus du trou : une chute.
    mid(r, 0, VT_LIP - 10);
    putAt(r.karts[0], VT_LIP + 3);
    r.karts[0].position.y = VT_Y + 2;
    r.karts[0].grounded = false;
    r.resetRacer(0);
    expect(r.karts[0].falling).toBe(true);
    r.step(DT, none());
    expect(lastFall(r)).toBe('start');
    expect(r.racers[0].falls).toBe(1);
  });

  it('contre-la-montre : toujours strict, sans limite, même poussé ou réglé en doux', () => {
    const r = race({ timeTrial: true, fallMode: 'soft', difficulty: '50cc' });
    for (let n = 0; n < 5; n++) {
      mid(r, 0, 800);
      r.karts[0].pushedTime = 1;
      drop(r, 0, 800);
      expect(lastFall(r)).toBe('start');
      back(r);
    }
  });

  it('contre-la-montre : les portes à refaire sont oubliées, le fantôme garde un passage par porte', () => {
    const r = race({ timeTrial: true, laps: 1 });
    const tt = new TimeTrial(new Scene(), { mode: 'timeTrial', trackId: 'x', characterId: 'philippe', laps: 1, ghost: null });
    const inp = none();
    let fell = false;
    for (let i = 0; i < 200 / DT && !r.racers[0].finished; i++) {
      if (!fell && arc(r.karts[0]) > 700 && arc(r.karts[0]) < 720) {
        fell = true;
        putAt(r.karts[0], 710, 7.5);
      }
      r.step(DT, follow(r.karts[0], inp));
      tt.afterStep(r, DT);
    }
    expect([fell, r.racers[0].finished, r.racers[0].falls]).toEqual([true, true, 1]);
    const rec = tt.recorder as GhostRecorder;
    const gates = Array.from(rec.passGate.slice(0, rec.passCount));
    expect(gates).toEqual([...r.gates.keys(), 0]);
  });

  it('après l’arrivée : reprise au drapeau, sans message ni compte', () => {
    const r = race({ laps: 1 });
    mid(r, 0, 800);
    r.racers[0].finished = true;
    r.racers[0].lap = 2;
    r.step(DT, none());
    putAt(r.karts[0], VT_FLAGS[1] + 1);
    r.step(DT, none());
    events(r);
    drop(r, 0, 800);
    back(r);
    expect(Math.abs(arc(r.karts[0]) - VT_FLAGS[1])).toBeLessThan(1);
    expect([r.racers[0].falls, lastFall(r), events(r).filter((e) => e.type === 'fall').length]).toEqual([0, null, 0]);
  });
});

describe('4.2 Vol final', () => {
  it('tomber dans le vide pendant un vol plané est une chute', () => {
    const base = voidTrack();
    const track = voidTrack({ ramps: [{ ...base.ramps[0], glide: { landingT: 600 / VT_L } }] });
    const r = race({}, track);
    mid(r, 0, VT_FOOT - 20);
    const k = r.karts[0];
    putAt(k, VT_FOOT - 2, 0, 20);
    for (let i = 0; i < 120 && !k.glideFlight; i++) r.step(DT, none());
    expect(k.glideFlight).toBe(true);
    const a = (2 * Math.PI * 530) / VT_L;
    k.position.set(208 * Math.sin(a), VT_Y - 3, 208 * Math.cos(a));
    steps(r, 0.5);
    expect([k.falling, k.glideFlight, lastFall(r)]).toEqual([true, false, 'start']);
  });
});

describe('4.3 La course finit toujours', () => {
  it('ferme 120 s après le dernier bot, avec un temps estimé pour le joueur immobile', () => {
    const r = race({ bots: 2 });
    for (const [i, t] of [[1, 5], [2, 9]] as const) Object.assign(r.racers[i], { finished: true, finishTime: t });
    r.ctx.raceTime = 9;
    steps(r, 1);
    expect(r.falls?.closeIn).toBeCloseTo(119, 1);
    r.ctx.raceTime = 9 + T.FALL_RACE_CLOSE - 1;
    steps(r, 0.5);
    expect(r.phase).toBe('racing');
    steps(r, 0.6);
    expect(r.phase).toBe('finished');
    expect([r.racers[0].finished, r.isEstimated(0)]).toEqual([true, true]);
  });

  it('tant qu’un bot roule, rien ne se ferme ; sans bot, 120 s après le premier joueur', () => {
    const r = race({ bots: 2 });
    Object.assign(r.racers[1], { finished: true, finishTime: 5 });
    r.ctx.raceTime = 500;
    steps(r, 0.1);
    expect([r.phase, r.falls?.closeIn]).toEqual(['racing', -1]);

    const d = race({ coPlayerCharacterIds: ['macron'] });
    steps(d, 0.1);
    expect(d.falls?.closeIn).toBe(-1);
    Object.assign(d.racers[1], { finished: true, finishTime: 50 });
    d.ctx.raceTime = 50 + T.FALL_RACE_CLOSE + 0.1;
    d.step(DT, none());
    expect(d.phase).toBe('finished');
  });
});

describe('4.5 Option douce', () => {
  it('défaut : doux en 50cc, strict ailleurs', () => {
    expect((['50cc', '100cc', '150cc', 'elysee'] as const).map(defaultFallMode)).toEqual(['soft', 'strict', 'strict', 'strict']);
    expect(race({ difficulty: '50cc' }).falls?.mode).toBe('soft');
    expect(race({ difficulty: '50cc', fallMode: 'strict' }).falls?.mode).toBe('strict');
  });

  it('choix mémorisé par cylindrée, et emporté par la sauvegarde', () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
    vi.stubGlobal('localStorage', store);
    try {
      saveFallMode('150cc', 'soft');
      expect((['50cc', '100cc', '150cc'] as const).map(loadFallMode)).toEqual(['soft', 'strict', 'soft']);
      const r = parseBackup(backupToText(collectBackup(store, false), 0));
      expect(r.ok && r.data.settings[FALL_STORAGE_KEY]).toBe(m.get(FALL_STORAGE_KEY));
      m.set(FALL_STORAGE_KEY, '{"c150cc":"nimporte"}');
      expect(loadFallMode('150cc')).toBe('strict');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('revient au dernier drapeau en 1,8 s, tour conservé, portes suivantes à refaire', () => {
    const r = race({ fallMode: 'soft', laps: 3 });
    mid(r, 0, VT_FLAGS[1] + 1, 2);
    steps(r, 0.05);
    expect(r.racers[0].flag).toBe(2);
    mid(r, 0, 1000, 2);
    drop(r, 0, 1000);
    expect(lastFall(r)).toBe('flag');
    expect(Math.abs(back(r) - T.FALL_FLAG_TIME)).toBeLessThan(0.1);
    expect(Math.abs(arc(r.karts[0]) - VT_FLAGS[1])).toBeLessThan(1);
    expect(r.racers[0].lap).toBe(2);
    expect(r.gates[r.racers[0].nextCheckpoint] * VT_L).toBeGreaterThan(VT_FLAGS[1]);
    expect(r.gates[r.racers[0].nextCheckpoint - 1] * VT_L).toBeLessThanOrEqual(VT_FLAGS[1]);
    expect(r.karts[0].protectTime).toBeCloseTo(T.FALL_PROTECT_TIME, 1);
    // Dépose à 3 m au moins du bord.
    expect(Math.abs(r.karts[0].lateral)).toBeLessThanOrEqual(3 + 1e-6);
  });

  it('un drapeau se valide au sol, portes franchies ; ni en l’air, ni en coupant, et repart à zéro au tour suivant', () => {
    const r = race();
    mid(r, 0, VT_FLAGS[0] - 40);
    const k = r.karts[0];
    const flagAt = (s: number, up: number): number => {
      putAt(k, s);
      k.position.y += up;
      k.grounded = up === 0;
      r.step(DT, none());
      return r.racers[0].flag ?? 0;
    };
    r.racers[0].nextCheckpoint = 1; // portes sautées
    r.step(DT, none());
    expect(flagAt(VT_FLAGS[0] + 1, 0)).toBe(0);
    mid(r, 0, VT_FLAGS[0] - 1);
    expect(flagAt(VT_FLAGS[0] + 1, 3)).toBe(0);
    mid(r, 0, VT_FLAGS[0] + 1);
    events(r);
    expect(flagAt(VT_FLAGS[0] + 1, 0)).toBe(1);
    expect(r.racers[0].flag).toBe(1);
    r.racers[0].lap = 2;
    r.step(DT, none());
    expect(r.racers[0].flag).toBe(0);
  });
});

describe('Étroit, objets, signatures', () => {
  it('chocs latéraux réduits de moitié là où la route fait 4,5 m ou moins', () => {
    const push = (s: number): number => {
      const track = voidTrack();
      const [a, b] = [new Kart(track), new Kart(track)];
      putAt(a, s, 0.5);
      putAt(b, s, -0.7);
      a.step(DT, none());
      b.step(DT, none());
      a.velocity.set(0, 0, 0);
      b.velocity.set(-a.trackTangent.z * 6, 0, a.trackTangent.x * 6);
      resolveKartCollisions([a, b]);
      return a.velocity.x * -a.trackTangent.z + a.velocity.z * a.trackTangent.x;
    };
    expect(push(250)).toBeGreaterThan(2);
    expect(push(460) / push(250)).toBeCloseTo(T.NARROW_BUMP_MULT, 1);
  });

  it('aucun objet interdit en 10 000 tirages, et un tirage possible à chaque rang', () => {
    const w = ITEM_ORDER.map(() => 0);
    for (let n = 2; n <= 12; n++)
      for (let rank = 1; rank <= n; rank++) for (const gap of [0, 3, 12]) for (const t of [5, 60]) expect(itemWeights(rank, t, false, w, gap, n, false, false, false, ALLOWED), `${rank}/${n}`).toBeGreaterThan(0);
    for (let i = 0; i < 10_000; i++) expect(ALLOWED).toContain(rollItem((i % 8) + 1, 60, false, ((i * 7919) % 10_007) / 10_007, i % 15, 8, false, false, false, ALLOWED));
  });

  it('signatures coupées : la jauge reste vide, même après un coup, et la touche ne fait rien', () => {
    const track = voidTrack({ signatures: false, allowedItems: ALLOWED });
    const r = new RaceManager(new Scene(), track, { playerCharacterId: 'philippe', difficulty: '100cc', skipCountdown: true, bots: 1 }, { createItemSystem });
    r.ctx.emit({ type: 'hit', racerId: 0, targetId: 1 });
    steps(r, 1);
    expect(r.racers.map((x) => x.signatureCharge)).toEqual([0, 0]);
    r.racers[0].signatureCharge = 1;
    events(r);
    r.step(DT, { ...none(), useSignature: true });
    expect(events(r).some((e) => e.type === 'signature')).toBe(false);
  });
});

describe('Circuits ordinaires', () => {
  it('sans règle de chute : aucun module, replacement et jauge d’avant', () => {
    const r = race({ bots: 1 }, ringTrack());
    expect(r.falls).toBeNull();
    steps(r, 0.5);
    expect(r.racers[0].signatureCharge).toBeGreaterThan(0);
    r.resetRacer(0);
    expect([r.karts[0].respawnTime, r.karts[0].returning, r.karts[0].protectTime]).toEqual([T.RESPAWN_TIME, false, 0]);
  });
});

describe('message du premier drapeau', () => {
  it('dit la règle de la course, rien en contre-la-montre', () => {
    expect(flagText({ mode: 'soft', timeTrial: false })).toContain('si tu tombes');
    expect(flagText({ mode: 'strict', timeTrial: false })).toContain('si on te pousse');
    expect(flagText({ mode: 'strict', timeTrial: true })).toBeNull();
    expect(flagText(null)).toBeNull();
  });
});
