/** Veste Retournée (agent-ai-gameplay ; règles : docs/objets-2.md §6 et §10.3 critères 1 à 4, 17 et 18, DESIGN §5.8). */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import type { GameEvent, ItemKind, TeamChoice } from '../../src/core/types';
import { RaceManager, type RaceOptions } from '../../src/core/RaceManager';
import { otherTeam, TEAM_IDS, teamScore, teamScoreAfter, turncoatBot } from '../../src/core/teams';
import { createBotBrain } from '../../src/ai/BotDriver';
import { createItemSystem } from '../../src/items/ItemSystem';
import type { RareLocks } from '../../src/items/rare';
import type { TurncoatSystem } from '../../src/items/trahison';
import * as I from '../../src/items/itemTuning';
import * as T from '../../src/physics/tuning';
import { resolveKartCollisions } from '../../src/physics/collisions';
import { fr } from '../../src/i18n/fr';
import { en } from '../../src/i18n/en';
import { de } from '../../src/i18n/de';
import { TRACK_REGISTRY } from '../../src/track/registry';

const DT = T.FIXED_DT;
type Inner = { turncoat: TurncoatSystem; rare: RareLocks };

function race(opts: Partial<RaceOptions> & { track?: string } = {}) {
  const { track = 'berlin', ...rest } = opts;
  const rm = new RaceManager(
    new Scene(),
    TRACK_REGISTRY.find((e) => e.meta.id === track)!.create!(),
    { playerCharacterId: 'philippe', difficulty: '150cc', demo: true, seed: 5, skipCountdown: true, teams: ['auto'] as TeamChoice[], ...rest },
    { createBotBrain, createItemSystem },
  );
  const inner = rm.items as unknown as Inner;
  const events: GameEvent[] = [];
  const drain = (): void => rm.drainEvents((e) => void events.push({ ...e }));
  const step = (seconds: number, each?: () => void): void => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      rm.step(DT, rm.player.input);
      drain();
      each?.();
    }
  };
  const use = (i: number, kind: ItemKind = 'trahison'): void => {
    rm.racers[i].item = kind;
    rm.racers[i].rouletteTime = 0;
    (rm.items as unknown as { useItem(r: unknown): void }).useItem(rm.racers[i]);
    drain();
  };
  /** Rangs imposés, dans l'ordre des ids. */
  const ranks = (list: readonly number[]): void => list.forEach((k, i) => void (rm.racers[i].rank = k));
  const far = (inner.rare as unknown as { far: boolean[] }).far;
  const sizes = (): number[] => TEAM_IDS.map((t) => rm.racers.filter((r) => r.team === t).length);
  const total = (): number => teamScore(rm.racers, 'gauche') + teamScore(rm.racers, 'droite');
  return { rm, inner, events, step, use, ranks, far, sizes, total };
}

/** Tirages réussis sur `n` pour le kart `i`, verrou « une par course » rouvert à chaque fois. */
function draws(w: ReturnType<typeof race>, i: number, n: number): number {
  let got = 0;
  w.far[i] = true;
  for (let k = 0; k < n; k++) {
    if (w.inner.turncoat.draw(w.rm.racers[i], i)) got++;
    w.inner.turncoat.drawn = false;
  }
  return got;
}

