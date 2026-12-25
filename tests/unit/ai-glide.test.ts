/**
 * Bots en vol plané : décollage, visée, posture, anneaux, atterrissage (src/ai/glidePlan.ts, BotDriver).
 * Réglage sur les circuits synthétiques, puis parcours automatique de tous les circuits réels ayant un tremplin `glide`.
 */
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createBotBrain } from '../../src/ai/BotDriver';
import { getGlideZones } from '../../src/ai/glidePlan';
import { estimateShortcut, type BotShortcut } from '../../src/ai/shortcutPaths';
import { getRacingLine } from '../../src/ai/racingLine';
import type { Difficulty, ItemKind, TrackData } from '../../src/core/types';
import { Kart } from '../../src/physics/Kart';
import * as P from '../../src/physics/tuning';
import { TRACK_REGISTRY } from '../../src/track/registry';
import { makeContext, makeRacer } from './aiHelpers';
import { LEVELS, glideField, mean, rate, summary, type GlideRun } from './helpers/glideBots';
import { GT_LIP_Z, gi, glideTrack, type GlideTrackOptions } from './helpers/glideTrack';

const BASE: GlideTrackOptions = { launchUp: 19, roadHalfWidth: 8, wallHalfWidth: 14 };

function synth(o: GlideTrackOptions, rings: readonly (readonly [number, number, number])[] = []): TrackData {
  const t = glideTrack({ ...BASE, ...o });
  if (rings.length) t.airRings = rings.map(([x, y, d]) => ({ position: new Vector3(x, y, GT_LIP_Z + d), forward: new Vector3(0, 0, 1), radius: 2.6 }));
  return t;
}

const RINGS = synth({ glide: { landingZ: 215 }, gap: [165, 205] }, [[3, 7, 35], [4, 4.5, 52]]);
const SYNTH: readonly [string, TrackData][] = [
  ['plat', synth({ glide: { landingZ: 220 } })],
  ['vide', synth({ glide: { landingZ: 215 }, gap: [165, 212] })],
  ['vide et palier bas', synth({ glide: { landingZ: 230 }, gap: [165, 225], step: { z: 220, height: -4 } })],
  ['palier haut', synth({ glide: { landingZ: 215 }, step: { z: 190, height: 2 } })],
  ['anneaux', RINGS],
];

/** Taux d'atterrissage ≥ 95 %, traversée complète, jamais arrêté. */
function expectClean(runs: readonly GlideRun[], label: string): void {
  expect(rate(runs, (r) => r.flew), `${label} : décollage`).toBeGreaterThanOrEqual(0.95);
  expect(rate(runs, (r) => r.landed), `${label} : atterrissage`).toBeGreaterThanOrEqual(0.95);
  expect(rate(runs, (r) => r.aligned), `${label} : aligné`).toBeGreaterThanOrEqual(0.9);
  for (const r of runs) {
    expect(r.time, `${label} : traversée`).toBeLessThan(40);
    expect(r.maxStuck, `${label} : arrêt`).toBeLessThan(1.5);
  }
}

describe('circuits synthétiques', () => {
  it.each(SYNTH)('%s : au moins 95 pour cent d’atterrissages à chaque niveau, sans blocage', (name, track) => {
    for (const l of LEVELS) expectClean(glideField(track, 0, l), `${name} ${l}`);
  }, 120_000);

  it('anneaux : jamais voulus en 50cc, rares en 100cc, fréquents en 150cc, presque toujours en Élysée', () => {
    const chosen = {} as Record<Difficulty, number>;
    const got = {} as Record<Difficulty, number>;
    for (const l of LEVELS) {
      const f = glideField(RINGS, 0, l, 3);
      chosen[l] = rate(f, (r) => r.stats.ringsChosen > 0);
      got[l] = mean(f, (r) => r.rings);
    }
    expect(chosen['50cc']).toBe(0);
    expect(chosen['100cc']).toBeGreaterThan(0);
    expect(chosen['100cc']).toBeLessThan(0.35);
    expect(chosen['150cc']).toBeGreaterThan(0.45);
    expect(chosen.elysee).toBeGreaterThan(0.8);
    expect(chosen.elysee).toBeGreaterThan(chosen['150cc']);
    expect(got.elysee).toBeGreaterThan(got['50cc']);
  }, 120_000);

  it('anneaux non rentables (hors de portée) : la ligne sûre est gardée', () => {
    const far = synth({ glide: { landingZ: 215 } }, [[-13, 7, 20], [13, 6, 32]]);
    const f = glideField(far, 0, 'elysee');
    expectClean(f, 'anneaux hors de portée');
    expect(rate(f, (r) => r.rings === 2)).toBe(0);
  }, 60_000);

  it('un bot qui attend un humain (peloton) garde la ligne sûre', () => {
    const f = glideField(RINGS, 0, 'elysee', 1, { packEffort: -0.5 });
    expectClean(f, 'peloton');
    expect(rate(f, (r) => r.stats.ringsChosen > 0)).toBe(0);
  }, 60_000);

  it('figure : une seule au plus, toujours terminée avant l’ouverture, plus fréquente aux niveaux élevés', () => {
    const share = LEVELS.map((l) => {
      const f = glideField(SYNTH[1][1], 0, l, 2);
      for (const r of f) {
        expect(r.tricks).toBeLessThanOrEqual(P.GLIDE_TRICK_MAX);
        expect(r.trickFails).toBe(0);
      }
      return rate(f, (r) => r.tricks > 0);
    });
    for (let i = 1; i < share.length; i++) expect(share[i]).toBeGreaterThanOrEqual(share[i - 1]);
    expect(share[3]).toBeGreaterThan(share[0]);
  }, 60_000);

  it('objets : en vol, un bot garde ceux qui n’ont de sens qu’au sol', () => {
    const t = SYNTH[0][1];
    for (const item of ['tract', 'sondageExpress', 'coalition', 'promesse', 'remaniement'] as ItemKind[]) {
      const kart = new Kart(t, { difficulty: 'elysee' });
      kart.reset(new Vector3(0, 0, 60), 0);
      kart.velocity.set(0, 0, kart.vmax);
      const me = makeRacer(1, kart);
      me.isPlayer = false;
      const rival = makeRacer(2, new Kart(t, {}));
      const ctx = makeContext(t, [me, rival], 'elysee');
      ctx.raceTime = 30;
      const brain = createBotBrain({ difficulty: 'elysee', lineOffset: 0, seed: 3, skill: 1 });
      let air = 0;
      for (let i = 0; i < 8 * 120; i++) {
        me.item = item;
        rival.kart.position.set(0, 0, kart.position.z + 15);
        brain.update(P.FIXED_DT, me, ctx);
        if (kart.glideFlight) {
          air++;
          expect(me.input.useItem, item).toBe(false);
        }
        kart.step(P.FIXED_DT, me.input);
      }
      expect(air).toBeGreaterThan(60);
    }
  }, 60_000);

  it('plusieurs lignes : les bots ne se posent pas tous au même endroit', () => {
    for (const l of LEVELS) {
      const lat = glideField(SYNTH[0][1], 0, l).map((r) => r.landLat);
      expect(Math.max(...lat) - Math.min(...lat), l).toBeGreaterThan(1.5);
    }
  }, 60_000);
});

