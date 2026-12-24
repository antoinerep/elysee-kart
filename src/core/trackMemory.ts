/**
 * Mémoire des circuits déjà joués. Un circuit garde ~45 géométries, ses textures et ~50 Mo de données : tous les
 * conserver faisait recharger la page des téléphones après quelques villes. Le Game garde les plus récents
 * (`TRACKS_KEPT*`) et libère les autres ici.
 *
 * Certaines ressources sont partagées (dégradé toon, textures de sol, primitives) : celles qu'un objet encore vivant
 * utilise ne sont pas touchées.
 *
 * Le circuit affiché, lui, ne garde pas deux fois ses données : une fois sommets et images sur la carte graphique, la
 * copie du processeur est jetée (`freeAfterUpload`). Rien ne la relit : sol, murs, obstacles et minimap viennent de la
 * ligne centrale. Si le contexte graphique est perdu, `refill` la reprend sur un circuit reconstruit.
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

/** En dessous (octets), une donnée reste en mémoire : gain nul, et les petites formes sont souvent partagées entre circuits. */
const FREE_MIN_BYTES = 32 * 1024;
/** Téléphone : à partir de cette surface (pixels), une texture peinte en couleurs est réduite de moitié en largeur et en hauteur. */
const SHRINK_MIN_PIXELS = 800_000;

type Buffer = THREE.BufferAttribute | THREE.InterleavedBuffer;
type Pixels = { width: number; height: number; data?: { byteLength: number } | null };

export interface Freeable {
  buffers: Buffer[];
  textures: THREE.Texture[];
}

/** Tampons à jeter : un crochet posé une fois sur les prototypes, au lieu d'une propriété de plus sur chaque tampon. */
const droppable = new WeakSet<Buffer>();
for (const type of [THREE.BufferAttribute, THREE.InterleavedBuffer]) {
  type.prototype.onUploadCallback = function (this: Buffer): void {
    if (droppable.has(this)) this.array = new (this.array.constructor as new (n: number) => THREE.TypedArray)(0);
  };
}

const isCanvas = (image: unknown): image is HTMLCanvasElement => typeof (image as HTMLCanvasElement | null)?.getContext === 'function';

/** Rend la mémoire d'une image déjà envoyée à la carte graphique (ou devenue inutile). */
export function dropPixels(texture: THREE.Texture): void {
  const image = texture.image as Pixels;
  if (isCanvas(image)) image.width = image.height = 0; // Safari ne rend la mémoire d'un canvas qu'ainsi
  else image.data = null;
}

/**
 * Texture partagée par les morceaux d'un même circuit : construite une fois, puis oubliée dès qu'elle est libérée ou que
 * son image est jetée. La construction suivante la redessine, au lieu de recevoir une image vide.
 */
export function sharedTexture<T>(create: () => T, textureOf: (made: T) => THREE.Texture | null): () => T {
  let made: T | null = null;
  return () => {
    if (made !== null) {
      const t = textureOf(made);
      if (!t || (t.image as Pixels).width > 0) return made;
    }
    const fresh = (made = create());
    textureOf(fresh)?.addEventListener('dispose', () => {
      if (made === fresh) made = null;
    });
    return fresh;
  };
}

/**
 * Données du circuit que rien ne relit après l'envoi, dans un ordre stable d'une construction à l'autre : sommets et index
 * fixes (ni instances, ni tampons marqués dynamiques, ni cibles de déformation), textures à une seule image.
 */
export function freeable(root: THREE.Object3D): Freeable {
  const buffers = new Set<Buffer>();
  const textures = new Set<THREE.Texture>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const g = mesh.geometry as THREE.BufferGeometry | undefined;
    if (!g?.isBufferGeometry || !mesh.material) return;
    if (!Object.keys(g.morphAttributes).length) {
      for (const a of [g.index, ...Object.values(g.attributes)]) {
        if (!a || (a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) continue;
        const b: Buffer = (a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? (a as THREE.InterleavedBufferAttribute).data : (a as THREE.BufferAttribute);
        if (b.usage === THREE.StaticDrawUsage && b.array.byteLength >= FREE_MIN_BYTES) buffers.add(b);
      }
    }
    const found = new Set<Resource>();
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) addTextures(m, found);
    for (const t of found as Set<THREE.Texture>) {
      const image = t.image as Pixels | null;
      if (image && !t.mipmaps?.length && (isCanvas(image) ? image.width * image.height * 4 : (image.data?.byteLength ?? 0)) >= FREE_MIN_BYTES) textures.add(t);
    }
  });
  return { buffers: [...buffers], textures: [...textures] };
}

/** À appeler avant le premier rendu du circuit : chaque donnée est jetée dès que three l'a envoyée. */
export function freeAfterUpload(root: THREE.Object3D): Freeable {
  const list = freeable(root);
  // Sphères de visibilité : three en calcule certaines après l'envoi, donc sur des sommets déjà jetés (sphère invalide, et
  // des lectures hors limites qui ralentissent ensuite la construction de tous les circuits). Elles sont mesurées ici.
  const dropped = new Set<unknown>(list.buffers);
  root.traverse((o) => {
    const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (g?.isBufferGeometry && !g.boundingSphere && dropped.has(g.getAttribute('position'))) g.computeBoundingSphere();
    // Un modèle à squelette (convives du Repas) a sa propre sphère, calculée à partir des sommets et des os.
    const skin = o as THREE.SkinnedMesh;
    if (skin.isSkinnedMesh && !skin.boundingSphere) skin.computeBoundingSphere();
  });
  for (const b of list.buffers) droppable.add(b);
  for (const t of list.textures) t.onUpdate = dropPixels;
  return list;
}

/** Contexte graphique perdu puis rendu : `list` reprend les données d'un circuit identique tout juste construit. Faux s'il diffère. */
export function refill(list: Freeable, fresh: Freeable): boolean {
  if (list.buffers.length !== fresh.buffers.length || list.textures.length !== fresh.textures.length) return false;
  if (list.buffers.some((b, i) => b.count !== fresh.buffers[i].count)) return false;
  list.buffers.forEach((b, i) => (b.array = fresh.buffers[i].array));
  list.textures.forEach((t, i) => (t.image = fresh.textures[i].image));
  return true;
}

/**
 * Téléphone : grandes textures en couleurs (façades, enseignes de fête) réduites de moitié, soit quatre fois moins de
 * mémoire. Les masques de texte à un canal (âges des conscrits, pancartes) et les indices de raccourci gardent leur taille.
 */
export function shrinkTextures(root: THREE.Object3D): void {
  const all = empty();
  collect(root, all);
  for (const r of all.resources) {
    const t = r as THREE.CanvasTexture;
    const from = t.isTexture ? (t.image as unknown) : null;
    if (!isCanvas(from) || t.format !== THREE.RGBAFormat || from.width * from.height < SHRINK_MIN_PIXELS) continue;
    const to = document.createElement('canvas');
    to.width = from.width / 2;
    to.height = from.height / 2;
    const g = to.getContext('2d');
    if (!g) continue;
    g.imageSmoothingQuality = 'high';
    g.drawImage(from, 0, 0, to.width, to.height);
    t.image = to;
    from.width = from.height = 0;
  }
}
