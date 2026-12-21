/**
 * Berlin v2 (retouches visuelles) : bâti berlinois instancié (Altbau ×2, Plattenbau), Kiez face à
 * l'East Side Gallery (front bâti continu, dent creuse ouverte sur la cour), coupole de verre du Reichstag,
 * budget de rendu (variante miroir comprise) et dégagement de la piste.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BERLIN_WALL_HALF_WIDTH, createTrack, type BerlinTrack } from '../../src/track/cities/berlin';
import { getTrackEntry } from '../../src/track/registry';

const track: BerlinTrack = createTrack();
const W = BERLIN_WALL_HALF_WIDTH;

function meshNamed(name: string): THREE.Mesh {
  const m = track.root.getObjectByName(name);
  if (!(m instanceof THREE.Mesh)) throw new Error(`maillage ${name} absent`);
  return m;
}

function renderStats(root: THREE.Object3D): { calls: number; triangles: number } {
  let calls = 0;
  let triangles = 0;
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
      triangles += tri * inst;
    }
  });
  return { calls, triangles };
}

/** Coins (monde) de l'emprise d'une instance d'immeuble (géométrie centrée, base y = 0). */
function footprint(mesh: THREE.InstancedMesh, i: number): THREE.Vector3[] {
  const g = mesh.geometry;
  g.computeBoundingBox();
  const bb = g.boundingBox as THREE.Box3;
  const m = new THREE.Matrix4();
  mesh.getMatrixAt(i, m);
  const out: THREE.Vector3[] = [];
  for (const x of [bb.min.x, bb.max.x]) for (const z of [bb.min.z, bb.max.z]) out.push(new THREE.Vector3(x, 0, z).applyMatrix4(m));
  return out;
}

describe('Berlin v2 — identité du bâti et Kiez', () => {
  it('trois familles d’immeubles instanciés, teintés par instance', () => {
    for (const name of ['berlinAltbauA', 'berlinAltbauB', 'berlinPlattenbau']) {
      const m = meshNamed(name) as THREE.InstancedMesh;
      expect(m).toBeInstanceOf(THREE.InstancedMesh);
      expect(m.count).toBeGreaterThan(name === 'berlinPlattenbau' ? 4 : 30);
      expect(m.instanceColor).not.toBeNull();
      expect(m.geometry.getAttribute('color')).toBeDefined();
    }
    expect(track.features.decor.stats.plattenbau).toBeGreaterThan(4);
  });

  it('aucun immeuble n’empiète sur la piste (coins hors des murs)', () => {
    for (const name of ['berlinAltbauA', 'berlinAltbauB', 'berlinPlattenbau']) {
      const m = meshNamed(name) as THREE.InstancedMesh;
      for (let i = 0; i < m.count; i++) {
        for (const c of footprint(m, i)) expect(Math.abs(track.spline.lateralOf(c.x, c.z)), `${name}#${i}`).toBeGreaterThan(W + 0.5);
      }
    }
  });

  it('Kiez : front bâti continu au sud de la ligne droite de l’East Side Gallery, dent creuse sur la cour', () => {
    const { zone, gap } = track.features.decor.kiez;
    expect(zone.x1 - zone.x0).toBeGreaterThan(180);
    const fronts: Array<{ x0: number; x1: number }> = [];
    for (const name of ['berlinAltbauA', 'berlinAltbauB']) {
      const m = meshNamed(name) as THREE.InstancedMesh;
      for (let i = 0; i < m.count; i++) {
        const cs = footprint(m, i);
        const zMin = Math.min(...cs.map((c) => c.z));
        const xMid = (Math.min(...cs.map((c) => c.x)) + Math.max(...cs.map((c) => c.x))) / 2;
        if (xMid < zone.x0 || xMid > zone.x1) continue;
        // façade sur rue du Kiez (oriels compris) : entre W + 7 et W + 11 du centre de la route (z = 200)
        if (zMin > 200 + W + 7 && zMin < 200 + W + 11) fronts.push({ x0: Math.min(...cs.map((c) => c.x)), x1: Math.max(...cs.map((c) => c.x)) });
      }
    }
    fronts.sort((a, b) => a.x0 - b.x0);
    expect(fronts.length).toBeGreaterThanOrEqual(8);
    let gaps = 0;
    for (let i = 1; i < fronts.length; i++) {
      const hole = fronts[i].x0 - fronts[i - 1].x1;
      if (hole > 2) {
        gaps++;
        // (emprises corniches comprises : ±1,5 m)
        expect(Math.abs(fronts[i - 1].x1 - gap[0])).toBeLessThan(1.5);
        expect(Math.abs(fronts[i].x0 - gap[1])).toBeLessThan(1.5);
      } else expect(hole).toBeGreaterThan(-1.5); // mitoyens, pas de chevauchement notable
    }
    expect(gaps).toBe(1);
  });

  it('Reichstag : coque de verre translucide séparée, Fernsehturm et restaurant tournant', () => {
    const dome = track.features.decor.dome;
    const mat = dome.material as THREE.Material;
    expect(mat.transparent).toBe(true);
    expect(mat.opacity).toBeLessThan(0.6);
    expect(mat.depthWrite).toBe(false);
    const box = new THREE.Box3().setFromObject(dome);
    expect(box.max.y - box.min.y).toBeGreaterThan(12);
    const resto = track.features.decor.resto;
    const r0 = resto.rotation.y;
    track.update(0.016, 3);
    expect(resto.rotation.y).not.toBe(r0);
    expect(resto.position.y).toBeGreaterThan(80);
  });

  it('budget : ≤ 25 maillages et < 150 k triangles, variante miroir comprise', () => {
    const entry = getTrackEntry('berlin');
    const mirror = entry?.create?.({ variant: 'mirror' });
    for (const [label, root] of [
      ['normal', track.root],
      ['miroir', mirror?.root],
    ] as const) {
      if (!root) throw new Error(`variante ${label} absente`);
      const { calls, triangles } = renderStats(root);
      // eslint-disable-next-line no-console
      console.log(`[berlin v2] ${label} : draw calls ${calls} · triangles ${triangles} · immeubles ${track.features.decor.stats.buildings}`);
      expect(calls).toBeLessThanOrEqual(25);
      expect(triangles).toBeLessThan(150_000);
    }
  });
});
