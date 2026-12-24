/**
 * Tête caricaturale d'un pilote (repère tête : origine = pivot du cou, centre du crâne en (0, HEAD_CY, 0)).
 *
 * Le crâne est une sphère paramétrée déformée (mâchoire, menton, pommettes, largeur du crâne — `HeadShape`),
 * découpée en DEUX géométries qui partagent exactement leurs sommets de bord (aucune couture visible) :
 * - `head` : arrière/côtés du crâne + cheveux (coques épousant le crâne) + nez en relief + oreilles + lunettes,
 *   couleurs de sommet (matériau toon partagé, 1 draw call) ;
 * - `face` : la calotte avant, avec des UV en projection frontale vers une case de l'atlas d'expressions
 *   (`faces.ts`), 1 draw call.
 * Code de construction uniquement (allocations acceptables).
 */
import * as THREE from 'three';
import { DARK, PartBuilder } from './builder';
import type { DriverSpec } from './driver';
import { HAIR_SHAPES, hairCoversEars, hairlineAt, hairVolumeAt, strandPath, type HairShape } from './hair';
import { FACE_EXPRESSIONS, FACE_UV_SCALE, mixHex, type FaceSpec, type HeadShape } from './faces';

export const HEAD_CY = 0.32;
export const HEAD_R = 0.36;

const PI = Math.PI;
const CENTER = new THREE.Vector3(0, HEAD_CY, 0);
/** Résolution du crâne (20 × 16 → 600 triangles). */
const NPHI = 20;
const NTH = 16;

/**
 * Point du crâne déformé pour une direction unitaire (x, y, z) (+Z = visage), gonflé de `inflate`
 * (fraction du rayon). Écrit dans `out` (repère tête).
 */
export function headPoint(s: HeadShape, x: number, y: number, z: number, out: THREE.Vector3, inflate = 0): THREE.Vector3 {
  let X = x;
  let Y = y;
  let Z = z;
  if (Y < 0) {
    const t = -Y;
    X *= 1 - (1 - s.jaw) * t * t;
    Z *= 1 - (1 - s.jaw) * 0.5 * t * t;
    Y *= s.chin;
  } else {
    X *= 1 - (1 - s.crown) * Y * Y;
  }
  const cb = s.cheek * Math.exp(-(((y + 0.08) / 0.28) ** 2)) * Math.max(0, z);
  X *= 1 + cb;
  if (Z > 0) Z *= 0.97;
  const k = HEAD_R * (1 + inflate);
  return out.set(X * k * s.w, HEAD_CY + Y * k * s.h, Z * k * s.d);
}

/** Point de la surface du visage pour des coordonnées frontales (u, v) de la sphère unité. */
export function facePoint(s: HeadShape, u: number, v: number, out: THREE.Vector3, inflate = 0): THREE.Vector3 {
  const z = Math.sqrt(Math.max(0, 1 - u * u - v * v));
  return headPoint(s, u, v, z, out, inflate);
}

function dirOf(th: number, ph: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph));
}

/** Retourne les triangles d'une géométrie indexée si le premier triangle non dégénéré pointe vers l'intérieur. */
function orientOutward(geo: THREE.BufferGeometry): void {
  const idx = geo.index;
  if (!idx) return;
  const p = geo.getAttribute('position');
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let t = 0; t < idx.count; t += 3) {
    a.fromBufferAttribute(p, idx.getX(t));
    b.fromBufferAttribute(p, idx.getX(t + 1));
    c.fromBufferAttribute(p, idx.getX(t + 2));
    const n = new THREE.Vector3().subVectors(b, a).cross(c.clone().sub(a));
    if (n.lengthSq() < 1e-10) continue;
    const mid = a.add(b).add(c).multiplyScalar(1 / 3).sub(CENTER);
    if (n.dot(mid) < 0) {
      const arr = idx.array;
      for (let i = 0; i < arr.length; i += 3) {
        const tmp = arr[i + 1];
        arr[i + 1] = arr[i + 2];
        arr[i + 2] = tmp;
      }
      idx.needsUpdate = true;
    }
    return;
  }
}

export interface HeadGeometries {
  head: THREE.BufferGeometry;
  face: THREE.BufferGeometry;
}

