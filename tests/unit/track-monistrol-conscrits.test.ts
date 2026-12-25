/**
 * Monistrol, fête des conscrits : tracé inchangé, chars roulants identiques pour tous et toujours doublables, jamais de
 * kart ni de bot coincé, chaussée rendue en Conjugaison, rien ni personne sur la piste, poids tenu.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import { RaceManager } from '../../src/core/RaceManager';
import type { KartInput } from '../../src/core/types';
import { createItemSystem } from '../../src/items/ItemSystem';
import { resolveObstacleCollisions } from '../../src/physics/collisions';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { fluidRule } from '../../src/render/FluidDecor';
import { createTrack as create, type MonistrolTrack } from '../../src/track/cities/monistrol';
import { OVER_ROAD } from '../../src/track/props/monistrol/conscrits';
import { ROLLING, ROUTE } from '../../src/track/props/monistrol/conscritsRoute';
import { AGES, BANNERS, CLASSES, SLOGANS } from '../../src/track/props/monistrol/conscritsTexts';
import { mirrorTrack } from '../../src/track/variants/mirror';

const createTrack = (o?: { variant: 'conscrits' }): MonistrolTrack => create(o) as MonistrolTrack;
const normal = createTrack();
const track = createTrack({ variant: 'conscrits' });
const info = track.conscrits!;
const sp = track.spline;
const L = track.length;
const W = track.wallHalfWidth;
const R = track.roadHalfWidth;
const GO: KartInput = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };
const obstacles = info.rolling.obstacles;
const onRoad = (): typeof obstacles => obstacles.filter((o) => o.position.x < 1e4);
const CYCLE = info.route.cycle / T.CONSCRITS_FLOAT_SPEED;

describe('Monistrol — fête des conscrits', { timeout: 120_000 }, () => {
  it('même tracé, mêmes éléments de jeu ; Monistrol normal sans fête', () => {
    expect(track.variant).toBe('conscrits');
    expect(L).toBe(normal.length);
    for (const k of ['itemBoxes', 'checkpoints', 'ramps', 'gridSlots'] as const) expect(track[k]).toEqual(normal[k]);
    expect(normal.conscrits).toBeUndefined();
    // le décor solide du château reste devant, les chars s'ajoutent après
    expect(track.movingObstacles!.slice(0, normal.movingObstacles!.length)).toEqual(normal.movingObstacles);
    normal.root.traverse((o) => expect(o.name).not.toContain('conscrits'));
  });

  it('chars : toutes les classes de 20 à 90 ans, une couleur chacune, garés derrière les murets, huit près du départ', () => {
    console.info(`[conscrits] ${info.floats.length} chars garés, ${ROLLING.length} qui roulent, ${info.people} fêtards, ${info.garlands.length} guirlandes`);
    expect(new Set(info.floats.map((f) => f.age))).toEqual(new Set(AGES));
    expect(new Set(AGES.map((a) => CLASSES[a])).size).toBe(8);
    expect(info.floats.length).toBeGreaterThanOrEqual(14);
    expect(info.floats.filter((f) => f.s < 70 || f.s > L - 45).length).toBe(8);
    expect(info.people).toBeGreaterThan(300);
    for (const a of AGES) expect(info.signs).toContain(a);
    expect(SLOGANS[20]).toBe('20 ANS : ON COMMENCE');
    expect(SLOGANS[90]).toBe('90 ANS : TOUJOURS PARTANTS');
    expect(BANNERS.fete).toContain('FÊTE');
  });

  it('chars roulants : fonction pure du temps, toujours à droite, au moins 5 m libres, loin des tremplins et du départ', () => {
    const other = createTrack({ variant: 'conscrits' });
    let busiest = 0;
    let most = 0;
    for (let time = 0; time < CYCLE * 1.2; time += 0.37) {
      track.stepObstacles!(time);
      let n = 0;
      for (const o of onRoad()) {
        const pr = track.project(o.position);
        const s = pr.t * L;
        expect(pr.lateral).toBeGreaterThan(0);
        expect(R + pr.lateral - o.radius - T.KART_COLLISION_RADIUS).toBeGreaterThan(5 + T.KART_COLLISION_RADIUS);
        expect(s).toBeGreaterThan(ROUTE.door0);
        expect(s).toBeLessThan(ROUTE.door1);
        expect(Math.abs(o.position.y - sp.surfaceY(s, pr.lateral))).toBeLessThan(0.3);
        busiest = Math.max(busiest, pr.lateral + o.radius);
        n++;
      }
      most = Math.max(most, n);
      const seen = obstacles.map((o) => o.position.toArray());
      // un joueur arrivé en retard, ou qui rejoue un pas, voit la même chose
      other.stepObstacles!(time * 3);
      other.stepObstacles!(time);
      expect(other.conscrits!.rolling.obstacles.map((o) => o.position.toArray())).toEqual(seen);
    }
    expect(most).toBeGreaterThan(6);
    // côté mur : un kart passe, ou l'obstacle est déjà levé
    expect(W - busiest).toBeGreaterThan(2 * T.KART_COLLISION_RADIUS);
    for (const r of track.ramps) {
      const s = track.project(r.position).t * L;
      expect(s < ROUTE.door0 - 60 || s > ROUTE.door1).toBe(true);
    }
  });

  it('collision douce : plein gaz dans l’arrière d’un char, le kart glisse et passe devant', () => {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    const worst: string[] = [];
    for (const lat of [4.2, 5.4, 6.6, 9.5]) {
      const start = 20;
      track.stepObstacles!(start);
      const last = onRoad().map((o) => track.project(o.position).t * L).sort((a, b) => a - b)[0];
      const s0 = Math.max(ROUTE.join, last) - 14;
      sp.frameAt(s0, p, t, r);
      const k = new Kart(track);
      k.reset(p.clone().addScaledVector(r, lat).setY(sp.surfaceY(s0, lat)), Math.atan2(t.x, t.z));
      k.velocity.copy(t).multiplyScalar(T.MAX_SPEED);
      k.speed = T.MAX_SPEED;
      let slow = 0;
      let longest = 0;
      let hits = 0;
      for (let n = 0; n < 6 * 120; n++) {
        track.stepObstacles!(start + n / 120);
        // suit la route sans chercher à éviter le char
        const pr = track.project(k.position);
        sp.frameAt((pr.t * L + 6) % L, p, t, r);
        const want = Math.atan2(t.x, t.z);
        const d = Math.atan2(Math.sin(want - k.yaw), Math.cos(want - k.yaw));
        k.step(1 / 120, { ...GO, steer: Math.max(-1, Math.min(1, -d * 3)) });
        hits += resolveObstacleCollisions([k], obstacles);
        slow = k.velocity.length() < 4 ? slow + 1 : 0;
        longest = Math.max(longest, slow);
        expect(k.spinoutTime).toBe(0);
      }
      const gone = track.project(k.position).t * L - s0;
      worst.push(`${lat} m : ${hits} contacts, ${gone.toFixed(0)} m en 6 s`);
      expect(longest / 120).toBeLessThan(0.5);
      expect(gone).toBeGreaterThan(60);
    }
    console.info(`[conscrits] kart sans volant d'évitement — ${worst.join(' ; ')}`);
  });

  it('bots (8 karts, 3 tours, 3 tirages) : tous finissent, aucun coincé près des chars', () => {
    const runs: string[] = [];
    let allTouched = 0;
    let allChances = 0;
    for (const seed of [7, 21, 58]) {
      const race = new RaceManager(new THREE.Scene(), track, { playerCharacterId: 'philippe', difficulty: '150cc', demo: true, seed }, { createBotBrain, createItemSystem });
      const inside = new Set<number>();
      const slow = new Float64Array(8);
      let touched = 0;
      let chances = 0;
      let longest = 0;
      const near = new Set<number>();
      for (let k = 0; race.phase !== 'finished' && k < 330 / T.FIXED_DT; k++) {
        race.step(T.FIXED_DT, GO);
        race.racers.forEach((q, i) => {
          const c = q.kart.position;
          let hit = false;
          let close = false;
          for (const o of obstacles) {
            const d = Math.hypot(o.position.x - c.x, o.position.z - c.z);
            if (d < o.radius + T.KART_COLLISION_RADIUS + 0.02) hit = true;
            if (d < 12) close = true;
          }
          if (hit && !inside.has(i)) touched++;
          if (hit) inside.add(i);
          else inside.delete(i);
          if (close && !near.has(i)) chances++;
          if (close) near.add(i);
          else near.delete(i);
          slow[i] = close && q.kart.velocity.length() < 3 && (q.kart as Kart).spinoutTime <= 0 && (q.kart as Kart).cageTime <= 0 ? slow[i] + T.FIXED_DT : 0;
          longest = Math.max(longest, slow[i]);
        });
      }
      expect(race.phase).toBe('finished');
      runs.push(`${touched} contacts pour ${chances} croisements, arrêt le plus long ${longest.toFixed(1)} s`);
      allTouched += touched;
      allChances += chances;
      race.dispose();
      expect(longest).toBeLessThan(3); // cage exclue ; un bot vraiment coincé resterait bien plus longtemps
    }
    // Sur les trois courses ensemble : une seule (24 croisements) dépend trop du tirage des pilotes.
    expect(allTouched / Math.max(1, allChances)).toBeLessThan(0.35);
    console.info(`[conscrits] bots : ${runs.join(' | ')}`);
  });

  it('Conjugaison : les chars quittent la chaussée, collisions comprises, puis reviennent', () => {
    const moving = track.root.getObjectByName('monistrol:conscrits:roulant:plateau:0')!;
    track.setRoadHazards!(false);
    for (let time = 0; time < CYCLE; time += 1.1) {
      track.stepObstacles!(time);
      track.updateShow!(time, 0, 3);
      expect(onRoad()).toHaveLength(0);
      expect(moving.visible).toBe(false);
    }
    track.setRoadHazards!(true);
    track.stepObstacles!(20);
    expect(onRoad().length).toBeGreaterThan(0);
    expect(moving.visible).toBe(true);
  });

  it('miroir : mêmes chars de l’autre côté, glissade symétrique', () => {
    const base = createTrack({ variant: 'conscrits' });
    const m = mirrorTrack(base);
    m.stepObstacles!(20);
    base.movingObstacles!.forEach((o, i) => {
      const q = m.movingObstacles![i];
      expect(q.position.x).toBe(-o.position.x);
      if (!o.soft) return;
      expect(q.soft!.vx).toBeCloseTo(-o.soft.vx, 9);
      expect(q.soft!.sz).toBeCloseTo(o.soft.sz, 9);
    });
    m.setRoadHazards!(false);
    m.stepObstacles!(20);
    expect(m.movingObstacles!.filter((o) => o.soft).every((o) => Math.abs(o.position.x) > 1e4)).toBe(true);
  });

  it('rien ni personne sur la piste sous 8 m ; guirlandes au-dessus', () => {
    const v = new THREE.Vector3();
    const m = new THREE.Matrix4();
    let bad = '';
    track.root.updateMatrixWorld(true);
    track.root.traverse((o) => {
      const mesh = o as THREE.InstancedMesh;
      if (!mesh.isMesh || !o.name.startsWith('monistrol:conscrits') || /roulant|confettis/.test(o.name)) return;
      const check = (what: string): void => {
        const pr = track.project(v);
        if (Math.abs(v.y - sp.surfaceY(pr.t * L, pr.lateral)) < 0.2) return; // paille au sol, à plat, devant les barrières
        if (Math.abs(pr.lateral) < W + 0.2 && v.y - sp.surfaceY(pr.t * L, pr.lateral) < OVER_ROAD - 0.2 && Math.abs(v.y - sp.surfaceY(pr.t * L, pr.lateral)) < 20) bad ||= `${o.name} ${what} s=${(pr.t * L).toFixed(0)} lat=${pr.lateral.toFixed(1)} y=${v.y.toFixed(1)}`;
      };
      if (mesh.isInstancedMesh) {
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, m);
          v.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld);
          if (v.lengthSq() > 1) check(`#${i}`);
        }
        return;
      }
      const pos = mesh.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i += 2) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        check('');
      }
    });
    expect(bad).toBe('');
    for (const g of info.garlands) expect(g.clear).toBeGreaterThan(8);
  });

  it('confettis : volée à chaque passage sur le tapis, remise à zéro, moins en mouvements réduits', () => {
    const c = info.confetti;
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    const run = (from: number): number => {
      for (let n = 0; n < 60; n++) {
        const s = 100 + n * 0.4;
        sp.frameAt(s, p, t, r);
        c.kick(from + n / 60, [p.setY(sp.surfaceY(s, 0))], 1, () => p.y);
      }
      return c.puffs.filter((q) => q.w >= from && q.w <= from + 1).length;
    };
    const full = run(100);
    expect(full).toBeGreaterThanOrEqual(4);
    c.calm = true;
    expect(run(200)).toBeLessThan(full);
    c.calm = false;
    c.kick(0, [], 0, () => NaN);
    expect(c.puffs.every((q) => q.w < 0)).toBe(true);
  });

  it('mode Fluide et poids : chars roulants jamais masqués, 18 Mo de géométrie au plus', () => {
    const seen = new Set<unknown>();
    let bytes = 0;
    const add = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | null | undefined): void => {
      if (!a) return;
      const arr = 'data' in a ? a.data.array : a.array;
      if (!seen.has(arr)) bytes += arr.byteLength;
      seen.add(arr);
    };
    track.root.traverse((o) => {
      if (o.name.startsWith('monistrol:conscrits:roulant')) expect(fluidRule(o.name), o.name).toBe('keep');
      const m = o as THREE.InstancedMesh;
      if (!m.geometry) return;
      Object.values(m.geometry.attributes).forEach((a) => add(a as THREE.BufferAttribute));
      add(m.geometry.index);
      if (m.isInstancedMesh) {
        add(m.instanceMatrix);
        add(m.instanceColor);
      }
    });
    console.info(`[conscrits] géométrie ${(bytes / 1e6).toFixed(1)} Mo`);
    expect(bytes / 1e6).toBeLessThan(18);
  });
});