describe('circuits réels ayant un tremplin de vol (parcours automatique)', () => {
  // Un circuit construit à la fois (mémoire) ; ceux sans zone de vol sont simplement passés.
  let flown = 0;
  // Le miroir ne change que le sens des virages : un circuit à vol (Monistrol) suffit à attraper une erreur de signe.
  const entries = TRACK_REGISTRY.filter((e) => e.create).flatMap((e) => (e.meta.id === 'monistrol' ? (['normal', 'mirror'] as const) : (['normal'] as const)).map((v) => [`${e.meta.id}:${v}`, e, v] as const));
  it.each(entries)('%s : si zone de vol, au moins 95 pour cent d’atterrissages à chaque niveau', (name, entry, variant) => {
    const track = entry.create!({ variant });
    if (!track.ramps.some((r) => r.glide)) return;
    flown++;
    getGlideZones(track).forEach((z, i) => {
      let prev = -1;
      for (const l of LEVELS) {
        const f = glideField(track, i, l);
        // eslint-disable-next-line no-console
        console.log(`[vol ${name} #${i}] ${l} : ${summary(f)}`);
        expectClean(f, `${name} #${i} ${l}`);
        const c = rate(f, (r) => r.stats.ringsChosen > 0);
        if (l === '50cc') expect(c).toBe(0);
        if (l === '100cc') expect(c).toBeLessThan(0.4);
        prev = Math.max(prev, c);
      }
      if (z.rings.length === 0) expect(prev).toBe(0);
    });
  }, 180_000);
  it('au moins un circuit réel a une zone de vol', () => expect(flown).toBeGreaterThan(0));
});

describe('estimation des raccourcis avec une zone de vol sur la ligne principale', () => {
  const line = (z0: number, z1: number): { xs: number[]; zs: number[] } => {
    const n = z1 - z0;
    return { xs: Array.from({ length: n + 1 }, () => 0), zs: Array.from({ length: n + 1 }, (_, i) => z0 + i) };
  };
  const estimate = (t: TrackData): number =>
    estimateShortcut(t, { sIn: 90, sOut: 300 } as unknown as BotShortcut, getRacingLine(t), { vmax: P.MAX_SPEED, accel: P.ENGINE_ACCEL, yaw: P.TURN_RATE_HIGH }, {
      v0: P.MAX_SPEED,
      mainLines: [line(80, 340)],
      cutLines: [line(80, 340)],
    }).tMain;

  it.each(SYNTH.slice(0, 4))('%s : temps de la ligne survolée à 0,4 s près d’un vrai kart', (_n, t) => {
    const k = new Kart(t, { difficulty: '150cc' });
    k.reset(new Vector3(0, 0, 80), 0);
    k.velocity.set(0, 0, k.vmax);
    let time = 0;
    for (; k.position.z < 340 && time < 30; time += P.FIXED_DT) k.step(P.FIXED_DT, gi());
    expect(k.glideOpenCount).toBe(1);
    expect(Math.abs(estimate(t) - time)).toBeLessThanOrEqual(0.4);
  });

  it('un tremplin ordinaire ne change pas l’estimation', () => {
    const flat = synth({});
    const none = { ...flat, ramps: [] } as TrackData;
    expect(estimate(flat)).toBeCloseTo(estimate(none), 6);
  });
});
