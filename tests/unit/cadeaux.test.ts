/**
 * Cadeaux des derniers (agent-ai-gameplay) : Fusée Remontada, Immunité étoilée, tirage par rang, remise en main sur
 * tous les circuits, vol plané, raccourcis, tours, bots.
 */
import { inCorridor } from '../../src/items/rocketExit';
import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import type { Difficulty, ItemKind, RacerState, TrackData } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { pickOpponents } from '../../src/data/characters';
import { createBotBrain } from '../../src/ai/BotDriver';
import { getTrackSampler } from '../../src/ai/trackSampler';
import { createItemSystem } from '../../src/items/ItemSystem';
import { itemWeights, rollItem } from '../../src/items/roulette';
import { getHazards } from '../../src/items/hazards';
import * as I from '../../src/items/itemTuning';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { TRACK_REGISTRY } from '../../src/track/registry';
import { makeContext, makeRacer, straightTrack } from './aiHelpers';
import { gi, glideTrack } from './helpers/glideTrack';

const DT = T.FIXED_DT;

function weights(rank: number, gap: number, time = 100, n = 8, noRocket = false): Record<ItemKind, number> {
  const w: number[] = [];
  const total = itemWeights(rank, time, false, w, gap, n, noRocket);
  return Object.fromEntries(I.ITEM_ORDER.map((k, i) => [k, w[i] / total])) as Record<ItemKind, number>;
}
const sum = (w: Record<ItemKind, number>, set: readonly ItemKind[]): number => set.reduce((a, k) => a + w[k], 0);

/** Karts réels sur la ligne droite d'essai, sans bots. */
function setup(n: number, track: TrackData = straightTrack(), diff: Difficulty = '150cc') {
  const karts: Kart[] = [];
  const racers: RacerState[] = [];
  for (let i = 0; i < n; i++) {
    const k = new Kart(track, { difficulty: diff });
    k.reset(new Vector3(0, 0, 100 + i * 40), 0);
    karts.push(k);
    const r = makeRacer(i, k, 'attal');
    r.rank = n - i;
    r.progress = 100 + i * 40;
    r.input.throttle = 1;
    racers.push(r);
  }
  const ctx = makeContext(track, racers, diff);
  ctx.raceTime = 60;
  const sys = createItemSystem(ctx, { seed: 3 });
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
  return { track, karts, racers, ctx, sys, step, press };
}

describe('Tirage — cadeaux des derniers', () => {
  it('8e distancé : au moins un tirage sur deux donne fusée, étoile ou Remaniement ; plus aucun objet faible', () => {
    const weak: ItemKind[] = ['tract', 'sondageExpress', 'bouclier', 'langueDeBois', 'promesse'];
    for (const gap of [5, 6, 8, 15, 40]) {
      for (const time of [5, 100]) expect(sum(weights(8, gap, time), I.TOP_ITEMS), `écart ${gap}`).toBeGreaterThanOrEqual(0.5);
    }
    for (const gap of [0, 3, 8]) {
      expect(sum(weights(8, gap), weak)).toBe(0);
      expect(sum(weights(8, gap), I.CATCHUP_ITEMS)).toBeGreaterThanOrEqual(0.5);
    }
  });

  it('8e au contact : moins fort, jamais de fusée', () => {
    expect(weights(8, 2).fusee).toBe(0);
    expect(sum(weights(8, 2), I.TOP_ITEMS)).toBeLessThan(sum(weights(8, 6), I.TOP_ITEMS) - 0.12);
    expect(weights(8, 2).etoile).toBeLessThan(weights(8, 4).etoile);
  });

  it('fusée : 7e et 8e seulement, à 5 s ou plus ; étoile : 5e à 8e ; le 1er jamais', () => {
    for (let rank = 1; rank <= 8; rank++) {
      for (const gap of [0, 4.9, 5, 12, 60]) {
        const w = weights(rank, gap);
        expect(w.fusee > 0, `fusée ${rank}e à ${gap} s`).toBe(rank >= 7 && gap >= 5);
        if (rank < 5) expect(w.etoile).toBe(0);
        else expect(w.etoile).toBeGreaterThan(0);
      }
    }
    for (let i = 0; i < 2000; i++) expect(['fusee', 'etoile']).not.toContain(rollItem(1, 100, false, i / 2000, 30));
  });

  it('course à 4 : le dernier a droit à la fusée ; arène de bataille : jamais', () => {
    expect(weights(4, 8, 100, 4).fusee).toBeGreaterThan(0.1);
    expect(weights(3, 8, 100, 4).fusee).toBe(0);
    expect(weights(8, 20, 100, 8, true).fusee).toBe(0);
  });
});

