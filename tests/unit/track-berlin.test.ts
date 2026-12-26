/**
 * Berlin — « Spree Express » : construction, contrat TrackData, surfaces, obstacles, animation,
 * budget de rendu, raccourci du Checkpoint (gain 0,8–2 s) et conduite par bots (tour complet,
 * tremplin franchi, aucun mur traversé).
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  BERLIN_COBBLES_GRIP,
  BERLIN_LAUNCH_UP_BIG,
  BERLIN_PUDDLE_GRIP,
  BERLIN_ROAD_HALF_WIDTH,
  BERLIN_SHORTCUT,
  BERLIN_WALL_HALF_WIDTH,
  createTrack,
  meta,
  type BerlinTrack,
} from '../../src/track/cities/berlin';
import { getTrackEntry } from '../../src/track/registry';
import { CHECKPOINT_MAX_STEP_T } from '../../src/physics/tuning';
import { centerPath, drivePath, extendPath, replayGates } from './helpers/shortcutDrive';

const track: BerlinTrack = createTrack();

/** Modulateurs de base au point (bonus des virages relevés, TrackSpline) : les surfaces spéciales les multiplient. */
const bankGrip = (x: number, z: number): number => track.spline.sampleGround(x, z)?.grip ?? 1;
const L = track.length;
const W = BERLIN_WALL_HALF_WIDTH;
const R = BERLIN_ROAD_HALF_WIDTH;

function frame(s: number): { p: THREE.Vector3; tan: THREE.Vector3; right: THREE.Vector3 } {
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  track.spline.frameAt(s, p, tan, right);
  return { p, tan, right };
}

function renderStats(root: THREE.Object3D): { calls: number; triangles: number; meshes: THREE.Mesh[] } {
  let calls = 0;
  let triangles = 0;
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    const sprite = (o as THREE.Sprite).isSprite;
    if (sprite) {
      calls++;
      triangles += 2;
      return;
    }
    if (!(o instanceof THREE.Mesh)) return;
    const g = o.geometry as THREE.BufferGeometry;
    const tri = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    const inst = o instanceof THREE.InstancedMesh ? o.count : 1;
    if (inst > 0 && tri > 0) {
      calls++;
      if (!o.name.endsWith(':suite')) triangles += tri * inst; // la seconde plage (cullByRange) partage la géométrie déjà comptée
      meshes.push(o);
    }
  });
  return { calls, triangles, meshes };
}

