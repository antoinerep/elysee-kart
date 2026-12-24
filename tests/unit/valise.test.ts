/** Grosse Valise et cage dorée (agent-ai-gameplay ; règles : docs/objets-2.md §2.1, §4 et §10.3). */
import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import type { GameEvent, ItemKind, RacerState, TrackData } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { createBotBrain } from '../../src/ai/BotDriver';
import { createRng } from '../../src/ai/rng';
import { CHARACTERS } from '../../src/data/characters';
import { createItemSystem } from '../../src/items/ItemSystem';
import { getHazards } from '../../src/items/hazards';
import { itemWeights } from '../../src/items/roulette';
import { SUITCASE_CAGED, SUITCASE_GUARD, SUITCASE_NONE, type SuitcaseSystem } from '../../src/items/suitcase';
import * as I from '../../src/items/itemTuning';
import { resolveKartCollisions } from '../../src/physics/collisions';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { TRACK_REGISTRY } from '../../src/track/registry';
import { makeContext, makeRacer, straightTrack } from './aiHelpers';
import { gi, glideTrack } from './helpers/glideTrack';

const DT = T.FIXED_DT;
type Inner = { suitcase: Pick<SuitcaseSystem, 'cage'> & { rng: () => number } };

function setup(n: number, track: TrackData = straightTrack(), opts: { seed?: number; weight?: number } = {}) {
  const events: GameEvent[] = [];
  const karts: Kart[] = [];
  const racers: RacerState[] = [];
  for (let i = 0; i < n; i++) {
    const k = new Kart(track, { difficulty: '150cc', stats: { speed: 3, acceleration: 3, handling: 3, weight: opts.weight ?? 3 } });
    k.reset(new Vector3(0, 0, 40 + i * 40), 0);
    karts.push(k);
    const r = makeRacer(i, k, 'attal');
    r.rank = n - i;
    r.input.throttle = 1;
    racers.push(r);
  }
  const ctx = makeContext(track, racers, '150cc');
  ctx.raceTime = 60;
  ctx.seed = opts.seed;
  ctx.emit = (e) => void events.push(e);
  const sys = createItemSystem(ctx, { seed: 3 });
  const box = (sys as unknown as Inner).suitcase;
  const step = (seconds: number, each?: () => void): void => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      karts.forEach((k, j) => k.step(DT, racers[j].input));
      sys.update(DT, ctx);
      ctx.raceTime += DT;
      each?.();
    }
  };
  const press = (r: RacerState): void => {
    r.input.useItem = true;
    step(DT);
    r.input.useItem = false;
    step(DT);
  };
  /** Donne une Valise au kart 0 et l'ouvre ; `win` impose le tirage. */
  const open = (win: boolean): void => {
    box.rng = () => (win ? 0 : 0.999);
    racers[0].item = 'valise';
    step(DT);
    press(racers[0]);
  };
  const lap = (): void => karts.forEach((k, i) => k.position.z > 1700 && k.reset(new Vector3(0, 0, 40 + i * 40), 0));
  return { track, karts, racers, ctx, sys, box, events, step, press, open, lap };
}

