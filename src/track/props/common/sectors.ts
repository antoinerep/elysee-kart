/**
 * Outils communs aux villes — découpe en secteurs : un gros maillage fusionné est toujours dessiné en entier, et
 * une seconde fois dans la passe d'ombres. Découpé en carrés de `cell` mètres, Three.js écarte ce qui est derrière
 * la caméra et tout ce qui est hors de la petite zone d'ombre (± 38 m) : moins de triangles pour quelques draw
 * calls en plus. À appeler en dernier, une fois le circuit complet (les raccourcis retouchent `structures`).
 */
import * as THREE from 'three';
import { pickTriangles } from './groundDetail';

/** Remplace `mesh` par ses secteurs (même nom, même matériau, mêmes réglages). Renvoie les maillages créés. */
export function splitIntoSectors(mesh: THREE.Mesh, cell: number, minTris = 400): THREE.Mesh[] {
  const parent = mesh.parent;
  const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const pos = geo.getAttribute('position');
  if (!parent || pos.count / 3 < minTris * 2) return [mesh];
  const cells = new Map<number, number[]>();
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const key = (Math.floor(x / cell) + 512) * 1024 + Math.floor(z / cell) + 512;
    const list = cells.get(key);
    if (list) list.push(i);
    else cells.set(key, [i]);
  }
  // les secteurs presque vides rejoignent le secteur rempli le plus proche
  const groups = [...cells.entries()].sort((a, b) => b[1].length - a[1].length);
  const kept: Array<[number, number[]]> = [];
  for (const [key, list] of groups) {
    if (list.length >= minTris || kept.length === 0) kept.push([key, list]);
    else {
      let best = kept[0];
      let bd = Infinity;
      for (const k of kept) {
        const d = Math.hypot(Math.floor(k[0] / 1024) - Math.floor(key / 1024), (k[0] % 1024) - (key % 1024));
        if (d < bd) {
          bd = d;
          best = k;
        }
      }
      for (const i of list) best[1].push(i);
    }
  }
  const at = parent.children.indexOf(mesh);
  const out = kept.map(([, list]) => {
    const g = new THREE.BufferGeometry();
    for (const name of Object.keys(geo.attributes)) g.setAttribute(name, pickTriangles(geo.getAttribute(name) as THREE.BufferAttribute, list));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mesh.material);
    m.name = mesh.name;
    m.castShadow = mesh.castShadow;
    m.receiveShadow = mesh.receiveShadow;
    m.renderOrder = mesh.renderOrder;
    Object.assign(m.userData, mesh.userData);
    return m;
  });
  parent.remove(mesh);
  parent.add(...out);
  // garde l'ordre d'origine des enfants (le premier `getObjectByName` reste valable)
  const added = parent.children.splice(parent.children.length - out.length, out.length);
  parent.children.splice(at, 0, ...added);
  mesh.geometry.dispose();
  return out;
}

/**
 * Même découpe pour un InstancedMesh (géométrie, matériau et attributs par instance conservés). Les maillages mis à
 * jour image par image (circulation…) ne doivent pas passer par ici.
 */
export function splitInstances(mesh: THREE.InstancedMesh, cell: number, boundsMargin = 0): THREE.InstancedMesh[] {
  const parent = mesh.parent;
  const groups = new Map<string, number[]>();
  const e = mesh.instanceMatrix.array;
  for (let i = 0; i < mesh.count; i++) {
    const key = `${Math.floor(e[i * 16 + 12] / cell)},${Math.floor(e[i * 16 + 14] / cell)}`;
    const g = groups.get(key);
    if (g) g.push(i);
    else groups.set(key, [i]);
  }
  if (!parent || groups.size < 2) return [mesh];
  const src = mesh.geometry;
  const instanced = Object.keys(src.attributes).filter((k) => (src.getAttribute(k) as THREE.InstancedBufferAttribute).isInstancedBufferAttribute);
  const m4 = new THREE.Matrix4();
  const c = new THREE.Color();
  const out: THREE.InstancedMesh[] = [];
  for (const list of groups.values()) {
    let geo = src;
    if (instanced.length > 0) {
      // attributs de sommets partagés ; seuls les attributs par instance sont copiés
      geo = new THREE.BufferGeometry();
      for (const k of Object.keys(src.attributes)) {
        const a = src.getAttribute(k) as THREE.BufferAttribute;
        if (!instanced.includes(k)) geo.setAttribute(k, a);
        else {
          const arr = new Float32Array(list.length * a.itemSize);
          list.forEach((i, j) => arr.set((a.array as Float32Array).subarray(i * a.itemSize, (i + 1) * a.itemSize), j * a.itemSize));
          geo.setAttribute(k, new THREE.InstancedBufferAttribute(arr, a.itemSize));
        }
      }
    }
    const m = new THREE.InstancedMesh(geo, mesh.material, list.length);
    m.name = mesh.name;
    m.castShadow = mesh.castShadow;
    m.receiveShadow = mesh.receiveShadow;
    list.forEach((i, j) => {
      mesh.getMatrixAt(i, m4);
      m.setMatrixAt(j, m4);
      if (mesh.instanceColor) {
        mesh.getColorAt(i, c);
        m.setColorAt(j, c);
      }
    });
    m.computeBoundingSphere();
    if (m.boundingSphere) m.boundingSphere.radius += boundsMargin;
    out.push(m);
  }
  const at = parent.children.indexOf(mesh);
  parent.remove(mesh);
  parent.add(...out);
  const added = parent.children.splice(parent.children.length - out.length, out.length);
  parent.children.splice(at, 0, ...added);
  return out;
}

