/**
 * Paris en grève — fumigènes colorés et ballons géants. Un draw call chacun, animés dans le shader.
 *
 * Fumigènes : volutes lentes qui montent derrière les murets et dérivent vers l'extérieur, jamais au-dessus de la
 * chaussée (`SMOKE.reach` borne leur emprise). Aucun clignotement : l'opacité monte puis descend sur toute la vie
 * d'une volute (10 s). Mouvements réduits : moitié moins de volutes, plus lentes.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';
import type { ManifClock } from './manifFigures';

export const SMOKE = {
  puffs: 14,
  /** Rayon (m) d'une volute à la naissance et à la fin. */
  r0: 0.8,
  r1: 4.4,
  height: 11,
  /** Dérive vers l'extérieur (m) sur la vie d'une volute. */
  drift: 7,
  opacity: 0.62,
  life: 10,
  /** Avancée maximale (m) d'une volute vers la route depuis son foyer. */
  reach: 2.2,
} as const;

export interface SmokeSource {
  x: number;
  y: number;
  z: number;
  /** Direction (unitaire) opposée à la route. */
  ox: number;
  oz: number;
  color: number;
}

export function buildSmoke(sources: readonly SmokeSource[], clock: ManifClock): THREE.InstancedMesh {
  const n = sources.length * SMOKE.puffs;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(18).fill(1), 3));
  const src = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const life = new Float32Array(n * 4);
  const c = new THREE.Color();
  // volutes rangées par rang, pas par foyer : n'en dessiner que le début éclaircit partout pareil
  for (let i = 0; i < n; i++) {
    const e = sources[i % sources.length];
    const k = Math.floor(i / sources.length);
    src.set([e.x, e.y, e.z], i * 3);
    c.setHex(e.color).multiplyScalar(0.92 + 0.12 * ((i * 7) % 3)).toArray(col, i * 3);
    life.set([((k * 0.618034) % 1) + (i % sources.length) * 0.13, e.ox, e.oz, i * 2.4], i * 4);
  }
  g.setAttribute('iSrc', new THREE.InstancedBufferAttribute(src, 3));
  g.setAttribute('iCol', new THREE.InstancedBufferAttribute(col, 3));
  g.setAttribute('iLife', new THREE.InstancedBufferAttribute(life, 4));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  mat.name = 'fumigenes';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = clock.uT;
    sh.uniforms.uCalm = clock.uCalm;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT;\nuniform float uCalm;\nattribute vec3 iSrc;\nattribute vec3 iCol;\nattribute vec4 iLife;\nvarying vec2 vPuff;\nvarying float vFade;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = iCol;')
      .replace(
        '#include <project_vertex>',
        [
          `float age = fract( uT * mix( 0.5, 1.0, uCalm ) / ${SMOKE.life.toFixed(1)} + iLife.x );`,
          'float grow = sqrt( age );',
          `float rad = mix( ${SMOKE.r0.toFixed(2)}, ${SMOKE.r1.toFixed(2)}, grow );`,
          'vec3 ctr = iSrc;',
          `ctr.y += age * ${SMOKE.height.toFixed(1)} + rad * 0.6;`,
          `ctr.xz += iLife.yz * ( age * ${SMOKE.drift.toFixed(1)} );`,
          'vec2 along = vec2( - iLife.z, iLife.y );',
          'ctr.xz += along * sin( iLife.w + age * 4.0 ) * 1.6 * grow;',
          'vPuff = position.xy;',
          'vFade = smoothstep( 0.0, 0.12, age ) * ( 1.0 - smoothstep( 0.45, 1.0, age ) );',
          'vec4 mvPosition = modelViewMatrix * vec4( ctr, 1.0 );',
          'mvPosition.xy += position.xy * rad;',
          'gl_Position = projectionMatrix * mvPosition;',
        ].join('\n'),
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPuff;\nvarying float vFade;')
      .replace(
        '#include <color_fragment>',
        [
          '#include <color_fragment>',
          // boule de dessin animé : bord festonné, ventre plus sombre
          'float ang = atan( vPuff.y, vPuff.x );',
          'float edge = 0.86 + 0.09 * sin( ang * 5.0 + vFade * 0.5 );',
          'float d = length( vPuff ) / edge;',
          'if ( d > 1.0 ) discard;',
          'diffuseColor.rgb *= 0.82 + 0.3 * smoothstep( - 0.7, 0.6, vPuff.y - vPuff.x * 0.4 );',
          `diffuseColor.a = ${SMOKE.opacity.toFixed(2)} * vFade * ( 1.0 - smoothstep( 0.55, 1.0, d ) );`,
        ].join('\n'),
      );
  };
  mat.customProgramCacheKey = () => 'ek-fumigenes';
  const mesh = new THREE.InstancedMesh(g, mat, n);
  const id = new THREE.Matrix4();
  for (let i = 0; i < n; i++) mesh.setMatrixAt(i, id);
  mesh.name = 'paris:fumigenes';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  const half = sources.length * (SMOKE.puffs / 2);
  mesh.onBeforeRender = (renderer) => void (mesh.count = renderer.shadowMap.enabled && clock.uCalm.value > 0.9 ? n : half);
  return mesh;
}

