/**
 * Monistrol, « La burle » — neige en mouvement, tout calculé dans les vertex shaders : poudrerie autour de la caméra, traînées
 * au ras du sol qui annoncent la rafale, fumées de cheminée couchées, nuages soulevés par les congères traversées.
 */
import * as THREE from 'three';
import * as T from '../../../physics/tuning';
import { mulberry32, type BuiltTrack } from '../../TrackBuilder';
import type { RoadHeaps } from '../lille/braderieMoules';
import { BURLE_HEADING, BURLE_OPEN } from './burleWind';
import { WALL_HALF_WIDTH } from './layout';

/** Horloge et vent partagés : dérive cumulée (x, z), temps, force visible (0..1). */
export interface FxState {
  readonly drift: THREE.Vector3;
  readonly blow: { value: number };
  readonly time: { value: number };
}

const patch = (mat: THREE.Material, key: string, uniforms: Record<string, THREE.IUniform>, head: string, place: string, frag?: string): void => {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    const names = Object.entries(uniforms).map(([k, u]) => `uniform ${u.value instanceof THREE.Vector3 ? 'vec3' : 'float'} ${k};`).join('\n');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${names}\n${head}`).replace('#include <project_vertex>', place);
    if (frag) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;\nvarying float vA;').replace('#include <color_fragment>', `#include <color_fragment>\n${frag}`);
  };
  mat.customProgramCacheKey = () => `monistrol-burle-${key}`;
};

/** Part de la vue perdue au plus fort d'une rafale, et distance toujours visible (m). */
const FOG_GUST = 0.4;
const FOG_FLOOR = 240;

/** Flocons étirés par le vent, repliés dans une boîte autour de la caméra ; jamais devant l'objectif. Peu nombreux par temps calme. */
export function buildFlakes(fx: FxState, calm: boolean): THREE.InstancedMesh {
  const count = calm ? 160 : 420;
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  patch(mat, 'poudrerie', { uDrift: { value: fx.drift }, uBlow: fx.blow }, '', /* glsl */ `
    vec3 seed = instanceMatrix[3].xyz;
    vec3 box = vec3(44.0, 9.0, 44.0);
    float r = fract(seed.x * 0.37 + seed.z * 0.71);
    vec3 wp = seed + vec3(uDrift.x, -uDrift.y * (0.6 + 0.5 * r) + 0.5 * sin(uDrift.y * 2.0 + seed.x), uDrift.z) * vec3(0.8 + 0.4 * r, 1.0, 0.8 + 0.4 * r);
    vec3 origin = cameraPosition - box * vec3(0.5, 0.45, 0.5);
    wp = origin + mod(wp - origin, box);
    vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
    vec2 dir = normalize((viewMatrix * vec4(${Math.sin(BURLE_HEADING).toFixed(3)}, -0.12, ${Math.cos(BURLE_HEADING).toFixed(3)}, 0.0)).xy + vec2(0.001));
    float on = step(r, 0.35 + 0.65 * uBlow) * smoothstep(5.0, 9.0, -mvPosition.z) * (0.7 + 0.5 * fract(r * 7.0));
    vec2 q = transformed.xy * vec2(1.0 + 3.5 * uBlow, 1.0) * on;
    mvPosition.xy += dir * q.x + vec2(-dir.y, dir.x) * q.y;
    gl_Position = projectionMatrix * mvPosition;`);
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.09), mat, count);
  mesh.name = 'monistrol:burle:poudrerie';
  mesh.frustumCulled = false;
  const rnd = mulberry32(1709);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, m.makeTranslation(rnd() * 44, rnd() * 9, rnd() * 44));
  const few = Math.ceil(count * 0.4);
  // Rafale : le lointain blanchit un peu (jamais en deçà de FOG_FLOOR). La valeur de base est relue dès que le jeu la change.
  let base = 0;
  let ours = -1;
  mesh.onBeforeRender = (renderer, scene) => {
    mesh.count = renderer.shadowMap.enabled ? count : few;
    const fog = scene.fog;
    if (!(fog instanceof THREE.Fog)) return;
    if (fog.far !== ours) base = fog.far;
    fog.far = ours = Math.max(Math.min(base, FOG_FLOOR), base * (1 - FOG_GUST * fx.blow.value));
  };
  return mesh;
}

