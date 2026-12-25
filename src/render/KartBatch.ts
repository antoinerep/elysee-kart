/**
 * Tous les karts d'une course en 3 draw calls au lieu d'une dizaine chacun : caisses, corps et têtes (vue + ombres),
 * roues, visages (vue) ; en mode Coalitions, un de plus pour les marques de camp ; plus un pour toutes les étiquettes. Le rendu est inchangé : mêmes géométries, même matériau, même hiérarchie animée. Chaque pièce garde son
 * objet dans l'arbre du kart ; seul son dessin est confié au lot, qui recopie sa matrice monde.
 *
 * Passe d'ombres : même appel, mais sur la silhouette allégée de chaque pièce (`ShadowShape`), rangée dans le même tampon.
 *
 * Restent dessinés à part : le contour du joueur, et tout kart estompé
 * (occlusion, éliminé en Bataille), qui reprend ses propres matériaux transparents le temps de l'être.
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { characterGradient, kartMaterial } from './characters/builder';
import type { FaceRig } from './characters/faces';
import { ContactShadows } from './ContactShadows';
import { FaceSheet } from './FaceSheet';
import { shadowShape } from './ShadowShape';
import type { NameTag } from './NameTag';
import { TagBatch } from './TagBatch';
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
  /** Géométries de la pièce dans le lot (visage : une par expression). */
  readonly shapes: readonly number[];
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

const NO_GROUP = new THREE.Group();
const _range = { vertexStart: 0, vertexCount: 0, reservedVertexCount: 0, indexStart: 0, indexCount: 0, reservedIndexCount: 0, start: 0, count: 0 };

/** Liste de dessin d'un `BatchedMesh` (privée dans three r187) : début, en octets, et longueur de chaque pièce montrée. */
interface DrawList {
  _multiDrawStarts: Int32Array;
  _multiDrawCounts: Int32Array;
}

/** Un lot de pièces ; suit ses pièces à chaque mise à jour de la scène (donc aussi en écran partagé, replay, photo). */
class PartBatch extends THREE.BatchedMesh {
  protected readonly items: Part[] = [];
  private listVersion = -1;
  /** Même liste que celle de three, dans le même ordre, sur les silhouettes d'ombre. */
  private readonly shadowList: DrawList | null;

  /**
   * `shapesOf` : géométries que peut prendre la pièce `i`, la première au départ. `shadow` : la pièce projette une ombre,
   * dessinée avec la dernière de ses géométries.
   */
  constructor(
    name: string,
    meshes: readonly (readonly [THREE.Mesh, THREE.Object3D])[],
    shadow: boolean,
    material: THREE.Material = kartMaterial(),
    shapesOf: (i: number, indexed: THREE.BufferGeometry) => THREE.BufferGeometry[] = (_, g) => [g],
  ) {
    const geos = new Map<THREE.BufferGeometry, { list: THREE.BufferGeometry[]; ids: number[] }>();
    let vertices = 0;
    let indices = 0;
    meshes.forEach(([m], i) => {
      if (geos.has(m.geometry)) return;
      const list = shapesOf(i, indexedOf(m.geometry));
      geos.set(m.geometry, { list, ids: [] });
      for (const g of list) {
        vertices += g.getAttribute('position').count;
        indices += g.index?.count ?? 0;
      }
    });
    // Matériau et profondeur propres au lot : partagés, three rechoisirait leur programme à chaque dessin.
    super(Math.max(1, meshes.length), Math.max(1, vertices), Math.max(1, indices), material.clone());
    this.name = name;
    this.castShadow = shadow;
    if (shadow) this.customDepthMaterial = new THREE.MeshDepthMaterial();
    this.frustumCulled = false;
    // Ni tri ni rejet par pièce : la liste de dessin partirait au GPU en pleine passe d'affichage, à chaque image.
    this.sortObjects = false;
    this.perObjectFrustumCulled = false;
    this.shadowList = shadow ? { _multiDrawStarts: new Int32Array(this.maxInstanceCount), _multiDrawCounts: new Int32Array(this.maxInstanceCount) } : null;
    for (const s of geos.values()) for (const g of s.list) s.ids.push(this.addGeometry(g));
    for (const [mesh, root] of meshes) {
      const shapes = geos.get(mesh.geometry)?.ids ?? [];
      this.items.push({ mesh, root, id: this.addInstance(shapes[0]), shapes, shown: true });
    }
  }

  /** Pièce masquée par son propriétaire. Les roues ne le sont pas : dans le lot, elles ne coûtent rien de plus. */
  protected hidden(_p: Part): boolean {
    return false;
  }