/**
 * Ne dessine `object` (coordonnées monde) que si la caméra est à moins de `dist` m du point (x, z) : foule ou manège
 * d'un quartier, cachés par les immeubles vus de l'autre bout du circuit. Le choix est fait par le moteur de rendu
 * (THREE.LOD) : aucun code ni allocation par image. Renvoie l'objet à ajouter au décor.
 */
export function cullBeyond(object: THREE.Object3D, x: number, z: number, dist: number): THREE.LOD {
  const lod = new THREE.LOD();
  lod.name = `${object.name}:lod`;
  lod.position.set(x, 0, z);
  const inner = new THREE.Group();
  inner.position.set(-x, 0, -z);
  inner.add(object);
  lod.addLevel(inner, 0);
  lod.addLevel(new THREE.Object3D(), dist);
  return lod;
}

/**
 * Fond de petits InstancedMesh (bancs, ifs, étals : quelques dizaines d'exemplaires légers) dans un maillage fusionné
 * de même matériau visuel (couleurs de sommets) : un draw call de moins par famille. À appeler avant la découpe.
 */
export function bakeInstances(target: THREE.Mesh, meshes: ReadonlyArray<THREE.InstancedMesh>): void {
  const names = ['position', 'normal', 'color'] as const;
  const extra: Record<(typeof names)[number], number[]> = { position: [], normal: [], color: [] };
  const m = new THREE.Matrix4();
  const nm = new THREE.Matrix3();
  const v = new THREE.Vector3();
  const tint = new THREE.Color(1, 1, 1);
  for (const mesh of meshes) {
    const g = mesh.geometry;
    const at = g.index;
    const n = at ? at.count : g.getAttribute('position').count;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      nm.getNormalMatrix(m);
      if (mesh.instanceColor) mesh.getColorAt(i, tint);
      else tint.setRGB(1, 1, 1);
      for (let k = 0; k < n; k++) {
        const j = at ? at.getX(k) : k;
        v.fromBufferAttribute(g.getAttribute('position'), j).applyMatrix4(m);
        extra.position.push(v.x, v.y, v.z);
        v.fromBufferAttribute(g.getAttribute('normal'), j).applyMatrix3(nm).normalize();
        extra.normal.push(v.x, v.y, v.z);
        v.fromBufferAttribute(g.getAttribute('color'), j);
        extra.color.push(v.x * tint.r, v.y * tint.g, v.z * tint.b);
      }
    }
    mesh.removeFromParent();
    g.dispose();
  }
  for (const name of names) {
    const src = target.geometry.getAttribute(name).array as Float32Array;
    const arr = new Float32Array(src.length + extra[name].length);
    arr.set(src);
    arr.set(extra[name], src.length);
    target.geometry.setAttribute(name, new THREE.BufferAttribute(arr, 3));
  }
  target.geometry.computeBoundingBox();
  target.geometry.computeBoundingSphere();
}

/** Rang d'une case (x, y) de la grille 64 × 64 sur une courbe de Hilbert : deux rangs voisins sont deux cases voisines. */
function hilbert(x: number, y: number): number {
  let d = 0;
  for (let s = 32; s > 0; s >>= 1) {
    const rx = x & s ? 1 : 0;
    const ry = y & s ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    if (ry === 0) {
      if (rx === 1) {
        x = 63 - x;
        y = 63 - y;
      }
      const t = x;
      x = y;
      y = t;
    }
  }
  return d;
}

