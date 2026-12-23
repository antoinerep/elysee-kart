/**
 * Lille en braderie : tracé inchangé, passage libre à côté des tas de la chaussée, effet léger et identique pour tous,
 * bots qui les évitent, personne ni rien sur la piste, hauteur des fanions.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack, LILLE_LAYOUT } from '../../src/track/cities/lille';
import { BRADERIE_HEAPS } from '../../src/track/props/lille/braderie';
import { SIGNS } from '../../src/track/props/lille/braderieTexts';
import { getRacingLine } from '../../src/ai/racingLine';
import { placeCoins } from '../../src/coins/placement';
import { createBotBrain } from '../../src/ai/BotDriver';
import { RaceManager } from '../../src/core/RaceManager';
import { createItemSystem } from '../../src/items/ItemSystem';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { mirrorTrack } from '../../src/track/variants/mirror';
import type { KartInput } from '../../src/core/types';

const normal = createTrack();
const track = createTrack({ variant: 'braderie' });
const info = track.braderie!;
const L = track.length;
const W = track.wallHalfWidth;
const sp = track.spline;
const p = new THREE.Vector3();
const t = new THREE.Vector3();
const r = new THREE.Vector3();
const at = (s: number, lat: number): THREE.Vector3 => {
  sp.frameAt(((s % L) + L) % L, p, t, r);
  return new THREE.Vector3(p.x + r.x * lat, sp.surfaceY(((s % L) + L) % L, lat), p.z + r.z * lat);
};
const GO: KartInput = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };

/** Traverse le tas `i` tout droit à pleine vitesse ; renvoie la vitesse à la sortie et le cap final. */
function cross(tr: typeof track, i: number): { v: number; yaw: number; spin: number; pos: number[] } {
  const { s, lat } = BRADERIE_HEAPS[i];
  const a = at(s - 6, lat);
  const c = at(s, lat);
  const k = new Kart(tr);
  const yaw = Math.atan2(c.x - a.x, c.z - a.z);
  k.reset(a, yaw);
  k.speed = T.MAX_SPEED;
  k.velocity.set(Math.sin(yaw) * T.MAX_SPEED, 0, Math.cos(yaw) * T.MAX_SPEED);
  let spin = 0;
  for (let n = 0; n < 50; n++) {
    k.step(1 / 120, GO);
    spin = Math.max(spin, k.spinoutTime);
  }
  return { v: k.speed, yaw: k.yaw - yaw, spin, pos: k.position.toArray() };
}

