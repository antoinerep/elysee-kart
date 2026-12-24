import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import type { Difficulty } from '../../src/core/types';
import { createBotBrain } from '../../src/ai/BotDriver';
import { getTrackSampler } from '../../src/ai/trackSampler';
import { getBotShortcuts } from '../../src/ai/shortcutPaths';
import * as A from '../../src/ai/aiTuning';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { createTestTrack } from '../../src/track/testTrack';
import { circleTrack, FakeKart, makeContext, makeRacer, RealKartControl, straightTrack } from './aiHelpers';

function driveLap(R: number, difficulty: Difficulty, skill: number, lineOffset: number, seed: number) {
  const track = circleTrack(R);
  const kart = new Kart(track);
  const ctl = new RealKartControl(kart);
  const racer = makeRacer(1, ctl);
  const ctx = makeContext(track, [racer], difficulty);
  const brain = createBotBrain({ difficulty, lineOffset, seed, skill });
  let maxLat = 0;
  let angle = 0;
  let prev = Math.atan2(kart.position.z, kart.position.x);
  let drifted = false;
  let minis = 0;
  let maxLevel = 0;
  let t = 0;
  const startMini = kart.miniTurboCount;
  while (angle < Math.PI * 2 && t < 60) {
    brain.update(T.FIXED_DT, racer, ctx);
    kart.step(T.FIXED_DT, racer.input);
    t += T.FIXED_DT;
    ctx.raceTime = t;
    if (kart.drifting) drifted = true;
    if (kart.miniTurboCount > startMini) maxLevel = Math.max(maxLevel, kart.lastMiniTurboLevel);
    const a = Math.atan2(kart.position.z, kart.position.x);
    let d = a - prev;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    angle += d;
    prev = a;
    if (t > 1) maxLat = Math.max(maxLat, Math.abs(track.project(kart.position).lateral));
  }
  minis = kart.miniTurboCount - startMini;
  return { angle, t, maxLat, drifted, minis, maxLevel, track };
}

describe('IA — échantillonneur de piste', () => {
  it('courbure d’un cercle ≈ 1/R, signe gauche (sens trigo vu du dessus ⇒ virage à gauche)', () => {
    const track = circleTrack(40);
    const smp = getTrackSampler(track);
    const h = smp.headingChange(0, track.length);
    expect(Math.abs(Math.abs(h) - Math.PI * 2)).toBeLessThan(0.1);
    const p = smp.pointAt(0, 0, new Vector3());
    expect(p.distanceTo(new Vector3(40, 0, 0))).toBeLessThan(0.5);
  });
});

