/** Sainte-Foy-lès-Lyon : arbres légers (nu, feuillu, cyprès, cèdre) et silhouette de Lyon à l'horizon. */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';
import { Mass } from '../caventou/kit';
import { plain } from '../caventou/props';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Arbre nu de sous-bois : fût élancé, branches montantes. ≈ 11 m, environ 70 triangles. */
export function arbreNu(): THREE.BufferGeometry {
  const m = new Mass();
  const bark = [0x6f6251, 0x7f7260, 0x5f5344];
  m.tube(V(0, 0, 0), V(0.15, 5.2, 0.1), 0.24, bark[0], 4, 0.16);
  m.tube(V(0.15, 5.2, 0.1), V(0, 10.6, -0.1), 0.16, bark[1], 3, 0.03);
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4;
    const y = 3.6 + i * 0.72;
    const r = 2.5 - i * 0.14;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    m.tube(V(0.1, y, 0), V(c * r, y + 2.3, s * r), 0.075, bark[i % 3], 3, 0.02);
    if (i % 4 === 1) m.tube(V(c * r * 0.55, y + 1.25, s * r * 0.55), V(Math.cos(a + 0.9) * r, y + 2.7, Math.sin(a + 0.9) * r), 0.04, bark[2], 3, 0.015);
  }
  return plain(m);
}

/** Feuillu : fût et trois masses. ≈ 6,5 m, 70 triangles. La teinte d'instance nuance le feuillage. */
export function feuillu(): THREE.BufferGeometry {
  const m = new Mass();
  m.tube(V(0, 0, 0), V(0, 2.8, 0), 0.2, 0x6a523c, 5, 0.13);
  for (const [x, y, z, r, c] of [[0, 4.5, 0, 2, 0x648f3f], [1, 3.4, 0.5, 1.4, 0x527d36], [-0.9, 3.6, -0.7, 1.45, 0x739e48]] as const)
    m.add(new THREE.IcosahedronGeometry(1, 0), new THREE.Matrix4().makeRotationY(y * 2).scale(V(r, r * 1.02, r)).setPosition(x, y, z), c);
  return plain(m);
}

export function cypres(): THREE.BufferGeometry {
  const m = new Mass();
  m.tube(V(0, 0, 0), V(0, 1, 0), 0.16, 0x5a4636, 5);
  for (const [r, h, y, c] of [[0.95, 5.4, 3.4, 0x35582f], [0.72, 4, 5.7, 0x3f6637]] as const) m.add(new THREE.ConeGeometry(r, h, 7), new THREE.Matrix4().makeRotationY(y).setPosition(0, y, 0), c);
  m.add(new THREE.CylinderGeometry(0.95, 0.6, 0.7, 7), new THREE.Matrix4().setPosition(0, 0.75, 0), 0x2f4f2b);
  return plain(m);
}

/** Cèdre : étages plats et larges, bleutés. ≈ 11 m. */
export function cedre(): THREE.BufferGeometry {
  const m = new Mass();
  m.tube(V(0, 0, 0), V(0, 9.5, 0), 0.32, 0x5f4c3a, 6, 0.1);
  for (let i = 0; i < 7; i++) {
    const r = 3.6 - i * 0.44;
    m.add(new THREE.ConeGeometry(r, 1.25, 7), new THREE.Matrix4().makeRotationY(i * 1.1).setPosition(Math.sin(i * 2) * 0.35, 2.9 + i * 1.22, Math.cos(i * 2) * 0.35), i % 2 ? 0x3d5e48 : 0x34523f);
  }
  m.add(new THREE.ConeGeometry(0.55, 1.8, 6), new THREE.Matrix4().setPosition(0, 11.5, 0), 0x3d5e48);
  return plain(m);
}

/**
 * Lyon au loin, depuis les hauteurs : la colline et sa basilique aux quatre tours, le « crayon » et les tours de la
 * Part-Dieu, les toits de la Presqu'île, la ligne des Alpes. Silhouettes pâles, sans brouillard, un seul maillage.
 */
export function lyonAuLoin(x: number, y: number, z: number, yaw: number): THREE.Mesh {
  const m = new Mass();
  const box = (u: number, w: number, h: number, c: number, d = 0, y0 = -6): void => m.add(new THREE.BoxGeometry(w, h, 12), new THREE.Matrix4().setPosition(u, y0 + h / 2, d), c);
  // Alpes enneigées
  const peaks = [18, 34, 26, 46, 38, 62, 44, 54, 36, 48, 28, 20];
  peaks.forEach((h, i) => {
    const u = -330 + i * 60;
    m.poly([V(u - 62, 0, 90), V(u + 62, 0, 90), V(u + (i % 2 ? 9 : -12), h, 90)], i % 2 ? 0xb9cbe0 : 0xc3d3e6, V(0, 0, -1));
    m.poly([V(u - 20, h * 0.66, 89), V(u + 22, h * 0.64, 89), V(u + (i % 2 ? 9 : -12), h, 89)], 0xf2f6fb, V(0, 0, -1));
  });
  // toits de la ville
  for (let i = 0; i < 44; i++) box(-260 + i * 12, 12.4, 12 + ((i * 7) % 5) * 2.4, [0xd6c0ae, 0xcdb7a8, 0xdccbb8, 0xc6ada0][i % 4], (i % 3) * 5);
  // tours modernes
  box(118, 11, 62, 0xb98f7c);
  m.add(new THREE.ConeGeometry(7.6, 12, 4), new THREE.Matrix4().makeRotationY(0.785).setPosition(118, 62, 0), 0xa87f6e);
  box(146, 15, 74, 0xa9c0d2);
  m.poly([V(138.5, 68, -6.1), V(153.5, 68, -6.1), V(153.5, 86, -6.1)], 0xa9c0d2, V(0, 0, -1));
  box(96, 13, 44, 0xb7c7d4);
  // colline et basilique blanche à quatre tours
  m.poly([V(-190, -6, -14), V(20, -6, -14), V(-30, 20, -14), V(-90, 30, -14), V(-150, 16, -14)], 0x8fae86, V(0, 0, -1));
  m.poly([V(-118, 28, -15), V(-62, 28, -15), V(-62, 48, -15), V(-118, 48, -15)], 0xf4efe4, V(0, 0, -1));
  m.poly([V(-120, 48, -15), V(-60, 48, -15), V(-90, 57, -15)], 0xe5ddcd, V(0, 0, -1));
  for (const u of [-121, -104, -76, -59]) {
    m.add(new THREE.CylinderGeometry(4.2, 4.6, 34, 8), new THREE.Matrix4().setPosition(u, 44, -18), 0xf8f4ea);
    m.add(new THREE.CylinderGeometry(5, 4.4, 3, 8), new THREE.Matrix4().setPosition(u, 61, -18), 0xe9e1d0);
  }
  // tour métallique de la colline
  m.add(new THREE.ConeGeometry(4.5, 42, 4), new THREE.Matrix4().setPosition(-28, 40, -10), 0xa4a9b4);
  const mat = createToonMaterial({ vertexColors: true });
  mat.fog = false;
  const mesh = new THREE.Mesh(plain(m), mat);
  mesh.name = 'saintefoy:horizon';
  mesh.position.set(x, y, z);
  mesh.rotation.y = yaw;
  return mesh;
}
