/**
 * Étiquettes de nom de tous les karts en 1 draw call : une texture commune (une case par étiquette) et un seul maillage,
 * dont les rectangles sont posés face à la caméra avant chaque rendu (donc pour chaque vue de l'écran partagé).
 *
 * Deux étiquettes ne se recouvrent pas : `TagDeclutter` (un état par caméra) donne l'opacité de chacune, portée par ses
 * sommets.
 * Même image qu'avec un sprite par étiquette : même taille, même brouillard, les plus lointaines dessinées d'abord.
 * Une étiquette dont le texte change est repeinte seule, et seule sa case part au GPU. Zéro allocation par image.
 * La feuille complète ne sert qu'au premier envoi : elle est ensuite jetée, et repeinte par `restore` si besoin.
 */
import * as THREE from 'three';
import { dropPixels } from '../core/trackMemory';
import { TAG_TEX_H, TAG_TEX_W, type NameTag } from './NameTag';
import { TagDeclutter } from './tagDeclutter';

/** Part opaque de l'étiquette dans son rectangle (bords de la texture transparents, cf. `NameTag.paint`). */
const PILL_W = 248 / 256;
const PILL_H = 48 / 64;

const _view = new THREE.Vector3();
const _at = new THREE.Vector2();

function canvas(h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = TAG_TEX_W;
  c.height = h;
  return c;
}

function columnLength(e: readonly number[], i: number): number {
  return Math.sqrt(e[i] * e[i] + e[i + 1] * e[i + 1] + e[i + 2] * e[i + 2]);
}

export class TagBatch {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly sheet: HTMLCanvasElement | null;
  private readonly texture: THREE.CanvasTexture;
  /** Brouillon d'une case : peint, copié dans la feuille, puis envoyé seul au GPU. */
  private readonly cell: HTMLCanvasElement | null;
  private readonly cellTexture: THREE.CanvasTexture;
  private readonly pos: THREE.BufferAttribute;
  private readonly index: THREE.BufferAttribute;
  /** Étiquettes visibles, de la plus lointaine à la plus proche, et leur profondeur. */
  private readonly order: number[];
  private readonly depth: number[];
  private painted = false;
  private readonly color: THREE.BufferAttribute;
  /** Étiquettes candidates en repère caméra : x, y, z, demi-largeur, demi-hauteur. */
  private readonly quad: Float64Array;
  /** Fondus de chaque vue (une par caméra). */
  private readonly views = new WeakMap<THREE.Camera, { declutter: TagDeclutter; at: number }>();