export interface BalloonSpec {
  x: number;
  y: number;
  z: number;
  /** Rayon (m) et hauteur du centre au-dessus de `y`. */
  r: number;
  h: number;
  a: number;
  b: number;
}

/** Ballons géants à fuseaux bicolores, retenus par une corde. */
export function buildBalloons(list: readonly BalloonSpec[], clock: ManifClock): THREE.InstancedMesh {
  const pos: number[] = [];
  const nor: number[] = [];
  const kind: number[] = [];
  const N = 12;
  const M = 8;
  const P = (i: number, j: number): THREE.Vector3 => {
    const th = (j / M) * Math.PI;
    const ph = (i / N) * Math.PI * 2;
    // poire : le bas s'affine
    const w = Math.sin(th) * (th > Math.PI / 2 ? 1 - 0.18 * (th / Math.PI - 0.5) * 2 : 1);
    return new THREE.Vector3(w * Math.cos(ph), Math.cos(th) * (th > Math.PI / 2 ? 1.12 : 1), -w * Math.sin(ph));
  };
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, k: number): void => {
    for (const v of [a, b, c]) {
      pos.push(v.x, v.y, v.z);
      const n = k < 2 ? v.clone().normalize() : new THREE.Vector3(0, 0, 1);
      nor.push(n.x, n.y, n.z);
      kind.push(k);
    }
  };
  for (let i = 0; i < N; i++)
    for (let j = 0; j < M; j++) {
      const k = j === 3 || j === 4 ? 1 - (i % 2) : i % 2; // damier au ventre
      if (j > 0) tri(P(i, j), P(i + 1, j + 1), P(i + 1, j), k);
      if (j < M - 1) tri(P(i, j), P(i, j + 1), P(i + 1, j + 1), k);
    }
  // corde : lame croisée de y = −1 (nœud) au sol (placée par le shader)
  const w = 0.03;
  for (const [dx, dz] of [[w, 0], [0, w]]) {
    const q = [new THREE.Vector3(-dx, 0, -dz), new THREE.Vector3(dx, 0, dz), new THREE.Vector3(dx, 1, dz), new THREE.Vector3(-dx, 1, -dz)];
    tri(q[0], q[1], q[2], 2);
    tri(q[0], q[2], q[3], 2);
    tri(q[0], q[2], q[1], 2);
    tri(q[0], q[3], q[2], 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
  const n = list.length;
  const ca = new Float32Array(n * 3);
  const cb = new Float32Array(n * 3);
  const dim = new Float32Array(n * 3);
  const mat = createToonMaterial({ vertexColors: true });
  mat.name = 'ballons';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = clock.uT;
    sh.uniforms.uCalm = clock.uCalm;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT;\nuniform float uCalm;\nattribute float aKind;\nattribute vec3 iColA;\nattribute vec3 iColB;\nattribute vec3 iDim;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = aKind < 0.5 ? iColA : aKind < 1.5 ? iColB : vec3( 0.12 );')
      .replace(
        '#include <begin_vertex>',
        [
          '#include <begin_vertex>',
          'transformed = aKind < 1.5 ? transformed * iDim.x + vec3( 0.0, iDim.y, 0.0 ) : vec3( transformed.x, transformed.y * ( iDim.y - iDim.x * 1.1 ), transformed.z );',
          'float lean = transformed.y * transformed.y / ( iDim.y * iDim.y ) * uCalm;',
          'transformed.x += sin( uT * 0.7 + iDim.z ) * 0.5 * lean;',
          'transformed.z += cos( uT * 0.55 + iDim.z * 1.7 ) * 0.4 * lean;',
        ].join('\n'),
      );
  };
  mat.customProgramCacheKey = () => 'ek-ballons';
  const mesh = new THREE.InstancedMesh(g, mat, n);
  const c = new THREE.Color();
  const m = new THREE.Matrix4();
  list.forEach((b, i) => {
    mesh.setMatrixAt(i, m.makeTranslation(b.x, b.y, b.z));
    c.setHex(b.a).toArray(ca, i * 3);
    c.setHex(b.b).toArray(cb, i * 3);
    dim.set([b.r, b.h, i * 2.1], i * 3);
  });
  g.setAttribute('iColA', new THREE.InstancedBufferAttribute(ca, 3));
  g.setAttribute('iColB', new THREE.InstancedBufferAttribute(cb, 3));
  g.setAttribute('iDim', new THREE.InstancedBufferAttribute(dim, 3));
  mesh.name = 'paris:ballons';
  mesh.frustumCulled = false;
  return mesh;
}
