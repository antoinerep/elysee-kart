/**
 * Monistrol, « La burle » : tracé inchangé, rafales identiques pour tous et annoncées, abris, verglas évitable, congères qui
 * ralentissent sans bloquer, effets adoucis en 50cc et avec l'aide, bots qui bouclent, Monistrol normal sans neige.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import { RaceManager } from '../../src/core/RaceManager';
import type { KartInput } from '../../src/core/types';
import { createItemSystem } from '../../src/items/ItemSystem';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { createTrack as create, type MonistrolTrack } from '../../src/track/cities/monistrol';
import { BURLE_DRIFTS, BURLE_ICE, BURLE_OPEN } from '../../src/track/props/monistrol/burleWind';
import { MONISTROL_ZONES } from '../../src/track/props/monistrol/layout';

const burle = (): MonistrolTrack => create({ variant: 'burle' }) as MonistrolTrack;
const normal = create() as MonistrolTrack;
const track = burle();
const info = track.burle!;
const L = track.length;
const sp = track.spline;
const GO: KartInput = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };
const at = (s: number, lat: number): { x: number; z: number; yaw: number; t: THREE.Vector3 } => {
  const [p, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  sp.frameAt(((s % L) + L) % L, p, t, r);
  return { x: p.x + r.x * lat, z: p.z + r.z * lat, yaw: Math.atan2(t.x, t.z), t };
};
const ground = (tr: MonistrolTrack, s: number, lat: number): { grip: number; slide: number; mult: number } => {
  const q = at(s, lat);
  const h = tr.sampleGround(q.x, q.z)!;
  return { grip: h.grip ?? 1, slide: h.slide ?? 0, mult: h.speedMult ?? 1 };
};
/** Kart lancé tout droit à `s`, sans tenir compte du volant. */
const launch = (tr: MonistrolTrack, s: number, lat: number, difficulty: '50cc' | '150cc', speed = T.MAX_SPEED * 0.8): Kart => {
  const q = at(s, lat);
  const k = new Kart(tr, { difficulty });
  k.reset(new THREE.Vector3(q.x, sp.surfaceY(s, lat), q.z), q.yaw);
  k.velocity.copy(q.t).multiplyScalar(speed);
  k.speed = speed;
  k.protectTime = 0;
  return k;
};

