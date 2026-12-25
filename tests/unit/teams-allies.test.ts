/**
 * Mode Coalitions (DESIGN §17.11, tests 5 à 7) : entre alliés. Un allié visé par n'importe quel objet ou pouvoir roule
 * EXACTEMENT comme si rien n'avait été lancé ; à la même place, un adversaire est touché.
 */
import { describe, expect, it } from 'vitest';
import type { GameEvent, ItemKind, KartInput, RacerState, TeamId } from '../../src/core/types';
import { createBotBrain } from '../../src/ai/BotDriver';
import { CHARACTERS } from '../../src/data/characters';
import { createItemSystem } from '../../src/items/ItemSystem';
import { getHazards } from '../../src/items/hazards';
import { COALITION_RADIUS, ITEM_ORDER } from '../../src/items/itemTuning';
import { courbeTarget } from '../../src/items/powers/hollande';
import { coucouTarget } from '../../src/items/powers/merz';
import { Kart } from '../../src/physics/Kart';
import { resolveKartCollisions } from '../../src/physics/collisions';
import { FIXED_DT as DT } from '../../src/physics/tuning';
import { makeContext, makeInput, makeRacer, straightTrack } from './aiHelpers';

const STATS = { speed: 3, acceleration: 3, handling: 3, weight: 3 };
interface Spec {
  side: number;
  z: number;
  v: number;
  team?: TeamId;
  sig?: string;
}

function world(specs: Spec[]) {
  const track = straightTrack();
  const karts = specs.map((s) => {
    const k = new Kart(track, { stats: STATS, difficulty: '100cc' });
    k.position.set(-s.side, 0, 500 + s.z);
    k.prevPosition.copy(k.position);
    k.yaw = k.prevYaw = 0;
    k.velocity.set(0, 0, s.v);
    k.speed = s.v;
    k.team = s.team;
    return k;
  });
  const racers: RacerState[] = karts.map((k, i) => ({ ...makeRacer(i, k, specs[i].sig ?? 'attal'), team: specs[i].team }));
  const ctx = makeContext(track, racers);
  ctx.raceTime = 60;
  const sys = createItemSystem(ctx, { seed: 1 });
  const inputs: KartInput[] = specs.map((s) => ({ ...makeInput(), throttle: s.v > 0 ? 1 : 0 }));
  const rank = (): void => {
    racers.forEach((r, i) => (r.progress = karts[i].position.z));
    [...racers].sort((a, b) => b.progress - a.progress).forEach((r, i) => (r.rank = i + 1));
  };
  rank();
  const tick = (): void => {
    karts.forEach((k, i) => k.step(DT, inputs[i]));
    rank();
    sys.update(DT, ctx);
    ctx.raceTime += DT;
  };
  const step = (seconds: number): void => {
    for (let n = Math.round(seconds / DT); n > 0; n--) tick();
  };
  const use = (id: number, what: string): void => {
    const r = racers[id];
    const item = (ITEM_ORDER as readonly string[]).includes(what);
    if (item) r.item = what as ItemKind;
    else {
      r.character = { ...r.character, signature: { ...r.character.signature, id: what } };
      r.signatureCharge = 1;
      r.signatureActiveTime = 0;
    }
    const key = item ? 'useItem' : 'useSignature';
    r.input[key] = false;
    sys.update(DT, ctx);
    r.input[key] = true;
    sys.update(DT, ctx);
    r.input[key] = false;
  };
  const on = (id: number): GameEvent[] =>
    ctx.events.filter((e) => (e.type === 'hit' && e.targetId === id) || (e.type === 'shieldBlock' && e.racerId === id));
  return { track, karts, racers, ctx, sys, step, use, on };
}

/** Places de la cible (kart 1) autour du tireur (kart 0, à 25 m/s) : devant, collée, à côté, derrière. */
const PLACES: Omit<Spec, 'team'>[] = [
  { side: 0, z: 9, v: 25 },
  { side: 0, z: 16, v: 8 },
  { side: 0.3, z: 35, v: 0 },
  { side: 0, z: 60, v: 12 },
  { side: 1.6, z: 1, v: 25 },
  { side: 0, z: -5, v: 25 },
  { side: 0, z: -14, v: 28 },
];
/**
 * Places rejouées avec une protection : devant, à l'arrêt loin devant, à côté, derrière. Les 7 places sont toutes
 * jouées sans protection ; le tri allié/adversaire se fait avant la protection, quelle que soit la distance.
 */
