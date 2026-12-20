import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import type { KartInput } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { createItemSystem } from '../../src/items/ItemSystem';
import { createArena } from '../../src/battle/arena';
import { BattleRules } from '../../src/battle/BattleRules';
import { createBattleBotFactory } from '../../src/battle/battleBot';
import * as B from '../../src/battle/battleTuning';
import { FIXED_DT } from '../../src/physics/tuning';

const IDLE: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false };
const arena = createArena();

function makeBattle(opts: { demo?: boolean; bots?: number; seed?: number } = {}): { race: RaceManager; rules: BattleRules } {
  const rules = new BattleRules();
  const race = new RaceManager(
    new Scene(),
    arena,
    { playerCharacterId: 'philippe', difficulty: '150cc', skipCountdown: true, laps: B.BATTLE_FAKE_LAPS, seed: opts.seed ?? 3, rules, demo: opts.demo, bots: opts.bots },
    { createBotBrain: createBattleBotFactory(() => rules), createItemSystem },
  );
  return { race, rules };
}

function hit(race: RaceManager, target: number, by: number): void {
  race.ctx.emit({ type: 'hit', racerId: by, targetId: target, label: 'test' });
}

function stepFor(race: RaceManager, seconds: number): void {
  const n = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < n; i++) {
    race.step(FIXED_DT, IDLE);
    race.drainEvents(() => undefined);
  }
}

describe('Arène « Plateau TV »', () => {
  it('fournit un TrackData cohérent (sol, murs, grille, boîtes, tremplin, pupitres)', () => {
    expect(arena.gridSlots).toHaveLength(8);
    expect(arena.itemBoxes).toHaveLength(8);
    expect(arena.movingObstacles?.length).toBeGreaterThanOrEqual(2);
    expect(arena.ramps.length).toBeGreaterThan(0);
    // ~90 × 70 m : le mur latéral tombe sur x = ±45 (z = 0) et z = ±35 (x = 0)
    expect(Math.abs(arena.project(new Vector3(45, 0, 0)).lateral)).toBeCloseTo(arena.wallHalfWidth, 0);
    expect(Math.abs(arena.project(new Vector3(0, 0, 35)).lateral)).toBeCloseTo(arena.wallHalfWidth, 0);
    // tout l'intérieur est dans les murs (centre compris)
    for (const [x, z] of [[0, 0], [10, 5], [-20, -10], [30, 20], [-40, 3]]) {
      expect(Math.abs(arena.project(new Vector3(x, 0, z)).lateral)).toBeLessThan(arena.wallHalfWidth);
      expect(arena.sampleGround(x, z)).not.toBeNull();
    }
    expect(arena.sampleGround(200, 0)).toBeNull();
    // tremplin : pente « ramp », sommet plus haut
    const slope = arena.sampleGround(0, -B.ARENA_JUMP_LENGTH / 2);
    expect(slope?.surface).toBe('ramp');
    expect(arena.sampleGround(0, 0)!.height).toBeCloseTo(B.ARENA_JUMP_HEIGHT, 3);
    // estrade
    expect(arena.sampleGround(B.ARENA_DAIS_X, 0)!.height).toBeCloseTo(B.ARENA_DAIS_HEIGHT, 3);
    for (const g of arena.gridSlots!) expect(Math.abs(arena.project(g.position).lateral)).toBeLessThan(arena.wallHalfWidth - 2);
  });
});

