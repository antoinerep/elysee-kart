/**
 * Garde-fou de poids : tout circuit du registre, avec ses variantes propres (miroir exclu), doit tenir sous des
 * plafonds communs de mémoire de géométrie, de maillages, de triangles dessinés au pire point et de textures.
 * Une nouvelle ville ou fête est contrôlée d'office. Plafonds et marche à suivre : docs/PERF.md, « Garde-fou de poids ».
 */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import * as T from '../../src/physics/tuning';
import type { TrackData } from '../../src/core/types';
import { TRACK_REGISTRY, trackVariants } from '../../src/track/registry';

// ---------------------------------------------------------------------------
// Plafonds
// ---------------------------------------------------------------------------

type Key = 'geometrie' | 'maillages' | 'triangles' | 'textures' | 'nbTextures';
type Limits = Record<Key, number>;

/** Plafond commun : environ 10 à 15 % au-dessus du circuit le plus lourd hors exceptions (mesures du 24/12/2026). */
const COMMUN: Limits = {
  geometrie: 13.5, // Mo (chambre : 12,0)
  maillages: 90, // hambourg:hafenfest : 80
  triangles: 170_000, // rome : 148 k
  textures: 17.5, // Mo sur la carte graphique, mipmaps comprises (un atlas de façades et le ciel : 15,5)
  nbTextures: 10, // paris : 9
};

/** Exceptions : seules les mesures citées remplacent le plafond commun, à environ 12 % au-dessus de la mesure. */
const EXCEPTIONS: Readonly<Record<string, Partial<Limits>>> = {
  // grands monuments détaillés (tour Eiffel, Louvre, Arc de triomphe) : 13,7 Mo
  paris: { geometrie: 15.5 },
  // le cortège, ses pancartes peintes et ses atlas en plus de Paris : 16,5 Mo, 206 k, 29,1 Mo de textures, 11 textures
  'paris:strike': { geometrie: 18.5, triangles: 230_000, textures: 32.5, nbTextures: 12 },
  // banquet en salle : des dizaines de convives animés (un seul maillage à squelette) : 14,3 Mo
  repas: { geometrie: 16 },
  // braderie : étals, tas de moules et chineurs sur tout le tour : 17,5 Mo, 119 maillages (par quartier), 194 k
  'lille:braderie': { geometrie: 20, maillages: 135, triangles: 220_000 },
  // fête des conscrits : chars, foule, confettis et banderoles peintes : 188 k, 19 Mo de textures
  'monistrol:conscrits': { triangles: 210_000, textures: 21.5 },
  // Fête des Lumières : second atlas de façades, fenêtres allumées : 28 Mo de textures
  'lyon:night': { textures: 31.5 },
  // fête du port : atlas des manèges et des enseignes en plus de la ville : 23,8 Mo de textures
  'hambourg:hafenfest': { textures: 27 },
};

const LABELS: Record<Key, readonly [string, (v: number) => string]> = {
  geometrie: ['mémoire de géométrie', (v) => `${v.toFixed(1)} Mo`],
  maillages: ['nombre de maillages', (v) => `${v}`],
  triangles: ['triangles dessinés au pire point', (v) => `${Math.round(v / 1000)} k`],
  textures: ['mémoire de textures', (v) => `${v.toFixed(1)} Mo`],
  nbTextures: ['nombre de textures', (v) => `${v}`],
};

// ---------------------------------------------------------------------------
// Comptage
// ---------------------------------------------------------------------------

type Drawable = THREE.InstancedMesh; // Mesh, InstancedMesh, Points ou Line : mêmes champs utiles ici
const isDrawable = (o: THREE.Object3D): o is Drawable => {
  const m = o as Partial<THREE.Mesh & THREE.Points & THREE.Line>;
  return !!(m.isMesh || m.isPoints || m.isLine);
};

/** Nom de famille : secteurs (`…:3`) et jumeaux (`…:suite`) regroupés ; un maillage sans nom prend celui du parent. */
function family(o: THREE.Object3D): string {
  let p: THREE.Object3D | null = o;
  while (p && !p.name) p = p.parent;
  if (!p) return '(sans nom)';
  return (p === o ? '' : 'sans nom, dans ') + p.name.replace(/(:suite|:lod|:\d+)+$/, '');
}

class Tally {
  total = 0;
  /** Nombre d'ajouts (textures : une par ajout). */
  count = 0;
  readonly by = new Map<string, number>();
  add(name: string, v: number): void {
    this.total += v;
    this.count++;
    this.by.set(name, (this.by.get(name) ?? 0) + v);
  }
  top(fmt: (v: number) => string): string {
    return [...this.by].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, v]) => `${n} (${fmt(v)})`).join(', ');
  }
}