const GUARD_PLACES = [0, 2, 4, 5];
/** Révolution : une cage, pas un coup (`hit`) ; ses cibles sont dans revolution.test.ts. */
/** Ce qui ne vise personne, ou aide tout le monde (§17.4). Joly : ne coupe qu'un boost, et ici personne n'en a (cas à part plus bas). Le reste DOIT toucher un adversaire. */
const HARMLESS = ['coalition', 'valise', 'revolution', 'coupEtat', 'trahison', 'fusion', 'bouclier', 'langueDeBois', 'philippe', 'attal', 'sarkozy', 'washington', 'lisnard', 'hamon', 'macron', 'pecresse', 'poutou', 'royal', 'merkel', 'melenchon', 'tondelier', 'joly', 'besancenot', 'laguiller', 'cope', 'hue', 'taubira', 'durif', 'jmlepen', 'degaulle', 'chirac', 'giscard', 'mitterrand'];
const HELPS_ALL = ['lisnard', 'hamon'];
const PROTECTIONS = ['', 'bouclier', 'langueDeBois', 'tripleSondage', 'merkel', 'glucksmann', 'melenchon', 'royal', 'macron', 'pecresse', 'poutou'];
const EVERYTHING = [...ITEM_ORDER, ...CHARACTERS.map((c) => c.signature.id)];

const state = (k: Kart): number[] => [k.position.x, k.position.y, k.position.z, k.velocity.x, k.velocity.z, k.yaw, k.hitCount, k.slowTime, k.slipTime, k.spinoutTime, k.gripTime, k.boostTime];

function run(what: string | null, place: Omit<Spec, 'team'>, victim: TeamId, protection = '') {
  const w = world([
    { side: 0, z: 0, v: 25, team: 'gauche' },
    { ...place, team: victim },
  ]);
  if (protection) w.use(1, protection);
  // Même nombre de pas dans tous les cas. Triple Sondage : 1er appui = orbite, 2e = tir.
  const press = (on: boolean): void => {
    if (what && on) w.use(0, what);
    else for (let i = 0; i < 2; i++) w.sys.update(DT, w.ctx);
  };
  press(true);
  w.step(0.5);
  press(what === 'tripleSondage');
  const track: number[][] = [];
  for (let i = 0; i < 12; i++) {
    w.step(0.5);
    track.push(state(w.karts[1]));
  }
  return { ...w, trace: track, onTarget: w.on(1), dazzled: getHazards(w.track)!.dazzle![1] ?? 0 };
}