describe('Grosse Valise — tirage', () => {
  it('3000 ouvertures : 64 à 69,5 % de gains, pour chaque pilote pareil ; jamais deux cages de suite', () => {
    // Même graine, pilotes différents : même suite de résultats.
    const wins = [1, 2, 3].map((seed) => {
      const rng = createRng(seed ^ 0x7a115e);
      let n = 0;
      for (let i = 0; i < 3000; i++) if (rng() < I.VALISE_WIN_CHANCE) n++;
      return n / 3000;
    });
    for (const w of wins) {
      expect(w).toBeGreaterThan(0.64);
      expect(w).toBeLessThan(0.695);
    }
    const outcomes = (char: string): boolean[] => {
      const s = setup(1, straightTrack(), { seed: 77 });
      s.racers[0].character = CHARACTERS.find((c) => c.id === char)!;
      const out: boolean[] = [];
      for (let i = 0; i < 40; i++) {
        s.karts[0].reset(new Vector3(0, 0, 40), 0);
        s.racers[0].item = 'valise';
        const before = s.events.length;
        s.step(DT);
        s.press(s.racers[0]);
        s.step(I.VALISE_REVEAL + 0.1);
        out.push(s.events.slice(before).some((e) => e.type === 'boost' && e.power === 'valise'));
        s.step(7);
      }
      return out;
    };
    const a = outcomes('philippe');
    expect(outcomes('sarkozy')).toEqual(a);
    expect(a).toContain(false);
    for (let i = 1; i < a.length; i++) expect(a[i] || a[i - 1], `ouverture ${i}`).toBe(true);
  });

  it('après une cage, la Valise suivante est annoncée sûre et gagne', () => {
    const s = setup(1);
    s.open(false);
    s.step(6.5);
    s.racers[0].item = 'valise';
    s.step(DT);
    expect(getHazards(s.track)?.suitcaseSure?.[0]).toBe(true);
    s.box.rng = () => 0.999;
    s.press(s.racers[0]);
    s.step(0.7);
    expect(s.karts[0].boosting).toBe(true);
    s.step(6);
    s.racers[0].item = 'valise';
    s.step(DT);
    expect(getHazards(s.track)?.suitcaseSure?.[0]).toBe(s.karts[0].cageCount > 0 && s.ctx.raceTime < 60 + 0.6 + 5 + T.CAGE_COOLDOWN);
  });

  it('table : jamais au 1er, ni en arène, ni au tutoriel ; chaque ligne fait 100', () => {
    const at = I.ITEM_ORDER.indexOf('valise');
    const w: number[] = [];
    for (let rank = 1; rank <= 8; rank++) {
      expect(I.ITEM_WEIGHTS_BY_RANK[rank - 1].reduce((a, b) => a + b, 0), `rang ${rank}`).toBe(100);
      itemWeights(rank, 100, false, w, 3);
      expect(w[at] > 0).toBe(rank > 1);
      itemWeights(rank, 100, false, w, 3, 8, true);
      expect(w[at]).toBe(0);
      itemWeights(rank, 100, false, w, 3, 8, false, false, true);
      expect(w[at]).toBe(0);
    }
  });
});

describe('Grosse Valise — ouverture', () => {
  it('gagnée : suspense de 0,6 s sans effet, puis boost de 5 s, herbe ignorée', () => {
    const s = setup(1);
    s.step(5);
    s.open(true);
    s.step(I.VALISE_REVEAL - 0.05);
    expect(s.karts[0].boosting).toBe(false);
    s.step(0.1);
    expect(s.karts[0].boostMult).toBe(I.VALISE_BOOST_MULT);
    let t = 0;
    s.step(6, () => (t += s.karts[0].boosting ? DT : 0));
    expect(t).toBeGreaterThan(4.85);
    expect(t).toBeLessThan(5.05);
    expect(s.events.filter((e) => e.label === I.VALISE_WIN_LABEL)).toHaveLength(1);
    expect(s.karts[0].cageCount).toBe(0);
  });

  it('fusée ou étoile en cours : refusée, gardée en main', () => {
    const s = setup(1);
    s.karts[0].startStar(3);
    s.open(true);
    expect(s.racers[0].item).toBe('valise');
    expect(s.events.some((e) => e.label === I.VALISE_REFUSED)).toBe(true);
  });

  it('une boîte la remplace par une nouvelle roulette', () => {
    const track = straightTrack();
    track.itemBoxes = [new Vector3(0, 0, 80)];
    const s = setup(1, track);
    s.racers[0].item = 'valise';
    s.step(4);
    expect(s.racers[0].item !== 'valise' || s.racers[0].rouletteTime > 0 || s.events.some((e) => e.type === 'itemGet')).toBe(true);
    expect(s.events.some((e) => e.type === 'itemGet')).toBe(true);
  });

  it('ligne franchie pendant le suspense : rien ne se passe', () => {
    const s = setup(1);
    s.open(false);
    s.racers[0].finished = true;
    s.step(2);
    expect(s.karts[0].cageCount).toBe(0);
    expect(s.karts[0].boosting).toBe(false);
  });

  it('en vol plané : armée, elle s’ouvre au poser', () => {
    const s = setup(1, glideTrack({ launchUp: 18, glide: { landingZ: 330 } }));
    s.karts[0].reset(new Vector3(0, 0, 60), 0);
    s.box.rng = () => 0;
    let armed = false;
    s.step(14, () => {
      if (s.karts[0].glideFlight && !armed) {
        armed = true;
        s.racers[0].item = 'valise';
        s.racers[0].input.useItem = true;
      } else s.racers[0].input.useItem = false;
      if (s.karts[0].glideFlight && s.karts[0].boosting && s.events.some((e) => e.label === I.VALISE_WIN_LABEL)) throw new Error('ouverte en vol');
    });
    expect(armed).toBe(true);
    expect(s.events.some((e) => e.label === I.VALISE_ARMED)).toBe(true);
    expect(s.events.some((e) => e.label === I.VALISE_WIN_LABEL)).toBe(true);
  });
});

