/**
 * Les Marches du pouvoir — pigeons en vol autour du fauteuil du dôme : seule chose qui bouge dans le décor, très au-dessus
 * de la route. Figés en mouvement réduit ; retirés par le mode Fluide (`pigeons`).
 */
import * as THREE from 'three';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import type { BuiltTrack } from '../../TrackBuilder';
import { Kit, PA } from './kit';
import { DOME_TOP, PALACE } from './palace';

const COUNT = 14;

export function buildFlock(track: BuiltTrack): THREE.InstancedMesh {
  const k = new Kit();
  k.ball(0, 0, 0, 0.3, 0.26, 0.7, PA.pigeon);
  k.ball(0, 0.12, 0.7, 0.2, 0.2, 0.24, PA.pigeonDark);
  const c = new THREE.Color(0xaab2c8);
  const up = new THREE.Vector3(0, 1, 0);
  for (const s of [-1, 1])
    for (const f of [up, up.clone().negate()]) k.batch.tri(new THREE.Vector3(0, 0.1, 0.35), new THREE.Vector3(0, 0.1, -0.4), new THREE.Vector3(s * 1.7, 0.75, -0.25), c, f);
  const mesh = new THREE.InstancedMesh(k.batch.build(), track.materials.structure, COUNT);
  mesh.name = 'marches:pigeons';
  mesh.frustumCulled = false;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  let clock = 0;
  let checkIn = 0;
  let still = false;
  const pose = (): void => {
    for (let i = 0; i < COUNT; i++) {
      const lap = i * 2.4 + clock * (0.2 + (i % 3) * 0.025);
      const r = 19 + (i % 5) * 4;
      p.set(PALACE.x - 13 + Math.cos(lap) * r, PALACE.y + DOME_TOP + 2 + (i % 4) * 4 + Math.sin(lap * 2 + i) * 1.5, PALACE.z + Math.sin(lap) * r);
      q.setFromEuler(e.set(0, -lap, 0.3));
      const beat = 0.7 + 0.5 * Math.sin(clock * 7 + i * 1.7);
      mesh.setMatrixAt(i, m.compose(p, q, s.set(1.5, 1.5 * beat, 1.5)));
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  pose();
  track.addUpdater((dt) => {
    checkIn -= dt;
    if (checkIn <= 0) {
      checkIn = 1;
      still = reducedMotionActive();
    }
    if (still) return;
    clock += dt;
    pose();
  });
  return mesh;
}