describe('5. chaque objet et chaque pouvoir', () => {
  const calm = new Map<string, number[][]>();
  const baseline = (i: number, p: string): number[][] => {
    const key = `${i}/${p}`;
    if (!calm.has(key)) calm.set(key, run(null, PLACES[i], 'gauche', p).trace);
    return calm.get(key)!;
  };

  for (const what of EVERYTHING) {
    it(`${what} : rien sur un allié${HARMLESS.includes(what) ? '' : ', effet normal sur un adversaire'}`, () => {
      let foeHits = 0;
      PLACES.forEach((place, i) => {
        const ally = run(what, place, 'gauche');
        expect(ally.onTarget, `place ${i}`).toEqual([]);
        // Coalition partagée (§17.5) : un allié à moins de 15 m reçoit un boost ; au-delà, rien.
        const helped = HELPS_ALL.includes(what) || (what === 'coalition' && Math.hypot(place.side, place.z) < COALITION_RADIUS);
        if (!helped) expect(ally.trace, `place ${i}`).toEqual(baseline(i, ''));
        foeHits += run(what, place, 'droite').onTarget.filter((e) => e.type === 'hit').length;
      });
      if (HARMLESS.includes(what)) expect(foeHits).toBe(0);
      // Un pouvoir ajouté depuis (nouveau pilote) et sans effet nuisible se déclare dans HARMLESS.
      else expect(foeHits).toBeGreaterThan(0);
    });
  }

  for (const p of PROTECTIONS.slice(1)) {
    it(`protection « ${p} » d’un allié : jamais consommée ni déclenchée`, () => {
      let blocked = 0;
      for (const what of EVERYTHING.filter((x) => !HARMLESS.includes(x))) {
        for (const i of GUARD_PLACES) {
          const ally = run(what, PLACES[i], 'gauche', p);
          expect(ally.onTarget, `${what}, place ${i}`).toEqual([]);
          expect(ally.trace, `${what}, place ${i}`).toEqual(baseline(i, p));
          // Un seul blocage suffit à montrer que la protection marche : inutile de relancer l'adversaire ensuite.
          if (!blocked) blocked += run(what, PLACES[i], 'droite', p).onTarget.filter((e) => e.type === 'shieldBlock').length;
        }
      }
      expect(blocked).toBeGreaterThan(0); // la même protection sert bien contre un adversaire
    }, 120_000);
  }

  it('tract, promesse et fauteuil : l’allié passe, l’objet reste, l’adversaire suivant le prend', () => {
    for (const what of ['tract', 'promesse', 'dupontaignan']) {
      const w = world([
        { side: 0, z: 0, v: 25, team: 'gauche' },
        { side: 0, z: -12, v: 25, team: 'gauche' },
        { side: 0, z: -40, v: 25, team: 'droite' },
      ]);
      w.use(0, what);
      w.step(4);
      expect(w.on(1), what).toEqual([]);
      expect(w.on(2).map((e) => e.type), what).toEqual(['hit']);
    }
  });

  it('Sondage Express : traverse l’allié et touche l’adversaire derrière lui', () => {
    const w = world([
      { side: 0, z: 0, v: 20, team: 'gauche' },
      { side: 0, z: 12, v: 20, team: 'gauche' },
      { side: 0, z: 24, v: 20, team: 'droite' },
    ]);
    w.use(0, 'sondageExpress');
    w.step(2);
    expect(w.on(1)).toEqual([]);
    expect(w.on(2)).toHaveLength(1);
  });

  it('tir renvoyé : il prend le camp de celui qui le renvoie', () => {
    const w = world([
      { side: 0, z: 0, v: 20, team: 'gauche' },
      { side: 0, z: 14, v: 20, team: 'droite' },
      { side: 0, z: 7, v: 20, team: 'droite' }, // allié du renvoyeur, sur le chemin du retour
    ]);
    w.racers[2].kart.position.x = 8; // hors de l'axe à l'aller
    w.use(1, 'merkel');
    w.use(0, 'sondageExpress');
    let moved = false;
    for (let i = 0; i < 240; i++) {
      w.step(DT);
      if (!moved && w.on(1).length) {
        moved = true;
        w.karts[2].position.x = 0;
      }
    }
    expect(w.on(1).map((e) => e.type)).toEqual(['shieldBlock']);
    expect(w.on(2)).toEqual([]);
    expect(w.on(0).map((e) => [e.type, e.racerId])).toEqual([['hit', 1]]);
  });

  it('Tirade : ne détruit que les objets posés par des adversaires', () => {
    for (const [team, left] of [['gauche', 1], ['droite', 0]] as const) {
      const w = world([
        { side: 0, z: 0, v: 0, team: 'gauche' },
        { side: 0, z: 9, v: 0, team },
      ]);
      w.use(1, 'tract');
      w.use(0, 'villepin');
      w.step(1);
      expect(getHazards(w.track)!.traps.filter((t) => t.active), team).toHaveLength(left);
    }
  });

  it('entre eux, tirs et pièges alliés s’annulent toujours', () => {
    const w = world([
      { side: 0, z: 0, v: 0, team: 'gauche' },
      { side: 0, z: 14, v: 0, team: 'gauche' },
    ]);
    w.use(1, 'tract');
    w.use(0, 'sondageExpress');
    w.step(1);
    expect(getHazards(w.track)!.traps.some((t) => t.active)).toBe(false);
    expect(getHazards(w.track)!.projectiles.some((p) => p.active)).toBe(false);
  });

  it('chez un invité (entités `remote`) : l’allié n’est pas touché non plus', () => {
    for (const [team, hit] of [['gauche', false], ['droite', true]] as const) {
      const w = world([
        { side: 0, z: 0, v: 0, team: 'gauche', sig: 'roussel' },
        { side: 0, z: -8, v: 0, team },
      ]);
      const list = (getHazards(w.track)!.powers ?? []) as unknown as { active: boolean; remote: boolean; x: number; z: number }[];
      w.use(0, 'roussel');
      for (const e of list) if (e.active) Object.assign(e, { remote: true, x: 0, z: 492 });
      w.step(2);
      expect(w.karts[1].slowTime > 0, team).toBe(hit);
    }
  });
});

