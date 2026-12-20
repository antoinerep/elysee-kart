import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack as createLille } from '../../src/track/cities/lille';
import { createTrack as createLyon } from '../../src/track/cities/lyon';
import { createTrack as createMonistrol } from '../../src/track/cities/monistrol';
import { LILLE_DETAILS_NAME } from '../../src/track/props/lille/details';
import { LYON_DETAILS_NAME } from '../../src/track/props/lyon/details';
import { MONISTROL_DETAILS_NAME } from '../../src/track/props/monistrol/details';
import type { BuiltTrack } from '../../src/track/TrackBuilder';

/** Détails locaux (DESIGN.md §7) : budgets et placement hors chaussée. */
const CASES: Array<{ city: string; group: string; build: () => BuiltTrack }> = [
  { city: 'lille', group: LILLE_DETAILS_NAME, build: () => createLille() as BuiltTrack },
  { city: 'lyon', group: LYON_DETAILS_NAME, build: () => createLyon() },
  { city: 'monistrol', group: MONISTROL_DETAILS_NAME, build: () => createMonistrol() as BuiltTrack },
];

function stats(obj: THREE.Object3D): { draws: number; tris: number } {
  let draws = 0;
  let tris = 0;
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    draws++;
    const g = m.geometry;
    const n = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    tris += n * ((o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1);
  });
  return { draws, tris: Math.round(tris) };
}

/** Plus petit |latéral| de tous les sommets (instances comprises), en coordonnées monde. */
function minAbsLateral(track: BuiltTrack, group: THREE.Object3D): number {
  group.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  const mi = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  let min = Infinity;
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.getAttribute('position');
    const inst = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh) : null;
    const count = inst ? inst.count : 1;
    for (let k = 0; k < count; k++) {
      m.copy(mesh.matrixWorld);
      if (inst) {
        inst.getMatrixAt(k, mi);
        m.multiply(mi);
      }
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m);
        min = Math.min(min, Math.abs(track.spline.lateralOf(v.x, v.z)));
      }
    }
  });
  return min;
}

describe.each(CASES)('détails locaux — $city', ({ city, group: name, build }) => {
  const track = build();
  const group = track.root.getObjectByName(name);

  it('le circuit se construit avec son groupe de détails', () => {
    expect(group).toBeDefined();
    expect(group?.children.length).toBeGreaterThan(0);
    expect(() => track.update(1 / 60, 3)).not.toThrow();
  });

  it('budget : ≤ 4 draw calls et ≤ 25 k triangles', () => {
    const s = stats(group as THREE.Object3D);
    console.log(`[details:${city}] draw calls=${s.draws}, triangles=${s.tris}, L=${track.length.toFixed(1)} m`);
    expect(s.draws).toBeLessThanOrEqual(4);
    expect(s.tris).toBeLessThanOrEqual(25_000);
    expect(s.tris).toBeGreaterThan(1_000);
  });

  it('aucun sommet sur la chaussée (|latéral| > roadHalfWidth + 1)', () => {
    expect(minAbsLateral(track, group as THREE.Object3D)).toBeGreaterThan(track.roadHalfWidth + 1);
  });

  it('géométries avec attribut color (matériaux à vertex colors)', () => {
    group?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      expect(m.geometry.getAttribute('color')).toBeDefined();
    });
  });
});

describe('lumignons de Lyon', () => {
  it('scintillent via update (couleur par instance)', () => {
    const track = createLyon();
    const flames = track.root.getObjectByName('lyon:details:flames') as THREE.InstancedMesh;
    expect(flames.count).toBeGreaterThan(100);
    track.update(0.05, 1);
    const a = Array.from((flames.instanceColor as THREE.InstancedBufferAttribute).array.slice(0, 6));
    track.update(0.05, 1.37);
    const b = Array.from((flames.instanceColor as THREE.InstancedBufferAttribute).array.slice(0, 6));
    expect(a).not.toEqual(b);
  });
});
