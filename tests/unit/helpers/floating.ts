/**
 * Ce qu'une coque peut heurter : tous les triangles d'un circuit qui dépassent de l'eau sous une hauteur donnée, réduits à
 * leur emprise au sol et rangés par cases. Quais, piles de pont, bouées, barques amarrées et pieux y sont d'office.
 */
import * as THREE from 'three';

/** Ce qui dépasse de moins (m) au-dessus de l'eau est ignoré : rides, reflets, nappe d'eau. */
const RIPPLE = 0.25;
const CELL = 8;

export interface Hull {
  /** Emprise au sol (repère local, m). */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface Floating {
  /** Emprises (x, z, x, z…) des triangles, coupés entre l'eau et `top`. */
  polys: number[][];
  /** Maillage d'origine de chaque emprise. */
  names: string[];
  cells: Map<number, number[]>;
}

const key = (i: number, k: number): number => (i + 4096) * 8192 + k + 4096;

/** Coupe un polygone 3D (x, y, z…) par le plan y = `h` ; garde le dessus (`s` = 1) ou le dessous (−1). */
function clipY(p: number[], h: number, s: 1 | -1): number[] {
  const out: number[] = [];
  for (let i = 0; i < p.length; i += 3) {
    const j = (i + 3) % p.length;
    const a = (p[i + 1] - h) * s;
    const b = (p[j + 1] - h) * s;
    if (a >= 0) out.push(p[i], p[i + 1], p[i + 2]);
    if (a >= 0 !== b >= 0) {
      const f = a / (a - b);
      out.push(p[i] + (p[j] - p[i]) * f, h, p[i + 2] + (p[j + 2] - p[i + 2]) * f);
    }
  }
  return out;
}

/** Emprises du décor entre l'eau (`waterY`) et `top`, dans le rectangle `area` ; `skip` écarte les bateaux mobiles. */
export function floatingObjects(root: THREE.Object3D, waterY: number, top: number, area: THREE.Box2, skip: (mesh: THREE.Mesh) => boolean): Floating {
  const out: Floating = { polys: [], names: [], cells: new Map() };
  const m = new THREE.Matrix4();
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const low = waterY + RIPPLE;
  const box = new THREE.Box3();
  root.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isMesh || skip(mesh)) return;
    const pos = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.index;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const n = index ? index.count : pos.count;
    for (let inst = 0; inst < (mesh.isInstancedMesh ? mesh.count : 1); inst++) {
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(inst, m);
        m.premultiply(mesh.matrixWorld);
      } else m.copy(mesh.matrixWorld);
      box.copy(mesh.geometry.boundingBox as THREE.Box3).applyMatrix4(m);
      if (box.min.y > top || box.max.y < low || box.min.x > area.max.x || box.max.x < area.min.x || box.min.z > area.max.y || box.max.z < area.min.y) continue;
      for (let t = 0; t < n; t += 3) {
        for (let c = 0; c < 3; c++) v[c].fromBufferAttribute(pos, index ? index.getX(t + c) : t + c).applyMatrix4(m);
        const [a, b, c] = v;
        if (Math.min(a.y, b.y, c.y) > top || Math.max(a.y, b.y, c.y) < low) continue;
        if (Math.max(a.x, b.x, c.x) < area.min.x || Math.min(a.x, b.x, c.x) > area.max.x || Math.max(a.z, b.z, c.z) < area.min.y || Math.min(a.z, b.z, c.z) > area.max.y) continue;
        const p = clipY(clipY([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z], low, 1), top, -1);
        if (p.length < 6) continue;
        const flat: number[] = [];
        let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
        for (let i = 0; i < p.length; i += 3) {
          flat.push(p[i], p[i + 2]);
          x0 = Math.min(x0, p[i]);
          x1 = Math.max(x1, p[i]);
          z0 = Math.min(z0, p[i + 2]);
          z1 = Math.max(z1, p[i + 2]);
        }
        const id = out.polys.push(flat) - 1;
        out.names.push(mesh.name);
        for (let i = Math.floor(Math.max(x0, area.min.x) / CELL); i <= Math.floor(Math.min(x1, area.max.x) / CELL); i++)
          for (let k = Math.floor(Math.max(z0, area.min.y) / CELL); k <= Math.floor(Math.min(z1, area.max.y) / CELL); k++) {
            const cell = out.cells.get(key(i, k));
            if (cell) cell.push(id);
            else out.cells.set(key(i, k), [id]);
          }
      }
    }
  });
  return out;
}

