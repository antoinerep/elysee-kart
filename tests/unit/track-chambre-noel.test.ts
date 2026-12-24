/**
 * La Chambre, Nuit de Noël : tracé inchangé, rien au-dessus de la route sous 8 m, passage libre autour des cadeaux et choc
 * amorti, petit train jamais sur la route ni dans le décor, bots à l'arrivée, fête au dernier tour seulement.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import { placeCoins } from '../../src/coins/placement';
import { RaceManager } from '../../src/core/RaceManager';
import { createItemSystem } from '../../src/items/ItemSystem';
import { Kart } from '../../src/physics/Kart';
import { resolveObstacleCollisions } from '../../src/physics/collisions';
import * as T from '../../src/physics/tuning';
import { createTrack } from '../../src/track/cities/chambre';
import { NOEL_PILE, NOEL_RAIL_RADIUS, NOEL_TREE } from '../../src/track/props/chambre/noel';
import { PAPER, TWINKLE, partyAt } from '../../src/track/props/chambre/noelFx';
import { TRAIN } from '../../src/track/props/chambre/noelToys';
import { mirrorTrack } from '../../src/track/variants/mirror';
import { themeForTrack } from '../../src/audio/themes';

const normal = createTrack();
const track = createTrack({ variant: 'noel' });
const info = track.noel!;
const sp = track.spline;
const L = track.length;
const R = track.roadHalfWidth;
const W = track.wallHalfWidth;
const GO = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };
const [g0, g1] = track.features.gap;

/** Sommets d'un maillage fixe (instances comprises), dans le repère du circuit. */
function eachVertex(mesh: THREE.Mesh, fn: (v: THREE.Vector3) => void): void {
  const pos = mesh.geometry.getAttribute('position');
  const inst = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null;
  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  for (let k = 0; k < (inst ? inst.instanceMatrix.count : 1); k++) {
    if (inst) inst.getMatrixAt(k, m);
    for (let i = 0; i < pos.count; i++) fn(v.fromBufferAttribute(pos, i).applyMatrix4(m));
  }
}
const mesh = (name: string): THREE.Mesh => track.decor.getObjectByName(name) as THREE.Mesh;

