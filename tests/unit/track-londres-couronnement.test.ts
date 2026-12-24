/**
 * Londres, couronnement : tracé inchangé, thé versé à heure fixe et évitable, attelages qui ne traversent rien, rien ni
 * personne sur la piste, budget tenu, même fête pour tous.
 */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import { getRacingLine } from '../../src/ai/racingLine';
import { placeCoins } from '../../src/coins/placement';
import { RaceManager } from '../../src/core/RaceManager';
import type { KartInput } from '../../src/core/types';
import { createItemSystem } from '../../src/items/ItemSystem';
import { Kart } from '../../src/physics/Kart';
import { splitSharedMaterials } from '../../src/render/materialVariants';
import * as T from '../../src/physics/tuning';
import { createTrack } from '../../src/track/cities/londres';
import { COACH_WAY, OVER_ROAD } from '../../src/track/props/londres/couronnement';
import { TEAPOTS, TEA_LATERAL, teaPhase, type TeaPhase } from '../../src/track/props/londres/couronnementTea';
import { CORONATION_SIGNS } from '../../src/track/props/londres/couronnementTexts';
import { mirrorTrack } from '../../src/track/variants/mirror';

const normal = createTrack();
const track = createTrack({ variant: 'couronnement' });
const info = track.couronnement!;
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
const state = (i: number, time: number): TeaPhase => ({ ...teaPhase(i, time, { tilt: 0, stream: 0, puddle: 0, warn: 0 }) });
/** Instant où la flaque `i` est pleine. */
const full = (i: number): number => TEAPOTS[i].delay + T.CORONATION_TEA_CYCLE - T.CORONATION_TEA_DRY - 0.2;
const at0 = (): void => track.stepObstacles!(0);