describe('Sobriété et Sous la pédale entre alliés', () => {
  it('Sobriété : l’allié garde son boost et son bouclier ; l’adversaire est coupé', () => {
    for (const shield of [false, true]) {
      const w = world([
        { side: 0, z: 0, v: 20, team: 'gauche' },
        { side: 0, z: 12, v: 20, team: 'gauche' },
        { side: 3, z: 25, v: 20, team: 'droite' },
      ]);
      for (const i of [1, 2]) w.karts[i].applyBoost(3, 1.4, { ignoreOffroad: true });
      if (shield) w.racers[1].shieldTime = 5;
      w.use(0, 'joly');
      w.step(1.6);
      expect(w.on(1)).toEqual([]);
      expect(w.karts[1].boostMult).toBe(1.4);
      expect(w.karts[1].boostIgnoreOffroad).toBe(true);
      expect(w.racers[1].shieldTime > 0).toBe(shield);
      expect(w.on(2).map((e) => [e.type, e.effect?.kind])).toEqual([['hit', 'boostCut']]);
      expect(w.karts[2].boostTime).toBe(0);
      expect(w.karts[0].boostTime, 'un boost coupé : pas de repli').toBe(0);
    }
  });

  it('Sobriété : seulement des alliés devant ⇒ repli immédiat', () => {
    const w = world([
      { side: 0, z: 0, v: 20, team: 'gauche' },
      { side: 0, z: 12, v: 20, team: 'gauche' },
      { side: 0, z: -12, v: 20, team: 'droite' },
    ]);
    w.karts[1].applyBoost(3, 1.4);
    w.use(0, 'joly');
    expect(w.karts[0].boostMult).toBeCloseTo(1.3);
    expect(w.karts[0].boostTime).toBeCloseTo(0.8, 1);
    expect(w.karts[1].boostTime).toBeGreaterThan(2.9);
  });

  it('Sous la pédale : la durée suit sa place réelle, pas celle du camp ; rien pour les alliés', () => {
    const w = world([
      { side: 0, z: 0, v: 20, team: 'gauche' },
      { side: 0, z: 12, v: 20, team: 'gauche' },
      { side: 3, z: 25, v: 20, team: 'droite' },
    ]);
    w.use(0, 'tondelier');
    expect(w.karts[0].boostTime).toBeCloseTo(2.2, 1);
    expect(w.karts[1].boostTime + w.karts[2].boostTime).toBe(0);
  });
});

