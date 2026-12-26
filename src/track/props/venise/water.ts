/**
 * Venise — eau de la lagune (plan animé à UV défilants, texture procédurale) et éclaboussures de
 * l'acqua alta (gouttes instanciées, zéro allocation par frame).
 */
import * as THREE from 'three';
import { getToonGradient } from '../../TrackBuilder';
import { VEN } from './kit';

/** Rides de l'eau, trois nappes (R, V : crêtes ; B : creux), raccordées bord à bord, générées en mémoire (Node compatible). */
export function createWaterTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const T = Math.PI * 2;
  const step = (a: number, b: number, v: number): number => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * T;
      const v = (y / size) * T;
      // vaguelettes couchées, à crêtes fines (toon : seuils francs adoucis)
      const a = Math.sin(v * 5 + 1.1 * Math.sin(u * 2) + 0.6 * Math.sin(u * 3 + v)) + 0.5 * Math.sin(u * 3 - v * 2 + 1);
      const b = Math.sin(v * 7 + 1.3 * Math.sin(u + 2) + 0.7 * Math.sin(u * 4 - v)) + 0.5 * Math.sin(u * 2 + v * 3);
      const o = (y * size + x) * 4;
      data[o] = Math.round(255 * step(0.95, 1.25, a));
      data[o + 1] = Math.round(255 * step(1, 1.3, b));
      data[o + 2] = Math.round(255 * step(0.5, 1.1, -a));
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Eau translucide : plus on la regarde de biais, plus elle laisse voir les façades renversées dessous (reflet), plus on la
 * regarde de haut, plus elle est verte. Une seule lecture de texture. `clear` : opacité vue de haut.
 */
function waterMaterial(tex: THREE.Texture, clear: number, mirror: number, key: string, tone: WaterTone): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({ map: tex, gradientMap: getToonGradient(), transparent: true, depthWrite: false });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDeep = { value: new THREE.Color(tone.deep) };
    sh.uniforms.uWater = { value: new THREE.Color(tone.water) };
    if (tone.sky !== undefined) sh.uniforms.uSky = { value: new THREE.Color(tone.sky) };
    sh.uniforms.uGlint = { value: new THREE.Color(tone.glint) };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uDeep;\nuniform vec3 uWater;\nuniform vec3 uGlint;' + (tone.sky === undefined ? '' : '\nuniform vec3 uSky;'))
      .replace(
        '#include <map_fragment>',
        [
          'vec3 rip = texture2D( map, vMapUv ).rgb;',
          'float up = abs( dot( normalize( vViewPosition ), mat3( viewMatrix ) * vec3( 0.0, 1.0, 0.0 ) ) );',
          'float crest = min( 1.0, rip.r + rip.g * 0.7 );',
          tone.sky === undefined
            ? 'diffuseColor.rgb = mix( mix( uWater, uDeep, rip.b * 0.6 ), uGlint, crest * 0.55 );'
            : 'diffuseColor.rgb = mix( mix( mix( uSky, uWater, smoothstep( 0.03, 0.3, up ) ), uDeep, rip.b * 0.45 ), uGlint, crest * 0.6 );',
          `diffuseColor.a = min( 1.0, mix( ${mirror.toFixed(2)}, ${clear.toFixed(2)}, smoothstep( 0.02, 0.45, up ) ) + crest * 0.22 );`,
        ].join('\n'),
      );
  };
  mat.customProgramCacheKey = () => (tone.sky === undefined ? key : `${key}-ciel`);
  return mat;
}

/** Teintes de l'eau : fond, surface, crêtes. */
export interface WaterTone {
  deep: number;
  water: number;
  glint: number;
  /** Ciel reflété quand on regarde de biais. Absent : aucun. */
  sky?: number;
}
const DAY: WaterTone = { deep: VEN.waterDeep, water: VEN.water, glint: 0xf7e6c8 };

export interface WaterPlanes {
  lagoon: THREE.Mesh;
  flood: THREE.Mesh | null;
  update(time: number): void;
}

/**
 * Plan d'eau géant (lagune + canaux : la ville est posée dessus) et nappe translucide de l'acqua alta
 * (géométrie fournie, posée sur la chaussée inondée). UV défilants dans `update`.
 */
