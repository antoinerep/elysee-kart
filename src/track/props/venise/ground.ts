/**
 * Venise — sols : la ville est une île continue (terre-plein calculé par « marching squares » sur la distance à l'eau et à
 * la piste), bordée de pierre d'Istrie et de murs de quai ; quatre appareillages dessinés par le code dans une seule
 * texture : dalles de trachyte (masegni), briques en chevrons, grandes dalles d'Istrie, dessin à filets de la place.
 * Affichage seulement : le sol de conduite reste celui de la spline.
 */
import * as THREE from 'three';
import type { Steps } from '../../../core/steps';
import { createToonMaterial, type GeometryBatch } from '../../TrackBuilder';
import type { GroundKind } from '../common/groundDetail';

/** Appareillages, rangés dans les quatre canaux des sols communs (`createGroundDetail`). */
export const PAVING = { masegni: 'asphalt', chevrons: 'sett', istria: 'slab', piazza: 'grass' } as const satisfies Record<string, GroundKind>;

const SIZE = 256;
const hash = (a: number, b: number): number => {
  const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
};

/** Dalles en rangs décalés : `cols` × `rows` par motif de 4 m. */
function slabs(x: number, y: number, cols: number, rows: number, joint: number, spread: number, dark: number): number {
  const rh = SIZE / rows;
  const w = SIZE / cols;
  const r = Math.min(rows - 1, Math.floor(y / rh));
  const xx = (x + (r % 2) * (w / 2)) % SIZE;
  const c = Math.min(cols - 1, Math.floor(xx / w));
  const fx = xx - c * w;
  const fy = y - r * rh;
  if (fx < joint || fy < joint) return dark;
  const lit = fx < joint + 2 || fy < joint + 2 ? 12 : fx > w - 2 || fy > rh - 2 ? -12 : 0;
  return 132 + (hash(c + r * 13, r * 3 + 1) - 0.5) * spread + (hash(x, y) - 0.5) * 10 + lit;
}

/** Briques 2 × 1 en chevrons, unité de 16 px (25 cm). */
function herringbone(x: number, y: number): number {
  const U = 16;
  const i = Math.floor(x / U);
  const j = Math.floor(y / U);
  const v = (((i - j) % 4) + 4) % 4;
  const flat = v < 2;
  const bi = v === 1 ? i - 1 : i;
  const bj = v === 2 ? j - 1 : j;
  const fx = x - bi * U;
  const fy = y - bj * U;
  if (fx < 1.8 || fy < 1.8) return 74;
  const tone = hash(((bi % 16) + 16) % 16, (((bj % 16) + 16) % 16) + (flat ? 40 : 0));
  return 130 + (tone - 0.5) * 58 + (flat ? 6 : -4) + (hash(x, y) - 0.5) * 10;
}

/** Place Saint-Marc : trachyte sombre, filets et carrés de pierre claire. */
function piazza(x: number, y: number): number {
  const d = Math.max(Math.abs(x - 128), Math.abs(y - 128));
  const line = d > 119 || (d > 70 && d < 78) || (d < 20 && d > 8);
  const link = d > 78 && (Math.abs(x - 128) < 4 || Math.abs(y - 128) < 4);
  if (line || link) return 186 + (hash(x >> 3, y >> 3) - 0.5) * 16;
  return slabs(x, y, 4, 8, 1.6, 20, 96) - 14;
}

let texture: THREE.DataTexture | null = null;
function pavingTexture(): THREE.DataTexture {
  if (texture) return texture;
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const o = (y * SIZE + x) * 4;
      data[o] = slabs(x, y, 3, 6, 2.6, 40, 70);
      data[o + 1] = herringbone(x, y);
      data[o + 2] = slabs(x, y, 2, 4, 2, 22, 92);
      data[o + 3] = piazza(x, y);
    }
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  texture = t;
  return t;
}

