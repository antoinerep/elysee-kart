import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { EmptyPools, KartBatch, bodyShadow } from '../../src/render/KartBatch';
import { NameTag } from '../../src/render/NameTag';
import { HeadLook } from '../../src/render/HeadLook';
import { KartModel } from '../../src/render/KartModel';
import { FENCE_SAMPLES, GpuTimer } from '../../src/render/GpuTimer';
import { wantsAntialias } from '../../src/render/Quality';
import { CHARACTERS } from '../../src/data/characters';

function setup(n = 3): { scene: THREE.Scene; models: KartModel[]; batch: KartBatch; bodies: THREE.BatchedMesh; wheels: THREE.BatchedMesh } {
  const scene = new THREE.Scene();
  const models = CHARACTERS.slice(0, n).map((c, i) => new KartModel(c, { outline: i === 0 }));
  for (const m of models) scene.add(m.root);
  const batch = new KartBatch(scene, models);
  const [bodies, wheels] = batch.root.children as THREE.BatchedMesh[];
  return { scene, models, batch, bodies, wheels };
}
/** Maillages dessinés individuellement sous `root`. */
function own(root: THREE.Object3D): string[] {
  const out: string[] = [];
  root.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh && o.layers.mask !== 0) out.push(o.name);
  });
  return out;
}

