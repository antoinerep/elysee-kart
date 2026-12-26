import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  ALLEY,
  DECK,
  PORT_GRIP,
  ROAD_HALF_WIDTH,
  WALL_HALF_WIDTH,
  createTrack,
  meta,
  type HambourgTrack,
} from '../../src/track/cities/hambourg';

const track: HambourgTrack = createTrack();
const L = track.length;
const W = WALL_HALF_WIDTH;
const R = ROAD_HALF_WIDTH;
const KART_RADIUS = 0.9;

function frame(s: number): { p: THREE.Vector3; tan: THREE.Vector3; right: THREE.Vector3 } {
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  track.spline.frameAt(s, p, tan, right);
  return { p, tan, right };
}

/** Comptage draw calls / triangles (LOD : niveau détaillé uniquement). */
function renderStats(root: THREE.Object3D): { calls: number; triangles: number } {
  let calls = 0;
  let triangles = 0;
  const visit = (o: THREE.Object3D): void => {
    if (o instanceof THREE.LOD) {
      visit(o.levels[0].object);
      return;
    }
    if (o instanceof THREE.Mesh) {
      const g = o.geometry as THREE.BufferGeometry;
      const tri = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
      const inst = o instanceof THREE.InstancedMesh ? o.count : 1;
      if (inst > 0 && tri > 0) {
        calls++;
        if (!o.name.endsWith(':suite')) triangles += tri * inst; // la seconde plage (cullByRange) partage la géométrie déjà comptée
      }
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  return { calls, triangles };
}

describe('circuit de Hambourg — Hafen Grand Prix', () => {
  it('meta conforme au registre', () => {
    expect(meta).toEqual({ id: 'hambourg', name: 'Hafen Grand Prix', city: 'Hambourg', country: 'DE', milestone: 'M3', level: 'easy', variants: ['rain', 'hafenfest'] });
  });

  it('se construit et a une longueur ≈ 1 750 m', () => {
    expect(track.root).toBeInstanceOf(THREE.Object3D);
    expect(L).toBeGreaterThan(1680);
    expect(L).toBeLessThan(1850);
  });

  it('spawn et grille posés sur la route', () => {
    const g = track.sampleGround(track.spawn.position.x, track.spawn.position.z);
    expect(g?.surface).toBe('road');
    expect(track.gridSlots).toHaveLength(12);
    for (const slot of track.gridSlots ?? []) {
      expect(track.sampleGround(slot.position.x, slot.position.z)?.surface).toBe('road');
    }
  });

  it('3 rangées de boîtes, toutes sur la chaussée', () => {
    const boxes = track.itemBoxes ?? [];
    expect(boxes.length).toBeGreaterThanOrEqual(12);
    for (const b of boxes) {
      const pr = track.project(b);
      expect(Math.abs(pr.lateral)).toBeLessThanOrEqual(R);
      expect(track.sampleGround(b.x, b.z)?.surface).toBe('road');
    }
  });

  it('2 tremplins (Köhlbrandbrücke 16, pont mobile 13) et 3 pads', () => {
    expect(track.ramps.map((r) => r.launchUp).sort((a, b) => a - b)).toEqual([13, 16]);
    expect(track.boostPads).toHaveLength(3);
  });

  it('checkpoints croissants, 8–16 portes, aucune dans l’allée-raccourci', () => {
    const cps = track.checkpoints ?? [];
    expect(cps.length).toBeGreaterThanOrEqual(8);
    expect(cps.length).toBeLessThanOrEqual(16);
    expect(cps[0]).toBe(0);
    for (let i = 1; i < cps.length; i++) expect(cps[i]).toBeGreaterThan(cps[i - 1]);
    const { tA, tB } = track.features.alley;
    expect(tB).toBeGreaterThan(tA);
    expect(cps.some((t) => t > tA && t < tB)).toBe(false);
    // Les portes encadrent l'allée de près (anti-raccourci au-delà)
    expect(cps.some((t) => t <= tA && tA - t < 0.02)).toBe(true);
    expect(cps.some((t) => t >= tB && t - tB < 0.02)).toBe(true);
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

  it('pentes ≤ 15 % et section surélevée (Köhlbrandbrücke ≈ 10 m)', () => {
    let maxY = 0;
    for (let i = 0; i < track.spline.n; i++) {
      expect(Math.abs(track.spline.grade[i])).toBeLessThan(0.15);
      maxY = Math.max(maxY, track.spline.py[i]);
    }
    expect(maxY).toBeGreaterThan(9);
    expect(maxY).toBeLessThan(12);
  });

  it('obstacles mobiles : les cavaliers bougent via update(), les pieds de portique restent fixes', () => {
    const obs = track.movingObstacles ?? [];
    const f = track.features;
    expect(f.carriers.length).toBe(3);
    expect(f.gantryLegs.length).toBe(8);
    track.update(0.016, 0);
    const before = obs.map((o) => o.position.clone());
    track.update(0.016, 2.0);
    for (const i of f.carriers) expect(obs[i].position.distanceTo(before[i])).toBeGreaterThan(1);
    for (const i of f.gantryLegs) expect(obs[i].position.distanceTo(before[i])).toBe(0);
    // Les pieds sont hors chaussée mais dans le corridor
    for (const i of f.gantryLegs) {
      const lat = Math.abs(track.project(obs[i].position).lateral);
      expect(lat).toBeGreaterThan(R + 1);
      expect(lat).toBeLessThan(W);
    }
    // Un cavalier de piste traverse effectivement la chaussée au cours de son cycle
    const c0 = f.carriers[0];
    let crossed = false;
    for (let t = 0; t < 12; t += 0.1) {
      track.update(0.1, t);
      if (Math.abs(track.project(obs[c0].position).lateral) < 1) crossed = true;
    }
    expect(crossed).toBe(true);
  });

  it('pont mobile : à plat puis levé à 12° (surface tremplin), cycle de 8 s', () => {
    const { s0, length } = track.features.deck;
    const end = frame(s0 + length - 0.5).p;
    const base = end.y;
    track.update(0.016, 1); // phase à plat
    expect(track.features.deck.angle).toBe(0);
    const flat = track.sampleGround(end.x, end.z);
    expect(flat?.height).toBeCloseTo(base, 3);
    expect(flat?.surface).toBe('road');
    track.update(0.016, 6.5); // levé
    expect(track.features.deck.angle).toBeCloseTo((DECK.maxAngleDeg * Math.PI) / 180, 5);
    const up = track.sampleGround(end.x, end.z);
    expect(up?.surface).toBe('ramp');
    expect(up!.height - base).toBeCloseTo((length - 0.5) * Math.tan((12 * Math.PI) / 180), 1);
    track.update(0.016, 8 + 1); // nouveau cycle
    expect(track.features.deck.angle).toBe(0);
  });

  it('port : pavés mouillés (grip 0.8) sur la chaussée', () => {
    const [w0, w1] = track.features.wet;
    const p = frame((w0 + w1) / 2).p;
    const g = track.sampleGround(p.x, p.z);
    expect(g?.surface).toBe('cobbles');
    expect(g?.grip).toBeCloseTo(PORT_GRIP, 6);
    // Ailleurs : grip neutre
    const q = frame(0.05 * L).p;
    const h = track.sampleGround(q.x, q.z);
    expect(h?.surface).toBe('road');
    expect(h?.grip ?? 1).toBe(1);
  });

  it('allée-raccourci : sol praticable, murs propres à ±(2 m − rayon du kart)', () => {
    const a = track.features.alley;
    const mid = a.origin.clone().addScaledVector(a.dir, a.length / 2);
    // Le milieu de l'allée est bien hors du corridor normal
    const g = track.sampleGround(mid.x, mid.z);
    expect(g).not.toBeNull();
    expect(g?.surface).toBe('cobbles');
    expect(g?.height).toBeCloseTo(ALLEY.floorY, 6);
    const limit = W - KART_RADIUS;
    const center = track.project(mid);
    expect(Math.abs(center.lateral)).toBeLessThanOrEqual(limit);
    expect(center.t).toBeGreaterThan(a.tA);
    expect(center.t).toBeLessThan(a.tB);
    const free = mid.clone().addScaledVector(a.right, ALLEY.half - KART_RADIUS - 0.1);
    expect(Math.abs(track.project(free).lateral)).toBeLessThanOrEqual(limit);
    const blocked = mid.clone().addScaledVector(a.right, ALLEY.half - KART_RADIUS + 0.3);
    expect(Math.abs(track.project(blocked).lateral)).toBeGreaterThan(limit);
    // Le raccourci fait gagner ≈ 30–45 m
    const saved = (a.tB - a.tA) * L - a.length;
    expect(saved).toBeGreaterThan(25);
    expect(saved).toBeLessThan(50);
  });

  it('budget de rendu : < 80 draw calls et ≤ 170 k triangles (hors ombres)', () => {
    const { calls, triangles } = renderStats(track.root);
    // eslint-disable-next-line no-console
    console.log(`[hambourg] longueur ${L.toFixed(1)} m · draw calls ${calls} · triangles ${triangles}`);
    expect(calls).toBeLessThan(80);
    expect(triangles).toBeLessThanOrEqual(170_000);
    expect(track.features.decor.stats.elbphiTriangles).toBeLessThan(10_000);
  });
});

describe('Hambourg — conduite (physique + bots)', () => {
  it('4 bots bouclent plus d’un tour en 100 s (pont mobile, cavaliers et portiques actifs)', async () => {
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
    const brains = racers.map((_, i) => createBotBrain({ difficulty: '150cc', lineOffset: ((i % 4) - 1.5) * 2, seed: 11 + i, skill: 0.8 }));
    const prevT = karts.map((k) => t.project(k.position).t);
    const dist = karts.map(() => 0);
    const dt = T.FIXED_DT;
    let time = 0;
    let rampHits = 0;
    for (let step = 0; step < 100 * 120; step++) {
      time += dt;
      t.update(dt, time);
      for (let i = 0; i < 4; i++) brains[i].update(dt, racers[i], ctx);
      for (let i = 0; i < 4; i++) karts[i].step(dt, racers[i].input);
      resolveObstacleCollisions(karts, t.movingObstacles);
      for (let i = 0; i < 4; i++) {
        let d = karts[i].trackT - prevT[i];
        if (d < -0.5) d += 1;
        if (d > 0.5) d -= 1;
        dist[i] += d;
        prevT[i] = karts[i].trackT;
        racers[i].progress = dist[i] * t.length;
        if (karts[i].airborne) rampHits++;
        expect(Number.isFinite(karts[i].position.y)).toBe(true);
      }
      ctx.raceTime += dt;
    }
    // eslint-disable-next-line no-console
    console.log(`[hambourg] tours en 100 s : ${dist.map((d) => d.toFixed(2)).join(' / ')} · pas en l'air ${rampHits}`);
    for (const d of dist) expect(d).toBeGreaterThan(1.0);
  }, 60_000);

  it('un kart qui vise l’allée la traverse sans être éjecté', async () => {
    const { Kart } = await import('../../src/physics/Kart');
    const T = await import('../../src/physics/tuning');
    const t = createTrack();
    const a = t.features.alley;
    const k = new Kart(t, { difficulty: '150cc' });
    // Départ sur la piste, 40 m avant la bouche, dans l'axe de l'allée
    const start = a.origin.clone().addScaledVector(a.dir, -40);
    k.reset(start, Math.atan2(a.dir.x, a.dir.z));
    let maxU = -Infinity;
    let maxAbsV = 0;
    for (let step = 0; step < 14 * 120; step++) {
      const rel = k.position.clone().sub(a.origin);
      const u = rel.dot(a.dir);
      const v = rel.dot(a.right);
      const fwd = new THREE.Vector3(Math.sin(k.yaw), 0, Math.cos(k.yaw));
      const headErr = fwd.dot(a.right);
      const steer = Math.max(-1, Math.min(1, -0.25 * v - 2.0 * headErr));
      k.step(T.FIXED_DT, { steer, throttle: 1, brake: 0, drift: false, trick: false, useItem: false });
      if (u > 5 && u < a.length - 5) maxAbsV = Math.max(maxAbsV, Math.abs(v));
      maxU = Math.max(maxU, u);
      if (u > a.length + 10) break;
    }
    // eslint-disable-next-line no-console
    console.log(`[hambourg] allée : u max ${maxU.toFixed(1)} / ${a.length.toFixed(0)} m, |v| max ${maxAbsV.toFixed(2)} m`);
    expect(maxU).toBeGreaterThan(a.length);
    expect(maxAbsV).toBeLessThan(ALLEY.half);
  });
});