  constructor(private readonly tags: readonly NameTag[]) {
    const n = tags.length;
    this.sheet = canvas(TAG_TEX_H * n);
    this.cell = canvas(TAG_TEX_H);
    this.texture = new THREE.CanvasTexture(this.sheet as HTMLCanvasElement);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.name = 'tag-sheet';
    this.cellTexture = new THREE.CanvasTexture(this.cell as HTMLCanvasElement);
    this.order = tags.map((_, i) => i);
    this.depth = tags.map(() => 0);
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 12), 3).setUsage(THREE.DynamicDrawUsage);
    this.index = new THREE.BufferAttribute(new Uint16Array(n * 6), 1).setUsage(THREE.DynamicDrawUsage);
    const uv = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) uv.set([0, 1 - (i + 1) / n, 1, 1 - (i + 1) / n, 1, 1 - i / n, 0, 1 - i / n], i * 8);
    this.quad = new Float64Array(n * 5);
    this.color = new THREE.BufferAttribute(new Float32Array(n * 16).fill(1), 4).setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.BufferGeometry();
    g.setAttribute('color', this.color);
    g.setAttribute('position', this.pos);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(this.index);
    // Le tri par le champ de la caméra est fait étiquette par étiquette (`place`).
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false, vertexColors: true }));
    this.mesh.name = 'kart-tags';
    this.mesh.renderOrder = 3;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.matrixWorldAutoUpdate = false;
  }

  /** Avant toute passe de dessin, matrices à jour : pose les étiquettes visibles face à `camera`, repeint les modifiées. */
  sync(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    const n = this.place(camera);
    this.mesh.visible = n > 0;
    if (n > 0) this.paint(renderer, n);
  }

  /** Sommets en repère caméra : le maillage prend la matrice de la caméra, la précision est celle d'un sprite. */
  private place(camera: THREE.Camera): number {
    this.mesh.matrixWorld.copy(camera.matrixWorld);
    const P = camera.projectionMatrix.elements;
    const cull = this.mesh.frustumCulled; // coupé par le préchauffage, qui doit tout dessiner
    const { order, depth, quad } = this;
    const p = this.pos.array as Float32Array;
    let view = this.views.get(camera);
    if (!view) this.views.set(camera, (view = { declutter: new TagDeclutter(this.tags.length), at: 0 }));
    const d = view.declutter;
    for (let i = 0; i < this.tags.length; i++) {
      d.present[i] = 0;
      const s = this.tags[i].sprite;
      if (!s.visible || s.parent?.visible === false) continue;
      const e = s.matrixWorld.elements;
      _view.setFromMatrixPosition(s.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      const hw = columnLength(e, 0) / 2;
      const hh = columnLength(e, 4) / 2;
      const { x, y, z } = _view;
      const w = P[11] * z + P[15];
      if (cull) {
        if (w <= 0) continue;
        if (Math.abs(P[0] * x + P[8] * z + P[12]) - P[0] * hw > w || Math.abs(P[5] * y + P[9] * z + P[13]) - P[5] * hh > w) continue;
      }
      d.present[i] = 1;
      d.human[i] = this.tags[i].kind === 'human' ? 1 : 0;
      d.depth[i] = -z;
      d.box[i * 4] = (P[0] * x + P[8] * z + P[12]) / w;
      d.box[i * 4 + 1] = (P[5] * y + P[9] * z + P[13]) / w;
      d.box[i * 4 + 2] = (P[0] * hw * PILL_W) / w;
      d.box[i * 4 + 3] = (P[5] * hh * PILL_H) / w;
      const q = i * 5;
      quad[q] = x;
      quad[q + 1] = y;
      quad[q + 2] = z;
      quad[q + 3] = hw;
      quad[q + 4] = hh;
    }
    if (cull) {
      const now = performance.now();
      d.step(Math.min(0.1, (now - view.at) / 1000));
      view.at = now;
    }
    const c = this.color.array as Float32Array;
    let n = 0;
    let faded = false;
    for (let i = 0; i < this.tags.length; i++) {
      if (!d.present[i]) continue;
      const alpha = cull ? d.alpha[i] : 1;
      if (alpha <= 0) continue;
      if (c[i * 16 + 3] !== alpha) {
        c[i * 16 + 3] = c[i * 16 + 7] = c[i * 16 + 11] = c[i * 16 + 15] = alpha;
        faded = true;
      }
      const q = i * 5;
      const x = quad[q];
      const y = quad[q + 1];
      const z = quad[q + 2];
      const hw = quad[q + 3];
      const hh = quad[q + 4];
      const o = i * 12;
      p[o] = p[o + 9] = x - hw;
      p[o + 3] = p[o + 6] = x + hw;
      p[o + 1] = p[o + 4] = y - hh;
      p[o + 7] = p[o + 10] = y + hh;
      p[o + 2] = p[o + 5] = p[o + 8] = p[o + 11] = z;
      let k = n++;
      for (; k > 0 && depth[k - 1] > z; k--) {
        depth[k] = depth[k - 1];
        order[k] = order[k - 1];
      }
      depth[k] = z;
      order[k] = i;
    }
    if (faded) this.color.needsUpdate = true;
    if (n === 0) return 0;
    this.pos.needsUpdate = true;
    const ix = this.index.array as Uint16Array;
    let changed = false;
    for (let k = 0; k < n; k++) {
      const v = order[k] * 4;
      const o = k * 6;
      if (ix[o] === v && ix[o + 1] === v + 1) continue;
      ix[o] = ix[o + 3] = v;
      ix[o + 1] = v + 1;
      ix[o + 2] = ix[o + 4] = v + 2;
      ix[o + 5] = v + 3;
      changed = true;
    }
    if (changed) this.index.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, n * 6);
    return n;
  }

  private paint(renderer: THREE.WebGLRenderer, n: number): void {
    if (!this.painted) {
      this.painted = true;
      for (let i = 0; i < this.tags.length; i++) this.repaint(i);
      this.texture.needsUpdate = true;
      renderer.initTexture(this.texture);
      if (this.sheet) dropPixels(this.texture);
      return;
    }
    let left = 0;
    for (let k = 0; k < n; k++) if (this.tags[this.order[k]].dirty) left++;
    for (let k = 0; k < n && left > 0; k++) {
      const i = this.order[k];
      if (!this.tags[i].dirty) continue;
      this.repaint(i);
      // Un dépassement change au moins deux étiquettes : les niveaux réduits ne sont recalculés qu'après la dernière.
      this.texture.mipmapsAutoUpdate = --left === 0;
      renderer.copyTextureToTexture(this.cellTexture, this.texture, null, _at.set(0, TAG_TEX_H * (this.tags.length - 1 - i)));
    }
  }

  private repaint(i: number): void {
    const g = this.cell?.getContext('2d');
    this.tags[i].dirty = false;
    if (!g || !this.cell) return;
    this.tags[i].paint(g);
    if (!this.sheet?.width) return; // déjà jetée : la case part seule
    const all = this.sheet.getContext('2d');
    all?.clearRect(0, i * TAG_TEX_H, TAG_TEX_W, TAG_TEX_H);
    all?.drawImage(this.cell, 0, i * TAG_TEX_H);
  }

  /** Contexte graphique rendu après une perte : toutes les étiquettes sont repeintes au prochain rendu. */
  restore(): void {
    if (this.sheet) {
      this.sheet.width = TAG_TEX_W;
      this.sheet.height = TAG_TEX_H * this.tags.length;
    }
    this.painted = false;
  }

  dispose(): void {
    this.texture.dispose();
    this.cellTexture.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
}
