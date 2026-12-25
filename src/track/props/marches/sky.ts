/**
 * Les Marches du pouvoir — le ciel : dégradé du matin, doré derrière le palais, sommets et nuages au loin.
 * Un seul maillage, centré sur la caméra et toujours au fond : jamais coupé par la distance de rendu courte des
 * téléphones, jamais devant la route.
 */
import * as THREE from 'three';
import { mulberry32 } from '../../TrackBuilder';

/** Teinte de l'horizon, égale au brouillard : la mer de nuages s'y fond. */
export const HORIZON = 0xc3dcf0;
/** Cap du palais vu du milieu du circuit. */
const GOLD_AT = Math.atan2(-60 - 60, -190 - -40);

export function buildSky(): THREE.Mesh {
  const pos: number[] = [];
  const col: number[] = [];
  const C = (hex: number): THREE.Color => new THREE.Color(hex);
  const [zenith, high, horizon, warm, sea] = [C(0x4f97dc), C(0x8cc3ef), C(HORIZON), C(0xffdc9a), C(0xa9cbe8)];
  const vert = (a: number, e: number, c: THREE.Color): void => {
    pos.push(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
    col.push(c.r, c.g, c.b);
  };
  const tone = (a: number, e: number): THREE.Color => {
    if (e < 0) return horizon.clone().lerp(sea, Math.min(1, -e / 0.25));
    const c = e < 0.42 ? horizon.clone().lerp(high, e / 0.42) : high.clone().lerp(zenith, Math.min(1, (e - 0.42) / 0.75));
    const d = Math.abs(Math.atan2(Math.sin(a - GOLD_AT), Math.cos(a - GOLD_AT)));
    const g = Math.max(0, 1 - d / 1.25) * Math.max(0, 1 - Math.abs(e - 0.12) / 0.5);
    return c.lerp(warm, 0.85 * g * g * (3 - 2 * g));
  };
  const rings = [-1.57, -0.3, -0.05, 0, 0.06, 0.14, 0.24, 0.42, 0.7, 1.1, 1.57];
  const N = 32;
  for (let i = 0; i < N; i++)
    for (let j = 1; j < rings.length; j++) {
      const [a0, a1] = [(i * 2 * Math.PI) / N, ((i + 1) * 2 * Math.PI) / N];
      const [e0, e1] = [rings[j - 1], rings[j]];
      for (const [a, e] of [[a0, e0], [a1, e0], [a1, e1], [a0, e0], [a1, e1], [a0, e1]]) vert(a, e, tone(a, e));
    }
  const rnd = mulberry32(51);
  // Sommets lointains : d'autres ambitions, plus petites.
  for (const [far, tint, n] of [[0, 0x9fbfe2, 17], [1, 0x86a9d3, 11]] as const)
    for (let i = 0; i < n; i++) {
      const a = ((i + rnd() * 0.7) * 2 * Math.PI) / n;
      const w = 0.09 + rnd() * 0.1;
      const h = (far ? 0.05 : 0.08) + rnd() * 0.06;
      const c = C(tint).lerp(tone(a, 0.1), 0.35);
      const snow = C(0xf4f8fd).lerp(tone(a, 0.1), 0.3);
      const shade = c.clone().multiplyScalar(0.92);
      const tip = a + (rnd() - 0.5) * w * 0.5;
      for (const [x0, x1, k] of [[a - w, tip, c], [tip, a + w, shade]] as const) {
        vert(x0, -0.02, k);
        vert(x1 === tip ? tip : x1, -0.02, k);
        vert(tip, h, k);
      }
      vert(tip - w * 0.22, h * 0.72, snow);
      vert(tip + w * 0.2, h * 0.72, snow);
      vert(tip, h, snow);
    }
  // Bancs de nuages : disques aplatis, dessus clair, ventre bleuté.
  for (let i = 0; i < 26; i++) {
    const low = i < 15;
    const a = ((i + rnd() * 0.8) * 2 * Math.PI) / (low ? 15 : 11);
    const e = low ? 0.005 + rnd() * 0.03 : 0.2 + rnd() * 0.32;
    const size = low ? 0.07 + rnd() * 0.05 : 0.05 + rnd() * 0.045;
    const back = tone(a, e);
    const [top, belly] = [C(0xffffff).lerp(back, low ? 0.25 : 0.12), C(0xc9dcee).lerp(back, 0.3)];
    const puffs = 4 + Math.floor(rnd() * 3);
    for (let p = 0; p < puffs; p++) {
      const u = p / (puffs - 1) - 0.5;
      const r = size * (0.5 + 0.5 * Math.cos(u * 2.4)) * (0.8 + rnd() * 0.3);
      const x = a + (u * size * 3.4) / Math.cos(e);
      const K = 10;
      for (let k = 0; k < K; k++) {
        const [b0, b1] = [(k * Math.PI) / K, ((k + 1) * Math.PI) / K];
        vert(x, e, belly);
        vert(x + r * 1.25 * Math.cos(b0), e + r * 0.72 * Math.sin(b0), top);
        vert(x + r * 1.25 * Math.cos(b1), e + r * 0.72 * Math.sin(b1), top);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, depthWrite: false, depthTest: false, fog: false });
  mat.name = 'marches:ciel';
  mat.onBeforeCompile = (sh) => {
    // Rotation de la caméra seule : le ciel reste à l'infini.
    sh.vertexShader = sh.vertexShader.replace(
      '#include <project_vertex>',
      'vec4 mvPosition = vec4( mat3( modelViewMatrix ) * transformed, 1.0 );\ngl_Position = projectionMatrix * mvPosition;\ngl_Position.z = gl_Position.w * 0.99999;',
    );
  };
  mat.customProgramCacheKey = () => 'ek-marches-ciel';
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'marches:ciel';
  mesh.renderOrder = -100;
  mesh.frustumCulled = false;
  return mesh;
}