describe('IA — BotDriver', () => {
  it('100cc : boucle un tour complet d’un circuit circulaire sans sortir de la route', () => {
    const r = driveLap(40, '100cc', 0.5, 2, 7);
    expect(r.angle).toBeGreaterThanOrEqual(Math.PI * 2);
    expect(r.maxLat).toBeLessThan(r.track.roadHalfWidth);
    // ~251 m à ~25 m/s : bien moins de 20 s
    expect(r.t).toBeLessThan(20);
  });

  it('150cc : drifte dans un virage serré et déclenche des mini-turbos, toujours sur la route', () => {
    const r = driveLap(26, '150cc', 0.9, 0, 3);
    expect(r.angle).toBeGreaterThanOrEqual(Math.PI * 2);
    expect(r.drifted).toBe(true);
    expect(r.minis).toBeGreaterThan(0);
    expect(r.maxLat).toBeLessThan(r.track.roadHalfWidth);
  });

  it('50cc, skill faible : finit le tour (drift au plus bleu, DESIGN §6)', () => {
    const r = driveLap(40, '50cc', 0, -3, 11);
    expect(r.angle).toBeGreaterThanOrEqual(Math.PI * 2);
    expect(r.maxLevel).toBeLessThanOrEqual(1);
    expect(r.maxLat).toBeLessThan(r.track.roadHalfWidth);
  });

  it('coincé contre le mur : repart seul (vraie physique)', () => {
    const track = circleTrack(40);
    const kart = new Kart(track);
    // Face au mur extérieur, à l'arrêt.
    kart.reset(new Vector3(40 + 12.5, 0, 0), Math.atan2(1, 0));
    const racer = makeRacer(1, new RealKartControl(kart));
    const ctx = makeContext(track, [racer], '100cc');
    ctx.raceTime = 5;
    const brain = createBotBrain({ difficulty: '100cc', lineOffset: 0, seed: 1, skill: 0.5 });
    for (let i = 0; i < 6 * 120; i++) {
      brain.update(T.FIXED_DT, racer, ctx);
      kart.step(T.FIXED_DT, racer.input);
      ctx.raceTime += T.FIXED_DT;
    }
    expect(Math.abs(track.project(kart.position).lateral)).toBeLessThan(track.roadHalfWidth);
    expect(kart.speed).toBeGreaterThan(10);
  });

  // Le recul s'écourte si le kart ne bouge toujours pas (dos au mur) : il repart en avant.
  it.each([
    ['le kart recule', -3, 0.8],
    ['dos au mur, il ne bouge pas', 0, A.AI_REVERSE_STALL_TIME],
  ])('bloqué (v < 2 m/s pendant 1.5 s) : marche arrière + braquage inverse ; %s', (_, reverseSpeed, duration) => {
    const track = circleTrack(40);
    const kart = new FakeKart().place(40, 0, 0, 0); // n'avance jamais
    const racer = makeRacer(1, kart);
    const ctx = makeContext(track, [racer], '100cc');
    ctx.raceTime = 5;
    const brain = createBotBrain({ difficulty: '100cc', lineOffset: 0, seed: 1, skill: 0.5 });
    let revStart = -1;
    let revEnd = -1;
    for (let i = 0; i < 3 * 120; i++) {
      brain.update(T.FIXED_DT, racer, ctx);
      const t = i * T.FIXED_DT;
      const rev = racer.input.brake === 1 && racer.input.throttle === 0;
      kart.speed = rev ? reverseSpeed : 0;
      if (rev && revStart < 0) revStart = t;
      if (!rev && revStart >= 0 && revEnd < 0) revEnd = t;
      ctx.raceTime += T.FIXED_DT;
    }
    expect(revStart).toBeGreaterThan(1.45);
    expect(revStart).toBeLessThan(1.6);
    expect(revEnd - revStart).toBeCloseTo(duration, 1);
  });

  it('signature : appuie après un délai ≤ 4 s une fois la jauge pleine', () => {
    const track = circleTrack(40);
    const kart = new Kart(track);
    const racer = makeRacer(1, new RealKartControl(kart));
    const ctx = makeContext(track, [racer], '100cc');
    const brain = createBotBrain({ difficulty: '100cc', lineOffset: 0, seed: 5, skill: 0.5 });
    racer.signatureCharge = 1;
    let pressedAt = -1;
    for (let i = 0; i < 5 * 120 && pressedAt < 0; i++) {
      brain.update(T.FIXED_DT, racer, ctx);
      if (racer.input.useSignature) pressedAt = i * T.FIXED_DT;
      kart.step(T.FIXED_DT, racer.input);
      ctx.raceTime += T.FIXED_DT;
    }
    expect(pressedAt).toBeGreaterThanOrEqual(0);
    expect(pressedAt).toBeLessThanOrEqual(4.05);
  });
});

describe('IA — Ippon (Riner)', () => {
  function ipponSetup(rival: [number, number] | null) {
    const track = straightTrack();
    const me = new FakeKart().place(0, 100, 0, 20);
    const racers = [makeRacer(0, me, 'riner')];
    racers[0].isPlayer = false;
    if (rival) racers.push(makeRacer(1, new FakeKart().place(rival[0], rival[1], 0, 20), 'attal'));
    const ctx = makeContext(track, racers, '100cc');
    ctx.raceTime = 10;
    const brain = createBotBrain({ difficulty: '100cc', lineOffset: 0, seed: 3, skill: 0.5 });
    racers[0].signatureCharge = 1;
    let pressedAt = -1;
    for (let i = 0; i < 6 * 120 && pressedAt < 0; i++) {
      brain.update(T.FIXED_DT, racers[0], ctx);
      if (racers[0].input.useSignature) pressedAt = i * T.FIXED_DT;
      ctx.raceTime += T.FIXED_DT;
    }
    return pressedAt;
  }

  it('rival à ≤ 5 m dans le cône : saisie immédiate', () => {
    expect(ipponSetup([2.5, 103])).toBeLessThan(0.05);
  });

  it('rival derrière ou trop loin : garde la jauge ~4 s puis boost en ligne droite', () => {
    const t = ipponSetup([0, 94]);
    expect(t).toBeGreaterThanOrEqual(3.95);
    expect(t).toBeLessThan(4.2);
    const t2 = ipponSetup(null);
    expect(t2).toBeGreaterThanOrEqual(3.95);
  });
});