/** Crâne : renvoie la partie arrière (couleurs de sommet) et la calotte avant (UV d'atlas). */
function buildSkull(f: FaceSpec): { back: THREE.BufferGeometry; face: THREE.BufferGeometry } {
  const s = f.shape;
  const n = (NPHI + 1) * (NTH + 1);
  const pos = new Float32Array(n * 3);
  const dirs = new Float32Array(n * 3);
  const v = new THREE.Vector3();
  const d = new THREE.Vector3();
  for (let j = 0; j <= NTH; j++) {
    const th = (PI * j) / NTH;
    for (let i = 0; i <= NPHI; i++) {
      // Couture à l'arrière (φ = ±π), sous les cheveux.
      const ph = -PI + (2 * PI * i) / NPHI;
      dirOf(th, ph, d);
      headPoint(s, d.x, d.y, d.z, v);
      const k = (j * (NPHI + 1) + i) * 3;
      pos[k] = v.x;
      pos[k + 1] = v.y;
      pos[k + 2] = v.z;
      dirs[k] = d.x;
      dirs[k + 1] = d.y;
      dirs[k + 2] = d.z;
    }
  }
  const index: number[] = [];
  for (let j = 0; j < NTH; j++) {
    for (let i = 0; i < NPHI; i++) {
      const a = j * (NPHI + 1) + i;
      const b = a + NPHI + 1;
      if (j !== 0) index.push(a, b, a + 1);
      if (j !== NTH - 1) index.push(b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(index);
  orientOutward(g);
  g.computeVertexNormals();
  const nrm = g.getAttribute('normal');
  const idx = g.getIndex() as THREE.BufferAttribute;

  const bp: number[] = [];
  const bn: number[] = [];
  const bc: number[] = [];
  const fp: number[] = [];
  const fn: number[] = [];
  const fu: number[] = [];
  const col = new THREE.Color();
  const skin = new THREE.Color().setHex(f.skin);
  const beard = f.beard;
  const nFrames = FACE_EXPRESSIONS.length;
  for (let t = 0; t < idx.count; t += 3) {
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let q = 0; q < 3; q++) {
      const k = idx.getX(t + q) * 3;
      cx += dirs[k] / 3;
      cy += dirs[k + 1] / 3;
      cz += dirs[k + 2] / 3;
    }
    const isFace = cz > 0.3 && cy < 0.8 && cy > -0.96;
    if (!isFace) {
      if ((beard?.kind === 'saltPepper' || beard?.kind === 'full') && cy < -0.22 && cz > -0.4) col.setHex(cz > 0.55 ? beard.color : (beard.color2 ?? beard.color));
      else if ((beard?.kind === 'short' || beard?.kind === 'collar') && cy < -0.12 && cz > (beard.kind === 'collar' ? 0.06 : -0.15)) col.setHex(mixHex(f.skin, beard.color, beard.kind === 'collar' ? 0.9 : 0.7));
      else if (beard?.kind === 'stubble' && cy < -0.3 && cz > -0.3) col.setHex(mixHex(f.skin, beard.color, 0.2));
      else col.copy(skin);
    }
    for (let q = 0; q < 3; q++) {
      const vi = idx.getX(t + q);
      const k = vi * 3;
      if (isFace) {
        fp.push(pos[k], pos[k + 1], pos[k + 2]);
        fn.push(nrm.getX(vi), nrm.getY(vi), nrm.getZ(vi));
        fu.push((0.5 + dirs[k] * FACE_UV_SCALE) / nFrames, 0.5 + dirs[k + 1] * FACE_UV_SCALE);
      } else {
        bp.push(pos[k], pos[k + 1], pos[k + 2]);
        bn.push(nrm.getX(vi), nrm.getY(vi), nrm.getZ(vi));
        bc.push(col.r, col.g, col.b);
      }
    }
  }
  g.dispose();
  const back = new THREE.BufferGeometry();
  back.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
  back.setAttribute('normal', new THREE.Float32BufferAttribute(bn, 3));
  back.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
  const face = new THREE.BufferGeometry();
  face.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
  face.setAttribute('normal', new THREE.Float32BufferAttribute(fn, 3));
  face.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2));
  face.computeBoundingBox();
  face.computeBoundingSphere();
  return { back, face };
}

/** Bord (θ depuis le sommet) d'une coque de cheveux, interpolé avant ↔ côté ↔ arrière. */
interface Edge {
  front: number;
  side: number;
  back: number;
  /** Asymétrie avant (frange en biais). */
  tilt?: number;
}

function edgeAt(e: Edge, ph: number): number {
  const c = Math.cos(ph);
  let v = c >= 0 ? e.side + (e.front - e.side) * c : e.side + (e.back - e.side) * -c;
  if (e.tilt) v += e.tilt * Math.sin(ph) * Math.max(0, c);
  return v;
}

interface ShellOpts {
  start?: Edge;
  inflate: number;
  /** Évasement sous l'équateur (carré, cheveux longs). */
  flare?: number;
  /** Volume supplémentaire sur le dessus. */
  top?: number;
  /** Volume supplémentaire à l'arrière. */
  back?: number;
}