describe('Veste Retournée — tirage', () => {
  it('6 % par boîte pour un humain du 2e au 8e, jamais pour le 1er ni pour un bot (100 000 tirages par place)', () => {
    const w = race();
    w.rm.ctx.raceTime = 60;
    for (let rank = 1; rank <= 8; rank++) {
      w.ranks([rank, ...[1, 2, 3, 4, 5, 6, 7, 8].filter((k) => k !== rank)]);
      const got = draws(w, 0, 100_000);
      if (rank === 1) expect(got).toBe(0);
      else expect(Math.abs(got / 100_000 / T.TRAHISON_CHANCE - 1), `place ${rank}`).toBeLessThan(0.15);
    }
    for (let i = 1; i < 8; i++) expect(draws(w, i, 2000)).toBe(0);
  }, 60_000);

  it('jamais avant 30 s, ni dans le dernier tour du premier, ni deux fois par course, ni autour de la même rangée', () => {
    const w = race();
    w.ranks([5, 1, 2, 3, 4, 6, 7, 8]);
    w.rm.ctx.raceTime = T.TRAHISON_MIN_RACE_TIME - 0.1;
    expect(draws(w, 0, 2000)).toBe(0);
    w.rm.ctx.raceTime = T.TRAHISON_MIN_RACE_TIME;
    expect(draws(w, 0, 2000)).toBeGreaterThan(0);
    w.rm.racers[3].lap = w.rm.laps;
    expect(draws(w, 0, 2000)).toBe(0);
    w.rm.racers[3].lap = 1;
    w.inner.turncoat.drawn = false;
    let got = 0;
    for (let k = 0; k < 5000; k++) if (w.inner.turncoat.draw(w.rm.player, 0)) got++;
    expect(got).toBe(1);
    w.inner.turncoat.drawn = false;
    w.far[0] = false;
    for (let k = 0; k < 2000; k++) expect(w.inner.turncoat.draw(w.rm.player, 0)).toBe(false);
  });

  it('aucune hors Coalitions, ni sur un circuit à liste réduite, ni quand un bot remplace un absent', () => {
    const solo = race({ teams: undefined });
    solo.rm.ctx.raceTime = 60;
    solo.ranks([5, 1, 2, 3, 4, 6, 7, 8]);
    expect(draws(solo, 0, 2000)).toBe(0);
    const w = race();
    w.rm.ctx.raceTime = 60;
    w.ranks([5, 1, 2, 3, 4, 6, 7, 8]);
    (w.rm.ctx.track as { allowedItems?: readonly ItemKind[] }).allowedItems = ['tract', 'bouclier'];
    expect(draws(w, 0, 2000)).toBe(0);
    (w.rm.ctx.track as { allowedItems?: readonly ItemKind[] }).allowedItems = undefined;
    expect(draws(w, 0, 2000)).toBeGreaterThan(0);
    w.rm.withdraw(0);
    expect(draws(w, 0, 2000)).toBe(0);
    for (const e of TRACK_REGISTRY) {
      const allowed = e.meta.id === 'marches' ? e.create!().allowedItems : undefined;
      if (allowed) expect(allowed).not.toContain('trahison');
    }
  });

  it('dans la table, toujours 0 : le tirage est à part', () => {
    const col = I.ITEM_ORDER.indexOf('trahison');
    for (const row of I.ITEM_WEIGHTS_BY_RANK) expect(row[col]).toBe(0);
  });
});

