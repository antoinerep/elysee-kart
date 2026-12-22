/**
 * v0.7 (agent-ai-gameplay) — Objets : tirage par rang + écart au leader, 6 nouveaux objets, bots, pictogrammes.
 */
import { describe, expect, it } from 'vitest';
import type { ItemKind, RacerState } from '../../src/core/types';
import { createItemSystem } from '../../src/items/ItemSystem';
import { itemWeights, rollItem } from '../../src/items/roulette';
import * as I from '../../src/items/itemTuning';
import { FIXED_DT } from '../../src/physics/tuning';
import { createBotBrain } from '../../src/ai/BotDriver';
import { ITEM_POWERS } from '../../src/ui/powers';
import { ITEM_FAMILY, ITEM_ICON_KINDS, itemIconSvg } from '../../src/ui/itemIcons';
import { ITEM_CODES } from '../../src/net/protocol';
import { FakeKart, makeContext, makeRacer, straightTrack } from './aiHelpers';

const DT = FIXED_DT;
const NEW_ITEMS: ItemKind[] = ['langueDeBois', 'promesse', 'tripleSondage', 'referendum', 'greve', 'remaniement'];

/** Karts alignés sur une ligne droite : racer i à z = 100 + 10 i, rang = 8 − i (le plus loin devant est 1er). */
function setup(n: number) {
  const track = straightTrack();
  const karts: FakeKart[] = [];
  const racers: RacerState[] = [];
  for (let i = 0; i < n; i++) {
    const k = new FakeKart().place(0, 100 + i * 10, 0, 0);
    karts.push(k);
    const r = makeRacer(i, k, 'attal');
    r.rank = n - i;
    r.progress = 100 + i * 10;
    racers.push(r);
  }
  const ctx = makeContext(track, racers, '100cc');
  ctx.raceTime = 60;
  const sys = createItemSystem(ctx, { seed: 7 });
  return { track, karts, racers, ctx, sys };
}

function run(sys: ReturnType<typeof createItemSystem>, ctx: ReturnType<typeof makeContext>, karts: FakeKart[], seconds: number) {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    for (const k of karts) k.step(DT);
    sys.update(DT, ctx);
    ctx.raceTime += DT;
  }
}

function press(sys: ReturnType<typeof createItemSystem>, ctx: ReturnType<typeof makeContext>, karts: FakeKart[], r: RacerState): void {
  r.input.useItem = true;
  run(sys, ctx, karts, DT);
  r.input.useItem = false;
  run(sys, ctx, karts, DT);
}

function share(rank: number, gap: number, set: readonly ItemKind[]): number {
  const w: number[] = [];
  const total = itemWeights(rank, 100, false, w, gap, 8);
  let s = 0;
  I.ITEM_ORDER.forEach((k, i) => {
    if (set.includes(k)) s += w[i];
  });
  return s / total;
}