describe('lot des karts', () => {
  it('hors lot : seulement le contour du joueur', () => {
    const { models } = setup();
    expect(own(models[1].root)).toEqual([]);
    expect(own(models[0].root).filter((n) => !n.endsWith('-outline'))).toEqual([]);
    expect(own(models[0].root)).toHaveLength(3);
  });

  it('les pièces suivent le kart, la tête, les roues et le braquage', () => {
    const { scene, models, bodies, wheels } = setup();
    const m = models[1];
    m.root.position.set(12, 1, -7);
    m.root.rotation.y = 0.7;
    m.look.pivot.rotation.y = 0.5;
    m.wheelParts[0].rotation.x = 1.2;
    (m.wheelParts[0].parent as THREE.Object3D).rotation.y = 0.3;
    scene.updateMatrixWorld();
    const got = new THREE.Matrix4();
    m.bodyParts.forEach((p, k) => {
      bodies.getMatrixAt(3 + k, got);
      p.matrixWorld.elements.forEach((v, i) => expect(got.elements[i]).toBeCloseTo(v, 4));
    });
    m.wheelParts.forEach((p, k) => {
      wheels.getMatrixAt(4 + k, got);
      p.matrixWorld.elements.forEach((v, i) => expect(got.elements[i]).toBeCloseTo(v, 4));
    });
    // la tête a bien tourné, la caisse non
    expect(m.bodyParts[2].matrixWorld.equals(m.bodyParts[0].matrixWorld)).toBe(false);
  });

  it('kart estompé : reprend ses pièces transparentes, puis les rend', () => {
    const { scene, models, bodies, wheels } = setup();
    scene.updateMatrixWorld();
    models[2].setOpacity(0.3);
    scene.updateMatrixWorld();
    expect([6, 7, 8].map((i) => bodies.getVisibleAt(i))).toEqual([false, false, false]);
    expect(wheels.getVisibleAt(8)).toBe(false);
    expect(bodies.getVisibleAt(0)).toBe(true);
    expect(own(models[2].root)).toHaveLength(8);
    expect((models[2].bodyParts[0].material as THREE.Material).transparent).toBe(true);
    models[2].setOpacity(1);
    scene.updateMatrixWorld();
    expect(bodies.getVisibleAt(6)).toBe(true);
    expect(own(models[2].root)).toEqual([]);
  });

  it('joueur estompé (Photo sans moi) : sans contour noir, formes nettes, puis tout revient', () => {
    const { models } = setup();
    models[0].setOpacity(0.45);
    expect(own(models[0].root)).toHaveLength(8);
    expect(own(models[0].root).some((n) => n.endsWith('-outline'))).toBe(false);
    expect((models[0].bodyParts[0].material as THREE.Material).depthWrite).toBe(true);
    models[0].setOpacity(1);
    expect(own(models[0].root)).toHaveLength(3);
  });

  it('kart masqué : ses pièces disparaissent du lot ; ombres des caisses seulement', () => {
    const { scene, models, bodies, wheels } = setup();
    models[0].root.visible = false;
    scene.updateMatrixWorld();
    expect(bodies.getVisibleAt(0)).toBe(false);
    expect(bodies.castShadow).toBe(true);
    expect(wheels.castShadow).toBe(false);
  });

  it('matrices renvoyées au GPU seulement si un kart a bougé', () => {
    const { scene, models, bodies } = setup();
    const tex = (bodies as unknown as { _matricesTexture: THREE.Texture })._matricesTexture;
    models[0].root.position.set(0.1, 0.2, 0.3);
    scene.updateMatrixWorld();
    const v = tex.version;
    scene.updateMatrixWorld();
    expect(tex.version).toBe(v);
    models[0].root.position.x += 0.01;
    scene.updateMatrixWorld();
    expect(tex.version).toBeGreaterThan(v);
  });

  it('même pilote deux fois : géométrie partagée ; tous les triangles sont là', () => {
    const models = [new KartModel(CHARACTERS[0]), new KartModel(CHARACTERS[0])];
    const batch = new KartBatch(new THREE.Scene(), models);
    const bodies = batch.root.children[0] as THREE.BatchedMesh;
    const tris = models[0].bodyParts.reduce((a, m) => a + m.geometry.getAttribute('position').count / 3, 0);
    const all = [0, 1, 2].reduce((n, i) => n + (bodies.getGeometryRangeAt(bodies.getGeometryIdAt(i))?.count ?? 0) / 3, 0);
    expect(all).toBe(tris);
    // Deux jeux de géométries (vue, ombres) pour deux karts : rien n'est rangé en double.
    const light = [0, 1, 2].reduce((n, i) => n + (bodyShadow(models[0].bodyParts, i).index?.count ?? 0) / 3, 0);
    expect((bodies.geometry.index as THREE.BufferAttribute).count / 3).toBe(tris + light);
  });

  it('passe d’ombres : silhouettes allégées, mêmes pièces dans le même ordre ; la vue garde les siennes', () => {
    const { scene, models, bodies } = setup();
    const lists = bodies as unknown as { _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array; _multiDrawCount: number };
    const renderer = { initTexture: () => undefined } as unknown as THREE.WebGLRenderer;
    const cam = new THREE.PerspectiveCamera();
    const frame = (): { view: number[]; shadow: number[] } => {
      scene.updateMatrixWorld();
      scene.onBeforeRender(renderer, scene, cam, null as never, null as never, null as never);
      const read = (): number[] => Array.from(lists._multiDrawCounts.subarray(0, lists._multiDrawCount), (c) => c / 3);
      const view = read();
      const args = [renderer, bodies, cam, cam, bodies.geometry, bodies.material, null] as unknown as Parameters<THREE.Object3D['onBeforeShadow']>;
      bodies.onBeforeShadow(...args);
      const shadow = read();
      bodies.onAfterShadow(...args);
      expect(read()).toEqual(view);
      return { view, shadow };
    };
    const tris = (m: KartModel): number[] => m.bodyParts.map((p) => p.geometry.getAttribute('position').count / 3);
    const light = (m: KartModel): number[] => m.bodyParts.map((_, i) => (bodyShadow(m.bodyParts, i).index?.count ?? 0) / 3);
    expect(frame()).toEqual({ view: models.flatMap(tris), shadow: models.flatMap(light) });
    models[1].setOpacity(0.4); // estompé : ses propres pièces projettent leur ombre
    expect(frame()).toEqual({ view: [0, 2].flatMap((i) => tris(models[i])), shadow: [0, 2].flatMap((i) => light(models[i])) });
    expect(models[1].bodyParts.every((p) => p.castShadow && p.layers.mask === 1)).toBe(true);
    models[1].setOpacity(1);
    expect(frame().shadow).toEqual(models.flatMap(light));
  });
});

it('groupes vides écartés sans toucher à `visible`, rendus avant un nouveau recensement', () => {
  const scene = new THREE.Scene();
  const track = new THREE.Group();
  const mk = (n: number): THREE.InstancedMesh => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 4);
    m.count = n;
    return m;
  };
  const [a, b, t] = [mk(0), mk(2), mk(0)];
  track.add(t);
  scene.add(a, b, track);
  const p = new EmptyPools(scene, track);
  p.sync();
  expect([a, b, t].map((m) => m.layers.mask)).toEqual([0, 1, 1]);
  expect(a.visible).toBe(true);
  a.count = 1;
  p.sync();
  expect(a.layers.mask).toBe(1);
  a.count = 0;
  p.sync();
  p.release();
  expect(a.layers.mask).toBe(1);
});

