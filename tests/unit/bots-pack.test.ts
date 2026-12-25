/**
 * Bots au contact des humains (v0.8, src/ai/packControl.ts, docs/BOTS-PACK.md).
 * 1. Contrôleur pur : rôles, répartition multi-humains, bornes, hystérésis, lissage, fin de course, départ.
 * 2. Intégration RaceManager / BotDriver : jamais sur un humain, bornes respectées, tutoriel inchangé.
 * 3. Simulation headless par niveau (humain scripté « moyen » et « lent ») : écart au bot le plus proche avant / après,
 *    ordre des niveaux préservé (50cc perd contre l'humain moyen, Élysée le bat).
 */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import type { Difficulty, RacerState } from '../../src/core/types';
import { PACK_ROLE_FREE, PACK_ROLE_PRESSER, PACK_ROLE_RABBIT, PackController, type PackRacer } from '../../src/ai/packControl';
import * as A from '../../src/ai/aiTuning';
import { FIXED_DT, RUBBERBAND_CAP } from '../../src/physics/tuning';
import { RaceManager } from '../../src/core/RaceManager';
import { createBotBrain } from '../../src/ai/BotDriver';
import { createTestTrack } from '../../src/track/testTrack';
import { TRACK_REGISTRY } from '../../src/track/registry';
import { HUMANS, runPackRace, type PackSimResult } from './helpers/packSim';
import { makeContext, makeRacer } from './aiHelpers';
import { Kart } from '../../src/physics/Kart';

const LEVELS: Difficulty[] = ['50cc', '100cc', '150cc', 'elysee'];
const V = 20; // vitesse de référence des tests du contrôleur : 1 s = 20 m
const L = 1000;

function field(n: number, posSec: number[]): PackRacer[] {
  const out: PackRacer[] = [];
  for (let i = 0; i < n; i++) out.push({ progress: (posSec[i] ?? 0) * V, finished: false });
  return out;
}
function run(pc: PackController, racers: PackRacer[], seconds: number, t0 = 10, laps = 3): void {
  for (let s = 0; s < seconds / FIXED_DT; s++) pc.update(FIXED_DT, t0 + s * FIXED_DT, racers, laps, L, V);
}