export function buildWaterPlanes(center: THREE.Vector3, size: number, y: number, floodGeo: THREE.BufferGeometry | null, tone: WaterTone = DAY): WaterPlanes {
  const tex = createWaterTexture();
  tex.repeat.set(size / 12, size / 12);
  const mat = waterMaterial(tex, 0.86, 0.5, 'ek-venise-lagune', tone);
  const geo = new THREE.PlaneGeometry(size, size, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const lagoon = new THREE.Mesh(geo, mat);
  lagoon.name = 'veniseWater';
  lagoon.position.set(center.x, y, center.z);
  lagoon.receiveShadow = true;
  lagoon.renderOrder = -1; // première des transparences : fumées et étincelles passent devant

  let flood: THREE.Mesh | null = null;
  let floodTex: THREE.Texture | null = null;
  if (floodGeo) {
    floodTex = tex.clone();
    floodTex.repeat.set(1 / 5.5, 1 / 5.5);
    floodTex.needsUpdate = true;
    const fmat = waterMaterial(floodTex, 0.66, 0.6, 'ek-venise-maree', tone);
    flood = new THREE.Mesh(floodGeo, fmat);
    flood.name = 'veniseFlood';
    flood.receiveShadow = true;
    flood.renderOrder = 2;
  }

  return {
    lagoon,
    flood,
    update(time: number): void {
      tex.offset.set((time * 0.012) % 1, (time * 0.02) % 1);
      if (floodTex) floodTex.offset.set((time * -0.05) % 1, (time * 0.03) % 1);
    },
  };
}

/** Nombre max. de gouttes simultanées. */
const DROPS = 96;
/** Durée de vie d'une goutte (s). */
const DROP_LIFE = 0.55;
/** Taille de la file d'émission (positions relevées par `sampleGround`). */
const QUEUE = 16;

/**
 * Éclaboussures : `emit(x, y, z)` est appelé depuis l'enveloppe de `sampleGround` quand un kart roule
 * dans l'eau ; `update` fait jaillir des gouttes (paraboles) depuis les positions relevées.
 */
export class SplashSystem {
  readonly mesh: THREE.InstancedMesh;
  private readonly px = new Float32Array(DROPS);
  private readonly py = new Float32Array(DROPS);
  private readonly pz = new Float32Array(DROPS);
  private readonly vx = new Float32Array(DROPS);
  private readonly vy = new Float32Array(DROPS);
  private readonly vz = new Float32Array(DROPS);
  private readonly age = new Float32Array(DROPS).fill(DROP_LIFE);
  private readonly qx = new Float32Array(QUEUE);
  private readonly qy = new Float32Array(QUEUE);
  private readonly qz = new Float32Array(QUEUE);
  private qn = 0;
  private next = 0;
  private seed = 12345;
  private readonly m = new THREE.Matrix4();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  /** Total des gouttes émises (tests). */
  emitted = 0;

  constructor() {
    const geo = new THREE.IcosahedronGeometry(0.16, 0);
    const mat = new THREE.MeshToonMaterial({ color: 0xd8fbf6, gradientMap: getToonGradient(), emissive: 0x6fd3c8, emissiveIntensity: 0.35 });
    this.mesh = new THREE.InstancedMesh(geo, mat, DROPS);
    this.mesh.name = 'veniseSplash';
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  private rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /** Relève une position de kart dans l'eau (ignorée si trop proche de la précédente). */
  emit(x: number, y: number, z: number): void {
    if (this.qn > 0) {
      const i = this.qn - 1;
      const dx = this.qx[i] - x;
      const dz = this.qz[i] - z;
      if (dx * dx + dz * dz < 0.25) return;
    }
    if (this.qn >= QUEUE) return;
    this.qx[this.qn] = x;
    this.qy[this.qn] = y;
    this.qz[this.qn] = z;
    this.qn++;
  }

  update(dt: number): void {
    // Émission : 3 gouttes par position relevée
    for (let k = 0; k < this.qn; k++) {
      for (let j = 0; j < 3; j++) {
        const i = this.next;
        this.next = (this.next + 1) % DROPS;
        const a = this.rnd() * Math.PI * 2;
        const sp = 1.5 + this.rnd() * 2.5;
        this.px[i] = this.qx[k] + Math.cos(a) * 0.6;
        this.py[i] = this.qy[k] + 0.1;
        this.pz[i] = this.qz[k] + Math.sin(a) * 0.6;
        this.vx[i] = Math.cos(a) * sp;
        this.vy[i] = 3.5 + this.rnd() * 3;
        this.vz[i] = Math.sin(a) * sp;
        this.age[i] = 0;
        this.emitted++;
      }
    }
    this.qn = 0;
    let n = 0;
    for (let i = 0; i < DROPS; i++) {
      if (this.age[i] >= DROP_LIFE) continue;
      this.age[i] += dt;
      this.vy[i] -= 22 * dt;
      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;
      const k = Math.max(0.05, 1 - this.age[i] / DROP_LIFE);
      this.m.compose(this.p.set(this.px[i], this.py[i], this.pz[i]), this.q, this.s.set(k, k * 1.3, k));
      this.mesh.setMatrixAt(n++, this.m);
    }
    this.mesh.count = n;
    if (n > 0) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
