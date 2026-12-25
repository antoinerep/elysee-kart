/** Caventou : objets répétés, tous en InstancedMesh (platanes nus, voitures sans marque, potelets, lampadaires). */
import * as THREE from 'three';
import { createToonMaterial, mulberry32 } from '../../TrackBuilder';
import { Mass } from './kit';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

export function plain(m: Mass): THREE.BufferGeometry {
  const g = m.build();
  g.deleteAttribute('aSuv');
  g.deleteAttribute('aSkin');
  return g;
}

/** Grand platane en hiver : fût clair tacheté, charpentières montantes, rameaux ocre. ≈ 15 m. */
export function barePlane(): THREE.BufferGeometry {
  const m = new Mass();
  const rand = mulberry32(5913);
  const bark = [0x8d7a5c, 0xa89873, 0x75654d];
  let from = V(0, 0, 0);
  for (let i = 0; i < 4; i++) {
    const to = V((rand() - 0.5) * 0.3, 1.5 * (i + 1), (rand() - 0.5) * 0.3);
    m.tube(from, to, 0.46 - i * 0.05, bark[i % 3], 7, 0.41 - i * 0.05);
    from = to;
  }
  const grow = (a: THREE.Vector3, d: THREE.Vector3, len: number, r: number, depth: number): void => {
    let p = a;
    const dir = d.clone();
    for (let k = 0; k < 2; k++) {
      dir.add(V((rand() - 0.5) * 0.32, 0.14, (rand() - 0.5) * 0.32)).normalize();
      // rameaux du bout : un seul segment
      if (depth === 3 && k) break;
      const q = p.clone().addScaledVector(dir, depth === 3 ? len * 0.9 : len / 2);
      m.tube(p, q, r * (1 - k * 0.3), depth === 0 ? bark[k] : depth < 2 ? 0x9a8a62 : 0xa8986a, depth < 1 ? 5 : 3, r * (0.7 - k * 0.25));
      p = q;
      if (depth < 3) {
        const n = 2;
        for (let j = 0; j < n; j++) {
          const yaw = rand() * 6.283;
          const side = V(Math.cos(yaw), 0.35 + rand() * 0.5, Math.sin(yaw));
          grow(p.clone(), dir.clone().multiplyScalar(0.8).add(side.multiplyScalar(0.75)).normalize(), len * (0.52 + rand() * 0.12), r * 0.42, depth + 1);
        }
      }
    }
  };
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + rand() * 0.6;
    grow(from.clone(), V(Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55).normalize(), 5.6, 0.24, 1);
  }
  grow(from.clone(), V(0, 1, 0), 7, 0.3, 1);
  return plain(m);
}

/** Conifère sombre du fond du square. */
export function conifer(): THREE.BufferGeometry {
  const m = new Mass();
  m.tube(V(0, 0, 0), V(0, 2, 0), 0.25, 0x5a4636, 5);
  for (let i = 0; i < 5; i++) {
    const g = new THREE.ConeGeometry(2.5 - i * 0.42, 3, 7);
    m.add(g, new THREE.Matrix4().makeRotationY(i).setPosition(0, 2.6 + i * 1.75, 0), i % 2 ? 0x35543b : 0x2c4833);
  }
  return plain(m);
}

/** Arbre feuillu léger : fût et trois boules de feuillage. ≈ 6,5 m. */
export function leafy(): THREE.BufferGeometry {
  const m = new Mass();
  m.tube(V(0, 0, 0), V(0, 2.6, 0), 0.2, 0x6a523c, 5, 0.14);
  for (const [x, y, z, r, c] of [[0, 4.3, 0, 1.9, 0x5f8a3c], [0.9, 3.3, 0.5, 1.25, 0x4f7a34], [-0.8, 3.5, -0.6, 1.3, 0x6f9a44]] as const)
    m.add(new THREE.IcosahedronGeometry(1, r > 1.5 ? 1 : 0), new THREE.Matrix4().makeScale(r, r * 0.95, r).setPosition(x, y, z), c);
  return plain(m);
}

