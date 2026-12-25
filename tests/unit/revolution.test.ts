/** Révolution (agent-ai-gameplay ; règles : docs/objets-2.md §2.3, §3.2, §5.1 et §10.3, DESIGN §5.6). */
import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import type { Difficulty, GameEvent, ItemKind, RacerState, TeamId, TrackData } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { createBotBrain } from '../../src/ai/BotDriver';
import { fr } from '../../src/i18n/fr';
import { en } from '../../src/i18n/en';
import { de } from '../../src/i18n/de';
import { createItemSystem } from '../../src/items/ItemSystem';
import { getHazards } from '../../src/items/hazards';
import type { RareLocks } from '../../src/items/rare';
import { type RevolutionSystem, revolutionChance, revolutionPlaces } from '../../src/items/revolution';
import { SUITCASE_NONE, SUITCASE_WARN, type SuitcaseSystem } from '../../src/items/suitcase';
import * as I from '../../src/items/itemTuning';
import { resolveKartCollisions } from '../../src/physics/collisions';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { TRACK_REGISTRY } from '../../src/track/registry';
import { makeContext, makeRacer, straightTrack } from './aiHelpers';

const DT = T.FIXED_DT;
type Inner = { suitcase: SuitcaseSystem; revolution: RevolutionSystem; rare: RareLocks };

/** `n` karts, le kart i à la place i + 1 (le 0 mène), espacés de 12 m. */
function setup(n: number, opts: { teams?: TeamId[]; difficulty?: Difficulty; laps?: number } = {}) {
  const track: TrackData = straightTrack();
  const events: GameEvent[] = [];
  const karts: Kart[] = [];
  const racers: RacerState[] = [];
  for (let i = 0; i < n; i++) {
    const k = new Kart(track, { difficulty: '150cc' });
    k.reset(new Vector3((i % 3) * 3 - 3, 0, 40 + (n - i) * 12), 0);
    karts.push(k);
    const r = makeRacer(i, k, 'attal');
    r.rank = i + 1;
    r.progress = 200 - i * 12;
    r.input.throttle = 1;
    r.team = opts.teams?.[i];
    racers.push(r);
  }
  const ctx = makeContext(track, racers, opts.difficulty ?? '150cc');
  ctx.raceTime = 60;
  ctx.laps = opts.laps ?? 3;
  ctx.emit = (e) => void events.push(e);
  const sys = createItemSystem(ctx, { seed: 3 });
  const inner = sys as unknown as Inner;
  const step = (seconds: number, each?: () => void): void => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      karts.forEach((k, j) => k.step(DT, racers[j].input));
      sys.update(DT, ctx);
      ctx.raceTime += DT;
      each?.();
    }
  };
  const use = (i: number, kind: ItemKind = 'revolution'): void => {
    racers[i].item = kind;
    racers[i].input.useItem = true;
    step(DT);
    racers[i].input.useItem = false;
    step(DT);
  };
  const caged = (): number[] => karts.flatMap((k, i) => (k.cageTime > 0 ? [i] : []));
  const code = (i: number): number => getHazards(track)!.suitcase![i];
  return { track, karts, racers, ctx, sys, inner, events, step, use, caged, code };
}

