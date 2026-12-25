/**
 * Outils communs aux villes — sols texturés SANS draw call ni triangle en plus.
 *
 * Les maillages de sol existants (route, vibreurs et bas-côtés de TrackBuilder, esplanades de la ville) gardent
 * leurs couleurs de sommets ; on leur ajoute deux attributs et un matériau dérivé du toon :
 *   - `aGuv` (m / 4) : repère de la route (latéral, abscisse) entre les murs, plan XZ ailleurs ;
 *   - `aGdet` (4 poids) : quel motif multiplier — bitume, pavés, dalles de trottoir, herbe/gravier.
 * Les 4 motifs tiennent dans les 4 canaux d'UNE texture 256² générée en mémoire (2 lectures par pixel).
 *
 * Emploi (une ville) :
 *   const det = createGroundDetail();
 *   det.applyTrack(terrainMesh, spline, (s) => 'asphalt' | 'sett');   // maillage `terrain` du circuit
 *   det.applyByColor(groundMesh, (hex) => 'slab' | 'sett' | 'grass' | 'none');  // esplanades
 */
import type { Steps } from '../../../core/steps';
import * as THREE from 'three';
import { createToonMaterial, type TrackSpline } from '../../TrackBuilder';

export type GroundKind = 'asphalt' | 'sett' | 'slab' | 'grass' | 'none';

/** Côté du motif (m). */
const TILE = 4;
const SIZE = 256;
const CHANNEL: Record<Exclude<GroundKind, 'none'>, number> = { asphalt: 0, sett: 1, slab: 2, grass: 3 };

function hash(a: number, b: number): number {
  const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

/** Bruit de valeur périodique (G cellules par côté), lissé, dans [0, 1]. */
function smoothNoise(x: number, y: number, G: number, seed: number): number {
  const gx = (x / SIZE) * G;
  const gy = (y / SIZE) * G;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  let fx = gx - x0;
  let fy = gy - y0;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const v = (i: number, j: number): number => hash((i % G) + seed * 17, (j % G) + seed * 31);
  const a = v(x0, y0) + (v(x0 + 1, y0) - v(x0, y0)) * fx;
  const b = v(x0, y0 + 1) + (v(x0 + 1, y0 + 1) - v(x0, y0 + 1)) * fx;
  return a + (b - a) * fy;
}

/** Appareillage en rangs décalés : `cols` × `rows` éléments par motif ; joints de `joint` px. Valeur centrée sur 128. */
function bond(x: number, y: number, cols: number, rows: number, joint: number, spread: number, dark: number): number {
  const rh = SIZE / rows;
  const w = SIZE / cols;
  const r = Math.min(rows - 1, Math.floor(y / rh));
  const xx = (x + (r % 2) * (w / 2)) % SIZE;
  const c = Math.min(cols - 1, Math.floor(xx / w));
  const fx = xx - c * w;
  const fy = y - r * rh;
  if (fx < joint || fy < joint) return dark;
  const edge = fx < joint + 1.5 || fy < joint + 1.5 || fx > w - 1.5 || fy > rh - 1.5;
  return 134 + (hash(c + r * 13, r * 3 + 1) - 0.5) * spread + (hash(x, y) - 0.5) * 12 - (edge ? 14 : 0);
}

let detailTex: THREE.DataTexture | null = null;

/** Texture des motifs (R bitume, G pavés, B dalles, A herbe/gravier), neutre à 128. Partagée. */
export function groundDetailTexture(): THREE.DataTexture {
  if (detailTex) return detailTex;
  const data = new Uint8Array(SIZE * SIZE * 4);
  const clamp = (v: number): number => Math.max(0, Math.min(255, v));
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const o = (y * SIZE + x) * 4;
      const n = smoothNoise(x, y, 8, 1);
      let a = 126 + (hash(x, y) - 0.5) * 34 + (n - 0.5) * 34;
      const g = hash(x * 3 + 1, y * 7 + 2);
      if (g > 0.985) a += 70; // granulats clairs
      else if (g < 0.02) a -= 36;
      data[o] = clamp(a);
      data[o + 1] = clamp(bond(x, y, 8, 12, 2.2, 56, 58));
      data[o + 2] = clamp(bond(x, y, 3, 6, 1.6, 26, 84));
      data[o + 3] = clamp(128 + (smoothNoise(x, y, 16, 2) - 0.5) * 60 + (hash(x + 5, y) - 0.5) * 40);
    }
  }
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 2; // le sol couvre la moitié de l'écran : chaque lecture compte
  t.needsUpdate = true;
  detailTex = t;
  return t;
}

