/**
 * Venise, carnaval : tracé inchangé, tas de confettis traversables que les bots gèrent, bateaux qui ne se croisent jamais de
 * trop près, rien ni personne sur la piste, grand lâcher au dernier tour, décor identique pour tous.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import { getRacingLine } from '../../src/ai/racingLine';
import { placeCoins } from '../../src/coins/placement';
import { RaceManager } from '../../src/core/RaceManager';
import type { KartInput } from '../../src/core/types';
import { createItemSystem } from '../../src/items/ItemSystem';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { createTrack } from '../../src/track/cities/venise';
import { CARNAVAL_HEAPS } from '../../src/track/props/venise/carnaval';
import { PUFF, RAIN, releaseAt } from '../../src/track/props/venise/carnavalFx';
import { costumeGeometry, COSTUMES } from '../../src/track/props/venise/carnavalMasques';
import { waterDist } from '../../src/track/props/venise/layout';
import { mirrorTrack } from '../../src/track/variants/mirror';

const normal = createTrack();
const track = createTrack({ variant: 'carnaval' });
const info = track.carnaval!;
const sp = track.spline;
const L = track.length;
const W = track.wallHalfWidth;
const R = track.roadHalfWidth;
const GO: KartInput = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };
const p = new THREE.Vector3();
const t = new THREE.Vector3();
const r = new THREE.Vector3();
const at = (s: number, lat: number): THREE.Vector3 => {
  sp.frameAt(((s % L) + L) % L, p, t, r);
  return new THREE.Vector3(p.x + r.x * lat, sp.surfaceY(((s % L) + L) % L, lat), p.z + r.z * lat);
};

/** Traverse le tas `i` tout droit à pleine vitesse. */
function cross(tr: typeof track, i: number): { v: number; yaw: number; spin: number } {
  const { s, lat } = CARNAVAL_HEAPS[i];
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
  return { v: k.speed, yaw: k.yaw - yaw, spin };
}