describe('Révolution — tirage', () => {
  for (const [n, first, chance] of [[8, 5, 0.015], [12, 8, 0.012]] as const) {
    it(`${n} karts : ${chance * 100} % de la place ${first} à la dernière, jamais ailleurs`, () => {
      for (let rank = 1; rank <= n; rank++) {
        expect(revolutionChance(rank, n), `place ${rank}`).toBeCloseTo(rank >= first ? chance : 0, 6);
        const s = setup(n);
        const rev = s.inner.revolution;
        const rare = s.inner.rare as unknown as { drawn: boolean; far: boolean[] };
        s.racers[0].rank = rank;
        rare.far[0] = true;
        let got = 0;
        for (let i = 0; i < 100_000; i++) {
          if (rev.draw(s.racers[0], 0)) got++;
          rare.drawn = false;
        }
        if (rank < first) expect(got, `place ${rank}`).toBe(0);
        else expect(Math.abs(got / 100_000 / chance - 1), `place ${rank}`).toBeLessThan(0.15);
      }
    });
  }

  it('verrous : 30 s, dernier demi-tour, une par course, 4 karts, tutoriel, arène, circuit à liste réduite, bots en 50cc, 100 m', () => {
    const can = (change: (s: ReturnType<typeof setup>) => void, n = 8, difficulty: Difficulty = '150cc'): boolean => {
      const s = setup(n, { difficulty });
      const rev = s.inner.revolution;
      (rev as unknown as { rng: () => number }).rng = () => 0;
      s.inner.rare.box(n - 1, 1000);
      change(s);
      return rev.draw(s.racers[n - 1], n - 1);
    };
    const L = straightTrack().length;
    expect(can(() => {})).toBe(true);
    expect(can((s) => void (s.ctx.raceTime = 29.9))).toBe(false);
    expect(can((s) => void (s.racers[0].progress = 2.45 * L))).toBe(true);
    expect(can((s) => void (s.racers[0].progress = 2.55 * L))).toBe(false);
    expect(can((s) => void s.inner.revolution.draw(s.racers[6], 6))).toBe(true); // le 7e n'a pas encore pris de boîte
    expect(can((s) => (s.inner.rare.box(6, 900), s.inner.revolution.draw(s.racers[6], 6)))).toBe(false);
    expect(can(() => {}, 4)).toBe(true);
    expect(can(() => {}, 3)).toBe(false);
    expect(can((s) => void (s.ctx.noGamble = true))).toBe(false);
    expect(can((s) => void (s.ctx.arena = true))).toBe(false);
    expect(can((s) => void Object.assign(s.track, { allowedItems: ['bouclier', 'coalition'] }))).toBe(false);
    expect(can((s) => void (s.racers[7].isPlayer = false), 8, '50cc')).toBe(false);
    expect(can((s) => void (s.racers[7].isPlayer = true), 8, '50cc')).toBe(true);
    expect(can((s) => s.inner.rare.box(7, 1099))).toBe(false);
    expect(can((s) => s.inner.rare.box(7, 1100))).toBe(true);
  });

  it('en main à moins d’un quart de tour de l’arrivée du premier : elle devient un Coalition Boost', () => {
    const s = setup(8);
    s.racers[7].item = 'revolution';
    s.racers[0].progress = 2.7 * s.track.length;
    s.step(DT);
    expect(s.racers[7].item).toBe('revolution');
    s.racers[0].progress = 2.76 * s.track.length;
    s.use(7, 'revolution');
    expect(s.caged()).toEqual([]);
    expect(s.events.some((e) => e.power === 'coalition')).toBe(true);
    expect(s.events.some((e) => e.power === 'revolution')).toBe(false);
  });
});