/** Matériau toon à couleurs de sommets, modulé par les motifs de sol. */
export function createGroundMaterial(params: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  const mat = createToonMaterial({ vertexColors: true, ...params });
  mat.onBeforeCompile = (sh, renderer) => {
    // qualité basse (ombres coupées, programme distinct) : motif seul, sans les grandes taches
    const full = renderer.shadowMap.enabled;
    sh.uniforms.uGround = { value: groundDetailTexture() };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aGuv;\nattribute vec4 aGdet;\nvarying vec2 vGuv;\nvarying vec4 vGdet;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvGuv = aGuv;\nvGdet = aGdet;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uGround;\nvarying vec2 vGuv;\nvarying vec4 vGdet;')
      .replace(
        '#include <color_fragment>',
        [
          '#include <color_fragment>',
          '{',
          '  float gw = dot( vGdet, vec4( 1.0 ) );',
          '  float gd = dot( texture2D( uGround, vGuv ), vGdet ) + ( 1.0 - gw ) * 0.5;',
          // grandes taches (≈ 10 à 25 m) sans seconde lecture de texture : casse la répétition du motif
          full ? '  vec2 gm = sin( vGuv * vec2( 1.7, 1.1 ) + 1.4 * sin( vGuv.yx * vec2( 0.63, 1.9 ) ) );' : '',
          full ? '  gd *= 1.0 + 0.09 * gm.x * gm.y * gw;' : '',
          '  diffuseColor.rgb *= 2.0 * gd;',
          '}',
        ].join('\n'),
      );
  };
  mat.customProgramCacheKey = () => 'ek-ground-detail';
  mat.name = 'groundDetail';
  return mat;
}

export interface GroundDetail {
  material: THREE.MeshToonMaterial;
  /** Route et bas-côtés de TrackBuilder. `road(s)` : revêtement de la chaussée ; `side(s)` : bas-côté. */
  applyTrack(mesh: THREE.Mesh, spline: TrackSpline, road: (s: number) => GroundKind, side?: (s: number) => GroundKind, curbWidth?: number, bankHex?: number): void;
  /** Esplanades : motif choisi d'après la couleur (hexadécimale) des faces tournées vers le haut. */
  applyByColor(mesh: THREE.Mesh, kind: (hex: number) => GroundKind): void;
}

