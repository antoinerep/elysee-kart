/**
 * IA v0.3 — objets tactiques (150cc / Élysée), personnalités, ligne de course, rubber-banding par niveau.
 */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import type { Difficulty, ItemKind, RacerState } from '../../src/core/types';
import { createBotBrain } from '../../src/ai/BotDriver';
import { getPersonality, PERSONALITIES } from '../../src/ai/personality';
import { getRacingLine } from '../../src/ai/racingLine';
import { AI_LEVELS } from '../../src/ai/aiTuning';
import { CHARACTERS } from '../../src/data/characters';
import { RaceManager } from '../../src/core/RaceManager';
import * as T from '../../src/physics/tuning';
import { createTestTrack } from '../../src/track/testTrack';
import { circleTrack, FakeKart, makeContext, makeRacer, straightTrack } from './aiHelpers';

/** Bot (id 1) avec un objet ; renvoie l'instant (s) d'utilisation, −1 si gardé 12 s. */
function itemSetup(item: ItemKind, ranks: { bot: number; player: number }, diff: Difficulty = 'elysee', charId = 'philippe'): number {
  const track = straightTrack();
  const player = makeRacer(0, new FakeKart().place(0, ranks.player < ranks.bot ? 160 : 40, 0, 20), 'attal');
  player.isPlayer = true;
  player.rank = ranks.player;
  const bot = makeRacer(1, new FakeKart().place(0, 100, 0, 20), charId);
  bot.isPlayer = false;
  bot.rank = ranks.bot;
  const racers: RacerState[] = [player, bot];
  // Rival bot pour compléter le classement.
  const other = makeRacer(2, new FakeKart().place(4, 300, 0, 20), 'merkel');
  other.isPlayer = false;
  other.rank = [1, 2, 3].find((r) => r !== ranks.bot && r !== ranks.player) ?? 3;
  racers.push(other);
  const ctx = makeContext(track, racers, diff);
  ctx.raceTime = 40;
  const brain = createBotBrain({ difficulty: diff, lineOffset: 0, seed: 4, skill: 0.9 });
  bot.item = item;
  for (let i = 0; i < 12 * 120; i++) {
    brain.update(T.FIXED_DT, bot, ctx);
    if (bot.input.useItem) return i * T.FIXED_DT;
    ctx.raceTime += T.FIXED_DT;
  }
  return -1;
}

describe('IA — objets tactiques (Élysée)', () => {
  it('Motion de Censure : tirée seulement si le joueur mène', () => {
    expect(itemSetup('censure', { bot: 2, player: 1 })).toBeGreaterThanOrEqual(0);
    expect(itemSetup('censure', { bot: 3, player: 2 })).toBe(-1);
    expect(itemSetup('censure', { bot: 1, player: 2 })).toBe(-1);
  });

  it('Sondage-Téléguidé : gardé derrière soi en tête, tiré depuis la 2e place (sur le 1er)', () => {
    expect(itemSetup('sondageGuide', { bot: 1, player: 2 })).toBe(-1);
    expect(itemSetup('sondageGuide', { bot: 2, player: 1 })).toBeGreaterThanOrEqual(0);
  });

  it('50cc : pas de tactique, la Censure part tout de suite', () => {
    const t = itemSetup('censure', { bot: 3, player: 2 }, '50cc');
    expect(t).toBeGreaterThanOrEqual(0);
    expect(t).toBeLessThan(3);
  });

  it('Coup de sifflet (Retailleau, 150cc) : attend un rival 3–38 m devant', () => {
    const track = straightTrack();
    const me = makeRacer(0, new FakeKart().place(0, 100, 0, 20), 'retailleau');
    me.isPlayer = false;
    me.progress = 100;
    const rival = makeRacer(1, new FakeKart().place(3, 300, 0, 20), 'attal');
    rival.progress = 300;
    const ctx = makeContext(track, [me, rival], '150cc');
    ctx.raceTime = 20;
    const brain = createBotBrain({ difficulty: '150cc', lineOffset: 0, seed: 2, skill: 0.85 });
    me.signatureCharge = 1;
    let pressed = -1;
    for (let i = 0; i < 4 * 120 && pressed < 0; i++) {
      if (i === 2 * 120) rival.progress = 120; // le rival passe à 20 m devant
      brain.update(T.FIXED_DT, me, ctx);
      if (me.input.useSignature) pressed = i * T.FIXED_DT;
      ctx.raceTime += T.FIXED_DT;
    }
    expect(pressed).toBeGreaterThanOrEqual(2);
    expect(pressed).toBeLessThan(2.1);
  });
});