  /** Appelé par three avant chaque rendu ; le lot est ajouté à la scène après les karts, leurs matrices sont à jour. */
  override updateMatrixWorld(force?: boolean): void {
    super.updateMatrixWorld(force);
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      // Couche 0 vide = pièce confiée au lot ; rétablie quand le kart s'estompe.
      const show = p.mesh.layers.mask === 0 && p.root.visible && !this.hidden(p);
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
   * la passe d'affichage : le GPU doit alors l'interrompre, enregistrer l'image et la recharger. De même pour la liste
   * des pièces à dessiner, quand un visage change d'expression ou se masque (à chaque vue en écran partagé).
   */
  upload(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    this.onBeforeRender(renderer, scene, camera, this.geometry, this.material as THREE.Material, NO_GROUP);
    const list = (this as unknown as { _indirectTexture: THREE.Texture | null })._indirectTexture;
    if (list && list.version !== this.listVersion) {
      this.listVersion = list.version;
      renderer.initTexture(list);
      this.listShadows();
    }
    const t = (this as unknown as { _matricesTexture: THREE.Texture | null })._matricesTexture;
    if (t) renderer.initTexture(t);
  }

  /** Refait la liste des ombres quand une pièce se montre ou se cache. */
  private listShadows(): void {
    const l = this.shadowList;
    if (!l) return;
    const bytes = (this.geometry.index as THREE.BufferAttribute).array.BYTES_PER_ELEMENT;
    let n = 0;
    // Numéros croissants, comme three les parcourt : la texture qui relie chaque dessin à sa matrice reste valable.
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.shown) continue;
      this.getGeometryRangeAt(p.shapes[p.shapes.length - 1], _range);
      l._multiDrawStarts[n] = _range.start * bytes;
      l._multiDrawCounts[n++] = _range.count;
    }
  }

  private swapLists(): void {
    const l = this.shadowList;
    if (!l) return;
    const own = this as unknown as DrawList;
    const { _multiDrawStarts: starts, _multiDrawCounts: counts } = own;
    own._multiDrawStarts = l._multiDrawStarts;
    own._multiDrawCounts = l._multiDrawCounts;
    l._multiDrawStarts = starts;
    l._multiDrawCounts = counts;
  }

  /** Seules les plages changent le temps de la passe d'ombres : ni appel, ni envoi au GPU en plus. */
  override onBeforeShadow(): void {
    this.swapLists();
  }

  override onAfterShadow(): void {
    this.swapLists();
  }

  override dispose(): this {
    (this.material as THREE.Material).dispose();
    this.customDepthMaterial?.dispose();
    super.dispose();
    return this;
  }
}

/** Visages : texture commune, une géométrie par expression ; masqués au loin par le niveau de détail du kart. */
class FaceBatch extends PartBatch {
  private readonly frames: number[];

  constructor(karts: readonly Batchable[], private readonly rigs: readonly FaceRig[], private readonly sheet: FaceSheet) {
    super(
      'kart-faces',
      karts.map((k) => [k.faceMesh, k.root] as const),
      false,
      new THREE.MeshToonMaterial({ map: sheet.texture, gradientMap: characterGradient() }),
      (i, g) => sheet.geometries(g, rigs[i].id),
    );
    this.frames = rigs.map(() => 0);
  }

  protected override hidden(p: Part): boolean {
    return !p.mesh.visible;
  }

  override updateMatrixWorld(force?: boolean): void {
    for (let i = 0; i < this.rigs.length; i++) {
      const f = this.rigs[i].frame;
      if (f === this.frames[i]) continue;
      this.frames[i] = f;
      this.setGeometryIdAt(this.items[i].id, this.items[i].shapes[f]);
    }
    super.updateMatrixWorld(force);
  }

  restore(): void {
    this.sheet.restore();
  }

  override dispose(): this {
    this.sheet.dispose();
    return super.dispose();
  }
}

/** Marques de camp : les deux versions sont dans le lot ; celle que porte la pièce est dessinée (Veste Retournée). */
class TeamBatch extends PartBatch {
  private readonly shown: THREE.BufferGeometry[];
  private readonly first: readonly THREE.BufferGeometry[];

  constructor(marks: readonly (readonly [THREE.Mesh, THREE.Object3D])[], others: readonly THREE.BufferGeometry[]) {
    super('kart-teams', marks, false, teamMarkMaterial(), (i, g) => [g, indexedOf(others[i])]);
    this.first = marks.map(([m]) => m.geometry);
    this.shown = [...this.first];
  }

