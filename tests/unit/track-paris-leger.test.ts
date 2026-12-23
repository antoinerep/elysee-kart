/** Paris allégé — gros maillages : la plage dessinée contient tout ce qui est visible, et la géométrie reste entière. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cullByRange } from '../../src/track/props/common/sectors';
import { parisAtlas } from '../../src/track/props/paris/atlas';

describe('Paris allégé', () => {
  it('cullByRange : aucun triangle visible écarté (deux caméras, miroir), moins de triangles, rien de perdu', () => {
    const plane = new THREE.PlaneGeometry(600, 600, 60, 60).rotateX(-Math.PI / 2);
    for (const sx of [1, -1]) {
      const mesh = new THREE.Mesh(plane.clone());
      mesh.scale.x = sx;
      mesh.updateMatrixWorld();
      const total = plane.index!.count;
      cullByRange(mesh);
      const pos = mesh.geometry.getAttribute('position');
      expect(pos.count).toBe(total);
      const f = new THREE.Frustum();
      const v = new THREE.Vector3();
      const range = mesh.geometry.drawRange;
      let drawn = 0;
      for (const [x, z, yaw] of [[-250, 0, -1], [100, 80, 2.2], [0, 0, 0.3], [280, -280, 4]]) {
        const cam = new THREE.PerspectiveCamera(65, 16 / 9, 0.1, 900);
        cam.position.set(x, 4, z);
        cam.rotation.y = yaw;
        cam.updateMatrixWorld();
        mesh.onBeforeRender(null as never, null as never, cam, null as never, null as never, null as never);
        f.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
        drawn += range.count;
        for (let i = 0; i < pos.count; i++)
          if (f.containsPoint(v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld))) {
            const inRange = i >= range.start && i < range.start + range.count;
            if (!inRange) throw new Error(`sommet visible ${i} hors de la plage ${range.start}+${range.count}`);
          }
        mesh.onAfterRender(null as never, null as never, cam, null as never, null as never, null as never);
        expect(range.count).toBe(Infinity);
      }
      expect(drawn / 4).toBeLessThan(total * 0.8);
    }
  });

  it('atlas commun : cellules disjointes, dans la texture', () => {
    const cells = ['haussA', 'haussB', 'haussC', 'colonnade', 'adChoco', 'adSavon', 'villageA', 'palais', 'roofZinc', 'pavilion', 'noble', 'arcade', 'roof', 'slate', 'clock', 'passage', 'agency', 'white'];
    const r = cells.map((c) => parisAtlas().uv(c));
    r.forEach((a, i) => {
      for (const u of a) expect(u >= 0 && u <= 1).toBe(true);
      r.forEach((b, j) => {
        if (j > i) expect(a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]).toBe(false);
      });
    });
  });
});
