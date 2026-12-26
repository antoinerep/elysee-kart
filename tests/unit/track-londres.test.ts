/**
 * Londres — « Thames Tour » : construction, contrat TrackData, bascules de Tower Bridge (tremplin
 * dynamique), budget de rendu, raccourci du mews (gain 0,8–2 s) et conduite par bots (tour complet,
 * tremplin franchi, aucun mur traversé).
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  BASCULE,
  LONDON_LAUNCH_UP,
  LONDON_ROAD_HALF_WIDTH,
  LONDON_SHORTCUT,
  LONDON_WALL_HALF_WIDTH,
  basculeAngleAt,
  createTrack,
  meta,
  type LondonTrack,
} from '../../src/track/cities/londres';
import { LONDON, THAMES } from '../../src/track/props/londres/layout';
import { distToPolyline } from '../../src/track/props/londres/kit';
import { getTrackEntry } from '../../src/track/registry';
import { CHECKPOINT_MAX_STEP_T } from '../../src/physics/tuning';
import { centerPath, drivePath, extendPath, replayGates } from './helpers/shortcutDrive';

const track: LondonTrack = createTrack();
const L = track.length;
const W = LONDON_WALL_HALF_WIDTH;
const R = LONDON_ROAD_HALF_WIDTH;

function frame(s: number): { p: THREE.Vector3; tan: THREE.Vector3; right: THREE.Vector3 } {
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  track.spline.frameAt(((s % L) + L) % L, p, tan, right);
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

describe('circuit de Londres — Thames Tour', () => {
  it('meta conforme et circuit inscrit au registre', () => {
    expect(meta).toEqual({ id: 'londres', name: 'Thames Tour', city: 'Londres', country: 'GB', milestone: 'M7', level: 'easy', variants: ['couronnement'] });
    expect(getTrackEntry('londres')?.create).toBeTruthy();
  });

  it('variante miroir (registre) : même longueur, spawn sur la route, bascules toujours actives', () => {
    const mir = getTrackEntry('londres')?.create?.({ variant: 'mirror' });
    expect(mir).toBeDefined();
    if (!mir) return;
    expect(mir.length).toBeCloseTo(L, 3);
    expect(mir.sampleGround(mir.spawn.position.x, mir.spawn.position.z)?.surface).toBe('road');
    expect(mir.ramps.length).toBe(2);
  });

  it('se construit et mesure 1,5–1,9 km', () => {
    expect(track.root).toBeInstanceOf(THREE.Object3D);
    expect(L).toBeGreaterThan(1500);
    expect(L).toBeLessThan(1900);
  });

  it('spawn et grille de 8 sur la chaussée de Whitehall', () => {
    expect(track.sampleGround(track.spawn.position.x, track.spawn.position.z)?.surface).toBe('road');
    expect(track.gridSlots).toHaveLength(12);
    for (const slot of track.gridSlots ?? []) {
      expect(['road', 'boost']).toContain(track.sampleGround(slot.position.x, slot.position.z)?.surface);
      expect(Math.abs(track.project(slot.position).lateral)).toBeLessThan(R);
    }
  });

  it('3 rangées de boîtes, 4 pads, tremplin du skate-park + bascule de Tower Bridge', () => {
    const boxes = track.itemBoxes ?? [];
    expect(boxes.length).toBeGreaterThanOrEqual(12);
    for (const b of boxes) expect(Math.abs(track.project(b).lateral)).toBeLessThanOrEqual(R);
    expect(track.boostPads).toHaveLength(4);
    expect(track.ramps.map((r) => r.launchUp)).toEqual([LONDON_LAUNCH_UP, BASCULE.launchUp]);
    const top = frame(track.features.rampT * L + 4);
    expect(track.sampleGround(top.p.x, top.p.z)?.surface).toBe('ramp');
  });

  it('checkpoints croissants (8–16), aucun dans la boucle du square, portes proches des bouches', () => {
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

  it('la Tamise passe sous les deux ponts (Westminster, Tower Bridge) et nulle part ailleurs sous la piste', () => {
    let wetOutside = 0;
    for (let s = 0; s < L; s += 2) {
      const p = frame(s).p;
      const inBridge = (r: [number, number]): boolean => s >= r[0] && s <= r[1];
      if (distToPolyline(THAMES.pts, p.x, p.z) < THAMES.half && !inBridge(track.features.westminster) && !inBridge(track.features.towerBridge)) wetOutside++;
    }
    expect(wetOutside).toBe(0);
    // monuments hors de la piste
    for (const [x, z] of [LONDON.bigBen, LONDON.eye, LONDON.shard, LONDON.gherkin, LONDON.stPaul, LONDON.whiteTower]) {
      expect(Math.abs(track.spline.lateralOf(x, z))).toBeGreaterThan(W + 6);
    }
  });

  it('bascules : à plat puis levées (tremplin dynamique), pointe en hauteur, retour à plat', () => {
    const b = track.features.bascule;
    expect(b.leaf).toBeGreaterThan(8);
    const mid1 = frame(b.sHinge1 + b.leaf * 0.8).p;
    const mid2 = frame(b.sTip + b.leaf * 0.2).p;
    track.update(0.016, 1);
    expect(b.angle).toBe(0);
    const flat = track.sampleGround(mid1.x, mid1.z);
    expect(flat?.surface).toBe('road');
    expect(Math.abs(flat?.height ?? 9)).toBeLessThan(0.05);
    track.update(0.016, 8);
    expect(b.angle).toBeCloseTo((BASCULE.maxAngleDeg * Math.PI) / 180, 6);
    const up1 = track.sampleGround(mid1.x, mid1.z);
    expect(up1?.surface).toBe('ramp');
    expect(up1?.height ?? 0).toBeGreaterThan(1);
    const up2 = track.sampleGround(mid2.x, mid2.z);
    expect(up2?.surface).not.toBe('ramp');
    expect(up2?.height ?? 0).toBeGreaterThan(1);
    // visuel synchronisé
    expect(track.features.decor.leaves[0].rotation.x).toBeCloseTo(-b.angle, 6);
    // cycle : intermittent
    let raised = 0;
    for (let t = 0; t < BASCULE.cycle; t += 0.1) if (basculeAngleAt(t) > 0) raised++;
    expect(raised).toBeGreaterThan(25);
    expect(raised).toBeLessThan(55);
    track.update(0.016, 0);
  });

  it('London Eye animée, bateau-mouche sur la Tamise', () => {
    const { eye, boat } = track.features.decor;
    track.update(0.016, 10);
    const a = eye.rotation.z;
    const x0 = boat.position.x;
    track.update(0.016, 20);
    expect(eye.rotation.z).not.toBe(a);
    expect(boat.position.x).not.toBe(x0);
    expect(distToPolyline(THAMES.pts, boat.position.x, boat.position.z)).toBeLessThan(THAMES.half);
    track.update(0.016, 0);
  });

  it('budget de rendu : ≤ 34 maillages (murs et décor découpés en secteurs, dessinés seulement s’ils sont visibles), < 170 k triangles comme Lille, aucun InstancedMesh sans couleurs', () => {
    const { calls, triangles, meshes } = renderStats(track.root);
    const st = track.features.decor.stats;
    // eslint-disable-next-line no-console
    console.log(`[londres] longueur ${L.toFixed(1)} m · draw calls ${calls} · triangles ${triangles} · statique ${st.staticTriangles} · maisons ${st.houses} · îlots ${st.blocks} · arbres ${st.trees} · passants ${st.people}`);
    expect(calls).toBeLessThanOrEqual(34);
    expect(triangles).toBeLessThan(170_000);
    for (const m of meshes) {
      const mat = m.material as THREE.Material & { vertexColors?: boolean };
      if (mat.vertexColors) expect(m.geometry.getAttribute('color'), m.name).toBeDefined();
    }
  });
});

describe('Londres — ville continue', () => {
  const v = new THREE.Vector3();
  const each = (name: string, fn: (x: number, y: number, z: number) => void): number => {
    let n = 0;
    track.root.updateMatrixWorld(true);
    track.root.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (!m.isMesh || !m.name.startsWith(name)) return;
      n++;
      if (m.isInstancedMesh) {
        const e = m.instanceMatrix.array;
        for (let i = 0; i < m.count; i++) {
          v.set(e[i * 16 + 12], e[i * 16 + 13], e[i * 16 + 14]).applyMatrix4(m.matrixWorld);
          fn(v.x, v.y, v.z);
        }
      } else {
        const p = m.geometry.getAttribute('position');
        for (let i = 0; i < p.count; i++) fn(p.getX(i), p.getY(i), p.getZ(i));
      }
    });
    return n;
  };

  it('façades, arbres et passants restent derrière les murs de piste', () => {
    let town = Infinity;
    // sommets au-dessus du sol : l’eau et ses quais passent sous les ponts
    expect(each('londonTown', (x, y, z) => { if (y > 0.5) town = Math.min(town, Math.abs(track.spline.lateralOf(x, z))); })).toBe(2); // deux plages d'une même géométrie
    expect(town).toBeGreaterThan(W + 3.5);
    let trees = Infinity;
    each('londonTrees', (x, _y, z) => { trees = Math.min(trees, Math.abs(track.spline.lateralOf(x, z))); });
    expect(trees).toBeGreaterThan(W + 2.5);
    let people = Infinity;
    let count = 0;
    expect(each('passants:', (x, _y, z) => { count++; people = Math.min(people, Math.abs(track.spline.lateralOf(x, z))); })).toBe(4);
    expect(people).toBeGreaterThan(W + 0.7);
    expect(count).toBeGreaterThan(300);
  });

  it('le raccourci et son panneau restent dégagés', () => {
    const { path, halfWidth: half } = track.features.corridor;
    const x0 = path[0].x;
    const x1 = path[path.length - 1].x;
    const z = path[0].z;
    expect(Math.abs(x1 - x0)).toBeGreaterThan(100);
    let inside = 0;
    each('londonTown', (x, y, zz) => { if (y > 0.5 && x > Math.min(x0, x1) && x < Math.max(x0, x1) && Math.abs(zz - z) < half + 1.5) inside++; });
    expect(inside).toBe(0);
  });
});

describe('Londres — raccourci du mews', () => {
  const sc = track.shortcuts?.[0];

  it('ShortcutInfo renseigné, couloir pavé hors du corridor principal', () => {
    expect(track.shortcuts?.length).toBe(1);
    if (!sc) throw new Error('pas de raccourci');
    expect(Math.abs(track.spline.lateralOf(sc.entry.x, sc.entry.z))).toBeGreaterThan(R);
    const mid = sc.path[Math.floor(sc.path.length / 2)];
    expect(Math.abs(track.spline.lateralOf(mid.x, mid.z))).toBeGreaterThan(W + 10);
    expect(track.sampleGround(mid.x, mid.z)?.surface).toBe('cobbles');
    const limit = W - 0.9;
    expect(Math.abs(track.project(mid).lateral)).toBeLessThan(limit);
    const wall = mid.clone().setZ(mid.z - (LONDON_SHORTCUT.halfWidth - 0.9 + 0.3));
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
    console.log(`[londres] raccourci « ${sc.name} » : ${cut.time.toFixed(2)} s vs ${main.toFixed(2)} s ⇒ gain ${gain.toFixed(2)} s · murs ${cut.wallHits} · portes ${gates.passed}/${gates.expected}`);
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

describe('Londres — conduite (physique + bots)', () => {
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
    const brains = racers.map((_, i) => createBotBrain({ difficulty: '150cc', lineOffset: ((i % 4) - 1.5) * 2, seed: 41 + i, skill: 0.8 }));
    const prevT = karts.map((k) => t.project(k.position).t);
    const dist = karts.map(() => 0);
    const ts: number[][] = karts.map((k) => [t.project(k.position).t]);
    const rampS = t.features.rampT * t.length;
    const rampJumps = karts.map(() => 0);
    const bridgeAir = karts.map(() => 0);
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
        const ds = t.spline.wrapDelta(s - rampS);
        if (k.airborne && ds > 0 && ds < 40) rampJumps[i]++;
        const db = t.spline.wrapDelta(s - t.features.bascule.sHinge1);
        if (k.airborne && db > 0 && db < 45) bridgeAir[i]++;
      }
      ctx.raceTime += dt;
    }
    const gates = ts.map((list) => replayGates(t.checkpoints ?? [], list, CHECKPOINT_MAX_STEP_T));
    // eslint-disable-next-line no-console
    console.log(
      `[londres] tours en 100 s : ${dist.map((d) => d.toFixed(2)).join(' / ')} · pas en l'air (skate-park) ${rampJumps.join('/')} · (Tower Bridge) ${bridgeAir.join('/')} · |lat| max ${maxLat.toFixed(2)} · respawns ${karts.map((k) => k.respawnCount).join('/')}`,
    );
    for (const d of dist) expect(d).toBeGreaterThan(1.0);
    for (const j of rampJumps) expect(j).toBeGreaterThan(0);
    for (const g of gates) expect(g.passed).toBeGreaterThanOrEqual((t.checkpoints ?? []).length);
    expect(maxLat).toBeLessThanOrEqual(W);
  }, 90_000);
});
