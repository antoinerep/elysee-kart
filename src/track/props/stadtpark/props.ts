/** Stadtpark : objets répétés (InstancedMesh) : grands hêtres, arbres du fond, rhododendrons, bancs de bois. */
import * as THREE from 'three';
import { Mass } from '../caventou/kit';
import { createToonMaterial } from '../../TrackBuilder';
import { bumpy, V, type Blob } from './site';

function plain(m: Mass): THREE.BufferGeometry {
  const g = m.build();
  g.deleteAttribute('aSuv');
  g.deleteAttribute('aSkin');
  return g;
}

/** Feuillage en gris clair : la teinte d'instance donne la couleur d'automne ; dessus clair, dessous sombre. */
function shade(g: THREE.BufferGeometry, from: number): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const c = g.getAttribute('color') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 3) {
    if (p.getY(i) < from || c.getX(i) < 0.5) continue;
    const ny = (n.getY(i) + n.getY(i + 1) + n.getY(i + 2)) / 3;
    const k = ny > 0.5 ? 1 : ny > 0 ? 0.8 : ny > -0.5 ? 0.6 : 0.45;
    for (let j = i; j < i + 3; j++) c.setXYZ(j, k, k, k);
  }
  return g;
}

/** Grand hêtre (≈ 17 m) : fût gris-brun, charpentières visibles, houppier en plusieurs masses. */
export function beech(): THREE.BufferGeometry {
  const m = new Mass();
  const bark = 0x5b4c40;
  m.tube(V(0, 0, 0), V(0.15, 4.2, 0), 0.5, bark, 6, 0.36);
  m.tube(V(0.15, 4.2, 0), V(0, 9, 0.2), 0.36, bark, 5, 0.18);
  for (const [a, y] of [[0.4, 4], [2.5, 4.6], [4.4, 4.2]] as const) m.tube(V(0.1, y, 0), V(Math.cos(a) * 3.1, y + 3.6, Math.sin(a) * 3.1), 0.2, bark, 4, 0.09);
  for (const [x, y, z, r, h, d] of [[0, 12.6, 0, 4.3, 4.4, 1], [3, 9.2, 1.2, 3, 2.5, 0], [-2.2, 9.6, 2.5, 3, 2.6, 0], [-1, 9, -3, 3.1, 2.6, 0]] as const)
    m.add(bumpy(d, x + y), new THREE.Matrix4().makeRotationY(x * 3 + z).premultiply(new THREE.Matrix4().makeScale(r, h, r)).setPosition(x, y, z), 0xffffff);
  return shade(plain(m), 5);
}

/** Arbre du fond : fût et trois masses simples (≈ 70 triangles). */
export function woodTree(): THREE.BufferGeometry {
  const m = new Mass();
  m.tube(V(0, 0, 0), V(0, 7.5, 0), 0.42, 0x54463b, 4, 0.22);
  for (const [x, y, z, r, h] of [[0, 12.4, 0, 3.9, 4.6], [2.3, 8.6, 1, 3, 2.9], [-2.2, 8.9, -1, 3.1, 3]] as const)
    m.add(bumpy(0, x + y), new THREE.Matrix4().makeRotationY(x * 2).premultiply(new THREE.Matrix4().makeScale(r, h, r)).setPosition(x, y, z), 0xffffff);
  return shade(plain(m), 4);
}

/** Massif de rhododendrons : trois bosses soudées. */
export function shrub(): THREE.BufferGeometry {
  const m = new Mass();
  for (const [x, y, z, r, h] of [[0, 0.9, 0, 1.7, 1.5], [1.6, 0.7, 0.4, 1.4, 1.1], [-1.5, 0.75, -0.3, 1.5, 1.2]] as const)
    m.add(bumpy(0, x * 2 + 1), new THREE.Matrix4().makeRotationY(x).premultiply(new THREE.Matrix4().makeScale(r, h, r)).setPosition(x, y, z), 0xffffff);
  return shade(plain(m), 0);
}