describe('Venise — carnaval', { timeout: 120_000 }, () => {
  it('même tracé, mêmes éléments de jeu ; Venise normale sans fête', () => {
    expect(track.variant).toBe('carnaval');
    expect(L).toBe(normal.length);
    for (const k of ['itemBoxes', 'checkpoints', 'ramps', 'gridSlots'] as const) expect(track[k]).toEqual(normal[k]);
    expect(track.movingObstacles!.length).toBe(normal.movingObstacles!.length);
    expect(normal.carnaval).toBeUndefined();
    expect(normal.updateCrowd).toBeUndefined();
    expect(normal.orchestra).toBeUndefined();
    normal.root.traverse((o) => expect(o.name).not.toContain('carnaval'));
  });

  it('tas : voie libre des deux côtés, loin des boîtes, pads, tremplins et pièces, hors de la ligne des bots', () => {
    const line = getRacingLine(track);
    const coins = placeCoins(track).positions;
    for (const { s, lat } of CARNAVAL_HEAPS) {
      const c = at(s, lat);
      const free = R - Math.abs(lat) - T.CARNAVAL_HEAP_HALF_WIDTH;
      expect(free).toBeGreaterThan(4 * T.KART_COLLISION_RADIUS);
      expect(track.sampleGround(c.x, c.z)!.surface).toBe('offroad');
      for (const side of [-1, 1]) {
        const q = at(s, lat + side * (T.CARNAVAL_HEAP_HALF_WIDTH + 0.6));
        expect(track.sampleGround(q.x, q.z)!.surface).toBe('road');
      }
      for (const b of track.itemBoxes!) expect(Math.hypot(b.x - c.x, b.z - c.z)).toBeGreaterThan(8);
      for (const b of track.ramps) expect(Math.abs(sp.wrapDelta(track.project(b.position).t * L - s))).toBeGreaterThan(20);
      for (const b of coins) expect(Math.hypot(b.x - c.x, b.z - c.z)).toBeGreaterThan(2.5);
      for (let d = -3; d <= 3; d++) expect(Math.abs(line.offsetAt(s + d) - lat)).toBeGreaterThan(T.CARNAVAL_HEAP_HALF_WIDTH + 0.6);
    }
  });

  it('traversée : 5 à 20 km/h de moins, jamais de tête-à-queue, cap gardé ; rien en Conjugaison', () => {
    const lost = CARNAVAL_HEAPS.map((_, i) => {
      const [a, b] = [cross(normal, i), cross(track, i)];
      expect(b.spin).toBe(0);
      expect(Math.abs(b.yaw - a.yaw)).toBeLessThan(0.02);
      return (a.v - b.v) * 3.6;
    });
    console.info(`[carnaval] vitesse perdue (km/h) : ${lost.map((v) => v.toFixed(1)).join(', ')}`);
    for (const v of lost) {
      expect(v).toBeGreaterThan(5);
      expect(v).toBeLessThan(20);
    }
    const c = at(CARNAVAL_HEAPS[0].s, CARNAVAL_HEAPS[0].lat);
    track.setRoadHazards!(false);
    expect(track.sampleGround(c.x, c.z)!.surface).toBe('road');
    expect(info.heaps.mesh.visible).toBe(false);
    track.setRoadHazards!(true);
    expect(track.sampleGround(c.x, c.z)!.surface).toBe('offroad');
  });

  it('bots (8 karts, 3 tours, 3 tirages) : tous finissent, peu de tas touchés, temps au tour de Venise normale', () => {
    const run = (tr: typeof track, seed: number): { lap: number; hits: number; stuck: number } => {
      const race = new RaceManager(new THREE.Scene(), tr, { playerCharacterId: 'philippe', difficulty: '150cc', demo: true, seed }, { createBotBrain, createItemSystem });
      const inside = new Set<number>();
      const slow = new Float64Array(8);
      let hits = 0;
      let stuck = 0;
      let steps = 0;
      for (; race.phase !== 'finished' && steps < 330 / T.FIXED_DT; steps++) {
        race.step(T.FIXED_DT, GO);
        race.racers.forEach((q, i) => {
          const c = q.kart.position;
          const on = info.heaps.contains(c.x, c.z) && !q.kart.airborne;
          if (on && !inside.has(i)) hits++;
          if (on) inside.add(i);
          else inside.delete(i);
          slow[i] = on && q.kart.velocity.length() < 3 && (q.kart as Kart).spinoutTime <= 0 ? slow[i] + T.FIXED_DT : 0;
          stuck = Math.max(stuck, slow[i]);
        });
      }
      expect(race.phase).toBe('finished');
      race.dispose();
      return { lap: (steps * T.FIXED_DT) / 3, hits, stuck };
    };
    let hits = 0;
    let [a, b] = [0, 0];
    for (const seed of [7, 21, 58]) {
      const [n, c] = [run(normal, seed), run(track, seed)];
      a += n.lap / 3;
      b += c.lap / 3;
      hits += c.hits;
      expect(c.stuck).toBeLessThan(1);
    }
    const chances = 3 * 8 * 3 * CARNAVAL_HEAPS.length;
    console.info(`[carnaval] bots : ${hits}/${chances} tas touchés ; course / 3 tours : normale ${a.toFixed(2)} s, carnaval ${b.toFixed(2)} s`);
    expect(hits / chances).toBeLessThan(0.2);
    expect(Math.abs(b - a) / a).toBeLessThan(0.04);
  });

  it('rien sur la piste : foule et étals derrière les murets, lanternes et portiques à plus de 8 m', () => {
    const v = new THREE.Vector3();
    const m = new THREE.Matrix4();
    let people = 0;
    let low = Infinity;
    track.root.traverse((o) => {
      if (!o.name.startsWith('venise:carnaval')) return;
      const mesh = o as THREE.InstancedMesh;
      if (o.name.includes(':foule:')) {
        const anim = mesh.geometry.getAttribute('iAnim');
        for (let i = 0; i < mesh.instanceMatrix.count; i++) {
          mesh.getMatrixAt(i, m);
          v.setFromMatrixPosition(m);
          // un couple tourne autour de son point : rayon du manège compris
          const reach = anim.getX(i) === 3 ? anim.getZ(i) + 0.4 : 0;
          expect(Math.abs(sp.lateralOf(v.x, v.z)) - reach, `${o.name} ${v.toArray()}`).toBeGreaterThan(W + 0.3);
          people++;
        }
      } else if (o.name.endsWith('lanternes')) {
        const pos = mesh.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i);
          if (Math.abs(sp.lateralOf(v.x, v.z)) < W) low = Math.min(low, v.y - (track.sampleGround(v.x, v.z)?.height ?? 0));
        }
      }
    });
    expect(people).toBe(info.people);
    expect(low).toBeGreaterThan(8);
    for (const o of info.overhead) expect(o.clear).toBeGreaterThan(8);
    console.info(`[carnaval] ${people} masques dont ${info.dancers} danseurs, ${info.lanterns} lanternes en ${info.overhead.length} traversées (au plus bas ${low.toFixed(1)} m), ${info.facadeMasks} masques de façade, ${info.stalls} étals`);
  });

  it('une vraie fête : bal, orchestre, cinq silhouettes, lanternes tout le long', () => {
    expect(info.dancers).toBeGreaterThan(24);
    expect(info.people).toBeGreaterThan(200);
    expect(info.facadeMasks).toBeGreaterThan(12);
    expect(info.stalls).toBeGreaterThan(9);
    expect(info.overhead.filter((o) => o.kind === 'portique').length).toBe(6);
    expect(track.orchestra!.playsTheme).toBe(true);
    for (const c of COSTUMES) {
      const [near, mid, far] = costumeGeometry(c).userData.ranges as Array<[number, number]>;
      expect(near[1]).toBeGreaterThan(mid[1]);
      expect(mid[1]).toBeGreaterThan(far[1]);
      expect(near[1] / 3).toBeLessThan(190);
      expect(far[1] / 3).toBeLessThan(56);
    }
    // jamais plus de 60 m sans lanterne ni portique, hors grand saut et Rialto
    const s = info.overhead.map((o) => o.s).sort((x, y) => x - y);
    expect(Math.max(...s.map((v, i) => (i ? v - s[i - 1] : 0)))).toBeLessThan(110);
  });

  it('bateaux : jamais à moins de 4,5 m l’un de l’autre, dans l’eau, sans demi-tour brutal', () => {
    const boats = track.root.getObjectByName('veniseGondolas') as THREE.InstancedMesh;
    const barges = track.root.getObjectByName('veniseGondolas:parade') as THREE.InstancedMesh;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const f = new THREE.Vector3();
    const c = new THREE.Vector3();
    const s = new THREE.Vector3();
    const n = boats.count + barges.count;
    const yaw = new Float64Array(n);
    const pos = Array.from({ length: n }, () => new THREE.Vector3());
    let closest = Infinity;
    let turn = 0;
    let shore = Infinity;
    const step = 0.25;
    for (let time = 0; time < 420; time += step) {
      track.update(step, time);
      for (let i = 0; i < n; i++) {
        (i < boats.count ? boats : barges).getMatrixAt(i < boats.count ? i : i - boats.count, m);
        m.decompose(c, q, s);
        pos[i].copy(c);
        shore = Math.min(shore, -waterDist(c.x, c.z));
        f.set(0, 0, 1).applyQuaternion(q);
        const w = Math.atan2(f.x, f.z);
        if (time > 0) turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(w - yaw[i]), Math.cos(w - yaw[i]))) / step);
        yaw[i] = w;
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) closest = Math.min(closest, pos[i].distanceTo(pos[j]));
    }
    console.info(`[carnaval] ${boats.count} gondoles, ${barges.count} barques : écart mini ${closest.toFixed(1)} m, rive ${shore.toFixed(1)} m, virage ${turn.toFixed(2)} rad/s`);
    expect(closest).toBeGreaterThan(4.5);
    expect(shore).toBeGreaterThan(1);
    expect(turn).toBeLessThan(0.95);
  });

  it('confettis : volées derrière les karts, grand lâcher au dernier tour seulement', () => {
    const fx = info.confetti;
    expect([releaseAt(0, 3), releaseAt(1.9, 3), releaseAt(2, 3), releaseAt(2.1, 3)]).toEqual([0, 0, 0, 1]);
    expect(releaseAt(2.02, 3)).toBeCloseTo(0.5, 5);
    const renderer = { shadowMap: { enabled: true } } as THREE.WebGLRenderer;
    const drawn = (lap: number, high = true): number => {
      track.updateShow!(0, lap, 3);
      renderer.shadowMap.enabled = high;
      (fx.mesh.onBeforeRender as (r: THREE.WebGLRenderer) => void)(renderer);
      return fx.mesh.count;
    };
    const puffs = PUFF.slots * PUFF.pieces;
    expect(drawn(0.5)).toBe(puffs + RAIN.calmPieces);
    expect(drawn(2.5)).toBe(puffs + RAIN.fullPieces);
    expect(drawn(2.5, false)).toBeLessThan(puffs + RAIN.fullPieces * 0.41);
    const kart = at(120, 0);
    const before = fx.puffs.filter((v) => v.w > 0).length;
    for (let i = 0; i < 60; i++) {
      kart.copy(at(120 + i * 0.4, 0));
      track.updateCrowd!(1 + i / 60, [kart], 1);
    }
    expect(fx.puffs.filter((v) => v.w > 0).length).toBeGreaterThan(before + 2);
    track.updateCrowd!(0, [kart], 1);
    expect(fx.puffs.every((v) => v.w < 0)).toBe(true);
  });

  it('déterministe : deux constructions donnent le même décor', () => {
    const other = createTrack({ variant: 'carnaval' });
    const digest = (tr: typeof track): string[] => {
      const out: string[] = [];
      tr.root.traverse((o) => {
        if (!o.name.startsWith('venise:carnaval')) return;
        const mesh = o as THREE.InstancedMesh;
        const a = mesh.isInstancedMesh ? mesh.instanceMatrix.array : mesh.geometry.getAttribute('position').array;
        let h = 0;
        for (let i = 0; i < a.length; i++) h = (h * 31 + Math.round(a[i] * 1000)) | 0;
        // la matrice des tas dépend des passages déjà joués
        out.push(o.name.endsWith(':tas') ? o.name : `${o.name} ${a.length} ${h}`);
      });
      return out;
    };
    expect(digest(other)).toEqual(digest(track));
    expect(other.carnaval!.people).toBe(info.people);
  });

  it('miroir générique : tas de l’autre côté', () => {
    const mir = mirrorTrack(createTrack({ variant: 'carnaval' }));
    const c = info.heaps.centers[1];
    expect(mir.sampleGround(-c.x, c.z)!.surface).toBe('offroad');
  });
});
