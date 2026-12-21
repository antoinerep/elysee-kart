/**
 * Hambourg v2 — retouches visuelles : petit centre (maisons de marchands + Rathausmarkt), Elbphilharmonie
 * plus fidèle et visible dès la grille, bâti hanséatique (toits instanciés), ciel nordique + nuages.
 * Le tracé, les checkpoints, le raccourci et le gameplay sont couverts par track-hambourg.test.ts.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack, type HambourgTrack } from '../../src/track/cities/hambourg';
import { elbphiRoofHeight } from '../../src/track/props/hambourg/elbphilharmonie';
import { ELBPHI_PLACE } from '../../src/track/props/hambourg/decor';

const track: HambourgTrack = createTrack();
const rain: HambourgTrack = createTrack({ variant: 'rain' });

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
        triangles += tri * inst;
      }
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  return { calls, triangles };
}

describe('Hambourg v2 — identité visuelle', () => {
  it('petit centre : ≥ 12 maisons de marchands, Rathaus et arcades, tous hors piste', () => {
    const d = track.features.decor;
    expect(d.stats.altstadtHouses).toBeGreaterThanOrEqual(12);
    const kinds = new Set(d.altstadtFootprints.map((f) => f.kind));
    expect(kinds.has('rathaus')).toBe(true);
    expect(kinds.has('arkaden')).toBe(true);
    const W = track.wallHalfWidth;
    for (const f of d.altstadtFootprints) {
      const c = Math.cos(f.ry);
      const s = Math.sin(f.ry);
      for (const [a, b] of [
        [0, 0],
        [-f.w / 2, -f.d / 2],
        [f.w / 2, -f.d / 2],
        [f.w / 2, f.d / 2],
        [-f.w / 2, f.d / 2],
      ]) {
        const x = f.x + a * c + b * s;
        const z = f.z - a * s + b * c;
        expect(Math.abs(track.spline.lateralOf(x, z)), `${f.kind} @ (${x.toFixed(1)}, ${z.toFixed(1)})`).toBeGreaterThanOrEqual(W + 1);
      }
    }
    // Le Rathaus fait face à la ligne droite de départ (côté ville, au nord)
    const r = d.rathausPosition;
    expect(r.z).toBeGreaterThan(40);
    expect(r.x).toBeGreaterThan(0);
    expect(r.x).toBeLessThan(90);
  });

  it('Elbphilharmonie : sur l’eau, dans le champ de la caméra sur la ligne droite de départ', () => {
    const d = track.features.decor;
    const p = d.elbphiPosition;
    expect(track.features.water.some((r) => p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1)).toBe(true);
    const o = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const right = new THREE.Vector3();
    track.spline.frameAt(5, o, tan, right);
    const to = new THREE.Vector3(p.x - o.x, 0, p.z - o.z);
    const angle = Math.acos(to.clone().normalize().dot(new THREE.Vector3(tan.x, 0, tan.z).normalize()));
    expect((angle * 180) / Math.PI).toBeLessThan(45); // FOV horizontal ≈ ±51°
    expect(to.length()).toBeLessThan(220);
    expect(d.elbphilharmonie.scale.x).toBeCloseTo(ELBPHI_PLACE.scale, 6);
  });

  it('toit en vagues : crête la plus haute à l’est, puis pointe ouest, creux au milieu', () => {
    const at = (u: number): number => elbphiRoofHeight(u, 0.5);
    let maxU = 0;
    let max = -Infinity;
    for (let i = 0; i <= 64; i++) {
      const h = at(i / 64);
      if (h > max) {
        max = h;
        maxU = i / 64;
      }
    }
    expect(maxU).toBeGreaterThan(0.85);
    expect(at(1 / 32)).toBeGreaterThan(at(0.25));
    expect(at(0.45)).toBeLessThan(at(19 / 32));
    // Le socle de brique fait ≈ 1/3 de la hauteur (14 m / crête la plus haute)
    expect(14 / max).toBeGreaterThan(0.25);
    expect(14 / max).toBeLessThan(0.4);
  });

  it('bâti hanséatique : toits instanciés sur les blocs (1 draw call), silhouettes lointaines', () => {
    const d = track.features.decor;
    expect(d.stats.roofs).toBeGreaterThan(80);
    const roofs = track.root.getObjectByName('city-roofs') as THREE.InstancedMesh;
    expect(roofs).toBeInstanceOf(THREE.InstancedMesh);
    expect(roofs.count).toBe(d.stats.roofs);
    expect(track.root.getObjectByName('city-skyline')).toBeInstanceOf(THREE.InstancedMesh);
  });

  it('ciel nordique : lumière froide, brume, nuages animés (grisés sous la pluie)', () => {
    const env = track.environment!;
    expect(env.light).toBeDefined();
    const sun = new THREE.Color(env.light!.sunColor);
    expect(sun.b).toBeGreaterThanOrEqual(sun.r); // soleil blanc-bleuté
    const sky = new THREE.Color(env.skyColor).getHSL({ h: 0, s: 0, l: 0 });
    expect(sky.s).toBeLessThan(0.45); // bleu voilé « gris-mouette »
    const clouds = track.root.getObjectByName('hamburg-clouds') as THREE.Mesh;
    expect(clouds).toBeInstanceOf(THREE.Mesh);
    track.update(1 / 60, 0);
    const r0 = clouds.rotation.y;
    track.update(1 / 60, 100);
    expect(clouds.rotation.y).not.toBe(r0);
    const wet = rain.root.getObjectByName('hamburg-clouds') as THREE.Mesh;
    const c = (wet.material as THREE.MeshBasicMaterial).color;
    expect(c.r).toBeLessThan(0.7);
  });

  it('budgets : < 80 draw calls de circuit et ≤ 150 k triangles, normal comme sous la pluie', () => {
    for (const [id, t] of [
      ['normal', track],
      ['pluie', rain],
    ] as const) {
      const s = renderStats(t.root);
      // eslint-disable-next-line no-console
      console.log(`[hambourg v2] ${id} : longueur ${t.length.toFixed(1)} m · ${s.calls} draw calls · ${s.triangles} triangles`);
      expect(s.calls).toBeLessThan(80);
      expect(s.triangles).toBeLessThanOrEqual(150_000);
    }
    expect(track.features.decor.stats.elbphiTriangles).toBeLessThan(6_000);
  });
});