describe('visages du lot', () => {
  it('kart libéré : sort du registre des regards, qui le garderait en mémoire', () => {
    const { models } = setup();
    const kart = { yaw: 0, hitCount: 0 } as never;
    for (const m of models) m.look.update(0, kart, m.root);
    expect(HeadLook.instances).toEqual(expect.arrayContaining(models.map((m) => m.look)));
    for (const m of models) m.dispose();
    for (const m of models) expect(HeadLook.instances).not.toContain(m.look);
  });

  const faces = (b: KartBatch): THREE.BatchedMesh => b.root.getObjectByName('kart-faces') as THREE.BatchedMesh;

  it('suivent la tête ; une expression change la géométrie, pas la texture', () => {
    const { scene, models, batch } = setup();
    const f = faces(batch);
    models[1].root.position.set(3, 0, 4);
    models[1].look.pivot.rotation.y = 0.6;
    scene.updateMatrixWorld();
    const got = new THREE.Matrix4();
    f.getMatrixAt(1, got);
    models[1].faceMesh.matrixWorld.elements.forEach((v, i) => expect(got.elements[i]).toBeCloseTo(v, 4));
    const before = [0, 1, 2].map((i) => f.getGeometryIdAt(i));
    models[1].face.setExpression('ouch');
    scene.updateMatrixWorld();
    expect([0, 1, 2].map((i) => f.getGeometryIdAt(i))).toEqual([before[0], before[1] + 2, before[2]]);
    models[1].face.setExpression('neutral');
    scene.updateMatrixWorld();
    expect(f.getGeometryIdAt(1)).toBe(before[1]);
  });

  it('masqués au loin (niveau de détail) et quand le kart est estompé ; jamais d’ombre', () => {
    const { scene, models, batch } = setup();
    const f = faces(batch);
    models[1].setLod(2);
    models[2].setOpacity(0.4);
    scene.updateMatrixWorld();
    expect([0, 1, 2].map((i) => f.getVisibleAt(i))).toEqual([true, false, false]);
    models[1].setLod(0);
    models[2].setOpacity(1);
    scene.updateMatrixWorld();
    expect([0, 1, 2].map((i) => f.getVisibleAt(i))).toEqual([true, true, true]);
    expect(f.castShadow).toBe(false);
  });
});