describe('Révolution — cibles', () => {
  it('le tiers arrondi : 3 sur 8, 4 sur 12 ; annonce de 1,2 s, puis 3 s de cage pour tous en même temps', () => {
    expect([4, 6, 8, 10, 12].map(revolutionPlaces)).toEqual([1, 2, 3, 3, 4]);
    for (const [n, want] of [[8, [0, 1, 2]], [12, [0, 1, 2, 3]]] as const) {
      const s = setup(n);
      s.step(3);
      s.use(n - 1);
      expect(s.events.find((e) => e.type === 'itemUse')).toMatchObject({ power: 'revolution', count: want.length });
      expect(s.events.filter((e) => e.type === 'cage' && e.count === 2).map((e) => [e.racerId, e.targetId])).toEqual(want.map((i) => [i, n - 1]));
      s.step(1.1);
      expect(s.caged()).toEqual([]);
      for (const i of want) {
        expect(s.code(i)).toBe(SUITCASE_WARN);
        expect(s.karts[i].speed).toBeGreaterThan(20);
      }
      s.step(0.1);
      expect(s.caged()).toEqual(want);
      const t = s.karts.map(() => 0);
      s.step(3.5, () => s.karts.forEach((k, i) => (t[i] += k.cageTime > 0 ? DT : 0)));
      want.forEach((i) => expect(Math.abs(t[i] - 3)).toBeLessThan(0.05));
      expect(s.caged()).toEqual([]);
      // Aucune charge de pouvoir ni coup compté pour le lanceur.
      expect(s.events.some((e) => e.type === 'hit')).toBe(false);
    }
  });

  it('lanceur 2e : épargné, non remplacé ; kart arrivé, déjà en cage ou sorti depuis moins de 20 s : ignoré', () => {
    const s = setup(8);
    s.use(1);
    s.step(1.4);
    expect(s.caged()).toEqual([0, 2]);
    s.step(5);
    s.use(7);
    s.step(1.4);
    expect(s.caged()).toEqual([1]); // 0 et 2 sortent de cage
    const f = setup(8);
    f.racers[0].finished = true;
    f.inner.suitcase.cage(1, 5, 0);
    f.step(0.1);
    f.use(7);
    f.step(1.4);
    expect(f.karts.map((k) => k.cageCount)).toEqual([0, 1, 1, 0, 0, 0, 0, 0]);
  });

  it('fusée, étoile, Remaniement : épargnés ; plus personne : appui refusé, objet gardé', () => {
    const s = setup(8);
    s.karts[0].startStar(6);
    s.karts[1].startRocket();
    s.use(2, 'remaniement');
    s.use(7);
    expect(s.racers[7].item).toBe('revolution');
    expect(s.events.some((e) => e.type === 'boost' && e.label === I.REVOLUTION_REFUSED)).toBe(true);
    s.step(1.4);
    expect(s.caged()).toEqual([]);
  });

  it('bouclier et Langue de Bois : consommés, pas de cage, compte juste', () => {
    const s = setup(8);
    s.use(0, 'bouclier');
    s.use(1, 'langueDeBois');
    s.use(7);
    expect(s.racers[0].shieldTime).toBe(0);
    expect(s.events.filter((e) => e.type === 'shieldBlock').map((e) => [e.racerId, e.targetId])).toEqual([[0, 7], [1, 7]]);
    expect(s.events.find((e) => e.type === 'itemUse' && e.power === 'revolution')?.count).toBe(1);
    s.step(1.4);
    expect(s.caged()).toEqual([2]);
  });

  it('protection prise pendant l’annonce : elle l’arrête tout de suite', () => {
    const s = setup(8);
    s.use(7);
    s.step(0.6);
    s.use(0, 'bouclier');
    s.use(1, 'etoile');
    s.use(2, 'fusee');
    s.step(DT);
    expect([0, 1, 2].map(s.code)).toEqual([SUITCASE_NONE, SUITCASE_NONE, SUITCASE_NONE]);
    expect(s.racers[0].shieldTime).toBe(0);
    s.step(8);
    expect(s.karts.every((k) => k.cageCount === 0)).toBe(true);
  });

  it('Coalitions : seuls les adversaires du premier tiers ; que des alliés devant : refusé', () => {
    const g: TeamId = 'gauche';
    const d: TeamId = 'droite';
    const s = setup(8, { teams: [g, d, g, d, g, d, g, d] });
    s.use(7);
    s.step(1.4);
    expect(s.caged()).toEqual([0, 2]);
    const a = setup(8, { teams: [g, g, g, d, d, d, d, g] });
    a.use(7);
    expect(a.racers[7].item).toBe('revolution');
    a.step(1.4);
    expect(a.caged()).toEqual([]);
  });

  it('jamais deux cages de suite : la Valise qui suit gagne à coup sûr, une Valise en cours protège', () => {
    const s = setup(8);
    s.inner.suitcase.open(0);
    s.use(7);
    s.step(1.4);
    expect(s.karts[1].cageTime).toBeGreaterThan(0);
    expect(s.events.some((e) => e.type === 'cage' && e.count === 2 && e.racerId === 0)).toBe(false);
    s.step(4);
    s.racers[1].item = 'valise';
    s.step(DT);
    expect(getHazards(s.track)!.suitcaseSure![1]).toBe(true);
  });
});

