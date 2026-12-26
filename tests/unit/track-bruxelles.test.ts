/**
 * Bruxelles — « Rallye de la Grand-Place » : construction, contrat TrackData, surfaces, pentes du
 * Mont des Arts, tremplins, budget de rendu, raccourci des Galeries (gain 0,8–2 s), miroir et
 * conduite par bots (tour complet, tremplins franchis, aucun mur traversé).
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  BXL_COBBLES_GRIP,
  BXL_LAUNCH_UP_BIG,
  BXL_LAUNCH_UP_SMALL,
  BXL_ROAD_HALF_WIDTH,
  BXL_SHORTCUT,
  BXL_WALL_HALF_WIDTH,
  createTrack,
  meta,
  type BruxellesTrack,
} from '../../src/track/cities/bruxelles';
import { UPPER_Y } from '../../src/track/props/bruxelles/layout';
import { getTrackEntry } from '../../src/track/registry';
import { CHECKPOINT_MAX_STEP_T } from '../../src/physics/tuning';
import { centerPath, drivePath, extendPath, replayGates } from './helpers/shortcutDrive';

const track: BruxellesTrack = createTrack();
const L = track.length;
const W = BXL_WALL_HALF_WIDTH;
const R = BXL_ROAD_HALF_WIDTH;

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

describe('circuit de Bruxelles — Rallye de la Grand-Place', () => {
  it('meta conforme et circuit inscrit au registre (Normal + Miroir)', () => {
    expect(meta).toEqual({ id: 'bruxelles', name: 'Rallye de la Grand-Place', city: 'Bruxelles', country: 'BE', milestone: 'M7', level: 'easy', variants: ['fleurs'] });
    const entry = getTrackEntry('bruxelles');
    expect(entry?.create).toBeTruthy();
    const mirrored = entry?.create?.({ variant: 'mirror' });
    expect(mirrored?.length).toBeCloseTo(L, 3);
    expect(mirrored?.gridSlots).toHaveLength(12);
  });

  it('se construit et mesure 1,5–1,9 km', () => {
    expect(track.root).toBeInstanceOf(THREE.Object3D);
    expect(L).toBeGreaterThan(1500);
    expect(L).toBeLessThan(1900);
  });

  it('spawn et grille de 8 sur les pavés de la Grand-Place', () => {
    const g = track.sampleGround(track.spawn.position.x, track.spawn.position.z);
    expect(g?.surface).toBe('cobbles');
    expect(track.gridSlots).toHaveLength(12);
    for (const slot of track.gridSlots ?? []) {
      expect(['road', 'cobbles']).toContain(track.sampleGround(slot.position.x, slot.position.z)?.surface);
      expect(Math.abs(track.project(slot.position).lateral)).toBeLessThan(R);
    }
  });

  it('3 rangées de boîtes sur la chaussée, 5 pads, 2 tremplins dont un grand (16)', () => {
    const boxes = track.itemBoxes ?? [];
    expect(boxes.length).toBeGreaterThanOrEqual(12);
    for (const b of boxes) expect(Math.abs(track.project(b).lateral)).toBeLessThanOrEqual(R);
    expect(track.boostPads).toHaveLength(5);
    expect(track.ramps.map((r) => r.launchUp).sort((a, b) => a - b)).toEqual([BXL_LAUNCH_UP_SMALL, BXL_LAUNCH_UP_BIG]);
    for (const t of [track.features.rampSmallT, track.features.rampBigT]) {
      const top = frame(t * L + 5);
      expect(track.sampleGround(top.p.x, top.p.z)?.surface).toBe('ramp');
    }
    // le petit tremplin est sur un palier du Mont des Arts
    const s = track.features.rampSmallT * L;
    expect(s).toBeGreaterThan(track.features.mont[0]);
    expect(s).toBeLessThan(track.features.mont[1]);
  });

  it('pentes : montée du Mont des Arts jusqu’à la ville haute, pente max < 12 %', () => {
    const [m0, m1] = track.features.mont;
    expect(frame(m1).p.y - frame(m0).p.y).toBeGreaterThan(5);
    let maxY = -Infinity;
    let maxGrade = 0;
    for (let i = 0; i < track.spline.n; i++) {
      maxY = Math.max(maxY, track.spline.py[i]);
      maxGrade = Math.max(maxGrade, Math.abs(track.spline.grade[i]));
    }
    expect(maxY).toBeGreaterThan(UPPER_Y - 0.5);
    expect(maxGrade).toBeLessThan(0.12);
  });

  it('checkpoints croissants (8–16), aucun dans la boucle des Galeries, portes proches des bouches', () => {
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

  it('surfaces : pavés (Grand-Place, petit centre) à grip réduit, asphalte ailleurs', () => {
    const g = frame(20).p;
    const hit = track.sampleGround(g.x, g.z);
    expect(hit?.surface).toBe('cobbles');
    expect(hit?.grip).toBeCloseTo(BXL_COBBLES_GRIP, 6);
    const [a, b] = track.features.cobbles[2];
    const st = frame((a + b) / 2).p;
    expect(track.sampleGround(st.x, st.z)?.surface).toBe('cobbles');
    const q = frame(track.features.mont[0] + 20).p;
    expect(track.sampleGround(q.x, q.z)?.surface).toBe('road');
  });

  it('repères : Atomium à 9 sphères au-dessus de la skyline, galerie couverte au-dessus du couloir', () => {
    const at = track.features.decor.atomium;
    expect(at.centers).toHaveLength(9);
    expect(at.top).toBeGreaterThan(50);
    for (const c of at.centers) expect(Math.abs(track.spline.lateralOf(c.x, c.z))).toBeGreaterThan(W + 8 + at.radius);
    const gal = track.features.decor.gallery;
    expect(gal.z0 - gal.z1).toBeGreaterThan(60);
    expect(gal.roofY).toBeGreaterThan(8);
  });

  it('budget de rendu : ≤ 46 maillages, < 170 k triangles, aucun InstancedMesh sans couleurs', () => {
    const { calls, triangles, meshes } = renderStats(track.root);
    const st = track.features.decor.stats;
    // eslint-disable-next-line no-console
    console.log(`[bruxelles] longueur ${L.toFixed(1)} m · draw calls ${calls} · triangles ${triangles} · maisons ${st.houses} · arbres ${st.trees} · réverbères ${st.lamps} · drapeaux ${st.flags}`);
    // ville continue : façades et mobilier découpés en secteurs de 200 m (26 maillages, dont une dizaine à l'écran) et une
    // foule par quartier ; le plafond qui compte, 110 draw calls à 8 karts, est mesuré dans le jeu
    expect(calls).toBeLessThanOrEqual(46);
    expect(triangles).toBeLessThan(170_000);
    for (const m of meshes) {
      const mat = m.material as THREE.Material & { vertexColors?: boolean };
      if (mat.vertexColors) expect(m.geometry.getAttribute('color'), m.name).toBeDefined();
    }
  });
});

describe('Bruxelles — ville continue', () => {
  const { ville, stats } = track.features.decor;

  it('façades, arbres et passants derrière les murs de piste', () => {
    expect(stats.houses).toBeGreaterThan(350);
    expect(stats.people).toBeGreaterThan(400);
    for (const h of ville.maisons) {
      const [c, s] = [Math.cos(h.rotY), Math.sin(h.rotY)];
      for (const u of [-0.45, 0, 0.45])
        for (const v of [-0.45, 0.45]) expect(ville.dist(h.x + u * h.w * c + v * h.d * s, h.z - u * h.w * s + v * h.d * c), h.cell).toBeGreaterThan(W + 1);
    }
    for (const t of ville.trees) expect(ville.dist(t.x, t.z)).toBeGreaterThan(W + 2);
  });

  it('couloir du raccourci libre : aucune maison, aucun arbre à moins de 5 m de l’axe', () => {
    for (const p of track.features.shortcutPath) {
      for (const h of ville.maisons) expect(Math.hypot(h.x - p.x, h.z - p.z)).toBeGreaterThan(5 + Math.min(h.w, h.d) / 2);
      for (const t of ville.trees) expect(Math.hypot(t.x - p.x, t.z - p.z)).toBeGreaterThan(5);
    }
  });

  it('rues fermées : à 97 % des abscisses, une façade, un monument ou le parc de l’Atomium à moins de 90 m de chaque côté', () => {
    // monuments et parc de l'Atomium : centre et demi-emprise
    const landmarks = [[-53, -8, 35], [51, -12, 16], [0, -170, 36], [215, -350, 17], [310, -355, 16], [380, -275, 26], [300, 232, 100]] as const;
    let shut = 0;
    let n = 0;
    for (let s = 0; s < L; s += 12)
      for (const side of [-1, 1]) {
        n++;
        for (let lat = W + 5; lat < 90; lat += 3) {
          const [x, z] = ville.at(s, side * lat);
          if (ville.maisons.some((h) => Math.hypot(h.x - x, h.z - z) < Math.max(h.w, h.d) / 2 + 1) || landmarks.some(([a, b, r]) => Math.hypot(a - x, b - z) < r)) {
            shut++;
            break;
          }
        }
      }
    expect(shut / n).toBeGreaterThan(0.97);
  });

  it('rien au-dessus de la chaussée sous 8 m', () => {
    const p = new THREE.Vector3();
    for (const name of ['bxlTown', 'structures']) {
      track.root.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || o.name !== name) return;
        const pos = o.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i);
          if (ville.dist(p.x, p.z) < W - 0.5) {
            const y = p.y - track.spline.baseY(track.project(p).t * L);
            if (y < 0.06 || (y < 2 && Math.abs(track.project(p).lateral) < 5)) continue; // dallage du passage, tremplins
            expect(y, `${name} ${p.toArray().map(Math.round)}`).toBeGreaterThan(8);
          }
        }
      });
    }
  });
});

describe('Bruxelles — raccourci des Galeries Saint-Hubert', () => {
  const sc = track.shortcuts?.[0];

  it('ShortcutInfo renseigné, couloir dallé hors du corridor principal', () => {
    expect(track.shortcuts?.length).toBe(1);
    if (!sc) throw new Error('pas de raccourci');
    expect(Math.abs(track.spline.lateralOf(sc.entry.x, sc.entry.z))).toBeGreaterThan(R);
    const mid = sc.path[Math.floor(sc.path.length / 2)];
    expect(Math.abs(track.spline.lateralOf(mid.x, mid.z))).toBeGreaterThan(W + 10);
    const g = track.sampleGround(mid.x, mid.z);
    expect(g?.surface).toBe('cobbles');
    const limit = W - 0.9;
    expect(Math.abs(track.project(mid).lateral)).toBeLessThan(limit);
    const wall = mid.clone().setX(mid.x + BXL_SHORTCUT.halfWidth - 0.9 + 0.3);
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
    console.log(`[bruxelles] raccourci « ${sc.name} » : ${cut.time.toFixed(2)} s vs ${main.toFixed(2)} s ⇒ gain ${gain.toFixed(2)} s · murs ${cut.wallHits} · portes ${gates.passed}/${gates.expected}`);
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

describe('Bruxelles — conduite (physique + bots)', () => {
  it('4 bots bouclent un tour en 100 s : 2 tremplins franchis, portes dans l’ordre, aucun mur traversé', async () => {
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
    const rampS = [t.features.rampSmallT * t.length, t.features.rampBigT * t.length];
    const jumps = karts.map(() => [0, 0]);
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
      `[bruxelles] tours en 100 s : ${dist.map((d) => d.toFixed(2)).join(' / ')} · pas en l'air (petit/grand) ${jumps.map((j) => j.join('/')).join(' ')} · |lat| max ${maxLat.toFixed(2)} · respawns ${karts.map((k) => k.respawnCount).join('/')}`,
    );
    for (const d of dist) expect(d).toBeGreaterThan(1.0);
    for (const j of jumps) {
      expect(j[0]).toBeGreaterThan(0);
      expect(j[1]).toBeGreaterThan(0);
    }
    for (const g of gates) expect(g.passed).toBeGreaterThanOrEqual((t.checkpoints ?? []).length);
    expect(maxLat).toBeLessThanOrEqual(W);
  }, 90_000);
});
