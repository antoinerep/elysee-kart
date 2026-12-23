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