/** Longueur parcourue par une traînée (m) et marge au-dessus du sol. */
const RUN = 13;

/** Traînées de neige au ras de la route, visibles dès l'annonce, dans le sens du vent. */
export function buildStreaks(track: BuiltTrack, height: (x: number, z: number) => number, fx: FxState): THREE.Mesh {
  const sp = track.spline;
  const rnd = mulberry32(3301);
  const dir = new THREE.Vector3(Math.sin(BURLE_HEADING), 0, Math.cos(BURLE_HEADING));
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const pos: number[] = [];
  const quad: number[] = [];
  const run: number[] = [];
  const ground = (x: number, z: number): number => {
    const h = height(x, z);
    return Math.abs(sp.lateralOf(x, z)) < WALL_HALF_WIDTH + 0.5 ? (track.sampleGround(x, z)?.height ?? h) : h;
  };
  for (const [a, b] of BURLE_OPEN)
    for (let s = a + 6; s < b - 6; s += 1.7) {
      sp.frameAt(s, p, t, r);
      const lat = (rnd() * 2 - 1) * (WALL_HALF_WIDTH - 1);
      const [x, z] = [p.x + r.x * lat, p.z + r.z * lat];
      const [x0, z0] = [x - dir.x * RUN * 0.5, z - dir.z * RUN * 0.5];
      const y0 = Math.max(ground(x0, z0), ground(x, z) - 0.6);
      const y1 = Math.max(ground(x0 + dir.x * RUN, z0 + dir.z * RUN), ground(x, z) - 0.6);
      const y = Math.max((y0 + y1) / 2, ground(x, z)) + 0.14;
      const len = 2.6 + rnd() * 2.6;
      const wide = 0.24 + rnd() * 0.26;
      const phase = rnd();
      for (const [u, v] of [[0, -1], [1, 1], [1, -1], [0, -1], [0, 1], [1, 1]]) {
        pos.push(x0 + dir.x * u * len + dir.z * v * wide, y + ((y1 - y0) / RUN) * (u * len - RUN / 2), z0 + dir.z * u * len - dir.x * v * wide);
        quad.push(u, v);
        run.push(phase, (y1 - y0) / RUN);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aQ', new THREE.Float32BufferAttribute(quad, 2));
  g.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 2));
  g.computeBoundingSphere();
  g.boundingSphere!.radius += RUN;
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  patch(mat, 'trainees', { uTime: fx.time, uBlow: fx.blow }, 'attribute vec2 aQ;\nattribute vec2 aRun;\nvarying vec2 vQ;\nvarying float vA;', /* glsl */ `
    float u = fract(aRun.x + uTime * (0.75 + 0.3 * fract(aRun.x * 7.0)));
    vec3 wp = transformed + vec3(${dir.x.toFixed(3)}, aRun.y, ${dir.z.toFixed(3)}) * u * ${RUN.toFixed(1)};
    vQ = aQ;
    vA = sin(3.1416 * u) * uBlow;
    vec4 mvPosition = modelViewMatrix * vec4(wp, 1.0);
    gl_Position = projectionMatrix * mvPosition;`, 'diffuseColor.a *= vA * 0.88 * sin( 3.1416 * vQ.x ) * ( 1.0 - vQ.y * vQ.y );');
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'monistrol:burle:trainees';
  mesh.userData.bankAware = true;
  mesh.renderOrder = 5;
  mesh.onBeforeRender = (renderer) => g.setDrawRange(0, renderer.shadowMap.enabled ? Infinity : Math.floor(pos.length / 36) * 6);
  return mesh;
}

