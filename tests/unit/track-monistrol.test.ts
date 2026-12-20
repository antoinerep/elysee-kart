import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createTrack,
  meta,
  resolveLayout,
  MONISTROL_CHECKPOINTS,
  MONISTROL_ITEM_ROWS,
  PATH_HALF_WIDTH,
  WALL_HALF_WIDTH,
} from '../../src/track/cities/monistrol';
import type { BuiltTrack } from '../../src/track/TrackBuilder';

const track = createTrack() as BuiltTrack;
const L = track.length;
const lay = resolveLayout(track.spline);

function frame(s: number): { p: THREE.Vector3; tan: THREE.Vector3; right: THREE.Vector3 } {
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  track.spline.frameAt(s, p, tan, right);
  return { p, tan, right };
}

function surfaceAt(s: number, lat: number): { surface: string; speedMult: number; grip: number } {
  const { p, right } = frame(s);
  const h = track.sampleGround(p.x + right.x * lat, p.z + right.z * lat);
  expect(h).not.toBeNull();
  return { surface: h!.surface, speedMult: h!.speedMult ?? 1, grip: h!.grip ?? 1 };
}

describe('Monistrol — Sentiers du Bilhard', () => {
  it('meta conforme au registre', () => {
    expect(meta.id).toBe('monistrol');
    expect(meta.name).toBe('Sentiers du Bilhard');
  });

  it('se construit, longueur ≈ 1 450 m', () => {
    expect(track.root).toBeInstanceOf(THREE.Object3D);
    expect(L).toBeGreaterThan(1350);
    expect(L).toBeLessThan(1550);
  });

  it('pentes < 12 % hors tremplins', () => {
    let max = 0;
    for (let i = 0; i < track.spline.n; i++) max = Math.max(max, Math.abs(track.spline.grade[i]));
    expect(max).toBeLessThan(0.12);
  });

  it("spawn sur 'road' ou 'cobbles', grille de 8 sur la piste", () => {
    const s = track.spawn.position;
    const hit = track.sampleGround(s.x, s.z);
    expect(['road', 'cobbles']).toContain(hit?.surface);
    expect(track.gridSlots).toHaveLength(8);
    for (const g of track.gridSlots ?? []) {
      const pr = track.project(g.position);
      expect(Math.abs(pr.lateral)).toBeLessThan(track.roadHalfWidth);
    }
  });

  it('boîtes à objets sur la piste (route roulable, pas hors-piste)', () => {
    const boxes = track.itemBoxes ?? [];
    expect(boxes.length).toBe(MONISTROL_ITEM_ROWS.reduce((a, r) => a + r.count, 0));
    for (const b of boxes) {
      const pr = track.project(b);
      expect(Math.abs(pr.lateral)).toBeLessThanOrEqual(track.roadHalfWidth);
      const hit = track.sampleGround(b.x, b.z);
      expect(hit?.surface).not.toBe('offroad');
    }
  });

  it('checkpoints strictement croissants, 8–16 portes, porte 0 = ligne', () => {
    const cps = track.checkpoints ?? [];
    expect(cps).toEqual([...MONISTROL_CHECKPOINTS]);
    expect(cps.length).toBeGreaterThanOrEqual(8);
    expect(cps.length).toBeLessThanOrEqual(16);
    expect(cps[0]).toBe(0);
    for (let i = 1; i < cps.length; i++) expect(cps[i]).toBeGreaterThan(cps[i - 1]);
  });

  it('portions non adjacentes séparées de plus de 2 × (W + 4)', () => {
    const sp = track.spline;
    const minGap = 2 * (WALL_HALF_WIDTH + 4);
    const skip = Math.round(80 / sp.ds);
    let min = Infinity;
    for (let i = 0; i < sp.n; i += 4) {
      for (let j = 0; j < sp.n; j += 4) {
        let d = Math.abs(i - j);
        d = Math.min(d, sp.n - d);
        if (d < skip) continue;
        min = Math.min(min, Math.hypot(sp.px[i] - sp.px[j], sp.pz[i] - sp.pz[j]));
      }
    }
    expect(min).toBeGreaterThan(minGap);
  });

  it("zones 'dirt' (sentier) et 'water' (gués) avec speedMult < 1", () => {
    const mid = (lay.dirtS0 + lay.dirtS1) / 2;
    const dirt = surfaceAt(lay.dirtS0 + 20, 0);
    expect(dirt.surface).toBe('dirt');
    expect(dirt.speedMult).toBeLessThan(1);
    expect(dirt.grip).toBeLessThan(1);
    // sentier étroit : au-delà de la demi-largeur du sentier → berge (offroad)
    expect(surfaceAt(lay.dirtS0 + 20, PATH_HALF_WIDTH + 1).surface).toBe('offroad');
    expect(mid).toBeGreaterThan(0);
    expect(lay.fordS).toHaveLength(3);
    for (const f of lay.fordS) {
      const w = surfaceAt(f, 0);
      expect(w.surface).toBe('water');
      expect(w.speedMult).toBeLessThan(1);
      expect(surfaceAt(f, -9).surface).toBe('water');
    }
    // hors zone : modulateurs réinitialisés
    const plain = surfaceAt(0.25 * L, 0);
    expect(plain.surface).toBe('road');
    expect(plain.speedMult).toBe(1);
  });

  it("pavés dans les ruelles, raccourci 'water' dans le lit du ruisseau côté intérieur", () => {
    const c = surfaceAt(0.15 * L, 0);
    expect(c.surface).toBe('cobbles');
    expect(c.grip).toBeLessThan(1);
    const sm = (lay.shortcutS0 + lay.shortcutS1) / 2;
    const bed = surfaceAt(sm, lay.shortcutSide * 10.5);
    expect(bed.surface).toBe('water');
    expect(surfaceAt(sm, -lay.shortcutSide * 10.5).surface).toBe('offroad');
  });

  it('grand tremplin (launchUp ≥ 16) au-dessus de la Marmite de Géants', () => {
    const big = track.ramps.filter((r) => r.launchUp >= 16);
    expect(big.length).toBeGreaterThanOrEqual(1);
    const m = lay.marmite;
    const d = Math.hypot(big[0].position.x - m.x, big[0].position.z - m.z);
    expect(d).toBeGreaterThan(10);
    expect(d).toBeLessThan(30);
    const hit = track.sampleGround(m.x, m.z);
    expect(hit?.surface).toBe('water');
  });

  it('obstacles solides : porches du château et rochers du raccourci, posés au sol', () => {
    const obs = track.movingObstacles ?? [];
    expect(obs.length).toBeGreaterThanOrEqual(3 + 12);
    for (const o of obs) {
      const pr = track.project(o.position);
      expect(Math.abs(pr.lateral)).toBeGreaterThan(PATH_HALF_WIDTH - 0.5);
      expect(Math.abs(pr.lateral)).toBeLessThan(WALL_HALF_WIDTH + 1);
    }
  });

  it('pas de pont sur la Loire : aucune portion de piste au-dessus d’une autre', () => {
    // (pas de croisement en plan : déjà garanti par la séparation ; ici, le point le plus bas des gorges)
    let minY = Infinity;
    for (let i = 0; i < track.spline.n; i++) minY = Math.min(minY, track.spline.py[i]);
    expect(minY).toBeGreaterThan(0);
  });

  it('budget de rendu : < 80 draw calls, < 150 k triangles', () => {
    let draws = 0;
    let tris = 0;
    track.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      draws++;
      const g = m.geometry;
      const count = g.index ? g.index.count : g.getAttribute('position').count;
      const inst = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1;
      tris += (count / 3) * inst;
    });
    console.info(`[monistrol] L=${L.toFixed(1)} m, draw calls=${draws}, triangles=${Math.round(tris)}, obstacles=${track.movingObstacles?.length}`);
    expect(draws).toBeLessThan(80);
    expect(tris).toBeLessThan(150_000);
  });

  it('update() anime sans erreur', () => {
    expect(() => track.update?.(1 / 60, 1.5)).not.toThrow();
  });
});