describe('6. cibles', () => {
  /** Du 1er au dernier : allié, allié, adversaire, adversaire, tireur, allié, adversaire. */
  const line = (): ReturnType<typeof world> =>
    world([
      { side: 0, z: 0, v: 20, team: 'gauche' },
      { side: 0, z: 40, v: 20, team: 'gauche' },
      { side: 0, z: 32, v: 20, team: 'gauche' },
      { side: 3, z: 24, v: 20, team: 'droite' },
      { side: 0, z: 16, v: 20, team: 'droite' },
      { side: 0, z: 5, v: 20, team: 'gauche' },
      { side: 0, z: -10, v: 20, team: 'droite' },
    ]);
  const targets = (w: ReturnType<typeof world>): number[] => getHazards(w.track)!.projectiles.filter((p) => p.active).map((p) => p.targetId);

  it('Téléguidé et Triple Sondage : premier adversaire devant, alliés sautés ; personne devant : aucune cible', () => {
    for (const what of ['sondageGuide', 'tripleSondage']) {
      const w = line();
      w.use(0, what);
      if (what === 'tripleSondage') {
        w.step(0.5);
        w.use(0, what);
      }
      expect(targets(w), what).toEqual([4]);
    }
    const lead = world([
      { side: 0, z: 0, v: 20, team: 'gauche' },
      { side: 5, z: 20, v: 20, team: 'gauche' },
      { side: 0, z: -20, v: 20, team: 'droite' },
    ]);
    lead.use(0, 'sondageGuide');
    expect(targets(lead)).toEqual([-1]);
    lead.step(3);
    expect(lead.on(1)).toEqual([]);
  });

  it('Censure : l’adversaire le mieux classé, suivi en vol, même derrière le lanceur ; alliés voisins épargnés', () => {
    const w = line();
    w.use(0, 'censure');
    expect(targets(w)).toEqual([3]);
    w.karts[4].position.z += 60; // dépasse tout le monde pendant le vol
    w.step(DT);
    expect(targets(w)).toEqual([4]);
    w.step(6);
    expect(w.on(1).concat(w.on(2), w.on(5))).toEqual([]);

    const behind = world([
      { side: 0, z: 0, v: 5, team: 'gauche' },
      { side: 2, z: -20, v: 5, team: 'gauche' },
      { side: 0, z: -20, v: 5, team: 'droite' },
    ]);
    behind.use(0, 'censure');
    behind.step(5);
    expect(behind.on(1)).toEqual([]);
    expect(behind.on(2).map((e) => e.power)).toEqual(['censure']);
  });

  it('Référendum : les deux adversaires les mieux classés, où qu’ils soient ; Grève : les seuls adversaires devant', () => {
    const w = line();
    w.use(0, 'referendum');
    expect(w.ctx.events.filter((e) => e.type === 'hit').map((e) => e.targetId).sort()).toEqual([3, 4]);
    const last = world([
      { side: 0, z: 0, v: 20, team: 'gauche' },
      { side: 0, z: -10, v: 20, team: 'droite' },
      { side: 0, z: -20, v: 20, team: 'gauche' },
      { side: 0, z: -30, v: 20, team: 'droite' },
      { side: 0, z: -40, v: 20, team: 'droite' },
    ]);
    last.use(0, 'referendum');
    expect(last.ctx.events.filter((e) => e.type === 'hit').map((e) => e.targetId).sort()).toEqual([1, 3]);
    const g = line();
    g.use(0, 'greve');
    expect(g.ctx.events.filter((e) => e.type === 'hit').map((e) => e.targetId).sort()).toEqual([3, 4]);
  });

  it('Ippon, Coucou, Courbe : l’adversaire le plus proche ; seulement des alliés : boost de repli', () => {
    const near = world([
      { side: 0, z: 0, v: 20, team: 'gauche' },
      { side: 0, z: 3, v: 20, team: 'gauche' },
      { side: 0, z: 5, v: 20, team: 'droite' },
    ]);
    expect(coucouTarget(near.ctx, near.racers[0])!.id).toBe(2);
    expect(courbeTarget(near.ctx, near.racers[0])!.id).toBe(2);
    near.use(0, 'riner');
    expect(near.ctx.events.filter((e) => e.type === 'hit').map((e) => e.targetId)).toEqual([2]);
    for (const sig of ['riner', 'merz', 'hollande']) {
      const w = world([
        { side: 0, z: 0, v: 20, team: 'gauche' },
        { side: 0, z: 4, v: 20, team: 'gauche' },
      ]);
      w.use(0, sig);
      let boosted = false;
      for (let i = 0; i < 240; i++) {
        w.step(DT);
        boosted ||= w.karts[0].boostTime > 0;
      }
      expect(boosted, sig).toBe(true);
      expect(w.on(1), sig).toEqual([]);
    }
  });

  it('Douane : du côté de l’adversaire poursuivant, pas de l’allié plus proche', () => {
    const w = world([
      { side: 0, z: 0, v: 20, team: 'gauche' },
      { side: 4, z: -10, v: 20, team: 'gauche' },
      { side: -4, z: -20, v: 20, team: 'droite' },
    ]);
    w.use(0, 'lepen');
    const t = getHazards(w.track)!.traps.find((x) => x.active && x.barrier)!;
    expect(t.freeLat).toBeGreaterThan(0); // passage libre à droite : la barrière est à gauche, devant l'adversaire
  });
});

