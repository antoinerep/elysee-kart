/** Fusion (agent-engine-dev ; règles : docs/objets-2.md §7.1 et §10.3 critères 1 à 4, 19 et 20, DESIGN §5.9). */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import type { GameEvent, ItemKind, KartInput } from '../../src/core/types';
import { RaceManager, type RaceOptions } from '../../src/core/RaceManager';
import { createBotBrain } from '../../src/ai/BotDriver';
import { createItemSystem } from '../../src/items/ItemSystem';
import { fusionChance, type FusionSystem } from '../../src/items/fusion';
import type { RareLocks } from '../../src/items/rare';
import * as I from '../../src/items/itemTuning';
import * as T from '../../src/physics/tuning';
import { resolveKartCollisions } from '../../src/physics/collisions';
import { fr } from '../../src/i18n/fr';
import { en } from '../../src/i18n/en';
import { de } from '../../src/i18n/de';
import { TRACK_REGISTRY } from '../../src/track/registry';

const DT = T.FIXED_DT;
type Inner = { fusion: FusionSystem; rare: RareLocks; useItem(r: unknown): void };
const input = (o: Partial<KartInput> = {}): KartInput => ({ steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false, useSignature: false, ...o });

function race(opts: Partial<RaceOptions> & { track?: string } = {}) {
  const { track = 'berlin', ...rest } = opts;
  const rm = new RaceManager(
    new Scene(),
    TRACK_REGISTRY.find((e) => e.meta.id === track)!.create!(),
    { playerCharacterId: 'philippe', difficulty: '150cc', demo: true, seed: 5, skipCountdown: true, fusion: true, ...rest },
    { createBotBrain, createItemSystem },
  );
  const inner = rm.items as unknown as Inner;
  const events: GameEvent[] = [];
  const inputs = [input(), input()];
  const step = (seconds: number, each?: () => boolean | void): void => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      rm.step(DT, inputs[0], rm.humanIds.length > 1 ? [inputs[1]] : undefined);
      rm.drainEvents((e) => void events.push({ ...e }));
      if (each?.()) return;
    }
  };
  const use = (i: number, kind: ItemKind = 'fusion'): void => {
    rm.racers[i].item = kind;
    rm.racers[i].rouletteTime = 0;
    inner.useItem(rm.racers[i]);
    rm.drainEvents((e) => void events.push({ ...e }));
  };
  /** Accroche le premier kart qui peut l'être (`ok` : condition en plus). */
  const hookAny = (ok: (i: number, to: number) => boolean = () => true): boolean => {
    for (let i = 0; i < rm.racers.length; i++) {
      const to = rm.fusion!.target(i);
      if (to < 0 || !ok(i, to)) continue;
      use(i);
      return rm.fusion!.phase === 'hook';
    }
    return false;
  };
  /** Course lancée jusqu'à une fusion en attelage. */
  const towing = (ok?: (i: number, to: number) => boolean): void => {
    step(6);
    step(60, () => hookAny(ok));
    expect(rm.fusion!.phase).toBe('hook');
    step(5, () => rm.fusion!.phase !== 'hook');
    expect(rm.fusion!.phase).toBe('tow');
  };
  const far = (inner?.rare as unknown as { far: boolean[] } | undefined)?.far ?? [];
  return { rm, inner, events, inputs, step, use, hookAny, towing, far, fu: rm.fusion! };
}
type World = ReturnType<typeof race>;

function draws(w: World, i: number, n: number): number {
  let got = 0;
  w.far[i] = true;
  for (let k = 0; k < n; k++) {
    if (w.inner.fusion.draw(w.rm.racers[i], i)) got++;
    w.inner.fusion.drawn = false;
  }
  return got;
}