describe('Lille — braderie', { timeout: 120000 }, () => {
  it('même tracé, mêmes éléments de jeu ; Lille normal sans braderie', () => {
    expect(track.variant).toBe('braderie');
    expect(L).toBe(normal.length);
    expect(track.itemBoxes).toEqual(normal.itemBoxes);
    expect(track.checkpoints).toEqual(normal.checkpoints);
    expect(track.ramps).toEqual(normal.ramps);
    expect(normal.braderie).toBeUndefined();
    expect(normal.updateCrowd).toBeUndefined();
    const names: string[] = [];
    normal.root.traverse((o) => names.push(o.name));
    expect(names.some((n) => n.includes('braderie'))).toBe(false);
  });

  it('4 à 6 tas sur la chaussée, passage libre à côté, loin des boîtes, pads, tremplins et pièces', () => {
    expect(BRADERIE_HEAPS.length).toBeGreaterThanOrEqual(4);
    expect(BRADERIE_HEAPS.length).toBeLessThanOrEqual(6);
    const coins = placeCoins(track).positions;
    for (const { s, lat } of BRADERIE_HEAPS) {
      const R = track.roadHalfWidth;
      expect(Math.max(R - lat, R + lat) - T.BRADERIE_HEAP_HALF_WIDTH).toBeGreaterThan(8.5);
      expect(Math.min(R - lat, R + lat) - T.BRADERIE_HEAP_HALF_WIDTH).toBeGreaterThan(4);
      const c = at(s, lat);
      expect(track.sampleGround(c.x, c.z)!.surface).toBe('offroad');
      for (const l of [lat - 2.2, lat + 2.2]) {
        const q = at(s, l);
        expect(track.sampleGround(q.x, q.z)!.surface).not.toBe('offroad');
      }
      for (const m of [...LILLE_LAYOUT.ramps, ...LILLE_LAYOUT.pads, ...LILLE_LAYOUT.itemRows]) expect(Math.abs(m.t * L - s)).toBeGreaterThan(20);
      for (const k of coins) expect(Math.hypot(k.x - c.x, k.z - c.z)).toBeGreaterThan(2.5);
    }
  });

  it('traversée : 5 à 20 km/h de moins, jamais de tête-à-queue, cap gardé', () => {
    const losses: string[] = [];
    for (let i = 0; i < BRADERIE_HEAPS.length; i++) {
      const a = cross(normal, i);
      const b = cross(track, i);
      const loss = (a.v - b.v) * 3.6;
      losses.push(loss.toFixed(1));
      expect(loss).toBeGreaterThan(5);
      expect(loss).toBeLessThan(20);
      expect(b.spin).toBe(0);
      expect(Math.abs(b.yaw)).toBeLessThan(0.02);
    }
    console.info(`[braderie] vitesse perdue (km/h) : ${losses.join(', ')}`);
  });

  it('déterministe : le sol ne dépend ni du temps ni des passages', () => {
    const other = createTrack({ variant: 'braderie' });
    const k = at(BRADERIE_HEAPS[0].s, BRADERIE_HEAPS[0].lat);
    for (let n = 0; n < 90; n++) other.updateCrowd!(n / 30, [k.clone().setX(k.x - 4 + n * 0.1)], 1);
    expect(other.braderie!.heaps.passes[0]).toBe(1);
    for (let i = 0; i < 3; i++) expect(cross(other, i)).toEqual(cross(track, i));
  });

  it('coquilles : soulevées une fois par passage, pas en l’air, remises à zéro pour une nouvelle course', () => {
    const h = info.heaps;
    const c = h.centers[2];
    const k = new THREE.Vector3(c.x, c.y + 2, c.z);
    h.update(10, [k], 1, 1);
    expect(h.passes[2]).toBe(0);
    k.y = c.y;
    h.update(10.1, [k], 1, 1);
    h.update(10.2, [k], 1, 1);
    expect(h.passes[2]).toBe(1);
    expect(h.age(2, 10.6)).toBeCloseTo(0.5, 6);
    h.update(0, [], 0, 1);
    expect(h.passes[2]).toBe(0);
    expect(h.age(2, 0)).toBe(Infinity);
  });

  it('bots : la ligne de course passe à côté de chaque tas', () => {
    const line = getRacingLine(track);
    for (const { s, lat } of BRADERIE_HEAPS)
      for (let d = -3; d <= 3; d++) expect(Math.abs(line.offsetAt(s + d) - lat)).toBeGreaterThan(T.BRADERIE_HEAP_HALF_WIDTH + 0.6);
  });

  it('bots en course (8 karts, 3 tours, 3 tirages) : ils évitent la grande majorité des tas et finissent', () => {
    const runs: string[] = [];
    let hits = 0;
    let chances = 0;
    for (const seed of [7, 21, 58]) {
      const race = new RaceManager(new THREE.Scene(), track, { playerCharacterId: 'philippe', difficulty: '150cc', demo: true, seed }, { createBotBrain, createItemSystem });
      const inside = new Set<string>();
      let n = 0;
      for (let k = 0; race.phase !== 'finished' && k < 330 / T.FIXED_DT; k++) {
        race.step(T.FIXED_DT, GO);
        race.racers.forEach((q, i) => {
          const pos = q.kart.position;
          const on = info.heaps.contains(pos.x, pos.z) && !q.kart.airborne;
          if (on && !inside.has(`${i}`)) n++;
          if (on) inside.add(`${i}`);
          else inside.delete(`${i}`);
        });
      }
      expect(race.phase).toBe('finished');
      hits += n;
      chances += 8 * 3 * BRADERIE_HEAPS.length;
      runs.push(`${n}/${8 * 3 * BRADERIE_HEAPS.length}`);
      race.dispose();
    }
    console.info(`[braderie] tas touchés par les bots : ${runs.join(', ')}`);
    expect(hits / chances).toBeLessThan(0.2);
  });

  it('rien sur la piste : étals, tas et gens derrière les murets ; fanions à plus de 8 m', () => {
    const v = new THREE.Vector3();
    const m = new THREE.Matrix4();
    let low = Infinity;
    let people = 0;
    track.root.traverse((o) => {
      if (!o.name.startsWith('lille:braderie') || o.name.endsWith(':lod') || o.name === 'lille:braderie:tas') return;
      const mesh = o as THREE.InstancedMesh;
      if (mesh.isInstancedMesh) {
        for (let i = 0; i < mesh.instanceMatrix.count; i++) {
          mesh.getMatrixAt(i, m);
          v.setFromMatrixPosition(m);
          expect(Math.abs(sp.lateralOf(v.x, v.z)), mesh.name).toBeGreaterThan(W + 0.3);
        }
        if (o.name.includes('chineurs')) people += mesh.instanceMatrix.count;
        return;
      }
      const pos = mesh.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        if (Math.abs(sp.lateralOf(v.x, v.z)) >= W) continue;
        low = Math.min(low, v.y - (track.sampleGround(v.x, v.z)?.height ?? 0));
      }
    });
    expect(low).toBeGreaterThan(8);
    expect(people).toBe(info.people);
  });

  it('une vraie braderie : longueur d’étals, tas géants, foule, enseignes accentuées', () => {
    const giants = info.piles.filter((q) => q.h >= 3);
    console.info(`[braderie] ${info.stalls} étals sur ${Math.round(info.stallMeters)} m, ${info.piles.length} tas dont ${giants.length} de 3 m et plus, ${info.people} chineurs, ${info.signs} enseignes`);
    expect(info.stallMeters).toBeGreaterThan(400);
    expect(giants.length).toBeGreaterThan(15);
    expect(info.people).toBeGreaterThan(200);
    expect(Object.keys(SIGNS).length).toBe(32);
    expect(SIGNS.vaisselle).toContain('É');
  });

  it('miroir générique : sol et coquilles symétrisés', () => {
    const mir = mirrorTrack(createTrack({ variant: 'braderie' }));
    const c = info.heaps.centers[1];
    expect(mir.sampleGround(-c.x, c.z)!.surface).toBe('offroad');
    mir.updateCrowd!(1, [new THREE.Vector3(-c.x, c.y, c.z)], 1);
    expect((mir.mirrorOf as typeof track).braderie!.heaps.passes[1]).toBe(1);
  });
});
