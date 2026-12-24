import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  ROME_CHECKPOINTS,
  ROME_COBBLES,
  ROME_FORUM_DIRT,
  ROME_ITEM_ROWS,
  ROME_PADS,
  ROME_RAMPS,
  ROME_COBBLE_GRIP,
  createTrack,
  meta,
  romeTAt,
  type RomeTrack,
} from '../../src/track/cities/rome';

const track = createTrack() as RomeTrack;

/** Modulateurs de base au point (bonus des virages relevés, TrackSpline) : les surfaces spéciales les multiplient. */
const bankGrip = (x: number, z: number): number => track.spline.sampleGround(x, z)?.grip ?? 1;
const L = track.length;
const sp = track.spline;

function frame(t: number): { p: THREE.Vector3; tan: THREE.Vector3; right: THREE.Vector3 } {
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  sp.frameAt(t * L, p, tan, right);
  return { p, tan, right };
}

function tDist(a: number, b: number): number {
  const d = Math.abs(a - b) % 1;
  return Math.min(d, 1 - d);
}

describe('Rome — Circuito dei Sette Colli', () => {
  it('meta conforme au registre', () => {
    expect(meta).toMatchObject({ id: 'rome', name: 'Circuito dei Sette Colli', city: 'Rome', country: 'IT', milestone: 'M4' });
  });

  it('se construit, longueur ≈ 1 900–2 100 m', () => {
    expect(track.root.children.length).toBeGreaterThan(0);
    expect(L).toBeGreaterThan(1850);
    expect(L).toBeLessThan(2100);
  });

  it('spawn et grille sur la route, face au sens de la course', () => {
    const s = track.spawn.position;
    expect(track.sampleGround(s.x, s.z)?.surface).toBe('road');
    const pr = track.project(s);
    expect(track.spawn.forward.dot(pr.tangent)).toBeGreaterThan(0.99);
    const slots = track.gridSlots ?? [];
    expect(slots.length).toBe(12);
    for (const g of slots) expect(track.sampleGround(g.position.x, g.position.z)?.surface).toBe('road');
  });

  it('boîtes à objets : 3 rangées de 4–5, sur la route, sol + 1 m', () => {
    const boxes = track.itemBoxes ?? [];
    expect(ROME_ITEM_ROWS.length).toBe(3);
    expect(boxes.length).toBe(ROME_ITEM_ROWS.reduce((n, r) => n + r.count, 0));
    for (const b of boxes) {
      const pr = track.project(b);
      expect(Math.abs(pr.lateral)).toBeLessThan(track.roadHalfWidth - 1.4);
      const g = track.sampleGround(b.x, b.z);
      expect(g?.surface).toBe('road');
      expect(b.y - (g?.height ?? 0)).toBeGreaterThan(0.95);
      expect(b.y - (g?.height ?? 0)).toBeLessThan(1.05);
    }
    for (const row of ROME_ITEM_ROWS) {
      for (const r of ROME_RAMPS) expect(tDist(row.t, r.t) * L).toBeGreaterThan(25);
      for (const p of ROME_PADS) expect(tDist(row.t, p.t) * L).toBeGreaterThan(15);
    }
  });

  it('checkpoints : 8–16 portes strictement croissantes, porte 0 à t = 0', () => {
    const cps = track.checkpoints ?? [];
    expect(cps.length).toBe(ROME_CHECKPOINTS.length);
    expect(cps.length).toBeGreaterThanOrEqual(8);
    expect(cps.length).toBeLessThanOrEqual(16);
    expect(cps[0]).toBe(0);
    for (let i = 1; i < cps.length; i++) expect(cps[i]).toBeGreaterThan(cps[i - 1]);
    expect(cps[cps.length - 1]).toBeLessThan(1);
  });

  it('2 tremplins (11 et 16), 3 pads de boost', () => {
    expect(track.ramps.map((r) => r.launchUp)).toEqual([11, 16]);
    for (const r of ROME_RAMPS) {
      const { p, tan } = frame(r.t);
      expect(track.sampleGround(p.x + tan.x * 3, p.z + tan.z * 3)?.surface).toBe('ramp');
    }
    expect(ROME_PADS.length).toBe(3);
    for (const pad of ROME_PADS) {
      const { p, right, tan } = frame(pad.t);
      const x = p.x + right.x * pad.lateral + tan.x * 4;
      const z = p.z + right.z * pad.lateral + tan.z * 4;
      expect(track.sampleGround(x, z)?.surface).toBe('boost');
    }
  });

  it('portions non adjacentes bien séparées, pentes < 10 %, dénivelé 0–8 m (Castel Sant’Angelo)', () => {
    let minSep = Infinity;
    for (let i = 0; i < sp.n; i += 4) {
      for (let j = i + 4; j < sp.n; j += 4) {
        let arc = (j - i) * sp.ds;
        arc = Math.min(arc, L - arc);
        if (arc < 90) continue;
        minSep = Math.min(minSep, Math.hypot(sp.px[i] - sp.px[j], sp.pz[i] - sp.pz[j]));
      }
    }
    expect(minSep).toBeGreaterThan(2 * (track.wallHalfWidth + 4));
    let maxG = 0;
    let maxY = -Infinity;
    let minY = Infinity;
    for (let i = 0; i < sp.n; i++) {
      maxG = Math.max(maxG, Math.abs(sp.grade[i]));
      maxY = Math.max(maxY, sp.py[i]);
      minY = Math.min(minY, sp.py[i]);
    }
    expect(maxG).toBeLessThan(0.1);
    expect(minY).toBeGreaterThan(-0.2);
    expect(maxY).toBeGreaterThan(7.5);
    expect(maxY).toBeLessThan(10.5);
  });

  it('ruelles pavées : surface cobbles (grip réduit) sur la route, road ailleurs', () => {
    const mid = (ROME_COBBLES.t0 + ROME_COBBLES.t1) / 2;
    for (const t of [ROME_COBBLES.t0 + 0.005, mid, ROME_COBBLES.t1 - 0.005]) {
      const { p, right } = frame(t);
      for (const lat of [-6, 0, 6]) {
        const g = track.sampleGround(p.x + right.x * lat, p.z + right.z * lat);
        expect(g?.surface).toBe('cobbles');
        const grip = g?.grip ?? 1;
        expect(g?.speedMult ?? 1).toBeLessThan(1);
        expect(grip).toBeCloseTo(ROME_COBBLE_GRIP * bankGrip(p.x + right.x * lat, p.z + right.z * lat), 9);
      }
      const off = track.sampleGround(p.x + right.x * 11, p.z + right.z * 11);
      expect(off?.surface).toBe('offroad');
    }
    const { p } = frame(romeTAt('via', 0.5));
    const g = track.sampleGround(p.x, p.z);
    expect(g?.surface).toBe('road');
    const grip = g?.grip ?? 1;
    expect(grip).toBe(bankGrip(p.x, p.z));
  });

  it('raccourci du Forum : bande intérieure en terre, bande extérieure hors piste', () => {
    const t = (ROME_FORUM_DIRT.t0 + ROME_FORUM_DIRT.t1) / 2;
    const { p, right } = frame(t);
    const inner = track.sampleGround(p.x + right.x * 11.5, p.z + right.z * 11.5);
    expect(inner?.surface).toBe('dirt');
    expect(inner?.grip).toBeLessThan(1);
    const outer = track.sampleGround(p.x - right.x * 11.5, p.z - right.z * 11.5);
    expect(outer?.surface).toBe('offroad');
  });

  it('scooters : 4 obstacles mobiles sur la route des ruelles, qui bougent via update', () => {
    const obs = track.movingObstacles ?? [];
    expect(obs.length).toBeGreaterThanOrEqual(4);
    const scooters = obs.slice(0, 4);
    const before = scooters.map((o) => o.position.clone());
    for (let k = 0; k < 60; k++) track.update(1 / 60, k / 60);
    scooters.forEach((o, i) => {
      const moved = o.position.distanceTo(before[i]);
      expect(moved).toBeGreaterThan(5);
      expect(moved).toBeLessThan(8.5);
      const g = track.sampleGround(o.position.x, o.position.z);
      expect(g?.surface).toBe('cobbles');
      expect(Math.abs(o.position.y - (g?.height ?? 0))).toBeLessThan(0.3);
    });
    // va-et-vient : reste dans la zone pavée après longtemps
    for (let k = 0; k < 2000; k++) track.update(1 / 30, k / 30);
    for (const o of scooters) expect(track.sampleGround(o.position.x, o.position.z)?.surface).toBe('cobbles');
  });

  it('budget : < 90 meshes, < 180 k triangles (LOD détaillés comptés)', () => {
    let meshes = 0;
    let tris = 0;
    track.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      meshes++;
      const g = m.geometry;
      const n = g.index ? g.index.count / 3 : g.getAttribute('position').count / 3;
      const inst = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
      if (!/:(lo|suite)$/.test(m.name)) tris += n * inst;
    });
    expect(meshes).toBeLessThan(90);
    expect(tris).toBeLessThan(180_000);
    console.info(`[rome] longueur ${L.toFixed(0)} m, ${meshes} meshes, ${Math.round(tris)} triangles`);
  });
});
