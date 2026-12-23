/**
 * Hafengeburtstag — le ballet des remorqueurs (Schlepperballett) : cinq remorqueurs tournent en ronde devant la ligne de
 * départ, pivotent et se balancent ensemble, trois jets d'eau chacun. Positions : fonction pure du temps de course.
 * Deux draw calls : remorqueurs (instanciés) et gouttes (points placés dans le vertex shader).
 */
import * as THREE from 'three';
import { mulberry32 } from '../../TrackBuilder';
import { PropKit } from '../londres/kit';
import { dressLine } from './hafenfestShips';

/** Ronde : centre, demi-axes (m), période du tour, du balancement et du roulis (s). */
export const BALLETT = { x: 61, z: -73.5, rx: 19.5, rz: 12, lap: 44, swing: 9, roll: 4.4, count: 5, scale: 0.92, jets: 3 } as const;
/** Jets : vitesse (m/s), gravité adoucie, durée de vol (s), buse (repère du remorqueur). */
const JET = { v: 14.5, g: 7.6, life: 3.4, y: 6.4, z: 2.2 } as const;
const DROPS = 84;
const TAU = Math.PI * 2;

export interface TugPose {
  x: number;
  z: number;
  yaw: number;
  roll: number;
  bob: number;
}

/** Pose du remorqueur `i` au temps `t`. `calm` : 1, ou moins si les mouvements sont réduits. */
export function tugPose(i: number, t: number, calm: number, out: TugPose): TugPose {
  const a = (i / BALLETT.count) * TAU + (t / BALLETT.lap) * TAU;
  const beat = (t / BALLETT.swing) * TAU;
  out.x = BALLETT.x + Math.cos(a) * BALLETT.rx;
  out.z = BALLETT.z + Math.sin(a) * BALLETT.rz;
  // cap tangent à la ronde, plus un pivotement commun
  out.yaw = Math.atan2(-Math.sin(a) * BALLETT.rx, Math.cos(a) * BALLETT.rz) + 0.42 * Math.sin(beat) * calm;
  out.roll = 0.13 * Math.sin((t / BALLETT.roll) * TAU) * calm;
  out.bob = 0.22 * Math.sin((t / BALLETT.roll) * TAU + i * 1.2) * calm;
  return out;
}

/** Remorqueur jouet : coque ronde, défenses, passerelle vitrée, cheminée à bandes, canons à eau, fanions. */
function tugGeometry(): THREE.BufferGeometry {
  const k = new PropKit();
  const m = new THREE.Matrix4();
  const NAVY = 0x1d3a5f;
  const WHITE = 0xf7f6f0;
  k.box(0, -0.7, -0.6, 5.6, 2.5, 12, NAVY, 0, m);
  k.prim('cyl8', 0, 0.55, 5.4, 2.8, 2.5, 3.2, NAVY, Math.PI / 8, m);
  k.prim('cyl8', 0, 0.55, -6.6, 2.8, 2.5, 1.8, NAVY, Math.PI / 8, m);
  k.box(0, 1.6, -0.6, 5.8, 0.4, 12.1, 0xd8343a, 0, m);
  k.prim('cyl8', 0, 1.8, 5.4, 2.9, 0.4, 3.3, 0xd8343a, Math.PI / 8, m);
  for (const s of [-1, 1]) for (const z of [-5, -2, 1, 4]) k.prim('cyl6', s * 2.9, 0.9, z, 0.62, 0.32, 0.62, 0x22282e, 0, m, 0, Math.PI / 2);
  k.box(0, 2, 0.9, 3.9, 2.1, 6.4, WHITE, 0, m);
  k.box(0, 4.1, 2, 3.2, 2, 3.2, 0xf6b83a, 0, m);
  k.box(0, 4.7, 2, 3.28, 1, 3.28, 0x34434f, 0, m);
  k.box(0, 6.1, 2, 3.7, 0.25, 3.7, WHITE, 0, m);
  k.cyl(0, 4.1, -1.2, 0.85, 2.7, 0xd8343a, m, 6);
  k.cyl(0, 5.3, -1.2, 0.89, 0.6, WHITE, m, 6);
  k.cyl(0, 6.6, -1.2, 0.9, 0.4, 0x22282e, m, 6);
  for (const x of [-1.1, 0, 1.1]) k.prim('cyl6', x, 6.5, 2.4, 0.2, 1.1, 0.2, 0xd8343a, 0, m, 0.7);
  k.box(0, 6.3, 0.8, 0.14, 3.6, 0.14, 0x22282e, 0, m);
  k.cyl(0, 2, -5, 0.5, 0.9, 0x5a6066, m, 6);
  const n = dressLine(k, m, [0, 2.4, 8], [0, 9.8, 0.8], 0.75, 0.2);
  dressLine(k, m, [0, 9.8, 0.8], [0, 2.4, -7.8], 0.75, 0.3, n);
  return k.build();
}

