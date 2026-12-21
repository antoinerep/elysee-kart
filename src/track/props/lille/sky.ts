/**
 * Lille v2 — ciel du Nord « bas et nuageux » (docs/research-cities-3.md §C, levier 5) : une couche de
 * cumulus gris perle aplatis (amas d'icosaèdres) à 95–140 m, fusionnée en UN maillage sans ombre
 * (1 draw call, ≈ 2 k triangles). Le brouillard du circuit les fond dans le ciel au loin.
 */
import * as THREE from 'three';
import { GeometryBatch, createToonMaterial, mulberry32 } from '../../TrackBuilder';

const CLOUD_COLORS = [0xd9dde2, 0xcfd4da, 0xc4cad1];

/**
 * Matériau des nuages : même programme que le toon à vertex colors du décor (aucune compilation de
 * shader en plus), émissif gris-bleu pour éclaircir les dessous (pas de « rochers » sombres).
 */
function cloudMaterial(): THREE.MeshToonMaterial {
  return createToonMaterial({ vertexColors: true, emissive: 0x6c7682 });
}

export function addLilleClouds(decor: THREE.Group, cx: number, cz: number, seed: number): THREE.Mesh {
  const rand = mulberry32(seed);
  const batch = new GeometryBatch();
  const ico = new THREE.IcosahedronGeometry(1, 0);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const clouds = 34;
  for (let i = 0; i < clouds; i++) {
    const a = (i / clouds) * Math.PI * 2 + rand() * 0.3;
    const r = 200 + rand() * 420;
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    const y = 95 + rand() * 45;
    const size = 16 + rand() * 18;
    const puffs = 3 + Math.floor(rand() * 2);
    const rot = rand() * Math.PI;
    for (let k = 0; k < puffs; k++) {
      const u = (k / (puffs - 1) - 0.5) * size * 1.6;
      const ps = size * (0.6 + 0.4 * Math.sin((k / (puffs - 1)) * Math.PI)) * (0.85 + rand() * 0.3);
      p.set(x + Math.cos(rot) * u, y + ps * 0.12, z + Math.sin(rot) * u);
      q.setFromAxisAngle(UP, rand() * Math.PI);
      m.compose(p, q, s.set(ps, ps * 0.32, ps * 0.8));
      batch.add(ico, m, CLOUD_COLORS[(i + k) % CLOUD_COLORS.length]);
    }
  }
  ico.dispose();
  const mesh = new THREE.Mesh(batch.build(), cloudMaterial());
  mesh.name = 'lille:clouds';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  decor.add(mesh);
  return mesh;
}