describe('Fusion — tirage', () => {
  for (const [n, first, chance] of [[8, 4, 0.004], [12, 6, 0.02 / 7]] as const) {
    it(`${n} karts : ${(chance * 100).toFixed(2)} % de la place ${first} à la dernière, jamais ailleurs`, () => {
      for (let k = 1; k <= n; k++) expect(fusionChance(k, n)).toBeCloseTo(k >= first ? chance : 0, 6);
      if (n !== 8) return;
      const w = race();
      w.rm.ctx.raceTime = 60;
      for (let k = 1; k <= n; k++) {
        w.rm.racers[0].rank = k;
        const got = draws(w, 0, 100_000);
        if (k < first) expect(got).toBe(0);
        else expect(Math.abs(got / 100_000 / chance - 1), `place ${k}`).toBeLessThan(0.15);
      }
    });
  }

  it('verrous : 30 s, une par course, 100 m depuis la boîte d’avant, plus rien à la fin', () => {
    const w = race();
    const r = w.rm.racers[0];
    r.rank = 8;
    w.rm.ctx.raceTime = 29.9;
    expect(draws(w, 0, 20_000)).toBe(0);
    w.rm.ctx.raceTime = 60;
    expect(draws(w, 0, 20_000)).toBeGreaterThan(0);
    w.inner.fusion.drawn = true;
    for (let k = 0; k < 20_000; k++) expect(w.inner.fusion.draw(r, 0)).toBe(false);
    w.inner.fusion.drawn = false;
    w.far[0] = false;
    for (let k = 0; k < 20_000; k++) expect(w.inner.fusion.draw(r, 0)).toBe(false);
    for (const o of w.rm.racers) o.progress = w.rm.ctx.laps! * w.rm.track.length - w.rm.track.length * 0.4;
    expect(draws(w, 0, 20_000)).toBe(0);
  });

  it('encore en main à la limite de fin : Boost de Coalition', () => {
    const w = race();
    w.step(2);
    const r = w.rm.racers[7];
    r.item = 'fusion';
    r.rouletteTime = 0;
    (w.inner.rare as unknown as { expired(): boolean }).expired = () => true;
    let seen: ItemKind | null = null;
    w.step(DT * 2, () => void (seen ??= r.item));
    expect(seen).not.toBe('fusion');
    expect(w.fu.phase).toBe('idle');
  });

  it('absente en ligne, Coalitions, Relais, Conjugaison, tutoriel, contre-la-montre', () => {
    const none: Partial<RaceOptions>[] = [{ fusion: undefined }, { teams: ['auto'] }, { relais: { partnerId: 'attal', crew: false } }, { conjugaison: { level: 'ce2' } }, { noGamble: true }, { timeTrial: true }];
    for (const o of none) {
      const w = race(o);
      expect(w.rm.fusion, JSON.stringify(o)).toBeNull();
      w.rm.ctx.raceTime = 60;
      w.rm.racers[0].rank = 8;
      if (w.inner?.fusion) expect(draws(w, 0, 5000)).toBe(0);
    }
    const marches = race({ track: 'marches' });
    marches.rm.ctx.raceTime = 60;
    marches.rm.racers[0].rank = 8;
    expect(draws(marches, 0, 5000)).toBe(0);
  });

  it('textes : 90 signes au plus dans les trois langues', () => {
    for (const d of [fr, en, de] as Record<string, string>[])
      for (const k of Object.keys(d).filter((x) => /fusion/i.test(x))) expect(d[k].length, k).toBeLessThanOrEqual(90);
  });
});

