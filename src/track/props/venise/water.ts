/**
 * Venise — eau de la lagune (plan animé à UV défilants, texture procédurale) et éclaboussures de
 * l'acqua alta (gouttes instanciées, zéro allocation par frame).
 */
import * as THREE from 'three';
import { getToonGradient } from '../../TrackBuilder';
import { VEN } from './kit';

/** Texture de vaguelettes (turquoise / reflets clairs / creux), générée en mémoire (Node compatible). */
export function createWaterTexture(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const base = new THREE.Color(VEN.water);
  const light = new THREE.Color(VEN.waterLight);
  const deep = new THREE.Color(VEN.waterDeep);
  const gold = new THREE.Color(0xf6d9a8);
  for (const c of [base, light, deep, gold]) c.convertLinearToSRGB();
  const c = new THREE.Color();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      // vaguelettes : bandes sinusoïdales croisées (toon : seuils francs)
      const w = Math.sin((v * 4 + Math.sin(u * Math.PI * 2) * 0.35) * Math.PI * 2) + 0.6 * Math.sin((u * 3 - v * 2) * Math.PI * 2);
      if (w > 1.25) c.copy(gold);
      else if (w > 0.75) c.copy(light);
      else if (w < -1.05) c.copy(deep);
      else c.copy(base);
      const o = (y * size + x) * 4;
      data[o] = Math.round(c.r * 255);
      data[o + 1] = Math.round(c.g * 255);
      data[o + 2] = Math.round(c.b * 255);
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export interface WaterPlanes {
  lagoon: THREE.Mesh;
  flood: THREE.Mesh | null;
  update(time: number): void;
}

/**
 * Plan d'eau géant (lagune + canaux : la ville est posée dessus) et nappe translucide de l'acqua alta
 * (géométrie fournie, posée sur la chaussée inondée). UV défilants dans `update`.
 */
export function buildWaterPlanes(center: THREE.Vector3, size: number, y: number, floodGeo: THREE.BufferGeometry | null): WaterPlanes {
  const tex = createWaterTexture();
  tex.repeat.set(size / 9, size / 9);
  const mat = new THREE.MeshToonMaterial({ map: tex, gradientMap: getToonGradient(), color: 0xffffff, emissive: 0x0e3a3a, emissiveIntensity: 0.35 });
  const geo = new THREE.PlaneGeometry(size, size, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const lagoon = new THREE.Mesh(geo, mat);
  lagoon.name = 'veniseWater';
  lagoon.position.set(center.x, y, center.z);
  lagoon.receiveShadow = true;

  let flood: THREE.Mesh | null = null;
  let floodTex: THREE.Texture | null = null;
  if (floodGeo) {
    floodTex = tex.clone();
    floodTex.repeat.set(1 / 6, 1 / 6);
    floodTex.needsUpdate = true;
    const fmat = new THREE.MeshToonMaterial({
      map: floodTex,
      gradientMap: getToonGradient(),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      emissive: 0x1d5c5a,
      emissiveIntensity: 0.25,
    });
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