describe('PackController — rôles et répartition', () => {
  it('constantes : jamais au-delà de la vitesse physique plafonnée, bornes ≤ 8 %, moins de marge vers le haut en Élysée', () => {
    for (const d of LEVELS) {
      const l = A.BOT_PACK_LEVELS[d];
      expect(1 + l.vmaxUp).toBeLessThanOrEqual(RUBBERBAND_CAP);
      expect(l.vmaxUp).toBeLessThanOrEqual(0.08);
      expect(l.vmaxDown).toBeLessThanOrEqual(0.08);
    }
    expect(A.BOT_PACK_LEVELS.elysee.vmaxUp).toBeLessThan(A.BOT_PACK_LEVELS['50cc'].vmaxUp);
  });

  it('humain seul en tête : 2 poursuivants dans son sillage, aucun lièvre', () => {
    const pc = new PackController(8, 1, '100cc');
    pc.update(FIXED_DT, 10, field(8, [100, 99, 98, 97, 96, 95, 94, 93]), 3, L, V);
    const roles = Array.from(pc.role.slice(1));
    expect(roles.filter((r) => r === PACK_ROLE_PRESSER).length).toBe(2);
    expect(roles.filter((r) => r === PACK_ROLE_RABBIT).length).toBe(0);
    expect(pc.role[1]).toBe(PACK_ROLE_PRESSER);
    expect(pc.role[2]).toBe(PACK_ROLE_PRESSER);
  });

  it('humain seul dernier : 2 lièvres juste devant lui', () => {
    const pc = new PackController(8, 1, '150cc');
    pc.update(FIXED_DT, 10, field(8, [50, 80, 75, 70, 65, 60, 55, 52]), 3, L, V);
    expect(pc.role[7]).toBe(PACK_ROLE_RABBIT);
    expect(pc.role[6]).toBe(PACK_ROLE_RABBIT);
    expect(pc.role[1]).toBe(PACK_ROLE_FREE);
    expect(pc.hi[7]).toBeCloseTo(50 + A.BOT_PACK_LEVELS['150cc'].rabbitFar, 6);
  });

  it('plusieurs humains : bots libres répartis proportionnellement entre le premier et le dernier', () => {
    // 3 humains (ids 0..2) à 100, 70 et 40 s ; 5 bots tous en tête à 120 s.
    const pc = new PackController(8, 3, '100cc');
    const racers = field(8, [100, 70, 40, 121, 122, 123, 124, 125]);
    pc.update(FIXED_DT, 10, racers, 3, L, V);
    const centers: number[] = [];
    for (let i = 3; i < 8; i++) if (pc.role[i] === PACK_ROLE_FREE) centers.push((pc.lo[i] + pc.hi[i]) / 2);
    // 5 bots, tous devant : 1 lièvre par humain (le dernier en a 2, mais un seul bot peut l'être de chaque côté)…
    expect(centers.length).toBeGreaterThanOrEqual(1);
    for (const c of centers) {
      expect(c).toBeGreaterThan(40 - 5);
      expect(c).toBeLessThan(100 + 5);
    }
    // … et après 400 s de simulation où les bots suivent leur effort, chaque humain a un bot à moins de 6 s.
    const pos = [100, 70, 40, 121, 122, 123, 124, 125];
    for (let s = 0; s < 400 / FIXED_DT; s++) {
      pc.update(FIXED_DT, 10 + s * FIXED_DT, racers, 3, 1e6, V);
      for (let i = 0; i < 8; i++) {
        // Humains à V ; bots naturellement 5 % plus rapides, réponse exagérée à l'effort (±30 %) pour converger vite :
        // on teste la logique de répartition, pas l'autorité réelle (bornée, mesurée par la simulation headless).
        const speed = i < 3 ? V : V * (1.05 + 0.3 * pc.effort[i]);
        pos[i] += (speed * FIXED_DT) / V;
        racers[i].progress = pos[i] * V;
      }
    }
    for (let h = 0; h < 3; h++) {
      let best = Infinity;
      for (let b = 3; b < 8; b++) best = Math.min(best, Math.abs(pos[b] - pos[h]));
      expect(best, `humain ${h}`).toBeLessThan(6);
    }
    let between = 0;
    for (let b = 3; b < 8; b++) if (pos[b] < pos[0] && pos[b] > pos[2]) between++;
    expect(between).toBeGreaterThanOrEqual(2);
  });
});