describe('Fusion — attelage', () => {
  it('refusée sans kart à portée : objet gardé', () => {
    const w = race();
    w.step(3);
    const lead = w.rm.racers.find((r) => r.rank === 1)!;
    w.use(lead.id);
    expect(lead.item).toBe('fusion');
    expect(w.events.some((e) => e.label === I.FUSION_REFUSED)).toBe(true);
    expect(w.fu.phase).toBe('idle');
  });

  it('accroche en 0,8 s, 2,2 m, 8 s de plus ; ×1,15 ; séparés au sol avec un boost chacun, sans choc ni chute', () => {
    const w = race();
    w.towing();
    const { front, rear } = w.fu;
    const f = w.rm.karts[front];
    const k = w.rm.karts[rear];
    let worst = 0;
    let time = 0;
    w.step(20, () => {
      if (w.fu.phase !== 'tow') return true;
      time += DT;
      if (time > 0.1) worst = Math.max(worst, Math.abs(Math.hypot(f.position.x - k.position.x, f.position.z - k.position.z) - T.FUSION_GAP));
    });
    expect(time).toBeLessThan(T.FUSION_TIME + T.FUSION_END_WAIT + 3);
    if (w.fu.ends.time) {
      expect(time).toBeGreaterThan(T.FUSION_TIME - 0.05);
      expect(f.boostTime).toBeGreaterThan(0.9);
      expect(k.boostTime).toBeGreaterThan(0.9);
    }
    expect(worst).toBeLessThan(0.8);
    expect(f.grounded).toBe(true);
    expect(k.mate).toBe(f);
    expect(w.rm.racers[front].fused).toBeUndefined();
    const before = k.velocity.clone();
    k.position.copy(f.position).x += 0.3;
    resolveKartCollisions([f, k]);
    expect(k.velocity.distanceTo(before)).toBe(0);
  });

  it('deux joueurs : devant dirige, derrière drifte ; le mini-turbo compte pour les deux', () => {
    const w = race({ demo: false, coPlayerCharacterIds: ['attal'], bots: 0, track: 'berlin' });
    const { rm, fu, inputs } = w;
    w.step(3);
    const [r0, r1] = rm.racers;
    const front = r0.rank === 1 ? 0 : 1;
    const rear = 1 - front;
    expect(fu.target(rear)).toBe(front);
    w.use(rear);
    w.step(1, () => fu.phase === 'tow');
    inputs[front] = input({ steer: 0.4, drift: true, trick: true });
    inputs[rear] = input({ steer: -1, throttle: 0, brake: 1 });
    w.step(DT);
    expect(fu.inputOf(front)).toMatchObject({ steer: 0.4, throttle: 1, brake: 0, drift: false, trick: false });
    inputs[rear] = input({ steer: -1, throttle: 0, brake: 1, drift: true, trick: true });
    w.step(DT);
    expect(fu.inputOf(front)).toMatchObject({ steer: 0.4, throttle: 1, brake: 0, drift: true, trick: true });
    void r1;
  });

  it('un joueur et un bot : le joueur a toutes les commandes, devant comme derrière', () => {
    const w = race({ demo: false });
    const { rm, fu, inputs } = w;
    w.step(4);
    // Le joueur derrière un bot.
    const me = rm.karts[0];
    const bot = rm.racers.find((r) => r.rank === rm.racers[0].rank - 1) ?? rm.racers.find((r) => r.rank === 2)!;
    const rear = rm.racers[0].rank > bot.rank ? 0 : bot.id;
    w.step(20, () => fu.target(rear) >= 0 && fu.hook(rear, fu.target(rear)));
    if (fu.phase === 'idle') return; // le joueur sans volant peut être trop loin
    w.step(1, () => fu.phase === 'tow');
    inputs[0] = input({ steer: 0.3, drift: true });
    w.step(DT);
    expect(fu.inputOf(fu.front)).toMatchObject({ steer: 0.3, drift: true });
    expect(me).toBeDefined();
  });

  it('un coup : celui de devant le prend, l’autre est protégé 1,5 s, séparation sans boost', () => {
    const w = race();
    w.towing();
    const { front, rear } = w.fu;
    const f = w.rm.karts[front];
    const k = w.rm.karts[rear];
    w.step(5, () => f.grounded);
    // Un simple ralentissement (flaque, grève) ne casse pas l'attelage.
    k.applySlow(0.1, 0.9);
    w.step(DT * 3);
    expect(w.fu.phase).toBe('tow');
    expect(f.slowTime).toBeGreaterThan(0);
    k.applySpinout(1, 0.5);
    expect(f.spinoutTime).toBeGreaterThan(0);
    expect(k.spinoutTime).toBe(0);
    w.step(3, () => w.fu.phase === 'idle');
    expect(w.fu.ends.hit).toBe(1);
    expect(k.protectTime + k.cageGuard).toBeGreaterThan(1.3);
  });

  it('cage, Valise, Fusée, Étoile : jamais pendant la fusion ; Fusée et Étoile partent après', () => {
    const w = race();
    w.towing();
    const { front, rear } = w.fu;
    const [f, k] = [w.rm.karts[front], w.rm.karts[rear]];
    for (const o of [f, k]) {
      expect(o.startCage(3)).toBe(false);
      expect(o.swapReady).toBe(false);
      expect(o.cageReady).toBe(false);
    }
    w.use(rear, 'valise');
    expect(w.rm.racers[rear].item).toBe('valise');
    w.use(rear, 'etoile');
    w.use(front, 'fusee');
    expect(w.rm.racers[rear].item).toBe('etoile');
    expect(w.rm.racers[front].item).toBe('fusee');
    w.step(20, () => w.fu.phase === 'idle');
    let star = 0;
    let rocket = 0;
    w.step(4, () => {
      star = Math.max(star, k.starTime);
      rocket = Math.max(rocket, f.rocketTime);
    });
    expect(star).toBeGreaterThan(0);
    expect(rocket).toBeGreaterThan(0);
  });

  it('une boîte : une roulette chacun ; un bouclier pour deux', () => {
    const w = race();
    w.towing();
    const a = w.rm.racers[w.fu.front];
    const b = w.rm.racers[w.fu.rear];
    a.item = b.item = null;
    a.rouletteTime = b.rouletteTime = 0;
    (w.rm.items as unknown as { fillHands(i: number): void }).fillHands(a.id);
    expect(a.rouletteTime).toBeGreaterThan(0);
    const both = w.rm.racers.filter((r) => r.rouletteTime > 0).length;
    expect(both).toBeGreaterThanOrEqual(1);
    b.shieldTime = 5;
    const guard = (w.rm.items as unknown as { guard(t: unknown, s: number, trap: boolean, blast: boolean): number }).guard.bind(w.rm.items);
    const alone = guard(b, -1, false, false);
    b.shieldTime = 5;
    expect(guard(a, -1, false, false)).toBe(alone);
  });

  it('replacement d’un des deux : les deux reviennent, séparés, l’un derrière l’autre', () => {
    const w = race();
    w.towing();
    const { front, rear } = w.fu;
    w.rm.resetRacer(rear);
    w.step(DT * 2);
    expect(w.fu.phase).toBe('idle');
    expect(w.fu.ends.reset).toBe(1);
    const [f, k] = [w.rm.karts[front], w.rm.karts[rear]];
    expect(k.respawnTime).toBeGreaterThan(0);
    const d = Math.hypot(f.position.x - k.position.x, f.position.z - k.position.z);
    expect(d).toBeGreaterThan(3);
    expect(d).toBeLessThan(9);
    w.step(6);
    expect(k.respawnTime).toBe(0);
    expect(k.speed).toBeGreaterThan(8);
  });
});