describe('IA — Douane (Le Pen) et En même temps (Macron)', () => {
  function sigSetup(charId: string, rival: [number, number] | null, track = straightTrack()) {
    const me = new FakeKart().place(0, 100, 0, 20);
    const racers = [makeRacer(0, me, charId)];
    racers[0].isPlayer = false;
    if (rival) racers.push(makeRacer(1, new FakeKart().place(rival[0], rival[1], 0, 20), 'attal'));
    const ctx = makeContext(track, racers, '100cc');
    ctx.raceTime = 10;
    const brain = createBotBrain({ difficulty: '100cc', lineOffset: 0, seed: 9, skill: 0.5 });
    racers[0].signatureCharge = 1;
    let pressedAt = -1;
    for (let i = 0; i < 12 * 120 && pressedAt < 0; i++) {
      brain.update(T.FIXED_DT, racers[0], ctx);
      if (racers[0].input.useSignature) pressedAt = i * T.FIXED_DT;
      ctx.raceTime += T.FIXED_DT;
    }
    return pressedAt;
  }

  it('Le Pen : pose la Douane dès qu’un rival la suit à < 20 m', () => {
    expect(sigSetup('lepen', [2, 88])).toBeLessThan(0.05);
  });

  it('Le Pen : rival devant ou loin derrière → garde la jauge (repli après le délai max)', () => {
    expect(sigSetup('lepen', [0, 110])).toBeGreaterThanOrEqual(A.AI_SIG_TACTICAL_MAX_HOLD - 0.05);
    expect(sigSetup('lepen', [0, 70])).toBeGreaterThanOrEqual(A.AI_SIG_TACTICAL_MAX_HOLD - 0.05);
  });

  it('Macron : En même temps en ligne droite', () => {
    expect(sigSetup('macron', null)).toBeLessThan(0.05);
  });

  it('Macron : en virage, attend un projectile qui arrive', () => {
    expect(sigSetup('macron', null, circleTrack(25))).toBeGreaterThanOrEqual(A.AI_SIG_TACTICAL_MAX_HOLD - 0.05);
  });
});

describe('IA — circuit d’essai réel (M1)', () => {
  const track = createTestTrack();
  const shortcuts = getBotShortcuts(track);
  /** Sur (ou à l’approche immédiate d’) un raccourci signalé : à moins de 10 m de son tracé. */
  const nearShortcut = (x: number, z: number): boolean =>
    shortcuts.some((sc) => {
      for (let i = 0; i < sc.n; i++) if ((sc.xs[i] - x) ** 2 + (sc.zs[i] - z) ** 2 < 100) return true;
      return false;
    });
  const cases: [Difficulty, number, number][] = [
    ['50cc', 0, 0],
    ['100cc', 0.5, 2],
    ['150cc', 0.9, -2],
    ['150cc', 0.3, 4],
  ];
  for (const [diff, skill, off] of cases) {
    it(`${diff} skill ${skill} : boucle un tour sans mur ni hors-piste prolongé`, () => {
      const kart = new Kart(track);
      const racer = makeRacer(1, new RealKartControl(kart));
      const ctx = makeContext(track, [racer], diff);
      const brain = createBotBrain({ difficulty: diff, lineOffset: off, seed: 9, skill });
      let t = 0;
      let dist = 0;
      let prevT = kart.trackT;
      let offT = 0;
      const walls0 = kart.wallHitCount;
      while (t < 60 && dist < 1) {
        brain.update(T.FIXED_DT, racer, ctx);
        kart.step(T.FIXED_DT, racer.input);
        t += T.FIXED_DT;
        ctx.raceTime = t;
        let d = kart.trackT - prevT;
        if (d < -0.5) d += 1;
        if (d > 0.5) d -= 1;
        dist += d;
        prevT = kart.trackT;
        // Hors-piste hors raccourci signalé (v0.3 : les bots 150cc/Élysée empruntent les raccourcis rentables).
        if (Math.abs(kart.lateral) > track.roadHalfWidth && !nearShortcut(kart.position.x, kart.position.z)) offT += T.FIXED_DT;
      }
      expect(dist).toBeGreaterThanOrEqual(1);
      expect(t).toBeLessThan(40);
      expect(offT).toBeLessThan(0.5);
      expect(kart.wallHitCount - walls0).toBe(0);
      expect(kart.trickFailCount).toBe(0);
      if (diff !== '50cc') expect(kart.trickScore).toBeGreaterThan(0);
    });
  }
});
