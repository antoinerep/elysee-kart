import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cullShadowInstances, shadowCount } from '../../src/render/ShadowCull';
import { SHADOW_HALF, focusShadow } from '../../src/render/shadowFocus';

/** Soleil du jeu, zone d'ombre centrée sur `at`. */
function sunAt(at: THREE.Vector3): THREE.Camera {
  const sun = new THREE.DirectionalLight();
  const c = sun.shadow.camera;
  c.left = c.bottom = -SHADOW_HALF;
  c.right = c.top = SHADOW_HALF;
  c.near = 1;
  c.far = 140;
  c.updateProjectionMatrix();
  focusShadow(sun, at, null);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  sun.shadow.updateMatrices(sun);
  return c;
}

function trees(xs: number[]): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 6, 2), new THREE.MeshBasicMaterial(), xs.length);
  xs.forEach((x, i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 3, 0)));
  mesh.geometry.computeBoundingSphere();
  mesh.castShadow = true;
  mesh.updateMatrixWorld();
  return mesh;
}

const shadowPass = (m: THREE.InstancedMesh, cam: THREE.Camera): number => {
  const args = [null, m, cam, cam, m.geometry, m.material, null] as unknown as Parameters<THREE.Object3D['onBeforeShadow']>;
  m.onBeforeShadow(...args);
  const drawn = m.count;
  m.onAfterShadow(...args);
  return drawn;
};

describe('ShadowCull', () => {
  const cam = sunAt(new THREE.Vector3());

  it("s'arrête au dernier exemplaire de la zone, 0 si aucun n'y est", () => {
    expect(shadowCount(trees([500, 0, 10, 300, -400]), cam)).toBe(3);
    expect(shadowCount(trees([500, 300, -400]), cam)).toBe(0);
    expect(shadowCount(trees([500, 300, 0]), cam)).toBe(3);
  });

  it("garde un arbre au bord dont l'ombre entre dans la zone", () => {
    // le côté de la zone est à 28 m dans le plan de la lumière : un arbre à cheval sur le bord compte
    let edge = 0;
    while (edge < 100 && shadowCount(trees([edge]), cam) === 1) edge += 0.5;
    expect(edge).toBeGreaterThan(SHADOW_HALF);
    expect(edge).toBeLessThan(60);
  });

  it('suit un exemplaire déplacé et la position du maillage', () => {
    const m = trees([500]);
    m.setMatrixAt(0, new THREE.Matrix4());
    expect(shadowCount(m, cam)).toBe(1);
    m.position.x = 500;
    m.updateMatrixWorld();
    expect(shadowCount(m, cam)).toBe(0);
  });

  it('rend le nombre d’origine après la passe, ne se branche qu’une fois, respecte les réglages existants', () => {
    const root = new THREE.Group();
    const far = trees([400, 500]);
    const own = trees([400]);
    const hook = (): void => {};
    own.onBeforeShadow = hook;
    const none = trees([400]);
    none.castShadow = false;
    root.add(far, own, none);
    expect(cullShadowInstances(root)).toBe(1);
    expect(cullShadowInstances(root)).toBe(0);
    expect(own.onBeforeShadow).toBe(hook);
    expect(shadowPass(far, cam)).toBe(0);
    expect(far.count).toBe(2);
    far.count = 1; // nombre changé par le jeu entre deux images
    shadowPass(far, cam);
    expect(far.count).toBe(1);
  });
});