describe('circuit de Berlin — Spree Express', () => {
  it('meta conforme et circuit inscrit au registre', () => {
    expect(meta).toEqual({ id: 'berlin', name: 'Spree Express', city: 'Berlin', country: 'DE', milestone: 'M4', level: 'easy', variants: ['nuit89'] });
    const entry = getTrackEntry('berlin');
    expect(entry?.create).toBeTruthy();
  });

  it('se construit et mesure ≈ 1 950 m', () => {
    expect(track.root).toBeInstanceOf(THREE.Object3D);
    expect(L).toBeGreaterThan(1850);
    expect(L).toBeLessThan(2050);
  });

  it('spawn et grille sur la chaussée (pavés de Pariser Platz)', () => {
    const g = track.sampleGround(track.spawn.position.x, track.spawn.position.z);
    expect(['road', 'cobbles']).toContain(g?.surface);
    expect(track.gridSlots).toHaveLength(12);
    for (const slot of track.gridSlots ?? []) {
      expect(['road', 'cobbles']).toContain(track.sampleGround(slot.position.x, slot.position.z)?.surface);
      expect(Math.abs(track.project(slot.position).lateral)).toBeLessThan(R);
    }
  });

  it('3 rangées de boîtes sur la chaussée, 4 pads, 1 grand tremplin (16)', () => {
    const boxes = track.itemBoxes ?? [];
    expect(boxes.length).toBeGreaterThanOrEqual(12);
    for (const b of boxes) expect(Math.abs(track.project(b).lateral)).toBeLessThanOrEqual(R);
    expect(track.boostPads).toHaveLength(4);
    expect(track.ramps.map((r) => r.launchUp)).toEqual([BERLIN_LAUNCH_UP_BIG]);
    // le tremplin est sur le pont de la Spree
    const [b0, b1] = track.features.bridge;
    const s = track.features.rampT * L;
    expect(s).toBeGreaterThan(b0);
    expect(s).toBeLessThan(b1);
    const top = frame(s + 5);
    expect(track.sampleGround(top.p.x, top.p.z)?.surface).toBe('ramp');
  });

  it('checkpoints croissants (8–16), aucun dans la boucle du Checkpoint, portes proches des bouches', () => {
    const cps = track.checkpoints ?? [];
    expect(cps.length).toBeGreaterThanOrEqual(8);
    expect(cps.length).toBeLessThanOrEqual(16);
    expect(cps[0]).toBe(0);
    for (let i = 1; i < cps.length; i++) expect(cps[i]).toBeGreaterThan(cps[i - 1]);
    const sc = track.shortcuts?.[0];
    expect(sc).toBeDefined();
    if (!sc) return;
    expect(sc.exitT).toBeGreaterThan(sc.entryT);
    expect(cps.some((t) => t > sc.entryT && t < sc.exitT)).toBe(false);
    expect(cps.some((t) => t <= sc.entryT && sc.entryT - t < 0.02)).toBe(true);
    expect(cps.some((t) => t >= sc.exitT && t - sc.exitT < 0.02)).toBe(true);
  });

  it('portions de piste non superposées (≥ 2 × (W + 4) m hors voisinage), circuit plat', () => {
    const N = 900;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < N; i++) pts.push(frame((i / N) * L).p);
    let min = Infinity;
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const arcD = Math.min(j - i, N - (j - i)) * (L / N);
        if (arcD < 110) continue;
        min = Math.min(min, Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z));
      }
    }
    expect(min).toBeGreaterThanOrEqual(2 * (W + 4));
  });

  it('surfaces : pavés à la Porte, flaques glissantes à Potsdamer Platz, asphalte ailleurs', () => {
    const g = frame(track.features.cobbles[1][1] - 20).p;
    const hit = track.sampleGround(g.x, g.z);
    expect(hit?.surface).toBe('cobbles');
    const hitGrip = hit?.grip ?? 1;
    expect(hitGrip).toBeCloseTo(BERLIN_COBBLES_GRIP * bankGrip(g.x, g.z), 6);
    const pd = track.features.puddles[0];
    const wet = track.sampleGround(pd.x, pd.z);
    expect(wet?.surface).toBe('cobbles');
    const wetGrip = wet?.grip ?? 1;
    expect(wetGrip).toBeCloseTo(BERLIN_PUDDLE_GRIP * bankGrip(pd.x, pd.z), 6);
    const q = frame(0.3 * L).p;
    const dry = track.sampleGround(q.x, q.z);
    expect(dry?.surface).toBe('road');
    const dryGrip = dry?.grip ?? 1;
    expect(dryGrip).toBe(bankGrip(q.x, q.z));
  });

  it('Porte de Brandebourg : piles solides fixes hors du passage central', () => {
    const obs = track.movingObstacles;
    const gate = track.features.gateObstacles;
    expect(gate.length).toBeGreaterThanOrEqual(10);
    const before = gate.map((i) => obs[i].position.clone());
    track.update(0.016, 7.3);
    gate.forEach((i, k) => expect(obs[i].position.distanceTo(before[k])).toBe(0));
    for (const i of gate) {
      const lat = Math.abs(track.project(obs[i].position).lateral);
      expect(lat).toBeGreaterThan(5);
      expect(lat).toBeLessThan(W);
    }
    // grille de départ dégagée
    for (const slot of track.gridSlots ?? []) {
      for (const i of gate) expect(slot.position.distanceTo(obs[i].position)).toBeGreaterThan(5);
    }
  });

  it('U-Bahn : la rame jaune traverse le viaduc au-dessus de la route (non collisionnable)', () => {
    const train = track.features.decor.train;
    track.update(0.016, 1);
    const z0 = train.position.z;
    track.update(0.016, 9);
    const z1 = train.position.z;
    expect(Math.abs(z1 - z0)).toBeGreaterThan(40);
    expect(train.position.y).toBeGreaterThan(7);
    // au-dessus de la chaussée de l'Oberbaumbrücke
    expect(Math.abs(track.project(train.position).lateral)).toBeLessThan(R);
    expect(track.movingObstacles.length).toBe(track.features.gateObstacles.length);
  });

  it('budget de rendu : ≤ 46 maillages, ≤ 170 k triangles, aucun InstancedMesh sans couleurs', () => {
    const { calls, triangles, meshes } = renderStats(track.root);
    // eslint-disable-next-line no-console
    console.log(`[berlin] longueur ${L.toFixed(1)} m · draw calls ${calls} · triangles ${triangles} · maisons ${track.features.decor.stats.houses} · arbres ${track.features.decor.stats.trees}`);
    // ville continue découpée en secteurs de 200 m : au plus ~50 appels à l'écran, ombres comprises
    expect(calls).toBeLessThanOrEqual(46);
    expect(triangles).toBeLessThanOrEqual(170_000);
    for (const m of meshes) {
      const mat = m.material as THREE.Material & { vertexColors?: boolean };
      if (mat.vertexColors) expect(m.geometry.getAttribute('color'), m.name).toBeDefined();
    }
  });
});

