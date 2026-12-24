/**
 * Passe d'ombres : un InstancedMesh (arbres, rochers…) y est dessiné en entier dès que sa sphère englobante, souvent
 * grande comme le circuit, touche la zone d'ombre. Ici, on s'arrête au dernier exemplaire qui touche cette zone ; aucun :
 * pas d'appel du tout. Un exemplaire écarté est hors de la carte d'ombres : l'image est la même, au pixel près.
 */
import * as THREE from 'three';

const _vp = new THREE.Matrix4();
const _frustum = new THREE.Frustum();
const _m = new THREE.Matrix4();
const _ball = new THREE.Sphere();

/** Nombre d'exemplaires à dessiner pour n'en oublier aucun qui touche le volume de `camera` (0 = aucun). N'alloue rien. */
export function shadowCount(mesh: THREE.InstancedMesh, camera: THREE.Camera): number {
  const ball = mesh.geometry.boundingSphere;
  if (!ball) return mesh.count;
  _frustum.setFromProjectionMatrix(_vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
  let n = mesh.count;
  while (n > 0) {
    _m.fromArray(mesh.instanceMatrix.array, (n - 1) * 16).premultiply(mesh.matrixWorld);
    if (_frustum.intersectsSphere(_ball.copy(ball).applyMatrix4(_m))) break;
    n--;
  }
  return n;
}

/**
 * Branche ce tri sur les InstancedMesh de `root` qui projettent une ombre (idempotent, hors boucle). Ceux qui règlent
 * déjà leur passe d'ombres (foules, cortèges) sont laissés tels quels. Renvoie le nombre de maillages branchés.
 */
export function cullShadowInstances(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isInstancedMesh || !mesh.castShadow) return;
    if (mesh.onBeforeShadow !== THREE.Object3D.prototype.onBeforeShadow || mesh.onAfterShadow !== THREE.Object3D.prototype.onAfterShadow) return;
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    let all = 0;
    mesh.onBeforeShadow = (_r, _o, _camera, shadowCamera) => {
      all = mesh.count;
      mesh.count = shadowCount(mesh, shadowCamera);
    };
    mesh.onAfterShadow = () => {
      mesh.count = all;
    };
    n++;
  });
  return n;
}