/** Matériau des sols (attributs `aGuv` et `aGdet` posés par `createGroundDetail`). Réservé aux maillages simples. */
export function pavingMaterial(): THREE.MeshToonMaterial {
  const mat = createToonMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh, renderer) => {
    const full = renderer.shadowMap.enabled; // qualité basse : motif seul
    sh.uniforms.uPaving = { value: pavingTexture() };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aGuv;\nattribute vec4 aGdet;\nvarying vec2 vGuv;\nvarying vec4 vGdet;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvGuv = aGuv;\nvGdet = aGdet;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uPaving;\nvarying vec2 vGuv;\nvarying vec4 vGdet;')
      .replace(
        '#include <color_fragment>',
        [
          '#include <color_fragment>',
          '{',
          '  float gw = dot( vGdet, vec4( 1.0 ) );',
          '  float gd = dot( texture2D( uPaving, vGuv ), vGdet ) + ( 1.0 - gw ) * 0.5;',
          // dalles usées et humides par grandes taches : casse la répétition
          full ? '  vec2 gm = sin( vGuv * vec2( 1.7, 1.1 ) + 1.4 * sin( vGuv.yx * vec2( 0.63, 1.9 ) ) );' : '',
          full ? '  gd *= 1.0 + 0.1 * gm.x * gm.y * gw;' : '',
          '  diffuseColor.rgb *= 2.0 * gd;',
          '}',
        ].join('\n'),
      );
  };
  mat.customProgramCacheKey = () => 'ek-venise-paving';
  mat.name = 'venisePaving';
  return mat;
}

export interface LandSpec {
  bounds: readonly [number, number, number, number];
  cell: number;
  /** Distance signée à l'eau, à la piste (axe) et rayon de la ville. */
  water(x: number, z: number): number;
  track(x: number, z: number): number;
  /** Bord de la chaussée (m depuis l'axe). */
  edge: number;
  coast: number;
  y: number;
  waterY: number;
  color(x: number, z: number): number;
}

const UP = new THREE.Vector3(0, 1, 0);

