/** Mêlée à plusieurs karts : les effets restent groupés en quelques appels d'affichage, et le joueur garde les siens. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { ParticleKart } from '../../src/fx/Particles';
import { EFFECT_BATCH_MAX, EffectBatch } from '../../src/render/EffectBatch';
import type { KartModel } from '../../src/render/KartModel';
import { fakeDocument } from './helpers/fakeDocument';

beforeAll(() => {
  vi.stubGlobal('document', fakeDocument());
});

const renderer = (multiDraw = true): THREE.WebGLRenderer =>
  ({ extensions: { has: () => multiDraw }, initTexture: () => undefined }) as unknown as THREE.WebGLRenderer;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera();

function model(count: number, material: THREE.Material, max = 8): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, max);
  for (let i = 0; i < max; i++) m.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i, count, 0));
  m.count = count;
  return m;
}

describe('lot des objets et pouvoirs', () => {
  const setup = (max?: number) => {
    const root = new THREE.Group();
    const glass = new THREE.MeshToonMaterial({ transparent: true, opacity: 0.4 });
    const solids = [2, 3, 0, 1].map((n) => model(n, new THREE.MeshToonMaterial(), max));
    const clear = [2, 2].map((n) => model(n, glass));
    root.add(...solids, ...clear);
    return { root, solids, clear };
  };

  it('les modèles opaques de même matériau partent ensemble, à la bonne place ; les transparents gardent leur ordre', () => {
    const { root, solids, clear } = setup();
    const b = new EffectBatch(root, renderer());
    expect(b.lots.length).toBe(1);
    b.sync(renderer(), scene, camera);
    const lot = b.lots[0];
    expect(solids.map((m) => m.layers.mask)).toEqual([0, 0, 1, 0]);
    expect(clear.map((m) => m.layers.mask)).toEqual([1, 1]);
    const at = new THREE.Matrix4();
    const shown: number[][] = [];
    for (let i = 0; i < lot.instanceCount; i++) if (lot.getVisibleAt(i)) shown.push(lot.getMatrixAt(i, at).elements.slice(12, 14));
    expect(shown).toEqual([[0, 2], [1, 2], [0, 3], [1, 3], [2, 3], [0, 1]]);
  });

  it('un seul modèle actif se dessine lui-même ; rien à dessiner, rien d’affiché', () => {
    const { root, solids } = setup();
    const b = new EffectBatch(root, renderer());
    for (const m of solids.slice(1)) m.count = 0;
    b.sync(renderer(), scene, camera);
    expect(solids[0].layers.mask).toBe(1);
    expect(b.lots[0].visible).toBe(false);
  });

  it('lot plein : le modèle qui ne tient plus reste affiché, à part', () => {
    const { root, solids } = setup(EFFECT_BATCH_MAX);
    solids[0].count = EFFECT_BATCH_MAX - 1;
    const b = new EffectBatch(root, renderer());
    b.sync(renderer(), scene, camera);
    expect(solids.map((m) => m.layers.mask)).toEqual([0, 1, 1, 0]);
  });

  it('navigateur sans dessin groupé : rien ne change', () => {
    const { root, solids } = setup();
    const b = new EffectBatch(root, renderer(false));
    b.sync(renderer(), scene, camera);
    expect(b.lots.length).toBe(0);
    expect(solids[0].layers.mask).toBe(1);
  });
});

describe('icônes d’état', () => {
  it('12 karts touchés : 2 appels d’affichage, la plus lointaine dessinée d’abord, tournées vers la caméra', async () => {
    const { StatusIcons } = await import('../../src/render/StatusIcons');
    const icons = new StatusIcons(12);
    const karts = Array.from({ length: 12 }, (_, i) => ({ spinoutTime: i % 2, slipTime: 1, gripTime: 0, slowTime: 0, boostTime: 0 }));
    const racers = karts.map((_, i) => ({ shieldTime: 0, isPlayer: i === 0 }));
    const at = karts.map((_, i) => new THREE.Vector3(0, 0, -5 - ((i * 5) % 12)));
    icons.update(karts as never, racers as never, at, [], () => false, 0, true);
    const cam = new THREE.PerspectiveCamera();
    cam.updateMatrixWorld();
    icons.sync(cam);
    const drawn: THREE.Object3D[] = [];
    icons.root.traverseVisible((o) => {
      if ((o as THREE.Mesh).isMesh || (o as THREE.Sprite).isSprite) drawn.push(o);
    });
    expect(drawn.length).toBe(2);
    expect(icons.icons.geometry.drawRange.count).toBe(12 * 6);
    const p = icons.icons.geometry.getAttribute('position');
    const uv = icons.icons.geometry.getAttribute('uv');
    const depths = Array.from({ length: 12 }, (_, k) => p.getZ(k * 4));
    expect(depths).toEqual([...depths].sort((a, b) => a - b));
    for (let k = 0; k < 12; k++) {
      expect(p.getX(k * 4 + 1)).toBeGreaterThan(p.getX(k * 4));
      expect(p.getY(k * 4 + 2)).toBeGreaterThan(p.getY(k * 4));
      const kart = at.findIndex((v) => Math.abs(v.z - depths[k]) < 1e-4);
      expect(uv.getX(k * 4) * 5).toBeCloseTo(kart % 2 ? 0 : 1, 5); // culbute, glissade
    }
    icons.update(karts as never, racers as never, at, [], () => false, 0, false);
    expect(icons.icons.visible).toBe(false);
  });
});

describe('particules', () => {
  it('douze karts à fond : le joueur émet autant que seul, les rivaux se partagent la place restante', async () => {
    const { FX_ROOM_SHARE, KartFx, Particles } = await import('../../src/fx/Particles');
    const wheel = new THREE.Object3D();
    const kartModel = { rearWheelL: wheel, rearWheelR: wheel, exhaustL: wheel, exhaustR: wheel } as unknown as KartModel;
    const kart = {
      position: new THREE.Vector3(), velocity: new THREE.Vector3(), yaw: 0, speed: 20, drifting: true, grounded: true, driftLevel: 3, boostTime: 1,
      onSurface: 'road', slipstreamActive: false, landingBoostCount: 0, miniTurboCount: 0, lastMiniTurboLevel: 1, boostPadCount: 0, hitCount: 0,
      bumpCount: 0, slipstreamBoostCount: 0,
    } as unknown as ParticleKart;
    /** Étincelles et flammes émises par le kart 0 en 3 s ; `n` karts, le joueur émet en dernier. */
    const run = (n: number): { mine: number; full: number } => {
      const p = new Particles();
      const { sparks, flames } = p as unknown as Record<'sparks' | 'flames', { emit: (...a: number[]) => void; size: number; count: number }>;
      const fx = Array.from({ length: n }, () => new KartFx());
      let who = 0;
      let mine = 0;
      let full = 0;
      for (const pool of [sparks, flames]) {
        const emit = pool.emit.bind(pool);
        pool.emit = (...a) => {
          if (who === 0) mine++;
          emit(...a);
        };
      }
      for (let f = 0; f < 180; f++) {
        for (who = n - 1; who >= 0; who--) p.emitFor(1 / 60, kart, kartModel, fx[who], 1, who === 0);
        full = Math.max(full, sparks.size / sparks.count, flames.size / flames.count);
        p.update(1 / 60);
      }
      return { mine, full };
    };
    const alone = run(1);
    const melee = run(12);
    expect(melee.mine).toBe(alone.mine);
    expect(melee.full).toBeLessThan(1); // jamais pleine : aucune particule n'en efface une autre
    expect(melee.full).toBeGreaterThan(1 - FX_ROOM_SHARE); // et le frein n'agit que tout près du plein
  });
});