describe('bots', () => {
  /** Bot (id 1) avec un objet, quelqu'un d'autre (id 0) devant : s'en sert-il en 10 s ? */
  const fires = (item: ItemKind, team: TeamId, human: boolean): boolean => {
    const w = world([
      { side: 0, z: 14, v: 20, team },
      { side: 0, z: 0, v: 20, team: 'gauche' },
    ]);
    w.racers[0].isPlayer = human;
    w.racers[1].isPlayer = false;
    w.racers[1].item = item;
    w.ctx.difficulty = 'elysee';
    const brain = createBotBrain({ difficulty: 'elysee', lineOffset: 0, seed: 4, skill: 0.9 });
    for (let i = 0; i < 480; i++) {
      brain.update(DT, w.racers[1], w.ctx);
      if (w.racers[1].input.useItem) return true;
      w.ctx.raceTime += DT;
    }
    return false;
  };
  it('Censure, Téléguidé et Sondage Express : contre un adversaire en tête, humain ou non ; jamais contre un allié', () => {
    for (const item of ['censure', 'sondageGuide', 'sondageExpress'] as const) {
      for (const human of [true, false]) {
        expect(fires(item, 'droite', human), `${item} adversaire`).toBe(true);
        expect(fires(item, 'gauche', human), `${item} allié`).toBe(false);
      }
    }
  });
  it('n’esquive pas le tract d’un allié, esquive celui d’un adversaire', () => {
    const steer = (team: TeamId): number => {
      const w = world([
        { side: 0.4, z: 26, v: 0, team },
        { side: 0, z: 0, v: 22, team: 'gauche' },
      ]);
      w.use(0, 'tract');
      w.karts[0].position.x = 12; // hors de la route : seul le tract reste devant le bot
      const brain = createBotBrain({ difficulty: 'elysee', lineOffset: 0, seed: 4, skill: 1 });
      let max = 0;
      for (let i = 0; i < 60; i++) {
        brain.update(DT, w.racers[1], w.ctx);
        w.karts[1].step(DT, w.racers[1].input);
        max = Math.max(max, Math.abs(w.karts[1].position.x));
      }
      return max;
    };
    expect(steer('droite')).toBeGreaterThan(steer('gauche') + 0.2);
  });
});

describe('7. chocs', () => {
  const crash = (a?: TeamId, b?: TeamId) => {
    const w = world([
      { side: 0, z: 0, v: 25, team: a },
      { side: 0.4, z: 1.2, v: 10, team: b },
    ]);
    const before = w.karts.map((k) => k.velocity.toArray());
    const contacts = resolveKartCollisions(w.karts);
    const dist = Math.hypot(w.karts[0].position.x - w.karts[1].position.x, w.karts[0].position.z - w.karts[1].position.z);
    return { before, after: w.karts.map((k) => k.velocity.toArray()), bumps: w.karts.map((k) => k.bumpCount), contacts, dist, again: resolveKartCollisions(w.karts) };
  };
  it('alliés : séparés, vitesses inchangées ; adversaires : comme sans équipes', () => {
    const ally = crash('gauche', 'gauche');
    expect(ally.contacts).toBe(1);
    expect(ally.after).toEqual(ally.before);
    expect(ally.bumps).toEqual([0, 0]);
    const foe = crash('gauche', 'droite');
    const plain = crash();
    expect(foe).toEqual(plain);
    expect(foe.after).not.toEqual(foe.before);
    expect(ally.dist).toBeCloseTo(plain.dist);
  });
});
