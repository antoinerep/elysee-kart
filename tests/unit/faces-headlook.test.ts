import { describe, expect, it } from 'vitest';
import { BufferGeometry, Group, Mesh, Object3D, Scene, Texture, Vector3 } from 'three';
import { CHARACTERS } from '../../src/data/characters';
import { buildCharacterKart } from '../../src/render/characters';
import { triangleCount } from '../../src/render/characters/builder';
import {
  FACE_EXPRESSIONS,
  FACE_SPECS,
  faceAtlas,
  faceAtlasCount,
  facePortrait,
  trimFaceAtlases,
  FaceRig,
  paintFace,
  type FaceCtx,
  type FaceExpression,
} from '../../src/render/characters/faces';
import { HEAD_LOOK, HeadLook, type HeadLookKart } from '../../src/render/HeadLook';
import { AWAITING_LOOK } from './helpers/awaitingLook';

const IDS = CHARACTERS.map((c) => c.id).filter((id) => !AWAITING_LOOK.includes(id));

/** Faux contexte 2D : enregistre les appels (pas de canvas en Node). */
function recordingCtx(): { ctx: FaceCtx; calls: string[] } {
  const calls: string[] = [];
  const target: Record<string, unknown> = { fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', globalAlpha: 1 };
  const ctx = new Proxy(target, {
    get(t, k: string) {
      if (k in t) return t[k];
      return (...args: unknown[]) => {
        for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${k} : argument non fini`);
        calls.push(k);
      };
    },
    set(t, k: string, v) {
      t[k] = v;
      return true;
    },
  }) as unknown as FaceCtx;
  return { ctx, calls };
}

function faceMesh(root: Object3D): Mesh {
  const m = root.getObjectByName('driver-face');
  if (!(m instanceof Mesh)) throw new Error('driver-face absent');
  return m;
}

describe('visages caricaturaux', () => {
  it('chaque pilote du roster a une fiche visage', () => {
    for (const id of IDS) expect(FACE_SPECS[id], id).toBeDefined();
  });

  it('peinture : chaque pilote × 3 expressions, sans erreur ni valeur non finie', () => {
    for (const id of IDS) {
      for (const [i, e] of FACE_EXPRESSIONS.entries()) {
        const { ctx, calls } = recordingCtx();
        paintFace(ctx, FACE_SPECS[id], e, i * 256, 256);
        expect(calls.length, `${id}/${e}`).toBeGreaterThan(20);
        expect(calls).toContain('fillRect');
      }
    }
  });

  it('les expressions produisent des tracés différents', () => {
    const traces = (['neutral', 'laugh', 'ouch'] as FaceExpression[]).map((e) => {
      const { ctx, calls } = recordingCtx();
      paintFace(ctx, FACE_SPECS.macron, e, 0, 256);
      return calls.join(',');
    });
    expect(new Set(traces).size).toBe(3);
  });

  it('atlas : repli Node (pas de canvas) en cache, couleur peau', () => {
    const a = faceAtlas('riner');
    expect(a.painted).toBe(false);
    expect(faceAtlas('riner')).toBe(a);
    const img = a.texture.image as { data: Uint8Array };
    expect(img.data[0]).toBe((FACE_SPECS.riner.skin >> 16) & 255);
  });

  it('atlas : gardé tant qu’un pilote affiché s’en sert, jamais créé pour un portrait', () => {
    trimFaceAtlases();
    const n = faceAtlasCount();
    const a = new FaceRig('hidalgo');
    const b = new FaceRig('hidalgo');
    expect(faceAtlasCount()).toBe(n + 1);
    a.dispose();
    a.dispose(); // sans effet
    trimFaceAtlases();
    expect(faceAtlasCount()).toBe(n + 1);
    b.bindSheet(new Texture(), { u: 0, v: 0, w: 1, h: 1 }); // en course : texture commune
    expect(faceAtlasCount()).toBe(n + 1);
    trimFaceAtlases();
    expect(faceAtlasCount()).toBe(n);
    facePortrait('hidalgo', 'laugh', 128);
    expect(faceAtlasCount()).toBe(n);
  });

  it('FaceRig : texture clonée partageant la source, expression sans réallocation', () => {
    const r1 = new FaceRig('macron');
    const r2 = new FaceRig('macron');
    expect(r1.texture).not.toBe(r2.texture);
    expect(r1.texture.source).toBe(r2.texture.source);
    const tex = r1.texture;
    r1.setExpression('ouch');
    expect(r1.expression).toBe('ouch');
    expect(r1.texture).toBe(tex);
    expect(r2.expression).toBe('neutral');
  });

  it('géométrie du visage : UV dans la 1re case de l’atlas, tête ~400–1500 triangles', { timeout: 30_000 }, () => {
    for (const def of CHARACTERS) {
      const k = buildCharacterKart(def);
      const fm = faceMesh(k.root);
      const g = fm.geometry as BufferGeometry;
      const uv = g.getAttribute('uv');
      expect(uv, def.id).toBeDefined();
      for (let i = 0; i < uv.count; i++) {
        expect(uv.getX(i)).toBeGreaterThanOrEqual(0);
        expect(uv.getX(i)).toBeLessThanOrEqual(1 / 3);
        expect(uv.getY(i)).toBeGreaterThanOrEqual(0);
        expect(uv.getY(i)).toBeLessThanOrEqual(1);
      }
      const head = k.root.getObjectByName('driver-head') as Mesh;
      const headTris = triangleCount(head.geometry) + triangleCount(g);
      expect(headTris, def.id).toBeGreaterThan(400);
      expect(headTris, def.id).toBeLessThanOrEqual(1500);
      // Le visage est devant (+Z)
      g.computeBoundingBox();
      expect(g.boundingBox!.min.z).toBeGreaterThan(0);
    }
  });

  it('des têtes différentes selon les pilotes (forme du crâne)', { timeout: 30_000 }, () => {
    const w = (id: string) => {
      const def = CHARACTERS.find((c) => c.id === id)!;
      const g = faceMesh(buildCharacterKart(def).root).geometry;
      g.computeBoundingBox();
      return g.boundingBox!.max.x - g.boundingBox!.min.x;
    };
    expect(w('zemmour')).toBeLessThan(w('melenchon'));
  });
});

// ───────────────────────────── HeadLook ─────────────────────────────

interface FakeKart extends HeadLookKart {
  steer: number;
  drifting: boolean;
  driftDir: number;
  speed: number;
  hitCount: number;
  yaw: number;
}

function fakeKart(): FakeKart {
  return { steer: 0, drifting: false, driftDir: 0, speed: 20, hitCount: 0, yaw: 0 };
}

/** Kart minimal : root (scène) → head → pivot (comme buildCharacterKart). */
function rig(scene: Scene, x = 0, z = 0) {
  const root = new Group();
  root.position.set(x, 0, z);
  const head = new Group();
  head.position.y = 1.2;
  const pivot = new Group();
  head.add(pivot);
  root.add(head);
  scene.add(root);
  return { root, pivot };
}

function run(h: HeadLook, k: HeadLookKart, root: Object3D, secs: number): void {
  for (let t = 0; t < secs; t += 1 / 60) {
    root.updateMatrixWorld(true);
    h.update(1 / 60, k, root);
  }
}

function clear(): void {
  HeadLook.instances.length = 0;
  HeadLook.setCamera(null);
}

describe('HeadLook (regard du pilote)', () => {
  it('virage : la tête tourne vers l’intérieur, proportionnellement au braquage, plus fort en dérive', () => {
    clear();
    const scene = new Scene();
    const { root, pivot } = rig(scene);
    const h = new HeadLook(pivot, null, { rng: () => 0.99 });
    const k = fakeKart();
    k.steer = 1; // droite
    run(h, k, root, 1.5);
    expect(h.yaw).toBeLessThan(-0.3); // droite = lacet négatif
    expect(pivot.rotation.y).toBeCloseTo(h.yaw);
    const half = new HeadLook(rig(scene, 100).pivot, null, { rng: () => 0.99 });
    const k2 = fakeKart();
    k2.steer = 0.5;
    run(half, k2, half.pivot.parent!.parent!, 1.5);
    expect(Math.abs(half.yaw)).toBeLessThan(Math.abs(h.yaw));
    k.drifting = true;
    k.driftDir = -1; // dérive à gauche
    k.steer = -1;
    run(h, k, root, 1.5);
    expect(h.yaw).toBeGreaterThan(HEAD_LOOK.STEER_YAW);
    clear();
  });

  it('bornes : ±110° en lacet et ±20° en tangage même pour une cible derrière / au-dessus', () => {
    clear();
    const scene = new Scene();
    const { root, pivot } = rig(scene);
    const h = new HeadLook(pivot, null, { rng: () => 0.99 });
    const k = fakeKart();
    h.lookAt(new Vector3(0.5, 50, -10), 5);
    for (let t = 0; t < 3; t += 1 / 60) {
      root.updateMatrixWorld(true);
      h.update(1 / 60, k, root);
      expect(Math.abs(h.yaw)).toBeLessThanOrEqual(HEAD_LOOK.MAX_YAW + 1e-9);
      expect(Math.abs(h.pitch)).toBeLessThanOrEqual(HEAD_LOOK.MAX_PITCH + 1e-9);
    }
    expect(Math.abs(h.yaw)).toBeGreaterThan(HEAD_LOOK.MAX_YAW - 0.05);
    expect(h.pitch).toBeLessThan(-HEAD_LOOK.MAX_PITCH + 0.05); // lève la tête (x négatif)
    clear();
  });

  it('rival : coup d’œil toutes les 4–9 s vers le plus proche à ≤ 15 m, puis retour', () => {
    clear();
    const scene = new Scene();
    const a = rig(scene, 0, 0);
    const near = rig(scene, 6, 2); // à gauche (+X), devant
    const far = rig(scene, -40, 0);
    const h = new HeadLook(a.pivot, null, { rng: () => 0 }); // intervalle = 4 s
    const hn = new HeadLook(near.pivot, null, { rng: () => 0.99 });
    const hf = new HeadLook(far.pivot, null, { rng: () => 0.99 });
    const k = fakeKart();
    const idle = fakeKart();
    let lookedAt = -1;
    for (let t = 0; t < 4.5; t += 1 / 60) {
      scene.updateMatrixWorld(true);
      hn.update(1 / 60, idle, near.root);
      hf.update(1 / 60, idle, far.root);
      h.update(1 / 60, k, a.root);
      if (lookedAt < 0 && h.looking) lookedAt = t;
    }
    expect(lookedAt).toBeGreaterThan(3.9);
    expect(lookedAt).toBeLessThan(4.1);
    expect(h.targetYaw).toBeGreaterThan(0.5); // vers +X (le rival proche), pas le lointain
    run(h, k, a.root, 1.5);
    expect(h.looking).toBe(false);
    expect(Math.abs(h.yaw)).toBeLessThan(0.05);
    clear();
  });

  it('pas de rival à portée : aucun regard', () => {
    clear();
    const scene = new Scene();
    const a = rig(scene, 0, 0);
    const far = rig(scene, 30, 0);
    const h = new HeadLook(a.pivot, null, { rng: () => 0 });
    const hf = new HeadLook(far.pivot, null, { rng: () => 0.99 });
    hf.update(1 / 60, fakeKart(), far.root);
    let looked = false;
    for (let t = 0; t < 5; t += 1 / 60) {
      scene.updateMatrixWorld(true);
      h.update(1 / 60, fakeKart(), a.root);
      looked ||= h.looking;
    }
    expect(looked).toBe(false);
    clear();
  });

  it('touché : grimace puis retour au neutre, regard vers la caméra', () => {
    clear();
    const scene = new Scene();
    const { root, pivot } = rig(scene);
    const exprs: string[] = [];
    const h = new HeadLook(pivot, { setExpression: (e) => exprs.push(e) }, { rng: () => 0.99 });
    const k = fakeKart();
    const cam = new Object3D();
    cam.position.set(0, 3, -6); // derrière
    scene.add(cam);
    HeadLook.setCamera(cam);
    run(h, k, root, 0.2);
    k.hitCount++;
    run(h, k, root, 0.6);
    expect(exprs[0]).toBe('ouch');
    expect(h.looking).toBe(true);
    expect(Math.abs(h.yaw)).toBeGreaterThan(1.2); // tourne vers l'arrière (borné à 110°)
    run(h, k, root, 1.0);
    expect(exprs[exprs.length - 1]).toBe('neutral');
    clear();
  });

  it('dépassement du joueur : le bot regarde la caméra et rit', () => {
    clear();
    const scene = new Scene();
    const p = rig(scene, 0, 0);
    const b = rig(scene, 2, -3); // bot juste derrière le joueur
    const exprs: string[] = [];
    const hp = new HeadLook(p.pivot, null, { player: true, rng: () => 0.99 });
    const hb = new HeadLook(b.pivot, { setExpression: (e) => exprs.push(e) }, { rng: () => 0.99 });
    const kp = fakeKart();
    const kb = fakeKart();
    for (let t = 0; t < 1; t += 1 / 60) {
      b.root.position.z += 6 / 60; // passe devant
      scene.updateMatrixWorld(true);
      hp.update(1 / 60, kp, p.root);
      hb.update(1 / 60, kb, b.root);
    }
    expect(exprs).toContain('laugh');
    expect(hb.looking).toBe(true);
    clear();
  });

  it('instance détachée de la scène : retirée du registre', () => {
    clear();
    const scene = new Scene();
    const a = rig(scene, 0, 0);
    const gone = rig(scene, 3, 0);
    const h = new HeadLook(a.pivot, null, { rng: () => 0 });
    const hg = new HeadLook(gone.pivot, null);
    hg.update(1 / 60, fakeKart(), gone.root);
    scene.remove(gone.root);
    run(h, fakeKart(), a.root, 4.2);
    expect(HeadLook.instances).not.toContain(hg);
    expect(h.looking).toBe(false);
    clear();
  });
});