describe('Cage dorée', () => {
  for (const [duration, weight] of [[5, 1], [5, 5], [3, 1], [3, 5]] as const) {
    it(`${duration} s, poids ${weight} : durée exacte, arrêt en 0,3 s, sortie à 60 % face à la piste`, () => {
      const s = setup(1, straightTrack(), { weight });
      s.step(5);
      expect(s.box.cage(0, duration, 0)).toBe(true);
      let t = 0;
      let stop = -1;
      let peak = 0;
      s.step(duration + 1, () => {
        const k = s.karts[0];
        if (k.cageTime > 0) {
          t += DT;
          if (stop < 0 && k.speed < 0.01) stop = t;
          peak = Math.max(peak, getHazards(s.track)?.cageLift?.[0] ?? 0);
        } else if (k.cageGuard > T.CAGE_PROTECT_TIME - 0.03) {
          expect(k.speed).toBeGreaterThan(0.58 * k.currentMaxSpeed);
          expect(k.speed).toBeLessThan(0.7 * k.currentMaxSpeed);
          expect(Math.abs(k.yaw)).toBeLessThan(0.01);
        }
      });
      expect(Math.abs(t - duration)).toBeLessThan(0.05);
      expect(stop).toBeLessThan(T.CAGE_STOP_TIME + 0.02);
      expect(peak).toBeCloseTo(T.CAGE_LIFT, 1);
      expect(s.events.filter((e) => e.type === 'cage').map((e) => e.count)).toEqual([1, 0]);
    });
  }

  it('un autre kart traverse la place du kart en cage sans rien perdre, dans les deux sens', () => {
    const s = setup(2);
    s.step(3);
    s.karts[1].reset(new Vector3(0, 0, s.karts[0].position.z - 60), 0);
    s.box.cage(0, 5, 0);
    s.step(1);
    let min = Infinity;
    let slow = Infinity;
    const x = s.karts[0].position.x;
    s.step(3.5, () => {
      resolveKartCollisions(s.karts);
      min = Math.min(min, s.karts[0].position.distanceTo(s.karts[1].position));
      slow = Math.min(slow, s.karts[1].speed);
    });
    expect(min).toBeLessThan(0.8);
    expect(slow).toBeGreaterThan(8);
    expect(s.karts[1].speed).toBeGreaterThan(20);
    expect(s.karts[0].position.x).toBeCloseTo(x, 2);
  });

  it('rien ne l’atteint, pendant ni juste après ; ensuite il redevient ordinaire', () => {
    const s = setup(1);
    s.step(3);
    s.box.cage(0, 3, 0);
    s.step(1);
    const k = s.karts[0];
    const hit = (): void => {
      k.applySpinout(1, 0.5);
      k.applySlip(1, 0.5);
      k.applySlow(1, 0.5);
      k.push(new Vector3(20, 0, 0));
      k.applyGripMult(1, 0.3);
      k.applyBoost(1, 1.4);
    };
    hit();
    expect([k.spinoutTime, k.slipTime, k.slowTime, k.boostTime]).toEqual([0, 0, 0, 0]);
    k.resetToTrack();
    expect(k.cageTime).toBeGreaterThan(1.9);
    s.step(2.1);
    expect(k.cageGuard).toBeGreaterThan(1.3);
    k.applySpinout(1, 0.5);
    expect(k.spinoutTime).toBe(0);
    s.step(1.6);
    k.applySpinout(1, 0.5);
    expect(k.spinoutTime).toBeGreaterThan(0);
  });

  it('objet et pouvoir gardés en main pendant la cage', () => {
    const s = setup(1);
    s.step(2);
    s.box.cage(0, 3, 0);
    s.step(1);
    s.racers[0].item = 'coalition';
    s.racers[0].signatureCharge = 1;
    s.racers[0].input.useItem = s.racers[0].input.useSignature = true;
    s.step(0.5);
    expect(s.racers[0].item).toBe('coalition');
    expect(s.racers[0].signatureCharge).toBe(1);
  });

  it('pas de seconde cage pendant 20 s', () => {
    const s = setup(1);
    s.box.cage(0, 3, 0);
    s.step(3.5);
    expect(s.box.cage(0, 3, 0)).toBe(false);
    s.step(19, s.lap);
    expect(s.box.cage(0, 3, 0)).toBe(false);
    s.step(1, s.lap);
    expect(s.box.cage(0, 3, 0)).toBe(true);
  });

  it('demandée en l’air ou en vol plané : commence au sol ; après une chute : annulée', () => {
    for (const glide of [undefined, { landingZ: 330 }]) {
      const s = setup(1, glideTrack({ launchUp: 18, glide }));
      s.karts[0].reset(new Vector3(0, 0, 60), 0);
      let asked = false;
      let early = false;
      s.step(14, () => {
        const k = s.karts[0];
        if (!asked && k.airborne) asked = s.box.cage(0, 3, 0);
        if (k.cageTime > 0 && k.cageTime > 3 - 2 * DT) early ||= !k.grounded;
      });
      expect(asked).toBe(true);
      expect(early).toBe(false);
      expect(s.karts[0].cageCount).toBe(1);
    }
    const s = setup(1, glideTrack({ launchUp: 18, gap: [170, 1900] }));
    s.karts[0].reset(new Vector3(0, 0, 60), 0);
    let asked = false;
    s.step(8, () => {
      if (!asked && s.karts[0].airborne) asked = s.box.cage(0, 3, 0);
      if (asked && s.karts[0].respawnTime > 0) s.racers[0].input.throttle = 0;
    });
    expect(asked).toBe(true);
    expect(s.karts[0].cageCount).toBe(0);
  });

  it('un boost en cours s’arrête, l’avertissement laisse rouler', () => {
    const s = setup(1);
    s.step(4);
    s.karts[0].applyBoost(4, 1.4);
    s.box.cage(0, 3, 1.2);
    s.step(1.1);
    expect(s.karts[0].speed).toBeGreaterThan(25);
    s.step(0.3);
    expect(s.karts[0].cageTime).toBeGreaterThan(0);
    expect(s.karts[0].boosting).toBe(false);
  });

  it('état publié : cage, protection, puis rien', () => {
    const s = setup(1);
    s.step(1);
    s.box.cage(0, 3, 0);
    const code = (): number | undefined => getHazards(s.track)?.suitcase?.[0];
    s.step(1);
    expect(code()).toBe(SUITCASE_CAGED);
    expect(getHazards(s.track)?.blasts?.[0]?.kind).toBe('cage');
    s.step(2.5);
    expect(code()).toBe(SUITCASE_GUARD);
    s.step(1.5);
    expect(code()).toBe(SUITCASE_NONE);
  });
});