describe('Règles de bataille', () => {
  it('perte de ballon sur un coup, invulnérabilité, puis nouveau coup', () => {
    const { race, rules } = makeBattle({ bots: 3 });
    stepFor(race, 0.1);
    expect(rules.state.every((s) => s.balloons === B.BATTLE_BALLOONS)).toBe(true);
    hit(race, 1, 0);
    expect(rules.state[1].balloons).toBe(B.BATTLE_BALLOONS - 1);
    expect(rules.state[0].hitsDealt).toBe(1);
    hit(race, 1, 2); // invulnérable
    expect(rules.state[1].balloons).toBe(B.BATTLE_BALLOONS - 1);
    stepFor(race, B.BATTLE_INVULN_TIME + 0.1);
    hit(race, 1, 2);
    expect(rules.state[1].balloons).toBe(B.BATTLE_BALLOONS - 2);
    // culbute sans événement (Kart.hitCount) : compte aussi
    stepFor(race, B.BATTLE_INVULN_TIME + 0.1);
    race.karts[2].applySpinout(0.5, 0.5);
    stepFor(race, FIXED_DT);
    expect(rules.state[2].balloons).toBe(B.BATTLE_BALLOONS - 1);
    race.dispose();
  });

  it('0 ballon = éliminé : inputs neutralisés, objet perdu, annonce ; dernier survivant = vainqueur', () => {
    const { race, rules } = makeBattle({ bots: 2 });
    stepFor(race, 0.1);
    race.racers[1].item = 'tract';
    for (let i = 0; i < B.BATTLE_BALLOONS; i++) rules.loseBalloon(1, 0, true);
    expect(rules.isOut(1)).toBe(true);
    expect(race.racers[1].item).toBeNull();
    expect(rules.announcements.some((a) => a.kind === 'eliminated' && a.racerId === 1 && a.by === 0)).toBe(true);
    stepFor(race, 0.5);
    expect(race.racers[1].input.throttle).toBe(0);
    expect(race.racers[1].rank).toBe(3);
    expect(rules.phase).toBe('main');
    for (let i = 0; i < B.BATTLE_BALLOONS; i++) rules.loseBalloon(2, 0, true);
    stepFor(race, FIXED_DT);
    expect(rules.phase).toBe('over');
    expect(rules.winnerId).toBe(0);
    expect(race.phase).toBe('finished');
    expect(race.racers[0].rank).toBe(1);
    // classement : vainqueur, puis éliminé le plus tard, puis le plus tôt
    expect(race.order).toEqual([0, 2, 1]);
    race.dispose();
  });

  it('fin de manche au chrono : le plus de ballons gagne', () => {
    const { race, rules } = makeBattle({ bots: 3 });
    stepFor(race, 0.1);
    rules.loseBalloon(1, 0, true);
    rules.loseBalloon(2, 0, true);
    rules.loseBalloon(3, 0, true);
    race.ctx.raceTime = B.BATTLE_ROUND_TIME - 0.01;
    stepFor(race, 0.05);
    expect(rules.phase).toBe('over');
    expect(rules.winnerId).toBe(0);
    expect(rules.announcements.some((a) => a.kind === 'timeUp')).toBe(true);
    race.dispose();
  });

  it('égalité au chrono → mort subite (ex æquo à 1 ballon, autres éliminés), puis vainqueur', () => {
    const { race, rules } = makeBattle({ bots: 3 });
    stepFor(race, 0.1);
    rules.loseBalloon(2, 0, true);
    rules.loseBalloon(3, 1, true);
    race.ctx.raceTime = B.BATTLE_ROUND_TIME - 0.01;
    stepFor(race, 0.05);
    expect(rules.phase).toBe('suddenDeath');
    expect(rules.announcements.some((a) => a.kind === 'suddenDeath')).toBe(true);
    expect(rules.state[0].balloons).toBe(1);
    expect(rules.state[1].balloons).toBe(1);
    expect(rules.isOut(2)).toBe(true);
    expect(rules.isOut(3)).toBe(true);
    expect(rules.timeLeft).toBeGreaterThan(B.BATTLE_SUDDEN_DEATH_TIME - 1);
    hit(race, 0, 1);
    stepFor(race, FIXED_DT);
    expect(rules.phase).toBe('over');
    expect(rules.winnerId).toBe(1);
    race.dispose();
  });

  it('mort subite écoulée : départage aux arguments marqués', () => {
    const { race, rules } = makeBattle({ bots: 2 });
    stepFor(race, 0.1);
    rules.loseBalloon(2, 1, true);
    rules.loseBalloon(2, 1, true);
    rules.loseBalloon(2, 1, true); // 1 marque 3 arguments, 2 éliminé
    race.ctx.raceTime = B.BATTLE_ROUND_TIME + 0.01;
    stepFor(race, FIXED_DT);
    expect(rules.phase).toBe('suddenDeath');
    race.ctx.raceTime += B.BATTLE_SUDDEN_DEATH_TIME + 1;
    stepFor(race, FIXED_DT);
    expect(rules.phase).toBe('over');
    expect(rules.winnerId).toBe(1);
    race.dispose();
  });

  it('manche complète entre bots : des ballons crèvent et un vainqueur est désigné', () => {
    const { race, rules } = makeBattle({ demo: true, seed: 11 });
    let guard = 0;
    const max = Math.round((B.BATTLE_ROUND_TIME + B.BATTLE_SUDDEN_DEATH_TIME + 5) / FIXED_DT);
    let maxLat = 0;
    while (rules.phase !== 'over' && guard++ < max) {
      race.step(FIXED_DT, IDLE);
      race.drainEvents(() => undefined);
      if (guard % 60 === 0) for (const k of race.karts) {
        expect(Number.isFinite(k.position.x) && Number.isFinite(k.position.z)).toBe(true);
        maxLat = Math.max(maxLat, Math.abs(arena.project(k.position).lateral));
      }
    }
    const lost = rules.state.reduce((n, s) => n + s.hitsTaken, 0);
    console.log(`[bataille] fin à ${race.raceTime.toFixed(1)} s, phase ${rules.phase}, vainqueur ${rules.winnerId}, ballons perdus ${lost}, éliminés ${rules.state.filter((s) => s.eliminated).length}`);
    expect(rules.phase).toBe('over');
    expect(rules.winnerId).toBeGreaterThanOrEqual(0);
    expect(lost).toBeGreaterThan(5);
    expect(maxLat).toBeLessThanOrEqual(arena.wallHalfWidth);
    race.dispose();
  }, 60_000);
});
