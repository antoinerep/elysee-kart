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
  ONLINE_LEVELS,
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
function untilLevel(d: DynamicResolution, ms: number, level: number, maxSec: number, work = ms): number {
  let t = 0;
  while (d.level !== level && t < maxSec) {
    d.push(ms, work);
    t += ms / 1000;
  }
  expect(d.level).toBe(level);
  return t;
}

describe('Résolution dynamique', () => {
  it('paliers 1,25 → 1,0 → 0,85 (ombres 1536 puis 1024) ; 1,5 réservé à Haute', () => {
    expect(DYN_LEVELS.map((l) => l.pixelRatio)).toEqual([1.25, 1, 0.85]);
    expect(GRAPHICS_PRESETS.high.maxPixelRatio).toBe(1.5);
    expect(DYN_LEVELS.map((l) => l.shadowMapSize)).toEqual([1536, 1024, 1024]);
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

  it('zone morte : entre 36 % et 62 % du temps occupé, rien ne change', () => {
    const d = new DynamicResolution();
    d.reset(1);
    feed(d, 20, 16.7, 8);
    expect(d.level).toBe(1);
  });

  it('remonte si peu de temps est occupé, mais pas pendant le blocage qui suit une baisse', () => {
    const d = new DynamicResolution();
    feed(d, 3.5, 25);
    expect(d.level).toBe(1);
    feed(d, DYN_UP_BLOCK - 2, 16.7, 4);
    expect(d.level).toBe(1); // remontée bloquée
    feed(d, 6, 16.7, 4);
    expect(d.level).toBe(0);
  });

  it('vsync 60 Hz : remonte si le travail mesuré est faible même à 16,7 ms', () => {
    const d = new DynamicResolution();
    d.reset(2);
    feed(d, 7, 16.7, 4);
    expect(d.level).toBeLessThan(2);
    const e = new DynamicResolution();
    e.reset(2);
    feed(e, 10, 16.7, 8); // travail moyen : on reste
    expect(e.level).toBe(2);
  });

  it('hystérésis : une rechute juste après une remontée double le blocage', () => {
    const d = new DynamicResolution();
    feed(d, 3.5, 25); // ↓ niveau 1
    expect(d.level).toBe(1);
    const t1 = untilLevel(d, 16.7, 0, 60, 4); // ↑ après le blocage de base
    expect(t1).toBeGreaterThanOrEqual(DYN_UP_BLOCK - 2);
    untilLevel(d, 25, 1, 10); // rechute immédiate ↓
    const t2 = untilLevel(d, 16.7, 0, 120, 4); // bloqué ~2× plus longtemps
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
    expect(q.targetPixelRatio(2)).toBe(1.25);
    expect(q.targetPixelRatio(1)).toBe(1);
    q.dyn.reset(2);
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

describe('marge de la qualité automatique', () => {
  /** `load(level)` = travail par image (ms) à ce palier, à 60 images par seconde tenues. */
  function simulate(d: DynamicResolution, sec: number, load: (level: number) => number): number {
    let changes = 0;
    for (let i = 0; i < sec * 60; i++) if (d.push(16.67, load(d.level))) changes++;
    return changes;
  }
  const px = (l: number): number => (DYN_LEVELS[l].pixelRatio / DYN_LEVELS[0].pixelRatio) ** 2;

  it('cadence tenue mais 75 % du temps occupé : on descend, puis on se stabilise sans yoyo', () => {
    const d = new DynamicResolution();
    expect(simulate(d, 2.5, () => 12.5)).toBe(0); // pas sur un simple pic
    simulate(d, 60, (l) => 2 + 10.5 * px(l));
    const settled = d.level;
    expect(settled).toBeGreaterThan(0);
    expect(simulate(d, 300, (l) => 2 + 10.5 * px(l))).toBe(0);
    expect(d.level).toBe(settled);
  });

  it('aucune charge ne fait osciller la qualité, quelle que soit la part due aux pixels', () => {
    for (let total = 2; total <= 16; total += 0.5) {
      for (const share of [0.3, 0.6, 0.9, 1]) {
        const d = new DynamicResolution();
        const load = (l: number): number => total * (1 - share + share * px(l));
        simulate(d, 120, load);
        expect(simulate(d, 240, load), `${total} ms, ${share}`).toBe(0);
      }
    }
  });

  it('un pic bref ne change rien ; une charge légère laisse la pleine qualité', () => {
    const d = new DynamicResolution();
    simulate(d, 10, () => 5);
    simulate(d, 1.5, () => 14);
    simulate(d, 10, () => 5);
    expect(d.level).toBe(0);
  });

  it('téléphone : 1,25 au plus, ombres coupées seulement aux derniers paliers', () => {
    const renderer = fakeRenderer();
    const q = new GraphicsQuality({ renderer, scene: new THREE.Scene(), sun: new THREE.DirectionalLight(), particles: { densityScale: 1 } }, 'auto');
    q.useMobileProfile();
    expect(q.targetPixelRatio(3)).toBe(1.25);
    expect(q.shadows).toBe(true);
    for (let i = 0; i < 60 * 40; i++) q.update(25, 25);
    expect(q.shadows).toBe(false);
    expect(renderer.shadowMap.enabled).toBe(false);
  });

  it('téléphone en ligne : mode Fluide d’emblée, jusqu’à 0,6 et 30 images ; choix explicite inchangé', () => {
    const make = (preset: 'auto' | 'high' | 'medium', mobile: boolean) => {
      const q = new GraphicsQuality({ renderer: fakeRenderer(), scene: new THREE.Scene(), sun: new THREE.DirectionalLight(), particles: { densityScale: 1 } }, preset);
      if (mobile) q.useMobileProfile();
      q.setOnline(true);
      return q;
    };
    const q = make('auto', true);
    expect(q.targetPixelRatio(3)).toBe(0.85);
    expect(q.shadows).toBe(false);
    for (let i = 0; i < 60 * 10; i++) q.update(25, 25);
    expect(q.targetPixelRatio(3)).toBe(0.6);
    expect(q.fpsCap).toBe(30); // 60 hors d'atteinte : 30 régulières
    for (let i = 0; i < 60 * 600; i++) q.update(16.7, 2, 16.7); // appareil au repos : jamais d'ombres ni plus de pixels en ligne
    expect(q.targetPixelRatio(3)).toBe(1);
    expect(q.fpsCap).toBe(0);
    expect(q.shadows).toBe(false);
    q.setOnline(false);
    expect(q.targetPixelRatio(3)).toBe(1.25);
    expect(q.shadows).toBe(true);
    for (const p of ['high', 'medium'] as const) {
      const forced = make(p, true);
      for (let i = 0; i < 600; i++) forced.update(40, 40);
      expect(forced.shadows).toBe(true);
      expect(forced.fluidTier).toBe(0);
    }
    expect(make('auto', false).targetPixelRatio(3)).toBe(1.25);
  });

  it('ordinateur en ligne : image normale tant qu’il tient, mode Fluide en deux secondes sinon', () => {
    const tiers: number[] = [];
    const pass: boolean[] = [];
    const scene = new THREE.Scene();
    const material = new THREE.MeshBasicMaterial();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), material));
    const q = new GraphicsQuality({ renderer: fakeRenderer(), scene, sun: new THREE.DirectionalLight(), particles: { densityScale: 1 }, onFluid: (t) => tiers.push(t), onShadowPass: (on) => pass.push(on) }, 'auto');
    for (let i = 0; i < 300; i++) q.update(40, 40);
    expect(q.fluidTier).toBe(0); // hors ligne : jamais
    q.setOnline(true);
    const version = material.version;
    for (let i = 0; i < 600; i++) q.update(16.7, 5);
    expect(q.fluidTier).toBe(0);
    expect(q.shadows).toBe(true);
    // Une saccade isolée ne décide de rien.
    for (let i = 0; i < 300; i++) q.update(i % 30 === 0 ? 90 : 16.7, 5);
    expect(q.dyn.level).toBe(0);
    let t = 0;
    while (q.fluidTier < 1 && t < 5000) (q.update(33, 33), (t += 33));
    expect(t).toBeLessThan(2000);
    expect(pass.at(-1)).toBe(false);
    expect(material.version).toBe(version); // aucun matériau recompilé en course
    for (let i = 0; i < 200; i++) q.update(120, 120); // même sous 10 images par seconde
    expect(q.dyn.level).toBe(ONLINE_LEVELS.length - 1);
    // La course suivante repart d'un palier déjà léger ; hors ligne, tout est rendu.
    q.setOnline(false);
    expect(tiers.at(-1)).toBe(0);
    expect(pass.at(-1)).toBe(true);
    expect(q.settings).toBe(GRAPHICS_PRESETS.auto);
    q.setOnline(true);
    expect(q.dyn.level).toBe(ONLINE_LEVELS.length - 2);
  });

  it('écran partagé : un changement de palier garde la petite carte d’ombres', () => {
    const sun = new THREE.DirectionalLight();
    const q = new GraphicsQuality({ renderer: fakeRenderer(), scene: new THREE.Scene(), sun, particles: { densityScale: 1 } }, 'auto');
    q.setShadowCap(1024);
    q.dyn.reset(1);
    q.apply();
    q.dyn.reset(0);
    q.apply();
    expect(sun.shadow.mapSize.x).toBe(1024);
    q.setShadowCap(Infinity);
    expect(sun.shadow.mapSize.x).toBe(1536);
  });

  it('économie de batterie : qualité Basse, choix d’origine retrouvé ; choisir une qualité la quitte', () => {
    const q = new GraphicsQuality({ renderer: fakeRenderer(), scene: new THREE.Scene(), sun: new THREE.DirectionalLight(), particles: { densityScale: 1 } }, 'high');
    q.setEco(true, false);
    expect(q.settings).toBe(GRAPHICS_PRESETS.low);
    q.setEco(false, false);
    expect(q.settings).toBe(GRAPHICS_PRESETS.high);
    q.setEco(true, false);
    q.setPreset('medium', false);
    expect(q.eco).toBe(false);
  });

  it('batterie presque vide : économie d’elle-même au départ, réglage d’avant une fois rebranché, choix du joueur respecté', () => {
    const make = (preset: 'auto' | 'high' | 'low'): GraphicsQuality =>
      new GraphicsQuality({ renderer: fakeRenderer(), scene: new THREE.Scene(), sun: new THREE.DirectionalLight(), particles: { densityScale: 1 } }, preset);
    const q = make('auto');
    expect(q.autoEco(false)).toBe(false);
    expect(q.autoEco(true)).toBe(true);
    expect([q.eco, q.ecoAuto, q.settings === GRAPHICS_PRESETS.low]).toEqual([true, true, true]);
    expect(q.autoEco(true)).toBe(false); // course suivante : déjà active, rien à redire
    expect(q.eco).toBe(true);
    q.autoEco(false);
    expect([q.eco, q.ecoDecided, q.settings === GRAPHICS_PRESETS.auto]).toEqual([false, false, true]);
    // refus : plus jamais activée d'elle-même
    q.autoEco(true);
    q.setEco(false);
    expect([q.autoEco(true), q.eco]).toEqual([false, false]);
    // économie voulue par le joueur : rebrancher ne l'enlève pas
    q.setEco(true);
    q.autoEco(false);
    expect([q.eco, q.ecoAuto]).toEqual([true, false]);
    // qualité Haute choisie : respectée
    expect(make('high').autoEco(true)).toBe(false);
  });
});
