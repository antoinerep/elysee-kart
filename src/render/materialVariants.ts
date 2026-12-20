/**
 * Perf — un matériau partagé entre des objets qui exigent des variantes de shader différentes
 * (Mesh / InstancedMesh / InstancedMesh + instanceColor, couleurs de sommets RGB / RGBA, skinning, batching)
 * force three.js à re-sélectionner le programme à CHAQUE draw call (getParameters + clé de cache = allocations,
 * puis useProgram + ré-upload de tous les uniforms). Mesuré sur Paris : ~45 Mo alloués / 5 s et ~40 % du temps
 * CPU de rendu. On clone donc le matériau pour chaque variante (le groupe le plus nombreux garde l'original) :
 * rendu identique, chaque clone garde son programme.
 */
import * as THREE from 'three';

type Renderable = THREE.Mesh | THREE.Points | THREE.Line;

/** Signature de variante de programme d'un objet pour un matériau donné. */
export function programVariant(o: THREE.Object3D, m: THREE.Material): string {
  const mesh = o as THREE.Mesh & { isInstancedMesh?: boolean; instanceColor?: unknown; isSkinnedMesh?: boolean; isBatchedMesh?: boolean };
  const geo = (o as Renderable).geometry as THREE.BufferGeometry | undefined;
  const col = geo?.getAttribute?.('color');
  const vc = (m as THREE.Material & { vertexColors?: boolean }).vertexColors === true;
  return (
    (mesh.isInstancedMesh ? 'I' : '-') +
    (mesh.isInstancedMesh && mesh.instanceColor ? 'C' : '-') +
    (vc && col && col.itemSize === 4 ? 'A' : '-') +
    (mesh.isSkinnedMesh ? 'S' : '-') +
    (mesh.isBatchedMesh ? 'B' : '-')
  );
}

/**
 * Sous `root`, donne à chaque variante de programme d'un matériau partagé son propre clone.
 * Renvoie le nombre de clones créés. À appeler une fois après la construction (pas dans la boucle).
 */
export function splitSharedMaterials(root: THREE.Object3D): number {
  const uses = new Map<THREE.Material, Map<string, { o: Renderable; slot: number }[]>>();
  root.traverse((o) => {
    const r = o as Renderable;
    if (!(r as THREE.Mesh).isMesh && !(r as THREE.Points).isPoints && !(r as THREE.Line).isLine) return;
    const mats = Array.isArray(r.material) ? r.material : [r.material];
    for (let slot = 0; slot < mats.length; slot++) {
      const m = mats[slot];
      if (!m) continue;
      const v = programVariant(o, m);
      let byV = uses.get(m);
      if (!byV) uses.set(m, (byV = new Map()));
      let list = byV.get(v);
      if (!list) byV.set(v, (list = []));
      list.push({ o: r, slot: Array.isArray(r.material) ? slot : -1 });
    }
  });
  let clones = 0;
  for (const [m, byV] of uses) {
    if (byV.size < 2) continue;
    const groups = [...byV.values()].sort((a, b) => b.length - a.length);
    for (let g = 1; g < groups.length; g++) {
      const c = m.clone();
      c.name = m.name;
      clones++;
      for (const { o, slot } of groups[g]) {
        if (slot < 0) o.material = c;
        else (o.material as THREE.Material[])[slot] = c;
      }
    }
  }
  return clones;
}

/** Matériaux de profondeur (ombres) dédiés aux InstancedMesh : [sans instanceColor, avec instanceColor]. */
const instancedDepth: THREE.MeshDepthMaterial[] = [];

function needsThreeDepthVariant(m: THREE.Material): boolean {
  const x = m as THREE.Material & { map?: unknown; alphaMap?: unknown; displacementMap?: unknown; displacementScale?: number };
  return (
    (Array.isArray(m.clippingPlanes) && m.clippingPlanes.length > 0) ||
    (!!x.displacementMap && x.displacementScale !== 0) ||
    ((!!x.alphaMap || !!x.map) && m.alphaTest > 0) ||
    m.alphaToCoverage === true
  );
}

/**
 * Perf — passes spéciales des matériaux, sous `root` (idempotent, hors boucle) :
 * - transparent + DoubleSide : three dessine en 2 passes (dos puis face) en basculant `side` + `needsUpdate`
 *   à CHAQUE draw → re-sélection du programme 2×/draw. `forceSinglePass` (une passe) : identique pour des
 *   halos / anneaux / plans.
 * - ombres : three partage UN matériau de profondeur entre tous les projecteurs d'ombre ; alterner Mesh et
 *   InstancedMesh re-sélectionne son programme à chaque draw de la passe d'ombre. Les InstancedMesh reçoivent
 *   un `customDepthMaterial` dédié (sauf cas que three clone déjà : alphaTest + map, déplacement, clipping).
 * Renvoie le nombre de matériaux / objets modifiés.
 */
export function optimizeRenderPasses(root: THREE.Object3D): number {
  let n = 0;
  const done = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh & { isInstancedMesh?: boolean; instanceColor?: unknown };
    if (!mesh.isMesh && !(o as THREE.Points).isPoints && !(o as THREE.Line).isLine) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!m || done.has(m)) continue;
      done.add(m);
      if (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass) {
        m.forceSinglePass = true;
        n++;
      }
    }
    if (mesh.isInstancedMesh && mesh.castShadow && !mesh.customDepthMaterial && !mats.some((m) => m && needsThreeDepthVariant(m))) {
      const k = mesh.instanceColor ? 1 : 0;
      mesh.customDepthMaterial = instancedDepth[k] ??= new THREE.MeshDepthMaterial();
      n++;
    }
  });
  return n;
}
