/**
 * Outils d'ambiance partagés par les variantes (pluie, nuit) — génériques, réutilisables par toute ville.
 *
 * - `createRain` : pluie en gouttes instanciées pré-allouées (1 draw call). Aucune mise à jour CPU par goutte :
 *   le vertex shader fait tomber chaque goutte (temps) et la replie dans une boîte centrée sur la caméra
 *   courante (`cameraPosition`) — fonctionne tel quel en écran partagé (une boîte par vue).
 * - `tintVertexColors` : assombrit / teinte les couleurs de sommet d'un maillage (sol mouillé, nuit).
 */
import * as THREE from 'three';

export interface RainOptions {
  /** Nombre de gouttes (pré-allouées). */
  count?: number;
  /** Côté horizontal de la boîte autour de la caméra (m). */
  box?: number;
  /** Hauteur de la boîte (m). */
  height?: number;
  /** Vitesse de chute (m/s). */
  speed?: number;
  /** Longueur d'une goutte (m). */
  length?: number;
  color?: number;
  opacity?: number;
  seed?: number;
}

export interface Rain {
  mesh: THREE.InstancedMesh;
  /** À appeler à chaque frame (temps absolu en s). */
  update(time: number): void;
}

/** Pluie instanciée autour de la caméra (cf. en-tête). */
export function createRain(opts: RainOptions = {}): Rain {
  const count = opts.count ?? 1600;
  const box = opts.box ?? 44;
  const height = opts.height ?? 26;
  const speed = opts.speed ?? 22;
  const len = opts.length ?? 0.9;
  // Goutte = 2 quads croisés fins (visible sous tous les angles, sans billboard), légèrement inclinés (vent).
  const w = 0.025;
  const slant = 0.12;
  const pos: number[] = [];
  for (const [ax, az] of [
    [1, 0],
    [0, 1],
  ] as const) {
    const a = [-w * ax, 0, -w * az];
    const b = [w * ax, 0, w * az];
    const c = [w * ax + slant, len, w * az];
    const d = [-w * ax + slant, len, -w * az];
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const uniforms = {
    uTime: { value: 0 },
    uBox: { value: new THREE.Vector3(box, height, box) },
    uSpeed: { value: speed },
  };
  const mat = new THREE.MeshBasicMaterial({
    color: opts.color ?? 0xc9d6e2,
    transparent: true,
    opacity: opts.opacity ?? 0.45,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uBox = uniforms.uBox;
    shader.uniforms.uSpeed = uniforms.uSpeed;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec3 uBox;\nuniform float uSpeed;')
      .replace(
        '#include <project_vertex>',
        `vec3 seed = instanceMatrix[3].xyz;
        vec3 wp = seed;
        wp.y -= uTime * uSpeed * (0.85 + 0.3 * fract(seed.x * 0.37 + seed.z * 0.11));
        wp.x += uTime * 1.5;
        vec3 origin = cameraPosition - uBox * vec3(0.5, 0.35, 0.5);
        wp = origin + mod(wp - origin, uBox);
        vec4 mvPosition = viewMatrix * vec4(wp + transformed, 1.0);
        gl_Position = projectionMatrix * mvPosition;`,
      );
  };
  mat.customProgramCacheKey = () => 'elysee-rain-v1';
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.name = 'variant:rain';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 10;
  // Positions de départ (graine) réparties dans la boîte ; le shader les replie autour de la caméra.
  let a = (opts.seed ?? 4242) >>> 0;
  const rnd = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    m.makeTranslation(rnd() * box, rnd() * height, rnd() * box);
    mesh.setMatrixAt(i, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return {
    mesh,
    update(time: number): void {
      uniforms.uTime.value = time % 1000;
    },
  };
}

/**
 * Multiplie les couleurs de sommet (attribut `color`, cloné) par `mul` puis ajoute `add` (RGB linéaire).
 * Renvoie false si le maillage n'a pas de couleurs de sommet.
 */
export function tintVertexColors(mesh: THREE.Mesh, mul: [number, number, number], add: [number, number, number] = [0, 0, 0]): boolean {
  const attr = mesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!attr) return false;
  const c = attr.clone();
  for (let i = 0; i < c.count; i++) {
    c.setXYZ(i, c.getX(i) * mul[0] + add[0], c.getY(i) * mul[1] + add[1], c.getZ(i) * mul[2] + add[2]);
  }
  mesh.geometry.setAttribute('color', c);
  return true;
}
