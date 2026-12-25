/** Pouvoirs de src/items/powers : chaque pilote a le sien, chaque effet est celui annoncé, l'invité rejoue la même chose. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InstancedMesh, Scene } from 'three';
import type { GameEvent, KartInput, RacerState } from '../../src/core/types';
import { CHARACTERS, getCharacter } from '../../src/data/characters';
import { createItemSystem } from '../../src/items/ItemSystem';
import { getHazards } from '../../src/items/hazards';
import { BUILT_IN_POWERS, POWERS, hasDedicatedPower } from '../../src/items/powers';
import type { PowerEntity } from '../../src/items/powers/types';
import { POWER_TACTICS } from '../../src/ai/powerTactics';
import { createBotBrain } from '../../src/ai/BotDriver';
import { POWER_SOUNDS } from '../../src/audio/powerSfx';
import { CUSTOM_SIGNATURE_IDS, decodeCustomDriver, encodeCustomDriver, randomCustomDriver, registerCustomDrivers } from '../../src/custom';
import { ClientRaceDriver, HostRaceDriver, type NetLink } from '../../src/net/NetRace';
import { RaceManager } from '../../src/core/RaceManager';
import { createTestTrack } from '../../src/track/testTrack';
import { BattleRules } from '../../src/battle/BattleRules';
import { Kart } from '../../src/physics/Kart';
import { FIXED_DT as DT, NET_BOOST_CUT_GRACE } from '../../src/physics/tuning';
import { effectText, signaturePower } from '../../src/ui/powers';
import { ringTrack } from './helpers/ringTrack';
import { makeContext, makeInput, makeRacer, straightTrack } from './aiHelpers';

const NEW = ['bardella', 'lisnard', 'roussel', 'zemmour', 'villepin', 'arthaud', 'merz', 'hollande', 'poutou', 'boutin', 'lassalle', 'cheminade', 'washington', 'royal', 'sarkozy', 'bayrou', 'pecresse', 'hamon', 'dupontaignan', 'tondelier', 'joly', 'bove', 'besancenot', 'laguiller', 'cope', 'hue', 'taubira', 'durif', 'jmlepen', 'coluche', 'balladur', 'degaulle', 'chirac', 'giscard', 'mitterrand', 'trump'];
const STATS = { speed: 3, acceleration: 3, handling: 3, weight: 3 };

/** Vrais karts sur une ligne droite : `at` = [côté droit (m), avance (m), vitesse (m/s)] par kart ; le kart 0 a le pouvoir. */
function world(sig: string, at: [number, number, number][], opts: { arena?: boolean; out?: number[] } = {}) {
  const track = straightTrack();
  const karts = at.map(([side, z, v]) => {
    const k = new Kart(track, { stats: STATS, difficulty: '100cc' });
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
  if (opts.arena) ctx.arena = true;
  if (opts.out) ctx.isOut = (id) => opts.out!.includes(id);
  const sys = createItemSystem(ctx, { seed: 1 });
  const inputs: KartInput[] = at.map(([, , v]) => ({ ...makeInput(), throttle: v > 0 ? 1 : 0 }));
  const progress = (): void => racers.forEach((r, i) => (r.progress = karts[i].position.z));
  progress();
  const step = (seconds: number, each?: () => void): void => {
    for (let n = Math.round(seconds / DT); n > 0; n--) {
      karts.forEach((k, i) => k.step(DT, inputs[i]));
      progress();
      sys.update(DT, ctx);
      ctx.raceTime += DT;
      each?.();
    }
  };
  const fire = (): void => {
    racers[0].signatureCharge = 1;
    racers[0].signatureActiveTime = 0;
    racers[0].input.useSignature = false;
    sys.update(DT, ctx);
    racers[0].input.useSignature = true;
    sys.update(DT, ctx);
    racers[0].input.useSignature = false;
  };
  const entities = (): PowerEntity[] => (getHazards(track)!.powers as PowerEntity[]).filter((e) => e.active);
  const hits = (): GameEvent[] => ctx.events.filter((e) => e.type === 'hit');
  return { track, karts, racers, ctx, sys, inputs, step, fire, entities, hits };
}

afterEach(() => vi.restoreAllMocks());

describe('un pouvoir dédié par pilote', () => {
  it('tous les pilotes du jeu : pouvoir codé, jamais de repli, événement au nom de la fiche', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const c of CHARACTERS) {
      const id = c.signature.id;
      expect(hasDedicatedPower(id), `${c.name} : aucun pouvoir « ${id} » (voir src/items/powers/index.ts)`).toBe(true);
      const w = world(id, [[0, 0, 20], [0, 12, 20], [0, -12, 20]]);
      w.fire();
      const e = w.ctx.events.find((x) => x.type === 'signature');
      expect(e?.power, c.name).toBe(`sig:${id}`);
      expect(e?.label, c.name).not.toMatch(/brouillon/);
    }
    expect(err).not.toHaveBeenCalled();
  });

  it('chaque pouvoir de la table a sa règle de bot, son son, sa fiche courte et son aperçu au sol cohérents', () => {
    for (const id of Object.keys(POWERS)) {
      expect(BUILT_IN_POWERS, id).not.toContain(id);
      expect(POWER_TACTICS[id], `${id} : src/ai/powerTactics.ts`).toBeTypeOf('function');
      expect(POWER_SOUNDS[id], `${id} : src/audio/powerSfx.ts`).toBeTypeOf('function');
      const c = CHARACTERS.find((x) => x.signature.id === id);
      expect(c?.signature.short?.length ?? 99, id).toBeLessThanOrEqual(60);
      expect(signaturePower(c!).action.length, id).toBeGreaterThan(10);
    }
  });

  it('Atelier : les pouvoirs de src/items/powers sont proposés, partagés par code et fonctionnent', () => {
    for (const id of CUSTOM_SIGNATURE_IDS) expect(hasDedicatedPower(id), id).toBe(true);
    expect(CUSTOM_SIGNATURE_IDS.slice(0, 5)).toEqual(['philippe', 'attal', 'retailleau', 'melenchon', 'glucksmann']); // codes déjà partagés
    expect(CUSTOM_SIGNATURE_IDS.slice(5, 12)).toEqual(['bardella', 'lisnard', 'roussel', 'zemmour', 'villepin', 'arthaud', 'merz']);
    expect(CUSTOM_SIGNATURE_IDS.slice(12)).toEqual(['hollande', 'poutou', 'boutin', 'lassalle', 'cheminade', 'washington', 'royal', 'sarkozy', 'bayrou', 'pecresse', 'hamon', 'dupontaignan', 'tondelier', 'joly', 'bove', 'besancenot', 'laguiller', 'cope', 'hue', 'taubira', 'durif', 'coluche', 'balladur', 'degaulle', 'chirac', 'giscard', 'mitterrand', 'trump']);
    let seed = 3;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const id of NEW.filter((x) => x !== 'jmlepen')) {
      const d = { ...randomCustomDriver(rnd), signature: CUSTOM_SIGNATURE_IDS.indexOf(id) };
      const back = decodeCustomDriver(encodeCustomDriver(d))!;
      expect(back.signature, id).toBe(d.signature);
      registerCustomDrivers([back]);
      const w = world(id, [[0, 0, 20], [0, 12, 20], [0, -8, 20]]);
      w.racers[0].character = getCharacter(back.id);
      expect(w.racers[0].character.custom).toBe(true);
      w.fire();
      expect(w.ctx.events.some((e) => e.type === 'signature' && e.power === `sig:${id}`), id).toBe(true);
      expect(w.entities().length, id).toBeGreaterThan(0);
    }
    registerCustomDrivers([]);
  });
});

