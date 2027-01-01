import { describe, expect, it } from 'vitest';
import { castOf, CHARACTERS } from '../../src/data/characters';
import { NEWS_AVOID, NEWS_FORBIDDEN, NEWS_LINES, SHORT_NAMES, SIGNATURE_LINES, SIG_NAME_HIDDEN } from '../../src/data/newsLines';
import { VERIFIED_QUOTES, VOICE_LINES, VOICE_PROFILES } from '../../src/data/voiceLines';
import { CoinSystem } from '../../src/coins/CoinSystem';
import type { KartInput, RacerState } from '../../src/core/types';
import { content as de } from '../../src/i18n/content/de';
import { content as en } from '../../src/i18n/content/en';
import { getHazards } from '../../src/items/hazards';
import { createItemSystem } from '../../src/items/ItemSystem';
import * as I from '../../src/items/itemTuning';
import type { PowerEntity } from '../../src/items/powers/types';
import { resolveKartCollisions } from '../../src/physics/collisions';
import { Kart } from '../../src/physics/Kart';
import { updateSlipstream } from '../../src/physics/slipstream';
import { COIN_MAX, COIN_SPEED_PER_COIN, FIXED_DT as DT } from '../../src/physics/tuning';
import { NewsDesk } from '../../src/ui/NewsTicker';
import { effectText } from '../../src/ui/powers';
import { makeContext, makeInput, makeRacer, straightTrack } from './aiHelpers';

type At = [number, number, number][];

/** Vrais karts sur une ligne droite : [côté droit (m), avance (m), vitesse (m/s)]. Le kart 0 a le pouvoir `sig`. */
function world(sig: string, at: [number, number, number][]) {
  const track = straightTrack();
  const karts = at.map(([side, z, v]) => {
    const k = new Kart(track, { stats: { speed: 3, acceleration: 3, handling: 3, weight: 3 }, difficulty: '100cc' });
    k.position.set(-side, 0, 500 + z);
    k.prevPosition.copy(k.position);
    k.yaw = k.prevYaw = 0;
    k.velocity.set(0, 0, v);
    k.speed = v;
    return k;
  });
  const racers: RacerState[] = karts.map((k, i) => makeRacer(i, k, i === 0 ? sig : 'attal'));
  const ctx = makeContext(track, racers);
  ctx.raceTime = 60;
  const sys = createItemSystem(ctx, { seed: 1 });
  const inputs: KartInput[] = at.map(([, , v]) => ({ ...makeInput(), throttle: v > 0 ? 1 : 0 }));
  const progress = (): void => racers.forEach((r, i) => (r.progress = karts[i].position.z));
  progress();
  const step = (seconds: number, each?: () => void): void => {
    for (let n = Math.round(seconds / DT); n > 0; n--) {
      karts.forEach((k, i) => k.step(DT, inputs[i]));
      resolveKartCollisions(karts);
      updateSlipstream(karts, DT, track.length);
      progress();
      sys.update(DT, ctx);
      ctx.raceTime += DT;
      each?.();
    }
  };
  const fire = (): void => {
    racers[0].signatureCharge = 1;
    racers[0].input.useSignature = true;
    sys.update(DT, ctx);
    racers[0].input.useSignature = false;
  };
  const entities = (): PowerEntity[] => (getHazards(track)!.powers as PowerEntity[]).filter((e) => e.active);
  const hits = () => ctx.events.filter((e) => e.type === 'hit');
  return { track, karts, racers, ctx, sys, inputs, step, fire, entities, hits };
}

/** Le monde de Trump avec de vraies pièces : `purses[i]` = pièces du kart i. */
function taxed(at: At, purses: number[]) {
  const w = world('trump', at);
  const coins = new CoinSystem(w.track, w.karts);
  const set = (): void => purses.forEach((n, i) => {
    coins.counts[i] = n;
    w.karts[i].coinSpeedMult = 1 + COIN_SPEED_PER_COIN * n;
    w.racers[i].coins = n;
  });
  set();
  w.ctx.payCoins = (from, to, n, silent) => coins.transfer(from, to, n, w.karts, silent ? undefined : w.ctx);
  return { ...w, coins };
}

const V = 20;
const slowed = (w: ReturnType<typeof world>): number[] => w.karts.map((k, i) => (k.slowTime > 0 ? i : -1)).filter((i) => i >= 0);

