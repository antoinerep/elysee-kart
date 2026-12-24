/** Villes allégées (lightenMeshes) — géométrie bornée, et rien de visible hors des plages dessinées, monuments compris. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { TrackVariantId } from '../../src/core/types';
import { getTrackEntry } from '../../src/track/registry';

const NO = null as never;
/** Ville, variante, plafond de géométrie (Mo) : environ 15 % au-dessus de la mesure, moitié moins qu'avant l'allègement. */
const CITIES: ReadonlyArray<readonly [string, TrackVariantId, number]> = [
  ['lyon', 'normal', 8.7], ['lyon', 'night', 12.7], ['hambourg', 'mirror', 7.5], ['hambourg', 'hafenfest', 9.3], ['berlin', 'normal', 7.5], ['marseille', 'normal', 9],
  ['bruxelles', 'normal', 8], ['londres', 'mirror', 7.6], ['rome', 'normal', 8.1], ['venise', 'normal', 8.1], ['monistrol', 'normal', 8.7],
];

function megabytes(root: THREE.Object3D): number {
  const seen = new Set<ArrayBufferLike>();
  root.traverse((o) => {
    const m = o as THREE.InstancedMesh;
    if (!m.isMesh && !(o as THREE.Points).isPoints) return;
    for (const a of [...Object.values(m.geometry.attributes), m.geometry.index, m.instanceMatrix, m.instanceColor]) if (a) seen.add(a.array.buffer);
  });
  return [...seen].reduce((n, b) => n + b.byteLength, 0) / 1e6;
}

describe('villes allégées', { timeout: 120000 }, () => {
  it.each(CITIES)('%s (%s) : géométrie ≤ %s Mo, aucun sommet visible écarté, moins de triangles', (id, variant, max) => {
    const track = getTrackEntry(id)!.create!({ variant });
    const { root } = track;
    expect(megabytes(root)).toBeLessThan(max);
    root.updateMatrixWorld(true);
    const groups = new Map<THREE.BufferGeometry, THREE.Mesh[]>();
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !(o as THREE.InstancedMesh).isInstancedMesh && Object.hasOwn(m, 'onBeforeShadow')) groups.set(m.geometry, [...(groups.get(m.geometry) ?? []), m]);
    });
    expect(groups.size).toBeGreaterThan(4);
    const f = new THREE.Frustum();
    const v = new THREE.Vector3();
    const cam = new THREE.PerspectiveCamera(68, 16 / 9, 0.1, 1500);
    let drawn = 0;
    let full = 0;
    for (let i = 0; i < 6; i++) {
      const at = track.centerline.getPointAt(i / 6);
      const to = track.centerline.getPointAt((i / 6 + 0.02) % 1);
      cam.position.copy(at).setY(at.y + 4);
      cam.lookAt(to.x, to.y + 3 + (i % 3) * 6, to.z);
      cam.updateMatrixWorld();
      f.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      for (const [geo, meshes] of groups) {
        const spans = meshes.map((m) => {
          m.onBeforeRender(NO, NO, cam, NO, NO, NO);
          const { start, count } = geo.drawRange;
          m.onAfterRender(NO, NO, cam, NO, NO, NO);
          return [start, start + Math.max(0, count)];
        });
        const index = geo.index!;
        const pos = geo.getAttribute('position');
        for (const [a, b] of spans) drawn += b - a;
        full += index.count;
        let missing = 0;
        for (let k = 0; k < index.count; k++) {
          if (spans.some(([a, b]) => k >= a && k < b)) continue;
          if (f.containsPoint(v.fromBufferAttribute(pos, index.getX(k)).applyMatrix4(meshes[0].matrixWorld))) missing++;
        }
        expect(missing, meshes[0].name).toBe(0);
      }
    }
    expect(drawn).toBeLessThan(full * 0.6);
  });
});