describe('effets', () => {
  it('Bardella : éblouit 1 s dans le cône de 25 m / 30°, ni derrière, ni à côté, ni plus loin ; aucune culbute', () => {
    const w = world('bardella', [[0, 0, 20], [1, 15, 20], [0, 30, 20], [8, 15, 20], [0, -10, 20]]);
    w.fire();
    expect(w.hits().map((e) => e.targetId)).toEqual([1]);
    expect(effectText(w.hits()[0].effect!)).toBe('ébloui 1 s');
    const dazzle = getHazards(w.track)!.dazzle!;
    expect(dazzle[1]).toBeCloseTo(1, 1);
    w.step(0.5);
    expect(dazzle[1]).toBeGreaterThan(0.4);
    w.step(0.6);
    expect(dazzle[1]).toBe(0);
    expect(w.karts[1].hitCount).toBe(0);
    expect(w.karts[1].slowTime).toBe(0);
  });

  it('Bardella : un bot ébloui lève le pied et zigzague, puis reprend', () => {
    const race = new RaceManager(new Scene(), createTestTrack(), { playerCharacterId: 'bardella', difficulty: '150cc', skipCountdown: true, demo: true, seed: 4 }, { createBotBrain, createItemSystem });
    for (let i = 0; i < 480; i++) race.step(DT, race.player.input);
    const dz = getHazards(race.track)!.dazzle as number[];
    dz[3] = 0.5;
    race.step(DT, race.player.input);
    expect(race.racers[3].input.throttle).toBeLessThanOrEqual(0.5);
    for (let i = 0; i < 70; i++) race.step(DT, race.player.input);
    expect(dz[3]).toBe(0);
  });

  it('Lisnard : boost 0,7 s ×1,35 pour lui ET pour les autres, une fois par passage, pendant 8 s', () => {
    const w = world('lisnard', [[0, 0, 25], [0.5, -15, 25], [5, -15, 25]]);
    w.fire();
    const starts = [0, 0, 0];
    const was = [0, 0, 0];
    let best = 0;
    w.step(3, () =>
      w.karts.forEach((k, i) => {
        if (k.boostTime > was[i] + 0.1) starts[i]++;
        was[i] = k.boostTime;
        best = Math.max(best, k.boostMult);
      }),
    );
    expect(starts).toEqual([1, 1, 0]); // le kart 2 passe à côté
    expect(best).toBeCloseTo(1.35);
    w.step(4.8);
    expect(w.entities()).toHaveLength(1);
    w.step(0.4);
    expect(w.entities()).toHaveLength(0);
  });

  it('Roussel : 3 flaques derrière lui, vmax ×0,6 dedans et 0,5 s après, 10 s', () => {
    const w = world('roussel', [[0, 0, 25], [0.6, -30, 25], [7, -30, 25]]);
    w.fire();
    const e = w.entities();
    expect(e).toHaveLength(3);
    for (const p of e) expect(p.z).toBeLessThan(500);
    let slow = 0;
    w.step(2.5, () => {
      if (w.karts[1].slowTime > 0) {
        slow += DT;
        expect(w.karts[1].slowMult).toBe(0.6);
      }
      expect(w.karts[2].slowTime).toBe(0);
      expect(w.karts[0].slowTime).toBe(0);
    });
    expect(slow).toBeGreaterThan(0.5);
    expect(slow).toBeLessThan(2);
    expect(w.karts[1].hitCount).toBe(0);
    w.step(7.2);
    expect(w.entities()).toHaveLength(3);
    w.step(0.5);
    expect(w.entities()).toHaveLength(0);
  });

  it('Zemmour : le livre retombe 35 m devant après 0,9 s ; culbute 1 s à moins de 3 m, rien ailleurs', () => {
    const w = world('zemmour', [[0, 0, 20], [1, 35, 0], [0, 25, 0], [6, 35, 0]]);
    w.fire();
    expect(w.entities()[0].z).toBeCloseTo(535, 0);
    w.step(0.85);
    expect(w.hits()).toHaveLength(0);
    w.step(0.1);
    expect(w.hits().map((e) => e.targetId)).toEqual([1]);
    expect(w.karts[1].spinoutTime).toBeGreaterThan(0.8);
    expect(w.karts[1].spinoutTime).toBeLessThanOrEqual(1);
  });

  it('Villepin : écarte de 3 m sur le côté sans pousser en avant, freine, balaie tract et flaques devant seulement', () => {
    const w = world('villepin', [[0, 0, 20], [1, 8, 20], [-1, 9, 20], [0, -6, 20], [0, 20, 20]]);
    // Un tract posé devant par le kart 4, un derrière par le kart 3.
    for (const i of [4, 3]) {
      w.racers[i].item = 'tract';
      w.racers[i].input.useItem = true;
    }
    w.sys.update(DT, w.ctx);
    const traps = getHazards(w.track)!.traps;
    const before = traps.filter((t) => t.active).map((t) => t.z);
    expect(before).toHaveLength(2);
    traps.filter((t) => t.active && t.z > 500).forEach((t) => ((t as { x: number; z: number }).z = 505));
    const x1 = w.karts[1].position.x;
    const x2 = w.karts[2].position.x;
    w.fire();
    w.step(0.8);
    expect(w.hits().filter((e) => e.power === 'sig:villepin').map((e) => e.targetId).sort()).toEqual([1, 2]);
    expect(w.karts[1].position.x - x1).toBeCloseTo(-3, 0); // à droite = −X
    expect(w.karts[2].position.x - x2).toBeCloseTo(3, 0);
    expect(w.karts[1].speed).toBeLessThan(w.karts[4].speed);
    const left = traps.filter((t) => t.active);
    expect(left).toHaveLength(1);
    expect(left[0].z).toBeLessThan(500);
  });

  it('Arthaud : le piquet arrête net, laisse passer à côté, et personne n’y reste coincé', () => {
    const w = world('arthaud', [[0, 0, 26], [0.2, -20, 26], [4, -20, 26]]);
    w.fire();
    const wall = w.entities()[0];
    expect(wall.z).toBeCloseTo(497, 0);
    let min = 99;
    let past = -1;
    let t = 0;
    w.step(4, () => {
      t += DT;
      min = Math.min(min, w.karts[1].speed);
      if (past < 0 && w.karts[1].position.z > wall.z + 2) past = t;
    });
    expect(min).toBeLessThan(3);
    expect(past).toBeGreaterThan(1);
    expect(past).toBeLessThan(2.6);
    expect(w.hits().map((e) => e.targetId)).toEqual([1]);
    expect(w.karts[2].speed).toBeGreaterThan(25);
  });

  it('Merz : la caisse tombe sur le plus proche devant (≤ 80 m) après 1,3 s ; personne devant : remorque 0,6 s', () => {
    const w = world('merz', [[0, 0, 20], [2, 60, 20], [0, 75, 20], [0, -5, 20]]);
    w.fire();
    w.step(1.2);
    expect(w.hits()).toHaveLength(0);
    w.step(0.2);
    expect(w.hits().map((e) => e.targetId)).toEqual([1]);
    expect(w.karts[1].spinoutTime).toBeGreaterThan(0.6);
    expect(w.karts[1].spinoutTime).toBeLessThanOrEqual(0.8);
    const alone = world('merz', [[0, 0, 20], [0, 90, 20], [0, -5, 20]]);
    alone.fire();
    expect(alone.karts[0].boostTime).toBeGreaterThan(0.5);
    expect(alone.ctx.events.find((e) => e.type === 'signature')?.label).toBe('Rückenwind !');
    alone.step(3);
    expect(alone.hits()).toHaveLength(0);
  });

  it('Hollande : 1,5 s d’attente, puis boost 1 s ×1,3 pour lui et ×0,75 pendant 1 s pour le seul kart juste devant', () => {
    const w = world('hollande', [[0, 0, 20], [2, 20, 20], [0, 30, 20], [0, -8, 20]]);
    w.fire();
    w.step(1.4);
    expect(w.karts[0].boostTime).toBe(0);
    expect(w.karts[1].slowTime).toBe(0);
    w.step(0.15);
    expect(w.hits().map((e) => e.targetId)).toEqual([1]);
    expect(w.karts[0].boostMult).toBeCloseTo(1.3);
    expect(w.karts[0].boostTime).toBeGreaterThan(0.9);
    expect(w.karts[0].boostTime).toBeLessThanOrEqual(1);
    expect(w.karts[1].slowMult).toBe(0.75);
    expect(w.karts[1].slowTime).toBeGreaterThan(0.9);
    expect(w.karts[1].slowTime).toBeLessThanOrEqual(1);
    expect(w.karts[2].slowTime + w.karts[3].slowTime).toBe(0);
    w.step(1.1);
    expect(w.entities()).toHaveLength(0);
  });

  it('Hollande : personne à 40 m → boost seul ; cible choisie à la fin de l’attente ; en vol plané, l’attente continue', () => {
    const far = world('hollande', [[0, 0, 20], [0, 60, 20]]);
    far.fire();
    far.step(1.6);
    expect(far.hits()).toHaveLength(0);
    expect(far.karts[0].boostTime).toBeGreaterThan(0.8);
    const swap = world('hollande', [[0, 0, 20], [0, 15, 20], [3, 25, 20]]);
    swap.fire();
    swap.step(1);
    swap.karts[1].position.z -= 40;
    swap.step(0.6);
    expect(swap.hits().map((e) => e.targetId)).toEqual([2]);
    const air = world('hollande', [[0, 0, 20], [0, 15, 20]]);
    air.fire();
    let flying = true;
    Object.defineProperty(air.karts[0], 'glideFlight', { get: () => flying, set: () => {} });
    for (let i = 0; i < 300; i++) air.sys.update(DT, air.ctx);
    expect(air.hits()).toHaveLength(0);
    flying = false;
    air.sys.update(DT, air.ctx);
    expect(air.hits()).toHaveLength(1);
  });

  it('Poutou : 3,5 s sans boost ; tract, sondages, Ippon, Se canto, sifflet et grève sans effet ; la Censure passe', () => {
    const w = world('poutou', [[0, 0, 20], [1.5, -4, 20], [0, -20, 20]]);
    const me = w.karts[0];
    const ghost = getHazards(w.track)!.ghost!;
    w.fire();
    expect(ghost[0]).toBeCloseTo(3.5, 1);
    expect(ghost[1]).toBe(0);
    const cast = (id: string): void => {
      const r = w.racers[1];
      r.character = { ...r.character, signature: { ...r.character.signature, id } };
      r.signatureCharge = 1;
      r.signatureActiveTime = 0;
      r.input.useSignature = false;
      w.sys.update(DT, w.ctx);
      r.input.useSignature = true;
      w.sys.update(DT, w.ctx);
      r.input.useSignature = false;
    };
    const use = (item: NonNullable<RacerState['item']>, i = 1): void => {
      w.racers[i].item = item;
      w.racers[i].input.useItem = false;
      w.sys.update(DT, w.ctx);
      w.racers[i].input.useItem = true;
      w.sys.update(DT, w.ctx);
      w.racers[i].input.useItem = false;
    };
    for (const id of ['riner', 'lassalle', 'cheminade', 'retailleau', 'bardella', 'villepin']) cast(id);
    w.racers[0].rank = 1;
    use('referendum');
    use('greve');
    use('sondageGuide');
    w.step(1.4);
    expect(w.hits().filter((e) => e.targetId === 0)).toHaveLength(0);
    expect(me.boostTime + me.slowTime + me.spinoutTime + me.slipTime + me.gripTime + me.hitCount).toBe(0);
    expect(w.ctx.events.some((e) => e.type === 'shieldBlock' && e.racerId === 0 && e.power === 'sig:poutou')).toBe(true);
    w.ctx.raceTime = 90;
    use('censure', 2);
    w.step(1.7);
    expect(ghost[0]).toBeGreaterThan(0);
    expect(w.hits().filter((e) => e.targetId === 0).map((e) => e.power)).toEqual(['censure']);
    w.step(0.8);
    expect(ghost[0]).toBe(0);
    cast('lassalle');
    expect(me.slowTime).toBeGreaterThan(0);
  });

  it('Boutin : maison de 4 m, 6 m derrière, 8 s ; ×0,6 pendant 0,8 s, une fois par rival, jamais elle ; 4 m libres d’un seul tenant', () => {
    const w = world('boutin', [[0, 0, 25], [0.5, -30, 25], [4, -30, 25]]);
    w.fire();
    const e = w.entities()[0];
    expect(e.z).toBeCloseTo(494, 0);
    let slow = 0;
    w.step(3, () => {
      if (w.karts[1].slowTime > 0) {
        slow += DT;
        expect(w.karts[1].slowMult).toBe(0.6);
      }
    });
    expect(slow).toBeCloseTo(0.8, 1);
    expect(w.hits().map((x) => x.targetId)).toEqual([1]);
    expect(w.karts[1].hitCount + w.karts[2].slowTime).toBe(0);
    for (const i of [0, 1]) {
      w.karts[i].position.set(e.x, 0, e.z);
      w.sys.update(DT, w.ctx);
    }
    expect(w.hits()).toHaveLength(1);
    w.step(4.8);
    expect(w.entities()).toHaveLength(1);
    w.step(0.3);
    expect(w.entities()).toHaveLength(0);
    // Route de 9 m : posée au milieu, la maison laisserait 2,5 m de chaque côté ; elle se range.
    const n = world('boutin', [[0.3, 0, 20]]);
    (n.track as { roadHalfWidth: number }).roadHalfWidth = 4.5;
    n.fire();
    const lat = n.track.project(n.karts[0].position.clone().set(n.entities()[0].x, 0, n.entities()[0].z)).lateral;
    expect(4.5 + Math.abs(lat) - 2).toBeGreaterThanOrEqual(4 - 0.02);
    expect(Math.abs(lat) + 2).toBeLessThanOrEqual(4.6);
  });

  it('Lassalle : tous les karts à 14 m, devant, derrière et à côté, ×0,7 pendant 1,2 s ; ni lui ni les autres', () => {
    const w = world('lassalle', [[0, 0, 20], [0, 13, 20], [0, -13, 20], [6, 0, 20], [0, 15, 20]]);
    w.fire();
    expect(w.hits().map((e) => e.targetId)).toEqual([1, 2, 3]);
    for (const i of [1, 2, 3]) {
      expect(w.karts[i].slowMult).toBe(0.7);
      expect(w.karts[i].slowTime).toBeCloseTo(1.2, 1);
    }
    expect(w.karts[0].slowTime + w.karts[4].slowTime).toBe(0);
    w.step(1.25);
    expect(w.karts[1].slowTime).toBe(0);
  });

  it('Cheminade : adhérence ×0,55 pendant 1,2 s à 15 m, vitesse intacte ; pas les karts en l’air', () => {
    const w = world('cheminade', [[0, 0, 20], [0, 14, 20], [0, -14, 20], [0, 17, 20], [3, 5, 20]]);
    Object.defineProperty(w.karts[4], 'airborne', { get: () => true });
    w.fire();
    expect(w.hits().map((e) => e.targetId)).toEqual([1, 2]);
    expect(effectText(w.hits()[0].effect!)).toBe('adhérence −45 % pendant 1,2 s');
    let t = 0;
    let lift = 0;
    w.step(2, () => {
      if (w.karts[1].gripTime > 0) {
        t += DT;
        expect(w.karts[1].gripMult).toBe(0.55);
      }
      lift = Math.max(lift, getHazards(w.track)!.lift![1]);
      expect(w.karts[0].gripTime + w.karts[3].gripTime + w.karts[1].slowTime).toBe(0);
    });
    expect(t).toBeCloseTo(1.2, 1);
    expect(lift).toBeCloseTo(0.2, 2);
    expect(getHazards(w.track)!.lift![1]).toBe(0);
    expect(w.karts[1].speed).toBeCloseTo(w.karts[3].speed, 1);
  });

  it('Cheminade : braquage à fond, le kart touché part vers l’extérieur du virage sans perdre de vitesse', () => {
    const turn = (mult: number): { out: number; v: number } => {
      const k = new Kart(ringTrack(200, 90));
      k.velocity.set(27, 0, 0);
      const input = { ...makeInput(), throttle: 1 };
      for (let i = 0; i < 30; i++) k.step(DT, input);
      const z = k.position.z;
      input.steer = 1;
      for (let i = 0; i < 144; i++) {
        if (mult < 1) k.applyGripMult(DT * 1.5, mult);
        k.step(DT, input);
      }
      return { out: Math.abs(k.position.z - z), v: Math.hypot(k.velocity.x, k.velocity.z) };
    };
    const dry = turn(1);
    const moon = turn(0.55);
    expect(dry.out - moon.out).toBeGreaterThan(2); // 2 à 3 m de trajectoire perdus : une largeur de kart et demie
    expect(Math.abs(moon.v - dry.v) / dry.v).toBeLessThan(0.03);
  });

  it('Washington : boost 3 s ×1,12 qui ignore l’herbe et les pièges ; un tir le touche et coule la barque', () => {
    const w = world('washington', [[0, 0, 20], [0, 6, 20]]);
    w.racers[1].item = 'tract';
    w.racers[1].input.useItem = true;
    w.sys.update(DT, w.ctx);
    w.fire();
    expect(w.karts[0].boostMult).toBeCloseTo(1.12);
    expect(w.karts[0].boostTime).toBeGreaterThan(2.9);
    expect(w.karts[0].boostIgnoreOffroad).toBe(true);
    w.step(1.5);
    expect(w.hits()).toHaveLength(0);
    expect(getHazards(w.track)!.traps.some((t) => t.active)).toBe(true);
    w.karts[0].applySpinout(1, 0.2);
    w.sys.update(DT, w.ctx);
    expect(w.entities()).toHaveLength(0);
    const shot = world('washington', [[0, 0, 20], [0, -12, 20]]);
    shot.fire();
    shot.racers[1].item = 'sondageExpress';
    shot.racers[1].input.useItem = true;
    shot.step(1.2);
    expect(shot.hits().map((e) => e.targetId)).toEqual([0]);
  });

  /** Le kart `i` tire un Sondage Express (droit devant lui). */
  const shoot = (w: ReturnType<typeof world>, i: number): void => {
    w.racers[i].item = 'sondageExpress';
    w.racers[i].input.useItem = false;
    w.sys.update(DT, w.ctx);
    w.racers[i].input.useItem = true;
    w.sys.update(DT, w.ctx);
    w.racers[i].input.useItem = false;
  };
  /** Compte les boosts reçus par le kart 0 et le temps passé en boost. */
  const boosts = (w: ReturnType<typeof world>, seconds: number, i = 0): { n: number; t: number; mult: number } => {
    const r = { n: 0, t: 0, mult: 1 };
    let was = w.karts[i].boostTime > 0;
    if (was) r.n = 1;
    w.step(seconds, () => {
      const on = w.karts[i].boostTime > 0;
      if (on && !was) r.n++;
      if (on) {
        r.t += DT;
        r.mult = Math.max(r.mult, w.karts[i].boostMult);
      }
      was = on;
    });
    return r;
  };

  it('Royal : bouclier 5 s ; un coup encaissé donne 1 s ×1,35, une seule fois ; sans coup, rien', () => {
    const w = world('royal', [[0, 0, 20], [0, -12, 20]]);
    w.fire();
    expect(w.racers[0].shieldTime).toBeCloseTo(5, 1);
    shoot(w, 1);
    const b = boosts(w, 4);
    expect(w.hits()).toHaveLength(0);
    expect(w.ctx.events.filter((e) => e.type === 'shieldBlock').map((e) => [e.racerId, e.label])).toEqual([[0, 'Bravitude !']]);
    expect(b.n).toBe(1);
    expect(b.t).toBeCloseTo(1, 1);
    expect(b.mult).toBeCloseTo(1.35);
    expect(w.racers[0].shieldTime).toBe(0);
    shoot(w, 1);
    w.step(1.5);
    expect(w.hits().map((e) => e.targetId), 'le second tir passe').toEqual([0]);
    const calm = world('royal', [[0, 0, 20], [0, -12, 20]]);
    calm.fire();
    expect(boosts(calm, 4.9)).toEqual({ n: 0, t: 0, mult: 1 });
    expect(calm.racers[0].shieldTime).toBeGreaterThan(0);
    calm.step(0.2);
    expect(calm.racers[0].shieldTime).toBe(0);
    expect(calm.karts[0].boostTime).toBe(0);
    expect(calm.entities()).toHaveLength(0);
  });

  it('Royal : ralentissement paré aussi changé en boost ; Censure non parée ; boost retenu en vol plané', () => {
    const w = world('royal', [[0, 0, 20], [0, -12, 20]]);
    w.fire();
    w.racers[0].rank = 1;
    w.racers[1].item = 'referendum';
    w.racers[1].input.useItem = true;
    w.step(1);
    expect(w.karts[0].slowTime).toBe(0);
    expect(w.ctx.events.some((e) => e.type === 'boost' && e.racerId === 0)).toBe(true);
    const c = world('royal', [[0, 0, 20], [0, -12, 20]]);
    c.ctx.raceTime = 90;
    c.racers[0].rank = 1;
    c.fire();
    c.racers[1].item = 'censure';
    c.racers[1].input.useItem = true;
    c.step(3);
    expect(c.hits().map((e) => e.power)).toEqual(['censure']);
    expect(c.karts[0].boostTime).toBe(0);
    const air = world('royal', [[0, 0, 20], [0, -12, 20]]);
    air.fire();
    shoot(air, 1);
    let flying = true;
    Object.defineProperty(air.karts[0], 'glideFlight', { get: () => flying, set: () => {} });
    air.karts[0].position.y = 0;
    for (let i = 0; i < 240 && !air.ctx.events.some((e) => e.type === 'shieldBlock'); i++) air.sys.update(DT, air.ctx);
    for (let i = 0; i < 300; i++) air.sys.update(DT, air.ctx);
    expect(air.karts[0].boostTime).toBe(0);
    flying = false;
    air.sys.update(DT, air.ctx);
    expect(air.karts[0].boostTime).toBeGreaterThan(0.9);
  });

  it('Sarkozy : trois boosts de 0,5 s ×1,3, espacés de 0,3 s ; une culbute arrête la série', () => {
    const w = world('sarkozy', [[0, 0, 20]]);
    w.fire();
    const b = boosts(w, 3);
    expect(b.n).toBe(3);
    expect(b.t).toBeCloseTo(1.5, 1);
    expect(b.mult).toBeCloseTo(1.3);
    const s = world('sarkozy', [[0, 0, 20]]);
    s.fire();
    s.step(0.6);
    s.karts[0].applySpinout(0.5, 0.3);
    expect(boosts(s, 3).n).toBe(0);
    expect(s.entities()).toHaveLength(0);
  });

  it('Bayrou : boost 1,4 s ×1,25 ; frôlé à 2,4 m : écarté, ×0,8 pendant 0,5 s, une fois ; aucune protection', () => {
    const w = world('bayrou', [[0, 0, 20], [2, 0, 20], [-2.2, 0.5, 20], [4, 0, 20]]);
    const x = w.karts.map((k) => k.position.x);
    w.fire();
    expect(w.karts[0].boostMult).toBeCloseTo(1.25);
    expect(w.karts[0].boostTime).toBeCloseTo(1.4, 1);
    expect(w.hits().map((e) => e.targetId)).toEqual([1, 2]);
    expect(w.karts[1].slowMult).toBe(0.8);
    expect(w.karts[1].slowTime).toBeCloseTo(0.5, 1);
    w.step(0.4);
    expect(w.karts[1].position.x - x[1]).toBeLessThan(-0.3); // à droite = −X
    expect(w.karts[2].position.x - x[2]).toBeGreaterThan(0.3);
    expect(w.karts[3].slowTime).toBe(0);
    w.karts[1].position.copy(w.karts[0].position);
    w.karts[1].position.x -= 1.5;
    w.sys.update(DT, w.ctx);
    expect(w.hits()).toHaveLength(2);
    w.step(1.2);
    w.karts[3].position.copy(w.karts[0].position);
    w.sys.update(DT, w.ctx);
    expect(w.hits(), 'plus rien après 1,4 s').toHaveLength(2);
    const shot = world('bayrou', [[0, 0, 20], [0, -9, 20]]);
    shot.fire();
    shoot(shot, 1);
    shot.step(1);
    expect(shot.hits().map((e) => e.targetId)).toEqual([0]);
    expect(shot.entities()).toHaveLength(0);
  });

  it('Pécresse : bouclier 4 s puis boost 2 s ×1,25, que le bouclier ait servi ou non ; culbute avant : pas de boost', () => {
    for (const hit of [false, true]) {
      const w = world('pecresse', [[0, 0, 20], [0, -12, 20]]);
      w.fire();
      expect(w.racers[0].shieldTime).toBeCloseTo(4, 1);
      if (hit) shoot(w, 1);
      expect(boosts(w, 3.9).n).toBe(0);
      expect(w.racers[0].shieldTime > 0).toBe(!hit);
      expect(w.hits()).toHaveLength(0);
      if (hit) expect(w.ctx.events.find((e) => e.type === 'shieldBlock')?.label).toBe('Deux tiers, un tiers !');
      const b = boosts(w, 3);
      expect(b.n).toBe(1);
      expect(b.t).toBeCloseTo(2, 1);
      expect(b.mult).toBeCloseTo(1.25);
      expect(w.racers[0].shieldTime).toBe(0);
    }
    const s = world('pecresse', [[0, 0, 20]]);
    s.fire();
    s.step(2);
    s.karts[0].applySpinout(0.6, 0.3);
    expect(boosts(s, 5).n).toBe(0);
  });

  it('Hamon : 1,4 s ×1,35 pour lui, 0,6 s ×1,15 pour tous les autres, sauf arrivé, vol plané, fusée et étoile', () => {
    const w = world('hamon', [[0, 0, 20], [0, 200, 20], [0, -90, 20], [2, 5, 20], [2, 9, 20], [2, 14, 20], [-3, 4, 20]]);
    w.racers[3].finished = true;
    Object.defineProperty(w.karts[4], 'glideFlight', { get: () => true, set: () => {} });
    w.karts[5].startStar(6);
    w.karts[6].startRocket();
    const rocket = w.karts[6].boostMult;
    w.fire();
    expect([w.karts[0].boostMult, w.karts[1].boostMult, w.karts[2].boostMult]).toEqual([1.35, 1.15, 1.15]);
    expect(w.karts[0].boostTime).toBeCloseTo(1.4, 1);
    for (const i of [1, 2]) {
      expect(w.karts[i].boostTime).toBeGreaterThan(0.55);
      expect(w.karts[i].boostTime).toBeLessThanOrEqual(0.6);
    }
    expect(w.karts[3].boostTime + w.karts[4].boostTime + w.karts[5].boostTime).toBe(0);
    expect(w.karts[6].boostMult).toBe(rocket);
    expect(w.hits()).toHaveLength(0);
    expect(w.ctx.events.filter((e) => e.type === 'boost').map((e) => e.racerId)).toEqual([1, 2]);
    // Un rival déjà mieux lancé garde son boost.
    const fast = world('hamon', [[0, 0, 20], [0, 10, 20]]);
    fast.karts[1].applyBoost(1.5, 1.4);
    fast.fire();
    expect(fast.karts[1].boostMult).toBe(1.4);
    expect(fast.karts[1].boostTime).toBeGreaterThan(1.4);
  });

  it('Dupont-Aignan : boost 0,9 s ×1,3 ; fauteuil 3 m derrière, 12 s, 1,4 m ; le premier rival glisse et l’emporte ; jamais lui', () => {
    const w = world('dupontaignan', [[0, 0, 25], [0.5, -20, 25], [0.5, -40, 25], [4, -20, 25]]);
    w.fire();
    expect(w.karts[0].boostMult).toBeCloseTo(1.3);
    expect(w.karts[0].boostTime).toBeCloseTo(0.9, 1);
    const e = w.entities()[0];
    expect(e.z).toBeCloseTo(497, 0);
    expect(e.radius).toBe(1.4);
    let slip = 0;
    w.step(2.5, () => (slip = Math.max(slip, w.karts[1].slipTime)));
    expect(slip).toBeCloseTo(0.8, 1);
    expect(w.hits().map((x) => [x.targetId, x.effect?.kind])).toEqual([[1, 'slip']]);
    expect(w.entities()).toHaveLength(0);
    const own = world('dupontaignan', [[0, 0, 0]]);
    own.fire();
    const c = own.entities()[0];
    own.karts[0].position.set(c.x, 0, c.z);
    for (let i = 0; i < 11.8 / DT; i++) own.sys.update(DT, own.ctx);
    expect(own.hits()).toHaveLength(0);
    expect(own.entities()).toHaveLength(1);
    for (let i = 0; i < 0.3 / DT; i++) own.sys.update(DT, own.ctx);
    expect(own.entities()).toHaveLength(0);
  });

  it('Dupont-Aignan chez l’invité : le fauteuil ne disparaît que si l’hôte annonce ce contact', () => {
    const w = world('dupontaignan', [[0, 0, 20], [0, -30, 0], [0, -60, 0]]);
    const fx = [{ p: 0, l: 12, x: 0, y: 0, z: 497, w: 0, a: 0, b: 0, c: 0 }];
    const drop = (): void => w.sys.applyRemote?.({ type: 'signature', racerId: 0, power: 'sig:dupontaignan', fx }, 0);
    drop();
    w.karts[1].position.set(0, 0, 497);
    for (let i = 0; i < 60; i++) w.sys.update(DT, w.ctx);
    expect(w.entities()).toHaveLength(1);
    expect(w.hits()).toHaveLength(0);
    w.sys.applyRemote?.({ type: 'hit', racerId: 0, targetId: 1, power: 'tract' }, 0);
    w.sys.applyRemote?.({ type: 'hit', racerId: 2, targetId: 1, power: 'sig:dupontaignan' }, 0);
    w.sys.applyRemote?.({ type: 'shieldBlock', racerId: 2, targetId: 0 }, 0); // bouclier touché loin du fauteuil
    expect(w.entities()).toHaveLength(1);
    w.sys.applyRemote?.({ type: 'hit', racerId: 0, targetId: 1, power: 'sig:dupontaignan' }, 0);
    expect(w.entities()).toHaveLength(0);
    drop();
    w.sys.applyRemote?.({ type: 'shieldBlock', racerId: 1, targetId: 0 }, 0);
    expect(w.entities()).toHaveLength(0);
  });

  it('Tondelier : 0,6 s en tête, 2,2 s en dernière place, quel que soit le nombre de karts ; culbute ⇒ dessin éteint', () => {
    for (const n of [8, 4, 2]) {
      for (const [rank, time, notches] of [[1, 0.6, 1], [n, 2.2, 8]]) {
        const w = world('tondelier', Array.from({ length: n }, (_, i) => [0, i * 9, 20] as [number, number, number]));
        w.racers[0].rank = rank;
        w.fire();
        expect(w.karts[0].boostMult).toBeCloseTo(1.3);
        expect(w.karts[0].boostTime, `${rank} sur ${n}`).toBeCloseTo(time, 1);
        expect(w.entities().map((e) => [e.life, e.a]), `${rank} sur ${n}`).toEqual([[expect.closeTo(time, 5), notches]]);
        expect(w.karts.slice(1).every((k) => k.boostTime === 0)).toBe(true);
        w.karts[0].applySpinout(0.5, 0.3);
        w.sys.update(DT, w.ctx);
        expect(w.entities()).toHaveLength(0);
      }
    }
    const mid = world('tondelier', Array.from({ length: 8 }, (_, i) => [0, i * 9, 20] as [number, number, number]));
    mid.racers[0].rank = 5;
    mid.fire();
    expect(mid.karts[0].boostTime).toBeCloseTo(1.51, 1);
  });

  /** Kart 0 = Joly ; les autres sont tous en boost 3 s ×1,4 dans l'herbe permise. */
  const sober = (at: [number, number, number][], opts: Parameters<typeof world>[2] = {}): ReturnType<typeof world> => {
    const w = world('joly', at, opts);
    w.karts.slice(1).forEach((k) => k.applyBoost(3, 1.4, { ignoreOffroad: true }));
    return w;
  };

  it('Joly : coupe à 59 m, pas à 61 m ni derrière ; ni culbute, ni ralentissement, ni pièce perdue ; pas de repli', () => {
    const w = sober([[0, 0, 20], [0, 59, 20], [3, 61, 20], [0, -8, 20], [3, 20, 20]]);
    const v = w.karts[1].speed;
    w.fire();
    expect(w.hits().map((e) => [e.targetId, e.label, e.power, e.effect?.kind])).toEqual([[1, 'Sobriété !', 'sig:joly', 'boostCut'], [4, 'Sobriété !', 'sig:joly', 'boostCut']]);
    expect(w.karts.map((k) => k.boostTime > 0)).toEqual([false, false, true, true, false]);
    for (const k of [w.karts[1], w.karts[4]]) {
      expect([k.boostMult, k.boostIgnoreOffroad, k.hitCount, k.slowTime, k.slipTime, k.spinoutTime]).toEqual([1, false, 0, 0, 0, 0]);
      expect(k.speed).toBe(v);
    }
    w.step(1.6);
    expect(w.karts[0].boostTime).toBe(0);
    expect(w.karts[2].boostTime).toBeGreaterThan(1);
  });

  it('Joly : boost lancé pendant la fenêtre coupé, une seule fois par kart ; petit reste de boost ignoré', () => {
    const w = world('joly', [[0, 0, 20], [0, 15, 20]]);
    w.fire();
    w.karts[1].applyBoost(0.25, 1.1);
    w.step(0.2);
    expect(w.hits()).toHaveLength(0);
    w.karts[1].applyBoost(1, 1.3);
    w.step(DT);
    expect(w.karts[1].boostTime).toBe(0);
    w.karts[1].applyBoost(1, 1.3);
    w.step(0.3);
    expect(w.karts[1].boostTime).toBeGreaterThan(0.6);
    expect(w.hits()).toHaveLength(1);
    w.step(1.1);
    expect(w.karts[0].boostTime).toBe(0);
  });

  it('Joly : bouclier gardé sans boost, consommé avec ; paré ⇒ boost gardé, une fois, et repli à la fin', () => {
    const idle = world('joly', [[0, 0, 20], [0, 15, 20]]);
    idle.racers[1].shieldTime = 8;
    idle.fire();
    idle.step(1.4);
    expect(idle.racers[1].shieldTime).toBeGreaterThan(0);
    expect(idle.ctx.events.some((e) => e.type === 'shieldBlock')).toBe(false);
    const w = sober([[0, 0, 20], [0, 15, 20]]);
    w.racers[1].shieldTime = 8;
    w.fire();
    expect(w.racers[1].shieldTime).toBe(0);
    w.step(1.4);
    expect(w.karts[1].boostTime).toBeGreaterThan(1);
    expect(w.hits()).toHaveLength(0);
    expect(w.ctx.events.filter((e) => e.type === 'shieldBlock')).toHaveLength(1);
    expect(w.karts[0].boostTime).toBe(0);
    w.step(0.15);
    expect(w.karts[0].boostMult).toBeCloseTo(1.3);
    expect(w.karts[0].boostTime).toBeGreaterThan(0.6);
  });

  it('Joly : repli immédiat sans personne devant, différé si rien n’est coupé, annulé par une culbute, retenu en vol plané', () => {
    const lead = world('joly', [[0, 0, 20], [0, -10, 20]]);
    lead.fire();
    expect(lead.karts[0].boostTime).toBeCloseTo(0.8, 1);
    expect(lead.entities().map((e) => e.part)).toEqual([1]);
    const wait = world('joly', [[0, 0, 20], [0, 15, 20]]);
    wait.fire();
    expect(wait.karts[0].boostTime).toBe(0);
    let max = 0;
    wait.step(1.6, () => (max = Math.max(max, wait.karts[0].boostTime)));
    expect(max).toBeCloseTo(0.8, 1);
    const spun = world('joly', [[0, 0, 20], [0, 15, 20]]);
    spun.fire();
    spun.step(0.5);
    spun.karts[0].applySpinout(0.4, 0.5);
    spun.step(1.5, () => expect(spun.karts[0].boostTime).toBe(0));
    const air = world('joly', [[0, 0, 20], [0, 15, 20]]);
    air.fire();
    let flying = true;
    Object.defineProperty(air.karts[0], 'glideFlight', { get: () => flying, set: () => {} });
    for (let i = 0; i < 400; i++) air.sys.update(DT, air.ctx);
    expect(air.karts[0].boostTime).toBe(0);
    flying = false;
    air.sys.update(DT, air.ctx);
    expect(air.karts[0].boostTime).toBeGreaterThan(0.7);
  });

  it('Joly : fusée, étoile et vol plané ignorés sans message ; arrivé et éliminé jamais visés', () => {
    const w = sober([[0, 0, 20], [0, 10, 20], [2, 14, 20], [-2, 18, 20], [3, 22, 20], [-3, 26, 20]], { out: [5] });
    w.karts[1].startStar(6);
    w.karts[2].startRocket();
    Object.defineProperty(w.karts[3], 'glideFlight', { get: () => true, set: () => {} });
    w.racers[4].finished = true;
    w.fire();
    for (let i = 0; i < 60; i++) w.sys.update(DT, w.ctx);
    expect(w.ctx.events.filter((e) => e.type === 'hit' || e.type === 'shieldBlock')).toEqual([]);
    expect([3, 4, 5].every((i) => w.karts[i].boostTime > 2)).toBe(true);
  });

  it('Joly : une foulée du Jogging coupée, les suivantes partent ; la barque et la pédale s’éteignent avec leur boost', () => {
    const cast = (id: string) => {
      const w = world('joly', [[0, 0, 20], [0, 15, 20]]);
      w.racers[1].character = getCharacter(id);
      w.racers[1].signatureCharge = 1;
      w.racers[1].input.useSignature = true;
      w.fire();
      w.racers[1].input.useSignature = false;
      return w;
    };
    const run = cast('sarkozy');
    let n = 0;
    let was = false;
    run.step(2.4, () => {
      const on = run.karts[1].boostTime > 0.3;
      if (on && !was) n++;
      was = on;
    });
    expect(run.hits()).toHaveLength(1);
    expect(n).toBeGreaterThanOrEqual(1);
    for (const id of ['washington', 'tondelier']) {
      const w = cast(id);
      w.step(0.05);
      expect(w.karts[1].boostTime, id).toBe(0);
      expect(w.entities().some((e) => e.power === id), id).toBe(false);
    }
  });

  it('Joly en arène : à 60 m au plus, moitié avant seulement', () => {
    const w = sober([[0, 0, 0], [10, 20, 0], [0, -10, 0], [0, 70, 0]], { arena: true });
    w.fire();
    expect(w.hits().map((e) => e.targetId)).toEqual([1]);
  });

  it('Joly en Bataille : un boost coupé ne retire aucun ballon, un vrai coup si', () => {
    const rules = new BattleRules();
    const race = new RaceManager(new Scene(), createTestTrack(), { playerCharacterId: 'joly', difficulty: '100cc', skipCountdown: true, seed: 3, rules }, { createItemSystem });
    race.step(DT, makeInput());
    const n = rules.state[1].balloons;
    rules.onEvent({ type: 'hit', racerId: 0, targetId: 1, power: 'sig:joly', effect: { kind: 'boostCut', duration: 0 } });
    expect(rules.state[1].balloons).toBe(n);
    rules.onEvent({ type: 'hit', racerId: 0, targetId: 1, power: 'tract', effect: { kind: 'slip', duration: 0.8 } });
    expect(rules.state[1].balloons).toBe(n - 1);
  });

  it('Joly chez l’invité : aucune coupure décidée ici ; l’annonce de l’hôte coupe le boost et éteint la barque', () => {
    const w = sober([[0, 0, 20], [0, 15, 20], [0, 30, 20]]);
    const fx = [{ p: 0, l: 1.5, x: 0, y: 0, z: 500, w: 0, a: 0, b: 0, c: 0 }];
    w.sys.applyRemote?.({ type: 'signature', racerId: 0, power: 'sig:joly', fx }, 0);
    w.step(0.5);
    expect(w.karts[1].boostTime).toBeGreaterThan(2);
    expect(w.hits()).toHaveLength(0);
    w.sys.applyRemote?.({ type: 'hit', racerId: 0, targetId: 1, power: 'sig:joly', effect: { kind: 'boostCut', duration: 0 } }, 0);
    expect(w.karts[1].boostTime).toBe(0);
    expect(w.karts[2].boostTime).toBeGreaterThan(2);
    expect(w.entities().map((e) => [e.part, e.targetId, e.remote])).toEqual([[0, -1, true], [2, 1, true]]);
    w.step(1.2);
    expect(w.karts[0].boostTime, 'repli : seulement par l’instantané').toBe(0);
  });

  it('bots : Joly tire sur un boost devant, attend sinon ; Tondelier attend d’être mal classée ou 6 s', () => {
    const w = world('joly', [[0, 0, 20], [0, 30, 20], [0, -10, 20]]);
    const t = (id: string, held: number, clear = true): boolean => POWER_TACTICS[id](w.racers[0], w.ctx, { held, clear });
    expect(t('joly', 1)).toBe(false);
    expect(t('joly', 7)).toBe(true);
    expect(t('joly', 7, false)).toBe(false);
    w.karts[2].applyBoost(2, 1.3);
    expect(t('joly', 1), 'boost derrière').toBe(false);
    w.karts[1].applyBoost(0.4, 1.3);
    expect(t('joly', 1), 'boost presque fini').toBe(false);
    w.karts[1].applyBoost(1, 1.3);
    expect(t('joly', 1, false)).toBe(true);
    w.racers[0].rank = 1;
    expect([t('tondelier', 1), t('tondelier', 7), t('tondelier', 7, false)]).toEqual([false, true, false]);
    w.racers[0].rank = 3;
    expect([t('tondelier', 1), t('tondelier', 1, false)]).toEqual([true, false]);
  });

  it('Bataille : devant = moitié avant de l’arène, et un pilote éliminé n’est jamais visé', () => {
    const w = world('merz', [[0, 0, 0], [0, 10, 0], [0, 30, 0], [0, -4, 0]], { arena: true, out: [1] });
    w.fire();
    w.step(1.4);
    expect(w.hits().map((e) => e.targetId)).toEqual([2]);
  });
});