/** Trou (sommets) à partir duquel un second draw call vaut la peine : 1 000 triangles. */
const MIN_GAP = 3000;

const _vp = new THREE.Matrix4();
const _frustum = new THREE.Frustum();
const _ball = new THREE.Sphere();

/**
 * Trie les triangles d'un gros maillage par cases de `cell` mètres, puis ne dessine que la plage qui va de la première
 * à la dernière case visible. Le choix est refait avant chaque passe (chaque caméra, et la petite zone d'ombre) : bien
 * moins de triangles, sans draw call de plus ni allocation. Hors rendu, la géométrie reste entière.
 *
 * `twice` : la plage est coupée en deux au plus grand trou (ce qui est derrière la caméra), pour un draw call de plus
 * quand le trou dépasse `MIN_GAP`. La seconde moitié est dessinée par un maillage jumeau, sur la même géométrie.
 * Renvoie `mesh`, puis son jumeau s'il existe.
 */
export function cullByRange(mesh: THREE.Mesh, cell = 40, twice = false): THREE.Mesh[] {
  const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const pos = geo.getAttribute('position');
  const cells = new Map<number, number[]>();
  const at = (v: number): number => Math.max(0, Math.min(63, Math.floor(v / cell) + 32));
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const key = hilbert(at(x), at(z));
    const list = cells.get(key);
    if (list) list.push(i);
    else cells.set(key, [i]);
  }
  if (cells.size < 2) return [mesh];
  const parts = [...cells.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l);
  const order = parts.flat();
  const sorted = new THREE.BufferGeometry();
  for (const name of Object.keys(geo.attributes)) sorted.setAttribute(name, pickTriangles(geo.getAttribute(name) as THREE.BufferAttribute, order));
  sorted.computeBoundingBox();
  sorted.computeBoundingSphere();
  mesh.geometry.dispose();
  mesh.geometry = sorted;
  // par case : premier sommet, fin, sphère englobante (locale)
  const n = parts.length;
  const ends = new Uint32Array(n + 1);
  const balls = new Float32Array(n * 4);
  const p = sorted.getAttribute('position');
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  parts.forEach((l, k) => {
    ends[k + 1] = ends[k] + l.length * 3;
    box.makeEmpty();
    for (let i = ends[k]; i < ends[k + 1]; i++) box.expandByPoint(v.fromBufferAttribute(p, i));
    box.getBoundingSphere(_ball);
    balls.set([_ball.center.x, _ball.center.y, _ball.center.z, _ball.radius], k * 4);
  });
  const select = (m: THREE.Mesh, half: number, camera: THREE.Camera): void => {
    _frustum.setFromProjectionMatrix(_vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    let first = -1;
    let last = -1;
    // plus grand trou entre deux cases visibles
    let gap = twice ? MIN_GAP : Infinity;
    let from = -1;
    let to = -1;
    for (let k = 0; k < n; k++) {
      _ball.center.set(balls[k * 4], balls[k * 4 + 1], balls[k * 4 + 2]);
      _ball.radius = balls[k * 4 + 3];
      if (!_frustum.intersectsSphere(_ball.applyMatrix4(m.matrixWorld))) continue;
      if (first < 0) first = k;
      else if (ends[k] - ends[last + 1] > gap) {
        gap = ends[k] - ends[last + 1];
        from = last + 1;
        to = k;
      }
      last = k;
    }
    const range = m.geometry.drawRange;
    const a = half ? to : first;
    const b = half || from < 0 ? last + 1 : from;
    range.start = a < 0 ? 0 : ends[a];
    range.count = a < 0 ? -1 : ends[b] - ends[a]; // −1 : Three.js n'émet aucun appel
  };
  const out = [mesh];
  if (twice && mesh.parent) {
    const twin = new THREE.Mesh(sorted, mesh.material);
    twin.name = `${mesh.name}:suite`;
    twin.castShadow = mesh.castShadow;
    twin.receiveShadow = mesh.receiveShadow;
    twin.renderOrder = mesh.renderOrder;
    Object.assign(twin.userData, mesh.userData);
    mesh.parent.add(twin);
    out.push(twin);
  }
  out.forEach((m, half) => {
    const reset = (): void => {
      m.geometry.drawRange.start = 0;
      m.geometry.drawRange.count = Infinity;
    };
    m.onBeforeRender = (_r, _s, camera) => select(m, half, camera);
    m.onAfterRender = reset;
    m.onBeforeShadow = (_r, _o, _camera, shadowCamera) => select(m, half, shadowCamera);
    m.onAfterShadow = reset;
  });
  return out;
}