describe('Droits de douane (Trump)', () => {
  it('2 pièces par rival à moins de 18 m, devant ou derrière ; plus loin, rien', () => {
    const w = taxed([[0, 0, V], [3, 12, V], [-3, -14, V], [0, 20, V]], [1, 5, 1, 5]);
    w.fire();
    expect(w.coins.counts).toEqual([4, 3, 0, 5]);
    expect(slowed(w)).toEqual([]);
    expect(w.hits().map((e) => [e.targetId, effectText(e.effect!)])).toEqual([[1, '−2 pièces'], [2, '−1 pièce']]);
    expect(w.karts[0].coinSpeedMult).toBeCloseTo(1 + COIN_SPEED_PER_COIN * 4);
    expect(w.karts[1].coinSpeedMult).toBeCloseTo(1 + COIN_SPEED_PER_COIN * 3);
    expect(w.ctx.events.filter((e) => e.type === 'coinLoss').map((e) => [e.racerId, e.count])).toEqual([[1, 2], [2, 1]]);
    expect(w.karts[0].boostTime).toBeGreaterThan(I.SIG_TARIFF_BOOST_TIME - 0.05); // boost dans tous les cas
  });

  it('4 pièces au plus, les plus proches d’abord ; la caisse pleine laisse passer qui a des pièces, pas qui n’en a pas', () => {
    const w = taxed([[0, 0, V], [4, 15, V], [3, 6, V], [-3, 9, V], [-4, -16, V]], [0, 6, 6, 6, 0]);
    w.fire();
    expect(w.coins.counts).toEqual([4, 6, 4, 4, 0]);
    expect(slowed(w)).toEqual([4]);
  });

  it('jamais négatif ni au-delà du plafond, total conservé sinon', () => {
    for (let mine = 0; mine <= COIN_MAX; mine++)
      for (let a = 0; a <= 3; a++)
        for (let b = 0; b <= 3; b++) {
          const w = taxed([[0, 0, V], [3, 8, V], [-3, -8, V]], [mine, a, b]);
          w.fire();
          const paid = Math.min(2, a) + Math.min(2, b);
          expect(w.coins.counts).toEqual([Math.min(COIN_MAX, mine + paid), Math.max(0, a - 2), Math.max(0, b - 2)]);
        }
  });

  it('sans pièce : ×0,75 pendant 1 s ; jeu sans pièces : ralentissement seul', () => {
    for (const w of [taxed([[0, 0, V], [3, 10, V]], [0, 0]), world('trump', [[0, 0, V], [3, 10, V]])]) {
      w.fire();
      expect(w.karts[1].slowMult).toBe(I.SIG_TARIFF_SLOW_MULT);
      w.step(0.9);
      expect(w.karts[1].slowTime).toBeGreaterThan(0);
      w.step(0.2);
      expect(w.karts[1].slowTime).toBe(0);
    }
  });

  it('rival en boost épargné, bouclier consommé, allié ignoré', () => {
    const w = taxed([[0, 0, V], [3, 10, V], [-3, 10, V], [3, -10, V]], [0, 5, 5, 0]);
    w.karts[1].applyBoost(1, 1.3);
    w.racers[2].shieldTime = 5;
    w.racers[0].team = w.racers[3].team = 'droite';
    w.fire();
    expect(w.coins.counts).toEqual([0, 5, 5, 0]);
    expect(slowed(w)).toEqual([]);
    expect(w.racers[2].shieldTime).toBe(0);
    expect(w.hits()).toHaveLength(0);
  });

  it('personne à taxer (trop loin, ou en boost) : petit boost', () => {
    const w = taxed([[0, 0, V], [3, 40, V], [-3, 8, V]], [0, 5, 5]);
    w.karts[2].applyBoost(1, 1.3);
    w.fire();
    expect(w.karts[0].boostTime).toBeGreaterThan(I.SIG_TARIFF_BOOST_TIME - 0.05);
    expect(w.coins.counts).toEqual([0, 5, 5]);
  });

  it('invité en ligne : le paiement est rejoué une seule fois, sans événement ni coup', () => {
    const at: At = [[0, 0, V], [3, 10, V], [-3, -10, V]];
    const h = taxed(at, [1, 5, 0]);
    h.fire();
    const g = taxed(at, [1, 5, 0]);
    g.sys.applyRemote!(JSON.parse(JSON.stringify(h.ctx.events.find((e) => e.type === 'signature')!)), 0.05);
    g.step(0.5);
    expect(g.coins.counts).toEqual(h.coins.counts);
    expect(g.karts.map((k) => k.coinSpeedMult)).toEqual(h.karts.map((k) => k.coinSpeedMult));
    expect(g.ctx.events.filter((e) => ['coin', 'coinLoss', 'hit'].includes(e.type))).toHaveLength(0);
    expect(g.entities().length).toBeGreaterThan(0);
  });
});