/** Terre-plein de la ville, margelles et murs de quai. Les margelles vont dans `ground`, les murs dans `walls`. */
export function* landSteps(ground: GeometryBatch, walls: GeometryBatch, o: LandSpec, coping: number, wall: number, weed: number): Steps<void> {
  const [x0, z0, x1, z1] = o.bounds;
  const c = o.cell;
  const nx = Math.round((x1 - x0) / c);
  const nz = Math.round((z1 - z0) / c);
  const F = new Float32Array((nx + 1) * (nz + 1));
  for (let k = 0; k <= nz; k++) {
    if (k % 24 === 23) yield;
    for (let i = 0; i <= nx; i++) {
      const x = x0 + i * c;
      const z = z0 + k * c;
      const t = o.track(x, z);
      F[k * (nx + 1) + i] = t > o.coast + c * 2 ? -c : Math.min(o.coast - t, t - o.edge, o.water(x, z)) || 1e-4;
    }
  }
  const at = (i: number, k: number): number => F[k * (nx + 1) + i];
  const V = (x: number, z: number, y = o.y): THREE.Vector3 => new THREE.Vector3(x, y, z);
  const col = new THREE.Color();
  // cases pleines, réunies en rectangles de même teinte
  const full = new Int32Array(nx * nz).fill(-1);
  for (let k = 0; k < nz; k++)
    for (let i = 0; i < nx; i++) if (at(i, k) > 0 && at(i + 1, k) > 0 && at(i, k + 1) > 0 && at(i + 1, k + 1) > 0) full[k * nx + i] = o.color(x0 + (i + 0.5) * c, z0 + (k + 0.5) * c);
  yield;
  for (let k = 0; k < nz; k++)
    for (let i = 0; i < nx; i++) {
      const h = full[k * nx + i];
      if (h < 0) continue;
      let w = 1;
      while (i + w < nx && full[k * nx + i + w] === h) w++;
      let d = 1;
      const same = (kk: number): boolean => {
        for (let q = 0; q < w; q++) if (full[kk * nx + i + q] !== h) return false;
        return true;
      };
      while (k + d < nz && same(k + d)) d++;
      for (let a = 0; a < d; a++) for (let q = 0; q < w; q++) full[(k + a) * nx + i + q] = -1;
      const [ax, az, bx, bz] = [x0 + i * c, z0 + k * c, x0 + (i + w) * c, z0 + (k + d) * c];
      ground.quad(V(ax, az), V(bx, az), V(bx, bz), V(ax, bz), col.setHex(h), UP);
    }
  // cases coupées : polygone, puis margelle et mur sur le bord d'eau
  const white = new THREE.Color(coping);
  const stone = new THREE.Color(wall);
  const green = new THREE.Color(weed);
  for (let k = 0; k < nz; k++) {
    if (k % 48 === 0) yield;
    for (let i = 0; i < nx; i++) {
      const q = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]] as const;
      const f = q.map(([a, b]) => at(a, b));
      const n = f.filter((v) => v > 0).length;
      if (n === 0 || n === 4) continue;
      const poly: THREE.Vector3[] = [];
      const cut: number[] = [];
      for (let e = 0; e < 4; e++) {
        const [a, b] = [q[e], q[(e + 1) % 4]];
        const [fa, fb] = [f[e], f[(e + 1) % 4]];
        if (fa > 0) poly.push(V(x0 + a[0] * c, z0 + a[1] * c));
        if (fa > 0 !== fb > 0) {
          const t = fa / (fa - fb);
          cut.push(poly.length);
          poly.push(V(x0 + (a[0] + (b[0] - a[0]) * t) * c, z0 + (a[1] + (b[1] - a[1]) * t) * c));
        }
      }
      const mx = x0 + (i + 0.5) * c;
      const mz = z0 + (k + 0.5) * c;
      col.setHex(o.color(mx, mz));
      for (let j = 1; j + 1 < poly.length; j++) ground.tri(poly[0], poly[j], poly[j + 1], col, UP);
      if (cut.length !== 2) continue;
      const [A, B] = [poly[cut[0]], poly[cut[1]]];
      const ex = (A.x + B.x) / 2;
      const ez = (A.z + B.z) / 2;
      const len = Math.hypot(B.x - A.x, B.z - A.z);
      if (len < 0.05 || o.track(ex, ez) > 75) continue;
      // vers l'eau : du bord vers la case vide
      let [ox, oz] = [-(B.z - A.z) / len, (B.x - A.x) / len];
      const e = 0.4;
      if (Math.min(o.track(ex + ox * e, ez + oz * e) - o.edge, o.water(ex + ox * e, ez + oz * e)) > Math.min(o.track(ex - ox * e, ez - oz * e) - o.edge, o.water(ex - ox * e, ez - oz * e))) [ox, oz] = [-ox, -oz];
      const wet = o.water(ex, ez);
      if (wet > 0.6) continue; // bord de la chaussée, à sec
      const out = new THREE.Vector3(ox, 0, oz);
      const low = 2 * o.waterY - o.y; // sous l'eau : le reflet du mur
      const weedY = o.waterY + 0.2;
      walls.quad(V(A.x, A.z, weedY), V(B.x, B.z, weedY), V(B.x, B.z), V(A.x, A.z), stone, out);
      walls.quad(V(A.x, A.z, low), V(B.x, B.z, low), V(B.x, B.z, weedY), V(A.x, A.z, weedY), green, out);
      if (o.track(ex, ez) < o.edge + 0.7) continue;
      const w = 0.75;
      ground.quad(V(A.x, A.z, o.y + 0.03), V(B.x, B.z, o.y + 0.03), V(B.x - ox * w, B.z - oz * w, o.y + 0.03), V(A.x - ox * w, A.z - oz * w, o.y + 0.03), white, UP);
    }
  }
}