describe('Berlin — raccourci du Checkpoint', () => {
  const sc = track.shortcuts?.[0];

  it('ShortcutInfo renseigné, couloir pavé hors du corridor principal', () => {
    expect(track.shortcuts?.length).toBe(1);
    if (!sc) throw new Error('pas de raccourci');
    expect(Math.abs(track.spline.lateralOf(sc.entry.x, sc.entry.z))).toBeGreaterThan(R);
    const mid = sc.path[Math.floor(sc.path.length / 2)];
    expect(Math.abs(track.spline.lateralOf(mid.x, mid.z))).toBeGreaterThan(W + 10);
    const g = track.sampleGround(mid.x, mid.z);
    expect(g?.surface).toBe('cobbles');
    const limit = W - 0.9;
    expect(Math.abs(track.project(mid).lateral)).toBeLessThan(limit);
    const wall = mid.clone().setZ(mid.z + BERLIN_SHORTCUT.halfWidth - 0.9 + 0.3);
    expect(Math.abs(track.project(wall).lateral)).toBeGreaterThan(limit);
    expect(track.touchShortcuts?.(mid)).toBe(0);
    expect(track.touchShortcuts?.(track.spawn.position)).toBe(-1);
  });

  it('un kart qui suit le tracé passe sans mur, portes franchies, gain 0,8–2 s', () => {
    if (!sc) throw new Error('pas de raccourci');
    const sIn = sc.entryT * L;
    const sOut = sc.exitT * L;
    const s0 = sIn - 80;
    const s1 = sOut + 70;
    const ext = extendPath(sc.path, 8, 3);
    const approach = centerPath(track.spline, s0, sIn - 45);
    const leave = centerPath(track.spline, sOut + 40, s1);
    const cut = drivePath(track, [...approach, ...ext.before, ...sc.path, ...ext.after, ...leave]);
    let main = Infinity;
    for (const lat of [-6, -3, 0, 3, 6]) {
      const r = drivePath(track, centerPath(track.spline, s0, s1, (s) => lat * Math.min(1, (s - s0) / 20, (s1 - s) / 20)));
      if (r.reached && r.respawns === 0) main = Math.min(main, r.time);
    }
    const gates = replayGates(track.checkpoints ?? [], cut.ts, CHECKPOINT_MAX_STEP_T);
    const gain = main - cut.time;
    // eslint-disable-next-line no-console
    console.log(`[berlin] raccourci « ${sc.name} » : ${cut.time.toFixed(2)} s vs ${main.toFixed(2)} s ⇒ gain ${gain.toFixed(2)} s · murs ${cut.wallHits} · portes ${gates.passed}/${gates.expected}`);
    expect(cut.reached).toBe(true);
    expect(cut.respawns).toBe(0);
    expect(cut.wallHits).toBe(0);
    expect(cut.surfaces.has('cobbles')).toBe(true);
    expect(cut.maxTJump).toBeLessThan(CHECKPOINT_MAX_STEP_T / 10);
    expect(gates.expected).toBeGreaterThan(0);
    expect(gates.passed).toBe(gates.expected);
    expect(gain).toBeGreaterThanOrEqual(0.8);
    expect(gain).toBeLessThanOrEqual(2);
  }, 30_000);
});