describe('Londres — couronnement', { timeout: 120_000 }, () => {
  it('même tracé, mêmes éléments de jeu ; Londres normal sans fête', () => {
    expect(track.variant).toBe('couronnement');
    expect(L).toBe(normal.length);
    for (const k of ['itemBoxes', 'checkpoints', 'gridSlots'] as const) expect(track[k]).toEqual(normal[k]);
    expect(track.ramps.length).toBe(normal.ramps.length);
    expect(track.movingObstacles).toEqual([]);
    expect(normal.couronnement).toBeUndefined();
    expect(normal.stepObstacles).toBeUndefined();
    expect(normal.updateShow).toBeUndefined();
    normal.root.traverse((o) => expect(o.name).not.toContain('couronnement'));
    expect(track.root.getObjectByName('londonDrizzle')).toBeUndefined();
  });

  it('théières : flaque à l’écart de la ligne des bots, des boîtes, pads, tremplins et pièces', () => {
    const line = getRacingLine(track);
    const coins = placeCoins(track).positions;
    const pads = track.boostPads!;
    for (const { s } of TEAPOTS) {
      const c = at(s, TEA_LATERAL);
      const [inner, outer] = [TEA_LATERAL + T.CORONATION_TEA_HALF_WIDTH, TEA_LATERAL - T.CORONATION_TEA_HALF_WIDTH];
      expect(outer).toBeGreaterThan(-R);
      expect(R - inner).toBeGreaterThan(6 * T.KART_COLLISION_RADIUS); // large passage à droite
      for (const b of track.itemBoxes!) expect(Math.hypot(b.x - c.x, b.z - c.z)).toBeGreaterThan(20);
      for (const b of track.ramps) expect(Math.abs(sp.wrapDelta(track.project(b.position).t * L - s))).toBeGreaterThan(40);
      for (const b of pads) expect(Math.abs(sp.wrapDelta(b.s0 - s))).toBeGreaterThan(20);
      for (const b of coins) expect(Math.hypot(b.x - c.x, b.z - c.z)).toBeGreaterThan(T.CORONATION_TEA_HALF_LENGTH + 2);
      for (let d = -6; d <= 6; d++) expect(line.offsetAt(s + d)).toBeGreaterThan(inner + 1.5);
    }
  });

  it('thé : sec au départ, annoncé deux secondes, effet pendant la flaque seulement, fonction pure du temps', () => {
    TEAPOTS.forEach(({ s, delay }, i) => {
      const c = at(s, TEA_LATERAL);
      expect(state(i, 0)).toEqual({ tilt: 0, stream: 0, puddle: 0, warn: 0 });
      expect(state(i, -3)).toEqual(state(i, 0));
      let warned = -1;
      let wet = -1;
      for (let time = 0; time < delay + T.CORONATION_TEA_CYCLE; time += 0.05) {
        const q = state(i, time);
        if (warned < 0 && q.warn > 0) warned = time;
        if (wet < 0 && q.puddle > 0) wet = time;
        track.stepObstacles!(time);
        const hit = track.sampleGround(c.x, c.z)!;
        expect(hit.surface).toBe(q.puddle >= 0.05 ? 'water' : 'road');
      }
      expect(wet - warned).toBeGreaterThan(T.CORONATION_TEA_WARNING - 0.1);
      track.stepObstacles!(full(i));
      const hit = track.sampleGround(c.x, c.z)!;
      expect([hit.surface, hit.grip, hit.speedMult]).toEqual(['water', T.CORONATION_TEA_GRIP, T.CORONATION_TEA_SPEED]);
      const beside = at(s, TEA_LATERAL + T.CORONATION_TEA_HALF_WIDTH + 0.4);
      expect(track.sampleGround(beside.x, beside.z)!.surface).toBe('road');
      // ordre des appels indifférent
      track.stepObstacles!(3);
      track.stepObstacles!(full(i) + T.CORONATION_TEA_CYCLE);
      expect(track.sampleGround(c.x, c.z)!.surface).toBe('water');
    });
    // jamais deux flaques pleines qui commencent ensemble
    expect(new Set(TEAPOTS.map((q) => q.delay)).size).toBe(TEAPOTS.length);
    track.setRoadHazards!(false);
    track.stepObstacles!(full(0));
    const c = at(TEAPOTS[0].s, TEA_LATERAL);
    expect(track.sampleGround(c.x, c.z)!.surface).toBe('road');
    expect(info.tea.puddles.visible).toBe(false);
    track.setRoadHazards!(true);
    expect(track.sampleGround(c.x, c.z)!.surface).toBe('road'); // nouvelle course : sec
    at0();
  });

  it('traversée de la flaque : un peu plus lent, jamais de tête-à-queue', () => {
    const cross = (tr: typeof track, i: number): { v: number; yaw: number; spin: number } => {
      const { s } = TEAPOTS[i];
      const [a, c] = [at(s - 9, TEA_LATERAL), at(s, TEA_LATERAL)];
      const k = new Kart(tr);
      const yaw = Math.atan2(c.x - a.x, c.z - a.z);
      k.reset(a, yaw);
      k.speed = T.MAX_SPEED;
      k.velocity.set(Math.sin(yaw) * T.MAX_SPEED, 0, Math.cos(yaw) * T.MAX_SPEED);
      let spin = 0;
      for (let n = 0; n < 60; n++) {
        k.step(1 / 120, GO);
        spin = Math.max(spin, k.spinoutTime);
      }
      return { v: k.speed, yaw: k.yaw - yaw, spin };
    };
    const lost = TEAPOTS.map((_, i) => {
      track.stepObstacles!(full(i));
      const [a, b] = [cross(normal, i), cross(track, i)];
      expect(b.spin).toBe(0);
      expect(Math.abs(b.yaw - a.yaw)).toBeLessThan(0.03);
      return (a.v - b.v) * 3.6;
    });
    at0();
    console.info(`[couronnement] vitesse perdue dans le thé (km/h) : ${lost.map((v) => v.toFixed(1)).join(', ')}`);
    for (const v of lost) {
      expect(v).toBeGreaterThan(0.5);
      expect(v).toBeLessThan(20);
    }
  });

  it('bots (8 karts, 3 tours, 3 tirages) : tous finissent, peu de thé touché, temps de Londres normal', () => {
    const run = (tr: typeof track, seed: number): { lap: number; hits: number } => {
      const race = new RaceManager(new THREE.Scene(), tr, { playerCharacterId: 'philippe', difficulty: '150cc', demo: true, seed }, { createBotBrain, createItemSystem });
      const inside = new Set<number>();
      let hits = 0;
      let steps = 0;
      for (; race.phase !== 'finished' && steps < 330 / T.FIXED_DT; steps++) {
        race.step(T.FIXED_DT, GO);
        tr.update?.(T.FIXED_DT, steps * T.FIXED_DT);
        race.racers.forEach((q, i) => {
          const c = q.kart.position;
          const on = info.tea.contains(c.x, c.z) && !q.kart.airborne && tr === track;
          if (on && !inside.has(i)) hits++;
          if (on) inside.add(i);
          else inside.delete(i);
        });
      }
      expect(race.phase).toBe('finished');
      race.dispose();
      return { lap: (steps * T.FIXED_DT) / 3, hits };
    };
    let [hits, a, b] = [0, 0, 0];
    for (const seed of [7, 21, 58]) {
      const [n, c] = [run(normal, seed), run(track, seed)];
      a += n.lap / 3;
      b += c.lap / 3;
      hits += c.hits;
    }
    const chances = 3 * 8 * 3 * TEAPOTS.length;
    console.info(`[couronnement] bots : ${hits}/${chances} flaques touchées ; course / 3 tours : normale ${a.toFixed(2)} s, couronnement ${b.toFixed(2)} s`);
    expect(hits / chances).toBeLessThan(0.15);
    expect(Math.abs(b - a) / a).toBeLessThan(0.04);
    track.setRoadHazards!(true);
  });

  it('attelages : hors de la piste, sur le quai, sans traverser ni arbre, ni passant, ni théière, ni se rejoindre', () => {
    const solids: Array<[string, number, number, number]> = [];
    const m = new THREE.Matrix4();
    const v = new THREE.Vector3();
    const near = (x: number, z: number): boolean => x > 80 && x < 400 && z > -195 && z < -155;
    track.root.traverse((o) => {
      const mesh = o as THREE.InstancedMesh;
      if (!mesh.isInstancedMesh || !/^londonTrees|^passants|couronnement:(gardes|ballons|the:pots)/.test(o.name)) return;
      for (let i = 0; i < mesh.instanceMatrix.count; i++) {
        mesh.getMatrixAt(i, m);
        v.setFromMatrixPosition(m);
        if (!near(v.x, v.z)) continue;
        // un promeneur va et vient le long de son cap
        const anim = mesh.geometry.getAttribute('iAnim');
        if (o.name.startsWith('passants') && anim.getX(i) === 2) {
          const [dx, dz] = [m.elements[8], m.elements[10]];
          for (let q = -1; q <= 1; q += 0.25) solids.push([o.name, v.x + dx * q * anim.getZ(i), v.z + dz * q * anim.getZ(i), 0.45]);
        } else solids.push([o.name, v.x, v.z, o.name.startsWith('londonTrees') ? 2.75 : o.name.includes('the:pots') ? 1.6 : 0.5]);
      }
    });
    expect(solids.length).toBeGreaterThan(40);
    // décor fixe entre 0,3 et 5,5 m de haut : réverbères, garde-corps, panneaux, socles
    const fixed: Array<[number, number]> = [];
    track.root.traverse((o) => {
      if (o.name !== 'structures' && o.name !== 'londres:couronnement:fete' && !o.name.startsWith('londonTown')) return;
      const pos = (o as THREE.Mesh).geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
        if (y > 0.3 && y < 5.5 && near(x, z)) fixed.push([x, z]);
      }
    });
    const movers: Array<{ x: number; z: number; r: number; team: number }> = [];
    let clear = Infinity;
    let wall = Infinity;
    let meet = Infinity;
    const HALF = 1.35;
    for (let time = 0; time < info.routes.period; time += 0.5) {
      track.updateShow!(time, 0, 3);
      movers.length = 0;
      for (const [team, c] of [info.coach, info.dogCoach].entries())
        for (const z of [-2.2, -0.9, 0.4, 1.7]) {
          v.set(0, 0, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), c.rotation.y).add(c.position);
          movers.push({ x: v.x, z: v.z, r: HALF, team });
        }
      for (let i = 0; i < info.horses.count; i++) {
        info.horses.getMatrixAt(i, m);
        for (const d of [-0.8, 0.8]) {
          v.set(0, 0, d).applyMatrix4(m);
          movers.push({ x: v.x, z: v.z, r: 0.5, team: i >> 2 });
        }
      }
      for (let i = 0; i < info.dogs.count; i++) {
        info.dogs.getMatrixAt(i, m);
        v.setFromMatrixPosition(m);
        movers.push({ x: v.x, z: v.z, r: 0.5, team: 0 });
      }
      for (const q of movers) {
        wall = Math.min(wall, Math.abs(sp.lateralOf(q.x, q.z)) - W - q.r);
        for (const [name, x, z, rad] of solids) {
          const d = Math.hypot(q.x - x, q.z - z) - q.r - rad;
          if (d < 0) throw new Error(`${name} traversé en ${q.x.toFixed(1)}, ${q.z.toFixed(1)} à ${time} s`);
          clear = Math.min(clear, d);
        }
        for (const [x, z] of fixed) if (Math.hypot(q.x - x, q.z - z) < q.r) throw new Error(`décor traversé en ${x.toFixed(1)}, ${z.toFixed(1)} à ${time} s`);
        for (const o of movers) if (o.team !== q.team) meet = Math.min(meet, Math.hypot(o.x - q.x, o.z - q.z) - o.r - q.r);
      }
    }
    console.info(`[couronnement] attelages : ${wall.toFixed(1)} m du mur, ${clear.toFixed(2)} m du premier obstacle, ${meet.toFixed(1)} m entre eux, tour en ${info.routes.period.toFixed(0)} s`);
    expect(wall).toBeGreaterThan(2);
    expect(meet).toBeGreaterThan(4);
    expect(COACH_WAY.length).toBe(4);
    // le cheval suit bien le sens de sa marche
    track.updateShow!(20, 0, 3);
    const a = info.coach.position.clone();
    track.updateShow!(20.5, 0, 3);
    v.copy(info.coach.position).sub(a).normalize();
    expect(v.x * Math.sin(info.coach.rotation.y) + v.z * Math.cos(info.coach.rotation.y)).toBeGreaterThan(0.99);
    track.updateShow!(0, 0, 3);
  });

  it('rien sur la piste : gardes, foule et décor derrière les murs, traversées à plus de 8,4 m', () => {
    const v = new THREE.Vector3();
    const m = new THREE.Matrix4();
    let people = 0;
    let low = Infinity;
    const visit = (o: THREE.Object3D): void => {
      const mesh = o as THREE.InstancedMesh;
      if (/^passants|couronnement:(gardes|ballons)/.test(o.name) && mesh.isInstancedMesh) {
        for (let i = 0; i < mesh.instanceMatrix.count; i++) {
          mesh.getMatrixAt(i, m);
          v.setFromMatrixPosition(m);
          expect(Math.abs(sp.lateralOf(v.x, v.z)), o.name).toBeGreaterThan(W + 0.6);
          if (o.name.startsWith('passants')) people++;
        }
      } else if (/couronnement:(fete|palais|enseignes|vedettes|balcon)$/.test(o.name)) {
        const pos = mesh.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i);
          if (Math.abs(sp.lateralOf(v.x, v.z)) < W) low = Math.min(low, v.y - (track.sampleGround(v.x, v.z)?.height ?? 0));
        }
      }
    };
    track.root.traverse(visit);
    expect(people).toBeGreaterThan(350);
    for (const o of info.overhead) expect(o.clear, `${o.kind} ${o.s}`).toBeGreaterThan(OVER_ROAD);
    // tentures des arches : elles descendent près des poteaux, au-dessus du trottoir
    expect(low).toBeGreaterThan(6.4);
    console.info(`[couronnement] ${people} passants, ${info.guards.length} gardes, ${info.tables} tables, ${info.overhead.length} traversées, ${info.bunches.length} bouquets de ballons ; au plus bas ${low.toFixed(1)} m`);
    const s = info.overhead.map((o) => o.s).sort((x, y) => x - y);
    expect(Math.max(...s.map((q, i) => (i ? q - s[i - 1] : 0)))).toBeLessThan(120); // au plus long : Tower Bridge, laissé libre pour ses bascules
    expect(info.guards.length).toBeGreaterThan(40);
    expect(info.tables).toBeGreaterThan(18);
  });

  it('textes : roi inventé, aucun nom ni chiffre royal', () => {
    for (const txt of Object.values(CORONATION_SIGNS)) expect(txt).not.toMatch(/charles|william|elizabeth|george|harry|windsor|\b[IVX]{2,}\b|\d/i);
  });

  it('budget : moins de 90 maillages, une image n’alloue aucune géométrie ni matériau', () => {
    let n = 0;
    const mats = new Set<THREE.Material>();
    track.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      n++;
      if (o.name.includes('couronnement')) mats.add(m.material as THREE.Material);
    });
    console.info(`[couronnement] ${n} maillages, ${mats.size} matériaux de fête`);
    expect(n).toBeLessThan(90);
    expect(mats.size).toBeLessThan(7);
    // le jeu sépare les matériaux partagés entre maillages simples et exemplaires : un clone perdrait les gestes
    const moving = (): THREE.Material[] => [...mats].filter((m) => m.name === 'couronnement');
    expect(moving().length).toBe(2);
    splitSharedMaterials(track.root);
    track.root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m?.name === 'couronnement') expect(moving()).toContain(m);
    });
    const spy = vi.spyOn(THREE.Matrix4.prototype, 'clone');
    for (let i = 0; i < 20; i++) track.updateShow!(i, 0, 3);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('déterministe : deux constructions, deux ordres d’appel, même décor', () => {
    const other = createTrack({ variant: 'couronnement' });
    const digest = (tr: typeof track): string[] => {
      const out: string[] = [];
      tr.root.traverse((o) => {
        if (!o.name.includes('couronnement') || !(o as THREE.Mesh).isMesh) return;
        const mesh = o as THREE.InstancedMesh;
        const a = mesh.isInstancedMesh ? mesh.instanceMatrix.array : mesh.geometry.getAttribute('position').array;
        let h = 0;
        for (let i = 0; i < a.length; i++) h = (h * 31 + Math.round(a[i] * 1000)) | 0;
        out.push(`${o.name} ${a.length} ${h} ${mesh.position.x.toFixed(4)} ${mesh.rotation.y.toFixed(4)}`);
      });
      return out;
    };
    for (let i = 0; i < 40; i++) other.updateShow!(i * 3.7, 0, 3);
    other.update!(0, 12);
    track.update!(0, 12);
    other.updateShow!(61.3, 1, 3);
    track.updateShow!(61.3, 1, 3);
    expect(digest(other)).toEqual(digest(track));
  });

  it('miroir générique : le thé tombe de l’autre côté', () => {
    const mir = mirrorTrack(createTrack({ variant: 'couronnement' }));
    mir.stepObstacles!(full(1));
    const c = info.tea.centers[1];
    expect(mir.sampleGround(-c.x, c.z)!.surface).toBe('water');
  });
});