// Aucune cage sur un circuit dont la liste d'objets exclut la valise (Les Marches du pouvoir).
describe('Cage dorée — sortie sur tous les circuits', () => {
  for (const entry of TRACK_REGISTRY.filter((e) => e.meta.id !== 'test' && e.create && e.meta.id !== 'marches')) {
    it(`${entry.meta.id} : tous les 20 m, au bord, de travers : sur la chaussée, face à la piste`, () => {
      const track = entry.create!();
      const k = new Kart(track, { difficulty: '150cc' });
      const p = new Vector3();
      const tan = new Vector3();
      let n = 0;
      for (let s = 0; s < track.length; s += 20) {
        track.centerline.getPointAt(s / track.length, p);
        track.centerline.getTangentAt(s / track.length, tan);
        const side = n % 2 ? 1 : -1;
        const lat = side * (track.wallHalfWidth - T.KART_RADIUS - 0.3);
        const x = p.x - tan.z * lat;
        const z = p.z + tan.x * lat;
        const g = track.sampleGround(x, z);
        if (!g || Math.abs(g.height - p.y) > 1.5) continue;
        k.reset(new Vector3(x, g.height, z), Math.atan2(tan.x, tan.z) + side * 1.2);
        for (let i = 0; i < 12; i++) k.step(DT, gi({ throttle: 1 }));
        if (!k.cageReady || !k.startCage(1.5)) continue;
        n++;
        while (k.cageTime > 0) k.step(DT, gi({ throttle: 1 }));
        const pr = track.project(k.position);
        expect(Math.abs(pr.lateral), `${s} m`).toBeLessThanOrEqual(track.roadHalfWidth + 0.1);
        expect(Math.sin(k.yaw) * pr.tangent.x + Math.cos(k.yaw) * pr.tangent.z, `${s} m`).toBeGreaterThan(0.97);
        expect(track.sampleGround(k.position.x, k.position.z), `${s} m`).toBeTruthy();
      }
      expect(n).toBeGreaterThan(track.length / 60);
    });
  }
});