/** Mémoire de géométrie (Mo) : chaque tampon une seule fois, même partagé (jumeaux, secteurs d'instances). */
function geometryMemory(root: THREE.Object3D): Tally {
  const t = new Tally();
  const seen = new Set<ArrayBufferLike>();
  root.traverse((o) => {
    if (!isDrawable(o)) return;
    const g = o.geometry;
    const morphs = Object.values(g.morphAttributes).flat();
    for (const a of [...Object.values(g.attributes), ...morphs, g.index, o.instanceMatrix, o.instanceColor]) {
      if (!a) continue;
      const buffer = ('data' in a ? (a as THREE.InterleavedBufferAttribute).data.array : (a as THREE.BufferAttribute).array).buffer;
      if (seen.has(buffer)) continue;
      seen.add(buffer);
      t.add(family(o), buffer.byteLength / 1e6);
    }
  });
  return t;
}

function meshCount(root: THREE.Object3D): Tally {
  const t = new Tally();
  root.traverse((o) => {
    if (isDrawable(o)) t.add(family(o), 1);
  });
  return t;
}

/** Ce que les crochets de rendu du jeu consultent, en qualité haute. */
const RENDERER = {
  shadowMap: { enabled: true },
  getPixelRatio: () => 1.5,
  getCurrentViewport: (v: THREE.Vector4) => v.set(0, 0, 1920, 1080),
} as unknown as THREE.WebGLRenderer;
const SCENE = new THREE.Scene();
const _frustum = new THREE.Frustum();
const _vp = new THREE.Matrix4();

/**
 * Triangles de la passe principale pour une caméra (matrices à jour), comme le moteur de rendu : parties cachées, LOD
 * (portée par quartier), champ de vision, puis les crochets `onBeforeRender` (plages de `cullByRange`, portées des
 * foules). Un maillage jumeau `:suite` partage la géométrie mais dessine une autre plage : rien n'est compté deux fois.
 * Sans crochet, un second maillage sur la même géométrie est bien un second dessin.
 */