describe('PackController — bornes, hystérésis, lissage', () => {
  it('multiplicateur de vmax toujours dans [1 − vmaxDown, 1 + vmaxUp] (scénarios aléatoires)', () => {
    let seed = 12345;
    const rnd = (): number => {
      seed = (seed * 1103515245 + 12345) >>> 0;
      return seed / 4294967296;
    };
    for (const d of LEVELS) {
      const l = A.BOT_PACK_LEVELS[d];
      const pc = new PackController(8, 2, d);
      const racers = field(8, []);
      for (let s = 0; s < 4000; s++) {
        if (s % 200 === 0) for (const r of racers) r.progress = rnd() * 4000;
        pc.update(FIXED_DT, 10 + s * FIXED_DT, racers, 3, 1e6, V);
        for (let i = 0; i < 8; i++) {
          const m = pc.vmaxMult(i);
          expect(m).toBeGreaterThanOrEqual(1 - l.vmaxDown - 1e-12);
          expect(m).toBeLessThanOrEqual(Math.min(RUBBERBAND_CAP, 1 + l.vmaxUp) + 1e-12);
          expect(Math.abs(pc.effort[i])).toBeLessThanOrEqual(1);
        }
        for (let h = 0; h < 2; h++) expect(pc.effort[h]).toBe(0);
      }
    }
  }, 60000);

  it('hystérésis : pas d’activation juste hors bande, retour au repos seulement bien à l’intérieur', () => {
    const H = A.BOT_PACK_HYSTERESIS;
    const pc = new PackController(2, 1, '150cc');
    const far = A.BOT_PACK_LEVELS['150cc'].rabbitFar;
    // Lièvre à rabbitFar + H/2 devant l'humain : hors bande, mais sous le seuil d'activation.
    const racers = field(2, [100, 100 + far + H / 2]);
    run(pc, racers, 1);
    expect(pc.target[1]).toBe(0);
    // Au-delà de rabbitFar + H : actif, effort visé négatif (lever de pied).
    racers[1].progress = (100 + far + 2 * H) * V;
    run(pc, racers, 0.1);
    expect(pc.target[1]).toBeLessThan(0);
    // Revenu juste sous rabbitFar (dans la bande, pas encore à H à l'intérieur) : reste actif.
    racers[1].progress = (100 + far - H / 2) * V;
    run(pc, racers, 0.1);
    expect(pc.target[1]).toBeLessThan(0);
    // À H à l'intérieur : repos.
    racers[1].progress = (100 + far - 1.5 * H) * V;
    run(pc, racers, 0.1);
    expect(pc.target[1]).toBe(0);
  });

  it('effort lissé (rampe de plusieurs secondes, pas de saut)', () => {
    const pc = new PackController(2, 1, 'elysee');
    const racers = field(2, [100, 140]); // lièvre 40 s devant : effort visé −1
    pc.update(FIXED_DT, 10, racers, 3, L, V);
    expect(pc.target[1]).toBe(-1);
    expect(Math.abs(pc.effort[1])).toBeLessThan(0.01);
    run(pc, racers, A.BOT_PACK_TAU - FIXED_DT);
    expect(pc.effort[1]).toBeGreaterThan(-0.7);
    expect(pc.effort[1]).toBeLessThan(-0.55);
    let prev = pc.effort[1];
    for (let s = 0; s < 600; s++) {
      pc.update(FIXED_DT, 20, racers, 3, L, V);
      expect(Math.abs(pc.effort[1] - prev)).toBeLessThan(FIXED_DT / A.BOT_PACK_TAU + 1e-9);
      prev = pc.effort[1];
    }
  });

  it('50cc : un poursuivant collé à l’humain lève le pied (pas de dépassement immérité) ; Élysée : libre', () => {
    for (const [d, expectEase] of [['50cc', true], ['elysee', false]] as const) {
      const pc = new PackController(2, 1, d);
      const racers = field(2, [100, 99.8]);
      run(pc, racers, 3);
      expect(pc.role[1]).toBe(PACK_ROLE_PRESSER);
      if (expectEase) expect(pc.effort[1]).toBeLessThan(-0.2);
      else expect(pc.effort[1]).toBe(0);
    }
  });

  it('départ naturel, et neutralisé dans le dernier tiers du dernier tour près d’un humain', () => {
    const pc = new PackController(2, 1, '100cc');
    const racers = field(2, [10, 30]);
    pc.update(FIXED_DT, A.BOT_PACK_START_DELAY - 0.5, racers, 3, L, V);
    expect(pc.target[1]).toBe(0);
    // Dernier tour, 80 % : bot à 2.6 s devant (au-delà de rabbitFar) mais < FINAL_TIGHT → pas de modulation.
    const p = (2 + 0.8) * L;
    racers[0].progress = p;
    racers[1].progress = p + 2.6 * V;
    run(pc, racers, 0.5, 100);
    expect(pc.target[1]).toBe(0);
    // Même situation au 1er tour : le lièvre lève le pied.
    racers[0].progress = 0.8 * L;
    racers[1].progress = 0.8 * L + 3.2 * V;
    run(pc, racers, 0.5, 100);
    expect(pc.target[1]).toBeLessThan(0);
  });
});