/** Bouffées de fumée qui partent des cheminées et se couchent aussitôt dans le vent. */
export function buildSmoke(chimneys: readonly THREE.Vector3[], fx: FxState): THREE.InstancedMesh {
  const PUFFS = 10;
  const mat = new THREE.MeshBasicMaterial({ color: 0xe9eef5, transparent: true, depthWrite: false });
  patch(mat, 'fumees', { uTime: fx.time, uBlow: fx.blow }, 'varying vec2 vQ;\nvarying float vA;', /* glsl */ `
    vec3 o = instanceMatrix[3].xyz;
    float ph = instanceMatrix[0].x;
    float u = fract(ph + uTime * 0.16);
    float lie = 11.0 + 5.0 * uBlow;
    vec3 wp = o + vec3(${Math.sin(BURLE_HEADING).toFixed(3)}, 0.0, ${Math.cos(BURLE_HEADING).toFixed(3)}) * u * lie;
    wp.y += 0.9 * sqrt(u) * (1.0 - 0.5 * uBlow) + 0.25 * sin(uTime * 1.7 + ph * 40.0) * u;
    vQ = uv * 2.0 - 1.0;
    vA = smoothstep(0.0, 0.08, u) * (1.0 - u) * (1.0 - u);
    vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
    mvPosition.xy += transformed.xy * (1.5 + 3.4 * u);
    gl_Position = projectionMatrix * mvPosition;`, 'diffuseColor.a *= vA * 0.8 * smoothstep( 1.0, 0.1, length( vQ ) );');
  const n = chimneys.length;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, Math.max(1, n * PUFFS));
  mesh.name = 'monistrol:burle:fumees';
  const m = new THREE.Matrix4();
  chimneys.forEach((c, i) => {
    for (let k = 0; k < PUFFS; k++) {
      m.makeTranslation(c.x, c.y, c.z);
      m.elements[0] = (k + ((i * 0.618) % 1)) / PUFFS;
      mesh.setMatrixAt(i * PUFFS + k, m);
    }
  });
  mesh.count = n * PUFFS;
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** Nuage de neige au-dessus d'une congère traversée : `heaps.age` donne l'instant du choc. */
export function buildPuffs(heaps: RoadHeaps): { mesh: THREE.InstancedMesh; update(time: number): void } {
  const PER = 7;
  const LIFE = 1.15;
  const n = heaps.centers.length;
  const mat = new THREE.MeshBasicMaterial({ color: 0xf6faff, transparent: true, opacity: 0.85, depthWrite: false });
  patch(mat, 'nuages', {}, '', /* glsl */ `
    vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    // s'efface tout près de l'objectif : la route reste visible derrière
    float near = smoothstep(3.5, 7.0, -mvPosition.z);
    mvPosition = modelViewMatrix * instanceMatrix * vec4(transformed * near, 1.0);
    gl_Position = projectionMatrix * mvPosition;`);
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mat, n * PER);
  mesh.name = 'monistrol:burle:nuages';
  mesh.frustumCulled = false;
  mesh.visible = false;
  const m = new THREE.Matrix4();
  return {
    mesh,
    update(time) {
      let live = 0;
      for (let i = 0; i < n; i++) {
        const age = heaps.age(i, time);
        if (age < 0 || age >= LIFE) continue;
        const f = age / LIFE;
        const c = heaps.centers[i];
        for (let k = 0; k < PER; k++) {
          const a = k * 2.4 + i;
          const out = (0.5 + 0.35 * (k % 3)) * T.BURLE_DRIFT_HALF_WIDTH * (0.5 + 1.6 * Math.sqrt(f));
          const s = (0.5 + 0.22 * (k % 3)) * Math.sin(Math.PI * Math.min(1, Math.sqrt(f) * 0.86 + 0.14));
          m.makeScale(s, s, s);
          m.setPosition(c.x + c.tx * (f * 3.2 - 0.4) + Math.cos(a) * out, c.y + 0.35 + (0.7 + 0.25 * (k % 4)) * 1.9 * Math.sin(1.9 * f), c.z + c.tz * (f * 3.2 - 0.4) + Math.sin(a) * out);
          mesh.setMatrixAt(live++, m);
        }
      }
      mesh.visible = live > 0;
      mesh.count = live;
      if (live) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