describe('Fusée Remontada', () => {
  it('bien plus vite que vmax, sans les mains ; intouchable ; bouscule ; rend la main au sol, dans l’axe', () => {
    const { karts, racers, ctx, step, press } = setup(3);
    step(2);
    const z0 = karts[0].position.z;
    racers[0].item = 'fusee';
    racers[0].input.steer = 1; // ignoré pendant le vol
    press(racers[0]);
    expect(racers[0].item).toBeNull();
    expect(karts[0].rocketTime).toBeGreaterThan(0);
    let top = 0;
    let t = 0;
    let hitSeen = false;
    while (karts[0].rocketTime > 0 && t < 10) {
      if (t > 0.5) {
        karts[0].applySpinout(1, 0.1);
        karts[0].applySlip(1, 0.1);
        karts[0].applySlow(1, 0.1);
      }
      if (t > 2) racers[0].input.steer = 0;
      step(DT);
      t += DT;
      top = Math.max(top, karts[0].speed);
      if (karts[1].spinoutTime > 0) hitSeen = true;
      expect(Math.abs(karts[0].lateral)).toBeLessThan(5);
    }
    expect(top).toBeCloseTo(karts[0].vmax * T.ROCKET_SPEED_MULT, 1);
    expect(t).toBeGreaterThan(I.FUSEE_TIME);
    expect(t).toBeLessThan(I.FUSEE_TIME + T.ROCKET_EXIT_TIME + 0.3);
    expect(karts[0].position.z - z0).toBeGreaterThan(karts[0].vmax * t * 1.4);
    expect(hitSeen).toBe(true);
    expect(ctx.events.some((e) => e.type === 'hit' && e.power === 'fusee' && e.racerId === 0 && e.targetId === 1)).toBe(true);
    // Remise en main : au sol, dans l'axe, vitesse proche de la vmax, aucun effet en attente.
    expect(karts[0].grounded).toBe(true);
    expect(karts[0].disabled).toBe(false);
    expect(Math.abs(karts[0].yaw)).toBeLessThan(0.05);
    expect(karts[0].speed).toBeLessThan(karts[0].vmax * 1.15);
    expect(karts[0].speed).toBeGreaterThan(karts[0].vmax);
  });

  it('les tirs sont détruits, un bouclier adverse encaisse le choc', () => {
    const { karts, racers, ctx, step, press } = setup(2);
    step(1);
    racers[0].item = 'fusee';
    racers[1].shieldTime = 8;
    press(racers[0]);
    racers[1].input.throttle = 0;
    let shielded = false;
    for (let i = 0; i < 300 && !shielded; i++) {
      step(DT);
      shielded = racers[1].shieldTime === 0;
    }
    expect(shielded).toBe(true);
    expect(karts[1].spinoutTime).toBe(0);
    expect(ctx.events.some((e) => e.type === 'shieldBlock' && e.racerId === 1)).toBe(true);
  });

  it('demandée en vol plané : le vol n’est pas interrompu, elle part au poser', () => {
    const track = glideTrack({ launchUp: T.GLIDE_LAUNCH_UP, glide: { landingZ: 230 } });
    const { karts, racers, ctx, step } = setup(1, track);
    const k = karts[0];
    k.reset(track.spawn.position.clone(), Math.atan2(track.spawn.forward.x, track.spawn.forward.z));
    for (let i = 0; i < 2400 && !k.gliding; i++) step(DT);
    expect(k.gliding).toBe(true);
    racers[0].item = 'fusee';
    racers[0].input.useItem = true;
    step(0.1);
    racers[0].input.useItem = false;
    expect(k.gliding).toBe(true);
    expect(k.rocketTime).toBe(0);
    expect(racers[0].item).toBe('fusee');
    expect(ctx.events.filter((e) => e.label?.startsWith('Fusée armée'))).toHaveLength(1);
    const lands = k.glideLandCount;
    for (let i = 0; i < 1200 && k.rocketTime === 0; i++) step(DT);
    expect(k.glideLandCount).toBe(lands + 1);
    expect(k.lastGlideClose).toBe('land');
    expect(k.rocketTime).toBeGreaterThan(0);
    expect(racers[0].item).toBeNull();
  });
});

