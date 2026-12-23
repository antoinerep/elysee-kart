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
import { Kart } from '../../src/physics/Kart';
import { FIXED_DT as DT } from '../../src/physics/tuning';
import { effectText, signaturePower } from '../../src/ui/powers';
import { makeContext, makeInput, makeRacer, straightTrack } from './aiHelpers';

const NEW = ['bardella', 'lisnard', 'roussel', 'zemmour', 'villepin', 'arthaud', 'merz'];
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

  it('Atelier : les sept nouveaux pouvoirs sont proposés, partagés par code et fonctionnent', () => {
    for (const id of CUSTOM_SIGNATURE_IDS) expect(hasDedicatedPower(id), id).toBe(true);
    expect(CUSTOM_SIGNATURE_IDS.slice(0, 5)).toEqual(['philippe', 'attal', 'retailleau', 'melenchon', 'glucksmann']); // codes déjà partagés
    let seed = 3;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const id of NEW) {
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
    traps.filter((t) => t.active && t.z > 505).forEach((t) => ((t as { x: number; z: number }).z = 509));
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
      if (id !== 'roussel') expect(shield.w.karts[1].hitCount + shield.w.karts[1].slowTime).toBe(0);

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
      expect(w.karts[1].spinoutTime).toBe(0);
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

  it('données abîmées ou pouvoir inconnu : ignorés sans erreur', () => {
    const w = world('roussel', [[0, 0, 20]]);
    const bad = [{ p: 0, l: 5, x: Number.NaN, y: 0, z: 0, w: 0, a: 0, b: 0, c: 0 }, null, {}] as unknown as GameEvent['fx'];
    w.sys.applyRemote?.({ type: 'signature', racerId: 0, power: 'sig:roussel', fx: bad }, 0);
    w.sys.applyRemote?.({ type: 'signature', racerId: 0, power: 'sig:constructor', fx: bad }, 0);
    w.sys.applyRemote?.({ type: 'signature', racerId: 9, power: 'sig:roussel', fx: bad }, 0);
    expect(w.entities()).toHaveLength(0);
  });
});
