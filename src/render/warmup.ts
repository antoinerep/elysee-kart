/**
 * Perf — préchauffage des shaders au chargement d'une course : compile les programmes de TOUS les matériaux
 * de la scène (objets masqués compris : pools de particules / objets / icônes / bulles), ainsi que les
 * variantes transparentes des karts estompés (occlusion caméra), pour supprimer les saccades de compilation
 * à la première apparition d'un objet ou d'un effet. Hors boucle chaude (appelé à la construction).
 */
import * as THREE from 'three';
import { optimizeRenderPasses } from './materialVariants';

export interface FadeableModel {
  readonly opacity: number;
  setOpacity(o: number): void;
}

/**
 * Compile tout ce qui peut s'afficher (karts opaques et estompés). Renvoie le nombre de programmes connus.
 */
export function warmupShaders(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, models: readonly FadeableModel[] = []): number {
  const saved: number[] = [];
  for (const m of models) {
    saved.push(m.opacity);
    m.setOpacity(0.5);
  }
  try {
    optimizeRenderPasses(scene); // variantes estompées (clones transparents) comprises
    // compile() crée les programmes de tous les matériaux (même invisibles) ; le driver lie en parallèle.
    renderer.compile(scene, camera);
    drawWarmup(renderer, scene, camera);
  } finally {
    for (let i = 0; i < models.length; i++) models[i].setOpacity(saved[i]);
  }
  // Variantes opaques d'origine (au cas où un kart était déjà estompé).
  renderer.compile(scene, camera);
  drawWarmup(renderer, scene, camera);
  return renderer.info.programs?.length ?? 0;
}

/** Attente maximale d'une compilation (ms) : au-delà, le dessin attend lui-même la fin. */
const COMPILE_WAIT_MS = 6000;

/**
 * Comme `warmupShaders`, en rendant la main pendant que le pilote graphique compile. Rien ne doit dessiner la scène ni la
 * modifier d'ici là ; `still` faux : une autre course a pris la place, on s'arrête. Renvoie le temps de travail, attentes exclues (ms).
 */
export async function warmupShadersAsync(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, models: readonly FadeableModel[], still: () => boolean): Promise<number> {
  let busy = 0;
  const timed = <T>(run: () => T): T => {
    const t0 = performance.now();
    const out = run();
    busy += performance.now() - t0;
    return out;
  };
  const compiled = (): Promise<unknown> => Promise.race([timed(() => renderer.compileAsync(scene, camera)), new Promise((r) => setTimeout(r, COMPILE_WAIT_MS))]);
  const saved = models.map((m) => m.opacity);
  for (const m of models) m.setOpacity(0.5);
  try {
    optimizeRenderPasses(scene);
    await compiled();
    if (!still()) return busy;
    timed(() => drawWarmup(renderer, scene, camera));
  } finally {
    if (still()) models.forEach((m, i) => m.setOpacity(saved[i]));
  }
  await compiled();
  if (still()) timed(() => drawWarmup(renderer, scene, camera));
  return busy;
}

const _scissor = new THREE.Vector4();

/**
 * Un vrai rendu de TOUTE la scène (objets masqués et hors champ compris, passe d'ombre incluse), limité à
 * un pixel par le scissor : ANGLE/Metal ne finalise les pipelines qu'au premier draw, `compile()` ne suffit pas.
 */
function drawWarmup(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
  const hidden: THREE.Object3D[] = [];
  const culled: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if (!o.visible) {
      hidden.push(o);
      o.visible = true;
    }
    if (o.frustumCulled) {
      culled.push(o);
      o.frustumCulled = false;
    }
  });
  const scissorTest = renderer.getScissorTest();
  renderer.getScissor(_scissor);
  const autoReset = renderer.info.autoReset;
  renderer.info.autoReset = true;
  try {
    renderer.setScissorTest(true);
    renderer.setScissor(0, 0, 1, 1);
    renderer.render(scene, camera);
  } finally {
    renderer.setScissor(_scissor);
    renderer.setScissorTest(scissorTest);
    renderer.info.autoReset = autoReset;
    for (const o of hidden) o.visible = false;
    for (const o of culled) o.frustumCulled = true;
  }
}
