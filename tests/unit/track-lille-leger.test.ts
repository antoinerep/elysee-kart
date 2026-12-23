/** Lille allégé — plages en deux morceaux, géométries compactées, étals par distance : rien de visible ne manque. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack } from '../../src/track/cities/lille';
import { compactMesh } from '../../src/track/props/common/compact';
import { cullByRange } from '../../src/track/props/common/sectors';
import { mirrorTrack } from '../../src/track/variants/mirror';

const NO = null as never;
const bytes = (root: THREE.Object3D): number => {
  const seen = new Set<unknown>();
  let n = 0;
  const add = (a: { array: ArrayLike<number> & { byteLength?: number } } | null): void => {
    if (!a || seen.has(a.array)) return;
    seen.add(a.array);
    n += a.array.byteLength ?? 0;
  };
  root.traverse((o) => {
    const m = o as THREE.InstancedMesh;
    if (!m.isMesh) return;
    for (const a of Object.values(m.geometry.attributes)) add(a as THREE.BufferAttribute);
    add(m.geometry.index);
    if (m.isInstancedMesh) {
      add(m.instanceMatrix);
      add(m.instanceColor);
    }
  });
  return n / 1e6;
};

describe('Lille allégé', { timeout: 120000 }, () => {
  it('compactMesh : mêmes triangles, mêmes couleurs, deux à trois fois moins d’octets', () => {
    const geo = new THREE.BoxGeometry(2, 3, 4, 3, 3, 3).toNonIndexed();
    geo.deleteAttribute('uv');
    const pos = geo.getAttribute('position');
    const col = new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3), 3);
    for (let i = 0; i < pos.count; i++) col.setXYZ(i, Math.floor(i / 6) % 2 ? 0.8 : 0.0123, 0.4, 1);
    geo.setAttribute('color', col);
    const nor = geo.getAttribute('normal');
    const mesh = new THREE.Mesh(geo);
    const twin = new THREE.Mesh(geo);
    compactMesh(mesh, twin);
    const g = mesh.geometry;
    expect(twin.geometry).toBe(g);
    const at = g.index!;
    expect(at.count).toBe(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const j = at.getX(i);
      for (const [a, b, eps] of [[pos, g.getAttribute('position'), 0], [nor, g.getAttribute('normal'), 0.005], [col, g.getAttribute('color'), 0.002]] as const)
        for (const k of ['getX', 'getY', 'getZ'] as const) expect(Math.abs(a[k](i) - b[k](j))).toBeLessThanOrEqual(eps + 1e-9);
    }
    expect(bytes(mesh)).toBeLessThan((pos.count * 36) / 1e6 / 2);
  });

  it('cullByRange en deux plages : aucun triangle visible écarté, moins qu’en une seule', () => {
    const plane = new THREE.PlaneGeometry(600, 600, 90, 90).rotateX(-Math.PI / 2);
    const root = new THREE.Group();
    const one = new THREE.Mesh(plane.clone());
    const two = new THREE.Mesh(plane.clone());
    root.add(one, two);
    root.updateMatrixWorld();
    cullByRange(one, 28);
    const pair = cullByRange(two, 28, true);
    expect(pair.length).toBe(2);
    const total = { one: 0, two: 0 };
    const f = new THREE.Frustum();
    const v = new THREE.Vector3();
    for (const [x, z, yaw] of [[-250, 0, -1], [100, 80, 2.2], [0, 0, 0.3], [10, -5, 1.6], [280, -280, 4]]) {
      const cam = new THREE.PerspectiveCamera(65, 16 / 9, 0.1, 900);
      cam.position.set(x, 4, z);
      cam.rotation.y = yaw;
      cam.updateMatrixWorld();
      f.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      one.onBeforeRender(NO, NO, cam, NO, NO, NO);
      total.one += one.geometry.drawRange.count;
      const spans = pair.map((m) => {
        m.onBeforeRender(NO, NO, cam, NO, NO, NO);
        const { start, count } = m.geometry.drawRange;
        m.onAfterRender(NO, NO, cam, NO, NO, NO);
        expect(m.geometry.drawRange.count).toBe(Infinity);
        total.two += Math.max(0, count);
        return [start, start + count];
      });
      if (spans[1][1] > spans[1][0]) expect(spans[1][0]).toBeGreaterThan(spans[0][1]); // jamais deux fois le même triangle
      const pos = two.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++)
        if (f.containsPoint(v.fromBufferAttribute(pos, i)) && !spans.some(([a, b]) => i >= a && i < b)) throw new Error(`sommet visible ${i} hors des plages`);
    }
    expect(total.two).toBeLessThan(total.one * 0.9);
  });

  it('géométrie : 20 Mo au plus en braderie, 9 Mo en temps normal', () => {
    expect(bytes(createTrack({ variant: 'braderie' }).root)).toBeLessThan(20);
    expect(bytes(createTrack().root)).toBeLessThan(9);
  });

  it('étals, coquilles et chineurs : tout de près, moins au loin, rien au-delà ; pareil en miroir', () => {
    for (const mirrored of [false, true]) {
      const base = createTrack({ variant: 'braderie' });
      const root = mirrored ? mirrorTrack(base).root : base.root;
      root.updateMatrixWorld(true);
      for (const kind of ['etals', 'coquilles', 'chineurs']) {
        const m = root.getObjectByName(`lille:braderie:${kind}:7`) as THREE.InstancedMesh;
        const ball = m.isInstancedMesh ? m.boundingSphere! : m.geometry.boundingSphere!;
        const full = m.isInstancedMesh ? m.count : m.geometry.index!.count;
        const drawn = (d: number): number => {
          const cam = new THREE.PerspectiveCamera();
          cam.position.set((mirrored ? -1 : 1) * ball.center.x, 3, ball.center.z + d);
          cam.updateMatrixWorld();
          m.onBeforeRender({ shadowMap: { enabled: true } } as never, NO, cam, NO, NO, NO);
          return m.isInstancedMesh ? m.count : m.geometry.drawRange.count;
        };
        expect(drawn(0), kind).toBe(full);
        const mid = drawn(ball.radius + 60);
        expect(mid, kind).toBeGreaterThan(0);
        expect(mid, kind).toBeLessThan(full * 0.75);
        if (kind !== 'chineurs') expect(drawn(400), kind).toBeLessThanOrEqual(0); // chineurs : THREE.LOD
        expect(drawn(0), kind).toBe(full);
      }
    }
  });
});