describe('Veste Retournée — échange', () => {
  it('bot le plus proche au classement ; à égalité un « Sans boussole », puis le mieux classé ; jamais un arrivé', () => {
    const w = race();
    const [me, ...bots] = w.rm.racers;
    const foes = bots.filter((r) => r.team !== me.team);
    const friends = bots.filter((r) => r.team === me.team);
    const at = (rs: readonly { id: number }[], ks: readonly number[]): void => rs.forEach((r, i) => void (w.rm.racers[r.id].rank = ks[i]));
    const camp = (id: number, c?: 'gauche'): void => void (w.rm.racers[id].character = { ...w.rm.racers[id].character, camp: c });
    me.rank = 4;
    at(foes, [1, 3, 5, 8]);
    at(friends, [2, 6, 7]);
    for (const f of foes) camp(f.id, 'gauche');
    expect(turncoatBot(w.rm.racers, 0)).toBe(foes[1].id); // 3e et 5e à égalité : le mieux classé
    camp(foes[2].id);
    expect(turncoatBot(w.rm.racers, 0)).toBe(foes[2].id);
    foes[2].finished = true;
    expect(turncoatBot(w.rm.racers, 0)).toBe(foes[1].id);
    foes[1].finished = true;
    expect(turncoatBot(w.rm.racers, 0)).toBe(foes[0].id);
  });

  it('4 contre 4 et 39 points gardés, score annoncé exact, boost, événement complet, objet consommé', () => {
    const w = race();
    w.step(5);
    const me = w.rm.player;
    const from = me.team!;
    const bot = turncoatBot(w.rm.racers, 0);
    const after = TEAM_IDS.map((t) => teamScoreAfter(w.rm.racers, 0, bot, t));
    const before = w.rm.racers.map((r) => r.team);
    w.events.length = 0;
    w.use(0);
    expect(me.team).toBe(otherTeam(from));
    expect(w.rm.racers[bot].team).toBe(from);
    w.rm.racers.forEach((r, i) => {
      expect(w.rm.karts[i].team).toBe(r.team);
      if (i !== 0 && i !== bot) expect(r.team).toBe(before[i]);
    });
    expect(TEAM_IDS.map((t) => teamScore(w.rm.racers, t))).toEqual(after);
    expect(w.sizes()).toEqual([4, 4]);
    expect(w.total()).toBe(39);
    expect(me.item).toBeNull();
    expect(w.rm.karts[0].boostTime).toBeCloseTo(T.TRAHISON_BOOST_TIME, 1);
    expect(w.events.filter((e) => e.type === 'itemUse')).toMatchObject([{ racerId: 0, targetId: bot, team: me.team, power: 'trahison' }]);
    // « Nouveau scrutin » repart de là.
    expect(w.rm.startTeams).toEqual(before);
  });

  it('aucun autre humain ne change de camp ; sans bot en face, ni tirage ni usage, objet gardé', () => {
    // Quatre humains à gauche, quatre à droite : aucun bot.
    const eight = ['philippe', 'attal', 'macron', 'merkel', 'bardella', 'melenchon', 'royal', 'chirac'];
    const full = race({ fixedTeams: ['gauche', 'gauche', 'gauche', 'gauche', 'droite', 'droite', 'droite', 'droite'], teams: undefined, playerCharacterId: eight[0], coPlayerCharacterIds: eight.slice(1), opponentIds: [] });
    full.rm.ctx.raceTime = 60;
    full.ranks([5, 1, 2, 3, 4, 6, 7, 8]);
    expect(draws(full, 0, 2000)).toBe(0);
    full.use(0);
    expect(full.rm.player.item).toBe('trahison');
    expect(full.rm.player.team).toBe('gauche');
    expect(full.events.filter((e) => e.type === 'itemUse')).toEqual([]);
    expect(full.events.some((e) => e.type === 'boost' && e.label === I.TRAHISON_REFUSED)).toBe(true);

    // Deux humains : l'autre garde toujours son camp.
    const duo = race({ coPlayerCharacterIds: ['merkel'], teams: ['gauche', 'droite'] });
    duo.step(3);
    const other = duo.rm.racers[1].team;
    duo.use(0);
    expect(duo.rm.racers[1].team).toBe(other);
    expect(duo.rm.player.team).toBe(other);
    duo.use(0);
    expect(duo.rm.racers[1].team).toBe(other);
    expect(duo.sizes()).toEqual([4, 4]);
  });

  it('en main quand le premier entame son dernier tour : Coalition Boost ; une boîte la remplace', () => {
    const w = race();
    w.step(2);
    const me = w.rm.player;
    me.item = 'trahison';
    me.rouletteTime = 0;
    w.step(DT);
    expect(me.item).toBe('trahison');
    const leader = w.rm.racers.find((r) => r !== me)!;
    const lap = leader.lap;
    leader.lap = w.rm.laps;
    w.step(DT);
    expect(me.item).toBe('coalition');
    leader.lap = lap;
    me.item = 'trahison';
    const box = (w.rm.items as unknown as { boxes: { active: boolean; x: number; y: number; z: number }[] }).boxes.find((b) => b.active)!;
    w.rm.karts[0].position.set(box.x, box.y, box.z);
    w.rm.items.update(DT, w.rm.ctx);
    expect(me.item).toBeNull();
    expect(me.rouletteTime).toBeGreaterThan(0);
  });

  it('un bot ne l’utilise jamais, même en main', () => {
    const w = race();
    w.step(2);
    const bot = w.rm.racers[3];
    const team = bot.team;
    w.step(20, () => {
      bot.item = 'trahison';
      bot.rouletteTime = 0;
    });
    expect(bot.team).toBe(team);
    expect(w.events.some((e) => e.power === 'trahison')).toBe(false);
  });
});

