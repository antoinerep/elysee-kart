/**
 * Mémoire des circuits déjà joués. Un circuit garde ~45 géométries, ses textures et ~50 Mo de données : tous les
 * conserver faisait recharger la page des téléphones après quelques villes. Le Game garde les plus récents
 * (`TRACKS_KEPT*`) et libère les autres ici.
 *
 * Certaines ressources sont partagées (dégradé toon, textures de sol, primitives) : celles qu'un objet encore vivant
 * utilise ne sont pas touchées. Three renverrait de toute façon au GPU une ressource libérée puis réutilisée.
 */
import * as THREE from 'three';

/** Circuits gardés en mémoire, le circuit courant compris. */
export const TRACKS_KEPT = 3;
export const TRACKS_KEPT_MOBILE = 1;

type Resource = THREE.BufferGeometry | THREE.Material | THREE.Texture;

interface Collected {
  resources: Set<Resource>;
  /** Attributs : deux géométries distinctes peuvent partager leurs sommets. */
  attributes: Set<unknown>;
  instanced: THREE.InstancedMesh[];
}

function addTextures(from: object, out: Set<Resource>): void {
  for (const v of Object.values(from)) {
    if ((v as THREE.Texture | null)?.isTexture) out.add(v as THREE.Texture);
  }
}

function collect(root: THREE.Object3D, out: Collected): void {
  root.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (mesh.isInstancedMesh) out.instanced.push(mesh);
    const g = mesh.geometry as THREE.BufferGeometry | undefined;
    if (g?.isBufferGeometry) {
      out.resources.add(g);
      if (g.index) out.attributes.add(g.index);
      for (const a of Object.values(g.attributes)) out.attributes.add(a);
    }
    if (!mesh.material) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!m || out.resources.has(m)) continue;
      out.resources.add(m);
      addTextures(m, out.resources);
      const uniforms = (m as THREE.ShaderMaterial).uniforms;
      if (uniforms) for (const u of Object.values(uniforms)) if (u) addTextures({ v: u.value }, out.resources);
    }
  });
}

const empty = (): Collected => ({ resources: new Set(), attributes: new Set(), instanced: [] });

/** Libère géométries, matériaux, textures et instances de `root`, sauf ce que `alive` utilise encore. Renvoie le nombre de ressources libérées. */
export function releaseTrack(root: THREE.Object3D, alive: Iterable<THREE.Object3D>): number {
  const dead = empty();
  collect(root, dead);
  const live = empty();
  for (const r of alive) if (r !== root) collect(r, live);
  let n = 0;
  for (const r of dead.resources) {
    if (live.resources.has(r)) continue;
    if ((r as THREE.BufferGeometry).isBufferGeometry) {
      const g = r as THREE.BufferGeometry;
      let shared = g.index !== null && live.attributes.has(g.index);
      for (const a of Object.values(g.attributes)) shared ||= live.attributes.has(a);
      if (shared) continue;
    }
    r.dispose();
    n++;
  }
  for (const m of dead.instanced) m.dispose(); // matrices et couleurs des instances
  return n;
}

/** Circuits à évincer : les plus anciens de `cache` (ordre d'usage) au-delà de `keep`, jamais `current`. */
export function staleTracks(cache: ReadonlyMap<string, unknown>, keep: number, current: unknown): string[] {
  const out: string[] = [];
  let over = cache.size - keep;
  for (const [key, track] of cache) {
    if (over <= 0) break;
    if (track === current) continue;
    out.push(key);
    over--;
  }
  return out;
}