describe('fiche et textes de Trump', () => {
  const c = CHARACTERS.find((x) => x.id === 'trump')!;
  const v = VOICE_LINES.trump;
  const spoken = [...v.signature, ...v.overtake, ...v.hit, ...v.win, ...v.hurt!, ...v.start!, ...Object.values(v.versus!)];

  it('invité, onglet Principaux, 4/3/2/3, voix anglaise', () => {
    expect([castOf(c), c.group, c.camp, c.stats.speed, c.stats.acceleration, c.stats.handling, c.stats.weight]).toEqual(['main', 'invite', 'sans-boussole', 4, 3, 2, 3]);
    expect(VOICE_PROFILES.trump.lang).toBe('en-US');
    expect(Object.keys(v.versus!).sort()).toEqual(['macron', 'merkel', 'washington']);
  });

  it('deux citations et pas une de plus ; blagues sans guillemets ; chaque réplique sous-titrée en trois langues', () => {
    const quotes = VERIFIED_QUOTES.filter((q) => q.speaker === 'trump').map((q) => q.quote);
    expect(quotes).toEqual(['I am a Tariff Man.', 'But to me the most beautiful word in the dictionary is tariff.']);
    expect(quotes).toContain(c.catchphrase);
    for (const l of spoken) {
      if (!quotes.includes(l)) expect(l + v.subtitles![l]).not.toMatch(/[«»"“”]/);
      expect(l.length).toBeLessThanOrEqual(90);
      const fr = v.subtitles![l];
      expect(fr, l).toBeTruthy();
      expect(de.subtitles[l], l).toBeTruthy();
      expect(de.subtitles[fr], fr).toBe(de.subtitles[l]);
      expect(en.subtitles[fr], fr).toBe(l);
    }
    for (const q of quotes) expect(spoken).toContain(q);
  });

  it('sujets exclus', () => {
    const all = [...spoken, ...Object.values(v.subtitles!), ...spoken.map((l) => de.subtitles[l]), c.status, c.signature.description, ...SIGNATURE_LINES.trump, ...en.signatureLines.trump, ...de.signatureLines.trump].join(' ').toLowerCase();
    expect(all).not.toMatch(/maga|great again|fired|fake|wall\b|\bmur\b|mauer|migra|border|frontière|grenze|guerre|\bwar\b|krieg|élection|election|\bwahl|procès|trial|court\b|juge|religi|santé|health|âge|\bold\b|wife|épouse|melania|tower|stole|rigged/);
  });

  it('bandeau d’info : pouvoir jamais nommé, dépêches gênantes écartées', () => {
    expect(SIG_NAME_HIDDEN).toContain('trump');
    for (const t of [SIGNATURE_LINES, en.signatureLines, de.signatureLines]) for (const l of t.trump) expect(l).not.toContain('{sig}');
    for (const l of SIGNATURE_LINES.trump) for (const w of NEWS_FORBIDDEN) expect(l.toLowerCase()).not.toContain(w);
    // Les positions écartées désignent les mêmes phrases dans les trois langues.
    for (const t of [NEWS_LINES, en.newsLines, de.newsLines]) for (const k of ['hit', 'record', 'finish', 'finishGuest'] as const) expect(t[k].length).toBe(NEWS_LINES[k].length);
    const avoid = NEWS_AVOID.trump;
    expect(avoid.record!.map((i) => NEWS_LINES.record[i]).join()).toContain('recomptage');
    const desk = new NewsDesk(7);
    const vars = { a: SHORT_NAMES.trump, b: 'Macron', zone: 'ici', city: 'à Paris', n: '1re place', d: '1,4', time: '58 s' };
    for (const kind of ['hit', 'record', 'finish', 'finishGuest'] as const)
      for (let i = 0; i < 60; i++) for (const x of [vars, { ...vars, a: 'Macron', b: SHORT_NAMES.trump }]) expect(desk.compose(kind, x)).not.toMatch(/recomptage|artillerie|attaque|concède|élection reste/);
  });
});
