/**
 * Repas présidentiel : construction, contrat TrackData, tremplins (rebords d'assiette, serviette, vol
 * plané au-dessus du vide, détaillé dans track-repas-glide.test.ts), surfaces (nappe, taches glissantes, plateau de service), verres-piliers, convives
 * (un draw call, têtes qui suivent la course), budget de rendu, raccourci de la baguette (turbos, gain
 * 1–1,8 s), miroir et conduite par bots (tour complet, aucun mur traversé).
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  REPAS_GAP_DROP,
  REPAS_LAUNCH_UP_GLIDE,
  REPAS_LAUNCH_UP_NAPKIN,
  REPAS_LAUNCH_UP_RIM,
  REPAS_ROAD_HALF_WIDTH,
  REPAS_STAIN_GRIP,
  REPAS_WALL_HALF_WIDTH,
  createTrack,
  meta,
  type RepasTrack,
} from '../../src/track/cities/repas';
import { PILLARS, REPAS, STAINS, onTable } from '../../src/track/props/repas/layout';
import { CONVIVES } from '../../src/track/props/repas/convives';
import { getTrackEntry } from '../../src/track/registry';
import { CHECKPOINT_MAX_STEP_T } from '../../src/physics/tuning';
import { centerPath, drivePath, extendPath, replayGates } from './helpers/shortcutDrive';

const track: RepasTrack = createTrack();
const L = track.length;
const W = REPAS_WALL_HALF_WIDTH;
const R = REPAS_ROAD_HALF_WIDTH;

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
      triangles += tri * inst;
      meshes.push(o);
    }
  });
  return { calls, triangles, meshes };
}

describe('circuit Repas présidentiel', () => {
  it('meta conforme et circuit inscrit au registre', () => {
    expect(meta.id).toBe('repas');
    expect(meta.name).toBe('Repas présidentiel');
    expect(getTrackEntry('repas')?.create).toBeTruthy();
    expect(getTrackEntry('repas')?.meta.name).toBe('Repas présidentiel');
  });

  it('se construit et mesure 1,4–1,8 km, entièrement sur la table en U', () => {
    expect(track.root).toBeInstanceOf(THREE.Object3D);
    expect(L).toBeGreaterThan(1400);
    expect(L).toBeLessThan(1800);
    const [g0, g1] = track.features.gap;
    for (let s = 0; s < L; s += 4) {
      if (s > g0 - 1 && s < g1 + 1) continue;
      const { p, right } = frame(s);
      for (const lat of [-W, W]) {
        const q = p.clone().addScaledVector(right, lat);
        if (Math.abs(q.x) < REPAS.voidHalf && Math.abs(s - (g0 + g1) / 2) < 30) continue; // bords du vide, franchis en biais
        expect(onTable(q.x, q.z), `s=${s.toFixed(0)}`).toBe(true);
      }
    }
  });

  it('grille de 8 sur la nappe de la table d’honneur, face à l’hôte', () => {
    expect(track.gridSlots).toHaveLength(12);
    for (const slot of track.gridSlots ?? []) {
      expect(track.sampleGround(slot.position.x, slot.position.z)?.surface).toBe('road');
      expect(Math.abs(track.project(slot.position).lateral)).toBeLessThan(R);
      expect(slot.position.z).toBeLessThan(REPAS.baseZ1);
    }
  });

  it('boîtes sur la nappe, 4 pads, 2 rebords d’assiette + 1 serviette + 1 vol plané', () => {
    const boxes = track.itemBoxes ?? [];
    expect(boxes.length).toBeGreaterThanOrEqual(16);
    for (const b of boxes) expect(Math.abs(track.project(b).lateral)).toBeLessThanOrEqual(R);
    expect(track.boostPads).toHaveLength(4);
    const ups = track.ramps.map((r) => r.launchUp).sort((a, b) => a - b);
    expect(ups).toEqual([REPAS_LAUNCH_UP_RIM, REPAS_LAUNCH_UP_RIM, REPAS_LAUNCH_UP_NAPKIN, REPAS_LAUNCH_UP_GLIDE]);
  });

  it('assiettes plates : plateau surélevé, tremplin au rebord', () => {
    for (const [a, b] of track.features.plates) {
      const mid = frame((a + b) / 2).p;
      expect(mid.y).toBeGreaterThan(0.45);
      const before = frame(a - 30).p;
      expect(before.y).toBeLessThan(0.1);
    }
    const rims = track.resolvedRamps.filter((r) => r.launchUp === REPAS_LAUNCH_UP_RIM);
    expect(rims).toHaveLength(2);
    for (const r of rims) {
      const q = frame(r.s0 + r.length / 2).p;
      expect(track.sampleGround(q.x, q.z)?.surface).toBe('ramp');
    }
  });

  it('zone de vol : tremplin puis vide entre les branches du U, plateau de service incliné dessous', () => {
    const [g0, g1] = track.features.gap;
    expect(g1 - g0).toBeGreaterThan(2 * REPAS.voidHalf - 1);
    const sJump = track.features.jumpT * L;
    expect(g0 - sJump).toBeGreaterThan(6);
    expect(g0 - sJump).toBeLessThan(12);
    const a = frame(g0 + 1).p;
    const ha = track.sampleGround(a.x, a.z);
    expect(ha?.height).toBeLessThan(REPAS_GAP_DROP * 0.8);
    const m = frame((g0 + g1) / 2).p;
    expect(track.sampleGround(m.x, m.z)?.height).toBeCloseTo(REPAS_GAP_DROP / 2, 1);
    const land = frame(g1 + 3).p;
    expect(track.sampleGround(land.x, land.z)?.height ?? -9).toBeGreaterThan(-0.05);
    expect(onTable(m.x, m.z)).toBe(false);
  });

  it('surfaces : nappe (route), taches de vin / sauce glissantes, bord brodé hors-piste', () => {
    for (const st of STAINS) {
      const hit = track.sampleGround(st.c[0], st.c[1]);
      expect(hit?.surface, st.kind).toBe('water');
      expect(hit?.grip).toBeCloseTo(REPAS_STAIN_GRIP, 6);
    }
    const r = frame(0.05 * L);
    expect(track.sampleGround(r.p.x, r.p.z)?.surface).toBe('road');
    const off = r.p.clone().addScaledVector(r.right, R + 1.2);
    expect(track.sampleGround(off.x, off.z)?.surface).toBe('offroad');
  });

  it('verres-piliers : obstacles fixes posés sur la chaussée', () => {
    expect(track.movingObstacles).toHaveLength(PILLARS.length);
    for (const o of track.movingObstacles) {
      expect(Math.abs(track.project(o.position).lateral)).toBeLessThan(R);
      expect(o.radius).toBeGreaterThan(1);
    }
    const p0 = track.movingObstacles.map((o) => o.position.clone());
    track.update(0.5, 10);
    track.movingObstacles.forEach((o, i) => expect(o.position.distanceTo(p0[i])).toBe(0));
  });

  it('checkpoints croissants (8–16), aucun dans le détour, portes proches des bouches du raccourci', () => {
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
    expect(cps.some((t) => t <= sc.entryT && sc.entryT - t < 0.03)).toBe(true);
    expect(cps.some((t) => t >= sc.exitT && t - sc.exitT < 0.03)).toBe(true);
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

  it('convives : 8 bustes en un seul SkinnedMesh, Trump, Poutine, Kim, Scholz, l’hôte… qui suivent la course', () => {
    const cv = track.features.decor.convives;
    expect(cv.mesh).toBeInstanceOf(THREE.SkinnedMesh);
    expect(cv.names).toEqual(expect.arrayContaining(['Donald Trump', 'Vladimir Poutine', 'Kim Jong-un', 'Olaf Scholz', 'L\u2019hôte']));
    expect(CONVIVES.length).toBe(8);
    // tous assis hors de la table, autour du U
    for (const c of CONVIVES) expect(onTable(c.x, c.z)).toBe(false);
    // Scholz en face de Trump
    const trump = CONVIVES.find((c) => c.id === 'trump')!;
    const scholz = CONVIVES.find((c) => c.id === 'scholz')!;
    expect(scholz.z).toBe(trump.z);
    expect(Math.sign(scholz.x)).toBe(-Math.sign(trump.x));
    // la tête de Trump se tourne vers une cible placée au sud-ouest de lui
    const idx = CONVIVES.indexOf(trump);
    // force le mode « cible » (au rendu, la cible vient du kart de tête)
    const cam = new THREE.PerspectiveCamera();
    cam.position.set(trump.x - 60, 0, trump.z + 80);
    cv.mesh.onBeforeRender(
      {} as THREE.WebGLRenderer,
      new THREE.Scene(),
      cam,
      cv.mesh.geometry,
      cv.mesh.material as THREE.Material,
      null as unknown as THREE.Group,
    );
    for (let i = 0; i < 240; i++) track.update(1 / 60, 20 + i / 60);
    expect(Math.abs(cv.headYaw[idx])).toBeGreaterThan(0.3);
  });

  it('budget de rendu : ≤ 30 maillages, < 150 k triangles, InstancedMesh pour la vaisselle', () => {
    const { calls, triangles, meshes } = renderStats(track.root);
    const st = track.features.decor.stats;
    // eslint-disable-next-line no-console
    console.log(
      `[repas] longueur ${L.toFixed(1)} m · draw calls ${calls} · triangles ${triangles} · verres ${st.glasses} · flûtes ${st.flutes} · assiettes ${st.plates} · couverts ${st.cutlery} · lustres ${st.chandeliers} · convives ${st.convives} (${track.features.decor.convives.triangles} tri)`,
    );
    expect(calls).toBeLessThanOrEqual(30);
    expect(triangles).toBeLessThan(150_000);
    const inst = meshes.filter((m) => m instanceof THREE.InstancedMesh).map((m) => m.name);
    expect(inst).toEqual(expect.arrayContaining(['repasWineGlasses', 'repasFlutes', 'repasKnives', 'repasForks']));
    for (const m of meshes) {
      const mat = m.material as THREE.Material & { vertexColors?: boolean };
      if (mat.vertexColors) expect(m.geometry.getAttribute('color'), m.name).toBeDefined();
    }
  });

  it('miroir générique : se construit, les taches restent glissantes', () => {
    const mir = getTrackEntry('repas')?.create?.({ variant: 'mirror' });
    expect(mir?.variant).toBe('mirror');
    if (!mir) return;
    const st = STAINS[0];
    expect(mir.sampleGround(-st.c[0], st.c[1])?.surface).toBe('water');
    expect(() => mir.update?.(1 / 60, 3)).not.toThrow();
  }, 30_000);
});

describe('Repas présidentiel — raccourci sous la baguette', () => {
  const sc = track.shortcuts?.[0];

  it('ShortcutInfo renseigné, couloir de miettes hors de la piste, deux dalles turbo', () => {
    expect(track.shortcuts?.length).toBe(1);
    if (!sc) throw new Error('pas de raccourci');
    expect(sc.name).toBe('Sous la baguette');
    const mid = sc.path[Math.floor(sc.path.length / 2)];
    expect(Math.abs(track.spline.lateralOf(mid.x, mid.z))).toBeGreaterThan(W + 10);
    expect(track.sampleGround(mid.x, mid.z + 1)?.surface).toMatch(/dirt|boost/);
    for (const t of track.features.shortcutTurbos) expect(track.sampleGround(t.x, t.z)?.surface).toBe('boost');
    expect(track.touchShortcuts?.(mid)).toBe(0);
    expect(track.touchShortcuts?.(track.spawn.position)).toBe(-1);
  });

  it('un kart qui suit la baguette passe sans mur, portes franchies, gain 1–1,8 s', () => {
    if (!sc) throw new Error('pas de raccourci');
    const sIn = sc.entryT * L;
    const sOut = sc.exitT * L;
    const s0 = sIn - 80;
    const s1 = sOut + 70;
    const ext = extendPath(sc.path, 8, 3);
    const approach = centerPath(track.spline, s0, sIn - 30);
    const leave = centerPath(track.spline, sOut + 30, s1);
    const cut = drivePath(track, [...approach, ...ext.before, ...sc.path, ...ext.after, ...leave]);
    let main = Infinity;
    for (const lat of [-6, -3, 0, 3, 6]) {
      const r = drivePath(track, centerPath(track.spline, s0, s1, (s) => lat * Math.min(1, (s - s0) / 20, (s1 - s) / 20)));
      if (r.reached && r.respawns === 0) main = Math.min(main, r.time);
    }
    const gates = replayGates(track.checkpoints ?? [], cut.ts, CHECKPOINT_MAX_STEP_T);
    const gain = main - cut.time;
    // eslint-disable-next-line no-console
    console.log(`[repas] raccourci « ${sc.name} » : ${cut.time.toFixed(2)} s vs ${main.toFixed(2)} s ⇒ gain ${gain.toFixed(2)} s · murs ${cut.wallHits} · portes ${gates.passed}/${gates.expected}`);
    expect(cut.reached).toBe(true);
    expect(cut.respawns).toBe(0);
    expect(cut.wallHits).toBe(0);
    expect(cut.surfaces.has('dirt')).toBe(true);
    expect(cut.surfaces.has('boost')).toBe(true);
    expect(cut.maxTJump).toBeLessThan(CHECKPOINT_MAX_STEP_T / 10);
    expect(gates.expected).toBeGreaterThan(0);
    expect(gates.passed).toBe(gates.expected);
    expect(gain).toBeGreaterThanOrEqual(1);
    expect(gain).toBeLessThanOrEqual(1.8);
  }, 30_000);
});

describe('Repas présidentiel — conduite (physique + bots)', () => {
  it('4 bots bouclent un tour en 100 s : vide franchi en vol, portes dans l’ordre, aucun mur traversé', async () => {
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
    const [g0, g1] = t.features.gap;
    const cleared = karts.map(() => 0);
    const fell = karts.map(() => 0);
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
        if (s > g0 && s < g1) {
          if (k.airborne && k.position.y > 0) cleared[i]++;
          if (!k.airborne && k.position.y < -0.5) fell[i]++;
        }
      }
      ctx.raceTime += dt;
    }
    const gates = ts.map((list) => replayGates(t.checkpoints ?? [], list, CHECKPOINT_MAX_STEP_T));
    // eslint-disable-next-line no-console
    console.log(
      `[repas] tours en 100 s : ${dist.map((d) => d.toFixed(2)).join(' / ')} · pas en l'air au-dessus du vide ${cleared.join('/')} · pas sur le plateau ${fell.join('/')} · |lat| max ${maxLat.toFixed(2)} · respawns ${karts.map((k) => k.respawnCount).join('/')}`,
    );
    for (const d of dist) expect(d).toBeGreaterThan(1.0);
    for (const c of cleared) expect(c).toBeGreaterThan(0);
    for (const g of gates) expect(g.passed).toBeGreaterThanOrEqual((t.checkpoints ?? []).length);
    expect(maxLat).toBeLessThanOrEqual(W);
  }, 90_000);
});
