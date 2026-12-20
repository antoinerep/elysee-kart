/**
 * Phares des karts pour les variantes de nuit (`TrackEnvironment.headlights`) — sans lumière dynamique :
 * un seul maillage additif par kart (2 halos de phare + flaque de lumière au sol, dégradé en couleurs de
 * sommet ⇒ noir = invisible en mélange additif). Géométrie et matériau partagés : 1 draw call / kart.
 *
 * Utilisation (Game, à la construction des karts) : `if (track.environment?.headlights) attachHeadlights(model.root)`.
 * Repère du kart : avant = +Z local, sol à y = 0.
 */
import * as THREE from 'three';

let sharedGeo: THREE.BufferGeometry | null = null;
let sharedMat: THREE.MeshBasicMaterial | null = null;

function buildGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const warm = new THREE.Color(0xfff1c2);
  const pool = new THREE.Color(0xffe6a0).multiplyScalar(0.55);
  const black = new THREE.Color(0, 0, 0);
  const push = (p: number[], c: THREE.Color): void => {
    pos.push(p[0], p[1], p[2]);
    col.push(c.r, c.g, c.b);
  };
  // Flaque au sol (trapèze) : clair près du kart, noir au loin (double face : visible d'en haut)
  const y = 0.07;
  const n0 = [-0.7, y, 1.2];
  const n1 = [0.7, y, 1.2];
  const f0 = [-2.6, y, 10];
  const f1 = [2.6, y, 10];
  push(n0, pool);
  push(f1, black);
  push(n1, pool);
  push(n0, pool);
  push(f0, black);
  push(f1, black);
  // Halos des phares : petits losanges verticaux face à l'avant (et visibles de dos : DoubleSide)
  for (const sx of [-0.42, 0.42]) {
    const cx = sx;
    const cy = 0.55;
    const cz = 1.18;
    const r = 0.26;
    const c = [cx, cy, cz];
    const pts = [
      [cx + r, cy, cz],
      [cx, cy + r, cz],
      [cx - r, cy, cz],
      [cx, cy - r, cz],
    ];
    for (let k = 0; k < 4; k++) {
      push(c, warm);
      push(pts[k], black);
      push(pts[(k + 1) % 4], black);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

/** Ajoute les phares à la racine visuelle d'un kart. Renvoie le maillage ajouté. */
export function attachHeadlights(kartRoot: THREE.Object3D): THREE.Mesh {
  sharedGeo ??= buildGeometry();
  sharedMat ??= new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  const m = new THREE.Mesh(sharedGeo, sharedMat);
  m.name = 'variant:headlights';
  m.renderOrder = 5;
  m.castShadow = false;
  m.receiveShadow = false;
  kartRoot.add(m);
  return m;
}
