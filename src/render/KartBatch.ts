/**
 * Tous les karts d'une course en 3 draw calls au lieu d'une dizaine chacun : caisses, corps et têtes (vue + ombres),
 * roues (vue) ; en mode Coalitions, un 4e pour les marques de camp. Le rendu est inchangé : mêmes géométries, même matériau, même hiérarchie animée. Chaque pièce garde son
 * objet dans l'arbre du kart ; seul son dessin est confié au lot, qui recopie sa matrice monde.
 *
 * Restent dessinés à part : le visage (une texture par pilote), le contour du joueur, et tout kart estompé
 * (occlusion, éliminé en Bataille), qui reprend ses propres matériaux transparents le temps de l'être.
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { characterMaterial } from './characters/builder';
import { teamMarkMaterial } from './TeamMarks';

/** Géométries indexées (sommets communs partagés) : le GPU en traite nettement moins, à image identique. */
const indexed = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
function indexedOf(g: THREE.BufferGeometry): THREE.BufferGeometry {
  let i = indexed.get(g);
  if (!i) indexed.set(g, (i = mergeVertices(g, 1e-5)));
  return i;
}

/** Une pièce rigide confiée au lot. */
interface Part {
  readonly mesh: THREE.Mesh;
  readonly root: THREE.Object3D;
  readonly id: number;
  shown: boolean;
}

/** Copie d'une matrice à la précision de la texture, pour comparer à ce qui y est déjà. */
class Matrix32 extends THREE.Matrix4 {
  copy32(m: THREE.Matrix4): this {
    for (let i = 0; i < 16; i++) this.elements[i] = Math.fround(m.elements[i]);
    return this;
  }
}
const _m = new THREE.Matrix4();
const _f = new Matrix32();

/** Un lot de pièces ; suit ses pièces à chaque mise à jour de la scène (donc aussi en écran partagé, replay, photo). */
class PartBatch extends THREE.BatchedMesh {
  private readonly items: Part[] = [];

  constructor(name: string, meshes: readonly (readonly [THREE.Mesh, THREE.Object3D])[], shadow: boolean, material: THREE.Material = characterMaterial()) {
    const geos = new Map<THREE.BufferGeometry, number>();
    let vertices = 0;
    let indices = 0;
    for (const [m] of meshes) {
      if (geos.has(m.geometry)) continue;
      geos.set(m.geometry, -1);
      const g = indexedOf(m.geometry);
      vertices += g.getAttribute('position').count;
      indices += g.index?.count ?? 0;
    }
    // Matériau et profondeur propres au lot : partagés, three rechoisirait leur programme à chaque dessin.
    super(Math.max(1, meshes.length), Math.max(1, vertices), Math.max(1, indices), material.clone());
    this.name = name;
    this.castShadow = shadow;
    if (shadow) this.customDepthMaterial = new THREE.MeshDepthMaterial();
    this.frustumCulled = false;
    // Ni tri ni rejet par pièce : la liste de dessin partirait au GPU en pleine passe d'affichage, à chaque image.
    this.sortObjects = false;
    this.perObjectFrustumCulled = false;
    for (const g of geos.keys()) geos.set(g, this.addGeometry(indexedOf(g)));
    for (const [mesh, root] of meshes) this.items.push({ mesh, root, id: this.addInstance(geos.get(mesh.geometry) as number), shown: true });
  }

