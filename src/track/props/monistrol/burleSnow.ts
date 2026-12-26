/**
 * Monistrol, « La burle » — l'hiver posé sur le circuit existant : neige sur tout ce qui regarde le ciel, fenêtres allumées,
 * chaussée en neige tassée (bords déneigés, deux ornières, lignes blanches visibles) et ruisseau pris en partie par la glace.
 * Aucun maillage d'origine n'est partagé avec le circuit normal : tout est retouché avant `lightenMeshes`.
 */
import * as THREE from 'three';
import { mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { ROAD_NOISE_UNIFORM, ROAD_TILE } from './ground';
import { ROAD_HALF_WIDTH } from './layout';
import { PAL } from './shared';

const SNOW = new THREE.Color(0xf1f6fc);
const FROST = new THREE.Color(0xb7cbe0);

const key = (r: number, g: number, b: number): number => Math.round(r * 1023) * 1048576 + Math.round(g * 1023) * 1024 + Math.round(b * 1023);
const keyOf = (hex: number): number => {
  const c = new THREE.Color(hex);
  return key(c.r, c.g, c.b);
};

export interface SnowRules {
  /** Couverture (0..1) des faces tournées vers le ciel, givre des autres. */
  top?: number;
  side?: number;
  /** Teintes laissées telles quelles, et teintes échangées [de, vers]. */
  keep?: readonly number[];
  swap?: ReadonlyArray<readonly [number, number]>;
  /** Teintes de toiture : leurs pignons verticaux passent en crépi givré, seule la neige coiffe la maison. */
  gables?: readonly number[];
}

const GABLE = new THREE.Color(0xb9ab9d);

const smoothstep = (a: number, b: number, x: number): number => {
  const f = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return f * f * (3 - 2 * f);
};

/** Enneige les couleurs de sommet d'une géométrie (sur place). */
export function snowOver(g: THREE.BufferGeometry, rules: SnowRules = {}): void {
  const col = g.getAttribute('color') as THREE.BufferAttribute;
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  if (!col || !nor) return;
  const { top = 0.94, side = 0.12 } = rules;
  const keep = new Set((rules.keep ?? []).map(keyOf));
  const swap = new Map((rules.swap ?? []).map(([a, b]) => [keyOf(a), new THREE.Color(b)]));
  const gables = new Set((rules.gables ?? []).map(keyOf));
  const c = new THREE.Color();
  for (let i = 0; i < col.count; i++) {
    c.setRGB(col.getX(i), col.getY(i), col.getZ(i));
    const k = key(c.r, c.g, c.b);
    if (keep.has(k)) continue;
    const other = swap.get(k);
    if (other) c.copy(other);
    else {
      const up = smoothstep(0.3, 0.66, nor.getY(i));
      if (up < 0.1 && gables.has(k)) c.copy(GABLE);
      c.lerp(FROST, side * (1 - up)).lerp(SNOW, top * up);
    }
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
}

/** Teintes d'instance éclaircies vers la neige. */
export function snowInstances(mesh: THREE.InstancedMesh, k: number): void {
  const a = mesh.instanceColor;
  if (!a) return;
  const c = new THREE.Color();
  for (let i = 0; i < a.count; i++) {
    c.fromBufferAttribute(a as THREE.InstancedBufferAttribute, i).lerp(SNOW, k);
    a.setXYZ(i, c.r, c.g, c.b);
  }
  a.needsUpdate = true;
}

/**
 * Fenêtres allumées : recopie, 3 cm devant, les vitres (`PAL.window`) du décor fusionné. Une vitre faite de plusieurs triangles
 * voisins est allumée ou éteinte d'un bloc.
 */
export function litWindows(g: THREE.BufferGeometry): THREE.Mesh {
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const col = g.getAttribute('color') as THREE.BufferAttribute;
  const pane = keyOf(PAL.window);
  const rnd = mulberry32(2112);
  const warm = [0xffc35a, 0xffb045, 0xffd98a, 0xffcb6e].map((h) => new THREE.Color(h));
  const P: number[] = [];
  const C: number[] = [];
  const last = new THREE.Vector3(1e9, 0, 0);
  const at = new THREE.Vector3();
  let lit = true;
  let tone = warm[0];
  for (let i = 0; i < pos.count; i += 3) {
    if (key(col.getX(i), col.getY(i), col.getZ(i)) !== pane || Math.abs(nor.getY(i)) > 0.5) continue;
    at.set((pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3, (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3);
    if (at.distanceToSquared(last) > 1.4) {
      lit = rnd() < 0.72;
      tone = warm[Math.floor(rnd() * warm.length)];
    }
    last.copy(at);
    if (!lit) continue;
    for (let q = i; q < i + 3; q++) {
      P.push(pos.getX(q) + nor.getX(q) * 0.03, pos.getY(q), pos.getZ(q) + nor.getZ(q) * 0.03);
      C.push(tone.r, tone.g, tone.b);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const mesh = new THREE.Mesh(out, new THREE.MeshBasicMaterial({ vertexColors: true }));
  mesh.name = 'monistrol:burle:fenetres';
  mesh.userData.bankAware = true;
  return mesh;
}

/**
 * Neige tassée sur la chaussée. `cover(t)` : 1 = tout le milieu de la route, ≈ 0,3 = saupoudrage par plaques. Une bande reste
 * déneigée le long de chaque ligne de rive : le bord de la route se lit toujours, sombre entre deux blancs.
 */
export function snowRoad(mesh: THREE.Mesh, length: number, cover: (t: number) => number): void {
  const uv = mesh.geometry.getAttribute('uv') as THREE.BufferAttribute;
  const a = new Float32Array(uv.count);
  for (let i = 0; i < a.length; i++) a[i] = cover((uv.getY(i) * ROAD_TILE) / length);
  mesh.geometry.setAttribute('aNeige', new THREE.BufferAttribute(a, 1));
  const mat = mesh.material as THREE.MeshToonMaterial;
  const before = mat.onBeforeCompile.bind(mat);
  mat.onBeforeCompile = (sh, renderer) => {
    before(sh, renderer);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aNeige;\nvarying float vNeige;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvNeige = aNeige;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vNeige;').replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        float lat = abs( vMapUv.x ) * ${ROAD_TILE.toFixed(1)};
        float n1 = texture2D( ${ROAD_NOISE_UNIFORM}, vMapUv * vec2( 0.31, 0.11 ) ).a;
        float n2 = texture2D( ${ROAD_NOISE_UNIFORM}, vMapUv * 0.043 ).a;
        float patchy = smoothstep( 0.98 - vNeige, 1.2 - vNeige, 0.25 + 0.5 * n1 + 0.35 * n2 );
        float bare = smoothstep( ${(ROAD_HALF_WIDTH - 2.1).toFixed(1)}, ${(ROAD_HALF_WIDTH - 1.5).toFixed(1)}, lat + ( n1 - 0.5 ) * 0.9 );
        float rut = smoothstep( 0.62, 0.3, abs( lat - 2.5 ) + ( n1 - 0.5 ) * 0.35 );
        vec3 snow = mix( vec3( 0.36, 0.48, 0.63 ), vec3( 0.44, 0.56, 0.69 ), n1 );
        snow = mix( snow, vec3( 0.19, 0.27, 0.38 ), rut * 0.75 );
        diffuseColor.rgb = mix( diffuseColor.rgb, snow, patchy * ( 1.0 - bare ) );
      }`,
    );
  };
  mat.customProgramCacheKey = () => 'monistrol-road-surface-neige';
  mat.needsUpdate = true;
}

/** Glace du ruisseau : plaques claires par-dessus une partie de l'eau, l'eau vive reste visible entre elles. */
export function streamIce(track: BuiltTrack): THREE.Mesh | null {
  const water = track.root.getObjectByName('water') as THREE.Mesh | undefined;
  if (!water) return null;
  const src = water.geometry.getAttribute('position') as THREE.BufferAttribute;
  const P: number[] = [];
  const C: number[] = [];
  const tones = [new THREE.Color(0xdcedf8), new THREE.Color(0xc3deee)];
  const v = [0, 1, 2].map(() => new THREE.Vector3());
  const mid = new THREE.Vector3();
  for (let q = 0; q < src.count; q += 6) {
    const n = q / 6;
    if (Math.sin(n * 0.42) + 0.5 * Math.sin(n * 1.9) < -0.1) continue;
    for (const o of [0, 3]) {
      v.forEach((w, i) => w.fromBufferAttribute(src, q + o + i));
      mid.copy(v[0]).add(v[1]).add(v[2]).divideScalar(3);
      const c = tones[(n + o / 3) % 2];
      for (const w of v) {
        w.lerp(mid, 0.03); // une fente d'eau entre deux plaques
        P.push(w.x, w.y + 0.06, w.z);
        C.push(c.r, c.g, c.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, track.materials.structure);
  mesh.name = 'monistrol:burle:glace';
  mesh.receiveShadow = true;
  return mesh;
}