describe('Intégration RaceManager / BotDriver', () => {
  it('jamais sur un humain, multiplicateurs bornés, effort transmis aux cerveaux', () => {
    const efforts: number[] = [];
    const rm = new RaceManager(
      new Scene(),
      createTestTrack(),
      { playerCharacterId: 'philippe', difficulty: '150cc', skipCountdown: true, laps: 2, coPlayerCharacterIds: ['attal'] },
      {
        createBotBrain: (o) => {
          const b = createBotBrain(o);
          const set = b.setPackEffort?.bind(b);
          b.setPackEffort = (e: number): void => {
            efforts.push(e);
            set?.(e);
          };
          return b;
        },
      },
    );
    expect(rm.pack).not.toBeNull();
    const l = A.BOT_PACK_LEVELS['150cc'];
    for (let i = 0; i < 30 / FIXED_DT; i++) {
      rm.step(FIXED_DT, rm.player.input);
      expect(rm.karts[0].externalSpeedMult).toBe(1);
      expect(rm.karts[1].externalSpeedMult).toBe(1);
      for (let k = 2; k < rm.karts.length; k++) {
        const m = rm.karts[k].externalSpeedMult;
        expect(m).toBeGreaterThanOrEqual(1 - l.vmaxDown - 1e-9);
        expect(m).toBeLessThanOrEqual(1 + l.vmaxUp + 1e-9);
      }
    }
    expect(efforts.length).toBeGreaterThan(0);
    expect(efforts.some((e) => e !== 0)).toBe(true);
  });

  it('tutoriel (botSpeedMult) et packControl: false : rubber-banding historique', () => {
    const t = createTestTrack();
    expect(new RaceManager(new Scene(), t, { playerCharacterId: 'philippe', difficulty: '50cc', botSpeedMult: 0.8 }).pack).toBeNull();
    expect(new RaceManager(new Scene(), t, { playerCharacterId: 'philippe', difficulty: '50cc', packControl: false }).pack).toBeNull();
  });

  it('BotDriver.setPackEffort : borné, NaN ignoré, pilotage fini', () => {
    const track = createTestTrack();
    const k = new Kart(track, { difficulty: '100cc' });
    k.reset(track.spawn.position.clone(), Math.atan2(track.spawn.forward.x, track.spawn.forward.z));
    const r: RacerState = makeRacer(1, k, 'attal');
    r.isPlayer = false;
    const ctx = makeContext(track, [r], '100cc');
    const b = createBotBrain({ difficulty: '100cc', lineOffset: 0, seed: 3, skill: 0.6 });
    for (const e of [5, -5, Number.NaN, 0.7, -0.7]) {
      b.setPackEffort?.(e);
      for (let s = 0; s < 240; s++) {
        b.update(FIXED_DT, r, ctx);
        k.step(FIXED_DT, r.input);
        ctx.raceTime += FIXED_DT;
      }
      expect(Number.isFinite(r.input.throttle) && Number.isFinite(r.input.steer)).toBe(true);
      expect(Number.isFinite(k.position.x)).toBe(true);
    }
  });
});

