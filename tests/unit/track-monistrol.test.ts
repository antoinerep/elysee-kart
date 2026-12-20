import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createTrack,
  meta,
  monistrolTerrainHeight,
  resolveLayout,
  MONISTROL_CHECKPOINTS,
  MONISTROL_ITEM_ROWS,
  MONISTROL_ZONES,
  ROAD_HALF_WIDTH,
  WALL_HALF_WIDTH,
} from '../../src/track/cities/monistrol';
import type { BuiltTrack } from '../../src/track/TrackBuilder';
import { TRACK_BANK_SPEED_BONUS } from '../../src/physics/tuning';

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

  it('se construit, longueur 1,4–1,8 km', () => {
    expect(track.root).toBeInstanceOf(THREE.Object3D);
    expect(L).toBeGreaterThan(1400);
    expect(L).toBeLessThan(1800);
  });

  it('relief : 35–50 m de dénivelé, départ en haut, gorges au fond, château au sommet', () => {
    const sp = track.spline;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < sp.n; i++) {
      minY = Math.min(minY, sp.py[i]);
      maxY = Math.max(maxY, sp.py[i]);
    }
    expect(maxY - minY).toBeGreaterThanOrEqual(35);
    expect(maxY - minY).toBeLessThanOrEqual(50);
    const y = (t: number): number => frame(t * L).p.y;
    expect(y(0)).toBeGreaterThan(maxY - 6); // place en haut du bourg
    expect(y(MONISTROL_ZONES.chateau)).toBeGreaterThan(maxY - 1); // château au sommet
    const g = MONISTROL_ZONES.gorge;
    for (let t = g[0] + 0.01; t < g[1]; t += 0.02) expect(y(t)).toBeLessThan(minY + 9);
  });

  it('gorges encaissées : falaises ≥ 14 m (au moins d’un côté, des deux sur ≥ 70 %), relief sous la chaussée partout', () => {
    const H = monistrolTerrainHeight(track.spline);
    const g = MONISTROL_ZONES.gorge;
    let deep = 0;
    let n = 0;
    for (let t = g[0] + 0.03; t < g[1] - 0.02; t += 0.015) {
      const { p, right } = frame(t * L);
      const hl = H(p.x - right.x * (WALL_HALF_WIDTH + 30), p.z - right.z * (WALL_HALF_WIDTH + 30));
      const hr = H(p.x + right.x * (WALL_HALF_WIDTH + 30), p.z + right.z * (WALL_HALF_WIDTH + 30));
      n += 2;
      if (hl - p.y >= 14) deep++;
      if (hr - p.y >= 14) deep++;
      expect(Math.max(hl, hr) - p.y).toBeGreaterThan(14);
    }
    // (intérieur du méandre et échancrure vers le château volontairement plus bas)
    expect(deep / n).toBeGreaterThan(0.7);
    // le relief ne recouvre jamais la chaussée ni les bas-côtés
    for (let s = 0; s < L; s += 3) {
      const { p, right } = frame(s);
      for (const lat of [-WALL_HALF_WIDTH, -4, 0, 4, WALL_HALF_WIDTH]) {
        // chaussée relevée (virages relevés) : comparée à la surface réelle au latéral
        expect(H(p.x + right.x * lat, p.z + right.z * lat)).toBeLessThan(track.spline.surfaceY(s, lat) + 0.01);
      }
    }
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

  it("chaussée pavée sur tout le tracé (grip agréable, pas de terre), eau seulement dans la Marmite", () => {
    let water = 0;
    for (let s = 4; s < L; s += 5) {
      for (const lat of [-(ROAD_HALF_WIDTH - 0.5), 0, ROAD_HALF_WIDTH - 0.5]) {
        const h = surfaceAt(s, lat);
        expect(['cobbles', 'ramp', 'boost', 'water']).toContain(h.surface);
        if (h.surface === 'cobbles') {
          expect(h.grip).toBeGreaterThanOrEqual(0.9);
          // vmax des pavés = 1 (× bonus des virages relevés, ≥ 1)
          expect(h.speedMult).toBeGreaterThanOrEqual(1);
          expect(h.speedMult).toBeLessThanOrEqual(1 + TRACK_BANK_SPEED_BONUS + 1e-9);
        }
        if (h.surface === 'water') {
          water++;
          expect(Math.hypot(frame(s).p.x - lay.marmite.x, frame(s).p.z - lay.marmite.z)).toBeLessThan(8);
        }
      }
    }
    expect(water).toBeGreaterThan(0);
    // bas-côtés : offroad (murets, mousse)
    expect(surfaceAt(0.45 * L, ROAD_HALF_WIDTH + 1.5).surface).toBe('offroad');
    // deux ponts en dos-d'âne dans les gorges
    expect(lay.bridgeS).toHaveLength(2);
    for (const b of lay.bridgeS) expect(b / L).toBeGreaterThan(MONISTROL_ZONES.gorge[0]);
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
    expect(obs.length).toBeGreaterThanOrEqual(2 + 12);
    for (const o of obs) {
      const pr = track.project(o.position);
      expect(Math.abs(pr.lateral)).toBeGreaterThan(ROAD_HALF_WIDTH - 3);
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
