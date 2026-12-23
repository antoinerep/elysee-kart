import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GeometryBatch, mulberry32 } from '../../src/track/TrackBuilder';
import { cullBeyond, splitInstances, splitIntoSectors } from '../../src/track/props/common/sectors';
import { weldStrips } from '../../src/track/props/common/simplify';
import { Crowd } from '../../src/track/props/common/crowd';
import { trackDistance } from '../../src/track/props/common/occupancy';
import { createTrack as createLille } from '../../src/track/cities/lille';
import type { BuiltTrack } from '../../src/track/TrackBuilder';

const UP = new THREE.Vector3(0, 1, 0);

/** Bande de `n` quads de 1 m le long de x, hauteur h(x). */
function strip(n: number, h: (x: number) => number, color: (i: number) => number = () => 0x808080): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const p = (x: number, z: number): THREE.Vector3 => new THREE.Vector3(x, h(x), z);
  for (let i = 0; i < n; i++) b.quad(p(i, 0), p(i + 1, 0), p(i + 1, 2), p(i, 2), new THREE.Color(color(i)), UP);
  return b.build();
}

function area(g: THREE.BufferGeometry): number {
  const p = g.getAttribute('position');
  const t = new THREE.Triangle();
  let s = 0;
  for (let i = 0; i < p.count; i += 3) {
    t.setFromAttributeAndIndices(p, i, i + 1, i + 2);
    s += t.getArea();
  }
  return s;
}

describe('outils communs des villes', () => {
  it('weldStrips : une bande plate se soude sans changer la surface, ni mélanger les couleurs', () => {
    const g = strip(20, () => 0);
    weldStrips(g, 30);
    expect(g.getAttribute('position').count).toBe(6);
    expect(area(g)).toBeCloseTo(40, 3);
    const two = strip(20, () => 0, (i) => (i < 10 ? 0xff0000 : 0x0000ff));
    weldStrips(two, 30);
    expect(two.getAttribute('position').count).toBe(12);
  });

  it('weldStrips : une bosse reste intacte', () => {
    const g = strip(20, (x) => Math.sin(x / 3));
    weldStrips(g, 30);
    expect(g.getAttribute('position').count).toBeGreaterThan(18 * 6); // seule la zone d'inflexion, presque droite, peut se souder
  });

  it('secteurs : aucun triangle ni aucune instance perdus', () => {
    const root = new THREE.Group();
    const mesh = new THREE.Mesh(strip(2000, (x) => Math.sin(x)), new THREE.MeshBasicMaterial());
    root.add(mesh);
    const parts = splitIntoSectors(mesh, 500);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.reduce((s, m) => s + m.geometry.getAttribute('position').count, 0)).toBe(2000 * 6);

    const crowd = new Crowd(mulberry32(1));
    for (let i = 0; i < 50; i++) crowd.add(i * 20, 0, 0, 0, i % 2 ? 'walk' : 'cheer');
    const c = crowd.build();
    root.add(c.mesh);
    const groups = splitInstances(c.mesh, 300, 10);
    expect(groups.length).toBeGreaterThan(1);
    expect(groups.reduce((s, m) => s + m.count, 0)).toBe(50);
    for (const m of groups) expect((m.geometry.getAttribute('iAnim') as THREE.InstancedBufferAttribute).count).toBe(m.count);
  });

  it('trackDistance : hors des murs, même distance à la piste que lateralOf à 5 cm près', () => {
    const { spline } = createLille() as BuiltTrack;
    const dist = trackDistance(spline);
    const rand = mulberry32(7);
    for (let i = 0; i < 300; i++) {
      const x = -420 + rand() * 640;
      const z = -340 + rand() * 640;
      const exact = Math.abs(spline.lateralOf(x, z));
      if (exact > 14) expect(Math.abs(dist(x, z) - exact)).toBeLessThan(0.05);
    }
  });

  it('cullBeyond : objet à sa place, dessiné seulement à portée', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    mesh.position.set(12, 0, 5);
    const lod = cullBeyond(mesh, 10, 0, 100);
    lod.updateMatrixWorld(true);
    expect(mesh.getWorldPosition(new THREE.Vector3()).toArray()).toEqual([12, 0, 5]);
    const cam = new THREE.PerspectiveCamera();
    for (const [x, seen] of [[50, true], [200, false]] as const) {
      cam.position.set(x, 0, 0);
      cam.updateMatrixWorld(true);
      lod.update(cam);
      expect(lod.levels[0].object.visible).toBe(seen);
    }
  });
});
