/**
 * Outils communs aux villes — allègement des maillages extrudés le long de la piste. TrackBuilder pose un quad tous
 * les ~1,1 m, même en ligne droite : on soude les quads voisins de même couleur tant que l'écart avec la surface
 * d'origine reste sous `eps`. Seul l'affichage change (le sol et les murs physiques viennent de la spline).
 * À appeler avant `createGroundDetail().applyTrack` (qui calcule ses coordonnées aux sommets) et avant la découpe.
 */
import * as THREE from 'three';
import { runSteps, type Steps } from '../../../core/steps';

export function weldStrips(geo: THREE.BufferGeometry, maxLen = 24, eps = 0.003): void {
  runSteps(weldSteps(geo, maxLen, eps));
}

/** `weldStrips`, par étapes : la géométrie n'est modifiée qu'à la dernière. */
export function* weldSteps(geo: THREE.BufferGeometry, maxLen = 24, eps = 0.003): Steps<void> {
  const names = Object.keys(geo.attributes);
  const P = geo.getAttribute('position').array as Float32Array;
  const N = geo.getAttribute('normal').array as Float32Array;
  const K = geo.getAttribute('color').array as Float32Array;
  const n = Math.floor(P.length / 9);
  const same = (i: number, j: number): boolean => Math.abs(P[i * 3] - P[j * 3]) + Math.abs(P[i * 3 + 1] - P[j * 3 + 1]) + Math.abs(P[i * 3 + 2] - P[j * 3 + 2]) < 1e-4;
  // sommets confondus (à 2 mm près) → même numéro ; clés entières, bien plus rapides que des chaînes
  const columns = new Map<number, number[]>();
  let ids = 0;
  const key = (i: number): number => {
    const xz = Math.round(P[i * 3] * 500) * 4194304 + Math.round(P[i * 3 + 2] * 500);
    const y = Math.round(P[i * 3 + 1] * 500);
    const col = columns.get(xz);
    if (!col) {
      columns.set(xz, [y, ids]);
      return ids++;
    }
    for (let k = 0; k < col.length; k += 2) if (col[k] === y) return col[k + 1];
    col.push(y, ids);
    return ids++;
  };
  const edge = (a: number, b: number): number => a * 4194304 + b;
  /** Quads (indices de sommets dans l'ordre du contour) et triangles isolés. */
  const quads: number[][] = [];
  const out: number[] = [];
  for (let t = 0; t < n; t++) {
    const i = t * 3;
    if (t + 1 < n && same(i, i + 3)) {
      if (same(i + 2, i + 4)) {
        quads.push([i, i + 1, i + 2, i + 5]);
        t++;
        continue;
      }
      if (same(i + 1, i + 5)) {
        quads.push([i, i + 4, i + 5, i + 2]);
        t++;
        continue;
      }
    }
    out.push(i, i + 1, i + 2);
  }
  yield;
  // arête orientée → quad et côté : la voisine d'un quad porte la même arête en sens inverse
  const edges = new Map<number, number>();
  const keys = quads.map((q) => q.map(key));
  quads.forEach((_, k) => {
    for (let e = 0; e < 4; e++) edges.set(edge(keys[k][e], keys[k][(e + 1) % 4]), k * 4 + e);
  });
  yield;
  const alike = (a: number, b: number): boolean =>
    Math.abs(K[a * 3] - K[b * 3]) + Math.abs(K[a * 3 + 1] - K[b * 3 + 1]) + Math.abs(K[a * 3 + 2] - K[b * 3 + 2]) < 1e-3 &&
    N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2] > 0.9995;
  const off = (i: number, a: number, b: number): number => {
    const dx = P[b * 3] - P[a * 3];
    const dy = P[b * 3 + 1] - P[a * 3 + 1];
    const dz = P[b * 3 + 2] - P[a * 3 + 2];
    const px = P[i * 3] - P[a * 3];
    const py = P[i * 3 + 1] - P[a * 3 + 1];
    const pz = P[i * 3 + 2] - P[a * 3 + 2];
    const l2 = dx * dx + dy * dy + dz * dz || 1;
    const u = (px * dx + py * dy + pz * dz) / l2;
    return Math.hypot(px - dx * u, py - dy * u, pz - dz * u);
  };
  const used = new Uint8Array(quads.length);
  /** Prolonge le quad `k` par son côté `e` ; renvoie les quads avalés et la nouvelle arête. */
  const extend = (k: number, e: number): { eaten: number[]; b: number; c: number } => {
    const q = quads[k];
    const a = q[(e + 3) % 4];
    const d = q[(e + 2) % 4];
    let b = q[e];
    let c = q[(e + 1) % 4];
    // contour a → b (côté 1), d → c (côté 2) ; l'arête b-c avance
    const mids: number[] = [];
    const eaten: number[] = [];
    let kb = keys[k][e];
    let kc = keys[k][(e + 1) % 4];
    for (;;) {
      const hit = edges.get(edge(kc, kb));
      if (hit === undefined) break;
      const j = hit >> 2;
      const f = hit & 3;
      if (used[j] || j === k || !alike(q[0], quads[j][0])) break;
      const nb = quads[j][(f + 2) % 4];
      const nc = quads[j][(f + 3) % 4];
      // arête d'entrée c→b (f), puis b→nb, nb→nc, nc→c
      if (Math.hypot(P[nb * 3] - P[a * 3], P[nb * 3 + 2] - P[a * 3 + 2], P[nb * 3 + 1] - P[a * 3 + 1]) > maxLen) break;
      mids.push(b, c);
      let ok = true;
      for (let m = 0; m < mids.length && ok; m += 2) ok = off(mids[m], a, nb) < eps && off(mids[m + 1], d, nc) < eps;
      if (!ok) break;
      eaten.push(j);
      b = nb;
      c = nc;
      kb = keys[j][(f + 2) % 4];
      kc = keys[j][(f + 3) % 4];
      if (eaten.length > 40) break;
    }
    return { eaten, b, c };
  };
  for (let k = 0; k < quads.length; k++) {
    if (used[k]) continue;
    used[k] = 1;
    let best = { eaten: [] as number[], b: 0, c: 0 };
    let side = -1;
    for (let e = 0; e < 4; e++) {
      const r = extend(k, e);
      if (r.eaten.length > best.eaten.length) {
        best = r;
        side = e;
      }
    }
    const q = quads[k].slice();
    if (side >= 0) {
      for (const j of best.eaten) used[j] = 1;
      q[side] = best.b;
      q[(side + 1) % 4] = best.c;
    }
    out.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  yield;
  for (const name of names) {
    const src = geo.getAttribute(name) as THREE.BufferAttribute;
    const s = src.itemSize;
    const arr = new Float32Array(out.length * s);
    for (let i = 0; i < out.length; i++) for (let c = 0; c < s; c++) arr[i * s + c] = src.array[out[i] * s + c];
    geo.setAttribute(name, new THREE.BufferAttribute(arr, s));
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

/** Retire les triangles aplatis (surface nulle, donc jamais dessinés) d'une géométrie sans index. */
export function dropFlat(geo: THREE.BufferGeometry): void {
  if (geo.index || geo.groups.length > 1) return;
  const p = geo.getAttribute('position');
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const keep: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    if (b.cross(c).lengthSq() > 1e-10) keep.push(i, i + 1, i + 2);
  }
  if (keep.length === p.count) return;
  for (const [name, attr] of Object.entries(geo.attributes) as Array<[string, THREE.BufferAttribute]>) {
    const n = attr.itemSize;
    const out = new (attr.array.constructor as Float32ArrayConstructor)(keep.length * n);
    keep.forEach((v, k) => {
      for (let j = 0; j < n; j++) out[k * n + j] = attr.array[v * n + j];
    });
    geo.setAttribute(name, new THREE.BufferAttribute(out, n, attr.normalized));
  }
}