describe('Grosse Valise — courses de bots', () => {
  for (const mode of ['simple', 'teams', 'relais', 'douze'] as const) {
    it(`${mode} : ouvertures, gains et cages, tous les karts repartent`, () => {
      const seen = { use: 0, win: 0, cage: 0, out: 0 };
      const rm: RaceManager = new RaceManager(
        new Scene(),
        TRACK_REGISTRY.find((e) => e.meta.id === 'berlin')!.create!(),
        {
          playerCharacterId: 'philippe', difficulty: '150cc', demo: true, seed: 5, skipCountdown: true,
          ...(mode === 'teams' ? { teams: ['auto' as const] } : mode === 'relais' ? { relais: { partnerId: 'attal' } } : mode === 'douze' ? { bots: 11 } : {}),
        },
        { createBotBrain, createItemSystem },
      );
      for (let i = 0; i < 70 / DT; i++) {
        if (i % 1200 === 600) for (const r of rm.racers) if (!r.finished) r.item = 'valise' as ItemKind;
        rm.step(DT, rm.player.input);
        rm.drainEvents((e) => {
          if (e.type === 'itemUse' && e.power === 'valise') seen.use++;
          if (e.type === 'boost' && e.power === 'valise') seen.win++;
          if (e.type === 'cage') seen[e.count ? 'cage' : 'out']++;
        });
      }
      expect(seen.use).toBeGreaterThan(20);
      expect(seen.win).toBeGreaterThan(seen.cage);
      expect(seen.cage).toBeGreaterThan(2);
      expect(seen.cage - seen.out).toBeLessThanOrEqual(3);
      // Personne ne reste planté : chacun avance dans les 12 s qui suivent (cage en cours comprise).
      const from = rm.racers.map((r) => r.progress);
      for (let i = 0; i < 12 / DT; i++) rm.step(DT, rm.player.input);
      rm.racers.forEach((r, i) => expect(r.finished || r.progress > from[i] + 60, `${mode} kart ${i}`).toBe(true));
    });
  }
});