describe('Monistrol — la burle', { timeout: 180_000 }, () => {
  it('même tracé, mêmes éléments de jeu ; Monistrol normal sans neige ni vent', () => {
    expect(track.variant).toBe('burle');
    expect(L).toBe(normal.length);
    for (const k of ['itemBoxes', 'checkpoints', 'ramps', 'gridSlots'] as const) expect(track[k]).toEqual(normal[k]);
    const again = create() as MonistrolTrack; // construit après la burle : rien ne déteint
    expect(again.storm).toBeUndefined();
    expect(again.burle).toBeUndefined();
    expect(again.environment).toEqual(normal.environment);
    again.root.traverse((o) => expect(o.name).not.toContain('burle'));
    const colors = (tr: MonistrolTrack): ArrayLike<number> => (tr.root.getObjectByName('props') as THREE.Mesh).geometry.getAttribute('color').array;
    expect(colors(again)).toEqual(colors(normal));
  });

  it('rafales : fonction pure du temps, annoncées 1,5 s avant, modérées', () => {
    const other = burle();
    const a = info.wind;
    const b = other.burle!.wind;
    let warned = 0;
    let blowing = false;
    let gusts = 0;
    let calm = 0;
    for (let k = 0; k < T.BURLE_GUST_CYCLE * 2 * 60; k++) {
      const time = k / 60;
      track.stepObstacles!(time);
      if (k % 7 === 0) {
        other.stepObstacles!(time * 2.3); // arrivé en retard, ou pas rejoué
        other.stepObstacles!(time);
        expect([b.windX, b.windZ, b.force, b.warn]).toEqual([a.windX, a.windZ, a.force, a.warn]);
      }
      const speed = Math.hypot(a.windX, a.windZ);
      expect(speed).toBeLessThanOrEqual(T.BURLE_WIND_SPEED + 1e-9);
      if (time < T.BURLE_CALM_START) expect(speed).toBe(0);
      if (speed > 0 && !blowing) {
        expect(warned).toBeGreaterThan(T.BURLE_GUST_WARN - 0.05);
        gusts++;
      }
      blowing = speed > 0;
      warned = a.warn > 0 ? warned + 1 / 60 : 0;
      if (a.warn <= 0 && !blowing) calm++;
    }
    expect(gusts).toBeGreaterThanOrEqual(2 * T.BURLE_GUSTS - 1);
    expect(calm).toBeGreaterThan(T.BURLE_GUST_CYCLE * 2 * 60 * 0.3); // au moins un tiers du temps sans vent
    expect(T.BURLE_WIND_SPEED).toBeLessThan(T.STORM_WIND_SPEED);
  });

  it('abris : ni vent ni neige glissante en ville, dans les gorges et sur les tremplins', () => {
    const [g0, g1] = MONISTROL_ZONES.gorge;
    for (let s = 0; s < L; s += 5) {
      const t = s / L;
      const town = MONISTROL_ZONES.town.some(([a, b]) => t >= a && t <= b);
      if (s > 984 - T.BURLE_SHELTER_BLEND && s < 1290 + T.BURLE_SHELTER_BLEND) continue; // la remontée va jusqu'aux portes du château
      if (!town && !(t >= g0 && t <= g1 && s > 512)) continue;
      expect(info.wind.exposure(t)).toBe(0);
      expect(info.wind.snow(t)).toBe(0);
    }
    for (const r of track.ramps) expect(info.wind.exposure(track.project(r.position).t)).toBe(0);
    const open = ground(track, 1150, 0);
    expect(open.grip / ground(normal, 1150, 0).grip).toBeCloseTo(T.BURLE_SNOW_GRIP, 5);
    expect(open.slide).toBeCloseTo(T.BURLE_SNOW_SLIDE, 5);
    expect(ground(track, 700, 0)).toEqual(ground(normal, 700, 0));
  });

  it('verglas : trois plaques, au moins 6 m libres à côté, loin des tremplins', () => {
    expect(BURLE_ICE).toHaveLength(3);
    for (const { s, lat } of BURLE_ICE) {
      expect(BURLE_OPEN.some(([a, b]) => s > a && s < b)).toBe(true);
      expect(ground(track, s, lat).slide).toBe(T.BURLE_ICE_SLIDE);
      expect(track.roadHalfWidth + Math.abs(lat) - T.BURLE_ICE_HALF_WIDTH).toBeGreaterThan(6);
      expect(ground(track, s, -lat).slide).toBeCloseTo(T.BURLE_SNOW_SLIDE, 5);
      for (const r of track.ramps) expect(Math.abs(track.project(r.position).t * L - s)).toBeGreaterThan(80);
    }
  });

  it('congères : traversées sans blocage, un peu plus lentes, puis reformées', () => {
    const lost: string[] = [];
    for (const { s, lat } of BURLE_DRIFTS) {
      const run = (tr: MonistrolTrack): number => {
        const k = launch(tr, s - 9, lat, '150cc');
        for (let n = 0; n < 0.8 * 120; n++) {
          tr.updateCrowd?.(20 + n / 120, [k.position], 1);
          k.step(1 / 120, GO);
        }
        expect(k.spinoutTime).toBe(0);
        return k.velocity.length();
      };
      const slow = run(track);
      const free = run(normal);
      expect(slow).toBeGreaterThan(free * 0.45);
      expect(slow).toBeLessThan(free);
      lost.push(((1 - slow / free) * 100).toFixed(0));
    }
    console.info(`[burle] congères : ${lost.join(', ')} % de vitesse en moins`);
  });

  it('50cc et aide à la conduite : le vent dévie nettement moins', () => {
    let time = 0;
    do track.stepObstacles!((time += 0.05));
    while (info.wind.force < 0.75 && time < 200);
    expect(time).toBeLessThan(200);
    const push = (difficulty: '50cc' | '150cc', assisted: boolean): number => {
      const k = launch(track, 1235, 0, difficulty, 18);
      k.assisted = assisted;
      const a = track.project(k.position as THREE.Vector3).lateral;
      const free = launch(normal, 1235, 0, difficulty, 18);
      for (let n = 0; n < 90; n++) {
        k.step(1 / 120, GO);
        free.step(1 / 120, GO);
      }
      return Math.abs(track.project(k.position).lateral - a - (track.project(free.position).lateral - a));
    };
    const full = push('150cc', false);
    console.info(`[burle] écart en 0,75 s de rafale : ${full.toFixed(2)} m, aidé ${push('150cc', true).toFixed(2)} m, 50cc ${push('50cc', false).toFixed(2)} m`);
    expect(full).toBeLessThan(2.5);
    expect(push('150cc', true)).toBeLessThan(full * 0.6);
    expect(push('50cc', false)).toBeLessThan(full * 0.6);
  });

  it('bots (8 karts, 3 tours, 4 difficultés) : tous finissent sans chute répétée', () => {
    const runs: string[] = [];
    for (const difficulty of ['50cc', '100cc', '150cc', 'elysee'] as const) {
      const race = new RaceManager(new THREE.Scene(), track, { playerCharacterId: 'philippe', difficulty, demo: true, seed: 11 }, { createBotBrain, createItemSystem });
      for (let k = 0; race.phase !== 'finished' && k < 330 / T.FIXED_DT; k++) race.step(T.FIXED_DT, GO);
      expect(race.phase).toBe('finished');
      const falls = race.racers.map((r) => (r.kart as Kart).respawnCount);
      expect(Math.max(...falls)).toBeLessThanOrEqual(2);
      runs.push(`${difficulty} ${race.raceTime.toFixed(0)} s, ${falls.reduce((a, b) => a + b, 0)} remises`);
      race.dispose();
    }
    console.info(`[burle] ${runs.join(' | ')}`);
  });
});
