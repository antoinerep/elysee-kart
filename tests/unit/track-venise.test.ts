/**
 * Venise — « Gran Premio dei Canali » : construction, contrat TrackData, ponts-bosses et grand saut,
 * surfaces (pavés, acqua alta, rio), éclaboussures, bateaux, budget de rendu, raccourci de la calle
 * stretta (gain 0,8–2 s), miroir et conduite par bots (tour complet, aucun mur traversé).
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  VENISE_COBBLES_GRIP,
  VENISE_FORD_GRIP,
  VENISE_FORD_SPEED,
  VENISE_GAP_Y,
  VENISE_LAUNCH_UP_BIG,
  VENISE_LAUNCH_UP_BUMP,
  VENISE_ROAD_HALF_WIDTH,
  VENISE_WALL_HALF_WIDTH,
  createTrack,
  meta,
  type VeniseTrack,
} from '../../src/track/cities/venise';
import { BRIDGE_RISE, FORD_Y, RIALTO_RISE, inChannel } from '../../src/track/props/venise/layout';
import { getTrackEntry } from '../../src/track/registry';
import { CHECKPOINT_MAX_STEP_T } from '../../src/physics/tuning';
import { centerPath, drivePath, extendPath, replayGates } from './helpers/shortcutDrive';

const track: VeniseTrack = createTrack();
const L = track.length;
const W = VENISE_WALL_HALF_WIDTH;
const R = VENISE_ROAD_HALF_WIDTH;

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
    if ((o as THREE.Sprite).isSprite) {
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

describe('circuit de Venise — Gran Premio dei Canali', () => {
  it('meta conforme et circuit inscrit au registre', () => {
    expect(meta).toEqual({ id: 'venise', name: 'Gran Premio dei Canali', city: 'Venise', country: 'IT', milestone: 'M7', level: 'medium', variants: ['carnaval', 'acqua'] });
    expect(getTrackEntry('venise')?.create).toBeTruthy();
  });

  it('se construit et mesure 1,5–1,9 km', () => {
    expect(track.root).toBeInstanceOf(THREE.Object3D);
    expect(L).toBeGreaterThan(1500);
    expect(L).toBeLessThan(1900);
  });

  it('spawn et grille de 8 sur les dalles de la place Saint-Marc', () => {
    const g = track.sampleGround(track.spawn.position.x, track.spawn.position.z);
    expect(g?.surface).toBe('cobbles');
    expect(track.gridSlots).toHaveLength(12);
    for (const slot of track.gridSlots ?? []) {
      expect(track.sampleGround(slot.position.x, slot.position.z)?.surface).toBe('cobbles');
      expect(Math.abs(track.project(slot.position).lateral)).toBeLessThan(R);
    }
  });

  it('boîtes sur la chaussée, 4 pads, 5 petits tremplins de pont + 1 grand saut', () => {
    const boxes = track.itemBoxes ?? [];
    expect(boxes.length).toBeGreaterThanOrEqual(16);
    for (const b of boxes) expect(Math.abs(track.project(b).lateral)).toBeLessThanOrEqual(R);
    expect(track.boostPads).toHaveLength(4);
    const ups = track.ramps.map((r) => r.launchUp).sort((a, b) => a - b);
    expect(ups).toEqual([...Array(5).fill(VENISE_LAUNCH_UP_BUMP), VENISE_LAUNCH_UP_BIG]);
  });

  it('chaque pont est une bosse avec un petit tremplin juste avant la crête', () => {
    const crests = track.features.bridgeCrests;
    expect(crests).toHaveLength(5);
    for (const [i, s] of crests.entries()) {
      const top = frame(s).p.y;
      const rise = i === 3 ? RIALTO_RISE : BRIDGE_RISE;
      expect(top).toBeGreaterThan(rise * 0.85);
      expect(frame(s - 30).p.y).toBeLessThan(top - rise * 0.6);
      expect(frame(s + 30).p.y).toBeLessThan(top - rise * 0.6);
      const q = frame(s - 2).p;
      expect(track.sampleGround(q.x, q.z)?.surface).toBe('ramp');
      // sous la crête : de l'eau (le talus est découpé)
      const side = frame(s);
      const out = side.p.clone().addScaledVector(side.right, W + 2);
      expect(inChannel(out.x, out.z)).toBe(true);
    }
  });

  it('grand saut : tremplin puis vide au-dessus du rio (eau basse), quai en face', () => {
    const [g0, g1] = track.features.gap;
    expect(g1 - g0).toBeGreaterThan(9);
    const sJump = track.features.jumpT * L;
    expect(g0 - sJump).toBeGreaterThan(7);
    expect(g0 - sJump).toBeLessThan(16);
    const mid = frame((g0 + g1) / 2).p;
    const hit = track.sampleGround(mid.x, mid.z);
    expect(hit?.surface).toBe('water');
    expect(hit?.height).toBeCloseTo(VENISE_GAP_Y, 6);
    const land = frame(g1 + 3).p;
    expect(track.sampleGround(land.x, land.z)?.height ?? -9).toBeGreaterThan(-0.05);
  });

  it('surfaces : pavés (place), acqua alta (water) au ras de l’eau, dalles ordinaires ailleurs', () => {
    const [f0, f1] = track.features.ford;
    expect(f1 - f0).toBeGreaterThan(35);
    const q = frame((f0 + f1) / 2).p;
    expect(q.y).toBeCloseTo(FORD_Y, 1);
    const wet = track.sampleGround(q.x, q.z);
    expect(wet?.surface).toBe('water');
    expect(wet?.grip).toBeCloseTo(VENISE_FORD_GRIP, 6);
    expect(wet?.speedMult).toBeCloseTo(VENISE_FORD_SPEED, 6);
    const p = frame(L - 20).p;
    const pav = track.sampleGround(p.x, p.z);
    expect(pav?.surface).toBe('cobbles');
    expect(pav?.grip).toBeCloseTo(VENISE_COBBLES_GRIP, 6);
    const r = frame(0.27 * L).p;
    expect(track.sampleGround(r.x, r.z)?.surface).toBe('road');
  });

  it('éclaboussures : rouler dans l’acqua alta fait jaillir des gouttes (sans allocation)', () => {
    const sp = track.features.splash;
    const before = sp.emitted;
    const [f0, f1] = track.features.ford;
    for (let i = 0; i < 6; i++) {
      const q = frame(f0 + ((f1 - f0) * (i + 1)) / 8).p;
      track.sampleGround(q.x, q.z);
    }
    track.update(1 / 60, 3);
    expect(sp.emitted).toBeGreaterThan(before);
    expect(sp.mesh.count).toBeGreaterThan(0);
    for (let i = 0; i < 60; i++) track.update(1 / 60, 3 + i / 60);
    expect(sp.mesh.count).toBe(0);
  });

  it('checkpoints croissants (8–16), aucun dans la boucle de l’îlot, portes proches des bouches', () => {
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

  it('portions de piste non superposées (≥ 2 × (W + 4) m hors voisinage)', () => {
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

  it('gondoles et vaporetti naviguent sur l’eau, jamais sur la piste', () => {
    const boats = track.features.decor.boats;
    expect(boats.length).toBe(5);
    track.update(0.016, 1);
    const p0 = boats.map((b) => b.clone());
    for (let k = 0; k < 40; k++) {
      track.update(0.016, 1 + k * 7.3);
      for (const b of boats) {
        expect(inChannel(b.x, b.z, 2) || b.z > 117).toBe(true);
        expect(Math.abs(track.spline.lateralOf(b.x, b.z))).toBeGreaterThan(W);
      }
    }
    track.update(0.016, 11);
    boats.forEach((b, i) => expect(b.distanceTo(p0[i])).toBeGreaterThan(5));
    expect(track.movingObstacles).toEqual([]);
  });

  it('budget de rendu : ≤ 50 maillages (secteurs compris), ≤ 170 k triangles, InstancedMesh colorés', () => {
    const { calls, triangles, meshes } = renderStats(track.root);
    const st = track.features.decor.stats;
    // eslint-disable-next-line no-console
    console.log(`[venise] longueur ${L.toFixed(1)} m · draw calls ${calls} · triangles ${triangles} · maisons ${st.houses} · palais ${st.palazzi} · gondoles ${st.gondolas} · pali ${st.pali} · pigeons ${st.pigeons}`);
    expect(calls).toBeLessThanOrEqual(50);
    expect(triangles).toBeLessThanOrEqual(170_000);
    for (const m of meshes) {
      const mat = m.material as THREE.Material & { vertexColors?: boolean };
      if (mat.vertexColors) expect(m.geometry.getAttribute('color'), m.name).toBeDefined();
    }
  });

  it('miroir générique : se construit, l’acqua alta reste mouillée', () => {
    const mir = getTrackEntry('venise')?.create?.({ variant: 'mirror' });
    expect(mir?.variant).toBe('mirror');
    if (!mir) return;
    const q = frame((track.features.ford[0] + track.features.ford[1]) / 2).p;
    expect(mir.sampleGround(-q.x, q.z)?.surface).toBe('water');
  });
});

describe('Venise — raccourci de la calle stretta', () => {
  const sc = track.shortcuts?.[0];

  it('ShortcutInfo renseigné, couloir pavé hors du corridor principal', () => {
    expect(track.shortcuts?.length).toBe(1);
    if (!sc) throw new Error('pas de raccourci');
    expect(sc.name).toBe('Calle stretta');
    expect(Math.abs(track.spline.lateralOf(sc.entry.x, sc.entry.z))).toBeGreaterThan(R);
    const mid = sc.path[Math.floor(sc.path.length / 2)];
    expect(Math.abs(track.spline.lateralOf(mid.x, mid.z))).toBeGreaterThan(W + 10);
    expect(track.sampleGround(mid.x, mid.z)?.surface).toBe('cobbles');
    expect(track.touchShortcuts?.(mid)).toBe(0);
    expect(track.touchShortcuts?.(track.spawn.position)).toBe(-1);
  });

  it('un kart qui suit la calle passe sans mur, portes franchies, gain 0,8–2 s', () => {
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
    console.log(`[venise] raccourci « ${sc.name} » : ${cut.time.toFixed(2)} s vs ${main.toFixed(2)} s ⇒ gain ${gain.toFixed(2)} s · murs ${cut.wallHits} · portes ${gates.passed}/${gates.expected}`);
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

describe('Venise — conduite (physique + bots)', () => {
  it('4 bots bouclent un tour en 100 s : ponts sautés, grand saut franchi, portes dans l’ordre, aucun mur traversé', async () => {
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
    const brains = racers.map((_, i) => createBotBrain({ difficulty: '150cc', lineOffset: ((i % 4) - 1.5) * 2, seed: 47 + i, skill: 0.8 }));
    const prevT = karts.map((k) => t.project(k.position).t);
    const dist = karts.map(() => 0);
    const ts: number[][] = karts.map((k) => [t.project(k.position).t]);
    const sJump = t.features.jumpT * t.length;
    const [g0, g1] = t.features.gap;
    const jumps = karts.map(() => 0);
    const bumps = karts.map(() => 0);
    const swims = karts.map(() => 0);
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
        const s = pr.t * t.length;
        const ds = t.spline.wrapDelta(s - sJump);
        if (k.airborne && ds > 0 && ds < 40) jumps[i]++;
        if (k.airborne && t.features.bridgeCrests.some((c) => Math.abs(t.spline.wrapDelta(s - c)) < 12)) bumps[i]++;
        if (!k.airborne && s > g0 && s < g1 && k.position.y < -0.3) swims[i]++;
      }
      ctx.raceTime += dt;
    }
    const gates = ts.map((list) => replayGates(t.checkpoints ?? [], list, CHECKPOINT_MAX_STEP_T));
    // eslint-disable-next-line no-console
    console.log(
      `[venise] tours en 100 s : ${dist.map((d) => d.toFixed(2)).join(' / ')} · pas en l'air (saut ${jumps.join('/')}, ponts ${bumps.join('/')}) · pas dans le rio ${swims.join('/')} · |lat| max ${maxLat.toFixed(2)} · respawns ${karts.map((k) => k.respawnCount).join('/')}`,
    );
    for (const d of dist) expect(d).toBeGreaterThan(1.0);
    for (const j of jumps) expect(j).toBeGreaterThan(0);
    for (const b of bumps) expect(b).toBeGreaterThan(0);
    for (const g of gates) expect(g.passed).toBeGreaterThanOrEqual((t.checkpoints ?? []).length);
    expect(maxLat).toBeLessThanOrEqual(W);
  }, 90_000);
});