describe('Tirage v0.7 — rang et écart au leader (§5.2)', () => {
  it('table : 8 lignes de 100 %, une colonne par objet', () => {
    expect(I.ITEM_WEIGHTS_BY_RANK).toHaveLength(8);
    for (const row of I.ITEM_WEIGHTS_BY_RANK) {
      expect(row).toHaveLength(I.ITEM_ORDER.length);
      expect(row.reduce((a, b) => a + b, 0)).toBe(100);
    }
    expect(new Set(I.ITEM_ORDER).size).toBe(14);
  });

  it('le 1er n’a jamais d’objet de rattrapage ni d’objet fort, quel que soit l’écart', () => {
    for (const gap of [0, 3, 10, 30]) {
      expect(share(1, gap, I.CATCHUP_ITEMS)).toBe(0);
      expect(share(1, gap, I.STRONG_ITEMS)).toBe(0);
      for (let i = 0; i < 2000; i++) expect(I.CATCHUP_ITEMS).not.toContain(rollItem(1, 100, false, i / 2000, gap));
    }
  });

  it('le 8e a ≥ 60 % d’objets forts ; dès le 5e les forts sont majoritaires', () => {
    expect(share(8, 0, I.STRONG_ITEMS)).toBeGreaterThanOrEqual(0.6);
    expect(share(5, 0, I.STRONG_ITEMS)).toBeGreaterThan(0.5);
    expect(share(6, 0, I.STRONG_ITEMS)).toBeGreaterThan(0.5);
  });

  it('l’écart compte : 3e loin derrière ≈ objets de queue ; 7e–8e à > 6 s : rattrapage dopé', () => {
    expect(share(3, 7, I.STRONG_ITEMS)).toBeGreaterThan(share(3, 0, I.STRONG_ITEMS) + 0.25);
    expect(share(8, 8, I.CATCHUP_ITEMS)).toBeGreaterThan(share(8, 0, I.CATCHUP_ITEMS) + 0.08);
    expect(share(8, 8, I.CATCHUP_ITEMS)).toBeGreaterThan(0.65);
    expect(share(7, 8, I.CATCHUP_ITEMS)).toBeGreaterThan(0.5);
  });

  it('le 2e n’a jamais de Référendum ; la Censure attend 30 s', () => {
    const w: number[] = [];
    itemWeights(2, 100, false, w, 20, 8);
    expect(w[I.ITEM_ORDER.indexOf('referendum')]).toBe(0);
    itemWeights(8, 10, false, w, 20, 8);
    expect(w[I.ITEM_ORDER.indexOf('censure')]).toBe(0);
  });

  it('moins de 8 karts : le dernier tire comme un 8e', () => {
    const a: number[] = [];
    const b: number[] = [];
    itemWeights(4, 100, false, a, 0, 4);
    itemWeights(8, 100, false, b, 0, 8);
    expect(a).toEqual(b);
  });

  it('ItemSystem : la roulette utilise l’écart réel (dernier très loin ⇒ jamais d’objet faible du 1er seul)', () => {
    const { karts, racers, ctx, sys } = setup(8);
    racers[0].progress = -400; // 8e, ~20 s derrière
    const got: ItemKind[] = [];
    const r0: RacerState = racers[0];
    for (let i = 0; i < 40; i++) {
      r0.item = null;
      r0.rouletteTime = 0.01;
      run(sys, ctx, karts, 0.02);
      const k: ItemKind | null = racers[0].item;
      if (k) got.push(k);
    }
    expect(got).toHaveLength(40);
    const strong = got.filter((k) => I.STRONG_ITEMS.includes(k)).length;
    expect(strong / got.length).toBeGreaterThan(0.75);
  });
});

