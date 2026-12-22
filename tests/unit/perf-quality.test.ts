/**
 * Perf (agent-engine-dev) — résolution dynamique (paliers / hystérésis), préréglages de qualité,
 * séparation des matériaux partagés entre variantes de shader.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  DYN_COOLDOWN,
  DYN_LEVELS,
  DYN_UP_BLOCK,
  DynamicResolution,
  GRAPHICS_PRESETS,
  GraphicsQuality,
  loadGraphicsPreset,
} from '../../src/render/Quality';
import { optimizeRenderPasses, programVariant, splitSharedMaterials } from '../../src/render/materialVariants';

/** Alimente `sec` secondes de frames de `ms` (travail = `work`). Renvoie le nombre de changements. */
function feed(d: DynamicResolution, sec: number, ms: number, work = ms): number {
  let changes = 0;
  const n = Math.round((sec * 1000) / ms);
  for (let i = 0; i < n; i++) if (d.push(ms, work)) changes++;
  return changes;
}

/** Frames de `ms` jusqu'à atteindre `level` ; renvoie la durée (s). */
function untilLevel(d: DynamicResolution, ms: number, level: number, maxSec: number): number {
  let t = 0;
  while (d.level !== level && t < maxSec) {
    d.push(ms, ms);
    t += ms / 1000;
  }
  expect(d.level).toBe(level);
  return t;
}

describe('Résolution dynamique', () => {
  it('paliers 1,5 → 1,25 → 1,0 → 0,85 (ombres 1536 puis 1024)', () => {
    expect(DYN_LEVELS.map((l) => l.pixelRatio)).toEqual([1.5, 1.25, 1, 0.85]);
    expect(DYN_LEVELS.map((l) => l.shadowMapSize)).toEqual([1536, 1536, 1024, 1024]);
  });

  it('baisse d’un palier quand la moyenne > 17,5 ms sur 1 s, au plus un palier par délai', () => {
    const d = new DynamicResolution();
    // pas de changement avant le délai initial
    expect(feed(d, DYN_COOLDOWN - 0.5, 25)).toBe(0);
    expect(d.level).toBe(0);
    feed(d, 1.5, 25);
    expect(d.level).toBe(1);
    // le palier suivant attend le délai de DYN_COOLDOWN
    feed(d, 1, 25);
    expect(d.level).toBe(1);
    feed(d, DYN_COOLDOWN + 1, 25);
    expect(d.level).toBe(2);
    feed(d, 30, 25);
    expect(d.level).toBe(DYN_LEVELS.length - 1); // borné au dernier palier
  });

  it('zone morte : 12–17,5 ms ne change rien', () => {
    const d = new DynamicResolution();
    d.reset(1);
    feed(d, 20, 15, 15);
    expect(d.level).toBe(1);
  });

  it('remonte si < 12 ms, mais pas pendant le blocage qui suit une baisse', () => {
    const d = new DynamicResolution();
    feed(d, 3.5, 25);
    expect(d.level).toBe(1);
    feed(d, DYN_UP_BLOCK - 2, 8);
    expect(d.level).toBe(1); // remontée bloquée
    feed(d, 6, 8);
    expect(d.level).toBe(0);
  });

  it('vsync 60 Hz : remonte si le travail mesuré est faible même à 16,7 ms', () => {
    const d = new DynamicResolution();
    d.reset(2);
    feed(d, 4, 16.7, 4);
    expect(d.level).toBeLessThan(2);
    const e = new DynamicResolution();
    e.reset(2);
    feed(e, 6, 16.7, 12); // travail élevé : on reste
    expect(e.level).toBe(2);
  });

  it('hystérésis : une rechute juste après une remontée double le blocage', () => {
    const d = new DynamicResolution();
    feed(d, 3.5, 25); // ↓ niveau 1
    expect(d.level).toBe(1);
    const t1 = untilLevel(d, 8, 0, 60); // ↑ après le blocage de base
    expect(t1).toBeGreaterThanOrEqual(DYN_UP_BLOCK - 2);
    untilLevel(d, 25, 1, 10); // rechute immédiate ↓
    const t2 = untilLevel(d, 8, 0, 120); // bloqué ~2× plus longtemps
    expect(t2).toBeGreaterThan(t1 + DYN_UP_BLOCK * 0.5);
  });

  it('ignore les à-coups > 100 ms (onglet masqué, chargement)', () => {
    const d = new DynamicResolution();
    feed(d, 10, 250);
    expect(d.level).toBe(0);
  });
});

function fakeRenderer(): THREE.WebGLRenderer & { prCalls: number } {
  let pr = 2;
  const r = {
    prCalls: 0,
    shadowMap: { enabled: true },
    getPixelRatio: () => pr,
    setPixelRatio(v: number) {
      pr = v;
      r.prCalls++;
    },
  };
  return r as unknown as THREE.WebGLRenderer & { prCalls: number };
}

