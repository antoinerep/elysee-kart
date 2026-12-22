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