describe('Berlin — conduite (physique + bots)', () => {
  it('4 bots bouclent un tour en 100 s : tremplin franchi, portes dans l’ordre, aucun mur traversé', async () => {
    const { Kart } = await import('../../src/physics/Kart');
    const T = await import('../../src/physics/tuning');
    const { createBotBrain } = await import('../../src/ai/BotDriver');
    const { resolveObstacleCollisions } = await import('../../src/physics/collisions');
    const { makeContext, makeRacer } = await import('./aiHelpers');
    const t = createTrack();
    const karts: InstanceType<typeof Kart>[] = [];
    const racers = [];
    const slots = t.gridSlots ?? [];
    for (let i = 0; i < 4; i++) {
      const k = new Kart(t, { difficulty: '150cc' });
      k.reset(slots[i].position, Math.atan2(slots[i].forward.x, slots[i].forward.z));
      karts.push(k);
      const r = makeRacer(i, k);
      r.isPlayer = false;
      racers.push(r);
    }
    const ctx = makeContext(t, racers, '150cc');
    const brains = racers.map((_, i) => createBotBrain({ difficulty: '150cc', lineOffset: ((i % 4) - 1.5) * 2, seed: 31 + i, skill: 0.8 }));
    const prevT = karts.map((k) => t.project(k.position).t);
    const dist = karts.map(() => 0);
    const ts: number[][] = karts.map((k) => [t.project(k.position).t]);
    const rampS = t.features.rampT * t.length;
    const rampJumps = karts.map(() => 0);
    let maxLat = 0;
    const dt = T.FIXED_DT;
    let time = 0;
    for (let step = 0; step < 100 * 120; step++) {
      time += dt;
      t.update(dt, time);
      for (let i = 0; i < 4; i++) brains[i].update(dt, racers[i], ctx);
      for (let i = 0; i < 4; i++) karts[i].step(dt, racers[i].input);
      resolveObstacleCollisions(karts, t.movingObstacles);
      for (let i = 0; i < 4; i++) {
        const k = karts[i];
        let d = k.trackT - prevT[i];
        if (d < -0.5) d += 1;
        if (d > 0.5) d -= 1;
        dist[i] += d;
        prevT[i] = k.trackT;
        ts[i].push(k.trackT);
        racers[i].progress = dist[i] * t.length;
        expect(Number.isFinite(k.position.y)).toBe(true);
        const pr = t.project(k.position);
        maxLat = Math.max(maxLat, Math.abs(pr.lateral));
        const ds = t.spline.wrapDelta(pr.t * t.length - rampS);
        if (k.airborne && ds > 0 && ds < 40) rampJumps[i]++;
      }
      ctx.raceTime += dt;
    }
    const gates = ts.map((list) => replayGates(t.checkpoints ?? [], list, CHECKPOINT_MAX_STEP_T));
    // eslint-disable-next-line no-console
    console.log(
      `[berlin] tours en 100 s : ${dist.map((d) => d.toFixed(2)).join(' / ')} · pas en l'air après le tremplin ${rampJumps.join('/')} · |lat| max ${maxLat.toFixed(2)} · respawns ${karts.map((k) => k.respawnCount).join('/')}`,
    );
    for (const d of dist) expect(d).toBeGreaterThan(1.0);
    for (const j of rampJumps) expect(j).toBeGreaterThan(0);
    // portes franchies dans l'ordre : au moins un tour complet de portes pour chaque bot
    for (const g of gates) expect(g.passed).toBeGreaterThanOrEqual((t.checkpoints ?? []).length);
    expect(maxLat).toBeLessThanOrEqual(W);
  }, 90_000);
});
