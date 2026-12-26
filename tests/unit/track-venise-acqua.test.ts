/** Venise, « Acqua alta » (DESIGN §7.0.0 octodecies) : zones et passerelles, gain mesuré, bots. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import { RaceManager } from '../../src/core/RaceManager';
import type { Difficulty, TrackData } from '../../src/core/types';
import { createItemSystem } from '../../src/items/ItemSystem';
import * as T from '../../src/physics/tuning';
import { createTrack, type VeniseTrack } from '../../src/track/cities/venise';
import { FLOOD_ZONES, boardAt, boardEnd, boardMiddle, boardStart } from '../../src/track/props/venise/acquaFlood';
import { runSolo } from './helpers/aiBench';

const track = createTrack({ variant: 'acqua' });
const normal = createTrack();
const L = track.length;
const at = (s: number, lat: number): THREE.Vector3 => {
  const [p, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  track.spline.frameAt(((s % L) + L) % L, p, t, r);
  return p.addScaledVector(r, lat);
};
const ground = (s: number, lat: number) => {
  const p = at(s, lat);
  return track.sampleGround(p.x, p.z)!;
};
const GO = { throttle: 1, brake: 0, steer: 0, drift: false, useItem: false, lookBack: false } as never;

describe('Venise — acqua alta', { timeout: 300_000 }, () => {
  it('même tracé, mêmes boîtes, turbos, tremplins et points de contrôle ; eau loin de la grille, des boîtes et des tremplins', () => {
    expect(track.variant).toBe('acqua');
    expect(L).toBe(normal.length);
    for (const k of ['itemBoxes', 'checkpoints', 'ramps'] as const) expect(track[k]!.length).toBe(normal[k]!.length);
    const wet = (x: number, z: number): boolean => track.sampleGround(x, z)?.surface === 'water';
    for (const g of track.gridSlots!) expect(wet(g.position.x, g.position.z)).toBe(false);
    for (let s = L - 70; s < L + 55; s += 1) for (const lat of [-8, 0, 8]) expect(ground(s, lat).surface).not.toBe('water');
    for (const r of track.resolvedRamps) for (const z of FLOOD_ZONES) expect(r.s0 + 14 < z.s0 || r.s0 - 14 > z.s1).toBe(true);
    expect(FLOOD_ZONES.length).toBe(5);
  });

  it('passerelles sur la route, sèches, rapides, sans marche ; eau à côté, chaussée sèche entre les tronçons', () => {
    for (const z of FLOOD_ZONES) {
      for (const b of z.boards)
        for (let s = boardStart(b) + 0.2; s < boardEnd(b) - 0.6; s += 0.5) {
          const c = boardMiddle(b, s);
          expect(Math.abs(c) + b.half).toBeLessThan(track.roadHalfWidth - 1.5);
          const h = ground(s, c);
          expect(h.surface).toBe('road');
          expect(h.speedMult ?? 1).toBe(1);
          const road = ground(s, c > 0 ? -7.5 : 7.5).height;
          expect(h.height - road).toBeLessThan(0.4);
          expect(h.height - road).toBeGreaterThan(-0.01);
          // d'un pas de 0,5 m à l'autre, en long et en travers : jamais une marche
          expect(Math.abs(ground(s + 0.5, boardMiddle(b, s + 0.5)).height - h.height)).toBeLessThan(0.06);
        }
      for (let s = z.s0 + 1; s < z.s1; s += 3) for (const lat of [-7.5, 7.5]) {
        expect(ground(s, lat).surface).toBe('water');
        expect(ground(s, lat).speedMult).toBe(T.ACQUA_WATER_SPEED);
      }
      for (const s of [z.s0 - 3, z.s1 + 3]) expect(ground(s, 7).surface).not.toBe('water');
    }
    const m = track.flood!;
    expect(Number.isNaN(m.laneAt(0))).toBe(true);
    expect(Number.isNaN(m.laneAt(150 / L))).toBe(false);
  });

  it('budgets : < 90 maillages, ≤ 170 000 triangles, ≤ 13,5 Mo ; gags présents', () => {
    let [n, meshes, bytes] = [0, 0, 0];
    const seen = new Set<unknown>();
    track.root.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (!m.isMesh) return;
      meshes++;
      const g = m.geometry;
      if (!o.name.endsWith(':suite')) n += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (m.isInstancedMesh ? m.count : 1);
      for (const a of [g.index, ...Object.values(g.attributes), m.isInstancedMesh ? m.instanceMatrix : null]) {
        const array = a && ('data' in a ? (a as THREE.InterleavedBufferAttribute).data.array : a.array);
        if (array && !seen.has(array)) bytes += array.byteLength;
        seen.add(array);
      }
    });
    const i = track.acqua!;
    console.info(`[acqua] ${meshes} maillages, ${n} triangles, ${(bytes / 1e6).toFixed(1)} Mo, ${i.planks} planches, ${i.pigeons} pigeons`);
    expect(meshes).toBeLessThan(90);
    expect(n).toBeLessThanOrEqual(170_000);
    expect(bytes / 1e6).toBeLessThanOrEqual(13.5);
    expect(i.cats).toBeGreaterThan(3);
    expect(i.pigeons).toBeGreaterThan(8);
    expect(track.orchestra!.playsTheme).toBe(true);
  });

  it('gain : 1 à 2 s au tour en 150cc entre tout planches et tout eau, moins en 50cc et avec aide', () => {
    // même ligne, mais planches noyées
    const drowned: TrackData = Object.create(track, {
      sampleGround: {
        value: (x: number, z: number) => {
          const h = track.sampleGround(x, z);
          if (!h || h.surface !== 'road') return h;
          const pr = track.spline.project(new THREE.Vector3(x, 0, z));
          const s = pr.t * L;
          const zone = FLOOD_ZONES.find((q) => s >= q.s0 && s <= q.s1);
          if (!zone || !boardAt(zone, s, pr.lateral)) return h;
          h.surface = 'water';
          h.grip = T.ACQUA_WATER_GRIP;
          h.speedMult = T.ACQUA_WATER_SPEED;
          return h;
        },
      },
    }) as TrackData;
    const lap = (t: TrackData, d: Difficulty, aid = false): number => {
      const brain = createBotBrain({ difficulty: d, profile: 'elysee', lineOffset: 0, seed: 5, skill: 1 });
      const wrapped = { update: (dt: number, r: never, c: never) => { (r as { kart: { assisted: boolean } }).kart.assisted = aid; brain.update(dt, r, c); } };
      return runSolo(t, d, wrapped as never).time / 2;
    };
    const rows: string[] = [];
    const cost = (d: Difficulty, aid = false): number => {
      const [a, b] = [lap(track, d, aid), lap(drowned, d, aid)];
      rows.push(`${d}${aid ? ' aide' : ''} ${a.toFixed(2)} → ${b.toFixed(2)} (+${(b - a).toFixed(2)} s) ; Venise ${lap(normal, d, aid).toFixed(2)}`);
      return b - a;
    };
    const [c50, c100, c150, cE, aid] = [cost('50cc'), cost('100cc'), cost('150cc'), cost('elysee'), cost('150cc', true)];
    console.info(`[acqua] tour planches → eau : ${rows.join(' | ')}`);
    expect(c150).toBeGreaterThan(1);
    expect(c150).toBeLessThan(2);
    for (const c of [c100, cE]) expect(c).toBeLessThan(2.2);
    expect(c50).toBeLessThan(c150);
    expect(aid).toBeLessThan(c150);
  });

  it('bots (8 karts, 3 tours, 3 tirages) : sur les planches la plupart du temps, personne de coincé, durée de Venise normale', () => {
    const run = (tr: VeniseTrack, seed: number, d: Difficulty): { time: number; dry: number; wet: number; stuck: number; bumps: number } => {
      const race = new RaceManager(new THREE.Scene(), tr, { playerCharacterId: 'philippe', difficulty: d, demo: true, seed }, { createBotBrain, createItemSystem });
      const slow = new Float64Array(8);
      let [dry, wet, stuck, bumps, steps] = [0, 0, 0, 0, 0];
      const touching = new Set<number>();
      for (; race.phase !== 'finished' && steps < 400 / T.FIXED_DT; steps++) {
        race.step(T.FIXED_DT, GO);
        race.racers.forEach((q, i) => {
          const k = q.kart;
          const pr = tr.project(k.position);
          const s = pr.t * L;
          const z = FLOOD_ZONES.find((f) => s > f.s0 && s < f.s1);
          if (z && !q.finished) {
            if (z.boards.some((b) => s >= boardStart(b) && s <= boardEnd(b))) boardAt(z, s, pr.lateral) ? dry++ : wet++;
            for (let j = i + 1; j < 8; j++) {
              const near = race.racers[j].kart.position.distanceTo(k.position) < 2 * T.KART_COLLISION_RADIUS + 0.02;
              if (near && !touching.has(i * 8 + j)) bumps++;
              if (near) touching.add(i * 8 + j);
              else touching.delete(i * 8 + j);
            }
          }
          slow[i] = race.phase === 'racing' && !q.finished && k.velocity.length() < 2 && race.raceTime > 5 ? slow[i] + T.FIXED_DT : 0;
          stuck = Math.max(stuck, slow[i]);
        });
      }
      expect(race.phase).toBe('finished');
      race.dispose();
      return { time: steps * T.FIXED_DT, dry, wet, stuck, bumps };
    };
    const rows: string[] = [];
    const [shares, gaps]: [number[], number[]] = [[], []];
    for (const d of ['50cc', '100cc', '150cc'] as const) {
      let [a, b, dry, wet, stuck, bumps, base] = [0, 0, 0, 0, 0, 0, 0];
      for (const seed of [7, 21, 58]) {
        const [n, c] = [run(normal, seed, d), run(track, seed, d)];
        a += n.time;
        b += c.time;
        dry += c.dry;
        wet += c.wet;
        bumps += c.bumps;
        base += n.bumps;
        stuck = Math.max(stuck, c.stuck - n.stuck);
        expect(c.stuck).toBeLessThan(6);
      }
      rows.push(`${d} : ${Math.round((100 * dry) / (dry + wet))} % sur planches, course ${((b / a - 1) * 100).toFixed(1)} %, contacts dans les zones ${bumps} (normale ${base}), arrêt +${stuck.toFixed(1)} s`);
      shares.push(dry / (dry + wet));
      gaps.push(Math.abs(b / a - 1));
    }
    console.info(`[acqua] bots ${rows.join(' | ')}`);
    expect(Math.min(...shares)).toBeGreaterThan(0.55);
    expect(Math.max(...gaps)).toBeLessThan(0.06);
  });
});