describe('étiquettes du lot', () => {
  const renderer = { initTexture: () => undefined, copyTextureToTexture: vi.fn() } as unknown as THREE.WebGLRenderer;
  const cam = new THREE.PerspectiveCamera(60, 2, 0.1, 500);
  cam.position.set(4, 3, -10);
  cam.lookAt(0, 2, 10);
  cam.updateMatrixWorld();
  function tagged(): { scene: THREE.Scene; tags: NameTag[]; mesh: THREE.Mesh; frame: (c?: THREE.Camera) => void } {
    const scene = new THREE.Scene();
    const models = CHARACTERS.slice(0, 3).map((c) => new KartModel(c));
    const tags = CHARACTERS.slice(0, 3).map((c) => new NameTag(c));
    models.forEach((m, i) => {
      m.root.position.set((i - 1) * 5, 0, [5, 20, 10][i]); // assez écartés pour que les noms ne se recouvrent pas
      m.root.rotation.y = i;
      m.root.add(tags[i].sprite);
      scene.add(m.root);
    });
    const batch = new KartBatch(scene, models, [null, ...tags]);
    const frame = (c: THREE.Camera = cam): void => {
      scene.updateMatrixWorld();
      scene.onBeforeRender(renderer, scene, c, null as never, null as never, null as never);
    };
    return { scene, tags, mesh: batch.root.getObjectByName('kart-tags') as THREE.Mesh, frame };
  }
  /** Ordre de dessin (indice d'étiquette). */
  const order = (m: THREE.Mesh): number[] => {
    const ix = m.geometry.index as THREE.BufferAttribute;
    return Array.from({ length: m.geometry.drawRange.count / 6 }, (_, k) => ix.getX(k * 6) / 4);
  };

  it('un seul maillage, de la plus lointaine à la plus proche, aux mêmes coins qu’un sprite', () => {
    const { tags, mesh, frame } = tagged();
    frame();
    expect(order(mesh)).toEqual([1, 2, 0]);
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const want = tags[0].sprite.getWorldPosition(new THREE.Vector3()).addScaledVector(right, tags[0].height * 2).addScaledVector(up, tags[0].height / 2);
    const got = new THREE.Vector3().fromBufferAttribute(mesh.geometry.getAttribute('position'), 2).applyMatrix4(mesh.matrixWorld);
    expect(got.distanceTo(want)).toBeLessThan(1e-4);
  });

  it('chaque vue a ses étiquettes ; masquée, kart masqué, hors champ : non dessinée', () => {
    const { tags, mesh, frame, scene } = tagged();
    tags[1].sprite.visible = false;
    frame();
    expect(order(mesh)).toEqual([2, 0]);
    tags[1].sprite.visible = true;
    tags[0].sprite.visible = false;
    (tags[2].sprite.parent as THREE.Object3D).visible = false;
    frame();
    expect(order(mesh)).toEqual([1]);
    const back = cam.clone();
    back.lookAt(0, 2, -100);
    back.updateMatrixWorld();
    frame(back);
    expect(mesh.visible).toBe(false);
    frame();
    expect(mesh.visible).toBe(true);
    scene.clear();
  });

  it('seules les étiquettes modifiées repartent au GPU', () => {
    const { tags, frame } = tagged();
    const copy = vi.mocked(renderer.copyTextureToTexture);
    frame();
    copy.mockClear();
    frame();
    expect(copy).not.toHaveBeenCalled();
    tags[0].setRank(2);
    tags[2].setRank(1);
    tags[1].setRank(0);
    frame();
    expect(copy).toHaveBeenCalledTimes(2);
    expect(tags[0].text.startsWith('2. ')).toBe(true);
    frame();
    expect(copy).toHaveBeenCalledTimes(2);
  });
});

describe('temps GPU', () => {
  const fakeGl = (signaledAfter: number): { gl: WebGL2RenderingContext } => {
    let t0 = 0;
    const gl = {
      SYNC_STATUS: 1, SIGNALED: 2, SYNC_GPU_COMMANDS_COMPLETE: 3,
      createQuery: () => ({}), getExtension: () => null, flush: () => undefined, deleteSync: () => undefined,
      fenceSync: () => ((t0 = performance.now()), {}),
      getSyncParameter: () => (performance.now() - t0 >= signaledAfter ? 2 : 0),
    };
    return { gl: gl as unknown as WebGL2RenderingContext };
  };
  const run = (ms: number): GpuTimer => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'performance'] });
    try {
      const g = new GpuTimer(fakeGl(ms).gl);
      for (let i = 0; i < 12 * (FENCE_SAMPLES + 1); i++) {
        g.begin();
        g.end();
        vi.advanceTimersByTime(17);
      }
      return g;
    } finally {
      vi.useRealTimers();
    }
  };

  it('sans extension (Safari, Firefox) : délai de la barrière', () => {
    const g = run(9);
    expect(g.source).toBe('fence');
    expect(g.ms).toBeGreaterThanOrEqual(9);
    expect(g.ms).toBeLessThan(12);
  });

  it('GPU qui ne répond pas : mesure abandonnée, le jeu continue', () => {
    expect(run(1e9).ms).toBe(0);
  });

  it('la plus petite mesure de la série compte (attentes écartées)', () => {
    const g = new GpuTimer(fakeGl(0).gl);
    for (const v of [30, 6, 22, 9, 14]) g.addFence(v);
    expect(g.ms).toBe(6);
  });
});

it('lissage des contours : coupé au lancement en qualité Basse ou en économie de batterie', () => {
  const st = (o: Record<string, string>): Pick<Storage, 'getItem'> => ({ getItem: (k) => o[k] ?? null });
  expect(wantsAntialias(st({}))).toBe(true);
  expect(wantsAntialias(st({ 'elysee-kart.graphics': 'high' }))).toBe(true);
  expect(wantsAntialias(st({ 'elysee-kart.graphics': 'low' }))).toBe(false);
  expect(wantsAntialias(st({ 'elysee-kart.eco': '1' }))).toBe(false);
});