/** Mise en place où chaque pouvoir offensif touche le kart 1 en moins de 2,5 s. */
const SETUPS: Record<string, [number, number, number][]> = {
  bardella: [[0, 0, 20], [0, 12, 20]],
  roussel: [[0, 0, 22], [0.6, -26, 26]],
  zemmour: [[0, 0, 20], [0, 35, 0]],
  villepin: [[0, 0, 20], [1, 8, 20]],
  arthaud: [[0, 0, 22], [0.2, -20, 26]],
  merz: [[0, 0, 20], [0, 30, 20]],
  hollande: [[0, 0, 20], [0, 20, 20]],
  boutin: [[0, 0, 22], [0.3, -26, 26]],
  lassalle: [[0, 0, 20], [0, 8, 20]],
  cheminade: [[0, 0, 20], [0, 8, 20]],
  bayrou: [[0, 0, 20], [2, 0.5, 20]],
  dupontaignan: [[0, 0, 22], [0.2, -20, 26]],
  bove: [[5, 0, 0], [0, 25, 0]], // à l'arrêt au milieu : le troupeau passe sur lui
};

describe('protections', () => {
  const run = (id: string, prepare: (r: RacerState, k: Kart) => void) => {
    const w = world(id, SETUPS[id]);
    prepare(w.racers[1], w.karts[1]);
    w.fire();
    let worst = 0;
    w.step(2.5, () => (worst = Math.max(worst, w.karts[1].spinoutTime, w.karts[1].slipTime)));
    return { w, worst };
  };

  for (const id of Object.keys(SETUPS)) {
    it(`${id} : touche sans protection (≤ 1,2 s) ; bouclier consommé et efficace ; fusée, étoile et vol plané intouchables`, () => {
      const bare = run(id, () => {});
      expect(bare.w.hits(), 'sans protection').toHaveLength(id === 'roussel' ? bare.w.hits().length : 1);
      expect(bare.w.hits().length).toBeGreaterThan(0);
      expect(bare.worst).toBeLessThanOrEqual(1.2);

      const shield = run(id, (r) => (r.shieldTime = 8));
      expect(shield.w.racers[1].shieldTime, 'bouclier consommé').toBe(0);
      expect(shield.w.ctx.events.filter((e) => e.type === 'shieldBlock' && e.racerId === 1).length).toBe(1);
      expect(shield.w.hits().length).toBeLessThan(bare.w.hits().length);
      if (id !== 'roussel') expect(shield.w.karts[1].hitCount + shield.w.karts[1].slowTime + shield.w.karts[1].gripTime).toBe(0);

      const star = run(id, (_r, k) => k.startStar(6));
      expect(star.w.hits(), 'étoile').toHaveLength(0);
      expect(star.worst + star.w.karts[1].slowTime).toBe(0);

      const rocket = run(id, (_r, k) => void k.startRocket());
      expect(rocket.w.hits(), 'fusée').toHaveLength(0);

      const w = world(id, SETUPS[id]);
      Object.defineProperty(w.karts[1], 'glideFlight', { get: () => true, set: () => {} });
      const n = w.ctx.events.length;
      w.fire();
      for (let i = 0; i < 260; i++) w.sys.update(DT, w.ctx);
      expect(w.ctx.events.slice(n).filter((e) => e.targetId === 1 || (e.type === 'shieldBlock' && e.racerId === 1)), 'vol plané').toHaveLength(0);
      expect(w.karts[1].spinoutTime + w.karts[1].slowTime + w.karts[1].gripTime).toBe(0);

      const done = run(id, (r) => (r.finished = true));
      expect(done.w.hits().filter((e) => e.targetId === 1), 'arrivé').toHaveLength(0);
      const photo = world(id, SETUPS[id]);
      let hurt = 0;
      photo.racers[1].character = { ...photo.racers[1].character, signature: { ...photo.racers[1].character.signature, id: 'poutou' } };
      photo.racers[1].signatureCharge = 1;
      photo.racers[1].input.useSignature = true;
      photo.fire();
      photo.step(2.5, () => (hurt += photo.karts[1].slowTime + photo.karts[1].spinoutTime + photo.karts[1].gripTime));
      expect(photo.hits().length + hurt, 'Photo sans moi').toBe(0);
    });
  }

  it('en vol plané, l’appui est retenu jusqu’au poser', () => {
    const w = world('roussel', [[0, 0, 20]]);
    let flying = true;
    Object.defineProperty(w.karts[0], 'glideFlight', { get: () => flying, set: () => {} });
    w.fire();
    expect(w.entities()).toHaveLength(0);
    expect(w.racers[0].signatureCharge).toBe(1);
    flying = false;
    w.sys.update(DT, w.ctx);
    expect(w.entities()).toHaveLength(3);
  });
});