describe('Révolution — sortie sans gêne', () => {
  for (const same of [true, false]) {
    it(`12 karts, les quatre premiers ${same ? 'au même endroit' : 'à un mètre'} : reposés côte à côte, sans choc`, () => {
      const s = setup(12);
      for (let i = 0; i < 4; i++) s.karts[i].reset(new Vector3(same ? 0 : i - 2, 0, 200 + (same ? 0 : i * 0.3)), 0);
      s.use(11);
      s.step(1.2 + 2.95);
      const four = s.karts.slice(0, 4);
      expect(s.caged()).toEqual([0, 1, 2, 3]);
      let min = Infinity;
      for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) min = Math.min(min, four[i].position.distanceTo(four[j].position));
      expect(min).toBeGreaterThan(2 * T.KART_COLLISION_RADIUS);
      expect(min).toBeGreaterThan(T.CAGE_EXIT_GAP - 0.1);
      for (const k of four) expect(Math.abs(k.position.x)).toBeLessThanOrEqual(s.track.roadHalfWidth - T.CAGE_EDGE_MARGIN + 0.1);
      const x = four.map((k) => k.position.x);
      let slow = Infinity;
      s.step(3, () => {
        resolveKartCollisions(s.karts);
        for (const k of four) if (k.cageTime <= 0) slow = Math.min(slow, k.speed);
      });
      expect(slow).toBeGreaterThan(8);
      four.forEach((k, i) => expect(k.position.x).toBeCloseTo(x[i], 1));
    });
  }
});

describe('Révolution — textes', () => {
  it('jamais le mot « prison », dans aucune langue ; textes courts', () => {
    for (const d of [fr, en, de] as unknown as Record<string, string>[]) {
      for (const [k, v] of Object.entries(d)) if (/revol|rev(Warn|Why|By|Other|None)|cage|valise|nobody/i.test(k)) expect(v, k).not.toMatch(/prison|gefängnis|jail|knast/i);
      expect(d['hud.revWarn'].length).toBeLessThan(30);
      expect(d['item.revolution.fx'].length).toBeLessThan(120);
    }
  });
});

describe('Révolution — courses de bots', () => {
  for (const mode of ['simple', 'teams', 'relais', 'douze'] as const) {
    it(`${mode} : les bots la lancent, tous les visés repartent`, () => {
      const seen = { use: 0, warn: 0, cage: 0, out: 0 };
      const rm: RaceManager = new RaceManager(
        new Scene(),
        TRACK_REGISTRY.find((e) => e.meta.id === 'berlin')!.create!(),
        {
          playerCharacterId: 'philippe', difficulty: '150cc', demo: true, seed: 5, skipCountdown: true,
          ...(mode === 'teams' ? { teams: ['auto' as const] } : mode === 'relais' ? { relais: { partnerId: 'attal' } } : mode === 'douze' ? { bots: 11 } : {}),
        },
        { createBotBrain, createItemSystem },
      );
      for (let i = 0; i < 75 / DT; i++) {
        // Une Révolution au dernier toutes les 25 s ; pas de Valise, pour ne compter que ces cages.
        if (i % 3000 === 1200) rm.racers.find((r) => r.rank === rm.racers.length)!.item = 'revolution';
        for (const r of rm.racers) if (r.item === 'valise') r.item = null;
        rm.step(DT, rm.player.input);
        rm.drainEvents((e) => {
          if (e.type === 'itemUse' && e.power === 'revolution') seen.use++;
          if (e.type === 'cage') seen[e.count === 2 ? 'warn' : e.count ? 'cage' : 'out']++;
        });
      }
      expect(seen.use).toBe(3);
      expect(seen.warn).toBeGreaterThanOrEqual(mode === 'teams' ? 3 : 6);
      expect(seen.cage).toBeGreaterThan(seen.warn / 2);
      expect(seen.cage).toBeLessThanOrEqual(seen.warn);
      const from = rm.racers.map((r) => r.progress);
      for (let i = 0; i < 12 / DT; i++) rm.step(DT, rm.player.input);
      rm.racers.forEach((r, i) => expect(r.finished || r.progress > from[i] + 60, `${mode} kart ${i}`).toBe(true));
    });
  }
});
