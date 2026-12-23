import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { EmptyPools, KartBatch } from '../../src/render/KartBatch';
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
  it('hors lot : seulement le visage et le contour du joueur', () => {
    const { models } = setup();
    expect(own(models[1].root)).toEqual(['driver-face']);
    expect(own(models[0].root).filter((n) => !n.endsWith('-outline'))).toEqual(['driver-face']);
    expect(own(models[0].root)).toHaveLength(4);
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
    expect(own(models[2].root)).toEqual(['driver-face']);
  });

  it('joueur estompé (Photo sans moi) : sans contour noir, formes nettes, puis tout revient', () => {
    const { models } = setup();
    models[0].setOpacity(0.45);
    expect(own(models[0].root)).toHaveLength(8);
    expect(own(models[0].root).some((n) => n.endsWith('-outline'))).toBe(false);
    expect((models[0].bodyParts[0].material as THREE.Material).depthWrite).toBe(true);
    models[0].setOpacity(1);
    expect(own(models[0].root)).toHaveLength(4);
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
    expect((bodies.geometry.index as THREE.BufferAttribute).count / 3).toBe(tris);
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
