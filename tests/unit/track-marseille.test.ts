/**
 * Marseille — « Corniche de la Bonne Mère » : construction, contrat TrackData, relief, tremplins, ponts,
 * budget de rendu, raccourci des escaliers du Panier (gain 2–2,5 s sans drift, turbo compris), conduite par bots (tour complet,
 * tremplin franchi, aucun mur traversé) et variante miroir.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  MARSEILLE_LAUNCH_UP_BIG,
  MARSEILLE_LAUNCH_UP_SMALL,
  MARSEILLE_ROAD_HALF_WIDTH,
  MARSEILLE_SHORTCUT,
  MARSEILLE_WALL_HALF_WIDTH,
  createTrack,
  meta,
  type MarseilleTrack,
} from '../../src/track/cities/marseille';
import { MARSEILLE, SEA_Y } from '../../src/track/props/marseille/layout';
import { getTrackEntry } from '../../src/track/registry';
import type { MirroredTrack } from '../../src/track/variants/mirror';
import { CHECKPOINT_MAX_STEP_T } from '../../src/physics/tuning';
import { centerPath, drivePath, extendPath, replayGates } from './helpers/shortcutDrive';

const track: MarseilleTrack = createTrack();
const L = track.length;
const W = MARSEILLE_WALL_HALF_WIDTH;
const R = MARSEILLE_ROAD_HALF_WIDTH;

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

describe('circuit de Marseille — Corniche de la Bonne Mère', () => {
  it('meta conforme et circuit inscrit au registre', () => {
    expect(meta).toEqual({ id: 'marseille', name: 'Corniche de la Bonne Mère', city: 'Marseille', country: 'FR', milestone: 'M7', level: 'medium', variants: ['sardine'] });
    expect(getTrackEntry('marseille')?.create).toBeTruthy();
  });

  it('se construit et mesure entre 1,5 et 1,9 km', () => {
    expect(track.root).toBeInstanceOf(THREE.Object3D);
    expect(L).toBeGreaterThan(1500);
    expect(L).toBeLessThan(1900);
  });

  it('relief marqué : point haut ≥ 20 m (Bonne Mère), port au niveau 0, pente ≤ 10 %', () => {
    expect(track.features.maxY).toBeGreaterThanOrEqual(20);
    expect(track.features.minY).toBeLessThanOrEqual(0.5);
    let maxGrade = 0;
    for (let i = 0; i < track.spline.n; i++) maxGrade = Math.max(maxGrade, Math.abs(track.spline.grade[i]));
    expect(maxGrade).toBeLessThanOrEqual(0.1);
    // la Vierge dorée domine le circuit
    expect(MARSEILLE.garde.y).toBeGreaterThan(track.features.maxY + 10);
  });

  it('spawn et grille de 8 sur la chaussée (Quai des Belges, sous l’ombrière)', () => {
    expect(track.sampleGround(track.spawn.position.x, track.spawn.position.z)?.surface).toBe('road');
    expect(track.gridSlots).toHaveLength(12);
    const o = MARSEILLE.ombriere;
    for (const slot of track.gridSlots ?? []) {
      expect(track.sampleGround(slot.position.x, slot.position.z)?.surface).toBe('road');
      expect(Math.abs(track.project(slot.position).lateral)).toBeLessThan(R);
      expect(Math.abs(slot.position.z - o.z)).toBeLessThan(o.hz);
    }
  });

  it('3 rangées de boîtes sur la chaussée, 4 pads, 2 tremplins (vol plané + petit) au-dessus de l’eau', () => {
    const boxes = track.itemBoxes ?? [];
    expect(boxes.length).toBeGreaterThanOrEqual(12);
    for (const b of boxes) expect(Math.abs(track.project(b).lateral)).toBeLessThanOrEqual(R);
    expect(track.boostPads).toHaveLength(4);
    expect(track.ramps.map((r) => r.launchUp)).toEqual([MARSEILLE_LAUNCH_UP_BIG, MARSEILLE_LAUNCH_UP_SMALL]);
    const f = track.features;
    for (const [t, span] of [
      [f.rampT, f.auffes],
      [f.smallRampT, f.passe],
    ] as const) {
      const s = t * L;
      const top = frame(s + 4);
      expect(track.sampleGround(top.p.x, top.p.z)?.surface).toBe('ramp');
      // le tremplin débouche au bord du pont (le saut survole l'eau)
      expect(s + 5).toBeGreaterThan(span[0] - 8);
      expect(s + 5).toBeLessThan(span[0] + 10);
      const mid = frame((span[0] + span[1]) / 2).p;
      const below = mid.clone().add(new THREE.Vector3(14, 0, 0));
      expect(f.terrain.heightAt(below.x, mid.z)).toBeLessThan(SEA_Y);
    }
  });

  it('checkpoints croissants (8–16), aucun dans la boucle du Panier, portes proches des bouches', () => {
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

  it('le sol épouse la piste : jamais au-dessus de la chaussée, jamais d’eau sous la route hors ponts', () => {
    const f = track.features;
    for (let s = 0; s < L; s += 4) {
      const { p, right } = frame(s);
      const bridge = (s >= f.auffes[0] && s <= f.auffes[1]) || (s >= f.passe[0] && s <= f.passe[1]);
      for (const lat of [-R, 0, R]) {
        const x = p.x + right.x * lat;
        const z = p.z + right.z * lat;
        const road = track.spline.surfaceY(s, lat);
        expect(f.terrain.heightAt(x, z)).toBeLessThan(road + 0.01);
        if (!bridge) expect(f.terrain.isWater(x, z)).toBe(false);
      }
    }
  });

  it('budget de rendu : ≤ 40 maillages (murs et décor en secteurs), < 170 k triangles, aucun InstancedMesh sans couleurs', () => {
    const { calls, triangles, meshes } = renderStats(track.root);
    const st = track.features.decor.stats;
    // eslint-disable-next-line no-console
    console.log(`[marseille] longueur ${L.toFixed(1)} m · relief ${track.features.minY.toFixed(1)}→${track.features.maxY.toFixed(1)} m · draw calls ${calls} · triangles ${triangles} · bâtiments ${st.houses} · arbres ${st.trees} · bateaux ${st.boats}`);
    expect(calls).toBeLessThanOrEqual(40);
    expect(triangles).toBeLessThan(170_000);
    for (const m of meshes) {
      const mat = m.material as THREE.Material & { vertexColors?: boolean };
      if (mat.vertexColors) expect(m.geometry.getAttribute('color'), m.name).toBeDefined();
    }
  });

  it('ferry-boat animé dans le Vieux-Port (non collisionnable)', () => {
    const ferry = track.features.decor.ferry;
    track.update(0.016, 1);
    const z0 = ferry.position.z;
    track.update(0.016, 14);
    expect(Math.abs(ferry.position.z - z0)).toBeGreaterThan(40);
    expect(track.features.terrain.isWater(ferry.position.x, ferry.position.z)).toBe(true);
    expect(track.movingObstacles ?? []).toHaveLength(0);
  });
});

describe('Marseille — raccourci des escaliers du Panier', () => {
  const sc = track.shortcuts?.[0];

  it('ShortcutInfo renseigné, couloir pavé hors du corridor principal', () => {
    expect(track.shortcuts?.length).toBe(1);
    if (!sc) throw new Error('pas de raccourci');
    expect(sc.name).toBe('Escaliers du Panier');
    expect(Math.abs(track.spline.lateralOf(sc.entry.x, sc.entry.z))).toBeGreaterThan(R);
    const mid = sc.path[Math.floor(sc.path.length / 2)];
    expect(Math.abs(track.spline.lateralOf(mid.x, mid.z))).toBeGreaterThan(W + 10);
    expect(track.sampleGround(mid.x, mid.z)?.surface).toBe('cobbles');
    const limit = W - 0.9;
    expect(Math.abs(track.project(mid).lateral)).toBeLessThan(limit);
    const wall = mid.clone().setZ(mid.z + MARSEILLE_SHORTCUT.halfWidth - 0.9 + 0.3);
    expect(Math.abs(track.project(wall).lateral)).toBeGreaterThan(limit);
    expect(track.touchShortcuts?.(mid)).toBe(0);
    expect(track.touchShortcuts?.(track.spawn.position)).toBe(-1);
    // turbo : surface boost dans les escaliers, loin de la chaussée principale
    const pad = track.features.corridor.pads[0];
    expect(track.features.corridor.pads).toHaveLength(1);
    const c = track.features.corridor.pointAt((pad.u0 + pad.u1) / 2, pad.v, mid.clone());
    expect(track.sampleGround(c.x, c.z)?.surface).toBe('boost');
    expect(Math.abs(track.spline.lateralOf(c.x, c.z))).toBeGreaterThan(W + 5);
    // les escaliers descendent (le Panier est en pente)
    expect(sc.path[0].y).toBeGreaterThan(sc.path[sc.path.length - 1].y + 0.5);
  });

  it('un kart qui suit le tracé passe sans mur, portes franchies, gain 2–2,5 s (turbo)', () => {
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
    console.log(`[marseille] raccourci « ${sc.name} » : ${cut.time.toFixed(2)} s vs ${main.toFixed(2)} s ⇒ gain ${gain.toFixed(2)} s · murs ${cut.wallHits} · portes ${gates.passed}/${gates.expected}`);
    expect(cut.reached).toBe(true);
    expect(cut.respawns).toBe(0);
    expect(cut.wallHits).toBe(0);
    expect(cut.surfaces.has('cobbles')).toBe(true);
    expect(cut.maxTJump).toBeLessThan(CHECKPOINT_MAX_STEP_T / 10);
    expect(gates.expected).toBeGreaterThan(0);
    expect(gates.passed).toBe(gates.expected);
    expect(cut.surfaces.has('boost')).toBe(true);
    // Au-delà de 2 s, assumé (docs/SHORTCUTS.md) : sans cela le passage reste perdant pour un expert qui drifte.
    expect(gain).toBeGreaterThanOrEqual(2);
    expect(gain).toBeLessThanOrEqual(2.5);
  }, 30_000);
});

describe('Marseille — variante miroir', () => {
  it('le registre construit le miroir : même longueur, ligne centrale et grille symétriques, raccourci conservé', () => {
    const m = getTrackEntry('marseille')!.create!({ variant: 'mirror' }) as MirroredTrack;
    expect(m.variant).toBe('mirror');
    expect(m.length).toBeCloseTo(L, 6);
    expect(m.root.scale.x).toBe(-1);
    const base = m.mirrorOf;
    const sb = base.gridSlots ?? [];
    (m.gridSlots ?? []).forEach((g, i) => expect(g.position.x).toBeCloseTo(-sb[i].position.x, 6));
    expect(m.shortcuts?.length).toBe(1);
    const sc = m.shortcuts![0];
    const mid = sc.path[Math.floor(sc.path.length / 2)];
    expect(m.sampleGround(mid.x, mid.z)?.surface).toBe('cobbles');
    expect(m.checkpoints).toEqual(base.checkpoints);
    const p = base.spawn.position;
    expect(m.sampleGround(-p.x, p.z)?.height).toBeCloseTo(base.sampleGround(p.x, p.z)!.height, 6);
  });
});

describe('Marseille — conduite (physique + bots)', () => {
  it('4 bots bouclent un tour en 110 s : tremplins franchis, portes dans l’ordre, aucun mur traversé', async () => {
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
    const rampS = [t.features.rampT * t.length, t.features.smallRampT * t.length];
    const jumps = karts.map(() => [0, 0]);
    let maxLat = 0;
    let maxFlightLat = 0;
    const dt = T.FIXED_DT;
    let time = 0;
    for (let step = 0; step < 110 * 120; step++) {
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
        // en vol plané, le couloir s'élargit au-dessus de la mer (ligne risquée)
        if (k.glideFlight) maxFlightLat = Math.max(maxFlightLat, Math.abs(pr.lateral));
        else maxLat = Math.max(maxLat, Math.abs(pr.lateral));
        for (let r = 0; r < 2; r++) {
          const ds = t.spline.wrapDelta(pr.t * t.length - rampS[r]);
          if (k.airborne && ds > 0 && ds < 40) jumps[i][r]++;
        }
      }
      ctx.raceTime += dt;
    }
    const gates = ts.map((list) => replayGates(t.checkpoints ?? [], list, CHECKPOINT_MAX_STEP_T));
    // eslint-disable-next-line no-console
    console.log(
      `[marseille] tours en 110 s : ${dist.map((d) => d.toFixed(2)).join(' / ')} · pas en l'air (grand/petit) ${jumps.map((j) => j.join('+')).join(' ')} · |lat| max ${maxLat.toFixed(2)} · respawns ${karts.map((k) => k.respawnCount).join('/')}`,
    );
    for (const d of dist) expect(d).toBeGreaterThan(1.0);
    for (const j of jumps) expect(j[0]).toBeGreaterThan(0);
    for (const g of gates) expect(g.passed).toBeGreaterThanOrEqual((t.checkpoints ?? []).length);
    expect(maxLat).toBeLessThanOrEqual(W);
    expect(maxFlightLat).toBeLessThanOrEqual(t.ramps[0].glide!.halfWidth!);
    for (const k of karts) expect(k.glideCrashCount).toBe(0);
  }, 120_000);
});