function visibleTriangles(root: THREE.Object3D, camera: THREE.PerspectiveCamera): Tally {
  const t = new Tally();
  _frustum.setFromProjectionMatrix(_vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const walk = (o: THREE.Object3D): void => {
    if (!o.visible) return;
    if ((o as THREE.LOD).isLOD) (o as THREE.LOD).update(camera);
    const m = o as Drawable;
    if (m.isMesh && m.layers.test(camera.layers) && (!m.frustumCulled || _frustum.intersectsObject(m))) {
      const g = m.geometry;
      const material = m.material as THREE.Material;
      m.onBeforeRender(RENDERER, SCENE, camera, g, material, null as never);
      const all = g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0);
      const { start, count } = g.drawRange;
      const drawn = Math.max(0, Math.min(count, all - start));
      t.add(family(m), (drawn / 3) * (m.isInstancedMesh ? m.count : 1));
      m.onAfterRender(RENDERER, SCENE, camera, g, material, null as never);
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
  return t;
}

/** Pire point : caméra de poursuite à vitesse maximale, en 16:9, tous les 20 m de la ligne centrale. */
function worstView(track: TrackData): Tally {
  const camera = new THREE.PerspectiveCamera(T.CAMERA_FOV_MAX, 16 / 9, 0.1, 1500);
  const at = new THREE.Vector3();
  const dir = new THREE.Vector3();
  track.update?.(1 / 60, 0);
  track.root.updateMatrixWorld(true);
  const steps = Math.ceil(track.length / 20);
  let worst = new Tally();
  for (let i = 0; i < steps; i++) {
    track.centerline.getPointAt(i / steps, at);
    track.centerline.getTangentAt(i / steps, dir).setY(0).normalize();
    camera.position.copy(at).addScaledVector(dir, -T.CAMERA_DISTANCE);
    camera.position.y += T.CAMERA_HEIGHT;
    camera.lookAt(at.x + dir.x * T.CAMERA_LOOK_AHEAD, at.y + 1, at.z + dir.z * T.CAMERA_LOOK_AHEAD);
    camera.updateMatrixWorld();
    const t = visibleTriangles(track.root, camera);
    if (t.total > worst.total) worst = t;
  }
  return worst;
}

/** Textures distinctes des matériaux (propriétés et uniformes), taille sur la carte graphique en RVBA, mipmaps comprises. */
function textureMemory(root: THREE.Object3D): Tally {
  const t = new Tally();
  const seen = new Set<object>();
  root.traverse((o) => {
    if (!isDrawable(o)) return;
    for (const mat of [o.material].flat() as THREE.Material[]) {
      const uniforms = Object.values((mat as THREE.ShaderMaterial).uniforms ?? {}).map((u) => u.value as unknown);
      for (const v of [...Object.values(mat), ...uniforms]) {
        const tex = v as THREE.Texture | null;
        if (!tex?.isTexture || seen.has(tex.source)) continue;
        seen.add(tex.source);
        const levels = (tex.mipmaps?.length ? tex.mipmaps : [tex.image]) as Array<{ width?: number; height?: number }>;
        let bytes = levels.reduce((n, l) => n + (l?.width ?? 0) * (l?.height ?? 0) * 4, 0);
        if (!tex.mipmaps?.length && tex.generateMipmaps) bytes *= 4 / 3;
        t.add(family(o), bytes / 1e6);
      }
    }
  });
  return t;
}

/**
 * Sous Node, les villes sautent leurs textures dessinées sur canvas (`typeof document`). Ce canvas factice, qui ne
 * dessine rien mais garde ses dimensions, les fait créer pour pouvoir les peser.
 */
function fakeDocument(): unknown {
  const noop = (): void => {};
  const context = (): unknown =>
    new Proxy(
      {
        measureText: (s: string) => ({ width: s.length * 10 }),
        getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        createLinearGradient: () => ({ addColorStop: noop }),
        createRadialGradient: () => ({ addColorStop: noop }),
        createPattern: () => null,
      } as Record<string | symbol, unknown>,
      { get: (o, k) => (k in o ? o[k] : noop) },
    );
  return {
    createElement: () => {
      const g = context();
      return { width: 300, height: 150, style: {}, getContext: () => g };
    },
  };
}

interface Measure {
  value: number;
  tally: Tally;
  fmt: (v: number) => string;
}

function measure(track: TrackData): Record<Key, Measure> {
  const geo = geometryMemory(track.root);
  const meshes = meshCount(track.root);
  const tris = worstView(track);
  const tex = textureMemory(track.root);
  const m = (tally: Tally, key: Key, value = tally.total): Measure => ({ value, tally, fmt: LABELS[key][1] });
  return { geometrie: m(geo, 'geometrie'), maillages: m(meshes, 'maillages'), triangles: m(tris, 'triangles'), textures: m(tex, 'textures'), nbTextures: m(tex, 'nbTextures', tex.count) };
}

/** Message d'échec (vide si tout tient). */
function report(map: string, measures: Record<Key, Measure>, limits: Limits): string {
  const lines: string[] = [];
  for (const key of Object.keys(limits) as Key[]) {
    const { value, tally, fmt } = measures[key];
    const max = limits[key];
    if (value <= max) continue;
    const [label] = LABELS[key];
    const top = tally.top(key === 'nbTextures' ? LABELS.textures[1] : fmt);
    lines.push(`- ${label} : ${fmt(value)} pour un plafond de ${fmt(max)}, soit ${fmt(value - max)} de trop (+${Math.ceil((value / max - 1) * 100)} %).\n  Les trois plus lourds : ${top}.`);
  }
  if (!lines.length) return '';
  return [
    `Circuit trop lourd : « ${map} ».`,
    ...lines,
    'Pour alléger : lightenMeshes / compactMesh (src/track/props/common/compact.ts) pour la mémoire ; splitIntoSectors,',
    'cullByRange et cullBeyond (portée par quartier, sectors.ts) pour les triangles ; InstancedMesh pour les objets répétés,',
    'bakeInstances ou une fusion par matériau pour le nombre de maillages ; atlas partagé ou canvas plus petit pour les textures.',
    'Ne relever un plafond qu’avec une exception commentée dans ce fichier (docs/PERF.md, « Garde-fou de poids »).',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

const MAPS = TRACK_REGISTRY.flatMap((e) =>
  trackVariants(e.meta)
    .filter((v) => v !== 'mirror')
    .filter(() => e.create)
    .map((variant) => ({ id: variant === 'normal' ? e.meta.id : `${e.meta.id}:${variant}`, entry: e, variant })),
);

describe('poids des circuits', () => {
  const rows: string[] = [];

  it.each(MAPS)('$id tient sous les plafonds', ({ id, entry, variant }) => {
    vi.stubGlobal('document', fakeDocument());
    try {
      const m = measure(entry.create!({ variant }));
      rows.push(`| ${id} | ${m.geometrie.value.toFixed(1)} | ${m.maillages.value} | ${Math.round(m.triangles.value / 1000)} | ${m.textures.value.toFixed(1)} | ${m.nbTextures.value} |`);
      const message = report(id, m, { ...COMMUN, ...EXCEPTIONS[id] });
      if (message) throw new Error(message);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('toutes les villes sont contrôlées, et les exceptions désignent des cartes existantes', () => {
    // POIDS=1 : tableau des valeurs actuelles, à recopier dans docs/PERF.md
    const node = (globalThis as { process?: { env: Record<string, string | undefined>; stdout: { write(s: string): void } } }).process;
    if (node?.env.POIDS) node.stdout.write(`\n| carte | géométrie (Mo) | maillages | triangles (k) | textures (Mo) | textures |\n|---|---|---|---|---|---|\n${rows.join('\n')}\n`);
    for (const e of TRACK_REGISTRY) if (e.create) expect(MAPS.map((m) => m.id)).toContain(e.meta.id);
    for (const id of Object.keys(EXCEPTIONS)) expect(MAPS.map((m) => m.id), id).toContain(id);
  });
});

describe('comptage, sur une scène factice', () => {
  const box = new THREE.BoxGeometry(); // 12 triangles
  const material = new THREE.MeshBasicMaterial();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
  camera.updateMatrixWorld();
  const at = (mesh: THREE.Mesh, name: string, z: number): THREE.Mesh => {
    mesh.name = name;
    mesh.position.z = z;
    return mesh;
  };

  it('géométrie partagée comptée une fois, jumeau « :suite » non doublé, portées et champ respectés', () => {
    const geo = box.clone();
    // deux moitiés d'une même géométrie, comme cullByRange
    const half = (start: number, name: string): THREE.Mesh => {
      const m = at(new THREE.Mesh(geo, material), name, -10);
      m.onBeforeRender = () => geo.setDrawRange(start, 18);
      m.onAfterRender = () => geo.setDrawRange(0, Infinity);
      return m;
    };
    const crowd = new THREE.InstancedMesh(box, material, 5);
    for (let i = 0; i < 5; i++) crowd.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i - 2, 0, -20));
    crowd.name = 'foule';
    const far = new THREE.LOD();
    far.position.z = -100;
    far.addLevel(new THREE.Mesh(box, material), 0);
    far.addLevel(new THREE.Object3D(), 50);
    const root = new THREE.Group().add(half(0, 'ville:2'), half(18, 'ville:2:suite'), crowd, far, at(new THREE.Mesh(box, material), 'derrière', 30));
    root.updateMatrixWorld(true);

    const seen = visibleTriangles(root, camera);
    expect(seen.total).toBe(12 + 5 * 12);
    expect(seen.by.get('ville')).toBe(12);
    expect(meshCount(root).total).toBe(5);
    const bytes = (g: THREE.BufferGeometry): number => [...Object.values(g.attributes), g.index!].reduce((n, a) => n + (a.array as Float32Array).byteLength, 0);
    expect(geometryMemory(root).total * 1e6).toBeCloseTo(bytes(geo) + bytes(box) + crowd.instanceMatrix.array.byteLength, 3);
  });

  it('textures partagées comptées une fois ; le message dit la carte, l’excès et les plus lourds', () => {
    const map = new THREE.DataTexture(new Uint8Array(256 * 256 * 4), 256, 256);
    const textured = new THREE.MeshBasicMaterial({ map });
    const root = new THREE.Group().add(at(new THREE.Mesh(box, textured), 'affiche', -5), at(new THREE.Mesh(box, textured), 'autre', -5));
    expect(textureMemory(root).total).toBeCloseTo((256 * 256 * 4) / 1e6, 6);
    const tally = meshCount(root);
    const one: Measure = { value: 2, tally, fmt: LABELS.maillages[1] };
    const all = { geometrie: one, maillages: one, triangles: one, textures: one, nbTextures: one };
    const limits: Limits = { geometrie: 9, maillages: 1, triangles: 9, textures: 9, nbTextures: 9 };
    const message = report('ville:fête', all, limits);
    expect(message).toContain('ville:fête');
    expect(message).toContain('1 de trop (+100 %)');
    expect(message).toContain('affiche (1), autre (1)');
    expect(report('ville', all, { ...limits, maillages: 2 })).toBe('');
  });
});