describe('Préréglages de qualité', () => {
  it('Auto par défaut, valeur persistée relue, valeur invalide → auto', () => {
    expect(loadGraphicsPreset(null)).toBe('auto');
    expect(loadGraphicsPreset({ getItem: () => 'low' })).toBe('low');
    expect(loadGraphicsPreset({ getItem: () => 'ultra' })).toBe('auto');
  });

  it('Auto plafonne le pixelRatio à 1,5 sur Retina puis suit les paliers ; Basse coupe les ombres', () => {
    const renderer = fakeRenderer();
    const sun = new THREE.DirectionalLight();
    const scene = new THREE.Scene();
    const particles = { densityScale: 1 };
    const q = new GraphicsQuality({ renderer, scene, sun, particles }, 'auto');
    expect(q.targetPixelRatio(2)).toBe(1.5);
    expect(q.targetPixelRatio(1)).toBe(1);
    q.dyn.reset(3);
    expect(q.targetPixelRatio(2)).toBe(0.85);
    q.setPreset('low', false);
    expect(renderer.shadowMap.enabled).toBe(false);
    expect(particles.densityScale).toBe(GRAPHICS_PRESETS.low.particleScale);
    q.setPreset('medium', false);
    expect(renderer.shadowMap.enabled).toBe(true);
    expect(sun.shadow.mapSize.x).toBe(1024);
  });

  it('non piloté (mobile) : ne touche plus au renderer', () => {
    const renderer = fakeRenderer();
    const q = new GraphicsQuality({ renderer, scene: new THREE.Scene(), sun: new THREE.DirectionalLight(), particles: { densityScale: 1 } }, 'auto');
    q.setManaged(false);
    const calls = renderer.prCalls;
    q.setPreset('low', false);
    for (let i = 0; i < 600; i++) q.update(40, 40);
    expect(renderer.prCalls).toBe(calls);
    expect(renderer.shadowMap.enabled).toBe(true);
  });
});

describe('Matériaux partagés entre variantes de shader', () => {
  it('un clone par variante (Mesh / InstancedMesh / InstancedMesh+couleur), le groupe majoritaire garde l’original', () => {
    const mat = new THREE.MeshToonMaterial({ vertexColors: true });
    const geo = new THREE.BoxGeometry();
    const root = new THREE.Group();
    const plain = [new THREE.Mesh(geo, mat), new THREE.Mesh(geo, mat), new THREE.Mesh(geo, mat)];
    root.add(...plain);
    const inst = new THREE.InstancedMesh(geo, mat, 4);
    const instC = new THREE.InstancedMesh(geo, mat, 4);
    instC.setColorAt(0, new THREE.Color(1, 0, 0));
    root.add(inst, instC);
    expect(splitSharedMaterials(root)).toBe(2);
    for (const m of plain) expect(m.material).toBe(mat);
    expect(inst.material).not.toBe(mat);
    expect(instC.material).not.toBe(mat);
    expect(inst.material).not.toBe(instC.material);
    // chaque matériau n'a plus qu'une variante
    const seen = new Map<THREE.Material, Set<string>>();
    root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!m) return;
      if (!seen.has(m)) seen.set(m, new Set());
      seen.get(m)!.add(programVariant(o, m));
    });
    for (const s of seen.values()) expect(s.size).toBe(1);
    // idempotent
    expect(splitSharedMaterials(root)).toBe(0);
  });
});

describe('Passes de rendu sans re-sélection de programme', () => {
  it('transparent DoubleSide → une seule passe ; InstancedMesh projetant une ombre → matériau de profondeur dédié', () => {
    const geo = new THREE.PlaneGeometry();
    const halo = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide }));
    const opaque = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const inst = new THREE.InstancedMesh(geo, new THREE.MeshToonMaterial(), 3);
    inst.castShadow = true;
    const instC = new THREE.InstancedMesh(geo, new THREE.MeshToonMaterial(), 3);
    instC.castShadow = true;
    instC.setColorAt(0, new THREE.Color(0xff0000));
    const cutout = new THREE.InstancedMesh(geo, new THREE.MeshToonMaterial({ map: new THREE.Texture(), alphaTest: 0.5 }), 3);
    cutout.castShadow = true;
    const root = new THREE.Group();
    root.add(halo, opaque, inst, instC, cutout);
    optimizeRenderPasses(root);
    expect((halo.material as THREE.Material).forceSinglePass).toBe(true);
    expect((opaque.material as THREE.Material).forceSinglePass).toBe(false);
    expect(inst.customDepthMaterial).toBeInstanceOf(THREE.MeshDepthMaterial);
    expect(instC.customDepthMaterial).toBeInstanceOf(THREE.MeshDepthMaterial);
    expect(instC.customDepthMaterial).not.toBe(inst.customDepthMaterial);
    expect(cutout.customDepthMaterial).toBeUndefined(); // three clone déjà son matériau de profondeur
    expect(optimizeRenderPasses(root)).toBe(0); // idempotent
  });
});

describe('budget du limiteur', () => {
  it('30 images par seconde choisies : 33 ms par image ne font pas baisser la qualité', () => {
    const d = new DynamicResolution();
    for (let i = 0; i < 300; i++) d.push(33.3, 6, 33.3);
    expect(d.level).toBe(0);
    for (let i = 0; i < 300; i++) d.push(45, 45, 33.3);
    expect(d.level).toBeGreaterThan(0);
  });
});

describe('écran partagé', () => {
  it('écran partagé : un changement de palier garde la petite carte d’ombres', () => {
    const sun = new THREE.DirectionalLight();
    const q = new GraphicsQuality({ renderer: fakeRenderer(), scene: new THREE.Scene(), sun, particles: { densityScale: 1 } }, 'auto');
    q.setShadowCap(1024);
    q.dyn.reset(1);
    q.apply();
    expect(sun.shadow.mapSize.x).toBe(1024);
    q.setShadowCap(Infinity);
    expect(sun.shadow.mapSize.x).toBe(1536);
  });
});