describe('Veste Retournée — dès le pas suivant', () => {
  it('les objets visent les nouveaux adversaires, les chocs épargnent les nouveaux alliés', () => {
    const w = race();
    const me = w.rm.player;
    const foe = w.rm.racers.find((r) => r.id > 0 && r.team !== me.team)!;
    const friend = w.rm.racers.find((r) => r.id > 0 && r.team === me.team && r !== me)!;
    // Le bot échangé est un autre que `foe` : le kart 8e, juste derrière moi.
    const swapped = w.rm.racers.find((r) => r.id > 0 && r.team !== me.team && r !== foe)!;
    let k = 3;
    for (const r of w.rm.racers) r.rank = r === friend ? 1 : r === foe ? 2 : r === swapped ? 8 : r === me ? 7 : k++;
    const hits = (): number[] => w.events.filter((e) => e.type === 'hit' && e.racerId === 0).map((e) => e.targetId!);
    w.use(0, 'referendum');
    expect(hits()).toContain(foe.id);
    expect(hits()).not.toContain(friend.id);
    w.events.length = 0;
    w.use(0);
    expect(w.rm.racers[swapped.id].team).not.toBe(me.team);
    expect(foe.team).toBe(me.team);
    w.use(0, 'referendum');
    expect(hits()).toContain(friend.id);
    expect(hits()).not.toContain(foe.id);
    // Deux karts l'un dans l'autre : aucune poussée entre alliés, choc normal avec l'ancien.
    const bump = (id: number): number => {
      const a = w.rm.karts[0];
      const b = w.rm.karts[id];
      b.position.copy(a.position);
      b.position.x += 0.3;
      const v = b.velocity.clone();
      resolveKartCollisions([a, b]);
      return v.distanceTo(b.velocity);
    };
    expect(bump(foe.id)).toBe(0);
    expect(bump(friend.id)).toBeGreaterThan(0);
  });

  it('course complète avec échange : 4 contre 4 et 39 points à chaque pas, camps du moment à l’arrivée', () => {
    const w = race({ laps: 2 });
    w.step(25);
    w.use(0);
    const team = w.rm.player.team;
    for (let i = 0; i < 400 && w.rm.phase !== 'finished'; i++) {
      w.step(1);
      expect(w.sizes()).toEqual([4, 4]);
      expect(w.total()).toBe(39);
    }
    expect(w.rm.phase).toBe('finished');
    expect(w.rm.player.team).toBe(team);
  }, 120_000);
});

describe('Veste Retournée — textes', () => {
  it('trois langues, variables gardées, jamais « prison », longueurs tenables', () => {
    for (const d of [fr, en, de] as unknown as Record<string, string>[]) {
      const keys = Object.keys(d).filter((k) => /trahison|turncoat/i.test(k));
      expect(keys).toHaveLength(11);
      for (const k of keys) expect(d[k]).not.toMatch(/prison|gefängnis/i);
      expect(d['pw.turncoatMe']).toContain('{camp}');
      for (const k of ['pw.turncoatOld', 'pw.turncoatNew']) expect(d[k]).toMatch(/\{a\}.*\{bot\}/);
      expect(d['hud.turncoat']).toMatch(/‹ \{g\} – \{d\} ›/);
      expect(d['hud.turncoat'].length).toBeLessThanOrEqual(26);
      expect(d['pw.turncoatOld'].length).toBeLessThanOrEqual(85);
    }
  });
});
