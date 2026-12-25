/**
 * Objets et pouvoirs d'une mêlée regroupés : chaque modèle (`InstancedMesh`) coûtait un appel d'affichage, soit une
 * vingtaine quand douze pilotes jouent leur pouvoir. Les modèles de même matériau partent ensemble, en un seul appel.
 *
 * `ItemSystem`, `PowerSystem` et les autres continuent de remplir leurs modèles sans rien savoir du lot : avant le dessin,
 * il recopie leurs matrices et les écarte par leur couche, comme `EmptyPools`. Même géométrie, même matériau : image inchangée.
 * Un modèle seul de son matériau, ou qui ne tient plus dans le lot, se dessine lui-même. Aucune allocation par image.
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Exemplaires dessinés au plus par un lot (tous modèles d'un même matériau). */
export const EFFECT_BATCH_MAX = 256;

type EffectMaterial = THREE.MeshToonMaterial | THREE.MeshBasicMaterial;

const _m = new THREE.Matrix4();
const _c = new THREE.Color();
const WHITE = new THREE.Color(1, 1, 1);
const NO_GROUP = new THREE.Group();
/** Emplacement encore libre : invisible, mais présent dans la première image (préchauffage des shaders). */
const POINT = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * Matériaux interchangeables : même clé, même image. `null` : pas de lot. Une transparence dépend de l'ordre de dessin :
 * regroupées, les ondes et marques au sol de plusieurs pouvoirs superposés changeaient de teinte.
 */
function materialKey(o: THREE.InstancedMesh): string | null {
  const m = o.material as EffectMaterial;
  if (Array.isArray(m) || !(m instanceof THREE.MeshToonMaterial || m instanceof THREE.MeshBasicMaterial)) return null;
  if (m.map || o.castShadow || o.receiveShadow || m.transparent) return null;
  const toon = m instanceof THREE.MeshToonMaterial;
  if (toon && (m.emissive.getHex() !== 0 || m.emissiveMap)) return null;
  return [
    m.type, toon ? (m.gradientMap?.uuid ?? '') : '', m.color.getHex(), m.vertexColors, m.side,
    m.depthWrite, m.depthTest, m.fog, m.toneMapped, o.renderOrder,
  ].join();
}

/** Copie indexée, réduite aux attributs que lit le matériau : tous les modèles d'un lot doivent avoir les mêmes. */
function shape(o: THREE.InstancedMesh): THREE.BufferGeometry {
  const m = o.material as EffectMaterial;
  const from = o.geometry;
  const g = new THREE.BufferGeometry();
  const keep = ['position'];
  if (m instanceof THREE.MeshToonMaterial) keep.push('normal');
  if (m.vertexColors) keep.push('color');
  for (const k of keep) g.setAttribute(k, new THREE.Float32BufferAttribute(Array.from(from.getAttribute(k).array), from.getAttribute(k).itemSize));
  if (from.index) g.setIndex(from.index.clone());
  return mergeVertices(g, 1e-5);
}

class Lot extends THREE.BatchedMesh {
  private readonly shapes: number[] = [];
  /** Modèle montré par chaque emplacement (-1 : aucun). */
  private readonly slots: number[] = [];
  private readonly tinted: boolean;
  private shown = 0;
  private listVersion = -1;

  constructor(private readonly sources: readonly THREE.InstancedMesh[]) {
    const geos = sources.map(shape);
    const max = Math.min(EFFECT_BATCH_MAX, sources.reduce((n, s) => n + s.instanceMatrix.count, 0));
    // Matériau propre au lot : partagé, three rechoisirait son programme à chaque dessin.
    super(
      max,
      geos.reduce((n, g) => n + g.getAttribute('position').count, 0),
      geos.reduce((n, g) => n + (g.index?.count ?? 0), 0),
      (sources[0].material as THREE.Material).clone(),
    );
    this.name = `effects-${sources[0].name}`;
    this.renderOrder = sources[0].renderOrder;
    this.frustumCulled = false;
    this.sortObjects = false;
    this.perObjectFrustumCulled = false;
    this.tinted = sources.some((s) => s.instanceColor);
    for (const g of geos) {
      this.shapes.push(this.addGeometry(g));
      g.dispose();
    }
    for (let i = 0; i < max; i++) {
      this.addInstance(this.shapes[0]);
      this.slots.push(0);
      this.setMatrixAt(i, POINT);
      if (this.tinted) this.setColorAt(i, WHITE);
    }
    this.shown = max;
  }

