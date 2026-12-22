import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GeometryBatch, mulberry32 } from '../../src/track/TrackBuilder';
import { splitInstances, splitIntoSectors } from '../../src/track/props/common/sectors';
import { weldStrips } from '../../src/track/props/common/simplify';
import { Crowd } from '../../src/track/props/common/crowd';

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
});