describe('Fusée — tous les circuits, départ de partout', () => {
  for (const e of TRACK_REGISTRY) {
    if (!e.create || e.meta.id === 'marches') continue; // circuit sans Fusée : Les Marches du pouvoir
    it(`${e.meta.id} : dans les murs, jamais lâchée en virage serré ni au-dessus du vide, la suite se conduit`, () => {
      const track = e.create!();
      const smp = getTrackSampler(track);
      const starts: { pos: Vector3; yaw: number; where: string }[] = [];
      const every = Math.min(45, track.length / 20); // circuit court : au moins 20 départs
      for (let i = 0; i < track.length / every; i++) {
        const s = i * every;
        const lat = ((i % 3) - 1) * track.roadHalfWidth * 0.7;
        const pos = smp.pointAt(s, lat, new Vector3());
        const tan = smp.tangentAt(s, new Vector3());
        if (!track.sampleGround(pos.x, pos.z)) continue;
        starts.push({ pos, yaw: Math.atan2(tan.x, tan.z), where: `s=${s}` });
      }
      for (const sc of track.shortcuts ?? []) {
        for (const f of [0.3, 0.6]) {
          const i = Math.min(sc.path.length - 2, Math.floor(f * (sc.path.length - 1)));
          const a = sc.path[i];
          const b = sc.path[i + 1];
          starts.push({ pos: a.clone().lerp(b, 0.5), yaw: Math.atan2(b.x - a.x, b.z - a.z), where: `raccourci ${sc.name} ${f}` });
        }
      }
      const diffs: Difficulty[] = ['50cc', '100cc', '150cc', 'elysee'];
      let longest = 0;
      let shortest = 99;
      let total = 0;
      starts.forEach((st, n) => {
        const diff = diffs[n % 4];
        const k = new Kart(track, { difficulty: diff });
        k.reset(st.pos, st.yaw);
        k.velocity.set(Math.sin(st.yaw) * k.vmax * 0.8, 0, Math.cos(st.yaw) * k.vmax * 0.8);
        const r = makeRacer(0, k, 'attal');
        const ctx = makeContext(track, [r], diff);
        const sys = createItemSystem(ctx, { seed: 1 });
        const brain = createBotBrain({ difficulty: 'elysee', lineOffset: 0, seed: 2, skill: 1 });
        r.item = 'fusee';
        r.input.useItem = true;
        sys.update(DT, ctx);
        r.input.useItem = false;
        const at = `${e.meta.id} ${diff} ${st.where}`;
        let t = 0;
        let prevT = k.trackT;
        let ahead = 0;
        while (k.rocketTime > 0 && t < 12) {
          k.step(DT, r.input);
          sys.update(DT, ctx);
          t += DT;
          const g = track.sampleGround(k.position.x, k.position.z);
          if (g) expect(k.position.y, `${at} sous le sol`).toBeGreaterThan(g.height - 0.05);
          expect(Math.abs(k.lateral), `${at} mur`).toBeLessThanOrEqual(track.wallHalfWidth - T.KART_RADIUS + 1e-6);
          let d = k.trackT - prevT;
          d -= Math.round(d);
          expect(Math.abs(d), `${at} saut de t`).toBeLessThan(0.05);
          ahead += d;
          prevT = k.trackT;
        }
        longest = Math.max(longest, t);
        shortest = Math.min(shortest, t);
        total += t;
        expect(t, `${at} durée`).toBeLessThan(7.5);
        expect(ahead * track.length, `${at} avance`).toBeGreaterThan(40);
        // Remise en main.
        const g = track.sampleGround(k.position.x, k.position.z);
        expect(g, `${at} vide`).not.toBeNull();
        expect(Math.abs(k.position.y - g!.height), `${at} hauteur`).toBeLessThan(0.05);
        const s = k.trackT * track.length;
        const pr = track.project(k.position);
        const dedans = inCorridor(track, pr); // rendue dans un raccourci : c'est son chemin qui compte
        const tan = dedans ? pr.tangent.clone() : smp.tangentAt(s, new Vector3());
        expect(tan.x * Math.sin(k.yaw) + tan.z * Math.cos(k.yaw), `${at} axe`).toBeGreaterThan(Math.cos(0.2));
        if (!dedans) expect(smp.maxAbsCurvature(s, 18), `${at} virage`).toBeLessThan(1 / 26);
        expect(Math.abs(k.lateral), `${at} sur la route`).toBeLessThan(track.roadHalfWidth);
        // Deux secondes de conduite : ni replacement, ni gros choc.
        for (let i = 0; i < 240; i++) {
          brain.update(DT, r, ctx);
          k.step(DT, r.input);
          ctx.raceTime += DT;
        }
        expect(k.respawnCount, `${at} replacement après la fusée`).toBe(0);
        expect(k.lastWallHitSpeed, `${at} mur après la fusée`).toBeLessThan(6);
        sys.dispose();
      });
      expect(starts.length).toBeGreaterThan(15);
      expect(longest).toBeGreaterThan(I.FUSEE_TIME_MIN);
    }, 60_000);
  }
});