describe('dessin', () => {
  it('au plus 3 lots visibles par pouvoir, rien quand rien n’est actif, meshes libérés', () => {
    for (const id of NEW) {
      const w = world(id, [[0, 0, 20], [0, 14, 20], [0, -12, 20]]);
      const root = w.ctx.scene.getObjectByName('powers')!;
      const visible = (): number => root.children.filter((m) => m.visible && (m as InstancedMesh).count > 0).length;
      w.sys.render?.(1, 0);
      expect(visible(), id).toBe(0);
      w.fire();
      let max = 0;
      w.step(1.6, () => {
        w.sys.render?.(0.5, w.ctx.raceTime);
        max = Math.max(max, visible());
      });
      expect(max, id).toBeGreaterThan(0);
      expect(max, id).toBeLessThanOrEqual(4);
      w.sys.dispose();
      expect(w.ctx.scene.children).toHaveLength(0);
    }
  });
});

describe('en ligne : l’invité rejoue les pouvoirs de l’hôte', () => {
  for (const id of NEW) {
    it(`${id} : mêmes entités, au même endroit et au même âge ; aucun coup décidé par l’invité`, () => {
      const chars = [id, 'philippe'];
      const mk = (list: string[]): RaceManager =>
        new RaceManager(new Scene(), createTestTrack(), { playerCharacterId: list[0], coPlayerCharacterIds: list.slice(1), difficulty: '150cc', bots: 0, seed: 3 }, { createItemSystem });
      const host = mk(chars);
      const client = mk([chars[1], chars[0]]);
      const lag = 60;
      let now = 0;
      const down: [number, () => void][] = [];
      const up: [number, ArrayBuffer][] = [];
      let cd!: ClientRaceDriver;
      const base = { rtt: () => 2 * lag, now: () => now };
      const hostLink: NetLink = {
        ...base,
        sendFast: (_p, b, len) => {
          const c = b.slice(0, len);
          down.push([now + lag, () => cd.onSnapshot(c)]);
        },
        sendJson: (_p, m) => {
          const c = JSON.parse(JSON.stringify(m)) as object;
          down.push([now + lag, () => cd.onJson(c)]);
        },
      };
      const hd = new HostRaceDriver(host, [{ peerId: null, name: 'H' }, { peerId: 'B', name: 'B' }], hostLink, 0, undefined);
      cd = new ClientRaceDriver(client, [1], { ...base, sendFast: (_p, b, len) => void up.push([now + lag, b.slice(0, len)]), sendJson: () => {} }, 0);
      cd.applyPoses(host.karts.map((k) => [k.position.x, k.position.y, k.position.z, k.yaw]));
      const go = { ...makeInput(), throttle: 1 };
      const live = (r: RaceManager): PowerEntity[] => (getHazards(r.track)!.powers as PowerEntity[]).filter((e) => e.active && e.life > 0.36);
      let checked = 0;
      const guestEvents: GameEvent[] = [];
      for (let i = 0; i < Math.round(8 / DT); i++) {
        now += DT * 1000;
        const t = i * DT;
        if (Math.abs(t - 5) < DT / 2) host.racers[0].signatureCharge = 1;
        cd.step(DT, go, null);
        while (up.length && up[0][0] <= now) hd.onInput('B', up.shift()![1]);
        hd.step(DT, { ...go, useSignature: t > 5 && t < 5.1 }, null);
        host.drainEvents((e) => hd.onRaceEvent(e));
        while (down.length && down[0][0] <= now) down.shift()![1]();
        client.drainEvents((e) => guestEvents.push(e));
        if (t > 5.2 && t < 5.4) {
          const [a, b] = [live(host), live(client)];
          expect(b.map((e) => e.part)).toEqual(a.map((e) => e.part));
          a.forEach((e, n) => {
            expect(b[n].remote).toBe(true);
            expect(b[n].ownerId).toBe(1); // ids locaux de l'invité : l'hôte y est le kart 1
            expect(Math.abs(b[n].age - e.age), 'âge').toBeLessThan(0.1);
            if (POWERS[id].traits) expect(Math.hypot(b[n].x - e.x, b[n].z - e.z), 'position').toBeLessThan(0.05);
          });
          checked += a.length;
        }
      }
      expect(checked).toBeGreaterThan(0);
      expect(guestEvents.filter((e) => e.type === 'signature' && e.power === `sig:${id}`)).toHaveLength(1);
    });
  }

  it('Sobriété : le boost de l’invité s’arrête à l’annonce, et un ancien instantané ne le relance pas', () => {
    const mk = (list: string[]): RaceManager =>
      new RaceManager(new Scene(), createTestTrack(), { playerCharacterId: list[0], coPlayerCharacterIds: list.slice(1), difficulty: '150cc', bots: 0, seed: 3 }, { createItemSystem });
    const host = mk(['joly', 'philippe']);
    const client = mk(['philippe', 'joly']);
    const lag = 60;
    let now = 0;
    // Les instantanés prennent 60 ms de plus que les événements : ceux partis avant la coupure arrivent après elle.
    const slow: [number, () => void][] = [];
    const quick: [number, () => void][] = [];
    const up: [number, ArrayBuffer][] = [];
    let cd!: ClientRaceDriver;
    const base = { rtt: () => 2 * lag, now: () => now };
    const link: NetLink = {
      ...base,
      sendFast: (_p, b, len) => {
        const c = b.slice(0, len);
        slow.push([now + 2 * lag, () => cd.onSnapshot(c)]);
      },
      sendJson: (_p, m) => {
        const c = JSON.parse(JSON.stringify(m)) as object;
        quick.push([now + lag, () => cd.onJson(c)]);
      },
    };
    const hd = new HostRaceDriver(host, [{ peerId: null, name: 'H' }, { peerId: 'B', name: 'B' }], link, 0, undefined);
    cd = new ClientRaceDriver(client, [1], { ...base, sendFast: (_p, b, len) => void up.push([now + lag, b.slice(0, len)]), sendJson: () => {} }, 0);
    cd.applyPoses(host.karts.map((k) => [k.position.x, k.position.y, k.position.z, k.yaw]));
    const go = { ...makeInput(), throttle: 1 };
    let cutAt = -1;
    let boosted = false;
    let after = 0;
    for (let i = 0; i < Math.round(8 / DT); i++) {
      now += DT * 1000;
      const t = i * DT;
      if (Math.abs(t - 5) < DT / 2) {
        // Philippe (l'invité) juste devant Joly, en plein 49.3.
        const [j, p] = host.karts;
        p.position.set(j.position.x + Math.sin(j.yaw) * 10, j.position.y, j.position.z + Math.cos(j.yaw) * 10);
        p.prevPosition.copy(p.position);
        p.yaw = p.prevYaw = j.yaw;
        p.applyBoost(3, 1.4);
        // Hausse tardive : l'instantané qui l'annonce arrive après l'événement de coupure.
        host.racers[0].signatureCharge = 1;
      }
      cd.step(DT, go, null);
      while (up.length && up[0][0] <= now) hd.onInput('B', up.shift()![1]);
      hd.step(DT, { ...go, useSignature: t > 5.02 && t < 5.1 }, null);
      host.drainEvents((e) => hd.onRaceEvent(e));
      while (quick.length && quick[0][0] <= now) quick.shift()![1]();
      while (slow.length && slow[0][0] <= now) slow.shift()![1]();
      client.drainEvents((e) => {
        if (e.type === 'hit' && e.effect?.kind === 'boostCut') cutAt = t;
      });
      if (client.karts[0].boostTime > 1) {
        boosted = true;
        if (cutAt >= 0) after++;
      }
      // Le délai passé, un nouveau boost donné par l'hôte est de nouveau suivi.
      if (cutAt > 0 && Math.abs(t - cutAt - NET_BOOST_CUT_GRACE - 0.5) < DT / 2) host.karts[1].applyBoost(1.5, 1.3);
      if (cutAt > 0 && t < cutAt + NET_BOOST_CUT_GRACE + 0.4) expect(after, 'aucune relance').toBe(0);
    }
    expect(cutAt).toBeGreaterThan(5);
    expect(boosted).toBe(true);
    expect(after).toBeGreaterThan(0);
  });

  it('données abîmées ou pouvoir inconnu : ignorés sans erreur', () => {
    const w = world('roussel', [[0, 0, 20]]);
    const bad = [{ p: 0, l: 5, x: Number.NaN, y: 0, z: 0, w: 0, a: 0, b: 0, c: 0 }, null, {}] as unknown as GameEvent['fx'];
    w.sys.applyRemote?.({ type: 'signature', racerId: 0, power: 'sig:roussel', fx: bad }, 0);
    w.sys.applyRemote?.({ type: 'signature', racerId: 0, power: 'sig:constructor', fx: bad }, 0);
    w.sys.applyRemote?.({ type: 'signature', racerId: 9, power: 'sig:roussel', fx: bad }, 0);
    expect(w.entities()).toHaveLength(0);
  });
});