  /** Reprend les modèles à dessiner ; un seul modèle actif n'y gagnerait rien et reste à part. */
  sync(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    let active = 0;
    for (let s = 0; s < this.sources.length; s++) if (this.sources[s].visible && this.sources[s].count > 0) active++;
    let n = 0;
    if (active > 1) {
      for (let s = 0; s < this.sources.length; s++) {
        const o = this.sources[s];
        if (!o.visible || o.count === 0 || n + o.count > this.slots.length) continue;
        o.layers.mask = 0;
        for (let i = 0; i < o.count; i++, n++) {
          if (this.slots[n] !== s) {
            this.slots[n] = s;
            this.setGeometryIdAt(n, this.shapes[s]);
          }
          o.getMatrixAt(i, _m);
          this.setMatrixAt(n, _m);
          if (!this.tinted) continue;
          if (o.instanceColor) o.getColorAt(i, _c);
          this.setColorAt(n, o.instanceColor ? _c : WHITE);
        }
      }
    }
    this.visible = n > 0;
    if (n === 0) return;
    for (; this.shown < n; this.shown++) this.setVisibleAt(this.shown, true);
    while (this.shown > n) this.setVisibleAt(--this.shown, false);
    this.upload(renderer, scene, camera);
  }

  /** Avant toute passe de dessin, comme `KartBatch` : un envoi au milieu de la passe obligerait le GPU à l'interrompre. */
  private upload(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    this.onBeforeRender(renderer, scene, camera, this.geometry, this.material as THREE.Material, NO_GROUP);
    const t = this as unknown as { _indirectTexture: THREE.Texture; _matricesTexture: THREE.Texture; _colorsTexture: THREE.Texture | null };
    if (t._indirectTexture.version !== this.listVersion) {
      this.listVersion = t._indirectTexture.version;
      renderer.initTexture(t._indirectTexture);
    }
    renderer.initTexture(t._matricesTexture);
    if (t._colorsTexture) renderer.initTexture(t._colorsTexture);
  }

  override dispose(): this {
    (this.material as THREE.Material).dispose();
    super.dispose();
    return this;
  }
}

export class EffectBatch {
  readonly lots: Lot[] = [];

  /** `root` : racine des objets de la course. Sans dessin groupé (vieux navigateurs), les modèles restent tels quels. */
  constructor(root: THREE.Object3D, renderer: Pick<THREE.WebGLRenderer, 'extensions'>) {
    if (!renderer.extensions.has('WEBGL_multi_draw')) return;
    const groups = new Map<string, THREE.InstancedMesh[]>();
    root.traverse((o) => {
      if (!(o as THREE.InstancedMesh).isInstancedMesh) return;
      const key = materialKey(o as THREE.InstancedMesh);
      if (key === null) return;
      const g = groups.get(key);
      if (g) g.push(o as THREE.InstancedMesh);
      else groups.set(key, [o as THREE.InstancedMesh]);
    });
    for (const g of groups.values()) if (g.length > 1) this.lots.push(new Lot(g));
    for (const l of this.lots) root.add(l);
  }

  /** Juste avant le dessin, après `EmptyPools.sync` (qui rend leur couche aux modèles actifs). */
  sync(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    for (let i = 0; i < this.lots.length; i++) this.lots[i].sync(renderer, scene, camera);
  }

  dispose(): void {
    for (const l of this.lots) {
      l.removeFromParent();
      l.dispose();
    }
    this.lots.length = 0;
  }
}
