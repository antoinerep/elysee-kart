import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { freeAfterUpload, freeable, refill, releaseTrack, sharedTexture, shrinkTextures, staleTracks } from '../../src/core/trackMemory';
import { FluidDecor } from '../../src/render/FluidDecor';
import { TRACK_REGISTRY, trackVariants } from '../../src/track/registry';
import { fakeDocument } from './helpers/fakeDocument';

const spy = (o: THREE.EventDispatcher<{ dispose: object }>): ReturnType<typeof vi.fn> => {
  const f = vi.fn();
  o.addEventListener('dispose', f);
  return f;
};

describe('circuits déjà joués', () => {
  it('les plus anciens partent, jamais le circuit courant', () => {
    const cache = new Map([['a', 1], ['b', 2], ['c', 3], ['d', 4]]);
    expect(staleTracks(cache, 3, 4)).toEqual(['a']);
    expect(staleTracks(cache, 1, 4)).toEqual(['a', 'b', 'c']);
    expect(staleTracks(cache, 1, 1)).toEqual(['b', 'c', 'd']);
    expect(staleTracks(cache, 4, 4)).toEqual([]);
  });

  it('libère géométrie, matériau, textures et instances, sauf ce qui sert ailleurs', () => {
    const map = new THREE.Texture();
    const shared = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    const uniform = new THREE.Texture();
    const mat = new THREE.MeshToonMaterial({ map, gradientMap: shared });
    const shader = new THREE.ShaderMaterial({ uniforms: { uTex: { value: uniform } } });
    const geo = new THREE.BoxGeometry();
    const inst = new THREE.InstancedMesh(geo, mat, 3);
    const root = new THREE.Group().add(inst, new THREE.Mesh(new THREE.PlaneGeometry(), [shader, mat]));
    // Une autre géométrie, vivante, réutilise les sommets de celle-ci.
    const common = new THREE.SphereGeometry(1, 4, 3);
    root.add(new THREE.Mesh(common, mat));
    const alias = new THREE.BufferGeometry();
    alias.setAttribute('position', common.getAttribute('position'));
    const alive = new THREE.Group().add(new THREE.Mesh(alias, new THREE.MeshToonMaterial({ gradientMap: shared })));
    const gone = [map, uniform, mat, shader, geo, inst].map((o) => spy(o as never));
    const kept = [shared, common].map((o) => spy(o as never));
    expect(releaseTrack(root, [alive])).toBe(6);
    for (const f of gone) expect(f).toHaveBeenCalledTimes(1);
    for (const f of kept) expect(f).not.toHaveBeenCalled();
  });
});

const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 1500);
const RENDERER = {
  shadowMap: { enabled: true },
  getPixelRatio: () => 1,
  getCurrentViewport: (v: THREE.Vector4) => v.set(0, 0, 1280, 720),
} as unknown as THREE.WebGLRenderer;

/** Comme three : un tampon ou une texture envoyés à la carte graphique préviennent, puis ne sont plus lus. */
const upload = (list: ReturnType<typeof freeable>): void => {
  for (const b of list.buffers) (b as THREE.BufferAttribute).onUploadCallback();
  for (const t of list.textures) t.onUpdate?.(t);
};