/** Boules de feuillage (buissons, fleurs, couronnes des ormes) : 20 triangles chacune, tournées au hasard de leur place. */
export function blobMesh(blobs: readonly Blob[]): THREE.InstancedMesh {
  const b = new Mass();
  b.add(bumpy(0, 2), new THREE.Matrix4(), 0xffffff);
  const mesh = new THREE.InstancedMesh(shade(plain(b), -2), createToonMaterial({ vertexColors: true }), blobs.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = V(0, 1, 0);
  const c = new THREE.Color();
  blobs.forEach((o, i) => {
    // rayons inégaux : pas de rotation, sinon la boule sortirait de son emprise
    q.setFromAxisAngle(up, o.rx === o.rz ? o.x * 7.3 + o.z * 3.1 : 0);
    mesh.setMatrixAt(i, m.compose(V(o.x, o.y, o.z), q, V(o.rx, o.ry, o.rz)));
    mesh.setColorAt(i, c.setHex(o.color));
  });
  mesh.name = 'stadtpark:buissons';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

type FarKind = 'trees' | 'wood' | 'blobs' | 'cars';

/** Silhouette de loin, mêmes masses et mêmes teintes que le modèle proche : quatre à dix fois moins de triangles. */
export function farShape(kind: FarKind): THREE.BufferGeometry {
  const m = new Mass();
  const lump = (x: number, y: number, z: number, r: number, h: number, round: boolean): void =>
    m.add(round ? bumpy(0, x + y) : new THREE.OctahedronGeometry(1.12), new THREE.Matrix4().makeRotationY(x * 3 + z).premultiply(new THREE.Matrix4().makeScale(r, h, r)).setPosition(x, y, z), 0xffffff);
  if (kind === 'trees') {
    m.tube(V(0, 0, 0), V(0.1, 9, 0), 0.5, 0x5b4c40, 3, 0.2);
    lump(0, 12.6, 0, 4.4, 4.5, true);
    lump(3, 9.2, 1.2, 3.1, 2.7, false);
    lump(-1.8, 9.4, -0.2, 3.9, 2.9, false);
  } else if (kind === 'wood') {
    m.tube(V(0, 0, 0), V(0, 7.5, 0), 0.4, 0x54463b, 3, 0.22);
    lump(0, 12.4, 0, 4.1, 4.8, false);
    lump(0.2, 8.8, 0, 4.7, 3.2, false);
  } else if (kind === 'blobs') {
    lump(0, 0, 0, 1, 1, false);
  } else {
    m.add(new THREE.BoxGeometry(1.75, 0.62, 4.3), new THREE.Matrix4().makeTranslation(0, 0.62, 0), 0xffffff);
    m.add(new THREE.BoxGeometry(1.5, 0.5, 2.2), new THREE.Matrix4().makeTranslation(0, 1.16, -0.2), 0x3a444a);
  }
  return shade(plain(m), kind === 'trees' ? 5 : kind === 'wood' ? 4 : -2);
}

/**
 * Chaque secteur d'instances passe à sa silhouette quand la caméra est à plus de `dist` m de son centre (THREE.LOD :
 * choix du moteur, sans allocation). Places et teintes partagées : pas de mémoire en plus, pas d'arbre qui disparaît.
 */
export function withFar(meshes: readonly THREE.InstancedMesh[], kind: FarKind, dist: number): void {
  const geo = farShape(kind);
  for (const m of meshes) {
    const parent = m.parent;
    if (!parent) continue;
    if (!m.boundingSphere) m.computeBoundingSphere();
    const c = m.boundingSphere!.center;
    const far = new THREE.InstancedMesh(geo, m.material, 0);
    far.instanceMatrix = m.instanceMatrix;
    far.instanceColor = m.instanceColor;
    far.count = m.count;
    far.name = `${m.name}:loin`;
    far.receiveShadow = m.receiveShadow;
    far.computeBoundingSphere();
    const lod = new THREE.LOD();
    lod.name = `${m.name}:lod`;
    lod.position.set(c.x, 0, c.z);
    for (const [mesh, d] of [[m, 0], [far, dist]] as const) {
      const inner = new THREE.Group();
      inner.position.set(-c.x, 0, -c.z);
      inner.add(mesh);
      lod.addLevel(inner, d);
    }
    parent.add(lod);
  }
}

/** Banc de bois à dossier, face à +Z. */
export function bench(): THREE.BufferGeometry {
  const m = new Mass();
  const box = (w: number, h: number, l: number, x: number, y: number, z: number, c: number, tilt = 0): void => m.add(new THREE.BoxGeometry(w, h, l), new THREE.Matrix4().makeRotationX(tilt).setPosition(x, y, z), c);
  for (const z of [0.18, -0.06]) box(1.9, 0.06, 0.2, 0, 0.46, z, 0x9a7b50);
  for (const y of [0.68, 0.92]) box(1.9, 0.18, 0.05, 0, y, -0.28 - (y - 0.68) * 0.25, 0x8d6f47, -0.2);
  for (const x of [-0.75, 0.75]) {
    box(0.09, 0.45, 0.4, x, 0.22, 0.05, 0x4a4f4c);
    box(0.07, 0.6, 0.06, x, 0.72, -0.34, 0x4a4f4c, -0.2);
  }
  return plain(m);
}
