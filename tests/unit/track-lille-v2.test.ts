/**
 * Lille v2 — retouches visuelles : bâti flamand fusionné par quartier, petit centre de la Grand-Place,
 * Beffroi Art déco, ciel du Nord. Vérifie les budgets (variante miroir comprise) et que le décor ne
 * touche pas la piste.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LILLE_HOUSE_STATS, createTrack } from '../../src/track/cities/lille';
import { facadeOutline, gableHalf } from '../../src/track/props/lille/facade';
import { mirrorTrack } from '../../src/track/variants/mirror';
import type { BuiltTrack } from '../../src/track/TrackBuilder';
import type { TrackData } from '../../src/core/types';

const track = createTrack() as BuiltTrack;
const styles = { ...LILLE_HOUSE_STATS.styles };

function budget(t: TrackData): { meshes: number; tris: number } {
  let meshes = 0;
  let tris = 0;
  t.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    meshes++;
    if (m.name.endsWith(':suite')) return; // seconde plage d'un maillage déjà compté (cullByRange)
    const g = m.geometry;
    const per = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    tris += per * ((o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1);
  });
  return { meshes, tris };
}

const byName = (name: string): THREE.Mesh | undefined => track.root.getObjectByName(name) as THREE.Mesh | undefined;

describe('Lille v2 — rendu', () => {
  it('bâti : un seul maillage fusionné, les 4 quartiers représentés', () => {
    const houses = byName('houses');
    expect(houses).toBeDefined();
    expect((houses as unknown as THREE.InstancedMesh).isInstancedMesh).toBeFalsy();
    expect(houses!.castShadow).toBe(true);
    for (const n of ['housesBody', 'housesRoof', 'housesTrim']) expect(byName(n)).toBeUndefined();
    console.log('[lille-v2] maisons par quartier', JSON.stringify(styles));
    expect(styles.grandplace).toBeGreaterThan(20);
    expect(styles.rang).toBeGreaterThan(6);
    expect(styles.vieux).toBeGreaterThan(30);
    expect(styles.brique).toBeGreaterThan(10);
  });

  it('bâti : aucun sommet de maison sur la piste (|latéral| ≥ W + 0,7 − auvents)', () => {
    const g = byName('houses')!.geometry;
    const pos = g.getAttribute('position');
    const sp = track.spline;
    let minLat = Infinity;
    for (let i = 0; i < pos.count; i += 3) {
      const lat = Math.abs(sp.lateralOf(pos.getX(i), pos.getZ(i)));
      minLat = Math.min(minLat, lat);
    }
    // stores bannes : saillie ≤ 1 m depuis la façade (W + 1,2) → au-dessus du mur bas, jamais sur la chaussée
    expect(minLat).toBeGreaterThan(track.wallHalfWidth - 0.1);
  });

  it('profils de pignons : contours simples et fermés, sommet au faîte', () => {
    for (const kind of ['stepped', 'volute', 'pediment'] as const) {
      const o = facadeOutline(kind, 6, -1, 12, 4.5);
      expect(o.length).toBeGreaterThanOrEqual(kind === 'pediment' ? 7 : 9);
      expect(Math.max(...o.map((p) => p[1]))).toBeCloseTo(16.5, 6);
      const tris = THREE.ShapeUtils.triangulateShape(o.map(([x, y]) => new THREE.Vector2(x, y)), []);
      expect(tris.length).toBe(o.length - 2);
    }
    // redents : 4 gradins → 8 points par demi-profil (épaule incluse)
    expect(gableHalf('stepped', 6, 12, 4, 4).length).toBe(8);
  });

  it('petit centre, beffroi et ciel : présents, nuages sans ombre', () => {
    const props = byName('structures')!; // le décor fixe est réuni avec les murs
    const box = new THREE.Box3().setFromBufferAttribute(props.geometry.getAttribute('position') as THREE.BufferAttribute);
    // le beffroi (≈ 104 m) est le point culminant
    expect(box.max.y).toBeGreaterThan(100);
    expect(box.max.y).toBeLessThan(110);
    const clouds = byName('lille:clouds')!;
    expect(clouds).toBeDefined();
    expect(clouds.castShadow).toBe(false);
    const env = track.environment!;
    expect(env.light).toBeDefined();
    expect(env.fogFar).toBeGreaterThan(env.fogNear);
  });

  // 170 k et non 150 k depuis la ville continue : le temps de rendu, lui, reste à moins de 10 % de l'ancien décor
  it('budgets : ≤ 20 maillages et < 170 k triangles (normal et miroir)', () => {
    const a = budget(track);
    const b = budget(mirrorTrack(createTrack()));
    console.log(`[lille-v2] L=${track.length.toFixed(1)} m — normal ${a.meshes} maillages / ${Math.round(a.tris)} tri ; miroir ${b.meshes} / ${Math.round(b.tris)}`);
    for (const r of [a, b]) {
      expect(r.meshes).toBeLessThanOrEqual(20);
      expect(r.tris).toBeLessThan(170000);
    }
  });
});