describe('copie du processeur jetée après l’envoi', () => {
  // Le miroir est le même retournement pour toutes les villes : vérifié sur trois aux décors différents (textures, squelettes, eau).
  const MIRRORED = ['hambourg', 'lille', 'repas'];
  const MAPS = TRACK_REGISTRY.filter((e) => e.create).flatMap((e) => trackVariants(e.meta).filter((v) => v !== 'mirror' || MIRRORED.includes(e.meta.id)).map((variant) => ({ id: `${e.meta.id}:${variant}`, create: e.create!, variant })));

  it.each(MAPS)('$id : rien ne la relit, et une seconde construction la remplace', ({ create, variant }) => {
    vi.stubGlobal('document', fakeDocument());
    try {
      const track = create({ variant });
      const list = freeAfterUpload(track.root);
      const count = (): number => list.buffers.reduce((n, b) => n + b.array.byteLength, 0);
      const before = count();
      expect(before).toBeGreaterThan(1e6);
      upload(list);
      expect(count()).toBe(0);
      // three calcule certaines sphères après l'envoi : elles doivent déjà exister
      track.root.traverse((o) => {
        const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
        if (g?.isBufferGeometry && g.getAttribute('position').array.length === 0) expect(g.boundingSphere?.radius, o.name).toBeGreaterThan(0);
      });
      // toute lecture ou écriture ultérieure est une erreur
      const arrays = list.buffers.map((b) => b.array);
      for (const b of list.buffers) {
        Object.defineProperty(b, 'array', { configurable: true, get: () => { throw new Error('donnée relue après l’envoi'); } });
        Object.defineProperty(b, 'needsUpdate', { configurable: true, set: () => { throw new Error('donnée modifiée après l’envoi'); } });
      }
      for (const t of list.textures) Object.defineProperty(t, 'needsUpdate', { configurable: true, set: () => { throw new Error('texture modifiée après l’envoi'); } });
      const fluid = new FluidDecor(track.root);
      const karts = [track.spawn.position.clone(), track.centerline.getPointAt(0.5)];
      for (const on of [true, false]) {
        track.setRoadHazards?.(on);
        for (let i = 0; i < 30; i++) {
          track.update?.(1 / 3, i / 3);
          track.stepObstacles?.(i / 3);
          track.updateCrowd?.(i / 3, karts, 2);
          karts[0].copy(track.centerline.getPointAt(i / 30));
          track.sampleGround(karts[0].x, karts[0].z);
          track.project(karts[0]);
          track.touchShortcuts?.(karts[0]);
          fluid.setTier((i % 4) as 0 | 1 | 2 | 3);
          fluid.update(karts[0]);
        }
      }
      track.root.updateMatrixWorld(true);
      // crochets de rendu : plages visibles, portées des foules
      camera.position.copy(track.spawn.position).y += 3;
      camera.updateMatrixWorld();
      track.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const args = [RENDERER, new THREE.Scene(), camera, m.geometry, m.material as THREE.Material, null as never] as const;
        m.onBeforeRender(...args);
        m.onAfterRender(...args);
      });
      list.buffers.forEach((b, i) => Object.defineProperty(b, 'array', { configurable: true, writable: true, value: arrays[i] }));

      // rien de jeté n'est partagé avec la construction suivante (sinon elle s'afficherait vide)
      const again = freeable(create({ variant }).root);
      expect(again.buffers.filter((b) => list.buffers.includes(b))).toEqual([]);
      expect(again.textures.filter((t) => list.textures.includes(t)).map((t) => t.name)).toEqual([]);
      expect(refill(list, again)).toBe(true);
      expect(count()).toBe(before);
      for (const t of list.textures) expect((t.image as { width: number }).width).toBeGreaterThan(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('gardés : instances, tampons dynamiques, petites formes ; un circuit différent est refusé', () => {
    const big = (): THREE.BufferGeometry => new THREE.SphereGeometry(1, 60, 60);
    const moving = big();
    (moving.getAttribute('position') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    const mat = new THREE.MeshBasicMaterial();
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(), mat, 2000);
    const root = new THREE.Group().add(new THREE.Mesh(moving, mat), inst);
    const list = freeAfterUpload(root);
    upload(list);
    expect(moving.getAttribute('position').array.length).toBeGreaterThan(0);
    expect(inst.instanceMatrix.array.length).toBe(32_000);
    expect(list.buffers.length).toBe(2); // normale et index (uv : sous le seuil)
    expect(refill(list, freeable(new THREE.Group()))).toBe(false);
  });

  it('texture partagée : une seule par circuit, redessinée après libération ou image jetée', () => {
    let drawn = 0;
    const get = sharedTexture(() => {
      drawn++;
      return new THREE.DataTexture(new Uint8Array(4), 1, 1);
    }, (t) => t);
    const a = get();
    expect(get()).toBe(a);
    a.dispose();
    const b = get();
    expect(b).not.toBe(a);
    a.dispose(); // l'ancienne, libérée de nouveau, n'emporte pas la nouvelle
    expect(get()).toBe(b);
    (b.image as { width: number }).width = 0;
    expect(get()).not.toBe(b);
    expect(drawn).toBe(3);
  });

  it('téléphone : grandes images en couleurs réduites de moitié, masques et petites images intacts', () => {
    vi.stubGlobal('document', fakeDocument());
    try {
      const tex = (w: number, h: number): THREE.CanvasTexture => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return new THREE.CanvasTexture(c);
      };
      const atlas = tex(1536, 1536);
      const hints = tex(512, 256);
      const mask = tex(2048, 1024);
      mask.format = THREE.RedFormat;
      const root = new THREE.Group();
      for (const map of [atlas, hints, mask]) root.add(new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map })));
      shrinkTextures(root);
      expect([atlas, hints, mask].map((t) => (t.image as HTMLCanvasElement).width)).toEqual([768, 512, 2048]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('modèle à squelette (convives du Repas) : sa sphère est mesurée avant que ses sommets partent', () => {
    const geo = new THREE.BoxGeometry(1, 1, 1, 32, 32, 32);
    const n = geo.getAttribute('position').count;
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(n * 4), 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(n * 4).map((_, k) => (k % 4 ? 0 : 1)), 4));
    const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial());
    const bone = new THREE.Bone();
    mesh.add(bone);
    mesh.bind(new THREE.Skeleton([bone]));
    const root = new THREE.Group().add(mesh);
    const list = freeAfterUpload(root);
    expect(list.buffers).toContain(geo.getAttribute('skinIndex'));
    // three agrandit la sphère point par point : elle englobe le cube, sans être la plus petite.
    expect(mesh.boundingSphere!.radius).toBeGreaterThan(0.86);
    expect(mesh.boundingSphere!.radius).toBeLessThan(1.5);
  });
});