describe('La Chambre — Nuit de Noël', { timeout: 120_000 }, () => {
  it('même tracé, mêmes éléments de jeu, même musique ; La Chambre normale sans fête', () => {
    expect(track.variant).toBe('noel');
    expect(L).toBe(normal.length);
    for (const k of ['itemBoxes', 'checkpoints', 'ramps', 'gridSlots', 'airRings', 'airCoins'] as const) expect(track[k]).toEqual(normal[k]);
    expect(track.boostPads).toEqual(normal.boostPads);
    expect(track.shortcuts!.map((s) => s.path)).toEqual(normal.shortcuts!.map((s) => s.path));
    for (let s = 0; s < L; s += 3)
      for (const lat of [-9, -4, 0, 4, 9]) {
        const p = new THREE.Vector3();
        const r = new THREE.Vector3();
        sp.frameAt(s, p, new THREE.Vector3(), r);
        const a = normal.sampleGround(p.x + r.x * lat, p.z + r.z * lat);
        const h = a && { ...a, normal: a.normal.clone() };
        const b = track.sampleGround(p.x + r.x * lat, p.z + r.z * lat);
        expect(b && { ...b }).toEqual(h);
      }
    expect(track.movingObstacles.slice(0, normal.movingObstacles.length)).toEqual(normal.movingObstacles);
    expect(themeForTrack('chambre:noel')).toBe('chambre');
    expect(normal.noel).toBeUndefined();
    expect(normal.setRoadHazards).toBeUndefined();
    expect(normal.updateShow).toBeUndefined();
    normal.root.traverse((o) => expect(o.name).not.toContain('noel'));
  });

  it('rien au-dessus de la route sous 8 m, sauf ce que La Chambre a déjà, et les cadeaux', () => {
    // les objets d'origine : mêmes sommets dans les deux circuits, retirés de la comparaison
    const key = (v: THREE.Vector3): string => `${v.x.toFixed(2)} ${v.y.toFixed(2)} ${v.z.toFixed(2)}`;
    const known = new Set<string>();
    eachVertex(normal.decor.getObjectByName('chambreToys') as THREE.Mesh, (v) => known.add(key(v)));
    const bad: string[] = [];
    const check = (name: string, v: THREE.Vector3): void => {
      const pr = sp.project(v);
      if (Math.abs(pr.lateral) > W) return;
      const s = pr.t * L;
      const h = v.y - sp.surfaceY(s, pr.lateral);
      if (s > g0 && s < g1 ? v.y < 30 && v.y > 0.5 : h > 0.15 && h < 8) bad.push(`${name} s=${s.toFixed(0)} lat ${pr.lateral.toFixed(1)} h ${h.toFixed(1)}`);
    };
    for (const n of ['sucres', 'sapin:boules', 'paquets', 'paquets:rubans', 'lueurs']) eachVertex(mesh(`chambre:noel:${n}`), (v) => check(n, v));
    eachVertex(mesh('chambreToys'), (v) => {
      if (!known.has(key(v))) check('jouets', v);
    });
    for (const b of info.bulbs) check('ampoule', new THREE.Vector3(b.x, b.y - b.size * 0.2, b.z));
    expect(bad.slice(0, 10)).toEqual([]);
    for (const o of info.overhead) expect(o.clear, `s=${o.s}`).toBeGreaterThan(8);
    expect(info.overhead.length).toBeGreaterThan(18);
  });

  it('cadeaux : 5 m libres de chaque côté, loin des boîtes, turbos, tremplins, pièces et du passage secret', () => {
    const coins = placeCoins(track).positions;
    const sc = track.shortcuts![0];
    expect(info.spots.length).toBe(6);
    for (const { x, y, z, s, lat } of info.spots) {
      expect(R - Math.abs(lat) - T.NOEL_GIFT_RADIUS).toBeGreaterThanOrEqual(5);
      expect(track.sampleGround(x, z)!.surface).toBe('road');
      expect(track.sampleGround(x, z)!.height).toBeCloseTo(y, 1);
      for (const b of track.itemBoxes!) expect(Math.hypot(b.x - x, b.z - z)).toBeGreaterThan(15);
      for (const b of track.ramps) expect(Math.abs(sp.wrapDelta(track.project(b.position).t * L - s))).toBeGreaterThan(30);
      for (const b of track.boostPads!) expect(Math.abs(sp.wrapDelta(b.s0 - s))).toBeGreaterThan(20);
      for (const b of coins) expect(Math.hypot(b.x - x, b.z - z)).toBeGreaterThan(T.NOEL_GIFT_RADIUS + 1.5);
      for (const u of [sc.entryT * L, sc.exitT * L]) expect(Math.abs(sp.wrapDelta(u - s))).toBeGreaterThan(20);
    }
    // le paquet tient dans son cylindre, à un coin près
    eachVertex(info.roadGifts, (v) => expect(Math.min(...info.spots.map((q) => Math.hypot(q.x - v.x, q.z - v.z)))).toBeLessThan(T.NOEL_GIFT_RADIUS + 0.55));
  });

  it('choc de face à pleine vitesse : amorti, jamais de tête-à-queue, le kart repart ; rien en Conjugaison', () => {
    const run = (tr: typeof track, i: number, off: number): { v: number; spin: number; yaw: number; min: number; past: number } => {
      const { s, lat } = info.spots[i];
      const p = new THREE.Vector3();
      const t = new THREE.Vector3();
      const r = new THREE.Vector3();
      sp.frameAt(s - 9, p, t, r);
      const q = info.spots[i];
      const k = new Kart(tr);
      const from = new THREE.Vector3(p.x + r.x * (lat + off), 0, p.z + r.z * (lat + off));
      from.y = tr.sampleGround(from.x, from.z)!.height;
      sp.frameAt(s, p, t, r);
      const yaw = Math.atan2(q.x + r.x * off - from.x, q.z + r.z * off - from.z);
      k.reset(from, yaw);
      k.speed = T.MAX_SPEED;
      k.velocity.set(Math.sin(yaw) * T.MAX_SPEED, 0, Math.cos(yaw) * T.MAX_SPEED);
      let spin = 0;
      let min = Infinity;
      for (let n = 0; n < 240; n++) {
        k.step(T.FIXED_DT, GO);
        resolveObstacleCollisions([k], tr.movingObstacles);
        spin = Math.max(spin, k.spinoutTime);
        min = Math.min(min, k.velocity.length());
      }
      return { v: k.velocity.length(), spin, yaw: Math.abs(k.yaw - yaw), min, past: sp.wrapDelta(track.project(k.position).t * L - s) };
    };
    const out: string[] = [];
    for (let i = 0; i < info.spots.length; i++)
      for (const off of [-0.8, 0, 0.8]) {
        const a = run(track, i, off);
        out.push(`${i}/${off} : ${(a.min * 3.6).toFixed(0)} km/h au plus bas, ${a.past.toFixed(0)} m plus loin`);
        expect(a.spin).toBe(0);
        expect(a.yaw).toBeLessThan(0.1);
        expect(a.past, `cadeau ${i}, écart ${off}`).toBeGreaterThan(T.NOEL_GIFT_RADIUS + T.KART_COLLISION_RADIUS); // toujours contourné en moins de 2 s, sans toucher au volant
      }
    console.info(`[noël] choc de face : ${out.join(' ; ')}`);
    track.setRoadHazards!(false);
    expect(info.roadGifts.visible).toBe(false);
    for (const o of info.obstacles) expect(Math.abs(o.position.x)).toBeGreaterThan(1e4);
    expect(run(track, 0, 0).past).toBeCloseTo(run(normal, 0, 0).past, 5);
    track.setRoadHazards!(true);
    expect(info.roadGifts.visible).toBe(true);
    info.obstacles.forEach((o, i) => expect(o.position.x).toBe(info.spots[i].x));
  });

  it('petit train : jamais sur la route ni dans le décor, sur toute sa boucle', () => {
    const { x, z } = NOEL_TREE;
    const half = TRAIN.half + 0.2;
    const [r0, r1] = [NOEL_RAIL_RADIUS - half, NOEL_RAIL_RADIUS + half + 0.5];
    // le train reste dans sa couronne, à toute heure
    for (let time = 0; time < 40; time += 1.3) {
      track.update!(0.1, time);
      info.train.updateMatrix();
      eachVertex(info.train, (v) => {
        v.applyMatrix4(info.train.matrix);
        const d = Math.hypot(v.x - x, v.z - z);
        expect(d > r0 && d < r1 && v.y < TRAIN.height + 0.4 && v.y > 0.3).toBe(true);
      });
    }
    for (let a = 0; a < 360; a += 2) {
      const q = new THREE.Vector3(x + Math.cos((a * Math.PI) / 180) * r1, 0, z + Math.sin((a * Math.PI) / 180) * r1);
      expect(Math.abs(sp.project(q).lateral)).toBeGreaterThan(W + 4);
      expect(q.z).toBeLessThan(163);
    }
    // aucun sommet du décor dans la couronne balayée (rails et tapis exceptés)
    const bad: string[] = [];
    track.decor.updateMatrixWorld(true);
    track.decor.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || o === info.train || /neige|flocons|guirlandes|lueur|chambreGlass/.test(o.name)) return;
      eachVertex(m, (v) => {
        v.applyMatrix4(m.matrixWorld);
        const d = Math.hypot(v.x - x, v.z - z);
        if (d > r0 && d < r1 && v.y > 0.7 && v.y < TRAIN.height + 0.3) bad.push(`${o.name} ${v.toArray().map((n) => n.toFixed(1))}`);
      });
    });
    for (const b of info.bulbs) {
      const d = Math.hypot(b.x - x, b.z - z);
      if (d > r0 && d < r1 && b.y < TRAIN.height + 0.5) bad.push(`ampoule ${b.x} ${b.y} ${b.z}`);
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });

  it('paquets du décor : derrière les murets, hors du passage secret et du vol', () => {
    const c = track.features.corridor;
    const p = new THREE.Vector3();
    for (const [x, z, w] of NOEL_PILE) {
      const reach = w * 0.77;
      expect(Math.abs(sp.project(new THREE.Vector3(x, 0, z)).lateral) - reach, `${x},${z}`).toBeGreaterThan(W);
      for (let u = 0; u < c.length; u += 2) {
        c.pointAt(u, 0, p);
        expect(Math.hypot(p.x - x, p.z - z) - reach).toBeGreaterThan(c.halfWidth);
      }
    }
  });

  it('bots (8 karts, 3 tours, 3 tirages) : tous finissent, personne coincé, course de même durée', () => {
    const run = (tr: typeof track, seed: number): { time: number; hits: number; stuck: number } => {
      const race = new RaceManager(new THREE.Scene(), tr, { playerCharacterId: 'philippe', difficulty: '150cc', demo: true, laps: 3, seed }, { createBotBrain, createItemSystem: (c) => createItemSystem(c, { seed }) });
      const touching = new Set<number>();
      const slow = new Float64Array(8);
      let hits = 0;
      let stuck = 0;
      let steps = 0;
      for (; !race.racers.every((q) => q.finished) && steps < 330 / T.FIXED_DT; steps++) {
        race.step(T.FIXED_DT, race.player.input);
        race.racers.forEach((q, i) => {
          const c = q.kart.position;
          const on = info.spots.some((g) => Math.hypot(g.x - c.x, g.z - c.z) < T.NOEL_GIFT_RADIUS + T.KART_COLLISION_RADIUS + 0.05);
          if (on && !touching.has(i)) hits++;
          if (on) touching.add(i);
          else touching.delete(i);
          slow[i] = race.raceTime > 3 && !q.finished && Math.abs(q.kart.speed) < 2 ? slow[i] + T.FIXED_DT : 0;
          stuck = Math.max(stuck, slow[i]);
        });
      }
      expect(race.racers.every((q) => q.finished)).toBe(true);
      race.dispose();
      return { time: steps * T.FIXED_DT, hits, stuck };
    };
    let [a, b, hits, stuck] = [0, 0, 0, 0];
    for (const seed of [7, 21, 58]) {
      a += run(normal, seed).time;
      const c = run(track, seed);
      b += c.time;
      hits += c.hits;
      stuck = Math.max(stuck, c.stuck);
    }
    const chances = 3 * 8 * 3 * info.spots.length;
    console.info(`[noël] bots : ${hits}/${chances} cadeaux touchés, arrêt le plus long ${stuck.toFixed(1)} s ; course : normale ${(a / 3).toFixed(1)} s, Noël ${(b / 3).toFixed(1)} s`);
    expect(stuck).toBeLessThan(5);
    expect(hits / chances).toBeLessThan(0.2);
    expect(Math.abs(b - a) / a).toBeLessThan(0.05);
  });

  it('dernier tour : flocons en papier et guirlandes plus vives, seulement à la fin ; aucun clignotement rapide', () => {
    expect([partyAt(0, 3), partyAt(1.9, 3), partyAt(2, 3), partyAt(2.2, 3), partyAt(0.5, 0)]).toEqual([0, 0, 0, 1, 0]);
    const { fx } = info;
    const drawn = (lap: number, high: boolean): number => {
      track.updateShow!(0, lap, 3);
      track.update!(1 / 60, 1);
      (fx.paper.onBeforeRender as unknown as (r: unknown) => void)({ shadowMap: { enabled: high } });
      return fx.paper.visible ? fx.paper.count : 0;
    };
    expect(drawn(1.5, true)).toBe(0);
    expect(drawn(2.5, true)).toBe(PAPER.pieces);
    expect(drawn(2.5, false)).toBeLessThan(PAPER.pieces / 2);
    expect(drawn(0, true)).toBe(0);
    expect(TWINKLE.speed / (2 * Math.PI)).toBeLessThan(0.5); // une pulsation en plus de 2 s
    expect(TWINKLE.depth).toBeLessThan(0.5);
  });

  it('budget : moins de 90 maillages, environ +15 % de triangles ; décor déterministe', () => {
    const count = (tr: typeof track): { n: number; tri: number; sum: number } => {
      let [n, tri, sum] = [0, 0, 0];
      tr.root.traverse((o) => {
        const m = o as THREE.InstancedMesh;
        if (!m.isMesh) return;
        n++;
        const fixed = /noel|chambreToys|chambreWalls/.test(m.name) && !m.name.includes('petitTrain');
        tri += ((m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3) * (m.isInstancedMesh ? m.instanceMatrix.count : 1);
        const a = m.isInstancedMesh ? m.instanceMatrix.array : m.geometry.getAttribute('position').array;
        for (let i = 0; fixed && i < a.length; i++) sum = (sum * 31 + Math.round(a[i] * 1000)) | 0;
      });
      return { n, tri, sum };
    };
    const [a, b, c] = [count(normal), count(track), count(createTrack({ variant: 'noel' }))];
    console.info(`[noël] maillages ${a.n} → ${b.n}, triangles ${a.tri} → ${b.tri} (+${((b.tri / a.tri - 1) * 100).toFixed(1)} %)`);
    expect(b.n).toBeLessThan(90);
    expect(b.tri / a.tri).toBeLessThan(1.17);
    expect(c.sum).toBe(b.sum);
  });

  it('miroir générique : cadeaux de l’autre côté, retirés avec les autres', () => {
    const mir = mirrorTrack(createTrack({ variant: 'noel' }));
    const n = normal.movingObstacles.length;
    expect(mir.movingObstacles![n].position.x).toBeCloseTo(-info.spots[0].x, 5);
    mir.setRoadHazards!(false);
    expect(Math.abs(mir.movingObstacles![n].position.x)).toBeGreaterThan(1e4);
    expect(() => mir.update!(1 / 60, 3)).not.toThrow();
  });
});