describe('Immunité étoilée', () => {
  it('6 s : +30 % de vitesse, hors-piste sans ralentir, rien ne la touche, culbute des karts frôlés', () => {
    const { karts, racers, ctx, step, press } = setup(2);
    karts[0].reset(new Vector3(-11.5, 0, 100), 0); // hors-piste
    karts[1].reset(new Vector3(-11.5, 0, 190), 0);
    racers[1].input.throttle = 0;
    racers[0].item = 'etoile';
    karts[0].applySpinout(1, 0.5);
    step(1.3);
    press(racers[0]);
    expect(karts[0].starTime).toBeGreaterThan(I.ETOILE_TIME - 0.1);
    let top = 0;
    step(I.ETOILE_TIME - 0.1, () => {
      top = Math.max(top, karts[0].speed);
      karts[0].applySlow(1, 0.3);
      karts[0].applySpinout(1, 0.1);
      expect(karts[0].disabled).toBe(false);
    });
    expect(top).toBeGreaterThan(karts[0].vmax * (T.STAR_SPEED_MULT - 0.03));
    expect(ctx.events.some((e) => e.type === 'hit' && e.power === 'etoile' && e.targetId === 1 && e.effect?.kind === 'spinout')).toBe(true);
    step(0.3);
    expect(karts[0].starTime).toBe(0);
    karts[0].applySlow(1, 0.5);
    expect(karts[0].slowTime).toBeGreaterThan(0);
  });

  it('en vol plané : protège, mais trajectoire strictement identique (aucun gain de portée)', () => {
    const fly = (star: boolean): number[] => {
      const k = new Kart(glideTrack({ launchUp: T.GLIDE_LAUNCH_UP, glide: { landingZ: 230 } }));
      const out: number[] = [];
      for (let i = 0; i < 2400 && k.glideLandCount === 0; i++) {
        k.step(DT, gi());
        if (star && k.gliding && k.starTime === 0) k.startStar(I.ETOILE_TIME);
        if (star && k.gliding) k.applySpinout(1, 0.3);
        if (k.gliding) out.push(k.position.z);
      }
      expect(k.lastGlideClose).toBe('land');
      return out;
    };
    expect(fly(true)).toEqual(fly(false));
  });
});

describe('En course (RaceManager)', () => {
  it('fusée à cheval sur la ligne d’arrivée : tour compté une fois, portes validées, 8 karts sans incident', () => {
    const track = TRACK_REGISTRY.find((e) => e.meta.id === 'berlin')!.create!();
    const rm = new RaceManager(new Scene(), track, { playerCharacterId: 'philippe', difficulty: '150cc', laps: 2, seed: 5, skipCountdown: true, demo: true, opponentIds: pickOpponents('philippe', 7).map((c) => c.id) }, { createBotBrain, createItemSystem });
    let used = false;
    let laps = 0;
    for (let i = 0; i < 200 / DT && rm.phase !== 'finished'; i++) {
      const r = rm.racers[7];
      if (!used && r.lap === 1 && r.progress > track.length - 60) {
        used = true;
        r.rouletteTime = 0; // une roulette en cours remplacerait la fusée par son tirage
        r.item = 'fusee';
        rm.forceUse(7, 'item');
      }
      rm.step(DT, gi({ throttle: 0 }));
      rm.drainEvents((e) => {
        if (e.type === 'lap' && e.racerId === 7) {
          laps++;
          expect(rm.karts[7].rocketTime).toBeGreaterThan(0);
        }
      });
      if (r.lap === 2 && rm.karts[7].rocketTime === 0) break;
    }
    expect(used).toBe(true);
    expect(laps).toBe(1);
    expect(rm.racers[7].nextCheckpoint).toBeGreaterThan(0);
    const prog = rm.racers[7].progress;
    expect(prog).toBeGreaterThan(track.length);
    rm.dispose();
  }, 60_000);

  it('bots : fusée tout de suite, étoile dès qu’un rival est devant ; publiées pour la minimap', () => {
    const { racers, ctx, sys, karts, track } = setup(2);
    const brain = createBotBrain({ difficulty: '150cc', lineOffset: 0, seed: 4, skill: 0.8 });
    for (const item of ['fusee', 'etoile'] as ItemKind[]) {
      racers[0].item = item;
      let t = 0;
      for (; t < 5 && racers[0].item !== null; t += DT) {
        brain.update(DT, racers[0], ctx);
        karts.forEach((k, j) => k.step(DT, racers[j].input));
        sys.update(DT, ctx);
        ctx.raceTime += DT;
      }
      expect(racers[0].item, item).toBeNull();
      expect(getHazards(track)?.blasts?.[0].kind).toBe(item);
      for (let i = 0; i < 1000; i++) {
        brain.update(DT, racers[0], ctx);
        karts.forEach((k, j) => k.step(DT, racers[j].input));
        sys.update(DT, ctx);
      }
      expect(getHazards(track)?.blasts?.[0].kind).toBe('none');
    }
  });
});