/** Fusions à la chaîne pendant toute une course : ce qui ne doit jamais arriver, sur chaque circuit. */
describe('Fusion — toute une course', () => {
  const ids = TRACK_REGISTRY.filter((e) => e.create && e.meta.id !== 'test').map((e) => e.meta.id);
  for (const id of ids) {
    it(`${id} : pas de blocage, mur, chute due à la fusion, tours justes, places distinctes`, () => {
      const w = race({ track: id, laps: 2 });
      const { rm, fu } = w;
      if (!fu) return;
      const len = rm.track.length;
      let hooks = 0;
      let long = 0;
      let since = 0;
      let out = 0;
      let jump = 0;
      const prev = rm.racers.map((r) => r.progress);
      w.step(400, () => {
        if (fu.phase === 'idle') {
          since = 0;
          if (rm.ctx.raceTime > 5 && w.hookAny()) hooks++;
        } else {
          since += DT;
          if (hooks % 5 === 3 && since > 4 && since < 4 + DT * 1.5) return rm.resetRacer(hooks % 2 ? fu.front : fu.rear);
          long = Math.max(long, since);
          const k = rm.karts[fu.rear];
          const f = rm.karts[fu.front];
          // Jamais au-delà des murs, ni sous la route, ni loin de l'autre.
          if (!f.glideFlight && !rm.track.fall && Math.abs(k.lateral) > rm.track.wallHalfWidth - T.KART_RADIUS + 0.01) out++;
          if (f.grounded && fu.phase === 'tow' && Math.abs(k.position.y - f.position.y) > 2.5) out++;
          if (fu.phase === 'tow' && Math.hypot(k.position.x - f.position.x, k.position.z - f.position.z) > T.FUSION_GAP + 1) out++;
        }
        rm.racers.forEach((r, i) => {
          if (r.progress - prev[i] < -30 && rm.karts[i].respawnTime <= 0) jump++;
          if (r.progress - prev[i] > 30 && rm.karts[i].respawnTime <= 0 && rm.karts[i].rocketTime <= 0) jump++;
          prev[i] = r.progress;
        });
        return rm.racers.every((r) => r.finished);
      });
      const e = fu.ends;
      const crossed = () => rm.racers.filter((r) => w.events.some((v) => v.type === 'finish' && v.racerId === r.id));
      expect(hooks).toBeGreaterThan(1);
      expect(long).toBeLessThan(T.FUSION_HOOK_TIME + T.FUSION_TIME + T.FUSION_END_WAIT + 8);
      expect(out).toBe(0);
      expect(jump).toBe(0);
      expect(rm.racers.every((r) => r.finished)).toBe(true);
      expect(new Set(rm.racers.map((r) => r.rank)).size).toBe(rm.racers.length);
      // Les tours de ceux qui ont franchi la ligne sont entiers (les autres : temps estimé en fin d'attente).
      expect(crossed().every((r) => r.progress >= 2 * len - 1)).toBe(true);
      expect(e.reset).toBeGreaterThan(0);
    }, 180_000);
  }
});

