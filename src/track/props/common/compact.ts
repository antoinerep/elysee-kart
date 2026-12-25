/**
 * Outils communs aux villes — maillages fixes moins lourds en mémoire. Un sommet fusionné pèse 36 octets (position,
 * normale et couleur en flottants) et chaque face plate répète les siens. Ici : normale et couleur sur 4 octets,
 * sommets identiques partagés par un index. L'image ne change pas (écart de couleur ≤ 1/510, de normale ≤ 0,4°).
 */
import * as THREE from 'three';
import type { Steps } from '../../../core/steps';
import { cullByRange } from './sectors';

/** Nombre de sommets déjà gardés auxquels chaque sommet est comparé : une face, ou deux pans voisins. */
const WINDOW = 8;

/**
 * Compacte la géométrie des maillages `mesh` et `twins` (qui la partagent). À appeler en tout dernier (après `cullByRange`, dont les plages restent valables :
 * l'ordre des triangles ne bouge pas). Les positions restent en flottants, donc lisibles et modifiables sur place.
 */
export function compactMesh(mesh: THREE.Mesh, ...twins: THREE.Mesh[]): void {
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const P = src.getAttribute('position').array as Float32Array;
  const n = P.length / 3;
  /** Trois composantes sur quatre octets, lues ensuite comme un seul entier : comparaison et copie rapides. */
  const pack = (name: 'normal' | 'color'): { ints: Int32Array; signed: boolean } => {
    const f = src.getAttribute(name).array as Float32Array;
    const signed = name === 'normal';
    const max = signed ? 127 : 255;
    const bytes = signed ? new Int8Array(n * 4) : new Uint8Array(n * 4);
    for (let i = 0, o = 0; i < n * 3; i += 3, o += 4) {
      bytes[o] = Math.round(Math.min(1, f[i]) * max);
      bytes[o + 1] = Math.round(Math.min(1, f[i + 1]) * max);
      bytes[o + 2] = Math.round(Math.min(1, f[i + 2]) * max);
    }
    return { ints: new Int32Array(bytes.buffer), signed };
  };
  const nor = pack('normal');
  const col = pack('color');
  const N = nor.ints;
  const C = col.ints;
  const others = Object.keys(src.attributes).filter((k) => k !== 'position' && k !== 'normal' && k !== 'color');
  const extra = others.map((k) => src.getAttribute(k) as THREE.BufferAttribute);
  const same = (i: number, j: number): boolean => {
    if (N[i] !== N[j] || C[i] !== C[j] || P[i * 3] !== P[j * 3] || P[i * 3 + 1] !== P[j * 3 + 1] || P[i * 3 + 2] !== P[j * 3 + 2]) return false;
    for (let q = 0; q < extra.length; q++) {
      const { array, itemSize: k } = extra[q];
      for (let c = 0; c < k; c++) if (Math.abs(array[i * k + c] - array[j * k + c]) > 1e-5) return false;
    }
    return true;
  };
  const keep = new Uint32Array(n);
  const order = new Uint32Array(n);
  let m = 0;
  for (let i = 0; i < n; i++) {
    let j = m - 1;
    const stop = Math.max(0, m - WINDOW);
    while (j >= stop && !same(i, keep[j])) j--;
    if (j < stop) keep[(j = m++)] = i;
    order[i] = j;
  }
  const g = new THREE.BufferGeometry();
  const take = ({ array, itemSize: k, normalized }: THREE.BufferAttribute): THREE.BufferAttribute => {
    const to = new (array.constructor as new (n: number) => THREE.TypedArray)(m * k);
    for (let i = 0; i < m; i++) for (let c = 0; c < k; c++) to[i * k + c] = array[keep[i] * k + c];
    return new THREE.BufferAttribute(to, k, normalized);
  };
  g.setAttribute('position', take(src.getAttribute('position') as THREE.BufferAttribute));
  for (const [name, { ints, signed }] of [['normal', nor], ['color', col]] as const) {
    const to = new Int32Array(m);
    for (let i = 0; i < m; i++) to[i] = ints[keep[i]];
    const bytes = signed ? new Int8Array(to.buffer) : new Uint8Array(to.buffer);
    g.setAttribute(name, new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(bytes, 4), 3, 0, true));
  }
  others.forEach((k, q) => g.setAttribute(k, take(extra[q])));
  g.setIndex(new THREE.BufferAttribute(m > 65535 ? order : new Uint16Array(order), 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  mesh.geometry.dispose();
  mesh.geometry = g;
  for (const t of twins) t.geometry = g;
}

/**
 * Dernière passe d'une ville, variante comprise (nuit et pluie retouchent les sommets avant) : chaque maillage nommé dans
 * `cells` (tous ses secteurs) n'est dessiné que sur sa plage visible, puis sa géométrie est compactée. Valeur : côté des
 * cases (m), ou `Infinity` pour compacter sans découper : calques de route, relevés plus tard dans les virages (bankDrape.ts), dont
 * les cases seraient fausses. `twice` : noms des maillages d'un seul tenant, coupés en deux plages (un appel de plus au pire par passe).
 */
export function* lightenMeshes(root: THREE.Object3D, cells: Readonly<Record<string, number>>, twice: ReadonlyArray<string> = []): Steps<void> {
  const list: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !(o as THREE.InstancedMesh).isInstancedMesh && cells[m.name]) list.push(m);
  });
  for (const mesh of list) {
    yield;
    const [m, ...twins] = cullByRange(mesh, cells[mesh.name], twice.includes(mesh.name));
    yield;
    compactMesh(m, ...twins);
  }
}