const JET_VERTEX = /* glsl */ `
uniform float uT;
uniform float uPx;
uniform vec4 uTug[ ${BALLETT.count} ];
attribute vec4 aJet; // remorqueur, azimut, élévation, phase
varying float vA;
varying float vK;
#include <fog_pars_vertex>
void main() {
  vec4 tug = uTug[ int( aJet.x + 0.5 ) ];
  float u = fract( uT / ${JET.life.toFixed(2)} + aJet.w );
  float a = u * ${JET.life.toFixed(2)};
  float yaw = tug.z + aJet.y;
  float el = aJet.z + tug.w * 0.8;
  vec3 dir = vec3( sin( yaw ) * cos( el ), sin( el ), cos( yaw ) * cos( el ) );
  vec3 p = vec3( tug.x + sin( tug.z ) * ${(JET.z * BALLETT.scale).toFixed(2)}, ${(JET.y * BALLETT.scale - 1.2).toFixed(2)}, tug.y + cos( tug.z ) * ${(JET.z * BALLETT.scale).toFixed(2)} );
  p += dir * ${JET.v.toFixed(2)} * a;
  p.y -= ${(JET.g / 2).toFixed(2)} * a * a;
  p += position * ( 0.12 + a * 0.62 );
  p.y = max( p.y, - 1.1 );
  vec4 mvPosition = viewMatrix * modelMatrix * vec4( p, 1.0 );
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = min( 90.0, uPx * ( 0.55 + a * 0.6 ) / max( 1.0, - mvPosition.z ) );
  vA = smoothstep( 0.0, 0.04, u ) * ( 1.0 - smoothstep( 0.55, 1.0, u ) * 0.75 );
  vK = u;
  #include <fog_vertex>
}`;
const JET_FRAGMENT = /* glsl */ `
varying float vA;
varying float vK;
#include <common>
#include <fog_pars_fragment>
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float d = dot( q, q ) * 4.0;
  if ( d > 1.0 ) discard;
  vec3 c = mix( vec3( 0.80, 0.92, 0.98 ), vec3( 1.0, 0.99, 0.95 ), smoothstep( 0.35, - 0.3, q.y + q.x * 0.5 ) );
  gl_FragColor = vec4( c, vA * ( 0.8 - 0.3 * vK ) * ( 1.0 - d * d ) );
  #include <fog_fragment>
}`;

export interface Ballett {
  tugs: THREE.InstancedMesh;
  jets: THREE.Points;
  update(raceTime: number, calm: number): void;
}

const _size = new THREE.Vector4();
/** Règle la taille des points sur la hauteur du viewport courant (écran partagé compris). */
export function pointScale(uniform: { value: number }, renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
  renderer.getCurrentViewport(_size);
  uniform.value = _size.w * 0.5 * camera.projectionMatrix.elements[5];
}

export function buildBallett(material: THREE.Material, waterY: number): Ballett {
  const N = BALLETT.count;
  const tugs = new THREE.InstancedMesh(tugGeometry(), material, N);
  tugs.name = 'hafenfest:schlepper';
  tugs.castShadow = false;
  tugs.receiveShadow = false;
  tugs.geometry.computeBoundingSphere();
  tugs.boundingSphere = new THREE.Sphere(new THREE.Vector3(BALLETT.x, 3, BALLETT.z), BALLETT.rx + 12);

  const rand = mulberry32(836);
  const n = N * BALLETT.jets * DROPS;
  const pos = new Float32Array(n * 3);
  const jet = new Float32Array(n * 4);
  // entrelacé : le début du lot est un jet complet, moins dense (qualité basse)
  for (let i = 0; i < n; i++) {
    const d = Math.floor(i / (N * BALLETT.jets));
    const j = i % (N * BALLETT.jets);
    const side = (j % BALLETT.jets) - 1;
    pos.set([(rand() - 0.5) * 2, (rand() - 0.5) * 2, (rand() - 0.5) * 2], i * 3);
    jet.set([Math.floor(j / BALLETT.jets), side * 0.85 + (rand() - 0.5) * 0.05, side ? 1.08 : 1.24, (d * 0.618034 + rand() * 0.01) % 1], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aJet', new THREE.BufferAttribute(jet, 4));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(BALLETT.x, 8, BALLETT.z), BALLETT.rx + 22);
  const uT = { value: 0 };
  const uPx = { value: 600 };
  const uTug = { value: Array.from({ length: N }, () => new THREE.Vector4()) };
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT, uPx, uTug },
    vertexShader: JET_VERTEX,
    fragmentShader: JET_FRAGMENT,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  mat.name = 'hafenfest:wasser';
  const jets = new THREE.Points(g, mat);
  jets.name = 'hafenfest:fontaenen';
  jets.onBeforeRender = (renderer, _s, camera) => {
    pointScale(uPx, renderer, camera);
    g.setDrawRange(0, renderer.shadowMap.enabled ? n : n >> 1);
    mat.uniformsNeedUpdate = true;
  };

  const o = new THREE.Object3D();
  o.rotation.order = 'YXZ';
  o.scale.setScalar(BALLETT.scale);
  const pose: TugPose = { x: 0, z: 0, yaw: 0, roll: 0, bob: 0 };
  const update = (t: number, calm: number): void => {
    uT.value = t;
    for (let i = 0; i < N; i++) {
      tugPose(i, t, calm, pose);
      o.position.set(pose.x, waterY + pose.bob, pose.z);
      o.rotation.set(pose.roll * 0.3, pose.yaw, pose.roll);
      o.updateMatrix();
      tugs.setMatrixAt(i, o.matrix);
      uTug.value[i].set(pose.x, pose.z, pose.yaw, pose.roll);
    }
    tugs.instanceMatrix.needsUpdate = true;
  };
  update(0, 1);
  return { tugs, jets, update };
}