/** Quatre coins (x, z…) d'une coque élargie de `margin`, placée par `m`. */
export function corners(h: Hull, m: THREE.Matrix4, margin: number): number[] {
  const e = m.elements;
  const out: number[] = [];
  for (const [x, z] of [[h.x0 - margin, h.z0 - margin], [h.x1 + margin, h.z0 - margin], [h.x1 + margin, h.z1 + margin], [h.x0 - margin, h.z1 + margin]]) out.push(e[0] * x + e[8] * z + e[12], e[2] * x + e[10] * z + e[14]);
  return out;
}

/** Deux polygones convexes se touchent-ils ? (axes séparateurs) */
export function overlap(p: number[], q: number[]): boolean {
  for (const [a, b] of [[p, q], [q, p]]) {
    for (let i = 0; i < a.length; i += 2) {
      const j = (i + 2) % a.length;
      const nx = a[j + 1] - a[i + 1];
      const nz = a[i] - a[j];
      if (nx * nx + nz * nz < 1e-12) continue;
      let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (let k = 0; k < a.length; k += 2) {
        const d = a[k] * nx + a[k + 1] * nz;
        a0 = Math.min(a0, d);
        a1 = Math.max(a1, d);
      }
      for (let k = 0; k < b.length; k += 2) {
        const d = b[k] * nx + b[k + 1] * nz;
        b0 = Math.min(b0, d);
        b1 = Math.max(b1, d);
      }
      if (a1 < b0 || b1 < a0) return false;
    }
  }
  return true;
}

/** Première emprise touchée par le quadrilatère `quad`, ou −1. */
export function hit(f: Floating, quad: number[]): number {
  const xs = [quad[0], quad[2], quad[4], quad[6]];
  const zs = [quad[1], quad[3], quad[5], quad[7]];
  for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++)
    for (let k = Math.floor(Math.min(...zs) / CELL); k <= Math.floor(Math.max(...zs) / CELL); k++)
      for (const id of f.cells.get(key(i, k)) ?? []) if (overlap(quad, f.polys[id])) return id;
  return -1;
}

/** Sommets (x, y, z…) de tous les triangles d'un circuit, sauf ceux des maillages écartés. */
export function worldTriangles(root: THREE.Object3D, skip: (mesh: THREE.Mesh) => boolean): Float32Array {
  const out: number[] = [];
  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  root.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isMesh || skip(mesh)) return;
    const pos = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.index;
    for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(i, m);
        m.premultiply(mesh.matrixWorld);
      } else m.copy(mesh.matrixWorld);
      for (let k = 0; k < (index ? index.count : pos.count); k++) {
        v.fromBufferAttribute(pos, index ? index.getX(k) : k).applyMatrix4(m);
        out.push(v.x, v.y, v.z);
      }
    }
  });
  return new Float32Array(out);
}

/** Un triangle coupe-t-il le segment de `a` à `b` ? */
export function blocked(tris: Float32Array, a: THREE.Vector3, b: THREE.Vector3): boolean {
  const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
  const [x0, x1, z0, z1] = [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z)];
  const F = tris;
  for (let i = 0; i < F.length; i += 9) {
    const [ax, az, bx, bz, cx, cz] = [F[i], F[i + 2], F[i + 3], F[i + 5], F[i + 6], F[i + 8]];
    if ((ax < x0 && bx < x0 && cx < x0) || (ax > x1 && bx > x1 && cx > x1) || (az < z0 && bz < z0 && cz < z0) || (az > z1 && bz > z1 && cz > z1)) continue;
    const ay = F[i + 1];
    const [ex, ey, ez] = [bx - ax, F[i + 4] - ay, bz - az];
    const [fx, fy, fz] = [cx - ax, F[i + 7] - ay, cz - az];
    const [px, py, pz] = [dy * fz - dz * fy, dz * fx - dx * fz, dx * fy - dy * fx];
    const det = ex * px + ey * py + ez * pz;
    if (Math.abs(det) < 1e-9) continue;
    const [sx, sy, sz] = [a.x - ax, a.y - ay, a.z - az];
    const u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) continue;
    const [qx, qy, qz] = [sy * ez - sz * ey, sz * ex - sx * ez, sx * ey - sy * ex];
    const w = (dx * qx + dy * qy + dz * qz) / det;
    if (w < 0 || u + w > 1) continue;
    const h = (fx * qx + fy * qy + fz * qz) / det;
    if (h > 0.01 && h < 0.99) return true;
  }
  return false;
}