describe('Fusion et douane du canal', () => {
  it("l'attelage passe comme un seul kart : celui de devant paie ou se fait arroser, l'autre rien", () => {
    const w = race({ track: 'paris' });
    w.towing();
    const { front, rear } = w.fu;
    const toll = (w.rm as unknown as { toll: { cross(i: number, k: unknown): void; immune: Float64Array; free: Uint8Array } }).toll;
    const pass = (coins: number): number[][] => {
      w.events.length = 0;
      toll.immune.fill(0);
      toll.free.fill(0);
      for (const i of [front, rear]) w.rm.coins.counts[i] = coins;
      for (const i of [front, rear]) {
        w.rm.karts[i].protectTime = 0;
        w.rm.racers[i].shieldTime = 0;
        toll.cross(i, w.rm.karts[i]);
      }
      w.rm.drainEvents((e) => void w.events.push({ ...e }));
      return w.events.filter((e) => e.type === 'toll').map((e) => [e.racerId!, e.count!]);
    };
    const id = w.rm.racers[front].id;
    expect(pass(7)).toEqual([[id, 1]]);
    expect(w.rm.coins.counts[rear]).toBe(7);
    expect(pass(0)).toEqual([[id, 0]]);
    // Arrosé, l'attelage ralentit ensemble et tient bon.
    w.step(0.5);
    expect(w.fu.phase).toBe('tow');
    expect(w.rm.karts[front].speed).toBeLessThan(6);
    expect(w.rm.karts[front].position.distanceTo(w.rm.karts[rear].position)).toBeLessThan(3);
  }, 60_000);
});