/** Voiture compacte sans marque : la teinte d'instance ne marque que la carrosserie blanche. */
export function parkedCar(): THREE.BufferGeometry {
  const m = new Mass();
  const box = (w: number, h: number, l: number, x: number, y: number, z: number, c: number): void => m.add(new THREE.BoxGeometry(w, h, l), new THREE.Matrix4().setPosition(x, y, z), c);
  box(1.68, 0.5, 4, 0, 0.58, 0, 0xffffff);
  box(1.6, 0.14, 3.7, 0, 0.88, 0, 0xffffff);
  // habitacle trapézoïdal
  const b: THREE.Vector3[] = [V(-0.76, 0.94, 1.0), V(0.76, 0.94, 1.0), V(0.76, 0.94, -1.75), V(-0.76, 0.94, -1.75)];
  const t: THREE.Vector3[] = [V(-0.62, 1.48, 0.3), V(0.62, 1.48, 0.3), V(0.62, 1.48, -1.4), V(-0.62, 1.48, -1.4)];
  const out = [V(0, 0.3, 1), V(1, 0.3, 0), V(0, 0.3, -1), V(-1, 0.3, 0)];
  for (let i = 0; i < 4; i++) m.poly([b[i], b[(i + 1) % 4], t[(i + 1) % 4], t[i]], 0x20262c, out[i]);
  m.poly(t, 0xffffff, V(0, 1, 0));
  // seules les faces visibles : roue sans fond, phares, feux et pare-chocs plaqués
  const quad = (x0: number, x1: number, y0: number, y1: number, z: number, c: number): void => m.poly([V(x0, y0, z), V(x1, y0, z), V(x1, y1, z), V(x0, y1, z)], c, V(0, 0, z));
  for (const sx of [-1, 1]) {
    box(0.03, 0.5, 0.09, sx * 0.7, 1.2, -0.45, 0xffffff);
    for (const z of [1.25, -1.25]) {
      const at = (k: number, x: number): THREE.Vector3 => V(sx * x, 0.32 + 0.32 * Math.sin((k * Math.PI) / 4), z + 0.32 * Math.cos((k * Math.PI) / 4));
      const rim = Array.from({ length: 8 }, (_, k) => k);
      m.poly(rim.map((k) => at(k, 0.88)), 0x17181b, V(sx, 0, 0));
      for (const e of [-0.26, 0.26]) m.poly([V(sx * 0.66, 0, z + e * 0.6), V(sx * 0.88, 0, z + e * 0.6), V(sx * 0.88, 0.4, z + e), V(sx * 0.66, 0.4, z + e)], 0x17181b, V(0, 0, e));
    }
    quad(sx * 0.58 - 0.2, sx * 0.58 + 0.2, 0.63, 0.77, 2.02, 0xf6f3df);
    quad(sx * 0.7 - 0.1, sx * 0.7 + 0.1, 0.59, 0.89, -2.02, 0xb3262a);
    box(0.18, 0.12, 0.1, sx * 0.88, 0.98, 0.75, 0x20262c);
  }
  for (const z of [2.03, -2.03]) quad(-0.8, 0.8, 0.32, 0.48, z, 0x2a2e33);
  return plain(m);
}

/** Potelet gris à tête blanche. */
export function bollard(): THREE.BufferGeometry {
  const m = new Mass();
  m.tube(V(0, 0, 0), V(0, 0.95, 0), 0.06, 0x5c6166, 6);
  m.add(new THREE.SphereGeometry(0.09, 6, 4), new THREE.Matrix4().setPosition(0, 1.02, 0), 0xf2f2ee);
  return plain(m);
}

/** Lampadaire gris à crosse ; le bras part vers +Z. */
export function lamp(): THREE.BufferGeometry {
  const m = new Mass();
  m.tube(V(0, 0, 0), V(0, 7.4, 0), 0.1, 0x596069, 6, 0.06);
  m.tube(V(0, 7.4, 0), V(0, 7.7, 1), 0.05, 0x596069, 5);
  m.add(new THREE.BoxGeometry(0.34, 0.12, 0.8), new THREE.Matrix4().setPosition(0, 7.72, 1.3), 0x464c54);
  return plain(m);
}

export interface Spot {
  x: number;
  z: number;
  yaw?: number;
  s?: number;
  sy?: number;
  color?: number;
  y?: number;
}

export function instances(name: string, geo: THREE.BufferGeometry, spots: ReadonlyArray<Spot>, shadow = true): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, createToonMaterial({ vertexColors: true }), Math.max(1, spots.length));
  mesh.count = spots.length;
  mesh.name = `caventou:${name}`;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = V(0, 1, 0);
  const c = new THREE.Color();
  spots.forEach((o, i) => {
    const s = o.s ?? 1;
    m.compose(V(o.x, o.y ?? 0, o.z), q.setFromAxisAngle(up, o.yaw ?? 0), V(s, o.sy ?? s, s));
    mesh.setMatrixAt(i, m);
    if (o.color !== undefined) mesh.setColorAt(i, c.setHex(o.color));
  });
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/**
 * Fil d'Ariane du raccourci : le module commun fait tourner des feuilles jaunes unies, qui se lisaient ici comme des
 * carrés vides. Mêmes instances, même animation, mais une plaque bleue à liseré blanc et flèche, sur les deux faces.
 */
export function signpostTracts(root: THREE.Object3D): void {
  const mesh = root.getObjectByName('shortcut:tracts') as THREE.InstancedMesh | undefined;
  if (!mesh) return;
  const m = new Mass();
  m.add(new THREE.BoxGeometry(0.8, 1.05, 0.05), new THREE.Matrix4(), 0xf6f4ec);
  for (const s of [-1, 1]) {
    const n = V(0, 0, s);
    const flat = (pts: ReadonlyArray<readonly [number, number]>, z: number, c: number): void => m.poly(pts.map(([x, y]) => V(x, y, z * s)), c, n);
    flat([[-0.34, -0.46], [0.34, -0.46], [0.34, 0.46], [-0.34, 0.46]], 0.04, 0x274690);
    flat([[-0.24, 0.02], [0.24, 0.02], [0, 0.36]], 0.055, 0xffcf3a);
    flat([[-0.09, -0.34], [0.09, -0.34], [0.09, 0.03], [-0.09, 0.03]], 0.055, 0xffcf3a);
  }
  mesh.geometry.dispose();
  (mesh.material as THREE.Material).dispose();
  mesh.geometry = plain(m);
  mesh.material = createToonMaterial({ vertexColors: true, emissive: 0x2a2a2a });
}
