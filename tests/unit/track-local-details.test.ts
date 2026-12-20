import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { WATER_RECTS, createTrack as createHambourg } from '../../src/track/cities/hambourg';
import { createTrack as createRome, type RomeTrack } from '../../src/track/cities/rome';
import { inRect } from '../../src/track/props/hambourg/kit';
import type { Footprint } from '../../src/track/props/hambourg/details';
import type { BuiltTrack } from '../../src/track/TrackBuilder';

/** Draw calls et triangles d'un sous-arbre (instances comprises). */
function stats(root: THREE.Object3D): { calls: number; triangles: number } {
  let calls = 0;
  let triangles = 0;
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = o.geometry as THREE.BufferGeometry;
    const tri = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    const inst = o instanceof THREE.InstancedMesh ? o.count : 1;
    if (tri > 0 && inst > 0) {
      calls++;
      triangles += tri * inst;
    }
  });
  return { calls, triangles };
}

/** Aucun prop au sol sur la chaussée : |latéral| > R + 1, derrière le mur, sol non « route ». */
function expectOffRoad(track: BuiltTrack, fps: Footprint[]): void {
  expect(fps.length).toBeGreaterThan(0);
  for (const f of fps) {
    const lat = Math.abs(track.spline.lateralOf(f.x, f.z));
    expect(lat, `${f.kind} @ (${f.x.toFixed(1)}, ${f.z.toFixed(1)})`).toBeGreaterThan(track.roadHalfWidth + 1);
    expect(lat).toBeGreaterThanOrEqual(track.wallHalfWidth);
    expect(track.sampleGround(f.x, f.z)?.surface).not.toBe('road');
  }
}

describe('détails locaux — Hambourg', () => {
  const track = createHambourg();
  const d = track.details;

  it('se construit avec tous les détails demandés', () => {
    expect(d.stats.stands).toBeGreaterThanOrEqual(2); // Fischbrötchen
    expect(d.stats.stalls).toBeGreaterThanOrEqual(4); // Fischmarkt
    expect(d.stats.bakeries).toBeGreaterThanOrEqual(1); // Franzbrötchen
    expect(d.stats.strandkoerbe).toBeGreaterThanOrEqual(4);
    expect(d.stats.boats).toBeGreaterThanOrEqual(2); // Barkassen
    expect(d.stats.gulls).toBeGreaterThanOrEqual(10);
  });

  it('budget : ≤ 4 draw calls et ≤ 25 k triangles', () => {
    const s = stats(d.root);
    // eslint-disable-next-line no-console
    console.info(`[hambourg détails] ${s.calls} draw calls, ${Math.round(s.triangles)} triangles`);
    expect(s.calls).toBeLessThanOrEqual(4);
    expect(s.triangles).toBeLessThanOrEqual(25_000);
  });

  it('aucun prop sur la route, aucune collision ajoutée', () => {
    expectOffRoad(track, d.footprints);
    // 8 pieds de portique + 3 cavaliers : les détails n'ajoutent pas d'obstacle
    expect(track.movingObstacles?.length).toBe(track.features.gantryLegs.length + track.features.carriers.length);
  });

  it('Barkassen sur l’eau et mouettes en vol, animées par update()', () => {
    const water = Object.values(WATER_RECTS);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const before: THREE.Vector3[] = [];
    for (const time of [0, 7.3, 31, 66]) {
      track.update(1 / 60, time);
      for (let i = 0; i < d.boats.count; i++) {
        d.boats.getMatrixAt(i, m);
        p.setFromMatrixPosition(m);
        expect(water.some((r) => inRect(r, p.x, p.z, -3))).toBe(true);
        if (time === 0) before.push(p.clone());
      }
      for (let i = 0; i < d.gulls.count; i++) {
        d.gulls.getMatrixAt(i, m);
        expect(p.setFromMatrixPosition(m).y).toBeGreaterThan(8);
      }
    }
    track.update(1 / 60, 15); // ≈ 60 m parcourus à 4 m/s (période ≈ 67 s)
    d.boats.getMatrixAt(0, m);
    expect(p.setFromMatrixPosition(m).distanceTo(before[0])).toBeGreaterThan(20);
  });
});

describe('détails locaux — Rome', () => {
  const track = createRome() as RomeTrack;
  const d = track.details;

  it('se construit avec tous les détails demandés', () => {
    expect(d.stats.gelaterie).toBeGreaterThanOrEqual(2);
    expect(d.stats.pizzerie).toBeGreaterThanOrEqual(2);
    expect(d.stats.terraces).toBeGreaterThanOrEqual(1);
    expect(d.stats.fiats).toBeGreaterThanOrEqual(6);
    expect(d.stats.vespas).toBeGreaterThanOrEqual(6);
    expect(d.stats.ruins).toBe(1); // Largo di Torre Argentina
    expect(d.stats.cats).toBeGreaterThanOrEqual(5);
    expect(d.stats.nasoni).toBeGreaterThanOrEqual(5);
    expect(d.stats.laundryLines).toBeGreaterThanOrEqual(3);
  });

  it('budget : ≤ 4 draw calls et ≤ 25 k triangles', () => {
    const s = stats(d.root);
    // eslint-disable-next-line no-console
    console.info(`[rome détails] ${s.calls} draw calls, ${Math.round(s.triangles)} triangles`);
    expect(s.calls).toBeLessThanOrEqual(4);
    expect(s.triangles).toBeLessThanOrEqual(25_000);
  });

  it('aucun prop sur la route ; linge au-dessus de la rue à ≥ 6 m', () => {
    expectOffRoad(track, d.footprints);
    for (const o of d.overhead) {
      for (const f of [0, 0.25, 0.5, 0.75, 1]) {
        const x = o.a.x + (o.b.x - o.a.x) * f;
        const z = o.a.z + (o.b.z - o.a.z) * f;
        if (Math.abs(track.spline.lateralOf(x, z)) <= track.wallHalfWidth + 0.5) expect(o.minY).toBeGreaterThanOrEqual(6);
      }
    }
  });

  it('aucune collision ajoutée (scooters + tambours du raccourci seulement)', () => {
    // 3 tambours de la bande de terre + 1 tambour tombé à l'apex du raccourci du Forum de Trajan (v0.3)
    expect(track.movingObstacles?.length).toBe(track.scooters.obstacles.length + 4);
  });
});