  override updateMatrixWorld(force?: boolean): void {
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      const g = p.mesh.geometry;
      if (g === this.shown[i]) continue;
      this.shown[i] = g;
      this.setGeometryIdAt(p.id, p.shapes[g === this.first[i] ? 0 : 1]);
    }
    super.updateMatrixWorld(force);
  }
}

/** Silhouette d'ombre d'une pièce ; le corps du pilote est fixé à la caisse, qui en cache une partie. */
export function bodyShadow(parts: readonly THREE.Mesh[], i: number): THREE.BufferGeometry {
  const driver = parts[i].parent;
  return i === 1 && driver ? shadowShape(parts[1].geometry, parts[0].geometry, driver.position) : shadowShape(parts[i].geometry);
}

export interface Batchable {
  readonly root: THREE.Object3D;
  /** Pièces au matériau commun, et parmi elles les roues (sans ombre). */
  readonly bodyParts: readonly THREE.Mesh[];
  readonly wheelParts: readonly THREE.Mesh[];
  /** Visage et son expression. */
  readonly faceMesh: THREE.Mesh;
  readonly face: FaceRig;
  readonly opacity: number;
  readonly bodyYaw: number;
  readonly floorY: number;
  readonly floorUp: THREE.Vector3;
  readonly floorSeen: number;
  /** Mode Coalitions : marques de camp (sans ombre ni éclairage). */
  readonly markParts?: readonly THREE.Mesh[];
  /** Les mêmes marques dans l'autre camp, dans le même ordre. */
  otherMarks?(): readonly THREE.BufferGeometry[];
  /** Confie (ou reprend) le dessin des pièces. */
  setBatched(on: boolean): void;
}

export class KartBatch {
  readonly root = new THREE.Group();
  private readonly batches: (PartBatch | FaceBatch | TeamBatch)[];
  private readonly tagBatch: TagBatch | null = null;
  private readonly faces: FaceBatch;
  private readonly contact: ContactShadows | null = null;

  /** `icons` : icônes d'état, posées elles aussi face à la caméra de chaque vue. `contact` : ombres de contact, un appel de plus. */
  constructor(private readonly scene: THREE.Scene, karts: readonly Batchable[], tags: readonly (NameTag | null)[] = [], icons: { sync(camera: THREE.Camera): void } | null = null, contact = false) {
    this.root.name = 'kart-batch';
    for (const k of karts) k.setBatched(true);
    const bodies = karts.flatMap((k) => k.bodyParts);
    this.batches = [
      new PartBatch('kart-bodies', karts.flatMap((k) => k.bodyParts.map((m) => [m, k.root] as const)), true, undefined, (i, g) => {
        const k = karts.find((c) => c.bodyParts.includes(bodies[i])) as Batchable;
        return [g, bodyShadow(k.bodyParts, k.bodyParts.indexOf(bodies[i]))];
      }),
      new PartBatch('kart-wheels', karts.flatMap((k) => k.wheelParts.map((m) => [m, k.root] as const)), false),
    ];
    const marks = karts.flatMap((k) => (k.markParts ?? []).map((m) => [m, k.root] as const));
    if (marks.length > 0) this.batches.push(new TeamBatch(marks, karts.flatMap((k) => k.otherMarks?.() ?? [])));
    const rigs = karts.map((k) => k.face);
    this.batches.push((this.faces = new FaceBatch(karts, rigs, new FaceSheet(rigs))));
    this.root.add(...this.batches);
    const shown = tags.filter((t) => t !== null);
    if (shown.length > 0) this.root.add((this.tagBatch = new TagBatch(shown)).mesh);
    if (contact) this.root.add((this.contact = new ContactShadows(karts)).mesh);
    scene.add(this.root);
    // Appelé par three une fois les matrices à jour et avant les ombres.
    scene.onBeforeRender = (renderer, sc, camera) => {
      for (let i = 0; i < this.batches.length; i++) this.batches[i].upload(renderer, sc as THREE.Scene, camera);
      this.tagBatch?.sync(renderer, camera);
      icons?.sync(camera);
      this.contact?.sync();
    };
  }

  /** Ombres de contact (coupées en qualité Basse). */
  setContact(on: boolean): void {
    if (this.contact) this.contact.mesh.visible = on;
  }

  /** Contexte graphique rendu après une perte : visages et étiquettes, jetés après leur envoi, sont repeints. */
  restore(): void {
    this.faces.restore();
    this.tagBatch?.restore();
  }

  dispose(): void {
    this.scene.onBeforeRender = () => undefined;
    for (const b of this.batches) b.dispose();
    this.tagBatch?.dispose();
    this.contact?.dispose();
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