/** Coque de cheveux épousant le crâne déformé entre les bords `start` (défaut : sommet) et `end`. */
function hairShell(b: PartBuilder, s: HeadShape, color: number, end: Edge, o: ShellOpts): void {
  const nP = 20;
  const nT = 6;
  const pos: number[] = [];
  const v = new THREE.Vector3();
  const d = new THREE.Vector3();
  const spans: number[] = [];
  for (let i = 0; i <= nP; i++) {
    const ph = -PI + (2 * PI * i) / nP;
    spans.push(edgeAt(end, ph) - (o.start ? edgeAt(o.start, ph) : 0));
  }
  for (let j = 0; j <= nT; j++) {
    for (let i = 0; i <= nP; i++) {
      const ph = -PI + (2 * PI * i) / nP;
      const t0 = o.start ? edgeAt(o.start, ph) : 0;
      const t1 = edgeAt(end, ph);
      const th = t0 + (Math.max(t1, t0) - t0) * (j / nT);
      dirOf(th, ph, d);
      let infl = o.inflate;
      if (o.flare) infl += o.flare * Math.max(0, th - PI / 2) / (PI / 2);
      if (o.top) infl += o.top * Math.max(0, Math.cos(th)) ** 2;
      if (o.back) infl += o.back * Math.max(0, -d.z) * Math.max(0, d.y + 0.3);
      headPoint(s, d.x, d.y, d.z, v, infl);
      pos.push(v.x, v.y, v.z);
    }
  }
  const index: number[] = [];
  for (let j = 0; j < nT; j++) {
    for (let i = 0; i < nP; i++) {
      if (spans[i] < 0.03 || spans[i + 1] < 0.03) continue;
      const a = j * (nP + 1) + i;
      const c = a + nP + 1;
      if (!(j === 0 && !o.start)) index.push(a, c, a + 1);
      index.push(c, c + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  orientOutward(g);
  g.computeVertexNormals();
  b.add(g, color, 0, 0, 0);
}

/** Azimuts (degrés) des colonnes d'une coque de `hair.ts` : serrés devant, où se lit l'implantation. */
const COLS = [-180, -157, -134, -112, -90, -78, -68, -59, -50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50, 59, 68, 78, 90, 112, 134, 157, 180];

/** Coque d'une coiffure de `hair.ts`, colorée par facette : tempes, dessus clairsemé, mèches alternées. */
function shapedHair(b: PartBuilder, s: HeadShape, h: HairShape, spec: DriverSpec): void {
  const nT = 6;
  const n = COLS.length;
  const d = new THREE.Vector3();
  const v = new THREE.Vector3();
  const pos: number[] = [];
  for (let j = 0; j <= nT; j++)
    for (const deg of COLS) {
      const ph = (deg * PI) / 180;
      const th0 = (h.from ?? 0) * PI;
      const th = th0 + (Math.max(0, hairlineAt(h, ph) - th0) * j) / nT;
      dirOf(th, ph, d);
      // Bord haut d'une couronne : au ras du crâne.
      headPoint(s, d.x, d.y, d.z, v, h.from ? -0.012 + (hairVolumeAt(h, th, ph) + 0.012) * Math.min(1, (th - th0) * 4) : hairVolumeAt(h, th, ph));
      pos.push(v.x, v.y, v.z);
    }
  const index: number[] = [];
  const cols: number[] = [];
  for (let j = 0; j < nT; j++)
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      const mid = Math.abs(COLS[i] + COLS[i + 1]) / 2;
      let c = spec.hair;
      if (spec.hairTop !== undefined && mid < 100 && j < 4) c = spec.hairTop;
      if (spec.hairSide !== undefined && mid > 50 && j >= 3) c = mixHex(c, spec.hairSide, j === 3 ? 0.5 : 1);
      if (i % 2) c = mixHex(c, 0x000000, h.rows ? 0.4 : h.fine ? 0.03 : 0.08);
      if (j > 0 || h.from) {
        index.push(a, a + n, a + 1);
        cols.push(c);
      }
      index.push(a + n, a + n + 1, a + 1);
      cols.push(c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  orientOutward(g);
  g.computeVertexNormals();
  const flat = g.toNonIndexed();
  g.dispose();
  const rgb: number[] = [];
  const col = new THREE.Color();
  if (h.hang) {
    // Intérieur de la chevelure, visible derrière le cou (en retrait : son contour reste caché sous la coque).
    const inner: number[] = [];
    const at = (deg: number, j: number, out: number[]): void => {
      const ph = (deg * PI) / 180;
      const th = (hairlineAt(h, ph) * j) / nT;
      dirOf(th, ph, d);
      headPoint(s, d.x, d.y, d.z, v, hairVolumeAt(h, th, ph) - 0.13);
      out.push(v.x, v.y, v.z);
    };
    const back = [78, 112, 157, 203, 248, 282];
    for (let i = 0; i < back.length - 1; i++) {
      const [p0, p1] = [back[i], back[i + 1]].map((x) => (x > 180 ? x - 360 : x));
      for (const [p, j] of [[p0, 4], [p0, 6], [p1, 4], [p1, 4], [p0, 6], [p1, 6]] as const) at(p, j, inner);
    }
    const ig = new THREE.BufferGeometry();
    ig.setAttribute('position', new THREE.Float32BufferAttribute(inner, 3));
    b.add(ig, mixHex(spec.hair, 0x000000, 0.35), 0, 0, 0);
  }
  if (h.strands)
    for (const sx of [-1, 1]) {
      const path = strandPath(h.strands, sx, s.w);
      const N = 7;
      const at = (i: number, k: number, out: number[]): void => {
        const [x, y, z, rx, rz] = path[i];
        const a = (k / N) * 2 * PI;
        out.push(x + Math.sin(a) * rx, HEAD_CY + y, z + Math.cos(a) * rz);
      };
      // Une facette sur deux plus sombre : mèches lisses.
      for (const odd of [0, 1]) {
        const p: number[] = [];
        for (let i = 0; i < path.length - 1; i++)
          for (let k = odd; k < N; k += 2) for (const [a, c] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) at(i + a, k + c, p);
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        b.add(g, mixHex(spec.hair, 0x000000, odd * 0.1), 0, 0, 0);
      }
    }
  if (h.kick) {
    // Pointes en virgule, tournées vers le haut
    for (const sx of [-1, 1])
      for (const deg of [66, 104]) {
        const ph = (sx * deg * PI) / 180;
        const th = hairlineAt(h, ph) * 0.97;
        dirOf(th, ph, d);
        headPoint(s, d.x, d.y, d.z, v, hairVolumeAt(h, th, ph));
        b.cone(mixHex(spec.hair, 0x000000, deg > 90 ? 0.08 : 0), 0.075, 0.2, 6, v.x + sx * 0.04, v.y + 0.035, v.z, 0, 0, -sx * 1.05);
      }
  }
  if (h.curls === 'sides')
    for (const s1 of [-1, 1]) for (const [x, y, z, r] of [[0.8, 0.52, 0.2, 0.1], [0.96, 0.2, 0.1, 0.11], [0.93, -0.14, -0.12, 0.1]]) lump(b, s, mixHex(spec.hair, 0xffffff, 0.05), s1 * x, y, z, r, 1, 0.9, 1, 0.13, 0, 6, 4);
  else if (h.curls)
    for (const [x, y, z] of [[-0.62, 0.72, 0.35], [0.05, 0.95, 0.4], [0.66, 0.68, 0.35], [-0.95, 0.12, 0.12], [0.95, 0.12, 0.12]])
      lump(b, s, mixHex(spec.hair, 0xffffff, 0.05), x, y, z, 0.12, 1, 0.85, 1, 0.13, 0, 6, 4);
  for (const c of cols) {
    col.setHex(c);
    for (let q = 0; q < 3; q++) rgb.push(col.r, col.g, col.b);
  }
  flat.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  b.addRaw(flat);
}

/** Mèche / volume (ellipsoïde) posé sur le crâne dans la direction (x, y, z). */
function lump(b: PartBuilder, s: HeadShape, c: number, x: number, y: number, z: number, r: number, sx: number, sy: number, sz: number, inflate = 0.02, ry = 0, ws = 8, hs = 5): void {
  const d = new THREE.Vector3(x, y, z).normalize();
  const p = headPoint(s, d.x, d.y, d.z, new THREE.Vector3(), inflate);
  b.add(new THREE.SphereGeometry(r, ws, hs), c, p.x, p.y, p.z, 0, ry, 0, sx * s.w, sy, sz * s.d);
}

const P = PI;

function buildHair(b: PartBuilder, spec: DriverSpec, f: FaceSpec): void {
  const s = f.shape;
  const c = spec.hair;
  const tilt = spec.hairTilt ?? 0;
  const shape = HAIR_SHAPES[spec.hairStyle];
  if (shape) {
    shapedHair(b, s, shape, spec);
    return;
  }
  switch (spec.hairStyle) {
    case 'short':
      hairShell(b, s, c, { front: 0.3 * P, side: 0.52 * P, back: 0.63 * P, tilt }, { inflate: 0.045, top: 0.03 });
      break;
    case 'side': // raie sur le côté, mèche avant
      hairShell(b, s, c, { front: 0.29 * P, side: 0.52 * P, back: 0.63 * P, tilt }, { inflate: 0.05, top: 0.05 });
      lump(b, s, c, 0.3, 0.66, 0.66, 0.14, 1.35, 0.42, 0.6, 0.03, 0.35);
      lump(b, s, c, -0.2, 0.75, 0.6, 0.11, 1.2, 0.4, 0.6, 0.03, -0.3);
      break;
    case 'tousled': // coiffé-décoiffé
      hairShell(b, s, c, { front: 0.29 * P, side: 0.53 * P, back: 0.64 * P }, { inflate: 0.05, top: 0.05 });
      lump(b, s, c, -0.35, 0.85, 0.4, 0.11, 1, 0.7, 1, 0.06);
      lump(b, s, c, 0.05, 0.92, 0.38, 0.12, 1, 0.7, 1, 0.07);
      lump(b, s, c, 0.4, 0.8, 0.42, 0.11, 1, 0.7, 1, 0.06);
      lump(b, s, c, 0.1, 0.95, -0.2, 0.12, 1, 0.7, 1, 0.07);
      break;
    case 'wavy': {
      // Volumineux, ondulé, un peu en bataille ; volume réparti sur le pourtour (aucune boule au sommet).
      // Touffes en 7×4 pans (42 triangles) pour tenir le budget de 1 500 triangles par tête.
      hairShell(b, s, c, { front: 0.27 * P, side: 0.55 * P, back: 0.67 * P }, { inflate: 0.08, top: 0.09, back: 0.06 });
      for (const sx of [-1, 1]) {
        lump(b, s, c, sx * 0.78, 0.5, 0.3, 0.12, 0.75, 1.05, 1.15, 0.07, sx * 0.45, 7, 4); // vague sur la tempe
        lump(b, s, c, sx * 0.85, 0.25, -0.35, 0.13, 0.75, 1.1, 1.25, 0.06, 0, 7, 4); // volume derrière l'oreille
        lump(b, s, c, sx * 0.42, 0.78, 0.42, 0.13, 1.35, 0.5, 0.95, 0.09, sx * 0.35, 7, 4); // ondulation du dessus
      }
      // Mèche sur le front, tombant en biais.
      const m = headPoint(s, 0.12, 0.66, 0.74, new THREE.Vector3(), 0.05);
      b.add(new THREE.SphereGeometry(0.13, 8, 5), c, m.x, m.y, m.z, -0.35, 0, 0.5, 1.25 * s.w, 0.4, 0.55 * s.d);
      break;
    }
    case 'swept': // chevelure abondante rejetée en arrière
      hairShell(b, s, c, { front: 0.24 * P, side: 0.52 * P, back: 0.68 * P }, { inflate: 0.08, top: 0.16, back: 0.12 });
      lump(b, s, c, 0.55, 0.55, -0.2, 0.14, 0.8, 0.9, 1.3, 0.05);
      lump(b, s, c, -0.55, 0.55, -0.2, 0.14, 0.8, 0.9, 1.3, 0.05);
      break;
    case 'sweptFlat': // plaqué en arrière
      hairShell(b, s, c, { front: 0.25 * P, side: 0.5 * P, back: 0.66 * P }, { inflate: 0.04, top: 0.03, back: 0.06 });
      lump(b, s, c, 0, 0.35, -0.95, 0.15, 1.4, 0.8, 0.8, 0.04);
      break;
    case 'bob': // carré, frange
      hairShell(b, s, c, { front: 0.36 * P, side: 0.74 * P, back: 0.8 * P, tilt }, { inflate: 0.06, flare: 0.14, top: 0.04 });
      if (tilt !== 0) lump(b, s, c, -tilt * 1.5, 0.6, 0.8, 0.17, 1.55, 0.36, 0.45, 0.03, tilt * 2);
      break;
    case 'long': // aux épaules
      hairShell(b, s, c, { front: 0.34 * P, side: 0.86 * P, back: 0.92 * P, tilt }, { inflate: 0.06, flare: 0.2, top: 0.04 });
      for (const sx of [-1, 1]) lump(b, s, c, sx * 0.9, -0.55, -0.15, 0.15, 0.7, 1.6, 1.1, 0.18);
      break;
    case 'shaved': // crâne rasé : ombre de repousse à peine plus foncée que la peau
      hairShell(b, s, mixHex(f.skin, c, 0.3), { front: 0.3 * P, side: 0.5 * P, back: 0.62 * P }, { inflate: 0.024 });
      break;
    case 'receding': // front dégarni, couronne en fer à cheval
      hairShell(
        b,
        s,
        c,
        { front: 0.3 * P, side: 0.54 * P, back: 0.65 * P },
        { start: { front: 0.6 * P, side: 0.3 * P, back: 0.18 * P }, inflate: 0.035 },
      );
      break;
    case 'highForehead': // grand front, cheveux en arrière du sommet
      hairShell(b, s, c, { front: 0.15 * P, side: 0.5 * P, back: 0.63 * P }, { inflate: 0.035, top: 0.02 });
      break;
    case 'crop': // court et gonflé, mèche balayée, pattes devant l'oreille
      hairShell(b, s, c, { front: 0.31 * P, side: 0.57 * P, back: 0.68 * P, tilt }, { inflate: 0.08, top: 0.1, back: 0.08 });
      lump(b, s, c, -0.25, 0.72, 0.66, 0.17, 1.35, 0.5, 0.75, 0.0, -0.2, 8, 4);
      for (const sx of [-1, 1]) lump(b, s, c, sx * 0.93, 0.12, 0.2, 0.1, 0.55, 1.3, 0.8, 0.0, 0, 6, 4);
      break;
    case 'powdered': // cheveux poudrés en arrière, deux rouleaux par côté, queue nouée d'un ruban noir
      hairShell(b, s, c, { front: 0.25 * P, side: 0.46 * P, back: 0.68 * P }, { inflate: 0.06, top: 0.05, back: 0.06 });
      for (const sx of [-1, 1])
        for (const [y, r] of [[0.36, 0.07], [0.235, 0.062]] as const) {
          b.cyl(c, r, r, 0.24, 8, sx * (HEAD_R * s.w + 0.035), y, -0.02, P / 2);
          b.cyl(mixHex(c, 0x8a8478, 0.45), r * 0.5, r * 0.5, 0.25, 5, sx * (HEAD_R * s.w + 0.035), y, -0.02, P / 2);
        }
      b.sphere(c, 0.09, 0, 0.13, -0.36, 1, 1.1, 0.9, 7, 5);
      b.limb(c, 0.055, 0, 0.1, -0.38, 0, -0.16, -0.42, 7);
      b.box(DARK, 0.09, 0.07, 0.09, 0, 0.055, -0.39);
      for (const sx of [-1, 1]) b.box(DARK, 0.13, 0.09, 0.03, sx * 0.09, 0.06, -0.43, 0, 0, sx * 0.35);
      break;
  }
}

/** Tricorne : calotte et large bord relevé en trois pans, une pointe devant, galon doré. */
function tricorne(b: PartBuilder, s: HeadShape): void {
  const N = 18;
  const y0 = HEAD_CY + HEAD_R * s.h * 0.6;
  const rw = HEAD_R * s.w;
  const rd = HEAD_R * s.d;
  /** Point du bord : `t` = 0 au crâne, 1 au galon. */
  const at = (i: number, t: number, lift: number, out: number[]): void => {
    const ph = (i / N) * 2 * P;
    const tip = ((Math.cos(3 * ph) + 1) / 2) ** 1.4;
    const r = 0.92 + t * (0.2 + 0.52 * tip);
    out.push(Math.sin(ph) * r * rw, y0 + t * t * (0.2 - 0.12 * tip) + lift, Math.cos(ph) * r * rd);
  };
  const ring = (t0: number, t1: number, color: number): void => {
    const pos: number[] = [];
    for (let i = 0; i < N; i++)
      for (const [lift, flip] of [[0.012, false], [-0.012, true]] as const) {
        const q: number[][] = [[], [], [], []];
        at(i, t0, lift, q[0]);
        at(i, t1, lift, q[1]);
        at(i + 1, t1, lift, q[2]);
        at(i + 1, t0, lift, q[3]);
        for (const k of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) pos.push(...q[k]);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    b.add(g, color, 0, 0, 0);
  };
  ring(0, 0.9, 0x23232b);
  ring(0.9, 1, 0xf2c14e);
  b.add(new THREE.SphereGeometry(1, 10, 3, 0, 2 * P, 0, P / 2), 0x1d1d24, 0, y0 - 0.01, 0, 0, 0, 0, rw * 0.99, 0.25, rd * 0.99);
}

/** Bulle d'astronaute ouverte devant : col, arceau de tempe à tempe, nervure arrière, petite antenne. */
function bubble(b: PartBuilder, s: HeadShape): void {
  const R = 0.5;
  const glass = 0xa9dcf2;
  b.torus(0xf4f4f4, 0.27, 0.04, 3, 10, 0, -0.04, -0.03, P / 2);
  b.add(new THREE.TorusGeometry(R, 0.026, 3, 12, 1.44 * P).rotateZ(-0.22 * P), glass, 0, HEAD_CY, -0.06, 0, 0, 0, s.w, s.h, 1);
  b.add(new THREE.TorusGeometry(R, 0.02, 3, 7, 0.72 * P).rotateZ(-0.22 * P).rotateY(P / 2), glass, 0, HEAD_CY, -0.06, 0, 0, 0, 1, s.h, 1);
  for (const sx of [-1, 1]) b.cyl(0xc1440e, 0.055, 0.055, 0.06, 6, sx * R * s.w, HEAD_CY, -0.06, 0, 0, P / 2);
  b.limb(0x9aa0aa, 0.012, R * s.w, HEAD_CY, -0.06, R * s.w + 0.04, HEAD_CY + 0.34, -0.1, 4);
  b.sphere(0xc1440e, 0.035, R * s.w + 0.04, HEAD_CY + 0.36, -0.1, 1, 1, 1, 5, 3);
}

/** Chapeau de feutre noir : calotte pincée, ruban, large bord ondulé (plus bas devant et derrière). */
function fedora(b: PartBuilder, s: HeadShape): void {
  const N = 16;
  const y0 = HEAD_CY + HEAD_R * s.h * 0.56;
  const rw = HEAD_R * s.w;
  const rd = HEAD_R * s.d;
  const at = (i: number, t: number, lift: number, out: number[]): void => {
    const ph = (i / N) * 2 * P;
    const r = 0.88 + t * 0.78;
    out.push(Math.sin(ph) * r * rw, y0 + lift + t * t * (0.075 * Math.sin(ph) ** 2 - 0.035), Math.cos(ph) * r * rd);
  };
  for (const [t0, t1, color] of [[0, 0.92, 0x25252d], [0.92, 1, 0x3a3a45]] as const) {
    const pos: number[] = [];
    for (let i = 0; i < N; i++)
      for (const [lift, flip] of [[0.012, false], [-0.012, true]] as const) {
        const q: number[][] = [[], [], [], []];
        at(i, t0, lift, q[0]);
        at(i, t1, lift, q[1]);
        at(i + 1, t1, lift, q[2]);
        at(i + 1, t0, lift, q[3]);
        for (const k of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) pos.push(...q[k]);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    b.add(g, color, 0, 0, 0);
  }
  b.add(new THREE.CylinderGeometry(0.99, 1.04, 0.085, 12, 1, true), 0x0e0e13, 0, y0 + 0.045, 0, 0, 0, 0, rw, 1, rd);
  b.add(new THREE.CylinderGeometry(0.84, 0.98, 0.17, 12, 1, true), 0x25252d, 0, y0 + 0.165, 0, 0, 0, 0, rw, 1, rd);
  // Dessus pincé : deux bosses de part et d'autre du pli.
  for (const sx of [-1, 1]) b.add(new THREE.SphereGeometry(1, 7, 2, 0, 2 * P, 0, P / 2), 0x2b2b34, sx * rw * 0.36, y0 + 0.245, -0.01, 0, 0, 0, rw * 0.5, 0.075, rd * 0.82);
  b.add(new THREE.SphereGeometry(1, 8, 2, 0, 2 * P, 0, P / 2), 0x1c1c23, 0, y0 + 0.232, -0.01, 0, 0, 0, rw * 0.5, 0.05, rd * 0.8);
}

/** Bandeau de sport tricolore posé sur les cheveux, noué derrière. */
function headband(b: PartBuilder, s: HeadShape): void {
  const N = 20;
  const top: Edge = { front: 0.3 * P, side: 0.34 * P, back: 0.4 * P };
  const low: Edge = { front: 0.375 * P, side: 0.42 * P, back: 0.49 * P };
  const d = new THREE.Vector3();
  const v = new THREE.Vector3();
  const at = (i: number, t: number): readonly number[] => {
    const ph = -P + (2 * P * i) / N;
    dirOf(edgeAt(top, ph) * (1 - t) + edgeAt(low, ph) * t, ph, d);
    headPoint(s, d.x, d.y, d.z, v, 0.1);
    return [v.x, v.y, v.z];
  };
  for (const [k, color] of [0x2458b8, 0xf6f6f6, 0xe23b3b].entries()) {
    const pos: number[] = [];
    for (let i = 0; i < N; i++) {
      const [p, q, r, t] = [at(i, k / 3), at(i, (k + 1) / 3), at(i + 1, (k + 1) / 3), at(i + 1, k / 3)];
      pos.push(...p, ...q, ...r, ...p, ...r, ...t);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    b.add(g, color, 0, 0, 0);
  }
  const k = at(0, 0.5);
  b.sphere(0xf6f6f6, 0.05, 0, k[1], k[2] - 0.02, 1.1, 1, 0.8, 6, 4);
  for (const sx of [-1, 1]) b.box(sx < 0 ? 0x2458b8 : 0xe23b3b, 0.055, 0.17, 0.022, sx * 0.06, k[1] - 0.1, k[2] - 0.035, 0.15, 0, sx * 0.4);
}

function buildGlasses(b: PartBuilder, spec: DriverSpec, f: FaceSpec): void {
  if (!spec.glasses) return;
  const s = f.shape;
  const g = f.eyeGap;
  const p = new THREE.Vector3();
  const up = spec.glassesUp ? 0.6 : 0; // relevées sur le front
  // Petites lunettes portées bas sur le nez (Joly) : on regarde par-dessus.
  const drop = spec.glassesDrop ?? 0;
  const size = spec.glassesScale ?? 1;
  const lens: THREE.Vector3[] = [-1, 1].map((sx) => facePoint(s, sx * g * (up ? 0.85 : 1), 0.08 + up - drop, new THREE.Vector3(), up ? 0.1 : 0.07));
  const bridge = facePoint(s, 0, 0.1 + up - drop, new THREE.Vector3(), up ? 0.12 : 0.08);
  const temple = (sx: number) => headPoint(s, sx * 0.97, 0.1 + up * 0.35, 0.1, p, 0.04);
  switch (spec.glasses) {
    case 'round':
    case 'roundThin': {
      const t = (spec.glasses === 'round' ? 0.01 : 0.007) * (drop ? 1.5 : 1); // basses : petite monture épaisse
      const col = spec.glassesColor ?? DARK;
      for (const l of lens) b.add(new THREE.TorusGeometry(0.074, t, 3, 12), col, l.x, l.y, l.z, 0, 0, 0, 1.08 * size, 0.94 * size, 1);
      b.box(col, 0.07 + 0.148 * (1 - size), t * 1.3, t * 1.3, bridge.x, bridge.y, bridge.z);
      for (const sx of [-1, 1]) {
        const tp = temple(sx);
        const l = lens[sx < 0 ? 0 : 1];
        const from = new THREE.Vector3(l.x + sx * 0.076 * size, l.y + 0.01, l.z - 0.015);
        if (drop) {
          // La branche contourne la joue au lieu de la traverser.
          const m = headPoint(s, sx * 0.82, 0.03, 0.57, new THREE.Vector3(), 0.05);
          b.limb(col, t * 0.8, from.x, from.y, from.z, m.x, m.y, m.z, 4);
          from.copy(m);
        }
        b.limb(col, t * 0.8, from.x, from.y, from.z, tp.x, tp.y, tp.z, drop ? 4 : 3);
      }
      break;
    }
    case 'rect':
    case 'thin': {
      const thin = spec.glasses === 'thin';
      const col = spec.glassesColor ?? (thin ? 0x8c8f96 : DARK);
      const t = thin ? 0.008 : 0.013;
      // Tore à 4 pans tourné de 45° AVANT l'échelle (sinon losange penché) → monture rectangulaire.
      for (const l of lens) b.add(new THREE.TorusGeometry(0.085, t, 3, 4).rotateZ(Math.PI / 4), col, l.x, l.y, l.z, up ? -0.75 : 0, 0, 0, up ? 1 : 1.15, up ? 0.6 : 0.72, 1);
      b.box(col, 0.07, t * 1.2, t * 1.2, bridge.x, bridge.y + 0.005, bridge.z);
      for (const sx of [-1, 1]) {
        const tp = temple(sx);
        const l = lens[sx < 0 ? 0 : 1];
        b.limb(col, t * 0.8, l.x + sx * 0.09, l.y + 0.005, l.z - 0.02, tp.x, tp.y, tp.z, 3);
      }
      break;
    }
    case 'sun':
      for (const [i, l] of lens.entries()) {
        const sx = i === 0 ? -1 : 1;
        b.box(0x111317, 0.16, 0.09, 0.025, l.x, l.y, l.z + 0.005, 0, sx * 0.2, 0);
      }
      b.box(0x111317, 0.07, 0.022, 0.02, bridge.x, bridge.y + 0.02, bridge.z + 0.01);
      for (const sx of [-1, 1]) {
        const tp = temple(sx);
        const l = lens[sx < 0 ? 0 : 1];
        b.limb(0x111317, 0.01, l.x + sx * 0.08, l.y + 0.02, l.z - 0.02, tp.x, tp.y, tp.z, 3);
      }
      break;
  }
}

/** Construit la tête complète (repère tête). */
export function buildDriverHead(spec: DriverSpec, f: FaceSpec): HeadGeometries {
  const s = f.shape;
  const { back, face } = buildSkull(f);
  const b = new PartBuilder();
  b.addRaw(back);

  // Nez en relief (légèrement plus rosé que la peau pour être lisible de face comme de profil)
  const noseC = mixHex(f.skin, 0xc86a50, 0.12);
  const np = facePoint(s, 0, -0.1, new THREE.Vector3());
  const nz = f.nose;
  if (nz.ridge) {
    // Longue arête, d'entre les yeux jusqu'au bout du nez, nettement en avant de profil.
    b.add(new THREE.SphereGeometry(1, 8, 6), noseC, 0, np.y + 0.022, np.z - 0.002, -0.36, 0, 0, 0.027 * nz.w, 0.066 * nz.l, 0.036 * nz.p);
    b.sphere(noseC, 0.032 * nz.w, 0, np.y - 0.032 * nz.l, np.z + 0.017 * nz.p, 1.1, 0.8, 1.2, 7, 5);
  } else {
    b.add(new THREE.SphereGeometry(1, 8, 6), noseC, np.x, np.y + 0.005, np.z - 0.012, -0.3, 0, 0, 0.034 * nz.w, 0.06 * nz.l, 0.035 * nz.p);
    b.sphere(noseC, 0.032 * nz.w, np.x, np.y - 0.03 * nz.l, np.z + 0.012 * nz.p, 1.15, 0.85, 0.9, 7, 5);
  }
  if (f.doubleChin) {
    const c = headPoint(s, 0, -0.93, 0.37, new THREE.Vector3());
    b.add(new THREE.SphereGeometry(1, 10, 5), f.skin, 0, c.y + 0.012, c.z - 0.02, 0, 0, 0, 0.17, 0.05 * f.doubleChin, 0.1);
  }

  // Oreilles (inutiles sous les rouleaux de la coiffure poudrée ou sous des cheveux qui les couvrent)
  const ep = new THREE.Vector3();
  for (const sx of hairCoversEars(spec.hairStyle) ? [] : [-1, 1]) {
    headPoint(s, sx, 0.02, -0.04, ep);
    b.add(new THREE.SphereGeometry(1, 8, 5), f.skin, ep.x + sx * 0.01, ep.y, ep.z, 0, sx * 0.35, 0, 0.035 * f.ears, 0.085 * f.ears, 0.06 * f.ears);
    b.add(new THREE.SphereGeometry(1, 6, 4), mixHex(f.skin, 0x8a3a2a, 0.2), ep.x + sx * 0.035, ep.y, ep.z + 0.012, 0, sx * 0.35, 0, 0.012 * f.ears, 0.05 * f.ears, 0.03 * f.ears);
  }

  buildHair(b, spec, f);
  buildGlasses(b, spec, f);
  if (spec.hat === 'tricorne') tricorne(b, s);
  else if (spec.hat === 'bubble') bubble(b, s);
  else if (spec.hat === 'headband') headband(b, s);
  else if (spec.hat === 'fedora') fedora(b, s);
  spec.headAccessory?.(b);
  return { head: b.build(), face };
}