describe('IA — personnalités et niveaux', () => {
  it('une personnalité pour chacun des 16 pilotes, valeurs bornées, pas toutes identiques', () => {
    for (const c of CHARACTERS) {
      const p = getPersonality(c.id);
      expect(PERSONALITIES[c.id], c.id).toBeDefined();
      expect(p.aggression).toBeGreaterThanOrEqual(0);
      expect(p.aggression).toBeLessThanOrEqual(1);
      expect(p.caution).toBeGreaterThanOrEqual(0);
      expect(p.caution).toBeLessThanOrEqual(1);
    }
    const styles = new Set(CHARACTERS.map((c) => getPersonality(c.id).itemStyle));
    expect(styles.size).toBe(3);
  });

  it('deux pilotes différents ne conduisent pas pareil (même graine, même skill)', () => {
    const track = circleTrack(40);
    const run = (charId: string): number[] => {
      const kart = new FakeKart().place(40, 0, 0, 20);
      const r = makeRacer(1, kart, charId);
      const ctx = makeContext(track, [r], '100cc');
      ctx.raceTime = 5;
      const brain = createBotBrain({ difficulty: '100cc', lineOffset: 0, seed: 1, skill: 0.6 });
      const out: number[] = [];
      for (let i = 0; i < 60; i++) {
        brain.update(T.FIXED_DT, r, ctx);
        out.push(r.input.steer);
      }
      return out;
    };
    const a = run('zemmour');
    const b = run('merkel');
    expect(a.some((v, i) => Math.abs(v - b[i]) > 1e-3)).toBe(true);
  });

  it('Élysée : skill forcé à 1, aucun bruit de trajectoire, violet visé', () => {
    expect(AI_LEVELS.elysee.skill).toBe(1);
    expect(AI_LEVELS.elysee.lineError).toBe(0);
    expect(AI_LEVELS.elysee.driftLevelMin).toBe(3);
    expect(T.DIFFICULTY_SPEED_MULT.elysee).toBeCloseTo(1.1);
  });

  it('ligne de course : reste sur la chaussée et coupe la corde (circuit d’essai)', () => {
    const track = createTestTrack();
    const rl = getRacingLine(track);
    let inside = 0;
    for (let i = 0; i < rl.n; i++) {
      expect(Math.abs(rl.offset[i])).toBeLessThanOrEqual(track.roadHalfWidth);
      // Dans un vrai virage, la ligne est du côté intérieur (+ = droite = intérieur d'un virage à droite).
      if (Math.abs(rl.smp.curv[i]) > 0.02 && rl.offset[i] * Math.sign(rl.smp.curv[i]) > 2) inside++;
    }
    expect(inside).toBeGreaterThan(10);
  });
});

describe('Rubber-banding par niveau (RaceManager)', () => {
  for (const diff of ['50cc', '100cc', '150cc', 'elysee'] as Difficulty[]) {
    it(`${diff} : bornes ${T.RUBBERBAND_BY_DIFFICULTY[diff].min}–${T.RUBBERBAND_BY_DIFFICULTY[diff].max}, jamais > ${T.RUBBERBAND_CAP}, jamais sur le joueur`, () => {
      const race = new RaceManager(new Scene(), createTestTrack(), { playerCharacterId: 'philippe', difficulty: diff, skipCountdown: true });
      // Le joueur loin devant : les bots reçoivent l'aide maximale.
      race.player.progress = 1000;
      for (let i = 0; i < 4; i++) race.step(T.FIXED_DT, { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false });
      expect(race.playerKart.externalSpeedMult).toBe(1);
      for (let i = 1; i < race.karts.length; i++) {
        const m = race.karts[i].externalSpeedMult;
        expect(m).toBeLessThanOrEqual(T.RUBBERBAND_CAP + 1e-9);
        expect(m).toBeGreaterThanOrEqual(T.RUBBERBAND_BY_DIFFICULTY[diff].min - 1e-9);
      }
    });
  }
});