  /** Appelé par three avant chaque rendu ; le lot est ajouté à la scène après les karts, leurs matrices sont à jour. */
  override updateMatrixWorld(force?: boolean): void {
    super.updateMatrixWorld(force);
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      // Couche 0 vide = pièce confiée au lot ; rétablie quand le kart s'estompe.
      const show = p.mesh.layers.mask === 0 && p.root.visible;
      if (show !== p.shown) {
        p.shown = show;
        this.setVisibleAt(p.id, show);
      }
      if (!show) continue;
      // Inchangée (2e vue de l'écran partagé, pause) : rien à renvoyer au GPU.
      this.getMatrixAt(p.id, _m);
      if (!_m.equals(_f.copy32(p.mesh.matrixWorld))) this.setMatrixAt(p.id, p.mesh.matrixWorld);
    }
  }

  /**
   * Envoie les matrices avant toute passe de dessin. Laissées à three, elles partiraient au premier usage, au milieu de
   * la passe d'affichage : le GPU doit alors l'interrompre, enregistrer l'image et la recharger.
   */
  upload(renderer: THREE.WebGLRenderer): void {
    const t = (this as unknown as { _matricesTexture: THREE.Texture | null })._matricesTexture;
    if (t) renderer.initTexture(t);
  }

  override dispose(): this {
    (this.material as THREE.Material).dispose();
    this.customDepthMaterial?.dispose();
    super.dispose();
    return this;
  }
}

export interface Batchable {
  readonly root: THREE.Object3D;
  /** Pièces au matériau commun, et parmi elles les roues (sans ombre). */
  readonly bodyParts: readonly THREE.Mesh[];
  readonly wheelParts: readonly THREE.Mesh[];
  /** Mode Coalitions : marques de camp (sans ombre ni éclairage). */
  readonly markParts?: readonly THREE.Mesh[];
  /** Confie (ou reprend) le dessin des pièces. */
  setBatched(on: boolean): void;
}

export class KartBatch {
  readonly root = new THREE.Group();
  private readonly batches: PartBatch[];

  constructor(private readonly scene: THREE.Scene, karts: readonly Batchable[]) {
    this.root.name = 'kart-batch';
    for (const k of karts) k.setBatched(true);
    this.batches = [
      new PartBatch('kart-bodies', karts.flatMap((k) => k.bodyParts.map((m) => [m, k.root] as const)), true),
      new PartBatch('kart-wheels', karts.flatMap((k) => k.wheelParts.map((m) => [m, k.root] as const)), false),
    ];
    const marks = karts.flatMap((k) => (k.markParts ?? []).map((m) => [m, k.root] as const));
    if (marks.length > 0) this.batches.push(new PartBatch('kart-teams', marks, false, teamMarkMaterial()));
    this.root.add(...this.batches);
    scene.add(this.root);
    // Appelé par three une fois les matrices à jour et avant les ombres.
    scene.onBeforeRender = (renderer) => {
      for (let i = 0; i < this.batches.length; i++) this.batches[i].upload(renderer);
    };
  }

  dispose(): void {
    this.scene.onBeforeRender = () => undefined;
    for (const b of this.batches) b.dispose();
    this.root.removeFromParent();
  }
}

/**
 * Groupes d'instances vides (objets, effets en attente) : three prépare matériau et programme avant de constater qu'il
 * n'y a rien à dessiner. On les écarte par leur couche, sans toucher à `visible`, que leur propriétaire peut gérer.
 */
export class EmptyPools {
  private readonly pools: { readonly mesh: THREE.InstancedMesh; readonly mask: number }[] = [];

  constructor(root: THREE.Object3D, except: THREE.Object3D) {
    const visit = (o: THREE.Object3D): void => {
      if (o === except) return;
      if ((o as THREE.InstancedMesh).isInstancedMesh) this.pools.push({ mesh: o as THREE.InstancedMesh, mask: o.layers.mask });
      for (const c of o.children) visit(c);
    };
    visit(root);
  }

  /** À chaque image, après la mise à jour des objets. */
  sync(): void {
    for (let i = 0; i < this.pools.length; i++) {
      const p = this.pools[i];
      p.mesh.layers.mask = p.mesh.count > 0 ? p.mask : 0;
    }
  }

  /** Rend leurs couches (avant un nouveau recensement : certains groupes survivent à la course). */
  release(): void {
    for (const p of this.pools) p.mesh.layers.mask = p.mask;
    this.pools.length = 0;
  }
}