export function createGroundDetail(): GroundDetail {
  const material = createGroundMaterial();
  const attach = (mesh: THREE.Mesh, uv: Float32Array, det: Uint8Array): void => {
    mesh.geometry.setAttribute('aGuv', new THREE.BufferAttribute(uv, 2));
    mesh.geometry.setAttribute('aGdet', new THREE.BufferAttribute(det, 4, true));
    mesh.material = material;
  };
  return {
    material,
    applyTrack(mesh, spline, road, side = () => 'slab', curbWidth = 1.2, bankHex = -1) {
      const col = mesh.geometry.getAttribute('color');
      const c = new THREE.Color();
      const pos = mesh.geometry.getAttribute('position');
      const n = pos.count;
      const uv = new Float32Array(n * 2);
      const det = new Uint8Array(n * 4);
      const v = new THREE.Vector3();
      const L = spline.length;
      const R = spline.roadHalfWidth;
      const W = spline.wallHalfWidth;
      // période du motif calée sur la longueur du circuit : aucun raccord visible à la ligne de départ
      const kS = Math.round(L / TILE) / L;
      const lat = [0, 0, 0];
      const ss = [0, 0, 0];
      for (let i = 0; i + 2 < n; i += 3) {
        // talus, reconnus à leur couleur (dans une épingle, ils passent sous l'autre branche) : pelouse
        if (bankHex >= 0 && c.fromBufferAttribute(col, i).getHex() === bankHex) {
          for (let k = 0; k < 3; k++) {
            uv[(i + k) * 2] = pos.getX(i + k) / TILE;
            uv[(i + k) * 2 + 1] = pos.getZ(i + k) / TILE;
            det[(i + k) * 4 + CHANNEL.grass] = 255;
          }
          continue;
        }
        let far = false;
        for (let k = 0; k < 3; k++) {
          v.fromBufferAttribute(pos, i + k);
          const p = spline.project(v);
          lat[k] = p.lateral;
          ss[k] = p.t * L;
          if (Math.abs(p.lateral) > W + 1) far = true;
        }
        for (let k = 1; k < 3; k++) {
          if (ss[k] - ss[0] > L / 2) ss[k] -= L;
          else if (ss[0] - ss[k] > L / 2) ss[k] += L;
        }
        const m = Math.abs((lat[0] + lat[1] + lat[2]) / 3);
        const sm = (ss[0] + ss[1] + ss[2]) / 3;
        const kind: GroundKind = far ? 'none' : m < R - curbWidth ? road(sm) : m < R ? 'none' : side(sm);
        for (let k = 0; k < 3; k++) {
          uv[(i + k) * 2] = lat[k] / TILE;
          uv[(i + k) * 2 + 1] = ss[k] * kS;
          if (kind !== 'none') det[(i + k) * 4 + CHANNEL[kind]] = 255;
        }
      }
      attach(mesh, uv, det);
    },
    applyByColor(mesh, kind) {
      const g = mesh.geometry;
      const pos = g.getAttribute('position');
      const nor = g.getAttribute('normal');
      const col = g.getAttribute('color');
      const n = pos.count;
      const uv = new Float32Array(n * 2);
      const det = new Uint8Array(n * 4);
      const c = new THREE.Color();
      for (let i = 0; i < n; i++) {
        uv[i * 2] = pos.getX(i) / TILE;
        uv[i * 2 + 1] = pos.getZ(i) / TILE;
        if (nor.getY(i) < 0.7) continue;
        const k = kind(c.fromBufferAttribute(col, i).getHex());
        if (k !== 'none') det[i * 4 + CHANNEL[k]] = 255;
      }
      attach(mesh, uv, det);
    },
  };
}

/** Coordonnées de piste (latéral, abscisse) du centre de chaque triangle d'une géométrie non indexée. */
export function* coordSteps(geo: THREE.BufferGeometry, spline: TrackSpline): Steps<{ lat: Float32Array; s: Float32Array }> {
  const pos = geo.getAttribute('position');
  const n = Math.floor(pos.count / 3);
  const lat = new Float32Array(n);
  const s = new Float32Array(n);
  const v = new THREE.Vector3();
  for (let k = 0; k < n; k++) {
    if (k % 8192 === 8191) yield;
    const i = k * 3;
    v.set((pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, 0, (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3);
    const p = spline.project(v);
    lat[k] = p.lateral;
    s[k] = p.t * spline.length;
  }
  return { lat, s };
}

/** Ne garde que les triangles dont le premier sommet est dans `starts` (talus cachés sous les trottoirs…). */
export function keepTriangles(geo: THREE.BufferGeometry, starts: ReadonlyArray<number>): void {
  for (const name of Object.keys(geo.attributes)) geo.setAttribute(name, pickTriangles(geo.getAttribute(name) as THREE.BufferAttribute, starts));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

/** Sous-ensemble d'un attribut : triangles dont le premier sommet est dans `starts`. */
export function pickTriangles(src: THREE.BufferAttribute, starts: ReadonlyArray<number>): THREE.BufferAttribute {
  const k = src.itemSize;
  const from = src.array;
  const Ctor = from.constructor as new (n: number) => THREE.TypedArray;
  const to = new Ctor(starts.length * 3 * k);
  for (let i = 0; i < starts.length; i++) {
    const o = starts[i] * k;
    for (let j = 0; j < 3 * k; j++) to[i * 3 * k + j] = from[o + j];
  }
  return new THREE.BufferAttribute(to, k, src.normalized);
}

/** Retire les faces tournées vers le bas posées au sol (dessous des caisses, bancs, étals…) : jamais visibles. */
export function dropUndersides(geo: THREE.BufferGeometry, groundAt: (x: number, z: number) => number, reach = 0.5): void {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const keep: number[] = [];
  for (let i = 0; i + 2 < pos.count; i += 3) {
    if (nor.getY(i) < -0.99 && nor.getY(i + 1) < -0.99 && pos.getY(i) < groundAt(pos.getX(i), pos.getZ(i)) + reach) continue;
    keep.push(i);
  }
  keepTriangles(geo, keep);
}