describe('Simulation headless — humain scripté, avant / après (docs/BOTS-PACK.md)', () => {
  const ids = ['hambourg', 'rome'].filter((id) => TRACK_REGISTRY.some((e) => e.meta.id === id && e.create));
  const results: Record<string, { on: PackSimResult; off: PackSimResult }[]> = {};

  it('circuits de mesure disponibles', () => {
    expect(ids.length).toBeGreaterThanOrEqual(2);
  });

  for (const d of LEVELS) {
    it(`${d} : humain moyen moins esseulé qu’avant`, () => {
      const rows: { on: PackSimResult; off: PackSimResult }[] = [];
      for (const id of ids) {
        const make = TRACK_REGISTRY.find((e) => e.meta.id === id)!.create!;
        const on = runPackRace(make(), d, { profiles: [HUMANS.average], seed: 7, laps: 2 });
        const off = runPackRace(make(), d, { profiles: [HUMANS.average], seed: 7, laps: 2, packControl: false });
        rows.push({ on, off });
        console.info(
          `[pack] ${d} ${id} humain moyen : plus proche ${off.meanNearest.toFixed(2)} → ${on.meanNearest.toFixed(2)} s, ` +
            `seul ${(off.aloneFrac * 100).toFixed(0)} → ${(on.aloneFrac * 100).toFixed(0)} %, place ${off.humanRanks[0]} → ${on.humanRanks[0]}, ` +
            `vmax bots ${on.minMult.toFixed(3)}–${on.maxMult.toFixed(3)}`,
        );
        expect(on.maxMult).toBeLessThanOrEqual(1 + A.BOT_PACK_LEVELS[d].vmaxUp + 1e-9);
        expect(on.minMult).toBeGreaterThanOrEqual(1 - A.BOT_PACK_LEVELS[d].vmaxDown - 1e-9);
      }
      results[d] = rows;
      // Par niveau (une course par circuit, bruitée) : l'humain moyen n'est pas seul la majorité du temps.
      expect(rows.reduce((a, r) => a + r.on.aloneFrac, 0) / rows.length).toBeLessThan(0.5);
    }, 600000);
  }

  it('tous niveaux confondus : bot le plus proche plus près et humain moins souvent seul qu’avant', () => {
    const all = LEVELS.flatMap((d) => results[d] ?? []);
    expect(all.length).toBe(LEVELS.length * ids.length);
    const mean = (f: (r: PackSimResult) => number, k: 'on' | 'off'): number => all.reduce((a, r) => a + f(r[k]), 0) / all.length;
    console.info(
      `[pack] moyenne : plus proche ${mean((r) => r.meanNearest, 'off').toFixed(2)} → ${mean((r) => r.meanNearest, 'on').toFixed(2)} s, ` +
        `seul ${(mean((r) => r.aloneFrac, 'off') * 100).toFixed(0)} → ${(mean((r) => r.aloneFrac, 'on') * 100).toFixed(0)} %`,
    );
    expect(mean((r) => r.meanNearest, 'on')).toBeLessThan(mean((r) => r.meanNearest, 'off'));
    expect(mean((r) => r.aloneFrac, 'on')).toBeLessThan(mean((r) => r.aloneFrac, 'off'));
  });

  it('ordre des niveaux préservé : 50cc perd contre l’humain moyen, Élysée le bat nettement', () => {
    const r50 = results['50cc'];
    const r200 = results.elysee;
    expect(r50 && r200).toBeTruthy();
    // 50cc : l'humain moyen finit devant le bot médian sur chaque circuit, et gagne en moyenne (place ≤ 3).
    let rank50 = 0;
    for (const { on } of r50) {
      const sorted = on.botTimes.slice().sort((a, b) => a - b);
      expect(on.humanTimes[0]).toBeLessThan(sorted[3]);
      rank50 += on.humanRanks[0];
    }
    expect(rank50 / r50.length).toBeLessThanOrEqual(3);
    // Élysée : le meilleur bot devance l'humain moyen d'au moins 5 s sur chaque circuit ; humain hors podium.
    for (const { on } of r200) {
      expect(Math.min(...on.botTimes)).toBeLessThan(on.humanTimes[0] - 5);
      expect(on.humanRanks[0]).toBeGreaterThan(3);
    }
  });

  it('50cc / 100cc : l’humain lent garde des bots au contact', () => {
    const id = ids[0];
    const make = TRACK_REGISTRY.find((e) => e.meta.id === id)!.create!;
    for (const d of ['50cc', '100cc'] as Difficulty[]) {
      const on = runPackRace(make(), d, { profiles: [HUMANS.slow], seed: 7 });
      console.info(`[pack] ${d} ${id} humain lent : plus proche ${on.meanNearest.toFixed(2)} s, seul ${(on.aloneFrac * 100).toFixed(0)} %`);
      expect(on.aloneFrac).toBeLessThan(0.5);
    }
  }, 600000);

  it('2 humains (moyen + lent) : bots entre eux, chacun moins seul qu’avant', () => {
    const id = ids.includes('rome') ? 'rome' : ids[0];
    const make = TRACK_REGISTRY.find((e) => e.meta.id === id)!.create!;
    const opts = { humans: 2, profiles: [HUMANS.average, HUMANS.slow], seed: 7 };
    const on = runPackRace(make(), '50cc', opts);
    const off = runPackRace(make(), '50cc', { ...opts, packControl: false });
    console.info(
      `[pack] 2 humains 50cc ${id} : seul ${(off.aloneFrac * 100).toFixed(0)} → ${(on.aloneFrac * 100).toFixed(0)} %, ` +
        `bots entre eux ${off.between.toFixed(2)} → ${on.between.toFixed(2)} (écart ${on.spread.toFixed(1)} s)`,
    );
    expect(on.aloneFrac).toBeLessThan(off.aloneFrac);
    expect(on.between).toBeGreaterThanOrEqual(1);
  }, 600000);
});