describe('Nouveaux objets v0.7 — effets et durées', () => {
  it('Langue de Bois : renvoie le sondage à son lanceur', () => {
    const { karts, racers, ctx, sys } = setup(2);
    racers[1].item = 'langueDeBois';
    press(sys, ctx, karts, racers[1]);
    racers[0].item = 'sondageExpress';
    press(sys, ctx, karts, racers[0]);
    run(sys, ctx, karts, 2);
    expect(karts[1].log.some((l) => l.startsWith('spinout'))).toBe(false);
    expect(ctx.events.some((e) => e.type === 'shieldBlock' && e.racerId === 1 && e.power === 'langueDeBois')).toBe(true);
    expect(karts[0].log.some((l) => l.startsWith('spinout'))).toBe(true);
  });

  it('Langue de Bois : expire après 8 s', () => {
    const { karts, racers, ctx, sys } = setup(2);
    racers[1].item = 'langueDeBois';
    press(sys, ctx, karts, racers[1]);
    run(sys, ctx, karts, I.LDB_TIME + 0.1);
    racers[0].item = 'sondageExpress';
    press(sys, ctx, karts, racers[0]);
    run(sys, ctx, karts, 1);
    expect(karts[1].log).toContain(`spinout:${I.PROJECTILE_SPIN_TIME.toFixed(2)}:${I.PROJECTILE_SPEED_MULT}`);
  });

  it('Promesse de Campagne : fausse boîte derrière ; le suiveur glisse 1,0 s ×0,45', () => {
    const { karts, racers, ctx, sys } = setup(2);
    karts[1].velocity.set(0, 0, 0);
    racers[1].item = 'promesse';
    press(sys, ctx, karts, racers[1]);
    // Le kart 0 (10 m derrière) roule vers la boîte.
    karts[0].velocity.set(0, 0, 10);
    run(sys, ctx, karts, 1.5);
    expect(karts[0].log).toContain(`slip:${I.PROMESSE_SLIP_TIME.toFixed(2)}:${I.PROMESSE_SPEED_MULT}`);
    const hit = ctx.events.find((e) => e.type === 'hit' && e.targetId === 0);
    expect(hit?.power).toBe('promesse');
    expect(hit?.effect).toEqual({ kind: 'slip', duration: I.PROMESSE_SLIP_TIME, mult: I.PROMESSE_SPEED_MULT });
  });

  it('Triple Sondage : orbite de 3, puis 3 tirs ; l’orbite bloque un tir entrant', () => {
    const { karts, racers, ctx, sys } = setup(3);
    const me = racers[0];
    me.item = 'tripleSondage';
    press(sys, ctx, karts, me);
    expect(me.item).toBe('tripleSondage');
    // Un tir arrive de derrière ? On vérifie plutôt le blocage par un sondage du kart devant renvoyé vers nous.
    run(sys, ctx, karts, I.TRIPLE_FIRE_GAP);
    press(sys, ctx, karts, me);
    expect(me.item).toBe('tripleSondage');
    run(sys, ctx, karts, I.TRIPLE_FIRE_GAP);
    press(sys, ctx, karts, me);
    run(sys, ctx, karts, I.TRIPLE_FIRE_GAP);
    press(sys, ctx, karts, me);
    expect(me.item).toBeNull();
    const uses = ctx.events.filter((e) => e.type === 'itemUse' && e.racerId === 0 && e.power === 'tripleSondage');
    expect(uses).toHaveLength(4);
    run(sys, ctx, karts, 3);
    expect(ctx.events.some((e) => e.type === 'hit' && e.racerId === 0 && e.power === 'tripleSondage')).toBe(true);
  });

  it('Triple Sondage en orbite : absorbe un projectile', () => {
    const { karts, racers, ctx, sys } = setup(2);
    racers[1].item = 'tripleSondage';
    press(sys, ctx, karts, racers[1]);
    racers[0].item = 'sondageExpress';
    press(sys, ctx, karts, racers[0]);
    run(sys, ctx, karts, 1.5);
    expect(karts[1].log.some((l) => l.startsWith('spinout'))).toBe(false);
    expect(ctx.events.some((e) => e.type === 'shieldBlock' && e.racerId === 1 && e.power === 'tripleSondage')).toBe(true);
    expect(racers[1].item).toBe('tripleSondage');
  });

  it('Référendum : ralentit le 1er et le 2e (×0,65, 1,4 s), pas les autres', () => {
    const { karts, racers, ctx, sys } = setup(5);
    racers[0].item = 'referendum'; // 5e
    press(sys, ctx, karts, racers[0]);
    const slow = `slow:${I.REFERENDUM_SLOW_TIME.toFixed(2)}:${I.REFERENDUM_VMAX_MULT}`;
    expect(karts[4].log).toContain(slow); // 1er
    expect(karts[3].log).toContain(slow); // 2e
    expect(karts[2].log).not.toContain(slow);
    expect(karts[1].log).not.toContain(slow);
    expect(ctx.events.filter((e) => e.type === 'hit' && e.power === 'referendum')).toHaveLength(2);
  });

  it('Grève Générale : tous les karts devant ralentissent (×0,7, 1,5 s) ; un bouclier pare', () => {
    const { karts, racers, ctx, sys } = setup(5);
    racers[3].shieldTime = 5;
    racers[2].item = 'greve'; // 3e : karts 3 et 4 devant, 0 et 1 derrière
    press(sys, ctx, karts, racers[2]);
    const slow = `slow:${I.GREVE_SLOW_TIME.toFixed(2)}:${I.GREVE_VMAX_MULT}`;
    expect(karts[4].log).toContain(slow);
    expect(karts[3].log).not.toContain(slow);
    expect(racers[3].shieldTime).toBe(0);
    expect(karts[1].log).not.toContain(slow);
    expect(karts[0].log).not.toContain(slow);
    const hit = ctx.events.find((e) => e.type === 'hit' && e.power === 'greve');
    expect(hit?.effect).toEqual({ kind: 'slow', duration: I.GREVE_SLOW_TIME, mult: I.GREVE_VMAX_MULT });
  });

  it('Remaniement : méga-boost (plus long en queue), intouchable, bouscule', () => {
    const { karts, racers, ctx, sys } = setup(3);
    racers[0].progress = -200; // 3e loin derrière ⇒ queue = 1
    racers[0].item = 'remaniement';
    press(sys, ctx, karts, racers[0]);
    const tail = 1;
    const t = I.REMANIEMENT_TIME * (1 + I.ITEM_TAIL_BOOST_TIME * tail);
    expect(karts[0].log).toContain(`boost:${t.toFixed(2)}:${I.REMANIEMENT_MULT + I.ITEM_TAIL_BOOST_MULT * tail}`);
    // Intouchable : un sondage tiré par le kart 1 (devant, demi-tour) est détruit.
    karts[1].yaw = Math.PI;
    racers[1].item = 'sondageExpress';
    press(sys, ctx, karts, racers[1]);
    run(sys, ctx, karts, 0.6);
    expect(karts[0].log.some((l) => l.startsWith('spinout'))).toBe(false);
    expect(ctx.events.some((e) => e.type === 'shieldBlock' && e.racerId === 0 && e.power === 'remaniement')).toBe(true);
    // Bousculade : on recolle le kart 2 au lanceur.
    karts[2].position.copy(karts[0].position).add({ x: 1, y: 0, z: 0 } as never);
    run(sys, ctx, karts, DT * 2);
    expect(karts[2].log).toContain(`slow:${I.REMANIEMENT_BUMP_TIME.toFixed(2)}:${I.REMANIEMENT_BUMP_MULT}`);
  });

  it('Coalition tirée en queue : boost plus long que tirée en tête', () => {
    const a = setup(8);
    a.racers[7].item = 'coalition'; // 1er (giveItem : position actuelle)
    press(a.sys, a.ctx, a.karts, a.racers[7]);
    const b = setup(8);
    b.racers[0].progress = -300;
    b.racers[0].item = 'coalition'; // 8e loin
    press(b.sys, b.ctx, b.karts, b.racers[0]);
    const dur = (log: string[]) => Number(log.find((l) => l.startsWith('boost'))!.split(':')[1]);
    expect(dur(b.karts[0].log)).toBeGreaterThan(dur(a.karts[7].log) * 1.2);
  });

  it('libellés, fiches « Pouvoirs », pictogrammes et codes réseau pour chaque objet', () => {
    for (const k of I.ITEM_ORDER) {
      expect(I.ITEM_LABELS[k].length).toBeGreaterThan(3);
      expect(ITEM_POWERS[k].effect.length).toBeGreaterThan(20);
      expect(ITEM_FAMILY[k]).toBeDefined();
      const svg = itemIconSvg(k, 48);
      expect(svg).toContain('<svg');
      expect(svg).not.toContain('<text');
      expect(ITEM_CODES).toContain(k);
    }
    expect([...ITEM_ICON_KINDS].sort()).toEqual([...I.ITEM_ORDER].sort());
  });
});

describe('Bots — savent utiliser les nouveaux objets', () => {
  for (const kind of NEW_ITEMS) {
    it(`${kind} : le bot finit par l’utiliser (dernier, loin)`, () => {
      const { karts, racers, ctx, sys } = setup(4);
      const bot = racers[0]; // 4e
      bot.isPlayer = false;
      racers[3].isPlayer = true;
      bot.item = kind;
      const brain = createBotBrain({ difficulty: 'elysee', lineOffset: 0, seed: 3, skill: 0.9 });
      let used = false;
      for (let i = 0; i < Math.round(25 / DT) && !used; i++) {
        brain.update(DT, bot, ctx);
        for (const k of karts) k.step(DT);
        sys.update(DT, ctx);
        ctx.raceTime += DT;
        used = ctx.events.some((e) => e.type === 'itemUse' && e.racerId === 0 && e.power === kind);
      }
      expect(used).toBe(true);
    });
  }
});
